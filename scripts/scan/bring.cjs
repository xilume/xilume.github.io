/* The 3D file of a maker, made into the picture files that every tool on ToolPlace has.
     node scripts/scan/bring.cjs FILE --slug cable-stripper [--out images/toolplace/tools]
   FILE is an STL, OBJ, 3MF, PLY or GLB file. A STEP file has to be exported first. Writes
     <slug>.glb         the model: metres, y up, on the paper in y = 0, at most 900 KB
     <slug>.webp        the cover, <slug>-s.webp the small one, <slug>-turn.webp 24 views once around (made by cover.cjs)
   What it cannot know, somebody has to say after a look at the cover:
     --level 0 | 1 | 2       0: a tool without electricity. It lies on the paper as it was filmed. 1 or 2 (usual): it stands on the tool module
     --unit mm | cm | m | in the unit of the numbers in the file        --scale 2          all of it twice as large
     --up z                  the way of the file that points up: x, y, z, -x, -y, -z
     --side N  --quarter N   what the maker chose on the page (add-design.py passes it on)
     --stand | --hang | --lie   on its mount, on its working end, lying down. Usual: standing up to 300 mm, lying above that
     --turn 24               degrees round, seen by the camera: 204 shows the other side             --roll 90   round its long axis, for a lying tool
     --no-module             the file already has the tool module
     --colour orange,black   the largest body orange, the second black; or --colour 3=steel. Bodies are listed when it runs
     --no-pictures           only the .glb                              --samples 128      a quick picture for a first look
     --ply FILE              the points of the shape as well            --report FILE      everything that is printed, as JSON
     --grip x,y,z --work x,y,z   the two places the maker clicked, metres. Of an electric tool: --work, from the mount face, z away from the arm
     --left FILE --right FILE   two covers of our own: writes look.jpg, the new one between them, large and as small as in the shop
     --check                 only opens the file and measures it: nothing is written but --report
   The .glb needs nothing but Node. The pictures need Chrome, and playwright-core and sharp in NODE_PATH. */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), { pathToFileURL } = require('url');

const FLAGS = ['stand', 'hang', 'lie', 'no-module', 'no-pictures', 'check', 'help'];
function options(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]; if (!a.startsWith('--')) { o._.push(a); continue; }
    const [k, v] = a.slice(2).split(/=(.*)/s); o[k] = FLAGS.includes(k) ? true : k !== 'colour' && v !== undefined ? v : v !== undefined ? v : argv[++i];          /* a value may begin with a minus: --up -z */
  }
  return o;
}
const place = (s) => { if (!s) return null; const p = String(s).split(',').map(Number); return p.length === 3 && p.every(Number.isFinite) ? p : null; };
const root = path.dirname(path.dirname(__dirname)), GONE = { ENOENT: 'is not there', EISDIR: 'is a folder', EACCES: 'may not be read', EPERM: 'may not be read', EBUSY: 'is open in another program' };

(async () => {
  const o = options(process.argv.slice(2)), given = o._[0];
  if (!given || o.help) { console.error(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\* ?/, '')); process.exit(2); }
  const { open, bring, says, Stop } = await import(pathToFileURL(path.join(__dirname, 'bring.mjs')).href), name = path.basename(given), dir = path.dirname(path.resolve(given));
  const slug = o.slug || name.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tool', out = path.resolve(o.out || path.join(root, 'images/toolplace/tools'));
  let sharp = null; try { sharp = require('sharp'); } catch (e) { /* needed for pictures only */ }
  const picture = sharp && (async ({ bytes, type }, side, quality) => {
    const p = sharp(Buffer.from(bytes)).resize(side, side, { fit: 'inside', withoutEnlargement: true }), see = type !== 'image/jpeg' && !(await sharp(Buffer.from(bytes)).stats()).isOpaque;
    return see ? { bytes: new Uint8Array(await p.webp({ quality }).toBuffer()), type: 'image/webp' } : { bytes: new Uint8Array(await p.flatten({ background: '#fff' }).jpeg({ quality, mozjpeg: true }).toBuffer()), type: 'image/jpeg' };
  });
  let made; const write = (data) => { if (o.report) fs.writeFileSync(path.resolve(o.report), JSON.stringify(data, null, 1)); };
  try {
    const bytes = fs.readFileSync(given), file = await open(bytes, name, { beside: (n) => { const f = path.join(dir, path.basename(n)); return fs.existsSync(f) && fs.statSync(f).isFile() ? new Uint8Array(fs.readFileSync(f)) : null; } });
    made = await bring(file, { slug, level: o.level, unit: o.unit, scale: o.scale, up: o.up, side: o.side, quarter: o.quarter, how: ['stand', 'hang', 'lie'].find((k) => o[k]), turn: o.turn, roll: o.roll, module: !o['no-module'], colours: o.colour, grip: place(o.grip), work: place(o.work), points: +o.points || 5000, picture, check: !!o.check });
  } catch (e) { const gone = GONE[e.code]; console.error(gone ? `${given} ${gone}.` : says(e, name)); write({ maker: e instanceof Stop ? e.maker : null }); if (process.env.DEBUG) console.error(e); process.exit(1); }
  if (o.check) { write(made.report); process.exit(0); }
  const r = made.report, glb = path.join(out, slug + '.glb'); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(glb, made.glb); if (o.ply) fs.writeFileSync(path.resolve(o.ply), made.ply);
  const n = (v) => v.toLocaleString('en-US'), level0 = o.level !== undefined && +o.level === 0;
  console.log(`${name}: ${r.size_mm.join(' x ')} mm ${level0 ? '(width, depth and height on the sheet)' : '(width, depth and length of the part, without the tool module)'}, read in ${({ mm: 'millimetres', cm: 'centimetres', m: 'metres', in: 'inches' })[r.unit] || r.unit}${r.unit_from === 'size' ? ' (guessed from the size)' : r.unit_from === 'you' ? ' (as asked)' : ''}`);
  console.log(`  ${{ stand: 'stands on its mount', hang: 'stands on its working end', lie: 'lies', sheet: 'lies as it was filmed' }[r.how]}${r.mount ? `, mount face ${r.mount} of the file` : ''}${r.turn ? `, turned ${r.turn} degrees` : ''}${r.module ? ', tool module under it' : ''}`);
  console.log(`  ${n(r.triangles.file)} triangles in the file, ${n(r.triangles.written)} written, ${Math.round(r.bytes / 1000)} KB${r.moved_mm ? `, surface moved by less than ${r.moved_mm} mm` : ''}${r.hidden ? `, ${r.hidden} ${r.scan ? 'loose crumb' + (r.hidden > 1 ? 's' : '') : r.hidden > 1 ? 'bodies that nobody can see' : 'body that nobody can see'} left out` : ''}`);
  const listed = r.colours === 'house' || o.colour ? r.bodies.slice(0, 8).filter((b, i) => !i || b.share > 0.005) : [];
  console.log(`  colours: ${{ picture: 'the picture in the file', points: 'those of the points in the file', file: 'those of the file', house: 'none in the file, so these were chosen' }[r.colours]}` + (listed.length ? `. ${r.bodies.length === 1 ? 'One body' : r.bodies.length + ' bodies'}, another colour with --colour ${listed.at(-1).n}=orange:` : `, ${r.bodies.length} ${r.bodies.length === 1 ? 'body' : 'bodies'}`));
  for (const b of listed) console.log(`    ${b.n}  ${b.look.padEnd(7)}${String(Math.round(b.share * 100)).padStart(3)} %  ${b.size_mm.map(Math.round).join(' x ')} mm${b.at ? ', ' + b.at : ''}`);
  for (const t of r.notes) console.log('  NOTE: ' + t);
  let bad = 0;
  if (!o['no-pictures']) {
    const c = spawnSync(process.execPath, [path.join(__dirname, 'cover.cjs'), '--out', out, glb, ...(o.samples ? ['--samples', o.samples] : [])], { encoding: 'utf8' }); bad = c.status ? 1 : 0;
    const why = (c.stderr || String(c.error || '')).trim(), lost = (/Cannot find module '([\w-]+)'/.exec(why) || [])[1];
    if (bad) console.error('The pictures could not be made: ' + (lost ? `${lost} was not found. Install playwright-core and sharp once and set NODE_PATH to the folder they are in, in this window: docs/TOOLPLACE_LISTING.md, “准备”. --no-pictures makes only the model.` : why.split('\n')[0])); else { console.log('  ' + c.stdout.trim()); r.pictures = true; }
    if (!bad && sharp && o.left && o.right) {
      const row = (side) => Promise.all([o.left, path.join(out, slug + '.webp'), o.right].map((f) => sharp(f).resize(side, side).toBuffer())), big = await row(560), small = await row(260), look = path.join(out, 'look.jpg');
      await sharp({ create: { width: 1760, height: 880, channels: 3, background: '#ffffff' } }).composite([...big.map((input, i) => ({ input, left: 20 + i * 580, top: 20 })), ...small.map((input, i) => ({ input, left: 470 + i * 280, top: 600 }))]).jpeg({ quality: 90 }).toFile(look); r.look = look;
    }
  }
  write(r);
  process.exit(bad);
})();
