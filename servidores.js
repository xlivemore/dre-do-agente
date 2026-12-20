// Liga dois servicos pagos via x402 (deixe esta janela aberta):
//   Fornecedor  http://localhost:3002/dados      custa 0,03 USDC
//   Agente      http://localhost:3001/relatorio  custa 0,10 USDC
// Para montar o relatorio, o AGENTE compra os dados do FORNECEDOR (pagando via x402).
// Assim o agente tem RECEITA (0,10) e DESPESA (0,03) de verdade, na rede.
const express = require("express");
const s = require("./src/stellar");
const { cobrarPor, fetchQuePaga, lerRecibo } = require("./src/x402");
const { criarDisjuntor } = require("./src/disjuntor");
const aprovacoes = require("./src/aprovacoes");

// Limites do disjuntor (em USDC). Mude aqui ou com variaveis de ambiente.
const LIMITES = {
  porPagamento: parseFloat(process.env.LIMITE_POR_PAGAMENTO || "0.05"),
  porDia: parseFloat(process.env.LIMITE_DIA || "1.00"),
};

const c = s.lerCarteiras();
if (!c) { console.log("Rode primeiro: node setup.js"); process.exit(1); }

// ---------- Fornecedor de dados ----------
const fornecedor = express();
fornecedor.use(cobrarPor({
  "GET /dados": { preco: "$0.03", recebedor: c.fornecedor.publicKey(), descricao: "Dados de mercado" },
  "GET /dados-premium": { preco: "$0.50", recebedor: c.fornecedor.publicKey(), descricao: "Dados premium (caro)" },
}));
fornecedor.get("/dados", (req, res) => {
  res.json({ fonte: "fornecedor", precos: { soja: 132.4, milho: 61.9, cafe: 1410.0 } });
});
fornecedor.get("/dados-premium", (req, res) => {
  res.json({ fonte: "fornecedor premium", precos: { soja: 132.41, milho: 61.93, cafe: 1410.25 } });
});

// ---------- Agente que vende relatorios ----------
const agente = express();
const { fetchPago, client } = fetchQuePaga(c.agente);
// O disjuntor roda antes de CADA pagamento que o agente fizer.
client.onBeforePaymentCreation(criarDisjuntor({
  endereco: c.agente.publicKey(),
  limites: LIMITES,
  perguntarDono: aprovacoes.perguntarDono,
}));
aprovacoes.ligarRotas(agente);
agente.use(cobrarPor({
  "GET /relatorio": { preco: "$0.10", recebedor: c.agente.publicKey(), descricao: "Relatorio do agente" },
}));
agente.get("/relatorio", async (req, res) => {
  try {
    console.log("[agente] Venda recebida. Comprando dados do fornecedor...");
    const premium = req.query.premium === "1";
    const r = await fetchPago("http://localhost:3002/" + (premium ? "dados-premium" : "dados"));
    if (!r.ok) throw new Error("fornecedor respondeu " + r.status);
    const dados = await r.json();
    const recibo = lerRecibo(r);
    if (recibo && recibo.transaction) console.log("[agente] Pagou o fornecedor: " + s.linkTx(recibo.transaction));
    res.json({ relatorio: "Resumo do dia", dados: dados.precos });
  } catch (e) {
    // Se o agente nao conseguir entregar, responde erro e o cliente NAO e cobrado.
    console.log("[agente] Falhou: " + e.message);
    res.status(502).json({ erro: "nao consegui montar o relatorio" });
  }
});

fornecedor.listen(3002, () => console.log("Fornecedor no ar: http://localhost:3002/dados (0,03 USDC)"));
agente.listen(3001, () => {
  console.log("Agente no ar:     http://localhost:3001/relatorio (0,10 USDC)");
  console.log("\nDisjuntor: limite " + LIMITES.porPagamento.toFixed(2) + " por pagamento, " + LIMITES.porDia.toFixed(2) + " por dia, e nunca deixar o lucro negativo.");
  console.log("Aprovacoes no CELULAR (mesmo Wi-Fi), abra um destes links:");
  for (const l of aprovacoes.enderecosLocais(3001)) console.log("  " + l);
  console.log("\nAgora abra OUTRO terminal e rode: node cliente-x402.js   (ou: node cliente-x402.js premium)");
});
