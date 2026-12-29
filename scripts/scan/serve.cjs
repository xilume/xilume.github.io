/* A web server for this repository and a headless Chrome that draws with the graphics card. Shared by film.cjs, cover.cjs and export.cjs.
     const { open } = require('./serve.cjs');
     const { page, close } = await open({ script: '/scripts/scan/film.mjs', save: DIR, read: DIR, ready: 'window.film' });
   In the page:  POST /save/<name> writes a file below DIR,  POST /append/<name> adds to it,  GET /read/<name> reads one.
   Needs Chrome, and playwright-core in NODE_PATH. */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.dirname(path.dirname(__dirname));
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.webm': 'video/webm' };

function inside(dir, name) {
  if (!dir) return null;
  const f = path.resolve(dir, name);
  return f === dir || f.startsWith(path.resolve(dir) + path.sep) ? f : null;
}
function serve({ script, save, read, html }) {
  return http.createServer((q, s) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    const end = (code, type, body) => { s.writeHead(code, { 'Content-Type': type || 'text/plain', 'Cache-Control': 'no-store' }); s.end(body); };
    if (q.method === 'POST') {
      const m = /^\/(save|append)\/(.+)$/.exec(p), f = m && inside(save, m[2]);
      if (!f) return end(403);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      const w = fs.createWriteStream(f, { flags: m[1] === 'append' ? 'a' : 'w' });
      q.pipe(w); w.on('finish', () => end(204)); w.on('error', (e) => end(500, null, e.message));
      return;
    }
    if (p === '/') return end(200, 'text/html', html || `<!doctype html><meta charset="utf-8"><body style="margin:0"><script type="module" src="${script}"></script>`);
    if (p === '/favicon.ico') return end(204);
    const f = p.startsWith('/read/') ? inside(read || save, p.slice(6)) : inside(root, '.' + p);
    if (!f) return end(403);
    fs.stat(f, (e, st) => {
      if (e || !st.isFile()) return end(404);
      const type = TYPES[path.extname(f)] || 'application/octet-stream', r = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || '');
      if (r) {                                                            /* a video element asks for parts */
        const a = +r[1], b = r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1;
        s.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'no-store' });
        return fs.createReadStream(f, { start: a, end: b }).pipe(s);
      }
      s.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(s);
    });
  });
}
async function open(o) {
  const { chromium } = require('playwright-core');
  const server = serve(o);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--force-color-profile=srgb', ...(o.args || [])] });
  const page = await browser.newPage({ viewport: o.viewport || { width: 1280, height: 800 } });
  page.on('pageerror', (e) => console.error('page:', e.message));
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error') console.error('page:', t); else if (t.startsWith('>')) console.log(t.slice(1).trim()); });
  const url = `http://127.0.0.1:${server.address().port}/`;
  const close = async () => { await browser.close().catch(() => {}); server.close(); };
  try {
    await page.goto(url);
    if (o.ready) await page.waitForFunction(o.ready, null, { timeout: 30000 });
  } catch (e) { await close(); throw e; }
  return { page, browser, server, url, close };
}
/* --name value, --flag; the rest are plain words */
function options(argv, flags = []) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const [k, v] = a.slice(2).split('=');
    if (v !== undefined) o[k] = v; else if (flags.includes(k) || i + 1 >= argv.length || argv[i + 1].startsWith('--')) o[k] = true; else o[k] = argv[++i];
  }
  return o;
}
module.exports = { open, options, root };
