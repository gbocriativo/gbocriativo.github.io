#!/usr/bin/env python3
"""Radar em PDF de página única (leitura no celular), com tema por cliente.
Uso: python3 radar2.py dados.json saida.pdf
JSON: {"tema": {...cores opcionais...}, "marca": "Claudio Portella", "tipo": "Radar do dia", "data": "...",
 "sub": "...", "resumo": [..], "secoes": [ {"titulo":..., "tipo":"noticias"|"tabela"|"ideias"|"dica"|"texto", ...} ],
 "fontes": [{"nome","link"}]}
- noticias: "itens": [{manchete, texto, importa?, fonte, link, checar?}], "vazio"
- tabela: "colunas": [..], "linhas": [[..]], "destaque": [índices de linhas destacadas]
- ideias: "itens": [{rotulo, titulo, texto}]
- dica: "rotulo", "texto"
- texto: "texto"
"""
import html, json, sys, asyncio
BASE = dict(bg="#0E1117", card="#1B212C", line="#2A303B", txt="#F1F2EE", mut="#B3B9C5", mut2="#8991A0",
            acc="#EF8F0E", pri="#2E6AEA", pri2="#5A8BF5", alerta="#F2C14E", thead="#2E6AEA")
e = lambda s: html.escape(str(s if s is not None else ""))

def cel(c):
    c = str(c if c is not None else "")
    if c.upper().startswith("CHECAR"): return '<span class="chk">CHECAR</span> ' + e(c.split(":", 1)[1].strip() if ":" in c else "")
    return e(c)

def corpo(s, C):
    t = s.get("tipo", "noticias"); h = ""
    if t == "noticias":
        its = s.get("itens") or []
        if not its: h += f'<p class="vazio">{e(s.get("vazio") or "Sem novidade relevante.")}</p>'
        for n in its:
            chk = '<span class="chk">CHECAR</span>' if n.get("checar") else ""
            imp = f'<p class="imp"><b>Por que importa</b>{e(n["importa"])}</p>' if n.get("importa") else ""
            src = f'<a class="src" href="{e(n.get("link"))}">{e(n.get("fonte"))} ↗</a>' if n.get("link") else (f'<span class="src">{e(n.get("fonte"))}</span>' if n.get("fonte") else "")
            dt = f' · {e(n.get("data"))}' if n.get("data") else ""
            if dt and src: src = src.replace(" ↗</", dt + " ↗</")
            h += f'<article class="nw"><h3>{e(n.get("manchete"))}{chk}</h3><p>{e(n.get("texto"))}</p>{imp}{src}</article>'
    elif t == "tabela":
        dest = set(s.get("destaque", []))
        h += '<table><tr>' + "".join(f"<th>{e(c)}</th>" for c in s.get("colunas", [])) + "</tr>"
        for i, l in enumerate(s.get("linhas", [])):
            h += f'<tr class="{"hl" if i in dest else ""}">' + "".join(f"<td>{cel(c)}</td>" for c in l) + "</tr>"
        h += "</table>"
        if s.get("nota"): h += f'<p class="nota">{e(s["nota"])}</p>'
    elif t == "ideias":
        h += '<div class="ideias">' + "".join(f'<div class="idea"><span>{e(i.get("rotulo"))}</span><b>{e(i.get("titulo"))}</b><p>{e(i.get("texto"))}</p></div>' for i in s.get("itens", [])) + "</div>"
    elif t in ("dica", "caixa"):
        h += f'<div class="dica {"alerta" if s.get("estilo") == "alerta" else ""}"><span>{e(s.get("rotulo"))}</span><p>{e(s.get("texto"))}</p></div>'
    elif t == "lista":
        h += '<div class="vazio lst"><ul>' + "".join(f"<li>{e(x)}</li>" for x in s.get("itens", [])) + "</ul></div>"
    elif t == "partes":
        for pt in s.get("partes", []):
            h += f'<h3 class="sub3">{e(pt.get("subtitulo"))}</h3>' + corpo(pt, C)
    else:
        h += f'<p class="vazio">{e(s.get("texto"))}</p>'
    return h

def sec(k, s, C):
    return f'<section><p class="eb">{e(s.get("eyebrow") or f"Seção {k:02d}")}</p><h2>{e(s.get("titulo"))}</h2>' + corpo(s, C) + "</section>"

def montar(d):
    C = dict(BASE, **(d.get("tema") or {}))
    resumo = "".join(f"<li>{e(x)}</li>" for x in d.get("resumo", []))
    res = f'<div class="res"><p class="eb">Em 30 segundos</p><ul>{resumo}</ul></div>' if resumo else ""
    secs = "".join(sec(k, s, C) for k, s in enumerate(d.get("secoes", []), 1))
    fontes = ", ".join(f'<a href="{e(f.get("link"))}">{e(f.get("nome"))}</a>' for f in d.get("fontes", []))
    return f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}} html{{background:{C['bg']}}}
body{{font-family:Poppins,sans-serif;color:{C['txt']};width:720px;padding:40px 40px 34px;font-size:15px;line-height:1.55;
 background:radial-gradient(circle at 100% 0,{C['pri']}33,transparent 340px),{C['bg']}}}
a{{color:{C['pri2']};text-decoration:none}}
.top{{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:{C['mut2']}}}
.top b{{color:{C['txt']};font-size:15px}} .top .gb span{{color:#2E6AEA;font-weight:700}} .top .gb{{font-weight:700;color:{C['mut']}}}
.eb{{color:{C['pri2']};font-size:11px;font-weight:600;letter-spacing:2px;text-transform:uppercase;margin-bottom:6px}}
header{{margin:30px 0 24px}} h1{{font-size:36px;line-height:1.1;font-weight:700;letter-spacing:-.5px}}
.sub{{color:{C['mut']};margin-top:8px;font-size:14px}}
.res{{background:{C['card']};border-top:3px solid {C['acc']};border-radius:12px;padding:18px 22px;margin-bottom:32px}}
.res li{{list-style:none;padding-left:18px;position:relative;margin:6px 0}}
.res li::before{{content:"";position:absolute;left:0;top:.62em;width:8px;height:8px;border-radius:2px;background:{C['acc']}}}
section{{margin-bottom:32px}} h2{{font-size:23px;font-weight:700;margin-bottom:14px;letter-spacing:-.3px}}
.nw{{background:{C['card']};border-radius:12px;padding:15px 18px;margin-bottom:10px;border-left:3px solid {C['pri']}}}
.nw h3{{font-size:16px;font-weight:600;line-height:1.35;margin-bottom:5px}} .nw p{{color:{C['mut']};font-size:14px}}
.imp{{margin-top:8px;color:{C['txt']}!important;font-size:13.5px!important}}
.imp b{{display:block;color:{C['acc']};font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase}}
.src{{display:inline-block;margin-top:8px;font-size:12px;font-weight:600;color:{C['pri2']}}}
.chk{{display:inline-block;margin-left:8px;font-size:10px;letter-spacing:1px;padding:2px 7px;border-radius:5px;background:{C['alerta']};color:#1a1a1a;font-weight:700;vertical-align:2px}}
.vazio{{color:{C['mut2']};font-style:italic;background:{C['card']};border-radius:12px;padding:14px 18px}}
table{{width:100%;border-collapse:separate;border-spacing:0;border-radius:12px;overflow:hidden;font-size:13.5px}}
th{{background:{C['thead']};color:#fff;text-align:left;padding:9px 12px;font-weight:600;font-size:12px;letter-spacing:.5px}}
td{{background:{C['card']};padding:10px 12px;border-top:1px solid {C['line']};color:{C['mut']}}}
tr.hl td{{color:{C['txt']};background:linear-gradient({C['acc']}24,{C['acc']}24),{C['card']};font-weight:500}} tr.hl td:first-child{{box-shadow:inset 3px 0 {C['acc']}}}
.nota{{font-size:12px;color:{C['mut2']};margin-top:8px}}
.ideias{{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}}
.idea{{background:{C['card']};border-radius:12px;padding:14px;border-top:3px solid {C['acc']}}}
.idea span{{display:block;color:{C['acc']};font-size:10.5px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase}}
.idea b{{display:block;font-size:14px;margin:3px 0 4px}} .idea p{{color:{C['mut']};font-size:13px;line-height:1.45}} .idea p:empty{{display:none}}
.dica{{background:{C['card']};border-radius:12px;padding:16px 18px;display:flex;gap:14px;align-items:center}}
.dica span{{flex:none;background:{C['acc']};color:{C['bg']};font-weight:700;font-size:11px;letter-spacing:1px;text-transform:uppercase;padding:6px 10px;border-radius:8px}}
.dica p{{font-size:14px}}
.sub3{{font-size:15px;font-weight:600;color:{C['acc']};margin:18px 0 10px;letter-spacing:.3px}} .sub3:first-of-type{{margin-top:0}}
.dica.alerta span{{background:{C['alerta']};color:#1a1a1a}} .lst ul{{padding-left:18px;font-style:normal;color:{C['mut']}}}
.prep{{color:{C['mut2']};font-size:12px;margin-top:6px}}
footer{{border-top:1px solid {C['line']};padding-top:14px;color:{C['mut2']};font-size:11.5px}} footer p+p{{margin-top:6px}}
</style></head><body>
<div class="top"><div><b>{e(d.get('marca'))}</b></div><div class="gb">orientação <span>gbo</span>criativo</div></div>
<header><p class="eb">{e(d.get('tipo','Radar'))}</p><h1>{e(d.get('data'))}</h1>{f'<p class="sub">{e(d["sub"])}</p>' if d.get('sub') else ''}<p class="prep">Preparado para {e(d.get('marca'))} · orientação gbocriativo{(' · ' + e(d['data_pesquisa'])) if d.get('data_pesquisa') else ''}</p></header>
{res}{secs}
<footer><p><b style="color:{C['mut']}">Fontes:</b> {fontes}</p><p>Itens marcados com CHECAR ainda precisam de confirmação.</p></footer>
</body></html>"""

async def pdf(h, out):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 720, "height": 1000})
        await pg.set_content(h, wait_until="load"); await pg.evaluate("document.fonts.ready")
        hh = await pg.evaluate("Math.ceil(document.documentElement.scrollHeight)")
        hh = min(hh + 2, 19000)  # limite de altura de página do PDF; acima disso o Chrome quebra em páginas
        await pg.pdf(path=out, width="720px", height=f"{hh}px", print_background=True, margin={"top":"0","bottom":"0","left":"0","right":"0"})
        await b.close()

if __name__ == "__main__":
    d = json.load(open(sys.argv[1], encoding="utf-8")); h = montar(d)
    open(sys.argv[2].rsplit(".",1)[0] + ".html", "w", encoding="utf-8").write(h)
    asyncio.run(pdf(h, sys.argv[2])); print("ok", sys.argv[2])
