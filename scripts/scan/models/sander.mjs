/* Random-orbit sander: a palm sander in its own blue housing. The grip on top was cut off flat and a milled plate screwed on; the dust port and its short hose stayed.
   Used: there is wood dust in the corners. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { buildModule, crease } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 26 };

export function build(_, M) {
  const g = new THREE.Group(), BLUE = 0x1f56a8;
  g.add(buildModule(M));
  const alu = lined(0xcfd3d8, 0.36, 0.92, 0.35, 9, 0.05), black = stuff({ color: 0x191b1e, roughness: 0.42, metalness: 0.6 }), dark = stuff({ color: 0x0f1114, roughness: 0.75 }), zinc = stuff({ color: 0xc4c8cc, roughness: 0.32, metalness: 1 });
  const rubber = grain(0x25282c, 0.84, 1.3, 0.12, 10), hose = grain(0x2f3338, 0.6, 0.5, 0.06, 12), hook = grain(0x3a3f45, 0.95, 2.6, 0.2, 7);

  /* milled plate between the module and the cut housing */
  part(g, turned([[0, 19.5], [28.4, 19.5, 0.4], [28.4, 21.5], [36.5, 21.5, 0.5], [36.5, 27, 0.6], [0, 27]], 96), alu, null, null, 24);

  /* the housing: narrow for the hand, wide over the fan */
  const lobes = (a, z) => 1.1 * Math.cos(3 * (a - Math.PI / 2)) * Math.max(0, 1 - Math.abs(z - 52) / 26);
  const body = hull([[27, 34.5, 34.5, 2], [34, 37, 37, 2.05], [48, 38.6, 38.6, 2.1], [62, 36.6, 36.6, 2.05], [72, 40.5, 40.5, 2], [82, 45.8, 45.8, 2], [92, 47, 47, 2], [99, 46, 46, 2]], lobes);
  const wells = [[210, 79], [330, 79], [90, 79]];
  const face = sheet(27, 99, 290, 7, BLUE, ({ pen, cut, X, Y, S, rnd }) => {
    const both = (k, p, f) => { for (const [c, s] of [[cut, k], [pen, p]]) { c.fillStyle = s; f(c); } };
    both('#383838', 'rgba(4,16,44,.75)', (c) => c.fillRect(0, Y(67.4), X(360), 4));
    for (const a of [0.5, 180, 359.5]) both('#383838', 'rgba(4,16,44,.6)', (c) => c.fillRect(X(a) - 2, Y(67), 4, Y(27)));
    for (const m of [235, 305, 125]) for (let k = 0; k < 8; k++) both('#101010', '#071633', (c) => { c.beginPath(); c.roundRect(X(m - 12 + k * 3.4), Y(95), 1.9 * S, 10 * S, 6); c.fill(); });
    for (const [a, z] of wells) both('#202020', '#0b2a5c', (c) => { c.beginPath(); c.ellipse(X(a), Y(z), 3.6 * S * 1.05, 3.6 * S, 0, 0, TAU); c.fill(); });
    /* figures of the speed wheel */
    pen.fillStyle = '#f2f5fa'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.font = '700 26px Arial'; pen.fillText('6', X(281), Y(76)); pen.fillText('1', X(259), Y(76));
    pen.beginPath(); pen.moveTo(X(263.5), Y(75.2)); pen.lineTo(X(277), Y(74.4)); pen.lineTo(X(277), Y(77.6)); pen.lineTo(X(263.5), Y(76.8)); pen.fill();
    /* dust in the grooves, scratches */
    for (let i = 0; i < 5200; i++) { const z = 67.6 + rnd() ** 2.6 * 31; pen.globalAlpha = 0.04 + rnd() * 0.15; pen.fillStyle = '#e9d3ae'; const s = 0.4 + rnd() ** 3 * 1.6; pen.beginPath(); pen.arc(rnd() * X(360), Y(z), s, 0, TAU); pen.fill(); }
    const v = pen.createLinearGradient(0, Y(67.6), 0, Y(74)); v.addColorStop(0, 'rgba(233,211,174,.42)'); v.addColorStop(1, 'rgba(233,211,174,0)'); pen.globalAlpha = 1; pen.fillStyle = v; pen.fillRect(0, Y(74), X(360), Y(67.6) - Y(74));
    for (let i = 0; i < 60; i++) { pen.globalAlpha = 0.08 + rnd() * 0.2; pen.strokeStyle = '#b9cdf0'; pen.lineWidth = 0.8 + rnd(); const x = rnd() * X(360), y = rnd() * Y(27), q = rnd() * 6.3, l = 6 + rnd() * 40; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); pen.stroke(); }
    pen.globalAlpha = 1;
  }, 0.07, 2.0);
  part(g, body.geo(96, 40, 1.5, 2), stuff({ roughness: 0.42, ...face }));
  for (const [a, z] of wells) cross(g, zinc, dark, 2.5, ...on(body, a, z, 0.8));
  for (const a of [218, 322, 98, 0, 180]) { const [p, r] = on(body, a, 31, 0.6); screw(g, black, dark, 3, p, r); }
  /* rubber where the palm was */
  for (const m of [270, 30, 150]) {
    part(g, patch(body, [m, 47], field(m, 48.5, 42, 13, 3.4, 60), 1.2, 0.08), rubber, null, null, 50);
    for (const z of [40, 45.5, 51]) part(g, patch(body, [m, z], field(m, z, 30, 0.9, 3, 24), 1.9, 0.4), rubber, null, null, 60);
  }
  /* speed wheel */
  part(g, turned([[0, -2], [6.4, -2], [6.4, 2, 0.5], [0, 2]], 40, false, (a, z, r) => (r > 5 ? 0.35 * Math.cos(20 * a) : 0)), hose, [0, -36.9, 71], [0, 0, 0], 20);

  /* dust port with a cuff and a piece of hose */
  const out = group(g, [38, 0, 88], [0, 78, 0]);
  part(out, turned([[0, 0], [14.5, 0], [14.5, 20], [15.8, 21, 0.4], [15.8, 25, 0.5], [0, 25]], 48), stuff({ roughness: 0.42, color: BLUE }));
  part(out, turned([[0, 22], [17.6, 22, 0.6], [17.6, 33, 0.8], [16.6, 34], [0, 34]], 40, false, (a, z, r) => (r > 17 ? 0.35 * Math.cos(24 * a) : 0)), rubber);
  const ribs = [[0, 33]];
  for (let k = 0; k < 7; k++) ribs.push([14.2, 34 + k * 3.4, 0.4], [16.6, 35 + k * 3.4, 0.7], [16.6, 36.2 + k * 3.4, 0.7], [14.2, 37.2 + k * 3.4, 0.4]);
  ribs.push([13.2, 58, 0.3], [13.2, 45], [0, 45]);
  part(out, turned(ribs, 40), hose);

  /* skirt, pad, abrasive */
  part(g, turned([[0, 97], [44.4, 97], [45.6, 98.5, 0.5], [44.6, 100, 0.5], [46.8, 101.6, 0.6], [45.4, 103.2, 0.5], [48.4, 105, 0.6], [49, 107.6, 0.6], [0, 107.6]], 64), rubber);
  part(g, turned([[0, 108], [56, 108, 1], [61.6, 110.4, 1.4], [62, 119, 1.2], [0, 119]], 96), rubber);
  part(g, turned([[0, 119], [62.2, 119], [62.2, 120.6], [0, 120.6]], 96), hook);
  const holes = [[0, 0, 5], ...Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * TAU / 8) * 32.5, Math.sin((i + 0.5) * TAU / 8) * 32.5, 5])];
  const paper = disc(62.5); for (const [x, y, r] of holes) hole(paper, x, y, r);
  const [pg, pm] = sticker(paper, 8, (c) => {
    const r = dice(9); c.fillStyle = '#8a4027'; c.fillRect(-70, -70, 140, 140);
    for (let i = 0; i < 60000; i++) { c.globalAlpha = 0.25 + r() * 0.5; c.fillStyle = ['#5f2512', '#b8643f', '#441a0b', '#d79a78'][Math.floor(r() * 4)]; const s = 0.12 + r() * 0.22; c.fillRect(r() * 126 - 63, r() * 126 - 63, s, s); }
    for (let i = 0; i < 260; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 58; c.globalAlpha = 0.03 + r() * 0.09; c.fillStyle = '#efdcb8'; c.beginPath(); c.ellipse(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 7, 0.4 + r() * 1.4, a + 1.57, 0, TAU); c.fill(); }
    c.globalAlpha = 0.35; c.strokeStyle = '#efdcb8'; c.lineWidth = 1.2; for (const [x, y, q] of holes) { c.beginPath(); c.arc(x, y, q + 0.4, 0, TAU); c.stroke(); }
    c.globalAlpha = 1;
  }, { roughness: 0.9 });
  part(g, pg, pm, [0, 0, 121.55]);
  part(g, plate((() => { const s = disc(62.5); for (const [x, y, r] of holes) hole(s, x, y, r); return s; })(), 0.9, 0.1, 48), stuff({ color: 0xb98a62, roughness: 0.9 }), [0, 0, 120.6]);
  for (const [x, y] of holes) part(g, new THREE.CircleGeometry(5.1, 24), dark, [x, y, 120.7]);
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
