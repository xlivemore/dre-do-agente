// The agent's P&L (DRE): reads the USDC payment statement straight from the Stellar network.
// It sees both ways of paying USDC on Stellar:
//   - classic payment (operation "payment")
//   - x402 payment (Soroban token transfer: operation "invoke_host_function")
// Usage: node dre.js            (agent saved in wallets.secret)
//        node dre.js G...       (any Stellar testnet address)
const s = require("./src/stellar");

function isUsdc(item) {
  return item.asset_code === s.USDC.code && item.asset_issuer === s.USDC.issuer;
}

// Collects every USDC movement of the account in a single format.
async function readUsdcMovements(address) {
  const list = [];
  let page = await s.horizon.payments().forAccount(address).order("asc").limit(200).call();
  while (page.records.length) {
    for (const p of page.records) {
      if (p.type === "payment" && isUsdc(p)) {
        list.push({ from: p.from, to: p.to, amount: parseFloat(p.amount), via: "payment", hash: p.transaction_hash, at: p.created_at });
      } else if (p.type === "invoke_host_function" && Array.isArray(p.asset_balance_changes)) {
        for (const m of p.asset_balance_changes) {
          if (m.type === "transfer" && isUsdc(m) && (m.to === address || m.from === address)) {
            list.push({ from: m.from, to: m.to, amount: parseFloat(m.amount), via: "x402", hash: p.transaction_hash, at: p.created_at });
          }
        }
      }
    }
    if (page.records.length < 200) break;
    page = await page.next();
  }
  return list;
}

async function printPnL(address, names = {}) {
  const movements = await readUsdcMovements(address);
  let revenue = 0, expenses = 0;
  const name = (a) => names[a] || a.slice(0, 6) + "...";
  console.log("\nAgent statement " + address.slice(0, 6) + "..." + address.slice(-4) + " (USDC):");
  for (const m of movements) {
    const via = m.via === "x402" ? "  [x402]" : "";
    if (m.to === address) {
      revenue += m.amount;
      console.log("  REVENUE  +" + m.amount.toFixed(2) + "  from " + name(m.from) + via);
    } else if (m.from === address) {
      expenses += m.amount;
      console.log("  EXPENSE  -" + m.amount.toFixed(2) + "  to " + name(m.to) + via);
    }
  }
  const profit = revenue - expenses;
  console.log("\n========= AGENT P&L =========");
  console.log("REVENUE          +" + revenue.toFixed(2) + " USDC");
  console.log("EXPENSES         -" + expenses.toFixed(2) + " USDC");
  console.log("NET PROFIT       " + (profit >= 0 ? "PROFIT +" : "LOSS -") + Math.abs(profit).toFixed(2) + " USDC");
  console.log("=============================");
  console.log("(Network fees paid in XLM are left out of the P&L: they are fractions of a cent.)");
  return { revenue, expenses, profit };
}

module.exports = { printPnL, readUsdcMovements };

if (require.main === module) {
  (async () => {
    let address = process.argv[2];
    if (!address) {
      const w = s.readWallets();
      if (!w) return console.log("Run first: node setup.js (or pass an address: node dre.js G...)");
      address = w.agent.publicKey();
    }
    await printPnL(address);
  })().catch((e) => console.log("ERROR:", e.message));
}
