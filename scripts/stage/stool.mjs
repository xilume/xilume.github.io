/* Room 1, "bench": a low wooden stool on a felt mat. Its two front legs are loose and lean outward. One screw goes through the seat into each of them and pulls it tight.

     import { build } from './stool.mjs';
     const stool = build(THREE, M, F); scene.add(stool.root);        M: materials() of materials.mjs, F: the module film.mjs
     stool.set(F.world(t).bench);                                    the state at second t, for example { screw: [0.4, 0], shake: 0 }

   build() gives { root, set, still, turn }:
     set(state)    screw: one share for each front leg. 0: the screw stands out and the leg leans, 1: the screw is tight and the leg stands straight.
                   shake: -1..1, a loose leg rocks by up to 0.9 degrees
     still         a state for a still picture
     turn(i, u)    angle of screw i at the share u, in radians about the upward axis. Minus is clockwise, seen from above. The bit has to turn with the screw:
                   tools.set('driver', { angle: -stool.turn(i, u) })
   CROSS           the cross in the head of a screw, see below

   Metres, in the frame of the room: origin on the worktop in the middle of the work place, +x to the viewer's right, +y up, +z towards the viewer. F.STOOL gives place and size.
   The seat lies 3.8 mm higher than F.STOOL.top. The film leads the end of the bit from top + proud down to top, but a bit stands in the cross of a screw, not on its face, and that
   cross is 3.8 mm deep. F.STOOL.bite can be left out: it says, in metres, how far the film itself leads the bit into the cross, and the stool comes down by the same.

   How it is made. The seat is one board with a shallow hollow, its lower edge is cut back. Two battens under it keep it flat. Each of the four turned legs ends in a round pin
   that sits in a hole in a batten. A countersunk screw from above pulls the leg up until its shoulder is tight. On each side a rail joins the front leg and the rear leg, one more
   rail joins the two rear legs.
   A loose front leg tilts about the outer edge of its shoulder, so the joint opens on the inside, and its rail swings with it. The deeper the screw goes, the less the leg leans.
   The joint is shut just before the head reaches its seat. */

const { PI, abs, sin, cos, tan, atan2, hypot, min, max, pow, sign, ceil, floor } = Math, TAU = PI * 2, RAD = PI / 180, MM = 0.001;
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dice = (a) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* The screws: 5 mm thick, countersunk, with a cross in the head. CROSS repeats the tip of the bit in tools.mjs, so both have to be changed together. Millimetres.
   deep: how far the tip goes into a head. tip(h): the tip h above its end, [length of a wing from the axis, half its width]. The cross in a head is a little wider.
   SCREW: radius of the head, height of its rim, radius of the core and over the thread; turns: full turns from loose to tight */
export const CROSS = { deep: 3.8, tip: (h) => [mix(0.9, 2.5, clamp((h - 0.2) / 3.8)), 0.707 * mix(0.42, 3, clamp((h - 0.2) / 12.6))] };
const SCREW = { head: 5.0 * MM, rim: 0.55 * MM, core: 1.6 * MM, out: 2.5 * MM, turns: 4 };
const SPLAY = { x: 2.8 * RAD, z: 3.5 * RAD };          /* a tight leg is not upright: its foot stands outward (x) and to the front or the back (z) */
const WAY = [-0.34, -0.26];               /* where the foot of a loose leg goes, in radians, seen from above. 0: straight outward, minus: a little to the back, so that the open side of the joint looks at the viewer */
const MAT = 3.5 * MM, BATTEN = { w: 29.4 * MM, t: 10 * MM };          /* thickness of the mat; width and thickness of a batten */

/* ================================================================ shapes */
/* a line with rounded corners: points [r, y, radius] -> [r, y, normal r, normal y]. The outside is on the left. A corner without a radius stays sharp. step: degrees from point to point in a corner */
function line(pts, step = 13) {
  const out = [], n = pts.length, dir = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [x / l, y / l, l]; };
  pts.forEach((p, i) => {
    const a = i ? dir(pts[i - 1], p) : null, b = i < n - 1 ? dir(p, pts[i + 1]) : null, d = a || b;
    if (!a || !b) return out.push([p[0], p[1], -d[1], d[0]]);
    const turn = atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), t = tan(abs(turn) / 2);
    if (!p[2] || abs(turn) < 1e-3) return out.push([p[0], p[1], -a[1], a[0]], [p[0], p[1], -b[1], b[0]]);
    const cut = min(p[2] * t, a[2] * (i > 1 ? 0.5 : 1), b[2] * (i < n - 2 ? 0.5 : 1)), r = cut / t * (turn < 0 ? 1 : -1), cx = p[0] - a[0] * cut + r * a[1], cy = p[1] - a[1] * cut - r * a[0], g0 = atan2(a[0], -a[1]), k = max(2, ceil(abs(turn) / RAD / step));
    for (let q = 0; q <= k; q++) { const g = g0 + turn * q / k; out.push([cx + r * cos(g), cy + r * sin(g), cos(g), sin(g)]); }
  });
  return out;
}
/* collects surfaces, each with exact normals, into one geometry */
function skin(THREE) {
  const P = [], N = [], T = [], C = []; let I = []; const v = new THREE.Vector3();
  const s = {
    place: null,          /* a matrix: it moves everything that is added from now on. null: nothing is moved */
    put(p, n, u = 0, w = 0, shade = 1) {
      if (s.place) { v.set(p[0], p[1], p[2]).applyMatrix4(s.place); P.push(v.x, v.y, v.z); v.set(n[0], n[1], n[2]).transformDirection(s.place); N.push(v.x, v.y, v.z); } else { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); }
      T.push(u, w); shade.length ? C.push(...shade) : C.push(shade, shade, shade); return P.length / 3 - 1;
    },
    /* rows x columns of points that hang together. at(i, j) -> the arguments of put() */
    net(rows, cols, at) {
      const o = P.length / 3, w = cols + 1; for (let i = 0; i < rows; i++) for (let j = 0; j <= cols; j++) s.put(...at(i, j));
      for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = o + i * w + j; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } return o;
    },
    /* a turned part, its axis is y. prof: points of line(), seg: steps round, shade(y): how light the part is at this height, or its colour [r, g, b] */
    turned(prof, seg, shade) { return s.net(prof.length, seg, (i, j) => { const q = prof[i], f = j / seg * TAU, c = cos(f), z = sin(f); return [[q[0] * c, q[1], q[0] * z], [q[2] * c, q[3], q[2] * z], j / seg, i / prof.length, shade ? shade(q[1]) : 1]; }); },
    /* fills the space between two closed lines of points. Both go once round (x, z) */
    stitch(A, B, x, z) {
      const lap = (L) => { const n = L.length, w = L.map((k) => atan2(P[k * 3 + 2] - z, P[k * 3] - x)), step = (i) => { const d = w[(i + 1) % n] - w[i]; return d - TAU * Math.round(d / TAU); }; let sum = 0; for (let i = 0; i < n; i++) sum += step(i); if (sum < 0) return lap(L.slice().reverse()); let i = w.indexOf(min(...w)), g = w[i]; return L.map(() => { const o = [g, L[i]]; g += step(i); i = (i + 1) % n; return o; }); };
      const a = lap(A), b = lap(B), n = a.length, m = b.length, at = (l, k) => l[k % l.length][0] + (k >= l.length ? TAU : 0);
      for (let i = 0, j = 0; i < n || j < m;) if (j >= m || (i < n && at(a, i + 1) < at(b, j + 1))) { I.push(a[i % n][1], a[(i + 1) % n][1], b[j % m][1]); i++; } else { I.push(a[i % n][1], b[(j + 1) % m][1], b[j % m][1]); j++; }
    },
    /* cuts a round hole into a level face at height 0 and gives its edge a clean circle */
    hole(x, z, r, seg) {
      const keep = [], edge = new Map(), near = (t) => { let turn = 0; for (let k = 0; k < 3; k++) { const a = I[t + k] * 3, b = I[t + (k + 1) % 3] * 3, ax = P[a] - x, az = P[a + 2] - z, dx = P[b] - P[a], dz = P[b + 2] - P[a + 2], u = clamp(-(ax * dx + az * dz) / (dx * dx + dz * dz || 1)); if (hypot(ax + dx * u, az + dz * u) < r) return true; turn += sign(ax * dz - az * dx); } return abs(turn) === 3; };
      for (let t = 0; t < I.length; t += 3) {
        if (N[I[t] * 3 + 1] < 0.9 || !near(t)) { keep.push(I[t], I[t + 1], I[t + 2]); continue; }
        for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3]; if (!edge.delete(b + ' ' + a)) edge.set(a + ' ' + b, [a, b]); }
      }
      I = keep; const next = new Map(edge.values()), loop = [next.keys().next().value]; for (let k = next.get(loop[0]); k !== loop[0]; k = next.get(k)) loop.push(k);
      const ring = Array.from({ length: seg }, (_, k) => s.put([x + cos(k / seg * TAU) * r, 0, z + sin(k / seg * TAU) * r], [0, 1, 0])); s.stitch(loop, ring, x, z);
    },
    /* every triangle is turned so that it faces the way its normals say */
    done() {
      const K = []; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; if (hypot(x, y, z) < 1e-13) continue;
        x * (N[a] + N[b] + N[c]) + y * (N[a + 1] + N[b + 1] + N[c + 1]) + z * (N[a + 2] + N[b + 2] + N[c + 2]) < 0 ? K.push(I[t], I[t + 2], I[t + 1]) : K.push(I[t], I[t + 1], I[t + 2]); }
      const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', T, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(K); return g;
    }
  };
  return s;
}
/* a rectangle with round corners: [x, z, normal x, normal z]. a, b: half its sides, r: radius of a corner, m: steps in a corner */
const rect = (a, b, r, m) => { const out = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= m; i++) { const f = (q + i / m) * PI / 2, c = cos(f), z = sin(f); out.push([(q % 3 ? r - a : a - r) + c * r, (q < 2 ? b - r : r - b) + z * r, c, z]); } return out; };
/* a board: its outline and the profile of its edge [way out from the outline (minus: inward), y, normal out, normal y], from the upper face round to the lower one */
const slab = (s, O, edge, shade = 1) => { const n = O.length, L = edge.length; s.net(L + 2, n, (i, j) => { const o = O[j % n], p = edge[clamp(i - 1, 0, L - 1)], k = i && i <= L ? 1 : 0; return [[(o[0] + o[2] * p[0]) * k, p[1], (o[1] + o[3] * p[0]) * k], [o[2] * p[2], p[3], o[3] * p[2]], 0, 0, shade.call ? shade(p) : shade]; }); };
/* a soft rectangle, between an ellipse (n = 2) and a rectangle (n large): [x, z, normal x, normal z], evenly spread and closer where it bends */
function outline(a, b, n, count) {
  const D = 1440, raw = Array.from({ length: D + 1 }, (_, i) => { const f = -PI / 2 + i / D * TAU, c = cos(f), s = sin(f), r = pow(pow(abs(c) / a, n) + pow(abs(s) / b, n), -1 / n), x = c * r, z = s * r, u = sign(x) * pow(abs(x) / a, n - 1) / a, w = sign(z) * pow(abs(z) / b, n - 1) / b, l = hypot(u, w); return [x, z, u / l, w / l]; }), sum = [0];
  for (let i = 1; i <= D; i++) sum.push(sum[i - 1] + hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]) + 0.05 * hypot(raw[i][2] - raw[i - 1][2], raw[i][3] - raw[i - 1][3]));
  const out = []; for (let k = 0, i = 0; k < count; k++) { const g = k / count * sum[D]; while (sum[i + 1] < g) i++; const t = (g - sum[i]) / (sum[i + 1] - sum[i]); out.push(raw[i].map((v, c) => mix(v, raw[i + 1][c], t))); } return out;
}

/* ================================================================ screws */
/* the cross, 48 points round. r: from the axis to the end of a wing, w: half the width of a wing */
const cross = (r, w) => { const out = [], f0 = Math.asin(min(0.7, w / r)); for (let k = 0; k < 4; k++) for (const q of [-0.8, -0.45, -0.12, 0, 0.45, 1, 1.55, 2, 2.12, 2.45, 2.8, 3]) { const e = q < 0 ? f0 - q * (PI / 4 - f0) : q <= 2 ? abs(1 - q) * f0 : f0 + (q - 2) * (PI / 4 - f0), g = k * PI / 2 + (q < 1 ? -e : e), d = min(r, w / max(1e-6, sin(e))) * (abs(e - f0) < 1e-6 ? 0.97 : 1); out.push([cos(g) * d, sin(g) * d]); } return out; };
/* a stack of such lines [height, points] as a surface. into: +1 a pocket, -1 a solid */
function stack(s, levels, into, shade) {
  const n = levels[0][1].length, L = levels.length, at = (i, j) => { const [y, p] = levels[clamp(i, 0, L - 1)], q = p[(j + n) % n]; return [q[0], y, q[1]]; };
  return s.net(L, n, (i, j) => { const p = at(i, j), a = at(i, j - 1), b = at(i, j + 1), c = at(i - 1, j), d = at(i + 1, j), ux = b[0] - a[0], uz = b[2] - a[2], wx = d[0] - c[0], wy = d[1] - c[1], wz = d[2] - c[2]; let x = -uz * wy, y = uz * wx - ux * wz, z = ux * wy; const l = hypot(x, y, z) || 1, k = (x * p[0] + z * p[2]) * into > 0 ? -1 / l : 1 / l; return [p, [x * k, y * k, z * k], j / n, i / L, shade ? shade(p[1]) : 1]; });
}
/* one screw, its head up, the middle of the head at the origin. long: length, 0 for a head alone; pitch: from one turn of the thread to the next */
function screw(s, seg, long = 0, pitch = 0) {
  const { head: R, rim, core: c, out } = SCREW, y0 = -(R - c) - rim, D = CROSS.deep, wing = (d, air) => { const [r, w] = CROSS.tip(D - d); return cross((r + air) * MM, (w + air) * MM); }, wide = wing(0, 0.13), o = s.place ? s.place.elements : [];
  const face = s.net(1, 48, (i, j) => [[wide[j % 48][0], 0, wide[j % 48][1]], [0, 1, 0]]), body = [[R - 0.6 * MM, 0], [R, 0, 0.14 * MM], [R, -rim, 0.1 * MM], [c + 0.3 * MM, y0 + 0.3 * MM, 0.3 * MM], [c + 0.3 * MM, y0 - 0.9 * MM, 0.2 * MM]];
  if (long) body.push([c * 0.97, y0 - 1.5 * MM], [c * 0.97, -long]);
  const edge = s.turned(line(body, 24), seg); s.stitch(Array.from({ length: seg }, (_, k) => edge + k), wide.map((_, k) => face + k), o[12] || 0, o[14] || 0);
  stack(s, [[0, wide], ...[0.08, 1.3, 2.5, D - 0.2].map((d) => [-d * MM, wing(d, 0.05)]), [-(D + 0.05) * MM, cross(0.6 * MM, 0.24 * MM)], [-(D + 0.05) * MM, cross(0.02 * MM, 0.01 * MM)]], 1, (y) => mix(0.42, 0.10, clamp(-y / (2 * MM))));
  if (!long) return;
  /* thread: its profile over one pitch, carried round and down */
  const sec = line([[c, 0], [c, -0.20 * pitch], [out, -0.45 * pitch], [out, -0.53 * pitch], [c, -0.76 * pitch], [c, -pitch]]), top = y0 - 0.6 * MM, turns = (long + top) / pitch - 1, rows = ceil(turns * seg / 2);
  s.net(rows + 1, sec.length - 1, (i, j) => {
    const f = i / rows * turns, a = f * TAU, q = sec[j], r = c + (q[0] - c) * min(1, f * 1.6), e = q[3] * pitch / TAU / r, l = hypot(q[2], q[3], e);
    return [[r * cos(a), top - f * pitch + q[1], r * sin(a)], [(q[2] * cos(a) - e * sin(a)) / l, q[3] / l, (q[2] * sin(a) + e * cos(a)) / l], f, j / 8, q[0] > c ? 1 : 0.62];
  });
}
/* a spare screw with its point, seen from farther away. plain: without a thread, for those that lie at the bottom */
function spare(s, long, plain) {
  const { head: R, rim, core: c, out } = SCREW, seg = 9, pitch = 2.6 * MM, y1 = -(R - c) - rim, p = line([[0, 0], [R - 0.2 * MM, 0], [R, -0.2 * MM], [R, -rim], [c, y1], [c, y1 - 1 * MM]]), n = p.length;
  if (plain) p.push([out * 0.9, y1 - 2 * MM, 1, 0], [out * 0.9, -long + 6 * MM, 1, 0]);
  else for (let y = y1 - 1.2 * MM; y > -long + 4 * MM; y -= pitch) { const k = clamp((long + y) / (9 * MM), 0.1); p.push([c * k, y, 0.6, 0.8, 1], [out * k, y - 0.75 * MM, 0.6, 0.8, 1], [out * k, y - 0.9 * MM, 0.6, -0.8, 1], [c * k, y - 1.6 * MM, 0.6, -0.8, 1]); }
  p.push([0, -long, 0.5, -0.87]);
  /* the thread sinks by one pitch per turn; its first turn grows out of the shaft */
  s.net(p.length, seg, (i, j) => { const q = p[i], f = j / seg * TAU, x = cos(f), z = sin(f), r = q[4] && i < n + 4 ? min(q[0], mix(c, out, j / seg)) : q[0]; return [[r * x, q[1] - (q[4] ? pitch * j / seg : 0), r * z], [q[2] * x, q[3], q[2] * z]]; });
  const w = cross(2.5 * MM, 0.62 * MM); s.net(2, 48, (i, j) => [[w[j % 48][0] * i, 0.03 * MM, w[j % 48][1] * i], [0, 1, 0], 0, 0, i ? 0.22 : 0.02]);
}

/* ================================================================ the stool and what lies around it */
export function build(THREE, M, F) {
  const S = F.STOOL, root = new THREE.Group(), V3 = (x, y, z) => new THREE.Vector3(x, y, z), Y = V3(0, 1, 0), DOWN = V3(0, -1, 0); root.name = 'stool';
  const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.name = name; root.add(m); return m; };
  const top = S.top + CROSS.deep * MM - (S.bite || 0), under = top - S.seat - BATTEN.t, ground = MAT, H = under - ground, r0 = S.leg / 2, back = S.back;
  const feet = [[...S.screws[0], -1, 1], [...S.screws[1], 1, 1], [S.screws[0][0], back, -1, -1], [S.screws[1][0], back, 1, -1]];          /* x, z, and the signs of outward (x) and of forward or back (z). The first two are the loose legs */

  /* ---------- materials: one trunk, but every part from another place in it ---------- */
  const oak = (axis, off, o = {}) => M.wood.with({ axis, off, color: 0xd9c5a9, tint: 0xa2835f, roughness: 0.46, vertexColors: true, A: [0, 0, 0.0036, 0.55], B: [0, 1, 0, 1.1], ...o });
  const steel = M.steelPolished.with({ free: true, vertexColors: true, color: 0xd2d4d7, roughness: 0.40, A: [0.003, 0, 0.25, 0.1], C: [0.02, 1] });
  const felt = M.rubber.with({ color: 0x2b3038, roughness: 1, A: [0, 0.19, 0, 0.06], B: [15, 31, 20, 0], C: [0.22, 0] });          /* wool felt: quite dull, a fine nap, soft clouds */
  /* Its fibres lie in all directions, some are lighter; at the cut edge they stand out. The felt gets little light round the foot of a leg.
     foot: x, z of the middle of each foot in the frame of the mat, and its height above the mat */
  const foot = { value: Array.from({ length: 4 }, () => new THREE.Vector4(9, 9, 9, 0)) };
  {
    const was = felt.onBeforeCompile, key = felt.customProgramCacheKey() + ' felt', end = 'diffuseColor.rgb = max(s.color, 0.);';
    felt.customProgramCacheKey = () => key;
    felt.onBeforeCompile = (sh, r) => {
      was.call(felt, sh, r); if (!sh.fragmentShader.includes(end)) return; sh.uniforms.foot = foot;
      sh.fragmentShader = 'uniform vec4 foot[4];\n' + sh.fragmentShader.replace(end, `{
        vec4 a = mtTri(mtMix, s.p, s.w, 13.), b = mtTri(mtMix, s.p.zyx + .3, s.w.zyx, 21.); float hairs = a.z + b.z, nap = (a.y - .5) * 3. + (b.y - .5) * 2., side = 1. - smoothstep(.3, .8, s.n.y);
        s.color *= 1. + .24 * nap + 1.2 * hairs + side * (.6 + .6 * nap);
        float dark = 0.; for (int i = 0; i < 4; i++) { float d = length(s.p.xz - foot[i].xy); dark = max(dark, (.80 * (1. - smoothstep(.0040, .0105, d)) + .52 * exp(-max(d - .0078, 0.) / .0072)) * exp(-foot[i].z / .004)); }
        s.color *= 1. - min(dark, .9) * s.n.y;
      }
      ` + end);
    };
  }

  /* ---------- seat ---------- */
  {
    const s = skin(THREE), K = 144, O = outline(S.w / 2, S.d / 2, 5, K), R = 7 * MM, t = S.seat, hollow = (x, z) => { const u = 1 - (x / 0.090) ** 2, w = 1 - ((z + 0.004) / 0.062) ** 2; return u > 0 && w > 0 ? -4 * MM * u * u * w * w : 0; };
    const prof = line([[-R, 0], [0, 0, R], [0, -0.50 * t, 4 * MM], [-11 * MM, -t, 2.5 * MM], [-18 * MM, -t]], 10), flat = 12, e = 1e-4;
    s.net(flat + prof.length + 1, K, (i, j) => {
      const o = O[j % K], q = i < flat ? i / flat : 1, p = prof[clamp(i - flat, 0, prof.length - 1)], r = i < flat ? -R : p[0]; let x = o[0] + o[2] * r, z = o[1] + o[3] * r;
      if (i < flat) { x *= q; z *= q; const y = hollow(x, z), a = (hollow(x + e, z) - y) / e, b = (hollow(x, z + e) - y) / e, l = hypot(a, 1, b); return [[x, y, z], [-a / l, 1 / l, -b / l]]; }
      if (i === flat + prof.length) return [[0, -t, 0], [0, -1, 0]];
      return [[x, p[1], z], [o[2] * p[2], p[3], o[3] * p[2]]];
    });
    const { head: h, rim } = SCREW, sink = line([[0, -14 * MM], [2.8 * MM, -14 * MM], [2.8 * MM, -rim - (h - 2.8 * MM), 0.2 * MM], [h + 0.06 * MM, -rim], [h + 0.12 * MM, 0, 0.3 * MM], [h + 0.9 * MM, 0]], 24);
    for (const [x, z] of feet) { const u = x - S.x, w = z - S.z; s.hole(u, w, h + 0.9 * MM, 48); s.place = new THREE.Matrix4().makeTranslation(u, 0, w); s.turned(sink, 48, (y) => mix(1, 0.12, soft(-0.4 * MM, -5 * MM, y))); s.place = null; }
    /* sawn from the outer part of a wide trunk, a little askew: broad rings that close to arches */
    const board = oak('x', [0.13, 0.0095, 0.021], { tint: 0x9b7b56, A: [0, 0, 0.0092, 0.58] }); board.mt.axis.multiply(new THREE.Matrix3().setFromMatrix4(at(0, 0, 0, 0, 0.05, 0.09)));
    add(s.done(), board, 'seat').position.set(S.x, top, S.z);
  }

  /* ---------- battens: they end in a half circle right above each leg ---------- */
  {
    const s = skin(THREE), r = BATTEN.w / 2, mid = (S.screws[0][1] + back) / 2, O = rect(r, (S.screws[0][1] - back) / 2 + r, r, 14), edge = line([[-1 * MM, 1 * MM], [0, 1 * MM], [0, -BATTEN.t, 1.6 * MM], [-6 * MM, -BATTEN.t]], 18);
    for (const [x] of S.screws) { s.place = new THREE.Matrix4().makeTranslation(x, 0, mid); slab(s, O, edge); }
    add(s.done(), oak('z', [0.045, 0.012, 0.37]), 'battens').position.y = top - S.seat;
  }

  /* ---------- legs: turned, with a pin at the top. The foot is round enough to roll over when the leg tilts ---------- */
  const shoulder = r0 - 1.3 * MM, bow = 5 * MM, rf = 8.8 * MM, lowS = H - 0.052, lowB = H - 0.036;
  const body = (t) => r0 - (r0 - rf) * pow(max(0, (t - 0.2) / 0.8), 1.3) - 0.6 * MM * max(0, 1 - t / 0.2) ** 2;
  const kx = tan(SPLAY.x), kz = tan(SPLAY.z), stand = new THREE.Quaternion().setFromUnitVectors(DOWN, V3(kx, -1, kz).normalize()); let leg;
  {
    /* One shape for all four legs. It is worked out as it stands, with a level shoulder and a level foot. It is kept in the frame of its own axis, so that the grain follows the leg */
    const s = skin(THREE), prof = line([[0, 7 * MM], [7.5 * MM, 7 * MM, 0.6 * MM], [7.5 * MM, 0], [r0 - 0.6 * MM, 0, 0.7 * MM], [r0 - 0.45 * MM, -3 * MM]], 22); prof.pop();
    for (let i = 0; i <= 14; i++) { const t = mix(0.02, 0.95, i / 14), d = (body(t + 1e-3) - body(t - 1e-3)) / (2e-3 * H), l = hypot(1, d); prof.push([body(t), -t * H, 1 / l, d / l]); }
    prof.push(...line([[body(0.95), -0.95 * H], [rf, -H, bow], [0, -H]], 12).slice(1)); s.place = new THREE.Matrix4().makeRotationFromQuaternion(stand.clone().invert());
    s.net(prof.length, 36, (i, j) => { const p = prof[i], f = j / 36 * TAU, c = cos(f), z = sin(f), nx = p[2] * c, nz = p[2] * z, ny = p[3] + kx * nx + kz * nz, l = hypot(nx, ny, nz); return [[p[0] * c - kx * p[1], p[1], p[0] * z - kz * p[1]], [nx / l, ny / l, nz / l], j / 36, i / prof.length, p[1] > 0 ? 0.18 : p[1] === 0 && p[0] < 8 * MM ? 0.3 : mix(0.75, 1, soft(-0.5 * MM, -5 * MM, p[1]))]; });
    leg = s.done();
  }
  const onMat = new THREE.Matrix4(), sole = V3(0, -H * hypot(1, kx, kz), 0);          /* from the room to the mat; from the top of a leg to the middle of its foot */
  const legs = feet.map(([x, z, sx, sz], i) => {
    const m = add(leg, oak('y', [0.31 * i + 0.05, 0.017 * i, 0.023 * (i % 2)]), 'leg ' + i), q = stand.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(Y, atan2(kz, kx) - atan2(sz * kz, sx * kx))); m.position.set(x, under, z); m.quaternion.copy(q);
    /* for a loose leg: the direction it leans to (dx, dz), the axis it turns about (axle), the edge of its shoulder that stays in touch (ex, ez) */
    const way = i < 2 ? WAY[i] : 0, dx = sx * cos(way), dz = sin(way); return { m, q, x, z, sx, sz, dx, dz, axle: V3(-dz, 0, dx), ex: x + dx * shoulder, ez: z + dz * shoulder };
  });
  /* a point on the axis of a straight leg, d below the seat */
  const axis = (l, d) => V3(l.x + l.sx * tan(SPLAY.x) * d, under - d, l.z + l.sz * tan(SPLAY.z) * d);

  /* ---------- rails: their ends sit in the legs ---------- */
  const rail = (long) => {
    const s = skin(THREE), prof = [], at = [0, 0.010, 0.012, 0.014, 0.0165]; for (let i = 1; i < 14; i++) at.push(mix(0.0165, long - 0.0165, i / 14)); for (const d of [0.0165, 0.014, 0.012, 0.010, 0]) at.push(long - d);
    for (const d of at) { const e = min(d, long - d); prof.push([5.0 * MM + 1.4 * MM * soft(0.1, 0.40, e / long), long - d, 1, 0]); } s.turned(prof, 32, (y) => mix(0.25, 1, soft(0.0105, 0.0160, min(y, long - y)))); return s.done();
  };
  const A2 = axis(legs[2], lowB), B2 = axis(legs[3], lowB);
  const rear = add(rail(A2.distanceTo(B2)), oak('y', [0.77, 0.011, 0.014]), 'rail back'); rear.position.copy(A2); rear.quaternion.setFromUnitVectors(Y, B2.clone().sub(A2).normalize());
  const sides = [0, 1].map((i) => { const a = axis(legs[i + 2], lowS), b = axis(legs[i], lowS), m = add(rail(a.distanceTo(b)), oak('y', [0.9 + 0.2 * i, 0.02, 0.008 * i]), 'rail ' + i); m.position.copy(a); return { m, a, b }; });

  /* ---------- screws ---------- */
  const long = skin(THREE); screw(long, 40, 17 * MM, S.proud / SCREW.turns); const loose = long.done();
  const front = [0, 1].map((i) => { const m = add(loose, steel, 'screw ' + i); m.position.set(S.screws[i][0], top, S.screws[i][1]); return m; });
  const still = skin(THREE);
  [[S.screws[0][0], 0.41], [S.screws[1][0], -0.62]].forEach(([x, a]) => { still.place = at(x, top - 0.1 * MM, back, 0, a, 0); screw(still, 40); });
  add(still.done(), steel, 'screws');

  /* ---------- felt mat, cut by hand ---------- */
  {
    const s = skin(THREE), O = rect(0.200, 0.130, 0.014, 8).flatMap((o, i, a) => { const n = a[(i + 1) % a.length], k = hypot(n[0] - o[0], n[1] - o[1]) > 0.02 ? 14 : 1; return Array.from({ length: k }, (_, q) => o.map((v, c) => mix(v, n[c], q / k))); });
    O.forEach((o, i) => { const w = (0.35 * sin(i * 0.43) + 0.15 * sin(i * 0.97 + 1)) * MM; o[0] += o[2] * w; o[1] += o[3] * w; });
    slab(s, O, line([[-3 * MM, 0], [0, 0, 1.2 * MM], [0.2 * MM, -MAT, 0.4 * MM], [-2 * MM, -MAT]], 24)); const m = add(s.done(), felt, 'mat'); m.position.set(S.x, MAT, S.z + 0.014); m.rotation.y = 0.022; m.updateMatrix(); onMat.copy(m.matrix).invert();
  }

  /* ---------- small things beside the stool: a tin with screws, a folding rule, the stub of a pencil. Three meshes: metal, paint, wood ---------- */
  {
    const metal = skin(THREE), paint = skin(THREE), wood = skin(THREE), rnd = dice(7);
    /* tin: folded sheet with a rolled rim */
    const tin = at(0.293, 0, -0.016).multiply(new THREE.Matrix4().makeScale(0.9, 0.9, 0.9)), green = [0.055, 0.085, 0.080]; metal.place = paint.place = tin;
    metal.turned(line([[0, 0.7 * MM], [30.4 * MM, 0.7 * MM, 1.2 * MM], [30.4 * MM, 18 * MM, 0.5 * MM], [30.2 * MM, 19.2 * MM, 0.8 * MM], [32 * MM, 19.4 * MM, 0.8 * MM], [32.1 * MM, 17.6 * MM, 0.5 * MM], [31.3 * MM, 17.4 * MM]], 24), 56, (y) => mix(0.5, 1, clamp(y / (16 * MM))));
    paint.turned(line([[31.2 * MM, 17.6 * MM], [31.2 * MM, 2.4 * MM, 0.6 * MM], [32 * MM, 1.7 * MM, 0.5 * MM], [31.9 * MM, 0, 0.6 * MM], [28 * MM, 0]], 24), 56, () => green);
    /* three layers of four screws. Every screw lies on its head and its point */
    for (let k = 0; k < 12; k++) { const lay = floor(k / 4), i = k % 4, way = lay * 0.95 + 0.3 + (rnd() - 0.5) * 0.24, off = (i - 1.5) * 10.4 * MM, flip = i % 2 ? 1 : -1; metal.place = tin.clone().multiply(at(sin(way) * off, (5.7 + lay * 4.9) * MM, cos(way) * off, 0, way, 0)).multiply(at(18.5 * MM * flip, 0, 0, 0, flip > 0 ? 0 : PI, -PI / 2 + 0.075)); spare(metal, 38 * MM, !lay); }
    /* rule: six links in a pile. The lowest one is swung out, so the pile leans a little. A soft shadow parts the links, not a groove: at the size of the film hard lines this thin break up into dots */
    const pile = at(0.292, 0, 0.086, 0, 0.70, 0), link = [62 * MM, 7.2 * MM, 3.1 * MM], last = 5, lean = link[2] / (116 * MM), O = rect(link[0], link[1], 5 * MM, 5), edge = (r) => line([[-2.5 * MM, link[2]], [0, link[2], r], [0, link[2] * 0.4], [0, 0.02 * MM], [-2.5 * MM, 0.02 * MM]], 24), dark = [0.03, 0.025, 0.02], fine = [0.36, 0.25, 0.13];
    for (let k = 0; k <= last; k++) {
      const m = pile.clone().multiply(k ? at(0, (k - 1) * link[2] + link[0] * lean, 0, 0, 0, lean) : at(54 * MM, 0, 0, 0, -0.62, 0).multiply(at(-54 * MM, 0, 0))), end = k ? 1 : -1; wood.place = m; const tone = 0.90 + 0.14 * rnd(); slab(wood, O, edge(k % last ? 0 : 0.4 * MM), (p) => tone * mix(0.45, 1, clamp(p[1] / link[2] * 2.5)));
      if (k % last) continue;
      paint.place = m; for (let i = -57; i <= 57; i++) for (const z of [-1, 1]) if (i * end < 51) { const long = i % 10 ? i % 5 ? 2.2 : 3.2 : 4.4; paint.net(2, 1, (a, b) => [[(i + (b - 0.5) * 0.3) * MM, link[2] + 0.03 * MM, z * (link[1] - (a ? long : 0.5) * MM)], [0, 1, 0], 0, 0, i % 5 ? fine : dark]); }
      metal.place = m.clone().multiply(at(57 * MM * end, -0.15 * MM, 0)); slab(metal, rect(5.2 * MM, 7.4 * MM, 5 * MM, 5), line([[-2 * MM, link[2] + 0.3 * MM], [0, link[2] + 0.3 * MM, 0.4 * MM], [0, 0.1 * MM, 0.3 * MM], [-2 * MM, 0.1 * MM]], 30));
      metal.place = m.clone().multiply(at(-54 * MM * end, link[2], 0)); metal.turned(line([[0, 0.5 * MM], [2 * MM, 0.5 * MM, 0.4 * MM], [2.2 * MM, 0.2 * MM], [4.4 * MM, 0.2 * MM, 0.15 * MM], [4.4 * MM, 0]], 30), 24);
    }
    /* pencil: flat, cut to a point with a knife */
    const n = 40, oval = (a, b, cut = 0) => Array.from({ length: n }, (_, i) => { const f = i / n * TAU, c = cos(f), z = sin(f), r = pow(pow(abs(c) / a, 3.4) + pow(abs(z) / b, 3.4), -1 / 3.4) * (1 - cut * (0.5 + 0.5 * sin(f * 7 + 1))); return [c * r, z * r]; }), W = 5.7 * MM, T = 3.4 * MM;
    const parts = [[[0, 0.94], [0.4, 1], [60, 1], [60.1, 0.995]].map(([y, k]) => [y * MM, oval(W * k, T * k)]), [[60.1, 0.99, 0], [62, 0.93, 0.07], [70, 0.66, 0.09], [77.5, 0.39, 0.06]].map(([y, k, c]) => [y * MM, oval(W * k, T * k, c)]), [[77.4, 0.36, 0], [80, 0.25, 0.1], [82.6, 0.10, 0.1], [82.9, 0.01, 0]].map(([y, k, c]) => [y * MM, oval(W * k, T * k, c)])];
    paint.place = at(0.108, MAT + T, 0.056, PI / 2, 2.05, 0); parts.forEach((l, i) => stack(paint, l, -1, () => [[0.066, 0.024, 0.019], [0.62, 0.42, 0.25], [0.045, 0.045, 0.05]][i])); paint.net(2, n, (i, j) => { const q = oval(W * 0.94 * (i ? 1 : 0.42), T * 0.94 * (i ? 1 : 0.42))[j % n]; return [[q[0], 0, q[1]], [0, -1, 0], 0, 0, [0.62, 0.42, 0.25]]; }); paint.net(2, n, (i, j) => { const q = oval(W * 0.42 * (i || 0.01), T * 0.42 * (i || 0.01))[j % n]; return [[q[0], 0, q[1]], [0, -1, 0], 0, 0, [0.09, 0.09, 0.10]]; });
    add(metal.done(), steel, 'small things, metal'); add(paint.done(), M.shell.with({ color: 0xffffff, roughness: 0.46, vertexColors: true }), 'small things, paint'); add(wood.done(), oak('x', [0.4, 0.02, 0.3], { color: 0xdcbd88, tint: 0xb28d58, roughness: 0.40, A: [0, 0, 0.0024, 0.35], B: [0, 0.3, 0, 0.6] }), 'rule');
  }

  /* ---------- the state ---------- */
  const p = V3(0, 0, 0), q = new THREE.Quaternion(), turn = (i, u) => -clamp(u) * SCREW.turns * TAU;
  function set(s) {
    for (let i = 0; i < 2; i++) {
      const u = clamp(s.screw[i]), l = legs[i], r = sides[i], open = 1 - soft(0.02, 0.93, u), a = RAD * open * (S.lean + 0.9 * (s.shake || 0) * (i ? mix(0.4, 1, soft(0, 0.2, s.screw[0])) : 1));
      /* The leg turns about the outer edge of its shoulder, and the end of the rail goes with it. g: where a point stands from that edge, k: how far it moves, both along the lean */
      const c = cos(a), z = sin(a); let g = -shoulder, k = g * c - g;
      l.m.position.set(l.x + k * l.dx, under + g * z, l.z + k * l.dz); l.m.quaternion.copy(l.q).premultiply(q.setFromAxisAngle(l.axle, a));
      const y = r.b.y - under; g = (r.b.x - l.ex) * l.dx + (r.b.z - l.ez) * l.dz; k = g * c - y * z - g;
      p.set(r.b.x + k * l.dx, under + g * z + y * c, r.b.z + k * l.dz).sub(r.a).normalize(); r.m.quaternion.setFromUnitVectors(Y, p);
      front[i].position.y = top - 0.1 * MM + S.proud * (1 - u); front[i].rotation.y = turn(i, u); stands(l, i);
    }
  }
  const stands = (l, i) => { p.copy(sole).applyQuaternion(l.m.quaternion).add(l.m.position).applyMatrix4(onMat); foot.value[i].set(p.x, p.z, max(0, p.y), 0); }; stands(legs[2], 2); stands(legs[3], 3);
  const best = { screw: [0.55, 0], shake: 0 }; set(best);
  return { root, set, still: best, turn };
}
