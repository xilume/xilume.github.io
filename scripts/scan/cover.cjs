/* The standard pictures of a product, from its .glb.
     node scripts/scan/cover.cjs --out DIR FILE.glb [FILE.glb ...]          files, or folders with .glb files in them
   writes  <slug>.webp        1000 x 1000, the cover
           <slug>-s.webp      500 x 500, the same
           <slug>-turn.webp   3000 x 2000, once around: 24 views of 500 x 500 in 6 columns and 4 rows.
                              View k (0 to 23) is in column k % 6, row floor(k / 6). View 0 is the cover. From one view to the next the tool turns
                              by 15 degrees, its front moves to the right, so pulling to the right counts up.
                              In CSS: background-size: 600% 400%; background-position: (k % 6) * 20%  floor(k / 6) * 33.3333%;
     --only cover | turn      one of the two
     --samples 1024           rays for every pixel of the cover; the 24 views get a quarter of it
     --png                    the cover as .png as well, for looking closely
   The .glb: metres, y up, the origin in the middle of the sheet, the long side of the sheet along x, the paper in y = 0.
   Every product has the same camera and the same light, so sizes can be compared. A tool that would leave the picture while it is turned
   (longer than about 36 cm) is seen from a little farther away in the 24 views, not on the cover.
   Needs Chrome, and playwright-core and sharp in NODE_PATH. */
const fs = require('fs'), path = require('path');
const { open, options } = require('./serve.cjs');

(async () => {
  const sharp = require('sharp'), o = options(process.argv.slice(2), ['png', 'help']), out = path.resolve(o.out || '.');
  const files = o._.flatMap((f) => (fs.statSync(f).isDirectory() ? fs.readdirSync(f).filter((n) => n.endsWith('.glb')).map((n) => path.join(f, n)) : [f])).map((f) => path.resolve(f));
  if (!files.length || !o.out || o.help) { console.error('node scripts/scan/cover.cjs --out DIR FILE.glb [FILE.glb ...] [--only cover|turn] [--samples 1024] [--png]'); process.exit(2); }
  fs.mkdirSync(out, { recursive: true });
  const work = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cover-')), samples = +o.samples || 1024; let bad = 0;
  const { page, close } = await open({ script: '/scripts/scan/cover.mjs', save: work, read: work, ready: 'window.cover' });
  page.setDefaultTimeout(0);
  try {
    for (const f of files) {
      const slug = path.basename(f, '.glb'), t0 = Date.now(), kb = (n) => Math.round(fs.statSync(path.join(out, n)).size / 1024), made = [];
      try {
        fs.copyFileSync(f, path.join(work, 'model.glb'));
        const m = await page.evaluate((u) => window.cover.start(u), '/read/model.glb?' + Date.now());
        if (o.only !== 'turn') {
          await page.evaluate((q) => window.cover.cover('cover.png', q), { size: 1000, samples });
          const p = fs.readFileSync(path.join(work, 'cover.png')); if (o.png) fs.writeFileSync(path.join(out, slug + '.png'), p);
          await sharp(p).webp({ quality: 90, effort: 6, smartSubsample: true }).toFile(path.join(out, slug + '.webp'));
          await sharp(p).resize(500, 500, { kernel: 'lanczos3' }).webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(path.join(out, slug + '-s.webp')); made.push(`${kb(slug + '.webp')} KB`, `${kb(slug + '-s.webp')} KB`);
        }
        if (o.only !== 'cover') {
          const far = await page.evaluate((q) => window.cover.turn('turn.png', q), { samples: Math.max(16, samples >> 2) });
          await sharp(fs.readFileSync(path.join(work, 'turn.png'))).webp({ quality: 82, effort: 5, smartSubsample: true }).toFile(path.join(out, slug + '-turn.webp')); made.push(`${kb(slug + '-turn.webp')} KB${far > 1 ? ` (from ${far} times as far)` : ''}`);
        }
        console.log(`${slug.padEnd(16)} ${m.size.join(' x ')} mm (x, height, z), ${m.triangles} triangles; ${made.join(', ')}; ${((Date.now() - t0) / 1000).toFixed(1)} s${m.warn.length ? '  NOTE: ' + m.warn.join('; ') : ''}`);
      } catch (e) { bad++; console.error(`${slug}: ${e.message.split('\n')[0]}`); }
    }
  } finally { await close(); fs.rmSync(work, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
