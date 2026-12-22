/* Offline studio renderer. Many samples of the same picture are added up, each lit from another point of the
   lamps and the sky and shifted by a fraction of a pixel, so shadows are soft, corners are dark and edges are clean. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import * as GEO from '/stage/geo.mjs';
import * as RIG from '/stage/rig.mjs';
import * as BRIEF from '/scripts/render/briefs.mjs';
import { install } from '/scripts/render/lines.mjs';
import { install as arms } from '/scripts/render/arms.mjs';
import { install as integration } from '/scripts/render/integration.mjs';
import { install as toolif } from '/scripts/render/toolif.mjs';

const DEG = Math.PI / 180;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* smooth where a surface is round, sharp where two faces meet */
export function crease(geo, deg = 34) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, n = p.count, cos = Math.cos(deg * DEG);
  const fn = new Float32Array(n), w = new Float32Array(n), map = new Map(), a = V(), b = V(), c = V();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    b.sub(a); c.sub(a); b.cross(c);
    const l = b.length() || 1e-20;
    fn[i] = b.x / l; fn[i + 1] = b.y / l; fn[i + 2] = b.z / l; w[i] = l;
    for (let k = 0; k < 3; k++) {
      const key = Math.round(p.getX(i + k) * 2e6) + ',' + Math.round(p.getY(i + k) * 2e6) + ',' + Math.round(p.getZ(i + k) * 2e6);
      let l2 = map.get(key); if (!l2) map.set(key, l2 = []); l2.push(i);
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = i - i % 3, key = Math.round(p.getX(i) * 2e6) + ',' + Math.round(p.getY(i) * 2e6) + ',' + Math.round(p.getZ(i) * 2e6);
    let x = 0, y = 0, z = 0;
    for (const q of map.get(key)) if (fn[f] * fn[q] + fn[f + 1] * fn[q + 1] + fn[f + 2] * fn[q + 2] > cos) { x += fn[q] * w[q]; y += fn[q + 1] * w[q]; z += fn[q + 2] * w[q]; }
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

/* the diffuse part of the room light is left to the sampled sky, which knows about corners; the room itself only gives reflections */
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/, 'iblIrradiance += 0.12 * getIBLIrradiance( geometryNormal );');

const NOISE = `
  float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/* a fine moulded or blasted grain, so large plain faces do not look computed */
function grain(mat, amount, scale, ring) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;' + NOISE)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q = vObj * ${scale.toFixed(1)}; ${ring ? 'q = vec3(length(vObj.xy) * ' + scale.toFixed(1) + ', vObj.z * ' + scale.toFixed(1) + ', 0.0);' : ''}
          float e = 0.35, n0 = vn(q);
          vec3 g = vec3(vn(q + vec3(e,0,0)) - n0, vn(q + vec3(0,e,0)) - n0, vn(q + vec3(0,0,e)) - n0);
          normal = normalize(normal - ${amount.toFixed(4)} * (viewMatrix * vec4(g, 0.0)).xyz); }`);
  };
  mat.customProgramCacheKey = () => 'grain' + amount + scale + !!ring;
  return mat;
}

export function labMaterials(mode, opt = {}) {
  const M = RIG.materials(), phys = (o) => new THREE.MeshPhysicalMaterial(o), std = (o) => new THREE.MeshStandardMaterial(o), day = mode === 'day';
  M.shell = grain(phys({ color: day ? 0xeceef0 : 0xd9dde2, roughness: 0.42, clearcoat: 0.18, clearcoatRoughness: 0.34, specularIntensity: 0.9 }), 0.035, 2600);
  M.paint = grain(phys({ color: 0xe9ebee, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.25 }), 0.02, 1500);
  M.graphite = grain(std({ color: day ? 0x1c1d20 : 0x16181c, roughness: 0.5, metalness: 0.0 }), 0.07, 2400);
  M.anodized = grain(std({ color: day ? 0x35373b : 0x3a3d43, roughness: 0.38, metalness: 0.85 }), 0.04, 3200);
  M.module = grain(std({ color: day ? 0x55585d : 0x6a6e75, roughness: 0.34, metalness: 0.92 }), 0.035, 3400);
  M.steel = std({ color: 0xe4e6e9, roughness: 0.17, metalness: 1 });
  M.alu = grain(std({ color: 0xc3c7cd, roughness: 0.28, metalness: 1 }), 0.02, 3600);
  M.gold = std({ color: 0xe0a94c, roughness: 0.24, metalness: 1 });
  M.ramp = grain(std({ color: 0x9ea3aa, roughness: 0.4, metalness: 0.85 }), 0.03, 3200);
  M.rubber = std({ color: 0x0c0d10, roughness: 0.78 });
  M.index = std({ color: 0xf2efe8, roughness: 0.5 });
  M.signal = opt.ring === false ? std({ color: 0x15171b, roughness: 0.5 }) : std({ color: 0x0c1f44, roughness: 0.4, emissive: 0x2f7bff, emissiveIntensity: day ? 1.0 : 1.7 });
  M.lens = phys({ color: 0xc4ccd8, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xdfeaff, emissiveIntensity: opt.lamp === undefined ? (day ? 0.1 : 0.3) : opt.lamp });
  M.led = std({ color: 0xff9a3d, roughness: 0.3, emissive: 0xff7a1a, emissiveIntensity: day ? 0.7 : 1.5 });
  M.bench = std({ color: 0x0b101b, roughness: 0.42, metalness: 0.1 });
  M.blue = grain(phys({ color: 0x0a56d8, roughness: 0.36, clearcoat: 0.3, clearcoatRoughness: 0.3 }), 0.03, 2600);
  M.bristle = std({ color: 0xd9c9a4, roughness: 0.9 });
  M.wood = grain(phys({ color: 0xb98a5a, roughness: 0.5, clearcoat: 0.3 }), 0.05, 900);
  return M;
}
/* what shiny parts reflect */
function room(renderer, mode, front = 1) {
  const s = new THREE.Scene(), day = mode === 'day';
  s.background = new THREE.Color(day ? 0xa3a5a8 : 0x030407);
  const panel = (w, h, color, k, pos, look = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); s.add(m);
  };
  /* a lamp with a soft edge: brightest in the middle */
  const soft = (w, h, color, k, pos, look = [0, 0, 0], edge = 0.55) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color).multiplyScalar(k) }, e: { value: edge } },
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; uniform float e; varying vec2 u; void main(){ vec2 a = abs(u); float f = (1.0 - smoothstep(1.0 - e, 1.0, a.x)) * (1.0 - smoothstep(1.0 - e, 1.0, a.y)); gl_FragColor = vec4(c * f, 1.0); }' }));
    m.position.set(...pos); m.lookAt(...look); s.add(m);
  };
  if (day) {
    soft(6, 4.2, 0xffffff, 6.5, [0.4, 4.6, 1.2]);
    soft(2.2, 6, 0xffffff, 6.0, [-4.6, 1.4, 1.2]);
    soft(1.8, 6, 0xffffff, 3.6, [4.8, 1.2, 0.2]);
    soft(7, 1.8, 0xffffff, 2.6, [0, 2.4, -4.6]);
    soft(2.6, 3.0, 0xffffff, 2.6, [4.2, -0.9, 2.6]);
    panel(1.0, 5, 0x0d0e11, 1, [-2.9, 0.6, 3.9]);
    panel(0.7, 5, 0x0d0e11, 1, [2.2, 0.6, 4.4]);
    panel(12, 12, 0xe2e4e8, 0.75, [0, -2.4, 0]);
  } else {
    soft(4.6, 2.6, 0xffffff, 9, [0.9, 4.6, 1.2]);
    soft(1.8, 6.4, 0xbcd0ff, 13, [-4.5, 1.6, -0.6]);
    soft(1.4, 6.0, 0xffffff, 10, [4.5, 1.4, -0.9]);
    soft(7.0, 1.4, 0xcfe0ff, 6, [0.2, 2.8, -4.6]);
    soft(2.4, 3.4, 0xffffff, 1.6 * front, [1.9, 1.2, 4.8]);
    if (front > 1) soft(3.2, 5.0, 0xe6eeff, 0.9 * front, [-0.6, 0.8, 5.2]);
    soft(1.8, 3.4, 0xdbe6ff, 3.4, [4.3, -0.8, 2.5]);
    panel(12, 12, 0x070a12, 1, [0, -2.2, 0]);
  }  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.012).texture;
  pm.dispose();
  return t;
}

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
const quadScene = new THREE.Scene(); quadScene.add(quad); quad.frustumCulled = false;
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Studio {
  constructor() {
    this.canvas = document.createElement('canvas');
    document.body.appendChild(this.canvas);
    const r = this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    r.setPixelRatio(1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x000000, 0);
    this.rooms = {};
    this.add = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, k: { value: 1 } }, vertexShader: VS, fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 vUv; void main(){ vec4 c = texture2D(t, vUv); gl_FragColor = min(c, vec4(40.0)) * k; }', depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true });
    this.fin = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, bloom: { value: null }, bloom2: { value: null }, ex: { value: 1 }, bk: { value: 0 }, con: { value: 1 }, sat: { value: 1 }, bg: { value: new THREE.Vector4(0, 0, 0, 0) }, dith: { value: 1 } },
      vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      fragmentShader: `uniform sampler2D t; uniform sampler2D bloom; uniform sampler2D bloom2; uniform float ex, bk, con, sat, dith; uniform vec4 bg; varying vec2 vUv;
        vec3 neutral(vec3 c){ float s = 0.76, d = 0.15; float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float dd = 1.0 - s; float np = 1.0 - dd * dd / (p + dd - s); c *= np / p; float g = 1.0 - 1.0 / (d * (p - np) + 1.0); return mix(c, vec3(np), g); }
        vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec4 c = texture2D(t, vUv); vec3 b = (texture2D(bloom, vUv).rgb * 0.55 + texture2D(bloom2, vUv).rgb * 0.75) * bk;
          float a = clamp(c.a, 0.0, 1.0); vec3 k = a > 0.0001 ? c.rgb / a : vec3(0.0);
          vec3 p = k * a + b; float a2 = clamp(max(a, max(b.r, max(b.g, b.b)) * 1.4), 0.0, 1.0);
          vec3 q = a2 > 0.0001 ? p / a2 : vec3(0.0);
          q = neutral(q * ex); float l = dot(q, vec3(0.2126, 0.7152, 0.0722)); q = mix(vec3(l), q, sat);
          q = srgb(clamp(q, 0.0, 1.0)); q = clamp((q - 0.5) * con + 0.5, 0.0, 1.0);
          q += dith * (hash(gl_FragCoord.xy) - 0.5) / 255.0;
          if (bg.a > 0.5) { vec3 o = mix(bg.rgb, q, a2); gl_FragColor = vec4(o, 1.0); } else gl_FragColor = vec4(q * a2, a2); }`
    });
    this.blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, th: { value: 0 } }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      fragmentShader: 'uniform sampler2D t; uniform vec2 d; uniform float th; varying vec2 vUv; void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int i = -14; i <= 14; i++) { float g = exp(-float(i * i) / 72.0); vec3 c = texture2D(t, vUv + d * float(i)).rgb; if (th > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(th, th * 2.4, m); } s += min(c, vec3(5.0)) * g; w += g; } gl_FragColor = vec4(s / w, 1.0); }' });
  }
  env(mode, front = 1) { const k = mode + front; return this.rooms[k] || (this.rooms[k] = room(this.r, mode, front)); }
  pass(mat, target) { quad.material = mat; this.r.setRenderTarget(target); this.r.render(quadScene, quadCam); }

  /* scene: a THREE.Scene. o: { W, H, cam, n, mode, reach, target, ... } */
  shoot(scene, o) {
    const r = this.r, W = o.W, H = o.H, n = o.n || 160, day = o.mode === 'day', cam = o.cam, tgt = o.target || V(0, 0, 0), R = o.reach || 0.4;
    r.setSize(W, H, false);
    const mk = (type) => new THREE.WebGLRenderTarget(W, H, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    const one = mk(THREE.HalfFloatType), acc = mk(THREE.FloatType);
    scene.environment = o.env === undefined ? this.env(o.mode, o.front) : o.env;
    scene.environmentIntensity = o.envK === undefined ? (day ? 0.95 : 1.0) : o.envK;
    const L = o.light || (day
      ? { key: { at: [-1.25, 1.15, 1.05], size: 0.7, k: 3.0, c: 0xffffff }, rim: { at: [1.4, 0.8, -0.8], size: 0.5, k: 1.1, c: 0xffffff }, sky: { k: 1.9, top: 0xffffff, low: 0xe9ebf0 } }
      : { key: { at: [1.3, 1.15, 0.6], size: 0.5, k: 2.9, c: 0xffffff }, rim: { at: [-1.5, 0.35, -0.7], size: 0.4, k: 4.2, c: 0xa9c4ff }, sky: { k: 0.4, top: 0xc4d4ff, low: 0x2c3f66 } });
    const mkLight = () => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; const s = l.shadow; s.mapSize.set(2048, 2048); s.camera.left = s.camera.bottom = -R; s.camera.right = s.camera.top = R; s.camera.near = 0.05; s.camera.far = 6; s.bias = -0.00012; s.normalBias = R * 0.0011; s.radius = 1; l.target.position.copy(tgt); scene.add(l, l.target); return l; };
    const key = mkLight(), rim = mkLight(), sky = mkLight(), sky2 = mkLight();
    const dir = (l, at) => { l.position.copy(at).setLength(3).add(tgt); l.target.updateMatrixWorld(); };
    r.setRenderTarget(acc); r.setClearColor(0, 0); r.clear();
    const up = V(0, 1, 0), ct = new THREE.Color(L.sky.top), cl = new THREE.Color(L.sky.low);
    const area = (spec, i, b1, b2) => {
      const c = V(...spec.at), d = c.clone().normalize(), s = V().crossVectors(up, d).normalize(), t = V().crossVectors(d, s);
      return c.addScaledVector(s, (halton(i, b1) - 0.5) * 2 * spec.size).addScaledVector(t, (halton(i, b2) - 0.5) * 2 * spec.size);
    };
    const skyAt = (i, off, light) => {
      const u = (halton(i, 3) + off) % 1, v = halton(i, 2), el = Math.asin(Math.pow(v, 0.62) * 0.985 + 0.012), az = u * 2 * Math.PI;
      dir(light, V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)));
      light.color.copy(cl).lerp(ct, Math.sin(el)); light.intensity = L.sky.k / 2;
    };
    const pos0 = cam.position.clone(), q0 = cam.quaternion.clone();
    /* the lens moves about while it keeps aiming at one plane: what lies on it stays sharp */
    const ahead = V(0, 0, -1).applyQuaternion(q0), focus = o.focus ? pos0.clone().addScaledVector(ahead, V(...o.focus).sub(pos0).dot(ahead)) : tgt;
    for (let i = 1; i <= n; i++) {
      key.color.set(L.key.c); key.intensity = L.key.k; dir(key, area(L.key, i, 2, 3));
      rim.color.set(L.rim.c); rim.intensity = L.rim.k; dir(rim, area(L.rim, i, 5, 7));
      skyAt(i, 0, sky); skyAt(i + n, 0.5, sky2);
      /* sub-pixel shift with a soft falloff */
      const gx = halton(i, 2) + halton(i, 5) - 1, gy = halton(i, 3) + halton(i, 7) - 1;
      cam.setViewOffset(W, H, gx * 0.85, gy * 0.85, W, H);
      if (o.lens) { const a = halton(i, 11) * 2 * Math.PI, m = Math.sqrt(halton(i, 13)) * o.lens, s = V(1, 0, 0).applyQuaternion(q0), t = V(0, 1, 0).applyQuaternion(q0); cam.position.copy(pos0).addScaledVector(s, Math.cos(a) * m).addScaledVector(t, Math.sin(a) * m); cam.lookAt(focus); }
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      if (o.each) o.each(i, n, halton);
      r.setRenderTarget(one); r.clear(); r.render(scene, cam);
      this.add.uniforms.t.value = one.texture; this.add.uniforms.k.value = 1 / n;
      r.autoClear = false; this.pass(this.add, acc); r.autoClear = true;
    }
    cam.position.copy(pos0); cam.quaternion.copy(q0); cam.clearViewOffset();
    for (const l of [key, rim, sky, sky2]) { scene.remove(l, l.target); l.shadow.map && l.shadow.map.dispose(); l.dispose(); }
    /* glow around what shines: two sizes, each blurred one texel at a time */
    const B = this.blur.uniforms, near = [new THREE.WebGLRenderTarget(W >> 2, H >> 2, { type: THREE.HalfFloatType }), new THREE.WebGLRenderTarget(W >> 2, H >> 2, { type: THREE.HalfFloatType })];
    const far = [new THREE.WebGLRenderTarget(W >> 4, H >> 4, { type: THREE.HalfFloatType }), new THREE.WebGLRenderTarget(W >> 4, H >> 4, { type: THREE.HalfFloatType })];
    B.t.value = acc.texture; B.th.value = o.bloomAt || 1.1; B.d.value.set(1 / (W >> 2), 0); this.pass(this.blur, near[0]);
    B.th.value = 0;
    B.t.value = near[0].texture; B.d.value.set(0, 1 / (H >> 2)); this.pass(this.blur, near[1]);
    B.t.value = near[1].texture; B.d.value.set(1 / (W >> 4), 0); this.pass(this.blur, far[0]);
    B.t.value = far[0].texture; B.d.value.set(0, 1 / (H >> 4)); this.pass(this.blur, far[1]);
    const F = this.fin.uniforms; F.t.value = acc.texture; F.bloom.value = near[1].texture; F.bloom2.value = far[1].texture; F.bk.value = o.bloom || 0; F.ex.value = o.ex || 1; F.con.value = o.con || 1; F.sat.value = o.sat || 1;
    if (o.bg) { const c = new THREE.Color(o.bg).convertLinearToSRGB(); F.bg.value.set(c.r, c.g, c.b, 1); } else F.bg.value.set(0, 0, 0, 0);
    this.pass(this.fin, null);
    for (const t of [one, acc, ...near, ...far]) t.dispose();
  }
  png() { return new Promise((res) => this.canvas.toBlob((b) => { const f = new FileReader(); f.onload = () => res(f.result.split(',')[1]); f.readAsDataURL(b); }, 'image/png')); }
}

/* ---------- things to photograph ---------- */
const BUILD = { iron: GEO.buildIron, knife: GEO.buildKnife, driver: GEO.buildDriver, torch: GEO.buildTorch, glue: GEO.buildGlue, basalt: GEO.buildBase, module: GEO.buildModule };
export function thing(key, M) {
  const g = (BUILD[key] || BRIEF.BRIEFS[key])(M);
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    if (/^blade/.test(o.name)) {          /* a ground blade is never quite flat: let its reflection run along it */
      const p = o.geometry.attributes.position, n = o.geometry.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const u = (p.getZ(i) - 0.33) / 0.11, v = p.getY(i) / 0.012;
        const x = n.getX(i), y = n.getY(i) + Math.sign(x) * 0, z = n.getZ(i), s = Math.sign(x) || 1;
        if (Math.abs(x) < 0.5) continue;
        const nx = x, ny = y + 0.16 * v, nz = z + 0.2 * u * Math.abs(u) + 0.05 * Math.sin(u * 5.0), l = Math.hypot(nx, ny, nz);
        n.setXYZ(i, nx / l, ny / l, nz / l);
      }
      n.needsUpdate = true;
    }
  });
  return g;
}
/* the tool's own frame has +z from the mount to the far end; here it hangs: mount up, far end down */
export function hang(g, turn = 0) { const h = new THREE.Group(), s = new THREE.Group(); g.rotation.set(Math.PI / 2, 0, 0); s.add(g); s.rotation.y = turn * DEG; h.add(s); return h; }

/* parts drawn by MAKE carry no material of their own */
function made(it, M) { const g = S.MAKE[it.make](M, it), names = it.paint || {}; g.traverse((m) => { if (!m.isMesh) return; m.material = M[names[m.userData.mat] || names.all || 'graphite']; m.castShadow = m.receiveShadow = true; }); return g; }
const studio = new Studio();
const S = window.lab = { studio, THREE, GEO, RIG, BRIEF, thing, hang, crease, labMaterials };

/* a camera that looks at a point from a direction, with a long lens. scale: metres that fit in the height of the picture */
S.camera = (W, H, at, az, el, high, fov = 9) => {
  const c = new THREE.PerspectiveCamera(fov, W / H, 0.05, 60), d = high / 2 / Math.tan(fov * DEG / 2);
  c.position.set(at[0] + d * Math.sin(az * DEG) * Math.cos(el * DEG), at[1] + d * Math.sin(el * DEG), at[2] + d * Math.cos(az * DEG) * Math.cos(el * DEG));
  c.lookAt(at[0], at[1], at[2]);
  return c;
};
/* a tool as the points a robot reads, from toolif/shapes.js. The solid stays, unseen, and hides the points behind it. k: pixels per millimetre */
function dots(g, body, o, k) {
  const src = window.XL_SHAPES[o.key], raw = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer, p = new Int16Array(raw(src.p)), m = new Int8Array(raw(src.m));
  const pos = new Float32Array(src.n * 3), nor = new Float32Array(src.n * 3), site = new Float32Array(src.n);
  for (let i = 0; i < src.n; i++) { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = p[i * 3 + c] * 1e-4; nor[i * 3 + c] = m[i * 4 + c] / 127; } site[i] = m[i * 4 + 3]; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('site', new THREE.BufferAttribute(site, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { sz: { value: (o.dot || 0.62) * k } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float site; uniform float sz; varying float vS; varying float vL; varying float vF; void main(){ vec3 n = normalize(normalMatrix * normal); vF = n.z; vL = clamp(dot(n, normalize(vec3(-0.5, 0.55, 0.62))), 0.0, 1.0); vS = site; vec4 q = modelViewMatrix * vec4(position, 1.0); q.xyz += n * 0.0004; gl_Position = projectionMatrix * q; gl_PointSize = sz * (0.8 + 0.55 * vL)' + (o.mode === 'day' ? ' * (site > 0.5 ? 1.36 : 1.0)' : '') + '; }',          /* the working part stays visible on a small card */
    fragmentShader: `varying float vS; varying float vL; varying float vF; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = vF < 0.02 ? 0.10 : 0.34 + 0.66 * vL; ${o.mode === 'day' ? 'a = vF < 0.02 ? 0.10 : 0.92 - 0.42 * vL; vec3 c = mix(vec3(0.004, 0.012, 0.045), vec3(0.012, 0.09, 0.48), vL); if (vS > 0.5) { c = vec3(0.56, 0.22, 0.010); a = max(a, 0.9); }' : 'a = vF < 0.02 ? 0.12 : 0.5 + 0.5 * vL; vec3 c = mix(vec3(0.10, 0.26, 0.82), vec3(0.72, 0.85, 1.0), vL); if (vS > 0.5) { c = vec3(1.0, 0.56, 0.12); a = max(a, 0.95); }'} gl_FragColor = vec4(c * a, a); }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const pts = new THREE.Points(geo, mat); pts.renderOrder = 2;
  g.add(hang(pts, o.turn || 0));
  const block = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 });
  body.traverse((x) => { if (x.isMesh) { if (x.name === 'mate' || x.name === 'index') x.visible = false; x.material = block; x.castShadow = false; x.receiveShadow = false; } });
}
/* one or more things, hanging or standing. items: [{ key, at:[x,y,z], turn, tilt:[x,y,z], base:true, points: pixels per millimetre }] */
S.shot = async (o) => {
  const M = labMaterials(o.mode, o), sc = new THREE.Scene();
  const root = new THREE.Group(); sc.add(root);
  for (const it of o.items) {
    const g = new THREE.Group();
    const t = it.make ? made(it, M) : hang(thing(it.key, M), it.turn || 0);
    g.add(t);
    if (it.points) dots(g, t, Object.assign({ mode: o.mode }, it), it.points);
    if (it.base) { const b = thing('basalt', M), h = hang(b, (it.turn || 0) + 90); h.position.y = 0.0315; g.add(h); }
    if (it.tilt) g.rotation.set(it.tilt[0] * DEG, it.tilt[1] * DEG, it.tilt[2] * DEG);
    if (it.at) g.position.set(...it.at);
    if (it.scale) g.scale.setScalar(it.scale);
    root.add(g);
  }
  if (o.ground !== undefined) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ color: o.shadow || 0x0b1326, opacity: o.shadowK || 0.55 }));
    f.rotation.x = -Math.PI / 2; f.position.y = o.ground; f.receiveShadow = true; sc.add(f);
    /* fade: [from, to] in metres. The shadow is gone before the picture ends, so no frame shows on the page */
    if (o.fade) f.material.onBeforeCompile = (s) => {
      s.uniforms.fade = { value: new THREE.Vector2(...o.fade) };
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vG;\nvoid main() {\nvG = (modelMatrix * vec4(position, 1.0)).xz;');
      s.fragmentShader = s.fragmentShader.replace('void main() {\n', 'uniform vec2 fade; varying vec2 vG;\nvoid main() {\n').replace('( 1.0 - getShadowMask() )', '( 1.0 - getShadowMask() ) * ( 1.0 - smoothstep(fade.x, fade.y, length(vG)) )');
    };
  }
  const cam = S.camera(o.W, o.H, o.look, o.az || 0, o.el === undefined ? 12 : o.el, o.high, o.fov);
  studio.shoot(sc, Object.assign({ cam, target: V(...o.look), reach: o.reach || o.high * 0.75 }, o));
  return studio.png();
};
/* parts in a row on one lying axis, pulled apart along it. items as in shot; at: [x, 0, 0] is where the part's mount face sits */
S.row = async (o) => {
  const M = labMaterials(o.mode, o), sc = new THREE.Scene();
  for (const [k, v] of Object.entries(o.tint || {})) M[k].color.set(v);
  for (const it of o.items) {
    const g = new THREE.Group(), t = it.make ? made(it, M) : hang(thing(it.key, M), it.turn || 0);
    if (it.hide) t.traverse((m) => { if (it.hide.includes(m.name) || it.hide.includes(m.userData.mat)) m.visible = false; });
    g.add(t); g.rotation.z = 90 * DEG; g.position.set(...it.at); sc.add(g);
  }
  studio.shoot(sc, Object.assign({ cam: S.camera(o.W, o.H, o.look, o.az, o.el, o.high, o.fov), target: V(...o.look), reach: o.reach }, o));
  return studio.png();
};
/* one tool at a fixed scale, seen from the front: every picture has the same millimetres per pixel, and the mount face at a known height.
   o: { key, turn, mode, base, ring, k (px per mm), side (mm to each side), below, above (mm), points } */
S.scale = async (o) => {
  const k = o.k || 3.2, side = o.side, above = o.above === undefined ? 36 : o.above, below = o.below, el = (o.el === undefined ? 5 : o.el) * DEG;
  const W = Math.round(side * 2 * k), H = Math.round((above + below) * k);
  const M = labMaterials(o.mode, o), sc = new THREE.Scene(), g = new THREE.Group();
  const body = o.make ? made(o, M) : hang(thing(o.key, M), o.turn || 0);
  if (o.flip) body.position.y = 0;
  g.add(body);
  if (o.base) { const h = hang(thing('basalt', M), (o.turn || 0) + 90); h.position.y = 0.0315; g.add(h); }
  sc.add(g);
  const cam = new THREE.OrthographicCamera(-W / 2 / k / 1000, W / 2 / k / 1000, H / 2 / k / 1000, -H / 2 / k / 1000, 0.01, 20);
  const mid = (above - below) / 2000;
  cam.position.set(0, mid + 3 * Math.sin(el), 3 * Math.cos(el)); cam.lookAt(0, mid, 0);
  if (o.points) dots(g, body, o, k);
  studio.shoot(sc, Object.assign({ cam, W, H, target: V(0, mid, 0), reach: Math.max(side, (above + below) / 2) / 1000 * 1.15 }, o));
  return studio.png();
};
install(S);
arms(S);
integration(S);
toolif(S);
S.ready = true;
