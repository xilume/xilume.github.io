/* A maker's own file, read in the browser tab and turned into what ToolPlace publishes for a tool:
   its shape as points in the tool frame, its size, its flat faces, a mount face and a working part.
   Pure functions: no DOM, no three.js, no network. Runs in a module worker (mesh-worker.mjs) and in Node (scripts/test-mesh.mjs).

   File frame: the numbers as they stand in the file, in the file's own unit.
   Tool frame: metres, right-handed, origin at the centre of the mount face, +z away from the arm, x along the longer side.

   load(bytes, { name, limits, onProgress })   bytes to a model: read, weld, shells, winding, flat faces
   proposeUnit(model)                           unit of the file, and whether it is certain
   proposeMount(model, unit)                    flat faces ranked as mount faces, best first
   place(model, { unit, mount, quarter })       the tool frame for one choice
   display(model, placement)                    triangles for three.js, in the tool frame
   working(model, placement, pick)              the working part: plane, edge or point
   points(model, placement, work, { count })    evenly spaced points on the outside surface
   numbers(model, placement)                    size, area, closed or not, volume, centre of volume
   ply(points, comment)                         the site's shape.ply layout
   Errors are MeshError with a code and data; the codes are listed in mesh-worker.mjs. */

export const UNITS = { mm: 1e-3, cm: 1e-2, m: 1, in: 0.0254, ft: 0.3048, micron: 1e-6 };
export const LIMITS = { bytes: 80e6, triangles: 1500000 };
const UNIT_3MF = { micron: 'micron', millimeter: 'mm', centimeter: 'cm', inch: 'in', foot: 'ft', meter: 'm' };
const LITTLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const RAD = Math.PI / 180;

export class MeshError extends Error {
  constructor(code, data) { super(code); this.name = 'MeshError'; this.code = code; this.data = Object.assign({ code }, data); }
}
const fail = (code, data) => { throw new MeshError(code, data); };
const grow = (a, need) => { if (need <= a.length) return a; const b = new a.constructor(Math.max(need, a.length * 2)); b.set(a); return b; };
const ascii = (b, s, e) => { let t = ''; for (let i = s; i < e; i++) t += String.fromCharCode(b[i]); return t; };
const u16 = (b, i) => b[i] | b[i + 1] << 8;
const u32 = (b, i) => (b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0;

/* ---------- which kind of file ---------- */
/* files a maker may drop that hold no triangles we can read: named, so the page can say which export to use */
const OTHER = { step: 'step', stp: 'step', p21: 'step', stpz: 'step', igs: 'iges', iges: 'iges', sldprt: 'sldprt', sldasm: 'sldprt', f3d: 'f3d', f3z: 'f3d',
  x_t: 'parasolid', x_b: 'parasolid', sat: 'acis', sab: 'acis', ipt: 'inventor', iam: 'inventor', catpart: 'catia', catproduct: 'catia', prt: 'prt', asm: 'prt',
  par: 'solidedge', psm: 'solidedge', jt: 'jt', '3dm': '3dm', skp: 'skp', dwg: 'dwg', dxf: 'dxf', fcstd: 'fcstd', scad: 'scad', brep: 'brep', brp: 'brep',
  glb: 'glb', gltf: 'gltf', fbx: 'fbx', dae: 'dae', ply: 'ply', amf: 'amf', '3ds': '3ds', off: 'off', wrl: 'vrml', x3d: 'x3d', usd: 'usd', usda: 'usd', usdc: 'usd', usdz: 'usd',
  blend: 'blend', max: 'max', c4d: 'c4d', ma: 'maya', mb: 'maya', gcode: 'gcode', gco: 'gcode', bgcode: 'gcode', svg: 'svg', pdf: 'pdf', zip: 'zip' };

export function sniff(input, name = '') {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input), n = b.length;
  const ext = (/\.([a-z0-9_]+)$/i.exec(name) || [0, ''])[1].toLowerCase();
  const head = ascii(b, 0, Math.min(n, 1024)), start = head.replace(/^\uFEFF|^\xEF\xBB\xBF/, '').trimStart();
  const yes = (format, variant) => ({ format, variant, readable: true }), no = (format) => ({ format, readable: false });
  if (!n) return no(OTHER[ext] || ext || 'unknown');
  if (b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5) ) {
    let model = false;
    try { model = zipEntries(b).some((e) => /\.model$/i.test(e.name)); } catch (e) { if (ext === '3mf') return yes('3mf'); }
    return model || ext === '3mf' ? yes('3mf') : no(OTHER[ext] && ext !== '3mf' ? OTHER[ext] : 'zip');
  }
  if (head.startsWith('glTF')) return no('glb');
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return no(OTHER[ext] || 'sldprt');
  if (start.startsWith('ISO-10303-21')) return no('step');
  if (/^ply\r?\n/.test(head)) return no('ply');
  if (head.startsWith('Kaydara FBX')) return no('fbx');
  if (head.startsWith('BLENDER')) return no('blend');
  if (head.startsWith('3D Geometry File Format')) return no('3dm');
  if (head.startsWith('%PDF')) return no('pdf');
  if (/^AC10\d\d/.test(head)) return no('dwg');
  if (start.startsWith('<')) return no(/<COLLADA/i.test(head) ? 'dae' : /<amf/i.test(head) ? 'amf' : /<svg/i.test(head) ? 'svg' : /<X3D/i.test(head) ? 'x3d' : OTHER[ext] || 'xml');
  const words = /^solid/i.test(start) && head.indexOf('\0') < 0;
  if (n >= 84) {
    const size = 84 + 50 * u32(b, 80);
    if (size === n && !(words && /facet/i.test(head))) return yes('stl', 'binary');
  }
  if (words && /facet|endsolid/i.test(head)) return yes('stl', 'ascii');
  if (OTHER[ext]) return no(OTHER[ext]);
  if (words && (n < 1024 || ext === 'stl')) return yes('stl', 'ascii');
  if (n > 80 && head[72] === 'S' && /^ {0,6}1\s/.test(head.slice(73, 82))) return no('iges');
  if (ext === 'obj' || (/^v\s+[-+.\d]/m.test(head) && !/[\0-\x08]/.test(head))) return yes('obj');
  if (/^(;.*\n)*[GM]\d+[ \t]/m.test(head) && head.indexOf('\0') < 0) return no('gcode');
  /* a binary STL whose count and length disagree: bytes after the triangles, or a file cut short */
  if (n >= 84 && (ext === 'stl' || (u32(b, 80) > 0 && 84 + 50 * u32(b, 80) <= n))) return yes('stl', 'binary');
  return no(ext || 'unknown');
}

/* ---------- numbers in text, read straight from the bytes ---------- */
const P10 = Array.from({ length: 23 }, (_, i) => Math.pow(10, i));
let AT = 0;          /* where the last number ended */
function number(b, i, end) {
  let c = b[i], neg = false, m = 0, e = 0, digits = 0;
  if (c === 45) { neg = true; c = b[++i]; } else if (c === 43) c = b[++i];
  while (c >= 48 && c <= 57 && i < end) { if (m < 9e14) m = m * 10 + (c - 48); else e++; digits++; c = b[++i]; }
  if (c === 46 && i < end) { c = b[++i]; while (c >= 48 && c <= 57 && i < end) { if (m < 9e14) { m = m * 10 + (c - 48); e--; } digits++; c = b[++i]; } }
  if (!digits) { while (i < end && b[i] > 32) i++; AT = i; return NaN; }          /* nan, inf or not a number at all */
  if ((c === 101 || c === 69) && i < end) {
    let j = i + 1, s = 1, x = 0, d = 0;
    if (b[j] === 45) { s = -1; j++; } else if (b[j] === 43) j++;
    while (b[j] >= 48 && b[j] <= 57 && j < end) { x = x * 10 + (b[j] - 48); d++; j++; }
    if (d) { e += s * Math.min(x, 9999); i = j; }
  }
  AT = i;
  const v = e === 0 ? m : e > 0 ? (e <= 22 ? m * P10[e] : m * Math.pow(10, e)) : (e >= -22 ? m / P10[-e] : m / Math.pow(10, -e));
  return neg ? -v : v;
}

/* ---------- STL ---------- */
function readStlBinary(b, lim) {
  const declared = u32(b, 80), room = Math.floor((b.length - 84) / 50), n = declared || room;
  if (n > room) fail('truncated', { format: 'stl', triangles: declared, read: room });
  if (n > lim.triangles) fail('too-many-triangles', { format: 'stl', triangles: n, limit: lim.triangles });
  const out = new Float32Array(n * 9);
  if (LITTLE) {
    const o = new Uint8Array(out.buffer);
    for (let t = 0, s = 96, d = 0; t < n; t++, s += 50, d += 36) for (let k = 0; k < 36; k++) o[d + k] = b[s + k];
  } else {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) out[t * 9 + k] = v.getFloat32(96 + t * 50 + k * 4, true);
  }
  return { positions: out, count: n };
}
function readStlAscii(b, lim, tick) {
  const n = b.length, poly = [];
  let out = new Float32Array(9 * 16384), tris = 0, i = 0;
  const close = () => {
    for (let k = 2; k * 3 + 2 < poly.length; k++) {          /* a loop with more than three corners becomes a fan */
      if (tris >= lim.triangles) fail('too-many-triangles', { format: 'stl', triangles: Math.round(tris * n / Math.max(i, 1)), limit: lim.triangles, atLeast: tris + 1 });
      out = grow(out, tris * 9 + 9);
      const o = tris * 9, p = (k - 1) * 3, q = k * 3;
      out[o] = poly[0]; out[o + 1] = poly[1]; out[o + 2] = poly[2]; out[o + 3] = poly[p]; out[o + 4] = poly[p + 1]; out[o + 5] = poly[p + 2]; out[o + 6] = poly[q]; out[o + 7] = poly[q + 1]; out[o + 8] = poly[q + 2];
      if (!(++tris & 8191)) tick(i / n);
    }
    poly.length = 0;
  };
  while (i < n) {
    if (b[i] <= 32) { i++; continue; }
    const s = i, c = b[i] | 32;
    while (i < n && b[i] > 32) i++;
    if (c === 118 && i - s === 6 && (b[s + 5] | 32) === 120) {          /* vertex */
      for (let k = 0; k < 3; k++) { while (i < n && b[i] <= 32) i++; poly.push(number(b, i, n)); i = AT; }
    } else if (c === 101 || c === 102 || c === 111) close();            /* endloop, endfacet, facet, outer */
  }
  close();
  return { positions: out, count: tris };
}

/* ---------- OBJ ---------- */
function readObj(b, lim, tick) {
  const n = b.length, ref = [];
  let vs = new Float32Array(3 * 16384), nv = 0, out = new Float32Array(9 * 16384), tris = 0, i = 0, bad = 0;
  /* spaces, tabs and a backslash at the end of a line, which joins it to the next */
  const gap = (j) => { for (;;) { const c = b[j]; if (c === 32 || c === 9) j++; else if (c === 92 && (b[j + 1] === 10 || (b[j + 1] === 13 && b[j + 2] === 10))) j += b[j + 1] === 10 ? 2 : 3; else return j; } };
  while (i < n) {
    i = gap(i);
    const c = b[i], d = b[i + 1];
    if (c === 118 && (d === 32 || d === 9)) {
      vs = grow(vs, nv * 3 + 3);
      i += 2;
      for (let k = 0; k < 3; k++) { i = gap(i); vs[nv * 3 + k] = number(b, i, n); i = AT; }
      nv++;
    } else if (c === 102 && (d === 32 || d === 9)) {
      i += 2; ref.length = 0;
      let ok = true;
      for (;;) {
        i = gap(i);
        let e = b[i];
        if (i >= n || e === 10 || e === 13) break;
        let neg = false, k = 0, digits = 0;
        if (e === 45) { neg = true; e = b[++i]; }
        while (e >= 48 && e <= 57) { k = k * 10 + (e - 48); digits++; e = b[++i]; }
        while (i < n && b[i] > 32 && b[i] !== 92) i++;          /* /vt/vn */
        const at = neg ? nv - k : k - 1;
        if (!digits || at < 0 || at >= nv) ok = false; else ref.push(at);
      }
      if (!ok) bad++;
      else for (let k = 2; k < ref.length; k++) {
        if (tris >= lim.triangles) fail('too-many-triangles', { format: 'obj', triangles: Math.round(tris * n / Math.max(i, 1)), limit: lim.triangles, atLeast: tris + 1 });
        out = grow(out, tris * 9 + 9);
        const o = tris * 9, p = ref[0] * 3, q = ref[k - 1] * 3, r = ref[k] * 3;
        out[o] = vs[p]; out[o + 1] = vs[p + 1]; out[o + 2] = vs[p + 2]; out[o + 3] = vs[q]; out[o + 4] = vs[q + 1]; out[o + 5] = vs[q + 2]; out[o + 6] = vs[r]; out[o + 7] = vs[r + 1]; out[o + 8] = vs[r + 2];
        if (!(++tris & 8191)) tick(i / n);
      }
    }
    for (;;) {          /* to the end of the line */
      const j = b.indexOf(10, i);
      if (j < 0) { i = n; break; }
      const joined = b[j - 1] === 92 || (b[j - 1] === 13 && b[j - 2] === 92);
      i = j + 1;
      if (!joined) break;
    }
  }
  return { positions: out, count: tris, badFaces: bad };
}

/* ---------- 3MF: a ZIP of XML parts ---------- */
function zipEntries(b) {
  const n = b.length;
  let e = -1;
  for (let i = n - 22, stop = Math.max(0, n - 22 - 65535); i >= stop; i--) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6) { e = i; break; }
  if (e < 0) fail('broken', { format: '3mf', detail: 'zip' });
  const count = u16(b, e + 10), at = u32(b, e + 16);
  if (count === 0xffff || at === 0xffffffff) fail('broken', { format: '3mf', detail: 'zip64' });
  const list = [];
  for (let i = at, k = 0; k < count; k++) {
    if (i + 46 > n || u32(b, i) !== 0x02014b50) fail('broken', { format: '3mf', detail: 'zip' });
    const flags = u16(b, i + 8), method = u16(b, i + 10), packed = u32(b, i + 20), size = u32(b, i + 24), nl = u16(b, i + 28), xl = u16(b, i + 30), cl = u16(b, i + 32), local = u32(b, i + 42);
    const name = '/' + new TextDecoder().decode(b.subarray(i + 46, i + 46 + nl)).replace(/\\/g, '/').replace(/^\/+/, '');
    list.push({ name, flags, method, packed, size, local, crc: u32(b, i + 16) });
    i += 46 + nl + xl + cl;
  }
  return list;
}
async function* zipChunks(b, e) {
  if (e.flags & 1) fail('broken', { format: '3mf', detail: 'encrypted' });
  if (e.packed === 0xffffffff || e.size === 0xffffffff) fail('broken', { format: '3mf', detail: 'zip64' });
  if (e.local + 30 > b.length || u32(b, e.local) !== 0x04034b50) fail('broken', { format: '3mf', detail: 'zip' });
  const s = e.local + 30 + u16(b, e.local + 26) + u16(b, e.local + 28);
  if (s + e.packed > b.length) fail('truncated', { format: '3mf' });
  const data = b.subarray(s, s + e.packed);
  if (e.method === 0) { yield data; return; }
  if (e.method !== 8) fail('broken', { format: '3mf', detail: 'method' });
  if (typeof DecompressionStream === 'undefined') fail('broken', { format: '3mf', detail: 'inflate-missing' });
  const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(), r = ds.readable.getReader();
  w.write(data).catch(() => {}); w.close().catch(() => {});
  try {
    for (;;) { const { done, value } = await r.read(); if (done) break; yield value; }
  } catch (err) { if (err instanceof MeshError) throw err; fail('broken', { format: '3mf', detail: 'inflate' }); }
  finally { r.cancel().catch(() => {}); }
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const affine = (text) => { const m = String(text || '').trim().split(/\s+/).map(Number); return m.length === 12 && m.every(Number.isFinite) ? m : null; };
/* 3MF writes points as rows: p' = p · A. First a, then b */
const mul = (a, b) => {
  if (!a) return b; if (!b) return a;
  const r = new Array(12);
  for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) r[i * 3 + c] = a[i * 3] * b[c] + a[i * 3 + 1] * b[3 + c] + a[i * 3 + 2] * b[6 + c] + (i === 3 ? b[9 + c] : 0);
  return r;
};
/* one model part, fed in pieces as it is unpacked: the XML is never held whole */
function modelScanner(path, S) {
  let tag = new Uint8Array(4096), tl = 0, inside = false, cur = null;
  const A = [NaN, NaN, NaN], dec = new TextDecoder();
  const attrs = (t) => { const o = {}; for (const m of t.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o[m[1].replace(/^.*:/, '')] = m[2] !== undefined ? m[2] : m[3]; return o; };
  const handle = () => {
    if (tag[0] === 47) { if (cur && /^\/(\w+:)?object\s*$/.test(ascii(tag, 0, Math.min(tl, 40)))) cur = null; return; }
    let s = 0, e = 0;
    while (e < tl && tag[e] > 32 && tag[e] !== 47) { if (tag[e] === 58) s = e + 1; e++; }
    const len = e - s, a = tag[s];
    if ((a === 118 && len === 6) || (a === 116 && len === 8)) {          /* vertex, triangle */
      if (!cur) return;
      const tri = a === 116;
      A[0] = A[1] = A[2] = NaN;
      for (let i = e; i < tl;) {
        while (i < tl && tag[i] <= 32) i++;
        const ns = i; while (i < tl && tag[i] !== 61 && tag[i] > 32) i++;
        const ne = i; while (i < tl && tag[i] !== 34 && tag[i] !== 39) i++;
        const q = tag[i]; let vs = ++i; while (i < tl && tag[i] !== q) i++;
        const ve = i++;
        while (vs < ve && tag[vs] <= 32) vs++;
        if (!tri && ne - ns === 1) { const k = tag[ns] - 120; if (k >= 0 && k < 3) A[k] = number(tag, vs, ve); }
        else if (tri && ne - ns === 2 && tag[ns] === 118) { const k = tag[ns + 1] - 49; if (k >= 0 && k < 3) A[k] = number(tag, vs, ve); }
      }
      if (tri) {
        if (++S.raw > S.lim.triangles) fail('too-many-triangles', { format: '3mf', triangles: S.raw, limit: S.lim.triangles, atLeast: S.raw });
        cur.tris = grow(cur.tris, cur.nt * 3 + 3);
        for (let k = 0; k < 3; k++) cur.tris[cur.nt * 3 + k] = A[k] >= 0 && A[k] < 4294967295 ? A[k] : 4294967295;
        cur.nt++;
      } else {
        if (cur.nv >= S.lim.triangles * 3) fail('too-many-triangles', { format: '3mf', triangles: S.lim.triangles + 1, limit: S.lim.triangles, atLeast: S.lim.triangles + 1 });
        cur.verts = grow(cur.verts, cur.nv * 3 + 3);
        cur.verts[cur.nv * 3] = A[0]; cur.verts[cur.nv * 3 + 1] = A[1]; cur.verts[cur.nv * 3 + 2] = A[2];
        cur.nv++;
      }
      return;
    }
    if (!((a === 109 && len === 5) || (a === 111 && len === 6) || (a === 99 && len === 9) || (a === 105 && len === 4))) return;
    const text = dec.decode(tag.subarray(0, tl)), name = text.slice(s, e), at = attrs(text.slice(e));
    if (name === 'model') { if (!S.units[path]) S.units[path] = at.unit || 'millimeter'; }
    else if (name === 'object') {
      cur = { id: at.id, type: at.type || 'model', verts: new Float32Array(3 * 1024), nv: 0, tris: new Uint32Array(3 * 1024), nt: 0, parts: [], used: false };
      S.objects.set(path + '#' + at.id, cur);
      if (/\/\s*$/.test(text)) cur = null;
    } else if (name === 'component') { if (cur) cur.parts.push({ key: (at.path ? '/' + at.path.replace(/^\/+/, '') : path) + '#' + at.objectid, m: affine(at.transform) }); }
    else if (name === 'item') S.items.push({ key: (at.path ? '/' + at.path.replace(/^\/+/, '') : path) + '#' + at.objectid, m: affine(at.transform), path });
  };
  return (chunk) => {
    const n = chunk.length;
    for (let i = 0; i < n;) {
      if (!inside) { const j = chunk.indexOf(60, i); if (j < 0) return; inside = true; tl = 0; i = j + 1; continue; }
      const j = chunk.indexOf(62, i), stop = j < 0 ? n : j;
      tag = grow(tag, tl + stop - i);
      tag.set(chunk.subarray(i, stop), tl); tl += stop - i;
      if (j < 0) return;
      i = j + 1;
      if (tl >= 3 && tag[0] === 33 && tag[1] === 45 && tag[2] === 45 && !(tl >= 5 && tag[tl - 1] === 45 && tag[tl - 2] === 45)) { tl = 3; continue; }          /* a > inside a comment */
      inside = false;
      handle();
    }
  };
}
async function read3mf(b, lim, tick) {
  const parts = zipEntries(b).filter((e) => /\.model$/i.test(e.name));
  if (!parts.length) fail('broken', { format: '3mf', detail: 'no-model' });
  const S = { objects: new Map(), items: [], units: {}, raw: 0, lim }, total = parts.reduce((s, e) => s + e.size, 0) || 1;
  let seen = 0;
  for (const e of parts) {
    const feed = modelScanner(e.name, S);
    let crc = 0xffffffff;
    for await (const chunk of zipChunks(b, e)) {
      seen += chunk.length;
      if (seen > lim.inflated) fail('too-large', { format: '3mf', bytes: seen, limit: lim.inflated, unpacked: true });
      for (let i = 0; i < chunk.length; i++) crc = CRC[(crc ^ chunk[i]) & 255] ^ (crc >>> 8);
      feed(chunk); tick(Math.min(1, seen / total) * 0.9);
    }
    /* a damaged file can unpack without complaint and lose half its triangles: the ZIP's own checksum tells */
    if (((crc ^ 0xffffffff) >>> 0) !== e.crc) fail('broken', { format: '3mf', detail: 'checksum' });
  }
  /* what is built: the build items, or every object nobody uses as a component */
  let roots = S.items.filter((it) => S.objects.has(it.key));
  if (!roots.length) {
    for (const o of S.objects.values()) for (const p of o.parts) { const c = S.objects.get(p.key); if (c) c.used = true; }
    roots = [...S.objects].filter(([, o]) => !o.used && o.type !== 'support' && o.type !== 'other').map(([key]) => ({ key, m: null }));
  }
  const size = (o, depth) => {
    if (depth > 24) fail('broken', { format: '3mf', detail: 'recursion' });
    let n = o.nt;
    for (const p of o.parts) { const c = S.objects.get(p.key); if (c) n += size(c, depth + 1); if (n > lim.triangles) break; }
    return n;
  };
  let count = 0;
  for (const r of roots) { count += size(S.objects.get(r.key), 0); if (count > lim.triangles) fail('too-many-triangles', { format: '3mf', triangles: count, limit: lim.triangles, atLeast: count }); }
  const out = new Float32Array(count * 9);
  let o = 0;
  const emit = (obj, m) => {
    const v = obj.verts, t = obj.tris, nv = obj.nv;
    for (let k = 0; k < obj.nt * 3; k++, o += 3) {
      const i = t[k];
      if (i >= nv) { out[o] = NaN; continue; }
      const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
      if (m) { out[o] = x * m[0] + y * m[3] + z * m[6] + m[9]; out[o + 1] = x * m[1] + y * m[4] + z * m[7] + m[10]; out[o + 2] = x * m[2] + y * m[5] + z * m[8] + m[11]; }
      else { out[o] = x; out[o + 1] = y; out[o + 2] = z; }
    }
    for (const p of obj.parts) { const c = S.objects.get(p.key); if (c) emit(c, mul(p.m, m)); }
  };
  for (const r of roots) emit(S.objects.get(r.key), r.m);
  const root = (S.items[0] && S.items[0].path) || parts[0].name, unit = UNIT_3MF[S.units[root] || 'millimeter'] || 'mm';
  return { positions: out, count, unit };
}

/* bytes to loose triangles, in the file's own numbers */
export async function read(input, opt = {}) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input), given = opt.limits || {};
  const lim = { bytes: given.bytes || LIMITS.bytes, triangles: given.triangles || LIMITS.triangles };
  lim.inflated = given.inflated || lim.bytes * 8;
  if (b.length > lim.bytes) fail('too-large', { bytes: b.length, limit: lim.bytes });
  const kind = sniff(b, opt.name), tick = opt.onProgress || (() => {});
  if (!kind.readable) fail('unsupported', { format: kind.format });
  const soup = kind.format === '3mf' ? await read3mf(b, lim, tick) : kind.format === 'obj' ? readObj(b, lim, tick) : kind.variant === 'binary' ? readStlBinary(b, lim) : readStlAscii(b, lim, tick);
  soup.format = kind.format; soup.variant = kind.variant; soup.bytes = b.length;
  if (!soup.count) fail('empty', { format: kind.format });
  tick(1);
  return soup;
}

/* ---------- one vertex per place ---------- */
/* Corners closer than a hundred-thousandth of the part's size are one vertex. The loose triangles are overwritten as it goes. */
function weld(pos, count, tick) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0, n = count * 9; i < n; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x - x !== 0 || y - y !== 0 || z - z !== 0) continue;
    if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z;
  }
  if (!(hi[0] >= lo[0])) return { T: 0, degenerate: 0, nonFinite: count };
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, eps = diag * 1e-5, inv = 1 / (8 * eps), x0 = lo[0], y0 = lo[1], z0 = lo[2];
  let size = 1024; while (size < count) size *= 2;
  const head = new Int32Array(size).fill(-1), mask = size - 1, idx = new Uint32Array(count * 3), nrm = new Float32Array(count * 3), area = new Float32Array(count);
  let next = new Int32Array(Math.max(1024, count)), V = 0, T = 0, degenerate = 0, nonFinite = 0;
  const seek = (x, y, z, cx, cy, cz) => {
    for (let k = head[(Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & mask]; k >= 0; k = next[k]) {
      const j = k * 3, dx = pos[j] - x, dy = pos[j + 1] - y, dz = pos[j + 2] - z;
      if (dx <= eps && dx >= -eps && dy <= eps && dy >= -eps && dz <= eps && dz >= -eps) return k;
    }
    return -1;
  };
  const find = (x, y, z) => {
    const fx = (x - x0) * inv, fy = (y - y0) * inv, fz = (z - z0) * inv, cx = Math.floor(fx), cy = Math.floor(fy), cz = Math.floor(fz);
    let k = seek(x, y, z, cx, cy, cz);
    if (k >= 0) return k;
    /* near a wall of its cell the twin may sit in the cell next door */
    const sx = fx - cx < 0.125 ? -1 : fx - cx > 0.875 ? 1 : 0, sy = fy - cy < 0.125 ? -1 : fy - cy > 0.875 ? 1 : 0, sz = fz - cz < 0.125 ? -1 : fz - cz > 0.875 ? 1 : 0;
    if (sx || sy || sz) for (let m = 1; m < 8; m++) {
      const ax = m & 1 ? sx : 0, ay = m & 2 ? sy : 0, az = m & 4 ? sz : 0;
      if ((m & 1 && !sx) || (m & 2 && !sy) || (m & 4 && !sz)) continue;
      k = seek(x, y, z, cx + ax, cy + ay, cz + az);
      if (k >= 0) return k;
    }
    k = V++;
    if (k >= next.length) next = grow(next, k + 1);
    const h = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & mask, j = k * 3;
    next[k] = head[h]; head[h] = k;
    pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
    return k;
  };
  const least = diag * diag * 1e-12;
  for (let t = 0; t < count; t++) {
    const o = t * 9, ax = pos[o], ay = pos[o + 1], az = pos[o + 2], bx = pos[o + 3], by = pos[o + 4], bz = pos[o + 5], cx = pos[o + 6], cy = pos[o + 7], cz = pos[o + 8];
    const sum = ax + ay + az + bx + by + bz + cx + cy + cz;
    if (sum - sum !== 0) { nonFinite++; continue; }
    const a = find(ax, ay, az), b = find(bx, by, bz), c = find(cx, cy, cz);
    if (a === b || b === c || c === a) { degenerate++; continue; }
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!(l > least)) { degenerate++; continue; }
    const k = T * 3;
    idx[k] = a; idx[k + 1] = b; idx[k + 2] = c; nrm[k] = nx / l; nrm[k + 1] = ny / l; nrm[k + 2] = nz / l; area[T++] = l / 2;
    if (!(t & 65535)) tick(t / count);
  }
  if (degenerate) {          /* corners that only a skipped triangle used are not part of the shape */
    const to = new Int32Array(V).fill(-1);
    let n = 0;
    for (let h = 0; h < T * 3; h++) { const k = idx[h]; if (to[k] < 0) { to[k] = n; if (n !== k) { pos[n * 3] = pos[k * 3]; pos[n * 3 + 1] = pos[k * 3 + 1]; pos[n * 3 + 2] = pos[k * 3 + 2]; } n++; } idx[h] = to[k]; }
    V = n;
  }
  return { T, V, v: pos.slice(0, V * 3), idx: T === count ? idx : idx.slice(0, T * 3), nrm: T === count ? nrm : nrm.slice(0, T * 3), area: T === count ? area : area.slice(0, T), degenerate, nonFinite, min: lo, max: hi, diag, eps };
}

/* ---------- which triangle lies across each edge ---------- */
/* nb[3t + k]: the triangle across the edge from corner k to corner k + 1; -1 where the surface ends; -2 where more than two triangles meet */
function link(M) {
  const { idx, T, V } = M, H = 3 * T, start = new Uint32Array(V + 2);
  for (let t = 0; t < H; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    start[(a < b ? a : b) + 2]++; start[(b < c ? b : c) + 2]++; start[(c < a ? c : a) + 2]++;
  }
  for (let i = 2; i < V + 2; i++) start[i] += start[i - 1];
  const he = new Uint32Array(H), nb = new Int32Array(H).fill(-1);
  for (let h = 0; h < H; h++) { const t = h - h % 3, a = idx[h], b = idx[t + (h - t + 1) % 3]; he[start[(a < b ? a : b) + 1]++] = h; }
  const far = (h) => { const t = h - h % 3, a = idx[h], b = idx[t + (h - t + 1) % 3]; return a > b ? a : b; };
  let open = 0;
  const many = [], group = [];
  const tie = (n) => {
    if (n === 1) open++;
    else if (n === 2) { nb[group[0]] = (group[1] / 3) | 0; nb[group[1]] = (group[0] / 3) | 0; }
    else { for (let i = 0; i < n; i++) nb[group[i]] = -2; many.push(group.slice(0, n)); }
  };
  for (let v = 0; v < V; v++) {
    const s = start[v], e = start[v + 1];
    if (e - s > 32) {          /* a hub, such as the middle of a fan: sort its edges once */
      const part = Array.from(he.subarray(s, e)).sort((p, q) => far(p) - far(q));
      for (let i = 0; i < part.length;) { let j = i, n = 0; const f = far(part[i]); while (j < part.length && far(part[j]) === f) group[n++] = part[j++]; tie(n); i = j; }
      continue;
    }
    for (let i = s; i < e; i++) {
      const h = he[i];
      if (h === 4294967295) continue;
      const f = far(h);
      let n = 1; group[0] = h;
      for (let j = i + 1; j < e; j++) { const g = he[j]; if (g !== 4294967295 && far(g) === f) { group[n++] = g; he[j] = 4294967295; } }
      tie(n);
    }
  }
  M.nb = nb; M.openEdges = open; M.many = many;
}

/* ---------- shells, and which way each one faces ---------- */
/* triangles joined edge to edge are one shell and are wound the same way round; flip[t] says whether the file had it the other way */
function shells(M) {
  const { T, idx, nb, area } = M, comp = new Int32Array(T).fill(-1), flip = new Uint8Array(T), queue = new Int32Array(T);
  const size = [], areaC = [], openC = [], minority = [], sheet = [], v = M.v;
  let clash = 0;
  for (let s = 0; s < T; s++) {
    if (comp[s] >= 0) continue;
    const c = size.length;
    let headq = 0, tail = 0, A = 0, F = 0, O = 0, R = 0;
    queue[tail++] = s; comp[s] = c;
    while (headq < tail) {
      const t = queue[headq++], f = flip[t], t3 = t * 3;
      A += area[t]; if (f) F += area[t];
      for (let k = 0; k < 3; k++) {
        const u = nb[t3 + k];
        const a = idx[t3 + k], b = idx[t3 + (k + 1) % 3], u3 = u * 3;
        if (u < 0) { if (u === -1) { O++; R += Math.hypot(v[a * 3] - v[b * 3], v[a * 3 + 1] - v[b * 3 + 1], v[a * 3 + 2] - v[b * 3 + 2]); } continue; }
        const same = (idx[u3] === a && idx[u3 + 1] === b) || (idx[u3 + 1] === a && idx[u3 + 2] === b) || (idx[u3 + 2] === a && idx[u3] === b);
        const want = f ^ (same ? 1 : 0);
        if (comp[u] < 0) { comp[u] = c; flip[u] = want; queue[tail++] = u; } else if (flip[u] !== want) clash++;
      }
    }
    /* keep the winding most of the shell has in the file */
    if (F > A / 2) { for (let i = 0; i < tail; i++) flip[queue[i]] ^= 1; F = A - F; }
    size.push(tail); areaC.push(A); openC.push(O); minority.push(F);
    sheet.push(R * R > 0.25 * A);          /* a long rim for its area: a loose sheet, not a solid with a pinhole */
  }
  M.comp = comp; M.flip = flip; M.shell = { size, area: areaC, open: openC, minority, sheet, clash: clash >> 1 };
}

/* ---------- a grid of filled cells, for asking what can be seen from outside ---------- */
/* Every cell a triangle passes through is filled, so a line cannot slip between two cells of a closed surface. */
function voxelise(M, tick) {
  const { v, idx, T, min, max } = M, s = [max[0] - min[0], max[1] - min[1], max[2] - min[2]], big = Math.max(s[0], s[1], s[2]) || 1;
  const h = Math.max(big / 640, Math.cbrt(s[0] * s[1] * s[2] / 4.8e7)), pad = 3, inv = 1 / h;
  const n = [Math.ceil(s[0] * inv) + 2 * pad + 1, Math.ceil(s[1] * inv) + 2 * pad + 1, Math.ceil(s[2] * inv) + 2 * pad + 1];
  const o = [min[0] - pad * h, min[1] - pad * h, min[2] - pad * h], stride = [1, n[0], n[0] * n[1]];
  const bits = new Uint32Array(((n[0] * n[1] * n[2]) >>> 5) + 1), P = new Float64Array(9), N = [0, 0, 0];
  for (let t = 0; t < T; t++) {
    for (let k = 0; k < 3; k++) { const j = idx[t * 3 + k] * 3; P[k * 3] = (v[j] - o[0]) * inv; P[k * 3 + 1] = (v[j + 1] - o[1]) * inv; P[k * 3 + 2] = (v[j + 2] - o[2]) * inv; }
    const x0 = Math.floor(Math.min(P[0], P[3], P[6])), x1 = Math.floor(Math.max(P[0], P[3], P[6])), y0 = Math.floor(Math.min(P[1], P[4], P[7])), y1 = Math.floor(Math.max(P[1], P[4], P[7])), z0 = Math.floor(Math.min(P[2], P[5], P[8])), z1 = Math.floor(Math.max(P[2], P[5], P[8]));
    if (x0 === x1 && y0 === y1 && z0 === z1) { const i = x0 + y0 * stride[1] + z0 * stride[2]; bits[i >>> 5] |= 1 << (i & 31); continue; }
    const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], wx = P[6] - P[0], wy = P[7] - P[1], wz = P[8] - P[2];
    N[0] = uy * wz - uz * wy; N[1] = uz * wx - ux * wz; N[2] = ux * wy - uy * wx;
    const d = Math.abs(N[0]) >= Math.abs(N[1]) && Math.abs(N[0]) >= Math.abs(N[2]) ? 0 : Math.abs(N[1]) >= Math.abs(N[2]) ? 1 : 2, a = (d + 1) % 3, b = (d + 2) % 3;
    if (N[d] === 0) continue;
    /* seen along its steepest axis the triangle covers some columns; each column is filled over the heights the plane takes in it */
    const sg = N[d] > 0 ? 1 : -1, ga = -N[a] / N[d], gb = -N[b] / N[d], sa = stride[a], sb = stride[b], sd = stride[d];
    const a0 = Math.floor(Math.min(P[a], P[3 + a], P[6 + a])), a1 = Math.floor(Math.max(P[a], P[3 + a], P[6 + a])), b0 = Math.floor(Math.min(P[b], P[3 + b], P[6 + b])), b1 = Math.floor(Math.max(P[b], P[3 + b], P[6 + b]));
    const dlo = Math.min(P[d], P[3 + d], P[6 + d]), dhi = Math.max(P[d], P[3 + d], P[6 + d]);
    const e0a = -(P[3 + b] - P[b]) * sg, e0b = (P[3 + a] - P[a]) * sg, e0c = -(e0a * P[a] + e0b * P[b]);
    const e1a = -(P[6 + b] - P[3 + b]) * sg, e1b = (P[6 + a] - P[3 + a]) * sg, e1c = -(e1a * P[3 + a] + e1b * P[3 + b]);
    const e2a = -(P[b] - P[6 + b]) * sg, e2b = (P[a] - P[6 + a]) * sg, e2c = -(e2a * P[6 + a] + e2b * P[6 + b]);
    const o0 = (e0a > 0 ? e0a : 0) + (e0b > 0 ? e0b : 0) + e0c, o1 = (e1a > 0 ? e1a : 0) + (e1b > 0 ? e1b : 0) + e1c, o2 = (e2a > 0 ? e2a : 0) + (e2b > 0 ? e2b : 0) + e2c;
    const base = P[d] - ga * P[a] - gb * P[b], up = (ga > 0 ? ga : 0) + (gb > 0 ? gb : 0), down = (ga < 0 ? ga : 0) + (gb < 0 ? gb : 0);
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
      if (e0a * i + e0b * j + o0 < 0 || e1a * i + e1b * j + o1 < 0 || e2a * i + e2b * j + o2 < 0) continue;
      const mid = base + ga * i + gb * j, lo = mid + down, hi = mid + up;
      const k0 = Math.floor(lo > dlo ? lo : dlo), k1 = Math.floor(hi < dhi ? hi : dhi);
      for (let k = k0, at = i * sa + j * sb + k0 * sd; k <= k1; k++, at += sd) bits[at >>> 5] |= 1 << (at & 31);
    }
    if (!(t & 131071)) tick(t / T);
  }
  M.grid = { bits, nx: n[0], ny: n[1], nz: n[2], ox: o[0], oy: o[1], oz: o[2], inv, h };
}
/* does a line from this cell reach the outside of the grid without meeting a filled cell */
function escapes(G, x, y, z, dx, dy, dz) {
  const bits = G.bits, nx = G.nx, ny = G.ny, nz = G.nz, sxy = nx * ny;
  let ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) return true;
  let i = ix + iy * nx + iz * sxy;
  if (bits[i >>> 5] >>> (i & 31) & 1) return false;
  const stx = dx > 0 ? 1 : -1, sty = dy > 0 ? 1 : -1, stz = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity, tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity, tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tx = dx > 0 ? (ix + 1 - x) * tdx : dx < 0 ? (x - ix) * tdx : Infinity, ty = dy > 0 ? (iy + 1 - y) * tdy : dy < 0 ? (y - iy) * tdy : Infinity, tz = dz > 0 ? (iz + 1 - z) * tdz : dz < 0 ? (z - iz) * tdz : Infinity;
  for (;;) {
    if (tx < ty && tx < tz) { ix += stx; if (ix < 0 || ix >= nx) return true; tx += tdx; i += stx; }
    else if (ty < tz) { iy += sty; if (iy < 0 || iy >= ny) return true; ty += tdy; i += sty * nx; }
    else { iz += stz; if (iz < 0 || iz >= nz) return true; tz += tdz; i += stz * sxy; }
    if (bits[i >>> 5] >>> (i & 31) & 1) return false;
  }
}
/* directions spread evenly over the sphere, always the same ones */
const DIRS = (() => { const n = 64, d = new Float64Array(n * 3); for (let i = 0; i < n; i++) { const z = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - z * z), a = i * 2.399963229728653; d[i * 3] = r * Math.cos(a); d[i * 3 + 1] = r * Math.sin(a); d[i * 3 + 2] = z; } return d; })();
/* Is this place on the surface seen from outside, from the side its normal points to? The look starts 1.8 cells off the
   surface, clear of the cells the surface itself fills, so a slot narrower than about four cells counts as hidden. */
const LIFT = 1.8;
function visible(G, px, py, pz, nx, ny, nz) {
  const x = (px - G.ox) * G.inv + nx * LIFT, y = (py - G.oy) * G.inv + ny * LIFT, z = (pz - G.oz) * G.inv + nz * LIFT;
  if (escapes(G, x, y, z, nx, ny, nz)) return true;
  for (let k = 0; k < DIRS.length; k += 3) {
    const dx = DIRS[k], dy = DIRS[k + 1], dz = DIRS[k + 2];
    if (dx * nx + dy * ny + dz * nz > 0.2 && escapes(G, x, y, z, dx, dy, dz)) return true;
  }
  return false;
}

/* a line from p along a fixed slanted direction: how many triangles of the list does it cross */
function crossings(M, list, px, py, pz) {
  const { v, idx } = M, dx = 0.5377, dy = 0.3411, dz = 0.7709;
  let hits = 0;
  for (let i = 0; i < list.length; i++) {
    const t = list[i] * 3, a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const e1x = v[b] - v[a], e1y = v[b + 1] - v[a + 1], e1z = v[b + 2] - v[a + 2], e2x = v[c] - v[a], e2y = v[c + 1] - v[a + 1], e2z = v[c + 2] - v[a + 2];
    const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
    if (det > -1e-30 && det < 1e-30) continue;
    const f = 1 / det, sx = px - v[a], sy = py - v[a + 1], sz = pz - v[a + 2], u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = f * (dx * qx + dy * qy + dz * qz);
    if (w < 0 || u + w > 1) continue;
    if (f * (e2x * qx + e2y * qy + e2z * qz) > 0) hits++;
  }
  return hits;
}

/* Outward normals whatever the file says, then volume. A closed shell seen from outside faces the way that gives it a positive volume.
   An open one faces the side it is seen from. A shell nobody can see keeps the file's sense, so a cavity stays a cavity. */
function orient(M) {
  const { T, v, idx, nb, nrm, area, comp, flip, grid } = M, S = M.shell, C = S.size.length;
  const mid = [(M.min[0] + M.max[0]) / 2, (M.min[1] + M.max[1]) / 2, (M.min[2] + M.max[2]) / 2];
  const vol = new Float64Array(C), mx = new Float64Array(C), my = new Float64Array(C), mz = new Float64Array(C), front = new Int32Array(C), back = new Int32Array(C), seen = new Int32Array(C);
  const per = C <= 2000 ? 24 : C <= 20000 ? 6 : 2, tiny = C > 50000 ? M.total * 1e-5 : 0;
  for (let t = 0; t < T; t++) {
    const c = comp[t], a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3, sg = flip[t] ? -1 : 1;
    const ax = v[a] - mid[0], ay = v[a + 1] - mid[1], az = v[a + 2] - mid[2], bx = v[b] - mid[0], by = v[b + 1] - mid[1], bz = v[b + 2] - mid[2], cx = v[d] - mid[0], cy = v[d + 1] - mid[1], cz = v[d + 2] - mid[2];
    const six = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) * sg;
    vol[c] += six; mx[c] += six * (ax + bx + cx); my[c] += six * (ay + by + cy); mz[c] += six * (az + bz + cz);
    if (seen[c]++ % Math.max(1, (S.size[c] / per) | 0) || S.area[c] < tiny) continue;
    const px = (ax + bx + cx) / 3 + mid[0], py = (ay + by + cy) / 3 + mid[1], pz = (az + bz + cz) / 3 + mid[2], nx = nrm[t * 3] * sg, ny = nrm[t * 3 + 1] * sg, nz = nrm[t * 3 + 2] * sg;
    if (visible(grid, px, py, pz, nx, ny, nz)) front[c]++;
    if (visible(grid, px, py, pz, -nx, -ny, -nz)) back[c]++;
  }
  const turn = new Uint8Array(C), hidden = new Uint8Array(C);
  let shown = 0, turned = 0;
  for (let c = 0; c < C; c++) {
    if (!front[c] && !back[c]) { hidden[c] = S.area[c] >= tiny ? 1 : 0; continue; }
    turn[c] = S.open[c] === 0 ? (vol[c] < 0 ? 1 : 0) : (back[c] > front[c] ? 1 : 0);
    shown += S.area[c]; if (turn[c]) turned += S.area[c];
  }
  const inverted = turned > shown / 2;          /* the whole file is inside out */
  for (let c = 0; c < C; c++) if (hidden[c] && inverted) turn[c] = 1;
  /* an edge where four or more triangles meet is sound when as many run one way as the other */
  let loose = 0;
  for (const g of M.many) {
    let s = 0;
    for (const h of g) { const t = h - h % 3, a = idx[h], b = idx[t + (h - t + 1) % 3]; s += (a < b ? 1 : -1) * (flip[t / 3] ^ turn[comp[t / 3]] ? -1 : 1); }
    loose += Math.abs(s);
  }
  let changed = 0;
  for (let t = 0; t < T; t++) {
    if (!(flip[t] ^ turn[comp[t]])) continue;
    const k = t * 3, i = idx[k + 1], n = nb[k];
    idx[k + 1] = idx[k + 2]; idx[k + 2] = i; nb[k] = nb[k + 2]; nb[k + 2] = n;
    nrm[k] = -nrm[k]; nrm[k + 1] = -nrm[k + 1]; nrm[k + 2] = -nrm[k + 2];
    changed++;
  }
  let mixed = 0;
  for (let c = 0; c < C; c++) { if (turn[c]) { vol[c] = -vol[c]; mx[c] = -mx[c]; my[c] = -my[c]; mz[c] = -mz[c]; } if (S.minority[c] > S.area[c] * 1e-9) mixed++; }
  M.openEdges += loose + S.clash;
  M.closed = M.openEdges === 0;
  M.winding = { changed, inverted, mixed: mixed > 0 || S.clash > 0 };
  M.shells = C;
  delete M.flip; delete M.many;

  /* volume: shells that hold material, less the cavities inside them */
  M.volume = null; M.centre = null; M.overlap = null;
  if (!M.closed) return;
  const order = []; for (let c = 0; c < C; c++) order.push(c);
  order.sort((p, q) => Math.abs(vol[q]) - Math.abs(vol[p]));
  const top = order.slice(0, 24), lists = new Map(top.map((c) => [c, []])), box = new Map(top.map((c) => [c, [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]]));
  for (let t = 0; t < T; t++) {
    const l = lists.get(comp[t]); if (!l) continue;
    l.push(t);
    const bb = box.get(comp[t]);
    for (let k = 0; k < 3; k++) { const j = idx[t * 3 + k] * 3; for (let a = 0; a < 3; a++) { if (v[j + a] < bb[a]) bb[a] = v[j + a]; if (v[j + a] > bb[3 + a]) bb[3 + a] = v[j + a]; } }
  }
  let budget = 12e6, known = top.length === C, overlap = false;
  const within = new Map(top.map((c) => [c, []])), probe = M.diag * 2e-4;
  for (const a of top) for (const b of top) {
    if (a === b) continue;
    const A = box.get(a), B = box.get(b), la = lists.get(a), lb = lists.get(b);
    if (A[0] > B[3] || A[3] < B[0] || A[1] > B[4] || A[4] < B[1] || A[2] > B[5] || A[5] < B[2]) continue;
    const n = Math.min(12, la.length);
    if (n * lb.length > budget) { known = false; continue; }
    budget -= n * lb.length;
    let inside = 0;
    for (let i = 0; i < n; i++) {
      /* a point just under the skin of a, so that two solids that only touch do not count */
      const t = la[Math.floor(i * la.length / n)], k = t * 3, p = idx[k] * 3, q = idx[k + 1] * 3, r = idx[k + 2] * 3;
      const px = (v[p] + v[q] + v[r]) / 3 - nrm[k] * probe * Math.sign(vol[a] || 1), py = (v[p + 1] + v[q + 1] + v[r + 1]) / 3 - nrm[k + 1] * probe * Math.sign(vol[a] || 1), pz = (v[p + 2] + v[q + 2] + v[r + 2]) / 3 - nrm[k + 2] * probe * Math.sign(vol[a] || 1);
      if (crossings(M, lb, px, py, pz) & 1) inside++;
    }
    if (inside === n) within.get(a).push(b); else if (inside) overlap = true;
  }
  let V6 = 0, X = 0, Y = 0, Z = 0;
  for (let c = 0; c < C; c++) {
    const holds = within.get(c);
    let depth = 0;
    if (holds) for (const b of holds) depth += vol[b] > 0 ? 1 : -1;
    /* material inside material adds nothing; a cavity counts only where there is material round it */
    if (vol[c] > 0 ? depth > 0 : depth !== 1) { if (vol[c] > 0) overlap = true; continue; }
    V6 += vol[c]; X += mx[c]; Y += my[c]; Z += mz[c];
  }
  if (!(V6 > 0)) return;
  M.volume = V6 / 6;
  M.centre = [X / (4 * V6) + mid[0], Y / (4 * V6) + mid[1], Z / (4 * V6) + mid[2]];
  M.overlap = overlap ? true : known ? false : null;
}

/* ---------- flat faces ---------- */
/* Triangles in one plane, joined or not, are one face: a mount face stays one face when holes, pockets and ribs cut it up. */
function flats(M) {
  const { T, v, idx, nb, nrm, area, comp } = M, mark = new Int32Array(T).fill(-1), queue = new Int32Array(T);
  const cosA = Math.cos(2.5 * RAD), tol = M.diag * 1e-4, least = M.total * 2e-4, fair = M.total / T * 0.5, patches = [];
  for (let pass = 0; pass < 2; pass++) for (let s = 0; s < T; s++) {
    if (mark[s] !== -1 || (!pass && area[s] < fair)) continue;          /* start from triangles of a fair size: slivers have poor normals */
    const nx = nrm[s * 3], ny = nrm[s * 3 + 1], nz = nrm[s * 3 + 2], j0 = idx[s * 3] * 3, d = nx * v[j0] + ny * v[j0 + 1] + nz * v[j0 + 2], id = patches.length;
    let head = 0, tail = 0, A = 0;
    queue[tail++] = s; mark[s] = id;
    while (head < tail) {
      const t = queue[head++], t3 = t * 3;
      A += area[t];
      for (let k = 0; k < 3; k++) {
        const u = nb[t3 + k];
        if (u < 0 || mark[u] !== -1 || nrm[u * 3] * nx + nrm[u * 3 + 1] * ny + nrm[u * 3 + 2] * nz < cosA) continue;
        let ok = true;
        for (let c = 0; c < 3 && ok; c++) { const j = idx[u * 3 + c] * 3, e = nx * v[j] + ny * v[j + 1] + nz * v[j + 2] - d; ok = e <= tol && e >= -tol; }
        if (ok) { mark[u] = id; queue[tail++] = u; }
      }
    }
    if (A < least) for (let i = 0; i < tail; i++) mark[queue[i]] = -2; else patches.push({ id, A, n: [0, 0, 0], c: [0, 0, 0] });
  }
  /* A facet of a cylinder or a fillet is flat as well, but it is not a face: it has a smooth neighbour of its own size on two sides. */
  const cosC = Math.cos(34 * RAD), pairs = new Set(), np = patches.length;
  for (let t = 0; t < T; t++) {
    if (mark[t] < 0) continue;
    const p = patches[mark[t]], a = area[t], k = t * 3, i = idx[k] * 3, j = idx[k + 1] * 3, l = idx[k + 2] * 3;
    for (let c = 0; c < 3; c++) {
      p.n[c] += nrm[k + c] * a; p.c[c] += (v[i + c] + v[j + c] + v[l + c]) * a / 3;
      const u = nb[k + c], q = u < 0 ? -1 : mark[u];
      if (q >= 0 && q !== p.id && nrm[u * 3] * nrm[k] + nrm[u * 3 + 1] * nrm[k + 1] + nrm[u * 3 + 2] * nrm[k + 2] > cosC) pairs.add(p.id * np + q);
    }
  }
  for (const key of pairs) { const p = Math.floor(key / np), q = key - p * np; if (patches[q].A >= 0.4 * patches[p].A) patches[p].smooth = (patches[p].smooth || 0) + 1; }
  const faces = [], into = new Int32Array(patches.length).fill(-1);
  for (const p of patches.filter((q) => !(q.smooth >= 2)).sort((a, b) => b.A - a.A).slice(0, 800)) {
    const l = Math.hypot(p.n[0], p.n[1], p.n[2]) || 1, n = [p.n[0] / l, p.n[1] / l, p.n[2] / l], c = [p.c[0] / p.A, p.c[1] / p.A, p.c[2] / p.A];
    let f = faces.findIndex((g) => g.n[0] * n[0] + g.n[1] * n[1] + g.n[2] * n[2] > cosA && Math.abs(g.n[0] * (c[0] - g.c[0]) + g.n[1] * (c[1] - g.c[1]) + g.n[2] * (c[2] - g.c[2])) <= 2 * tol);
    if (f < 0) { if (faces.length >= 64) continue; f = faces.length; faces.push({ area: 0, n, c }); }
    into[p.id] = f;
  }
  const faceOf = new Int16Array(T).fill(-1);
  for (const f of faces) { f.area = 0; f.sn = [0, 0, 0]; f.sc = [0, 0, 0]; f.loose = 0; f.count = 0; f.at = 0; f.seen = false; }
  for (let t = 0; t < T; t++) {
    const f = mark[t] >= 0 ? into[mark[t]] : -1;
    if (f < 0) continue;
    faceOf[t] = f;
    const F = faces[f], a = area[t], k = t * 3, i = idx[k] * 3, j = idx[k + 1] * 3, l = idx[k + 2] * 3;
    F.area += a; F.count++; if (M.shell.sheet[comp[t]]) F.loose += a;
    for (let c = 0; c < 3; c++) { F.sn[c] += nrm[k + c] * a; F.sc[c] += (v[i + c] + v[j + c] + v[l + c]) * a / 3; }
  }
  /* largest first; the numbering the page sees is this order */
  const rank = faces.map((f, i) => i).sort((a, b) => faces[b].area - faces[a].area), renum = new Int16Array(faces.length);
  rank.forEach((old, i) => { renum[old] = i; });
  for (let t = 0; t < T; t++) if (faceOf[t] >= 0) faceOf[t] = renum[faceOf[t]];
  const out = rank.map((i) => faces[i]);
  for (const F of out) {
    const l = Math.hypot(F.sn[0], F.sn[1], F.sn[2]) || 1;
    F.n = [F.sn[0] / l, F.sn[1] / l, F.sn[2] / l]; F.c = [F.sc[0] / F.area, F.sc[1] / F.area, F.sc[2] / F.area];
    F.sheet = F.loose > F.area / 2;
    const [e1, e2] = basis(F.n);
    F.e1 = e1; F.e2 = e2; F.xx = F.xy = F.yy = 0; F.edges = []; F.hist = new Float32Array(270); F.rim = 0;
    delete F.sn; delete F.sc; delete F.loose;
  }
  /* each face's own long and short direction, and its outline */
  for (let t = 0; t < T; t++) {
    const f = faceOf[t]; if (f < 0) continue;
    const F = out[f], a = area[t] / 3;
    /* can the face be seen from outside at all: asked at a dozen of its triangles */
    if (!F.seen && F.at++ % Math.max(1, (F.count / 12) | 0) === 0) {
      const p = idx[t * 3] * 3, q = idx[t * 3 + 1] * 3, r = idx[t * 3 + 2] * 3;
      F.seen = visible(M.grid, (v[p] + v[q] + v[r]) / 3, (v[p + 1] + v[q + 1] + v[r + 1]) / 3, (v[p + 2] + v[q + 2] + v[r + 2]) / 3, nrm[t * 3], nrm[t * 3 + 1], nrm[t * 3 + 2]);
    }
    const P = [0, 0, 0], Q = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const j = idx[t * 3 + k] * 3, x = v[j] - F.c[0], y = v[j + 1] - F.c[1], z = v[j + 2] - F.c[2];
      P[k] = x * F.e1[0] + y * F.e1[1] + z * F.e1[2]; Q[k] = x * F.e2[0] + y * F.e2[1] + z * F.e2[2];
    }
    for (let k = 0; k < 3; k++) {
      /* the three edge middles weigh a triangle exactly, so two triangles of a rectangle give the rectangle's own axes */
      const l = (k + 1) % 3, p = (P[k] + P[l]) / 2, q = (Q[k] + Q[l]) / 2;
      F.xx += a * p * p; F.xy += a * p * q; F.yy += a * q * q;
      const u = nb[t * 3 + k];
      if (u >= 0 && faceOf[u] === f) continue;
      if (f < 16) F.edges.push(idx[t * 3 + k], idx[t * 3 + l]);
      /* which way the straight sides of the face run, counted in whole degrees, a side and its square neighbour together */
      const dp = P[l] - P[k], dq = Q[l] - Q[k], len = Math.hypot(dp, dq), a4 = 4 * Math.atan2(dq, dp), bin = Math.min(89, Math.floor((((a4 / (2 * Math.PI)) % 1) + 1) % 1 * 90));
      F.hist[bin] += len; F.hist[90 + bin] += len * Math.cos(a4); F.hist[180 + bin] += len * Math.sin(a4); F.rim += len;
    }
  }
  for (const F of out) {
    let th = 0.5 * Math.atan2(2 * F.xy, F.xx - F.yy);
    /* straight sides say more than the spread does: a square has no longer direction, and holes pull the spread about */
    let top = 0, at = 0;
    for (let b = 0; b < 90; b++) { const sum = F.hist[b] + F.hist[(b + 1) % 90] + F.hist[(b + 89) % 90]; if (sum > top) { top = sum; at = b; } }
    if (top > 0.3 * F.rim) {
      const hc = F.hist[90 + at] + F.hist[90 + (at + 1) % 90] + F.hist[90 + (at + 89) % 90], hs = F.hist[180 + at] + F.hist[180 + (at + 1) % 90] + F.hist[180 + (at + 89) % 90];
      const side = Math.atan2(hs, hc) / 4, turns = Math.round((th - side) / (Math.PI / 2));
      th = side + turns * Math.PI / 2;
    }
    const c = Math.cos(th), s = Math.sin(th);
    F.u = [c * F.e1[0] + s * F.e2[0], c * F.e1[1] + s * F.e2[1], c * F.e1[2] + s * F.e2[2]];
    F.w = cross(F.n, F.u);
    F.box = [Infinity, Infinity, -Infinity, -Infinity];
  }
  for (let t = 0; t < T; t++) {
    const f = faceOf[t]; if (f < 0) continue;
    const F = out[f], bb = F.box;
    for (let k = 0; k < 3; k++) {
      const j = idx[t * 3 + k] * 3, x = v[j] - F.c[0], y = v[j + 1] - F.c[1], z = v[j + 2] - F.c[2], p = x * F.u[0] + y * F.u[1] + z * F.u[2], q = x * F.w[0] + y * F.w[1] + z * F.w[2];
      if (p < bb[0]) bb[0] = p; if (q < bb[1]) bb[1] = q; if (p > bb[2]) bb[2] = p; if (q > bb[3]) bb[3] = q;
    }
  }
  out.forEach((F, i) => {
    const bb = F.box, du = bb[2] - bb[0], dw = bb[3] - bb[1], mu = (bb[0] + bb[2]) / 2, mw = (bb[1] + bb[3]) / 2;
    F.mid = [F.c[0] + mu * F.u[0] + mw * F.w[0], F.c[1] + mu * F.u[1] + mw * F.w[1], F.c[2] + mu * F.u[2] + mw * F.w[2]];          /* middle of the face's own rectangle */
    outline(M, F);
    if (dw > du) { const u = F.u; F.u = F.w; F.w = [-u[0], -u[1], -u[2]]; }
    F.index = i; F.long = Math.max(du, dw); F.short = Math.min(du, dw);
    F.fill = F.long * F.short > 0 ? Math.min(1, F.area / (F.long * F.short)) : 0;
    delete F.e1; delete F.e2; delete F.xx; delete F.xy; delete F.yy; delete F.box; delete F.edges; delete F.count; delete F.at; delete F.hist; delete F.rim;
  });
  M.faceOf = faceOf; M.faces = out;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/* two directions square to n, taken from the file axis that is least along n, so the same file always gives the same ones */
function basis(n) {
  const k = Math.abs(n[0]) <= Math.abs(n[1]) && Math.abs(n[0]) <= Math.abs(n[2]) ? 0 : Math.abs(n[1]) <= Math.abs(n[2]) ? 1 : 2, a = [0, 0, 0];
  a[k] = 1;
  const d = n[k], e = [a[0] - d * n[0], a[1] - d * n[1], a[2] - d * n[2]], l = Math.hypot(e[0], e[1], e[2]);
  const e1 = [e[0] / l, e[1] / l, e[2] / l];
  return [e1, cross(n, e1)];
}
/* the rings of a face's outline: is the outside round, which rings are round holes, do the holes stand on a circle */
function outline(M, F) {
  const v = M.v, E = F.edges, parent = new Map();
  F.round = false; F.holes = 0; F.circle = null;
  if (!E || !E.length || E.length > 400000) return;
  const root = (a) => { let r = a; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(a) !== r) { const n = parent.get(a); parent.set(a, r); a = n; } return r; };
  for (let i = 0; i < E.length; i++) if (!parent.has(E[i])) parent.set(E[i], E[i]);
  for (let i = 0; i < E.length; i += 2) { const a = root(E[i]), b = root(E[i + 1]); if (a !== b) parent.set(a, b); }
  const rings = new Map();
  for (const a of parent.keys()) {
    const r = root(a), j = a * 3, x = v[j] - F.c[0], y = v[j + 1] - F.c[1], z = v[j + 2] - F.c[2], p = x * F.u[0] + y * F.u[1] + z * F.u[2], q = x * F.w[0] + y * F.w[1] + z * F.w[2];
    let g = rings.get(r); if (!g) rings.set(r, g = { pts: [] });
    g.pts.push(p, q);
  }
  const list = [];
  for (const g of rings.values()) {
    const n = g.pts.length / 2; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { const p = g.pts[i * 2], q = g.pts[i * 2 + 1]; if (p < x0) x0 = p; if (p > x1) x1 = p; if (q < y0) y0 = q; if (q > y1) y1 = q; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let s = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const r = Math.hypot(g.pts[i * 2] - cx, g.pts[i * 2 + 1] - cy); s += r; s2 += r * r; }
    const mean = s / n, dev = Math.sqrt(Math.max(0, s2 / n - mean * mean));
    list.push({ n, cx, cy, d: 2 * mean, size: (x1 - x0) * (y1 - y0), round: n >= 8 && mean > 0 && dev / mean < 0.06 });
  }
  list.sort((a, b) => b.size - a.size);
  F.round = list[0].round;
  const holes = list.slice(1).filter((g) => g.round);
  F.holes = holes.length;
  /* three or more equal holes at one distance from their middle: a bolt circle */
  let best = null;
  for (const h of holes) {
    const same = holes.filter((g) => Math.abs(g.d - h.d) <= 0.12 * h.d);
    if (same.length < 3 || (best && same.length <= best.length)) continue;
    const cx = same.reduce((s, g) => s + g.cx, 0) / same.length, cy = same.reduce((s, g) => s + g.cy, 0) / same.length, rs = same.map((g) => Math.hypot(g.cx - cx, g.cy - cy)), mean = rs.reduce((s, r) => s + r, 0) / rs.length;
    if (mean > h.d * 0.75 && Math.max(...rs) - Math.min(...rs) <= 0.1 * mean) best = Object.assign(same, { cx, cy, mean, d: h.d });
  }
  if (best) F.circle = { holes: best.length, diameter: 2 * best.mean, hole: best.d, at: [F.c[0] + best.cx * F.u[0] + best.cy * F.w[0], F.c[1] + best.cx * F.u[1] + best.cy * F.w[1], F.c[2] + best.cx * F.u[2] + best.cy * F.w[2]] };
}

/* loose triangles to a model: everything that does not depend on the unit or the mount. The loose triangles are used up. */
export function build(soup, opt = {}) {
  const tick = opt.onProgress || (() => {});
  const W = weld(soup.positions, soup.count, (f) => tick(f * 0.4, 'weld'));
  const skipped = W.degenerate + W.nonFinite + (soup.badFaces || 0);
  if (!W.T) fail('empty', { format: soup.format, skipped });
  const M = { format: soup.format, variant: soup.variant, bytes: soup.bytes, unit: soup.unit || null, T: W.T, V: W.V, v: W.v, idx: W.idx, nrm: W.nrm, area: W.area, total: 0,
    skipped, flatAbove: opt.flatAbove || 400000, cache: {} };
  for (let t = 0; t < M.T; t++) M.total += W.area[t];
  /* bounds of what is kept, and the middle of all vertices: a place that is inside the outline from any side */
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], mean = [0, 0, 0];
  for (let i = 0; i < M.V * 3; i += 3) for (let c = 0; c < 3; c++) { const x = M.v[i + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; mean[c] += x; }
  M.min = lo; M.max = hi; M.mean = mean.map((x) => x / M.V); M.diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  tick(0.4, 'edges'); link(M);
  tick(0.52, 'shells'); shells(M);
  tick(0.6, 'voxels'); voxelise(M, (f) => tick(0.6 + f * 0.2, 'voxels'));
  tick(0.8, 'winding'); orient(M);
  tick(0.9, 'faces'); flats(M);
  tick(1, 'faces');
  return M;
}
export async function load(input, opt = {}) {
  const tick = opt.onProgress || (() => {});
  const soup = await read(input, Object.assign({}, opt, { onProgress: (f) => tick(f * 0.3, 'read') }));
  return build(soup, Object.assign({}, opt, { onProgress: (f, s) => tick(0.3 + f * 0.7, s) }));
}

/* ---------- unit ---------- */
const metres = (unit) => (typeof unit === 'number' && unit > 0 ? unit : UNITS[unit] || fail('bad-request', { detail: 'unit' }));
/* A 3MF file says its unit. STL and OBJ do not, so the size decides: a tool for a 60 mm mount is some centimetres to some decimetres long.
   Between 2 and 20 the numbers are far more often inches than centimetres, but nothing in the file can prove it: sure is false. */
export function proposeUnit(M) {
  const D = Math.max(M.max[0] - M.min[0], M.max[1] - M.min[1], M.max[2] - M.min[2]);
  const longest = { mm: D, cm: D * 10, m: D * 1000, in: D * 25.4 };          /* the longest side in millimetres under each reading */
  if (M.unit) return { unit: M.unit, sure: true, from: 'file', longest };
  let unit = 'mm', sure = D <= 600;
  if (D < 2) { unit = 'm'; sure = D >= 0.02; } else if (D < 20) { unit = 'in'; sure = false; }
  return { unit, sure, from: 'size', longest };
}

/* ---------- mount face ---------- */
const AXES = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
function weights(M) {          /* the share of the surface that belongs to each vertex */
  if (M.cache.w) return M.cache.w;
  const w = new Float32Array(M.V), { idx, area, T } = M;
  for (let t = 0; t < T; t++) { const a = area[t] / 3; w[idx[t * 3]] += a; w[idx[t * 3 + 1]] += a; w[idx[t * 3 + 2]] += a; }
  return (M.cache.w = w);
}
/* the whole tool against a plane through o with outward normal n: how far it reaches away from the plane, how far sideways,
   how much of the surface lies behind the plane and how far behind */
function against(M, n, o, tol) {
  const { v, V } = M, w = weights(M);
  let depth = 0, side = 0, behind = 0, blocked = 0;
  for (let k = 0, i = 0; k < V; k++, i += 3) {
    const x = v[i] - o[0], y = v[i + 1] - o[1], z = v[i + 2] - o[2], s = x * n[0] + y * n[1] + z * n[2], r = x * x + y * y + z * z - s * s;
    if (-s > depth) depth = -s; if (r > side) side = r; if (s > tol) { behind += w[k]; if (s > 12 * tol) blocked += w[k]; }
  }
  return { depth, side: Math.sqrt(side), behind: behind / M.total, blocked: blocked / M.total };
}
function mountPlane(M, mount) {
  if (mount && mount.axis) {
    const n = AXES[String(mount.axis).toLowerCase()];
    if (!n) fail('bad-request', { detail: 'mount' });
    const o = [(M.min[0] + M.max[0]) / 2, (M.min[1] + M.max[1]) / 2, (M.min[2] + M.max[2]) / 2], k = n.findIndex((c) => c !== 0);
    o[k] = n[k] > 0 ? M.max[k] : M.min[k];
    return { n, o, face: -1 };
  }
  let f = mount && Number.isInteger(mount.face) ? mount.face : -1;
  if (mount && Number.isInteger(mount.triangle)) {
    const t = mount.triangle;
    if (t < 0 || t >= M.T) fail('bad-request', { detail: 'mount' });
    f = M.faceOf[t];
    if (f < 0) {          /* a click on a curved place: the plane of that one triangle */
      const k = t * 3, a = M.idx[k] * 3, b = M.idx[k + 1] * 3, c = M.idx[k + 2] * 3, v = M.v;
      return { n: [M.nrm[k], M.nrm[k + 1], M.nrm[k + 2]], o: [(v[a] + v[b] + v[c]) / 3, (v[a + 1] + v[b + 1] + v[c + 1]) / 3, (v[a + 2] + v[b + 2] + v[c + 2]) / 3], face: -1 };
    }
  }
  const F = M.faces[f];
  if (!F) fail('bad-request', { detail: 'mount' });
  return { n: F.n, o: F.circle ? F.circle.at : F.mid, face: f };
}
/* Flat faces ranked by how likely a person bolts that one to a round 60 mm module. What counts, in this order of weight:
   nothing of the tool lies behind it; it carries a bolt circle; it is near 60 mm across and mostly solid; the tool hangs
   under it more than it sticks out sideways; it is round; it is part of a solid and not a loose sheet. */
export function proposeMount(M, unit) {
  const mm = metres(unit || proposeUnit(M).unit) * 1000, key = 'mount' + mm;
  if (M.cache[key]) return M.cache[key];
  const list = [];
  for (const F of M.faces.slice(0, 12)) {
    if (!F.seen) continue;          /* a face inside the tool is not bolted to anything */
    const o = F.circle ? F.circle.at : F.mid, g = against(M, F.n, o, 0.5 / mm);
    const L = F.long * mm, W = F.short * mm, q = Math.log(Math.sqrt(L * W) / 60), D = g.depth * mm, R = g.side * mm;
    /* a spigot or pins a few millimetres proud of the face go into the module and cost little; anything 6 mm behind it is in the way */
    let score = (g.blocked <= 0.005 ? 1 : g.blocked <= 0.02 ? 0.7 : g.blocked <= 0.1 ? 0.2 : 0.03) * (1 - Math.min(0.3, g.behind));
    score *= 0.35 + 0.65 * Math.exp(-q * q / 1.28);
    if (W < 3 || F.area * mm * mm < 20) score *= 0.1;
    score *= Math.min(1, F.fill / 0.5);
    score *= (D + 30) / (D + 30 + Math.max(0, R - 30));
    if (W >= 45 && F.fill >= 0.5) score *= 1.25;
    if (F.circle) score *= 1.5;
    if (F.round) score *= 1.15;
    if (F.sheet) score *= 0.85;
    /* many designers draw the tool with the mount at the origin of the file */
    const d = dot(F.n, F.c), off = dot(F.n, F.mid);
    if (Math.abs(d) <= 0.05 / mm && Math.sqrt(Math.max(0, dot(F.mid, F.mid) - off * off)) <= F.short / 2) score *= 1.15;
    list.push({ mount: { face: F.index }, score, behind: g.behind, blocked: g.blocked, depth: g.depth });
  }
  list.sort((a, b) => b.score - a.score || a.mount.face - b.mount.face);
  /* no flat face that the tool hangs under: the long way of the file, from the end nearer the file's origin */
  if (!list.length || list[0].blocked > 0.02) {
    const s = [M.max[0] - M.min[0], M.max[1] - M.min[1], M.max[2] - M.min[2]], k = s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2;
    list.unshift({ mount: { axis: (Math.abs(M.max[k]) < Math.abs(M.min[k]) ? '+' : '-') + 'xyz'[k] }, score: 0, behind: 0, depth: s[k] });
  }
  return (M.cache[key] = list);
}

/* ---------- the outline of the tool seen along the mount axis ---------- */
function chain(pts) {          /* pts: [u, w, ...]; the convex outline, anticlockwise */
  const n = pts.length / 2, order = new Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((a, b) => pts[a * 2] - pts[b * 2] || pts[a * 2 + 1] - pts[b * 2 + 1]);
  const out = [], turn = (a, b, c) => (pts[b * 2] - pts[a * 2]) * (pts[c * 2 + 1] - pts[a * 2 + 1]) - (pts[b * 2 + 1] - pts[a * 2 + 1]) * (pts[c * 2] - pts[a * 2]);
  for (let i = 0; i < n; i++) { while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], order[i]) <= 0) out.pop(); out.push(order[i]); }
  for (let i = n - 2, low = out.length + 1; i >= 0; i--) { while (out.length >= low && turn(out[out.length - 2], out[out.length - 1], order[i]) <= 0) out.pop(); out.push(order[i]); }
  out.pop();
  const H = new Float64Array(out.length * 2);
  out.forEach((k, i) => { H[i * 2] = pts[k * 2]; H[i * 2 + 1] = pts[k * 2 + 1]; });
  return H;
}
const SECTORS = 1024;
const sector = (u, w) => { const a = Math.abs(u) + Math.abs(w); if (a === 0) return 0; const t = w / a, q = u < 0 ? 2 - t : w < 0 ? 4 + t : t; return Math.min(SECTORS - 1, (q * (SECTORS / 4)) | 0); };
/* Convex outline of every vertex laid on the plane of e1 and e2, about the middle of the vertices. Sorting a million points is too slow for a
   click, so: the farthest vertex in each of 1,024 directions, then whatever still lies outside that outline, until nothing does. */
function hull(M, e1, e2) {
  const { v, V, mean } = M, cu = dot(mean, e1), cw = dot(mean, e2);
  if (V <= 3000) {
    const pts = new Float64Array(V * 2);
    for (let k = 0, i = 0; k < V; k++, i += 3) { pts[k * 2] = v[i] * e1[0] + v[i + 1] * e1[1] + v[i + 2] * e1[2] - cu; pts[k * 2 + 1] = v[i] * e2[0] + v[i + 1] * e2[1] + v[i + 2] * e2[2] - cw; }
    return chain(pts);
  }
  const far = new Float64Array(SECTORS).fill(-1), who = new Int32Array(SECTORS).fill(-1);
  for (let k = 0, i = 0; k < V; k++, i += 3) {
    const u = v[i] * e1[0] + v[i + 1] * e1[1] + v[i + 2] * e1[2] - cu, w = v[i] * e2[0] + v[i + 1] * e2[1] + v[i + 2] * e2[2] - cw, r = u * u + w * w, s = sector(u, w);
    if (r > far[s]) { far[s] = r; who[s] = k; }
  }
  let pts = [], reach = 0;
  const add = (k) => { const i = k * 3; pts.push(v[i] * e1[0] + v[i + 1] * e1[1] + v[i + 2] * e1[2] - cu, v[i] * e2[0] + v[i + 1] * e2[1] + v[i + 2] * e2[2] - cw); };
  for (let s = 0; s < SECTORS; s++) if (who[s] >= 0) { add(who[s]); if (far[s] > reach) reach = far[s]; }
  let H = chain(pts);
  const tol = 2e-6 * Math.sqrt(reach), first = new Int32Array(SECTORS), last = new Int32Array(SECTORS), inner = new Float64Array(SECTORS);
  for (let pass = 0; pass < 8 && H.length >= 6; pass++) {
    const n = H.length / 2, ex = new Float64Array(n), ey = new Float64Array(n), ec = new Float64Array(n);
    first.fill(-1); inner.fill(Infinity);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = H[j * 2] - H[i * 2], dy = H[j * 2 + 1] - H[i * 2 + 1], l = Math.hypot(dx, dy) || 1;
      ex[i] = dy / l; ey[i] = -dx / l; ec[i] = ex[i] * H[i * 2] + ey[i] * H[i * 2 + 1];
      const sa = sector(H[i * 2], H[i * 2 + 1]), sb = sector(H[j * 2], H[j * 2 + 1]), c2 = ec[i] > 0 ? ec[i] * ec[i] : 0;
      for (let s = sa; ; s = (s + 1) % SECTORS) { if (first[s] < 0) first[s] = i; last[s] = i; if (c2 < inner[s]) inner[s] = c2; if (s === sb) break; }
    }
    who.fill(-1); far.fill(tol);
    let found = 0;
    for (let k = 0, i = 0; k < V; k++, i += 3) {
      const u = v[i] * e1[0] + v[i + 1] * e1[1] + v[i + 2] * e1[2] - cu, w = v[i] * e2[0] + v[i + 1] * e2[1] + v[i + 2] * e2[2] - cw, s = sector(u, w);
      if (u * u + w * w <= inner[s] || first[s] < 0) continue;
      let out = -Infinity;
      for (let e = first[s]; ; e = (e + 1) % n) { const d = ex[e] * u + ey[e] * w - ec[e]; if (d > out) out = d; if (e === last[s]) break; }
      if (out > far[s]) { far[s] = out; if (who[s] < 0) found++; who[s] = k; }
    }
    if (!found) break;
    pts = Array.from(H);
    for (let s = 0; s < SECTORS; s++) if (who[s] >= 0) add(who[s]);
    H = chain(pts);
  }
  return H;
}
/* Which way x points in the mount plane. The tightest rectangle round the outline, unless the file's own axes or the tool's own
   flat sides give one that is as tight: then the frame lines up with real edges and not with a rounded corner. */
function footprint(M, z, e1, e2) {
  const H = hull(M, e1, e2), n = H.length / 2;
  const box = (c, s) => {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < n; i++) { const p = H[i * 2] * c + H[i * 2 + 1] * s, q = H[i * 2 + 1] * c - H[i * 2] * s; if (p < a0) a0 = p; if (p > a1) a1 = p; if (q < b0) b0 = q; if (q > b1) b1 = q; }
    return [a1 - a0, b1 - b0];
  };
  let best = [1, 0], least = Infinity;
  for (let i = 0, step = Math.max(1, Math.ceil(n / 720)); i < n; i += step) {
    const j = (i + 1) % n, dx = H[j * 2] - H[i * 2], dy = H[j * 2 + 1] - H[i * 2 + 1], l = Math.hypot(dx, dy);
    if (!(l > 0)) continue;
    const b = box(dx / l, dy / l);
    if (b[0] * b[1] < least) { least = b[0] * b[1]; best = [dx / l, dy / l]; }
  }
  const fits = (d, slack) => { const b = box(d[0], d[1]); return b[0] * b[1] <= least * slack; };
  let pick = null;
  for (let k = 0; k < 3 && !pick; k++) {
    const c = e1[k], s = e2[k], l = Math.hypot(c, s);
    if (l > 0.9 && fits([c / l, s / l], 1.01)) pick = [c / l, s / l];
  }
  if (!pick) {
    const groups = [];
    for (const F of M.faces) {
      if (Math.abs(dot(F.n, z)) > 0.2) continue;
      let a = Math.atan2(dot(F.n, e2), dot(F.n, e1)) % (Math.PI / 2); if (a < 0) a += Math.PI / 2;
      const g = groups.find((h) => Math.min(Math.abs(h.a - a), Math.PI / 2 - Math.abs(h.a - a)) < 0.5 * RAD);
      if (g) g.w += F.area; else groups.push({ a, w: F.area });
    }
    groups.sort((p, q) => q.w - p.w);
    for (const g of groups) { const d = [Math.cos(g.a), Math.sin(g.a)]; if (fits(d, 1.25)) { pick = d; break; } }
  }
  if (!pick) {          /* no flat side: the direction the surface is spread out along, if it is clearly longer one way */
    const { v, V, mean } = M, w = weights(M), cu = dot(mean, e1), cw = dot(mean, e2);
    let xx = 0, xy = 0, yy = 0;
    for (let k = 0, i = 0; k < V; k++, i += 3) { const p = v[i] * e1[0] + v[i + 1] * e1[1] + v[i + 2] * e1[2] - cu, q = v[i] * e2[0] + v[i + 1] * e2[1] + v[i + 2] * e2[2] - cw, a = w[k]; xx += a * p * p; xy += a * p * q; yy += a * q * q; }
    const a = 0.5 * Math.atan2(2 * xy, xx - yy), d = [Math.cos(a), Math.sin(a)], root = Math.hypot(xx - yy, 2 * xy);
    if (root > 0.05 * (xx + yy) && fits(d, 1.15)) pick = d;
  }
  if (!pick) pick = best;
  const b = box(pick[0], pick[1]);
  return b[1] > b[0] * 1.001 ? [-pick[1], pick[0]] : pick;
}

/* ---------- the tool frame ---------- */
/* mount: { face: i } one of the flat faces, { triangle: t } what was clicked, { axis: '-z' } that end of the file. quarter: turns of 90 degrees about z. */
export function place(M, opt = {}) {
  const unit = opt.unit || proposeUnit(M).unit, s = metres(unit), mount = opt.mount || proposeMount(M, unit)[0].mount, plane = mountPlane(M, mount), o = plane.o;
  const z = [-plane.n[0], -plane.n[1], -plane.n[2]], [e1, e2] = basis(z), d = footprint(M, z, e1, e2);
  let x = [d[0] * e1[0] + d[1] * e2[0], d[0] * e1[1] + d[1] * e2[1], d[0] * e1[2] + d[1] * e2[2]];
  const k = Math.abs(x[0]) >= Math.abs(x[1]) && Math.abs(x[0]) >= Math.abs(x[2]) ? 0 : Math.abs(x[1]) >= Math.abs(x[2]) ? 1 : 2;
  if (x[k] < 0) x = [-x[0], -x[1], -x[2]];          /* of the two ways along the long side, the one that agrees with the file's axis */
  let y = cross(z, x);
  const quarter = ((opt.quarter | 0) % 4 + 4) % 4;
  for (let q = 0; q < quarter; q++) { const t = x; x = y; y = [-t[0], -t[1], -t[2]]; }
  const { v, V } = M, w = weights(M), tv = new Float32Array(V * 3), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const tx = -s * dot(x, o), ty = -s * dot(y, o), tz = -s * dot(z, o), xx = s * x[0], xy = s * x[1], xz = s * x[2], yx = s * y[0], yy = s * y[1], yz = s * y[2], zx = s * z[0], zy = s * z[1], zz = s * z[2];
  let behind = 0;
  for (let i = 0, j = 0; j < V; j++, i += 3) {
    const a = v[i], b = v[i + 1], c = v[i + 2], p = xx * a + xy * b + xz * c + tx, q = yx * a + yy * b + yz * c + ty, r = zx * a + zy * b + zz * c + tz;
    tv[i] = p; tv[i + 1] = q; tv[i + 2] = r;
    if (p < lo[0]) lo[0] = p; if (p > hi[0]) hi[0] = p; if (q < lo[1]) lo[1] = q; if (q > hi[1]) hi[1] = q; if (r < lo[2]) lo[2] = r; if (r > hi[2]) hi[2] = r;
    if (r < -0.0005) behind += w[j];
  }
  const matrix = [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, tx, ty, tz, 1];          /* column by column, as three.js Matrix4.fromArray takes it */
  return { unit, metres: s, mount: plane.face >= 0 ? { face: plane.face } : mount, face: plane.face, quarter, x, y, z, origin: o.slice(), matrix, tv,
    bounds: [lo, hi], size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], behind: behind / M.total };
}
const toTool = (P, p) => { const m = P.matrix; return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; };
const turn = (P, n) => [dot(P.x, n), dot(P.y, n), dot(P.z, n)];

/* the flat faces as the page lists them: metres, tool frame, largest first */
export function faces(M, P) {
  const s = P.metres;
  return M.faces.slice(0, 12).map((F) => {
    const k = Math.abs(F.n[0]) >= Math.abs(F.n[1]) && Math.abs(F.n[0]) >= Math.abs(F.n[2]) ? 0 : Math.abs(F.n[1]) >= Math.abs(F.n[2]) ? 1 : 2;
    return { index: F.index, area: F.area * s * s, centre: toTool(P, F.mid), normal: turn(P, F.n), size: [F.long * s, F.short * s], facing: Math.abs(F.n[k]) > 0.9 ? (F.n[k] > 0 ? '+' : '-') + 'XYZ'[k] : null,
      round: F.round, holes: F.holes, circle: F.circle ? { holes: F.circle.holes, diameter: F.circle.diameter * s, hole: F.circle.hole * s } : null };
  });
}

/* ---------- triangles for the screen ---------- */
/* normals that are smooth over a curved surface and sharp where two faces meet at more than 34 degrees, as on the site's own tools */
function crease(M) {
  if (M.cache.crease) return M.cache.crease;
  const { T, V, idx, nrm, area } = M, cos = Math.cos(34 * RAD), start = new Uint32Array(V + 2), list = new Uint32Array(T * 3), out = new Float32Array(T * 9);
  for (let h = 0; h < T * 3; h++) start[idx[h] + 2]++;
  for (let i = 2; i < V + 2; i++) start[i] += start[i - 1];
  for (let h = 0; h < T * 3; h++) list[start[idx[h] + 1]++] = (h / 3) | 0;
  for (let t = 0; t < T; t++) {
    const nx = nrm[t * 3], ny = nrm[t * 3 + 1], nz = nrm[t * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const p = idx[t * 3 + k], s = start[p], e = start[p + 1], o = t * 9 + k * 3;
      let x = 0, y = 0, z = 0;
      if (e - s <= 96) for (let i = s; i < e; i++) { const u = list[i] * 3; if (nrm[u] * nx + nrm[u + 1] * ny + nrm[u + 2] * nz > cos) { const a = area[list[i]]; x += nrm[u] * a; y += nrm[u + 1] * a; z += nrm[u + 2] * a; } }
      const l = Math.sqrt(x * x + y * y + z * z);
      if (l > 0) { out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l; } else { out[o] = nx; out[o + 1] = ny; out[o + 2] = nz; }
    }
  }
  return (M.cache.crease = out);
}
/* positions and normals, three corners per triangle, in the tool frame. Triangle i here is triangle i everywhere else in this file.
   Above model.flatAbove triangles the normals are flat: at that density the eye cannot tell, and it saves a pass and 9 floats per triangle of memory. */
export function display(M, P) {
  const { T, idx, nrm } = M, tv = P.tv, positions = new Float32Array(T * 9), normals = new Float32Array(T * 9), flat = T > M.flatAbove, x = P.x, y = P.y, z = P.z;
  for (let h = 0, o = 0; h < T * 3; h++, o += 3) { const i = idx[h] * 3; positions[o] = tv[i]; positions[o + 1] = tv[i + 1]; positions[o + 2] = tv[i + 2]; }
  if (flat) {
    for (let t = 0, o = 0; t < T; t++) {
      const a = nrm[t * 3], b = nrm[t * 3 + 1], c = nrm[t * 3 + 2], p = x[0] * a + x[1] * b + x[2] * c, q = y[0] * a + y[1] * b + y[2] * c, r = z[0] * a + z[1] * b + z[2] * c;
      for (let k = 0; k < 3; k++, o += 3) { normals[o] = p; normals[o + 1] = q; normals[o + 2] = r; }
    }
  } else {
    const cr = crease(M);
    for (let o = 0; o < T * 9; o += 3) { const a = cr[o], b = cr[o + 1], c = cr[o + 2]; normals[o] = x[0] * a + x[1] * b + x[2] * c; normals[o + 1] = y[0] * a + y[1] * b + y[2] * c; normals[o + 2] = z[0] * a + z[1] * b + z[2] * c; }
  }
  return { positions, normals, faceOf: M.faceOf.slice(), triangles: T, flat };
}

/* ---------- working part ---------- */
/* pick: nothing (the far end of the tool), { face: i }, { triangle: t, at: [x, y, z] } what was clicked, { kind: 'point', at },
   or { kind: 'edge', from, to }; positions in metres in the tool frame. Answer: kind plane, edge or point, at, and size where it has one. */
export function working(M, P, pick) {
  const { tv } = P, { idx, faceOf, T, V } = M, top = P.bounds[1][2], len = P.size[2];
  const kindOf = (a, b) => { const L = Math.max(a, b), S = Math.min(a, b); return L < 0.006 ? 'point' : S < 0.004 && L >= 4 * S ? 'edge' : 'plane'; };
  const fromFace = (f) => {
    const F = M.faces[f], n = turn(P, F.n), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], level = Math.abs(n[2]) > 0.94;
    for (let t = 0; t < T; t++) if (faceOf[t] === f) for (let k = 0; k < 3; k++) { const i = idx[t * 3 + k] * 3; for (let c = 0; c < 3; c++) { if (tv[i + c] < lo[c]) lo[c] = tv[i + c]; if (tv[i + c] > hi[c]) hi[c] = tv[i + c]; } }
    /* a face square to the tool's axis is measured along the tool's x and y, any other along its own long and short side */
    const size = level ? [hi[0] - lo[0], hi[1] - lo[1]] : [F.long * P.metres, F.short * P.metres], kind = kindOf(size[0], size[1]);
    const w = { kind, at: level ? [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] : toTool(P, F.mid), face: f, normal: n };
    if (kind === 'plane') w.size = size;
    if (kind === 'edge') { w.size = [Math.max(size[0], size[1]), 0.002]; w.along = level ? (size[0] >= size[1] ? [1, 0, 0] : [0, 1, 0]) : turn(P, F.u); }
    return w;
  };
  if (pick && Number.isInteger(pick.face)) { if (!M.faces[pick.face]) fail('bad-request', { detail: 'working' }); return fromFace(pick.face); }
  if (pick && Number.isInteger(pick.triangle)) {
    const t = pick.triangle;
    if (t < 0 || t >= T) fail('bad-request', { detail: 'working' });
    if (faceOf[t] >= 0) return fromFace(faceOf[t]);
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    return { kind: 'point', at: Array.isArray(pick.at) ? pick.at.slice(0, 3) : [(tv[a] + tv[b] + tv[c]) / 3, (tv[a + 1] + tv[b + 1] + tv[c + 1]) / 3, (tv[a + 2] + tv[b + 2] + tv[c + 2]) / 3], triangle: t };
  }
  if (pick && pick.kind === 'point' && Array.isArray(pick.at)) return { kind: 'point', at: pick.at.slice(0, 3) };
  if (pick && pick.kind === 'edge' && Array.isArray(pick.from) && Array.isArray(pick.to)) {
    const a = pick.from, b = pick.to, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-9;
    return { kind: 'edge', at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], size: [l, 0.002], along: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l] };
  }
  /* nothing picked: a flat face at the far end that looks away from the arm, else whatever reaches farthest */
  let best = -1;
  const cos = Math.cos(20 * RAD), reach = Math.max(0.001, 0.01 * len);
  for (const F of M.faces) if (F.seen && turn(P, F.n)[2] >= cos && top - toTool(P, F.c)[2] <= reach && (best < 0 || F.area > M.faces[best].area)) best = F.index;
  if (best >= 0) return Object.assign(fromFace(best), { auto: true });
  const band = Math.max(0.0005, 0.005 * len), tip = 2e-5 + 1e-5 * len, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  let sx = 0, sy = 0, n = 0;
  for (let i = 0; i < V * 3; i += 3) {
    const z = tv[i + 2];
    if (z < top - band) continue;
    if (tv[i] < lo[0]) lo[0] = tv[i]; if (tv[i] > hi[0]) hi[0] = tv[i]; if (tv[i + 1] < lo[1]) lo[1] = tv[i + 1]; if (tv[i + 1] > hi[1]) hi[1] = tv[i + 1];
    if (z >= top - tip) { sx += tv[i]; sy += tv[i + 1]; n++; }
  }
  const dx = hi[0] - lo[0], dy = hi[1] - lo[1], L = Math.max(dx, dy), S = Math.min(dx, dy);
  if (L >= 0.01 && S <= L / 4) return { kind: 'edge', at: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, top], size: [L, 0.002], along: dx >= dy ? [1, 0, 0] : [0, 1, 0], auto: true };
  return { kind: 'point', at: [sx / n, sy / n, top], auto: true };
}

/* ---------- points on the outside surface ---------- */
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/* n places spread over the whole surface by area, in file numbers. The same file gives the same places: the seed comes from the mesh. */
function candidates(M, n) {
  const old = M.cache.cand;
  if (old && old.n >= n) return old;
  const { T, v, idx, nrm, area } = M, smooth = T <= M.flatAbove ? crease(M) : null;
  let cum = M.cache.cum;
  if (!cum) { cum = M.cache.cum = new Float64Array(T); let a = 0; for (let t = 0; t < T; t++) { a += area[t]; cum[t] = a; } }
  const bitsOf = new Uint32Array(v.buffer, v.byteOffset, Math.min(v.length, 64));
  let seed = T ^ Math.imul(M.V, 0x9e3779b1);
  for (let i = 0; i < bitsOf.length; i++) seed = Math.imul(seed ^ bitsOf[i], 0x01000193);
  const rnd = mulberry(seed), total = cum[T - 1], pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tri = new Int32Array(n), vis = new Int8Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const r = rnd() * total, su = Math.sqrt(rnd()), w = rnd();
    let lo = 0, hi = T - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    const a = idx[lo * 3] * 3, b = idx[lo * 3 + 1] * 3, c = idx[lo * 3 + 2] * 3, ka = 1 - su, kb = su * (1 - w), kc = su * w, o = i * 3;
    pos[o] = v[a] * ka + v[b] * kb + v[c] * kc; pos[o + 1] = v[a + 1] * ka + v[b + 1] * kb + v[c + 1] * kc; pos[o + 2] = v[a + 2] * ka + v[b + 2] * kb + v[c + 2] * kc;
    tri[i] = lo;
    let x = nrm[lo * 3], y = nrm[lo * 3 + 1], z = nrm[lo * 3 + 2];
    if (smooth) {
      const s = lo * 9, p = smooth[s] * ka + smooth[s + 3] * kb + smooth[s + 6] * kc, q = smooth[s + 1] * ka + smooth[s + 4] * kb + smooth[s + 7] * kc, u = smooth[s + 2] * ka + smooth[s + 5] * kb + smooth[s + 8] * kc, l = Math.sqrt(p * p + q * q + u * u);
      if (l > 1e-6) { x = p / l; y = q / l; z = u / l; }
    }
    nor[o] = x; nor[o + 1] = y; nor[o + 2] = z;
  }
  if (old) vis.set(old.vis);          /* the first places are the same ones as before */
  return (M.cache.cand = { n, pos, nor, tri, vis });
}
/* About `count` of the candidates, none closer to another than r, none on a hidden surface. r is found by trying.
   Whether a place can be seen is only asked for places that would otherwise be kept, and is remembered. */
function sample(M, count, skip) {
  const key = 'pts' + count + ':' + skip;
  if (M.cache[key]) return M.cache[key];
  const { faceOf, nrm, grid, min } = M;
  let hs = 1024; while (hs < count * 4) hs *= 2;
  const head = new Int32Array(hs), mask = hs - 1;
  let best = null;
  for (const times of [16, 32, 64]) {
    const C = candidates(M, count * times), { n, pos, nor, tri, vis } = C, next = new Int32Array(n);
    let open = 0; for (let i = 0; i < n; i++) if (skip < 0 || faceOf[tri[i]] !== skip) open++;
    const run = (r) => {
      const inv = 1 / r, r2 = r * r, keep = [];
      head.fill(-1);
      for (let i = 0; i < n; i++) {
        if (vis[i] === 0 || (skip >= 0 && faceOf[tri[i]] === skip)) continue;
        const o = i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2], gx = Math.floor((x - min[0]) * inv), gy = Math.floor((y - min[1]) * inv), gz = Math.floor((z - min[2]) * inv);
        let ok = true;
        for (let dz = -1; dz <= 1 && ok; dz++) for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1 && ok; dx++) {
          for (let j = head[(Math.imul(gx + dx, 73856093) ^ Math.imul(gy + dy, 19349663) ^ Math.imul(gz + dz, 83492791)) & mask]; j >= 0; j = next[j]) {
            const q = j * 3, ex = pos[q] - x, ey = pos[q + 1] - y, ez = pos[q + 2] - z;
            /* the two sides of a thin plate may both keep their points */
            if (ex * ex + ey * ey + ez * ez < r2 && nor[q] * nor[o] + nor[q + 1] * nor[o + 1] + nor[q + 2] * nor[o + 2] > -0.2) { ok = false; break; }
          }
        }
        if (!ok) continue;
        if (vis[i] < 0) { const t = tri[i] * 3; vis[i] = visible(grid, x, y, z, nrm[t], nrm[t + 1], nrm[t + 2]) ? 1 : 0; }
        if (!vis[i]) continue;
        const h = (Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663) ^ Math.imul(gz, 83492791)) & mask;
        next[i] = head[h]; head[h] = i; keep.push(i);
      }
      return keep;
    };
    let r = 0.8 * Math.sqrt(M.total * open / n / count);
    best = null;
    for (let it = 0; it < 9; it++) {
      const keep = run(r);
      if (!best || Math.abs(keep.length - count) < Math.abs(best.ids.length - count)) best = { ids: keep, r };
      if (Math.abs(keep.length - count) <= count * 0.01) break;
      r *= keep.length ? Math.sqrt(keep.length / count) : 0.5;
    }
    let shown = 0, asked = 0;
    for (let i = 0; i < n; i++) if (vis[i] >= 0) { asked++; shown += vis[i]; }
    /* with most of the surface hidden there are too few places left to choose from: take more */
    if (best.ids.length >= count * 0.97 && (shown * open / Math.max(asked, 1) >= count * 6 || shown >= count * 6)) break;
  }
  return (M.cache[key] = { ids: Int32Array.from(best.ids), r: best.r });
}
/* the points in the tool frame, from the mount outward. flags: 1 where a point is on the working part.
   Points on the mount face itself are left out, as in the site's own files: that face lies against the base. */
export function points(M, P, work, opt = {}) {
  const count = opt.count || 5000, S = sample(M, count, opt.keepMount ? -1 : P.face), C = M.cache.cand, n = S.ids.length, m = P.matrix, s = P.metres;
  const order = new Array(n), zs = new Float32Array(n);
  for (let i = 0; i < n; i++) { const o = S.ids[i] * 3; zs[i] = m[2] * C.pos[o] + m[6] * C.pos[o + 1] + m[10] * C.pos[o + 2] + m[14]; order[i] = i; }
  order.sort((a, b) => zs[a] - zs[b] || a - b);
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), flags = new Uint8Array(n), near = Math.max(0.003, 1.2 * S.r * s);
  const w = work || { kind: 'none' }, at = w.at || [0, 0, 0], half = w.kind === 'edge' && w.along ? w.size[0] / 2 : 0, al = w.along || [0, 0, 0];
  let marked = 0;
  for (let i = 0; i < n; i++) {
    const k = S.ids[order[i]], o = k * 3, x = C.pos[o], y = C.pos[o + 1], z = C.pos[o + 2], a = C.nor[o], b = C.nor[o + 1], c = C.nor[o + 2], j = i * 3;
    const px = positions[j] = m[0] * x + m[4] * y + m[8] * z + m[12], py = positions[j + 1] = m[1] * x + m[5] * y + m[9] * z + m[13], pz = positions[j + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    normals[j] = P.x[0] * a + P.x[1] * b + P.x[2] * c; normals[j + 1] = P.y[0] * a + P.y[1] * b + P.y[2] * c; normals[j + 2] = P.z[0] * a + P.z[1] * b + P.z[2] * c;
    let on = false;
    if (w.face >= 0) on = M.faceOf[C.tri[k]] === w.face;
    else if (w.kind === 'point' || w.kind === 'edge') {
      const dx = px - at[0], dy = py - at[1], dz = pz - at[2], u = Math.max(-half, Math.min(half, dx * al[0] + dy * al[1] + dz * al[2]));
      on = Math.hypot(dx - u * al[0], dy - u * al[1], dz - u * al[2]) <= near;
    }
    if (on) { flags[i] = 1; marked++; }
  }
  return { n, positions, normals, flags, spacing: S.r * s, marked };
}

/* ---------- numbers ---------- */
/* metres, square metres, cubic metres, tool frame. volume and centre are null unless the surface is closed. overlap: true when solids
   run into each other, so the volume counts the shared part twice; null when the file was too large to find out. */
export function numbers(M, P) {
  const s = P.metres;
  return { format: M.format, triangles: M.T, skipped: M.skipped, shells: M.shells, area: M.total * s * s, size: P.size.slice(), bounds: [P.bounds[0].slice(), P.bounds[1].slice()],
    closed: M.closed, openEdges: M.openEdges, volume: M.volume === null ? null : M.volume * s * s * s, centre: M.centre ? toTool(P, M.centre) : null, overlap: M.overlap,
    winding: M.winding, behind: P.behind };
}

/* ---------- shape.ply ---------- */
/* The layout of the site's own shape files, byte for byte: see scripts/toolplace/data.py. `comment` is the text after the word comment. */
export function ply(pts, comment = 'in metres, origin on the mount face, z points away from the arm') {
  const n = pts.n, text = 'ply\nformat binary_little_endian 1.0\ncomment ' + String(comment).replace(/[^\x20-\x7e]/g, ' ') + '\nelement vertex ' + n +
    '\nproperty float x\nproperty float y\nproperty float z\nproperty float nx\nproperty float ny\nproperty float nz\nproperty uchar working_part\nend_header\n';
  const out = new Uint8Array(text.length + n * 25), d = new DataView(out.buffer);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  for (let i = 0, o = text.length; i < n; i++, o += 25) {
    for (let c = 0; c < 3; c++) { d.setFloat32(o + c * 4, pts.positions[i * 3 + c], true); d.setFloat32(o + 12 + c * 4, pts.normals[i * 3 + c], true); }
    out[o + 24] = pts.flags[i] ? 1 : 0;
  }
  return out;
}
