/* Dispenser: a 20 ml syringe in a printed orange frame. A small stepper motor turns a lead screw, the black slide on it pushes the plunger.
   Frame as in stage/geo.mjs: metres, origin on the mount face, +z to the needle. The front of the tool is -y.
   This file also holds the small workshop (kit) that sealant-gun, spray-gun, soldering-iron, hot-air-gun and uv-lamp use. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, crease, buildModule } from '/stage/geo.mjs';

/* ---------- workshop ---------- */
const V3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);
const RAD = Math.PI / 180;
export function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* texture coordinates in real size: tile = [metres across, metres along, 1 if level faces are filled at 45 degrees]. box: from the side a face looks to; round: around z */
function measure(g, tile, how) {
  const p = g.attributes.position.array, n = g.attributes.position.count, out = new Float32Array(n * 2), a = [0, 0, 0];
  for (let i = 0; i < n; i += 3) {
    const k = i * 3, ux = p[k + 3] - p[k], uy = p[k + 4] - p[k + 1], uz = p[k + 5] - p[k + 2], vx = p[k + 6] - p[k], vy = p[k + 7] - p[k + 1], vz = p[k + 8] - p[k + 2];
    const x = Math.abs(uy * vz - uz * vy), y = Math.abs(uz * vx - ux * vz), z = Math.abs(ux * vy - uy * vx), l = Math.hypot(x, y, z) || 1;
    if (how === 'round' && z / l < 0.8) {
      let r = 0;
      for (let c = 0; c < 3; c++) { a[c] = Math.atan2(p[k + c * 3 + 1], p[k + c * 3]); r = Math.max(r, Math.hypot(p[k + c * 3], p[k + c * 3 + 1])); }
      const m = Math.max(...a), turns = Math.max(1, Math.round(2 * Math.PI * r / tile[0]));
      for (let c = 0; c < 3; c++) { let t = a[c]; if (m - t > Math.PI) t += 2 * Math.PI; out[(i + c) * 2] = t / (2 * Math.PI) * turns; out[(i + c) * 2 + 1] = p[k + c * 3 + 2] / tile[1]; }
    } else {
      const s = z >= x && z >= y ? [0, 1] : x >= y ? [1, 2] : [0, 2];
      for (let c = 0; c < 3; c++) {
        let u = p[k + c * 3 + s[0]], v = p[k + c * 3 + s[1]];
        if (tile[2] && s[1] === 1) [u, v] = [(u - v) * 0.7071, (u + v) * 0.7071];
        out[(i + c) * 2] = u / tile[0]; out[(i + c) * 2 + 1] = v / tile[1];
      }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
}
/* one vertex where place, normal and texture agree */
function weld(g) {
  const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, at = new Map(), P = [], N = [], T = [], I = [];
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i) * 1e6, p.getY(i) * 1e6, p.getZ(i) * 1e6, n.getX(i) * 200, n.getY(i) * 200, n.getZ(i) * 200, t ? t.getX(i) * 4000 : 0, t ? t.getY(i) * 4000 : 0].map(Math.round).join();
    let j = at.get(k);
    if (j === undefined) { j = at.size; at.set(k, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); if (t) T.push(t.getX(i), t.getY(i)); }
    I.push(j);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  if (t) o.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  o.setIndex(I);
  return o;
}
/* o: pos, rot [x, y, z] in degrees, look (direction the part's +z points to), crease in degrees, uv 'box' | 'round' | 'keep' */
export function part(geo, mat, o = {}) {
  let g = crease(geo, o.crease || 34);
  if (mat.userData.tile && o.uv !== 'keep') measure(g, mat.userData.tile, o.uv || 'box'); else if (o.uv !== 'keep') g.deleteAttribute('uv');
  const m = new THREE.Mesh(weld(g), mat);
  if (o.look) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V3(o.look).normalize());
  if (o.rot) m.rotation.set(o.rot[0] * RAD, o.rot[1] * RAD, o.rot[2] * RAD);
  if (o.pos) m.position.set(...o.pos);
  return m;
}
/* outlines */
export function outline(pts, r = 0) {                    /* corners [x, y, radius] joined by straight lines */
  const s = new THREE.Shape(), n = pts.length;
  pts.forEach((c, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], q = c[2] === undefined ? r : c[2];
    const la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), ux = (a[0] - c[0]) / la, uy = (a[1] - c[1]) / la, vx = (b[0] - c[0]) / lb, vy = (b[1] - c[1]) / lb;
    const half = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy))) / 2, d = q ? Math.min(q / Math.tan(half), la * 0.499, lb * 0.499) : 0, p0 = [c[0] + ux * d, c[1] + uy * d], p1 = [c[0] + vx * d, c[1] + vy * d];
    if (i) s.lineTo(p0[0], p0[1]); else s.moveTo(p0[0], p0[1]);
    if (d) { const rr = d * Math.tan(half), k = rr / Math.sin(half), l = Math.hypot(ux + vx, uy + vy) || 1, cx = c[0] + (ux + vx) / l * k, cy = c[1] + (uy + vy) / l * k, a0 = Math.atan2(p0[1] - cy, p0[0] - cx), a1 = Math.atan2(p1[1] - cy, p1[0] - cx); s.absarc(cx, cy, rr, a0, a1, ((a1 - a0 + 4 * Math.PI) % (2 * Math.PI)) > Math.PI); }
  });
  s.closePath();
  return s;
}
export const rect = (w, h, r = 0, x = 0, y = 0) => outline([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r);
export const disc = (r, x = 0, y = 0) => { const s = new THREE.Shape(); s.absarc(x, y, r, 0, 2 * Math.PI, false); return s; };
export const hexagon = (r, x = 0, y = 0) => outline([0, 1, 2, 3, 4, 5].map((k) => [x + r * Math.cos(k * 60 * RAD), y + r * Math.sin(k * 60 * RAD)]));
/* part of a ring, from angle a0 to a1 in degrees */
export const arc = (r0, r1, a0, a1) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, a0 * RAD, a1 * RAD, false); s.absarc(0, 0, r0, a1 * RAD, a0 * RAD, true); s.closePath(); return s; };
/* an outline made solid from z0 to z1, edges broken by e */
export function solid(shape, z0, z1, e = 0.0005, holes = [], seg = 9, steps = 2) {
  shape.holes.push(...holes);
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0 - 2 * e, bevelEnabled: e > 0, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: steps, curveSegments: seg });
  g.translate(0, 0, z0 + e);
  return g;
}
/* the same for an outline drawn in (x, z), solid from y0 to y1; and one drawn in (y, z), solid from x0 to x1 */
export const solidXZ = (shape, y0, y1, e, holes, seg, steps) => solid(shape, -y1, -y0, e, holes, seg, steps).rotateX(Math.PI / 2);
export const solidYZ = (shape, x0, x1, e, holes, seg, steps) => solid(shape, x0, x1, e, holes, seg, steps).applyMatrix4(new THREE.Matrix4().makeBasis(V3([0, 1, 0]), V3([0, 0, 1]), V3([1, 0, 0])));
export const spline = (pts, n = 20) => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(n).map((p) => [p.x, p.y]);
export const line = (pts, r, seg = 48, rad = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V3), false, 'centripetal'), seg, r, rad, false);

/* pictures drawn in code */
export function canvas(w, h, draw, colour = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/* height field to normal map; it repeats in both directions */
export function bumps(w, h, height, k) {
  const f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = height(x, y);
  return canvas(w, h, (c) => {
    const d = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (f[y * w + (x + 1) % w] - f[y * w + (x + w - 1) % w]) * k, dy = (f[((y + 1) % h) * w + x] - f[((y + h - 1) % h) * w + x]) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d.data[i] = 127.5 * (1 - dx / l); d.data[i + 1] = 127.5 * (1 + dy / l); d.data[i + 2] = 127.5 * (1 + 1 / l); d.data[i + 3] = 255;
    }
    c.putImageData(d, 0, 0);
  }, false);
}
/* smooth noise that repeats after w and h */
export function cloudy(w, h, seed, octaves) {
  const f = new Float32Array(w * h), rnd = dice(seed);
  for (const [nx, ny, amp] of octaves) {
    const g = Array.from({ length: nx * ny }, () => rnd() * 2 - 1), s = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w * nx, v = y / h * ny, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), q = (p, r) => g[(r % ny) * nx + p % nx];
      f[y * w + x] += amp * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b);
    }
  }
  return f;
}
const tint = (hex, k) => { const c = [hex >> 16, hex >> 8 & 255, hex & 255]; return c.map((v) => Math.max(0, Math.min(255, v * k))); };
function shades(w, h, hex, f) {
  return canvas(w, h, (c) => { const d = c.createImageData(w, h); for (let i = 0; i < w * h; i++) { const q = tint(hex, 1 + f[i]); d.data[i * 4] = q[0]; d.data[i * 4 + 1] = q[1]; d.data[i * 4 + 2] = q[2]; d.data[i * 4 + 3] = 255; } c.putImageData(d, 0, 0); });
}
/* one colour without a texture; the same values give the same material, so that a file holds it once */
const known = new Map();
export function plain(color, roughness = 0.5, metalness = 0) {
  const k = [color, roughness, metalness].join();
  if (!known.has(k)) known.set(k, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return known.get(k);
}
/* filament laid in layers of 0.4 mm. No two layers catch the light alike */
export function printed(hex, seed = 1, roughness = 0.52) {
  const w = 64, h = 512, layers = 100, rnd = dice(seed), slow = cloudy(1, h, seed + 9, [[1, 9, 0.022], [1, 26, 0.022]]), one = Array.from({ length: layers }, () => (rnd() - 0.5) * 0.085), f = cloudy(w, h, seed, [[6, 60, 0.012]]);
  for (let y = 0; y < h; y++) { const v = y / h * layers, k = v % 1; for (let x = 0; x < w; x++) f[y * w + x] += slow[y] + one[Math.floor(v)] - 0.2 * Math.pow(Math.abs(2 * k - 1), 3); }
  const m = new THREE.MeshStandardMaterial({ map: shades(w, h, hex, f), roughness, normalMap: bumps(16, h, (x, y) => Math.sqrt(1 - Math.pow(2 * ((y / h * layers) % 1) - 1, 2) * 0.96), 0.8) });
  m.userData.tile = [0.03, layers * 0.0004, 1];
  return m;
}
/* metal with fine marks along or across, as from a brush, a mill or a lathe */
export function cut(hex, seed = 1, o = {}) {
  const w = 256, h = 256, along = o.along !== false, f = cloudy(w, h, seed, along ? [[4, 128, 0.05], [2, 50, 0.028], [3, 3, 0.04]] : [[128, 4, 0.05], [50, 2, 0.028], [3, 3, 0.04]]);
  const m = new THREE.MeshStandardMaterial({ map: shades(w, h, hex, f), metalness: o.metalness === undefined ? 0.9 : o.metalness, roughness: o.roughness || 0.36, normalMap: bumps(w, h, (x, y) => f[y * w + x], o.depth || 0.5) });
  m.userData.tile = o.tile || [0.03, 0.03];
  return m;
}
/* painted, cast or moulded: a fine uneven skin, a little lighter and darker over the surface */
export function skin(hex, seed = 1, o = {}) {
  const w = 256, h = 256, big = cloudy(w, h, seed, [[3, 3, o.uneven || 0.035], [9, 9, (o.uneven || 0.035) * 0.6]]), fine = cloudy(w, h, seed + 5, [[o.grain || 90, o.grain || 90, 1]]);
  const m = new THREE.MeshStandardMaterial({ map: shades(w, h, hex, big), roughness: o.roughness || 0.45, metalness: o.metalness || 0, normalMap: bumps(w, h, (x, y) => fine[y * w + x], o.depth || 0.12) });
  m.userData.tile = o.tile || [0.045, 0.045];
  return m;
}
/* something printed: mapped onto a flat piece, or onto a band around z */
export const print = (w, h, draw, o = {}) => new THREE.MeshStandardMaterial({ map: canvas(w, h, draw), roughness: o.roughness || 0.5, metalness: o.metalness || 0, transparent: !!o.clear, alphaTest: o.clear ? 0.35 : 0 });
export function sticker(w, h, mat, o = {}) { return part(new THREE.PlaneGeometry(w, h), mat, { ...o, uv: 'keep' }); }
/* centre: the angle in degrees the band's middle looks to; span in degrees */
export function band(r, z0, z1, mat, centre = -90, span = 120, r1 = r, seg = 40) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) { const a = (centre + (i / seg - 0.5) * span) * RAD; pos.push(r * Math.cos(a), r * Math.sin(a), z0, r1 * Math.cos(a), r1 * Math.sin(a), z1); uv.push(i / seg, 0, i / seg, 1); if (i < seg) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return part(g, mat, { uv: 'keep', crease: 60 });
}

/* bought parts. They point along +z and are turned with look */
const HOLE = plain(0x08090b, 0.9);
export function capScrew(d, mat, at, look = [0, 0, 1], washer) {
  const g = new THREE.Group(), r = d * 0.85, z = washer ? d * 0.18 : 0;
  if (washer) g.add(part(lathe(can(d * 1.08, 0, z, d * 0.05, 2), 22), washer));
  g.add(part(solid(disc(r), z, z + d, d * 0.09, [hexagon(d * 0.47)], 16, 1), mat), part(new THREE.CircleGeometry(d * 0.48, 6), HOLE, { pos: [0, 0, z + d * 0.45] }));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V3(look).normalize()); g.position.set(...at);
  return g;
}
export function panScrew(d, mat, at, look = [0, 0, 1], turn = 20) {
  const g = new THREE.Group(), r = d * 0.95, h = d * 0.62;
  g.add(part(lathe([[0, 0], [r, 0], [r, h * 0.35], [r * 0.86, h * 0.8], [r * 0.5, h], [0, h]], 22), mat, { crease: 50 }));
  for (const a of [0, 90]) g.add(part(new THREE.BoxGeometry(d * 1.05, d * 0.2, d * 0.1), HOLE, { pos: [0, 0, h * 0.99], rot: [0, 0, a + turn] }));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V3(look).normalize()); g.position.set(...at);
  return g;
}
export function nut(d, mat, at, look = [0, 0, 1], h = d * 0.8) {
  return part(solid(hexagon(d * 0.98), 0, h, d * 0.07, [disc(d * 0.45)], 10, 1), mat, { pos: at, look });
}
/* a cable tie around a bundle of radius r, its lock on the side of angle a */
export function tie(r, mat, at, look, a = 0) {
  const g = new THREE.Group(), w = 0.0013;
  g.add(part(lathe([[r, -w], [r + 0.0008, -w], [r + 0.0008, w], [r, w], [r, -w]], 20), mat), part(new THREE.BoxGeometry(0.003, 0.0036, 0.0036), mat, { pos: [Math.cos(a * RAD) * (r + 0.0014), Math.sin(a * RAD) * (r + 0.0014), 0], rot: [0, 0, a] }));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V3(look).normalize()); g.position.set(...at);
  return g;
}
/* the thread of a screw as a helix of real ridges */
export function thread(r, pitch, z0, z1, mat, depth = pitch * 0.35) {
  const n = 12, turns = (z1 - z0) / pitch, S = Math.round(turns * n), pos = [], idx = [];
  for (let i = 0; i <= S; i++) { const a = i / n * 2 * Math.PI, z = z0 + i / n * pitch; for (const [q, h] of [[r - depth, 0], [r, pitch * 0.3], [r, pitch * 0.55], [r - depth, pitch * 0.85]]) pos.push(q * Math.cos(a), q * Math.sin(a), Math.min(z1, z + h)); if (i < S) for (let k = 0; k < 3; k++) { const b = i * 4 + k; idx.push(b, b + 4, b + 1, b + 1, b + 4, b + 5); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const o = new THREE.Group(); o.add(part(g, mat, { crease: 40 }), part(lathe(can(r - depth * 0.9, z0, z1, depth * 0.3, 1), 14), mat));
  return o;
}
export { lathe, can, buildModule };

/* ---------- the dispenser ---------- */
export const pose = { how: 'stand', turn: 34, roll: 0 };
export function build(T, M) {
  const g = new THREE.Group(), add = (...m) => g.add(...m);
  const orange = printed(0xff6410, 3), black = printed(0x2b2d31, 8, 0.6), steel = cut(0xd5d9de, 4, { roughness: 0.3 }), brass = plain(0xd9a441, 0.3, 1), zinc = plain(0xc9ced4, 0.34, 0.95), dark = plain(0x24262a, 0.45, 0.6);
  const X = 0.0405;                                              /* the lead screw stands beside the syringe */
  add(buildModule(M));
  /* foot, with the place for the motor */
  add(part(solid(outline([[-0.029, -0.029, 0.026], [0.024, -0.029, 0.022], [0.034, -0.0195, 0.004], [0.0605, -0.0195, 0.005], [0.0605, 0.0255, 0.005], [0.024, 0.0255, 0.002], [-0.029, 0.0255, 0.022]]), 0.0195, 0.0272, 0.0008, [], 14), orange));
  for (const p of [[-0.020, -0.013], [-0.0205, 0.010]]) add(capScrew(0.003, zinc, [p[0], p[1], 0.0270], [0, 0, 1]));
  /* back: an L with windows, ribs at the foot */
  const back = outline([[-0.0165, 0.024, 0.001], [0.0605, 0.024, 0.001], [0.0605, 0.129, 0.007], [0.0215, 0.129, 0.007], [0.0165, 0.139, 0.008], [0.0165, 0.186, 0.006], [-0.0165, 0.186, 0.006]]);
  add(part(solidXZ(back, 0.0180, 0.0252, 0.0007, [rect(0.0190, 0.030, 0.004, 0.0005, 0.050), rect(0.0190, 0.026, 0.004, 0.0005, 0.089), rect(0.014, 0.024, 0.004, 0, 0.151), rect(0.022, 0.034, 0.004, X, 0.087)], 10), orange));
  for (const x of [-0.0165, 0.0135]) add(part(solidYZ(outline([[0.0190, 0.0265], [0.0190, 0.052, 0.001], [-0.004, 0.0265, 0.001]]), x, x + 0.004, 0.0005), orange));
  /* motor, 35 mm square, hung under its shelf */
  const sq = (s, c) => outline([[-s, -s + c], [-s + c, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s + c, s], [-s, s - c]].map((p) => [p[0] + X, p[1] - 0.0002, 0.0006]));
  add(part(solid(sq(0.0175, 0.0042), 0.0274, 0.0352, 0.0005), zinc), part(solid(sq(0.0171, 0.0052), 0.0350, 0.0480, 0.0002), plain(0x1d1f23, 0.55, 0.4)), part(solid(sq(0.0175, 0.0042), 0.0478, 0.0560, 0.0005), zinc));
  add(sticker(0.024, 0.0104, print(384, 168, (c, w, h) => { c.fillStyle = '#e9ebee'; c.fillRect(0, 0, w, h); c.fillStyle = '#15171b'; c.font = 'bold 50px Arial'; c.fillText('STEP 1.8°', 22, 64); c.font = '38px Arial'; c.fillText('24 V   0.8 A', 22, 118); c.fillRect(22, 136, 250, 8); }), { pos: [X, -0.01745, 0.0415], look: [0, -1, 0], rot: [90, 0, 0] }));
  add(part(solid(outline([[X - 0.0190, -0.0190, 0.004], [X + 0.0200, -0.0190, 0.004], [X + 0.0200, 0.0200, 0.001], [X - 0.0190, 0.0200, 0.001]]), 0.0561, 0.0622, 0.0007, [disc(0.0112, X, 0)], 14), orange));
  for (const x of [-0.013, 0.013]) for (const y of [-0.013, 0.013]) add(capScrew(0.003, zinc, [X + x, y, 0.0620]));
  add(part(lathe(can(0.0108, 0.056, 0.0598, 0.0006), 32), zinc, { pos: [X, 0, 0] }));
  /* lead screw and guide rod */
  const lead = new THREE.Group(); lead.add(thread(0.0040, 0.0020, 0.0595, 0.1275, steel, 0.0009)); lead.position.x = X; add(lead);
  add(part(lathe(can(0.0025, 0.027, 0.116, 0.0003, 2), 18), steel, { pos: [0.0192, 0.0108, 0] }));
  /* the bar that holds the syringe by its wings, and the end of the screw */
  const barShape = () => outline([[-0.0215, -0.0165, 0.004], [-0.0113, -0.0165, 0.0008], [-0.0113, 0, 0.0113], [-0.0080, 0.0085, 0.008], [0, 0.0114, 0.012], [0.0080, 0.0085, 0.008], [0.0113, 0, 0.0113], [0.0113, -0.0165, 0.0008], [0.0605, -0.0165, 0.005], [0.0605, 0.0190, 0.0004], [-0.0215, 0.0190, 0.0004]]);
  add(part(solid(barShape(), 0.1090, 0.1160, 0.0006, [disc(0.0085, X, 0)], 14), orange), part(solid(barShape(), 0.1195, 0.1275, 0.0006, [], 14), orange));
  add(part(solid(outline([[0.0225, -0.0160], [0.0600, -0.0160, 0.004], [0.0600, 0.0190], [0.0225, 0.0190]]), 0.1155, 0.1200, 0, [], 8), orange), part(solidXZ(rect(0.043, 0.006, 0, 0, 0.118), 0.0135, 0.0190, 0), orange));
  add(part(lathe([[0.0040, 0.1270], [0.0080, 0.1270], [0.0080, 0.1286], [0.0074, 0.1290], [0.0040, 0.1290], [0.0040, 0.1270]], 32), steel, { pos: [X, 0, 0] }), part(lathe(can(0.0036, 0.1270, 0.1312, 0.0005, 2), 18), steel, { pos: [X, 0, 0] }));
  for (const y of [-0.0118, 0.0118]) add(capScrew(0.003, zinc, [0.0545, y, 0.1273]));
  /* clip further up */
  add(part(solid(arc(0.0112, 0.0152, -38, 218), 0.1655, 0.1770, 0.0007, [], 26), orange), part(solidXZ(rect(0.016, 0.0115, 0.001, 0, 0.17125), 0.0135, 0.0190, 0.0003), orange));
  for (const a of [-38, 218]) add(part(lathe(can(0.0021, 0.1655, 0.1770, 0.0005, 2), 14), orange, { pos: [Math.cos(a * RAD) * 0.0133, Math.sin(a * RAD) * 0.0133, 0] }));
  /* the slide */
  const zs = 0.0765;
  add(part(solid(outline([[-0.0165, -0.0165, 0.004], [X + 0.0135, -0.0150, 0.006], [X + 0.0135, 0.0150, 0.004], [-0.0165, 0.0165, 0.003]]), zs, zs + 0.0060, 0.0006, [disc(0.0052, X, 0)], 12), black));
  add(part(solid(outline([[-0.0165, -0.0165, 0.004], [-0.0060, -0.0165, 0.001], [-0.0060, 0.006, 0.006], [0.0060, 0.006, 0.006], [0.0060, -0.0165, 0.001], [0.0290, -0.0158, 0.003], [0.0290, 0.0155, 0.003], [-0.0165, 0.0165, 0.003]]), zs + 0.0084, zs + 0.0132, 0.0006, [], 12), black));
  add(part(solid(arc(0.0136, 0.0162, -28, 208), zs + 0.0055, zs + 0.0090, 0, [], 20), black));
  add(part(lathe(can(0.0110, zs + 0.0060, zs + 0.0095, 0.0004, 2), 36), brass, { pos: [X, 0, 0] }), part(lathe(can(0.0062, zs + 0.0090, zs + 0.0180, 0.0005, 2), 26), brass, { pos: [X, 0, 0] }));
  for (const a of [45, 135, 225, 315]) add(capScrew(0.0025, dark, [X + Math.cos(a * RAD) * 0.0083, Math.sin(a * RAD) * 0.0083, zs + 0.0094]));
  add(part(lathe([[0.0026, zs + 0.0125], [0.0052, zs + 0.0125], [0.0052, zs + 0.0235], [0.0026, zs + 0.0235], [0.0026, zs + 0.0125]], 24), steel, { pos: [0.0192, 0.0108, 0] }));
  /* the syringe: plunger, stopper, paste, barrel with its scale */
  const white = plain(0xf0f1ee, 0.42), rubber = plain(0x202226, 0.75), zp = zs + 0.0062, stop = 0.1395, top = 0.2005;
  add(part(lathe(can(0.0126, zp, zp + 0.0020, 0.0007, 3), 40), white));
  for (const a of [0, 90]) add(part(new THREE.BoxGeometry(0.0172, 0.0016, stop - zp), white, { pos: [0, 0, (stop + zp) / 2], rot: [0, 0, a + 38] }));
  for (const z of [0.099, 0.1345]) add(part(lathe(can(0.0092, z, z + 0.0016, 0.0003, 2), 32), white));
  add(part(lathe([[0, stop], [0.0092, stop], [0.0101, stop + 0.0004], [0.0101, stop + 0.0018], [0.0094, stop + 0.0024], [0.0094, stop + 0.0044], [0.0101, stop + 0.0050], [0.0101, stop + 0.0062], [0, stop + 0.0084]], 40), rubber));
  add(part(lathe([[0, stop + 0.0070], [0.00995, stop + 0.0062], [0.00995, top - 0.0006], [0.0060, top + 0.0022], [0.0018, top + 0.0034], [0.0018, top + 0.0110], [0, top + 0.0110]], 44), plain(0x1565d8, 0.32)));
  const clear = new THREE.MeshStandardMaterial({ color: 0xe8f1f5, roughness: 0.08, transparent: true, opacity: 0.34, depthWrite: false }), milky = new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.22, transparent: true, opacity: 0.62, depthWrite: false });
  add(part(lathe([[0.0110, 0.1192], [0.0110, top], [0.0104, top + 0.0012], [0.0060, top + 0.0034], [0.0034, top + 0.0042]], 56), clear));
  add(part(solid(outline([[-0.0195, -0.0065, 0.006], [0.0195, -0.0065, 0.006], [0.0195, 0.0065, 0.006], [-0.0195, 0.0065, 0.006]]), 0.1166, 0.1190, 0.0005), milky), part(lathe(can(0.0124, 0.1166, 0.1190, 0.0006, 2), 44), milky));
  add(band(0.0111, top - 0.0637, top, print(512, 1024, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#0c0d10'; c.strokeStyle = '#0c0d10';
    const Y = (ml) => 6 + ml / 20 * (h - 12);
    for (let i = 0; i <= 20; i++) { const L = i % 5 === 0 ? 210 : 120; c.fillRect(120, Y(i) - 4, L, i % 5 ? 7 : 10); }
    c.font = 'bold 84px Arial'; for (const v of [5, 10, 15]) c.fillText(String(v), 350, Y(v) + 30);
    c.fillText('20', 350, h - 14); c.font = 'bold 60px Arial'; c.fillText('ml', 356, 74);
  }, { clear: true }), -84, 122));
  /* lock and needle */
  add(part(lathe([[0.0034, top + 0.0040], [0.0062, top + 0.0040], [0.0062, top + 0.0116], [0.0056, top + 0.0122], [0.0034, top + 0.0122]], 28), milky));
  const hub = plain(0x0f9d63, 0.35);
  /* a tapered plastic tip, as used for paste and glue */
  add(part(lathe([[0, top + 0.0090], [0.0048, top + 0.0090], [0.0048, top + 0.0132], [0.0043, top + 0.0140], [0.0034, top + 0.0190], [0.0030, top + 0.0200], [0.0011, top + 0.0408], [0.0008, top + 0.0412], [0, top + 0.0412]], 28), hub));
  for (const a of [0, 90, 180, 270]) add(part(new THREE.BoxGeometry(0.0106, 0.0010, 0.0050), hub, { pos: [0, 0, top + 0.0150], rot: [0, 0, a] }));
  /* the motor's four wires, down into the foot */
  add(part(solidXZ(rect(0.0125, 0.0058, 0.0006, 0.0300, 0.0318), -0.0222, -0.0172, 0.0003), plain(0xf2f1ea, 0.5)));
  [0x1d1f24, 0x19a04c, 0xd22b26, 0x1f55c8].forEach((c, i) => { const x = 0.0262 + i * 0.0025; add(part(line([[x, -0.0212, 0.0316], [x, -0.0262, 0.0322], [x - 0.004, -0.0290, 0.0345 + i * 0.0006], [0.0120 + i * 0.0014, -0.0262, 0.0350], [0.0065 + i * 0.0013, -0.0215, 0.0318], [0.0055 + i * 0.0010, -0.0200, 0.0262]], 0.00068, 34, 7), plain(c, 0.45), { crease: 60 })); });
  add(part(lathe([[0.0026, 0], [0.0044, 0], [0.0046, 0.0008], [0.0040, 0.0016], [0.0026, 0.0016], [0.0026, 0]], 24), rubber, { pos: [0.0070, -0.0200, 0.0270] }));
  return g;
}
