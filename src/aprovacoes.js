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

const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function pagina() {
  const itens = [...pendentes.entries()].map(([id, p]) => `
    <div class="card">
      <div class="valor">Pagar ${p.valor.toFixed(2)} USDC</div>
      <div class="para">para ${esc(p.para.slice(0, 6))}...${esc(p.para.slice(-4))}</div>
      <div class="lucro">Lucro atual do agente: <b>${esc(p.lucroTxt)}</b></div>
      ${p.impacto ? `<div class="impacto">${esc(p.impacto)}</div>` : ""}
      <ul>${p.motivos.map(m => "<li>" + esc(m) + "</li>").join("")}</ul>
      <form method="post" action="/aprovar/${id}/sim?k=${CHAVE}"><button class="sim">APROVAR</button></form>
      <form method="post" action="/aprovar/${id}/nao?k=${CHAVE}"><button class="nao">NEGAR</button></form>
    </div>`).join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="3"><title>Disjuntor do agente</title>
<style>body{font-family:system-ui,sans-serif;background:#111;color:#eee;margin:0;padding:16px}
h1{font-size:20px}.card{background:#1d1d1d;border:2px solid #e0a000;border-radius:12px;padding:16px;margin-bottom:16px}
.valor{font-size:26px;font-weight:700}.para{color:#aaa;margin:4px 0 10px}ul{padding-left:18px;color:#ffcc66}
button{width:100%;font-size:22px;font-weight:700;padding:16px;border:0;border-radius:10px;margin-top:10px;color:#fff}
.sim{background:#1f9d55}.nao{background:#d63333}.vazio{color:#8c8;font-size:18px}.impacto{background:#3a2a00;color:#ffd166;border-radius:8px;padding:10px;margin-top:10px;font-weight:700}</style></head>
<body><h1>Disjuntor do agente</h1>${itens || '<p class="vazio">Nenhum pagamento esperando. O agente esta operando normal.</p>'}</body></html>`;
}

// Liga as rotas no app express do agente.
function ligarRotas(app) {
  const conferir = (req, res) => {
    if (req.query.k !== CHAVE) { res.status(403).send("Link invalido."); return false; }
    return true;
  };
  app.get("/aprovar", (req, res) => { if (conferir(req, res)) res.send(pagina()); });
  app.post("/aprovar/:id/:resposta", (req, res) => {
    if (!conferir(req, res)) return;
    const p = pendentes.get(req.params.id);
    if (p) p.responder(req.params.resposta === "sim");
    res.redirect("/aprovar?k=" + CHAVE);
  });
}

const quantosPendentes = () => pendentes.size;

module.exports = { perguntarDono, ligarRotas, enderecosLocais, quantosPendentes };
