/* Two-finger electric gripper: a U milled from one block of aluminium, two guide shafts, a screw with a left and a right thread
   between them, two carriages with fingers and rubber pads. The motor lies in the foot of the U, a belt under the black cover drives the screw.
   The first part of this file is a small kit of shapes and surfaces that the other gripping, fastening and cutting models use as well. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, crease, buildModule } from '/stage/geo.mjs';

export { lathe, can, buildModule };
export const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, RAD = PI / 180;
export const flow = (pts, n = 18) => new THREE.SplineCurve(pts.map((p) => V2(p[0], p[1]))).getPoints(n).map((p) => [p.x, p.y]);

/* ---------- surfaces, drawn in code ---------- */
export function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function picture(w, h, draw, data) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/* noise that repeats at the edges; n cells along each side */
export function cloud(N, cells, seed, oct = 3) {
  const out = new Float32Array(N * N); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, amp *= 0.5) {
    const n = cells << o, r = dice(seed + o * 7), g = Float32Array.from({ length: n * n }, r); sum += amp;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / N * n, y = j / N * n, a = Math.floor(x), b = Math.floor(y), u = (x - a) ** 2 * (3 - 2 * (x - a)), v = (y - b) ** 2 * (3 - 2 * (y - b)), a1 = (a + 1) % n, b1 = (b + 1) % n;
      out[j * N + i] += amp * ((g[b * n + a] * (1 - u) + g[b * n + a1] * u) * (1 - v) + (g[b1 * n + a] * (1 - u) + g[b1 * n + a1] * u) * v);
    }
  }
  return out.map((v) => v / sum);
}
export function relief(N, H, k) {
  return picture(N, N, (c) => {
    const im = c.createImageData(N, N), d = im.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (H[j * N + (i + N - 1) % N] - H[j * N + (i + 1) % N]) * k, y = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * k, l = Math.hypot(x, y, 1), q = (j * N + i) * 4;
      d[q] = 127.5 + 127.5 * x / l; d[q + 1] = 127.5 + 127.5 * y / l; d[q + 2] = 127.5 + 127.5 / l; d[q + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, true);
}
/* a tint times a grey field f (1 = the colour as it is) */
export function tint(N, color, f) {
  const k = new THREE.Color(color), rgb = [k.r, k.g, k.b].map((v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  return picture(N, N, (c) => {
    const im = c.createImageData(N, N);
    for (let q = 0; q < N * N; q++) { for (let e = 0; e < 3; e++) im.data[q * 4 + e] = rgb[e] * f[q]; im.data[q * 4 + 3] = 255; }
    c.putImageData(im, 0, 0);
  });
}
const surface = (o, tile) => { const m = o.clearcoat ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o); m.userData.tile = tile; return m; };
/* plastic laid down in lines: `layers` lines on one tile of `tile` metres */
export function printed(color, o = {}) {
  const N = 256, L = o.layers || 36, r = dice(o.seed || 5), n = cloud(N, 6, (o.seed || 5) + 40), H = new Float32Array(N * N), F = new Float32Array(N * N);
  const row = Array.from({ length: L }, () => [r() - 0.5, r()]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const y = j / N * L, k = Math.floor(y) % L, u = y - Math.floor(y), arch = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
    H[j * N + i] = arch + row[k][0] * 0.5 + n[j * N + i] * 0.25;
    F[j * N + i] = 0.80 + 0.17 * arch + row[k][0] * (o.uneven ?? 0.10) + (n[j * N + i] - 0.5) * 0.08;
  }
  return surface({ map: tint(N, color, F), normalMap: relief(N, H, o.deep || 1.1), roughness: o.roughness ?? 0.52, metalness: 0 }, o.tile || 0.018);
}
/* metal that a tool has passed over; the lines run across the face */
export function milled(color, o = {}) {
  const N = 256, r = dice(o.seed || 9), n = cloud(N, 4, (o.seed || 9) + 3), H = new Float32Array(N * N), F = new Float32Array(N * N), row = Array.from({ length: N }, () => r());
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = row[j] * 0.6 + row[(j + 1) % N] * 0.4; H[j * N + i] = v; F[j * N + i] = 0.9 + 0.1 * v + (n[j * N + i] - 0.5) * 0.10; }
  return surface({ map: tint(N, color, F), normalMap: relief(N, H, o.deep || 0.12), roughness: o.roughness ?? 0.36, metalness: o.metalness ?? 0.82 }, o.tile || 0.03);
}
/* paint, powder coat, cast skin, moulded grain: small bumps and an uneven tone */
export function coated(color, o = {}) {
  const N = 256, a = cloud(N, o.grain || 48, o.seed || 21, 2), b = cloud(N, 5, (o.seed || 21) + 9), F = b.map((v) => 0.93 + (v - 0.5) * (o.uneven ?? 0.12) + 0.03), r = dice((o.seed || 21) + 4);
  for (let k = 0; k < (o.marks || 0); k++) { let x = r() * N, y = r() * N; const d = r() * 6.3, l = 4 + r() * 26, s = r() < 0.5 ? 0.86 : 1.12; for (let e = 0; e < l; e++) { F[(Math.floor(y + N) % N) * N + Math.floor(x + N) % N] *= s; x += Math.cos(d); y += Math.sin(d); } }
  return surface({ map: tint(N, color, F), normalMap: relief(N, a, o.deep || 0.8), roughness: o.roughness ?? 0.45, metalness: o.metalness ?? 0, ...(o.clear ? { clearcoat: o.clear, clearcoatRoughness: 0.25 } : {}) }, o.tile || 0.03);
}
export const plain = (color, roughness = 0.5, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });

/* ---------- shapes ---------- */
/* each face takes the texture from the side it looks to; upright faces keep z upwards, so print lines stay level */
function sides(g, tile) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = V3(), b = V3(), c = V3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); b.sub(a); c.sub(a); b.cross(c).normalize();
    const z = Math.abs(b.z) > 0.9, x = Math.abs(b.x) > Math.abs(b.y);
    for (let k = i; k < i + 3; k++) { uv[k * 2] = (z ? p.getX(k) + p.getY(k) * 0.7 : x ? p.getY(k) : p.getX(k)) / tile; uv[k * 2 + 1] = (z ? p.getY(k) - p.getX(k) * 0.7 : p.getZ(k)) / tile; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
/* equal corners stored once: a third of the bytes in the .glb */
function weld(g) {
  const names = Object.keys(g.attributes), at = new Map(), idx = [], out = names.map(() => []);
  for (let i = 0; i < g.attributes.position.count; i++) {
    let key = ''; for (const n of names) { const a = g.attributes[n], s = n === 'position' ? 1e7 : n === 'normal' ? 500 : 1e5; for (let c = 0; c < a.itemSize; c++) key += Math.round(a.array[i * a.itemSize + c] * s) + ','; }
    let k = at.get(key);
    if (k === undefined) { k = at.size; at.set(key, k); names.forEach((n, j) => { const a = g.attributes[n]; for (let c = 0; c < a.itemSize; c++) out[j].push(a.array[i * a.itemSize + c]); }); }
    idx.push(k);
  }
  const w = new THREE.BufferGeometry(); names.forEach((n, j) => w.setAttribute(n, new THREE.Float32BufferAttribute(out[j], g.attributes[n].itemSize))); w.setIndex(idx);
  return w;
}
export function mesh(geo, mat, o = {}) {
  const g = crease(geo, o.deg ?? 34);
  if (mat.userData.tile && !o.keep) sides(g, mat.userData.tile);
  if (!mat.map) g.deleteAttribute('uv');
  const m = new THREE.Mesh(weld(g), mat);
  if (o.pos) m.position.set(...o.pos);
  if (o.rot) m.rotation.set(...o.rot);
  return m;
}
export function outline(w, h, r, cx = 0, cy = 0, s = new THREE.Shape()) {
  const x = w / 2, y = h / 2, q = Math.min(r, x - 1e-6, y - 1e-6);
  s.moveTo(cx - x + q, cy - y); s.lineTo(cx + x - q, cy - y); s.absarc(cx + x - q, cy - y + q, q, -PI / 2, 0, false);
  s.lineTo(cx + x, cy + y - q); s.absarc(cx + x - q, cy + y - q, q, 0, PI / 2, false);
  s.lineTo(cx - x + q, cy + y); s.absarc(cx - x + q, cy + y - q, q, PI / 2, PI, false);
  s.lineTo(cx - x, cy - y + q); s.absarc(cx - x + q, cy - y + q, q, PI, PI * 1.5, false);
  return s;
}
export const hole = (r, x = 0, y = 0) => new THREE.Path().absarc(x, y, r, 0, PI * 2, true);
export const poly = (pts, s = new THREE.Shape()) => { pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath(); return s; };
/* polygon with rounded corners: [x, y, radius] */
export function soft(pts, s = new THREE.Shape()) {
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = V2(...pts[(i + n - 1) % n]), b = V2(...pts[(i + 1) % n]), q = V2(p[0], p[1]), da = a.sub(q), db = b.sub(q), la = da.length(), lb = db.length(), r = Math.min(p[2] || 0, la / 2.05, lb / 2.05);
    const t0 = q.clone().addScaledVector(da, r / la), t1 = q.clone().addScaledVector(db, r / lb);
    if (i) s.lineTo(t0.x, t0.y); else s.moveTo(t0.x, t0.y);
    if (r) s.quadraticCurveTo(q.x, q.y, t1.x, t1.y);
  });
  s.closePath(); return s;
}
/* a plate of a given outline from z0 to z1, its edges broken by e; the outline is the true size */
export function plate(s, z0, z1, e = 0.0005, curve = 10, steps = 2) {
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: steps, curveSegments: curve });
  g.translate(0, 0, z0 + e); return g;
}
/* the same with the outline drawn in x and z and the thickness from y0 to y1 */
export const front = (s, y0, y1, e, curve, steps) => plate(s, -y1, -y0, e, curve, steps).rotateX(PI / 2);
export const box = (w, d, z0, z1, r = 0.002, e = 0.0005) => plate(outline(w, d, r), z0, z1, e, 6);
/* skin over a row of rings of equally many points, closed at both ends */
export function loft(rings) {
  const n = rings[0].length, pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  for (const j of [0, rings.length - 1]) {
    const c = V3(); rings[j].forEach((p) => c.add(p)); c.multiplyScalar(1 / n); const k = pos.length / 3; pos.push(c.x, c.y, c.z);
    for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; if (j) idx.push(a, b, k); else idx.push(b, a, k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
export const wire = (pts, r, n = 60, k = 12) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(...p)), false, 'centripetal'), n, r, k, false);
/* put something made along +z at a place, looking in a direction */
export function aim(o, at, dir) { o.position.set(...at); o.quaternion.setFromUnitVectors(V3(0, 0, 1), V3(...dir).normalize()); return o; }
/* cap screw, head standing on z = 0: real hexagon socket */
export function screw(r, h, mat, dark) {
  const g = new THREE.Group(), s = new THREE.Shape().absarc(0, 0, r, 0, PI * 2, false), q = r * 0.56, x = new THREE.Path();
  for (let k = 0; k < 6; k++) { const a = -k * PI / 3; if (k) x.lineTo(q * Math.cos(a), q * Math.sin(a)); else x.moveTo(q, 0); }
  x.closePath(); s.holes.push(x);
  g.add(mesh(plate(s, 0, h, r * 0.1, 7, 1), mat), mesh(new THREE.CircleGeometry(q * 1.02, 6), dark, { pos: [0, 0, h * 0.4] }));
  return g;
}
/* cable gland with nut and rubber sleeve, leaving along +z */
export function gland(r, body, rubber) {
  const g = new THREE.Group();
  g.add(mesh(lathe(can(r * 2.1, 0, r * 1.1, r * 0.2, 2), 6), body), mesh(lathe(can(r * 1.75, r, r * 3.2, r * 0.3, 3), 28), body));
  const p = [[0, r * 3]]; for (let k = 0; k < 5; k++) { const z = r * (3 + k * 0.95), q = r * (1.5 - k * 0.07); p.push([q, z], [q, z + r * 0.6], [q * 0.84, z + r * 0.62], [q * 0.84, z + r * 0.94]); } p.push([0, r * 7.8]);
  g.add(mesh(lathe(p, 20), rubber)); return g;
}
/* a printed sticker lying on the plane z = 0 */
export function sticker(w, h, mat, o = {}) { const g = new THREE.PlaneGeometry(w, h); return mesh(g, mat, { keep: true, ...o }); }
export const print = (px, py, draw, o = {}) => new THREE.MeshStandardMaterial({ map: picture(px, py, draw), roughness: o.roughness ?? 0.55, metalness: o.metalness ?? 0, transparent: !!o.clear, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

/* the same on a round body: radius r, the middle at angle a, width in metres along the surface */
export function wrapped(r, a, w, z0, z1, mat, seg = 12) {
  const p = [], uv = [], idx = [], n = w / r;
  for (let k = 0; k <= seg; k++) { const b = a - n / 2 + n * k / seg; for (const e of [0, 1]) { p.push(Math.cos(b) * r, Math.sin(b) * r, e ? z1 : z0); uv.push(k / seg, e); } if (k < seg) idx.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return mesh(g, mat, { keep: true });
}
/* part of a ring, seen from above */
export function arc(r0, r1, a0, a1) { const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); s.closePath(); return s; }
/* cable tie round something that runs along z */
export function tie(r, mat, w = 0.0025) {
  const g = new THREE.Group();
  g.add(mesh(lathe([[r, -w / 2], [r + 0.0009, -w / 2], [r + 0.0009, w / 2], [r, w / 2]], 32), mat), mesh(box(0.0042, 0.0034, -w * 0.8, w * 0.8, 0.0006, 0.0003), mat, { pos: [r + 0.0014, 0, 0] }), mesh(box(0.0055, 0.0012, -w * 0.45, w * 0.45, 0.0003, 0.0002), mat, { pos: [r + 0.0045, 0.0006, 0] }));
  return g;
}

/* ---------- the gripper ---------- */
export const pose = { how: 'stand', turn: 24 };

export function build(_, M) {
  const g = new THREE.Group(), put = (...a) => g.add(mesh(...a));
  const alu = milled(0xd9dcdf, { roughness: 0.4, metalness: 0.7 }), dim = milled(0xaeb3b9, { roughness: 0.42, metalness: 0.8, seed: 3 });
  const black = coated(0x202225, { roughness: 0.46, grain: 64, deep: 0.22, tile: 0.02 }), shaft = plain(0xe9ecef, 0.16, 1), rubber = coated(0x141416, { roughness: 0.92, deep: 0.6 }), bronze = plain(0xb88746, 0.35, 0.9), dark = plain(0x0b0c0e, 0.7), zinc = plain(0x2b2d31, 0.4, 0.6);
  g.add(buildModule(M));

  /* flange between the module and the block */
  put(lathe([[0, 0.0195], [0.0265, 0.0195], [0.027, 0.02], [0.027, 0.0245], [0.0265, 0.025], [0.0225, 0.0254], [0.0225, 0.0305], [0, 0.0305]], 64), alu);
  for (let k = 0; k < 6; k++) { const a = k * PI / 3 + 0.3, s = screw(0.00185, 0.0021, zinc, dark); s.position.set(Math.cos(a) * 0.0247, Math.sin(a) * 0.0247, 0.0249); g.add(s); }

  /* the U: outer 104 x 48 x 65 mm, a window through its foot shows the cooling fins of the motor block */
  const W = 0.052, z0 = 0.030, z1 = 0.0945, zc = 0.0625, xi = 0.0415, D = 0.024;
  const u = soft([[-W, z0, 0.004], [W, z0, 0.004], [W, z1, 0.004], [xi, z1, 0.0012], [xi, zc, 0.006], [-xi, zc, 0.006], [-xi, z1, 0.0012], [-W, z1, 0.004]]);
  u.holes.push(outline(0.066, 0.0185, 0.004, -0.0115, 0.0455, new THREE.Path()));
  put(front(u, -D, D, 0.0007, 8), alu);
  put(new THREE.BoxGeometry(0.065, 0.036, 0.018).translate(-0.0115, 0, 0.0455), dark);
  for (let k = 0; k < 13; k++) put(box(0.0022, 0.0452, 0.0365, 0.0545, 0.0004, 0.0003), dim, { pos: [-0.0415 + k * 0.005, 0, 0] });
  for (const x of [-0.047, 0.047]) for (const y of [-0.0165, 0.0165]) { const s = screw(0.0021, 0.0016, zinc, dark); s.position.set(x, y, z1 - 0.0002); g.add(s); }
  /* maker's plate: supply and stroke direction */
  g.add(sticker(0.0205, 0.0165, print(410, 330, (c, w, h) => {
    c.fillStyle = '#15171a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8dbde'; c.lineWidth = 5; c.strokeRect(12, 12, w - 24, h - 24);
    c.fillStyle = '#eceef0'; c.font = '600 92px Arial'; c.textAlign = 'center'; c.fillText('24 V', w / 2 - 34, 128); c.fillRect(w / 2 + 88, 84, 62, 8); for (let k = 0; k < 3; k++) c.fillRect(w / 2 + 88 + k * 23, 106, 15, 8);
    c.lineWidth = 9; c.strokeStyle = '#eceef0'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(w / 2 + s * 24, 220); c.lineTo(w / 2 + s * 140, 220); c.moveTo(w / 2 + s * 108, 192); c.lineTo(w / 2 + s * 142, 220); c.lineTo(w / 2 + s * 108, 248); c.stroke(); }
  }, { roughness: 0.4, metalness: 0.2 }), { pos: [0.0375, -D - 0.00012, 0.0455], rot: [PI / 2, 0, 0] }));

  /* scale of the opening along the front edge */
  g.add(sticker(0.080, 0.0052, print(1600, 104, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#1a1c1f'; c.textAlign = 'center'; c.font = '600 46px Arial';
    for (let k = -38; k <= 38; k++) { const x = w / 2 + k * 20, l = k % 10 ? k % 5 ? 26 : 38 : 52; c.fillRect(x - 2.5, 0, 5, l); if (k % 10 === 0) c.fillText(String(Math.abs(k) * 2), x, 100); }
  }, { clear: true, roughness: 0.5 }), { pos: [0, -D - 0.0001, 0.0594], rot: [PI / 2, 0, 0] }));

  /* shafts, and the screw with its two threads */
  const alongX = (p, seg = 28) => lathe(p, seg).rotateY(PI / 2), zs = 0.0785;
  for (const y of [-0.0155, 0.0155]) { put(alongX(can(0.0042, -0.0535, 0.0535, 0.0005, 2)), shaft, { pos: [0, y, zs] }); put(alongX([[0.0043, -0.0528], [0.0062, -0.0528], [0.0062, -0.0518], [0.0043, -0.0518]], 24), zinc, { pos: [0, y, zs] }); }
  const th = [[0, -0.042]]; for (let k = 0; k < 42; k++) { const x = -0.042 + k * 0.002; th.push([0.0031, x], [0.0039, x + 0.0007], [0.0039, x + 0.0012], [0.0031, x + 0.0019]); } th.push([0, 0.0421]);
  put(alongX(th, 18), plain(0x9ea3a9, 0.3, 0.95), { pos: [0, 0, zs] });
  put(alongX(can(0.0075, -0.0530, -0.0515, 0.0004, 2), 32), zinc, { pos: [0, 0, zs] });

  /* carriages and fingers */
  for (const s of [-1, 1]) {
    const c = new THREE.Group(), cx = s * 0.0255; g.add(c);
    const add = (...a) => c.add(mesh(...a));
    const cs = soft([[cx - 0.011, 0.0665, 0.002], [cx + 0.011, 0.0665, 0.002], [cx + 0.011, 0.0945, 0.002], [cx - 0.011, 0.0945, 0.002]]);
    add(front(cs, -0.0225, 0.0225, 0.0006, 5), black);
    /* the carriage is slit below the shaft and clamps its bushings with two screws; a white line shows the opening on the scale */
    for (const y of [-1, 1]) { for (const z of [0.0705, 0.0885]) c.add(aim(screw(0.0017, 0.0012, zinc, dark), [cx - s * 0.0045, y * 0.0225, z], [0, y, 0])); add(new THREE.BoxGeometry(0.0007, 0.0006, 0.0085).translate(cx + s * 0.0030, y * 0.02245, 0.0708), dark); }
    add(new THREE.BoxGeometry(0.0008, 0.0003, 0.0060).translate(cx - s * 0.0105, -0.02262, 0.0697), plain(0xf2f3f1, 0.5));
    for (const e of [-1, 1]) { for (const y of [-0.0155, 0.0155]) add(alongX(can(0.0064, -0.0008, 0.0008, 0.0003, 1), 24), dark, { pos: [cx + e * 0.0112, y, zs] }); add(alongX(can(0.0066, -0.0014, 0.0014, 0.0004, 1), 6), bronze, { pos: [cx + e * 0.0116, 0, zs] }); }
    /* finger: foot with two screws, web, and a tip that carries the pad */
    const X = (x) => s * x, f = [[0.0375, 0.0946, 0.001], [0.0375, 0.1015, 0.002], [0.0310, 0.1030, 0.006], [0.0268, 0.1500, 0.003], [0.0245, 0.1660, 0.002], [0.0185, 0.1660, 0.0015], [0.0185, 0.1180, 0.001], [0.0165, 0.1130, 0.003], [0.0150, 0.0946, 0.001]].map((p) => [X(p[0]), p[1], p[2]]);
    if (s < 0) f.reverse();
    const fs = soft(f), slot = [[0.0222, 0.1100, 0.0018], [0.0270, 0.1100, 0.0018], [0.0243, 0.1420, 0.0014], [0.0222, 0.1420, 0.0014]].map((p) => [X(p[0]), p[1], p[2]]);
    fs.holes.push(soft(slot, new THREE.Path()));
    add(front(fs, -0.0115, 0.0115, 0.0007, 6), alu);
    for (const y of [-0.0072, 0.0072]) { const q = screw(0.0026, 0.003, zinc, dark); q.position.set(X(0.0343), y, 0.1012); c.add(q); }
    for (const z of [0.1235, 0.1595]) { const q = screw(0.0018, 0.0012, zinc, dark); aim(q, [X(z < 0.13 ? 0.0290 : 0.0252), 0, z], [s, 0, 0.09]); c.add(q); }
    /* ribbed rubber */
    const r = [[0.0187, 0.1190], [0.0140, 0.1190]]; for (let k = 0; k < 11; k++) { const z = 0.1200 + k * 0.0041; r.push([0.0128, z], [0.0128, z + 0.0026], [0.0142, z + 0.0031], [0.0142, z + 0.0037]); } r.push([0.0140, 0.1660], [0.0187, 0.1660]);
    const rs = r.map((p) => [X(p[0]), p[1]]); if (s > 0) rs.reverse();
    add(front(poly(rs), -0.0105, 0.0105, 0.0002, 2, 1), rubber, { deg: 20 });
  }

  /* belt cover on the right, with its four screws */
  put(plate(outline(0.043, 0.0605, 0.009), 0, 0.0125, 0.0022, 8, 4).rotateX(PI / 2).rotateZ(PI / 2), black, { pos: [W, 0, 0.0625] });
  for (const y of [-0.0155, 0.0155]) for (const z of [0.0388, 0.0862]) { const s = screw(0.0018, 0.0014, plain(0xc9ccd0, 0.3, 0.9), dark); aim(s, [W + 0.0123, y, z], [1, 0, 0]); g.add(s); }

  /* cable from the flange into the motor end of the block */
  const gl = gland(0.0026, zinc, rubber); aim(gl, [-W, 0.004, 0.0455], [-1, 0, 0]); g.add(gl);
  put(wire([[-0.070, 0.004, 0.0455], [-0.079, 0.003, 0.0445], [-0.0845, 0.001, 0.036], [-0.078, -0.001, 0.0265], [-0.060, -0.001, 0.0225], [-0.040, 0, 0.0222], [-0.026, 0, 0.0222]], 0.0026, 70), rubber);
  put(lathe(can(0.0042, 0, 0.007, 0.0008), 20).rotateY(-PI / 2), zinc, { pos: [-0.0262, 0, 0.0222] });
  return g;
}
