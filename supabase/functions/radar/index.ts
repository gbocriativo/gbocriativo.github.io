// Recebe os PDFs dos radares gerados pelas tarefas agendadas e guarda para o envio pelo app.
// POST multipart/form-data com header x-radar-secret (valor em app_secrets.radar_secret):
//   cliente = nome do cliente (ou legacy_id / id), tipo = diario|semanal, data = AAAA-MM-DD,
//   resumo = texto curto (opcional), memoria = o que o radar usou, para não repetir (opcional), arquivo = o PDF.
// Guarda no bucket privado "radares" (pasta = dono) e registra em public.radares (1 por cliente+tipo+data).
// GET ?cliente=Nome&de=AAAA-MM-DD&ate=AAAA-MM-DD (mesmo header): devolve a escala de jogos do cliente
// (public.escalas) no período, para o radar montar a "Ficha do jogo", e a "memoria" dos radares dos 28 dias antes de "de".
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const segredo = async (n: string) => (await db.from("app_secrets").select("valor").eq("nome", n).maybeSingle()).data?.valor as string | undefined;

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") return json({ error: "method" }, 405);
    const sec = await segredo("radar_secret");
    if (!sec || req.headers.get("x-radar-secret") !== sec) return json({ error: "forbidden" }, 403);
    const owner = await segredo("asana_owner");
    if (!owner) return json({ error: "owner" }, 500);
    const n = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const acha = async (cli: string) => {
      const { data: cs } = await db.from("clientes").select("id,nome,legacy_id").eq("owner", owner);
      return (cs ?? []).find((x) => x.id === cli || x.legacy_id === cli || n(x.nome) === n(cli)) ?? (cs ?? []).find((x) => n(x.nome).startsWith(n(cli)));
    };
    if (req.method === "GET") {
      const u = new URL(req.url), cli = (u.searchParams.get("cliente") ?? "").trim();
      const de = u.searchParams.get("de") ?? "", ate = u.searchParams.get("ate") ?? de;
      if (!cli || !/^\d{4}-\d{2}-\d{2}$/.test(de) || !/^\d{4}-\d{2}-\d{2}$/.test(ate)) return json({ error: "campos" }, 400);
      const c = await acha(cli);
      if (!c) return json({ error: "cliente_nao_encontrado" }, 404);
      const { data: es, error } = await db.from("escalas").select("data,hora,jogo,competicao,notas").eq("cliente_id", c.id).gte("data", de).lte("data", ate).order("data").order("hora");
      if (error) return json({ error: "db", detalhe: error.message }, 500);
      const ini = new Date(Date.parse(de + "T12:00:00Z") - 28 * 864e5).toISOString().slice(0, 10);
      const { data: ms } = await db.from("radares").select("data,tipo,memoria").eq("cliente_id", c.id).not("memoria", "is", null).gte("data", ini).lt("data", de).order("data", { ascending: false });
      return json({ ok: true, cliente: c.nome, de, ate, jogos: es ?? [], memoria: ms ?? [] });
    }
    const f = await req.formData();
    const cli = String(f.get("cliente") ?? "").trim(), tipo = String(f.get("tipo") ?? ""), data = String(f.get("data") ?? "");
    const resumo = String(f.get("resumo") ?? "").slice(0, 600) || null, memoria = String(f.get("memoria") ?? "").slice(0, 4000) || null, arq = f.get("arquivo");
    if (!cli || !["diario", "semanal"].includes(tipo) || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return json({ error: "campos" }, 400);
    if (!(arq instanceof File) || arq.size < 1000 || arq.size > 10 * 1024 * 1024) return json({ error: "arquivo" }, 400);
    const bytes = new Uint8Array(await arq.arrayBuffer());
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return json({ error: "nao_pdf" }, 400);
    const c = await acha(cli);
    if (!c) return json({ error: "cliente_nao_encontrado" }, 404);
    const path = `${owner}/${c.id}/${data}-${tipo}.pdf`;
    const up = await db.storage.from("radares").upload(path, bytes, { contentType: "application/pdf", upsert: true });
    if (up.error) return json({ error: "storage", detalhe: up.error.message }, 500);
    const nome = (arq.name || `Radar ${tipo} ${data}.pdf`).replace(/[^\w .\-À-ÿ]/g, "").slice(0, 120);
    const { error } = await db.from("radares").upsert({ owner, cliente_id: c.id, tipo, data, arquivo: path, nome, resumo, memoria, enviado_em: null, criado_em: new Date().toISOString() }, { onConflict: "cliente_id,tipo,data" });
    if (error) return json({ error: "db", detalhe: error.message }, 500);
    return json({ ok: true, cliente: c.nome, tipo, data });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message ?? e) }, 500);
  }
});
