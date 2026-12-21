// Testes automaticos: rodam sem internet e sem carteira (a rede e simulada).
// Uso: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const s = require("../src/stellar");
const { lerMovimentosUSDC } = require("../dre");
const { verificar, situacao, criarDisjuntor } = require("../src/disjuntor");
const { traduzir } = require("../src/aprovacoes");

const AG = "GAGENTE", CL = "GCLIENTE", FO = "GFORNECEDOR";
const U = { asset_code: "USDC", asset_issuer: s.USDC.issuer };
const hoje = new Date().toISOString();
const limites = { porPagamento: 0.05, porDia: 1 };

// Simula a resposta do Horizon (uma pagina de pagamentos).
function redeFalsa(registros) {
  s.rede.payments = () => ({ forAccount: () => ({ order: () => ({ limit: () => ({ call: async () => ({ records: registros }) }) }) }) });
}

test("DRE: conta pagamento comum e x402; ignora USDC falso e XLM", async () => {
  redeFalsa([
    { type: "payment", ...U, from: CL, to: AG, amount: "5.0000000", transaction_hash: "a", created_at: hoje },
    { type: "payment", ...U, from: AG, to: FO, amount: "2.0000000", transaction_hash: "b", created_at: hoje },
    { type: "invoke_host_function", transaction_hash: "c", created_at: hoje,
      asset_balance_changes: [{ type: "transfer", ...U, from: CL, to: AG, amount: "0.1000000" }] },
    { type: "invoke_host_function", transaction_hash: "d", created_at: hoje,
      asset_balance_changes: [{ type: "transfer", ...U, from: AG, to: FO, amount: "0.0300000" }] },
    { type: "invoke_host_function", transaction_hash: "e", created_at: hoje,
      asset_balance_changes: [{ type: "transfer", asset_code: "USDC", asset_issuer: "GFALSO", from: CL, to: AG, amount: "99" }] },
    { type: "payment", asset_type: "native", from: CL, to: AG, amount: "50", transaction_hash: "f", created_at: hoje },
  ]);
  const movs = await lerMovimentosUSDC(AG);
  assert.equal(movs.length, 4);
  assert.deepEqual(movs.map((m) => m.via), ["pagamento", "pagamento", "x402", "x402"]);
  const sit = situacao(movs, AG);
  assert.equal(sit.receita.toFixed(2), "5.10");
  assert.equal(sit.despesa.toFixed(2), "2.03");
  assert.equal(sit.lucro.toFixed(2), "3.07");
});

test("Disjuntor: pagamento normal passa sem perguntar", () => {
  assert.deepEqual(verificar({ lucro: 3, gastoHoje: 0.1 }, 0.03, limites), []);
});

test("Disjuntor: desarma acima do limite por pagamento", () => {
  const m = verificar({ lucro: 3, gastoHoje: 0 }, 0.5, limites);
  assert.equal(m.length, 1);
  assert.match(m[0], /passa do limite de 0.05 por pagamento/);
});

test("Disjuntor: desarma quando o gasto do dia passaria do limite", () => {
  const m = verificar({ lucro: 3, gastoHoje: 0.99 }, 0.03, limites);
  assert.match(m.join(), /limite do dia/);
});

test("Disjuntor: desarma quando o lucro ficaria negativo", () => {
  const m = verificar({ lucro: 0.02, gastoHoje: 0 }, 0.03, limites);
  assert.match(m.join(), /lucro ficaria negativo: PERDA -0.01/);
});

test("Disjuntor: gasto de dias anteriores nao conta no limite de hoje", () => {
  const ontem = new Date(Date.now() - 86400000 * 2).toISOString();
  const sit = situacao([{ de: AG, para: FO, valor: 0.9, quando: ontem }, { de: AG, para: FO, valor: 0.1, quando: hoje }], AG);
  assert.equal(sit.gastoHoje.toFixed(2), "0.10");
});

function disjuntor(receita, despesa, respostaDono, eventos = []) {
  let pedido = null;
  const hook = criarDisjuntor({
    endereco: AG, limites,
    perguntarDono: async (p) => { pedido = p; return respostaDono; },
    lerMovimentos: async () => [{ de: CL, para: AG, valor: receita, quando: hoje }, { de: AG, para: FO, valor: despesa, quando: hoje }],
    aoEvento: (e) => eventos.push(e),
  });
  const req = (v) => ({ selectedRequirements: { amount: String(Math.round(v * 1e7)), payTo: FO } });
  return { pagar: (v) => hook(req(v)), pedido: () => pedido };
}

test("Disjuntor: dono NEGA -> pagamento abortado; APROVA -> liberado", async () => {
  const eventos = [];
  const nega = disjuntor(0.3, 0.06, false, eventos);
  const r1 = await nega.pagar(0.5);
  assert.equal(r1.abort, true);
  assert.match(nega.pedido().impacto, /Se aprovar, o lucro de hoje vai de GANHO \+0.24 para PERDA -0.26 USDC/);
  const aprova = disjuntor(0.3, 0.06, true, eventos);
  assert.equal(await aprova.pagar(0.5), undefined);
  const normal = disjuntor(0.3, 0.06, false, eventos);
  assert.equal(await normal.pagar(0.03), undefined);
  assert.deepEqual(eventos.map((e) => e.resultado), ["BLOQUEADO", "APROVADO PELO DONO", "PAGOU"]);
});

test("Disjuntor: se nao conseguir ler a rede, o pagamento NAO acontece (falha fechada)", async () => {
  const hook = criarDisjuntor({
    endereco: AG, limites, perguntarDono: async () => true,
    lerMovimentos: async () => { throw new Error("rede fora do ar"); },
  });
  await assert.rejects(hook({ selectedRequirements: { amount: "300000", payTo: FO } }), /rede fora do ar/);
});

test("Pagina do celular: traduz os motivos para o ingles", () => {
  assert.equal(traduzir("pagamento de 0.50 passa do limite de 0.05 por pagamento", "en"), "payment of 0.50 is above the per-payment limit of 0.05");
  assert.equal(traduzir("Se aprovar, o lucro de hoje vai de GANHO +0.24 para PERDA -0.26 USDC", "en"),
    "If approved, today's profit goes from PROFIT +0.24 to LOSS -0.26 USDC");
  assert.equal(traduzir("qualquer texto", "pt"), "qualquer texto");
});

test("Pagina do celular: sem resposta em 90 segundos = NEGADO (pagamento bloqueado)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { perguntarDono, quantosPendentes } = require("../src/aprovacoes");
  const resposta = perguntarDono({ valor: 0.5, para: FO, motivos: ["teste"], lucroTxt: "GANHO +1.00" });
  assert.equal(quantosPendentes(), 1);
  t.mock.timers.tick(89 * 1000);
  assert.equal(quantosPendentes(), 1, "ainda esperando o dono aos 89 s");
  t.mock.timers.tick(1000);
  assert.equal(await resposta, false);
  assert.equal(quantosPendentes(), 0);
});

test("protegerAgente: liga o disjuntor num x402Client em 1 chamada (e bloqueia o pagamento caro)", async () => {
  const { protegerAgente } = require("..");
  const { x402Client } = require("@x402/core/client");
  // 1) Funciona com o cliente x402 oficial (a funcao existe e devolve o proprio cliente).
  const real = new x402Client();
  assert.equal(protegerAgente(real, { endereco: "G" + "A".repeat(55), limites, perguntarDono: async () => false }), real);
  // 2) O gancho registrado bloqueia o pagamento caro quando o dono nega.
  let gancho;
  const falso = { onBeforePaymentCreation: (g) => { gancho = g; } };
  protegerAgente(falso, {
    endereco: AG, limites, perguntarDono: async () => false,
    lerMovimentos: async () => [{ de: CL, para: AG, valor: 1, quando: hoje }],
  });
  const r = await gancho({ selectedRequirements: { amount: "5000000", payTo: FO } });
  assert.equal(r.abort, true);
  // 3) Recusa configuracao errada, em vez de rodar sem protecao.
  assert.throws(() => protegerAgente({}, { endereco: AG, limites }), /x402Client/);
  assert.throws(() => protegerAgente(real, { endereco: "nao-e-endereco", limites }), /endereco/);
  assert.throws(() => protegerAgente(real, { endereco: "G" + "A".repeat(55), limites: {} }), /limites/);
});

test("Margem da venda: compra que deixa a venda no prejuizo desarma, mesmo com lucro total alto", async () => {
  const { comVenda } = require("../src/disjuntor");
  // Lucro total alto (+10) e limites folgados: so a regra da venda pode desarmar.
  const folgados = { porPagamento: 5, porDia: 50 };
  let pedido = null;
  const hook = criarDisjuntor({
    endereco: AG, limites: folgados,
    perguntarDono: async (p) => { pedido = p; return false; },
    lerMovimentos: async () => [{ de: CL, para: AG, valor: 10, quando: hoje }],
  });
  const req = (v) => ({ selectedRequirements: { amount: String(Math.round(v * 1e7)), payTo: FO } });
  // Venda de 0.10 comprando dado de 0.03: passa.
  assert.equal(await comVenda(0.10, () => hook(req(0.03))), undefined);
  // Venda de 0.10 comprando dado de 0.50: desarma pela margem da venda.
  const r = await comVenda(0.10, () => hook(req(0.50)));
  assert.equal(r.abort, true);
  assert.match(pedido.motivos.join(), /a venda de 0.10 ficaria no prejuizo: custos de 0.50, PERDA -0.40/);
  assert.equal(pedido.motivos.length, 1, "so a regra da venda desarmou");
  // Duas compras na mesma venda somam: 0.06 + 0.06 > 0.10.
  pedido = null;
  await comVenda(0.10, async () => { await hook(req(0.06)); await hook(req(0.06)); });
  assert.match(pedido.motivos.join(), /custos de 0.12/);
  assert.equal(traduzir(pedido.motivos[0], "en"), "the sale of 0.10 would lose money: costs 0.12, LOSS -0.02");
});

test("Pagamentos ao mesmo tempo: o segundo nao passa pela mesma checagem (reserva)", async () => {
  // Gasto de hoje 0.97, limite do dia 1.00: so cabe UM pagamento de 0.02.
  let perguntas = 0;
  const hook = criarDisjuntor({
    endereco: AG, limites,
    perguntarDono: async () => { perguntas++; return false; },
    lerMovimentos: async () => [{ de: CL, para: AG, valor: 5, quando: hoje }, { de: AG, para: FO, valor: 0.97, quando: hoje }],
  });
  const req = { selectedRequirements: { amount: "200000", payTo: FO } };
  const [a, b] = await Promise.all([hook(req), hook(req)]);
  assert.equal(a, undefined, "o primeiro passa");
  assert.equal(b.abort, true, "o segundo e barrado pelo limite do dia");
  assert.equal(perguntas, 1);
  // Negado nao reserva nada: um novo pagamento ainda ve so o primeiro reservado.
  const c = await hook(req);
  assert.equal(c.abort, true);
});

test("Margem da venda passa por dentro do x402Client oficial (o pagamento bloqueado nem e gerado)", async () => {
  const { x402Client } = require("@x402/core/client");
  const { protegerAgente, comVenda } = require("..");
  const client = new x402Client();
  client.setSpendControls(false); // o esquema falso abaixo nao informa a moeda padrao
  let gerados = 0;
  client.register("stellar:*", { scheme: "exact", createPaymentPayload: async () => { gerados++; return { x402Version: 2, payload: {} }; } });
  let motivo = "";
  protegerAgente(client, {
    endereco: AG, limites: { porPagamento: 5, porDia: 50 },
    perguntarDono: async (p) => { motivo = p.motivos.join(); return false; },
    lerMovimentos: async () => [{ de: CL, para: AG, valor: 10, quando: hoje }],
  });
  const pedido = (amount) => ({ x402Version: 2, resource: { url: "http://x/dados" }, accepts: [{ scheme: "exact", network: "stellar:testnet", amount, asset: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", payTo: FO, maxTimeoutSeconds: 300, extra: {} }] });
  await comVenda(0.10, () => client.createPaymentPayload(pedido("300000")));
  await assert.rejects(comVenda(0.10, () => client.createPaymentPayload(pedido("5000000"))), /abort/i);
  assert.equal(gerados, 1);
  assert.match(motivo, /a venda de 0.10 ficaria no prejuizo/);
});

test("Reserva: some quando o pagamento aparece no extrato (nao conta em dobro)", async () => {
  // Gasto de hoje 0.90, limite do dia 1.00. Paga 0.05: reserva 0.05.
  const extrato = [{ de: CL, para: AG, valor: 5, quando: hoje }, { de: AG, para: FO, valor: 0.90, quando: hoje }];
  let perguntas = 0;
  const hook = criarDisjuntor({
    endereco: AG, limites: { porPagamento: 1, porDia: 1 },
    perguntarDono: async () => { perguntas++; return false; },
    lerMovimentos: async () => extrato,
  });
  const req = { selectedRequirements: { amount: "500000", payTo: FO } };
  assert.equal(await hook(req), undefined); // 0.90 + 0.05 = 0.95: passa
  // O pagamento chega ao extrato. Sem a correcao, contaria 0.90 + 0.05 (extrato) + 0.05 (reserva) + 0.05 = 1.05.
  extrato.push({ de: AG, para: FO, valor: 0.05, quando: new Date().toISOString() });
  assert.equal(await hook(req), undefined, "0.95 + 0.05 = 1.00: ainda cabe no limite");
  assert.equal(perguntas, 0);
});
