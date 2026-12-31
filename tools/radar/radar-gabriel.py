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
  "tipo": "Radar diário",            # opcional; no domingo use "Resumo da semana"
  "sub": "...",                      # opcional; troca o subtítulo padrão
  "dia": {"clima": [{"rotulo": "Rio", "valor": "32°", "detalhe": "chuva à tarde"}], "transporte": "Trens da SuperVia normais..."},  # opcional, vai no topo
  "agenda": [{"quando": "Qua 17/12", "evento": "Copom decide a Selic"}],   # opcional (segunda-feira)
  "olho": {"titulo": "...", "texto": "..."},   # opcional, "Fique de olho" no fim
  # em cada notícia, opcional: "explica": "Entenda: ..." (explicação simples de um termo)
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
    if n.get("explica"):
        imp += f'<p class="exp">{e(n.get("explica"))}</p>'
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
    dia = d.get("dia") or {}
    topo = ""
    if dia.get("clima") or dia.get("transporte"):
        ch = "".join(f'<div class="ind cl"><span>{e(c.get("rotulo"))}</span><b>{e(c.get("valor"))}</b><i>{e(c.get("detalhe"))}</i></div>' for c in dia.get("clima", []))
        tr = f'<p class="trans"><b>Transporte</b>{e(dia.get("transporte"))}</p>' if dia.get("transporte") else ""
        topo = f'<section class="tema"><p class="eb">Antes de sair</p><h2>Clima e transporte</h2>' + (f'<div class="inds" style="margin-bottom:10px">{ch}</div>' if ch else "") + tr + "</section>"
    agenda = ""
    if d.get("agenda"):
        agenda = ('<section class="tema"><p class="eb">Para a semana</p><h2>Agenda da semana</h2><div class="ag">'
                  + "".join(f'<div><b>{e(a.get("quando"))}</b><span>{e(a.get("evento"))}</span></div>' for a in d["agenda"]) + "</div></section>")
    olho = ""
    if d.get("olho"):
        o = d["olho"]; olho = f'<section class="tema"><div class="pt"><p class="eb" style="color:{C["laranja"]}">Fique de olho</p><b>{e(o.get("titulo"))}</b><p>{e(o.get("texto"))}</p></div></section>'
    fontes = ", ".join(f'<a href="{e(f.get("link"))}">{e(f.get("nome"))}</a>' for f in d.get("fontes", []))
    return f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
@font-face{{font-family:"gbo nome";src:url(data:font/woff2;base64,d09GMgABAAAAAAUEABAAAAAACcQAAASpAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGjYbggAcVgZgP1NUQVQqAGwRCAqGVIUuATYCJAMwCxoABCAFg2IHIAwHG+oHQB4FbtODIamt1FV99ZTacHSMKH6M/dxDVFKF5kk0FOhEOqRCg0inJLEEX0pYKGMs95I8kypKBFUJCMawEzUSaHyN7fF4+veSDnCSicnkagCz1kPKD4Pz3M90kWLZYgMdWWRSJW22NxpoBdiAPi6Sq6/ogD7wx6MByo3qVZ4q5t8/SsEgrAONExGXJllZJknyRLIkqK4AQb9+DGxTXFgJtlesoQtsBch/grqU6brAHApKMGkmawVSFNA0eUOMpEga+igPWZ7wPBR5KJF3knkoldfS+aIvr5l5PNgnx5ME+Qb5TL7lC0C+5Aekyn2L35Ek45LSMrKjFjYASA9IhjspvgMmMQPiVyoFCw+93saqLxWyDMv4/Ggr2B5IoN1itQC2fKPUBTAVALdoUf/EPiAcgG7dOl78+4NxIl6uOeoHOwRYZUHavTcmIViEXSuUBoRAI1C99gagQQdMwsu8Kc8BMM4eznSTUFDh6Bh0S2AVKxYK+Z8FmZs5mZ6pmZLJ5L5/Uf4rQckDs8A0KKgDANAJ0MHXQa7loTGMjZhVzOx9nR3sedZlS7CNSMelLkddu4YGXr9uNfrqVR+Yc+VK9ejraOCmU5ajTmyAl40nq1BNNbKyjAFfNJ9a4AWCaTOxsp0qqLk7vblAZYXR9MpVuxIkEYnd4VV7rqRH+DUrrxLHdVTxkJcrV6q7YNm9nmrXlcbvWOPZaYW7vLNRh9DA/aJvL7wc6LMOqqjWCVkJm29BwsnQymnL5u+xMsnFHbIhd2JVZ9lgVRvjtePGV0pmQ5mdps3Le0vgDwro4kCaH3YpLIZfEugwkk7NYqjF1gRhfZgiN/sM7T/Y1ehq7D7tGaz20WUhscKUsymx/LJAWqSuRAI3aLS4NlPhbnQ1Dpb1J2w2k9Rm5/VeTEFA6O4v6Jkt0ufmiXW+31WY3BwkZlnsoA8ZcYiiDqcTvk+wVramJQTwl9IeCWRT07wsv6jkrMTYPh4qV1XfaScLRJ090ytfCBSZqZ0CYWqHIkPAFAfE8MN3dvmjnIYTr8f5+o5/Tfj9nu/rPeE1TP3MfFYQEvDAP+B9QMD9AP8L0NVf0IMv0ufmirTd+YWF3bNFuhBMD1AwivReQlGbrEmX2kyRW7yLn8LqY7WyrqnUXxhfr5t12ynoHNw/zFxvKhlkHAR/Z58uHT0l96VZ5FUlWFYO+kj93w/g5hsENTdrieHHyBa7tK/m7v8A77ef/gP8NtZYgRJk27BrgG4GFM5oXnsGUXoDkLt8sL3CdasA9zdjQn1guuUWlAkjLctn2QOxf2Y8FFoHUPuFgg9AwaBJOFDuRf2e4NSZAfdAiCpNK6im6IPqBpypjVzUhDk/qEnNYigV5rXAIZGvjS9SmnSdgABHoycdFQUlAwIjBoNGqKQkQyhhZCCnyjG7lA5HTUbCgJDNtlXi6OgRQigZGGjopYgWTUFlwRu1iSLB6RRdbyMVLg58JDFOFwO90DRFz95VpUs5GQWjDiwdWhRajBip5HRYCqllsZHwall/dapW6hBKSxBcDnkOp4NegxhRkkVhJGpSo9oXriGbS0jxcTpI4YDMMeYufkL/hz7yxgIA) format("woff2");font-weight:700;font-display:swap}}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{background:{C['bg']};}}
body{{font-family:Poppins,sans-serif;color:{C['txt']};width:720px;padding:44px 40px 36px;font-size:15px;line-height:1.55;
 background:radial-gradient(circle at 100% 0, rgba(46,106,234,.16), transparent 340px),{C['bg']};}}
a{{color:{C['azul2']};text-decoration:none}}
.logo{{display:flex;align-items:center;gap:8px;font:700 20px/1.2 "gbo nome",Poppins,sans-serif;letter-spacing:-.025em}} .logo svg{{height:28px;width:21px}} .logo span{{color:{C['azul']}}}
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
.exp{{margin-top:8px;font-size:13px;color:{C['mut']};background:{C['bg2']};border-radius:8px;padding:8px 10px}}
.cl i{{display:block;margin-left:0!important}} .trans{{background:{C['card']};border-radius:12px;padding:12px 16px;font-size:14px;color:{C['txt']}}}
.trans b{{display:block;color:{C['laranja']};font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase}}
.ag{{background:{C['card']};border-radius:12px;padding:6px 16px}} .ag div{{display:flex;gap:14px;padding:9px 0;border-top:1px solid {C['line']};font-size:14px}}
.ag div:first-child{{border-top:0}} .ag b{{flex:none;width:90px;color:{C['laranja']};font-weight:600}} .ag span{{color:{C['txt']}}}
footer{{border-top:1px solid {C['line']};padding-top:16px;color:{C['mut2']};font-size:11.5px}}
footer p+p{{margin-top:8px}}
</style></head><body>
<div class="logo"><svg class="lg-s" viewBox="112 82 257 348" aria-hidden="true"><path d="M246 146V362Q246 430 178 430H124Q112 430 112 418V386Q112 374 124 374H170Q190 374 190 354V349A103 103 0 0 1 246 146Z" fill="#3b82f6"/><path d="M266 352V94Q266 82 278 82H310Q322 82 322 94V149A103 103 0 0 1 266 352Z" fill="#fff"/></svg><b>gbo<span>criativo</span></b></div>
<header><p class="eb">{e(d.get('tipo') or 'Radar diário')}</p><h1>{e(d.get('data'))}</h1>
<p class="sub">{e(d.get('sub') or 'Economia, investimentos, imóveis, mundo, Rio, Nova Iguaçu, tecnologia, esporte, marketing e redes sociais, em cerca de 10 minutos.')}</p></header>
<div class="res"><p class="eb">Em 30 segundos</p><h2>O que mais importa hoje</h2><ul>{resumo}</ul></div>
{topo}{agenda}{temas}{olho}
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
