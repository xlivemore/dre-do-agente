// Step 2: simulates a working day of the agent and prints its P&L.
const s = require("./src/stellar");
const { printPnL } = require("./dre");

(async () => {
  const w = s.readWallets();
  if (!w) return console.log("Run first: node setup.js");

  const balance = await s.usdcBalance(w.client.publicKey());
  if (balance < 5) return console.log("The client has only " + balance.toFixed(2) + " USDC. Run node setup.js and follow the instructions.");

  console.log("The client pays the agent for a report (agent REVENUE)...");
  let h = await s.payUsdc(w.client, w.agent.publicKey(), 5, "report sale");
  console.log("  " + s.txLink(h));

  console.log("The agent pays the supplier for data (agent EXPENSE)...");
  h = await s.payUsdc(w.agent, w.supplier.publicKey(), 2, "data purchase");
  console.log("  " + s.txLink(h));

  await printPnL(w.agent.publicKey(), {
    [w.client.publicKey()]: "Client",
    [w.supplier.publicKey()]: "Supplier",
  });
})().catch((e) => console.log("ERROR:", e.message));
