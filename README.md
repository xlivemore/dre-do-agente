# DRE do Agente — Profit & Loss for AI agents on Stellar

> "DRE" is the Brazilian name for an income statement (Demonstração do Resultado do Exercício).

AI agents are starting to **earn** money (selling services) and **spend** money (paying APIs, data, compute) on their own, using payment protocols like x402 and MPP on Stellar.

Existing tools show what an agent **spent**. None of the tools we found show whether the agent is actually **making money**.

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
| Agent paying for a real service through x402 | 🔜 Planned |
| Owner approval on the phone when an expense is above the limit | 🔜 Planned |
| Web dashboard | 🔜 Planned |

## How to run

Requirements: [Node.js](https://nodejs.org) 18 or newer.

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

Every payment prints a link to [stellar.expert](https://stellar.expert/explorer/testnet), so anyone can check it on the network.

The first prototype (XLM only) is kept in `exemplos/dre-xlm.js`.

## Project structure

| File | What it does |
|---|---|
| `src/stellar.js` | Talks to Stellar testnet: wallets, trustlines, USDC payments |
| `setup.js` | Creates and prepares the test wallets |
| `demo.js` | Simulates a working day of the agent |
| `dre.js` | Reads the agent's USDC payments and builds the income statement |

## Why it matters

A business owner never looks only at expenses; they look at **profit**. As agents start running small businesses on their own, their owners need the same view: is this agent paying for itself or burning money?

## License

Copyright (C) 2026 Iranilton Ribas Caires.

This project is free software under the **GNU Affero General Public License v3.0** (AGPL-3.0), see [LICENSE](LICENSE).
You can use, study and change it, but if you distribute it or offer it as a network service, you must keep it open under the same license and credit the author.

## Author

Iranilton Ribas Caires (Brazil) — electrician and automation technician learning to build with AI and blockchain. Built with the help of AI coding assistants.
