const { Keypair, Horizon, TransactionBuilder, Networks, Operation, Asset, Memo, BASE_FEE } = require("@stellar/stellar-sdk");
const rede = new Horizon.Server("https://horizon-testnet.stellar.org");

async function criarConta(nome) {
  const kp = Keypair.random();
  const r = await fetch("https://friendbot.stellar.org?addr=" + kp.publicKey());
  if (!r.ok) throw new Error("Friendbot falhou para " + nome);
  console.log(nome.padEnd(12), kp.publicKey());
  return kp;
}

async function pagar(de, para, valor, motivo) {
  const conta = await rede.loadAccount(de.publicKey());
  const tx = new TransactionBuilder(conta, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: para.publicKey(), asset: Asset.native(), amount: String(valor) }))
    .addMemo(Memo.text(motivo))
    .setTimeout(30)
    .build();
  tx.sign(de);
  const r = await rede.submitTransaction(tx);
  console.log("Pago:", valor, "XLM -", motivo, "| hash:", r.hash);
}

(async () => {
  console.log("1) Criando contas na rede de teste...");
  const cliente = await criarConta("Cliente");
  const agente = await criarConta("Agente IA");
  const fornecedor = await criarConta("Fornecedor");

  console.log("\n2) Movimentando dinheiro...");
  await pagar(cliente, agente, 50, "venda relatorio");
  await pagar(agente, fornecedor, 20, "compra dados");

  console.log("\n3) Lendo o extrato do agente na Stellar...");
  const nomes = { [cliente.publicKey()]: "Cliente", [fornecedor.publicKey()]: "Fornecedor" };
  const extrato = await rede.payments().forAccount(agente.publicKey()).limit(50).call();
  let receita = 0, despesa = 0;
  for (const p of extrato.records) {
    if (p.type !== "payment") continue;
    const valor = parseFloat(p.amount);
    if (p.to === agente.publicKey()) { receita += valor; console.log("  RECEITA  +" + valor.toFixed(2), "de", nomes[p.from]); }
    if (p.from === agente.publicKey()) { despesa += valor; console.log("  DESPESA  -" + valor.toFixed(2), "para", nomes[p.to]); }
  }
  const lucro = receita - despesa;
  console.log("\n===== DRE DO AGENTE =====");
  console.log("RECEITA        +" + receita.toFixed(2) + " XLM");
  console.log("DESPESA        -" + despesa.toFixed(2) + " XLM");
  console.log("LUCRO LIQUIDO  " + (lucro >= 0 ? "GANHO +" : "PERDA -") + Math.abs(lucro).toFixed(2) + " XLM");
})().catch(e => console.log("ERRO:", e.message));