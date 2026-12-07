/* App gbocriativo · Fase 2 (Hoje, Prospecção, Clientes e mentorias, Financeiro, notificações).
   Dados no Supabase, protegidos por RLS: cada conta só vê o que é dela. */
(function () {
"use strict";
var SB_URL = "https://rcpxruzawehdwrvzbpwi.supabase.co";
var SB_KEY = "sb_publishable_1r0xupKdxjkZPXDCaGCKEA_YvdSExjB";
var FN = SB_URL + "/functions/v1/push";
var SITE = "https://gbocriativo.github.io/";
var sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } });

/* ---------- estado ---------- */
var D = { config: null, clientes: [], pagamentos: [], prospects: [], checklist: [], sessoes: [] };
var user = null, online = navigator.onLine, loaded = false, det = null;
var ui = { etapa: "todas", funil: "30", busca: "" };
var PLANOS = { mensal: 660, trimestral: 550 };
var PLANO_OPC = [["mensal", "Pacote Mensal · R$ 660 (4 sessões)"], ["trimestral", "Intensiva Trimestral · R$ 450 + 600 + 600 (12 sessões)"], ["avulsa", "Sessão Avulsa · R$ 200"], ["gestao", "Gestão de Instagram (valor livre)"]];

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
function addMonths(s, n) { var d = parse(s), x = new Date(d.getFullYear(), d.getMonth() + n, 1), last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(d.getDate(), last)); return iso(x); }
function dLocal(ts) { return iso(new Date(ts)); }
function hm(ts) { var d = new Date(ts); return pad(d.getHours()) + "h" + (d.getMinutes() ? pad(d.getMinutes()) : ""); }
function diaSem(ts) { var d = new Date(ts); return d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "") + " " + pad(d.getDate()) + "/" + pad(d.getMonth() + 1); }
function quando(ts) { var d = diff(tI(), dLocal(ts)); return d === 0 ? "hoje" : d === 1 ? "amanhã" : d === -1 ? "ontem" : diaSem(ts); }
function sessoesDe(c) { return D.sessoes.filter(function (s) { return s.cliente_id === c.id; }).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; }); }
function usoSessoes(c) { var ini = c.inicio || "0000", ss = sessoesDe(c).filter(function (s) { return dLocal(s.inicio) >= ini; }), u = ss.filter(function (s) { return s.status === "feita" || s.status === "falta"; }).length; return { usadas: u, total: Number(c.sessoes_contratadas) || 0, agendadas: ss.filter(function (s) { return s.status === "agendada"; }).length }; }
function proxSessao(c) { var now = new Date().toISOString(); return sessoesDe(c).filter(function (s) { return s.status === "agendada" && s.inicio >= now; })[0]; }
function pendentesSessao() { var now = new Date().toISOString(); return D.sessoes.filter(function (s) { return s.status === "agendada" && s.inicio < now; }); }
function wa(n) { var d = String(n || "").replace(/\D/g, ""); if (!d) return ""; if (d.length <= 11) d = "55" + d; return "https://wa.me/" + d; }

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
function loadCache() { try { var c = JSON.parse(localStorage.getItem(cacheKey())); if (c) { D = c; D.sessoes = D.sessoes || []; } return !!c; } catch (e) { return false; } }
function load() {
  return Promise.all([
    sb.from("config").select("*").maybeSingle(),
    sb.from("clientes").select("*").order("nome"),
    sb.from("pagamentos").select("*").order("vencimento"),
    sb.from("prospects").select("*").order("criado_em", { ascending: false }),
    sb.from("checklist").select("*").gte("dia", iso(addDays(today(), -14))),
    sb.from("sessoes").select("*").order("inicio")
  ]).then(function (r) {
    var err = r.filter(function (x) { return x.error; })[0]; if (err) throw err.error;
    D.config = r[0].data; D.clientes = r[1].data || []; D.pagamentos = r[2].data || []; D.prospects = r[3].data || []; D.checklist = r[4].data || []; D.sessoes = r[5].data || [];
    loaded = true; saveCache(); render(); if (det) openDetalhe(det, true);
    if (!D.config) return sb.from("config").insert({}).select().single().then(function (x) { if (!x.error) { D.config = x.data; saveCache(); render(); } });
  }).catch(function (e) { if (!loaded && loadCache()) { loaded = true; render(); } toast(online ? "Não consegui atualizar os dados" : "Sem internet: mostrando a última versão"); console.warn(e); });
}
function upd(col, id, data, msg) {
  var rec = find(col, id); if (rec) Object.assign(rec, data); render(); if (det) openDetalhe(det, true);
  return sb.from(col).update(data).eq("id", id).then(function (r) { if (r.error) { toast("Não salvou. Tente de novo."); load(); } else { if (msg) toast(msg); saveCache(); } });
}

/* ---------- telas ---------- */
var V = {};
V.hoje = function () {
  var at = ativos(), mrr = at.reduce(function (a, c) { return a + (Number(c.valor_mensal) || 0); }, 0), meta = cfg("meta_mensal", 4000);
  var hj = hoje(), dI = tI(), ck = (D.checklist.filter(function (x) { return x.dia === dI; })[0] || {}).itens || {}, it = ckItens(today());
  var h = '<h1>Hoje <small>' + esc(new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })) + "</small></h1>";
  h += '<section class="card"><h2>Prospecção <small>' + plural(hj.length, "passo", "passos") + "</small></h2>" + (hj.length ? hj.slice(0, 6).map(rowPasso).join("") + (hj.length > 6 ? '<a class="btn" href="#prosp" style="margin-top:8px;width:100%">Ver todos os ' + hj.length + "</a>" : "") : '<p class="empty">Nada pendente na prospecção hoje.</p>') + "</section>";
  var sh = D.sessoes.filter(function (s) { return s.status === "agendada" && dLocal(s.inicio) === dI; }), pend = pendentesSessao().filter(function (s) { return dLocal(s.inicio) < dI; });
  if (sh.length || pend.length) h += '<section class="card"><h2>Mentorias <small>' + (sh.length ? plural(sh.length, "hoje", "hoje") : "") + "</small></h2>" + pend.concat(sh).map(rowSessao).join("") + "</section>";
  var ren = ativos().filter(function (c) { return c.fim && diff(dI, c.fim) >= 0 && diff(dI, c.fim) <= 30 && !(c.renovacao_em && c.renovacao_em >= iso(addDays(parse(c.fim), -45))); });
  if (ren.length) h += '<section class="card"><h2>Renovação <small>' + plural(ren.length, "contrato", "contratos") + "</small></h2>" + ren.map(function (c) { var d = diff(dI, c.fim); return '<div class="row"><span class="cd ' + (d <= 7 ? "t" : "s") + '">' + (d === 0 ? "hoje" : d + " d") + '</span><div class="m" data-cli="' + c.id + '"><b>' + esc(c.nome) + "</b><p>" + esc(c.plano_nome || "") + " · termina " + fmtD(c.fim) + (d <= 15 ? " · hora de conversar" : " · prepare os resultados") + '</p></div><div class="e"><button class="sm" data-cmsg="renov" data-id="' + c.id + '">Copiar proposta</button><button class="sm p" data-crenovar="' + c.id + '">Renovar</button></div></div>'; }).join("") + "</section>";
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
  h += '<section class="card full">' + (list.length ? list.map(function (p) {
    var chip = p.etapa === "fechou" ? "g" : p.etapa === "nao" ? "r" : p.etapa === "abordado" ? "w" : "b", info = [];
    if (dmDate(p) && POS_DM.indexOf(p.etapa) >= 0) info.push("DM " + fmtD(dmDate(p)));
    if (p.retomar_em && ["conversando", "proposta"].indexOf(p.etapa) >= 0) info.push("retomar " + fmtD(p.retomar_em));
    if (p.etapa === "nao") info.push(p.descartado ? "descartado" : p.sem_resposta ? "sem resposta" : "não fechou");
    return '<div class="row" data-open="' + p.id + '" style="cursor:pointer"><div class="m"><b>' + esc(p.nome) + "</b><p>" + esc([p.handle, info.join(" · ")].filter(Boolean).join(" · ")) + '</p></div><span class="chip ' + chip + '">' + ETN[p.etapa] + "</span></div>";
  }).join("") : '<p class="empty">Ninguém por aqui.</p>') + "</section>";
  return h;
};
V.clientes = function () {
  var at = ativos(), out = D.clientes.filter(function (c) { return (c.status || "ativo") !== "ativo"; }), mrr = at.reduce(function (a, c) { return a + (Number(c.valor_mensal) || 0); }, 0), teto = cfg("teto_clientes", 7);
  var h = '<h1>Clientes <button class="sm p" data-cnew="1">+ Cliente</button></h1>';
  h += '<div class="tiles"><div class="tile"><div class="k">Ativos</div><div class="v">' + at.length + "<small> / " + teto + '</small></div><div class="bar b"><i style="width:' + Math.min(100, at.length / (teto || 1) * 100) + '%"></i></div></div><div class="tile"><div class="k">Por mês</div><div class="v">' + brl(mrr) + '</div><p class="sub">soma dos contratos ativos</p></div></div>';
  var fech = D.prospects.filter(function (p) { return p.etapa === "fechou" && !(p.cliente_id && find("clientes", p.cliente_id)); });
  if (fech.length) h += '<section class="card"><h2>Fecharam na prospecção <small>' + plural(fech.length, "sem cadastro", "sem cadastro") + "</small></h2>" + fech.map(function (p) { return '<div class="row"><div class="m"><b>' + esc(p.nome) + "</b><p>" + esc([p.handle, p.notas].filter(Boolean).join(" · ")) + '</p></div><button class="sm p" data-virou="' + p.id + '">Cadastrar</button></div>'; }).join("") + '<p class="sub" style="margin-top:6px">Cadastre quando o contrato e o 1º pagamento estiverem combinados.</p></section>';
  var pend = pendentesSessao();
  if (pend.length) h += '<section class="card"><h2>Sessões para registrar <small>' + pend.length + "</small></h2>" + pend.map(rowSessao).join("") + "</section>";
  h += at.length ? at.map(cardCliente).join("") : '<p class="empty">Nenhum cliente ativo. Toque em + Cliente ou em "Virou cliente" num contato da prospecção.</p>';
  if (out.length) h += '<section class="card"><h2>Encerrados <small>' + out.length + "</small></h2>" + out.map(function (c) { return '<div class="row" data-cli="' + c.id + '" style="cursor:pointer"><div class="m"><b>' + esc(c.nome) + "</b><p>" + esc(c.plano_nome || "") + (c.fim ? " · até " + fmtDY(c.fim) : "") + '</p></div><span class="chip">' + esc(c.status) + "</span></div>"; }).join("") + "</section>";
  return h;
};
function cardCliente(c) {
  var d = c.fim ? diff(tI(), c.fim) : null, u = usoSessoes(c), px = proxSessao(c), ment = c.servico === "mentoria";
  var chip = d != null && d < 0 ? ["r", "vencido"] : d != null && d <= 30 ? ["w", "renovar"] : ["g", "ativo"];
  return '<section class="card cli" data-cli="' + c.id + '"><h2>' + esc(c.nome) + ' <span class="chip ' + chip[0] + '">' + chip[1] + '</span></h2><p class="sub">' + esc(c.plano_nome || "") + " · " + brl(c.valor_mensal) + "/mês" + (c.edicao ? " · com edição" : "") + "</p>" +
    (ment && u.total ? '<div class="bar b"><i style="width:' + Math.min(100, u.usadas / u.total * 100) + '%"></i></div><p class="sub">Sessões: <b style="color:var(--paper)">' + u.usadas + " de " + u.total + "</b>" + (px ? " · próxima " + quando(px.inicio) + " às " + hm(px.inicio) : " · nenhuma agendada") + "</p>" : "") +
    (c.fim ? '<p class="sub" style="margin-top:4px">' + (c.inicio ? fmtD(c.inicio) + " a " : "até ") + fmtDY(c.fim) + (d >= 0 ? " · faltam " + plural(d, "dia", "dias") : " · terminou") + "</p>" : "") + "</section>";
}
function rowSessao(s) {
  var c = find("clientes", s.cliente_id), passou = s.inicio < new Date().toISOString();
  return '<div class="row"><span class="cd' + (passou ? " l" : dLocal(s.inicio) === tI() ? " t" : "") + '">' + hm(s.inicio) + '</span><div class="m" data-cli="' + s.cliente_id + '"><b>' + esc(c ? c.nome : "Mentorado") + "</b><p>" + esc(quando(s.inicio)) + (passou ? " · como foi?" : "") + (s.notas ? " · " + esc(s.notas) : "") + '</p></div><div class="e">' +
    (passou ? '<button class="sm p" data-ss="feita" data-id="' + s.id + '">Feita</button><button class="sm" data-ss="falta" data-id="' + s.id + '">Faltou</button><button class="sm ghost" data-sedit="' + s.id + '">Remarcou</button>' : '<button class="sm" data-scopy="' + s.id + '">Lembrete</button><button class="sm ghost" data-sedit="' + s.id + '">Remarcar</button>') + "</div></div>";
}
V.fin = function () {
  var m = tI().slice(0, 7), pm = D.pagamentos.filter(function (p) { return (p.vencimento || "").slice(0, 7) === m; });
  var prev = pm.reduce(function (a, p) { return a + Number(p.valor); }, 0), rec = D.pagamentos.filter(function (p) { return p.status === "pago" && (p.pago_em || p.vencimento || "").slice(0, 7) === m; }).reduce(function (a, p) { return a + Number(p.valor); }, 0);
  var atr = D.pagamentos.filter(function (p) { return p.status !== "pago" && p.vencimento && p.vencimento < tI(); });
  var prox = D.pagamentos.filter(function (p) { return p.status !== "pago"; }).sort(function (a, b) { return (a.vencimento || "") < (b.vencimento || "") ? -1 : 1; }), meta = cfg("meta_mensal", 4000);
  var h = '<h1>Financeiro <button class="sm p" data-pnew="">+ Parcela</button></h1><p class="sub" style="margin-top:-8px">' + esc(new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" })) + "</p>";
  h += '<div class="tiles"><div class="tile"><div class="k">Recebido no mês</div><div class="v" style="color:var(--good)">' + brl(rec) + '</div><div class="bar"><i style="width:' + (meta ? Math.min(100, rec / meta * 100) : 0) + '%"></i></div><p class="sub">meta ' + brl(meta) + '</p></div><div class="tile"><div class="k">Previsto no mês</div><div class="v">' + brl(prev) + '</div><p class="sub">parcelas com vencimento no mês</p></div><div class="tile"><div class="k">A receber</div><div class="v">' + brl(prox.reduce(function (a, p) { return a + Number(p.valor); }, 0)) + '</div><p class="sub">' + plural(prox.length, "parcela", "parcelas") + '</p></div><div class="tile"><div class="k">Atrasado</div><div class="v" style="color:' + (atr.length ? "var(--bad)" : "inherit") + '">' + brl(atr.reduce(function (a, p) { return a + Number(p.valor); }, 0)) + '</div><p class="sub">' + plural(atr.length, "parcela", "parcelas") + "</p></div></div>";
  h += '<section class="card full"><h2>Em aberto <small>' + prox.length + "</small></h2>" + (prox.length ? prox.map(rowParcela).join("") : '<p class="empty">Nada em aberto.</p>') + "</section>";
  var pagos = D.pagamentos.filter(function (p) { return p.status === "pago"; }).sort(function (a, b) { return (a.pago_em || a.vencimento || "") < (b.pago_em || b.vencimento || "") ? 1 : -1; }).slice(0, 8);
  if (pagos.length) h += '<section class="card"><h2>Recebidos recentes</h2>' + pagos.map(function (p) { return '<div class="row"><div class="m"><b>' + esc(cname(p.cliente_id)) + " · " + brl(p.valor) + "</b><p>" + esc(p.descricao || "") + (p.pago_em ? " · pago em " + fmtD(p.pago_em) : "") + '</p></div><span class="chip g">pago</span></div>'; }).join("") + "</section>";
  return h;
};
function rowParcela(p) {
  var d = diff(tI(), p.vencimento), cobrar = d <= 1;
  return '<div class="row"><span class="cd ' + (d < 0 ? "l" : d === 0 ? "t" : d <= 7 ? "s" : "") + '">' + fmtD(p.vencimento) + '</span><div class="m"><b>' + esc(cname(p.cliente_id)) + " · " + brl(p.valor) + "</b><p>" + esc(p.descricao || "") + (d < 0 ? " · atrasada há " + plural(-d, "dia", "dias") : d === 0 ? " · vence hoje" : "") + (p.cobrado_em ? " · lembrete " + fmtD(p.cobrado_em) : "") + '</p></div><div class="e">' + (cobrar ? '<button class="sm" data-cobrar="' + p.id + '">Cobrar</button>' : "") + '<button class="sm p" data-pay="' + p.id + '">Recebi</button></div></div>';
}

/* ---------- mensagens dos clientes ---------- */
function cmsgs(c) {
  var n = first(c.nome), plano = c.plano_nome || "mentoria";
  return {
    renov: c.servico === "gestao"
      ? "Oi, " + n + "! Tudo bem?\n\nNosso contrato do " + plano + " termina em " + fmtDY(c.fim) + ". Queria aproveitar pra te mostrar a evolução do perfil nesse período e já deixar combinado o próximo ciclo, pra gente não perder o ritmo.\n\nPosso te mandar o resumo dos resultados e a gente conversa sobre a renovação?"
      : "Oi, " + n + "! Tudo bem?\n\nNosso ciclo da " + plano + " termina em " + fmtDY(c.fim) + ". Queria te mostrar o que evoluiu nesse período e já deixar a continuação combinada, pra não perder o ritmo.\n\nPra seguir, tem duas opções:\n• Pacote Mensal: R$ 660 (4 sessões)\n• Intensiva Trimestral: R$ 450 no 1º mês e R$ 600 nos meses 2 e 3 (ou R$ 1.535 à vista no Pix)\n\nQual faz mais sentido pra você agora?",
    depo: "Oi, " + n + "! Tudo bem?\n\nQueria te pedir um favor: você toparia escrever um depoimento curtinho (2 ou 3 linhas) sobre como está sendo a mentoria até aqui? Pode ser por aqui mesmo.\n\nVou usar no meu portfólio e na página da mentoria. Se preferir que eu não cite seu nome, é só me falar. Obrigado!",
    boas: "Oi, " + n + "! Seja muito bem-vindo(a) à mentoria! 🚀\n\nPra gente começar com tudo, me responde rapidinho:\n1. Qual o seu objetivo principal com o Instagram nos próximos 3 meses?\n2. Quantas vezes por semana você consegue postar hoje?\n3. O que mais te trava: ideia, gravação, edição ou constância?\n\nCom isso eu já chego na 1ª sessão com um plano pra você."
  };
}
function cobranca(p) {
  var c = find("clientes", p.cliente_id), n = first(c && c.nome), d = diff(tI(), p.vencimento);
  return "Oi" + (n ? ", " + n : "") + "! Tudo bem?\n\n" + (d < 0 ? "Passando pra lembrar da parcela de " + brl(p.valor) + " que venceu em " + fmtD(p.vencimento) : d === 0 ? "Passando pra lembrar que hoje vence a parcela de " + brl(p.valor) : "Passando pra lembrar da parcela de " + brl(p.valor) + " com vencimento em " + fmtD(p.vencimento)) + (p.descricao ? " (" + p.descricao + ")" : "") + ". O Pix é o mesmo de sempre.\n\nQualquer coisa, me chama!";
}
function lembreteSessao(s) { var c = find("clientes", s.cliente_id), q = quando(s.inicio); return "Oi, " + first(c && c.nome) + "! Confirmando nossa sessão " + (q === "hoje" || q === "amanhã" ? q : "de " + q) + " às " + hm(s.inicio) + ". Até lá! 👊"; }

/* ---------- planos ---------- */
function calcPlano(f) {
  var k = f.plano, ed = !!f.edicao && (k === "mensal" || k === "trimestral"), ini = f.inicio || tI(), v1 = f.venc || ini, P = [], r = { plano: k, edicao: ed, inicio: ini };
  if (k === "avulsa") { r.plano_nome = "Sessão Avulsa"; r.servico = "mentoria"; r.fim = ini; r.sessoes = 1; r.valor_mensal = 0; P.push([200, v1, "Sessão avulsa"]); }
  else if (k === "mensal") { r.plano_nome = "Pacote Mensal" + (ed ? " + edição" : ""); r.servico = "mentoria"; r.fim = addMonths(ini, 1); r.sessoes = 4; r.valor_mensal = 660 + (ed ? 600 : 0); P.push([660 + (ed ? 600 : 0), v1, "Pacote Mensal" + (ed ? " + edição de Reels" : "")]); }
  else if (k === "trimestral") {
    r.plano_nome = "Intensiva Trimestral" + (ed ? " + edição" : ""); r.servico = "mentoria"; r.fim = addMonths(ini, 3); r.sessoes = 12;
    if (f.pagamento === "avista") { r.valor_mensal = 512 + (ed ? 540 : 0); P.push([1535, v1, "Intensiva Trimestral · à vista no Pix"]); if (ed) for (var i = 0; i < 3; i++) P.push([540, addMonths(v1, i), "Edição de Reels · mês " + (i + 1)]); }
    else { r.valor_mensal = 550 + (ed ? 540 : 0); [450, 600, 600].forEach(function (v, i) { P.push([v + (ed ? 540 : 0), addMonths(v1, i), "Intensiva Trimestral · mês " + (i + 1) + (ed ? " + edição" : "")]); }); }
  } else { var n = Math.max(1, Number(f.meses) || 3), vm = Number(f.valor) || 0; r.plano_nome = f.plano_nome || "Gestão de Instagram"; r.servico = "gestao"; r.fim = addMonths(ini, n); r.sessoes = 0; r.valor_mensal = vm; for (var j = 0; j < n; j++) P.push([vm, addMonths(v1, j), r.plano_nome + " · mês " + (j + 1)]); }
  r.parcelas = P.filter(function (x) { return x[0] > 0; }); return r;
}

/* ---------- janelas ---------- */
function sheet(html, id) {
  var old = $("sheet"); if (old) old.remove();
  var sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet"; if (id) sh.dataset.det = id;
  sh.innerHTML = '<div role="dialog" aria-modal="true">' + html + "</div>";
  document.body.appendChild(sh);
  sh.addEventListener("click", function (e) { if (e.target === sh) closeSheet(); });
  return sh;
}
function closeSheet() { var s = $("sheet"); if (s) s.remove(); det = null; }
function openDetalhe(id, keepScroll) {
  var c = find("clientes", id); if (!c) { closeSheet(); return; }
  var old = $("sheet"), top = keepScroll && old && old.firstChild ? old.firstChild.scrollTop : 0;
  if (keepScroll && (!old || old.dataset.det !== id)) return;
  var u = usoSessoes(c), ss = sessoesDe(c), now = new Date().toISOString(), ment = c.servico === "mentoria", m = cmsgs(c);
  var fut = ss.filter(function (s) { return s.status === "agendada"; }), hist = ss.filter(function (s) { return s.status !== "agendada"; }).reverse().slice(0, 8);
  var pg = D.pagamentos.filter(function (p) { return p.cliente_id === c.id; }).sort(function (a, b) { return (a.vencimento || "") < (b.vencimento || "") ? -1 : 1; });
  var d = c.fim ? diff(tI(), c.fim) : null, ST = { feita: ["g", "feita"], falta: ["r", "faltou"], remarcada: ["w", "remarcada"], cancelada: ["", "cancelada"] };
  var h = '<h2>' + esc(c.nome) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub" style="margin-top:-6px">' + esc(c.plano_nome || "") + " · " + brl(c.valor_mensal) + "/mês" + (c.inicio ? " · " + fmtD(c.inicio) + " a " + fmtDY(c.fim) : "") + (d != null ? (d >= 0 ? " · faltam " + plural(d, "dia", "dias") : " · terminou") : "") + "</p>";
  h += '<div class="seg">' + (wa(c.whatsapp) ? '<a class="btn sm" href="' + wa(c.whatsapp) + '" target="_blank" rel="noopener">WhatsApp</a>' : "") + (c.handle ? '<a class="btn sm" href="https://instagram.com/' + encodeURIComponent(String(c.handle).replace(/^@/, "")) + '" target="_blank" rel="noopener">Instagram</a>' : "") + '<button class="sm" data-cedit="' + c.id + '">Editar</button><button class="sm" data-crenovar="' + c.id + '">Renovar</button></div>';
  if (ment) {
    h += '<section class="card"><h2>Sessões <small>' + u.usadas + " de " + u.total + " usadas</small></h2>" + (u.total ? '<div class="bar b"><i style="width:' + Math.min(100, u.usadas / u.total * 100) + '%"></i></div>' : "") +
      (fut.length ? fut.map(function (s) { var passou = s.inicio < now; return '<div class="row"><span class="cd' + (passou ? " l" : dLocal(s.inicio) === tI() ? " t" : "") + '">' + hm(s.inicio) + '</span><div class="m"><b>' + esc(quando(s.inicio)) + "</b>" + (s.notas ? "<p>" + esc(s.notas) + "</p>" : "") + '</div><div class="e">' + (passou ? '<button class="sm p" data-ss="feita" data-id="' + s.id + '">Feita</button><button class="sm" data-ss="falta" data-id="' + s.id + '">Faltou</button>' : '<button class="sm" data-scopy="' + s.id + '">Lembrete</button>') + '<button class="sm ghost" data-sedit="' + s.id + '">Remarcar</button></div></div>'; }).join("") : '<p class="sub" style="margin:6px 0">Nenhuma sessão agendada.</p>') +
      '<button class="p" style="width:100%;margin-top:8px" data-snew="' + c.id + '">+ Agendar sessão</button>' +
      (hist.length ? '<p class="sub" style="margin:12px 0 0">Histórico</p>' + hist.map(function (s) { var t = ST[s.status] || ["", s.status]; return '<div class="row"><span class="cd">' + fmtD(dLocal(s.inicio)) + '</span><div class="m"><b>' + hm(s.inicio) + "</b>" + (s.notas ? "<p>" + esc(s.notas) + "</p>" : "") + '</div><span class="chip ' + t[0] + '">' + t[1] + '</span><button class="sm ghost ico" data-sedit="' + s.id + '" aria-label="Editar sessão">✎</button></div>'; }).join("") : "") +
      '<p class="sub" style="margin-top:8px">Falta ou cancelamento em cima da hora conta como sessão feita. Sessões do Mensal não acumulam.</p></section>';
  }
  h += '<section class="card"><h2>Parcelas <small>' + brl(pg.filter(function (p) { return p.status !== "pago"; }).reduce(function (a, p) { return a + Number(p.valor); }, 0)) + " em aberto</small></h2>" + (pg.length ? pg.map(function (p) { return p.status === "pago" ? '<div class="row"><span class="cd">' + fmtD(p.vencimento) + '</span><div class="m"><b>' + brl(p.valor) + "</b><p>" + esc(p.descricao || "") + (p.pago_em ? " · pago " + fmtD(p.pago_em) : "") + '</p></div><span class="chip g">pago</span></div>' : rowParcela(p); }).join("") : '<p class="sub">Nenhuma parcela.</p>') + '<button style="width:100%;margin-top:8px" data-pnew="' + c.id + '">+ Parcela</button></section>';
  h += '<section class="card"><h2>Mensagens prontas</h2><div style="display:grid;gap:8px"><button data-cmsg="renov" data-id="' + c.id + '">Copiar proposta de renovação</button>' + (ment ? '<button data-cmsg="depo" data-id="' + c.id + '">Copiar pedido de depoimento' + (c.depoimento_pedido ? " (pedido " + fmtD(c.depoimento_pedido) + ")" : "") + '</button><button data-cmsg="boas" data-id="' + c.id + '">Copiar boas-vindas</button>' : "") + "</div></section>";
  if (c.notas) h += '<section class="card"><h2>Anotações</h2><p class="msg">' + esc(c.notas) + "</p></section>";
  det = id; var sh = sheet(h, id); if (top) sh.firstChild.scrollTop = top;
}
function openCliente(c, modo, prosp) {
  modo = modo || (c ? "editar" : "novo"); var novo = modo === "novo", ren = modo === "renovar";
  var base = c || { nome: prosp ? prosp.nome : "", handle: prosp ? prosp.handle : "" };
  var ini = ren ? (c.fim && c.fim > tI() ? c.fim : tI()) : tI(), ed1 = D.clientes.filter(function (x) { return x.edicao && (x.status || "ativo") === "ativo" && x.servico === "mentoria" && (!c || x.id !== c.id); }).length;
  var h = '<h2>' + (novo ? "Novo cliente" : ren ? "Renovar · " + esc(first(c.nome)) : "Editar · " + esc(first(c.nome))) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-c">';
  if (!ren) h += '<div class="f"><label for="c-nome">Nome</label><input id="c-nome" name="nome" required value="' + esc(base.nome || "") + '"></div><div class="f2"><div class="f"><label for="c-h">Instagram</label><input id="c-h" name="handle" placeholder="@perfil" value="' + esc(base.handle || "") + '"></div><div class="f"><label for="c-w">WhatsApp</label><input id="c-w" name="whatsapp" inputmode="tel" placeholder="21 99999-9999" value="' + esc(base.whatsapp || "") + '"></div></div>';
  if (novo || ren) {
    h += '<div class="f"><label for="c-plano">Plano</label><select id="c-plano" name="plano">' + PLANO_OPC.map(function (o) { return '<option value="' + o[0] + '"' + ((c && c.plano === o[0]) || (!c && o[0] === "trimestral") ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" +
      '<div class="f" data-only="trimestral"><label for="c-pg">Pagamento</label><select id="c-pg" name="pagamento"><option value="parcelado">Mês a mês (R$ 450 + 600 + 600)</option><option value="avista">À vista no Pix (R$ 1.535)</option></select></div>' +
      '<label data-only="mensal trimestral" style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="edicao" style="width:22px;min-height:22px"' + (c && c.edicao ? " checked" : "") + "> <span>Com edição de Reels (<span data-ed>R$ 540/mês</span>)</span></label>" + (ed1 ? '<p class="sub" data-only="mensal trimestral">Atenção: a edição tem só 1 vaga e já tem mentorado usando.</p>' : "") +
      '<div class="f2" data-only="gestao"><div class="f"><label for="c-v">Valor por mês (R$)</label><input id="c-v" name="valor" type="number" min="0" inputmode="numeric" value="' + esc(c && c.servico === "gestao" ? c.valor_mensal : "") + '"></div><div class="f"><label for="c-m">Meses</label><input id="c-m" name="meses" type="number" min="1" inputmode="numeric" value="3"></div></div>' +
      '<div class="f" data-only="gestao"><label for="c-pn">Nome do plano</label><input id="c-pn" name="plano_nome" value="' + esc(c && c.servico === "gestao" ? c.plano_nome : "Gestão de Instagram") + '"></div>' +
      '<div class="f2"><div class="f"><label for="c-ini">Início</label><input id="c-ini" name="inicio" type="date" required value="' + ini + '"></div><div class="f"><label for="c-venc">1º vencimento</label><input id="c-venc" name="venc" type="date" value="' + ini + '"></div></div>' +
      '<p class="msg" id="c-prev"></p>';
  } else {
    h += '<div class="f2"><div class="f"><label for="c-pn">Plano</label><input id="c-pn" name="plano_nome" value="' + esc(c.plano_nome || "") + '"></div><div class="f"><label for="c-vm">Valor por mês (R$)</label><input id="c-vm" name="valor_mensal" type="number" min="0" inputmode="numeric" value="' + esc(c.valor_mensal || 0) + '"></div></div>' +
      '<div class="f2"><div class="f"><label for="c-ini">Início</label><input id="c-ini" name="inicio" type="date" value="' + esc(c.inicio || "") + '"></div><div class="f"><label for="c-fim">Fim</label><input id="c-fim" name="fim" type="date" value="' + esc(c.fim || "") + '"></div></div>' +
      '<div class="f2"><div class="f"><label for="c-ss">Sessões no ciclo</label><input id="c-ss" name="sessoes_contratadas" type="number" min="0" inputmode="numeric" value="' + esc(c.sessoes_contratadas || 0) + '"></div><div class="f"><label for="c-st">Situação</label><select id="c-st" name="status">' + [["ativo", "Ativo"], ["pausado", "Pausado"], ["encerrado", "Encerrado"]].map(function (o) { return '<option value="' + o[0] + '"' + ((c.status || "ativo") === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div></div>" +
      '<div class="f2"><div class="f"><label for="c-dp">Depoimento pedido em</label><input id="c-dp" name="depoimento_pedido" type="date" value="' + esc(c.depoimento_pedido || "") + '"></div><label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem;align-self:end;min-height:44px"><input type="checkbox" name="edicao" style="width:22px;min-height:22px"' + (c.edicao ? " checked" : "") + "> Com edição</label></div>";
  }
  if (!ren) h += '<div class="f"><label for="c-n">Anotações</label><textarea id="c-n" name="notas">' + esc(base.notas || "") + "</textarea></div>";
  h += '<button class="p" type="submit">' + (novo ? "Cadastrar e gerar parcelas" : ren ? "Renovar e gerar parcelas" : "Salvar") + "</button></form>";
  var sh = sheet(h), f = $("f-c");
  function val() { var o = {}; ["plano", "pagamento", "valor", "meses", "plano_nome", "inicio", "venc"].forEach(function (k) { if (f.elements[k]) o[k] = f.elements[k].value; }); o.edicao = f.elements.edicao && f.elements.edicao.checked; return o; }
  function prev() {
    if (!f.elements.plano) return; var k = f.elements.plano.value, r = calcPlano(val());
    [].forEach.call(f.querySelectorAll("[data-only]"), function (el) { el.hidden = el.dataset.only.split(" ").indexOf(k) < 0; });
    var e = f.querySelector("[data-ed]"); if (e) e.textContent = k === "mensal" ? "R$ 600/mês" : "R$ 540/mês";
    $("c-prev").textContent = "Vai gerar " + plural(r.parcelas.length, "parcela", "parcelas") + ": " + r.parcelas.map(function (p) { return brl(p[0]) + " em " + fmtD(p[1]); }).join(", ") + (r.sessoes ? "\n" + r.sessoes + " sessões" : "") + " · ciclo até " + fmtDY(r.fim) + "\nConta na meta: " + brl(r.valor_mensal) + "/mês";
  }
  f.addEventListener("input", prev); f.addEventListener("change", prev); prev();
  f.addEventListener("submit", function (e) {
    e.preventDefault(); var btn = f.querySelector("button[type=submit]"); btn.disabled = true;
    function fail(m) { btn.disabled = false; toast("Não salvou: " + m); }
    function txt(k) { var el = f.elements[k]; if (!el) return undefined; var v = el.value.trim(); return v === "" ? null : v; }
    if (!novo && !ren) {
      var data = { nome: txt("nome"), handle: txt("handle"), whatsapp: txt("whatsapp"), plano_nome: txt("plano_nome"), valor_mensal: Number(txt("valor_mensal")) || 0, inicio: txt("inicio"), fim: txt("fim"), sessoes_contratadas: Number(txt("sessoes_contratadas")) || 0, status: txt("status"), depoimento_pedido: txt("depoimento_pedido"), edicao: f.elements.edicao.checked, notas: txt("notas") };
      sb.from("clientes").update(data).eq("id", c.id).select().single().then(function (r) { if (r.error) return fail(r.error.message); Object.assign(find("clientes", c.id), r.data); saveCache(); render(); openDetalhe(c.id); toast("Salvo"); });
      return;
    }
    var r = calcPlano(val()), row = { plano: r.plano, plano_nome: r.plano_nome, servico: r.servico, inicio: r.inicio, fim: r.fim, valor_mensal: r.valor_mensal, edicao: r.edicao, sessoes_contratadas: r.sessoes, status: "ativo" };
    if (novo) { row.nome = txt("nome"); row.handle = txt("handle"); row.whatsapp = txt("whatsapp"); row.notas = txt("notas"); }
    else row.renovacao_em = tI();
    var q = novo ? sb.from("clientes").insert(row).select().single() : sb.from("clientes").update(row).eq("id", c.id).select().single();
    q.then(function (x) {
      if (x.error) return fail(x.error.message);
      var cli = x.data, pags = r.parcelas.map(function (p) { return { cliente_id: cli.id, valor: p[0], vencimento: p[1], descricao: p[2], status: "pendente" }; });
      return (pags.length ? sb.from("pagamentos").insert(pags) : Promise.resolve({})).then(function (y) {
        if (y.error) toast("Cliente salvo, mas as parcelas não: " + y.error.message);
        return prosp ? sb.from("prospects").update({ cliente_id: cli.id, etapa: "fechou" }).eq("id", prosp.id) : null;
      }).then(function () { return load(); }).then(function () { openDetalhe(cli.id); toast(novo ? "Cliente cadastrado com " + plural(pags.length, "parcela", "parcelas") : "Renovado até " + fmtDY(r.fim)); });
    });
  });
}
function openSessao(cliId, s) {
  var c = find("clientes", cliId || (s && s.cliente_id)); if (!c) return;
  var d0 = s ? new Date(s.inicio) : null, dia = d0 ? iso(d0) : tI(), hr = d0 ? pad(d0.getHours()) + ":" + pad(d0.getMinutes()) : "15:00";
  var h = '<h2>' + (s ? "Sessão · " : "Agendar · ") + esc(first(c.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-s"><div class="f2"><div class="f"><label for="s-d">Dia</label><input id="s-d" name="dia" type="date" required value="' + dia + '"></div><div class="f"><label for="s-h">Horário</label><input id="s-h" name="hora" type="time" required value="' + hr + '" list="s-hs"><datalist id="s-hs"><option value="15:00"><option value="16:30"></datalist></div></div>' +
    (s ? '<div class="f"><label for="s-st">Situação</label><select id="s-st" name="status">' + [["agendada", "Agendada"], ["feita", "Feita"], ["falta", "Faltou (conta como feita)"], ["cancelada", "Cancelada com 24 h (não conta)"]].map(function (o) { return '<option value="' + o[0] + '"' + (s.status === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" : (c.fim ? '<label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="rep" style="width:22px;min-height:22px"> Repetir toda semana até ' + fmtD(c.fim) + "</label>" : "")) +
    '<div class="f"><label for="s-n">Anotações (pauta, o que combinaram)</label><textarea id="s-n" name="notas">' + esc(s && s.notas || "") + '</textarea></div><button class="p" type="submit">' + (s ? "Salvar" : "Agendar") + "</button>" + (s ? '<button type="button" class="danger" data-sdel="' + s.id + '">Apagar sessão</button>' : "") + "</form>";
  sheet(h);
  $("f-s").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, ts = new Date(f.elements.dia.value + "T" + f.elements.hora.value), notas = f.elements.notas.value.trim() || null;
    if (isNaN(ts)) { toast("Data inválida"); return; }
    var q;
    if (s) { var mud = ts.toISOString() !== new Date(s.inicio).toISOString(), data = { inicio: ts.toISOString(), notas: notas, status: f.elements.status.value }; if (mud) data.avisado = false; q = sb.from("sessoes").update(data).eq("id", s.id); }
    else { var rows = [], t = new Date(ts), fim = c.fim ? parse(c.fim) : null; do { rows.push({ cliente_id: c.id, inicio: t.toISOString(), notas: notas }); t = addDays(t, 7); } while (f.elements.rep && f.elements.rep.checked && fim && t <= addDays(fim, 1) && rows.length < 16); q = sb.from("sessoes").insert(rows); }
    q.then(function (r) { if (r.error) { toast("Não salvou: " + r.error.message); return; } load().then(function () { openDetalhe(c.id); toast(s ? "Sessão atualizada" : "Sessão agendada"); }); });
  });
}
function openParcela(cliId) {
  var at = D.clientes.filter(function (c) { return (c.status || "ativo") === "ativo" || c.id === cliId; });
  if (!at.length) { toast("Cadastre um cliente primeiro"); return; }
  var h = '<h2>Nova parcela <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-pg"><div class="f"><label for="g-c">Cliente</label><select id="g-c" name="cliente_id">' + at.map(function (c) { return '<option value="' + c.id + '"' + (c.id === cliId ? " selected" : "") + ">" + esc(c.nome) + "</option>"; }).join("") + '</select></div><div class="f2"><div class="f"><label for="g-v">Valor (R$)</label><input id="g-v" name="valor" type="number" min="0" step="0.01" inputmode="decimal" required></div><div class="f"><label for="g-d">Vencimento</label><input id="g-d" name="vencimento" type="date" required value="' + tI() + '"></div></div><div class="f"><label for="g-x">Descrição</label><input id="g-x" name="descricao" placeholder="Ex.: Sessão avulsa extra"></div><label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="pago" style="width:22px;min-height:22px"> Já recebi</label><button class="p" type="submit">Adicionar</button></form>';
  sheet(h);
  $("f-pg").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, pago = f.elements.pago.checked, row = { cliente_id: f.elements.cliente_id.value, valor: Number(f.elements.valor.value) || 0, vencimento: f.elements.vencimento.value, descricao: f.elements.descricao.value.trim() || null, status: pago ? "pago" : "pendente", pago_em: pago ? tI() : null };
    sb.from("pagamentos").insert(row).select().single().then(function (r) { if (r.error) { toast("Não salvou: " + r.error.message); return; } D.pagamentos.push(r.data); saveCache(); if (cliId) openDetalhe(cliId); else closeSheet(); render(); toast("Parcela adicionada"); });
  });
}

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
    (isNew ? "" : '<div class="seg"><button class="sm" data-copy="copy1">Copiar 1ª DM</button><button class="sm" data-copy="copylb">Copiar lembrete</button><button class="sm" data-copy="copy2">Copiar 2ª mensagem</button>' + (p.handle ? '<a class="btn sm" href="https://instagram.com/' + encodeURIComponent(String(p.handle).replace(/^@/, "")) + '" target="_blank" rel="noopener">Abrir perfil</a>' : "") + (p.cliente_id && find("clientes", p.cliente_id) ? '<button class="sm" data-cli="' + p.cliente_id + '">Ver cliente</button>' : ["conversando", "proposta", "fechou"].indexOf(p.etapa) >= 0 ? '<button class="sm p" data-virou="' + p.id + '">Virou cliente</button>' : "") + "</div>") +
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
    '<section class="card" id="bio-card"><h2>Bloqueio com digital <small>' + (lockCfg() ? "ligado" : "desligado") + '</small></h2><p class="sub" style="margin-bottom:10px">Pede a digital ou o rosto deste aparelho ao abrir o app e depois de ' + LOCK_MIN + ' minutos fora dele.</p>' + (lockCfg() ? '<button data-act="bio-off" style="width:100%">Desligar neste aparelho</button>' : '<button class="p" data-act="bio-on" style="width:100%">Ativar digital neste aparelho</button>') + "</section>" +
    '<form id="f-cfg"><div class="f2"><div class="f"><label for="c-dms">Meta de DMs por semana</label><input id="c-dms" name="meta_dms" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_dms", 25)) + '"></div><div class="f"><label for="c-conv">Conversas por mês</label><input id="c-conv" name="meta_conversas" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_conversas", 8)) + '"></div></div><div class="f"><label for="c-mes">Meta de receita por mês (R$)</label><input id="c-mes" name="meta_mensal" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_mensal", 4000)) + '"></div>' +
    [["push_resumo", "Resumo da manhã (7h45)"], ["push_sessao", "Aviso 1 hora antes de cada mentoria"], ["push_parcela", "Parcelas: véspera, dia e atraso"], ["push_datas", "Renovação, depoimento e fim de contrato"]].map(function (x) { return '<label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="' + x[0] + '" style="width:22px;min-height:22px"' + (c[x[0]] !== false ? " checked" : "") + "> " + x[1] + "</label>"; }).join("") +
    '<button class="p" type="submit">Salvar ajustes</button></form><a class="btn" href="' + SITE + '" target="_blank" rel="noopener">Abrir o site da mentoria</a><button data-act="logout">Sair da conta</button><p class="sub">App gbocriativo · Fase 2. O painel no Claude continua funcionando em paralelo.</p></div>';
  document.body.appendChild(sh);
  sh.addEventListener("click", function (e) { if (e.target === sh) sh.remove(); });
  $("f-cfg").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = { meta_dms: Number(f.elements.meta_dms.value) || 0, meta_conversas: Number(f.elements.meta_conversas.value) || 0, meta_mensal: Number(f.elements.meta_mensal.value) || 0, push_resumo: f.elements.push_resumo.checked, push_parcela: f.elements.push_parcela.checked, push_datas: f.elements.push_datas.checked, push_sessao: f.elements.push_sessao.checked };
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


/* ---------- bloqueio com digital (WebAuthn, autenticador do aparelho) ----------
   Trava de tela local: pede a digital/rosto do próprio aparelho ao abrir e depois de 5 min fora. */
var LOCK_MIN = 5, freshLogin = /[?&]code=/.test(location.search);
function lockKey() { return "gbo-lock-" + (user ? user.id : ""); }
function lockCfg() { try { return JSON.parse(localStorage.getItem(lockKey())) || null; } catch (e) { return null; } }
function b64u(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function unb64u(s) { return b64(s); }
function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
function bioDisponivel() { return window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ? PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; }) : Promise.resolve(false); }
function marcaAtivo() { try { localStorage.setItem("gbo-last", String(Date.now())); } catch (e) {} }
function precisaTravar() { var c = lockCfg(); if (!c || !c.id) return false; var last = Number(localStorage.getItem("gbo-last") || 0); return !last || Date.now() - last > LOCK_MIN * 60000; }
function bioAtivar() {
  bioDisponivel().then(function (ok) {
    if (!ok) { toast("Este aparelho não tem digital ou rosto disponível para o navegador"); return; }
    return navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: "gbocriativo" }, user: { id: new TextEncoder().encode(user.id), name: user.email || "gbocriativo", displayName: "gbocriativo" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, timeout: 60000, attestation: "none" } })
      .then(function (cred) { localStorage.setItem(lockKey(), JSON.stringify({ id: b64u(cred.rawId) })); marcaAtivo(); closeSheet(); toast("Pronto! O app vai pedir a digital ao abrir"); });
  }).catch(function (e) { console.warn(e); var n = e && e.name; toast(n === "NotAllowedError" ? "A digital foi cancelada ou o tempo acabou. Tente de novo." : n === "InvalidStateError" ? "Este aparelho já tem a digital cadastrada. Tente de novo." : n === "NotSupportedError" ? "Este navegador não aceita digital para sites. Use o Chrome." : "Não consegui ativar (" + (n || "erro") + ")"); });
}
function bioDesativar() { localStorage.removeItem(lockKey()); closeSheet(); toast("Bloqueio com digital desligado"); }
function travar() {
  if ($("lock")) return;
  document.body.classList.add("locked");
  var d = document.createElement("div"); d.id = "lock"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "App bloqueado");
  d.innerHTML = '<img src="icons/icon-192.png" alt=""><h1>gbo<span>criativo</span></h1><p class="sub">App bloqueado. Use a digital ou o rosto para entrar.</p><button class="p" data-act="unlock"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 11v3M8.5 8.6A5 5 0 0 1 17 12v1.5M7 12a5 5 0 0 1 .2-1.4M7 16c.6-1.2 1-2.6 1-4M12 18c.8-1.6 1.2-3.4 1.2-5.2M16.6 17.4c.3-.9.4-1.9.4-2.9M5 8.3A8 8 0 0 1 19.8 10M4.2 13.5a8 8 0 0 0 .3 2"/></svg>Desbloquear</button><button class="ghost" data-act="lock-out">Entrar de novo com Google</button>';
  document.body.appendChild(d);
  setTimeout(destravar, 1900);
}
function destravar() {
  var c = lockCfg(); if (!c) { soltar(); return; }
  if (destravar.busy) return; destravar.busy = true;
  navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: "public-key", id: unb64u(c.id) }], userVerification: "required", timeout: 60000 } })
    .then(function () { soltar(); }, function (e) { console.warn(e); })
    .then(function () { destravar.busy = false; });
}
function soltar() { var l = $("lock"); if (l) l.remove(); document.body.classList.remove("locked"); marcaAtivo(); }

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
  var el = e.target.closest("button,[data-open],[data-cli]"); if (!el) return;
  var ds = el.dataset;
  if (ds.cli && !(el.tagName !== "BUTTON" && e.target.closest("button"))) { openDetalhe(ds.cli); return; }
  if (ds.cnew) { openCliente(null, "novo"); return; }
  if (ds.virou) { var pp = find("prospects", ds.virou); openCliente(null, "novo", pp); return; }
  if (ds.cedit) { openCliente(find("clientes", ds.cedit), "editar"); return; }
  if (ds.crenovar) { openCliente(find("clientes", ds.crenovar), "renovar"); return; }
  if (ds.cmsg) { var cc = find("clientes", ds.id); if (!cc) return; copy(cmsgs(cc)[ds.cmsg], "Mensagem copiada"); if (ds.cmsg === "depo" && !cc.depoimento_pedido) upd("clientes", cc.id, { depoimento_pedido: tI() }); return; }
  if (ds.ss) { var se = find("sessoes", ds.id); upd("sessoes", ds.id, { status: ds.ss }, ds.ss === "feita" ? "Sessão registrada" : "Falta registrada (conta como feita)"); return; }
  if (ds.sedit) { var s2 = find("sessoes", ds.sedit); if (s2) openSessao(null, s2); return; }
  if (ds.snew) { openSessao(ds.snew); return; }
  if (ds.scopy) { var s3 = find("sessoes", ds.scopy); if (s3) copy(lembreteSessao(s3), "Lembrete copiado"); return; }
  if (ds.sdel) { if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para apagar"; return; } var sid = ds.sdel, cid = (find("sessoes", sid) || {}).cliente_id; sb.from("sessoes").delete().eq("id", sid).then(function (r) { if (r.error) { toast("Não apagou"); return; } D.sessoes = D.sessoes.filter(function (x) { return x.id !== sid; }); saveCache(); render(); if (cid) openDetalhe(cid); toast("Sessão apagada"); }); return; }
  if ("pnew" in ds) { openParcela(ds.pnew || null); return; }
  if (ds.cobrar) { var pg = find("pagamentos", ds.cobrar); if (pg) { copy(cobranca(pg), "Cobrança copiada"); upd("pagamentos", pg.id, { cobrado_em: tI() }); } return; }
  if (el.dataset.pp) { e.stopPropagation(); acao(el.dataset.id, el.dataset.pp); return; }
  if (el.dataset.open && !e.target.closest("button")) { openProspect(find("prospects", el.dataset.open)); return; }
  if (el.dataset.ck) { ckToggle(el.dataset.ck); return; }
  if (el.dataset.pay) { upd("pagamentos", el.dataset.pay, { status: "pago", pago_em: tI() }, "Pagamento registrado"); return; }
  if (el.dataset.etapa) { ui.etapa = el.dataset.etapa; render(); return; }
  if (el.dataset.funil) { ui.funil = el.dataset.funil; render(); return; }
  if (el.dataset.new) { openProspect(null, el.dataset.new); return; }
  if (el.dataset.del) { if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para excluir"; return; } var id = el.dataset.del; sb.from("prospects").delete().eq("id", id).then(function (r) { if (r.error) { toast("Não excluiu"); return; } D.prospects = D.prospects.filter(function (x) { return x.id !== id; }); saveCache(); var s = $("sheet"); if (s) s.remove(); render(); toast("Excluído"); }); return; }
  switch (el.dataset.act) {
    case "close": closeSheet(); break;
    case "refresh": toast("Atualizando…"); load(); break;
    case "settings": openSettings(); break;
    case "push-on": pushOn(); break;
    case "push-preview": callFn("preview").then(function (r) { toast(r && r.enviados ? "Resumo enviado para " + plural(r.enviados, "aparelho", "aparelhos") : "Ative as notificações primeiro"); }, function () { toast("Não consegui enviar"); }); break;
    case "unlock": destravar(); break;
    case "lock-out": sb.auth.signOut().then(function () { try { localStorage.removeItem(cacheKey()); } catch (x) {} soltar(); location.reload(); }); break;
    case "bio-on": bioAtivar(); break;
    case "bio-off": bioDesativar(); break;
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
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });
window.addEventListener("hashchange", function () { closeSheet(); render(); window.scrollTo(0, 0); });
window.addEventListener("online", function () { online = true; load(); });
window.addEventListener("offline", function () { online = false; render(); });
document.addEventListener("visibilitychange", function () {
  if (document.hidden) { if (!$("lock")) marcaAtivo(); return; }
  if (user && precisaTravar()) travar(); else if (user && !$("lock")) marcaAtivo();
  if (user && online) load();
});

/* ---------- início ---------- */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () {});
sb.auth.onAuthStateChange(function (ev, session) {
  var was = user && user.id; user = session ? session.user : null;
  if (user && user.id !== was) { if (freshLogin) marcaAtivo(); else if (precisaTravar()) travar(); loaded = loadCache(); render(); load(); }
  else if (!user) render();
});
sb.auth.getSession().then(function (r) { if (!r.data.session) render(); });
})();
