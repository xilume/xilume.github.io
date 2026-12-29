/* Where the camera was for every picture, from the sheet of A4 alone.
   1. the sheet in every picture by itself (sheet.mjs);
   2. one focal length for the whole clip;
   3. every camera fitted to the edges of the sheet as lines, with the points that do not belong (the tool across an edge, a shadow,
      the grain of the desk) left out;
   4. the two ways round of the sheet kept the same from picture to picture; pictures in which the sheet was taken a quarter turn
      round (that fits too when the tool hides one edge) found by the steady way the camera goes round, and taken out; pictures
      that do not fit their neighbours tried again from their neighbours, and pictures without a sheet filled in the same way;
   5. all cameras, the focal length and the bend of the lens settled together. */
import { sample } from './image.mjs';
import { findSheet } from './sheet.mjs';
import { CORNERS, homography, squareness, poseOf, centre, adjust, misses, camera } from './camera.mjs';

const N = 48;                                            /* places along one edge where it is measured */

/* The places where the picture gets brighter going into the sheet, near the four edges as the camera is thought to see them.
   Only rises whose bright side looks like paper count: bright enough (floor) and without much colour. That leaves out the joints
   of a wooden desk and the outline of a wooden or coloured tool that lies across an edge.
   P: the four corners in the picture. Returns [u, v, side, place, strength] five by five */
function rises(grey, data, w, h, P, reach, floor) {
  const out = [], seen = [0, 0, 0, 0], M = 2 * reach + 3, prof = new Float32Array(M), g = new Float32Array(M);
  for (let s = 0; s < 4; s++) {
    const a = P[s], b = P[(s + 1) & 3], c = P[(s + 2) & 3], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 8) continue;
    let nx = -dy / len, ny = dx / len;
    if ((c[0] - a[0]) * nx + (c[1] - a[1]) * ny < 0) { nx = -nx; ny = -ny; }
    for (let i = 0; i < N; i++) {
      const u = 0.04 + 0.92 * (i + 0.5) / N, x = a[0] + dx * u, y = a[1] + dy * u;
      if (x < 3 || y < 3 || x > w - 4 || y > h - 4) continue;
      seen[s]++;
      for (let o = 0; o < M; o++) { const px = x + (o - reach - 1) * nx, py = y + (o - reach - 1) * ny; prof[o] = px >= 0 && py >= 0 && px <= w - 1 && py <= h - 1 ? sample(grey, w, h, px, py) : -1; }
      let top = 0;
      for (let o = 1; o < M - 1; o++) { g[o] = prof[o - 1] < 0 || prof[o + 1] < 0 ? 0 : prof[o + 1] - prof[o - 1]; if (g[o] > top) top = g[o]; }
      g[0] = g[M - 1] = 0;
      const need = Math.max(5, 0.3 * top);
      for (let o = 1; o < M - 1; o++) {
        if (g[o] < need || g[o] < g[o - 1] || g[o] <= g[o + 1]) continue;
        let sw = 0, so = 0, hi = o;
        for (let k = o; k < M - 1 && k <= o + 4; k++) { if (g[k] < 0.4 * g[o]) break; sw += g[k]; so += g[k] * k; hi = k; }
        for (let k = o - 1; k > 0 && k >= o - 4; k--) { if (g[k] < 0.4 * g[o]) break; sw += g[k]; so += g[k] * k; }
        const at = Math.min(M - 1, hi + 3), inner = prof[at];
        if (inner >= 0 && inner < floor) continue;                  /* the bright side has to be as bright as paper */
        if (inner >= 0) {
          const q = (Math.round(y + (at - reach - 1) * ny) * w + Math.round(x + (at - reach - 1) * nx)) * 4, r = data[q], gg = data[q + 1], b = data[q + 2], most = Math.max(r, gg, b);
          if (most - Math.min(r, gg, b) > 0.24 * most) continue;     /* and as grey as paper */
        }
        const off = so / sw - reach - 1;
        out.push(x + off * nx, y + off * ny, s, i, g[o]);
      }
    }
  }
  return { list: out, seen };
}

const corners = (R, t, f, cx, cy) => {
  const P = [];
  for (const c of CORNERS) { const z = R[6] * c[0] + R[8] * c[1] + t[2]; if (z < 1) return null; P.push([cx + f * (R[0] * c[0] + R[2] * c[1] + t[0]) / z, cy + f * (R[3] * c[0] + R[5] * c[1] + t[1]) / z]); }
  return P;
};

/* One camera fitted to the edges in its picture. start: { R, t }. Returns null when the sheet is not where it was thought to be */
function fit(frame, w, h, start, f, k1, level, wide) {
  const grey = frame.grey, floor = level.desk + 0.5 * (level.paper - level.desk);
  const cx = (w - 1) / 2, cy = (h - 1) / 2, unit = Math.max(w, h) / 1280, view = { R: Float64Array.from(start.R), t: Float64Array.from(start.t), points: null, n: 0 };
  const steps = (wide ? [40, 16, 6, 3, 1.6] : [16, 6, 3, 1.6]).map((x) => x * unit);
  let stats = null;
  for (let round = 0; round <= steps.length; round++) {
    const last = round === steps.length, tol = last ? 1.6 * unit : steps[round], P = corners(view.R, view.t, f, cx, cy);
    if (!P) return null;
    const { list, seen } = rises(grey, frame.data, w, h, P, Math.ceil(tol) + 2, floor), m = list.length / 5;
    if (m < 16) return null;
    const pts = new Float64Array(m * 3), res = new Float64Array(m);
    for (let i = 0; i < m; i++) { pts[i * 3] = list[i * 5]; pts[i * 3 + 1] = list[i * 5 + 1]; pts[i * 3 + 2] = list[i * 5 + 2]; }
    misses(pts, m, view.R, view.t, f, k1, cx, cy, res);
    /* at every place the rise nearest to the edge, if it is near enough */
    const best = new Int32Array(4 * N).fill(-1);
    for (let i = 0; i < m; i++) { const key = list[i * 5 + 2] * N + list[i * 5 + 3], a = Math.abs(res[i]); if (a <= tol && (best[key] < 0 || a < Math.abs(res[best[key]]))) best[key] = i; }
    const keep = [], count = [0, 0, 0, 0]; let ss = 0;
    for (let key = 0; key < 4 * N; key++) { const i = best[key]; if (i < 0) continue; keep.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); count[(key / N) | 0]++; ss += res[i] * res[i]; }
    const n = keep.length / 3, sides = count.filter((c) => c >= 5).length;
    if (n < 16 || sides < 3) return null;
    view.points = Float64Array.from(keep); view.n = n;
    stats = { count, seen, rms: Math.sqrt(ss / n) };
    if (last) break;
    adjust([view], f, k1, cx, cy, { focal: false, lens: false, rounds: 8 });
  }
  /* is this a sheet? Three edges at least have to be there for a good part of their length */
  let good = 0, all = 0, got = 0;
  for (let s = 0; s < 4; s++) { all += stats.seen[s]; got += stats.count[s]; if (stats.count[s] >= 8 && stats.count[s] >= 0.3 * stats.seen[s]) good++; }
  if (good < 3 || got < 0.4 * all || stats.rms > 1.1 * unit) return null;
  /* An edge of the sheet cannot have open paper on both sides. That happens when the tool hides an edge and something straight on
     the sheet (the foot of the tool, the rim of its shadow) is taken for it. */
  const Q = corners(view.R, view.t, f, cx, cy); if (!Q) return null;
  for (let s = 0; s < 4; s++) {
    const a = Q[s], b = Q[(s + 1) & 3], c = Q[(s + 2) & 3], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 8) continue;
    let nx = -dy / len, ny = dx / len; if ((c[0] - a[0]) * nx + (c[1] - a[1]) * ny < 0) { nx = -nx; ny = -ny; }
    let open = 0, places = 0; const d = 6 * unit;
    for (let i = 0; i < N; i++) {
      const u = 0.04 + 0.92 * (i + 0.5) / N, x = a[0] + dx * u, y = a[1] + dy * u;
      if (x - d * Math.abs(nx) < 1 || y - d * Math.abs(ny) < 1 || x + d * Math.abs(nx) > w - 2 || y + d * Math.abs(ny) > h - 2) continue;
      places++;
      const inside = sample(grey, w, h, x + d * nx, y + d * ny), outside = sample(grey, w, h, x - d * nx, y - d * ny);
      if (inside >= level.desk + 0.8 * (level.paper - level.desk) && outside >= inside - 0.15 * (level.paper - level.desk)) open++;
    }
    if (open >= Math.max(6, 0.34 * places)) return null;
  }
  const C = centre(view.R, view.t);
  if (C[1] < 30) return null;
  return { R: view.R, t: view.t, points: view.points, n: view.n, rms: stats.rms, share: got / all, C };
}

/* ---------- rotations ---------- */
const mul = (A, B) => { const o = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o; };
const transposed = (A) => Float64Array.of(A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]);
function spin(w) {                                       /* rotation from a vector: its direction is the axis, its length the angle */
  const th = Math.hypot(w[0], w[1], w[2]); if (th < 1e-12) return Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
  const k = [w[0] / th, w[1] / th, w[2] / th], c = Math.cos(th), s = Math.sin(th), v = 1 - c;
  return Float64Array.of(c + k[0] * k[0] * v, k[0] * k[1] * v - k[2] * s, k[0] * k[2] * v + k[1] * s, k[1] * k[0] * v + k[2] * s, c + k[1] * k[1] * v, k[1] * k[2] * v - k[0] * s, k[2] * k[0] * v - k[1] * s, k[2] * k[1] * v + k[0] * s, c + k[2] * k[2] * v);
}
function unspin(R) {
  const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), th = Math.acos(c);
  if (th < 1e-9) return [0, 0, 0];
  const k = th / (2 * Math.sin(th));
  return [(R[7] - R[5]) * k, (R[2] - R[6]) * k, (R[3] - R[1]) * k];
}
/* a camera between two others (or beyond them): a at 0, b at 1 */
function between(a, b, u) {
  const w = unspin(mul(b.R, transposed(a.R))), R = mul(spin([w[0] * u, w[1] * u, w[2] * u]), a.R);
  const C = [a.C[0] + (b.C[0] - a.C[0]) * u, a.C[1] + (b.C[1] - a.C[1]) * u, a.C[2] + (b.C[2] - a.C[2]) * u];
  return { R, t: Float64Array.of(-(R[0] * C[0] + R[1] * C[1] + R[2] * C[2]), -(R[3] * C[0] + R[4] * C[1] + R[5] * C[2]), -(R[6] * C[0] + R[7] * C[1] + R[8] * C[2])) };
}
/* the same camera with the sheet named the other way round (half a turn about the middle of the sheet) */
const flipped = (p) => { const R = Float64Array.from(p.R); R[0] = -R[0]; R[3] = -R[3]; R[6] = -R[6]; R[2] = -R[2]; R[5] = -R[5]; R[8] = -R[8]; return { ...p, R, C: [-p.C[0], p.C[1], -p.C[2]], points: p.points && p.points.map((v, i) => (i % 3 === 2 ? (v + 2) & 3 : v)) }; };
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const azimuth = (p) => Math.atan2(p.C[2], p.C[0]);
const wrap = (x) => x - 2 * Math.PI * Math.round(x / (2 * Math.PI)), half = (x) => x - Math.PI * Math.round(x / Math.PI);
/* the same camera further round the sheet by an angle, at the same height and distance, looking at the same place */
function swing(p, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), R = p.R, o = new Float64Array(9);
  for (let r = 0; r < 3; r++) { o[r * 3] = R[r * 3] * c - R[r * 3 + 2] * s; o[r * 3 + 1] = R[r * 3 + 1]; o[r * 3 + 2] = R[r * 3] * s + R[r * 3 + 2] * c; }
  return { R: o, t: Float64Array.from(p.t) };
}

/* frames: [{ data, grey, width, height, time }] all of one size. tell(share) reports progress.
   Returns { cams: [camera or null for every frame], f, k1, rms, found, filled, dropped } or { refuse: code } */
export function locate(frames, tell = () => {}) {
  const n = frames.length, w = frames[0].width, h = frames[0].height, cx = (w - 1) / 2, cy = (h - 1) / 2, size = Math.max(w, h);
  /* 1. every picture by itself */
  const seen = new Array(n).fill(null); let found = 0;
  for (let i = 0; i < n; i++) { seen[i] = findSheet(frames[i].data, frames[i].grey, w, h); if (seen[i]) found++; if (i % 8 === 7) tell(0.6 * i / n); }
  if (found < Math.max(6, 0.25 * n)) return { refuse: 'no-sheet', found };
  /* 2. one focal length: the middle of what the good pictures say */
  const fs = []; let paper = [];
  for (const s of seen) if (s) { paper.push(s.paper); if (!s.shape.edge && s.shape.error < 1e-3) fs.push(s.shape.f); }
  if (fs.length < 5) for (const s of seen) if (s && !s.shape.edge && !fs.includes(s.shape.f)) fs.push(s.shape.f);
  if (fs.length < 3) return { refuse: 'no-sheet', found };
  fs.sort((a, b) => a - b); paper.sort((a, b) => a - b);
  const desks = []; for (const s of seen) if (s) desks.push(s.desk); desks.sort((a, b) => a - b);
  const usualLevel = { paper: paper[paper.length >> 1], desk: desks[desks.length >> 1] };
  const levelOf = (i) => (seen[i] ? { paper: seen[i].paper, desk: seen[i].desk } : usualLevel);     /* how bright paper and desk are in picture i */
  let f = fs[fs.length >> 1], k1 = 0;
  /* 3. every camera from its own picture */
  const poses = new Array(n).fill(null);
  const own = (i) => {
    const s = seen[i]; if (!s) return null;
    let best = null;
    for (let turn = 0; turn < 2; turn++) {
      const H = homography([0, 1, 2, 3].map((k) => CORNERS[(k + turn) & 3]), s.corners.map((c) => [c[0] - cx, c[1] - cy]));
      if (!H) continue;
      const e = squareness(H, f); if (!best || e < best.e) best = { e, H };
    }
    if (!best) return null;
    return fit(frames[i], w, h, poseOf(best.H, f), f, k1, levelOf(i), false);
  };
  for (let i = 0; i < n; i++) { poses[i] = own(i); if (i % 8 === 7) tell(0.6 + 0.2 * i / n); }
  /* a better focal length from the cameras that fitted, then once more */
  const settleAll = (rounds) => {
    const views = poses.filter(Boolean);
    if (views.length < 3) return null;
    const r = adjust(views, f, k1, cx, cy, { rounds });
    f = r.f; k1 = r.k1; views.forEach((v) => { v.C = centre(v.R, v.t); });
    return r;
  };
  if (!settleAll(6)) return { refuse: 'no-sheet', found };
  /* 4. the same way round in every picture: start from the longest run and walk outwards */
  const order = () => {
    let last = null;
    for (let i = 0; i < n; i++) { const p = poses[i]; if (!p) continue; if (last && apart(flipped(p).C, last.C) < apart(p.C, last.C)) poses[i] = flipped(p); last = poses[i]; }
  };
  order();
  const neighbours = (i) => { let a = i - 1, b = i + 1; while (a >= 0 && !poses[a]) a--; while (b < n && !poses[b]) b++; return [a >= 0 ? a : -1, b < n ? b : -1]; };
  const guess = (i) => {
    const [a, b] = neighbours(i);
    if (a >= 0 && b >= 0) return between(poses[a], poses[b], (frames[i].time - frames[a].time) / Math.max(1e-6, frames[b].time - frames[a].time));
    const first = a >= 0 ? a : b; if (first < 0) return null;
    /* beyond the last one: on round the sheet at the usual pace, at the same height and distance */
    return swing(poses[first], Math.max(-1.2, Math.min(1.2, pace() * (frames[i].time - frames[first].time))));
  };
  /* how fast the camera goes round the sheet, in radians a second, with its direction: the middle of what neighbouring pictures say */
  let paceNow = null;
  const pace = () => {
    if (paceNow !== null) return paceNow;
    const rates = []; let last = -1;
    for (let i = 0; i < n; i++) { if (!poses[i]) continue; if (last >= 0 && i - last <= 2 && frames[i].time > frames[last].time) rates.push(half(azimuth(poses[i]) - azimuth(poses[last])) / (frames[i].time - frames[last].time)); last = i; }
    rates.sort((x, y) => x - y);
    return (paceNow = rates.length >= 4 ? rates[rates.length >> 1] : 0);
  };
  /* A sheet with one edge hidden fits in two ways: the right one, and one a quarter turn round with the camera nearer or further
     away. The camera goes round steadily, so such pictures stand out: they are not where the pictures before them lead. The
     longest run of pictures that follow each other is believed; runs that do not follow from it are taken out. */
  const steady = () => {
    const idx = []; for (let i = 0; i < n; i++) if (poses[i]) idx.push(i);
    if (idx.length < 8) return 0;
    paceNow = null; const speed = pace();
    if (!speed) return 0;
    const follows = (a, b) => {                              /* is picture b where picture a leads? */
      const turn = speed * (frames[b].time - frames[a].time), off = Math.abs(half(azimuth(poses[b]) - azimuth(poses[a]) - turn)), ratio = Math.hypot(...poses[b].C) / Math.hypot(...poses[a].C);
      const slack = 0.5 + 0.35 * Math.abs(turn);
      if (slack < 0.75 && off > slack) return false;         /* a quarter turn off: only told when the pictures are not too far apart in time */
      return ratio > 0.8 && ratio < 1.25;
    };
    const runs = [[idx[0]]];
    for (let k = 1; k < idx.length; k++) { if (follows(idx[k - 1], idx[k])) runs[runs.length - 1].push(idx[k]); else runs.push([idx[k]]); }
    if (runs.length === 1) return 0;
    let main = 0; for (let r = 1; r < runs.length; r++) if (runs[r].length > runs[main].length) main = r;
    let out = 0, last = runs[main][runs[main].length - 1];
    for (let r = main + 1; r < runs.length; r++) { if (follows(last, runs[r][0])) last = runs[r][runs[r].length - 1]; else for (const i of runs[r]) { poses[i] = null; out++; } }
    last = runs[main][0];
    for (let r = main - 1; r >= 0; r--) { const run = runs[r]; if (follows(run[run.length - 1], last)) last = run[0]; else for (const i of run) { poses[i] = null; out++; } }
    return out;
  };
  /* pictures that are not where their neighbours say: once more from the neighbours, and out if that does not help */
  let dropped = steady(), filled = 0;
  order();                                               /* again: the pictures taken out stood between the others */
  for (let pass = 0; pass < 2; pass++) {
    const steps = [];
    for (let i = 0; i < n; i++) { if (!poses[i]) continue; const [a, b] = neighbours(i); if (a >= 0) steps.push(apart(poses[i].C, poses[a].C) / Math.max(1, i - a)); else if (b >= 0) steps.push(apart(poses[i].C, poses[b].C) / Math.max(1, b - i)); }
    steps.sort((x, y) => x - y);
    const usual = steps.length ? steps[steps.length >> 1] : 50, far = Math.max(25, 3 * usual);
    for (let i = 0; i < n; i++) {
      const p = poses[i]; if (!p) continue;
      const [a, b] = neighbours(i); if (a < 0 || b < 0) continue;
      const mid = between(poses[a], poses[b], (frames[i].time - frames[a].time) / Math.max(1e-6, frames[b].time - frames[a].time)), C = centre(mid.R, mid.t);
      if (apart(p.C, C) <= far * Math.max(1, (b - a) / 2)) continue;
      const again = fit(frames[i], w, h, mid, f, k1, levelOf(i), true);
      if (again && apart(again.C, C) <= far * Math.max(1, (b - a) / 2)) poses[i] = again; else { poses[i] = null; dropped++; }
    }
  }
  /* pictures without a sheet of their own: from the neighbours, nearest first */
  for (const reach of [1, 2, 4, n]) {                       /* first the pictures right beside one that is known, then further away */
    for (let pass = 0; pass < 8; pass++) {
      let more = 0;
      for (let k = 0; k < 2 * n; k++) {                     /* forwards, then backwards: each picture from the ones just found beside it */
        const i = k < n ? k : 2 * n - 1 - k;
        if (poses[i]) continue;
        const [a, b] = neighbours(i);
        if (!((a >= 0 && i - a <= reach) || (b >= 0 && b - i <= reach))) continue;
        const g = guess(i); if (!g) continue;
        const p = fit(frames[i], w, h, g, f, k1, levelOf(i), true);
        if (p) { poses[i] = p; more++; filled++; }
      }
      if (!more) break;
    }
  }
  order();
  dropped += steady();
  tell(0.9);
  /* 5. everything together, twice, the edge points taken again in between */
  let r = settleAll(10);
  if (!r) return { refuse: 'no-sheet', found };
  for (let i = 0; i < n; i++) { if (!poses[i]) continue; const p = fit(frames[i], w, h, poses[i], f, k1, levelOf(i), false); if (p) poses[i] = p; else { poses[i] = null; dropped++; } }
  order();
  r = settleAll(10);
  if (!r) return { refuse: 'no-sheet', found };
  const cams = poses.map((p) => (p ? camera(p.R, p.t, f, k1, cx, cy, w, h) : null)), each = new Array(n).fill(null);
  let k = 0; for (let i = 0; i < n; i++) if (poses[i]) each[i] = r.each[k++];
  tell(1);
  return { cams, f, k1, rms: r.rms, each, found, filled, dropped, size, paper: paper[paper.length >> 1] };
}
