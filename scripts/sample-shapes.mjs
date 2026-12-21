#!/usr/bin/env node
/* Samples the tool shapes in stage/geo.mjs into evenly spaced surface points and writes toolif/shapes.js.
   Run from the repository root:  node scripts/sample-shapes.mjs
   Output per tool: n points, positions as int16 in 0.1 mm (x, y, z), then int8 normal (x, y, z) and a flag
   (1 = on the working part). Points are ordered from the mount face outward. */
import { writeFileSync } from 'node:fs';
import * as THREE from '../vendor/three/three.module.min.mjs';
import { buildIron, buildKnife, buildDriver, buildTorch, buildGlue } from '../stage/geo.mjs';

const TOOLS = {
  iron: { build: buildIron, n: 5200, site: (p) => p.z > 0.12355 },
  knife: { build: buildKnife, n: 3400, site: (p) => Math.abs(p.x) < 0.002 && p.y > 0.0085 && p.z > 0.234 },
  driver: { build: buildDriver, n: 2600, site: (p) => p.z > 0.1885 },
  torch: { build: buildTorch, n: 2400, site: (p) => p.z > 0.1498 },
  glue: { build: buildGlue, n: 2600, site: (p) => p.z > 0.1675 }
};
let seed = 20261218;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function triangles(group) {
  group.updateMatrixWorld(true);
  const out = [];
  group.traverse((m) => {
    if (!m.isMesh || m.name === 'led' || m.name === 'mate' || m.name === 'index') return;          /* not the lamp, not the face that goes into the base, not the index marks */
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    g.applyMatrix4(m.matrixWorld);
    const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const p = g.attributes.position, n = src.attributes.normal, id = out.length;
    const tris = [];
    for (let k = 0; k < p.count; k += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(p, k), b = new THREE.Vector3().fromBufferAttribute(p, k + 1), c = new THREE.Vector3().fromBufferAttribute(p, k + 2);
      const area = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).length() / 2;
      if (area < 1e-12) continue;
      const na = new THREE.Vector3().fromBufferAttribute(n, k).applyMatrix3(nm).normalize();
      const nb = new THREE.Vector3().fromBufferAttribute(n, k + 1).applyMatrix3(nm).normalize();
      const nc = new THREE.Vector3().fromBufferAttribute(n, k + 2).applyMatrix3(nm).normalize();
      tris.push({ a, b, c, na, nb, nc, area });
    }
    out.push({ id, name: m.userData.mat, tris, box: new THREE.Box3().setFromBufferAttribute(p) });
  });
  return out;
}
/* is point p inside the closed mesh? count crossings of a ray */
const DIR = new THREE.Vector3(0.5377, 0.3411, 0.7709).normalize();
function inside(p, mesh) {
  if (!mesh.box.containsPoint(p)) return false;
  let hits = 0;
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), h = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Vector3();
  for (const t of mesh.tris) {
    e1.subVectors(t.b, t.a); e2.subVectors(t.c, t.a); h.crossVectors(DIR, e2);
    const det = e1.dot(h);
    if (Math.abs(det) < 1e-15) continue;
    const f = 1 / det; s.subVectors(p, t.a);
    const u = f * s.dot(h); if (u < 0 || u > 1) continue;
    q.crossVectors(s, e1);
    const v = f * DIR.dot(q); if (v < 0 || u + v > 1) continue;
    if (f * e2.dot(q) > 1e-9) hits++;
  }
  return hits % 2 === 1;
}

const result = {};
for (const [key, tool] of Object.entries(TOOLS)) {
  const meshes = triangles(tool.build({}));
  const box = new THREE.Box3();
  meshes.forEach((m) => box.union(m.box));
  /* candidates, spread by area */
  const all = [];
  meshes.forEach((m) => m.tris.forEach((t) => all.push([m, t])));
  const total = all.reduce((s, x) => s + x[1].area, 0);
  const cum = []; let acc = 0;
  all.forEach((x) => { acc += x[1].area; cum.push(acc); });
  const C = 150000, cand = [];
  for (let i = 0; i < C; i++) {
    const r = rnd() * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
    const [m, t] = all[lo];
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    const p = new THREE.Vector3().addScaledVector(t.a, w).addScaledVector(t.b, u).addScaledVector(t.c, v);
    const n = new THREE.Vector3().addScaledVector(t.na, w).addScaledVector(t.nb, u).addScaledVector(t.nc, v).normalize();
    cand.push({ p, n, m, hidden: null });
  }
  const hidden = (c) => {
    if (c.hidden === null) {
      const probe = c.p.clone().addScaledVector(c.n, 0.0004);
      c.hidden = meshes.some((o) => o !== c.m && inside(probe, o));
    }
    return c.hidden;
  };
  /* keep points no closer than r to each other; find the r that gives the wanted count */
  const run = (r) => {
    const grid = new Map(), keep = [], cell = r;
    const key3 = (x, y, z) => x + ',' + y + ',' + z;
    for (const c of cand) {
      const gx = Math.floor(c.p.x / cell), gy = Math.floor(c.p.y / cell), gz = Math.floor(c.p.z / cell);
      let ok = true;
      for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++) for (let dz = -1; dz <= 1 && ok; dz++) {
        const list = grid.get(key3(gx + dx, gy + dy, gz + dz));
        if (list) for (const o of list) if (o.p.distanceToSquared(c.p) < r * r && o.n.dot(c.n) > -0.2) { ok = false; break; }
      }
      if (!ok || hidden(c)) continue;
      const k = key3(gx, gy, gz);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(c);
      keep.push(c);
    }
    return keep;
  };
  let lo = 0.001, hi = 0.012, keep = [];
  for (let it = 0; it < 14; it++) {
    const r = (lo + hi) / 2;
    keep = run(r);
    if (keep.length > tool.n) lo = r; else hi = r;
    if (Math.abs(keep.length - tool.n) < tool.n * 0.01) break;
  }
  keep.sort((a, b) => a.p.z - b.p.z);
  const P = new Int16Array(keep.length * 3), Nn = new Int8Array(keep.length * 4);
  let sites = 0;
  keep.forEach((c, i) => {
    P[i * 3] = Math.round(c.p.x * 1e4); P[i * 3 + 1] = Math.round(c.p.y * 1e4); P[i * 3 + 2] = Math.round(c.p.z * 1e4);
    Nn[i * 4] = Math.round(c.n.x * 127); Nn[i * 4 + 1] = Math.round(c.n.y * 127); Nn[i * 4 + 2] = Math.round(c.n.z * 127);
    const s = tool.site(c.p) ? 1 : 0; Nn[i * 4 + 3] = s; sites += s;
  });
  const b64 = (arr) => Buffer.from(arr.buffer).toString('base64');
  const mm = (v) => Math.round(v * 1e4) / 10;
  result[key] = { n: keep.length, p: b64(P), m: b64(Nn) };
  console.log(key, 'points', keep.length, 'on the working part', sites, '| bounds mm', [mm(box.min.x), mm(box.min.y), mm(box.min.z)], [mm(box.max.x), mm(box.max.y), mm(box.max.z)], '| area cm2', Math.round(total * 1e4), '| meshes', meshes.length, 'triangles', all.length);
}
const text = '/* Shape of the two tools as surface points. Written by scripts/sample-shapes.mjs from stage/geo.mjs.\n' +
  '   p: int16 x, y, z in 0.1 mm, origin on the mount face. m: int8 normal x, y, z, then 1 where the point is on the working part. */\n' +
  'window.XL_SHAPES = ' + JSON.stringify(result) + ';\n';
writeFileSync(new URL('../toolif/shapes.js', import.meta.url), text);
console.log('wrote toolif/shapes.js', text.length, 'bytes');
