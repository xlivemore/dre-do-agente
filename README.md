# DRE do Agente — Profit & Loss for AI agents on Stellar

> "DRE" is the Brazilian name for an income statement (Demonstração do Resultado do Exercício).

AI agents are starting to **earn** money (selling services) and **spend** money (paying APIs, data, compute) on their own, using payment protocols like x402 and MPP on Stellar.

Existing tools show what an agent **spent**. None of the tools we found show whether the agent is actually **making money**.

**DRE do Agente** reads an agent's payments directly from the Stellar network and builds a simple income statement:

```
RECEITA (revenue)   +50.00 XLM
DESPESA (expenses)  -20.00 XLM
LUCRO LIQUIDO       GANHO +30.00 XLM   (net profit)
```

Built for **Stellar Hacks: Full Orbit** (DoraHacks, December 2026).

## Status (honest)

| Part | Status |
|---|---|
| Create test accounts (client, agent, supplier) on Stellar testnet | ✅ Working |
| Real payments on testnet (client → agent, agent → supplier) | ✅ Working |
| Read the agent's payment history from Horizon and compute revenue, expenses, net profit | ✅ Working |
| Payments in USDC instead of XLM | 🔜 Planned |
| Agent paying for a real service through x402 | 🔜 Planned |
| Owner approval on the phone when an expense is above the limit | 🔜 Planned |
| Web dashboard | 🔜 Planned |

## How to run

Requirements: [Node.js](https://nodejs.org) 18 or newer.

```
git clone <this repository>
cd dre-do-agente
npm install
node dre.js
```

The script:

1. Creates three new accounts on Stellar **testnet** and funds them with Friendbot (test money, no real value).
2. The client pays the agent 50 XLM ("venda relatorio" = report sale) → **revenue**.
3. The agent pays the supplier 20 XLM ("compra dados" = data purchase) → **expense**.
4. Reads the agent's payments from Horizon and prints the income statement.

Every payment prints its **transaction hash**, which can be checked on a Stellar testnet explorer such as [stellar.expert](https://stellar.expert/explorer/testnet).

## Why it matters

A business owner never looks only at expenses; they look at **profit**. As agents start running small businesses on their own, their owners need the same view: is this agent paying for itself or burning money?

## Author

Iranilton Ribas Caires (Brazil) — electrician and automation technician learning to build with AI and blockchain. Built with the help of AI coding assistants.
