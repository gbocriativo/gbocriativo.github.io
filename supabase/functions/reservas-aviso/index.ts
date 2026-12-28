// Avisos das reservas de vaga (tabela public.reservas): prazo de 48 h vencido e abertura das reservas para quem está na lista da turma.
// POST com o cabeçalho x-cron-secret (pg_cron "aviso-reserva", a cada 5 min, só quando há o que avisar).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
async function secret(nome: string) {
  const { data } = await db.from("app_secrets").select("valor").eq("nome", nome).maybeSingle();
  return data?.valor as string | undefined;
}

Deno.serve(async (req) => {
  try {
    const cron = await secret("cron_secret");
    if (!cron || req.headers.get("x-cron-secret") !== cron) return json({ error: "forbidden" }, 403);
    const pub = await secret("vapid_public"), priv = await secret("vapid_private");
    if (!pub || !priv) return json({ error: "vapid" }, 500);
    webpush.setVapidDetails("https://gbocriativo.github.io/app/", pub, priv);
    const { data: rs, error } = await db.from("reservas").select("*").eq("status", "aguardando").eq("avisado", false).lte("prazo", new Date().toISOString());
    if (error) return json({ error: error.message }, 500);
    let enviados = 0;
    async function manda(owner: string, p: Record<string, string>) {
      const { data: subs } = await db.from("push_subs").select("*").eq("owner", owner);
      for (const s of subs ?? []) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(p), { TTL: 6 * 3600 });
          enviados++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await db.from("push_subs").delete().eq("id", s.id);
        }
      }
    }
    for (const r of rs ?? []) {
      const falta = [r.contrato_em ? "" : "assinar", r.pago_em ? "" : "pagar"].filter(Boolean).join(" e ");
      await manda(r.owner, { title: `Prazo da vaga venceu · ${r.nome.split(" ")[0]}`, body: `Faltou ${falta || "confirmar"}. Libere a vaga ou dê mais 24 horas.`, url: "./#hoje", tag: "reserva-" + r.id });
      await db.from("reservas").update({ avisado: true }).eq("id", r.id);
    }
    // lista da turma: um aviso por turma no dia em que a reserva abre
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const { data: ls } = await db.from("reservas").select("*").eq("status", "lista").eq("avisado", false).lte("avisar_em", hoje).order("criado_em");
    const grupos = new Map<string, NonNullable<typeof ls>>();
    for (const r of ls ?? []) { const k = r.owner + "|" + r.turma; grupos.set(k, [...(grupos.get(k) ?? []), r]); }
    const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    for (const g of grupos.values()) {
      const nomes = g.slice(0, 3).map((r) => r.nome.split(" ")[0]).join(", ");
      await manda(g[0].owner, { title: `Abriram as reservas da turma de ${MESES[Number(g[0].turma.slice(5, 7)) - 1]}`, body: `Chame a lista na ordem: ${nomes}${g.length > 3 ? ` e mais ${g.length - 3}` : ""}.`, url: "./#hoje", tag: "lista-" + g[0].turma });
      await db.from("reservas").update({ avisado: true }).in("id", g.map((r) => r.id));
    }
    return json({ ok: true, reservas: (rs ?? []).length, lista: (ls ?? []).length, enviados });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
