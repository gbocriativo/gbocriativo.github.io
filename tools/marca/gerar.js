// Marca "duas metades" (31/12/2026): gera os ícones do app e do site e o pacote para redes.
// Uso: NODE_PATH=$(npm root -g) node tools/marca/gerar.js <pasta do pacote>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../..'), K = process.argv[2];
const G = 'M246 146V362Q246 430 178 430H124Q112 430 112 418V386Q112 374 124 374H170Q190 374 190 354V349A103 103 0 0 1 246 146Z', B = 'M266 352V94Q266 82 278 82H310Q322 82 322 94V149A103 103 0 0 1 266 352Z';
const s = (g, b) => `<path fill="${g}" d="${G}"/><path fill="${b}" d="${B}"/>`, cx = 255.65;
const fundo = (e, r) => `<defs><linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3b82f6"/><stop offset="1" stop-color="#1746a8"/></linearGradient></defs><rect width="512" height="512" rx="${r}" fill="url(#f)"/><g transform="translate(256 256) scale(${e}) translate(${-cx} -256)">${s('#fff', '#b4d0ff')}</g>`;
// ícone recortado pelo Android: a borda é da cor do fundo da tela de carregamento (manifest), para o quadrado sumir nela
const brilho = e => `<defs><radialGradient id="b" gradientUnits="userSpaceOnUse" cx="256" cy="246" r="205"><stop stop-color="#3a80f2"/><stop offset=".45" stop-color="#2f6fe0"/><stop offset="1" stop-color="#1d52bc"/></radialGradient></defs><rect width="512" height="512" fill="#1d52bc"/><rect width="512" height="512" fill="url(#b)"/><g transform="translate(256 256) scale(${e}) translate(${-cx} -256)">${s('#fff', '#b4d0ff')}</g>`;
const solto = (g, b) => `<g transform="translate(${256 - cx} 0)">${s(g, b)}</g>`;
const svg = (c, vb) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb || '0 0 512 512'}">${c}</svg>`;
fs.writeFileSync(__dirname + '/simbolo-azul.svg', svg(s('#3b82f6', '#1746a8'), '112 82 288 348')); fs.writeFileSync(__dirname + '/simbolo-branco.svg', svg(s('#fff', '#b4d0ff'), '112 82 288 348')); fs.writeFileSync(__dirname + '/icone.svg', svg(fundo(1, 116)));
const ft = fs.readFileSync(R + '/app/vendor/fonts/outfit-nome.woff2').toString('base64');
const nome = (a, b, g, h) => `<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${ft})}</style><div id="n" style="display:inline-flex;align-items:center;gap:52px;padding:40px"><div style="height:230px;width:190px">${svg(s(g, h), '112 82 288 348')}</div><span style="font:700 220px/1.25 N;letter-spacing:-.025em;color:${a}">gbo<span style="color:${b}">criativo</span></span></div>`;
(async () => {
  const br = await chromium.launch(), p = await br.newPage();
  const ic = async (f, px, c) => { await p.setViewportSize({ width: px, height: px }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>` + svg(c)); await p.screenshot({ path: f, omitBackground: true }); };
  const A = R + '/app/icons/', q = fundo(1, 116), cheio = fundo(1, 0);
  await ic(A + 'gb3-192.png', 192, q); await ic(A + 'gb3-512.png', 512, q); await ic(A + 'gb4-maskable-512.png', 512, brilho(.92)); await ic(A + 'gb4-maskable-1024.png', 1024, brilho(.92)); await ic(A + 'gb3-mono-512.png', 512, `<g transform="translate(256 256) scale(.92) translate(-256 -256)">${solto('#fff', '#fff')}</g>`);
  await ic(A + 'gb3-apple.png', 180, cheio); await ic(A + 'gb3-32.png', 32, fundo(1.08, 104)); await ic(A + 'gb3-aviso-96.png', 96, solto('#fff', '#fff'));
  await ic(R + '/apple-touch-icon.png', 180, cheio); await ic(R + '/icon-512.png', 512, q); await ic(R + '/favicon-32.png', 32, fundo(1.08, 104));
  if (K) {
    fs.mkdirSync(K, { recursive: true }); await ic(K + '/perfil-instagram.png', 1080, fundo(.86, 0)); await ic(K + '/icone.png', 1024, q); await ic(K + '/simbolo-azul.png', 1024, solto('#3b82f6', '#1746a8')); await ic(K + '/simbolo-branco.png', 1024, solto('#fff', '#b4d0ff')); await ic(K + '/icone-escuro.png', 1024, `<rect width="512" height="512" rx="116" fill="#0e0e0c"/>` + solto('#3b82f6', '#fff'));
    await p.setViewportSize({ width: 1700, height: 420 });
    for (const [f, ...c] of [['logo-fundo-claro', '#14140f', '#3b82f6', '#3b82f6', '#1746a8'], ['logo-fundo-escuro', '#f4f2ea', '#3b82f6', '#3b82f6', '#fff'], ['logo-branco', '#fff', '#fff', '#fff', '#b4d0ff']]) { await p.setContent('<body style="margin:0">' + nome(...c)); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150); await p.locator('#n').screenshot({ path: `${K}/${f}.png`, omitBackground: true }); }
  }
  // imagem de compartilhamento: troca só a área do logo
  const og = fs.readFileSync(R + '/og-image.png').toString('base64'); await p.setViewportSize({ width: 1200, height: 630 });
  await p.setContent(`<style>*{margin:0}@font-face{font-family:N;src:url(data:font/woff2;base64,${ft})}</style><body style="position:relative"><img src="data:image/png;base64,${og}"><div style="position:absolute;left:0;top:40px;width:520px;height:96px;background:#0e0e0c"></div><div style="position:absolute;left:72px;top:48px;width:76px;height:76px">${svg(q)}</div><div style="position:absolute;left:166px;top:56px;font:700 46px/58px N;letter-spacing:-.025em;color:#f4f2ea">gbo<span style="color:#3b82f6">criativo</span></div>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150); await p.screenshot({ path: R + '/og-image.png' }); await br.close();
})();
