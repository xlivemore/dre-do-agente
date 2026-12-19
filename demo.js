// Passo 2: simula um dia de trabalho do agente e mostra o DRE.
const s = require("./src/stellar");
const { mostrarDRE } = require("./dre");

(async () => {
  const c = s.lerCarteiras();
  if (!c) return console.log("Rode primeiro: node setup.js");

  const saldo = await s.saldoUSDC(c.cliente.publicKey());
  if (saldo < 5) return console.log("O cliente tem so " + saldo.toFixed(2) + " USDC. Rode node setup.js e siga as instrucoes.");

  console.log("O cliente paga o agente pelo relatorio (RECEITA do agente)...");
  let h = await s.pagarUSDC(c.cliente, c.agente.publicKey(), 5, "venda relatorio");
  console.log("  " + s.linkTx(h));

  console.log("O agente paga o fornecedor pelos dados (DESPESA do agente)...");
  h = await s.pagarUSDC(c.agente, c.fornecedor.publicKey(), 2, "compra dados");
  console.log("  " + s.linkTx(h));

  await mostrarDRE(c.agente.publicKey(), {
    [c.cliente.publicKey()]: "Cliente",
    [c.fornecedor.publicKey()]: "Fornecedor",
  });
})().catch(e => console.log("ERRO:", e.message));
