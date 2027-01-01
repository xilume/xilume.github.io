/* Room 5, "craft": a small wooden house on a cutting mat gets its roof. A bead of glue is laid on the upper edge of its walls, then the roof is pressed on it. Beside it lie a pencil,
   a tin of paint, a brush and scraps.

     import { build } from './house.mjs';
     const house = build(THREE, M, F); scene.add(house.root);        M: materials() of materials.mjs, F: the module film.mjs
     house.set(F.world(t).craft);                                    the state at second t, for example { glue: 0.5, hot: 1, roof: 'hand', press: 0, at: [0.2, 0.1, -0.06] }

   build() gives { root, set, still, roof }:
     set(state)    glue: 0..1, how much of the bead is laid; its front end is under the tip of the glue gun
                   hot: 0..1, glue near the tip is clear and liquid, cold glue is milky
                   roof: 'table': it lies beside the house; 'hand': it hangs in the gripper; 'house': it lies on the house
                   at: [x, y, z], for 'hand': where the middle of the lower face of the roof is
                   press: 0: the roof touches the bead, which is F.HOUSE.line high; 1: the bead is pressed flat, F.HOUSE.flat high. Without press it is 1 for 'house' and else 0
     still         a state for a still picture
     roof          the group of the roof, its origin is the middle of its lower face. With roof: 'hand' set() leaves it alone when `at` is missing or when it hangs in another group

   Metres, in the frame of the room: origin on the worktop in the middle of the work place, +x to the viewer's right, +y up, +z towards the viewer. F.HOUSE gives places and sizes.
   All shapes in here count in millimetres.

   The bead runs along F.bead(u), u = 0..1: it begins on the back wall, goes round the far right corner, along the right wall, the front and the left wall.
   Walls of beech plywood with finger joints; painted strips for door, frames and shutters. The roof is a lid of its own: gables on a board, two slopes, small painted shingles, and a
   chimney of little wooden bricks, by which the gripper holds it. */

const { PI, abs, sin, cos, asin, tan, hypot, min, max, floor, ceil, sqrt, exp } = Math, TAU = PI * 2, MM = .001, TWO = [-1, 1];
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)), mm = (o) => JSON.parse(JSON.stringify(o), (_, v) => (typeof v === 'number' ? v / MM : v));          /* mm: an object of film.mjs with all its lengths in millimetres */
const dice = (a) => () => (a = a * 48271 % 2147483647) / 2147483647;

const WOOD = 0xf2dfbf, LATE = 0xcfa97b, RED = 0x7e2a1c, BLUE = 0x2c5660, CREAM = 0xe4d9c2, UP = 2.6;          /* UP: thickness of the cutting mat */

/* outlines [x, z]. A third value 1: the outline is round here; 2: a rounded corner begins here. box: from a to b in x and from c to d in z, r: radius of its corners; rect: middle and half sizes;
   turn: a piece of a circle, its angles in half turns; arch: a rectangle that ends in a half circle */
const box = (a, b, c, d, r = 0) => r ? [[a + r, c], [b - r, c, 2], [b, c + r], [b, d - r, 2], [b - r, d], [a + r, d, 2], [a, d - r], [a, c + r, 2]] : [[a, c], [b, c], [b, d], [a, d]];
const rect = (x, z, w, d, r) => box(x - w, x + w, z - d, z + d, r), turn = (x, z, r, from, to, m) => list(m + 1, (i) => { const a = mix(from, to, i / m) * PI; return [x + r * cos(a), z + r * sin(a), 1]; });
const disc = (x, z, r, m = 28) => turn(x, z, r, 0, 2, m).slice(0, m), arch = (x, z, w, h, m = 12) => [[x - w, z], [x + w, z], ...turn(x, z + h - w, w, 0, 1, m)];

/* Collects parts in one mesh. Each is made lying flat, x along the grain, y through the board, and then moved to its place. The shader knows both places, so every board has its own grain.
   more: added to the number of every part; numbers from 100 on belong to the roof */
function skin(THREE, rnd, more = 0) {
  const P = [], N = [], C = [], A = [], B = [], K = [], T = [], I = [], vec = (...a) => new THREE.Vector3(...a), v = vec(), a = vec(), b = vec(), c = vec(); let m, tone, kind, ox, oz;
  const s = {
    /* what follows. at: its place, a matrix; colour; ply: thickness of a layer (0: solid wood); paint: 0..1; gloss: 0..1 (below 0: rough from the saw) */
    part(at, colour, ply = 0, paint = 0, gloss = 0) { m = at; tone = colour; kind = [ply * MM, paint, gloss, floor(rnd() * 90) + more]; ox = rnd() * 3; oz = (rnd() - .5) * .1; return s; },
    put(x, y, z, nx, ny, nz, u = 0, w = 0) {
      v.set(x, y, z).applyMatrix4(m); P.push(v.x * MM, v.y * MM, v.z * MM); v.set(nx, ny, nz).transformDirection(m); N.push(v.x, v.y, v.z);
      A.push(x * MM + ox, y * MM, z * MM + oz); B.push(nx, ny, nz); C.push(...(tone.call ? tone(x, y, z) : tone)); K.push(...kind); T.push(u, w); return P.length / 3 - 1;
    },
    net(rows, cols, at) { const o = P.length / 3, w = cols + 1; for (let i = 0; i < rows; i++) for (let j = 0; j < w; j++) s.put(...at(i, j)); for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const k = o + i * w + j; I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); } },
    /* a board: outline, thickness, radius of its edges, holes */
    plate(out, t, r = .35, holes = []) {
      const sec = [[r, 0, 0, -1], [r * .3, r * .3, .7, -.7], [0, r, 1, 0], [0, t - r, 1, 0], [r * .3, t - r * .3, .7, .7], [r, t, 0, 1]];
      const rims = [out, ...holes].map((L, h) => {
        const n = L.length, next = (i) => L[(i + 1) % n]; let area = 0; L.forEach((p, i) => { area += p[0] * next(i)[1] - next(i)[0] * p[1]; }); const k = area > 0 === !h ? 1 : -1;
        const side = L.map((p, i) => { const x = next(i)[0] - p[0], z = next(i)[1] - p[1], l = hypot(x, z) * k; return [z / l, -x / l]; });
        const mid = L.map((p, i) => { const a = side[(i + n - 1) % n], b = side[i], d = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / d, (a[1] + b[1]) / d]; });
        L.forEach((p, i) => {
          const j = (i + 1) % n, q = L[j], turns = p[2] === 2, a = turns ? side[(i + n - 1) % n] : p[2] === 1 ? mid[i] : side[i], b = turns ? side[j] : q[2] === 1 ? mid[j] : side[i];
          s.net(6, 1, (e, c) => { const [d, y, f, up] = sec[e], o = c ? q : p, w = mid[c ? j : i], g = c ? b : a; return [o[0] - w[0] * d, y, o[1] - w[1] * d, g[0] * f, up, g[1] * f]; });
        });
        return L.map((p, i) => new THREE.Vector2(p[0] - mid[i][0] * r, p[1] - mid[i][1] * r));
      });
      const F = THREE.ShapeUtils.triangulateShape(rims[0], rims.slice(1)), all = rims.flat();
      for (const [y, d] of [[0, -1], [t, 1]]) { const o = all.map((p) => s.put(p.x, y, p.y, 0, d, 0)); for (const f of F) I.push(...f.map((i) => o[i])); } return s;
    },
    /* a round part: groups of points [radius, height], an edge between groups. f bends it */
    turned(groups, n, f = (r, y, a) => [r * cos(a), y, r * sin(a)]) {
      for (const g of groups) s.net(g.length, n, (i, j) => {
        const at = (k, da = 0) => { const [r, y] = g[clamp(k, 0, g.length - 1)]; return vec(...f(max(r, .01), y, j / n * TAU + da)); }; return [...at(i), ...at(i + 1).sub(at(i - 1)).cross(at(i, .02).sub(at(i, -.02))).normalize(), j / n, i];
      }); return s;
    },
    /* every triangle faces the way its normals say */
    done() {
      for (let i = 0; i < I.length; i += 3) { const p = I[i] * 3, q = I[i + 1] * 3, r = I[i + 2] * 3; a.fromArray(P, p); b.fromArray(P, q).sub(a); c.fromArray(P, r).sub(a); if (b.cross(c).dot(a.fromArray(N, p).add(v.fromArray(N, q)).add(v.fromArray(N, r))) < 0) { I[i + 1] = r / 3; I[i + 2] = q / 3; } }
      const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2], ['color', C, 3], ['aP', A, 3], ['aQ', B, 3], ['aS', K, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(I); g.computeBoundingSphere(); return g;
    }
  };
  return s;
}

/* Adds shader to a material of materials.mjs. first: before its own pattern, last: after it. The places are found by three lines in the shader of materials.mjs, which must stay as they are:
   vMw = (modelMatrix * q).xyz;   s.color = diffuseColor.rgb;   diffuseColor.rgb = max(s.color, 0.); */
function more(m, name, { head = '', first = '', last, uniforms }) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey() + ' house ' + name, vary = 'varying vec4 vS; varying vec3 vO;\n', f = (sh, r) => {
    was(sh, r); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('void main() {', vary + 'attribute vec4 aS; ' + (first && 'attribute vec3 aP, aQ;') + '\n$&').replace('vMw = (modelMatrix * q).xyz;', '$& vS = aS; vO = transformed; ' + (first && 'vMp = aP; vMn = aQ;'));
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', vary + head + '\n$&').replace('s.color = diffuseColor.rgb;', '$& ' + first).replace('diffuseColor.rgb = max(s.color, 0.);', '{ ' + last + ' } $&');
  };
  m.name = name; f.toString = () => key; m.onBeforeCompile = f; m.customProgramCacheKey = () => key; return m;
}
/* the face of plywood is peeled off the trunk like paper off a roll, so the rings run in long waves and tongues */
const PEELED = /* glsl */`if (vS.x > 0.) { vec4 a = mtN(texture2D(mtMix, vec2(s.p.x * .9 + vS.w * .17, s.p.z * 4.5 + vS.w * .31))), b = mtN(texture2D(mtPic, vec2(s.p.x * 1.6 + vS.w * .23, s.p.z * 3.1))); s.p.y += (a.x * .0050 + b.w * .0030) * smoothstep(.6, .9, abs(s.n.y)); }`;
/* vS: thickness of a layer, paint, gloss, number of the part. vO: place in the frame of the mesh. uBox, uIn: see the end of build() */
const TIMBER = /* glsl */`
  vec3 pc = diffuseColor.rgb; float grain = dot(s.color, vec3(.4)) / max(dot(pc, vec3(.4)), .01);
  if (vS.x > 0.) {
    /* a cut edge: one layer shows its long fibres, the next one its cut ends */
    bool alongX = abs(s.n.z) > abs(s.n.x); float edge = smoothstep(.5, .75, 1. - abs(s.n.y)), y = vMp.y / vS.x, w = max(fwidth(y), .03), d = .5 - abs(fract((y + .5) * .5) * 2. - 1.), a = mix(clamp(d / w + .5, 0., 1.), .5, smoothstep(.6, 1.7, w)), ends = alongX ? 1. - a : a, u = alongX ? s.p.x : s.p.z;
    vec4 f = mtN(texture2D(mtPic, vec2(u * 7., y * .17 + vS.w * .13))), k = mtN(texture2D(mtMix, vec2(u * 21., y * .09 + vS.w * .31)));
    vec3 e = mix(pc * vec3(.80, .80, .77) * (1. + .05 * f.x + .03 * k.x), pc * vec3(.53, .465, .375) * (1. + .10 * k.y + .07 * k.x), ends) * (1. - .55 * clamp((.055 - abs(d)) / w + .5, 0., 1.) * min(1., .13 / w));
    s.color = mix(s.color, e, edge); s.rough = mix(s.rough, .72 + .1 * ends, edge); s.grad *= 1. - edge;
  }
  s.color = mix(s.color, pc * mix(1., clamp(grain, .8, 1.1), .30), vS.y); s.rough = mix(mix(s.rough, .50, vS.y), .10, max(vS.z, 0.));
  if (vS.z < 0.) { vec4 f = mtN(texture2D(mtPic, vec2(s.p.x * 4.1, s.p.z * 27. + vS.w * .17))), g = mtN(texture2D(mtMix, s.p.xz * 19. + vS.w * .37)); s.color *= 1. - vS.z * (.13 * f.x + .07 * g.x); s.grad.z -= vS.z * (f.x * .10 + g.y * .03); s.rough = .62 + .05 * f.x; }
  /* little light gets into the open house, hardly any when the roof is on, none under the roof */
  if (vS.w < 100.) { vec3 b = vec3(abs(vO.x - uBox.x), vO.y, abs(vO.z - uBox.y)); if (all(lessThan(b, uIn))) s.ao = mix(.96, .40, pow(1. - b.y / uIn.y, .8)) * mix(1., .16, uBox.z); } else if (abs(vO.z) < uBox.w) s.ao = .16;`;
/* the wall seen through the glue, bent as by a lens and deeper in colour where the way is long; the clear coat is its skin.
   vS: direction of the bead, place across and along it. uTip: how far the tip has come along the bead, uHot: how hot the glue is there. uSee: height of the wall, thickness of a layer, press */
const GLUE = /* glsl */`
  float warm = uHot * exp(-max(uTip - vS.w, 0.) * 22.), up = max(vMw.y - uSee.x, 0.); vec3 R = refract(-s.v, s.n, .68), key = normalize(vec3(mtKey.x, .25, mtKey.z) + 1e-5);
  float way = up / max(-R.y, .16), y = clamp((vS.z + dot(R.xz, vec2(-vS.y, vS.x)) * way) / uSee.y + 3.5, 0., 6.99), w = max(fwidth(y), .05) + way * 50., light = mix(clamp((.5 - abs(fract((y + .5) * .5) * 2. - 1.)) / w + .5, 0., 1.), .5, smoothstep(.8, 2.6, w));
  float milk = 1. - exp(-way * mix(75., 20., warm)), far = saturate(.5 - .55 * dot(s.n, key));          /* light gathers on the side away from the lamp */
  s.color = mix(uWood * mix(vec3(.32, .31, .28), vec3(.84, .88, .88), light) * exp(-way * vec3(105., 170., 600.)), vec3(.52, .42, .17), milk) * (1. + .9 * far * far) * mix(1., .75, uSee.z);
  s.rough = .8; s.grad = vec3(0., -.8 / max(s.n.y, .15), 0.); s.ao = mix(1., .6, uSee.z) * (.65 + .35 * smoothstep(0., .0006, up));`;
/* the cutting mat: lines every 10 and 50 mm, worn here and there; a little sawdust; less light at the foot of the house */
const MAT = /* glsl */`
  if (s.n.y > .5) {
    vec2 q = s.p.xz * 100., w = max(fwidth(q), .001), e = abs(fract(q - .5) - .5), h = abs(fract(q * .2 - .5) - .5) * 5., in0 = step(abs(q), vec2(14.02, 9.52)), a = clamp((.018 - e) / w + .5, 0., 1.) * min(vec2(1.), .05 / w), b = clamp((.032 - h) / w + .5, 0., 1.) * min(vec2(1.), .08 / w);
    s.color = mix(s.color, mtTint, max(max(a.x, a.y) * .42, max(b.x, b.y) * .85) * in0.x * in0.y * (.61 + .5 * texture2D(mtMix, s.p.xz * 4.3).x));
    vec2 c = s.p.xz + vec2(.085, .020), g = s.p.xz - vec2(.02, .045); float near = 1.5 * exp(-dot(c, c) * 620.) + .75 * exp(-dot(g, g) * 900.); float fine = near + mtN(texture2D(mtMix, s.p.xz * 7.3)).y, small = length(fwidth(s.p.xz)) * 1500.; s.color = mix(s.color, vec3(.56, .43, .28), max(smoothstep(2.8 - .5 * min(small, 1.6), 3.3 + .5 * min(small, 1.6), fine) * mix(.8, .5, min(small, 1.)), .085 * min(near, 1.2) * smoothstep(-1.6, 1.8, mtN(texture2D(mtMix, s.p.xz * 3.1 + .2)).x + .5 * fine)));
    c = max(abs(s.p.xz - vec2(.019, -.027)) - vec2(.060, .0425), 0.); s.ao = .45 + .55 * sqrt(dot(c, c) / (dot(c, c) + .003));
  }`;

/* The bead of glue: one body, made of rings of ACROSS points. The laid part lies ready and is shown up to SETTLED mm behind the tip; it begins with a round end, BACK mm long, CAP rings.
   The piece at the tip is worked out anew for every picture: FRONT rings, those from NEAR on for its round front end, AHEAD mm long. While the roof presses, the whole bead is worked out anew */
const ACROSS = 15, FRONT = 20, NEAR = FRONT - 9, BACK = 2.7, AHEAD = 2.8, SETTLED = 7, CAP = 8;
function bead(THREE, M, F) {
  const H = mm(F.HOUSE), L = F.BEAD.all / MM, n = ceil(L / .9), step = L / n, rings = CAP + n + 1, all = (FRONT + rings) * ACROSS, Q = new Float32Array(n * 4 + 4), I = [], vec = () => new THREE.Vector3(), u = vec(), w = vec(), q = vec();
  for (let k = 0; k <= n; k++) { const at = (e) => u.fromArray(F.bead(clamp(k / n + e))); w.copy(at(1e-3)).sub(at(-1e-3)).normalize(); at(0).divideScalar(MM); Q.set([u.x, u.z, w.x, w.z], k * 4); }
  const S = list(ACROSS, (j) => sin((j / (ACROSS - 1) - .5) * PI)), C = S.map((v) => max(0, 1 - v * v) ** .43), end = (x) => sqrt(max(1e-4, 1 - x * x)), on = (i, f, k) => mix(Q[i * 4 + k], Q[i * 4 + 4 + k], f), far = (k) => k < CAP ? -BACK * cos(k / CAP * PI / 2) : (k - CAP) * step;
  for (let k = 0; k < FRONT + rings - 1; k++) if (k !== FRONT - 1) for (let j = 0; j < ACROSS - 1; j++) { const a = k * ACROSS + j; I.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS); }
  const g = new THREE.BufferGeometry(), at = [['position', 3], ['normal', 3], ['aS', 4]].map(([k, m]) => { const b = new THREE.BufferAttribute(new Float32Array(all * m), m).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }), [P, N, T] = at.map((b) => b.array), part = at.map((b) => ({ start: 0, count: FRONT * ACROSS * b.itemSize }));
  g.setIndex(I); g.boundingSphere = new THREE.Sphere(vec().set(H.x, H.h, H.z).multiplyScalar(MM), F.HOUSE.w); let whole = true, was = -1; at[0].onUpload(() => { whole = false; });

  /* ring number r across the bead, d mm from its beginning; behind: way from it to the tip; grow: size of the first drop, up to 1; p: press */
  function ring(r, d, behind, grow, p) {
    const i = clamp(floor(d / step), 0, n - 1), f = d / step - i, x = on(i, f, 0), z = on(i, f, 1), tx = on(i, f, 2), tz = on(i, f, 3), under = 1 - soft(1.5, 5.5, behind), k = end(min(0, d) / BACK / grow) * end(min(0, behind) / AHEAD / grow);
    const wide = 2.86 * (1 + .04 * sin(d * .19 + 1) + .014 * sin(d * .43 + 2.2 + sin(d * .17))) * (1 + .1 * exp(-d * d / 9)) * k * grow, high = mix(H.line * (.968 - .025 * sin(d * .27 + .5) - .007 * sin(d * .61 + 2 + sin(d * .21))), 2.62, under) * k ** .8 * grow;
    const off = (.14 * sin(d * .17 + .4) + .03 * sin(d * .47)) * (1 - under), gap = mix(H.line, H.flat, p), o = gap / 2, flat = max(0, .775 * wide * high / gap - .3 * gap);
    for (let j = 0; j < ACROSS; j++) {
      let a = wide * S[j], y = high * C[j];
      if (p > 0) {          /* flat, with round edges */
        const s = min(j, ACROSS - 1 - j), t = min(s / 4 - .5, .5) * PI, b = s < 5 ? flat + o * .8 * cos(t) : flat * (1 - (s - 4) / ((ACROSS - 1) / 2 - 4)); a = mix(a, j === s ? -b : b, p); y = min(gap, mix(y, o + o * sin(t), p));
      }
      a += off; const v = r * ACROSS + j; P[v * 3] = (x - tz * a) * MM; P[v * 3 + 1] = (H.h + y) * MM; P[v * 3 + 2] = (z + tx * a) * MM; T[v * 4] = tx; T[v * 4 + 1] = tz; T[v * 4 + 2] = a * MM; T[v * 4 + 3] = d * MM;
    }
  }
  const point = (v, k, j) => v.fromArray(P, (k * ACROSS + j) * 3);
  function normals(from, to) { for (let k = from; k < to; k++) for (let j = 0; j < ACROSS; j++) point(w, k, min(ACROSS - 1, j + 1)).sub(point(q, k, max(0, j - 1))).cross(point(u, min(to - 1, k + 1), j).sub(point(q, max(from, k - 1), j))).normalize().toArray(N, (k * ACROSS + j) * 3); }
  function set(glue, heat, p) {
    const tip = clamp(glue) * L, grow = .6 + .4 * sqrt(clamp(tip / 4)), k0 = tip > SETTLED + 1 ? min(rings - 1, CAP + floor((tip - SETTLED) / step)) : 0; uTip.value = tip * MM; uHot.value = heat; uSee.value.z = p; if (!(mesh.visible = glue > 0)) return;
    for (let r = 0; r < FRONT; r++) { const d = r < NEAR ? mix(far(k0) * (k0 ? 1 : grow), tip, r / NEAR) : tip + AHEAD * grow * sin((r - NEAR) / (FRONT - 1 - NEAR) * PI / 2); ring(r, d, tip - d, grow, p); } normals(0, FRONT);
    if (p !== was) { for (let k = 0; k < rings; k++) ring(FRONT + k, far(k), 99, 1, p); normals(FRONT, FRONT + rings); was = p; whole = true; }
    for (let b = 0; b < 3; b++) { at[b].updateRanges.length = 0; if (!whole) at[b].updateRanges.push(part[b]); at[b].needsUpdate = true; } g.setDrawRange(0, (FRONT - 1 + k0) * (ACROSS - 1) * 6);
  }
  const uTip = { value: 0 }, uHot = { value: 0 }, uSee = { value: vec().set(H.h * MM, H.wall / 7 * MM, 0) }, mesh = new THREE.Mesh(g, more(M.glaze.with({ color: 0xe3b670, roughness: .8, specularIntensity: 0, clearcoatRoughness: .05, A: [0, 0, 0, 0], C: [0, 0, 0] }), 'glue', { head: 'uniform float uTip, uHot; uniform vec3 uSee, uWood;', last: GLUE, uniforms: { uTip, uHot, uSee, uWood: { value: new THREE.Color(WOOD) } } }));
  return { mesh, set };
}

export function build(THREE, M, F) {
  const G = F.HOUSE, H = mm(G), R = H.roof, t = H.wall, W = H.w / 2, D = H.d / 2, PLY = t / 7, THIN = 1.2, rnd = dice(41), root = new THREE.Group(), roof = new THREE.Group(), s = skin(THREE, rnd), steel = skin(THREE, rnd), r = skin(THREE, rnd, 100), paper = skin(THREE, rnd);
  /* colours are factors on the colour of the wood */
  const lin = (h) => new THREE.Color(h).toArray(), base = lin(WOOD), tone = (h, k = 1) => lin(h).map((v, i) => v / base[i] * k), wood = (k = 1) => { const a = k * (.95 + .1 * rnd()), b = (rnd() - .5) * .06; return [a * (1 + b * .4), a, a * (1 - b)]; }, blue = () => tone(BLUE, .94 + .12 * rnd()), cream = () => tone(CREAM, .96 + .08 * rnd());
  /* places. wall: the board stands, seen from outside: x to the right, z up, y into the wall. lying: an outline in x and height, drawn out along the ridge */
  const at = (x, y, z, a = 0, b = 0, c = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, b, c, 'YXZ')).setPosition(x, y, z), out = (m, d) => m.clone().multiply(at(0, -d, 0)), basis = (x, y, z, p) => new THREE.Matrix4().fromArray([...x, 0, ...y, 0, ...z, 0, ...p, 1]);
  const wall = (nx, nz, x = H.x, y = UP, z = H.z) => basis([nz, 0, -nx], [-nx, 0, -nz], [0, 1, 0], [x + nx * W, y, z + nz * D]), lying = (z) => basis([1, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, z]);
  /* a painted strip, d in front of its place */
  const strip = (to, m, d, colour, ...shape) => to.part(out(m, d), colour, 0, 1).plate(...shape);

  const lev = (H.h - UP) / 7, comb = (w, own) => { const p = []; for (let i = 0; i < 7; i++) { const g = i % 2 === own ? .06 : -.06, x = g > 0 ? w : w - t; p.push([x, i && i * lev + g], [x, (i + 1) * lev - (i < 6 && g)]); } return [...p, ...p.map(([x, y]) => [-x, y]).reverse()]; };
  const DOOR = { x: -26, y: 3, w: 13.6, h: 50 }, WIN = { x: 24, y: 45, w: 10.6, h: 12.4 }, hole = (x, g = 0) => rect(x, WIN.y, WIN.w + g, WIN.h + g), front = wall(0, 1), sides = [wall(1, 0), wall(-1, 0)];
  s.part(front, wood(), PLY).plate(comb(W, 0), t, .35, [arch(DOOR.x, DOOR.y, DOOR.w, DOOR.h), hole(WIN.x)]); s.part(wall(0, -1), wood(), PLY).plate(comb(W, 0), t);
  for (const m of sides) s.part(m, wood(), PLY).plate(comb(D, 1), t, .35, [hole(0)]); s.part(at(H.x, UP + .3, H.z), wood(.95)).plate(rect(0, 0, W - t - .2, D - t - .2), 3, .3);

  /* a window: frame, sash with four panes, sill, shutters of three strips and two battens */
  const glazed = (m, x, shut) => {
    const y = WIN.y; strip(s, m, 1.5, cream(), hole(x, 2.6), 1.6, .35, [hole(x, -.2)]); strip(s, m, -3.4, cream(), hole(x, -.15), 2, .3, TWO.flatMap((k) => TWO.map((l) => rect(x + k * 4.9, y + l * 5.8, 4, 4.9)))); strip(s, m, 5.2, cream(), rect(x, y - 16.05, 15.2, 1.15), 5.4, .5);
    if (shut) for (const k of TWO) { const c = x + k * 18.8; for (const j of [-1, 0, 1]) strip(s, m, 1.9, blue(), rect(c + j * 3.4, y, 1.67, 14), 1.9); for (const l of TWO) strip(s, m, 2.8, blue(), rect(c, y + l * 8.6, 4.3, 1.4), 1); }
  };
  glazed(front, WIN.x, true); for (const m of sides) glazed(m, 0);

  /* the door: four boards, one behind them, iron straps, frame, brass knob, step */
  { const { x, y, w, h } = DOOR, a = w - .3, leaf = out(front, -3.6);
    for (let i = 0; i < 4; i++) { const l = a * (i / 2 - 1) + .05, e = l + a / 2 - .1; strip(s, leaf, 0, blue(), [[x + l, y + .4], [x + e, y + .4], ...list(6, (k) => { const u = mix(e, l, k / 5); return [x + u, y + h - w + sqrt(max(0, a * a - u * u)), k % 5 ? 1 : 0]; })], 3.2, .4); }
    s.part(out(front, -t), wood(.9), THIN).plate(box(x - w - 3, x + w + 3, 3.4, y + h + 3), 1.4, .2);
    for (const v of [y + 10, y + 34]) s.part(out(leaf, .5), tone(0x25282c), 0, 1, .2).plate([[x - a + .4, v - 1.2], [x + 4, v - .7], [x + 5.6, v], [x + 4, v + .7], [x - a + .4, v + 1.2]], .6, .15);
    strip(s, front, 1.6, cream(), arch(x, .2, w + 3, h + 5.8, 16), 1.7, .35, [arch(x, y, w - .2, h - .2, 16)]);
    steel.part(leaf.clone().multiply(at(x + 9.6, 0, y + 22, PI)), [1, .7, .3]).turned([[[1.5, 0], [1.5, .3], [.7, .6], [.6, 1.2], [1.2, 1.6], [1.55, 2.4], [1.25, 3.2], [.6, 3.55], [0, 3.6]]], 16); s.part(at(H.x + x, UP, H.z + D + 5.6), wood(.86)).plate(rect(0, 0, 18, 5.4, .5), 3, .5); }

  /* the roof. TOP: height where the surfaces of the two slopes meet; under: the same at depth o under the surface, low: where that reaches the foot */
  const TOP = R.h - 1.9, SLOPE = 34.9 * PI / 180, ca = cos(SLOPE), sa = sin(SLOPE), ZR = R.d / 2, slope = (k) => basis([k * ca, -sa, 0], [k * sa, ca, 0], [0, 0, k], [0, TOP, 0]), under = (o) => TOP - o / ca, low = (o) => (under(o) - .4) / tan(SLOPE), slab = (k, a, b) => [[.05 * k, under(a)], [k * low(a), .4], [k * low(b), .4], [.05 * k, under(b)]];
  for (const k of [1, -1]) {
    const m = wall(0, k, 0, 0, 0); r.part(m, wood(), THIN).plate([[-W, 0], [W, 0], [W, .7], [0, under(8.8) - .1], [-W, .7]], 6, .3, k > 0 ? [disc(0, 18, 6.4)] : []);
    if (k > 0) { strip(r, m, 1.4, cream(), disc(0, 18, 8.7, 36), 1.5, .35, [disc(0, 18, 6.2)]); strip(r, m, -2, cream(), rect(0, 18, .8, 6.4), 1.6, .3); strip(r, m, -2.1, cream(), rect(0, 18, 6.4, .8), 1.6, .3); }
  }
  r.part(lying(D - 6.1), wood(.95)).plate([[1 - W, 0], [W - 1, 0], [W - 8, 4], [8 - W, 4]], H.d - 12.2, .2);
  for (const k of TWO) { r.part(lying(ZR - 3.4), wood(.93)).plate(slab(k, 8.8, 3.6), R.d - 6.8, .2); for (const z of [ZR - .8, 3.3 - ZR]) strip(r, lying(z), 0, cream(), slab(k, 9.5, 3), 2.5); }
  /* shingles, drawn from the lower end back. A joint never lies over a joint of the row below */
  const CX = R.chimney[0], CA = R.side / 2, c0 = (CX - CA) / ca, c1 = (CX + CA) / ca;
  for (const k of TWO) for (let row = -1, below = []; row < 7; row++) {
    const first = row < 0, end = 89.2 - max(0, row) * 12.4, joints = []; let z = .15 - ZR;
    while (z < ZR - 1) {
      let w = 10 + 5 * rnd(); if (ZR - z - w < 8) w = ZR - .15 - z; else for (let q = 0; q < 6 && below.some((b) => abs(b - z - w) < 2.6); q++) w += 1.1;
      const mid = z + w / 2; z += w; joints.push(z); if (k > 0 && end > c0 + 2 && end - 2.48 < c1 && abs(mid) + w / 2 < CA) continue;
      const e = end - (first ? 2.2 : row ? 1.1 * rnd() - .55 : .4 * rnd()), h = 1.7 * (.88 + .24 * rnd()), y = first ? -3.7 : -(.05 + .25 * rnd()) - h, turns = (rnd() - .5) * .022, tilt = (first ? .03 : .078) + (rnd() - .5) * .012, red = tone(RED, .8 + .42 * rnd()), warm = 1 + (rnd() - .5) * .3; red[1] *= warm; red[2] *= warm * .95; const worn = red.map((v) => v * 1.12 + .004);
      r.part(slope(k).multiply(at(e, y, mid, 0, turns, tilt)), (x, v) => (x > -.25 && v > h / 2 ? worn : red), 0, 1, -1).plate(box(first ? -12 : -21, 0, .22 - w / 2, w / 2 - .22), h, .32);
    }
    below = joints;
  }
  /* the ridge; the chimney: courses of two bricks, a cap with a pot, a skirt of sheet metal round its foot */
  for (let i = 0; i < 6; i++) { const l = (R.d - .3) / 6, y = TOP - (i % 2 ? .12 : .05), e = 9.4 * ca, f = y - 9.4 * sa; r.part(lying(ZR - .15 - i * l), tone(RED, .82 + .3 * rnd()), 0, 1, -.6).plate([[0, y], [e, f], [e + 1.5 * sa, f + 1.5 * ca], [0, y + 1.55 / ca], [-e - 1.5 * sa, f + 1.5 * ca], [-e, f]], l - .25); }
  for (let i = 0; i < 10; i++) for (const k of TWO) r.part(at(CX, 27.4 + i * 5.6, 0, 0, i % 2 ? PI / 2 : 0).multiply(at(0, 0, k * CA / 2)), wood(.9 + .16 * rnd())).plate(rect(0, 0, CA, CA / 2 - .04, .3), 5.56, .15);
  { const y = 83.4, h = R.top - y; r.part(at(CX, y, 0), wood()).plate(rect(0, 0, CA + 1.6, CA + 1.6, .6), h - 1.4, .6); r.part(at(CX, y, 0), (x, v, z) => tone(hypot(x, z) < 3.7 ? 0x3a2a20 : 0xb98d62), 0, .5).turned([[[6, h - 1.5], [6, h - .4]], [[5.7, h], [4, h]], [[3.6, h - .3], [3.6, h - 5]], [[3.6, h - 5], [0, h - 5]]], 24); }
  r.part(slope(1).multiply(at(0, -1.9, 0)), tone(0x5c6268), 0, 1, .45).plate(box(c0 - 3, c1 + 4, -CA - 3.2, CA + 3.2, .8), 2.5, .5, [box(c0 + .1, c1 - .1, .1 - CA, CA - .1)]);

  /* the mat, scraps, spare shingles */
  paper.part(at(0, 0, 0), [1, 1, 1]).plate([[145, 100], [-145, 100], [-145, -100], [145, -100]].flatMap(([x, z], i) => turn(x, z, 5, i / 2, i / 2 + .5, 5)), UP, .45);
  for (const [x, z, a, shape, h, ply] of [[-112, -20, .5, [[0, 0], [38, 0], [0, 26]], 6, THIN], [-128, 14, -.7, rect(0, 0, WIN.w, WIN.h), t, PLY], [92, 16, 2.5, [[0, 0], [30, 0], [0, 21]], 6, THIN], [-92, 34, 0, disc(0, 0, 6.1, 24), 6, THIN]]) s.part(at(x, UP, z, 0, a), wood(), ply).plate(shape, h, .3);
  for (const [x, z, a, k, c] of [[99, 46, .5, 0, 1], [98.5, 46.5, .42, 1, 1], [99.5, 45.5, .66, 2, 1], [99, 46.2, .47, 3, 1], [98.2, 45.8, .8, 4, 1], [79, 40, 1.9, 0, 0]]) s.part(at(x, UP + k * 1.65, z, 0, a), c ? tone(RED, .85 + .3 * rnd()) : wood(), 0, c, -1).plate(rect(0, 0, 11, 6), 1.65, .3);

  /* a pencil with six sides: u counts the points of its outline q */
  { const Q = 3.55, f = (u, _, a) => { const c = min(Q / cos(asin(cos(a * 3)) / 3), Q * 1.115), q = [[c * .94, 0], [c, .4], [c, 118 - c / .17], [1.05, 111.8], [.16, 117]], i = min(3, floor(u)), x = mix(q[i][0], q[i + 1][0], u - i); return [x * cos(a), mix(q[i][1], q[i + 1][1], u - i), x * sin(a)]; };
    const lie = at(12, UP + Q, 52, 0, .3, -PI / 2).multiply(at(0, -59, 0)); s.part(lie, tone(0xb8842c), 0, 1, .4).turned([[[0, 0], [1, 0]], [[1, 0], [2, 0]]], 24, f); s.part(lie, tone(0xd8b083), 0, .6).turned([[[2.001, 0], [3, 0]]], 24, f); s.part(lie, tone(0x2a2b2e), 0, 1, .5).turned([[[3.001, 0], [4, 0]]], 24, f); s.part(lie, tone(0x9a6a40), 0, .5).turned([[[Q * .94, 0], [0, 0]]], 24); }

  /* a tin of paint, its lid, a brush: it leans on the rim, its end lies on the worktop */
  { const tin = at(156, 0, 56), lid = at(184, .6, 94), red = tone(RED, 1.05), lie = at(265.5, 2.75, 73.5, 0, -.19, PI / 2 - .322), flat = (r, y, f) => { const e = soft(92, 116, y); return [r * cos(f) * (1 + .35 * e), y, r * sin(f) * (1 - .45 * e)]; };
    steel.part(tin, [1, 1, 1]).turned([[[19, 0], [20.5, .1], [20.9, .8], [20.5, 1.5], [20, 1.9]], [[20, 1.9], [20, 27.6]], [[20, 27.6], [20.7, 28.4], [20.9, 29.4], [20.3, 30.2], [18.8, 30.2], [18.2, 29.6], [18.1, 28.4]], [[18.1, 28.4], [16.8, 28.4]], [[16.8, 28.4], [16.8, 12]]], 48); s.part(tin, red, 0, 1, .9).turned([[[16.9, 23.6], [16.3, 22.7], [15, 22.4], [6, 22.3], [0, 22.3]]], 40);
    steel.part(lid, [.95, .95, .95]).turned([[[17.6, 0], [18.4, .3], [18.4, 3.2]], [[18.4, 3.2], [19.8, 3.4], [20, 4], [19.6, 4.5], [17.8, 4.4], [17.4, 3.8], [17.2, 1.4]]], 48); s.part(lid, red, 0, 1, .8).turned([[[17.3, 3.3], [16, 2.9], [0, 2.8]]], 40);
    s.part(lie, tone(0x9b5b34), 0, .55, .45).turned([[[0, -.2], [1.8, .2], [2.6, 1.4], [3, 5], [2.7, 16], [2.5, 30], [2.9, 48], [3.5, 66], [3.3, 78], [2.6, 87], [2.4, 92]]], 16, flat); steel.part(lie, [.98, .86, .62]).turned([[[2.5, 87], [2.75, 88], [2.7, 90], [2.95, 91.4], [2.9, 100], [3.1, 108], [3, 110]]], 20, flat);
    s.part(lie, (x, y) => (y > 118 ? red : tone(0x8a6a45)), 0, 1, .2).turned([[[2.9, 110], [3.3, 114], [3.4, 118]], [[3.4, 118.1], [3.3, 122], [2.6, 128], [1.4, 132], [0, 133]]], 20, flat); }

  /* for the light in the house. uBox: x and z of its middle, how far the roof closes it (0..1), half the way between the gables of the roof; uIn: half its inner width, its height, half its
     inner depth. line: the bead of glue */
  const uBox = { value: new THREE.Vector4(H.x, H.z, 0, D - 6.05).multiplyScalar(MM) }, uIn = { value: new THREE.Vector3(W - t, H.h, D - t).addScalar(.1).multiplyScalar(MM) }, line = bead(THREE, M, F);
  const timber = more(M.beech.with({ color: WOOD, tint: LATE, roughness: .6, vertexColors: true, A: [0, 0, .0046, .42], B: [0, .8, 0, 1] }), 'timber', { first: PEELED, last: TIMBER, head: 'uniform vec4 uBox; uniform vec3 uIn;', uniforms: { uBox, uIn } });
  const add = (to, o, name) => { o.name = name; o.castShadow = o.receiveShadow = true; to.add(o); return o; }, mesh = (k, m) => new THREE.Mesh(k.done(), m), mat = add(root, mesh(paper, more(M.rubber.with({ color: 0x1f2d3a, tint: 0x869ca6, roughness: .82, specularIntensity: .45 }), 'mat', { last: MAT })), 'mat'); mat.position.set(H.x - 19, 0, H.z + 27).multiplyScalar(MM); mat.rotation.y = .018;
  add(root, mesh(s, timber), 'walls'); add(root, mesh(steel, M.steelPolished.with({ vertexColors: true, roughness: .22 })), 'metal'); add(roof, mesh(r, timber), 'shingles'); add(root, line.mesh, 'glue'); root.add(roof); root.name = 'house'; roof.name = 'roof';

  function set(q) {
    const on = q.roof === 'house', p = clamp(q.press ?? on); line.set(q.glue || 0, q.hot || 0, p);
    if (q.roof === 'hand' && (roof.parent !== root || !q.at)) return; if (roof.parent !== root) root.add(roof); roof.quaternion.identity();
    if (q.roof === 'hand') roof.position.fromArray(q.at); else if (on) roof.position.set(G.x, G.h + mix(G.line, G.flat, p), G.z); else roof.position.set(G.roof.x, 0, G.roof.z);
    uBox.value.z = 1 - soft(.002, .075, hypot(roof.position.x - G.x, roof.position.y - G.h, roof.position.z - G.z));
  }
  const still = { glue: .5, hot: 1, roof: 'hand', press: 0, hold: 1, at: [G.roof.x + .01, .105, G.roof.z - .005] }; set(still); return { root, set, still, roof };
}
