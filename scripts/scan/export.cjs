/* Models drawn in code, written out as .glb files.
     node scripts/scan/export.cjs --out DIR SLUG [SLUG ...]      or  --all  for every model in scripts/scan/models/
   For electric tools the file stands for the designer's own 3D file. It holds the tool as it stands or lies on the sheet: y up, metres, the origin
   in the middle of a sheet of A4 whose long side runs along x. At most 900 KB (--limit KB): faces nobody can see are left out, and edges are merged
   as long as the surface moves by less than the figure printed.
   Needs Chrome, and playwright-core in NODE_PATH. */
const fs = require('fs'), path = require('path');
const { open, options, root } = require('./serve.cjs');

(async () => {
  const a = options(process.argv.slice(2), ['all', 'help']);
  const slugs = a.all ? fs.readdirSync(path.join(root, 'scripts/scan/models')).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)) : a._;
  if (!slugs.length || !a.out) { console.log('node scripts/scan/export.cjs --out DIR SLUG [SLUG ...] | --all   [--limit 900]'); process.exit(1); }
  const out = path.resolve(a.out); fs.mkdirSync(out, { recursive: true });
  const { page, close } = await open({ script: '/scripts/scan/export.mjs', save: out, ready: 'window.write' });
  let bad = 0;
  try {
    for (const slug of slugs) {
      try {
        const v = await page.evaluate(([s, o]) => window.write(s, o), [slug, { limit: +a.limit || 900 }]);
        console.log(`${slug.padEnd(16)} ${String(Math.round(v.bytes / 1000)).padStart(4)} KB  ${String(v.before).padStart(6)} -> ${String(v.after).padStart(6)} triangles (${v.hidden} hidden), ${v.vertices} vertices, ${v.materials} materials, ${v.images} pictures ${Math.round(v.pictures / 1000)} KB at ${v.density.toFixed(1)}/mm, moved < ${(v.moved * 1000).toFixed(3)} mm`);
      } catch (e) { bad++; console.error(`${slug}: ${e.message.split('\n')[0]}`); }
    }
  } finally { await close(); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
