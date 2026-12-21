// Disjuntor financeiro do agente.
// Roda ANTES de cada pagamento x402 e olha o DRE do agente na rede.
// Desarma (pede aprovacao do dono no celular) se:
//   1) o pagamento for maior que o limite por pagamento, ou
//   2) o gasto de hoje passar do limite do dia, ou
//   3) depois de pagar, o lucro do agente ficaria negativo, ou
//   4) a compra deixaria a VENDA que ela atende no prejuizo (margem da venda),
//      quando o agente informa a venda com comVenda(valor, ...).
// Se o dono negar, ou nao responder a tempo, o pagamento NAO acontece.
const { AsyncLocalStorage } = require("node:async_hooks");
const { lerMovimentosUSDC } = require("../dre");

// Venda em andamento: o agente diz "estou atendendo uma venda de X" e o disjuntor
// sabe quanto essa venda pode gastar sem dar prejuizo.
const vendaAtual = new AsyncLocalStorage();
function comVenda(receita, fn) {
  return vendaAtual.run({ receita, gasto: 0 }, fn);
}

// Pagamento liberado leva alguns segundos para aparecer no extrato da rede.
// Ate la, o valor fica "reservado" e entra na conta, para dois pagamentos
// ao mesmo tempo nao passarem pela mesma checagem. A reserva sai assim que o
// pagamento aparece no extrato (mesmo valor e destino), para nao contar em dobro;
// RESERVA_MS e so o prazo maximo, caso o pagamento nunca chegue a acontecer.
const RESERVA_MS = 5 * 60 * 1000;

const DECIMAIS_USDC = 1e7; // USDC na Stellar tem 7 casas

function hojeUTC(data) {
  return new Date(data).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
}

// Calcula a situacao do agente a partir do extrato.
function situacao(movimentos, endereco) {
  let receita = 0, despesa = 0, gastoHoje = 0, receitaHoje = 0;
  for (const m of movimentos) {
    if (m.para === endereco) { receita += m.valor; if (m.quando && hojeUTC(m.quando)) receitaHoje += m.valor; }
    else if (m.de === endereco) {
      despesa += m.valor;
      if (m.quando && hojeUTC(m.quando)) gastoHoje += m.valor;
    }
  }
  return { receita, despesa, lucro: receita - despesa, gastoHoje, lucroHoje: receitaHoje - gastoHoje };
}

// Decide se o pagamento passa direto ou precisa do dono. Funcao pura (facil de testar).
function verificar(sit, valor, limites, venda) {
  const motivos = [];
  if (valor > limites.porPagamento)
    motivos.push("pagamento de " + valor.toFixed(2) + " passa do limite de " + limites.porPagamento.toFixed(2) + " por pagamento");
  if (sit.gastoHoje + valor > limites.porDia)
    motivos.push("gasto de hoje iria para " + (sit.gastoHoje + valor).toFixed(2) + ", limite do dia e " + limites.porDia.toFixed(2));
  if (sit.lucro - valor < 0)
    motivos.push("o lucro ficaria negativo: PERDA -" + Math.abs(sit.lucro - valor).toFixed(2));
  if (venda && venda.gasto + valor > venda.receita)
    motivos.push("a venda de " + venda.receita.toFixed(2) + " ficaria no prejuizo: custos de " + (venda.gasto + valor).toFixed(2) +
      ", PERDA -" + (venda.gasto + valor - venda.receita).toFixed(2));
  return motivos;
}

// Cria o gancho que o x402 chama antes de cada pagamento.
// perguntarDono({ valor, para, motivos, sit }) -> Promise<boolean>
// aoEvento(evento) e opcional: avisa o painel do que o disjuntor decidiu.
function criarDisjuntor({ endereco, limites, perguntarDono, lerMovimentos = lerMovimentosUSDC, aoEvento = () => {} }) {
  let reservas = [];             // pagamentos liberados que talvez ainda nao estejam no extrato
  let fila = Promise.resolve();  // uma checagem por vez (evita corrida entre pagamentos)
  // Tira as reservas vencidas e as que ja aparecem no extrato; devolve o total ainda reservado.
  const reservado = (movimentos) => {
    const agora = Date.now();
    const usados = new Set();
    reservas = reservas.filter((r) => {
      if (r.ate <= agora) return false;
      const i = movimentos.findIndex((m, k) => !usados.has(k) && m.de === endereco && m.para === r.para &&
        Math.abs(m.valor - r.valor) < 1e-7 && m.quando && new Date(m.quando).getTime() >= r.desde - 5000);
      if (i >= 0) { usados.add(i); return false; } // ja esta no extrato: nao contar de novo
      return true;
    });
    return reservas.reduce((s, r) => s + r.valor, 0);
  };

  return async ({ selectedRequirements: req }) => {
    const valor = Number(req.amount) / DECIMAIS_USDC;
    const venda = vendaAtual.getStore();
    const txt = (v) => (v >= 0 ? "GANHO +" : "PERDA -") + Math.abs(v).toFixed(2);
    // 1) Checagem + reserva, um pagamento por vez.
    const checagem = fila.then(async () => {
      const movimentos = await lerMovimentos(endereco);
      const sit = situacao(movimentos, endereco);
      const r = reservado(movimentos);
      sit.gastoHoje += r; sit.lucro -= r; sit.lucroHoje -= r;
      const motivos = verificar(sit, valor, limites, venda);
      const reserva = { valor, para: req.payTo, desde: Date.now(), ate: Date.now() + RESERVA_MS };
      reservas.push(reserva); // reserva ja, mesmo se for pedir ao dono (sai se ele negar)
      return { sit, motivos, reserva };
    });
    fila = checagem.catch(() => {});
    const { sit, motivos, reserva } = await checagem;
    const lucroTxt = txt(sit.lucro);
    // So informacao (nao e regra): o agente paga o fornecedor antes de receber do cliente,
    // entao o dia pode ficar negativo por alguns segundos em toda venda normal.
    const impacto = "Se aprovar, o lucro de hoje vai de " + txt(sit.lucroHoje) + " para " + txt(sit.lucroHoje - valor) + " USDC";
    if (motivos.length === 0) {
      if (venda) venda.gasto += valor;
      console.log("[disjuntor] OK: pagar " + valor.toFixed(2) + " USDC (lucro atual " + lucroTxt + ")");
      aoEvento({ quando: new Date().toISOString(), valor, resultado: "PAGOU", motivos: [], para: req.payTo });
      return;
    }
    // 2) Pergunta ao dono (fora da fila: outros pagamentos nao ficam travados esperando).
    console.log("[disjuntor] DESARMOU: " + motivos.join("; "));
    const aprovado = await perguntarDono({ valor, para: req.payTo, motivos, lucroTxt, impacto });
    if (aprovado) {
      if (venda) venda.gasto += valor;
      console.log("[disjuntor] Dono APROVOU. Pagamento liberado.");
      aoEvento({ quando: new Date().toISOString(), valor, resultado: "APROVADO PELO DONO", motivos, impacto, para: req.payTo });
      return;
    }
    reservas = reservas.filter((x) => x !== reserva); // negado: nada foi gasto
    console.log("[disjuntor] Pagamento BLOQUEADO (dono negou ou nao respondeu).");
    aoEvento({ quando: new Date().toISOString(), valor, resultado: "BLOQUEADO", motivos, impacto, para: req.payTo });
    return { abort: true, reason: "disjuntor: " + motivos.join("; ") };
  };
}

module.exports = { criarDisjuntor, verificar, situacao, comVenda, RESERVA_MS };
