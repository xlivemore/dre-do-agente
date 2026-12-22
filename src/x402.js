// x402 building blocks on Stellar (official @x402/* packages).
// x402 = charging for a page/API with the HTTP status code 402 "Payment Required".
// The seller answers 402 with the price; the buyer pays in USDC and asks again.
const { paymentMiddleware, x402ResourceServer } = require("@x402/express");
const { HTTPFacilitatorClient } = require("@x402/core/server");
const { wrapFetchWithPayment, x402Client, decodePaymentResponseHeader } = require("@x402/fetch");
const { createEd25519Signer } = require("@x402/stellar");
const { ExactStellarScheme: ServerScheme } = require("@x402/stellar/exact/server");
const { ExactStellarScheme: ClientScheme } = require("@x402/stellar/exact/client");

const NETWORK = "stellar:testnet";
// Coinbase's test facilitator: checks the signature and submits the payment to the network.
// It pays the network fee, so the agent only needs USDC.
const FACILITATOR = process.env.X402_FACILITATOR || "https://www.x402.org/facilitator";

// SELLER side: protects routes with a price in USDC.
// routes = { "GET /report": { price: "$0.10", payTo: "G...", description: "..." } }
function chargeFor(routes) {
  const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR }))
    .register(NETWORK, new ServerScheme());
  const config = {};
  for (const [route, r] of Object.entries(routes)) {
    config[route] = {
      accepts: [{ scheme: "exact", price: r.price, network: NETWORK, payTo: r.payTo }],
      description: r.description,
    };
  }
  return paymentMiddleware(config, server);
}

// BUYER side: a fetch that pays by itself when it gets a 402.
// Also returns the "client", so rules can run before every payment (the circuit breaker).
function payingFetch(wallet) {
  const signer = createEd25519Signer(wallet.secret(), NETWORK);
  const client = new x402Client().register("stellar:*", new ClientScheme(signer));
  return { fetchWithPayment: wrapFetchWithPayment(fetch, client), client };
}

// Reads the receipt the seller returns after the payment (it has the transaction hash).
function readReceipt(response) {
  const h = response.headers.get("PAYMENT-RESPONSE") || response.headers.get("X-PAYMENT-RESPONSE");
  return h ? decodePaymentResponseHeader(h) : null;
}

module.exports = { NETWORK, FACILITATOR, chargeFor, payingFetch, readReceipt };
