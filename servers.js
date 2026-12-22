// Starts two services paid via x402 (keep this window open):
//   Supplier  http://localhost:3002/data     costs 0.03 USDC
//   Agent     http://localhost:3001/report   costs 0.10 USDC
// To build the report, the AGENT buys the data from the SUPPLIER (paying via x402).
// So the agent has real REVENUE (0.10) and a real EXPENSE (0.03), on the network.
const express = require("express");
const path = require("path");
const s = require("./src/stellar");
const { chargeFor, payingFetch, readReceipt } = require("./src/x402");
const { protectAgent } = require("./src/protect");
const { withSale } = require("./src/breaker");
const approvals = require("./src/approvals");
const REPORT_PRICE = 0.10; // USDC the client pays per report

// Circuit breaker limits (in USDC). Change them here or with environment variables.
const LIMITS = {
  perPayment: parseFloat(process.env.LIMIT_PER_PAYMENT || "0.05"),
  perDay: parseFloat(process.env.LIMIT_PER_DAY || "1.00"),
};

const w = s.readWallets();
if (!w) { console.log("Run first: node setup.js"); process.exit(1); }

// ---------- Data supplier ----------
const supplier = express();
supplier.use(chargeFor({
  "GET /data": { price: "$0.03", payTo: w.supplier.publicKey(), description: "Market data" },
  "GET /data-premium": { price: "$0.50", payTo: w.supplier.publicKey(), description: "Premium data (expensive)" },
}));
supplier.get("/data", (req, res) => {
  res.json({ source: "supplier", prices: { soybeans: 132.4, corn: 61.9, coffee: 1410.0 } });
});
supplier.get("/data-premium", (req, res) => {
  res.json({ source: "premium supplier", prices: { soybeans: 132.41, corn: 61.93, coffee: 1410.25 } });
});

// ---------- Agent that sells reports ----------
const agent = express();
const { fetchWithPayment, client } = payingFetch(w.agent);
const events = []; // latest circuit breaker decisions, for the dashboard
// Dashboard: http://localhost:3001  (reads the P&L straight from the network and shows the breaker live)
agent.use(express.static(path.join(__dirname, "docs")));
agent.get("/api/state", (req, res) => {
  res.json({ agent: w.agent.publicKey(), limits: LIMITS, pending: approvals.pendingCount(), events });
});
// The breaker runs before EVERY payment the agent makes (the same function any other agent would use).
protectAgent(client, {
  address: w.agent.publicKey(),
  limits: LIMITS,
  app: agent, // mounts the phone approval page on this server
  onEvent: (e) => { events.unshift(e); events.length = Math.min(events.length, 20); },
});
agent.use(chargeFor({
  "GET /report": { price: "$" + REPORT_PRICE.toFixed(2), payTo: w.agent.publicKey(), description: "Agent report" },
}));
agent.get("/report", async (req, res) => {
  try {
    console.log("[agent] Sale received. Buying data from the supplier...");
    const premium = req.query.premium === "1";
    // Tells the breaker this purchase serves a 0.10 sale: if the cost goes above that, the sale would lose money.
    const r = await withSale(REPORT_PRICE, () => fetchWithPayment("http://localhost:3002/" + (premium ? "data-premium" : "data")));
    if (!r.ok) throw new Error("supplier answered " + r.status);
    const data = await r.json();
    const receipt = readReceipt(r);
    if (receipt && receipt.transaction) console.log("[agent] Paid the supplier: " + s.txLink(receipt.transaction));
    res.json({ report: "Daily summary", data: data.prices });
  } catch (e) {
    // If the agent cannot deliver, it answers with an error and the client is NOT charged.
    console.log("[agent] Failed: " + e.message);
    res.status(502).json({ error: "could not build the report" });
  }
});

// If the port is busy (an old server is still running), say so and exit.
function portBusy(port) {
  return (e) => {
    if (e && e.code === "EADDRINUSE") console.log("ERROR: port " + port + " is busy. Close the old server (in PowerShell: Stop-Process -Name node) and run again.");
    else if (e) console.log("ERROR starting port " + port + ": " + e.message);
    process.exit(1);
  };
}
supplier.listen(3002, (e) => {
  if (e) return portBusy(3002)(e);
  console.log("Supplier running:  http://localhost:3002/data (0.03 USDC)");
}).on("error", portBusy(3002));
agent.listen(3001, (e) => {
  if (e) return portBusy(3001)(e);
  console.log("Agent running:     http://localhost:3001/report (0.10 USDC)");
  console.log("P&L DASHBOARD:     http://localhost:3001  (open it in the computer's browser)");
  console.log("\nCircuit breaker: limit " + LIMITS.perPayment.toFixed(2) + " per payment, " + LIMITS.perDay.toFixed(2) + " per day, profit never negative, no sale at a loss.");
  console.log("Approvals on the PHONE (same Wi-Fi), open one of these links:");
  for (const l of approvals.localLinks(3001)) console.log("  " + l);
  console.log("\nNow open ANOTHER terminal and run: node client-x402.js   (or: node client-x402.js premium)");
  // The agent pays the supplier BEFORE the client pays it: with no balance the sale fails
  // and, with zero profit, the breaker would ask for approval even for a normal purchase.
  s.usdcBalance(w.agent.publicKey()).then((balance) => {
    if (balance < 0.5) {
      console.log("\nWARNING: the agent has only " + balance.toFixed(2) + " USDC. It needs a balance to buy the data.");
      console.log("         Run first (in another terminal): node demo.js");
    }
  }).catch(() => {});
}).on("error", portBusy(3001));
