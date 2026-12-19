// Funcoes basicas para falar com a rede de teste da Stellar.
const fs = require("fs");
const path = require("path");
const {
  Keypair, Horizon, TransactionBuilder, Networks, Operation, Asset, Memo, BASE_FEE,
} = require("@stellar/stellar-sdk");

const rede = new Horizon.Server("https://horizon-testnet.stellar.org");

// USDC oficial da Circle na rede de teste (testnet) da Stellar.
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");

// As chaves ficam so no seu computador, neste arquivo (fora do GitHub).
// Sao contas de TESTE. Nunca use este arquivo com dinheiro de verdade.
const ARQUIVO_CARTEIRAS = path.join(__dirname, "..", "carteiras.secret");
const NOMES = ["cliente", "agente", "fornecedor"];

function lerCarteiras() {
  if (!fs.existsSync(ARQUIVO_CARTEIRAS)) return null;
  const salvas = JSON.parse(fs.readFileSync(ARQUIVO_CARTEIRAS, "utf8"));
  const carteiras = {};
  for (const nome of NOMES) carteiras[nome] = Keypair.fromSecret(salvas[nome]);
  return carteiras;
}

function salvarCarteiras(carteiras) {
  const dados = {};
  for (const nome of NOMES) dados[nome] = carteiras[nome].secret();
  fs.writeFileSync(ARQUIVO_CARTEIRAS, JSON.stringify(dados, null, 2));
}

async function contaExiste(endereco) {
  try { await rede.loadAccount(endereco); return true; }
  catch (e) { if (e.response && e.response.status === 404) return false; throw e; }
}

async function pedirXlmDeTeste(endereco) {
  const r = await fetch("https://friendbot.stellar.org?addr=" + endereco);
  if (!r.ok) throw new Error("Friendbot recusou (" + r.status + "). Espere 1 minuto e tente de novo.");
}

async function enviar(carteira, operacao, memo) {
  const conta = await rede.loadAccount(carteira.publicKey());
  let tx = new TransactionBuilder(conta, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(operacao)
    .setTimeout(60);
  if (memo) tx = tx.addMemo(Memo.text(memo));
  tx = tx.build();
  tx.sign(carteira);
  try {
    const r = await rede.submitTransaction(tx);
    return r.hash;
  } catch (e) {
    const codigos = e.response && e.response.data && e.response.data.extras
      ? JSON.stringify(e.response.data.extras.result_codes) : e.message;
    throw new Error("A rede recusou a transacao: " + codigos);
  }
}

async function temLinhaUSDC(endereco) {
  const conta = await rede.loadAccount(endereco);
  return conta.balances.some(b => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer);
}

// Na Stellar, uma conta precisa "aceitar" o USDC antes de poder recebe-lo (trustline).
async function aceitarUSDC(carteira) {
  if (await temLinhaUSDC(carteira.publicKey())) return null;
  return enviar(carteira, Operation.changeTrust({ asset: USDC }));
}

async function saldoUSDC(endereco) {
  const conta = await rede.loadAccount(endereco);
  const linha = conta.balances.find(b => b.asset_code === USDC.code && b.asset_issuer === USDC.issuer);
  return linha ? parseFloat(linha.balance) : 0;
}

async function pagarUSDC(de, paraEndereco, valor, motivo) {
  return enviar(de, Operation.payment({ destination: paraEndereco, asset: USDC, amount: String(valor) }), motivo);
}

function linkTx(hash) {
  return "https://stellar.expert/explorer/testnet/tx/" + hash;
}

module.exports = {
  rede, USDC, NOMES, Keypair, lerCarteiras, salvarCarteiras, contaExiste,
  pedirXlmDeTeste, aceitarUSDC, saldoUSDC, pagarUSDC, linkTx,
};
