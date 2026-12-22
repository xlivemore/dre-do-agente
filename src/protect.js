// "Protect your agent in 3 lines": plugs the circuit breaker into any x402 client.
//
//   const { protectAgent } = require("dre-do-agente");
//   protectAgent(client, { address: "G...", limits: { perPayment: 0.05, perDay: 1 }, app });
//   // done: before every payment, the breaker checks the agent's P&L on the network
//
// client:    an x402Client (package @x402/core) that the agent uses to pay.
// address:   the agent's Stellar address (G...), where the P&L is read from.
// limits:    { perPayment, perDay } in USDC.
// app:       (optional) Express app where the phone approval page is mounted.
// askOwner:  (optional) replaces the phone page with another way to ask the owner
//            (Telegram, Slack...); must return a Promise<boolean>.
// onEvent:   (optional) receives every breaker decision (for a dashboard or a log).
const { createBreaker } = require("./breaker");
const approvals = require("./approvals");

function protectAgent(client, { address, limits, app, askOwner, onEvent, readMovements } = {}) {
  if (!client || typeof client.onBeforePaymentCreation !== "function")
    throw new Error("protectAgent: pass an x402Client (package @x402/core).");
  if (!/^G[A-Z2-7]{55}$/.test(String(address)) && !readMovements)
    throw new Error("protectAgent: invalid agent Stellar address (starts with G, 56 characters).");
  if (!limits || !(limits.perPayment > 0) || !(limits.perDay > 0))
    throw new Error("protectAgent: set limits.perPayment and limits.perDay (in USDC, greater than zero).");
  if (app) approvals.mountRoutes(app);
  client.onBeforePaymentCreation(createBreaker({
    address,
    limits,
    askOwner: askOwner || approvals.askOwner,
    ...(onEvent ? { onEvent } : {}),
    ...(readMovements ? { readMovements } : {}),
  }));
  return client;
}

module.exports = { protectAgent };
