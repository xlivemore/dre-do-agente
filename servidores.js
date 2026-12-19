// Liga dois servicos pagos via x402 (deixe esta janela aberta):
//   Fornecedor  http://localhost:3002/dados      custa 0,03 USDC
//   Agente      http://localhost:3001/relatorio  custa 0,10 USDC
// Para montar o relatorio, o AGENTE compra os dados do FORNECEDOR (pagando via x402).
// Assim o agente tem RECEITA (0,10) e DESPESA (0,03) de verdade, na rede.
const express = require("express");
const s = require("./src/stellar");
const { cobrarPor, fetchQuePaga, lerRecibo } = require("./src/x402");

const c = s.lerCarteiras();
if (!c) { console.log("Rode primeiro: node setup.js"); process.exit(1); }

// ---------- Fornecedor de dados ----------
const fornecedor = express();
fornecedor.use(cobrarPor({
  "GET /dados": { preco: "$0.03", recebedor: c.fornecedor.publicKey(), descricao: "Dados de mercado" },
}));
fornecedor.get("/dados", (req, res) => {
  res.json({ fonte: "fornecedor", precos: { soja: 132.4, milho: 61.9, cafe: 1410.0 } });
});

// ---------- Agente que vende relatorios ----------
const agente = express();
const { fetchPago } = fetchQuePaga(c.agente);
agente.use(cobrarPor({
  "GET /relatorio": { preco: "$0.10", recebedor: c.agente.publicKey(), descricao: "Relatorio do agente" },
}));
agente.get("/relatorio", async (req, res) => {
  try {
    console.log("[agente] Venda recebida. Comprando dados do fornecedor...");
    const r = await fetchPago("http://localhost:3002/dados");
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
  console.log("\nAgora abra OUTRO terminal e rode: node cliente-x402.js");
});
