/* Pictures of models while they are being drawn: as on the cover, and three closer views.
   node scripts/scan/preview.cjs --out DIR slug [slug ...]        writes DIR/<slug>.jpg (2 x 2 views) and prints size and triangles
   Needs Chrome, and playwright-core and sharp in NODE_PATH. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core'), sharp = require('sharp');
const root = path.dirname(path.dirname(__dirname)), args = process.argv.slice(2), at = args.indexOf('--out'), out = path.resolve(args.splice(at, 2)[1]), N = 760;
const TYPES = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
const server = http.createServer((q, s) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') { s.writeHead(200, { 'Content-Type': 'text/html' }); return s.end('<!doctype html><meta charset="utf-8"><script type="module" src="/scripts/scan/room.mjs"></script>'); }
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep)) { s.writeHead(403); return s.end(); }
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--force-color-profile=srgb'] });
  const p = await b.newPage();
  p.on('pageerror', (e) => console.error('page:', e.message)); p.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
  await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction('window.room && window.room.ready', null, { timeout: 20000 });
  let bad = 0;
  for (const slug of args) {
    try {
      const v = await p.evaluate(([s, n]) => window.room.views(s, n), [slug, N]);
      const parts = v.out.map((d, i) => ({ input: Buffer.from(d.split(',')[1], 'base64'), left: (i % 2) * (N + 8), top: Math.floor(i / 2) * (N + 8) }));
      await sharp({ create: { width: 2 * N + 8, height: 2 * N + 8, channels: 3, background: '#fff' } }).composite(parts).jpeg({ quality: 88 }).toFile(path.join(out, `${slug}.jpg`));
      console.log(`${slug}: ${v.size.join(' x ')} mm on the sheet (x, height, z), ${Math.round(v.triangles)} triangles`);
    } catch (e) { bad++; console.error(`${slug}: ${e.message.split('\n')[0]}`); }
  }
  await b.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });