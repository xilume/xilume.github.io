#!/usr/bin/env node
/* Offline checks of toolplace/scan/: no network, no browser, no packages.
   Run from the repository root:  node scripts/test-scan.mjs
   The pictures are drawn here in code: a desk of planks, a sheet of A4, a coloured block on it with its shadow, seen by a camera
   that goes once round, a little unsteadily, low at first and high halfway. The block has a ridge like a roof: its outline from
   the side shows all of it, so its size can be asked for to the millimetre. (A flat top cannot be seen from the side; the scan
   makes it too high, and the reference of the interface says so.) The scan has to find the cameras, give back the block at its
   size as a closed model in a .glb, and say no, with the right reason, to films it cannot do. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { reconstruct, LIMITS, WORDS } from '../toolplace/scan/engine.mjs';
import { locate } from '../toolplace/scan/track.mjs';
import { luma } from '../toolplace/scan/image.mjs';
import { readGLB, squeeze, writeGLB } from '../toolplace/scan/glb.mjs';
import { encodeJPEG } from '../toolplace/scan/jpeg.mjs';

const started = performance.now();
let count = 0, failed = 0;
function test(name, run) {
  try { run(); count++; console.log(`PASS ${name}`); } catch (err) { failed++; console.error(`FAIL ${name}\n     ${String((err && err.stack) || err).split('\n').slice(0, 4).join('\n     ')}`); }
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what || 'value'}: ${a} is not within ${tol} of ${b}`);

/* ---------- the drawn film ---------- */
const W = 540, H = 960, F = 662, BLOCK = { x: 10, z: -5, turn: 25 * Math.PI / 180 };
/* the block in its own frame: 80 mm long, 40 mm wide, with a ridge 24 mm high along it. Faces: n . p <= d */
const FACES = [[0, 20, 24, 480], [0, 20, -24, 480], [1, 0, 0, 40], [-1, 0, 0, 40], [0, -1, 0, 0]], VOLUME = 80 * 40 * 24 / 2;
const LIGHT = (() => { const l = [0.45, 0.8, 0.35], n = Math.hypot(...l); return l.map((x) => x / n); })();
const noise = (i) => { let x = (i * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x & 1023) / 1023 - 0.5; };

/* where a ray meets the block: [distance, face] or null. Faces: 0 and 1 the two slopes, 2 and 3 the ends */
function hitBlock(ox, oy, oz, dx, dy, dz, b) {
  const c = Math.cos(b.turn), s = Math.sin(b.turn), px = (ox - b.x) * c + (oz - b.z) * s, pz = -(ox - b.x) * s + (oz - b.z) * c, py = oy;
  const qx = dx * c + dz * s, qz = -dx * s + dz * c, qy = dy;
  let t0 = -Infinity, t1 = Infinity, face = -1;
  for (let i = 0; i < FACES.length; i++) {
    const n = FACES[i], den = n[0] * qx + n[1] * qy + n[2] * qz, num = n[3] - (n[0] * px + n[1] * py + n[2] * pz);
    if (Math.abs(den) < 1e-12) { if (num < 0) return null; continue; }
    const t = num / den;
    if (den < 0) { if (t > t0) { t0 = t; face = i; } } else if (t < t1) t1 = t;
  }
  return t0 <= t1 && t0 > 1e-6 ? [t0, face] : null;
}/* the colour a ray sees, and what it met: 0 desk, 1 paper, 2.. the block */
function see(ox, oy, oz, dx, dy, dz, scene, out) {
  const b = scene.block && hitBlock(ox, oy, oz, dx, dy, dz, scene.block);
  if (b) {
    const [t, face] = b, x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, base = scene.white ? [232, 232, 228] : face === 0 ? [205, 60, 45] : face === 1 ? [45, 85, 185] : [45, 150, 75];
    const stripe = scene.white ? 1 : 0.86 + 0.14 * Math.sign(Math.sin((face < 2 ? x + z : y) * 0.9)), shade = [1, 0.8, 0.9, 0.7, 1][face];
    out[0] = base[0] * stripe * shade; out[1] = base[1] * stripe * shade; out[2] = base[2] * stripe * shade; return 2 + face;
  }
  if (dy >= -1e-9) { out[0] = 150; out[1] = 160; out[2] = 165; return 9; }            /* the wall of the room */
  const t = -oy / dy, x = ox + dx * t, z = oz + dz * t;
  const dark = scene.block && hitBlock(x, 0.01, z, LIGHT[0], LIGHT[1], LIGHT[2], scene.block) ? 0.7 : 1;
  if (scene.sheet && Math.abs(x) <= 148.5 && Math.abs(z) <= 105) { out[0] = 238 * dark; out[1] = 238 * dark; out[2] = 234 * dark; return 1; }
  const plank = 0.9 + 0.1 * Math.sin(z * 0.045 + 3 * Math.sin(x * 0.011)), joint = Math.abs(((z + 1000) % 120) - 60) < 0.8 ? 0.7 : 1;
  out[0] = 152 * plank * joint * dark; out[1] = 112 * plank * joint * dark; out[2] = 76 * plank * joint * dark; return 0;
}
/* scene: { sheet, block, white, sweep (degrees round), low (the camera's lowest angle above the desk, degrees), count }.
   Returns { frames, cams: [{ C, R }] } */
function film(scene) {
  const frames = [], cams = [], col = [0, 0, 0], n = scene.count, cx = (W - 1) / 2, cy = (H - 1) / 2;
  for (let i = 0; i < n; i++) {
    const az = (scene.sweep || 350) * Math.PI / 180 * i / (n - 1) + 0.4, low = scene.low || 21, el = ((59 + low) / 2 - (59 - low) / 2 * Math.cos(2 * Math.PI * i / (n - 1)) + 2 * noise(i * 7 + 6)) * Math.PI / 180, away = 600 + 12 * noise(i * 7 + 1);
    const C = [away * Math.cos(el) * Math.cos(az) + 8 * noise(i * 7 + 2), away * Math.sin(el), away * Math.cos(el) * Math.sin(az) + 8 * noise(i * 7 + 3)];
    const aim = [6 * noise(i * 7 + 4), 10, 6 * noise(i * 7 + 5)];
    let fz = [aim[0] - C[0], aim[1] - C[1], aim[2] - C[2]]; const fl = Math.hypot(...fz); fz = fz.map((x) => x / fl);
    let rx = [fz[2], 0, -fz[0]]; const rl = Math.hypot(...rx); rx = rx.map((x) => -x / rl);                       /* to the right in the picture */
    const dn = [fz[1] * rx[2] - fz[2] * rx[1], fz[2] * rx[0] - fz[0] * rx[2], fz[0] * rx[1] - fz[1] * rx[0]];     /* down in the picture */
    const R = [...rx, ...dn, ...fz];
    const data = new Uint8ClampedArray(W * H * 4), id = new Uint8Array(W * H);
    const ray = (u, v) => { const a = (u - cx) / F, b = (v - cy) / F; return see(C[0], C[1], C[2], rx[0] * a + dn[0] * b + fz[0], rx[1] * a + dn[1] * b + fz[1], rx[2] * a + dn[2] * b + fz[2], scene, col); };
    for (let v = 0, p = 0; v < H; v++) for (let u = 0; u < W; u++, p++) { id[p] = ray(u, v); const o = p * 4, e = 3 * noise(p + i * 977); data[o] = col[0] + e; data[o + 1] = col[1] + e; data[o + 2] = col[2] + e; data[o + 3] = 255; }
    for (let v = 1, p = W + 1; v < H - 1; v++, p += 2) for (let u = 1; u < W - 1; u++, p++) {                      /* soft outlines: nine rays where things meet */
      if (id[p] === id[p - 1] && id[p] === id[p + 1] && id[p] === id[p - W] && id[p] === id[p + W]) continue;
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { ray(u + (k - 1) / 3, v + (j - 1) / 3); r += col[0]; g += col[1]; b += col[2]; }
      const o = p * 4; data[o] = r / 9; data[o + 1] = g / 9; data[o + 2] = b / 9;
    }
    frames.push({ data, width: W, height: H, time: i / 4 }); cams.push({ C, R });
  }
  return { frames, cams };
}

/* ---------- the checks ---------- */
const whole = film({ sheet: true, block: BLOCK, count: 48 });
let made = null;

test('the cameras are found from the sheet alone', () => {
  const frames = whole.frames.map((f) => ({ ...f, grey: luma(f.data, W * H) })), r = locate(frames);
  assert.ok(!r.refuse, 'the sheet was found');
  assert.equal(r.cams.filter(Boolean).length, 48, 'every picture has its camera');
  near(r.f, F, 0.015 * F, 'focal length in pixels');
  assert.ok(r.rms < 0.6, `the edges of the sheet fit to ${r.rms.toFixed(2)} px`);
  let same = 0, turned = 0;
  r.cams.forEach((c, i) => {
    const t = whole.cams[i].C, R = c.R;
    same = Math.max(same, Math.hypot(c.C[0] - t[0], c.C[1] - t[1], c.C[2] - t[2])); turned = Math.max(turned, Math.hypot(c.C[0] + t[0], c.C[1] - t[1], c.C[2] + t[2]));
    const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[1] * (R[3] * R[8] - R[5] * R[6]) + R[2] * (R[3] * R[7] - R[4] * R[6]);
    near(det, 1, 1e-6, 'a camera is turned, not mirrored');
  });
  assert.ok(Math.min(same, turned) < 5, `every camera is within 5 mm of where it was (${Math.min(same, turned).toFixed(1)} mm); the sheet may be named either way round`);
});

test('a block comes back at its size, as one closed model', () => {
  const states = [];
  const r = reconstruct(whole.frames, { name: 'block', tell: (s, p) => { if (states[states.length - 1] !== s) states.push(s); assert.ok(p >= 0 && p <= 1.0001, 'progress stays between 0 and 1'); } });
  assert.ok(r.ok, `a model was made (${r.code}: ${r.text})`);
  made = r;
  assert.deepEqual(states, ['sheet', 'shape', 'colour'], 'the states come in order');
  const rep = r.report;
  assert.equal(rep.frames.used, 48);
  assert.ok(rep.camera.error < 0.6, `camera error ${rep.camera.error} px`);
  assert.ok(rep.around.degrees >= 340, `round ${rep.around.degrees} degrees`);
  console.log(`     block of 80 x 24 x 40 mm, ${VOLUME} mm3: length ${rep.size.length}, height ${rep.size.y}, width ${rep.size.width} mm, ${rep.volume} mm3; camera error ${rep.camera.error} px`);
  near(rep.size.length, 80, 4, 'length in mm'); near(rep.size.width, 40, 4, 'width in mm'); near(rep.size.y, 24, 4, 'height in mm');
  assert.ok(rep.volume > 0.9 * VOLUME && rep.volume < 1.4 * VOLUME, `volume ${rep.volume} mm3 for ${VOLUME}`);
  assert.equal(rep.warnings.length, 0, 'no warnings: ' + rep.warnings.map((w) => w.code).join(', '));
});

test('the .glb is in metres, stands on the sheet, is closed and within the limits', () => {
  assert.ok(made, 'needs the model of the check before');
  const { glb, report } = made;
  assert.ok(glb.length <= LIMITS.bytes, `${glb.length} bytes`);
  assert.equal(String.fromCharCode(...glb.subarray(0, 4)), 'glTF');
  const back = readGLB(glb), n = back.tri.length / 3;
  assert.ok(n <= LIMITS.triangles && n === report.triangles, `${n} triangles`);
  let lo = Infinity, hi = -Infinity, wide = 0;
  for (let i = 0; i < back.pos.length; i += 3) { lo = Math.min(lo, back.pos[i + 1]); hi = Math.max(hi, back.pos[i + 1]); wide = Math.max(wide, Math.abs(back.pos[i]), Math.abs(back.pos[i + 2])); }
  assert.equal(lo, 0, 'the lowest corners lie exactly on the sheet');
  near(hi * 1000, report.size.y, 0.06, 'height in the file, in metres');
  assert.ok(wide < 0.15, 'the model lies on the sheet');
  /* closed: every edge is used as often one way as the other, after the corners doubled at the seams of the picture are joined again */
  const key = new Map(), id = new Int32Array(back.pos.length / 3);
  for (let i = 0; i < id.length; i++) { const k = `${Math.round(back.pos[i * 3] * 1e7)},${Math.round(back.pos[i * 3 + 1] * 1e7)},${Math.round(back.pos[i * 3 + 2] * 1e7)}`; if (!key.has(k)) key.set(k, key.size); id[i] = key.get(k); }
  const edges = new Map();
  for (let t = 0; t < back.tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = id[back.tri[t + k]], b = id[back.tri[t + (k + 1) % 3]]; edges.set(a * 1e6 + b, (edges.get(a * 1e6 + b) || 0) + 1); }
  let open = 0; for (const [e, c] of edges) { const a = Math.floor(e / 1e6), b = e - a * 1e6; if (edges.get(b * 1e6 + a) !== c) open++; }
  assert.equal(open, 0, 'no open edges');
  assert.ok(back.uv.every((x) => x >= 0 && x <= 1), 'picture coordinates between 0 and 1');
  const jpg = back.image && back.image.bytes;
  assert.ok(jpg && back.image.type === 'image/jpeg' && jpg[0] === 0xff && jpg[1] === 0xd8 && jpg[jpg.length - 2] === 0xff && jpg[jpg.length - 1] === 0xd9, 'the picture is a JPEG');
  assert.deepEqual(back.extras.toolplace.size_mm, [report.size.x, report.size.y, report.size.z]);
});

test('a height that the maker measured goes into the saved model, and nothing else changes', () => {
  assert.ok(made, 'needs the model');
  const was = readGLB(made.glb), now = readGLB(squeeze(made.glb, 0.5)); let high = 0;
  assert.equal(now.pos.length, was.pos.length); assert.deepEqual([...now.tri], [...was.tri]); assert.equal(now.image.bytes.length, was.image.bytes.length);
  for (let i = 0; i < was.pos.length; i += 3) {
    high = Math.max(high, now.pos[i + 1]); near(now.pos[i], was.pos[i], 1e-7, 'x'); near(now.pos[i + 2], was.pos[i + 2], 1e-7, 'z'); near(now.pos[i + 1], was.pos[i + 1] / 2, 1e-7, 'half the height');
    near(Math.hypot(now.normal[i], now.normal[i + 1], now.normal[i + 2]), 1, 1e-3, 'length of a normal');
  }
  near(high * 1000, made.report.size.y / 2, 0.06, 'height in the file'); near(now.json.accessors[0].max[1], high, 1e-6, 'the box in the file');
  assert.equal(now.extras.toolplace.size_mm[1], Math.round(made.report.size.y * 5) / 10); assert.equal(now.extras.toolplace.size_mm[0], made.report.size.x);
});

test('the colours of the block are on the model, without the white of the paper', () => {
  assert.ok(made, 'needs the model');
  const { pos, uv, tri, image } = made.model; let red = 0, blue = 0, green = 0, pale = 0, all = 0;
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2], y = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3 * 1000;
    if (y < 5 || y > 20) continue;
    const u = (uv[a * 2] + uv[b * 2] + uv[c * 2]) / 3, v = (uv[a * 2 + 1] + uv[b * 2 + 1] + uv[c * 2 + 1]) / 3, o = (Math.min(image.height - 1, Math.floor(v * image.height)) * image.width + Math.min(image.width - 1, Math.floor(u * image.width))) * 4;
    const r = image.data[o], g = image.data[o + 1], bl = image.data[o + 2], most = Math.max(r, g, bl);
    all++;
    if (r > 1.5 * g && r > 1.5 * bl) red++; else if (bl > 1.5 * r && bl > 1.2 * g) blue++; else if (g > 1.5 * r && g > 1.2 * bl) green++; else if (most - Math.min(r, g, bl) < 0.12 * most && most > 150) pale++;
  }
  assert.ok(all > 500, 'enough triangles on the sides');
  assert.ok(red > 0.2 * all && blue > 0.2 * all && green > 0.02 * all, `one slope red, one blue, the ends green: ${red}, ${blue}, ${green} of ${all}`);
  assert.ok(red + blue + green > 0.9 * all, `${red + blue + green} of ${all} triangles have one of the three colours`);
  assert.ok(pale < 0.03 * all, `${pale} of ${all} triangles on the sides are as pale as paper`);
});

const refuses = (name, source, code) => test(name, () => {
  const r = reconstruct(source, {});
  assert.equal(r.ok, false, 'no model'); assert.equal(r.code, code); assert.equal(r.text, WORDS[code]); assert.ok(!r.glb, 'no file');
});
refuses('says no to a handful of pictures', whole.frames.slice(0, 10), 'few-pictures');
refuses('says no to a desk without a sheet', film({ sheet: false, block: BLOCK, count: 24 }).frames, 'no-sheet');
refuses('says no to a film that goes two thirds of the way round', film({ sheet: true, block: BLOCK, count: 32, sweep: 240 }).frames, 'half-circle');
refuses('says no to an empty sheet', film({ sheet: true, block: null, count: 24 }).frames, 'nothing-found');

test('warns when the camera stays high above the desk', () => {
  const r = reconstruct(film({ sheet: true, block: BLOCK, count: 32, low: 42 }).frames, { name: 'high' });
  assert.ok(r.ok, `a model was made (${r.code}: ${r.text})`);
  console.log(`     camera from ${r.report.around.lowest} to ${r.report.around.highest} degrees above the desk: height ${r.report.size.y} mm for 24`);
  assert.ok(r.report.warnings.some((w) => w.code === 'camera-high'), 'warnings: ' + r.report.warnings.map((w) => w.code).join(', '));
});

test('says no to a white block on white paper', () => {
  const r = reconstruct(film({ sheet: true, block: BLOCK, white: true, count: 30 }).frames, {});
  assert.equal(r.ok, false, 'a thing in the colour of the paper gets no model'); assert.ok(!r.glb, 'no file');
  assert.ok(['nothing-found', 'pieces', 'parts-lost', 'like-paper'].includes(r.code), `refused with ${r.code}`);
  console.log(`     white block: ${r.code}`);
});

test('every reason has plain words', () => {
  for (const [code, text] of Object.entries(WORDS)) { assert.ok(/^[a-z-]+$/.test(code)); assert.ok(text.length > 5 && /[.?]$/.test(text), code); }
  const page = readFileSync(new URL('../scripts/toolplace/scan.py', import.meta.url), 'utf8'), why = page.slice(page.indexOf('\nWHY = {'), page.indexOf('\nWARN = {')), warn = page.slice(page.indexOf('\nWARN = {'));
  for (const code of Object.keys(WORDS)) assert.ok(code === 'stopped' || (why + warn).includes(`'${code}':`), `the page has no words for ${code}`);
  assert.ok(why.includes("'not-loaded':"), 'the page that could not load its program has its own words');
});

test('the .glb writer and reader agree, and the JPEG is well formed', () => {
  const image = { width: 16, height: 16, data: new Uint8ClampedArray(16 * 16 * 4) };
  for (let i = 0; i < 256; i++) { image.data[i * 4] = i; image.data[i * 4 + 1] = 255 - i; image.data[i * 4 + 2] = (i * 7) & 255; image.data[i * 4 + 3] = 255; }
  const jpeg = encodeJPEG(image, 85);
  assert.ok(jpeg[0] === 0xff && jpeg[1] === 0xd8 && jpeg[jpeg.length - 2] === 0xff && jpeg[jpeg.length - 1] === 0xd9);
  let sof = -1; for (let i = 2; i < jpeg.length - 9; i++) if (jpeg[i] === 0xff && jpeg[i + 1] === 0xc0) { sof = i; break; }
  assert.ok(sof > 0 && ((jpeg[sof + 5] << 8) | jpeg[sof + 6]) === 16 && ((jpeg[sof + 7] << 8) | jpeg[sof + 8]) === 16, 'the size is in the file');
  const pos = Float32Array.of(0, 0, 0, 0.1, 0, 0, 0, 0.1, 0, 0, 0, 0.1), tri = Uint32Array.of(0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3);
  const normal = new Float32Array(12).fill(0.5), uv = Float32Array.of(0, 0, 1, 0, 0, 1, 1, 1);
  const back = readGLB(writeGLB({ name: 'four', pos, normal, uv, tri, jpeg, extras: { a: 1 } }));
  assert.deepEqual([...back.pos], [...pos]); assert.deepEqual([...back.tri], [...tri]); assert.deepEqual([...back.uv], [...uv]);
  assert.equal(back.image.bytes.length, jpeg.length); assert.equal(back.extras.a, 1);
});

/* ---------- the form around it (toolplace/forms.js), with just enough of a page to run it ---------- */
function formOf(rects) {
  const made = [], timers = [], mails = [], win = { innerHeight: 800, XLMail: (form) => mails.push(form), on: {}, addEventListener(k, f) { this.on[k] = f; } };
  const el = (name) => ({ name, id: name, textContent: '', on: {}, attrs: {}, scrolled: 0, addEventListener(k, f) { this.on[k] = f; }, removeEventListener() {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, remove() { made.splice(made.indexOf(this), 1); },
    focus() { win.focus = this; }, scrollIntoView() { this.scrolled++; }, getBoundingClientRect() { return rects[this.name] || rects.message; }, closest: () => field, after(x) { made.push(x); }, appendChild(x) { made.push(x); } });
  const field = el('field'), form = el('form'), said = el('said'); form.elements = {}; form.heard = []; form.querySelector = () => said;
  form.dispatchEvent = (e) => form.heard.push(e.type);
  vm.runInNewContext(readFileSync(new URL('../toolplace/forms.js', import.meta.url), 'utf8'), { window: win, document: { documentElement: { lang: 'en' }, getElementById: (id) => made.find((x) => x.id === id) || null, createElement: () => el('message') }, Event: class { constructor(type) { this.type = type; } }, setTimeout: (f, ms) => timers.push([f, ms]), clearTimeout() {} });
  return { win, el, form, made, timers, mails, said, submit() { let stopped = false; form.on.submit({ preventDefault() { stopped = true; } }); return stopped; } };
}
test('a message stands in view although the line it belongs to is hidden while it is there', () => {
  const f = formOf({ field: { top: 100, bottom: 200 }, hidden: { top: 0, bottom: 0 }, message: { top: 1900, bottom: 1920 } }), at = f.el('result'), under = f.el('hidden');
  f.win.XLForm(f.form, [{ at, under, problem: () => 'Mark both places first.' }]);
  assert.equal(f.submit(), true); assert.equal(f.mails.length, 0, 'the form stays'); assert.equal(f.made[0].textContent, 'Mark both places first.'); assert.equal(f.made[0].scrolled, 1, 'the page goes to the message'); assert.equal(under.scrolled, 0); assert.equal(f.win.focus, at);
});
test('a form opens one email, and a second later it can open another', () => {
  const f = formOf({}), order = []; f.form.dispatchEvent = (e) => order.push(e.type);
  f.win.XLMail = (form, file) => order.push(file); f.win.XLForm(f.form, [], () => { order.push('before'); return 'clip.glb'; });
  assert.equal(f.submit(), true, 'the page stays'); assert.equal(f.submit(), true, 'the second click of a double click');
  assert.deepEqual(order, ['before', 'clip.glb'], 'one email, after the page has written what belongs into it, and the name of the file goes along'); assert.equal(f.timers[0][1], 1000);
  f.timers[0][0](); assert.equal(order.pop(), 'xl-ready', 'the page puts back what it had switched off');
  f.submit(); assert.equal(order.pop(), 'clip.glb');
});
test('what is left to do for an email goes with the next mistake, and with the answers', () => {
  let wrong = ''; const f = formOf({ field: { top: 100, bottom: 200 }, message: { top: 120, bottom: 140 } }), at = f.el('email'), sent = () => { f.said.textContent = 'One step left'; f.timers.forEach(([run]) => run()); };
  f.win.XLForm(f.form, [{ at, problem: () => wrong }]); f.submit(); sent();
  wrong = 'Enter your email address.'; f.submit(); assert.equal(f.said.textContent, '', 'no email has opened this time'); assert.equal(f.mails.length, 1);
  wrong = ''; f.submit(); sent(); f.form.on.reset(); assert.equal(f.said.textContent, '', 'the answers are gone');
});
test('without site.js the browser sends the form as it is', () => {
  const f = formOf({}); delete f.win.XLMail; f.win.XLForm(f.form, []); assert.equal(f.form.on.submit, undefined); assert.notEqual(f.form.noValidate, true, 'and checks the fields');
});
test('two figures that belong together: whoever puts the other one right has answered the message as well', () => {
  const f = formOf({ field: { top: 100, bottom: 200 }, message: { top: 120, bottom: 140 } }), low = f.el('low'), high = f.el('high');
  f.win.XLForm(f.form, [{ at: high, also: low, problem: () => 'The first figure is larger than the second.' }]);
  assert.equal(f.submit(), true); assert.deepEqual([f.made.length, high.attrs['aria-invalid']], [1, 'true']);
  low.on.input(); assert.deepEqual([f.made.length, high.attrs['aria-invalid']], [0, undefined], 'the message is gone');
  assert.ok(readFileSync(new URL('../toolplace/files.js', import.meta.url), 'utf8').includes('return { at: x, also: low, problem:'), 'the form for files says which figure is the other one');
});
test('the scan page: what stands for one video does not stay for the next, and its film is small', () => {
  const js = readFileSync(new URL('../toolplace/scan-page.js', import.meta.url), 'utf8'), forget = js.slice(js.indexOf('function forget()'), js.indexOf('function isVideo('));
  assert.ok(forget.includes("remove('is-blind')"), 'a device that lost its 3D once gets another try with the next video');
  for (const file of ['scan-page.js', 'files.js']) assert.ok(!/addEventListener\('pageshow'/.test(readFileSync(new URL('../toolplace/' + file, import.meta.url), 'utf8')), `${file} listens to xl-ready, which also comes when nobody answered`);
  const film = readFileSync(new URL('../images/toolplace/scan/loop.mp4', import.meta.url)), sizes = film.indexOf('stsz') + 12, first = film.readUInt32BE(sizes + 4);
  assert.ok(film.length < 200e3, 'it is shown 88 px wide on a phone');
  assert.ok(film.readUInt32BE(sizes) === 210 && first > 1000, `its first picture has ${first} bytes: a black one has less than a hundred, and the film flashes at every turn`);
});
test('the scan page: whoever has a 3D file gets past a video that gave no model', () => {
  const js = readFileSync(new URL('../toolplace/scan-page.js', import.meta.url), 'utf8'), rule = /problem: (function \(\) \{ return own\(\) [^\n]*?TEXT\.model; \})/.exec(js);
  assert.ok(rule, 'the rule about the model');
  const ask = (state, { model = false, link = '', example = false } = {}) => vm.runInNewContext(`(${rule[1]})()`, { own: () => model, val: () => link, state: () => state, example, TEXT: { example: 'example', busy: 'busy', model: 'none' } });
  assert.deepEqual(['empty', 'busy', 'no'].map((x) => ask(x)), ['none', 'busy', ''], 'nothing yet, being made, not possible');
  assert.deepEqual([ask('empty', { link: 'https://…' }), ask('done', { model: true }), ask('done', { example: true }), ask('busy', { example: true })], ['', '', 'example', 'example']);
  assert.ok(/state\(\) === 'no'\) o\.model = \{ from: 'file' \}/.test(js), 'the email says that a 3D file is coming');
  assert.match(js, /function refused\(r\) \{[\s\S]*?example = false; unsay\(title\);/, 'the message about the missing model goes when the video is refused');
  assert.match(js, /\$\('\[data-height\]'\)\.hidden = el\.real_height_mm\.disabled = !own\(\);/, 'a height that was typed for an earlier model is not sent');
  const pages = ['', 'zh-cn/'].map((x) => readFileSync(new URL(`../${x}toolplace/publish/scan/index.html`, import.meta.url), 'utf8'));
  for (const page of pages) assert.ok(/attach your own 3D file or add a link to the video|附上你自己的 3D 文件，或者写上视频的链接/.test(page), 'the page names that file and the link');
});
test('the pages for makers: a comma, a rounded limit and the keyboard keep what they promise', () => {
  const file = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8'), files = file('toolplace/files.js'), view = file('toolplace/model-view.mjs');
  const page = { window: {}, document: { querySelector: () => null } };
  vm.runInNewContext(files, page);
  const { measure, figure } = page.window.XLBring, reads = (unit, given, wanted, why) => assert.deepEqual(given.map((x) => measure(x, unit)), wanted, why || unit);
  reads('', ['0,5', '-0,5', '\u22125', '12.5', '0', '', 'abc', 'minus 100', '5 V', '1-2'], [0.5, -0.5, -5, 12.5, 0, NaN, NaN, NaN, NaN, NaN]);
  reads('', ['10,000', '-1,250,000', '1,000.5', '0,500', '\uff0d\uff11\uff10\uff10', '\uff11\uff0e\uff15'], [10000, -1250000, 1000.5, 0.5, -100, 1.5], 'thousands, and what a Chinese keyboard writes');
  reads('mm', ['120', '120 mm', '1,250', '1,250 mm', '1,250,000', '12,5', '0,5', '1250.5', '\uff11\uff12\uff10', '120\u3002', '35.250'], [120, 120, 1250, 1250, 1250000, 12.5, 0.5, 1250.5, 120, 120, 35.25]);
  reads('mm', ['1.200,5', '1,200.5', '1 200', "1'200", '1\u00a0200,5', '1.200.000'], [1200.5, 1200.5, 1200, 1200, 1200.5, 1200000], 'every mark for thousands');
  reads('mm', ['12 cm', '1.2 m', '4.5 in', '4.5"', '12厘米', '\uff11\uff12\uff43\uff4d', '1,250 m'], [120, 1200, 114.3, 114.3, 120, 120, 1250], 'another unit of length');
  reads('mm', ['12 5', '120 x 50', '5 kg', 'about 120', '1,250,5', '-', '.'], [NaN, NaN, NaN, NaN, NaN, NaN, NaN], 'not one length: the page asks again');
  reads('a', ['2,500', '1,250', '2.5', '2,5 A', '500 mA', '1,250 mA', '60 W', '0.5-0.8'], [2.5, 1.25, 2.5, 2.5, 0.5, 1.25, NaN, NaN], 'a comma in a current is the decimal comma');
  reads('n', ['20', '1,250', '5 kN', '20 牛', '2 kg'], [20, 1250, 5000, 20, NaN]);
  reads('kg', ['0.42', '1,250', '420 g', '850克', '\uff18\uff15\uff10\uff47'], [0.42, 1.25, 0.42, 0.85, 0.85]);
  reads('g', ['85', '1,250', '1.250', '1.2 kg', '0.250'], [85, 1250, 1250, 1200, 0.25]);
  const heard = {}, line = {}, input = { id: 'size-x-mm', name: 'size_x_mm', value: '', addEventListener: (kind, run) => { heard[kind] = run; }, setAttribute: (k, v) => { input[k] = v; }, removeAttribute: (k) => { delete input[k]; } };
  page.document.getElementById = () => line;
  const rule = figure(input, (v) => (v >= 0 ? '' : 'one number in mm')), leave = (text) => { input.value = text; heard.input(); heard.change(); return [input.value, line.textContent, input['aria-invalid'] || '']; };
  assert.deepEqual(['12 cm', '120.0', '1,250', '12 5', '-5', ''].map(leave), [['120', '', ''], ['120.0', '', ''], ['1250', '', ''], ['12 5', 'one number in mm', 'true'], ['-5', 'one number in mm', 'true'], ['', '', '']], 'what was understood stands in the field, what was not is said there');
  input.value = 'wide'; assert.equal(rule(), 'one number in mm', 'and it stops the form'); input.disabled = true; assert.equal(rule(), '', 'a field that is switched off does not');
  const mb = vm.runInNewContext(file('toolplace/drop.mjs').match(/const mb = (.*?);/)[1]);
  assert.equal(mb(60.04e6), 60.1, 'a file over the limit never shows the figure of the limit'); assert.equal(mb(60e6), 60);
  assert.ok(/e\.shiftKey && WAYS/.test(view) && /b\.width \* cross\[0\]/.test(view), 'Enter takes the place under the cross, and Shift with an arrow key moves the cross');
  for (const start of ['', 'zh-cn/']) for (const need of ['data-heard', 'scan__keys', 'name="real_height_mm"']) assert.ok(file(start + 'toolplace/publish/scan/index.html').includes(need), start + need);
});

const secs = ((performance.now() - started) / 1000).toFixed(1);
if (failed) { console.error(`${failed} of ${count + failed} scan checks failed (${secs} s).`); process.exit(1); }
console.log(`All ${count} scan checks passed in ${secs} s.`);
