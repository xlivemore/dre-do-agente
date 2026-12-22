// 30-second demo with NO wallet and NO internet: the real circuit breaker code,
// with the Stellar statement and the owner's phone simulated in memory.
// Usage: npm run demo:offline   (or: node offline-demo.js)
const { createBreaker, withSale } = require("./src/breaker");

const AGENT = "GAGENT", CLIENT = "GCLIENT", SUPPLIER = "GSUPPLIER";
const now = () => new Date().toISOString();
const signed = (v) => (v >= 0 ? "PROFIT +" : "LOSS -") + Math.abs(v).toFixed(2);

// The agent's statement (what Horizon would return): four sales already made today.
const statement = [
  { from: CLIENT, to: AGENT, amount: 0.10, at: now() }, { from: AGENT, to: SUPPLIER, amount: 0.03, at: now() },
  { from: CLIENT, to: AGENT, amount: 0.10, at: now() }, { from: AGENT, to: SUPPLIER, amount: 0.03, at: now() },
  { from: CLIENT, to: AGENT, amount: 0.10, at: now() }, { from: AGENT, to: SUPPLIER, amount: 0.03, at: now() },
  { from: CLIENT, to: AGENT, amount: 0.10, at: now() }, { from: AGENT, to: SUPPLIER, amount: 0.03, at: now() },
];

// The owner's phone, scripted: answers for each request in order.
const answers = [];
const breaker = createBreaker({
  address: AGENT,
  limits: { perPayment: 0.05, perDay: 1.0 },
  readMovements: async () => statement,
  askOwner: async (r) => {
    const a = answers.shift();
    console.log("  [phone] Pay " + r.amount.toFixed(2) + " USDC? " + r.impact);
    console.log("  [phone] Owner: " + (a === null ? "(no answer in 90 s)" : a ? "APPROVE" : "DENY"));
    return a === true;
  },
});

// One sale: the agent buys data (through the breaker) and, only if it got the data, charges the client.
async function sale(title, dataPrice, ownerAnswer) {
  console.log("\n" + title);
  if (ownerAnswer !== undefined) answers.push(ownerAnswer);
  const r = await withSale(0.10, () => breaker({ selectedRequirements: { amount: String(Math.round(dataPrice * 1e7)), payTo: SUPPLIER } }));
  if (r && r.abort) { console.log("  Result: no data bought, the client is NOT charged."); return; }
  statement.push({ from: AGENT, to: SUPPLIER, amount: dataPrice, at: now() });
  statement.push({ from: CLIENT, to: AGENT, amount: 0.10, at: now() });
  console.log("  Result: report delivered. Sale 0.10, cost " + dataPrice.toFixed(2) + " -> " + signed(0.10 - dataPrice));
}

(async () => {
  console.log("DRE do Agente - offline demo (simulated network, real breaker code)");
  console.log("Agent sells reports for 0.10 USDC. Limits: 0.05 per payment, 1.00 per day.");
  await sale("1) Normal sale: data costs 0.03", 0.03);
  await sale("2) Expensive data (0.50) for a 0.10 sale - owner DENIES", 0.50, false);
  await sale("3) Same purchase - owner APPROVES on purpose", 0.50, true);
  await sale("4) Same purchase - owner does not answer", 0.50, null);

  let revenue = 0, expenses = 0;
  for (const m of statement) m.to === AGENT ? (revenue += m.amount) : (expenses += m.amount);
  console.log("\n========= AGENT P&L (today) =========");
  console.log("REVENUE        +" + revenue.toFixed(2) + " USDC");
  console.log("EXPENSES       -" + expenses.toFixed(2) + " USDC");
  console.log("NET PROFIT     " + signed(revenue - expenses) + " USDC");
  console.log("Without the breaker, sales 2 and 4 would have cost another LOSS -0.80.");
  console.log("\nSee it on the real Stellar testnet: https://xlivemore.github.io/dre-do-agente/?demo=1");
})();
