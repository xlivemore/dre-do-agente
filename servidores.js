// Liga dois servicos pagos via x402 (deixe esta janela aberta):
//   Fornecedor  http://localhost:3002/dados      custa 0,03 USDC
//   Agente      http://localhost:3001/relatorio  custa 0,10 USDC
// Para montar o relatorio, o AGENTE compra os dados do FORNECEDOR (pagando via x402).
// Assim o agente tem RECEITA (0,10) e DESPESA (0,03) de verdade, na rede.
const express = require("express");
const s = require("./src/stellar");
const { cobrarPor, fetchQuePaga, lerRecibo } = require("./src/x402");
const { protegerAgente } = require("./src/proteger");
const { comVenda } = require("./src/disjuntor");
const PRECO_RELATORIO = 0.10; // USDC que o cliente paga por relatorio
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
const eventos = []; // ultimas decisoes do disjuntor, para o painel
// Painel: http://localhost:3001  (le o DRE direto da rede e mostra o disjuntor ao vivo)
agente.use(express.static(require("path").join(__dirname, "docs")));
agente.get("/api/estado", (req, res) => {
  res.json({ agente: c.agente.publicKey(), limites: LIMITES, pendentes: aprovacoes.quantosPendentes(), eventos });
});
// O disjuntor roda antes de CADA pagamento que o agente fizer (a mesma funcao que outro agente usaria).
protegerAgente(client, {
  endereco: c.agente.publicKey(),
  limites: LIMITES,
  app: agente, // liga a pagina de aprovacao do celular neste servidor
  aoEvento: (e) => { eventos.unshift(e); eventos.length = Math.min(eventos.length, 20); },
});
agente.use(cobrarPor({
  "GET /relatorio": { preco: "$" + PRECO_RELATORIO.toFixed(2), recebedor: c.agente.publicKey(), descricao: "Relatorio do agente" },
}));
agente.get("/relatorio", async (req, res) => {
  try {
    console.log("[agente] Venda recebida. Comprando dados do fornecedor...");
    const premium = req.query.premium === "1";
    // Diz ao disjuntor que esta compra atende uma venda de 0,10: se o custo passar disso, a venda daria prejuizo.
    const r = await comVenda(PRECO_RELATORIO, () => fetchPago("http://localhost:3002/" + (premium ? "dados-premium" : "dados")));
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

// Se a porta estiver ocupada (servidor antigo ainda ligado), avisa e sai.
function portaOcupada(porta) {
  return (e) => {
    if (e && e.code === "EADDRINUSE") console.log("ERRO: a porta " + porta + " esta ocupada. Feche o servidor antigo (no PowerShell: Stop-Process -Name node) e rode de novo.");
    else if (e) console.log("ERRO ao ligar a porta " + porta + ": " + e.message);
    process.exit(1);
  };
}
fornecedor.listen(3002, (e) => {
  if (e) return portaOcupada(3002)(e);
  console.log("Fornecedor no ar: http://localhost:3002/dados (0,03 USDC)");
}).on("error", portaOcupada(3002));
agente.listen(3001, (e) => {
  if (e) return portaOcupada(3001)(e);
  console.log("Agente no ar:     http://localhost:3001/relatorio (0,10 USDC)");
  console.log("PAINEL do DRE:    http://localhost:3001  (abra no navegador do notebook)");
  console.log("\nDisjuntor: limite " + LIMITES.porPagamento.toFixed(2) + " por pagamento, " + LIMITES.porDia.toFixed(2) + " por dia, e nunca deixar o lucro negativo.");
  console.log("Aprovacoes no CELULAR (mesmo Wi-Fi), abra um destes links:");
  for (const l of aprovacoes.enderecosLocais(3001)) console.log("  " + l);
  console.log("\nAgora abra OUTRO terminal e rode: node cliente-x402.js   (ou: node cliente-x402.js premium)");
  // O agente paga o fornecedor ANTES de receber do cliente: sem saldo, a venda falha
  // e, com lucro zero, o disjuntor pediria aprovacao ate para a compra normal.
  s.saldoUSDC(c.agente.publicKey()).then((saldo) => {
    if (saldo < 0.5) {
      console.log("\nAVISO: o agente tem so " + saldo.toFixed(2) + " USDC. Ele precisa de saldo para comprar os dados.");
      console.log("       Rode primeiro (em outro terminal): node demo.js");
    }
  }).catch(() => {});
}).on("error", portaOcupada(3001));
