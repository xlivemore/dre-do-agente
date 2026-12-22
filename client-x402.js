// The client buys a report from the agent paying via x402, then prints the agent's P&L.
// First, keep "node servers.js" running in another terminal.
const s = require("./src/stellar");
const { payingFetch, readReceipt } = require("./src/x402");
const { printPnL } = require("./dre");

(async () => {
  const w = s.readWallets();
  if (!w) return console.log("Run first: node setup.js");

  const balance = await s.usdcBalance(w.client.publicKey());
  if (balance < 0.1) return console.log("The client has only " + balance.toFixed(2) + " USDC. Get more from the Circle faucet.");

  console.log("The client asks the agent for a report (it will get a 402 and pay 0.10 USDC)...");
  const { fetchWithPayment } = payingFetch(w.client);
  const premium = process.argv[2] === "premium";
  if (premium) console.log("PREMIUM request: the agent will need to buy expensive data (0.50 USDC). The circuit breaker should trip.");
  const r = await fetchWithPayment("http://localhost:3001/report" + (premium ? "?premium=1" : ""));
  if (!r.ok) {
    console.log("It did not work. The agent answered " + r.status + ": " + await r.text());
    console.log("The client was NOT charged. The reason is shown in the terminal running node servers.js (circuit breaker or agent balance).");
    return;
  }

  console.log("Report received:", JSON.stringify(await r.json()));
  const receipt = readReceipt(r);
  if (receipt && receipt.transaction) console.log("Client payment: " + s.txLink(receipt.transaction));

  console.log("\nWaiting for the network to record it (5 s)...");
  await new Promise((done) => setTimeout(done, 5000));
  await printPnL(w.agent.publicKey(), {
    [w.client.publicKey()]: "Client",
    [w.supplier.publicKey()]: "Supplier",
  });
})().catch((e) => {
  if (String(e.message).includes("fetch failed")) console.log("ERROR: the servers are not running. Open another terminal and run: node servers.js");
  else console.log("ERROR:", e.message);
});
