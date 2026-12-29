#!/usr/bin/env node
/* Offline checks of toolplace/scan/: no network, no browser, no packages.
   Run from the repository root:  node scripts/test-scan.mjs
   The pictures are drawn here in code: a desk of planks, a sheet of A4, a coloured block on it with its shadow, seen by a camera
   that goes once round, a little unsteadily, low at first and high halfway. The block has a ridge like a roof: its outline from
   the side shows all of it, so its size can be asked for to the millimetre. (A flat top cannot be seen from the side; the scan
   makes it too high, and the reference of the interface says so.) The scan has to find the cameras, give back the block at its
   size as a closed model in a .glb, and say no, with the right reason, to films it cannot do. */
import assert from 'node:assert/strict';
import { reconstruct, LIMITS, WORDS, WORDS_ZH } from '../toolplace/scan/engine.mjs';
import { locate } from '../toolplace/scan/track.mjs';
import { luma } from '../toolplace/scan/image.mjs';
import { readGLB, writeGLB } from '../toolplace/scan/glb.mjs';
import { encodeJPEG } from '../toolplace/scan/jpeg.mjs';
import { pick, between, STATES, WORDS_ZH as WORDS_OF_PAGE } from '../toolplace/scan/scan.mjs';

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
  assert.ok(STATES.includes('reading') && states.every((s) => STATES.includes(s)));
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
test('two clicks: from where it is held to where it works', () => {
  assert.ok(made, 'needs the model');
  /* the sheet looks the same after half a turn, so the model may be either way round on it */
  const one = pick(made.model, [0.01, 0.5, -0.005], [0, -1, 0]), other = pick(made.model, [-0.01, 0.5, 0.005], [0, -1, 0]);
  assert.ok(one && other, 'a ray from above meets the block');
  const top = one.point[1] > other.point[1] ? one : other;
  near(top.point[1] * 1000, 24, 6, 'height of the top in mm');
  assert.equal(pick(made.model, [0.14, 0.5, 0.1], [0, -1, 0]), null, 'a ray beside the block meets nothing');
  const d = between([0, 0, 0], [0.03, 0.04, 0]);
  assert.equal(d.distance, 50); assert.deepEqual(d.offset, [30, 40, 0]); assert.deepEqual(d.direction, [0.6, 0.8, 0]);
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

test('every reason has plain words, in English and in Chinese', () => {
  for (const [code, text] of Object.entries(WORDS)) { assert.ok(/^[a-z-]+$/.test(code)); assert.ok(text.length > 5 && /[.?]$/.test(text), code); }
  assert.deepEqual(Object.keys(WORDS_ZH), Object.keys(WORDS), 'the same codes in both');
  for (const [code, text] of Object.entries(WORDS_ZH)) assert.ok(text.length >= 3 && /[\u4e00-\u9fff]/.test(text) && !/。$/.test(text), code);
  assert.equal(WORDS_OF_PAGE, WORDS_ZH, 'the page gets the same table');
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

const secs = ((performance.now() - started) / 1000).toFixed(1);
if (failed) { console.error(`${failed} of ${count + failed} scan checks failed (${secs} s).`); process.exit(1); }
console.log(`All ${count} scan checks passed in ${secs} s.`);
