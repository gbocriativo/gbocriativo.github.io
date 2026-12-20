#!/usr/bin/env python3
"""Radar diário do Gabriel: JSON -> PDF (página única, para ler no celular), na paleta do portfólio gbocriativo.

Uso: python3 radar.py dados.json saida.pdf

Formato do JSON:
{
  "data": "Domingo, 20/12/2026",
  "resumo": ["frase 1", "frase 2", "frase 3"],
  "indicadores": [{"rotulo": "Dólar", "valor": "R$ 5,42", "variacao": "-0,3%"}, ...],
  "temas": [
    {"titulo": "Economia", "noticias": [
       {"manchete": "...", "texto": "...", "importa": "...", "fonte": "g1", "link": "https://...", "checar": false}
    ], "vazio": "Sem mudança relevante hoje"}   # "vazio" opcional, usado quando noticias = []
  ],
  "pauta": [{"titulo": "...", "gancho": "..."}],   # opcional
  "fontes": [{"nome": "g1", "link": "https://..."}]
}
"""
import html, json, sys, asyncio

C = dict(bg="#0E1117", bg2="#151A23", card="#1B212C", line="#2A303B", txt="#F1F2EE",
         mut="#B3B9C5", mut2="#8991A0", laranja="#EF8F0E", azul="#2E6AEA", azul2="#5A8BF5")


def e(s):
    return html.escape(str(s or ""))


def noticia(n):
    chk = '<span class="chk">⚠️ checar</span>' if n.get("checar") else ""
    fonte = f'<a class="src" href="{e(n.get("link"))}">{e(n.get("fonte") or "fonte")} ↗</a>' if n.get("link") else ""
    imp = f'<p class="imp"><b>Por que importa</b>{e(n.get("importa"))}</p>' if n.get("importa") else ""
    return (f'<article class="nw"><h3>{e(n.get("manchete"))}{chk}</h3>'
            f'<p>{e(n.get("texto"))}</p>{imp}{fonte}</article>')


def montar(d):
    ind = "".join(
        f'<div class="ind"><span>{e(i.get("rotulo"))}</span><b>{e(i.get("valor"))}</b>'
        + (f'<i class="{"up" if str(i.get("variacao","")).strip().startswith("+") else "dn" if str(i.get("variacao","")).strip().startswith(("-","−")) else ""}">{e(i.get("variacao"))}</i>' if i.get("variacao") else "")
        + "</div>" for i in d.get("indicadores", []))
    temas = ""
    for k, t in enumerate(d.get("temas", []), 1):
        ns = t.get("noticias") or []
        corpo = "".join(noticia(n) for n in ns) if ns else f'<p class="vazio">{e(t.get("vazio") or "Sem novidade relevante hoje.")}</p>'
        extra = f'<div class="inds">{ind}</div>' if k == 1 and ind else ""
        temas += (f'<section class="tema"><p class="eb">Tema {k:02d}</p>'
                  f'<h2>{e(t.get("titulo"))}</h2>{extra}{corpo}</section>')
    resumo = "".join(f"<li>{e(x)}</li>" for x in d.get("resumo", []))
    pauta = ""
    if d.get("pauta"):
        pauta = ('<section class="tema"><p class="eb">Para os mentorados</p><h2>Pauta do dia</h2>'
                 + "".join(f'<div class="pt"><b>{e(p.get("titulo"))}</b><p>{e(p.get("gancho"))}</p></div>' for p in d["pauta"])
                 + "</section>")
    fontes = ", ".join(f'<a href="{e(f.get("link"))}">{e(f.get("nome"))}</a>' for f in d.get("fontes", []))
    return f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{background:{C['bg']};}}
body{{font-family:Poppins,sans-serif;color:{C['txt']};width:720px;padding:44px 40px 36px;font-size:15px;line-height:1.55;
 background:radial-gradient(circle at 100% 0, rgba(46,106,234,.16), transparent 340px),{C['bg']};}}
a{{color:{C['azul2']};text-decoration:none}}
.logo{{font-weight:700;font-size:17px;letter-spacing:-.2px}} .logo span{{color:{C['azul']}}}
.eb{{color:{C['azul2']};font-size:11px;font-weight:600;letter-spacing:2px;text-transform:uppercase;margin-bottom:6px}}
header{{margin:34px 0 26px}}
h1{{font-size:38px;line-height:1.1;font-weight:700;letter-spacing:-.5px}}
.sub{{color:{C['mut']};margin-top:8px;font-size:14px}}
.chips{{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}}
.chips span{{background:{C['card']};color:{C['azul2']};font-size:11px;font-weight:600;padding:5px 11px;border-radius:999px}}
.res{{background:{C['card']};border-top:3px solid {C['laranja']};border-radius:12px;padding:20px 22px;margin-bottom:34px}}
.res h2{{font-size:19px;margin-bottom:10px}}
.res li{{list-style:none;padding-left:18px;position:relative;margin:7px 0;color:{C['txt']}}}
.res li::before{{content:"";position:absolute;left:0;top:.62em;width:8px;height:8px;border-radius:2px;background:{C['laranja']}}}
.tema{{margin-bottom:34px}}
.tema h2{{font-size:24px;font-weight:700;margin-bottom:14px;letter-spacing:-.3px}}
.inds{{display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap}}
.ind{{flex:1 1 150px;background:{C['card']};border-radius:10px;padding:12px 14px}}
.ind span{{display:block;color:{C['mut2']};font-size:11px;text-transform:uppercase;letter-spacing:1px}}
.ind b{{font-size:22px;color:{C['laranja']};font-weight:700}}
.ind i{{font-style:normal;font-size:12px;margin-left:6px;color:{C['mut']}}} .ind i.up{{color:#4ADE80}} .ind i.dn{{color:#F87171}}
.nw{{background:{C['card']};border-radius:12px;padding:16px 18px;margin-bottom:10px;border-left:3px solid {C['azul']};page-break-inside:avoid}}
.nw h3{{font-size:16px;font-weight:600;line-height:1.35;margin-bottom:6px}}
.nw p{{color:{C['mut']};font-size:14px}}
.nw .imp{{margin-top:9px;color:{C['txt']};font-size:13.5px}}
.nw .imp b{{display:block;color:{C['laranja']};font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:1px}}
.src{{display:inline-block;margin-top:9px;font-size:12px;font-weight:600}}
.chk{{display:inline-block;margin-left:8px;font-size:11px;color:{C['laranja']};font-weight:600}}
.vazio{{color:{C['mut2']};font-style:italic;background:{C['card']};border-radius:12px;padding:14px 18px}}
.pt{{background:{C['card']};border-top:3px solid {C['laranja']};border-radius:12px;padding:14px 18px;margin-bottom:10px}}
.pt p{{color:{C['mut']};font-size:14px;margin-top:3px}}
footer{{border-top:1px solid {C['line']};padding-top:16px;color:{C['mut2']};font-size:11.5px}}
footer p+p{{margin-top:8px}}
</style></head><body>
<div class="logo"><span>gbo</span>criativo</div>
<header><p class="eb">Radar diário</p><h1>{e(d.get('data'))}</h1>
<p class="sub">Economia, Rio, Nova Iguaçu, tecnologia, esporte, marketing e redes sociais, em cerca de 10 minutos.</p></header>
<div class="res"><p class="eb">Em 30 segundos</p><h2>O que mais importa hoje</h2><ul>{resumo}</ul></div>
{temas}{pauta}
<footer><p><b style="color:{C['mut']}">Fontes:</b> {fontes}</p><p>gbocriativo · radar gerado pelo Claude. Confira os itens marcados com ⚠️ antes de usar.</p></footer>
</body></html>"""


async def pdf(htmlstr, out):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 720, "height": 1000})
        await pg.set_content(htmlstr, wait_until="load")
        await pg.evaluate("document.fonts.ready")
        h = await pg.evaluate("Math.ceil(document.documentElement.scrollHeight)")
        await pg.pdf(path=out, width="720px", height=f"{h + 2}px", print_background=True,
                     margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
        await b.close()


if __name__ == "__main__":
    d = json.load(open(sys.argv[1], encoding="utf-8"))
    out = sys.argv[2]
    h = montar(d)
    open(out.rsplit(".", 1)[0] + ".html", "w", encoding="utf-8").write(h)
    asyncio.run(pdf(h, out))
    print("ok", out)
