# DRE do Agente — Profit & Loss for AI agents on Stellar

> "DRE" is the Brazilian name for an income statement (Demonstração do Resultado do Exercício).

AI agents are starting to **earn** money (selling services) and **spend** money (paying APIs, data, compute) on their own, using payment protocols like x402 and MPP on Stellar.

Most agent tools only track or cap what an agent **spends**. Few look at the other side: is the agent actually **making money**?

**DRE do Agente** reads an agent's payments directly from the Stellar network and builds a simple income statement:

```
RECEITA (revenue)   +5.00 USDC
DESPESA (expenses)  -2.00 USDC
LUCRO LIQUIDO       GANHO +3.00 USDC   (net profit)
```

Built for **Stellar Hacks: Full Orbit** (DoraHacks, December 2026).

## Status (honest)

| Part | Status |
|---|---|
| Three test wallets (client, agent, supplier) on Stellar testnet, saved locally | ✅ Working |
| USDC trustlines (Circle testnet USDC) set up automatically | ✅ Working |
| Real USDC payments on testnet: client → agent (revenue), agent → supplier (expense) | ✅ Working |
| Income statement built from the agent's USDC payments read from Horizon | ✅ Working |
| Only official Circle USDC is counted (fake "USDC" from other issuers is ignored) | ✅ Working |
| Agent selling a report through x402 and buying data from a supplier through x402 | ✅ Working (tested on testnet) |
| Income statement also counts x402 payments (Soroban token transfers) | ✅ Working (tested on testnet) |
| Circuit breaker: before each payment, pause the agent if spending is above the limit **or** profit would turn negative, and ask the owner on the phone (Approve / Deny) | ✅ Working (tested on testnet: approve, deny and no answer) |
| Web dashboard: totals, income statement per day, margin %, x402 tags, paste any address, live circuit breaker | 🧪 Built, testing |

## How to run

Requirements: [Node.js](https://nodejs.org) 20 or newer.

```
git clone https://github.com/xlivemore/dre-do-agente
cd dre-do-agente
npm install
node setup.js
```

`setup.js` creates three **testnet** wallets (saved in `carteiras.secret`, which never leaves your computer and is ignored by git), funds them with test XLM for network fees, and opens USDC trustlines.

The first time, the client wallet needs test USDC. `setup.js` prints the client address: paste it in the [Circle Faucet](https://faucet.circle.com) (USDC, Stellar Testnet), then run `node setup.js` again.

Then:

```
node demo.js     # client pays the agent 5 USDC, agent pays the supplier 2 USDC, then prints the income statement
node dre.js      # prints the income statement for the saved agent
node dre.js G... # prints the income statement for any testnet address
```

### x402: the agent sells and buys by itself

[x402](https://developers.stellar.org/docs/build/apps/x402) uses the HTTP code 402 "Payment Required": a paid API answers 402 with a price, the buyer pays in USDC and asks again.

Terminal 1 (leave it open):

```
node servidores.js
```

This starts two paid services: the **supplier** (`/dados`, 0.03 USDC) and the **agent** (`/relatorio`, 0.10 USDC). To build each report, the agent buys data from the supplier, paying through x402.

Terminal 2:

```
node cliente-x402.js
```

The client buys one report (0.10 USDC). The agent buys data (0.03 USDC). The income statement then shows `GANHO +0.07` from these x402 payments, marked `[x402]`. If the agent cannot deliver, it answers an error and the client is not charged.

### Dashboard

With `node servidores.js` running, open **http://localhost:3001** on the computer. It shows the agent's revenue, expenses, net profit, margin %, a **cumulative profit chart**, **where the money went** and **where revenue came from**, the income statement **per day**, the statement (x402 payments are tagged) and the circuit breaker live. Locally, the chart marks purchases **approved by the owner** (yellow) and payments **blocked by the breaker** (red ✕), so a human decision is never confused with an agent mistake. The phone approval also shows the impact: "if you approve, today's profit goes from X to Y".

The same page works with no setup: it reads the network straight from the browser, so it can be published on GitHub Pages (Settings → Pages → branch `main`, folder `/docs`). Paste any Stellar testnet address to see its income statement, or link to `?a=G...`.

### Circuit breaker (approval on the phone)

Before **every** payment the agent makes, the breaker reads the agent's income statement from the network. It stops the payment and asks the owner if:

- the payment is above the limit per payment (default 0.05 USDC), or
- today's spending would pass the daily limit (default 1.00 USDC), or
- after paying, the agent's profit would be negative.

`node servidores.js` prints a private link (with a secret key) for the approval page. Open it on your phone, on the same Wi-Fi as the computer. The page shows the payment, the reason, the agent's current profit, and two big buttons: **APROVAR** / **NEGAR**. No answer in 90 seconds counts as **NEGAR**. If the payment is denied, the agent answers an error and its client is not charged.

To see it trip, run `node cliente-x402.js premium`: the agent then needs expensive data (0.50 USDC), which is above the limit.

Limits can be changed with `LIMITE_POR_PAGAMENTO` and `LIMITE_DIA`.

Honest note: this breaker runs inside the agent's own program, so it protects an agent that runs this code. A hard limit enforced by the wallet itself (Stellar smart accounts with spending limits) is a next step.

Payments go through the public testnet facilitator `https://www.x402.org/facilitator`, which pays the network fee. To use another facilitator, set `X402_FACILITADOR`.

Every payment prints a link to [stellar.expert](https://stellar.expert/explorer/testnet), so anyone can check it on the network.

The first prototype (XLM only) is kept in `exemplos/dre-xlm.js`.

## Project structure

| File | What it does |
|---|---|
| `src/stellar.js` | Talks to Stellar testnet: wallets, trustlines, USDC payments |
| `setup.js` | Creates and prepares the test wallets |
| `demo.js` | Simulates a working day of the agent |
| `dre.js` | Reads the agent's USDC payments (normal and x402) and builds the income statement |
| `src/x402.js` | x402 pieces: charge for a route, pay automatically when a route asks for payment |
| `servidores.js` | Two paid services: supplier (data) and agent (reports) |
| `docs/index.html` | Dashboard (reads Horizon from the browser; also served by `servidores.js`) |
| `src/disjuntor.js` | Circuit breaker: checks limits and profit before each payment |
| `src/aprovacoes.js` | Phone approval page (Approve / Deny) |
| `cliente-x402.js` | Client buys a report through x402, then prints the agent's income statement |

## Why it matters

A business owner never looks only at expenses; they look at **profit**. As agents start running small businesses on their own, their owners need the same view: is this agent paying for itself or burning money?

## License

Copyright (C) 2026 Iranilton Ribas Caires.

This project is free software under the **GNU Affero General Public License v3.0** (AGPL-3.0), see [LICENSE](LICENSE).
You can use, study and change it, but if you distribute it or offer it as a network service, you must keep it open under the same license and credit the author.

## Author

Iranilton Ribas Caires (Brazil) — electrician and automation technician learning to build with AI and blockchain. Built with the help of AI coding assistants.
