// O DRE do agente: le o extrato de pagamentos em USDC direto da rede Stellar.
// Uso: node dre.js            (agente salvo em carteiras.secret)
//      node dre.js G...       (qualquer endereco Stellar de teste)
const s = require("./src/stellar");

async function lerPagamentosUSDC(endereco) {
  const lista = [];
  let pagina = await s.rede.payments().forAccount(endereco).order("asc").limit(200).call();
  while (pagina.records.length) {
    for (const p of pagina.records) {
      if (p.type === "payment" && p.asset_code === s.USDC.code && p.asset_issuer === s.USDC.issuer) lista.push(p);
    }
    if (pagina.records.length < 200) break;
    pagina = await pagina.next();
  }
  return lista;
}

async function mostrarDRE(endereco, nomes = {}) {
  const pagamentos = await lerPagamentosUSDC(endereco);
  let receita = 0, despesa = 0;
  console.log("\nExtrato do agente " + endereco.slice(0, 6) + "..." + endereco.slice(-4) + " (USDC):");
  for (const p of pagamentos) {
    const valor = parseFloat(p.amount);
    if (p.to === endereco) {
      receita += valor;
      console.log("  RECEITA  +" + valor.toFixed(2) + "  de " + (nomes[p.from] || p.from.slice(0, 6) + "..."));
    } else if (p.from === endereco) {
      despesa += valor;
      console.log("  DESPESA  -" + valor.toFixed(2) + "  para " + (nomes[p.to] || p.to.slice(0, 6) + "..."));
    }
  }
  const lucro = receita - despesa;
  console.log("\n========= DRE DO AGENTE =========");
  console.log("RECEITA          +" + receita.toFixed(2) + " USDC");
  console.log("DESPESA          -" + despesa.toFixed(2) + " USDC");
  console.log("LUCRO LIQUIDO    " + (lucro >= 0 ? "GANHO +" : "PERDA -") + Math.abs(lucro).toFixed(2) + " USDC");
  console.log("=================================");
  console.log("(Taxas de rede pagas em XLM ficam fora do DRE: sao fracoes de centavo.)");
  return { receita, despesa, lucro };
}

module.exports = { mostrarDRE, lerPagamentosUSDC };

if (require.main === module) {
  (async () => {
    let endereco = process.argv[2];
    if (!endereco) {
      const c = s.lerCarteiras();
      if (!c) return console.log("Rode primeiro: node setup.js (ou passe um endereco: node dre.js G...)");
      endereco = c.agente.publicKey();
    }
    await mostrarDRE(endereco);
  })().catch(e => console.log("ERRO:", e.message));
}
