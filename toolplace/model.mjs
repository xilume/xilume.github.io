/* One tool, live, on its own page. It starts as the still picture it replaces: same view, same lamps, same materials.
   While it turns it is drawn once per frame. At rest, samples are added up (soft shadows, dark corners, clean edges)
   until it is as clean as the still again, and then nothing is drawn until someone touches it.
   Robot view: a sheet of light passes down the tool and leaves the points a robot reads, from the tool's own shape.ply.
   tool.js fetches this file and calls start(). opts: robot (begin in Robot view), hello (one small swing at the start), onlive, onlost. */
import * as THREE from '../vendor/three/three.module.min.mjs';
import * as GEO from '../stage/geo.mjs';

const DEG = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);
const BUILD = { iron: GEO.buildIron, knife: GEO.buildKnife, driver: GEO.buildDriver, torch: GEO.buildTorch, glue: GEO.buildGlue };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TILT = 9, FOV = 14;                /* the still pictures were taken from 9 degrees above with this lens */

/* most of the room's even light comes from the sampled sky, which knows about corners; the room itself gives reflections */
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/, 'iblIrradiance += 0.12 * getIBLIrradiance( geometryNormal );');

const NOISE = `
  float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/* a fine moulded or blasted grain, so large plain faces do not look computed */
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
function materials(clip) {
  const c = clip ? { clippingPlanes: [clip], clipShadows: true } : {};
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign(o, c)), phys = (o) => new THREE.MeshPhysicalMaterial(Object.assign(o, c));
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
/* what shiny parts reflect: soft lamps in a dark room */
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
/* the last link of an arm, with the round flange Basalt is bolted to */
function wrist(M) {
  const g = new THREE.Group(), add = (geo, mat, pos) => { const m = new THREE.Mesh(GEO.crease(geo), mat); if (pos) m.position.set(...pos); g.add(m); };
  add(GEO.lathe([[0, 0.002], [0.0350, 0.002], [0.0362, 0.0032], [0.0362, 0.0150], [0.0350, 0.0162], [0.0350, 0.0180], [0.0400, 0.0200], [0.0412, 0.0216], [0.0412, 0.3], [0, 0.3]], 96), M.shell);
  add(GEO.lathe([[0, 0], [0.0155, 0], [0.0157, 0.0002], [0.0157, 0.004], [0, 0.004]], 64), M.shell);
  g.rotation.x = -Math.PI / 2;
  return g;
}
/* a ground blade is never quite flat: let its reflection run along it */
function ground(g) {
  g.traverse((o) => {
    if (!o.isMesh || !/^blade/.test(o.name)) return;
    const p = o.geometry.attributes.position, n = o.geometry.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = n.getX(i); if (Math.abs(x) < 0.5) continue;
      const u = (p.getZ(i) - 0.33) / 0.11, v = p.getY(i) / 0.012, y = n.getY(i) + 0.16 * v, z = n.getZ(i) + 0.2 * u * Math.abs(u) + 0.05 * Math.sin(u * 5), l = Math.hypot(x, y, z);
      n.setXYZ(i, x / l, y / l, z / l);
    }
    n.needsUpdate = true;
  });
}
/* the same file the page offers for download: position, normal, and whether the point is on the working part */
async function readPly(url) {
  const res = await fetch(url); if (!res.ok) throw new Error('shape ' + res.status);
  const buf = await res.arrayBuffer(), head = new TextDecoder().decode(buf.slice(0, 1024)), end = head.indexOf('end_header\n') + 11, n = +/element vertex (\d+)/.exec(head)[1];
  const d = new DataView(buf, end), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), site = new Float32Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 25) { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = d.getFloat32(o + c * 4, true); nor[i * 3 + c] = d.getFloat32(o + 12 + c * 4, true); } site[i] = d.getUint8(o + 24); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('site', new THREE.BufferAttribute(site, 1));
  return g;
}

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LIGHT = { key: { at: [1.3, 1.15, 0.6], size: 0.5, k: 2.9, c: 0xffffff }, rim: { at: [-1.5, 0.35, -0.7], size: 0.4, k: 4.2, c: 0xa9c4ff }, sky: { k: 0.4, top: new THREE.Color(0xc4d4ff), low: new THREE.Color(0x2c3f66) } };

export function start(el, opts = {}) {
  const canvas = el.querySelector('canvas'), still = el.querySelector('.tl__still'), D = el.dataset, key = D.model, front = parseFloat(D.front || '1.6');
  const turn = +D.turn, boxW = +D.w, boxH = +D.h, len = +D.len;
  const look = V(0, (97.5 - len - (boxH - len - 97.5) / 2) / 2000, 0), far = boxH / 2000 / Math.tan(FOV / 2 * DEG), reach = Math.max(boxW, boxH) / 1000 * 0.62;
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0); r.localClippingEnabled = true;

  /* ---------- the scene ---------- */
  const sc = new THREE.Scene(), spin = new THREE.Group(); sc.add(spin);
  sc.environment = room(r, front);
  const below = new THREE.Plane(V(0, -1, 0), 1), above = new THREE.Plane(V(0, 1, 0), -1);       /* what the sheet of light has not passed yet, and what it has */
  const Mt = materials(below), Mb = materials(null);
  const tool = BUILD[key](Mt), base = GEO.buildBase(Mb), top = wrist(Mb);
  if (key === 'knife') ground(tool);
  const body = hang(tool, 0), hold = hang(base, 90); hold.position.y = top.position.y = 0.0315;
  spin.add(body, hold, top);
  spin.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
  const lamp = () => { const l = new THREE.DirectionalLight(0xffffff, 1), s = l.shadow; l.castShadow = true; s.mapSize.setScalar(coarse ? 1024 : 2048); s.camera.left = s.camera.bottom = -reach; s.camera.right = s.camera.top = reach; s.camera.near = 0.05; s.camera.far = 6; s.bias = -0.00012; s.normalBias = reach * 0.0011; s.radius = 1; l.target.position.copy(look); sc.add(l, l.target); return l; };
  const lamps = [lamp(), lamp(), lamp(), lamp()], up = V(0, 1, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0);
  const put = (l, v) => l.position.copy(v).setLength(3).add(look);
  const area = (l, spec, i, b1, b2) => {
    const c = V(...spec.at), d = c.clone().normalize(); t1.crossVectors(up, d).normalize(); t2.crossVectors(d, t1);
    if (i) c.addScaledVector(t1, (halton(i, b1) - 0.5) * 2 * spec.size).addScaledVector(t2, (halton(i, b2) - 0.5) * 2 * spec.size);
    l.color.set(spec.c); l.intensity = spec.k; put(l, c);
  };
  const sky = (l, az, el2) => { put(l, V(Math.cos(az) * Math.cos(el2), Math.sin(el2), Math.sin(az) * Math.cos(el2))); l.color.copy(LIGHT.sky.low).lerp(LIGHT.sky.top, Math.sin(el2)); l.intensity = LIGHT.sky.k / 2; };
  /* i = 0: every lamp at its centre, for a moving picture */
  function aim(i) {
    area(lamps[0], LIGHT.key, i, 2, 3); area(lamps[1], LIGHT.rim, i, 5, 7);
    if (!i) { sky(lamps[2], 70 * DEG, 60 * DEG); sky(lamps[3], 250 * DEG, 30 * DEG); return; }
    for (const [l, k, off] of [[lamps[2], i, 0], [lamps[3], i + 97, 0.5]]) sky(l, ((halton(k, 3) + off) % 1) * 2 * Math.PI, Math.asin(Math.pow(halton(k, 2), 0.62) * 0.985 + 0.012));
  }

  /* ---------- the picture ---------- */
  const float = r.extensions.has('EXT_color_buffer_float'), HF = THREE.HalfFloatType, N = coarse ? 40 : 72;
  const target = (type, depth, samples) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: depth, samples: samples || 0, minFilter: depth ? THREE.LinearFilter : THREE.NearestFilter, magFilter: depth ? THREE.LinearFilter : THREE.NearestFilter });
  const now = target(HF, true, 4), one = target(HF, true, 0); let sumA = target(float ? THREE.FloatType : HF, false), sumB = target(float ? THREE.FloatType : HF, false);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const flat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const add = flat({ a: { value: null }, b: { value: null }, first: { value: 1 } }, 'uniform sampler2D a, b; uniform float first; varying vec2 vUv; void main(){ vec4 s = min(texture2D(b, vUv), vec4(40.0)); gl_FragColor = first > 0.5 ? s : texture2D(a, vUv) + s; }');
  const show = flat({ t: { value: null }, s: { value: null }, k: { value: 0 }, m: { value: 0 } }, `uniform sampler2D t, s; uniform float k, m; varying vec2 vUv;
    vec3 neutral(vec3 c){ float st = 0.76, d = 0.15; float p = max(c.r, max(c.g, c.b)); if (p < st) return c; float dd = 1.0 - st; float np = 1.0 - dd * dd / (p + dd - st); c *= np / p; float g = 1.0 - 1.0 / (d * (p - np) + 1.0); return mix(c, vec3(np), g); }
    vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){ vec4 c = mix(texture2D(t, vUv), texture2D(s, vUv) * k, m); float a = clamp(c.a, 0.0, 1.0); vec3 q = a > 0.0001 ? c.rgb / a : vec3(0.0);
      q = srgb(clamp(neutral(q), 0.0, 1.0)) + (hash(gl_FragCoord.xy) - 0.5) / 255.0; gl_FragColor = vec4(clamp(q, 0.0, 1.0) * a, a); }`);
  const pass = (mat, to) => { quad.material = mat; r.setRenderTarget(to); r.render(qs, qc); };

  /* ---------- robot view ---------- */
  let cloud = null, beam = null, robot = false, scan = 0;          /* scan: 0 before the sheet of light, 1 after */
  const size = new THREE.Box3().setFromObject(tool), half = Math.hypot(Math.max(-size.min.x, size.max.x), Math.max(-size.min.z, size.max.z)) + 0.02;
  async function ready() {
    if (cloud) return;
    const geo = await readPly(D.shape), hide = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4, clippingPlanes: [above] });
    const mat = new THREE.ShaderMaterial({ uniforms: { sz: { value: 1 }, y: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute float site; uniform float sz, y; varying float vS, vL, vF, vN; void main(){ vec3 n = normalize(normalMatrix * normal); vF = n.z; vL = clamp(dot(n, normalize(vec3(-0.5, 0.55, 0.62))), 0.0, 1.0); vS = site; vec4 w = modelMatrix * vec4(position, 1.0); vN = 1.0 - smoothstep(0.0, 0.016, w.y - y); vec4 q = viewMatrix * w; q.xyz += n * 0.0004; gl_Position = w.y < y ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * q; gl_PointSize = sz * (0.8 + 0.55 * vL + 0.5 * vN); }',
      fragmentShader: 'varying float vS, vL, vF, vN; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; float a = vF < 0.02 ? 0.12 : 0.5 + 0.5 * vL; vec3 c = mix(vec3(0.10, 0.26, 0.82), vec3(0.72, 0.85, 1.0), max(vL, vN)); if (vS > 0.5) { c = vec3(1.0, 0.56, 0.12); a = max(a, 0.95); } gl_FragColor = vec4(c * a, a); }' });
    const pts = new THREE.Points(geo, mat), solid = new THREE.Group(); pts.frustumCulled = false; pts.renderOrder = 2;
    tool.traverse((o) => { if (o.isMesh && o.name !== 'mate' && o.name !== 'index') { const m = new THREE.Mesh(o.geometry, hide); o.updateWorldMatrix(true, false); m.applyMatrix4(tool.matrixWorld.clone().invert().multiply(o.matrixWorld)); solid.add(m); } });
    cloud = { mat, group: new THREE.Group() }; cloud.group.add(hang(solid, 0), hang(pts, 0)); cloud.group.visible = false; spin.add(cloud.group);
    beam = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), new THREE.ShaderMaterial({ uniforms: { a: { value: 0 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float a; varying vec2 u; void main(){ float d = length(u); float f = smoothstep(1.0, 0.86, d) * 0.16 + smoothstep(0.05, 0.0, abs(d - 0.93)) * 0.9; gl_FragColor = vec4(vec3(0.19, 0.41, 1.0) * f * a * 1.5, f * a * 0.7); }' }));
    beam.rotation.x = -Math.PI / 2; beam.visible = false; sc.add(beam);
    place();
  }
  function place() {
    const y = 0.004 - scan * (len / 1000 + 0.012);
    below.constant = scan <= 0 ? 1 : y; above.constant = -y;
    body.visible = scan < 1;
    if (cloud) { cloud.group.visible = scan > 0; cloud.mat.uniforms.y.value = scan >= 1 ? -9 : y; if (scan >= 1) above.constant = 9; beam.position.y = y; beam.visible = scan > 0 && scan < 1; beam.material.uniforms.a.value = Math.min(1, scan * 14, (1 - scan) * 14); }
  }

  /* ---------- the two names in Robot view: each stands beside the points and has a line to the exact place it names ---------- */
  const all = (q) => [...el.querySelectorAll(q)], bar = el.querySelector('.tl__bar'), lines = all('.tl__tags path'), dots = all('.tl__tags circle');
  const tags = all('[data-at]').map((n) => ({ n, p: V(...n.dataset.at.split(',').map(Number)), out: +(n.dataset.out || 0), over: +(n.dataset.over || 0), under: +(n.dataset.under || 0), w: 0, h: 0 }));
  const at = V(0, 0, 0), zero = V(0, 0, 0);
  const seen = (p) => { at.copy(p).applyMatrix4(tool.matrixWorld).project(cam); return [(at.x + 1) / 2 * cw, (1 - at.y) / 2 * ch]; };
  function names() {
    const cx = cw / 2, room = cw < 500 ? 14 : 24, mount = seen(zero)[1];
    tags.forEach((t, i) => {
      const [x, y] = seen(t.p), rim = t.out * k;
      if (!t.w) { t.w = t.n.offsetWidth; t.h = t.n.offsetHeight; }
      let lx, ly = t.over ? mount - t.over * k : y, side = 1;
      if (t.under) { lx = Math.min(Math.max(cx, x) + 24, cw - 8 - t.w); ly = y + t.under * k * Math.abs(Math.sin(el0)) + 14 + t.h / 2; }
      else {
        lx = Math.min(cx + rim + room, cw - 8 - t.w);
        if (lx < cx + rim + 10) { lx = cx - rim - room - t.w; side = -1; }
      }
      /* the switch stands at the bottom left: a name beside it stays clear of it */
      if (lx < bar.offsetLeft + bar.offsetWidth + 16) ly = Math.min(ly, bar.offsetTop - 16 - t.h / 2);
      lx = Math.round(lx); ly = Math.round(ly);
      const edge = side > 0 ? lx : lx + t.w, f = (v) => v.toFixed(1);
      t.n.style.transform = `translate(${lx}px, ${Math.round(ly - t.h / 2)}px)`;
      lines[i].setAttribute('d', t.under ? `M${f(x)} ${f(y)}V${ly + 0.5}H${edge}` : Math.abs(ly - y) < 1 ? `M${f(x)} ${f(y)}H${edge}` : `M${edge} ${ly + 0.5}h${-14 * side}L${f(x)} ${f(y)}`);
      dots[i].setAttribute('cx', f(x)); dots[i].setAttribute('cy', f(y));
    });
  }

  /* ---------- turning ---------- */
  let cw = 0, ch = 0, k = 1, W = 0, H = 0, oy = 0, yaw = turn * DEG, el0 = TILT * DEG, vel = 0, held = null, move = true, count = 0, per = 2, raf = 0, last = 0, tween = null, live = false, wait = false, dead = false;
  function fit() {
    const b = canvas.getBoundingClientRect(); if (!b.width || !b.height) return;
    cw = b.width; ch = b.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), q = Math.min(1, Math.sqrt((coarse ? 1.5e6 : 3e6) / (cw * ch * dpr * dpr)));
    W = Math.max(2, Math.round(cw * dpr * q)); H = Math.max(2, Math.round(ch * dpr * q));
    r.setSize(W, H, false); for (const t of [now, one, sumA, sumB]) t.setSize(W, H);
    /* the still says where the tool stands: k pixels to a millimetre, and how far its middle is from the middle of the canvas */
    const s = still.getBoundingClientRect(); k = s.width / boxW;
    oy = (ch / 2 - (s.bottom - b.top - boxH * k / 2)) * H / ch;
    cam.aspect = cw / ch; cam.fov = 2 * Math.atan(Math.tan(FOV / 2 * DEG) * ch / (boxH * k)) / DEG;
    if (cloud) cloud.mat.uniforms.sz.value = 1.25 * k * W / cw;
    tags.forEach((t) => { t.w = 0; });
    wake();
  }
  function wake() { move = true; if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } }
  function pose() {
    spin.rotation.y = yaw;
    cam.position.set(0, look.y + far * Math.sin(el0), far * Math.cos(el0)); cam.lookAt(look); cam.updateMatrixWorld(); sc.updateMatrixWorld();
  }
  function frame(t) {
    raf = 0;
    const gap = last ? t - last : 16, dt = Math.min(0.05, gap / 1000); last = t;
    let moving = move || !!held; move = false;
    if (!held && Math.abs(vel) > 0.03) { yaw += vel * dt; vel *= Math.exp(-dt * 4.4); moving = true; }
    if (tween) { tween.t += dt / tween.s; const v = Math.min(1, tween.t); tween.f(v); if (v >= 1) { const d = tween.done; tween = null; if (d) d(); } moving = true; }
    if (moving) {
      count = 0; pose();
      cam.setViewOffset(W, H, 0, oy, W, H); aim(0);
      r.setRenderTarget(now); r.render(sc, cam);
      show.uniforms.t.value = now.texture; show.uniforms.s.value = sumA.texture; show.uniforms.m.value = 0; pass(show, null);
      if (tags.length) names();
    } else {
      per = gap < 21 ? Math.min(6, per + 1) : gap > 36 ? Math.max(1, per - 1) : per;
      for (let j = 0; j < per && count < N; j++) {
        const i = ++count;
        cam.setViewOffset(W, H, (halton(i, 2) + halton(i, 5) - 1) * 0.85, oy + (halton(i, 3) + halton(i, 7) - 1) * 0.85, W, H); aim(i);
        r.setRenderTarget(one); r.render(sc, cam);
        add.uniforms.a.value = sumA.texture; add.uniforms.b.value = one.texture; add.uniforms.first.value = i === 1 ? 1 : 0; pass(add, sumB);
        const s = sumA; sumA = sumB; sumB = s;
      }
      /* the clean picture takes over once enough samples are in */
      const m = live ? Math.max(0, Math.min(1, (count - 10) / 18)) : 1;
      show.uniforms.s.value = sumA.texture; show.uniforms.k.value = 1 / count; show.uniforms.m.value = m; pass(show, null);
      if (!live && !wait && count >= Math.min(N, 32)) { live = true; el.classList.add('is-live'); if (opts.onlive) opts.onlive(); if (opts.hello && !reduce && !robot) hello(); }
    }
    if (moving || held || count < N) raf = requestAnimationFrame(frame);
  }
  /* one small swing says that it can be turned */
  function hello() {
    setTimeout(() => {
      if (held || tween || robot || dead) return;
      const y0 = yaw; tween = { t: 0, s: 2.2, f: (v) => { yaw = y0 + Math.sin(v * 2 * Math.PI) * 0.2 * (1 - v * 0.4); }, done: () => { yaw = y0; } };
      wake();
    }, 700);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = { x: e.clientX, y: e.clientY, t: e.timeStamp }; vel = 0; if (tween && !robotTween()) tween = null;
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-held'); wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y, dt = Math.max(1, e.timeStamp - held.t) / 1000;
    yaw += dx * 0.0085; vel = vel * 0.6 + dx * 0.0085 / dt * 0.4;
    if (e.pointerType === 'mouse') el0 = Math.max(-10 * DEG, Math.min(42 * DEG, el0 + dy * 0.004));
    held = { x: e.clientX, y: e.clientY, t: e.timeStamp }; wake();
  });
  const drop = (e) => { if (!held) return; if (reduce || e.timeStamp - held.t > 90) vel = 0; vel = Math.max(-9, Math.min(9, vel)); held = null; canvas.classList.remove('is-held'); wake(); };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop); canvas.addEventListener('lostpointercapture', drop);
  canvas.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, 0.07], ArrowDown: [0, -0.07] }[e.key]; if (!by) return;
    e.preventDefault(); yaw += by[0]; el0 = Math.max(-10 * DEG, Math.min(42 * DEG, el0 + by[1])); wake();
  });

  const robotTween = () => tween && tween.robot;
  /* the page's switch calls this. It fails when the points cannot be fetched, and the page then shows its still picture.
     A page that opens in Robot view does not go live before the points are there */
  async function view(on, instant) {
    if (on === robot) return;
    robot = on;
    if (on) { wait = true; try { await ready(); fit(); } catch (err) { robot = false; throw err; } finally { wait = false; } }
    else el.classList.remove('is-robot');
    if (robot !== on) return;
    const from = scan, to = on ? 1 : 0, end = () => { scan = to; place(); if (on) el.classList.add('is-robot'); };
    if (reduce || instant) { tween = null; end(); wake(); return; }
    tween = { robot: true, t: 0, s: 1.5 * Math.abs(to - from) + 0.05, f: (v) => { scan = from + (to - from) * ease(v); place(); }, done: end };
    wake();
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; el.classList.remove('is-live', 'is-robot'); if (opts.onlost) opts.onlost(); });
  new ResizeObserver(fit).observe(el);
  place(); fit();
  if (opts.robot) view(true, true).catch(() => { dead = true; if (opts.onlost) opts.onlost(); });
  return { view, state: () => ({ count, N, live, robot, scan, yaw }) };
}

