/* Pull hook: a bent steel rod with a bright powder coat, rubbed bare where loads hang, in a turned beech handle.
   Frame: metres, origin at the end of the handle, +z towards the working end, +y up as it lies on the sheet.
   The second half of this file is the small workshop (lofts, baked textures, wood) that putty-knife, paint-roller, pencil, marker and stamp share. */
import { crease, faceOut } from '../../../stage/geo.mjs';

export const pose = { how: 'lie', turn: 57, roll: 0 };

export function build(THREE, M) {
  const g = new THREE.Group();
  /* handle: swell for the palm, a flare at the end so that the hand does not slip */
  const H = turned(THREE, smooth(THREE, [[9, 0], [11.4, 0.7], [13.3, 2.8], [14.5, 6.4], [14.8, 11], [14.3, 18], [12.9, 30], [13.4, 50], [15.2, 70], [14.7, 87], [12.2, 101], [10.6, 109]], 110, [[0, 0]], [[10.4, 111], [0, 111]]), 72);
  const grooves = (z) => Math.min(1, ...[21, 24.5, 94, 97.5].map((c) => Math.abs(z - c) / 0.75));
  const beech = bake(THREE, 1024, 1024, (u, v) => {
    const p = H.at(v), a = u * 2 * Math.PI, c = wood(Math.cos(a) * p.r, Math.sin(a) * p.r, p.z, { light: [226, 170, 108], dark: [168, 104, 52], ring: 3.4 });
    const k = 0.42 + 0.58 * Math.min(1, grooves(p.z)), hand = 1 - 0.12 * Math.exp(-(((p.z - 58) / 26) ** 2)) * (0.5 + noise(u * 7, v * 9, 3));
    return c.map((n) => n * k * hand * (p.z < 2 ? 0.86 : 1));
  });
  const nap = relief(THREE, 1024, 1024, (u, v) => { const z = H.at(v).z; return 1.4 * grooves(z) + 0.10 * noise(Math.cos(u * 6.283) * 38, Math.sin(u * 6.283) * 38, z * 0.12); }, 2.2);
  g.add(solid(THREE, H.geo, new THREE.MeshPhysicalMaterial({ map: beech, normalMap: nap, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }), 40));
  /* the rod goes right through and is closed with a cap nut on a washer */
  const zinc = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.3, metalness: 1 }), bright = new THREE.MeshStandardMaterial({ color: 0xe2e5e8, roughness: 0.17, metalness: 1 });
  g.add(solid(THREE, turned(THREE, fillet([[0, -1.2], [8, -1.2, 0.4], [8, 0.2, 0.3], [0, 0.2]]), 48).geo, zinc));
  g.add(solid(THREE, loft(THREE, [[5.6, -1.1], [6.2, -1.5], [6.2, -4.6], [5.7, -5.2]].map(([r, z]) => ngon(6, r, z, 60)), true), zinc, 20));
  g.add(solid(THREE, turned(THREE, [[0, -9.6], [1.8, -9.3], [3.4, -8.3], [4.5, -6.8], [4.9, -5], [0, -5]], 36).geo, bright));
  /* ferrule: a drawn steel cup, rolled in at one place so that it holds on the wood */
  g.add(solid(THREE, turned(THREE, fillet([[5.2, 102.6], [11.1, 102.6, 0.3], [11.5, 103.6, 0.5], [11.45, 107.2, 0.5], [10.95, 108.1, 0.5], [11.4, 109.0, 0.5], [11.2, 116, 1.6], [8.4, 119.6, 1.2], [5.2, 119.6]], 6), 64).geo, bright, 50));

  /* the rod, 10 mm: straight, set off to one side, then round by two thirds of a circle, so that the load hangs in line with the handle; the end runs straight and is rounded */
  const ROD = 5, path = walk([[36, 0], arc(26, 48), [14, 0], arc(29, -236), [15, 0]], 114, 1.2);
  const end = path.length - 1, all = path[end].s, R = (s) => { const d = all - s; return d > 13 ? ROD : ROD - 1.5 * ((13 - d) / 13) ** 1.6; };
  const rings = path.map((p) => across(p, R(p.s), 32));
  const last = path[end], tipR = R(all);
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; rings.push(across({ x: last.x + last.dx * Math.sin(a) * tipR, z: last.z + last.dz * Math.sin(a) * tipR, dx: last.dx, dz: last.dz }, tipR * Math.cos(a), 32)); }
  const bare = (u, v) => {                 /* 0 coat, 1 steel: polished through where loads hang, on the end, and a few small chips */
    const s = v * all, a = u * 2 * Math.PI, inside = Math.cos(a), n = fbm(s * 0.22, Math.cos(a) * 1.5, Math.sin(a) * 1.5), f = noise(s * 1.7, Math.cos(a) * 5, Math.sin(a) * 5);
    const bend = Math.exp(-(((s - 142) / 26) ** 2)) * Math.max(0, inside * 1.25 - 0.2), tip = Math.max(0, 1 - (all - s) / 5);
    const worn = Math.min(1, Math.max(0, (bend * 1.2 + tip * 0.9 + (n - 0.5) * 0.6 + (f - 0.5) * 0.3 - 0.66) * 6));
    return Math.max(worn, 0.9 * step(0.795, 0.83, fbm(s * 0.55 + 40, Math.cos(a) * 3.2, Math.sin(a) * 3.2)));
  };
  const coat = bake(THREE, 256, 2048, (u, v) => { const b = bare(u, v), n = fbm(v * 90, u * 6, 7), d = noise(v * 700, u * 60, 2), rim = b * (1 - b) * 4; return mix(mix([246, 84 + 10 * n, 4], [150, 44, 8], 0.6 * rim), [168 + 34 * d, 170 + 34 * d, 174 + 34 * d], b); });
  const orm = bake(THREE, 256, 2048, (u, v) => { const b = bare(u, v); return [255, 74 + 8 * b + 18 * noise(v * 500, u * 40, 9), 235 * b]; }, false);
  const peel = relief(THREE, 256, 2048, (u, v) => 0.10 * noise(v * 300, u * 30, 5) - 0.7 * bare(u, v), 0.9);
  g.add(solid(THREE, loft(THREE, rings, true), new THREE.MeshStandardMaterial({ map: coat, roughnessMap: orm, metalnessMap: orm, normalMap: peel, roughness: 1, metalness: 1 })));
  for (const m of g.children) m.position.z = 0.0096;          /* the cap nut is the rear end of the tool */
  return settled(THREE, g, 105);
}

/* ================= workshop: everything below works in millimetres and hands out geometry in metres ================= */
export const rad = (d) => d * Math.PI / 180;
export const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
export const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function random(seed) { let a = seed; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/* smooth noise from 0 to 1 */
export function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), l = (p, q, t) => p + (q - p) * t;
  return l(l(l(hash(X, Y, Z), hash(X + 1, Y, Z), a), l(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), a), b), l(l(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), a), l(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), a), b), c);
}
export const fbm = (x, y, z = 0) => 0.55 * noise(x, y, z) + 0.29 * noise(x * 2.1, y * 2.1, z * 2.1 + 9) + 0.16 * noise(x * 4.3, y * 4.3, z * 4.3 + 21);
/* solid wood at a point (z along the grain): year rings about a pith outside the piece, fibres, pores */
export function wood(x, y, z, { light, dark, ring = 3, pith = [34, -26], pores = 0.5, seed = 0 }) {
  const w = 5 * fbm(x * 0.05 + seed, y * 0.05, z * 0.012), d = Math.hypot(x - pith[0], y - pith[1] + z * 0.03) + w, t = d / ring - Math.floor(d / ring);
  const late = t < 0.86 ? (t / 0.86) ** 3 : (1 - t) / 0.14, fibre = noise(x * 2.6, y * 2.6, z * 0.05 + seed), fine = noise(x * 8, y * 8, z * 0.16), pore = noise(x * 5.5 + seed, y * 5.5, z * 0.42) > 0.80 ? pores : 0;
  return mix(light, dark, Math.min(1.25, Math.max(-0.15, 0.10 + 0.42 * late + 0.55 * (fibre - 0.42) + 0.35 * (fine - 0.5) + pore * 0.55)));
}
/* a texture computed point by point: at(u, v) gives [r, g, b] from 0 to 255; draw(context, w, h) may print on it */
export function bake(THREE, w, h, at, srgb = true, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const p = at((i + 0.5) / w, 1 - (j + 0.5) / h); d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = p.length > 3 ? p[3] : 255; }
  x.putImageData(img, 0, 0); if (draw) draw(x, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; return t;
}
/* a normal map from heights */
export function relief(THREE, w, h, height, k) {
  const f = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f[j * w + i] = height((i + 0.5) / w, 1 - (j + 0.5) / h);
  return bake(THREE, w, h, (u, v) => {
    const i = Math.floor(u * w), j = Math.floor((1 - v) * h), x = (f[j * w + (i + 1) % w] - f[j * w + (i + w - 1) % w]) * k, y = (f[Math.max(0, j - 1) * w + i] - f[Math.min(h - 1, j + 1) * w + i]) * k, l = Math.hypot(x, y, 1);
    return [127.5 - 127.5 * x / l, 127.5 - 127.5 * y / l, 127.5 + 127.5 / l];
  }, false);
}
/* a skin over closed rings of points; u runs round, v along; capped = closed at both ends */
export function loft(THREE, rings, capped) {
  const n = rings[0].length, m = rings.length, p = [], t = [], ix = [], v = [0];
  for (let j = 1; j < m; j++) { let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, Math.hypot(rings[j][i][0] - rings[j - 1][i][0], rings[j][i][1] - rings[j - 1][i][1], rings[j][i][2] - rings[j - 1][i][2])); v.push(v[j - 1] + d); }
  rings.forEach((r, j) => { for (let i = 0; i <= n; i++) { const q = r[i % n]; p.push(q[0] / 1000, q[1] / 1000, q[2] / 1000); t.push(i / n, v[j] / v[m - 1]); } });
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  if (capped) for (const [j, flip] of [[0, 1], [m - 1, 0]]) {
    const c = [0, 0, 0], at = p.length / 3, s = j * (n + 1); rings[j].forEach((q) => { c[0] += q[0]; c[1] += q[1]; c[2] += q[2]; });
    p.push(...c.map((q) => q / n / 1000)); t.push(0.5, v[j] / v[m - 1]);
    for (let i = 0; i < n; i++) flip ? ix.push(at, s + i + 1, s + i) : ix.push(at, s + i, s + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
  g.userData.v = v.map((q) => q / v[m - 1]);
  return g;
}
/* a turned part from [radius, z] points; at(v) tells radius and z for a height in its texture */
export function turned(THREE, prof, seg = 64) {
  const geo = loft(THREE, prof.map(([r, z]) => Array.from({ length: seg }, (_, i) => [Math.cos(i / seg * 2 * Math.PI) * Math.max(r, 1e-4), Math.sin(i / seg * 2 * Math.PI) * Math.max(r, 1e-4), z]))), V = geo.userData.v;
  return { geo, at(v) { let j = 1; while (j < V.length - 1 && V[j] < v) j++; const t = Math.min(1, Math.max(0, (v - V[j - 1]) / (V[j] - V[j - 1] || 1))); return { r: prof[j - 1][0] + (prof[j][0] - prof[j - 1][0]) * t, z: prof[j - 1][1] + (prof[j][1] - prof[j - 1][1]) * t }; } };
}
export function smooth(THREE, pts, n, before = [], after = []) { return [...before, ...new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(n).map((p) => [p.x, p.y]), ...after]; }
/* corners of a profile rounded with the radius given as third figure */
export function fillet(pts, n = 5) {
  const out = [];
  pts.forEach((p, i) => {
    const a = pts[i - 1], b = pts[i + 1];
    if (!p[2] || !a || !b) return out.push([p[0], p[1]]);
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(p[2], la / 2, lb / 2);
    const A = [p[0] + (a[0] - p[0]) / la * k, p[1] + (a[1] - p[1]) / la * k], B = [p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k];
    for (let j = 0; j <= n; j++) { const t = j / n, s = 1 - t; out.push([s * s * A[0] + 2 * s * t * p[0] + t * t * B[0], s * s * A[1] + 2 * s * t * p[1] + t * t * B[1]]); }
  });
  return out;
}
/* an n-sided ring with corners at radius r, `per` points in all */
export const ngon = (n, r, z, per = 60, turn = 0) => Array.from({ length: per }, (_, i) => { const a = i / per * 2 * Math.PI, w = 2 * Math.PI / n, d = ((a % w) + w) % w - w / 2, q = r * Math.cos(w / 2) / Math.cos(d); return [Math.cos(a + turn) * q, Math.sin(a + turn) * q, z]; });
/* a bend of that radius, degrees to the left */
export const arc = (r, d) => [r * rad(Math.abs(d)), Math.sign(d) * 180 / Math.PI / r];
/* a bent wire in the x-z plane: runs of [length, degrees per millimetre], starting at z = from in the direction of +z */
export function walk(runs, from, ds = 1) {
  let x = 0, z = from, a = 0, s = 0; const out = [{ x, z, dx: 0, dz: 1, s }];
  for (const [len, k] of runs) { const n = Math.max(1, Math.round(len / (k ? ds : 4 * ds))), d = len / n; for (let i = 0; i < n; i++) { const b = a + rad(k) * d, m = (a + b) / 2; x -= Math.sin(m) * d; z += Math.cos(m) * d; a = b; s += d; out.push({ x, z, dx: -Math.sin(a), dz: Math.cos(a), s }); } }
  return out;
}
/* the section of a wire at one point of its way; u = 0 looks to the right of the way, u = 1/4 up */
export const across = (p, r, n = 24) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, c = Math.cos(a) * r; return [p.x + p.dz * c, Math.sin(a) * r, p.z - p.dx * c]; });
export function solid(THREE, geo, mat, deg = 34) { return new THREE.Mesh(crease(faceOut(geo), deg), mat); }
/* tip the tool about its rear end until it rests on the paper on two points, as it would by itself; com: its centre of mass along z in millimetres */
export function settled(THREE, g, com) {
  const pts = [], v = new THREE.Vector3(); g.updateMatrixWorld(true);
  g.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push([v.z, v.y]); } } });
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const low = []; for (const p of pts) { while (low.length > 1) { const [a, b] = low.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) low.pop(); else break; } low.push(p); }
  let i = 1; while (i < low.length - 1 && low[i][0] < com / 1000) i++;
  const all = new THREE.Group(); g.rotation.x = Math.atan2(low[i][1] - low[i - 1][1], low[i][0] - low[i - 1][0]); all.add(g); return all;
}
