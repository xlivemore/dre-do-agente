// First prototype: a P&L in XLM with three fresh testnet accounts (no USDC, no x402).
// Usage: node examples/dre-xlm.js
const { Keypair, Horizon, TransactionBuilder, Networks, Operation, Asset, Memo, BASE_FEE } = require("@stellar/stellar-sdk");
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");

async function createAccount(name) {
  const kp = Keypair.random();
  const r = await fetch("https://friendbot.stellar.org?addr=" + kp.publicKey());
  if (!r.ok) throw new Error("Friendbot failed for " + name);
  console.log(name.padEnd(12), kp.publicKey());
  return kp;
}

async function pay(from, to, amount, memo) {
  const account = await horizon.loadAccount(from.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: to.publicKey(), asset: Asset.native(), amount: String(amount) }))
    .addMemo(Memo.text(memo))
    .setTimeout(30)
    .build();
  tx.sign(from);
  const r = await horizon.submitTransaction(tx);
  console.log("Paid:", amount, "XLM -", memo, "| hash:", r.hash);
}

(async () => {
  console.log("1) Creating accounts on the test network...");
  const client = await createAccount("Client");
  const agent = await createAccount("AI agent");
  const supplier = await createAccount("Supplier");

  console.log("\n2) Moving money...");
  await pay(client, agent, 50, "report sale");
  await pay(agent, supplier, 20, "data purchase");

  console.log("\n3) Reading the agent's statement on Stellar...");
  const names = { [client.publicKey()]: "Client", [supplier.publicKey()]: "Supplier" };
  const statement = await horizon.payments().forAccount(agent.publicKey()).limit(50).call();
  let revenue = 0, expenses = 0;
  for (const p of statement.records) {
    if (p.type !== "payment") continue;
    const amount = parseFloat(p.amount);
    if (p.to === agent.publicKey()) { revenue += amount; console.log("  REVENUE  +" + amount.toFixed(2), "from", names[p.from]); }
    if (p.from === agent.publicKey()) { expenses += amount; console.log("  EXPENSE  -" + amount.toFixed(2), "to", names[p.to]); }
  }
  const profit = revenue - expenses;
  console.log("\n===== AGENT P&L =====");
  console.log("REVENUE        +" + revenue.toFixed(2) + " XLM");
  console.log("EXPENSES       -" + expenses.toFixed(2) + " XLM");
  console.log("NET PROFIT     " + (profit >= 0 ? "PROFIT +" : "LOSS -") + Math.abs(profit).toFixed(2) + " XLM");
})().catch((e) => console.log("ERROR:", e.message));
