/* Draws the share pictures (1200 x 630) that chat apps and search engines show for a link, in English and Chinese.
   node scripts/render/share.cjs [name-filter ...]
   Needs Chrome, and playwright-core in NODE_PATH. The list is share.json next to this file; every tool of the catalogue gets one by itself,
   images/toolplace/share/<slug>.jpg, with its cover from images/toolplace/tools/. */
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright-core');
const ARMS = require('../../toolplace/arm-draw.js');
const root = path.dirname(path.dirname(__dirname)), args = process.argv.slice(2);
const only = args.length ? new RegExp(args.join('|')) : null;
const COVER = (slug) => `/images/toolplace/tools/${slug}.webp`;
const T = (n) => '/images/toolplace/' + n + '.webp';

const ART = {
  /* the shop: product pictures, tightly set, running out of the picture on the right */
  shop: (a) => `<div class="shelf">${a.items.map((slug) => `<img src="${COVER(slug)}">`).join('')}</div>`,
  /* the library of robot arms: the drawings that the library itself uses */
  arms: () => `<div class="shelf">${[['cobot', 6, 900, 5], ['industrial', 6, 1600, 20], ['delta', 4, 1100, 3], ['scara', 4, 600, 6], ['desktop', 6, 500, 1], ['palletizer', 4, 2400, 120], ['dual', 14, 900, 5], ['cobot', 7, 1100, 7], ['industrial', 6, 900, 7]]
    .map(([kind, axes, reach_mm, payload_kg]) => `<div>${ARMS.draw({ kind, axes, reach_mm, payload_kg }, { mode: 'card', w: 218, h: 190, scale: 'fit' })}</div>`).join('')}</div>`,
  /* one product: its cover fills the right half */
  tool: (a) => `<img class="half" src="${COVER(a.slug)}">`,
  /* any picture that fills the right half */
  half: (a) => `<img class="half" src="${a.src}" style="${a.style || ''}">`,
  /* one tool on the arm */
  poster: (a) => `<img class="poster" src="${T(a.key + '-poster')}" style="height:${a.h}px;right:${a.right}px;top:${a.top}px">`,
  /* arm, Basalt and tool pulled apart along one line, as on the Company page */
  stack: (a) => `<div class="stack" style="left:${a.left}px;top:${a.top}px;--w:${a.w}px"><img class="s-arm" src="${T('stack-arm-night')}"><img class="s-base" src="${T('stack-base-night')}"><img class="s-tool" src="${T('stack-tool-night')}"><i class="l1"></i><i class="l2"></i></div>`,
  /* a tool and the first lines of the card that it stores */
  card: (a) => ART.poster(a) + `<dl class="card">${a.lines.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`,
  /* any other picture, placed by hand */
  image: (a) => `<img class="image" src="${a.src}" style="${a.style}">`
};

const page = (p, lang) => `<!doctype html><html lang="${lang === 'zh' ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><link rel="stylesheet" href="/xl.css"><style>
  html, body { margin: 0; } body.xl { position: relative; width: 1200px; height: 630px; overflow: hidden; isolation: isolate; }
  .glow { position: absolute; inset: 0; z-index: -2; background: radial-gradient(${p.glow || '46% 74% at 74% 30%'}, rgba(24, 58, 130, .5), rgba(10, 26, 64, 0) 74%); }
  .mark { position: absolute; left: 60px; top: 44px; width: 176px; height: auto; }
  .copy { position: absolute; left: 64px; bottom: 58px; width: ${p.width || 620}px; }
  .copy small { display: block; margin-bottom: 14px; font-size: 27px; font-weight: 520; color: var(--mist); }
  .copy h1 { margin: 0 0 0 -.04em; font-size: ${p.size || 92}px; line-height: .98; font-weight: 640; font-stretch: 118%; letter-spacing: -.04em; text-wrap: balance; }
  .copy p { margin: 24px 0 0; font-size: 31px; line-height: 1.36; color: #b8c3d6; text-wrap: pretty; }
  :lang(zh) .copy, :lang(zh) .copy :is(small, h1, p) { font-family: "Hubot Sans", "Noto Sans SC", sans-serif; }
  :lang(zh) .copy h1.cjk { line-height: 1.12; letter-spacing: 0; font-weight: 700; }
  .half { position: absolute; z-index: -1; right: 0; top: 0; width: 630px; height: 630px; object-fit: cover; background: #dfe1e7; }
  .shelf { position: absolute; z-index: -1; left: 560px; top: -26px; display: grid; grid-template-columns: repeat(3, 218px); gap: 12px; }
  .shelf img { display: block; width: 218px; height: 218px; border-radius: 12px; background: #dfe1e7; }
  .shelf div { display: grid; place-items: center; width: 218px; height: 218px; border-radius: 12px; background: #fff; }
  .poster { position: absolute; z-index: -1; width: auto; max-width: none; -webkit-mask-image: linear-gradient(to bottom, transparent, #000 20%); }
  .image { position: absolute; z-index: -1; max-width: none; }
  .stack { position: absolute; z-index: -1; width: var(--w); height: calc(var(--w) * .2389); }
  .stack img { position: absolute; max-width: none; }
  .s-arm { left: 0; top: 3.372%; width: 34.472%; } .s-base { left: 33.944%; top: 18.605%; width: 10.944%; } .s-tool { left: 48.25%; top: 27.441%; width: 46.944%; }
  .stack i { position: absolute; height: 2px; background: var(--contact); transform: rotate(7.5deg); transform-origin: 0 50%; }
  .stack .l1 { left: 30.72%; top: 37.677%; width: 7.2%; } .stack .l2 { left: 41.22%; top: 43.491%; width: 10.45%; }
  .card { position: absolute; right: 64px; bottom: 58px; width: 556px; box-sizing: border-box; margin: 0; padding: 20px 26px; display: grid; grid-template-columns: 74px 1fr; gap: 12px 0; border: 1px solid rgba(157, 180, 232, .3); border-radius: 14px; background: #081226; font-family: "Monaspace Neon", "JetBrains Mono", Consolas, monospace; font-size: 17px; line-height: 1.42; }
  .card dt { color: #8fa0bf; } .card dd { margin: 0; color: #eef2f8; }
</style></head><body class="xl"><div class="glow"></div>${ART[p.art.kind](p.art)}
<img class="mark" src="/images/xilume-official-wordmark.webp"><div class="copy">${p.over ? `<small>${p.over[lang]}</small>` : ''}<h1${/[^\u0000-\u00ff]/.test(p.title[lang]) ? ' class="cjk"' : ''}>${p.title[lang]}</h1>${p.line ? `<p>${p.line[lang]}</p>` : ''}</div></body></html>`;

(async () => {
  const shop = JSON.parse(fs.readFileSync(path.join(root, 'scripts/toolplace/catalog.json'), 'utf8'));
  const made = path.join(root, 'scripts/toolplace/designs'), plain = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)]));          /* tools by other makers: a folder each, and their words stay text */
  for (const slug of fs.existsSync(made) ? fs.readdirSync(made) : []) { const file = path.join(made, slug, 'page.json'); if (fs.existsSync(file)) { const p = JSON.parse(fs.readFileSync(file, 'utf8')); shop.tools.push({ slug, name: plain(p.name), does: plain(p.does) }); } }
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, 'share.json'), 'utf8'))
    .concat(shop.tools.map((t) => ({ file: `images/toolplace/share/${t.slug}.jpg`, size: 70, width: 470, glow: '60% 60% at 0% 100%', art: { kind: 'tool', slug: t.slug }, over: { en: 'ToolPlace', zh: 'ToolPlace' }, title: t.name, line: t.does })))
    .filter((p) => !only || only.test(p.file));
  const kinds = { '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  const server = http.createServer((ask, give) => {
    const file = path.join(root, path.normalize(decodeURIComponent(ask.url.split('?')[0])));
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { give.writeHead(404); return give.end(); }
    give.writeHead(200, { 'content-type': kinds[path.extname(file)] || 'text/plain' }); give.end(fs.readFileSync(file));
  });
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb'] });
  try {
    const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    for (const p of list) for (const lang of ['en', 'zh']) {
      await tab.goto(base + '/robots.txt');
      await tab.setContent(page(p, lang), { waitUntil: 'networkidle' });
      await tab.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode()));
        /* a long word gets smaller letters, it never runs into the picture */
        const h = document.querySelector('h1'); for (let s = parseFloat(getComputedStyle(h).fontSize); h.scrollWidth > h.clientWidth && s > 40; s -= 2) h.style.fontSize = s - 2 + 'px'; });
      const file = path.join(root, p.file.replace(/\.jpg$/, (lang === 'zh' ? '-zh' : '') + '.jpg'));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await tab.screenshot({ path: file, type: 'jpeg', quality: 88 });
      console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024) + ' KB');
    }
  } finally { await browser.close(); server.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
