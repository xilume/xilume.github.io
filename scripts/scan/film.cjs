/* A phone video of a tool on a sheet of A4, drawn in the computer, with the truth beside it.
     node scripts/scan/film.cjs SLUG --out DIR [--case NAME] [--seconds 24] [--width 1080 --height 1920] ...
   DIR gets video.mp4, frames/00000.jpg ... (taken from the finished video, every third one), truth.json and truth.ply.
   SLUG is a model in scripts/scan/models/, or try-turner, try-brush: shapes to begin with.
   Options and cases: node scripts/scan/film.cjs --help
   Needs Chrome, and playwright-core in NODE_PATH. */
const fs = require('fs'), path = require('path');
const { open, options } = require('./serve.cjs');

/* one hard thing at a time; several can be joined with a plus: --case blur+drift */
const CASES = {
  plain: {},
  landscape: { width: 1920, height: 1080, away: 0.56 },
  '720p': { width: 720, height: 1280, bitrate: 6 },
  '4k': { width: 2160, height: 3840, bitrate: 45, seconds: 20 },
  '24fps': { fps: 24 }, '60fps': { fps: 60, bitrate: 24, step: 6 },
  shaky: { shake: 2.6 },
  blur: { shake: 2.2, shutter: 25 },
  drift: { drift: 3.2 },
  noisy: { noise: 3.2, dark: 0.5 },
  curled: { curl: 14 },
  wood: { desk: 'blocks' }, walnut: { desk: 'walnut' }, grey: { desk: 'grey' }, 'white-desk': { desk: 'white' },
  lost: { lost: 1 },
  back: { dir: -1 },
  less: { turns: 0.92 }, more: { turns: 1.12 }, half: { turns: 0.6 },
  white: { colour: 'white' }, black: { colour: 'black' },
  hard: { bitrate: 2.2, width: 720, height: 1280 },
  turned: { store: 'turned' }, hevc: { codec: 'hvc1' },
  bare: { things: 0 }
};
const HELP = `node scripts/scan/film.cjs SLUG --out DIR [options]

cases (--case NAME or NAME+NAME): ${Object.keys(CASES).join(', ')}

  --seconds 24  --fps 30  --width 1080 --height 1920  --seed 1 (another seed: another hand, room and light)
  --start 20 (degrees, where the walk begins)  --dir 1 | -1  --turns 1 (1.1: a little more than once around)
  --low 20 --high 60 (degrees above the desk)  --away 0.6 (metres)  --sway 0.09 (how much the distance changes)
  --shake 1  --stops 3 (hesitations)  --shutter 100 (1/100 s)  --readout 12 (ms, rolling shutter)  --aperture 1.8  --mm 26
  --desk oak | walnut | blocks | grey | white  --things 0 | 1  --curl 14 (mm, one corner of the sheet)  --colour white | black
  --noise 1  --drift 1 (exposure and white balance)  --dark 0 (stops)  --lost 1 (a corner of the sheet leaves the picture for a second)
  --k1 0.012 (lens distortion)  --codec avc1 | hvc1  --bitrate 16 (Mbit/s)  --store turned (upright video stored lying, as phones do)
  --step 3 (every third frame as JPEG, 0: none)  --quality 0.92  --masks 10 (every tenth frame also as a mask of the tool)
  --still 0,4.5,12 (only these moments, as JPEG, to look at)`;

(async () => {
  const a = options(process.argv.slice(2), ['help']), slug = a._[0];
  if (a.help || !slug || !a.out) { console.log(HELP); process.exit(a.help ? 0 : 1); }
  const o = {};
  for (const c of a.case ? String(a.case).split('+') : []) { if (!CASES[c]) throw new Error(`no case called ${c}`); Object.assign(o, CASES[c]); }
  for (const [k, v] of Object.entries(a)) if (!['_', 'out', 'case', 'help'].includes(k)) o[k] = v !== '' && !isNaN(v) && typeof v === 'string' && k !== 'still' ? +v : v;
  const out = path.resolve(a.out); fs.mkdirSync(out, { recursive: true });
  const { page, close } = await open({ script: '/scripts/scan/film.mjs', save: out, ready: 'window.film' });
  try {
    const v = await page.evaluate((x) => window.film(x), { slug, ...o });
    if (!v.still) console.log(`${slug}: ${v.frames} frames, ${(v.bytes / 1e6).toFixed(1)} MB, sheet whole in ${v.whole} of them, tool ${v.size.join(' x ')} mm (x, height, z), f ${v.f.toFixed(1)} px; drawn in ${v.draw.toFixed(0)} s, all in ${v.all.toFixed(0)} s\n${out}`);
  } finally { await close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
