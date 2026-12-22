/* A maker's own file, read in the browser tab and turned into what ToolPlace publishes for a tool:
   its shape as points in the tool frame, its size, its flat faces, a mount face and a working part.
   Pure functions: no DOM, no three.js, no network. Runs in a module worker (mesh-worker.mjs) and in Node (scripts/test-mesh.mjs).

   File frame: the numbers as they stand in the file, in the file's own unit.
   Tool frame: metres, right-handed, origin at the centre of the mount face, +z away from the arm, x along the longer side.

   load(bytes, { name, limits, onProgress })   bytes to a model: read, weld, shells, winding, flat faces
   limitsFrom(limits)                           the limits it goes by, for a caller that knows the size before it has the bytes
   proposeUnit(model)                           unit of the file, and whether it is certain
   proposeMount(model, unit)                    flat faces ranked as mount faces, best first
   place(model, { unit, mount, quarter })       the tool frame for one choice
   toTool(placement, p), toFile(placement, p)   one place from the file frame to the tool frame, and back
   faces(model, placement)                      the flat faces, in the tool frame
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
const FAR = 1e12;          /* a corner farther out than this is noise, and areas made from it would run out of range */

export class MeshError extends Error {
  constructor(code, data) { super(code); this.name = 'MeshError'; this.code = code; this.data = Object.assign({ code }, data); }
}
const fail = (code, data) => { throw new MeshError(code, data); };
const grow = (a, need) => { if (need <= a.length) return a; const b = new a.constructor(Math.max(need, a.length * 2)); b.set(a); return b; };
const own = (table, key) => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);          /* a file or a message may say 'constructor' */
const ascii = (b, s, e) => { let t = ''; for (let i = s; i < e; i++) t += String.fromCharCode(b[i]); return t; };
const u16 = (b, i) => b[i] | b[i + 1] << 8;
const u32 = (b, i) => (b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/* ---------- which kind of file ---------- */
/* files a maker may drop that hold no triangles we can read: named, so the page can say which export to use */
const OTHER = { step: 'step', stp: 'step', p21: 'step', stpz: 'step', igs: 'iges', iges: 'iges', sldprt: 'sldprt', sldasm: 'sldprt', f3d: 'f3d', f3z: 'f3d',
  x_t: 'parasolid', x_b: 'parasolid', sat: 'acis', sab: 'acis', ipt: 'inventor', iam: 'inventor', catpart: 'catia', catproduct: 'catia', prt: 'prt', asm: 'prt',
  par: 'solidedge', psm: 'solidedge', jt: 'jt', '3dm': '3dm', skp: 'skp', dwg: 'dwg', dxf: 'dxf', fcstd: 'fcstd', scad: 'scad', brep: 'brep', brp: 'brep',
  glb: 'glb', gltf: 'gltf', fbx: 'fbx', dae: 'dae', ply: 'ply', amf: 'amf', '3ds': '3ds', off: 'off', wrl: 'vrml', x3d: 'x3d', usd: 'usd', usda: 'usd', usdc: 'usd', usdz: 'usd',
  blend: 'blend', max: 'max', c4d: 'c4d', ma: 'maya', mb: 'maya', gcode: 'gcode', gco: 'gcode', bgcode: 'gcode', svg: 'svg', pdf: 'pdf', zip: 'zip' };
/* the same by their first bytes, because a name can be wrong: a photo called part.stl is still a photo */
const MAGIC = [['glb', /^glTF/], ['step', /^\s*ISO-10303-21/], ['ply', /^ply\r?\n/], ['fbx', /^Kaydara FBX/], ['blend', /^BLENDER/], ['3dm', /^3D Geometry File Format/], ['pdf', /^%PDF/], ['dwg', /^AC10\d\d/],
  ['jpg', /^\xff\xd8\xff/], ['png', /^\x89PNG/], ['gif', /^GIF8[79]a/], ['webp', /^RIFF[^]{4}WEBP/], ['tif', /^(?:II\*\0|MM\0\*)/], ['heic', /^[^]{4}ftyp(?:hei|hev|mif|msf)/], ['avif', /^[^]{4}ftypavi/],
  ['gz', /^\x1f\x8b/], ['7z', /^7z\xbc\xaf/], ['rar', /^Rar!/]];

const isBinaryStl = (b) => b.length >= 84 && b.length === 84 + 50 * u32(b, 80);
/* Text as the readers want it: UTF-8 without a byte order mark. A binary STL may begin with any bytes at all, so its length is asked first. */
function plain(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (isBinaryStl(b)) return b;
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return b.subarray(3);
  const wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : '';
  return wide ? new TextEncoder().encode(new TextDecoder(wide).decode(b)) : b;
}
/* some old programs end a line with a return alone */
const withLines = (b) => (b.indexOf(10) >= 0 || b.indexOf(13) < 0 ? b : b.map((c) => (c === 13 ? 10 : c)));

export function sniff(input, name = '') {
  const b = plain(input), n = b.length, ext = (/\.([a-z0-9_]+)$/i.exec(name) || [0, ''])[1].toLowerCase(), other = own(OTHER, ext);
  const head = ascii(b, 0, Math.min(n, 1024)), start = head.replace(/^(?:\s*[#;][^\r\n]*)*\s*/, '');          /* what follows blank lines and comments */
  const yes = (format, variant) => ({ format, variant, readable: true }), no = (format) => ({ format, readable: false });
  const words = /^solid/i.test(start) && head.indexOf('\0') < 0;
  if (isBinaryStl(b) && !(words && /facet/i.test(head))) return yes('stl', 'binary');
  if (b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5)) {
    if (ext === '3mf') return yes('3mf');
    try { if (zipEntries(b).some((e) => /\.model$/i.test(e.name))) return yes('3mf'); } catch (e) { /* a damaged ZIP with another name is just a ZIP */ }
    return no(other || 'zip');
  }
  for (const [format, first] of MAGIC) if (first.test(head)) return no(format);
  if (b[0] === 0x42 && b[1] === 0x4d && u32(b, 2) === n) return no('bmp');
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return no(other || 'sldprt');
  if (start.startsWith('<')) return no(/<COLLADA/i.test(head) ? 'dae' : /<amf/i.test(head) ? 'amf' : /<svg/i.test(head) ? 'svg' : /<X3D/i.test(head) ? 'x3d' : other || 'xml');
  if (words && /facet|endsolid/i.test(head)) return yes('stl', 'ascii');
  if (other) return no(other);
  if (words && (n < 1024 || ext === 'stl')) return yes('stl', 'ascii');
  if (n > 80 && head[72] === 'S' && /^ {0,6}1\s/.test(head.slice(73, 82))) return no('iges');
  if (ext === 'obj' || (/^v\s+[-+.\d]/m.test(head) && !/[\0-\x08]/.test(head))) return yes('obj');
  if (/^(;.*\n)*[GM]\d+[ \t]/m.test(head) && head.indexOf('\0') < 0) return no('gcode');
  /* A binary STL whose count and length disagree: bytes after the triangles, or a file cut short. Nobody has an STL of more than fifty million
     triangles, so a number above that is not a count, and the file is something else. */
  const said = n >= 84 ? u32(b, 80) : 0;
  if (ext === 'stl' ? said <= 5e7 || said === 0xffffffff : said > 0 && 84 + 50 * said <= n) return yes('stl', 'binary');
  return ext === '3mf' ? yes('3mf') : no(ext === 'stl' ? 'unknown' : ext || 'unknown');
}

/* ---------- numbers in text, read straight from the bytes ---------- */
const P10 = Array.from({ length: 23 }, (_, i) => Math.pow(10, i));
let AT = 0;          /* where the last number ended */
let MARKS = 0;       /* the decimal marks this file has used: 1 a point, 2 a comma, 3 both, and then nobody can say what 1,234 means */
function number(b, i, end) {
  let c = b[i], neg = false, m = 0, e = 0, digits = 0;
  if (c === 45) { neg = true; c = b[++i]; } else if (c === 43) c = b[++i];
  while (c >= 48 && c <= 57 && i < end) { if (m < 9e14) m = m * 10 + (c - 48); else e++; digits++; c = b[++i]; }
  /* a program set to German or French writes 12,5: a comma between two digits is a decimal mark */
  if (i < end && (c === 46 || (c === 44 && digits && b[i + 1] >= 48 && b[i + 1] <= 57))) {
    MARKS |= c === 46 ? 1 : 2; c = b[++i];
    while (c >= 48 && c <= 57 && i < end) { if (m < 9e14) { m = m * 10 + (c - 48); e--; } digits++; c = b[++i]; }
  }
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

/* ---------- a flat polygon as triangles ---------- */
const EARS = 4e8;          /* comparisons for one file, about a second: enough for a face with some hundred thousand corners */
/* The corners of the triangles, three to each, or null when the file has used up its comparisons. Where the first corner sees all the others
   the polygon is a fan. Any other one, an L or a hook, is cut ear by ear: a fan would lay a skin across the place that is cut away. */
function polygon(v, ref, work) {
  const n = ref.length;
  if (n === 3) return ref;
  const o = ref[0] * 3, C = [0, 0, 0], N = [0, 0, 0], out = [];
  const third = (k) => {          /* the triangle of corners 0, k and k + 1: twice its area along its normal */
    const p = ref[k] * 3, q = ref[k + 1] * 3, ax = v[p] - v[o], ay = v[p + 1] - v[o + 1], az = v[p + 2] - v[o + 2], bx = v[q] - v[o], by = v[q + 1] - v[o + 1], bz = v[q + 2] - v[o + 2];
    C[0] = ay * bz - az * by; C[1] = az * bx - ax * bz; C[2] = ax * by - ay * bx;
  };
  for (let k = 1; k < n - 1; k++) { third(k); N[0] += C[0]; N[1] += C[1]; N[2] += C[2]; }
  const least = 1e-9 * dot(N, N);
  let fan = true;
  for (let k = 1; k < n - 1 && fan; k++) { third(k); fan = dot(C, N) > least; }
  if (fan) { for (let k = 1; k < n - 1; k++) out.push(ref[0], ref[k], ref[k + 1]); return out; }

  /* seen along its steepest axis, and always anticlockwise */
  const d = Math.abs(N[0]) >= Math.abs(N[1]) && Math.abs(N[0]) >= Math.abs(N[2]) ? 0 : Math.abs(N[1]) >= Math.abs(N[2]) ? 1 : 2, a = (d + 1) % 3, b = (d + 2) % 3, sg = N[d] < 0 ? -1 : 1;
  const X = new Float64Array(n), Y = new Float64Array(n), prev = new Int32Array(n), next = new Int32Array(n), bent = new Uint8Array(n);
  for (let i = 0; i < n; i++) { X[i] = v[ref[i] * 3 + a] - v[o + a]; Y[i] = (v[ref[i] * 3 + b] - v[o + b]) * sg; prev[i] = (i + n - 1) % n; next[i] = (i + 1) % n; }
  const side = (i, j, k) => (X[j] - X[i]) * (Y[k] - Y[i]) - (Y[j] - Y[i]) * (X[k] - X[i]);
  /* Only a corner that turns inward can lie in an ear. They are kept in order of X, so that an ear asks those near it and not all of them. */
  let list = [];
  for (let i = 0; i < n; i++) if (side(prev[i], i, next[i]) <= 0) { bent[i] = 1; list.push(i); }
  list.sort((p, q) => X[p] - X[q]);
  let live = list.length;
  const straighten = (i) => { if (bent[i]) { bent[i] = 0; live--; } };
  const clear = (p, i, q, touching) => {
    const lo = Math.min(X[p], X[i], X[q]), hi = Math.max(X[p], X[i], X[q]);
    let s = 0, e = list.length;
    while (s < e) { const m = (s + e) >> 1; if (X[list[m]] < lo) s = m + 1; else e = m; }
    for (; s < list.length && X[list[s]] <= hi; s++) {
      const k = list[s]; work.left--;
      if (!bent[k] || k === p || k === i || k === q) continue;
      const A = side(p, i, k), B = side(i, q, k), D = side(q, p, k);
      if (touching ? A <= 0 || B <= 0 || D <= 0 : A < 0 || B < 0 || D < 0) continue;
      /* a cut that leads to a hole runs there and back, so two corners may stand at one place */
      if ((X[k] === X[p] && Y[k] === Y[p]) || (X[k] === X[i] && Y[k] === Y[i]) || (X[k] === X[q] && Y[k] === Y[q])) continue;
      return false;
    }
    return true;
  };
  /* First ears with nothing in them or on their sides, then ears that something touches or that are flat. An outline that crosses itself may have
     neither: then any corner goes, so that this always ends. */
  let left = n, i = 1, tried = 0, loose = 0;
  while (left > 3) {
    if (--work.left < 0) return null;
    const p = prev[i], q = next[i], s = side(p, i, q);
    if (loose === 2 || ((loose ? s >= 0 : s > 0) && clear(p, i, q, loose))) {
      out.push(ref[p], ref[i], ref[q]);
      next[p] = q; prev[q] = p; left--; straighten(i);
      if (side(prev[p], p, q) > 0) straighten(p);
      if (side(p, q, next[q]) > 0) straighten(q);
      if (live * 2 < list.length) list = list.filter((k) => bent[k]);
      i = next[q]; tried = loose = 0;
    } else { i = q; if (++tried > left) { tried = 0; loose++; } }
  }
  out.push(ref[prev[i]], ref[i], ref[next[i]]);
  return out;
}

/* ---------- STL ---------- */
/* how many triangles a binary STL says it has. Some programs leave the count empty, or at its highest value: then the length says it */
const stlCount = (b) => { const said = u32(b, 80); return said === 0 || said === 0xffffffff ? Math.floor((b.length - 84) / 50) : said; };
function readStlBinary(b, lim) {
  if (b.length < 84) fail('truncated', { format: 'stl', triangles: null, read: 0 });
  const n = stlCount(b), room = Math.floor((b.length - 84) / 50);
  if (n > room) fail('truncated', { format: 'stl', triangles: n, read: room });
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
  const n = b.length, loop = [], ring = [], work = { left: EARS };
  let out = new Float32Array(9 * 16384), tris = 0, i = 0, bad = 0, facet = false, ended = false, ends = 0;
  const close = () => {
    ring.length = 0;
    for (let k = 0; k * 3 + 2 < loop.length; k++) ring.push(k);
    const cut = ring.length < 3 ? [] : polygon(loop, ring, work);          /* a loop may have more than three corners */
    if (!cut) bad++;
    else for (let k = 0; k < cut.length; k += 3) {
      if (tris >= lim.triangles) fail('too-many-triangles', { format: 'stl', triangles: Math.round(tris * n / Math.max(i, 1)), limit: lim.triangles, atLeast: tris + 1 });
      out = grow(out, tris * 9 + 9);
      for (let c = 0, o = tris * 9; c < 3; c++, o += 3) { const p = cut[k + c] * 3; out[o] = loop[p]; out[o + 1] = loop[p + 1]; out[o + 2] = loop[p + 2]; }
      if (!(++tris & 8191)) tick(i / n);
    }
    loop.length = 0;
  };
  const upcoming = (j) => { while (j < n && b[j] <= 32) j++; return b[j] | 32; };          /* first letter of the next word */
  while (i < n) {
    if (b[i] <= 32) { i++; continue; }
    const s = i, c = b[i] | 32;
    while (i < n && b[i] > 32) i++;
    const len = i - s;
    if (facet && c === 118 && len === 6 && (b[s + 5] | 32) === 120) {          /* vertex */
      for (let k = 0; k < 3; k++) { while (i < n && b[i] <= 32) i++; loop.push(number(b, i, n)); i = AT; }
    } else if (c === 102 && len === 5) {          /* facet normal, or facet outer; the same word in the name of a part is followed by something else */
      const w = upcoming(i);
      if (w === 110 || w === 111) { close(); facet = true; ended = false; }
    } else if (c === 101 && len === 7) close();          /* endloop */
    else if (c === 101 && len === 8) {          /* endfacet, endsolid */
      close(); facet = false;
      if ((b[s + 3] | 32) === 115) { ended = true; ends++; }
    } else if (c === 115 && len === 5) ended = false;          /* solid */
  }
  /* The file must end with endsolid. One that stops inside a facet, or in a second solid, was cut short. A few programs never write endsolid:
     there the surface tells, once it is known whether it is closed. */
  if (!ended && (facet || ends)) fail('truncated', { format: 'stl', triangles: null, read: tris });
  return { positions: out, count: tris, badFaces: bad, perhapsCut: !ended };
}

/* ---------- OBJ ---------- */
function readObj(input, lim, tick) {
  const b = withLines(input), n = b.length, ref = [], work = { left: EARS };
  let vs = new Float32Array(3 * 16384), used = new Uint8Array(16384), nv = 0, out = new Float32Array(9 * 16384), tris = 0, i = 0, bad = 0, whole = true;
  /* spaces, tabs and a backslash at the end of a line, which joins it to the next */
  const gap = (j) => { for (;;) { const c = b[j]; if (c === 32 || c === 9) j++; else if (c === 92 && (b[j + 1] === 10 || (b[j + 1] === 13 && b[j + 2] === 10))) j += b[j + 1] === 10 ? 2 : 3; else return j; } };
  while (i < n) {
    i = gap(i);
    const c = b[i], d = b[i + 1];
    whole = true;
    if (c === 118 && (d === 32 || d === 9)) {
      vs = grow(vs, nv * 3 + 3); used = grow(used, nv + 1);
      i += 2;
      for (let k = 0; k < 3; k++) { i = gap(i); vs[nv * 3 + k] = number(b, i, n); i = AT; }
      nv++; whole = false;          /* no file ends with a corner: the faces that use it are still to come */
    } else if (c === 102 && (d === 32 || d === 9)) {
      i += 2; ref.length = 0;
      let ok = true;
      for (;;) {
        i = gap(i);
        let e = b[i];
        if (i >= n || e === 10 || e === 13 || e === 35) break;          /* the end of the line, or a comment on it */
        let neg = false, k = 0, digits = 0;
        if (e === 45) { neg = true; e = b[++i]; }
        while (e >= 48 && e <= 57) { k = k * 10 + (e - 48); digits++; e = b[++i]; }
        while (i < n && b[i] > 32 && b[i] !== 92) i++;          /* /vt/vn */
        const at = neg ? nv - k : k - 1;
        if (!digits || at < 0 || at >= nv) ok = false; else { ref.push(at); used[at] = 1; }
      }
      whole = ok && ref.length > 2;
      const cut = !ok ? null : ref.length < 3 ? [] : polygon(vs, ref, work);
      if (!cut) bad++;
      else for (let k = 0; k < cut.length; k += 3) {
        if (tris >= lim.triangles) fail('too-many-triangles', { format: 'obj', triangles: Math.round(tris * n / Math.max(i, 1)), limit: lim.triangles, atLeast: tris + 1 });
        out = grow(out, tris * 9 + 9);
        for (let c = 0, o = tris * 9; c < 3; c++, o += 3) { const p = cut[k + c] * 3; out[o] = vs[p]; out[o + 1] = vs[p + 1]; out[o + 2] = vs[p + 2]; }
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
  /* Nothing marks the end of an OBJ file. One without a last line end that stops at a corner, inside a face or before the first face was cut short.
     Corners that no face uses are only a sign of it: there the surface decides, once it is known whether it is closed. */
  let end = n - 1, perhapsCut = false;
  while (end >= 0 && b[end] <= 32 && b[end] !== 10) end--;
  if (nv && b[end] !== 10) {
    if (!whole || !tris) fail('truncated', { format: 'obj', triangles: null, read: tris });
    perhapsCut = used.subarray(0, nv).indexOf(0) >= 0;
  }
  return { positions: out, count: tris, badFaces: bad, perhapsCut };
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
  /* In small pieces, each when the last one has been read: 32 KB can unpack to 32 MB, and a whole file at once would fill the memory before anyone
     could look at what comes out. */
  (async () => { for (let i = 0; i < data.length; i += 32768) await w.write(data.subarray(i, i + 32768)); await w.close(); })().catch(() => {});
  try {
    for (;;) { const { done, value } = await r.read(); if (done) break; yield value; }
  } catch (err) { if (err instanceof MeshError) throw err; fail('broken', { format: '3mf', detail: 'inflate' }); }
  finally { r.cancel().catch(() => {}); }
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
/* A placement that cannot be read would put the part in the wrong spot without a word, so it ends the reading. */
const affine = (text) => {
  if (!text || !text.trim()) return null;
  const m = text.trim().split(/\s+/).map((s) => Number(s.replace(',', '.')));
  return m.length === 12 && m.every(Number.isFinite) ? m : fail('broken', { format: '3mf', detail: 'transform' });
};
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
  const tooMuch = () => fail('broken', { format: '3mf', detail: 'xml' });          /* a tag of 64 KB, or two hundred thousand parts: made to fill the memory */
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
        if (++S.points > S.lim.triangles * 3) fail('too-many-triangles', { format: '3mf', triangles: S.lim.triangles + 1, limit: S.lim.triangles, atLeast: S.lim.triangles + 1 });
        cur.verts = grow(cur.verts, cur.nv * 3 + 3);
        cur.verts[cur.nv * 3] = A[0]; cur.verts[cur.nv * 3 + 1] = A[1]; cur.verts[cur.nv * 3 + 2] = A[2];
        cur.nv++;
      }
      return;
    }
    if (!((a === 109 && len === 5) || (a === 111 && len === 6) || (a === 99 && len === 9) || (a === 105 && len === 4))) return;
    const text = dec.decode(tag.subarray(0, tl)), name = text.slice(s, e), at = attrs(text.slice(e)), file = at.path ? '/' + at.path.replace(/^\/+/, '') : path;
    if (name !== 'model' && ++S.named > 200000) tooMuch();
    if (name === 'model') { if (!S.units[path]) S.units[path] = at.unit || 'millimeter'; }
    else if (name === 'object') {
      cur = { type: at.type || 'model', verts: new Float32Array(0), nv: 0, tris: new Uint32Array(0), nt: 0, parts: [] };
      S.objects.set(path + '#' + at.id, cur);
      if (/\/\s*$/.test(text)) cur = null;
    } else if (name === 'component') { if (cur) cur.parts.push({ key: file + '#' + at.objectid, m: affine(at.transform) }); }
    else if (name === 'item') S.items.push({ key: file + '#' + at.objectid, m: affine(at.transform), path });
  };
  return (chunk) => {
    const n = chunk.length;
    for (let i = 0; i < n;) {
      if (!inside) { const j = chunk.indexOf(60, i); if (j < 0) return; inside = true; tl = 0; i = j + 1; continue; }
      const j = chunk.indexOf(62, i), stop = j < 0 ? n : j;
      if (tl + stop - i > 65536) tooMuch();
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
  const S = { objects: new Map(), items: [], units: {}, raw: 0, points: 0, named: 0, lim }, total = parts.reduce((s, e) => s + e.size, 0) || 1;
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
  /* what is built: the build items, or every object nobody uses as a component. Supports and helper bodies are in the file, but they are not the part */
  const part = (key) => { const o = S.objects.get(key); return o && !/^(support|solidsupport|other)$/.test(o.type) ? o : null; };
  let roots = S.items.filter((it) => part(it.key));
  if (!roots.length) {
    const used = new Set();
    for (const o of S.objects.values()) for (const p of o.parts) used.add(p.key);
    roots = [...S.objects.keys()].filter((key) => part(key) && !used.has(key)).map((key) => ({ key, m: null }));
  }
  /* The triangles of an object with all its components, and how deep they are nested. Each object is counted once: ten objects that each hold ten of
     the next make a file of a few lines, and going through all of it would never end. */
  const weigh = (o, depth) => {
    if (o.all !== undefined) return o.all;
    if (o.busy || depth > 64) fail('broken', { format: '3mf', detail: 'recursion' });
    o.busy = true; o.deep = 0;
    let n = o.nt;
    for (const p of o.parts) { const c = part(p.key); if (c) { n += weigh(c, depth + 1); o.deep = Math.max(o.deep, c.deep + 1); } }
    if (o.deep > 64) fail('broken', { format: '3mf', detail: 'recursion' });
    return (o.all = n);
  };
  let count = 0;
  for (const r of roots) count += weigh(part(r.key), 0);
  if (count > lim.triangles) fail('too-many-triangles', { format: '3mf', triangles: count, limit: lim.triangles, atLeast: count });
  const out = new Float32Array(count * 9);
  let o = 0;
  const emit = (obj, m) => {
    const v = obj.verts, t = obj.tris, nv = obj.nv;
    /* a mirrored part has all its triangles turned over: two corners change places, and its outside is outside again */
    const over = m && m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]) < 0;
    for (let k = 0; k < obj.nt * 3; k++, o += 3) {
      const i = t[over && k % 3 ? k + 3 - 2 * (k % 3) : k];
      if (i >= nv) { out[o] = NaN; continue; }
      const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
      if (m) { out[o] = x * m[0] + y * m[3] + z * m[6] + m[9]; out[o + 1] = x * m[1] + y * m[4] + z * m[7] + m[10]; out[o + 2] = x * m[2] + y * m[5] + z * m[8] + m[11]; }
      else { out[o] = x; out[o + 1] = y; out[o + 2] = z; }
    }
    for (const p of obj.parts) { const c = part(p.key); if (c && c.all) emit(c, mul(p.m, m)); }
  };
  for (const r of roots) emit(part(r.key), r.m);
  const root = (S.items[0] && S.items[0].path) || parts[0].name;
  return { positions: out, count, unit: own(UNIT_3MF, S.units[root] || 'millimeter') };
}

/* the limits to go by: what was given, or the usual one where that is no number above zero */
export function limitsFrom(given) {
  const pick = (k) => { const x = Number((given || {})[k]); return x > 0 && x < Infinity ? x : LIMITS[k]; };
  return { bytes: pick('bytes'), triangles: pick('triangles') };
}
/* bytes to loose triangles, in the file's own numbers */
export async function read(input, opt = {}) {
  const lim = limitsFrom(opt.limits), bytes = input.byteLength;
  if (bytes > lim.bytes) fail('too-large', { bytes, limit: lim.bytes });
  /* a real 3MF grows five to thirty times when it is unpacked; one that grows two hundred times is made to fill the memory */
  lim.inflated = Math.min(8 * lim.bytes, 200 * bytes + 16e6);
  const b = plain(input), kind = sniff(b, opt.name), tick = opt.onProgress || (() => {}), format = kind.format;
  if (!kind.readable) fail('unsupported', { format });
  MARKS = 0;
  const soup = format === '3mf' ? await read3mf(b, lim, tick) : format === 'obj' ? readObj(b, lim, tick) : kind.variant === 'binary' ? readStlBinary(b, lim) : readStlAscii(b, lim, tick);
  if (MARKS === 3) fail('numbers', { format, detail: 'comma' });
  Object.assign(soup, { format, variant: kind.variant, bytes });
  if (!soup.count) fail('empty', { format, skipped: soup.badFaces || 0 });
  tick(1);
  return soup;
}

/* ---------- one vertex per place ---------- */
/* Corners with the same numbers are one vertex, and so are corners closer than a hundred-thousandth of the part's size. Every place is looked up
   once and then remembered: asked again later it could find another neighbour, and a sound surface would come apart there.
   The loose triangles are overwritten as it goes. */
function weld(pos, count, tick) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let n = 0;
  for (let t = 0; t < count; t++) {
    const s = t * 9, d = n * 9;
    let k = 0; while (k < 9 && pos[s + k] <= FAR && pos[s + k] >= -FAR) k++;
    if (k < 9) continue;
    for (k = 0; k < 9; k++) {
      const x = pos[s + k] + 0, c = k % 3;          /* + 0 makes one number of 0 and -0 */
      pos[d + k] = x; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x;
    }
    n++;
  }
  const M = { T: 0, idx: new Uint32Array(n * 3), nrm: new Float32Array(n * 3), area: new Float32Array(n), v: null, eps: 0, noise: count - n, skipped: count - n };
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, eps = diag * 1e-5, inv = 1 / (8 * eps), { idx, nrm, area } = M;
  let size = 1024; while (size < n) size *= 2;
  const head = new Int32Array(size).fill(-1), mask = size - 1, bits = new Int32Array(pos.buffer, pos.byteOffset, n * 9);
  let next = new Int32Array(Math.max(1024, n)), P = 0;
  for (let h = 0; h < n * 3; h++) {
    const i = h * 3, x = bits[i], y = bits[i + 1], z = bits[i + 2];
    let k = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    k = Math.imul(k ^ (k >>> 16), 0x45d9f3b); k = (k ^ (k >>> 16)) & mask;
    let p = head[k];
    while (p >= 0 && (bits[p * 3] !== x || bits[p * 3 + 1] !== y || bits[p * 3 + 2] !== z)) p = next[p];
    if (p < 0) { p = P++; next = grow(next, P); next[p] = head[k]; head[k] = p; bits[p * 3] = x; bits[p * 3 + 1] = y; bits[p * 3 + 2] = z; }
    idx[h] = p;
    if (!(h & 262143)) tick(0.6 * h / n / 3);
  }
  /* places a rounding apart: the first one there speaks for the others */
  const as = new Int32Array(P), cell = (cx, cy, cz) => (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & mask;
  const seek = (x, y, z, cx, cy, cz) => {
    for (let k = head[cell(cx, cy, cz)]; k >= 0; k = next[k]) {
      const j = k * 3, dx = pos[j] - x, dy = pos[j + 1] - y, dz = pos[j + 2] - z;
      if (dx <= eps && dx >= -eps && dy <= eps && dy >= -eps && dz <= eps && dz >= -eps) return k;
    }
    return -1;
  };
  head.fill(-1);
  for (let p = 0; p < P; p++) {
    const x = pos[p * 3], y = pos[p * 3 + 1], z = pos[p * 3 + 2], fx = (x - lo[0]) * inv, fy = (y - lo[1]) * inv, fz = (z - lo[2]) * inv, cx = Math.floor(fx), cy = Math.floor(fy), cz = Math.floor(fz);
    let k = seek(x, y, z, cx, cy, cz);
    /* near a wall of its cell the twin may sit in the cell next door */
    const sx = fx - cx < 0.125 ? -1 : fx - cx > 0.875 ? 1 : 0, sy = fy - cy < 0.125 ? -1 : fy - cy > 0.875 ? 1 : 0, sz = fz - cz < 0.125 ? -1 : fz - cz > 0.875 ? 1 : 0;
    if (sx || sy || sz) for (let m = 1; m < 8 && k < 0; m++) {
      if ((m & 1 && !sx) || (m & 2 && !sy) || (m & 4 && !sz)) continue;
      k = seek(x, y, z, cx + (m & 1 ? sx : 0), cy + (m & 2 ? sy : 0), cz + (m & 4 ? sz : 0));
    }
    if (k < 0) { k = p; const h = cell(cx, cy, cz); next[p] = head[h]; head[h] = p; }
    as[p] = k;
  }
  tick(0.8);
  M.v = pos.subarray(0, P * 3); M.eps = eps;
  const thin = (1e-6 * diag) ** 2;
  for (let t = 0; t < n; t++) {
    const a = as[idx[t * 3]], b = as[idx[t * 3 + 1]], c = as[idx[t * 3 + 2]];
    if (a === b || b === c || c === a) { M.skipped++; continue; }
    const i = a * 3, j = b * 3, k = c * 3, o = M.T * 3, ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2], wx = pos[k] - pos[i], wy = pos[k + 1] - pos[i + 1], wz = pos[k + 2] - pos[i + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l2 = nx * nx + ny * ny + nz * nz;
    const longest = Math.max(ux * ux + uy * uy + uz * uz, wx * wx + wy * wy + wz * wz, (wx - ux) ** 2 + (wy - uy) ** 2 + (wz - uz) ** 2);
    idx[o] = a; idx[o + 1] = b; idx[o + 2] = c;
    /* a triangle with no height to speak of keeps area 0 and no normal: adopt() decides about it */
    if (l2 > longest * thin) { const l = Math.sqrt(l2); nrm[o] = nx / l; nrm[o + 1] = ny / l; nrm[o + 2] = nz / l; area[M.T] = l / 2; }
    M.T++;
  }
  return M;
}
/* takes triangles out and closes the gaps */
function without(M, gone) {
  const { T, idx, nrm, area } = M;
  let n = 0;
  for (let t = 0; t < T; t++) {
    if (gone(t)) continue;
    if (n !== t) { for (let c = 0; c < 3; c++) { idx[n * 3 + c] = idx[t * 3 + c]; nrm[n * 3 + c] = nrm[t * 3 + c]; } area[n] = area[t]; }
    n++;
  }
  M.skipped += T - n; M.T = n;
}
/* only what the triangles use is part of the shape: vertices in the order in which they come up, and no spare room */
function settle(M) {
  const { T } = M, n = T * 3, idx = M.idx.slice(0, n), to = new Int32Array(M.v.length / 3).fill(-1), v = new Float32Array(Math.min(n, to.length) * 3);
  let V = 0;
  for (let h = 0; h < n; h++) {
    const k = idx[h];
    if (to[k] < 0) { to[k] = V; v[V * 3] = M.v[k * 3]; v[V * 3 + 1] = M.v[k * 3 + 1]; v[V * 3 + 2] = M.v[k * 3 + 2]; V++; }
    idx[h] = to[k];
  }
  M.V = V; M.v = v.slice(0, V * 3); M.idx = idx; M.nrm = M.nrm.slice(0, n); M.area = M.area.slice(0, T);
}

/* ---------- which triangle lies across each edge ---------- */
/* nb[3t + k]: the triangle across the edge from corner k to corner k + 1; -1 where the surface ends; -2 where more than two triangles meet
   and nothing tells which of them belong together */
function link(M) {
  const { idx, T } = M, H = 3 * T, V = M.v.length / 3, start = new Uint32Array(V + 2);
  for (let t = 0; t < H; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    start[(a < b ? a : b) + 2]++; start[(b < c ? b : c) + 2]++; start[(c < a ? c : a) + 2]++;
  }
  for (let i = 2; i < V + 2; i++) start[i] += start[i - 1];
  const he = new Uint32Array(H), nb = new Int32Array(H).fill(-1);
  for (let h = 0; h < H; h++) { const t = h - h % 3, a = idx[h], b = idx[t + (h + 1) % 3]; he[start[(a < b ? a : b) + 1]++] = h; }
  const far = (h) => { const t = h - h % 3, a = idx[h], b = idx[t + (h + 1) % 3]; return a > b ? a : b; };
  const group = [];
  let open = 0, crowd = new Int32Array(64), cn = 0;
  const tie = (n) => {
    if (n === 1) open++;
    else if (n === 2) { nb[group[0]] = (group[1] / 3) | 0; nb[group[1]] = (group[0] / 3) | 0; }
    else { crowd = grow(crowd, cn + n + 1); crowd[cn++] = n; for (let i = 0; i < n; i++) crowd[cn++] = group[i]; }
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
  if (cn && repeats(M, crowd, cn)) return link(M);          /* a triangle that is there twice crowds its edges; without it they are ordinary ones */
  M.nb = nb; M.openEdges = open; M.many = [];
  for (let i = 0; i < cn;) {
    const list = Array.from(crowd.subarray(i + 1, i + 1 + crowd[i]));
    i += list.length + 1;
    if (!match(M, list)) { for (const h of list) nb[h] = -2; M.many.push(list); }
  }
}
/* The same three corners twice. Twice the same way round: too many when its edges have no use for it, or when the whole file is there two times. Where
   the edges need both, two bodies share a face. Once each way round: the two sides of a contact between bodies, and both are needed, unless nearly
   the whole file is like that. Then it is a skin drawn from both sides. */
function repeats(M, crowd, cn) {
  const { T, idx } = M, tri = idx.slice(0, T * 3), gone = new Uint8Array(T), next = new Int32Array(T), over = new Uint8Array(T * 3);
  const way = (h) => (idx[h] < idx[h - h % 3 + (h + 1) % 3] ? 1 : -1);
  for (let i = 0; i < cn; i += crowd[i] + 1) {
    let sum = 0;
    for (let k = i + 1; k <= i + crowd[i]; k++) sum += way(crowd[k]);
    for (let k = i + 1; k <= i + crowd[i]; k++) if (sum * way(crowd[k]) > 0) over[crowd[k]] = 1;
  }
  let size = 1024, same = 0, other = 0; while (size < T) size *= 2;
  const head = new Int32Array(size).fill(-1), mask = size - 1;
  for (let t = 0, o = 0; t < T; t++, o += 3) {
    let a = tri[o], b = tri[o + 1], c = tri[o + 2];
    while (a > b || a > c) { const x = a; a = b; b = c; c = x; }          /* smallest corner first; the way round stays */
    tri[o] = a; tri[o + 1] = b; tri[o + 2] = c;
    const h = (Math.imul(a, 73856093) ^ Math.imul(b + c, 19349663) ^ Math.imul(Math.abs(b - c), 83492791)) & mask;
    for (let u = head[h]; u >= 0 && gone[t] !== 1; u = next[u]) {
      const p = u * 3;
      if (tri[p] !== a) continue;
      if (tri[p + 1] === b && tri[p + 2] === c) gone[t] = 1; else if (tri[p + 1] === c && tri[p + 2] === b) gone[t] = 2;
    }
    if (gone[t] === 1) { same++; continue; }
    if (gone[t] === 2) other++;
    next[t] = head[h]; head[h] = t;
  }
  const twice = same >= 0.45 * T, skin = other >= 0.45 * (T - (twice ? same : 0));
  without(M, (t) => (gone[t] === 1 ? twice || (over[t * 3] && over[t * 3 + 1] && over[t * 3 + 2]) : skin && gone[t] === 2));
  return M.T < T;
}
/* More than two triangles at one edge: bodies that touch there. Going round the edge, metal starts at a triangle that runs one way and ends at one
   that runs the other way, and those two belong together. Where one body ends at the angle at which the next one starts, the end comes first.
   False when the triangles are not wound alike, or lie so close to the edge that their order means nothing. */
function match(M, list) {
  const { v, idx, nb, eps } = M, n = list.length, ends = (h) => [idx[h], idx[h - h % 3 + (h + 1) % 3], idx[h - h % 3 + (h + 2) % 3]];
  const [p, q] = ends(list[0]), a = Math.min(p, q) * 3, b = Math.max(p, q) * 3, e = [v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]], l = Math.hypot(e[0], e[1], e[2]);
  const turns = [];
  let ux = null, uy = null, sum = 0;
  for (const h of list) {
    const c = ends(h)[2] * 3, r = [v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]], s = dot(r, e) / (l * l);
    for (let k = 0; k < 3; k++) r[k] -= s * e[k];
    const d = Math.hypot(r[0], r[1], r[2]);
    if (!(d > 4 * eps)) return false;
    if (!ux) { ux = r.map((x) => x / d); uy = cross(e, ux).map((x) => x / l); }
    const run = idx[h] * 3 === a ? 1 : -1;
    sum += run; turns.push({ h, run, angle: Math.atan2(dot(r, uy), dot(r, ux)), blur: Math.max(2e-3, 4 * eps / d) });
  }
  if (sum) return false;
  turns.sort((s, t) => s.angle - t.angle);
  /* begin after the widest gap, so that no two triangles at the same angle are torn apart */
  let from = 0, wide = turns[0].angle + 2 * Math.PI - turns[n - 1].angle;
  for (let i = 1; i < n; i++) if (turns[i].angle - turns[i - 1].angle > wide) { wide = turns[i].angle - turns[i - 1].angle; from = i; }
  const round = turns.slice(from).concat(turns.slice(0, from).map((t) => Object.assign(t, { angle: t.angle + 2 * Math.PI })));
  for (let i = 0; i < n;) {
    let j = i + 1; while (j < n && round[j].angle - round[j - 1].angle < Math.max(round[j].blur, round[j - 1].blur)) j++;
    round.splice(i, j - i, ...round.slice(i, j).sort((s, t) => t.run - s.run)); i = j;
  }
  /* and pair from the place where no metal is left open */
  let deep = 0, least = 0, first = 0;
  round.forEach((t, i) => { deep -= t.run; if (deep < least) { least = deep; first = i + 1; } });
  const begun = [];
  for (let i = 0; i < n; i++) {
    const t = round[(first + i) % n];
    if (t.run < 0) begun.push(t); else { const s = begun.pop(); nb[t.h] = (s.h / 3) | 0; nb[s.h] = (t.h / 3) | 0; }
  }
  return true;
}
/* does triangle u run from a to b, too */
const runs = (idx, u, a, b) => (idx[u * 3] === a && idx[u * 3 + 1] === b) || (idx[u * 3 + 1] === a && idx[u * 3 + 2] === b) || (idx[u * 3 + 2] === a && idx[u * 3] === b);
/* A triangle without height has no direction of its own, but its neighbours meet at its edges: left out, it would leave the surface open there. It
   takes the normal of the neighbour it is joined to. One that is joined to nothing is a stray and goes; true when there were such. */
function adopt(M) {
  const { T, idx, nb, nrm, area } = M, wait = new Uint8Array(T), queue = [];
  let left = 0;
  for (let t = 0; t < T; t++) if (area[t] === 0) { wait[t] = 1; left++; }
  if (!left) return false;
  const take = (t) => {
    let u = -1, at = 0;
    for (let k = 0; k < 3; k++) { const q = nb[t * 3 + k]; if (q >= 0 && !wait[q] && (u < 0 || area[q] > area[u])) { u = q; at = k; } }
    if (u < 0) return;
    const sg = runs(idx, u, idx[t * 3 + at], idx[t * 3 + (at + 1) % 3]) ? -1 : 1;
    for (let c = 0; c < 3; c++) nrm[t * 3 + c] = sg * nrm[u * 3 + c];
    wait[t] = 0; left--; queue.push(t);
  };
  for (let t = 0; t < T; t++) if (wait[t]) take(t);
  for (let i = 0; i < queue.length; i++) for (let k = 0; k < 3; k++) { const u = nb[queue[i] * 3 + k]; if (u >= 0 && wait[u]) take(u); }
  if (left) without(M, (t) => wait[t]);
  return left > 0;
}

/* ---------- shells, and which way each one faces ---------- */
/* triangles joined edge to edge are one shell and are wound the same way round; flip[t] says whether the file had it the other way */
function shells(M) {
  const { T, idx, nb, area, v } = M, comp = new Int32Array(T).fill(-1), flip = new Uint8Array(T), queue = new Int32Array(T);
  const size = [], areaC = [], openC = [], minority = [], sheet = [], rim = [];
  let clash = 0;
  for (let s = 0; s < T; s++) {
    if (comp[s] >= 0) continue;
    const c = size.length, mid = [0, 0, 0];
    let headq = 0, tail = 0, A = 0, F = 0, O = 0, R = 0;
    queue[tail++] = s; comp[s] = c;
    while (headq < tail) {
      const t = queue[headq++], f = flip[t], t3 = t * 3;
      A += area[t]; if (f) F += area[t];
      for (let k = 0; k < 3; k++) {
        const u = nb[t3 + k], a = idx[t3 + k], b = idx[t3 + (k + 1) % 3];
        if (u === -2) continue;
        if (u === -1) {
          const l = Math.hypot(v[a * 3] - v[b * 3], v[a * 3 + 1] - v[b * 3 + 1], v[a * 3 + 2] - v[b * 3 + 2]);
          O++; R += l; for (let i = 0; i < 3; i++) mid[i] += l * (v[a * 3 + i] + v[b * 3 + i]) / 2;
          continue;
        }
        const want = f ^ (runs(idx, u, a, b) ? 1 : 0);
        if (comp[u] < 0) { comp[u] = c; flip[u] = want; queue[tail++] = u; } else if (flip[u] !== want) clash++;
      }
    }
    /* keep the winding most of the shell has in the file */
    if (F > A / 2) { for (let i = 0; i < tail; i++) flip[queue[i]] ^= 1; F = A - F; }
    size.push(tail); areaC.push(A); openC.push(O); minority.push(F);
    sheet.push(R * R > 0.25 * A);          /* a long rim for its area: a loose sheet, not a solid with a pinhole */
    rim.push(R > 0 ? mid.map((x) => x / R) : null);
  }
  M.comp = comp; M.flip = flip; M.shell = { size, area: areaC, open: openC, minority, sheet, rim, clash: clash >> 1 };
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

/* ---------- metal along straight lines ---------- */
/* 128 by 128 lines go straight up through the file; this is every place where one passes through the surface, by line and then by height. The low
   bit of `who` says that the metal ends there, the rest is the shell. The first line stands at an odd place, so that none runs along the edges of a
   part that was drawn on a grid or round a centre. Null when there would be too many places. */
function uprights(M) {
  const N = 128, { v, idx, T, comp, flip, min, max } = M, sx = (max[0] - min[0]) / N, sy = (max[1] - min[1]) / N, x0 = min[0] + 0.414214 * sx, y0 = min[1] + 0.732051 * sy;
  let line = new Int32Array(65536), who = new Int32Array(65536), z = new Float64Array(65536), n = 0, work = 0;
  for (let t = 0; t < T; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3, ax = v[a], ay = v[a + 1], bx = v[b], by = v[b + 1], cx = v[c], cy = v[c + 1];
    const i0 = Math.ceil((Math.min(ax, bx, cx) - x0) / sx), i1 = Math.min(N - 1, Math.floor((Math.max(ax, bx, cx) - x0) / sx)), j0 = Math.ceil((Math.min(ay, by, cy) - y0) / sy), j1 = Math.min(N - 1, Math.floor((Math.max(ay, by, cy) - y0) / sy));
    if (i0 > i1 || j0 > j1) continue;
    const twice = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), sg = twice > 0 ? 1 : -1;
    if (twice === 0) continue;
    if ((work += (i1 - i0 + 1) * (j1 - j0 + 1)) > 2e7) return null;
    for (let j = Math.max(0, j0); j <= j1; j++) for (let i = Math.max(0, i0); i <= i1; i++) {
      const x = x0 + i * sx, y = y0 + j * sy, p = (cx - bx) * (y - by) - (cy - by) * (x - bx), q = (ax - cx) * (y - cy) - (ay - cy) * (x - cx), r = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (p * sg < 0 || q * sg < 0 || r * sg < 0) continue;
      if (n === line.length) { line = grow(line, n + 1); who = grow(who, n + 1); z = grow(z, n + 1); }
      line[n] = j * N + i; z[n] = (p * v[a + 2] + q * v[b + 2] + r * v[c + 2]) / twice; who[n++] = comp[t] * 2 + ((twice > 0) === (flip[t] === 0) ? 1 : 0);
    }
  }
  const start = new Int32Array(N * N + 1), order = new Int32Array(n);
  for (let k = 0; k < n; k++) start[line[k] + 1]++;
  for (let l = 0; l < N * N; l++) start[l + 1] += start[l];
  const at = start.slice();
  for (let k = 0; k < n; k++) order[at[line[k]]++] = k;
  const lines = [];
  for (let l = 0; l < N * N; l++) if (start[l + 1] > start[l]) lines.push(order.subarray(start[l], start[l + 1]).sort((p, q) => z[p] - z[q]));
  return { lines, who, z };
}

/* Outward normals whatever the file says, then volume. A closed shell seen from outside faces the way that gives it a positive volume.
   An open one faces the side it is seen from. A shell nobody can see goes with the shell round it, so a cavity stays a cavity. */
function orient(M) {
  const { T, v, idx, nb, nrm, area, comp, flip, grid } = M, S = M.shell, C = S.size.length, sums = () => new Float64Array(C);
  const mid = [(M.min[0] + M.max[0]) / 2, (M.min[1] + M.max[1]) / 2, (M.min[2] + M.max[2]) / 2];
  const vol = sums(), mx = sums(), my = sums(), mz = sums(), nx = sums(), ny = sums(), nz = sums(), front = new Int32Array(C), back = new Int32Array(C), asked = new Int32Array(C);
  /* Whether a shell is seen is asked at a few of its triangles, and for a closed one until the first yes. With more than ten thousand shells only
     the largest are asked: the rest is dust, and asking all of it takes longer than everything else together. */
  const per = Math.max(2, Math.min(24, Math.floor(20000 / C))), dust = C > 10000 ? Float64Array.from(S.area).sort()[C - 10000] : 0;
  for (let t = 0; t < T; t++) {
    const c = comp[t], a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3, sg = flip[t] ? -1 : 1;
    const ax = v[a] - mid[0], ay = v[a + 1] - mid[1], az = v[a + 2] - mid[2], bx = v[b] - mid[0], by = v[b + 1] - mid[1], bz = v[b + 2] - mid[2], cx = v[d] - mid[0], cy = v[d + 1] - mid[1], cz = v[d + 2] - mid[2];
    const six = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) * sg, p = nrm[t * 3] * sg, q = nrm[t * 3 + 1] * sg, r = nrm[t * 3 + 2] * sg;
    vol[c] += six; mx[c] += six * (ax + bx + cx); my[c] += six * (ay + by + cy); mz[c] += six * (az + bz + cz);
    nx[c] += 2 * area[t] * p; ny[c] += 2 * area[t] * q; nz[c] += 2 * area[t] * r;
    if (area[t] === 0 || S.area[c] < dust || asked[c]++ % Math.max(1, (S.size[c] / per) | 0) || (!S.open[c] && (front[c] || back[c]))) continue;
    const x = (ax + bx + cx) / 3 + mid[0], y = (ay + by + cy) / 3 + mid[1], z = (az + bz + cz) / 3 + mid[2];
    if (visible(grid, x, y, z, p, q, r)) front[c]++;
    if (visible(grid, x, y, z, -p, -q, -r)) back[c]++;
  }
  const turn = new Uint8Array(C), hidden = new Uint8Array(C);
  let shown = 0, turned = 0;
  for (let c = 0; c < C; c++) {
    if (S.area[c] >= dust && !front[c] && !back[c]) { hidden[c] = 1; continue; }
    let inward = vol[c] < 0;
    if (S.open[c]) {
      /* A bowl is seen from both sides. Then it faces the way that gives it a volume when its rim is closed towards the middle; a plain sheet has none and stays as it is. */
      const lead = front[c] - back[c], o = S.rim[c], shut = vol[c] - nx[c] * (o[0] - mid[0]) - ny[c] * (o[1] - mid[1]) - nz[c] * (o[2] - mid[2]);
      inward = Math.abs(lead) > 0.2 * Math.max(front[c], back[c]) ? lead < 0 : shut < -1e-3 * Math.pow(S.area[c], 1.5);
    }
    shown += S.area[c]; if (inward) { turn[c] = 1; turned += S.area[c]; }
  }
  const inverted = turned > shown / 2;          /* the whole file is inside out */
  const up = M.openEdges + S.clash === 0 ? uprights(M) : null, home = new Int32Array(C).fill(-1);
  if (up && hidden.includes(1)) for (const line of up.lines) {
    const round = [];          /* the seen shells this line is inside of */
    for (const k of line) {
      const c = up.who[k] >> 1, at = round.indexOf(c);
      if (hidden[c]) { if (home[c] < 0) for (const b of round) if (home[c] < 0 || Math.abs(vol[b]) < Math.abs(vol[home[c]])) home[c] = b; }
      else if (at < 0) round.push(c); else round.splice(at, 1);
    }
  }
  for (let c = 0; c < C; c++) if (hidden[c]) turn[c] = home[c] >= 0 ? turn[home[c]] : inverted ? 1 : 0;
  /* an edge where four or more triangles meet is sound when as many run one way as the other */
  let loose = 0;
  for (const g of M.many) {
    let s = 0;
    for (const h of g) { const t = (h / 3) | 0; s += (idx[h] < idx[t * 3 + (h + 1) % 3] ? 1 : -1) * (flip[t] ^ turn[comp[t]] ? -1 : 1); }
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
  let mixed = false;
  for (let c = 0; c < C; c++) if (S.minority[c] > S.area[c] * 1e-9) mixed = true;
  M.openEdges += loose + S.clash;
  M.closed = M.openEdges === 0;
  M.winding = { changed, inverted, mixed: mixed || S.clash > 0 };
  M.shells = C;

  /* The volume is the sum over all shells, and right only where no line is in metal twice: in two bodies that run into each other, or in a hollow
     that faces the wrong way. Up to half a percent of that is the rounding of curved bodies that touch. */
  M.volume = null; M.centre = null; M.overlap = null;
  if (!M.closed || !up) return;
  let metal = 0, wrong = 0;
  for (const line of up.lines) {
    let deep = 0, from = 0, one = 0, more = 0;
    for (const k of line) {
      if (deep === 1) one += up.z[k] - from; else if (deep) more += up.z[k] - from;
      from = up.z[k]; deep += (up.who[k] & 1) === turn[up.who[k] >> 1] ? 1 : -1;
    }
    if (deep === 0) { metal += one; wrong += more; }          /* a line that grazed an edge says nothing */
  }
  if (!(metal + wrong > 0)) return;
  M.overlap = wrong > 0.005 * metal;
  if (M.overlap) return;
  let V6 = 0, X = 0, Y = 0, Z = 0;
  for (let c = 0; c < C; c++) { const s = turn[c] ? -1 : 1; V6 += s * vol[c]; X += s * mx[c]; Y += s * my[c]; Z += s * mz[c]; }
  if (!(V6 > 0)) return;
  M.volume = V6 / 6;
  M.centre = [X / (4 * V6) + mid[0], Y / (4 * V6) + mid[1], Z / (4 * V6) + mid[2]];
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
      F.edges.push(idx[t * 3 + k], idx[t * 3 + l]);
      /* which way the straight sides of the face run, counted in whole degrees, a side and its square neighbour together */
      const dp = P[l] - P[k], dq = Q[l] - Q[k], len = Math.hypot(dp, dq), a4 = 4 * Math.atan2(dq, dp), bin = Math.min(89, Math.floor((((a4 / (2 * Math.PI)) % 1) + 1) % 1 * 90));
      F.hist[bin] += len; F.hist[90 + bin] += len * Math.cos(a4); F.hist[180 + bin] += len * Math.sin(a4); F.rim += len;
    }
  }
  for (const F of out) {
    const spread = Math.hypot(2 * F.xy, F.xx - F.yy);
    let th = spread > 0.01 * (F.xx + F.yy) ? 0.5 * Math.atan2(2 * F.xy, F.xx - F.yy) : 0;          /* as wide as it is long: along the file's axes */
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
    outline(M, F);
    const bb = F.box, du = bb[2] - bb[0], dw = bb[3] - bb[1], mu = (bb[0] + bb[2]) / 2, mw = (bb[1] + bb[3]) / 2;
    F.mid = [F.c[0] + mu * F.u[0] + mw * F.w[0], F.c[1] + mu * F.u[1] + mw * F.w[1], F.c[2] + mu * F.u[2] + mw * F.w[2]];          /* middle of the face's own rectangle */
    if (dw > du) { const u = F.u; F.u = F.w; F.w = [-u[0], -u[1], -u[2]]; }
    F.index = i; F.long = Math.max(du, dw); F.short = Math.min(du, dw);
    F.fill = F.long * F.short > 0 ? Math.min(1, F.area / (F.long * F.short)) : 0;
    delete F.e1; delete F.e2; delete F.xx; delete F.xy; delete F.yy; delete F.box; delete F.edges; delete F.count; delete F.at; delete F.hist; delete F.rim;
  });
  M.faceOf = faceOf; M.faces = out;
}
/* two directions square to n, taken from the file axis that is least along n, so the same file always gives the same ones */
function basis(n) {
  const k = Math.abs(n[0]) <= Math.abs(n[1]) && Math.abs(n[0]) <= Math.abs(n[2]) ? 0 : Math.abs(n[1]) <= Math.abs(n[2]) ? 1 : 2, a = [0, 0, 0];
  a[k] = 1;
  const d = n[k], e = [a[0] - d * n[0], a[1] - d * n[1], a[2] - d * n[2]], l = Math.hypot(e[0], e[1], e[2]);
  const e1 = [e[0] / l, e[1] / l, e[2] / l];
  return [e1, cross(n, e1)];
}
/* The rings of a face's outline: is the outside round, which rings are round holes, do holes stand on a circle, and which rectangle is the face's
   own. Triangles run anticlockwise seen from outside, so an outer ring does too and has a positive area; the ring of a hole has a negative one. */
function outline(M, F) {
  const v = M.v, E = F.edges, parent = new Map(), at = new Map(), rings = new Map();
  F.round = false; F.holes = 0; F.circle = null;
  if (!E.length || E.length > 400000) return;
  const root = (a) => { let r = a; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(a) !== r) { const n = parent.get(a); parent.set(a, r); a = n; } return r; };
  for (const a of E) if (!parent.has(a)) {
    const x = v[a * 3] - F.c[0], y = v[a * 3 + 1] - F.c[1], z = v[a * 3 + 2] - F.c[2];
    parent.set(a, a); at.set(a, [x * F.u[0] + y * F.u[1] + z * F.u[2], x * F.w[0] + y * F.w[1] + z * F.w[2]]);
  }
  for (let i = 0; i < E.length; i += 2) { const a = root(E[i]), b = root(E[i + 1]); if (a !== b) parent.set(a, b); }
  for (const [a, p] of at) {
    const r = root(a);
    let g = rings.get(r); if (!g) rings.set(r, g = { pts: [], box: [Infinity, Infinity, -Infinity, -Infinity], twice: 0, x: 0, y: 0 });
    g.pts.push(p);
    g.box = [Math.min(g.box[0], p[0]), Math.min(g.box[1], p[1]), Math.max(g.box[2], p[0]), Math.max(g.box[3], p[1])];
  }
  for (let i = 0; i < E.length; i += 2) {
    const p = at.get(E[i]), q = at.get(E[i + 1]), g = rings.get(root(E[i])), c = p[0] * q[1] - p[1] * q[0];
    g.twice += c; g.x += c * (p[0] + q[0]); g.y += c * (p[1] + q[1]);
  }
  const outer = [], holes = [];
  let all = 0;
  for (const g of rings.values()) {
    if (!g.twice) continue;
    const n = g.pts.length, x = g.x / (3 * g.twice), y = g.y / (3 * g.twice), rs = g.pts.map((p) => Math.hypot(p[0] - x, p[1] - y)), mean = rs.reduce((s, r) => s + r, 0) / n, dev = Math.sqrt(rs.reduce((s, r) => s + (r - mean) ** 2, 0) / n);
    /* Round: all corners at one distance, and as large as a regular polygon of so many corners. The corners of a rounded square are at one distance too. */
    const ring = { x, y, d: 2 * mean, area: Math.abs(g.twice) / 2, box: g.box, round: n >= 8 && dev < 0.06 * mean && Math.abs(g.twice) > 0.97 * n * Math.sin(2 * Math.PI / n) * mean * mean };
    if (g.twice > 0) { outer.push(ring); all += ring.area; } else if (ring.round) holes.push(ring);
  }
  F.holes = holes.length;
  const main = outer.reduce((a, b) => (a && a.area >= b.area ? a : b), null), fill = (box, area) => area / ((box[2] - box[0]) * (box[3] - box[1]));
  if (main && main.area > 0.7 * all) {
    F.round = main.round;
    /* A pad that happens to lie level with the mount must not move its middle. A mount that a slot cuts in two is in pieces as well, but those fill one rectangle. */
    if (outer.length > 1 && fill(main.box, main.area) > 1.25 * fill(F.box, all)) F.box = main.box;
  }
  const c = boltCircle(holes);
  if (c) F.circle = { holes: c.n, diameter: 2 * c.r, hole: c.d, at: [F.c[0] + c.x * F.u[0] + c.y * F.w[0], F.c[1] + c.x * F.u[1] + c.y * F.w[1], F.c[2] + c.x * F.u[2] + c.y * F.w[2]] };
}
/* Equal holes on one circle, all the way round it: the circle through three of them that most others lie on, so the hole of a locating pin or a second
   pattern does not hide it. Half of the equal holes must be on it, because a plate full of suction holes has circles in it too. No gap may be wider
   than 150 degrees, because three of the four corners of a plate lie on a circle as well. */
function boltCircle(holes) {
  let best = null;
  if (holes.length > 500) return best;
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i], equal = holes.filter((g) => Math.abs(g.d - h.d) <= 0.04 * h.d);
    if (equal.length < 3 || equal.length > 60) continue;
    for (let j = equal.indexOf(h) + 1; j < equal.length; j++) for (let k = j + 1; k < equal.length; k++) {
      const ax = equal[j].x - h.x, ay = equal[j].y - h.y, bx = equal[k].x - h.x, by = equal[k].y - h.y, a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, den = 2 * (ax * by - ay * bx);
      if (Math.abs(den) < 1e-6 * (a2 + b2)) continue;          /* three in a row */
      const x = h.x + (by * a2 - ay * b2) / den, y = h.y + (ax * b2 - bx * a2) / den, r = Math.hypot(h.x - x, h.y - y);
      if (r < 0.75 * h.d) continue;
      const on = equal.filter((g) => Math.abs(Math.hypot(g.x - x, g.y - y) - r) <= 0.02 * r), n = on.length;
      const turns = on.map((g) => Math.atan2(g.y - y, g.x - x)).sort((a, b) => a - b);
      if (n * 2 < equal.length || turns.some((a, i) => (i ? a - turns[i - 1] : a + 2 * Math.PI - turns[n - 1]) > 150 * RAD)) continue;
      if (!best || n > best.n || (n === best.n && r < 0.98 * best.r)) best = { n, x, y, r, d: h.d };
    }
  }
  return best;
}

/* loose triangles to a model: everything that does not depend on the unit or the mount. The loose triangles are used up. */
export function build(soup, opt = {}) {
  const tick = opt.onProgress || (() => {}), { format } = soup;
  const M = weld(soup.positions, soup.count, (f) => tick(f * 0.4, 'weld'));
  if (M.noise > soup.count / 2) fail('numbers', { format, detail: 'range' });          /* most of it is not a place in space: this is no shape */
  tick(0.4, 'edges'); link(M);
  if (adopt(M)) link(M);
  if (!M.T) fail('empty', { format, skipped: M.skipped + (soup.badFaces || 0) });
  settle(M);
  Object.assign(M, { format, variant: soup.variant, bytes: soup.bytes, unit: soup.unit || null, total: 0, skipped: M.skipped + (soup.badFaces || 0), flatAbove: opt.flatAbove >= 0 ? opt.flatAbove : 400000, cache: {} });
  for (let t = 0; t < M.T; t++) M.total += M.area[t];
  /* bounds of what is kept, and the middle of all vertices: a place that is inside the outline from any side */
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], mean = [0, 0, 0];
  for (let i = 0; i < M.V * 3; i += 3) for (let c = 0; c < 3; c++) { const x = M.v[i + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; mean[c] += x; }
  M.min = lo; M.max = hi; M.mean = mean.map((x) => x / M.V); M.diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  tick(0.52, 'shells'); shells(M);
  tick(0.6, 'voxels'); voxelise(M, (f) => tick(0.6 + f * 0.2, 'voxels'));
  tick(0.8, 'winding'); orient(M);
  if (soup.perhapsCut && !M.closed) fail('truncated', { format, triangles: null, read: soup.count });
  tick(0.9, 'faces'); flats(M);
  for (const k of ['flip', 'many', 'shell', 'noise', 'eps', 'nb', 'comp']) delete M[k];          /* only needed to get here */
  tick(1, 'faces');
  return M;
}
export async function load(input, opt = {}) {
  const tick = opt.onProgress || (() => {});
  const soup = await read(input, Object.assign({}, opt, { onProgress: (f) => tick(f * 0.3, 'read') }));
  return build(soup, Object.assign({}, opt, { onProgress: (f, s) => tick(0.3 + f * 0.7, s) }));
}

/* ---------- unit ---------- */
const metres = (unit) => (typeof unit === 'number' && unit > 0 && unit < Infinity ? unit : own(UNITS, unit) || fail('bad-request', { detail: 'unit' }));
/* A 3MF file says its unit. STL and OBJ do not, so the size decides: a tool for a 60 mm mount is some 30 to 600 mm long. It is certain only where one
   unit gives such a tool and no other does; about anything else the page asks. */
export function proposeUnit(M) {
  const D = Math.max(M.max[0] - M.min[0], M.max[1] - M.min[1], M.max[2] - M.min[2]);
  const longest = { mm: D, cm: D * 10, m: D * 1000, in: D * 25.4 };          /* the longest side in millimetres under each reading */
  if (M.unit) return { unit: M.unit, sure: true, from: 'file', longest };
  let unit = 'mm', sure = D > 60 && D <= 600;          /* 24 to 60 may be centimetres */
  if (D < 1.18) { unit = 'm'; sure = D >= 0.03 && D <= 0.6; } else if (D < 24) { unit = 'in'; sure = false; }          /* inches or centimetres */
  return { unit, sure: sure && M.format !== '3mf', from: 'size', longest };          /* a 3MF without a unit names one that nobody knows */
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
    const n = own(AXES, String(mount.axis).toLowerCase());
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
  for (const F of M.faces) {
    if (!F.seen) continue;          /* a face inside the tool is not bolted to anything */
    const o = F.circle ? F.circle.at : F.mid, g = against(M, F.n, o, 0.5 / mm), L = F.long * mm, W = F.short * mm, D = g.depth * mm, R = g.side * mm;
    /* a spigot or pins a few millimetres proud of the face go into the module and cost little; anything 6 mm behind it is in the way */
    let score = (g.blocked <= 0.005 ? 1 : g.blocked <= 0.02 ? 0.7 : g.blocked <= 0.1 ? 0.2 : 0.03) * (1 - Math.min(0.3, g.behind));
    if (F.circle) score *= 1.5;
    /* Holes on a circle of the size of a mount say what the face is for, however wide the plate round them is. Without them its size and place must say it. */
    if (!F.circle || F.circle.diameter * mm < 20 || F.circle.diameter * mm > 160) {
      const q = Math.log(Math.sqrt(L * W) / 60);
      score *= (0.35 + 0.65 * Math.exp(-q * q / 1.28)) * (D + 30) / (D + 30 + Math.max(0, R - 30));
    }
    if (W < 3 || F.area * mm * mm < 20) score *= 0.1;
    /* A strip beside a broad face is the edge of a plate or of a rib. Not so when the broad face is mostly air, as on a hook cut from a plate, or when
       the plate is a long bar, which hangs from its end. */
    if (W < 12.5 && L >= 4 * W && D < 2 * L) { const broad = M.faces.find((G) => Math.abs(dot(G.n, F.w)) > 0.99); if (broad && broad.fill > 0.6) score *= 0.15; }
    score *= Math.min(1, F.fill / 0.5);
    if (W >= 45 && F.fill >= 0.5) score *= 1.25;
    if (F.round) score *= 1.15;
    if (F.sheet) score *= 0.85;
    /* many designers draw the tool with the mount at the origin of the file */
    const d = dot(F.n, F.c), off = dot(F.n, F.mid);
    if (Math.abs(d) <= 0.05 / mm && Math.sqrt(Math.max(0, dot(F.mid, F.mid) - off * off)) <= F.short / 2) score *= 1.15;
    list.push({ mount: { face: F.index }, score, behind: g.behind, blocked: g.blocked, depth: g.depth });
  }
  /* A rim that stands a few millimetres round a good face is what touches the arm, and the face is the floor of its recess. */
  for (const e of list.slice().sort((a, b) => b.score - a.score).slice(0, 4)) {
    const F = M.faces[e.mount.face], o = F.circle ? F.circle.at : F.mid;
    for (const r of list) {
      const G = M.faces[r.mount.face], p = [G.mid[0] - o[0], G.mid[1] - o[1], G.mid[2] - o[2]], up = dot(p, F.n);
      if (dot(F.n, G.n) > 0.9995 && up * mm > 0.05 && up * mm <= 6.5 && G.long >= F.long && Math.sqrt(Math.max(0, dot(p, p) - up * up)) < 0.1 * F.short && r.blocked <= 0.005) r.score = Math.max(r.score, 1.05 * e.score);
    }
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
    if (l > 0.9995 && fits([c / l, s / l], 1.01)) pick = [c / l, s / l];          /* an axis that only leans towards the mount plane says nothing about it */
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
export const toTool = (P, p) => { const m = P.matrix; return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; };
export const toFile = (P, p) => P.origin.map((o, k) => o + (P.x[k] * p[0] + P.y[k] * p[1] + P.z[k] * p[2]) / P.metres);
const turn = (P, n) => [dot(P.x, n), dot(P.y, n), dot(P.z, n)];

/* the flat faces as the page lists them: metres, tool frame, largest first */
export function faces(M, P) {
  const s = P.metres;
  return M.faces.map((F) => {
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
  const { tv } = P, { idx, faceOf, T, V } = M, top = P.bounds[1][2], len = P.size[2], s = P.metres;
  const wrong = () => fail('bad-request', { detail: 'working' }), spot = (p) => (Array.isArray(p) && p.length > 2 && p.slice(0, 3).every(Number.isFinite) ? p.slice(0, 3) : wrong());
  const ahead = (d) => { const k = Math.abs(d[0]) >= Math.abs(d[1]) && Math.abs(d[0]) >= Math.abs(d[2]) ? 0 : Math.abs(d[1]) >= Math.abs(d[2]) ? 1 : 2; return d[k] < 0 ? d.map((x) => 0 - x) : d; };          /* an edge has two directions: the one along the axis */
  const fromFace = (f) => {
    const F = M.faces[f] || wrong(), n = turn(P, F.n), long = F.long * s, short = F.short * s, w = { kind: long < 0.006 ? 'point' : short < 0.004 && long >= 4 * short ? 'edge' : 'plane', at: toTool(P, F.mid), face: f, normal: n };
    if (w.kind === 'edge') { w.size = [long, 0.002]; w.along = ahead(turn(P, F.u)); }
    if (w.kind === 'plane') w.size = [long, short];
    if (w.kind === 'plane' && Math.abs(n[2]) > 0.94) {          /* square to the tool's axis: measured along the tool's own x and y */
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let h = 0; h < T * 3; h++) if (faceOf[(h / 3) | 0] === f) for (let c = 0; c < 3; c++) { const x = tv[idx[h] * 3 + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; }
      w.size = [hi[0] - lo[0], hi[1] - lo[1]]; w.at = lo.map((x, c) => (x + hi[c]) / 2);
    }
    return w;
  };
  if (pick) {
    if (Number.isInteger(pick.face)) return fromFace(pick.face);
    if (Number.isInteger(pick.triangle)) {
      const t = pick.triangle;
      if (t < 0 || t >= T) wrong();
      if (faceOf[t] >= 0) return fromFace(faceOf[t]);
      const [a, b, c] = [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3];
      return { kind: 'point', at: pick.at ? spot(pick.at) : [0, 1, 2].map((k) => (tv[a + k] + tv[b + k] + tv[c + k]) / 3), triangle: t };
    }
    if (pick.kind === 'point') return { kind: 'point', at: spot(pick.at) };
    if (pick.kind !== 'edge') wrong();
    const a = spot(pick.from), b = spot(pick.to), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-9;
    return { kind: 'edge', at: a.map((x, k) => (x + b[k]) / 2), size: [l, 0.002], along: a.map((x, k) => (b[k] - x) / l) };
  }
  /* nothing picked: a flat face at the far end that looks away from the arm, else whatever reaches farthest */
  let best = -1;
  const cos = Math.cos(20 * RAD), reach = Math.max(0.001, 0.01 * len);
  for (const F of M.faces) if (F.seen && turn(P, F.n)[2] >= cos && top - toTool(P, F.c)[2] <= reach && (best < 0 || F.area > M.faces[best].area)) best = F.index;
  if (best >= 0) return Object.assign(fromFace(best), { auto: true });
  const band = Math.max(0.0005, 0.005 * len), tip = 2e-5 + 1e-5 * len, end = [];
  let sx = 0, sy = 0, n = 0;
  for (let i = 0; i < V * 3; i += 3) {
    if (tv[i + 2] < top - band) continue;
    end.push(i);
    if (tv[i + 2] >= top - tip) { sx += tv[i]; sy += tv[i + 1]; n++; }
  }
  /* A sharp blade: the far end is long and thin, whichever way it lies. Its ends are the place farthest from any one place, and the place farthest from that. */
  const farthest = (from) => { let d = -1, at = from; for (const i of end) { const e = Math.hypot(tv[i] - tv[from], tv[i + 1] - tv[from + 1]); if (e > d) { d = e; at = i; } } return at; };
  const a = farthest(end[0]), b = farthest(a), dx = tv[b] - tv[a], dy = tv[b + 1] - tv[a + 1], L = Math.hypot(dx, dy);
  let w0 = 0, w1 = 0;
  for (const i of end) { const w = ((tv[i + 1] - tv[a + 1]) * dx - (tv[i] - tv[a]) * dy) / L; if (w < w0) w0 = w; if (w > w1) w1 = w; }
  if (L >= 0.01 && w1 - w0 <= L / 4) return { kind: 'edge', at: [(tv[a] + tv[b]) / 2, (tv[a + 1] + tv[b + 1]) / 2, top], size: [L, 0.002], along: ahead([dx / L, dy / L, 0]), auto: true };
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
function sample(M, count) {
  const key = 'pts' + count;
  if (M.cache[key]) return M.cache[key];
  const { nrm, grid, min } = M;
  let hs = 1024; while (hs < count * 4) hs *= 2;
  const head = new Int32Array(hs), mask = hs - 1;
  let best = null;
  for (const times of [16, 32, 64]) {
    const C = candidates(M, count * times), { n, pos, nor, tri, vis } = C, next = new Int32Array(n);
    const run = (r) => {
      const inv = 1 / r, r2 = r * r, keep = [];
      head.fill(-1);
      for (let i = 0; i < n; i++) {
        if (vis[i] === 0) continue;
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
    let r = 0.8 * Math.sqrt(M.total / count);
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
    if (best.ids.length >= count * 0.97 && (shown * n / Math.max(asked, 1) >= count * 6 || shown >= count * 6)) break;
  }
  return (M.cache[key] = { ids: Int32Array.from(best.ids), r: best.r });
}
/* the points in the tool frame, from the mount outward. flags: 1 where a point is on the working part.
   The mount face has its points too, as in the site's own five files. */
export function points(M, P, work, opt = {}) {
  const count = opt.count > 0 ? Math.min(200000, Math.ceil(opt.count)) : 5000, S = sample(M, count), C = M.cache.cand, n = S.ids.length, m = P.matrix, s = P.metres;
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
/* metres, square metres, cubic metres, tool frame. volume and centre are null unless the surface is closed and no place is inside two bodies at once.
   overlap says whether some are: true, false, or null where that is not known, because the surface is open or the file too large. */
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
