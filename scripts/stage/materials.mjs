/* The materials of the film. All patterns are calculated here, there are no picture files.

     import { materials } from './materials.mjs';
     const M = materials();                                        { paint, graphite, steel, beech, cotton, glass, ... }: the list stands at the end of this file
     const oak = M.wood.with({ axis: 'z', color: 0xd9c5a9 });      a copy with some values changed, see with()

   Two more exports: room, the values that all materials read about the room, and Surface, the class of all materials.

   How it works. Every material is a THREE.MeshPhysicalMaterial. Its ordinary values (colour, roughness, metalness, clear coat) are the averages of the real thing, so a renderer that knows
   nothing of this file still gets the right look from afar. A piece of shader (KIND) adds what is seen from near. It counts in the metres of the object itself: most materials need no texture
   coordinates, nothing repeats at a seam, and wood has its end grain where the board was cut. So every thing has to have its real size in metres; the scale of the object counts, one for all axes.
   The shader also knows three things about the room that an environment map alone cannot tell. moods.mjs writes them into `room`:
     - the worktop, called bench in all names: surfaces near it mirror it and receive the light that comes back from it;
     - the key light is a lamp of real size: its highlight comes from the lamp in the environment map, and it is taken away where the shadow map says that the lamp is hidden;
     - the key light falls through a window or into a pool, with soft edges.
   A clone keeps all of this.

   Programs. A graphics card needs time for every new shader program. So all materials of one kind share one, as long as nobody adds shader text to them: whether they have a texture and mirror the
   worktop is a number there (NUMBERS), and view.mjs asks for this program by `one` at onBeforeCompile, see hook().

   Other modules add their own shader text. house, melon, rooms, stool and words look for these lines of the shader and put something before or after them:
     diffuseColor.rgb = max(s.color, 0.);          s.color = diffuseColor.rgb;          vMw = (modelMatrix * q).xyz;
   They also use the values in s, the places vMp, vMn and vMw, and many names that begin with mt. Before you change such a line or name, look for it in all modules: when it is missing, their
   part of the picture is lost, mostly without a message.
   After an update of three.js look into the console of the browser: "materials.mjs: this three.js has no ..." names each text of three.js that is missing. */
import * as THREE from '/vendor/three/three.module.min.mjs';

/* ---------- what all materials know about the room ----------
   moods.mjs writes these values; without it they stay as they are here. Each is one object that all materials share, so a change reaches all of them. World coordinates, metres */
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
export const room = {
  mtKey: { value: V4(0.4, 0.8, 0.45, 0.94) },          /* direction to the key light; cosine of the half angle it fills */
  mtKeyE: { value: V3() },                             /* light that the key light puts into the environment map: taken out where the key light is hidden */
  mtBench: { value: V4(0, 0, -1, -1) },                /* the worktop: middle x, z, half width, half depth (negative: there is none) */
  mtBenchL: { value: V4(0.02, 0.03, 0.05, 0) },        /* light that the worktop gives back; the height of its upper face */
  mtBenchG: { value: V4(0.04, 0.42, 0, 0) },           /* how much the worktop mirrors when seen from straight above, how rough it is */
  mtWinU: { value: V4(1, 0, 0, 0) }, mtWinV: { value: V4(0, 1, 0, 0) },          /* the window: two directions across the key light, each with its offset */
  mtWin: { value: V4(0.6, 0.9, 0.03, 0) },             /* the window: half width, half height, softness of its edges, how much it counts, 0..1 */
  mtRing: { value: [V4(), V4(), V4(), V4()] }, mtRingN: { value: [V4(), V4(), V4(), V4()] },          /* rings of light: middle, radius; axis, strength (0: there is none) */
  mtRingC: { value: V3(0.10, 0.36, 1.0) },             /* the colour of all rings */
  mtPost: { value: [V4(), V4(), V4(), V4()] }, mtPostC: { value: V3(0.80, 0.78, 0.74) },          /* round things that stand on the floor and are mirrored in it: x, z, radius (0: there is none), height; their colour */
  mtPool: { value: V4(0, 0, 1.2, 0) }                  /* the pool of light: middle x, z, radius, how much it counts, 0..1. player.mjs writes it too */
};

/* ---------- small tiles of noise ----------
   S: pixels along one side of a tile. dice(): random numbers from a seed, so the patterns are the same at every visit */
const S = 512, N = S * S, W = S - 1;
const dice = (a) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* a sum of layers [cells across, cells down, weight], smooth between the cells and without a seam */
function noise(layers, seed) {
  const out = new Float32Array(N), rnd = dice(seed);
  for (const [nx, ny, k] of layers) {
    const L = new Float32Array(nx * ny), R = new Float32Array(ny * S); for (let i = 0; i < L.length; i++) L[i] = rnd() * 2 - 1;
    for (let x = 0; x < S; x++) {
      const f = x * nx / S, i = Math.floor(f), t = f - i, t2 = t * t, t3 = t2 * t, a = (1 - 3 * t + 3 * t2 - t3) / 6, b = (4 - 6 * t2 + 3 * t3) / 6, c = (1 + 3 * t + 3 * t2 - 3 * t3) / 6, d = t3 / 6, i0 = (i + nx - 1) % nx, i1 = i % nx, i2 = (i + 1) % nx, i3 = (i + 2) % nx;
      for (let j = 0; j < ny; j++) { const o = j * nx; R[j * S + x] = a * L[o + i0] + b * L[o + i1] + c * L[o + i2] + d * L[o + i3]; }
    }
    for (let y = 0; y < S; y++) {
      const f = y * ny / S, i = Math.floor(f), t = f - i, t2 = t * t, t3 = t2 * t, a = k * (1 - 3 * t + 3 * t2 - t3) / 6, b = k * (4 - 6 * t2 + 3 * t3) / 6, c = k * (1 + 3 * t + 3 * t2 - 3 * t3) / 6, d = k * t3 / 6, o = y * S, r0 = (i + ny - 1) % ny * S, r1 = i % ny * S, r2 = (i + 1) % ny * S, r3 = (i + 2) % ny * S;
      for (let x = 0; x < S; x++) out[o + x] += a * R[r0 + x] + b * R[r1 + x] + c * R[r2 + x] + d * R[r3 + x];
    }
  }
  return even(out);
}
/* mean 0, spread 1 */
function even(a) { let m = 0, v = 0; for (let i = 0; i < a.length; i++) m += a[i]; m /= a.length; for (let i = 0; i < a.length; i++) { a[i] -= m; v += a[i] * a[i]; } v = 1 / (Math.sqrt(v / a.length) || 1); for (let i = 0; i < a.length; i++) a[i] *= v; return a; }
/* slopes of a height, across and down; both with the same scale, so that their spread together is 1 */
function slopes(h, n = S) {
  const w = n - 1, gx = new Float32Array(n * n), gy = new Float32Array(n * n); let v = 0;
  for (let y = 0; y < n; y++) { const o = y * n, u = (y + w & w) * n, d = (y + 1 & w) * n; for (let x = 0; x < n; x++) { const a = h[o + (x + 1 & w)] - h[o + (x + w & w)], b = h[d + x] - h[u + x]; gx[o + x] = a; gy[o + x] = b; v += a * a + b * b; } }
  v = 1 / Math.sqrt(v / (n * n)); for (let i = 0; i < n * n; i++) { gx[i] *= v; gy[i] *= v; } return [gx, gy];
}
/* four channels to one tile. A channel of noise is written as 0.5 + value / 6; unit: 1 for a channel whose values are 0..1 already. bytes: memory of all tiles */
let bytes = 0;
function tile(ch, n = S, unit = []) {
  const d = new Uint8Array(n * n * 4); ch.forEach((a, c) => { const u = unit[c]; for (let i = 0; i < n * n; i++) { const v = u ? a[i] * 255 : 127.5 + a[i] * 42.5; d[i * 4 + c] = v < 0 ? 0 : v > 255 ? 255 : v; } });
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; bytes += n * n * 4 * 4 / 3; return t;
}
/* thin strokes drawn into red, green and blue of one canvas and read back; each is repeated at the borders so that the tile has no seam */
function strokes(draw) {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
  const line = (col, a, w, px, py, dx, dy, bend = 0) => { x.strokeStyle = `rgba(${col},${a})`; x.lineWidth = w; const l = Math.max(Math.abs(dx), Math.abs(dy)) + Math.abs(bend) + w; for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) { if (px + ox + l < 0 || px + ox - l > S || py + oy + l < 0 || py + oy - l > S) continue; x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + dx / 2 - dy * bend, py + oy + dy / 2 + dx * bend, px + ox + dx, py + oy + dy); x.stroke(); } };
  draw(line); const p = x.getImageData(0, 0, S, S).data, out = [new Float32Array(N), new Float32Array(N), new Float32Array(N)]; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) out[k][i] = p[i * 4 + k] / 255; return out;
}
/* cells round scattered points: tone of each cell, distance to its border, slopes of a small pit in its middle */
function cells(n, seed) {
  const rnd = dice(seed), px = new Float32Array(n * n), py = new Float32Array(n * n), tone = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { px[i] = 0.1 + 0.8 * rnd(); py[i] = 0.1 + 0.8 * rnd(); tone[i] = rnd(); }
  const T = new Float32Array(N), E = new Float32Array(N), H = new Float32Array(N), k = n / S;
  for (let y = 0; y < S; y++) { const fy = y * k, j = Math.floor(fy); for (let x = 0; x < S; x++) { const fx = x * k, i = Math.floor(fx); let a = 9, b = 9, c = 0; for (let v = -1; v < 2; v++) { const jj = (j + v + n) % n * n, dy0 = j + v - fy; for (let u = -1; u < 2; u++) { const q = jj + (i + u + n) % n, dx = i + u + px[q] - fx, dy = dy0 + py[q], d = dx * dx + dy * dy; if (d < a) { b = a; a = d; c = q; } else if (d < b) b = d; } } const o = y * S + x, r = Math.sqrt(a); T[o] = tone[c]; E[o] = Math.min(1, Math.sqrt(b) - r); const pit = Math.max(0, 1 - r / 0.36); H[o] = -pit * pit * (3 - 2 * pit); } }
  return [T, E, ...slopes(H)];
}
/* plain weave: threads across and down that pass over and under each other. n: pixels, count: threads each way, rough: how uneven they are */
function weave(n, count, rough, seed) {
  const rnd = dice(seed), P = n / count, h = new Float32Array(n * n), id = new Float32Array(n * n), w = [0, 1].map(() => Array.from({ length: count }, () => 0.98 - rough * 0.42 * rnd())), sh = [0, 1].map(() => Array.from({ length: count }, () => (rnd() - 0.5) * rough * 0.34)), tone = [0, 1].map(() => Array.from({ length: count }, () => rnd())), slub = [0, 1].map(() => Array.from({ length: count * count }, () => (rnd() - 0.5) * rough));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = Math.floor(x / P), j = Math.floor(y / P), q = j * count + i, over = (i + j) % 2 ? 1 : -1, u = x / P - i - 0.5 - sh[0][i], v = y / P - j - 0.5 - sh[1][j];
    const wu = w[0][i] * (1 + 0.5 * slub[0][q]), wv = w[1][j] * (1 + 0.5 * slub[1][q]), a = 1 - (2 * u / wu) ** 2, b = 1 - (2 * v / wv) ** 2;
    const up = a > 0 ? over * 0.42 * Math.cos(Math.PI * v) + 0.62 * Math.sqrt(a) + 0.05 * Math.sin((v * 5 + u * 3.4) * 6.283) : -1, ac = b > 0 ? -over * 0.42 * Math.cos(Math.PI * u) + 0.62 * Math.sqrt(b) + 0.05 * Math.sin((u * 5 - v * 3.4) * 6.283) : -1;
    const o = y * n + x; h[o] = Math.max(up, ac, -0.5); id[o] = up > ac ? tone[0][i] : tone[1][j];
  }
  const [gx, gy] = slopes(h, n); for (let i = 0; i < n * n; i++) h[i] = Math.max(0, Math.min(1, (h[i] + 0.5) / 1.45)); return tile([gx, gy, h, id], n, [0, 0, 1, 1]);
}

let tiles = null;
/* The tiles are made once and shared by every set of materials. Their four channels:
     mix             clouds, fine grain, hairlines (0..1), wipe marks
     relief          slopes of slow waves, across and down; slopes of a fine texture, across and down
     line            grooves, their slope, coarse lines, hairlines (0..1)
     wood            fibres, flecks of beech (0..1), pores of walnut (0..1), broad waves
     cell            tone of a cell (0..1), distance to its border (0..1), slopes of a small pit in its middle
     cotton, linen   slopes of the threads, height (0..1), tone of the thread that lies on top (0..1)
   They are made in steps. pictures() takes all steps in one go. ahead() does so before the film needs them and gives the page its turn between two steps: in one go they hold up a slow computer for half a second */
function* steps() {
  const st = strokes((line) => {
    const r = dice(5); for (let i = 0; i < 230; i++) { const a = r() * 6.283, l = 12 + 130 * r() * r(); line('255,0,0', 0.10 + 0.5 * r() ** 3, 0.5 + 0.5 * r(), r() * S, r() * S, Math.cos(a) * l, Math.sin(a) * l, (r() - 0.5) * 0.25); }
    for (let i = 0; i < 2400; i++) { const l = 3 + 8 * r() * r(); line('0,255,0', 0.35 + 0.65 * r(), 1.0 + 1.3 * r(), r() * S, r() * S, l, (r() - 0.5) * 0.7); }          /* flecks of beech */
    for (let i = 0; i < 1500; i++) { const l = 8 + 34 * r() * r(); line('0,0,255', 0.35 + 0.6 * r(), 0.6 + 0.9 * r(), r() * S, r() * S, l, (r() - 0.5) * 1.6); }          /* pores of walnut */
  });
  yield; const clouds = noise([[5, 5, 1], [11, 11, 0.6], [23, 23, 0.36], [47, 47, 0.2]], 11);
  yield; const grain = noise([[150, 150, 1], [256, 256, 1.2]], 12);
  yield; const wipe = noise([[5, 70, 1], [9, 140, 0.7], [16, 256, 0.5]], 13);
  yield; const wipes = new Float32Array(N), patch = noise([[4, 4, 1], [9, 9, 0.5]], 14);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x; wipes[o] = wipe[(y + x & W) * S + x] * Math.max(0, Math.min(1.4, 0.55 + 0.6 * patch[o])); }
  yield; const peel = slopes(noise([[28, 28, 1], [57, 57, 0.62], [118, 118, 0.16]], 21));
  yield; const fine = slopes(noise([[128, 128, 1], [230, 230, 0.8]], 22));
  yield; const groove = noise([[4, 512, 1], [7, 256, 1], [5, 128, 0.7], [3, 60, 0.42]], 31);
  yield; const across = slopes(groove)[1], coarse = noise([[2, 34, 1], [4, 80, 0.8]], 32);
  yield; const fibre = noise([[9, 200, 1], [16, 400, 0.9], [6, 80, 0.55]], 41);
  yield; const broad = noise([[3, 8, 1], [6, 19, 0.5], [11, 40, 0.25]], 42);
  const t = {};
  yield; t.mix = tile([clouds, grain, st[0], wipes], S, [0, 0, 1, 0]);
  yield; t.relief = tile([peel[0], peel[1], fine[0], fine[1]]);
  yield; t.line = tile([groove, across, coarse, st[0]], S, [0, 0, 0, 1]);
  yield; t.wood = tile([fibre, st[1], st[2], broad], S, [0, 1, 1, 0]);
  yield; t.cell = tile(cells(42, 51), S, [1, 1, 0, 0]);
  yield; t.cotton = weave(256, 16, 0.32, 61);
  yield; t.linen = weave(256, 16, 1, 62); tiles = t;
}
function pictures() { if (!tiles) for (const step of steps()); return tiles; }
export async function ahead(turn) { if (!tiles) for (const step of steps()) await turn(); }

/* ---------- the shader ----------
   Its names begin with mt. MtS s is the point that is drawn; the piece of shader of a kind reads it and changes it:
     p                           place in the object, metres                     n     direction of the surface, in the object
     w                           shares of the three axes, for mtTri()          v     direction to the eye, in the world
     color, rough, metal, glow   colour, roughness, metalness, own light        nv    how much it faces the eye: 1 from straight ahead, 0 from the side
     grad                        slope of the surface, a direction in the object: the normal is tipped by it
     coat, coatRough, coatGrad   strength, roughness and slope of the clear coat
     ao                          the share of the light from all sides that gets here
     T, brush                    only metal: direction of the marks, and a shift of the looks across them
   mtTri(tile, place, shares, k) reads a tile from three sides, k tiles per metre. mtN() makes noise of it again, mean 0 and spread 1.
   mtVis: how much of the key light the shadow map lets through here. mtDots: pixels for each CSS pixel; view.mjs puts its own value there */
const COMMON = /* glsl */`
varying vec3 vMp; varying vec3 vMn; varying vec3 vMw; varying vec2 vMuv;
uniform sampler2D mtMix, mtRel, mtPic;
uniform vec4 mtA, mtB, mtC; uniform float mtDots; uniform vec3 mtTint, mtTint2, mtOff; uniform mat3 mtAxis; uniform mat3 normalMatrix;
uniform vec4 mtKey, mtBench, mtBenchL, mtBenchG, mtWinU, mtWinV, mtWin, mtPool; uniform vec3 mtKeyE, mtRingC, mtPostC; uniform vec4 mtRing[4], mtRingN[4], mtPost[4];
struct MtS { vec3 p, n, w, v; vec3 color; float rough, metal; vec3 grad; float coat, coatRough; vec3 coatGrad; vec3 glow; float ao; vec3 T; float brush; float alpha; float nv; };
float mtSun = 0., mtVis = 1., mtAo = 1., mtNo = 0., mtBm = 1.; vec3 mtFull = vec3(1.);
float mtHash(float x) { return fract(sin(x * 12.9898 + 4.1414) * 43758.5453); }
float mt01(float x) { return clamp(x, 0., 1.); }
/* tiles are written as 0.5 + value / 6 */
vec4 mtN(vec4 t) { return (t - .5) * 6.; }
vec3 mtW3(vec3 n) { vec3 w = abs(n); w *= w; w *= w * w; w = max(w / (w.x + w.y + w.z) - .03, 0.); return w / (w.x + w.y + w.z); }
/* how the place in the object changes from pixel to pixel: with it a tile can be read inside a branch */
vec3 mtPx, mtPy;
vec4 mtTri(sampler2D t, vec3 p, vec3 w, float k) {
  vec3 a = mtPx * k, b = mtPy * k; vec4 c = vec4(0.); p *= k;
  if (w.x > 0.) c += w.x * textureGrad(t, p.yz, a.yz, b.yz);
  if (w.y > 0.) c += w.y * textureGrad(t, p.zx + .37, a.zx, b.zx);
  if (w.z > 0.) c += w.z * textureGrad(t, p.xy + .71, a.xy, b.xy);
  return c;
}
/* slopes of a tile as a direction in the object */
vec3 mtSlope(vec2 a, vec2 b, vec2 c, vec3 w) { return vec3(0., a) * w.x + vec3(b.y, 0., b.x) * w.y + vec3(c, 0.) * w.z; }
vec4 mtBump(vec3 p, vec3 w, float k, float wide, out vec4 y, out vec4 z) {
  vec3 a = mtPx * k * wide, b = mtPy * k * wide; vec4 x = vec4(.5); y = z = x; p *= k;
  if (w.x > 0.) x = textureGrad(mtRel, p.yz, a.yz, b.yz);
  if (w.y > 0.) y = textureGrad(mtRel, p.zx + .37, a.zx, b.zx);
  if (w.z > 0.) z = textureGrad(mtRel, p.xy + .71, a.xy, b.xy);
  return x;
}
/* slow waves; b: how many sizes smaller the tile is taken, which leaves only the slowest */
vec3 mtPeel(vec3 p, vec3 w, float k, float b) { vec4 y, z, x = mtBump(p, w, k, exp2(b), y, z); return mtSlope(mtN(x).xy, mtN(y).xy, mtN(z).xy, w); }
vec3 mtFine(vec3 p, vec3 w, float k) { vec4 y, z, x = mtBump(p, w, k, 1., y, z); return mtSlope(mtN(x).zw, mtN(y).zw, mtN(z).zw, w); }
`;
/* How light reaches a surface: this takes the place of the parts of three.js that read the environment and the lights. MT_LIGHT: the version with less work, see materials() */
const LIGHT = /* glsl */`
#ifdef MT_LIGHT
#define MT_LOOKS 1
#else
#define MT_LOOKS 3
#endif
/* the key light has a size: a window with bars, or a pool; edges are soft */
float mtBeam(vec3 P) {
  float k = 1.;
  if (mtWin.w > .001) {
    vec2 q = vec2(dot(P, mtWinU.xyz) + mtWinU.w, dot(P, mtWinV.xyz) + mtWinV.w), h = mtWin.xy, s = vec2(mtWin.z);
    vec2 e = smoothstep(h + s, h - s, abs(q)), n = vec2(2., 3.), c = (abs(fract(q / h * .5 * n + .5 * n + .5) - .5)) * 2. * h / n, b = 1. - min(1., .022 / mtWin.z) * smoothstep(vec2(.022) + s, vec2(0.), c);
    k *= mix(1., e.x * e.y * b.x * b.y, mtWin.w);
  }
  /* d: the distance squared. With length() here instead of dot() the compiler of Direct3D takes nine times as long, for every material of the film */
  if (mtPool.w > .001) { vec2 o = (P.xz - mtPool.xy) / mtPool.z; float d = dot(o, o); k *= mix(1., exp(-1.2 * d * sqrt(d)), mtPool.w); }
  return k;
}
/* the far lights come through here: the first one is the key */
#if NUM_DIR_LIGHTS > 0
void mtDirInfo(const in DirectionalLight d, out IncidentLight l) { getDirectionalLightInfo(d, l); mtNo += 1.; mtSun = 1.; mtFull = l.color; if (mtNo < 1.5) { mtBm = mtBeam(vMw); l.color *= mtBm; } }
#define getDirectionalLightInfo mtDirInfo
#endif
void MtDirect(const in IncidentLight L, const in vec3 P, const in vec3 Nn, const in vec3 Vv, const in vec3 Nc, const in PhysicalMaterial m, inout ReflectedLight o) {
  if (mtSun > .5 && mtNo < 1.5 && mtBm > .02) mtVis = saturate(L.color.g / max(mtFull.g * mtBm, 1e-5));
  /* directional lights are seen in the mirror as lamps of the environment map; only rough surfaces keep a highlight of the light itself */
  #ifdef MT_FLOOR
  const float soft = 9.;
  #else
  const float soft = .45;
  #endif
  if (mtSun > .5 && m.roughness < soft) { o.directDiffuse += saturate(dot(Nn, L.direction)) * L.color * BRDF_Lambert(m.diffuseContribution) * .955; return; }
  vec3 d = o.directSpecular;
  #ifdef USE_CLEARCOAT
    vec3 c = clearcoatSpecularDirect;
  #endif
  RE_Direct_Physical(L, P, Nn, Vv, Nc, m, o);
  o.directSpecular = mix(o.directSpecular, mix(d, o.directSpecular, smoothstep(.45, .75, m.roughness)), mtSun);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect = mix(clearcoatSpecularDirect, c, mtSun);
  #endif
}
#undef RE_Direct
#define RE_Direct MtDirect
#ifdef ENVMAP_TYPE_PMREM
  /* what a surface at P sees in direction D: the worktop if it is in the way, else the room */
  vec3 mtSee(vec3 P, vec3 D, float rough) {
    vec3 c = textureLod(envMap, envMapRotation * D, roughnessToMip(rough)).rgb * envMapIntensity;
    /* the lamp of the key light is dark where the shadow map says that something stands before it */
    c *= mix(1., mtVis, smoothstep(mtKey.w - .10 - rough * .3, mtKey.w + .02, dot(D, mtKey.xyz)));
    if (!mtFree && mtBench.z > 0.) {
      float h = P.y - mtBenchL.w, up = step(h, .0005), g = D.y * (up * 2. - 1.), t = abs(h) / max(g, 1e-3);
      vec2 q = abs(P.xz + D.xz * t - mtBench.xy) - mtBench.zw; float d = max(q.x, q.y), s = .006 + t * (.030 + rough * rough * 1.1);
      float k = smoothstep(s, -s, d) * smoothstep(-.02 - rough * rough * .5, .02 + rough * rough * .6, g) * step(.0006, abs(h));
      if (k > .001) {
        /* the top is satin: seen flat it mirrors the room itself */
        vec3 b = mtBenchL.rgb * (up > .5 ? .06 : 1.);
        #ifndef MT_LIGHT
        if (up < .5) b += (mtBenchG.x + (1. - mtBenchG.x) * .75 * pow(1. - abs(D.y), 5.)) * textureLod(envMap, envMapRotation * vec3(D.x, abs(D.y), D.z), roughnessToMip(max(rough, mtBenchG.y))).rgb * envMapIntensity * smoothstep(0., .03, h);
        #endif
        c = mix(c, b, k);
      }
    }
    return c;
  }
  vec3 mtAmbient(vec3 P, vec3 D);
  #ifdef MT_FLOOR
  /* a satin floor: the image of a foot is sharp where it stands and dissolves upwards. c: what the floor would mirror without it */
  vec3 mtMirror(vec3 P, vec3 D, vec3 c) {
    vec2 h = D.xz; float hh = dot(h, h);
    if (mtBench.z > 0.) {          /* the worktop: its lower face and its two ends */
      vec3 dark = mtBenchL.rgb * .10; float t = (mtBenchL.w - .02 - P.y) / max(D.y, 1e-3); vec2 q = abs(P.xz + h * t - mtBench.xy) - mtBench.zw; float s = .01 + t * .10; float k = smoothstep(s, -s, max(q.x, q.y));
      for (int i = -1; i < 2; i += 2) { float u = (mtBench.x + float(i) * (mtBench.z - .05) - P.x) / (abs(h.x) > 1e-4 ? h.x : 1e-4); vec2 r = P.zy + D.zy * u; float b = .006 + abs(u) * .09; k = max(k, u > 0. ? smoothstep(b, -b, max(abs(r.x - mtBench.y) - mtBench.w * .82, r.y - mtBenchL.w)) : 0.); }
      c = mix(c, dark, k * .9);
    }
    for (int i = 0; i < 4; i++) {
      vec4 o = mtPost[i]; if (o.z <= 0.) continue; vec2 q = o.xy - P.xz; float t = dot(q, h) / hh; if (t < 0.) continue; vec2 e = P.xz + h * t - o.xy; float d = length(e), s = .004 + t * .085, k = smoothstep(o.z + s, o.z - s, d) * smoothstep(o.w + s * 2., o.w - s * 2., t * D.y + P.y); if (k < .002) continue;
      float u = clamp(d / o.z, 0., 1.); vec2 n = (d > 1e-5 ? e / d : vec2(0.)) * u - h / sqrt(hh) * sqrt(max(0., 1. - u * u)); vec3 N3 = vec3(n.x, 0., n.y);
      c = mix(c, mtPostC * RECIPROCAL_PI * (mtAmbient(vec3(o.x, .3, o.y), N3) + mtKeyE * saturate(dot(N3, mtKey.xyz)) * .8), k);
    }
    return c;
  }
  #endif
  vec3 mtAmbient(vec3 P, vec3 D) {
    vec3 e = PI * textureLod(envMap, envMapRotation * D, ENVMAP_MAX_LOD).rgb * envMapIntensity;
    float x = dot(D, mtKey.xyz), a = .35, k = x > a ? x : x < -a ? 0. : (x + a) * (x + a) / (4. * a);
    e = max(e - mtKeyE * k * envMapIntensity, e * .12);
    if (mtBench.z > 0.) {
      /* the share of the half space that the worktop fills, seen from here */
      float h = P.y - mtBenchL.w; vec2 q = max(abs(P.xz - mtBench.xy) - mtBench.zw, 0.); float o = dot(q, q), R = min(mtBench.z, mtBench.w), f = R * R / (R * R + h * h + o * 4.);
      e = h > -.0005 ? mix(e, PI * mtBenchL.rgb, f * (.5 - .5 * D.y)) : mix(e, PI * mtBenchL.rgb * .05, f * (.5 + .5 * D.y));
    }
    return e;
  }
#endif
`;
const MAPS = /* glsl */`
/* a ring of light shines on what is next to it: the nearest piece of it counts, and it gets weaker with distance like a tube does */
#ifndef MT_LIGHT
for (int i = 0; i < 4; i++) {
  if (mtRingN[i].w <= 0.) continue; vec3 q = vMw - mtRing[i].xyz; float up = dot(q, mtRingN[i].xyz), far = mtRing[i].w * 1.9; if (abs(up) > far || dot(q, q) > far * far * 2.) continue;
  vec3 o = q - mtRingN[i].xyz * up; o *= mtRing[i].w / max(length(o), 1e-5); vec3 l = o - q; float d = length(l); if (d < .0016) continue;
  IncidentLight ring; ring.direction = normalize((viewMatrix * vec4(l / d, 0.)).xyz); ring.color = mtRingC * mtRingN[i].w * (.0040 / (d + .0030)) * smoothstep(far, far * .3, d); ring.visible = true; mtSun = 0.;
  RE_Direct_Physical(ring, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
#endif
#ifdef ENVMAP_TYPE_PMREM
{
  vec3 Nw = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix), Vw = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix);
  iblIrradiance += mtAmbient(vMw, Nw) * mtAo;
  float so = saturate(pow(saturate(dot(Nw, Vw)) + mtAo, exp2(-16. * material.roughness - 1.)) - 1. + mtAo);
  #ifdef MT_BRUSH
    /* tool marks: the mirror image is drawn out across them. Seven looks along the fan of facets, weighted like the facets */
    vec3 Bw = normalize(cross(Nw, mtT)), acc = vec3(0.); float sum = 0., j = mtJ * .5, wide = max(material.roughness, .98 * sqrt(mtFan / float(MT_LOOKS)));          /* each look is as wide as the step to the next one, so that no edge is seen seven times */
    for (int i = -MT_LOOKS; i <= MT_LOOKS; i++) { float t = (float(i) + j) / float(MT_LOOKS), g = exp(-t * t * 2.2); vec3 Nf = normalize(Nw + Bw * t * mtFan); acc += g * mtSee(vMw, reflect(-Vw, Nf), wide); sum += g; }
    radiance += acc / sum * so;
  #else
    vec3 Rw = reflect(-Vw, Nw); Rw = normalize(mix(Rw, Nw, pow4(material.roughness)));
    #ifdef MT_FLOOR
      radiance += mtMirror(vMw, reflect(-Vw, Nw), sky(Rw)) * so;
    #else
      radiance += mtSee(vMw, Rw, material.roughness) * so;
    #endif
  #endif
  #ifdef USE_CLEARCOAT
    if (material.clearcoat > 1e-4) { vec3 Nc = transformNormalByInverseViewMatrix(geometryClearcoatNormal, viewMatrix); clearcoatRadiance += mtSee(vMw, reflect(-Vw, Nc), material.clearcoatRoughness) * so; }
  #endif
}
#else
  #include <lights_fragment_maps>
#endif
`;

/* ---------- the kinds: one piece of shader for each family of materials ----------
   A, B, C: up to four numbers each, in the order given here. tint, tint2: further colours. axis: the axis of the object that the pattern follows */
const KIND = {
  /* Lacquer, moulded plastic, powder coat, rubber, glaze.
     A   waves of the clear coat, depth of the texture, spread of roughness, spread of tone. A material made without a texture does not get one by with({ A }): the texture needs the flag MT_TEX
     B   tiles per metre of the waves, of the texture, of the clouds; hairlines
     C   dust at grazing angles; 1: the glow is brightest from straight ahead; iron specks; the tile of the waves is read so many sizes smaller, which leaves only the slowest waves */
  coat: /* glsl */`
    vec4 m = mtN(mtTri(mtMix, s.p, s.w, mtB.z)); float hair = m.z / 6. + .5;
    s.color *= 1. + m.x * mtA.w; s.rough *= 1. + (m.x * .4 + m.y * .3 + m.w * .14) * mtA.z;
    if (mtTex) { vec3 g = mtFine(s.p, s.w, mtB.y); s.grad += g * mtA.y; s.coatGrad += g * mtA.y * .35; }
    #ifdef USE_CLEARCOAT
      if (s.coat > 1e-4) { s.coatGrad += mtPeel(s.p, s.w, mtB.x, mtC.w) * mtA.x; s.coatRough *= 1. + (m.w * .22 + m.x * .4) * mtA.z; s.coatRough += hair * hair * .10 * mtB.w; }
    #endif
    if (mtC.z > 0.) { float d = 0.; { vec4 g = mtTri(mtMix, s.p, s.w, 27.); d = smoothstep(2.0, 2.7, (g.y - .5) * 6. + .35 * m.x); } s.color *= 1. - .62 * d * mtC.z; }
    float e = 1. - s.nv; e *= e; s.color += (vec3(.30, .32, .35) * mtC.x) * e * e;
    if (mtC.y > 0.) { float n2 = s.nv * s.nv, hot = max(s.glow.r, max(s.glow.g, s.glow.b)); s.glow = s.glow * (.30 + 1.0 * n2) + vec3(.62, .80, 1.) * hot * .55 * n2 * n2 * n2; }`,
  /* Bare metal with the marks of the tool that made it.
     A   slope of the marks, how far they fan out, spread of roughness, hairlines
     B   tiles per metre along the marks, across them, of the clouds; half the number of tiles once round a turned part
     C   spread of tone; direction of the marks; how uneven the face is. The direction is 0: round the axis of a turned part, else along the first texture coordinate, or 1: along tint2, which
         is a direction [x, y, z] in the object here. Without texture coordinates tint2 counts as well */
  metal: /* glsl */`
    vec4 m = mtN(mtTri(mtMix, s.p, s.w, mtB.z)); float hair = m.z / 6. + .5;
    vec3 q0 = dFdx(s.p), q1 = dFdy(s.p); vec2 t0 = dFdx(vMuv), t1 = dFdy(vMuv); vec3 T = q0 * t1.y - q1 * t0.y; float turned = 0., along;
    if (dot(T, T) < 1e-30 || mtC.y > .5) T = mtTint2; T = normalize(T - s.n * dot(T, s.n) + 1e-9);
    /* a turned part: its marks run round one of the axes of the object. Which one shows in how the face bends along the marks: as much as a circle round that axis does */
    if (mtC.y < .5) {
      float qa = dot(q0, T), qb = dot(q1, T), bend = abs(qa) > abs(qb) ? dot(dFdx(s.n), T) / qa : dot(dFdy(s.n), T) / (abs(qb) > 1e-9 ? qb : 1e-9), best = .75; vec3 T0 = T;
      for (int i = 0; i < 3; i++) {
        vec3 a = i == 0 ? vec3(1., 0., 0.) : i == 1 ? vec3(0., 1., 0.) : vec3(0., 0., 1.), o = s.p - a * dot(s.p, a), c = cross(a, o); float r = max(length(o), 1e-6); c /= r;
        float fit = abs(dot(T0, c)) - abs(dot(c, s.n)) - min(abs(bend * r - dot(s.n, o) / r), 1.); if (fit > best) { best = fit; T = c; turned = float(i + 1); }
      }
    }
    vec3 B = normalize(cross(s.n, T)); float over = dot(s.p, B);
    vec2 da = vec2(dot(q0, T), dot(q1, T)), dv = vec2(dFdx(over), dFdy(over)) * mtB.y;
    if (turned > .5) { vec2 c = turned > 2.5 ? s.p.xy : turned > 1.5 ? s.p.xz : s.p.yz; float k = 2. * mtB.w / (2. * PI); along = atan(c.y, c.x) * k; da *= k / max(length(c), 1e-4); } else { along = dot(s.p, T) * mtB.x; da *= mtB.x; }
    vec4 l = mtN(textureGrad(mtPic, vec2(along + .13, over * mtB.y), vec2(da.x, dv.x), vec2(da.y, dv.y)));
    s.grad += B * (l.y * .8 + l.z * .12) * mtA.x; s.T = T; s.brush = l.x * .30 + l.z * .22;
    /* a ground face is never quite flat: what it mirrors swims a little */
    if (mtC.z > 0.) s.grad += mtPeel(s.p, s.w, 3.7, 4.6) * mtC.z;
    s.rough *= 1. + (m.x * .4 + l.x * .2) * mtA.z; s.rough += hair * mtA.w * .10; s.color *= 1. + (m.x * .5 + l.z * .5) * mtC.x - hair * mtA.w * .10;`,
  /* Solid wood. tint: colour of the dark part of a ring. axis: the grain. off: metres, another place in the trunk.
     A   width of a stave and length of a piece in it, metres, 0: one piece; distance between the rings, metres; how strong the rings are
     B   the marks, 0: flecks of beech, 1: pores of walnut; depth of the pores, spread between the staves, strength of the fibres */
  wood: /* glsl */`
    vec3 p = mtAxis * (s.p + mtOff), n = mtAxis * s.n; float px = length(fwidth(p)); p.y -= floor(p.y / .25 + .5) * .25;
    float wd = mtA.x > 0. ? mtA.x : 10., kz = floor(p.z / wd + .5), fz = p.z - kz * wd, h1 = mtHash(kz * 3.17 + 1.3), len = mtA.y, kx = len > 0. ? floor(p.x / len + h1 * 5.) : 0., h = mtHash(kz * 7.31 + kx * 13.7 + 2.9), h2 = mtHash(h * 91.7 + 3.3), h3 = mtHash(h * 57.3 + 9.1);
    float X = p.x + h * 3.7, end = smoothstep(.55, .8, abs(n.x)), kind = mtB.x; bool lying = abs(n.y) > abs(n.z);
    vec4 b = mtN(texture2D(mtPic, vec2(X * 1.1, (fz + p.y * .6) * 2.7 + h2)));
    /* fibres run along the trunk; three sizes of them */
    vec2 q = lying ? vec2(X, fz + h * .31) : vec2(X, p.y + h2 * .29); vec4 t = texture2D(mtPic, q * vec2(6.1, 23.)), t2 = texture2D(mtPic, q * vec2(2.3, 9.1) + .4), t3 = texture2D(mtPic, q * vec2(.9, 3.3) + .8);
    float fi = (t.x - .5) * 6., fi2 = (t2.x - .5) * 6., fi3 = (t3.x - .5) * 6.;
    /* rings about a heart that lies outside the board, a little different for every stave. The trunk is neither round nor straight, and along the fibres the edge of a ring is ragged */
    vec2 heart = vec2(-.040 - .10 * h, (h2 - .5) * .12), d = vec2(p.y, fz) - heart; float r = length(d) + b.w * .0024 + .007 * (h3 - .5) * sin(X * 5.3 + h * 6.) + (fi * .00010 + fi2 * .00028 + fi3 * .00045) * (1. - end) + (texture2D(mtMix, p.yz * 31.).y - .5) * .0005 * end;
    float ring = r / mtA.z, w = mix(.75, 1.3, mtHash(floor(ring) * 1.31 + h * 7.)), f = fract(ring), aa = mt01(1.6 - px / mtA.z * 1.6), late = (pow(f, mix(2.6, 1.7, kind)) * (1. - smoothstep(.90, 1., f)) - .22) * aa * w;
    float tone = late * mtA.w + (fi * .050 + fi2 * .060 + fi3 * .045) * mtB.w * (1. - end * .8) + b.x * .012 + (h - .5) * mtB.z;
    /* rays: on a cut end fine lines run from the heart outwards */
    float ray = (texture2D(mtPic, vec2(r * 2.3, atan(d.y, d.x) * 4.)).x - .5) * 6. * end;
    vec3 c = mix(s.color, mtTint, mt01(tone + .42 + ray * .07)); c *= mix(vec3(1.), vec3(1.05, .985, .92), (h3 - .5) * 1.3);
    /* beech: short dark spindles; walnut: long open pores; on a cut end the pores are dots */
    float fleck = mt01(t.y * .9 + t2.y * .35), pore = mt01(t.z * .9 + t2.z * .5), dots = smoothstep(.5, 2.3, (texture2D(mtMix, p.yz * 23.).y - .5) * 6.); float marks = mix(mix(fleck, pore, kind), dots * mix(.35, .8, kind), end);
    c = mix(c, mtTint * mix(vec3(.50, .40, .34), vec3(.42, .38, .36), kind), marks * mix(.58, .62, kind)); c *= mix(1., .72, end); s.color = c;
    s.rough *= 1. + fi * .035 + marks * .30 + end * .25 - late * .10; vec3 across = lying ? vec3(0., 0., 1.) : vec3(0., 1., 0.); s.grad += (across * (1. - end) * (fi * .010 + fi2 * .008 + marks * .06)) * mtAxis * mtB.y;
    /* joints between the staves */
    if (mtA.x > 0.) { float g = min(abs(fz - wd * .5), abs(fz + wd * .5)), gx = 1.; if (len > 0.) { float u = fract(p.x / len + h1 * 5.); gx = min(u, 1. - u) * len; } float w0 = max(px * .6, .00010); s.color *= 1. - .42 * (1. - smoothstep(0., w0 * 2., min(g, gx))) * min(1., .00022 / w0); }`,
  /* Cloth. tint: colour of the stripes.
     A   width of 16 threads, metres; slope of the threads, spread of tone, fuzz
     B   1: laid along the texture coordinates, which have to be metres, 0: along the object; strength of the stripes, their distance from the middle line, metres */
  cloth: /* glsl */`
    vec2 q; vec3 e0, e1; vec3 a = abs(s.n);
    if (mtB.x > .5) { q = vMuv; vec3 q0 = dFdx(s.p), q1 = dFdy(s.p); vec2 t0 = dFdx(vMuv), t1 = dFdy(vMuv); float det = sign(t0.x * t1.y - t1.x * t0.y); e0 = normalize((q0 * t1.y - q1 * t0.y) * det + 1e-9); e1 = normalize((q1 * t0.x - q0 * t1.x) * det + 1e-9); }
    else if (a.y > a.x && a.y > a.z) { q = s.p.xz; e0 = vec3(1., 0., 0.); e1 = vec3(0., 0., 1.); } else if (a.x > a.z) { q = s.p.zy; e0 = vec3(0., 0., 1.); e1 = vec3(0., 1., 0.); } else { q = s.p.xy; e0 = vec3(1., 0., 0.); e1 = vec3(0., 1., 0.); }
    vec4 c = mtN(texture2D(mtMix, q * 6.1)); vec2 u = q / mtA.x + c.xw * .006; vec4 t = texture2D(mtPic, u); vec2 g = (t.xy - .5) * 6.;
    /* every thread of the whole cloth has its own tone, so the tile is not seen */
    vec2 id = floor(u * 16.), fw = fwidth(u * 16.); float near = mt01(1.5 - max(fw.x, fw.y) * 1.6), tone = (mix(mtHash(id.x * 1.7 + 3.), mtHash(id.y * 2.3 + 11.), step(.5, t.w)) - .5) * near, slub = mtN(texture2D(mtMix, vec2(q.x * 2.1, q.y * 31.))).x * .5 + mtN(texture2D(mtMix, vec2(q.x * 29., q.y * 1.9))).x * .5;
    s.grad += (e0 * g.x + e1 * g.y) * mtA.y; s.ao = mix(1., .60 + .50 * t.z, near); s.color *= 1. + (tone * 1.1 + slub * .35 + c.x * .16) * mtA.z; s.color *= mix(1., .76 + .32 * t.z, near * .8);
    if (mtB.y > 0.) { float x = abs(q.y) - mtB.z, f = max(fwidth(q.y), .0004), st = mt01((.00325 - abs(x)) / f + .5) + mt01((.0012 - abs(x - .0085)) / f + .5) * min(1., .0024 / f); s.color = mix(s.color, mtTint * (.7 + .5 * t.z), mt01(st) * mtB.y); }
    float e = 1. - s.nv; s.color *= 1. + mtA.w * e * e * 1.6; s.rough = 1.;`,
  /* Stone and ceramic. tint: colour of the middle grains, tint2: of the light ones.
     A   tiles per metre, share of the middle grains, share of the light grains, how differently the grains shine
     B   not used, clouds, spread of the polish, mica
     C   1: on a screen with one pixel for each CSS pixel (mtDots) the grains melt together as soon as a pixel is as wide as one of them. This keeps a light stone with dark grains calm */
  stone: /* glsl */`
    vec3 a = abs(s.n); vec2 q = a.y > a.x && a.y > a.z ? s.p.xz : a.x > a.z ? s.p.zy : s.p.xy; vec4 c = mtN(texture2D(mtMix, q * 1.9)); float px = length(fwidth(q)) * mtA.x * 42., near = mt01(1.5 - px * 1.2) * (1. - mtC.x * (1. - smoothstep(1.2, 1.7, mtDots)) * smoothstep(.55, 1.05, px)), nearer = mt01(1.5 - px * 2.);
    vec2 q2 = mat2(.81, .59, -.59, .81) * q * .77 + .31; float pick = smoothstep(-.25, .25, c.x + (texture2D(mtMix, q * 23.).y - .5) * 5.);
    vec4 t = mix(texture2D(mtPic, q * mtA.x), texture2D(mtPic, q2 * mtA.x), step(.5, pick)), f = texture2D(mtPic, q2 * mtA.x * 2.7);
    float in1 = (texture2D(mtMix, q * 41.).y - .5) * 6. * nearer, g = mt01(t.x + in1 * .045), h = fract(t.x * 7.31 + .13), body = smoothstep(.02, .22, t.y + in1 * .02), mid = smoothstep(1. - mtA.y - .10, 1. - mtA.y + .06, g) * body, light = smoothstep(1. - mtA.z - .01, 1. - mtA.z + .01, h) * body, dust = smoothstep(.90, .96, f.x);
    /* what all grains together look like from afar */
    mid = mix(mtA.y, mid, near); light = mix(mtA.z, light, near); dust = mix(.07, dust, nearer);
    s.color = mix(s.color, mtTint, mid * .8 + dust * .30); s.color = mix(s.color, mtTint2, light * .8); s.color *= 1. + c.x * mtB.y + (g - .5) * .22 * near;
    s.rough *= 1. + ((g - .5) * mtA.w + (texture2D(mtMix, q * 17.).y - .5) * .3) * near + c.x * mtB.z; s.metal = light * mtB.w * step(.7, fract(t.x * 13.7)) * near;`,
  /* The floor of moods.mjs: dark, smooth, and with distance it becomes the backdrop. For that it needs mt.more: { uniforms, head, last }, values and shader text of the backdrop.
     A   spread of roughness, spread of tone, distance from the middle where the fading starts and where it ends, metres
     B   clouds, tiles per metre
     C   middle of the ball of the backdrop, its radius */
  floor: /* glsl */`
    vec4 m = mtN(texture2D(mtMix, vMw.xz * mtB.x)), m2 = mtN(texture2D(mtMix, vMw.zx * mtB.x * .23 + .3)); float near = mt01(1.4 - length(fwidth(vMw.xz)) * 90.);
    s.rough *= 1. + (m2.x * .55 + m.x * .35 + m.y * .6 * near) * mtA.x; s.color *= 1. + (m2.x + m.x * .5) * mtA.y;`,
  /* Clear plastic and glass, without a second look at the picture behind, see CLEAR_OUT. tint: colour of the light that comes through.
     A   how narrow the edge is, how dense it is, density of the wall itself, strength of the mirror image */
  clear: /* glsl */`
    s.color = vec3(0.); s.metal = 0.; s.alpha = mtA.z;`,
  /* A coloured liquid: light goes in at the top and comes out everywhere, deeper in colour where the way is long, see LIQUID.
     A   strength of the light that wanders about in it */
  liquid: /* glsl */`
    s.glow = max(s.color, .004); s.color = vec3(0.); s.rough = .04;`,
  /* Skin of a lemon. axis: from tip to tip. tint: colour of the tips.
     A   tiles per metre of the pores, their depth, length from tip to tip, metres. The brown spot of the stalk begins 35 mm from the middle: this number stands in the shader */
  lemon: /* glsl */`
    vec3 p = mtAxis * s.p; vec3 q = s.p * mtA.x; vec4 a = texture2D(mtPic, q.yz), b = texture2D(mtPic, q.zx + .37), c = texture2D(mtPic, q.xy + .71);
    s.grad += mtSlope(mtN(a).zw, mtN(b).zw, mtN(c).zw, s.w) * mtA.y; vec4 m = mtN(mtTri(mtMix, s.p, s.w, 14.)); float tip = smoothstep(.72, 1., abs(p.x) / (mtA.z * .5));
    s.color = mix(s.color, mtTint, mt01(.18 + m.x * .16 + tip * .5)); s.color *= .93 + .14 * (a.y * s.w.x + b.y * s.w.y + c.y * s.w.z); s.color = mix(s.color, vec3(.16, .11, .03), smoothstep(-.0348, -.0353, p.x) * .8); s.rough *= 1. + m.w * .12 + m.x * .12; s.glow = s.color * vec3(1.15, .85, .25) * .13;`,
  /* Rind of a watermelon. axis: its long axis. tint: colour of the light stripes.
     A   half its length, metres; half its thickness, not used; number of stripes */
  rind: /* glsl */`
    vec3 p = mtAxis * s.p; float an = atan(p.z, p.y), t = p.x / mtA.x; vec4 m = mtN(mtTri(mtMix, s.p, s.w, 9.)), m2 = mtN(mtTri(mtMix, s.p, s.w, 31.));
    float v = cos(an * mtA.z + m.x * .85 + m2.x * .42 + sin(t * 9. + an * 3.) * .35), k = smoothstep(-.15, .42, v + m2.y * .16), pole = smoothstep(.86, 1., abs(t));
    vec4 c = mtTri(mtPic, s.p, s.w, 27.); float net = 1. - smoothstep(.02, .16, c.y); s.color = mix(s.color, mtTint, k * (1. - pole) * (.86 - net * .13)); s.color *= 1. + m.x * .07 + m2.x * .06; s.rough *= 1. + m.w * .22;`,
  /* Flesh of a watermelon, right at every cut: red heart, pale rim, green skin; the seeds lie in rings along the length. axis: its long axis. tint: the paler red, tint2: the white of the rim.
     A   half its length, half its thickness, metres */
  flesh: /* glsl */`
    vec3 p = mtAxis * s.p; float R = mtA.y * sqrt(max(1e-4, 1. - p.x * p.x / (mtA.x * mtA.x)));
    #ifdef MT_DISC
      R = length(p.yz) / max(1e-4, length(vMuv - .5) * 2.); p.x = mtOff.x;
    #endif
    float r = length(p.yz) / R, an = atan(p.z, p.y); vec4 m = mtN(texture2D(mtMix, p.yz * 21.)), m0 = mtN(texture2D(mtMix, p.yz * 6. + p.x * 3.));
    vec4 c = texture2D(mtPic, vec2(r * R * 9., an * 1.9) + p.x * 7.), c2 = texture2D(mtPic, p.yz * 26. + p.x * 11.); float w = m0.x * .006 + m.x * .004, rr = r + w;
    vec3 heart = s.color * (1. + m0.x * .10 + (c2.x - .5) * .22), k = mix(heart, mtTint, smoothstep(.62, .90, rr) * .75); k = mix(k, mtTint2, smoothstep(.865, .925, rr)); k = mix(k, vec3(.35, .48, .16), smoothstep(.935, .968, rr) * .8); k = mix(k, vec3(.015, .06, .014), smoothstep(.972, .985, rr));
    /* cells catch the light; the flesh is a little hollow round the seeds */
    s.grad += mtAxis[0] * 0. + (vec3(0., mtN(c2).z, mtN(c2).w) * .10 * (1. - smoothstep(.85, .93, rr))) * mtAxis; s.rough = mix(.30, .5, smoothstep(.8, .95, rr)) * (1. + m.y * .12);
    float seed = 0.; for (int i = 0; i < 2; i++) { float ring = .50 + .20 * float(i), na = 13. + 5. * float(i), ka = floor(an / 6.2832 * na + .5), hx = mtHash(ka * 3.1 + float(i) * 17.), kx = floor(p.x / .011 + hx), h = mtHash(ka * 7.7 + kx * 3.3 + float(i) * 5.); vec3 q = vec3((p.x / .011 + hx - kx - .5) * .011, r * R - (ring + (h - .5) * .12) * R, (an - (ka + (h - .5) * .5) / na * 6.2832) * r * R); q /= vec3(.0024, .0043, .0021); q.z *= 1. + q.y * .28; float dd = length(q); seed = max(seed, smoothstep(1.02, .94, dd) * step(.25, h)); k *= 1. - .22 * smoothstep(1.9, 1., dd) * step(.25, h); s.rough *= 1. - .3 * smoothstep(1.6, 1., dd); }
    s.grad *= 1. - seed; s.color = mix(k, vec3(.012, .006, .004), seed); s.rough = mix(s.rough, .24, seed); s.glow = s.color * (1. - seed) * vec3(1., .55, .5) * .16;`
};
/* What a clear material writes: mirror image and edge on top of what is already there. The canvas adds display values, not light. So what a layer adds is turned into the step that it makes there;
   the light behind it is read from the environment map. Without this many thin layers would turn milky */
const CLEAR_IN = /* glsl */`vec3 geometryViewDir = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition); material.dfg = texture2D(dfgLUT, vec2(material.roughness, saturate(dot(normal, geometryViewDir)))).rg;`;
const CLEAR_OUT = /* glsl */`
{
  vec3 Nw = transformNormalByInverseViewMatrix(normal, viewMatrix), Vw = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix); float nv = saturate(abs(dot(Nw, Vw))), e = pow(1. - nv, mtA.x), body = mtA.z;
  vec3 thru = mtSee(vMw, normalize(refract(-Vw, Nw, .69) - Nw * .35), .22) * mtTint; float a = saturate(e * mtA.y + body), fr = max3(material.dfg.x * material.specularColor + material.dfg.y);
  outgoingLight = mtSee(vMw, reflect(-Vw, Nw), material.roughness) * fr * mtA.w + thru * a * mix(.5, 1., e);
  float t = 1. - saturate(a + fr); diffuseColor.a = 1. - t;
  if (linearToOutputTexel(vec4(.2)).r > .3) {
    vec3 back = max(mtSee(vMw, -Vw, .4), .004); float td = pow(t, .4167); diffuseColor.a = 1. - td;
    outgoingLight = sRGBTransferEOTF(vec4(max(sRGBTransferOETF(vec4(back * t + outgoingLight, 1.)).rgb - sRGBTransferOETF(vec4(back, 1.)).rgb * td, 0.), 1.)).rgb;
  }
}
gl_FragColor = vec4(outgoingLight, diffuseColor.a);`;

/* kinds that let some light pass under their skin: their glow follows the light that arrives. Of these names KIND has flesh and lemon */
const GLOWS = new Set(['flesh', 'juice', 'pulp', 'lemon', 'apple']);
/* A body of coloured liquid. It is a lens: the room behind it appears turned over, drawn towards its edge. The longer the way of the light, the deeper the colour */
const LIQUID = /* glsl */`vec3 outgoingLight = totalSpecular;
#ifdef ENVMAP_TYPE_PMREM
{
  vec3 k = totalEmissiveRadiance, Nw = transformNormalByInverseViewMatrix(normal, viewMatrix), Vw = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix); float nv = saturate(dot(Nw, Vw)), b = sqrt(max(0., 1. - nv * nv)), sr = b / 1.34, cr = sqrt(1. - sr * sr);
  vec3 side = Nw - Vw * nv; float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.); float turn = 2. * (asin(min(b, 1.)) - asin(sr)); vec3 D = normalize(-Vw * cos(turn) - side * sin(turn));
  float top = smoothstep(.75, .95, Nw.y); vec3 deep = exp(-(1. - k) * (.6 + 3.4 * cr * (1. - .5 * top))), thin = exp(-(1. - k) * .8);
  vec3 up = mtAmbient(vMw, vec3(0., 1., 0.)), in0 = (mix(up, vec3(dot(up, vec3(.33))), .4) + mtKeyE * (.15 + .75 * mtVis)) * RECIPROCAL_PI;
  /* light that wanders about in it: strongest near the wall where it came in, weaker in the middle */
  vec2 kh = normalize(mtKey.xz + 1e-5), nh = Nw.xz / max(length(Nw.xz), 1e-4); float wall = saturate(.5 - .5 * dot(nh, kh)) * (1. - top) + top * .35; vec3 milk = k * mix(deep, thin, .35 + .65 * b) * in0 * mtA.x * mix(.50, 1.8, wall * wall * wall) * mix(.52, 1.75, b * b);
  totalEmissiveRadiance = vec3(0.);
  /* seen from above the way down is longer and the light has gone; close to the worktop less light gets in */
  float low = mtBench.z > 0. ? mix(.55, 1., smoothstep(0., .013, abs(vMw.y - mtBenchL.w))) : 1.;
  outgoingLight += milk * mix(1., .36, top) * low + mtSee(vMw, D, .30) * k * deep * 1.5 * (1. - top) + mtSee(vMw, normalize(D + vec3(0., .5, 0.)), .5) * k * deep * .4;
}
#endif`;
/* PLACE, in the vertex shader. vMp: place in the object in metres, with the scale of the object; copies of one shape (InstancedMesh) each get their own piece of the pattern. vMw: place in the world */
const VARY = 'varying vec3 vMp; varying vec3 vMn; varying vec3 vMw; varying vec2 vMuv;\n';
const PLACE = /* glsl */`
{ float k = length(modelMatrix[0].xyz); vMp = transformed * k; vMn = objectNormal; vMuv = uv; vec4 q = vec4(transformed, 1.);
#ifdef USE_BATCHING
  q = batchingMatrix * q;
#endif
#ifdef USE_INSTANCING
  q = instanceMatrix * q; vMp += instanceMatrix[3].xyz;
#endif
vMw = (modelMatrix * q).xyz; }
`;
const swap = (s, a, b) => { if (!s.includes(a)) { console.warn('materials.mjs: this three.js has no ' + a); return s; } return s.replace(a, () => b); };
/* Puts the shader together. sh: what three.js hands to onBeforeCompile, m: the Surface, one: this is the program that all materials of the kind share. NUMBERS: the flags that are numbers there */
const NUMBERS = ['MT_TEX', 'MT_FREE'];
function patch(sh, m, one) {
  const x = m.mt, T = pictures(), u = sh.uniforms, all = less ? [...x.flags.filter((n) => n !== 'MT_TEX'), 'MT_LIGHT'] : x.flags, has = NUMBERS.map((n) => all.includes(n)), f = all.filter((n) => !NUMBERS.includes(n)); if (one) u.mtHas = { value: has.map(Number) }; Object.assign(u, room, { mtDots: { value: 1 }, mtMix: { value: T.mix }, mtRel: { value: T.relief }, mtPic: { value: T[x.pic] || T.line }, mtA: { value: x.A }, mtB: { value: x.B }, mtC: { value: x.C }, mtTint: { value: x.tint }, mtTint2: { value: x.tint2 }, mtOff: { value: x.off }, mtAxis: { value: x.axis } });
  sh.vertexShader = swap(swap(sh.vertexShader, '#include <common>', '#include <common>\n' + VARY), '#include <project_vertex>', '#include <project_vertex>\n' + PLACE);
  let s = sh.fragmentShader;
  s = swap(s, '#include <common>', '#include <common>\n' + f.map((d) => '#define ' + d + '\n').join('') + (one ? 'uniform vec2 mtHas;\n#define mtTex (mtHas.x > .5)\n#define mtFree (mtHas.y > .5)\n' : `#define mtTex ${has[0]}\n#define mtFree ${has[1]}\n`) + COMMON + (f.includes('MT_BRUSH') ? 'vec3 mtT = vec3(1., 0., 0.); float mtJ = 0.; float mtFan = 0.;\n' : ''));
  s = swap(s, '#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT);
  s = swap(s, '#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
    mtPx = dFdx(vMp); mtPy = dFdy(vMp); MtS s; s.p = vMp; s.n = normalize(vMn) * (gl_FrontFacing ? 1. : -1.); s.w = mtW3(s.n); s.v = normalize(cameraPosition - vMw); s.nv = saturate(dot(normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), normalize(vViewPosition)));
    s.color = diffuseColor.rgb; s.rough = roughnessFactor; s.metal = metalnessFactor; s.grad = vec3(0.); s.coatGrad = vec3(0.); s.coat = 0.; s.coatRough = 0.; s.glow = totalEmissiveRadiance; s.ao = 1.; s.T = vec3(1., 0., 0.); s.brush = 0.; s.alpha = diffuseColor.a;
    #ifdef USE_CLEARCOAT
      s.coat = clearcoat; s.coatRough = clearcoatRoughness;
    #endif
    {${KIND[x.kind]}}
    diffuseColor.rgb = max(s.color, 0.); roughnessFactor = clamp(s.rough, .03, 1.); metalnessFactor = s.metal; totalEmissiveRadiance = s.glow; mtAo = s.ao;`);
  s = swap(s, '#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
    { vec3 g = normalMatrix * s.grad; normal = normalize(normal - (g - normal * dot(g, normal))); }
    #ifdef MT_BRUSH
      mtT = normalize(transformNormalByInverseViewMatrix(normalMatrix * s.T, viewMatrix)); mtJ = s.brush; mtFan = mtA.y;
    #endif`);
  s = swap(s, '#include <clearcoat_normal_fragment_maps>', /* glsl */`#include <clearcoat_normal_fragment_maps>
    #ifdef USE_CLEARCOAT
      { vec3 g = normalMatrix * s.coatGrad; clearcoatNormal = normalize(clearcoatNormal - (g - clearcoatNormal * dot(g, clearcoatNormal))); }
    #endif`);
  s = swap(s, '#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
    #ifdef USE_CLEARCOAT
      material.clearcoat = saturate(s.coat); material.clearcoatRoughness = min(max(s.coatRough, .045) + geometryRoughness, 1.); material.clearcoatF0 = vec3(.05);
    #endif`);
  if (x.kind === 'clear') { s = swap(swap(swap(s, '#include <lights_fragment_begin>', CLEAR_IN), '#include <lights_fragment_maps>', ''), '#include <lights_fragment_end>', ''); s = swap(swap(s, '#include <opaque_fragment>', CLEAR_OUT), '#include <premultiplied_alpha_fragment>', ''); }
  else s = swap(s, '#include <lights_fragment_maps>', MAPS);
  if (x.more) { Object.assign(u, x.more.uniforms); s = swap(s, '#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + x.more.head); }
  if (x.kind === 'floor') {
    s = swap(s, '#include <opaque_fragment>', `{ vec3 o = cameraPosition - mtC.xyz, v = normalize(vMw - cameraPosition); float b = dot(o, v), h = sqrt(max(0., b * b - dot(o, o) + mtC.w * mtC.w)) - b; outgoingLight = mix(outgoingLight, sky(normalize(o + v * h)), smoothstep(mtA.z, mtA.w, length(vMw.xz - mtC.xz))); }
    #include <opaque_fragment>`); s = swap(s, '#include <dithering_fragment>', '#include <dithering_fragment>' + x.more.last);
  }
  if (x.kind === 'liquid') s = swap(s, 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', LIQUID);
  if (GLOWS.has(x.kind)) s = swap(s, 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', `#ifdef ENVMAP_TYPE_PMREM
    { vec3 e = mtAmbient(vMw, vec3(0., 1., 0.)) + mtKeyE * (.12 + .22 * mtVis); totalEmissiveRadiance *= mix(e, vec3(dot(e, vec3(.3, .55, .15))), .6); }
    #endif
    vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance; totalEmissiveRadiance = vec3(0.);`);
  sh.fragmentShader = s;
}

/* A physical material of one kind. o: the values of THREE.MeshPhysicalMaterial, and mt:
     kind, A, B, C, tint, tint2, axis ('x', 'y', 'z'), off       see KIND
     pic                                                         the tile for the pattern, see pictures()
     flags                                                       MT_TEX: with a texture, MT_FREE: it does not mirror the worktop, MT_BRUSH: marks of a tool, MT_FLOOR: the floor of moods.mjs,
                                                                 MT_DISC: see disc at with()
   They are kept in m.mt as vectors of three.js, and a change in them counts at once: m.mt.A.x = 0.004. A new vector in their place counts only before the first picture.
   effects.mjs, moods.mjs and rooms.mjs ask for the kind 'wood', because its colour is a mixture of color and tint */
export class Surface extends THREE.MeshPhysicalMaterial {
  constructor(o = {}) {
    const { mt = {}, ...std } = o; super(std); const v = (a, n) => { const r = [0, 0, 0, 0]; (a || []).forEach((q, i) => { r[i] = q; }); return n === 3 ? V3(r[0], r[1], r[2]) : V4(...r); }, col = (c, d) => { const k = new THREE.Color(c === undefined ? d : c); return V3(k.r, k.g, k.b); };
    this.mt = { kind: mt.kind || 'coat', pic: mt.pic || 'line', A: v(mt.A), B: v(mt.B), C: v(mt.C), tint: col(mt.tint, 0xffffff), tint2: Array.isArray(mt.tint2) ? v(mt.tint2, 3) : col(mt.tint2, 0xffffff), off: v(mt.off, 3), axis: Surface.axis(mt.axis || 'x'), flags: mt.flags || [] }; this.hook();
  }
  /* turns the object for the pattern, so that the given axis becomes the first one: along the grain, or from tip to tip */
  static axis(k) { return k === 'z' ? new THREE.Matrix3().set(0, 0, 1, 0, 1, 0, 1, 0, 0) : k === 'y' ? new THREE.Matrix3().set(0, 1, 0, 0, 0, 1, 1, 0, 0) : new THREE.Matrix3(); }
  copy(m) { super.copy(m); const x = m.mt; this.mt = { kind: x.kind, pic: x.pic, A: x.A.clone(), B: x.B.clone(), C: x.C.clone(), tint: x.tint.clone(), tint2: x.tint2.clone(), off: x.off.clone(), axis: x.axis.clone(), flags: x.flags.slice(), more: x.more }; this.hook(); return this; }
  /* The piece of shader hangs on the material itself. Whoever puts another function round onBeforeCompile has to give the material a new customProgramCacheKey as well, or three.js takes a
     program without the new text. Such a material no longer shares the program of its kind.
     one: what view.mjs needs for the shared program. key: its name; coat: all of the kind get a clear coat, if only an invisible one; own(sh): puts the shader together */
  hook() {
    const { kind, flags } = this.mt, name = (l) => 'materials.mjs ' + (less ? 'light ' : '') + kind + ' ' + l.join(' '), key = name(flags), f = (sh) => patch(sh, this); f.toString = () => key;
    f.one = { key: name(flags.filter((n) => !NUMBERS.includes(n))) + ' one', coat: kind === 'coat', own: (sh) => patch(sh, this, true) }; this.onBeforeCompile = f; this.customProgramCacheKey = () => key;
  }
  /* A copy with some values changed: M.beech.with({ axis: 'z', off: [0.3, 0, 0] }). It takes all values of THREE.MeshPhysicalMaterial, and also
     axis, off, A, B, C, tint, tint2     see KIND. In A, B and C null leaves a number as it is, and so does a shorter list. tint2 is taken as a colour: for the direction of a metal write
                                         m.mt.tint2 itself
     free                                true: it does not mirror the worktop
     disc                                true, only for flesh: the cut face is a flat CircleGeometry and is laid out by its texture coordinates; off is then another place in the fruit */
  with(o = {}) { const m = this.clone(), { axis, off, A, B, C, tint, tint2, free, disc, ...std } = o; m.setValues(std); for (const [on, f] of [[free, 'MT_FREE'], [disc, 'MT_DISC']]) if (on && !m.mt.flags.includes(f)) m.mt.flags.push(f); m.hook(); if (axis) m.mt.axis = Surface.axis(axis); if (off) m.mt.off.fromArray(off); for (const [k, a] of [['A', A], ['B', B], ['C', C]]) if (a) a.forEach((v, i) => { if (v !== undefined && v !== null) m.mt[k].setComponent(i, v); }); if (tint !== undefined) { const c = new THREE.Color(tint); m.mt.tint.set(c.r, c.g, c.b); } if (tint2 !== undefined) { const c = new THREE.Color(tint2); m.mt.tint2.set(c.r, c.g, c.b); } return m; }
}

/* light: less work for a weak graphics card: fewer looks into the environment, no texture on painted parts, no light from the rings on what is next to them. One choice for the whole page: the last
   call decides. The film does not use it */
let less = false;
export function materials({ light = false } = {}) {
  less = light;
  const before = bytes; pictures();
  const s = (o) => new Surface(o), D = THREE.DoubleSide;
  /* painted, moulded, glazed */
  const coat = (o, A, B, C, flags = []) => s({ ...o, mt: { kind: 'coat', A, B, C, flags: A[1] ? ['MT_TEX', ...flags] : flags } });
  /* the mirror of the lamp in tools.mjs shines through a picture (emissiveMap). All metal has such a picture, a white one, so that one program is enough for all of it */
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const metal = (o, A, B, C, x = {}) => s({ metalness: 1, emissiveMap: white, ...o, mt: { kind: 'metal', pic: 'line', A, B, C, flags: ['MT_BRUSH'], ...x } });
  const wood = (o, tint, A, B, x = {}) => s({ ...o, mt: { kind: 'wood', pic: 'wood', tint, A, B, axis: 'x', ...x } });
  const cloth = (o, pic, A, B, x = {}) => s({ roughness: 1, side: D, ...o, mt: { kind: 'cloth', pic, A, B, ...x } });
  const clear = (o, A, tint) => s({ color: 0x000000, roughness: 0.04, transparent: true, depthWrite: false, premultipliedAlpha: true, side: D, ...o, mt: { kind: 'clear', A, tint } });
  const liquid = (color) => s({ color, roughness: 0.05, mt: { kind: 'liquid', A: [1.15] } });

  const M = {
    /* the robot's shell: warm white lacquer under a thin clear coat */
    paint: coat({ color: 0xece8e1, roughness: 0.52, clearcoat: 1, clearcoatRoughness: 0.075 }, [0.0042, 0, 0.16, 0.005], [15, 0, 8, 0.12], [0, 0]),
    graphite: coat({ color: 0x24272e, roughness: 0.46 }, [0, 0.022, 0.10, 0.04], [15, 34, 9, 0.2], [0.20, 0]),
    shell: coat({ color: 0xe6e4df, roughness: 0.40, clearcoat: 0.35, clearcoatRoughness: 0.20 }, [0.004, 0.017, 0.12, 0.005], [15, 34, 8, 0.1], [0, 0]),
    anodized: metal({ color: 0x26375c, roughness: 0.30 }, [0.035, 0.16, 0.30, 0.5], [6, 21, 9, 2], [0.10, 0]),
    module: metal({ color: 0x8d949f, roughness: 0.27 }, [0.045, 0.20, 0.30, 0.6], [6, 21, 9, 2], [0.06, 0]),
    alu: metal({ color: 0xb9bdc3, roughness: 0.24 }, [0.05, 0.22, 0.30, 0.6], [6, 21, 9, 2], [0.05, 0]),
    ramp: metal({ color: 0x9aa0a8, roughness: 0.30 }, [0.05, 0.20, 0.35, 0.8], [6, 21, 9, 2], [0.08, 0]),
    gold: metal({ color: 0xf0b850, roughness: 0.19 }, [0.03, 0.10, 0.35, 0.5], [6, 30, 12, 1], [0.05, 0]),
    steel: metal({ color: 0xbdbebf, roughness: 0.20 }, [0.034, 0.30, 0.35, 0.8], [5, 21, 9, 2], [0.05, 0, 0.024], { tint2: [0, 1, 0] }),
    index: coat({ color: 0xf3e6c8, roughness: 0.42, emissive: 0xf0c878, emissiveIntensity: 0.35 }, [0, 0, 0.2, 0], [15, 24, 9, 0], [0, 0]),
    led: coat({ color: 0x33221a, roughness: 0.34, emissive: 0xff8a2a, emissiveIntensity: 0 }, [0, 0, 0.2, 0], [15, 24, 9, 0], [0, 1]),
    lens: coat({ color: 0x141922, roughness: 0.10, emissive: 0xe6efff, emissiveIntensity: 0 }, [0, 0, 0.2, 0], [15, 24, 9, 0], [0, 0]),
    bead: coat({ color: 0xf6e4bd, roughness: 0.22, emissive: 0xffb45a, emissiveIntensity: 0.18 }, [0, 0, 0.3, 0.05], [15, 24, 20, 0], [0, 0]),
    signal: coat({ color: 0x0a1a3c, roughness: 0.30, emissive: 0x3d86ff, emissiveIntensity: 1.9 }, [0, 0, 0.2, 0], [15, 24, 9, 0], [0, 1]),
    /* dark stone, and what is made of sheet metal, rubber and plastic */
    deck: s({ color: 0x0e131c, roughness: 0.40, mt: { kind: 'stone', pic: 'cell', A: [19, 0.26, 0.020, 0.30], B: [0, 0.07, 0.03, 0.3], tint: 0x1d2735, tint2: 0x5d6c82 } }),
    slate: coat({ color: 0x1a202c, roughness: 0.50, clearcoat: 0.25, clearcoatRoughness: 0.38 }, [0.012, 0.050, 0.08, 0.02], [22, 17, 8, 0.1], [0.10, 0]),
    rubber: coat({ color: 0x1b1d21, roughness: 0.56 }, [0, 0.026, 0.08, 0.06], [15, 34, 11, 0], [0.36, 0]),
    cable: coat({ color: 0x171f30, roughness: 0.46 }, [0, 0.03, 0.10, 0.05], [15, 34, 11, 0], [0.2, 0]),
    wood: wood({ color: 0xdcb68c, roughness: 0.50 }, 0xb07f55, [0, 0, 0.0034, 0.50], [0, 1, 0, 1]),
    floor: coat({ color: 0x0c1426, roughness: 0.55 }, [0, 0, 0.3, 0.10], [15, 24, 1.3, 0], [0, 0])
  };
  /* ---- further names. Some are a second name for the same material: a change to M.beech changes M.wood too. with({}) makes a copy ---- */
  M.robot = M.lacquer = M.paint; M.shellWhite = M.paint; M.housing = M.shell; M.contact = M.gold; M.ring = M.signal;
  M.anodizedNatural = metal({ color: 0xaab0b7, roughness: 0.27 }, [0.045, 0.20, 0.30, 0.6], [6, 21, 9, 2], [0.05, 0]);
  M.steelBrushed = metal({ color: 0xb2b3b4, roughness: 0.20 }, [0.055, 0.30, 0.35, 0.6], [3.2, 21, 9, 2], [0.06, 1], { tint2: [1, 0, 0] });
  M.steelPolished = metal({ color: 0xc4c5c6, roughness: 0.10 }, [0.010, 0.05, 0.6, 0.9], [5, 21, 9, 2], [0.03, 0], { tint2: [0, 0, 1] });
  M.blade = metal({ color: 0xc6c7c9, roughness: 0.16 }, [0.034, 0.32, 0.35, 0.6], [6, 21, 9, 2], [0.05, 1, 0.024], { tint2: [0, 1, 0] });
  M.sole = metal({ color: 0xc0c1c2, roughness: 0.12 }, [0.020, 0.12, 0.45, 0.9], [4, 21, 9, 2], [0.04, 1], { tint2: [0, 1, 0] });
  M.cotton = cloth({ color: 0xdedbd3 }, 'cotton', [0.0112, 0.34, 0.12, 0.9], [1, 0]);
  M.linen = cloth({ color: 0xc9bda6 }, 'linen', [0.0125, 0.42, 0.30, 0.8], [1, 0.9, 0.040], { tint: 0x1d3f86 });
  M.beech = M.wood; M.board = wood({ color: 0xdeb98f, roughness: 0.48 }, 0xb28257, [0.042, 0, 0.0032, 0.48], [0, 1, 0.42, 1]);
  M.beechTop = wood({ color: 0xdab488, roughness: 0.42 }, 0xae7e52, [0.043, 0.46, 0.0032, 0.48], [0, 0.8, 0.50, 1]);
  M.stone = M.deck; M.ceramic = s({ color: 0xb4b8be, roughness: 0.36, mt: { kind: 'stone', pic: 'cell', A: [17, 0.14, 0.05, 0.20], B: [0, 0.03, 0.03, 0], tint: 0x8f969f, tint2: 0x4d5661 } });
  M.glaze = coat({ color: 0x47699c, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 }, [0.015, 0, 0.12, 0.07], [6, 0, 12, 0.04], [0.0, 0, 1, 4.3]);
  M.clear = clear({ roughness: 0.08 }, [2.6, 0.50, 0.014, 1.2], 0xeaf3ff); M.glass = clear({ roughness: 0.035 }, [3.2, 0.85, 0.008, 1], 0xe9f5f4);
  M.liquid = liquid(0xffffff);
  M.lemonSkin = s({ color: 0xf0d51c, roughness: 0.36, mt: { kind: 'lemon', pic: 'cell', A: [19, 0.055, 0.075], tint: 0xc9b412, axis: 'y' } });
  M.melonRind = s({ color: 0x12361b, roughness: 0.30, mt: { kind: 'rind', pic: 'cell', A: [0.098, 0.064, 10], tint: 0x7a9e4e, axis: 'z' } });
  M.melonFlesh = s({ color: 0xd9283a, roughness: 0.3, mt: { kind: 'flesh', pic: 'cell', A: [0.098, 0.064], tint: 0xea6a62, tint2: 0xe8ecc9, axis: 'z' } });
  M.liquidOf = liquid;          /* M.liquidOf(colour): a liquid of any colour */
  /* M.$, hidden from loops over M: memory of the tiles in bytes, the values of the room, the tiles */
  Object.defineProperty(M, '$', { enumerable: false, value: { bytes: bytes || before, room, tiles } });
  for (const [k, m] of Object.entries(M)) if (m && m.isMaterial && !m.name) m.name = k;
  return M;
}
