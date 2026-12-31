// Visitas do site e do portfólio (GoatCounter) para o app gbocriativo.
// A chave de leitura fica no segredo GOATCOUNTER_TOKEN das Edge Functions; nunca vai para o app.
// POST {} -> somas de 7 dias, dos 7 anteriores e de 30 dias. São números, sem dados de quem visitou.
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
type Hit = { path: string; event: boolean; stats?: { day: string; daily: number }[] };
const diaBR = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(Date.now() - n * 86400000));

function grupo(h: Hit): string | null {
  const p = h.path.replace(/^\/+/, "").toLowerCase();
  if (h.event) return p.includes("whatsapp") ? "whatsapp" : p === "diagnostico-concluido" ? "diagnostico" : null;
  if (p.startsWith("app")) return null;
  return p.startsWith("portfolio") ? "portfolio" : "site";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // O próprio banco também pode chamar (teste), com o mesmo x-cron-secret das outras funções.
    const cron = req.headers.get("x-cron-secret");
    if (cron) {
      const { data: s } = await db.from("app_secrets").select("valor").eq("nome", "cron_secret").maybeSingle();
      if (!s?.valor || s.valor !== cron) return json({ error: "forbidden" }, 403);
    } else {
      const jwt = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
      const { data: { user } } = await db.auth.getUser(jwt);
      if (!user) return json({ error: "login" }, 401);
      const { data: dono } = await db.from("app_secrets").select("valor").eq("nome", "asana_owner").maybeSingle();
      if (!dono || dono.valor !== user.id) return json({ error: "forbidden" }, 403);
    }

    const chave = Deno.env.get("GOATCOUNTER_TOKEN");
    if (!chave) return json({ ok: false, motivo: "sem_chave" });
    // Dias no horário de Brasília (UTC-3).
    const q = new URLSearchParams({ start: diaBR(29) + "T03:00:00Z", end: diaBR(-1) + "T02:00:00Z", limit: "100", group: "day" });
    const pede = () => fetch("https://gbocriativo.goatcounter.com/api/v0/stats/hits?" + q, { headers: { Authorization: "Bearer " + chave.trim(), "Content-Type": "application/json" } });
    let r = await pede();
    if (!r.ok && r.status !== 401 && r.status !== 403) { await new Promise((f) => setTimeout(f, 1500)); r = await pede(); }
    if (!r.ok) return json({ ok: false, motivo: r.status === 401 || r.status === 403 ? "chave_invalida" : "contador_" + r.status });
    const j = await r.json() as { hits?: Hit[] };
    const d7 = diaBR(6), d14 = diaBR(13);
    const out: Record<string, { d7: number; antes: number; d30: number }> = {};
    for (const k of ["portfolio", "site", "whatsapp", "diagnostico"]) out[k] = { d7: 0, antes: 0, d30: 0 };
    for (const h of j.hits ?? []) {
      const g = grupo(h);
      if (!g) continue;
      for (const s of h.stats ?? []) {
        const n = Number(s.daily) || 0, dia = s.day.slice(0, 10);
        out[g].d30 += n;
        if (dia >= d7) out[g].d7 += n; else if (dia >= d14) out[g].antes += n;
      }
    }
    return json({ ok: true, em: new Date().toISOString(), ...out });
  } catch (_e) {
    return json({ ok: false, motivo: "erro" }, 500);
  }
});
