/* The camera, worked out from the sheet of A4 alone.
   World: millimetres, y up, the sheet in the plane y = 0 with its middle at the origin, its long side along x.
   Camera: x to the right, y down, z forward.  X_camera = R X_world + t.
   Pixel: u = cx + f x/z (1 + k1 r2), v = cy + f y/z (1 + k1 r2), r2 = (x/z)^2 + (y/z)^2. Pixel centres at whole numbers. */

export const SHEET = [297, 210];
/* the four corners in the order in which a camera above the sheet sees them go round clockwise */
export const CORNERS = [[-148.5, -105], [148.5, -105], [148.5, 105], [-148.5, 105]];

/* ---------- small linear algebra ---------- */
export function solve(A, b, n) {                       /* A: n x n row by row, overwritten. Returns x or null */
  for (let c = 0; c < n; c++) {
    let p = c, best = Math.abs(A[c * n + c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > best) { best = v; p = r; } }
    if (best < 1e-14) return null;
    if (p !== c) { for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
    const d = A[c * n + c];
    for (let r = c + 1; r < n; r++) {
      const m = A[r * n + c] / d; if (!m) continue;
      for (let k = c; k < n; k++) A[r * n + k] -= m * A[c * n + k];
      b[r] -= m * b[c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k]; x[r] = s / A[r * n + r]; }
  return x;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);

/* the map from the plane of the sheet (mm) to the picture (pixels from the middle), from four points */
export function homography(plane, pixels) {
  const A = new Float64Array(64), b = new Float64Array(8), S = 100, P = 1000;
  for (let i = 0; i < 4; i++) {
    const x = plane[i][0] / S, y = plane[i][1] / S, u = pixels[i][0] / P, v = pixels[i][1] / P, r = i * 16;
    A[r] = x; A[r + 1] = y; A[r + 2] = 1; A[r + 6] = -u * x; A[r + 7] = -u * y; b[i * 2] = u;
    A[r + 8 + 3] = x; A[r + 8 + 4] = y; A[r + 8 + 5] = 1; A[r + 8 + 6] = -v * x; A[r + 8 + 7] = -v * y; b[i * 2 + 1] = v;
  }
  const h = solve(A, b, 8);
  if (!h) return null;
  return [h[0] * P / S, h[1] * P / S, h[2] * P, h[3] * P / S, h[4] * P / S, h[5] * P, h[6] / S, h[7] / S, 1];
}

/* how badly the two edges of the sheet fail to be square and in the ratio of A4 for a focal length f; 0 is perfect */
export function squareness(H, f) {
  const a = [H[0] / f, H[3] / f, H[6]], b = [H[1] / f, H[4] / f, H[7]], aa = dot(a, a), bb = dot(b, b), ab = dot(a, b);
  return ab * ab / (aa * bb) + ((aa - bb) / (aa + bb)) ** 2;
}
/* the focal length that fits a homography best, searched between lo and hi */
export function focalOf(H, lo, hi) {
  let best = lo, err = Infinity; const steps = 48, q = Math.pow(hi / lo, 1 / steps);
  for (let i = 0, f = lo; i <= steps; i++, f *= q) { const e = squareness(H, f); if (e < err) { err = e; best = f; } }
  let a = best / q, b = best * q; const g = 0.618034;
  for (let i = 0; i < 24; i++) { const c = b - g * (b - a), d = a + g * (b - a); if (squareness(H, c) < squareness(H, d)) b = d; else a = c; }
  const f = (a + b) / 2;
  return { f, error: squareness(H, f), edge: best === lo || f >= hi / q };
}

/* rotation and translation from a homography and a focal length */
export function poseOf(H, f) {
  let a = [H[0] / f, H[3] / f, H[6]], b = [H[1] / f, H[4] / f, H[7]], t = [H[2] / f, H[5] / f, H[8]];
  let s = 1 / Math.sqrt(norm(a) * norm(b)); if (t[2] < 0) s = -s;
  a = a.map((v) => v * s); b = b.map((v) => v * s); t = t.map((v) => v * s);
  /* nearest pair of unit vectors at right angles: turn the half sum and half difference */
  const la = norm(a), lb = norm(b), ua = a.map((v) => v / la), ub = b.map((v) => v / lb);
  const p = ua.map((v, i) => v + ub[i]), m = ua.map((v, i) => v - ub[i]), lp = norm(p), lm = norm(m), k = Math.SQRT1_2;
  const rx = p.map((v, i) => (v / lp + m[i] / lm) * k), rz = p.map((v, i) => (v / lp - m[i] / lm) * k), ry = cross(rz, rx);
  return { R: Float64Array.of(rx[0], ry[0], rz[0], rx[1], ry[1], rz[1], rx[2], ry[2], rz[2]), t: Float64Array.from(t) };
}

/* rotation by a small vector w, multiplied from the left onto R */
function turned(R, w) {
  const th = Math.hypot(w[0], w[1], w[2]);
  if (th < 1e-14) return Float64Array.from(R);
  const k = [w[0] / th, w[1] / th, w[2] / th], c = Math.cos(th), s = Math.sin(th), v = 1 - c;
  const E = [c + k[0] * k[0] * v, k[0] * k[1] * v - k[2] * s, k[0] * k[2] * v + k[1] * s, k[1] * k[0] * v + k[2] * s, c + k[1] * k[1] * v, k[1] * k[2] * v - k[0] * s, k[2] * k[0] * v - k[1] * s, k[2] * k[1] * v + k[0] * s, c + k[2] * k[2] * v];
  const out = new Float64Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[i * 3 + j] = E[i * 3] * R[j] + E[i * 3 + 1] * R[3 + j] + E[i * 3 + 2] * R[6 + j];
  return out;
}

export const centre = (R, t) => [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])];

/* a world point in the picture. Returns false behind the camera */
export function project(cam, X, Y, Z, out) {
  const R = cam.R, t = cam.t, z = R[6] * X + R[7] * Y + R[8] * Z + t[2];
  if (z <= 1e-6) return false;
  const x = (R[0] * X + R[1] * Y + R[2] * Z + t[0]) / z, y = (R[3] * X + R[4] * Y + R[5] * Z + t[1]) / z, d = 1 + cam.k1 * (x * x + y * y);
  out[0] = cam.cx + cam.f * x * d; out[1] = cam.cy + cam.f * y * d; out[2] = z;
  return true;
}
/* a pixel without the bend of the lens, as x/z and y/z */
export function straighten(cam, u, v, out) {
  const xd = (u - cam.cx) / cam.f, yd = (v - cam.cy) / cam.f; let x = xd, y = yd;
  if (cam.k1) for (let i = 0; i < 5; i++) { const d = 1 + cam.k1 * (x * x + y * y); x = xd / d; y = yd / d; }
  out[0] = x; out[1] = y;
}
/* where the ray through a pixel meets the plane y = h (mm). Returns false if it does not, in front of the camera */
export function onPlane(cam, u, v, h, out) {
  const s = [0, 0]; straighten(cam, u, v, s);
  const R = cam.R, dx = R[0] * s[0] + R[3] * s[1] + R[6], dy = R[1] * s[0] + R[4] * s[1] + R[7], dz = R[2] * s[0] + R[5] * s[1] + R[8];
  if (dy > -1e-9) return false;
  const k = (h - cam.C[1]) / dy; out[0] = cam.C[0] + k * dx; out[1] = cam.C[2] + k * dz;
  return true;
}

/* distances in pixels from the edge points that were measured to the edges of the sheet as this camera sees them.
   points: [u, v, side, ...] with side 0 to 3 from corner side to corner side + 1 */
export function misses(points, n, R, t, f, k1, cx, cy, out) {
  const L = new Float64Array(12);
  for (let s = 0; s < 4; s++) {
    const a = CORNERS[s], b = CORNERS[(s + 1) & 3];
    const az = R[6] * a[0] + R[8] * a[1] + t[2], bz = R[6] * b[0] + R[8] * b[1] + t[2];
    const ax = (R[0] * a[0] + R[2] * a[1] + t[0]) / az, ay = (R[3] * a[0] + R[5] * a[1] + t[1]) / az, bx = (R[0] * b[0] + R[2] * b[1] + t[0]) / bz, by = (R[3] * b[0] + R[5] * b[1] + t[1]) / bz;
    const nx = -(by - ay), ny = bx - ax, l = Math.hypot(nx, ny) || 1;
    L[s * 3] = nx / l; L[s * 3 + 1] = ny / l; L[s * 3 + 2] = -(nx * ax + ny * ay) / l;
  }
  for (let i = 0; i < n; i++) {
    const xd = (points[i * 3] - cx) / f, yd = (points[i * 3 + 1] - cy) / f, s = points[i * 3 + 2] * 3; let x = xd, y = yd;
    if (k1) for (let j = 0; j < 4; j++) { const d = 1 + k1 * (x * x + y * y); x = xd / d; y = yd / d; }
    out[i] = (L[s] * x + L[s + 1] * y + L[s + 2]) * f;
  }
}

/* All cameras at once: one focal length and one lens bend for the whole clip, one place and direction for every frame.
   views: [{ R, t, points: Float64Array of [u, v, side], n }]. Changes R and t in place. Returns { f, k1, rms, each: [rms per view] } */
export function adjust(views, f, k1, cx, cy, { focal = true, lens = true, rounds = 12 } = {}) {
  const free = [...(focal ? ['f'] : []), ...(lens ? ['k'] : [])], G = free.length, HUBER = 1.5, prior = 1 / (0.06 * 0.06), ik = free.indexOf('k');
  const most = views.reduce((m, v) => Math.max(m, v.n), 0), r0 = new Float64Array(most), r1 = new Float64Array(most), J = new Float64Array(most * (6 + G)), w = new Float64Array(most);
  const cost = (ff, kk) => { let s = 0; for (const v of views) { misses(v.points, v.n, v.R, v.t, ff, kk, cx, cy, r0); for (let i = 0; i < v.n; i++) { const a = Math.abs(r0[i]); s += a < HUBER ? a * a : HUBER * (2 * a - HUBER); } } return s + (lens ? kk * kk * prior : 0); };
  let lambda = 1e-3, now = cost(f, k1);
  for (let round = 0; round < rounds; round++) {
    const S = new Float64Array(G * G), g = new Float64Array(G), steps = [];
    for (const v of views) {
      const n = v.n, P = 6 + G;
      misses(v.points, n, v.R, v.t, f, k1, cx, cy, r0);
      for (let i = 0; i < n; i++) { const a = Math.abs(r0[i]); w[i] = a < HUBER ? 1 : HUBER / a; }
      for (let p = 0; p < P; p++) {
        let R = v.R, t = v.t, ff = f, kk = k1, h;
        if (p < 3) { h = 1e-6; const d = [0, 0, 0]; d[p] = h; R = turned(v.R, d); }
        else if (p < 6) { h = 1e-3; t = Float64Array.from(v.t); t[p - 3] += h; }
        else if (free[p - 6] === 'f') { h = f * 1e-6; ff = f + h; }
        else { h = 1e-6; kk = k1 + h; }
        misses(v.points, n, R, t, ff, kk, cx, cy, r1);
        for (let i = 0; i < n; i++) J[i * P + p] = (r1[i] - r0[i]) / h;
      }
      const A = new Float64Array(36), B = new Float64Array(6 * G), a = new Float64Array(6);
      for (let i = 0; i < n; i++) {
        const o = i * P, wi = w[i], ri = r0[i];
        for (let p = 0; p < 6; p++) { const jp = J[o + p] * wi; a[p] += jp * ri; for (let q = p; q < 6; q++) A[p * 6 + q] += jp * J[o + q]; for (let q = 0; q < G; q++) B[p * G + q] += jp * J[o + 6 + q]; }
        for (let p = 0; p < G; p++) { const jp = J[o + 6 + p] * wi; g[p] += jp * ri; for (let q = 0; q < G; q++) S[p * G + q] += jp * J[o + 6 + q]; }
      }
      for (let p = 0; p < 6; p++) { for (let q = 0; q < p; q++) A[p * 6 + q] = A[q * 6 + p]; A[p * 6 + p] *= 1 + lambda; A[p * 6 + p] += 1e-12; }
      /* A^-1 [a | B] */
      const cols = [];
      for (let q = -1; q < G; q++) { const rhs = new Float64Array(6); for (let p = 0; p < 6; p++) rhs[p] = q < 0 ? a[p] : B[p * G + q]; cols.push(solve(Float64Array.from(A), rhs, 6) || new Float64Array(6)); }
      for (let p = 0; p < G; p++) { for (let q = 0; q < G; q++) { let s = 0; for (let k = 0; k < 6; k++) s += B[k * G + p] * cols[q + 1][k]; S[p * G + q] -= s; } let s = 0; for (let k = 0; k < 6; k++) s += B[k * G + p] * cols[0][k]; g[p] -= s; }
      steps.push(cols);
    }
    if (lens) { S[ik * G + ik] += prior; g[ik] += k1 * prior; }
    for (let p = 0; p < G; p++) S[p * G + p] *= 1 + lambda;
    const dg = G ? solve(Float64Array.from(S), Float64Array.from(g).map((x) => -x), G) : new Float64Array(0);
    if (!dg) break;
    const nf = focal ? f + dg[0] : f, nk = lens ? k1 + dg[ik] : k1, old = views.map((v) => [v.R, v.t]);
    views.forEach((v, i) => {
      const c = steps[i], d = new Float64Array(6);
      for (let p = 0; p < 6; p++) { let s = c[0][p]; for (let q = 0; q < G; q++) s += c[q + 1][p] * dg[q]; d[p] = -s; }
      v.R = turned(v.R, [d[0], d[1], d[2]]); v.t = Float64Array.of(v.t[0] + d[3], v.t[1] + d[4], v.t[2] + d[5]);
    });
    const next = nf > 0 ? cost(nf, nk) : Infinity;
    if (next < now) { const gain = (now - next) / now; f = nf; k1 = nk; now = next; lambda = Math.max(1e-7, lambda / 4); if (gain < 1e-7) break; }
    else { views.forEach((v, i) => { v.R = old[i][0]; v.t = old[i][1]; }); lambda *= 8; if (lambda > 1e6) break; }
  }
  let sum = 0, count = 0; const each = [];
  for (const v of views) { misses(v.points, v.n, v.R, v.t, f, k1, cx, cy, r0); let s = 0; for (let i = 0; i < v.n; i++) s += r0[i] * r0[i]; each.push(Math.sqrt(s / Math.max(1, v.n))); sum += s; count += v.n; }
  return { f, k1, rms: Math.sqrt(sum / Math.max(1, count)), each };
}

/* one camera alone, with focal length and lens given: used for a frame that joins later */
export function settle(view, f, k1, cx, cy) { return adjust([view], f, k1, cx, cy, { focal: false, lens: false, rounds: 10 }); }

/* a finished camera for the rest of the program */
export function camera(R, t, f, k1, cx, cy, width, height) {
  const C = centre(R, t);
  return { R, t, f, k1, cx, cy, width, height, C, azimuth: Math.atan2(C[0], C[2]), elevation: Math.atan2(C[1], Math.hypot(C[0], C[2])), away: norm(C) };
}
