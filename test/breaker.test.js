// Automated tests: they run with no internet and no wallet (the network is simulated).
// Usage: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const s = require("../src/stellar");
const { readUsdcMovements } = require("../dre");
const { check, summarize, createBreaker } = require("../src/breaker");
const { translate } = require("../src/approvals");

const AG = "GAGENT", CL = "GCLIENT", SU = "GSUPPLIER";
const U = { asset_code: "USDC", asset_issuer: s.USDC.issuer };
const now = new Date().toISOString();
const limits = { perPayment: 0.05, perDay: 1 };

// Simulates a Horizon answer (one page of payments).
function fakeNetwork(records) {
  s.horizon.payments = () => ({ forAccount: () => ({ order: () => ({ limit: () => ({ call: async () => ({ records }) }) }) }) });
}

test("P&L: counts classic and x402 payments; ignores fake USDC and XLM", async () => {
  fakeNetwork([
    { type: "payment", ...U, from: CL, to: AG, amount: "5.0000000", transaction_hash: "a", created_at: now },
    { type: "payment", ...U, from: AG, to: SU, amount: "2.0000000", transaction_hash: "b", created_at: now },
    { type: "invoke_host_function", transaction_hash: "c", created_at: now,
      asset_balance_changes: [{ type: "transfer", ...U, from: CL, to: AG, amount: "0.1000000" }] },
    { type: "invoke_host_function", transaction_hash: "d", created_at: now,
      asset_balance_changes: [{ type: "transfer", ...U, from: AG, to: SU, amount: "0.0300000" }] },
    { type: "invoke_host_function", transaction_hash: "e", created_at: now,
      asset_balance_changes: [{ type: "transfer", asset_code: "USDC", asset_issuer: "GFAKE", from: CL, to: AG, amount: "99" }] },
    { type: "payment", asset_type: "native", from: CL, to: AG, amount: "50", transaction_hash: "f", created_at: now },
  ]);
  const movements = await readUsdcMovements(AG);
  assert.equal(movements.length, 4);
  assert.deepEqual(movements.map((m) => m.via), ["payment", "payment", "x402", "x402"]);
  const position = summarize(movements, AG);
  assert.equal(position.revenue.toFixed(2), "5.10");
  assert.equal(position.expenses.toFixed(2), "2.03");
  assert.equal(position.profit.toFixed(2), "3.07");
});

test("Breaker: a normal payment goes through without asking", () => {
  assert.deepEqual(check({ profit: 3, spentToday: 0.1 }, 0.03, limits), []);
});

test("Breaker: trips above the per-payment limit", () => {
  const r = check({ profit: 3, spentToday: 0 }, 0.5, limits);
  assert.equal(r.length, 1);
  assert.match(r[0], /above the per-payment limit of 0.05/);
});

test("Breaker: trips when today's spending would pass the daily limit", () => {
  const r = check({ profit: 3, spentToday: 0.99 }, 0.03, limits);
  assert.match(r.join(), /daily limit/);
});

test("Breaker: trips when profit would turn negative", () => {
  const r = check({ profit: 0.02, spentToday: 0 }, 0.03, limits);
  assert.match(r.join(), /profit would turn negative: LOSS -0.01/);
});

test("Breaker: spending from previous days does not count toward today's limit", () => {
  const twoDaysAgo = new Date(Date.now() - 86400000 * 2).toISOString();
  const position = summarize([{ from: AG, to: SU, amount: 0.9, at: twoDaysAgo }, { from: AG, to: SU, amount: 0.1, at: now }], AG);
  assert.equal(position.spentToday.toFixed(2), "0.10");
});

function breaker(revenue, expenses, ownerAnswer, events = []) {
  let request = null;
  const hook = createBreaker({
    address: AG, limits,
    askOwner: async (p) => { request = p; return ownerAnswer; },
    readMovements: async () => [{ from: CL, to: AG, amount: revenue, at: now }, { from: AG, to: SU, amount: expenses, at: now }],
    onEvent: (e) => events.push(e),
  });
  const req = (v) => ({ selectedRequirements: { amount: String(Math.round(v * 1e7)), payTo: SU } });
  return { pay: (v) => hook(req(v)), request: () => request };
}

test("Breaker: owner DENIES -> payment aborted; APPROVES -> released", async () => {
  const events = [];
  const denies = breaker(0.3, 0.06, false, events);
  const r1 = await denies.pay(0.5);
  assert.equal(r1.abort, true);
  assert.match(denies.request().impact, /If approved, today's profit goes from PROFIT \+0.24 to LOSS -0.26 USDC/);
  const approves = breaker(0.3, 0.06, true, events);
  assert.equal(await approves.pay(0.5), undefined);
  const normal = breaker(0.3, 0.06, false, events);
  assert.equal(await normal.pay(0.03), undefined);
  assert.deepEqual(events.map((e) => e.result), ["BLOCKED", "APPROVED_BY_OWNER", "PAID"]);
});

test("Breaker: if the network cannot be read, the payment does NOT happen (fails closed)", async () => {
  const hook = createBreaker({
    address: AG, limits, askOwner: async () => true,
    readMovements: async () => { throw new Error("network down"); },
  });
  await assert.rejects(hook({ selectedRequirements: { amount: "300000", payTo: SU } }), /network down/);
});

test("Phone page: translates the reasons into Portuguese only when asked", () => {
  assert.equal(translate("payment of 0.50 is above the per-payment limit of 0.05", "pt"), "pagamento de 0.50 passa do limite de 0.05 por pagamento");
  assert.equal(translate("If approved, today's profit goes from PROFIT +0.24 to LOSS -0.26 USDC", "pt"),
    "Se aprovar, o lucro de hoje vai de LUCRO +0.24 para PERDA -0.26 USDC");
  assert.equal(translate("any text", "en"), "any text");
});

test("Phone page: no answer within 90 seconds = DENIED (payment blocked)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { askOwner, pendingCount } = require("../src/approvals");
  const answer = askOwner({ amount: 0.5, to: SU, reasons: ["test"], profitText: "PROFIT +1.00" });
  assert.equal(pendingCount(), 1);
  t.mock.timers.tick(89 * 1000);
  assert.equal(pendingCount(), 1, "still waiting for the owner at 89 s");
  t.mock.timers.tick(1000);
  assert.equal(await answer, false);
  assert.equal(pendingCount(), 0);
});

test("protectAgent: plugs the breaker into an x402Client in 1 call (and blocks the expensive payment)", async () => {
  const { protectAgent } = require("..");
  const { x402Client } = require("@x402/core/client");
  // 1) Works with the official x402 client (the hook exists and the same client is returned).
  const real = new x402Client();
  assert.equal(protectAgent(real, { address: "G" + "A".repeat(55), limits, askOwner: async () => false }), real);
  // 2) The registered hook blocks the expensive payment when the owner denies.
  let hook;
  const fake = { onBeforePaymentCreation: (h) => { hook = h; } };
  protectAgent(fake, {
    address: AG, limits, askOwner: async () => false,
    readMovements: async () => [{ from: CL, to: AG, amount: 1, at: now }],
  });
  const r = await hook({ selectedRequirements: { amount: "5000000", payTo: SU } });
  assert.equal(r.abort, true);
  // 3) Rejects a wrong configuration instead of running unprotected.
  assert.throws(() => protectAgent({}, { address: AG, limits }), /x402Client/);
  assert.throws(() => protectAgent(real, { address: "not-an-address", limits }), /address/);
  assert.throws(() => protectAgent(real, { address: "G" + "A".repeat(55), limits: {} }), /limits/);
});

test("Sale margin: a purchase that makes the sale lose money trips, even with a high total profit", async () => {
  const { withSale } = require("../src/breaker");
  // High total profit (+10) and loose limits: only the sale rule can trip.
  const loose = { perPayment: 5, perDay: 50 };
  let request = null;
  const hook = createBreaker({
    address: AG, limits: loose,
    askOwner: async (p) => { request = p; return false; },
    readMovements: async () => [{ from: CL, to: AG, amount: 10, at: now }],
  });
  const req = (v) => ({ selectedRequirements: { amount: String(Math.round(v * 1e7)), payTo: SU } });
  // 0.10 sale buying 0.03 of data: goes through.
  assert.equal(await withSale(0.10, () => hook(req(0.03))), undefined);
  // 0.10 sale buying 0.50 of data: trips on the sale margin.
  const r = await withSale(0.10, () => hook(req(0.50)));
  assert.equal(r.abort, true);
  assert.match(request.reasons.join(), /the sale of 0.10 would lose money: costs 0.50, LOSS -0.40/);
  assert.equal(request.reasons.length, 1, "only the sale rule tripped");
  // Two purchases in the same sale add up: 0.06 + 0.06 > 0.10.
  request = null;
  await withSale(0.10, async () => { await hook(req(0.06)); await hook(req(0.06)); });
  assert.match(request.reasons.join(), /costs 0.12/);
  assert.equal(translate(request.reasons[0], "pt"), "a venda de 0.10 daria prejuízo: custos de 0.12, PERDA -0.02");
});

test("Simultaneous payments: the second one cannot pass the same check (reservation)", async () => {
  // Spent today 0.97, daily limit 1.00: only ONE payment of 0.02 fits.
  let asked = 0;
  const hook = createBreaker({
    address: AG, limits,
    askOwner: async () => { asked++; return false; },
    readMovements: async () => [{ from: CL, to: AG, amount: 5, at: now }, { from: AG, to: SU, amount: 0.97, at: now }],
  });
  const req = { selectedRequirements: { amount: "200000", payTo: SU } };
  const [a, b] = await Promise.all([hook(req), hook(req)]);
  assert.equal(a, undefined, "the first one goes through");
  assert.equal(b.abort, true, "the second one is stopped by the daily limit");
  assert.equal(asked, 1);
  // A denied payment reserves nothing: a new payment still sees only the first reservation.
  const c = await hook(req);
  assert.equal(c.abort, true);
});

test("Sale margin works inside the official x402Client (the blocked payment is never created)", async () => {
  const { x402Client } = require("@x402/core/client");
  const { protectAgent, withSale } = require("..");
  const client = new x402Client();
  client.setSpendControls(false); // the fake scheme below does not declare the default asset
  let created = 0;
  client.register("stellar:*", { scheme: "exact", createPaymentPayload: async () => { created++; return { x402Version: 2, payload: {} }; } });
  let reason = "";
  protectAgent(client, {
    address: AG, limits: { perPayment: 5, perDay: 50 },
    askOwner: async (p) => { reason = p.reasons.join(); return false; },
    readMovements: async () => [{ from: CL, to: AG, amount: 10, at: now }],
  });
  const paymentRequired = (amount) => ({ x402Version: 2, resource: { url: "http://x/data" }, accepts: [{ scheme: "exact", network: "stellar:testnet", amount, asset: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", payTo: SU, maxTimeoutSeconds: 300, extra: {} }] });
  await withSale(0.10, () => client.createPaymentPayload(paymentRequired("300000")));
  await assert.rejects(withSale(0.10, () => client.createPaymentPayload(paymentRequired("5000000"))), /abort/i);
  assert.equal(created, 1);
  assert.match(reason, /the sale of 0.10 would lose money/);
});

test("Reservation: removed when the payment appears in the statement (no double counting)", async () => {
  // Spent today 0.90, daily limit 1.00. Pays 0.05: reserves 0.05.
  const statement = [{ from: CL, to: AG, amount: 5, at: now }, { from: AG, to: SU, amount: 0.90, at: now }];
  let asked = 0;
  const hook = createBreaker({
    address: AG, limits: { perPayment: 1, perDay: 1 },
    askOwner: async () => { asked++; return false; },
    readMovements: async () => statement,
  });
  const req = { selectedRequirements: { amount: "500000", payTo: SU } };
  assert.equal(await hook(req), undefined); // 0.90 + 0.05 = 0.95: goes through
  // The payment reaches the statement. Without the fix it would count 0.90 + 0.05 (statement) + 0.05 (reservation) + 0.05 = 1.05.
  statement.push({ from: AG, to: SU, amount: 0.05, at: new Date().toISOString() });
  assert.equal(await hook(req), undefined, "0.95 + 0.05 = 1.00: still within the limit");
  assert.equal(asked, 0);
});
