// O cliente compra um relatorio do agente pagando via x402, depois mostra o DRE do agente.
// Antes, deixe "node servidores.js" rodando em outro terminal.
const s = require("./src/stellar");
const { fetchQuePaga, lerRecibo } = require("./src/x402");
const { mostrarDRE } = require("./dre");

(async () => {
  const c = s.lerCarteiras();
  if (!c) return console.log("Rode primeiro: node setup.js");

  const saldo = await s.saldoUSDC(c.cliente.publicKey());
  if (saldo < 0.1) return console.log("O cliente tem so " + saldo.toFixed(2) + " USDC. Pegue mais no faucet da Circle.");

  console.log("O cliente pede o relatorio ao agente (vai receber 402 e pagar 0,10 USDC)...");
  const { fetchPago } = fetchQuePaga(c.cliente);
  const premium = process.argv[2] === "premium";
  if (premium) console.log("Pedido PREMIUM: o agente vai precisar comprar dados caros (0,50 USDC). O disjuntor deve desarmar.");
  const r = await fetchPago("http://localhost:3001/relatorio" + (premium ? "?premium=1" : ""));
  if (!r.ok) {
    console.log("Nao deu certo. O agente respondeu " + r.status + ": " + await r.text());
    console.log("O cliente NAO foi cobrado. O motivo aparece no terminal do node servidores.js (disjuntor ou saldo do agente).");
    return;
  }

  console.log("Relatorio recebido:", JSON.stringify(await r.json()));
  const recibo = lerRecibo(r);
  if (recibo && recibo.transaction) console.log("Pagamento do cliente: " + s.linkTx(recibo.transaction));

  console.log("\nEsperando a rede registrar (5 s)...");
  await new Promise(ok => setTimeout(ok, 5000));
  await mostrarDRE(c.agente.publicKey(), {
    [c.cliente.publicKey()]: "Cliente",
    [c.fornecedor.publicKey()]: "Fornecedor",
  });
})().catch(e => {
  if (String(e.message).includes("fetch failed")) console.log("ERRO: os servidores nao estao rodando. Abra outro terminal e rode: node servidores.js");
  else console.log("ERRO:", e.message);
});
