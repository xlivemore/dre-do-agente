// O DRE do agente: le o extrato de pagamentos em USDC direto da rede Stellar.
// Enxerga os dois jeitos de pagar USDC na Stellar:
//   - pagamento comum (operacao "payment")
//   - pagamento x402 (transferencia de token Soroban: operacao "invoke_host_function")
// Uso: node dre.js            (agente salvo em carteiras.secret)
//      node dre.js G...       (qualquer endereco Stellar de teste)
const s = require("./src/stellar");

function ehUSDC(item) {
  return item.asset_code === s.USDC.code && item.asset_issuer === s.USDC.issuer;
}

// Junta todos os movimentos em USDC da conta num formato unico.
async function lerMovimentosUSDC(endereco) {
  const lista = [];
  let pagina = await s.rede.payments().forAccount(endereco).order("asc").limit(200).call();
  while (pagina.records.length) {
    for (const p of pagina.records) {
      if (p.type === "payment" && ehUSDC(p)) {
        lista.push({ de: p.from, para: p.to, valor: parseFloat(p.amount), via: "pagamento", hash: p.transaction_hash, quando: p.created_at });
      } else if (p.type === "invoke_host_function" && Array.isArray(p.asset_balance_changes)) {
        for (const m of p.asset_balance_changes) {
          if (m.type === "transfer" && ehUSDC(m) && (m.to === endereco || m.from === endereco)) {
            lista.push({ de: m.from, para: m.to, valor: parseFloat(m.amount), via: "x402", hash: p.transaction_hash, quando: p.created_at });
          }
        }
      }
    }
    if (pagina.records.length < 200) break;
    pagina = await pagina.next();
  }
  return lista;
}

async function mostrarDRE(endereco, nomes = {}) {
  const movimentos = await lerMovimentosUSDC(endereco);
  let receita = 0, despesa = 0;
  const nome = (end) => nomes[end] || end.slice(0, 6) + "...";
  console.log("\nExtrato do agente " + endereco.slice(0, 6) + "..." + endereco.slice(-4) + " (USDC):");
  for (const m of movimentos) {
    const via = m.via === "x402" ? "  [x402]" : "";
    if (m.para === endereco) {
      receita += m.valor;
      console.log("  RECEITA  +" + m.valor.toFixed(2) + "  de " + nome(m.de) + via);
    } else if (m.de === endereco) {
      despesa += m.valor;
      console.log("  DESPESA  -" + m.valor.toFixed(2) + "  para " + nome(m.para) + via);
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

module.exports = { mostrarDRE, lerMovimentosUSDC };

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
