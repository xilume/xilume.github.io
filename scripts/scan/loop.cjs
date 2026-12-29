/* The short film of the scan page, made from the example film: 264 x 468, 15 pictures a second, below 200 kB.
     node scripts/scan/loop.cjs --out DIR
   DIR gets loop.mp4. Look at it, then put it into images/toolplace/scan/. A new example film needs a new short film, a new poster (loop.webp)
   and new angles of the phone (PATH in scripts/toolplace/scan.py).
   Needs Chrome, and playwright-core in NODE_PATH. */
const fs = require('fs'), path = require('path');
const { open, options } = require('./serve.cjs');

(async () => {
  const a = options(process.argv.slice(2));
  if (!a.out) { console.log('node scripts/scan/loop.cjs --out DIR'); process.exit(1); }
  const out = path.resolve(a.out); fs.mkdirSync(out, { recursive: true });
  const { page, close } = await open({ html: '<!doctype html><meta charset="utf-8"><title>loop</title>', save: out });
  try {
    const said = await page.evaluate(async () => {
      const W = 264, H = 468, FPS = 15, LIMIT = 195e3, { mux } = await import('/scripts/scan/mp4.mjs');
      const film = document.createElement('video'); film.muted = true; film.preload = 'auto';
      await new Promise((yes, no) => { film.oncanplaythrough = yes; film.onerror = () => no(new Error('the example film does not open')); film.src = '/images/toolplace/scan/example.mp4'; });
      const count = Math.round(film.duration * FPS), pictures = [];
      for (let i = 0; i < count; i++) {
        /* the middle of a picture, never its edge: at an edge the browser may still show the one before */
        await new Promise((yes) => { film.onseeked = yes; film.currentTime = (i + 0.25) / FPS; });
        const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { alpha: false, willReadFrequently: true });
        g.imageSmoothingQuality = 'high'; g.drawImage(film, 0, 0, W, H);
        const px = g.getImageData(0, 0, W, H).data; let sum = 0; for (let k = 0; k < px.length; k += 404) sum += px[k];
        if (sum / (px.length / 404) < 40) throw new Error(`picture ${i} is black`);
        pictures.push(c);
      }
      for (let rate = 112e3; rate > 60e3; rate -= 3e3) {          /* the best quality that stays below the limit */
        const samples = []; let description = null, failed = null;
        const encoder = new VideoEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); if (m.decoderConfig && m.decoderConfig.description) { const x = m.decoderConfig.description; description = new Uint8Array(x instanceof ArrayBuffer ? x : x.buffer); } samples.push({ data: d, key: c.type === 'key', pts: Math.round(c.timestamp / 1e6 * FPS) * 1000, duration: 1000 }); }, error: (e) => { failed = e; } });
        encoder.configure({ codec: 'avc1.640015', width: W, height: H, bitrate: rate, framerate: FPS, latencyMode: 'quality', bitrateMode: 'variable', avc: { format: 'avc' } });
        /* the film goes in twice and the second round is kept: an encoder begins with poor pictures until it has found its measure */
        for (let i = 0; i < count * 2; i++) { const v = new VideoFrame(pictures[i % count], { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); encoder.encode(v, { keyFrame: i % count % 75 === 0 }); v.close(); }
        await encoder.flush(); encoder.close(); if (failed) throw failed;
        samples.splice(0, count); samples.forEach((x) => { x.pts -= count * 1000; });
        const file = mux({ codec: 'avc1', width: W, height: H, timescale: FPS * 1000, description, samples });
        if (file.size < LIMIT) { await fetch('/save/loop.mp4', { method: 'POST', body: file }); return `${count} pictures, ${file.size} bytes, ${rate / 1000} kbit/s asked for, first picture ${samples[0].data.length} bytes`; }
      }
      throw new Error('no quality stays below the limit');
    });
    console.log(`${said}\n${path.join(out, 'loop.mp4')}`);
  } finally { await close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
