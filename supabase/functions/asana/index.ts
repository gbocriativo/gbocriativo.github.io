// Ponte entre o app gbocriativo e o Asana do Gabriel.
// A chave (Personal Access Token) fica no segredo ASANA_TOKEN das Edge Functions; nunca vai para o app.
// POST {op:"status"}            -> se a chave está configurada e de quem é a conta
// POST {op:"hoje"}              -> tarefas abertas que vencem até amanhã (minhas + projetos ligados aos clientes e aos estudos)
// POST {op:"projeto", gid}      -> tarefas abertas de um projeto
// POST {op:"concluir", gid}     -> marca a tarefa como concluída
// POST {op:"projetos"}          -> projetos ativos do workspace (para ligar a um cliente)
// Só o dono (app_secrets.asana_owner) pode usar.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "https://gbocriativo.github.io",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const API = "https://app.asana.com/api/1.0";
const CAMPOS = "name,due_on,due_at,permalink_url,completed,projects.name,projects.gid,assignee.name";

async function asana(path: string, init: RequestInit = {}) {
  const token = Deno.env.get("ASANA_TOKEN");
  if (!token) throw new Error("sem_chave");
  const r = await fetch(API + path, { ...init, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", Accept: "application/json" } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 ? "chave_invalida" : "asana_" + r.status);
  return j.data;
}
function hojeBR() { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()); }
function addD(iso: string, n: number) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
type T = { gid: string; name: string; due_on: string | null; permalink_url: string; completed: boolean; projects?: { gid: string; name: string }[]; assignee?: { name: string } | null };
const enxuto = (t: T) => ({ gid: t.gid, nome: t.name, vence: t.due_on, link: t.permalink_url, projeto: t.projects?.[0]?.name ?? null, projeto_gid: t.projects?.[0]?.gid ?? null, responsavel: t.assignee?.name ?? null });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return json({ error: "login" }, 401);
    const { data: dono } = await db.from("app_secrets").select("valor").eq("nome", "asana_owner").maybeSingle();
    if (!dono || dono.valor !== user.id) return json({ error: "forbidden" }, 403);
    const body = await req.json().catch(() => ({}));

    if (body.op === "status") {
      if (!Deno.env.get("ASANA_TOKEN")) return json({ ok: false, motivo: "sem_chave" });
      const me = await asana("/users/me?opt_fields=name");
      return json({ ok: true, nome: me.name });
    }
    if (body.op === "hoje") {
      const t = hojeBR(), lim = addD(t, 1);
      const me = await asana("/users/me?opt_fields=workspaces.gid");
      const ws = me.workspaces?.[0]?.gid;
      const [{ data: cs }, { data: cfg }] = await Promise.all([
        db.from("clientes").select("asana_projeto").eq("owner", user.id).eq("status", "ativo").not("asana_projeto", "is", null),
        db.from("config").select("asana_estudos").eq("owner", user.id).maybeSingle(),
      ]);
      const projetos = [...new Set([...(cs ?? []).map((c) => c.asana_projeto), cfg?.asana_estudos].filter(Boolean))] as string[];
      const listas = await Promise.all([
        ws ? asana(`/tasks?assignee=me&workspace=${ws}&completed_since=now&limit=100&opt_fields=${CAMPOS}`) : Promise.resolve([]),
        ...projetos.map((g) => asana(`/projects/${g}/tasks?completed_since=now&limit=100&opt_fields=${CAMPOS}`)),
      ]);
      const vistos = new Set<string>(), out: ReturnType<typeof enxuto>[] = [];
      for (const l of listas) for (const x of (l ?? []) as T[]) {
        if (x.completed || !x.due_on || x.due_on > lim || vistos.has(x.gid)) continue;
        vistos.add(x.gid); out.push(enxuto(x));
      }
      out.sort((a, b) => (a.vence ?? "") < (b.vence ?? "") ? -1 : 1);
      return json({ ok: true, hoje: t, tarefas: out });
    }
    if (body.op === "projeto" && /^\d+$/.test(String(body.gid))) {
      const l = await asana(`/projects/${body.gid}/tasks?completed_since=now&limit=100&opt_fields=${CAMPOS}`);
      const out = ((l ?? []) as T[]).filter((x) => !x.completed).map(enxuto).sort((a, b) => (a.vence ?? "9999") < (b.vence ?? "9999") ? -1 : 1);
      return json({ ok: true, tarefas: out });
    }
    if (body.op === "projetos") {
      const me = await asana("/users/me?opt_fields=workspaces.gid");
      const ws = me.workspaces?.[0]?.gid;
      const l = ws ? await asana(`/projects?workspace=${ws}&archived=false&limit=100&opt_fields=name`) : [];
      return json({ ok: true, projetos: ((l ?? []) as { gid: string; name: string }[]).map((p) => ({ gid: p.gid, nome: p.name })) });
    }
    if (body.op === "concluir" && /^\d+$/.test(String(body.gid))) {
      await asana(`/tasks/${body.gid}`, { method: "PUT", body: JSON.stringify({ data: { completed: true } }) });
      return json({ ok: true });
    }
    return json({ error: "op" }, 400);
  } catch (e) {
    const m = String((e as Error).message ?? e);
    return json({ ok: false, error: m }, m === "sem_chave" ? 200 : 502);
  }
});
