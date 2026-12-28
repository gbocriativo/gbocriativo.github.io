// Notificações do app gbocriativo.
// GET  ?op=vapid        -> chave pública (gera o par na primeira vez e guarda em app_secrets)
// POST {op:"test"}      -> manda um aviso de teste para os aparelhos do usuário logado
// POST {op:"daily"}     -> resumo da manhã para todos (só com o cabeçalho x-cron-secret)
// POST {op:"sessoes"}   -> aviso 1 h antes de cada mentoria agendada (cron a cada 5 min, x-cron-secret)
// POST {op:"semana"}    -> resumo da semana na sexta às 17h05 (cron, x-cron-secret)
// POST {op:"mes"}       -> fechamento do mês anterior no dia 1 às 9h07 (cron, x-cron-secret)
// POST {op:"lead", id}  -> aviso de diagnóstico/WhatsApp vindo do site (trigger em public.leads, x-cron-secret)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(URL_, SR, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "https://gbocriativo.github.io",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function secret(nome: string) {
  const { data } = await db.from("app_secrets").select("valor").eq("nome", nome).maybeSingle();
  return data?.valor as string | undefined;
}
async function vapid() {
  let pub = await secret("vapid_public"), priv = await secret("vapid_private");
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    await db.from("app_secrets").upsert([{ nome: "vapid_public", valor: k.publicKey }, { nome: "vapid_private", valor: k.privateKey }]);
    pub = k.publicKey; priv = k.privateKey;
  }
  webpush.setVapidDetails("https://gbocriativo.github.io/app/", pub, priv);
  return pub;
}
async function sendTo(owner: string, payload: Record<string, unknown>) {
  const { data: subs } = await db.from("push_subs").select("*").eq("owner", owner);
  let ok = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 6 * 3600 });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("id", s.id);
    }
  }
  return ok;
}

// ---------- datas no fuso de Brasília ----------
function hojeBR() { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()); }
function addD(iso: string, n: number) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function diff(a: string, b: string) { return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000); }
const horaBR = (ts: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(ts)).replace(":00", "h").replace(":", "h");
const diaBR = (ts: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(ts));
// prazo de 48 horas úteis (seg a sex, horário de Brasília)
function prazo48(ts: string) { let t = Date.parse(ts), h = 48; while (h > 0) { t += 3600e3; const w = new Date(t - 3 * 3600e3).getUTCDay(); if (w !== 0 && w !== 6) h--; } return t; }
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });


// ---------- Asana (opcional: só se o segredo ASANA_TOKEN existir e o dono bater) ----------
async function asanaHoje(owner: string): Promise<{ hoje: number; atrasadas: number } | null> {
  const token = Deno.env.get("ASANA_TOKEN");
  if (!token) return null;
  const { data: dono } = await db.from("app_secrets").select("valor").eq("nome", "asana_owner").maybeSingle();
  if (!dono || dono.valor !== owner) return null;
  const get = async (p: string) => { const r = await fetch("https://app.asana.com/api/1.0" + p, { headers: { Authorization: "Bearer " + token } }); if (!r.ok) throw new Error("asana " + r.status); return (await r.json()).data; };
  try {
    const t = hojeBR();
    const me = await get("/users/me?opt_fields=workspaces.gid");
    const ws = me.workspaces?.[0]?.gid;
    const [{ data: cs }, { data: cfg }] = await Promise.all([
      db.from("clientes").select("asana_projeto").eq("owner", owner).eq("status", "ativo").not("asana_projeto", "is", null),
      db.from("config").select("asana_estudos").eq("owner", owner).maybeSingle(),
    ]);
    const projetos = [...new Set([...(cs ?? []).map((c) => c.asana_projeto), cfg?.asana_estudos].filter(Boolean))] as string[];
    const listas = await Promise.all([
      ws ? get(`/tasks?assignee=me&workspace=${ws}&completed_since=now&limit=100&opt_fields=due_on,completed`) : Promise.resolve([]),
      ...projetos.map((g) => get(`/projects/${g}/tasks?completed_since=now&limit=100&opt_fields=due_on,completed`)),
    ]);
    const vistos = new Set<string>(); let hoje = 0, atrasadas = 0;
    for (const l of listas) for (const x of (l ?? []) as { gid: string; due_on: string | null; completed: boolean }[]) {
      if (x.completed || !x.due_on || vistos.has(x.gid)) continue; vistos.add(x.gid);
      if (x.due_on === t) hoje++; else if (x.due_on < t) atrasadas++;
    }
    return { hoje, atrasadas };
  } catch { return null; }
}

async function semana(owner: string) {
  const t = hojeBR(), dow = new Date(t + "T12:00:00Z").getUTCDay(), ini = addD(t, -((dow + 6) % 7)), fim = addD(ini, 7);
  const inW = (d?: string | null) => !!d && d.slice(0, 10) >= ini && d.slice(0, 10) < fim;
  const inWts = (ts?: string | null) => !!ts && inW(diaBR(ts));
  const [{ data: ps }, { data: ss }, { data: vs }, { data: pg }, { data: cfg }] = await Promise.all([
    db.from("prospects").select("dm_em,respondeu_em,etapa").eq("owner", owner),
    db.from("sessoes").select("inicio,status").eq("owner", owner).gte("inicio", ini + "T00:00:00-03:00"),
    db.from("videos").select("entregue_em,status").eq("owner", owner).eq("status", "entregue"),
    db.from("pagamentos").select("valor,status,pago_em,vencimento").eq("owner", owner),
    db.from("config").select("meta_dms").eq("owner", owner).maybeSingle(),
  ]);
  const dms = (ps ?? []).filter((p) => inW(p.dm_em)).length, resp = (ps ?? []).filter((p) => inW(p.respondeu_em)).length;
  const sess = (ss ?? []).filter((s) => ["feita", "falta"].includes(s.status) && inWts(s.inicio)).length;
  const vids = (vs ?? []).filter((v) => inWts(v.entregue_em)).length;
  const rec = (pg ?? []).filter((p) => p.status === "pago" && inW(p.pago_em)).reduce((a, p) => a + Number(p.valor), 0);
  const linhas = [`Prospecção: ${dms} de ${cfg?.meta_dms ?? 25} DMs, ${resp} ${resp === 1 ? "resposta" : "respostas"}`, `Mentorias: ${sess} ${sess === 1 ? "sessão" : "sessões"}`, `Edição: ${vids} ${vids === 1 ? "vídeo entregue" : "vídeos entregues"}`, `Recebido: ${brl(rec)}`];
  return { title: "Fechamento da semana 🏁", body: linhas.join("\n") + "\nBom descanso!", url: "./#fin", tag: "semana-" + ini };
}


const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
async function mes(owner: string) {
  const t = hojeBR(), [y, m] = t.split("-").map(Number), py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const ini = `${py}-${String(pm).padStart(2, "0")}-01`, fim = `${y}-${String(m).padStart(2, "0")}-01`;
  const inM = (d?: string | null) => !!d && d.slice(0, 10) >= ini && d.slice(0, 10) < fim;
  const inMts = (ts?: string | null) => !!ts && inM(diaBR(ts));
  const [{ data: ps }, { data: ss }, { data: vs }, { data: pg }, { data: cs }, { data: ls }] = await Promise.all([
    db.from("prospects").select("dm_em,respondeu_em,etapa,cliente_id").eq("owner", owner),
    db.from("sessoes").select("inicio,status").eq("owner", owner).gte("inicio", ini + "T00:00:00-03:00"),
    db.from("videos").select("entregue_em,status").eq("owner", owner).eq("status", "entregue"),
    db.from("pagamentos").select("valor,status,pago_em").eq("owner", owner).eq("status", "pago"),
    db.from("clientes").select("criado_em,valor_mensal,status").eq("owner", owner),
    db.from("leads").select("tipo,criado_em").eq("owner", owner).gte("criado_em", ini + "T00:00:00-03:00"),
  ]);
  const dms = (ps ?? []).filter((p) => inM(p.dm_em)).length, resp = (ps ?? []).filter((p) => inM(p.respondeu_em)).length;
  const rec = (pg ?? []).filter((p) => inM(p.pago_em)).reduce((a, p) => a + Number(p.valor), 0);
  const novos = (cs ?? []).filter((c) => inMts(c.criado_em)).length;
  const sess = (ss ?? []).filter((s) => ["feita", "falta"].includes(s.status) && inMts(s.inicio)).length;
  const vids = (vs ?? []).filter((v) => inMts(v.entregue_em)).length;
  const diag = (ls ?? []).filter((l) => l.tipo === "diagnostico" && inMts(l.criado_em)).length, wpp = (ls ?? []).filter((l) => l.tipo === "whatsapp" && inMts(l.criado_em)).length;
  const linhas = [`Recebido: ${brl(rec)}`, `Clientes novos: ${novos}`, `Prospecção: ${dms} DMs, ${resp} respostas${dms ? ` (${Math.round(resp / dms * 100)}%)` : ""}`, `Mentorias: ${sess} sessões · Edição: ${vids} vídeos`, `Site: ${diag} diagnósticos, ${wpp} chamaram no WhatsApp`];
  return { title: `Fechamento de ${MESES[pm - 1]} 📊`, body: linhas.join("\n"), url: "./#fin", tag: "mes-" + ini };
}

// Minhas contas: contas fixas e parcelas que vencem hoje ou amanhã, ou que atrasaram (até o mês passado)
async function contasLinhas(owner: string, t: string) {
  const mes = t.slice(0, 7), soma = (m: string, n: number) => { const [a, b] = m.split("-").map(Number); return new Date(Date.UTC(a, b - 1 + n, 1)).toISOString().slice(0, 7); };
  const venc = (m: string, dia: number) => { const [a, b] = m.split("-").map(Number); return `${m}-${String(Math.min(dia, new Date(Date.UTC(a, b, 0)).getUTCDate())).padStart(2, "0")}`; };
  const meses = [soma(mes, -1), mes, soma(mes, 1)];
  const [{ data: cf }, { data: fi }, { data: pg }] = await Promise.all([
    db.from("contas_fixas").select("*").eq("owner", owner).eq("tipo", "saida"),
    db.from("financiamentos").select("*").eq("owner", owner),
    db.from("gastos").select("conta_id,competencia").eq("owner", owner).in("competencia", meses),
  ]);
  const out: { n: string; v: number; d: number }[] = [];
  for (const c of cf ?? []) for (const m of meses) {
    if (c.inicio > m || (c.fim && c.fim < m) || (pg ?? []).some((g) => g.conta_id === c.id && g.competencia === m)) continue;
    out.push({ n: c.descricao, v: Number(c.valor), d: diff(t, venc(m, c.dia)) });
  }
  for (const f of fi ?? []) for (let n = f.pagas + 1; n <= f.total_parcelas; n++) {
    const d = diff(t, venc(soma(f.primeira.slice(0, 7), n - 1), f.dia));
    if (d > 1) break;
    out.push({ n: `${f.descricao} ${n}/${f.total_parcelas}`, v: Number(f.valor_parcela), d });
  }
  return out.filter((x) => x.d <= 1).sort((a, b) => a.d - b.d).map((x) => `Conta ${x.d < 0 ? "atrasada" : x.d === 0 ? "vence hoje" : "vence amanhã"}: ${x.n} · ${brl(x.v)}`);
}

async function resumo(owner: string) {
  const t = hojeBR();
  const [{ data: ps }, { data: cs }, { data: pg }, { data: cfg }, { data: ss }, { data: vs }] = await Promise.all([
    db.from("prospects").select("*").eq("owner", owner),
    db.from("clientes").select("*").eq("owner", owner).eq("status", "ativo"),
    db.from("pagamentos").select("*").eq("owner", owner).eq("status", "pendente"),
    db.from("config").select("*").eq("owner", owner).maybeSingle(),
    db.from("sessoes").select("*").eq("owner", owner).eq("status", "agendada").gte("inicio", new Date(Date.now() - 6 * 3600e3).toISOString()).lte("inicio", new Date(Date.now() + 30 * 3600e3).toISOString()).order("inicio"),
    db.from("videos").select("*").eq("owner", owner).neq("status", "entregue"),
  ]);
  const c = cfg ?? { push_resumo: true, push_parcela: true, push_datas: true };
  const linhas: string[] = [];
  let passos = 0;
  for (const p of ps ?? []) {
    if (p.etapa === "indicado") passos++;
    else if (p.etapa === "aquecendo" && (!p.aq_ult || p.aq_ult < t)) passos++;
    else if (p.etapa === "abordado" && p.dm_em && !p.lembrete_em && diff(p.dm_em, t) >= 3) passos++;
    else if (p.etapa === "abordado" && p.lembrete_em && diff(p.lembrete_em, t) >= 4) passos++;
    else if (["conversando", "proposta"].includes(p.etapa) && p.retomar_em && p.retomar_em <= t) passos++;
  }
  const hojeSess = (ss ?? []).filter((x) => diaBR(x.inicio) === t);
  if (hojeSess.length) linhas.push("Mentorias hoje: " + hojeSess.map((x) => `${(cs ?? []).find((c) => c.id === x.cliente_id)?.nome.split(" ")[0] ?? "mentorado"} às ${horaBR(x.inicio)}`).join(", "));
  if ((vs ?? []).length && (cfg?.push_edicao ?? true)) {
    const atras = (vs ?? []).filter((v) => prazo48(v.recebido) < Date.now()).length;
    linhas.push(`Edição: ${vs!.length} ${vs!.length === 1 ? "vídeo" : "vídeos"} na fila${atras ? ` (${atras} atrasado${atras > 1 ? "s" : ""})` : ""}`);
  }
  if (cfg?.push_asana !== false) {
    const as = await asanaHoje(owner);
    if (as && (as.hoje || as.atrasadas)) linhas.push(`Asana: ${as.hoje} ${as.hoje === 1 ? "tarefa" : "tarefas"} hoje${as.atrasadas ? `, ${as.atrasadas} ${as.atrasadas === 1 ? "atrasada" : "atrasadas"}` : ""}`);
  }
  if (passos) linhas.push(`Prospecção: ${passos} ${passos === 1 ? "passo" : "passos"}`);
  const dow = new Date(t + "T12:00:00Z").getUTCDay();
  if ((cs ?? []).length) linhas.push(dow === 0 ? "Radar semanal: " + cs!.map((x) => x.nome.split(" ")[0]).join(" e ") : "Radar do dia + stories: " + cs!.map((x) => x.nome.split(" ")[0]).join(" e "));
  if (c.push_parcela) {
    for (const p of pg ?? []) {
      if (!p.vencimento) continue;
      const cli = (cs ?? []).find((x) => x.id === p.cliente_id);
      const d = diff(t, p.vencimento);
      if (d === 1) linhas.push(`Parcela vence amanhã: ${cli?.nome ?? "cliente"} · ${brl(Number(p.valor))}`);
      else if (d === 0) linhas.push(`Parcela vence hoje: ${cli?.nome ?? "cliente"} · ${brl(Number(p.valor))}`);
      else if (d < 0) linhas.push(`Parcela atrasada: ${cli?.nome ?? "cliente"} · ${brl(Number(p.valor))}`);
    }
  }
  const { data: rv } = await db.from("reservas").select("*").eq("owner", owner).in("status", ["aguardando", "desistiu"]);
  for (const r of rv ?? []) {
    const n = r.nome.split(" ")[0];
    if (r.status === "aguardando" && r.prazo) linhas.push(Date.parse(r.prazo) <= Date.now() ? `Reserva de ${n}: prazo vencido` : `Reserva de ${n}: vence ${diaBR(r.prazo) === t ? "hoje" : "amanhã"} às ${horaBR(r.prazo)}`);
    if (r.status === "desistiu" && Number(r.devolver) > 0 && !r.devolvido_em) linhas.push(`Devolver ${brl(Number(r.devolver))} para ${n} até ${r.devolver_ate.slice(8, 10)}/${r.devolver_ate.slice(5, 7)}`);
  }
  if (cfg?.push_contas !== false) linhas.push(...await contasLinhas(owner, t));
  if (c.push_datas) {
    for (const x of cs ?? []) {
      if (x.fim && addD(x.fim, -30) === t) linhas.push(`Contrato de ${x.nome.split(" ")[0]} termina em 30 dias: prepare a renovação`);
      if (x.fim && addD(x.fim, -15) === t) linhas.push(`Hoje: conversar sobre renovação com ${x.nome.split(" ")[0]}`);
      if (x.fim && diff(t, x.fim) >= 0 && diff(t, x.fim) <= 7) linhas.push(`Contrato de ${x.nome.split(" ")[0]} termina em ${diff(t, x.fim)} dias`);
      if (x.servico === "mentoria" && x.inicio && !x.depoimento_pedido && addD(x.inicio, 30) === t) linhas.push(`Hoje: pedir depoimento de ${x.nome.split(" ")[0]}`);
    }
  }
  return { title: "Bom dia, Gabriel ☀️", body: linhas.length ? linhas.join("\n") : "Dia tranquilo: nada pendente.", url: "./#hoje", tag: "resumo-" + t };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url);
  try {
    if (req.method === "GET" && u.searchParams.get("op") === "vapid") return json({ key: await vapid() });
    const body = await req.json().catch(() => ({}));
    if (body.op === "daily") {
      if (req.headers.get("x-cron-secret") !== (await secret("cron_secret"))) return json({ error: "forbidden" }, 403);
      await vapid();
      const { data: owners } = await db.from("push_subs").select("owner");
      const uniq = [...new Set((owners ?? []).map((o) => o.owner))];
      let enviados = 0;
      for (const o of uniq) {
        const { data: cfg } = await db.from("config").select("push_resumo").eq("owner", o).maybeSingle();
        if (cfg && cfg.push_resumo === false) continue;
        enviados += await sendTo(o, await resumo(o));
      }
      return json({ ok: true, enviados });
    }
    if (body.op === "lead") {
      if (req.headers.get("x-cron-secret") !== (await secret("cron_secret"))) return json({ error: "forbidden" }, 403);
      const { data: l } = await db.from("leads").select("*").eq("id", body.id).maybeSingle();
      if (!l) return json({ ok: false });
      const { data: cfg } = await db.from("config").select("push_leads").eq("owner", l.owner).maybeSingle();
      if (cfg && cfg.push_leads === false) return json({ ok: true, enviados: 0 });
      await vapid();
      const nota = l.nota != null ? Number(l.nota).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "/10" : "";
      const fracas = Object.entries((l.areas ?? {}) as Record<string, number>).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k, v]) => `${k} (${v}%)`).join(", ");
      const payload = l.tipo === "whatsapp"
        ? { title: `Alguém do site chamou no WhatsApp 💬`, body: `Fez o diagnóstico${nota ? " e tirou " + nota : ""}. A mensagem já chega com a nota: responda rápido!`, url: "./#prosp", tag: "lead-wpp-" + l.id }
        : { title: `Novo diagnóstico no site${nota ? " · nota " + nota : ""}`, body: fracas ? `Pontos mais fracos: ${fracas}.` : "Alguém terminou o diagnóstico da mentoria.", url: "./#prosp", tag: "lead" };
      return json({ ok: true, enviados: await sendTo(l.owner, payload) });
    }
    if (body.op === "mes") {
      if (req.headers.get("x-cron-secret") !== (await secret("cron_secret"))) return json({ error: "forbidden" }, 403);
      await vapid();
      const { data: owners } = await db.from("push_subs").select("owner");
      let enviados = 0;
      for (const o of [...new Set((owners ?? []).map((x) => x.owner))]) {
        const { data: cfg } = await db.from("config").select("push_mes").eq("owner", o).maybeSingle();
        if (cfg && cfg.push_mes === false) continue;
        enviados += await sendTo(o, await mes(o));
      }
      return json({ ok: true, enviados });
    }
    if (body.op === "semana") {
      if (req.headers.get("x-cron-secret") !== (await secret("cron_secret"))) return json({ error: "forbidden" }, 403);
      await vapid();
      const { data: owners } = await db.from("push_subs").select("owner");
      let enviados = 0;
      for (const o of [...new Set((owners ?? []).map((x) => x.owner))]) {
        const { data: cfg } = await db.from("config").select("push_semana").eq("owner", o).maybeSingle();
        if (cfg && cfg.push_semana === false) continue;
        enviados += await sendTo(o, await semana(o));
      }
      return json({ ok: true, enviados });
    }
    if (body.op === "sessoes") {
      if (req.headers.get("x-cron-secret") !== (await secret("cron_secret"))) return json({ error: "forbidden" }, 403);
      await vapid();
      const agora = Date.now();
      const { data: ss } = await db.from("sessoes").select("*, clientes(nome)").eq("status", "agendada").eq("avisado", false)
        .gt("inicio", new Date(agora).toISOString()).lte("inicio", new Date(agora + 65 * 60e3).toISOString());
      let enviados = 0;
      for (const s of ss ?? []) {
        const { data: cfg } = await db.from("config").select("push_sessao").eq("owner", s.owner).maybeSingle();
        const nome = (s as { clientes?: { nome?: string } }).clientes?.nome ?? "mentorado";
        const min = Math.max(1, Math.round((Date.parse(s.inicio) - agora) / 60e3));
        if (!cfg || cfg.push_sessao !== false) {
          enviados += await sendTo(s.owner, { title: `Mentoria às ${horaBR(s.inicio)} · ${nome.split(" ")[0]}`, body: `Começa em ${min >= 55 ? "1 hora" : min + " min"}. Abra o app para ver as anotações da última sessão.`, url: "./#clientes", tag: "sessao-" + s.id });
        }
        await db.from("sessoes").update({ avisado: true }).eq("id", s.id);
      }
      // reservas de vaga: prazo de 48 h vencido sem assinatura ou pagamento
      const { data: rs } = await db.from("reservas").select("*").eq("status", "aguardando").eq("avisado", false).lte("prazo", new Date(agora).toISOString());
      for (const r of rs ?? []) {
        const falta = [r.contrato_em ? "" : "assinar", r.pago_em ? "" : "pagar"].filter(Boolean).join(" e ");
        enviados += await sendTo(r.owner, { title: `Prazo da vaga venceu · ${r.nome.split(" ")[0]}`, body: `Faltou ${falta || "confirmar"}. Libere a vaga ou dê mais 24 horas.`, url: "./#hoje", tag: "reserva-" + r.id });
        await db.from("reservas").update({ avisado: true }).eq("id", r.id);
      }
      return json({ ok: true, enviados });
    }
    if (body.op === "test" || body.op === "preview") {
      const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
      const { data: { user } } = await db.auth.getUser(token);
      if (!user) return json({ error: "login" }, 401);
      await vapid();
      const payload = body.op === "preview" ? await resumo(user.id) : { title: "gbocriativo", body: "Notificações ativadas neste aparelho ✅", url: "./#hoje", tag: "teste" };
      return json({ ok: true, enviados: await sendTo(user.id, payload) });
    }
    return json({ error: "op" }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
