/* Draws the share pictures (1200 x 630) that chat apps and search engines show for a link, in English and Chinese.
   node scripts/render/share.cjs [name-filter] --base http://127.0.0.1:8000
   Needs a server on the repository root, Chrome, and playwright-core in NODE_PATH. The list is share.json next to this file. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const root = path.dirname(path.dirname(__dirname)), args = process.argv.slice(2);
const at = args.indexOf('--base'), base = at < 0 ? 'http://127.0.0.1:8000' : args.splice(at, 2)[1], only = args[0] ? new RegExp(args[0]) : null;
const LINE = { iron: [158, 130], torch: [372, 44], glue: [498, 44], driver: [624, 44], knife: [762, 44] };
const T = (n) => '/images/toolplace/' + n + '.webp';

const ART = {
  /* the five tools under one mount line, as on the first screen of ToolPlace */
  lineup: () => Object.entries(LINE).map(([k, [x, side]]) => `<div class="ht" style="--x:${x};--side:${side}"><img class="tool" src="${T(k + '-night')}"><img class="base" src="${T('basalt-night')}"><img class="wrist" src="${T('wrist-night')}"></div>`).join(''),
  /* one tool on the arm */
  poster: (a) => `<img class="poster" src="${T(a.key + '-poster')}" style="height:${a.h}px;right:${a.right}px;top:${a.top}px">`,
  /* one tool under the mount, half of it as the points a robot reads */
  points: (a) => `<div class="ht big" style="--x:0;--side:${a.side}"><img class="tool" src="${T(a.key + '-night')}"><img class="tool cloud" src="${T(a.key + '-points-night')}"><img class="base" src="${T('basalt-night')}"><img class="wrist" src="${T('wrist-night')}"></div>`,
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
  .ht { --k: 1.3px; position: absolute; z-index: -1; left: calc(var(--x) * var(--k) + 128px); top: calc(84 * var(--k)); width: calc(var(--side) * 2 * var(--k)); transform: translateX(-50%); }
  .ht .tool { width: 100%; margin-top: calc(-8 * var(--k)); }
  .ht .base, .ht .wrist { position: absolute; left: 50%; width: calc(88 * var(--k)); max-width: none; transform: translateX(-50%); }
  .ht .base { top: calc(-34.5 * var(--k)); }
  .ht .wrist { top: calc(-109.5 * var(--k)); -webkit-mask-image: linear-gradient(to bottom, transparent 26%, #000 92%); }
  .big { --k: 2.12px; left: 912px; top: 116px; }
  .big .tool { display: block; -webkit-mask-image: linear-gradient(to bottom, #000 46%, transparent 47%); }
  .big .cloud { position: absolute; top: 0; -webkit-mask-image: linear-gradient(to bottom, transparent 46%, #000 47%); }
  .poster { position: absolute; z-index: -1; width: auto; max-width: none; -webkit-mask-image: linear-gradient(to bottom, transparent, #000 20%); }
  .image { position: absolute; z-index: -1; max-width: none; }
</style></head><body class="xl"><div class="glow"></div>${ART[p.art.kind](p.art)}
<img class="mark" src="/images/xilume-official-wordmark.webp"><div class="copy">${p.over ? `<small>${p.over[lang]}</small>` : ''}<h1${/[^\u0000-\u00ff]/.test(p.title[lang]) ? ' class="cjk"' : ''}>${p.title[lang]}</h1>${p.line ? `<p>${p.line[lang]}</p>` : ''}</div></body></html>`;

(async () => {
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, 'share.json'), 'utf8')).filter((p) => !only || only.test(p.file));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb'] });
  try {
    const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    for (const p of list) for (const lang of ['en', 'zh']) {
      await tab.goto(base + '/robots.txt');
      await tab.setContent(page(p, lang), { waitUntil: 'networkidle' });
      await tab.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); });
      const file = path.join(root, p.file.replace(/\.jpg$/, (lang === 'zh' ? '-zh' : '') + '.jpg'));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await tab.screenshot({ path: file, type: 'jpeg', quality: 88 });
      console.log(path.basename(file), Math.round(fs.statSync(file).size / 1024) + ' KB');
    }
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
