/* The seven tools and the base. The base is the black ring between the wrist of the robot and a tool: Basalt, made by Xilume.

     import { build } from './tools.mjs';
     const T = build(THREE, M, F, { face: true });          M: materials() of materials.mjs, F: the module film.mjs, which this module does not read
     seat.add(T.base('right')); mount.add(T.tools.driver);
     T.set('driver', { angle: 1.2 });

   Metres. build() gives { tools, base, set, gripFor, bases, face }:

   tools          seven groups: driver, torch, iron, knife, glue, soft (the gripper), pipette. Frame of a tool: origin in the middle of its mount face, +z to the working end.
                  The working end lies at z = F.LEN[tool], for example 0.235 for the driver. The film reaches with these lengths: when a tool gets longer or shorter here, LEN in film.mjs
                  has to change with it. The edge of the knife and the nose of the iron look to +y
   base(side)     makes the base for a wrist, 'right' or 'left': z = 0 where it sits on the wrist, mount face at z = 0.0315. It is kept in bases[side] as { group, wall }
   set(name, s)   the state of a tool or of a base. Values that are left out stay as they were, and the same state gives the same picture:
     torch        { on: 0..2 }                 lamp and mirror, 1 is full light. The light on other things comes from effects.mjs: its light.follow() takes the mirror from
                                               T.tools.torch.userData.light and then sets its brightness itself
     driver       { angle }                    chuck and bit, radians about +z
     iron         { hot: 0..1 }                the small orange light. It flares up while hot rises: here the way to a value counts, not only the value
     knife        { phase, stroke: 0..1 }      the two blades slide against each other, each by 8.5 mm to both sides at stroke 1. A phase of 1 is 0.6 of a swing to and fro
     glue         { hot: 0..2, feed: 0..1, bead: 0..1 }      hot: the small orange light; feed: the sticks move 15 mm forward; bead: the drop at the nozzle, without it the drop follows hot
     soft         { open } or { grip: 0..1 }   open: half the gap between opposite fingertips, in metres; F.FINGER has the values of the film. grip: 0 is wide open, 1 is closed. The one given
                                               last counts
     pipette      { plunger: 0..1, liquid: 0..1, colour }    plunger: at 1 the crosshead is all the way down; liquid: share of the volume in the tip, colour: its colour
     right, left  { turn }                     turns the wall of that base in the picture, with openings, words, name, clips and cable, so that the name looks at the viewer. turn: where the
                                               middle of the name stands, degrees about +z in the frame of the base; 170 at the start. 'base' sets all bases at once
   gripFor(open)  the grip that belongs to half a gap: T.gripFor(0.011) closes the fingers to 22 mm
   face[tool]     degrees, see the next lines

   { face: true } is for the film, where the name on the base and the marks, the counter and the windows of a tool look at the viewer. T.face[tool] then says how far the wrist with this
   tool stands turned about its own axis, in degrees, in the sense of the twist: place = turned(place, T.face[tool]), see arms.mjs. A tool in its holder is turned by the same angle.
   The glue gun has its windows on the side of its mark then, and three small screws are drawn in the cuff of the wrist. Without { face: true } all angles are 0.

   The white mark on the base stands at MARK - TWIST degrees when the base is pressed on, over the dot of the tool. The twist brings it to MARK, over the long mark of the tool.

   Outer shape, sizes and colours are those of the product pictures and of /stage/geo.mjs, which draws the same tools for other pages and has no source in this folder. Added is what is
   only seen from near: rounded edges, joints between moulded halves, screws, grips, the cross bit, mirror and glass, serrated blades, bellows, contacts. */
import { onWall } from './mark.mjs';

const PI = Math.PI, TAU = PI * 2, RAD = PI / 180;
export const TWIST = 40, MARK = 224;          /* degrees about +z in the frame of a tool: the twist, and the long mark on its collar */
const FACE = { driver: -165, torch: -160, pipette: -168, soft: -90, iron: 0, knife: 0, glue: -178 };          /* degrees, see { face: true }: name and marks are both in sight */
const INDEX = MARK - 90;                       /* the same mark in the frame of the base. That frame stands a quarter turn further round than the frame of a tool; base() does the turn */
const PINS = [[0, 10], [9, 9], [11.5, 5.5], [-6.5, 4], [-10, 1.5], [-4, -3], [-1, -2.5], [8.5, -5.5], [12, -4.5], [8.5, -12.5]];          /* the ten contacts, about where the product pictures show them: [x, y] in millimetres, frame of the base */
const GAPS = [95, 215, 335];          /* three angles in the frame of the base, degrees: module() uses them for the end of the collar */

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;

/* ================================================================ shapes */
/* Corners [a, b, radius] become points with normals; the outside is on the right of the way. A corner without a radius stays sharp where the line turns by more
   than `smooth` degrees, otherwise it is part of a curve. step: degrees from point to point in a rounded corner. cut: no face between this point and the one before */
function line(pts, step = 24, smooth = 27) {
  const out = [], n = pts.length, dir = [];
  for (let i = 1; i < n; i++) { const x = pts[i][0] - pts[i - 1][0], y = pts[i][1] - pts[i - 1][1], l = Math.hypot(x, y) || 1e-12; dir.push([x / l, y / l, l]); }
  const put = (a, b, na, nb, cut) => out.push({ a, b, na, nb, cut });
  pts.forEach((p, i) => {
    const [a, b, r = 0] = p;
    if (!i || i === n - 1) { const d = dir[i ? n - 2 : 0]; return put(a, b, d[1], -d[0]); }
    const d = dir[i - 1], e = dir[i], turn = Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]), q = Math.abs(turn);
    if (r > 0 && q > 0.03) {
      const c = Math.min(r * Math.tan(q / 2), d[2] * 0.4995, e[2] * 0.4995), R = c / Math.tan(q / 2), s = Math.sign(turn), k = Math.max(1, Math.ceil(q / (step * RAD) - 0.01)), x0 = d[1], y0 = -d[0], cx = a - d[0] * c - s * x0 * R, cy = b - d[1] * c - s * y0 * R;
      for (let j = 0; j <= k; j++) { const t = turn * j / k, x = x0 * Math.cos(t) - y0 * Math.sin(t), y = x0 * Math.sin(t) + y0 * Math.cos(t); put(cx + s * x * R, cy + s * y * R, x, y); }
    } else if (q > smooth * RAD) { put(a, b, d[1], -d[0]); put(a, b, e[1], -e[0], true); }
    else { const x = d[1] + e[1], y = -d[0] - e[0], l = Math.hypot(x, y); put(a, b, x / l, y / l); }
  });
  return out;
}
/* a closed outline from corners [x, y, radius], anticlockwise: points { x, y, nx, ny, s }, s is the way along it. most: longest straight piece */
function closed(pts, step, most = 1) {
  const m = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], L = line([m, ...pts.slice(1), pts[0], m], step), out = []; let s = 0;
  L.forEach((q, i) => {
    const p = L[i - 1], l = i ? Math.hypot(q.a - p.a, q.b - p.b) : 0, k = Math.ceil(l / most);
    for (let j = 1; j < k; j++) out.push({ x: mix(p.a, q.a, j / k), y: mix(p.b, q.b, j / k), nx: p.na, ny: p.nb, s: s + l * j / k });
    s += l; out.push({ x: q.a, y: q.b, nx: q.na, ny: q.nb, s });
  });
  return out;
}
const rect = (w, h, r, step, most) => closed([[-w / 2, -h / 2, r], [w / 2, -h / 2, r], [w / 2, h / 2, r], [-w / 2, h / 2, r]], step, most);
const ngon = (r, n, e, turn = 0) => closed(Array.from({ length: n }, (_, k) => [r * Math.cos(turn + k * TAU / n), r * Math.sin(turn + k * TAU / n), e]), 40);
/* a flat outline laid round the axis: x becomes the way along the circle of radius rm, y the radius */
const bent = (out, rm, a0) => out.map((q) => { const a = a0 - q.x / rm, c = Math.cos(a), s = Math.sin(a); return { x: q.y * c, y: q.y * s, nx: q.nx * s + q.ny * c, ny: -q.nx * c + q.ny * s, s: q.s }; });
/* points on a smooth line through the given ones */
const flow = (THREE, pts, n) => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(n).map((p) => [p.x, p.y]);

/* the corners round a turned part. seams: [angle, width, depth], V-shaped joints; ribs: { n, d }, n soft waves of the depth d that run lengthwise; add: angles that must have a corner */
function round(seg, r, { from = 0, to = TAU, seams = [], ribs, add = [] } = {}) {
  const c = [], put = (a, d = 0, s = 0) => c.push({ a, x: Math.cos(a), y: Math.sin(a), d, s });
  if (ribs) for (let j = 0, n = ribs.n * 4; j <= n; j++) put(from + (to - from) * j / n, ribs.d * (0.5 - 0.5 * Math.cos(j * PI / 2)), ribs.d * ribs.n / (2 * r) * Math.sin(j * PI / 2));
  else { const all = add.slice(); for (let j = 0; j <= seg; j++) { const a = from + (to - from) * j / seg; if (!seams.some((q) => Math.abs(a - q[0]) < q[1] / r * 1.5) && !add.some((q) => Math.abs(a - q) < 0.012)) all.push(a); } all.sort((x, y) => x - y).forEach((a) => put(a)); }
  for (const [a, w = 0.0005, d = 0.00016] of seams) { const h = w / 2 / r, s = d / (w / 2) * 0.7; for (const q of [[a - h, 0, 0], [a - h, 0, s], [a, d, s], [a, d, -s], [a + h, 0, -s], [a + h, 0, 0]]) put(...q); }
  return c.map((q, i) => [q, i]).sort((x, y) => x[0].a - y[0].a || x[1] - y[1]).map((q) => q[0]);
}

/* The border of a wall on a round body, unrolled: corners [x, y, radius], the metal is on the right of the way. A straight piece gets a point at every line of the grid (x = k * grid),
   so that it follows the round. b: while the wall is cut into triangles such a point is moved this far into the metal. Without that the triangulation leaves out points on a straight line */
function track(pts, grid, { step = 30, loop = false } = {}) {
  const m = loop && [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], L = line(loop ? [m, ...pts.slice(1), pts[0], m] : pts, step), out = [], e = 0.08; let s = 0;
  L.forEach((q, i) => {
    const p = L[i - 1]; if (i) {
      const w = q.a - p.a, d = Math.sign(w), l = Math.hypot(w, q.b - p.b), from = p.a / grid, to = q.a / grid;
      if (Math.abs(w) > grid * 0.2) for (let k = d > 0 ? Math.floor(from + e) + 1 : Math.ceil(from - e) - 1; d > 0 ? k < to - e : k > to + e; k += d) { const t = (k * grid - p.a) / w; out.push({ x: k * grid, y: mix(p.b, q.b, t), nx: p.na, ny: p.nb, s: s + l * t, b: 8e-6 * t * (1 - t), k }); }
      s += l;
    }
    out.push({ x: q.a, y: q.b, nx: q.na, ny: q.nb, s, b: 0 });
  });
  return out;
}
const grow = (t, o) => t.map((q) => { const e = o.call ? o(q) : o; return { ...q, x: q.x + q.nx * e, y: q.y + q.ny * e }; });          /* the same border, o further into the metal; o: a number or a function of the point */

/* A mesh in the making. Everything of one material goes into one Skin, so a whole tool is a handful of draw calls. paint(): colour of what follows; at(): matrix for what follows */
class Skin {
  constructor() { this.size = 0; this.room = 1024; for (const k of 'pnct') this[k] = new Float32Array(3 * this.room); this.i = []; this.k = [1, 1, 1]; this.m = this.w = null; }
  more() { this.room *= 2; for (const k of 'pnct') { const a = new Float32Array(3 * this.room); a.set(this[k]); this[k] = a; } }
  paint(k) { this.k = k; return this; }
  at(m) { this.m = m ? m.elements : null; this.w = null; return this; }
  /* what follows is laid on a round wall: x goes round it, y along its axis, z out of it. The origin lies at the angle a and the height h. at() ends this */
  wrap(a, r, h) { this.at(); this.w = [a, r, h]; return this; }
  v(x, y, z, a, b, c, u, w) {
    const N = this.size, m = this.m, q = this.w, k = this.k, i = N * 3; if (N === this.room) this.more(); this.size = N + 1; const p = this.p, n = this.n, t = this.t, d = this.c;
    if (q) { const g = q[0] + x / q[1], s = Math.sin(g), o = Math.cos(g), r = q[1] + z; p[i] = r * o; p[i + 1] = r * s; p[i + 2] = q[2] + y; n[i] = c * o - a * s; n[i + 1] = c * s + a * o; n[i + 2] = b; }
    else if (m) { p[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; p[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; p[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; n[i] = m[0] * a + m[4] * b + m[8] * c; n[i + 1] = m[1] * a + m[5] * b + m[9] * c; n[i + 2] = m[2] * a + m[6] * b + m[10] * c; }
    else { p[i] = x; p[i + 1] = y; p[i + 2] = z; n[i] = a; n[i + 1] = b; n[i + 2] = c; }
    t[N * 2] = u; t[N * 2 + 1] = w; d[i] = k[0]; d[i + 1] = k[1]; d[i + 2] = k[2]; return N;
  }
  /* a turned part: the line [radius, z, edge radius] goes round z. seg, r and the rest go to round(); sx, sy: stretched in x, y; only: [z0, z1], where ribs are; hole(angle, z): true leaves a face out */
  turn(pts, o = {}) {
    const L = line(pts, o.step), C = round(o.seg || 48, o.r || Math.max(...pts.map((p) => p[0])), o), sx = o.sx || 1, sy = o.sy || 1, N = C.length, first = this.size; let way = 0;
    L.forEach((q, i) => {
      if (i) way += Math.hypot(q.a - L[i - 1].a, q.b - L[i - 1].b);
      const k = !o.only || (q.b > o.only[0] && q.b < o.only[1]) ? Math.min(1, q.a / 0.004) : 0;
      for (const c of C) { const r = q.a - c.d * k, s = c.s * k * q.na, x = (q.na * c.x - s * c.y) / sx, y = (q.na * c.y + s * c.x) / sy, l = Math.hypot(x, y, q.nb) || 1; this.v(r * c.x * sx, r * c.y * sy, q.b, x / l, y / l, q.nb / l, c.a * 0.03, way); }
    });
    for (let i = 1; i < L.length; i++) {
      if (L[i].cut || Math.hypot(L[i].a - L[i - 1].a, L[i].b - L[i - 1].b) < 1e-8) continue;
      for (let j = 1; j < N; j++) {
        if (C[j].a - C[j - 1].a < 1e-7 || (o.hole && o.hole((C[j].a + C[j - 1].a) / 2, (L[i].b + L[i - 1].b) / 2))) continue;
        const a = first + (i - 1) * N + j - 1, c = a + N; if (L[i - 1].a > 1e-7) this.i.push(a, a + 1, c + 1); if (L[i].a > 1e-7) this.i.push(a, c + 1, c);
      }
    }
    return this;
  }
  /* the line [offset, z, edge radius] goes round an outline in x and y; start, end: closed by a flat face there */
  rim(out, pts, { start, end, step } = {}) {
    const L = line(pts, step), N = out.length, first = this.size; let way = 0;
    L.forEach((l, i) => { if (i) way += Math.hypot(l.a - L[i - 1].a, l.b - L[i - 1].b); for (const q of out) this.v(q.x + q.nx * l.a, q.y + q.ny * l.a, l.b, q.nx * l.na, q.ny * l.na, l.nb, q.s, way); });
    for (let i = 1; i < L.length; i++) { if (L[i].cut || Math.hypot(L[i].a - L[i - 1].a, L[i].b - L[i - 1].b) < 1e-8) continue; for (let j = 1; j < N; j++) { if (out[j].s - out[j - 1].s < 1e-9) continue; const a = first + (i - 1) * N + j - 1, c = a + N; this.i.push(a, a + 1, c + 1, a, c + 1, c); } }
    if (start) this.face(out, L[0].a, L[0].b, -1); if (end) this.face(out, L[L.length - 1].a, L[L.length - 1].b, 1);
    return this;
  }
  /* a flat face inside an outline, looking up (1) or down (-1) */
  face(out, off, z, up = 1) {
    let x = 0, y = 0; for (const q of out) { x += q.x; y += q.y; } x /= out.length; y /= out.length; const c = this.v(x, y, z, 0, 0, up, x, y); let last = -1;
    for (const q of out) { const a = q.x + q.nx * off, b = q.y + q.ny * off, k = this.v(a, b, z, 0, 0, up, a, b); if (last >= 0) { if (up > 0) this.i.push(c, last, k); else this.i.push(c, k, last); } last = k; }
    return this;
  }
  /* a thin mark lying on a curved face: f(x, y) gives place and normal for every corner of the outline */
  stamp(out, f) { const put = (x, y) => { const q = f(x, y); return this.v(q[0], q[1], q[2], q[3], q[4], q[5], x, y); }, c = put(0, 0); let last = -1; for (const q of out) { const k = put(q.x, q.y); if (last >= 0) this.i.push(c, last, k); last = k; } return this; }
  /* the same for a slot of length l and width w with round ends: it follows a curved face along its length */
  slit(l, w, f, n = 14) { const at = (x, y) => { const q = f(x, y); return this.v(q[0], q[1], q[2], q[3], q[4], q[5], x, y); }; let a = 0, b = 0; for (let i = 0; i <= n; i++) { const x = -Math.cos(PI * i / n) * l / 2, h = w / 2 * Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(x) - (l - w) / 2) / (w / 2)) ** 2)), c = at(x, -h), d = at(x, h); if (i) this.i.push(a, c, d, a, d, b); a = c; b = d; } return this; }
  /* a skin over rings of equally many points, each closed; normals from the neighbours. tone(i): colour of ring i */
  loft(R, { start, end, tone, wrap = true } = {}) {
    const first = this.size, H = R.length, N = R[0].length, at = (i, j) => R[i][wrap ? (j + N) % N : clamp(j, 0, N - 1)], W = wrap ? N + 1 : N; let way = 0;
    for (let i = 0; i < H; i++) {
      if (tone) this.k = tone(i); const up = Math.min(H - 1, i + 1), dn = Math.max(0, i - 1); if (i) way += Math.hypot(R[i][0][0] - R[i - 1][0][0], R[i][0][1] - R[i - 1][0][1], R[i][0][2] - R[i - 1][0][2]);
      for (let j = 0; j < W; j++) { const q = at(i, j), a = at(i, j - 1), b = at(i, j + 1), c = at(dn, j), d = at(up, j), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; this.v(q[0], q[1], q[2], x / l, y / l, z / l, j * 0.002, way); }
    }
    for (let i = 1; i < H; i++) for (let j = 1; j < W; j++) { const a = first + (i - 1) * W + j - 1, c = a + W; this.i.push(a, a + 1, c + 1, a, c + 1, c); }
    for (const [on, i, up] of [[start, 0, -1], [end, H - 1, 1]]) if (on) { const m = [0, 1, 2].map((k) => R[i].reduce((s, q) => s + q[k], 0) / N), o = R[i ? i - 1 : 1], d = [0, 1, 2].map((k) => m[k] - o.reduce((s, q) => s + q[k], 0) / N), l = Math.hypot(...d) || 1, n = d.map((v) => v / l), c = this.v(...m, ...n, 0, 0); let last = -1; for (let j = 0; j <= N; j++) { const q = at(i, j), k = this.v(q[0], q[1], q[2], ...n, q[0], q[1]); if (last >= 0) { if (up > 0) this.i.push(c, last, k); else this.i.push(c, k, last); } last = k; } }
    return this;
  }
  /* the strip between two lines of points. It looks to where `along x across` points. lean: [a, b], how far the shading leans across at either line, for a face that is not quite flat */
  strip(A, B, lean = [0, 0]) {
    const n = A.length, first = this.size; for (let i = 0; i < n; i++) { const a = A[i], b = B[i], p = A[Math.max(0, i - 1)], q = A[Math.min(n - 1, i + 1)], p2 = B[Math.max(0, i - 1)], q2 = B[Math.min(n - 1, i + 1)], ux = q[0] - p[0] + q2[0] - p2[0], uy = q[1] - p[1] + q2[1] - p2[1], uz = q[2] - p[2] + q2[2] - p2[2], vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1, w = Math.hypot(vx, vy, vz) || 1, put = (p, k, t) => { const e = Math.hypot(1, k); this.v(p[0], p[1], p[2], (x / l + vx / w * k) / e, (y / l + vy / w * k) / e, (z / l + vz / w * k) / e, p[2], t); }; put(a, lean[0], 0); put(b, lean[1], 0.01); }
    for (let i = 1; i < n; i++) { const a = first + i * 2 - 2; this.i.push(a, a + 2, a + 3, a, a + 3, a + 1); } return this;
  }
  /* a block with rounded edges, its middle at the origin; k: faces round each edge, 0 for a plain block */
  box(w, d, h, r = 0.0005, k = 2) {
    if (!k) r = 0; const S = [w / 2 - r, d / 2 - r, h / 2 - r], t = []; for (const s of [-1, 1]) for (let i = 0; i <= k; i++) t.push([s, k ? Math.tan((s < 0 ? i / k - 1 : i / k) * PI / 4) : 0]); const n = t.length, p = [0, 0, 0], q = [0, 0, 0];
    for (let A = 0; A < 3; A++) for (const s of [-1, 1]) {
      const U = (A + 1) % 3, V = (A + 2) % 3, first = this.size;
      for (const [sv, tv] of t) for (const [su, tu] of t) { q[A] = s; q[U] = tu; q[V] = tv; const l = Math.hypot(1, tu, tv); p[A] = s * S[A] + r * s / l; p[U] = su * S[U] + r * tu / l; p[V] = sv * S[V] + r * tv / l; this.v(p[0], p[1], p[2], q[0] / l, q[1] / l, q[2] / l, p[U], p[V]); }
      for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { const a = first + (j - 1) * n + i - 1, c = a + n; if (s > 0) this.i.push(a, a + 1, c + 1, a, c + 1, c); else this.i.push(a, c + 1, a + 1, a, c, c + 1); }
    }
    return this;
  }
  /* a hose or a bar along a line of points. r: radius, or f(t) for t from 0 to 1; wide: so many times wider across; side: the direction across, kept all along; seams: as in turn(); fade: share of the length in which they run out at both ends */
  pipe(THREE, pts, r, { n = 32, k = 12, wide = 1, side, seams, ends = true, fade = 0 } = {}) {
    const V = (p) => new THREE.Vector3(...p), c = new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal'), C = round(k, typeof r === 'number' ? r : r(0.5), { seams }), N = C.length, first = this.size, R = typeof r === 'number' ? () => r : r; c.arcLengthDivisions = n * 4; const L = c.getLength(); let X = side ? V(side) : null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, P = c.getPointAt(t), T = c.getTangentAt(t); X = X ? X.clone() : Math.abs(T.z) < 0.8 ? V([0, 0, 1]) : V([1, 0, 0]); X.addScaledVector(T, -X.dot(T)).normalize(); const Y = T.clone().cross(X), q = R(t), s = (R(Math.min(1, t + 0.01)) - R(Math.max(0, t - 0.01))) / (0.02 * L);
      const deep = fade ? clamp(Math.min(t, 1 - t) / fade - 1) : 1; for (const e of C) { const o = q - e.d * deep, x = (e.x - e.s * deep * e.y) / wide, y = e.y + e.s * deep * e.x, a = X.x * x + Y.x * y - T.x * s, b = X.y * x + Y.y * y - T.y * s, d = X.z * x + Y.z * y - T.z * s, l = Math.hypot(a, b, d); this.v(P.x + (X.x * e.x * wide + Y.x * e.y) * o, P.y + (X.y * e.x * wide + Y.y * e.y) * o, P.z + (X.z * e.x * wide + Y.z * e.y) * o, a / l, b / l, d / l, e.a * 0.01, t * L); }
      if (ends && (i === 0 || i === n)) { const up = i ? 1 : -1, m = this.v(P.x, P.y, P.z, T.x * up, T.y * up, T.z * up, 0, 0); let last = -1; for (const e of C) { const o = q - e.d, h = this.v(P.x + (X.x * e.x * wide + Y.x * e.y) * o, P.y + (X.y * e.x * wide + Y.y * e.y) * o, P.z + (X.z * e.x * wide + Y.z * e.y) * o, T.x * up, T.y * up, T.z * up, e.x, e.y); if (last >= 0) { if (up > 0) this.i.push(m, last, h); else this.i.push(m, h, last); } last = h; } }
    }
    /* the points of the first end face stand between row 0 and row 1, row(i) jumps over them */
    const row = (i) => first + i * N + (ends && i > 0 ? N + 1 : 0);
    for (let i = 1; i <= n; i++) for (let j = 1; j < N; j++) { if (C[j].a - C[j - 1].a < 1e-7) continue; const a = row(i - 1) + j - 1, d = row(i) + j - 1; this.i.push(a, a + 1, d + 1, a, d + 1, d); }
    return this;
  }
  /* The round wall between its borders, after wrap(). out: [lower, upper] border of a wall that runs all the way round, or one closed border; holes: closed ones. All of them must come from
     track() on the same grid, moved by grow() to where the rounded edges of lip() begin, or gaps open between them. The wall is cut along the lines of the grid; only what holes and
     corners leave over goes through the triangulation */
  plate(THREE, out, holes = [], grid, up = 0) {
    const all = [], key = new Map(), i = this.i, first = this.size, at = (q) => ({ n: all.push([q.x, q.y]) - 1, v: new THREE.Vector2(q.x + q.nx * q.b, q.y + q.ny * q.b), k: q.k, low: q.ny > 0 }), H = holes.map((t) => ({ h: t.slice(1).map(at), a: Math.min(...t.map((q) => q.x)), b: Math.max(...t.map((q) => q.x)) })), low = new Map(), top = new Map();
    let loop = (out.length === 2 ? [...out[0], ...out[1]] : out[0].slice(1)).map(at); for (const q of loop) if (q.k !== undefined) (q.low ? low : top).set(q.k, q);
    const mid = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; let m = key.get(k); if (m === undefined) { m = all.length; all.push([(all[a][0] + all[b][0]) / 2, (all[a][1] + all[b][1]) / 2]); key.set(k, m); } return m; };
    const put = (a, b, c) => { const A = all[a], B = all[b], C = all[c], u = Math.abs(A[0] - B[0]), v = Math.abs(B[0] - C[0]), w = Math.abs(C[0] - A[0]), g = Math.max(u, v, w); if (g > grid * 1.3) { if (g === v) [a, b, c] = [b, c, a]; else if (g === w) [a, b, c] = [c, a, b]; const m = mid(a, b); put(a, m, c); put(m, b, c); return; } if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) >= 0) i.push(first + a, first + b, first + c); else i.push(first + a, first + c, first + b); };
    const piece = (P, h) => { if (P.length === 4 && !h.length) { put(P[0].n, P[1].n, P[2].n); put(P[0].n, P[2].n, P[3].n); return; } const n = [...P, ...h.flatMap((x) => x.h)].map((q) => q.n); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(P.map((q) => q.v), h.map((x) => x.h.map((q) => q.v)))) put(n[a], n[b], n[c]); };
    for (const k of [...low.keys()].filter((n) => top.has(n) && !H.some((h) => n * grid > h.a - 1e-6 && n * grid < h.b + 1e-6)).sort((a, b) => b - a)) { const a = loop.indexOf(low.get(k)), b = loop.indexOf(top.get(k)); if (a < 1 || b < 0) continue; piece([...loop.slice(0, a + 1), ...loop.slice(b)], H.filter((h) => !h.done && h.a > k * grid && (h.done = true))); loop = loop.slice(a, b + 1); }
    piece(loop, H.filter((h) => !h.done)); for (const [x, y] of all) this.v(x, y, up, 0, 0, 1, x, y); return this;
  }
  /* The edge of an opening: round from the wall (e inside the metal) down to the depth d, where less and less light comes. k: steps of the round; edge, deep: tone where the round ends and at
     the bottom. e, d and both tones: a number or a function of the point. A point can stand higher or lower by its own z, and look to another side by its own u */
  lip(t, e, d, k = 2, up = 0, deep = 0.3, edge = 0.55) {
    const f = (v) => (v.call ? v : () => v), E = f(e), D = f(d), G = f(edge), O = f(deep), L = []; for (let j = 0; j <= k; j++) { const a = j / k * PI / 2; L.push([1 - Math.sin(a), Math.cos(a) - 1, -Math.sin(a), Math.cos(a)]); } L.push([0, 0, -1, 0]); const N = t.length, first = this.size;
    const tone = this.k; L.forEach((l, j) => { for (const q of t) { const w = j > k ? O(q) : mix(1, G(q), j / k), r = E(q), z = j > k ? -D(q) : (q.z || 0) + r * l[1], u = q.u || [0, 0, 1]; this.k = tone.map((v) => v * w); this.v(q.x + q.nx * r * l[0], q.y + q.ny * r * l[0], up + z, q.nx * l[2] + u[0] * l[3], q.ny * l[2] + u[1] * l[3], u[2] * l[3], q.s, z); } }); this.k = tone;
    for (let j = 1; j < L.length; j++) for (let n = 1; n < N; n++) { if (t[n].s - t[n - 1].s < 1e-9) continue; const a = first + (j - 1) * N + n - 1, c = a + N; this.i.push(a, a + 1, c + 1, a, c + 1, c); } return this;
  }
  /* a flat face at the height z that looks up: inside the first closed outline, outside of the others */
  flat(THREE, out, holes, z) {
    const L = [out, ...holes].map((o) => o.slice(1)), V = L.map((o) => o.map((q) => new THREE.Vector2(q.x, q.y))), P = L.flat(), n = P.map((q) => this.v(q.x, q.y, z, 0, 0, 1, q.x, q.y));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V[0], V.slice(1))) { const A = P[a], B = P[b], C = P[c]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) this.i.push(n[a], n[b], n[c]); else this.i.push(n[a], n[c], n[b]); } return this;
  }
  /* a screw head standing on z = 0: rounded rim, hexagon socket. q: size of the socket, dark: colour in its depth */
  bolt(r, h, dark, q = 0.52, seg = 18, side = [[r, -h * 0.3], [r, h, r * 0.22], [r * 0.72, h]]) {
    const k0 = this.k, R1 = side[side.length - 1][0]; this.turn(side, { seg, step: 45 });
    const hex = (a) => q * r / Math.cos(((a % (PI / 3)) + PI / 3) % (PI / 3) - PI / 6), first = this.size;
    for (let j = 0; j <= seg; j++) { const a = j * TAU / seg, c = Math.cos(a), s = Math.sin(a), g = hex(a); this.v(R1 * c, R1 * s, h, 0, 0, 1, c, s); this.v(g * c, g * s, h - r * 0.03, -c * 0.3, -s * 0.3, 0.954, c, s); }
    for (let j = 0; j < seg; j++) { const a = first + j * 2; this.i.push(a, a + 2, a + 3, a, a + 3, a + 1); }
    this.k = dark; const w = this.size; for (let j = 0; j < 6; j++) { const m = (j + 0.5) * PI / 3; for (const e of [0, 1]) { const a = (j + e) * PI / 3, g = hex(a + (e ? -1e-6 : 1e-6)), c = Math.cos(a), s = Math.sin(a); this.v(g * c, g * s, h - r * 0.03, -Math.cos(m), -Math.sin(m), 0, a, 0); this.v(g * c, g * s, h * 0.35, -Math.cos(m), -Math.sin(m), 0, a, 1); } const a = w + j * 4; this.i.push(a, a + 2, a + 3, a, a + 3, a + 1); }
    const f = this.v(0, 0, h * 0.35, 0, 0, 1, 0, 0); for (let j = 0; j <= 6; j++) { const a = j * PI / 3, g = hex(a + 1e-6); this.v(g * Math.cos(a), g * Math.sin(a), h * 0.35, 0, 0, 1, a, 0); if (j) this.i.push(f, f + j, f + j + 1); } this.k = k0;
    return this;
  }
  geo(THREE, colour) {
    const g = new THREE.BufferGeometry(), N = this.size, row = (name, a, k) => g.setAttribute(name, new THREE.BufferAttribute(a.slice(0, N * k), k)); row('position', this.p, 3); row('normal', this.n, 3); row('uv', this.t, 2); if (colour) row('color', this.c, 3);
    g.setIndex(new THREE.BufferAttribute(N > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); return g;
  }
}

/* ================================================================ */
export function build(THREE, M, F, { face = false } = {}) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), G = (name) => { const g = new THREE.Group(); g.name = name; return g; }, hex = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, of = (m) => [m.color.r, m.color.g, m.color.b], dim = (c, f) => c.map((v) => v * f), curve = (p, n) => flow(THREE, p, n);
  /* a matrix for a part that stands at p: its z looks along `z`, its y comes as near to `y` as possible. spot: the same on a round wall, looking outward */
  const place = (p, z, y = Math.abs(z[2]) > 0.99 ? [0, 1, 0] : [0, 0, 1]) => { const Z = V(...z).normalize(), Y = V(...y); Y.addScaledVector(Z, -Y.dot(Z)).normalize(); return new THREE.Matrix4().makeBasis(Y.clone().cross(Z), Y, Z).setPosition(...p); };
  const spot = (a, r, z) => place([Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(a), Math.sin(a), 0]), move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), turnZ = (a, x = 0, y = 0, z = 0) => new THREE.Matrix4().makeRotationZ(a).setPosition(x, y, z);

  /* ---------- colours stand in the corners of the meshes, so these five materials are enough for almost everything ---------- */
  const W = { color: 0xffffff, vertexColors: true }, metal = M.module.with({ ...W, roughness: 0.27, A: [0.022, 0.10] }), coat = M.graphite.with(W), rubber = M.rubber.with(W), shell = M.shell.with(W), bright = M.steelPolished.with({ ...W, roughness: 0.09 });
  metal.name = 'toolMetal'; coat.name = 'toolCoat'; rubber.name = 'toolRubber'; shell.name = 'toolShell'; bright.name = 'toolBright';
  const K = { module: of(M.module), collar: hex(0x5a5f69), alu: of(M.alu), steel: of(M.steel), gold: of(M.gold), anodized: hex(0x2b3547), graphite: of(M.graphite), rubber: of(M.rubber), black: hex(0x0b0c0e), shell: of(M.shell), white: hex(0xf1f2f0), mark: [1.25, 1.25, 1.24], line: [0.8, 0.8, 0.79], brand: [0, 0.15, 0.9], brass: hex(0xa98a56) };
  const AMBER = 0xff6a14;          /* colour of the small lights that show heat */
  const cast = (m, on = true) => { m.castShadow = on; m.receiveShadow = true; return m; }, solid = (s, m, name, on) => { const o = cast(new THREE.Mesh(s.geo(THREE, m.vertexColors), m), on); if (name) o.name = name; return o; };
  const T = {}, state = {}, act = {}; let gripFor;

  /* ================================================================ the side of a tool that meets the base
     module() makes the collar. Every tool calls it before anything else goes into its S and D: turnRing() of actor.mjs turns the collar against the body of the tool, and
     finds it by the points that the meshes of two tools have in common at their start */
  const cyl = (r, a, z, lift = 0.00006) => (x, y) => { const b = a + x / r, c = Math.cos(b), s = Math.sin(b); return [c * (r + lift), s * (r + lift), z + y, c, s, 0]; };          /* a place on a round body, for stamp(): radius, angle, height; lift: so far above the surface */
  const LINE = rect(0.0012, 0.0042, 0.0003, 30, 0.0006), DOT = closed(Array.from({ length: 16 }, (_, k) => [0.0007 * Math.cos(k * TAU / 16), 0.0007 * Math.sin(k * TAU / 16)]), 24);
  function module(S, D) {
    S.paint(K.collar).turn([[0.0165, 0], [0.030, 0, 0.0016], [0.030, 0.0146], [0.02972, 0.0148], [0.02972, 0.0150], [0.030, 0.0152], [0.030, 0.0195, 0.0016], [0.012, 0.0195]], { seg: 76, step: 30 });
    D.paint(K.line).stamp(LINE, cyl(0.030, MARK * RAD, 0.0043)).stamp(DOT, cyl(0.030, (MARK - TWIST) * RAD, 0.0034));
    /* the end of the collar, and inside it the ten gold pads */
    S.paint(K.alu).turn([[0.0166, 0.0003], [0.0166, -0.005, 0.0003], [0.0195, -0.005, 0.0003], [0.0195, 0.0003]], { seg: 54, step: 90 });
    const w = 15 * RAD * 0.0225, lug = rect(w, 0.007, 0.0012, 30, 0.0025).map((q) => ({ ...q, y: q.y + 0.0225 }));
    for (const c of GAPS) S.rim(bent(lug, 0.0225, (c + 90 - TWIST) * RAD), [[-0.0003, -0.005], [0, -0.005, 0.0003], [0, -0.003, 0.0002], [-0.0002, -0.003]], { start: true, end: true, step: 90 });
    D.paint(K.graphite).turn([[0, -0.0045], [0.0167, -0.0045]], { seg: 40 });
    S.paint(K.gold); for (const q of PINS) S.at(move(-q[1] / 1000, q[0] / 1000, 0)).turn([[0, -0.00464], [0.0013, -0.00464], [0.0013, -0.0044]], { seg: 12 }); S.at();
  }
  const finish = (name, meshes) => { const g = T[name] = G(name); g.add(...meshes); return g; };

  /* ================================================================ electric screwdriver, tip of the bit at 0.235 */
  {
    const S = new Skin(), D = new Skin(), H = new Skin(), Q = new Skin(), S2 = new Skin(), D2 = new Skin(); module(S, D);
    D.paint(K.graphite).turn([[0.018, 0.0190], [0.018, 0.0300]], { seg: 40 });
    H.paint(K.shell).turn([[0.0170, 0.0260], [0.0207, 0.0260, 0.0005], ...curve([[0.0214, 0.0263], [0.0230, 0.0282], [0.0235, 0.0315]], 4), [0.0235, 0.0495], [0.0232, 0.0497], [0.0232, 0.0500]], { seg: 66, step: 45, seams: [[0.0001], [PI]] });
    H.turn([[0.0232, 0.1060], [0.0232, 0.1063], [0.0235, 0.1066], ...curve([[0.0235, 0.109], [0.0231, 0.119], [0.0217, 0.131], [0.02065, 0.1372]], 7), [0.0200, 0.1375], [0.0200, 0.1402], [0.0204, 0.1403], ...curve([[0.02025, 0.1408], [0.0194, 0.145], [0.0170, 0.1555]], 5), [0.0158, 0.1588, 0.0004], [0.0148, 0.1595, 0.0003], [0.0134, 0.1595], [0.0134, 0.1560]], { seg: 66, step: 45, seams: [[0.0001], [PI]], r: 0.022 });
    /* soft grip with fine ribs, five rings run across them */
    Q.paint(K.rubber).turn([[0.0233, 0.0500], [0.0244, 0.0500, 0.0004], [0.0252, 0.0513, 0.0009], [0.0252, 0.0545], [0.0252, 0.0549], [0.0252, 0.1011], [0.0252, 0.1015], [0.0252, 0.1047, 0.0009], [0.0244, 0.1060, 0.0004], [0.0233, 0.1060]], { ribs: { n: 48, d: 0.00034 }, r: 0.0252, step: 45, only: [0.0547, 0.1013] });
    for (let k = 0; k < 5; k++) { const z = 0.060 + k * 0.009; Q.turn([[0.0248, z - 0.0010], [0.0256, z - 0.0007, 0.0005], [0.0256, z + 0.0007, 0.0005], [0.0248, z + 0.0010]], { seg: 64, step: 45 }); }
    S.paint(K.alu).turn([[0.0200, 0.1375], [0.0212, 0.1375, 0.0004], [0.0212, 0.1402, 0.0004], [0.0200, 0.1402]], { seg: 64, step: 45 });
    D.paint(K.black).turn([[0.0135, 0.1562], [0.0085, 0.1562]], { seg: 32 });
    /* what turns: the chuck with three spring clips, the hexagon shank and the cross tip. CROSS in stool.mjs repeats the shape of the tip: change both together */
    D2.paint(K.graphite).turn([[0.0090, 0.1572], [0.0125, 0.1572, 0.0003], [0.0125, 0.1598, 0.0002], [0.0122, 0.1601], [0.0122, 0.1605], [0.0125, 0.1608, 0.0002], [0.0125, 0.1611], [0.0125, 0.1613], [0.0125, 0.1746], [0.0125, 0.1748], [0.0125, 0.1760, 0.0012], [0.0085, 0.1880, 0.0008], [0.0044, 0.1880, 0.0003], [0.0040, 0.1868]], { ribs: { n: 18, d: 0.0004 }, r: 0.0125, only: [0.1612, 0.1747], step: 45 });
    for (let k = 0; k < 3; k++) S2.paint(K.alu).at(turnZ(k * TAU / 3).multiply(move(0.0119, 0, 0.167))).box(0.0022, 0.0052, 0.012, 0.0005, 1);
    D2.paint(hex(0x17181b)).rim(ngon(0.0034, 6, 0.00035), [[0, 0.1860], [0, 0.2020, 0.0002], [-0.0006, 0.2034]]).turn([[0.0034, 0.2024], [0.0026, 0.2036, 0.0003], [0.0026, 0.2200, 0.0003], [0.0028, 0.2206]], { seg: 24 });          /* blackened steel: bright metal would mirror the pale wood of the stool */
    const tip = (z, a) => { const cone = z < 0.2262 ? 0.0028 : z < 0.2310 ? mix(0.0028, 0.0025, (z - 0.2262) / 0.0048) : mix(0.0025, 0.0009, (z - 0.2310) / 0.0038), q = Math.abs(((a % (PI / 2)) + PI / 2) % (PI / 2) - PI / 4), d = mix(0.0030, 0.00042, clamp((z - 0.2222) / 0.0126)), h = 46 * RAD; return q < h - 0.02 ? Math.min(cone, d * Math.sin(h) / Math.sin(h - q)) : cone; };
    const rows = [0.2206, 0.2220, 0.2230, 0.2240, 0.2250, 0.2260, 0.2270, 0.2280, 0.2290, 0.2300, 0.2310, 0.2320, 0.2330, 0.2340, 0.2348].map((z) => Array.from({ length: 56 }, (_, j) => { const a = j * TAU / 56, r = tip(z, a); return [r * Math.cos(a), r * Math.sin(a), z]; })); rows.push(rows[14].map((p) => [p[0] * 0.55, p[1] * 0.55, 0.235]));
    D2.loft(rows, { end: true });
    const spin = G('spin'); spin.add(solid(S2, metal), solid(D2, coat)); finish('driver', [solid(S, metal), solid(D, coat, null, false), solid(H, shell), solid(Q, rubber), spin]);
    act.driver = (s) => { spin.rotation.z = s.angle || 0; };
  }

  /* ================================================================ work light, glass at 0.152 */
  {
    const S = new Skin(), D = new Skin(), R = new Skin(), E = new Skin(), L = new Skin(), N = new Skin(), W = new Skin(); module(S, D);
    D.paint(K.graphite).turn([[0.0165, 0.0190], [0.0165, 0.0290]], { seg: 36 });
    /* the white neck: here the ring ends and the lamp begins */
    W.turn([[0.0130, 0.0260], [0.0160, 0.0260, 0.0002], [0.0172, 0.0268, 0.0006], [0.0176, 0.0292, 0.001], [0.0176, 0.0406], [0.0173, 0.0408], [0.0173, 0.0412], [0.0176, 0.0414], [0.0176, 0.0436], [0.0170, 0.0440]], { seg: 60, step: 45 });
    N.turn([[0.0170, 0.0930], [0.0176, 0.0934, 0.0002], [0.0176, 0.0990], ...curve([[0.0176, 0.1005], [0.0184, 0.1075], [0.0216, 0.1155], [0.0262, 0.1228], [0.0290, 0.1282]], 11), [0.0296, 0.1300, 0.0008], [0.0296, 0.1478, 0.0008], [0.0291, 0.1494], [0.0280, 0.1500]], { seg: 76, r: 0.026, step: 45 });
    /* sleeve with eight rings */
    const g = [[0.0172, 0.0440], [0.0181, 0.0440, 0.0004], [0.0186, 0.0452, 0.0006]], z = (k) => 0.0485 + k * 0.0057; for (let k = 0; k < 8; k++) g.push([0.0186, z(k) - 0.0008], [0.01835, z(k) - 0.0006], [0.01835, z(k) + 0.0006], [0.0186, z(k) + 0.0008]); g.push([0.0186, 0.0918, 0.0006], [0.0181, 0.0930, 0.0004], [0.0172, 0.0930]);
    D.paint(K.rubber).turn(g, { seg: 56, step: 45 }); D.paint(K.anodized); for (let k = 0; k < 8; k++) D.turn([[0.0183, z(k) - 0.0005], [0.0192, z(k) - 0.0005, 0.0005], [0.0192, z(k) + 0.0005, 0.0005], [0.0183, z(k) + 0.0005]], { seg: 44, step: 60 });
    /* ten fins let into the head, the bright bezel, the seal */
    for (let k = 0; k < 10; k++) D.paint(K.graphite).at(turnZ(k * TAU / 10).multiply(move(0.0287, 0, 0.1382))).box(0.0044, 0.0018, 0.013, 0.0006, 1); D.at();
    S.paint(K.alu).turn([[0.0283, 0.1492], [0.0283, 0.1513, 0.0010], [0.0261, 0.1513, 0.0006], [0.0261, 0.1480]], { seg: 72, step: 30 }); D.paint(K.black).turn([[0.0262, 0.1490], [0.0262, 0.1505, 0.0005], [0.0251, 0.1505, 0.0004], [0.0251, 0.1484]], { seg: 64, step: 45 });
    /* a deep mirror with the light source in its middle, behind slightly domed glass */
    const f = 0.0056, zr = 0.1488 - 0.0252 ** 2 / (4 * f), dish = []; for (let i = 0; i <= 11; i++) { const r = mix(0.0252, 0.0046, (i / 11) ** 0.8); dish.push([r, zr + r * r / (4 * f)]); }
    R.paint(hex(0xd4d8dc)).turn(dish, { seg: 48 }); const zb = zr + 0.0046 ** 2 / (4 * f); D.paint(hex(0xd8d9d4)).turn([[0.0048, zb], [0, zb]], { seg: 24 });
    E.at(move(0, 0, zb + 0.0004)).rim(rect(0.0040, 0.0040, 0.0004, 45), [[0, -0.0004], [0, 0.0003, 0.0002], [-0.0004, 0.0003]], { end: true }); E.at(move(0, 0, zb + 0.0006)).turn([[0.0022, 0], [0.0021, 0.0009], [0.0016, 0.0017], [0.0008, 0.0022], [0, 0.0023]], { seg: 20 });
    L.turn([[0.0253, 0.1492], [0.0253, 0.1500, 0.0002], [0.0200, 0.1505], [0.0130, 0.1508], [0.0060, 0.1510], [0, 0.1511]], { seg: 48 });
    const skin = M.anodized.with({ color: 0x2b3547, roughness: 0.34, A: [0.018, 0.10, 0.20, 0.35], C: [0.06] }); skin.name = 'torchBody';
    const mirror = bright.clone(), led = M.lens.clone(), glass = (M.glass || M.lens).clone(); mirror.emissive.setHex(0xeef3ff); mirror.emissiveIntensity = 0; led.color.setHex(0xe8d27a); led.emissive.setHex(0xf3f6ff); led.emissiveIntensity = 0; mirror.name = 'torchMirror'; led.name = 'torchLed';
    const lens = solid(E, led, 'lens', false), dishM = solid(R, mirror, 'mirror', false), front = solid(L, glass, 'glass', false); front.renderOrder = 3;
    /* how brightly the mirror shines from its middle to its edge: bright round the source, then much darker, with a faint ring near the edge */
    { const n = 64, px = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const u = i / (n - 1), v = 0.16 + 0.84 * (1 - u) ** 2.6 + 0.30 * Math.exp(-(((u - 0.86) / 0.07) ** 2)); px.fill(Math.round(255 * Math.min(1, v)), i * 4, i * 4 + 4); } const tx = new THREE.DataTexture(px, 1, n); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true; mirror.emissiveMap = tx; const g = dishM.geometry.attributes; for (let i = 0; i < g.uv.count; i++) g.uv.setY(i, (Math.hypot(g.position.getX(i), g.position.getY(i)) - 0.0046) / 0.0206); }
    const t = finish('torch', [solid(S, metal), solid(N, skin), solid(W, shell), solid(D, coat), dishM, lens, front]);
    t.userData.light = { lens, mirror: dishM }; act.torch = (s) => { const v = clamp(s.on || 0, 0, 2); led.emissiveIntensity = 14 * v; mirror.emissiveIntensity = 1.2 * v; };
  }

  /* ================================================================ clothes iron, sole at 0.124, nose on +y */
  {
    const S = new Skin(), D = new Skin(), H = new Skin(), P = new Skin(), Q = new Skin(), N = 48, zb = 0.118; module(S, D);
    const half = (w, lr, lf, u) => { const rear = Math.sqrt(1 - (1 - Math.min(1, u / 0.15)) ** 2.4), taper = Math.max(0, 1 - Math.max(0, (u - 0.26) / 0.74) ** 1.9) ** 0.66; return [w * rear * taper, -lr + u * (lr + lf)]; };
    const plan = (w, lr, lf) => { const a = []; for (let i = 0; i <= N; i++) a.push(half(w, lr, lf, (1 - Math.cos(i / N * PI)) / 2)); for (let i = N - 1; i > 0; i--) a.push([-a[i][0], a[i][1]]); return a; };
    const smooth = (a) => { let s = 0; const n = a.length, o = a.map((p, i) => { const b = a[(i + 1) % n], c = a[(i + n - 1) % n], x = b[1] - c[1], y = c[0] - b[0], l = Math.hypot(x, y); if (i) s += Math.hypot(p[0] - c[0], p[1] - c[1]); return { x: p[0], y: p[1], nx: x / l, ny: y / l, s }; }); return [...o, { ...o[0], s: s + 0.001 }]; };
    /* half(): the outline of the iron at the share u of its length, from the back (0) to the nose (1). w: its largest half width, lr, lf: its length behind and in front of the axis.
       The outline of the sole is repeated in shirt.mjs (SOLE): change both together.
       Sole: polished, its edge rounded; a dark seal above it; then the body, tall at the back and low at the nose */
    P.rim(smooth(plan(0.0486, 0.1166, 0.1166)), [[-0.0030, 0.1180], [0.0006, 0.1180, 0.0004], [0.0012, 0.1190, 0.0008], [0.0012, 0.1228, 0.0012], [-0.0006, 0.1240, 0.0008], [-0.0030, 0.1240]], { end: true, step: 24 });
    D.paint(K.graphite).rim(smooth(plan(0.0474, 0.1146, 0.1136)), [[-0.0030, 0.1146], [0, 0.1146, 0.0005], [0, 0.1180]]);
    const base = plan(0.0462, 0.112, 0.110), J = 21, hi = (y) => 0.012 + 0.030 * (1 - (y + 0.112) / 0.222), rings = [];
    for (let j = 0; j <= J; j++) { const a = j / J * PI / 2 * 0.992, t = a / (PI / 2), up = Math.sin(a) ** 0.84, w = Math.cos(a) ** 0.58, l = 1 - 0.36 * (1 - Math.cos(a)); rings.push(base.map(([x, y]) => [x * w, (y + 0.004) * l - 0.004 - 0.012 * t * t, zb - hi(y) * up])); }
    H.paint(K.shell).loft(rings.map((r) => r.slice().reverse())); { /* the narrow top closes over the ridge; both share its slope, so no line is seen */
      const r = rings[J], n = r.length, up = (i) => { const q = clamp(Math.min(i, n - i), 1, N - 1), y = r[q + 1][1] - r[q - 1][1], z = r[q + 1][2] - r[q - 1][2], l = Math.hypot(y, z); return [0, z / l, -y / l]; }, k = (i) => H.v(...r[i], ...up(i), r[i][0], r[i][1]), row = H.size - n - 1;
      for (let j = 0; j <= n; j++) H.n.set(up((2 * n - 1 - j) % n), (row + j) * 3); let a = k(1), b = k(n - 1); for (let i = 2; i < N; i++) { const c = k(i), d = k(n - i); H.i.push(a, b, d, a, d, c); a = c; b = d; } }
    /* handle: one bar from the back of the body to its nose, moulded in two halves; it stands in a small foot at each end */
    const bar = [[-0.083, 0.098], [-0.092, 0.066], [-0.080, 0.043], [-0.044, 0.0375], [0.008, 0.0375], [0.048, 0.042], [0.074, 0.058], [0.084, 0.086], [0.0862, 0.1125]].map(([y, z]) => [0, y, z]);
    Q.paint(K.graphite).pipe(THREE, bar, 0.0105, { n: 64, k: 22, wide: 1.42, side: [1, 0, 0], ends: false, fade: 0.07, seams: [[0.36, 0.0007, 0.0004], [PI - 0.36, 0.0007, 0.0004]] });
    /* a saddle of dark metal goes over from the round neck to two cheeks, which hold the bar with two screws each */
    S.paint(hex(0x4a5266)).loft([[0.0190, 0.0165, 0.0165, 2], [0.0216, 0.0165, 0.0166, 2], [0.0240, 0.0166, 0.0170, 2.1], [0.0258, 0.0168, 0.0181, 2.3], [0.0271, 0.0171, 0.0199, 2.8], [0.0281, 0.0174, 0.0222, 3.8], [0.0289, 0.0177, 0.0243, 5], [0.0297, 0.0179, 0.0253, 6], [0.0306, 0.0180, 0.0255, 6], [0.0400, 0.0180, 0.0255, 6], [0.0408, 0.0177, 0.0252, 6], [0.0412, 0.0169, 0.0244, 6], [0.0403, 0.0150, 0.0228, 6]].map(([z, a, b, e]) => Array.from({ length: 40 }, (_, j) => { const u = j / 40 * TAU, c = Math.cos(u), d = Math.sin(u), k = (Math.abs(c) ** e + Math.abs(d) ** e) ** (-1 / e); return [a * k * c, b * k * d, z]; })));
    for (const x of [1, -1]) for (const y of [-0.0154, 0.0154]) { const q = place([x * 0.0180, y, 0.0353], [x, 0, 0]); S.paint(K.steel).at(q).bolt(0.0029, 0.0010, K.black, 0.52, 14); D.paint(K.black).at(q).turn([[0.0037, 0.0001], [0.0028, 0.0001]], { seg: 14 }); } S.at(); D.at();
    /* the seat of the dial and its bright ring. The dial with its white mark and the light that shows heat follow below */
    const at = move(0, -0.046, 0); H.at(at).turn([[0.0100, 0.0836], [0.0141, 0.0836, 0.0012], [0.0141, 0.0900]], { seg: 44, step: 30 }); H.at(); S.paint(K.alu).at(at).turn([[0.0100, 0.0829], [0.0125, 0.0829, 0.0005], [0.0125, 0.0842]], { seg: 40, step: 45 });
    /* both ends of the bar stand in a white foot that belongs to the body: a rim round the bar, and a soft fillet down to the line in which the bar enters the body */
    const inside = ([x, y, z]) => { let Y = y, a = 0; for (let k = 0; k < 7; k++) { a = Math.asin(clamp((zb - z) / hi(Y), 0, 1) ** (1 / 0.84)); Y = (y + 0.004 + 0.012 * (a / (PI / 2)) ** 2) / (1 - 0.36 * (1 - Math.cos(a))) - 0.004; } const u = (Y + 0.112) / 0.222; return zb - z < hi(Y) && u > 0 && u < 1 && Math.abs(x) < half(0.0462, 0.112, 0.110, u)[0] * Math.cos(a) ** 0.58; };
    const rail = new THREE.CatmullRomCurve3(bar.map((p) => V(...p)), false, 'centripetal'), long = rail.getLength();
    /* a point on the bar: t along it and straight on behind its ends, e round it, d above its skin */
    const at3 = (t, e, d) => { const w = clamp(t), p = rail.getPointAt(w), q = rail.getTangentAt(w), c = Math.cos(e), o = Math.sin(e), l = Math.hypot(c / 1.42, o), f = (t - w) * long, g = 0.0105 + d / l; return [c * (0.0105 * 1.42 + d / l / 1.42), p.y + q.y * f - q.z * o * g, p.z + q.z * f + q.y * o * g]; };
    for (const [t0, t1] of [[-0.06, 0.30], [1.02, 0.70]]) {
      const n = 32, tall = Math.sign(t1 - t0) * 0.0078 / long, even = (l) => { for (let k = 0; k < 3; k++) l = l.map((v, j) => (l[(j + n - 1) % n] + 2 * v + l[(j + 1) % n]) / 4); return l; };
      const meet = [0, 0.002, 0.004, 0.006].map((d) => even(Array.from({ length: n }, (_, j) => { let a = t0, b = t1; for (let k = 0; k < 12; k++) { const m = (a + b) / 2, p = at3(m, j / n * TAU, d); if (p[2] > 0.1148 || inside(p)) a = m; else b = m; } return (a + b) / 2; })));
      const rows = [[0, 1], [0.0005, 1.03], [0.0011, 1.03], [0.0016, 1], [0.0019, 0.93], [0.0020, 0.78], [0.0021, 0.52], [0.0024, 0.33], [0.0030, 0.17], [0.0040, 0.04], [0.0054, -0.10]].map(([d, h]) => { const x = Math.min(2.999, d / 0.002), i = Math.floor(x); return Array.from({ length: n }, (_, j) => { const p = at3(mix(meet[i][j], meet[i + 1][j], x - i) + h * tall, j / n * TAU, d), w = half(0.0462, 0.112, 0.110, clamp((p[1] + 0.112) / 0.222))[0]; p[0] = clamp(p[0], -w, w); return p; }); });          /* never wider than the body: the nose is narrow */
      H.paint(K.shell).loft(t0 < t1 ? rows : rows.reverse());
    }
    D.paint(K.graphite).at(at).turn([[0, 0.0765], [0.0098, 0.0765, 0.0003], [0.0112, 0.0776, 0.0010], [0.0112, 0.0788], [0.0112, 0.0790], [0.0112, 0.0860]], { ribs: { n: 26, d: 0.0005 }, r: 0.0112, only: [0.0789, 0.0890], step: 45 });
    D.paint(K.white).at(move(0, -0.0402, 0.07645)); D.face(rect(0.0011, 0.0056, 0.0004, 45), 0, 0, -1); D.at();
    const E = new Skin(), lp = place([0, 0.037, 0.1008], [0, 0.199, -0.98], [0, 1, 0]); D.paint(K.black).at(lp).rim(rect(0.0052, 0.0152, 0.0026, 30), [[0, -0.0030], [0, 0.0008, 0.0004], [-0.0007, 0.0008]], { end: true }); D.at(); E.at(lp).rim(rect(0.0036, 0.0136, 0.0018, 30), [[0, 0], [0, 0.0014, 0.0008], [-0.0010, 0.0014]], { end: true });
    const led = M.led.clone(); led.name = 'ironLed'; led.emissive.setHex(AMBER); led.roughness = 0.5; led.clearcoat = 0; const light = solid(E, led, 'led', false), sole = M.sole.clone(); sole.name = 'ironSole';
    finish('iron', [solid(S, metal), solid(D, coat), solid(Q, rubber), solid(H, shell), solid(P, sole, 'sole'), light]).userData.led = light; /* kick: the light is at its brightest while it comes on; it goes out without that */
    let was = 0, kick = 0; act.iron = (s) => { const h = clamp(s.hot || 0); if (Math.abs(h - was) > 1e-4) kick = h > was ? 14 : 0; was = h; led.emissiveIntensity = 1.5 * h + kick * h * (1 - h); };
  }

  /* ================================================================ electric carving knife, edge on +y, tip at 0.440 */
  {
    const S = new Skin(), D = new Skin(), H = new Skin(), Q = new Skin(), sy = 0.94; module(S, D);
    const prof = curve([[0.0150, 0.0185], [0.0190, 0.022], [0.0228, 0.034], [0.0252, 0.06], [0.0246, 0.09], [0.0222, 0.125], [0.0206, 0.155], [0.0212, 0.182], [0.0204, 0.198], [0.0168, 0.206]], 30), rad = (z) => { let i = 1; while (i < prof.length - 1 && prof[i][1] < z) i++; const a = prof[i - 1], b = prof[i]; return mix(a[0], b[0], clamp((z - a[1]) / (b[1] - a[1]))); };
    H.paint(K.shell).turn([...prof, [0.0155, 0.2070, 0.0006], [0.0040, 0.2072]], { seg: 60, sy, seams: [[PI / 2], [3 * PI / 2]], r: 0.022 });
    /* a point on the housing: x round it, y along it */
    const on = (a, z, lift = 0.00008) => (x, y) => { const zz = z + y, r = rad(zz) + lift, b = a + x / r, c = Math.cos(b), s = Math.sin(b), k = (rad(zz + 0.001) - rad(zz - 0.001)) / 0.002, l = Math.hypot(c, s / sy, k); return [r * c, r * s * sy, zz, c / l, s / sy / l, -k / l]; };
    Q.paint(K.rubber).turn([[0.0236, 0.0980], [0.0242, 0.0980, 0.0004], [0.0249, 0.0992, 0.0008], [0.0246, 0.1020], [0.0246, 0.1022], ...curve([[0.0245, 0.1032], [0.0224, 0.128], [0.0213, 0.1486]], 5), [0.02125, 0.1500], [0.02125, 0.1502], [0.0212, 0.1522, 0.0008], [0.0206, 0.1530, 0.0004], [0.0200, 0.1530]], { sx: 1.012, sy: 0.951, ribs: { n: 44, d: 0.00034 }, r: 0.0232, only: [0.1021, 0.1501], step: 40 });
    /* switch in its frame on the back, four slots for air on each side, three screws that hold the halves together */
    const back = place([0, -0.0222, 0.074], [0, -1, 0], [0, 0, 1]); D.paint(K.black).at(back).rim(rect(0.0106, 0.0266, 0.0053, 20), [[0, -0.003], [0, 0.0017, 0.0005], [-0.0012, 0.0017, 0.0003], [-0.0013, 0.0004]]); Q.paint(K.rubber).at(back).rim(rect(0.0082, 0.0240, 0.0041, 20), [[0, -0.002], [0, 0.0040, 0.0016], [-0.0020, 0.0042]], { end: true }); Q.at(); D.at();
    const disc = (r) => closed(Array.from({ length: 24 }, (_, k) => [r * Math.cos(k * TAU / 24), r * Math.sin(k * TAU / 24)]), 24); D.paint(K.black); for (let k = 0; k < 4; k++) for (const a of [0, PI]) D.slit(0.0130, 0.0017, on(a, 0.0325 + k * 0.0052));
    for (const [z, a] of [[0.0600, -0.44], [0.0600, 0.44], [0.1700, -0.28]]) { D.paint(K.black).stamp(disc(0.0025), on(a, z)); const f = on(a, z, -0.0006), p = f(0, 0); S.paint(K.steel).at(place(p.slice(0, 3), p.slice(3))).bolt(0.0021, 0.00085, K.black, 0.5, 20); S.at(); }
    D.paint(K.graphite).turn([[0.0040, 0.2064], [0.0150, 0.2064], [0.0150, 0.2110, 0.0010], [0.0112, 0.2225, 0.0012], [0.0030, 0.2225]], { seg: 36, sx: 0.42, step: 30 }); D.paint(K.black).at(move(0, 0.0002, 0.22252)).face(rect(0.0032, 0.0194, 0.0008, 40), 0, 0, 1); D.at();
    /* two serrated blades that slide on each other. The edge is a row of ground hollows; the hollow of each tooth is cut into the long bevel */
    const arc = (z, a, c, b) => { let lo = 0, hi = 1; for (let k = 0; k < 24; k++) { const s = (lo + hi) / 2; if ((1 - s) ** 2 * a[0] + 2 * s * (1 - s) * c[0] + s * s * b[0] < z) lo = s; else hi = s; } return (1 - lo) ** 2 * a[1] + 2 * lo * (1 - lo) * c[1] + lo * lo * b[1]; };
    /* where they enter the mouth they are a little narrower, with a shoulder in front of it */
    const neck = (z) => { const u = clamp((z - 0.2321) / 0.0032); return 1 - u * u * (3 - 2 * u); }, spine = (z) => (z <= 0.418 ? -0.0108 + 0.0018 * neck(z) : arc(z, [0.418, -0.0108], [0.4375, -0.0102], [0.44, -0.0035])), edge = (z) => (z <= 0.408 ? 0.0118 - 0.0024 * neck(z) : arc(z, [0.408, 0.0118], [0.435, 0.0085], [0.44, -0.0035])), pitch = 0.0056, Z0 = 0.240, teeth = Math.round((0.408 - Z0) / pitch), zs = [0.2100, 0.2321, 0.2327, 0.2333, 0.2339, 0.2345, 0.2353, 0.2395]; for (let i = 0; i <= teeth * 6; i++) zs.push(Z0 + i * pitch / 6); for (let i = 1; i <= 16; i++) zs.push(0.408 + 0.032 * Math.sin(i / 16 * PI / 2));
    const steel = M.blade.with({ color: 0xe2e3e5, roughness: 0.25, A: [0.022, 0.42, 0.3, 0.25] }); steel.name = 'knifeBlade'; const blades = G('blades'), pair = [];
    const blade = (sx, soft) => {
      const B = new Skin(), P = zs.map((z) => { const f = clamp((z - Z0) / (teeth * pitch), 0, 1) * teeth, cut = f > 0 && f < teeth ? mix(1 - (2 * (f % 1) - 1) ** 2, 0.62, soft * 0.8) : 0, ys = spine(z), ye = Math.max(ys + 0.00006, edge(z) - 0.0016 * cut), yg = Math.max(ys + 0.00004, Math.min(ye - 0.00002, edge(z) - 0.0068)), room = ye - yg, yf = ye - Math.min(room * 0.8, z < Z0 || z > 0.4081 ? 0.0008 : 0.0009 + 0.0026 * cut), x = (y) => mix(0.00115, 0.0005, clamp((y - yg) / 0.0068)), c = Math.min(0.00025, (yg - ys) * 0.4); return { z, ys, ye, yg, yf, xf: x(yf), c }; });
      const row = (f) => P.map((q) => { const [x, y] = f(q); return [sx * x, y, q.z]; }), join = (a, b, k = [0, 0]) => (sx > 0 ? B.strip(b, a, [-k[1], -k[0]]) : B.strip(a, b, k));
      join(row((q) => [0.00115, q.ys + q.c]), row((q) => [0.00115, q.yg]), [-0.46, 0.20]); join(row((q) => [0.00115, q.yg]), row((q) => [q.xf, q.yf])); join(row((q) => [q.xf, q.yf]), row((q) => [0.00034, q.ye])); join(row((q) => [0.00034, q.ye]), row((q) => [0.00028, q.ye])); join(row((q) => [0.00028, q.ye]), row((q) => [0.00028, q.ys])); join(row((q) => [0.00028, q.ys]), row((q) => [0.00115 - q.c, q.ys])); join(row((q) => [0.00115 - q.c, q.ys]), row((q) => [0.00115, q.ys + q.c]));
      if (sx > 0) B.at(place([0.00112, 0.0004, 0.4100], [1, 0, 0])).turn([[0.0019, 0], [0.0019, 0.00022, 0.00012], [0.0013, 0.0004, 0.0003], [0, 0.0005]], { seg: 20 });
      return B;
    };
    for (const sx of [1, -1]) { const m = solid(blade(sx, 0), steel, sx > 0 ? 'bladeA' : 'bladeB'), other = blade(sx, 1).geo(THREE).attributes, A = m.geometry.attributes, ways = ['position', 'normal'].map((k) => [A[k], A[k].array.slice(), other[k].array]); m.userData.soft = (u) => { for (const [a, p, q] of ways) { for (let i = 0; i < p.length; i++) a.array[i] = mix(p[i], q[i], u); a.needsUpdate = true; } }; blades.add(m); pair.push(m); }
    finish('knife', [solid(S, metal), solid(D, coat, null, false), solid(H, shell), solid(Q, rubber), blades]).userData.blades = pair;
    /* Each blade goes 17 mm to and fro, one against the other; the shoulder stays 1 mm in front of the mouth. stroke grows and shrinks with the speed, so the blades start and stop softly.
       soft(): every blade has two shapes, one with sharp teeth for rest and one with flatter teeth, as the eye sees them on a running blade */
    let was = 0; act.knife = (s) => { const u = s.stroke ?? 1, o = 0.0085 * u * Math.sin((s.phase || 0) * 0.6 * TAU); pair[0].position.z = o; pair[1].position.z = -o; if (Math.abs(u - was) > 0.02 || (u !== was && (u === 0 || u === 1))) { was = u; for (const m of pair) m.userData.soft(u); } };
  }

  /* ================================================================ hot glue gun, nozzle at 0.200 */
  {
    const S = new Skin(), D = new Skin(), H = new Skin(), Q = new Skin(), W1 = new Skin(), Y = new Skin(), E = new Skin(), w0 = face ? -FACE.glue * RAD : 0, win = [w0 + 64 * RAD, w0 + 116 * RAD], led0 = [Math.cos(w0 + PI / 2), Math.sin(w0 + PI / 2)], wz = [0.0355, 0.0565], wh = 0.0031 / 0.0245; module(S, D);
    D.paint(K.graphite).turn([[0.018, 0.0190], [0.018, 0.0300]], { seg: 40 });
    /* two sticks of glue side by side, each right behind its own window */
    H.paint(K.shell).turn([[0.0170, 0.0260], [0.0214, 0.0260, 0.0005], ...curve([[0.0222, 0.0263], [0.0240, 0.0282], [0.0245, 0.0315]], 4), [0.0245, wz[0] + 0.0010], [0.0245, wz[1] - 0.0010], [0.0245, 0.0595], [0.0242, 0.0597], [0.0242, 0.0600]], { seg: 66, step: 45, seams: [[w0 + 0.0001], [w0 + PI]], add: win.flatMap((a) => [a - wh * 0.82, a + wh * 0.82]), hole: (a, z) => z > wz[0] && z < wz[1] && win.some((w) => Math.abs(a - w) < wh * 0.82) });
    for (const a of win) D.paint(K.graphite).at(spot(a, 0.0245, (wz[0] + wz[1]) / 2)).rim(rect(0.0078, 0.0226, 0.0036, 20), [[0, -0.0014], [0, 0.0003, 0.0002], [-0.0014, 0.0001, 0.0002], [-0.0015, -0.0022]]); D.at();
    H.turn([[0.0242, 0.1000], [0.0242, 0.1003], [0.0245, 0.1006], [0.0245, 0.1120], ...curve([[0.0245, 0.114], [0.0241, 0.1215], [0.0226, 0.1290], [0.0206, 0.1332]], 9), [0.0198, 0.1335, 0.0003], [0.0174, 0.1335], [0.0172, 0.1310]], { seg: 66, step: 45, seams: [[w0 + 0.0001], [w0 + PI]] });
    const g = [[0.0243, 0.0600], [0.0251, 0.0600, 0.0004], [0.0258, 0.0612, 0.0008]]; for (let k = 0; k < 12; k++) { const z = 0.0660 + k * 0.00255; g.push([0.0258, z - 0.0009], [0.02562, z - 0.0005], [0.02545, z], [0.02562, z + 0.0005], [0.0258, z + 0.0009]); } g.push([0.0258, 0.0988, 0.0008], [0.0251, 0.1000, 0.0004], [0.0243, 0.1000]);
    Q.paint(K.rubber).turn(g, { seg: 60, step: 45 });
    /* the front end: ribbed sleeve, hexagon, brass nozzle */
    const c = [[0.0100, 0.1312], [0.0165, 0.1312], [0.0165, 0.1350]]; for (let k = 0; k < 3; k++) { const z = 0.137 + k * 0.0048; c.push([0.0165, z - 0.0011], [0.0156, z - 0.0009], [0.0156, z + 0.0009], [0.0165, z + 0.0011]); } c.push([0.0165, 0.1500, 0.0006], [0.0125, 0.1580, 0.0006], [0.0080, 0.1580]); S.paint(K.anodized).turn(c, { seg: 52, step: 45 });
    for (let k = 0; k < 3; k++) D.paint(K.graphite).turn([[0.0157, 0.137 + k * 0.0048 - 0.0007], [0.0172, 0.137 + k * 0.0048 - 0.0007, 0.0006], [0.0172, 0.137 + k * 0.0048 + 0.0007, 0.0006], [0.0157, 0.137 + k * 0.0048 + 0.0007]], { seg: 44, step: 60 });
    S.paint(K.brass).rim(ngon(0.0085, 6, 0.0006), [[-0.0010, 0.1572], [0, 0.1572, 0.0003], [0, 0.1612, 0.0004], [-0.0012, 0.1622]], { step: 45 }).turn([[0.0070, 0.1621], [0.0072, 0.1670, 0.0010], [0.0027, 0.1935, 0.0010], [0.0016, 0.2000, 0.0002], [0.0010, 0.2000], [0.0009, 0.1985]], { seg: 40, step: 30 });
    E.at(place([led0[0] * 0.0246, led0[1] * 0.0246, 0.044], [...led0, 0], [0, 0, 1])).rim(rect(0.0042, 0.0130, 0.0021, 30), [[0, -0.0012], [0, 0.0014, 0.0010], [-0.0012, 0.0016]], { end: true }); D.paint(K.black).at(place([led0[0] * 0.0245, led0[1] * 0.0245, 0.044], [...led0, 0], [0, 0, 1])).rim(rect(0.0056, 0.0144, 0.0028, 30), [[0, -0.0012], [0, 0.0003, 0.0002], [-0.0010, 0.0003]], { end: true }); D.at();
    /* the sticks themselves, and the drop of glue. Milky plastic: light comes back out of its depth */
    for (const a of win) W1.at(move(Math.cos(a) * 0.0160, Math.sin(a) * 0.0160, 0)).turn([[0, 0.0305], [0.0056, 0.0305, 0.0005], [0.0056, 0.0700]], { seg: 28 }); Y.turn([[0.0012, -0.0012], [0.0017, 0.0002], [0.0019, 0.0011], [0.0017, 0.0019], [0.0010, 0.0026], [0, 0.0029]], { seg: 28 });
    const wax = M.bead.clone(); wax.color.setHex(0xe9cf98); wax.emissive.setHex(0xd98a2c); wax.emissiveIntensity = 0.10; wax.name = 'glueStick'; const hot = wax.clone(); hot.color.setHex(0xf0cf8e); hot.name = 'glueDrop'; const led = M.led.clone(); led.name = 'glueLed'; led.emissive.setHex(AMBER); led.roughness = 0.5; led.clearcoat = 0;
    const stick = solid(W1, wax, 'stick', false), drop = solid(Y, hot, 'drop'), light = solid(E, led, 'led', false); drop.position.z = 0.2;
    finish('glue', [solid(S, metal), solid(D, coat), solid(H, shell), solid(Q, rubber), stick, drop, light]).userData.led = light;
    act.glue = (s) => { const b = clamp(s.bead ?? (s.hot || 0) * 0.35); stick.position.z = 0.0150 * clamp(s.feed || 0); led.emissiveIntensity = 1.5 * clamp(s.hot || 0, 0, 2); drop.visible = b > 0.02; drop.scale.set(0.72 + 0.28 * b, 0.72 + 0.28 * b, Math.max(0.05, b)); };
  }

  /* ================================================================ soft gripper: a hub, four soft fingers with bellows on their backs */
  {
    const S = new Skin(), D = new Skin(), H = new Skin(); module(S, D);
    /* hub: round where it meets the collar, four lobes where the fingers are */
    const sec = [[0.0195, 0.0268, 0], [0.0198, 0.0277, 0], [0.0203, 0.0280, 0], [0.0265, 0.0280, 0], [0.0300, 0.0284, 0.02], [0.0325, 0.0291, 0.07], [0.0350, 0.0300, 0.14], [0.0380, 0.0311, 0.27], [0.0410, 0.0322, 0.42], [0.0440, 0.0332, 0.59], [0.0470, 0.0340, 0.75], [0.0495, 0.0346, 0.87], [0.0520, 0.0350, 0.96], [0.0550, 0.0352, 1], [0.0664, 0.0352, 1], [0.0672, 0.0350, 1], [0.0677, 0.0345, 1], [0.0678, 0.0338, 1]];
    H.paint(hex(0xe2e0d9)).loft(sec.map(([z, r, k]) => Array.from({ length: 96 }, (_, i) => { const a = i / 96 * TAU, l = r + k * 0.0145 * (0.5 + 0.5 * Math.cos(4 * a)) ** 1.5; return [Math.cos(a) * l, Math.sin(a) * l, z]; })), { end: true });          /* 96 points round it, so the lobes stay smooth */
    const bolt = (p, d, r, h) => S.paint(K.steel).at(place(p, d)).bolt(r, h, K.black, 0.5, 14), grey = hex(0x32373d);
    for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; bolt([Math.cos(a) * 0.0262, Math.sin(a) * 0.0262, 0.0678], [0, 0, 1], 0.0027, 0.0022); } S.at();
    D.paint(grey).turn([[0.0185, 0.0670], [0.0185, 0.0704, 0.0005], [0.0174, 0.0714, 0.0006], [0.0112, 0.0720], [0.0104, 0.0702], [0, 0.0702]], { seg: 40, step: 45 }); S.paint(dim(K.brass, 0.75)).rim(ngon(0.0062, 6, 0.0005), [[0, 0.0702], [0, 0.0725, 0.0006], [-0.0012, 0.0725]], { end: true, step: 45 });          /* it ends where the holder carries the tool */
    /* a hexagon nut with a short ribbed cap, low on the side */
    { const a = -2.36, p = (r) => place([Math.cos(a) * r, Math.sin(a) * r, 0.0262], [Math.cos(a), Math.sin(a), 0]); S.paint(K.steel).at(p(0.0268)).rim(ngon(0.0052, 6, 0.0004), [[0, 0], [0, 0.0040, 0.0004], [-0.0010, 0.0042]], { end: true, step: 45 }); S.at(); const g = [[0.0030, 0]]; for (let k = 0; k < 4; k++) g.push([0.0046, 0.0004 + k * 0.0022], [0.0046, 0.0015 + k * 0.0022], [0.0040, 0.0017 + k * 0.0022], [0.0040, 0.0025 + k * 0.0022]); g.push([0.0046, 0.0094], [0.0046, 0.0108, 0.0010], [0, 0.0110]); D.paint(K.graphite).at(p(0.0308)).turn(g, { seg: 24, step: 45 }); D.at(); }
    for (let k = 0; k < 4; k++) {
      const q = turnZ(k * PI / 2), put = (skin, c, x, y, z) => skin.paint(c).at(q.clone().multiply(move(x, y, z)));
      /* the root of a finger sits in a clamp with two screws; a short dark tube goes from the hub to the clamp */
      put(D, grey, 0.0332, 0, 0.07225).box(0.0060, 0.0270, 0.0135, 0.0009, 1); put(D, grey, 0.0478, 0, 0.07275).box(0.0062, 0.0270, 0.0145, 0.0009, 1); put(D, grey, 0.0405, 0, 0.0664).box(0.0150, 0.0262, 0.0018, 0.0005, 1); for (const y of [-0.0122, 0.0122]) { put(D, grey, 0.0405, y, 0.0720).box(0.0130, 0.0026, 0.0130, 0.0005, 1); S.paint(K.steel).at(q.clone().multiply(place([0.0509, y * 0.72, 0.0755], [1, 0, 0]))).bolt(0.0022, 0.0018, K.black, 0.5, 14); }
      for (const [x, z] of [[0.0500, 0.0692], [0.0400, 0.0475]]) { S.paint(K.steel).at(q.clone().multiply(place([x, 0, z], [1, 0, 0]))).turn([[0.0028, 0], [0.0028, 0.0026, 0.0003], [0.0020, 0.0026]], { seg: 6 }); D.paint(K.black).at(q.clone().multiply(place([x, 0, z], [1, 0, 0]))).turn([[0.0027, 0.0024], [0.0027, 0.0064, 0.0006], [0.0018, 0.0064]], { seg: 14, step: 90 }); }
      D.paint(K.graphite).at(q).pipe(THREE, [[0.0545, 0, 0.0692], [0.0600, 0, 0.0684], [0.0632, 0, 0.0632], [0.0620, 0, 0.0560], [0.0565, 0, 0.0497], [0.0500, 0, 0.0478], [0.0450, 0, 0.0475]], 0.0019, { n: 18, k: 9, ends: false });
    } S.at(); D.at();
    /* one finger in the plane of x (outward) and z, drawn four times. It bends where its bellows are, and its shape is worked out again whenever it moves */
    const path = new THREE.CatmullRomCurve3([[0.0350, 0.0668], [0.0375, 0.080], [0.0420, 0.104], [0.0400, 0.130], [0.0300, 0.152], [0.0205, 0.164]].map((p) => V(p[0], 0, p[1]))), Lf = path.getLength(), A = 80, al = new Float64Array(A + 1), px = new Float64Array(A + 1), pz = new Float64Array(A + 1), an = new Float64Array(A + 1); for (let i = 0; i <= A; i++) { const d = path.getTangentAt(i / A); al[i] = Math.atan2(d.x, d.z); }
    const walk = (B) => { px[0] = 0.0350; pz[0] = 0.0668; for (let i = 0; i <= A; i++) { an[i] = al[i] + B * clamp((i / A - 0.15) / 0.77); if (i) { const m = (an[i] + an[i - 1]) / 2; px[i] = px[i - 1] + Math.sin(m) * Lf / A; pz[i] = pz[i - 1] + Math.cos(m) * Lf / A; } } return px[A]; };
    const n = 24, rows = [], add = (t, up, k = 1) => rows.push([t, up, k]), C = 8; for (const t of [0.03, 0.135]) add(t, 0.55); add(0.143, 0.40); add(0.150, 0.05); for (let c = 0; c < C; c++) for (const [u, h] of [[0.02, 0], [0.055, 0.46], [0.10, 0.86], [0.17, 0.98], [0.26, 1], [0.58, 1], [0.67, 0.98], [0.74, 0.86], [0.785, 0.46], [0.82, 0]]) add(0.160 + (c + u) / C * 0.750, h * (0.93 + 0.07 * Math.cos(c))); for (const [t, k, up] of [[0.913, 1, 0.30], [0.921, 1, 0.45], [0.955, 1, 0.49], [0.976, 0.95, 0.47], [0.990, 0.85, 0.43], [1, 0.60, 0.36]]) add(t, up, k);
    const R = rows.length, W2 = n + 1, pos = new Float32Array((R * W2 + 1) * 3), nor = new Float32Array(pos.length), col = new Float32Array(pos.length), idx = [], ox = new Float32Array(R * W2), oy = new Float32Array(R * W2), deep = hex(0x7a3015), mid = hex(0xa05127), thin = hex(0xb97c4d);
    rows.forEach(([t, up, k], i) => { const taper = 1 - 0.24 * t, w = (0.0096 + 0.0014 * up) * taper * k, h = (0.0066 + 0.0084 * up) * taper * k, m = 0.003 * taper * (1 - k); for (let j = 0; j < W2; j++) { const a = -PI / 2 + (j / n) * TAU, cx = Math.cos(a), cy = Math.sin(a), q = i * W2 + j, y = (Math.sign(cy) * Math.abs(cy) ** 0.30 * 0.5 + 0.5); ox[q] = -Math.sign(cx) * Math.abs(cx) ** 0.30 * w; oy[q] = y * h + m; const e = clamp(up * y * 1.15), f = up > 0.62 && up < 0.97 ? 0.5 : 0; for (let c = 0; c < 3; c++) col[q * 3 + c] = mix(mix(deep[c], mid[c], clamp(e * 1.3 + (t > 0.91 ? 0.5 : 0))), thin[c], f * y); } });
    for (let i = 1; i < R; i++) for (let j = 1; j < W2; j++) { const a = (i - 1) * W2 + j - 1, c = a + W2; idx.push(a, a + 1, c + 1, a, c + 1, c); } for (let j = 1; j < W2; j++) idx.push(R * W2, (R - 1) * W2 + j - 1, (R - 1) * W2 + j); col.set(mid, R * W2 * 3);
    const fg = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3); fg.setAttribute('position', pa); fg.setAttribute('normal', na); fg.setAttribute('color', new THREE.BufferAttribute(col, 3)); fg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(R * W2 * 2 + 2), 2)); fg.setIndex(idx); fg.boundingSphere = new THREE.Sphere(V(0.04, 0, 0.115), 0.09); fg.boundingBox = new THREE.Box3(V(-0.01, -0.012, 0.06), V(0.11, 0.012, 0.175));
    const bend = (B) => {
      walk(B); for (let i = 0; i < R; i++) { const u = rows[i][0] * A, k = Math.min(A - 1, Math.floor(u)), f = u - k, a = mix(an[k], an[k + 1], f), x = mix(px[k], px[k + 1], f), z = mix(pz[k], pz[k + 1], f), c = Math.cos(a), s = Math.sin(a); for (let j = 0; j < W2; j++) { const q = i * W2 + j; pos[q * 3] = x + c * oy[q]; pos[q * 3 + 1] = ox[q]; pos[q * 3 + 2] = z - s * oy[q]; } }
      for (let i = 0; i < R; i++) for (let j = 0; j < W2; j++) { const q = i * W2 + j, l = (i * W2 + (j ? j - 1 : n - 1)) * 3, r = (i * W2 + (j < n ? j + 1 : 1)) * 3, d = (Math.max(0, i - 1) * W2 + j) * 3, e = (Math.min(R - 1, i + 1) * W2 + j) * 3, ux = pos[r] - pos[l], uy = pos[r + 1] - pos[l + 1], uz = pos[r + 2] - pos[l + 2], vx = pos[e] - pos[d], vy = pos[e + 1] - pos[d + 1], vz = pos[e + 2] - pos[d + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, m = Math.hypot(x, y, z) || 1; nor[q * 3] = x / m; nor[q * 3 + 1] = y / m; nor[q * 3 + 2] = z / m; }
      const e = R * W2 * 3, a = an[A], h = 0.0032; pos[e] = px[A] + Math.cos(a) * h + Math.sin(a) * 0.0004; pos[e + 1] = 0; pos[e + 2] = pz[A] - Math.sin(a) * h + Math.cos(a) * 0.0004; nor[e] = Math.sin(a); nor[e + 1] = 0; nor[e + 2] = Math.cos(a); pa.needsUpdate = na.needsUpdate = true;
    };
    /* how much a finger bends, in radians, for half a gap: its inner face ends where the fingertip touches */
    const bendFor = (gap) => { let lo = -0.45, hi = 1.3; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (walk(m) + 0.0006 < gap) lo = m; else hi = m; } return (lo + hi) / 2; }, WIDE = bendFor(0.0675), SHUT = bendFor(0.0065); let was = null;
    gripFor = (gap) => clamp((bendFor(gap) - WIDE) / (SHUT - WIDE));
    const silicone = M.rubber.with({ ...W, roughness: 0.42, C: [0.12] }); silicone.name = 'silicone'; const four = cast(new THREE.InstancedMesh(fg, silicone, 4)); for (let k = 0; k < 4; k++) four.setMatrixAt(k, turnZ(k * PI / 2)); four.name = 'fingers'; four.boundingSphere = new THREE.Sphere(V(0, 0, 0.115), 0.15);
    finish('soft', [solid(S, metal), solid(D, coat), solid(H, shell), four]); act.soft = (s) => { const b = s.open === undefined ? mix(WIDE, SHUT, clamp(s.grip)) : bendFor(s.open); if (b !== was) bend(was = b); };
  }

  /* ================================================================ pipette in its frame, end of the tip at 0.2504. Numbers in mm(...) are millimetres.
     up and far are added to the heights beside them: frame and body stand 9 mm nearer to the wrist, shaft and tip 3 mm farther from it */
  {
    const S = new Skin(), D = new Skin(), H = new Skin(), S2 = new Skin(), H2 = new Skin(), L = new Skin(), mm = (p) => p.map((q) => q.map((v) => v / 1000)), up = -9, far = 3, teal = hex(0x0e8b97), dark = hex(0x2c3137), alu = dim(K.alu, 0.92); module(S, D);
    const bolt = (skin, r, x, y, z, d = [0, 0, 1]) => { skin.paint(K.steel).at(place([x / 1000, y / 1000, z / 1000], d)).bolt(r / 1000, r / 1000, K.black, 0.5, 14); skin.at(); }, plate = (skin, w, h, r, z0, z1, x = 0, y = 0, e = 0.5) => { skin.at(move(x / 1000, y / 1000, 0)).rim(rect(w / 1000, h / 1000, r / 1000, 22), mm([[-e * 2, z0], [0, z0, e], [0, z1, e], [-e * 2, z1]]), { start: true, end: true, step: 45 }); skin.at(); };
    /* a round plate, a dark block of three layers, a short dark lead at its side */
    S.paint(alu).turn(mm([[14, 19.5], [27.4, 19.5, 0.8], [27.4, 26, 0.8], [14, 26]]), { seg: 64, step: 45 }); for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; bolt(S, 2.2, Math.cos(a) * 22.6, Math.sin(a) * 22.6, 26); }
    const oct = (w, c) => closed([[-w + c, -w, 0.6], [w - c, -w, 0.6], [w, -w + c, 0.6], [w, w - c, 0.6], [w - c, w, 0.6], [-w + c, w, 0.6], [-w, w - c, 0.6], [-w, -w + c, 0.6]].map((p) => p.map((v) => v / 1000)), 40);
    D.paint(hex(0x17191d)).rim(oct(14, 2.2), mm([[-1, 26], [0, 26, 0.4], [0, 32.8, 0.5], [-1, 33]]), { step: 45 }); D.rim(oct(14, 2.2), mm([[-1, 39], [0, 39.2, 0.5], [0, 46, 0.5], [-1, 46]]), { end: true, step: 45 }); S.paint(hex(0x6f747b)); for (let k = 0; k < 3; k++) S.rim(oct(13.6, 3), mm([[-0.5, 33 + k * 2.1], [0, 33.1 + k * 2.1, 0.15], [0, 34.9 + k * 2.1, 0.15], [-0.5, 35 + k * 2.1]]), { step: 45 });
    D.paint(hex(0xd8d6cc)).at(move(0.0158, 0, 0.0304)).box(0.0044, 0.0090, 0.0060, 0.0004, 1); D.at(); D.paint(K.graphite).pipe(THREE, mm([[15.8, 0, 33], [16.4, -0.4, 37], [20, -1.4, 40.4], [24, -2.6, 38.4], [25.0, -3.3, 33], [23.2, -3.7, 28.5], [22, -3.8, 24.5]]), 0.0017, { n: 24, k: 10, ends: false }); D.paint(K.black).at(move(0.022, -0.0038, 0)).turn(mm([[0, 26], [4.2, 26], [4.2, 27, 0.3], [2.6, 28.6, 0.4], [1.6, 28.6]]), { seg: 24 }); D.at();
    /* frame: two plates on two round pillars, a thread between them */
    S.paint(alu); plate(S, 46, 32, 5, 55 + up, 61 + up); plate(S, 46, 38, 6, 91 + up, 100 + up, 0, 0, 0.6); for (const s of [-1, 1]) { S.paint(K.steel).at(move(s * 0.018, 0, 0)).turn(mm([[3, 60 + up], [3, 92 + up]]), { seg: 24 }); S.at(); bolt(S, 2.6, s * 18, 0, 100 + up); bolt(S, 2.1, s * 10.5, 10.5, 61 + up); bolt(S, 2.1, s * 10.5, -10.5, 61 + up); } bolt(S, 2.3, 23, -14, 95.5 + up, [1, 0, 0]);
    S.paint(K.steel); { const R = []; for (let i = 0; i <= 46; i++) { const z = 60 + i * 0.3; R.push(Array.from({ length: 12 }, (_, j) => { const a = j / 12 * TAU, h = 0.5 - 0.5 * Math.cos(TAU * z / 1.5 - a), r = 2.55 + 0.6 * h; return [r * Math.cos(a) / 1000, r * Math.sin(a) / 1000, (z + up) / 1000]; })); } S.loft(R, { end: true }); }
    /* the crosshead on the pillars, which moves with plunger. It is drawn where it stands at plunger 0 */
    S2.paint(alu); plate(S2, 46, 13, 5, 67 + up, 73.5 + up, 0, 0, 0.6); plate(S2, 9, 13, 3, 67.6 + up, 72.6 + up, 0, -11.5); S2.paint(K.brass).turn(mm([[3.2, 64 + up], [6.4, 64 + up, 0.4], [6.4, 67.2 + up]]), { seg: 32, step: 45 }); for (const s of [-1, 1]) S2.paint(K.brass).at(move(s * 0.018, 0, 0)).turn(mm([[3.1, 65.6 + up], [5, 65.6 + up, 0.4], [5, 75.4 + up, 0.5], [3.1, 75.4 + up]]), { seg: 28, step: 45 });
    S2.paint(K.steel).at(move(0, -0.0135, 0)).turn(mm([[0, 64 + up], [2, 64 + up, 0.3], [2, 77 + up, 0.4], [0, 77 + up]]), { seg: 16, step: 45 }).rim(ngon(0.0034, 6, 0.0003), mm([[-1, 65 + up], [0, 65 + up, 0.3], [0, 67.6 + up]]), { step: 45 }); S2.at().turn(mm([[2.3, 80 + up], [2.3, 87 + up]]), { seg: 20 });
    H2.paint(teal).turn(mm([[0, 73.6 + up], [7.4, 73.6 + up, 0.8], [7.4, 78.2 + up, 1.2], [4, 79.6 + up, 0.8], [3.2, 81 + up, 0.4], [0, 81 + up]]), { seg: 40, step: 30 });
    H.paint(K.white); plate(H, 9, 6.4, 2.6, 80.4 + up, 84.4 + up, 0, -13, 0.8); plate(H, 5, 3, 1.2, 84 + up, 93 + up, 0, -12.4, 0.2);
    /* body: a skin over rounded outlines [z, y of the middle, half width, half depth, corner], with a ring of points at every height in `rows` */
    const along = (sec) => { const n = sec.length, slope = sec.map((_, i) => { const a = sec[Math.max(0, i - 1)], b = sec[Math.min(n - 1, i + 1)]; return b.map((v, k) => (v - a[k]) / (b[0] - a[0])); }); return (z) => { let i = 0; while (i < n - 2 && z > sec[i + 1][0]) i++; const a = sec[i], b = sec[i + 1], h = b[0] - a[0], t = (z - a[0]) / h, e = t * t * (3 - 2 * t); return a.map((v, k) => (k ? mix(v, b[k], e) + h * t * (1 - t) * ((1 - t) * slope[i][k] - t * slope[i + 1][k]) : z)); }; };
    const body = (sec, rows, tone) => {
      const R = [], zs = rows.map(along(sec));
      for (const [z, y, w, h, r0] of zs) { const r = Math.min(r0, w, h), o = []; for (let q = 0; q < 4; q++) for (let k = 0; k <= 9; k++) { const b = (q + k / 9) * PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1; o.push([(sx * (w - r) + r * Math.cos(b)) / 1000, (y + sy * (h - r) + r * Math.sin(b)) / 1000, z / 1000]); } R.push(o); }
      return H.loft(R, { start: true, end: true, tone: tone && ((i) => tone(zs[i][0])) });
    };
    H.paint(teal); body([[86.4 + up, -1, 9, 11.6, 9], [87 + up, -1, 11, 13.6, 10], [90 + up, -1, 12.2, 14.8, 11], [93 + up, -1, 12.6, 15.2, 11]], [86.4, 86.6, 87, 88, 90, 93].map((z) => z + up));
    const whole = [[98.6, -1, 12.6, 15.2, 11], [105, -1, 13, 15.6, 11], [118, -0.8, 12.7, 14.6, 10.6], [134, -0.4, 11.5, 12.4, 10], [152, 0, 10.4, 10.6, 9.6], [168, 0, 9.4, 9.4, 9.2], [178.6, 0, 8.8, 8.8, 8.8]].map((q) => [q[0] + up, ...q.slice(1)]);
    /* three colours in one skin: two rings of points close together where the colour changes; a rounded shoulder at the end */
    body(whole, [98.6, 101, 105, 109, 113, 118, 123, 128, 133, 137, 137.04, 138.3, 138.34, 142, 147, 152, 157, 162, 168, 173, 178.6].map((z) => z + up), (z) => (z < 137.02 + up ? dark : z < 138.32 + up ? teal : K.white));
    H.paint(K.white).turn(mm([[8.8, 178.6 + up], [8.8, 179.9 + up, 1.1], [7.4, 179.9 + up]]), { seg: 40, step: 30 });
    /* the counter in its window and the scale are one print. The figures stand upright when the tip points down */
    const shape = along(whole), front = (z) => { const q = shape(z); return q[1] - q[3]; };
    const pic = document.createElement('canvas'); pic.width = 160; pic.height = 1024; { const c = pic.getContext('2d'), y = (z) => 1024 - (z - 104) / (173 - 104) * 1024, k = 160 / 10.8; c.clearRect(0, 0, 160, 1024); c.fillStyle = '#b9bec2'; c.beginPath(); c.roundRect(0, y(133), 160, y(105) - y(133), 40); c.fill(); c.fillStyle = '#0d0f12'; c.beginPath(); c.roundRect(1.2 * k, y(131.6), 160 - 2.4 * k, y(106.4) - y(131.6), 26); c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 80px Arial, Helvetica, sans-serif'; const h = (y(106.4) - y(131.6)) / 4; ['0', '5', '2', '0'].forEach((d, i) => { const m = y(131.6) + (i + 0.5) * h; c.save(); c.translate(80, m - 4); c.rotate(PI); c.fillStyle = '#eceeed'; c.fillText(d, 0, 0); c.restore(); if (i) { c.fillStyle = '#4c5057'; c.fillRect(1.2 * k, m - h / 2 - 1.5, 160 - 2.4 * k, 3); } }); c.fillStyle = '#23262b'; for (let i = 0; i <= 20; i++) c.fillRect(12, y(140 + i * 1.55) - 3, (i % 5 ? 2.6 : 4.6) * k, 6); }
    const tex = new THREE.CanvasTexture(pic); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const dp = [], dn = [], du = [], di = []; /* the print has the heights of the body, so it lies on it everywhere */ [104, 105, 109, 113, 118, 123, 128, 133, 137, 142, 147, 152, 157, 162, 168, 173].forEach((q, i) => { const z = q + up, y = front(z), s = (front(z + 0.5) - front(z - 0.5)), l = Math.hypot(1, s); for (const e of [0, 1]) { dp.push((e ? -5.4 : 5.4) / 1000, (y - 0.05) / 1000, z / 1000); dn.push(0, -1 / l, s / l); du.push(1 - e, (q - 104) / 69); } if (i) { const a = i * 2 - 2; di.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('normal', new THREE.Float32BufferAttribute(dn, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(du, 2)); dg.setIndex(di); const print = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); print.receiveShadow = true; print.name = 'print';
    /* the hook at the back, the shaft, a sleeve and a bar beside it */
    { const s = new THREE.Shape(); s.moveTo(12, 101); s.lineTo(24, 101.4); s.bezierCurveTo(31, 102, 36, 106.5, 36.6, 114); s.bezierCurveTo(36.7, 117.4, 32.8, 117.6, 32, 114.4); s.bezierCurveTo(30.6, 109.6, 27, 108.6, 22, 109.4); s.bezierCurveTo(17, 110.4, 14.6, 114, 13.4, 122); s.lineTo(10, 122); s.closePath(); const p = s.getPoints(9).slice(0, -1), q = [], h = p.length; let l = 0; p.forEach((v, i) => { const a = p[(i + 1) % h], b = p[(i + h - 1) % h], x = a.y - b.y, y = b.x - a.x, m = Math.hypot(x, y); if (i) l += v.distanceTo(b); q.push({ x: -v.x / 1000, y: v.y / 1000, nx: -x / m, ny: y / m, s: l }); }); q.reverse().forEach((v) => { v.s = l - v.s; }); q.push({ ...q[0], s: l + 0.001 });
      const at = place([0, -0.001, 0.003], [0, -1, 0], [0, 0, 1]); H.paint(dark).at(at).rim(q, mm([[-1.4, -6], [-0.5, -5.8, 0.5], [0, -4.6, 1], [0, 4.6, 1], [-0.5, 5.8, 0.5], [-1.4, 6]]), { step: 30 }); const sh = THREE.ShapeUtils.triangulateShape(q.slice(0, -1).map((v) => new THREE.Vector2(v.x - v.nx * 0.0014, v.y - v.ny * 0.0014)), []); for (const e of [-1, 1]) { const f = H.size; q.slice(0, -1).forEach((v) => H.v(v.x - v.nx * 0.0014, v.y - v.ny * 0.0014, e * 0.006, 0, 0, e, v.x, v.y)); for (const t of sh) H.i.push(f + t[0], f + t[e > 0 ? 1 : 2], f + t[e > 0 ? 2 : 1]); } H.at(); }
    H.paint(hex(0xb9bfc4)).turn(mm([[7.6, 166 + far], [7.6, 170 + far, 0.6], [6.2, 172 + far, 0.5], [5.2, 192 + far], [4.3, 194 + far, 0.4], [4, 197.4 + far]]), { seg: 32 }); H.paint(teal).turn(mm([[6.1, 172.8 + far], [8.4, 172.8 + far, 0.7], [8.4, 180 + far, 0.8], [6.9, 183 + far, 1], [6.5, 191.6 + far, 0.3], [5.4, 192.2 + far]]), { seg: 40, step: 30 });
    { const outl = [[12.9, 141], [12.75, 147], [12.2, 154], [11.5, 160], [10.6, 168], [9.6, 175], [8.4, 180.5]], inn = [[9.4, 141], [8.8, 150], [8, 158], [7, 166], [6.6, 173], [6.2, 180.5]], at = (p, z) => { let i = 1; while (i < p.length - 1 && p[i][1] < z) i++; const a = p[i - 1], b = p[i]; return mix(a[0], b[0], clamp((z - a[1]) / (b[1] - a[1]))); }, R = []; for (let i = 0; i <= 15; i++) { const z = i > 14 ? 181 : mix(141, 180.5, i / 14), e = i === 0 || i > 14 ? 0.6 : 1, a = at(outl, z), b = at(inn, z); R.push(rect((a - b) * e / 1000, 6 * e / 1000, 0.0011, 40).slice(0, -1).map((q) => [q.x + (a + b) / 2000, q.y, (z + far) / 1000])); } H.paint(teal).loft(R, { start: true, end: true }); }
    /* the clear tip with its ribs, and what is in it */
    const out = [[5.6, 195.2], [5.6, 202.6, 0.4], [5.3, 203.6, 0.3], [4.75, 204.4], [4.6, 206], [4.36, 212], [3.98, 218], [3.5, 224], [2.94, 230], [2.3, 236], [1.62, 241.6], [0.82, 247.4]], z3 = (p) => mm(p.map(([r, z, e]) => [r, z + far, e || 0])); L.turn(z3([[4.9, 194.4], [5.6, 194.4, 0.3], ...out.slice(1), ...out.slice(2).reverse().map(([r, z]) => [r - 0.42, z]), [4.9, 203]]), { seg: 30, step: 45 }); for (let k = 0; k < 12; k++) L.at(turnZ(k / 12 * TAU).multiply(move(0.00575, 0, 0.1986 + far / 1000))).box(0.0008, 0.0007, 0.0070, 0.00025, 1); L.at();
    const wall = (z) => { let i = 3; while (i < out.length - 1 && out[i][1] + far < z) i++; const a = out[i - 1], b = out[i]; return Math.max(0.0002, (mix(a[0], b[0], clamp((z - far - a[1]) / (b[1] - a[1]))) - 0.50) / 1000); };
    const U = 22, J = 8, lp = new Float32Array((U + 1) * (J + 3) * 3), ln = new Float32Array(lp.length), li = []; for (let i = 1; i < J + 3; i++) for (let j = 0; j < U; j++) { if (i === J + 1) continue; const a = (i - 1) * (U + 1) + j, c = a + U + 1; li.push(a, a + 1, c + 1, a, c + 1, c); }
    const lg = new THREE.BufferGeometry(), la = new THREE.BufferAttribute(lp, 3), lb = new THREE.BufferAttribute(ln, 3); lg.setAttribute('position', la); lg.setAttribute('normal', lb); lg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((U + 1) * (J + 3) * 2), 2)); lg.setIndex(li); lg.boundingSphere = new THREE.Sphere(V(0, 0, 0.236), 0.02);
    const fluid = (M.liquid || M.lens).clone(); fluid.name = 'tipLiquid'; const pool = new THREE.Mesh(lg, fluid); pool.name = 'liquid'; const clear = (M.clear || M.glass).clone(); clear.name = 'pipetteTip'; const tip = solid(L, clear, 'tip', false); tip.renderOrder = 3;
    /* liquid is a share of the volume, not of the height: four equal drops are four equal steps of it */
    const END = 250.2, r0 = 0.32, r1 = 3.35, full = 27; let level = -1;
    const pour = (v) => {
      const h = full * (Math.cbrt(r0 ** 3 + v * (r1 ** 3 - r0 ** 3)) - r0) / (r1 - r0); for (let i = 0; i < J + 3; i++) { const s = i <= J ? i / J : 1, top = i > J, zz = top ? END - h : END - h * s, r = wall(zz) * (i === J + 2 ? 0 : 1), men = i === J + 2 ? 0.0005 : 0; for (let j = 0; j <= U; j++) { const a = j / U * TAU, q = (i * (U + 1) + j) * 3; lp[q] = r * Math.cos(-a); lp[q + 1] = r * Math.sin(-a); lp[q + 2] = zz / 1000 + men; ln[q] = top ? 0 : Math.cos(-a); ln[q + 1] = top ? 0 : Math.sin(-a); ln[q + 2] = top ? -1 : 0.08; } } la.needsUpdate = lb.needsUpdate = true;
    };
    const press = G('press'); press.add(solid(S2, metal), solid(H2, shell)); finish('pipette', [solid(S, metal), solid(D, coat), solid(H, shell), press, print, pool, tip]);
    act.pipette = (s) => { press.position.z = 0.0052 * clamp(s.plunger || 0); const v = clamp(s.liquid || 0); pool.visible = v > 0.004; if (pool.visible && v !== level) { level = v; pour(v); } if (s.colour !== undefined) fluid.color.set(s.colour); };
    fluid.color.setHex(0xd4289a);
  }

  /* ================================================================ the base: 70 mm across, 31.5 mm tall. Its outside and its face follow the product pictures.
     It is drawn in two parts: the cover with the face, its screws, studs, contacts and the white mark; and the wall below the joint at 24 mm with openings, words, clips, windows, name and
     cable, which set() turns. The wall counts angles in degrees and heights in millimetres from the wrist, in a frame in which the middle of the name stands at FREE degrees.
     NAME: angle, height and size of the name. LATCHES: colour of the clips; it is above 1, because the dark metal of the wall multiplies it */
  const R = 0.035, TB = 0.0315, NAME = { at: [170], z: 0.01425, h: 0.0064 }, FREE = 69, LATCHES = [1.14, 1.15, 1.17]; let once = null; const bases = {};
  /* the words cut into the wall, CAN and 485: [angle, outlines] of each letter, in millimetres, 3 high. The metal is on the right of the way, also round the parts that stand free inside a letter */
  const WORDS = [
    [262.75, [[[0, 0, 0.42], [2.35, 0, 0.22], [2.35, 0.48, 0.22], [0.48, 0.48, 0.16], [0.48, 2.52, 0.16], [2.35, 2.52, 0.22], [2.35, 3, 0.22], [0, 3, 0.42]]]],
    [268.25, [[[0, 0, 0.16], [0.5, 0, 0.16], [0.728, 0.72, 0.14], [1.672, 0.72, 0.14], [1.9, 0, 0.16], [2.4, 0, 0.16], [1.45, 3, 0.2], [0.95, 3, 0.2]], [[1.536, 1.15, 0.14], [0.864, 1.15, 0.14], [1.2, 2.21, 0.14]]]],
    [273.7, [[[0, 0, 0.2], [0.48, 0, 0.2], [0.48, 2.13, 0.14], [1.97, 0, 0.16], [2.45, 0, 0.2], [2.45, 3, 0.2], [1.97, 3, 0.2], [1.97, 0.87, 0.14], [0.48, 3, 0.16], [0, 3, 0.2]]]],
    [352.6, [[[1.66, 0, 0.2], [2.14, 0, 0.2], [2.14, 0.76, 0.14], [2.5, 0.76, 0.17], [2.5, 1.24, 0.17], [2.14, 1.24, 0.14], [2.14, 3, 0.2], [1.6, 3, 0.2], [0, 1.2, 0.2], [0, 0.76, 0.17], [1.66, 0.76, 0.14]], [[1.66, 1.24, 0.14], [0.68, 1.24, 0.14], [1.66, 2.345, 0.14]]]],
    [357.95, [[[0, 0, 0.36], [2.5, 0, 0.36], [2.5, 3, 0.36], [0, 3, 0.36]], [[0.48, 0.48, 0.16], [0.48, 1.26, 0.16], [2.02, 1.26, 0.16], [2.02, 0.48, 0.16]], [[0.48, 1.74, 0.16], [0.48, 2.52, 0.16], [2.02, 2.52, 0.16], [2.02, 1.74, 0.16]]]],
    [363.45, [[[0, 0, 0.22], [2.45, 0, 0.34], [2.45, 1.74, 0.34], [0.48, 1.74, 0.16], [0.48, 2.52, 0.16], [2.45, 2.52, 0.22], [2.45, 3, 0.22], [0, 3, 0.34], [0, 1.26, 0.34], [1.97, 1.26, 0.16], [1.97, 0.48, 0.16], [0, 0.48, 0.22]]]]
  ];
  function makeBase() {
    const A = new Skin(), S = new Skin(), D = new Skin(), B = new Skin(), H = new Skin(), C = new Skin(), e = 0.0002, ONE = [1, 1, 1], GROOVE = [0.2, 0.2, 0.21], NIGHT = [0.06, 0.06, 0.065], DEEP = R - 0.0006, LINE = 0.22;
    /* ---------------- the wall. q: turn of its frame, so that the middle of the name is drawn at the angle of NAME. Joints 0.1 mm wide, 0.6 mm deep, their edges rounded.
       Its mesh begins and ends at CUT degrees and has a corner every STEP degrees. P and Q make a corner from degrees and millimetres, on the wall and on its narrower lowest part */
    const q = (NAME.at[0] - FREE) * RAD, RD = 0.0335, CUT = 211.5, STEP = 4.5, GRID = STEP * RAD * R, GRID2 = STEP * RAD * RD, unit = (r) => (d, z, c = 0) => [d * RAD * r, z / 1000, c / 1000], P = unit(R), Q = unit(RD), full = (d) => (d < CUT ? d + 360 : d), hole = (u, g, d0, d1, z0, z1, c) => track([u(d0, z0, c), u(d1, z0, c), u(d1, z1, c), u(d0, z1, c)], g, { loop: true, step: c < 0.9 ? 45 : 30 });
    const OPEN = [[253.7, 287.1, 10.8, 1.1], [344.1, 377, 10.8, 1.1], [526.5, 554.8, 12.8, 1.0]], CLIP = [115, 151.65, 231.35, 334.65], TAB = 7.35, LATCH = 2.5;
    /* the lowest part, next to the wrist, a little narrower: small windows all round, a grille, a slit, a stepped pocket, a wide notch */
    { const r = 0.00022, E = 0.001, low = track([Q(CUT + 360, 0), Q(CUT, 0)], GRID2), top = track([Q(CUT, 7), Q(CUT + 360, 7)], GRID2), deep = [...[15, 46, 75, 105, 135.5, 165, 195, 285, 315, 345.5].map((d) => hole(Q, GRID2, full(d) - 3.95, full(d) + 3.95, 1.3, 5.1, 0.65)), ...[[203.4, 205], [206.9, 208.8], [178.9, 180.1]].map(([a, b]) => hole(Q, GRID2, full(a), full(b), 2, 6.85, 0.1)), hole(Q, GRID2, 249, 261.9, 3, 6.35, 0.5)], pocket = hole(Q, GRID2, 221, 229, 1.25, 5, 0.45), inner = hole(Q, GRID2, 222.9, 228.4, 2.7, 4.75, 0.3);
      H.paint([0.72, 0.72, 0.73]).wrap(q, RD, 0).plate(THREE, [grow(low, E), top], [...deep, pocket].map((t) => grow(t, r)), GRID2).lip(low, E, RD - 1e-5, 2, 0, 1, 1); for (const t of deep) H.lip(t, r, 0.0021, 1, 0, 0.1); H.lip(pocket, r, 0.0006, 1).plate(THREE, [track([Q(229, 5), Q(229, 1.25), Q(221, 1.25), Q(221, 5)], GRID2, { loop: true })], [grow(inner, 0.00016)], GRID2, -0.00058).lip(inner, 0.00016, 0.0008, 1, -0.00058);
      /* the band above throws its shadow on it */
      for (const [a, b, z = 0.0057] of [[209.2, 248.6], [248.6, 262.3, 0.0066], [262.3, 538.5], [540.5, 563], [565.4, 566.5]]) { const f = H.at().size; H.paint(ONE).turn([[RD + 0.00003, z], [RD + 0.00003, mix(z, 0.0070, 0.46)], [RD + 0.00003, 0.0070]], { from: q + a * RAD, to: q + b * RAD, seg: Math.max(1, Math.round((b - a) / STEP)) }); for (let i = f; i < H.size; i++) { const z = H.p[3 * i + 2], v = z < 0.0063 ? mix(0.72, 0.42, clamp((z - 0.0057) / 0.0006)) : mix(0.42, 0.06, clamp((z - 0.0063) / 0.0006)); for (let j = 0; j < 3; j++) H.c[3 * i + j] = v; } }
      H.at().paint([0.03, 0.03, 0.032]).turn([[RD - 0.0020, 0.0008], [RD - 0.0020, 0.0070]], { seg: 60 }).paint([0.9, 0.9, 0.9]).at(spot(q + 255.4 * RAD, RD - 0.0009, 0.0055)).box(0.0066, 0.0009, 0.0007, 0.00015, 1).at(); }
    /* the narrow band: open at one place, with four tabs that stand up into the wide band and, below them, four notches with the bright clips */
    { const a0 = 180.9, a1 = 539.7, z0 = 6.9, z1 = 10.0, h = 12.22, r = 0.0003, c = CLIP.map((d) => (d < a0 ? d + 360 : d)).sort((x, y) => x - y), low = c.slice().reverse().flatMap((d) => [P(d + LATCH, z0, 0.35), P(d + LATCH, 9.2, 0.3), P(d - LATCH, 9.2, 0.3), P(d - LATCH, z0, 0.35)]), top = c.flatMap((d) => [P(d - TAB, z1, 0.1), P(d - TAB, h, 0.12), P(d + TAB, h, 0.12), P(d + TAB, z1, 0.1)]), t = track([P(a1, z1, 0.4), P(a1, z0, 0.4), ...low, P(a0, z0, 0.4), P(a0, z1, 0.4), ...top], GRID, { loop: true, step: 45 });
      const E = (p) => (p.y > z1 / 1000 + 0.0006 ? 0.00009 : r);
      H.paint(ONE).wrap(q, R, 0).plate(THREE, [grow(t, E)], [], GRID).lip(t, E, 0.0017, 1, 0, 0.3, (p) => (p.y > 0.0121 || p.y < 0.0092 ? 0.45 : LINE)).at().paint(GROOVE).turn([[RD - 0.0001, 0.0068], [RD - 0.0001, 0.0104]], { seg: 80 }).turn([[DEEP, 0.00965], [DEEP, 0.0103]], { seg: 80 });
      for (const d of c) { const m = q + d * RAD, w = (TAB + 1.3) * RAD; H.paint(GROOVE).turn([[DEEP, 0.0102], [DEEP, 0.0128]], { from: m - w, to: m + w, seg: 5 }).paint(LATCHES).turn([[R - 0.0016, 0.0069], [R - 0.00005, 0.0070, 0.0002], [R - 0.00005, 0.0090, 0.0001], [R - 0.0006, 0.0092]], { from: m - 2.35 * RAD, to: m + 2.35 * RAD, seg: 2, step: 20 }); } }
    /* the wide band: smooth, with the two sockets, a third opening, a round hole, and the place for the name */
    { const z0 = 10.1, z1 = 18.54, w = TAB + 0.55, h = 12.32, r = 0.0002, o = 0.00036, low = track([P(CUT + 360, z0), ...CLIP.map(full).sort((x, y) => y - x).flatMap((d) => [P(d + w, z0, 0.1), P(d + w, h, 0.12), P(d - w, h, 0.12), P(d - w, z0, 0.1)]), P(CUT, z0)], GRID), top = track([P(CUT, z1), ...OPEN.flatMap(([a, b, z, c]) => [P(a, z1, 0.5), P(a, z, c), P(b, z, c), P(b, z1, 0.5)]), P(CUT + 360, z1)], GRID), x = 387.1 * RAD * R, oval = track(Array.from({ length: 28 }, (_, i) => [x + 0.0030 * Math.cos(i / 28 * TAU), 0.0134 + 0.002125 * Math.sin(i / 28 * TAU)]), GRID, { loop: true });
      const ends = CLIP.map(full).flatMap((d) => [P(d - w, z0), P(d + w, z0)]), E = (p) => (ends.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < 0.0003) ? 0.00008 : r); H.paint(ONE).wrap(q, R, 0).plate(THREE, [grow(low, E), grow(top, o)], [grow(oval, o)], GRID).lip(low, E, 0.0008, 1, 0, 0.3, LINE).lip(top, o, 0.0009, 2, 0, 0.3, (p) => (p.y > 0.0182 ? LINE : 0.55)).lip(oval, o, 0.0042, 2, 0, 0.12).paint(NIGHT).face(oval, 0, -0.0040).at();
      H.paint(GROOVE); OPEN.forEach(([, b], n) => { const a = n < 2 ? OPEN[n + 1][0] : OPEN[0][0] + 360; H.turn([[DEEP, 0.0181], [DEEP, 0.0189]], { from: q + b * RAD, to: q + a * RAD, seg: Math.ceil((a - b) / STEP) }); }); }
    /* the band with the words: dark at the bottom, their edges catch the light */
    { const r = 0.00034, k = 0.00013, low = track([P(CUT + 360, 18.64), P(CUT, 18.64)], GRID), top = track([P(CUT, 23.94), P(CUT + 360, 23.94)], GRID), cuts = [], isles = []; for (const [d, list] of WORDS) list.forEach((l, n) => (n ? isles : cuts).push(track(l.map(([x, y, c]) => [d * RAD * R + x / 1000, 0.01945 + y / 1000, c / 1000]), GRID, { loop: true, step: 45 })));
      H.paint(ONE).wrap(q, R, 0).plate(THREE, [grow(low, r), grow(top, r)], cuts.map((t) => grow(t, k)), GRID).lip(low, r, 0.0012, 1, 0, 0.3, LINE).lip(top, r, 0.0014, 1, 0, 0.3, LINE); for (const t of isles) H.plate(THREE, [grow(t, 0.00009)], [], GRID).lip(t, 0.00009, 0.0004, 1); for (const t of cuts) H.lip(t, k, 0.0004, 1); H.at();
      for (const [a, b] of [[262, 278.4], [352, 368.4]]) H.paint(NIGHT).turn([[R - 0.00036, 0.0192], [R - 0.00036, 0.0227]], { from: q + a * RAD, to: q + b * RAD, seg: 4 }); }
    /* Behind the openings. The third one has a plain floor. The two sockets are dark chambers with the frame of a connector: two thick round contacts in its large half, two thin ones in the small half */
    OPEN.forEach(([a, b, z, c], n) => {
      const t = track([P(a, z, c), P(b, z, c), P(b, 19.2, 0.4), P(a, 19.2, 0.4)], GRID, { loop: true, step: 30 }), back = n < 2 ? 0.0095 : 0.0055; H.paint([0.05, 0.05, 0.055]).wrap(q, R, 0).lip(grow(t, 1.5e-4), 1e-6, back, 1, -0.0007, 0.35).paint(NIGHT).plate(THREE, [track([P(b + 0.2, 19.4), P(b + 0.2, z - 0.1), P(a - 0.2, z - 0.1), P(a - 0.2, 19.4)], GRID, { loop: true })], [], GRID, -back).at(); if (n > 1) return;
      /* the connector is drawn in the metal of the wall, very dark: the coat would shine in there */
      const at = spot(q + (a + b) / 2 * RAD, 0, 0.0140), on = (x, y, r) => at.clone().multiply(move(x, y, r)), from = H.size, part = [0.42, 0.42, 0.42], tip = [0.5, 0.48, 0.44]; H.paint(part); for (const [x, y, w, h] of [[0.00025, 0.00235, 0.0138, 0.0006], [0.00025, -0.00235, 0.0138, 0.0006], [-0.00635, 0, 0.0006, 0.0041], [0.00685, 0, 0.0006, 0.0041], [-0.0030, 0, 0.00085, 0.0041]]) H.at(on(x, y, 0.0277)).box(w, h, 0.0046, 0, 0);
      const out = [Math.cos(q + (a + b) / 2 * RAD), Math.sin(q + (a + b) / 2 * RAD)]; for (let i = from; i < H.size; i++) if (H.n[3 * i] * out[0] + H.n[3 * i + 1] * out[1] < 0.5) for (let j = 0; j < 3; j++) H.c[3 * i + j] = 0.045;          /* the front of the frame has light, its inside has not */
      for (const x of [-0.0001, 0.0046]) { H.paint(tip).at(on(x, 0, 0)).turn([[0.0009, 0.0262], [0.0009, 0.0282, 0.0005], [0, 0.0282]], { seg: 12, step: 45 }).paint([0.03, 0.03, 0.03]); for (const [w, h] of [[0.0011, 0.0002], [0.0002, 0.0011]]) H.at(on(x, 0, 0.0281)).box(w, h, 0.0003, 0, 0); } H.paint(tip); for (const y of [-0.0011, 0.0011]) H.at(on(-0.0048, y, 0)).turn([[0.0004, 0.0262], [0.0004, 0.0276, 0.0002], [0, 0.0276]], { seg: 8, step: 90 }); H.at();
    });
    /* Three small screws in the white cuff of the wrist, 60 degrees left and right of the name and opposite to it. They belong to the mesh of the wall, so they turn with it. Only with face: true */
    if (face) for (const d of [60, 180, 300]) H.at(spot((NAME.at[0] + d) * RAD, 0.0338, -0.0092)).paint(NIGHT).turn([[0.0023, 0.00012], [0.0015, 0.00012]], { seg: 16 }).paint([2.4, 2.45, 2.5]).turn([[0.0019, 0.0002], [0.0018, 0.00028], [0.0010, 0.0002]], { seg: 16 }).paint([0.05, 0.05, 0.055]).face(ngon(0.00108, 6, 0.00002), 0, 0.0003); H.at();
    /* the name, once, on the free side of the wide band: the official wordmark as a print, white with the blue bar of the X */
    for (const f of onWall(THREE, { r: R, z: NAME.z, h: NAME.h, at: NAME.at[0] * RAD, step: 0.0024 })) { C.paint(f.blue ? K.brand : K.mark); const k = C.size; for (let i = 0; i < f.p.length; i += 3) C.v(f.p[i], f.p[i + 1], f.p[i + 2], f.n[i], f.n[i + 1], f.n[i + 2], 0, 0); for (const j of f.i) C.i.push(k + j); }
    /* the short cable: a flat dark plug in the first socket, a loop, a gland on the white cuff of the wrist. The cuff has a radius of 33.8 mm and ends 1.2 mm behind the base (robot.mjs) */
    const plug = C.i.length;          /* the cable comes last in its mesh: setDrawRange(0, geometry.userData.plug) leaves it out */
    { const a = q + (OPEN[0][0] + OPEN[0][1]) / 2 * RAD, c = Math.cos(a), s = Math.sin(a), p = (r, z) => [c * r, s * r, z], sleeve = (h, r) => { const g = [[r * 1.7, 0], [r * 1.7, h * 0.18, r * 0.2]]; for (let k = 0; k < 3; k++) { const z = h * (0.26 + k * 0.24), w = r * (1.62 - k * 0.13); g.push([w * 0.86, z - h * 0.05], [w * 0.86, z], [w, z + h * 0.02, r * 0.08], [w * 0.97, z + h * 0.15, r * 0.08]); } g.push([r * 1.1, h, r * 0.1], [r * 0.9, h]); return g; };
      C.paint(K.graphite).at(spot(a, 0, 0.0140)).rim(rect(0.0120, 0.0060, 0.0014, 22), [[0, 0.0280], [0, 0.0388, 0.0010], [-0.0014, 0.0390]], { end: true, step: 45 }); C.at(place(p(0.0390, 0.0140), [c, s, 0])).turn(sleeve(0.0064, 0.0018), { seg: 14, step: 90 }); C.at(place(p(0.0330, -0.0300), [c, s, 0])).turn([[0.0056, 0], [0.0056, 0.0026, 0.0006], [0.0034, 0.0028]], { seg: 24, step: 45 }); C.at(place(p(0.0356, -0.0300), [c, s, 0])).turn(sleeve(0.0064, 0.0018), { seg: 14, step: 90 });
      C.paint(dim(K.graphite, 1.25)).at().pipe(THREE, [p(0.0440, 0.0140), p(0.0480, 0.0134), p(0.0514, 0.0096), p(0.0525, 0.0010), p(0.0519, -0.0120), p(0.0498, -0.0228), p(0.0458, -0.0290), p(0.0405, -0.0300)], 0.0018, { n: 30, k: 10, ends: false }); }

    /* ---------------- the cover: one mesh from the joint to the face. Places in millimetres and degrees, depths below the rim. Its side and its rim share their corners, so no gap opens
       between them. This mesh has the dark bottom of the joint too, so the joint looks closed at every turn of the wall.
       FACE: what the product pictures show of the face, in round numbers. In here this name hides the FACE of the tools, at the top of the file */
    const FACE = { rim: 27.5, relief: 28.7, reliefs: [[54, 57], [79, 112], [174, 177], [203, 228], [294, 297], [324, 345]], groove: [6.5, 103.5, 32, 1.9], screws: [114, 151, 232, 334], studs: [203, 303, 55], at: 32, slot: 2.65,
      ring: 27, floor: 5.5, step: 20.09, plate: 5.7, low: 6.2, inner: 16.8, lows: [[28, 126], [148, 245], [268, 365]], ramps: [[-12, 77], [114, 200], [231, 323]], ramp: [20.2, 27], thin: 39, well: 1.4, hole: 1.15, holes: [[-5, 9.5], [11, 12]] };
    const at = (r, d, c = 0) => [r * Math.cos(d * RAD) / 1000, r * Math.sin(d * RAD) / 1000, c / 1000], bow = (r, a, b, c = 0, d = c, step = 4.5) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / step - 1e-6)); return Array.from({ length: n + 1 }, (_, i) => at(r, mix(a, b, i / n), i ? (i === n ? d : 0) : c)); };
    const disc = (x, y, r, n = 18, from = 0, to = 360) => Array.from({ length: n }, (_, i) => { const a = mix(from, to, i / (to - from === 360 ? n : n - 1)) * RAD; return [(x + r * Math.cos(a)) / 1000, (y + r * Math.sin(a)) / 1000]; }), under = (v) => TB - v / 1000, ang = (q) => (Math.atan2(q.y, q.x) / RAD + 360) % 360, shade = (s, from, f) => { for (let i = from; i < s.size; i++) { const w = f(s.p[3 * i], s.p[3 * i + 1], s.p[3 * i + 2]); for (let j = 0; j < 3; j++) s.c[3 * i + j] *= w; } };
    /* from the rim over its round edge down to the joint; a pocket ends at its floor. Rows [radius, height, normal out, normal up] */
    const ROUND = 0.00085, BEV = 0.00025, W2 = FACE.slot / 1000 + BEV, AT = FACE.at / 1000, edge = Array.from({ length: 5 }, (_, k) => { const a = k * PI / 8; return [R - ROUND + ROUND * Math.sin(a), TB - ROUND + ROUND * Math.cos(a), Math.sin(a), Math.cos(a)]; }), foot = [[R, 0.02438, 1, 0], [R - 0.0001, 0.02414, 0.707, -0.707], [R - 0.00034, 0.02404, 0, -1], [R - 0.0012, 0.02404, 0, -1]], half = (r) => Math.asin(W2 / r);
    const grid = (L, from, to, n) => { const first = A.size, k0 = A.k; for (const [r, z, nr, nz] of L) { A.k = k0.map((v) => v * mix(1, LINE, Math.max(0, -nz))); for (let j = 0; j <= n; j++) { const a = mix(from(r), to(r), j / n), x = Math.cos(a), y = Math.sin(a); A.v(r * x, r * y, z, nr * x, nr * y, nz, a * 0.03, z); } } A.k = k0; for (let k = 1; k < L.length; k++) for (let j = 1; j <= n; j++) { const p = first + (k - 1) * (n + 1) + j - 1, q = p + n + 1; A.i.push(p, q, q + 1, p, q + 1, p + 1); } };
    const cuts = [...FACE.screws.map((a) => [a, 2.6]), ...FACE.studs.slice(0, 2).map((a) => [a, 1.2])].sort((a, b) => a[0] - b[0]).map(([a, d]) => ({ a: a * RAD, d: d / 1000 })), rim = [];
    A.paint(GROOVE).turn([[DEEP, 0.0236], [DEEP, 0.0244]], { seg: 80 }).paint(ONE);
    for (const c of cuts) {          /* a slot with a round end, open to the outside. t: its border, the metal on the right */
      const u = (r) => Math.sqrt(r * r - W2 * W2), t = [], w = FACE.slot / 1000, ca = Math.cos(c.a), sa = Math.sin(c.a), put = (x, y, nx, ny, z = 0, o = 0) => t.push({ x: x * ca - y * sa, y: x * sa + y * ca, nx: nx * ca - ny * sa, ny: nx * sa + ny * ca, z, u: [o * ca, o * sa, Math.sqrt(1 - o * o)], s: t.length }); put(u(R), w, 0, 1, -c.d, 1); for (let k = 4; k >= 0; k--) put(u(edge[k][0]), w, 0, 1, edge[k][1] - TB, edge[k][2]); for (let k = 0; k <= 8; k++) { const a = (90 + k * 22.5) * RAD; put(AT + w * Math.cos(a), w * Math.sin(a), Math.cos(a), Math.sin(a)); } for (let k = 0; k <= 4; k++) put(u(edge[k][0]), -w, 0, -1, edge[k][1] - TB, edge[k][2]); put(u(R), -w, 0, -1, -c.d, 1);
      A.lip(t, BEV, c.d + 0.0004, 2, TB, 0.12, 0.6); c.t = t; const z = TB - c.d, h = half(R), rows = [[R - 0.0002, z, 0, 1], [R, z - 0.0002, 1, 0], ...foot]; grid(rows, () => c.a - h, () => c.a + h, 2);
      A.paint([0.4, 0.4, 0.41]).face([...[-1, 0, 1].map((s) => { const a = c.a + s * h; return { x: (R - 0.0002) * Math.cos(a), y: (R - 0.0002) * Math.sin(a), nx: 0, ny: 0 }; }), ...grow(t.slice(6, 15), BEV), { x: (R - 0.0002) * Math.cos(c.a - h), y: (R - 0.0002) * Math.sin(c.a - h), nx: 0, ny: 0 }], 0, z).paint(ONE);
    }
    cuts.forEach((c, i) => { const d = cuts[(i + 1) % cuts.length], b = d.a + (i === cuts.length - 1 ? TAU : 0), n = Math.max(2, Math.round((b - c.a) / (4.5 * RAD) - 1)), from = (r) => c.a + half(r), to = (r) => b - half(r); grid([...edge, ...foot], from, to, n); const r = edge[0][0]; for (let j = 0; j <= n; j++) { const a = mix(from(r), to(r), j / n); rim.push({ x: r * Math.cos(a), y: r * Math.sin(a) }); } rim.push(...grow(d.t.slice(6, 15), BEV).reverse()); }); rim.push(rim[0]);
    /* the inner border with its flat steps, the long groove, the small mark: each with a round edge that takes the light, then the flat rim between them */
    { const F = FACE, n = F.reliefs.length, inner = closed(F.reliefs.flatMap(([a, b], i) => [...bow(F.relief, a, b, 0.2), ...bow(F.rim, b, i < n - 1 ? F.reliefs[i + 1][0] : F.reliefs[0][0] + 360, 0.5)]), 45), brim = (q) => (Math.hypot(q.x, q.y) > 0.0282 ? 0.00022 : 0.00036), [g0, g1, gr, gw] = F.groove, tip = (d, c) => { const m = at(gr, c); return disc(m[0] * 1000, m[1] * 1000, gw, 7, d + 22.5, d + 157.5); }, long = closed([...bow(gr + gw, g0, g1), ...tip(g1, g1), ...bow(gr - gw, g1, g0), ...tip(g0 + 180, g0)], 30), soft = (q) => mix(0.00012, 0.0004, clamp((0.0337 - Math.hypot(q.x, q.y)) / 0.0015)), mark = closed([[30.67, -0.56], [32.42, 0.05], [30.67, 0.62]].map((p) => [p[0] / 1000, p[1] / 1000, 0.00006]), 60);
      A.flat(THREE, rim, [grow(inner, brim), grow(long, soft), grow(mark, 0.0001)], TB).lip(inner, brim, 0.003, 2, TB, 0.35, 1).lip(long, soft, 0.00165, 2, TB, 0.45, 1).lip(mark, 0.0001, 0.00036, 1, TB, 0.3, 0.6);
      A.paint([0.5, 0.5, 0.51]).face(mark, 0, under(0.35)).paint([0.72, 0.72, 0.73]).turn([[(gr + gw + 0.05) / 1000, under(1.6)], [(gr - gw - 0.05) / 1000, under(1.6)]], { from: g0 * RAD, to: g1 * RAD, seg: 20 }); for (const d of [g0, g1]) { const m = at(gr, d); A.face(closed(disc(m[0] * 1000, m[1] * 1000, gw + 0.05, 16), 40), 0, under(1.6)); } A.paint(ONE);
      for (const [a, b] of F.reliefs) A.paint([0.85, 0.85, 0.86]).turn([[0.0289, under(1)], [F.rim / 1000, under(1), 0.0002], [F.rim / 1000, under(3)]], { from: (a - 0.7) * RAD, to: (b + 0.7) * RAD, seg: Math.max(1, Math.round((b - a) / 4.5)), step: 45 }); A.paint(ONE); }
    /* the dark floor round the plate. Then the plate, with three lower fields at its border */
    { const F = FACE, q = F.floor, from = A.size; F.ramps.forEach(([, b], i) => { const n = F.ramps[(i + 1) % 3][0] + (i === 2 ? 360 : 0); A.turn([[0.0279, under(2.95)], [F.ring / 1000, under(2.95), 0.00045], [F.ring / 1000, under(q)], [0.0201, under(q)]], { from: (b - F.thin - 1) * RAD, to: (n + 0.5) * RAD, seg: 15, step: 45, add: [-1, 0, 1, 2, 3, 4.2, 5.6, 7.2, 9].map((d) => (b + d) * RAD) }); });
      shade(A, from, (x, y, z) => { const a = ang({ x, y }), r = Math.hypot(x, y) * 1000; let w = 1; for (const [, b] of F.ramps) { const d = ((b - a) % 360 + 540) % 360 - 180; if (d > -9 && d < 60) w = Math.min(w, mix(0.05, 1, clamp(-d / 8.5) ** 1.3)); } return w * (z < under(q) + 1e-5 ? 0.8 : 0.9) * (r > 26.9 && z < under(q) + 1e-5 ? 0.6 : 1); });
      /* the fine gap inside the rim has a dark bottom */
      for (const [a, b] of F.ramps) A.paint([0.05, 0.05, 0.052]).turn([[0.0279, under(2.9)], [0.0266, under(2.9)]], { from: (a + 0.4) * RAD, to: (b - F.thin) * RAD, seg: 12 });
      A.paint([0.8, 0.8, 0.81]).turn([[0.0203, under(q + 0.01)], [F.step / 1000, under(q + 0.01), 0.00016], [F.step / 1000, under(F.low + 0.05)]], { seg: 76, step: 90 }).turn([[0.0202, under(F.low)], [0.0165, under(F.low)]], { seg: 60 });
      const [hx, hy] = F.holes[1], hr = Math.hypot(hx, hy), ha = Math.atan2(hy, hx) / RAD, f = Math.acos((F.inner ** 2 - hr * hr - F.hole ** 2) / (2 * hr * F.hole)) / RAD, wing = Math.asin(F.hole * Math.sin(f * RAD) / F.inner) / RAD, P1 = 20.07, bite = Array.from({ length: 9 }, (_, k) => { const a = (ha - f - (k + 1) * (360 - 2 * f) / 10) * RAD; return [(hx + F.hole * Math.cos(a)) / 1000, (hy + F.hole * Math.sin(a)) / 1000, 0]; });
      const border = F.lows.flatMap(([a, b], i) => [...(i ? bow(F.inner, a, b, 0.1) : [...bow(F.inner, a, ha - wing, 0.1, 0.15), ...bite, ...bow(F.inner, ha + wing, b, 0.15, 0.1)]), ...bow(P1, b, i < 2 ? F.lows[i + 1][0] : F.lows[0][0] + 360, 0.4)]).reverse(), plate = closed(border, 45), byHole = (p, d = 0.02) => Math.hypot(p.x * 1000 - hx, p.y * 1000 - hy) < F.hole + d, step = (p) => (byHole(p, 0.7) ? 0.0001 : Math.hypot(p.x - PINS[9][0] / 1000, p.y - PINS[9][1] / 1000) < 0.005 ? 0.00014 : 0.0003);
      const [p5, p6] = [PINS[5], PINS[6]], sa = Math.atan2(p6[1] - p5[1], p6[0] - p5[0]) / RAD, wells = [...PINS.filter((_, i) => i !== 5 && i !== 6).map(([x, y]) => closed(disc(x, y, F.well), 40)), closed([...disc(p6[0], p6[1], F.well, 10, sa - 90, sa + 90), ...disc(p5[0], p5[1], F.well, 10, sa + 90, sa + 270)], 40), closed(disc(...F.holes[0], F.hole), 40)], fine = (t) => (Math.max(...t.map((q) => Math.hypot(q.x, q.y))) > 0.0164 ? 0.00008 : 0.00026);
      A.paint([0.92, 0.92, 0.93]).flat(THREE, grow(plate, step), wells.map((t) => grow(t, fine(t))), under(F.plate)).lip(plate, step, 0.0006, 2, under(F.plate), (p) => (byHole(p) ? 0.03 : 0.4), (p) => (byHole(p) ? 0.2 : 1));
      for (const t of wells) A.lip(t, fine(t), 0.0024, 2, under(F.plate), 0.02, 0.6); A.paint([0.012, 0.012, 0.013]); for (const t of wells) A.face(t, 0, under(F.plate + 2.3)); A.face(closed(disc(hx, hy, F.hole - 0.01), 40), 0, under(F.low - 0.02)).paint(ONE); }
    /* the three bright ramps of the face, flat on top */
    for (const [a, b] of FACE.ramps) {
      const [r0, r1] = FACE.ramp, top = 0.2, m = b - FACE.thin, low = () => 2.8, t = closed([...bow(r1, a, m, 0.5, 0), ...bow(r1, m, b, 0, 0.5).slice(1), ...bow(r0, b, m, 0.5, 0), ...bow(r0, m, a, 0, 0.5).slice(1)].reverse(), 45).flatMap((q) => { const d = a + ((ang(q) - a) % 360 + 360.5) % 360 - 0.5, outer = Math.hypot(q.x, q.y) > 0.0235; q.d = (d > m ? low(d) : FACE.floor) - top; if (Math.abs(d - m) > 1e-3) return [q]; const thin = { ...q, d: low(m) - top }, full = { ...q, d: FACE.floor - top }; return outer ? [thin, full] : [full, thin]; });
      B.paint(ONE).flat(THREE, grow(t, 0.00038), [], under(top)).lip(t, 0.00038, (q) => q.d / 1000, 3, under(top), (q) => (q.d > 3 ? 0.55 : 0.75), 0.95);
      const n = 9, first = B.size; B.paint([0.1, 0.1, 0.1]); for (let i = 0; i <= n; i++) { const d = mix(m, b - 0.3, i / n), z = under(low(d)); for (const r of [r0 + 0.02, r1 - 0.02]) { const p = at(r, d); B.v(p[0], p[1], z, 0, 0, -1, r, d); } if (i) { const k = first + i * 2 - 2; B.i.push(k, k + 2, k + 3, k, k + 3, k + 1); } }
      const w = B.size, c = -Math.sin(m * RAD), s = Math.cos(m * RAD); for (const r of [r0, r1]) for (const z of [low(m), FACE.floor]) { const p = at(r, m); B.v(p[0], p[1], under(z), c, s, 0, r, z); } B.i.push(w, w + 2, w + 1, w + 1, w + 2, w + 3);
    }
    /* ten gold contacts, three gold studs with round heads, four low screws */
    S.paint(K.gold); for (const [x, y] of PINS) { const f = S.size; S.at(move(x / 1000, y / 1000, 0)).turn([[0.00062, under(6.9)], [0.00062, under(5.55)], [0.00062, under(5.05), 0.0003], [0, under(5.05)]], { seg: 12, step: 30 }); shade(S, f, (a, b, z) => (z < under(6) ? 0.02 : z < under(5.5) ? 0.4 : 1)); }
    FACE.studs.forEach((a, i) => { const p = at(i < 2 ? FACE.at : 32.2, a), top = i < 2 ? TB + 0.0024 : TB - 0.0002, L = [[1.75, 1], [1.72, 0.72], [1.62, 0.47], [1.42, 0.27], [1.1, 0.12], [0.65, 0.035], [0, 0]].map(([r, d]) => [r / 1000, top - d / 1000]); S.at(move(p[0], p[1], 0)).turn([[0.00175, under(i < 2 ? 1.3 : 1.7)], ...L], { seg: 22 }); A.paint([0.05, 0.05, 0.052]).at(move(p[0], p[1], 0)).turn([[0.00205, under(i < 2 ? 1.18 : 1.58)], [0.0016, under(i < 2 ? 1.18 : 1.58)]], { seg: 16 }).at().paint(ONE); });
    for (const a of FACE.screws) { const p = at(32.1, a); S.paint(K.steel).at(turnZ(a * 7, p[0], p[1], under(2.65))).bolt(0.00235, 0.0018, dim(K.steel, 0.45), 0.32, 24, [[2.35, 0], [2.35, 1.2], [2.31, 1.42], [2.2, 1.58], [2.02, 1.68], [1.7, 1.745], [1, 1.8]].map(([r, z]) => [r / 1000, z / 1000])); } S.at();
    D.paint(K.line).at().stamp(rect(0.0012, 0.0036, 0.0003, 30, 0.0006), cyl(R, INDEX * RAD, 0.0277));
    D.at();
    const dark = M.anodized.with({ color: 0x686b71, roughness: 0.38, metalness: 1, vertexColors: true, A: [0, 0.24, 0, 0], C: [0.02] }), satin = M.ramp.with({ color: 0xffffff, roughness: 0.34, metalness: 0.9, vertexColors: true }), fine = M.gold.with({ ...W, roughness: 0.2, A: [0.010, 0.04, 0.30, 0.5] }); dark.name = 'baseHousing'; satin.name = 'baseRamps'; fine.name = 'baseSmallParts';
    /* the print shines a little in its own colour, so that the name can be read where no lamp reaches it. It has no gloss: the blue of the X stays blue under every lamp */
    const print = coat.with(W), own = print.onBeforeCompile, key = print.customProgramCacheKey() + ' print', lit = function (s, r) { if (own) own.call(this, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * 0.14;'); }; lit.toString = () => key; print.onBeforeCompile = lit; print.customProgramCacheKey = () => key; print.name = 'toolCoat'; print.specularIntensity = 0; print.envMapIntensity = 0;
    return { A: A.geo(THREE, true), S: S.geo(THREE, true), D: D.geo(THREE, true), B: B.geo(THREE, true), H: H.geo(THREE, true), C: C.geo(THREE, true), plug, dark, satin, fine, print };
  }
  function base(side) {
    const b = once || (once = makeBase()), name = side || ['right', 'left'][Object.keys(bases).length] || 'base' + Object.keys(bases).length, g = G('base'), t = new THREE.Group(), wall = G('wall'); t.rotation.z = PI / 2; g.add(t); b.C.userData.plug = b.plug;
    wall.add(cast(new THREE.Mesh(b.H, b.dark)), cast(new THREE.Mesh(b.C, b.print))); t.add(cast(new THREE.Mesh(b.A, b.dark)), cast(new THREE.Mesh(b.S, b.fine)), cast(new THREE.Mesh(b.D, coat)), cast(new THREE.Mesh(b.B, b.satin)), wall);
    bases[name] = { group: g, wall }; return g;
  }

  /* ================================================================ the state, see the top of this file */
  function set(name, s) {
    if (name === 'base') { for (const k of Object.keys(bases)) set(k, s); return; }
    const q = state[name] || (state[name] = {}); if (s.grip !== undefined) q.open = undefined; for (const k in s) if (s[k] !== undefined) q[k] = s[k];
    if (bases[name]) bases[name].wall.rotation.z = ((q.turn ?? NAME.at[0]) - NAME.at[0]) * RAD; else if (act[name]) act[name](q);
  }
  set('torch', { on: 0 }); set('driver', { angle: 0 }); set('iron', { hot: 0 }); set('knife', { phase: 0, stroke: 1 }); set('glue', { hot: 0, feed: 0 }); set('soft', { open: 0.0205 }); set('pipette', { plunger: 0, liquid: 0 });
  return { tools: T, base, set, gripFor, bases, face: Object.fromEntries(Object.keys(FACE).map((k) => [k, face ? FACE[k] : 0])) };
}
