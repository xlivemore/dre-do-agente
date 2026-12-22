// Basic helpers to talk to the Stellar test network.
const fs = require("fs");
const path = require("path");
const {
  Keypair, Horizon, TransactionBuilder, Networks, Operation, Asset, Memo, BASE_FEE,
} = require("@stellar/stellar-sdk");

const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");

// Circle's official USDC on the Stellar test network (testnet).
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");

// The keys stay only on your computer, in this file (never on GitHub: *.secret is ignored).
// These are TEST accounts. Never use this file with real money.
const WALLETS_FILE = path.join(__dirname, "..", "wallets.secret");
const LEGACY_WALLETS_FILE = path.join(__dirname, "..", "carteiras.secret"); // name used by early versions
const LEGACY_NAMES = { client: "cliente", agent: "agente", supplier: "fornecedor" };
const NAMES = ["client", "agent", "supplier"];

function readWallets() {
  const file = fs.existsSync(WALLETS_FILE) ? WALLETS_FILE : fs.existsSync(LEGACY_WALLETS_FILE) ? LEGACY_WALLETS_FILE : null;
  if (!file) return null;
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  const wallets = {};
  for (const name of NAMES) wallets[name] = Keypair.fromSecret(saved[name] || saved[LEGACY_NAMES[name]]);
  return wallets;
}

function saveWallets(wallets) {
  const data = {};
  for (const name of NAMES) data[name] = wallets[name].secret();
  fs.writeFileSync(WALLETS_FILE, JSON.stringify(data, null, 2));
}

async function accountExists(address) {
  try { await horizon.loadAccount(address); return true; }
  catch (e) { if (e.response && e.response.status === 404) return false; throw e; }
}

async function getTestXlm(address) {
  const r = await fetch("https://friendbot.stellar.org?addr=" + address);
  if (!r.ok) throw new Error("Friendbot refused (" + r.status + "). Wait 1 minute and try again.");
}

async function submit(wallet, operation, memo) {
  const account = await horizon.loadAccount(wallet.publicKey());
  let tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(operation)
    .setTimeout(60);
  if (memo) tx = tx.addMemo(Memo.text(memo));
  tx = tx.build();
  tx.sign(wallet);
  try {
    const r = await horizon.submitTransaction(tx);
    return r.hash;
  } catch (e) {
    const codes = e.response && e.response.data && e.response.data.extras
      ? JSON.stringify(e.response.data.extras.result_codes) : e.message;
    throw new Error("The network rejected the transaction: " + codes);
  }
}

async function hasUsdcTrustline(address) {
  const account = await horizon.loadAccount(address);
  return account.balances.some((b) => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer);
}

// On Stellar, an account must "accept" USDC before it can receive it (trustline).
async function acceptUsdc(wallet) {
  if (await hasUsdcTrustline(wallet.publicKey())) return null;
  return submit(wallet, Operation.changeTrust({ asset: USDC }));
}

async function usdcBalance(address) {
  const account = await horizon.loadAccount(address);
  const line = account.balances.find((b) => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer);
  return line ? parseFloat(line.balance) : 0;
}

async function payUsdc(from, toAddress, amount, memo) {
  return submit(from, Operation.payment({ destination: toAddress, asset: USDC, amount: String(amount) }), memo);
}

function txLink(hash) {
  return "https://stellar.expert/explorer/testnet/tx/" + hash;
}

module.exports = {
  horizon, USDC, NAMES, Keypair, readWallets, saveWallets, accountExists,
  getTestXlm, acceptUsdc, usdcBalance, payUsdc, txLink,
};
