/* Shapes and surfaces for the pictures of the design guide. Everything here is drawn in millimetres; a scene is scaled to metres once, at its root.
   The surfaces and the small shapes come from the kit of the shop's models (gripper.mjs), so that printed plastic, paint and metal look the same. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, crease, buildModule, buildBase } from '/stage/geo.mjs';
import { printed, coated, milled, plain, picture, print, mesh, loft, wire, aim, dice, soft, poly, outline, hole, arc, plate, front, screw as capScrew, wrapped, sticker } from '../gripper.mjs';

export { THREE, lathe, can, crease, buildModule, buildBase, printed, coated, milled, plain, picture, print, mesh, loft, wire, aim, dice, soft, poly, outline, hole, arc, plate, front, capScrew, wrapped, sticker };
export const PI = Math.PI, RAD = PI / 180, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export const group = (...list) => { const g = new THREE.Group(); list.forEach((o) => o && g.add(o)); return g; };

/* ---------- small solids ---------- */
/* a round bar along z */
export const cyl = (r, z0, z1, f = 0.3, seg = 40) => lathe(can(r, z0, z1, Math.min(f, r * 0.9, (z1 - z0) * 0.45), 3), seg);
/* a tube along z */
export const pipe = (r0, r1, z0, z1, seg = 40, f = 0.15) => lathe([[r0, z0], [r1 - f, z0], [r1, z0 + f], [r1, z1 - f], [r1 - f, z1], [r0, z1], [r0, z0]], seg);
/* a block with rounded upright edges: w along x, d along y, from z0 to z1, centred */
export const brick = (w, d, z0, z1, r = 0.4, e = 0.2) => plate(outline(w, d, r), z0, z1, Math.min(e, (z1 - z0) * 0.45), 5, 2);
/* an outline drawn with x along the tool and y up, made `x0` to `x1` thick to the far side: the way a part lies in an open shell */
export const side = (shape, x0, x1, e = 0.3, curve = 10, steps = 2) => plate(shape, x0, x1, e, curve, steps).rotateY(-PI / 2);
export const hexagon = (R, s = new THREE.Shape()) => { for (let k = 0; k < 6; k++) { const a = k * PI / 3; s[k ? 'lineTo' : 'moveTo'](R * Math.cos(a), R * Math.sin(a)); } s.closePath(); return s; };
/* part of a solid of revolution about z, from angle a0 to a1 */
export function turned(profile, a0, a1, seg = 48) {
  const P = [], I = [], n = profile.length;
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), s = Math.sin(a); for (const [r, z] of profile) P.push(r * c, r * s, z); }
  for (let i = 0; i < seg; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + n; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}
/* a flat face of any outline, put into space by map(x, y) -> [x, y, z] */
export function face(shape, map, curve = 12) {
  const s = new THREE.ShapeGeometry(shape, curve).toNonIndexed(), p = s.attributes.position, P = [];
  for (let i = 0; i < p.count; i++) P.push(...map(p.getX(i), p.getY(i)));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
}
/* a spring along z */
export function helix(r, w, z0, z1, turns) {
  class H extends THREE.Curve { getPoint(t, v = new THREE.Vector3()) { const a = t * turns * 2 * PI; return v.set(r * Math.cos(a), r * Math.sin(a), z0 + (z1 - z0) * t); } }
  return new THREE.TubeGeometry(new H(), Math.round(turns * 28), w, 8, false);
}
export const cable = (pts, r, mat, n = 0) => mesh(wire(pts, r, n || Math.max(24, pts.length * 14), 10), mat, { deg: 60 });
/* turn a part so that its own x, y and z point along the three given directions */
export function basis(o, ex, ey, ez, at) { o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(...ex), V3(...ey), V3(...ez))); if (at) o.position.set(...at); return o; }
/* a point of a part, in the frame the part was placed in */
export const where = (o, p) => { o.updateMatrix(); return V3(...p).applyMatrix4(o.matrix).toArray(); };
/* figures printed along a round part: draw(c, w, h) with x along the axis */
export function ink(w, h, draw, o = {}) {
  return print(h, w, (c) => { c.clearRect(0, 0, h, w); c.translate(0, w); c.rotate(-PI / 2); draw(c, w, h); }, { clear: true, ...o });
}

/* ---------- skins: a surface over a region of a plane, as a moulded shell half needs it ---------- */
/* distance to an outline, positive inside. pts: [[a, b], ...] */
export function region(pts) {
  const n = pts.length, X = Float64Array.from(pts, (p) => p[0]), Y = Float64Array.from(pts, (p) => p[1]);
  return (a, b) => {
    let d = Infinity, c = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ex = X[i] - X[j], ey = Y[i] - Y[j], t = Math.max(0, Math.min(1, ((a - X[j]) * ex + (b - Y[j]) * ey) / (ex * ex + ey * ey || 1))), dx = a - X[j] - ex * t, dy = b - Y[j] - ey * t, q = dx * dx + dy * dy;
      if (q < d) d = q;
      if ((Y[j] > b) !== (Y[i] > b) && a < ex * (b - Y[j]) / ey + X[j]) c = !c;
    }
    return (c ? 1 : -1) * Math.sqrt(d);
  };
}
export const points = (shape, n = 10) => shape.getPoints(n).map((p) => [p.x, p.y]);
/* a function stored on a grid and read between its points */
export function field(fn, [a0, b0, a1, b1], step) {
  const nx = Math.ceil((a1 - a0) / step), ny = Math.ceil((b1 - b0) / step), W = nx + 1, D = new Float32Array(W * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) D[j * W + i] = fn(a0 + i * step, b0 + j * step);
  return (a, b) => { const x = Math.min(nx - 1e-4, Math.max(0, (a - a0) / step)), y = Math.min(ny - 1e-4, Math.max(0, (b - b0) / step)), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * W + i; return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + W] * (1 - u) + D[k + W + 1] * u) * v; };
}
/* the surface h(a, b) where f(a, b) > 0, with a clean edge where f is zero. to(a, b, h) puts it into space; uv(a, b) is optional */
export function skin(f, h, [a0, b0, a1, b1], step, to, uv) {
  const nx = Math.ceil((a1 - a0) / step), ny = Math.ceil((b1 - b0) / step), W = nx + 1, F = new Float32Array(W * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) F[j * W + i] = f(a0 + i * step, b0 + j * step);
  const P = [], U = [], I = [], seen = new Map(), C = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const vert = (key, a, b) => { let k = seen.get(key); if (k === undefined) { k = P.length / 3; seen.set(key, k); const p = to(a, b, h(a, b)); P.push(p[0], p[1], p[2]); if (uv) U.push(...uv(a, b)); else U.push(a / 30, b / 30); } return k; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [];
    for (let k = 0; k < 4; k++) {
      const i0 = i + C[k][0], j0 = j + C[k][1], i1 = i + C[(k + 1) % 4][0], j1 = j + C[(k + 1) % 4][1], A = j0 * W + i0, B = j1 * W + i1, fa = F[A], fb = F[B];
      if (fa > 0) q.push(vert(A, a0 + i0 * step, b0 + j0 * step));
      if ((fa > 0) !== (fb > 0)) { const t = fa / (fa - fb); q.push(vert(-(Math.min(A, B) * 2 + (j0 === j1 ? 0 : 1)) - 1, a0 + (i0 + (i1 - i0) * t) * step, b0 + (j0 + (j1 - j0) * t) * step)); }
    }
    for (let k = 1; k + 1 < q.length; k++) I.push(q[0], q[k], q[k + 1]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/* a wall across a shell half: along the line p0 - p1 in the plane, tk thick, from top(a, b) down to bottom(a, b), both as depths under the open face */
export function wall(p0, p1, tk, top, bottom, to, n = 64) {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / L, uy = (p1[1] - p0[1]) / L, nx = -uy * tk / 2, ny = ux * tk / 2, T = [], cols = [];
  for (let i = 0; i <= n; i++) { const a = p0[0] + ux * L * i / n, b = p0[1] + uy * L * i / n, u = bottom(a, b), t = Math.min(top(a, b), u); cols.push({ a, b, t, u, live: u > t + 0.05 }); }
  const P = (c, s, d) => to(c.a + s * nx, c.b + s * ny, d), quad = (A, B, C, D) => T.push(...A, ...B, ...C, ...A, ...C, ...D);
  for (let i = 0; i < n; i++) {
    const c = cols[i], d = cols[i + 1]; if (!c.live && !d.live) continue;
    for (const s of [-1, 1]) quad(P(c, s, c.t), P(d, s, d.t), P(d, s, d.u), P(c, s, c.u));
    quad(P(c, -1, c.t), P(d, -1, d.t), P(d, 1, d.t), P(c, 1, c.t));
    if (i === 0 || !cols[i - 1].live) quad(P(c, -1, c.t), P(c, 1, c.t), P(c, 1, c.u), P(c, -1, c.u));
    if (i === n - 1 || !cols[i + 2].live) quad(P(d, -1, d.t), P(d, 1, d.t), P(d, 1, d.u), P(d, -1, d.u));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); return g;
}

/* ---------- what things are made of. One set for all pictures, so that the same part looks the same from step to step ---------- */
let all = null;
export function stuff() {
  if (all) return all;
  const wireMat = (c) => plain(c, 0.42);
  all = {
    shell: coated(0x16788c, { roughness: 0.42, grain: 80, deep: 0.22, uneven: 0.05, tile: 30 }),          /* the bought tool */
    rubber: coated(0x17181b, { roughness: 0.86, grain: 110, deep: 0.9, tile: 12 }),
    char: coated(0x2c2f34, { roughness: 0.52, grain: 90, deep: 0.3, tile: 20 }),
    body: printed(0xff6410, { tile: 18, seed: 7 }),                                                        /* everything the designer makes */
    cut: plain(0xffa468, 0.75),
    can: milled(0xc9cdd2, { roughness: 0.3, metalness: 0.92, tile: 30, deep: 0.1 }),
    plated: plain(0xc6cacf, 0.34, 0.9), steel: plain(0xd8dce0, 0.24, 1), bitSteel: plain(0x8c9197, 0.34, 0.92), magnet: plain(0x3b3e43, 0.4, 0.8), oxide: plain(0x34363a, 0.4, 0.85),
    brass: plain(0xcaa44c, 0.3, 1), bronze: plain(0xb98a4a, 0.35, 0.9), nickel: plain(0xd2d5d8, 0.36, 0.9), solder: plain(0xd3d7dc, 0.28, 0.9), copper: plain(0xc77b4a, 0.35, 1),
    nylon: coated(0xe8e3d3, { roughness: 0.55, grain: 60, deep: 0.2, uneven: 0.05, tile: 20 }),
    black: coated(0x1d1e21, { roughness: 0.5, grain: 70, deep: 0.3, tile: 20 }),
    hole: plain(0x050506, 0.9), white: plain(0xf1f2f0, 0.5), red: plain(0xd0281e, 0.45), led: plain(0xf4f7fa, 0.12),
    cell: plain(0x2b62c4, 0.3), pcb: plain(0x1d6b3d, 0.42), pcbBlue: plain(0x1b4fa8, 0.4), pcbBlack: plain(0x15171a, 0.4), chip: plain(0x1a1b1d, 0.55),
    wRed: wireMat(0xd2261c), wBlack: wireMat(0x18191b), wYellow: wireMat(0xf0c419), wBlue: wireMat(0x2a6fd6), wWhite: wireMat(0xeeeeea), wGreen: wireMat(0x2c9a4b),
    panel: coated(0xe9ebee, { roughness: 0.5, grain: 70, deep: 0.25, tile: 30 }), case: coated(0x3a3e45, { roughness: 0.55, grain: 70, deep: 0.35, tile: 30 })
  };
  return all;
}
