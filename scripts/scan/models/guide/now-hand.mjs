/* The hand that holds the screwdriver: a right hand in a work glove, the wrist and the sleeve of a jacket.
   Everything is worked out in the frame of the tool: millimetres, z along the barrel from its rear end to the bit, the grip towards -y,
   the viewer on the side -x. The hand is one smooth body, described by its distance (negative inside) and turned into a mesh.
   The palm lies on the near side and on the back of the grip, the fingers go round its front to the far side, the thumb round its back. */
import { THREE, coated, loft, mesh, PI, RAD } from './kit.mjs';
import { relief, tint } from '../gripper.mjs';
import { out } from './shell.mjs';

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], long = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / long(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/* the smaller of two distances, with a fillet of about k between the bodies; and the larger */
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

/* ---------- the tool as a distance ---------- */
/* the housing is a dome of the height H over its outline, on both sides of the plane x = 0: out(z, y) of shell.mjs.
   Inside the outline that gives the distance to the edge; outside it is measured once, on a grid of 1 mm */
let HOUSING = null;
function housing() {
  if (HOUSING) return HOUSING;
  const Z0 = -90, Y0 = -165, W = 191, N = 201, edge = [], inside = (z, y) => out(z, y) > 0;
  const cut = (a, b) => { for (let i = 0; i < 10; i++) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (inside(m[0], m[1])) a = m; else b = m; } edge.push(a[0], a[1]); };
  for (let y = -130; y <= 26; y += 0.5) for (let z = -26; z <= 89; z += 0.5) {
    const q = inside(z, y);
    if (q !== inside(z + 0.5, y)) { if (q) cut([z, y], [z + 0.5, y]); else cut([z + 0.5, y], [z, y]); }
    if (q !== inside(z, y + 0.5)) { if (q) cut([z, y], [z, y + 0.5]); else cut([z, y + 0.5], [z, y]); }
  }
  const far = new Float32Array(W * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) {
    const z = Z0 + i, y = Y0 + j; if (inside(z, y)) continue;
    let d = 1e9; for (let k = 0; k < edge.length; k += 2) { const a = edge[k] - z, b = edge[k + 1] - y, q = a * a + b * b; if (q < d) d = q; }
    far[j * W + i] = Math.sqrt(d);
  }
  const away = (z, y) => { const a = Math.min(W - 1.001, Math.max(0, z - Z0)), b = Math.min(N - 1.001, Math.max(0, y - Y0)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * W + i; return (far[k] * (1 - u) + far[k + 1] * u) * (1 - v) + (far[k + W] * (1 - u) + far[k + W + 1] * u) * v; };
  /* the height of the dome in every row of the grip */
  const top = new Float32Array(201); for (let j = 0; j <= 200; j++) { let m = 0; for (let z = -24; z <= 60; z += 0.5) m = Math.max(m, out(z, -100 + j * 0.5)); top[j] = m; }
  const high = (y) => { const a = Math.min(199.999, Math.max(0, (y + 100) * 2)), j = Math.floor(a); return top[j] + (top[j + 1] - top[j]) * (a - j); };
  const box = (x, y, z, c, s, r) => { const a = Math.abs(x - c[0]) - s[0] + r, b = Math.abs(y - c[1]) - s[1] + r, e = Math.abs(z - c[2]) - s[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(e, 0)) + Math.min(Math.max(a, b, e), 0) - r; };
  const shell = (x, y, z) => { const o = out(z, y), H = high(y), e = o > 0 ? Math.sqrt(Math.max(0, H * H - o * o)) : H + away(z, y); return Math.hypot(e, x) - H; };
  /* with the trigger and the belt clip */
  HOUSING = (x, y, z) => Math.min(shell(x, y, z), box(x, y, z, [0, -38.1, 40], [6.5, 10.3, 5.7], 1.5), box(x, y, z, [-18.8, -84.2, 2.5], [2.9, 21.8, 5.5], 0.6));
  HOUSING.shell = shell;
  return HOUSING;
}

/* ---------- the pose ---------- */
const TILT = 12 * RAD;          /* the hand lies across the grip, turned this much: the wrist nearer to the butt */
const BEND = 32 * RAD;          /* and the wrist is bent to the side of the little finger: the forearm comes from above and from the left */
/* index, middle, ring and little finger. y: where the finger crosses the grip; at: where its knuckle stands, in degrees round the grip from the back;
   off: how far the four joints stand from the housing; len: the three bones; r: how thick the finger is at the four joints (with the glove) */
const FINGERS = [
  { y: -49, lean: 4, at: 84, off: [13.5, 10.6, 9.6, 7.6], len: [45, 26, 21], r: [10.4, 9.7, 8.9, 7.9] },          /* reaches up to the trigger */
  { y: -67.2, at: 100, off: [13.5, 13, 11.5, 8], len: [49, 30, 22], r: [10.6, 9.9, 9.1, 8] },
  { y: -87.5, at: 101, off: [13.5, 12.5, 11, 7.8], len: [45, 28, 22], r: [10.2, 9.5, 8.7, 7.7] },
  { y: -105, at: 98, off: [12.5, 11.5, 10, 7], len: [36, 21, 19], r: [9.2, 8.5, 7.8, 6.9] }
];
const WRIST = [31.5, 21];          /* half as wide and half as thick as the wrist is, with the glove */
const SLEEVE = 38;          /* the sleeve ends this far behind the wrist */
const EDGE = 3;          /* on the back of the fingers the coating begins this far after the knuckles */
function pose() {
  const sd = housing();
  const middle = (y) => { let a = 1e9, b = -1e9; for (let z = -24; z <= 60; z += 0.25) if (out(z, y) > 0) { a = Math.min(a, z); b = Math.max(b, z); } return (a + b) / 2; };
  /* a way round the grip in a plane across it: phi turns from `back` over `side`; the point stands rho away from the housing */
  const round = (O, back, side) => (phi, rho) => {
    const d = add(mul(back, Math.cos(phi)), side, Math.sin(phi)); let hi = 1, best = 0, most = -1e9;
    while (hi < 90) { const v = sd(...add(O, d, hi)); if (v >= rho) break; if (v > most) { most = v; best = hi; } hi++; }
    if (hi >= 90) return add(O, d, best);          /* under the barrel there is not that much room: the place with the most */
    let lo = hi - 1; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (sd(...add(O, d, m)) < rho) lo = m; else hi = m; }
    return add(O, d, lo);
  };
  /* the next joint: on that way, at the length of the bone from the last one */
  const reach = (Q, from, phi, rho, L) => { let b = phi; while (long(sub(Q(b, rho), from)) < L && b < phi + 4) b += 0.04; let a = b - 0.04; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (long(sub(Q(m, rho), from)) < L) a = m; else b = m; } return [Q(a, rho), a]; };
  const back = [0, -Math.sin(TILT), -Math.cos(TILT)], near = [-1, 0, 0], along = [0, -Math.cos(TILT), Math.sin(TILT)];
  const fingers = FINGERS.map((f) => {
    const lean = TILT + (f.lean || 0) * RAD, Q = round([0, f.y, middle(f.y)], [0, -Math.sin(lean), -Math.cos(lean)], near), J = [Q(f.at * RAD, f.off[0])]; let phi = f.at * RAD;
    for (let k = 0; k < 3; k++) { const [p, a] = reach(Q, J[k], phi, f.off[k + 1], f.len[k]); J.push(p); phi = a; }
    return { J, r: f.r, up: unit(sub(J[0], [0, f.y, middle(f.y)])) };
  });
  /* the wrist, and the frame of the forearm: A to the elbow, U to the side of the little finger, D out of the back of the hand */
  const W = [0, -92, -59], A = unit([0.12, -Math.sin(TILT + BEND), -Math.cos(TILT + BEND)]), U = unit(sub(along, mul(A, dot(along, A)))), D = cross(A, U);
  /* the thumb goes round the back of the grip to the far side and points forward */
  const Qt = round([0, -36, middle(-36)], [0, -0.17, -0.985], [1, 0, 0]), T = [Qt(28 * RAD, 13)]; let phi = 28 * RAD;
  for (const [rho, L] of [[10.8, 34], [8.2, 24]]) { const [p, a] = reach(Qt, T[T.length - 1], phi, rho, L); T.push(p); phi = a; }
  const root = add(add(add(W, U, -17), D, -9), A, -10), base = add(T[0], unit(sub(root, T[0])), 46);
  /* the web between thumb and index finger lies on the back of the grip, and under it the hollow of the palm: three bands round the back */
  const web = [-44, -58, -72].map((y, i) => { const Q = round([0, y, middle(y)], back, near), list = []; for (let a = -60 + 12 * i; a <= 112 - 14 * i; a += 14) list.push(Q(a * RAD, 6)); return list; });
  return { fingers, W, A, U, D, thumb: [base, ...T], web, along };
}

/* ---------- the body ---------- */
/* a round bar from a to b that is r1 thick at a and r2 at b, as a distance */
function cone(a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, s = Math.sign(rr) * rr * rr;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = px * bx + py * by + pz * bz, u = t - l2;
    const qx = px * l2 - bx * t, qy = py * l2 - by * t, qz = pz * l2 - bz * t, x2 = qx * qx + qy * qy + qz * qz, k = s * x2;
    if (Math.sign(u) * a2 * u * u * l2 > k) return Math.sqrt(x2 + u * u * l2) * il2 - r2;
    if (Math.sign(t) * a2 * t * t * l2 < k) return Math.sqrt(x2 + t * t * l2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + t * rr) * il2 - r1;
  };
}
const ball = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
function body(P) {
  const { fingers, W, A, U, D, thumb, web } = P, palm = [], skin = [], cords = [], digits = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const see = (p, r) => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - r); hi[k] = Math.max(hi[k], p[k] + r); } };
  const bar = (list, a, b, r1, r2) => { see(a, r1); see(b, r2); list.push(cone(a, b, r1, r2)); };
  /* the bones of the palm run from the wrist to the knuckles */
  fingers.forEach((f, i) => bar(palm, add(add(W, U, -17 + 11 * i), A, -24), f.J[0], 12, [11.6, 11.6, 11.2, 10][i]));
  bar(palm, add(add(add(W, U, 19), D, -7), A, -14), add(fingers[3].J[0], D, -2), 13.5, 9.6);          /* the edge of the hand under the little finger */
  see(thumb[0], 14.5); const mound = cone(thumb[0], thumb[1], 14.5, 11.4);          /* the ball of the thumb: it keeps a shape of its own */
  palm.push(ball(thumb[1], 12.5));          /* and its knuckle, where the web begins */
  /* the muscle between the thumb and the index finger fills the gap between their bones */
  { const k = add(add(W, U, -17), A, -24), j = fingers[0].J[0], mix = (a, b, t) => add(mul(a, 1 - t), b, t);
    bar(palm, mix(thumb[0], thumb[1], 0.5), mix(k, j, 0.45), 10.5, 10); bar(palm, thumb[1], mix(k, j, 0.78), 9, 9); }
  /* the sinews on the back of the hand: they show a little through the glove */
  fingers.forEach((f, i) => bar(cords, add(add(add(W, U, -10 + 6.5 * i), D, 12), A, -12), add(f.J[0], f.up, f.r[0] - 2.4), 2.8, 2.8));
  for (const band of web) for (let i = 0; i + 1 < band.length; i++) bar(skin, band[i], band[i + 1], 8.5, 8.5);
  /* the wrist: an oval bar, wider than thick, that gets narrower and ends inside the cuff. Its other end gets lost in the palm */
  const wrist = (x, y, z) => { const q = [x - W[0], y - W[1], z - W[2]], s = dot(q, A), n = (1 - 0.07 * step(4, 14, s)) * (1 - 0.45 * step(-6, -30, s)), a = WRIST[0] * n, b = WRIST[1] * n, u = dot(q, U) / a, v = dot(q, D) / b, k = Math.hypot(u, v); return Math.max(k < 1 ? (k - 1) * b : k * (k - 1) / Math.hypot(u / a, v / b), s - 14, -30 - s); };
  see(add(W, A, 14), WRIST[0] + 2); palm.push(wrist);
  fingers.forEach((f) => {
    const list = []; for (let k = 0; k < 3; k++) bar(list, f.J[k], f.J[k + 1], f.r[k], f.r[k + 1]);
    list.push(ball(add(f.J[0], f.up, 5.5), f.r[0] - 1.4), ball(add(f.J[1], unit(sub(f.J[1], add(f.J[0], sub(f.J[2], f.J[0]), 0.5))), 1), f.r[1] + 0.5));          /* the knuckles stand out */
    digits.push(list);
  });
  { const list = []; bar(list, thumb[1], thumb[2], 10.8, 9.8); bar(list, thumb[2], thumb[3], 9.6, 8.2); digits.push(list); }
  const sd = housing();
  const f = (x, y, z) => {
    let p = 1e9, w = 1e9; for (const c of palm) p = smin(p, c(x, y, z), 7); for (const c of skin) w = Math.min(w, c(x, y, z));
    let c = 1e9; for (const k of cords) c = Math.min(c, k(x, y, z));
    p = smin(smin(smin(p, c, 5), mound(x, y, z), 5), w, 9);
    let d = p; for (const list of digits) { let q = 1e9; for (const c of list) q = smin(q, c(x, y, z), 2.5); d = Math.min(d, smin(p, q, 4)); }
    /* where the wrist is bent the knit is pushed together: a few folds on the side of the little finger */
    const q = [x - W[0], y - W[1], z - W[2]], u = dot(q, U), t = dot(q, A) + 0.25 * u, on = step(-24, -16, t) * (1 - step(-2, 5, t)) * step(4, 16, u);
    if (on > 0) d -= 1.2 * on * (Math.abs(Math.sin(PI * t / 5)) - 0.55);
    /* the coating folds where a finger is bent: three creases across the outside of its first joint */
    for (const g of fingers) {
      const J = g.J, v = [x - J[1][0], y - J[1][1], z - J[1][2]]; if (long(v) > 17) continue;
      const t = unit(sub(J[2], J[0])), o = unit(sub(J[1], add(J[0], sub(J[2], J[0]), 0.5))), s = dot(v, t);
      d += 0.75 * step(8, 4.5, Math.abs(s)) * step(0, 5, dot(v, o)) * Math.max(0, Math.cos(2 * PI * s / 4.2)) ** 2;
    }
    return smax(d, 0.3 - sd(x, y, z), 1.2);          /* the hand lies on the tool, it does not go into it */
  };
  /* where the glove is knitted (positive) and where it is coated. The coating is on the side that touches things and on the fingers as far as the knuckles;
     it ends at the wrist */
  const row = fingers.map((g) => ({ at: dot(g.J[0], P.along), p: g.J[0], d: unit(sub(g.J[1], g.J[0])) })), td = unit(sub(thumb[2], thumb[1]));
  const knit = (x, y, z) => {
    const q = [x - W[0], y - W[1], z - W[2]], s = dot(q, A), c = y * P.along[1] + z * P.along[2];
    let i = 0; while (i < 2 && c > row[i + 1].at) i++;
    const t = Math.max(0, Math.min(1, (c - row[i].at) / (row[i + 1].at - row[i].at))), a = row[i], b = row[i + 1];
    let far = (x - a.p[0]) * a.d[0] + (y - a.p[1]) * a.d[1] + (z - a.p[2]) * a.d[2]; far += ((x - b.p[0]) * b.d[0] + (y - b.p[1]) * b.d[1] + (z - b.p[2]) * b.d[2] - far) * t;
    const on = step(2.5, 0.5, Math.min(digits[4][0](x, y, z), digits[4][1](x, y, z)));          /* on the thumb the coating begins at its own knuckle */
    if (on > 0) far += ((x - thumb[1][0]) * td[0] + (y - thumb[1][1]) * td[1] + (z - thumb[1][2]) * td[2] + 6 - far) * on;
    return Math.max(Math.min(sd.shell(x, y, z) - 5, dot(q, D) + 4 + 3 * Math.max(0, -s - 25), EDGE - far), s - 4);
  };
  return { f, knit, box: [...lo.map((v) => v - 8), ...hi.map((v) => v + 8)] };
}

/* ---------- from the distance to a mesh ---------- */
/* one corner in every cell of the grid that the surface passes, joined across every edge of the grid that the surface cuts */
function wrap(f, [x0, y0, z0, x1, y1, z1], h) {
  const K = 4, cx = Math.ceil((x1 - x0) / (h * K)), cy = Math.ceil((y1 - y0) / (h * K)), cz = Math.ceil((z1 - z0) / (h * K)), nx = cx * K + 1, ny = cy * K + 1, nz = cz * K + 1;
  const D = new Float32Array(nx * ny * nz).fill(NaN), at = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  const val = (i, j, k) => { const q = i + nx * (j + ny * k); let v = D[q]; if (v !== v) v = D[q] = f(x0 + i * h, y0 + j * h, z0 + k * h); return v; };
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8), live = [];
  const reachOf = K * h * 0.87 + 3;
  for (let c = 0; c < cz; c++) for (let b = 0; b < cy; b++) for (let a = 0; a < cx; a++) {
    if (Math.abs(f(x0 + (a + 0.5) * K * h, y0 + (b + 0.5) * K * h, z0 + (c + 0.5) * K * h)) > reachOf) continue;
    for (let k = c * K; k < c * K + K; k++) for (let j = b * K; j < b * K + K; j++) for (let i = a * K; i < a * K + K; i++) {
      let m = 0; for (let q = 0; q < 8; q++) { v[q] = val(i + C[q][0], j + C[q][1], k + C[q][2]); if (v[q] < 0) m |= 1 << q; }
      if (m === 0 || m === 255) continue;
      let n = 0, sx = 0, sy = 0, sz = 0;
      for (const [p, q] of E) { if ((v[p] < 0) === (v[q] < 0)) continue; const t = v[p] / (v[p] - v[q]); sx += C[p][0] + (C[q][0] - C[p][0]) * t; sy += C[p][1] + (C[q][1] - C[p][1]) * t; sz += C[p][2] + (C[q][2] - C[p][2]) * t; n++; }
      at[i + nx * (j + ny * k)] = P.length / 3; P.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h); live.push(i, j, k);
    }
  }
  const cell = (i, j, k) => (i < 0 || j < 0 || k < 0 ? -1 : at[i + nx * (j + ny * k)]);
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let q = 0; q < live.length; q += 3) {
    const i = live[q], j = live[q + 1], k = live[q + 2], o = val(i, j, k) < 0;
    if (o !== (val(i + 1, j, k) < 0)) quad(cell(i, j, k), cell(i, j - 1, k), cell(i, j - 1, k - 1), cell(i, j, k - 1), !o);
    if (o !== (val(i, j + 1, k) < 0)) quad(cell(i, j, k), cell(i, j, k - 1), cell(i - 1, j, k - 1), cell(i - 1, j, k), !o);
    if (o !== (val(i, j, k + 1) < 0)) quad(cell(i, j, k), cell(i - 1, j, k), cell(i - 1, j - 1, k), cell(i, j - 1, k), !o);
  }
  const Nn = new Float32Array(P.length), e = h * 0.5;
  for (let q = 0; q < P.length; q += 3) { const x = P[q], y = P[q + 1], z = P[q + 2], gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; Nn[q] = gx / l; Nn[q + 1] = gy / l; Nn[q + 2] = gz / l; }
  return { P, N: Nn, I };
}
/* cut the mesh along the line where g is zero: two geometries, each with the texture laid on from the side its faces look to */
function parts({ P, N, I }, g, tile, frame) {
  const G = new Float32Array(P.length / 3); for (let i = 0; i < G.length; i++) G[i] = g(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  const lists = [{ p: [], n: [], u: [] }, { p: [], n: [], u: [] }];
  const corner = (i) => ({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], g: G[i] });
  const between = (a, b) => { const t = a.g / (a.g - b.g); return { p: add(mul(a.p, 1 - t), b.p, t), n: unit(add(mul(a.n, 1 - t), b.n, t)), g: 0 }; };
  const put = (L, a, b, c) => {
    const m = cross(sub(b.p, a.p), sub(c.p, a.p)), ax = Math.abs(dot(m, frame[0])), ay = Math.abs(dot(m, frame[1])), az = Math.abs(dot(m, frame[2])), k = ax > ay && ax > az ? [2, 1] : ay > az ? [0, 2] : [0, 1];
    for (const q of [a, b, c]) { L.p.push(...q.p); L.n.push(...q.n); L.u.push(dot(q.p, frame[k[0]]) / tile, dot(q.p, frame[k[1]]) / tile); }
  };
  for (let q = 0; q < I.length; q += 3) {
    const t = [corner(I[q]), corner(I[q + 1]), corner(I[q + 2])], s = t.map((c) => c.g > 0), n = s[0] + s[1] + s[2];
    if (n === 3 || n === 0) { put(lists[n ? 0 : 1], t[0], t[1], t[2]); continue; }
    const k = s.findIndex((x) => x === (n === 1)), a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], ab = between(a, b), ac = between(a, c);
    put(lists[n === 1 ? 0 : 1], a, ab, ac); put(lists[n === 1 ? 1 : 0], ab, b, c); put(lists[n === 1 ? 1 : 0], ab, c, ac);
  }
  return lists.map((L) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(L.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(L.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(L.u, 2)); return geo; });
}

/* plain knitting: columns of small V, 16 by 16 stitches on a tile of 22 mm */
function knitted(color) {
  const N = 256, n = 16, H = new Float32Array(N * N), F = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / N * n) % 1, y = (j / N * n) % 1, h = Math.max(0, 1 - Math.abs(x - (0.27 + 0.2 * y)) / 0.2, 1 - Math.abs(x - (0.73 - 0.2 * y)) / 0.2);
    H[j * N + i] = h; F[j * N + i] = 0.86 + 0.14 * h;
  }
  return new THREE.MeshPhysicalMaterial({ map: tint(N, color, F), normalMap: relief(N, H, 0.8), roughness: 0.95, metalness: 0, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffffff) });
}

/* ---------- cuff and sleeve ---------- */
/* a tube round the forearm. rows: [s along the arm from the wrist, half width, half thickness]; wave(s, a): what is added to both, in parts of them */
function tube(P, rows, n, wave = () => 0) {
  const { W, A, U, D } = P;
  return loft(rows.map(([s, w, t]) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, k = 1 + wave(s, a), p = add(add(add(W, A, s), U, w * k * Math.cos(a)), D, t * k * Math.sin(a)); return new THREE.Vector3(p[0], p[1], p[2]); })));
}

export function byHand(s, tool) {
  const P = pose(), B = body(P), g = new THREE.Group();
  /* natural cotton, so that the hand does not look like a part of a machine */
  const knit = knitted(0xf3eee2), yarn = coated(0xf3eee2, { roughness: 0.95, grain: 120, deep: 1.1, uneven: 0.06, tile: 16, seed: 31 });
  const dip = coated(0x4a4e55, { roughness: 0.62, grain: 90, deep: 0.5, uneven: 0.08, tile: 14, seed: 33 });
  const cloth = coated(0x414f6b, { roughness: 0.92, grain: 150, deep: 1.5, uneven: 0.1, tile: 9 }), thread = coated(0x77839c, { roughness: 0.8, grain: 60, deep: 0.3, tile: 6 });
  /* the stitches run along the hand: from the wrist to the knuckles */
  const to = unit(sub(P.fingers[1].J[0], P.W)), out3 = unit(cross(to, P.along)), frame = [P.along, cross(out3, P.along), out3];
  const [a, b] = parts(wrap(B.f, B.box, 0.8), B.knit, 22, frame);
  g.add(new THREE.Mesh(a, knit), new THREE.Mesh(b, dip));
  /* the knitted cuff of the glove: ribs along the arm */
  const ribs = (q, t) => 0.012 * Math.sin(66 * t);
  g.add(mesh(tube(P, [[8, 28, 18], [8.2, 30.2, 20.2], [24, 29.6, 19.9], [45, 30.5, 20.6], [100, 32, 22]], 528, ribs), yarn, { deg: 60 }));
  /* the sleeve of the jacket: a hem that is turned in and sewn with two rows of stitches, then cloth that gets wider and lies in folds.
     The folds are round on top and sharp in the valley between them; the hem waves a little */
  const E = SLEEVE, on = (q) => step(E + 30, E + 85, q), ridge = (u) => Math.abs(Math.sin(u)) ** 0.75;
  const folds = (q, t) => 0.012 * Math.sin(2 * t + 0.8) + 0.008 * Math.sin(5 * t + 2) + on(q) * (0.1 * (ridge(0.052 * q + 0.9 * Math.cos(t - 0.4) + 0.35 * Math.sin(2 * t)) - 0.62) + 0.045 * (ridge(0.083 * q - 1.3 * Math.cos(t + 0.9)) - 0.62));
  const rows = [[70, 37, 29], [6, 37.5, 29.5], [2, 38.6, 30.6], [0.4, 40.2, 32.2], [0, 41.6, 33.6], [0.5, 43, 35], [2.2, 44, 36], [5, 44.3, 36.3], [9, 44.4, 36.4], [10, 43.9, 35.9], [11, 44.4, 36.4], [30, 45.2, 37.2]].map((r) => [E + r[0], r[1], r[2]]);
  for (let q = E + 34; q <= 470; q += 2.5) { const k = 17 * step(E + 30, E + 260, q); rows.push([q, 45.4 + k, 37.4 + k]); }
  g.add(mesh(tube(P, rows, 288, folds), cloth, { deg: 50 }));
  for (const q of [E + 5.6, E + 8.4]) {
    const n = 74, at = (t) => { const k = 1 + folds(q, t); return add(add(add(P.W, P.A, q), P.U, 44.5 * k * Math.cos(t)), P.D, 36.5 * k * Math.sin(t)); };
    for (let i = 0; i < n; i++) {
      const t = i / n * 2 * PI, a = at(t), b = at(t + 0.055), m = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, long(sub(b, a)), 8), thread);
      m.position.set(...mul(add(a, b), 0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...unit(sub(b, a)))); g.add(m);
    }
  }
  g.position.copy(tool.position); g.quaternion.copy(tool.quaternion);
  s.put(g);
}
