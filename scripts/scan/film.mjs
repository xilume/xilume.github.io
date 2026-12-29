/* A phone video of a tool on a sheet of A4, drawn in the computer. Runs in the page that film.cjs opens.
   Metres, y up, the sheet in the plane y = 0 with its middle at the origin and its long side along x.
   Every frame is the mean of many exact pictures taken at slightly different times: that gives motion blur, the skew of a
   rolling shutter, the soft background of a real lens and clean edges, all at once and all consistent with one another. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { materials } from '/stage/rig.mjs';
import { place } from './room.mjs';
import { mux } from './mp4.mjs';
import { furnish } from './film-room.mjs';

const RAD = Math.PI / 180, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const SHEET = [0.297, 0.210];

/* ---------- chance, but the same every time ---------- */
export function dice(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/* a smoothly wandering value with mean 0 and mean square 1, made of waves between f0 and f1 hertz */
function wander(rnd, f0, f1, n = 9) {
  const w = [], k = Math.sqrt(2 / n);
  for (let i = 0; i < n; i++) w.push([2 * Math.PI * (f0 + (f1 - f0) * (i + rnd()) / n), rnd() * 2 * Math.PI]);
  return (t) => { let s = 0; for (const [f, p] of w) s += Math.sin(f * t + p); return s * k; };
}

/* ---------- the hand: where the camera is at any moment ---------- */
export function walk(o) {
  const r = dice(o.seed * 7919 + 13), T = o.seconds, N = 4000;
  const pace = wander(r, 0.06, 0.4), stops = Array.from({ length: o.stops }, (_, i) => [(i + 0.2 + 0.6 * r()) / o.stops * T, 0.22 + 0.4 * r(), 0.6 + 0.38 * r()]);
  const way = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) {
    const t = i / N * T;
    let v = Math.max(0.15, 1 + 0.26 * pace(t));
    for (const [at, w, deep] of stops) v *= 1 - deep * Math.exp(-(((t - at) / w) ** 2));
    way[i] = way[i - 1] + v;
  }
  const along = (t) => { const x = Math.min(N - 1e-9, Math.max(0, t / T * N)), i = Math.floor(x); return (way[i] + (way[i + 1] - way[i]) * (x - i)) / way[N]; };
  const w = {}; for (const [k, a, b] of [['e', 0.05, 0.35], ['d', 0.03, 0.16], ['a', 0.1, 0.5], ['px', 0.3, 1.6], ['py', 0.3, 1.6], ['pz', 0.3, 1.6], ['qx', 0.05, 0.4], ['qy', 0.05, 0.4], ['qz', 0.04, 0.3], ['rx', 0.9, 4], ['ry', 0.9, 4], ['rz', 0.9, 4], ['tx', 7.5, 11.5], ['ty', 7.5, 11.5], ['tz', 7.5, 11.5], ['bx', 7.5, 11.5], ['by', 7.5, 11.5]]) w[k] = wander(r, a, b);
  const slip = (0.3 + 0.4 * r()) * T, side = r() < 0.5 ? -1 : 1;           /* the moment when a corner of the sheet leaves the picture */
  const step = 1.55 + 0.4 * r(), phase = r() * 6.28, S = o.shake, m = new THREE.Matrix4(), up = V3(0, 1, 0), e = new THREE.Euler(), q2 = new THREE.Quaternion();
  return (t) => {
    const u = along(t), a = o.start * RAD + o.dir * 2 * Math.PI * o.turns * u + 0.02 * w.a(t);
    const el = (o.low + (o.high - o.low) * (1 - Math.cos(2 * Math.PI * u)) / 2) * RAD + 0.022 * w.e(t);
    const d = o.away * (1 + o.sway * Math.max(-1.6, Math.min(1.6, w.d(t))) / 1.6), look = V3(0, o.look, 0);
    const p = V3(Math.sin(a) * Math.cos(el) * d, Math.sin(el) * d + o.look, Math.cos(a) * Math.cos(el) * d);
    m.lookAt(p, look, up);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    p.x += S * (0.0034 * w.px(t) + 0.00016 * w.bx(t)); p.z += S * (0.0034 * w.pz(t) + 0.00016 * w.by(t));
    p.y += S * (0.0030 * w.py(t) + 0.0022 * Math.sin(2 * Math.PI * step * t + phase));
    e.set((1.1 * w.qx(t) + S * (0.17 * w.rx(t) + 0.03 * w.tx(t))) * RAD, (1.1 * w.qy(t) + S * (0.17 * w.ry(t) + 0.03 * w.ty(t)) + o.lost * side * 11 / (1 + ((t - slip) / 0.62) ** 6)) * RAD, (o.roll + 1.5 * w.qz(t) + S * (0.14 * w.rz(t) + 0.03 * w.tz(t))) * RAD, 'YXZ');
    q.multiply(q2.setFromEuler(e));
    return { p, q, u, azimuth: a / RAD, elevation: el / RAD, away: d };
  };
}

/* ---------- light ---------- */
const DEPTH = 8;                                                       /* pictures that make up one exposure, and light samples */
function lightDirections(kind, n, rnd, room) {
  const out = [], a = Math.ceil(Math.sqrt(n * (kind === 'window' ? 0.7 : 1))), b = Math.ceil(n / a);
  for (let i = 0; i < n; i++) {
    const x = (i % a + rnd()) / a, y = (Math.floor(i / a) + rnd()) / b;
    if (kind === 'window') { const w = room.window; out.push({ p: V3(w.x, w.y0 + (w.y1 - w.y0) * y, w.z0 + (w.z1 - w.z0) * x), k: 1 }); }
    if (kind === 'lamp') { const t = x * 6.283, q = Math.sqrt(y) * room.lamp.r; out.push({ p: room.lamp.p.clone().add(V3(Math.cos(t) * q, 0, Math.sin(t) * q)), k: 1 }); }
    if (kind === 'sky') { const h = 0.1 + 0.9 * y, t = 6.283 * (x + 0.31 * y), s = Math.sqrt(1 - h * h); out.push({ p: V3(Math.cos(t) * s * 2, h * 2, Math.sin(t) * s * 2), k: 1 }); }
  }
  return out;
}
/* light from the window: seen from the sheet it covers a solid angle, so a steep sample counts more. Everything is scaled to the irradiance asked for */
function sun(dir, power, size, map) {
  const l = new THREE.DirectionalLight(0xffffff, power), c = l.shadow.camera;
  l.position.copy(dir).normalize().multiplyScalar(1.6); l.castShadow = true; l.shadow.mapSize.set(map, map);
  c.left = c.bottom = -size; c.right = c.top = size; c.near = 0.4; c.far = 2.9; c.updateProjectionMatrix();
  l.shadow.bias = -0.0002; l.shadow.normalBias = 0.0006; l.shadow.radius = 2.2; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
  return l;
}

/* ---------- full-screen passes ---------- */
const VERT = 'out vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0., 1.); }';
class Pass {
  constructor(frag, uniforms, extra = {}) {
    this.u = Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }]));
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: 'precision highp float; precision highp int; in vec2 uv0; out vec4 px;' + frag, uniforms: this.u, depthTest: false, depthWrite: false, ...extra });
    this.s = new THREE.Scene(); this.s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m)); this.s.children[0].frustumCulled = false;
    this.c = new THREE.Camera();
  }
  draw(r, target) { r.setRenderTarget(target); r.render(this.s, this.c); }
}
const ADD = `uniform sampler2D map; uniform vec2 span; uniform float upright; uniform vec3 read;
  void main(){ float line = upright > .5 ? uv0.x : 1. - uv0.y;                 /* sensor lines run along the long side of the picture */
    if (read.z < 0.) line = 1. - line;
    float a = line * read.x, b = a + read.y;                                   /* when this line is open, in slices */
    float w = clamp(min(b, span.y) - max(a, span.x), 0., 1.);
    if (w <= 0.) discard;
    px = vec4(texture(map, uv0).rgb * w / read.y, 1.); }`;
const HASH = `uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
  vec3 rnd(uvec3 v){ return vec3(pcg(v)) / 4294967295.; }
  vec3 gauss(uvec3 v){ vec3 a = rnd(v), b = rnd(v + uvec3(0u, 7919u, 104729u)); return sqrt(-2. * log(max(a, 1e-6))) * cos(6.2831853 * b); }`;
/* what the phone does to the light: lens, exposure, noise of the sensor, white balance, tone curve */
const DEVELOP = `uniform sampler2D map; uniform vec2 size; uniform float gain, noise, frame, dim; uniform vec3 wb; uniform vec4 lens; ${HASH}
  vec3 blotch(vec2 p, uint s){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); uvec2 u = uvec2(i + 64.);
    return mix(mix(gauss(uvec3(u, s)), gauss(uvec3(u + uvec2(1u,0u), s)), f.x), mix(gauss(uvec3(u + uvec2(0u,1u), s)), gauss(uvec3(u + uvec2(1u), s)), f.x), f.y); }
  float curve(float x){ x = max(x, 0.); float y = x < .5 ? x : .5 + .5 * tanh((x - .5) / .5); y = mix(y, y*y*(3.-2.*y), .12); return y <= .0031308 ? 12.92*y : 1.055*pow(y, 1./2.4) - .055; }
  void main(){
    vec2 q = (vec2(uv0.x, 1. - uv0.y) * size - lens.xy) / lens.z, d = q;
    vec2 k = vec2(lens.w, 0.);
    for (int i = 0; i < 5; i++) { float r2 = dot(q, q); q = d / (1. + k.x*r2); }
    vec2 s = (q * lens.z + lens.xy) / size; s.y = 1. - s.y;
    vec3 c = texture(map, s).rgb * gain;
    vec2 v = (uv0 - .5) * size / length(size) * 2.; c *= 1. - dim * dot(v, v);
    uvec2 u = uvec2(gl_FragCoord.xy); uint f = uint(frame);
    vec3 g = gauss(uvec3(u, f)), g2 = gauss(uvec3(u / 2u, f + 40000u));
    c += noise * (.0016 + .0125 * sqrt(max(c, 0.))) * (.75 * g + .5 * g2);
    c += noise * .0042 * (blotch(gl_FragCoord.xy / 7., f + 80000u) * vec3(1., .25, 1.2)) * sqrt(max(c, .02) * 3.);
    c *= wb;
    px = vec4(curve(c.r), curve(c.g), curve(c.b), 1.); }`;
/* a phone smooths the noise and then sharpens the edges */
const FINISH = `uniform sampler2D map; uniform vec2 size; uniform float crisp, turn; ${HASH}
  void main(){ vec2 uv = turn > .5 ? vec2(uv0.y, 1. - uv0.x) : uv0, d = 1. / size; vec3 c = texture(map, uv).rgb, s = vec3(0.), b = vec3(0.); float ws = 0.;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec3 t = texture(map, uv + vec2(x, y) * d).rgb; float r = float(x*x + y*y), w = exp(-r / 1.1) * exp(-dot(t - c, t - c) / .0032); s += t * w; ws += w; b += t * exp(-r / 2.6); }
    s /= ws; b /= 7.8246; float l = dot(s - b, vec3(.3, .6, .1));
    px = vec4(s + clamp(l * crisp, -.09, .09) + (rnd(uvec3(gl_FragCoord.xy, 3u)) - .5) / 255., 1.); }`;

/* ---------- the model on the sheet ---------- */
async function subject(slug, THREE_, M) {
  if (slug.startsWith('try-')) {                                        /* shapes to try the program with, without the mount they were drawn with */
    const { BRIEFS } = await import('/scripts/render/briefs.mjs'); M.bristle = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 }); const g = BRIEFS[slug.slice(4)](M);
    g.remove(g.children[0]); for (const c of g.children) c.position.z -= 0.0195;
    return { group: g, pose: { how: slug === 'try-turner' ? 'lie' : 'stand', turn: slug === 'try-turner' ? 14 : 24, roll: 0 } };
  }
  const mod = await import(`/scripts/scan/models/${slug}.mjs`);
  return { group: mod.build(THREE_, M), pose: mod.pose };
}
function triangles(root) {
  const p = [], f = [], v = new THREE.Vector3(); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || (o.material.transparent && o.material.opacity === 0)) return;
    const g = o.geometry, a = g.attributes.position, base = p.length / 3, flip = o.matrixWorld.determinant() < 0;
    const count = o.isInstancedMesh ? o.count : 1, m = new THREE.Matrix4();
    for (let n = 0; n < count; n++) {
      const b0 = base + n * a.count; m.copy(o.matrixWorld); if (o.isInstancedMesh) { const i = new THREE.Matrix4(); o.getMatrixAt(n, i); m.multiply(i); }
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); p.push(v.x, v.y, v.z); }
      const k = g.index ? g.index.count : a.count, at = (i) => b0 + (g.index ? g.index.getX(i) : i);
      for (let i = 0; i < k; i += 3) flip ? f.push(at(i), at(i + 2), at(i + 1)) : f.push(at(i), at(i + 1), at(i + 2));
    }
  });
  return { p, f };
}
function ply({ p, f }) {
  const n = p.length / 3, m = f.length / 3, head = new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\ncomment metres, y up, the sheet in the plane y = 0, its middle at the origin\nelement vertex ${n}\nproperty float x\nproperty float y\nproperty float z\nelement face ${m}\nproperty list uchar int vertex_indices\nend_header\n`);
  const b = new ArrayBuffer(n * 12 + m * 13), d = new DataView(b);
  for (let i = 0; i < p.length; i++) d.setFloat32(i * 4, p[i], true);
  for (let i = 0, o = n * 12; i < m; i++) { d.setUint8(o, 3); for (let k = 0; k < 3; k++) d.setInt32(o + 1 + k * 4, f[i * 3 + k], true); o += 13; }
  return new Blob([head, b]);
}

/* ---------- the film ---------- */
const put = async (name, body) => { const r = await fetch('/save/' + name, { method: 'POST', body }); if (!r.ok) throw new Error(`could not write ${name}`); };
export const DEFAULTS = {
  seconds: 24, fps: 30, width: 1080, height: 1920, seed: 1, start: 20, dir: 1, turns: 1, low: 20, high: 60, away: 0.6, sway: 0.09, look: null, roll: 0, shake: 1, stops: 3,
  mm: 26, shutter: 100, readout: 12, aperture: 1.8, desk: 'oak', things: 1, curl: 0, noise: 1, drift: 1, crisp: 1.1, k1: 0.012, warm: 0, dark: 0, lost: 0, step: 3, masks: 0, bitrate: 16, codec: 'avc1', store: 'plain', quality: 0.92, colour: null, still: null
};
async function film(options) {
  const o = { ...DEFAULTS, ...options }, W = o.width, H = o.height, upright = H > W, t0 = performance.now(), log = (s) => console.log('> ' + s);
  const canvas = document.createElement('canvas'), turned = o.store === 'turned' && upright;
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  r.setPixelRatio(1); r.setSize(turned ? H : W, turned ? W : H, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
  const rnd = dice(o.seed), M = materials(), { group, pose } = await subject(o.slug, THREE, M);
  if (o.colour) group.traverse((m) => { if (m.isMesh) m.material = o.colour === 'white' ? new THREE.MeshPhysicalMaterial({ color: 0xf2f3f2, roughness: 0.42, clearcoat: 0.3 }) : new THREE.MeshPhysicalMaterial({ color: 0x08090a, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }); });
  const tool = place(group, pose); tool.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tool), size = box.getSize(V3(0, 0, 0));
  if (o.look === null) o.look = Math.min(0.09, size.y * 0.42);
  const scene = new THREE.Scene(); scene.add(tool);
  const room = furnish(r, scene, o, dice(o.seed * 31 + 5), tool);
  /* which light falls where: the ground is worked out once with many light samples, the tool carries eight of each kind */
  const share = { window: 2.4, sky: 1.55, lamp: 0.8 }, tint = { window: new THREE.Color(1, 1.0, 1.02), sky: new THREE.Color(1, 0.985, 0.95), lamp: new THREE.Color(1, 0.8, 0.56) };
  const kinds = ['window', 'sky', 'lamp'], set = {};
  for (const kind of kinds) {
    const d = lightDirections(kind, DEPTH, dice(o.seed + 99), room), f = d.reduce((n, x) => n + x.p.clone().normalize().y, 0) / DEPTH;
    set[kind] = d.map((x) => { const l = sun(x.p, share[kind] * Math.PI / 2.4 / f, 0.5, 2048); l.color.copy(tint[kind]); l.visible = false; scene.add(l, l.target); return l; });
  }
  room.bake(kinds.map((kind) => ({ kind, dirs: lightDirections(kind, 400, dice(o.seed + 7), room).map((x) => x.p), power: share[kind] * Math.PI / 2.4, tint: tint[kind] })));
  scene.add(new THREE.HemisphereLight(0x000000, 0xf4f3ef, 1.15));       /* light thrown back by the sheet */
  scene.traverse((m) => { if (m.isMesh) m.matrixAutoUpdate = false; });

  const f = o.mm / Math.hypot(36, 24) * Math.hypot(W, H), Te = 1 / o.shutter, Tr = o.readout / 1000, slice = Te / DEPTH, lines = Tr / slice, S = Math.ceil(lines + DEPTH);
  const path = walk(o), cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false;
  const target = (type, extra) => new THREE.WebGLRenderTarget(W, H, { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...extra });
  const shot = target(THREE.HalfFloatType, { depthBuffer: true }), sum = target(THREE.FloatType), dev = target(THREE.HalfFloatType);
  const add = new Pass(ADD, { map: shot.texture, span: new THREE.Vector2(), upright: upright ? 1 : 0, read: V3(lines, DEPTH, 1) }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const develop = new Pass(DEVELOP, { map: sum.texture, size: new THREE.Vector2(W, H), gain: 1, noise: o.noise, frame: 0, dim: 0.16, wb: V3(1, 1, 1), lens: new THREE.Vector4(W / 2, H / 2, f, o.k1) });
  const finish = new Pass(FINISH, { map: dev.texture, size: new THREE.Vector2(W, H), crisp: o.crisp, turn: turned ? 1 : 0 });
  /* the lens: where in its opening each of the eight pictures looks through, and a part of a pixel for smooth edges */
  const hole = 6.8e-3 / o.aperture / 2, disc = Array.from({ length: DEPTH }, (_, i) => { const a = i * 2.39996 + 0.7, q = Math.sqrt((i + 0.5) / DEPTH) * hole; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const sub = [[1, 3], [5, 7], [3, 0], [7, 4], [0, 6], [4, 2], [2, 5], [6, 1]].map(([x, y]) => [(x + 0.5) / 8 - 0.5, (y + 0.5) / 8 - 0.5]);
  const X = V3(1, 0, 0), Y = V3(0, 1, 0), right = V3(0, 0, 0), top = V3(0, 0, 0);
  function aim(p, w, h, ff, i, focus) {
    const [dx, dy] = i < 0 ? [0, 0] : disc[i], [jx, jy] = i < 0 ? [0, 0] : sub[i], n = 0.03, far = 14;
    right.copy(X).applyQuaternion(p.q); top.copy(Y).applyQuaternion(p.q);
    cam.position.copy(p.p).addScaledVector(right, dx).addScaledVector(top, dy); cam.quaternion.copy(p.q); cam.updateMatrix(); cam.updateMatrixWorld(true);
    const cx = w / 2 + jx + ff * dx / focus, cy = h / 2 + jy - ff * dy / focus;
    cam.projectionMatrix.makePerspective(-cx * n / ff, (w - cx) * n / ff, cy * n / ff, -(h - cy) * n / ff, n, far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  const lit = (i) => { for (const k of kinds) set[k].forEach((l, j) => { l.visible = j === i; }); };
  const count = Math.round(o.seconds * o.fps), wobble = wander(rnd, 0.05, 0.5), hue = wander(rnd, 0.03, 0.25);

  /* the light meter: the whole way in small pictures, then a slow answer like that of a phone */
  const small = 96, mw = upright ? small : Math.round(small * W / H), mh = upright ? Math.round(small * H / W) : small, eye = new THREE.WebGLRenderTarget(mw, mh, { type: THREE.FloatType }), buf = new Float32Array(mw * mh * 4), seen = [];
  lit(0);
  for (let t = 0; t <= o.seconds + 1e-6; t += 0.2) {
    aim(path(t), mw, mh, f * mw / W, -1, 1); r.setRenderTarget(eye); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(eye, 0, 0, mw, mh, buf);
    let n = 0, w = 0; for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const i = (y * mw + x) * 4, c = Math.exp(-(((x / mw - 0.5) / 0.32) ** 2) - (((y / mh - 0.5) / 0.32) ** 2)), l = Math.min(6, 0.3 * buf[i] + 0.6 * buf[i + 1] + 0.1 * buf[i + 2]); n += c * l; w += c; }
    seen.push(n / w);
  }
  const mean = seen.reduce((a, b) => a + b, 0) / seen.length;
  const answer = []; let slow = Math.log(seen[0]); for (const v of seen) { slow += (Math.log(v) - slow) * 0.25; answer.push(slow); }
  const metered = (t) => { const x = Math.min(answer.length - 1.001, Math.max(0, t / 0.2)), i = Math.floor(x); return Math.exp(answer[i] + (answer[i + 1] - answer[i]) * (x - i)); };
  const paper = room.paper();                                            /* the brightness of the bare sheet, for a sensible exposure */
  const gainAt = (t) => (0.82 / paper) * Math.pow(mean / metered(t), 0.55 * o.drift) * Math.pow(2, 0.16 * o.drift * wobble(t)) * Math.pow(2, -o.dark);

  function expose(i) {                                                   /* one frame into `sum`, then developed onto the canvas */
    const t = (i + 0.5) / o.fps, mid = path(t), focus = mid.p.distanceTo(V3(0, o.look, 0));
    r.setRenderTarget(sum); r.setClearColor(0, 0); r.clear();
    for (let s = 0; s < S; s++) {
      const j = s % DEPTH, when = t + ((s + 0.5) - (lines + DEPTH) / 2) * slice;
      lit(j); aim(path(when), W, H, f, j, focus);
      const a = Math.max(0, (s - DEPTH) / lines), b = Math.min(1, (s + 1) / lines), L = upright ? W : H, l0 = Math.floor(a * L), l1 = Math.ceil(b * L);
      if (l1 <= l0) continue;
      shot.scissorTest = true; upright ? shot.scissor.set(l0, 0, l1 - l0, H) : shot.scissor.set(0, H - l1, W, l1 - l0);
      sum.scissorTest = true; sum.scissor.copy(shot.scissor);
      r.setRenderTarget(shot); r.clear(); r.render(scene, cam);
      add.u.span.value.set(s, s + 1); r.autoClear = false; add.draw(r, sum); r.autoClear = true;
    }
    sum.scissorTest = false;
    develop.u.gain.value = gainAt(t); develop.u.frame.value = i; const h = 0.022 * o.drift * hue(t) + o.warm; develop.u.wb.value.set(1 + h, 1, 1 - h);
    develop.draw(r, dev); finish.draw(r, null);
    return { t, pose: mid };
  }
  const truthOf = (i, t, p) => {
    const m = new THREE.Matrix4().compose(p.p, p.q, V3(1, 1, 1)).invert().elements, R = [[m[0], m[4], m[8]], [-m[1], -m[5], -m[9]], [-m[2], -m[6], -m[10]]], T = [m[12], -m[13], -m[14]];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => { const v = [x * SHEET[0] / 2, 0, z * SHEET[1] / 2], c = R.map((q, k) => q[0] * v[0] + q[1] * v[1] + q[2] * v[2] + T[k]), a = c[0] / c[2], b = c[1] / c[2], k = 1 + o.k1 * (a * a + b * b); return [+(W / 2 + f * a * k).toFixed(2), +(H / 2 + f * b * k).toFixed(2)]; });
    const n = (v) => +v.toFixed(7);
    return { frame: i, t: +t.toFixed(5), R: R.map((q) => q.map(n)), T: T.map(n), eye: p.p.toArray().map(n), azimuth: +(p.azimuth).toFixed(3), elevation: +p.elevation.toFixed(3), away: +p.away.toFixed(4), gain: +gainAt(t).toFixed(4), corners, whole: corners.every(([x, y]) => x > 0 && y > 0 && x < W && y < H) };
  };

  if (o.still !== null) {                                                /* single pictures, to look at while working on the scene */
    for (const s of String(o.still).split(',')) { expose(Math.round(+s * o.fps)); const b = await new Promise((k) => canvas.toBlob(k, 'image/jpeg', 0.95)); await put(`still-${s}.jpg`, b); }
    log(`stills after ${((performance.now() - t0) / 1000).toFixed(1)} s`); r.dispose(); return { still: true };
  }

  /* ---------- film it ---------- */
  const samples = []; let description = null, failed = null;
  const encoder = new VideoEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); if (m.decoderConfig && m.decoderConfig.description) description = new Uint8Array(m.decoderConfig.description instanceof ArrayBuffer ? m.decoderConfig.description : m.decoderConfig.description.buffer); samples.push({ data: d, key: c.type === 'key', pts: c.timestamp, duration: 0 }); }, error: (e) => { failed = e; } });
  const cw = turned ? H : W, ch = turned ? W : H, big = Math.max(cw, ch) > 1920;
  const config = { codec: o.codec === 'hvc1' ? (big ? 'hvc1.1.6.L153.B0' : 'hvc1.1.6.L123.B0') : (big ? 'avc1.640033' : 'avc1.640028'), width: cw, height: ch, bitrate: o.bitrate * 1e6, framerate: o.fps, latencyMode: 'quality', bitrateMode: 'variable', ...(o.codec === 'hvc1' ? { hevc: { format: 'hevc' } } : { avc: { format: 'avc' } }) };
  encoder.configure(config);
  const frames = [], TS = 90000, tick = Math.round(TS / o.fps); let said = performance.now();
  for (let i = 0; i < count; i++) {
    const e = expose(i); frames.push(truthOf(i, e.t, e.pose));
    const v = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / o.fps), duration: Math.round(1e6 / o.fps) });
    encoder.encode(v, { keyFrame: i % Math.round(o.fps) === 0 }); v.close();
    if (failed) throw failed;
    while (encoder.encodeQueueSize > 6) await new Promise((k) => setTimeout(k, 2));
    if (i % 8 === 7) await new Promise((k) => setTimeout(k, 0));
    if (performance.now() - said > 8000) { said = performance.now(); log(`frame ${i + 1} of ${count}`); }
  }
  await encoder.flush(); encoder.close();
  const shown = performance.now();
  for (const s of samples) { s.pts = Math.round(s.pts / 1e6 * o.fps) * tick; s.duration = tick; }
  const file = mux({ codec: o.codec, width: cw, height: ch, timescale: TS, description, rotate: turned ? 90 : 0, samples });
  await put('video.mp4', file);
  await put('truth.ply', ply(triangles(tool)));

  /* the numbered frames come out of the finished video, so they carry its compression */
  if (o.step > 0) {
    const flat = new OffscreenCanvas(W, H), g = flat.getContext('2d'), wait = []; let n = 0;
    const decoder = new VideoDecoder({ output: (v) => { const i = Math.round(v.timestamp / 1e6 * o.fps); if (i % o.step === 0) { if (turned) { g.setTransform(0, 1, -1, 0, W, 0); g.drawImage(v, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); } else g.drawImage(v, 0, 0); const b = new OffscreenCanvas(W, H); b.getContext('2d').drawImage(flat, 0, 0); wait.push(b.convertToBlob({ type: 'image/jpeg', quality: o.quality }).then((x) => put(`frames/${String(i).padStart(5, '0')}.jpg`, x)).then(() => { n++; })); } v.close(); }, error: (e) => { failed = e; } });
    decoder.configure({ codec: config.codec, codedWidth: cw, codedHeight: ch, description });
    for (const s of samples) {
      decoder.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: Math.round(s.pts / TS * 1e6), data: s.data }));
      while (decoder.decodeQueueSize > 8 || wait.length - n > 12) await new Promise((k) => setTimeout(k, 2));
    }
    await decoder.flush(); await Promise.all(wait); decoder.close(); if (failed) throw failed;
  }
  /* which pixels are the tool: white on black, drawn at the middle of the exposure, without blur */
  if (o.masks > 0) {
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), ms = new THREE.Scene(), copy = tool.clone(true); ms.background = new THREE.Color(0); copy.traverse((m) => { if (m.isMesh) m.material = white; }); ms.add(copy);
    r.setSize(W, H, false); r.setRenderTarget(null);
    for (let i = 0; i < count; i += o.masks) { aim(path((i + 0.5) / o.fps), W, H, f, -1, 1); r.render(ms, cam); const b = await new Promise((k) => canvas.toBlob(k, 'image/png')); await put(`masks/${String(i).padStart(5, '0')}.png`, b); }
  }
  const truth = {
    about: 'World: metres, y up, the sheet in the plane y = 0, middle at the origin, long side along x. X_camera = R X_world + T, camera looking along +z with x to the right and y down. pixel = c + f (x/z, y/z) (1 + k1 r2), r2 = (x/z)^2 + (y/z)^2; (0, 0) is the outer corner of the first pixel. The pose is that of the middle line at the middle of its exposure.',
    slug: o.slug, options: o, width: W, height: H, fps: o.fps, f: +f.toFixed(4), c: [W / 2, H / 2], k1: o.k1, mm: o.mm, shutter_s: Te, readout_s: Tr, lines: upright ? 'read from left to right' : 'read from top to bottom', stored: turned ? 'lying, with a note in the file to turn it by 90 degrees clockwise' : 'as shown',
    sheet: SHEET, size_mm: size.toArray().map((v) => +(v * 1000).toFixed(1)), min: box.min.toArray().map((v) => +v.toFixed(5)), max: box.max.toArray().map((v) => +v.toFixed(5)), mesh: 'truth.ply', video: 'video.mp4', frames
  };
  await put('truth.json', JSON.stringify(truth).replace(/(\{"frame")/g, '\n$1'));
  r.dispose();
  const whole = frames.filter((x) => x.whole).length;
  return { frames: count, bytes: file.size, draw: (shown - t0) / 1000, all: (performance.now() - t0) / 1000, whole, size: truth.size_mm, f };
}
window.film = film;
