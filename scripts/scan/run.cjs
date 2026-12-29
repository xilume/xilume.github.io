/* Runs a film, or a folder of pictures, through the scan in headless Chrome, as a visitor's browser would: toolplace/scan/scan.mjs
   reads the film on the page and builds the model in its worker. Writes the .glb and the report, and says how long it took and how
   much memory the browser used.

     node scripts/scan/run.cjs FILM.mp4 [--out DIR] [--name NAME] [--json]
     node scripts/scan/run.cjs FOLDER-OF-PICTURES [--out DIR] [--name NAME] [--json]

   Writes DIR/NAME.glb (only when a model was made) and DIR/NAME.json (the report, or why there is no model).
   Needs Chrome, and playwright-core in NODE_PATH. Exit code 0: a model was made; 2: the scan said no; 1: something broke. */
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { open, options } = require('./serve.cjs');

const HTML = `<!doctype html><meta charset="utf-8"><body><script type="module">
import { scan } from '/toolplace/scan/scan.mjs';
const save = (name, body) => fetch('/save/' + name, { method: 'POST', body });
window.run = async ({ film, pictures, name }) => {
  let source;
  if (film) source = '/read/' + encodeURIComponent(film);          /* by its address, as a file chosen by a visitor is read from the disk: not held in memory */
  else {
    source = [];
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < pictures.length; i++) {
      const bitmap = await createImageBitmap(await (await fetch('/read/' + encodeURIComponent(pictures[i]))).blob());
      const k = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height)), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k);
      canvas.width = w; canvas.height = h; pen.drawImage(bitmap, 0, 0, w, h); bitmap.close();
      source.push({ data: pen.getImageData(0, 0, w, h).data, width: w, height: h, time: i / 10 });
    }
  }
  const states = [], t0 = performance.now();
  const job = scan(source, { name, onProgress: ({ state }) => { if (states[states.length - 1] !== state) states.push(state); } });
  const r = await job.done;
  if (r.ok) await save(name + '.glb', r.glb);
  const out = { ok: r.ok, code: r.code || null, text: r.text || null, detail: r.detail || null, states, seconds: (performance.now() - t0) / 1000, report: r.report };
  await save(name + '.json', JSON.stringify(out, null, 1));
  return out;
};
window.ready = true;
</script>`;

/* the memory of this run's Chrome, asked from Windows twice a second: [largest single process, all together] in bytes, at their highest */
function watchMemory(marker) {
  const peak = [0, 0];
  if (process.platform !== 'win32') return { peak, stop() {} };
  const script = `$m='${marker}'; while ($true) { $all = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"; $main = $all | Where-Object { $_.CommandLine -like "*$m*" -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1; if ($main) { $mine = $all | Where-Object { $_.ProcessId -eq $main.ProcessId -or $_.ParentProcessId -eq $main.ProcessId }; $top = ($mine | Measure-Object WorkingSetSize -Maximum).Maximum; $sum = ($mine | Measure-Object WorkingSetSize -Sum).Sum; [Console]::Out.WriteLine("$top $sum") }; Start-Sleep -Milliseconds 400 }`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: ['ignore', 'pipe', 'ignore'] });
  child.stdout.on('data', (d) => { for (const line of String(d).split(/\r?\n/)) { const [a, b] = line.trim().split(' ').map(Number); if (a > peak[0]) peak[0] = a; if (b > peak[1]) peak[1] = b; } });
  return { peak, stop() { child.kill(); } };
}

(async () => {
  const o = options(process.argv.slice(2), ['json']);
  const input = o._[0] && path.resolve(o._[0]);
  if (!input || !fs.existsSync(input)) { console.error('usage: node scripts/scan/run.cjs FILM.mp4 | FOLDER-OF-PICTURES [--out DIR] [--name NAME] [--json]'); process.exit(1); }
  const folder = fs.statSync(input).isDirectory(), read = folder ? input : path.dirname(input);
  const out = path.resolve(o.out || (folder ? path.join(input, '..', 'scan') : path.join(read, 'scan'))), name = o.name || 'scan';
  fs.mkdirSync(out, { recursive: true });
  let pictures = null;
  if (folder) {
    const all = fs.readdirSync(input).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
    const n = Math.min(all.length, 80);
    pictures = Array.from({ length: n }, (_, i) => all[n === all.length ? i : Math.round(i * (all.length - 1) / (n - 1))]);
    if (!pictures.length) { console.error('no pictures in ' + input); process.exit(1); }
  }
  const marker = 'scan-run-' + process.pid + '-' + Date.now();
  const { page, close } = await open({ html: HTML, read, save: out, ready: 'window.ready', args: ['--scan-run=' + marker] });
  const memory = watchMemory(marker);
  let r = null, failed = null;
  try { r = await page.evaluate((a) => window.run(a), folder ? { pictures, name } : { film: path.basename(input), name }); } catch (e) { failed = e; }
  await new Promise((done) => setTimeout(done, 500));
  memory.stop(); await close();
  if (failed) { console.error(String(failed.message || failed)); process.exit(1); }
  const mb = (x) => (x ? Math.round(x / 1048576) + ' MB' : 'not measured');
  r.memory = { largest_process_mb: Math.round(memory.peak[0] / 1048576), all_processes_mb: Math.round(memory.peak[1] / 1048576) };
  fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(r, null, 1));
  if (o.json) console.log(JSON.stringify(r));
  else {
    const rep = r.report, s = rep && rep.seconds ? rep.seconds : {};
    console.log(`${r.ok ? 'model made' : 'no model: ' + r.code}  ${r.seconds.toFixed(1)} s in the browser (${['reading', 'sheet', 'shape', 'colour'].filter((k) => s[k] !== undefined).map((k) => k + ' ' + s[k]).join(', ')}); memory ${mb(memory.peak[0])} in the largest process, ${mb(memory.peak[1])} in all of Chrome`);
    if (!r.ok) console.log(r.text + (r.detail ? ' (' + r.detail + ')' : ''));
    if (rep && rep.frames) console.log(`pictures ${rep.frames.used}/${rep.frames.given}` + (rep.camera ? `; camera error ${rep.camera.error} px; round ${rep.around ? rep.around.degrees : '?'} degrees` : ''));
    if (r.ok) console.log(`size ${rep.size.x} x ${rep.size.y} x ${rep.size.z} mm (x, height, z), longest ${rep.size.length} mm; ${rep.triangles} triangles; ${rep.bytes} bytes -> ${path.join(out, name + '.glb')}`);
    if (rep) for (const w of rep.warnings) console.log(`warning ${w.code}: ${w.text}`);
  }
  process.exit(r.ok ? 0 : 2);
})().catch((e) => { console.error(e); process.exit(1); });
