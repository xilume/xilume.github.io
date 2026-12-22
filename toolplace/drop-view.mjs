/* The picture on the publish stage: the end of an arm, Basalt, and the maker's own tool under it.
   Light, room and materials are those of model.mjs, so the maker's tool looks like the five on the wall. They are copied here
   because model.mjs keeps them to itself and draws one fixed tool.
   drop.mjs fetches this file when the page is idle, or when a file is chosen, and calls start(). Nothing here asks the network for anything. */
import * as THREE from '../vendor/three/three.module.min.mjs';
import * as GEO from '../stage/geo.mjs';

const DEG = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TILT = 9, FOV = 14, YAW = -28 * DEG;
const MOD = 0.0195, MOD_R = 0.030;          /* the tool module that every tool carries: drawn between Basalt and the maker's part, never lettered */
const APART = 0.0028;                       /* how far apart the points of the five tools stand in their still pictures */
const STAND = 1500;                         /* how long the maker sees the tool as it is before the sheet of light passes, ms */

if (!/0\.12 \* getIBLIrradiance/.test(THREE.ShaderChunk.lights_fragment_maps)) THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/, 'iblIrradiance += 0.12 * getIBLIrradiance( geometryNormal );');

const NOISE = `
  float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
function grain(mat, amount, scale) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;' + NOISE)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q = vObj * ${scale.toFixed(1)}; float e = 0.35, n0 = vn(q);
          vec3 g = vec3(vn(q + vec3(e,0,0)) - n0, vn(q + vec3(0,e,0)) - n0, vn(q + vec3(0,0,e)) - n0);
          normal = normalize(normal - ${amount.toFixed(4)} * (viewMatrix * vec4(g, 0.0)).xyz); }`);
  };
  mat.customProgramCacheKey = () => 'grain' + amount + scale;
  return mat;
}
function materials() {
  const std = (o) => new THREE.MeshStandardMaterial(o), phys = (o) => new THREE.MeshPhysicalMaterial(o);
  return {
    shell: grain(phys({ color: 0xd9dde2, roughness: 0.42, clearcoat: 0.18, clearcoatRoughness: 0.34, specularIntensity: 0.9 }), 0.035, 2600),
    graphite: grain(std({ color: 0x16181c, roughness: 0.5 }), 0.07, 2400),
    anodized: grain(std({ color: 0x3a3d43, roughness: 0.38, metalness: 0.85 }), 0.04, 3200),
    module: grain(std({ color: 0x6a6e75, roughness: 0.34, metalness: 0.92 }), 0.035, 3400),
    steel: std({ color: 0xe4e6e9, roughness: 0.17, metalness: 1 }),
    alu: grain(std({ color: 0xc3c7cd, roughness: 0.28, metalness: 1 }), 0.02, 3600),
    gold: std({ color: 0xe0a94c, roughness: 0.24, metalness: 1 }),
    ramp: grain(std({ color: 0x9ea3aa, roughness: 0.4, metalness: 0.85 }), 0.03, 3200),
    rubber: std({ color: 0x0c0d10, roughness: 0.78 }),
    index: std({ color: 0xf2efe8, roughness: 0.5 }),
    signal: std({ color: 0x15171b, roughness: 0.5 }),
    lens: phys({ color: 0xc4ccd8, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xdfeaff, emissiveIntensity: 1.5 }),
    led: std({ color: 0xff9a3d, roughness: 0.3, emissive: 0xff7a1a, emissiveIntensity: 1.5 })
  };
}
function room(renderer, front) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x030407);
  const soft = (w, h, color, k, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color).multiplyScalar(k) } },
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; varying vec2 u; void main(){ vec2 a = abs(u); float f = (1.0 - smoothstep(0.45, 1.0, a.x)) * (1.0 - smoothstep(0.45, 1.0, a.y)); gl_FragColor = vec4(c * f, 1.0); }' }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  soft(4.6, 2.6, 0xffffff, 9, [0.9, 4.6, 1.2]);
  soft(1.8, 6.4, 0xbcd0ff, 13, [-4.5, 1.6, -0.6]);
  soft(1.4, 6.0, 0xffffff, 10, [4.5, 1.4, -0.9]);
  soft(7.0, 1.4, 0xcfe0ff, 6, [0.2, 2.8, -4.6]);
  soft(2.4, 3.4, 0xffffff, 1.6 * front, [1.9, 1.2, 4.8]);
  if (front > 1) soft(3.2, 5.0, 0xe6eeff, 0.9 * front, [-0.6, 0.8, 5.2]);
  soft(1.8, 3.4, 0xdbe6ff, 3.4, [4.3, -0.8, 2.5]);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ color: 0x070a12, side: THREE.DoubleSide })); f.position.y = -2.2; f.lookAt(0, 0, 0); s.add(f);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.012).texture;
  pm.dispose();
  s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return t;
}
/* a tool's own frame runs from the mount face outward along +z; here it hangs with the mount at the top */
const hang = (g, turn) => { const s = new THREE.Group(); g.rotation.set(Math.PI / 2, 0, 0); s.add(g); s.rotation.y = turn * DEG; return s; };
function wrist(M) {
  const g = new THREE.Group(), add = (geo, mat) => g.add(new THREE.Mesh(GEO.crease(geo), mat));
  add(GEO.lathe([[0, 0.002], [0.0350, 0.002], [0.0362, 0.0032], [0.0362, 0.0150], [0.0350, 0.0162], [0.0350, 0.0180], [0.0400, 0.0200], [0.0412, 0.0216], [0.0412, 0.3], [0, 0.3]], 96), M.shell);
  add(GEO.lathe([[0, 0], [0.0155, 0], [0.0157, 0.0002], [0.0157, 0.004], [0, 0.004]], 64), M.shell);
  g.rotation.x = -Math.PI / 2;
  return g;
}
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LIGHT = { key: { at: [1.3, 1.15, 0.6], size: 0.5, k: 2.9, c: 0xffffff }, rim: { at: [-1.5, 0.35, -0.7], size: 0.4, k: 4.2, c: 0xa9c4ff }, sky: { k: 0.4, top: new THREE.Color(0xc4d4ff), low: new THREE.Color(0x2c3f66) } };
const SRGB = 'vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }';

/* The screwdriver of the wall as a binary STL in millimetres, so that the example goes the same way as a maker's file. */
export function example() {
  const M = materials(), g = GEO.buildDriver(M), out = [], v = V(0, 0, 0);
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh || o.name === 'mate' || o.name === 'index' || o.material === M.module) return;          /* the module is not the maker's part */
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); out.push(v.x * 1000, v.y * 1000, v.z * 1000); }
  });
  const T = out.length / 9, buf = new ArrayBuffer(84 + T * 50), d = new DataView(buf);
  d.setUint32(80, T, true);
  for (let t = 0; t < T; t++) for (let k = 0; k < 9; k++) d.setFloat32(84 + t * 50 + 12 + k * 4, out[t * 9 + k], true);
  return buf;
}

/* opts: frame() gives { k: pixels per millimetre, ax: where the tool axis is across the picture (0 to 1), y: pixels from the top to the mount face }
         onlive(), onlost(), onview(robot)
         onpose({ x, y, k, kx, w })   where the camera has the tool now: the axis and the mount face in pixels, pixels per millimetre down and across, and the width
   It is built in steps with a pause after each, and the shaders are built beside the page: a slow phone goes on answering while the picture is prepared. */
export async function start(canvas, opts) {
  const rest = () => new Promise((ok) => { setTimeout(ok, 0); });
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0); r.localClippingEnabled = true;

  /* ---------- the scene ---------- */
  const sc = new THREE.Scene(), spin = new THREE.Group(); sc.add(spin);
  await rest();
  sc.environment = room(r, 1.6);
  await rest();
  /* what the sheet of light has not passed yet, what it has, and how far the tool has come out of the mount */
  const below = new THREE.Plane(V(0, -1, 0), 1), above = new THREE.Plane(V(0, 1, 0), -1), grown = new THREE.Plane(V(0, 1, 0), 99);
  const M = materials();
  const skin = grain(new THREE.MeshPhysicalMaterial({ color: 0xd9dde2, roughness: 0.42, clearcoat: 0.18, clearcoatRoughness: 0.34, specularIntensity: 0.9, clippingPlanes: [below, grown], clipShadows: true }), 0.035, 2600);
  const hide = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4, clippingPlanes: [above] });
  const dots = new THREE.ShaderMaterial({ uniforms: { sz: { value: 1 }, y: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute float site; uniform float sz, y; varying float vS, vL, vF, vN; void main(){ vec3 n = normalize(normalMatrix * normal); vF = n.z; vL = clamp(dot(n, normalize(vec3(-0.5, 0.55, 0.62))), 0.0, 1.0); vS = site; vec4 w = modelMatrix * vec4(position, 1.0); vN = 1.0 - smoothstep(0.0, 0.016, w.y - y); vec4 q = viewMatrix * w; q.xyz += n * 0.0004; gl_Position = w.y < y ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * q; gl_PointSize = sz * (0.8 + 0.55 * vL + 0.5 * vN) * (site > 0.5 ? 2.0 : 1.0); }',
    fragmentShader: 'varying float vS, vL, vF, vN; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float a = vF < 0.02 ? 0.12 : 0.5 + 0.5 * vL; vec3 c = mix(vec3(0.10, 0.26, 0.82), vec3(0.72, 0.85, 1.0), max(vL, vN)); if (vS > 0.5) { c = vec3(1.0, 0.56, 0.12); a = max(a, 0.95); } gl_FragColor = vec4(c * a, a); }' });
  const base = GEO.buildBase(M); await rest();
  const top = wrist(M), hold = hang(base, 90), mod = hang(GEO.buildModule(M), 0); await rest(); hold.position.y = top.position.y = 0.0315;
  const bodyIn = new THREE.Group(), solidIn = new THREE.Group(), dotsIn = new THREE.Group(), body = hang(bodyIn, 0), cloud = new THREE.Group();
  cloud.add(hang(solidIn, 0), hang(dotsIn, 0)); cloud.visible = body.visible = false;
  body.position.y = cloud.position.y = -MOD;          /* the maker's part begins under the module */
  spin.add(body, hold, top, mod, cloud);
  [hold, top, mod].forEach((g) => g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }));
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { a: { value: 0 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float a; varying vec2 u; void main(){ float d = length(u); float f = smoothstep(1.0, 0.86, d) * 0.16 + smoothstep(0.05, 0.0, abs(d - 0.93)) * 0.9; gl_FragColor = vec4(vec3(0.19, 0.41, 1.0) * f * a * 1.5, f * a * 0.7); }' }));
  beam.rotation.x = -Math.PI / 2; beam.visible = false; sc.add(beam);

  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60), look = V(0, 0, 0), aimAt = V(0, 0, 0);
  const lamp = () => { const l = new THREE.DirectionalLight(0xffffff, 1), s = l.shadow; l.castShadow = true; s.mapSize.setScalar(coarse ? 1024 : 2048); s.camera.near = 0.05; s.camera.far = 6; s.bias = -0.00012; s.radius = 1; sc.add(l, l.target); return l; };
  const lamps = [lamp(), lamp(), lamp(), lamp()], up = V(0, 1, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0);
  /* a soft light from the front left, close to the tool. It fades along the part, so a flat face is not one grey; the wrist stays outside it */
  const front = new THREE.SpotLight(0xeef2ff, 1, 0, 0.7, 1, 2); sc.add(front, front.target);
  /* the shadow lamps cover the hardware and the whole tool */
  function reach(len) {
    const R = Math.max(0.2, len + 0.14) * 0.62, L = Math.max(0.13, len);
    front.position.set(-0.75 * L, 0.28 * L, 1.15 * L); front.target.position.set(0, -0.35 * L, 0); front.intensity = len ? 1.9 * L * L : 0;
    aimAt.set(0, 0.03 - len / 2, 0);
    for (const l of lamps) { const s = l.shadow; s.camera.left = s.camera.bottom = -R; s.camera.right = s.camera.top = R; s.normalBias = R * 0.0011; s.camera.updateProjectionMatrix(); l.target.position.copy(aimAt); }
  }
  const put = (l, v) => l.position.copy(v).setLength(3).add(aimAt);
  const area = (l, spec, i, b1, b2) => {
    const c = V(...spec.at), d = c.clone().normalize(); t1.crossVectors(up, d).normalize(); t2.crossVectors(d, t1);
    if (i) c.addScaledVector(t1, (halton(i, b1) - 0.5) * 2 * spec.size).addScaledVector(t2, (halton(i, b2) - 0.5) * 2 * spec.size);
    l.color.set(spec.c); l.intensity = spec.k; put(l, c);
  };
  const sky = (l, az, el2) => { put(l, V(Math.cos(az) * Math.cos(el2), Math.sin(el2), Math.sin(az) * Math.cos(el2))); l.color.copy(LIGHT.sky.low).lerp(LIGHT.sky.top, Math.sin(el2)); l.intensity = LIGHT.sky.k / 2; };
  function aim(i) {
    area(lamps[0], LIGHT.key, i, 2, 3); area(lamps[1], LIGHT.rim, i, 5, 7);
    if (!i) { sky(lamps[2], 70 * DEG, 60 * DEG); sky(lamps[3], 250 * DEG, 30 * DEG); return; }
    for (const [l, k, off] of [[lamps[2], i, 0], [lamps[3], i + 97, 0.5]]) sky(l, ((halton(k, 3) + off) % 1) * 2 * Math.PI, Math.asin(Math.pow(halton(k, 2), 0.62) * 0.985 + 0.012));
  }

  /* ---------- the picture: one frame while it moves, many added up when it rests ---------- */
  const float = r.extensions.has('EXT_color_buffer_float'), HF = THREE.HalfFloatType, N = coarse ? 40 : 72;
  const target = (type, depth, samples) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: depth, samples: samples || 0, minFilter: depth ? THREE.LinearFilter : THREE.NearestFilter, magFilter: depth ? THREE.LinearFilter : THREE.NearestFilter });
  const now = target(HF, true, 4), one = target(HF, true, 0); let sumA = target(float ? THREE.FloatType : HF, false), sumB = target(float ? THREE.FloatType : HF, false);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const flat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const add = flat({ a: { value: null }, b: { value: null }, first: { value: 1 } }, 'uniform sampler2D a, b; uniform float first; varying vec2 vUv; void main(){ vec4 s = min(texture2D(b, vUv), vec4(40.0)); gl_FragColor = first > 0.5 ? s : texture2D(a, vUv) + s; }');
  const show = flat({ t: { value: null }, s: { value: null }, k: { value: 0 }, m: { value: 0 } }, `uniform sampler2D t, s; uniform float k, m; varying vec2 vUv;
    vec3 neutral(vec3 c){ float st = 0.76, d = 0.15; float p = max(c.r, max(c.g, c.b)); if (p < st) return c; float dd = 1.0 - st; float np = 1.0 - dd * dd / (p + dd - st); c *= np / p; float g = 1.0 - 1.0 / (d * (p - np) + 1.0); return mix(c, vec3(np), g); }
    ${SRGB}
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){ vec4 c = mix(texture2D(t, vUv), texture2D(s, vUv) * k, m); float a = clamp(c.a, 0.0, 1.0); vec3 q = a > 0.0001 ? c.rgb / a : vec3(0.0);
      q = srgb(clamp(neutral(q), 0.0, 1.0)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0; gl_FragColor = vec4(clamp(q, 0.0, 1.0) * a, a); }`);
  const pass = (mat, to) => { quad.material = mat; r.setRenderTarget(to); r.render(qs, qc); };

  /* ---------- the tool ---------- */
  let len = 0, shape = null, cloudGeo = null, robot = false, scan = 0, want = false, out = true, pace = 0.9;
  function place() {
    const y = 0.004 - scan * (len + 0.012), has = !!shape;
    below.constant = scan <= 0 ? 1 : y; above.constant = -y;
    body.visible = has && scan < 1;
    cloud.visible = has && !!cloudGeo && scan > 0; dots.uniforms.y.value = scan >= 1 ? -99 : y; if (scan >= 1) above.constant = 99;
    beam.position.y = y; beam.visible = cloud.visible && scan < 1; beam.material.uniforms.a.value = Math.min(1, scan * 14, (1 - scan) * 14);
  }
  const empty = (g) => { while (g.children.length) g.remove(g.children[0]); };
  /* d: { positions, normals (9 numbers per triangle, metres, tool frame), len, radius, closed }, or null to take the tool away.
     first: the tool comes out of the module and stands there as it is for a moment; otherwise it is simply exchanged.
     In both cases the sheet of light follows once the points are there. */
  function tool(d, first) {
    empty(bodyIn); empty(solidIn); empty(dotsIn);
    if (shape) shape.dispose(); if (cloudGeo) cloudGeo.dispose();
    shape = cloudGeo = null; tweens = tweens.filter((t) => !t.tool);
    if (!d) { len = 0; scan = 0; robot = want = false; grown.constant = 99; reach(0); place(); wake(); return; }
    shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(d.positions, 3)); shape.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3));
    len = d.len + MOD;
    skin.side = d.closed ? THREE.FrontSide : THREE.DoubleSide; skin.needsUpdate = true;
    const m = new THREE.Mesh(shape, skin); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; bodyIn.add(m);
    const s = new THREE.Mesh(shape, hide); s.frustumCulled = false; solidIn.add(s);
    beam.scale.setScalar(d.radius + 0.02);
    want = first || robot; robot = false; scan = 0; pace = first ? 1.5 : 0.9; reach(len);
    if (opts.onview) opts.onview(false);
    if (first && !reduce) {
      const mine = shape;
      out = false; grown.constant = 0;
      run(0.6, (k) => { grown.constant = ease(k) * (len + 0.004); }, () => { grown.constant = 99; setTimeout(() => { if (shape === mine) { out = true; follow(); } }, STAND); }, true);
    } else { grown.constant = 99; out = true; }
    place(); wake();
  }
  /* p: { positions, normals, flags } of the engine */
  function points(p) {
    empty(dotsIn); if (cloudGeo) cloudGeo.dispose();
    cloudGeo = new THREE.BufferGeometry();
    cloudGeo.setAttribute('position', new THREE.BufferAttribute(p.positions, 3)); cloudGeo.setAttribute('normal', new THREE.BufferAttribute(p.normals, 3)); cloudGeo.setAttribute('site', new THREE.BufferAttribute(Float32Array.from(p.flags), 1));
    const pts = new THREE.Points(cloudGeo, dots); pts.frustumCulled = false; pts.renderOrder = 2; dotsIn.add(pts);
    place(); follow(); wake();
  }
  function follow() { if (want && out && cloudGeo) { want = false; view(true); } }
  function view(on, instant) {
    if (on && !cloudGeo) { want = true; return; }
    want = false;
    if (on === robot && !tweens.some((t) => t.scan)) return;
    robot = on;
    tweens = tweens.filter((t) => !t.scan);
    const from = scan, to = on ? 1 : 0, end = () => { scan = to; place(); if (opts.onview) opts.onview(robot); };
    if (reduce || instant) { end(); wake(); return; }
    if (opts.onview) opts.onview(robot);
    const t = run(pace * Math.abs(to - from) + 0.05, (k) => { scan = from + (to - from) * ease(k); place(); }, end, true); t.scan = true; pace = 0.9;
  }

  /* ---------- camera ---------- */
  let cw = 0, ch = 0, W = 0, H = 0, yaw = YAW, el0 = TILT * DEG, vel = 0, held = null, move = true, count = 0, per = 2, raf = 0, last = 0, tweens = [], live = false, dead = false, shift = 0, said = '';
  let F = opts.frame();
  function run(s, f, done, ofTool) { const t = { t: 0, s, f, done, tool: ofTool }; tweens.push(t); wake(); return t; }
  function glide(s) {
    const a = F, b = opts.frame();
    tweens = tweens.filter((t) => !t.cam);
    if (reduce || !s) { F = b; wake(); return; }
    run(s, (k) => { const e = ease(k); F = { k: a.k * Math.pow(b.k / a.k, e), ax: a.ax + (b.ax - a.ax) * e, y: a.y + (b.y - a.y) * e }; }, () => { F = b; }).cam = true;
  }
  function fit() {
    const b = canvas.getBoundingClientRect(); if (!b.width || !b.height) return;
    cw = b.width; ch = b.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), q = Math.min(1, Math.sqrt((coarse ? 1.5e6 : 3e6) / (cw * ch * dpr * dpr)));
    W = Math.max(2, Math.round(cw * dpr * q)); H = Math.max(2, Math.round(ch * dpr * q));
    r.setSize(W, H, false); for (const t of [now, one, sumA, sumB]) t.setSize(W, H);
    cam.aspect = cw / ch;
    if (!tweens.some((t) => t.cam)) F = opts.frame();
    wake();
  }
  function wake() { move = true; if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } }
  function pose() {
    const far = ch / F.k / 2000 / Math.tan(FOV / 2 * DEG);
    spin.rotation.y = yaw;
    look.set(0, -(ch / 2 - F.y) / F.k / 1000, 0);
    cam.position.set(0, look.y + far * Math.sin(el0), far * Math.cos(el0)); cam.lookAt(look); cam.updateMatrixWorld(); sc.updateMatrixWorld();
    /* the tool axis sits off-centre by moving the lens, so the tool is still seen from straight ahead */
    shift = (0.5 - F.ax) * W;
    dots.uniforms.sz.value = Math.min(1.25 * F.k, 2.7) * W / cw;          /* a small tool is drawn large: its points stay points */
    if (opts.onpose) {          /* the words and the ruler in the page follow the camera */
      const c = Math.cos(el0), at = { x: F.ax * cw, y: ch / 2 - (ch / 2 - F.y) * c, k: F.k * c, kx: F.k, w: cw }, now = at.x.toFixed(1) + ' ' + at.y.toFixed(1) + ' ' + at.k.toFixed(4);
      if (now !== said) { said = now; opts.onpose(at); }
    }
  }
  function frame(t) {
    raf = 0;
    if (!cw) { fit(); if (!cw) return; }
    const gap = last ? t - last : 16, dt = Math.min(0.05, gap / 1000); last = t;
    let moving = move || !!held; move = false;
    if (!held && Math.abs(vel) > 0.03) { yaw += vel * dt; vel *= Math.exp(-dt * 4.4); moving = true; }
    if (tweens.length) {
      for (const w of tweens.slice()) { w.t += dt / w.s; const k = Math.min(1, w.t); w.f(k); if (k >= 1) { tweens = tweens.filter((x) => x !== w); if (w.done) w.done(); } }
      moving = true;
    }
    if (moving) {
      count = 0; pose();
      cam.setViewOffset(W, H, shift, 0, W, H); aim(0);
      r.setRenderTarget(now); r.render(sc, cam);
      show.uniforms.t.value = now.texture; show.uniforms.s.value = sumA.texture; show.uniforms.m.value = 0; pass(show, null);
    } else {
      per = gap < 21 ? Math.min(6, per + 1) : gap > 36 ? Math.max(1, per - 1) : per;
      for (let j = 0; j < per && count < N; j++) {
        const i = ++count;
        cam.setViewOffset(W, H, shift + (halton(i, 2) + halton(i, 5) - 1) * 0.85, (halton(i, 3) + halton(i, 7) - 1) * 0.85, W, H); aim(i);
        r.setRenderTarget(one); r.render(sc, cam);
        add.uniforms.a.value = sumA.texture; add.uniforms.b.value = one.texture; add.uniforms.first.value = i === 1 ? 1 : 0; pass(add, sumB);
        const s = sumA; sumA = sumB; sumB = s;
      }
      const m = live ? Math.max(0, Math.min(1, (count - 10) / 18)) : 1;
      show.uniforms.s.value = sumA.texture; show.uniforms.k.value = 1 / count; show.uniforms.m.value = m; pass(show, null);
      if (!live && count >= Math.min(N, 24)) { live = true; if (opts.onlive) opts.onlive(); }
    }
    if (moving || held || count < N) raf = requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = { x: e.clientX, y: e.clientY, t: e.timeStamp }; vel = 0;
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-held'); wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y, dt = Math.max(1, e.timeStamp - held.t) / 1000;
    yaw += dx * 0.0085; vel = vel * 0.6 + dx * 0.0085 / dt * 0.4;
    if (e.pointerType === 'mouse') el0 = Math.max(-10 * DEG, Math.min(42 * DEG, el0 + dy * 0.004));
    held = { x: e.clientX, y: e.clientY, t: e.timeStamp }; wake();
  });
  const drop = (e) => { if (!held) return; if (e.timeStamp - held.t > 90) vel = 0; vel = Math.max(-9, Math.min(9, vel)); held = null; canvas.classList.remove('is-held'); wake(); };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop); canvas.addEventListener('lostpointercapture', drop);
  canvas.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, 0.07], ArrowDown: [0, -0.07] }[e.key]; if (!k) return;
    e.preventDefault(); yaw += k[0]; el0 = Math.max(-10 * DEG, Math.min(42 * DEG, el0 + k[1])); wake();
  });

  /* ---------- the tool as a still picture of points on paper: for the line-up, the card and the picture to save ----------
     Drawn like the five on the wall: seen level from 5 degrees above, k pixels per millimetre, the mount face 8 mm under the top edge. */
  function modulePoints() {
    const rows = 6, cols = 61, n2 = 283, n = rows * cols + n2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), geo = new THREE.BufferGeometry();
    let i = 0, s = 7;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5) * 0.7;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
      const a = (c + 0.5 + rnd() + (r % 2) / 2) / cols * 2 * Math.PI, z = (r + 0.5 + rnd()) / rows * MOD;
      pos.set([MOD_R * Math.cos(a), MOD_R * Math.sin(a), z], i * 3); nor.set([Math.cos(a), Math.sin(a), 0], i * 3);
    }
    for (let j = 0; j < n2; j++, i++) { const q = MOD_R * Math.sqrt((j + 0.5) / n2), a = j * 2.39996; pos.set([q * Math.cos(a), q * Math.sin(a), 0], i * 3); nor.set([0, 0, -1], i * 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('site', new THREE.BufferAttribute(new Float32Array(n), 1));
    return geo;
  }
  /* fewer points where the maker's stand closer together than those of the five: the same distance, so the same tone.
     The engine gives them in order along the tool; they are taken in a scattered order, those of the far end first */
  function thin(geo) {
    const p = geo.attributes.position.array, site = geo.attributes.site.array, all = site.length, cells = new Map(), kept = [];
    const cell = (v) => Math.floor(v / APART) + 512, key = (x, y, z) => x + 1024 * (y + 1024 * z);
    for (const far of [1, 0]) for (let i = 0; i < all; i++) {
      const j = (i * 7919) % all, x = p[j * 3], y = p[j * 3 + 1], z = p[j * 3 + 2]; if (site[j] !== far) continue;
      const cx = cell(x), cy = cell(y), cz = cell(z); let near = false;
      for (let a = -1; a < 2 && !near; a++) for (let b = -1; b < 2 && !near; b++) for (let c = -1; c < 2 && !near; c++) {
        const o = cells.get(key(cx + a, cy + b, cz + c));
        if (o) near = o.some((q) => (p[q * 3] - x) ** 2 + (p[q * 3 + 1] - y) ** 2 + (p[q * 3 + 2] - z) ** 2 < APART * APART);
      }
      if (near) continue;
      const k = key(cx, cy, cz); if (cells.has(k)) cells.get(k).push(j); else cells.set(k, [j]);
      kept.push(j);
    }
    const out = new THREE.BufferGeometry();
    for (const [n, size] of [['position', 3], ['normal', 3], ['site', 1]]) {
      const from = geo.attributes[n].array, to = new Float32Array(kept.length * size);
      kept.forEach((j, i) => { for (let c = 0; c < size; c++) to[i * size + c] = from[j * size + c]; });
      out.setAttribute(n, new THREE.BufferAttribute(to, size));
    }
    return out;
  }
  function picture(side, k) {
    if (!shape || !cloudGeo || dead) return null;
    /* drawn at twice the size and brought down, so the edge of every point is as soft as in the five */
    const w = Math.round(side * 2000 * k), h = Math.round((len * 1000 + 18) * k), fine = w * h > 3e6 ? 1 : 2, W2 = w * fine, H2 = h * fine, el = 5 * DEG, cy = 0.008 - h / k / 2000;
    const to = new THREE.WebGLRenderTarget(W2, H2, { depthBuffer: true }), ps = new THREE.Scene(), a = new THREE.Group(), b = new THREE.Group();
    const day = new THREE.ShaderMaterial({ uniforms: { sz: { value: 1.25 * k * fine } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute float site; uniform float sz; varying float vS, vL, vF; void main(){ vec3 n = normalize(normalMatrix * normal); vF = n.z; vL = clamp(dot(n, normalize(vec3(-0.5, 0.55, 0.62))), 0.0, 1.0); vS = site; vec4 q = modelViewMatrix * vec4(position, 1.0); q.xyz += n * 0.0004; gl_Position = projectionMatrix * q; gl_PointSize = sz * (0.8 + 0.55 * vL) * (site > 0.5 ? 1.6 : 1.0); }',
      fragmentShader: SRGB + ' varying float vS, vL, vF; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float a = vF < 0.02 ? 0.10 : 0.92 - 0.42 * vL; vec3 c = mix(vec3(0.004, 0.012, 0.045), vec3(0.012, 0.09, 0.48), vL); if (vS > 0.5) { c = vec3(0.56, 0.22, 0.010); a = max(a, 0.9); } gl_FragColor = vec4(srgb(c) * a, a); }' });
    const few = thin(cloudGeo), solid = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4, side: THREE.DoubleSide })), pts = new THREE.Points(few, day);
    solid.frustumCulled = pts.frustumCulled = false; pts.renderOrder = 2; a.add(solid); b.add(pts);
    const part = new THREE.Group(); part.position.y = -MOD; part.add(hang(a, 0), hang(b, 0));
    /* the module above it, as points like the collar of the five */
    const mg = modulePoints(), mp = new THREE.Points(mg, day), ms = new THREE.Mesh(new THREE.CylinderGeometry(MOD_R, MOD_R, MOD, 48), solid.material); ms.position.y = -MOD / 2; mp.frustumCulled = false; mp.renderOrder = 2;
    const g = new THREE.Group(); g.add(part, ms, hang(mp, 0)); g.rotation.y = YAW; ps.add(g);
    const oc = new THREE.OrthographicCamera(-w / k / 2000, w / k / 2000, h / k / 2000, -h / k / 2000, 0.1, 20);
    oc.position.set(0, cy + 4 * Math.sin(el), 4 * Math.cos(el)); oc.lookAt(0, cy, 0);
    r.setRenderTarget(to); r.setClearColor(0, 0); r.clear(); r.render(ps, oc);
    const px = new Uint8Array(W2 * H2 * 4); r.readRenderTargetPixels(to, 0, 0, W2, H2, px); r.setRenderTarget(null);
    to.dispose(); day.dispose(); solid.material.dispose(); mg.dispose(); few.dispose(); ms.geometry.dispose();
    const big = document.createElement('canvas'), c = document.createElement('canvas'), im = new ImageData(W2, H2), o = im.data; big.width = W2; big.height = H2; c.width = w; c.height = h;
    for (let y = 0; y < H2; y++) for (let x = 0, s = (H2 - 1 - y) * W2 * 4, t = y * W2 * 4; x < W2; x++, s += 4, t += 4) {
      const al = px[s + 3]; if (!al) continue;
      o[t] = Math.min(255, px[s] * 255 / al); o[t + 1] = Math.min(255, px[s + 1] * 255 / al); o[t + 2] = Math.min(255, px[s + 2] * 255 / al); o[t + 3] = al;
    }
    big.getContext('2d').putImageData(im, 0, 0);
    const g2 = c.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(big, 0, 0, w, h);
    big.width = big.height = 0;
    wake();
    return c;
  }

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; if (opts.onlost) opts.onlost(); });
  reach(0); place();
  r.setRenderTarget(now);
  try { await Promise.race([r.compileAsync(sc, cam), new Promise((ok) => { setTimeout(ok, 3000); })]); } catch (e) { /* then the first frame builds them */ }
  r.setRenderTarget(null);
  new ResizeObserver(fit).observe(canvas); fit();
  return { tool, points, view, glide, picture, state: () => ({ count, N, live, robot, scan, yaw, k: F.k, len, grown: grown.constant, tweens: tweens.length }) };
}
