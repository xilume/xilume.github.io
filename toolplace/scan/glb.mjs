/* The finished model as one .glb file (glTF 2.0), and reading such a file back.

   Metres, y up, the origin in the middle of the sheet, the long side of the sheet along x, the paper in y = 0.
   Numbers are written as plain floats, so that every program can open the file.

   writeGLB({ name, pos, normal, uv, tri, jpeg, extras }) -> Uint8Array       pos already in metres
   readGLB(bytes) -> { json, pos, normal, uv, tri, image: { bytes, type } | null, extras }
   squeeze(bytes, part) -> Uint8Array      the same model with `part` of its height: a flat tool comes out of the outlines too thick, and its maker measured it */

export function writeGLB({ name = 'scan', pos, normal, uv, tri, jpeg = null, extras = null }) {
  const parts = [], views = [], accessors = []; let at = 0;
  const view = (array, target) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength), pad = (4 - at % 4) % 4;
    if (pad) { parts.push(new Uint8Array(pad)); at += pad; }
    views.push({ buffer: 0, byteOffset: at, byteLength: bytes.length, ...(target ? { target } : {}) }); parts.push(bytes); at += bytes.length;
    return views.length - 1;
  };
  const add = (array, type, componentType, target, more = {}) => { accessors.push({ bufferView: view(array, target), componentType, count: array.length / { SCALAR: 1, VEC2: 2, VEC3: 3 }[type], type, ...more }); return accessors.length - 1; };
  const P = pos instanceof Float32Array ? pos : Float32Array.from(pos), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const c = i % 3; if (P[i] < min[c]) min[c] = P[i]; if (P[i] > max[c]) max[c] = P[i]; }
  const attributes = { POSITION: add(P, 'VEC3', 5126, 34962, { min, max }), NORMAL: add(normal instanceof Float32Array ? normal : Float32Array.from(normal), 'VEC3', 5126, 34962) };
  if (uv) attributes.TEXCOORD_0 = add(uv instanceof Float32Array ? uv : Float32Array.from(uv), 'VEC2', 5126, 34962);
  const indices = P.length / 3 <= 65535 ? add(Uint16Array.from(tri), 'SCALAR', 5123, 34963) : add(Uint32Array.from(tri), 'SCALAR', 5125, 34963);
  const material = { name, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.8 } };
  const json = { asset: { version: '2.0', generator: 'ToolPlace scan' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }], meshes: [{ name, primitives: [{ attributes, indices, material: 0, mode: 4 }] }], materials: [material] };
  if (jpeg && uv) {
    material.pbrMetallicRoughness.baseColorTexture = { index: 0 };
    json.textures = [{ sampler: 0, source: 0 }]; json.images = [{ bufferView: view(jpeg), mimeType: 'image/jpeg' }]; json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
  }
  if (at % 4) { parts.push(new Uint8Array(4 - at % 4)); at += 4 - at % 4; }
  json.accessors = accessors; json.bufferViews = views; json.buffers = [{ byteLength: at }];
  if (extras) json.extras = extras;
  let text = new TextEncoder().encode(JSON.stringify(json));
  if (text.length % 4) { const t = new Uint8Array(text.length + 4 - text.length % 4).fill(32); t.set(text); text = t; }
  const out = new Uint8Array(12 + 8 + text.length + 8 + at), d = new DataView(out.buffer);
  d.setUint32(0, 0x46546C67, true); d.setUint32(4, 2, true); d.setUint32(8, out.length, true);
  d.setUint32(12, text.length, true); d.setUint32(16, 0x4E4F534A, true); out.set(text, 20);
  let o = 20 + text.length; d.setUint32(o, at, true); d.setUint32(o + 4, 0x004E4942, true); o += 8;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export function squeeze(bytes, part) {
  const m = readGLB(bytes), { pos, normal, extras } = m, size = extras && extras.toolplace && extras.toolplace.size_mm;
  for (let i = 0; i < pos.length; i += 3) {
    pos[i + 1] *= part;
    const x = normal[i], y = normal[i + 1] / part, z = normal[i + 2], n = Math.hypot(x, y, z) || 1;
    normal[i] = x / n; normal[i + 1] = y / n; normal[i + 2] = z / n;
  }
  if (size) { size[1] = Math.round(size[1] * part * 10) / 10; extras.toolplace.height = 'entered by the maker'; }
  return writeGLB({ name: m.json.meshes[0].name, pos, normal, uv: m.uv, tri: m.tri, jpeg: m.image && m.image.bytes, extras });
}

export function readGLB(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length < 20 || d.getUint32(0, true) !== 0x46546C67 || d.getUint32(4, true) !== 2) throw new Error('not a .glb file');
  if (d.getUint32(8, true) !== u8.length) throw new Error('the .glb file is cut short');
  const jl = d.getUint32(12, true); if (d.getUint32(16, true) !== 0x4E4F534A) throw new Error('not a .glb file');
  const json = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + jl))), bo = 20 + jl;
  const bl = bo + 8 <= u8.length ? d.getUint32(bo, true) : 0, bin = u8.subarray(bo + 8, bo + 8 + bl);
  const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3 };
  const take = (i) => {
    if (i === undefined) return null;
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = TYPES[a.componentType], n = a.count * WIDE[a.type], start = (v.byteOffset || 0) + (a.byteOffset || 0);
    if (start + n * T.BYTES_PER_ELEMENT > bin.length) throw new Error('the .glb file points outside itself');
    return new T(bin.slice(start, start + n * T.BYTES_PER_ELEMENT).buffer);
  };
  const prim = json.meshes[0].primitives[0], img = json.images && json.images[0], iv = img && json.bufferViews[img.bufferView];
  return { json, pos: take(prim.attributes.POSITION), normal: take(prim.attributes.NORMAL), uv: take(prim.attributes.TEXCOORD_0), tri: take(prim.indices), image: img ? { bytes: bin.slice(iv.byteOffset || 0, (iv.byteOffset || 0) + iv.byteLength), type: img.mimeType } : null, extras: json.extras || null };
}
