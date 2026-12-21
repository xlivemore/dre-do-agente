// Pagina de aprovacao no celular: Aprovar / Negar.
// Abra no celular, na mesma rede Wi-Fi do notebook, o link que o servidor mostrar.
// O link tem uma chave secreta aleatoria: so quem tem o link consegue aprovar.
const crypto = require("crypto");
const os = require("os");

const CHAVE = crypto.randomBytes(9).toString("base64url");
const pendentes = new Map(); // id -> { valor, para, motivos, lucroTxt, responder }
const ESPERA_MS = 90 * 1000; // sem resposta em 90 s = NEGADO

function enderecosLocais(porta) {
  const lista = [];
  for (const placas of Object.values(os.networkInterfaces()))
    for (const p of placas || [])
      if (p.family === "IPv4" && !p.internal) lista.push("http://" + p.address + ":" + porta + "/aprovar?k=" + CHAVE);
  return lista.length ? lista : ["http://localhost:" + porta + "/aprovar?k=" + CHAVE];
}

function perguntarDono(pedido) {
  const id = crypto.randomBytes(4).toString("hex");
  return new Promise(ok => {
    const fim = setTimeout(() => { pendentes.delete(id); ok(false); }, ESPERA_MS);
    pendentes.set(id, { ...pedido, responder: r => { clearTimeout(fim); pendentes.delete(id); ok(r); } });
    console.log("[disjuntor] Aguardando o dono no celular (ate 90 s)...");
  });
}

// Idioma da pagina: ingles por padrao; "&l=pt" mostra em portugues.
const TXT = {
  en: { titulo: "Agent circuit breaker", pagar: "Pay", para: "to", lucro: "Agent's current profit:", sim: "APPROVE", nao: "DENY",
        vazio: "No payment waiting. The agent is running normally.", outro: "PT" },
  pt: { titulo: "Disjuntor do agente", pagar: "Pagar", para: "para", lucro: "Lucro atual do agente:", sim: "APROVAR", nao: "NEGAR",
        vazio: "Nenhum pagamento esperando. O agente esta operando normal.", outro: "EN" },
};
// Os textos do disjuntor saem em portugues; em ingles, sao traduzidos aqui.
function traduzir(s, l) {
  if (l === "pt") return s;
  return String(s)
    .replace(/pagamento de ([\d.]+) passa do limite de ([\d.]+) por pagamento/, "payment of $1 is above the per-payment limit of $2")
    .replace(/gasto de hoje iria para ([\d.]+), limite do dia e ([\d.]+)/, "today's spending would reach $1; daily limit is $2")
    .replace(/o lucro ficaria negativo: PERDA -([\d.]+)/, "profit would turn negative: LOSS -$1")
    .replace(/a venda de ([\d.]+) ficaria no prejuizo: custos de ([\d.]+), PERDA -([\d.]+)/, "the sale of $1 would lose money: costs $2, LOSS -$3")
    .replace(/Se aprovar, o lucro de hoje vai de (.+) para (.+) USDC/, "If approved, today's profit goes from $1 to $2 USDC")
    .replace(/GANHO \+/g, "PROFIT +").replace(/PERDA -/g, "LOSS -");
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function pagina(l) {
  const T = TXT[l], q = "k=" + CHAVE + (l === "pt" ? "&l=pt" : "");
  const itens = [...pendentes.entries()].map(([id, p]) => `
    <div class="card">
      <div class="valor">${T.pagar} ${p.valor.toFixed(2)} USDC</div>
      <div class="para">${T.para} ${esc(p.para.slice(0, 6))}...${esc(p.para.slice(-4))}</div>
      <div class="lucro">${T.lucro} <b>${esc(traduzir(p.lucroTxt, l))}</b></div>
      ${p.impacto ? `<div class="impacto">${esc(traduzir(p.impacto, l))}</div>` : ""}
      <ul>${p.motivos.map(m => "<li>" + esc(traduzir(m, l)) + "</li>").join("")}</ul>
      <form method="post" action="/aprovar/${id}/sim?${q}"><button class="sim">${T.sim}</button></form>
      <form method="post" action="/aprovar/${id}/nao?${q}"><button class="nao">${T.nao}</button></form>
    </div>`).join("");
  return `<!doctype html><html lang="${l === "pt" ? "pt-BR" : "en"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="3"><title>${T.titulo}</title>
<style>body{font-family:system-ui,sans-serif;background:#111;color:#eee;margin:0;padding:16px}
h1{font-size:20px}.card{background:#1d1d1d;border:2px solid #e0a000;border-radius:12px;padding:16px;margin-bottom:16px}
.valor{font-size:26px;font-weight:700}.para{color:#aaa;margin:4px 0 10px}ul{padding-left:18px;color:#ffcc66}
button{width:100%;font-size:22px;font-weight:700;padding:16px;border:0;border-radius:10px;margin-top:10px;color:#fff}
.sim{background:#1f9d55}.nao{background:#d63333}.vazio{color:#8c8;font-size:18px}.idioma{color:#9fc1ff;border:1px solid #2a3550;border-radius:8px;padding:6px 10px;text-decoration:none;font-weight:700}.impacto{background:#3a2a00;color:#ffd166;border-radius:8px;padding:10px;margin-top:10px;font-weight:700}</style></head>
<body><div style="display:flex;justify-content:space-between;align-items:center"><h1>${T.titulo}</h1><a class="idioma" href="/aprovar?k=${CHAVE}${l === "pt" ? "" : "&l=pt"}">${T.outro}</a></div>${itens || '<p class="vazio">' + T.vazio + "</p>"}</body></html>`;
}

// Liga as rotas no app express do agente.
function ligarRotas(app) {
  const conferir = (req, res) => {
    if (req.query.k !== CHAVE) { res.status(403).send("Invalid link. / Link invalido."); return false; }
    return true;
  };
  app.get("/aprovar", (req, res) => { if (conferir(req, res)) res.send(pagina(req.query.l === "pt" ? "pt" : "en")); });
  app.post("/aprovar/:id/:resposta", (req, res) => {
    if (!conferir(req, res)) return;
    const p = pendentes.get(req.params.id);
    if (p) p.responder(req.params.resposta === "sim");
    res.redirect("/aprovar?k=" + CHAVE + (req.query.l === "pt" ? "&l=pt" : ""));
  });
}

const quantosPendentes = () => pendentes.size;

module.exports = { perguntarDono, ligarRotas, enderecosLocais, quantosPendentes, traduzir };
