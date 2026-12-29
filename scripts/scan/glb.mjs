/* Writes a .glb (glTF 2.0, one file) out of plain parts.
     glb({ name, parts: [{ p, n, u, c, i, m }], materials: [...], images: [{ bytes, type }], extras })
   p, n, u, c: Float32Array (place, normal, uv, colour); i: triangle corners; m: number of the material. `materials` are glTF materials whose
   textures name an image by `index`; samplers repeat. Numbers are written as plain floats, so that every program can open the file. */
export function glb({ name, parts, materials, images, extras }) {
  const views = [], access = [], bits = []; let at = 0;
  const view = (bytes, target) => { const pad = (4 - at % 4) % 4; if (pad) { bits.push(new Uint8Array(pad)); at += pad; } views.push({ buffer: 0, byteOffset: at, byteLength: bytes.byteLength, ...(target ? { target } : {}) }); bits.push(new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength)); at += bytes.byteLength; return views.length - 1; };
  const add = (array, type, componentType, target, more = {}) => { const w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type]; access.push({ bufferView: view(array, target), componentType, count: array.length / w, type, ...more }); return access.length - 1; };
  const primitives = parts.map(({ p, n, u, c, i, m }) => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < p.length; k++) { min[k % 3] = Math.min(min[k % 3], p[k]); max[k % 3] = Math.max(max[k % 3], p[k]); }
    const attributes = { POSITION: add(p, 'VEC3', 5126, 34962, { min, max }), NORMAL: add(n, 'VEC3', 5126, 34962) };
    if (u) attributes.TEXCOORD_0 = add(u, 'VEC2', 5126, 34962);
    if (c) attributes.COLOR_0 = add(c, 'VEC3', 5126, 34962);
    return { attributes, indices: p.length / 3 < 65535 ? add(Uint16Array.from(i), 'SCALAR', 5123, 34963) : add(Uint32Array.from(i), 'SCALAR', 5125, 34963), material: m, mode: 4 };
  });
  const pictures = images.map(({ bytes, type }) => ({ bufferView: view(bytes), mimeType: type })), used = new Set();
  const seek = (o) => { for (const [k, v] of Object.entries(o)) { if (k === 'extensions') Object.keys(v).forEach((x) => used.add(x)); if (v && typeof v === 'object') seek(v); } }; seek(materials);
  const webp = images.some((x) => x.type === 'image/webp'); if (webp) used.add('EXT_texture_webp');
  const json = {
    asset: { version: '2.0', generator: 'ToolPlace' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }], meshes: [{ name, primitives }], materials,
    ...(images.length ? { textures: images.map((x, i) => (x.type === 'image/webp' ? { sampler: 0, extensions: { EXT_texture_webp: { source: i } } } : { sampler: 0, source: i })), images: pictures, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }] } : {}),
    accessors: access, bufferViews: views, buffers: [{ byteLength: at + (4 - at % 4) % 4 }], ...(used.size ? { extensionsUsed: [...used] } : {}), ...(webp ? { extensionsRequired: ['EXT_texture_webp'] } : {}), ...(extras ? { extras } : {})
  };
  if (at % 4) { bits.push(new Uint8Array(4 - at % 4)); at += 4 - at % 4; }
  let text = new TextEncoder().encode(JSON.stringify(json)); if (text.length % 4) { const t = new Uint8Array(text.length + 4 - text.length % 4).fill(32); t.set(text); text = t; }
  const head = new Uint32Array([0x46546C67, 2, 12 + 8 + text.length + 8 + at, text.length, 0x4E4F534A]), mid = new Uint32Array([at, 0x004E4942]);
  return new Blob([head, text, mid, ...bits], { type: 'model/gltf-binary' });
}
