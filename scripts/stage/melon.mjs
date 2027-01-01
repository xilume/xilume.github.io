/* Room 4, "kitchen": a small oval watermelon lies in a shallow hollow of a block of end grain wood, and two pieces are cut off it. Round it stand a bowl, two lemons and a towel.

     import { build } from './melon.mjs';
     const melon = build(THREE, M, F); scene.add(melon.root);        M: materials() of materials.mjs, F: the module film.mjs
     melon.set(F.world(t).kitchen);                                  the state at second t, for example { cuts: [1, 0.4], pieces: [1, 0], hold: 1 }

   build() gives { root, set, still, lift }:
     set(state)    cuts: 0: the edge of the knife rests on the rind, 1: it has reached the board. Below the edge the rind is still whole.
                   pieces: 0: the piece stands where it was cut, 1: it lies still. Such a value is turned back into the time since the piece came free, and WAY gives its place at that
                   time. So only the time counts, not the curve that film.mjs takes for the value, as long as this rises from 0 to 1 without a stop.
                   hold: 0: the melon lies one millimetre beside its place, 1: the gripper has pushed it there. It counts only before the first cut
     still         a state for a still picture
     lift          metres: so much higher than F.MELON says the melon stands, 0.0007. The film rests the knife on the rind with its edge 12.5 mm from the axis (edge in film.mjs),
                   but the teeth in tools.mjs reach only 11.8 mm (EDGE)
   form(F.MELON)   the skin of the melon as a formula, see below

   Metres, in the frame of the room: origin on the worktop in the middle of the work place, +x to the viewer's right, +y up, +z towards the viewer. F.MELON gives place, size and cuts.
   Wherever a tool touches it, the melon is the ellipsoid of F.MELON. Its belly bulges a little more and sits in the hollow, and the end with the stalk is bent to the side. */

const { PI, abs, sin, cos, asin, hypot, sqrt, min, max, floor, exp, imul } = Math, TAU = PI * 2, MM = 0.001;
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)), mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/* random numbers and smooth noise, -1..1 */
const knot = (i, j, k) => { let h = imul(i, 374761393) ^ imul(j, 668265263) ^ imul(k, 1274126177); h = imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 2147483648 - 1; };
function wave(x, y, z = 0) { const i = floor(x), j = floor(y), k = floor(z), e = (t) => t * t * (3 - 2 * t), a = e(x - i), b = e(y - j), row = (v, w) => mix(knot(i, v, w), knot(i + 1, v, w), a); return mix(mix(row(j, k), row(j + 1, k), b), mix(row(j, k + 1), row(j + 1, k + 1), b), e(z - k)); }

/* EDGE: from the axis of the knife to the tips of its teeth, as in tools.mjs. HALF: half the width of a cut, the blades are 2.3 mm thick. STRIPES: number of stripes round the melon,
   BEND: how far the end with the stalk is bent to the side, BELLY: share by which the melon is thicker below */
const EDGE = 11.8 * MM, HALF = 1.2 * MM, STRIPES = 11, BEND = 10 * MM, BELLY = 0.062;

/* the skin of the melon as a formula. Its own frame: middle at the origin, z along it, the stalk to the front. bend(z): how far it is bent to the side, radius(z): its radius there */
export function form({ a, b }) {
  const [A, B, C, D] = [[], [], [], []], S = {
    bend: (z) => (z > 0 ? BEND * (z / a) ** 2 : 0), radius: (z) => b * sqrt(max(0, 1 - (z / a) ** 2)),
    /* a point of the skin: z along, f round. The stalk grows out of a small dip */
    at(z, f, o) { const s = sin(f), r = S.radius(z), k = r * (s < 0 ? 1 + BELLY * s * s : 1); o[0] = S.bend(z) + k * cos(f); o[1] = k * s; o[2] = z > 0.9 * a ? z - 0.0019 * exp(-((r / 0.0068) ** 2)) + 0.0005 * exp(-(((r - 0.0105) / 0.0036) ** 2)) : z; return o; },
    /* its normal. g: angle along the melon, z = a sin(g) */
    normal(g, f, o) { const h = 1e-3, z = a * sin(g); S.at(z, f + h, A); S.at(z, f - h, B); S.at(a * sin(g + h), f, C); S.at(a * sin(g - h), f, D); const [x, y, w, u, v, q] = [A[0] - B[0], A[1] - B[1], A[2] - B[2], C[0] - D[0], C[1] - D[1], C[2] - D[2]], l = hypot(y * q - w * v, w * u - x * q, x * v - y * u); o[0] = (y * q - w * v) / l; o[1] = (w * u - x * q) / l; o[2] = (x * v - y * u) / l; return o; }
  };
  return S;
}

/* A surface of nets, rows x cols points each, closed to a ring unless open. at(i, j) gives [place, normal, u, v, colour]. Without a normal it is worked out from the
   triangles. back: the net is seen from the other side */
function skin(THREE) {
  const P = [], N = [], T = [], C = [], I = [];
  return {
    net(rows, cols, at, back, open) {
      const o = P.length, from = I.length; let bare = false;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const [p, n, u = 0, v = 0, c] = at(i, j); bare = !n; P.push(p[0], p[1], p[2]); if (n) N.push(n[0], n[1], n[2]); else N.push(0, 0, 0); T.push(u, v); if (c) C.push(c[0], c[1], c[2]); }
      for (let i = 0; i < rows - 1; i++) for (let j = open ? 1 : 0; j < cols; j++) { const w = o / 3 + i * cols, a = w + (j || cols) - 1, b = w + j, c = a + cols, d = b + cols; if (back) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
      if (bare) for (let t = from; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], q = P[c + 2] - P[a + 2]; for (const k of [a, b, c]) { N[k] += y * q - z * v; N[k + 1] += z * u - x * q; N[k + 2] += x * v - y * u; } }
      if (bare) for (let k = o; k < P.length; k += 3) { const l = hypot(N[k], N[k + 1], N[k + 2]) || 1; for (let e = 0; e < 3; e++) N[k + e] /= l; }
    },
    done() { const g = new THREE.BufferGeometry(), put = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); put('position', P, 3); put('normal', N, 3); put('uv', T, 2); if (C.length) put('color', C, 3); g.setIndex(I); return g; }
  };
}

/* ---------- shaders. more() adds to a material of materials.mjs. code runs after its own shader and changes the surface s, light changes the light that it gives back.
   The place is found by the line `last` in the shader of materials.mjs and by `vec3 totalSpecular` in that of three.js: when one of them changes, nothing is added, without a message ---------- */
const HEAD = /* glsl */`
/* slope of a height */
vec3 mlBump(vec3 n, float h) { vec3 a = cross(mtPy, n), b = cross(n, mtPx); float d = dot(mtPx, a); return (a * dFdx(h) + b * dFdy(h)) / (abs(d) < 1e-14 ? 1e-14 : d); }
/* noise round a middle: k times round, l tiles per metre outwards */
float mlRound(vec2 e, float k, float l) { return mtN(textureLod(mtMix, vec2(atan(e.y, e.x) / 6.28318 * k, length(e) * l), 0.)).y; }
`;
function more(m, name, code, light = '', head = '', uniforms = {}) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey() + ' ' + name, last = 'diffuseColor.rgb = max(s.color, 0.);';
  m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); Object.assign(sh.uniforms, uniforms); sh.fragmentShader = sh.fragmentShader.replace('void main() {', () => HEAD + head + 'void main() {').replace(last, () => `{ ${code} }\n    ${last}`).replace('vec3 totalSpecular', () => light + 'vec3 totalSpecular'); };
  m.customProgramCacheKey = () => key; m.name = name; return m;
}
const num = (x) => (+x).toFixed(5);

const RIND = (Q) => /* glsl */`
  s.glow = vec3(0.);
  if (vMuv.x > 1.5) {   /* the stalk */
    vec4 m = mtN(mtTri(mtMix, s.p, s.w, 55.)); s.color = mix(vec3(.14, .118, .056), vec3(.27, .205, .11), smoothstep(2.9, 2.97, vMuv.x)) * (1. + m.x * .15); s.rough = .86; s.grad = mlBump(s.n, m.x * .00005);
  } else {
    vec3 q = s.p; q.x -= ${num(BEND)} * pow(max(q.z / ${num(Q.a)}, 0.), 2.); float r = length(q.xy), an = atan(q.y, q.x) / 6.28318 * ${STRIPES}., way = asin(clamp(q.z / ${num(Q.a)}, -1., 1.)) * .08, far = smoothstep(.004, .034, r);
    vec4 m1 = mtN(mtTri(mtMix, s.p, s.w, 7.)), m2 = mtN(mtTri(mtMix, s.p, s.w, 29.)), m3 = mtN(mtTri(mtMix, s.p, s.w, 83.));
    /* stripes: each has its own width and wanders a little, its edge has teeth */
    float u = an + (m1.x * .11 + m2.x * .05) * far, k = floor(u), h = mtHash(mod(k, ${STRIPES}.) * 3.1 + 1.7), f = abs(fract(u) - .5) * 2., teeth = (texture2D(mtMix, vec2(k * .37 + u * .05, way * 13. + h)).x - .5) * .9 + (texture2D(mtMix, vec2(k * .53 + u * .11, way * 37. + h)).x - .5) * .6;
    float w = mix(.4, .6, h), e = f + (teeth + m3.x * .035) * mix(.3, 1., far), dark = 1. - smoothstep(w - .07, w + .09, e);
    /* between them a fine net of veins */
    float vein = (1. - smoothstep(.015, .13, mtTri(mtPic, s.p, s.w, 7.3).y + m3.x * .012)) * smoothstep(1.05, .35, abs(f - w) * 2.2);
    vec3 pale = mix(vec3(.3, .37, .118), vec3(.415, .44, .17), mt01(.5 + m1.x * .3 + m2.x * .1)), deep = mix(vec3(.011, .042, .0135), vec3(.026, .08, .024), mt01(.42 + m2.x * .3 + m3.x * .16));
    s.color = mix(mix(pale, vec3(.11, .2, .055), vein * .62), deep, dark);
    /* paler round the stalk; a thin grey film of wax lies over everything */
    s.color = mix(s.color, vec3(.245, .29, .1) * (1. + m2.x * .1), .78 * (1. - smoothstep(.0055, .015, r + m2.x * .0011)) * step(0., q.z)); float wax = mt01(.55 + m1.x * .35 + m1.w * .12);
    s.color = mix(s.color, vec3(.33, .37, .34), .045 * wax); s.rough = .33 + .13 * wax; s.grad = mtPeel(s.p, s.w, 5.5, 1.5) * .016 + mlBump(s.n, dark * .00003);
  }`;

/* the points of a cut bring the slow changes of colour, this adds what is smaller than 2 mm */
const FLESH = /* glsl */`
  vec3 k = diffuseColor.rgb; s.grad = vec3(0.);
  if (vMuv.x > 1.5) { s.color = k; s.rough = .3; s.coat = .9; s.coatRough = .1; s.glow = vec3(0.); }   /* a seed */
  else {
    float red = smoothstep(.008, .013, (1. - vMuv.x) * vMuv.y); vec2 e = s.p.xy, c = e + s.p.z * vec2(3.1, 1.7), c2 = mat2(.79, .61, -.61, .79) * c; float r = length(e), out1 = smoothstep(.006, .022, r);
    /* grains of three sizes, each with its own tone and a little askew, so some catch the light */
    vec3 g1 = vec3(texture2D(mtPic, c * 9.7).x, texture2D(mtPic, c2 * 21.).x, texture2D(mtPic, c.yx * 37.).x), near = clamp(1.9 - length(fwidth(e)) * vec3(1300., 2800., 5000.), 0., 1.), a = g1 * vec3(37., 53., 71.); vec2 hot = smoothstep(vec2(.95), vec2(.97), fract(g1.yz * vec2(13.7, 17.3))) * near.yz * red, o = vec2(0., 1.57);
    vec4 m1 = mtN(texture2D(mtMix, c * 11.)), m2 = mtN(texture2D(mtMix, c2 * 5.3)); float f1 = mlRound(e, 1., .8), f2 = mlRound(e, 2., 1.7), grain = dot(g1 - .5, vec3(.16, .44, .42) * near) + m2.y * .1 + (f1 * .17 + f2 * .09) * out1;
    /* paler lines between the three chambers */
    float y3 = abs(fract(atan(e.y, e.x) / 2.0944 + .22 + m1.x * .012) - .5) * 2.0944 * r, seam = exp(-y3 * y3 / 2.2e-6) * smoothstep(.62, .3, vMuv.x);
    k *= 1. + red * grain * .34; k = mix(k, k * vec3(1.4, 4.6, 3.8), red * mt01(seam * .2 + max(0., f1 * out1 - .4) * .1)); k = mix(k, k * vec3(.66, .38, .4), red * smoothstep(1.0, 2.1, m1.x + f2 * .3) * .8);
    /* red grains reach into the white; the white has fine grain and the ends of thin veins */
    k = mix(k, k * vec3(.94, .46, .42), red * (1. - red) * 3.4 * smoothstep(-.1, .1, grain + f2 * .06)); k *= 1. + (1. - red) * (m2.x * .014 + f1 * .02 + (g1.y - .5) * .08 * near.y - smoothstep(.86, .93, g1.x) * vec3(.12, .06, .14) * near.x); s.color = k;
    /* faint lines of the blade, and a film of juice over everything */
    vec2 g = (cos(a.x + o) * .05 * near.x + cos(a.y + o) * (.11 + .36 * hot.x) * near.y + cos(a.z + o) * (.12 + .6 * hot.y) * near.z) * mix(.3, 1., red) + mtN(texture2D(mtRel, c * 5.)).zw * .05 * red, w = mtN(texture2D(mtRel, c * 7.)).xy * .045; g.y += mtN(texture2D(mtRel, vec2(e.x * .6, e.y * 6. + s.p.z * 3.))).w * .022;
    s.grad = vec3(g + w, 0.); s.coatGrad = vec3(g * length(g) * 1.8 + w, 0.); s.rough = mix(.46, .38, red) + m1.w * .02; s.coat = .1 + mix(.2, .6, red) * smoothstep(-.4, 1.4, m2.x + m1.x * .4); s.coatRough = .08; s.glow = k * vec3(.1 + .2 * red, .12, .12);
  }`;
/* strong light goes deep into wet flesh and comes back spread out, so it never gets as bright as paper; its wet film mirrors lamps as white */
const DEEP = `{ vec3 q = vec3(1.), w = vec3(.4, .4, .2); totalDiffuse *= pow(max(dot(totalDiffuse, q) / dot(diffuseColor.rgb + .002, q), 1.), -.6); clearcoatSpecularDirect = vec3(dot(clearcoatSpecularDirect, w)); clearcoatSpecularIndirect = vec3(dot(clearcoatSpecularIndirect, w)); }\n`;

/* end grain: every square is the end of another stick, its year rings run down the sides as lines. SPOTS: number of places with juice */
const SPOTS = 6;
const BLOCK = (mid, W) => /* glsl */`
  vec3 b = s.p - s.n * .0045; vec2 W = vec2(${num(W[0])}, ${num(W[1])}), g = (b.xz - vec2(${num(mid[0])}, ${num(mid[1])})) / W + vec2(0., .5); g.x += mod(floor(g.y), 2.) * .5; vec2 id = floor(g), f = (g - id - .5) * W;
  float h = mtHash(id.x * 7.13 + id.y * 31.7 + 5.), h2 = mtHash(h * 91.7 + 3.3), h3 = mtHash(h2 * 57.3 + 9.1), top = smoothstep(.55, .8, abs(s.n.y)), px = length(fwidth(s.p)), ct = cos(h * 6.28318), st = sin(h * 6.28318);
  vec2 p = mat2(ct, st, -st, ct) * f + vec2(mix(.022, .085, h2), 0.), q = vec2(s.p.y + h * 3., abs(s.n.x) > abs(s.n.z) ? s.p.z : s.p.x); vec4 m = mtN(texture2D(mtMix, s.p.xz * 7.)), m2 = mtN(texture2D(mtMix, s.p.xz * 29.)), w = texture2D(mtPic, q * vec2(3.7, 17.));
  float r = length(p) + m.x * .0004 + m2.x * .00012, sp = mix(.0017, .0036, h3), y = r / sp, fy = fract(y), late = (pow(fy, 2.4) * (1. - smoothstep(.88, 1., fy)) - .2) * mt01(1.7 - px / sp * 1.8) * mix(.6, 1.3, mtHash(floor(y) + h * 9.));
  float tone = late * .66 + mix((w.x - .5) * .5 + w.z * .35, smoothstep(.7, 2.2, m2.y) * .22, top) + (h - .5) * .4;
  vec3 k = mix(vec3(.315, .212, .122), vec3(.108, .062, .032), mt01(tone + .32)) * (1. + vec3(.13, -.04, -.21) * (mtHash(h3 * 71.9 + 2.7) - .5)) * mix(1.08, .58, top);
  /* joints; on a side only those that run up */
  vec2 j = W / 2. - abs(f) + step(.5, abs(s.n.xz)) * .1; float jw = max(px * .7, .00016), up = late * .00002 * (1. - top); k *= 1. - .5 * (1. - smoothstep(jw * .5, jw * 1.6, min(j.x, j.y))) * min(1., .0003 / jw);
  s.rough = .5 + top * .08 + m.x * .035 + late * .05; s.glow = vec3(0.);
  if (top > .5) {
    /* juice: spots with a loose edge, and drops round them. The eye looks along the board, so one pixel covers more of it in depth than across: every edge is as wide as that, and a drop smaller than a pixel only tints it */
    vec2 G = s.p.xz / .0085 + 90., C = floor(G), see = abs(mtPx.xz) + abs(mtPy.xz); float a1 = mtHash(C.x * 3.7 + C.y * 19.3), a2 = mtHash(a1 * 37.1 + 2.), rr = .0005 + .0019 * a2 * a2, wet = 0.; vec2 wide = rr + see * .6;
    float drop = step(.45, a1) * smoothstep(1.1, .55, length((G - C - .5 - (vec2(a2, mtHash(a2 * 57. + 1.)) - .5) * .4) * .0085 / wide)) * rr * rr / (wide.x * wide.y);
    for (int i = 0; i < ${SPOTS}; i++) { vec4 o = mlSpot[i]; if (mlOn[i] <= 0.) continue; vec2 z = o.zw * mix(.35, 1., mlOn[i]); float dd = (length((s.p.xz - o.xy) / z) - 1.) * min(z.x, z.y) + m.x * .0024 + m2.x * .0008, e = max(.0024, 1.5 * length(see * min(z.x, z.y) / z)); wet = max(wet, max(smoothstep(e * .6, -e * .8, dd) * mix(.72, 1., smoothstep(.2, -.6, m2.x + m.y * .5)), drop * smoothstep(.02, .01, dd)) * smoothstep(0., .1, mlOn[i])); }
    k *= mix(vec3(1.), vec3(.76, .54, .48), wet); s.rough = mix(s.rough, .2, wet); up = mix(up, .0003, wet * mt01(1.4 - px / .004));
  }
  s.color = k; s.grad = mlBump(s.n, up);`;

/* ---------- WAY: how the end piece and the slice fall, worked out beforehand as solid bodies: they tip over the edge on which they stand, roll and come to rest ----------
   c: middle of the mass, metres from the middle of the melon. step: seconds from one row of k to the next; the round end piece takes more time than the flat slice. k: rows of
   six numbers: x and z of that middle (0.1 mm, from the middle of the melon), x, y, z of a unit quaternion
   (1/1000), height of the lowest point above the board (0.1 mm). The numbers belong to the size and the cuts in F.MELON. With other cuts they have to be worked out again */
const WAY = [
  { step: 0.064, c: [0.00616,-0.00105,0.07649], k: [62,765,0,0,0,140, 91,764,0,0,-27,62, 230,792,28,7,-165,0, 416,858,96,33,-349,0, 589,962,206,98,-512,1, 736,1119,376,237,-628,0, 854,1266,541,341,-681,0, 924,1414,622,450,-631,0, 934,1544,583,589,-560,0, 899,1631,461,712,-530,0, 814,1652,319,782,-532,0, 765,1672,234,834,-488,0, 743,1671,196,842,-487,0, 743,1671,194,843,-486,0] },
  { step: 0.04, c: [0.0026,-0.00148,0.0494], k: [26,494,0,0,0,18, 16,504,8,-1,8,0, -17,544,41,-4,33,0, -46,615,101,-10,56,0, -74,725,199,-19,78,0, -102,874,342,-32,100,0, -129,1039,521,-47,121,0, -133,1187,702,-125,79,0, -116,1177,637,-193,5,0, -120,1163,655,-218,21,0, -145,1153,698,-164,112,0, -137,1129,664,-195,108,0, -129,1115,672,-206,124,0, -131,1103,680,-186,163,0, -130,1097,684,-180,180,0] }
];

export function build(THREE, M, F) {
  const Q = F.MELON, { a, b, board } = Q, [x0, x1, z0, z1] = Q.wide, S = form(Q), room = F.ROOMS.find((r) => r.id === 'kitchen'), root = new THREE.Group(), p = [0, 0, 0], n = [0, 0, 0]; let dice = 0; root.name = 'melon';
  const rnd = () => (knot(++dice, 73, 7) + 1) / 2, turned = (prof, seg) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * MM, y * MM)), seg), mesh = (s, m, name, to = root) => { const o = new THREE.Mesh(s.done ? s.done() : s, m); o.name = name; o.castShadow = o.receiveShadow = true; to.add(o); return o; }, group = (to) => { const g = new THREE.Group(); to.add(g); return g; };
  /* lift: the melon stands so high that the teeth touch it where the film rests the knife. ground: height of the board, seen from the middle of the melon */
  const cut = [0, 1].map((i) => room.right.find((k) => k.cut === i)), lift = cut[0] ? F.arm(F.RIGHT, room.at + cut[0].t0 - 0.02).p[1] - EDGE - board - b - S.radius(Q.cuts[0]) : 0, ground = -b - lift;

  const spots = { mlSpot: { value: list(SPOTS, () => new THREE.Vector4()) }, mlOn: { value: new Float32Array(SPOTS) } }, mid = [(x0 + x1) / 2, (z0 + z1) / 2], stick = [(x1 - x0) / 6, (z1 - z0) / 7];
  const rindM = more(M.melonRind.with({}), 'rind', RIND(Q)), fleshM = more(M.melonFlesh.with({ color: 0xffffff, vertexColors: true, clearcoat: 1, specularIntensity: 0.3 }), 'flesh', FLESH, DEEP);
  const woodM = more(M.board.with({}), 'block', BLOCK(mid, stick), '', `uniform vec4 mlSpot[${SPOTS}]; uniform float mlOn[${SPOTS}];\n`, spots);

  /* ---------- the melon ---------- */
  const whole = group(root), pieces = [group(whole), group(whole)], hull = []; whole.position.set(Q.x, board + b + lift, Q.z);
  const R = 120, turn = (j) => (j / R - 0.25) * TAU, ang = (z) => asin(clamp(z / a, -1, 1)), top = PI / 2 - 0.002;
  function rind(from, to, rows, name, where) {
    const s = skin(THREE), front = to >= a;
    s.net(rows + 1, R, (i, j) => { const g = mix(ang(from), ang(to), i / rows); return [S.at(a * sin(g), turn(j), p), S.normal(clamp(g, -top, top), turn(j), n)]; });
    /* a dry piece of the stalk; u from 2 on tells the shader so */
    if (front) { const prof = [[5.4, -2.4], [4.1, -1], [3.2, 0.4], [2.6, 2.2], [2.5, 4.4], [2.9, 6.7], [2.7, 7.3], [1.8, 7.2], [0, 6.4]]; s.net(9, 20, (i, j) => { const f = j / 20 * TAU, [r, h] = prof[i], u = clamp(h / 6.5) ** 2, q = r * (1 + 0.28 * wave(1.3 * cos(f) + 9, 1.3 * sin(f), h * 0.3)); return [[S.bend(a) + (1.4 * u + q * cos(f)) * MM, (1.1 * u + q * sin(f)) * MM, a + (h + 0.1 * r * sin(f)) * MM], null, i > 6 ? 3 : 2 + 0.1 * i]; }); }
    return mesh(s, rindM, name, where).geometry.attributes.position.array;
  }
  /* colour of the cut at d millimetres under the skin: [d, r, g, b] */
  const ZONES = [[0.55, 0.014, 0.05, 0.013], [0.95, 0.15, 0.29, 0.075], [1.8, 0.42, 0.52, 0.24], [3.2, 0.64, 0.69, 0.44], [5.4, 0.77, 0.755, 0.56], [7.4, 0.815, 0.7, 0.52], [8.7, 0.82, 0.48, 0.35], [10.2, 0.74, 0.18, 0.145], [12.5, 0.62, 0.07, 0.065], [17, 0.56, 0.036, 0.038], [26, 0.5, 0.022, 0.028]];
  const zone = (d) => { let i = 1; while (i < ZONES.length - 1 && ZONES[i][0] < d) i++; const A = ZONES[i - 1], B = ZONES[i], t = clamp((d - A[0]) / (B[0] - A[0])); return [1, 2, 3].map((k) => mix(A[k], B[k], t)); };
  /* seeds: three chambers, two rows in each. kind 1: pale, never ripened, 2: cut through. side: the face that keeps it; the other one keeps its bed */
  const seeds = Q.cuts.map((c, i) => { const l = []; for (let q = 0; q < 18; q++) { const k = q % 3, f = (floor(q / 6) + 0.5) * TAU / 3 + 0.9 + i * 0.35 + (q % 6 < 3 ? -1 : 1) * (0.24 + 0.15 * k * rnd() + 0.16 * rnd()), r = S.radius(c) * (0.45 + 0.125 * k + 0.07 * rnd()), x = S.bend(c) + r * cos(f), y = r * sin(f), e = rnd(); if (rnd() < 0.14 || l.some((o) => hypot(o.x - x, o.y - y) < 0.0066)) continue; l.push({ x, y, f: f + (rnd() - 0.5) * 0.5, kind: e < 0.13 ? 1 : e < 0.3 ? 2 : 0, side: rnd() < 0.62 ? 1 : -1, roll: (rnd() - 0.5) * 1.5, deep: rnd(), size: 0.88 + 0.2 * rnd() }); } return l; });
  /* the face of cut i. s: 1 = it looks to the viewer; -1 is seen only lying in the full light of the lamp, so it is darker. flat: nothing stands out of it */
  function face(sk, i, s, flat) {
    const z = Q.cuts[i] - s * HALF, c = S.bend(z), near = [0, 0.5, 0.95, 1.8, 3.2, 5, 6.6, 7.8, 9, 10.2, 11.6, 13.8, 17], inner = Math.round((S.radius(z) - 0.017) / 0.0021);
    sk.net(13 + inner, R, (k, j) => {
      S.at(z, turn(j), p); const rr = hypot(p[0] - c, p[1]), q = k < 13 ? 1 - near[k] * MM / rr : (1 - 0.017 / rr) * (1 - (k - 12) / inner), x = c + (p[0] - c) * q, y = p[1] * q, d = (1 - q) * rr; let low = 0.00003 + soft(0.0008, 0.01, d) * (0.0001 + 0.00022 * (wave(x * 120, y * 120, i * 9 + s) + 1) + 0.00008 * (wave(x * 330, y * 330, i) + 1)), dark = 0;
      for (const o of seeds[i]) { const u = x - o.x, v = y - o.y, e = hypot((u * cos(o.f) + v * sin(o.f)) / 0.004, (v * cos(o.f) - u * sin(o.f)) / 0.0024), own = o.side === s; if (e > 2.4 || (!own && (o.kind === 1 || o.deep > 0.45))) continue; low += own ? 0.0004 * soft(2.1, 1.1, e) : 0.0007 * soft(1.6, 0.2, e); dark = max(dark, own ? 0.45 * soft(2.3, 1.0, e) : 0.8 * soft(1.6, 0.6, e)); }
      const m = zone(max(0, d / MM + soft(0.001, 0.0022, d) * (wave(x * 70, y * 70, 3 + i) + 0.7 * wave(x * 230, y * 230, 5)))), t = 0.1 * wave(x * 95, y * 95, 7 + i * 2), e = s < 0 ? mix(1, 0.62, soft(0.004, 0.013, d)) : 1;
      return [[x, y, z - s * (k ? low : 0)], null, q, rr, [m[0] * e * (1 + t) * (1 - 0.48 * dark), m[1] * e * (1 + t / 2) * (1 - 0.76 * dark), m[2] * e * (1 + t / 2) * (1 - 0.72 * dark)]];
    }, s < 0);
    for (const o of seeds[i]) {
      if (o.side !== s) continue; const pale = o.kind === 1, thin = o.kind === 2, len = (pale ? 5.6 : 7.8) * o.size * MM, wid = (pale ? 1.3 : 2.3) * o.size * MM, thick = (pale ? 0.6 : 1.05) * o.size * MM, tip = o.roll * (o.kind ? 0.35 : 1), cr = cos(tip), sr = sin(tip), up = (flat ? -0.0001 : thin ? 0.0006 : mix(-0.0002, 0.0005, o.deep)) - hypot(wid * sr, thick * cr), cf = cos(o.f), sf = sin(o.f), roof = flat || thin ? 0.00005 : 1;
      sk.net(11, 14, (k, j) => {
        const t = k / 10, g = j / 14 * TAU, q = max(0, sin(PI * t ** 0.7)) ** 0.78, u = q * wid * cos(g), v = q * thick * sin(g), side = u * cr - v * sr, h = up + u * sr + v * cr, e = (t - 0.5) * len;
        return [[o.x + e * cf - side * sf, o.y + e * sf + side * cf, z + s * min(h, roof)], null, 2, t, [0.76, 0.61, 0.42].map((c, i) => mix(0.012 - 0.004 * i, c, pale ? 1 : soft(0.0001, 0.00032, h - roof)))];
      }, s < 0);
    }
  }
  const flesh = (name, to, ...faces) => { const s = skin(THREE); for (const f of faces) face(s, ...f); return mesh(s, fleshM, name, to); }, inside = [];          /* inside: flesh of the end piece (0), the slice (1), the rest (2). It is not drawn before a cut opens it */
  rind(-a, Q.cuts[1] - HALF, 20, 'rind of the rest', whole); inside[2] = flesh('flesh of the rest', whole, [1, 1]);
  hull[1] = rind(Q.cuts[1] + HALF, Q.cuts[0] - HALF, 5, 'rind of the slice', pieces[1]); inside[1] = flesh('flesh of the slice', pieces[1], [0, 1, true], [1, -1]);
  hull[0] = rind(Q.cuts[0] + HALF, a, 18, 'rind of the end piece', pieces[0]); inside[0] = flesh('flesh of the end piece', pieces[0], [0, -1]);

  /* the rind in the width of a cut: both ends of the band follow the edge of the knife down */
  const N = 96, bands = Q.cuts.map((c, i) => { const s = skin(THREE); s.net(2, N + 1, (k, j) => [[0, 0, 0], n], false, true); const m = mesh(s, rindM, 'rind in cut ' + (i + 1), whole); m.frustumCulled = false; return { m, was: -1, c }; });
  function band(o, cut) {
    if (cut === o.was) return; o.was = cut; const r = S.radius(o.c), y = mix(r, ground, cut); o.m.visible = y > -r * (1 + BELLY) + 1e-5; if (!o.m.visible) return;
    let s = min(1, y / r); if (y < 0) for (let k = 0; k < 6; k++) s -= (s + BELLY * s ** 3 - y / r) / (1 + 3 * BELLY * s * s); const f0 = asin(clamp(s, -1, 1)), { position: P, normal: B } = o.m.geometry.attributes;
    for (let k = 0, q = 0; k < 2; k++) for (let j = 0; j <= N; j++, q++) { const z = o.c + (k * 2 - 1) * HALF, f = mix(PI - f0, TAU + f0, j / N); S.at(z, f, p); S.normal(ang(z), f, n); P.setXYZ(q, p[0], p[1], p[2]); B.setXYZ(q, n[0], n[1], n[2]); } P.needsUpdate = B.needsUpdate = true;
  }

  /* ---------- the block ---------- */
  {
    const s = skin(THREE), foot = 0.014, rc = 0.013, deep = BELLY * b - lift, dx = sqrt(0.2 * deep), dz = sqrt(0.52 * deep), hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    /* rows: from the middle of the hollow to its rim, to the edge, down the side, to the middle below. round: how far the edge stands back, mm */
    const round = [4.2, 2.9, 1.73, 0.8, 0.21, 0];
    s.net(27, 88, (i, j) => {
      const q = floor(j / 22) % 4, t = sin((j % 22 / 11 - 1) * PI / 2), X = hx * [1, -t, -1, t][q], Z = hz * [t, 1, -t, -1][q], cx = clamp(X, rc - hx, hx - rc), cz = clamp(Z, rc - hz, hz - rc), k = max(0, i - 13), w = (rc - round[k < 7 ? min(k, 5) : 12 - k] * MM) / hypot(X - cx, Z - cz), x = mid[0] + cx + (X - cx) * w, z = mid[1] + cz + (Z - cz) * w;
      if (k > 12) return [[mid[0], foot, mid[1]]]; if (i > 12) return [[x, k < 6 ? board - round[5 - k] * MM : k < 7 ? 0.045 : foot + round[k - 7] * MM, z]];
      const u = x - Q.x, v = z - Q.z, rim = min(1, 1.3 / hypot(u / dx, v / dz)), g = i > 11 ? mix(rim, 1, 0.4) : rim * i / 11, low = deep * (1 - (g * u / dx) ** 2 - (g * v / dz) ** 2); return [[Q.x + u * g, board - (low + sqrt(low * low + 2.5e-7)) / 2, Q.z + v * g]];
    }); mesh(s, woodM, 'block');
    for (const x of [x0 + 0.027, x1 - 0.027]) for (const z of [z0 + 0.027, z1 - 0.027]) mesh(turned([[0, 0], [11.4, 0], [12.5, 0.6], [12.9, 2], [12.4, 8], [11.6, 14.5]], 24), M.rubber, 'foot').position.set(x, 0, z);
  }

  /* a stoneware bowl; its rim is brown, where the glaze is thin */
  const wall = (r, h, n) => list(n, (i) => [r * sqrt(cos(i / 10 + 0.1)), 42.5 - h * sin(i / 10 + 0.1) ** 1.333]), lip = (r) => list(9, (i) => [47.85 + r * cos(i * PI / 8), 42.5 + r * sin(i * PI / 8)]);
  const bowl = [[[0, 3], [20, 3], [21, 0], [25, 0.1], [25.7, 1], [26.2, 5.4], [27.4, 6.8], ...wall(49.7, 38, 12).reverse(), ...lip(1.85), ...wall(46, 33.7, 15), [0, 8.8]], lip(1.95)];
  bowl.forEach((q, i) => mesh(turned(q, 52), M.glaze.with({ color: i ? 0x8a705a : 0xbcb8af, roughness: 0.46, clearcoat: 0.55, clearcoatRoughness: 0.12 }), i ? 'rim' : 'bowl').position.set(x1 + 0.118, 0, Q.z + 0.012));
  /* two lemons on their lowest point */
  const lemon = turned(list(41, (i) => { const y = -37.5 * cos(PI * i / 40), body = 27.2 * sqrt(max(0, 1 - ((y + 0.8) / 33.5) ** 2)), nip = min(9.8, y > 0 ? 9.8 * sqrt((37.5 - y) / 13) : 6.8 * sqrt((y + 37.5) / 6)); return [i % 40 && max(body, nip) + max(0, 1 - abs(body - nip) / 4) ** 2, y]; }), 26), A = lemon.attributes.position, v = new THREE.Vector3();
  [[x1 + 0.052, z1 - 0.042, 0.62, 0.1], [x1 + 0.098, z1 - 0.0942, -0.35, -0.05]].forEach(([x, z, yaw, tilt], i) => { const o = mesh(lemon, M.lemonSkin, 'lemon ' + (i + 1)); o.rotation.set(0.4 + i, yaw, PI / 2 + tilt, 'YZX'); let y = 1; for (let k = 0; k < A.count; k++) y = min(y, v.fromBufferAttribute(A, k).applyEuler(o.rotation).y); o.position.set(x, -y, z); });
  /* a linen towel, folded once, then three times. path: through the layers, cols: from the back round the front fold to the back */
  {
    const s = skin(THREE), path = [], cols = []; let len = 0;
    for (let k = 0; k < 4; k++) for (let i = 0; i < (k < 3 ? 23 : 17); i++) { const d = k % 2 ? -1 : 1, f = max(0, i - 16) / 7 * PI; path.push([d * ((0.166 - 0.003 * k) * (min(i, 16) / 16 - 0.5) + (0.0048 + 0.0006 * k) * sin(f)), 0.0046 * (k + 0.413 + (1 - cos(f)) / 2), k, f / PI]); }
    for (let i = 0; i < 27; i++) { const f = (i - 8) / 7 * PI; cols.push(i < 9 ? [-1, mix(0.112, 0.003, i / 8)] : i < 15 ? [-cos(f), 0.003 * (1 - sin(f))] : [1, mix(0.003, 0.112, ((i - 15) / 11) ** 1.6)]); }
    s.net(path.length, 27, (i, j) => {
      const [x, y, k, t] = path[i], c = cols[j], off = (q) => mix(knot(k, q, 5), knot(k + 1, q, 5), t), z = c[1] - 0.0022 * off(1) - 0.014 * off(2) * x; if (i && !j) len += hypot(x - path[i - 1][0], y - path[i - 1][1]);
      const sag = 2.6 * wave(x * 17 + 3, z * 15, 2) + 0.7 * wave(x * 48, z * 40, 4) - 0.9 * exp(-(((x - 0.006) / 0.0035) ** 2));
      return [[x + wave(z * 40, (k + t) * 3, 9) * MM, y + c[0] * (i % (path.length - 1) ? 0.0019 : 0.0008) + (k + t) * 0.33 * sag * MM, -z], null, len, (j < 12 ? -c[1] : c[1]) + 0.0225];
    }, false, true); const o = mesh(s, M.linen.with({ color: 0x7f786c }), 'towel'); o.position.set(x0 - 0.142, 0, z1 + 0.036); o.rotation.y = 0.14;
  }

  /* ---------- the state ---------- */
  /* the values of film.mjs for each piece, every 10 ms, to find out how long it has been falling */
  const curves = cut.map((c, i) => { const l = [0]; if (c) for (let t = c.t1 - 0.4; l[l.length - 1] < 1 && t < c.t1 + 4; t += 0.01) { const v = F.world(room.at + t).kitchen.pieces[i]; if (v > 0) l.push(v); } return l; });
  const seconds = (l, v) => { if (v >= 1 || l.length < 2) return 9; let k = 1; while (k < l.length - 1 && l[k] < v) k++; return (k - 1 + (v - l[k - 1]) / max(1e-9, l[k] - l[k - 1])) * 0.01; };
  const quat = new THREE.Quaternion(), e3 = new THREE.Vector3(), key = new Float64Array(6);
  function fall(i, v) {
    const g = pieces[i], { c, k: w } = WAY[i], n = w.length / 6; if (v <= 0) { g.position.set(0, 0, 0); g.quaternion.identity(); return; }
    const t = min(seconds(curves[i], v) / WAY[i].step, n - 1), k = min(floor(t), n - 2), u = t - k; for (let q = 0; q < 6; q++) { const A = w[max(k - 1, 0) * 6 + q], B = w[k * 6 + q], C = w[k * 6 + 6 + q], D = w[min(k + 2, n - 1) * 6 + q]; key[q] = B + 0.5 * u * (C - A + u * (2 * A - 5 * B + 4 * C - D + u * (3 * (B - C) + D - A))); }
    const x = key[2] / 1000, y = key[3] / 1000, z = key[4] / 1000, q = sqrt(max(0, 1 - x * x - y * y - z * z)); quat.set(x, y, z, q); g.quaternion.copy(quat); e3.set(c[0], c[1], c[2]).applyQuaternion(quat);
    /* its lowest point, seen from its middle */
    const a0 = 2 * (x * y + z * q), a1 = 1 - 2 * (x * x + z * z), a2 = 2 * (y * z - x * q), H = hull[i]; let low = 1; for (let k = 0; k < H.length; k += 3) low = min(low, a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2]);
    g.position.set(key[0] * 1e-4 - e3.x, ground + max(0, key[5]) * 1e-4 - low, key[1] * 1e-4 - e3.z);
  }
  /* juice on the board: under both cuts, the end piece and the slice, and two trails. [x, z, half width, half depth] */
  const ON = spots.mlOn.value, under = (i) => { fall(i, 1); e3.set(S.bend(Q.cuts[i]), 0, Q.cuts[i] + HALF).applyQuaternion(pieces[i].quaternion).add(pieces[i].position); return [Q.x + e3.x, Q.z + e3.z]; }, [ax, az] = under(0), [bx, bz] = under(1), c0 = [Q.x + S.bend(Q.cuts[0]), Q.z + Q.cuts[0] + 0.002];
  [[...c0, 0.024, 0.005], [Q.x, Q.z + Q.cuts[1] + 0.002, 0.03, 0.005], [ax, az, 0.02, 0.017], [bx, bz, 0.052, 0.052], [(c0[0] + ax) / 2, (c0[1] + az) / 2, 0.01, 0.006], [bx - 0.03, bz - 0.052, 0.012, 0.007]].forEach((q, i) => spots.mlSpot.value[i].set(...q));
  const still = { cuts: [1, 1], pieces: [1, 1], hold: 1, blade: 0 };
  function set(s) {
    const c0 = s.cuts[0], c1 = s.cuts[1], p0 = s.pieces[0], p1 = s.pieces[1], loose = c0 > 0 ? 0 : 1 - clamp(s.hold); band(bands[0], clamp(c0)); band(bands[1], clamp(c1)); fall(0, p0); fall(1, p1); whole.rotation.y = -0.016 * loose; whole.position.x = Q.x + 0.0009 * loose;
    ON[0] = soft(0.86, 1, c0); ON[1] = soft(0.86, 1, c1); ON[2] = soft(0.3, 1, p0); ON[3] = soft(0.5, 1, p1); ON[4] = soft(0.2, 0.9, p0); ON[5] = soft(0.4, 1, p1);
    inside[0].visible = c0 > 0; inside[1].visible = c0 > 0 || c1 > 0; inside[2].visible = c1 > 0;
  }
  set(still); return { root, set, still, lift };
}
