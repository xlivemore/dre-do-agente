// Salva uma COPIA dos pagamentos reais do agente em docs/demo.json.
// O painel publico mostra essa copia com ?demo=1 (por exemplo, se a testnet for apagada).
// Se "node servidores.js" estiver rodando, salva tambem as decisoes do disjuntor.
// Uso: node salvar-demo.js
const fs = require("fs");
const path = require("path");
const s = require("./src/stellar");
const { lerMovimentosUSDC } = require("./dre");

(async () => {
  const c = s.lerCarteiras();
  if (!c) return console.log("Rode primeiro: node setup.js");
  const agente = c.agente.publicKey();
  const movimentos = await lerMovimentosUSDC(agente);
  let eventos = [];
  try {
    const r = await fetch("http://localhost:3001/api/estado");
    if (r.ok) eventos = (await r.json()).eventos;
  } catch { /* servidores.js desligado: salva sem eventos */ }
  const copia = { agente, salvoEm: new Date().toISOString(), rede: "stellar testnet", movimentos, eventos };
  const arquivo = path.join(__dirname, "docs", "demo.json");
  fs.writeFileSync(arquivo, JSON.stringify(copia, null, 1));
  console.log("Copia salva em docs/demo.json: " + movimentos.length + " pagamentos, " + eventos.length + " decisoes do disjuntor.");
})().catch(e => console.log("ERRO:", e.message));
