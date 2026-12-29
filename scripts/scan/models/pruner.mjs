/* Pruning shears: a housing designed and printed in orange round a bought gear motor, with a bypass head of laser-cut steel. The motor turns a pinion, the pinion the toothed
   lobe of the blade; the hook stands still. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { buildModule, crease } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 36 };

export function build(_, M) {
  const g = new THREE.Group(), P = 137;
  g.add(buildModule(M));
  const orange = layers(0xf0641a, 0.5, 0.5, 1.0), oxide = lined(0x33383e, 0.4, 0.75, 0.22, 9, 0.05), steel = lined(0xaab1b9, 0.27, 0.9, 0.18, 7, 0.04), ground = lined(0xfbfcfd, 0.2, 0.35, 0.3, 4, 0.05);
  const zinc = stuff({ color: 0xc9cdd1, roughness: 0.3, metalness: 1 }), black = stuff({ color: 0x191b1e, roughness: 0.42, metalness: 0.6 }), dark = stuff({ color: 0x0c0e10, roughness: 0.8 });

  /* foot and the two halves of the housing */
  part(g, turned([[0, 19.5], [28.6, 19.5, 0.3], [28.6, 24.5, 0.2], [26.6, 26.5, 0.2], [0, 26.5]], 80), orange);
  for (const a of [0, 90, 180, 270]) screw(g, black, dark, 3, [Math.cos(a * RAD) * 24.2, Math.sin(a * RAD) * 24.2, 26.4]);
  const keys = [[26, 20.4, 18.4, 5.6], [29, 19, 17, 5], [40, 19.4, 17.2, 5], [62, 22.4, 18.6, 6], [88, 22.4, 18.6, 6], [101, 20, 15.6, 5.5], [111, 17.4, 12.6, 4.6], [112, 16.6, 11.8, 4.2]];
  for (const s of [-1, 1]) part(g, skin(keys.map(([z, w, d, c]) => [[-w + c, s * d, z], [w - c, s * d, z], [w, s * (d - c), z], [w, s * 0.2, z], [-w, s * 0.2, z], [-w, s * (d - c), z]])), orange, null, null, 12);
  part(g, skin(keys.map(([z, w]) => [[-w + 0.7, -0.4, z + (z > 111 ? -0.5 : 0)], [w - 0.7, -0.4, z + (z > 111 ? -0.5 : 0)], [w - 0.7, 0.4, z + (z > 111 ? -0.5 : 0)], [-w + 0.7, 0.4, z + (z > 111 ? -0.5 : 0)]])), dark, null, null, 12);

  /* bosses with the screws that hold the halves together, nuts on the other side */
  for (const [x, z, y] of [[-15.6, 63.5, 18.6], [15.6, 63.5, 18.6], [-15.6, 86.5, 18.6], [15.6, 86.5, 18.6]]) {
    part(g, plate(hole(disc(4.4), 0, 0, 3.0), 1.6, 0.35, 20), orange, [x, -y + 0.1, z], [90, 0, 0]);
    screw(g, black, dark, 3, [x, -y + 0.9, z], [90, 0, 0]);
    part(g, plate(hole(disc(4.4), 0, 0, 3.0, 6), 1.6, 0.35, 20), orange, [x, y - 0.1, z], [-90, 0, 0]);
    part(g, turned([[0, 0], [2.9, 0], [2.9, 1.2, 0.3], [1.5, 1.2], [1.4, 0.4], [0, 0.4]], 6), zinc, [x, y - 0.1, z], [-90, 0, 0]);
  }
  /* air for the motor */
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) part(g, block(20, 1.9, 0.3, 0.9, 0.1), dark, [0, s * (17.22 + k * 0.236), 40 + k * 3.7], [s * -93.6, 0, 0]);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) part(g, block(9, 1.9, 0.3, 0.9, 0.1), dark, [s * 22.35, 0, 68 + k * 4.6], [0, 90, 90]);

  /* mind your fingers */
  const tri = new THREE.Shape(), R = 9.4, q = 1.6;
  for (let i = 0; i < 3; i++) { const a = 90 * RAD + i * TAU / 3; tri.absarc(Math.cos(a) * (R - 2 * q), Math.sin(a) * (R - 2 * q), q, a - TAU / 6, a + TAU / 6, false); }
  tri.closePath();
  const [tg, tm] = sticker(tri, 30, (c) => {
    c.fillStyle = '#15130c'; c.fillRect(-20, -20, 40, 40);
    c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = '#ffd21c'; c.lineWidth = 1.2; c.beginPath(); for (let i = 0; i < 3; i++) { const a = -90 * RAD + i * TAU / 3; c.lineTo(Math.cos(a) * 5.9, Math.sin(a) * 5.9); } c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = c.fillStyle = '#15130c'; c.lineCap = 'round'; c.lineWidth = 0.85; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 1.7, -3.4); c.lineTo(-s * 1.35, 1.2); c.stroke(); c.beginPath(); c.arc(-s * 1.75, 2.1, 0.95, 0, TAU); c.stroke(); }
  });
  part(g, tg, tm, [0, -18.75, 73.2], [90, 0, 0]);

  /* the head. In the plane of the hand: x to the hook, z to the tip, the pivot at the origin */
  const head = group(g, [0, 0, P]);
  const hook = new THREE.Shape();
  hook.moveTo(-12.5, -34); hook.lineTo(12.5, -34); hook.lineTo(14.5, -13); hook.bezierCurveTo(19, -6, 33, 4, 37, 20); hook.bezierCurveTo(40.5, 35, 37, 50, 28.4, 60.6); hook.bezierCurveTo(26.5, 62.8, 23.4, 61.6, 24.2, 58.4); hook.bezierCurveTo(28.4, 46, 28.6, 32, 22.6, 22.6); hook.bezierCurveTo(17, 15.6, 6, 15.6, 0, 15.4); hook.absarc(0, 0, 15.4, Math.PI / 2, Math.PI * 1.02, false); hook.lineTo(-12.5, -34);
  part(head, plate(hook, 4, 0.7, 14).rotateX(Math.PI / 2), oxide, [0, 4.3, 0]);
  for (const x of [-7.6, 7.6]) { part(head, turned([[0, 0], [4.4, 0], [4.4, 2.4, 0.4], [0, 2.4]], 6), zinc, [x, 4.2, -20], [-90, 0, 0]); }
  const cutter = group(head, null, [0, -40, 0]), lobe = new THREE.Shape(), teeth = 17, from = 178, span = 116;
  lobe.moveTo(14.5 * Math.cos(-30 * RAD), 14.5 * Math.sin(-30 * RAD)); lobe.absarc(0, 0, 14.5, -30 * RAD, 160 * RAD, false);
  for (let i = 0; i < teeth; i++) for (const [f, r] of [[0.05, 21.2], [0.3, 24.6], [0.62, 24.6], [0.88, 21.2]]) { const a = (from + (i + f) * span / teeth) * RAD; lobe.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  lobe.closePath();
  part(cutter, plate(lobe, 3.05, 0.25, 26).rotateX(Math.PI / 2), steel, [0, 0.1, 0]);
  const st = through([[-14.2, -2, 10, -3], [-12.6, 6, 14.2, 4], [-7.4, 17, 19.4, 14], [-0.6, 29, 23.4, 27], [6.6, 41, 25.4, 40], [14.4, 52, 25.4, 52], [20.6, 60.4, 24.2, 61], [23.0, 63.4, 23.4, 63.6]], 5);
  part(cutter, blade(st, 3, 7, 0.1, -1), steel, null, null, 12);
  part(cutter, bevel(st.slice(5), 3, 7, 0.1, -1), ground, null, null, 50);
  /* pivot: washer with locking teeth, bolt, nut */
  part(head, plate(outline(Array.from({ length: 36 }, (_, i) => { const r = i % 2 ? 8.4 : 9.5, a = i / 36 * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; })), 1.3, 0.2), black, [0, -2.9, 0], [90, 0, 0]);
  part(head, turned([[0, 0], [6.6, 0], [6.6, 4.4, 0.5], [5.4, 5.0, 0.4], [0, 5.0]], 6), zinc, [0, -4.2, 0], [90, 12, 0], 20);
  part(head, turned([[0, 0], [3, 0], [3, 1.8, 0.5], [0, 1.8]], 24), zinc, [0, -9.1, 0], [90, 0, 0]);
  part(head, turned([[0, 0], [7.4, 0], [7.4, 4.6, 0.6], [0, 5]], 6), zinc, [0, 4.2, 0], [-90, 0, 0], 20);
  return fuse(g);
}

/* ---------- helpers. Lengths in millimetres; part() turns them into metres ---------- */
const TAU = Math.PI * 2, RAD = Math.PI / 180;

function dice(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

/* put a mesh together: geometry in millimetres, sharp edges kept, texture laid on in millimetres */
function part(to, geo, mat, pos, rot, deg = 34) {
  const per = mat.userData.per, uv = geo.attributes.uv, p = geo.attributes.position;
  if (per && !geo.userData.whole) for (let i = 0; i < uv.count; i++) {
    if (mat.userData.upright) uv.setXY(i, (p.getX(i) + p.getY(i) * 0.7) / per[0], p.getZ(i) / per[1]);
    else uv.setXY(i, uv.getX(i) / per[0], uv.getY(i) / per[1]);
  }
  geo.scale(0.001, 0.001, 0.001);
  const m = new THREE.Mesh(crease(geo, deg), mat);
  if (pos) m.position.set(pos[0] / 1000, pos[1] / 1000, pos[2] / 1000);
  if (rot) m.rotation.set(rot[0] * RAD, rot[1] * RAD, rot[2] * RAD);
  to.add(m);
  return m;
}
const group = (to, pos, rot) => { const g = new THREE.Group(); if (pos) g.position.set(pos[0] / 1000, pos[1] / 1000, pos[2] / 1000); if (rot) g.rotation.set(rot[0] * RAD, rot[1] * RAD, rot[2] * RAD); to.add(g); return g; };

/* a closed skin over rings of equal length; the first and last ring are filled */
function skin(rings, whole) {
  const N = rings[0].length, L = rings.length, pos = [], uv = [], idx = [], z0 = rings[0][0][2], z1 = rings[L - 1][0][2];
  let run = 0;
  rings.forEach((r, j) => {
    if (j) run += Math.hypot(...[0, 1, 2].map((k) => (r[0][k] + r[N >> 1][k] - rings[j - 1][0][k] - rings[j - 1][N >> 1][k]) / 2)) || Math.abs(r[0][0] - rings[j - 1][0][0]);
    let u = 0;
    for (let i = 0; i <= N; i++) {
      const p = r[i % N], q = r[(i + N - 1) % N];
      if (i) u += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      pos.push(...p); uv.push(whole ? i / N : u, whole ? (p[2] - z0) / (z1 - z0) : run);
    }
  });
  const W = N + 1;
  for (let j = 0; j < L - 1; j++) for (let i = 0; i < N; i++) { const a = j * W + i, b = a + 1; idx.push(a, b, a + W, b, b + W, a + W); }
  for (const j of [0, L - 1]) {
    const c = pos.length / 3, m = [0, 0, 0];
    for (const p of rings[j]) for (let k = 0; k < 3; k++) m[k] += p[k] / N;
    pos.push(...m); uv.push(whole ? 0.5 : 0, whole ? (j ? 1 : 0) : run * (j ? 1 : 0));
    for (let i = 0; i < N; i++) { const a = j * W + i; if (j) idx.push(a, a + 1, c); else idx.push(a + 1, a, c); }
  }
  return outward(pos, uv, idx, whole);
}

/* triangles that look out of the solid, whichever way it was wound */
function outward(pos, uv, idx, whole) {
  let v = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (v < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.whole = !!whole;
  return g;
}

/* a turned part about z. profile: [radius, z, corner radius] along the outline, from the axis back to the axis */
function turned(profile, seg = 64, whole, wave) {
  const pts = [];
  profile.forEach((p, i) => {
    const a = profile[i - 1], b = profile[i + 1];
    if (!p[2] || !a || !b) return pts.push([p[0], p[1]]);
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), d = Math.min(p[2], la * 0.48, lb * 0.48), n = p[2] < 0.6 ? 2 : p[2] < 1.5 ? 3 : 5;
    const s = [p[0] + (a[0] - p[0]) / la * d, p[1] + (a[1] - p[1]) / la * d], e = [p[0] + (b[0] - p[0]) / lb * d, p[1] + (b[1] - p[1]) / lb * d];
    for (let k = 0; k <= n; k++) { const t = k / n, q = 1 - t; pts.push([q * q * s[0] + 2 * q * t * p[0] + t * t * e[0], q * q * s[1] + 2 * q * t * p[1] + t * t * e[1]]); }
  });
  const pos = [], uv = [], idx = [], n = pts.length, big = Math.max(...pts.map((p) => p[0])), zs = pts.map((p) => p[1]), lo = Math.min(...zs), hi = Math.max(...zs), run = [0];
  for (let j = 1; j < n; j++) run[j] = run[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
  for (let j = 0; j < n; j++) for (let i = 0; i <= seg; i++) {
    const a = (i % seg) / seg * TAU, r = Math.max(0, pts[j][0] + (wave ? wave(a, pts[j][1], pts[j][0]) : 0));
    pos.push(Math.cos(a) * r, Math.sin(a) * r, pts[j][1]);
    uv.push(whole ? i / seg : i / seg * TAU * big, whole ? (pts[j][1] - lo) / (hi - lo) : run[j]);
  }
  const W = seg + 1;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * W + i;
    if (pts[j][0] > 1e-6) idx.push(a, a + 1, a + W);
    if (pts[j + 1][0] > 1e-6) idx.push(a + 1, a + W + 1, a + W);
  }
  return outward(pos, uv, idx, whole);
}

/* values between keys [z, a, b, ...]: smooth, and never beyond the keys */
function between(keys) {
  const K = keys.map((k) => k.slice()), n = K.length, m = K.map((k, i) => k.map((v, c) => {
    if (!i || i === n - 1) { const j = i ? i - 1 : 0; return (K[j + 1][c] - K[j][c]) / (K[j + 1][0] - K[j][0]); }
    const s = (k[c] - K[i - 1][c]) / (k[0] - K[i - 1][0]), t = (K[i + 1][c] - k[c]) / (K[i + 1][0] - k[0]);
    return s * t <= 0 ? 0 : 2 * s * t / (s + t);
  }));
  return (z) => {
    let i = 0;
    while (i < n - 2 && z > K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], t = Math.min(1, Math.max(0, (z - K[i][0]) / h)), a = 2 * t ** 3 - 3 * t * t + 1, b = t ** 3 - 2 * t * t + t, c = 3 * t * t - 2 * t ** 3, d = t ** 3 - t * t;
    return K[i].map((v, k) => a * v + b * h * m[i][k] + c * K[i + 1][k] + d * h * m[i + 1][k]);
  };
}

/* a moulded body. keys: [z, half width, half depth, squareness (2 is an ellipse), shift in x, shift in y] */
function hull(keys, bump) {
  const at = between(keys.map((k) => [k[0], k[1], k[2], k[3] || 2, k[4] || 0, k[5] || 0])), z0 = keys[0][0], z1 = keys[keys.length - 1][0];
  const point = (a, z, off = 0, zz = z) => {
    const [, w, d, n, cx, cy] = at(z), c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c / (w + off)) ** n + Math.abs(s / (d + off)) ** n) ** (-1 / n) + (bump ? bump(a, z) : 0);
    return [cx + c * r, cy + s * r, zz];
  };
  const normal = (a, z) => {
    const p = point(a - 0.02, z), q = point(a + 0.02, z), r = point(a, Math.max(z0, z - 0.5)), s = point(a, Math.min(z1, z + 0.5));
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [s[0] - r[0], s[1] - r[1], s[2] - r[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    return n.map((x) => x / l);
  };
  const geo = (N = 72, L = 48, f0 = 1.5, f1 = 1.5, whole = true) => {
    const rings = [], ring = (z, off, zz) => Array.from({ length: N }, (_, i) => point(i / N * TAU, z, off, zz)), e = 5;
    for (let k = 0; k < e; k++) { const t = k / e * Math.PI / 2; rings.push(ring(z0, -f0 * (1 - Math.sin(t)), z0 + f0 * (1 - Math.cos(t)))); }
    for (let k = 0; k <= L; k++) { const z = z0 + f0 + (z1 - f1 - z0 - f0) * k / L; rings.push(ring(z, 0, z)); }
    for (let k = e - 1; k >= 0; k--) { const t = k / e * Math.PI / 2; rings.push(ring(z1, -f1 * (1 - Math.sin(t)), z1 - f1 * (1 - Math.cos(t)))); }
    return skin(rings, whole);
  };
  return { at, point, normal, geo, z0, z1 };
}

/* a curve through points of any size */
function through(p, n = 8, shut) {
  const out = [], L = p.length, at = (i) => (shut ? p[(i + L) % L] : p[Math.min(L - 1, Math.max(0, i))]);
  for (let i = 0; i < (shut ? L : L - 1); i++) for (let k = 0; k < n; k++) {
    const t = k / n, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    out.push(b.map((v, j) => 0.5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t ** 3)));
  }
  if (!shut) out.push(p[L - 1].slice());
  return out;
}

/* a flat part cut from sheet or bar: outline in xy, thickness from z = 0 up, edges broken by e */
function plate(shape, t, e = 0.3, curve = 16) {
  return new THREE.ExtrudeGeometry(shape, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: curve }).translate(0, 0, e);
}
const outline = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
const hole = (shape, x, y, r, sides) => { const h = new THREE.Path(); if (sides) h.setFromPoints(Array.from({ length: sides }, (_, i) => new THREE.Vector2(x + Math.cos(-i / sides * TAU) * r, y + Math.sin(-i / sides * TAU) * r))); else h.absarc(x, y, r, 0, TAU, true); shape.holes.push(h); return shape; };

function disc(r) { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, TAU, false); return s; }

function oblong(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2, q = Math.min(r, x, y);
  s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.absarc(x - q, -y + q, q, -Math.PI / 2, 0); s.lineTo(x, y - q); s.absarc(x - q, y - q, q, 0, Math.PI / 2);
  s.lineTo(-x + q, y); s.absarc(-x + q, y - q, q, Math.PI / 2, Math.PI); s.lineTo(-x, -y + q); s.absarc(-x + q, -y + q, q, Math.PI, Math.PI * 1.5);
  return s;
}

/* a block with round edges, middle at the origin */
const block = (w, d, h, r = 1.5, e = 0.5) => plate(oblong(w, d, r), h, e, 4).translate(0, 0, -h / 2);

/* a blade in the xz plane. stations: [back x, back z, edge x, edge z]; inner face at y, thickness towards side, ground over g mm from the edge */
function blade(st, t, g, y, side) {
  return skin(st.map(([bx, bz, ex, ez]) => {
    const l = Math.hypot(bx - ex, bz - ez) || 1, k = Math.min(0.96, g / l), gx = ex + (bx - ex) * k, gz = ez + (bz - ez) * k, q = 0.35 / Math.max(l, 0.4), o = y + side * t;
    return [[bx, y, bz], [bx, o - side * 0.35, bz], [bx + (ex - bx) * q, o, bz + (ez - bz) * q], [gx, o, gz], [ex, y + side * 0.12, ez], [ex, y, ez]];
  }));
}

/* the freshly ground face of such a blade, as a skin of its own */
function bevel(st, t, g, y, side) {
  return skin(st.map(([bx, bz, ex, ez]) => {
    const k = Math.min(0.96, g / (Math.hypot(bx - ex, bz - ez) || 1)), gx = ex + (bx - ex) * k, gz = ez + (bz - ez) * k;
    return [[gx, y + side * (t + 0.05), gz], [ex, y + side * 0.2, ez], [ex, y + side * 0.03, ez], [gx, y + side * (t - 0.3), gz]];
  }));
}

/* socket head screw standing on z = 0, for a thread of d mm */
function screw(to, mat, dark, d, pos, rot) {
  const g = group(to, pos, rot), r = d * 0.9, h = d * 0.95;
  part(g, plate(hole(disc(r), 0, 0, d * 0.47, 6), h, d * 0.07, 9), mat);
  part(g, new THREE.CircleGeometry(d * 0.5, 6).translate(0, 0, h * 0.4), dark);
  return g;
}

/* a cable or hose along points */
function run(to, mat, pts, r, seg = 40, round = 12) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), g = new THREE.TubeGeometry(c, seg, r, round);
  return part(to, g, mat, null, null, 70);
}

/* turn something that stands on z so that it stands on a hull at angle a (degrees) and height z: position and rotation */
function on(h, a, z, sink = 0) {
  const p = h.point(a * RAD, z), n = h.normal(a * RAD, z), e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-Math.sin(a * RAD), Math.cos(a * RAD), 0), new THREE.Vector3(...n).cross(new THREE.Vector3(-Math.sin(a * RAD), Math.cos(a * RAD), 0)).normalize(), new THREE.Vector3(...n)));
  return [p.map((v, i) => v - n[i] * sink), [e.x / RAD, e.y / RAD, e.z / RAD]];
}

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
function picture(c, colour = true) {
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/* normal map from heights (a function of the pixel, or a grey canvas) */
function relief(w, h, src, strength) {
  const H = new Float32Array(w * h);
  if (typeof src === 'function') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = src(x, y);
  else { const d = src.getContext('2d').getImageData(0, 0, w, h).data; for (let i = 0; i < w * h; i++) H[i] = d[i * 4] / 255; }
  return picture(canvas(w, h, (c) => {
    const im = c.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nx = (H[y * w + (x + w - 1) % w] - H[y * w + (x + 1) % w]) * strength, ny = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * strength, l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
      d[i] = 127.5 + 127.5 * nx / l; d[i + 1] = 127.5 + 127.5 * ny / l; d[i + 2] = 127.5 + 127.5 / l; d[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }), false);
}
const stuff = (o, per, upright) => { const m = new THREE.MeshStandardMaterial(o); if (per) m.userData.per = per; if (upright) m.userData.upright = true; return m; };
const mix = (hex, k) => { const c = new THREE.Color(hex), t = new THREE.Color(k < 0 ? 0 : 0xffffff); return '#' + c.lerp(t, Math.abs(k)).getHexString(); };

/* printed plastic: layers of lay mm along z, no two quite alike */
function layers(color, lay = 0.45, roughness = 0.5, deep = 1.1) {
  const r = dice(color + 3), k = 32, px = 16, n = k * px, off = Array.from({ length: k }, () => (r() - 0.5)), tone = Array.from({ length: k }, () => (r() - 0.5));
  return stuff({ roughness, map: picture(canvas(8, n, (c) => { for (let y = 0; y < n; y++) { const i = Math.floor(y / px), t = Math.abs((y % px) / px - 0.5) * 2; c.fillStyle = mix(color, tone[i] * 0.09 - 0.20 * t ** 5); c.fillRect(0, y, 8, 1); } })),
    normalMap: relief(8, n, (x, y) => { const i = Math.floor(y / px), t = ((y % px) + 0.5) / px * 2 - 1; return Math.sqrt(Math.max(0, 1 - t * t * 0.92)) * 3 + off[i] * 0.8; }, deep) }, [8, k * lay], true);
}

/* metal from the lathe or with a brushed face: fine lines across v */
function lined(color, roughness = 0.34, metalness = 1, deep = 0.4, size = 10, vary = 0.05) {
  const r = dice(color + 11), n = 256, h = Array.from({ length: n }, () => r());
  return stuff({ roughness, metalness, map: picture(canvas(n, n, (c) => { for (let y = 0; y < n; y++) { c.fillStyle = mix(color, (h[y] - 0.5) * vary * 2); c.fillRect(0, y, n, 1); } for (let i = 0; i < 90; i++) { c.globalAlpha = r() * vary; c.fillStyle = r() < 0.5 ? '#fff' : '#000'; c.fillRect(r() * n, r() * n, 20 + r() * 90, 1); } })), normalMap: relief(8, n, (x, y) => h[y], deep) }, [size, size]);
}

/* a full picture for a hull or turned part: X(degrees), Y(z) give the place on the canvas, S pixels per millimetre along z */
function sheet(z0, z1, girth, S, colour, draw, grit = 0.10, strength = 1.6) {
  const w = Math.min(2048, Math.round(girth * S / 64) * 64), h = Math.round((z1 - z0) * S), X = (a) => (a / 360) * w, Y = (z) => h - (z - z0) / (z1 - z0) * h, r = dice(5);
  const map = canvas(w, h, (c) => { c.fillStyle = mix(colour, 0); c.fillRect(0, 0, w, h); }), high = canvas(w, h, (c) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); });
  const pen = map.getContext('2d'), cut = high.getContext('2d');
  draw({ pen, cut, X, Y, S, W: w, H: h, rnd: r });
  const im = cut.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) im.data[i * 4] += (r() - 0.5) * 255 * grit;
  cut.putImageData(im, 0, 0);
  return { map: picture(map), normalMap: relief(w, h, high, strength) };
}

/* a printed or cut picture of its own on a flat outline (mm), S pixels per millimetre; the origin of the drawing is the middle of the outline */
function sticker(shape, S, draw, o = {}) {
  const g = new THREE.ShapeGeometry(shape, 48), uv = g.attributes.uv, p = g.attributes.position;
  g.computeBoundingBox();
  const b = g.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / w, (p.getY(i) - b.min.y) / h);
  g.userData.whole = true;
  return [g, stuff({ roughness: 0.45, ...o, map: picture(canvas(Math.round(w * S), Math.round(h * S), (c) => { c.translate(-b.min.x * S, b.max.y * S); c.scale(S, S); draw(c, b); })) })];
}

/* one mesh for each material, so that the file has a dozen parts and not hundreds; the module stays as it is */
function fuse(g) {
  const [coupling, ...rest] = g.children, by = new Map();
  g.updateMatrixWorld(true);
  for (const top of rest) top.traverse((o) => { if (o.isMesh) (by.get(o.material) || by.set(o.material, []).get(o.material)).push(o); });
  const out = new THREE.Group(); out.add(coupling);
  for (const [mat, list] of by) {
    const n = list.reduce((s, o) => s + o.geometry.attributes.position.count, 0), all = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2) };
    let k = 0;
    for (const o of list) { const q = o.geometry.applyMatrix4(o.matrixWorld).attributes; for (const a of ['position', 'normal', 'uv']) all[a].set(q[a].array, k * q[a].itemSize); k += q.position.count; }
    const b = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'uv']) b.setAttribute(a, new THREE.BufferAttribute(all[a], a === 'uv' ? 2 : 3));
    out.add(new THREE.Mesh(b, mat));
  }
  return out;
}
