// Pecas do x402 na Stellar (pacotes oficiais @x402/*).
// x402 = cobrar por uma pagina/API com o codigo HTTP 402 "Pagamento necessario".
// Quem vende responde 402 com o preco; quem compra paga em USDC e pede de novo.
const { paymentMiddleware, x402ResourceServer } = require("@x402/express");
const { HTTPFacilitatorClient } = require("@x402/core/server");
const { wrapFetchWithPayment, x402Client, decodePaymentResponseHeader } = require("@x402/fetch");
const { createEd25519Signer } = require("@x402/stellar");
const { ExactStellarScheme: EsquemaServidor } = require("@x402/stellar/exact/server");
const { ExactStellarScheme: EsquemaCliente } = require("@x402/stellar/exact/client");

const REDE = "stellar:testnet";
// Facilitador de teste da Coinbase: confere a assinatura e envia o pagamento para a rede.
// Ele paga a taxa da rede, por isso o agente so precisa de USDC.
const FACILITADOR = process.env.X402_FACILITADOR || "https://www.x402.org/facilitator";

// Lado de quem VENDE: protege rotas com preco em USDC.
// rotas = { "GET /relatorio": { preco: "$0.10", recebedor: "G...", descricao: "..." } }
function cobrarPor(rotas) {
  const servidor = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITADOR }))
    .register(REDE, new EsquemaServidor());
  const config = {};
  for (const [rota, r] of Object.entries(rotas)) {
    config[rota] = {
      accepts: [{ scheme: "exact", price: r.preco, network: REDE, payTo: r.recebedor }],
      description: r.descricao,
    };
  }
  return paymentMiddleware(config, servidor);
}

// Lado de quem COMPRA: um fetch que paga sozinho quando recebe 402.
// Devolve tambem o "client" para ligarmos regras antes de cada pagamento (o disjuntor).
function fetchQuePaga(carteira) {
  const assinante = createEd25519Signer(carteira.secret(), REDE);
  const client = new x402Client().register("stellar:*", new EsquemaCliente(assinante));
  return { fetchPago: wrapFetchWithPayment(fetch, client), client };
}

// Le o recibo que o vendedor devolve depois do pagamento (tem o hash da transacao).
function lerRecibo(resposta) {
  const h = resposta.headers.get("PAYMENT-RESPONSE") || resposta.headers.get("X-PAYMENT-RESPONSE");
  return h ? decodePaymentResponseHeader(h) : null;
}

module.exports = { REDE, FACILITADOR, cobrarPor, fetchQuePaga, lerRecibo };
