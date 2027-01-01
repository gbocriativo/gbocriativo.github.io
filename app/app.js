/* App gbocriativo · Fase 2 (Hoje, Prospecção, Clientes e mentorias, Financeiro, notificações).
   Dados no Supabase, protegidos por RLS: cada conta só vê o que é dela. */
(function () {
"use strict";
var SB_URL = "https://rcpxruzawehdwrvzbpwi.supabase.co";
var SB_KEY = "sb_publishable_1r0xupKdxjkZPXDCaGCKEA_YvdSExjB";
var FN = SB_URL + "/functions/v1/push", FN_ASANA = SB_URL + "/functions/v1/asana", FN_VIS = SB_URL + "/functions/v1/visitas";
var SITE = "https://gbocriativo.github.io/";
var sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } });

/* ---------- estado ---------- */
var D = { config: null, clientes: [], pagamentos: [], prospects: [], checklist: [], sessoes: [], videos: [], kpis: [], kpis_mes: [], reservas: [], documentos: [], evolucao: [], estudos: null, leads: [], radares: [], escalas: [], gastos: [], contas_fixas: [], financiamentos: [], compras: [], roteiros: [] };
var user = null, online = navigator.onLine, loaded = false, det = null;
var VERSAO = "87";
var ui = { etapa: "todas", funil: "30", busca: "", res: "", dia: null, lkNome: "" };
var AS = { ok: null, tarefas: [], proj: {}, erro: "" };
var PLANOS = { mensal: 660, trimestral: 550 };
var PLANO_OPC = [["mensal", "Pacote Mensal · R$ 660 (4 sessões)"], ["trimestral", "Intensiva Trimestral · R$ 450 + 600 + 600 (12 sessões)"], ["avulsa", "Sessão Avulsa · R$ 200"], ["kit", "Kit de Largada · R$ 300 (PDFs, sem sessões)"], ["radar", "Radar de Pauta · R$ 100 ou R$ 160/mês (3 meses)"], ["continuidade", "Continuidade · R$ 400/mês (2 sessões, só quem já foi cliente)"], ["midiakit", "Mídia kit avulso · R$ 150 (incluso na Trimestral)"], ["cobertura", "Cobertura de evento avulsa · R$ 350 (inclusa na mentoria)"], ["gestao", "Gestão de Instagram (valor livre)"]];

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
function conversasMes() { var m = tI().slice(0, 7); return D.prospects.filter(function (p) { return (p.respondeu_em || "").slice(0, 7) === m; }).length; }
function funil(per) {
  var lim = per === "30" ? iso(addDays(today(), -30)) : "";
  var base = D.prospects.filter(function (p) { var d = dmDate(p); return d && d >= lim; });
  var n = base.length, r = base.filter(respondeu).length, pr = base.filter(propostaFeita).length, f = base.filter(function (p) { return p.etapa === "fechou"; }).length;
  function pc(x) { return n ? Math.round(x / n * 100) : 0; }
  var vc = base.filter(function (p) { return p.cliente_id && find("clientes", p.cliente_id); }).length;
  return { n: n, r: r, taxa: pc(r), rows: [["DMs enviadas", n, 100], ["Responderam", r, pc(r)], ["Proposta", pr, pc(pr)], ["Fecharam (combinado)", f, pc(f)], ["Viraram cliente", vc, pc(vc)]] };
}

/* ---------- mensagens prontas ---------- */
function saudacao() { var h = new Date().getHours(); return h < 12 ? "bom dia" : h < 18 ? "boa tarde" : "boa noite"; }
function msgs(p) {
  var n = first(p && p.nome), g = p && p.gancho ? p.gancho + "\n\n" : "", oi = "Oi" + (n ? " " + n : "") + ", " + saudacao() + "!\n\n";
  var ref = LK().referencias || "Hoje acompanho o Jorge Natan (GE), Ari Aguiar (ESPN) e Claudio Portella (SporTV).";
  var copy1e = g + oi + "Vi o seu perfil e a sua história no esporte, muito bom! Quem viveu isso por dentro tem muito a dizer, e esse conteúdo tem potencial pra abrir portas: comentar jogos, palestras e parcerias com marcas.\n\nSou o Gabriel, trabalho com marketing digital no esporte. " + ref + "\n\nPosso te mostrar como seria o meu trabalho para o seu perfil?";
  var modP = (p && p.modalidade) || "", ehEx = /\bex[- ]?(atleta|jogador)/i.test(modP), ehAt = /\batleta/i.test(modP);
  var copy1t = g + oi + "Vi seus treinos e as suas provas, muito bom! Esse tipo de conteúdo tem potencial pra chegar em muito mais gente e chamar a atenção de marcas e patrocinadores.\n\nSou o Gabriel, trabalho com marketing digital no esporte. " + ref + "\n\nPosso te mostrar como seria o meu trabalho para o seu perfil?";
  return {
    copy1e: copy1e,
    copy1t: copy1t,
    copy1: ehEx ? copy1e : ehAt ? copy1t : (p && p.gancho ? p.gancho + "\n\n" : "") + "Oi" + (n ? " " + n : "") + ", " + saudacao() + "!\n\nVi o conteúdo do seu cotidiano profissional e achei muito bom! Esse tipo de conteúdo tem potencial pra chegar em muito mais gente do que quem já te segue.\n\nSou o Gabriel, trabalho com marketing digital para jornalistas. " + (LK().referencias || "Hoje acompanho o Jorge Natan (GE) e o Ari Aguiar (ESPN), e já trabalhei com a Jéssica Cescon (SporTV) e Yara Fantoni (jornalista esportiva).") + "\n\nPosso te mostrar como seria o meu trabalho para o seu perfil?",
    copypf: (LK().portfolio ? LK().portfolio + "\n\n" : "") + "Vou deixar meu breve portfólio de trabalho caso queira olhar",
    copy2: "Fechado! Na mentoria, a gente monta junto o planejamento, o cronograma e os formatos (reels, carrosséis e stories) pensados pro seu nicho, e analisa os insights pra ver o que funciona.\n\nVocê publica, e eu acompanho com sessões de 1 h, um resumo das tarefas depois de cada uma e suporte pelo WhatsApp.\n\nTenho um diagnóstico grátis de 2 minutos que mostra o que mais segura o crescimento do seu perfil: " + SITE + "#diagnostico\n\nNa mesma página você vê como a mentoria funciona e os valores, sem compromisso. Depois a gente conversa sobre o resultado, pode ser?",
    copylb: "Oi" + (n ? " " + n : "") + "! Tudo bem?\n\nPassando pra saber se você viu minha mensagem sobre o seu perfil.\n\nSe não for o momento, sem problema, fico à disposição.\n\nQualquer coisa, só me chamar!"
  };
}
function copy(txt, ok) {
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast(ok || "Copiado"); }, fallback); else fallback();
  function fallback() { var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast(ok || "Copiado"); } catch (e) { toast("Não deu para copiar"); } ta.remove(); }
}


/* ---------- salvar sem internet: fila de alterações (localStorage) ----------
   Cada alteração vira uma operação {t, col, id|key, data}. Sem internet (ou com fila já pendente, para manter a ordem),
   ela entra na fila e é enviada quando a conexão voltar. Inserções usam id gerado no aparelho. */
function filaKey() { return "gbo-fila-" + (user ? user.id : ""); }
function filaGet() { try { return JSON.parse(localStorage.getItem(filaKey())) || []; } catch (e) { return []; } }
function filaSet(f) { try { localStorage.setItem(filaKey(), JSON.stringify(f)); } catch (e) {} }
function novoId() { return crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (c) { return (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16); }); }
function erroDeRede(err) { var m = String((err && (err.message || err.details)) || err || ""); return !navigator.onLine || /fetch|network|load failed|timeout|ERR_/i.test(m); }
function montaQ(op) {
  var q = sb.from(op.col), k = op.key || "id", v = op.key === "owner" ? user.id : op.id;
  if (op.t === "update") return q.update(op.data).eq(k, v);
  if (op.t === "insert") return q.insert(op.data);
  if (op.t === "upsert") return q.upsert(op.data, op.onConflict ? { onConflict: op.onConflict } : undefined);
  return q.delete().eq(k, v);
}
function grava(op) {
  if (!navigator.onLine || filaGet().length) { var f = filaGet(); f.push(op); filaSet(f); if (navigator.onLine) setTimeout(envia, 50); render(); return Promise.resolve({ ok: true, fila: true }); }
  return montaQ(op).then(function (r) {
    if (r.error && erroDeRede(r.error)) { var f2 = filaGet(); f2.push(op); filaSet(f2); render(); return { ok: true, fila: true }; }
    return r.error ? { ok: false, error: r.error } : { ok: true };
  }, function () { var f3 = filaGet(); f3.push(op); filaSet(f3); render(); return { ok: true, fila: true }; });
}
var enviando = false;
function envia() {
  if (enviando || !navigator.onLine || !user || !filaGet().length) return Promise.resolve(false);
  enviando = true; var falhas = 0, total = filaGet().length;
  function prox() {
    var f = filaGet(); if (!f.length) return Promise.resolve();
    return montaQ(f[0]).then(function (r) { if (r.error && erroDeRede(r.error)) throw new Error("rede"); if (r.error) { falhas++; console.warn("fila", f[0], r.error); } filaSet(filaGet().slice(1)); return prox(); });
  }
  return prox().then(function () { enviando = false; toast(falhas ? "Algumas alterações feitas sem internet não puderam ser salvas (" + falhas + ")" : plural(total, "alteração feita sem internet foi salva ✓", "alterações feitas sem internet foram salvas ✓")); return true; }, function () { enviando = false; return false; });
}
function precisaRede() { if (navigator.onLine) return false; toast("Isso precisa de internet. As ações rápidas funcionam sem sinal."); return true; }

/* ---------- compartilhar um perfil do Instagram direto para o app (Web Share Target) ---------- */
var RESERVADOS = ["p", "reel", "reels", "stories", "tv", "explore", "accounts", "direct", "share", "s"];
function leCompartilhado() {
  var q = new URLSearchParams(location.search); if (!q.has("url") && !q.has("text") && !q.has("title")) return null;
  var tudo = [q.get("title"), q.get("text"), q.get("url")].filter(Boolean).join(" "), m = tudo.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i), handle = "";
  if (m && RESERVADOS.indexOf(m[1].toLowerCase()) < 0) handle = m[1];
  if (!handle) { var a = tudo.match(/@([A-Za-z0-9._]{2,30})/); if (a) handle = a[1]; }
  var nome = "", n1 = tudo.match(/(?:perfil de|profile of|de|out)\s+(.+?)\s*\(@[\w.]+\)/i), n2 = tudo.match(/^\s*([^@\n(]{2,60}?)\s*\(@[\w.]+\)/);
  if (n1) nome = n1[1]; else if (n2) nome = n2[1];
  try { history.replaceState(null, "", location.pathname + "#prosp"); } catch (e) {}
  return { handle: handle ? "@" + handle.replace(/\.$/, "") : "", nome: nome.trim(), bruto: tudo.slice(0, 300), post: !handle && /instagram\.com/i.test(tudo) };
}
var compartilhado = leCompartilhado();
function abreCompartilhado(cp) {
  if (!cp.handle) { toast(cp.post ? "Esse link é de um post. Compartilhe o perfil (⋯ › Compartilhar perfil)." : "Não achei um perfil do Instagram no que foi compartilhado"); return; }
  location.hash = "#prosp";
  setTimeout(function () { openProspect({ nome: cp.nome || cp.handle.replace(/^@/, ""), handle: cp.handle, etapa: "indicado", origem: "Instagram" }); toast("Perfil recebido: confira o nome e salve"); }, 60);
}

/* ---------- dados ---------- */
function cacheKey() { return "gbo-cache-" + (user ? user.id : ""); }
function saveCache() { try { localStorage.setItem(cacheKey(), JSON.stringify(D)); } catch (e) {} }
function loadCache() { try { var c = JSON.parse(localStorage.getItem(cacheKey())); if (c) { D = c; ["sessoes", "videos", "kpis", "kpis_mes", "reservas", "documentos", "evolucao", "leads", "radares", "escalas", "gastos", "contas_fixas", "financiamentos", "compras", "roteiros"].forEach(function (k) { D[k] = D[k] || []; }); } return !!c; } catch (e) { return false; } }
function load() {
  return rtFlush().then(envia).then(function () { return Promise.all([
    sb.from("config").select("*").maybeSingle(),
    sb.from("clientes").select("*").order("nome"),
    sb.from("pagamentos").select("*").order("vencimento"),
    sb.from("prospects").select("*").order("criado_em", { ascending: false }),
    sb.from("checklist").select("*").gte("dia", iso(addDays(today(), -62))),
    sb.from("sessoes").select("*").order("inicio"),
    sb.from("videos").select("*").gte("recebido", iso(addDays(today(), -60))).order("recebido"),
    sb.from("kpis").select("*").order("semana"),
    sb.from("evolucao").select("*").order("criado_em"),
    sb.from("estudos").select("*").maybeSingle(),
    sb.from("leads").select("*").gte("criado_em", iso(addDays(today(), -90))).order("criado_em", { ascending: false }),
    sb.from("radares").select("id,cliente_id,tipo,data,nome,resumo,arquivo,enviado_em,criado_em").gte("data", iso(addDays(today(), -3))).order("data", { ascending: false }),
    sb.from("escalas").select("*").gte("data", iso(addDays(today(), -7))).order("data"),
    sb.from("gastos").select("*").gte("data", (today().getFullYear() - 1) + "-01-01").order("data", { ascending: false }),
    sb.from("contas_fixas").select("*").order("dia"),
    sb.from("financiamentos").select("*").order("criado_em"),
    sb.from("compras").select("*").order("criado_em"),
    sb.from("kpis_mes").select("*").order("mes"),
    sb.from("reservas").select("*").order("criado_em"),
    sb.from("documentos").select("*").order("criado_em"),
    sb.from("roteiros").select("*").order("criado_em")
  ]); }).then(function (r) {
    ["gastos", "contas_fixas", "financiamentos", "compras", "kpis_mes", "reservas", "documentos", "roteiros"].forEach(function (k, i) { var x = r[13 + i]; D[k] = x && !x.error ? x.data || [] : D[k] || []; });
    Object.keys(RTP).forEach(function (id) { var x = find("roteiros", id); if (x) Object.assign(x, RTP[id].d); });
    D.escalas = r[12] && !r[12].error ? r[12].data || [] : D.escalas || [];
    D.radares = r[11] && !r[11].error ? r[11].data || [] : D.radares || []; r = r.slice(0, 11);
    var err = r.filter(function (x) { return x.error; })[0]; if (err) throw err.error;
    D.config = r[0].data; D.clientes = r[1].data || []; D.pagamentos = r[2].data || []; D.prospects = r[3].data || []; D.checklist = r[4].data || []; D.sessoes = r[5].data || []; D.videos = r[6].data || []; D.kpis = r[7].data || []; D.evolucao = r[8].data || []; D.estudos = r[9].data || null; D.leads = r[10].data || [];
    loaded = true; saveCache(); AS.proj = {}; render(); if (det) openDetalhe(det, true); asanaHoje();
    if (compartilhado) { var cp = compartilhado; compartilhado = null; abreCompartilhado(cp); }
    if (!D.config) return sb.from("config").insert({}).select().single().then(function (x) { if (!x.error) { D.config = x.data; saveCache(); render(); } });
  }).catch(function (e) { if (!loaded && loadCache()) { loaded = true; render(); } toast(online ? "Não consegui atualizar os dados" : "Sem internet: mostrando a última versão"); console.warn(e); });
}
function upd(col, id, data, msg) {
  var rec = find(col, id); if (rec) Object.assign(rec, data); render(); if (det) openDetalhe(det, true);
  saveCache();
  return grava({ t: "update", col: col, id: id, data: data }).then(function (r) { if (!r.ok) { toast("Não salvou. Tente de novo."); load(); } else { if (msg) toast(msg + (r.fila ? " (salvo no aparelho)" : "")); saveCache(); } });
}

/* ---------- telas ---------- */
var V = {};
/* Hoje (31/12/2026): próximo compromisso, dinheiro do mês e uma lista só, por prazo, com uma ação por linha */
function hjLinha(o) {
  var d = o.d, q = o.q || (d == null ? "" : d < 0 ? "há " + (-d) + " d" : d === 0 ? "hoje" : d === 1 ? "amanhã" : "em " + d + " d");
  return '<div class="hl"><span class="hl-q' + (o.ruim || d < 0 ? " r" : o.av ? " w" : "") + '">' + esc(q) + '</span><div class="m" ' + (o.abre || "") + "><b>" + o.t + "</b>" + (o.s ? "<p>" + o.s + "</p>" : "") + "</div>" + (o.ok ? '<button class="sm ghost ico" ' + o.ok[0] + ' aria-label="' + o.ok[1] + '" title="' + o.ok[1] + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>' : "") + (o.x || "") + (o.b ? '<button class="sm" ' + o.b[0] + ">" + o.b[1] + "</button>" : "") + "</div>";
}
function hjLista(heroi) {
  var dI = tI(), agora = new Date().toISOString(), L = [];
  pendentesSessao().concat(D.sessoes.filter(function (s) { return s.status === "agendada" && s.inicio >= agora && dLocal(s.inicio) === dI; })).forEach(function (s) {
    if (s === heroi) return; var ps = s.inicio < agora;
    L.push({ o: ps ? -50 : -40, d: diff(dI, dLocal(s.inicio)), q: dLocal(s.inicio) === dI ? hm(s.inicio) : "", t: "Sessão com " + esc(first(cname(s.cliente_id))), s: ps ? "Como foi?" : "", abre: 'data-sedit="' + s.id + '"', b: ps ? ['data-ss="feita" data-id="' + s.id + '"', "Feita"] : ['data-scopy="' + s.id + '"', "Lembrete"] });
  });
  D.roteiros.forEach(function (r) { var dr = rtParado(r); if (dr >= 2) L.push({ o: .55, d: 0, av: 1, t: "Roteiro de " + esc(first(cname(r.cliente_id))), s: esc(r.titulo) + " · sem resposta há " + dr + " dias", abre: 'data-rt="abre" data-id="' + r.id + '"', b: ['data-rt="abre" data-id="' + r.id + '"', "Cobrar"] }); });
  D.videos.forEach(function (v) {
    var e = etapaV(v), n = esc(first(cname(v.cliente_id))), tt = "Vídeo de " + n, ab = 'data-vdet="' + v.id + '"', st = esc(v.titulo || "Sem título");
    if (e === "cliente") { var dd = diff(dLocal(enviadoV(v)), dI); if (dd >= 2) L.push({ o: .5, d: 0, av: 1, t: tt, s: st + " · sem resposta há " + dd + " dias", abre: ab, b: [ab, "Cobrar"] }); return; }
    if (e === "aprovado" || e === "postado") return;
    var pz = prazo48(e === "ajuste" && v.ajuste_em || v.recebido), h = horasAte(pz); if (h > 30) return;
    L.push({ o: h < 0 ? -30 : diff(dI, iso(pz)) + .05, d: h < 0 ? Math.min(-1, diff(dI, iso(pz))) : diff(dI, iso(pz)), q: h < 0 ? "atrasado" : iso(pz) === dI ? "até " + pad(pz.getHours()) + "h" : "", ruim: h < 0, av: 1, t: tt, s: st + (e === "ajuste" ? " · ajuste pedido" : e === "recebido" ? " · falta começar" : " · editando"), abre: ab, b: [ab, "Abrir"] });
  });
  (D.radares || []).filter(function (r) { return !r.enviado_em; }).forEach(function (r) { var d = diff(dI, r.data); L.push({ o: d < 0 ? d : .1, d: d, t: "Radar de " + esc(first(cname(r.cliente_id))), s: (r.tipo === "semanal" ? "Da semana" : "Do dia") + (r.resumo ? " · " + esc(r.resumo) : ""), ok: ['data-rdok="' + r.id + '"', "Já enviei"], b: ['data-rdsend="' + r.id + '"', RDF[r.id] ? "Compartilhar" : "Enviar"] }); });
  D.pagamentos.filter(function (x) { return x.status !== "pago" && x.vencimento && diff(dI, x.vencimento) <= 1; }).forEach(function (x) { var d = diff(dI, x.vencimento); L.push({ o: d + .2, d: d, t: "Receber de " + esc(first(cname(x.cliente_id))), s: brl(x.valor) + (x.cobrado_em ? " · lembrete " + fmtD(x.cobrado_em) : ""), abre: 'data-cobrar="' + x.id + '"', ok: ['data-pay="' + x.id + '"', "Já recebi"], b: ['data-cobrar="' + x.id + '"', "Cobrar"] }); });
  ctPend(ctHoje()).filter(function (x) { return x.tipo === "saida" && diff(dI, x.data) <= 1; }).forEach(function (x) { var d = diff(dI, x.data); L.push({ o: d + .3, d: d, t: "Pagar " + esc(x.desc), s: vl(x.valor, 1) + (x.sub ? " · parcela " + x.sub : "") + (x.varia ? " · valor muda" : ""), b: ['data-ctpay="' + x.k + '" data-id="' + x.id + '" data-comp="' + x.comp + '"', "Paguei"] }); });
  var gE = D.config && D.config.asana_estudos, nE = 0; (AS.ok && AS.tarefas || []).forEach(function (x) { var d = x.vence ? diff(dI, x.vence) : 1; if (d > 0) return; if (gE && String(x.projeto_gid) === String(gE)) { nE++; return; } L.push({ o: d + .4, d: d, t: esc(x.nome), s: esc("Asana · " + (x.projeto || "Minhas tarefas").replace(/ — .*$/, "")), b: ['data-aok="' + x.gid + '"', "Concluir"] }); });
  ativos().forEach(function (c) { if (!c.fim) return; var d = diff(dI, c.fim); if (d < 0 || d > 15 || (c.renovacao_em && c.renovacao_em >= iso(addDays(parse(c.fim), -45)))) return; L.push({ o: 1 + d / 100, d: d, q: d ? d + " dias" : "", av: 1, t: "Renovar com " + esc(first(c.nome)), s: "Contrato até " + fmtD(c.fim), abre: 'data-cli="' + c.id + '"', b: ['data-kit="' + c.id + '"', "Proposta"] }); });
  if (nE) L.push({ o: .9, q: "estudos", t: plural(nE, "tarefa de estudo", "tarefas de estudo"), s: "Para hoje ou atrasadas, no Asana", b: ['data-ir="semana"', "Ver"] });
  return L.sort(function (a, b) { return a.o - b.o; });
}
function hjHeroi(s, ag) {
  if (!s) return ""; var c = find("clientes", s.cliente_id), ps = s.inicio < new Date().toISOString(), hj = dLocal(s.inicio) === tI(), pt = c ? pendentesTarefas(c) : 0, z = c && wa(c.whatsapp);
  return '<section class="card prox' + (hj || ps ? "" : " calmo") + '"><small>' + (ps ? "Como foi? " : hj ? "" : "Próxima sessão, ") + (hj ? "Hoje, às " + hm(s.inicio) : quando(s.inicio) + " às " + hm(s.inicio)) + '</small><b data-cli="' + s.cliente_id + '">Sessão com ' + esc(first(c ? c.nome : "cliente")) + "</b>" + (pt ? "<p>" + plural(pt, "tarefa da semana ainda aberta", "tarefas da semana ainda abertas") + "</p>" : "") + '<div class="e">' + (ps ? '<button class="p" data-ss="feita" data-id="' + s.id + '">Feita</button><button data-ss="falta" data-id="' + s.id + '">Faltou</button><button data-sedit="' + s.id + '">Remarcar</button>' : '<button class="p" data-scopy="' + s.id + '">Copiar lembrete</button>' + (ag ? '<a class="btn" href="' + esc(ag) + '" target="_blank" rel="noopener">Pôr na agenda</a>' : z ? '<a class="btn" href="' + z + '" target="_blank" rel="noopener">WhatsApp</a>' : "") + '<button data-sedit="' + s.id + '">Remarcar</button>') + "</div></section>";
}
function hjClientes() {
  var it = ckItens(today()), ck = (D.checklist.filter(function (x) { return x.dia === tI(); })[0] || {}).itens || {}, n = it.filter(function (x) { return ck[x[0]]; }).length, inv = invencivel(); if (!it.length) return "";
  var bt = function (k, r) { return it.some(function (x) { return x[0] === k; }) ? '<button class="hc" data-ck="' + k + '" aria-pressed="' + !!ck[k] + '">' + (ck[k] ? "✓ " : "") + r + "</button>" : ""; };
  return '<section class="card"><h2>Com os clientes <small>' + n + " de " + it.length + "</small></h2>" + ativos().map(function (c) { return '<div class="hcl"><b data-cli="' + c.id + '">' + esc(first(c.nome)) + "</b>" + bt(c.id + "_rs", "Radar da semana") + bt(c.id + "_rd", "Radar") + bt(c.id + "_st", "Stories") + "</div>"; }).join("") + '<p class="sub">' + (n === it.length ? "Tudo feito com os clientes hoje." : "Marque o que já enviou.") + (inv ? " " + (inv === 1 ? "1 dia completo." : inv + " dias completos seguidos.") : "") + "</p></section>";
}
/* Hoje no computador (31/12/2026): painel com o dinheiro no topo, o que resolver e a tabela de clientes */
function ehPC() { return innerWidth >= 900; }
function nomeUser() { var m = (user && user.user_metadata) || {}; return first(m.full_name || m.name || "") || ""; }
function oiHora() { var s = saudacao(); return s.charAt(0).toUpperCase() + s.slice(1) + (nomeUser() ? ", " + nomeUser() : ""); }
function hbClientes() {
  var ck = (D.checklist.filter(function (x) { return x.dia === tI(); })[0] || {}).itens || {}, it = ckItens(today()), n = it.filter(function (x) { return ck[x[0]]; }).length, at = ativos(); if (!at.length) return "";
  var bt = function (k, r) { return it.some(function (x) { return x[0] === k; }) ? '<button class="hc" data-ck="' + k + '" aria-pressed="' + !!ck[k] + '">' + r + "</button>" : ""; };
  return '<section class="card"><h2>Clientes <small>' + n + " de " + it.length + ' envios feitos hoje</small></h2><table class="hb-t"><thead><tr><th>Nome</th><th>Próxima sessão</th><th>Vídeos</th><th>Contrato</th><th>Hoje</th></tr></thead><tbody>' + at.map(function (c) {
    var px = proxSessao(c), v = D.videos.filter(function (x) { return x.cliente_id === c.id && x.status !== "entregue"; }).length, d = c.fim ? diff(tI(), c.fim) : null;
    return '<tr><td><button class="hb-n" data-cli="' + c.id + '">' + edAv(c) + "<b>" + esc(c.nome) + "</b></button></td><td>" + (px ? quando(px.inicio) + ", " + hm(px.inicio) : c.servico === "mentoria" ? '<span class="hb-m">a marcar</span>' : '<span class="hb-m">gestão</span>') + "</td><td>" + (v ? v + " na fila" : c.edicao ? "em dia" : '<span class="hb-m">sem edição</span>') + "</td><td" + (d != null && d <= 30 ? ' class="' + (d < 0 ? "r" : "w") + '"' : "") + ">" + (d == null ? "" : d < 0 ? "venceu" : plural(d, "dia", "dias")) + '</td><td><span class="hb-c">' + bt(c.id + "_rs", "Radar") + bt(c.id + "_rd", "Radar") + bt(c.id + "_st", "Stories") + "</span></td></tr>";
  }).join("") + "</tbody></table></section>";
}
function serieReceita() {
  var m = tI().slice(0, 7), ini = m; D.pagamentos.forEach(function (x) { if (x.status === "pago") { var k = (x.pago_em || x.vencimento || "").slice(0, 7); if (k && k < ini) ini = k; } });
  if (ini > ctSoma(m, -3)) ini = ctSoma(m, -3); if (ini < ctSoma(m, -8)) ini = ctSoma(m, -8);
  var L = []; for (var k = ini, f = ctSoma(m, 3); k <= f; k = ctSoma(k, 1)) L.push({ k: k, r: k <= m ? recMes(k) : 0, p: k >= m ? prevMes(k) : 0, cur: k === m }); return L;
}
function desenhaReceita() {
  var el = $("hb-g"); if (!el) return; var L = serieReceita(), W = el.clientWidth, H = 218, n = L.length; if (!W) return;
  var mx = Math.max.apply(null, L.map(function (x) { return x.r + x.p; }).concat([100])), st = Math.pow(10, Math.floor(Math.log10(mx))), pa = [1, 2, 5, 10].map(function (q) { return q * st / 2; }).filter(function (q) { return mx / q <= 3.2; })[0] || st, top = Math.ceil(mx / pa) * pa;
  var X = function (i) { return 48 + i * (W - 72) / (n - 1); }, Y = function (v) { return H - 28 - v / top * (H - 46); }, ic = L.map(function (x) { return x.cur; }).indexOf(true), A = L.slice(0, ic + 1).map(function (x, i) { return X(i).toFixed(1) + "," + Y(x.r).toFixed(1); }), B = [A[ic]].concat(L.slice(ic + 1).map(function (x, i) { return X(ic + 1 + i).toFixed(1) + "," + Y(x.p).toFixed(1); })), g = "";
  for (var v = 0; v <= top + 1; v += pa) g += '<path class="gr" d="M48 ' + Y(v).toFixed(1) + "H" + W + '"/><text class="yv" x="0" y="' + (Y(v) + 4).toFixed(1) + '">' + nf(v) + "</text>";
  el.innerHTML = '<svg width="' + W + '" height="' + H + '" role="img" aria-label="Recebido por mês e previsto: ' + L.map(function (x) { return ctNome(x.k) + " " + brl(x.cur || x.r ? x.r : x.p); }).join(", ") + '"><defs><linearGradient id="hb-f" x2="0" y2="1"><stop stop-color="var(--blue)" stop-opacity=".32"/><stop offset="1" stop-color="var(--blue)" stop-opacity="0"/></linearGradient></defs>' + g + '<polygon fill="url(#hb-f)" points="' + X(0) + "," + Y(0) + " " + A.join(" ") + " " + X(ic) + "," + Y(0) + '"/><polyline class="ln" points="' + A.join(" ") + '"/><polyline class="ln pv" points="' + B.join(" ") + '"/><line id="hb-x" y1="10" y2="' + Y(0) + '" hidden/>' + L.map(function (x, i) { return '<circle class="' + (x.cur ? "at" : "") + '" cx="' + X(i) + '" cy="' + Y(x.k > L[ic].k ? x.p : x.r) + '" r="' + (x.cur ? 5.5 : 3) + '"/><text x="' + X(i) + '" y="' + (H - 5) + '" text-anchor="middle"' + (x.cur ? ' class="at"' : "") + ">" + ctNome(x.k, true) + "</text>"; }).join("") + '</svg><div id="hb-d" hidden></div>';
  var sv = el.firstChild, dc = $("hb-d"), ln = $("hb-x");
  sv.onmousemove = function (e) { var r = sv.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left - 48) / ((W - 72) / (n - 1))))), x = L[i]; ln.removeAttribute("hidden"); ln.setAttribute("x1", X(i)); ln.setAttribute("x2", X(i)); dc.hidden = false; dc.innerHTML = "<b>" + ctNome(x.k) + "</b>" + (x.k <= L[ic].k ? "<span>Recebido " + brl(x.r) + "</span>" : "") + (x.p ? "<span>Previsto " + brl(x.p) + "</span>" : ""); dc.style.left = Math.min(W - 150, Math.max(0, X(i) - 70)) + "px"; };
  sv.onmouseleave = function () { dc.hidden = true; ln.setAttribute("hidden", ""); };
}
function hojePC(her, L, cont) {
  var m = tI().slice(0, 7), rec = recMes(m), ant = recMes(ctSoma(m, -1)), meta = cfg("meta_mensal", 4000) || 1, mrr = soma(ativos(), function (c) { return c.valor_mensal; }), pv = previsao(), pr = D.prospects.filter(function (p) { return p.etapa === "proposta"; }).length, cv = D.prospects.filter(function (p) { return p.etapa === "conversando"; }).length, fut = [0, 1, 2, 3].reduce(function (a, n) { return a + prevMes(ctSoma(m, n)); }, 0);
  buscaVisitas(); var vs = VIS.d && VIS.d.ok ? VIS.d : null, sh = D.sessoes.filter(function (s) { return s.status === "agendada" && dLocal(s.inicio) === tI(); }).length, dt = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }), dv = ant ? Math.round((rec - ant) / ant * 100) : null;
  var h = '<div class="full hb-h"><div><h1>' + esc(oiHora()) + "</h1><p>" + dt.charAt(0).toUpperCase() + dt.slice(1).replace("-feira", "") + ". " + [sh ? plural(sh, "sessão hoje", "sessões hoje") : "Sem sessões hoje", L.length ? plural(L.length, "item para resolver", "itens para resolver") : "nada pendente"].join(" e ") + '.</p></div>' + olhoBtn() + '<button data-vnew="1">+ Vídeo</button><button class="p" data-act="novo">+ Novo</button></div>' + cardTrava();
  h += '<section class="card full hb-1"><div><small>Recebido em ' + ctNome(m) + '</small><p class="hb-v">' + brl(rec) + (dv == null ? "" : "<span>" + (dv === 0 ? "igual a " : Math.abs(dv) + "% " + (dv > 0 ? "acima de " : "abaixo de ")) + ctNome(ctSoma(m, -1)) + "</span>") + '</p><div id="hb-g"></div></div><div class="hb-k"><a href="#fin"><small>Previsto até ' + ctNome(ctSoma(m, 3)) + "</small><b>" + brl(fut) + '</b></a><a href="#clientes"><small>Contratos por mês, ' + Math.round(mrr / meta * 100) + "% da meta</small><b>" + brl(mrr) + '</b><span class="bar b"><i style="width:' + Math.min(100, mrr / meta * 100) + '%"></i></span></a><a href="#prosp"><small>Conversas em aberto</small><b>' + (pr + cv) + (pr ? ", com " + plural(pr, "proposta", "propostas") : "") + '</b></a><a href="#prosp">' + (vs ? "<small>Visitas ao portfólio, 7 dias</small><b>" + nf(vs.portfolio.d7) + "</b>" : "<small>DMs na semana</small><b>" + dmsSemana() + " de " + cfg("meta_dms", 25) + "</b>") + "</a></div></section>";
  return h + '<div class="full hb-2"><div class="hj-a">' + hjHeroi(her) + cont.lista + '</div><div class="hj-b">' + hbClientes() + cardAgora() + cont.mais + "</div></div>";
}
function openNovo() {
  sheet('<h2>Adicionar <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>' + [['data-rt="novo"', "Roteiro", "roteiros"], ['data-vnew="1"', "Vídeo recebido", "edicao"], ['data-cnew="1"', "Cliente", "clientes"], ['data-new="abordado"', "Contato da prospecção", "prosp"], ['data-pnew=""', "Parcela a receber", "fin"], ['data-ctg=""', "Gasto", "contas"]].map(function (x) { return '<button class="mx" ' + x[0] + ">" + navSvg(navDe(x[2])[2]) + x[1] + "</button>"; }).join(""));
}
/* resumo da abertura: guardado no aparelho e atualizado se a tela de entrada ainda estiver aberta */
function abertura() {
  var nv = videosAbertos().length, px = D.sessoes.filter(function (s) { return s.status === "agendada" && s.inicio >= new Date().toISOString(); }).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; })[0], n = hjLista(pendentesSessao().sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; })[0] || px).length;
  var d = { dia: tI(), nome: nomeUser(), l: [px ? ["Próxima sessão", first(cname(px.cliente_id)) + ", " + quando(px.inicio) + " às " + hm(px.inicio)] : null, ["Para resolver", n ? String(n) : "Tudo em dia"], ["Na edição", nv ? plural(nv, "vídeo", "vídeos") : "Em dia"]].filter(Boolean) };
  return d;
}
function guardaAbertura() {
  if (!user || !loaded) return; var d = abertura();
  try { localStorage.setItem("gbo-abre", JSON.stringify(d)); } catch (e) {}
  if (window.__abre) window.__abre(d, !document.body.classList.contains("locked"));
}
V.hoje = function () {
  var dI = tI(), agora = new Date().toISOString(), m = dI.slice(0, 7), hj = hoje(), nLd = leadsNovos().length;
  var fut = D.sessoes.filter(function (s) { return s.status === "agendada" && s.inicio >= agora; }).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; })[0];
  var her = pendentesSessao().sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; })[0] || fut, L = hjLista(her), max = 7, todos = ui.hjTudo || L.length <= max + 1;
  var rec = soma(D.pagamentos.filter(function (x) { return x.status === "pago" && (x.pago_em || x.vencimento || "").slice(0, 7) === m; })), prev = soma(D.pagamentos.filter(function (x) { return x.status !== "pago" && (x.vencimento || "").slice(0, 7) === m; })), meta = cfg("meta_mensal", 4000), pc = meta ? Math.round(rec / meta * 100) : 0;
  var dt = new Date().toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", ""), h = '<h1 class="hj-h">' + dt.charAt(0).toUpperCase() + dt.slice(1) + " <small>" + new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long" }) + '</small>' + olhoBtn() + '</h1><div class="full hj2"><div class="hj-a">' + hjHeroi(her);
  var lista = '<section class="card hj-l"><h2>Para resolver <small>' + (L.length || "em dia") + "</small></h2>" + (L.length ? (todos ? L : L.slice(0, max)).map(hjLinha).join("") + (todos ? "" : '<button class="ghost hj-m" data-hjtudo="1">Ver mais ' + (L.length - max) + "</button>") : '<p class="sub">Nada com prazo para hoje.</p>') + "</section>" + cardReservasHoje();
  if (!ehPC()) h += lista;
  var va = videosAbertos(), ren = ativos().filter(function (c) { var d = c.fim ? diff(dI, c.fim) : -1; return d > 15 && d <= 30 && !(c.renovacao_em && c.renovacao_em >= iso(addDays(parse(c.fim), -45))); }), ms = marcos();
  var xPros = !hj.length ? "" : '<section class="card"><h2>Prospecção</h2>' + hj.slice(0, 6).map(linhaPasso).join("") + (hj.length > 6 ? '<a class="btn" href="#prosp" style="margin-top:8px;width:100%">Ver todos os ' + hj.length + "</a>" : "") + "</section>";
  var xDatas = !ms.length ? "" : '<section class="card"><h2>Datas</h2>' + ms.slice(0, 6).map(function (x) { return hjLinha({ d: diff(dI, x.d), t: esc(x.t), s: fmtDY(x.d) + " · " + esc(x.s) }); }).join("") + "</section>";
  var xRen = !ren.length ? "" : '<section class="card"><h2>Renovação</h2>' + ren.map(function (c) { return hjLinha({ d: diff(dI, c.fim), t: esc(c.nome), s: "Termina " + fmtD(c.fim) + " · prepare os resultados", abre: 'data-cli="' + c.id + '"', b: ['data-kit="' + c.id + '"', "Proposta"] }); }).join("") + "</section>";
  var extras = [["prosp", "Prospecção", hj.length ? plural(hj.length, "passo", "passos") : "", xPros, 0], ["site", "Do site", nLd ? plural(nLd, "novo", "novos") : "", cardLeads(true), nLd > 0], ["edicao", "Edição", va.length ? plural(va.length, "vídeo na fila", "vídeos na fila") : "", va.length ? '<section class="card">' + va.slice(0, 5).map(function (v) { return rowVideo(v); }).join("") + '<a class="btn" href="#edicao" style="width:100%;margin-top:8px">Abrir Edição</a></section>' : "", 0], ["ren", "Renovação", plural(ren.length, "contrato", "contratos"), xRen, 0], ["asana", "Asana", AS.ok && AS.tarefas.length ? plural(AS.tarefas.length, "tarefa", "tarefas") : "", cardAsana(), 0], ["fech", "Fechamento da semana", "", [5, 6, 0].indexOf(new Date().getDay()) >= 0 ? cardFechamento() : "", 0], ["datas", "Datas importantes", "60 dias", xDatas, 0]].filter(function (x) { return x[3]; });
  h += '</div><div class="hj-b"><a class="card hj-d" href="#fin"><span><small>Recebido em ' + ctNome(m) + "</small><b>" + brl(rec) + "</b></span><small>" + pc + '% da meta</small><div class="bar b"><i style="width:' + Math.min(100, pc) + '%"></i></div>' + (prev ? "<small>Ainda previsto no mês: " + brl(prev) + "</small>" : "") + "</a>" + hjClientes() + cardAgora();
  if (ehPC()) return hojePC(her, L, { lista: lista, mais: acord(extras, "Mais do dia") });
  h += acord(extras, "Mais do dia");
  return h + "</div></div>";
};
/* ---------- radares para enviar (23/12/2026): as tarefas dos radares mandam o PDF para a função radar; aqui ele vai para o WhatsApp do cliente ---------- */
var RDF = {};
function radarEnviado(r) {
  var agora = new Date().toISOString(); r.enviado_em = agora; saveCache(); render();
  grava({ t: "update", col: "radares", id: r.id, data: { enviado_em: agora } }).then(function (x) { if (!x.ok) toast("Não marcou como enviado"); });
  if (r.data === tI()) { var k = r.cliente_id + (r.tipo === "semanal" ? "_rs" : "_rd"), row = D.checklist.filter(function (x) { return x.dia === tI(); })[0]; if (!(row && row.itens && row.itens[k])) ckToggle(k); }
}
function radarEnviar(r) {
  var go = function (f) {
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f], title: f.name }).then(function () { radarEnviado(r); toast("Radar enviado para " + first(cname(r.cliente_id))); }).catch(function (e) { if (e && e.name === "NotAllowedError") { render(); toast("Arquivo pronto: toque em Compartilhar"); } });
    } else {
      var a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      if (confirm("Baixei o PDF. Marcar o radar de " + first(cname(r.cliente_id)) + " como enviado?")) radarEnviado(r);
    }
  };
  if (RDF[r.id]) return go(RDF[r.id]);
  if (!online) { toast("Sem internet para baixar o radar"); return; }
  toast("Baixando o radar…");
  sb.storage.from("radares").download(r.arquivo).then(function (x) {
    if (x.error || !x.data) { toast("Não consegui baixar o radar"); return; }
    RDF[r.id] = new File([x.data], r.nome || "Radar.pdf", { type: "application/pdf" }); go(RDF[r.id]);
  });
}
function ckItens(d) { var dw = d.getDay(); return ativos().reduce(function (a, c) { var n = first(c.nome); if (dw === 0) a.push([c.id + "_rs", "Radar semanal enviado para " + n]); else { a.push([c.id + "_rd", "Radar do dia enviado para " + n]); a.push([c.id + "_st", "Lembrete dos stories para " + n]); } return a; }, []); }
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
function reduzFoto(file) {
  return new Promise(function (ok, erro) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var W = 240, H = 360, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      var sx = 0, sy = 0, sw = img.width, sh = img.height, ctx = cv.getContext("2d");
      if (sh / sw > 1.7) { sw = sh = img.width * .82; sx = (img.width - sw) / 2; sy = (img.height - sh) / 2; } // print do celular: pega a foto ampliada no meio
      var r = Math.max(W / sw, H / sh), w = sw * r, h = sh * r;
      ctx.drawImage(img, sx, sy, sw, sh, (W - w) / 2, (H - h) / 2, w, h); URL.revokeObjectURL(url);
      var q = .72, out = cv.toDataURL("image/webp", q); if (out.indexOf("data:image/webp") !== 0) out = cv.toDataURL("image/jpeg", q);
      while (out.length > 55000 && q > .3) { q -= .12; out = cv.toDataURL(out.indexOf("webp") > 0 ? "image/webp" : "image/jpeg", q); }
      ok(out);
    };
    img.onerror = function () { URL.revokeObjectURL(url); erro(); };
    img.src = url;
  });
}
/* ---------- catálogo da prospecção (estilo Netflix) ---------- */
var ORD_ET = ["indicado", "aquecendo", "abordado", "conversando", "proposta", "fechou"];
var COR_ET = { indicado: ["#3b82f6", "#0b1a3a"], aquecendo: ["#f08c0e", "#2a1505"], abordado: ["#6366f1", "#14123a"], conversando: ["#14b8a6", "#062823"], proposta: ["#e4c443", "#2a2306"], fechou: ["#22c55e", "#062a14"], nao: ["#6b6a62", "#1a1a17"] };
function iniciais(n) { return String(n || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x.charAt(0); }).join("").toUpperCase() || "?"; }
function ultMov(p) { return [p.atualizado_em, p.ultimo_contato, p.dm_em, p.respondeu_em, p.proposta_em, p.aq_ult, p.criado_em].filter(Boolean).map(function (x) { return String(x).slice(0, 10); }).sort().pop() || tI(); }
var ACAO = { aq1: "Comentar", aq2: "Story", dm: "Mandar DM", lb: "Lembrete", sr: "Encerrar", rt: "Retomar" };
function capa(p, grande, acao) {
  var c = COR_ET[p.etapa] || COR_ET.indicado, novo = ["indicado", "aquecendo"].indexOf(p.etapa) >= 0 && p.criado_em && diff(String(p.criado_em).slice(0, 10), tI()) <= 2;
  var ret = p.retomar_em && p.retomar_em <= tI() && ["conversando", "proposta", "fechou"].indexOf(p.etapa) >= 0;
  var prog = p.etapa === "nao" ? 0 : (ORD_ET.indexOf(p.etapa) + 1) / ORD_ET.length * 100;
  var arte = p.foto ? '<img src="' + p.foto + '" alt="" loading="lazy">' : '<div class="ini" style="background:radial-gradient(circle at 30% 20%,' + c[0] + "66," + c[1] + ' 70%),' + c[1] + '"><span style="color:' + c[0] + '">' + esc(iniciais(p.nome)) + "</span></div>";
  return '<button class="pc' + (grande ? " big" : "") + '" data-open="' + p.id + '" aria-label="' + esc(p.nome + " · " + ETN[p.etapa]) + '">' + arte + '<span class="sh"></span>' +
    (acao ? '<span class="ac">' + esc(acao) + "</span>" : ret ? '<span class="tp">RETOMAR<b>HOJE</b></span>' : "") + '<span class="nm">' + esc(p.nome) + (p.handle ? "<small>" + esc(p.handle) + "</small>" : "") + "</span>" +
    (novo ? '<span class="nv">Novidade</span>' : "") + (prog ? '<span class="pg"><i style="width:' + prog + '%"></i></span>' : "") + "</button>";
}
/* ---------- prospecção em painel (21/12/2026): resumo, ações, tabela, funil da prévia e galeria ---------- */
var ICO = {
  dm: '<path d="M4 5h16v11H8l-4 4z"/>', prop: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>', taxa: '<path d="M4 19 10 12l4 4 6-8M14 8h6v6"/>', prev: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  add: '<path d="M12 5v14M5 12h14"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', seta: '<path d="M7 17 17 7M9 7h8v8"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'
};
function ico(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[k] + "</svg>"; }
function stat(k, rot, val, sub, extra) { return '<div class="stat"><div class="st-h"><span>' + rot + "</span>" + ico(k) + '</div><div class="st-v">' + val + "</div>" + (extra || "") + '<p class="sub">' + sub + "</p></div>"; }
function temPrevia(p) { return !!(p.previa && p.previa.pontos && p.previa.pontos.length); }
function statusPrevia(p) {
  if (p.etapa === "fechou") return ["g", "Fechou"];
  if (p.etapa === "proposta") return ["b", "Proposta"];
  if (p.etapa === "conversando") return ["b", "Respondeu"];
  if (p.etapa === "nao") return ["r", "Não fechou"];
  return ["", "Aguardando resposta"];
}
function funilPrevia() {
  var com = D.prospects.filter(temPrevia), sem = D.prospects.filter(function (p) { return !temPrevia(p) && dmDate(p); });
  function resp(l) { return l.filter(respondeu).length; }
  var n = com.length, r = resp(com), pr = com.filter(propostaFeita).length, f = com.filter(function (p) { return p.etapa === "fechou"; }).length;
  return { n: n, r: r, pr: pr, f: f, taxa: n ? Math.round(r / n * 100) : 0, semN: sem.length, semTaxa: sem.length ? Math.round(resp(sem) / sem.length * 100) : 0 };
}
var PV_MINI = {};
function miniPrevias() {
  [].forEach.call(document.querySelectorAll("img[data-pvmini]"), function (im) {
    var p = find("prospects", im.dataset.pvmini); if (!p || !temPrevia(p)) return;
    var k = p.id + (p.previa.gerada_em || "");
    if (PV_MINI[k]) { im.src = PV_MINI[k]; return; }
    desenhaPrevia(p, p.previa.pontos).then(function (c) { var s = document.createElement("canvas"); s.width = 360; s.height = 450; s.getContext("2d").drawImage(c, 0, 0, 360, 450); PV_MINI[k] = s.toDataURL("image/jpeg", .8); im.src = PV_MINI[k]; });
  });
}
var POT = { alto: "Alto", medio: "Médio", baixo: "Baixo" }, POT_O = { alto: 3, medio: 2, baixo: 1 };
/* Prospecção (31/12/2026): o que está em aberto, quem precisa de resposta, contatos por etapa; números e prévias ficam em Registros */
var CHV = { proposta: "Proposta", conversando: "Conversando", abordado: "DM enviada", aquecendo: "Aquecendo", indicado: "Indicado", fechou: "Fechou", nao: "Não fechou" };
function pqAv(p) { var c = COR_ET[p.etapa] || COR_ET.indicado; return p.foto ? '<img class="ed-av" src="' + p.foto + '" alt="">' : '<span class="ed-av" style="background:' + c[1] + ";color:" + (p.etapa === "nao" ? "#b3b0a5" : c[0]) + '">' + esc(iniciais(p.nome)) + "</span>"; }
function linhaPasso(o) {
  var p = o.p, k = o.x.k, a = function (x) { return 'data-pp="' + x + '" data-id="' + p.id + '"'; }, B = { aq1: [a("aq1"), "Comentei"], aq2: [a("aq2"), "Feito"], dm: [a("copy1"), "Copiar DM"], lb: [a("copylb"), "Copiar"], sr: [a("semresp"), "Encerrar"], rt: ['data-open="' + p.id + '"', "Abrir"] }[k], K = { dm: [a("dm"), "DM enviada"], lb: [a("lembrete"), "Lembrete enviado"] }[k];
  var Q = { aq1: "Dia 1", aq2: "Dia 2", dm: "DM", lb: "Lembrete", sr: "Encerrar", rt: "Retomar" }[k], S = { aq1: p.comentario ? "Comentar: " + p.comentario : "Seguir e comentar num post recente", dm: p.gancho ? "Gancho: " + p.gancho : "Hora da 1ª mensagem" }[k] || o.x.txt;
  return hjLinha({ q: Q, av: k === "lb" || k === "sr" || k === "rt", t: esc(p.nome), s: esc(S), abre: 'data-open="' + p.id + '"', ok: K, b: B });
}
function pqParados() { var t = tI(); return D.prospects.filter(function (p) { return (p.etapa === "conversando" || p.etapa === "proposta") && !passo(p) && !(p.retomar_em && p.retomar_em > t) && diff(ultMov(p), t) >= 3; }).sort(function (a, b) { return ultMov(a) < ultMov(b) ? -1 : 1; }); }
function pqLinha(p) {
  var dd = diff(ultMov(p), tI()), fr = p.retomar_em && p.retomar_em > tI() && (p.etapa === "conversando" || p.etapa === "proposta");
  return '<button class="pq-l" data-open="' + p.id + '">' + pqAv(p) + "<span><b>" + esc(p.nome) + "</b><small>" + esc([p.handle, p.modalidade, p.potencial ? "potencial " + POT[p.potencial].toLowerCase() : ""].filter(Boolean).join(" · ") || p.origem || "") + "</small></span><i>" + (fr ? "retomar " + fmtD(p.retomar_em) : dd <= 0 ? "hoje" : "há " + dd + " d") + "</i></button>";
}
function pqOrd(a, b) { return (POT_O[b.potencial] || 0) - (POT_O[a.potencial] || 0) || (ultMov(a) < ultMov(b) ? 1 : -1); }
function pqContatos() {
  var P = D.prospects, q = normT(ui.busca || ""), et = ui.etapa || "todas", cn = {}; P.forEach(function (p) { cn[p.etapa] = (cn[p.etapa] || 0) + 1; });
  var ab = P.filter(function (p) { return p.etapa !== "fechou" && p.etapa !== "nao"; }), ks = ["proposta", "conversando", "abordado", "aquecendo", "indicado"];
  var h = '<section class="card full pq-c"><div class="tb-h"><h2>Contatos</h2><input id="busca" type="search" placeholder="Buscar nome ou @" value="' + esc(ui.busca) + '" aria-label="Buscar contato"></div><div class="seg pills"><button data-etapa="todas" aria-pressed="' + (et === "todas") + '">Em aberto ' + ab.length + "</button>" + ks.concat("fechou", "nao").filter(function (k) { return cn[k]; }).map(function (k) { return '<button data-etapa="' + k + '" aria-pressed="' + (et === k) + '">' + CHV[k] + " " + cn[k] + "</button>"; }).join("") + "</div>";
  if (q || et !== "todas") {
    var l = P.filter(function (p) { return q ? normT(p.nome + " " + (p.handle || "")).indexOf(q) >= 0 : p.etapa === et; }).sort(pqOrd);
    return h + (l.length ? '<div class="pq-f">' + l.map(pqLinha).join("") + "</div>" : '<p class="empty">Ninguém por aqui.</p>') + "</section>";
  }
  if (!ab.length) return h + '<p class="empty">Nenhum contato em aberto. Cole a lista do Muse ou registre uma DM.</p></section>';
  return h + '<div class="pq-q">' + ks.filter(function (k) { return cn[k]; }).map(function (k) { var l = P.filter(function (p) { return p.etapa === k; }).sort(pqOrd), mx = 8; return '<div><h3 style="--pc:' + COR_ET[k][0] + '">' + CHV[k] + " <small>" + l.length + "</small></h3>" + l.slice(0, mx).map(pqLinha).join("") + (l.length > mx ? '<button class="ghost hj-m" data-etapa="' + k + '">Ver todos os ' + l.length + "</button>" : "") + "</div>"; }).join("") + "</div></section>";
}
/* visitas do site e do portfólio (31/12/2026): função "visitas" lê o GoatCounter; guarda no aparelho por 15 min */
var VIS = { t: 0, d: null, indo: false };
function visKey() { return "gbo-visitas-" + (user ? user.id : ""); }
function buscaVisitas() {
  if (!VIS.d) try { var g = JSON.parse(localStorage.getItem(visKey())); if (g && g.d) { VIS.d = g.d; VIS.t = g.t; } } catch (e) {}
  if (VIS.indo || !navigator.onLine || Date.now() - VIS.t < 9e5) return;
  VIS.indo = true;
  sb.auth.getSession().then(function (s) { if (!s.data.session) throw new Error("login"); return fetch(FN_VIS, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.data.session.access_token }, body: "{}" }); }).then(function (r) { return r.json(); }).then(function (d) {
    VIS.indo = false; VIS.t = Date.now(); if (d && (d.ok || d.motivo === "sem_chave" || d.motivo === "chave_invalida")) VIS.d = d;
    if (d && d.ok) try { localStorage.setItem(visKey(), JSON.stringify({ t: VIS.t, d: d })); } catch (e) {}
    if (route() === "prosp" || route() === "hoje") render();
  }).catch(function () { VIS.indo = false; VIS.t = Date.now(); });
}
function cardVisitas() {
  buscaVisitas(); var d = VIS.d; if (!d) return "";
  if (!d.ok) return '<section class="card"><h2>Visitas</h2><p class="sub">' + (d.motivo === "sem_chave" ? "Falta ligar o contador do site: salve a chave do GoatCounter no Supabase." : "A chave do GoatCounter foi recusada. Crie outra e troque no Supabase.") + "</p></section>";
  var L = [["portfolio", "Portfólio"], ["site", "Site"], ["whatsapp", "Toques no WhatsApp"], ["diagnostico", "Diagnósticos"]], p = d.portfolio;
  return '<section class="card"><h2>Visitas <small>site e portfólio</small></h2><div class="ev vi"><div class="ev-h"><span></span><small>7 dias</small><small>7 anteriores</small><small>30 dias</small></div>' + L.map(function (x) { var v = d[x[0]]; return "<div><span>" + x[1] + "</span><b>" + nf(v.d7) + "</b><small>" + nf(v.antes) + "</small><small>" + nf(v.d30) + "</small></div>"; }).join("") + '</div><p class="sub">' + (p.d30 ? "" : "Ninguém abriu o portfólio ainda. ") + "Mostra quantas visitas, não quem foi.</p></section>";
}
V.prosp = function () {
  var md = cfg("meta_dms", 25), ds = dmsSemana(), mc = cfg("meta_conversas", 8), cm = conversasMes(), fz = funil(ui.funil), hj = hoje(), pd = pqParados(), fp = funilPrevia(), nv = leadsNovos().length, pv = previsao();
  var n = function (k) { return D.prospects.filter(function (p) { return p.etapa === k; }).length; }, pr = n("proposta"), cv = n("conversando"), ab = pr + cv, tx = funil("30");
  ui.hjOpen = ui.hjOpen || {}; if (ui.hjOpen["pq-fun"] == null && innerWidth >= 900) ui.hjOpen["pq-fun"] = true;
  var h = '<h1>Prospecção</h1><div class="full pq-a"><button class="p" data-act="muse">Colar lista do Muse</button><button data-new="abordado">+ DM</button><button data-new="indicado">+ Indicado</button></div><div class="full hj2"><div class="hj-a">';
  h += '<section class="card fn"><small>Conversas em aberto</small><b class="big">' + ab + "</b>" + (ab ? '<div class="fn-b"><i style="width:' + pr / ab * 100 + '%"></i><i class="pv" style="width:' + cv / ab * 100 + '%"></i></div>' : "") + "<p><b>" + pr + "</b> com proposta · <b>" + cv + "</b> conversando" + (pv.real ? " · previsão de <b>+" + brl(pv.real) + "/mês</b>" : "") + '</p><div class="fn-3"><div><small>DMs na semana</small><b>' + ds + "</b><span>meta " + md + "</span></div><div><small>Responderam</small><b>" + (tx.n ? tx.taxa + "%" : "—") + "</b><span>em 30 dias</span></div><div><small>Novas no mês</small><b>" + cm + "</b><span>meta " + mc + "</span></div></div></section>";
  h += '<section class="card hj-l"><h2>Precisa de você <small>' + (hj.length + pd.length || "em dia") + "</small></h2>" + (hj.map(linhaPasso).join("") + pd.slice(0, 8).map(function (p) { var d = diff(ultMov(p), tI()); return hjLinha({ q: "há " + d + " d", av: 1, t: esc(p.nome), s: (p.etapa === "proposta" ? "Proposta sem resposta" : "Conversa parada") + (p.notas ? " · " + esc(p.notas.split("\n")[0]) : ""), abre: 'data-open="' + p.id + '"', b: ['data-open="' + p.id + '"', "Retomar"] }); }).join("") || '<p class="sub">Ninguém esperando você. O Muse segue abordando.</p>') + "</section></div>";
  var pvs = D.prospects.filter(temPrevia).sort(function (a, b) { return (a.previa.gerada_em || "") < (b.previa.gerada_em || "") ? 1 : -1; });
  var xF = '<section class="card"><h2>Funil</h2><div class="seg pills" style="margin-bottom:10px"><button data-funil="30" aria-pressed="' + (ui.funil === "30") + '">30 dias</button><button data-funil="tudo" aria-pressed="' + (ui.funil === "tudo") + '">Tudo</button></div>' + (fz.n ? '<div class="fun">' + fz.rows.map(function (r, i) { return '<div class="fr"><span>' + r[0] + '</span><span class="bar b"><i style="width:' + Math.max(r[1] ? 3 : 0, r[2]) + '%"></i></span><span class="v"><b>' + r[1] + "</b>" + (i ? " · " + r[2] + "%" : "") + "</span></div>"; }).join("") + "</div>" : '<p class="empty">Nenhuma DM registrada nesse período.</p>') + "</section>";
  var xP = !pvs.length ? "" : '<section class="card"><h2>Prévias</h2><p class="sub" style="margin-bottom:12px">Com prévia, <b>' + fp.taxa + "%</b> responderam" + (fp.semN ? ". Sem prévia, " + fp.semTaxa + "%." : ".") + '</p><div class="gal">' + pvs.map(function (p) { var s = statusPrevia(p); return '<button class="gi" data-prev="' + p.id + '"><img data-pvmini="' + p.id + '" alt=""><span class="gi-t"><b>' + esc(p.nome) + '</b><span class="pill' + (s[0] ? " " + s[0] : "") + '">' + s[1] + "</span></span></button>"; }).join("") + "</div></section>";
  h += '<div class="hj-b">' + cardVisitas() + acord([["pq-site", "Do site", nv ? plural(nv, "novo", "novos") : leadsDias(30, "diagnostico").length + " em 30 dias", cardLeads(false), nv > 0], ["pq-fun", "Funil", fz.n ? fz.n + " DMs" : "", xF, 0], ["pq-prev", "Prévias enviadas", String(pvs.length || ""), xP, 0]], "Registros") + "</div></div>";
  return h + pqContatos();
};
V.clientes = function () {
  var at = ativos(), out = D.clientes.filter(function (c) { return (c.status || "ativo") !== "ativo"; }), mrr = soma(at, function (c) { return c.valor_mensal; }), teto = cfg("teto_clientes", 7), meta = cfg("meta_mensal", 4000) || 1, dI = tI();
  var ren = at.filter(function (c) { return c.fim && diff(dI, c.fim) <= 30; }).length, semS = at.filter(function (c) { return c.servico === "mentoria" && !proxSessao(c); }).length;
  var fech = D.prospects.filter(function (p) { return p.etapa === "fechou" && !(p.cliente_id && find("clientes", p.cliente_id)); }), pend = pendentesSessao();
  var h = '<h1>Clientes <span class="cth-b">' + olhoBtn() + '<button class="sm p" data-cnew="1">+ Cliente</button></span></h1><div class="full hj2"><div class="hj-a">';
  h += '<section class="card fn"><small>Contratos por mês</small><b class="big">' + brl(mrr) + '</b><div class="fn-b"><i style="width:' + Math.min(100, mrr / meta * 100) + '%"></i></div><p>' + Math.round(mrr / meta * 100) + "% da meta de " + brl(meta) + '</p><div class="fn-3"><div><small>Ativos</small><b>' + at.length + " de " + teto + "</b><span>" + (teto - at.length > 0 ? plural(teto - at.length, "vaga", "vagas") : "agenda cheia") + "</span></div><div><small>Para renovar</small><b>" + ren + "</b><span>em 30 dias</span></div><div><small>Sem sessão</small><b>" + semS + "</b><span>marcada</span></div></div></section>";
  h += '<section class="card hj-l"><h2>Quem está com você <small>' + at.length + "</small></h2>" + (at.map(cardCliente).join("") || '<p class="sub">Nenhum cliente ativo. Toque em + Cliente ou em "Virou cliente" num contato da prospecção.</p>') + "</section></div>";
  h += '<div class="hj-b">';
  if (pend.length || fech.length) h += '<section class="card hj-l"><h2>Precisa de você <small>' + (pend.length + fech.length) + "</small></h2>" + pend.map(function (s) { return hjLinha({ d: diff(dI, dLocal(s.inicio)), av: 1, t: "Sessão com " + esc(first(cname(s.cliente_id))), s: "Como foi? " + quando(s.inicio) + ", às " + hm(s.inicio), abre: 'data-sedit="' + s.id + '"', x: '<button class="sm ghost" data-ss="falta" data-id="' + s.id + '">Faltou</button>', b: ['data-ss="feita" data-id="' + s.id + '"', "Feita"] }); }).join("") + fech.map(function (p) { var dd = diff(String(p.proposta_em || p.atualizado_em || p.criado_em || dI).slice(0, 10), dI); return hjLinha({ q: dd <= 0 ? "hoje" : "há " + dd + " d", av: 1, t: esc(p.nome), s: "Fechou, falta cadastrar", abre: 'data-open="' + p.id + '"', b: ['data-virou="' + p.id + '"', "Cadastrar"] }); }).join("") + "</section>";
  h += cardTurmas();
  return h + acord([["cl-out", "Encerrados", String(out.length), out.length ? '<section class="card">' + out.map(function (c) { return hjLinha({ q: c.fim ? fmtD(c.fim) : "", t: esc(c.nome), s: esc(c.plano_nome || "") + " · " + esc(c.status), abre: 'data-cli="' + c.id + '"' }); }).join("") + "</section>" : "", 0]], "Registros") + "</div></div>";
};
function cardCliente(c) {
  var d = c.fim ? diff(tI(), c.fim) : null, u = usoSessoes(c), px = proxSessao(c), ment = c.servico === "mentoria", v = D.videos.filter(function (x) { return x.cliente_id === c.id && x.status !== "entregue"; }).length;
  var S = [ment ? (px ? "sessão " + quando(px.inicio) + ", " + hm(px.inicio) : "sem sessão marcada") : "", ment && u.total ? u.usadas + " de " + u.total + " sessões" : "", v ? plural(v, "vídeo na fila", "vídeos na fila") : ""].filter(Boolean).join(" · ");
  return '<button class="pq-l cl-l cli" data-cli="' + c.id + '">' + edAv(c) + "<span><b>" + esc(c.nome) + "</b><small>" + esc(c.plano_nome || "") + " · " + brl(c.valor_mensal) + "/mês</small>" + (S ? "<small>" + S + "</small>" : "") + "</span><i" + (d != null && d <= 30 ? ' class="' + (d < 0 ? "r" : "w") + '"' : "") + ">" + (d == null ? "" : d < 0 ? "vencido" : d <= 30 ? "renovar, " + d + " d" : "até " + fmtD(c.fim)) + "</i></button>";
}
/* Financeiro (31/12/2026): dinheiro do mês, seis meses, o que falta receber e o caminho até a meta; o resto fica recolhido */
function acord(l, tit) {
  l = l.filter(function (x) { return x[3]; }); if (!l.length) return "";
  return '<section class="card mais-dia"><h2>' + tit + "</h2>" + l.map(function (x) { var ab = ui.hjOpen && ui.hjOpen[x[0]]; return '<div class="md' + (ab ? " on" : "") + '"><button class="md-h" data-hj="' + x[0] + '" aria-expanded="' + !!ab + '"><span>' + (x[4] ? '<i class="pt"></i>' : "") + esc(x[1]) + "</span><small>" + esc(x[2]) + '</small><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>' + (ab ? '<div class="md-c">' + x[3] + "</div>" : "") + "</div>"; }).join("") + "</section>";
}
function recMes(m) { return soma(D.pagamentos.filter(function (x) { return x.status === "pago" && (x.pago_em || x.vencimento || "").slice(0, 7) === m; })); }
function prevMes(m) { return soma(D.pagamentos.filter(function (x) { return x.status !== "pago" && (x.vencimento || "").slice(0, 7) === m; })); }
function linhaReceber(x, semNome) {
  var d = diff(tI(), x.vencimento), n = esc(first(cname(x.cliente_id)));
  return hjLinha({ d: d, q: d < 0 ? "" : d > 1 ? fmtD(x.vencimento) : "", t: semNome ? brl(x.valor) : n + " · " + brl(x.valor), s: esc(x.descricao || "Parcela") + (d < 0 ? " · venceu em " + fmtD(x.vencimento) : "") + (x.cobrado_em ? " · lembrete " + fmtD(x.cobrado_em) : ""), abre: semNome ? "" : 'data-cli="' + x.cliente_id + '"', b: ['data-pay="' + x.id + '"', "Recebi"], ok: null, x: d <= 1 ? '<button class="sm ghost" data-cobrar="' + x.id + '">Cobrar</button>' : "" });
}
function grafMeses() {
  var m = tI().slice(0, 7), ms = [-3, -2, -1, 0, 1, 2].map(function (n) { var k = ctSoma(m, n), r = recMes(k), p = n < 0 ? 0 : prevMes(k); return { k: k, r: r, p: p, n: n }; }), mx = Math.max.apply(null, ms.map(function (x) { return x.r + x.p; })) || 1;
  return '<section class="card"><h2>Mês a mês <small>recebido e previsto</small></h2><div class="fg">' + ms.map(function (x) { var tt = x.r + x.p; return '<div class="' + (x.n ? "" : "at") + '" title="' + ctNome(x.k) + ": " + brl(x.r) + " recebido" + (x.p ? ", " + brl(x.p) + " previsto" : "") + '"><b>' + (tt ? nf(tt) : "0") + '</b><span style="height:' + Math.round(tt / mx * 104) + 'px"><i class="pv" style="flex:' + x.p + ' 0 0"></i><i style="flex:' + x.r + ' 0 0"></i></span><small>' + ctNome(x.k, true) + "</small></div>"; }).join("") + '</div><p class="fg-l"><i></i>Recebido <i class="pv"></i>Previsto nas parcelas, em R$</p></section>';
}
V.fin = function () {
  var dI = tI(), m = dI.slice(0, 7), rec = recMes(m), prv = prevMes(m), meta = cfg("meta_mensal", 4000) || 1, pc = Math.round(rec / meta * 100);
  var ab = D.pagamentos.filter(function (x) { return x.status !== "pago"; }).sort(function (a, b) { return (a.vencimento || "") < (b.vencimento || "") ? -1 : 1; }), atr = ab.filter(function (x) { return x.vencimento && x.vencimento < dI; }), mrr = soma(ativos(), function (c) { return c.valor_mensal; }), falta = Math.max(0, meta - mrr), pv = previsao();
  var h = '<h1>Financeiro <span class="cth-b">' + olhoBtn() + '<button class="sm p" data-pnew="">+ Parcela</button></span></h1><div class="full hj2"><div class="hj-a">';
  h += '<section class="card fn"><small>Recebido em ' + ctNome(m) + '</small><b class="big">' + brl(rec) + '</b><div class="fn-b"><i style="width:' + Math.min(100, rec / meta * 100) + '%"></i><i class="pv" style="width:' + Math.min(100 - Math.min(100, rec / meta * 100), prv / meta * 100) + '%"></i></div><p>' + pc + "% da meta de " + brl(meta) + (prv ? " · ainda previsto no mês: <b>" + brl(prv) + "</b>" : "") + '</p><div class="fn-3"><div><small>A receber</small><b>' + brl(soma(ab)) + "</b><span>" + plural(ab.length, "parcela", "parcelas") + '</span></div><div class="' + (atr.length ? "ruim" : "") + '"><small>Atrasado</small><b>' + brl(soma(atr)) + "</b><span>" + (atr.length ? plural(atr.length, "parcela", "parcelas") : "em dia") + "</span></div><div><small>Contratos/mês</small><b>" + brl(mrr) + "</b><span>" + plural(ativos().length, "cliente", "clientes") + "</span></div></div></section>";
  var mx = 6, td = ui.fnTudo || ab.length <= mx + 1;
  h += '<section class="card hj-l"><h2>Para receber <small>' + (ab.length || "em dia") + "</small></h2>" + (ab.length ? (td ? ab : ab.slice(0, mx)).map(function (x) { return linhaReceber(x); }).join("") + (td ? "" : '<button class="ghost hj-m" data-fntudo="1">Ver mais ' + (ab.length - mx) + "</button>") : '<p class="sub">Nenhuma parcela em aberto.</p>') + "</section></div>";
  h += '<div class="hj-b">' + grafMeses();
  var pM = Math.min(100, mrr / meta * 100), pP = Math.min(100 - pM, pv.real / meta * 100);
  h += '<section class="card"><h2>Caminho até a meta <small>' + Math.round(mrr / meta * 100) + '% em contratos</small></h2><div class="fn-b"><i style="width:' + pM + '%"></i><i class="pv" style="width:' + pP + '%"></i></div><p class="sub">' + (falta ? "Faltam <b>" + brl(falta) + "</b> por mês: cerca de " + plural(Math.ceil(falta / PLANOS.trimestral), "Intensiva Trimestral", "Intensivas Trimestrais") + " ou " + plural(Math.ceil(falta / PLANOS.mensal), "Pacote Mensal", "Pacotes Mensais") + "." : "Meta coberta pelos contratos ativos.") + "</p>" + (pv.ps.length ? '<p class="sub">' + plural(pv.ps.length, "conversa aberta", "conversas abertas") + " na prospecção: previsão realista de <b>+" + brl(pv.real) + "/mês</b>, ou " + brl(pv.tudo) + " se todas fecharem.</p>" : '<p class="sub">Nenhuma conversa aberta na prospecção agora.</p>') + "</section>";
  var an = ui.recAno || today().getFullYear(), sc = pagosAno(an).filter(function (x) { return !x.comprovante && !x.conferido; }).length;
  h += acord([["fn-rec", "Recibos e comprovantes", sc ? sc + " sem comprovante" : "em dia", cardRecibos() + '<button data-rec="dados" style="width:100%;margin-top:8px">Meus dados do recibo</button>', sc > 0], ["fn-mes", "Fechamento do mês", "mês passado", new Date().getDate() <= 5 ? cardMes() : "", 0], ["fn-sem", "Fechamento da semana", "", cardFechamento(), 0]], "Registros");
  return h + "</div></div>";
};

/* ---------- turmas e reservas de vaga (28/12/2026) ----------
   Trimestral em 4 turmas por ano, 3 vagas cada; a reserva abre 60 dias antes. "Fechou" segura a vaga por 48 h (prazo);
   ela só fica garantida com contrato/termo assinado e pagamento. Sinal de R$ 150 vira entrada em gastos e é descontado da 1ª parcela.
   Desistência: 100% em até 7 dias da assinatura, depois 50%; se o Gabriel não iniciar, 100%. Devolução em 5 dias úteis. */
var TURMAS = [
  { ini: "2027-02-01", fim: "2027-04-30", abre: "2026-12-03", vagas: 3, pg: "parcelado" },
  { ini: "2027-05-03", fim: "2027-07-31", abre: "2027-03-04", vagas: 3, pg: "nova" },
  { ini: "2027-08-02", fim: "2027-10-31", abre: "2027-06-03", vagas: 3, pg: "nova" },
  { ini: "2027-11-01", fim: "2028-01-31", abre: "2027-09-02", vagas: 3, pg: "nova" }
], SINAL = 150;
function turmaDe(ini) { return TURMAS.filter(function (t) { return t.ini === ini; })[0] || null; }
function turmaNome(ini) { return ini ? "Turma de " + MESN[+ini.slice(5, 7) - 1] : "Começar agora"; }
function rsVencida(r) { return r.status === "aguardando" && r.prazo && Date.parse(r.prazo) <= Date.now(); }
function rsOcupa(r) { return r.status === "reservada" || r.status === "cliente" || (r.status === "aguardando" && !rsVencida(r)); }
function rsLivres(t, menos) { return t.vagas - D.reservas.filter(function (r) { return r.turma === t.ini && r.id !== menos && rsOcupa(r); }).length; }
/* lista gratuita por turma: ordem de chegada; pode ser chamada quando a reserva abre e há vaga */
function rsFila(ini) { return D.reservas.filter(function (r) { return r.status === "lista" && r.turma === ini; }).sort(function (a, b) { return a.criado_em < b.criado_em ? -1 : 1; }); }
function rsAberta(t) { return !!t && t.abre <= tI() && rsLivres(t) > 0; }
function rsResta(r) { var h = (Date.parse(r.prazo) - Date.now()) / 36e5; return h <= 0 ? "prazo vencido" : h < 1 ? "vence em menos de 1 h" : "vence em " + Math.ceil(h) + " h"; }
function uteis(d, n) { var x = parse(d); while (n > 0) { x = addDays(x, 1); if (x.getDay() % 6) n--; } return iso(x); }
function rsPrazoTxt(r) { var d = new Date(r.prazo); return DSEM[d.getDay()] + ", " + pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + ", às " + hm(r.prazo); }
function rowReserva(r) {
  var venc = rsVencida(r), b = "", sub = "", chip = "", dev = r.status === "desistiu" && Number(r.devolver) > 0 && !r.devolvido_em;
  if (r.status === "lista") {
    var tl = turmaDe(r.turma), po = rsFila(r.turma).indexOf(r) + 1, abl = rsAberta(tl);
    chip = '<span class="chip b">' + po + "º da lista</span>"; sub = abl ? "reservas abertas: chame agora" : tl && tl.abre > tI() ? "chamar em " + fmtD(tl.abre) : "chamar se abrir vaga";
    b = (abl ? '<button class="sm p" data-rs="segura" data-id="' + r.id + '">Segurar 48 h</button>' : "") + '<button class="sm ghost" data-rs="msg" data-id="' + r.id + '">Mensagem</button>';
  } else if (r.status === "aguardando") {
    chip = '<span class="chip ' + (venc ? "r" : "w") + '">' + rsResta(r) + "</span>"; sub = "falta " + [r.contrato_em ? "" : r.turma ? "termo" : "contrato", r.pago_em ? "" : Number(r.valor) ? "sinal" : "1ª parcela"].filter(Boolean).join(" e ");
    b = venc ? '<button class="sm p" data-rs="libera" data-id="' + r.id + '">Liberar vaga</button><button class="sm" data-rs="mais" data-id="' + r.id + '">+ 24 h</button>' : (r.contrato_em ? "" : '<button class="sm" data-rs="contrato" data-id="' + r.id + '">Assinou</button>') + (r.pago_em ? "" : '<button class="sm p" data-rs="pago" data-id="' + r.id + '">Pagou</button>') + '<button class="sm ghost" data-rs="msg" data-id="' + r.id + '">Mensagem</button>';
  } else if (r.status === "reservada") {
    chip = '<span class="chip g">garantida</span>'; sub = Number(r.valor) ? "sinal de " + brl(r.valor) + " pago" : r.pago_em ? "assinado e pago" : "vaga combinada";
    b = '<button class="sm p" data-rs="cliente" data-id="' + r.id + '">Virou cliente</button>' + (Number(r.valor) ? '<button class="sm ghost" data-rs="msg" data-id="' + r.id + '">Mensagem</button>' : "");
  } else if (dev) { var dd = diff(tI(), r.devolver_ate); chip = '<span class="chip ' + (dd <= 1 ? "r" : "w") + '">devolver</span>'; sub = "devolver " + brl(r.devolver) + " até " + fmtD(r.devolver_ate); b = '<button class="sm p" data-rs="devolvi" data-id="' + r.id + '">Devolvi</button>'; }
  else chip = '<span class="chip b">' + (r.status === "cliente" ? "cliente" : r.status === "desistiu" ? "desistiu" : "liberada") + "</span>";
  return '<div class="row"><div class="m" data-rsedit="' + r.id + '" style="cursor:pointer"><b>' + esc(r.nome) + "</b> " + chip + "<p>" + (sub || esc(r.handle || "")) + '</p></div><div class="e" style="flex-direction:row;flex-wrap:nowrap">' + b + "</div></div>";
}
function rsAtivas(ini) { return D.reservas.filter(function (r) { return (r.turma || null) === ini && (rsOcupa(r) || r.status === "aguardando" || (r.status === "desistiu" && Number(r.devolver) > 0 && !r.devolvido_em)); }); }
function cardTurmas() {
  var t0 = tI(), ts = TURMAS.filter(function (t) { return t.fim >= t0; }), ag = rsAtivas(null).filter(function (r) { return r.status !== "cliente"; });
  var h = '<section class="card full"><h2>Turmas e <em>reservas</em> <button class="sm p" data-rs="nova">+ Reserva</button></h2><p class="sub" style="margin-top:0">A vaga só é da pessoa com assinatura e pagamento. Quem disse "fechei" tem 48 horas.</p>';
  if (ag.length) h += '<div class="md"><p style="margin:12px 0 0"><b>Começar agora</b></p>' + ag.map(rowReserva).join("") + "</div>";
  return h + ts.map(function (t) {
    var l = Math.max(0, rsLivres(t)), ab = t.abre <= t0;
    return '<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>' + turmaNome(t.ini) + '</b><span class="sub" style="margin:0">' + fmtD(t.ini) + " a " + fmtDY(t.fim) + '</span><span class="chip ' + (!l ? "r" : ab ? "g" : "") + '" style="margin-left:auto">' + (!l ? "cheia" : ab ? plural(l, "vaga livre", "vagas livres") : "abre " + fmtD(t.abre)) + "</span></div>" + rsAtivas(t.ini).concat(rsFila(t.ini)).map(rowReserva).join("") + "</div>";
  }).join("") + "</section>";
}
function cardReservasHoje() {
  var em10 = iso(addDays(today(), 10)), l = D.reservas.filter(function (r) { return (r.status === "lista" && rsAberta(turmaDe(r.turma)) && rsFila(r.turma).indexOf(r) < rsLivres(turmaDe(r.turma))) || r.status === "aguardando" || (r.status === "desistiu" && Number(r.devolver) > 0 && !r.devolvido_em) || (r.status === "reservada" && r.turma && r.turma <= em10); });
  return l.length ? '<section class="card"><h2>Reservas de <em>vaga</em> <small>' + l.length + "</small></h2>" + l.map(rowReserva).join("") + "</section>" : "";
}
function rsMsgs(r) {
  var n = first(r.nome), T = turmaDe(r.turma), oi = "Oi" + (n ? ", " + n : "") + "!", sinal = Number(r.valor) || 0, mes = r.turma ? MESN[+r.turma.slice(5, 7) - 1] : "", nova = T && T.pg === "nova";
  var pz = r.prazo ? rsPrazoTxt(r) : "[dia e hora]";
  var abre = T ? fmtD(T.abre) : "", pr = nova ? "R$ 500 no 1º mês e R$ 650 nos meses 2 e 3" : "R$ 450 no 1º mês e R$ 600 nos meses 2 e 3";
  return {
    lista: oi + " Coloquei você na lista da turma de " + mes + " ✅\n\n" + (T && T.abre > tI() ? "As reservas abrem em " + abre + ", e quem está na lista é chamado primeiro, na ordem de chegada." : "A turma está cheia no momento. Se abrir uma vaga, quem está na lista é chamado primeiro, na ordem de chegada.") + "\n\nEntrar na lista não tem custo e ainda não garante a vaga: ela é confirmada com o termo assinado e o sinal de " + brl(SINAL) + ", descontado da 1ª parcela.\n\nO valor dessa turma é " + pr + ". Te chamo assim que abrir!",
    abriu: oi + " Tenho uma vaga para você na turma de " + mes + ", que começa em " + (r.turma ? fmtDY(r.turma) : "") + " 🎉\n\nVocê está na lista, então estou te chamando antes de divulgar. O valor é " + pr + ", e a reserva é feita com um sinal de " + brl(SINAL) + ", descontado da 1ª parcela.\n\nAinda faz sentido para você? Se sim, eu separo a vaga por 48 horas e te mando o termo.",
    fechou: sinal ? oi + " Que bom ter você! 🚀\n\nPara garantir a sua vaga na turma de " + mes + ", que começa em " + fmtDY(r.turma) + ", faltam dois passos:\n1. Assinar o termo de reserva, que te mando aqui\n2. Fazer o Pix do sinal de " + brl(sinal) + "\n\nO sinal é descontado da 1ª parcela, e o valor do plano fica garantido: " + (nova ? "R$ 500 no 1º mês e R$ 650 nos meses 2 e 3" : "R$ 450 no 1º mês e R$ 600 nos meses 2 e 3") + ".\n\nConsigo segurar a vaga até " + pz + ". Depois disso, preciso liberar para a próxima pessoa. Posso te mandar o termo agora?"
      : oi + " Que bom ter você! 🚀\n\nPara garantir a sua vaga, faltam dois passos:\n1. Assinar o contrato, que te mando aqui\n2. Fazer o Pix da 1ª parcela\n\nConsigo segurar a vaga até " + pz + ". Depois disso, preciso liberar para a próxima pessoa. Posso te mandar o contrato agora?",
    lembra: oi + " Passando para lembrar da sua vaga na mentoria. Ela está separada para você até " + pz + ".\n\nFalta só " + ([r.contrato_em ? "" : sinal ? "assinar o termo" : "assinar o contrato", r.pago_em ? "" : sinal ? "fazer o Pix do sinal" : "fazer o Pix da 1ª parcela"].filter(Boolean).join(" e ") || "confirmar") + ". Ficou alguma dúvida que eu possa resolver?",
    venceu: oi + " O prazo da sua vaga terminou, então liberei para a próxima pessoa da lista.\n\nSem problema nenhum! Se ainda quiser entrar, me chama que eu vejo se há vaga ou te aviso quando a próxima turma abrir.",
    garantida: oi + " Tudo certo: recebi o termo assinado e o sinal. A sua vaga na turma de " + mes + " está garantida ✅\n\nInício: " + (r.turma ? fmtDY(r.turma) : "") + "\nAntes disso, te mando o contrato completo e a gente combina o dia e o horário das sessões. Até lá!",
    contrato: oi + " A turma de " + mes + " está chegando: começamos em " + (r.turma ? fmtDY(r.turma) : "") + ".\n\nSegue o contrato completo da mentoria. Para começar, falta assinar e fazer o Pix do restante da 1ª parcela: " + brl((nova ? 500 : 450) - sinal) + " (já com o sinal de " + brl(sinal) + " descontado).\n\nQual dia e horário ficam melhores para as suas sessões?",
    desistiu: oi + " Tudo bem, obrigado por me avisar. " + (Number(r.devolver) > 0 ? "Vou te devolver " + brl(r.devolver) + " por Pix até " + fmtD(r.devolver_ate) + ", como está no termo. Me confirma a sua chave?" : "Sua reserva está cancelada.") + "\n\nQuando fizer sentido, as portas estão abertas!"
  };
}
function rsPagina(r) {
  if (r.status === "lista") return rsAberta(turmaDe(r.turma)) ? ["abriu"] : ["lista"];
  if (r.status === "desistiu") return ["desistiu"]; if (r.status === "expirada" || rsVencida(r)) return ["venceu"]; if (r.status === "reservada") return Number(r.valor) ? ["contrato", "garantida"] : []; return ["fechou", "lembra"];
}
var RS_T = { lista: "Entrou na lista", abriu: "Reservas abertas", fechou: "Segurar a vaga (48 h)", lembra: "Lembrete do prazo", venceu: "Prazo venceu", garantida: "Vaga garantida", contrato: "Contrato completo e 1ª parcela", desistiu: "Desistência" };
function rsSalva(r, d, msg) { Object.assign(r, d); saveCache(); render(); return grava({ t: "update", col: "reservas", id: r.id, data: d }).then(function (x) { if (!x.ok) { toast("Não salvou. Tente de novo."); load(); } else if (msg) toast(msg); }); }
function openRsMsg(r) {
  var m = rsMsgs(r), l = rsPagina(r); if (!l.length) { toast("Vaga combinada: sem mensagem pronta"); return; }
  sheet('<h2>Mensagem · ' + esc(first(r.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>' + l.map(function (k) { return '<p style="margin:14px 0 6px"><b>' + RS_T[k] + '</b></p><p class="sub" style="white-space:pre-line">' + esc(m[k]) + '</p><button class="sm p" data-rscopy="' + k + '" data-id="' + r.id + '">Copiar</button>' + (k === "fechou" || k === "contrato" ? docBotaoModelo(k === "contrato" || !r.turma ? "modelo_contrato" : "modelo_termo") : ""); }).join(""));
}
function openReserva(r) {
  var hj = tI(), ops = TURMAS.filter(function (t) { return t.ini >= hj || (r && r.turma === t.ini); });
  sheet('<h2>' + (r ? "Reserva · " + esc(first(r.nome)) : "Nova reserva") + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-rs"><div class="f"><label for="rs-n">Nome</label><input id="rs-n" required value="' + esc(r ? r.nome : "") + '"></div><div class="f2"><div class="f"><label for="rs-h">Instagram</label><input id="rs-h" placeholder="@perfil" value="' + esc(r && r.handle || "") + '"></div><div class="f"><label for="rs-w">WhatsApp</label><input id="rs-w" inputmode="tel" value="' + esc(r && r.whatsapp || "") + '"></div></div>' +
    '<div class="f"><label for="rs-t">Quando começa</label><select id="rs-t"' + (r ? " disabled" : "") + '><option value="">Agora (contrato + 1ª parcela)</option>' + ops.map(function (t) { var l = rsLivres(t, r && r.id), fe = t.abre > hj; return '<option value="' + t.ini + '"' + (r && r.turma === t.ini ? " selected" : "") + (!r && (l <= 0 || fe) ? "" : "") + ">" + turmaNome(t.ini) + " · " + fmtDY(t.ini) + (l <= 0 ? " · cheia, só lista" : fe ? " · lista (abre " + fmtD(t.abre) + ")" : " · " + plural(l, "vaga", "vagas")) + "</option>"; }).join("") + "</select></div>" +
    (r ? "" : '<label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" id="rs-f" style="width:22px;min-height:22px"> Vaga já combinada, sem sinal nem prazo</label>') +
    '<div class="f"><label for="rs-o">Anotações</label><textarea id="rs-o">' + esc(r && r.notas || "") + '</textarea></div><p class="sub" id="rs-i"></p><button class="p" type="submit">' + (r ? "Salvar" : "Segurar por 48 horas") + "</button>" +
    (r && r.status !== "lista" ? docsDaReserva(r) : "") + (r && r.status === "reservada" ? '<button type="button" data-rs="desiste" data-id="' + r.id + '">A pessoa desistiu</button><button type="button" data-rs="naoinicia" data-id="' + r.id + '">Eu não vou conseguir iniciar</button>' : "") + (r && r.status === "lista" ? '<button type="button" data-rs="sai" data-id="' + r.id + '">Tirar da lista</button>' : "") + (r && r.status === "aguardando" ? '<button type="button" data-rs="' + (r.pago_em || r.contrato_em ? "desiste" : "libera") + '" data-id="' + r.id + '">A pessoa desistiu</button>' : "") + "</form>");
  function soLista() { var t = turmaDe($("rs-t").value); return !!t && !$("rs-f").checked && !rsAberta(t); }
  function info() { if (r) { $("rs-i").textContent = [r.contrato_em ? "Assinou em " + fmtD(r.contrato_em) : "", r.pago_em ? "Pagou em " + fmtD(r.pago_em) : ""].filter(Boolean).join(" · "); return; } var f = $("rs-f").checked, t = $("rs-t").value; $("f-rs").querySelector("[type=submit]").textContent = f ? "Guardar a vaga" : soLista() ? "Colocar na lista" : "Segurar por 48 horas"; $("rs-i").textContent = f ? "" : soLista() ? "Sem custo e sem garantia de vaga. " + (rsFila(t).length ? plural(rsFila(t).length, "pessoa está", "pessoas estão") + " na frente." : "Será a 1ª pessoa da lista.") : t ? "Sinal de " + brl(SINAL) + ", descontado da 1ª parcela." : "Sem sinal: a vaga é garantida com o contrato e a 1ª parcela."; }
  $("f-rs").addEventListener("change", info); info();
  $("f-rs").addEventListener("submit", function (e) {
    e.preventDefault(); var d = { nome: $("rs-n").value.trim(), handle: $("rs-h").value.trim() || null, whatsapp: $("rs-w").value.trim() || null, notas: $("rs-o").value.trim() || null };
    if (r) { closeSheet(); rsSalva(r, d, "Reserva salva"); return; }
    var t = $("rs-t").value || null, fixa = $("rs-f").checked; if (fixa && !t) { toast("Escolha a turma"); return; }
    var li = soLista(), tu = turmaDe(t);
    var row = Object.assign({ id: novoId(), owner: user.id, turma: t, valor: t && !fixa && !li ? SINAL : 0, status: li ? "lista" : fixa ? "reservada" : "aguardando", avisar_em: li && tu.abre > tI() ? tu.abre : null, prazo: fixa || li ? null : new Date(Date.now() + 48 * 36e5).toISOString(), criado_em: new Date().toISOString() }, d);
    D.reservas.push(row); saveCache(); closeSheet(); render();
    grava({ t: "insert", col: "reservas", data: row }).then(function (x) { if (!x.ok) { toast("Não salvou. Tente de novo."); load(); return; } toast(li ? "Entrou na lista" : fixa ? "Vaga guardada" : "Vaga segura por 48 horas"); if (!fixa) openRsMsg(row); });
  });
}
function rsLanca(r, tipo, valor, desc) { return ctNovo("gastos", { tipo: tipo, descricao: desc, valor: valor, data: tI(), categoria: "Reservas", uso: "trabalho" }); }
function rsAcao(a, r) {
  if (a === "nova") { openReserva(null); return; } if (!r) return;
  if (a === "libera" && r.pago_em && Number(r.valor)) a = "desiste"; /* já pagou: devolve antes de liberar */
  if (a === "msg") openRsMsg(r);
  else if (a === "sai") { closeSheet(); rsSalva(r, { status: "expirada" }, "Saiu da lista"); }
  else if (a === "segura") rsSalva(r, { status: "aguardando", valor: SINAL, prazo: new Date(Date.now() + 48 * 36e5).toISOString(), avisado: false, avisar_em: null }, "Vaga segura por 48 horas").then(function () { openRsMsg(r); });
  else if (a === "mais") rsSalva(r, { prazo: new Date(Date.now() + 24 * 36e5).toISOString(), avisado: false }, "Mais 24 horas");
  else if (a === "libera") { closeSheet(); rsSalva(r, { status: "expirada" }, "Vaga liberada").then(function () { openRsMsg(r); }); }
  else if (a === "contrato" || a === "pago") {
    var d = {}; d[a === "pago" ? "pago_em" : "contrato_em"] = tI(); var ok = a === "pago" ? r.contrato_em : r.pago_em; if (ok) d.status = "reservada";
    if (a === "pago" && Number(r.valor)) rsLanca(r, "entrada", Number(r.valor), "Sinal da reserva · " + r.nome);
    rsSalva(r, d, ok ? "Vaga garantida ✅" : a === "pago" ? "Pagamento registrado. Falta assinar." : "Assinatura registrada. Falta pagar."); 
  }
  else if (a === "desiste" || a === "naoinicia") {
    var pago = r.pago_em ? Number(r.valor) : 0, em7 = a === "naoinicia" || !r.contrato_em || diff(r.contrato_em, tI()) <= 7, dv = em7 ? pago : pago / 2;
    if (!confirm((a === "desiste" ? first(r.nome) + " desistiu" : "Você não vai iniciar") + (pago ? "? Devolver " + brl(dv) + (em7 ? " (100% do sinal)" : " (50% do sinal)") + " até " + fmtD(uteis(tI(), 5)) + "." : "? A vaga será liberada."))) return;
    closeSheet(); rsSalva(r, { status: "desistiu", devolver: dv, devolver_ate: dv ? uteis(tI(), 5) : null }, "Vaga liberada").then(function () { openRsMsg(r); });
  }
  else if (a === "devolvi") { rsLanca(r, "saida", Number(r.devolver), "Devolução do sinal · " + r.nome); rsSalva(r, { devolvido_em: tI() }, "Devolução registrada"); }
  else if (a === "cliente") openCliente(null, "novo", { nome: r.nome, handle: r.handle, whatsapp: r.whatsapp, notas: r.notas, _rs: r });
}
/* ---------- contratos e documentos (28/12/2026) ----------
   Arquivos no bucket privado "documentos" (<uid>/<id>.<ext>): modelos em branco (contrato e termo) e os assinados de cada cliente ou reserva. */
var DOC_T = { modelo_contrato: "Contrato da mentoria", modelo_termo: "Termo de reserva de vaga", contrato: "Contrato", termo: "Termo de reserva", outro: "Documento" }, DOCF = {};
function docModelo(t) { return D.documentos.filter(function (d) { return d.tipo === t; }).pop(); }
function rowDoc(d) { return '<div class="row"><div class="m" data-doc="ver" data-id="' + d.id + '" style="cursor:pointer"><b>' + esc(DOC_T[d.tipo]) + "</b><p>" + esc(d.nome) + " · " + fmtDY(dLocal(d.criado_em)) + '</p></div><div class="e"><button class="sm" data-doc="ver" data-id="' + d.id + '">Abrir</button></div></div>'; }
function cardDocs(c) {
  var l = D.documentos.filter(function (d) { return d.cliente_id === c.id; });
  return '<section class="card"><h2>Contratos e <em>documentos</em> <button class="sm" data-doc="novo" data-c="' + c.id + '">+ Anexar</button></h2>' + (l.length ? l.map(rowDoc).join("") : '<p class="sub">Guarde aqui o contrato assinado de ' + esc(first(c.nome)) + ". Fica só no seu banco privado.</p>") + "</section>";
}
function cardModelos() {
  return '<section class="card"><h2>Modelos de <em>contrato</em></h2><p class="sub" style="margin-top:0">Os arquivos em branco, prontos para enviar.</p>' + ["modelo_contrato", "modelo_termo"].map(function (t) {
    var d = docModelo(t);
    return '<div class="row"><div class="m"><b>' + DOC_T[t] + "</b><p>" + (d ? esc(d.nome) + " · " + fmtDY(dLocal(d.criado_em)) : "Ainda sem arquivo") + '</p></div><div class="e" style="flex-direction:row;flex-wrap:nowrap">' + (d ? '<button class="sm p" data-doc="envia" data-id="' + d.id + '">Enviar</button><button class="sm" data-doc="modelo" data-t="' + t + '">Trocar</button>' : '<button class="sm p" data-doc="modelo" data-t="' + t + '">+ PDF</button>') + "</div></div>";
  }).join("") + "</section>";
}
function docBotaoModelo(t) { var d = docModelo(t); return d ? ' <button class="sm" data-doc="envia" data-id="' + d.id + '">Enviar ' + (t === "modelo_termo" ? "o termo" : "o contrato") + " (PDF)</button>" : '<p class="sub" style="margin-top:8px">Coloque o PDF em Mensagens › Modelos de contrato para enviar daqui.</p>'; }
function docsDaReserva(r) { var l = D.documentos.filter(function (d) { return d.reserva_id === r.id; }); return l.map(rowDoc).join("") + '<button type="button" data-doc="reserva" data-id="' + r.id + '">' + (l.length ? "Anexar outro documento" : "Anexar " + (r.turma ? "o termo" : "o contrato") + " assinado") + "</button>"; }
function docEscolhe(row, antes) {
  if (precisaRede()) return;
  var inp = document.createElement("input"); inp.type = "file"; inp.accept = /^modelo/.test(row.tipo) ? "application/pdf" : "application/pdf,image/jpeg,image/png,image/webp"; docEscolhe.i = inp;
  inp.addEventListener("change", function () {
    var f = inp.files[0]; if (!f) return; var ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[f.type];
    if (!ext || (/^modelo/.test(row.tipo) && ext !== "pdf")) { toast(/^modelo/.test(row.tipo) ? "O modelo precisa ser um PDF" : "Use um PDF ou uma imagem"); return; } if (f.size > 10485760) { toast("O arquivo passa de 10 MB"); return; }
    var id = novoId(), arq = user.id + "/" + id + "." + ext, d = Object.assign({ id: id, owner: user.id, nome: f.name.slice(0, 120), arquivo: arq, criado_em: new Date().toISOString() }, row); toast("Enviando o arquivo…");
    sb.storage.from("documentos").upload(arq, f, { contentType: f.type }).then(function (r) {
      if (r.error) { toast("Não enviou. Tente de novo."); return; }
      return sb.from("documentos").insert(d).then(function (x) {
        if (x.error) { sb.storage.from("documentos").remove([arq]); toast("Não salvou. Tente de novo."); return; }
        D.documentos.push(d); if (antes) docApaga(antes, true); saveCache(); render();
        if (row.reserva_id) { var rr = find("reservas", row.reserva_id); if (rr) openReserva(rr); } else if (det) openDetalhe(det, true);
        toast("Arquivo guardado");
      });
    }).catch(function () { toast("Não enviou. Tente de novo."); });
  });
  inp.click();
}
function docApaga(d, quieto) { return sb.from("documentos").delete().eq("id", d.id).then(function (x) { if (x.error) { if (!quieto) toast("Não apagou. Tente de novo."); return; } sb.storage.from("documentos").remove([d.arquivo]); D.documentos = D.documentos.filter(function (y) { return y.id !== d.id; }); saveCache(); if (!quieto) { closeSheet(); toast("Documento apagado"); } render(); }); }
function docBaixa(d) {
  if (DOCF[d.id]) return Promise.resolve(DOCF[d.id]); if (precisaRede()) return Promise.resolve(null);
  return sb.storage.from("documentos").download(d.arquivo).then(function (r) { if (r.error || !r.data) { toast("Não consegui abrir o arquivo"); return null; } DOCF[d.id] = new File([r.data], d.nome, { type: r.data.type || (/\.pdf$/.test(d.arquivo) ? "application/pdf" : "image/jpeg") }); return DOCF[d.id]; });
}
function docEnvia(d) {
  if (!DOCF[d.id]) toast("Preparando o arquivo…");
  docBaixa(d).then(function (f) {
    if (!f) return;
    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: d.nome }).catch(function (e) { if (e && e.name === "NotAllowedError") toast("Arquivo pronto: toque em Enviar de novo"); });
    else { var a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = d.nome; document.body.appendChild(a); a.click(); a.remove(); toast("Arquivo baixado"); }
  });
}
function docVer(d) {
  sheet('<h2>' + esc(DOC_T[d.tipo]) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">' + esc(d.nome) + " · " + fmtDY(dLocal(d.criado_em)) + '</p><div id="dc-v"><p class="sub">Abrindo…</p></div><button data-doc="envia" data-id="' + d.id + '">Compartilhar</button><button class="danger" data-doc="apaga" data-id="' + d.id + '">Apagar documento</button>');
  docBaixa(d).then(function (f) { var v = $("dc-v"); if (!v) return; if (!f) { v.innerHTML = '<p class="empty">Não consegui abrir o arquivo.</p>'; return; } var u = URL.createObjectURL(f); v.innerHTML = /\.pdf$/.test(d.arquivo) ? '<a class="btn p" href="' + u + '" target="_blank" rel="noopener">Abrir o PDF</a>' : '<img src="' + u + '" alt="Documento" style="width:100%;border-radius:10px">'; });
}
function docAcao(a, ds, el) {
  var d = ds.id && find("documentos", ds.id);
  if (a === "novo") docEscolhe({ tipo: "contrato", cliente_id: ds.c });
  else if (a === "modelo") docEscolhe({ tipo: ds.t }, docModelo(ds.t));
  else if (a === "reserva") { var r = find("reservas", ds.id); if (r) docEscolhe({ tipo: r.turma ? "termo" : "contrato", reserva_id: r.id }); }
  else if (d && a === "ver") docVer(d); else if (d && a === "envia") docEnvia(d);
  else if (d && a === "apaga") { if (precisaRede()) return; if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para apagar"; return; } docApaga(d); }
}
/* ---------- recibos e comprovantes (27/12/2026) ----------
   Comprovante do Pix no bucket privado "comprovantes" (<uid>/<pagamento>-<hora>.<ext>); recibo em PDF feito no aparelho.
   CPF/CNPJ só no banco (clientes.documento, config.recibo), nunca no código. */
function meuRecibo() { return (D.config && D.config.recibo) || {}; }
function pagosAno(a) { return D.pagamentos.filter(function (p) { return p.status === "pago" && (p.pago_em || p.vencimento || "").slice(0, 4) === String(a); }).sort(function (x, y) { return (x.pago_em || x.vencimento) < (y.pago_em || y.vencimento) ? 1 : -1; }); }
function recebidoTrab(a) { return pagosAno(a).reduce(function (t, p) { return t + Number(p.valor); }, 0) + D.gastos.filter(function (g) { return g.tipo === "entrada" && g.uso === "trabalho" && String(g.data).slice(0, 4) === String(a); }).reduce(function (t, g) { return t + Number(g.valor); }, 0); }
function cardRecibos() {
  var a = ui.recAno || today().getFullYear(), ps = pagosAno(a), tot = recebidoTrab(a), lim = Number(meuRecibo().limite) || 40500, pc = tot / lim * 100, falta = ps.filter(function (p) { return !p.comprovante && !p.conferido; }).length;
  var anos = [today().getFullYear() - 1, today().getFullYear()].filter(function (y) { return y === today().getFullYear() || pagosAno(y).length; });
  var h = '<section class="card full"><h2>Recibos e <em>comprovantes</em> <button class="sm" data-rec="dados">Meus dados</button></h2>';
  if (anos.length > 1) h += '<div class="seg">' + anos.map(function (y) { return '<button data-rec="ano" data-ano="' + y + '" aria-pressed="' + (y === a) + '">' + y + "</button>"; }).join("") + "</div>";
  h += '<p class="sub" style="margin:0">Recebido do trabalho em ' + a + '</p><div class="big" style="margin:2px 0 8px">' + brl(tot) + ' <small>de ' + brl(lim) + '</small></div><div class="bar b"><i style="width:' + Math.min(100, pc) + '%"></i></div><p class="sub">' + (pc >= 100 ? '<b style="color:var(--bad)">Passou do limite de referência.</b> Veja como regularizar.' : pc >= 80 ? '<b style="color:var(--orange)">' + Math.round(pc) + "% do limite de referência.</b> Hora de se preparar." : Math.round(pc) + "% do limite de referência (muda em Meus dados).") + "</p>";
  if (!ps.length) return h + '<p class="empty">Nenhum pagamento recebido em ' + a + ".</p></section>";
  h += '<p class="sub" style="margin-top:12px">' + (falta ? '<b style="color:var(--orange)">' + plural(falta, "pagamento sem comprovante", "pagamentos sem comprovante") + "</b>" : "Tudo em dia ✓") + "</p>";
  h += (ui.recTodos ? ps : ps.slice(0, 5)).map(function (p) {
    return '<div class="row"><span class="cd">' + fmtD(p.pago_em || p.vencimento) + '</span><div class="m"><b>' + esc(cname(p.cliente_id)) + " · " + brlc(p.valor) + "</b><p>" + esc(p.descricao || "Pagamento") + (p.recibo_em ? " · recibo feito em " + fmtD(p.recibo_em) : "") + '</p></div><div class="e" style="flex-direction:row;flex-wrap:nowrap;align-items:center">' + (p.conferido && !p.comprovante ? '<span class="chip g">concluído</span>' : "") + '<button class="sm' + (p.comprovante || p.conferido ? "" : " p") + '" data-rec="comp" data-id="' + p.id + '">' + (p.comprovante ? "Ver Pix ✓" : "Anexar Pix") + '</button>' + (p.conferido && !p.comprovante ? "" : '<button class="sm" data-rec="recibo" data-id="' + p.id + '">Recibo</button>') + "</div></div>";
  }).join("");
  if (ps.length > 5) h += '<button class="sm" data-rec="todos" style="margin:8px 8px 0 0">' + (ui.recTodos ? "Mostrar menos" : "Ver todos (" + ps.length + ")") + "</button>";
  return h + '<button data-rec="planilha" style="margin-top:10px">Baixar planilha de ' + a + "</button></section>";
}
function docLimpo(x) { return String(x || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); }
function docFmt(x) { var d = docLimpo(x); return d.length === 11 ? d.replace(/(.{3})(.{3})(.{3})(.{2})/, "$1.$2.$3-$4") : d.length === 14 ? d.replace(/(.{2})(.{3})(.{3})(.{4})(.{2})/, "$1.$2.$3/$4-$5") : x || ""; }
/* CPF (11 números) ou CNPJ (14, com letras desde 2026) */
function docOk(x) {
  var d = docLimpo(x), v = d.split("").map(function (c) { return c.charCodeAt(0) - 48; });
  function dv(n, max) { var t = 0, w = 2; for (var i = n - 1; i >= 0; i--) { t += v[i] * w; w = w === max ? 2 : w + 1; } var m = t % 11; return m < 2 ? 0 : 11 - m; }
  if (/^\d{11}$/.test(d)) return !/^(\d)\1+$/.test(d) && dv(9, 99) === v[9] && dv(10, 99) === v[10];
  if (/^[0-9A-Z]{12}\d{2}$/.test(d)) return !/^(\d)\1+$/.test(d) && dv(12, 9) === v[12] && dv(13, 9) === v[13];
  return false;
}
function extenso(n) {
  var U = "zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove".split(" "), T = "- - vinte trinta quarenta cinquenta sessenta setenta oitenta noventa".split(" "), C = "- cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos".split(" ");
  function ate999(x) { if (x === 100) return "cem"; var p = []; if (x >= 100) p.push(C[Math.floor(x / 100)]); x %= 100; if (x >= 20) { p.push(T[Math.floor(x / 10)]); x %= 10; } if (x) p.push(U[x]); return p.join(" e "); }
  function int(x) { if (!x) return "zero"; var m = Math.floor(x / 1000), z = x % 1000, a = m ? (m === 1 ? "mil" : ate999(m) + " mil") : ""; return a + (z ? (a ? (z <= 100 || z % 100 === 0 ? " e " : " ") : "") + ate999(z) : ""); }
  var ct = Math.round(Number(n) * 100), re = Math.floor(ct / 100), c = ct % 100;
  return (re ? int(re) + (re === 1 ? " real" : " reais") : "") + (c ? (re ? " e " : "") + int(c) + (c === 1 ? " centavo" : " centavos") : "") || "zero reais";
}
function openMeusDados(depois) {
  if (precisaRede()) return; var m = meuRecibo();
  sheet('<h2>Meus <em>dados</em> <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">Saem no recibo. Ficam só no seu banco privado.</p><form id="f-md"><div class="f"><label for="md-n">Nome completo</label><input id="md-n" required value="' + esc(m.nome || "") + '"></div><div class="f2"><div class="f"><label for="md-d">CPF ou CNPJ</label><input id="md-d" required value="' + esc(docFmt(m.doc)) + '"></div><div class="f"><label for="md-c">Cidade</label><input id="md-c" required placeholder="Rio de Janeiro/RJ" value="' + esc(m.cidade || "") + '"></div></div><div class="f"><label for="md-l">Limite de referência por ano (R$)</label><input id="md-l" type="number" min="1" inputmode="numeric" value="' + (Number(m.limite) || 40500) + '"><p class="sub">R$ 40.500 é a metade do teto atual do MEI (R$ 81 mil), usada para o nanoempreendedor. Se a regra de 2027 mudar, troque aqui.</p></div><button class="p" type="submit">Salvar</button></form>');
  $("f-md").addEventListener("submit", function (e) {
    e.preventDefault(); if (!docOk($("md-d").value)) { toast("Confira o CPF ou CNPJ"); return; }
    var d = { nome: $("md-n").value.trim(), doc: docLimpo($("md-d").value), cidade: $("md-c").value.trim(), limite: Number($("md-l").value) || 40500 };
    grava({ t: "update", col: "config", key: "owner", data: { recibo: d } }).then(function (r) { if (!r.ok) { toast("Não salvou. Tente de novo."); return; } if (D.config) D.config.recibo = d; saveCache(); closeSheet(); render(); toast("Dados salvos"); if (depois) depois(); });
  });
}
/* descrição do serviço no recibo, pelo nome da parcela e pelo plano do cliente; dá para editar na hora */
function servicoRecibo(p, c) {
  var d = p.descricao || "", pre = d.split(" · ")[0], t = (d + " " + (c.plano_nome || "")).toLowerCase(), k = d.toLowerCase(), base;
  if (/kit de largada/.test(k)) base = "Kit de Largada para Instagram";
  else if (/m[ií]dia kit/.test(k)) base = "criação de mídia kit para marcas";
  else if (/cobertura/.test(k)) base = "preparação de cobertura de evento para o Instagram";
  else if (/avulsa/.test(k)) base = "sessão avulsa de mentoria de Instagram";
  else if (/continuidade/.test(k)) base = "mentoria de Instagram, plano Continuidade";
  else if (c.servico === "gestao" && c.plano !== "radar") base = "gestão de Instagram" + (c.edicao ? " com edição de vídeos" : "") + (/radar/.test(t) ? " e Radar de Pauta" : "");
  else if (/radar/.test(k)) base = "Radar de Pauta, com notícias e ideias de conteúdo";
  else if (/trimestral/.test(k)) base = "mentoria de Instagram, plano Intensiva Trimestral";
  else if (/mensal/.test(k)) base = "mentoria de Instagram, Pacote Mensal";
  else if (c.servico === "mentoria") base = "mentoria de Instagram" + (c.plano_nome ? ", " + c.plano_nome : "");
  else return d || c.plano_nome || "serviços de marketing digital";
  var m = d.match(/(?:m[eê]s|parcela)\s*(\d+)(?:\s*\/\s*(\d+))?/i);
  if (m) { var tot = Number(m[2]) || D.pagamentos.filter(function (x) { return x.cliente_id === p.cliente_id && (x.descricao || "").split(" · ")[0] === pre && x.vencimento >= (c.inicio || "0"); }).length; base += ", " + (/^p/i.test(m[0]) ? "parcela " : "mês ") + m[1] + (tot >= Number(m[1]) && tot > 1 ? " de " + tot : ""); }
  return base;
}
function openRecibo(p) {
  var m = meuRecibo(); if (!m.doc || !m.nome) { toast("Primeiro, preencha os seus dados"); openMeusDados(function () { openRecibo(p); }); return; }
  var c = find("clientes", p.cliente_id) || {}, pdf = null, vez = 0;
  sheet('<h2>Recibo · ' + esc(first(c.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-rb"><div class="f"><label for="rb-n">Nome completo ou empresa</label><input id="rb-n" value="' + esc(c.nome_completo || c.nome || "") + '"></div><div class="f"><label for="rb-d">CPF ou CNPJ</label><input id="rb-d" value="' + esc(docFmt(c.documento)) + '" placeholder="Pode deixar em branco"></div><div class="f"><label for="rb-s">Referente a</label><input id="rb-s" maxlength="150" value="' + esc(servicoRecibo(p, c)) + '"></div><img id="rb-img" alt="Prévia do recibo" style="width:100%;border-radius:10px;border:1px solid var(--line);margin:6px 0"><div class="f2"><button class="p" type="submit">Compartilhar</button><button type="button" id="rb-down">Baixar PDF</button></div><p class="sub">Só para você saber: o recibo comprova o pagamento, mas não substitui a nota fiscal quando ela for obrigatória.</p></form>');
  function pinta() { var v = ++vez; pdf = null; desenhaRecibo(p, { nome: $("rb-n").value.trim(), doc: $("rb-d").value.trim(), ref: $("rb-s").value.trim() }).then(function (cv) { if (v !== vez || !$("rb-img")) return; var u = cv.toDataURL("image/jpeg", .92); $("rb-img").src = u; pdf = pdfDeJpeg(u, cv.width, cv.height); }); }
  var t; $("f-rb").addEventListener("input", function () { clearTimeout(t); pdf = null; t = setTimeout(pinta, 250); }); pinta();
  function pronto() {
    var d = $("rb-d").value.trim(); if (d && !docOk(d)) { toast("Confira o CPF ou CNPJ"); return false; } if (!pdf) { toast("Montando o recibo, toque de novo"); return false; }
    var n = $("rb-n").value.trim(), novo = {}; if (c.id && n && n !== (c.nome_completo || c.nome)) novo.nome_completo = n; if (c.id && d && docLimpo(d) !== (c.documento || "")) novo.documento = docLimpo(d);
    if (Object.keys(novo).length) { Object.assign(c, novo); grava({ t: "update", col: "clientes", id: c.id, data: novo }); }
    p.recibo_em = tI(); saveCache(); grava({ t: "update", col: "pagamentos", id: p.id, data: { recibo_em: tI() } }); return true;
  }
  var nomeArq = "Recibo " + first(c.nome || "cliente") + " " + (p.pago_em || p.vencimento) + ".pdf";
  function baixa(f) { var a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = nomeArq; document.body.appendChild(a); a.click(); a.remove(); toast("Recibo baixado"); }
  $("rb-down").addEventListener("click", function () { if (pronto()) { baixa(pdf); render(); } });
  $("f-rb").addEventListener("submit", function (e) { e.preventDefault(); if (!pronto()) return; var f = new File([pdf], nomeArq, { type: "application/pdf" }); if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: nomeArq }).catch(function () {}); else baixa(pdf); render(); });
}
function desenhaRecibo(p, o) {
  var W = 1240, H = 1000, M = 90, m = meuRecibo(), F = '"Barlow Condensed","Arial Narrow",sans-serif', S = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif', dt = p.pago_em || p.vencimento;
  var ft = document.fonts ? document.fonts.load('700 40px "Barlow Condensed"').catch(function () {}) : Promise.resolve();
  return Promise.all([ft, carregaImg("icons/gb3-192.png")]).then(function (r) {
    var cv = document.createElement("canvas"); cv.width = W; cv.height = H; var x = cv.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.fillStyle = "#3B82F6"; x.fillRect(0, 0, W, 14);
    if (r[1]) x.drawImage(r[1], M, 62, 92, 92);
    x.fillStyle = "#12120F"; x.font = "700 84px " + F; x.fillText("Recibo", M + 118, 136);
    x.textAlign = "right"; x.font = "700 76px " + F; x.fillStyle = "#1D4ED8"; x.fillText(Number(p.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }), W - M, 124);
    x.font = "400 24px " + S; x.fillStyle = "#6B6B63"; x.fillText("Nº " + String(dt).replace(/-/g, "") + "-" + String(p.id).slice(0, 4).toUpperCase(), W - M, 162); x.textAlign = "left";
    x.fillStyle = "#DDDDD5"; x.fillRect(M, 204, W - 2 * M, 2);
    var doc = o.doc ? ", " + (docLimpo(o.doc).length === 14 ? "CNPJ" : "CPF") + " " + docFmt(o.doc) : "";
    var txt = "Recebi de " + (o.nome || "—") + doc + ", a quantia de " + Number(p.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\s/g, "\u00a0") + " (" + extenso(p.valor) + "), referente a " + (o.ref || "serviços prestados") + ", paga por Pix em " + fmtDY(dt) + ".";
    x.fillStyle = "#1B1B18"; x.font = "400 34px " + S; var y = 282, li = "";
    txt.split(" ").forEach(function (w) { var t = li ? li + " " + w : w; if (x.measureText(t).width > W - 2 * M && li) { x.fillText(li, M, y); y += 54; li = w; } else li = t; }); x.fillText(li, M, y);
    y = Math.max(y + 100, 620); x.font = "400 30px " + S; x.fillText(m.cidade + ", " + parse(tI()).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) + ".", M, y);
    x.fillStyle = "#1B1B18"; x.fillRect(M, 800, 560, 2); x.font = "600 30px " + S; x.fillText(m.nome, M, 844);
    x.fillStyle = "#6B6B63"; x.font = "400 25px " + S; x.fillText((docLimpo(m.doc).length === 14 ? "CNPJ " : "CPF ") + docFmt(m.doc) + " · gbocriativo", M, 882);
    return cv;
  });
}
/* PDF de uma página com a imagem do recibo, sem biblioteca */
function pdfDeJpeg(url, w, h) {
  var bin = atob(url.split(",")[1]), img = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);
  var PW = 595, PH = Math.round(PW * h / w), enc = new TextEncoder(), partes = [], pos = 0, off = [];
  function poe(x) { var b = typeof x === "string" ? enc.encode(x) : x; partes.push(b); pos += b.length; }
  function obj(n, t) { off[n] = pos; poe(n + " 0 obj\n" + t + "\nendobj\n"); }
  poe("%PDF-1.4\n"); obj(1, "<</Type/Catalog/Pages 2 0 R>>"); obj(2, "<</Type/Pages/Kids[3 0 R]/Count 1>>");
  obj(3, "<</Type/Page/Parent 2 0 R/MediaBox[0 0 " + PW + " " + PH + "]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>");
  off[4] = pos; poe("4 0 obj\n<</Type/XObject/Subtype/Image/Width " + w + "/Height " + h + "/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length " + img.length + ">>\nstream\n"); poe(img); poe("\nendstream\nendobj\n");
  var ct = "q " + PW + " 0 0 " + PH + " 0 0 cm /I Do Q"; obj(5, "<</Length " + ct.length + ">>\nstream\n" + ct + "\nendstream");
  var x0 = pos; poe("xref\n0 6\n0000000000 65535 f \n" + [1, 2, 3, 4, 5].map(function (n) { return ("0000000000" + off[n]).slice(-10) + " 00000 n \n"; }).join("") + "trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n" + x0 + "\n%%EOF");
  return new Blob(partes, { type: "application/pdf" });
}
function escolheComprovante(p) {
  if (precisaRede()) return;
  var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/jpeg,image/png,image/webp,application/pdf"; escolheComprovante.i = inp;
  inp.addEventListener("change", function () {
    var f = inp.files[0]; if (!f) return; var ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[f.type];
    if (!ext) { toast("Use uma imagem ou um PDF"); return; } if (f.size > 10485760) { toast("O arquivo passa de 10 MB"); return; }
    toast("Enviando o comprovante…"); var antes = p.comprovante, novo = user.id + "/" + p.id + "-" + Date.now() + "." + ext;
    sb.storage.from("comprovantes").upload(novo, f, { contentType: f.type }).then(function (r) {
      if (r.error) { toast("Não enviou. Tente de novo."); return; }
      return sb.from("pagamentos").update({ comprovante: novo }).eq("id", p.id).then(function (x) {
        if (x.error) { sb.storage.from("comprovantes").remove([novo]); toast("Não salvou. Tente de novo."); return; }
        if (antes) sb.storage.from("comprovantes").remove([antes]);
        var y = find("pagamentos", p.id); if (y) y.comprovante = novo; saveCache(); closeSheet(); render(); toast("Comprovante guardado");
      });
    }).catch(function () { toast("Não enviou. Tente de novo."); });
  });
  inp.click();
}
function verComprovante(p) {
  if (precisaRede()) return;
  sheet('<h2>Comprovante · ' + esc(first(cname(p.cliente_id))) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">' + brlc(p.valor) + " · pago em " + fmtDY(p.pago_em || p.vencimento) + '</p><div id="cp-v"><p class="sub">Abrindo…</p></div><button data-rec="trocar" data-id="' + p.id + '">Trocar arquivo</button>');
  sb.storage.from("comprovantes").download(p.comprovante).then(function (r) {
    var v = $("cp-v"); if (!v) return; if (r.error || !r.data) { v.innerHTML = '<p class="empty">Não consegui abrir o arquivo.</p>'; return; }
    var u = URL.createObjectURL(r.data); v.innerHTML = /\.pdf$/.test(p.comprovante) ? '<a class="btn p" href="' + u + '" target="_blank" rel="noopener">Abrir o PDF</a>' : '<img src="' + u + '" alt="Comprovante do Pix" style="width:100%;border-radius:10px">';
  });
}
/* planilha do ano (CSV que abre no Excel): entradas e gastos de trabalho, mês a mês */
function planilhaAno(a) {
  function q(x) { x = String(x == null ? "" : x); if (/^[=+@]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; }
  function vlr(n) { return Number(n).toFixed(2).replace(".", ","); }
  var L = pagosAno(a).map(function (p) { var c = find("clientes", p.cliente_id) || {}; return [p.pago_em || p.vencimento, "Entrada", c.nome_completo || c.nome || "", docFmt(c.documento), p.descricao || "Pagamento", vlr(p.valor), p.comprovante ? "sim" : "não"]; })
    .concat(D.gastos.filter(function (g) { return g.uso === "trabalho" && String(g.data).slice(0, 4) === String(a); }).map(function (g) { return [g.data, g.tipo === "entrada" ? "Entrada" : "Gasto", "", "", (g.descricao || "") + (g.categoria ? " (" + g.categoria + ")" : ""), vlr(g.valor), ""]; }))
    .sort(function (x, y) { return x[0] < y[0] ? -1 : 1; });
  var t = "\ufeff" + [["Data", "Mês", "Tipo", "De quem", "CPF ou CNPJ", "Descrição", "Valor (R$)", "Comprovante"]].concat(L.map(function (l) { return [fmtDY(l[0]), l[0].slice(5, 7) + "/" + l[0].slice(0, 4)].concat(l.slice(1)); })).map(function (l) { return l.map(q).join(";"); }).join("\r\n");
  var e = document.createElement("a"); e.href = URL.createObjectURL(new Blob([t], { type: "text/csv" })); e.download = "gbocriativo-recebimentos-" + a + ".csv"; document.body.appendChild(e); e.click(); e.remove(); toast("Planilha baixada");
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
  else if (k === "kit") { r.plano_nome = "Kit de Largada"; r.servico = "mentoria"; r.fim = iso(addDays(parse(ini), 30)); r.sessoes = 0; r.valor_mensal = 0; P.push([300, v1, "Kit de Largada"]); }
  /* serviços de 26/12/2026: continuidade (fora do site), mídia kit e preparação de cobertura */
  else if (k === "continuidade") { var nc = Math.max(1, Number(f.cmeses) || 1); r.plano_nome = "Continuidade"; r.servico = "mentoria"; r.fim = addMonths(ini, nc); r.sessoes = 2 * nc; r.valor_mensal = 400; for (var u = 0; u < nc; u++) P.push([400, addMonths(v1, u), "Continuidade · mês " + (u + 1)]); }
  else if (k === "midiakit") { r.plano_nome = "Mídia kit"; r.servico = "mentoria"; r.fim = iso(addDays(parse(ini), 7)); r.sessoes = 0; r.valor_mensal = 0; P.push([150, v1, "Mídia kit"]); }
  else if (k === "cobertura") { r.plano_nome = "Cobertura de evento"; r.servico = "mentoria"; r.fim = addMonths(ini, 3); r.sessoes = 1; r.valor_mensal = 0; P.push([350, v1, "Cobertura de evento"]); }
  else if (k === "radar") { var comp = f.radar !== "semanal", vr = comp ? 160 : 100, nr = "Radar de Pauta " + (comp ? "Completo" : "Semanal"); r.plano_nome = nr; r.servico = "gestao"; r.fim = addMonths(ini, 3); r.sessoes = 0; r.valor_mensal = vr; for (var q = 0; q < 3; q++) P.push([vr, addMonths(v1, q), nr + " · mês " + (q + 1)]); }
  else if (k === "mensal") { r.plano_nome = "Pacote Mensal" + (ed ? " + edição" : ""); r.servico = "mentoria"; r.fim = addMonths(ini, 1); r.sessoes = 4; r.valor_mensal = 660 + (ed ? 600 : 0); P.push([660 + (ed ? 600 : 0), v1, "Pacote Mensal" + (ed ? " + edição de Reels" : "")]); }
  else if (k === "trimestral") {
    r.plano_nome = "Intensiva Trimestral" + (ed ? " + edição" : ""); r.servico = "mentoria"; r.fim = addMonths(ini, 3); r.sessoes = 12;
    /* tabelas: atual e nova (próxima turma, quando esgotar) */
    var TB = { parcelado: [450, 600, 600], avista: 1535, nova: [500, 650, 650], novaav: 1675 }, pg = TB[f.pagamento] ? f.pagamento : "parcelado", tv = TB[pg];
    var tn = /^nova/.test(pg) ? " · nova tabela" : ""; r.plano_nome += tn;
    if (typeof tv === "number") { r.valor_mensal = Math.round(tv / 3) + (ed ? 540 : 0); P.push([tv, v1, "Intensiva Trimestral" + tn + " · à vista no Pix"]); if (ed) for (var i = 0; i < 3; i++) P.push([540, addMonths(v1, i), "Edição de Reels · mês " + (i + 1)]); }
    else { r.valor_mensal = Math.round((tv[0] + tv[1] + tv[2]) / 3) + (ed ? 540 : 0); tv.forEach(function (v, i) { P.push([v + (ed ? 540 : 0), addMonths(v1, i), "Intensiva Trimestral" + tn + " · mês " + (i + 1) + (ed ? " + edição" : "")]); }); }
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
/* ---------- colar a lista do Muse (22/12/2026) ---------- */
var MOD_MUSE = [["corrida", "corrida"], ["maratona", "corrida"], ["futebol americano", "futebol americano"], ["futebol", "futebol"], ["tênis", "tênis"], ["tenis", "tênis"], ["basquete", "basquete"], ["surf", "surf"], ["mma", "luta"], ["ufc", "luta"], ["boxe", "luta"], ["jiu", "luta"], ["judô", "luta"], ["judo", "luta"], ["luta", "luta"], ["política", "política"], ["politica", "política"], ["economia", "economia"], ["cultura", "cultura"], ["entretenimento", "entretenimento"], ["cidade", "cidade"]];
function leMuse(txt) {
  var sec = "", out = [], cur = null;
  String(txt || "").split(/\r?\n/).forEach(function (ln) {
    var l = ln.trim(); if (!l) return;
    var m = l.match(/@([A-Za-z0-9._]{2,30})/);
    if (!m) {
      var h = normT(l);
      if (l.length < 70 && /respond/.test(h)) { sec = "resp"; cur = null; return; }
      if (l.length < 70 && /(abordad|enviad|1a mensage|primeira mensage)/.test(h)) { sec = "abord"; cur = null; return; }
      if (l.length < 70 && /(numeros|lembrete|encerrad)/.test(h) && !cur) { sec = "outro"; return; }
      if (cur) cur.txt += " · " + l;
      return;
    }
    if (sec === "outro") return;
    cur = { handle: "@" + m[1].replace(/\.$/, ""), txt: l, sec: sec }; out.push(cur);
  });
  var vistos = {};
  return out.filter(function (o) { var k = o.handle.toLowerCase(); if (vistos[k]) return false; vistos[k] = 1; return true; }).map(function (o) {
    var t = o.txt, n = normT(t), resto = t.replace(/^[\s\d.)•*\-–—]+/, "").replace(o.handle, " ").replace(/@/g, "").replace(/respond\w*\s*:?\s*["“][^"”]*["”]?/gi, " ").replace(/["“][^"”]*["”]/g, " ");
    var nome = "";
    resto.split(/\s*[·|,;–—:]\s*|\s+-\s+|\(|\)/).some(function (s) { s = s.replace(/^\W+|\W+$/g, "").trim(); var ns = normT(s); if (s.length >= 3 && s.length <= 40 && /[A-Za-zÀ-ú]/.test(s) && !/^(nome|lado|potencial|alto|medio|sinais|respondeu|modalidade|editoria)\b/.test(ns) && !/\d{2,}/.test(s)) { nome = s; return true; } return false; });
    var pot = /\balto\b/.test(n) ? "alto" : /\bmedio\b/.test(n) ? "medio" : null;
    var mod = null; MOD_MUSE.some(function (x) { if (n.indexOf(normT(x[0])) >= 0) { mod = x[1]; return true; } return false; });
    var lado = /lado b\b/.test(n) ? "B" : /lado a\b/.test(n) ? "A" : "";
    if (lado === "B") mod = (/\bex[- ]?(atleta|jogador)/.test(n) ? "ex-atleta" : "atleta") + (mod ? " · " + mod : "");
    var sin = t.match(/sinais?\s*:?\s*\(?([a-f](?:\s*[,e/ ]\s*[a-f])*)\)?/i);
    var resp = t.match(/respond\w*\s*:?\s*["“]?([^"”·|]{3,120})/i);
    var tipo = o.sec || (/respond/.test(n) ? "resp" : "abord");
    var hN = o.handle.toLowerCase().replace(/^@/, "");
    var ja = D.prospects.filter(function (x) { return String(x.handle || "").toLowerCase().replace(/^@/, "").trim() === hN; })[0] || null;
    return { handle: o.handle, nome: (ja && ja.nome) || nome || o.handle.replace(/^@/, ""), potencial: pot, modalidade: mod, lado: lado, sinais: sin ? sin[1].replace(/\s+/g, "") : "", resposta: tipo === "resp" && resp ? resp[1].trim() : "", tipo: tipo, ja: ja };
  });
}
function openMuse() {
  closeSheet();
  var lista = [];
  var sh = sheet('<h2>Colar lista do <em>Muse</em> <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">Cole o resumo do dia que o Muse mandou. O app acha cada @ e separa quem respondeu de quem só foi abordado. Confira antes de salvar.</p><div class="f"><label for="mu-txt">Resumo do Muse</label><textarea id="mu-txt" rows="7" placeholder="QUEM RESPONDEU&#10;@fulano · Fulano Silva · lado B · ex-atleta · futebol · potencial alto · respondeu: &quot;quero saber mais&quot;&#10;&#10;ABORDADOS HOJE&#10;@ciclano · Ciclano · lado A · tênis · médio · sinais a, b"></textarea></div><button class="p" id="mu-ler" style="width:100%">Ler a lista</button><div id="mu-res"></div>');
  function desenha() {
    var nr = lista.filter(function (x) { return x.tipo === "resp"; }).length, na = lista.filter(function (x) { return x.tipo === "abord"; }).length;
    $("mu-res").innerHTML = !lista.length ? '<p class="empty" style="margin-top:12px">Não achei nenhum @ no texto.</p>' :
      '<section class="card" style="margin-top:12px"><h2>Encontrei <em>' + lista.length + '</em> <small>' + nr + " responderam · " + na + ' abordados</small></h2>' + lista.map(function (x, i) {
        return '<div class="row"><div class="m"><b>' + esc(x.nome) + '</b><small>' + esc([x.handle, x.lado && "lado " + x.lado, x.modalidade, x.potencial && "potencial " + (x.potencial === "medio" ? "médio" : x.potencial), x.sinais && "sinais " + x.sinais].filter(Boolean).join(" · ")) + (x.resposta ? "<br>“" + esc(x.resposta) + "”" : "") + (x.ja ? '<br><span class="pill">já no app · ' + esc(x.ja.etapa) + "</span>" : "") + '</small></div><select data-mui="' + i + '" aria-label="O que fazer com ' + esc(x.nome) + '"><option value="resp"' + (x.tipo === "resp" ? " selected" : "") + '>Respondeu</option><option value="abord"' + (x.tipo === "abord" ? " selected" : "") + (x.ja ? " disabled" : "") + '>Só abordado</option><option value="nada"' + (x.tipo === "abord" && x.ja ? " selected" : "") + ">Ignorar</option></select></div>";
      }).join("") + '<button class="p" id="mu-ok" style="width:100%;margin-top:12px">Salvar no app</button></section>';
    lista.forEach(function (x) { if (x.tipo === "abord" && x.ja) x.tipo = "nada"; });
  }
  $("mu-ler").addEventListener("click", function () { lista = leMuse($("mu-txt").value); desenha(); });
  sh.addEventListener("change", function (e) { var s = e.target.closest("[data-mui]"); if (s) lista[Number(s.dataset.mui)].tipo = s.value; });
  sh.addEventListener("click", function (e) {
    if (!e.target.closest("#mu-ok")) return;
    var t = tI(), ops = [], novos = 0, atual = 0;
    lista.forEach(function (x) {
      if (x.tipo === "nada") return;
      var nota = ["Muse", x.lado && "lado " + x.lado, x.sinais && "sinais " + x.sinais, x.resposta && "respondeu: " + x.resposta].filter(Boolean).join(" · ").slice(0, 300);
      if (x.ja) {
        if (x.tipo !== "resp" || x.ja.respondeu_em) return;
        var up = { etapa: ["indicado", "aquecendo", "abordado"].indexOf(x.ja.etapa) >= 0 ? "conversando" : x.ja.etapa, respondeu_em: t, ultimo_contato: t, retomar_em: t, dm_em: x.ja.dm_em || t };
        if (x.resposta) up.notas = ((x.ja.notas ? x.ja.notas + "\n" : "") + nota).slice(0, 1000);
        ops.push([{ t: "update", col: "prospects", id: x.ja.id, data: up }, function () { Object.assign(x.ja, up); atual++; }]);
        return;
      }
      var d = { id: novoId(), owner: user.id, nome: x.nome, handle: x.handle, etapa: x.tipo === "resp" ? "conversando" : "abordado", origem: "Muse", dm_em: t, ultimo_contato: t, potencial: x.potencial, modalidade: x.modalidade, notas: nota };
      if (x.tipo === "resp") { d.respondeu_em = t; d.retomar_em = t; }
      ops.push([{ t: "insert", col: "prospects", data: d }, function () { D.prospects.unshift(Object.assign({ criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }, d)); novos++; }]);
    });
    if (!ops.length) { toast("Nada para salvar"); return; }
    var erros = 0;
    ops.reduce(function (pr, o) { return pr.then(function () { return grava(o[0]).then(function (r) { if (r.ok) o[1](); else erros++; }); }); }, Promise.resolve()).then(function () {
      saveCache(); closeSheet(); render();
      toast([novos && plural(novos, "contato novo", "contatos novos"), atual && plural(atual, "atualizado", "atualizados"), erros && erros + " com erro"].filter(Boolean).join(" · "));
    });
  });
}
/* ---------- prévia do perfil para a DM (21/12/2026) ---------- */
function openPrevia(p) {
  closeSheet();
  var pv = (p.previa && p.previa.pontos) || [], pn = String(p.nome || "").trim().split(/\s+/)[0] || "";
  var sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet";
  var campos = [0, 1, 2].map(function (i) { var x = pv[i] || {}; return '<div class="f"><label for="pv-t' + i + '">Ponto ' + (i + 1) + ': o que eu vi</label><input id="pv-t' + i + '" maxlength="70" placeholder="' + ["Ex.: Bio não diz o que você cobre", "Ex.: Reels sem gancho nos 2 primeiros segundos", "Ex.: Destaques desatualizados"][i] + '" value="' + esc(x.t || "") + '"></div><div class="f"><label for="pv-m' + i + '">Como eu melhoraria</label><textarea id="pv-m' + i + '" maxlength="150" style="min-height:64px">' + esc(x.m || "") + "</textarea></div>"; }).join("");
  sh.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="sh-t"><h2 id="sh-t">Prévia para ' + esc(pn || "o contato") + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">Escreva 3 pontos do perfil. O app monta uma imagem com a sua marca para mandar junto com a DM. Fica guardada só no app.</p><form id="f-pv">' + campos + '<button class="p" type="submit">Gerar imagem</button></form><div id="pv-out" hidden><img id="pv-img" alt="Prévia gerada" style="width:100%;border-radius:12px;border:1px solid var(--line)"><div class="seg" style="margin-top:10px"><button class="p sm" id="pv-share">Compartilhar</button><button class="sm" id="pv-down">Baixar</button><button class="sm" id="pv-dm">Copiar DM</button></div></div></div>';
  document.body.appendChild(sh);
  var blob = null;
  sh.addEventListener("click", function (e) { if (e.target === sh) sh.remove(); });
  $("f-pv").addEventListener("submit", function (e) {
    e.preventDefault();
    var pts = [0, 1, 2].map(function (i) { return { t: $("pv-t" + i).value.trim(), m: $("pv-m" + i).value.trim() }; }).filter(function (x) { return x.t; });
    if (!pts.length) { toast("Escreva pelo menos 1 ponto"); return; }
    desenhaPrevia(p, pts).then(function (c) {
      c.toBlob(function (b) { blob = b; $("pv-img").src = URL.createObjectURL(b); $("pv-out").hidden = false; $("pv-out").scrollIntoView({ behavior: "smooth", block: "start" }); }, "image/png");
      upd("prospects", p.id, { previa: { pontos: pts, gerada_em: new Date().toISOString() } });
    });
  });
  function nomeArq() { return "previa-" + String(p.handle || p.nome || "perfil").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() + ".png"; }
  function baixa() { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nomeArq(); document.body.appendChild(a); a.click(); a.remove(); }
  $("pv-down").addEventListener("click", function () { if (blob) baixa(); });
  $("pv-share").addEventListener("click", function () {
    if (!blob) return;
    var f = new File([blob], nomeArq(), { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () {}); else { baixa(); toast("Imagem baixada"); }
  });
  $("pv-dm").addEventListener("click", function () { copy("Oi" + (pn ? ", " + pn : "") + "! Dei uma olhada no seu perfil e separei 3 pontos que eu ajustaria. Mandei aí na imagem. Se fizer sentido, te explico com calma como aplicar.", "DM copiada"); });
}
function quebra(ctx, txt, w) {
  var ws = String(txt).split(/\s+/), ls = [], l = "";
  ws.forEach(function (x) { var t = l ? l + " " + x : x; if (ctx.measureText(t).width > w && l) { ls.push(l); l = x; } else l = t; });
  if (l) ls.push(l); return ls;
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function carregaImg(src) { return new Promise(function (ok) { if (!src) return ok(null); var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
function desenhaPrevia(p, pts) {
  var W = 1080, H = 1350, F = '"Barlow Condensed","Arial Narrow",sans-serif', S = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  var fontes = document.fonts ? Promise.all(['700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', 'italic 800 40px "Barlow Condensed"', '700 40px "gbo nome"'].map(function (f) { return document.fonts.load(f); })).catch(function () {}) : Promise.resolve();
  return Promise.all([fontes, carregaImg(p.foto), carregaImg("icons/gb3-192.png")]).then(function (r) {
    var foto = r[1], logo = r[2], c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d"), M = 80;
    x.fillStyle = "#0e0e0c"; x.fillRect(0, 0, W, H);
    var g = x.createRadialGradient(140, -60, 0, 140, -60, 760); g.addColorStop(0, "rgba(59,130,246,.28)"); g.addColorStop(1, "rgba(59,130,246,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // etiqueta
    x.fillStyle = "#3b82f6"; x.fillRect(M, 92, 44, 5);
    if ("letterSpacing" in x) x.letterSpacing = "5px";
    x.font = "700 30px " + F; x.textBaseline = "middle"; x.fillStyle = "#3b82f6"; x.fillText("GBOCRIATIVO", M + 62, 95);
    var lw = x.measureText("GBOCRIATIVO").width; x.fillStyle = "#a9a698"; x.fillText("  /  PRÉVIA DO PERFIL", M + 62 + lw, 95);
    if ("letterSpacing" in x) x.letterSpacing = "0px";
    // pessoa
    var cy = 220, R = 62;
    x.save(); x.beginPath(); x.arc(M + R, cy, R, 0, Math.PI * 2); x.closePath(); x.clip();
    if (foto) { var s = Math.max(2 * R / foto.width, 2 * R / foto.height); x.drawImage(foto, M + R - foto.width * s / 2, cy - foto.height * s / 2, foto.width * s, foto.height * s); }
    else { x.fillStyle = "#1d2a44"; x.fillRect(M, cy - R, 2 * R, 2 * R); x.fillStyle = "#3b82f6"; x.font = "700 56px " + F; x.textAlign = "center"; x.fillText(iniciais(p.nome), M + R, cy + 2); x.textAlign = "left"; }
    x.restore(); x.strokeStyle = "#3b82f6"; x.lineWidth = 4; x.beginPath(); x.arc(M + R, cy, R + 5, 0, Math.PI * 2); x.stroke();
    var tx = M + 2 * R + 34;
    x.fillStyle = "#f4f2ea"; x.font = "800 50px " + S; x.fillText(quebra(x, p.nome || "", W - tx - M)[0] || "", tx, cy - 22);
    if (p.handle) { x.fillStyle = "#a9a698"; x.font = "500 32px " + S; x.fillText("@" + String(p.handle).replace(/^@/, ""), tx, cy + 30); }
    // título
    x.fillStyle = "#f4f2ea"; x.font = "700 76px " + F; x.textBaseline = "alphabetic";
    var tit = pts.length === 1 ? "1 ponto que eu ajustaria" : pts.length + " pontos que eu ajustaria";
    x.fillText(tit.toUpperCase(), M, 410);
    x.fillStyle = "#a9a698"; x.font = "400 32px " + S; x.fillText("no seu Instagram, olhando de fora.", M, 458);
    // cards
    var y = 512, cw = W - 2 * M, gap = 22, disp = H - 160 - y - gap * (pts.length - 1);
    var blocos = pts.map(function (pt) { x.font = "700 36px " + S; var a = quebra(x, pt.t, cw - 170).slice(0, 2); x.font = "400 30px " + S; var b = pt.m ? quebra(x, pt.m, cw - 170).slice(0, 4) : []; return { a: a, b: b, h: 56 + a.length * 46 + (b.length ? 12 + b.length * 40 : 0) }; });
    var tot = blocos.reduce(function (s, b) { return s + b.h; }, 0), esc2 = tot > disp ? disp / tot : 1, extra = tot < disp ? Math.min(40, (disp - tot) / pts.length) : 0;
    blocos.forEach(function (b, i) {
      var h = b.h * esc2 + extra;
      rr(x, M, y, cw, h, 26); x.fillStyle = "#181815"; x.fill(); x.strokeStyle = "#2e2d27"; x.lineWidth = 2; x.stroke();
      x.fillStyle = i === 0 ? "#f08c0e" : "#3b82f6"; x.fillRect(M, y + 26, 5, h - 52);
      x.font = "700 84px " + F; x.fillStyle = i === 0 ? "#f08c0e" : "#3b82f6"; x.textBaseline = "top"; x.fillText("0" + (i + 1), M + 38, y + 24 + extra / 2);
      var ly = y + 30 + extra / 2;
      x.fillStyle = "#f4f2ea"; x.font = "700 36px " + S; b.a.forEach(function (l) { x.fillText(l, M + 150, ly); ly += 46; });
      if (b.b.length) { ly += 12; x.fillStyle = "#c9c7bb"; x.font = "400 30px " + S; b.b.forEach(function (l) { x.fillText(l, M + 150, ly); ly += 40; }); }
      y += h + gap;
    });
    // rodapé
    x.textBaseline = "middle";
    var fy = H - 90;
    x.strokeStyle = "#2e2d27"; x.lineWidth = 2; x.beginPath(); x.moveTo(M, fy - 50); x.lineTo(W - M, fy - 50); x.stroke();
    if (logo) { rr(x, M, fy - 30, 60, 60, 14); x.save(); x.clip(); x.drawImage(logo, M, fy - 30, 60, 60); x.restore(); }
    x.font = '700 40px "gbo nome"'; x.fillStyle = "#f4f2ea"; x.fillText("gbo", M + 78, fy); var w1 = x.measureText("gbo").width; x.fillStyle = "#3b82f6"; x.fillText("criativo", M + 78 + w1, fy);
    x.textAlign = "right"; x.fillStyle = "#f08c0e"; x.font = "600 28px " + S; x.fillText("Quer o resto do diagnóstico? Me responde.", W - M, fy); x.textAlign = "left";
    return c;
  });
}
/* ---------- card de resultado (case) para mandar depois que o contato responde (21/12/2026) ---------- */
function openCase(c) {
  closeSheet();
  var sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet";
  sh.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="sh-t"><h2 id="sh-t">Card de resultado <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">Uma imagem com os números do ciclo de ' + esc(first(c.nome)) + ' para mandar a quem respondeu a DM. <b style="color:var(--paper)">Use só com a autorização do cliente</b>, ou escondendo o nome.</p><form id="f-cs"><div class="f"><label for="cs-n">Nome no card</label><input id="cs-n" value="' + esc(c.nome || "") + '"></div><div class="f"><label for="cs-d">Quem é (aparece embaixo do nome)</label><input id="cs-d" maxlength="60" placeholder="Ex.: Repórter esportivo · TV"></div><label class="ck" style="border:0;padding:4px 0"><input type="checkbox" id="cs-a" style="width:auto;min-height:0"> Esconder o nome (mostra só a descrição)</label><button class="p" type="submit">Gerar imagem</button></form><div id="cs-out" hidden><img id="cs-img" alt="Card gerado" style="width:100%;border-radius:12px;border:1px solid var(--line)"><div class="seg" style="margin-top:10px"><button class="p sm" id="cs-share">Compartilhar</button><button class="sm" id="cs-down">Baixar</button></div></div></div>';
  document.body.appendChild(sh);
  var blob = null;
  sh.addEventListener("click", function (e) { if (e.target === sh) sh.remove(); });
  $("f-cs").addEventListener("submit", function (e) {
    e.preventDefault();
    var anon = $("cs-a").checked, desc = $("cs-d").value.trim(), nome = anon ? (desc || "Cliente da mentoria") : ($("cs-n").value.trim() || c.nome);
    desenhaCase(c, nome, anon ? "" : desc).then(function (cv) { cv.toBlob(function (b) { blob = b; $("cs-img").src = URL.createObjectURL(b); $("cs-out").hidden = false; $("cs-out").scrollIntoView({ behavior: "smooth", block: "start" }); }, "image/png"); });
  });
  function arq() { return "resultado-" + String(first(c.nome)).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "") + ".png"; }
  function baixa() { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = arq(); document.body.appendChild(a); a.click(); a.remove(); }
  $("cs-down").addEventListener("click", function () { if (blob) baixa(); });
  $("cs-share").addEventListener("click", function () { if (!blob) return; var f = new File([blob], arq(), { type: "image/png" }); if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () {}); else { baixa(); toast("Imagem baixada"); } });
}
function desenhaCase(c, nome, desc) {
  var s = cicloStats(c), W = 1080, H = 1350, F = '"Barlow Condensed","Arial Narrow",sans-serif', S = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  var fontes = document.fonts ? Promise.all(['700 40px "Barlow Condensed"', 'italic 800 40px "Barlow Condensed"', '700 40px "gbo nome"'].map(function (f) { return document.fonts.load(f); })).catch(function () {}) : Promise.resolve();
  var box = [];
  if (s.views != null) box.push([kf(s.views), "visualizações no ciclo"]);
  if (s.comp && s.comp.alcance[0] != null && s.comp.alcance[1] != null) { var d = varPct(s.comp.alcance[0], s.comp.alcance[1]); if (d != null) box.push([(d >= 0 ? "+" : "") + nf(d, 0) + "%", "de alcance semanal (início × fim)"]); }
  if (s.seg != null) box.push([(s.seg > 0 ? "+" : "") + nf(s.seg), "seguidores ganhos"]);
  if (s.engM != null) box.push([nf(s.engM, 1) + "%", "de engajamento médio"]);
  if (box.length < 4 && s.best) box.push([kf(s.best.alcance), "contas na melhor semana"]);
  box = box.slice(0, 4);
  var sem = s.sems || s.n, tipo = c.servico === "mentoria" ? "de mentoria" : "de gestão";
  return Promise.all([fontes, carregaImg("icons/gb3-192.png")]).then(function (r) {
    var logo = r[1], cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var x = cv.getContext("2d"), M = 80;
    x.fillStyle = "#0e0e0c"; x.fillRect(0, 0, W, H);
    var g = x.createRadialGradient(W - 120, -40, 0, W - 120, -40, 820); g.addColorStop(0, "rgba(59,130,246,.30)"); g.addColorStop(1, "rgba(59,130,246,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = "#3b82f6"; x.fillRect(M, 92, 44, 5);
    if ("letterSpacing" in x) x.letterSpacing = "5px";
    x.font = "700 30px " + F; x.textBaseline = "middle"; x.fillStyle = "#3b82f6"; x.fillText("GBOCRIATIVO", M + 62, 95);
    var lw = x.measureText("GBOCRIATIVO").width; x.fillStyle = "#a9a698"; x.fillText("  /  RESULTADO REAL", M + 62 + lw, 95);
    if ("letterSpacing" in x) x.letterSpacing = "0px";
    x.textBaseline = "alphabetic";
    x.fillStyle = "#f4f2ea"; x.font = "800 60px " + S; var ln = quebra(x, nome, W - 2 * M).slice(0, 2), y = 210;
    ln.forEach(function (l) { x.fillText(l, M, y); y += 68; });
    if (desc) { x.fillStyle = "#a9a698"; x.font = "400 34px " + S; x.fillText(quebra(x, desc, W - 2 * M)[0], M, y - 14); y += 40; }
    y += 40;
    x.fillStyle = "#f4f2ea"; x.font = "700 84px " + F; var t1 = sem + " SEMANAS ";
    x.fillText(t1, M, y); var w1 = x.measureText(t1).width; x.fillStyle = "#3b82f6"; x.fillText(tipo.toUpperCase(), M + w1, y);
    y += 60;
    y += 20; var cw = (W - 2 * M - 24) / 2, ch = 280, gy = y;
    box.forEach(function (b, i) {
      var bx = M + (i % 2) * (cw + 24), by = gy + Math.floor(i / 2) * (ch + 24);
      rr(x, bx, by, cw, ch, 28); x.fillStyle = "#181815"; x.fill(); x.strokeStyle = "#2e2d27"; x.lineWidth = 2; x.stroke();
      x.fillStyle = i === 0 ? "#f08c0e" : "#3b82f6"; x.font = "700 116px " + F; x.fillText(b[0], bx + 34, by + 150);
      x.fillStyle = "#c9c7bb"; x.font = "400 30px " + S; quebra(x, b[1], cw - 68).slice(0, 2).forEach(function (l, j) { x.fillText(l, bx + 34, by + 206 + j * 38); });
    });
    var by2 = gy + Math.ceil(box.length / 2) * (ch + 24);
    if (s.best && by2 < H - 260) {
      rr(x, M, by2, W - 2 * M, 120, 28); x.fillStyle = "rgba(59,130,246,.12)"; x.fill(); x.strokeStyle = "rgba(59,130,246,.45)"; x.lineWidth = 2; x.stroke();
      x.fillStyle = "#3b82f6"; x.font = "700 30px " + F; if ("letterSpacing" in x) x.letterSpacing = "3px"; x.fillText("MELHOR SEMANA", M + 34, by2 + 50); if ("letterSpacing" in x) x.letterSpacing = "0px";
      x.fillStyle = "#f4f2ea"; x.font = "600 32px " + S; x.fillText(quebra(x, kf(s.best.alcance) + " contas alcançadas" + (s.best.nota ? " · " + s.best.nota : ""), W - 2 * M - 68)[0], M + 34, by2 + 92);
    }
    var fy = H - 90;
    x.textBaseline = "middle";
    x.strokeStyle = "#2e2d27"; x.lineWidth = 2; x.beginPath(); x.moveTo(M, fy - 50); x.lineTo(W - M, fy - 50); x.stroke();
    if (logo) { rr(x, M, fy - 30, 60, 60, 14); x.save(); x.clip(); x.drawImage(logo, M, fy - 30, 60, 60); x.restore(); }
    x.font = '700 40px "gbo nome"'; x.fillStyle = "#f4f2ea"; x.fillText("gbo", M + 78, fy); var w2 = x.measureText("gbo").width; x.fillStyle = "#3b82f6"; x.fillText("criativo", M + 78 + w2, fy);
    x.textAlign = "right"; x.fillStyle = "#f08c0e"; x.font = "600 28px " + S; x.fillText("Quer isso no seu perfil? Me responde.", W - M, fy); x.textAlign = "left";
    return cv;
  });
}
function closeSheet() { var s = $("sheet"); if (s) s.remove(); det = null; }
/* ---------- resultados do ciclo (ficha do cliente) ---------- */
function cicloStats(c, tudo) {
  var ini = tudo ? "0000" : c.inicio || "0000", fim = tudo ? "9999" : c.fim || "9999", sems = !tudo && c.inicio && c.fim ? Math.max(1, Math.round(diff(c.inicio, c.fim) / 7)) : null;
  var ks = D.kpis.filter(function (k) { return k.cliente_id === c.id && k.semana >= iso(addDays(parse(ini) || new Date(0), -6)) && k.semana <= fim; }).sort(function (a, b) { return a.semana < b.semana ? -1 : 1; });
  function soma(k) { var t = 0, ok = false; ks.forEach(function (x) { if (x[k] != null) { t += Number(x[k]); ok = true; } }); return ok ? t : null; }
  function media(arr, k) { var v = arr.filter(function (x) { return x[k] != null; }); return v.length ? v.reduce(function (a, x) { return a + Number(x[k]); }, 0) / v.length : null; }
  var n = ks.length, q = n >= 4 ? 2 : 1, ini2 = ks.slice(0, q), fim2 = ks.slice(-q);
  var best = ks.filter(function (k) { return k.alcance != null; }).sort(function (a, b) { return Number(b.alcance) - Number(a.alcance); })[0] || null;
  var vids = D.videos.filter(function (v) { return v.cliente_id === c.id && v.status === "entregue" && (v.entregue_em || v.recebido || "") .slice(0, 10) >= ini && (v.entregue_em || v.recebido || "").slice(0, 10) <= fim; }).length;
  return { ks: ks, n: n, sems: sems, best: best, vids: vids, views: soma("visualizacoes"), seg: soma("seguidores"), inter: soma("interacoes"), engM: media(ks, "engajamento"),
    comp: n >= 2 ? { alcance: [media(ini2, "alcance"), media(fim2, "alcance")], visualizacoes: [media(ini2, "visualizacoes"), media(fim2, "visualizacoes")], engajamento: [media(ini2, "engajamento"), media(fim2, "engajamento")] } : null };
}
function varPct(a, b, pp) { if (a == null || b == null || (!pp && !Number(a))) return null; return pp ? b - a : (b - a) / a * 100; }
/* evolução: começo × agora, no ciclo ou em todo o acompanhamento (31/12/2026) */
function dvTxt(d, pp) { return d == null ? "" : '<em class="' + (d >= 0 ? "up" : "dn") + '">' + (d >= 0 ? "+" : "") + nf(d, pp || Math.abs(d) < 10 ? 1 : 0) + (pp ? " p.p." : "%") + "</em>"; }
function cardCiclo(c, naTela) {
  var sc = cicloStats(c), st = cicloStats(c, true), tudo = sc.n < 2 && st.n >= 2, s = tudo ? st : sc, ment = c.servico === "mentoria", nome = esc(first(c.nome));
  var h = '<section class="card"><h2>' + (tudo ? "Desde o começo" : "Neste ciclo") + " <small>" + (tudo ? plural(s.n, "semana", "semanas") : c.inicio ? fmtD(c.inicio) + " a " + fmtD(c.fim) : "") + "</small></h2>";
  if (!s.n) h += '<p class="sub">Ainda não há números de ' + nome + ". Importe a planilha ou digite as semanas: é isso que vai provar o resultado na renovação.</p>";
  else {
    if (tudo && c.inicio) h += '<p class="sub" style="margin:0 0 8px">O ciclo atual começou em ' + fmtD(c.inicio) + " e ainda não tem números suficientes para comparar.</p>";
    if (s.comp) h += '<div class="ev"><div class="ev-h"><span></span><small>Começo</small><small>Agora</small><small>Mudou</small></div>' + [["alcance", "Alcance"], ["visualizacoes", "Visualizações"], ["engajamento", "Engajamento"]].map(function (m) { var a = s.comp[m[0]][0], b = s.comp[m[0]][1], e = m[0] === "engajamento", f = function (x) { return x == null ? "—" : e ? nf(x, 1) + "%" : kf(x); }; return "<div><span>" + m[1] + "</span><small>" + f(a) + "</small><b>" + f(b) + "</b>" + (dvTxt(varPct(a, b, e), e) || "<em>—</em>") + "</div>"; }).join("") + '</div><p class="sub">' + (s.n >= 4 ? "Média das 2 primeiras e das 2 últimas semanas." : "Primeira e última semana.") + "</p>";
    var L = [["Visualizações somadas", kf(s.views)], ["Seguidores ganhos", s.seg != null ? (s.seg > 0 ? "+" : "") + nf(s.seg) : "—"]];
    if (s.best) L.push(["Melhor semana", fmtD(s.best.semana) + ", com " + kf(s.best.alcance) + " alcançados"]);
    h += '<dl class="ev-l">' + L.map(function (x) { return "<dt>" + x[0] + "</dt><dd>" + x[1] + "</dd>"; }).join("") + "</dl>" + (s.best && s.best.nota ? '<p class="sub">' + esc(s.best.nota) + "</p>" : "");
    if (!tudo && s.sems && s.n < Math.min(s.sems, Math.floor(Math.max(0, diff(c.inicio, tI())) / 7))) h += '<p class="sub">Faltam semanas neste ciclo, então os totais estão menores que o real.</p>';
  }
  var extra = [];
  if (ment) { var u = usoSessoes(c); extra.push(plural(u.usadas, "sessão feita", "sessões feitas") + (u.total ? " de " + u.total : "")); }
  if (c.edicao && s.vids) extra.push(plural(s.vids, "vídeo entregue", "vídeos entregues"));
  var ind = D.prospects.filter(function (p) { return p.indicado_por === c.id; });
  if (ind.length) extra.push(plural(ind.length, "indicação", "indicações") + " (" + ind.filter(function (p) { return p.etapa === "fechou" || (p.cliente_id && find("clientes", p.cliente_id)); }).length + " fecharam)");
  if (extra.length) h += '<p class="sub">' + extra.join(" · ") + "</p>";
  if (!naTela) h += '<div class="pq-b" style="margin-top:12px"><button data-planilha="' + c.id + '">Importar planilha</button><button data-knewc="' + c.id + '">+ Semana</button>' + (st.n ? '<button data-vres="' + c.id + '">Ver gráficos</button>' : "") + "</div>";
  return h + '</section><section class="card"><h2>Mostrar para ' + nome + '</h2><div class="pq-b">' + (sc.n ? '<button data-ccopy="' + c.id + '">Resumo do ciclo</button><button data-case="' + c.id + '">Gerar case</button>' : "") + '<button data-kit="' + c.id + '">Proposta de renovação</button></div></section>';
}
function textoCiclo(c, comCabecalho) {
  var s = cicloStats(c), L = [];
  if (comCabecalho) L.push("Oi, " + first(c.nome) + "! Fiz um resumo do nosso trimestre" + (c.inicio ? " (" + fmtD(c.inicio) + " a " + fmtD(c.fim) + ")" : "") + ":", "");
  if (s.views != null) L.push("• " + nf(s.views) + " visualizações no período");
  if (s.comp && s.comp.alcance[0] != null && s.comp.alcance[1] != null) { var d = varPct(s.comp.alcance[0], s.comp.alcance[1]); L.push("• Alcance semanal: de " + nf(s.comp.alcance[0]) + " para " + nf(s.comp.alcance[1]) + " contas" + (d != null ? " (" + (d >= 0 ? "+" : "") + nf(d, 0) + "%)" : "")); }
  if (s.seg != null) L.push("• " + (s.seg > 0 ? "+" : "") + nf(s.seg) + " seguidores");
  if (s.engM != null) L.push("• Engajamento médio de " + nf(s.engM, 1) + "%");
  if (s.best) L.push("• Melhor semana: " + fmtD(s.best.semana) + ", com " + nf(s.best.alcance) + " contas alcançadas" + (s.best.nota ? " (" + s.best.nota + ")" : ""));
  if (c.servico === "mentoria") { var u = usoSessoes(c); if (u.usadas) L.push("• " + plural(u.usadas, "sessão de mentoria", "sessões de mentoria")); }
  if (c.edicao && s.vids) L.push("• " + plural(s.vids, "vídeo editado e entregue", "vídeos editados e entregues"));
  return L;
}
function openDetalhe(id, keepScroll) {
  if (!keepScroll) ui.fTab = null;
  var c = find("clientes", id); if (!c) { closeSheet(); return; }
  var old = $("sheet"), top = keepScroll && old && old.firstChild ? old.firstChild.scrollTop : 0;
  if (keepScroll && (!old || old.dataset.det !== id)) return;
  var u = usoSessoes(c), ss = sessoesDe(c), now = new Date().toISOString(), ment = c.servico === "mentoria", m = cmsgs(c);
  var fut = ss.filter(function (s) { return s.status === "agendada"; }), hist = ss.filter(function (s) { return s.status !== "agendada"; }).reverse().slice(0, 8);
  var pg = D.pagamentos.filter(function (p) { return p.cliente_id === c.id; }).sort(function (a, b) { return (a.vencimento || "") < (b.vencimento || "") ? -1 : 1; });
  var d = c.fim ? diff(tI(), c.fim) : null, ST = { feita: ["g", "feita"], falta: ["r", "faltou"], remarcada: ["w", "remarcada"], cancelada: ["", "cancelada"] };
  var ab = pg.filter(function (p) { return p.status !== "pago"; }), pagos = pg.filter(function (p) { return p.status === "pago"; }).reverse(), pc1 = ab[0], z = wa(c.whatsapp), fila = D.videos.filter(function (v) { return v.cliente_id === c.id; }), abV = fila.filter(function (v) { return ["aprovado", "postado"].indexOf(etapaV(v)) < 0; });
  var sg = sessoesDe(c).filter(function (s) { return s.status === "agendada"; })[0], ci = cicloStats(c), temV = c.edicao || fila.length;
  var h = '<div class="fc-t">' + edAv(c) + '<div><h2 id="fc-n">' + esc(c.nome) + "</h2><p>" + esc(c.plano_nome || "") + " · " + brl(c.valor_mensal) + '/mês</p></div><button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></div>';
  h += '<div class="fc-a">' + (z ? '<a class="btn zap" href="' + z + '" target="_blank" rel="noopener">WhatsApp</a>' : "") + (c.handle ? '<a class="btn" href="https://instagram.com/' + encodeURIComponent(String(c.handle).replace(/^@/, "")) + '" target="_blank" rel="noopener">Instagram</a>' : "") + '<button data-cedit="' + c.id + '">Editar</button><button data-crenovar="' + c.id + '">Renovar</button></div>';
  var tl = function (aba, k, v, s, cl) { return '<button class="fc-d' + (cl ? " " + cl : "") + '" data-ftab="' + aba + '"><small>' + k + "</small><b>" + v + "</b><span>" + s + "</span></button>"; }, T = [];
  if (ment) T.push(tl("ses", sg && sg.inicio < now ? "Sessão para registrar" : "Próxima sessão", sg ? quando(sg.inicio) : "A marcar", sg ? "às " + hm(sg.inicio) : "nenhuma agendada", sg && sg.inicio >= now ? "" : "w"), tl("ses", "Sessões", u.usadas + (u.total ? " de " + u.total : ""), u.total ? (u.total - u.usadas > 0 ? plural(u.total - u.usadas, "restante", "restantes") : "ciclo completo") : "sem limite"));
  if (c.fim) T.push(tl("fin", "Contrato", d >= 0 ? plural(d, "dia", "dias") : "Venceu", "até " + fmtDY(c.fim), d <= 15 ? "w" : ""));
  T.push(pc1 ? tl("fin", diff(tI(), pc1.vencimento) < 0 ? "Parcela atrasada" : "Próxima parcela", brl(pc1.valor), "vence " + fmtD(pc1.vencimento), diff(tI(), pc1.vencimento) < 0 ? "r" : "") : tl("fin", "Pagamentos", "Em dia", "nada em aberto"));
  if (temV) T.push(tl("vid", "Vídeos", abV.length ? abV.length + " na fila" : "Em dia", edSemana(c)));
  if (ci.n) { var va = ci.comp ? varPct(ci.comp.alcance[0], ci.comp.alcance[1]) : null; T.push(tl("res", "Alcance semanal", kf(ci.comp ? ci.comp.alcance[1] : ci.ks[ci.n - 1].alcance), va == null ? plural(ci.n, "semana", "semanas") : (va >= 0 ? "+" : "") + nf(va, 0) + "% no ciclo")); }
  h += '<div class="fc-g">' + T.join("") + "</div>";
  var hS = "", hF = "", hM = "", hV = "";
  if (ment) {
    hS += sg ? hjHeroi(sg, gcalLink(sg)) : "";
    hS += '<section class="card"><h2>Agenda <button class="sm" data-snew="' + c.id + '">+ Sessão</button></h2>' + (fut.filter(function (s) { return s !== sg; }).map(function (s) { return hjLinha({ d: diff(tI(), dLocal(s.inicio)), q: fmtD(dLocal(s.inicio)), t: diaSem(s.inicio).split(" ")[0] + ", às " + hm(s.inicio), s: esc(s.notas || ""), abre: 'data-sedit="' + s.id + '"', b: s.inicio < now ? ['data-ss="feita" data-id="' + s.id + '"', "Feita"] : ['data-scopy="' + s.id + '"', "Lembrete"] }); }).join("") || '<p class="sub">' + (sg ? "Nenhuma outra sessão marcada." : "Nenhuma sessão marcada.") + "</p>") + "</section>" + cardTarefas(c);
    if (hist.length) hS += '<section class="card"><h2>Histórico <small>' + u.usadas + (u.total ? " de " + u.total : "") + " usadas</small></h2>" + hist.map(function (s) { var f = s.status === "feita" || s.status === "falta"; return hjLinha({ q: fmtD(dLocal(s.inicio)), t: (ST[s.status] || ["", s.status])[1].replace(/^./, function (x) { return x.toUpperCase(); }) + ", " + hm(s.inicio), s: esc((s.resumo || s.notas || "").split("\n")[0]), abre: 'data-sedit="' + s.id + '"', b: f ? ['data-sres="' + s.id + '"', s.resumo || tarefasDe(s).length ? "Resumo" : "+ Resumo"] : null }); }).join("") + '<p class="sub" style="margin-top:8px">Falta ou cancelamento em cima da hora conta como sessão feita.</p></section>';
  }
  if (temV) hV = '<section class="card"><h2>Vídeos <button class="sm" data-vnewc="' + c.id + '">+ Vídeo</button></h2>' + (abV.concat(fila.filter(function (v) { return abV.indexOf(v) < 0; }).reverse().slice(0, 5)).map(function (v) { return rowVideo(v, true); }).join("") || '<p class="sub">Nenhum vídeo ainda.</p>') + "</section>" + cardEstilo(c);
  var rtC = D.roteiros.filter(function (r) { return r.cliente_id === c.id; }).reverse(), rtA = rtC.filter(function (r) { return r.status !== "gravado"; });
  if (rtC.length || (c.status || "ativo") === "ativo") hV = '<section class="card"><h2>Roteiros <button class="sm" data-rt="novo" data-c="' + c.id + '">+ Roteiro</button></h2>' + (rtA.concat(rtC.filter(function (r) { return r.status === "gravado"; }).slice(0, 3)).map(function (r) { return rtLinha(r, true); }).join("") || '<p class="sub">Nenhum roteiro ainda.</p>') + "</section>" + hV;
  var tp = soma(pagos), tt = tp + soma(ab);
  hF += '<section class="card"><h2>Parcelas <button class="sm" data-pnew="' + c.id + '">+ Parcela</button></h2>' + (tt ? '<div class="fn-b"><i style="width:' + tp / tt * 100 + '%"></i></div><p class="sub" style="margin:8px 0 4px">Recebido <b>' + brl(tp) + "</b>" + (ab.length ? " · em aberto <b>" + brl(soma(ab)) + "</b>" : "") + "</p>" : "") + (ab.map(function (p) { return linhaReceber(p, true); }).join("") + pagos.map(function (p) { return hjLinha({ q: fmtD(p.pago_em || p.vencimento), t: brl(p.valor) + ' <span class="fc-ok">pago</span>', s: esc(p.descricao || "Parcela"), b: p.conferido && !p.comprovante ? null : ['data-rec="recibo" data-id="' + p.id + '"', "Recibo"] }); }).join("") || '<p class="sub">Nenhuma parcela.</p>') + "</section>";
  if (c.asana_projeto && AS.ok !== false) { asanaProjeto(c.asana_projeto); var ap = AS.proj[c.asana_projeto] || {}; hM += '<section class="card"><h2>Asana <small>' + (ap.carregando ? "carregando…" : plural((ap.tarefas || []).length, "tarefa aberta", "tarefas abertas")) + "</small></h2>" + ((ap.tarefas || []).length ? ap.tarefas.slice(0, 10).map(rowTarefa).join("") : ap.carregando ? "" : '<p class="sub">Nenhuma tarefa aberta.</p>') + "</section>"; }
  hM += cardDocs(c) + cardEscala(c);
  hM += '<section class="card"><h2>Mensagens <em>prontas</em></h2><div style="display:grid;gap:8px"><button data-kit="' + c.id + '">Proposta de renovação (com resultados)</button>' + (ment ? '<button data-cmsg="depo" data-id="' + c.id + '">Copiar pedido de depoimento' + (c.depoimento_pedido ? " (pedido " + fmtD(c.depoimento_pedido) + ")" : "") + '</button><button data-cmsg="boas" data-id="' + c.id + '">Copiar boas-vindas</button>' : "") + "</div></section>";
  if (c.notas) hM += '<section class="card"><h2>Anotações</h2><p class="msg">' + esc(c.notas) + "</p></section>";
  var hR = cardCiclo(c);
  var abas = [["ses", "Sessões", hS], ["vid", temV ? "Vídeos" : "Roteiros", hV], ["res", "Resultados", hR], ["fin", "Parcelas", hF], ["mais", "Mais", hM]].filter(function (x) { return x[2]; });
  if (!ui.fTab || !abas.some(function (x) { return x[0] === ui.fTab; })) ui.fTab = abas[0][0];
  h += '<div class="fc-tabs" role="tablist">' + abas.map(function (x) { return '<button role="tab" data-ftab="' + x[0] + '" aria-selected="' + (ui.fTab === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>" + abas.filter(function (x) { return x[0] === ui.fTab; })[0][2];
  det = id; var sh = sheet(h, id); sh.classList.add("ficha"); sh.firstChild.setAttribute("aria-labelledby", "fc-n"); if (top) sh.firstChild.scrollTop = top;
}
function openCliente(c, modo, prosp) {
  if (precisaRede()) return;
  modo = modo || (c ? "editar" : "novo"); var novo = modo === "novo", ren = modo === "renovar";
  var rsv = prosp && prosp._rs; if (rsv) prosp = Object.assign({}, prosp);
  var base = c || { nome: prosp ? prosp.nome : "", handle: prosp ? prosp.handle : "" }; if (rsv) { base.whatsapp = rsv.whatsapp; base.notas = rsv.notas; }
  function plano(f) { var r = calcPlano(f), v = rsv ? Number(rsv.valor) : 0; if (v && r.parcelas.length) { r.parcelas[0][0] -= v; r.parcelas[0][2] += " (sinal de " + brl(v) + " já pago)"; } return r; }
  var ini = ren ? (c.fim && c.fim > tI() ? c.fim : tI()) : tI(), ed1 = D.clientes.filter(function (x) { return x.edicao && (x.status || "ativo") === "ativo" && x.servico === "mentoria" && (!c || x.id !== c.id); }).length;
  var limCont = cfg("teto_continuidade", 3), nCont = D.clientes.filter(function (x) { return x.plano === "continuidade" && (x.status || "ativo") === "ativo" && (!x.fim || x.fim >= tI()) && (!c || x.id !== c.id); }).length;
  var h = '<h2>' + (novo ? "Novo cliente" : ren ? "Renovar · " + esc(first(c.nome)) : "Editar · " + esc(first(c.nome))) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-c">';
  if (!ren) h += '<div class="f"><label for="c-nome">Nome</label><input id="c-nome" name="nome" required value="' + esc(base.nome || "") + '"></div><div class="f2"><div class="f"><label for="c-h">Instagram</label><input id="c-h" name="handle" placeholder="@perfil" value="' + esc(base.handle || "") + '"></div><div class="f"><label for="c-w">WhatsApp</label><input id="c-w" name="whatsapp" inputmode="tel" placeholder="21 99999-9999" value="' + esc(base.whatsapp || "") + '"></div></div>';
  if (novo || ren) {
    h += '<div class="f"><label for="c-plano">Plano</label><select id="c-plano" name="plano">' + PLANO_OPC.map(function (o) { return '<option value="' + o[0] + '"' + ((c && c.plano === o[0]) || (!c && o[0] === "trimestral") ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" +
      '<div class="f" data-only="trimestral"><label for="c-pg">Pagamento</label><select id="c-pg" name="pagamento"><option value="parcelado">Mês a mês (R$ 450 + 600 + 600)</option><option value="avista">À vista no Pix (R$ 1.535)</option><option value="nova">Nova tabela · mês a mês (R$ 500 + 650 + 650)</option><option value="novaav">Nova tabela · à vista (R$ 1.675)</option></select></div>' +
      '<label data-only="mensal trimestral" style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="edicao" style="width:22px;min-height:22px"' + (c && c.edicao ? " checked" : "") + "> <span>Com edição de Reels (<span data-ed>R$ 540/mês</span>)</span></label>" + (ed1 ? '<p class="sub" data-only="mensal trimestral">Atenção: a edição tem só 1 vaga e já tem mentorado usando.</p>' : "") +
      '<div class="f" data-only="continuidade"><label for="c-cm">Duração</label><select id="c-cm" name="cmeses"><option value="1">1 mês (2 sessões)</option><option value="2">2 meses (4 sessões)</option><option value="3">3 meses (6 sessões)</option></select><p class="sub">' + (nCont >= limCont ? "Atenção: as " + limCont + " vagas da continuidade já estão ocupadas." : "Vagas da continuidade ocupadas: " + nCont + " de " + limCont + ".") + "</p></div>" +
      '<div class="f" data-only="radar"><label for="c-rd">Versão</label><select id="c-rd" name="radar"><option value="completo">Completo · diário + semanal · R$ 160/mês</option><option value="semanal">Semanal · 1 PDF por semana · R$ 100/mês</option></select></div>' +
      '<div class="f2" data-only="gestao"><div class="f"><label for="c-v">Valor por mês (R$)</label><input id="c-v" name="valor" type="number" min="0" inputmode="numeric" value="' + esc(c && c.servico === "gestao" ? c.valor_mensal : "") + '"></div><div class="f"><label for="c-m">Meses</label><input id="c-m" name="meses" type="number" min="1" inputmode="numeric" value="3"></div></div>' +
      '<div class="f" data-only="gestao"><label for="c-pn">Nome do plano</label><input id="c-pn" name="plano_nome" value="' + esc(c && c.servico === "gestao" ? c.plano_nome : "Gestão de Instagram") + '"></div>' +
      '<div class="f2"><div class="f"><label for="c-ini">Início</label><input id="c-ini" name="inicio" type="date" required value="' + ini + '"></div><div class="f"><label for="c-venc">1º vencimento</label><input id="c-venc" name="venc" type="date" value="' + ini + '"></div></div>' +
      '<p class="msg" id="c-prev"></p>';
  } else {
    h += '<div class="f2"><div class="f"><label for="c-pn">Plano</label><input id="c-pn" name="plano_nome" value="' + esc(c.plano_nome || "") + '"></div><div class="f"><label for="c-vm">Valor por mês (R$)</label><input id="c-vm" name="valor_mensal" type="number" min="0" inputmode="numeric" value="' + esc(c.valor_mensal || 0) + '"></div></div>' +
      '<div class="f2"><div class="f"><label for="c-ini">Início</label><input id="c-ini" name="inicio" type="date" value="' + esc(c.inicio || "") + '"></div><div class="f"><label for="c-fim">Fim</label><input id="c-fim" name="fim" type="date" value="' + esc(c.fim || "") + '"></div></div>' +
      '<div class="f2"><div class="f"><label for="c-ss">Sessões no ciclo</label><input id="c-ss" name="sessoes_contratadas" type="number" min="0" inputmode="numeric" value="' + esc(c.sessoes_contratadas || 0) + '"></div><div class="f"><label for="c-st">Situação</label><select id="c-st" name="status">' + [["ativo", "Ativo"], ["pausado", "Pausado"], ["encerrado", "Encerrado"]].map(function (o) { return '<option value="' + o[0] + '"' + ((c.status || "ativo") === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div></div>" +
      '<div class="f"><label for="c-as">Projeto no Asana</label><select id="c-as" name="asana_projeto"><option value="' + esc(c.asana_projeto || "") + '">Carregando…</option></select></div>' +
      '<div class="f2"><div class="f"><label for="c-dp">Depoimento pedido em</label><input id="c-dp" name="depoimento_pedido" type="date" value="' + esc(c.depoimento_pedido || "") + '"></div><label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem;align-self:end;min-height:44px"><input type="checkbox" name="edicao" style="width:22px;min-height:22px"' + (c.edicao ? " checked" : "") + "> Com edição</label></div>";
  }
  if (!ren) h += '<div class="f"><label for="c-n">Anotações</label><textarea id="c-n" name="notas">' + esc(base.notas || "") + "</textarea></div>";
  h += '<button class="p" type="submit">' + (novo ? "Cadastrar e gerar parcelas" : ren ? "Renovar e gerar parcelas" : "Salvar") + "</button></form>";
  var sh = sheet(h), f = $("f-c"); if ($("c-as")) asanaProjetosSelect($("c-as"), c && c.asana_projeto);
  function val() { var o = {}; ["plano", "pagamento", "radar", "cmeses", "valor", "meses", "plano_nome", "inicio", "venc"].forEach(function (k) { if (f.elements[k]) o[k] = f.elements[k].value; }); o.edicao = f.elements.edicao && f.elements.edicao.checked; return o; }
  function prev() {
    if (!f.elements.plano) return; var k = f.elements.plano.value, r = plano(val());
    [].forEach.call(f.querySelectorAll("[data-only]"), function (el) { el.hidden = el.dataset.only.split(" ").indexOf(k) < 0; });
    var e = f.querySelector("[data-ed]"); if (e) e.textContent = k === "mensal" ? "R$ 600/mês" : "R$ 540/mês";
    $("c-prev").textContent = "Vai gerar " + plural(r.parcelas.length, "parcela", "parcelas") + ": " + r.parcelas.map(function (p) { return brl(p[0]) + " em " + fmtD(p[1]); }).join(", ") + (r.sessoes ? "\n" + plural(r.sessoes, "sessão", "sessões") : "") + (k === "kit" ? " · abatimento na mentoria até " : " · ciclo até ") + fmtDY(r.fim) + "\nConta na meta: " + brl(r.valor_mensal) + "/mês";
  }
  if (rsv && f.elements.plano) { f.elements.plano.value = "trimestral"; var tm = turmaDe(rsv.turma); if (tm) { f.elements.pagamento.value = tm.pg; f.elements.inicio.value = tm.ini; f.elements.venc.value = tm.ini; } }
  f.addEventListener("input", prev); f.addEventListener("change", prev); prev();
  f.addEventListener("submit", function (e) {
    e.preventDefault(); var btn = f.querySelector("button[type=submit]"); btn.disabled = true;
    function fail(m) { btn.disabled = false; toast("Não salvou: " + m); }
    function txt(k) { var el = f.elements[k]; if (!el) return undefined; var v = el.value.trim(); return v === "" ? null : v; }
    if (!novo && !ren) {
      var data = { nome: txt("nome"), handle: txt("handle"), whatsapp: txt("whatsapp"), plano_nome: txt("plano_nome"), valor_mensal: Number(txt("valor_mensal")) || 0, inicio: txt("inicio"), fim: txt("fim"), sessoes_contratadas: Number(txt("sessoes_contratadas")) || 0, status: txt("status"), depoimento_pedido: txt("depoimento_pedido"), edicao: f.elements.edicao.checked, notas: txt("notas"), asana_projeto: f.elements.asana_projeto ? (f.elements.asana_projeto.value || null) : c.asana_projeto };
      sb.from("clientes").update(data).eq("id", c.id).select().single().then(function (r) { if (r.error) return fail(r.error.message); Object.assign(find("clientes", c.id), r.data); saveCache(); render(); openDetalhe(c.id); toast("Salvo"); });
      return;
    }
    var r = plano(val()), row = { plano: r.plano, plano_nome: r.plano_nome, servico: r.servico, inicio: r.inicio, fim: r.fim, valor_mensal: r.valor_mensal, edicao: r.edicao, sessoes_contratadas: r.sessoes, status: "ativo" };
    if (novo) { row.nome = txt("nome"); row.handle = txt("handle"); row.whatsapp = txt("whatsapp"); row.notas = txt("notas"); }
    else row.renovacao_em = tI();
    var q = novo ? sb.from("clientes").insert(row).select().single() : sb.from("clientes").update(row).eq("id", c.id).select().single();
    q.then(function (x) {
      if (x.error) return fail(x.error.message);
      var cli = x.data, pags = r.parcelas.map(function (p) { return { cliente_id: cli.id, valor: p[0], vencimento: p[1], descricao: p[2], status: "pendente" }; });
      return (pags.length ? sb.from("pagamentos").insert(pags) : Promise.resolve({})).then(function (y) {
        if (y.error) toast("Cliente salvo, mas as parcelas não: " + y.error.message);
        if (rsv) return sb.from("reservas").update({ status: "cliente", cliente_id: cli.id }).eq("id", rsv.id).then(function () { return sb.from("documentos").update({ cliente_id: cli.id }).eq("reserva_id", rsv.id); });
        return prosp ? sb.from("prospects").update({ cliente_id: cli.id, etapa: "fechou" }).eq("id", prosp.id) : null;
      }).then(function () { return load(); }).then(function () { openDetalhe(cli.id); toast(novo ? "Cliente cadastrado com " + plural(pags.length, "parcela", "parcelas") : "Renovado até " + fmtDY(r.fim)); gol(novo ? "Cliente novo · " + first(cli.nome) : "Renovação · " + first(cli.nome), brl(mrr()) + " / " + brl(cfg("meta_mensal", 4000)), "Por mês"); });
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
    var op, rows = [];
    if (s) { var mud = ts.toISOString() !== new Date(s.inicio).toISOString(), data = { inicio: ts.toISOString(), notas: notas, status: f.elements.status.value }; if (mud) data.avisado = false; op = { t: "update", col: "sessoes", id: s.id, data: data }; }
    else { var t = new Date(ts), fim = c.fim ? parse(c.fim) : null; do { rows.push({ id: novoId(), owner: user.id, cliente_id: c.id, inicio: t.toISOString(), notas: notas, status: "agendada", avisado: false, duracao_min: 60 }); t = addDays(t, 7); } while (f.elements.rep && f.elements.rep.checked && fim && t <= addDays(fim, 1) && rows.length < 16); op = { t: "insert", col: "sessoes", data: rows }; }
    grava(op).then(function (r) {
      if (!r.ok) { toast("Não salvou: " + r.error.message); return; }
      if (s) Object.assign(find("sessoes", s.id), op.data); else D.sessoes = D.sessoes.concat(rows).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
      saveCache(); render(); openDetalhe(c.id); toast((s ? "Sessão atualizada" : plural(rows.length, "sessão agendada", "sessões agendadas")) + (r.fila ? " (salvo no aparelho)" : ""));
    });
  });
}
/* ---------- resumo da sessão e tarefas da semana ---------- */
function tarefasDe(s) { return Array.isArray(s && s.tarefas) ? s.tarefas : []; }
function ultimaComTarefas(c) { return sessoesDe(c).filter(function (s) { return (s.status === "feita" || s.status === "falta") && tarefasDe(s).length; }).pop(); }
function pendentesTarefas(c) { var s = ultimaComTarefas(c); return s ? tarefasDe(s).filter(function (t) { return !t.feita; }).length : 0; }
function textoResumo(c, s, resumo, tarefas, prox) {
  var n = first(c.nome), dia = dLocal(s.inicio) === tI() ? "de hoje" : "do dia " + fmtD(dLocal(s.inicio)), L = ["Oi, " + n + "! Resumo da nossa sessão " + dia + " 👇"];
  var rl = resumo.split(/\n+/).map(function (x) { return x.trim().replace(/^[-•*]\s*/, ""); }).filter(Boolean);
  if (rl.length) L.push("", "📌 O que vimos:", rl.length > 1 ? rl.map(function (x) { return "• " + x; }).join("\n") : rl[0]);
  if (tarefas.length) L.push("", "✅ Tarefas até a próxima sessão:", tarefas.map(function (t, i) { return (i + 1) + ". " + t; }).join("\n"));
  if (prox) L.push("", "📅 Próxima sessão: " + quando(prox) + " às " + hm(prox) + ".");
  L.push("", "Qualquer dúvida, me chama por aqui!");
  return L.join("\n");
}
function openResumo(s) {
  var c = find("clientes", s.cliente_id); if (!c) return;
  var futura = proxSessao(c), d0 = new Date(s.inicio), dp = addDays(d0, 7), tar = tarefasDe(s).map(function (t) { return t.t; }).join("\n");
  var h = '<h2>Resumo · ' + esc(first(c.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub" style="margin-top:-6px">Sessão ' + esc(quando(s.inicio)) + " às " + hm(s.inicio) + '. Preencha e mande para o mentorado.</p><form id="f-r">' +
    '<div class="f"><label for="r-res">O que vimos (uma ideia por linha)</label><textarea id="r-res" name="resumo" placeholder="Ex.: Ajustamos a bio e o destaque fixado">' + esc(s.resumo || "") + "</textarea></div>" +
    '<div class="f"><label for="r-tar">Tarefas da semana (uma por linha)</label><textarea id="r-tar" name="tarefas" placeholder="Ex.: Postar 3 reels com o gancho novo">' + esc(tar) + "</textarea></div>" +
    (futura ? '<p class="sub">Próxima sessão já marcada: ' + esc(quando(futura.inicio)) + " às " + hm(futura.inicio) + ".</p>" : '<label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="agendar" style="width:22px;min-height:22px"' + (c.servico === "mentoria" && c.plano !== "avulsa" ? " checked" : "") + "> Agendar a próxima sessão</label>" +
      '<div class="f2" data-prox><div class="f"><label for="r-d">Dia</label><input id="r-d" name="dia" type="date" value="' + iso(dp) + '"></div><div class="f"><label for="r-h">Horário</label><input id="r-h" name="hora" type="time" value="' + pad(d0.getHours()) + ":" + pad(d0.getMinutes()) + '" list="s-hs"><datalist id="s-hs"><option value="15:00"><option value="16:30"></datalist></div></div>') +
    '<p class="sub" style="margin:4px 0 0">Mensagem</p><p class="msg" id="r-prev" style="white-space:pre-wrap"></p>' +
    '<button class="p" type="submit" data-modo="copiar">Salvar e copiar mensagem</button>' + (wa(c.whatsapp) ? '<button type="submit" data-modo="whats">Salvar e abrir no WhatsApp</button>' : "") + "</form>";
  sheet(h); var f = $("f-r");
  function prox() { if (futura) return futura.inicio; if (!f.elements.agendar || !f.elements.agendar.checked) return null; var t = new Date(f.elements.dia.value + "T" + f.elements.hora.value); return isNaN(t) ? null : t.toISOString(); }
  function lista() { return f.elements.tarefas.value.split(/\n+/).map(function (x) { return x.trim().replace(/^(\d+[.)]|[-•*])\s*/, ""); }).filter(Boolean); }
  function txt() { return textoResumo(c, s, f.elements.resumo.value, lista(), prox()); }
  function atualiza() { $("r-prev").textContent = txt(); var bx = f.querySelector("[data-prox]"); if (bx) bx.hidden = !f.elements.agendar.checked; }
  f.addEventListener("input", atualiza); f.addEventListener("change", atualiza); atualiza();
  f.addEventListener("submit", function (e) {
    e.preventDefault(); var modo = e.submitter && e.submitter.dataset.modo, msg = txt();
    if (modo === "whats") window.open(wa(c.whatsapp) + "?text=" + encodeURIComponent(msg), "_blank", "noopener"); else copy(msg, "Mensagem copiada");
    var antigas = tarefasDe(s), novas = lista().map(function (t) { var o = antigas.filter(function (a) { return a.t === t; })[0]; return { t: t, feita: !!(o && o.feita) }; });
    var data = { resumo: f.elements.resumo.value.trim() || null, tarefas: novas };
    Object.assign(s, data); saveCache();
    var ops = [grava({ t: "update", col: "sessoes", id: s.id, data: data })], px = !futura && prox();
    if (px) { var row = { id: novoId(), owner: user.id, cliente_id: c.id, inicio: px, status: "agendada", avisado: false, duracao_min: 60 }; D.sessoes.push(row); D.sessoes.sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; }); ops.push(grava({ t: "insert", col: "sessoes", data: row })); }
    Promise.all(ops).then(function (rs) { var bad = rs.filter(function (r) { return !r.ok; })[0]; if (bad) { toast("Não salvou: " + bad.error.message); load(); return; } saveCache(); render(); openDetalhe(c.id); setTimeout(function () { toast("Resumo salvo" + (px ? " e próxima sessão agendada" : "") + (rs.some(function (r) { return r.fila; }) ? " (no aparelho)" : "")); }, 1200); });
  });
}
/* ---------- escala de transmissões (narradores): o radar do dia do jogo traz a Ficha do jogo ---------- */
function cardEscala(c) {
  var es = (D.escalas || []).filter(function (e) { return e.cliente_id === c.id && e.data >= tI(); }).sort(function (a, b) { return (a.data + (a.hora || "")) < (b.data + (b.hora || "")) ? -1 : 1; });
  return '<section class="card"><h2>Escala de <em>jogos</em> <small>' + plural(es.length, "jogo", "jogos") + "</small></h2>" +
    (es.length ? es.map(function (e) { return '<div class="row"><span class="cd' + (e.data === tI() ? " t" : "") + '">' + fmtD(e.data) + '</span><div class="m"><b>' + esc(e.jogo) + "</b><p>" + esc([e.data === tI() ? "hoje" : quando(e.data + "T12:00:00"), e.hora, e.competicao].filter(Boolean).join(" · ")) + (e.notas ? " · " + esc(e.notas) : "") + '</p></div><button class="sm ghost ico" data-esdel="' + e.id + '" aria-label="Tirar da escala">✕</button></div>'; }).join("") : '<p class="sub" style="margin:6px 0">Nenhum jogo na escala.</p>') +
    '<button style="width:100%;margin-top:8px" data-esnew="' + c.id + '">+ Jogo da escala</button><p class="sub" style="margin-top:8px">O radar do dia do jogo traz a Ficha do jogo: momento dos times, retrospecto, destaques e curiosidades.</p></section>';
}
function openEscala(cliId) {
  var c = find("clientes", cliId); if (!c) return;
  var comps = ["Brasileirão", "Brasileirão Feminino", "Copa do Brasil", "Supercopa do Brasil", "Libertadores", "Estadual", "Seleção Brasileira", "Champions League", "Premier League", "La Liga"];
  var h = '<h2>Jogo da escala <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub" style="margin-top:-6px">' + esc(c.nome) + '</p><form id="f-es"><div class="f2"><div class="f"><label for="es-d">Data</label><input id="es-d" name="data" type="date" required value="' + tI() + '"></div><div class="f"><label for="es-h">Horário</label><input id="es-h" name="hora" type="time"></div></div><div class="f"><label for="es-j">Jogo</label><input id="es-j" name="jogo" required placeholder="Ex.: Corinthians x Palmeiras" autocomplete="off"></div><div class="f"><label for="es-c">Competição</label><input id="es-c" name="competicao" list="es-cl" placeholder="Ex.: Brasileirão Feminino" autocomplete="off"><datalist id="es-cl">' + comps.map(function (x) { return '<option value="' + x + '">'; }).join("") + '</datalist></div><div class="f"><label for="es-n">Observação (opcional)</label><input id="es-n" name="notas" placeholder="Ex.: final, estreia de técnico"></div><button class="p" type="submit">Adicionar à escala</button></form>';
  sheet(h);
  $("f-es").addEventListener("submit", function (ev) {
    ev.preventDefault(); var f = ev.target, row = { id: novoId(), owner: user.id, cliente_id: c.id, data: f.elements.data.value, hora: f.elements.hora.value || null, jogo: f.elements.jogo.value.trim(), competicao: f.elements.competicao.value.trim() || null, notas: f.elements.notas.value.trim() || null };
    if (!row.jogo) return;
    grava({ t: "insert", col: "escalas", data: row }).then(function (r) { if (!r.ok) { toast("Não salvou: " + r.error.message); return; } D.escalas.push(row); saveCache(); openDetalhe(c.id); ui.fTab = "mais"; openDetalhe(c.id, true); toast("Jogo na escala" + (r.fila ? " (salvo no aparelho)" : "")); });
  });
}
function cardTarefas(c) {
  var s = ultimaComTarefas(c); if (!s) return "";
  var ts = tarefasDe(s), feitas = ts.filter(function (t) { return t.feita; }).length;
  return '<section class="card"><h2>Tarefas da <em>semana</em> <small>' + feitas + " de " + ts.length + " · sessão de " + fmtD(dLocal(s.inicio)) + "</small></h2>" + ts.map(function (t, i) { return '<button class="ck' + (t.feita ? " on" : "") + '" data-tk="' + s.id + '" data-ti="' + i + '" aria-pressed="' + !!t.feita + '"><span class="box"></span><span class="l">' + esc(t.t) + "</span></button>"; }).join("") + '<p class="sub" style="margin-top:6px">Marque o que o mentorado já entregou. Bom para abrir a próxima sessão.</p></section>';
}
function tarefaToggle(sid, i) { var s = find("sessoes", sid); if (!s) return; var ts = tarefasDe(s).map(function (t) { return { t: t.t, feita: t.feita }; }); if (!ts[i]) return; ts[i].feita = !ts[i].feita; upd("sessoes", sid, { tarefas: ts }); }

/* ---------- leads do site (diagnóstico anônimo) ---------- */
function leadsDias(n, tipo) { var lim = addDays(new Date(), -n).toISOString(); return D.leads.filter(function (l) { return l.criado_em >= lim && (!tipo || l.tipo === tipo); }); }
function leadsNovos() { return D.leads.filter(function (l) { return !l.visto; }); }
function fracasDe(l) { var a = l.areas || {}; return Object.keys(a).sort(function (x, y) { return a[x] - a[y]; }).slice(0, 2).map(function (k) { return k + " " + a[k] + "%"; }).join(" · "); }
function notaTxt(n) { return n == null ? "—" : Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
function haQuanto(ts) { var m = Math.round((Date.now() - Date.parse(ts)) / 60000); return m < 60 ? "há " + Math.max(1, m) + " min" : m < 1440 ? "há " + Math.round(m / 60) + " h" : quando(ts); }
function rowLead(l) {
  var w = l.tipo === "whatsapp", base = w && l.ref ? D.leads.filter(function (x) { return x.id === l.ref; })[0] : null, fr = fracasDe(base || l);
  return '<div class="row"><span class="cd' + (l.visto ? "" : " t") + '">' + notaTxt(l.nota) + '</span><div class="m"><b>' + (w ? "Chamou no WhatsApp" : "Fez o diagnóstico") + '</b><p>' + esc(haQuanto(l.criado_em) + (fr ? " · mais fracos: " + fr : "")) + '</p></div><div class="e">' + (w ? '<button class="sm p" data-lnew="' + l.id + '">Criar contato</button>' : "") + (l.visto ? "" : '<button class="sm ghost" data-lvisto="' + l.id + '">Visto</button>') + "</div></div>";
}
function cardLeads(curto) {
  var nv = leadsNovos(); if (curto && !nv.length) return ""; if (!curto && !D.leads.length) return "";
  var d7 = leadsDias(7, "diagnostico").length, d30 = leadsDias(30, "diagnostico").length, w30 = leadsDias(30, "whatsapp").length;
  var lista = curto ? nv.slice(0, 4) : D.leads.slice(0, 6);
  return '<section class="card"><h2>Do <em>site</em> <small>' + (curto ? plural(nv.length, "novo", "novos") : d7 + " na semana") + "</small></h2>" + (curto ? "" : '<div class="fech" style="margin-bottom:8px"><div><span>Diagnósticos (7 dias)</span><b>' + d7 + "</b></div><div><span>Diagnósticos (30 dias)</span><b>" + d30 + "</b></div><div><span>Chamaram no WhatsApp</span><b>" + w30 + (d30 ? " · " + Math.round(w30 / d30 * 100) + "%" : "") + "</b></div></div>") + lista.map(rowLead).join("") + (curto && nv.length > 1 ? '<button class="sm ghost" data-lvisto="todos" style="margin-top:6px">Marcar todos como vistos</button>' : "") + '<p class="sub" style="margin-top:6px">Anônimo: o site manda só a nota e as áreas. Quem chama no WhatsApp já chega com a nota na mensagem.</p></section>';
}
function marcaLeadVisto(id) {
  var ids = id === "todos" ? leadsNovos().map(function (l) { return l.id; }) : [id];
  ids.forEach(function (x) { var l = D.leads.filter(function (y) { return y.id === x; })[0]; if (l) l.visto = true; grava({ t: "update", col: "leads", id: x, data: { visto: true } }); });
  saveCache(); render();
}
function leadParaContato(id) {
  var l = D.leads.filter(function (x) { return x.id === id; })[0]; if (!l) return; var base = l.ref ? D.leads.filter(function (x) { return x.id === l.ref; })[0] : null;
  openProspect({ nome: "", handle: "", etapa: "conversando", origem: "Site", lead_id: l.id, notas: "Veio do site: diagnóstico nota " + notaTxt(l.nota) + " em " + fmtD(dLocal(l.criado_em)) + "." + (fracasDe(base || l) ? " Mais fracos: " + fracasDe(base || l) + "." : "") });
  setTimeout(function () { var n = $("p-nome"); if (n) n.focus(); }, 50);
}

/* ---------- previsão: se as propostas abertas fecharem ---------- */
var CHANCE = { proposta: 0.5, conversando: 0.2, fechou: 0.8 };
function previsao() {
  var ps = D.prospects.filter(function (p) { return p.etapa === "proposta" || p.etapa === "conversando" || (p.etapa === "fechou" && !(p.cliente_id && find("clientes", p.cliente_id))); });
  var v = PLANOS.trimestral, tudo = ps.length * v, real = ps.reduce(function (a, p) { return a + v * CHANCE[p.etapa]; }, 0);
  return { ps: ps, tudo: tudo, real: Math.round(real / 10) * 10 };
}

/* ---------- fechamento do mês (dias 1 a 5 em Financeiro) ---------- */
function mesPassado() {
  var t = today(), ini = new Date(t.getFullYear(), t.getMonth() - 1, 1), fim = new Date(t.getFullYear(), t.getMonth(), 1), a = iso(ini), b = iso(fim);
  function inM(d) { return d && String(d).slice(0, 10) >= a && String(d).slice(0, 10) < b; }
  function inMts(ts) { return ts && inM(dLocal(ts)); }
  var dms = D.prospects.filter(function (p) { return inM(dmDate(p)); }).length, resp = D.prospects.filter(function (p) { return inM(p.respondeu_em); }).length;
  return { nome: ini.toLocaleDateString("pt-BR", { month: "long" }), rec: D.pagamentos.filter(function (p) { return p.status === "pago" && inM(p.pago_em); }).reduce(function (x, p) { return x + Number(p.valor); }, 0), novos: D.clientes.filter(function (c) { return inMts(c.criado_em); }).length, dms: dms, resp: resp, taxa: dms ? Math.round(resp / dms * 100) : 0, sess: D.sessoes.filter(function (s) { return (s.status === "feita" || s.status === "falta") && inMts(s.inicio); }).length, vids: D.videos.filter(function (v) { return v.status === "entregue" && inMts(v.entregue_em); }).length, diag: D.leads.filter(function (l) { return l.tipo === "diagnostico" && inMts(l.criado_em); }).length, wpp: D.leads.filter(function (l) { return l.tipo === "whatsapp" && inMts(l.criado_em); }).length };
}
function textoMes() { var r = mesPassado(); return "Fechamento de " + r.nome + "\n\nRecebido: " + brl(r.rec) + "\nClientes novos: " + r.novos + "\nProspecção: " + r.dms + " DMs, " + r.resp + " respostas (" + r.taxa + "%)\nMentorias: " + r.sess + " sessões\nEdição: " + r.vids + " vídeos entregues\nSite: " + r.diag + " diagnósticos, " + r.wpp + " chamaram no WhatsApp"; }
function cardMes() {
  var r = mesPassado(), it = [["Recebido", brl(r.rec)], ["Clientes novos", r.novos], ["DMs", r.dms], ["Respostas", r.resp + (r.dms ? " · " + r.taxa + "%" : "")], ["Sessões", r.sess], ["Vídeos", r.vids], ["Diagnósticos no site", r.diag], ["Chamaram no WhatsApp", r.wpp]];
  return '<section class="card full mm"><h2><span><span class="mm-tag">Melhores momentos</span>' + esc(r.nome.charAt(0).toUpperCase() + r.nome.slice(1)) + '</span> <small>mês passado</small></h2><div class="fech">' + it.map(function (x) { return "<div><span>" + x[0] + "</span><b>" + x[1] + "</b></div>"; }).join("") + '</div><button style="width:100%;margin-top:10px" data-act="copy-mes">Copiar resumo do mês</button></section>';
}

/* ---------- busca geral ---------- */
function buscaGeral(q) {
  q = normT(q); if (q.length < 2) return [];
  function tem() { return normT([].slice.call(arguments).join(" ")).indexOf(q) >= 0; }
  var out = [];
  D.clientes.forEach(function (c) { if (tem(c.nome, c.handle, c.plano_nome, c.notas)) out.push({ k: "cli", id: c.id, t: c.nome, s: "Cliente · " + (c.plano_nome || "") + ((c.status || "ativo") !== "ativo" ? " · " + c.status : "") }); });
  D.prospects.forEach(function (p) { if (tem(p.nome, p.handle, p.notas, p.gancho)) out.push({ k: "pro", id: p.id, t: p.nome, s: "Prospecção · " + ETN[p.etapa] + (p.handle ? " · " + p.handle : "") }); });
  D.sessoes.forEach(function (s) { var c = find("clientes", s.cliente_id); if (tem(c && c.nome, s.notas, s.resumo, tarefasDe(s).map(function (t) { return t.t; }).join(" "))) out.push({ k: "ses", id: s.id, t: "Sessão · " + (c ? c.nome : ""), s: fmtDY(dLocal(s.inicio)) + " às " + hm(s.inicio) + " · " + s.status }); });
  D.pagamentos.forEach(function (p) { if (tem(cname(p.cliente_id), p.descricao, String(p.valor))) out.push({ k: "pag", id: p.id, t: cname(p.cliente_id) + " · " + brl(p.valor), s: "Parcela · " + (p.descricao || "") + " · " + fmtDY(p.vencimento) + " · " + p.status }); });
  D.videos.forEach(function (v) { if (tem(cname(v.cliente_id), v.titulo, v.obs)) out.push({ k: "vid", id: v.id, t: v.titulo || "Vídeo", s: "Edição · " + cname(v.cliente_id) + " · " + v.status }); });
  D.roteiros.forEach(function (r) { if (tem(cname(r.cliente_id), r.titulo, r.ideia, r.legenda, rtTexto(r))) out.push({ k: "rot", id: r.id, t: r.titulo, s: "Roteiro · " + cname(r.cliente_id) + " · " + rtEt(r).filter(function (e) { return e[0] === r.status; })[0][1] }); });
  D.gastos.forEach(function (g) { if (tem(g.descricao, g.categoria)) out.push({ k: "gas", id: g.id, t: g.descricao, s: "Minhas contas · " + g.categoria + " · " + fmtDY(g.data) }); });
  return out.slice(0, 40);
}
function openBusca() {
  sheet('<h2>Buscar <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><input id="gs" type="search" placeholder="Nome, @, parcela, tarefa, vídeo…" aria-label="Buscar em todo o app" autocomplete="off"><div id="gs-r" role="list"><p class="sub">Procura em clientes, prospecção, sessões (anotações, resumos e tarefas), parcelas e vídeos.</p></div>');
  setTimeout(function () { var i = $("gs"); if (i) i.focus(); }, 30);
}
function mostraBusca(q) {
  var r = buscaGeral(q), el = $("gs-r"); if (!el) return;
  el.innerHTML = q.trim().length < 2 ? '<p class="sub">Digite pelo menos 2 letras.</p>' : r.length ? r.map(function (x) { return '<div class="row" role="listitem" data-gs="' + x.k + '" data-gid="' + x.id + '" style="cursor:pointer"><div class="m"><b>' + esc(x.t) + "</b><p>" + esc(x.s) + "</p></div></div>"; }).join("") : '<p class="empty">Nada encontrado.</p>';
}
function abreBusca(k, id) {
  closeSheet();
  if (k === "cli") openDetalhe(id);
  else if (k === "pro") { var p = find("prospects", id); if (p) openProspect(p); }
  else if (k === "ses" || k === "pag") { var x = find(k === "ses" ? "sessoes" : "pagamentos", id); if (x) openDetalhe(x.cliente_id); }
  else if (k === "gas") { var g = find("gastos", id); if (g) openGasto(g); }
  else if (k === "vid") { var v = find("videos", id); if (v) openVid(v); }
  else if (k === "rot") openRt(find("roteiros", id));
}

function openParcela(cliId) {
  var at = D.clientes.filter(function (c) { return (c.status || "ativo") === "ativo" || c.id === cliId; });
  if (!at.length) { toast("Cadastre um cliente primeiro"); return; }
  var h = '<h2>Nova parcela <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-pg"><div class="f"><label for="g-c">Cliente</label><select id="g-c" name="cliente_id">' + at.map(function (c) { return '<option value="' + c.id + '"' + (c.id === cliId ? " selected" : "") + ">" + esc(c.nome) + "</option>"; }).join("") + '</select></div><div class="f2"><div class="f"><label for="g-v">Valor (R$)</label><input id="g-v" name="valor" type="number" min="0" step="0.01" inputmode="decimal" required></div><div class="f"><label for="g-d">Vencimento</label><input id="g-d" name="vencimento" type="date" required value="' + tI() + '"></div></div><div class="f"><label for="g-x">Descrição</label><input id="g-x" name="descricao" placeholder="Ex.: Sessão avulsa extra"></div><label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="pago" style="width:22px;min-height:22px"> Já recebi</label><button class="p" type="submit">Adicionar</button></form>';
  sheet(h);
  $("f-pg").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, pago = f.elements.pago.checked, row = { cliente_id: f.elements.cliente_id.value, valor: Number(f.elements.valor.value) || 0, vencimento: f.elements.vencimento.value, descricao: f.elements.descricao.value.trim() || null, status: pago ? "pago" : "pendente", pago_em: pago ? tI() : null };
    row.id = novoId(); row.owner = user.id;
    grava({ t: "insert", col: "pagamentos", data: row }).then(function (r) { if (!r.ok) { toast("Não salvou: " + r.error.message); return; } D.pagamentos.push(row); saveCache(); if (cliId) openDetalhe(cliId); else closeSheet(); render(); toast("Parcela adicionada" + (r.fila ? " (salvo no aparelho)" : "")); });
  });
}



/* ---------- Asana (via Edge Function; a chave fica no servidor) ---------- */
function asanaCall(op, extra) { return sb.auth.getSession().then(function (s) { if (!s.data.session) throw new Error("login"); return fetch(FN_ASANA, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.data.session.access_token }, body: JSON.stringify(Object.assign({ op: op }, extra || {})) }).then(function (r) { return r.json(); }); }); }
function asanaHoje() {
  if (!online) return;
  asanaCall("hoje").then(function (r) { if (r && r.ok) { AS.ok = true; AS.tarefas = r.tarefas || []; AS.erro = ""; } else { AS.ok = false; AS.erro = (r && (r.error || r.motivo)) || "erro"; } render(); }, function () { AS.erro = "rede"; });
}
function asanaProjeto(gid, force) {
  if (!gid || (!force && AS.proj[gid])) return;
  AS.proj[gid] = AS.proj[gid] || { carregando: true, tarefas: [] };
  asanaCall("projeto", { gid: gid }).then(function (r) { AS.proj[gid] = { tarefas: (r && r.ok && r.tarefas) || [], erro: r && !r.ok ? r.error || r.motivo : "" }; render(); if (det) openDetalhe(det, true); }, function () { AS.proj[gid] = { tarefas: [], erro: "rede" }; });
}
function rowTarefa(t) {
  var d = t.vence ? diff(tI(), t.vence) : null;
  return '<div class="row"><span class="cd ' + (d == null ? "" : d < 0 ? "l" : d === 0 ? "t" : d <= 2 ? "s" : "") + '">' + (d == null ? "—" : d < 0 ? "há " + (-d) + " d" : d === 0 ? "hoje" : d === 1 ? "amanhã" : fmtD(t.vence)) + '</span><div class="m"><b>' + esc(t.nome) + "</b><p>" + esc((t.projeto || "Minhas tarefas").replace(/ — .*$/, "")) + (t.link ? ' · <a href="' + esc(t.link) + '" target="_blank" rel="noopener" style="color:var(--blue)">abrir no Asana</a>' : "") + '</p></div><button class="sm" data-aok="' + t.gid + '">Concluir</button></div>';
}
function cardAsana() {
  if (AS.ok === false && AS.erro === "sem_chave") return "";
  if (AS.ok === false) return '<section class="card"><h2>Asana</h2><p class="sub">' + (AS.erro === "chave_invalida" ? "A chave do Asana foi recusada (expirou ou foi revogada). Gere outra e troque no Supabase." : "Não consegui falar com o Asana agora.") + "</p></section>";
  if (AS.ok == null) return "";
  return '<section class="card"><h2>Asana <small>' + (AS.tarefas.length ? plural(AS.tarefas.length, "tarefa", "tarefas") + " até amanhã" : "em dia") + "</small></h2>" + (AS.tarefas.length ? AS.tarefas.slice(0, 8).map(rowTarefa).join("") : '<p class="sub">Nada vencendo hoje ou amanhã.</p>') + "</section>";
}
function asanaConcluir(gid, el) {
  el.disabled = true; el.textContent = "…";
  asanaCall("concluir", { gid: gid }).then(function (r) {
    if (!r || !r.ok) { el.disabled = false; el.textContent = "Concluir"; toast("Não consegui concluir no Asana"); return; }
    AS.tarefas = AS.tarefas.filter(function (t) { return t.gid !== gid; }); Object.keys(AS.proj).forEach(function (k) { AS.proj[k].tarefas = (AS.proj[k].tarefas || []).filter(function (t) { return t.gid !== gid; }); });
    render(); if (det) openDetalhe(det, true); toast("Concluída no Asana ✓");
  }, function () { el.disabled = false; el.textContent = "Concluir"; toast("Sem conexão"); });
}

/* ================= Fase 3: edição, resultados e semana ================= */
/* ---------- edição ---------- */
var VST = [["recebido", "Recebido"], ["editando", "Editando"], ["ajuste", "Ajuste pedido"], ["entregue", "Enviado ao cliente"]];
function prazo48(ts) { var d = new Date(ts), h = 48; if (isNaN(d)) return null; while (h > 0) { d = new Date(d.getTime() + 3600000); var w = d.getDay(); if (w !== 0 && w !== 6) h--; } return d; }
function horasAte(d) { return (d - new Date()) / 3600000; }
function videosSemana() { var ws = weekStart(new Date()), we = addDays(ws, 7); return D.videos.filter(function (v) { var d = new Date(v.recebido); return d >= ws && d < we; }); }
function edicaoClientes() { return ativos().filter(function (c) { return c.edicao; }); }
function videosAbertos() { return D.videos.filter(function (v) { return v.status !== "entregue"; }).sort(function (a, b) { return a.recebido < b.recebido ? -1 : 1; }); }
function prazoChip(v) {
  var pz = prazo48(v.status === "ajuste" && v.ajuste_em || v.recebido), h = horasAte(pz);
  return '<span class="chip ' + (h < 0 ? "r" : h <= 24 ? "w" : "b") + '">' + (h < 0 ? "atrasado" : h < 1 ? "vence já" : "faltam " + (h < 24 ? Math.round(h) + " h" : nf(h / 24, h / 24 < 10 ? 1 : 0) + " d")) + "</span>";
}
/* Edição por cliente (31/12/2026): o app organiza e avisa; quem edita é a sessão de cada cliente no Claude.
   status "entregue" = enviado ao cliente (assim os contadores antigos seguem valendo); aprovado_em e postado_em contam o resto. */
var EDF = ["Pré-jogo", "Pós-jogo", "Notícia", "Curiosidades", "Opinião", "Vlog"];
var EDC = [["nomes", "Nomes e números conferidos"], ["legenda", "Legenda certa com a voz"], ["marca", "Cores e assinatura do cliente"], ["capa", "Capa pronta"]];
var EDE = { recebido: "Recebido", editando: "Editando", ajuste: "Ajuste pedido", cliente: "Com o cliente", aprovado: "Aprovado", postado: "Postado" };
function etapaV(v) { return v.status !== "entregue" ? v.status : v.postado_em ? "postado" : v.aprovado_em ? "aprovado" : "cliente"; }
function enviadoV(v) { return v.enviado_em || v.entregue_em || v.recebido; }
function estilo(c) { var e = (c && c.estilo_edicao) || {}; return { cores: e.cores || [], formatos: e.formatos || [], legenda: e.legenda || "", abertura: e.abertura || "", assinatura: e.assinatura || "", evitar: e.evitar || "", obs: e.obs || "", refs: e.refs || [], semana: Number(e.semana) || 0 }; }
function temEstilo(c) { var e = estilo(c); return !!(e.cores.length || e.formatos.length || e.legenda || e.abertura || e.assinatura || e.evitar || e.obs || e.refs.length); }
function edCor(x) { return /^#[0-9a-f]{6}$/i.test(x || "") ? x : ""; }
function edAv(c) { var k = edCor(estilo(c).cores[0]) || "#1d4fb8", n = parseInt(k.slice(1), 16), l = (n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114; return '<span class="ed-av" style="background:' + k + ";color:" + (l > 150 ? "#14140f" : "#fff") + '">' + esc(iniciais(c.nome)) + "</span>"; }
function edSemana(c) { var n = videosSemana().filter(function (v) { return v.cliente_id === c.id; }).length, s = estilo(c).semana; return s ? n + " de " + plural(s, "vídeo", "vídeos") + " na semana" : plural(n, "vídeo", "vídeos") + " na semana"; }
function chipV(v) {
  var e = etapaV(v); if (e === "aprovado" || e === "postado") return '<span class="chip g">' + EDE[e].toLowerCase() + "</span>";
  if (e === "cliente") { var d = diff(dLocal(enviadoV(v)), tI()); return '<span class="chip ' + (d >= 2 ? "w" : "b") + '">' + (d >= 2 ? "sem resposta há " + d + " dias" : "enviado " + quando(enviadoV(v))) + "</span>"; }
  return prazoChip(v);
}
function rowVideo(v, semNome) {
  var e = etapaV(v), b = e === "recebido" ? ["data-vst=\"editando\"", "Comecei", ""] : e === "editando" || e === "ajuste" ? ["", "Enviar", " p"] : e === "cliente" ? ["", "Resposta", ""] : null;
  return '<div class="row ed-r"><div class="m" data-vdet="' + v.id + '" style="cursor:pointer"><b>' + esc(v.titulo || "Vídeo sem título") + "</b><p>" + esc([semNome === true ? "" : first(cname(v.cliente_id)), v.tipo, e === "ajuste" ? "ajuste pedido" : "", v.versao > 1 ? "versão " + v.versao : ""].filter(Boolean).join(" · ") || EDE[e]) + "</p>" + chipV(v) + "</div>" + (b ? '<button class="sm' + b[2] + '" ' + (b[0] ? b[0] + ' data-id="' : 'data-vdet="') + v.id + '">' + b[1] + "</button>" : "") + "</div>";
}
V.edicao = function () {
  var lim = cfg("limite_videos", 3), vs = videosSemana().length, l14 = addDays(today(), -14).toISOString();
  var vv = D.videos.filter(function (v) { return v.status !== "entregue" || etapaV(v) === "cliente" || etapaV(v) === "aprovado" || (v.postado_em || "") >= l14; });
  var cs = edicaoClientes().concat(D.clientes.filter(function (c) { return !(c.edicao && (c.status || "ativo") === "ativo") && vv.some(function (v) { return v.cliente_id === c.id; }); }));
  var ab = function (c) { return videosAbertos().concat(D.videos.filter(function (v) { return etapaV(v) === "cliente"; })).filter(function (v) { return !c || v.cliente_id === c.id; }); };
  if (ui.edCli && !cs.some(function (c) { return c.id === ui.edCli; })) ui.edCli = "";
  var sel = ui.edCli ? find("clientes", ui.edCli) : null;
  var h = '<h1>Edição <button class="sm p" data-vnew="1">+ Vídeo</button></h1><div class="full ed">';
  h += '<div class="seg pills ed-f"><button data-edcli="" aria-pressed="' + !sel + '">Todos ' + (ab().length || "") + "</button>" + cs.map(function (c) { var n = ab(c).length; return '<button data-edcli="' + c.id + '" aria-pressed="' + (sel === c) + '">' + esc(first(c.nome)) + (n ? " " + n : "") + "</button>"; }).join("") + "</div>";
  h += '<p class="sub ed-s">' + (vs > lim ? '<b class="ed-w">' + vs + " vídeos na semana, acima do limite de " + lim + "</b>" : vs + " de " + lim + " vídeos na semana") + " · prazo de 48 h úteis, 1 ajuste</p>";
  if (!cs.length) return h + '<p class="empty">Nenhum cliente ativo com edição. Ligue "Com edição" na ficha do cliente.</p></div>';
  var ord = { ajuste: 0, editando: 1, recebido: 2, cliente: 3, aprovado: 4, postado: 5 };
  var lista = function (c) { return vv.filter(function (v) { return v.cliente_id === c.id; }).sort(function (a, b) { return ord[etapaV(a)] - ord[etapaV(b)] || (a.recebido < b.recebido ? -1 : 1); }); };
  if (sel) return h + '<div class="ed-2">' + cardEstilo(sel) + '<section class="card"><h2>Vídeos <small>' + edSemana(sel) + "</small></h2>" + (lista(sel).map(function (v) { return rowVideo(v, true); }).join("") || '<p class="sub">Nenhum vídeo por aqui. Toque em + Vídeo quando chegar o próximo.</p>') + "</section></div></div>";
  var cols = [["Recebido", ["recebido"]], ["Editando", ["ajuste", "editando"]], ["Com o cliente", ["cliente"]], ["Aprovado", ["aprovado", "postado"]]];
  h += '<div class="ed-q">' + cols.map(function (k) { var it = vv.filter(function (v) { return k[1].indexOf(etapaV(v)) >= 0; }).sort(function (a, b) { return ord[etapaV(a)] - ord[etapaV(b)] || (a.recebido < b.recebido ? -1 : 1); }); return "<div><h3>" + k[0] + " <small>" + it.length + "</small></h3>" + (it.map(function (v) { var c = find("clientes", v.cliente_id); return '<button class="ed-c" data-vdet="' + v.id + '"><small>' + (c ? edAv(c) + esc(first(c.nome)) : "Cliente") + (v.tipo ? " · " + esc(v.tipo) : "") + "</small><b>" + esc(v.titulo || "Vídeo sem título") + "</b>" + chipV(v) + "</button>"; }).join("") || '<p class="ed-0">Nada aqui</p>') + "</div>"; }).join("") + "</div>";
  h += '<div class="ed-l">' + cs.map(function (c) { var it = lista(c).filter(function (v) { return etapaV(v) !== "postado"; }); return '<section class="card"><button class="ed-h" data-edcli="' + c.id + '">' + edAv(c) + "<span><b>" + esc(c.nome) + "</b><small>" + edSemana(c) + "</small></span><i>" + (temEstilo(c) ? "Ver estilo" : "Definir estilo") + "</i></button>" + (it.map(function (v) { return rowVideo(v, true); }).join("") || '<p class="sub ed-n">Nenhum vídeo na fila.</p>') + "</section>"; }).join("") + "</div>";
  return h + "</div>";
};
function cardEstilo(c) {
  var e = estilo(c), n = esc(first(c.nome));
  var h = '<section class="card"><h2>Estilo de edição <button class="sm" data-edest="' + c.id + '">' + (temEstilo(c) ? "Editar" : "Definir") + "</button></h2>";
  if (!temEstilo(c)) return h + '<p class="sub">Salve uma vez as cores, os formatos e o que evitar nos vídeos de ' + n + ". O pedido para o Claude já sai com isso.</p></section>";
  var L = [["Formatos", esc(e.formatos.join(", "))], ["Cores", e.cores.filter(edCor).map(function (k) { return '<i class="ed-cor" style="background:' + k + '" title="' + k + '"></i>'; }).join("")], ["Legenda", esc(e.legenda)], ["Abertura", esc(e.abertura)], ["Assinatura", esc(e.assinatura)], ["Evitar", esc(e.evitar)], ["Observações", esc(e.obs)], ["Referências", e.refs.map(function (r, i) { return /^https:\/\//.test(r) ? '<a href="' + esc(r) + '" target="_blank" rel="noopener">Vídeo ' + (i + 1) + "</a>" : esc(r); }).join(" · ")]];
  return h + '<dl class="ed-dl">' + L.filter(function (x) { return x[1]; }).map(function (x) { return "<dt>" + x[0] + "</dt><dd>" + x[1] + "</dd>"; }).join("") + "</dl></section>";
}
function openEstilo(c) {
  var e = estilo(c), fs = EDF.concat(e.formatos.filter(function (x) { return EDF.indexOf(x) < 0; }));
  var tx = function (k, r, ph) { return '<div class="f"><label for="es-' + k + '">' + r + '</label><textarea id="es-' + k + '" name="' + k + '" rows="2" placeholder="' + ph + '">' + esc(k === "refs" ? e.refs.join("\n") : e[k]) + "</textarea></div>"; };
  sheet('<h2>Estilo de ' + esc(first(c.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-es"><div class="f"><span class="ed-lb">Formatos</span><div class="ed-ck">' + fs.map(function (x) { return '<label><input type="checkbox" name="fmt" value="' + esc(x) + '"' + (e.formatos.indexOf(x) >= 0 ? " checked" : "") + "> " + esc(x) + "</label>"; }).join("") + '</div></div><div class="f2"><div class="f"><label for="es-out">Outro formato</label><input id="es-out" name="out" placeholder="Ex.: Bastidores"></div><div class="f"><label for="es-sem">Vídeos por semana</label><input id="es-sem" name="semana" type="number" min="0" max="20" inputmode="numeric" value="' + (e.semana || "") + '"></div></div>' +
    '<div class="f"><label for="es-cores">Cores (códigos separados por espaço)</label><input id="es-cores" name="cores" placeholder="#0B2A3C #F2F6F5" value="' + esc(e.cores.join(" ")) + '"></div>' + tx("legenda", "Legenda", "Palavra por palavra, em maiúsculas") + tx("abertura", "Abertura", "Como o vídeo começa") + tx("assinatura", "Assinatura", "@ no fim, logo") + tx("evitar", "O que evitar", "Música alta, emoji") + tx("obs", "Observações", "O que esta pessoa costuma pedir") + tx("refs", "Links de referência (um por linha)", "https://") + '<button class="p" type="submit">Salvar estilo</button></form>');
  $("f-es").addEventListener("submit", function (ev) {
    ev.preventDefault(); var f = ev.target.elements, v = function (k) { return f[k].value.trim(); };
    var fm = [].slice.call(ev.target.querySelectorAll("[name=fmt]:checked")).map(function (x) { return x.value; }); if (v("out") && fm.indexOf(v("out")) < 0) fm.push(v("out"));
    var cores = v("cores").split(/[\s,;]+/).filter(Boolean).map(function (x) { return (x.charAt(0) === "#" ? x : "#" + x).toUpperCase(); }), ruim = cores.filter(function (x) { return !edCor(x); });
    if (ruim.length) { toast("Cor inválida: " + ruim[0] + ". Use o formato #0B2A3C"); return; }
    closeSheet(); upd("clientes", c.id, { estilo_edicao: { formatos: fm, semana: Number(v("semana")) || 0, cores: cores, legenda: v("legenda"), abertura: v("abertura"), assinatura: v("assinatura"), evitar: v("evitar"), obs: v("obs"), refs: v("refs").split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean) } }, "Estilo salvo");
  });
}
function pedidoV(v) {
  var c = find("clientes", v.cliente_id) || {}, e = estilo(c), aj = v.status === "ajuste", L = [aj ? "Ajuste no vídeo de " + c.nome + ": " + (v.titulo || "sem título") + " (versão " + (v.versao || 2) + ")" : "Vídeo novo de " + c.nome + ": " + (v.titulo || "sem título")];
  if (aj) L.push("", "O que mudar: " + (v.ajuste_txt || "[descreva o ajuste]"), "Mude só isso e mantenha o resto igual.");
  if (v.tipo) L.push("Formato: " + v.tipo);
  if (v.obs) L.push("Observações: " + v.obs);
  var rv = D.roteiros.filter(function (r) { return r.video_id === v.id; })[0]; if (rv && !aj) L.push("", "Roteiro aprovado (use para conferir nomes e números; a legenda segue a voz):", rtTexto(rv)); if (rv && rv.tela && rv.modo !== "livre" && !aj) L.push("Na tela: " + rv.tela);
  var S = [["Cores", e.cores.join(", ")], ["Legenda", e.legenda], ["Abertura", e.abertura], ["Assinatura", e.assinatura], ["Evitar", e.evitar], ["Preferências", e.obs], ["Referências", e.refs.join(" ")]].filter(function (x) { return x[1]; });
  if (S.length && !aj) L.push("", "Estilo salvo:", S.map(function (x) { return "- " + x[0] + ": " + x[1]; }).join("\n"));
  L.push("", aj ? "Siga o regras-e-decisoes.txt e me mostre a versão nova antes de finalizar." : "Siga o regras-e-decisoes.txt e o tema deste cliente. Comece pelo passo 1 (transcrever, conferir formato e números, listar as imagens que faltam) e espere o meu ok antes de editar.");
  return L.join("\n");
}
function msgV(v, cobra) {
  var c = find("clientes", v.cliente_id) || {}, t = v.titulo ? ' "' + v.titulo + '"' : "", oi = "Oi, " + first(c.nome) + "! ";
  if (cobra) return oi + "Conseguiu ver o vídeo" + t + "? Me diz se posso considerar aprovado ou se quer algum ajuste.";
  return oi + (v.versao > 1 ? "O vídeo" + t + " já está com o ajuste que você pediu." : "O vídeo" + t + " está pronto.") + " Mando em documento para não perder qualidade.\n\nVeja e me diga: posso considerar aprovado" + (v.ajuste_usado ? "?" : " ou quer algum ajuste?");
}
function openVid(v) {
  if (!v) return; var c = find("clientes", v.cliente_id) || {}, e = etapaV(v), n = esc(first(c.nome)), ed = e === "editando" || e === "ajuste", cf = v.conferido || {}, zap = wa(c.whatsapp);
  var ps = ["Recebido", "Editando", "Com o cliente", "Aprovado", "Postado"], at = { recebido: 0, editando: 1, ajuste: 1, cliente: 2, aprovado: 3, postado: 4 }[e];
  var h = "<h2>" + esc(v.titulo || "Vídeo sem título") + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub ed-s">' + esc([c.nome, v.tipo, "versão " + (v.versao || 1), "recebido " + quando(v.recebido)].filter(Boolean).join(" · ")) + '</p><ol class="ed-p">' + ps.map(function (x, i) { return "<li" + (i < at ? ' class="ok"' : i === at ? ' class="at" aria-current="step"' : "") + ">" + (i === 1 && e === "ajuste" ? "Ajuste" : x) + "</li>"; }).join("") + "</ol>" + (e === "aprovado" || e === "postado" ? "" : '<div class="ed-pz">' + chipV(v) + "</div>");
  if (v.obs) h += '<p class="msg">' + esc(v.obs) + "</p>";
  var rv = D.roteiros.filter(function (r) { return r.video_id === v.id; })[0]; if (rv) h += '<div class="ed-b" style="margin-top:0"><button data-rt="abre" data-id="' + rv.id + '">Ver o roteiro</button>' + (String(rv.legenda || "").trim() ? '<button data-rt="legcopia" data-id="' + rv.id + '">Copiar legenda</button>' : "") + "</div>";
  if (v.ajuste_txt && v.versao > 1) h += '<p class="msg"><b>Ajuste pedido:</b> ' + esc(v.ajuste_txt) + "</p>";
  if (e === "recebido" || ed) h += '<section class="card"><h2>1. Editar no Claude</h2><p class="sub">Copie o pedido e cole na conversa de vídeos de ' + n + '.</p><div class="ed-b">' + (e === "recebido" ? '<button class="p" data-vped="' + v.id + '">Copiar pedido e começar</button>' : '<button data-vped="' + v.id + '">Copiar pedido</button>') + "</div></section>";
  if (ed) h += '<section class="card"><h2>2. Conferir</h2>' + EDC.map(function (x) { return '<label class="ed-k"><input type="checkbox" data-vconf="' + x[0] + '" data-id="' + v.id + '"' + (cf[x[0]] ? " checked" : "") + "> " + x[1] + "</label>"; }).join("") + "</section>";
  if (ed || e === "cliente") {
    h += '<section class="card"><h2>' + (ed ? "3. Enviar para " + n : "Cobrar resposta") + "</h2>";
    h += zap ? '<textarea id="vd-m" rows="6" aria-label="Mensagem">' + esc(msgV(v, !ed)) + '</textarea><a class="btn ed-z" id="vd-wa" target="_blank" rel="noopener" href="' + esc(zap + "?text=" + encodeURIComponent(msgV(v, !ed))) + '">Abrir WhatsApp de ' + n + "</a>" + (ed ? '<p class="sub">Envie a mensagem e depois anexe o vídeo: clipe, <b>Documento</b>. Assim ele vai sem perder qualidade.</p>' : "") : '<form id="f-zp" class="ed-zf"><label for="zp-n">Falta o WhatsApp de ' + n + '. Salve uma vez:</label><input id="zp-n" type="tel" inputmode="tel" autocomplete="off" placeholder="(21) 90000-0000" required><button class="p" type="submit">Salvar número</button></form>';
    if (ed) h += '<div class="ed-b"><button class="p" data-vst="entregue" data-id="' + v.id + '">Já enviei o vídeo</button></div>';
    h += "</section>";
  }
  if (e === "cliente") h += '<section class="card"><h2>O que ' + n + ' respondeu?</h2><div class="ed-b"><button class="p" data-vst="aprovado" data-id="' + v.id + '">Aprovou</button>' + '<button data-vaj="' + v.id + '">Pediu ajuste</button></div>' + (v.ajuste_usado ? '<p class="sub">A rodada de ajuste combinada já foi usada.</p>' : "") + "</section>";
  if (e === "aprovado") h += '<section class="card"><h2>Aprovado</h2><p class="sub">Quando for ao ar, marque aqui.</p><div class="ed-b"><button class="p" data-vst="postado" data-id="' + v.id + '">Já foi postado</button></div></section>';
  h += '<button class="ghost" data-vedit="' + v.id + '" style="width:100%">Editar dados ou apagar</button>';
  sheet(h);
  var m = $("vd-m"); if (m) m.addEventListener("input", function () { $("vd-wa").href = zap + "?text=" + encodeURIComponent(m.value); });
  var z = $("f-zp"); if (z) z.addEventListener("submit", function (ev) { ev.preventDefault(); var x = $("zp-n").value.trim(); if (x.replace(/\D/g, "").length < 10) { toast("Número com DDD, por favor"); return; } upd("clientes", c.id, { whatsapp: x }, "WhatsApp salvo"); openVid(v); });
}
function openAjuste(v) {
  sheet('<h2>Ajuste pedido <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-aj"><div class="f"><label for="aj-t">O que ' + esc(first(cname(v.cliente_id))) + ' pediu</label><textarea id="aj-t" rows="4" required placeholder="Cole a resposta ou escreva em uma frase"></textarea></div><button class="p" type="submit">Registrar ajuste</button></form>');
  $("aj-t").focus();
  $("f-aj").addEventListener("submit", function (ev) { ev.preventDefault(); upd("videos", v.id, { status: "ajuste", ajuste_usado: true, ajuste_txt: $("aj-t").value.trim(), ajuste_em: new Date().toISOString(), versao: (v.versao || 1) + 1, conferido: {}, aprovado_em: null, postado_em: null }, "Ajuste registrado"); openVid(v); });
}
function vAcao(id, st) {
  var v = find("videos", id), ag = new Date().toISOString(), aberto = !!$("sheet"), up;
  if (st === "entregue") up = { status: "entregue", entregue_em: v.entregue_em || ag, enviado_em: ag, aprovado_em: null, postado_em: null };
  else if (st === "aprovado") up = { aprovado_em: ag }; else if (st === "postado") up = { postado_em: ag }; else up = { status: st };
  upd("videos", id, up, { entregue: "Enviado ✓ Agora é esperar a resposta", aprovado: "Aprovado ✓", postado: "Postado ✓", editando: "Bom trabalho!" }[st]);
  if (st === "postado") closeSheet(); else if (aberto) openVid(v);
}
function openVideo(v, cid) {
  var ec = edicaoClientes(); if (!v && !ec.length) { toast("Nenhum cliente ativo com edição"); return; }
  var opts = (v ? D.clientes : ec), d0 = v ? new Date(v.recebido) : new Date(), dt = iso(d0) + "T" + pad(d0.getHours()) + ":" + pad(d0.getMinutes());
  var h = '<h2>' + (v ? "Vídeo" : "Vídeo recebido") + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-v"><div class="f"><label for="v-c">Cliente</label><select id="v-c" name="cliente_id">' + opts.map(function (c) { return '<option value="' + c.id + '"' + (v && v.cliente_id === c.id ? " selected" : "") + ">" + esc(c.nome) + "</option>"; }).join("") + '</select></div><div class="f"><label for="v-t">Vídeo</label><input id="v-t" name="titulo" placeholder="Tema ou título do reel" value="' + esc(v && v.titulo || "") + '"></div><div class="f"><label for="v-f">Formato</label><select id="v-f" name="tipo"></select></div><div class="f2"><div class="f"><label for="v-r">Recebido em</label><input id="v-r" name="recebido" type="datetime-local" required value="' + dt + '"></div>' + (v ? '<div class="f"><label for="v-s">Situação</label><select id="v-s" name="status">' + VST.map(function (o) { return '<option value="' + o[0] + '"' + (v.status === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" : "") + "</div>" + (v ? '<label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="ajuste_usado" style="width:22px;min-height:22px"' + (v.ajuste_usado ? " checked" : "") + "> Rodada de ajuste já usada</label>" : "") + '<div class="f"><label for="v-o">Observações</label><textarea id="v-o" name="obs">' + esc(v && v.obs || "") + '</textarea></div><button class="p" type="submit">' + (v ? "Salvar" : "Adicionar") + "</button>" + (v ? '<button type="button" class="danger" data-vdel="' + v.id + '">Apagar vídeo</button>' : "") + "</form>";
  sheet(h);
  var fmtV = function () { var c = find("clientes", $("v-c").value), l = estilo(c).formatos; if (!l.length) l = EDF; if (v && v.tipo && l.indexOf(v.tipo) < 0) l = l.concat(v.tipo); var a = $("v-f").value || (v && v.tipo) || ""; $("v-f").innerHTML = '<option value="">Decidir depois</option>' + l.map(function (x) { return "<option" + (x === a ? " selected" : "") + ">" + esc(x) + "</option>"; }).join(""); };
  if (!v && (cid || (ui.edCli && route() === "edicao"))) $("v-c").value = cid || ui.edCli;
  fmtV(); $("v-c").addEventListener("change", fmtV);
  $("f-v").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = { cliente_id: f.elements.cliente_id.value, titulo: f.elements.titulo.value.trim() || null, tipo: f.elements.tipo.value || null, recebido: new Date(f.elements.recebido.value).toISOString(), obs: f.elements.obs.value.trim() || null };
    if (v) { data.status = f.elements.status.value; data.ajuste_usado = f.elements.ajuste_usado.checked; if (data.status === "entregue" && !v.entregue_em) data.entregue_em = data.enviado_em = new Date().toISOString(); }
    if (!v) { data.id = novoId(); data.owner = user.id; data.status = "recebido"; data.ajuste_usado = false; }
    grava(v ? { t: "update", col: "videos", id: v.id, data: data } : { t: "insert", col: "videos", data: data }).then(function (r) {
      if (!r.ok) { toast("Não salvou: " + r.error.message); return; }
      if (v) Object.assign(find("videos", v.id), data); else D.videos.push(data);
      saveCache(); closeSheet(); render(); var n = videosSemana().length, l = cfg("limite_videos", 3), pz = prazo48(data.recebido || v.recebido);
      toast((v ? "Salvo" : n > l ? "Adicionado. Atenção: " + n + " vídeos na semana, acima do limite de " + l : "Vídeo adicionado · prazo " + fmtD(iso(pz)) + " " + hm(pz.toISOString())) + (r.fila ? " (salvo no aparelho)" : ""));
    });
  });
}

/* ---------- roteiros por cliente (31/12/2026) ----------
   Vem antes do vídeo: ideia, escrevendo, com o cliente, aprovado e gravado. O texto salva sozinho enquanto o Gabriel escreve.
   Quem ajuda a escrever é o Muse: o app copia o pedido e lê a resposta colada. */
var RTE = [["ideia", "Ideia"], ["escrevendo", "Escrevendo"], ["cliente", "Com o cliente"], ["aprovado", "Aprovado"], ["gravado", "Gravado"]];
var RTB = [["gancho", "Gancho", "Os primeiros 3 segundos"], ["corpo", "Desenvolvimento", "O que a pessoa conta"], ["final", "Chamada final", "O que pedir a quem assistiu"], ["tela", "Na tela", "Imagens, textos e números. Não entra no tempo de fala"]];
var RTM = {
  "Pré-jogo": ["O que está em jogo hoje, em uma frase", "Momento dos dois times, um dado e um jogador para observar", "Qual é o seu palpite?"],
  "Pós-jogo": ["O lance ou a decisão que explica o resultado", "O que mudou o jogo, um número e o que vem agora", "Concorda? Conta nos comentários"],
  "Notícia": ["A notícia em uma frase", "O que aconteceu, por que importa e o que falta saber. Diga a fonte", "Você já sabia?"],
  "Curiosidades": ["A curiosidade mais forte primeiro", "2 ou 3 fatos curtos, do bom para o melhor", "Manda para quem gosta de futebol"],
  "Opinião": ["Sua opinião, sem rodeio", "O motivo, um exemplo e o outro lado", "Concorda ou discorda?"],
  "Vlog": ["Onde você está e o que vai acontecer", "Os momentos do dia, em ordem", "O que você quer ver no próximo?"]
};
/* tipos (01/01/2027): vídeo, carrossel (slides com texto e imagem) e foto (texto na foto + legenda) */
var RTT = { video: "Vídeo", carrossel: "Carrossel", foto: "Foto" };
function rtTipo(r) { return RTT[r.tipo] ? r.tipo : "video"; }
function rtEt(r) { return RTE.map(function (e) { return e[0] === "gravado" && rtTipo(r) !== "video" ? ["gravado", "Arte pronta"] : e; }); }
function rtRot(r) { return [rtTipo(r) === "video" ? "" : RTT[r.tipo], r.formato].filter(Boolean).join(" · "); }
function rtSl(r) { return (Array.isArray(r.slides) ? r.slides : []).map(function (x) { return { t: String(x && x.t || ""), i: String(x && x.i || "") }; }); }
function rtPal(x) { return (String(x || "").match(/[A-Za-zÀ-ÿ0-9][^\s]*/g) || []).length; }
function rtTexto(r) {
  var k = rtTipo(r); if (k === "carrossel") return rtSl(r).map(function (x) { return x.t.trim(); }).filter(Boolean).join("\n\n"); if (k === "foto") return [r.tela, r.legenda].filter(Boolean).join("\n\n");
  return r.modo === "livre" ? r.livre || "" : [r.gancho, r.corpo, r.final].filter(Boolean).join("\n\n");
}
/* 150 palavras por minuto; trechos entre [colchetes] são marcação e não contam */
function rtSeg(r) { return rtTipo(r) !== "video" ? 0 : Math.round((rtTexto(r).replace(/\[[^\]]*\]/g, " ").match(/[A-Za-zÀ-ÿ0-9][^\s]*/g) || []).length / 2.5); }
function rtTempo(s) { return s < 60 ? s + " s" : Math.floor(s / 60) + " min" + (s % 60 ? " " + pad(s % 60) + " s" : ""); }
function rtParado(r) { return r.status === "cliente" && r.enviado_em ? diff(dLocal(r.enviado_em), tI()) : 0; }
function rtChip(r) {
  if (r.status === "cliente") { var d = rtParado(r); return '<span class="chip ' + (d >= 2 ? "w" : "b") + '">' + (d >= 2 ? "sem resposta há " + d + " dias" : "enviado " + quando(r.enviado_em)) + "</span>"; }
  var vd = rtTipo(r) === "video"; if (r.status === "aprovado") return '<span class="chip g">' + (vd ? "pronto para gravar" : "pronto para a arte") + "</span>";
  if (r.status === "gravado") return '<span class="chip g">' + (vd ? "gravado" : "arte pronta") + "</span>";
  if (!vd && rtTexto(r).trim()) return '<span class="chip b">' + (r.tipo === "carrossel" ? plural(rtSl(r).length, "slide", "slides") : "foto") + (r.pedido && r.status === "escrevendo" ? " · mudança pedida" : "") + "</span>";
  var s = rtSeg(r); return s ? '<span class="chip b">' + rtTempo(s) + (r.pedido && r.status === "escrevendo" ? " · mudança pedida" : "") + "</span>" : '<span class="chip">sem texto ainda</span>';
}
function rtLinha(r, semNome) {
  var b = { ideia: ["Escrever", ""], escrevendo: ["Continuar", ""], cliente: ["Resposta", ""], aprovado: ["Abrir", " p"], gravado: ["Ver", ""] }[r.status];
  return '<div class="row ed-r"><div class="m" data-rt="abre" data-id="' + r.id + '" style="cursor:pointer"><b>' + esc(r.titulo) + "</b><p>" + esc([semNome ? "" : first(cname(r.cliente_id)), rtRot(r)].filter(Boolean).join(" · ") || "Sem formato") + "</p>" + rtChip(r) + '</div><button class="sm' + b[1] + '" data-rt="abre" data-id="' + r.id + '">' + b[0] + "</button></div>";
}
V.roteiros = function () {
  var cs = ativos().concat(D.clientes.filter(function (c) { return (c.status || "ativo") !== "ativo" && D.roteiros.some(function (r) { return r.cliente_id === c.id; }); }));
  if (ui.rtCli && !cs.some(function (c) { return c.id === ui.rtCli; })) ui.rtCli = "";
  var rr = D.roteiros.filter(function (r) { return !ui.rtCli || r.cliente_id === ui.rtCli; }).sort(function (a, b) { return (a.atualizado_em || "") < (b.atualizado_em || "") ? 1 : -1; }), ab = rr.filter(function (r) { return r.status !== "gravado"; }), gv = rr.filter(function (r) { return r.status === "gravado"; });
  var h = '<h1>Roteiros <button class="sm p" data-rt="novo">+ Roteiro</button></h1><div class="full ed">';
  if (!cs.length) return h + '<p class="empty">Cadastre um cliente para escrever o primeiro roteiro.</p></div>';
  h += '<div class="seg pills ed-f"><button data-rt="cli" data-c="" aria-pressed="' + !ui.rtCli + '">Todos</button>' + cs.map(function (c) { var n = D.roteiros.filter(function (r) { return r.cliente_id === c.id && r.status !== "gravado"; }).length; return '<button data-rt="cli" data-c="' + c.id + '" aria-pressed="' + (ui.rtCli === c.id) + '">' + esc(first(c.nome)) + (n ? " " + n : "") + "</button>"; }).join("") + "</div>";
  if (!rr.length) return h + '<section class="card"><h2>Nenhum roteiro ' + (ui.rtCli ? "de " + esc(first(cname(ui.rtCli))) : "ainda") + '</h2><p class="sub">Comece pela ideia: vídeo, carrossel ou foto, o cliente e o tema. O Muse ajuda a escrever, e você envia pelo WhatsApp daqui mesmo.</p><button class="p" data-rt="novo" style="margin-top:12px">Escrever o primeiro</button></section></div>';
  var et = RTE.slice(0, 4), de = function (k) { return ab.filter(function (r) { return r.status === k; }); };
  h += '<div class="ed-q">' + et.map(function (e) { var it = de(e[0]); return "<div><h3>" + e[1] + " <small>" + it.length + "</small></h3>" + (it.map(function (r) { var c = find("clientes", r.cliente_id); return '<button class="ed-c" data-rt="abre" data-id="' + r.id + '"><small>' + (c ? edAv(c) + esc(first(c.nome)) : "Cliente") + (rtRot(r) ? " · " + esc(rtRot(r)) : "") + "</small><b>" + esc(r.titulo) + "</b>" + rtChip(r) + "</button>"; }).join("") || '<p class="ed-0">Nada aqui</p>') + "</div>"; }).join("") + "</div>";
  h += '<div class="ed-l">' + ["cliente", "escrevendo", "aprovado", "ideia"].map(function (k) { var it = de(k); return it.length ? '<section class="card"><h2>' + RTE.filter(function (e) { return e[0] === k; })[0][1] + " <small>" + it.length + "</small></h2>" + it.map(function (r) { return rtLinha(r, !!ui.rtCli); }).join("") + "</section>" : ""; }).join("") + (ab.length ? "" : '<p class="empty">Tudo pronto por aqui.</p>') + "</div>";
  return h + acord([["rtgv", "Gravados e artes prontas", String(gv.length), gv.slice(0, 40).map(function (r) { return rtLinha(r, !!ui.rtCli); }).join("")]], "Arquivo") + "</div>";
};
/* salvar sozinho: na hora no aparelho e, depois de uma pausa, no banco; a fila sem internet junta as mudanças do mesmo roteiro */
var RTP = {};
function rtMuda(r, data) {
  data.atualizado_em = new Date().toISOString(); Object.assign(r, data); var x = find("roteiros", r.id); if (x && x !== r) Object.assign(x, data); saveCache();
  var p = RTP[r.id] = RTP[r.id] || { d: {} }; Object.assign(p.d, data); clearTimeout(p.t); p.t = setTimeout(rtFlush, 1100); rtAviso("Salvando…");
}
function rtAviso(t) { var s = $("rt-sv"); if (s) s.textContent = t; }
function rtFlush() {
  var ids = Object.keys(RTP); if (!ids.length || !user) return Promise.resolve();
  return Promise.all(ids.map(function (id) {
    var d = RTP[id].d, f = filaGet(), u = f[f.length - 1]; clearTimeout(RTP[id].t); delete RTP[id];
    if (u && u.t === "update" && u.col === "roteiros" && u.id === id && !enviando) { Object.assign(u.data, d); filaSet(f); rtAviso("Salvo no aparelho"); return; }
    return grava({ t: "update", col: "roteiros", id: id, data: d }).then(function (r) { rtAviso(!r.ok ? "Não salvou: " + r.error.message : r.fila ? "Salvo no aparelho" : "Salvo"); });
  }));
}
document.addEventListener("visibilitychange", function () { if (document.hidden) rtFlush(); });
function openRtNovo(cid) {
  var cs = ativos(); if (!cs.length) { toast("Cadastre um cliente primeiro"); return; }
  sheet('<h2>Novo roteiro <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-rt"><div class="seg rt-tp" role="group" aria-label="Tipo de post">' + Object.keys(RTT).map(function (k) { return '<button type="button" data-tp="' + k + '" aria-pressed="' + (k === "video") + '">' + RTT[k] + "</button>"; }).join("") + '</div><div class="f"><label for="rn-c">Cliente</label><select id="rn-c">' + cs.map(function (c) { return '<option value="' + c.id + '">' + esc(c.nome) + '</option>'; }).join("") + '</select></div><div class="f"><label for="rn-t">Tema</label><input id="rn-t" required maxlength="140" placeholder="Ex.: 3 curiosidades do clássico"></div><div class="f2"><div class="f"><label for="rn-f">Formato</label><select id="rn-f"></select></div><div class="f" id="rn-sl" hidden><label for="rn-n">Slides</label><select id="rn-n">' + [5, 6, 7, 8, 10].map(function (n) { return '<option value="' + n + '"' + (n === 6 ? " selected" : "") + ">" + n + " slides</option>"; }).join("") + '</select></div><div class="f" id="rn-du"><label for="rn-s">Duração</label><select id="rn-s">' + [30, 45, 60, 90].map(function (s) { return '<option value="' + s + '"' + (s === 60 ? " selected" : "") + ">até " + s + " s</option>"; }).join("") + '</select></div></div><div class="f"><label for="rn-i" id="rn-il">Ideia ou informações (opcional)</label><textarea id="rn-i" rows="3" placeholder="Fatos, dados e links que não podem faltar"></textarea></div><button class="p" type="submit">Criar e escrever</button></form>');
  var s = $("rn-c"), fm = function () { $("rn-f").innerHTML = rtFormatos(s.value).map(function (x) { return "<option>" + esc(x) + "</option>"; }).join(""); };
  if (cid || ui.rtCli) s.value = cid || ui.rtCli; if (!s.value) s.selectedIndex = 0; fm(); s.addEventListener("change", fm); $("rn-t").focus();
  var tp = "video"; document.querySelectorAll("#f-rt [data-tp]").forEach(function (b) { b.addEventListener("click", function (e) { e.stopPropagation(); tp = b.dataset.tp; document.querySelectorAll("#f-rt [data-tp]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); }); $("rn-du").hidden = tp !== "video"; $("rn-sl").hidden = tp !== "carrossel"; $("rn-il").textContent = tp === "foto" ? "O que a foto mostra" : "Ideia ou informações (opcional)"; $("rn-i").placeholder = tp === "foto" ? "Quem aparece, onde e quando foi" : "Fatos, dados e links que não podem faltar"; }); });
  $("f-rt").addEventListener("submit", function (e) {
    e.preventDefault(); var ag = new Date().toISOString(), r = { id: novoId(), owner: user.id, cliente_id: s.value, titulo: $("rn-t").value.trim(), formato: $("rn-f").value || null, meta_seg: Number($("rn-s").value), modo: "blocos", ideia: $("rn-i").value.trim() || null, status: "ideia", tipo: tp, slides: [], criado_em: ag, atualizado_em: ag }; if (!r.titulo) return;
    if (tp === "carrossel") for (var q = Number($("rn-n").value); q > 0; q--) r.slides.push({ t: "", i: "" }); if (tp === "foto") { r.corpo = r.ideia; r.ideia = null; }
    rtInsere(r, "Roteiro criado");
  });
}
function rtInsere(r, msg) { return grava({ t: "insert", col: "roteiros", data: r }).then(function (x) { if (!x.ok) { toast("Não salvou: " + x.error.message); return; } D.roteiros.push(Object.assign({}, r)); saveCache(); render(); openRt(find("roteiros", r.id)); toast(msg + (x.fila ? " (salvo no aparelho)" : "")); }); }
function rtFormatos(cid, atual) { var c = find("clientes", cid), l = estilo(c).formatos.slice(); if (!l.length) l = EDF.slice(); if (atual && l.indexOf(atual) < 0) l.push(atual); return l; }
function rtBarra(r) {
  var s = rtSeg(r), m = r.meta_seg || 60, p = s > m;
  return '<div class="rt-t' + (p ? " r" : "") + '"><span><b>' + (s ? "Cerca de " + rtTempo(s) : "0 s") + "</b> de fala</span><small>" + (p ? "passou " + rtTempo(s - m) + " do combinado" : "até " + rtTempo(m)) + '</small><i style="width:' + Math.min(100, s / m * 100) + '%"></i></div>';
}
function rtCardLeg(r, zap, id) { return '<section class="card rt"><h2>Legenda do post</h2><textarea id="rt-legenda" data-rtc="legenda" rows="5" maxlength="2200" aria-label="Legenda do post" placeholder="O texto que vai embaixo do post">' + esc(r.legenda || "") + '</textarea><p class="sub rt-lc" id="rt-lc">' + rtLegInfo(r) + '</p><div class="ed-b rt-lb" id="rt-lb"' + (String(r.legenda || "").trim() ? "" : " hidden") + '><button data-rt="legcopia"' + id + ">Copiar</button>" + (zap ? '<a class="btn" id="rt-lw" target="_blank" rel="noopener" href="' + esc(zap + "?text=" + encodeURIComponent(r.legenda || "")) + '">Enviar</a>' : "") + '</div><button class="ghost" data-rt="legmuse"' + id + ">Pedir só a legenda ao Muse</button></section>"; }
function rtSlInfo(x, i) { var n = rtPal(x.t), m = i ? 25 : 8; return n ? n + (n === 1 ? " palavra" : " palavras") + (n > m ? ", tente até " + m : "") : ""; }
/* redesenha sem perder a posição da rolagem */
function rtReabre(r) { var d = document.querySelector("#sheet>div"), y = d ? d.scrollTop : 0; openRt(r); d = document.querySelector("#sheet>div"); if (d) d.scrollTop = y; }
function openRt(r) {
  if (!r) return; var c = find("clientes", r.cliente_id) || {}, n = esc(first(c.nome)), zap = wa(c.whatsapp), st = r.status, mod = RTM[r.formato] || ["O que prende nos primeiros segundos", "A história, com um dado ou exemplo", "O que você quer que a pessoa faça"], tp = rtTipo(r), vd = tp === "video", et = rtEt(r), at = et.map(function (e) { return e[0]; }).indexOf(st), id = ' data-id="' + r.id + '"';
  var h = '<h2><input id="rt-ti" class="rt-ti" aria-label="Tema do roteiro" maxlength="140" value="' + esc(r.titulo) + '"> <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub ed-s">' + esc([c.nome, rtRot(r)].filter(Boolean).join(" · ")) + ' <span id="rt-sv" class="rt-sv" role="status"></span></p><ol class="ed-p">' + et.map(function (e, i) { return "<li" + (i < at ? ' class="ok"' : i === at ? ' class="at" aria-current="step"' : "") + ">" + e[1] + "</li>"; }).join("") + "</ol>";
  if (r.pedido && st === "escrevendo") h += '<p class="msg"><b>' + n + " pediu:</b> " + esc(r.pedido) + "</p>";
  if (st === "cliente") h += '<section class="card"><h2>O que ' + n + ' respondeu?</h2><div class="ed-b"><button class="p" data-rt="aprovou"' + id + '>Aprovou</button><button data-rt="pediu"' + id + ">Pediu mudança</button></div></section>";
  if (st === "aprovado") h += '<section class="card"><h2>' + (vd ? "Pronto para gravar" : "Pronto para a arte") + '</h2><div class="ed-b">' + (!vd ? '<button class="p" data-rt="gravou"' + id + ">A arte está pronta</button>" : c.edicao ? '<button class="p" data-rt="video"' + id + '>Vídeo chegou: mandar para a Edição</button>' : '<button class="p" data-rt="gravou"' + id + ">Já foi gravado</button>") + "</div></section>";
  if (st === "gravado" && r.video_id && find("videos", r.video_id)) h += '<button data-vdet="' + r.video_id + '">Ver o vídeo na Edição</button>';
  if (tp === "carrossel") { var sl = rtSl(r); h += '<section class="card rt"><h2>Slides <small>' + sl.length + "</small></h2>" + sl.map(function (x, i) { var nm = "Slide " + (i + 1) + (i === 0 ? " · capa" : i === sl.length - 1 && i ? " · chamada" : ""), bt = function (a, r2, tx, off) { return '<button class="sm ghost ico" data-rt="sl' + a + '" data-i="' + i + '"' + id + ' aria-label="' + r2 + " o slide " + (i + 1) + '"' + (off ? " disabled" : "") + ">" + tx + "</button>"; }; return '<div class="rt-s"><div class="rt-sh"><label for="rt-s' + i + '"><b>' + nm + '</b> <small id="rt-sp' + i + '">' + rtSlInfo(x, i) + "</small></label>" + bt("sobe", "Subir", "↑", !i) + bt("desce", "Descer", "↓", i === sl.length - 1) + bt("tira", "Tirar", "✕", sl.length < 2) + '</div><textarea id="rt-s' + i + '" data-rts="' + i + '" data-k="t" rows="2" placeholder="' + (i === 0 ? "Até 8 palavras, para a pessoa querer passar" : i === 1 ? "Por que vale continuar" : i === sl.length - 1 ? "Uma chamada só: comentar, salvar ou compartilhar" : "Uma ideia, com até 25 palavras") + '">' + esc(x.t) + '</textarea><input data-rts="' + i + '" data-k="i" aria-label="Imagem do slide ' + (i + 1) + '" placeholder="Imagem: foto, arte ou print" value="' + esc(x.i) + '"></div>'; }).join("") + (sl.length < 20 ? '<button data-rt="slmais"' + id + ">+ Slide</button>" : "") + "</section>"; }
  else if (tp === "foto") h += '<section class="card rt"><h2>Foto</h2><div class="f"><label for="rt-corpo"><b>O que a foto mostra</b> Só para você e o Muse, não vai para o cliente</label><textarea id="rt-corpo" data-rtc="corpo" rows="2" placeholder="Quem aparece, onde e quando foi">' + esc(r.corpo || "") + '</textarea></div><div class="f"><label for="rt-tela"><b>Texto na foto</b> Até 6 palavras, ou deixe vazio</label><textarea id="rt-tela" data-rtc="tela" rows="2" placeholder="Ex.: Mais um clássico na conta">' + esc(r.tela || "") + "</textarea></div></section>" + rtCardLeg(r, zap, id);
  else {
  h += '<section class="card rt"><div class="seg rt-m"><button data-rt="modo" data-m="blocos"' + id + ' aria-pressed="' + (r.modo !== "livre") + '">Em blocos</button><button data-rt="modo" data-m="livre"' + id + ' aria-pressed="' + (r.modo === "livre") + '">Texto livre</button></div><div id="rt-bar">' + rtBarra(r) + "</div>";
  if (r.modo === "livre") h += '<div class="f"><label for="rt-livre">Roteiro</label><textarea id="rt-livre" data-rtc="livre" rows="12" placeholder="Escreva ou cole o roteiro inteiro. O que estiver entre [colchetes] não conta no tempo.">' + esc(r.livre || "") + "</textarea></div>";
  else h += RTB.map(function (b, i) { return '<div class="f"><label for="rt-' + b[0] + '"><b>' + b[1] + "</b> " + b[2] + '</label><textarea id="rt-' + b[0] + '" data-rtc="' + b[0] + '" rows="' + (i === 1 ? 6 : 2) + '" placeholder="' + esc(mod[i] || "Ex.: placar, foto do jogador, nome do estádio") + '">' + esc(r[b[0]] || "") + "</textarea></div>"; }).join("");
  h += "</section>";
  }
  if (st === "ideia" || st === "escrevendo") h += '<section class="card"><h2>Ajuda do Muse</h2><p class="sub">Copie o pedido, cole no Muse e traga a resposta. O app separa ' + (vd ? "os blocos" : tp === "foto" ? "o texto e a legenda" : "os slides") + ' sozinho. Se a legenda estiver vazia, ela vai no mesmo pedido.</p><div class="ed-b"><button data-rt="muse"' + id + '>Copiar pedido</button><button data-rt="cola"' + id + '>Colar resposta</button></div><div id="rt-cola" hidden><textarea id="rt-ct" rows="5" aria-label="Resposta do Muse" placeholder="Cole aqui a resposta inteira"></textarea><button class="p" data-rt="usa"' + id + ' style="width:100%;margin-top:8px">Usar no roteiro</button></div></section>';
  if (rtTexto(r).trim() && st !== "gravado" || st === "ideia" || st === "escrevendo") {
    var cb = st === "cliente", tm = cb ? rtCobra(r) : rtMsg(r);
    h += '<section class="card" id="rt-env"' + (rtTexto(r).trim() ? "" : " hidden") + "><h2>" + (cb ? "Cobrar resposta" : st === "aprovado" ? "Enviar de novo" : "Enviar para " + n) + '</h2><p class="msg rt-pv" id="rt-pv">' + esc(tm) + '</p><div class="ed-b">' + (zap ? '<a class="btn ed-z" id="rt-wa" target="_blank" rel="noopener" href="' + esc(zap + "?text=" + encodeURIComponent(tm)) + '">Abrir WhatsApp de ' + n + "</a>" : '<button class="p" data-rt="copia"' + id + ">Copiar para o WhatsApp</button>") + "</div>" + (zap ? '<button class="ghost" data-rt="copia"' + id + ' style="width:100%">Copiar o texto</button>' : '<p class="sub">Salve o WhatsApp de ' + n + " na ficha para abrir a conversa direto.</p>") + (st === "ideia" || st === "escrevendo" ? '<button class="p" data-rt="enviei"' + id + ' style="width:100%;margin-top:8px">Já enviei</button>' : "") + "</section>";
  }
  if (tp !== "foto") h += rtCardLeg(r, zap, id);
  h += '<div class="' + (vd ? "pq-b" : "ed-b") + '">' + (vd ? '<button data-rt="ler"' + id + ">Modo leitura</button>" : "") + '<button data-rt="dupl"' + id + '>Duplicar</button></div><details class="pq-d"' + (ui.rtDados ? " open" : "") + '><summary>' + (vd ? "Cliente, formato e duração" : "Cliente, formato e etapa") + '</summary><form id="f-rd"><div class="f"><label for="rd-c">Cliente</label><select id="rd-c">' + D.clientes.filter(function (x) { return (x.status || "ativo") === "ativo" || x.id === r.cliente_id; }).map(function (x) { return '<option value="' + x.id + '"' + (x.id === r.cliente_id ? " selected" : "") + ">" + esc(x.nome) + "</option>"; }).join("") + '</select></div><div class="f2"><div class="f"><label for="rd-f">Formato</label><select id="rd-f">' + rtFormatos(r.cliente_id, r.formato).map(function (x) { return "<option" + (x === r.formato ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + '</select></div><div class="f"' + (vd ? "" : " hidden") + '><label for="rd-s">Duração (s)</label><input id="rd-s" type="number" inputmode="numeric" min="10" max="600" value="' + (r.meta_seg || 60) + '"></div></div><div class="f"><label for="rd-e">Etapa</label><select id="rd-e">' + et.map(function (e) { return '<option value="' + e[0] + '"' + (e[0] === st ? " selected" : "") + ">" + e[1] + "</option>"; }).join("") + '</select></div><div class="f"><label for="rd-i">Ideia e informações</label><textarea id="rd-i" rows="3">' + esc(r.ideia || "") + '</textarea></div><button class="p" type="submit">Salvar dados</button><button type="button" class="danger" data-rt="apaga"' + id + ">Apagar roteiro</button></form></details>";
  sheet(h); $("sheet").dataset.rtid = r.id;
  var cresce = function (t) { t.style.height = "auto"; t.style.height = Math.min(520, t.scrollHeight + 4) + "px"; };
  document.querySelectorAll("#sheet [data-rtc]").forEach(function (t) { cresce(t); t.addEventListener("input", function () { var d = {}; d[t.dataset.rtc] = t.value; if (r.status === "ideia" && (t.dataset.rtc !== "legenda" || tp === "foto") && !(tp === "foto" && t.dataset.rtc === "corpo") && t.value.trim()) d.status = "escrevendo"; rtMuda(r, d); cresce(t); rtRefaz(r); }); });
  document.querySelectorAll("#sheet [data-rts]").forEach(function (t) { var i = Number(t.dataset.rts), tx = t.dataset.k === "t"; if (tx) cresce(t); t.addEventListener("input", function () { var l = rtSl(r); if (!l[i]) return; l[i][t.dataset.k] = t.value; var d = { slides: l }; if (r.status === "ideia" && t.value.trim()) d.status = "escrevendo"; rtMuda(r, d); if (tx) { cresce(t); $("rt-sp" + i).textContent = rtSlInfo(l[i], i); } rtRefaz(r); }); });
  $("rt-ti").addEventListener("input", function () { var v = $("rt-ti").value.trim(); if (v) { rtMuda(r, { titulo: v }); rtRefaz(r); } });
  $("rt-ti").addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); });
  $("f-rd").addEventListener("submit", function (e) { e.preventDefault(); var s = $("rd-e").value, ag = new Date().toISOString(), d = { cliente_id: $("rd-c").value, formato: $("rd-f").value || null, meta_seg: Math.max(10, Math.min(600, Number($("rd-s").value) || 60)), ideia: $("rd-i").value.trim() || null, status: s }; if (s !== st) { if (s === "cliente") d.enviado_em = ag; if (s === "aprovado") d.aprovado_em = ag; if (s === "gravado") d.gravado_em = ag; } rtPoe(r, d, "Dados salvos"); });
}
/* o Instagram aceita 2.200 caracteres e corta a legenda perto de 125, com "mais" */
function rtLegInfo(r) { var n = String(r.legenda || "").length; return n ? nf(n) + " de 2.200 caracteres" + (n > 125 ? ". Antes do “mais” aparece só o começo, até perto de: “…" + String(r.legenda).slice(95, 125).replace(/\s+/g, " ").trim() + "”" : "") : "Escreva aqui a legenda deste post."; }
/* atualiza tempo e prévia sem redesenhar a janela, para o cursor não pular */
function rtRefaz(r) {
  var lz = wa((find("clientes", r.cliente_id) || {}).whatsapp); if ($("rt-lc")) { $("rt-lc").textContent = rtLegInfo(r); $("rt-lb").hidden = !String(r.legenda || "").trim(); if ($("rt-lw")) $("rt-lw").href = lz + "?text=" + encodeURIComponent(r.legenda || ""); }
  if ($("rt-bar")) $("rt-bar").innerHTML = rtBarra(r); var e = $("rt-env"); if (!e || r.status === "cliente") return;
  e.hidden = !rtTexto(r).trim(); var m = rtMsg(r), z = wa((find("clientes", r.cliente_id) || {}).whatsapp); $("rt-pv").textContent = m; if ($("rt-wa")) $("rt-wa").href = z + "?text=" + encodeURIComponent(m);
}
function rtPoe(r, d, msg) { rtMuda(r, d); rtFlush(); render(); if (det) openDetalhe(det, true); openRt(r); if (msg) toast(msg); }
function rtMsg(r) {
  var tp = rtTipo(r); if (tp !== "video") {
    var M = ["Oi, " + first(cname(r.cliente_id)) + "! Segue o texto " + (tp === "foto" ? "da foto" : "do carrossel") + " *" + String(r.titulo).replace(/\*/g, "") + "*."];
    if (tp === "foto") { if (String(r.tela || "").trim()) M.push("*Texto na foto*\n" + r.tela.trim()); if (String(r.legenda || "").trim()) M.push("*Legenda*\n" + r.legenda.trim()); }
    else rtSl(r).forEach(function (x, i) { if (x.t.trim() || x.i.trim()) M.push("*Slide " + (i + 1) + (i ? "" : " (capa)") + "*" + (x.t.trim() ? "\n" + x.t.trim() : "") + (x.i.trim() ? "\nImagem: " + x.i.trim() : "")); });
    M.push("Me diz se está aprovado ou se quer mudar alguma coisa."); return M.join("\n\n");
  }
  var c = find("clientes", r.cliente_id) || {}, s = rtSeg(r), L = ["Oi, " + first(c.nome) + "! Segue o roteiro *" + String(r.titulo).replace(/\*/g, "") + "*" + (s ? ", com cerca de " + rtTempo(s) : "") + "."];
  if (r.modo === "livre") L.push(String(r.livre || "").trim()); else RTB.forEach(function (b) { var t = String(r[b[0]] || "").trim(); if (t) L.push("*" + b[1] + "*\n" + t); });
  L.push("Pode falar com as suas palavras, não precisa decorar. Me diz se está aprovado ou se quer mudar alguma coisa."); return L.join("\n\n");
}
function rtCobra(r) { return "Oi, " + first(cname(r.cliente_id)) + "! Conseguiu ver o " + { video: "roteiro", carrossel: "texto do carrossel", foto: "texto da foto" }[rtTipo(r)] + " *" + String(r.titulo).replace(/\*/g, "") + "*? Me diz se está aprovado ou se quer mudar alguma coisa."; }
function rtPedido(r) {
  if (rtTipo(r) !== "video") return rtPedidoPost(r);
  var c = find("clientes", r.cliente_id) || {}, e = estilo(c), m = r.meta_seg || 60, L = ["Escreva um roteiro de vídeo curto para o Instagram, em português do Brasil.", "", "Quem fala: " + [c.nome, c.nicho || c.handle].filter(Boolean).join(", "), "Tema: " + r.titulo];
  if (r.formato) L.push("Formato: " + r.formato);
  L.push("Duração: até " + m + " segundos de fala (no máximo " + Math.round(m * 2.5) + " palavras)");
  if (r.ideia) L.push("Informações que não podem faltar: " + r.ideia);
  if (e.obs) L.push("Jeito de falar e preferências: " + e.obs); if (e.evitar) L.push("Evitar: " + e.evitar);
  var tx = rtTexto(r).trim(); if (tx) L.push("", "O que já escrevi" + (r.pedido ? ", e o que foi pedido para mudar: " + r.pedido : ", para você melhorar") + ":", tx);
  L.push("", "Regras: frases curtas, para falar em voz alta. Não invente números, falas ou fatos: o que não souber, escreva [conferir]. Sem emojis e sem hashtags.", "");
  var lg = !String(r.legenda || "").trim(); if (lg) L.push("Escreva também a legenda do post: a primeira linha precisa dar vontade de abrir, com até 125 caracteres. Depois, um resumo curto e uma pergunta no fim. Não repita o roteiro palavra por palavra.", "");
  L.push("Responda só com estes blocos, nesta ordem e com estes títulos:", "GANCHO:", "DESENVOLVIMENTO:", "CHAMADA FINAL:", "NA TELA:"); if (lg) L.push("LEGENDA:");
  return L.join("\n");
}
function rtPedidoPost(r) {
  var c = find("clientes", r.cliente_id) || {}, e = estilo(c), car = r.tipo === "carrossel", sl = rtSl(r), lg = !String(r.legenda || "").trim(), L = [car ? "Escreva o texto de um carrossel para o Instagram, em português do Brasil." : "Escreva o texto de um post de foto para o Instagram, em português do Brasil.", "", "De quem é o perfil: " + [c.nome, c.handle].filter(Boolean).join(", "), "Tema: " + r.titulo];
  if (r.formato) L.push("Assunto: " + r.formato); if (car) L.push("Tamanho: " + (sl.length || 6) + " slides");
  if (!car) L.push(String(r.corpo || "").trim() ? "O que a foto mostra: " + r.corpo.trim() : "Antes de escrever, me pergunte o que a foto mostra.");
  if (r.ideia) L.push("Informações que não podem faltar: " + r.ideia); if (e.obs) L.push("Jeito de falar e preferências: " + e.obs); if (e.evitar) L.push("Evitar: " + e.evitar);
  var tx = car ? sl.map(function (x, i) { return x.t.trim() ? "Slide " + (i + 1) + ": " + x.t.trim() : ""; }).filter(Boolean).join("\n") : String(r.tela || "").trim(); if (tx) L.push("", "O que já escrevi" + (r.pedido ? ", e o que foi pedido para mudar: " + r.pedido : ", para você melhorar") + ":", tx); else if (r.pedido) L.push("O que foi pedido para mudar: " + r.pedido);
  if (!car && !lg) L.push("", "A legenda que já escrevi, para você melhorar:", r.legenda);
  L.push("", car ? "Regras: a capa tem até 8 palavras e dá vontade de passar. O slide 2 mostra por que vale continuar. Depois, uma ideia por slide, com até 25 palavras. O último tem uma chamada só. Sem emojis e sem hashtags nos slides." : "Regras: o texto na foto tem até 6 palavras. A legenda conta o que a imagem não mostra: o bastidor, o momento ou a opinião. Não invente quem está na foto nem onde foi.", "Não invente números, falas ou fatos: o que não souber, escreva [conferir].");
  if (car && lg || !car) L.push("Na legenda, a primeira linha tem até 125 caracteres e dá vontade de abrir. Termine com uma pergunta." + (car ? " Complete os slides, não repita." : ""));
  L.push("", "Responda só com isto, nesta ordem e com estes títulos:"); if (car) L.push("SLIDE 1 (CAPA):", "Texto:", "Imagem:", "", "SLIDE 2:", "Texto:", "Imagem:", "", "(continue até o último slide)"); else L.push("TEXTO NA FOTO: (ou \"sem texto\")"); if (!car || lg) L.push("", "LEGENDA:"); return L.join("\n");
}
/* lê a resposta colada de carrossel e de foto */
function rtLePost(t, tp) {
  var o = { slides: [], legenda: "", tela: "" }, at = null, sl = null, cp = "t", achou = false, lim = function (x) { return String(x || "").replace(/\*\*/g, "").replace(/^\s*---+\s*$/gm, "").trim(); };
  String(t || "").replace(/\r/g, "").split("\n").forEach(function (l) {
    var m;
    if ((m = l.match(/^[\s#*_>\-]*legenda(?: do post)?[*_\s]*(?::[*_]*\s*(.*))?$/i))) { at = "l"; o.legenda = m[1] || ""; achou = achou || tp === "foto"; return; }
    if (tp === "foto") { if ((m = l.match(/^[\s#*_>\-]*texto na foto[^:\n]{0,40}:[*_]*\s*(.*)$/i))) { at = "f"; o.tela = m[1]; achou = true; return; } }
    else if (at !== "l" && (m = l.match(/^[\s#*_>\-]*(?:slide\s*\d{1,2}|capa)\b[^:\n]{0,40}?[*_\s]*(?::[*_]*\s*(.*))?$/i))) { at = "s"; cp = "t"; sl = { t: m[1] || "", i: "" }; o.slides.push(sl); achou = true; return; }
    if (at === "l") o.legenda += "\n" + l; else if (at === "f") o.tela += "\n" + l;
    else if (at === "s") { if ((m = l.match(/^[\s*_\-]*(texto|imagem|visual)[*_\s]*:[*_]*\s*(.*)$/i))) { cp = /^texto$/i.test(m[1]) ? "t" : "i"; sl[cp] += (sl[cp] ? "\n" : "") + m[2]; } else sl[cp] += "\n" + l; }
  });
  if (!achou) return null; o.legenda = lim(o.legenda).slice(0, 2200); o.tela = lim(o.tela); o.tela = o.tela.replace(/^["“”]+|["“”]+$/g, "").trim(); if (/^\(?sem texto/i.test(o.tela)) o.tela = ""; o.slides = o.slides.map(function (x) { return { t: lim(x.t), i: lim(x.i).replace(/\s*\n\s*/g, " ") }; }).filter(function (x) { return x.t || x.i; }).slice(0, 20); return o;
}
/* só a legenda, a partir do roteiro que já existe */
function rtPedidoLeg(r) {
  var c = find("clientes", r.cliente_id) || {}, e = estilo(c), L = ["Escreva a legenda de um post do Instagram, em português do Brasil.", "", "De quem é o perfil: " + [c.nome, c.handle].filter(Boolean).join(", "), "Tema: " + r.titulo];
  if (e.obs) L.push("Jeito de falar e preferências: " + e.obs); if (e.evitar) L.push("Evitar: " + e.evitar);
  if (rtTipo(r) === "foto") { if (r.corpo) L.push("O que a foto mostra: " + r.corpo); if (r.tela) L.push("Texto na foto: " + r.tela); if (r.ideia) L.push("Informações: " + r.ideia); } else if (rtTexto(r).trim()) L.push("", rtTipo(r) === "video" ? "Roteiro do vídeo:" : "Texto dos slides:", rtTexto(r)); else if (r.ideia) L.push("Informações: " + r.ideia);
  if (String(r.legenda || "").trim()) L.push("", "A legenda que já escrevi, para você melhorar:", r.legenda);
  L.push("", "Regras: a primeira linha precisa dar vontade de abrir, com até 125 caracteres. Depois, um resumo curto e uma pergunta no fim. Não invente números, falas ou fatos: o que não souber, escreva [conferir]. Responda só com a legenda, sem explicação."); return L.join("\n");
}
/* separa a resposta colada pelos títulos; aceita negrito, #, números e variações dos nomes */
function rtLe(t) {
  var K = { gancho: "gancho", abertura: "gancho", desenvolvimento: "corpo", corpo: "corpo", "chamada final": "final", chamada: "final", cta: "final", encerramento: "final", "na tela": "tela", tela: "tela", legenda: "legenda" }, o = {}, at = null;
  String(t || "").replace(/\r/g, "").split("\n").forEach(function (l) {
    var m = l.match(/^[\s#*_\-\d.)]*(gancho|abertura|desenvolvimento|corpo|chamada final|chamada|cta|encerramento|na tela|tela|legenda)\b[^:\n]{0,30}?[*_\s]*(?::[*_]*\s*(.*))?$/i);
    if (m && (m[2] != null || l.replace(/[^A-Za-zÀ-ÿ ]/g, "").trim().length === m[1].length)) { at = K[m[1].toLowerCase()]; o[at] = (o[at] ? o[at] + "\n" : "") + (m[2] || "").replace(/[*_]+$/, ""); }
    else if (at) o[at] += "\n" + l;
  });
  Object.keys(o).forEach(function (k) { o[k] = o[k].replace(/\*\*/g, "").replace(/^\s*---+\s*$/gm, "").trim(); }); return o.gancho || o.corpo ? o : null;
}
function rtAcao(a, ds, el) {
  var r = ds.id && find("roteiros", ds.id), ag = new Date().toISOString();
  if (a === "novo") { openRtNovo(ds.c); return; } if (a === "cli") { ui.rtCli = ds.c; render(); return; } if (!r) return;
  var c = find("clientes", r.cliente_id) || {};
  if (a === "abre") openRt(r);
  else if (a === "slmais") { rtMuda(r, { slides: rtSl(r).concat({ t: "", i: "" }) }); rtReabre(r); var us = $("rt-s" + (rtSl(r).length - 1)); if (us) us.focus(); }
  else if (a === "slsobe" || a === "sldesce" || a === "sltira") {
    var ls = rtSl(r), ix = Number(ds.i), tr = ix + (a === "slsobe" ? -1 : 1); if (!ls[ix]) return;
    if (a === "sltira") { if ((ls[ix].t + ls[ix].i).trim() && !el.classList.contains("armed")) { el.classList.add("armed"); toast("Toque de novo para tirar o slide " + (ix + 1)); return; } ls.splice(ix, 1); } else { if (!ls[tr]) return; ls.splice(tr, 0, ls.splice(ix, 1)[0]); }
    rtMuda(r, { slides: ls }); rtReabre(r);
  }
  else if (a === "modo") {
    if (r.modo === ds.m) return; var d = { modo: ds.m };
    if (ds.m === "livre" && !String(r.livre || "").trim()) d.livre = rtTexto(r) + (r.tela ? "\n\n[Na tela: " + r.tela + "]" : "");
    if (ds.m === "blocos" && !RTB.some(function (b) { return String(r[b[0]] || "").trim(); })) Object.assign(d, rtLe(r.livre) || { corpo: r.livre || "" });
    rtMuda(r, d); openRt(r);
  }
  else if (a === "muse") copy(rtPedido(r), "Pedido copiado. Cole no Muse");
  else if (a === "cola") { $("rt-cola").hidden = false; $("rt-ct").focus(); }
  else if (a === "usa") {
    var t = $("rt-ct").value.trim(); if (!t) { toast("Cole a resposta do Muse primeiro"); return; }
    if (rtTexto(r).trim() && !el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para trocar o texto atual"; return; }
    if (rtTipo(r) !== "video") {
      var po = rtLePost(t, r.tipo), up = { status: "escrevendo" }, car = r.tipo === "carrossel", tl = String(r.legenda || "").trim();
      if (car) { up.slides = po && po.slides.length ? po.slides : [{ t: t, i: "" }]; if (po && po.legenda && !tl) up.legenda = po.legenda; } else if (po) { up.tela = po.tela; if (po.legenda) up.legenda = po.legenda; } else up.legenda = t.slice(0, 2200);
      rtPoe(r, up, car ? (po && po.slides.length ? plural(po.slides.length, "slide preenchido", "slides preenchidos") + (up.legenda ? " e a legenda" : "") : "Não achei os slides: o texto ficou no slide 1") : po ? "Texto e legenda preenchidos" : "Não achei os títulos: o texto ficou na legenda"); if (/\[conferir/i.test(t)) toast("Atenção: há trechos marcados com [conferir]"); return;
    }
    var o = rtLe(t); if (o && String(r.legenda || "").trim()) delete o.legenda; rtPoe(r, o ? Object.assign({ modo: "blocos", gancho: "", corpo: "", final: "", tela: "", status: "escrevendo" }, o) : { modo: "livre", livre: t, status: "escrevendo" }, o ? (o.legenda ? "Roteiro e legenda preenchidos" : "Roteiro separado em blocos") : "Não achei os títulos: ficou em texto livre");
    if (/\[conferir/i.test(t)) toast("Atenção: há trechos marcados com [conferir]");
  }
  else if (a === "copia") copy(r.status === "cliente" ? rtCobra(r) : rtMsg(r), "Texto copiado");
  else if (a === "legmuse") copy(rtPedidoLeg(r), "Pedido copiado. Traga a resposta para o campo da legenda");
  else if (a === "legcopia") copy(r.legenda || "", "Legenda copiada");
  else if (a === "enviei") { if (/\[conferir/i.test(rtMsg(r)) && !el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Ainda há [conferir] no texto. Enviei assim mesmo"; return; } rtPoe(r, { status: "cliente", enviado_em: ag, pedido: null }, "Enviado ✓ Agora é esperar a resposta"); }
  else if (a === "aprovou") rtPoe(r, { status: "aprovado", aprovado_em: ag, pedido: null }, "Aprovado ✓");
  else if (a === "pediu") {
    sheet('<h2>Mudança pedida <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-rp"><div class="f"><label for="rp-t">O que ' + esc(first(c.nome)) + ' pediu</label><textarea id="rp-t" rows="4" required placeholder="Cole a resposta ou escreva em uma frase"></textarea></div><button class="p" type="submit">Voltar a escrever</button></form>'); $("rp-t").focus();
    $("f-rp").addEventListener("submit", function (e) { e.preventDefault(); rtPoe(r, { status: "escrevendo", pedido: $("rp-t").value.trim() }, "Anotado. O pedido fica no topo do roteiro"); });
  }
  else if (a === "gravou") rtPoe(r, { status: "gravado", gravado_em: ag }, rtTipo(r) === "video" ? "Gravado ✓" : "Arte pronta ✓");
  else if (a === "video") {
    var v = { id: novoId(), owner: user.id, cliente_id: r.cliente_id, titulo: r.titulo, tipo: r.formato, recebido: ag, obs: null, status: "recebido", ajuste_usado: false }; el.disabled = true;
    grava({ t: "insert", col: "videos", data: v }).then(function (x) { if (!x.ok) { el.disabled = false; toast("Não salvou: " + x.error.message); return; } D.videos.push(v); rtMuda(r, { status: "gravado", gravado_em: ag, video_id: v.id }); rtFlush(); render(); var n = videosSemana().length, l = cfg("limite_videos", 3); openVid(v); toast(n > l ? "Na Edição. Atenção: " + n + " vídeos na semana, acima do limite de " + l : "Na Edição ✓ Prazo de 48 h úteis"); });
  }
  else if (a === "dupl") rtInsere({ id: novoId(), owner: user.id, cliente_id: r.cliente_id, titulo: r.titulo.slice(0, 132) + " (cópia)", formato: r.formato || null, meta_seg: r.meta_seg || 60, modo: r.modo, ideia: r.ideia || null, gancho: r.gancho || null, corpo: r.corpo || null, final: r.final || null, tela: r.tela || null, livre: r.livre || null, legenda: r.legenda || null, tipo: rtTipo(r), slides: rtSl(r), status: rtTexto(r).trim() ? "escrevendo" : "ideia", criado_em: ag, atualizado_em: ag }, "Cópia criada. Troque o cliente nos dados, se precisar").then(function () { ui.rtDados = false; });
  else if (a === "ler") rtLer(r);
  else if (a === "apaga") {
    if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para apagar"; return; }
    if (RTP[r.id]) { clearTimeout(RTP[r.id].t); delete RTP[r.id]; }
    grava({ t: "delete", col: "roteiros", id: r.id }).then(function (x) { if (!x.ok) { toast("Não apagou: " + x.error.message); return; } D.roteiros = D.roteiros.filter(function (y) { return y.id !== r.id; }); saveCache(); closeSheet(); render(); toast("Roteiro apagado"); });
  }
}
/* modo leitura: texto grande que rola sozinho, com a tela acesa */
function rtLer(r) {
  if (!rtTexto(r).trim()) { toast("Escreva o roteiro primeiro"); return; }
  var d = document.createElement("div"), P = { v: 1, t: 1 }, roda = false, tq = 0, ant = 0, y = 0, luz = null; try { P = Object.assign(P, JSON.parse(localStorage.getItem("gbo-ler") || "{}")); } catch (e) {}
  d.id = "rt-ler"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Modo leitura");
  d.innerHTML = '<div class="rl-x"><p>' + esc(rtTexto(r)).replace(/\[[^\]]*\]/g, "<em>$&</em>").split(/\n{2,}/).join("</p><p>") + '</p></div><div class="rl-b"><button data-l="fim" aria-label="Fechar">✕</button><button data-l="t-" aria-label="Diminuir o texto">A−</button><button data-l="t+" aria-label="Aumentar o texto">A+</button><button class="p" data-l="play">Começar</button><button data-l="v-" aria-label="Mais devagar">−</button><span id="rl-v"></span><button data-l="v+" aria-label="Mais rápido">+</button></div>';
  document.body.appendChild(d); var x = d.querySelector(".rl-x"), bt = d.querySelector("[data-l=play]");
  function poe() { x.style.fontSize = (P.t * (innerWidth >= 900 ? 3.4 : 2.1)).toFixed(2) + "rem"; $("rl-v").textContent = nf(P.v, 1) + "×"; try { localStorage.setItem("gbo-ler", JSON.stringify(P)); } catch (e) {} }
  /* a altura do texto dividida pelo tempo de fala dá a velocidade natural */
  function passo(ts) { if (!roda || !d.isConnected) return; if (ant) { y += (ts - ant) / 1e3 * (x.scrollHeight - x.clientHeight * .9) / Math.max(5, rtSeg(r)) * P.v; x.scrollTop = y; ultimaAcao = Date.now(); } ant = ts; if (x.scrollTop + x.clientHeight >= x.scrollHeight - 2) { para(); return; } tq = requestAnimationFrame(passo); }
  function para() { roda = false; cancelAnimationFrame(tq); bt.textContent = x.scrollTop + x.clientHeight >= x.scrollHeight - 2 ? "De novo" : "Continuar"; if (luz) { luz.release().catch(function () {}); luz = null; } }
  function vai() { if (bt.textContent === "De novo") x.scrollTop = 0; roda = true; ant = 0; y = x.scrollTop; bt.textContent = "Pausar"; if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (l) { if (roda) luz = l; else l.release(); }, function () {}); tq = requestAnimationFrame(passo); }
  function fim() { para(); document.removeEventListener("keydown", tecla, true); d.remove(); }
  function tecla(e) { if (!d.isConnected) return; if (e.key === "Escape") { e.stopImmediatePropagation(); fim(); } else if (e.key === " ") { e.preventDefault(); e.stopImmediatePropagation(); if (roda) para(); else vai(); } }
  document.addEventListener("keydown", tecla, true);
  d.addEventListener("click", function (e) {
    e.stopPropagation(); var b = e.target.closest("[data-l]"), k = b && b.dataset.l; if (!k) { if (roda) para(); return; }
    if (k === "fim") fim(); else if (k === "play") { if (roda) para(); else vai(); } else { var q = k.charAt(0), s = k.charAt(1) === "+" ? 1 : -1; P[q] = Math.round(Math.max(q === "v" ? .4 : .6, Math.min(q === "v" ? 2.5 : 1.8, P[q] + s * .1)) * 10) / 10; poe(); y = x.scrollTop; }
  });
  poe(); bt.focus();
}

/* ---------- resultados ---------- */
function nf(n, dec) { return n == null || n === "" ? "—" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: dec || 0, minimumFractionDigits: dec || 0 }); }
function kf(n) { if (n == null || n === "") return "—"; n = Number(n); return n >= 1e6 ? nf(n / 1e6, 1) + " mi" : n >= 1e4 ? nf(n / 1e3, 1) + " mil" : nf(n); }
/* resultados por semana (kpis) ou por mês (kpis_mes, da planilha mensal: alcance do mês não é soma das semanas) */
var MESN = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function kTipo(m) { return m ? { m: true, t: "kpis_mes", d: "mes" } : { m: false, t: "kpis", d: "semana" }; }
function mesNome(s, curto) { var n = MESN[+s.slice(5, 7) - 1]; return curto ? n.slice(0, 3) + "/" + s.slice(2, 4) : n + " de " + s.slice(0, 4); }
function kLista(cid, T) { return D[T.t].filter(function (k) { return k.cliente_id === cid; }).sort(function (a, b) { return a[T.d] < b[T.d] ? -1 : 1; }); }
var RES_M = [["alcance", "Alcance"], ["visualizacoes", "Visualizações"], ["interacoes", "Interações"], ["engajamento", "Engajamento"], ["seguidores", "Seguidores"]];
function resV(k, m) { return !k || k[m] == null ? "—" : m === "engajamento" ? nf(k[m], 1) + "%" : m === "seguidores" ? (k[m] > 0 ? "+" : "") + nf(k[m]) : kf(k[m]); }
function resFrases(ks, T) {
  var n = ks.length, L = ks[n - 1], F = [], u = T.m ? "mês" : "semana", com = ks.filter(function (k) { return k.alcance != null; }), best = com.slice().sort(function (a, b) { return b.alcance - a.alcance; })[0], med = function (l, m) { var v = l.filter(function (k) { return k[m] != null; }); return v.length ? v.reduce(function (a, k) { return a + Number(k[m]); }, 0) / v.length : null; };
  if (best && n >= 3) F.push(best === L ? "<b>Melhor " + u + " até agora em alcance:</b> " + kf(best.alcance) + "." : "<b>Recorde de alcance:</b> " + (T.m ? mesNome(best.mes) : "semana de " + fmtD(best.semana)) + ", com " + kf(best.alcance) + (best.nota ? " (" + esc(best.nota) + ")" : "") + ".");
  if (n >= 8 && !T.m) { var d = varPct(med(ks.slice(-8, -4), "alcance"), med(ks.slice(-4), "alcance")); if (d != null) F.push("<b>Últimas 4 semanas:</b> alcance médio " + (Math.abs(d) < 3 ? "parecido com o" : (d > 0 ? nf(d) + "% acima" : nf(-d) + "% abaixo") + " do") + " das 4 anteriores."); }
  if (n >= 3 && L.engajamento != null) { var me = med(ks.slice(0, -1), "engajamento"); if (me != null) F.push("<b>Engajamento:</b> " + nf(L.engajamento, 1) + "%, " + (Math.abs(L.engajamento - me) < .15 ? "dentro da" : L.engajamento > me ? "acima da" : "abaixo da") + " média de " + nf(me, 1) + "%."); }
  return F;
}
function resFalta(cs) {
  var al = iso(addDays(weekStart(new Date()), -7));
  return cs.map(function (c) { var l = kLista(c.id, kTipo(false)), u = l.length ? l[l.length - 1].semana : ""; return { c: c, u: u, f: (!u || u < al) && !(c.inicio && c.inicio > iso(addDays(parse(al), 6)) && !u) }; }).filter(function (x) { return x.f; });
}
V.res = function () {
  var cs = D.clientes.filter(function (c) { return (c.status || "ativo") !== "encerrado"; });
  if (!cs.length) return '<h1>Resultados</h1><p class="empty">Cadastre um cliente primeiro.</p>';
  if (!ui.res || !find("clientes", ui.res)) ui.res = (cs.filter(function (x) { return D.kpis.concat(D.kpis_mes).some(function (k) { return k.cliente_id === x.id; }); })[0] || cs[0]).id;
  var c = find("clientes", ui.res), T = kTipo(ui.resMes), ks = kLista(c.id, T), n = ks.length, m = ui.resK || "alcance", nome = esc(first(c.nome));
  var h = '<h1>Resultados</h1><div class="full pq-a"><button class="p" data-planilha="' + c.id + '">Importar planilha</button><button data-knew="1">' + (T.m ? "+ Mês" : "+ Semana") + '</button></div><div class="full rs-f"><div class="seg pills">' + cs.map(function (x) { return '<button data-res="' + x.id + '" aria-pressed="' + (x.id === c.id) + '">' + esc(first(x.nome)) + "</button>"; }).join("") + '</div><div class="rs-t"><button data-resper="" aria-pressed="' + !T.m + '">Semanal</button><button data-resper="1" aria-pressed="' + T.m + '">Mensal</button></div></div><div class="full hj2"><div class="hj-a">';
  if (n) {
    var vis = ks.slice(-12), ix = vis.filter(function (k) { return k.id === ui.resP; })[0] || vis[vis.length - 1], B = ks[ks.indexOf(ix) - 1], pp = m === "engajamento", nm = RES_M.filter(function (x) { return x[0] === m; })[0][1], mx = Math.max.apply(null, vis.map(function (k) { return Number(k[m]) || 0; })) || 1;
    var qd = function (k) { return T.m ? mesNome(k.mes) : "semana de " + fmtD(k.semana); }, dv = B && m !== "seguidores" && ix[m] != null && B[m] != null ? varPct(Number(B[m]), Number(ix[m]), pp) : null;
    h += '<section class="card fn rs-h"><div class="rs-c"><small>' + nm + ", " + qd(ix) + '</small><button class="sm ghost" data-kedit="' + ix.id + '">Editar</button></div><b class="big">' + resV(ix, m) + "</b><p>" + (dv == null ? (B ? (T.m ? "mês" : "semana") + " anterior: " + resV(B, m) : "primeiro registro") : dvTxt(dv, pp) + " em relação " + (T.m ? "ao mês anterior" : "à semana anterior")) + (ix.nota ? " · " + esc(ix.nota) : "") + "</p>";
    h += '<div class="rs-b" role="group" aria-label="' + nm + (T.m ? " por mês" : " por semana") + '" style="--n:' + vis.length + '">' + vis.map(function (k, i) { var a = k === ix, lb = i === 0 || i === vis.length - 1 || a && i > 1 && i < vis.length - 2; return '<button data-resp="' + k.id + '" aria-pressed="' + a + '" aria-label="' + qd(k) + ": " + resV(k, m) + '" title="' + qd(k) + ": " + resV(k, m) + '"><i style="height:' + Math.max(2, Math.round((Number(k[m]) || 0) / mx * 120)) + 'px"></i><small>' + (lb ? (T.m ? mesNome(k.mes, true) : fmtD(k.semana)) : "") + "</small></button>"; }).join("") + "</div>";
    h += '<div class="rs-m">' + RES_M.map(function (x) { return '<button data-resk="' + x[0] + '" aria-pressed="' + (x[0] === m) + '"><small>' + x[1] + "</small><b>" + resV(ix, x[0]) + "</b></button>"; }).join("") + "</div></section>";
    var fr = resFrases(ks, T); if (fr.length) h += '<section class="card"><h2>O que os números mostram <button class="sm" data-kcopy="' + c.id + '">Copiar resumo</button></h2><ul class="rs-u">' + fr.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul></section>";
    else h += '<button data-kcopy="' + c.id + '">Copiar resumo ' + (T.m ? "do mês" : "da semana") + "</button>";
  } else h += '<section class="card"><h2>Sem números ' + (T.m ? "mensais " : "") + "de " + nome + '</h2><p class="sub">Toque em Importar planilha e escolha o Excel ' + (T.m ? "mensal" : "semanal") + " de KPIs, ou digite em " + (T.m ? "+ Mês" : "+ Semana") + ".</p></section>";
  var ft = resFalta(cs);
  if (ft.length) h += '<section class="card hj-l"><h2>Falta atualizar <small>' + plural(ft.length, "cliente", "clientes") + "</small></h2>" + ft.map(function (x) { return hjLinha({ q: x.u ? fmtD(x.u) : "—", av: 1, t: esc(first(x.c.nome)), s: x.u ? "Última semana registrada" : "Nenhuma semana registrada", abre: 'data-res="' + x.c.id + '"', b: ['data-planilha="' + x.c.id + '"', "Importar"] }); }).join("") + "</section>";
  h += '</div><div class="hj-b">' + cardCiclo(c, true);
  var xK = !n ? "" : '<section class="card"><h2>Lista</h2>' + ks.slice().reverse().map(function (k) { return hjLinha({ q: T.m ? mesNome(k.mes, true) : fmtD(k.semana), t: kf(k.alcance) + " de alcance", s: kf(k.visualizacoes) + " views · " + resV(k, "engajamento") + " eng." + (k.seguidores != null ? " · " + resV(k, "seguidores") + " seg." : "") + (k.nota ? " · " + esc(k.nota) : ""), b: ['data-kedit="' + k.id + '"', "Editar"] }); }).join("") + "</section>", xE = "";
  if (c.servico === "mentoria") {
    var ev = D.evolucao.filter(function (e) { return e.cliente_id === c.id; }), base = ev.filter(function (e) { return e.tipo === "base"; })[0], meses = ev.filter(function (e) { return e.tipo === "mes"; }), ult = meses[meses.length - 1];
    xE = '<section class="card"><h2>Antes e depois</h2>' + (base || ult ? '<div class="ev"><div class="ev-h"><span></span><small>Antes</small><small>Agora</small><small>Mudou</small></div>' + [["views_reel", "Views por reel", 0, ""], ["envios_reel", "Envios por reel", 1, ""], ["nao_seg", "Não seguidores", 1, "%"], ["seguidores", "Seguidores ganhos", 0, ""]].map(function (x) { var a = base && base[x[0]], b = ult && ult[x[0]], f = function (y) { return y == null ? "—" : nf(y, x[2]) + x[3]; }; return "<div><span>" + x[1] + "</span><small>" + f(a) + "</small><b>" + f(b) + "</b>" + (a != null && b != null && dvTxt(varPct(Number(a), Number(b), x[3] === "%"), x[3] === "%") || "<em>—</em>") + "</div>"; }).join("") + "</div>" : '<p class="sub">Registre como o perfil estava antes da mentoria e depois um registro por mês. Use só números que dá para comprovar com print.</p>') + ev.map(function (e) { return hjLinha({ q: e.tipo === "base" ? "Antes" : "Mês", t: esc(e.periodo), s: nf(e.views_reel) + " views por reel" + (e.nota ? " · " + esc(e.nota) : ""), b: ['data-eedit="' + e.id + '"', "Editar"] }); }).join("") + '<button data-enew="' + c.id + '" style="width:100%;margin-top:10px">+ Registro</button></section>';
  }
  return h + acord([["rs-ev", "Antes e depois da mentoria", ev && ev.length ? plural(ev.length, "registro", "registros") : "sem registro", xE, 0], ["rs-l", T.m ? "Todos os meses" : "Todas as semanas", String(n), xK, 0]], "Registros") + "</div></div>";
};
function resumoSemana(c) {
  var T = kTipo(ui.resMes), ks = kLista(c.id, T), L = ks[ks.length - 1], B = ks[ks.length - 2]; if (!L) return "";
  function d(k, pp) { if (!B || L[k] == null || B[k] == null || !Number(B[k])) return ""; var dv = pp ? L[k] - B[k] : (L[k] - B[k]) / B[k] * 100; return " (" + (dv >= 0 ? "+" : "") + nf(dv, 1) + (pp ? " p.p." : "%") + ")"; }
  return "Oi, " + first(c.nome) + "! Resumo " + (T.m ? "de " + mesNome(L.mes) : "da semana de " + fmtD(L.semana)) + ":\n\n• Contas alcançadas: " + nf(L.alcance) + d("alcance") + "\n• Visualizações: " + nf(L.visualizacoes) + d("visualizacoes") + "\n• Interações: " + nf(L.interacoes) + d("interacoes") + "\n• Engajamento: " + (L.engajamento != null ? nf(L.engajamento, 1) + "%" : "—") + d("engajamento", true) + (L.seguidores != null ? "\n• Seguidores: " + (L.seguidores > 0 ? "+" : "") + nf(L.seguidores) : "") + (L.nota ? "\n\nDestaque: " + L.nota : "") + "\n\nBora pra próxima! 🚀";
}
function openKpi(k, cliId, mensal) {
  if (precisaRede()) return;
  var c = find("clientes", k ? k.cliente_id : cliId || ui.res); if (!c) return;
  var T = kTipo(mensal), hj = new Date(), sem = k ? k[T.d] : T.m ? iso(new Date(hj.getFullYear(), hj.getMonth() - 1, 1)) : iso(addDays(weekStart(hj), -7));
  function inp(n, l, step) { return '<div class="f"><label for="k-' + n + '">' + l + '</label><input id="k-' + n + '" name="' + n + '" type="number" inputmode="decimal"' + (step ? ' step="' + step + '"' : "") + ' value="' + esc(k && k[n] != null ? k[n] : "") + '"></div>'; }
  sheet('<h2>' + (T.m ? k ? "Mês · " : "Novo mês · " : k ? "Semana · " : "Nova semana · ") + esc(first(c.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-k"><div class="f"><label for="k-s">' + (T.m ? "Mês" : "Semana que começa em (segunda)") + '</label><input id="k-s" name="semana" type="' + (T.m ? "month" : "date") + '" required value="' + (T.m ? sem.slice(0, 7) : sem) + '"></div><div class="f2">' + inp("alcance", "Contas alcançadas") + inp("visualizacoes", "Visualizações") + '</div><div class="f2">' + inp("interacoes", "Interações") + inp("engajamento", "Engajamento (%)", "0.1") + '</div><div class="f2">' + inp("seguidores", "Seguidores ganhos") + '<div></div></div><div class="f"><label for="k-n">Destaque</label><input id="k-n" name="nota" placeholder="Post que mais performou, mudança testada…" value="' + esc(k && k.nota || "") + '"></div><button class="p" type="submit">Salvar</button>' + (k ? '<button type="button" class="danger" data-kdel="' + k.id + '" data-kmes="' + (T.m ? 1 : "") + '">Apagar ' + (T.m ? "mês" : "semana") + "</button>" : "") + "</form>");
  $("f-k").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = { cliente_id: c.id, nota: f.elements.nota.value.trim() || null };
    data[T.d] = T.m ? f.elements.semana.value.slice(0, 7) + "-01" : f.elements.semana.value;
    ["alcance", "visualizacoes", "interacoes", "engajamento", "seguidores"].forEach(function (n) { var v = f.elements[n].value; data[n] = v === "" ? null : Number(String(v).replace(",", ".")); });
    var q = k ? sb.from(T.t).update(data).eq("id", k.id) : sb.from(T.t).upsert(data, { onConflict: "owner,cliente_id," + T.d });
    q.then(function (r) { if (r.error) { toast("Não salvou: " + r.error.message); return; } closeSheet(); load(); toast(T.m ? "Mês salvo" : "Semana salva"); });
  });
}
function openEvo(e, cliId) {
  if (precisaRede()) return;
  var c = find("clientes", e ? e.cliente_id : cliId); if (!c) return;
  function inp(n, l, step) { return '<div class="f"><label for="e-' + n + '">' + l + '</label><input id="e-' + n + '" name="' + n + '" type="number" inputmode="decimal"' + (step ? ' step="' + step + '"' : "") + ' value="' + esc(e && e[n] != null ? e[n] : "") + '"></div>'; }
  var temBase = D.evolucao.some(function (x) { return x.cliente_id === c.id && x.tipo === "base"; });
  sheet('<h2>Evolução · ' + esc(first(c.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-e"><div class="f2"><div class="f"><label for="e-t">Tipo</label><select id="e-t" name="tipo"><option value="base"' + ((e ? e.tipo === "base" : !temBase) ? " selected" : "") + '>Linha de base (antes)</option><option value="mes"' + ((e ? e.tipo === "mes" : temBase) ? " selected" : "") + '>Mês de mentoria</option></select></div><div class="f"><label for="e-p">Período</label><input id="e-p" name="periodo" required placeholder="Ex.: 15/10 a 13/11" value="' + esc(e && e.periodo || "") + '"></div></div><div class="f2">' + inp("views_reel", "Média de views por reel") + inp("envios_reel", "Média de envios por reel", "0.1") + '</div><div class="f2">' + inp("nao_seg", "Alcance em não seguidores (%)", "0.1") + inp("seguidores", "Seguidores ganhos") + '</div><div class="f"><label for="e-n">Destaque</label><input id="e-n" name="nota" value="' + esc(e && e.nota || "") + '"></div><button class="p" type="submit">Salvar</button>' + (e ? '<button type="button" class="danger" data-edel="' + e.id + '">Apagar registro</button>' : "") + "</form>");
  $("f-e").addEventListener("submit", function (ev) {
    ev.preventDefault(); var f = ev.target, data = { cliente_id: c.id, tipo: f.elements.tipo.value, periodo: f.elements.periodo.value.trim(), nota: f.elements.nota.value.trim() || null };
    ["views_reel", "envios_reel", "nao_seg", "seguidores"].forEach(function (n) { var v = f.elements[n].value; data[n] = v === "" ? null : Number(String(v).replace(",", ".")); });
    (e ? sb.from("evolucao").update(data).eq("id", e.id) : sb.from("evolucao").insert(data)).then(function (r) { if (r.error) { toast("Não salvou: " + r.error.message); return; } closeSheet(); load(); toast("Registro salvo"); });
  });
}

/* ---------- semana: rotina + estudos ---------- */
var DIAS = [1, 2, 3, 4, 5, 6, 0], DNOME = { 0: "Domingo", 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" };
function rot() { return (D.config && D.config.rotina) || null; }
function modoRot() { return (D.config && D.config.modo_rotina) || "ferias"; }
function rtDia(d) { var r = rot(); if (!r) return []; return (r.base[d] || []).concat(((r.modos || {})[modoRot()] || {})[d] || []).slice().sort(function (a, b) { return a.s - b.s; }); }
function hh(x) { var h = Math.floor(x), m = Math.round((x - h) * 60); if (m === 60) { h++; m = 0; } return h + "h" + (m ? pad(m) : ""); }
function rtSpan(b) { var r = rot(); return hh(b.s) + (b.open || (r && b.e >= r.fim) ? " em diante" : "–" + hh(b.e)); }
function rtAgora() { var n = new Date(), h = n.getHours() + n.getMinutes() / 60, l = rtDia(n.getDay()); return { cur: l.filter(function (b) { return h >= b.s && h < b.e; })[0], next: l.filter(function (b) { return b.s > h && b.cat !== "folga"; })[0] }; }
function cor(cat) { var r = rot(); return r && r.cats[cat] ? r.cats[cat].cor : "#8b93a5"; }
function cardAgora() {
  if (!rot()) return "";
  var a = rtAgora(), n = new Date(), hN = n.getHours() + n.getMinutes() / 60, l = rtDia(n.getDay()), antes = l.some(function (b) { return b.e <= hN; });
  var livre = !a.cur ? (a.next && antes ? "Intervalo" : a.next ? "Livre até " + hh(a.next.s) : "Dia encerrado") : "";
  return '<a class="card agora' + (a.cur ? "" : " vazio") + '" href="#semana" style="--cc:' + (a.cur ? cor(a.cur.cat) : "#3a3932") + '"><span class="dot"></span><div style="flex:1;min-width:0"><span class="k">Agora</span><b>' + (a.cur ? esc(a.cur.t) : livre) + "</b>" + (a.cur ? '<small> ' + rtSpan(a.cur) + "</small>" : "") + "</div>" + (a.next ? '<div style="text-align:right"><span class="k">Depois</span><small>' + esc(a.next.t) + (a.next.t.indexOf(hh(a.next.s)) >= 0 ? "" : " · " + hh(a.next.s)) + "</small></div>" : "") + "</a>";
}
function esPlano() { return (D.estudos && D.estudos.plano) || null; }
function esSemanaAtual() { var p = esPlano(), t = tI(); if (!p) return null; return (p.semanas || []).filter(function (s) { return t >= s.ini && t <= s.fim; })[0] || null; }
function esSalvar(patch, msg) {
  var e = D.estudos || {}; var next = { cursos: Object.assign({}, e.cursos || {}, patch.cursos || {}), semanas: Object.assign({}, e.semanas || {}) };
  if (patch.semana != null) { if (next.semanas[patch.semana]) delete next.semanas[patch.semana]; else next.semanas[patch.semana] = tI(); }
  D.estudos = Object.assign({}, e, next); render();
  saveCache(); grava({ t: "update", col: "estudos", key: "owner", data: next }).then(function (r) { if (!r.ok) { toast("Não salvou"); load(); } else if (msg) toast(msg); });
}
V.semana = function () {
  var r = rot(), modo = modoRot(), hoje = new Date().getDay(), p = esPlano(); if (ui.dia == null) ui.dia = hoje;
  var h = '<h1>Semana <span class="rs-t"><button data-modo="ferias" aria-pressed="' + (modo === "ferias") + '">Férias</button><button data-modo="aulas" aria-pressed="' + (modo === "aulas") + '">Aulas</button></span></h1>';
  if (!r) return h + '<p class="empty">Rotina ainda não configurada.</p>';
  var nowH = new Date().getHours() + new Date().getMinutes() / 60, dSel = ui.dia, alvo = addDays(today(), ((dSel - hoje) + 7) % 7), alvoI = iso(alvo), reais = D.sessoes.filter(function (s) { return s.status === "agendada" && dLocal(s.inicio) === alvoI; }), a = rtAgora();
  h += '<div class="full hj2"><div class="hj-a"><section class="card prox calmo" style="--cc:' + (a.cur ? cor(a.cur.cat) : "var(--line)") + '"><small>Agora' + (a.cur ? ", " + rtSpan(a.cur) : "") + "</small><b>" + (a.cur ? esc(a.cur.t) : a.next ? "Livre até " + hh(a.next.s) : "Dia encerrado") + "</b>" + (a.next ? "<p>Depois: " + esc(a.next.t) + ", às " + hh(a.next.s) + "</p>" : "") + "</section>";
  h += '<section class="card"><div class="wk" role="group" aria-label="Dia da semana">' + [0, 1, 2, 3, 4, 5, 6].map(function (n) { var dt = addDays(today(), n), d = dt.getDay(); return '<button data-dia="' + d + '" aria-pressed="' + (dSel === d) + '"><small>' + (n ? DNOME[d].slice(0, 3).toLowerCase() : "hoje") + "</small><b>" + dt.getDate() + "</b></button>"; }).join("") + "</div>" + (rtDia(dSel).map(function (b) {
    var now = dSel === hoje && nowH >= b.s && nowH < b.e, livre = false, nota = esc(b.n || "");
    if (b.cat === "ment") { var sh = reais.filter(function (s) { var x = new Date(s.inicio), hx = x.getHours() + x.getMinutes() / 60; return hx >= b.s && hx < b.e; }); livre = !sh.length; nota = sh.length ? sh.map(function (s) { return "Sessão com " + esc(first(cname(s.cliente_id))); }).join(", ") : "Horário livre"; }
    return '<div class="tl' + (now ? " now" : "") + (b.cat === "folga" ? " folga" : "") + (dSel === hoje && b.e <= nowH ? " foi" : "") + '" style="--cc:' + cor(b.cat) + '"><span>' + hh(b.s) + "</span><i></i><div><b>" + esc(b.t) + (b.opt ? " <small>opcional</small>" : "") + "</b>" + (nota ? "<p" + (livre ? ' class="livre"' : "") + ">" + nota + "</p>" : "") + "</div></div>";
  }).join("") || '<p class="sub">Nada marcado neste dia.</p>') + '</section></div><div class="hj-b">';
  var L = [];
  if (p) {
    var e = D.estudos || {}, cur = esSemanaAtual(), totH = p.semanas.reduce(function (x, s) { return x + s.h; }, 0) || 1, feitas = p.semanas.filter(function (s) { return (e.semanas || {})[s.n]; }).reduce(function (x, s) { return x + s.h; }, 0), concl = p.cursos.filter(function (c) { return (e.cursos || {})[c.id] === "concluido"; }).length, dn = cur && (e.semanas || {})[cur.n];
    h += '<section class="card fn"><small>Estudos' + (cur ? ", semana " + cur.n + " de " + p.semanas.length : tI() < p.inicio ? ", começa " + fmtD(p.inicio) : "") + '</small><b class="big">' + feitas + " de " + totH + ' h</b><div class="fn-b"><i style="width:' + Math.min(100, feitas / totH * 100) + '%"></i></div><p>' + concl + " de " + plural(p.cursos.length, "curso concluído", "cursos concluídos") + "</p>" + (cur ? '<p class="wk-p"><b>Nesta semana, ' + cur.h + " h:</b> " + esc(cur.plano) + '</p><button style="width:100%;margin-top:12px" data-essem="' + cur.n + '">' + (dn ? "✓ Semana feita, desfazer" : "Marcar semana como feita") + "</button>" : "") + "</section>";
    var ST = [["afazer", "A fazer"], ["fazendo", "Fazendo"], ["concluido", "Concluído"]], linha = function (c) { var st = (e.cursos || {})[c.id] || "afazer"; return '<div class="row"><div class="m"><b>' + (c.url ? '<a href="' + esc(c.url) + '" target="_blank" rel="noopener" style="color:inherit">' + esc(c.nome) + " ↗</a>" : esc(c.nome)) + "</b><p>" + esc(c.onde) + (c.h ? " · " + c.h + " h" : "") + (c.obs ? " · " + esc(c.obs) : "") + '</p></div><select class="es-st" data-id="' + c.id + '" aria-label="Status de ' + esc(c.nome) + '">' + ST.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === st ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>"; };
    var ge = D.config && D.config.asana_estudos, ae = {}; if (ge && AS.ok !== false) { asanaProjeto(ge); ae = AS.proj[ge] || {}; }
    L = [["sm-c", "Cursos", concl + " de " + p.cursos.length, '<section class="card">' + p.cursos.map(linha).join("") + "</section>", 0], ["sm-s", "Plano de estudos", plural(p.semanas.length, "semana", "semanas"), '<section class="card">' + p.semanas.map(function (s) { var f = (e.semanas || {})[s.n]; return hjLinha({ q: fmtD(s.ini), av: cur && cur.n === s.n, t: "Semana " + s.n + ", " + s.h + " h", s: esc(s.plano), b: ['data-essem="' + s.n + '"', f ? "✓" : "Feita"] }); }).join("") + "</section>", 0], ["sm-x", "Se sobrar tempo", String((p.extras || []).length), (p.extras || []).length ? '<section class="card">' + p.extras.map(linha).join("") + "</section>" : "", 0], ["sm-a", "Asana, estudos", String((ae.tarefas || []).length), (ae.tarefas || []).length ? '<section class="card">' + ae.tarefas.slice(0, 6).map(rowTarefa).join("") + "</section>" : "", 0]];
  }
  var tot = {}, opt = 0; DIAS.forEach(function (d) { rtDia(d).forEach(function (b) { if (b.cat === "folga" || b.open) return; if (b.opt) { opt += b.e - b.s; return; } tot[b.cat] = (tot[b.cat] || 0) + (b.e - b.s); }); });
  var ks = Object.keys(tot).sort(function (x, y) { return tot[y] - tot[x]; }), mx = Math.max.apply(null, ks.map(function (k) { return tot[k]; }).concat([1])), trab = ks.reduce(function (x, k) { return x + (k === "estudo" ? 0 : tot[k]); }, 0);
  h += '<section class="card"><h2>Horas na semana <small>' + hh(trab) + " de trabalho</small></h2>" + ks.map(function (k) { return '<div class="hrow"><span>' + esc(r.cats[k].nome) + '</span><span class="bar b"><i style="width:' + (tot[k] / mx * 100).toFixed(0) + '%"></i></span><b>' + hh(tot[k]) + "</b></div>"; }).join("") + (opt ? '<p class="sub">Mais ' + hh(opt) + " em blocos opcionais.</p>" : "") + "</section>";
  return h + acord(L, "Estudos") + "</div></div>";
};


/* ================= Fase 4 ================= */
/* ---------- links e mensagens prontas (links ficam em config.links, no banco) ---------- */
function LK() { var l = (D.config && D.config.links) || {}; return { referencias: l.referencias || "", mentoria: l.mentoria || SITE, portfolio: l.portfolio || "", instagram: l.instagram || "", whatsapp: l.whatsapp || "", contrato: l.contrato || "" }; }
function lkMsgs(nome) {
  var n = String(nome || "").trim().split(" ")[0], L = LK(), oi = "Oi" + (n ? ", " + n : "") + "! Tudo bem?", oi2 = "Oi" + (n ? ", " + n : "") + "!";
  return [
    ["Prospecção", [
      ["prospeccao", "1ª DM", msgs({ nome: n }).copy1],
      ["portfoliodm", "Portfólio (logo depois da 1ª DM)", msgs({ nome: n }).copypf],
      ["dmatleta", "1ª DM · atleta (patrocínio)", msgs({ nome: n }).copy1t],
      ["dmexatleta", "1ª DM · ex-atleta (nova carreira)", msgs({ nome: n }).copy1e],
      ["prospeccao2", "2ª mensagem (depois que respondeu)", msgs({ nome: n }).copy2],
      ["planos", "Planos · todos (indica a Trimestral)", "Aqui estão todos os planos e valores, com o que cada um inclui: " + L.mentoria + "\n\nPelo seu momento, eu indico a *Intensiva Trimestral*: 12 sessões em 3 meses, com a reestruturação completa do perfil, mídia kit e Radar de Pauta inclusos. O crescimento orgânico é gradual, e em 3 meses dá tempo de ajustar, criar constância e comparar os números.\n\nÉ também o menor valor por sessão: R$ 137,50, com o 1º mês a R$ 450.\n\nSe fizer mais sentido começar por outro caminho, tem também:\n• *Pacote Mensal* (R$ 660): 4 sessões, com acompanhamento semanal\n• *Sessão Avulsa* (R$ 200): 1 hora para uma dúvida pontual\n• *Kit de Largada* (R$ 300): bio, destaques, configurações e formatos prontos para o seu perfil, sem sessões\n• *Radar de Pauta* (a partir de R$ 100/mês): notícias do seu nicho e ideias de post, sem mentoria\n\nO que você mais quer mudar no seu perfil hoje?"],
      ["planosm", "Planos · só a mentoria", "Aqui estão todos os planos e valores, com o que cada um inclui: " + L.mentoria + "\n\nResumindo:\n• Sessão Avulsa: para resolver uma dúvida pontual\n• Pacote Mensal: 4 sessões, para começar a organizar o perfil\n• Intensiva Trimestral: 12 sessões em 3 meses, para reestruturar o perfil por completo\n\nPelo seu momento, eu indico a Trimestral. O crescimento orgânico é gradual, e em 3 meses dá tempo de ajustar o perfil, criar constância e comparar os números do começo com os do final.\n\nTambém é a que mais compensa: cada sessão sai por R$ 137,50, contra R$ 165 no Mensal e R$ 200 na Avulsa. E já inclui o Radar de Pauta, com notícias e ideias de post do seu nicho.\n\nO que você mais quer mudar no seu perfil hoje?"],
      ["planosc", "Planos · versão curta", "Aqui estão os planos e valores: " + L.mentoria + "\n\nTem sessão avulsa e pacote mensal, mas pelo seu momento eu indico a Intensiva Trimestral: 12 sessões em 3 meses, tempo para reestruturar o perfil e comparar os números. É também o menor valor por sessão, e o 1º mês sai por R$ 450.\n\nFaz sentido para você começar em fevereiro?"],
      ["planokit", "Achou caro · Kit de Largada (curta)", "Entendo! Se preferir começar menor, tem o Kit de Largada, por R$ 300: eu monto a proposta de bio, os destaques, as configurações e os formatos para o seu perfil, sem sessões. Se você fechar a mentoria em até 30 dias, esse valor é descontado."],
      ["escmensal", "Escolheu o Mensal", "Ótimo, dá para começar bem com o Mensal! No fim do mês a gente olha os números juntos e vê se vale continuar."],
      ["escavulsa", "Escolheu a Avulsa", "Combinado! Me conta qual é a sua principal dúvida, para eu já chegar preparado e a gente aproveitar bem a hora."],
      ["esckit", "Escolheu o Kit", "Boa escolha para começar! E se você fechar a mentoria em até 30 dias, os R$ 300 são descontados."],
      ["escradar", "Escolheu o Radar", "Fechado! Você prefere o Completo, de segunda a sábado mais o semanal, por R$ 160, ou só o Semanal, por R$ 100? O mínimo é de 3 meses."],
      ["lembrete", "Lembrete (3 dias sem resposta)", msgs({ nome: n }).copylb],
      ["trimestral", "Por que o Trimestral", "Sobre os planos: pra quem quer ver crescimento de verdade, eu recomendo a Intensiva Trimestral. O crescimento orgânico é gradual, e 3 meses dá tempo de testar formatos, ajustar e medir a diferença no perfil.\n\nE ela sai mais em conta: o 1º mês é R$ 450 (menos que o Pacote Mensal), e no total cada sessão fica por R$ 137,50, contra R$ 165 no mensal. São R$ 330 a menos que 3 meses do Mensal, ou mais ainda à vista no Pix (R$ 1.535)."],
      ["ret1a", "Retomar · fez o diagnóstico?", oi + "\nConseguiu fazer o diagnóstico? Se quiser, me manda a sua nota que eu te digo o primeiro ajuste que eu faria no seu perfil, sem compromisso."],
      ["ret1b", "Retomar · última tentativa", oi2 + " Não quero ficar te enchendo de mensagem, então essa é a última por agora 🙂\nSe o momento não for agora, tudo bem. Se quiser começar menor, também tenho a sessão avulsa (1 h, R$ 200) pra atacar um ponto específico do perfil. Fico à disposição!"],
      ["kitof", "Oferecer o Kit de Largada", oi2 + " Entendo que a mentoria agora não cabe. Uma opção pra começar: o Kit de Largada.\n\nSão os mesmos materiais que eu monto para os mentorados no começo, personalizados para o seu perfil:\n• Proposta de bio\n• Proposta de destaques\n• Configurações do Instagram\n• Configuração da câmera do celular para foto e vídeo com a melhor qualidade\n• Identidade visual\n• Segurança da conta\n• Formatos de conteúdo para Reels, carrossel, post estático e Stories\n\nValor: R$ 300, por Pix. Entrego em até 5 dias úteis e, depois que você aplicar, reviso a sua bio por escrito.\n\nE se você fechar a mentoria em até 30 dias, os R$ 300 são descontados. Quer que eu monte o seu?"],
      ["proxturma", "Próxima turma (lista de espera)", oi2 + " Você entrou na lista de espera da Intensiva Trimestral e abriu vaga pra próxima turma 🙂\n\nComo as vagas da turma anterior esgotaram, o valor foi atualizado: R$ 1.800 (R$ 500 + 650 + 650), ou R$ 1.675 à vista no Pix. Continuam as 12 sessões online de 1 hora em 3 meses, suporte por mensagem e reestruturação completa do perfil.\n\nQuem está na lista tem prioridade até sexta. Quer garantir a sua vaga?"],
      ["radarof", "Oferecer o Radar de Pauta", oi2 + " Uma ideia pra você: o Radar de Pauta.\n\nÉ um PDF pensado pro seu nicho, com as notícias que importam e, principalmente, 3 ideias de post por dia a partir delas, com o formato de cada uma (Reels, carrossel ou Stories). Toda notícia vem com a fonte e o link.\n\n• Radar Completo: diário (antes das 8h) + semanal · R$ 160/mês\n• Radar Semanal: 1 PDF por semana, toda segunda · R$ 100/mês\nMínimo de 3 meses. Quem faz a mentoria recebe o Radar Completo incluso.\n\nQuer ver como fica? Te mando um exemplo pronto. Se fechar, me diz o seu foco (clube, modalidade ou região) que eu começo na segunda seguinte ao pagamento."],
      ["ret2a", "Retomar · ia ver com calma", oi + "\nVocê tinha comentado que ia ver com calma a mentoria. Ficou alguma dúvida sobre os planos ou sobre como funciona? Posso te explicar por aqui mesmo."],
      ["ret2b", "Retomar · encerrar com gentileza", oi2 + " Imagino que a rotina esteja corrida. Vou deixar a conversa aqui pra não te incomodar. Quando fizer sentido pra você, é só me chamar que a gente retoma de onde parou!"]
    ]],
    ["Links", [
      ["mentoria", "Página da mentoria", oi + "\n\nAqui está a página da minha mentoria: " + L.mentoria + "\n\nLá tem um diagnóstico grátis de 2 minutos que mostra a nota do seu perfil hoje e os pontos que mais seguram o seu crescimento. Depois me conta o resultado que a gente conversa!"],
      ["portfolio", "Portfólio", oi + "\n\nSegue o meu portfólio com os cases de perfis em que eu trabalhei: " + L.portfolio + "\n\nQualquer dúvida, é só me chamar por aqui."],
      ["tabela", "Tabela de valores", "Mentoria gbocriativo · valores\n\n• Sessão Avulsa: R$ 200 (1 h)\n• Radar de Pauta: R$ 100/mês (semanal) ou R$ 160/mês (diário + semanal), mínimo de 3 meses\n• Kit de Largada: R$ 300 (PDFs personalizados, sem sessões)\n• Pacote Mensal: R$ 660 (4 sessões, R$ 165 cada)\n• Intensiva Trimestral: R$ 450 no 1º mês e R$ 600 nos meses 2 e 3 (total R$ 1.650, ou R$ 1.535 à vista no Pix), até a turma de fevereiro\n• Turmas de maio em diante: R$ 500 no 1º mês e R$ 650 nos meses 2 e 3 (total R$ 1.800, ou R$ 1.675 à vista no Pix)\n\nPagamento via Pix, combinado depois da nossa conversa e da assinatura do contrato."],
      ["horarios", "Horários livres", textoHorarios() || "Sem horários livres nas próximas 4 semanas."]
    ]],
    ["Clientes", [
      ["avulsa", "Sessão avulsa (regras)", oi2 + " Fechado, vamos marcar a sua sessão avulsa.\n\nComo funciona:\n• Valor: R$ 200, por PIX, antes da sessão. O horário fica confirmado quando o pagamento cai. Te mando a chave por aqui.\n• Duração: 1 h, por videochamada, no dia e horário que combinarmos.\n• Para remarcar, me avise com pelo menos 24 h de antecedência. Falta sem aviso conta como sessão realizada.\n• Depois da sessão, te mando um resumo com os próximos passos.\n\nPara aproveitar melhor, me manda antes o seu @ e os prints dos insights dos últimos 30 dias. Pode ser?"],
      ["kitent", "Entrega do Kit de Largada", oi2 + " Seu Kit de Largada está pronto! Montei tudo pensando no seu perfil:\n\n• Proposta de bio\n• Proposta de destaques\n• Configurações do Instagram\n• Configuração da câmera do celular para foto e vídeo com a melhor qualidade\n• Identidade visual\n• Segurança da conta\n• Formatos de conteúdo para Reels, carrossel, post estático e Stories\n\nSugestão: comece pela segurança da conta e pelas configurações, depois bio e destaques. Quando aplicar a bio, me manda um print que eu reviso.\n\nLembrando: se quiser seguir com acompanhamento, a mentoria fechada até " + fmtD(iso(addDays(new Date(), 30))) + " tem os R$ 300 do kit descontados."],
      ["contrato", "Envio do contrato", oi2 + " Que bom que vamos começar!\n\nSegue o contrato da mentoria. Dá uma lida com calma: ele tem o plano, as datas, os valores e as regras das sessões (remarcação com 24 h de antecedência e o resumo com tarefas depois de cada sessão).\n\nSe tiver dúvida em alguma cláusula, me chama por aqui. Depois de assinado, te mando os dados do Pix para o 1º pagamento e a gente já marca a primeira sessão."],
      ["boasvindas", "Boas-vindas", oi2 + " Que bom ter você na mentoria gbocriativo.\n\nComo vamos trabalhar:\n• Sessões de 1 h por videochamada, no dia e horário que combinamos.\n• Depois de cada sessão, te mando um resumo com as tarefas da semana.\n• Dúvidas entre as sessões: pode mandar por aqui, respondo em até 1 dia útil.\n• Para remarcar, me avise com pelo menos 24 h de antecedência.\n\nAntes da primeira sessão, me responde as perguntas abaixo (por texto ou áudio) e me manda os prints dos insights dos últimos 30 dias. Assim a gente já começa direto no que importa."],
      ["formulario", "Perguntas antes da 1ª sessão", "Perguntas antes da 1ª sessão\n\n1. Qual é o seu @ e em quais redes você está ativo(a)?\n2. O que você faz hoje (veículo, editoria, função)?\n3. Qual é o seu principal objetivo com o perfil nos próximos 3 meses?\n4. Com que frequência você posta hoje e em quais formatos?\n5. Qual conteúdo seu teve o melhor resultado? Por que acha que funcionou?\n6. O que mais te trava hoje: tempo, ideias, câmera, edição ou constância?\n7. Quanto tempo por semana você consegue dedicar ao perfil?\n8. Seu veículo tem alguma regra sobre o que você pode postar (publi, temas, marcas)?\n\nPrints: alcance, contas alcançadas, visualizações e seguidores dos últimos 30 dias, e os 3 posts com melhor resultado."],
      ["indicacao", "Pedir indicação", oi2 + " Queria te pedir uma ajuda: você conhece algum colega (repórter, narrador, comentarista ou apresentador) que queira crescer no Instagram com método, como a gente está fazendo?\n\nSe você indicar alguém e a pessoa fechar a mentoria, você ganha 1 sessão extra (ou um bônus equivalente no seu plano), como agradecimento.\n\nPode me passar o @ da pessoa ou mandar o meu contato pra ela. Eu sigo com todo o cuidado e aviso que foi indicação sua."],
      ["depoimento", "Pedido de depoimento", oi2 + " Completamos o primeiro mês da mentoria e queria te pedir uma ajuda: você toparia escrever 2 ou 3 frases sobre como está sendo?\n\nPode ser o que mudou na sua forma de pensar o perfil, ou algum resultado que você percebeu. Vou usar na página da mentoria, com seu nome, se você autorizar. Se preferir sem o nome, também funciona.\n\nE se tiver algum print de resultado que eu possa mostrar, ajuda muito. Valeu demais!"]
    ]],
    ["Continuidade, mídia kit e cobertura", [
      ["contof", "Oferecer a continuidade", oi2 + " Nosso ciclo está chegando ao fim e eu queria te propor um jeito mais leve de seguir: o plano de continuidade, que eu ofereço só pra quem já é meu cliente.\n\nO que tem:\n• 2 sessões de 1 h por mês\n• Radar de Pauta Completo (diário + semanal)\n• Acompanhamento dos seus números, com o que manter e o que ajustar\n\nValor: R$ 400 por mês, no Pix, renovando mês a mês. Estou abrindo só 2 vagas nesse formato agora.\n\nSe você quiser acelerar de novo, a gente volta pra Trimestral quando fizer sentido. O que acha?"],
      ["mkof", "Oferecer o mídia kit (avulso)", oi2 + " Quando uma marca pergunta \"me manda seus números\", o que você envia hoje?\n\nEu monto o seu mídia kit: um PDF de uma página, com a sua identidade, pra mandar pra marcas e eventos. Ele traz quem você é, os números do perfil, quem te acompanha, os conteúdos que mais funcionaram e o que você oferece.\n\nValor: R$ 150, por Pix. Na Intensiva Trimestral ele já vem incluso. Quer ver um exemplo?"],
      ["mkdados", "Pedir os dados do mídia kit", oi2 + " Vou montar o seu mídia kit. Me manda por aqui, por favor:\n\n• 1 foto boa sua, de preferência trabalhando\n• Prints dos Insights dos últimos 30 dias: visualizações, contas alcançadas, interações e seguidores (idade, gênero e cidades)\n• Marcas ou eventos com que você já trabalhou, se tiver\n• O que você topa fazer com marcas: Reels, stories, apresentar ou mediar evento\n• O e-mail ou WhatsApp para contato comercial\n\nVale conferir se o seu veículo tem alguma regra sobre publicidade. Se tiver, me conta que eu ajusto."],
      ["mkent", "Entrega do mídia kit", oi2 + " Seu mídia kit está pronto!\n\nComo usar:\n• Marca te chamou? Mande o PDF junto com a resposta.\n• Quer se oferecer? Mande com 2 linhas sobre por que a marca combina com o seu público.\n• Preço fica fora do PDF, pra você negociar caso a caso.\n\nOs números são dos últimos 30 dias. A cada 3 meses vale atualizar. Dá uma olhada e me diz se quer ajustar algo."],
      ["cobof", "Oferecer a cobertura de evento", oi2 + " A Copa Feminina de 2027 vai ser no Brasil, de 24 de junho a 25 de julho. Você vai trabalhar nela?\n\nEu preparo o seu perfil antes do evento, porque durante a cobertura ninguém tem tempo de pensar em post:\n• 1 sessão pra definir o papel do seu perfil na Copa\n• PDF com calendário, 10 ideias de post, o que gravar e modelos de capa\n• Radar da Copa todo dia e um check-in por semana no WhatsApp\n• Relatório do que cresceu, no final\n\nValor: R$ 350, por Pix. Quem estiver na mentoria durante o evento já tem incluso. Quer ver um exemplo?"],
      ["cobperg", "Perguntas antes da cobertura", oi2 + " Pra montar o seu plano de cobertura, me conta:\n\n1. Qual vai ser a sua função no evento e em quais cidades?\n2. O que o seu veículo e a credencial permitem gravar e postar?\n3. Quantos posts por semana cabem na sua rotina nesse período?\n4. O que você gosta mais de mostrar: bastidor, opinião ou personagens?\n5. Qual resultado faria você dizer que valeu a pena?"]
    ]]
  ];
}
var MS_CURTO = { "Continuidade, mídia kit e cobertura": "Serviços", "Links": "Valores e links" };
V.msgs = function () {
  var L = LK(), G = lkMsgs(ui.lkNome), q = normT(ui.lkQ || ""), g = G.filter(function (x) { return x[0] === ui.lkG; })[0] || G[0], nm = normT(ui.lkNome || ""), c = nm ? D.clientes.filter(function (x) { return normT(x.nome) === nm || normT(first(x.nome)) === nm; })[0] : null, z = c && wa(c.whatsapp);
  var l = q ? G.reduce(function (a, x) { return a.concat(x[1]); }, []).filter(function (m) { return normT(m[1] + " " + m[2]).indexOf(q) >= 0; }) : g[1];
  var h = '<h1>Mensagens</h1><div class="full hj2"><div class="hj-a"><section class="card ms"><div class="f2"><div class="f"><label for="lk-nome">Para quem</label><input id="lk-nome" list="lk-cl" placeholder="Nome" value="' + esc(ui.lkNome || "") + '" autocomplete="off"><datalist id="lk-cl">' + ativos().map(function (x) { return '<option value="' + esc(x.nome) + '">'; }).join("") + '</datalist></div><div class="f"><label for="lk-q">Buscar</label><input id="lk-q" type="search" placeholder="Contrato" value="' + esc(ui.lkQ || "") + '" autocomplete="off"></div></div>' + (c ? '<p class="sub">' + (z ? "Enviar abre o WhatsApp de " + esc(first(c.nome)) + " com o texto pronto." : esc(first(c.nome)) + " ainda não tem WhatsApp salvo na ficha.") + "</p>" : "") + '<div class="seg pills">' + G.map(function (x) { return '<button data-lkg="' + esc(x[0]) + '" aria-pressed="' + (!q && x === g) + '">' + esc(MS_CURTO[x[0]] || x[0]) + "</button>"; }).join("") + "</div>";
  h += l.map(function (m) { var ab = ui.lkAb === m[0]; return '<div class="mg"><button class="mg-t" data-lkab="' + m[0] + '" aria-expanded="' + ab + '"><b>' + esc(m[1]) + "</b><span" + (ab ? ' class="ab"' : "") + ">" + (ab ? esc(m[2]) : esc(m[2].replace(/\n+/g, " "))) + "</span></button>" + (z ? '<a class="btn sm" href="' + esc(z + "?text=" + encodeURIComponent(m[2])) + '" target="_blank" rel="noopener">Enviar</a>' : "") + '<button class="sm" data-lk="' + m[0] + '">Copiar</button></div>'; }).join("") || '<p class="empty">Nenhuma mensagem com esse termo.</p>';
  h += '</section></div><div class="hj-b">' + cardHorarios();
  var U = [["Página da mentoria", L.mentoria], ["Diagnóstico", L.mentoria.replace(/\/?$/, "/") + "#diagnostico"], ["Portfólio", L.portfolio], ["Instagram", L.instagram], ["WhatsApp", L.whatsapp]].filter(function (x) { return x[1]; });
  h += '<section class="card"><h2>Meus links</h2>' + U.map(function (x) { return '<div class="hl"><div class="m"><b>' + x[0] + "</b><p>" + esc(x[1].replace(/^https?:\/\//, "")) + '</p></div><button class="sm" data-lkurl="' + esc(x[1]) + '">Copiar</button></div>'; }).join("") + (L.contrato ? '<div class="hl"><div class="m"><b>Contratos no Drive</b><p>Modelo em PDF e Word</p></div><button class="sm" data-lkopen="' + esc(L.contrato) + '">Abrir</button></div>' : "") + "</section>";
  return h + cardModelos() + "</div></div>";
};
/* ---------- horários livres (seg a qui, 15h e 16h30) ---------- */
var SLOTS = [[15, 0, "15h"], [16, 30, "16h30"]], DSEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
function horariosLivres(n) {
  var out = [], now = new Date(), fixos = {};
  D.sessoes.forEach(function (s) { if (s.status === "cancelada") return; var d = new Date(s.inicio), dd = diff(dLocal(s.inicio), tI()); var c = find("clientes", s.cliente_id); if (dd >= 0 && dd <= 14 && c && (c.status || "ativo") === "ativo" && c.servico === "mentoria" && (!c.fim || c.fim >= tI())) fixos[d.getDay() + "|" + d.getHours() + ":" + d.getMinutes()] = true; });
  for (var i = 0; i < 28 && out.length < n; i++) {
    var d = addDays(today(), i), w = d.getDay(); if (w < 1 || w > 4) continue;
    SLOTS.forEach(function (sl) {
      if (out.length >= n) return;
      var when = new Date(d); when.setHours(sl[0], sl[1], 0, 0); if (when <= now) return;
      var ocupado = D.sessoes.some(function (s) { if (s.status === "cancelada") return false; var x = new Date(s.inicio); return dLocal(s.inicio) === iso(d) && Math.abs((x - when) / 60000) < 45; }) || fixos[w + "|" + sl[0] + ":" + sl[1]];
      if (!ocupado) out.push({ d: iso(d), h: sl[2], w: w });
    });
  }
  return out;
}
function textoHorarios() { var hs = horariosLivres(6); return hs.length ? "Tenho estes horários livres para a mentoria (sessões online de 1 h):\n" + hs.map(function (x) { return "• " + DSEM[x.w] + ", " + fmtD(x.d) + " às " + x.h; }).join("\n") + "\n\nQual fica melhor pra você?" : ""; }
function cardHorarios() {
  var hs = horariosLivres(8);
  return '<section class="card"><h2>Horários livres <button class="sm" data-act="copy-horarios">Copiar</button></h2>' + (hs.length ? '<div class="slots">' + hs.map(function (x) { return "<span>" + DSEM[x.w] + " " + fmtD(x.d) + " · " + x.h + "</span>"; }).join("") + "</div>" : '<p class="sub">Nenhum horário livre nas próximas 4 semanas.</p>') + '<p class="sub" style="margin-top:8px">Segunda a quinta, 15h e 16h30, já sem as sessões marcadas.</p></section>';
}
/* ---------- fechamento da semana ---------- */
function fechSemanaPassada() { return [1, 2, 3].indexOf(new Date().getDay()) >= 0; }
function fechamento() {
  var ws = addDays(weekStart(new Date()), fechSemanaPassada() ? -7 : 0), wsI = iso(ws), weI = iso(addDays(ws, 7));
  function inW(d) { return d && String(d).slice(0, 10) >= wsI && String(d).slice(0, 10) < weI; }
  function inWts(ts) { return ts && inW(dLocal(ts)); }
  var r = {
    ini: wsI, fim: iso(addDays(ws, 6)),
    dms: D.prospects.filter(function (p) { return inW(dmDate(p)); }).length,
    resp: D.prospects.filter(function (p) { return inW(respDate(p)); }).length,
    conv: D.prospects.filter(function (p) { return ["conversando", "proposta"].indexOf(p.etapa) >= 0; }).length,
    sess: D.sessoes.filter(function (s) { return (s.status === "feita" || s.status === "falta") && inWts(s.inicio); }).length,
    vids: D.videos.filter(function (v) { return v.status === "entregue" && inWts(v.entregue_em); }).length,
    rec: D.pagamentos.filter(function (p) { return p.status === "pago" && inW(p.pago_em); }).reduce(function (a, p) { return a + Number(p.valor); }, 0),
    pend: D.pagamentos.filter(function (p) { return p.status !== "pago" && p.vencimento && p.vencimento < weI; }).reduce(function (a, p) { return a + Number(p.valor); }, 0)
  };
  var ck = 0, ckT = 0; for (var i = 0; i < 7; i++) { var d = addDays(ws, i); if (iso(d) > tI()) break; var its = ckItens(d); if (!its.length) continue; ckT++; var dd = (D.checklist.filter(function (x) { return x.dia === iso(d); })[0] || {}).itens || {}; if (its.every(function (x) { return dd[x[0]]; })) ck++; }
  r.ck = ck; r.ckT = ckT; return r;
}
function textoFechamento() { var r = fechamento(); return (fechSemanaPassada() ? "Fechamento da semana passada (" : "Fechamento da semana (") + fmtD(r.ini) + " a " + fmtD(r.fim) + ")\n\nProspecção: " + r.dms + " DMs, " + r.resp + " respostas, " + r.conv + " em conversa\nMentorias: " + r.sess + " sessões feitas\nEdição: " + r.vids + " vídeos entregues\nFinanceiro: " + brl(r.rec) + " recebidos, " + brl(r.pend) + " vencido\nRotina com clientes: " + r.ck + " de " + r.ckT + " dias com checklist completo"; }
function cardFechamento() {
  var r = fechamento(), it = [["DMs enviadas", r.dms + " / " + cfg("meta_dms", 25)], ["Responderam", r.resp], ["Em conversa", r.conv], ["Sessões feitas", r.sess], ["Vídeos entregues", r.vids], ["Recebido", brl(r.rec)], ["Vencido", brl(r.pend)], ["Checklist completo", r.ck + " de " + r.ckT + " dias"]];
  return '<section class="card full mm"><h2><span><span class="mm-tag">Melhores momentos</span>' + (fechSemanaPassada() ? "Semana passada" : "Semana") + "</span> <small>" + fmtD(r.ini) + " a " + fmtD(r.fim) + '</small></h2><div class="fech">' + it.map(function (x) { return "<div><span>" + x[0] + "</span><b>" + x[1] + "</b></div>"; }).join("") + '</div><button style="width:100%;margin-top:10px" data-act="copy-fech">Copiar resumo da semana</button></section>';
}
/* ---------- kit de renovação (texto editável antes de copiar) ---------- */
function textoRenovacao(c) {
  var n = first(c.nome), ment = c.servico === "mentoria", L = [];
  L.push("Oi, " + n + "! Tudo bem?", "", "Nosso " + (ment ? "ciclo de mentoria" : "contrato") + " vai até " + fmtDY(c.fim) + ", então queria te mostrar o que fizemos" + (c.inicio ? " desde " + fmtD(c.inicio) : "") + " e conversar sobre a continuidade.", "", "O que foi feito:");
  if (ment) {
    var u = usoSessoes(c); L.push(u.usadas ? "• " + plural(u.usadas, "sessão de mentoria", "sessões de mentoria") + (u.total ? " de " + u.total : "") : "• [sessões feitas no período]");
    var ev = D.evolucao.filter(function (x) { return x.cliente_id === c.id; }), base = ev.filter(function (x) { return x.tipo === "base"; })[0], ult = ev.filter(function (x) { return x.tipo === "mes"; }).pop();
    if (base && ult) {
      if (ult.views_reel != null && Number(base.views_reel)) L.push("• Média de visualizações por reel: de " + nf(base.views_reel) + " para " + nf(ult.views_reel) + " (" + nf(ult.views_reel / base.views_reel, 1) + "×)");
      if (ult.envios_reel != null && base.envios_reel != null) L.push("• Compartilhamentos por reel: de " + nf(base.envios_reel, 1) + " para " + nf(ult.envios_reel, 1));
      if (ult.seguidores != null) L.push("• " + nf(ult.seguidores) + " seguidores ganhos no último período");
    } else L.push("• [resultados do período: preencha com números do Meta Business Suite]");
  } else {
    var vids = D.videos.filter(function (v) { return v.cliente_id === c.id && v.status === "entregue"; }).length;
    if (c.edicao) L.push(vids ? "• " + plural(vids, "vídeo editado e entregue", "vídeos editados e entregues") : "• [quantidade de vídeos editados no período]");
    var lc = textoCiclo(c).filter(function (x) { return !/vídeo/.test(x); });
    if (lc.length) L.push.apply(L, lc); else L.push("• [resultados do período: alcance, visualizações e o post de destaque]");
  }
  L.push("", "Para continuar, as opções são:");
  if (ment) L.push("• Intensiva Trimestral: mais 3 meses, 12 sessões (R$ 450 + 600 + 600, ou R$ 1.535 à vista no Pix)", "• Pacote Mensal: R$ 660 por mês, 4 sessões");
  else L.push("• Seguir no " + (c.plano_nome || "plano atual") + ": " + brl(c.valor_mensal) + " por mês" + (c.edicao ? ", com a edição dos vídeos" : ""), "• [outra opção, se quiser oferecer]");
  L.push("", "Me diz o que acha e, se fizer sentido, já deixo o próximo ciclo organizado pra gente não parar.");
  return L.join("\n");
}
function openKit(c) {
  sheet('<h2>Renovação · ' + esc(first(c.nome)) + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">Montado com o que está no app. Troque o que estiver entre colchetes e confira os números antes de enviar.</p><textarea id="kit-txt" style="min-height:300px" aria-label="Mensagem de renovação">' + esc(textoRenovacao(c)) + '</textarea><button class="p" data-act="copy-kit">Copiar mensagem</button><button data-crenovar="' + c.id + '">Já combinou? Renovar agora</button>');
}
/* ---------- importar planilha de resultados (CSV do Meta Business Suite) ---------- */
function normT(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9%]+/g, " ").trim(); }
function parseCSV(text) {
  text = text.replace(/^﻿/, "");
  var fl = text.split(/\r?\n/)[0] || "", delim = fl.split(";").length > fl.split(",").length ? ";" : fl.indexOf("\t") >= 0 ? "\t" : ",";
  var rows = [], row = [], cur = "", q = false;
  for (var i = 0; i < text.length; i++) { var ch = text[i]; if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === delim) { row.push(cur); cur = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; } else cur += ch; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(function (r) { return r.some(function (c) { return c.trim(); }); });
}
function numBR(s) { s = String(s || "").replace(/[%\s]/g, ""); if (!s) return null; if (/,\d{1,2}$/.test(s) || (s.indexOf(",") >= 0 && s.indexOf(".") >= 0)) s = s.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); var n = Number(s); return isNaN(n) ? null : n; }
function dateAny(s) { s = String(s || "").trim(); var m; if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[1] + "-" + m[2] + "-" + m[3]; if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/))) return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + pad(+m[2]) + "-" + pad(+m[1]); return null; }
var MAPA = [["semana", ["semana", "data", "date", "inicio", "periodo"]], ["alcance", ["alcance", "contas alcancadas", "reach"]], ["visualizacoes", ["visualizacoes", "views", "impressoes", "impressions", "reproducoes"]], ["interacoes", ["interacoes", "interacoes com o conteudo", "engajamento total", "interactions"]], ["engajamento", ["taxa de engajamento", "engajamento %", "engajamento", "engagement rate"]], ["seguidores", ["seguidores ganhos", "novos seguidores", "seguidores", "follows"]]];
/* CSV com uma linha por dia ou semana → semanas do app (segunda a domingo) */
function leCSV(txt) {
  var rows = parseCSV(txt); if (rows.length < 2) throw new Error("A planilha está vazia ou sem cabeçalho");
  var hdr = rows[0].map(normT), idx = {};
  MAPA.forEach(function (m) { for (var i = 0; i < hdr.length; i++) { if (m[1].indexOf(hdr[i]) >= 0 || m[1].some(function (a) { return hdr[i] === a || (a.length > 5 && hdr[i].indexOf(a) === 0); })) { if (idx[m[0]] == null && !(m[0] === "engajamento" && hdr[i] === "engajamento total")) idx[m[0]] = i; } } });
  if (idx.semana == null) throw new Error("Não encontrei a coluna de data (Data ou Semana)");
  var byW = {};
  rows.slice(1).forEach(function (r) { var d = dateAny(r[idx.semana]); if (!d) return; var wk = iso(weekStart(parse(d))), a = byW[wk] || (byW[wk] = { semana: wk }); ["alcance", "visualizacoes", "interacoes", "seguidores"].forEach(function (k) { if (idx[k] != null) { var v = numBR(r[idx[k]]); if (v != null) a[k] = (a[k] || 0) + v; } }); if (idx.engajamento != null) { var e = numBR(r[idx.engajamento]); if (e != null) { a._e = (a._e || 0) + e; a._n = (a._n || 0) + 1; } } });
  return { mes: false, titulo: "", semanas: Object.keys(byW).sort().map(function (w) { var a = byW[w], o = { semana: w }; KCAMPOS.forEach(function (k) { if (a[k] != null) o[k] = Math.round(a[k]); }); if (a._n) o.engajamento = Math.round(a._e / a._n * 10) / 10; return o; }) };
}
var KCAMPOS = ["alcance", "visualizacoes", "interacoes", "engajamento", "seguidores"];
/* Excel (.xlsx) sem biblioteca: abre o zip no aparelho e lê as abas */
function abreXlsx(buf) {
  var dv = new DataView(buf), u8 = new Uint8Array(buf), fim = -1, arqs = {}, td = new TextDecoder();
  for (var i = buf.byteLength - 22; i >= 0 && i > buf.byteLength - 66000; i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) return Promise.reject(new Error("Esse arquivo não é um Excel .xlsx"));
  if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("Atualize o navegador para ler Excel"));
  var n = dv.getUint16(fim + 10, true), p = dv.getUint32(fim + 16, true);
  for (var k = 0; k < n; k++) { var nl = dv.getUint16(p + 28, true), nome = td.decode(u8.subarray(p + 46, p + 46 + nl)); arqs[nome] = { met: dv.getUint16(p + 10, true), tam: dv.getUint32(p + 20, true), pos: dv.getUint32(p + 42, true) }; p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true); }
  function xml(nome) {
    var a = arqs[nome]; if (!a) return Promise.resolve(null);
    var ini = a.pos + 30 + dv.getUint16(a.pos + 26, true) + dv.getUint16(a.pos + 28, true), dados = u8.slice(ini, ini + a.tam);
    var t = a.met === 0 ? Promise.resolve(td.decode(dados)) : new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    return t.then(function (x) { return new DOMParser().parseFromString(x, "application/xml"); });
  }
  function tags(el, t) { return [].slice.call(el.getElementsByTagNameNS("*", t)); }
  var abas = Object.keys(arqs).filter(function (x) { return /^xl\/worksheets\/[^\/]+\.xml$/.test(x); });
  return Promise.all([xml("xl/sharedStrings.xml")].concat(abas.map(xml))).then(function (d) {
    var ss = d[0] ? tags(d[0], "si").map(function (si) { return tags(si, "t").map(function (t) { return t.textContent; }).join(""); }) : [];
    return d.slice(1).map(function (doc) {
      return tags(doc, "row").map(function (row) {
        var out = [];
        tags(row, "c").forEach(function (c) {
          var col = 0; (c.getAttribute("r") || "").replace(/\d+/, "").split("").forEach(function (ch) { col = col * 26 + ch.charCodeAt(0) - 64; });
          var t = c.getAttribute("t"), v = tags(c, "v")[0], x = v ? v.textContent : t === "inlineStr" ? tags(c, "t").map(function (y) { return y.textContent; }).join("") : "";
          if (x === "" || t === "e") return;
          out[col - 1] = t === "s" ? ss[+x] : t === "str" || t === "inlineStr" ? x : Number(x);
        });
        return out;
      });
    });
  });
}
/* planilhas de KPIs do Gabriel, semanal e mensal: métricas nas linhas, períodos nas colunas (célula "KPI" na coluna A ou "MÉTRICA" na B) */
var KLINHAS = { visualizacoes: /^visualizacoes( totais)?$/, alcance: /^(contas alcancadas|alcance)( totais| total)?$/, interacoes: /^interacoes( totais| total)?( numero do insights)?$/, engajamento: /^taxa de engajamento/, seguidores: /^(seguidores ganhos|novos seguidores|novos|ganhos)$/ };
function periodo(x) {
  if (typeof x === "number") return x > 40000 && x < 60000 ? [iso(addDays(new Date(1899, 11, 30), Math.floor(x)))] : null;
  var m = String(x || "").match(/\d{1,2}[\/.]\d{1,2}(?:[\/.]\d{2,4})?/g); if (!m) return null;
  var ds = m.slice(0, 2).map(function (t) { var a = t.split(/[\/.]/), y = a[2] ? (a[2].length === 2 ? 2000 + +a[2] : +a[2]) : null; return { d: +a[0], m: +a[1], y: y }; });
  var a = ds[0], lim = iso(addDays(today(), 7)), y = a.y || (ds[1] && ds[1].y ? ds[1].y - (ds[1].m < a.m ? 1 : 0) : null);
  if (!y) { y = today().getFullYear() + 1; while (y + "-" + pad(a.m) + "-" + pad(a.d) > lim) y--; }
  var r = [y + "-" + pad(a.m) + "-" + pad(a.d)]; if (ds[1]) r.push((ds[1].y || y + (ds[1].m < a.m ? 1 : 0)) + "-" + pad(ds[1].m) + "-" + pad(ds[1].d));
  return r;
}
function leKPIs(abas) {
  for (var a = 0; a < abas.length; a++) {
    var R = abas[a], h = -1, L = 0;
    for (var i = 0; i < Math.min(R.length, 15) && h < 0; i++) for (var b = 0; b < 4; b++) if (/^(kpi|kpis|metrica|metricas)$/.test(normT(R[i][b]))) { h = i; L = b; break; }
    if (h < 0) continue;
    var cols = [], mensal = false;
    for (var c = L + 1; c < 80; c++) {
      if (/^(total|media)/.test(normT(R[h][c]))) break;
      var ma = normT(R[h][c]).match(/^(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]* (\d{4}|\d{2})$/);
      if (ma) { mensal = true; cols.push({ c: c, o: { mes: (ma[2].length === 2 ? "20" : "") + ma[2] + "-" + pad("jan fev mar abr mai jun jul ago set out nov dez".split(" ").indexOf(ma[1]) + 1) + "-01" } }); continue; }
      var per = periodo(R[h][c]) || (R[h + 1] && periodo(R[h + 1][c])); if (!per) continue;
      if (per[1] && diff(per[0], per[1]) > 8) throw new Error("Não reconheci os meses. O cabeçalho precisa ser como NOV/26");
      cols.push({ c: c, o: { semana: iso(weekStart(addDays(parse(per[0]), 3))) } });
    }
    if (!cols.length) continue;
    var achou = {};
    for (var l = h + 1; l < R.length; l++) {
      var nome = normT(R[l][L]); if (/^variacao/.test(nome)) break;
      Object.keys(KLINHAS).forEach(function (k) {
        if (achou[k] || !KLINHAS[k].test(nome)) return;
        cols.forEach(function (x) { var v = R[l][x.c]; if (typeof v === "string") v = /\d/.test(v) ? (k === "engajamento" && /%/.test(v) ? numBR(v) / 100 : numBR(v)) : null; if (v == null || isNaN(v)) return; achou[k] = true; x.o[k] = k === "engajamento" ? Math.round((v <= 1 ? v * 100 : v) * 10) / 10 : Math.round(v); });
      });
    }
    var sem = cols.map(function (x) { return x.o; }).filter(function (o) { return o.alcance != null || o.visualizacoes != null; });
    if (!sem.length) throw new Error("A planilha " + (mensal ? "mensal" : "semanal") + " ainda não tem números preenchidos");
    return { mes: mensal, titulo: R.slice(0, h).map(function (x) { return x.join(" "); }).join(" "), semanas: sem };
  }
  throw new Error("Não achei a tabela de KPIs nesse arquivo");
}
function escolhePlanilha(cid) {
  if (precisaRede()) return;
  var inp = document.createElement("input"); inp.type = "file"; inp.accept = ".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; escolhePlanilha.i = inp;
  inp.addEventListener("change", function () { if (inp.files[0]) importaPlanilha(inp.files[0], cid); });
  inp.click();
}
function importaPlanilha(file, cid) {
  var p = /\.xls$/i.test(file.name) ? Promise.reject(new Error("Salve como .xlsx e tente de novo")) : /\.xlsx$/i.test(file.name) || /spreadsheetml/.test(file.type) ? file.arrayBuffer().then(abreXlsx).then(leKPIs) : file.text().then(leCSV);
  p.then(function (r) { if (!r.semanas.length) throw new Error("Nenhuma linha com data válida"); previaPlanilha(r, file.name, cid); }).catch(function (e) { toast(e && e.message || "Não consegui ler esse arquivo"); });
}
function previaPlanilha(r, arquivo, cid) {
  var T = kTipo(r.mes), P1 = T.m ? "mês" : "semana", PN = T.m ? "meses" : "semanas", nov = T.m ? "novo" : "nova";
  r.semanas.forEach(function (o) { if (o.engajamento == null && o.interacoes != null && o.alcance) o.engajamento = Math.round(o.interacoes / o.alcance * 1000) / 10; });
  var txt = " " + normT(r.titulo + " " + arquivo) + " ", cs = D.clientes.filter(function (c) { return (c.status || "ativo") !== "encerrado"; });
  var dono = cs.filter(function (c) { return txt.indexOf(" " + normT(c.nome) + " ") >= 0; })[0] || cs.filter(function (c) { return txt.indexOf(" " + normT(first(c.nome)) + " ") >= 0; })[0];
  sheet('<h2>Importar planilha <em>' + (T.m ? "mensal" : "semanal") + '</em> <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><form id="f-pl"><div class="f"><label for="pl-c">Cliente</label><select id="pl-c">' + cs.map(function (c) { return '<option value="' + c.id + '"' + (c.id === (dono ? dono.id : cid) ? " selected" : "") + ">" + esc(c.nome) + "</option>"; }).join("") + '</select><p class="sub">' + (dono ? "Reconhecido pela planilha." : "A planilha não diz de quem é. Confira o cliente.") + '</p></div><div id="pl-l"></div><button class="p" type="submit"></button></form>');
  var f = $("f-pl"), sel = $("pl-c"), envia = [];
  function pinta() {
    var antes = {}, nv = 0, mu = 0; D[T.t].forEach(function (k) { if (k.cliente_id === sel.value) antes[k[T.d]] = k; }); envia = [];
    var linhas = r.semanas.map(function (o) {
      var k = antes[o[T.d]], est = !k ? nov : KCAMPOS.some(function (x) { return o[x] != null && (k[x] == null || Number(k[x]) !== o[x]); }) ? "muda" : "igual";
      if (est !== "igual") { var rec = { cliente_id: sel.value }; rec[T.d] = o[T.d]; KCAMPOS.forEach(function (x) { rec[x] = o[x] != null ? o[x] : k && k[x] != null ? k[x] : null; }); envia.push(rec); if (k) mu++; else nv++; }
      return '<div class="row"><span class="cd">' + (T.m ? mesNome(o.mes, true) : fmtD(o.semana)) + '</span><div class="m"><b>' + kf(o.alcance) + " alcance · " + kf(o.visualizacoes) + " views</b><p>" + kf(o.interacoes) + " interações · " + (o.engajamento != null ? nf(o.engajamento, 1) + "%" : "—") + " eng. · " + (o.seguidores != null ? "+" + nf(o.seguidores) + " seg." : "—") + '</p></div><span class="chip ' + (est === nov ? "b" : est === "muda" ? "w" : "") + '">' + est + "</span></div>";
    }).reverse();
    $("pl-l").innerHTML = '<p class="sub">' + plural(nv, P1 + " " + nov, PN + " " + nov + "s") + (mu ? " · " + plural(mu, "muda", "mudam") : "") + (r.semanas.length - nv - mu ? " · " + plural(r.semanas.length - nv - mu, "já está igual no app", "já estão iguais no app") : "") + "</p>" + linhas.join("");
    var b = f.querySelector("button[type=submit]"); b.disabled = !envia.length; b.textContent = envia.length ? "Importar " + plural(envia.length, P1, PN) : "Nada novo para importar";
  }
  sel.addEventListener("change", pinta); pinta();
  f.addEventListener("submit", function (e) {
    e.preventDefault(); if (!envia.length || precisaRede()) return; var b = f.querySelector("button[type=submit]"), n = envia.length, id = sel.value; b.disabled = true;
    sb.from(T.t).upsert(envia, { onConflict: "owner,cliente_id," + T.d }).then(function (x) { if (x.error) { b.disabled = false; toast("Não importou: " + x.error.message); return; } ui.res = id; ui.resMes = T.m; closeSheet(); load(); toast(plural(n, P1 + (T.m ? " importado" : " importada"), PN + (T.m ? " importados" : " importadas"))); });
  });
}
/* ---------- cópia de segurança ---------- */
function backup() {
  var data = { exportado_em: new Date().toISOString() }; Object.keys(D).forEach(function (k) { data[k] = D[k]; });
  var b = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), a = document.createElement("a");
  a.href = URL.createObjectURL(b); a.download = "gbocriativo-backup-" + tI() + ".json"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast("Cópia baixada");
}
/* ---------- Google Agenda (link pronto, sem pedir acesso à conta) ---------- */
function gcalLink(s) {
  var c = find("clientes", s.cliente_id), a = new Date(s.inicio), b = new Date(a.getTime() + (s.duracao_min || 60) * 60000);
  function f(d) { return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("Mentoria · " + (c ? c.nome : "mentorado")) + "&dates=" + f(a) + "/" + f(b) + "&details=" + encodeURIComponent((s.notas ? "Pauta: " + s.notas + "\n\n" : "") + "Sessão de mentoria gbocriativo (1 h).") + "&ctz=America/Sao_Paulo";
}
/* ---------- Asana: escolher o projeto do cliente ---------- */
function asanaProjetosSelect(sel, atual) {
  asanaCall("projetos").then(function (r) {
    if (!r || !r.ok) { sel.innerHTML = '<option value="">' + (r && r.error === "sem_chave" ? "Coloque a chave do Asana primeiro" : "Não consegui carregar") + "</option>" + (atual ? '<option value="' + esc(atual) + '" selected>Projeto atual</option>' : ""); return; }
    sel.innerHTML = '<option value="">Nenhum</option>' + r.projetos.map(function (p) { return '<option value="' + p.gid + '"' + (p.gid === atual ? " selected" : "") + ">" + esc(p.nome) + "</option>"; }).join("");
  }, function () { sel.innerHTML = '<option value="">Sem conexão</option>'; });
}


/* ---------- comemoração de gol ---------- */
function torcida() {
  var cores = ["#3b82f6", "#f08c0e", "#f4f2ea"], out = "", n = 18;
  [[0, 58, "#1c2b52", 1.25], [1, 100, "#26396b", 1.45]].forEach(function (fila) {
    for (var i = 0; i < n; i++) {
      var x = (i + (fila[0] ? .5 : 0)) * (400 / n) + ((i * 37) % 9) - 4, y = fila[1], d = (((i * 53 + fila[0] * 17) % 10) / 10 * .25).toFixed(2), c = cores[(i + fila[0]) % 3], k = fila[3] + ((i * 13) % 5) / 25, bandeira = (i + fila[0] * 2) % 4 === 1;
      out += '<g class="f" style="--d:' + d + 's" fill="' + fila[2] + '"><g transform="translate(' + x.toFixed(1) + " " + y + ") scale(" + k.toFixed(2) + ')">' +
        '<g class="ar"><path d="M-6-13-12-31M6-13 12-31" stroke="' + fila[2] + '" stroke-width="3.6" stroke-linecap="round" fill="none"/>' + (bandeira ? '<path d="M-13-33H13" stroke="' + c + '" stroke-width="4" stroke-linecap="round"/>' : "") + "</g>" +
        '<circle cy="-20" r="5.6"/><path d="M-10 6V-7Q-10-14 0-14Q10-14 10-7V6Z"/>' +
        ((i % 6 === 2) ? '<circle class="fx" cx="8" cy="-27" r="2.6" fill="#fff"/>' : "") + "</g></g>";
    }
  });
  return '<div class="gc"><svg viewBox="0 0 400 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + out + "</svg></div>";
}
function gol(sub, valor, rotulo) {
  var o = $("gol"); if (o) o.remove();
  o = document.createElement("div"); o.id = "gol"; o.setAttribute("role", "status");
  o.innerHTML = torcida() + '<div class="gn"><div class="rd"></div><div class="tr"></div><i class="on"></i></div><div class="gb"><i class="tr"></i><svg viewBox="-24 -24 48 48" aria-hidden="true"><circle r="22" fill="#f4f2ea" stroke="#0e0e0c" stroke-width="2"/><path d="M0-7 6.7-2.2 4.1 5.7H-4.1L-6.7-2.2Z" fill="#0e0e0c"/><path d="M0-7V-17M6.7-2.2 16-6M4.1 5.7 10 14M-4.1 5.7-10 14M-6.7-2.2-16-6" stroke="#0e0e0c" stroke-width="2"/><path d="M-6-21-10-17-16-6-21-4M6-21 10-17 16-6 21-4M-10 14-12 19M10 14 12 19" stroke="#0e0e0c" stroke-width="1.6" fill="none"/></svg></div><div class="gf"><i style="left:0;background:#3b82f6"></i><i style="left:20vw;width:6vw;background:#f08c0e;animation-delay:.05s"></i></div><div class="gw"><div class="gt">GOL!</div><div class="gs">' + esc(sub) + "</div>" + (valor ? '<div class="gp"><small>' + esc(rotulo || "") + "</small>" + esc(valor) + "</div>" : "") + "</div>";
  document.body.appendChild(o);
  function sai() { if (o.parentNode) o.remove(); }
  o.addEventListener("click", sai); setTimeout(sai, 2800);
}
function recebidoMes() { var m = tI().slice(0, 7); return D.pagamentos.filter(function (p) { return p.status === "pago" && (p.pago_em || p.vencimento || "").slice(0, 7) === m; }).reduce(function (a, p) { return a + Number(p.valor); }, 0); }
function mrr() { return ativos().reduce(function (a, c) { return a + (Number(c.valor_mensal) || 0); }, 0); }
/* ---------- invencibilidade: dias seguidos com o checklist dos clientes completo ---------- */
function diaCompleto(d) { var its = ckItens(d); if (!its.length) return null; var dd = (D.checklist.filter(function (x) { return x.dia === iso(d); })[0] || {}).itens || {}; return its.every(function (x) { return dd[x[0]]; }); }
function invencivel() { var n = 0, d = today(), hj = diaCompleto(d); if (hj) n++; for (var i = 1; i < 60; i++) { var x = diaCompleto(addDays(d, -i)); if (x === null) continue; if (!x) break; n++; } return n; }
/* ---------- corte de câmera na troca de aba ---------- */
function corte() { if (semMov) return; var c = $("corte"); if (c) c.remove(); c = document.createElement("div"); c.id = "corte"; c.innerHTML = '<i class="c1"></i><i class="c2"></i><i class="c3"></i>'; document.body.appendChild(c); setTimeout(function () { if (c.parentNode) c.remove(); }, 520); }

/* ---------- animações sutis (só ao trocar de aba; respeita "reduzir movimento") ---------- */
var semMov = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function animaEntrada() {
  var m = $("view"); if (!m || semMov) return;
  if ($("splash") && !window.__splashFim) { if (!animaEntrada.esp) { animaEntrada.esp = true; window.addEventListener("gbo-splash-fim", function () { animaEntrada.esp = false; animaEntrada(); }, { once: true }); } return; }
  m.classList.add("anim"); [].forEach.call(m.children, function (el, i) { el.style.setProperty("--i", Math.min(i, 10)); });
  setTimeout(function () { var mm = $("view"); if (mm) mm.classList.remove("anim"); }, 1200);
  [].forEach.call(m.querySelectorAll(".tile .v, .big, .hj-d b, .hb-v, .mm .fech b"), contaNumero);
  [].forEach.call(m.querySelectorAll(".mm .fech div"), function (el, k) { el.style.setProperty("--k", k); });
}
function contaNumero(el) {
  if (document.body.classList.contains("priv")) return;
  var no = el.firstChild; if (!no || no.nodeType !== 3) return;
  var txt = no.nodeValue, mt = txt.match(/^(\D*?)(\d{1,3}(?:\.\d{3})*|\d+)(,\d+)?(.*)$/); if (!mt) return;
  var alvo = Number(mt[2].replace(/\./g, "")), pre = mt[1], suf = (mt[3] || "") + mt[4]; if (!alvo || alvo < 2) return;
  var t0 = performance.now(), dur = 650;
  function passo(t) { var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3), n = Math.round(alvo * e); no.nodeValue = pre + n.toLocaleString("pt-BR") + suf; if (k < 1) requestAnimationFrame(passo); else no.nodeValue = txt; }
  no.nodeValue = pre + "0" + suf; requestAnimationFrame(passo);
}

/* ---------- minhas contas (23/12/2026): gastos, contas fixas, planejamento, compras e parcelas ----------
   Renda = pagamentos dos clientes + entradas lançadas aqui. Tudo é gravado com grava(), então funciona sem internet. */
var CT_CAT = ["Casa", "Mercado", "Transporte", "Saúde", "Lazer", "Estudos", "Assinaturas", "Ferramentas", "Impostos", "Outros"];
var CT_ABAS = [["mes", "Mês"], ["ano", "Ano"], ["plan", "Planejar"], ["compras", "Compras"], ["parc", "Parcelas"]];
var CT_PRI = { alta: ["Alta", "r"], media: ["Média", "w"], baixa: ["Baixa", ""] }, CT_PO = { alta: 0, media: 1, baixa: 2 };
function ctHoje() { return tI().slice(0, 7); }
function ctSoma(m, n) { var a = m.split("-").map(Number), d = new Date(a[0], a[1] - 1 + n, 1); return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
function ctNome(m, curto) { var a = m.split("-").map(Number), s = new Date(a[0], a[1] - 1, 1).toLocaleDateString("pt-BR", { month: curto ? "short" : "long" }).replace(".", ""); return s; }
function ctNomeA(m) { return ctNome(m, true) + "/" + m.slice(0, 4); }
function ctVenc(m, dia) { var a = m.split("-").map(Number); return m + "-" + pad(Math.min(dia, new Date(a[0], a[1], 0).getDate())); }
function ctConf() { return (D.config && D.config.contas) || {}; }
function brlc(n) { n = Number(n) || 0; return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
/* olho (31/12/2026, v84): esconde os valores em dinheiro em todas as telas; estado em gbo-priv.
   Com ele fechado, todo "R$ 123" que entra na tela ganha <span class="vl">, coberto por uma tarja. Mensagens e campos de edição ficam de fora. */
function olhoBtn() { var olho = document.body.classList.contains("priv"); return '<button class="ghost ico" data-act="ct-olho" aria-pressed="' + olho + '" aria-label="' + (olho ? "Mostrar valores" : "Esconder valores") + '"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' + (olho ? '<path d="M4 4l16 16"/>' : "") + '</svg></button>'; }
var VLR = /[+-]?R\$\s?\d[\d.]*(,\d+)?/;
function escondeV(raiz) {
  if (!document.body.classList.contains("priv") || !raiz || route() === "msgs" && raiz.closest && raiz.closest("#app")) return;
  if (raiz.nodeType === 3) raiz = raiz.parentNode; if (!raiz || raiz.nodeType !== 1 || raiz.closest(".vl,.msg,textarea,script,style,#rt-ler,#lock,#splash")) return;
  var w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), l = [], n; while ((n = w.nextNode())) if (VLR.test(n.nodeValue) && !n.parentNode.closest(".vl,.msg,textarea,option,script,style")) l.push(n);
  l.forEach(function (n) { var m; while (n && (m = n.nodeValue.match(VLR))) { var a = n.splitText(m.index), r = a.splitText(m[0].length), s = document.createElement("span"); s.className = "vl"; a.parentNode.replaceChild(s, a); s.appendChild(a); n = r; } });
  [].forEach.call(raiz.querySelectorAll("[title*='R$']"), function (e) { e.removeAttribute("title"); });
}
new MutationObserver(function (ms) { if (document.body.classList.contains("priv")) ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.isConnected) escondeV(n); }); }); }).observe(document.body, { childList: true, subtree: true });
function vl(n, cent) { n = Number(n) || 0; if (Math.abs(n) < 0.5 && !cent) n = 0; return '<span class="vl">' + (cent ? brlc(n) : brl(n)) + "</span>"; }
function soma(l, f) { return l.reduce(function (a, x) { return a + (Number(f ? f(x) : x.valor) || 0); }, 0); }
function ctVencParc(f, n) { return ctVenc(ctSoma(f.primeira.slice(0, 7), n - 1), f.dia); }
/* contas fixas e parcelas ainda não pagas no mês (no mês atual, junta o que ficou atrasado) */
function ctPend(m) {
  var out = [], cur = ctHoje();
  D.contas_fixas.forEach(function (c) {
    (m === cur ? [ctSoma(m, -1), m] : [m]).forEach(function (mm) {
      if (c.inicio > mm || (c.fim && c.fim < mm)) return;
      if (D.gastos.some(function (g) { return g.conta_id === c.id && g.competencia === mm; })) return;
      out.push({ k: "conta", id: c.id, comp: mm, desc: c.descricao, valor: Number(c.valor), data: ctVenc(mm, c.dia), cat: c.categoria, uso: c.uso, tipo: c.tipo, varia: c.varia });
    });
  });
  D.financiamentos.forEach(function (f) {
    for (var n = f.pagas + 1; n <= f.total_parcelas; n++) {
      var v = ctVencParc(f, n), mm = v.slice(0, 7); if (mm > m) break;
      if (mm === m || m === cur) out.push({ k: "parc", id: f.id, n: n, comp: mm, desc: f.descricao, sub: n + " de " + f.total_parcelas, valor: Number(f.valor_parcela), data: v, cat: f.categoria, uso: f.uso, tipo: "saida" });
    }
  });
  return out.sort(function (a, b) { return a.data < b.data ? -1 : 1; });
}
function ctClientes(m) {
  var cur = ctHoje();
  return { pagos: D.pagamentos.filter(function (p) { return p.status === "pago" && (p.pago_em || p.vencimento || "").slice(0, 7) === m; }),
    pend: D.pagamentos.filter(function (p) { var v = (p.vencimento || "").slice(0, 7); return p.status !== "pago" && v && (v === m || (m === cur && v < m)); }) };
}
/* retrato do mês: o que já aconteceu, o que falta e quanto fica livre depois do planejado */
function ctMes(m) {
  var cur = ctHoje(), gs = D.gastos.filter(function (g) { return g.data.slice(0, 7) === m; }), cl = ctClientes(m), pend = ctPend(m), r = { m: m, gastos: gs, cl: cl, pend: pend };
  r.entrou = soma(cl.pagos) + soma(gs.filter(function (g) { return g.tipo === "entrada"; }));
  r.aEntrar = soma(cl.pend) + soma(pend.filter(function (p) { return p.tipo === "entrada"; }));
  var sai = gs.filter(function (g) { return g.tipo === "saida"; }), falta = pend.filter(function (p) { return p.tipo === "saida"; });
  r.saiu = soma(sai); r.aSair = soma(falta); r.cats = {};
  function cat(c) { return r.cats[c] || (r.cats[c] = { gasto: 0, pend: 0, lim: 0 }); }
  sai.forEach(function (g) { cat(g.categoria).gasto += Number(g.valor); });
  falta.forEach(function (p) { cat(p.cat).pend += p.valor; });
  var lim = ctConf().limites || {}; Object.keys(lim).forEach(function (c) { if (Number(lim[c])) cat(c).lim = Number(lim[c]); });
  r.planeja = 0; if (m >= cur) Object.keys(r.cats).forEach(function (c) { var x = r.cats[c]; r.planeja += Math.max(0, x.lim - x.gasto - x.pend); });
  r.guardar = 0; if (m >= cur) D.compras.forEach(function (c) {
    if (c.status !== "querendo" || !Number(c.guardar_mes)) return;
    var a = cur.split("-").map(Number), b = m.split("-").map(Number), k = (b[0] - a[0]) * 12 + b[1] - a[1], ja = k ? 0 : soma(gs.filter(function (g) { return g.compra_id === c.id && g.categoria === "Guardado"; }));
    r.guardar += Math.max(0, Math.min(Number(c.guardar_mes) - ja, Number(c.preco) - Number(c.guardado) - Number(c.guardar_mes) * k));
  });
  r.entra = r.entrou + r.aEntrar; r.sai = r.saiu + r.aSair; r.sobra = r.entra - r.sai;
  r.livre = r.sobra - r.planeja - r.guardar; r.certo = r.livre - r.aEntrar;
  return r;
}
/* contratos cuja última parcela cai antes do mês m */
function ctFimContrato(m) {
  var ant = ctSoma(m, -1);
  return ativos().filter(function (c) { var ps = D.pagamentos.filter(function (p) { return p.cliente_id === c.id && p.vencimento; }).map(function (p) { return p.vencimento.slice(0, 7); }).sort(); return ps.length && ps[ps.length - 1] === ant; });
}
function ctApertos() {
  var cur = ctHoje(), out = [], ant = ctMes(cur);
  for (var i = 1; i <= 6; i++) {
    var m = ctSoma(cur, i), r = ctMes(m), fins = ctFimContrato(m), cai = ant.entra - r.entra, porque = fins.length ? "Últimas parcelas já combinadas de " + fins.map(function (c) { return first(c.nome); }).join(" e ") + " caem até " + ctNome(ctSoma(m, -1)) + ". Renovar muda essa conta." : "";
    if (r.livre < 0) out.push({ m: m, t: "Faltam " + vl(-r.livre) + " para fechar " + ctNome(m), s: "Entra " + vl(r.entra) + " e o planejado é gastar " + vl(r.entra - r.livre) + ". " + esc(porque), g: 2 });
    else if (cai > 0 && cai >= ant.entra * 0.3 && fins.length) out.push({ m: m, t: "Em " + ctNome(m) + " entram " + vl(cai) + " a menos", s: esc(porque), g: 1 });
    ant = r;
  }
  return out;
}
/* "Posso comprar?": à vista ou parcelado, olhando o que sobra nos próximos meses */
function ctCabe(preco, vezes, ja) {
  var cur = ctHoje(), r = ctMes(cur), p = Math.max(0, preco - (ja || 0)), i, m, x;
  if (vezes <= 1 && p > r.livre) for (i = 0, x = r.livre; i <= 6; i++) { if (i) x += ctMes(ctSoma(cur, i)).livre; if (x >= p) break; if (i === 6 && x < 0) return { c: "r", t: "Melhor segurar", s: "Mesmo sem esta compra, faltam " + vl(-x) + " nos próximos 6 meses com o que já está combinado com os clientes." }; }
  if (vezes > 1) {
    var parc = p / vezes, ruim = null, folga = Infinity;
    for (i = 1; i <= Math.min(vezes, 12); i++) { m = ctSoma(cur, i); x = ctMes(m).livre - parc; folga = Math.min(folga, x); if (x < 0 && !ruim) ruim = { m: m, f: -x }; }
    if (!ruim) return { c: "g", t: "Cabe em " + vezes + "x de " + vl(parc, 1), s: "No mês mais justo ainda sobram " + vl(folga) + "." + (vezes > 12 ? " Olhei só os próximos 12 meses." : "") };
    return { c: "r", t: "Em " + vezes + "x de " + vl(parc, 1) + " fica apertado", s: "Em " + ctNomeA(ruim.m) + " faltariam " + vl(ruim.f) + ", contando só o que já está combinado com os clientes." };
  }
  if (p <= r.certo) return { c: "g", t: "Pode comprar hoje", s: "Cabe no dinheiro que já entrou e ainda sobram " + vl(r.certo - p) + " livres no mês." };
  if (p <= r.livre) return { c: "w", t: "Cabe, mas espere receber", s: "Só fecha quando entrarem os " + vl(r.aEntrar) + " que faltam este mês." };
  var acc = r.livre;
  for (i = 1; i <= 12; i++) { m = ctSoma(cur, i); acc += ctMes(m).livre; if (acc >= p) return { c: "w", t: "Dá para comprar em " + ctNomeA(m), s: "Juntando o que sobra até lá. Neste mês, o livre é " + vl(Math.max(0, r.livre)) + "." }; }
  return { c: "r", t: "Ainda não cabe", s: "O que já está combinado com os clientes não cobre em 12 meses. Faltariam " + vl(p - Math.max(0, acc)) + "." };
}
function ctTaxa(valor, parc, n) { if (!(valor > 0) || parc * n <= valor) return null; var a = 0, b = 1; for (var k = 0; k < 80; k++) { var i = (a + b) / 2, pv = parc * (1 - Math.pow(1 + i, -n)) / i; if (pv > valor) a = i; else b = i; } return Math.round(a * 1e4) / 100; }
function ctAdianta(f, k) {
  var r = f.total_parcelas - f.pagas, i = Number(f.juros_mes) / 100, v = Number(f.valor_parcela), custo = 0; k = Math.max(1, Math.min(r, k || 1));
  for (var t = r - k + 1; t <= r; t++) custo += v / Math.pow(1 + i, t);
  return { k: k, custo: custo, eco: k * v - custo, fim: k < r ? ctVencParc(f, f.total_parcelas - k) : null };
}
function ctSimTxt(f, k) { var s = ctAdianta(f, k); return "Pagando hoje cerca de <b>" + vl(s.custo) + "</b>, você economiza <b>" + vl(s.eco) + "</b> de juros e " + (s.fim ? "termina em <b>" + ctNomeA(s.fim.slice(0, 7)) + "</b>." : "<b>quita tudo</b>."); }

/* gravação */
function ctGrava(op, falha) { return grava(op).then(function (r) { if (!r.ok) { toast("Não salvou: " + ((r.error && r.error.message) || "tente de novo")); if (falha) falha(); load(); } saveCache(); return r; }); }
function ctNovo(col, row, msg) { row = Object.assign({ id: novoId(), owner: user.id }, row); D[col].push(row); saveCache(); render(); return ctGrava({ t: "insert", col: col, data: row }).then(function (r) { if (r.ok && msg) toast(msg + (r.fila ? " (salvo no aparelho)" : "")); return row; }); }
function ctApaga(col, id) { D[col] = D[col].filter(function (x) { return x.id !== id; }); saveCache(); closeSheet(); render(); ctGrava({ t: "delete", col: col, id: id }).then(function (r) { if (r.ok) toast("Apagado"); }); }
function ctPagar(k, id, comp, valor, data) {
  if (k === "parc") {
    var f = find("financiamentos", id), n = f.pagas + 1; if (n > f.total_parcelas) return;
    upd("financiamentos", id, { pagas: n });
    ctNovo("gastos", { tipo: "saida", descricao: f.descricao + " " + n + "/" + f.total_parcelas, valor: Number(f.valor_parcela), data: tI(), categoria: f.categoria, uso: f.uso, financ_id: f.id, parcela: n }, n === f.total_parcelas ? "Última parcela paga! 🎉" : "Parcela " + n + " de " + f.total_parcelas + " paga");
    return;
  }
  var c = find("contas_fixas", id);
  ctNovo("gastos", { tipo: c.tipo, descricao: c.descricao, valor: valor == null ? Number(c.valor) : valor, data: data || tI(), categoria: c.categoria, uso: c.uso, conta_id: c.id, competencia: comp }, c.tipo === "entrada" ? "Entrada registrada" : "Conta paga ✓");
}
function ctApagaGasto(g) {
  if (g.financ_id && g.parcela) { var f = find("financiamentos", g.financ_id); if (f && f.pagas === g.parcela) upd("financiamentos", f.id, { pagas: g.parcela - 1 }); }
  if (g.compra_id && g.categoria === "Guardado") { var c = find("compras", g.compra_id); if (c) upd("compras", c.id, { guardado: Math.max(0, Number(c.guardado) - Number(g.valor)) }); }
  ctApaga("gastos", g.id);
}

/* peças da tela */
function ctUso(u) { return u === "trabalho" ? '<span class="pill b">Trabalho</span>' : ""; }
function ctBar(p, cls) { return '<div class="bar ctb ' + (cls || "") + '"><i style="width:' + Math.max(0, Math.min(100, p || 0)).toFixed(1) + '%"></i></div>'; }
function rowPend(p) {
  var d = diff(tI(), p.data), ent = p.tipo === "entrada";
  return '<div class="row"><span class="cd ' + (d < 0 ? "l" : d === 0 ? "t" : d <= 7 ? "s" : "") + '">' + fmtD(p.data) + '</span><div class="m"><b>' + esc(p.desc) + "</b><p>" + vl(p.valor, 1) + (p.sub ? " · parcela " + p.sub : "") + (p.varia ? " · valor muda" : "") + (d < 0 ? " · atrasada" : d === 0 ? " · vence hoje" : d === 1 ? " · vence amanhã" : "") + '</p></div><div class="e"><button class="sm p" data-ctpay="' + p.k + '" data-id="' + p.id + '" data-comp="' + p.comp + '">' + (ent ? "Recebi" : "Paguei") + "</button></div></div>";
}
function ctCat(r) {
  var ks = Object.keys(r.cats).filter(function (c) { return r.cats[c].gasto > 0; }).sort(function (a, b) { return r.cats[b].gasto - r.cats[a].gasto; }); if (!ks.length) return "";
  var mx = r.cats[ks[0]].gasto;
  return '<section class="card"><h2>Para onde <em>foi</em></h2>' + ks.map(function (c) { var x = r.cats[c]; return '<div class="ctc"><span>' + esc(c) + "</span><b>" + vl(x.gasto) + "</b><small>" + Math.round(x.gasto / r.saiu * 100) + "%</small>" + ctBar(x.gasto / mx * 100, "out") + "</div>"; }).join("") + "</section>";
}
function ctViewMes() {
  var m = ui.ctMes || ctHoje(), cur = ctHoje(), r = ctMes(m), passado = m < cur, futuro = m > cur, uso = ui.ctUso || "todos";
  var h = '<div class="ctnav full"><button class="ghost ico" data-ctm="-1" aria-label="Mês anterior">‹</button><b>' + ctNome(m) + " de " + m.slice(0, 4) + '</b><button class="ghost ico" data-ctm="1" aria-label="Próximo mês">›</button></div>';
  var dias = futuro ? 0 : new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate() - new Date().getDate() + 1;
  h += '<section class="card full cth fn"><small>' + (passado ? "Resultado de " + ctNome(m) : r.livre >= 0 ? "Livre em " + ctNome(m) : "Falta para fechar " + ctNome(m)) + '</small><b class="big' + ((passado ? r.entrou - r.saiu : r.livre) < 0 ? " ruim" : "") + '">' + vl(Math.abs(passado ? r.entrou - r.saiu : r.livre)) + '</b><p class="ctf2">' + (passado ? "Em " + ctNome(m) + " entraram " + vl(r.entrou) + ", saíram " + vl(r.saiu) + " e " + (r.entrou - r.saiu >= 0 ? "sobraram " : "faltaram ") + "<em>" + vl(Math.abs(r.entrou - r.saiu)) + "</em>."
    : "") + "</p>";
  if (!passado) h += '<p class="sub">' + (r.planeja || r.guardar ? "Já descontei " + [r.planeja ? vl(r.planeja) + " dos seus limites" : "", r.guardar ? vl(r.guardar) + " para guardar" : ""].filter(Boolean).join(" e ") + ". " : "") + (!futuro && r.livre > 0 && dias > 0 ? "Dá " + vl(r.livre / dias) + " por dia até o fim do mês." : "") + (!futuro && r.livre >= 0 && r.aEntrar > 0 && r.certo < 0 ? " Conte com isso só depois de receber os clientes." : "") + "</p>";
  h += '<div class="ctq"><div><span><i class="in"></i>Já entrou</span><b>' + vl(r.entrou) + "</b><small>" + plural(r.cl.pagos.length, "pagamento de cliente", "pagamentos de clientes") + '</small></div><div><span><i class="in prev"></i>Previsto entrar</span><b>' + vl(r.aEntrar) + "</b><small>" + (r.cl.pend.length ? plural(r.cl.pend.length, "parcela a receber", "parcelas a receber") : "nada pendente") + '</small></div><div><span><i class="out"></i>Já saiu</span><b>' + vl(r.saiu) + "</b><small>" + vl(soma(r.gastos.filter(function (g) { return g.tipo === "saida" && g.uso === "trabalho"; }))) + ' do trabalho</small></div><div><span><i class="out prev"></i>Falta pagar</span><b>' + vl(r.aSair) + "</b><small>" + plural(r.pend.filter(function (p) { return p.tipo === "saida"; }).length, "conta", "contas") + "</small></div></div></section>";
  var f = function (x) { return uso === "todos" || x.uso === uso; }, pend = r.pend.filter(f), gs = r.gastos.filter(f).sort(function (a, b) { return a.data === b.data ? ((a.criado_em || "z") < (b.criado_em || "z") ? 1 : -1) : a.data < b.data ? 1 : -1; });
  h += '<div class="seg pills full" role="group" aria-label="Filtrar">' + [["todos", "Tudo"], ["pessoal", "Pessoal"], ["trabalho", "Trabalho"]].map(function (o) { return '<button data-ctuso="' + o[0] + '" aria-pressed="' + (uso === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div>";
  h += '<section class="card"><h2>Falta <em>pagar</em> <small>' + (pend.length ? vl(soma(pend.filter(function (p) { return p.tipo === "saida"; }))) : "") + "</small></h2>" + (pend.length ? pend.map(rowPend).join("") : '<p class="empty">' + (D.contas_fixas.length || D.financiamentos.length ? "Tudo pago neste mês ✓" : "Cadastre aluguel, internet e outras contas que se repetem.") + "</p>") + '<button style="width:100%;margin-top:8px" data-ctfixa="">+ Conta fixa</button></section>';
  h += '<section class="card"><h2>Gastos do <em>mês</em> <small>' + plural(gs.length, "lançamento", "lançamentos") + "</small></h2>" + (gs.length ? gs.slice(0, ui.ctTodos ? 999 : 8).map(function (g) { return '<div class="row tap" data-ctg="' + g.id + '"><span class="cd">' + fmtD(g.data) + '</span><div class="m"><b>' + esc(g.descricao) + "</b><p>" + esc(g.categoria) + " " + ctUso(g.uso) + '</p></div><b class="ctv' + (g.tipo === "entrada" ? " in" : "") + '">' + (g.tipo === "entrada" ? "+ " : "") + vl(g.valor, 1) + "</b></div>"; }).join("") + (gs.length > 8 && !ui.ctTodos ? '<button style="width:100%;margin-top:8px" data-act="ct-todos">Ver os ' + gs.length + "</button>" : "") : '<p class="empty">Nenhum gasto lançado.</p>') + "</section>";
  h += ctCat(r);
  if (r.cl.pend.length) h += '<section class="card"><h2>Ainda vai <em>entrar</em> <small>dos clientes</small></h2>' + r.cl.pend.map(function (p) { return '<div class="row"><span class="cd ' + (p.vencimento < tI() ? "l" : "") + '">' + fmtD(p.vencimento) + '</span><div class="m"><b>' + esc(cname(p.cliente_id)) + "</b><p>" + esc(p.descricao || "") + '</p></div><b class="ctv">' + vl(p.valor) + "</b></div>"; }).join("") + "</section>";
  if (D.contas_fixas.length) h += '<section class="card"><h2>Contas <em>fixas</em> <small>' + vl(soma(D.contas_fixas.filter(function (c) { return c.tipo === "saida" && !(c.fim && c.fim < cur); }))) + "/mês</small></h2>" + D.contas_fixas.slice().sort(function (a, b) { return a.dia - b.dia; }).map(function (c) { return '<div class="row tap" data-ctfixa="' + c.id + '"><span class="cd">dia ' + c.dia + '</span><div class="m"><b>' + esc(c.descricao) + "</b><p>" + esc(c.categoria) + (c.fim ? " · até " + ctNomeA(c.fim) : "") + " " + ctUso(c.uso) + '</p></div><b class="ctv' + (c.tipo === "entrada" ? " in" : "") + '">' + vl(c.valor, 1) + "</b></div>"; }).join("") + "</section>";
  return h;
}
function ctViewAno() {
  var cur = ctHoje(), ya = Number(cur.slice(0, 4)), y = ui.ctAno || ya, ms = [], i;
  for (i = 1; i <= 12; i++) ms.push(ctMes(y + "-" + pad(i)));
  var ent = soma(ms, function (r) { return r.entra; }), sai = soma(ms, function (r) { return r.sai + r.planeja; }), feitos = ms.filter(function (r) { return r.m <= cur; }), temG = D.gastos.length > 0;
  var mx = Math.max.apply(null, ms.map(function (r) { return Math.max(r.entra, r.sai + r.planeja); })) || 1, sel = ui.ctSel && ui.ctSel.slice(0, 4) === String(y) ? ui.ctSel : y === ya ? cur : y + "-01", rs = ms[Number(sel.slice(5)) - 1];
  var h = '<div class="seg pills full" role="group" aria-label="Ano">' + [ya - 1, ya, ya + 1].filter(function (a) { return a >= 2026; }).map(function (a) { return '<button data-ctano="' + a + '" aria-pressed="' + (a === y) + '">' + (a < ya ? "Fechamento " : a === ya ? "O ano até aqui · " : "Planejamento ") + a + "</button>"; }).join("") + "</div>";
  var entR = soma(feitos, function (r) { return r.entrou; }), saiR = soma(feitos, function (r) { return r.saiu; });
  h += '<section class="card full cth"><p class="ctf">' + (y > ya ? "Já estão garantidos <em>" + vl(ent) + "</em> para " + y + ", e as contas planejadas somam " + vl(sai) + "." : "Em " + y + " entraram <em>" + vl(entR) + "</em>" + (temG ? " e saíram " + vl(saiR) : "") + ".") + "</p>" + (y > ya ? '<p class="sub">Entradas: só parcelas já combinadas com clientes. Renovações e clientes novos somam por cima.</p>' : !temG ? '<p class="sub">Os gastos aparecem aqui conforme você lança.</p>' : "");
  var com = ms.filter(function (r) { return y > ya ? r.entra > 0 : r.m <= cur && r.entrou > 0; }).sort(function (a, b) { return b.entra - a.entra; });
  if (com.length > 1) h += '<div class="ctq tres"><div><span>Mês mais forte</span><b>' + ctNome(com[0].m) + "</b><small>" + vl(com[0].entra) + " de entrada</small></div><div><span>Mês mais fraco</span><b>" + ctNome(com[com.length - 1].m) + "</b><small>" + vl(com[com.length - 1].entra) + " de entrada</small></div><div><span>Média por mês</span><b>" + vl((y > ya ? ent / 12 : entR / com.length)) + "</b><small>" + (y > ya ? "nos 12 meses" : "nos " + com.length + " meses com entrada") + "</small></div></div>";
  h += "</section>";
  h += '<section class="card full"><h2>Mês a <em>mês</em></h2><div class="ctl"><span><i class="in"></i>Entra</span><span><i class="out"></i>Sai</span><span><i class="prevl"></i>Previsto</span></div><div class="ctg" role="group" aria-label="Entradas e saídas por mês">' + ms.map(function (r) { var pv = r.m > cur, s = r.sai + r.planeja; return '<button data-ctsel="' + r.m + '" aria-pressed="' + (r.m === sel) + '" aria-label="' + ctNome(r.m) + ": entra " + brl(r.entra) + ", sai " + brl(s) + '"><span class="cb"><i class="in' + (pv ? " prev" : "") + '" style="height:' + (r.entra / mx * 100).toFixed(1) + '%"></i><i class="out' + (pv ? " prev" : "") + '" style="height:' + (s / mx * 100).toFixed(1) + '%"></i></span><small>' + ctNome(r.m, true) + "</small></button>"; }).join("") + '</div><div class="ctr"><b>' + ctNome(sel) + "</b><span>Entra " + vl(rs.entra) + "</span><span>Sai " + vl(rs.sai + rs.planeja) + "</span><span>" + (rs.entra - rs.sai - rs.planeja >= 0 ? "Sobra " : "Falta ") + vl(Math.abs(rs.entra - rs.sai - rs.planeja)) + '</span><button class="lnk" data-ctver="' + sel + '">Abrir mês</button></div>';
  h += '<details class="ctd"><summary>Ver todos os números</summary><table><tr><th>Mês</th><th>Entra</th><th>Sai</th><th>Saldo</th></tr>' + ms.map(function (r) { var s = r.sai + r.planeja; return "<tr><td>" + ctNome(r.m) + "</td><td>" + vl(r.entra) + "</td><td>" + vl(s) + "</td><td>" + vl(r.entra - s) + "</td></tr>"; }).join("") + "</table></details></section>";
  var ev = []; ms.forEach(function (r) { if (r.m >= cur) ctFimContrato(ctSoma(r.m, 1)).forEach(function (c) { ev.push([r.m, "Última parcela de " + c.nome, c.fim ? "contrato até " + fmtDY(c.fim) : "sem renovação registrada"]); }); });
  D.financiamentos.forEach(function (f) { var u = ctVencParc(f, f.total_parcelas); if (f.pagas < f.total_parcelas && u.slice(0, 4) === String(y)) ev.push([u.slice(0, 7), "Termina " + f.descricao, "libera " + brl(f.valor_parcela) + " por mês"]); });
  ev.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  if (ev.length) h += '<section class="card full"><h2>O que muda no <em>ano</em></h2>' + ev.map(function (e) { return '<div class="row"><span class="cd">' + ctNome(e[0], true) + '</span><div class="m"><b>' + esc(e[1]) + "</b><p>" + esc(e[2]) + "</p></div></div>"; }).join("") + "</section>";
  return h;
}
function ctViewPlan() {
  var r = ctMes(ctHoje()), lim = Object.keys(r.cats).filter(function (c) { return r.cats[c].lim; }).sort(function (a, b) { var x = r.cats[a], y = r.cats[b]; return (y.gasto + y.pend) / y.lim - (x.gasto + x.pend) / x.lim; }), sem = Object.keys(r.cats).filter(function (c) { return !r.cats[c].lim && c !== "Guardado" && r.cats[c].gasto + r.cats[c].pend > 0; }), ap = ctApertos();
  var h = '<section class="card"><h2>Limites de <em>' + ctNome(ctHoje()) + '</em> <button class="sm" data-act="ct-lim">Editar</button></h2>' + (lim.length ? lim.map(function (c) { var x = r.cats[c], u = x.gasto + x.pend, p = u / x.lim * 100; return '<div class="ctc"><span>' + esc(c) + "</span><b>" + vl(u) + "</b><small>de " + vl(x.lim) + "</small>" + ctBar(p, p > 100 ? "bad" : p > 80 ? "warn" : "") + '<p class="sub">' + (u > x.lim ? "⚠ Passou " + vl(u - x.lim) : "Restam " + vl(x.lim - u)) + (x.pend ? " · " + vl(x.pend) + " ainda a pagar" : "") + "</p></div>"; }).join("") : '<p class="empty">Defina quanto quer gastar por mês em mercado, lazer, transporte…</p>') + (sem.length ? '<p class="sub" style="margin-top:10px">Sem limite: ' + sem.map(function (c) { return esc(c) + " (" + vl(r.cats[c].gasto + r.cats[c].pend) + ")"; }).join(", ") + "</p>" : "") + "</section>";
  h += '<section class="card"><h2>Meses mais <em>apertados</em> <small>próximos 6</small></h2>' + (ap.length ? ap.slice(0, 3).map(function (a) { return '<div class="row"><span class="cd ' + (a.g === 2 ? "l" : "s") + '">' + ctNome(a.m, true) + '</span><div class="m"><b>' + a.t + "</b><p>" + a.s + "</p></div></div>"; }).join("") : '<p class="empty">Nenhum aperto à vista ✓</p>') + (ap.length > 3 ? '<p class="sub" style="margin-top:8px">Também em ' + ap.slice(3).map(function (a) { return ctNome(a.m); }).join(", ") + ".</p>" : "") + '<p class="sub" style="margin-top:8px">Conta só as parcelas já combinadas com os clientes.</p></section>';
  return h;
}
function ctResp(q) { if (!(q.preco > 0)) return '<p class="sub">Digite o preço para ver se cabe no mês.</p>'; var x = ctCabe(q.preco, q.vezes, q.ja); return '<div class="ctx ' + x.c + '"><b>' + { g: "✓ ", w: "◷ ", r: "✕ " }[x.c] + x.t + "</b><p>" + x.s + "</p></div>" + (!D.contas_fixas.length && !D.financiamentos.length ? '<p class="sub">Cadastre suas contas fixas para a resposta ficar certa.</p>' : ""); }
function ctViewCompras() {
  var q = ui.ctQ || (ui.ctQ = { preco: 0, vezes: 1, ja: 0 }), qs = D.compras.filter(function (c) { return c.status === "querendo"; }).sort(function (a, b) { return CT_PO[a.prioridade] - CT_PO[b.prioridade]; }), ok = D.compras.filter(function (c) { return c.status === "comprado"; });
  var h = '<section class="card full"><h2>Posso <em>comprar?</em></h2><div class="ct3"><div class="f"><label for="cq-p">Preço (R$)</label><input id="cq-p" data-ctq="preco" type="number" min="0" step="0.01" inputmode="decimal" value="' + (q.preco || "") + '" placeholder="0"></div><div class="f"><label for="cq-v">Vezes</label><input id="cq-v" data-ctq="vezes" type="number" min="1" max="48" inputmode="numeric" value="' + q.vezes + '"></div><div class="f"><label for="cq-j">Já tenho (R$)</label><input id="cq-j" data-ctq="ja" type="number" min="0" step="0.01" inputmode="decimal" value="' + (q.ja || "") + '" placeholder="0"></div></div><div id="ctq-r" aria-live="polite">' + ctResp(q) + "</div></section>";
  h += '<section class="card full"><h2>Quero <em>comprar</em> <button class="sm p" data-ctcomp="">+ Item</button></h2>' + (qs.length ? qs.map(function (c) { var g = Number(c.guardado), p = Number(c.preco), gm = Number(c.guardar_mes), n = gm ? Math.ceil((p - g) / gm) : 0; return '<div class="ctk"><div class="ctk-h" data-ctcomp="' + c.id + '"><b>' + esc(c.nome) + '</b><span class="pill ' + CT_PRI[c.prioridade][1] + '">' + CT_PRI[c.prioridade][0] + "</span>" + ctUso(c.uso) + '<b class="ctv">' + vl(p) + "</b></div>" + ctBar(p ? g / p * 100 : 0) + '<p class="sub">' + vl(g) + " guardados" + (g >= p ? " · já dá para comprar ✓" : gm ? " · " + vl(gm) + "/mês, chega em " + ctNomeA(ctSoma(ctHoje(), n)) : " · sem valor por mês") + '</p><div class="e"><button class="sm" data-ctver2="' + c.id + '">Cabe?</button><button class="sm" data-ctguarda="' + c.id + '">Guardar</button><button class="sm p" data-ctbuy="' + c.id + '">Comprei</button></div></div>'; }).join("") : '<p class="empty">Anote o que quer comprar, com preço e prioridade.</p>') + "</section>";
  if (ok.length) h += '<section class="card full"><h2>Já <em>comprei</em></h2>' + ok.slice(-6).reverse().map(function (c) { return '<div class="row tap" data-ctcomp="' + c.id + '"><span class="cd">' + fmtD(c.comprado_em) + '</span><div class="m"><b>' + esc(c.nome) + '</b></div><b class="ctv">' + vl(c.preco) + "</b></div>"; }).join("") + "</section>";
  return h;
}
function ctViewParc() {
  var at = D.financiamentos.filter(function (f) { return f.pagas < f.total_parcelas; }), qt = D.financiamentos.filter(function (f) { return f.pagas >= f.total_parcelas; }), tot = soma(at, function (f) { return f.valor_parcela; }), falta = soma(at, function (f) { return (f.total_parcelas - f.pagas) * f.valor_parcela; });
  var h = at.length ? '<section class="card full cth"><p class="ctf">Suas parcelas somam <em>' + vl(tot) + "</em> por mês, e faltam " + vl(falta) + " no total.</p></section>" : "";
  h += at.map(function (f) {
    var r = f.total_parcelas - f.pagas, prox = ctVencParc(f, f.pagas + 1), fim = ctVencParc(f, f.total_parcelas), j = Number(f.juros_mes);
    return '<section class="card"><h2>' + esc(f.descricao) + ' <button class="sm ghost" data-ctfin="' + f.id + '">Editar</button></h2><div class="big">' + f.pagas + "<small> de " + f.total_parcelas + " pagas</small></div>" + ctBar(f.pagas / f.total_parcelas * 100) + '<div class="ctq duas"><div><span>Já pagou</span><b>' + vl(f.pagas * f.valor_parcela) + "</b></div><div><span>Falta</span><b>" + vl(r * f.valor_parcela) + "</b></div><div><span>Parcela</span><b>" + vl(f.valor_parcela, 1) + "</b></div><div><span>Última em</span><b>" + ctNomeA(fim.slice(0, 7)) + "</b></div></div>" +
      '<div class="row"><span class="cd ' + (prox < tI() ? "l" : "") + '">' + fmtD(prox) + '</span><div class="m"><b>Parcela ' + (f.pagas + 1) + "</b><p>" + (prox < tI() ? "atrasada" : quando(prox + "T12:00:00")) + '</p></div><div class="e"><button class="sm p" data-ctpay="parc" data-id="' + f.id + '">Paguei</button></div></div>' +
      (j > 0 ? '<div class="ctsim"><label for="sim-' + f.id + '">E se eu adiantar as últimas</label><input id="sim-' + f.id + '" data-ctsim="' + f.id + '" type="number" min="1" max="' + r + '" value="1" inputmode="numeric"><span>parcelas?</span><p class="sub" id="simr-' + f.id + '">' + ctSimTxt(f, 1) + '</p><p class="sub">Estimativa com juros de ' + nf(j, 2) + "% ao mês. O valor certo é o do banco.</p></div>" : f.tipo === "financiamento" ? '<p class="sub" style="margin-top:8px">Preencha os juros para simular quanto economiza adiantando parcelas.</p>' : "") + "</section>";
  }).join("");
  if (!at.length) h += '<section class="card full"><p class="empty">Cadastre o financiamento e as compras parceladas para ver quanto falta e quando termina.</p></section>';
  h += '<button class="full" data-ctfin="">+ Financiamento ou compra parcelada</button>';
  if (qt.length) h += '<section class="card full"><h2>Quitados</h2>' + qt.map(function (f) { return '<div class="row tap" data-ctfin="' + f.id + '"><div class="m"><b>' + esc(f.descricao) + "</b><p>" + f.total_parcelas + ' parcelas</p></div><span class="chip g">quitado</span></div>'; }).join("") + "</section>";
  return h;
}
V.contas = function () {
  var a = ui.ctAba || "mes";
  return '<h1>Minhas contas <span class="cth-b">' + olhoBtn() + '<button class="sm p" data-ctg="">+ Gasto</button></span></h1>' +
    '<div class="fc-tabs full" role="tablist" aria-label="Partes de Minhas contas">' + CT_ABAS.map(function (x) { return '<button role="tab" data-ctaba="' + x[0] + '" aria-selected="' + (a === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
    { mes: ctViewMes, ano: ctViewAno, plan: ctViewPlan, compras: ctViewCompras, parc: ctViewParc }[a]();
};

/* formulários */
function ctTopo(t) { return "<h2>" + t + ' <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>'; }
function ctF(id, rot, attrs, val) { return '<div class="f"><label for="' + id + '">' + rot + '</label><input id="' + id + '" ' + attrs + ' value="' + esc(val == null ? "" : val) + '"></div>'; }
var CT_DIN = 'type="number" min="0" step="0.01" inputmode="decimal"';
function ctCats(sel) { var l = CT_CAT.slice(); D.gastos.concat(D.contas_fixas, D.financiamentos).forEach(function (g) { if (g.categoria && l.indexOf(g.categoria) < 0 && g.categoria !== "Guardado") l.push(g.categoria); }); return '<div class="f"><label for="ct-cat">Categoria</label><input id="ct-cat" name="categoria" list="ct-cl" value="' + esc(sel || "") + '" placeholder="Escolha ou escreva" autocomplete="off"><datalist id="ct-cl">' + l.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + '</datalist><div class="seg pills ctchips">' + l.slice(0, 10).map(function (c) { return '<button type="button" data-ctcat="' + esc(c) + '" aria-pressed="' + (c === sel) + '">' + esc(c) + "</button>"; }).join("") + "</div></div>"; }
function ctSel(nome, rot, ops, v) { return '<div class="f"><label for="ct-' + nome + '">' + rot + '</label><select id="ct-' + nome + '" name="' + nome + '">' + ops.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>"; }
var CT_US = [["pessoal", "Pessoal"], ["trabalho", "Trabalho"]], CT_TP = [["saida", "Saída"], ["entrada", "Entrada"]];
function ctDel(col, id) { return '<button type="button" class="ghost" data-ctdel="' + col + '" data-id="' + id + '">Apagar</button>'; }
function ctN(f, n) { return Number(f.elements[n].value) || 0; }
function ctT(f, n) { return f.elements[n].value.trim(); }
function openGasto(g, pre) {
  var x = g || pre || {}, preso = !!(g && (g.financ_id || (g.compra_id && g.categoria === "Guardado")));
  sheet(ctTopo(pre ? "Quanto veio este mês?" : g ? "Editar lançamento" : "Lançar gasto") + '<form id="f-ct">' + ctF("ct-v", "Valor (R$)", 'name="valor" required ' + CT_DIN, x.valor) + ctF("ct-d", "O que foi", 'name="descricao" required autocomplete="off" placeholder="Ex.: Mercado da semana"', x.descricao) + (preso || pre ? "" : ctCats(x.categoria)) +
    '<div class="f2">' + ctF("ct-dt", "Data", 'name="data" type="date" required', x.data || tI()) + (preso || pre ? "" : ctSel("uso", "Etiqueta", CT_US, x.uso || "pessoal")) + "</div>" + (g || pre ? "" : '<div class="f2">' + ctSel("tipo", "Tipo", CT_TP, "saida") + ctF("ct-x", "Em quantas vezes", 'name="vezes" type="number" min="1" max="48" inputmode="numeric"', 1) + "</div>") +
    '<button class="p" type="submit">' + (pre ? "Confirmar" : "Salvar") + "</button>" + (g ? ctDel("gastos", g.id) : "") + "</form>");
  if (!g) setTimeout(function () { var i = $("ct-v"); if (i) i.focus(); }, 40);
  $("f-ct").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, v = ctN(f, "valor"), d = { valor: v, descricao: ctT(f, "descricao"), data: ctT(f, "data") }; if (!v) { toast("Digite o valor"); return; }
    if (pre) { closeSheet(); ctPagar("conta", pre.conta_id, pre.competencia, v, d.data); return; }
    if (!preso) { d.categoria = ctT(f, "categoria") || "Outros"; d.uso = ctT(f, "uso"); }
    if (g) { if (preso && g.compra_id) { var c = find("compras", g.compra_id); if (c) upd("compras", c.id, { guardado: Math.max(0, Number(c.guardado) + v - Number(g.valor)) }); } closeSheet(); upd("gastos", g.id, d, "Salvo"); return; }
    d.tipo = ctT(f, "tipo"); var n = Math.round(ctN(f, "vezes")) || 1; closeSheet();
    if (n > 1 && d.tipo === "saida") { ctNovo("financiamentos", { tipo: "parcelado", descricao: d.descricao, valor_parcela: Math.round(v / n * 100) / 100, total_parcelas: n, pagas: 0, primeira: addMonths(d.data, 1), dia: Number(d.data.slice(8)), juros_mes: null, categoria: d.categoria, uso: d.uso }, "Parcelado em " + n + "x: 1ª parcela em " + fmtD(addMonths(d.data, 1))); return; }
    ctNovo("gastos", d, d.tipo === "entrada" ? "Entrada lançada" : "Gasto lançado");
  });
}
function openFixa(c) {
  var x = c || { inicio: ctHoje(), tipo: "saida", uso: "pessoal" };
  sheet(ctTopo(c ? "Editar conta fixa" : "Nova conta fixa") + '<form id="f-ct">' + ctF("ct-d", "Nome", 'name="descricao" required autocomplete="off" placeholder="Ex.: Aluguel, internet, academia"', x.descricao) + '<div class="f2">' + ctF("ct-v", "Valor por mês (R$)", 'name="valor" required ' + CT_DIN, x.valor) + ctF("ct-dia", "Vence dia", 'name="dia" type="number" min="1" max="31" required inputmode="numeric"', x.dia) + "</div>" + ctCats(x.categoria) + '<div class="f2">' + ctSel("uso", "Etiqueta", CT_US, x.uso) + ctSel("tipo", "Tipo", CT_TP, x.tipo) + '</div><div class="f2">' + ctF("ct-i", "Começa em", 'name="inicio" type="month" required', x.inicio) + ctF("ct-f", "Termina em (opcional)", 'name="fim" type="month"', x.fim) + '</div><label class="ctck"><input type="checkbox" name="varia"' + (x.varia ? " checked" : "") + "> O valor muda todo mês (luz, água, cartão)</label>" + (c ? "" : '<label class="ctck"><input type="checkbox" name="paga"> Já paguei a deste mês</label>') + '<button class="p" type="submit">Salvar</button>' + (c ? ctDel("contas_fixas", c.id) + '<p class="sub">Apagar não mexe no que você já pagou.</p>' : "") + "</form>");
  $("f-ct").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, ini = ctT(f, "inicio"), fim = ctT(f, "fim") || null;
    if (!/^\d{4}-\d{2}$/.test(ini) || (fim && !/^\d{4}-\d{2}$/.test(fim))) { toast("Use o mês no formato 2027-01"); return; }
    var d = { descricao: ctT(f, "descricao"), valor: ctN(f, "valor"), dia: ctN(f, "dia"), categoria: ctT(f, "categoria") || "Outros", uso: ctT(f, "uso"), tipo: ctT(f, "tipo"), inicio: ini, fim: fim, varia: f.elements.varia.checked }, ja = !c && f.elements.paga.checked;
    closeSheet(); if (c) { upd("contas_fixas", c.id, d, "Salvo"); return; }
    ctNovo("contas_fixas", d, "Conta fixa cadastrada").then(function (row) { if (ja) ctPagar("conta", row.id, ctHoje()); });
  });
}
function openFinanc(o) {
  var x = o || { tipo: "financiamento", uso: "pessoal", pagas: 0 }, prox = o ? ctVencParc(o, Math.min(o.pagas + 1, o.total_parcelas)) : "";
  sheet(ctTopo(o ? "Editar parcelas" : "Financiamento ou parcelado") + '<form id="f-ct">' + ctF("ct-d", "Nome", 'name="descricao" required autocomplete="off" placeholder="Ex.: Financiamento do carro"', x.descricao) + '<div class="f2">' + ctSel("tipo", "Tipo", [["financiamento", "Financiamento"], ["parcelado", "Compra parcelada"]], x.tipo) + ctF("ct-v", "Valor da parcela (R$)", 'name="valor_parcela" required ' + CT_DIN, x.valor_parcela) + '</div><div class="f2">' + ctF("ct-t", "Total de parcelas", 'name="total_parcelas" type="number" min="1" max="600" required inputmode="numeric"', x.total_parcelas) + ctF("ct-p", "Já pagas", 'name="pagas" type="number" min="0" max="600" required inputmode="numeric"', x.pagas) + '</div><div class="f2">' + ctF("ct-n", "Próximo vencimento", 'name="prox" type="date" required', prox) + ctF("ct-j", "Juros ao mês (%)", 'name="juros_mes" ' + CT_DIN + ' placeholder="opcional"', x.juros_mes) + "</div>" + ctF("ct-fi", "Valor financiado (R$, opcional)", 'name="financiado" ' + CT_DIN + ' placeholder="Se não souber os juros, eu calculo por aqui"', "") + ctCats(x.categoria) + ctSel("uso", "Etiqueta", CT_US, x.uso) + '<button class="p" type="submit">Salvar</button>' + (o ? ctDel("financiamentos", o.id) : "") + "</form>");
  $("f-ct").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, tot = Math.round(ctN(f, "total_parcelas")), pg = Math.round(ctN(f, "pagas")), pr = ctT(f, "prox"), v = ctN(f, "valor_parcela"), j = ctN(f, "juros_mes") || ctTaxa(ctN(f, "financiado"), v, tot) || null;
    if (pg > tot) { toast("As pagas não podem passar do total"); return; }
    var d = { tipo: ctT(f, "tipo"), descricao: ctT(f, "descricao"), valor_parcela: v, total_parcelas: tot, pagas: pg, primeira: ctSoma(pr.slice(0, 7), -Math.min(pg, tot - 1)) + "-01", dia: Number(pr.slice(8)), juros_mes: j, categoria: ctT(f, "categoria") || "Outros", uso: ctT(f, "uso") };
    closeSheet(); if (o) upd("financiamentos", o.id, d, "Salvo"); else ctNovo("financiamentos", d, "Parcelas cadastradas");
  });
}
function openCompra(c) {
  var x = c || { prioridade: "media", uso: "pessoal" };
  sheet(ctTopo(c ? "Editar item" : "Quero comprar") + '<form id="f-ct">' + ctF("ct-d", "O que é", 'name="nome" required autocomplete="off" placeholder="Ex.: Microfone de lapela"', x.nome) + '<div class="f2">' + ctF("ct-v", "Preço (R$)", 'name="preco" required ' + CT_DIN, x.preco) + ctF("ct-g", "Guardar por mês (R$)", 'name="guardar_mes" ' + CT_DIN + ' placeholder="opcional"', x.guardar_mes || "") + '</div><div class="f2">' + ctSel("prioridade", "Prioridade", [["alta", "Alta"], ["media", "Média"], ["baixa", "Baixa"]], x.prioridade) + ctSel("uso", "Etiqueta", CT_US, x.uso) + "</div>" + ctF("ct-l", "Link (opcional)", 'name="link" type="url" placeholder="https://"', x.link) + '<button class="p" type="submit">Salvar</button>' + (c && /^https?:\/\//.test(c.link || "") ? '<a class="btn" href="' + esc(c.link) + '" target="_blank" rel="noopener">Abrir link</a>' : "") + (c ? ctDel("compras", c.id) : "") + "</form>");
  $("f-ct").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, d = { nome: ctT(f, "nome"), preco: ctN(f, "preco"), guardar_mes: ctN(f, "guardar_mes"), prioridade: ctT(f, "prioridade"), uso: ctT(f, "uso"), link: ctT(f, "link") || null };
    closeSheet(); if (c) upd("compras", c.id, d, "Salvo"); else ctNovo("compras", Object.assign({ guardado: 0, status: "querendo" }, d), "Anotado na lista");
  });
}
function openValorCompra(c, comprar) {
  var rest = Math.max(0, Number(c.preco) - Number(c.guardado));
  sheet(ctTopo(comprar ? "Comprei: " + esc(c.nome) : "Guardar para " + esc(c.nome)) + '<form id="f-ct">' + ctF("ct-v", comprar ? "Quanto custou (R$)" : "Quanto guardou (R$)", 'name="valor" required ' + CT_DIN, comprar ? c.preco : Math.min(rest, Number(c.guardar_mes)) || "") + '<p class="sub">' + (comprar ? Number(c.guardado) ? "Os " + vl(c.guardado) + " guardados já saíram do seu saldo. Lanço só a diferença." : "O valor entra nos gastos de hoje. Se parcelou, lance em + Gasto, com o número de vezes, e apague este item." : "O valor sai do livre do mês e fica reservado para esta compra.") + '</p><button class="p" type="submit">' + (comprar ? "Registrar compra" : "Guardar") + "</button></form>");
  $("f-ct").addEventListener("submit", function (e) {
    e.preventDefault(); var v = ctN(e.target, "valor"); closeSheet(); if (!v) return;
    if (!comprar) { upd("compras", c.id, { guardado: Number(c.guardado) + v }); ctNovo("gastos", { tipo: "saida", descricao: "Guardado: " + c.nome, valor: v, data: tI(), categoria: "Guardado", uso: c.uso, compra_id: c.id }, "Guardado ✓"); return; }
    upd("compras", c.id, { status: "comprado", comprado_em: tI(), preco: v }, "Compra registrada ✓"); var dif = v - Number(c.guardado);
    if (dif > 0) ctNovo("gastos", { tipo: "saida", descricao: c.nome, valor: dif, data: tI(), categoria: "Compras", uso: c.uso, compra_id: c.id });
  });
}
function openLimites() {
  var lim = ctConf().limites || {}, l = CT_CAT.slice(); Object.keys(lim).concat(D.gastos.map(function (g) { return g.categoria; })).forEach(function (c) { if (c !== "Guardado" && l.indexOf(c) < 0) l.push(c); });
  sheet(ctTopo("Limite por mês") + '<p class="sub">Inclua as contas fixas da categoria. Deixe vazio o que não quer controlar.</p><form id="f-ct">' + l.map(function (c, i) { return '<div class="ctlim"><label for="lim-' + i + '">' + esc(c) + '</label><input id="lim-' + i + '" data-c="' + esc(c) + '" ' + CT_DIN + ' placeholder="R$" value="' + (lim[c] || "") + '"></div>'; }).join("") + '<button class="p" type="submit">Salvar limites</button></form>');
  $("f-ct").addEventListener("submit", function (e) {
    e.preventDefault(); var o = {}; [].forEach.call(e.target.querySelectorAll("[data-c]"), function (i) { if (Number(i.value)) o[i.dataset.c] = Number(i.value); });
    if (!D.config) { toast("Abra o app com internet uma vez antes"); return; }
    D.config.contas = Object.assign({}, ctConf(), { limites: o }); closeSheet(); saveCache(); render();
    ctGrava({ t: "update", col: "config", key: "owner", data: { contas: D.config.contas } }).then(function (r) { if (r.ok) toast("Limites salvos"); });
  });
}
function ctClique(ds, el) {
  if ("ctg" in ds) { openGasto(ds.ctg ? find("gastos", ds.ctg) : null); return true; }
  if ("ctfixa" in ds) { openFixa(ds.ctfixa ? find("contas_fixas", ds.ctfixa) : null); return true; }
  if ("ctfin" in ds) { openFinanc(ds.ctfin ? find("financiamentos", ds.ctfin) : null); return true; }
  if ("ctcomp" in ds) { openCompra(ds.ctcomp ? find("compras", ds.ctcomp) : null); return true; }
  if (ds.ctaba) { ui.ctAba = ds.ctaba; render(); animaEntrada(); return true; }
  if (ds.ctm) { ui.ctMes = ctSoma(ui.ctMes || ctHoje(), Number(ds.ctm)); ui.ctTodos = false; render(); return true; }
  if (ds.ctuso) { ui.ctUso = ds.ctuso; render(); return true; }
  if (ds.ctano) { ui.ctAno = Number(ds.ctano); render(); return true; }
  if (ds.ctsel) { ui.ctSel = ds.ctsel; render(); return true; }
  if (ds.ctver) { ui.ctMes = ds.ctver; ui.ctAba = "mes"; render(); window.scrollTo(0, 0); return true; }
  if (ds.ctver2) { var cv = find("compras", ds.ctver2); ui.ctQ = { preco: Number(cv.preco), vezes: 1, ja: Number(cv.guardado) }; render(); window.scrollTo(0, 0); return true; }
  if (ds.ctguarda) { openValorCompra(find("compras", ds.ctguarda), false); return true; }
  if (ds.ctbuy) { openValorCompra(find("compras", ds.ctbuy), true); return true; }
  if (ds.ctcat) { $("ct-cat").value = ds.ctcat; [].forEach.call(el.parentNode.children, function (b) { b.setAttribute("aria-pressed", b === el); }); return true; }
  if (ds.ctpay) { var cf = ds.ctpay === "conta" && find("contas_fixas", ds.id); if (cf && cf.varia) openGasto(null, { valor: cf.valor, descricao: cf.descricao, conta_id: cf.id, competencia: ds.comp }); else ctPagar(ds.ctpay, ds.id, ds.comp); return true; }
  if (ds.ctdel) { if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para apagar"; return true; } if (ds.ctdel === "gastos") ctApagaGasto(find("gastos", ds.id)); else ctApaga(ds.ctdel, ds.id); return true; }
  if (ds.act === "ct-lim") { openLimites(); return true; }
  if (ds.act === "ct-todos") { ui.ctTodos = true; render(); return true; }
  if (ds.act === "ct-olho") { var p = document.body.classList.toggle("priv"); try { localStorage.setItem("gbo-priv", p ? "1" : ""); } catch (e) {} render(); return true; }
  return false;
}
try { if (localStorage.getItem("gbo-priv")) document.body.classList.add("priv"); } catch (e) {}
document.addEventListener("input", function (e) {
  var d = e.target.dataset || {};
  if (d.ctq) { ui.ctQ[d.ctq] = Number(e.target.value) || (d.ctq === "vezes" ? 1 : 0); $("ctq-r").innerHTML = ctResp(ui.ctQ); }
  if (d.ctsim) $("simr-" + d.ctsim).innerHTML = ctSimTxt(find("financiamentos", d.ctsim), Math.round(Number(e.target.value)));
});

/* ---------- casca ---------- */
var NAV = [["hoje", "Hoje", '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>'], ["prosp", "Prospecção", '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>'], ["clientes", "Clientes", '<path d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8"/>'], ["fin", "Financeiro", '<path d="M3 7h18v12H3zM3 11h18M7 15h3"/>'], ["edicao", "Edição", '<path d="M4 5h16v14H4zM10 9l5 3-5 3z"/>', 1], ["roteiros", "Roteiros", '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5"/>', 1], ["res", "Resultados", '<path d="M4 19V5M4 19h16M8 15l4-5 3 3 5-6"/>', 1], ["semana", "Semana", '<path d="M4 6h16v14H4zM4 10h16M9 3v4M15 3v4"/>', 1], ["msgs", "Mensagens", '<path d="M4 5h16v11H8l-4 4zM8 9h8M8 12h5"/>', 1], ["contas", "Minhas contas", '<path d="M4 7h15v12H4zM4 7l11-3v3M15 13h4"/>', 1]];
/* menu por setor (31/12/2026): no PC, grupos na lateral; no celular, 4 abas + "Mais" com os mesmos grupos */
var NAV_G = [["", ["hoje"]], ["Atendimento", ["clientes", "roteiros", "edicao", "res"]], ["Vendas", ["prosp", "msgs"]], ["Empresa", ["fin", "contas", "semana"]]], NAV_BAIXO = ["hoje", "clientes", "edicao", "fin"];
function navDe(k) { return NAV.filter(function (n) { return n[0] === k; })[0]; }
function navN(k) { return k === "prosp" ? hoje().length + leadsNovos().length : k === "edicao" ? videosAbertos().length : 0; }
function navSvg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' + d + "</svg>"; }
function navUser() {
  var n = nomeUser() || "Minha conta", I = function (a, r, d) { return '<button class="ghost ico" data-act="' + a + '" aria-label="' + r + '" title="' + r + '">' + navSvg(d) + "</button>"; };
  return '<div class="nu"><span class="ed-av" style="background:#2f6fe0;color:#fff">' + esc(iniciais(n)) + "</span><b>" + esc(n) + "</b>" + I("tema", "Mudar o fundo para " + temaProximo()[1].toLowerCase(), '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>') + (lockCfg() ? I("lock-now", "Bloquear agora", '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') : "") + I("refresh", "Atualizar", '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>') + I("settings", "Ajustes", '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>') + "</div>";
}
function navHTML(v) {
  var fora = NAV.filter(function (n) { return NAV_BAIXO.indexOf(n[0]) < 0; }), nf0 = fora.reduce(function (a, n) { return a + navN(n[0]); }, 0);
  return '<nav aria-label="Seções">' + NAV_G.map(function (g) { return (g[0] ? '<small class="ng">' + g[0] + "</small>" : "") + g[1].map(function (k) { var n = navDe(k), q = navN(k); return '<a href="#' + k + '"' + (NAV_BAIXO.indexOf(k) < 0 ? ' class="x"' : "") + (k === v ? ' aria-current="page"' : "") + ">" + navSvg(n[2]) + n[1] + (q ? '<span class="badge">' + q + "</span>" : "") + "</a>"; }).join(""); }).join("") + navUser() + '<button type="button" class="mais" data-act="mais"' + (NAV_BAIXO.indexOf(v) < 0 ? ' aria-current="page"' : "") + ">" + navSvg('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>') + "Mais" + (nf0 ? '<span class="badge">' + nf0 + "</span>" : "") + "</button></nav>";
}
function openMais() {
  sheet('<h2>Mais <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>' + NAV_G.map(function (g) { var l = g[1].filter(function (k) { return NAV_BAIXO.indexOf(k) < 0; }); return l.length ? '<p class="ng">' + g[0] + "</p>" + l.map(function (k) { var n = navDe(k), q = navN(k); return '<a class="mx" href="#' + k + '">' + navSvg(n[2]) + n[1] + (q ? '<span class="badge">' + q + "</span>" : "") + "</a>"; }).join("") : ""; }).join(""));
}
/* cor do fundo: escuro (padrão), claro ou azul da marca; o botão de meia-lua passa de um para o outro */
var TEMAS = [["escuro", "Preto", "#0b0b0a", "#24241f"], ["claro", "Branco", "#f4f3ee", "#ffffff"], ["azul", "Azul", "#1746a8", "#3f70d4"]];
function temaAtual() { return document.documentElement.dataset.tema || "escuro"; }
function temaProximo() { var i = TEMAS.map(function (x) { return x[0]; }).indexOf(temaAtual()); return TEMAS[(i + 1) % TEMAS.length]; }
function temaPoe(n) { var x = TEMAS.filter(function (q) { return q[0] === n; })[0] || TEMAS[0]; if (x[0] === "escuro") delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = x[0]; try { localStorage.setItem("gbo-tema", x[0]); } catch (e) {} var mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = x[2]; render(); document.querySelectorAll("[data-tm]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.tm === x[0]); }); }
function cardTema() { return '<section class="card"><h2>Cor do fundo</h2><div class="tm-o">' + TEMAS.map(function (x) { return '<button type="button" data-act="tema-poe" data-tm="' + x[0] + '" aria-pressed="' + (temaAtual() === x[0]) + '"><i style="--f:' + x[2] + ";--k:" + x[3] + '"></i>' + x[1] + "</button>"; }).join("") + "</div></section>"; }
function route() { var v = (location.hash || "#hoje").slice(1); return V[v] ? v : "hoje"; }
function render() {
  if (!user) return renderLogin();
  document.body.classList.remove("out");
  var v = route(), hj = hoje().length;
  var keep = document.activeElement && document.activeElement.id === "busca";
  $("app").innerHTML = '<header><img src="icons/gb3-192.png" alt=""><div><div class="t">gbo<span>criativo</span></div><div class="d">' + esc(user.email || "") + '</div></div><div class="acts"><button class="ghost ico" data-act="tema" aria-label="' + "Mudar o fundo para " + temaProximo()[1].toLowerCase() + '">' + '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>' + '</button><button class="ghost ico" data-act="busca" aria-label="Buscar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><span class="bs">Buscar</span><kbd>Ctrl K</kbd></button><button class="ghost ico" data-act="refresh" aria-label="Atualizar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg></button><button class="ghost ico" data-act="settings" aria-label="Ajustes"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg></button></div></header>' + (function () { var n = filaGet().length; if (!online) return '<p class="offline">Sem internet. Pode continuar usando: ' + (n ? plural(n, "alteração guardada", "alterações guardadas") + " no aparelho, enviadas" : "o que você marcar fica guardado no aparelho e é enviado") + " quando a conexão voltar.</p>"; return n ? '<p class="offline" style="border-color:var(--blue);color:var(--paper)">Enviando ' + plural(n, "alteração feita sem internet", "alterações feitas sem internet") + "…</p>" : ""; })() + '<main id="view">' + (loaded ? V[v]() : '<p class="empty">Carregando seus dados…</p>') + '</main>' + navHTML(v);
  if (keep) { var b = $("busca"); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  if (loaded && v === "prosp") miniPrevias();
  if (loaded && v === "hoje") desenhaReceita();
  if (loaded && $("splash")) guardaAbertura(); else if (loaded && render.dia !== v + D.pagamentos.length + D.sessoes.length) { render.dia = v + D.pagamentos.length + D.sessoes.length; setTimeout(guardaAbertura, 400); }
  escondeV($("app")); if (loaded && v !== render.ultima) { render.ultima = v; animaEntrada(); }
}
var pcAntes = ehPC(); window.addEventListener("resize", function () { clearTimeout(ehPC.t); ehPC.t = setTimeout(function () { if (ehPC() !== pcAntes) { pcAntes = ehPC(); if (!$("sheet")) render(); } else desenhaReceita(); }, 150); });
function renderLogin() {
  document.body.classList.add("out");
  $("app").innerHTML = '<div class="lg-w"><div class="lg-m"><svg class="lg-c" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="90"/><path d="M200 0V400M0 0H400V400H0ZM0 90H80V310H0M400 90H320V310H400"/></svg><img src="icons/gb3-192.png" alt=""><p>Seus clientes, seus vídeos e o seu dia em um lugar só.</p></div><div class="login"><img src="icons/gb3-192.png" alt=""><h1 class="nm">gbo<span style="color:var(--blue)">criativo</span></h1><p class="sub">Entre para ver seus clientes, a prospecção e as notificações.</p><button class="gbtn" data-act="google"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.8-.4-4.1H24v7.7h12c-.2 2-1.6 5-4.6 7l7.1 5.5C42.7 36.7 45 31.1 45 24.5z"/><path fill="#34A853" d="M24 46c6 0 11-2 14.6-5.4l-7.1-5.5c-1.9 1.3-4.4 2.2-7.5 2.2-5.8 0-10.6-3.8-12.4-9.1l-7.3 5.7C7.9 41.1 15.4 46 24 46z"/><path fill="#FBBC05" d="M11.6 28.2c-.5-1.4-.7-2.8-.7-4.2s.3-2.9.7-4.2l-7.3-5.7C2.8 17.1 2 20.4 2 24s.8 6.9 2.3 9.9z"/><path fill="#EA4335" d="M24 10.7c4.1 0 6.9 1.8 8.5 3.3l6.2-6.1C34.9 4.4 30 2 24 2 15.4 2 7.9 6.9 4.3 14.1l7.3 5.7c1.8-5.3 6.6-9.1 12.4-9.1z"/></svg>Entrar com Google</button><form id="f-mail"><div class="f"><label for="mail">Ou receba um link de acesso no e-mail</label><input id="mail" type="email" required autocomplete="email" placeholder="seu@email.com"></div><button type="submit">Enviar link</button></form><p class="sub" id="login-msg"></p></div></div>';
}

/* ---------- formulário de contato ---------- */
function openProspect(p, etapa) {
  closeSheet();
  var isNew = !p || !p.id; p = p || { etapa: etapa || "indicado", origem: etapa === "abordado" ? "DM" : "Indicação" };
  var m = msgs(p);
  var sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet";
  var px = isNew ? null : passo(p), bt = !px ? [] : px.bt.filter(function (b) { return b[0] !== "edit"; });
  if (p.etapa === "conversando") bt = [["falei", "Falei com a pessoa"], ["proposta", "Mandei proposta"], ["nfechou", "Não fechou"]];
  if (p.etapa === "proposta") bt = [["falei", "Cobrei resposta"], ["nfechou", "Não fechou"]];
  if (p.etapa === "fechou" && !(p.cliente_id && find("clientes", p.cliente_id))) bt = [["cobret", "Copiar cobrança"], ["naofechou", "Ainda não fechou"]];
  var vc = p.cliente_id && find("clientes", p.cliente_id), insta = p.handle ? "https://instagram.com/" + encodeURIComponent(String(p.handle).replace(/^@/, "")) : "";
  if (!isNew) { sh.classList.add("ficha"); sh.dataset.pr = p.id; }
  sh.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="sh-t">' + (isNew ? '<h2 id="sh-t">Novo contato <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>' : '<div class="fc-t">' + pqAv(p) + '<div><h2 id="sh-t">' + esc(p.nome) + "</h2><p>" + esc([p.handle, p.modalidade, p.potencial ? "potencial " + POT[p.potencial].toLowerCase() : ""].filter(Boolean).join(" · ") || p.origem || "") + '</p></div><button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></div>' +
    '<div class="fc-a">' + (insta ? '<a class="btn" href="' + insta + '" target="_blank" rel="noopener">Instagram</a>' : "") + '<button data-prev="' + p.id + '">' + (temPrevia(p) ? "Ver prévia" : "Gerar prévia") + "</button>" + (vc ? '<button data-cli="' + p.cliente_id + '">Ver cliente</button>' : ["conversando", "proposta", "fechou"].indexOf(p.etapa) >= 0 ? '<button class="p" data-virou="' + p.id + '">Virou cliente</button>' : "") + "</div>" +
    '<ol class="ed-p">' + (p.etapa === "nao" ? '<li class="at">Não fechou</li>' : [["indicado", "Indicado"], ["aquecendo", "Aquecer"], ["abordado", "DM"], ["conversando", "Conversa"], ["proposta", "Proposta"], ["fechou", "Fechou"]].map(function (x, n) { var a = ORD_ET.indexOf(p.etapa); return "<li" + (n < a ? ' class="ok"' : n === a ? ' class="at" aria-current="step"' : "") + ">" + x[1] + "</li>"; }).join("")) + "</ol>" +
    (bt.length ? '<section class="card"><h2>O que aconteceu?</h2>' + (px && px.txt ? '<p class="sub" style="margin:0 0 10px">' + esc(px.txt) + "</p>" : p.retomar_em && p.retomar_em > tI() ? '<p class="sub" style="margin:0 0 10px">Volta para você em ' + fmtD(p.retomar_em) + ".</p>" : "") + '<div class="pq-b">' + bt.map(function (b) { return '<button data-pp="' + b[0] + '" data-id="' + p.id + '">' + esc(b[1]) + "</button>"; }).join("") + "</div></section>" : "") +
    '<section class="card"><h2>Copiar mensagem</h2><div class="pq-b"><button data-copy="copy1">1ª DM</button><button data-copy="copypf">Portfólio</button><button data-copy="copylb">Lembrete</button><button data-copy="copy2">2ª mensagem</button></div></section>' + (p.notas ? '<section class="card"><h2>Anotações</h2><p class="msg">' + esc(p.notas) + "</p></section>" : "") + '<details class="card pq-d"' + (ui.pqDados ? " open" : "") + "><summary>Dados do contato</summary>") +
    '<form id="f-p"><div class="fotobox"><div class="pv" id="p-fpv">' + (p.foto ? '<img src="' + p.foto + '" alt="">' : '<span>' + esc(iniciais(p.nome)) + "</span>") + '</div><div><label class="btn sm" for="p-foto">' + (p.foto ? "Trocar foto" : "Escolher foto") + '</label><input id="p-foto" type="file" accept="image/*" hidden><button type="button" class="sm ghost" id="p-frem"' + (p.foto ? "" : " hidden") + '>Remover foto</button><p class="sub" style="margin-top:4px">No Instagram, toque na foto do perfil para ampliar, tire um print e escolha aqui: o app recorta no meio. Fica guardada só no seu app.</p></div></div><div class="f"><label for="p-nome">Nome</label><input id="p-nome" name="nome" required value="' + esc(p.nome || "") + '"></div><div class="f2"><div class="f"><label for="p-handle">Instagram</label><input id="p-handle" name="handle" placeholder="@perfil" value="' + esc(p.handle || "") + '"></div><div class="f"><label for="p-etapa">Etapa</label><select id="p-etapa" name="etapa">' + ETAPAS.map(function (e) { return '<option value="' + e[0] + '"' + (p.etapa === e[0] ? " selected" : "") + ">" + e[1] + "</option>"; }).join("") + '</select></div></div><div class="f2"><div class="f"><label for="p-pot">Potencial de fechar</label><select id="p-pot" name="potencial"><option value="">—</option>' + [["alto", "Alto"], ["medio", "Médio"], ["baixo", "Baixo"]].map(function (o) { return '<option value="' + o[0] + '"' + (p.potencial === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></div><div class="f"><label for="p-mod">Modalidade</label><input id="p-mod" name="modalidade" list="l-mod" placeholder="futebol, tênis…" value="' + esc(p.modalidade || "") + '"><datalist id="l-mod">' + ["futebol", "tênis", "basquete", "futebol americano", "surf", "luta", "corrida", "atleta", "ex-atleta"].map(function (m) { return '<option value="' + m + '">'; }).join("") + '</datalist></div></div><div class="f"><label for="p-ind">Indicado por (cliente)</label><select id="p-ind" name="indicado_por"><option value="">Ninguém</option>' + D.clientes.map(function (c) { return '<option value="' + c.id + '"' + (p.indicado_por === c.id ? " selected" : "") + ">" + esc(c.nome) + "</option>"; }).join("") + '</select></div><div class="f"><label for="p-com">Ideia de comentário (aquecimento)</label><input id="p-com" name="comentario" value="' + esc(p.comentario || "") + '"></div><div class="f"><label for="p-gan">Gancho da DM</label><input id="p-gan" name="gancho" value="' + esc(p.gancho || "") + '"></div><div class="f2"><div class="f"><label for="p-dm">DM enviada em</label><input id="p-dm" name="dm_em" type="date" value="' + esc(p.dm_em || (isNew && etapa === "abordado" ? tI() : "")) + '"></div><div class="f"><label for="p-rt">Retomar em</label><input id="p-rt" name="retomar_em" type="date" value="' + esc(p.retomar_em || "") + '"></div></div><div class="f"><label for="p-notas">Anotações</label><textarea id="p-notas" name="notas">' + esc(p.notas || "") + '</textarea></div><button class="p" type="submit">' + (isNew ? "Adicionar" : "Salvar") + "</button>" + (isNew ? "" : '<button type="button" class="danger" data-del="' + p.id + '">Excluir contato</button>') + "</form>" + (isNew ? "" : "</details>") + "</div>";
  document.body.appendChild(sh);
  sh.addEventListener("click", function (e) { if (e.target === sh) sh.remove(); var c = e.target.closest("[data-copy]"); if (c) copy(m[c.dataset.copy], "Mensagem copiada"); });
  var fotoNova;
  $("p-foto").addEventListener("change", function (e) {
    var fl = e.target.files && e.target.files[0]; if (!fl) return;
    reduzFoto(fl).then(function (url) { fotoNova = url; $("p-fpv").innerHTML = '<img src="' + url + '" alt="">'; $("p-frem").hidden = false; }).catch(function () { toast("Não consegui ler essa imagem"); });
  });
  $("p-frem").addEventListener("click", function () { fotoNova = null; $("p-fpv").innerHTML = "<span>" + esc(iniciais(p.nome)) + "</span>"; $("p-frem").hidden = true; });
  $("f-p").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = {};
    if (fotoNova !== undefined) data.foto = fotoNova;
    ["nome", "handle", "etapa", "potencial", "modalidade", "indicado_por", "comentario", "gancho", "dm_em", "retomar_em", "notas"].forEach(function (k) { var v = f.elements[k].value.trim(); data[k] = v === "" ? null : v; });
    var t = tI(), old = isNew ? "" : p.etapa;
    if (data.indicado_por && (isNew || !p.indicado_por)) data.origem = "Indicação de cliente";
    if (POS_DM.indexOf(data.etapa) >= 0 && !data.dm_em && (isNew || ["indicado", "aquecendo"].indexOf(old) >= 0)) data.dm_em = t;
    if (RESP.indexOf(data.etapa) >= 0 && !p.respondeu_em && (isNew || ["indicado", "aquecendo", "abordado"].indexOf(old) >= 0)) data.respondeu_em = t;
    if (["proposta", "fechou"].indexOf(data.etapa) >= 0 && !p.proposta_em && ["proposta", "fechou"].indexOf(old) < 0) data.proposta_em = t;
    if (data.etapa === "aquecendo" && old !== "aquecendo") { data.aq_passo = 1; data.aq_ult = t; data.aquece_ini = t; }
    if (isNew) { data.origem = p.origem; data.ultimo_contato = data.dm_em || null; if (p.lead_id) data.lead_id = p.lead_id; }
    if (isNew) {
      var hN = String(data.handle || "").toLowerCase().replace(/^@/, "").trim(), nN = normT(data.nome);
      var dup = D.prospects.filter(function (x) { return (hN && String(x.handle || "").toLowerCase().replace(/^@/, "").trim() === hN) || (nN && normT(x.nome) === nN); })[0];
      if (dup && !f.dataset.forcar) { f.dataset.forcar = "1"; var aviso = $("dup-aviso"); if (!aviso) { aviso = document.createElement("div"); aviso.id = "dup-aviso"; aviso.className = "dup"; f.insertBefore(aviso, f.querySelector("button[type=submit]")); } aviso.innerHTML = "Já existe <b>" + esc(dup.nome) + "</b>" + (dup.handle ? " (" + esc(dup.handle) + ")" : "") + " na etapa <b>" + esc(dup.etapa) + '</b>. <button type="button" class="sm p" data-dupopen="' + dup.id + '">Abrir o existente</button> ou toque em Salvar de novo para criar outro.'; return; }
      data.id = novoId(); data.owner = user.id;
    }
    grava(isNew ? { t: "insert", col: "prospects", data: data } : { t: "update", col: "prospects", id: p.id, data: data }).then(function (r) {
      if (!r.ok) { toast("Não salvou: " + r.error.message); return; }
      if (isNew) D.prospects.unshift(Object.assign({ criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() }, data)); else Object.assign(find("prospects", p.id), data);
      if (isNew && p.lead_id) marcaLeadVisto(p.lead_id);
      saveCache(); sh.remove(); render(); toast((isNew ? "Contato adicionado" : "Salvo") + (r.fila ? " (salvo no aparelho)" : ""));
      if (data.etapa === "fechou" && (isNew || old !== "fechou")) { var mI = tI().slice(0, 7), fm = D.prospects.filter(function (x) { return x.etapa === "fechou" && String(x.proposta_em || x.atualizado_em || "").slice(0, 7) === mI; }).length; gol("Fechou · " + first(data.nome), String(Math.max(1, fm)), "Fechados no mês"); }
    });
  });
}
function cardBio() {
  var c = lockCfg(), pc = ehPC(), op = function (l, v) { return l.map(function (o) { return '<option value="' + o[0] + '"' + (v === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join(""); };
  return '<section class="card" id="bio-card"><h2>Bloqueio do app <small>' + (c ? (c.pin ? "com PIN" : "ligado") : "desligado") + '</small></h2><p class="sub" style="margin-bottom:10px">' + (pc ? "Ninguém abre o app neste computador sem a sua senha. Vale só neste navegador." : "Pede a digital ou o rosto deste aparelho para abrir o app.") + "</p>" + (c ? '<div class="f2" style="margin-bottom:10px"><div class="f"><label for="lk-min">Ao sair e voltar</label><select id="lk-min">' + op([[0, "Pedir sempre"], [1, "Depois de 1 minuto"], [5, "Depois de 5 minutos"], [15, "Depois de 15 minutos"]], lockMin()) + '</select></div><div class="f"><label for="lk-idle">Com o app parado</label><select id="lk-idle">' + op([[0, "Não bloquear"], [2, "Depois de 2 minutos"], [5, "Depois de 5 minutos"], [15, "Depois de 15 minutos"], [30, "Depois de 30 minutos"]], Number(c.idle) || 0) + '</select></div></div><div class="pq-b"><button data-act="lock-now">Bloquear agora</button><button data-act="bio-off">Desligar</button></div>' : '<div style="display:grid;gap:8px"><button class="p" data-act="bio-on">' + (pc ? "Usar o PIN, o rosto ou a digital do Windows" : "Ativar digital neste aparelho") + '</button><button data-act="pin-on">Criar um PIN só do app</button></div>') + "</section>";
}
function openSettings() {
  if (!navigator.onLine) toast("Sem internet: mudanças nos ajustes precisam de conexão");
  var c = D.config || {};
  var sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet";
  var perm = "Notification" in window ? Notification.permission : "indisponível";
  sh.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="st-t"><h2 id="st-t">Ajustes <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2>' +
    '<section class="card"><h2>Notificações neste aparelho <small>' + (perm === "granted" ? "ativas" : perm === "denied" ? "bloqueadas" : "desligadas") + '</small></h2><p class="sub" style="margin-bottom:10px">O resumo chega todo dia às 7h45. Ative em cada aparelho que quiser receber.</p><div style="display:grid;gap:8px"><button class="p" data-act="push-on">' + (perm === "granted" ? "Reativar neste aparelho" : "Ativar notificações") + '</button><button data-act="push-preview">Ver o resumo de hoje agora</button></div>' + (perm === "denied" ? '<p class="sub" style="margin-top:8px">O navegador bloqueou. Libere em Configurações do site › Notificações.</p>' : "") + "</section>" +
    cardTema() + cardBio() +
    '<form id="f-cfg"><div class="f2"><div class="f"><label for="c-dms">Meta de DMs por semana</label><input id="c-dms" name="meta_dms" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_dms", 25)) + '"></div><div class="f"><label for="c-conv">Conversas por mês</label><input id="c-conv" name="meta_conversas" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_conversas", 8)) + '"></div></div><div class="f"><label for="c-mes">Meta de receita por mês (R$)</label><input id="c-mes" name="meta_mensal" type="number" min="0" inputmode="numeric" value="' + esc(cfg("meta_mensal", 4000)) + '"></div>' +
    [["push_resumo", "Resumo da manhã (7h45)"], ["push_sessao", "Aviso 1 hora antes de cada mentoria"], ["push_parcela", "Parcelas: véspera, dia e atraso"], ["push_datas", "Renovação, depoimento e fim de contrato"], ["push_edicao", "Vídeos na fila e prazos de edição"], ["push_semana", "Resumo da semana na sexta às 17h"], ["push_mes", "Fechamento do mês no dia 1"], ["push_leads", "Diagnóstico e WhatsApp vindos do site"], ["push_contas", "Minhas contas: véspera, dia e atraso"]].map(function (x) { return '<label style="display:flex;gap:10px;align-items:center;color:var(--paper);font-size:.9rem"><input type="checkbox" name="' + x[0] + '" style="width:22px;min-height:22px"' + (c[x[0]] !== false ? " checked" : "") + "> " + x[1] + "</label>"; }).join("") +
    '<button class="p" type="submit">Salvar ajustes</button></form><a class="btn" href="' + SITE + '" target="_blank" rel="noopener">Abrir o site da mentoria</a><button data-act="backup">Baixar cópia de segurança dos dados</button><button data-act="logout">Sair da conta</button><p class="sub">App gbocriativo, versão ' + VERSAO + '</p></div>';
  document.body.appendChild(sh);
  sh.addEventListener("click", function (e) { if (e.target === sh) sh.remove(); });
  $("f-cfg").addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, data = { meta_dms: Number(f.elements.meta_dms.value) || 0, meta_conversas: Number(f.elements.meta_conversas.value) || 0, meta_mensal: Number(f.elements.meta_mensal.value) || 0, push_resumo: f.elements.push_resumo.checked, push_parcela: f.elements.push_parcela.checked, push_datas: f.elements.push_datas.checked, push_sessao: f.elements.push_sessao.checked, push_edicao: f.elements.push_edicao.checked, push_semana: f.elements.push_semana.checked, push_mes: f.elements.push_mes.checked, push_leads: f.elements.push_leads.checked, push_contas: f.elements.push_contas.checked };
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
function lockMin() { var c = lockCfg(); return c && c.min != null ? Number(c.min) : 0; }
var freshLogin = /[?&]code=/.test(location.search);
function lockKey() { return "gbo-lock-" + (user ? user.id : ""); }
function lockCfg() { try { return JSON.parse(localStorage.getItem(lockKey())) || null; } catch (e) { return null; } }
function b64u(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function unb64u(s) { return b64(s); }
function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
function bioDisponivel() { return window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ? PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; }) : Promise.resolve(false); }
function marcaAtivo() { try { localStorage.setItem("gbo-last", String(Date.now())); } catch (e) {} }
function precisaTravar() { var c = lockCfg(); if (!c || !(c.id || c.pin)) return false; if (ehPC() && window.__nova && !precisaTravar.viu) { precisaTravar.viu = 1; return true; } var last = Number(localStorage.getItem("gbo-last") || 0); var m = lockMin(); return !last || (m === 0 ? Date.now() - last > 3000 : Date.now() - last > m * 60000); }
/* bloqueio no computador (31/12/2026): Windows Hello ou PIN só do app, trava por tempo parado e "Bloquear agora" */
function novaTrava(o) { o.min = ehPC() ? 5 : 0; o.idle = ehPC() ? 5 : 0; return o; }
function ligouTrava() { marcaAtivo(); localStorage.removeItem("gbo-pin-err"); closeSheet(); render(); toast("Bloqueio ligado neste aparelho"); }
function hashPin(pin, sal) { return crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]).then(function (k) { return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64u(sal), iterations: 250000 }, k, 256); }).then(b64u); }
function openPin() {
  sheet('<h2>PIN do app <button class="ghost ico" data-act="close" aria-label="Fechar">✕</button></h2><p class="sub">Só números, de 4 a 8. Vale só neste aparelho. ' + (ehPC() ? "Guarde bem: entrar com o Google não pula o PIN. Se esquecer, limpe os dados deste site no navegador." : "Se esquecer, entre de novo com o Google.") + '</p><form id="f-pin"><div class="f2"><div class="f"><label for="pin-a">PIN</label><input id="pin-a" type="password" inputmode="numeric" autocomplete="off" maxlength="8" required></div><div class="f"><label for="pin-b">Repita o PIN</label><input id="pin-b" type="password" inputmode="numeric" autocomplete="off" maxlength="8" required></div></div><button class="p" type="submit">Salvar e ligar o bloqueio</button></form>');
  $("pin-a").focus();
  $("f-pin").addEventListener("submit", function (e) {
    e.preventDefault(); var a = $("pin-a").value, b = $("pin-b").value;
    if (!/^\d{4,8}$/.test(a)) { toast("Use de 4 a 8 números"); return; } if (a !== b) { toast("Os dois PINs estão diferentes"); return; }
    if (/^(\d)\1+$/.test(a) || "0123456789".indexOf(a) >= 0) { toast("Escolha um PIN menos óbvio"); return; }
    var sal = b64u(rnd(16)); hashPin(a, sal).then(function (h) { localStorage.setItem(lockKey(), JSON.stringify(novaTrava({ pin: { s: sal, h: h } }))); ligouTrava(); });
  });
}
function pinErr() { try { return JSON.parse(localStorage.getItem("gbo-pin-err")) || { n: 0, ate: 0 }; } catch (e) { return { n: 0, ate: 0 }; } }
function tentaPin() {
  var c = lockCfg(), i = $("lk-pin"), q = document.querySelector("#lock .lk-dica"), e = pinErr(); if (!c || !c.pin) { soltar(); return; }
  if (e.ate > Date.now()) { q.textContent = "Muitas tentativas. Espere " + Math.ceil((e.ate - Date.now()) / 1000) + " s"; i.value = ""; return; }
  if (!i.value || tentaPin.busy) return; tentaPin.busy = true;
  hashPin(i.value, c.pin.s).then(function (h) {
    tentaPin.busy = false; i.value = "";
    if (h === c.pin.h) { localStorage.removeItem("gbo-pin-err"); soltar(); return; }
    e.n++; if (e.n >= 5) e.ate = Date.now() + Math.min(900, 30 * Math.pow(2, e.n - 5)) * 1000; localStorage.setItem("gbo-pin-err", JSON.stringify(e));
    q.textContent = e.ate > Date.now() ? "Muitas tentativas. Espere " + Math.ceil((e.ate - Date.now()) / 1000) + " s" : "PIN errado. Tente de novo"; i.focus();
  });
}
/* tempo parado: ninguém mexeu no app por alguns minutos */
var ultimaAcao = Date.now();
["pointermove", "pointerdown", "keydown", "wheel", "touchstart"].forEach(function (n) { window.addEventListener(n, function () { if (Date.now() - ultimaAcao < 1e9 && !paradoDemais()) ultimaAcao = Date.now(); else if (user) travar(true); }, { passive: true, capture: true }); });
function paradoDemais() { var c = user && lockCfg(); return !!(c && c.idle && Date.now() - ultimaAcao > c.idle * 60000); }
setInterval(function () { if (paradoDemais() && !$("lock")) travar(true); }, 10000);
function cardTrava() {
  if (!ehPC() || lockCfg() || localStorage.getItem("gbo-lk-nao")) return "";
  return '<section class="card full tv"><span class="tv-i">' + navSvg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') + '</span><div><b>Proteja o app neste computador</b><p>Quem mexer aqui só entra com a sua senha. Leva um minuto.</p></div><button class="p" data-act="settings-lock">Proteger</button><button class="ghost" data-act="lk-nao">Agora não</button></section>';
}
function bioAtivar() {
  bioDisponivel().then(function (ok) {
    if (!ok) { toast(ehPC() ? "O Windows Hello não está ligado. Crie um PIN do app" : "Este aparelho não tem digital ou rosto disponível. Crie um PIN do app"); openPin(); return; }
    return navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: "gbocriativo" }, user: { id: new TextEncoder().encode(user.id), name: user.email || "gbocriativo", displayName: "gbocriativo" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, timeout: 60000, attestation: "none" } })
      .then(function (cred) { localStorage.setItem(lockKey(), JSON.stringify(novaTrava({ id: b64u(cred.rawId) }))); ligouTrava(); });
  }).catch(function (e) { console.warn(e); var n = e && e.name; toast(n === "NotAllowedError" ? "Foi cancelado ou o tempo acabou. Tente de novo." : n === "InvalidStateError" ? "Este aparelho já tem a digital cadastrada. Tente de novo." : n === "NotSupportedError" ? "Este navegador não aceita digital para sites. Use o Chrome." : "Não consegui ativar (" + (n || "erro") + ")"); });
}
function bioDesativar() { localStorage.removeItem(lockKey()); closeSheet(); render(); toast("Bloqueio desligado neste aparelho"); }
/* a tela da digital continua a abertura: mesmo lado azul, com a digital no lado escuro; ao liberar, o resumo entra e as duas partes se abrem */
/* barra do topo do celular: azul enquanto o app está travado, na cor do fundo depois */
function barraTopo(azul) { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = azul && innerWidth < 900 ? "#1d52bc" : TEMAS.filter(function (x) { return x[0] === temaAtual(); })[0][2]; }
function travar(quieto) {
  if ($("lock")) return; var cf = lockCfg() || {}, pin = !cf.id && !!cf.pin, pcT = ehPC(), cad = '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>';
  document.body.classList.add("locked"); barraTopo(true); var sp = $("splash");
  var d = document.createElement("div"); d.id = "lock"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "App bloqueado");
  d.innerHTML = '<div class="s-a">' + (window.__marca || "") + '</div><div class="s-b"><div class="lk-b"><button class="lk-fp" data-act="unlock" aria-label="Desbloquear"><svg class="dg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">' + (pcT || pin ? cad : '<path d="M12 11v3M8.5 8.6A5 5 0 0 1 17 12v1.5M7 12a5 5 0 0 1 .2-1.4M7 16c.6-1.2 1-2.6 1-4M12 18c.8-1.6 1.2-3.4 1.2-5.2M16.6 17.4c.3-.9.4-1.9.4-2.9M5 8.3A8 8 0 0 1 19.8 10M4.2 13.5a8 8 0 0 0 .3 2"/>') + '</svg><svg class="ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="m5.5 12.5 4.2 4.2L18.5 8"/></svg></button>' + (pin ? '<form class="lk-f" id="lk-f"><label for="lk-pin">Seu PIN</label><input id="lk-pin" type="password" inputmode="numeric" autocomplete="off" maxlength="8"><button type="submit">Entrar</button></form>' : '') + '<p class="lk-dica" role="status">' + (pin ? "" : pcT ? "Clique e use o PIN, o rosto ou a digital do Windows" : "Toque para desbloquear") + '</p></div><div class="s-r"></div><button class="lk-sair" data-act="lock-out">' + (pcT ? "Sair da conta" : "Entrar de novo com Google") + '</button></div>';
  document.body.appendChild(d);
  var dt = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }).replace("-feira", ""), q = function (x) { return d.querySelector(x); };
  if (q(".s-oi")) { q(".s-oi").textContent = oiHora(); q(".s-dt").textContent = dt.charAt(0).toUpperCase() + dt.slice(1); var ed = document.querySelector("#splash .s-ed"); if (ed && !ed.hidden) { q(".s-ed").textContent = ed.textContent; q(".s-ed").hidden = false; } }
  var pede = function () { if (pin) { $("lk-pin").focus(); } else if (!quieto) destravar(); };
  if (pin) $("lk-f").addEventListener("submit", function (e) { e.preventDefault(); tentaPin(); });
  if (sp && !window.__splashFim) { d.dataset.ini = "1"; window.addEventListener("gbo-splash-fim", function () { d.classList.add("pede"); setTimeout(pede, 450); }, { once: true }); }
  else { d.classList.add("pede"); setTimeout(pede, 550); }
}
function destravar() {
  var c = lockCfg(); if (!c) { soltar(); return; }
  if (!c.id) { tentaPin(); return; }
  if (destravar.busy) return; destravar.busy = true;
  navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: "public-key", id: unb64u(c.id) }], userVerification: "required", timeout: 60000 } })
    .then(function () { soltar(); }, function (e) { console.warn(e); var q = document.querySelector("#lock .lk-dica"); if (q) q.textContent = ehPC() ? "Não deu certo. Clique no cadeado para tentar de novo" : "Toque na digital para tentar de novo"; })
    .then(function () { destravar.busy = false; });
}
function soltar() {
  var l = $("lock"); marcaAtivo(); ultimaAcao = Date.now(); if (!l) { document.body.classList.remove("locked"); return; } if (l.classList.contains("certo")) return;
  var ini = l.dataset.ini === "1", abre = function () { document.body.classList.remove("locked"); barraTopo(); animaEntrada(); l.style.pointerEvents = "none"; l.classList.add(semMov ? "some" : "abre"); setTimeout(function () { l.remove(); }, semMov ? 520 : 780); };
  l.classList.add("certo"); l.querySelector(".lk-dica").textContent = "Liberado";
  if (!ini || !loaded || !window.__resumo) { setTimeout(abre, 330); return; }
  setTimeout(function () { l.classList.add("foi"); setTimeout(function () { l.querySelector(".lk-b").hidden = true; window.__resumo(l.querySelector(".s-r"), abertura().l, .02); setTimeout(abre, 1450); }, 200); }, 330);
}

/* ---------- ações ---------- */
function acao(id, to) {
  var p = find("prospects", id); if (!p) return;
  var t = tI(), m = msgs(p);
  if (to === "copy1" || to === "copylb") { copy(m[to], "Mensagem copiada"); return; }
  if (to === "edit") { openProspect(p); return; }
  if (to === "cobret") { copy("Oi, " + first(p.nome) + "! Tudo bem?\n\nPassando pra gente alinhar o início da mentoria. Faz sentido começarmos ainda em " + new Date().toLocaleDateString("pt-BR", { month: "long" }) + " ou prefere deixar para o mês que vem? Assim eu já reservo o seu horário e te mando o contrato.", "Mensagem copiada"); return; }
  var up = {}, msg = "Atualizado";
  if (to === "aq1") { up = { etapa: "aquecendo", aq_passo: 1, aq_ult: t, aquece_ini: t }; msg = "Dia 1 feito. Amanhã tem o dia 2."; }
  else if (to === "aq2") { up = { aq_passo: 2, aq_ult: t }; msg = "Dia 2 feito. Amanhã é dia de DM."; }
  else if (to === "dm") { up = { etapa: "abordado", dm_em: t, ultimo_contato: t }; msg = "DM registrada. O lembrete aparece em 3 dias."; }
  else if (to === "lembrete") { up = { lembrete_em: t, ultimo_contato: t }; msg = "Lembrete registrado"; }
  else if (to === "respondeu") { up = { etapa: "conversando", respondeu_em: t, ultimo_contato: t, retomar_em: iso(addDays(today(), 2)) }; msg = "Boa! Agora é a 2ª mensagem."; }
  else if (to === "semresp") { up = { etapa: "nao", sem_resposta: true }; msg = "Encerrado como sem resposta"; }
  else if (to === "descartar") { up = { etapa: "nao", descartado: true }; msg = "Descartado"; }
  else if (to === "falei") { up = { ultimo_contato: t, retomar_em: iso(addDays(today(), 3)) }; msg = "Anotado. Volta para você em 3 dias."; }
  else if (to === "proposta") { up = { etapa: "proposta", proposta_em: t, ultimo_contato: t, retomar_em: iso(addDays(today(), 3)) }; msg = "Proposta registrada. Volta em 3 dias."; }
  else if (to === "naofechou") { up = { etapa: "proposta", retomar_em: iso(addDays(today(), 7)) }; msg = "Voltou para Proposta. Retomar em 7 dias."; }
  else if (to === "nfechou") { up = { etapa: "nao", ultimo_contato: t, retomar_em: null }; msg = "Marcado como não fechou"; }
  upd("prospects", id, up, msg); var sp = $("sheet"); if (sp && sp.dataset.pr === id) openProspect(p);
}
function ckToggle(k) {
  var dI = tI(), row = D.checklist.filter(function (x) { return x.dia === dI; })[0];
  if (!row) { row = { dia: dI, itens: {} }; D.checklist.push(row); }
  row.itens = Object.assign({}, row.itens); row.itens[k] = !row.itens[k]; render();
  saveCache(); grava({ t: "upsert", col: "checklist", data: { owner: user.id, dia: dI, itens: row.itens }, onConflict: "owner,dia" }).then(function (r) { if (!r.ok) { toast("Não salvou"); load(); } });
}
document.addEventListener("click", function (e) {
  var el = e.target.closest("button,[data-rt],[data-vdet],[data-doc],[data-rsedit],[data-open],[data-res],[data-cli],[data-vedit],[data-kedit],[data-eedit],[data-gs],[data-ctg],[data-ctfixa],[data-ctfin],[data-ctcomp]"); if (!el) return;
  if (ctClique(el.dataset, el)) return;
  if (el.dataset.gs) { abreBusca(el.dataset.gs, el.dataset.gid); return; }
  if (el.tagName === "BUTTON" && el.dataset.open) { var po = find("prospects", el.dataset.open); if (po) openProspect(po); return; }
  var ds = el.dataset;
  if (ds.cli && !(el.tagName !== "BUTTON" && e.target.closest("button"))) { openDetalhe(ds.cli); return; }
  if (ds.cnew) { openCliente(null, "novo"); return; }
  if (ds.case) { openCase(find("clientes", ds.case)); return; }
  if (ds.tsort) { ui.tsort = ds.tsort; render(); return; }
  if (ds.prev) { openPrevia(find("prospects", ds.prev)); return; }
  if (ds.virou) { var pp = find("prospects", ds.virou); openCliente(null, "novo", pp); return; }
  if (ds.cedit) { openCliente(find("clientes", ds.cedit), "editar"); return; }
  if (ds.crenovar) { openCliente(find("clientes", ds.crenovar), "renovar"); return; }
  if (ds.cmsg) { var cc = find("clientes", ds.id); if (!cc) return; copy(cmsgs(cc)[ds.cmsg], "Mensagem copiada"); if (ds.cmsg === "depo" && !cc.depoimento_pedido) upd("clientes", cc.id, { depoimento_pedido: tI() }); return; }
  if (ds.ss) { var se = find("sessoes", ds.id); upd("sessoes", ds.id, { status: ds.ss }, ds.ss === "feita" ? "Sessão registrada" : "Falta registrada (conta como feita)"); if (ds.ss === "feita" && se) openResumo(se); return; }
  if (ds.sres) { var sr = find("sessoes", ds.sres); if (sr) openResumo(sr); return; }
  if (ds.tk) { tarefaToggle(ds.tk, Number(ds.ti)); return; }
  if (ds.ir) { closeSheet(); location.hash = "#" + ds.ir; return; }
  if (ds.fntudo) { ui.fnTudo = true; render(); return; }
  if (ds.hjtudo) { ui.hjTudo = true; render(); return; }
  if (ds.hj) { ui.hjOpen = ui.hjOpen || {}; ui.hjOpen[ds.hj] = !ui.hjOpen[ds.hj]; render(); return; }
  if (ds.ftab) { ui.fTab = ds.ftab; if (det) openDetalhe(det, true); return; }
  if (ds.vres) { ui.res = ds.vres; closeSheet(); location.hash = "#res"; return; }
  if (ds.pview) { ui.pview = ds.pview; try { localStorage.setItem("gbo-pview", ds.pview); } catch (e) {} render(); return; }
  if (ds.lvisto) { marcaLeadVisto(ds.lvisto); return; }
  if (ds.lnew) { leadParaContato(ds.lnew); return; }
  if (ds.sedit) { var s2 = find("sessoes", ds.sedit); if (s2) openSessao(null, s2); return; }
  if (ds.snew) { openSessao(ds.snew); return; }
  if (ds.scopy) { var s3 = find("sessoes", ds.scopy); if (s3) copy(lembreteSessao(s3), "Lembrete copiado"); return; }
  if (ds.sdel) { if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para apagar"; return; } var sid = ds.sdel, cid = (find("sessoes", sid) || {}).cliente_id; grava({ t: "delete", col: "sessoes", id: sid }).then(function (r) { if (!r.ok) { toast("Não apagou"); return; } D.sessoes = D.sessoes.filter(function (x) { return x.id !== sid; }); saveCache(); render(); if (cid) openDetalhe(cid); toast("Sessão apagada"); }); return; }
  if (ds.aok) { asanaConcluir(ds.aok, el); return; }
  if (ds.dupopen) { var dp = find("prospects", ds.dupopen); closeSheet(); if (dp) openProspect(dp); return; }
  if (ds.ckopen) { ui.ckOpen = true; render(); return; }
  if (ds.kit) { var kc2 = find("clientes", ds.kit); if (kc2) openKit(kc2); return; }
  if (ds.lkg) { ui.lkG = ds.lkg; ui.lkQ = ""; render(); return; }
  if (ds.lkab) { ui.lkAb = ui.lkAb === ds.lkab ? "" : ds.lkab; render(); return; }
  if (ds.lk) { var all = []; lkMsgs(ui.lkNome).forEach(function (g) { all = all.concat(g[1]); }); var mm = all.filter(function (x) { return x[0] === ds.lk; })[0]; if (mm) copy(mm[2], "Mensagem copiada"); return; }
  if (ds.lkurl) { copy(ds.lkurl, "Copiado"); return; }
  if (ds.lkopen) { window.open(ds.lkopen, "_blank", "noopener"); return; }
  if (ds.vnewc) { openVideo(null, ds.vnewc); return; }
  if (ds.vnew) { openVideo(null); return; }
  if (ds.vedit) { openVideo(find("videos", ds.vedit)); return; }
  if (ds.vst) { vAcao(ds.id, ds.vst); return; }
  if (ds.rt) { rtAcao(ds.rt, ds, el); return; }
  if (ds.vdet) { openVid(find("videos", ds.vdet)); return; }
  if (ds.vaj) { openAjuste(find("videos", ds.vaj)); return; }
  if (ds.vped) { var vq = find("videos", ds.vped); copy(pedidoV(vq), "Pedido copiado. Cole no Claude"); if (vq.status === "recebido") upd("videos", vq.id, { status: "editando" }); openVid(vq); return; }
  if (ds.edcli != null) { ui.edCli = ds.edcli; render(); window.scrollTo(0, 0); return; }
  if (ds.edest) { openEstilo(find("clientes", ds.edest)); return; }
  if (ds.vdel || ds.kdel || ds.edel) { if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para apagar"; return; } var tb = ds.vdel ? "videos" : ds.kdel ? kTipo(ds.kmes).t : "evolucao", rid = ds.vdel || ds.kdel || ds.edel; grava({ t: "delete", col: tb, id: rid }).then(function (r) { if (!r.ok) { toast("Não apagou"); return; } D[tb] = D[tb].filter(function (x) { return x.id !== rid; }); saveCache(); closeSheet(); render(); toast("Apagado"); }); return; }
  if (ds.res) { ui.res = ds.res; ui.resP = null; render(); return; }
  if (ds.resk) { ui.resK = ds.resk; render(); return; }
  if (ds.resp) { ui.resP = ds.resp; render(); return; }
  if (ds.resper != null) { ui.resMes = !!ds.resper; ui.resP = null; render(); return; }
  if (ds.knew) { openKpi(null, null, ui.resMes); return; }
  if (ds.knewc) { openKpi(null, ds.knewc); return; }
  if (ds.ccopy) { var cc3 = find("clientes", ds.ccopy); if (cc3) copy(textoCiclo(cc3, true).join("\n"), "Resumo copiado"); return; }
  if (ds.doc) { docAcao(ds.doc, ds, el); return; }
  if (ds.rs) { rsAcao(ds.rs, ds.id && find("reservas", ds.id)); return; }
  if (ds.rscopy) { var rq = find("reservas", ds.id); if (rq) copy(rsMsgs(rq)[ds.rscopy], "Mensagem copiada"); return; }
  if (ds.rsedit) { var re = find("reservas", ds.rsedit); if (re) openReserva(re); return; }
  if (ds.rec) {
    var rp = ds.id && find("pagamentos", ds.id);
    if (ds.rec === "dados") openMeusDados(); else if (ds.rec === "ano") { ui.recAno = +ds.ano; ui.recTodos = false; render(); } else if (ds.rec === "todos") { ui.recTodos = !ui.recTodos; render(); }
    else if (ds.rec === "planilha") planilhaAno(ui.recAno || today().getFullYear()); else if (rp && ds.rec === "recibo") openRecibo(rp); else if (rp && ds.rec === "comp" && rp.comprovante) verComprovante(rp); else if (rp) escolheComprovante(rp);
    return;
  }
  if (ds.planilha) { escolhePlanilha(ds.planilha); return; }
  if (ds.kedit) { openKpi(find(kTipo(ui.resMes).t, ds.kedit), null, ui.resMes); return; }
  if (ds.kcopy) { var kc = find("clientes", ds.kcopy); if (kc) copy(resumoSemana(kc), "Resumo copiado"); return; }
  if (ds.enew) { openEvo(null, ds.enew); return; }
  if (ds.eedit) { openEvo(find("evolucao", ds.eedit)); return; }
  if (ds.dia) { ui.dia = Number(ds.dia); render(); return; }
  if (ds.modo) { D.config.modo_rotina = ds.modo; render(); saveCache(); grava({ t: "update", col: "config", key: "owner", data: { modo_rotina: ds.modo } }).then(function (r) { if (!r.ok) toast("Não salvou"); else toast(ds.modo === "aulas" ? "Modo com aulas" : "Modo férias"); }); return; }
  if (ds.essem) { var n0 = ds.essem, ja = (D.estudos && D.estudos.semanas || {})[n0]; esSalvar({ semana: n0 }, ja ? "Semana " + n0 + " desmarcada" : "Semana " + n0 + " feita! 💪"); return; }
  if ("pnew" in ds) { openParcela(ds.pnew || null); return; }
  if (ds.esnew) { openEscala(ds.esnew); return; }
  if (ds.esdel) { var ed = (D.escalas || []).filter(function (x) { return x.id === ds.esdel; })[0]; if (!ed || !confirm("Tirar " + ed.jogo + " da escala?")) return; D.escalas = D.escalas.filter(function (x) { return x.id !== ed.id; }); saveCache(); if (det) openDetalhe(det, true); grava({ t: "delete", col: "escalas", id: ed.id }).then(function (r) { if (!r.ok) { toast("Não apagou. Tente de novo."); load(); } }); return; }
  if (ds.cobrar) { var pg = find("pagamentos", ds.cobrar); if (pg) { copy(cobranca(pg), "Cobrança copiada"); upd("pagamentos", pg.id, { cobrado_em: tI() }); } return; }
  if (el.dataset.pp) { e.stopPropagation(); acao(el.dataset.id, el.dataset.pp); return; }
  if (el.dataset.open && !e.target.closest("button")) { openProspect(find("prospects", el.dataset.open)); return; }
  if (el.dataset.ck) { ckToggle(el.dataset.ck); return; }
  if (el.dataset.rdsend) { var rd = (D.radares || []).filter(function (x) { return x.id === el.dataset.rdsend; })[0]; if (rd) radarEnviar(rd); return; }
  if (el.dataset.rdok) { var rk = (D.radares || []).filter(function (x) { return x.id === el.dataset.rdok; })[0]; if (rk) radarEnviado(rk); return; }
  if (el.dataset.pay) { var pgv = find("pagamentos", el.dataset.pay); upd("pagamentos", el.dataset.pay, { status: "pago", pago_em: tI() }, "Pagamento registrado"); gol("Pagamento recebido" + (pgv ? " · " + brl(pgv.valor) : ""), brl(recebidoMes()) + " / " + brl(cfg("meta_mensal", 4000)), "No mês"); return; }
  if (el.dataset.etapa) { ui.etapa = el.dataset.etapa; render(); return; }
  if (el.dataset.funil) { ui.funil = el.dataset.funil; render(); return; }
  if (el.dataset.new) { openProspect(null, el.dataset.new); return; }
  if (el.dataset.del) { if (!el.classList.contains("armed")) { el.classList.add("armed"); el.textContent = "Toque de novo para excluir"; return; } var id = el.dataset.del; grava({ t: "delete", col: "prospects", id: id }).then(function (r) { if (!r.ok) { toast("Não excluiu"); return; } D.prospects = D.prospects.filter(function (x) { return x.id !== id; }); saveCache(); var s = $("sheet"); if (s) s.remove(); render(); toast("Excluído"); }); return; }
  switch (el.dataset.act) {
    case "muse": openMuse(); return;
    case "close": closeSheet(); break;
    case "refresh": toast("Atualizando…"); load(); break;
    case "settings": openSettings(); break;
    case "copy-horarios": var th = textoHorarios(); if (th) copy(th, "Horários copiados"); else toast("Nenhum horário livre nas próximas semanas"); break;
    case "copy-fech": copy(textoFechamento(), "Resumo copiado"); break;
    case "copy-mes": copy(textoMes(), "Resumo do mês copiado"); break;
    case "busca": openBusca(); break;
    case "tema": temaPoe(temaProximo()[0]); break;
    case "tema-poe": temaPoe(el.dataset.tm); break;
    case "copy-kit": copy($("kit-txt").value, "Mensagem copiada"); break;
    case "backup": backup(); break;
    case "novo": openNovo(); break;
    case "mais": openMais(); break;
    case "push-on": pushOn(); break;
    case "push-preview": callFn("preview").then(function (r) { toast(r && r.enviados ? "Resumo enviado para " + plural(r.enviados, "aparelho", "aparelhos") : "Ative as notificações primeiro"); }, function () { toast("Não consegui enviar"); }); break;
    case "unlock": destravar(); break;
    case "lock-out": sb.auth.signOut().then(function () { try { localStorage.removeItem(cacheKey()); localStorage.removeItem("gbo-abre"); } catch (x) {} location.reload(); }); break;
    case "bio-on": bioAtivar(); break;
    case "pin-on": openPin(); break;
    case "lock-now": closeSheet(); travar(true); break;
    case "lk-nao": localStorage.setItem("gbo-lk-nao", "1"); render(); toast("Quando quiser, está em Ajustes"); break;
    case "settings-lock": openSettings(); break;
    case "bio-off": bioDesativar(); break;
    case "logout": sb.auth.signOut().then(function () { try { localStorage.removeItem(cacheKey()); localStorage.removeItem("gbo-abre"); } catch (x) {} location.reload(); }); break;
    case "google": sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } }).then(function (r) { if (r.error) $("login-msg").textContent = "O login com Google ainda não está configurado. Use o link por e-mail."; }); break;
  }
});
document.addEventListener("submit", function (e) {
  if (e.target.id !== "f-mail") return; e.preventDefault();
  var em = $("mail").value.trim(), msg = $("login-msg"); msg.textContent = "Enviando…";
  sb.auth.signInWithOtp({ email: em, options: { emailRedirectTo: location.origin + location.pathname } }).then(function (r) { msg.textContent = r.error ? "Não deu: " + r.error.message : "Pronto! Abra o link que chegou no seu e-mail neste aparelho."; });
});
document.addEventListener("change", function (e) { var k = e.target.dataset && e.target.dataset.vconf; if (!k) return; var v = find("videos", e.target.dataset.id), o = Object.assign({}, v.conferido || {}); o[k] = e.target.checked; upd("videos", v.id, { conferido: o }); });
document.addEventListener("change", function (e) { var q = { "lk-min": "min", "lk-idle": "idle" }[e.target.id]; if (!q) return; var c = lockCfg(); if (c) { c[q] = Number(e.target.value); localStorage.setItem(lockKey(), JSON.stringify(c)); ultimaAcao = Date.now(); toast("Salvo"); } });
document.addEventListener("change", function (e) { if (e.target.classList && e.target.classList.contains("es-st")) { var o = {}; o[e.target.dataset.id] = e.target.value; esSalvar({ cursos: o }, e.target.value === "concluido" ? "Curso concluído! Não esqueça do certificado." : "Status salvo"); } });
document.addEventListener("input", function (e) { if (e.target.id === "lk-nome" || e.target.id === "lk-q") { var qi = e.target.id; ui[qi === "lk-q" ? "lkQ" : "lkNome"] = e.target.value; var pos = e.target.selectionStart; render(); var i = $(qi); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } });
document.addEventListener("input", function (e) { if (e.target.id === "gs") mostraBusca(e.target.value); });
document.addEventListener("input", function (e) { if (e.target.id === "busca") { ui.busca = e.target.value; render(); } });
document.addEventListener("keydown", function (e) { if ($("lock")) return; if (e.key === "Escape") closeSheet(); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && user) { e.preventDefault(); openBusca(); } });
window.addEventListener("hashchange", function () { closeSheet(); render(); window.scrollTo(0, 0); });
window.addEventListener("online", function () { online = true; render(); load(); });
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
  if (user && user.id !== was) { /* no computador o Google costuma ficar logado: entrar de novo não pula o bloqueio */ if (freshLogin && !(ehPC() && lockCfg())) marcaAtivo(); else if ((freshLogin && ehPC()) || precisaTravar()) travar(); loaded = loadCache(); render(); load(); }
  else if (!user) render();
});
sb.auth.getSession().then(function (r) { if (!r.data.session) render(); });
})();
