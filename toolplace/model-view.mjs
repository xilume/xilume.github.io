/* A product's model on its sheet of A4, to be turned on the page, in the same light as its cover. And the reader for .glb files, which the program
   for the covers uses as well. Nothing happens until somebody asks: import this file on the click, not before.
     const { open } = await import('/toolplace/model-view.mjs');
     const view = await open(stage, { src: '/images/toolplace/tools/screwdriver.glb', label: 'Screwdriver', help: 'Arrow keys turn, + and - zoom' });
   `stage` is an element with a size and the cover in it. The view lies over it and begins with the same picture, fitted in as with object-fit: contain.
   `src` is an address, an ArrayBuffer or a THREE.Object3D. Options besides:
     turn, above, zoom      where to begin: degrees from the cover (view k of the 24 is k * 15), degrees above the paper, times nearer
     signal                 an AbortSignal, to stop before it is ready
     onview(view)           after every change of the picture and of its size, for marks that go with the model
     onpick(point, view)    a click or tap that did not pull, or Enter, which takes the place under the cross: the middle of the picture until Shift and an
                            arrow key move it. The stage has that place in --cross-x and --cross-y. point is null beside the model
     onlost()               the graphics card has gone away; the view is closed and the cover is there again
   view.close()  view.reset()  view.set({ turn, above, zoom })
   view.pick(clientX, clientY)   the point of the model under a pointer, in metres on the sheet (x along its long side, y up), or null
   view.spot({ x, y, z })        where such a point is now: { x, y } in pixels from the corner of the stage; hidden: true when something is in front
   By hand: pull to turn, two fingers or the wheel to zoom (the wheel once the view has been clicked), arrow keys, + and -, Home. A finger that moves
   up or down goes on moving the page.
     const m = await load(address or ArrayBuffer);     a THREE.Group in metres, y up, with m.userData.bytes and .triangles
   Plain glTF 2.0 in one file: triangles, nodes, JPEG, PNG and WebP pictures, clear coat, sheen, texture transforms, quantised numbers.
   Errors carry a code: 'missing', 'not-glb', 'needs' (detail says what the file asks for), 'no-webgl', 'stopped'. */
import * as THREE from '../vendor/three/three.module.min.mjs';

const RAD = Math.PI / 180, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/* one camera, one sheet, one light for every product. Metres and degrees; paper: how much light it gives back, paperShown: its value on the screen */
export const SCENE = { lens: 26, away: 0.86, above: 31, aside: 24, look: 0.076, drop: -0.012, turn: -6, ground: 0xe7eaee, sheet: [0.297, 0.210], paper: 0.88, paperShown: 249.5 };

export function eye(o = {}) { const v = { ...SCENE, ...o }, e = v.above * RAD, a = v.aside * RAD; return { eye: [Math.sin(a) * Math.cos(e) * v.away, Math.sin(e) * v.away + v.look + v.drop, Math.cos(a) * Math.cos(e) * v.away], at: [0, v.look, 0], lens: v.lens }; }
/* how many times as far the camera has to stand so that a tool reaching `reach` metres from the middle stays in the picture all the way round */
export function farther(reach) { const D = SCENE.away, tilt = Math.cos(SCENE.above * RAD); let side = 0; for (let a = 0; a < 90; a++) side = Math.max(side, reach * Math.sin(a * RAD) / (D - reach * Math.cos(a * RAD) * tilt)); return Math.max(1, side / (Math.tan(SCENE.lens / 2 * RAD) * 0.96)); }

/* the sheet as it lies: flat where the tool stands, its corners a little up, one more than the others. The ground is BED below it, so there is a thin
   dark line under the edge towards the camera, by which one sees that it is paper */
const LIFT = [0.0009, 0.0022, 0.0007, 0.0012], BED = 0.0003, rise = (x) => (Math.max(0, x / 2 - 0.45) / 0.55) ** 1.8;
export function leaf(lift = LIFT) {
  const [W, D] = SCENE.sheet, X = 64, Z = 46, P = [], U = [], I = [];
  for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) { const a = i / X * 2 - 1, b = j / Z * 2 - 1; P.push(a * W / 2, lift[0] * rise(-a - b) + lift[1] * rise(a - b) + lift[2] * rise(a + b) + lift[3] * rise(b - a), b * D / 2); U.push(i / X, 1 - j / Z); }
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i, b = a + X + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

/* what stands around the sheet, by direction: a large soft lamp up on the left (key), a bright room that is darker near the horizon,
   a second soft strip on the right behind. toKey() picks a direction in the lamp; p is how often it does. cloth() is the ground as it shows in
   the tool, in centimetres: darker away from the sheet, and darkest towards the camera, which gives metal its form */
const LAMP = [-0.66, 1, 0.36], WIDTH = [0.30, 0.27];
export const SKY = `const vec3 KD = normalize(vec3(${LAMP})), KU = normalize(cross(vec3(0., 1., 0.), KD)), KV = cross(KD, KU), KC = vec3(18.4, 18.3, 18.1); const vec2 KS = vec2(${WIDTH});
  vec3 toKey(vec2 r, out float p){ vec2 q = (r * 2. - 1.) * KS; vec3 d = normalize(KD + KU * q.x + KV * q.y); float z = dot(d, KD); p = 1. / (4. * KS.x * KS.y * z * z * z); return d; }
  vec3 key(vec3 d, out float p){ float z = dot(d, KD); p = 0.; if (z <= .01) return vec3(0.); vec2 q = abs(vec2(dot(d, KU), dot(d, KV)) / (z * KS)); if (max(q.x, q.y) >= 1.) return vec3(0.); p = 1. / (4. * KS.x * KS.y * z * z * z); q = 1. - smoothstep(vec2(.6), vec2(1.), q); return KC * q.x * q.y; }
  vec3 room(vec3 d){ float h = max(d.y, 0.), front = clamp(dot(normalize(vec3(d.x, 0., d.z) + 1e-5), vec3(.41, 0., .91)), 0., 1.); vec3 c = mix(vec3(.26, .265, .27), vec3(.93, .935, .945), smoothstep(0., .62, h)); c *= 1. - .45 * front * (1. - smoothstep(.25, .8, h));
    vec3 s = normalize(vec3(.86, .52, -.62)); float z = dot(d, s); if (z > 0.) { vec3 a = normalize(cross(vec3(0., 1., 0.), s)); vec2 q = abs(vec2(dot(d, a) / .20, dot(d, cross(s, a)) / .42) / z); q = 1. - smoothstep(vec2(.5), vec2(1.), q); c += vec3(3.) * q.x * q.y; } return c; }
  vec3 cloth(vec2 p){ float r = length(p), f = dot(p / max(r, 1e-3), vec2(.41, .91)); return vec3(.50 * mix(1., .46, smoothstep(13., 40., r)) * (1. - .55 * smoothstep(.45, .95, f) * smoothstep(12., 30., r))); }`;
/* what SKY adds up to: the light of the room on a level face, that of the lamp on a face towards it. The studio of the covers checks it on every run */
export const DAY = { room: [2.81964, 2.83468, 2.86315], key: [3.56016, 3.54081, 3.50211], up: LAMP[1] / Math.hypot(...LAMP) };
/* light to screen: straight up to 0.7, then a soft shoulder, so that white stays white and keeps its shape */
export const CURVE = `vec3 curve(vec3 x){ vec3 y = mix(x, .7 + .3 * (1. - exp(-(x - .7) / .3)), step(.7, x)); return mix(12.92 * y, 1.055 * pow(max(y, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, y)); }`;
/* the brightness that CURVE turns into a wanted value on the screen */
export const before = (v) => { v /= 255; const y = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return y <= 0.7 ? y : 0.7 - 0.3 * Math.log(1 - (y - 0.7) / 0.3); };

const KNOWN = new Set(['KHR_mesh_quantization', 'KHR_texture_transform', 'EXT_texture_webp', 'KHR_materials_clearcoat', 'KHR_materials_sheen', 'KHR_materials_emissive_strength', 'KHR_materials_unlit', 'KHR_materials_specular', 'KHR_materials_ior']);
const NUMBERS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const fail = (code, detail) => Object.assign(new Error(detail || code), { code, detail });

export async function load(source, signal) {
  let buf = source;
  if (typeof source === 'string') { const r = await fetch(source, { signal }).catch((e) => { throw fail(e.name === 'AbortError' ? 'stopped' : 'missing', source); }); if (!r.ok) throw fail('missing', source); buf = await r.arrayBuffer(); }
  try { return await parse(buf); } catch (e) { throw typeof e.code === 'string' ? e : fail('not-glb', e.message); }
}
async function parse(buf) {
  const d = new DataView(buf); if (buf.byteLength < 20 || d.getUint32(0, true) !== 0x46546C67) throw fail('not-glb');
  let json, bin = null;
  for (let at = 12; at + 8 <= buf.byteLength;) { const n = d.getUint32(at, true), t = d.getUint32(at + 4, true); if (t === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, at + 8, n))); else if (t === 0x004E4942 && !bin) bin = at + 8; at += 8 + n; }
  if (!json) throw fail('not-glb');
  const odd = (json.extensionsRequired || []).filter((x) => !KNOWN.has(x)); if (odd.length) throw fail('needs', odd.join(', '));

  /* numbers, always as floats, except the triangle corners */
  const read = (i, whole) => {
    const a = json.accessors[i], w = WIDE[a.type], T = NUMBERS[a.componentType]; if (a.sparse) throw fail('needs', 'sparse numbers'); if (a.bufferView === undefined) return new Float32Array(a.count * w); const v = json.bufferViews[a.bufferView], size = T.BYTES_PER_ELEMENT, step = v.byteStride || w * size, at = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = whole ? new (a.count > 65535 || T === Uint32Array ? Uint32Array : Uint16Array)(a.count) : new Float32Array(a.count * w);
    const k = a.normalized && !whole ? 1 / { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1, take = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    if (step === w * size && at % size === 0) { const s = new T(buf, at, a.count * w); if (k === 1) out.set(s); else for (let j = 0; j < s.length; j++) out[j] = Math.max(-1, s[j] * k); } else for (let n = 0; n < a.count; n++) for (let j = 0; j < w; j++) out[n * w + j] = d[take](at + n * step + j * size, true) * k;
    return out;
  };
  /* pictures: made once, used by any number of materials */
  const pics = await Promise.all((json.images || []).map((m) => { if (m.bufferView === undefined) throw fail('needs', 'pictures inside the file'); const v = json.bufferViews[m.bufferView]; return createImageBitmap(new Blob([new Uint8Array(buf, bin + (v.byteOffset || 0), v.byteLength)], { type: m.mimeType }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }));
  const WRAP = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping };
  const tex = (o, colour) => {
    const t = json.textures[o.index], s = (json.samplers || [])[t.sampler] || {}, x = new THREE.Texture(pics[t.extensions && t.extensions.EXT_texture_webp ? t.extensions.EXT_texture_webp.source : t.source]);
    x.flipY = false; x.wrapS = WRAP[s.wrapS] || THREE.RepeatWrapping; x.wrapT = WRAP[s.wrapT] || THREE.RepeatWrapping; x.anisotropy = 8; if (colour) x.colorSpace = THREE.SRGBColorSpace;
    const m = o.extensions && o.extensions.KHR_texture_transform; if (m) { if (m.offset) x.offset.fromArray(m.offset); if (m.scale) x.repeat.fromArray(m.scale); if (m.rotation) x.rotation = m.rotation; }
    x.channel = o.texCoord || 0; x.needsUpdate = true; return x;
  };
  const mats = (json.materials || []).map((m) => {
    const p = m.pbrMetallicRoughness || {}, e = m.extensions || {}, c = p.baseColorFactor || [1, 1, 1, 1], coat = e.KHR_materials_clearcoat, sheen = e.KHR_materials_sheen;
    const o = new (coat || sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ name: m.name || '', opacity: c[3], side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide, transparent: m.alphaMode === 'BLEND', depthWrite: m.alphaMode !== 'BLEND', alphaTest: m.alphaMode === 'MASK' ? m.alphaCutoff ?? 0.5 : 0 });
    o.color.setRGB(c[0], c[1], c[2]); if (p.baseColorTexture) o.map = tex(p.baseColorTexture, true);
    if (e.KHR_materials_unlit) { o.metalness = 0; o.roughness = 0.8; return o; } /* the same light for every product */
    o.metalness = p.metallicFactor ?? 1; o.roughness = p.roughnessFactor ?? 1;
    if (p.metallicRoughnessTexture) o.metalnessMap = o.roughnessMap = tex(p.metallicRoughnessTexture);
    if (m.normalTexture) { o.normalMap = tex(m.normalTexture); const s = m.normalTexture.scale ?? 1; o.normalScale.set(s, -s); }
    if (m.emissiveFactor) o.emissive.fromArray(m.emissiveFactor); if (m.emissiveTexture) o.emissiveMap = tex(m.emissiveTexture, true); if (e.KHR_materials_emissive_strength) o.emissiveIntensity = e.KHR_materials_emissive_strength.emissiveStrength;
    if (coat) { o.clearcoat = coat.clearcoatFactor || 0; o.clearcoatRoughness = coat.clearcoatRoughnessFactor || 0; }
    if (sheen) { o.sheen = 1; o.sheenColor.fromArray(sheen.sheenColorFactor || [0, 0, 0]); o.sheenRoughness = sheen.sheenRoughnessFactor || 0; }
    return o;
  });
  const plain = new THREE.MeshStandardMaterial({ roughness: 0.8 }), shapes = (json.meshes || []).map((m) => m.primitives.filter((q) => (q.mode ?? 4) === 4).map((q) => {
    const g = new THREE.BufferGeometry(), a = q.attributes, set = (name, i, w) => i !== undefined && g.setAttribute(name, new THREE.BufferAttribute(read(i), w));
    set('position', a.POSITION, 3); set('normal', a.NORMAL, 3); set('uv', a.TEXCOORD_0, 2); set('uv1', a.TEXCOORD_1, 2); if (a.COLOR_0 !== undefined) set('color', a.COLOR_0, WIDE[json.accessors[a.COLOR_0].type]);
    if (q.indices !== undefined) g.setIndex(new THREE.BufferAttribute(read(q.indices, true), 1)); if (a.NORMAL === undefined) g.computeVertexNormals();
    let mat = q.material === undefined ? plain : mats[q.material]; if (g.attributes.color) { mat = mat.clone(); mat.vertexColors = true; } return [g, mat];
  }));
  const node = (i) => { const n = json.nodes[i], o = new THREE.Group(); o.name = n.name || ''; if (n.matrix) { o.matrix.fromArray(n.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); } else { if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); } if (n.mesh !== undefined) for (const [g, m] of shapes[n.mesh]) o.add(new THREE.Mesh(g, m)); for (const c of n.children || []) o.add(node(c)); return o; };
  const out = new THREE.Group(), kids = new Set((json.nodes || []).flatMap((n) => n.children || [])), first = json.scenes ? json.scenes[json.scene || 0].nodes || [] : (json.nodes || []).map((_, i) => i).filter((i) => !kids.has(i)); for (const i of first) out.add(node(i)); if (!shapes.flat().length) throw fail('needs', 'at least one surface');
  out.updateMatrixWorld(true); out.userData = { bytes: buf.byteLength, triangles: shapes.flat().reduce((n, [g]) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0) };
  return out;
}

/* ---------- the view ----------
   The light of the room comes from 24 directions spread over the whole sphere, each with its own small shadow picture; the lamp has a larger one and
   soft edges. Mirrors see the room itself. While nothing moves, it is drawn 48 times more with other directions, and their mean is
   faded in: it looks like the cover. After that nothing is computed until somebody moves it. */
const K = 24, SIDE = 320, STILL = 48, AREA = 0.72, SOFT = 0.235, FINE = 0.045;
const back = 'uniform vec2 spin; vec3 back(vec3 v){ return vec3(spin.x * v.x - spin.y * v.z, v.y, spin.y * v.x + spin.x * v.z); }';
const LIGHT = `${back} uniform highp sampler2DShadow tiles; uniform highp sampler2D lamp, lights; uniform vec3 DD[${K}], UU[${K}], VV[${K}], mid, LU, LV, LD, keyE; uniform float rad, soft, dice;
  float seen(vec3 p, int i){ vec3 q = (p - mid) / rad, t = vec3(dot(q, UU[i]), dot(q, VV[i]), -dot(q, DD[i])) * .5 + .5; vec2 e = abs(t.xy - .5); if (max(e.x, e.y) > .497) return 1.; return textureLod(tiles, vec3((vec2(i % 6, i / 6) + t.xy) / vec2(6., 4.), clamp(t.z, 0., 1.)), 0.); }
  vec4 roomlight(vec3 p, vec3 n){ vec3 s = vec3(0.); float w = 1e-4, v = 0.; for (int i = 0; i < ${K}; i++) { float c = dot(n, DD[i]); if (c > 0.) { float q = c * seen(p + n * rad * .008 * (1.2 - c), i); s += texelFetch(lights, ivec2(i, 0), 0).rgb * q; v += q; w += c; } } return vec4(s * 3.14159265 / w, v / w); }
  float deep(vec2 u){ u = u / rad * .5 + .5; float d = textureLod(lamp, u, 0.).r; return d > .9999 || max(abs(u.x - .5), abs(u.y - .5)) > .5 ? 1e3 : d * 2. * rad; }
  float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); } vec2 disc(int i, float n, vec2 a){ a.x = a.x * 6.2831853 + float(i) * 2.399963; return sqrt((float(i) + a.y) / n) * vec2(cos(a.x), sin(a.x)); }
  float lamplight(vec3 p, vec3 n, float high){ float c = dot(n, LD), b = soft * .85; if (c <= -b) return 0.; float face = c > b ? c : (c + b) * (c + b) / (4. * b); vec3 q = p - mid; vec2 at = vec2(dot(q, LU), dot(q, LV)), slope = -vec2(dot(n, LU), dot(n, LV)) / max(c, .3); float far = rad - dot(q, LD), near = rad * .003 + .0003, sum = 0., k = 0., lit = 0.;
    vec2 a = fract(vec2(grain(gl_FragCoord.xy), grain(gl_FragCoord.yx + 9.)) + dice * vec2(.7548777, .5698403));
    for (int i = 0; i < 10; i++) { float h = (float(i) + a.y) / 10., g = a.x * 6.2831853 + float(i) * 2.399963; h *= h * min(far, 2. * rad); vec2 o = vec2(cos(g), sin(g)) * h * soft; float d = deep(at + o); if (d < far - max(h * high, dot(slope, o) + near)) { sum += d; k++; } } if (k < .5) return face;
    float pen = (far - sum / k) * soft + rad * .0015; for (int i = 0; i < 16; i++) { vec2 o = disc(i, 16., a.yx) * pen; lit += step(far - dot(slope, o) - near, deep(at + o)); } return face * lit / 16.; }`;
const FULL = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', PASS = { depthTest: false, depthWrite: false };

export async function open(host, o = {}) {
  let r; try { r = new THREE.WebGLRenderer({ powerPreference: 'high-performance' }); } catch { throw fail('no-webgl'); }
  if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float')) { r.dispose(); throw fail('no-webgl'); }
  let tool; try { tool = o.src.isObject3D ? o.src : await load(o.src, o.signal); } catch (e) { r.dispose(); throw e; }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, canvas = r.domElement, keep = [], half = { type: THREE.HalfFloatType, depthBuffer: false };
  const target = (w, h, more) => { const t = new THREE.WebGLRenderTarget(w, h, more); keep.push(t); return t; }, table = new THREE.Group(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(SCENE.lens, 1, 0.02, 8), box = new THREE.Box3().setFromObject(tool, true), mid = box.getCenter(V3()), v = V3();
  r.autoClear = false; table.add(tool); scene.add(table);

  /* everything that throws a shadow, as one mesh; how far it reaches from the middle */
  const solid = []; let reach = 0, rad = 0.02; tool.updateMatrixWorld(true);
  tool.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld); if (!m.material.transparent) solid.push(v.x, v.y, v.z); reach = Math.max(reach, Math.hypot(v.x, v.z)); rad = Math.max(rad, v.distanceTo(mid) * 1.02); } });
  const cast = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(solid, 3)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false })), dim = new THREE.Scene(), eyeOf = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0, 2 * rad); cast.frustumCulled = false; dim.add(cast);
  const shade = (w, h, compare) => { const t = target(w, h, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), d = t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); if (compare) { d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; } t.scissorTest = true; return t; };
  const tiles = shade(6 * SIDE, 4 * SIDE, true), lamp = shade(1024, 1024);
  const vecs = () => Array.from({ length: K }, () => V3()), L = { spin: { value: new THREE.Vector2(1, 0) }, tiles: { value: tiles.depthTexture }, lamp: { value: lamp.depthTexture }, lights: { value: null }, DD: { value: vecs() }, UU: { value: vecs() }, VV: { value: vecs() }, mid: { value: mid }, LU: { value: V3() }, LV: { value: V3() }, LD: { value: V3() }, keyE: { value: V3() }, rad: { value: rad }, soft: { value: SOFT }, dice: { value: 0 } };
  const turnIn = new THREE.Matrix4(), look = (t, x, y, s, D, U, W) => { U.set(0, 1, 0); if (Math.abs(D.y) > 0.99) U.set(1, 0, 0); U.cross(D).normalize(); W.crossVectors(D, U); eyeOf.quaternion.setFromRotationMatrix(turnIn.makeBasis(U, W, D)); eyeOf.position.copy(mid).addScaledVector(D, rad); eyeOf.updateMatrixWorld(); t.viewport.set(x, y, s, s); t.scissor.set(x, y, s, s); r.setRenderTarget(t); r.clear(false, true, false); r.render(dim, eyeOf); };
  /* a new set of directions: the same even spread, turned at random */
  const spread = new THREE.Quaternion(), tile = (i) => { const D = L.DD.value[i], y = 1 - 2 * (i + 0.5) / K, q = Math.sqrt(1 - y * y), a = i * 2.399963; D.set(Math.cos(a) * q, y, Math.sin(a) * q).applyQuaternion(spread); look(tiles, (i % 6) * SIDE, Math.floor(i / 6) * SIDE, SIDE, D, L.UU.value[i], L.VV.value[i]); };

  /* full pictures: a small program each */
  const flat = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), none = new THREE.Camera(); quad.frustumCulled = false; flat.add(quad);
  const program = (fragmentShader, uniforms = {}, more = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: `varying vec2 u; ${fragmentShader}`, uniforms, ...PASS, ...more }); keep.push(m); return m; }, draw = (m, t) => { quad.material = m; r.setRenderTarget(t); r.render(flat, none); };
  const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

  /* sheet and ground come out as light as on the cover */
  const roomE = V3(...DAY.room), keyE = V3(...DAY.key), sun = V3(...LAMP).normalize(), day = roomE.clone().addScaledVector(keyE, sun.y), gain = before(SCENE.paperShown) * Math.PI / (SCENE.paper * day.y), ground = V3(...[16, 8, 0].map((s, i) => before((SCENE.ground >> s) & 255) / gain * Math.PI / day.getComponent(i)));
  const BELOW = `uniform vec3 day; vec3 below(vec3 d, float white){ vec2 q = d.xz / max(-d.y, .02) * 6.; return day * mix(cloth(q), vec3(${SCENE.paper}), white * (1. - smoothstep(12., 14., length(q)))) / 3.14159265; }`;
  const lights = target(K, 1, { ...half, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), lit = program(`${SKY} ${back} ${BELOW} uniform vec3 DD[${K}]; void main(){ vec3 d = DD[int(gl_FragCoord.x)]; d = vec3(spin.x * d.x + spin.y * d.z, d.y, -spin.y * d.x + spin.x * d.z); gl_FragColor = vec4(d.y > 0. ? room(d) : below(d, 1.), 1.); }`, { DD: L.DD, spin: L.spin, day: { value: day } }); L.lights.value = lights.texture;
  /* what mirrors see */
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { day: { value: day } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; ${SKY} ${BELOW} void main(){ vec3 q = normalize(d); float p; gl_FragColor = vec4(q.y > 0. ? room(q) + key(q, p) : below(q, 1.), 1.); }` })), around = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); around.add(dome);
  const env = pm.fromScene(around, 0, 0.1, 10); keep.push(env, dome.geometry, dome.material, pm); scene.environment = env.texture;

  /* the light above in the materials of three.js, in place of their own. What a face mirrors of the sheet depends on how high it is above it, and what
     a tool throws on itself has the colour of the tool */
  const MIRROR = 'vec3 mirror(vec3 v, vec3 n, float rough, vec3 at){ vec3 d = transformDirectionByInverseViewMatrix(normalize(mix(reflect(-v, n), n, pow4(rough))), viewMatrix); if (d.y < 0.) d = vec3(at.xz * 100. + d.xz / max(-d.y, .02) * max(at.y * 100., .5), -6.).xzy; return textureLod(envMap, d, roughnessToMip(rough)).rgb; }';
  tool.traverse((m) => { if (!m.isMesh || m.material.isMeshBasicMaterial) return; m.material.onBeforeCompile = (s) => { Object.assign(s.uniforms, L); const lights = '#include <lights_physical_pars_fragment>'; s.fragmentShader = s.fragmentShader.replace(lights, `${lights}\n${LIGHT}\n${MIRROR}`).replace('#include <lights_fragment_maps>', `{ mat3 W = mat3(viewMatrix); vec3 at = cameraPosition - vViewPosition * W, P = back(at), N = back(geometryNormal * W); vec4 e = roomlight(P, N); float open = mix(e.a, 1., .25);
      iblIrradiance += e.rgb + keyE * lamplight(P + back(nonPerturbedNormal * W) * .0006, N, 0.) + (1. - e.a) * .3 * keyE * mix(vec3(.25), diffuseColor.rgb, .7); radiance += mirror(geometryViewDir, geometryNormal, material.roughness, at) * open;
      #ifdef USE_CLEARCOAT
        clearcoatRadiance += mirror(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness, at) * open;
      #endif
    }`); }; });
  /* sheet and ground: how much of the room each point sees is worked out once, the lamp's shadow for every picture */
  const worn = target(384, 384, half), wear = program(`${LIGHT} void main(){ vec3 p = vec3((u.x - .5) * ${AREA}, .0004, (u.y - .5) * ${AREA}); float s = 0., w = 0.; for (int i = 0; i < ${K}; i++) { float c = DD[i].y * texelFetch(lights, ivec2(i, 0), 0).g; if (c > 0.) { w += c; s += c * seen(p, i); } } gl_FragColor = vec4(s, w, 0., 1.); }`, L, ADD);
  const laid = (geometry, y, code) => { const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { ...L, worn: { value: worn.texture }, ground: { value: ground }, roomE: { value: roomE } }, vertexShader: 'varying vec3 at, up; void main(){ at = position; up = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 at, up; uniform sampler2D worn; uniform vec3 ground, roomE; ${LIGHT} const vec2 HALF = vec2(${SCENE.sheet}) * .5; float edge(vec2 p){ vec2 e = abs(p) - HALF; return length(max(e, 0.)) + min(max(e.x, e.y), 0.); } float rise(float x){ return pow(max(0., x * .5 - .45) / .55, 1.8); }
      void main(){ vec2 s = at.xz / ${AREA} + .5; float v = 1., sky = 1., sun = 1.; vec3 c = vec3(${SCENE.paper}), n = normalize(up); if (max(abs(s.x - .5), abs(s.y - .5)) < .5) { vec2 w = texture2D(worn, s).rg; v = w.x / w.y; } ${code} gl_FragColor = vec4(c / 3.14159265 * (roomE * mix(v, 1., .08) * sky + keyE * lamplight(at + n * .0004, n, 1.) * sun), 1.); }` })); m.position.y = y; m.frustumCulled = false; table.add(m); keep.push(geometry, m.material); };
  laid(leaf(), -0.00002, '');
  laid(new THREE.CircleGeometry(4, 64).rotateX(-Math.PI / 2), -BED, `c = ground; float d = edge(at.xz); if (d < .03) { vec2 q = clamp(at.xz / HALF, -1., 1.); float h = ${BED} + dot(vec4(${LIFT}), vec4(rise(-q.x - q.y), rise(q.x - q.y), rise(q.x + q.y), rise(q.y - q.x))); sky = .56 + .44 * d / sqrt(d * d + h * h); d = edge(at.xz + LD.xz / LD.y * h); sun = smoothstep(-soft * h, soft * h, d); }`);
  const air = new THREE.Color().setRGB(...ground.clone().multiply(day).divideScalar(Math.PI).toArray()), wipe = (t) => { r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); r.setClearColor(air, 1); }; r.setClearColor(air, 1);

  /* the quick picture is in `first`; those that follow while nothing moves are added up in `total`, which is faded in over it */
  let shot, first, total, frames = 0, id = 0, closed = false, W = 0, H = 0, coarse = 1, last = 0, pace = 16; const fine = Math.min(2, devicePixelRatio || 1);
  const add = program('uniform sampler2D map; void main(){ gl_FragColor = vec4(texture2D(map, u).rgb, 1.); }', { map: { value: null } }, ADD), show = program(`${CURVE} uniform sampler2D map, first; uniform float gain, part; void main(){ vec4 s = texture2D(map, u); gl_FragColor = vec4(curve(mix(texture2D(first, u).rgb, s.rgb / max(s.a, 1.), part) * gain) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.); }`, { map: { value: null }, first: { value: null }, part: { value: 0 }, gain: { value: gain } });
  const size = (k) => { const w = Math.max(1, Math.round(host.clientWidth * fine * k)), h = Math.max(1, Math.round(host.clientHeight * fine * k)); if (w === W && h === H) return; W = w; H = h; for (const t of [shot, first, total]) if (t) { t.dispose(); keep.splice(keep.indexOf(t), 1); } r.setSize(w, h, false); shot = target(w, h, { type: THREE.HalfFloatType, samples: 4 }); first = target(w, h, half); total = target(w, h, half); add.uniforms.map.value = shot.texture; show.uniforms.map.value = total.texture; show.uniforms.first.value = first.texture; frames = 0; };

  const far = farther(reach), start = { turn: o.turn || 0, above: o.above ?? SCENE.above, zoom: o.zoom || 1 }, now = { ...start }, goal = { ...start }, speed = { turn: 0 }, points = []; let level = 0;
  const halton = (i, b) => { let f = 1, x = 0; while (i > 0) { f /= b; x += f * (i % b); i = Math.floor(i / b); } return x; }, smooth = (x) => { x = Math.min(1, Math.max(0, (x - 0.6) / 0.4)); return 1 - x * x * (3 - 2 * x); };
  for (let i = 1, U = V3(0, 1, 0).cross(sun).normalize(), W = V3().crossVectors(sun, U); points.length < STILL; i++) { const a = halton(i, 2) * 2 - 1, b = halton(i, 3) * 2 - 1; if (halton(i, 5) < smooth(Math.abs(a)) * smooth(Math.abs(b))) { const p = sun.clone().addScaledVector(U, a * WIDTH[0]).addScaledVector(W, b * WIDTH[1]).normalize(); points.push(p); level += p.dot(sun) / STILL; } }
  const shine = (d, soft, power) => { const { x, y } = L.spin.value; L.LD.value.set(d.x * x - d.z * y, d.y, d.x * y + d.z * x); L.soft.value = soft; L.keyE.value.copy(keyE).multiplyScalar(power); look(lamp, 0, 0, 1024, L.LD.value, L.LU.value, L.LV.value); };
  const place = () => {
    const t = (now.turn + SCENE.turn) * RAD, ease = Math.min(1, Math.abs(((now.turn % 360) + 540) % 360 - 180) / 40), close = Math.min(1, Math.max(0, (now.zoom - 1) / 0.8)), e = eye({ away: SCENE.away * (1 + (far - 1) * ease * ease * (3 - 2 * ease)) / now.zoom, above: now.above, look: SCENE.look + (mid.y - SCENE.look) * close, drop: SCENE.drop * (1 - close) });
    table.rotation.y = t; L.spin.value.set(Math.cos(t), Math.sin(t)); cam.position.fromArray(e.eye); cam.lookAt(...e.at); cam.aspect = W / H; cam.fov = cam.aspect >= 1 ? SCENE.lens : 2 * Math.atan(Math.tan(SCENE.lens / 2 * RAD) / cam.aspect) / RAD; scene.updateMatrixWorld(true); cam.updateMatrixWorld();
  };
  function frame(k) {
    size(k); if (!frames) { place(); shine(sun, SOFT, 1); } else shine(points[frames - 1], FINE, 1 / level); if (frames) { if (frames % 4 === 1) spread.random(); for (let i = (frames - 1) % 4; i < K; i += 4) tile(i); cam.setViewOffset(W, H, halton(frames, 2) - 0.5, halton(frames, 3) - 0.5, W, H); } else { cam.clearViewOffset(); cam.updateProjectionMatrix(); }
    L.dice.value = frames || Math.round(last) % 97; draw(lit, lights); r.setRenderTarget(shot); r.clear(); r.render(scene, cam);
    if (frames < 2) wipe(frames ? total : first); draw(add, frames ? total : first); const p = Math.min(1, frames / 16); show.uniforms.part.value = p * p * (3 - 2 * p); draw(show, null); frames++;
  }
  const ask = () => { if (!id && !closed) id = requestAnimationFrame(tick); }, near = (a, b, e) => Math.abs(a - b) < e;
  function tick(time) {
    id = 0; const dt = Math.min(50, time - last || 16); last = time; let moved = false;
    if (!held.size && Math.abs(speed.turn) > 0.004) { goal.turn += speed.turn * dt; speed.turn *= Math.exp(-dt / 260); moved = true; } else if (!held.size) speed.turn = 0;
    for (const k of ['turn', 'above', 'zoom']) if (now[k] !== goal[k]) { const e = k === 'zoom' ? 0.001 : 0.02; now[k] = calm || near(now[k], goal[k], e) ? goal[k] : now[k] + (goal[k] - now[k]) * (1 - Math.exp(-dt / 55)); moved = true; }
    if (moved) { pace += frames < 2 ? (dt - pace) * 0.15 : 0; frames = 0; if (pace > 36) { coarse = Math.max(0.4, coarse * 0.7); pace = 16; } }
    else if (view.steady) return;
    const fresh = !frames; frame(moved ? coarse : 1); if ((moved || fresh) && o.onview) o.onview(view);          /* fresh without moved: the stage has another size */ if (moved || !view.steady) ask();
  }

  /* hands and keys */
  let pull = 0; const held = new Map(), limit = () => { goal.above = Math.min(88, Math.max(3, goal.above)); goal.zoom = Math.min(Math.max(1.2, SCENE.away / Math.max(0.14, reach * 1.15 + 0.05)), Math.max(0.85, goal.zoom)); }, off = new AbortController(), on = (t, k, f, more) => t.addEventListener(k, f, { signal: off.signal, ...more });
  on(canvas, 'pointerdown', (e) => { if (e.button) return; canvas.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); pull = held.size > 1 ? 99 : 0; speed.turn = 0; canvas.style.cursor = 'grabbing'; if (e.pointerType === 'mouse') canvas.focus({ preventScroll: true }); });
  on(canvas, 'pointermove', (e) => {
    const p = held.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], w = host.clientWidth || 1; pull += Math.abs(dx) + Math.abs(dy);
    if (held.size === 2) { const q = [...held].find(([k]) => k !== e.pointerId)[1], a = Math.hypot(p[0] - q[0], p[1] - q[1]), b = Math.hypot(e.clientX - q[0], e.clientY - q[1]); if (a > 8) goal.zoom *= b / a; goal.turn += dx / w * 100; goal.above += dy / w * 60; }
    else { goal.turn += dx / w * 210; goal.above += dy / w * 120; const s = dx / w * 210 / Math.max(8, e.timeStamp - (p[2] || e.timeStamp - 16)); speed.turn = calm ? 0 : speed.turn * 0.6 + s * 0.4; }
    held.set(e.pointerId, [e.clientX, e.clientY, e.timeStamp]); limit(); ask();
  });
  /* a finger covers more than one point: the model within 14 px of the tap counts */
  const close = (x, y) => { for (const far of [7, 14]) for (let i = 0; i < 8; i++) { const p = view.pick(x + far * Math.cos(i * 45 * RAD), y + far * Math.sin(i * 45 * RAD)); if (p) return p; } return null; };
  const drop = (e) => { const p = held.get(e.pointerId); if (!p) return; if (o.onpick && e.type === 'pointerup' && pull < 5) o.onpick(view.pick(e.clientX, e.clientY) || (e.pointerType === 'mouse' ? null : close(e.clientX, e.clientY)), view); if (held.size > 1 || e.timeStamp - (p[2] || 0) > 60) speed.turn = 0; held.delete(e.pointerId); if (!held.size) canvas.style.cursor = 'grab'; ask(); }; on(canvas, 'pointerup', drop); on(canvas, 'pointercancel', drop);
  on(canvas, 'wheel', (e) => { if (!e.ctrlKey && document.activeElement !== canvas) return; const was = goal.zoom; goal.zoom *= Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.008 : 0.0014)); limit(); if (goal.zoom !== was || e.ctrlKey) e.preventDefault(); ask(); }, { passive: false });
  const KEYS = { ArrowLeft: () => (goal.turn -= 15), ArrowRight: () => (goal.turn += 15), ArrowUp: () => (goal.above += 8), ArrowDown: () => (goal.above -= 8), '+': () => (goal.zoom *= 1.2), '=': () => (goal.zoom *= 1.2), '-': () => (goal.zoom /= 1.2), Home: () => view.reset(), 0: () => view.reset() }; if (o.onpick) KEYS.Enter = () => { const b = canvas.getBoundingClientRect(); o.onpick(view.pick(b.left + b.width * cross[0], b.top + b.height * cross[1]), view); };
  const cross = [0.5, 0.5], WAYS = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }, aim = (dx, dy) => { cross[0] = Math.min(0.98, Math.max(0.02, cross[0] + dx / (host.clientWidth || 1))); cross[1] = Math.min(0.98, Math.max(0.02, cross[1] + dy / (host.clientHeight || 1))); cross.forEach((v, i) => host.style.setProperty(i ? '--cross-y' : '--cross-x', (v * 100).toFixed(2) + '%')); };
  on(canvas, 'keydown', (e) => { if (!KEYS[e.key] || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); if (o.onpick && e.shiftKey && WAYS[e.key]) { aim(...WAYS[e.key]); return; } speed.turn = 0; KEYS[e.key](); limit(); ask(); });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); view.close(); if (o.onlost) o.onlost(); });
  canvas.tabIndex = 0; canvas.setAttribute('role', 'application'); if (o.label) canvas.setAttribute('aria-label', o.label); if (o.help) canvas.setAttribute('aria-description', o.help);
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:pan-y;border-radius:inherit;outline-offset:-3px';
  const watch = new ResizeObserver(() => { if (W) { frames = 0; ask(); } }), ray = new THREE.Raycaster(), hit = (x, y) => { ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), cam); return ray.intersectObject(tool, true)[0]; };
  const view = {
    canvas, tool, get turn() { return now.turn; }, get above() { return now.above; }, get zoom() { return now.zoom; }, get steady() { return frames > (coarse < 1 ? 20 : STILL); },
    set(to) { Object.assign(goal, to); limit(); speed.turn = 0; ask(); }, reset() { const full = Math.round((goal.turn - start.turn) / 360) * 360; view.set({ ...start, turn: start.turn + full }); },
    pick(x, y) { const b = canvas.getBoundingClientRect(), h = hit((x - b.left) / b.width, (y - b.top) / b.height); if (!h) return null; const p = table.worldToLocal(h.point); return { x: p.x, y: p.y, z: p.z }; },
    spot(p) { const w = table.localToWorld(V3(p.x, p.y, p.z)), d = w.distanceTo(cam.position), s = w.clone().project(cam), x = s.x / 2 + 0.5, y = 0.5 - s.y / 2, h = hit(x, y); return { x: x * host.clientWidth, y: y * host.clientHeight, hidden: !!h && h.distance < d - 0.002 }; },
    close() { if (closed) return; closed = true; cancelAnimationFrame(id); off.abort(); watch.disconnect(); canvas.remove(); host.style.removeProperty('--cross-x'); host.style.removeProperty('--cross-y'); tool.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); for (const x of Object.values(m.material)) if (x && x.isTexture) { x.dispose(); if (!o.src.isObject3D && x.image && x.image.close) x.image.close(); } m.material.dispose(); } }); cast.geometry.dispose(); cast.material.dispose(); quad.geometry.dispose(); keep.forEach((x) => x.dispose()); r.dispose(); if (!r.getContext().isContextLost()) r.forceContextLoss(); }
  };
  limit(); Object.assign(now, goal);

  /* first the light on the paper, then the programs for the materials, then the first picture; only then does the view cover the picture */
  for (let b = 0; b < 12; b++) { if (b) spread.random(); for (let i = 0; i < K; i++) tile(i); L.spin.value.set(Math.cos(SCENE.turn * RAD), Math.sin(SCENE.turn * RAD)); draw(lit, lights); if (!b) wipe(worn); draw(wear, worn); }
  size(1); r.setRenderTarget(shot); await r.compileAsync(scene, cam); if (o.signal && o.signal.aborted) { view.close(); throw fail('stopped'); }
  frame(1); if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.append(canvas); canvas.animate([{ opacity: 0 }, { opacity: 1 }], 250); watch.observe(host); if (o.onview) o.onview(view); ask(); return view;
}
