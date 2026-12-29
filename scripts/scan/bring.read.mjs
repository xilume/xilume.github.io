/* Reads the 3D file of a maker for bring.mjs: STL, OBJ, 3MF, PLY or GLB as loose triangles, with the parts, colours and pictures that are in the file.

     const file = await open(bytes, name, { beside });     beside(name): the bytes of a file that lies next to it (.mtl, pictures), or null

   { format, unit (or null), count, positions } and, where the file has them, { body, names, mat, mats, uv, images, tint, normals }: which part a triangle
   belongs to, its material (glTF, textures name an image by index), its picture, the colour of its corners, the light on its corners.
   STL, OBJ and 3MF are read by toolplace/mesh.mjs, the reader of the page on which makers open their file; here only the colours are looked up.
   When a file cannot be used, Stop is thrown with one plain sentence for us, and in maker { zh, en } what to write to the person who sent it, where only
   that person can help. No page, no network, no packages. */
import * as mesh from '../../toolplace/mesh.mjs';

export class Stop extends Error { constructor(text, maker = null) { super(text); this.maker = maker; } }
export const stop = (text, maker) => { throw new Stop(text, maker); };
const halt = (e, name) => stop(says(e, name), tells(e, name));
export const n0 = (v) => Math.round(v).toLocaleString('en-US');
export const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const r4 = (v) => +(+v).toFixed(4);
/* '#1f56a8' as a colour, and a glTF material of one colour */
export const web = (s) => { const m = /^#?([0-9a-f]{6})/i.exec(String(s).trim()); return m ? [0, 2, 4].map((i) => linear(parseInt(m[1].slice(i, i + 2), 16) / 255)) : null; };
export const stuff = (c, metal = 0, rough = 0.5, more = {}) => ({ pbrMetallicRoughness: { baseColorFactor: [...c.map(r4), 1], metallicFactor: metal, roughnessFactor: rough }, ...more });

/* ---------- what went wrong, in words ---------- */
const KIND = { step: 'STEP', iges: 'IGES', sldprt: 'SolidWorks', f3d: 'Fusion', parasolid: 'Parasolid', acis: 'ACIS', inventor: 'Inventor', catia: 'CATIA', prt: 'Creo or NX', solidedge: 'Solid Edge', jt: 'JT', '3dm': 'Rhino', skp: 'SketchUp', dwg: 'DWG', dxf: 'DXF', fcstd: 'FreeCAD', scad: 'OpenSCAD', brep: 'BREP', usd: 'USD', blend: 'Blender', fbx: 'FBX', dae: 'Collada', amf: 'AMF', '3ds': '3DS', gltf: 'glTF', gcode: 'G-code', zip: 'ZIP', pdf: 'PDF', vrml: 'VRML', x3d: 'X3D' };
const a = (kind) => (/^([AIOX]|FBX)/.test(kind) ? 'an ' : 'a ') + kind;
const PICTURE = /^(png|jpe?g|webp|gif|heic|heif|bmp|tiff?|svg|avif)$/;
/* what went wrong in the reader, as one sentence */
export function says(e, name = 'The file') {
  if (e instanceof Stop) return e.message;
  const d = e.data || {}, f = String(d.format || '');
  switch (e.code) {
    case 'unsupported':
      if (PICTURE.test(f)) return `${name} is a picture and not a 3D file.`;
      if (f === 'zip') return `${name} is a ZIP: unpack it and give the 3D file inside.`;
      if (f === 'page') return `${name} is a web page and not a 3D file: the link may ask for a login, or its page was saved in place of the file. Ask the maker to attach the file itself.`;
      return KIND[f] ? `${name} is ${a(KIND[f])} file: export it as STL, OBJ or 3MF first, or ask the maker for one of these.` : `${name} is not a 3D file that can be read here: STL, OBJ, 3MF, PLY or GLB is needed.`;
    case 'truncated': return `${name} is cut short${d.triangles && d.read ? `: it says ${n0(d.triangles)} triangles and holds ${n0(d.read)}` : ''}. Ask the maker to send it again.`;
    case 'broken': return `${name} is damaged and cannot be opened. Ask the maker to save it again, or to send an STL.`;
    case 'numbers': return d.detail === 'comma' ? `${name} writes some decimals with a comma and some with a point, so its numbers cannot be told apart. Ask for a new export.` : `${name} holds places that are not numbers. Ask for a new export.`;
    case 'empty': return `${name} holds no surface. Ask the maker to export the solid body.`;
    case 'too-large': return `${name} is larger than ${n0(d.limit / 1e6)} MB. Ask for a coarser export: 0.1 mm is enough for the shape.`;
    case 'too-many-triangles': return `${name} has more than ${n0(d.limit)} triangles. Ask for a coarser export: 0.1 mm is enough for the shape.`;
    default: return `${name} could not be read (${e.code || e.message}).`;
  }
}
/* the same for the maker, ready to be passed on: what to send instead */
export function tells(e, name = 'The file') {
  const d = e.data || {}, f = String(d.format || ''), both = (zh, en) => ({ zh: `${name} ${zh}`, en: `${name} ${en}` }), coarse = ['请导出得粗一些，精度 0.1 mm 就够', 'Please export it more coarsely: 0.1 mm is fine enough.'];
  switch (e.code) {
    case 'unsupported':
      if (f === 'zip') return null;
      if (f === 'page') return both('是一个网页，不是 3D 文件，下载时可能要登录。请把 3D 文件直接放进附件', 'is a web page and not a 3D file, perhaps because the link asks for a login. Please attach the 3D file itself.');
      if (KIND[f]) return both(`是 ${KIND[f]} 文件，我们这里打不开。请在 CAD 软件里导出成 STL、OBJ 或 3MF，精度 0.1 mm 就够`, `is ${a(KIND[f])} file, which cannot be opened here. Please export it as STL, OBJ or 3MF; 0.1 mm is fine enough.`);
      return both('不是 3D 文件，或者我们这里打不开。请发 STL、OBJ、3MF、PLY 或 GLB 文件', 'is not a 3D file, or not one that can be opened here. Please send an STL, OBJ, 3MF, PLY or GLB file.');
    case 'truncated': return both('没有传完整。请再发一次', 'arrived incomplete. Please send it again.');
    case 'numbers': return both('里有些坐标读不出数字。请重新导出', 'holds places that cannot be read as numbers. Please export it again.');
    case 'empty': return both('里没有表面。请导出实体', 'holds no surface. Please export the solid body.');
    case 'too-large': return both(`超过 ${n0(d.limit / 1e6)} MB。${coarse[0]}`, `is larger than ${n0(d.limit / 1e6)} MB. ${coarse[1]}`);
    case 'too-many-triangles': return both(`的三角形超过 ${n0(d.limit)} 个。${coarse[0]}`, `has more than ${n0(d.limit)} triangles. ${coarse[1]}`);
    default: return both('已损坏，打不开。请重新保存一次，或者发 STL', 'is damaged and cannot be opened. Please save it again, or send an STL.');
  }
}
const letters = (b, s = 0, e = b.length) => new TextDecoder('latin1').decode(b.subarray(s, e));
/* the materials of a file, each kept once */
const shelf = () => { const mats = [], at = new Map(); return { mats, put(key, make) { let i = at.get(key); if (i === undefined) { at.set(key, i = mats.length); mats.push(make()); } return i; } }; };

/* beside(name): the bytes of a file that lies next to this one (the .mtl of an OBJ, its pictures), or null */
export async function open(bytes, name = 'the file', { beside = () => null } = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), start = letters(b, 0, Math.min(8, b.length));
  if (b.length > mesh.LIMITS.bytes) halt({ code: 'too-large', data: { limit: mesh.LIMITS.bytes } }, name);
  if (/^(\u00ef\u00bb\u00bf)?\s*<(!doctype html|html|head|body)\b/i.test(letters(b, 0, Math.min(256, b.length)))) halt({ code: 'unsupported', data: { format: 'page' } }, name);
  if (start.startsWith('glTF')) return readGlb(b, name);
  if (/^ply\r?\n/.test(start)) return readPly(b, name, beside);
  let file; try { file = await mesh.read(b, { name }); } catch (e) { throw e instanceof mesh.MeshError ? new Stop(says(e, name), tells(e, name)) : e; }
  file.notes = []; file.name = name;
  try { if (file.format === 'stl') dressStl(b, file); else if (file.format === 'obj') await dressObj(b, file, beside); else await dress3mf(b, file); } catch (e) { file.notes.push('the colours in the file could not be read'); }
  return file;
}
/* what a second look at the file found, if it saw the same triangles as the reader */
function wear(file, n, more) { if (n === file.count) Object.assign(file, more); else file.notes.push('the colours in the file could not be matched with its surface'); }

function dressStl(b, file) {
  const n = file.count, s = shelf(), mat = new Int32Array(n).fill(-1);
  if (file.variant === 'binary') {
    /* two habits for the two spare bytes of a triangle: Magics (red first, bit 15 off) and the others (blue first, bit 15 on) */
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), c = letters(b, 0, 80).indexOf('COLOR='), base = c >= 0 ? [b[c + 6], b[c + 7], b[c + 8]] : null; let own = 0;
    for (let t = 0; t < n; t++) {
      const a = d.getUint16(84 + t * 50 + 48, true), x = a & 31, y = a >> 5 & 31, z = a >> 10 & 31, on = base ? !(a & 0x8000) && a : a & 0x8000; if (on) own++;
      const rgb = on ? (base ? [x, y, z] : [z, y, x]).map((v) => v / 31) : base ? base.map((v) => v / 255) : null;
      if (rgb) mat[t] = s.put(rgb.map((v) => Math.round(v * 31)).join(), () => stuff(rgb.map(linear)));
    }
    if ((own || base) && s.mats.length <= 64) Object.assign(file, { mat, mats: s.mats });
    return;
  }
  const body = new Int32Array(n), names = []; let t = 0;
  for (const m of letters(b).matchAll(/^[ \t]*(?:(endloop)|solid\b[ \t]*([^\r\n]*))/gim)) { if (!m[1]) names.push(m[2].trim()); else { if (t < n) body[t] = Math.max(0, names.length - 1); t++; } }
  if (names.length > 1) wear(file, t, { body, names });
}

async function dressObj(b, file, beside) {
  const n = file.count, s = shelf(), text = letters(b), mat = new Int32Array(n).fill(-1), body = new Int32Array(n), names = [''], bodies = new Map([['', 0]]), images = [], P = file.positions;
  const vs = [], cs = [], ts = [], uv = new Float32Array(n * 6), tint = new Float32Array(n * 9), kit = new Map(); let t = 0, now = -1, group = 0, tex = false, painted = false;
  const picture = async (line) => { const f = line.trim().replace(/^(-\w+\s+[-\d.\s]+)+/, '').replace(/^.*[\\/]/, ''), data = f && await beside(f), type = data && kindOf(data); if (!type) return -1; images.push({ bytes: data, type }); return images.length - 1; };
  const library = async (f) => {
    const data = await beside(f.replace(/^.*[\\/]/, '')); if (!data) { file.notes.push(`the colours are in ${f.replace(/^.*[\\/]/, '')}, and that file does not lie next to the OBJ`); return; }
    let m = null; const done = () => { if (m) kit.set(m.name, m); };
    for (const line of letters(data).split(/\r?\n/)) {
      const [, key, rest] = /^\s*(\S+)\s*(.*)$/.exec(line) || []; if (!key) continue; const v = rest.trim().split(/\s+/).map(Number);
      if (key === 'newmtl') { done(); m = { name: rest.trim(), Kd: [0.8, 0.8, 0.8], d: 1, metal: 0, rough: 0.5, map: -1 }; }
      else if (!m) continue; else if (key === 'Kd' && v.length > 2) m.Kd = v.slice(0, 3); else if (key === 'd') m.d = v[0]; else if (key === 'Tr') m.d = 1 - v[0]; else if (key === 'Pm') m.metal = v[0]; else if (key === 'Pr') m.rough = v[0]; else if (key === 'map_Kd') m.map = await picture(rest);
    }
    done();
  };
  const use = (name) => { const m = kit.get(name); return m ? s.put(name, () => { const g = metalByName(name, stuff(m.map < 0 ? m.Kd.map(linear) : [1, 1, 1], Math.min(1, m.metal || 0), Math.min(1, Math.max(0.05, m.rough || 0.5)))); if (m.map >= 0) { g.pbrMetallicRoughness.baseColorTexture = { index: m.map }; tex = true; } return see(g, m.d); }) : -1; };
  const part = (name) => { if (!bodies.has(name)) { bodies.set(name, names.length); names.push(name); } group = bodies.get(name); };
  for (let i = 0; i < text.length;) {
    let e = text.indexOf('\n', i); if (e < 0) e = text.length; let line = text.slice(i, e); i = e + 1;
    while (/\\\r?$/.test(line) && i < text.length) { e = text.indexOf('\n', i); if (e < 0) e = text.length; line = line.replace(/\\\r?$/, ' ') + text.slice(i, e); i = e + 1; }
    const w = line.trim().split(/\s+/);
    if (w[0] === 'v') { vs.push(Math.fround(+w[1].replace(',', '.')), Math.fround(+w[2].replace(',', '.')), Math.fround(+w[3].replace(',', '.'))); if (w.length >= 7) { painted = true; cs[vs.length / 3 - 1] = w.slice(-3).map((v) => linear(+v > 1 ? +v / 255 : +v)); } }
    else if (w[0] === 'vt') ts.push(+w[1], 1 - (+w[2] || 0));
    else if (w[0] === 'usemtl') now = use(line.trim().slice(6).trim());
    else if (w[0] === 'o' || w[0] === 'g') part(line.trim().slice(1).trim());
    else if (w[0] === 'mtllib') await library(line.trim().slice(6).trim());
    else if (w[0] === 'f') {
      const ref = []; let ok = true;
      for (const x of w.slice(1)) { if (x[0] === '#') break; const [a, c] = x.split('/'), at = +a < 0 ? vs.length / 3 + +a : +a - 1, tv = c ? (+c < 0 ? ts.length / 2 + +c : +c - 1) : -1; if (!(at >= 0 && at < vs.length / 3)) ok = false; ref.push([at, tv]); }
      if (!ok || ref.length < 3) continue;
      for (let k = 0; k < ref.length - 2; k++, t++) {
        if (t >= n) continue; mat[t] = now; body[t] = group;
        for (let c = 0; c < 3; c++) {          /* a face with many corners was cut in an order of its own: each corner is found by its place */
          const o = t * 9 + c * 3, r = ref.length === 3 ? ref[c] : ref.find(([a]) => vs[a * 3] === P[o] && vs[a * 3 + 1] === P[o + 1] && vs[a * 3 + 2] === P[o + 2]) || ref[c];
          if (r[1] >= 0) { uv[t * 6 + c * 2] = ts[r[1] * 2] || 0; uv[t * 6 + c * 2 + 1] = ts[r[1] * 2 + 1] || 0; }
          tint.set(cs[r[0]] || [1, 1, 1], o);
        }
      }
    }
  }
  wear(file, t, { mat, mats: s.mats, ...(new Set(body).size > 1 ? { body, names } : {}), ...(tex ? { uv, images } : {}), ...(painted ? { tint } : {}) });
}

/* a ZIP, unpacked: name to bytes. The reader has looked at its checksums before */
async function unzip(b, want) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), out = new Map(); let e = b.length - 22; while (e > 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  for (let i = d.getUint32(e + 16, true), k = d.getUint16(e + 10, true); k > 0; k--) {
    const nl = d.getUint16(i + 28, true), name = '/' + new TextDecoder().decode(b.subarray(i + 46, i + 46 + nl)).replace(/\\/g, '/').replace(/^\/+/, ''), size = d.getUint32(i + 20, true), at = d.getUint32(i + 42, true);
    if (want.test(name)) { const s = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = b.subarray(s, s + size); out.set(name, d.getUint16(i + 10, true) ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : raw); }
    i += 46 + nl + d.getUint16(i + 30, true) + d.getUint16(i + 32, true);
  }
  return out;
}
async function dress3mf(b, file) {
  const parts = await unzip(b, /\.model$|\/Metadata\/(model_settings|project_settings)\.config$/i), s = shelf(), objects = new Map(), items = [], paints = new Map(), dec = new TextDecoder();
  const attrs = (t) => { const o = {}; for (const m of t.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) o[m[1].replace(/^.*:/, '')] = m[2]; return o; };
  for (const [path, bytes] of parts) {
    if (!/\.model$/i.test(path)) continue; if (bytes.length > 3e8) throw new Error('large'); let o = null, group = null;
    for (const m of dec.decode(bytes).matchAll(/<(?:\w+:)?(object|basematerials|base|colorgroup|color|triangle|component|item)\b([^>]*)>|<\/(?:\w+:)?object>/g)) {
      const tag = m[1]; if (!tag) { o = null; continue; }
      if (tag === 'triangle') { if (o) { const a = /\bpid\s*=\s*"(\d+)"/.exec(m[2]), p = /\bp1\s*=\s*"(\d+)"/.exec(m[2]); o.paint.push(p || a ? `${path}#${a ? a[1] : o.pid}#${p ? p[1] : 0}` : ''); } continue; }
      const a = attrs(m[2]), file2 = a.path ? '/' + a.path.replace(/^\/+/, '') : path;
      if (tag === 'object') { o = { type: a.type || 'model', name: a.name || '', pid: a.pid, own: a.pid !== undefined ? `${path}#${a.pid}#${a.pindex || 0}` : '', paint: [], parts: [], key: a.id }; objects.set(path + '#' + a.id, o); if (/\/\s*$/.test(m[2])) o = null; }
      else if (tag === 'basematerials' || tag === 'colorgroup') group = { id: a.id, n: 0 }; else if (tag === 'base' || tag === 'color') { if (group) paints.set(`${path}#${group.id}#${group.n++}`, { rgb: web(a.displaycolor || a.color), name: a.name || '', alpha: /^#?[0-9a-f]{8}$/i.test(a.displaycolor || a.color || '') ? parseInt((a.displaycolor || a.color).slice(-2), 16) / 255 : 1 }); }
      else if (tag === 'component') { if (o) o.parts.push({ key: file2 + '#' + a.objectid, id: a.objectid }); } else items.push({ key: file2 + '#' + a.objectid, id: a.objectid });
    }
  }
  /* slicers keep the colour of a part beside the model: which filament it is printed with, and the colour of each filament */
  const spool = new Map(); let film = [];
  for (const [path, bytes] of parts) {
    if (/project_settings/i.test(path)) { try { film = JSON.parse(dec.decode(bytes)).filament_colour || []; } catch (e) { /* not that kind of file */ } }
    if (/model_settings/i.test(path)) for (const ob of dec.decode(bytes).matchAll(/<object id="(\d+)">([^]*?)<\/object>/g)) {
      const own = /^\s*(?:<metadata[^>]*>\s*)*?<metadata key="extruder" value="(\d+)"/.exec(ob[2]); if (own) spool.set(ob[1], +own[1]);
      for (const pt of ob[2].matchAll(/<part id="(\d+)"[^>]*>([^]*?)<\/part>/g)) { const x = /key="extruder" value="(\d+)"/.exec(pt[2]); if (x && +x[1]) spool.set(ob[1] + '/' + pt[1], +x[1]); else if (own) spool.set(ob[1] + '/' + pt[1], +own[1]); }
    }
  }
  const part = (key) => { const o = objects.get(key); return o && !/^(support|solidsupport|other)$/.test(o.type) ? o : null; }; let roots = items.filter((i) => part(i.key));
  if (!roots.length) { const used = new Set([...objects.values()].flatMap((o) => o.parts.map((p) => p.key))); roots = [...objects.keys()].filter((k) => part(k) && !used.has(k)).map((key) => ({ key, id: key.split('#')[1] })); }
  const n = file.count, mat = new Int32Array(n).fill(-1), body = new Int32Array(n), names = []; let t = 0;
  const emit = (o, root, id) => {
    if (o.paint.length) { const reel = film[(spool.get(`${root}/${id}`) || spool.get(root) || 0) - 1], k = names.push(o.name) - 1; for (const own of o.paint) { const key = own || o.own, p = key ? paints.get(key) : null; if (t < n) { body[t] = k; mat[t] = p && p.rgb ? s.put(key, () => see(metalByName(p.name, stuff(p.rgb)), p.alpha)) : web(reel || '') ? s.put(reel, () => stuff(web(reel))) : -1; } t++; } }
    for (const p of o.parts) { const c = part(p.key); if (c) emit(c, root, p.id); }
  };
  for (const r of roots) emit(part(r.key), r.id, r.id);
  wear(file, t, { mat, mats: s.mats, ...(names.length > 1 ? { body, names } : {}) });
}

const kindOf = (b) => (b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x52 && b[8] === 0x57 ? 'image/webp' : '');
const see = (g, alpha) => { if (alpha < 0.98) { g.pbrMetallicRoughness.baseColorFactor[3] = r4(Math.max(0.12, alpha)); g.alphaMode = 'BLEND'; } return g; };
/* a material that the file calls steel is steel, although CAD programs only write down its colour */
function metalByName(name, g) { const p = g.pbrMetallicRoughness; if (!p.metallicFactor && /steel|alumin|metal|chrome|brass|copper|bronze|zinc|nickel|titan|iron\b|stahl|messing|钢|铝|铜|铬|镍|锌|钛/i.test(name || '')) { p.metallicFactor = 0.95; p.roughnessFactor = Math.min(p.roughnessFactor, 0.36); } return g; }

function readPly(b, name, beside) {
  const cut = () => halt({ code: 'truncated', data: {} }, name), headEnd = letters(b, 0, Math.min(b.length, 65536)).search(/end_header\r?\n/); if (headEnd < 0) cut();
  const head = letters(b, 0, headEnd).split(/\r?\n/), at = b.indexOf(10, headEnd) + 1, elements = []; let form = '', picture = '';
  for (const line of head) { const w = line.trim().split(/\s+/); if (w[0] === 'format') form = w[1]; else if (w[0] === 'comment' && /^TextureFile$/i.test(w[1] || '')) picture = w.slice(2).join(' '); else if (w[0] === 'element') elements.push({ name: w[1], n: +w[2], props: [] }); else if (w[0] === 'property' && elements.length) elements.at(-1).props.push(w[1] === 'list' ? { name: w[4], list: w[2], type: w[3] } : { name: w[2], type: w[1] }); }
  const SIZE = { char: ['getInt8', 1], int8: ['getInt8', 1], uchar: ['getUint8', 1], uint8: ['getUint8', 1], short: ['getInt16', 2], int16: ['getInt16', 2], ushort: ['getUint16', 2], uint16: ['getUint16', 2], int: ['getInt32', 4], int32: ['getInt32', 4], uint: ['getUint32', 4], uint32: ['getUint32', 4], float: ['getFloat32', 4], float32: ['getFloat32', 4], double: ['getFloat64', 8], float64: ['getFloat64', 8] };
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), little = form === 'binary_little_endian', V = elements.find((e) => e.name === 'vertex'), F = elements.find((e) => e.name === 'face');
  if (!V || !(form === 'ascii' || little || form === 'binary_big_endian')) halt({ code: 'broken' }, name);
  if (!F || !F.n) stop(`${name} holds points and no surface. Ask the maker for a surface: STL, OBJ, 3MF or GLB.`, { zh: `${name} 只有点，没有表面。请发带表面的文件：STL、OBJ、3MF 或 GLB`, en: `${name} holds points and no surface. Please send a file with a surface: STL, OBJ, 3MF or GLB.` });
  if (F.n > mesh.LIMITS.triangles) halt({ code: 'too-many-triangles', data: { limit: mesh.LIMITS.triangles } }, name);
  let i = at; const words = form === 'ascii' ? letters(b, at).split(/\s+/).filter(Boolean) : null; let w = 0;
  const get = (type) => { if (words) { if (w >= words.length) cut(); return +words[w++]; } const [f, size] = SIZE[type] || halt({ code: 'broken' }, name); if (i + size > b.length) cut(); const v = d[f](i, little); i += size; return v; };
  const px = V.props.findIndex((p) => p.name === 'x'), rx = V.props.findIndex((p) => /^(diffuse_)?red$/.test(p.name)), ux = V.props.findIndex((p) => /^(s|u|texture_u)$/.test(p.name)), whole = rx >= 0 && !/float|double/.test(V.props[rx].type); if (px < 0) halt({ code: 'broken' }, name);
  const pos = new Float32Array(V.n * 3), rgb = rx >= 0 ? new Float32Array(V.n * 3) : null, st = ux >= 0 ? new Float32Array(V.n * 2) : null, tri = [], fuv = []; let any = false;
  for (const e of elements) for (let k = 0; k < e.n; k++) {
    const row = e.props.map((p) => { if (!p.list) return get(p.type); const n = get(p.list), a = []; if (!(n >= 0 && n < 1e6)) cut(); for (let q = 0; q < n; q++) a.push(get(p.type)); return a; });
    if (e === V) { for (let c = 0; c < 3; c++) { pos[k * 3 + c] = row[px + c]; if (rgb) rgb[k * 3 + c] = linear(whole ? row[rx + c] / 255 : row[rx + c]); } if (st) { st[k * 2] = row[ux]; st[k * 2 + 1] = 1 - row[ux + 1]; } }
    else if (e === F) { const li = row.findIndex((r, q) => Array.isArray(r) && /^vertex_ind/.test(e.props[q].name)), tc = row.findIndex((r, q) => Array.isArray(r) && e.props[q].name === 'texcoord'), f = row[li]; if (!f || f.some((v) => !(v >= 0 && v < V.n))) halt({ code: 'broken' }, name); for (let q = 1; q + 1 < f.length; q++) { tri.push(f[0], f[q], f[q + 1]); const t = tc >= 0 && row[tc]; if (t && t.length === f.length * 2) { any = true; for (const z of [0, q, q + 1]) fuv.push(t[z * 2], 1 - t[z * 2 + 1]); } else fuv.push(0, 0, 0, 0, 0, 0); } }
  }
  const count = tri.length / 3; if (!count) halt({ code: 'empty' }, name);
  const file = { format: 'ply', name, count, bytes: b.length, unit: null, notes: [], positions: new Float32Array(count * 9) }, spread = (from, wide) => { const o = new Float32Array(tri.length * wide); for (let h = 0; h < tri.length; h++) for (let c = 0; c < wide; c++) o[h * wide + c] = from[tri[h] * wide + c]; return o; };
  file.positions = spread(pos, 3); if (rgb) { file.tint = spread(rgb, 3); }
  const pic = picture && (any || st) ? beside(picture.replace(/^.*[\\/]/, '')) : null, type = pic && kindOf(pic);
  if (type) { Object.assign(file, { uv: any ? Float32Array.from(fuv) : spread(st, 2), images: [{ bytes: pic, type }], mat: new Int32Array(count), mats: [stuff([1, 1, 1], 0, 0.8, {})] }); file.mats[0].pbrMetallicRoughness.baseColorTexture = { index: 0 }; delete file.tint; } else if (picture) file.notes.push(`its picture ${picture.replace(/^.*[\\/]/, '')} does not lie next to it`);
  return file;
}

const NUM = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const KEEP = ['KHR_materials_clearcoat', 'KHR_materials_sheen', 'KHR_materials_emissive_strength', 'KHR_materials_unlit', 'KHR_materials_specular', 'KHR_materials_ior'];
const times = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function readGlb(b, name) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), cut = () => halt({ code: 'truncated', data: {} }, name), broken = () => halt({ code: 'broken' }, name); let json = null, bin = new Uint8Array(0);
  if (b.length < 20 || d.getUint32(8, true) > b.length) cut(); if (d.getUint32(4, true) !== 2) stop(`${name} is an old kind of glTF. Ask for a new export.`, { zh: `${name} 是旧版 glTF 文件。请重新导出`, en: `${name} is an old kind of glTF file. Please export it again.` });
  for (let i = 12; i + 8 <= b.length;) { const n = d.getUint32(i, true), type = d.getUint32(i + 4, true); if (i + 8 + n > b.length) cut(); const part = b.subarray(i + 8, i + 8 + n); if (type === 0x4e4f534a && !json) { try { json = JSON.parse(new TextDecoder().decode(part)); } catch (e) { broken(); } } else if (type === 0x004e4942 && !bin.length) bin = part; i += 8 + n; }
  if (!json || !json.meshes) halt({ code: 'empty' }, name);
  const must = json.extensionsRequired || [], notes = []; if (must.some((x) => /draco|meshopt/i.test(x))) { const pack = must.some((x) => /draco/i.test(x)) ? 'Draco' : 'meshopt'; stop(`${name} is packed with ${pack}. Ask for the file without compression.`, { zh: `${name} 用 ${pack} 压缩过，我们这里打不开。请导出不压缩的文件`, en: `${name} is packed with ${pack} and cannot be opened here. Please export it without compression.` }); }
  const v = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const take = (i, wide, whole) => {
    const a = (json.accessors || [])[i], w = a && WIDE[a.type], num = a && NUM[a.componentType]; if (!a || !w || !num) broken(); const out = whole ? new Uint32Array(a.count) : new Float32Array(a.count * wide), [get, size, full] = num, k = a.normalized ? 1 / full : 1;
    const fill = (view, off, count, step, put) => { const at = (view.byteOffset || 0) + (off || 0), jump = view.byteStride || step; if (at + jump * (count - 1) + step > bin.length) cut(); for (let q = 0; q < count; q++) put(q, at + q * jump); };
    const row = (q, o) => { if (whole) out[q] = v[get](o, true); else for (let c = 0; c < wide; c++) out[q * wide + c] = c < w ? v[get](o + c * size, true) * k : 1; };
    if (a.bufferView !== undefined) fill(json.bufferViews[a.bufferView], a.byteOffset, a.count, w * size, row);
    if (a.sparse) { const S = a.sparse, [g2, s2] = NUM[S.indices.componentType], where = []; fill(json.bufferViews[S.indices.bufferView], S.indices.byteOffset, S.count, s2, (q, o) => { where[q] = v[g2](o, true); }); fill(json.bufferViews[S.values.bufferView], S.values.byteOffset, S.count, w * size, (q, o) => row(where[q], o)); }
    return out;
  };
  /* pictures, each once, only those that are used */
  const images = [], put = new Map(), image = (t) => {
    const T = (json.textures || [])[t.index] || {}, i = T.extensions && T.extensions.EXT_texture_webp ? T.extensions.EXT_texture_webp.source : T.source, m = (json.images || [])[i]; if (!m) return -1; if (put.has(i)) return put.get(i);
    let data = null; if (m.bufferView !== undefined) { const w = json.bufferViews[m.bufferView]; data = bin.slice(w.byteOffset || 0, (w.byteOffset || 0) + w.byteLength); } else if (/^data:[^,]*;base64,/.test(m.uri || '')) data = Uint8Array.from(atob(m.uri.split(',')[1]), (c) => c.charCodeAt(0));
    const type = data && kindOf(data); if (!type) { notes.push('one picture in the file could not be read'); put.set(i, -1); return -1; } images.push({ bytes: data, type }); put.set(i, images.length - 1); return images.length - 1;
  };
  const mats = (json.materials || []).map((m) => {
    const old = m.extensions && m.extensions.KHR_materials_pbrSpecularGlossiness, p = m.pbrMetallicRoughness || {}, base = old ? old.diffuseTexture : p.baseColorTexture, set = base ? base.texCoord || 0 : 0, bare = p.metallicFactor === undefined && !p.metallicRoughnessTexture;          /* left out, the metal factor counts as 1, and hardly anybody means that */
    const g = { pbrMetallicRoughness: { baseColorFactor: ((old ? old.diffuseFactor : p.baseColorFactor) || [1, 1, 1, 1]).map(r4), metallicFactor: old || bare ? 0 : r4(p.metallicFactor ?? 1), roughnessFactor: old ? r4(1 - (old.glossinessFactor ?? 0.5)) : r4(p.roughnessFactor ?? (bare ? 0.55 : 1)) } }, q = g.pbrMetallicRoughness;
    const ref = (t, more = {}) => { if (!t || (t.texCoord || 0) !== set) return null; const index = image(t), x = t.extensions && t.extensions.KHR_texture_transform; return index < 0 ? null : { index, ...(x ? { extensions: { KHR_texture_transform: { ...(x.offset ? { offset: x.offset } : {}), ...(x.scale ? { scale: x.scale } : {}), ...(x.rotation ? { rotation: x.rotation } : {}) } } } : {}), ...more }; };
    for (const [to, key, t, more] of [[q, 'baseColorTexture', base], [q, 'metallicRoughnessTexture', old ? null : p.metallicRoughnessTexture], [g, 'normalTexture', m.normalTexture, m.normalTexture && m.normalTexture.scale !== undefined ? { scale: m.normalTexture.scale } : {}], [g, 'emissiveTexture', m.emissiveTexture]]) { const r = ref(t, more); if (r) to[key] = r; }
    if (m.emissiveFactor && m.emissiveFactor.some((x) => x > 0)) g.emissiveFactor = m.emissiveFactor; if (m.alphaMode && m.alphaMode !== 'OPAQUE') { g.alphaMode = m.alphaMode; if (m.alphaCutoff !== undefined) g.alphaCutoff = m.alphaCutoff; } if (m.doubleSided) g.doubleSided = true;
    const ext = {}; for (const k of KEEP) if (m.extensions && m.extensions[k]) { const e = Object.fromEntries(Object.entries(m.extensions[k]).filter(([x]) => !/Texture$/.test(x))); ext[k] = e; } if (Object.keys(ext).length) g.extensions = ext;
    if (m.extensions && m.extensions.KHR_materials_transmission && (m.extensions.KHR_materials_transmission.transmissionFactor || 0) > 0.3) see(g, 0.3);
    g.set = set; g.named = !old && !base && !p.baseColorFactor; return metalByName(m.name, g);
  });
  /* every mesh where its node puts it */
  const jobs = [], kids = new Set((json.nodes || []).flatMap((n) => n.children || [])), first = json.scenes && json.scenes[json.scene || 0] ? json.scenes[json.scene || 0].nodes || [] : (json.nodes || []).map((_, i) => i).filter((i) => !kids.has(i));
  const walk = (i, m, depth) => {
    const n = (json.nodes || [])[i]; if (!n || depth > 64) return; let own = n.matrix;
    if (!own) { const [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0]; own = [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1]; }
    const M = times(m, own); if (n.mesh !== undefined && json.meshes[n.mesh]) for (const p of json.meshes[n.mesh].primitives || []) if ((p.mode ?? 4) >= 4 && p.attributes && p.attributes.POSITION !== undefined) jobs.push({ p, M, name: n.name || json.meshes[n.mesh].name || '', node: i });
    for (const c of n.children || []) walk(c, M, depth + 1);
  };
  for (const i of first) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0);
  let count = 0; for (const j of jobs) { const a = json.accessors[j.p.attributes.POSITION], n = j.p.indices === undefined ? a.count : json.accessors[j.p.indices].count; j.n = (j.p.mode ?? 4) === 4 ? Math.floor(n / 3) : Math.max(0, n - 2); count += j.n; }
  if (!count) halt({ code: 'empty' }, name); if (count > mesh.LIMITS.triangles) halt({ code: 'too-many-triangles', data: { limit: mesh.LIMITS.triangles } }, name);
  const file = { format: 'glb', name, count, bytes: b.length, unit: 'm', notes, extras: json.extras || null, positions: new Float32Array(count * 9), mat: new Int32Array(count).fill(-1), mats, images }, pictures = jobs.some((j) => j.p.material !== undefined && Object.keys(mats[j.p.material] || {}).concat(Object.keys((mats[j.p.material] || {}).pbrMetallicRoughness || {})).some((k) => /Texture$/.test(k))), nor = jobs.every((j) => j.p.attributes.NORMAL !== undefined) ? new Float32Array(count * 9) : null, uv = pictures ? new Float32Array(count * 6) : null, tint = jobs.some((j) => j.p.attributes.COLOR_0 !== undefined) ? new Float32Array(count * 9).fill(1) : null, body = new Int32Array(count), names = [], bodies = new Map(); let t = 0;
  for (const { p, M, name: called, node, n } of jobs) {
    const P = take(p.attributes.POSITION, 3), N = nor && take(p.attributes.NORMAL, 3), m = p.material === undefined ? -1 : p.material, us = 'TEXCOORD_' + ((mats[m] || {}).set || 0), U = uv && p.attributes[us] !== undefined ? take(p.attributes[us], 2) : null, C = tint && p.attributes.COLOR_0 !== undefined ? take(p.attributes.COLOR_0, 3) : null, I = p.indices === undefined ? null : take(p.indices, 1, true), mode = p.mode ?? 4;
    const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]), flip = det < 0, lim = P.length / 3; if (!bodies.has(node)) { bodies.set(node, names.length); names.push(called); }
    for (let k = 0; k < n; k++, t++) {
      const raw = mode === 4 ? [k * 3, k * 3 + 1, k * 3 + 2] : mode === 5 ? (k % 2 ? [k + 1, k, k + 2] : [k, k + 1, k + 2]) : [0, k + 1, k + 2]; if (flip) raw.reverse(); file.mat[t] = m; body[t] = bodies.get(node);
      for (let c = 0; c < 3; c++) {
        const i = I ? I[raw[c]] : raw[c], o = t * 9 + c * 3; if (i >= lim) broken(); const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let q = 0; q < 3; q++) file.positions[o + q] = M[q] * x + M[4 + q] * y + M[8 + q] * z + M[12 + q];
        if (N) { /* by the cofactors, so that a stretched part keeps its light */ const a = N[i * 3], e = N[i * 3 + 1], f = N[i * 3 + 2], g = [(M[5] * M[10] - M[6] * M[9]) * a + (M[6] * M[8] - M[4] * M[10]) * e + (M[4] * M[9] - M[5] * M[8]) * f, (M[2] * M[9] - M[1] * M[10]) * a + (M[0] * M[10] - M[2] * M[8]) * e + (M[1] * M[8] - M[0] * M[9]) * f, (M[1] * M[6] - M[2] * M[5]) * a + (M[2] * M[4] - M[0] * M[6]) * e + (M[0] * M[5] - M[1] * M[4]) * f], l = (Math.hypot(...g) || 1) * (flip ? -1 : 1); for (let q = 0; q < 3; q++) nor[o + q] = g[q] / l; }
        if (U) { uv[t * 6 + c * 2] = U[i * 2]; uv[t * 6 + c * 2 + 1] = U[i * 2 + 1]; } if (C) for (let q = 0; q < 3; q++) tint[o + q] = C[i * 3 + q];
      }
    }
  }
  if (nor) file.normals = nor; if (uv) file.uv = uv; if (tint) file.tint = tint; if (names.length > 1) Object.assign(file, { body, names });
  return file;
}
