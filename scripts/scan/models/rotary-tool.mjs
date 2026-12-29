/* Rotary tool: all turned and milled from aluminium. A slim spindle motor in a dark blue anodised sleeve, held by the split clamp of a raw flange;
   collet, nut and a carbide burr in front. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { buildModule, crease } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 30 };

export function build(_, M) {
  const g = new THREE.Group(), NAVY = 0x15317c;
  g.add(buildModule(M));
  const alu = lined(0xd3d6da, 0.3, 0.9, 0.35, 8, 0.05), steel = lined(0xc9cdd2, 0.24, 0.95, 0.2, 7, 0.05), carbide = lined(0xa9aeb5, 0.26, 0.95, 0.2, 6, 0.06);
  const black = stuff({ color: 0x191b1e, roughness: 0.42, metalness: 0.6 }), dark = stuff({ color: 0x0c0e10, roughness: 0.8 }), rubber = grain(0x1b1d20, 0.85, 0.8, 0.06, 10), brass = lined(0xd2a552, 0.28, 0.95, 0.2, 6, 0.05);

  /* flange with a step, four screws */
  part(g, turned([[0, 19.5], [29, 19.5, 0.5], [29, 24.6, 0.7], [20.6, 24.6, 0.5], [20.6, 27], [0, 27]], 96), alu, null, null, 24);
  for (const a of [83, 173, 263, 353]) screw(g, black, dark, 3, [Math.cos(a * RAD) * 24.8, Math.sin(a * RAD) * 24.8, 24.5]);
  /* split clamp: ring with two ears, slit, two screws through them */
  const ring = new THREE.Shape(), r0 = 13.2, r1 = 19.6, w = 6.4, slit = 0.9, a1 = Math.asin(w / r1), a0 = Math.asin(slit / r0);
  ring.moveTo(29.5, slit); ring.lineTo(29.5, w - 1.2); ring.lineTo(28.3, w); ring.lineTo(Math.cos(a1) * r1, w); ring.absarc(0, 0, r1, a1, TAU - a1, false); ring.lineTo(28.3, -w); ring.lineTo(29.5, -w + 1.2); ring.lineTo(29.5, -slit); ring.lineTo(Math.cos(a0) * r0, -slit); ring.absarc(0, 0, r0, TAU - a0, a0, true); ring.closePath();
  const clamp = group(g, null, [0, 0, -52]);
  part(clamp, plate(ring, 19, 0.5, 40), alu, [0, 0, 27]);
  for (const z of [31.6, 41.4]) { screw(clamp, black, dark, 3, [24.6, -w, z], [90, 0, 0]); part(clamp, new THREE.CylinderGeometry(1.5, 1.5, 3, 14), black, [24.6, 0, z]); }
  part(clamp, turned([[0, 0], [2.9, 0], [2.9, 2.2, 0.3], [0, 2.2]], 6), steel, [24.6, w - 0.1, 31.6], [-90, 0, 0]);
  part(clamp, turned([[0, 0], [2.9, 0], [2.9, 2.2, 0.3], [0, 2.2]], 6), steel, [24.6, w - 0.1, 41.4], [-90, 0, 0]);

  /* the sleeve. Rings of air holes behind and in front, a knurled band, lettering cut into the anodising */
  const z0 = 30, z1 = 134, prof = [[0, z0], [13, z0, 0.6], [13, 58.6, 0.3], [12.2, 59.2, 0.2], [12.2, 60.4, 0.2], [13, 61, 0.3], [13, 96, 0.3], [12.2, 96.6, 0.2], [12.2, 97.8, 0.2], [13, 98.4, 0.3], [13, 112, 3], [10.2, 124, 3], [10.2, 133.2, 0.6], [9.2, z1, 0.3], [0, z1]];
  const S = 12, art = sheet(z0, z1, TAU * 13, S, NAVY, ({ pen, cut, X, Y, rnd }) => {
    for (let y = 0; y < Y(z0); y++) { pen.globalAlpha = rnd() * 0.10; pen.fillStyle = rnd() < 0.5 ? '#000' : '#7f9ae0'; pen.fillRect(0, y, X(360), 1); cut.globalAlpha = 0.18 * rnd(); cut.fillStyle = '#fff'; cut.fillRect(0, y, X(360), 1); }
    pen.globalAlpha = cut.globalAlpha = 1;
    for (const [zs, n, r, o] of [[[52, 55.4], 14, 1.15, 0], [[117.4], 10, 1.25, 9]]) zs.forEach((z, j) => { for (let i = 0; i < n; i++) for (const [c, f, k] of [[pen, '#c3cbe0', 1.22], [pen, '#04070f', 1], [cut, '#000', 1]]) { c.fillStyle = f; c.beginPath(); c.ellipse(X(o + (i + j / 2) * 360 / n), Y(z), r * S * k, r * S * k, 0, 0, TAU); c.fill(); } });
    /* engraved through the anodising: the collet and the speed */
    pen.fillStyle = '#dfe5f2'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.font = '700 46px Arial'; pen.fillText('ER11', X(285), Y(106.6));
    pen.font = '700 25px Arial'; pen.fillText('max. 30 000 1/min', X(285), Y(102.4));
    for (let i = 0; i < 50; i++) { pen.globalAlpha = 0.1 + rnd() * 0.25; pen.strokeStyle = '#cfd8ee'; pen.lineWidth = 0.7 + rnd(); const x = rnd() * X(360), y = rnd() * Y(z0), q = rnd() * 6.3, l = 5 + rnd() * 26; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); pen.stroke(); }
    pen.globalAlpha = 1;
  }, 0.02, 1.6);
  part(g, turned(prof, 80, true), stuff({ roughness: 0.32, metalness: 0.55, ...art }));
  /* knurled ring, natural colour */
  const kn = [[12.8, 66.5], [13.7, 67.2]]; for (let i = 0; i <= 14; i++) kn.push([13.8, 67.6 + i * 0.9]); kn.push([13.7, 80.6], [12.8, 81.3], [12.8, 66.5]);
  part(g, turned(kn, 144, false, (a, z, r) => (r > 13.75 ? 0.42 * Math.max(Math.cos(36 * a + (z - 67) * 1.745), Math.cos(36 * a - (z - 67) * 1.745)) : 0)), alu, null, null, 20);
  for (const z of [59.8, 97.2]) part(g, new THREE.TorusGeometry(12.6, 0.95, 8, 56), rubber, [0, 0, z], null, 70);

  /* spindle nose, collet nut with flats, collet */
  part(g, turned([[0, 133], [6.2, 133], [6.2, 138.4, 0.4], [0, 138.4]], 40), steel);
  part(g, turned([[0, 138], [9.6, 138, 0.5], [9.6, 140.4, 0.4], [8.9, 140.8], [8.9, 150.6, 0.6], [6.3, 154.4, 0.4], [4.4, 154.4, 0.2], [4.4, 153.4], [0, 153.4]], 48, false, (a, z, r) => (r > 8.6 && r < 9.2 ? 9.0 * (Math.min(1, 0.905 / Math.cos(((a + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6)) - 1) : 0)), steel, null, null, 20);
  part(g, turned([[0, 152], [4.2, 152], [4.2, 155.2, 0.4], [0, 155.2]], 32), brass);
  for (let i = 0; i < 4; i++) part(g, block(1.6, 0.4, 0.3, 0.1, 0.05), dark, [Math.cos(i * TAU / 4) * 3.4, Math.sin(i * TAU / 4) * 3.4, 155.2], [0, 0, i * 90]);

  /* the burr: tree shape with round nose, fourteen flutes with a slight twist */
  part(g, turned([[0, 150], [3, 150], [3, 172.5], [0, 172.5]], 28), steel);
  const bp = [[0, 171], [3.2, 171.2]]; for (let i = 0; i <= 26; i++) { const t = i / 26, z = 172 + t * 21, r = t < 0.12 ? 3.2 + (5.4 - 3.2) * Math.sqrt(1 - (1 - t / 0.12) ** 2) : 5.4 * Math.sqrt(Math.max(0, 1 - ((t - 0.12) / 0.88) ** 2.3)) * 0.92 + 0.43 * (1 - t); bp.push([r, z]); } bp.push([0, 193.3]);
  part(g, turned(bp, 140, false, (a, z, r) => { const q = (((14 * a) / TAU + (z - 171) * 0.105) % 1 + 1) % 1; return r < 1 ? 0 : -1.05 * Math.min(1, r / 4.4) * (q < 0.24 ? 1 - q / 0.24 : (q - 0.24) / 0.76) ** 1.3; }), carbide, null, null, 22);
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
