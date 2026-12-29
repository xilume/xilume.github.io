/* Turns a model drawn in code (scripts/scan/models/<slug>.mjs) into a clean .glb. Runs in the page that export.cjs opens.
   The tool stands or lies on the sheet as its pose says: metres, y up, origin in the middle of the sheet, sheet in y = 0. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { materials } from '/stage/rig.mjs';
import { place } from './room.mjs';
import { weld, smooth, thin } from './reduce.mjs';
import { glb } from './glb.mjs';

const hex = (v) => +v.toFixed(4);

/* every mesh in place, as plain arrays, one part per material */
function gather(root) {
  const parts = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3(); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal || (g.computeVertexNormals(), g.attributes.normal), flip = o.matrixWorld.determinant() < 0; nm.getNormalMatrix(o.matrixWorld);
    const list = Array.isArray(o.material) ? o.material : [o.material], groups = Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : pos.count, materialIndex: 0 }];
    const drawn = g.drawRange, end = Math.min(g.index ? g.index.count : pos.count, drawn.start + drawn.count);
    for (const { start, count, materialIndex } of groups) {
      const m = list[materialIndex || 0]; if (!m || !m.visible || (m.transparent && m.opacity === 0)) continue;
      const tex = maps(m), key = signature(m, tex); let q = parts.get(key); if (!q) parts.set(key, q = { m, tex, p: [], n: [], u: tex.length ? [] : null, c: m.vertexColors && g.attributes.color ? [] : null, i: [] });
      const base = q.p.length / 3, uv = tex.length ? g.attributes[['uv', 'uv1', 'uv2', 'uv3'][tex[0][1].channel || 0]] || g.attributes.uv : null, map = new Map(), t0 = tex.length ? (tex[0][1].updateMatrix(), tex[0][1].matrix.elements) : null;
      const at = (i) => {
        const s = g.index ? g.index.getX(i) : i; let k = map.get(s); if (k !== undefined) return k; k = base + map.size; map.set(s, k);
        v.fromBufferAttribute(pos, s).applyMatrix4(o.matrixWorld); q.p.push(v.x, v.y, v.z);
        v.fromBufferAttribute(nor, s).applyMatrix3(nm).normalize(); const back = m.side === THREE.BackSide ? -1 : 1; q.n.push(v.x * back, v.y * back, v.z * back);
        if (q.u) { const x = uv ? uv.getX(s) : 0, y = uv ? uv.getY(s) : 0, a = t0[0] * x + t0[3] * y + t0[6], b = t0[1] * x + t0[4] * y + t0[7]; q.u.push(a, tex[0][1].flipY ? 1 - b : b); }
        if (q.c) q.c.push(g.attributes.color.getX(s), g.attributes.color.getY(s), g.attributes.color.getZ(s));
        return k;
      };
      const turn = flip !== (m.side === THREE.BackSide);
      for (let i = Math.max(start, drawn.start); i + 2 < Math.min(start + count, end); i += 3) turn ? q.i.push(at(i), at(i + 2), at(i + 1)) : q.i.push(at(i), at(i + 1), at(i + 2));
    }
  });
  return [...parts.values()].filter((q) => q.i.length);
}
const maps = (m) => ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].filter((k) => m[k]).map((k) => [k, m[k]]);
const wrap = (t) => [t.offset.x, t.offset.y, t.repeat.x, t.repeat.y, t.rotation, t.channel || 0, t.flipY].join();
function signature(m, tex) {
  const c = (x) => (x ? x.getHexString() : '');
  return [c(m.color), hex(m.roughness ?? 1), hex(m.metalness ?? 0), c(m.emissive), hex(m.emissiveIntensity ?? 1), m.side, m.transparent, hex(m.opacity), hex(m.alphaTest || 0), hex(m.clearcoat || 0), hex(m.clearcoatRoughness || 0), hex(m.sheen || 0), c(m.sheen ? m.sheenColor : null), m.vertexColors, m.normalScale && m.normalMap ? m.normalScale.x : '', ...tex.map(([k, t]) => k + (t.source ? t.source.uuid : t.uuid) + wrap(t))].join('|');
}

/* faces that nobody can see, from any side: inside other solids, or where two solids touch */
function shell(r, parts, S = 2048) {
  const count = parts.reduce((n, q) => n + q.i.length / 3, 0), pos = new Float32Array(count * 9), id = new Float32Array(count * 3), side = []; let t = 0;
  const g = new THREE.BufferGeometry(), first = [];
  for (const q of parts) { first.push(t); side.push([t, q.i.length / 3, q.m.side === THREE.DoubleSide, q.m.transparent]); for (let a = 0; a < q.i.length; a += 3, t++) for (let k = 0; k < 3; k++) { for (let j = 0; j < 3; j++) pos[t * 9 + k * 3 + j] = q.p[q.i[a + k] * 3 + j]; id[t * 3 + k] = t + 1; } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('id', new THREE.BufferAttribute(id, 1)); g.computeBoundingSphere();
  const mat = (s) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: s, vertexShader: 'in float id; flat out uint k; void main(){ k = uint(id + .5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'precision highp float; flat in uint k; out vec4 px; void main(){ px = vec4(float(k & 255u), float(k >> 8 & 255u), float(k >> 16 & 255u), 255.) / 255.; }' });
  const s = new THREE.Scene(), one = mat(THREE.FrontSide), both = mat(THREE.DoubleSide), seen = new Uint8Array(count);
  for (const [start, n, dbl, see] of side) { if (see) { seen.fill(1, start, start + n); continue; } const h = g.clone(); h.setDrawRange(start * 3, n * 3); const m = new THREE.Mesh(h, dbl ? both : one); m.frustumCulled = false; s.add(m); }
  const { center, radius } = g.boundingSphere, cam = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0, radius * 4), rt = new THREE.WebGLRenderTarget(S, S, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), buf = new Uint8Array(S * S * 4), N = 130; r.setClearColor(0, 0);
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + 0.5) / N, a = i * 2.399963, q = Math.sqrt(1 - y * y), d = i < 6 ? new THREE.Vector3(...[[1, 0.001, 0], [-1, 0.001, 0], [0.001, 1, 0], [0.001, -1, 0], [0, 0.001, 1], [0, 0.001, -1]][i]).normalize() : new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
    cam.position.copy(center).addScaledVector(d, radius * 2); cam.up.set(0, Math.abs(d.y) > 0.95 ? 0 : 1, Math.abs(d.y) > 0.95 ? 1 : 0); cam.lookAt(center); cam.updateMatrixWorld();
    r.setRenderTarget(rt); r.clear(); r.render(s, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, buf); const w = new Uint32Array(buf.buffer);
    let last = 0; for (let k = 0; k < w.length; k++) { const v = w[k]; if (v !== last) { last = v; const n = v & 0xffffff; if (n) seen[n - 1] = 1; } }
  }
  r.setRenderTarget(null); rt.dispose();
  /* slivers can fall between the pixels: they stay when they touch a face that was seen */
  const fine = 2 * radius / S * 2.2; let gone = 0;
  const out = parts.map((q, j) => {
    const at = new Set(), key = (v) => Math.round(q.p[v * 3] * 1e6) + ',' + Math.round(q.p[v * 3 + 1] * 1e6) + ',' + Math.round(q.p[v * 3 + 2] * 1e6), names = new Map(), name = (v) => { let k = names.get(v); if (!k) names.set(v, k = key(v)); return k; };
    for (let a = 0; a < q.i.length; a += 3) if (seen[first[j] + a / 3]) for (let k = 0; k < 3; k++) at.add(name(q.i[a + k]));
    const keep = []; for (let a = 0; a < q.i.length; a += 3) {
      const T = [q.i[a], q.i[a + 1], q.i[a + 2]]; let ok = seen[first[j] + a / 3];
      if (!ok) { const P = T.map((v) => new THREE.Vector3(q.p[v * 3], q.p[v * 3 + 1], q.p[v * 3 + 2])), e = [P[0].distanceTo(P[1]), P[1].distanceTo(P[2]), P[2].distanceTo(P[0])], A = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).length(); if (A / Math.max(...e, 1e-9) < fine && T.some((v) => at.has(name(v)))) ok = 1; }
      ok ? keep.push(...T) : gone++;
    } return { ...q, i: keep };
  });
  return { parts: out.filter((q) => q.i.length), gone };
}

/* pictures: as large as they need to be, JPEG, or PNG where something shows through */
async function picture(source, w, h, alpha, quality, pass) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: !!pass }); g.imageSmoothingQuality = 'high'; if (!alpha) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
  let from = source, sw = source.width, sh = source.height; while (sw > 2 * w && sh > 2 * h) { const d = new OffscreenCanvas(sw >> 1, sh >> 1), k = d.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(from, 0, 0, d.width, d.height); from = d; sw = d.width; sh = d.height; }
  g.drawImage(from, 0, 0, w, h); if (pass) { const d = g.getImageData(0, 0, w, h); pass(d.data); g.putImageData(d, 0, 0); }
  const b = await c.convertToBlob(alpha ? { type: 'image/png' } : { type: 'image/jpeg', quality }); return { bytes: new Uint8Array(await b.arrayBuffer()), type: b.type };
}
const through = (s) => { const c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(s, 0, 0, 256, 256); const d = g.getImageData(0, 0, 256, 256).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };

async function write(slug, o = {}) {
  const LIMIT = (o.limit || 900) * 1000 * 0.985, mod = await import(`/scripts/scan/models/${slug}.mjs?${Date.now()}`), M = materials(), root = place(mod.build(THREE, M), mod.pose), r = write.r || (write.r = new THREE.WebGLRenderer({ antialias: false }));
  let raw = gather(root); const before = raw.reduce((n, q) => n + q.i.length / 3, 0), box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
  const { parts: outer, gone } = o.all ? { parts: raw, gone: 0 } : shell(r, raw), welded = outer.map((q) => ({ ...q, ...weld(smooth(q)) }));

  /* pictures: how fine is each one on the tool, and how fine does it have to be */
  const images = [], known = new Map(), mats = []; let shrink = 1;
  async function build(density, quality) {
    images.length = 0; known.clear(); mats.length = 0; let bytes = 0;
    const need = new Map();
    for (const q of welded) if (q.tex.length) {
      let uvA = 0, A = 0; for (let a = 0; a < q.i.length; a += 3) { const [x, y, z] = [q.i[a], q.i[a + 1], q.i[a + 2]], P = (v) => new THREE.Vector3(q.p[v * 3], q.p[v * 3 + 1], q.p[v * 3 + 2]); A += P(y).sub(P(x)).cross(P(z).sub(P(x))).length(); uvA += Math.abs((q.u[y * 2] - q.u[x * 2]) * (q.u[z * 2 + 1] - q.u[x * 2 + 1]) - (q.u[z * 2] - q.u[x * 2]) * (q.u[y * 2 + 1] - q.u[x * 2 + 1])); }
      for (const [k, t] of q.tex) { const s = t.image, f = q.tex[0][1], rel = (t.repeat.x * t.repeat.y) / (f.repeat.x * f.repeat.y), d = Math.sqrt(uvA * rel * s.width * s.height / Math.max(A, 1e-12)) / 1000, id = t.source.uuid; need.set(id, Math.min(need.get(id) ?? Infinity, d)); }
    }
    const store = async (key, make) => { if (known.has(key)) return known.get(key); const p = await make(); images.push(p); bytes += p.bytes.length; known.set(key, images.length - 1); return images.length - 1; };
    const fit = (t) => { const s = t.image, k = Math.min(1, density / (need.get(t.source.uuid) || 1e-9), 1024 / Math.max(s.width, s.height)); return [Math.max(4, Math.round(s.width * k)), Math.max(4, Math.round(s.height * k))]; };
    for (const q of welded) {
      const m = q.m, g = { name: m.name || undefined, pbrMetallicRoughness: { baseColorFactor: [...m.color.toArray(), m.transparent ? m.opacity : 1].map(hex), metallicFactor: hex(m.metalness ?? 0), roughnessFactor: hex(m.roughness ?? 1) } }, ext = {}, ref = (index, t) => { const f = q.tex[0][1], x = { index }; if (wrap(t) !== wrap(f)) { const sx = t.repeat.x / f.repeat.x, sy = t.repeat.y / f.repeat.y; x.extensions = { KHR_texture_transform: { scale: [hex(sx), hex(sy)], offset: [hex(t.offset.x - sx * f.offset.x), hex(1 - t.offset.y - sy * (1 - f.offset.y))] } }; if (t.rotation || f.rotation || (t.channel || 0) !== (f.channel || 0)) console.error(`${slug}: pictures turned against each other in one material`); } return x; };
      const see = (m.transparent || m.alphaTest > 0) && m.map && through(m.map.image);
      if (m.map) g.pbrMetallicRoughness.baseColorTexture = ref(await store('c' + m.map.source.uuid + (see ? 'a' : ''), () => picture(m.map.image, ...fit(m.map), see, quality)), m.map);
      if (m.normalMap) g.normalTexture = { ...ref(await store('n' + m.normalMap.source.uuid, () => picture(m.normalMap.image, ...fit(m.normalMap), false, Math.max(quality, 0.88))), m.normalMap), scale: hex(m.normalScale.x) };
      if (m.roughnessMap || m.metalnessMap) { const a = m.roughnessMap || m.metalnessMap, b = m.metalnessMap; if (m.roughnessMap && b && m.roughnessMap.source !== b.source) console.error(`${slug}: roughness and metalness come from two pictures`); g.pbrMetallicRoughness.metallicRoughnessTexture = ref(await store('r' + a.source.uuid + !m.roughnessMap + !b, () => picture(a.image, ...fit(a), false, quality, (d) => { for (let i = 0; i < d.length; i += 4) { d[i] = 255; if (!m.roughnessMap) d[i + 1] = 255; if (!b) d[i + 2] = 255; } })), a); }
      if (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex()) { const e = m.emissive.clone().multiplyScalar(m.emissiveIntensity).toArray(), k = Math.max(1, ...e); g.emissiveFactor = e.map((v) => hex(v / k)); if (k > 1) ext.KHR_materials_emissive_strength = { emissiveStrength: hex(k) }; if (m.emissiveMap) g.emissiveTexture = ref(await store('c' + m.emissiveMap.source.uuid, () => picture(m.emissiveMap.image, ...fit(m.emissiveMap), false, quality)), m.emissiveMap); }
      if (m.alphaTest > 0) { g.alphaMode = 'MASK'; g.alphaCutoff = hex(m.alphaTest); } else if (m.transparent && (m.opacity < 1 || see)) g.alphaMode = 'BLEND';
      if (m.side === THREE.DoubleSide) g.doubleSided = true;
      if (m.clearcoat > 0) ext.KHR_materials_clearcoat = { clearcoatFactor: hex(m.clearcoat), clearcoatRoughnessFactor: hex(m.clearcoatRoughness) };
      if (m.sheen > 0) ext.KHR_materials_sheen = { sheenColorFactor: m.sheenColor.clone().multiplyScalar(m.sheen).toArray().map(hex), sheenRoughnessFactor: hex(m.sheenRoughness) };
      if (Object.keys(ext).length) g.extensions = ext; mats.push(g);
    }
    return bytes;
  }
  let density = 7, quality = 0.86, pictures = await build(density, quality); while (pictures > LIMIT * 0.5 && density > 2) { density *= 0.8; quality = Math.max(0.76, quality - 0.03); pictures = await build(density, quality); }
  /* as much as needed and no more: larger steps until the file is small enough, then back as far as it goes */
  const at = (limit) => { const parts = welded.map((q, k) => { const t = q.i.length >= 36 ? thin(q, limit) : q; return { p: t.p, n: t.n, u: t.u, c: t.c, i: t.i, m: k }; }); return { limit, parts, blob: glb({ name: slug, parts, materials: mats, images, extras: { up: 'y', unit: 'metre', origin: 'middle of a sheet of A4 in the plane y = 0, long side along x' } }) }; };
  let best = at(0.000035), low = 0; while (best.blob.size > LIMIT && best.limit < 0.0012) { low = best.limit; best = at(low * 1.35); }
  if (low && best.blob.size <= LIMIT) for (let k = 0, high = best.limit; k < 4; k++) { const mid = at(Math.sqrt(low * high)); if (mid.blob.size <= LIMIT) { best = mid; high = mid.limit; } else low = mid.limit; }
  const { blob, parts, limit } = best;
  await fetch(`/save/${slug}.glb`, { method: 'POST', body: blob });
  return { slug, bytes: blob.size, before, hidden: gone, after: parts.reduce((n, q) => n + q.i.length / 3, 0), vertices: parts.reduce((n, q) => n + q.p.length / 3, 0), moved: limit, materials: mats.length, images: images.length, pictures, density, size: size.toArray().map((v) => Math.round(v * 1000)) };
}
window.write = write;
