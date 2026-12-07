/* App gbocriativo · Fase 1 (Hoje, Prospecção, visão de Clientes e Financeiro, notificações).
   Dados no Supabase, protegidos por RLS: cada conta só vê o que é dela. */
(function () {
"use strict";
var SB_URL = "https://rcpxruzawehdwrvzbpwi.supabase.co";
var SB_KEY = "sb_publishable_1r0xupKdxjkZPXDCaGCKEA_YvdSExjB";
var FN = SB_URL + "/functions/v1/push";
var SITE = "https://gbocriativo.github.io/";
var sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } });

/* ---------- estado ---------- */
var D = { config: null, clientes: [], pagamentos: [], prospects: [], checklist: [] };
var user = null, online = navigator.onLine, loaded = false;
var ui = { etapa: "todas", funil: "30", busca: "" };
var PLANOS = { mensal: 660, trimestral: 550 };

/* ---------- utilidades ---------- */
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function tI() { return iso(today()); }
function parse(s) { if (!s) return null; var a = String(s).slice(0, 10).split("-").map(Number); return new Date(a[0], a[1] - 1, a[2]); }
function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
function diff(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
function fmtD(s) { var d = parse(s); return d ? pad(d.getDate()) + "/" + pad(d.getMonth() + 1) : "—"; }
function fmtDY(s) { var d = parse(s); return d ? fmtD(s) + "/" + d.getFullYear() : "—"; }
function brl(n) { return (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }); }
function plural(n, s, p) { return n + " " + (n === 1 ? s : p); }
function weekStart(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return addDays(x, -((x.getDay() + 6) % 7)); }
function first(n) { return String(n || "").replace(/^@/, "").split(" ")[0]; }
function toast(m) { var t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 2600); }
function find(col, id) { return D[col].filter(function (x) { return x.id === id; })[0]; }
function cfg(k, def) { var v = D.config && D.config[k]; return v == null ? def : Number(v); }
function ativos() { return D.clientes.filter(function (c) { return (c.status || "ativo") === "ativo"; }); }
function cname(id) { var c = find("clientes", id); return c ? c.nome : "Cliente"; }

/* ---------- regras da prospecção (as mesmas do painel) ---------- */
var ETAPAS = [["indicado", "Indicado"], ["aquecendo", "Aquecendo"], ["abordado", "DM enviada"], ["conversando", "Conversando"], ["proposta", "Proposta"], ["fechou", "Fechou"], ["nao", "Não fechou"]];
var ETN = {}; ETAPAS.forEach(function (e) { ETN[e[0]] = e[1]; });
var POS_DM = ["abordado", "conversando", "proposta", "fechou", "nao"], RESP = ["conversando", "proposta", "fechou"];
function d10(p) { return p.ultimo_contato || String(p.criado_em || "").slice(0, 10); }
function dmDate(p) { return p.dm_em || (POS_DM.indexOf(p.etapa) >= 0 ? d10(p) : ""); }
function respondeu(p) { if (p.respondeu_em) return true; if (RESP.indexOf(p.etapa) >= 0) return true; return p.etapa === "nao" && !p.sem_resposta && !p.descartado && !!dmDate(p); }
function respDate(p) { return p.respondeu_em || (respondeu(p) ? d10(p) : ""); }
function propostaFeita(p) { return !!p.proposta_em || ["proposta", "fechou"].indexOf(p.etapa) >= 0; }
function passo(p) {
  var t = tI();
  if (p.etapa === "indicado") return { k: "aq1", cls: "", tag: "Aquecer · dia 1", txt: "Seguir e comentar de verdade num post recente.", bt: [["aq1", "Seguiu e comentou"], ["descartar", "Descartar"]] };
  if (p.etapa === "aquecendo") {
    if (p.aq_ult && p.aq_ult >= t) return null;
    if ((p.aq_passo || 1) < 2) return { k: "aq2", cls: "", tag: "Aquecer · dia 2", txt: "Responder um story ou comentar em outro post.", bt: [["aq2", "Feito"]] };
    return { k: "dm", cls: "o", tag: "Mandar a DM", txt: "Copie a 1ª mensagem" + (p.gancho ? " e comece pelo gancho." : "."), bt: [["copy1", "Copiar DM"], ["dm", "DM enviada"]] };
  }
  if (p.etapa === "abordado") {
    var dm = dmDate(p);
    if (!p.lembrete_em && dm && diff(dm, t) >= 3) return { k: "lb", cls: "w", tag: "Lembrete", txt: "Sem resposta há " + diff(dm, t) + " dias.", bt: [["copylb", "Copiar lembrete"], ["lembrete", "Lembrete enviado"], ["respondeu", "Respondeu"]] };
    if (p.lembrete_em && diff(p.lembrete_em, t) >= 4) return { k: "sr", cls: "w", tag: "Encerrar", txt: "Lembrete enviado em " + fmtD(p.lembrete_em) + " e nada de resposta.", bt: [["semresp", "Sem resposta"], ["respondeu", "Respondeu"]] };
    return null;
  }
  if ((p.etapa === "conversando" || p.etapa === "proposta") && p.retomar_em && p.retomar_em <= t) return { k: "rt", cls: "w", tag: "Retomar", txt: "Combinado para " + fmtD(p.retomar_em) + ".", bt: [["edit", "Abrir"]] };
  return null;
}
function hoje() { var ord = { dm: 0, lb: 1, sr: 1, rt: 2, aq2: 3, aq1: 4 }; return D.prospects.map(function (p) { return { p: p, x: passo(p) }; }).filter(function (o) { return o.x; }).sort(function (a, b) { return (ord[a.x.k] - ord[b.x.k]) || String(a.p.nome).localeCompare(String(b.p.nome)); }); }
function inWeek(d) { if (!d) return false; var ws = iso(weekStart(new Date())), we = iso(addDays(weekStart(new Date()), 7)); return d >= ws && d < we; }
function dmsSemana() { return D.prospects.filter(function (p) { return inWeek(dmDate(p)); }).length; }
function conversasMes() { var m = tI().slice(0, 7); return D.prospects.filter(function (p) { return (respDate(p) || "").slice(0, 7) === m; }).length; }
function funil(per) {
  var lim = per === "30" ? iso(addDays(today(), -30)) : "";
  var base = D.prospects.filter(function (p) { var d = dmDate(p); return d && d >= lim; });
  var n = base.length, r = base.filter(respondeu).length, pr = base.filter(propostaFeita).length, f = base.filter(function (p) { return p.etapa === "fechou"; }).length;
  function pc(x) { return n ? Math.round(x / n * 100) : 0; }
  return { n: n, r: r, taxa: pc(r), rows: [["DMs enviadas", n, 100], ["Responderam", r, pc(r)], ["Proposta", pr, pc(pr)], ["Fecharam", f, pc(f)]] };
}

/* ---------- mensagens prontas ---------- */
function msgs(p) {
  var n = first(p && p.nome);
  return {
    copy1: (p && p.gancho ? p.gancho + "\n\n" : "") + "Oi" + (n ? ", " + n : "") + ", bom dia!\n\nVi o conteúdo do seu cotidiano profissional e achei muito bom! Esse tipo de conteúdo tem potencial pra chegar em muito mais gente do que quem já te segue.\n\nSou o Gabriel, trabalho com marketing digital para jornalistas. Hoje acompanho o Jorge Natan (GE) e o Ari Aguiar (ESPN), e já trabalhei com a Jéssica Cescon (SporTV) e Yara Fantoni (jornalista esportiva).\n\nPosso te mostrar como seria o meu trabalho para o seu perfil?",
    copy2: "Fechado! Na mentoria, a gente monta junto o planejamento, o cronograma e os formatos (reels, carrosséis e stories) pensados pro seu nicho, e analisa os insights pra ver o que funciona.\n\nVocê publica, e eu acompanho com sessões de 1 h, um resumo das tarefas depois de cada uma e suporte pelo WhatsApp.\n\nTenho um diagnóstico grátis de 2 minutos que mostra o que mais segura o crescimento do seu perfil: " + SITE + "#diagnostico\n\nNa mesma página você vê como a mentoria funciona e os valores, sem compromisso. Depois a gente conversa sobre o resultado, pode ser?",
    copylb: "Oi" + (n ? ", " + n : "") + "! Tudo bem?\nPassando pra saber se você viu minha mensagem sobre o seu perfil. Se não for o momento, sem problema, fico à disposição. É só me chamar!"
  };
}
function copy(txt, ok) {
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast(ok || "Copiado"); }, fallback); else fallback();
  function fallback() { var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast(ok || "Copiado"); } catch (e) { toast("Não deu para copiar"); } ta.remove(); }
}

/* ---------- dados ---------- */
function cacheKey() { return "gbo-cache-" + (user ? user.id : ""); }
function saveCache() { try { localStorage.setItem(cacheKey(), JSON.stringify(D)); } catch (e) {} }
function loadCache() { try { var c = JSON.parse(localStorage.getItem(cacheKey())); if (c) D = c; return !!c; } catch (e) { return false; } }
function load() {
  return Promise.all([
    sb.from("config").select("*").maybeSingle(),
    sb.from("clientes").select("*").order("nome"),
    sb.from("pagamentos").select("*").order("vencimento"),
    sb.from("prospects").select("*").order("criado_em", { ascending: false }),
    sb.from("checklist").select("*").gte("dia", iso(addDays(today(), -14)))
  ]).then(function (r) {
    var err = r.filter(function (x) { return x.error; })[0]; if (err) throw err.error;
    D.config = r[0].data; D.clientes = r[1].data || []; D.pagamentos = r[2].data || []; D.prospects = r[3].data || []; D.checklist = r[4].data || [];
    loaded = true; saveCache(); render();
    if (!D.config) return sb.from("config").insert({}).select().single().then(function (x) { if (!x.error) { D.config = x.data; saveCache(); render(); } });
  }).catch(function (e) { if (!loaded && loadCache()) { loaded = true; render(); } toast(online ? "Não consegui atualizar os dados" : "Sem internet: mostrando a última versão"); console.warn(e); });
}
function upd(col, id, data, msg) {
  var rec = find(col, id); if (rec) Object.assign(rec, data); render();
  return sb.from(col).update(data).eq("id", id).then(function (r) { if (r.error) { toast("Não salvou. Tente de novo."); load(); } else { if (msg) toast(msg); saveCache(); } });
}

/* ---------- telas ---------- */
var V = {};
V.hoje = function () {
  var at = ativos(), mrr = at.reduce(function (a, c) { return a + (Number(c.valor_mensal) || 0); }, 0), meta = cfg("meta_mensal", 4000);
  var hj = hoje(), dI = tI(), ck = (D.checklist.filter(function (x) { return x.dia === dI; })[0] || {}).itens || {}, it = ckItens(today());
  var h = '<h1>Hoje <small>' + esc(new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })) + "</small></h1>";
  h += '<section class="card"><h2>Prospecção <small>' + plural(hj.length, "passo", "passos") + "</small></h2>" + (hj.length ? hj.slice(0, 6).map(rowPasso).join("") + (hj.length > 6 ? '<a class="btn" href="#prosp" style="margin-top:8px;width:100%">Ver todos os ' + hj.length + "</a>" : "") : '<p class="empty">Nada pendente na prospecção hoje.</p>') + "</section>";
  h += '<section class="card"><h2>Com os clientes <small>' + it.filter(function (x) { return ck[x[0]]; }).length + " de " + it.length + "</small></h2>" + (it.length ? it.map(function (x) { return '<button class="ck' + (ck[x[0]] ? " on" : "") + '" data-ck="' + x[0] + '" aria-pressed="' + !!ck[x[0]] + '"><span class="box"></span><span class="l">' + esc(x[1]) + "</span></button>"; }).join("") : '<p class="empty">Nenhum cliente ativo.</p>') + dots7() + "</section>";
  h += '<section class="card"><h2>Meta do mês <small>' + (meta ? Math.round(mrr / meta * 100) : 0) + '%</small></h2><div class="big">' + brl(mrr) + "<small> / " + brl(meta) + '</small></div><div class="bar"><i style="width:' + (meta ? Math.min(100, mrr / meta * 100) : 0) + '%"></i></div><p class="sub">' + (mrr >= meta ? "Meta atingida" : "Faltam " + brl(meta - mrr) + ": cerca de " + Math.ceil((meta - mrr) / PLANOS.mensal) + " no Mensal ou " + Math.ceil((meta - mrr) / PLANOS.trimestral) + " no Trimestral") + "</p></section>";
  var ms = marcos();
  h += '<section class="card"><h2>Datas importantes <small>60 dias</small></h2>' + (ms.length ? ms.slice(0, 6).map(function (m) { var d = diff(dI, m.d); return '<div class="row"><span class="cd ' + (d < 0 ? "l" : d === 0 ? "t" : d <= 7 ? "s" : "") + '">' + (d < 0 ? "há " + (-d) + " d" : d === 0 ? "hoje" : "em " + d + " d") + '</span><div class="m"><b>' + esc(m.t) + "</b><p>" + fmtDY(m.d) + " · " + esc(m.s) + "</p></div></div>"; }).join("") : '<p class="empty">Nada nos próximos 60 dias.</p>') + "</section>";
  return h;
};
function rowPasso(o) {
  var p = o.p, x = o.x, extra = x.k === "aq1" && p.comentario ? "<p>Comentário: <strong>" + esc(p.comentario) + "</strong></p>" : x.k === "dm" && p.gancho ? "<p>Gancho: <strong>" + esc(p.gancho) + "</strong></p>" : "";
  return '<div class="row"><div class="m" data-open="' + p.id + '"><span class="tag ' + x.cls + '">' + esc(x.tag) + "</span><b>" + esc(p.nome) + (p.handle && p.handle !== p.nome ? ' <span class="sub" style="display:inline">' + esc(p.handle) + "</span>" : "") + "</b><p>" + esc(x.txt) + "</p>" + extra + '</div><div class="e">' + x.bt.map(function (b, j) { return '<button class="sm' + (j === x.bt.length - 1 && x.bt.length > 1 && b[0] !== "descartar" ? " p" : j === 0 && x.bt.length === 1 ? " p" : "") + (b[0] === "descartar" ? " ghost" : "") + '" data-pp="' + b[0] + '" data-id="' + p.id + '">' + esc(b[1]) + "</button>"; }).join("") + "</div></div>";
}
function ckItens(d) { var dw = d.getDay(); return ativos().reduce(function (a, c) { var n = first(c.nome); if (dw === 0) a.push([c.id + "_rs", "Radar semanal enviado para " + n]); else { a.push([c.id + "_rd", "Radar do dia enviado para " + n]); a.push([c.id + "_st", "Lembrete dos stories para " + n]); } return a; }, []); }
function dots7() {
  var h = '<div style="display:flex;gap:6px;margin-top:12px">';
  for (var i = 6; i >= 0; i--) { var d = addDays(today(), -i), its = ckItens(d), dd = (D.checklist.filter(function (x) { return x.dia === iso(d); })[0] || {}).itens || {}, n = its.filter(function (x) { return dd[x[0]]; }).length; h += '<span style="display:flex;flex-direction:column;align-items:center;gap:3px;font-size:.66rem;color:var(--muted)"><i style="width:22px;height:22px;border-radius:6px;display:block;background:' + (its.length && n === its.length ? "var(--good)" : n ? "rgba(125,220,138,.45)" : "var(--line)") + '"></i>' + d.toLocaleDateString("pt-BR", { weekday: "short" }).slice(0, 3) + "</span>"; }
  return h + "</div>";
}
function marcos() {
  var t = today(), out = [];
  ativos().forEach(function (c) {
    if (c.fim) { out.push({ d: c.fim, t: "Fim do contrato · " + c.nome, s: c.plano_nome || "" }); if (c.fim >= tI()) out.push({ d: iso(addDays(parse(c.fim), -15)), t: "Conversar sobre renovação · " + first(c.nome), s: "15 dias antes do fim" }); }
    if (c.servico === "mentoria" && c.inicio && !c.depoimento_pedido) out.push({ d: iso(addDays(parse(c.inicio), 30)), t: "Pedir depoimento · " + first(c.nome), s: "1 mês de mentoria" });
  });
  D.pagamentos.forEach(function (p) { if (p.status !== "pago" && p.vencimento) out.push({ d: p.vencimento, t: "Parcela · " + cname(p.cliente_id) + " · " + brl(p.valor), s: p.descricao || "Pagamento" }); });
  var a = iso(addDays(t, -30)), b = iso(addDays(t, 60));
  return out.filter(function (m) { return m.d >= a && m.d <= b; }).sort(function (x, y) { return x.d < y.d ? -1 : 1; });
}
V.prosp = function () {
  var md = cfg("meta_dms", 25), ds = dmsSemana(), mc = cfg("meta_conversas", 8), cm = conversasMes(), fz = funil(ui.funil), hj = hoje();
  var aq = D.prospects.filter(function (p) { return p.etapa === "indicado" || p.etapa === "aquecendo"; }).length;
  var h = '<h1>Prospecção <span style="display:flex;gap:6px"><button class="sm" data-new="indicado">+ Indicado</button><button class="sm p" data-new="abordado">+ DM</button></span></h1>';
  h += '<div class="tiles"><div class="tile"><div class="k">DMs na semana</div><div class="v">' + ds + "<small> / " + md + '</small></div><div class="bar b"><i style="width:' + (md ? Math.min(100, ds / md * 100) : 0) + '%"></i></div></div><div class="tile"><div class="k">Conversas no mês</div><div class="v">' + cm + "<small> / " + mc + '</small></div><div class="bar"><i style="width:' + (mc ? Math.min(100, cm / mc * 100) : 0) + '%"></i></div></div><div class="tile"><div class="k">Taxa de resposta</div><div class="v">' + (fz.n ? fz.taxa + "%" : "—") + '</div><p class="sub">' + fz.r + " de " + plural(fz.n, "DM", "DMs") + '</p></div><div class="tile"><div class="k">Aquecendo</div><div class="v">' + aq + '</div><p class="sub">indicados + aquecimento</p></div></div>';
  if (hj.length) h += '<section class="card"><h2>Hoje <small>' + plural(hj.length, "passo", "passos") + "</small></h2>" + hj.map(rowPasso).join("") + "</section>";
  h += '<section class="card"><h2>Funil <div class="seg"><button data-funil="30" aria-pressed="' + (ui.funil === "30") + '">30 dias</button><button data-funil="tudo" aria-pressed="' + (ui.funil === "tudo") + '">Tudo</button></div></h2>' + (fz.n ? '<div class="fun">' + fz.rows.map(function (r, i) { return '<div class="fr"><span>' + r[0] + '</span><span class="bar' + (i === 3 ? "" : " b") + '"><i style="width:' + Math.max(r[1] ? 3 : 0, r[2]) + '%"></i></span><span class="v"><b>' + r[1] + "</b>" + (i ? " · " + r[2] + "%" : "") + "</span></div>"; }).join("") + "</div>" : '<p class="empty">Nenhuma DM registrada nesse período.</p>') + "</section>";
  var counts = {}; D.prospects.forEach(function (p) { counts[p.etapa] = (counts[p.etapa] || 0) + 1; });
  h += '<div class="seg"><button data-etapa="todas" aria-pressed="' + (ui.etapa === "todas") + '">Todos · ' + D.prospects.length + "</button>" + ETAPAS.map(function (e) { return '<button data-etapa="' + e[0] + '" aria-pressed="' + (ui.etapa === e[0]) + '">' + e[1] + " · " + (counts[e[0]] || 0) + "</button>"; }).join("") + "</div>";
  h += '<input id="busca" type="search" placeholder="Buscar nome ou @" value="' + esc(ui.busca) + '" aria-label="Buscar contato">';
  var q = ui.busca.toLowerCase(), list = D.prospects.filter(function (p) { return (ui.etapa === "todas" || p.etapa === ui.etapa) && (!q || (String(p.nome) + " " + (p.handle || "")).toLowerCase().indexOf(q) >= 0); });
  h += '<section class="card">' + (list.length ? list.map(function (p) {
    var chip = p.etapa === "fechou" ? "g" : p.etapa === "nao" ? "r" : p.etapa === "abordado" ? "w" : "b", info = [];
    if (dmDate(p) && POS_DM.indexOf(p.etapa) >= 0) info.push("DM " + fmtD(dmDate(p)));
    if (p.retomar_em && ["conversando", "proposta"].indexOf(p.etapa) >= 0) info.push("retomar " + fmtD(p.retomar_em));
    if (p.etapa === "nao") info.push(p.descartado ? "descartado" : p.sem_resposta ? "sem resposta" : "não fechou");
    return '<div class="row" data-open="' + p.id + '" style="cursor:pointer"><div class="m"><b>' + esc(p.nome) + "</b><p>" + esc([p.handle, info.join(" · ")].filter(Boolean).join(" · ")) + '</p></div><span class="chip ' + chip + '">' + ETN[p.etapa] + "</span></div>";
  }).join("") : '<p class="empty">Ninguém por aqui.</p>') + "</section>";
  return h;
};
V.clientes = function () {
  var h = "<h1>Clientes <small>" + plural(ativos().length, "ativo", "ativos") + "</small></h1>";
  h += D.clientes.length ? D.clientes.map(function (c) { var d = c.fim ? diff(tI(), c.fim) : null; return '<section class="card"><h2>' + esc(c.nome) + " <small>" + esc(c.plano_nome || "") + '</small></h2><div class="row"><div class="m"><b>' + brl(c.valor_mensal) + "/mês" + (c.edicao ? " · com edição" : "") + "</b><p>" + (c.inicio ? "Desde " + fmtDY(c.inicio) : "") + (c.fim ? " · até " + fmtDY(c.fim) + (d >= 0 ? " (faltam " + d + " dias)" : " (encerrado)") : "") + "</p>" + (c.handle ? "<p>" + esc(c.handle) + "</p>" : "") + '</div><span class="chip ' + ((c.status || "ativo") !== "ativo" ? "" : d != null && d <= 30 ? "w" : "g") + '">' + ((c.status || "ativo") !== "ativo" ? c.status : d != null && d <= 30 ? "renovar" : "ativo") + "</span></div></section>"; }).join("") : '<p class="empty">Nenhum cliente ainda.</p>';
  return h + '<p class="sub" style="text-align:center">Cadastro e edição de clientes, sessões e vídeos chegam na Fase 2. Até lá, use o painel.</p>';
};
V.fin = function () {
  var m = tI().slice(0, 7), pm = D.pagamentos.filter(function (p) { return (p.vencimento || "").slice(0, 7) === m; });
  var prev = pm.reduce(function (a, p) { return a + Number(p.valor); }, 0), rec = pm.filter(function (p) { return p.status === "pago"; }).reduce(function (a, p) { return a + Number(p.valor); }, 0);
  var atr = D.pagamentos.filter(function (p) { return p.status !== "pago" && p.vencimento && p.vencimento < tI(); });
  var prox = D.pagamentos.filter(function (p) { return p.status !== "pago"; });
  var h = '<h1>Financeiro <small>' + esc(new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" })) + "</small></h1>";
  h += '<div class="tiles"><div class="tile"><div class="k">Previsto no mês</div><div class="v">' + brl(prev) + '</div></div><div class="tile"><div class="k">Recebido</div><div class="v" style="color:var(--good)">' + brl(rec) + '</div></div><div class="tile"><div class="k">A receber</div><div class="v">' + brl(prev - rec) + '</div></div><div class="tile"><div class="k">Atrasado</div><div class="v" style="color:' + (atr.length ? "var(--bad)" : "inherit") + '">' + brl(atr.reduce(function (a, p) { return a + Number(p.valor); }, 0)) + "</div></div></div>";
  h += '<section class="card"><h2>Em aberto <small>' + prox.length + "</small></h2>" + (prox.length ? prox.map(function (p) { var d = diff(tI(), p.vencimento); return '<div class="row"><span class="cd ' + (d < 0 ? "l" : d === 0 ? "t" : d <= 7 ? "s" : "") + '">' + fmtD(p.vencimento) + '</span><div class="m"><b>' + esc(cname(p.cliente_id)) + " · " + brl(p.valor) + "</b><p>" + esc(p.descricao || "") + '</p></div><button class="sm p" data-pay="' + p.id + '">Recebi</button></div>'; }).join("") : '<p class="empty">Nada em aberto.</p>') + "</section>";
  var pagos = D.pagamentos.filter(function (p) { return p.status === "pago"; }).slice(-6).reverse();
  if (pagos.length) h += '<section class="card"><h2>Recebidos recentes</h2>' + pagos.map(function (p) { return '<div class="row"><div class="m"><b>' + esc(cname(p.cliente_id)) + " · " + brl(p.valor) + "</b><p>" + esc(p.descricao || "") + (p.pago_em ? " · pago em " + fmtD(p.pago_em) : "") + '</p></div><span class="chip g">pago</span></div>'; }).join("") + "</section>";
  return h;
};

/* ---------- casca ---------- */
var NAV = [["hoje", "Hoje", '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>'], ["prosp", "Prospecção", '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>'], ["clientes", "Clientes", '<path d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8"/>'], ["fin", "Financeiro", '<path d="M3 7h18v12H3zM3 11h18M7 15h3"/>']];
function route() { var v = (location.hash || "#hoje").slice(1); return V[v] ? v : "hoje"; }
function render() {
  if (!user) return renderLogin();
  document.body.classList.remove("out");
  var v = route(), hj = hoje().length;
  var keep = document.activeElement && document.activeElement.id === "busca";
  $("app").innerHTML = '<header><img src="icons/icon-192.png" alt=""><div><div class="t">gbo<span>criativo</span></div><div class="d">' + esc(user.email || "") + '</div></div><div class="acts"><button class="ghost ico" data-act="refresh" aria-label="Atualizar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg></button><button class="ghost ico" data-act="settings" aria-label="Ajustes"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg></button></div></header>' + (online ? "" : '<p class="offline">Sem internet: você está vendo a última versão salva. As mudanças voltam a funcionar quando a conexão voltar.</p>') + '<main id="view">' + (loaded ? V[v]() : '<p class="empty">Carregando seus dados…</p>') + '</main><nav aria-label="Seções">' + NAV.map(function (n) { return '<a href="#' + n[0] + '"' + (n[0] === v ? ' aria-current="page"' : "") + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' + n[2] + "</svg>" + n[1] + (n[0] === "prosp" && hj ? '<span class="badge">' + hj + "</span>" : "") + "</a>"; }).join("") + "</nav>";
  if (keep) { var b = $("busca"); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
}
function renderLogin() {
  document.body.classList.add("out");
  $("app").innerHTML = '<div class="login"><img src="icons/icon-192.png" alt=""><h1>gbo<span style="color:var(--blue)">criativo</span></h1><p class="sub">Entre para ver seus clientes, a prospecção e as notificações.</p><button class="gbtn" data-act="google"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.8-.4-4.1H24v7.7h12c-.2 2-1.6 5-4.6 7l7.1 5.5C42.7 36.7 45 31.1 45 24.5z"/><path fill="#34A853" d="M24 46c6 0 11-2 14.6-5.4l-7.1-5.5c-1.9 1.3-4.4 2.2-7.5 2.2-5.8 0-10.6-3.8-12.4-9.1l-7.3 5.7C7.9 41.1 15.4 46 24 46z"/><path fill="#FBBC05" d="M11.6 28.2c-.5-1.4-.7-2.8-.7-4.2s.3-2.9.7-4.2l-7.3-5.7C2.8 17.1 2 20.4 2 24s.8 6.9 2.3 9.9z"/><path fill="#EA4335" d="M24 10.7c4.1 0 6.9 1.8 8.5 3.3l6.2-6.1C34.9 4.4 30 2 24 2 15.4 2 7.9 6.9 4.3 14.1l7.3 5.7c1.8-5.3 6.6-9.1 12.4-9.1z"/></svg>Entrar com Google</button><form id="f-mail"><div class="f"><label for="mail">Ou receba um link de acesso no e-mail</label><input id="mail" type="email" required autocomplete="email" placeholder="seu@email.com"></div><button type="submit">Enviar link</button></form><p class="sub" id="login-msg"></p></div>';
}

/* ---------- formulário de contato ---------- */
function openProspect(p, etapa) {
  var isNew = !p; p = p || { etapa: etapa || "indicado", origem: etapa === "abordado" ? "DM" : "Indicação" };
  var m = msgs(p);
  var sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet";
  sh.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="sh-t"><h2 id="sh-t">' + (isNew ? "Novo contato" : esc(p.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>' +
    (isNew ? "" : '<div class="seg"><button class="sm" data-copy="copy1">Copiar 1ª DM</button><button class="sm" data-copy="copylb">Copiar lembrete</button><button class="sm" data-copy="copy2">Copiar 2ª mensagem</button>' + (p.handle ? '<a class="btn sm" href="https://instagram.com/' + encodeURIComponent(String(p.handle).replace(/^@/, "")) + '" target="_blank" rel="noopener">Abrir perfil</a>' : "") + "</div>") +
    '<form id="f-p"><div class="f"><label for="p-nome">Nome</label><input id="p-nome" name="nome" required value="' + esc(p.nome || "") + '"></div><div class="f2"><div class="f"><label for="p-handle">Instagram</label><input id="p-handle" name="handle" placeholder="@perfil" value="' + esc(p.handle || "") + '"></div><div class="f"><label for="p-etapa">Etapa</label><select id="p-etapa" name="etapa">' + ETAPAS.map(function (e) { return '<option value="' + e[0] + '"' + (p.etapa === e[0] ? " selected" : "") + ">" + e[1] + "</option>"; }).join("") + '</select></div></div><div class="f"><label for="p-com">Ideia de comentário (aquecimento)</label><input id="p-com" name="comentario" value="' + esc(p.comentario || "") + '"></div><div class="f"><label for="p-gan">Gancho da DM</label><input id="p-gan" name="gancho" value="' + esc(p.gancho || "") + '"></div><div class="f2"><div class="f"><label for="p-dm">DM enviada em</label><input id="p-dm" name="dm_em" type="date" value="' + esc(p.dm_em || (isNew && etapa === "abordado" ? tI() : "")) + '"></div><div class="f"><label for="p-rt">Retomar em</label><input id="p-rt" name="retomar_em" type="date" value="' + esc(p.retomar_em || "") + '"></div></div><div class="f"><label for="p-notas">Anotações</label><textarea id="p-notas" name="notas">' + esc(p.notas || "") + '</textarea></div><button class="p" type="submit">' + (isNew ? "Adicionar" : "Salvar") + "</button>" + (isNew ? "" : '<button type="button" class="danger" data-del="' + p.id + '">Excluir contato</button>') + "</form></div>";
  document.body.appendChild(sh);
  sh.addEventListener("click", function (e) { if (e.target === sh) sh.remove(); var c = e.target.closest("[data-copy]"); if (c) copy(m[c.dataset.copy], "Mensagem copiada"); });
  $("f-p").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = {};
    ["nome", "handle", "etapa", "comentario", "gancho", "dm_em", "retomar_em", "notas"].forEach(function (k) { var v = f.elements[k].value.trim(); data[k] = v === "" ? null : v; });
    var t = tI(), old = isNew ? "" : p.etapa;
    if (POS_DM.indexOf(data.etapa) >= 0 && !data.dm_em && (isNew || ["indicado", "aquecendo"].indexOf(old) >= 0)) data.dm_em = t;
    if (RESP.indexOf(data.etapa) >= 0 && !p.respondeu_em && (isNew || ["indicado", "aquecendo", "abordado"].indexOf(old) >= 0)) data.respondeu_em = t;
    if (["proposta", "fechou"].indexOf(data.etapa) >= 0 && !p.proposta_em && ["proposta", "fechou"].indexOf(old) < 0) data.proposta_em = t;
    if (data.etapa === "aquecendo" && old !== "aquecendo") { data.aq_passo = 1; data.aq_ult = t; data.aquece_ini = t; }
    if (isNew) { data.origem = p.origem; data.ultimo_contato = data.dm_em || null; }
    var q = isNew ? sb.from("prospects").insert(data).select().single() : sb.from("prospects").update(data).eq("id", p.id).select().single();
    q.then(function (r) { if (r.error) { toast("Não salvou: " + r.error.message); return; } if (isNew) D.prospects.unshift(r.data); else Object.assign(find("prospects", p.id), r.data); saveCache(); sh.remove(); render(); toast(isNew ? "Contato adicionado" : "Salvo"); });
  });
}
function openSettings() {
  var c = D.config || {};
  var sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet";
  var perm = "Notification" in window ? Notification.permission : "indisponível";
  sh.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="st-t"><h2 id="st-t">Ajustes <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>' +
    '<section class="card"><h2>Notificações neste aparelho <small>' + (perm === "granted" ? "ativas" : perm === "denied" ? "bloqueadas" : "desligadas") + '</small></h2><p class="sub" style="margin-bottom:10px">O resumo chega todo dia às 7h45. Ative em cada aparelho que quiser receber.</p><div style="display:grid;gap:8px"><button class="p" data-act="push-on">' + (perm === "granted" ? "Reativar neste aparelho" : "Ativar notificações") + '</button><button data-act="push-preview">Ver o resumo de hoje agora</button></div>' + (perm === "denied" ? '<p class="sub" style="margin-top:8px">O navegador bloqueou. Libere em Configurações do site › Notificações.</p>' : "") + "</section>" +
    '<form id="f-cfg"><div class="f2"><div class="f"><label for="c-dms">Meta de DMs por semana</label><input id="c-dms" name="meta_dms" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_dms", 25)) + '"></div><div class="f"><label for="c-conv">Conversas por mês</label><input id="c-conv" name="meta_conversas" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_conversas", 8)) + '"></div></div><div class="f"><label for="c-mes">Meta de receita por mês (R$)</label><input id="c-mes" name="meta_mensal" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_mensal", 4000)) + '"></div>' +
    [["push_resumo", "Resumo da manhã"], ["push_parcela", "Parcelas vencendo ou atrasadas no resumo"], ["push_datas", "Renovação, depoimento e fim de contrato no resumo"]].map(function (x) { return '<label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="' + x[0] + '" style="width:22px;min-height:22px"' + (c[x[0]] !== false ? " checked" : "") + "> " + x[1] + "</label>"; }).join("") +
    '<button class="p" type="submit">Salvar ajustes</button></form><a class="btn" href="' + SITE + '" target="_blank" rel="noopener">Abrir o site da mentoria</a><button data-act="logout">Sair da conta</button><p class="sub">App gbocriativo · Fase 1. O painel no Claude continua funcionando em paralelo.</p></div>';
  document.body.appendChild(sh);
  sh.addEventListener("click", function (e) { if (e.target === sh) sh.remove(); });
  $("f-cfg").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = { meta_dms: Number(f.elements.meta_dms.value) || 0, meta_conversas: Number(f.elements.meta_conversas.value) || 0, meta_mensal: Number(f.elements.meta_mensal.value) || 0, push_resumo: f.elements.push_resumo.checked, push_parcela: f.elements.push_parcela.checked, push_datas: f.elements.push_datas.checked };
    sb.from("config").upsert(Object.assign({ owner: user.id }, data)).select().single().then(function (r) { if (r.error) { toast("Não salvou"); return; } D.config = r.data; saveCache(); sh.remove(); render(); toast("Ajustes salvos"); });
  });
}

/* ---------- notificações ---------- */
function b64(s) { var p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; }
function callFn(op) { return sb.auth.getSession().then(function (s) { return fetch(FN, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.data.session.access_token }, body: JSON.stringify({ op: op }) }).then(function (r) { return r.json(); }); }); }
function pushOn() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) { toast("Este navegador não recebe notificações. No Android, use o Chrome."); return; }
  Notification.requestPermission().then(function (st) {
    if (st !== "granted") { toast("Notificações não autorizadas"); return; }
    return Promise.all([navigator.serviceWorker.ready, fetch(FN + "?op=vapid").then(function (r) { return r.json(); })]).then(function (x) {
      var reg = x[0], key = x[1].key;
      return reg.pushManager.getSubscription().then(function (old) { return old ? old.unsubscribe() : null; }).then(function () { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }); });
    }).then(function (sub) {
      var j = sub.toJSON();
      return sb.from("push_subs").upsert({ owner: user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, aparelho: navigator.userAgent.slice(0, 120) }, { onConflict: "endpoint" });
    }).then(function (r) { if (r && r.error) throw r.error; return callFn("test"); }).then(function () { toast("Pronto! Deve chegar um aviso de teste."); var s = $("sheet"); if (s) s.remove(); });
  }).catch(function (e) { console.warn(e); toast("Não consegui ativar. Tente de novo."); });
}

/* ---------- ações ---------- */
function acao(id, to) {
  var p = find("prospects", id); if (!p) return;
  var t = tI(), m = msgs(p);
  if (to === "copy1" || to === "copylb") { copy(m[to], "Mensagem copiada"); return; }
  if (to === "edit") { openProspect(p); return; }
  var up = {}, msg = "Atualizado";
  if (to === "aq1") { up = { etapa: "aquecendo", aq_passo: 1, aq_ult: t, aquece_ini: t }; msg = "Dia 1 feito. Amanhã tem o dia 2."; }
  else if (to === "aq2") { up = { aq_passo: 2, aq_ult: t }; msg = "Dia 2 feito. Amanhã é dia de DM."; }
  else if (to === "dm") { up = { etapa: "abordado", dm_em: t, ultimo_contato: t }; msg = "DM registrada. O lembrete aparece em 3 dias."; }
  else if (to === "lembrete") { up = { lembrete_em: t, ultimo_contato: t }; msg = "Lembrete registrado"; }
  else if (to === "respondeu") { up = { etapa: "conversando", respondeu_em: t, ultimo_contato: t, retomar_em: iso(addDays(today(), 2)) }; msg = "Boa! Agora é a 2ª mensagem."; }
  else if (to === "semresp") { up = { etapa: "nao", sem_resposta: true }; msg = "Encerrado como sem resposta"; }
  else if (to === "descartar") { up = { etapa: "nao", descartado: true }; msg = "Descartado"; }
  upd("prospects", id, up, msg);
}
function ckToggle(k) {
  var dI = tI(), row = D.checklist.filter(function (x) { return x.dia === dI; })[0];
  if (!row) { row = { dia: dI, itens: {} }; D.checklist.push(row); }
  row.itens = Object.assign({}, row.itens); row.itens[k] = !row.itens[k]; render();
  sb.from("checklist").upsert({ owner: user.id, dia: dI, itens: row.itens }).then(function (r) { if (r.error) { toast("Não salvou"); load(); } else saveCache(); });
}
document.addEventListener("click", function (e) {
  var el = e.target.closest("button,[data-open]"); if (!el) return;
  if (el.dataset.pp) { e.stopPropagation(); acao(el.dataset.id, el.dataset.pp); return; }
  if (el.dataset.open && !e.target.closest("button")) { openProspect(find("prospects", el.dataset.open)); return; }
  if (el.dataset.ck) { ckToggle(el.dataset.ck); return; }
  if (el.dataset.pay) { upd("pagamentos", el.dataset.pay, { status: "pago", pago_em: tI() }, "Pagamento registrado"); return; }
  if (el.dataset.etapa) { ui.etapa = el.dataset.etapa; render(); return; }
  if (el.dataset.funil) { ui.funil = el.dataset.funil; render(); return; }
  if (el.dataset.new) { openProspect(null, el.dataset.new); return; }
  if (el.dataset.del) { if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para excluir"; return; } var id = el.dataset.del; sb.from("prospects").delete().eq("id", id).then(function (r) { if (r.error) { toast("Não excluiu"); return; } D.prospects = D.prospects.filter(function (x) { return x.id !== id; }); saveCache(); var s = $("sheet"); if (s) s.remove(); render(); toast("Excluído"); }); return; }
  switch (el.dataset.act) {
    case "close": var s = $("sheet"); if (s) s.remove(); break;
    case "refresh": toast("Atualizando…"); load(); break;
    case "settings": openSettings(); break;
    case "push-on": pushOn(); break;
    case "push-preview": callFn("preview").then(function (r) { toast(r && r.enviados ? "Resumo enviado para " + plural(r.enviados, "aparelho", "aparelhos") : "Ative as notificações primeiro"); }, function () { toast("Não consegui enviar"); }); break;
    case "logout": sb.auth.signOut().then(function () { try { localStorage.removeItem(cacheKey()); } catch (x) {} location.reload(); }); break;
    case "google": sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } }).then(function (r) { if (r.error) $("login-msg").textContent = "O login com Google ainda não está configurado. Use o link por e-mail."; }); break;
  }
});
document.addEventListener("submit", function (e) {
  if (e.target.id !== "f-mail") return; e.preventDefault();
  var em = $("mail").value.trim(), msg = $("login-msg"); msg.textContent = "Enviando…";
  sb.auth.signInWithOtp({ email: em, options: { emailRedirectTo: location.origin + location.pathname } }).then(function (r) { msg.textContent = r.error ? "Não deu: " + r.error.message : "Pronto! Abra o link que chegou no seu e-mail neste aparelho."; });
});
document.addEventListener("input", function (e) { if (e.target.id === "busca") { ui.busca = e.target.value; render(); } });
document.addEventListener("keydown", function (e) { if (e.key === "Escape") { var s = $("sheet"); if (s) s.remove(); } });
window.addEventListener("hashchange", function () { var s = $("sheet"); if (s) s.remove(); render(); window.scrollTo(0, 0); });
window.addEventListener("online", function () { online = true; load(); });
window.addEventListener("offline", function () { online = false; render(); });
document.addEventListener("visibilitychange", function () { if (!document.hidden && user && online) load(); });

/* ---------- início ---------- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () {});
sb.auth.onAuthStateChange(function (ev, session) {
  var was = user && user.id; user = session ? session.user : null;
  if (user && user.id !== was) { loaded = loadCache(); render(); load(); }
  else if (!user) render();
});
sb.auth.getSession().then(function (r) { if (!r.data.session) render(); });
})();
