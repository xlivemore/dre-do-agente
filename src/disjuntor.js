// Disjuntor financeiro do agente.
// Roda ANTES de cada pagamento x402 e olha o DRE do agente na rede.
// Desarma (pede aprovacao do dono no celular) se:
//   1) o pagamento for maior que o limite por pagamento, ou
//   2) o gasto de hoje passar do limite do dia, ou
//   3) depois de pagar, o lucro do agente ficaria negativo.
// Se o dono negar, ou nao responder a tempo, o pagamento NAO acontece.
const { lerMovimentosUSDC } = require("../dre");

const DECIMAIS_USDC = 1e7; // USDC na Stellar tem 7 casas

function hojeUTC(data) {
  return new Date(data).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
}

// Calcula a situacao do agente a partir do extrato.
function situacao(movimentos, endereco) {
  let receita = 0, despesa = 0, gastoHoje = 0;
  for (const m of movimentos) {
    if (m.para === endereco) receita += m.valor;
    else if (m.de === endereco) {
      despesa += m.valor;
      if (m.quando && hojeUTC(m.quando)) gastoHoje += m.valor;
    }
  }
  return { receita, despesa, lucro: receita - despesa, gastoHoje };
}

// Decide se o pagamento passa direto ou precisa do dono. Funcao pura (facil de testar).
function verificar(sit, valor, limites) {
  const motivos = [];
  if (valor > limites.porPagamento)
    motivos.push("pagamento de " + valor.toFixed(2) + " passa do limite de " + limites.porPagamento.toFixed(2) + " por pagamento");
  if (sit.gastoHoje + valor > limites.porDia)
    motivos.push("gasto de hoje iria para " + (sit.gastoHoje + valor).toFixed(2) + ", limite do dia e " + limites.porDia.toFixed(2));
  if (sit.lucro - valor < 0)
    motivos.push("o lucro ficaria negativo: PERDA -" + Math.abs(sit.lucro - valor).toFixed(2));
  return motivos;
}

// Cria o gancho que o x402 chama antes de cada pagamento.
// perguntarDono({ valor, para, motivos, sit }) -> Promise<boolean>
// aoEvento(evento) e opcional: avisa o painel do que o disjuntor decidiu.
function criarDisjuntor({ endereco, limites, perguntarDono, lerMovimentos = lerMovimentosUSDC, aoEvento = () => {} }) {
  return async ({ selectedRequirements: req }) => {
    const valor = Number(req.amount) / DECIMAIS_USDC;
    const sit = situacao(await lerMovimentos(endereco), endereco);
    const motivos = verificar(sit, valor, limites);
    const lucroTxt = (sit.lucro >= 0 ? "GANHO +" : "PERDA -") + Math.abs(sit.lucro).toFixed(2);
    if (motivos.length === 0) {
      console.log("[disjuntor] OK: pagar " + valor.toFixed(2) + " USDC (lucro atual " + lucroTxt + ")");
      aoEvento({ quando: new Date().toISOString(), valor, resultado: "PAGOU", motivos: [] });
      return;
    }
    console.log("[disjuntor] DESARMOU: " + motivos.join("; "));
    const aprovado = await perguntarDono({ valor, para: req.payTo, motivos, lucroTxt });
    if (aprovado) {
      console.log("[disjuntor] Dono APROVOU. Pagamento liberado.");
      aoEvento({ quando: new Date().toISOString(), valor, resultado: "APROVADO PELO DONO", motivos });
      return;
    }
    console.log("[disjuntor] Pagamento BLOQUEADO (dono negou ou nao respondeu).");
    aoEvento({ quando: new Date().toISOString(), valor, resultado: "BLOQUEADO", motivos });
    return { abort: true, reason: "disjuntor: " + motivos.join("; ") };
  };
}

module.exports = { criarDisjuntor, verificar, situacao };
