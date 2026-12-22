// Phone approval page: Approve / Deny.
// Open, on a phone on the same Wi-Fi as the computer, the link the server prints.
// The link carries a random secret key: only someone with the link can approve.
const crypto = require("crypto");
const os = require("os");

const KEY = crypto.randomBytes(9).toString("base64url");
const pending = new Map(); // id -> { amount, to, reasons, profitText, impact, answer }
const WAIT_MS = 90 * 1000; // no answer within 90 s = DENIED

function localLinks(port) {
  const list = [];
  for (const cards of Object.values(os.networkInterfaces()))
    for (const c of cards || [])
      if (c.family === "IPv4" && !c.internal) list.push("http://" + c.address + ":" + port + "/approve?k=" + KEY);
  return list.length ? list : ["http://localhost:" + port + "/approve?k=" + KEY];
}

function askOwner(request) {
  const id = crypto.randomBytes(4).toString("hex");
  return new Promise((done) => {
    const timer = setTimeout(() => { pending.delete(id); done(false); }, WAIT_MS);
    pending.set(id, { ...request, answer: (yes) => { clearTimeout(timer); pending.delete(id); done(yes); } });
    console.log("[breaker] Waiting for the owner on the phone (up to 90 s)...");
  });
}

// Page language: English by default; "&l=pt" shows it in Portuguese.
const TEXT = {
  en: { title: "Agent circuit breaker", pay: "Pay", to: "to", profit: "Agent's current profit:", yes: "APPROVE", no: "DENY",
        empty: "No payment waiting. The agent is running normally.", other: "PT" },
  pt: { title: "Disjuntor do agente", pay: "Pagar", to: "para", profit: "Lucro atual do agente:", yes: "APROVAR", no: "NEGAR",
        empty: "Nenhum pagamento esperando. O agente está operando normalmente.", other: "EN" },
};
// The breaker writes its reasons in English; for the Portuguese page they are translated here.
function translate(s, lang) {
  if (lang !== "pt") return String(s);
  return String(s)
    .replace(/payment of ([\d.]+) is above the per-payment limit of ([\d.]+)/, "pagamento de $1 passa do limite de $2 por pagamento")
    .replace(/today's spending would reach ([\d.]+); daily limit is ([\d.]+)/, "gasto de hoje iria para $1; limite do dia é $2")
    .replace(/profit would turn negative: LOSS -([\d.]+)/, "o lucro ficaria negativo: PERDA -$1")
    .replace(/the sale of ([\d.]+) would lose money: costs ([\d.]+), LOSS -([\d.]+)/, "a venda de $1 daria prejuízo: custos de $2, PERDA -$3")
    .replace(/If approved, today's profit goes from (.+) to (.+) USDC/, "Se aprovar, o lucro de hoje vai de $1 para $2 USDC")
    .replace(/PROFIT \+/g, "LUCRO +").replace(/LOSS -/g, "PERDA -");
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function page(lang) {
  const T = TEXT[lang], q = "k=" + KEY + (lang === "pt" ? "&l=pt" : "");
  const items = [...pending.entries()].map(([id, p]) => `
    <div class="card">
      <div class="amount">${T.pay} ${p.amount.toFixed(2)} USDC</div>
      <div class="to">${T.to} ${esc(p.to.slice(0, 6))}...${esc(p.to.slice(-4))}</div>
      <div class="profit">${T.profit} <b>${esc(translate(p.profitText, lang))}</b></div>
      ${p.impact ? `<div class="impact">${esc(translate(p.impact, lang))}</div>` : ""}
      <ul>${p.reasons.map((r) => "<li>" + esc(translate(r, lang)) + "</li>").join("")}</ul>
      <form method="post" action="/approve/${id}/yes?${q}"><button class="yes">${T.yes}</button></form>
      <form method="post" action="/approve/${id}/no?${q}"><button class="no">${T.no}</button></form>
    </div>`).join("");
  return `<!doctype html><html lang="${lang === "pt" ? "pt-BR" : "en"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="3"><title>${T.title}</title>
<style>body{font-family:system-ui,sans-serif;background:#111;color:#eee;margin:0;padding:16px}
h1{font-size:20px}.card{background:#1d1d1d;border:2px solid #e0a000;border-radius:12px;padding:16px;margin-bottom:16px}
.amount{font-size:26px;font-weight:700}.to{color:#aaa;margin:4px 0 10px}ul{padding-left:18px;color:#ffcc66}
button{width:100%;font-size:22px;font-weight:700;padding:16px;border:0;border-radius:10px;margin-top:10px;color:#fff}
.yes{background:#1f9d55}.no{background:#d63333}.empty{color:#8c8;font-size:18px}.lang{color:#9fc1ff;border:1px solid #2a3550;border-radius:8px;padding:6px 10px;text-decoration:none;font-weight:700}.impact{background:#3a2a00;color:#ffd166;border-radius:8px;padding:10px;margin-top:10px;font-weight:700}</style></head>
<body><div style="display:flex;justify-content:space-between;align-items:center"><h1>${T.title}</h1><a class="lang" href="/approve?k=${KEY}${lang === "pt" ? "" : "&l=pt"}">${T.other}</a></div>${items || '<p class="empty">' + T.empty + "</p>"}</body></html>`;
}

// Mounts the routes on the agent's Express app.
function mountRoutes(app) {
  const allowed = (req, res) => {
    if (req.query.k !== KEY) { res.status(403).send("Invalid link."); return false; }
    return true;
  };
  app.get("/approve", (req, res) => { if (allowed(req, res)) res.send(page(req.query.l === "pt" ? "pt" : "en")); });
  app.post("/approve/:id/:answer", (req, res) => {
    if (!allowed(req, res)) return;
    const p = pending.get(req.params.id);
    if (p) p.answer(req.params.answer === "yes");
    res.redirect("/approve?k=" + KEY + (req.query.l === "pt" ? "&l=pt" : ""));
  });
}

const pendingCount = () => pending.size;

module.exports = { askOwner, mountRoutes, localLinks, pendingCount, translate };
