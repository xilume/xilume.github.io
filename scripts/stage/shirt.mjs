/* Room 3, "home": a light blue cotton shirt lies on a padded cover and gets ironed in two lanes.

     import { build } from './shirt.mjs';
     const shirt = build(THREE, M, F); scene.add(shirt.root);        M: materials() of materials.mjs, F: the module film.mjs
     shirt.set(F.world(t).home);                                     the state at second t, for example { flat: [[-0.201, 0.082], [-0.090, -0.090]] }

   build() gives { root, set, still }:
     set(state)    flat: the smooth part of each lane as [x0, x1], in metres. x0: where the heel of the sole came down, x1: how far the sole has its full width now.
                   x0 = x1: nothing is smooth yet. A part shorter than the sole (0.182) means that the sole is still coming down.
                   The cloth is worked out again only when flat has changed
     still         a state for a still picture

   Metres, in the frame of the room: origin on the worktop in the middle of the work place, +x to the viewer's right, +y up, +z towards the viewer. The places come from F.CLOTH, F.LANE,
   F.TOP and the keys of F.RIGHT that have a lane.
   Frame of the shirt: s from the neck (0) to the hem, t from the far side (-) to the near side (+).

   The neck is on the left, the hem on the right. The far half is creased and gets ironed; its placket lies on top, in front of the lanes. The near half is smooth already and falls over
   the front edge of the worktop, with its sleeve. */

/* The creased cloth as a net of points: large folds, as when a sheet is pushed together and pulled out again, and small ones with sharp edges.
   Three letters are one point. They are a number v with the base 62 (digits 0-9, A-Z, a-z): v / 11760 is the way in s from the last point in mm, the rest / 40 the place across in mm,
   and what is left then the height, in steps of `step` metres above `low`. The points stand from left to right, and relief() needs them in this order */
const NET = { low: -0.00312, step: 0.00037413, text: '00D0k21Vg2HX32ZY5y2WtBrn5Yd2oIHmmA6c3vw8iN2exErk2nk8gS5jsBgE2cQ6N61cH2ZA3jo8ac2WY2cQ4e28gU2kZBOc65CL66I0a47r7FPAGS45r8N1EXZ6zg2FaBTv5ctAur2Gw66E7Ar2bD33x4mB1pe4q48jr41NGEi19E2NE2RD2bAC0i5L52LH2PE86r5022aU8Vu45l2DU2HO2LFBkD8Kv2HO2Ke2jr4mU2u47LJVf12Qg2cN6Gb9aP44413Y68k3R779e2V5IvE4mF8U82kw3R91fw6NJ1coAr32Ev2zW5e4AWZ2OqBcOFbv0y844y9Sa0wE2JV76i34072s2Kr32bA3OA6ZA2iCQR0SW1H17x4AOn53p7oB2432QXBCV51z7eM3kg84y3cx0kG0sS1uL6oN3gA6fz1vg3Z46iY4jw1tkGxM3w28OC3tS7Al4KU9Ga1eI9nA1FU1Il1wA7mI1lu1pl9nC1Eu5SQ7tv5PD7361Cz2PTEg16Sm1d64Uu6Vy2Sc4ep67S5922UW66B7J51jw8cY3gi1mW6nZ1i23cq1Bi2XA6jm4TB2aK6eZ1Jf2X53e81Mz7Y62cF3zu0zV2Be7dp4zJ7PB9S84IxAMSAJDBuvINf7QIXDh9k423tHLaA4x54y9rN13N6kU3cyAcTLPu6ru32iS48ITu1hyFOF09l1hzCQU0uS7vrFDx7U7D0l1XAG4Q1XB61hJPy2ck2xMAIA25q93P47b7EUAKnAICAKh1Cu3YM8a24mW1m22Or7zu2La4ig2uK7xL4mb1m8Ao91gK7rW1nyArv32b4T567d1Si5nh7Wq4Yw6cY1Mx4V47R23pS7v44vs1vU7rA4tI7nw1mO1tU2NEAup1pc2Ki4z27tj1sA5L8HZ83xU6uB0pyCti1X89nW1TI2g77dr1aI3b26hu4YD1YL6e93LL0TXFlBNdW7SA3NR27w2BEB5E8HGagy4cl67X7iQ1vc9fWv0F1zKB4aGVJ1Gs3VA15u19g6c25xmC2WBzKKFlBl99nH1BE2Mf2eeAJ22Yo2c17MO2fw4FZ7DQ2ai4Cy2dx7KW2hvLFo3jv6kL5gH8biDZZ9BA9A3AOhA1O1Sk4TH6v92aL3dx0ka0sJ29A2en7V11Qr3Yo0pi2cI6tp2gA3WE0Yw1Lj2Z47WE2cL3Yj0c71J97ND2Z12eq3Ux0YK1cp6cQ2cI4jh6Zt0YI1co1vU2Do49D1rh6cX1gi1kX1oN5Ew77n1rhA8v5Yc71x4Ge25P2SM8za3Qd2OU2Uw2mQ7L42eC5Um2YE2qK8cI2mS2tT35K6cC2P85Wg2Ws2gA2oO2rc6hx3LJ0XR8cM2YC2mT2pf2ta5jo6Oy5vNBIDHPTLt7FIh2pz9A651vCpa1b220D23LBeB88p3RBL9p2ri7gU4mD2vU7tm2rc4ap2nk7rA5xF8tr2pegCxAQ58YP4Wj2UL7MP2OZ4iXdQpq0p0m11Xl2GH32T' };
const MX = 691, MZ = 267, CELL = 0.0011, AT = 0.075;  /* the grid on which it is drawn: columns, rows, their distance; place of the neck on the sheet */
/* The sole of the iron, seen from the axis of the tool: half its width, half its length. back, full: from the axis to its heel and to where it still has its full width, as SOLE in film.mjs.
   The curve of its outline stands here twice, in outline() and in sole(), and in tools.mjs (half): change all of them together.
   The shirt, metres. NECK: s where the shoulder begins (0.085 behind the front of the neck), half the width of the neck, depth of its front arc. HALF: half its width; SLOPE: fall of the
   shoulder; YOKE: how far the yoke lies over the front; PLACKET: half its width. Buttons: s of the first one, distance, number; one more closes the collar */
const SOLE = { half: 0.0498, end: 0.1166, back: 0.112, full: 0.070 };
const NECK = { s: 0.085, t: 0.078, r: 0.043 }, HALF = 0.286, SLOPE = 0.203, YOKE = 0.034, PLACKET = 0.0175, FIRST = 0.065, PITCH = 0.088, COUNT = 7;

const { PI, abs, min, max, sin, cos, exp, sqrt, hypot, floor, ceil, atan2 } = Math;
const reals = (n) => new Float32Array(n), KEYS = ['position', 'normal', 'aIron', 'uv'];
const mix = (a, b, u) => a + (b - a) * u, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), S = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); }, bell = (x) => exp(-x * x);
const top = (t) => (abs(t) < NECK.t ? NECK.r * (sqrt(1 - (t / NECK.t) ** 2) - 1) : SLOPE * (abs(t) - NECK.t) - NECK.s), hem = (t) => 0.66 - 0.06 * S(0, HALF, abs(t));  /* s where the cloth begins (neck and shoulder) and where it ends */
/* a table of numbers that can be read between its entries */
const table = (T, n, m) => (x, z) => { const a = clamp(x, 0, n - 1.001), b = clamp(z, 0, m - 1.001), i = floor(a), j = floor(b), f = a - i, g = b - j, o = j * n + i; return (T[o] * (1 - f) + T[o + 1] * f) * (1 - g) + (T[o + n] * (1 - f) + T[o + n + 1] * f) * g; };

/* The creased sheet: flat faces between the points of the net, their edges a little round. Gives { map, rise }. map: a texture for the shader, slopes in red and green, height in blue;
   rise(s, t): height in metres at a place of the shirt */
function relief(THREE) {
  const P = [], h = reals(MX * MZ), n = NET.text.length / 3, mm = 0.001 / CELL; let at = 0;
  for (let i = 0; i < n; i++) { let v = 0; for (let k = 0; k < 3; k++) { const c = NET.text.charCodeAt(i * 3 + k); v = v * 62 + c - (c > 96 ? 61 : c > 64 ? 55 : 48); } at += floor(v / 11760); P.push([at * mm, floor(v % 11760 / 40) * mm, NET.low + v % 40 * NET.step]); }
  /* the faces: triangles whose circle holds no other point. The points come from left to right, so a triangle that lies far enough behind is finished */
  const done = [], tri = (a, b, c) => { const [x, z] = P[a], p = P[b][0] - x, q = P[b][1] - z, r = P[c][0] - x, s = P[c][1] - z, d = 2 * (p * s - q * r), e = p * p + q * q, f = r * r + s * s, u = (s * e - q * f) / d, v = (p * f - r * e) / d; return [a, b, c, x + u, z + v, u * u + v * v]; };
  P.push([-9e3, -9e3], [9e3, -9e3], [0, 14e3]); let T = [tri(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [x, z] = P[i], rim = new Map(), open = []; for (const t of T) { const u = x - t[3]; if (u > 0 && u * u > t[5]) done.push(t); else if (u * u + (z - t[4]) ** 2 > t[5]) open.push(t); else for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if (!rim.delete(b * 4096 + a)) rim.set(a * 4096 + b, [a, b]); } }
    T = open; for (const [a, b] of rim.values()) T.push(tri(a, b, i));
  }
  for (const t of done.concat(T)) if (max(t[0], t[1], t[2]) < n) {
    const E = [0, 1, 2, 0].map((e) => P[t[e]]), [[x, z, y], b, c] = E, p = b[0] - x, q = b[1] - z, r = c[0] - x, s = c[1] - z, d = p * s - q * r, gx = ((b[2] - y) * s - (c[2] - y) * q) / d, gz = ((c[2] - y) * p - (b[2] - y) * r) / d;
    for (let j = ceil(min(z, b[1], c[1])), end = min(MZ - 1, max(z, b[1], c[1])); j <= end; j++) {
      let l = 1e9, k = -1e9; for (let e = 0; e < 3; e++) { const u = E[e], v = E[e + 1]; if (j < u[1] === j < v[1]) continue; const w = u[0] + (v[0] - u[0]) * (j - u[1]) / (v[1] - u[1]); l = min(l, w); k = max(k, w); }
      for (let i = max(0, ceil(l)); i < k && i < MX; i++) h[j * MX + i] = y + gz * (j - z) + gx * (i - x);
    }
  }
  const soften = (n) => { while (n--) for (const [d, m, e, l] of [[1, MX, MX, MZ], [MX, MZ, 1, MX]]) for (let j = 0; j < l; j++) { let o = j * e, a = h[o], b = a; for (let i = 0; i < m; i++, o += d) { const c = i < m - 1 ? h[o + d] : b; h[o] = (a + b + c) / 3; a = b; b = c; } } }; soften(1);
  /* no point is below the cover. Slopes and height go to the shader, small slopes with finer steps */
  for (let i = 0; i < h.length; i++) { const v = h[i] - 0.0002; h[i] = (v + sqrt(v * v + 2.5e-7)) / 2; }
  const px = new Uint8Array(MX * MZ * 4).fill(128), code = (g) => 128 + (g < 0 ? -127 : 127) * sqrt(min(1, abs(g) / 2 / CELL)); for (let j = 1; j < MZ - 1; j++) for (let i = 1, o = j * MX + 1; i < MX - 1; i++, o++) { px[o * 4] = code(h[o + 1] - h[o - 1]); px[o * 4 + 1] = code(h[o + MX] - h[o - MX]); px[o * 4 + 2] = min(255, h[o] * 3e4); }
  const _ = undefined, W = THREE.MirroredRepeatWrapping, map = new THREE.DataTexture(px, MX, MZ, _, _, _, W, W, THREE.LinearFilter, THREE.LinearMipmapLinearFilter, 8); map.generateMipmaps = map.needsUpdate = true;
  /* a softer copy for the points of the cloth. No crease is quite straight: every place is looked up a little to and fro. The same waves stand in SHEEN: change both together */
  soften(4); const read = table(h, MX, MZ);
  return { map, rise: (s, t) => { const x = s + AT, z = HALF - abs(t); return read((x + 0.0036 * sin(83 * z + 2 * sin(23 * x)) + 0.0018 * sin(189 * z + 56 * x)) / CELL, (z + 0.0036 * sin(73 * x + 2 * sin(30 * z)) + 0.0018 * sin(167 * x - 67 * z)) / CELL); } };
}

/* distance to the outline of the sole (inside: negative), as a small table: x along the iron, z across it */
function outline() {
  const { half, end } = SOLE, A = [], B = [], n = 85, m = 26, h = 0.004, x0 = -0.168, T = reals(n * m), w = (u) => half * sqrt(1 - (1 - min(1, u / 0.15)) ** 2.4) * max(0, 1 - max(0, (u - 0.26) / 0.74) ** 1.9) ** 0.66;
  for (let i = 0; i <= 56; i++) { const u = (1 - cos(PI * i / 56)) / 2; A.push((2 * u - 1) * end); B.push(w(u)); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i * h, z = j * h, u = (x / end + 1) / 2; let d = 9; for (let k = 0; k < 56; k++) { const a = x - A[k], b = z - B[k], p = A[k + 1] - A[k], q = B[k + 1] - B[k], r = clamp((a * p + b * q) / (p * p + q * q || 1)); d = min(d, (a - p * r) ** 2 + (b - q * r) ** 2); }
    T[j * n + i] = (u > 0 && u < 1 && z < w(u) ? -1 : 1) * sqrt(d);
  }
  const read = table(T, n, m); return (x, z) => read((x - x0) / h, z / h);
}

/* what the shader adds: rows of stitches, buttonholes, the creases with all their edges, the sheen of ironed cotton */
const SEW = /* glsl */`
uniform sampler2D tFold; uniform mat4 press; varying vec3 vIron; const vec2 FOLD = vec2(${(MX * CELL).toFixed(4)}, ${(MZ * CELL).toFixed(4)}); float thread = 0.; vec2 dent = vec2(0.);
/* half the width of the sole; u: 0 at its heel, 1 at its nose */
float sole(float u) { return .0498 * sqrt(max(0., 1. - pow(1. - min(1., u / .15), 2.4))) * pow(max(0., 1. - pow(max(0., (u - .26) / .74), 1.9)), .66); }
/* a row of stitches; d: distance from it, u: place along it. The thread pulls a dent, the seam puckers a little */
void sew(float d, float u) {
  float f = max(fwidth(d), 1e-6), r = u / .0029, dash = mix(smoothstep(.5, .36, abs(fract(r) - .5)), .75, clamp(fwidth(r) * 1.6, 0., 1.)), q = d / .0017;
  thread = max(thread, clamp((.00024 - abs(d)) / f + .5, 0., 1.) * min(1., .00048 / f) * dash); dent += q * exp(-q * q) * .8 * mix(1., .5, clamp(f / .0016, 0., 1.)) * vec2(dFdx(d), dFdy(d));
  dent += .08 * cos(u * 880. + 5. * sin(u * 143.)) * sin(u * 97. + 2. * sin(u * 31.)) * exp(-d * d / 3e-5) * clamp(1.6 - fwidth(u) * 700., 0., 1.) * vec2(dFdx(u), dFdy(u));
}
/* tilts the normal by a slope that is given per pixel, along the surface */
vec3 lean(vec3 n, vec2 g) { vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), p = cross(b, n), q = cross(n, a); float d = dot(a, p); return normalize(abs(d) * n - sign(d) * (g.x * p + g.y * q)); }`;
const BODY = /* glsl */`
{ float s = vMuv.x, t = vMuv.y, a = abs(t), y = s + ${(NECK.s - YOKE).toFixed(3)} - ${SLOPE} * (a - ${NECK.t});
  if (a > .07) { sew(y + .0016, t); sew(y + .0068, t); } sew(.6538 - .06 * smoothstep(0., ${HALF}, a) - s, t); sew(${HALF - 0.006} - a, s);
  if (vIron.z > -.5) { sew(a - .0115, s); thread = max(thread, clamp((.0011 - a) / fwidth(t) + .5, 0., 1.) * step(abs(mod(s - ${FIRST - PITCH / 2}, ${PITCH}) - ${PITCH / 2}), .0085)); } }`;
const EDGE = '{ float d = vIron.x; vec2 m = abs(dFdx(d) * dFdy(vMuv) - dFdy(d) * dFdx(vMuv)); sew(d - .0058, m.x > m.y ? vMuv.x : vMuv.y); }';
/* The slopes are read finer or coarser from place to place: some creases are sharp, others soft. The second reading is the small crumple between them. Valleys are a deeper blue.
   There must be no branch in this shader: it would spoil the derivatives along its border */
const SHEEN = (iron) => /* glsl */`
{ vec2 m = vMuv, p = vec2(m.x + ${AT} - max(vIron.z, 0.), ${HALF} - abs(m.y)); p += .0036 * sin(vec2(83., 73.) * p.yx + 2. * sin(vec2(23., 30.) * p)) + .0018 * sin(vec2(189. * p.y + 56. * p.x, 167. * p.x - 67. * p.y));
  vec2 x = dFdx(p), y = dFdy(p), q = p.yx / .38; float low = .0010 * exp2(1.2 * sin(m.x * 37. + 3. * sin(m.y * 29.)) * sin(m.y * 53. + 2. * sin(m.x * 23.))), e = length(x) + 1e-7, f = length(y) + 1e-7;
  vec2 a = x * clamp(e, low, .004) / e / FOLD, b = y * clamp(f, low, .004) / f / FOLD; vec3 c = textureGrad(tFold, p / FOLD, a, b).xyz;
  vec4 g = vec4(c.xy, textureGrad(tFold, q / FOLD, a.yx, b.yx).xy) * 2. - 1.00392; g *= abs(g) * vIron.y * 1.4; g.z *= .5; g.w *= .5 - 1. * mod(floor(q.y / FOLD.y), 2.);
  dent += vec2(dot(g.xy, x) + dot(g.zw, x.yx), dot(g.xy, y) + dot(g.zw, y.yx)); normal = lean(normalize(mix(normal, normalize(normalMatrix * vec3(0., .06, 1.)), .38 * smoothstep(.15, .6, vMn.z))), dent * mix(1., .7, smoothstep(.15, .6, vMn.z))); roughnessFactor = mix(1., .72, ${iron});
  diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1. + vIron.y * vIron.y * clamp((textureLod(tFold, p / FOLD, 4.).z - c.z) * 1.6, -.06, .15))) * (1. + thread * .22); }`;

/* where the iron stands: under the round edge of its sole hardly any light gets to the cloth. press: from the frame of the cloth to that of the iron: x across, y towards the nose, z down;
   the sole is at z = 0.124 (F.LEN.iron) */
const PRESS = /* glsl */`
{ vec3 q = (press * vec4(vMp, 1.)).xyz; float low = max(q.z - .1236, 0.), u = clamp(q.y / .2332 + .5, .004, .996), w = sole(u), g = (sole(min(u + .01, 1.)) - sole(max(u - .01, 0.))) / .0047;
  if (low < .02) {
    vec2 e = vec2(max(abs(q.x) - w, 0.) / sqrt(1. + g * g), max(abs(q.y) - .1166, 0.)); float d = length(e);
    diffuseColor.rgb *= 1. - (.62 * exp(-d / .0021) + .20 * exp(-d / .010)) * exp(-low / .006);
  } }`;

export function build(THREE, M, F) {
  const root = new THREE.Group(), V3 = THREE.Vector3, { map, rise } = relief(THREE); let seed = 20261; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const lanes = F.RIGHT.filter((k) => k.lane !== undefined).sort((a, b) => a.lane - b.lane).map((k) => ({ z: k.p[2], x0: F.LANE.x0, x1: k.p[0], lie: k.p[1] - F.HOLD.iron }));
  const LIE = lanes[0].lie, PAD = LIE - 0.0006, TOP = F.TOP;
  /* LIE, PAD: heights of the cloth and of the cover under it. O: the front of the neck in the room, so far to the front that the sole on the nearer lane never touches buttons or collar.
     turn: the shirt lies 1.5 degrees askew. px, pz: from the frame of the shirt to the room. CLIPS: z of the two clips */
  const O = { x: F.CLOTH.clips - 0.002, z: max(...lanes.map((l) => l.z)) + 0.105 }, turn = 0.026, ct = cos(turn), st = sin(turn), px = (s, t) => O.x + s * ct - t * st, pz = (s, t) => O.z + s * st + t * ct, CLIPS = [lanes[0].z - 0.012, lanes[1].z - 0.03];

  const press = { value: new THREE.Matrix4().makeTranslation(0, 0, 9) };          /* far away, until the iron is found */
  const extend = (m, code) => {
    const was = m.onBeforeCompile, key = m.customProgramCacheKey() + ' shirt ' + code.length, put = (text, part, before, after) => text.replace(`#include <${part}>`, (a) => before + '\n' + a + '\n' + after);
    m.onBeforeCompile = (sh, r) => {
      was.call(m, sh, r); sh.uniforms.tFold = { value: map }; sh.uniforms.press = press; sh.vertexShader = put('attribute vec3 aIron; varying vec3 vIron;\n' + sh.vertexShader, 'begin_vertex', '', 'vIron = aIron;');
      sh.fragmentShader = put(put(sh.fragmentShader, 'lights_physical_pars_fragment', '', SEW), 'emissivemap_fragment', code, '');
    };
    m.customProgramCacheKey = () => key; return m;
  };
  const cotton = (code) => extend(M.cotton.with({ color: 0x748bb2, specularIntensity: 0.5, side: THREE.FrontSide, shadowSide: THREE.DoubleSide, A: [0.0036, 0.09, 0.11, 0.7] }), code), front = cotton(BODY + SHEEN('vIron.x') + PRESS), sewn = cotton(EDGE + SHEEN('.55'));
  const cover = M.linen.with({ color: 0x8f949c, A: [0.0105, 0.3, 0.26, 0.9], B: [0, 0] }), pearl = M.shell.with({ color: 0xdbe8ff });

  const show = (o, name = '') => { o.name = name; o.castShadow = o.receiveShadow = true; root.add(o); }, mesh = (g, m, name) => show(new THREE.Mesh(g, m), name), give = (g, k, a, n = 3) => g.setAttribute(k, new THREE.BufferAttribute(a, n));
  /* a grid of points f(i, j) -> [x, y, z, u, v, a, b, c]. u, v: s and t; a, b, c go to the shader as aIron: sheen, or distance to a sewn edge; strength of the creases; how far the iron
     pushes them ahead (-1: a part without buttonholes) */
  const grid = (n, m, f, flip, raw) => {
    const g = new THREE.BufferGeometry(), N = n * m, P = reals(N * 3), T = reals(N * 2), E = reals(N * 3), I = new Uint32Array(N * 6); let k = 0;
    for (let j = 0, d = 0; j < m; j++) for (let i = 0; i < n; i++, d++) {
      const q = f(i, j), a = flip ? d - n : d - 1, b = flip ? d - 1 : d - n; for (let e = 0; e < 3; e++) { P[d * 3 + e] = q[e]; E[d * 3 + e] = q[e + 5] || 0; } T[d * 2] = q[3]; T[d * 2 + 1] = q[4];
      if (i && j) { I[k++] = d - n - 1; I[k++] = a; I[k++] = b; I[k++] = d; I[k++] = b; I[k++] = a; }
    }
    give(g, 'position', P); give(g, 'uv', T, 2); give(g, 'aIron', E); g.setIndex(new THREE.BufferAttribute(I.slice(0, k), 1)); if (raw) give(g, 'normal', P.slice()); else g.computeVertexNormals(); return g;
  };
  const join = (list) => {
    const g = new THREE.BufferGeometry(), I = []; let n = 0; for (const q of list) { for (const i of q.index.array) I.push(i + n); n += q.attributes.position.count; }
    for (const k of KEYS) { const w = k === 'uv' ? 2 : 3, a = reals(n * w); let o = 0; for (const q of list) { if (q.attributes[k]) a.set(q.attributes[k].array, o); o += q.attributes.position.count * w; } give(g, k, a, w); }
    g.setIndex(I); return g;
  };
  /* a thin body with round rims around the surface P(u, v) -> [x, y, z, along, across, distance to a sewn edge]; lu, lv: its size */
  const shell = (nu, nv, lu, lv, thick, P, soft = 0) => {
    const r = thick / 2, line = (n, l) => { const q = [0, 0.12 * r / l, 0.5 * r / l]; for (let i = 0; i <= n; i++) q.push(mix(r / l, 1 - r / l, i / n)); q.push(1 - q[2], 1 - q[1], 1); return q; };
    const U = line(nu, lu), W = line(nv, lv), n = U.length, m = W.length, Q = []; for (const v of W) for (const u of U) Q.push(P(u, v));
    const at = (i, j) => new V3(...Q[clamp(j, 0, m - 1) * n + clamp(i, 0, n - 1)]), side = (k) => grid(n, m, (i, j) => {
      const u = U[i] * lu, v = W[j] * lv, p = Q[j * n + i], e = min(u, lu - u, v, lv - v, r), h = at(i, j + 1).sub(at(i, j - 1)).cross(at(i + 1, j).sub(at(i - 1, j))).setLength(k * sqrt(max(0, r * r - (r - e) ** 2)));
      return [p[0] + h.x, p[1] + h.y, p[2] + h.z, p[3] ?? u, p[4] ?? v, p[5] ?? 9, soft];
    }, k < 0);
    return join([side(1), side(-1)]);
  };
  const turned = (p, n) => new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(q[0] / 1000, q[1] / 1000)).reverse(), n);
  const curve = (p) => { const c = new THREE.CatmullRomCurve3(p.map((q) => new V3(...q).divideScalar(1000))).getPoints(60); return (w) => { const a = clamp(w) * 59.999, i = floor(a); return ['x', 'y', 'z'].map((k) => mix(c[i][k], c[i + 1][k], a - i)); }; };

  /* long soft folds of the near half: from neck to side, and where it bends over the edge */
  const ridge = (x, k) => exp(k * (cos(x) - 1)), folds = (s, t) => 0.003 * S(0.02, 0.09, t) * S(0.24, 0.16, t) * ridge(s * 11 - t * 27 + 0.6, 7) + 0.0048 * S(0.14, 0.26, t) * ridge(s * 40 + 3 * sin(s * 11) + t * 9, 2.4);
  /* how far the cloth stands off: at the neck, at the seam of the shoulder; the yoke lies over the front, the hem is folded */
  const loft = (s, t) => { const e = s - top(t); return 0.0065 * exp((1 - max(1, hypot((s + NECK.r) / NECK.r, t / NECK.t))) * 2.6) + (abs(t) > NECK.t ? 0.0022 * bell(e / 0.007 - 1) + 0.0005 * S(YOKE + 0.0002, YOKE - 0.0006, e) : 0) + (hem(t) - s < 0.0072 ? 0.0005 : 0); };
  /* the cloth follows the edges of the worktop: height y above a point z of the flat plane -> [y, z] */
  const R = 0.006, bent = (z, y) => { const k = z > 0 ? 1 : -1, a = (z > 0 ? TOP.front : -TOP.back) - R, q = abs(z) - a; if (q <= 0) return [y, z]; const w = min(PI / 2, q / R); return [(R + y) * cos(w) - R - max(0, q - R * PI / 2), k * (a + (R + y) * sin(w))]; };

  /* far half with the placket: the grid that is ironed. Its creases are deep where the iron will go; beside that way they run out into soft waves, so no border is left when it has gone.
     0.069: so far behind its axis the sole is widest */
  const near = outline(), beside = (x, z) => min(...lanes.map((l) => near(x - clamp(x + 0.069, l.x0, l.x1), abs(z - l.z))));
  const COL = [], ROW = [-0.345, -0.325, -0.312, -0.306, -0.3, -HALF - 0.0012, -HALF], J0 = ROW.length, far = 79, sA = 0.045; [8, 1, 16, 140, 16, 1, 1, 1].forEach((n, k) => { for (let i = 0; i < n; i++) COL.push([k, i / n]); }); COL.push([7, 1]);
  let q, row; const column = ([k, u], t) => { if (t !== row) { const a = top(row = t), y = max(a + 0.006, min(a + YOKE, sA - 0.01)), e = hem(t); q = [a, y - 0.0008, y + 0.0006, sA, 0.5, e - 0.0076, e - 0.0066, e - 0.0007, e]; } return mix(q[k], q[k + 1], u) - (k + u || abs(t) > NECK.t ? 0 : 0.006); };
  for (let j = 0; j <= far; j++) ROW.push(mix(0.002 - HALF, -PLACKET - 0.0012, j / far)); for (const t of [-172, -162, -138, -112, -78, -40, 0, 40, 78, 112, 138, 162, 172, 177, 179]) ROW.push(t / 1e4);
  const NI = COL.length, NJ = ROW.length, [X, Z, BASE, AMP, LOFT, H, C, Y] = Array.from('12345678', () => reals(NI * NJ)), lift = Array.from({ length: COUNT + 1 }, () => 0.0011 * rnd() ** 2);
  const gFar = grid(NI, NJ, (i, j) => {
    const k = j * NI + i, past = j < J0 - 2, arm = past ? S(0.36, 0.11, column(COL[i], -HALF)) : 0, t = past ? mix(-HALF - 0.0012, ROW[j], arm) : ROW[j], s = column(COL[i], max(t, -HALF)), x = X[k] = px(s, t), z = Z[k] = pz(s, t), p = j < NJ - 2 ? clamp((PLACKET + 0.0008 + t) / 0.0016) : 0;
    let b = LIE, up = loft(s, t) + 0.0016 * bell((t + HALF - 0.007) / 0.006), amp = mix(0.1, 1, S(PLACKET, PLACKET + 0.028, -t)) * mix(0.35, 1, S(0, 0.05, s - top(t))) * mix(0.4, 1, S(0, 0.02, s < 0.4 ? 1 : hem(t) - s)) * mix(0.5, 1, S(0, 0.014, t + HALF));
    amp *= mix(1.1, 0.2, S(-0.018, 0.042, beside(x, z)));
    for (const c of CLIPS) { const q = 1 - bell((x - F.CLOTH.clips) / 0.018) * bell((z - c) / 0.02); up *= q; amp *= q; }
    if (p) { const q = (s - FIRST) / PITCH, f = q - floor(q); b += p * (0.0006 - 0.0003 * bell(hypot(min(f, 1 - f) * PITCH, t) / 0.007)) + lift[clamp(floor(q) + 1, 0, COUNT)] * sin(PI * f) ** 2 * S(0.002, PLACKET, t); }
    if (j < J0 - 1) { b = mix(PAD, LIE + 0.0004, arm); up = amp = 0; } if (!i) { b = PAD; up = amp = 0; } if (i > NI - 2) b = PAD - 0.0002; if (j > NJ - 3) { b = LIE - 0.0009; up *= 0.3; }
    const h = H[k] = C[k] = rise(s, t); BASE[k] = b; AMP[k] = amp; LOFT[k] = up; const [y, z2] = bent(z, b + up + amp * h); Y[k] = y - amp * h; return [x, y, z2, s, t, 0, amp];
  }, false, true);
  mesh(gFar, front, 'cloth');
  /* When the iron leaves the smooth cloth, its shadow in the work light gets softer with every millimetre: a sharp dark sole there would look like a burn. effects.mjs reads the radius of
     that lamp from work.decay, as a number below 0; 0.0085 m is its own size, MIRROR in effects.mjs. Iron and lamp are found in the scene by their names, 'iron' and 'work light', within the first 99 pictures
     of the cloth */
  { const cloth = root.getObjectByName('cloth'), find = (scene, name) => scene.getObjectByName(name) || null; let iron = null, work = null, asked = 0;
    cloth.onBeforeRender = (r, scene) => {
      if (!iron && asked++ < 99) { iron = find(scene, 'iron'); work = find(scene, 'work light'); } if (!iron) return;
      press.value.copy(iron.matrixWorld).invert().multiply(cloth.matrixWorld); const e = iron.matrixWorld.elements, up = e[13] - LIE - F.HOLD.iron; if (work && work.decay < 0) work.decay = -mix(0.0085, 0.04, S(0.002, 0.03, up) * S(0.11, 0.09, up) * S(-0.08, -0.06, e[14]));
    }; }
  const live = KEYS.map((k) => gFar.attributes[k]), [P, NR, IR, UV] = live.map((a) => a.array);

  /* near half: smooth, with long folds, over the front edge */
  const c2 = COL.filter((q, i) => !(i % 2) || i === 9 || i > NI - 6), r2 = []; for (let t = 0.006; t < 0.283; t += t < 0.02 ? 0.0065 : t < 0.16 ? 0.0075 : t < 0.206 ? 0.0025 : 0.0085) r2.push(t); r2.push(0.2845, 0.2855, HALF);
  mesh(grid(c2.length, r2.length, (i, j) => {
    const t = r2[j], s = column(c2[i], t), k = S(0.012, 0.04, t); let y = LIE - 0.0001 + folds(s, t) * k + loft(s, t); if (!i) y = PAD; if (i > c2.length - 2) y = PAD - 0.0002; y -= 0.001 * max(0, j - r2.length + 3) * S(0.17, 0.23, s);
    return [px(s, t), ...bent(pz(s, t), y), s, t, 0.8, 0.2 * k, -1];
  }), front);

  /* collar: a stand around the neck, and a leaf that falls over it */
  {
    const at = (s, y, t, ...more) => [px(s, t), y, pz(s, t), ...more], list = [], RO = 0.0016;
    /* near side from the front to the middle of the back, [s, y, t] in mm: roll line; outer edge of the leaf from its point */
    const roll = curve([[-13, 26.2, 4], [-21.5, 30, 40], [-43, 34.2, 74], [-70, 36.2, 79], [-93, 36.4, 48], [-101, 36.4, 0]]), rim = curve([[50, 5, 48], [18, 6, 79], [-22, 5.8, 101], [-64, 5, 99], [-99, 3.8, 64], [-114, 3.6, 0]]);
    list.push(shell(74, 23, 0.44, 0.11, 0.0013, (u, v) => {
      const k = u * 2 - 1, w = 1 - abs(k), side = k < 0 ? 0.07 * S(0.5, 0, w) - 1 : 1, r = roll(w), e = rim(w); r[1] += 0.0014 * sin(k * 5 + 1) + 0.0006 * sin(k * 13); r[2] += 0.001 * sin(k * 8); e[1] += 0.0012 * sin(k * 12 + 0.6) ** 2 * S(0.02, 0.2, w);
      let ox = e[0] - r[0], oz = e[2] - r[2], p, d = 9; const l = hypot(ox, oz), g = PI / 2 - atan2(r[1] - e[1], l - RO), y = r[1] - RO, len = hypot(l, r[1] - e[1]), turn = (a, c = RO * cos(a)) => [r[0] + c * ox, y + RO * sin(a), r[2] + c * oz]; ox /= l; oz /= l;
      if (v < 0.3) { const q = v / 0.3, a = PI * w, c = q - 0.05 * sin(PI * q), b = turn(PI); p = [mix(NECK.r * (cos(a) - 1), b[0], c), mix(mix(0.005, 0.0032, S(0, 0.6, w)), y, q), mix(NECK.t * sin(a), b[2], c), q * 0.031]; d = p[3]; }
      else if (v < 0.5) p = [...turn(mix(PI, g, (v - 0.3) / 0.2)), 0.031 + (v - 0.3) * 0.03];
      else { const q = (v - 0.5) / 0.5, h = (0.0018 + 0.0011 * sin(k * 10 + 2)) * sin(PI * q) * S(0, 0.3, w), b = turn(g); p = [mix(b[0], e[0], q) + h * ox, mix(b[1], e[1], q) + h, mix(b[2], e[2], q) + h * oz, 0.037 + q * len]; d = min((1 - q) * len, w * mix(0.19, 0.24, q) + 0.0004); }
      return at(p[0], p[1], p[2] * side, k * 0.22, p[3], d);
    }, 0.3));
    /* the end of the stand that is buttoned over the other one */
    list.push(shell(8, 6, 0.03, 0.02, 0.0012, (u, v) => { const q = 0.5 + (v - 0.5) * 0.86 * mix(0.35, 1, sqrt(1 - max(0, (u - 0.6) / 0.4) ** 2.6)); return at(mix(0.0012, -0.0135, q), mix(0.0088, 0.0236, q), mix(-0.016, 0.014, u), u * 0.03, v * 0.02, min((1 - u) * 0.03, v * 0.02, (1 - v) * 0.02) + 0.003); }));
    /* the inside of the back, seen through the neck */
    list.push(grid(17, 9, (i, j) => { const a = PI * i / 8, r = j / 8, s = 0.047 * r * cos(a) - NECK.r, t = 0.082 * r * sin(a); return at(s, PAD + 0.0004 + 0.0014 * S(0.2, 1, r) * (1 + 0.5 * sin(a * 3 + 1)), t, s, t, 9, 0.3); }, true));
    /* near sleeve: sewn on behind the edge of the front, it hangs down */
    const L = 0.52, y0 = bent(pz(0.08, HALF), LIE)[0] + 0.012, mid = px(0.08, HALF); list.push(grid(41, 26, (i, j) => {
      const u = i / 20 * PI, h = j / 25, cuff = S(0.86, 0.88, h), w = mix(mix(0.12, 0.076, S(0, 0.86, h)), 0.06, cuff), d = mix(mix(0.0006, 0.017, S(0.02, 0.3, h)), 0.011, cuff), q = sin(u), f = (1 - cuff) * S(0.02, 0.2, h) * (0.0045 * sin(u * 4 + h * 3) + 0.0035 * sin(u * 7 - h * 5 + 1));
      return [mid - 0.018 * h + (w + f * 0.5) * cos(u), y0 - h * L, TOP.front + 0.0008 + d + (d + f) * (q > 0 ? sqrt(q) : -0.9 * sqrt(-q)), i * 0.0105, h * L, (1 - h) * L, 0.5 * (1 - cuff)];
    }, true));
    mesh(join(list), sewn);
  }

  /* the buttons and the thread that holds them, the last one at the collar */
  {
    const bar = (z) => new THREE.CapsuleGeometry(0.00042, 0.0021, 3, 8).rotateZ(PI / 2).scale(1, 0.8, 1).translate(0, 0.0017, z), one = turned([[0, 1.6], [2.6, 1.6], [3.3, 1.8], [4.0, 2.1], [4.8, 2.1], [5.3, 1.7], [5.5, 1.1], [5.1, 0.4], [4.0, 0]], 30);
    const both = [[one, pearl], [join([bar(-0.00085), bar(0.00085)]), M.cotton.with({ color: 0xc9d6ea, A: [0.0012, 0.5, 0.1, 0.5] })]].map(([g, m]) => new THREE.InstancedMesh(g, m, COUNT + 1)), m = new THREE.Matrix4();
    for (let i = 0; i <= COUNT; i++) {
      const last = i === COUNT, s = last ? -0.0045 : FIRST + i * PITCH, t = 0.0004 * (rnd() - 0.5); m.makeRotationFromEuler(new THREE.Euler(0.05 * (rnd() - 0.5), rnd() * 0.7 - 0.35, last ? -0.95 : 0.05 * (rnd() - 0.5))).setPosition(px(s, t), last ? 0.0165 : LIE + 0.0005, pz(s, t));
      for (const o of both) o.setMatrixAt(i, m);
    }
    for (const o of both) show(o);
  }

  /* the padded cover with a round edge, and two flat clips of coated spring steel that hold the shoulder on it */
  {
    const r = 0.024, e = 0.0013, x0 = r - 0.346, x1 = px(0.7, 0) - r, z0 = 0.004 - pz(0, -HALF) - r, z1 = r + R - TOP.front, sh = new THREE.Shape(); [[x1, z1], [x1, z0], [x0, z0], [x0, z1]].forEach(([x, z], i) => sh.absarc(x, z, r - e, (i - 1) * PI / 2, i * PI / 2)); sh.closePath();
    mesh(new THREE.ExtrudeGeometry(sh, { depth: PAD - 0.0001 - 2 * e, bevelThickness: e, bevelSize: e, bevelSegments: 4, curveSegments: 10 }).rotateX(-PI / 2).translate(0, e + 0.0001, 0), cover);
    const kx = -0.325, tip = F.CLOTH.clips + 0.01, foot = tip - 0.006, l = tip - kx + 0.011, list = [];
    for (const z of CLIPS) {
      list.push(shell(30, 8, l, 0.019, 0.001, (u, v) => {
        const a = u - 0.13 * sin(2 * PI * u), x = mix(tip - l, tip, a), c = max(0, 0.005 - min(a, 1 - a) * l), w = 0.0045 + sqrt(0.005 ** 2 - c * c), q = clamp((x - kx - 0.012) / (foot - kx - 0.012));
        return [x, mix(PAD, LIE, q) + 0.0005 + 0.0046 * sin(PI * q) ** 2 + 0.0024 * max(0, (x - foot) / 0.006) ** 1.6, z + (v * 2 - 1) * w];
      }), turned([[0, 2], [8.6, 2], [9, 1.6], [9, 1.1], [0, 1.1]], 40).translate(kx, PAD, z));
      const g = turned([[0, 11.4], [5.6, 11.4], [7.2, 10.9], [7.8, 9.9], [7.8, 4.2], [7.2, 3.2], [5.4, 2.8], [5.4, 2], [0, 2]], 72), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (floor(i / 9) % 2 && hypot(p.getX(i), p.getZ(i)) > 0.0077) p.setXYZ(i, p.getX(i) * 0.955, p.getY(i), p.getZ(i) * 0.955);
      g.computeVertexNormals(); list.push(g.translate(kx, PAD, z));
    }
    mesh(join(list), M.graphite);
  }

  /* The state. For each lane: on: something is smooth; g: how far the sole has come down, 0..1; a, b: the way of its axis on the cloth so far; grow: height of the crests in front of its nose */
  const i0 = 10, i1 = NI - 15, was = [], len = SOLE.back + SOLE.full, L = lanes.map(() => ({ on: false, g: 1, a: 0, b: 0, grow: 0 })), uneven = ROW.map((t) => 0.72 + 0.3 * sin(t * 210 + 1) + 0.18 * sin(t * 530));
  function set(s) {
    let same = true; for (let e = 0; e < 4; e++) { const v = s.flat[e >> 1][e & 1]; if (was[e] !== v) { same = false; was[e] = v; } } if (same) return;
    for (let l = 0; l < 2; l++) { const q = L[l], a = was[l * 2], b = was[l * 2 + 1]; q.on = b - a > 1e-5; q.g = min(1, (b - a) / len); q.a = a + SOLE.back * q.g; q.b = max(q.a, b - SOLE.full * q.g); q.grow = S(0, 0.035, q.b - lanes[l].x0) * S(lanes[l].x1, lanes[l].x1 - 0.022, q.b); }
    for (let j = J0; j <= J0 + far; j++) for (let i = i0; i <= i1; i++) {
      const n = j * NI + i, x = X[n], z = Z[n]; let keep = 1, wave = 0, push = 0, under = 1;
      for (let l = 0; l < 2; l++) {
        const q = L[l], dz = abs(z - lanes[l].z); if (!q.on || dz > 0.09) continue;
        /* between clip and iron the cloth is pulled tight, so there the edge of the smooth part is wider */
        const c = clamp(x + 0.069, q.a, q.b), d = near(x - c, dz); keep *= 1 - q.g * S(mix(0.019, 0.042, S(q.a - 0.085, q.a - 0.125, x)), -0.001, d); under = min(under, 1 - q.g * S(0.012, 0, c === q.b ? d : near(x - q.b, dz)));
        /* two crests of cloth that the nose pushes ahead */
        if (q.grow > 0 && x > q.b && d > 0 && d < 0.05) { const nx = max(0, near(x - q.b + 0.003, dz) - near(x - q.b - 0.003, dz)) / 0.006, w = d + 0.0025 * sin(z * 240 + x * 70); wave += q.grow * 0.006 * nx * uneven[j] * (bell(w / 0.005 - 1.5) + 0.6 * bell(w / 0.0062 - 3.55)); push = max(push, q.grow * 0.007 * nx * exp(-d / 0.018)); }
      }
      const h = push > 0 ? rise(UV[n * 2] - push, UV[n * 2 + 1]) : H[n], k = keep + 0.035 * (1 - keep) * under, g = AMP[n] * k; IR[n * 3] = 1 - keep; IR[n * 3 + 1] = g; IR[n * 3 + 2] = push; C[n] = h; Y[n] = BASE[n] + LOFT[n] * k + wave * keep; P[n * 3 + 1] = Y[n] + g * h;
    }
    normals(i0 - 1, i1 + 1, J0 - 1, J0 + far + 1); for (let e = 0; e < 3; e++) live[e].needsUpdate = true;
  }
  /* normals without the creases: the shader adds their slope, here only the change of their strength counts */
  function normals(a, b, c, d) {
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      const n = j * NI + i, l = i > 0 ? n - 1 : n, r = i < NI - 1 ? n + 1 : n, u = j > 0 ? n - NI : n, w = j < NJ - 1 ? n + NI : n, h = C[n], ax = X[r] - X[l], ay = Y[r] - Y[l] + h * (IR[r * 3 + 1] - IR[l * 3 + 1]), az = P[r * 3 + 2] - P[l * 3 + 2];
      const bx = X[w] - X[u], by = Y[w] - Y[u] + h * (IR[w * 3 + 1] - IR[u * 3 + 1]), bz = P[w * 3 + 2] - P[u * 3 + 2], x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, k = 1 / (sqrt(x * x + y * y + z * z) || 1); NR[n * 3] = x * k; NR[n * 3 + 1] = y * k; NR[n * 3 + 2] = z * k;
    }
  }
  normals(0, NI - 1, 0, NJ - 1); for (const a of live) a.setUsage(THREE.DynamicDrawUsage);
  const still = { flat: [[0, 0], [0, 0]] }; set(still);
  return { root, set, still };
}
