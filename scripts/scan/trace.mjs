/* A path tracer for the product pictures: light as it really spreads, from a large soft lamp and a bright room, off the paper onto the tool and back.
   It takes the meshes of a THREE.Group (positions, normals, uv, colours; standard and physical materials with pictures) and draws with WebGL2.
     const t = new Tracer(renderer, SKY);  t.model(group);  t.picture({ size, camera, turn, samples }) -> a target with the sum of all rays, linear
   Lengths are centimetres inside, metres outside. */
import * as THREE from '/vendor/three/three.module.min.mjs';

const CM = 100, WIDE = 4096;

/* ---------- a tree of boxes over the triangles ---------- */
function tree(P, n) {
  const lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), mid = new Float32Array(n * 3), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) { order[i] = i; for (let k = 0; k < 3; k++) { const a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k]; lo[i * 3 + k] = Math.min(a, b, c); hi[i * 3 + k] = Math.max(a, b, c); mid[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2; } }
  const nodes = [], BINS = 20, num = new Int32Array(BINS), bin = new Float32Array(BINS * 6), right = new Float64Array(BINS);
  const bound = (s, e) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = s; i < e; i++) { const t = order[i] * 3; for (let k = 0; k < 3; k++) { if (lo[t + k] < b[k]) b[k] = lo[t + k]; if (hi[t + k] > b[k + 3]) b[k + 3] = hi[t + k]; } } return b; };
  const half = (b) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
  const build = (s, e, depth) => {
    const box = bound(s, e), count = e - s; if (count <= 3) return { box, ref: s, count };
    let best = Infinity, axis = -1, cut = 0, c0 = 0, k0 = 0;
    for (let k = 0; k < 3; k++) {
      let a = Infinity, b = -Infinity; for (let i = s; i < e; i++) { const v = mid[order[i] * 3 + k]; if (v < a) a = v; if (v > b) b = v; } if (b - a < 1e-7) continue;
      const f = BINS / (b - a) * 0.99999; num.fill(0); for (let i = 0; i < BINS * 6; i++) bin[i] = i % 6 < 3 ? Infinity : -Infinity;
      for (let i = s; i < e; i++) { const t = order[i] * 3, q = Math.floor((mid[t + k] - a) * f), o = q * 6; num[q]++; for (let j = 0; j < 3; j++) { if (lo[t + j] < bin[o + j]) bin[o + j] = lo[t + j]; if (hi[t + j] > bin[o + j + 3]) bin[o + j + 3] = hi[t + j]; } }
      const join = (x, o) => { for (let j = 0; j < 3; j++) { if (bin[o + j] < x[j]) x[j] = bin[o + j]; if (bin[o + j + 3] > x[j + 3]) x[j + 3] = bin[o + j + 3]; } };
      let acc = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], n2 = 0;
      for (let i = BINS - 1; i > 0; i--) { join(acc, i * 6); n2 += num[i]; right[i] = n2 ? half(acc) * n2 : 0; }
      acc = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; n2 = 0;
      for (let i = 0; i < BINS - 1; i++) { join(acc, i * 6); n2 += num[i]; const c = (n2 ? half(acc) * n2 : 0) + right[i + 1]; if (n2 && n2 < count && c < best) { best = c; axis = k; cut = i; c0 = a; k0 = f; } }
    }
    let m;
    if (axis < 0 || depth > 36) { if (count <= 8) return { box, ref: s, count }; m = (s + e) >> 1; }
    else {
      if (best > half(box) * count && count <= 6) return { box, ref: s, count };
      let i = s, j = e - 1; while (i <= j) { if (Math.floor((mid[order[i] * 3 + axis] - c0) * k0) <= cut) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } } m = i; if (m === s || m === e) m = (s + e) >> 1;
    }
    const id = nodes.length; nodes.push(null); const l = build(s, m, depth + 1), r = build(m, e, depth + 1); nodes[id] = [l, r]; return { box, ref: id, count: 0 };
  };
  const top = build(0, n, 0); if (top.count) nodes.push([top, { box: [1e9, 1e9, 1e9, 1e9, 1e9, 1e9], ref: 0, count: 1 }]);
  const out = new Float32Array(nodes.length * 16); nodes.forEach((q, i) => q.forEach((c, s) => { const o = i * 16 + s * 8; out.set(c.box.slice(0, 3), o); out[o + 3] = c.ref; out.set(c.box.slice(3), o + 4); out[o + 7] = c.count; }));
  return { order, nodes: out };
}
const texture = (data, w, texels, uint) => {
  const h = Math.max(1, Math.ceil(texels / w)), size = w * h * 4, d = uint ? new Uint32Array(size) : new Float32Array(size); d.set(data);
  const t = new THREE.DataTexture(d, w, h, uint ? THREE.RGBAIntegerFormat : THREE.RGBAFormat, uint ? THREE.UnsignedIntType : THREE.FloatType); if (uint) t.internalFormat = 'RGBA32UI'; t.needsUpdate = true; return t;
};
const oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / s, b = y / s; if (z < 0) { const q = (1 - Math.abs(b)) * (a < 0 ? -1 : 1); b = (1 - Math.abs(a)) * (b < 0 ? -1 : 1); a = q; } const f = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff; return (f(a) | f(b) << 16) >>> 0; };

const GLSL = (sky, bounces) => `precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp sampler2DArray;
uniform sampler2D tB, tT, tM; uniform usampler2D tA; uniform sampler2DArray pics, facts;
uniform vec2 size; uniform float frame, tanHalf; uniform vec3 eye, rt, up, fw, ground, day; uniform vec2 turn; out vec4 px;
const float PI = 3.14159265, BIG = 1e9;
${sky}
uint S; uint rng(){ S = S * 747796405u + 2891336453u; uint w = ((S >> ((S >> 28u) + 4u)) ^ S) * 277803737u; return (w >> 22u) ^ w; } float rnd(){ return float(rng() >> 8) / 16777216.; }
/* pairs of numbers that fill the square evenly from one ray to the next (Sobol, scrambled anew for every pixel and every use): far less noise than chance */
uint seed; uint rev(uint x){ x = x >> 16u | x << 16u; x = (x & 0x00ff00ffu) << 8u | (x & 0xff00ff00u) >> 8u; x = (x & 0x0f0f0f0fu) << 4u | (x & 0xf0f0f0f0u) >> 4u; x = (x & 0x33333333u) << 2u | (x & 0xccccccccu) >> 2u; return (x & 0x55555555u) << 1u | (x & 0xaaaaaaaau) >> 1u; }
uint mixup(uint x, uint s){ x += s; x ^= x * 0x6c50b47cu; x ^= x * 0xb82f1e52u; x ^= x * 0xc7afe638u; x ^= x * 0x8d22f6e6u; return x; }
uint hash(uint x){ x ^= x >> 16u; x *= 0x21f0aaadu; x ^= x >> 15u; x *= 0xd35a2d97u; return x ^ x >> 15u; }
vec2 pair(int d){ uint s = hash(seed ^ uint(d) * 0x9e3779b9u), i = rev(mixup(rev(uint(frame)), s)), b = 0u; for (uint k = i, v = 0x80000000u; k != 0u; k >>= 1u, v ^= v >> 1u) if ((k & 1u) != 0u) b ^= v; return vec2(rev(mixup(i, hash(s + 1u))) >> 8u, rev(mixup(rev(b), hash(s + 2u))) >> 8u) / 16777216.; }
ivec2 at(int i){ return ivec2(i & ${WIDE - 1}, i >> 12); }
vec3 ox(uint p){ vec2 f = unpackSnorm2x16(p); vec3 n = vec3(f, 1. - abs(f.x) - abs(f.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
vec3 rgb8(uint p){ return vec3(p & 255u, p >> 8u & 255u, p >> 16u & 255u) / 255.; }
struct Hit { float t; int i; vec2 b; };
struct Mat { vec3 base; float alpha, metal, rough, coat, coatR, cut; vec3 glow, sheen; float sheenR; };
vec4 M(int m, int k){ return texelFetch(tM, ivec2(m * 12 + k, 0), 0); }
/* where on picture j (0 colour, 1 relief, 2 roughness and metal) a point is */
vec2 on(int m, int j, vec2 u){ vec4 s = M(m, 6 + j * 2), o = M(m, 7 + j * 2); return vec2(dot(s.xy, u), dot(s.zw, u)) + o.xy; }
vec2 uvAt(int i, vec2 b){ uvec4 a = texelFetch(tA, at(i * 3 + 1), 0), c = texelFetch(tA, at(i * 3 + 2), 0); return uintBitsToFloat(a.xy) * (1. - b.x - b.y) + uintBitsToFloat(a.zw) * b.x + uintBitsToFloat(c.xy) * b.y; }
float seeThrough(int i, vec2 b){ int m = int(texelFetch(tA, at(i * 3), 0).w >> 24u); vec4 q = M(m, 0), f = M(m, 3), g = M(m, 2); float a = q.a; if (f.x >= 0.) a *= textureLod(pics, vec3(on(m, 0, uvAt(i, b)), f.x), 0.).a; return g.w > 0. ? step(g.w, a) : a; }
bool box(vec3 lo, vec3 hi, vec3 ro, vec3 inv, float tm, out float tn){ vec3 a = (lo - ro) * inv, b = (hi - ro) * inv, mn = min(a, b), mx = max(a, b); tn = max(max(mn.x, mn.y), max(mn.z, 0.)); return tn <= min(min(mx.x, mx.y), min(mx.z, tm)); }
bool any0;
void leaf(int f, int n, vec3 ro, vec3 rd, inout Hit h){ for (int i = f; i < f + n; i++) {
  vec4 q = texelFetch(tT, at(i * 3), 0); vec3 e1 = texelFetch(tT, at(i * 3 + 1), 0).xyz, e2 = texelFetch(tT, at(i * 3 + 2), 0).xyz, p = cross(rd, e2); float det = dot(e1, p); if (abs(det) < 1e-11) continue;
  float k = 1. / det; vec3 s = ro - q.xyz; float u = dot(s, p) * k; if (u < 0. || u > 1.) continue; vec3 r = cross(s, e1); float v = dot(rd, r) * k; if (v < 0. || u + v > 1.) continue; float t = dot(e2, r) * k; if (t < 1e-4 || t >= h.t) continue;
  if (q.w > .5 && rnd() >= seeThrough(i, vec2(u, v))) continue;
  h.t = t; h.i = i; h.b = vec2(u, v); if (any0) return; } }
void walk(vec3 ro, vec3 rd, inout Hit h){ vec3 inv = 1. / (rd + vec3(equal(rd, vec3(0.))) * 1e-9); int st[40]; int sp = 0, node = 0;
  for (int g = 0; g < 600; g++) {
    vec4 a = texelFetch(tB, at(node * 4), 0), b = texelFetch(tB, at(node * 4 + 1), 0), c = texelFetch(tB, at(node * 4 + 2), 0), d = texelFetch(tB, at(node * 4 + 3), 0); float tl, tr;
    bool l = box(a.xyz, b.xyz, ro, inv, h.t, tl), r = box(c.xyz, d.xyz, ro, inv, h.t, tr);
    if (l && b.w > 0.) { leaf(int(a.w), int(b.w), ro, rd, h); l = false; if (any0 && h.i >= 0) return; }
    if (r && d.w > 0.) { if (tr < h.t) leaf(int(c.w), int(d.w), ro, rd, h); r = false; if (any0 && h.i >= 0) return; }
    if (l && r) { bool n = tl <= tr; st[sp++] = int(n ? c.w : a.w); node = int(n ? a.w : c.w); } else if (l) node = int(a.w); else if (r) node = int(c.w); else { if (sp == 0) return; node = st[--sp]; }
  } }
/* the tool and its sheet are turned, the light is not */
vec3 inn(vec3 v){ return vec3(turn.x * v.x - turn.y * v.z, v.y, turn.y * v.x + turn.x * v.z); } vec3 outw(vec3 v){ return vec3(turn.x * v.x + turn.y * v.z, v.y, -turn.y * v.x + turn.x * v.z); }
bool dark(vec3 ro, vec3 rd){ any0 = true; Hit h; h.t = BIG; h.i = -1; walk(inn(ro), inn(rd), h); return h.i >= 0; }
void frameOf(vec3 n, out vec3 a, out vec3 b){ float s = n.z >= 0. ? 1. : -1., k = -1. / (s + n.z), q = n.x * n.y * k; a = vec3(1. + s * n.x * n.x * k, s * q, -s * n.x); b = vec3(q, s + n.y * n.y * k, -n.y); }
float D(float nh, float a){ float q = nh * nh * (a * a - 1.) + 1.; return a * a / (PI * q * q); }
float G1(float nv, float a){ return 2. * nv / (nv + sqrt(a * a + (1. - a * a) * nv * nv)); }
vec3 halfway(vec3 v, float a, vec2 r){ vec3 q = normalize(vec3(a * v.xy, v.z)); float l = dot(q.xy, q.xy); vec3 t = l > 0. ? vec3(-q.y, q.x, 0.) / sqrt(l) : vec3(1, 0, 0), b = cross(q, t); float s = sqrt(r.x), f = 2. * PI * r.y, x = s * cos(f), y = s * sin(f), k = .5 * (1. + q.z); y = mix(sqrt(1. - x * x), y, k); vec3 n = x * t + y * b + sqrt(max(0., 1. - x * x - y * y)) * q; return normalize(vec3(a * n.xy, max(1e-6, n.z))); }
/* what a surface does with light: a clear coat, a mirror layer that is more or less rough, and a matt body */
vec3 bsdf(Mat m, vec3 v, vec3 l, out float pdf){ vec3 h = normalize(v + l); float nv = max(v.z, 1e-4), nl = l.z, nh = h.z, vh = max(dot(v, h), 0.), f5 = pow(1. - vh, 5.); pdf = 0.; if (nl <= 0.) return vec3(0.);
  vec3 f0 = mix(vec3(.04), m.base, m.metal), F = f0 + (max(vec3(1. - m.rough), f0) - f0) * f5; float a = m.rough * m.rough, ac = m.coatR * m.coatR, Fc = (.04 + .96 * f5) * m.coat;
  float d = D(nh, a), gv = G1(nv, a), gl = G1(nl, a); vec3 s = F * d * gv * gl / (4. * nv * nl), e = (1. - F) * (1. - m.metal) * m.base / PI; float dc = D(nh, ac), cv = G1(nv, ac), cl = G1(nl, ac), c = Fc * dc * cv * cl / (4. * nv * nl);
  if (m.sheen.r + m.sheen.g + m.sheen.b > 0.) { float x = 1. / max(m.sheenR * m.sheenR, .01); e += m.sheen * (2. + x) * pow(max(1e-4, 1. - nh * nh), x * .5) / (2. * PI) / (4. * (nl + nv - nl * nv)); }
  float lum = dot(m.base, vec3(.3, .6, .1)), ks = mix(.04, 1., m.metal), pc = .25 * m.coat, ps = (1. - pc) * mix(clamp(ks / (ks + lum * (1. - m.metal) + 1e-3) + .15, .2, 1.), 1., m.metal), pd = 1. - pc - ps;
  pdf = pc * cv * dc / (4. * nv) + ps * gv * d / (4. * nv) + pd * nl / PI; return ((s + e) * (1. - Fc) + c) * nl; }
vec3 pick(Mat m, vec3 v, float r, vec2 q){ float lum = dot(m.base, vec3(.3, .6, .1)), ks = mix(.04, 1., m.metal), pc = .25 * m.coat, ps = (1. - pc) * mix(clamp(ks / (ks + lum * (1. - m.metal) + 1e-3) + .15, .2, 1.), 1., m.metal);
  if (r < pc) return reflect(-v, halfway(v, m.coatR * m.coatR, q)); if (r < pc + ps) return reflect(-v, halfway(v, m.rough * m.rough, q)); float f = 2. * PI * q.x, s = sqrt(q.y); return vec3(cos(f) * s, sin(f) * s, sqrt(1. - q.y)); }
vec3 path(vec3 ro, vec3 rd){ vec3 L = vec3(0.), T = vec3(1.); float before = -1.;
  for (int b = 0; b < ${bounces}; b++) {
    any0 = false; Hit h; h.t = BIG; h.i = -1; walk(inn(ro), inn(rd), h); float tg = rd.y < -1e-5 ? (-.03 - ro.y) / rd.y : BIG; bool flr = tg > 1e-4 && tg < h.t;
    if (!flr && h.i < 0) { float pk; vec3 k = key(rd, pk); float w = before < 0. ? 1. : before * before / (before * before + pk * pk); L += min(T * (room(rd) + k * w), vec3(12.)); break; }
    vec3 P, n, g; Mat m; m.alpha = 1.; m.metal = 0.; m.coat = 0.; m.coatR = .1; m.glow = m.sheen = vec3(0.); m.sheenR = 1.; vec3 lift;
    if (flr) { P = ro + rd * tg; n = g = vec3(0., 1., 0.); m.base = b > 0 ? cloth(P.xz) : ground; if (b > 0 && dot(P.xz, P.xz) > 6400.) { L += T * m.base * day; break; } m.rough = 1.; lift = P; }
    else {
      vec3 v0 = texelFetch(tT, at(h.i * 3), 0).xyz, e1 = texelFetch(tT, at(h.i * 3 + 1), 0).xyz, e2 = texelFetch(tT, at(h.i * 3 + 2), 0).xyz; uvec4 A = texelFetch(tA, at(h.i * 3), 0), C = texelFetch(tA, at(h.i * 3 + 2), 0); float q0 = 1. - h.b.x - h.b.y;
      vec3 n0 = ox(A.x), n1 = ox(A.y), n2 = ox(A.z), Q = v0 + e1 * h.b.x + e2 * h.b.y; g = normalize(cross(e1, e2)); n = normalize(n0 * q0 + n1 * h.b.x + n2 * h.b.y); vec3 r0 = inn(rd); float side = dot(g, r0) > 0. ? -1. : 1.; g *= side; if (dot(n, g) < 0.) { n = -n; n0 = -n0; n1 = -n1; n2 = -n2; }
      vec3 a = Q - v0, c = Q - v0 - e1, d = Q - v0 - e2; a -= min(0., dot(a, n0)) * n0; c -= min(0., dot(c, n1)) * n1; d -= min(0., dot(d, n2)) * n2; lift = Q + q0 * a + h.b.x * c + h.b.y * d;
      int k = int(A.w >> 24u); vec4 a0 = M(k, 0), a1 = M(k, 1), a2 = M(k, 2), a3 = M(k, 3), a7 = M(k, 4); vec3 tint = rgb8(C.z) * q0 + rgb8(C.w) * h.b.x + rgb8(A.w) * h.b.y;
      m.base = a0.rgb * tint; m.metal = a1.x; m.rough = a1.y; m.coat = a1.z; m.coatR = max(a1.w, .03); m.glow = a2.rgb; vec2 u = uvAt(h.i, h.b);
      if (a3.x >= 0.) m.base *= textureLod(pics, vec3(on(k, 0, u), a3.x), 0.).rgb;
      if (a3.z >= 0.) { vec3 f = textureLod(facts, vec3(on(k, 2, u), a3.z), 0.).rgb; m.rough *= f.g; m.metal *= f.b; }
      if (a3.w >= 0.) m.sheen = M(int(a3.w), 0).rgb;
      if (a3.y >= 0.) { uvec4 U = texelFetch(tA, at(h.i * 3 + 1), 0); vec2 t0 = uintBitsToFloat(U.xy), d1 = uintBitsToFloat(U.zw) - t0, d2 = uintBitsToFloat(C.xy) - t0; float det = d1.x * d2.y - d1.y * d2.x; if (abs(det) > 1e-14) { vec3 tx = (e1 * d2.y - e2 * d1.y) / det, bx = (e2 * d1.x - e1 * d2.x) / det; tx = normalize(tx - n * dot(tx, n)); bx = -normalize(bx - n * dot(bx, n)); vec3 f = textureLod(facts, vec3(on(k, 1, u), a3.y), 0.).rgb * 2. - 1.; f.xy *= a7.xz; n = normalize(tx * f.x + bx * f.y + n * max(f.z, .2)); } }
      if (dot(n, -r0) < .02) n = normalize(n - r0 * (.03 + dot(n, r0)));
      m.rough = clamp(m.rough, .06, 1.); P = outw(Q); lift = outw(lift); n = outw(n); g = outw(g);
    }
    L += T * m.glow; vec3 tx, ty; frameOf(n, tx, ty); vec3 v = vec3(dot(-rd, tx), dot(-rd, ty), dot(-rd, n)); if (v.z < 1e-3) v = normalize(vec3(v.xy, 1e-3));
    { float pk; vec3 l = toKey(pair(b * 3 + 1), pk), k; float p2; if (dot(l, n) > 0. && dot(l, g) > 0.) { float same; k = key(l, same); float pb; vec3 f = bsdf(m, v, vec3(dot(l, tx), dot(l, ty), dot(l, n)), pb); if (dot(f, k) > 0. && !dark(lift + g * 2e-3, l)) L += min(T * f * k * pk / (pk * pk + pb * pb), vec3(10.)); } }
    vec2 w = pair(b * 3 + 2); vec3 l = pick(m, v, w.x, pair(b * 3 + 3)); if (l.z <= 0.) break; float p; vec3 f = bsdf(m, v, l, p); if (p <= 0.) break; T *= f / p; rd = normalize(tx * l.x + ty * l.y + n * l.z); if (dot(rd, g) <= 0.) break; before = p; ro = P + g * 1e-3;
    if (b > 1) { float q = clamp(max(T.r, max(T.g, T.b)), .05, 1.); if (w.y > q) break; T /= q; }
  } return L; }
void main(){ uvec2 q = uvec2(gl_FragCoord.xy); S = q.x * 1973u + q.y * 9277u + uint(frame) * 26699u | 1u; S = rng(); S ^= uint(frame) * 1597334677u; rng(); seed = hash(q.x + q.y * 65536u);
  /* a pixel is a small bell, not a square: smooth edges without steps */
  vec2 r = pair(0), o = sqrt(-2. * log(max(r.x, 1e-6))) * .40 * vec2(cos(6.2831853 * r.y), sin(6.2831853 * r.y)); vec2 u = (gl_FragCoord.xy + clamp(o, -1.4, 1.4)) / size * 2. - 1.;
  vec3 rd = normalize(fw + (rt * u.x * size.x / size.y + up * u.y) * tanHalf); px = vec4(path(eye, rd), 1.); if (any(isnan(px)) || any(isinf(px))) px = vec4(0., 0., 0., 1.); }`;

const FULL = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
export class Tracer {
  constructor(renderer, sky, bounces = 6) {
    this.r = renderer; const u = this.u = {}; for (const k of ['tB', 'tT', 'tM', 'tA', 'pics', 'facts', 'size', 'frame', 'tanHalf', 'eye', 'rt', 'up', 'fw', 'ground', 'day', 'turn']) u[k] = { value: null };
    const ray = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: GLSL(sky, bounces), uniforms: u, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ray); m.frustumCulled = false; this.scene.add(m); this.cam = new THREE.Camera(); this.sky = sky;
  }
  /* light that falls on the open ground, for the brightness of everything */
  daylight() {
    if (this.day) return this.day; const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, depthTest: false, fragmentShader: `precision highp float; out vec4 px; const float PI = 3.14159265; ${this.sky} void main(){ vec3 s = vec3(0.); vec2 o = gl_FragCoord.xy / 8.; for (int i = 0; i < 6000; i++) { vec2 r = fract(o * .125 + vec2(.754877666, .569840296) * float(i)); float a = 2. * PI * r.x, q = sqrt(r.y); vec3 d = vec3(cos(a) * q, sqrt(1. - r.y), sin(a) * q); s += room(d) * PI; float p; vec3 l = toKey(r, p); float z; if (l.y > 0.) s += key(l, z) * l.y / p; } px = vec4(s / 6000., 1.); }` });
    const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); s.children[0].frustumCulled = false; this.r.setRenderTarget(rt); this.r.render(s, this.cam); const b = new Float32Array(256); this.r.readRenderTargetPixels(rt, 0, 0, 8, 8, b); this.r.setRenderTarget(null); rt.dispose();
    const e = [0, 0, 0]; for (let i = 0; i < 64; i++) for (let k = 0; k < 3; k++) e[k] += b[i * 4 + k] / 64; return (this.day = e);
  }
  model(root) {
    for (const k of ['tB', 'tT', 'tM', 'tA', 'pics', 'facts']) if (this.u[k].value) this.u[k].value.dispose();
    root.updateMatrixWorld(true); const pos = [], att = [], mats = [], where = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer), bits = (x) => { f32[0] = x; return u32[0]; };
    root.traverse((o) => {
      if (!o.isMesh || !o.visible) return; const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, n = g.index ? g.index.count : P.count, many = Array.isArray(o.material); nm.getNormalMatrix(o.matrixWorld);
      for (const part of many ? g.groups : [{ start: 0, count: n }]) { const m = many ? o.material[part.materialIndex] : o.material; if (!m || !m.visible) continue;
      let id = where.get(m); if (id === undefined) { where.set(m, id = mats.length); mats.push(m); }
      const rgb = (i) => (C && m.vertexColors ? [C.getX(i), C.getY(i), C.getZ(i)] : [1, 1, 1]).reduce((s, x, k) => s | Math.round(Math.max(0, Math.min(1, x)) * 255) << (8 * k), 0) >>> 0;
      for (let i = part.start; i + 2 < Math.min(n, part.start + part.count); i += 3) { const T = [0, 1, 2].map((k) => (g.index ? g.index.getX(i + k) : i + k)), q = [], w = []; for (const t of T) { v.fromBufferAttribute(P, t).applyMatrix4(o.matrixWorld); pos.push(v.x * CM, v.y * CM, v.z * CM); v.fromBufferAttribute(N, t).applyMatrix3(nm).normalize(); q.push(oct(v.x, v.y, v.z)); w.push(U ? U.getX(t) : 0, U ? U.getY(t) : 0); }
        att.push(q[0], q[1], q[2], (rgb(T[2]) & 0xffffff | id << 24) >>> 0, bits(w[0]), bits(w[1]), bits(w[2]), bits(w[3]), bits(w[4]), bits(w[5]), rgb(T[0]), rgb(T[1])); }
      }
    });
    if (mats.length > 255) throw new Error('more than 255 materials');
    const n = pos.length / 9, { order, nodes } = tree(pos, n), T = new Float32Array(n * 12), A = new Uint32Array(n * 12); this.triangles = n;
    order.forEach((s, i) => { const a = pos.slice(s * 9, s * 9 + 9), m = mats[att[s * 12 + 3] >>> 24]; T.set([a[0], a[1], a[2], m.transparent || m.alphaTest > 0 ? 1 : 0, a[3] - a[0], a[4] - a[1], a[5] - a[2], 0, a[6] - a[0], a[7] - a[1], a[8] - a[2], 0], i * 12); for (let k = 0; k < 12; k++) A[i * 12 + k] = att[s * 12 + k]; });
    this.u.tB.value = texture(nodes, WIDE, nodes.length / 4); this.u.tT.value = texture(T, WIDE, n * 3); this.u.tA.value = texture(A, WIDE, n * 3, true);
    /* materials: twelve cells each; sheen gets a line of its own */
    const S = 1024, colour = [], fact = [], put = (list, t) => { if (!t) return -1; const k = t.source.uuid; let i = list.findIndex((x) => x.k === k); if (i < 0) { i = list.length; list.push({ k, t }); } return i; }, way = (t) => { if (!t) return [1, 0, 0, 1, 0, 0, 0, 0]; t.updateMatrix(); const [a, b, , c, d, , e, f] = t.matrix.elements; return t.flipY ? [a, c, -b, -d, e, 1 - f, 0, 0] : [a, c, b, d, e, f, 0, 0]; };
    const rows = mats.map((m) => { const e = m.emissive ? m.emissive.clone().multiplyScalar(m.emissiveIntensity) : new THREE.Color(0); return [...m.color.toArray(), m.transparent ? m.opacity : 1, m.metalness || 0, m.roughness ?? 1, m.clearcoat || 0, m.clearcoatRoughness || 0, ...e.toArray(), m.alphaTest || 0, put(colour, m.map), put(fact, m.normalMap), put(fact, m.roughnessMap || m.metalnessMap), -1, m.normalMap ? m.normalScale.x : 0, m.sheenRoughness || 1, m.normalMap ? -m.normalScale.y : 0, 0, 0, 0, 0, 0, ...way(m.map), ...way(m.normalMap), ...way(m.roughnessMap || m.metalnessMap)]; });
    mats.forEach((m, i) => { if (m.sheen > 0) { rows[i][15] = rows.length; const c = m.sheenColor.clone().multiplyScalar(m.sheen); rows.push([...c.toArray(), 1, ...new Array(44).fill(0)]); } });
    this.u.tM.value = texture(Float32Array.from(rows.flat()), rows.length * 12, rows.length * 12);
    const stack = (list, srgb) => { const L = Math.max(1, list.length), d = new Uint8Array(S * S * 4 * L).fill(255), c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true }); list.forEach(({ t }, i) => { g.clearRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(t.image, 0, 0, S, S); d.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); }); const x = new THREE.DataArrayTexture(d, S, S, L); x.format = THREE.RGBAFormat; x.type = THREE.UnsignedByteType; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = x.magFilter = THREE.LinearFilter; x.needsUpdate = true; return x; };
    this.u.pics.value = stack(colour, true); this.u.facts.value = stack(fact, false);
  }
  /* camera: { eye, at, lens } in metres and degrees; turn: degrees the sheet is turned; ground: colour, linear */
  picture({ size, camera, turn = 0, samples = 256, ground = [0.6, 0.6, 0.6], from = 0, target = null }) {
    const r = this.r, u = this.u, W = Array.isArray(size) ? size[0] : size, H = Array.isArray(size) ? size[1] : size, e = this.daylight(), eye = new THREE.Vector3(...camera.eye), fw = new THREE.Vector3(...camera.at).sub(eye).normalize(), rt = new THREE.Vector3().crossVectors(fw, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(rt, fw);
    u.size.value = new THREE.Vector2(W, H); u.eye.value = eye.multiplyScalar(CM); u.fw.value = fw; u.rt.value = rt; u.up.value = up; u.tanHalf.value = Math.tan(camera.lens * Math.PI / 360); u.ground.value = new THREE.Vector3(...ground); u.day.value = new THREE.Vector3(...e.map((v) => v / Math.PI)); u.turn.value = new THREE.Vector2(Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180));
    const t = target || new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), auto = r.autoClear; r.setRenderTarget(t); r.setClearColor(0, 0); if (!from) r.clear(); r.autoClear = false;
    for (let i = from; i < from + samples; i++) { u.frame.value = i; r.render(this.scene, this.cam); }
    r.autoClear = auto; return t;
  }
}
