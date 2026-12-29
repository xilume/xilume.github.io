/* Kitchen turner, 28 cm: moulded in one piece from glass-filled nylon, with a soft grip moulded over the handle.
   The leaf is 3 mm thick, slotted, a little hollow across, and runs out thin at the front edge; the neck flattens into it.
   Origin at the end of the handle, +z towards the edge of the leaf, y up. It lies like a low arch, on the front edge and the end of the handle.
   The helpers for bent sheet and moulded parts are exported: the other tools of plastic and wood use them too. */
export const pose = { how: 'lie', turn: 182, roll: 0 };
export const mm = 0.001;
export const noise = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* a flat part: outline with holes in x and s (along the tool), thickness in y; cut at the given lines so that it can be bent, then warped */
export function plate(THREE, shape, { thick, edge, steps = 2, curve = 10, cutS = [], cutX = [], warp = (p) => p, uv, sharp = 40 }) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * edge, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: steps, curveSegments: curve }).toNonIndexed(), a = g.attributes.position;
  let tris = [];
  for (let i = 0; i < a.count; i += 3) tris.push([0, 1, 2].map((k) => [a.getX(i + k), -(a.getZ(i + k) - thick / 2 + edge), a.getY(i + k)]));
  /* a cut is a place, or [place, from, to]: then it only runs between two lines of the other direction, which must be cuts themselves and lie where the part stays flat */
  const cut = (axis, line) => {
    const next = [], [at, lo, hi] = Array.isArray(line) ? line : [line, -Infinity, Infinity], other = 2 - axis;
    for (const t of tris) {
      const d = t.map((p) => { const v = p[axis] - at; return Math.abs(v) < 1e-7 ? 0 : v; }), mid = (t[0][other] + t[1][other] + t[2][other]) / 3;
      if (mid < lo || mid > hi || !(d.some((v) => v > 0) && d.some((v) => v < 0))) { next.push(t); continue; }
      const up = [], down = [];
      for (let k = 0; k < 3; k++) {
        const p = t[k], q = t[(k + 1) % 3], e = d[k], f = d[(k + 1) % 3];
        if (e >= 0) up.push(p); if (e <= 0) down.push(p);
        if (e * f < 0) { const [m, n, h, i] = e < f ? [p, q, e, f] : [q, p, f, e], w = h / (h - i), c = m.map((v, j) => v + (n[j] - v) * w); c[axis] = at; up.push(c); down.push(c); }
      }
      for (const poly of [up, down]) for (let k = 1; k + 1 < poly.length; k++) next.push([poly[0], poly[k], poly[k + 1]]);
    }
    tris = next;
  };
  cutS.forEach((v) => cut(2, v)); cutX.forEach((v) => cut(0, v));
  return creased(THREE, tris.map((t) => t.map((p) => warp(p))), tris.map((t) => t.map(uv)), sharp);
}
/* triangles to geometry; edges sharper than the angle stay edges */
export function creased(THREE, tris, uvs, sharp) {
  const key = (p) => p.map((v) => Math.round(v * 2e6)).join(), at = new Map(), limit = Math.cos(sharp * Math.PI / 180), P = [], N = [], T = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const faces = [];
  tris.forEach((t, i) => {
    const e = sub(t[1], t[0]), f = sub(t[2], t[0]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n);
    if (l < 1e-14) return;
    const unit = n.map((v) => v / l), face = { t, uv: uvs[i], n: unit }; faces.push(face);
    for (let k = 0; k < 3; k++) { const p = sub(t[(k + 1) % 3], t[k]), q = sub(t[(k + 2) % 3], t[k]), w = Math.acos(Math.max(-1, Math.min(1, dot(p, q) / (Math.hypot(...p) * Math.hypot(...q) || 1)))), id = key(t[k]); if (!at.has(id)) at.set(id, []); at.get(id).push([unit, w]); }
  });
  for (const f of faces) for (let k = 0; k < 3; k++) {
    const n = [0, 0, 0]; for (const [m, w] of at.get(key(f.t[k]))) if (dot(m, f.n) > limit) for (let j = 0; j < 3; j++) n[j] += m[j] * w;
    const l = Math.hypot(...n) || 1; P.push(...f.t[k]); N.push(n[0] / l, n[1] / l, n[2] / l); T.push(...f.uv[k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  return g;
}
/* centre line of a bent strip: [length, angle in degrees] after each other */
export function bent(parts, z, y) {
  const list = []; let s = 0, a = 0;
  for (const [l, turn] of parts) { const r = turn * Math.PI / 180; list.push({ s, l, a, k: r / l, z, y }); if (r) { z += (Math.sin(a + r) - Math.sin(a)) * l / r; y += (Math.cos(a) - Math.cos(a + r)) * l / r; } else { z += Math.cos(a) * l; y += Math.sin(a) * l; } a += r; s += l; }
  return (p) => { let c = list[0]; for (const q of list) if (p >= q.s) c = q; const d = p - c.s, b = c.a + c.k * d; return c.k ? { a: b, z: c.z + (Math.sin(b) - Math.sin(c.a)) / c.k, y: c.y + (Math.cos(c.a) - Math.cos(b)) / c.k } : { a: b, z: c.z + Math.cos(b) * d, y: c.y + Math.sin(b) * d }; };
}
/* turn the tool about its handle end until it lies on the table with its weight (at zc) between two points of contact */
export function settle(THREE, group, zc) {
  group.updateMatrixWorld(true); const pts = [], v = new THREE.Vector3();
  group.traverse((o) => { if (o.isMesh) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pts.push([v.z, v.y]); } } });
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const h = [];
  for (const p of pts) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); }
  const i = Math.max(1, h.findIndex((p) => p[0] >= zc)), [a, b] = [h[i - 1], h[i]];
  group.rotation.x = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return bake(THREE, group);
}
/* write every rotation into the points, so that the box around the tool is exact */
export function bake(THREE, group) {
  const out = new THREE.Group(); group.updateMatrixWorld(true);
  group.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material); m.name = o.name; out.add(m); } });
  return out;
}
export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

/* rolled and brushed sheet, brushed along the tool, with the fine scratches of use on the blade */
export function brushed(THREE, { base = '#dcdede', ground = null } = {}) {
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = 1024, g = c.getContext('2d'), r = noise(71);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { const l = 40 + r() * 380, v = r(); g.strokeStyle = v > 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.07})` : `rgba(74,80,88,${0.02 + r() * 0.055})`; g.lineWidth = 0.4 + r() * 0.7; const x = r() * W, y = r() * (H + l) - l; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + l); g.stroke(); }
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${r() > 0.4 ? '90,95,102' : '250,250,250'},${0.08 + r() * 0.13})`; g.lineWidth = 0.6; const x = r() * W, y = H * (0.62 + r() * 0.38), a = (r() - 0.5) * 1.1 + 1.57, l = 20 + r() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  /* the ground edge: a band from v = ground[0] to ground[1], lighter, the grinding marks across */
  if (ground) { const y0 = H * (1 - ground[1]), y1 = H * (1 - ground[0]); g.fillStyle = 'rgba(244,246,246,.7)'; g.fillRect(0, y0, W, y1 - y0); for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${r() > 0.5 ? '255,255,255' : '96,102,110'},${0.05 + r() * 0.12})`; g.lineWidth = 0.5; const x = r() * W, l = 20 + r() * 120, y = y0 + r() * (y1 - y0); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.5) * 1.5); g.stroke(); } g.fillStyle = 'rgba(60,66,74,.28)'; g.fillRect(0, y0 - 1, W, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/* fine spark-eroded grain of a mould, as a normal map */
export function grain(THREE) {
  const n = 256, r = noise(5), h = new Float32Array(n * n), c = document.createElement('canvas'); c.width = c.height = n;
  for (let i = 0; i < 9000; i++) { const x = r() * n | 0, y = r() * n | 0, k = 0.4 + r() * 0.6; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) h[((y + b + n) % n) * n + (x + a + n) % n] += k * (a || b ? 0.45 : 1); }
  const g = c.getContext('2d'), d = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, sx = h[y * n + (x + n - 1) % n] - h[y * n + (x + 1) % n], sy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; d.data[i] = 128 + sx * 26; d.data[i + 1] = 128 + sy * 26; d.data[i + 2] = 240; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* a body from cross sections, each a closed ring of points, anticlockwise seen from the far end; the ends are closed */
export function loft(THREE, rings, { across = 1, along = 0.1, sharp = 0 } = {}) {
  const n = rings[0].length, tris = [], uvs = [], mid = rings.map((r) => r.reduce((m, p) => m.map((v, i) => v + p[i] / n), [0, 0, 0])), len = [0];
  for (let i = 1; i < rings.length; i++) len.push(len[i - 1] + Math.hypot(...mid[i].map((v, k) => v - mid[i - 1][k])));
  const at = (i, j) => rings[i][j % n], uv = (i, j) => [j / n * across, len[i] / along];
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { tris.push([at(i, j), at(i, j + 1), at(i + 1, j + 1)], [at(i, j), at(i + 1, j + 1), at(i + 1, j)]); uvs.push([uv(i, j), uv(i, j + 1), uv(i + 1, j + 1)], [uv(i, j), uv(i + 1, j + 1), uv(i + 1, j)]); }
  const e = rings.length - 1;
  for (let j = 0; j < n; j++) { tris.push([mid[0], at(0, j + 1), at(0, j)], [mid[e], at(e, j), at(e, j + 1)]); uvs.push([uv(0, j), uv(0, j + 1), uv(0, j)], [uv(e, j), uv(e, j), uv(e, j + 1)]); }
  return creased(THREE, tris, uvs, sharp || 50);
}
/* a rounded cross section: half width, half height, how square (2 is an ellipse), number of points */
export const oval = (a, b, z, { square = 2.3, n = 36, y = 0 } = {}) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** (2 / square), y + b * Math.sign(s) * Math.abs(s) ** (2 / square), z]; });
/* planed and oiled wood, the grain along v: growth lines, and the short dark flecks by which one knows beech */
export function wood(THREE, { base = '#d8ae7e', line = '128,78,38', fleck = '112,62,30', flecks = 3600, lines = 90, seed = 23, worn = 0, strong = 0.2 } = {}) {
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = 1024, g = c.getContext('2d'), r = noise(seed);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const x = r() * W, w = 20 + r() * 90, a = g.createLinearGradient(x - w, 0, x + w, 0), k = r() > 0.5 ? '255,226,184' : line; a.addColorStop(0, `rgba(${k},0)`); a.addColorStop(0.5, `rgba(${k},${0.05 + r() * 0.1})`); a.addColorStop(1, `rgba(${k},0)`); g.fillStyle = a; g.fillRect(x - w, 0, 2 * w, H); }
  let x = -20; for (let i = 0; i < lines && x < W + 20; i++) { x += W / lines * (0.4 + r() * 1.3); const p = r() * 6, q = 3 + r() * 5; g.strokeStyle = `rgba(${line},${0.1 + r() * 0.22})`; g.lineWidth = 0.7 + r() * 1.8; g.beginPath(); for (let y = -10; y <= H + 10; y += 32) g.lineTo(x + Math.sin(y / 300 + p) * q + Math.sin(y / 95 + p * 2) * 1.2, y); g.stroke(); }
  for (let i = 0; i < flecks; i++) { const u = r() * W, y = r() * H, l = 3 + r() * 10; g.fillStyle = `rgba(${fleck},${strong * (0.4 + r())})`; g.beginPath(); g.ellipse(u, y, 0.45 + r() * 0.45, l / 2, 0, 0, 7); g.fill(); }
  for (let i = 0; i < worn; i++) { const u = r() * W, y = r() * H, s = 12 + r() * 46, a = g.createRadialGradient(u, y, 0, u, y, s); a.addColorStop(0, `rgba(70,42,22,${0.05 + r() * 0.07})`); a.addColorStop(1, 'rgba(70,42,22,0)'); g.fillStyle = a; g.fillRect(u - s, y - s, 2 * s, 2 * s); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8; return t;
}

/* the skin of a moulded part, as a picture: one colour, faintly clouded as pigment in plastic is, a second colour where a soft grip is moulded over it, fine scuffs.
   u runs across the part (0.5 is its middle), v along it from 0 to 1; draw(context, width, height) may print on it, v = 0 is at the bottom */
export function moulded(THREE, { base, seed = 7, scuffs = 60, draw = null, w = 512, h = 1024 }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), r = noise(seed); c.width = w; c.height = h;
  g.fillStyle = base; g.fillRect(0, 0, w, h); if (draw) draw(g, w, h);
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, s = 14 + r() * 70, k = r() > 0.5 ? '255,255,255' : '0,0,0', a = g.createRadialGradient(x, y, 0, x, y, s); a.addColorStop(0, `rgba(${k},${0.012 + r() * 0.03})`); a.addColorStop(1, `rgba(${k},0)`); g.fillStyle = a; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
  for (let i = 0; i < scuffs; i++) { g.strokeStyle = `rgba(255,255,255,${0.03 + r() * 0.07})`; g.lineWidth = 0.6 + r() * 0.6; const x = r() * w, y = r() * h, a = r() * 6.3, l = 6 + r() * 40; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/* the outline of a part from its half widths [along, half width] in mm: round at z = 0, open or round at the far end */
export function outline(THREE, half, { n = 60, far = 'flat' } = {}) {
  const side = new THREE.SplineCurve(half.map(([p, x]) => new THREE.Vector2(x * mm, p * mm))).getPoints(n), s = new THREE.Shape(), a = side[0], b = side.at(-1);
  s.moveTo(0, 0); s.bezierCurveTo(a.x * 0.62, 0, a.x * 0.98, a.y * 0.4, a.x, a.y); side.slice(1).forEach((p) => s.lineTo(p.x, p.y));
  if (far === 'round') s.absarc(0, b.y, b.x, 0, Math.PI, false); else s.lineTo(-b.x, b.y);
  side.slice(0, -1).reverse().forEach((p) => s.lineTo(-p.x, p.y)); s.bezierCurveTo(-a.x * 0.98, a.y * 0.4, -a.x * 0.62, 0, 0, 0);
  return s;
}
/* a smooth curve through [place, value] points */
export function through(list) {
  return (v) => { if (v <= list[0][0]) return list[0][1]; for (let i = 1; i < list.length; i++) if (v <= list[i][0]) { const [a, p] = list[i - 1], [b, q] = list[i], t = (v - a) / (b - a); return p + (q - p) * t * t * (3 - 2 * t); } return list.at(-1)[1]; };
}

export function build(THREE, M) {
  const tool = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); tool.add(o); return o; };
  const TEAL = '#0a8587', GRIP = '#12404b', grip = [44 * mm, 128 * mm], END = 212 * mm;
  const skin = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.66, metalness: 0, normalMap: grain(THREE), normalScale: new THREE.Vector2(0.18, 0.18) });
  const nylon = skin(moulded(THREE, { base: TEAL, seed: 31 }));
  /* the soft grip lies flush in the handle: rounded ends, a fine line of shadow round it */
  const body = skin(moulded(THREE, { base: TEAL, seed: 57, w: 512, h: 2048, draw(g, w, h) {
    const y = (p) => h * (1 - p / END), a = y(grip[1]), b = y(grip[0]), R = 150;
    g.beginPath(); g.moveTo(0, a + R); g.quadraticCurveTo(w / 2, a - R, w, a + R); g.lineTo(w, b - R); g.quadraticCurveTo(w / 2, b + R, 0, b - R); g.closePath(); g.fillStyle = GRIP; g.fill(); g.strokeStyle = 'rgba(4,34,40,.8)'; g.lineWidth = 7; g.stroke();
  } }));

  /* centre line: handle, crank, leaf */
  const LEAF = 93, line = bent([[150 * mm, 0], [42 * mm, -50], [120 * mm, 0]], 0, 0), from = (212 - 12) * mm;
  const bend = ([x, y, p]) => { const c = line(p); return [x, c.y + y * Math.cos(c.a), c.z - y * Math.sin(c.a)]; };

  /* handle and neck: one outline, oval in section, flat where it runs into the leaf */
  const wide = [[12, 12.4], [30, 13.6], [50, 12.2], [78, 13.2], [102, 13], [130, 10.8], [156, 9.2], [178, 9.6], [192, 11], [204, 14], [212, 17]], h = outline(THREE, wide), eye = new THREE.Path();
  eye.absellipse(0, 21 * mm, 5.2 * mm, 9 * mm, 0, 2 * Math.PI, false, 0); h.holes.push(eye);
  const deep = through([[0, 0.78], [40, 0.86], [78, 1.06], [118, 0.96], [158, 0.72], [190, 0.46], [212, 0.14]]);
  const half = through(wide), round = (x, p) => Math.sqrt(1 - 0.72 * Math.min(1, (x / mm / half(p / mm)) ** 2));      /* oval in section */
  add(plate(THREE, h, { thick: 18 * mm, edge: 3.4 * mm, steps: 3, curve: 12, cutS: range(36, 208, 30).map((v) => v * mm + 1e-6), cutX: [-10, -8, -5, -2, 2, 5, 8, 10].map((v) => v * mm + 3e-6), sharp: 60,
    warp: ([x, y, p]) => bend([x, y * deep(p / mm) * round(x, p), p]), uv: ([x, , p]) => [x / (28 * mm) + 0.5, p / END] }), body);

  /* the leaf: 80 to 88 mm wide, four slots of 8.6 mm, corners rounded */
  const L = from + LEAF * mm, W = 43 * mm, w0 = 36 * mm, s = new THREE.Shape(), k = 11 * mm;
  s.moveTo(-12 * mm, from); s.lineTo(12 * mm, from); s.bezierCurveTo(17 * mm, from + 9 * mm, w0 - 1.5 * mm, from + 15 * mm, w0 + 1.6 * mm, from + 36 * mm);
  s.lineTo(W, L - k); s.bezierCurveTo(W + 0.6 * mm, L - 3.6 * mm, W - 4 * mm, L - 1 * mm, W - k, L - 0.6 * mm); s.quadraticCurveTo(0, L + 1.6 * mm, -W + k, L - 0.6 * mm); s.bezierCurveTo(-W + 4 * mm, L - 1 * mm, -W - 0.6 * mm, L - 3.6 * mm, -W, L - k);
  s.lineTo(-w0 - 1.6 * mm, from + 36 * mm); s.bezierCurveTo(-w0 + 1.5 * mm, from + 15 * mm, -17 * mm, from + 9 * mm, -12 * mm, from);
  for (const [x, a, b] of [[-24.6, 35, 73], [-8.2, 25, 76], [8.2, 25, 76], [24.6, 35, 73]]) { const q = 4.3 * mm, o = new THREE.Path(), lean = x * 0.075 * mm, A = from + a * mm, B = from + b * mm, X = x * mm - lean * 0.5; o.moveTo(X + q, A); o.lineTo(X + lean + q, B); o.absarc(X + lean, B, q, 0, Math.PI, false); o.lineTo(X - q, A); o.absarc(X, A, q, Math.PI, 2 * Math.PI, false); s.holes.push(o); }
  const T = 3 * mm, thin = through([[0, 1], [77, 1], [93.6, 0.7]]), hollow = (x, p) => 2 * mm * through([[14, 0], [44, 1]])((p - from) / mm) * (x / W) ** 2;
  add(plate(THREE, s, { thick: T, edge: 1 * mm, steps: 3, curve: 12, sharp: 50,
    cutS: [...range(4, 24, 5), ...range(77, 92, 5)].map((v) => from + v * mm + 1e-6), cutX: [-36, -31, -19, -14, -3, 3, 14, 19, 31, 36].map((v) => v * mm + 3e-6),
    warp: ([x, y, p]) => bend([x, y * thin((p - from) / mm) + hollow(x, p), p]), uv: ([x, , p]) => [x / (100 * mm) + 0.5, (p - from) / (110 * mm)] }), nylon);
  return settle(THREE, tool, 150 * mm);
}