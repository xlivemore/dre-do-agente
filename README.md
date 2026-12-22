# DRE do Agente — Profit & Loss + circuit breaker for AI agents on Stellar

[![tests](https://github.com/xlivemore/dre-do-agente/actions/workflows/test.yml/badge.svg)](https://github.com/xlivemore/dre-do-agente/actions/workflows/test.yml)

**Spending guards for AI agents already exist. They ask: "is my agent spending too much?"**
**DRE do Agente asks "is my agent making money?", and acts on the answer.** It reads the agent's revenue and expenses on Stellar and stops, before it happens, a payment that would make a sale lose money, even when the agent is profitable overall. Margin reports and margin floors already exist in billing and telecom; I did not find one that stops an AI agent's own payment, before it is signed, because the sale it serves would lose money. See [what is different](#related-work-what-is-different).

**For owners and developers of AI agents that earn and spend USDC on Stellar (x402):** see whether your agent makes money, and stop a bad payment before it happens — with approval on your phone.

> "DRE" is the Brazilian name for an income statement (*Demonstração do Resultado do Exercício*): revenue − expenses = net profit.

**Live dashboard (no install, works on a phone):**
**https://xlivemore.github.io/dre-do-agente/?a=GCTPH62K6H7IEAPBAEYCLKUTUZOYPOKKMJUSY5FSXWPYYWTQ2NUHB2DH**

**Hackathon submission:** https://dorahacks.io/build/55970

**Demo video (1:35, English narration):** https://youtu.be/dcIS22SmdI0 — phone approval (deny / approve / no answer), dashboard and on-chain proof.

Built for **Stellar Hacks: Full Orbit** (DoraHacks, December 2026). Runs on **Stellar testnet** with **Circle testnet USDC**. Everything below can be checked on the network.

## How to evaluate in 2 minutes

0. Watch the [demo video](https://youtu.be/dcIS22SmdI0) (1:35).
1. Open the [live dashboard](https://xlivemore.github.io/dre-do-agente/?a=GCTPH62K6H7IEAPBAEYCLKUTUZOYPOKKMJUSY5FSXWPYYWTQ2NUHB2DH) (phone or computer). It reads the agent's real testnet payments.
2. Look at the totals (PROFIT / LOSS, margin), then **P&L per day**: the total is green, but some days are red.
3. Click any **view** in the statement: it opens the real transaction on stellar.expert.
4. Click **View saved example** (or open [`?demo=1`](https://xlivemore.github.io/dre-do-agente/?demo=1)): a saved copy of the same real payments plus the circuit breaker's decisions (each with its reason), with the yellow dot (approved by the owner) and the red ✕ (blocked). It is clearly labeled as a copy, and it keeps working even if the testnet is reset.
5. **No wallet, 30 seconds:** `git clone https://github.com/xlivemore/dre-do-agente && cd dre-do-agente && npm install && npm run demo:offline` runs the real breaker code against a simulated statement: a normal sale, then a 0.50 purchase for a 0.10 sale that is denied, approved and left unanswered.
6. To see the breaker live and approve on your own phone, follow [Run it yourself](#run-it-yourself) (about 5 minutes).

## Why I built this

I am an elevator maintenance technician. Every elevator has a **safety circuit**: if something is about to go wrong, it stops the car first and asks questions later. Nobody waits for the accident to read the report.

Then I looked at AI agents that pay with x402. Imagine an agent that sells reports for 10 cents and buys data from another API to make each one. One day the data gets more expensive, or the agent picks a premium source by mistake, and now **every sale loses money**. The wallet balance still looks fine for days. By the time you notice, the money is gone.

So I built the two things I would want as the owner of that agent: an **income statement** that shows whether it really makes money, and a **safety circuit** that stops a bad payment before it happens and asks me on my phone.

## In one minute

AI agents now **earn** USDC (selling a report, an answer, an API call) and **spend** USDC (paying for data, tools, other agents) on their own, through [x402](https://developers.stellar.org/docs/build/apps/x402) on Stellar.

DRE do Agente gives the owner of such an agent three things:

1. **See** — an income statement for the agent, read straight from the network: revenue, expenses, net profit, margin, per day, with every payment linked to its transaction.
2. **Stop** — a circuit breaker that runs **before every payment** the agent makes. If the payment is too big, the daily budget would be passed, the agent's profit would turn negative, or **the purchase would make the sale it serves lose money**, the payment **does not happen** until the owner approves it on the phone.
3. **Prove** — every number comes from real Stellar transactions, so anyone can verify it.

## The problem

Many agent tools track or cap what an agent **spends**. But an agent that sells services is a small business, and a business owner never looks only at expenses — they look at **profit**:

- Is my agent paying for itself, or burning money?
- Which day did it start losing money, and why?
- Where is the money going?
- Can I stop a bad payment **before** it happens, not read about it the next day?

A wallet balance going down does not answer any of these. An income statement does.

## Related work: what is different

I reviewed the tools that already control what AI agents spend with x402. Spending guards exist, several of them in this same hackathon, and some are stronger than this project in one point: they enforce the limit on-chain, in the wallet itself. Examples: [AllowanceKit](https://github.com/fskroes/AllowanceKit), [SpendVeto](https://github.com/revanthrajeev/spendveto), [Stellar OrbitGuard](https://github.com/boowenchen/stellar-orbitguard), [Agent Spend Guardian](https://github.com/neqro/agent-spend-guardian) and [Stellar x402 Budget Guard](https://github.com/makhs1923-blip/stellar-x402-budget-guard).

They answer **"is my agent spending too much?"**. DRE do Agente answers **"is my agent making money?"**

| | Spending guards (examples above) | DRE do Agente |
|---|---|---|
| Per-payment limit | ✅ | ✅ |
| Daily limit | ✅ | ✅ |
| Human approval | ✅ (most) | ✅ on the phone |
| Recipient allowlist | ✅ (most) | ❌ not yet |
| Limit enforced by the wallet (smart contract) | ✅ (several) | ❌ not yet (roadmap) |
| Income statement of the agent (revenue, expenses, profit, margin, per day) | ❌ (Macropay reports margin, off-chain) | ✅ from the blockchain |
| Stops a purchase that would make **the sale it serves** lose money | ❌ not found | ✅ |
| Stops a payment if the agent's **total profit** would turn negative | ❌ not found | ✅ |
| Marks purchases **approved by the owner** apart from agent mistakes | ❌ not found | ✅ |

The closest profit tools I found only report or plan. [Macropay Agentic Margin](https://docs.macropay.ai/features/agents/margin) shows each agent's revenue, cost and margin from billing data, and its docs say margin is reporting only and never blocks a request. The [Agentic P&L Calculator](https://github.com/ianloe/agentic-PL) models an agent workforce's P&L for planning; it does not read real payments or stop any. The idea of a **margin floor** is not new in other fields: billing platforms such as [Polar](https://polar.sh/perspectives/blog/solution-recommendation/which-billing-platforms-let-you-rate-limit-a-customer-automatically-when-margin) describe rate-limiting a *customer* when the margin they bring drops below a floor, and SMS resellers block a route when its cost eats the margin. Those protect a seller from an unprofitable customer. DRE do Agente brings the same idea to the other side: it checks **the agent's own outgoing payment**, one by one, against the revenue of the sale it serves, read from the blockchain, and stops it before it is signed. Like the elevator safety circuit, the principle is proven; what is new here is where it is applied.

"Not found" means I did not find it, not that it cannot exist.

The two "not yet" items are the natural next steps, and they are in the [Roadmap](#roadmap). The breaker is built to sit on top of a wallet-level guard, not to replace it.

## Example: what the circuit breaker saves (illustrative)

*The numbers below are an example to show the arithmetic, not a measured result.*

An agent sells a report for **0.10 USDC**. To build it, it buys data for **0.03 USDC**. Margin: **70%**, profit **+0.07** per sale.

One day the agent starts buying a premium data feed at **0.50 USDC** per call (a bug, a prompt change, or a supplier raising its price), while still charging 0.10. Each sale now loses **0.40**.

| 100 sales like that | Without a breaker | With DRE do Agente |
|---|---|---|
| Agent spends | 100 × 0.50 = **50.00 USDC** | **0.00** — the first 0.50 purchase would make a 0.10 sale lose 0.40 (and is above the 0.05 limit), so it is stopped and the owner is asked |
| Agent earns | 100 × 0.10 = 10.00 USDC | 0.00 — the agent cannot deliver, so **its client is not charged either** |
| Result | **LOSS −40.00 USDC**, found later | **0.00 lost**, owner warned on the phone at the first attempt |

The owner's phone shows exactly what is at stake:

> **Pay 0.50 USDC**
> • the sale of 0.10 would lose money: costs 0.50, LOSS −0.40
> • payment of 0.50 is above the per-payment limit of 0.05
> *If approved, today's profit goes from PROFIT +0.24 to LOSS −0.26 USDC*
> **[ APPROVE ]   [ DENY ]**

If the owner approves on purpose, the dashboard marks that purchase **"approved by the owner"**, so a human decision is never confused with an agent mistake.

## Real results on testnet

Agent address: `GCTPH62K6H7IEAPBAEYCLKUTUZOYPOKKMJUSY5FSXWPYYWTQ2NUHB2DH` ([open in the live dashboard](https://xlivemore.github.io/dre-do-agente/?a=GCTPH62K6H7IEAPBAEYCLKUTUZOYPOKKMJUSY5FSXWPYYWTQ2NUHB2DH)).

As of 22 Dec 2026, 00:38 UTC (the same moment as the [saved demo copy](https://xlivemore.github.io/dre-do-agente/?demo=1); the live dashboard keeps changing as new tests run):

```
REVENUE        +6.00 USDC
EXPENSES       -3.71 USDC
NET PROFIT     PROFIT +2.29 USDC   (margin 38.2%)
```

The per-day view shows what a single total hides: **the total is green, but 20, 21 and 22 Dec are red** (LOSS −0.26, LOSS −0.33 and LOSS −0.19, UTC days). On each of those days the owner approved, on the phone, one 0.50 purchase for a 0.10 sale while testing the breaker.

Only the 21 and 22 Dec purchases carry the **"approved by the owner"** label: the breaker's decision log was added on the evening of 20 Dec, after that day's approval. We did not add the earlier one to the log afterwards. The saved copy joins the decision logs of two test sessions (21 Dec morning and evening), because the log lives in the server's memory.

Tested on testnet with real x402 payments: normal sale (paid), expensive purchase **denied** on the phone, **approved** on the phone, and **no answer** (blocked after 90 seconds). In every blocked case the agent's client was not charged.

## On-chain evidence (Stellar testnet)

Agent: [`GCTPH62K…NUHB2DH`](https://stellar.expert/explorer/testnet/account/GCTPH62K6H7IEAPBAEYCLKUTUZOYPOKKMJUSY5FSXWPYYWTQ2NUHB2DH) · USDC: Circle testnet (`GBBD47…LFLA5`). Every transaction of the agent is also listed, with links, in the [live dashboard](https://xlivemore.github.io/dre-do-agente/?a=GCTPH62K6H7IEAPBAEYCLKUTUZOYPOKKMJUSY5FSXWPYYWTQ2NUHB2DH).

| What | Amount | Transaction |
|---|---|---|
| Classic USDC payment: client → agent (revenue) | +5.00 | [`555aa30142…`](https://stellar.expert/explorer/testnet/tx/555aa30142bb8ca799f41204bb14bce7adf498df90d81ed4b7826e7a93a78aa4) |
| First x402 purchase: agent → supplier, data (expense) | −0.03 | [`a741758523…`](https://stellar.expert/explorer/testnet/tx/a7417585238be5886c369badd4a29989c5b0d4ea343496408a32b4419c926e2f) |
| First x402 sale: client → agent, report (revenue) | +0.10 | [`c49e70c8c2…`](https://stellar.expert/explorer/testnet/tx/c49e70c8c236621f3425de753575b523b641abb9a09aeb98d6dcf6960d09b0eb) |
| Expensive purchase **approved by the owner on the phone** (breaker had stopped it) | −0.50 | [`c918d48e75…`](https://stellar.expert/explorer/testnet/tx/c918d48e75ee7754e3fbf1b9cb6958799aa60136417387dbe3df8de149470b18) |
| Same test again on 22 Dec UTC: margin-only stop, then **approved by the owner** | −0.50 | [`0bb2ec2c11…`](https://stellar.expert/explorer/testnet/tx/0bb2ec2c1179c51316ae593d40f56078cd0e165aaea2eddf1609634583e8f0db) |
| The sale that needed it (sold at a loss, on purpose, to test) | +0.10 | [`dd41aafc9b…`](https://stellar.expert/explorer/testnet/tx/dd41aafc9b369131004e550a6414e004f3cc095d164e2ec4fb537515d39db839) |

Payments the breaker **blocked** have no transaction — that is the point. They appear as a red ✕ in the [demo copy](https://xlivemore.github.io/dre-do-agente/?demo=1), saved from the agent's own log.

## For judges: criteria → where to verify

| Criterion | Where to check it |
|---|---|
| Working product (30) | Live dashboard (link above) reading real testnet payments; transactions in the table above; `npm test` and `npm run demo:offline` green on GitHub Actions; full local run in about 5 minutes (Run it yourself) |
| Innovation (25) | The breaker decides on **profit**, not only on spending: it knows the sale a purchase serves and stops a purchase that would make that sale lose money (even when total profit and limits are fine), stops a payment if total profit would turn negative, shows the owner the impact on today's result, and marks owner-approved purchases apart from agent mistakes |
| Market fit (25) | For owners of AI agents that sell and buy through x402 on Stellar: an agent that earns is a small business, and the owner needs P&L and control before money is lost |
| Code quality (20) | Small, readable Node.js modules; 15 offline tests (income statement, breaker rules, sale margin, simultaneous payments, no double counting, approve / deny / no answer, fail-closed, `protectAgent` inside the official x402 client, translations) in CI; honest Limits section; AGPL-3.0 |

## How it works

```
 Client ──x402 0.10 USDC──▶ Agent (/report) ──x402 0.03 USDC──▶ Supplier (/data)
                              │
                              │ before EVERY payment:
                              ▼
                      Circuit breaker ── reads the agent's income statement (Horizon)
                              │
              ok ◀────────────┼────────────▶ sale would lose money / too big / over daily limit / profit < 0
          pay now             │                    │
                              │                    ▼
                              │           Owner's phone: APPROVE / DENY
                              │           (no answer in 90 s = DENY)
                              ▼
               Dashboard: revenue, expenses, profit, margin, per day,
               cumulative chart, where money went, breaker events
```

- **Revenue and expenses** come from the agent's USDC movements on the network: normal payments and **x402 payments** (Soroban token transfers). They are classified by **who paid whom**, not by memos, so x402 payments (which have no memo) are counted.
- **Only official Circle USDC** counts. A fake token called "USDC" from another issuer, and XLM, are ignored. Network fees (fractions of a cent in XLM) are left out.
- **The breaker** uses the official x402 client hook that runs before a payment is created. Returning "abort" means the payment is never signed. It **fails closed**: if it cannot read the network, the payment does not happen, and **no answer from the owner within 90 seconds = payment blocked**. When in doubt, the agent does not pay.
- **If the agent cannot deliver** (payment denied, supplier down), it answers an error, and its own client is not charged.

## Use it in your own agent

If your agent already pays with an x402 client (`@x402/core`), one call adds the circuit breaker. Install it from GitHub (it is not on npm):

```
npm install github:xlivemore/dre-do-agente
```

```js
const { protectAgent, withSale } = require("dre-do-agente");

protectAgent(client, {
  address: "G...your agent's Stellar address",
  limits: { perPayment: 0.05, perDay: 1.0 },   // USDC
  app,                                         // optional: your Express app, to serve the phone approval page
});
```

From then on, before every payment the agent makes, the breaker reads the agent's income statement on Stellar and, if needed, asks the owner.

To let it check the **margin of each sale**, wrap the purchases that serve a sale:

```js
await withSale(0.10, () => fetchWithPayment(supplierUrl)); // this purchase serves a 0.10 sale
```

If the purchases for that sale would cost more than 0.10, the breaker stops them and tells the owner how much the sale would lose. Instead of the phone page you can pass `askOwner: async (request) => true | false` (for example, a chat message), and `onEvent: (decision) => {}` to log every decision. A wrong configuration throws an error instead of running unprotected. `servers.js` uses this same function.

## What this project does

| | |
|---|---|
| Reads the agent's **revenue and expenses** from Stellar, including x402 payments | income statement per day, margin, where the money went |
| Decides on **profit**, not only on spending | stops a purchase that would make the sale it serves lose money, and a payment that would turn total profit negative, besides per-payment and daily limits |
| Shows the owner **the impact before approving** | "If approved, today's profit goes from PROFIT +0.07 to LOSS −0.43" |
| Keeps **human decisions apart from agent mistakes** | purchases approved by the owner are marked on the chart and in the statement |
| **Fails closed** | no answer in 90 s, or no network, means no payment |

## Why Stellar

- **Fees of a fraction of a cent**, which make 0.03–0.10 USDC payments practical.
- **Native Circle USDC** and official **x402** packages (`@x402/stellar`).
- With the x402 facilitator paying the network fee, the agent only needs USDC to operate.
- Fast finality: the income statement updates seconds after a sale.

## Run it yourself

Requirements: [Node.js](https://nodejs.org) 20 or newer.

**Just want to see the breaker decide?** `npm install && npm run demo:offline` — no wallet, no internet, about 30 seconds.

```
git clone https://github.com/xlivemore/dre-do-agente
cd dre-do-agente
npm install
node setup.js
```

`setup.js` creates three **testnet** wallets — client, agent, supplier — saved in `wallets.secret` (never leaves your computer, ignored by git), funds them with test XLM for fees, and opens USDC trustlines. The first time, paste the client address it prints into the [Circle Faucet](https://faucet.circle.com) (USDC, Stellar Testnet), then run `node setup.js` again.

Then give the agent its first sale (it needs some USDC to buy data before it can sell a report):

```
node demo.js      # client pays the agent 5 USDC, agent pays the supplier 2 USDC
```

**Terminal 1** (leave it open):

```
node servers.js
```

It starts the supplier (`/data`, 0.03 USDC), the agent (`/report`, 0.10 USDC), the dashboard at **http://localhost:3001**, and prints a private link for the phone approval page (open it on a phone on the same Wi-Fi).

**Terminal 2:**

```
node client-x402.js           # a normal sale: income statement goes up (PROFIT +0.07)
node client-x402.js premium   # the agent needs 0.50 data: the breaker trips and asks the phone
```

Other commands:

```
npm test          # automated tests, offline (no network, no wallet needed)
node dre.js       # income statement of the saved agent in the terminal
node dre.js G...  # income statement of any testnet address
```

**Saved copy for the dashboard:** `node save-demo.js` saves the agent's real payments (and, if `servers.js` is running, the breaker's decisions) to `docs/demo.json`, shown by the dashboard with `?demo=1`.

**Settings** (environment variables): `LIMIT_PER_PAYMENT` (default 0.05), `LIMIT_PER_DAY` (default 1.00), `X402_FACILITATOR` (default `https://www.x402.org/facilitator`, the public testnet facilitator).

## Dashboard

- **Public mode** (GitHub Pages, any phone): paste any Stellar testnet address, or link to `?a=G...`. It reads the network straight from the browser — no server, no keys.
- **Local mode** (`node servers.js`, http://localhost:3001): the same page plus the circuit breaker live — status (ON / WAITING FOR OWNER), limits, last decisions, and on the chart a **yellow dot** for purchases approved by the owner and a **red ✕** for payments the breaker blocked.

The dashboard and the phone page are in **English by default**, with a **PT** button for Portuguese (the author's language).

It shows: revenue, expenses, net profit (PROFIT / LOSS), margin %, cumulative profit chart, where the money went, where revenue came from, income statement per day, and the full statement with x402 tags and transaction links.

## Status (honest)

| Part | Status |
|---|---|
| Test wallets, USDC trustlines, real USDC payments on testnet | ✅ Working |
| Income statement from the network, only official Circle USDC | ✅ Working |
| Agent sells and buys through x402 by itself | ✅ Working (tested on testnet) |
| x402 payments (Soroban token transfers) counted in the income statement | ✅ Working (tested on testnet) |
| Circuit breaker: per-payment limit, daily limit, profit check, phone approval | ✅ Working (tested: approve, deny, no answer) |
| Today's-profit impact shown on the approval | ✅ Working |
| Dashboard: public link and local mode with live breaker | ✅ Working (public link tested on a phone) |
| Automated tests (`npm test`, offline) | ✅ 15 passing |

## Limits (honest)

- **The breaker protects an agent that runs this code.** It lives inside the agent's program. A limit enforced by the wallet itself (Stellar smart accounts with spending-limit policies) is the next step.
- **Testnet only.** No real money is involved.
- **The phone approval page needs the same Wi-Fi** as the computer running the agent.
- **"Profit" is cash-based:** revenue minus expenses as they happen on the network. The per-sale check works when the agent wraps purchases with `withSale`, and the sale price comes from the agent's own code (in this demo, the report price), not from the network; the income statement itself does not yet split results per sale or endpoint.
- **Simultaneous payments** are checked one at a time inside one agent process, and each approved payment stays reserved until it shows up in the network statement (then it is counted once, from the statement; at most 5 minutes). Several separate processes sharing one wallet are not coordinated.
- **"Today" is the UTC day** (it turns at 21:00 in Brazil). The dashboard shows times in UTC.
- Breaker events are kept in memory while `servers.js` runs.

## Roadmap

1. Spending limit enforced by a Stellar smart account (passkey approval), not only by the agent's code.
2. Recipient allowlist: the agent can only pay suppliers the owner approved.
3. Income statement per sale and per endpoint: "this endpoint earns +42%, that one loses −18%".
4. Burn-rate and loop detection: "at this pace, today's budget ends in 18 minutes".
5. Approval outside the same Wi-Fi (for example a Telegram bot, which needs no public server), using the `askOwner` option.
6. Mainnet.

## Project structure

| File | What it does |
|---|---|
| `src/stellar.js` | Stellar testnet: wallets, trustlines, USDC payments |
| `src/x402.js` | x402: charge for a route; pay automatically when a route asks for payment |
| `index.js`, `src/protect.js` | `protectAgent()`: plug the breaker into any x402 client |
| `src/breaker.js` | Circuit breaker: limits, profit check and sale margin before each payment (`withSale()`) |
| `src/approvals.js` | Phone approval page (APPROVE / DENY, EN/PT), private link with a secret key |
| `dre.js` | Reads the agent's USDC movements (normal and x402) and builds the income statement |
| `servers.js` | Supplier and agent paid services, dashboard, breaker events |
| `client-x402.js` | Client buys a report through x402, then prints the agent's income statement |
| `docs/index.html` | Dashboard (public on GitHub Pages; local mode adds the live breaker) |
| `setup.js`, `demo.js` | Wallet setup and the agent's first sale |
| `test/breaker.test.js` | Automated tests (`npm test`): income statement, breaker rules, sale margin, simultaneous payments, approve / deny / no answer, fail-closed, `protectAgent`, translations |
| `offline-demo.js` | 30-second demo with no wallet and no internet: the real breaker code against a simulated statement (`npm run demo:offline`, also run in CI) |
| `save-demo.js` | Saves a copy of the agent's real payments for the dashboard's demo mode |
| `examples/dre-xlm.js` | First prototype (XLM only) |

## License

Copyright (C) 2026 Iranilton Ribas Caires.

Free software under the **GNU Affero General Public License v3.0** (AGPL-3.0), see [LICENSE](LICENSE). Why AGPL: anyone can use and build on it, but a company that runs it as a hosted service must also share its changes — the same idea as Linux and the GPL family. You can use, study and change it; if you distribute it or offer it as a network service, you must keep it open under the same license and credit the author.

## Author

**Iranilton Ribas Caires** (Santos, Brazil) — elevator maintenance technician at a multinational company and self-taught developer. I build electronics and IoT automation with Arduino as a hobby, and this is my first project with AI agents and blockchain.

I built it with the help of AI coding assistants, and I checked every number on the real Stellar testnet. Feedback and issues are welcome.
