/* From a scene of three.js to the picture on the canvas: soft shadows, dark corners, depth of field, glow round bright things, colour and tone, and seven levels of quality for fast and
   slow graphics cards.

     import { View } from './view.mjs';
     const view = new View(canvas, { exposure: 1.1 }); view.size(width, height);     options: STANDARD, below. It throws where there is no WebGL 2: keep a still picture for that
     await view.prepare(scene, camera);                                              makes everything ready, out of sight
     view.render(scene, camera);                                                     in every frame

   What a View has:
     o                         the options. They can change from shot to shot: view.o.exposure = 1
     o.lens                    depth of field: radius of the lens in metres, for example 0.006. 0 is off
     size(w, h, ratio)         size of the canvas in CSS pixels; its style stays as it is. ratio: pixels for each CSS pixel; left out, the level of quality decides
     focus(point, metres)      what the shot is about, and how much of it is seen. There the shadow is finest, and there the lens is sharp: for a near shot take a point on the surface,
                               not the middle of the thing
     quality(level)            0 is best, 6 is least, see LEVELS
     prepare(scene, camera)    compiles, loads and draws everything once. Without it the first picture holds up the page, on a busy machine for seconds
     ask(scene, camera)        only the first part of prepare(): the browser begins to compile, and nothing waits for it
     quiet, busy               quiet = true (as at the start): nothing moves, so nobody sees when large pieces of this work hold up the graphics card. busy: how many of them it has not finished
     packs.on                  true: steps 1 and 2 draw packs, which is faster. Before that call prepare() once more, after the first picture: then it makes the packs
     renderer                  the WebGLRenderer, for environment maps and the like
     dispose()                 gives back what it holds in the graphics card
   When the browser takes the graphics card away for a while, everything here comes back by itself. An environment map that was made with view.renderer has to be made again, at the event
   webglcontextrestored of the canvas.

   What a thing or a material can say:
     object.userData.away      true: something hides it. It is not drawn, but keeps its shadow. false brings it back. It counts for this thing alone, not for what hangs on it
     object.userData.loose     true: it moves by itself and never goes into a pack. Set it before the thing is drawn for the first time. Other things are taken out when they move
     material.userData.glow    a number: it glows with so many times its colour. Without this number emissive light above 0.5 glows. An InstancedMesh does not glow

   The steps of one frame:
     1  the two shadow maps of the key light (the first directional light with castShadow)
     2  the scene at half size: distance and direction of every surface
     3  what glows, at a quarter of the size, and the soft glow round it
     4  at half size, for every point of a surface: how much of the sky it sees, and how much of the key light. Each pixel looks another way, in a pattern of 4 x 4
     5  the pattern is averaged along each surface, then the small steps that are left are smoothed
     6  only with a lens: the scene at half size, and blurred
     7  the scene itself, straight to the canvas, with the smoothing of the canvas. Each material reads the results of 3, 5 and 6 where they belong: the share of the sky dims only ambient
        light and reflections, the share of the key light dims only the key light. Exposure, colours, tone, vignette, fade and fine noise are the last lines of each material, so nothing
        has to be stored in high precision and copied

   A graphics card needs a tenth of a second and more for each large program that it sees for the first time. So there are few of them: materials that differ only in numbers share one
   (adopt), and the half size picture of step 6 has the format of the canvas, so what is ready for the one is ready for the other.
   Steps 1 and 2 do not draw the things themselves but doubles of them (Packs): what hangs on the same part is one piece there, and in the shadow maps it has fewer triangles.

   Materials work as they are, also with an onBeforeCompile of their own. When two such functions have the same text but do different things, each material needs its own
   customProgramCacheKey. A ShaderMaterial is left alone: it takes LOOK and view.U when it wants the same exposure, tone and fade, see effects.mjs.
   The camera has to be a PerspectiveCamera; setViewOffset works. Leave scene.background empty: what lies behind everything is o.background, or a large ball in the scene.
   Shader names that begin with xl belong to this file. Other modules use some of them: xlLook, xlLeft, xlGrain (effects.mjs), XL_TONE, xlTone, xlGrade (lab.mjs), xlUnit (words.mjs).
   They also use view.U, tPre, W, H, scale and away() (effects.mjs), and level, scale, css, ratio(), take(), gather(), solidOne and gone (player.mjs).
   After an update of three.js: lightsChunk() throws when the lights of three.js have changed. The other texts that patch() looks for are left out without a message when they are missing. */
import * as THREE from '/vendor/three/three.module.min.mjs';

const WARM = 27, SOFT = 28, PRE = 29, CAST = 30;                  /* layers of three.js that this file needs for itself: prepare(), step 6, step 2, step 1. effects.mjs uses 27 too and sets it again in every frame */
const HALF = THREE.HalfFloatType, CH = THREE.ShaderChunk;
const V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4, M4 = THREE.Matrix4;

export const STANDARD = {
  background: 0x010611,       /* the night (xlNight): what lies behind everything, and what everything fades to */
  /* light */
  exposure: 1.0,
  contrast: 1.18, saturation: 1.0, shadows: [1, 1, 1], lights: [1, 1, 1],          /* contrast: a power round 0.18; shadows, lights: tints of the dark and of the bright parts */
  bloom: 0.5,                 /* strength of the glow round bright things, 0 is off */
  vignette: 0.0,              /* 0..1: how much the picture fades into the night in its corners */
  fade: { left: null, right: null, top: null, bottom: null },          /* where the picture fades into the night: [dark until, full from], CSS pixels from that side */
  /* the key light */
  softness: 0.085,            /* how large it looks: tangent of half its angle. 0.0047 is the sun, 0.1 a big soft box */
  throw: 1.1,                 /* metres. A thing that is further away from what it shades counts as this far away: this limits how wide the edge of a shadow gets */
  /* dark corners: places that see little of the sky */
  reach: 0.22,                /* how far a thing darkens its surroundings, metres */
  thickness: 0.08,            /* how deep things are taken to be where their back cannot be seen, metres */
  ambient: 1, fill: 0.8,      /* 0..1: how much a corner takes away from ambient light, and from lights without a shadow */
  /* the lens */
  lens: 0, lensMost: 14,      /* radius of the lens in metres, 0 is off; radius of the widest blur in CSS pixels */
  /* cost */
  most: 3.2e6,                /* pixels of the canvas. It gets more only where one pixel for each CSS pixel needs them */
  slow: 0.0215                /* seconds from picture to picture. When it takes longer, player.mjs (Pace) goes down in quality */
};
/* The levels of quality, 0 is best.
     ratio            most pixels for each CSS pixel
     ways, rings      step 4: how often a point looks at the shadow map: so many ways outwards, and so many times on each of them
     slices, steps    step 4: how often it looks round for dark corners: so many slices, and so many steps to either side. slices 0: no dark corners
     map              pixels along one side of the shadow map for what the shot is about; the second map, for everything, has half as many
     lens             whether o.lens counts
     light            shapes with very many triangles are drawn with fewer
     plain            steps 2 to 6 are left out: only narrow shadows are left. A graphics card that cannot draw into floating point pictures gets this at every level */
const LEVELS = [
  { ratio: 2, ways: 2, rings: 8, slices: 2, steps: 4, map: 2048, lens: true },
  { ratio: 1.4, ways: 2, rings: 8, slices: 2, steps: 4, map: 2048, lens: true },
  { ratio: 1.1, ways: 2, rings: 7, slices: 2, steps: 4, map: 2048, lens: true },
  { ratio: 1, ways: 1, rings: 9, slices: 1, steps: 4, map: 2048, lens: false },
  { ratio: 1, ways: 1, rings: 8, slices: 1, steps: 3, map: 1024, lens: false },
  { ratio: 0.8, ways: 1, rings: 7, slices: 0, steps: 0, map: 1024, lens: false, light: true },
  { ratio: 0.8, ways: 1, rings: 7, slices: 0, steps: 0, map: 1024, lens: false, plain: true, light: true }
];

/* ---------- full screen passes ---------- */
/* Materials that differ only in numbers share one program. Whether a material uses colours at the vertices is such a number (tint). three.js would make two programs of it, so vertexColors reads
   false while this file draws or compiles: inside is true then */
let inside = false;
const THIN = 1e-6;          /* a clear coat that nobody sees: with it the shared program has the place for one */
const PLAIN = { key: 'plain', coat: true };          /* the shared program of all materials of three.js without a shader text of their own */
const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
TRI.boundingSphere = new THREE.Sphere(new V3(), 1e9);
const FLAT = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define PI 3.14159265
#define HPI 1.57079633
#define saturate(x) clamp(x, 0.0, 1.0)
`;
/* One step that calculates every pixel of a picture. frag: its shader, u: its values. draw(r, target): r is the renderer; target null is the canvas */
class Pass {
  constructor(name, frag, uniforms, defines = {}) {
    this.name = name;
    this.u = uniforms;
    this.mat = new THREE.RawShaderMaterial({ name, glslVersion: THREE.GLSL3, uniforms, defines, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position, 1.0); }', fragmentShader: HEAD + frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.mesh = new THREE.Mesh(TRI, this.mat);
    this.mesh.frustumCulled = false;
  }
  draw(r, target) { r.setRenderTarget(target); r.render(this.mesh, FLAT); }
}

/* ---------- pieces of shader used in more than one place ---------- */
/* lin(): from a depth value to metres in front of the camera. ray(): the place that a half size pixel shows, one metre in front of the camera */
const VIEWS = `
uniform vec4 uRay, uSize; uniform vec2 uZ;
float lin(float d) { return uZ.x / (uZ.y - d); }
vec3 ray(vec2 f) { return vec3(f * uRay.xy + uRay.zw, -1.0); }
`;
/* two values for each pixel, in a pattern of 4 x 4: every block has each value once, and both together fill the unit square evenly */
const NOISE = `
vec2 noise16(ivec2 p) {
  int a = p.x ^ p.y, b = p.y;
  int i = ((a & 1) << 3) | ((b & 1) << 2) | (a & 2) | ((b >> 1) & 1);
  int j = (a & 1) | ((b & 1) << 1) | ((a & 2) << 1) | ((b & 2) << 2);
  return (vec2(i, j) + 0.5) / 16.0;
}
`;
/* a direction as two numbers, and back */
const OCT = `
vec2 oct(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); return n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); }
vec3 unoct(vec2 e) { vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.0); n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t); return normalize(n); }
`;

/* ---------- step 4: what each point sees of the sky and of the key light ----------
   Both work in the same way. A slice of the half space, or of the disc of the light, is cut into 32 parts of equal weight, one bit each. What stands in the way strikes out the parts
   that it covers, from its front to its back. So two things behind one another are not counted twice, light finds its way behind thin things, and the inside of a shadow is evenly black.
   Result: share of the sky, share of the key light, width of the edge of the shadow here in metres (-1: nothing in the way), distance in metres (1e4: nothing there) */
const GATHER = VIEWS + NOISE + OCT + `
uniform sampler2D tDepth, tNormal, tShadow, tSmall;
uniform vec4 uAO;          /* reach in metres, the largest share of the height of the picture that it spans, thickness in metres, the distance that the small copy counts from */
uniform vec4 uKey;         /* softness, throw in metres (see STANDARD), depth range of the shadow map in metres, smallest height that counts in metres */
uniform vec4 xlLens;
uniform mat4 uVL;
uniform vec4 uMap[2], uBox[2];
out vec4 o;

float bits(uint v) {
  v = v - ((v >> 1u) & 0x55555555u);
  v = (v & 0x33333333u) + ((v >> 2u) & 0x33333333u);
  v = (v + (v >> 4u)) & 0x0f0f0f0fu;
  return float((v * 0x01010101u) >> 24u);
}
uint span(float a, float b, float jit) {
  int i = int(clamp(a * 32.0 + jit, 0.0, 32.0)), k = int(clamp(b * 32.0 + jit, 0.0, 32.0)) - i;
  return k <= 0 ? 0u : k > 31 ? 0xffffffffu : ((1u << uint(k)) - 1u) << uint(i);
}
#if SLICES > 0
/* the light that comes in between the line of sight and an angle on one side of it (c: its cosine), for a surface that is tipped by g in this slice (cg, sg: cosine and sine of g):
   cos g sin2 + sin g (angle - sin cos). The last bracket is a polynomial of c that is right to 0.012 */
float arc(float c, float cg, float sg) {
  float c2 = c * c;
  return cg * (1.0 - c2) + sg * (HPI - c * (2.0 - c2 * (0.3333 + 0.0959 * c2)));
}
float sky(vec3 p, vec3 n, vec3 v, float px, vec2 nz, int lim) {
  float rp = min(uAO.x / px, uAO.y * uSize.y);
  if (rp < 2.0) return 1.0;
  float away = 0.1 - dot(n, v);
  if (away > 0.0) n = normalize(n + v * away);          /* a smoothed normal can point away from the eye although the surface does not */
  float sum = 0.0, all = 0.0, far = length(p), one = far / -p.z, jit = fract(nz.y * 5.0 + nz.x * 7.0);
  ivec2 top = ivec2(uSize.xy) - 1;
  for (int k = 0; k < SLICES; k++) {
    if (k == lim) break;
    float phi = (float(k) + nz.x) * PI / float(min(lim, SLICES));
    /* the slice: a plane through the eye. In it, t points sideways and v to the eye; a sample r pixels away and z deep lies at (r z e.x, far - z (one - r e.y)) */
    vec2 w = vec2(cos(phi), sin(phi));
    vec3 a = vec3(w * uRay.xy, 0.0);
    float av = dot(a, v), at = sqrt(max(dot(a, a) - av * av, 1e-20));
    vec3 t = (a - v * av) / at;
    float nt = dot(n, t), nv = dot(n, v), len = sqrt(nt * nt + nv * nv), cg = nv / len, sg = nt / len;
    float g = acos(clamp(cg, -1.0, 1.0)) * sign(sg), full = cg + g * sg, mid = 0.5 * (cg + (g - HPI) * sg), per = 0.5 / full;
    uint hit = 0u;
    for (int i = 0; i < STEPS; i++) {
      float q = (float(i) + nz.y) / float(STEPS), r = max(q * q * rp, float(i) + 1.0), th = uAO.z * (1.0 - q * q);
      for (int side = 0; side < 2; side++) {
        float s = side == 0 ? 1.0 : -1.0;
        ivec2 c = ivec2(gl_FragCoord.xy + w * s * r);
        if (c != clamp(c, ivec2(0), top)) continue;
        float z;
        if (r < 20.0) z = lin(texelFetch(tDepth, c, 0).r); else { ivec2 q4 = c >> 2; c = q4 * 4 + 2; z = uAO.w + texelFetch(tSmall, q4, 0).r; }          /* far looks go to the small copy (SMALL), which is faster */
        float o = dot(vec2(c) + 0.5 - gl_FragCoord.xy, w), x = o * z * at, y = far - z * (one - o * av), xx = x * x, h = x * nt + y * nv;
        if (h * h < 0.0009 * (xx + y * y) || h < 0.0) continue;
        float gs = -sg * s, b = y - th, c0 = max(y * inversesqrt(xx + y * y), gs), c1 = max(b * inversesqrt(xx + b * b), gs), sp = s * per;
        float u0 = mid / full + sp * arc(c0, cg, -gs), u1 = mid / full + sp * arc(c1, cg, -gs);
        hit |= span(min(u0, u1), max(u0, u1), jit);
      }
    }
    float wt = len * full;
    sum += wt * (1.0 - bits(hit) / 32.0);
    all += wt;
    jit = fract(jit + 0.5);
  }
  return clamp(sum / max(all, 1e-4), 0.0, 1.0);
}
#endif
/* Looks round the point in the shadow map, along a few ways outwards, in rings that grow evenly from less than a texel to the widest useful one.
   What lies h above the point and r beside it hides the part of the disc of the light at r / h.
   Returns the share of the light that arrives, and the width of the edge here (metres, -1: nothing in the way) */
vec2 key(vec3 p, vec3 n, vec3 flat_, vec2 nz, int lim) {
  vec3 L = (uVL * vec4(p, 1.0)).xyz, nl = mat3(uVL) * flat_;
  float ta = uKey.x, rs = ta * min(uKey.y, L.z);
  if ((mat3(uVL) * n).z >= 0.0 || rs <= 0.0) return vec2(1.0, -1.0);
  vec2 d0 = abs(L.xy - uBox[0].xy);
  int k = max(d0.x, d0.y) + rs * (1.0 + 0.5 * nz.x) < uBox[0].z ? 0 : 1;
  if (k == 1) { d0 = abs(L.xy - uBox[1].xy); if (max(d0.x, d0.y) + rs > uBox[1].z) return vec2(1.0, -1.0); }          /* neither map has anything here that throws a shadow */
  float tx = uBox[k].w, low = saturate((0.06 + nl.z) * 8.0), least = uKey.w + 0.006 * low, r0 = 0.75;
  /* the surface's own plane does not count as something in the way */
  vec2 slope = nl.xy / max(-nl.z, 0.06), at = (L.xy * uMap[k].xy + uMap[k].zw) * vec2(textureSize(tShadow, 0));
  float q = pow(max(rs / tx / r0, 2.0), 1.0 / float(RINGS)), first = r0 * pow(q, nz.y), sq = sqrt(q), sum = 0.0, wide = 0.0, jit = fract(nz.x * 5.0 + nz.y * 3.0);
  ivec2 t0 = ivec2(at);
  float z0 = texelFetch(tShadow, t0, 0).r, h0 = z0 < 1.0 ? L.z - z0 * uKey.z : -1.0;
  uint middle = 0u;
  if (h0 > least && h0 + dot(slope, (vec2(t0) + 0.5 - at) * tx) > least) { float e = first / sq * tx / (h0 * ta); middle = span(0.0, e * e, jit); }
  for (int w = 0; w < WAYS; w++) {
    if (w == lim) break;
    float fi = (float(w) + nz.x) * 2.0 * PI / float(min(lim, WAYS)), r = first;
    vec2 dir = vec2(cos(fi), sin(fi));
    uint hit = middle;
    wide += bits(middle) * h0;
    for (int i = 0; i < RINGS; i++) {
      ivec2 t = ivec2(at + dir * r);
      float z = texelFetch(tShadow, t, 0).r;
      if (z < 1.0) {
        float h = L.z - z * uKey.z;
        if (h > least && h + dot(slope, (vec2(t) + 0.5 - at) * tx) > least) {
          float e = r * tx / (h * ta), e2 = r * tx / (max(h - 0.04, h * 0.3) * ta);
          uint b = span(e * e / q, e2 * e2 * q, jit) & ~hit;
          if (b != 0u) { wide += bits(b) * h; hit |= b; }
        }
      }
      r *= q;
    }
    sum += bits(hit);
  }
  if (sum <= 0.0) return vec2(1.0, -1.0);
  return vec2(1.0 - sum / (32.0 * float(min(lim, WAYS))), ta * wide / sum);
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  float d = texelFetch(tDepth, ip, 0).r;
  if (d >= 1.0) { o = vec4(1.0, 1.0, -1.0, 1e4); return; }
  float z = lin(d);
  vec4 g = texelFetch(tNormal, ip, 0);
  vec3 p = ray(gl_FragCoord.xy) * z, v = normalize(-p), n = unoct(g.xy);
  float px = z * uRay.x;
  vec2 nz = noise16(ip);
  int lim = xlLens.w > 0.0 && abs(xlLens.x * (xlLens.y - 1.0 / z)) > 3.0 ? 1 : 9;          /* the most slices and ways that count: one is enough where the lens blurs the picture */
  o = vec4(1.0, key(p, n, unoct(g.zw), nz, lim), z);
  #if SLICES > 0
    o.x = sky(p + n * px * 0.25, n, v, px, nz, lim);
  #endif
}
`;

/* For step 4: every fourth pixel of the distance in both directions. It counts from the middle of the shot, see away(), so that half precision is fine enough */
const SMALL = VIEWS + `
uniform sampler2D tDepth; uniform vec4 uAO;
out vec4 o;
void main() { o = vec4(lin(texelFetch(tDepth, min(ivec2(gl_FragCoord.xy) * 4 + 2, ivec2(uSize.xy) - 1), 0).r) - uAO.w); }
`;

/* ---------- step 5: the average along each surface ----------
   5 x 5 pixels with half the weight at the rim take every value of the 4 x 4 pattern exactly once. What lies on another surface does not count */
const SMOOTH = VIEWS + OCT + `
uniform sampler2D tIn, tNormal;
out vec4 o;
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), top = ivec2(uSize.xy) - 1;
  vec4 g = texelFetch(tIn, ip, 0);
  if (g.a > 9e3) { o = g; return; }
  vec3 n = unoct(texelFetch(tNormal, ip, 0).rg);
  float D = dot(n, ray(gl_FragCoord.xy)), at = D * g.a, tol = 1.0 / (g.a * uRay.x * 1.5 + 0.0002 * g.a);
  vec2 st = n.xy * uRay.xy, s = vec2(0.0);
  float ws = 0.0, wz = 0.0, sz = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec4 t = texelFetch(tIn, clamp(ip + ivec2(x, y), ivec2(0), top), 0);
    float w = (abs(x) == 2 ? 0.5 : 1.0) * (abs(y) == 2 ? 0.5 : 1.0) * max(0.0, 1.0 - abs((D + dot(st, vec2(x, y))) * t.a - at) * tol);
    s += w * t.xy; ws += w;
    if (t.z >= 0.0) { sz += w * t.z; wz += w; }
  }
  o = vec4(s / ws, wz > 0.0 ? sz / wz : -1.0, g.a);
}
`;
/* The few looks for dark corners leave tiny steps along the outlines of things. The mean of two opposite neighbours leaves an even slope as it is and takes such steps out.
   A pair counts only when both lie on the same surface, so nothing runs over an edge */
const CALM = VIEWS + OCT + `
uniform sampler2D tIn, tNormal;
out vec4 o;
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), top = ivec2(uSize.xy) - 1;
  vec4 g = texelFetch(tIn, ip, 0);
  o = g;
  if (g.a > 9e3 || g.x > 0.985) return;          /* nothing there, or nothing near it */
  vec3 n = unoct(texelFetch(tNormal, ip, 0).rg);
  float D = dot(n, ray(gl_FragCoord.xy)), at = D * g.a, tol = 1.0 / (g.a * uRay.x * 2.0 + 0.0003 * g.a), s = g.x, ws = 1.0;
  vec2 st = n.xy * uRay.xy;
  for (int i = 0; i < 6; i++) {
    ivec2 d = i == 0 ? ivec2(4, 1) : i == 1 ? ivec2(-1, 4) : i == 2 ? ivec2(3, -3) : i == 3 ? ivec2(3, 4) : i == 4 ? ivec2(7, -1) : ivec2(1, 7);
    vec4 a = texelFetch(tIn, clamp(ip + d, ivec2(0), top), 0), b = texelFetch(tIn, clamp(ip - d, ivec2(0), top), 0);
    float e = dot(st, vec2(d)), m = 0.5 * (a.x + b.x), w = max(0.0, 1.0 - abs((D + e) * a.a - at) * tol) * max(0.0, 1.0 - abs((D - e) * b.a - at) * tol) * max(0.0, 1.0 - abs(m - g.x) * 9.0);
    s += w * m; ws += w;
  }
  o.x = s / ws;
}
`;

/* ---------- step 7: what every lit material gets ---------- */
const LIT = `
uniform sampler2D xlG; uniform highp sampler2DShadow xlS;
uniform mat4 xlVL; uniform vec4 xlMap[2], xlBox[2], xlKey, xlRay, xlHalf, xlTune;
float xlAO = 1.0, xlSun = 1.0;
/* the two shares for this very surface, xlAO of the sky and xlSun of the key light, from the four half size pixels round it. Those that lie on another surface do not count */
void xlRead(vec3 p, vec3 n) {
  vec2 f = gl_FragCoord.xy * xlHalf.xy - 0.5;
  ivec2 b = ivec2(floor(f)), top = ivec2(xlHalf.zw) - 1;
  f -= vec2(b);
  vec4 g0 = texelFetch(xlG, clamp(b, ivec2(0), top), 0), g1 = texelFetch(xlG, clamp(b + ivec2(1, 0), ivec2(0), top), 0), g2 = texelFetch(xlG, clamp(b + ivec2(0, 1), ivec2(0), top), 0), g3 = texelFetch(xlG, clamp(b + ivec2(1), ivec2(0), top), 0);
  vec2 sn = n.xy * xlRay.xy;
  float px = -p.z * xlRay.x, tol = 1.0 / (1.6 * px - 0.0003 * p.z), r0 = dot(n, vec3((vec2(b) + 0.5) * xlRay.xy + xlRay.zw, -1.0));
  /* distance of each of the four from the plane of this surface */
  vec4 d = abs((r0 + vec4(0.0, sn.x, sn.y, sn.x + sn.y)) * vec4(g0.a, g1.a, g2.a, g3.a) - dot(n, p)) * tol;
  vec4 w = (vec4(1.0 - f.x, f.x, 1.0 - f.x, f.x) * vec4(1.0 - f.y, 1.0 - f.y, f.y, f.y) + 0.001) * (max(1.0 - d, 0.0) + 0.0005 / (1.0 + d * d)), wz = w * step(0.0, vec4(g0.z, g1.z, g2.z, g3.z));
  float near = min(min(d.x, d.y), min(d.z, d.w)), ws = dot(w, vec4(1.0)), zs = dot(wz, vec4(1.0));
  vec3 s = vec3(g0.xy * w.x + g1.xy * w.y + g2.xy * w.z + g3.xy * w.w, dot(wz, vec4(g0.z, g1.z, g2.z, g3.z)));
  xlAO = s.x / ws;
  #ifndef OPAQUE
    if (near > 1.5) xlAO = 1.0;                                     /* glass: the half size picture shows what is behind it */
  #endif
  if (receiveShadow) {
    float sun = s.y / ws, wide = zs > 0.0 ? s.z / zs : -1.0;
    vec3 L = (xlVL * vec4(p, 1.0)).xyz, nl = mat3(xlVL) * normalize(cross(dFdx(p), dFdy(p)));
    if (near > 1.5) wide = 0.0;                                     /* no half size pixel belongs to this surface */
    /* narrow edges are looked up again at full size, wide ones are taken as they are */
    float k = near > 1.5 ? 0.0 : max(clamp((wide / px - 3.0) * 0.4, 0.0, 1.0), 1.0 - clamp(min(sun, 1.0 - sun) * 20.0 - 0.05, 0.0, 1.0));
    if (wide >= 0.0 && k < 1.0) {
      vec2 d0 = abs(L.xy - xlBox[0].xy);
      int i = max(d0.x, d0.y) + wide < xlBox[0].z ? 0 : 1;
      vec4 m = xlMap[i];
      float tx = xlBox[i].w, r = max(wide, tx * 1.3), sum = 0.0;
      vec2 uv = L.xy * m.xy + m.zw, slope = nl.xy / max(-nl.z, 0.06), dir = vec2(0.25 * r, 0.0);
      float z = L.z - xlKey.w - tx * 0.7 * min(length(slope), 8.0) - 0.006 * saturate((0.06 + nl.z) * 8.0);
      for (int t = 0; t < 8; t++) {
        sum += texture(xlS, vec3(uv + dir * m.xy, min((z + dot(slope, dir)) / xlKey.z, 0.99999)));
        dir = vec2(dir.x * -0.7373688 - dir.y * 0.6754903, dir.x * 0.6754903 + dir.y * -0.7373688) * sqrt((float(t) + 1.5) / (float(t) + 0.5));
      }
      sun = mix(sum / 8.0, sun, k);
    }
    /* where the light only grazes the surface there is next to no light to take away, only facets to be seen */
    xlSun = mix(1.0, sun, smoothstep(0.02, 0.16, -(mat3(xlVL) * n).z));
  }
}
/* lights without a shadow of their own do not reach into corners */
float xlFill(float nol) { return mix(1.0, clamp(max(nol, 0.0) + 2.0 * xlAO * xlAO - 1.0, 0.0, 1.0), xlTune.y); }
/* light that goes to and fro in a corner takes the colour of its walls */
vec3 xlSky(float a, vec3 c) { return max(vec3(a), ((a * (2.0404 * c - 0.3324) - 4.7951 * c + 0.6417) * a + 2.7552 * c + 0.6903) * a); }
`;
/* The lights of three.js, multiplied by these shares. Made once, when the first material is compiled, and then kept. effects.mjs adds its lamp to the same text of three.js, so its build()
   has to come before that */
let LIGHTS = null;
function lightsChunk() {
  if (LIGHTS) return LIGHTS;
  let t = CH.lights_fragment_begin;
  const fill = '\n directLight.color *= xlFill( dot( geometryNormal, directLight.direction ) );';
  const after = (what, add) => { if (!t.includes(what)) throw new Error('view.mjs: three.js changed near ' + what); t = t.replace(what, what + add); };
  after('getPointLightInfo( pointLight, geometryPosition, directLight );', fill);
  after('getSpotLightInfo( spotLight, geometryPosition, directLight );', fill);
  after('getDirectionalLightInfo( directionalLight, directLight );', '\n #if UNROLLED_LOOP_INDEX == 0\n directLight.color *= xlSun;\n #else' + fill + '\n #endif');
  return (LIGHTS = '\n xlRead( - vViewPosition, nonPerturbedNormal );\n' + t);
}
/* takes the place of aomap_fragment of three.js: the share of the sky dims ambient light and reflections */
const AMBIENT = `
  {
    float a = xlAO;
    #ifdef USE_AOMAP
      a *= ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
    #endif
    a = mix( 1.0, a, xlTune.x );
    vec3 sky = xlSky( a, material.diffuseColor );
    reflectedLight.indirectDiffuse *= sky;
    #if defined( USE_SHEEN )
      sheenSpecularIndirect *= sky;
    #endif
    #if defined( STANDARD )
      float nv = saturate( dot( geometryNormal, geometryViewDir ) );
      reflectedLight.indirectSpecular *= computeSpecularOcclusion( nv, a, material.roughness );
      #if defined( USE_CLEARCOAT )
        clearcoatSpecularIndirect *= computeSpecularOcclusion( nv, a, material.clearcoatRoughness );
      #endif
    #endif
  }
`;

/* ---------- from light to display: the last lines of every material and of the background ---------- */
export const LOOK = `
#ifndef XL_TONE
  #define XL_TONE 0          /* another piece of shader finds out with #ifdef whether LOOK is there, see lab.mjs */
#endif
#ifndef saturate
  #define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform sampler2D xlB;
uniform vec4 xlLook;          /* exposure, saturation, contrast, bloom */
uniform vec4 xlUnit;          /* pixels for each CSS pixel, 1 / width, 1 / height, vignette */
uniform vec4 xlFadeX, xlFadeY; uniform vec3 xlDark, xlLight, xlNight;
/* Nothing changes up to 0.7: a surface in full light has the colour that it was given. Above, light is squeezed by its strongest colour, so the hue stays, and very bright light turns
   white slowly, green first: mixed with plain white, blue would turn violet and red would turn pink */
vec3 xlFilm(vec3 c) {
  float p = max(c.r, max(c.g, c.b));
  if (p <= 0.7) return c;
  float q = 1.0 - 0.09 / (p - 0.4);
  return mix(c * q / p, vec3(q), 1.0 - 1.0 / (vec3(0.14, 0.22, 0.14) * (p - q) + 1.0));
}
vec3 xlGrade(vec3 c, float b) {
  if (b * xlLook.w > 0.0) c += texture(xlB, gl_FragCoord.xy * xlUnit.yz).rgb * (b * xlLook.w);
  c *= xlLook.x;
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(y), c, xlLook.y), vec3(0.0));
  if (xlLook.z != 1.0) c = 0.18 * pow(c / 0.18, vec3(xlLook.z));
  return c * mix(xlDark, xlLight, smoothstep(0.0, 0.5, y));
}
vec3 xlTone(vec3 c) { return min(xlFilm(c), vec3(1.0)); }
uniform sampler2D xlSoft; uniform vec4 xlLens; uniform vec2 xlZ;
const float xlThird = 0.35355339;
float xlKeep() { return xlLens.w > 1.5 ? xlThird : 1.0; }
/* noise of one display step, so that dark gradients show no bands. It is the difference of two random numbers: so its strength is the same for every value */
vec4 xlGrain() {
  uvec2 p = uvec2(gl_FragCoord.xy);
  uint h = p.x * 0x9E3779B1u ^ p.y * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  uint k = h * 0x9E3779B1u; k ^= k >> 14; k *= 0x85EBCA77u; k ^= k >> 16;
  return (vec4(h & 255u, (h >> 8) & 255u, (h >> 16) & 255u, h >> 24) - (xlLens.w > 1.5 ? vec4(127.5) : vec4(k & 255u, (k >> 8) & 255u, (k >> 16) & 255u, k >> 24))) / 65025.0;
}
/* The lens. A point z metres away is drawn as a disc with a radius of blur(z) half size pixels; below 0 it lies before the sharp plane.
   xlLens: blur of a point at infinity for a sharp plane one metre away, 1 / distance of the sharp plane, widest blur, and which picture this is: 0 without a lens, 1 with one, 2 the half
   size picture for it.
   With a lens light is mixed first and toned afterwards. It is kept as its square root, which is close to what the display wants. The half size picture has the format of the canvas, eight
   bits: so what the graphics card has made ready for the one serves the other too, where each program would cost another tenth of a second. About a third of the root is stored (xlThird),
   which leaves room for light eight times as bright as white, together with noise of one step that the disc of blur averages out again */
vec4 xlT = vec4(0.0); float xlOff = 0.0;          /* the blurred picture at this fragment, and by how much the fragment itself is out of focus */
vec3 xlShow(vec3 c, float b) { c = xlGrade(c, b); return xlLens.w > 0.0 ? c : xlTone(c); }
vec3 xlEnd(vec3 light) { return sqrt(xlTone(light)); }
/* the blurred picture for a fragment that is itself out of focus by b: of the four half size pixels round it only those count that are so too.
   It gives the colour times the share, and the share */
vec4 xlSoftAt(float b, vec4 fetch, sampler2D depths) {
  ivec2 top = textureSize(xlSoft, 0) - 1, q0 = clamp(ivec2(fetch.xy), ivec2(0), top), q3 = clamp(q0 + 1, ivec2(0), top), q1 = ivec2(q3.x, q0.y), q2 = ivec2(q0.x, q3.y);
  vec4 z = vec4(texelFetch(depths, q0, 0).a, texelFetch(depths, q1, 0).a, texelFetch(depths, q2, 0).a, texelFetch(depths, q3, 0).a), s = clamp(xlLens.x * (xlLens.y - 1.0 / z), -xlLens.z, xlLens.z);
  vec4 w = vec4(1.0 - fetch.z, fetch.z, 1.0 - fetch.z, fetch.z) * vec4(1.0 - fetch.w, 1.0 - fetch.w, fetch.w, fetch.w) + 1e-3, same = max(clamp(min(abs(s), vec4(abs(b))) - 1.0, 0.0, 1.0), clamp(1.5 - abs(s - b), 0.0, 1.0));
  float sure = clamp(dot(w, same) * 10.0, 0.0, 1.0);
  w *= same + 1e-4;
  vec4 t = texelFetch(xlSoft, q0, 0) * w.x + texelFetch(xlSoft, q1, 0) * w.y + texelFetch(xlSoft, q2, 0) * w.z + texelFetch(xlSoft, q3, 0) * w.w;
  return t * (mix(sure, 1.0, clamp(abs(b) - 1.0, 0.0, 1.0)) / dot(w, vec4(1.0)));
}
/* how much of the picture is left here, after fade and vignette: 0 is the night */
float xlLeft() {
  vec2 f = gl_FragCoord.xy, u = f * xlUnit.yz - 0.5;
  float v = smoothstep(xlFadeX.x, xlFadeX.y, f.x) * smoothstep(xlFadeX.z, xlFadeX.w, f.x) * smoothstep(xlFadeY.x, xlFadeY.y, f.y) * smoothstep(xlFadeY.z, xlFadeY.w, f.y);
  float r = dot(u, u) * 2.0;
  return v * (1.0 - xlUnit.w * r * (0.35 + 0.65 * r));
}
`;

/* ---------- step 3: the glow round bright things (bloom) ----------
   DOWN makes it smaller four times, UP adds the sizes up again. BACK: what lies behind everything */
const DOWN = `
uniform sampler2D tIn; uniform vec4 uSize;          /* zw: one texel of the source */
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * uSize.zw, d = uSize.zw;
  o = 0.25 * textureLod(tIn, uv, 0.0) + 0.125 * (textureLod(tIn, uv + d, 0.0) + textureLod(tIn, uv - d, 0.0) + textureLod(tIn, uv + vec2(d.x, -d.y), 0.0) + textureLod(tIn, uv + vec2(-d.x, d.y), 0.0))
    + 0.0625 * (textureLod(tIn, uv + vec2(2.0 * d.x, 0.0), 0.0) + textureLod(tIn, uv - vec2(2.0 * d.x, 0.0), 0.0) + textureLod(tIn, uv + vec2(0.0, 2.0 * d.y), 0.0) + textureLod(tIn, uv - vec2(0.0, 2.0 * d.y), 0.0));
}
`;
const UP = `
uniform sampler2D tIn, tSame; uniform vec4 uSize;          /* zw: one texel of the smaller picture */
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy * 0.5 * uSize.zw, d = uSize.zw;
  vec4 s = 4.0 * textureLod(tIn, uv, 0.0) + 2.0 * (textureLod(tIn, uv + vec2(d.x, 0.0), 0.0) + textureLod(tIn, uv - vec2(d.x, 0.0), 0.0) + textureLod(tIn, uv + vec2(0.0, d.y), 0.0) + textureLod(tIn, uv - vec2(0.0, d.y), 0.0))
    + textureLod(tIn, uv + d, 0.0) + textureLod(tIn, uv - d, 0.0) + textureLod(tIn, uv + vec2(d.x, -d.y), 0.0) + textureLod(tIn, uv + vec2(-d.x, d.y), 0.0);
  o = texelFetch(tSame, ivec2(gl_FragCoord.xy), 0) * 0.38 + s / 16.0 * 0.62;
}
`;
const BACK = `
#define texture2D texture
#define pow2(x) ((x)*(x))
` + LOOK + `
out vec4 o;
void main() {
  if (xlLens.w == 1.0) {
    vec4 t = textureLod(xlSoft, gl_FragCoord.xy * xlUnit.yz, 0.0), g = xlGrain();
    vec3 c = xlEnd(t.rgb / max(t.a, 1e-3));
    o = vec4(mix(xlNight, c, xlLeft()) + g.rgb, 1.0);
    return;
  }
  vec3 c = xlShow(vec3(0.0), 1.0);          /* the night has no light of its own, only the glow of the things before it */
  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  vec4 g = xlGrain();
  o = vec4((xlNight + c * xlLeft()) * xlKeep() + g.rgb, 1.0);
}
`;

/* ---------- step 6: the lens ----------
   The scene is drawn at half size and blurred there, before step 7. Then each material reads the blurred picture for its own fragment. So the outlines of sharp things stay exact, and what is
   fully out of focus is not lit a second time.
   Every point asks its surroundings: whose disc of blur reaches me? What lies nearer than the point covers it by the share of the disc that is there; what lies as far away or further is
   averaged over the point's own disc. So a thing out of focus gets a soft outline, and nothing sharp runs into the blur behind it.
   SPLIT: colour and blur of each point. SPILL and BUSY, at a quarter of that size: where the lens has more to do. LENS: the blur. CLEAN: takes its pattern out */
const SPLIT = VIEWS + `
uniform sampler2D tIn, tDepth, tBusy; uniform vec3 xlNight; uniform vec4 xlLens;
out vec4 o;
float blur(ivec2 q) { return clamp(xlLens.x * (xlLens.y - 1.0 / lin(texelFetch(tDepth, clamp(q, ivec2(0), ivec2(uSize.xy) - 1), 0).r)), -xlLens.z, xlLens.z); }
vec3 light(ivec2 q) { vec4 s = texelFetch(tIn, clamp(q, ivec2(0), ivec2(uSize.xy) - 1), 0); s.rgb = s.rgb / 0.35355339 + (1.0 - s.a) * xlNight; return min(s.rgb * s.rgb, vec3(8.0)); }          /* where the picture is not opaque the night takes part */
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), away = ivec2(0);
  float b = blur(ip), k = saturate(abs(b) - 0.6);
  if (texelFetch(tBusy, ip >> 2, 0).r == 0.0) { o = vec4(light(ip), b); return; }
  vec4 side = vec4(0.0);
  /* four neighbours, four across the corner, four two steps away. What will be blurred is smoothed a little first, or fine bright lines would fall apart into dots */
  for (int i = 0; i < 12; i++) {
    if (i == 4 && k == 0.0 || i == 8 && abs(b) < 3.0) break;
    ivec2 q = i > 3 && i < 8 ? ivec2((i & 1) * 2 - 1, (i & 2) - 1) : ((i & 2) == 0 ? ivec2((i & 1) * 2 - 1, 0) : ivec2(0, (i & 1) * 2 - 1)) * (i < 4 ? 1 : 2);
    float n = blur(ip + q);
    if (i < 4 && n < b - 1.0) away -= q;          /* right beside something nearer the colour is taken from the other side: the pixel there is partly of the nearer thing's colour */
    else if (abs(n - b) < 0.7) side += vec4(light(ip + q), 1.0) * (i < 4 ? 0.75 : i < 8 ? 0.6 : 0.45);
  }
  o = vec4((light(ip + away) + side.rgb * k) / (1.0 + side.a * k), b);
}
`;
/* red: how far things before the sharp plane spill over here. Green: 1 when something near is out of focus by less than two and a half pixels. Blue: the widest of the narrow discs that
   reach here */
const SPILL = VIEWS + `
uniform sampler2D tIn; uniform vec4 xlLens;
out vec4 o;
void main() {
  ivec2 a = ivec2(gl_FragCoord.xy);
  vec3 m = vec3(0.0);
  #ifdef FIRST
    for (int i = 0; i < 16; i++) {
      float b = xlLens.x * (xlLens.y - (uZ.y - texelFetch(tIn, min(a * 4 + ivec2(i & 3, i >> 2), ivec2(uSize.xy) - 1), 0).r) / uZ.x), w = abs(b);
      m = max(m, vec3(min(-b, xlLens.z), w > 0.4 && w < 2.4 ? 1.0 : 0.0, w > 1.4 && w < 6.5 ? w : 0.0));
    }
  #else
    ivec2 top = textureSize(tIn, 0) - 1;
    for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) {
      vec3 s = texelFetch(tIn, clamp(a + ivec2(x, y), ivec2(0), top), 0).rgb;
      float away = (length(vec2(x, y)) - 1.5) * 4.0;
      if (away < s.r) m.r = max(m.r, s.r);
      if (max(abs(x), abs(y)) < 2) m.g = max(m.g, s.g);
      if (away < s.b + 1.0) m.b = max(m.b, s.b);
    }
  #endif
  o = vec4(m, 0.0);
}
`;
/* Is there anything to be seen within reach of a disc? Where there is nothing, and that is most of a picture, a few looks give the same result. It asks the colours and not the depth:
   glass has none */
const BUSY = VIEWS + `
uniform sampler2D tIn; uniform vec3 xlNight; uniform vec4 xlLens;
out vec4 o;
void main() {
  ivec2 a = ivec2(gl_FragCoord.xy);
  #ifdef FIRST
    ivec2 top = ivec2(uSize.xy) - 1;
    vec3 lo = vec3(9.0), hi = vec3(-9.0);
    for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) { vec4 s = texelFetch(tIn, min(a * 4 + ivec2(x, y), top), 0); s.rgb = s.rgb / 0.35355339 + (1.0 - s.a) * xlNight; lo = min(lo, s.rgb); hi = max(hi, s.rgb); }
    hi -= lo;
    o = vec4(step(0.014, max(hi.r, max(hi.g, hi.b))));          /* three and a half display steps */
  #else
    ivec2 top = textureSize(tIn, 0) - 1;
    o = vec4(0.0);
    for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) if (float(max(abs(x), abs(y)) - 1) * 4.0 < xlLens.z + 1.5) o = max(o, texelFetch(tIn, clamp(a + ivec2(x, y), ivec2(0), top), 0));
  #endif
}
`;
const DISCS = `
/* a disc of blur with a soft rim, and its sum */
float disc(float r, float b) { float x = r / (b + 0.5); return saturate(b - r + 0.75) * max(1.0 - 0.45 * x * x, 0.0); }
float whole(float b) { return 2.475 * (b + 0.27) * (b + 0.27) + 0.127; }
/* how much of a point is taken from the blurred picture: next to nothing changes below half a pixel */
float share(float b) { return smoothstep(0.4, 1.6, abs(b)); }
/* does something lie before a point with this blur? A surface that slopes away does not lie before itself */
float before(float d, float own) { return saturate((d - 0.4 - 0.15 * own) / (1.0 + 0.1 * own)); }
`;
const LENS = VIEWS + DISCS + `
uniform sampler2D tIn, tSpill, tBusy; uniform float uSpill;
out vec4 o;
/* 9 n points of a sunflower: each of 3 x 3 neighbours takes every ninth of them */
vec2 look(int i, int part, float n) { float m = float(i * 9 + part), t = m * 2.39996323; return vec2(cos(t), sin(t)) * sqrt((m + 0.5) / (9.0 * n)); }
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), top = ivec2(uSize.xy) - 1;
  vec4 me = texelFetch(tIn, ip, 0);
  float own = abs(me.a), R = own;
  if (uSpill > 0.5) R = max(R, textureLod(tSpill, gl_FragCoord.xy * uSize.zw, 0.0).r);
  if (R < 0.3) { o = vec4(0.0, 0.0, 0.0, -1.0); return; }
  R += 0.5;
  bool busy = texelFetch(tBusy, ip >> 2, 0).r > 0.0;
  int part = (ip.x % 3) * 3 + (ip.y % 3), looks = busy ? LOOKS : 8;
  float n = float(looks), area = PI * R * R / n, few = step(5.0, R);
  vec4 front = vec4(0.0), rest = vec4(me.rgb, 1.0) * area * 0.5;
  for (int i = 0; i < looks; i++) {
    vec2 d = look(i, part, n) * R;
    vec4 s = texelFetch(tIn, clamp(ivec2(gl_FragCoord.xy + d), ivec2(0), top), 0);
    float r = length(d), b = abs(s.a), f = before(me.a - s.a, own);
    front += vec4(s.rgb, 1.0) * (area * f * smoothstep(1.4, 2.4, b) * mix(1.0, smoothstep(4.5, 6.5, b), few) * disc(r, b) / whole(b));
    rest += vec4(s.rgb, 1.0) * (area * (1.0 - f) * disc(r, own));
  }
  /* a wide disc has too few looks near its middle for the narrow discs of things that are only a little out of focus: where there are such things they get looks of their own,
     no further out than those discs reach and closer together inwards */
  float narrow = busy && few > 0.0 ? texelFetch(tSpill, ip >> 2, 0).b : 0.0, out_ = narrow + 1.25;
  if (narrow > 0.0) for (int i = 0; i < FEW; i++) {
    float m = float(i * 9 + part), t = m * 2.39996323, r = out_ * (m + 0.5) / (9.0 * float(FEW));
    vec4 s = texelFetch(tIn, clamp(ivec2(gl_FragCoord.xy + vec2(cos(t), sin(t)) * r), ivec2(0), top), 0);
    float b = abs(s.a), f = before(me.a - s.a, own) * smoothstep(1.4, 2.4, b) * (1.0 - smoothstep(4.5, 6.5, b));
    front += vec4(s.rgb, 1.0) * (2.0 * PI * r * out_ / float(FEW) * f * disc(r, b) / whole(b));
  }
  float a = min(front.a, 1.0), k = share(own) * (1.0 - a);
  o = vec4(front.rgb * (a / max(front.a, 1e-4)) + rest.rgb / rest.a * k, a + k);
}
`;
/* 3 x 3 pixels take every value of the pattern of LENS once. Things in front that are out of focus by less than two pixels are added here, from all 25 neighbours: so they show no
   pattern */
const CLEAN = VIEWS + DISCS + `
uniform sampler2D tIn, tBlur, tSpill;
out vec4 o;
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), top = ivec2(uSize.xy) - 1;
  float b0 = texelFetch(tBlur, ip, 0).a, own = abs(b0), far = own < 0.4 ? 9.0 : own * 1.3 + 0.8, ws = 0.0;
  vec4 s = vec4(0.0), front = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = clamp(ip + ivec2(x, y), ivec2(0), top);
    vec4 t = texelFetch(tIn, q, 0);
    float b = texelFetch(tBlur, q, 0).a, w = saturate(far - length(vec2(x, y))) * max(saturate(min(own, abs(b)) - 1.0), saturate(1.5 - abs(b - b0)));
    s += vec4(t.rgb, max(t.a, 0.0)) * w; ws += w;
  }
  o = s / ws;
  if (texelFetch(tSpill, ip >> 2, 0).g == 0.0) return;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec4 g = texelFetch(tBlur, clamp(ip + ivec2(x, y), ivec2(0), top), 0);
    float b = abs(g.a);
    front += vec4(g.rgb, 1.0) * (share(b) * (1.0 - smoothstep(1.4, 2.4, b)) * before(b0 - g.a, own) * disc(length(vec2(x, y)), b) / whole(b));
  }
  float a = min(front.a, 1.0);
  o = vec4(front.rgb * (a / max(front.a, 1e-4)), a) + o * (1.0 - a);
}
`;

/* ---------- packs: doubles for the two steps that need only the shape of things, the shadow maps and the half size picture of depth ----------
   Things that hang on the same part (the same parent) and do not move against each other are drawn there in one go: a pack. It is made when the same things are seen together for the first
   time. What turns out to move by itself, or to change its shape, is left out from then on and drawn alone. The shadow maps get shapes with fewer triangles: vertices that lie close
   together become one of them, so every vertex that is left still lies on the surface. The picture of depth keeps all triangles: where the lens blurs an edge, this edge has to lie at the
   same place in both pictures */
/* the part of a shape that is drawn: where it begins in the list of its triangles, and how long it is */
const FULL = (g) => { const n = g.index ? g.index.count : g.attributes.position.count, a = g.drawRange.start; return [a, Math.min(n, a + g.drawRange.count) - a]; };
/* A new list of triangles for the vertices of g, with fewer of them; a small shape keeps its own. s: how far the new shape can lie from the old one. c0: the smallest cell in which vertices
   become one; the cells are up to 32 times as large where the surface is flat. Both in metres, see FINE. more: gives light() what it needs, or null for a small shape.
   Vertices at the same place are one to begin with. How far a vertex can move along the surface follows from how round the surface is there: not at all on an edge, a little on a small
   rounding, far where it is flat, and never up or down by more than s. Vertices that look different ways are never put together, so thin plates keep both sides. Neither are vertices at
   different heights: what lies flat on something else stays above it */
function thin(g, [s, c0], more) {
  const p = g.attributes.position, n = p.count, [from, count] = FULL(g), I = new Uint32Array(count), J = g.index && g.index.array; for (let i = 0; i < count; i++) I[i] = J ? J[from + i] : from + i;
  if (count < (more ? BIG : 1200)) return more ? null : I;
  const P = !p.isInterleavedBufferAttribute && p.itemSize === 3 && p.array instanceof Float32Array ? p.array : new Float32Array(n * 3); if (P !== p.array) for (let i = 0; i < n; i++) { P[3 * i] = p.getX(i); P[3 * i + 1] = p.getY(i); P[3 * i + 2] = p.getZ(i); }
  const bits = Math.ceil(Math.log2(n * 2 + 2)), M = (1 << bits) - 1, slot = new Int32Array(M + 1), key = new Int32Array(n * 4), w = new Int32Array(n), one = new Int32Array(n);
  const find = (k, a, x, y, z, make) => { let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(a, 50331653)) & M, c; for (; (c = slot[h] - 1) >= 0; h = h + 1 & M) { const o = c * 4; if (key[o] === x && key[o + 1] === y && key[o + 2] === z && key[o + 3] === a) return c; } slot[h] = k + 1; const o = k * 4; key[o] = x; key[o + 1] = y; key[o + 2] = z; key[o + 3] = a; return k; };
  let m = 0; for (let i = 0; i < n; i++) { const c = find(m, 0, Math.round(P[3 * i] * 5e4), Math.round(P[3 * i + 1] * 5e4), Math.round(P[3 * i + 2] * 5e4)); if (c === m) one[m++] = i; w[i] = c; }
  /* two vertices at one place can fall on both sides of a border of these cells, and a seam would open: so there is a second look with the cells moved by half */
  const to = new Int32Array(m); slot.fill(0); for (let k = 0; k < m; k++) { const o = one[k] * 3, c = find(k, 0, Math.floor(P[o] * 5e4), Math.floor(P[o + 1] * 5e4), Math.floor(P[o + 2] * 5e4)); to[k] = c === k ? k : to[c]; } for (let i = 0; i < n; i++) w[i] = to[w[i]];
  const N = new Float32Array(m * 3), F = new Float32Array(count), E = new Float32Array(m).fill(1e9), D = new Float32Array(m).fill(1);
  for (let i = 0; i < count; i += 3) {
    const A = w[I[i]], B = w[I[i + 1]], C = w[I[i + 2]], a = one[A] * 3, b = one[B] * 3, c = one[C] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z), e = Math.min(ux * ux + uy * uy + uz * uz || 1e9, vx * vx + vy * vy + vz * vz || 1e9, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2 || 1e9); if (l > 0) { x /= l; y /= l; z /= l; }
    F[i] = x; F[i + 1] = y; F[i + 2] = z; for (const k of [A, B, C]) { N[3 * k] += x * l; N[3 * k + 1] += y * l; N[3 * k + 2] += z * l; if (e < E[k]) E[k] = e; }
  }
  for (let k = 0; k < m; k++) { const l = Math.hypot(N[3 * k], N[3 * k + 1], N[3 * k + 2]) || 1; N[3 * k] /= l; N[3 * k + 1] /= l; N[3 * k + 2] /= l; }
  for (let i = 0; i < count; i++) { const k = w[I[i]], f = i - i % 3, d = N[3 * k] * F[f] + N[3 * k + 1] * F[f + 1] + N[3 * k + 2] * F[f + 2]; if (d < D[k] && (F[f] || F[f + 1] || F[f + 2])) D[k] = d; }
  slot.fill(0); const at = new Int32Array(m), mid = new Float64Array(m * 4); let q = 0;
  for (let k = 0; k < m; k++) {
    if (to[k] !== k) continue;
    const t = Math.acos(Math.max(-1, Math.min(1, D[k]))), c = t > 0.42 ? 0 : Math.sqrt(8 * s * Math.sqrt(E[k]) / Math.max(t * 2, 1e-3)), L = Math.max(0, Math.min(5, Math.round(Math.log2(Math.max(c, 1e-9) / c0)))), r = 1 / (c0 * (1 << L)), f = 1 / Math.min(c0, 2 * s), o = one[k] * 3, ax = Math.abs(N[3 * k]), ay = Math.abs(N[3 * k + 1]), az = Math.abs(N[3 * k + 2]), side = ax > ay && ax > az ? (N[3 * k] > 0 ? 1 : 2) : ay > az ? (N[3 * k + 1] > 0 ? 3 : 4) : N[3 * k + 2] > 0 ? 5 : 6;
    const j = c === 0 ? q : find(q, L * 8 + side, Math.floor(P[o] * (side < 3 ? f : r)), Math.floor(P[o + 1] * (side > 2 && side < 5 ? f : r)), Math.floor(P[o + 2] * (side > 4 ? f : r))); if (j === q) q++; at[k] = j; mid[4 * j] += P[o]; mid[4 * j + 1] += P[o + 1]; mid[4 * j + 2] += P[o + 2]; mid[4 * j + 3]++;
  }
  const near = new Float64Array(q).fill(1e9), best = new Int32Array(q);
  for (let k = 0; k < m; k++) { if (to[k] !== k) continue; const j = at[k], o = one[k] * 3, u = 1 / mid[4 * j + 3], x = P[o] - mid[4 * j] * u, y = P[o + 1] - mid[4 * j + 1] * u, z = P[o + 2] - mid[4 * j + 2] * u, d = x * x + y * y + z * z; if (d < near[j]) { near[j] = d; best[j] = one[k]; } }
  /* a triangle that has turned over lies on its neighbours and would show its back: it goes */
  const keeps = (i, a, b, c) => {
    if (a === b || b === c || c === a) return false; const o = best[a] * 3, p = best[b] * 3, q = best[c] * 3, ux = P[p] - P[o], uy = P[p + 1] - P[o + 1], uz = P[p + 2] - P[o + 2], vx = P[q] - P[o], vy = P[q + 1] - P[o + 1], vz = P[q + 2] - P[o + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    return x * F[i] + y * F[i + 1] + z * F[i + 2] > 0.3 * Math.sqrt(x * x + y * y + z * z);
  };
  if (more) { const all = new Int32Array(n); for (let i = 0; i < n; i++) all[i] = at[w[i]]; return { I, P, all, best, keeps }; }
  let k = 0; for (let i = 0; i < count; i += 3) { const a = at[w[I[i]]], b = at[w[I[i + 1]]], c = at[w[I[i + 2]]]; if (keeps(i, a, b, c)) { I[k++] = best[a]; I[k++] = best[b]; I[k++] = best[c]; } }
  return I.slice(0, k);
}
/* FINE: s and c0 of thin(), for the near shadow map, for the one of everything, and for light(). BIG: light() is worth it for shapes from this size on, LOT: so much goes into one job of
   jobs(). Both count three for each triangle */
const FINE = [[1e-4, 7e-4], [8e-4, 2.4e-3], [1.2e-4, 8e-4]], BIG = 12000, LOT = 16000;
/* The same for step 7: every vertex keeps its own normal and its own texture coordinates, so edges stay edges. It gives a new shape, or null when it is not worth it */
function light(g, fine) {
  const t = thin(g, fine, true); if (!t) return null;
  const { I, P, all, best, keeps } = t, N = g.attributes.normal, T = g.attributes.uv, of = new Map(), from = [], far = [], X = [];
  const corner = (v) => { const c = all[v], key = ((((c * 7 + Math.round(N.getX(v) * 3) + 3) * 7 + Math.round(N.getY(v) * 3) + 3) * 7 + Math.round(N.getZ(v) * 3) + 3) * 64 + (T ? (Math.round(T.getX(v) * 7) & 7) * 8 + (Math.round(T.getY(v) * 7) & 7) : 0)); let k = of.get(key); const b = best[c] * 3, d = (P[3 * v] - P[b]) ** 2 + (P[3 * v + 1] - P[b + 1]) ** 2 + (P[3 * v + 2] - P[b + 2]) ** 2; if (k === undefined) { of.set(key, k = from.length); from.push(v); far.push(d); } else if (d < far[k]) { far[k] = d; from[k] = v; } return k; };
  for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (keeps(i, all[a], all[b], all[c])) X.push(corner(a), corner(b), corner(c)); }
  if (X.length > I.length * 0.8) return null;          /* too little is saved */
  const r = new THREE.BufferGeometry();
  for (const [name, A] of Object.entries(g.attributes)) { const z = A.itemSize, out = new A.array.constructor(from.length * z), S = A.array; for (let i = 0; i < from.length; i++) { const v = name === 'position' ? best[all[from[i]]] : from[i]; for (let c = 0; c < z; c++) out[i * z + c] = S[v * z + c]; } r.setAttribute(name, new THREE.BufferAttribute(out, z, A.normalized)); }
  r.setIndex(new THREE.BufferAttribute(from.length > 65535 ? new Uint32Array(X) : new Uint16Array(X), 1)); r.boundingSphere = g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere); r.boundingBox = g.boundingBox; return r;
}
class Packs {
  constructor(pre, solid) {
    this.pre = pre; this.solid = solid; this.deep = true; this.on = false;          /* on: packs and shapes with fewer triangles are made when they are missing. Until then such things are drawn as they are, so the first picture does not wait */
    this.of = new WeakMap(); this.thin = [new WeakMap(), new WeakMap()]; this.lit = new WeakMap(); this.groups = new Map(); this.frame = 0; this.last = -1; this.open = [];
    this.some = 3;          /* a pack has three doubles: for the picture of depth and for the two shadow maps. jobs() makes them one after the other: so many of them are wanted now */
    const scene = () => { const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; s.matrixAutoUpdate = false; return s; };
    this.flat = scene(); this.cast = [scene(), scene()];
  }
  /* in every frame: begin(), add() for each thing, end(). Then flat holds what step 2 draws, cast[0] and cast[1] what goes into the two shadow maps. deep: step 2 is drawn too */
  begin(deep) { this.deep = deep; this.frame++; this.open.length = 0; this.flat.children.length = 0; for (const c of this.cast) c.children.length = 0; }
  /* one solid thing that this picture shows. alone: it is never packed. bends: its vertices change, so it also keeps all its triangles */
  add(o) {
    const g = o.geometry, p = g.attributes.position; let k = this.of.get(o);
    if (!k) this.of.set(o, k = { o, g, v: p.version, m: Float64Array.from(o.matrix.elements), alone: !o.parent || !o.frustumCulled || o.userData.loose === true, bends: false, pre: null, cast: [null, null] });
    else if (!k.alone) { let same = k.g === g && k.v === p.version; const e = o.matrix.elements, m = k.m; for (let i = 0; same && i < 16; i++) same = e[i] === m[i]; if (!same) { k.alone = true; const u = this.groups.get(o.parent); if (u) { for (const q of u.kinds) if (q.list.includes(k)) this.drop(q); u.kinds = u.kinds.filter((q) => !q.list.includes(k)); } } }
    if (k.g === g && k.v !== p.version) k.bends = true;
    if (k.alone) { this.single(k); return; }
    let u = this.groups.get(o.parent);
    if (!u) this.groups.set(o.parent, u = { parent: o.parent, frame: 0, now: [], kinds: [] });
    if (u.frame !== this.frame) { u.frame = this.frame; u.now.length = 0; this.open.push(u); }
    u.now.push(k);
  }
  twin(g, m, world) { const t = new THREE.Mesh(g, m); t.matrixAutoUpdate = false; t.matrixWorldAutoUpdate = false; t.matrixWorld = world; return t; }
  single(k) {
    const o = k.o, g = o.geometry;
    if (this.deep) { if (!k.pre) k.pre = this.twin(g, this.pre, o.matrixWorld); k.pre.geometry = g; k.pre.frustumCulled = o.frustumCulled; this.flat.children.push(k.pre); }
    if (o.castShadow) for (let i = 0; i < 2; i++) { const t = k.cast[i] || (k.cast[i] = this.twin(g, this.solid, o.matrixWorld)); t.geometry = k.bends || !this.whole(g) || !this.on && !this.thin[i].has(g) ? g : this.less(g, i); t.frustumCulled = o.frustumCulled; this.cast[i].children.push(t); }
  }
  /* A shape with fewer triangles for the lower levels of quality (light in LEVELS); null when it is small or changes. At most one new one is made in a frame, so
     that none waits long */
  lighter(o) {
    const g = o.geometry, k = this.of.get(o); if (!this.on || !k || k.bends || !this.whole(g) || g.groups.length || !g.attributes.normal) return null;
    let t = this.lit.get(g);
    if (t === undefined) {
      const small = FULL(g)[1] < BIG || Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute); if (!small) { if (this.last === this.frame) return null; this.last = this.frame; }
      this.lit.set(g, t = small ? null : light(g, FINE[2]));
    }
    return t;
  }
  whole(g) { return g.drawRange.start === 0 && g.drawRange.count === Infinity; }
  less(g, i) {
    let t = this.thin[i].get(g);
    if (!t) { t = new THREE.BufferGeometry(); t.setAttribute('position', g.attributes.position); t.setIndex(new THREE.BufferAttribute(thin(g, FINE[i]), 1)); t.boundingSphere = g.boundingSphere; this.thin[i].set(g, t); }
    return t;
  }
  end() {
    for (const u of this.open) {
      const now = u.now;
      if (now.length < 2 || !this.on && !u.kinds.length) { for (const k of now) this.single(k); continue; }
      let q = null;
      for (const c of u.kinds) { let same = c.list.length === now.length; for (let i = 0; same && i < now.length; i++) { const k = now[i], d = k.o.geometry.drawRange; same = c.list[i] === k && c.from[i] === d.start && c.count[i] === d.count && c.casts[i] === k.o.castShadow; } if (same) { q = c; break; } }
      if (!q) { q = this.make(u, now); if (u.kinds.length > 11) this.drop(u.kinds.shift()); u.kinds.push(q); }
      if (this.deep) this.flat.children.push(q.flat);
      if (q.cast) for (let i = 0; i < 2 && i < this.some - 1; i++) this.cast[i].children.push(q.cast[i] || (q.cast[i] = q.shade(i)));
    }
  }
  drop(q) { q.flat.geometry.dispose(); if (q.cast) for (const c of q.cast) if (c) c.geometry.dispose(); }
  make(u, now) {
    const world = u.parent.matrixWorld, list = now.slice(), casts = list.filter((k) => k.o.castShadow);
    const join = (list, few, grade) => {
      let nv = 0, ni = 0; const parts = list.map((k) => { const g = k.o.geometry, n = g.attributes.position.count, [from, count] = FULL(g), I = few ? (this.whole(g) ? this.less(g, grade).index.array : thin(g, FINE[grade])) : null, used = few ? new Int32Array(n).fill(-1) : null; let m = n; if (few) { m = 0; for (let i = 0; i < I.length; i++) if (used[I[i]] < 0) used[I[i]] = m++; } const r = { k, g, n, from, count: few ? I.length : count, I, used, m }; nv += m; ni += r.count; return r; });
      const P = new Float32Array(nv * 3), N = few ? null : new Int16Array(nv * 4), X = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new V3(), nm = new THREE.Matrix3(); let ov = 0, oi = 0;
      for (const { k, g, n, from, count, I, used, m } of parts) {
        const M = k.o.matrix, e = M.elements, flip = M.determinant() < 0, p = g.attributes.position, q = g.attributes.normal; nm.getNormalMatrix(M);
        for (let i = 0; i < n; i++) {
          const j = few ? used[i] : i; if (j < 0) continue; const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = (ov + j) * 3;
          P[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          if (N && q) { v.set(q.getX(i), q.getY(i), q.getZ(i)).applyMatrix3(nm).normalize(); const b = (ov + j) * 4; N[b] = Math.round(v.x * 32767); N[b + 1] = Math.round(v.y * 32767); N[b + 2] = Math.round(v.z * 32767); }
        }
        const S = few ? null : g.index && g.index.array;
        for (let i = 0; i < count; i++) { const t = flip ? i - i % 3 + (3 - i % 3) % 3 : i, w = few ? used[I[t]] : S ? S[from + t] : from + t; X[oi + i] = ov + w; }
        ov += m; oi += count;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); if (N) g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setIndex(new THREE.BufferAttribute(X, 1)); g.computeBoundingSphere(); return g;
    };
    return { list, from: list.map((k) => k.o.geometry.drawRange.start), count: list.map((k) => k.o.geometry.drawRange.count), casts: list.map((k) => k.o.castShadow), flat: this.twin(join(list, false), this.pre, world), cast: casts.length ? [null, null] : null, shade: (i) => this.twin(join(casts, true, i), this.solid, world) };
  }
  /* Makes the packs of everything below root ahead, also of what is not seen: a list of small jobs, each worth a few milliseconds. draw: a function that draws a scene where nobody sees it,
     so that its shapes are loaded onto the graphics card. skip: a Set of things that are left out */
  jobs(root, draw, skip) {
    const parts = new Map(), walk = (o, f) => { if (skip.has(o)) return; f(o); for (const c of o.children) walk(c, f); };
    walk(root, (o) => { const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || m.transparent || !m.depthWrite || m.side === THREE.BackSide || !o.visible || !o.parent || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.morphTargetInfluences) return; if (!parts.has(o.parent)) parts.set(o.parent, []); parts.get(o.parent).push(o); });
    const jobs = [], job = (fn) => { const f = () => { const on = this.on; this.on = true; try { fn(); } finally { this.on = on; this.some = 3; } }; jobs.push(f); }, size = (o) => FULL(o.geometry)[1], all = (list) => list.reduce((n, o) => n + size(o), 0);
    const lots = (list, size) => { const r = []; let n = 1e9; for (const q of list) { if ((n += size(q)) > LOT) { r.push([]); n = size(q); } r[r.length - 1].push(q); } return r; };
    const lists = [...parts.values()], shapes = new Map(); for (const list of lists) for (const o of list) if (o.castShadow && size(o) >= 1200 && this.whole(o.geometry) && !this.thin[1].has(o.geometry)) shapes.set(o.geometry, o);
    for (const lot of lots([...shapes.values()], size)) for (let i = 0; i < 2; i++) job(() => { for (const o of lot) this.less(o.geometry, i); });
    const put = (list) => { this.begin(true); for (const o of list) this.add(o); this.end(); };
    for (const lot of lots(lists.filter((l) => all(l) <= LOT), all)) job(() => { put(lot.flat()); for (const s of [this.flat, ...this.cast]) draw(s); });
    for (const list of lists) if (all(list) > LOT) for (let i = 0; i < 3; i++) job(() => { this.some = i + 1; put(list); draw(i ? this.cast[i - 1] : this.flat); });
    return jobs;
  }
  dispose() { for (const u of this.groups.values()) for (const q of u.kinds) this.drop(q); this.groups.clear(); }
}

/* three.js asks the browser to call back when a geometry or a texture has been collected. When such a call comes, Chrome throws away a page that it has kept for the way back, and the visitor waits for the
   film again. So nobody is called: the film gives back everything by hand */
const calm = (o) => { const F = globalThis.FinalizationRegistry; globalThis.FinalizationRegistry = class { register() {} unregister() {} }; try { return new THREE.WebGLRenderer(o); } finally { globalThis.FinalizationRegistry = F; } };

export class View {
  constructor(canvas, o = {}) {
    this.o = Object.assign({}, STANDARD, o);
    const r = this.renderer = calm({ canvas, antialias: true, depth: true, stencil: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = false;          /* step 1 draws the shadow maps */
    r.toneMapping = THREE.NoToneMapping;          /* the tone is in LOOK */
    r.info.autoReset = false;
    r.debug.checkShaderErrors = false;          /* asking for errors makes the browser wait for its compiler. Set it to true while you write a shader, or its mistakes stay silent */
    r.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);          /* what is near comes first, so what it hides is not calculated: a graphics card without tiles shades up to a third fewer pixels */
    r.setPixelRatio(1);
    r.setClearColor(0x000000, 0);
    this.canvas = canvas;
    this.seen = new WeakMap();
    this.focusAt = new V3(); this.span = 0;
    this.W = this.H = 0;
    this.smooth = r.getContext().getParameter(r.getContext().SAMPLES);          /* samples for each pixel of the canvas */
    this.floats = !!(r.getContext().getExtension('EXT_color_buffer_float') || r.getContext().getExtension('EXT_color_buffer_half_float'));
    this.level = 0; this.q = this.take(0);
    this.shown = null; this.gone = false;          /* scene and camera of the last picture; true after dispose() */
    /* near: the passes of step 6. The others are for prepare(). jobs: what is still to be done, known: signs of what is ready, syncs: large pieces that the graphics card has not finished,
       quiet: nothing moves in the picture */
    this.near = {}; this.jobs = []; this.known = new Set(); this.syncs = []; this.quiet = true;
    this.spare = new V3(); this.paint = new THREE.Color(); this.kept = [new V4(), new V4(), new V4(), new V4()]; this.maps = []; this.spots = [0, 1].map(() => ({ cx: 0, cy: 0, h: 0, n: 0, at: 0 })); this.basis = { X: new V3(), Y: new V3(), Z: new V3(), d: new V3(), z0: 0, range: 1 }; this.reach = new Float64Array(6);
    this.lo = []; this.hot = []; this.sharp = []; this.before = []; this.solids = []; this.shapes = []; this.circles = []; this.rounds = 0; this.ball = new THREE.Sphere();
    const v4 = (n) => Array.from({ length: n }, () => new V4());
    /* Shared by all materials: one object each, so a change reaches every program.
         xlG                    result of step 5, see step 4
         xlS                    the texture that holds both shadow maps; xlVL: from the frame of the camera to the frame of the key light, depth along the light; metres
         xlMap, xlBox           for each map: from metres to its place in this texture; its middle, half its width and the size of a texel, metres
         xlKey                  softness, throw, depth range of the maps in metres, smallest height that counts
         xlRay, xlHalf          from a half size pixel to the place it shows, see ray(); from a pixel to a half size pixel, and the half size
         xlTune                 o.ambient, o.fill
         xlB                    the glow of step 3
         xlFadeX, xlFadeY       fade from the left and the right, from below and above: dark until, full from, pixels
         xlDark, xlLight        o.shadows, o.lights
         xlNight                o.background, in display values
         xlSoft                 the blurred picture of step 6
         xlZ                    from a depth value to metres, see lin()
       xlLook, xlUnit and xlLens are explained in LOOK */
    const U = this.U = {
      xlG: { value: null }, xlS: { value: null }, xlVL: { value: new M4() }, xlMap: { value: v4(2) }, xlBox: { value: v4(2) },
      xlKey: { value: new V4() }, xlRay: { value: new V4() }, xlHalf: { value: new V4() }, xlTune: { value: new V4(1, 1, 0, 0) },
      xlB: { value: null }, xlLook: { value: new V4(1, 1, 1, 0) }, xlUnit: { value: new V4(1, 0, 0, 0) },
      xlFadeX: { value: new V4() }, xlFadeY: { value: new V4() }, xlDark: { value: new V3(1, 1, 1) }, xlLight: { value: new V3(1, 1, 1) }, xlNight: { value: new V3() },
      xlSoft: { value: null }, xlLens: { value: new V4() }, xlZ: { value: new V2() }
    };
    const eye = this.eye = { uRay: U.xlRay, uSize: { value: new V4() }, uZ: U.xlZ };
    const vert = (normal) => '#include <common>\n#include <batching_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\nvarying vec3 vN, vP;\nvoid main() {\n#include <batching_vertex>\n#include <beginnormal_vertex>\n#include <morphinstance_vertex>\n#include <morphnormal_vertex>\n#include <skinbase_vertex>\n' + (normal ? '#include <skinnormal_vertex>\n#include <defaultnormal_vertex>\nvN = transformedNormal;\n' : '') + '#include <begin_vertex>\n#include <morphtarget_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\n' + (normal ? 'vP = mvPosition.xyz;\n' : '') + '}';
    /* what step 2 writes. Red, green: the smooth normal of the surface, blue, alpha: the normal of the triangle itself, see oct() */
    this.pre = new THREE.ShaderMaterial({ name: 'pre', side: THREE.DoubleSide, toneMapped: false, vertexShader: vert(true), fragmentShader: 'varying vec3 vN, vP;' + OCT + 'void main() { vec3 n = normalize(vN); gl_FragColor = vec4(oct(gl_FrontFacing ? n : -n), oct(normalize(cross(dFdx(vP), dFdy(vP))))); }' });
    const raw = (name, normal, more) => new THREE.RawShaderMaterial({ name, glslVersion: THREE.GLSL3, side: THREE.DoubleSide, toneMapped: false, vertexShader: 'in vec3 position; uniform mat4 modelViewMatrix, projectionMatrix;' + (normal ? 'in vec3 normal; uniform mat3 normalMatrix; out vec3 vN, vP;' : '') + 'void main() { vec4 p = modelViewMatrix * vec4(position, 1.0);' + (normal ? ' vN = normalMatrix * normal; vP = p.xyz;' : '') + ' gl_Position = projectionMatrix * p; }',
      fragmentShader: 'precision highp float; precision highp int; out vec4 o;' + (normal ? 'in vec3 vN, vP;' + OCT + 'void main() { vec3 n = normalize(vN); o = vec4(oct(gl_FrontFacing ? n : -n), oct(normalize(cross(dFdx(vP), dFdy(vP))))); }' : 'void main() { o = vec4(1.0); }'), ...more });
    this.preOne = raw('pre', true); this.solidOne = raw('solid', false, { colorWrite: false });          /* for ordinary meshes and packs. pre and solid also work for an InstancedMesh and the other kinds of three.js */
    this.solid = new THREE.ShaderMaterial({ name: 'solid', side: THREE.DoubleSide, colorWrite: false, toneMapped: false, vertexShader: vert(false), fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
    const rt = (type, format, depth, more) => new THREE.WebGLRenderTarget(4, 4, Object.assign({ type, format, depthBuffer: !!depth, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, more));
    const smooth = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.tPre = rt(HALF, THREE.RGBAFormat, true);
    this.tPre.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.tSmall = rt(HALF, THREE.RedFormat);
    this.tGather = rt(HALF, THREE.RGBAFormat); this.tSmooth = rt(HALF, THREE.RGBAFormat);
    this.tGlow = rt(HALF, THREE.RGBAFormat, false, Object.assign({ samples: 4 }, smooth));
    this.tDown = []; this.tUp = [];
    for (let i = 0; i < 4; i++) { this.tDown.push(rt(HALF, THREE.RGBAFormat, false, smooth)); this.tUp.push(rt(HALF, THREE.RGBAFormat, false, smooth)); }
    this.tTiny = rt(THREE.UnsignedByteType, THREE.RGBAFormat);
    this.open = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1); this.open.needsUpdate = true;          /* the result of step 5 when it is left out: the whole sky, all of the key light, no surface near */
    U.xlB.value = this.tUp[0].texture;
    U.xlSoft.value = this.tTiny.texture;
    this.makeMap();
    const uAO = { value: new V4() };
    this.uGather = Object.assign({ tDepth: { value: this.tPre.depthTexture }, tNormal: { value: this.tPre.texture }, tSmall: { value: this.tSmall.texture }, tShadow: U.xlS, uAO, uKey: U.xlKey, uVL: U.xlVL, uMap: U.xlMap, uBox: U.xlBox, xlLens: U.xlLens }, eye);
    this.gathers = new Map(); this.pGather = this.gather(this.q);
    this.pSmall = new Pass('small', SMALL, Object.assign({ tDepth: { value: this.tPre.depthTexture }, uAO }, eye));
    this.pSmooth = new Pass('smooth', SMOOTH, Object.assign({ tIn: { value: this.tGather.texture }, tNormal: { value: this.tPre.texture } }, eye));
    this.pCalm = new Pass('calm', CALM, Object.assign({ tIn: { value: this.tSmooth.texture }, tNormal: { value: this.tPre.texture } }, eye));
    this.pDown = new Pass('down', DOWN, { tIn: { value: null }, uSize: { value: new V4() } });
    this.pUp = new Pass('up', UP, { tIn: { value: null }, tSame: { value: null }, uSize: { value: new V4() } });
    this.pBack = new Pass('back', BACK, U);
    this.sight = new THREE.Frustum(); this.seenBy = new M4();
    this.lamp = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.lamp.matrixAutoUpdate = false; this.lamp.matrixWorldAutoUpdate = false;
    this.lamp.layers.set(CAST);
    this.glowMat = new THREE.ShaderMaterial({ name: 'glow', toneMapped: false, depthTest: false, depthWrite: false, uniforms: { color: { value: new THREE.Color() }, tDepth: { value: null }, uSize: { value: null } }, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 color; uniform highp sampler2D tDepth; uniform vec4 uSize; void main() { if (gl_FragCoord.z > texelFetch(tDepth, min(ivec2(gl_FragCoord.xy * 2.0), ivec2(uSize.xy) - 1), 0).r + 2e-5) discard; gl_FragColor = vec4(color, 1.0); }' });
    this.glowOne = this.glowMat.clone();          /* one copy that is kept: as long as it is there, three.js keeps the program */
    this.shine = new THREE.Scene(); this.shine.matrixWorldAutoUpdate = false;          /* doubles of what glows */
    this.twins = new Map();
    this.packs = new Packs(this.preOne, this.solidOne);
    this.dots = { value: 1 };          /* pixels for each CSS pixel, for materials that ask for it (mtDots in materials.mjs) */
  }
  /* what a level of quality means on this graphics card */
  take(level) { return Object.assign({}, LEVELS[level], this.floats ? null : { plain: true, lens: false }); }
  /* step 4 for a level of quality. The numbers of its loops are fixed when it is compiled, so levels with other numbers have a program of their own */
  gather(q) {
    const d = { WAYS: q.ways, RINGS: q.rings, SLICES: q.slices, STEPS: Math.max(1, q.steps) }, key = Object.values(d).join();
    if (!this.gathers.has(key)) this.gathers.set(key, new Pass('gather', GATHER, this.uGather, d));
    return this.gathers.get(key);
  }

  makeMap() {
    if (this.tMap) { this.tMap.depthTexture.dispose(); this.tMap.dispose(); }
    const S = this.q.map, t = this.tMap = new THREE.WebGLRenderTarget(S * 1.5, S, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const d = t.depthTexture = new THREE.DepthTexture(S * 1.5, S, THREE.UnsignedShortType);          /* 16 bits: a few metres in steps of less than a tenth of a millimetre */
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    this.U.xlS.value = d;
  }
  /* step 4 reads the shadow maps as plain depth, step 7 with the comparison of the graphics card (compare) */
  readMap(compare) {
    const gl = this.renderer.getContext(), tex = this.renderer.properties.get(this.tMap.depthTexture).__webglTexture;
    if (!tex) return;
    this.renderer.state.activeTexture(gl.TEXTURE0);
    this.renderer.state.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, compare ? gl.COMPARE_REF_TO_TEXTURE : gl.NONE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, compare ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, compare ? gl.LINEAR : gl.NEAREST);
  }

  /* pixels for each CSS pixel: as many as the screen has, but no more than the level and o.most allow, and no fewer than one (0.8 on the two lowest levels) */
  ratio(w, h, level = this.level) { return Math.max(Math.min(1, LEVELS[level].ratio), Math.min(window.devicePixelRatio || 1, LEVELS[level].ratio, Math.sqrt(this.o.most / (w * h)))); }
  size(w, h, ratio = 0) {
    this.css = [w, h, ratio];
    ratio = ratio || this.ratio(w, h);
    const W = Math.max(2, Math.round(w * ratio)), H = Math.max(2, Math.round(h * ratio));
    this.scale = ratio;
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    this.renderer.setSize(W, H, false);
    const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    for (const t of [this.tPre, this.tGather, this.tSmooth]) t.setSize(hw, hh);
    this.tSmall.setSize(Math.ceil(hw / 4), Math.ceil(hh / 4));
    let bw = Math.ceil(hw / 2), bh = Math.ceil(hh / 2);
    this.tGlow.setSize(bw, bh);
    for (let i = 0; i < 4; i++) { this.tUp[i].setSize(bw, bh); bw = Math.max(1, Math.ceil(bw / 2)); bh = Math.max(1, Math.ceil(bh / 2)); this.tDown[i].setSize(bw, bh); }
    this.eye.uSize.value.set(hw, hh, 1 / hw, 1 / hh);
    this.U.xlUnit.value.set(ratio, 1 / W, 1 / H, 0); this.dots.value = ratio;
    this.dropLens();
  }
  focus(p, span) { this.focusAt.copy(p); this.span = span; }
  away(camera) { return Math.max(-this.spare.copy(this.focusAt).applyMatrix4(camera.matrixWorldInverse).z, 1e-3); }          /* how far away the point of focus() is, along the axis of the camera, metres */

  /* ---------- quality ---------- */
  quality(level) {
    level = Math.max(0, Math.min(LEVELS.length - 1, Math.round(level)));
    if (level === this.level) return;
    const map = this.q.map;
    this.level = level;
    this.q = this.take(level);
    if (this.q.map !== map) this.makeMap();
    this.pGather = this.gather(this.q);
    this.dropLens();
    if (this.css) this.size(...this.css);
  }
  /* Does everything that can be done ahead, also for things that are not visible: call it when new things have come into the scene.
       skip     a Set of things that are left out, with all that hangs on them
       o.lens   has to be set before, when a shot will use a lens: only then the programs of step 6 are made
       packs    are made when prepare() is called without skip, after the first render()
     It ends when all of it is ready in the graphics card, and gives true. It gives false when half a minute was not enough, when the card was taken away, or after dispose().
     A program gets ready in two steps. The browser compiles and links it in the background, many at once; all are asked for here (ask). Then the card finishes it, when something is drawn with
     it for the first time into this kind of picture. That takes a tenth of a second or more, and meanwhile the card does nothing else. So every new thing is drawn once here, by a camera so
     far away that nothing is seen of it, as soon as the browser says that its program is there.
     work() does all this piece by piece. It is called from here while `quiet` is true, and by every render() */
  async prepare(scene, camera, skip = null) {
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    const lens = this.aimLens(camera), list = this.ask(scene, camera, skip || undefined), fresh = []; if (lens && !this.lens) this.makeLens();
    const r = this.renderer, gl = r.getContext(), known = this.known, L = this.lens, end = performance.now() + 3e4, batch = { left: 0 }, tMap = this.tMap;
    const of = (o) => (Array.isArray(o.material) ? o.material : [o.material]), programs = (m) => [...(r.properties.get(m).programs || new Map()).values()];
    const add = (needs, run, small = false) => { batch.left++; fresh.push({ needs, small, run: () => { try { run(); } finally { batch.left--; } } }); }, once = (sign, fn) => { if (known.has(sign)) return; known.add(sign); fn(); };
    if (!r.properties.get(tMap.depthTexture).__webglTexture) { r.setRenderTarget(tMap); r.clear(true, true, false); r.setRenderTarget(null); }

    /* the steps of this file, and the pictures without light: depth, shadow maps, glow */
    const one = this.one || (this.one = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, samples: this.smooth })); one.isXRRenderTarget = true; one.texture.internalFormat = 'RGBA8';          /* a small picture in the format of the canvas: everything of step 7 is drawn into it once */
    const own = [[this.pBack, one]], bit = (n, short) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); if (n) g.setAttribute('normal', short ? new THREE.BufferAttribute(new Int16Array(12), 4, true) : new THREE.BufferAttribute(new Float32Array(9), 3)); return g; };
    if (!this.q.plain) own.push([this.pSmall, this.tSmall], [this.pGather, this.tGather], [this.pSmooth, this.tSmooth], [this.pCalm, this.tGather], [this.pDown, this.tDown[0]], [this.pUp, this.tUp[3]]);
    if (lens && L) { const [split, a, b, s1, s2, s3] = L.targets; [split, s1, s2, a, b, s1, s3].forEach((t, i) => own.push([L.passes[i], t])); }
    for (const [p, to] of own) once('step ' + p.mat.id + (to ? to.texture.type + '/' + to.texture.format + '/' + to.samples : ''), () => { r.compile(p.mesh, FLAT); add(programs(p.mat), () => { this.readMap(false); p.draw(r, to); this.readMap(true); }); });
    const speck = (what, m, to, g, many) => once(what, () => { const o = many ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m); o.frustumCulled = false; r.setRenderTarget(to); r.compile(o, FLAT); r.setRenderTarget(null); add(programs(m), () => { r.setRenderTarget(to); const c = r.autoClear; r.autoClear = false; r.render(o, FLAT); r.autoClear = c; }); });
    if (!this.q.plain) { speck('pre', this.preOne, this.tPre, bit(1)); speck('pre short', this.preOne, this.tPre, bit(1, 1)); } speck('solid', this.solidOne, tMap, bit());
    if (list.some((o) => o.isInstancedMesh && !of(o)[0].transparent)) { if (!this.q.plain) speck('pre many', this.pre, this.tPre, bit(1), true); speck('solid many', this.solid, tMap, bit(1), true); }
    const glows = list.find((o) => of(o).some((m) => m.emissive || m.userData.glow)); if (glows && !this.q.plain) { const u = this.glowOne.uniforms; u.tDepth.value = this.tPre.depthTexture; u.uSize = this.eye.uSize; speck('glow', this.glowOne, this.tGlow, bit(1)); }

    /* the camera far away. It has to see the same lights as the real one, or three.js would make other programs */
    const far = this.far = new THREE.PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far); far.position.y = 1e5; far.updateMatrixWorld(); far.layers.set(WARM);
    scene.traverse((o) => { if (o.isLight) o.layers.disable(WARM); }); scene.traverseVisible((o) => { if (o.isLight && o.layers.test(camera.layers)) o.layers.enable(WARM); });
    const show = (things, to, over = null) => {
      const back = [], bg = scene.background, auto = scene.matrixWorldAutoUpdate, clear = r.autoClear;
      for (const o of things) {
        for (let p = o; p; p = p.parent) if (!p.visible) { p.visible = true; back.push(() => { p.visible = false; }); }
        const cull = o.frustumCulled; o.frustumCulled = false; o.layers.enable(WARM); back.push(() => { o.frustumCulled = cull; o.layers.disable(WARM); });
      }
      scene.background = null; scene.matrixWorldAutoUpdate = false; scene.overrideMaterial = over; r.autoClear = false; r.setRenderTarget(to);
      try { this.look(scene, far); } finally { scene.background = bg; scene.matrixWorldAutoUpdate = auto; scene.overrideMaterial = null; r.autoClear = clear; for (const f of back) f(); }
    };
    const later = []; let lotOf = [], n = 0;
    for (const o of list) {
      const A = o.geometry ? o.geometry.attributes : {}, shape = Object.keys(A).map((k) => k + A[k].itemSize + A[k].normalized + (A[k].array || A[k].data.array).constructor.name), solid = o.isMesh && of(o).every((m) => !m.transparent && m.depthWrite && m.side !== THREE.BackSide);
      for (const m of of(o)) {
        for (const t of Object.values(m)) if (t && t.isTexture && t.version > 0) once(t.uuid, () => add([], () => r.initTexture(t)));
        const needs = programs(m), sign = [needs.map((p) => p.id), m.side, m.blending, m.blendSrc, m.blendDst, m.premultipliedAlpha, m.colorWrite, o.type, ...shape].join();
        once(sign, () => add(needs, () => show([o], one)));
      }
      if (o.geometry && !known.has(o.geometry.uuid)) { known.add(o.geometry.uuid); const c = A.position ? A.position.count : 0; if (n && n + c > LOT) { const l = lotOf; later.push([[], () => show(l, tMap, this.solidOne), true]); lotOf = []; n = 0; } lotOf.push(o); n += c; }
    }
    for (const j of later) add(...j); if (lotOf.length) { const l = lotOf; add([], () => show(l, tMap, this.solidOne), true); }
    if (this.shown && !skip) for (const run of this.packs.jobs(scene, (s) => { const m = far.layers.mask; far.layers.mask = 1; for (const q of s.children) { q.layers.mask = 1; q.frustumCulled = false; } r.setRenderTarget(this.tPre); r.render(s, far); for (const q of s.children) q.frustumCulled = true; far.layers.mask = m; }, new Set())) add([], run, true);

    this.jobs.push(...fresh);
    while (batch.left && !this.gone) {
      if (gl.isContextLost() || performance.now() > end) { this.jobs = this.jobs.filter((j) => !fresh.includes(j)); return false; }
      if (this.quiet) this.work();
      await new Promise((go) => setTimeout(go, this.quiet ? 0 : 8));
    }
    return !this.gone;
  }
  /* The first half of prepare() alone: all programs are asked for, nothing is waited for. The lights and the environment map have to be in the scene, for the programs depend on them.
     skip: a Set as in prepare(). from: only what hangs on this thing. It gives back a list of the things that it found */
  ask(scene, camera, skip = new Set(), from = scene) {
    const r = this.renderer, list = [], walk = (o) => { if (skip.has(o)) return; if (o.material && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) list.push(o); for (const c of o.children) walk(c); }; walk(from);
    for (const o of list) for (const m of Array.isArray(o.material) ? o.material : [o.material]) this.adopt(m);
    for (const p of [this.pBack, ...this.q.plain ? [] : [this.pGather, this.pSmall, this.pSmooth, this.pCalm, this.pDown, this.pUp]]) r.compile(p.mesh, FLAT);
    inside = true; try { r.compile({ traverse: (f) => list.forEach(f), traverseVisible() {} }, camera, scene); } finally { inside = false; }
    return list;
  }
  /* how many large pieces the graphics card has not finished */
  get busy() { const gl = this.renderer.getContext(), S = this.syncs; while (S.length && (gl.isContextLost() || gl.getSyncParameter(S[0], gl.SYNC_STATUS) !== gl.UNSIGNALED)) gl.deleteSync(S.shift()); return S.length; }
  /* Does a part of what is left of prepare(): small pieces for four milliseconds, shapes and packs, or one large piece, and that only while `quiet` is true. It does nothing while the card has
     more than one large piece to finish, so the page has its turn in between */
  work() {
    const J = this.jobs, gl = this.renderer.getContext(), end = performance.now() + 4; if (!J.length || this.busy > 1) return;
    for (let i = 0; i < J.length && performance.now() < end;) {
      const j = J[i]; if (!(j.small || this.quiet) || !j.needs.every((p) => p.isReady())) { i++; continue; }
      J.splice(i, 1); j.run(); this.renderer.setRenderTarget(null); if (!j.small) { this.syncs.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl.flush(); return; }
    }
  }

  /* ---------- the scene: new materials are taken in, and each thing is told which steps draw it ---------- */
  /* Takes a material in, once: patch() is hung behind its onBeforeCompile, and it gets the key of the program that it shares. This happens again when somebody has set a new onBeforeCompile.
     one: { key, coat, own } at onBeforeCompile, from materials.mjs and words.mjs: materials with the same key share a program, own() writes its shader. mode: 0 usual, 1 without tone
     (toneMapped is false), 2 adds light */
  adopt(m) {
    const kept = this.seen.get(m);
    if (kept === m.onBeforeCompile) return;
    const now = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : null, own = now && now.before ? now.before.own : now, key = now && now.before ? now.before.key : now ? m.customProgramCacheKey() : '',          /* before: another View has taken it in already */ add = m.blending === THREE.AdditiveBlending || !!(m.userData && m.userData.xlAdd);
    if (m.isShaderMaterial) { this.seen.set(m, m.onBeforeCompile); return; }          /* a ShaderMaterial is left alone */
    const mode = add ? 2 : m.toneMapped === false ? 1 : 0, one = own ? own.one : m.isMeshStandardMaterial ? PLAIN : null, tint = one && this.tint(m);
    if (one && one.coat && !(m.clearcoat > 0)) m.clearcoat = THIN;
    if (one === PLAIN) { m.defines = { ...m.defines, PHYSICAL: '' }; m.ior = 1.5; }
    const f = (s, r) => { if (one && one.own) one.own(s); else if (own) own.call(m, s, r); if (tint) tint(s); if (s.uniforms.mtDots) s.uniforms.mtDots = this.dots; this.patch(m, s, mode); };
    f.before = { own, key };
    m.onBeforeCompile = f;
    m.customProgramCacheKey = () => 'xl ' + mode + ' ' + (one ? one.key : key);
    if (add && m.blending === THREE.AdditiveBlending) {          /* it adds light and leaves the alpha alone */
      m.userData.xlAdd = true;
      m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
      m.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor;
      m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    }
    m.needsUpdate = true;
    this.seen.set(m, f);
  }
  /* colours at the vertices as a number, xlTinted: 1 when the material uses them. See inside, at the top */
  tint(m) {
    const has = { value: m.vertexColors ? 1 : 0 };
    Object.defineProperty(m, 'vertexColors', { configurable: true, enumerable: true, get: () => !inside && has.value > 0, set: (v) => { has.value = v ? 1 : 0; } });
    return (s) => {
      s.uniforms.xlTinted = has; const put = (text, part, add) => text.replace('#include <' + part + '>', (a) => a + '\n' + add);
      s.vertexShader = put(put(s.vertexShader, 'color_pars_vertex', 'attribute vec3 color; varying vec3 xlTint;'), 'color_vertex', 'xlTint = color;');
      s.fragmentShader = put(put(s.fragmentShader, 'color_pars_fragment', 'varying vec3 xlTint; uniform float xlTinted;'), 'color_fragment', 'if (xlTinted > .5) diffuseColor.rgb *= xlTint;');
    };
  }
  /* the scene with its own materials */
  look(scene, camera) { inside = true; try { this.renderer.render(scene, camera); } finally { inside = false; } }
  /* Writes steps 3 to 6 and the last lines into the shader s of a material: LIT and the lights of lightsChunk() when it is lit, LOOK always. start: its first lines, end: its last ones */
  patch(m, s, mode) {
    Object.assign(s.uniforms, this.U);
    let f = s.fragmentShader;
    const lit = f.includes('#include <lights_fragment_begin>') && f.includes('#include <normal_fragment_begin>') && f.includes('#include <clipping_planes_pars_fragment>');
    if (lit) {
      f = f.replace('#include <lights_fragment_begin>', lightsChunk()).replace('#include <aomap_fragment>', AMBIENT);
      f = f.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + LIT);
    }
    /* materials that multiply their light by their own alpha get no more bloom than they cover */
    const b = mode === 2 ? '0.0' : m.premultipliedAlpha && !f.includes('#include <premultiplied_alpha_fragment>') ? 'gl_FragColor.a' : '1.0';
    if (mode !== 1) f = f.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = xlShow( gl_FragColor.rgb, ' + b + ' );');
    const own = 'smoothstep( 0.4, 1.6, abs( xlOff ) )', part = `xlLens.w > 1.5 ? ${own} : 1.0 - ${own} * xlT.a`;          /* see-through things: what is out of focus is in the half size picture, the rest in this one */
    const keep = m.blending === THREE.MultiplyBlending || m.blendSrc === THREE.DstColorFactor ? '' : ' * xlKeep()';          /* what multiplies the picture is no light */
    const rest = `
  { float v = xlLeft(); vec4 g = xlGrain() * min( v * 50.0, 1.0 );          /* where only the night is left there is no noise either */
  gl_FragColor.rgb = mix( xlNight${m.premultipliedAlpha ? ' * gl_FragColor.a' : ''}, gl_FragColor.rgb, v )${keep} + g.rgb;
  }
`;
    const toned = mode === 1 ? 'gl_FragColor.rgb' : 'xlEnd( gl_FragColor.rgb * gl_FragColor.rgb )';
    const end = mode === 2 ? `
  if ( xlLens.w > 0.0 ) { if ( xlLens.w == 1.0 ) gl_FragColor.rgb = ${toned}; gl_FragColor.rgb *= ${part}; }
  gl_FragColor.rgb *= xlLeft() * xlKeep(); gl_FragColor.rgb += xlGrain().rgb / max( gl_FragColor.a, 0.06 );
` : `
  if ( xlLens.w > 0.0 ) {
    #ifdef OPAQUE
      if ( xlLens.w == 1.0 ) gl_FragColor.rgb = xlT.a > 0.003 ? xlEnd( gl_FragColor.rgb * gl_FragColor.rgb * ( 1.0 - xlT.a ) + xlT.rgb ) : ${toned};
    #else
      if ( xlLens.w == 1.0 ) gl_FragColor.rgb = ${toned};
      gl_FragColor${m.premultipliedAlpha ? '' : '.a'} *= ${part};
    #endif
  }` + rest + `
`;
    /* What is sharp, with nothing out of focus before it, is not needed in the half size picture and stays black there; xlSoft is the result of SPILL then. Lines and points are not in the
       picture of depth and would be smeared over what is behind them: they are left out */
    const thin = m.isLineBasicMaterial || m.isPointsMaterial, start = `
  if ( xlLens.w > 0.0 ) {
    xlOff = clamp( xlLens.x * ( xlLens.y - ( xlZ.y - gl_FragCoord.z ) / xlZ.x ), - xlLens.z, xlLens.z );
    #ifdef OPAQUE
      ${thin ? 'if ( xlLens.w == 2.0 && abs( xlOff ) < 0.38 ) discard;' : 'if ( xlLens.w == 2.0 && abs( xlOff ) < 0.38 && texelFetch( xlSoft, ivec2( gl_FragCoord.xy ) >> 2, 0 ).r < 0.3 ) { gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 ); return; }'}
    #endif
    if ( xlLens.w == 1.0 ) {
      #ifdef OPAQUE
        vec2 at = gl_FragCoord.xy * xlHalf.xy - 0.5, cell = floor( at );
        xlT = xlSoftAt( xlOff, vec4( cell, at - cell ), xlG );
        #if ! defined( USE_ALPHATEST ) && ! defined( USE_ALPHAHASH )
          if ( abs( xlOff ) > 1.6 && xlT.a > 0.97 ) { gl_FragColor = vec4( xlEnd( xlT.rgb / xlT.a ), 1.0 );${rest}return; }
        #endif
      #else
        xlT.a = textureLod( xlSoft, gl_FragCoord.xy * xlUnit.yz, 0.0 ).a;
      #endif
    }
  }
`;
    const last = ['dithering_fragment', 'premultiplied_alpha_fragment', 'fog_fragment', 'colorspace_fragment'].map((c) => '#include <' + c + '>').find((c) => f.includes(c));
    if (last) f = f.replace(last, last + end).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + start);
    f = f.replace('#include <common>', '#include <common>\n' + (lit ? '' : 'uniform sampler2D xlG; uniform vec4 xlHalf;\n') + LOOK);
    s.fragmentShader = f;
    if (m.isPointsMaterial) s.vertexShader = s.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size;\n#ifndef USE_SIZEATTENUATION\n gl_PointSize *= xlUnit.x;\n#endif').replace('#include <common>', '#include <common>\nuniform vec4 xlUnit;');
  }
  /* Goes through the scene once in every frame: finds the key light (key), what throws a shadow (lo), what glows (hot) and what the lens can leave out, and gives the solid things to the
     packs. Groups and all that is not visible are passed over */
  collect(scene, camera) {
    this.key = null; this.nearest = 1e9; this.odd = false;
    const lo = this.lo, ball = this.ball, hot = this.hot, sharp = this.sharp, before = this.before, u = this.U.xlLens.value, E = camera.matrixWorldInverse.elements, packs = this.packs;
    lo.length = hot.length = sharp.length = before.length = this.solids.length = 0; this.rounds = 0; packs.begin(!this.q.plain);
    scene.traverseVisible((o) => {
      const m = o.material;
      if (!m && !o.isLight) return;
      const away = o.userData.away; if (away !== undefined) o.layers[away ? 'disable' : 'enable'](0);          /* something hides it: it keeps its shadow and is not drawn itself. Only false brings it back into layer 0, not undefined */
      if (!away && !o.layers.test(camera.layers)) { o.layers.disable(SOFT); o.layers.disable(PRE); o.layers.disable(CAST); return; }          /* this camera does not see it */
      if (o.isDirectionalLight && o.castShadow && !this.key) this.key = o;
      if (o.isLight) o.layers.enable(SOFT);
      if (!m) return;
      const many = Array.isArray(m), first = many ? m[0] : m;
      let solid = !!o.isMesh, glow = 0;
      for (let i = 0, n = many ? m.length : 1; i < n; i++) {
        const k = many ? m[i] : m;
        this.adopt(k);
        if (k.transparent || !k.depthWrite || !k.visible || k.side === THREE.BackSide) solid = false;
        if (k.emissive) glow = Math.max(glow, k.emissiveIntensity * Math.max(k.emissive.r, k.emissive.g, k.emissive.b) - 0.5);
        if (k.userData.glow) glow = Math.max(glow, k.userData.glow);
      }
      if (glow > 0 && o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) hot.push(o);
      /* an InstancedMesh and other special kinds are drawn as they are (odd), all others through the packs */
      const packed = solid && !many && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !o.morphTargetInfluences;
      if (packed) { packs.add(o); if (this.q.light) this.solids.push(o); } else if (solid) this.odd = true;
      if (solid && !packed) o.layers.enable(PRE); else o.layers.disable(PRE);
      if (away || first.isShaderMaterial && !solid) o.layers.disable(SOFT); else o.layers.enable(SOFT);          /* a see-through ShaderMaterial is drawn in step 7 only */
      if (solid) {
        if (o.boundingSphere !== undefined && o.computeBoundingSphere) { if (!o.boundingSphere) o.computeBoundingSphere(); ball.copy(o.boundingSphere); }
        else { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); ball.copy(g.boundingSphere); }
        ball.applyMatrix4(o.matrixWorld);
        const c = ball.center, z = -(E[2] * c.x + E[6] * c.y + E[10] * c.z + E[14]);
        if (z > 0 && ball.radius < 0.8) this.nearest = Math.min(this.nearest, z - ball.radius);
        if (u.w > 0) {
          const b = ball.radius, near = Math.max(z - b, 1e-3), front = (1 / near - u.y) * u.x > 0.3, clear = Math.max(Math.abs(u.y - 1 / near), Math.abs(u.y - 1 / (z + b))) * u.x < 0.38;
          if ((front || clear) && z + b > 0) {          /* its circle in the picture, in half size pixels */
            const k = this.around(z - b < 0.02 || b >= 0.8 ? 1e9 : b), x = E[0] * c.x + E[4] * c.y + E[8] * c.z + E[12], y = E[1] * c.x + E[5] * c.y + E[9] * c.z + E[13], hx = this.tPre.width / 2 * camera.projectionMatrix.elements[0], hy = this.tPre.height / 2 * camera.projectionMatrix.elements[5];
            k.o = o; k.x = x / z * hx; k.y = y / z * hy; if (k.r < 1e8) k.r = b / Math.sqrt(Math.max(z * z - b * b, 1e-6)) * hy * 1.05; (front ? before : sharp).push(k);
          }
        }
        if (o.castShadow) { lo.push(c.x, c.y, c.z, ball.radius); if (!packed) { o.layers.enable(CAST); return; } }
      }
      o.layers.disable(CAST);
    });
    packs.end();
    /* what is sharp as a whole is not needed in the half size picture, unless something that is out of focus before it can spill over it */
    for (const k of sharp) { let free = true; for (const q of before) { const x = k.x - q.x, y = k.y - q.y, r = k.r + q.r + u.z + 10; if (x * x + y * y < r * r) { free = false; break; } } if (free) k.o.layers.disable(SOFT); }
  }

  around(r) { const k = this.circles[this.rounds] || (this.circles[this.rounds] = { o: null, x: 0, y: 0, r: 0 }); this.rounds++; k.r = r; return k; }

  /* ---------- step 1: the shadow maps of the key light ----------
     Both lie in one texture. The first shows what the shot is about (focus), the second everything that throws a shadow. When the first is not much smaller, there is only one, of everything */
  aimMaps(camera) {
    const k = this.key, B = this.basis, { X, Y, Z, d } = B, b = this.reach, L = this.lo;
    d.setFromMatrixPosition(k.target.matrixWorld).sub(this.spare.setFromMatrixPosition(k.matrixWorld)).normalize();
    Z.copy(d).negate();
    X.set(0, 1, 0).cross(Z).normalize(); Y.crossVectors(Z, X);
    b.fill(1e9, 0, 3); b.fill(-1e9, 3);
    for (let i = 0; i < L.length; i += 4) {
      const r = L[i + 3];
      for (let a = 0; a < 3; a++) { const q = a === 0 ? X : a === 1 ? Y : d, p = L[i] * q.x + L[i + 1] * q.y + L[i + 2] * q.z; b[a] = Math.min(b[a], p - r); b[a + 3] = Math.max(b[a + 3], p + r); }
    }
    const S = this.q.map, z0 = b[2] - 0.05, range = b[5] + 0.05 - z0, o = this.o;
    const whole = Math.ceil((Math.max(b[3] - b[0], b[4] - b[1]) / 2 + 2.2 * o.softness * o.throw) / 0.15) * 0.15, wx = (b[0] + b[3]) / 2, wy = (b[1] + b[4]) / 2;
    const f = this.focusAt, span = this.span || 1e9, near = Math.min(whole, Math.pow(2, Math.ceil(Math.log2(span * 0.8 + 0.06) * 2) / 2)), two = near < whole * 0.8;
    this.maps.length = 0;
    this.aimMap(0, two ? f.dot(X) : wx, two ? f.dot(Y) : wy, two ? near : whole, S, 0);
    if (two) this.aimMap(1, wx, wy, whole, S / 2, S); else { this.U.xlMap.value[1].copy(this.U.xlMap.value[0]); this.U.xlBox.value[1].copy(this.U.xlBox.value[0]); }
    B.z0 = z0; B.range = range;
    this.U.xlKey.value.set(o.softness, o.throw, range, 0.0004);
    this.U.xlVL.value.set(X.x, X.y, X.z, 0, Y.x, Y.y, Y.z, 0, d.x, d.y, d.z, -z0, 0, 0, 0, 1).multiply(camera.matrixWorld);
  }
  /* one map: middle and half its width in metres, across the light; n pixels along each side, from pixel `at` of the texture on. It moves by whole texels only, so that edges do not crawl
     while the camera glides */
  aimMap(i, cx, cy, h, n, at) {
    const S = this.q.map, t = 2 * h / n, m = this.spots[i];
    cx = Math.round(cx / t) * t; cy = Math.round(cy / t) * t;
    this.U.xlMap.value[i].set(n / (S * 1.5) / (2 * h), n / S / (2 * h), at / (S * 1.5) + n / (S * 1.5) * (0.5 - cx / (2 * h)), n / S * (0.5 - cy / (2 * h)));
    this.U.xlBox.value[i].set(cx, cy, h - 2 * t, t);
    m.cx = cx; m.cy = cy; m.h = h; m.n = n; m.at = at; this.maps.push(m);
  }
  /* Can this thing throw a shadow into the picture, and does this map show it? The ball round it is moved along the light, up to 4 m, and grows as the edge of a shadow does */
  casts(q, map) {
    const { X, Y, d } = this.basis, g = q.geometry, ball = this.ball, k = this.U.xlKey.value, c = ball.center, most = k.x * k.y;
    if (!g.boundingSphere) g.computeBoundingSphere();
    ball.copy(g.boundingSphere).applyMatrix4(q.matrixWorld);
    const r = ball.radius, x = Math.abs(c.dot(X) - map.cx), y = Math.abs(c.dot(Y) - map.cy);
    if (Math.max(x, y) - r > map.h) return false;
    if (map !== this.maps[0]) { const n = this.maps[0]; if (Math.max(Math.abs(c.dot(X) - n.cx), Math.abs(c.dot(Y) - n.cy)) + r < n.h - 2.6 * most - 0.01) return false; }          /* the first map has it, with everything that it can shade */
    const far = 4;
    for (const p of this.sight.planes) { const a = p.distanceToPoint(c) + r, b = a + far * p.normal.dot(d) + 1.6 * k.x * far; if (a < 0 && b < 0) return false; }
    return true;
  }
  drawMaps(scene) {
    const r = this.renderer, c = this.lamp, { X, Y, Z, d, z0, range } = this.basis, S = this.q.map, t = this.tMap;
    t.viewport.set(0, 0, S * 1.5, S); t.scissorTest = false;
    r.setRenderTarget(t);
    r.clear(true, true, false);
    r.autoClear = false;
    for (const m of this.maps) {
      c.left = c.bottom = -m.h; c.right = c.top = m.h; c.near = 0; c.far = range;
      c.updateProjectionMatrix();
      const p = this.spare.set(0, 0, 0).addScaledVector(X, m.cx).addScaledVector(Y, m.cy).addScaledVector(d, z0);
      c.matrixWorld.makeBasis(X, Y, Z).setPosition(p);
      c.matrixWorldInverse.copy(c.matrixWorld).invert();
      t.viewport.set(m.at, 0, m.n, m.n); t.scissor.set(m.at, 0, m.n, m.n); t.scissorTest = true;
      r.setRenderTarget(t);
      const shapes = this.packs.cast[m === this.maps[0] ? 0 : 1], list = shapes.children;
      c.layers.mask = 1;
      for (const q of list) q.layers.mask = this.casts(q, m) ? 1 : 0;
      r.render(shapes, c);
      if (this.odd) { c.layers.set(CAST); scene.overrideMaterial = this.solid; r.render(scene, c); scene.overrideMaterial = null; }
    }
    r.autoClear = true;
  }
  /* ---------- step 3: the glow ---------- */
  drawGlow(camera) {
    const r = this.renderer, B = this.tDown, T = this.tUp, S = this.shine;
    S.children.length = 0;
    for (const o of this.hot) {
      let t = this.twins.get(o);
      if (!t || t.geometry !== o.geometry) {
        t = new THREE.Mesh(o.geometry, null);
        t.matrixAutoUpdate = false; t.matrixWorldAutoUpdate = false; t.matrixWorld = o.matrixWorld;
        t.mats = []; this.twins.set(o, t);
      }
      t.frustumCulled = o.frustumCulled;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach((m, i) => {
        const c = t.mats[i] || (t.mats[i] = this.glowMat.clone()), k = c.uniforms.color.value;
        c.side = m.side; c.uniforms.tDepth.value = this.tPre.depthTexture; c.uniforms.uSize = this.eye.uSize;
        if (m.userData.glow) k.copy(m.color).multiplyScalar(m.userData.glow);
        else if (m.emissive) { const e = m.emissiveIntensity * Math.max(m.emissive.r, m.emissive.g, m.emissive.b); k.copy(m.emissive).multiplyScalar(e > 0.5 ? m.emissiveIntensity * (1 - 0.5 / e) : 0); }
        else k.setRGB(0, 0, 0);
      });
      t.material = Array.isArray(o.material) ? t.mats : t.mats[0];
      S.children.push(t);
    }
    if (this.twins.size > 2 * this.hot.length + 32) for (const [o, t] of this.twins) if (!this.hot.includes(o)) { t.mats.forEach((m) => m.dispose()); this.twins.delete(o); }          /* doubles of things that no longer glow are given back */
    r.setRenderTarget(this.tGlow);
    r.clear(true, false, false);
    r.autoClear = false; r.render(S, camera); r.autoClear = true;
    const pass = (p, from, to, same) => { const u = p.u; u.tIn.value = from.texture; u.uSize.value.set(0, 0, 1 / from.width, 1 / from.height); if (same) u.tSame.value = same.texture; p.draw(r, to); };
    pass(this.pDown, this.tGlow, B[0]);
    for (let i = 1; i < 4; i++) pass(this.pDown, B[i - 1], B[i]);
    for (let i = 3; i >= 0; i--) pass(this.pUp, i === 3 ? B[3] : T[i + 1], T[i], i ? B[i - 1] : this.tGlow);
  }
  /* ---------- step 6: the lens ---------- */
  /* sets xlLens; true when this picture needs the lens */
  aimLens(camera) {
    const o = this.o, u = this.U.xlLens.value, d = this.away(camera);
    /* a lens of radius a, sharp at distance d, draws a point at distance z as a disc of a |z - d| / (z d) on a plane one metre behind the lens */
    if (o.lens > 0 && this.q.lens) u.set(o.lens * camera.projectionMatrix.elements[5] * this.tPre.height / 2, 1 / d, Math.min(o.lensMost * this.scale / 2, 14), 1);
    else u.set(0, 0, 0, 0);
    return u.w > 0;
  }
  makeLens() {
    const w = this.tPre.width, h = this.tPre.height, N = THREE.NearestFilter, T = THREE.LinearFilter, w4 = Math.ceil(w / 4), h4 = Math.ceil(h / 4), U = this.U;
    const rt = (w, h, format, filter, more) => new THREE.WebGLRenderTarget(w, h, Object.assign({ type: HALF, format, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: filter, magFilter: filter }, more));
    /* three.js takes this target for the screen (isXRRenderTarget), so the materials keep their programs */
    const half = rt(w, h, THREE.RGBAFormat, N, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, depthBuffer: true, samples: this.smooth });
    half.isXRRenderTarget = true; half.texture.internalFormat = 'RGBA8';
    const free = this.q.slices > 0, split = free ? this.tSmooth : rt(w, h, THREE.RGBAFormat, N), a = free ? this.tPre : rt(w, h, THREE.RGBAFormat, N), b = rt(w, h, THREE.RGBAFormat, T), s1 = rt(w4, h4, THREE.RGBAFormat, N), s2 = rt(w4, h4, THREE.RGBAFormat, T), s3 = rt(w4, h4, THREE.RedFormat, N), tx = (t) => ({ value: t.texture });
    const pass = (name, frag, u, d) => { const p = this.near[name] || (this.near[name] = new Pass(name, frag, Object.assign({ xlLens: U.xlLens, xlNight: U.xlNight }, this.eye), d)); Object.assign(p.u, u); return p; }, uSpill = { value: 0 };
    this.lens = { half, uSpill, own: free ? [half, b, s1, s2, s3] : [half, split, a, b, s1, s2, s3], targets: [split, a, b, s1, s2, s3], passes: [
      pass('split', SPLIT, { tIn: tx(half), tDepth: { value: this.tPre.depthTexture }, tBusy: tx(s3) }),
      pass('spill 1', SPILL, { tIn: { value: this.tPre.depthTexture } }, { FIRST: 1 }), pass('spill 2', SPILL, { tIn: tx(s1) }),
      pass('lens', LENS, { tIn: tx(split), tSpill: tx(s2), tBusy: tx(s3), uSpill }, { LOOKS: 18, FEW: 12 }),
      pass('clean', CLEAN, { tIn: tx(a), tBlur: tx(split), tSpill: tx(s2) }),
      pass('busy 1', BUSY, { tIn: tx(half) }, { FIRST: 1 }), pass('busy 2', BUSY, { tIn: tx(s1) })] };
  }
  drawLens(scene, camera, shine) {
    if (!this.lens) this.makeLens();
    const r = this.renderer, L = this.lens, U = this.U, [split, a, b, s1, s2, s3] = L.targets, P = L.passes, u = U.xlLens.value, w = split.width, h = split.height, was = r.autoClear, mask = camera.layers.mask;
    /* how far the nearest thing before the sharp plane spills over what is behind it */
    L.uSpill.value = Math.min(u.z, Math.max(0, u.x * (1 / Math.max(this.nearest, camera.near) - u.y)));
    const kept = this.kept; kept[0].copy(U.xlHalf.value); kept[1].copy(U.xlUnit.value); kept[2].copy(U.xlFadeX.value); kept[3].copy(U.xlFadeY.value);
    U.xlHalf.value.set(1, 1, w, h); U.xlUnit.value.set(this.scale / 2, 1 / w, 1 / h, 0); U.xlFadeX.value.set(-2, -1, w + 2, w + 1); U.xlFadeY.value.set(-2, -1, h + 2, h + 1);
    P[1].draw(r, s1); P[2].draw(r, s2);
    U.xlSoft.value = s2.texture; u.w = 2;
    camera.layers.mask = 1 << SOFT;
    r.setRenderTarget(L.half);
    r.clear();
    r.autoClear = false;
    r.render(this.pBack.mesh, FLAT);
    this.look(scene, camera);
    r.autoClear = was; camera.layers.mask = mask;
    U.xlHalf.value.copy(kept[0]); U.xlUnit.value.copy(kept[1]); U.xlFadeX.value.copy(kept[2]); U.xlFadeY.value.copy(kept[3]);
    u.w = 1;
    P[5].draw(r, s1); P[6].draw(r, s3);
    P[0].draw(r, split);
    r.autoClear = false; P[3].draw(r, a); r.autoClear = was;          /* autoClear is off, for with dark corners this target is the one of step 2, and its depth is still needed: effects.mjs ends light in the air at the things it meets */
    P[4].draw(r, b);
    U.xlSoft.value = b.texture;
  }
  /* step 7 for the levels with light: the scene with fewer triangles, see lighter() */
  lightly(scene, camera) {
    const S = this.solids, T = this.shapes; T.length = 0;
    for (const o of S) { T.push(o.geometry); const g = this.packs.lighter(o); if (g) o.geometry = g; }
    try { this.look(scene, camera); } finally { for (let i = 0; i < S.length; i++) S[i].geometry = T[i]; T.length = 0; }
  }
  dropLens() { const L = this.lens; if (!L) return; this.U.xlSoft.value = this.tTiny.texture; for (const t of L.own) t.dispose(); this.lens = null; }

  /* ---------- one frame ---------- */
  render(scene, camera) {
    if (this.renderer.getContext().isContextLost()) return;          /* the browser has taken the graphics card away. The first frame after it is back is drawn as usual */
    this.work(); this.shown = [scene, camera];
    if (!this.W) { const c = this.canvas; this.size(c.clientWidth || c.width, c.clientHeight || c.height); }
    const r = this.renderer, o = this.o, U = this.U;
    r.info.reset();
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    const auto = scene.matrixWorldAutoUpdate, bg = scene.background, mask = camera.layers.mask, was = r.autoClear;
    scene.matrixWorldAutoUpdate = false;
    const plain = this.q.plain, lens = this.aimLens(camera);
    this.collect(scene, camera);
    const P = camera.projectionMatrix.elements, n = camera.near, f = camera.far, hs = this.eye.uSize.value, W = this.W, H = this.H, k = this.scale;
    U.xlRay.value.set(2 / (hs.x * P[0]), 2 / (hs.y * P[5]), (P[8] - 1) / P[0], (P[9] - 1) / P[5]);
    this.eye.uZ.value.set(n * f / (f - n), f / (f - n));
    U.xlTune.value.set(o.ambient, o.fill, 0, 0);
    this.pGather.u.uAO.value.set(o.reach, 0.8, o.thickness, this.away(camera));
    const shine = !plain && o.bloom > 0 && this.hot.length > 0;
    U.xlLook.value.set(o.exposure, o.saturation, o.contrast, shine ? o.bloom : 0);
    U.xlUnit.value.w = o.vignette;
    U.xlDark.value.fromArray(o.shadows); U.xlLight.value.fromArray(o.lights);
    if (this.dark !== o.background) { this.dark = o.background; const c = this.paint.set(o.background).convertLinearToSRGB(); U.xlNight.value.set(c.r, c.g, c.b); }
    const e = o.fade, fade = (v, a, b, s) => v.set(a ? a[0] * k : -2, a ? Math.max(a[1], a[0] + 1) * k : -1, b ? s - b[0] * k : s + 2, b ? s - Math.max(b[1], b[0] + 1) * k : s + 1);
    fade(U.xlFadeX.value, e && e.left, e && e.right, W); fade(U.xlFadeY.value, e && e.bottom, e && e.top, H);
    try {
      scene.background = null;
      if (this.key && this.lo.length) { this.aimMaps(camera); this.sight.setFromProjectionMatrix(this.seenBy.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.drawMaps(scene); }
      else { U.xlKey.value.set(0, 0, 1, 0); if (!r.properties.get(this.tMap.depthTexture).__webglTexture) { r.setRenderTarget(this.tMap); r.clear(true, true, false); } }
      if (!plain) {
        r.setRenderTarget(this.tPre);
        camera.layers.mask = 1; r.render(this.packs.flat, camera);
        if (this.odd) { camera.layers.mask = 1 << PRE; scene.overrideMaterial = this.pre; r.autoClear = false; r.render(scene, camera); r.autoClear = was; scene.overrideMaterial = null; }
        camera.layers.mask = mask;
      }
      if (shine) this.drawGlow(camera);
      if (!plain) {
        this.readMap(false);
        if (this.q.slices) this.pSmall.draw(r, this.tSmall);
        this.pGather.draw(r, this.tGather);
        this.readMap(true);
        this.pSmooth.draw(r, this.tSmooth); if (this.q.slices) this.pCalm.draw(r, this.tGather);
      }
      U.xlG.value = plain ? this.open : this.q.slices ? this.tGather.texture : this.tSmooth.texture;
      if (plain) U.xlHalf.value.set(1, 1, 1, 1); else U.xlHalf.value.set(hs.x / W, hs.y / H, hs.x, hs.y);
      scene.background = bg;
      if (lens) this.drawLens(scene, camera, shine);
      r.setRenderTarget(null);
      r.clear();
      r.autoClear = false;
      r.render(this.pBack.mesh, FLAT);
      if (this.q.light) this.lightly(scene, camera); else this.look(scene, camera);
      r.autoClear = was;
    } finally {
      scene.matrixWorldAutoUpdate = auto; scene.background = bg; scene.overrideMaterial = null; camera.layers.mask = mask; r.autoClear = was;
    }
  }
  dispose() {
    this.gone = true; this.jobs = [];
    for (const t of [this.tPre, this.tSmall, this.tGlow, this.tGather, this.tSmooth, this.tMap, this.tTiny, ...this.tDown, ...this.tUp]) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    for (const p of [this.pSmall, ...this.gathers.values(), this.pSmooth, this.pCalm, this.pDown, this.pUp, this.pBack]) p.mat.dispose();
    this.dropLens();
    for (const t of this.twins.values()) for (const m of t.mats) m.dispose();
    this.packs.dispose(); for (const m of [this.pre, this.solid, this.preOne, this.solidOne]) m.dispose(); for (const k in this.near) this.near[k].mat.dispose(); this.glowMat.dispose(); this.glowOne.dispose(); this.open.dispose(); if (this.one) this.one.dispose();
    this.renderer.dispose();
  }
}
