// "Proteja o seu agente em 3 linhas": liga o disjuntor em qualquer cliente x402.
//
//   const { protegerAgente } = require("dre-do-agente");
//   protegerAgente(client, { endereco: "G...", limites: { porPagamento: 0.05, porDia: 1 }, app });
//   // pronto: antes de cada pagamento, o disjuntor confere o DRE do agente na rede
//
// client:   um x402Client (pacote @x402/core) que o agente usa para pagar.
// endereco: o endereco Stellar (G...) do agente, de onde o DRE e lido.
// limites:  { porPagamento, porDia } em USDC.
// app:      (opcional) app Express onde a pagina de aprovacao do celular e ligada.
// perguntarDono: (opcional) troca a pagina do celular por outro jeito de perguntar
//                ao dono; deve devolver uma Promise<boolean>.
// aoEvento: (opcional) recebe cada decisao do disjuntor (para painel ou log).
const { criarDisjuntor } = require("./disjuntor");
const aprovacoes = require("./aprovacoes");

function protegerAgente(client, { endereco, limites, app, perguntarDono, aoEvento, lerMovimentos } = {}) {
  if (!client || typeof client.onBeforePaymentCreation !== "function")
    throw new Error("protegerAgente: passe um x402Client (pacote @x402/core).");
  if (!/^G[A-Z2-7]{55}$/.test(String(endereco)) && !lerMovimentos)
    throw new Error("protegerAgente: endereco Stellar do agente invalido (comeca com G e tem 56 caracteres).");
  if (!limites || !(limites.porPagamento > 0) || !(limites.porDia > 0))
    throw new Error("protegerAgente: informe limites.porPagamento e limites.porDia (em USDC, maiores que zero).");
  if (app) aprovacoes.ligarRotas(app);
  client.onBeforePaymentCreation(criarDisjuntor({
    endereco,
    limites,
    perguntarDono: perguntarDono || aprovacoes.perguntarDono,
    ...(aoEvento ? { aoEvento } : {}),
    ...(lerMovimentos ? { lerMovimentos } : {}),
  }));
  return client;
}

module.exports = { protegerAgente };
