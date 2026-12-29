/* Vacuum head: a hand-held vacuum in red, taken apart: the grip and the battery are gone, the fan, the clear dust cup and the flat nozzle with its brush stayed.
   The port on the side takes the hose of a workshop vacuum when the cup is too small. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { buildModule, crease } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 38 };

export function build(_, M) {
  const g = new THREE.Group(), RED = 0xc3202c;
  g.add(buildModule(M));
  const red = grain(RED, 0.36, 0.35, 0.02, 20), white = grain(0xe3e2dd, 0.5, 0.6, 0.03, 14), dark = stuff({ color: 0x15171a, roughness: 0.8 }), grey = grain(0x55595f, 0.6, 0.6, 0.05, 12), hose = grain(0x6b7077, 0.55, 0.5, 0.05, 12);
  const clear = stuff({ color: 0xdfeaf0, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }), rim = stuff({ color: 0xcfdde4, roughness: 0.1, transparent: true, opacity: 0.55 });
  const steel = stuff({ color: 0xc9cdd1, roughness: 0.3, metalness: 1 });

  /* fan housing with its outlet slots all round */
  const slots = (a, z, r) => { if (r < 32 || z < 34 || z > 50) return 0; return Math.cos(22 * a) > 0.1 ? -2.4 * Math.min(1, (z - 34) / 1.2, (50 - z) / 1.2) : 0; };
  part(g, turned([[0, 19.5], [30.5, 19.5, 1], [33.6, 27, 6], [33.6, 33.9], [33.6, 34.05], [33.6, 35.3], [33.6, 40], [33.6, 44.6], [33.6, 48.8], [33.6, 49.95], [33.6, 50.1], [33.6, 58, 1.2], [0, 58]], 176, false, slots), white, null, null, 28);
  part(g, turned([[31.0, 33], [31.6, 33], [31.6, 51], [31.0, 51], [31.0, 33]], 64), dark);
  /* red bayonet ring with grips */
  part(g, turned([[0, 57.6], [34.8, 57.6, 0.8], [35.4, 59, 0.6], [35.4, 66.4, 0.8], [33.2, 67.4, 0.5], [0, 67.4]], 120, false, (a, z, r) => (r > 34.6 && z > 58.8 && z < 66.6 ? 0.55 * Math.max(-0.4, Math.min(0.6, 1.6 * Math.cos(40 * a))) : 0)), red, null, null, 26);

  /* the cup: clear wall, rims, scale */
  const cup = [[31.8, 67], [32.4, 69, 1], [32.4, 112, 1.2], [30.6, 112], [30.6, 68], [31.8, 67]];
  part(g, turned(cup, 64), clear);
  for (const z of [68.6, 111]) part(g, new THREE.TorusGeometry(31.6, 1, 8, 56), rim, [0, 0, z], null, 70);
  const [sg, sm] = scale(32.5, 74, 100, 0, 34);
  part(g, sg, sm);
  /* pleated filter in a red cage */
  part(g, turned([[0, 67], [15.6, 67], [15.6, 96.5], [0, 96.5]], 180, false, (a, z, r) => (r > 15 ? 1.7 * (Math.abs(((a / TAU * 36) % 1) - 0.5) * 2 - 1) : 0)), grain(0xf1efe8, 0.95, 0.8, 0.04, 8), null, null, 20);
  part(g, turned([[0, 96], [16.4, 96, 0.8], [16.4, 99, 0.8], [6, 101.5, 1], [0, 101.5]], 48), red);
  part(g, turned([[0, 67], [17.2, 67], [17.2, 69.6, 0.6], [0, 69.6]], 48), red);
  /* what it has picked up: chips and curls at the bottom of the cup */
  const r = dice(77), woods = [0xd6ab6c, 0xc18f4e, 0xe5c793, 0xa87840].map((c) => stuff({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
  part(g, turned([[16, 67.3], [30.3, 67.3], [30.3, 71], [27, 73.4], [21, 72.4], [16.4, 70], [16, 67.3]], 40, false, (a, z) => (z > 70 ? 0.6 * Math.sin(5 * a) : 0)), grain(0xcda468, 0.95, 3, 0.5, 9));
  for (let i = 0; i < 110; i++) {
    const a = r() * TAU, d = 19 + r() * 10, z = 70.4 + r() * (r() < 0.25 ? 9 : 4.4), m = woods[Math.floor(r() * 4)], q = [r() * 360, r() * 360, r() * 360];
    if (r() < 0.4) part(g, new THREE.CylinderGeometry(1.1 + r() * 0.7, 1.4 + r() * 0.7, 1 + r() * 1.4, 9, 1, true, 0, 3 + r() * 3), m, [Math.cos(a) * d, Math.sin(a) * d, z], q);
    else part(g, new THREE.BoxGeometry(1 + r() * 2.6, 0.7 + r() * 1.2, 0.25), m, [Math.cos(a) * d, Math.sin(a) * d, z], q);
  }

  /* side port, stub of hose, clamp */
  const port = group(g, [27, 0, 92], [0, 62, 0]);
  part(port, turned([[0, 1], [13.4, 1], [13.4, 12, 0.5], [14.8, 12.6, 0.3], [14.8, 15, 0.5], [0, 15]], 44), red);
  const ribs = [[0, 14.6]]; for (let k = 0; k < 7; k++) ribs.push([12.2, 15.2 + k * 3.5, 0.5], [14.4, 16.4 + k * 3.5, 0.8], [14.4, 17.3 + k * 3.5, 0.8], [12.2, 18.6 + k * 3.5, 0.5]); ribs.push([11.2, 40, 0.3], [11.2, 20], [0, 20]);
  part(port, turned(ribs, 32), hose);

  /* neck and flat nozzle, open at the end */
  part(g, turned([[0, 111.4], [33.4, 111.4, 0.8], [34, 113, 0.6], [34, 117.6, 1], [31, 119.4, 1], [0, 119.4]], 88), red);
  const form = between([[118, 23, 23, 2.0], [124, 22, 20, 2.1], [134, 27, 14.5, 2.6], [146, 41, 11.4, 4], [156, 49, 10.6, 6], [172, 51, 10.6, 8]]);
  const loop = (z, off, zz = z) => { const [, w, d, n] = form(z), N = 80; return Array.from({ length: N }, (_, i) => { const a = i / N * TAU, W = w + off, D = d + off, k = 2 / n, c = Math.cos(a), s = Math.sin(a); return [W * Math.sign(c) * Math.abs(c) ** k, D * Math.sign(s) * Math.abs(s) ** k, zz]; }); };
  const rings = []; for (let i = 0; i <= 24; i++) rings.push(loop(118 + i * 2.21, 0)); rings.push(loop(172, 0), loop(172, -0.5, 172.5), loop(172, -2, 172.5)); for (const z of [170, 162, 154]) rings.push(loop(z, -2.4));
  part(g, skin(rings), red, null, null, 40);
  part(g, plate(outline(loop(156, -2.3)), 1, 0.1), dark, [0, 0, 155]);
  for (const x of [-26, 0, 26]) part(g, block(1.6, 17, 14, 0.5, 0.3), red, [x, 0, 164]);
  /* moulded ribs on the flat of the nozzle, two screws */
  for (const s of [-1, 1]) for (const x of [-30, -15, 0, 15, 30]) part(g, block(2, 1.6, 13, 0.8, 0.5), red, [x, s * 10.5, 161]);
  for (const s of [-1, 1]) for (const x of [-16, 16]) cross(g, steel, dark, 2.4, [x, s * 13.4, 141], [s * -80, 0, 0]);

  /* brush strip: a grey carrier each side of the mouth, three rows of nylon bristles that stand in tufts */
  const bp = [], bu = [], bi = [];
  for (const s of [-1, 1]) {
    part(g, block(98, 3.4, 5, 1.4, 0.5), grey, [0, s * 12.2, 170]);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 88; i++) {
      const tuft = Math.sin(Math.floor(i / 4) * 12.9898 + k * 4.1 + s) * 0.5, x = -46.6 + i * 93.2 / 87 + (r() - 0.5) * 0.5, y = s * (11.3 + k * 0.9), len = 12.2 + r() * 1.5 - k * 0.5;
      const lx = (tuft * 0.08 + (r() - 0.5) * 0.06) * len, ly = s * (0.02 + k * 0.07 + (r() - 0.5) * 0.04) * len, q = r() * TAU, c = bp.length / 3;
      for (const [rad, h] of [[0.54, 0], [0.4, 1]]) for (let j = 0; j < 3; j++) { const a = q + j * TAU / 3; bp.push(x + lx * h + Math.cos(a) * rad, y + ly * h + Math.sin(a) * rad, 171.5 + len * h); bu.push(j / 3, h); }
      for (let j = 0; j < 3; j++) { const n = (j + 1) % 3; bi.push(c + j, c + n, c + 3 + j, c + n, c + 3 + n, c + 3 + j); }
      bi.push(c + 3, c + 4, c + 5, c + 2, c + 1, c);
    }
  }
  part(g, outward(bp, bu, bi), stuff({ color: 0x1a1c20, roughness: 0.55 }), null, null, 130);
  return fuse(g);
}

/* printed scale on the outside of a round cup: lines on a strip of the wall, between two heights */
function scale(rad, z0, z1, from, wide) {
  const h = new THREE.CylinderGeometry(rad, rad, z1 - z0, 14, 1, true, 0, wide * RAD).rotateX(Math.PI / 2).rotateZ(from * RAD).translate(0, 0, (z0 + z1) / 2);
  h.userData.whole = true;
  return [h, stuff({ roughness: 0.5, transparent: true, depthWrite: false, map: picture(canvas(192, 256, (c) => { c.clearRect(0, 0, 192, 256); c.fillStyle = '#c3202c'; for (let i = 0; i < 9; i++) c.fillRect(20, 14 + i * 28, i % 4 ? 46 : 84, 7); c.font = '700 40px Arial'; c.textBaseline = 'middle'; c.fillText('MAX', 108, 20); })) })];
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

/* cross-head screw of a moulded housing: low dome with a dark cross */
function cross(to, mat, dark, r, pos, rot) {
  const g = group(to, pos, rot);
  part(g, turned([[0, 0], [r, 0], [r * 0.92, r * 0.28, r * 0.2], [0, r * 0.42]], 20), mat, null, null, 50);
  for (const a of [45, 135]) part(g, block(r * 1.15, r * 0.24, 0.12, 0.05, 0.02), dark, [0, 0, r * 0.42], [0, 0, a]);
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
