// Saves a COPY of the agent's real payments in docs/demo.json.
// The public dashboard shows this copy with ?demo=1 (for example, if the testnet is reset).
// If "node servers.js" is running, it also saves the circuit breaker decisions.
// Usage: node save-demo.js
const fs = require("fs");
const path = require("path");
const s = require("./src/stellar");
const { readUsdcMovements } = require("./dre");

(async () => {
  const w = s.readWallets();
  if (!w) return console.log("Run first: node setup.js");
  const agent = w.agent.publicKey();
  const movements = await readUsdcMovements(agent);
  let events = [];
  try {
    const r = await fetch("http://localhost:3001/api/state");
    if (r.ok) events = (await r.json()).events;
  } catch { /* servers.js not running: save without events */ }
  const copy = { agent, savedAt: new Date().toISOString(), network: "stellar testnet", movements, events };
  const file = path.join(__dirname, "docs", "demo.json");
  fs.writeFileSync(file, JSON.stringify(copy, null, 1));
  console.log("Copy saved in docs/demo.json: " + movements.length + " payments, " + events.length + " circuit breaker decisions.");
})().catch((e) => console.log("ERROR:", e.message));
