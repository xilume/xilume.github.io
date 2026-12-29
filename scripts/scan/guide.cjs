/* The pictures of the design guide and of the page "List a tool": drawn in code, lit and traced like the covers of the shop.
   node scripts/scan/guide.cjs [--out DIR] [NAME ...]        without a name: all of them
     writes  <name>.webp    1600 x 1067, at most 130 KB
             <name>-s.webp   800 x 533, at most 45 KB
     --out DIR        default images/toolplace/guide
     --samples 256    rays for every pixel
     --marks FILE     also write where the things are that a label may point at, in per cent from the left and from the top (JSON)
     --look DIR       only a quick picture for looking at: DIR/<name>.jpg, half the size, few rays; nothing is written to --out
     --view above=50,away=0.7   another camera, for looking
     --crop x,y,w,h   with --look: this part of the picture in full size, in per cent
     --list           the names
   The scenes are in scripts/scan/models/guide/. Needs Chrome, and playwright-core and sharp in NODE_PATH. */
const fs = require('fs'), path = require('path');
const { open, options, root } = require('./serve.cjs');
const W = 1600, H = 1067, LIMIT = { big: 130000, small: 45000 };

async function webp(sharp, input, size, limit, file) {
  let q = 90, buf;
  do { buf = await sharp(input).resize(size[0], size[1], { kernel: 'lanczos3' }).webp({ quality: q, effort: 6, smartSubsample: true }).toBuffer(); q -= 3; } while (buf.length > limit && q > 40);
  fs.writeFileSync(file, buf); return { bytes: buf.length, quality: q + 3 };
}
(async () => {
  const sharp = require('sharp'), o = options(process.argv.slice(2), ['list']), out = path.resolve(o.out || path.join(root, 'images/toolplace/guide')), look = o.look && path.resolve(o.look);
  const work = fs.mkdtempSync(path.join(require('os').tmpdir(), 'guide-')); let bad = 0;
  const { page, close } = await open({ script: '/scripts/scan/models/guide/studio.mjs', save: work, read: work, ready: 'window.guide' });
  try {
    const all = await page.evaluate(() => window.guide.names), names = o._.length ? o._ : all;
    if (o.list) { console.log(all.join('\n')); return; }
    fs.mkdirSync(look || out, { recursive: true });
    const view = Object.fromEntries((o.view ? String(o.view).split(',') : []).map((s) => s.split('=')).map(([k, v]) => [k, +v]));
    const marksFile = o.marks && path.resolve(o.marks), marks = marksFile && fs.existsSync(marksFile) ? JSON.parse(fs.readFileSync(marksFile, 'utf8')) : {};
    for (const name of names) {
      const t0 = Date.now();
      try {
        const m = await page.evaluate((n) => window.guide.start(n), name);
        if (look) {
          const k = o.crop ? 1 : +o.scale || 0.5, size = [Math.round(W * k), Math.round(H * k)];
          const v = await page.evaluate(([f, q]) => window.guide.save(f, q), ['look.png', { size, samples: +o.samples || 24, view }]);
          let p = sharp(path.join(work, 'look.png'));
          if (o.crop) { const c = String(o.crop).split(',').map(Number); p = p.extract({ left: Math.round(c[0] / 100 * W), top: Math.round(c[1] / 100 * H), width: Math.round(c[2] / 100 * W), height: Math.round(c[3] / 100 * H) }); }
          await p.jpeg({ quality: 90 }).toFile(path.join(look, `${name}${o.tag ? '-' + o.tag : ''}.jpg`));
          console.log(`${name}: ${m.triangles} triangles, built in ${m.ms} ms, drawn in ${v.ms} ms`, JSON.stringify(v.marks));
        } else {
          const v = await page.evaluate(([f, q]) => window.guide.save(f, q), ['full.png', { size: [W, H], samples: +o.samples || 256, view }]);
          const png = fs.readFileSync(path.join(work, 'full.png'));
          const a = await webp(sharp, png, [W, H], LIMIT.big, path.join(out, name + '.webp')), b = await webp(sharp, png, [W / 2, Math.floor(H / 2)], LIMIT.small, path.join(out, name + '-s.webp'));
          marks[name] = v.marks; if (marksFile) fs.writeFileSync(marksFile, JSON.stringify(marks) + '\n');
          console.log(`${name}: ${m.triangles} triangles, ${Math.round(a.bytes / 1000)} KB (q ${a.quality}) and ${Math.round(b.bytes / 1000)} KB (q ${b.quality}), ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        }
      } catch (e) { bad++; console.error(`${name}: ${e.message.split('\n')[0]}`); }
    }
  } finally { await close(); fs.rmSync(work, { recursive: true, force: true }); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
