/* Draws the pictures of ToolPlace: the tools as they look and as points, line drawings with sizes, open briefs, arms, the manual.
   node scripts/render/render.cjs [filter]          filter: a regular expression on the picture's name, for example "^knife-"
   node scripts/render/render.cjs --out some/dir    into another folder, to compare before replacing anything
   Needs Chrome with a graphics card, and playwright-core and sharp in NODE_PATH. The list is pictures.cjs. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const sharp = require('sharp');
const root = path.dirname(path.dirname(__dirname)), args = process.argv.slice(2);
const at = args.indexOf('--out'), out = path.resolve(at < 0 ? path.join(root, 'images', 'toolplace') : args.splice(at, 2)[1]), only = args[0] ? new RegExp(args[0]) : null;
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css', '.woff2': 'font/woff2' };
const STUDIO = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222"><script src="/toolif/shapes.js"></script><script src="/toolif/tools.js"></script><script type="module" src="/scripts/render/studio.mjs"></script>';
const server = http.createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p === '/') { s.writeHead(200, { 'Content-Type': 'text/html' }); return s.end(STUDIO); }
  const file = path.join(root, p);
  if (!file.startsWith(root + path.sep)) { s.writeHead(403); return s.end(); }
  fs.readFile(file, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  /* without a filter only pictures that the site has are drawn again: the list also keeps the jobs of pictures that were taken off the pages */
  const jobs = require('./pictures.cjs').filter((j) => (only ? only.test(j.name) : fs.existsSync(path.join(root, 'images', 'toolplace', `${j.name}.webp`))));
  fs.mkdirSync(out, { recursive: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME, channel: process.env.CHROME ? undefined : 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--force-color-profile=srgb'].concat(process.platform === 'win32' ? ['--use-angle=d3d11'] : []) });
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on('pageerror', (e) => console.error('page:', e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction('window.lab && window.lab.ready', null, { timeout: 20000 });
  for (const j of jobs) {
    let image = sharp(Buffer.from(await page.evaluate(([fn, spec]) => window.lab[fn](spec), [j.fn, j.spec]), 'base64')), place = '';
    if (j.crop) image = sharp(await image.extract(j.crop).toBuffer());          /* a picture whose middle is not where the lens points */
    if (j.trim) {
      const cut = await image.trim({ threshold: 2 }).toBuffer({ resolveWithObject: true });
      image = sharp(cut.data);
      if (j.spec.W) place = `at ${-cut.info.trimOffsetLeft},${-cut.info.trimOffsetTop} of ${j.spec.W}x${j.spec.H}`;
    }
    if (j.width) image = image.resize({ width: j.width, kernel: 'lanczos3' });
    if (j.finish) image = await j.finish(image, sharp);
    const info = await image.webp({ quality: j.quality, alphaQuality: j.alpha || 92, effort: 5 }).toFile(path.join(out, `${j.name}.webp`));
    console.log(`${j.name}.webp`, `${info.width}x${info.height}`, `${Math.round(info.size / 1024)} KB`, place);
  }
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
