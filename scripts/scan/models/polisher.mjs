/* Polisher: a housing sintered in dark grey nylon round a bought outrunner motor, a yellow powder-coated guard ring, and a thick foam pad of the kind sold for car paint. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { buildModule, crease } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 30 };

export function build(_, M) {
  const g = new THREE.Group();
  g.add(buildModule(M));
  const nylon = grain(0x43474c, 0.88, 1.7, 0.13, 8), yellow = grain(0xf7c40c, 0.4, 0.6, 0.02, 18), black = stuff({ color: 0x191b1e, roughness: 0.42, metalness: 0.6 }), dark = stuff({ color: 0x0f1114, roughness: 0.75 });
  const steel = lined(0xc3c8ce, 0.3, 0.95, 0.2, 8, 0.05), plastic = grain(0x1d2024, 0.55, 0.5, 0.05, 12), copper = lined(0xb5642c, 0.36, 0.7, 1.4, 5, 0.22), bell = lined(0xd2d6da, 0.3, 0.85, 0.3, 9, 0.05);

  /* foot: as wide as the module where the board sits, then a cone with cooling ribs that widens to the motor */
  const flare = (z) => { const t = Math.min(1, Math.max(0, (z - 38) / 32)); return 29.4 + 9.6 * t * t * (3 - 2 * t); };
  const ribs = (a, z, r) => { if (r < 26 || z < 32 || z > 68) return 0; const f = Math.min(1, (z - 32) / 3, (68 - z) / 3), s = Math.cos(20 * a); return -2.7 * f * (0.5 - 0.5 * Math.tanh(s * 5)); };
  const zs = Array.from({ length: 15 }, (_, i) => [flare(30 + i * 2.86), 30 + i * 2.86]);
  part(g, turned([[0, 19.5], [29.4, 19.5, 0.8], ...zs, [39, 71, 1], [36.6, 73, 1], [0, 73]], 160, false, ribs), nylon, null, null, 30);
  /* a smooth field across the ribs with the sense of rotation and the speed */
  const [lg, lm] = sticker(oblong(25, 13, 2), 26, (c) => {
    c.fillStyle = '#f7c81c'; c.fillRect(-20, -20, 40, 40); c.strokeStyle = c.fillStyle = '#16181b'; c.lineWidth = 0.35; c.strokeRect(-11.6, -5.6, 23.2, 11.2);
    c.lineWidth = 1.3; c.beginPath(); c.arc(-6.6, 0.2, 3.3, -0.35, Math.PI * 1.35, false); c.stroke();
    c.save(); c.translate(-6.6 + 3.3 * Math.cos(Math.PI * 1.35), 0.2 + 3.3 * Math.sin(Math.PI * 1.35)); c.rotate(Math.PI * 1.85); c.beginPath(); c.moveTo(2.5, 0); c.lineTo(-0.5, -1.9); c.lineTo(-0.5, 1.9); c.fill(); c.restore();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 4.6px Arial'; c.fillText('2500', 4.6, -1.3); c.font = '700 2.7px Arial'; c.fillText('max. 1/min', 4.6, 2.9);
  });
  const lab = group(group(g, null, [0, 0, -84]), [0, 0, 38.5]), V = (x, y, z) => new THREE.Vector3(x, y, z);
  lab.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));            /* read with the pad up */
  part(lab, block(28, 16, 4.6, 3, 0.8), nylon, [0, 0, 28.6]);
  part(lab, lg, lm, [0, 0, 30.95]);
  /* open bay with the motor in it, between four posts */
  part(g, turned([[0, 72], [16.5, 72], [16.5, 82], [0, 82]], 40), dark);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = group(g, [Math.cos(a) * 20, Math.sin(a) * 20, 77.4], [0, 0, a / RAD]); part(c, block(9.4, 7.4, 6.6, 2.4, 1.2), copper); }
  part(g, turned([[0, 80.6], [26, 80.6, 0.5], [26, 84.5], [25.5, 85], [26, 85.5], [26, 97, 1.4], [19, 99, 0.6], [0, 99]], 72), bell);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; part(g, block(3.4, 1.5, 0.3, 0.7, 0.1), dark, [Math.cos(a) * 21.4, Math.sin(a) * 21.4, 98.62], [0, -16, a / RAD]); }
  for (let i = 0; i < 4; i++) { const c = group(g, null, [0, 0, 57 + i * 90]); part(c, block(6, 17, 31, 2.2, 0.6), nylon, [32.6, 0, 86.5]); }
  /* guard ring */
  const up = group(g, [0, 0, 7]);
  part(up, turned([[25, 93], [41, 93, 2], [49.4, 99.5, 3], [49.4, 107.6, 1.2], [47, 107.6, 0.7], [47, 101, 2.4], [41.4, 97.6, 1.6], [25, 97.6], [25, 93]], 72), yellow);
  part(up, turned([[0, 95], [25.4, 95], [25.4, 102], [0, 102]], 64), nylon);
  for (let i = 0; i < 4; i++) { const a = (12 + i * 90) * RAD; screw(up, black, dark, 4, [Math.cos(a) * 37, Math.sin(a) * 37, 93.2], [180, 0, 0]); }
  /* spindle nut and the backing plate with its ribs */
  const head = group(g, [0, 0, 3.4]);
  part(up, turned([[0, 100], [8.4, 100], [8.4, 107, 0.4], [12, 107.6, 0.4], [12, 113, 0.6], [0, 113]], 6), steel, null, null, 24);
  part(head, turned([[0, 112], [17, 112, 1], [21, 114, 1], [56, 116, 1.2], [59, 118, 1], [59, 121], [0, 121]], 72), plastic);
  for (let i = 0; i < 12; i++) { const c = group(head, null, [0, 0, i * 30]); part(c, new THREE.BoxGeometry(33, 2, 3), plastic, [37.5, 0, 114.9], [0, -3.3, 0]); }
  part(head, turned([[0, 121], [60, 121], [60, 122.6], [0, 122.6]], 72), dark);
  /* the foam pad: waffle on the face, round shoulders, a hole in the middle to find the centre by */
  const R = 66, S = R - 7, z0 = 122.6, z1 = 153, N = 72, pos = [], uv = [], idx = [], foam = pores(0xf2a11a);
  const face = (x, y) => {
    const r = Math.hypot(x, y), k = Math.PI / 11, w = (Math.abs(Math.sin(x * k)) * Math.abs(Math.sin(y * k))) ** 0.5, e = Math.min(1, Math.max(0, (r - S + 7) / 7)), h = Math.min(1, Math.max(0, (r - 5) / 8));
    return z1 - 1.1 - (3.8 * (1 - w) - 1.1) * (1 - e * e) * h - 8 * (1 - h * h * (3 - 2 * h));
  };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / N * 2 - 1, x = u * Math.sqrt(1 - v * v / 2) * S, y = v * Math.sqrt(1 - u * u / 2) * S; pos.push(x, y, face(x, y)); uv.push(x, y); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
  const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); top.setIndex(idx);
  part(head, top, foam, null, null, 60);
  part(head, turned([[0, z0], [R - 5, z0], [R - 1.4, z0 + 4, 3], [R, z1 - 9, 6], [R - 0.6, z1 - 1.1, 7], [S - 0.4, z1 - 1.1], [0, z1 - 14]], 80), foam, null, null, 60);
  return fuse(g);
}

/* open-cell foam: dark pores of all sizes */
function pores(color) {
  const r = dice(21), n = 512, dots = Array.from({ length: 5200 }, () => [r() * n, r() * n, 0.8 + r() ** 2 * 3.4, r()]);
  const paint = (c, back, f) => { c.fillStyle = back; c.fillRect(0, 0, n, n); for (const [x, y, s, k] of dots) { c.fillStyle = f(k); c.beginPath(); c.ellipse(x, y, s, s * (0.6 + 0.4 * k), k * 6, 0, TAU); c.fill(); } };
  return stuff({ roughness: 0.96, map: picture(canvas(n, n, (c) => paint(c, mix(color, 0), (k) => `rgba(92,84,62,${0.12 + k * 0.3})`))), normalMap: relief(n, n, canvas(n, n, (c) => paint(c, '#c0c0c0', (k) => `rgba(0,0,0,${0.3 + k * 0.5})`)), 1.5) }, [34, 34]);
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

/* something laid on a hull: a rubber pad, a button, a label. outline: [degrees, z] round the middle [degrees, z] */
function patch(h, mid, outline, high, soft = 0.16, deep = 0.6) {
  const n = outline.length, pos = [], uv = [], idx = [], steps = [0, 0.3, 0.55, 0.78, 1 - soft, 1 - soft * 0.55, 1 - soft * 0.2, 1, 1], lift = [1, 1, 1, 1, 1, 0.9, 0.6, 0, -deep / high];
  const as = outline.map((o) => o[0]), zs = outline.map((o) => o[1]), a0 = Math.min(...as), a1 = Math.max(...as), z0 = Math.min(...zs), z1 = Math.max(...zs);
  steps.forEach((s, j) => { for (let i = 0; i < n; i++) {
    const a = mid[0] + (outline[i][0] - mid[0]) * s, z = mid[1] + (outline[i][1] - mid[1]) * s, p = h.point(a * RAD, z), m = h.normal(a * RAD, z), k = high * lift[j];
    pos.push(p[0] + m[0] * k, p[1] + m[1] * k, p[2] + m[2] * k); uv.push((a - a0) / (a1 - a0), (z - z0) / (z1 - z0));
  } });
  for (let j = 0; j < steps.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; if (j) idx.push(a, a + n, b); idx.push(b, a + n, b + n); }
  const m = h.normal(mid[0] * RAD, mid[1]), P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), t = P(n * 3 + (n >> 2)).sub(P(n * 3)).cross(P(n * 4).sub(P(n * 3)));
  const A = P(idx[3]), nn = P(idx[4]).sub(A).cross(P(idx[5]).sub(A));
  if (nn.dot(new THREE.Vector3(...m)) < 0) for (let k = 0; k < idx.length; k += 3) { const v = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = v; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData.whole = true;
  return g;
}

/* outline of a rounded field, for patch() */
function field(a, z, wa, hz, k = 3.2, n = 56) {
  return Array.from({ length: n }, (_, i) => { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t); return [a + wa * Math.sign(c) * Math.abs(c) ** (2 / k), z + hz * Math.sign(s) * Math.abs(s) ** (2 / k)]; });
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

/* plastic or powder coat with a fine grain. speck: how much the colour varies; deep: how much the surface does */
function grain(color, roughness, deep = 0.5, speck = 0.05, size = 14, metalness = 0) {
  const r = dice(color + 7), n = 256, H = Float32Array.from({ length: n * n }, () => r());
  const at = (x, y) => { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += H[((y + j + n) % n) * n + (x + i + n) % n]; return s / 9; };
  return stuff({ roughness, metalness, map: picture(canvas(n, n, (c) => { c.fillStyle = mix(color, 0); c.fillRect(0, 0, n, n); for (let i = 0; i < 5200; i++) { c.globalAlpha = r() * speck; c.fillStyle = r() < 0.5 ? '#000' : '#fff'; const s = 1 + r() * 2.4; c.fillRect(r() * n, r() * n, s, s); } })), normalMap: relief(n, n, at, deep) }, [size, size]);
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
