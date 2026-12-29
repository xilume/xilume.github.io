#!/usr/bin/env node
/* Offline checks of toolplace/mesh.mjs and toolplace/mesh-worker.mjs: no network, no browser.
   Run from the repository root:  node scripts/test-mesh.mjs
   Every test file is made here in code: the five tools of stage/geo.mjs written as STL in an arbitrary frame (they must come back
   as the numbers in toolif/tools.js), parts of the kind makers send, with holes, counterbores, ribs, wrong winding, wrong unit, and
   one test for every kind of file that was once read wrongly. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { Worker } from 'node:worker_threads';
import vm from 'node:vm';
import * as THREE from '../vendor/three/three.module.min.mjs';
import * as GEO from '../stage/geo.mjs';
import * as mesh from '../toolplace/mesh.mjs';

const root = new URL('../', import.meta.url), started = performance.now();
let count = 0, failed = 0, stray = 0;
process.on('unhandledRejection', () => { stray++; });
async function test(name, run) {
  try { await run(); count++; console.log(`PASS ${name}`); } catch (err) { failed++; console.error(`FAIL ${name}\n     ${String((err && err.stack) || err).split('\n').slice(0, 4).join('\n     ')}`); }
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what || 'value'}: ${a} is not within ${tol} of ${b}`);
const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/* ---------- shapes, in millimetres. Each is drawn with its mount face on z = 0 and the tool hanging towards +z ---------- */
const quad = (o, a, b, c, d) => o.push(...a, ...b, ...c, ...a, ...c, ...d);
function box(x0, y0, z0, x1, y1, z1) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], o = [];
  for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quad(o, p[f[0]], p[f[1]], p[f[2]], p[f[3]]);
  return o;
}
const volume = (t) => { let v = 0; for (let i = 0; i < t.length; i += 9) v += t[i] * (t[i + 4] * t[i + 8] - t[i + 5] * t[i + 7]) + t[i + 1] * (t[i + 5] * t[i + 6] - t[i + 3] * t[i + 8]) + t[i + 2] * (t[i + 3] * t[i + 7] - t[i + 4] * t[i + 6]); return v / 6; };
const reversed = (t) => { const o = t.slice(); for (let i = 0; i < o.length; i += 9) for (let k = 0; k < 3; k++) { const s = o[i + 3 + k]; o[i + 3 + k] = o[i + 6 + k]; o[i + 6 + k] = s; } return o; };
const outward = (t) => (volume(t) < 0 ? reversed(t) : t);
/* a solid of revolution about z. profile: [[radius, z], ...]; a profile that starts and ends on the axis, or a closed ring of points */
function lathe(profile, n = 48, cx = 0, cy = 0) {
  const o = [], ring = profile[0][0] > 0, m = profile.length, at = (p, a) => [cx + p[0] * Math.cos(a * 2 * Math.PI / n), cy + p[0] * Math.sin(a * 2 * Math.PI / n), p[1]];
  for (let i = 0; i < (ring ? m : m - 1); i++) for (let a = 0; a < n; a++) {
    const p = profile[i], q = profile[(i + 1) % m];
    if (p[0] > 0) o.push(...at(p, a), ...at(q, a), ...at(p, a + 1));
    if (q[0] > 0) o.push(...at(p, a + 1), ...at(q, a), ...at(q, a + 1));
  }
  return outward(o);
}
const cyl = (r, z0, z1, n = 48, cx = 0, cy = 0) => lathe([[0, z0], [r, z0], [r, z1], [0, z1]], n, cx, cy);
function sphere(r, cx, cy, cz, n = 40) {
  const p = []; for (let i = 0; i <= n / 2; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n; p.push([i === 0 || i === n / 2 ? 0 : r * Math.cos(a), cz + r * Math.sin(a)]); }
  return lathe(p, n, cx, cy);
}
/* a plate from z0 to z1 cut into cells; a cell may carry a through hole (d) with a counterbore (D, depth c) on the z1 side */
function plate(xs, ys, z0, z1, holes = {}, k = 6) {
  const o = [], lerp = (a, b, i) => a + (b - a) * i / k;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, P = [], h = holes[i + ',' + j];
    for (let s = 0; s < k; s++) P.push([lerp(x0, x1, s), y0]);
    for (let s = 0; s < k; s++) P.push([x1, lerp(y0, y1, s)]);
    for (let s = k; s > 0; s--) P.push([lerp(x0, x1, s), y1]);
    for (let s = k; s > 0; s--) P.push([x0, lerp(y0, y1, s)]);
    const N = P.length, on = (r, m) => { const p = P[m % N], l = Math.hypot(p[0] - cx, p[1] - cy); return [cx + (p[0] - cx) * r / l, cy + (p[1] - cy) * r / l]; };
    for (let m = 0; m < N; m++) {
      const a = P[m], b = P[(m + 1) % N];
      if (!h) { o.push(cx, cy, z1, a[0], a[1], z1, b[0], b[1], z1, cx, cy, z0, b[0], b[1], z0, a[0], a[1], z0); }
      else {
        const r = h.d / 2, R = (h.D || h.d) / 2, zc = h.D ? z1 - h.c : z1, A = on(R, m), B = on(R, m + 1), a2 = on(r, m), b2 = on(r, m + 1);
        o.push(a[0], a[1], z1, b[0], b[1], z1, B[0], B[1], z1, a[0], a[1], z1, B[0], B[1], z1, A[0], A[1], z1);            /* top, round the hole */
        if (h.D) {
          o.push(A[0], A[1], z1, B[0], B[1], z1, B[0], B[1], zc, A[0], A[1], z1, B[0], B[1], zc, A[0], A[1], zc);          /* wall of the counterbore */
          o.push(A[0], A[1], zc, B[0], B[1], zc, b2[0], b2[1], zc, A[0], A[1], zc, b2[0], b2[1], zc, a2[0], a2[1], zc);    /* its floor */
        }
        o.push(a2[0], a2[1], zc, b2[0], b2[1], zc, b2[0], b2[1], z0, a2[0], a2[1], zc, b2[0], b2[1], z0, a2[0], a2[1], z0);  /* wall of the hole */
        o.push(a[0], a[1], z0, a2[0], a2[1], z0, b2[0], b2[1], z0, a[0], a[1], z0, b2[0], b2[1], z0, b[0], b[1], z0);          /* underside */
      }
      const edge = (a[0] === b[0] && (a[0] === xs[0] || a[0] === xs[xs.length - 1])) || (a[1] === b[1] && (a[1] === ys[0] || a[1] === ys[ys.length - 1]));
      if (edge) o.push(b[0], b[1], z1, a[0], a[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z0);
    }
  }
  return o;
}
const SHAPES = {
  /* a body with a square flange on top (four holes on a 70.7 mm circle) and two fingers */
  gripper: () => [...plate([-40, -32, -18, 18, 32, 40], [-40, -32, -18, 18, 32, 40], 0, 10, { '1,1': { d: 6.6 }, '3,1': { d: 6.6 }, '1,3': { d: 6.6 }, '3,3': { d: 6.6 } }), ...box(-30, -25, 9, 30, 25, 80), ...box(-24, -15, 78, -12, 15, 130), ...box(12, -15, 78, 24, 15, 130)],
  /* a round handle with a thin wide blade: the only face a module can go on is the small end of the handle */
  spatula: () => [...cyl(12.5, 0, 120), ...box(-35, -1.25, 115, 35, 1.25, 225)],
  /* a suction cup: a threaded stub with an air hole, widening to a thin rim */
  suction: () => lathe([[2, 0], [6.5, 0], [6.5, 12], [9, 14], [9, 22], [20, 38], [20, 40], [18.5, 40], [8, 28], [2, 26]], 64),
  /* an angle bracket: the base has counterbored holes on the inside, so the plain side is the one that is bolted on */
  bracket: () => [...plate([-35, -29, -17, 17, 29, 35], [-35, -29, -17, 17, 29, 35], 0, 8, { '1,1': { d: 5.5, D: 10, c: 5 }, '3,1': { d: 5.5, D: 10, c: 5 }, '1,3': { d: 5.5, D: 10, c: 5 }, '3,3': { d: 5.5, D: 10, c: 5 } }), ...box(-35, 27, 7, 35, 35, 67)],
  /* an arm that goes down, then sideways, with a round flange at the top */
  larm: () => [...cyl(31.5, 0, 10, 64), ...box(-15, -10, 9, 15, 10, 110), ...box(-15, -10, 90, 150, 10, 110), ...cyl(10, 105, 140, 32, 140, 0)],
  /* a closed box with a closed cavity and one rib across the cavity */
  hollow: () => [...box(-30, -30, 0, 30, 30, 100), ...reversed(box(-26, -26, 4, 26, 26, 96)), ...box(-1, -26, 4, 1, 26, 96)],
  /* four solids pushed into each other, as an assembly is exported */
  assembly: () => [...cyl(30, 0, 15, 64), ...box(-25, -25, 10, 25, 25, 70), ...sphere(20, 0, 0, 80), ...box(-40, -8, 30, 40, 8, 46)],
  plate: () => box(-50, -30, 0, 50, 30, 5),
  sphere: () => sphere(40, 0, 0, 40),
  /* a round flange with a spigot that stands 3 mm proud of the mount face, as flanges with a centring boss have */
  spigot: () => [...cyl(31.5, 0, 8, 64), ...cyl(15.75, -3, 1, 48), ...cyl(20, 7, 80, 48)]
};

/* ---------- frames and file writers ---------- */
function rotation(ax, ay, az, deg) {
  const l = Math.hypot(ax, ay, az), x = ax / l, y = ay / l, z = az / l, c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
const IDENT = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0], s: 1 };
const FRAME = { r: rotation(0.3, -0.8, 0.52, 67), t: [12.5, -40.25, 7.75], s: 1 };          /* an arbitrary file frame */
const into = (f, p) => [f.s * (f.r[0] * p[0] + f.r[1] * p[1] + f.r[2] * p[2]) + f.t[0], f.s * (f.r[3] * p[0] + f.r[4] * p[1] + f.r[5] * p[2]) + f.t[1], f.s * (f.r[6] * p[0] + f.r[7] * p[1] + f.r[8] * p[2]) + f.t[2]];
const outOf = (f, p) => { const x = (p[0] - f.t[0]) / f.s, y = (p[1] - f.t[1]) / f.s, z = (p[2] - f.t[2]) / f.s; return [f.r[0] * x + f.r[3] * y + f.r[6] * z, f.r[1] * x + f.r[4] * y + f.r[7] * z, f.r[2] * x + f.r[5] * y + f.r[8] * z]; };
const moved = (t, f) => { const o = new Array(t.length); for (let i = 0; i < t.length; i += 3) { const p = into(f, [t[i], t[i + 1], t[i + 2]]); o[i] = p[0]; o[i + 1] = p[1]; o[i + 2] = p[2]; } return o; };
function stlBinary(t, opt = {}) {
  const n = t.length / 9, b = new Uint8Array(84 + n * 50 + (opt.trailing || 0)), d = new DataView(b.buffer);
  Buffer.from(opt.header || 'made by test-mesh').copy(b, 0, 0, 80);
  d.setUint32(80, opt.declared === undefined ? n : opt.declared, true);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 9; k++) d.setFloat32(96 + i * 50 + k * 4, t[i * 9 + k], true); if (opt.colour) d.setUint16(132 + i * 50, 0x8000 | (i * 37 & 0x7fff), true); }
  for (let i = 0; i < (opt.trailing || 0); i++) b[84 + n * 50 + i] = 0x20 + (i % 60);
  return b;
}
function stlAscii(t, opt = {}) {
  const nl = opt.crlf ? '\r\n' : '\n', n = t.length / 9, parts = opt.solids || 1, out = [];
  for (let s = 0; s < parts; s++) {
    out.push(`solid part${s}`);
    for (let i = Math.floor(n * s / parts); i < Math.floor(n * (s + 1) / parts); i++) {
      out.push(' facet normal 0 0 0', opt.tabs ? '\t\touter   loop' : '  outer loop');
      for (let k = 0; k < 3; k++) out.push(`${opt.tabs ? '\t \t' : '   '}vertex ${opt.exp ? t[i * 9 + k * 3].toExponential(9) : t[i * 9 + k * 3]}  ${t[i * 9 + k * 3 + 1]}\t${opt.exp ? t[i * 9 + k * 3 + 2].toExponential(9) : t[i * 9 + k * 3 + 2]}`);
      out.push('  endloop', ' endfacet');
    }
    out.push(`endsolid part${s}`, '');
  }
  const text = out.join(nl);
  return new Uint8Array(Buffer.from(opt.upper ? text.toUpperCase() : text));
}
function indexed(t) {
  const at = new Map(), v = [], f = [];
  for (let i = 0; i < t.length; i += 3) { const key = t[i] + ',' + t[i + 1] + ',' + t[i + 2]; let k = at.get(key); if (k === undefined) { k = v.length / 3; at.set(key, k); v.push(t[i], t[i + 1], t[i + 2]); } f.push(k); }
  return { v, f };
}
function obj(t, opt = {}) {
  const { v, f } = indexed(t), n = v.length / 3, out = ['# made by test-mesh', 'mtllib none.mtl', 'o first'];
  for (let i = 0; i < n; i++) out.push(`v ${v[i * 3]} ${v[i * 3 + 1]} ${v[i * 3 + 2]}${opt.colour ? ' 0.5 0.5 0.5' : ''}`);
  out.push('vt 0 0', 'vn 0 0 1');
  for (let i = 0; i < f.length; i += 3) {
    if (i === Math.floor(f.length / 6) * 3) out.push('g second', 'o second', 'usemtl grey', 's off');
    const ref = (k) => { const a = opt.negative && i % 2 ? k - n : k + 1, m = (i / 3) % 4; return m === 0 ? `${a}` : m === 1 ? `${a}/1` : m === 2 ? `${a}//1` : `${a}/1/1`; };
    out.push(opt.joined && i % 5 === 0 ? `f ${ref(f[i])} \\\n   ${ref(f[i + 1])} \\\r\n ${ref(f[i + 2])}` : `f ${ref(f[i])} ${ref(f[i + 1])}\t${ref(f[i + 2])}`);
  }
  return new Uint8Array(Buffer.from(out.join(opt.crlf ? '\r\n' : '\n') + '\n'));
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {          /* files: [{ name, data, store }] */
  const parts = [], dir = [];
  let at = 0;
  for (const f of files) {
    const raw = Buffer.from(f.data), name = Buffer.from(f.name), packed = f.store ? raw : deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(f.flags || 0, 6); h.writeUInt16LE(f.method !== undefined ? f.method : f.store ? 0 : 8, 8); h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); h.copy(c, 8, 6, 30); c.writeUInt32LE(at, 42);
    parts.push(h, name, packed); dir.push(c, name);
    at += 30 + name.length + packed.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, d, e]));
}
const xmlObject = (id, t) => { const { v, f } = indexed(t); let s = `<object id="${id}" type="model"><mesh><vertices>`; for (let i = 0; i < v.length; i += 3) s += `<vertex x="${v[i]}" y="${v[i + 1]}" z="${v[i + 2]}"/>`; s += '</vertices><triangles>'; for (let i = 0; i < f.length; i += 3) s += `<triangle v1="${f[i]}" v2="${f[i + 1]}" v3="${f[i + 2]}" pid="1" p1="0"/>`; return s + '</triangles></mesh></object>'; };
const xmlModel = (unit, inner, build) => `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="${unit}" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">\n<!-- a comment with a > in it and <vertex x="1" y="2" z="3"/> -->\n<metadata name="Title">test</metadata><resources>${inner}</resources><build>${build}</build></model>`;
const TYPES = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
const threeMf = (t, opt = {}) => zip([{ name: '[Content_Types].xml', data: TYPES, store: true }, { name: '3D/3dmodel.model', data: xmlModel(opt.unit || 'millimeter', xmlObject(1, t), '<item objectid="1"/>'), store: !!opt.store }]);

/* ---------- reading a shape and comparing it with how it was drawn ---------- */
const mm = (m) => m * 1000;
const text = (s) => new TextEncoder().encode(s), said = (b) => new TextDecoder().decode(b);
/* the reading must end in this error */
const code = (p, c, more = () => true) => assert.rejects(p, (e) => { assert.ok(e instanceof mesh.MeshError, String((e && e.stack) || e)); assert.equal(e.code, c); assert.ok(more(e.data), JSON.stringify(e.data)); return true; });
async function loaded(tris, frame = FRAME, name = 'part.stl') { return mesh.load(stlBinary(moved(tris, frame)), { name }); }
/* where the engine puts the design frame's origin and axes: x and y of the design in the engine's frame */
function compare(P, frame, s = 1) {
  const m = P.matrix, to = (p) => { const q = into(frame, p); return [mm(m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12]), mm(m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13]), mm(m[2] * q[0] + m[6] * q[1] + m[10] * q[2] + m[14])]; };
  const o = to([0, 0, 0]), z = to([0, 0, 100 / s]), x = to([100 / s, 0, 0]);
  return { origin: o, z: [(z[0] - o[0]) / 100, (z[1] - o[1]) / 100, (z[2] - o[2]) / 100], x: [(x[0] - o[0]) / 100, (x[1] - o[1]) / 100, (x[2] - o[2]) / 100] };
}
function mountIs(M, P, frame, at = [0, 0, 0], tol = 0.2) {
  const m = P.matrix, to = (p) => { const q = into(frame, p); return [mm(m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12]), mm(m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13]), mm(m[2] * q[0] + m[6] * q[1] + m[10] * q[2] + m[14])]; };
  const o = to(at), z = to([at[0], at[1], at[2] + 100]);
  near(z[2] - o[2], 100, 0.05, 'the tool hangs along +z');
  near(Math.hypot(o[0], o[1], o[2]), 0, tol, 'origin at the middle of the mount face (mm)');
}

/* ---------- reading the formats ---------- */
const CUBE = box(0, 0, 0, 20, 30, 40), REF = { volume: 24000, area: 5200 };
function sameCube(M, scale = 1, shells = 1) {
  assert.equal(M.T, 12); assert.equal(M.V, 8); assert.equal(M.closed, true); assert.equal(M.shells, shells);
  near(M.volume, REF.volume * scale ** 3, 1e-6 * REF.volume * scale ** 3, 'volume'); near(M.total, REF.area * scale ** 2, 1e-6 * REF.area * scale ** 2, 'area');
}
await test('binary STL: plain, starting with the word solid, with bytes after the triangles, with colours, with a count of 0', async () => {
  sameCube(await mesh.load(stlBinary(CUBE), { name: 'a.stl' }));
  const solid = stlBinary(CUBE, { header: 'solid cube exported by a CAD program' });
  assert.deepEqual(mesh.sniff(solid, 'a.stl'), { format: 'stl', variant: 'binary', readable: true });
  sameCube(await mesh.load(solid, { name: 'a.stl' }));
  sameCube(await mesh.load(stlBinary(CUBE, { trailing: 77 }), { name: 'a.stl' }));
  sameCube(await mesh.load(stlBinary(CUBE, { trailing: 300, header: 'solid with a tail' }), {}));
  sameCube(await mesh.load(stlBinary(CUBE, { colour: true, header: 'COLOR=\x10\x20\x30\xff,MATERIAL=' }), { name: 'a.STL' }));
  sameCube(await mesh.load(stlBinary(CUBE, { declared: 0 }), { name: 'a.stl' }));
  sameCube(await mesh.load(stlBinary(CUBE).buffer, {}));
});
await test('ASCII STL: tabs, CRLF, upper case, exponents, several solids', async () => {
  for (const opt of [{}, { tabs: true, crlf: true }, { upper: true }, { exp: true, solids: 3 }, { upper: true, crlf: true, solids: 2, tabs: true }]) {
    const b = stlAscii(CUBE, opt);
    assert.equal(mesh.sniff(b, '').variant, 'ascii');
    sameCube(await mesh.load(b, {}));
  }
  const fan = 'solid p\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 10 0 0\nvertex 10 10 0\nvertex 0 10 0\nendloop\nendfacet\nendsolid';
  const M = await mesh.load(new TextEncoder().encode(fan), { name: 'quad.stl' });
  assert.equal(M.T, 2); near(M.total, 100, 1e-6);
});
await test('OBJ: v/vt/vn forms, negative indices, joined lines, several objects, polygons', async () => {
  for (const opt of [{}, { negative: true }, { joined: true, crlf: true }, { colour: true, negative: true, joined: true }]) sameCube(await mesh.load(obj(CUBE, opt), { name: 'cube.obj' }));
  const quads = 'v 0 0 0\nv 20 0 0\nv 20 30 0\nv 0 30 0\nv 0 0 40\nv 20 0 40\nv 20 30 40\nv 0 30 40\nvn 0 0 1\nf 1 4 3 2\nf 5//1 6//1 7//1 8//1\nf -8 -7 -3 \\\n -4\nf 2/1/1 3/1/1 7/1/1 6/1/1\nf 3 4 8 7\nf 4 1 5 8\nl 1 2\nf 1 2\nf 1 2 99\n';
  const M = await mesh.load(new TextEncoder().encode(quads), {});
  sameCube(M); assert.equal(M.skipped, 1, 'the face with an index that does not exist is counted');
});
await test('3MF: stored and deflated, unit, components, build transforms, a part in another file', async () => {
  for (const store of [true, false]) { const M = await mesh.load(threeMf(CUBE, { store }), { name: 'cube.3mf' }); sameCube(M); assert.equal(M.unit, 'mm'); assert.deepEqual(mesh.proposeUnit(M), { unit: 'mm', sure: true, from: 'file', longest: mesh.proposeUnit(M).longest }); }
  const inch = await mesh.load(threeMf(CUBE, { unit: 'inch' }), {});
  assert.equal(inch.unit, 'in'); near(mesh.place(inch, {}).size.reduce((a, b) => Math.max(a, b)), 40 * 0.0254, 1e-9, 'longest side in metres');
  /* object 2 is two copies of object 1; the build puts object 2 down twice, once mirrored; object 5 lives in another part */
  const main = xmlModel('millimeter', xmlObject(1, CUBE) + '<object id="2" type="model"><components><component objectid="1"/><component objectid="1" transform="1 0 0 0 1 0 0 0 1 100 0 0"/><component objectid="5" p:path="/3D/Objects/extra.model" transform="0 1 0 -1 0 0 0 0 1 0 100 0"/></components></object>',
    '<item objectid="2"/><item objectid="2" transform="-1 0 0 0 1 0 0 0 1 0 0 200" printable="1"/>');
  const extra = xmlModel('millimeter', xmlObject(5, CUBE), '');
  const M = await mesh.load(zip([{ name: '_rels/.rels', data: '<Relationships/>' }, { name: '3D/3dmodel.model', data: main }, { name: '3D/Objects/extra.model', data: extra, store: true }]), { name: 'a.3mf' });
  assert.equal(M.T, 72); assert.equal(M.shells, 6); assert.equal(M.closed, true);
  near(M.volume, 6 * REF.volume, 0.01, 'six cubes'); assert.equal(M.winding.changed, 0, 'the mirrored copies are put down the right way out');
  assert.deepEqual([M.min, M.max].map((p) => p.map(Math.round)), [[-120, 0, 0], [120, 120, 240]]);
});
await test('triangles with no area or with numbers that are not finite are left out and counted', async () => {
  const t = [...CUBE, 1, 1, 1, 1, 1, 1, 5, 5, 5, 0, 0, 0, 1, 1, 1, 2, 2, 2, NaN, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, Infinity, 0, 0, 0, 1, 0];
  const M = await mesh.load(stlBinary(t), {}); sameCube(M); assert.equal(M.skipped, 4);
  const text = new TextDecoder().decode(stlAscii(CUBE)).replace('endsolid part0', 'facet normal 0 0 0\nouter loop\nvertex nan 0 0\nvertex 1 0 0\nvertex 0 inf 0\nendloop\nendfacet\nendsolid part0');
  const A = await mesh.load(new TextEncoder().encode(text), {}); sameCube(A); assert.equal(A.skipped, 1);
});
await test('other formats are named, so the page can say which export to use', async () => {
  const enc = (s) => new TextEncoder().encode(s), is = (b, name, format) => { const k = mesh.sniff(b, name); assert.equal(k.readable, false, name); assert.equal(k.format, format, name); };
  is(enc('ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((\'\'),\'2;1\');'), 'part.dat', 'step');
  is(enc('solid?'), 'gripper.STEP', 'step'); is(enc('x'), 'a.stp', 'step');
  is(enc(' '.repeat(72) + 'S      1\n' + '1H,,1H;'.padEnd(72) + 'G      1\n'), 'noext', 'iges'); is(enc('x'), 'a.igs', 'iges');
  is(new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 0, 0, 0, 0]), 'model', 'glb'); is(enc('{"asset":{"version":"2.0"}}'), 'a.gltf', 'gltf');
  is(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'old.SLDPRT', 'sldprt'); is(new Uint8Array(200).fill(7), 'new.sldprt', 'sldprt'); is(new Uint8Array(200).fill(7), 'a.sldasm', 'sldprt');
  is(zip([{ name: 'FusionAssetName[Active]/Breps.BlobParts/a.smb', data: 'x' }]), 'tool.f3d', 'f3d'); is(zip([{ name: 'a.txt', data: 'x' }]), 'files.zip', 'zip');
  is(enc('ply\nformat ascii 1.0\n'), 'a', 'ply'); is(enc('; generated by a slicer\nG28 X0\nG1 X10 Y10 E1\n'), 'print', 'gcode'); is(enc('<?xml version="1.0"?><COLLADA>'), 'a', 'dae');
  is(enc('x'), 'a.x_t', 'parasolid'); is(enc('x'), 'a.ipt', 'inventor'); is(enc('x'), 'a.3dm', '3dm'); is(enc('x'), 'a.fcstd', 'fcstd'); is(enc('hello'), 'notes.txt', 'txt');
  for (const [b, name, format] of [[enc('ISO-10303-21;'), 'a.step', 'step'], [new Uint8Array(300).fill(1), 'a.sldprt', 'sldprt'], [new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]), 'a.glb', 'glb']]) {
    await assert.rejects(mesh.load(b, { name }), (e) => e instanceof mesh.MeshError && e.code === 'unsupported' && e.data.format === format);
  }
});
await test('limits are checked before memory is taken; broken files give a code', async () => {
  const big = new Uint8Array(84 + 50 * 4); new DataView(big.buffer).setUint32(80, 40000000, true);
  await code(mesh.load(stlBinary(CUBE), { limits: { bytes: 100 } }), 'too-large', (d) => d.bytes === 684 && d.limit === 100);
  await code(mesh.load(stlBinary(CUBE), { name: 'a.stl', limits: { triangles: 11 } }), 'too-many-triangles', (d) => d.triangles === 12 && d.limit === 11 && d.format === 'stl');
  await code(mesh.load(big, { name: 'a.stl' }), 'truncated', (d) => d.triangles === 40000000 && d.read === 4);
  await code(mesh.load(new Uint8Array(0), { name: 'a.stl' }), 'truncated', (d) => d.read === 0);
  await code(mesh.load(stlBinary(CUBE).subarray(0, 500), { name: 'a.stl' }), 'truncated', (d) => d.triangles === 12 && d.read === 8);
  await code(mesh.load(stlAscii(CUBE), { limits: { triangles: 5 } }), 'too-many-triangles', (d) => d.atLeast === 6 && d.limit === 5);
  await code(mesh.load(obj(CUBE), { name: 'a.obj', limits: { triangles: 5 } }), 'too-many-triangles', (d) => d.format === 'obj');
  await code(mesh.load(threeMf(CUBE), { limits: { triangles: 5 } }), 'too-many-triangles', (d) => d.format === '3mf');
  await code(mesh.load(new Uint8Array(84), { name: 'a.stl' }), 'empty');
  await code(mesh.load(new TextEncoder().encode('solid nothing\nendsolid nothing\n'), {}), 'empty');
  await code(mesh.load(stlBinary([0, 0, 0, 0, 0, 0, 0, 0, 0]), {}), 'empty', (d) => d.skipped === 1);
  await code(mesh.load(new TextEncoder().encode('v 0 0 0\nv 1 0 0\n'), { name: 'a.obj' }), 'empty');
  await code(mesh.load(zip([{ name: 'a.txt', data: 'x' }]), { name: 'a.3mf' }), 'broken', (d) => d.detail === 'no-model');
  const good = threeMf(CUBE), cut = good.subarray(0, good.length - 30);
  await code(mesh.load(cut, { name: 'a.3mf' }), 'broken', (d) => d.detail === 'zip');
  const only = zip([{ name: '3D/3dmodel.model', data: xmlModel('millimeter', xmlObject(1, CUBE), '<item objectid="1"/>') }]);
  for (const [a, b] of [[60, 100], [200, 201], [only.length - 160, only.length - 150]]) {          /* damage inside the packed XML */
    const bad = only.slice(); for (let i = a; i < b; i++) bad[i] ^= 0x55;
    await code(mesh.load(bad, { name: 'a.3mf' }), 'broken', (d) => d.detail === 'inflate' || d.detail === 'checksum');
  }
  const stored = zip([{ name: '3D/3dmodel.model', data: xmlModel('millimeter', xmlObject(1, CUBE), '<item objectid="1"/>'), store: true }]); stored[stored.length - 300] ^= 1;
  await code(mesh.load(stored, { name: 'a.3mf' }), 'broken', (d) => d.detail === 'checksum');
  await code(mesh.load(zip([{ name: '3D/3dmodel.model', data: xmlModel('millimeter', xmlObject(1, CUBE), '<item objectid="1"/>'), flags: 1 }]), {}), 'broken', (d) => d.detail === 'encrypted');
  await code(mesh.load(zip([{ name: '3D/3dmodel.model', data: 'x', method: 12 }]), {}), 'broken', (d) => d.detail === 'method');
  const loop = xmlModel('millimeter', '<object id="1"><components><component objectid="1"/></components></object>' + xmlObject(2, CUBE), '<item objectid="1"/>');
  await code(mesh.load(zip([{ name: '3D/3dmodel.model', data: loop }]), {}), 'broken', (d) => d.detail === 'recursion');
});
await test('no input ends in anything but a result or a coded error', async () => {
  const r = rnd(7), seeds = [stlBinary(CUBE), stlAscii(CUBE), obj(CUBE, { joined: true }), threeMf(CUBE), threeMf(CUBE, { store: true }), stlBinary(SHAPES.bracket())];
  let ok = 0, coded = 0;
  const tryOne = async (b, name) => { try { const M = await mesh.load(b, { name, limits: { triangles: 20000 } }); const P = mesh.place(M, {}); mesh.points(M, P, mesh.working(M, P), { count: 300 }); mesh.display(M, P); ok++; } catch (e) { assert.ok(e instanceof mesh.MeshError, `${name}: ${(e && e.stack) || e}`); coded++; } };
  for (let i = 0; i < 260; i++) {
    const src = seeds[i % seeds.length], name = ['a.stl', 'a.stl', 'a.obj', 'a.3mf', 'a.3mf', ''][i % 6], kind = i % 4;
    let b;
    if (kind === 0) b = src.slice(0, Math.floor(r() * src.length));                       /* cut short */
    else if (kind === 1) { b = src.slice(); for (let k = 0; k < 1 + r() * 12; k++) b[Math.floor(r() * b.length)] = Math.floor(r() * 256); }          /* bytes changed */
    else if (kind === 2) { b = new Uint8Array(Math.floor(r() * 3000)); for (let k = 0; k < b.length; k++) b[k] = Math.floor(r() * 256); }           /* noise */
    else { b = src.slice(); const a = Math.floor(r() * b.length), n = Math.floor(r() * 200); b.fill(r() < 0.5 ? 0 : 0xff, a, a + n); }
    await tryOne(b, name);
  }
  for (const b of [new Uint8Array(0), new Uint8Array(1), new Uint8Array(83), new Uint8Array(85), new TextEncoder().encode('solid'), new TextEncoder().encode('f 1 2 3\n'), new TextEncoder().encode('PK\x03\x04')]) await tryOne(b, 'x');
  await new Promise((res) => setTimeout(res, 20));
  assert.equal(stray, 0, 'unhandled rejections');
  assert.ok(ok > 10 && coded > 100, `read ${ok}, refused ${coded}`);
});

/* ---------- files as makers have them, each kind once read wrongly ---------- */
/* a solid with this outline from z = 0 to z = h, its faces with as many corners as they need. cut: edges of the outline that have no wall */
const prism = (ring, h, cut = []) => {
  const low = ring.map((p) => [...p, 0]), top = ring.map((p) => [...p, h]), n = ring.length;
  return [low.slice().reverse(), top, ...ring.map((p, i) => [low[i], low[(i + 1) % n], top[(i + 1) % n], top[i]]).filter((f, i) => !cut.includes(i))];
};
const objOf = (faces, frame = IDENT) => { let k = 0; return text(faces.map((f) => f.map((p) => `v ${into(frame, p).join(' ')}\n`).join('') + `f ${f.map(() => ++k).join(' ')}\n`).join('')); };
const loopsOf = (faces) => text(`solid a\n${faces.map((f) => `facet normal 0 0 0\nouter loop\n${f.map((p) => `vertex ${p.join(' ')}\n`).join('')}endloop\nendfacet\n`).join('')}endsolid a\n`);
const measure = (ring, cut = []) => { let area = 0, rim = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; area += (p[0] * q[1] - p[1] * q[0]) / 2; if (!cut.includes(i)) rim += Math.hypot(q[0] - p[0], q[1] - p[1]); }); return { area, rim }; };
const polar = (a, d) => [d * Math.cos(a), d * Math.sin(a)];
await test('a face with many corners that is not convex is cut along its outline, in OBJ and in ASCII STL', async () => {
  const r = rnd(23), spiral = [], comb = [[0, 0], [80, 0]], h = 12;
  for (let i = 0; i <= 90; i++) spiral.push(polar(i / 5, 7 + i / 3));
  for (let i = 90; i >= 0; i--) spiral.push(polar(i / 5, 5 + i / 3));
  for (let i = 40; i > 0; i--) comb.push([2 * i, 20], [2 * i - 1, 4]);
  comb.push([0, 20]);
  const hole = [[0, 0], [40, 0], [40, 40], [0, 40], [0, 0], [10, 10], [10, 30], [30, 30], [30, 10], [10, 10]];          /* joined to the outside by a cut that runs there and back */
  const rings = [[[[0, 0], [60, 0], [60, 20], [20, 20], [20, 50], [0, 50]]], [[[0, 0], [60, 0], [60, 40], [45, 40], [45, 10], [15, 10], [15, 40], [0, 40]]], [spiral], [comb],
    [[[10, 0], [20, 0], [60, 0], [60, 20], [60, 40], [30, 40], [0, 40], [0, 20], [0, 0]]], [hole, [4, 9]]];
  for (let k = 0; k < 24; k++) { const n = 5 + Math.floor(r() * 60); rings.push([Array.from({ length: n }, (_, i) => polar((i + r() * 0.8) / n * 2 * Math.PI, 8 + r() * 40))]); }
  for (const [ring, cut] of rings) for (const [name, b] of [['a.obj', objOf(prism(ring, h, cut), FRAME)], ['a.stl', loopsOf(prism(ring, h, cut))]]) {
    const { area, rim } = measure(ring, cut), M = await mesh.load(b, { name });
    assert.equal(M.closed, true, name); near(M.volume, area * h, 1e-4 * area * h, 'volume'); near(M.total, 2 * area + rim * h, 1e-4 * M.total, 'area');
  }
  const gear = Array.from({ length: 12000 }, (_, i) => polar(i / 12000 * 2 * Math.PI, i % 2 ? 40 : 40.5)), t0 = performance.now(), G = await mesh.load(objOf(prism(gear, 10)), { name: 'gear.obj' });
  assert.equal(G.closed, true); near(G.volume, measure(gear).area * 10, 2); assert.ok(performance.now() - t0 < 6000, 'twelve thousand corners in one face take no time to speak of');
});
await test('OBJ faces with a comment on their line count, and supports in a 3MF are not the tool', async () => {
  sameCube(await mesh.load(text(said(obj(CUBE)).replace(/^(f .*)$/gm, '$1 # a side')), { name: 'a.obj' }));
  for (const type of ['support', 'solidsupport', 'other']) {
    const both = xmlObject(1, CUBE) + xmlObject(2, box(50, 0, 0, 150, 60, 60)).replace('type="model"', `type="${type}"`);
    sameCube(await mesh.load(zip([{ name: '3D/3dmodel.model', data: xmlModel('millimeter', both, '<item objectid="1"/><item objectid="2"/>') }]), { name: 'a.3mf' }));
  }
});
await test('text files with a byte order mark, in UTF-16, with a return alone at the line ends, with comments first', async () => {
  const wide = (s, big) => { const b = Buffer.from('\ufeff' + s, 'utf16le'); return new Uint8Array(big ? b.swap16() : b); };
  for (const [name, b] of [['a.obj', obj(CUBE)], ['a.stl', stlAscii(CUBE)]]) {
    const s = said(b).replace(/^#.*\nmtllib.*\no first\n/, '');          /* the OBJ starts with a corner */
    for (const v of [text('\ufeff' + s), wide(s), wide(s, true), text(s.replace(/\n/g, '\r')), text('# made by hand\n\n' + s)]) sameCube(await mesh.load(v, { name }));
  }
});
await test('decimal commas are decimals, and a file that mixes commas and points is refused', async () => {
  const half = box(0.5, 0, 0, 20.75, 30.5, 40.25), comma = (s) => s.replace(/(\d)\.(\d)/g, '$1,$2'), same = (M) => { assert.equal(M.T, 12); near(M.volume, 20.25 * 30.5 * 40.25, 0.01, 'volume'); };
  for (const [name, b] of [['a.stl', stlAscii(half)], ['a.obj', obj(half)]]) {
    same(await mesh.load(text(comma(said(b))), { name }));
    await code(mesh.load(text(comma(said(b)).replace('40,25', '40.25')), { name }), 'numbers', (d) => d.detail === 'comma' && d.format === name.slice(2));
  }
  same(await mesh.load(zip([{ name: '3D/3dmodel.model', data: xmlModel('millimeter', comma(xmlObject(1, half)), '<item objectid="1" transform="1 0 0 0 1 0 0 0 1 0,5 0 0"/>') }]), { name: 'a.3mf' }));
});
await test('a text file that was cut short is refused, and one that only lacks its last line is not', async () => {
  const cut = (b, n) => b.subarray(0, n), whole = stlAscii(CUBE), s = said(whole), two = stlAscii(CUBE, { solids: 2 });
  for (let n = s.indexOf('vertex'); n < s.lastIndexOf('endsolid'); n += 13) await code(mesh.load(cut(whole, n), { name: 'a.stl' }), 'truncated', (d) => d.format === 'stl' && d.triangles === null);
  await code(mesh.load(cut(two, said(two).indexOf('solid part1') + 12), { name: 'a.stl' }), 'truncated', (d) => d.read === 6);
  sameCube(await mesh.load(text(s.replace(/endsolid.*\n/, '')), { name: 'a.stl' }));
  const o = obj(SHAPES.bracket()), t = said(o), first = t.indexOf('\nf ') + 3, step = Math.floor((o.length - first) / 40);
  for (let n = first; n < o.length - 1; n += step) if (t[n - 1] !== '\n') await code(mesh.load(cut(o, n), { name: 'a.obj' }), 'truncated', (d) => d.format === 'obj');
  await code(mesh.load(cut(o, t.indexOf('\nvt') - 1), { name: 'a.obj' }), 'truncated', (d) => d.read === 0);
  sameCube(await mesh.load(text(said(obj(CUBE)).trim()), { name: 'a.obj' }));
  sameCube(await mesh.load(text(said(obj(CUBE)).trim().replace('\nvt', '\nv 5 5 5\nvt')), { name: 'a.obj' }));          /* a corner that no face uses is no sign when the surface is closed */
});
await test('coordinates that are no places are refused, and so are pictures and noise named .stl', async () => {
  for (const x of [NaN, Infinity, 1e30, -3e38]) await code(mesh.load(stlBinary(CUBE.map((c, i) => (i % 3 ? c : x))), { name: 'a.stl' }), 'numbers', (d) => d.detail === 'range' && d.format === 'stl');
  for (const x of ['nan', '-inf', '1e999']) await code(mesh.load(text(said(stlAscii(CUBE)).replace(/vertex \S+/g, 'vertex ' + x)), { name: 'a.stl' }), 'numbers', (d) => d.detail === 'range');
  const M = await mesh.load(stlBinary([...CUBE, 1e30, 0, 0, 1e30, 9, 0, 1e30, 0, 9]), {}); sameCube(M); assert.equal(M.skipped, 1, 'one stray triangle is only left out');
  const r = rnd(3), noise = new Uint8Array(4000).map(() => r() * 256), first = { jpg: [0xff, 0xd8, 0xff, 0xe0], png: [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], gif: Buffer.from('GIF89a'), webp: Buffer.from('RIFF\x10\x20\x01\x01WEBP'), tif: [0x49, 0x49, 42, 0], heic: Buffer.from('\x01\x01\x01\x18ftypheic'), gz: [0x1f, 0x8b, 8], '7z': [0x37, 0x7a, 0xbc, 0xaf], rar: Buffer.from('Rar!') };
  noise[0] = 7; noise.set([1, 2, 3, 200], 80);          /* 200: as a count of triangles, more than three thousand million */
  for (const key of Object.keys(first)) { const b = noise.slice(); b.set(first[key]); await code(mesh.load(b, { name: 'part.stl' }), 'unsupported', (d) => d.format === key); }
  await code(mesh.load(noise, { name: 'part.stl' }), 'unsupported', (d) => d.format === 'unknown');
});
await test('a 3MF made to fill the memory or never to end is refused at once', async () => {
  const model = (inner, build = '<item objectid="1"/>') => zip([{ name: '3D/3dmodel.model', data: xmlModel('millimeter', inner, build) }]), t0 = performance.now(), is = (d) => (e) => e.detail === d;
  const layer = (i, n) => `<object id="${i}"><components>${`<component objectid="${i + 1}"/>`.repeat(n)}</components></object>`, layers = (n, m) => Array.from({ length: m - 1 }, (_, i) => layer(i + 1, n)).join('');
  await code(mesh.load(model(`<object id="1" name="${'a'.repeat(3e6)}"/>`), {}), 'broken', is('xml'));          /* one tag of three million letters */
  await code(mesh.load(model('<object id="1"/>'.repeat(200001)), {}), 'broken', is('xml'));
  await code(mesh.load(model(layers(10, 30) + xmlObject(30, CUBE)), {}), 'too-many-triangles');          /* ten of the next, thirty times over */
  await code(mesh.load(model(layers(10, 30) + '<object id="30"/>'), {}), 'empty');
  await code(mesh.load(model(layers(1, 100) + xmlObject(100, CUBE)), {}), 'broken', is('recursion'));
  await code(mesh.load(model(xmlObject(1, CUBE) + ' '.repeat(3e7)), {}), 'too-large', (d) => d.unpacked === true && d.bytes > 16e6);
  await code(mesh.load(model(xmlObject(1, CUBE), '<item objectid="1" transform="1 0 0 0 1 0 0 0 1 left 0 0"/>'), {}), 'broken', is('transform'));
  assert.ok(performance.now() - t0 < 8000, 'and none of them takes long');
});
await test('limits, counts, units and names that make no sense do no harm', async () => {
  const b = stlBinary(CUBE), M = await mesh.load(b, {}), P = mesh.place(M, {}), wrong = (e) => e.code === 'bad-request';
  for (const limits of [null, 5, { bytes: -1 }, { bytes: 0, triangles: NaN }, { triangles: -5 }, { triangles: 'many' }, { bytes: Infinity }]) sameCube(await mesh.load(b, { limits }));
  for (const count of [-5, 0, NaN, 'many', null]) assert.ok(Math.abs(mesh.points(M, P, null, { count }).n - 5000) <= 75, `${count} points`);
  for (const unit of ['constructor', '__proto__', 'inch', -1, Infinity]) assert.throws(() => mesh.place(M, { unit }), wrong, String(unit));
  for (const mount of [{ axis: 'constructor' }, { face: -1 }, { triangle: 12 }, {}]) assert.throws(() => mesh.place(M, { mount }), wrong, JSON.stringify(mount));
  for (const pick of [{ face: 0.5 }, { triangle: 99 }, { kind: 'point' }, { kind: 'point', at: [0, NaN, 0] }, { kind: 'edge', from: [0, 0, 0] }, 7]) assert.throws(() => mesh.working(M, P, pick), wrong, JSON.stringify(pick));
  assert.equal(mesh.sniff(text('x'), 'part.constructor').format, 'constructor');
});

/* ---------- units ---------- */
await test('unit: never wrong and sure for a tool of 30 to 600 mm', () => {
  for (const long of [30, 48, 63, 100, 235, 440, 600]) for (const [unit, s] of [['mm', 1], ['cm', 10], ['in', 25.4], ['m', 1000]]) {
    const u = mesh.proposeUnit({ min: [0, 0, 0], max: [0, 0, long / s], unit: null, format: 'stl' });
    assert.ok(!u.sure || u.unit === unit, `${long} mm saved in ${unit} is taken for ${u.unit}`);
    if (long >= 63 && (unit === 'mm' || unit === 'm')) assert.deepEqual([u.unit, u.sure], [unit, true], `${long} mm saved in ${unit}`);
  }
});
await test('unit: proposed from the size, with how sure it is', async () => {
  const grip = SHAPES.gripper(), unit = async (s) => mesh.proposeUnit(await loaded(grip, { r: FRAME.r, t: [0, 0, 0], s }));
  let u = await unit(1); assert.equal(u.unit, 'mm'); assert.equal(u.sure, true); assert.equal(u.from, 'size');
  u = await unit(0.001); assert.equal(u.unit, 'm'); assert.equal(u.sure, true);
  u = await unit(1 / 25.4); assert.equal(u.unit, 'in'); assert.equal(u.sure, false); near(u.longest.in, u.longest.mm * 25.4, 1e-9);
  u = await unit(0.1); assert.equal(u.unit, 'in'); assert.equal(u.sure, false, 'centimetres cannot be told from inches');
  u = await unit(20); assert.equal(u.unit, 'mm'); assert.equal(u.sure, false, 'a part 2.6 m long');
  u = await unit(0.0001); assert.equal(u.unit, 'm'); assert.equal(u.sure, false, 'a part 13 mm long');
  /* the same part in inches and in metres lands on the same numbers */
  const a = await loaded(grip, FRAME), b = await loaded(grip, { r: FRAME.r, t: [1, 2, 3], s: 1 / 25.4 }), c = await loaded(grip, { r: FRAME.r, t: [0, 0, 0], s: 0.001 });
  const Pa = mesh.place(a, {}), Pb = mesh.place(b, {}), Pc = mesh.place(c, {});
  assert.equal(Pb.unit, 'in'); assert.equal(Pc.unit, 'm');
  for (let k = 0; k < 3; k++) { near(Pb.size[k], Pa.size[k], 2e-6, 'size in inches'); near(Pc.size[k], Pa.size[k], 2e-6, 'size in metres'); }
  near(mesh.numbers(b, Pb).area, mesh.numbers(a, Pa).area, 1e-7); near(mesh.place(a, { unit: 'cm' }).size[2], Pa.size[2] * 10, 1e-6);
  assert.throws(() => mesh.place(a, { unit: 'furlong' }), (e) => e.code === 'bad-request');
});

/* ---------- flat faces and the mount ---------- */
const READ = {};
for (const key of Object.keys(SHAPES)) READ[key] = await loaded(SHAPES[key]());
await test('the test shapes are sound: closed, wound outward, nothing skipped', () => {
  for (const key of ['gripper', 'spatula', 'suction', 'bracket', 'larm', 'assembly', 'plate', 'sphere', 'spigot']) {
    const M = READ[key];
    assert.equal(M.closed, true, key); assert.equal(M.winding.changed, 0, key); assert.equal(M.winding.mixed, false, key); assert.equal(M.skipped, 0, key);
  }
});
await test('flat faces: a face with holes or counterbores is one face, with its area, middle, normal and extent', () => {
  const M = READ.bracket, P = mesh.place(M, { mount: { axis: '-z' } }), list = mesh.faces(M, P), hole = Math.PI * 2.75 ** 2, bore = Math.PI * 5 ** 2;

  const under = M.faces.find((F) => Math.abs(outOf(FRAME, F.c)[2]) < 1e-3 && F.long > 60), inner = M.faces.find((F) => Math.abs(outOf(FRAME, F.c)[2] - 8) < 1e-3);
  assert.ok(under && inner, 'both faces of the base are found');
  /* the holes are many-sided, not round: a little less is cut away than the circle formula says */
  near(under.area, 4900 - 4 * hole, 2, 'underside less four holes');
  near(inner.area, 4900 - 4 * bore, 6, 'inside less four counterbores (the wall is a solid of its own, pushed in)');
  near(under.long, 70, 1e-3); near(under.short, 70, 1e-3); assert.equal(under.holes, 4); assert.equal(inner.holes, 4);
  near(under.circle.diameter, 2 * Math.hypot(23, 23), 0.01, 'bolt circle'); near(under.circle.hole, 5.5, 0.05, 'hole'); near(inner.circle.hole, 10, 0.05, 'counterbore');
  const n = outOf({ r: FRAME.r, t: [0, 0, 0], s: 1 }, under.n); near(n[2], -1, 1e-6, 'outward normal of the underside');
  for (const k of [0, 1]) near(outOf(FRAME, under.mid)[k], 0, 1e-3, 'middle');
  /* the floors of the four counterbores lie in one plane and are one face */
  const floor = M.faces.find((F) => Math.abs(outOf(FRAME, F.c)[2] - 3) < 1e-3);
  assert.ok(floor, 'counterbore floors'); near(floor.area, 4 * (bore - hole), 5);
  assert.ok(list.length >= 6 && list.length <= 12); assert.ok(list.every((f, i) => f.index === i && (!i || f.area <= list[i - 1].area)), 'largest first');
  /* every triangle of a face really lies in its plane */
  for (let t = 0; t < M.T; t++) { const f = M.faceOf[t]; if (f < 0) continue; const F = M.faces[f]; for (let k = 0; k < 3; k++) { const j = M.idx[t * 3 + k] * 3; assert.ok(Math.abs(F.n[0] * (M.v[j] - F.c[0]) + F.n[1] * (M.v[j + 1] - F.c[1]) + F.n[2] * (M.v[j + 2] - F.c[2])) < 0.02); } }
  assert.equal(READ.sphere.faces.length, 0, 'a sphere has no flat face');
  const g = READ.gripper.faces.filter((F) => Math.abs(outOf(FRAME, F.c)[2] - 130) < 1e-3);
  assert.equal(g.length, 1, 'the two finger tips are one face'); near(g[0].area, 2 * 12 * 30, 1e-3); near(g[0].long, 48, 1e-3);
});
await test('mount face: the one a person would bolt to the module, on eleven shapes', async () => {
  const best = (key) => { const M = READ[key]; return [M, mesh.place(M, {}), mesh.proposeMount(M, 'mm')]; };
  let [M, P, list] = best('gripper');
  mountIs(M, P, FRAME); assert.ok(M.faces[P.face].circle && M.faces[P.face].circle.holes === 4, 'the flange with its bolt circle'); near(P.behind, 0, 1e-9);
  assert.ok(list[0].score > 1.3 * list[1].score, 'a clear first choice');
  [M, P] = best('spatula'); mountIs(M, P, FRAME); near(mm(P.size[2]), 225, 0.01); near(mm(P.size[0]), 70, 0.01, 'x along the blade');
  [M, P] = best('suction'); mountIs(M, P, FRAME); near(mm(P.size[2]), 40, 0.01);
  [M, P] = best('bracket'); mountIs(M, P, FRAME); near(mm(P.size[2]), 67, 0.01);
  [M, P] = best('larm'); mountIs(M, P, FRAME); near(mm(P.size[2]), 140, 0.01); near(mm(P.size[0]), 181.5, 0.05, 'x along the arm');
  [M, P] = best('assembly'); mountIs(M, P, FRAME); near(mm(P.size[2]), 100, 0.05);
  [M, P] = best('spigot'); mountIs(M, P, FRAME, [0, 0, 0], 0.2); near(mm(P.bounds[0][2]), -3, 0.01, 'the spigot stands 3 mm behind the face'); assert.ok(P.behind > 0.01 && P.behind < 0.1);
  /* a box 60 x 60 x 100: one of its two square ends */
  [M, P] = best('hollow'); near(mm(P.size[2]), 100, 0.01); near(mm(P.size[0]), 60, 0.01);
  /* a plate: one of its two large faces */
  [M, P] = best('plate'); near(mm(P.size[2]), 5, 0.01); near(mm(P.size[0]), 100, 0.01); near(mm(P.size[1]), 60, 0.01);
  /* exported lying on its side, as for printing, in inches, as OBJ: the same flange */
  const side = { r: rotation(0, 1, 0, 90), t: [3, 0, 1.5], s: 1 / 25.4 }, L = await mesh.load(obj(moved(SHAPES.gripper(), side)), { name: 'gripper.obj' });
  P = mesh.place(L, {}); assert.equal(P.unit, 'in'); mountIs(L, P, side); near(mm(P.size[2]), 130, 0.01);
  /* drawn with the mount at the file's origin: the same answer, with more margin */
  const O = await loaded(SHAPES.gripper(), IDENT); mountIs(O, mesh.place(O, {}), IDENT);
  assert.ok(mesh.proposeMount(O, 'mm')[0].score > mesh.proposeMount(READ.gripper, 'mm')[0].score);
  /* a sphere has no face to bolt on: an end of the file's box is proposed */
  [M, P, list] = best('sphere'); assert.ok(list[0].mount.axis, 'an axis'); assert.equal(P.face, -1); near(mm(P.size[2]), 80, 0.2);
});
await test('mount frame: right-handed, metres, x along the longer side, quarter turns, every way of choosing', () => {
  const M = READ.gripper, P = mesh.place(M, {}), m = P.matrix;
  const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
  near(det, 1e-9, 1e-12, 'a rotation times 0.001'); assert.ok(P.size[0] >= P.size[1]); near(P.bounds[0][2], 0, 1e-6);
  near(mm(P.size[0]), 80, 0.01); near(mm(P.size[1]), 80, 0.01); near(mm(P.size[2]), 130, 0.01);
  const c = compare(P, FRAME); assert.ok(Math.abs(Math.abs(c.x[0]) + Math.abs(c.x[1]) - 1) < 1e-4, 'x lies along an edge of the flange, not across a corner');
  const L = READ.larm, q0 = mesh.place(L, {}), q1 = mesh.place(L, { quarter: 1 }), q2 = mesh.place(L, { quarter: 2 }), q5 = mesh.place(L, { quarter: 5 });
  near(q1.size[0], q0.size[1], 1e-9); near(q1.size[1], q0.size[0], 1e-9); near(q2.bounds[0][0], -q0.bounds[1][0], 1e-9); assert.deepEqual(q5.matrix, q1.matrix);
  for (const P2 of [q0, q1, q2]) mountIs(L, P2, FRAME);
  /* the same face by index, by a clicked triangle, and each end of the file's box */
  const t = M.faceOf.indexOf(P.face), byTri = mesh.place(M, { mount: { triangle: t } }); assert.deepEqual(byTri.matrix, P.matrix);
  const curved = READ.sphere, tc = 100, Pc = mesh.place(curved, { mount: { triangle: tc } }); near(Pc.bounds[0][2], 0, 2e-4, 'a click on a curved place: its tangent plane');
  const A = READ.plate; for (const axis of ['+x', '-x', '+y', '-y', '+z', '-z']) { const Pa = mesh.place(A, { mount: { axis } }); near(Pa.bounds[0][2], 0, 1e-9, axis); assert.ok(Pa.size[0] >= Pa.size[1] - 1e-9); }
  assert.throws(() => mesh.place(M, { mount: { face: 99 } }), (e) => e.code === 'bad-request'); assert.throws(() => mesh.place(M, { mount: { axis: 'up' } }), (e) => e.code === 'bad-request');
  /* how much lies behind a wrong face is reported */
  const wrong = M.faces.findIndex((F) => Math.abs(outOf(FRAME, F.c)[2] - 10) < 1e-3); assert.ok(wrong >= 0, 'the underside of the flange');
  const Pw = mesh.place(M, { mount: { face: wrong } }); assert.ok(Pw.behind > 0.3, `behind ${Pw.behind}`);
});

/* ---------- mounts that were once taken wrongly ---------- */
await test('mount face: a wide plate with suction cups is bolted on by its broad side', async () => {
  for (const [L, W, T, holes] of [[150, 100, 6, true], [200, 150, 8, true], [300, 200, 10, true], [400, 80, 10, true], [150, 100, 6, false], [200, 150, 8, false]]) {
    const at = [-23.7, -11.7, 11.7, 23.7], h = { d: 6.6 }, t = plate([-L / 2, ...at, L / 2], [-W / 2, ...at, W / 2], 0, T, holes ? { '1,1': h, '3,1': h, '1,3': h, '3,3': h } : {});
    for (const x of [-1, 1]) for (const y of [-1, 1]) t.push(...cyl(12, T, T + 30, 32, x * (L / 2 - 14), y * (W / 2 - 14)));
    const M = await loaded(t), P = mesh.place(M, {}); mountIs(M, P, FRAME); near(mm(P.size[0]), L, 0.05, `${L} x ${W}: x along the plate`);
  }
});
await test('mount face: found among all flat faces, not only the largest twelve', async () => {
  const M = await loaded([...cyl(20, 0, 12), ...box(-30, -30, 11, 30, 30, 140), ...box(-28, -28, 139, 28, 28, 260), ...box(-26, -26, 259, 26, 26, 380), ...lathe([[0, 379], [24, 379], [0, 500]])]), P = mesh.place(M, {});
  mountIs(M, P, FRAME); assert.ok(P.face >= 12, `it is number ${P.face} by size`);
});
await test('bolt circle: found beside a locating hole of any size and a second pattern', async () => {
  const xs = [-40, -29, -17, 17, 29, 36, 90], ys = [-40, -29, -17, -3.5, 3.5, 17, 29, 40], h = { d: 5.5 }, four = { '1,1': h, '3,1': h, '1,5': h, '3,5': h };
  const grid = [-60, -51, -39, -29, -17, 17, 29, 39, 51, 90], eight = {}; for (const i of [1, 7]) for (const j of [1, 7]) eight[i + ',' + j] = h; for (const i of [3, 5]) for (const j of [3, 5]) eight[i + ',' + j] = h;
  for (const base of [plate(xs, ys, 0, 10, four), plate(xs, ys, 0, 10, { ...four, '4,3': { d: 6 } }), plate(xs, ys, 0, 10, { ...four, '4,3': h }), plate(grid, grid, 0, 10, eight)]) {
    const M = await loaded([...base, ...box(-15, -12, 9, 15, 12, 90)]), P = mesh.place(M, {}), c = M.faces[P.face].circle;
    assert.ok(c && c.holes >= 4, 'a circle'); near(c.diameter, 2 * Math.hypot(23, 23), 0.05, 'its diameter'); mountIs(M, P, FRAME);          /* the plate is not even: only the circle has its middle at the origin */
  }
});
await test('mount face: the rim that stands round a recess, not the floor of the recess', async () => {
  const M = await loaded(lathe([[0, 2.5], [34, 2.5], [34, 0], [40, 0], [40, 12], [15, 12], [15, 120], [0, 120]], 64)), P = mesh.place(M, {});
  mountIs(M, P, FRAME); near(P.behind, 0, 1e-9, 'nothing stands behind it');
});
await test('mount face: a pad level with it does not move its middle', async () => {
  const M = await loaded([...cyl(30, 0, 10, 64), ...box(20, -8, 9, 96, 8, 22), ...box(84, -6, 0, 96, 6, 10), ...box(-12, -12, 9, 12, 12, 100)]); mountIs(M, mesh.place(M, {}), FRAME);
});
await test('labels: rounded corners are not round and feet are not holes; a file that leans gives a straight x', async () => {
  const rounded = (L, W, R) => [[1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([x, y], k) => Array.from({ length: 9 }, (_, i) => { const p = polar((k - 1 + i / 8) * Math.PI / 2, R); return [x * (L / 2 - R) + p[0], y * (W / 2 - R) + p[1]]; }));
  for (const [L, W, R] of [[90, 64, 4], [180, 80, 5], [70, 70, 8]]) { const M = await mesh.load(objOf(prism(rounded(L, W, R), 10), FRAME), { name: 'a.obj' }), F = M.faces[0]; assert.equal(F.round, false, `${L} x ${W}`); near(F.long, L, 0.01); near(F.short, W, 0.01); }
  assert.equal((await loaded(cyl(31.5, 0, 10, 64))).faces[0].round, true);
  const feet = [cyl(17, 0, 20, 64), box(-60, -60, 19, 60, 60, 30)]; for (const x of [-40, 40]) for (const y of [-40, 40]) feet.push(cyl(14, 0, 20, 64, x, y));
  const M = await loaded(feet.flat()), F = M.faces.find((f) => Math.abs(outOf(FRAME, f.c)[2]) < 1e-3); assert.deepEqual([F.round, F.holes, F.circle], [false, 0, null]);
  const lean = { r: rotation(1, 1, 0.03, 9), t: [5, 6, 7], s: 1 }, L = await loaded(SHAPES.plate(), lean), P = mesh.place(L, { mount: { face: 0 } }); near(Math.abs(compare(P, lean).x[0]), 1, 1e-6, 'x along the plate');
});

/* ---------- winding, shells, volume ---------- */
await test('winding: inverted and mixed files come out with outward normals and the right volume', async () => {
  const grip = SHAPES.gripper(), ref = READ.gripper, inv = await loaded(reversed(grip));
  assert.equal(inv.winding.inverted, true); assert.equal(inv.winding.changed, inv.T); assert.equal(inv.closed, true); near(inv.volume, ref.volume, 1e-3);
  const r = rnd(11), mix = grip.slice();
  for (let i = 0; i < mix.length; i += 9) if (r() < 0.4) for (let k = 0; k < 3; k++) { const s = mix[i + 3 + k]; mix[i + 3 + k] = mix[i + 6 + k]; mix[i + 6 + k] = s; }
  const M = await loaded(mix); assert.equal(M.winding.mixed, true); assert.equal(M.closed, true); near(M.volume, ref.volume, 1e-3);
  assert.deepEqual(M.nrm, ref.nrm, 'the same normals as the sound file');
  /* every normal of a convex solid looks away from its middle */
  const B = await loaded(reversed(box(-10, -20, -30, 10, 20, 30)), FRAME), c = into(FRAME, [0, 0, 0]);
  for (let t = 0; t < B.T; t++) { const j = B.idx[t * 3] * 3; assert.ok(B.nrm[t * 3] * (B.v[j] - c[0]) + B.nrm[t * 3 + 1] * (B.v[j + 1] - c[1]) + B.nrm[t * 3 + 2] * (B.v[j + 2] - c[2]) > 0); }
});
await test('a mirrored part keeps its hollow, and a bowl of one skin faces outward', async () => {
  const hollow = [...CUBE, ...reversed(box(5, 5, 5, 15, 25, 35))], mirrored = await mesh.load(stlBinary(hollow.map((x, i) => (i % 3 ? x : -x))), {});
  near(mirrored.volume, 18000, 0.01, 'as STL, where the whole file is inside out'); assert.equal(mirrored.winding.inverted, true);
  const M = await mesh.load(zip([{ name: '3D/3dmodel.model', data: xmlModel('millimeter', xmlObject(1, hollow), '<item objectid="1" transform="-1 0 0 0 1 0 0 0 1 0 0 0"/>') }]), { name: 'a.3mf' }); near(M.volume, 18000, 0.01, 'as 3MF');
  const bowl = lathe(Array.from({ length: 21 }, (_, i) => [i ? 40 * Math.sin(i / 20 * Math.PI / 2) : 0, 40 * Math.cos(i / 20 * Math.PI / 2)])), c = into(FRAME, [0, 0, 0]);
  for (const t of [bowl, reversed(bowl)]) { const B = await loaded(t); for (let i = 0; i < B.T; i++) { const j = B.idx[i * 3] * 3; assert.ok([0, 1, 2].reduce((s, k) => s + B.nrm[i * 3 + k] * (B.v[j + k] - c[k]), 0) > 0); } }
});
await test('bodies that touch stay whole, each with its volume', async () => {
  const cubes = []; for (let k = 0; k < 8; k++) { const [x, y, z] = [k & 1, k >> 1 & 1, k >> 2].map((c) => c * 20); cubes.push(...box(x, y, z, x + 20, y + 20, z + 20)); }          /* they share faces, edges and one corner */
  const post = [...plate([-30, -10, 10, 30], [-30, -10, 10, 30], 0, 10, {}, 1), ...box(-10, -10, 10, 10, 10, 60)];
  for (const [t, bodies, all] of [[cubes, 8, 64000], [post, 2, 56000]]) { const M = await loaded(t); assert.deepEqual([M.shells, M.openEdges, M.closed, M.overlap, M.winding.changed], [bodies, 0, true, false, 0]); near(M.volume, all, 0.01, 'volume'); }
});
await test('triangles that are in the file twice count once', async () => {
  for (const [t, skipped] of [[[...CUBE, ...CUBE], 12], [[...CUBE, ...CUBE, ...CUBE], 24], [[...CUBE, ...CUBE.slice(0, 9)], 1], [[...CUBE, ...reversed(CUBE)], 12]]) { const M = await mesh.load(stlBinary(t), {}); sameCube(M); assert.equal(M.skipped, skipped); assert.equal(M.overlap, false); }
  const cup = SHAPES.suction(), one = await loaded(cup), M = await loaded([...cup, ...cup]); assert.equal(M.T, one.T); assert.equal(M.closed, true); near(M.volume, one.volume, 1e-3);
});
await test('sound files are closed: corners a rounding apart, triangles without height, tiny triangles at a tip', async () => {
  const r = rnd(5), cup = SHAPES.suction(), M = await mesh.load(stlBinary(cup.map((x) => x + (r() - 0.5) * 3e-4)), {}); assert.equal(M.closed, true); assert.equal(M.shells, 1); near(M.volume, volume(cup), 1, 'shaken in the fourth decimal');
  /* both ends have a corner in the middle of an edge and the wall has none there: a triangle of three corners in a row closes the gap */
  const end = (z) => [[[0, 0, z], [10, 0, z], [0, 30, z]], [[10, 0, z], [20, 30, z], [0, 30, z]], [[10, 0, z], [20, 0, z], [20, 30, z]]], walls = prism([[0, 0], [20, 0], [20, 30], [0, 30]], 40).slice(2);
  const F = await mesh.load(objOf([...end(0).map((f) => f.reverse()), ...end(40), ...walls, [[0, 0, 0], [10, 0, 0], [20, 0, 0]], [[0, 0, 40], [20, 0, 40], [10, 0, 40]]], FRAME), { name: 'a.obj' });
  assert.deepEqual([F.closed, F.openEdges, F.skipped], [true, 0, 0]); near(F.volume, 24000, 0.01);
  const ball = sphere(1, 0, 0, 299, 128), body = cyl(31.5, 0, 290, 96), B = await loaded([...body, ...ball]); assert.deepEqual([B.closed, B.shells], [true, 2]); near(B.volume, volume(body) + volume(ball), 1);
});
await test('fifty hollows are all taken off, and thirty thousand loose triangles are read in time', async () => {
  const block = box(0, 0, 0, 100, 100, 40), r = rnd(9), loose = [], t0 = performance.now(); for (let k = 0; k < 50; k++) { const x = k % 5 * 20, y = Math.floor(k / 5) % 5 * 20, z = Math.floor(k / 25) * 20; block.push(...reversed(box(x + 4, y + 4, z + 4, x + 16, y + 16, z + 16))); }
  const M = await loaded(block); assert.equal(M.shells, 51); assert.equal(M.overlap, false); near(M.volume, 400000 - 50 * 1728, 0.1);
  for (let k = 0; k < 30000; k++) { const a = r() * 2 * Math.PI, z = 2 * r() - 1, q = Math.sqrt(1 - z * z), p = [40 * q * Math.cos(a), 40 * q * Math.sin(a), 40 * z]; loose.push(...p, p[0] + r(), p[1] + r(), p[2], p[0], p[1] + r(), p[2] + r()); }
  const L = await loaded(loose), P = mesh.place(L, {}); assert.equal(L.T, 30000); assert.ok(L.shells > 29000); mesh.points(L, P, mesh.working(L, P)); assert.ok(performance.now() - t0 < 6000, 'under 6 s even here');
});
await test('numbers: size, area, shells, open edges, volume and its centre', async () => {
  let M = READ.plate, N = mesh.numbers(M, mesh.place(M, { mount: { axis: '-z' } }));
  assert.equal(N.triangles, 12); assert.equal(N.closed, true); assert.equal(N.openEdges, 0); assert.equal(N.overlap, false);
  near(N.volume, 100 * 60 * 5e-9, 1e-10); near(N.area, 2 * (6000 + 500 + 300) * 1e-6, 1e-9);
  /* several shells that do not touch */
  M = await loaded([...box(0, 0, 0, 10, 10, 10), ...box(20, 0, 0, 40, 10, 10), ...sphere(5, 60, 5, 5, 24)]);
  assert.equal(M.shells, 3); assert.equal(M.closed, true); assert.equal(M.overlap, false); near(M.volume, 1000 + 2000 + volume(sphere(5, 0, 0, 0, 24)), 1e-2);
  /* a cavity is taken off, a rib inside the cavity is added, and the centre moves with them */
  M = READ.hollow; N = mesh.numbers(M, mesh.place(M, {}));
  assert.equal(M.shells, 3); assert.equal(M.closed, true); assert.equal(M.overlap, false);
  near(N.volume * 1e9, 360000 - 52 * 52 * 92 + 2 * 52 * 92, 0.5, 'volume in mm3'); near(mm(N.centre[2]), 50, 0.01); near(Math.hypot(N.centre[0], N.centre[1]), 0, 1e-5);
  M = await loaded([...box(-30, -30, 0, 30, 30, 100), ...reversed(box(-26, -26, 4, 26, 26, 40))]); near(M.volume, 360000 - 52 * 52 * 36, 0.5);
  near(outOf(FRAME, M.centre)[2], (360000 * 50 - 52 * 52 * 36 * 22) / (360000 - 52 * 52 * 36), 0.01, 'centre of volume moves away from the cavity');
  /* solids that run into each other: said so */
  assert.equal(READ.assembly.overlap, true); assert.equal(READ.gripper.overlap, true); assert.equal(READ.gripper.volume, null, 'the sum over all bodies would count the shared places twice');
  for (const t of [[...box(0, 0, 0, 100, 100, 100), ...box(60, 60, 60, 160, 160, 160)], [...box(-30, -30, 0, 30, 30, 10), ...cyl(5, 5, 60)]]) { M = await loaded(t); assert.deepEqual([M.closed, M.overlap, M.volume, M.centre], [true, true, null, null]); }
  /* a part with one face missing */
  M = await loaded(box(0, 0, 0, 40, 40, 40).slice(0, 90)); N = mesh.numbers(M, mesh.place(M, {}));
  assert.equal(N.closed, false); assert.equal(N.openEdges, 4); assert.equal(N.volume, null); assert.equal(N.centre, null); near(N.area, 5 * 1600e-6, 1e-9);
  /* a pinhole is not the same as an open part, but it is counted */
  M = await loaded(SHAPES.bracket().slice(9)); assert.equal(M.openEdges, 3); assert.equal(M.volume, null);
  /* two cubes that share one edge are still closed */
  M = await loaded([...box(0, 0, 0, 10, 10, 10), ...box(10, 10, 0, 20, 20, 10)]); assert.equal(M.closed, true); near(M.volume, 2000, 1e-3);
});

/* ---------- points ---------- */
const spread = (p) => {          /* for each point, the distance to its nearest neighbour on the same side */
  const n = p.n, d = new Float64Array(n).fill(Infinity), P = p.positions, N = p.normals;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const dz = P[j * 3 + 2] - P[i * 3 + 2]; if (dz > d[i] && dz > 0.02) break;          /* sorted along z */
    if (N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2] <= -0.2) continue;
    const l = Math.hypot(P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], dz); if (l < d[i]) d[i] = l; if (l < d[j]) d[j] = l;
  }
  return d;
};
await test('points: about 5,000, evenly spaced, outward normals, the same for the same file', async () => {
  for (const key of ['gripper', 'bracket', 'suction', 'larm', 'sphere']) {
    const M = READ[key], P = mesh.place(M, {}), p = mesh.points(M, P, mesh.working(M, P), { count: 5000 });
    assert.ok(Math.abs(p.n - 5000) <= 75, `${key}: ${p.n} points`);
    assert.ok(p.positions.length === p.n * 3 && p.normals.length === p.n * 3 && p.flags.length === p.n);
    const d = spread(p), sorted = Array.from(d).sort((a, b) => a - b);
    assert.ok(sorted[0] >= p.spacing * 0.999, `${key}: no two points closer than the spacing`);
    assert.ok(sorted[Math.floor(p.n * 0.99)] <= p.spacing * 1.9, `${key}: no bare patches (99% within ${(sorted[Math.floor(p.n * 0.99)] / p.spacing).toFixed(2)} spacings)`);
    for (let i = 0; i < p.n; i++) { near(Math.hypot(p.normals[i * 3], p.normals[i * 3 + 1], p.normals[i * 3 + 2]), 1, 1e-4); if (i) assert.ok(p.positions[i * 3 + 2] >= p.positions[i * 3 - 1], 'from the mount outward'); }
  }
  const a = await loaded(SHAPES.bracket()), b = await loaded(SHAPES.bracket()), Pa = mesh.place(a, {}), Pb = mesh.place(b, {});
  const pa = mesh.points(a, Pa, mesh.working(a, Pa)), pb = mesh.points(b, Pb, mesh.working(b, Pb));
  assert.deepEqual(pa.positions, pb.positions); assert.deepEqual(pa.flags, pb.flags); assert.deepEqual(mesh.ply(pa), mesh.ply(pb));
  /* normals on a sphere look away from its middle; other counts work too */
  const S = READ.sphere, Ps = mesh.place(S, { mount: { axis: '-z' } }), ps = mesh.points(S, Ps, null, { count: 1200 });
  assert.ok(Math.abs(ps.n - 1200) <= 24);
  for (let i = 0; i < ps.n; i++) { const x = ps.positions[i * 3], y = ps.positions[i * 3 + 1], z = ps.positions[i * 3 + 2] - 0.04; assert.ok((x * ps.normals[i * 3] + y * ps.normals[i * 3 + 1] + z * ps.normals[i * 3 + 2]) / Math.hypot(x, y, z) > 0.98); }
});
await test('points: only on the outside. Cavities, ribs and the insides of an assembly give none, the mount face does', async () => {
  let M = READ.hollow, P = mesh.place(M, {}), p = mesh.points(M, P, null);
  assert.ok(Math.abs(p.n - 5000) <= 75);
  /* a point as it was drawn: back through the engine's frame to the file, then out of the file's frame */
  const back = (i) => { const m = P.matrix, s2 = 1 / (P.metres * P.metres), a = p.positions[i * 3] - m[12], b = p.positions[i * 3 + 1] - m[13], c = p.positions[i * 3 + 2] - m[14]; return outOf(FRAME, [(m[0] * a + m[1] * b + m[2] * c) * s2, (m[4] * a + m[5] * b + m[6] * c) * s2, (m[8] * a + m[9] * b + m[10] * c) * s2]); };
  for (let i = 0; i < p.n; i++) { const [x, y, z] = back(i); assert.ok(Math.max(Math.abs(x), Math.abs(y)) > 29.99 || z < 0.01 || z > 99.99, `a point inside the box at ${x}, ${y}, ${z}`); }
  /* the assembly: no point lies inside another solid */
  M = READ.assembly; P = mesh.place(M, {}); p = mesh.points(M, P, null);
  const e = 0.6, inside = [(q) => Math.hypot(q[0], q[1]) < 30 - e && q[2] > e && q[2] < 15 - e, (q) => Math.abs(q[0]) < 25 - e && Math.abs(q[1]) < 25 - e && q[2] > 10 + e && q[2] < 70 - e, (q) => Math.hypot(q[0], q[1], q[2] - 80) < 20 - e, (q) => Math.abs(q[0]) < 40 - e && Math.abs(q[1]) < 8 - e && q[2] > 30 + e && q[2] < 46 - e];
  let seen = [0, 0, 0, 0];
  for (let i = 0; i < p.n; i++) { const q = back(i); inside.forEach((f, k) => { assert.ok(!f(q), `a point inside solid ${k} at ${q.map((x) => x.toFixed(2))}`); }); if (q[2] > 85) seen[2]++; if (Math.abs(q[0]) > 30 && q[2] > 20) seen[3]++; if (q[2] < 9 && Math.hypot(q[0], q[1]) > 29.5) seen[0]++; if (Math.abs(q[1]) > 24.5 && q[2] > 50) seen[1]++; }
  assert.ok(seen.every((n) => n > 40), `every solid shows where it is outside: ${seen}`);
  /* the mount face has its points too, as densely as the rest and as in the site's own files */
  let low = 0; for (let i = 0; i < p.n; i++) if (p.positions[i * 3 + 2] < 1e-5) { low++; near(p.normals[i * 3 + 2], -1, 1e-5, 'they face the arm'); }
  near(low * (p.spacing * 1000) ** 2 / (Math.PI * 30 ** 2), 0.7, 0.1, 'points on the mount face for its area');
  /* holes are outside surface: the walls of the bracket's counterbores carry points */
  M = READ.bracket; P = mesh.place(M, {}); p = mesh.points(M, P, null, {});
  let wall = 0; for (let i = 0; i < p.n; i++) { const [x, y, z] = back(i), r = Math.hypot(Math.abs(x) - 23, Math.abs(y) - 23); if (z > 3.2 && z < 7.8 && Math.abs(r - 5) < 0.2) wall++; }
  assert.ok(wall > 20, `points on counterbore walls: ${wall}`);
});

/* ---------- working part ---------- */
await test('working part: plane, edge or point at the far end; a picked face or triangle; marked points', () => {
  let M = READ.gripper, P = mesh.place(M, {}), W = mesh.working(M, P);
  assert.equal(W.kind, 'plane'); assert.equal(W.auto, true); near(mm(W.at[2]), 130, 0.01); near(Math.hypot(W.at[0], W.at[1]), 0, 1e-5); near(mm(Math.max(...W.size)), 48, 0.01); near(mm(Math.min(...W.size)), 30, 0.01);
  let p = mesh.points(M, P, W); assert.ok(p.marked > 20); for (let i = 0; i < p.n; i++) assert.equal(p.flags[i] === 1, p.positions[i * 3 + 2] > 0.13 - 1e-5);
  M = READ.spatula; P = mesh.place(M, {}); W = mesh.working(M, P);
  assert.equal(W.kind, 'edge'); near(mm(W.at[2]), 225, 0.01); near(mm(W.size[0]), 70, 0.01); near(W.size[1], 0.002, 1e-12); near(Math.abs(W.along[0]), 1, 1e-6);
  p = mesh.points(M, P, W); assert.ok(p.marked > 5 && p.marked < 200);
  M = READ.suction; P = mesh.place(M, {}); W = mesh.working(M, P); assert.equal(W.kind, 'plane'); near(mm(W.at[2]), 40, 0.01); near(mm(W.size[0]), 40, 0.05);
  M = READ.sphere; P = mesh.place(M, { mount: { axis: '-z' } }); W = mesh.working(M, P); assert.equal(W.kind, 'point'); near(mm(W.at[2]), 80, 0.2); near(Math.hypot(W.at[0], W.at[1]), 0, 4e-3);
  p = mesh.points(M, P, W); assert.ok(p.marked >= 3 && p.marked < 60, `${p.marked} points round the tip`);
  for (let i = 0; i < p.n; i++) assert.equal(p.flags[i] === 1, Math.hypot(p.positions[i * 3] - W.at[0], p.positions[i * 3 + 1] - W.at[1], p.positions[i * 3 + 2] - W.at[2]) <= Math.max(0.003, 1.2 * p.spacing) + 1e-9);
  M = READ.larm; P = mesh.place(M, {}); W = mesh.working(M, P); assert.equal(W.kind, 'plane'); near(mm(W.at[2]), 140, 0.01); near(mm(Math.hypot(W.at[0], W.at[1])), 140, 0.05, 'at the end of the arm, off the axis');
  /* picks */
  M = READ.gripper; P = mesh.place(M, {});
  const side = M.faces.find((F) => Math.abs(outOf(FRAME, F.c)[0] - 30) < 1e-3 && F.long > 60), byFace = mesh.working(M, P, { face: side.index }), t = M.faceOf.indexOf(side.index);
  assert.equal(byFace.kind, 'plane'); near(mm(byFace.size[0]), 71, 0.01); near(mm(byFace.size[1]), 50, 0.01); near(Math.abs(byFace.normal[2]), 0, 1e-6);
  assert.deepEqual(mesh.working(M, P, { triangle: t }), byFace);
  p = mesh.points(M, P, byFace); assert.ok(p.marked > 100);
  const S = READ.sphere, Ps = mesh.place(S, { mount: { axis: '-z' } }), click = mesh.working(S, Ps, { triangle: 7, at: [0.01, 0.02, 0.03] });
  assert.deepEqual(click, { kind: 'point', at: [0.01, 0.02, 0.03], triangle: 7 }); assert.equal(mesh.working(S, Ps, { triangle: 7 }).kind, 'point');
  const edge = mesh.working(M, P, { kind: 'edge', from: [0, 0, 0.1], to: [0, 0.03, 0.14] }); assert.equal(edge.kind, 'edge'); near(edge.size[0], 0.05, 1e-12); assert.deepEqual(edge.at.map((x) => +x.toFixed(6)), [0, 0.015, 0.12]);
  assert.throws(() => mesh.working(M, P, { face: 99 }), (e) => e.code === 'bad-request');
});

await test('working part: a sharp blade is an edge whichever way it lies', async () => {
  for (const deg of [0, 20, 45, 70, 90]) for (const frame of [IDENT, FRAME]) {
    const turn = { r: rotation(0, 0, 1, deg), t: [4, -3, 0], s: 1 }, a = [-35, -2, 59], b = [35, -2, 59], c = [35, 2, 59], d = [-35, 2, 59], e = [-35, 0, 150], f = [35, 0, 150];
    const wedge = [a, c, b, a, d, c, a, b, f, a, f, e, c, d, e, c, e, f, a, e, d, b, c, f].flat(), M = await loaded([...cyl(20, 0, 60), ...moved(wedge, turn)], frame), P = mesh.place(M, {}), W = mesh.working(M, P);
    const [p, q] = [e, f].map((x) => mesh.toTool(P, into(frame, into(turn, x))));
    assert.equal(W.kind, 'edge', `turned ${deg} degrees`); near(mm(W.size[0]), 70, 0.05, 'its length'); near(mm(Math.hypot(...W.at.map((x, k) => x - (p[k] + q[k]) / 2))), 0, 0.05, 'its middle');
    near(Math.abs(W.along.reduce((s, x, k) => s + x * (q[k] - p[k]), 0)), 0.07, 1e-5, 'its direction');
  }
});

/* ---------- display mesh ---------- */
await test('display mesh: tool frame, creased normals, flat when large, a face index per triangle', () => {
  const M = READ.larm, P = mesh.place(M, {}), D = mesh.display(M, P);
  assert.equal(D.positions.length, M.T * 9); assert.equal(D.normals.length, M.T * 9); assert.equal(D.faceOf.length, M.T); assert.equal(D.flat, false); assert.ok(D.positions.buffer !== D.normals.buffer);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], smooth = 0, sharp = 0;
  for (let i = 0; i < D.positions.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], D.positions[i + k]); hi[k] = Math.max(hi[k], D.positions[i + k]); }
  for (let k = 0; k < 3; k++) { near(lo[k], P.bounds[0][k], 1e-7); near(hi[k], P.bounds[1][k], 1e-7); }
  for (let t = 0; t < M.T; t++) {
    const o = t * 9, p = D.positions, n = D.normals, ux = p[o + 3] - p[o], uy = p[o + 4] - p[o + 1], uz = p[o + 5] - p[o + 2], vx = p[o + 6] - p[o], vy = p[o + 7] - p[o + 1], vz = p[o + 8] - p[o + 2];
    const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...f);
    for (let k = 0; k < 3; k++) {
      near(Math.hypot(n[o + k * 3], n[o + k * 3 + 1], n[o + k * 3 + 2]), 1, 1e-4);
      const c = (n[o + k * 3] * f[0] + n[o + k * 3 + 1] * f[1] + n[o + k * 3 + 2] * f[2]) / l; assert.ok(c > Math.cos(35 * Math.PI / 180), 'never more than the crease angle from the face');
      if (D.faceOf[t] >= 0) near(c, 1, 1e-5, 'a flat face is flat'); else if (c < 0.99999) smooth++; else sharp++;
      /* the side of the flange: the normal points straight away from the axis */
      const r = Math.hypot(p[o + k * 3], p[o + k * 3 + 1]); if (D.faceOf[t] < 0 && Math.abs(mm(r) - 31.5) < 1e-3 && p[o + k * 3 + 2] < 0.0099 && p[o + k * 3 + 2] > 1e-4) near((n[o + k * 3] * p[o + k * 3] + n[o + k * 3 + 1] * p[o + k * 3 + 1]) / r, 1, 1e-4);
    }
  }
  assert.ok(smooth > 100, 'curved surfaces are smooth');
  const big = { ...M, flatAbove: 10, cache: {} }, F = mesh.display(big, P); assert.equal(F.flat, true);
  for (let t = 0; t < M.T; t++) for (let k = 0; k < 3; k++) near(F.normals[t * 9 + k], F.normals[t * 9 + 3 + k], 0, 'one normal per triangle');
  /* a click on triangle t of the display mesh is triangle t of the model */
  const f = P.face, tri = D.faceOf.indexOf(f); near(D.positions[tri * 9 + 2], 0, 1e-7, 'a triangle of the mount face lies on z = 0');
});

/* ---------- shape.ply ---------- */
const SLUG = { iron: 'clothes-iron', knife: 'carving-knife', driver: 'screwdriver', torch: 'work-light', glue: 'glue-gun' };
function readPly(bytes) {
  const head = new TextDecoder().decode(bytes.subarray(0, 600)), end = head.indexOf('end_header\n') + 11, n = +/element vertex (\d+)/.exec(head)[1], d = new DataView(bytes.buffer, bytes.byteOffset + end);
  const p = { n, positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), flags: new Uint8Array(n), comment: /comment (.*)\n/.exec(head)[1] };
  for (let i = 0, o = 0; i < n; i++, o += 25) { for (let c = 0; c < 3; c++) { p.positions[i * 3 + c] = d.getFloat32(o + c * 4, true); p.normals[i * 3 + c] = d.getFloat32(o + 12 + c * 4, true); } p.flags[i] = d.getUint8(o + 24); }
  return p;
}
const SITE = {};
for (const key of Object.keys(SLUG)) SITE[key] = new Uint8Array(readFileSync(new URL(`toolplace/${SLUG[key]}/shape.ply`, root)));
await test('shape.ply: the site\'s own five files come back byte for byte', () => {
  for (const key of Object.keys(SLUG)) { const p = readPly(SITE[key]); assert.ok(p.n > 2000); assert.ok(Buffer.from(mesh.ply(p, p.comment)).equals(Buffer.from(SITE[key])), key); }
  const own = mesh.ply({ n: 1, positions: [1, 2, 3], normals: [0, 0, 1], flags: [1] }, 'My gripper\nwith a \u00e9');
  const text = Buffer.from(own).toString('latin1');
  assert.ok(text.startsWith('ply\nformat binary_little_endian 1.0\ncomment My gripper with a  \nelement vertex 1\nproperty float x\n')); assert.equal(own.length, text.indexOf('end_header\n') + 11 + 25);
});

/* ---------- the five tools of the site, written as files in an arbitrary frame ---------- */
const ctx = {}; vm.runInNewContext(readFileSync(new URL('toolif/tools.js', root), 'utf8'), { window: ctx });
const TOOLS = ctx.XL_TOOLS, BUILD = { iron: GEO.buildIron, knife: GEO.buildKnife, driver: GEO.buildDriver, torch: GEO.buildTorch, glue: GEO.buildGlue };
function toolTriangles(key) {          /* the same meshes scripts/sample-shapes.mjs samples, in metres */
  const g = BUILD[key]({}), out = [], a = new THREE.Vector3();
  g.updateMatrixWorld(true);
  g.traverse((m) => {
    if (!m.isMesh || m.name === 'led' || m.name === 'mate' || m.name === 'index') return;
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); out.push(a.x, a.y, a.z); }
  });
  return out;
}
const TOOLFRAME = { r: rotation(-0.41, 0.2, 0.89, 131), t: [-212.5, 80.25, 431], s: 1000 };          /* metres of the tool frame to millimetres somewhere else */
const nearest = (A, B) => { const d = new Float64Array(A.length / 3); for (let i = 0; i < d.length; i++) { let best = Infinity; for (let j = 0; j < B.length; j += 3) { const x = A[i * 3] - B[j], y = A[i * 3 + 1] - B[j + 1], z = A[i * 3 + 2] - B[j + 2], l = x * x + y * y + z * z; if (l < best) best = l; } d[i] = Math.sqrt(best); } return d; };
const pct = (d, q) => Array.from(d).sort((a, b) => a - b)[Math.floor(d.length * q)];
for (const key of Object.keys(BUILD)) {
  await test(`the ${TOOLS[key].label.en.toLowerCase()} read as a file lands on the published numbers`, async () => {
    const pub = TOOLS[key], tris = toolTriangles(key), M = await mesh.load(stlBinary(moved(tris, TOOLFRAME)), { name: key + '.stl' });
    const unit = mesh.proposeUnit(M); assert.equal(unit.unit, 'mm'); assert.equal(unit.sure, true);
    /* the engine's own proposal: unit, mount face, frame */
    let P = mesh.place(M, {});
    const m = P.matrix, to = (p) => { const q = into(TOOLFRAME, p); return [m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12], m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13], m[2] * q[0] + m[6] * q[1] + m[10] * q[2] + m[14]]; };
    const o = to([0, 0, 0]), z = to([0, 0, 0.1]), x = to([0.1, 0, 0]);
    near(Math.hypot(...o), 0, 1e-5, 'origin at the middle of the mount face (m)'); near(z[2], 0.1, 1e-6, 'z away from the arm');
    /* x of the published frame in the engine's frame: for the iron and the knife it must be a whole number of quarter turns away */
    const angle = Math.atan2(x[1], x[0]) * 180 / Math.PI, quarters = Math.round(angle / 90);
    if (key === 'iron' || key === 'knife') { near(angle, quarters * 90, 0.2, 'frame lined up with the tool'); assert.ok(P.size[0] >= P.size[1] * 0.998, 'x along the longer side'); }
    if (key === 'iron') near(Math.abs(Math.abs(angle) - 90), 0, 0.2, 'the iron is longer along its own y, which the engine calls x');
    /* turned in quarters until x agrees with the published x (round tools: as near as quarter turns get) */
    let q = 0; for (let k = 0; k < 4; k++) { const c = mesh.place(M, { quarter: k }).matrix, w = into(TOOLFRAME, [0.1, 0, 0]), v0 = into(TOOLFRAME, [0, 0, 0]); if (c[0] * (w[0] - v0[0]) + c[4] * (w[1] - v0[1]) + c[8] * (w[2] - v0[2]) > 0.1 * Math.cos(45.01 * Math.PI / 180)) q = k; }
    P = mesh.place(M, { quarter: q });
    for (let k = 0; k < 3; k++) { near(P.bounds[0][k], pub.bbox[0][k], 0.0011, `bounds min ${'xyz'[k]}`); near(P.bounds[1][k], pub.bbox[1][k], 0.0011, `bounds max ${'xyz'[k]}`); }
    const N = mesh.numbers(M, P); assert.equal(N.triangles, tris.length / 9 - N.skipped); assert.ok(N.behind < 0.001);
    /* working part */
    const pick = key === 'knife' ? { kind: 'edge', from: [0, 0.012, 0.24], to: [0, 0.012, 0.44] } : null;
    /* the published frame and the engine's differ by a turn about z for the round tools: express the pick in the engine's frame */
    const rel = (p) => { const e = mesh.place(M, { quarter: q }).matrix, w = into(TOOLFRAME, p); return [e[0] * w[0] + e[4] * w[1] + e[8] * w[2] + e[12], e[1] * w[0] + e[5] * w[1] + e[9] * w[2] + e[13], e[2] * w[0] + e[6] * w[1] + e[10] * w[2] + e[14]]; };
    const W = mesh.working(M, P, pick && { kind: 'edge', from: rel(pick.from), to: rel(pick.to) }), at = rel(pub.site.at);
    assert.equal(W.kind, pub.site.kind, 'kind'); for (let k = 0; k < 3; k++) near(W.at[k], at[k], 0.0011, `working part at ${'xyz'[k]}`);
    if (key === 'torch') { near(W.size[0], pub.site.size[0], 0.0011); near(W.size[1], pub.site.size[1], 0.0011); }
    if (key === 'knife') { near(W.size[0], pub.site.size[0], 1e-6); near(W.size[1], pub.site.size[1], 1e-9); }
    if (key === 'iron') { near(W.size[0], 0.0972, 0.0002, 'the flat of the sole, inside its bevel'); near(W.size[1], 0.2332, 0.0002); }
    /* the points against the site's own points of the same tool */
    const p = mesh.points(M, P, W, { count: 5000 }), site = readPly(SITE[key]), mine = new Float32Array(p.n * 3), inv = P.matrix, s2 = 1 / (P.metres * P.metres);
    assert.ok(Math.abs(p.n - 5000) <= 75, `${p.n} points`);
    for (let i = 0; i < p.n; i++) {          /* back to the file, then to the published frame */
      const a = p.positions[i * 3] - inv[12], b = p.positions[i * 3 + 1] - inv[13], c = p.positions[i * 3 + 2] - inv[14];
      const f = [(inv[0] * a + inv[1] * b + inv[2] * c) * s2, (inv[4] * a + inv[5] * b + inv[6] * c) * s2, (inv[8] * a + inv[9] * b + inv[10] * c) * s2], t = outOf(TOOLFRAME, f);
      mine[i * 3] = t[0]; mine[i * 3 + 1] = t[1]; mine[i * 3 + 2] = t[2];
    }
    const there = nearest(mine, site.positions), back = nearest(site.positions, mine), gap = pct(nearest(site.positions.subarray(0, 1500), site.positions.subarray(1500)), 0.5);
    assert.ok(pct(there, 0.995) <= 2.5 * gap, `my points lie where the site's are (99.5% within ${(pct(there, 0.995) * 1000).toFixed(2)} mm, site spacing about ${(gap * 1000).toFixed(2)} mm)`);
    assert.ok(pct(back, 0.99) <= Math.max(2.2 * p.spacing, 2.5 * gap), `the site's points are covered (99% within ${(pct(back, 0.99) * 1000).toFixed(2)} mm, my spacing ${(p.spacing * 1000).toFixed(2)} mm)`);
    let marked = 0, siteMarked = 0; for (let i = 0; i < p.n; i++) marked += p.flags[i]; for (let i = 0; i < site.n; i++) siteMarked += site.flags[i];
    assert.equal(marked, p.marked); assert.ok(marked > 0, 'working part marked');
    if (key === 'iron' || key === 'torch') near(marked / p.n, siteMarked / site.n, 0.05, 'share of points on the working part');

  });
}

/* ---------- the worker ---------- */
/* the worker as the page has it. got: all it said; until: the first message that fits; ask: sends one, and gives its answer of that type or its error */
async function session(run) {
  const boot = `const { parentPort, workerData } = require('node:worker_threads');
    globalThis.self = globalThis; globalThis.postMessage = (m, t) => parentPort.postMessage(m, t);
    parentPort.on('message', (m) => globalThis.onmessage({ data: m }));
    import(workerData).then(() => parentPort.postMessage({ type: 'ready' }));`;
  const w = new Worker(boot, { eval: true, workerData: new URL('toolplace/mesh-worker.mjs', root).href }), got = [];
  let wake = () => {}, id = 100;
  w.on('message', (m) => { got.push(m); wake(); });
  const until = async (f) => { for (;;) { const i = got.findIndex(f); if (i >= 0) return got[i]; await new Promise((r) => { wake = r; }); } };
  const ask = (m, type) => { const mine = ++id; w.postMessage({ ...m, id: mine }); return until((a) => a.id === mine && (a.type === type || a.type === 'error')); };
  try { await until((m) => m.type === 'ready'); await run({ w, got, until, ask }); } finally { await w.terminate(); }
}
await test('worker: a request that cannot be met does not spoil the next one', () => session(async ({ ask }) => {
  const first = await ask({ type: 'load', file: stlBinary(moved(SHAPES.gripper(), FRAME)), name: 'a.stl', points: 500 }, 'mesh'), { mount, unit } = first.placement;
  for (const bad of [{ mount: { face: 99 } }, { unit: 'furlong' }, { working: { face: 99 } }]) {
    assert.deepEqual((await ask({ type: 'place', quarter: 2, ...bad }, 'mesh')).error, { code: 'bad-request', detail: Object.keys(bad)[0] });
    const P = (await ask({ type: 'place', mount: undefined }, 'mesh')).placement; assert.deepEqual([P.mount, P.unit, P.quarter, P.chosen], [mount, unit, 0, { unit: false, mount: false, working: false }]);
  }
  assert.equal((await ask({ type: 'work', working: { kind: 'point' } }, 'points')).error.detail, 'working');
  assert.equal((await ask({ type: 'place', quarter: 1 }, 'points')).working.kind, 'plane');
  assert.equal((await ask({ type: 'load', file: 'a.stl', name: 'a.stl' }, 'mesh')).error.detail, 'file');
  assert.equal((await ask({ type: 'place', quarter: 1 }, 'mesh')).error.code, 'no-file', 'after a load that failed no file is held');
}));
await test('worker: a picked place stays on the part when it is turned, mounted elsewhere or given another unit', () => session(async ({ ask }) => {
  const first = await ask({ type: 'load', file: stlBinary(moved(SHAPES.larm(), FRAME)), name: 'a.stl', points: 500 }, 'mesh'), k = 1200, corner = (m, i) => Array.from(m.positions.subarray(i * 3, i * 3 + 3));
  const same = (W, m, what) => ['at', 'from', 'to'].filter((n) => W[n]).forEach((n) => W[n].forEach((x, c) => near(x, corner(m, k)[c], 1e-5, what)));
  same((await ask({ type: 'work', working: { kind: 'point', at: corner(first, k) } }, 'points')).working, first, 'as it was picked');
  for (const change of [{ quarter: 1 }, { quarter: 3 }, { mount: { axis: '+x' } }, { mount: null, quarter: 0 }, { unit: 'in' }]) { const m = await ask({ type: 'place', ...change }, 'mesh'); same(m.working, m, JSON.stringify(change)); assert.equal(m.placement.chosen.working, true); }
  /* an edge that is picked together with a new placement is given in the frame of that placement */
  const turned = await ask({ type: 'place', unit: 'mm', quarter: 2 }, 'mesh'), a = corner(turned, 0), b = corner(turned, k), middle = (m) => corner(m, 0).map((x, c) => (x + corner(m, k)[c]) / 2);
  await ask({ type: 'place', quarter: 0 }, 'mesh');
  for (const m of [await ask({ type: 'place', quarter: 2, working: { kind: 'edge', from: a, to: b } }, 'mesh'), await ask({ type: 'place', quarter: 1 }, 'mesh')]) m.working.at.forEach((x, c) => near(x, middle(m)[c], 1e-5, 'the middle of the edge'));
}));
await test('worker: two files and a placement sent at once are answered one after the other', () => session(async ({ w, got, until }) => {
  w.postMessage({ type: 'load', id: 'a', file: stlBinary(SHAPES.gripper()), name: 'a.stl', points: 300 }); w.postMessage({ type: 'load', id: 'b', file: stlBinary(CUBE), name: 'b.stl', points: 300 }); w.postMessage({ type: 'place', id: 'c', quarter: 1 });
  await until((m) => m.id === 'c' && m.type === 'points');
  const said = got.filter((m) => m.id && m.type !== 'progress'); assert.equal(said.map((m) => m.id + ':' + m.type).join(' '), 'a:file a:mesh a:points b:file b:mesh b:points c:mesh c:points'); assert.equal(said[6].triangles, 12);
}));
await test('worker: load, place, work, ply, errors, in the order the contract says', () => session(async ({ w, got, until }) => {
  w.postMessage({ type: 'place', id: 1, unit: 'mm' });
  assert.equal((await until((m) => m.type === 'error' && m.id === 1)).error.code, 'no-file');
  w.postMessage({ type: 'load', id: 2, file: new Blob([stlBinary(CUBE)]), name: 'cube.stl', limits: { bytes: 100, triangles: 1000 } });
  assert.deepEqual((await until((m) => m.type === 'error' && m.id === 2)).error, { code: 'too-large', bytes: 684, limit: 100 });
  w.postMessage({ type: 'load', id: 3, file: new TextEncoder().encode('ISO-10303-21;').buffer, name: 'tool.step' });
  assert.deepEqual((await until((m) => m.type === 'error' && m.id === 3)).error, { code: 'unsupported', format: 'step' });
  const bytes = stlBinary(moved(SHAPES.gripper(), FRAME));
  w.postMessage({ type: 'load', id: 4, file: new Blob([bytes]), name: 'gripper.stl', points: 2000 });
  const pts = await until((m) => m.type === 'points' && m.id === 4), mine = got.filter((m) => m.id === 4).map((m) => m.type);
  assert.deepEqual(mine.filter((t) => t !== 'progress'), ['file', 'mesh', 'points']); assert.ok(mine.indexOf('progress') === 0 && mine.filter((t) => t === 'progress').length >= 1, mine.join(' '));
  const prog = got.filter((m) => m.id === 4 && m.type === 'progress'); assert.ok(prog.every((m, i) => m.fraction >= 0 && m.fraction <= 1 && (!i || m.fraction >= prog[i - 1].fraction)), 'progress never goes back');
  const file = got.find((m) => m.type === 'file' && m.id === 4).file, first = got.find((m) => m.type === 'mesh' && m.id === 4);
  assert.equal(file.format, 'stl'); assert.equal(file.triangles, bytes.length / 50 - 1 | 0); assert.equal(file.closed, true); assert.equal(file.unit.unit, 'mm');
  assert.ok(first.positions instanceof Float32Array && first.positions.length === file.triangles * 9 && first.normals.length === file.triangles * 9 && first.faceOf instanceof Int16Array && first.faceOf.length === file.triangles);
  assert.deepEqual(first.placement.chosen, { unit: false, mount: false, working: false }); near(mm(first.placement.size[2]), 130, 0.01); assert.equal(first.working.kind, 'plane');
  assert.ok(first.faces.length >= 6 && first.mounts[0].mount.face === first.placement.face && first.numbers.closed === true && first.numbers.overlap === true && first.numbers.volume === null);
  assert.ok(Math.abs(pts.n - 2000) <= 40 && pts.positions.length === pts.n * 3 && pts.flags.length === pts.n && pts.marked > 0);
  /* three placements at once: the middle ones may be dropped, the last one always answers */
  w.postMessage({ type: 'place', id: 5, quarter: 1 }); w.postMessage({ type: 'place', id: 6, quarter: 2 }); w.postMessage({ type: 'place', id: 7, unit: 'in', quarter: 3, mount: { axis: '+x' } });
  const last = await until((m) => m.type === 'mesh' && m.id === 7); await until((m) => m.type === 'points' && m.id === 7);
  assert.deepEqual(last.placement.chosen, { unit: true, mount: true, working: false }); assert.equal(last.placement.unit, 'in'); assert.equal(last.placement.quarter, 3); assert.deepEqual(last.placement.mount, { axis: '+x' });
  assert.ok(got.some((m) => m.type === 'superseded' && m.id === 5) && got.some((m) => m.type === 'superseded' && m.id === 6));
  w.postMessage({ type: 'place', id: 8, unit: null, mount: null, quarter: 0 });
  const again = await until((m) => m.type === 'mesh' && m.id === 8); await until((m) => m.type === 'points' && m.id === 8);
  assert.deepEqual(Array.from(again.positions), Array.from(first.positions), 'back to the proposal: the same mesh');
  w.postMessage({ type: 'work', id: 9, working: { face: first.placement.face } });
  const marked = await until((m) => m.type === 'points' && m.id === 9); assert.equal(marked.working.face, first.placement.face); assert.ok(marked.marked > 50, 'the mount face has its points');
  w.postMessage({ type: 'work', id: 10, working: null }); assert.equal((await until((m) => m.type === 'points' && m.id === 10)).marked, pts.marked);
  w.postMessage({ type: 'ply', id: 11, comment: 'Gripper in metres' });
  const file2 = readPly(new Uint8Array((await until((m) => m.type === 'ply' && m.id === 11)).bytes)); assert.equal(file2.n, pts.n); assert.equal(file2.comment, 'Gripper in metres'); assert.deepEqual(Array.from(file2.positions), Array.from(pts.positions));
  w.postMessage({ type: 'place', id: 12, mount: { face: 77 } }); assert.deepEqual((await until((m) => m.type === 'error' && m.id === 12)).error, { code: 'bad-request', detail: 'mount' });
  w.postMessage({ type: 'dance', id: 13 }); assert.deepEqual((await until((m) => m.type === 'error' && m.id === 13)).error, { code: 'bad-request', detail: 'type' });
}));

/* ---------- size ---------- */
await test('a file of 200,000 triangles is read, placed, drawn and sampled', async () => {
  const n = 316, o = [], at = (i, j) => { const a = i / n * 2 * Math.PI, b = j / n * Math.PI, r = 40 + 3 * Math.sin(7 * a) * Math.sin(5 * b); return [r * Math.sin(b) * Math.cos(a), r * Math.sin(b) * Math.sin(a), Math.max(-25, r * Math.cos(b))]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) quad(o, at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
  const bytes = stlBinary(o), t0 = performance.now(), M = await mesh.load(bytes, { name: 'blob.stl' }), t1 = performance.now(), P = mesh.place(M, {}), D = mesh.display(M, P), t2 = performance.now(), p = mesh.points(M, P, mesh.working(M, P)), t3 = performance.now();
  assert.ok(M.T > 190000 && M.closed && D.positions.length === M.T * 9 && Math.abs(p.n - 5000) <= 75); near(mm(P.size[2]), 65 + 3, 3.1);
  console.log(`     ${M.T} triangles in Node: read and build ${(t1 - t0).toFixed(0)} ms, place and display mesh ${(t2 - t1).toFixed(0)} ms, points ${(t3 - t2).toFixed(0)} ms`);
  assert.ok(t3 - t0 < 6000, 'under 6 s even here');
});

const secs = ((performance.now() - started) / 1000).toFixed(1);
if (failed || stray) { console.error(`${failed} of ${count + failed} mesh checks failed${stray ? `, ${stray} unhandled rejections` : ''} (${secs} s).`); process.exit(1); }
console.log(`All ${count} mesh checks passed in ${secs} s.`);
