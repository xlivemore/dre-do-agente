// Financial circuit breaker for the agent.
// Runs BEFORE every x402 payment and looks at the agent's P&L on the network.
// It trips (asks the owner for approval on the phone) when:
//   1) the payment is above the per-payment limit, or
//   2) today's spending would go over the daily limit, or
//   3) after paying, the agent's total profit would turn negative, or
//   4) the purchase would make the SALE it serves lose money (sale margin),
//      when the agent declares the sale with withSale(price, ...).
// If the owner denies, or does not answer in time, the payment does NOT happen.
const { AsyncLocalStorage } = require("node:async_hooks");
const { readUsdcMovements } = require("../dre");

// Sale in progress: the agent says "I am serving a sale of X" and the breaker
// knows how much that sale can spend without losing money.
const currentSale = new AsyncLocalStorage();
function withSale(revenue, fn) {
  return currentSale.run({ revenue, spent: 0 }, fn);
}

// An approved payment takes a few seconds to show up in the network statement.
// Until then its amount is "reserved" and counted, so two payments made at the
// same time cannot pass the same check. The reservation is removed as soon as the
// payment appears in the statement (same amount and recipient), so it is never
// counted twice; RESERVATION_MS is only the maximum time, in case it never happens.
const RESERVATION_MS = 5 * 60 * 1000;

const USDC_UNITS = 1e7; // USDC on Stellar has 7 decimal places

function isTodayUTC(date) {
  return new Date(date).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
}

// Works out the agent's position from its statement.
function summarize(movements, address) {
  let revenue = 0, expenses = 0, spentToday = 0, revenueToday = 0;
  for (const m of movements) {
    if (m.to === address) { revenue += m.amount; if (m.at && isTodayUTC(m.at)) revenueToday += m.amount; }
    else if (m.from === address) {
      expenses += m.amount;
      if (m.at && isTodayUTC(m.at)) spentToday += m.amount;
    }
  }
  return { revenue, expenses, profit: revenue - expenses, spentToday, profitToday: revenueToday - spentToday };
}

// Decides whether a payment goes straight through or needs the owner.
// Pure function (easy to test): returns the list of reasons to trip, empty if none.
function check(position, amount, limits, sale) {
  const reasons = [];
  if (amount > limits.perPayment)
    reasons.push("payment of " + amount.toFixed(2) + " is above the per-payment limit of " + limits.perPayment.toFixed(2));
  if (position.spentToday + amount > limits.perDay)
    reasons.push("today's spending would reach " + (position.spentToday + amount).toFixed(2) + "; daily limit is " + limits.perDay.toFixed(2));
  if (position.profit - amount < 0)
    reasons.push("profit would turn negative: LOSS -" + Math.abs(position.profit - amount).toFixed(2));
  if (sale && sale.spent + amount > sale.revenue)
    reasons.push("the sale of " + sale.revenue.toFixed(2) + " would lose money: costs " + (sale.spent + amount).toFixed(2) +
      ", LOSS -" + (sale.spent + amount - sale.revenue).toFixed(2));
  return reasons;
}

const signed = (v) => (v >= 0 ? "PROFIT +" : "LOSS -") + Math.abs(v).toFixed(2);

// Creates the hook that x402 calls before every payment.
// askOwner({ amount, to, reasons, profitText, impact }) -> Promise<boolean>
// onEvent(event) is optional: tells the dashboard what the breaker decided.
function createBreaker({ address, limits, askOwner, readMovements = readUsdcMovements, onEvent = () => {} }) {
  let reservations = [];          // approved payments that may not be in the statement yet
  let queue = Promise.resolve();  // one check at a time (no race between payments)
  // Drops expired reservations and those already in the statement; returns what is still reserved.
  const reserved = (movements) => {
    const now = Date.now();
    const used = new Set();
    reservations = reservations.filter((r) => {
      if (r.until <= now) return false;
      const i = movements.findIndex((m, k) => !used.has(k) && m.from === address && m.to === r.to &&
        Math.abs(m.amount - r.amount) < 1e-7 && m.at && new Date(m.at).getTime() >= r.since - 5000);
      if (i >= 0) { used.add(i); return false; } // already in the statement: do not count it again
      return true;
    });
    return reservations.reduce((sum, r) => sum + r.amount, 0);
  };

  return async ({ selectedRequirements: req }) => {
    const amount = Number(req.amount) / USDC_UNITS;
    const sale = currentSale.getStore();
    // 1) Check + reservation, one payment at a time.
    const checking = queue.then(async () => {
      const movements = await readMovements(address);
      const position = summarize(movements, address);
      const r = reserved(movements);
      position.spentToday += r; position.profit -= r; position.profitToday -= r;
      const reasons = check(position, amount, limits, sale);
      const reservation = { amount, to: req.payTo, since: Date.now(), until: Date.now() + RESERVATION_MS };
      reservations.push(reservation); // reserve now, even when asking the owner (removed if denied)
      return { position, reasons, reservation };
    });
    queue = checking.catch(() => {});
    const { position, reasons, reservation } = await checking;
    const profitText = signed(position.profit);
    // Information only (not a rule): the agent pays the supplier before the client pays it,
    // so the day can be negative for a few seconds in every normal sale.
    const impact = "If approved, today's profit goes from " + signed(position.profitToday) + " to " + signed(position.profitToday - amount) + " USDC";
    if (reasons.length === 0) {
      if (sale) sale.spent += amount;
      console.log("[breaker] OK: paying " + amount.toFixed(2) + " USDC (current profit " + profitText + ")");
      onEvent({ at: new Date().toISOString(), amount, result: "PAID", reasons: [], to: req.payTo });
      return;
    }
    // 2) Ask the owner (outside the queue: other payments are not stuck waiting).
    console.log("[breaker] TRIPPED: " + reasons.join("; "));
    const approved = await askOwner({ amount, to: req.payTo, reasons, profitText, impact });
    if (approved) {
      if (sale) sale.spent += amount;
      console.log("[breaker] Owner APPROVED. Payment released.");
      onEvent({ at: new Date().toISOString(), amount, result: "APPROVED_BY_OWNER", reasons, impact, to: req.payTo });
      return;
    }
    reservations = reservations.filter((x) => x !== reservation); // denied: nothing was spent
    console.log("[breaker] Payment BLOCKED (owner denied or did not answer).");
    onEvent({ at: new Date().toISOString(), amount, result: "BLOCKED", reasons, impact, to: req.payTo });
    return { abort: true, reason: "circuit breaker: " + reasons.join("; ") };
  };
}

module.exports = { createBreaker, check, summarize, withSale, RESERVATION_MS };
