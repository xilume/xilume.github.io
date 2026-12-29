/* Finds the sheet of A4 in one picture: its four edges as lines, never its corners, because a corner can be covered by the tool,
   lie in a shadow or be outside the picture. Two steps: a search over the whole picture at a small size, then every edge measured
   in the full picture to a part of a pixel.

   The sheet is the brightest large thing with four straight edges that are brighter on the inside. A line is a normal (pointing to
   the bright side) and a distance: n . p = d. */
import { shrink, shrinkRGB, soften, sample } from './image.mjs';
import { homography, focalOf, poseOf, centre, CORNERS } from './camera.mjs';

const TWO_PI = 2 * Math.PI, BINS = 180, STEP = TWO_PI / BINS;
const COS = new Float64Array(BINS), SIN = new Float64Array(BINS);
for (let i = 0; i < BINS; i++) { COS[i] = Math.cos(i * STEP); SIN[i] = Math.sin(i * STEP); }

function meet(a, b) {                                    /* where two lines cross */
  const det = a.nx * b.ny - a.ny * b.nx;
  if (Math.abs(det) < 1e-9) return null;
  return [(a.d * b.ny - a.ny * b.d) / det, (a.nx * b.d - a.d * b.nx) / det];
}

/* ---------- step 1: the small picture ---------- */
/* Edge pixels whose bright side looks like paper: bright for this picture and without much colour. That leaves out the grain and the
   joints of a wooden desk, the edge of the desk and most of the room. */
function edges(img, rgb, w, h) {
  const n = w * h, gx = new Int16Array(n), gy = new Int16Array(n), mag = new Uint16Array(n), hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[img[i]]++;
  let seen = 0, white = 255; for (; white > 0; white--) { seen += hist[white]; if (seen >= n * 0.02) break; }
  for (let y = 1; y < h - 1; y++) for (let x = 1, p = y * w + 1; x < w - 1; x++, p++) {
    const a = img[p - w - 1], b = img[p - w], c = img[p - w + 1], d = img[p - 1], e = img[p + 1], f = img[p + w - 1], g = img[p + w], i = img[p + w + 1];
    const X = c + 2 * e + i - a - 2 * d - f, Y = f + 2 * g + i - a - 2 * b - c;
    gx[p] = X; gy[p] = Y; mag[p] = Math.round(Math.hypot(X, Y));
  }
  const keep = [], bright = Math.max(70, 0.62 * white);
  for (let y = 4; y < h - 4; y++) for (let x = 4, p = y * w + 4; x < w - 4; x++, p++) {
    const m = mag[p]; if (m < 26) continue;
    const ax = Math.abs(gx[p]), ay = Math.abs(gy[p]);
    let s;                                               /* the neighbour along the gradient */
    if (ax > 2.414 * ay) s = 1; else if (ay > 2.414 * ax) s = w; else s = (gx[p] > 0) === (gy[p] > 0) ? w + 1 : w - 1;
    if (!(m >= mag[p - s] && m > mag[p + s])) continue;
    const ux = gx[p] / m, uy = gy[p] / m, q = (Math.round(y + 3 * uy) * w + Math.round(x + 3 * ux)), o = (Math.round(y - 3 * uy) * w + Math.round(x - 3 * ux));
    const R = rgb[q * 3], G = rgb[q * 3 + 1], B = rgb[q * 3 + 2], hi = Math.max(R, G, B), lo = Math.min(R, G, B);
    if (img[q] < bright || hi - lo > 0.24 * hi || img[q] - img[o] < Math.max(9, 0.05 * img[q])) continue;
    keep.push(p);
  }
  return { gx, gy, keep };
}

/* Straight edges. Every edge pixel votes for all lines through it whose direction is near its own; the best line is taken, its
   pixels are taken out of the vote, and so on. Lines are measured from the middle of the picture, so that a short edge far from
   the corner of the picture is found as surely as a long one. */
function lines(img, rgb, w, h) {
  const { gx, gy, keep } = edges(img, rgb, w, h), D = Math.ceil(Math.hypot(w, h) / 2) + 3, RW = 2 * D + 1, acc = new Int16Array(BINS * RW), cx = w / 2, cy = h / 2, SPAN = 6;
  const n = keep.length, bin = new Uint8Array(n), X = new Float32Array(n), Y = new Float32Array(n), used = new Uint8Array(n);
  const vote = (i, v) => { for (let k = -SPAN; k <= SPAN; k++) { const t = (bin[i] + k + BINS) % BINS; acc[t * RW + Math.round(X[i] * COS[t] + Y[i] * SIN[t]) + D] += v; } };
  for (let i = 0; i < n; i++) {
    const p = keep[i], x = p % w; X[i] = x - cx; Y[i] = (p - x) / w - cy;
    let a = Math.atan2(gy[p], gx[p]); if (a < 0) a += TWO_PI;
    bin[i] = Math.round(a / STEP) % BINS; vote(i, 1);
  }
  const score = (t, r) => { let s = 0; for (let a = -1; a <= 1; a++) { const o = ((t + a + BINS) % BINS) * RW + r; s += acc[o - 1] + 2 * acc[o] + acc[o + 1]; } return s; };
  const near = (i, t, tol) => { let dt = Math.abs(bin[i] - t); if (dt > BINS / 2) dt = BINS - dt; return dt <= tol; };
  const out = [];
  for (let round = 0; round < 28 && out.length < 22; round++) {
    let best = 0, bt = 0, br = 0;
    for (let t = 0; t < BINS; t++) for (let r = 1, o = t * RW + 1; r < RW - 1; r++, o++) { if (acc[o] < 5) continue; const s = score(t, r); if (s > best) { best = s; bt = t; br = r; } }
    if (best < 60) break;
    let nx = COS[bt], ny = SIN[bt], d = br - D, ok = true;
    for (let pass = 0; pass < 2 && ok; pass++) {
      let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, m = 0;
      for (let i = 0; i < n; i++) {
        if (used[i] || !near(i, bt, 8) || Math.abs(nx * X[i] + ny * Y[i] - d) > (pass ? 1.5 : 2.5)) continue;
        sx += X[i]; sy += Y[i]; sxx += X[i] * X[i]; sxy += X[i] * Y[i]; syy += Y[i] * Y[i]; m++;
      }
      if (m < 8) { ok = false; break; }
      const mx = sx / m, my = sy / m, a = sxx / m - mx * mx, b = sxy / m - mx * my, c = syy / m - my * my, th = 0.5 * Math.atan2(2 * b, a - c);
      let ux = -Math.sin(th), uy = Math.cos(th);                 /* normal: at right angles to the long direction */
      if (ux * nx + uy * ny < 0) { ux = -ux; uy = -uy; }
      nx = ux; ny = uy; d = nx * mx + ny * my;
    }
    const mine = [];
    if (ok) for (let i = 0; i < n; i++) if (!used[i] && near(i, bt, 8) && Math.abs(nx * X[i] + ny * Y[i] - d) <= 1.5) mine.push(i);
    if (mine.length < 9) { for (let a = -1; a <= 1; a++) { const o = ((bt + a + BINS) % BINS) * RW + br; acc[o - 1] = acc[o] = acc[o + 1] = 0; } continue; }
    for (const i of mine) { used[i] = 1; vote(i, -1); }
    const di = d + nx * cx + ny * cy, tx = -ny, ty = nx, E = Math.ceil(Math.hypot(w, h)) + 2, cover = new Uint8Array(2 * E + 2);   /* along the line: which pixels carry an edge */
    let count = 0;
    for (const i of mine) { const s = Math.round(tx * (X[i] + cx) + ty * (Y[i] + cy)) + E; if (!cover[s]) { cover[s] = 1; count++; } }
    const sum = new Uint16Array(cover.length + 1); for (let i = 0; i < cover.length; i++) sum[i + 1] = sum[i] + cover[i];
    out.push({ nx, ny, d: di, tx, ty, sum, D: E, count, angle: Math.atan2(ny, nx) });
  }
  return out;
}
/* how much of the stretch of a line between two points carries an edge, and how much of it is in the picture */
function stretch(L, a, b, w, h) {
  let s0 = L.tx * a[0] + L.ty * a[1], s1 = L.tx * b[0] + L.ty * b[1];
  if (s0 > s1) { const t = s0; s0 = s1; s1 = t; }
  /* the part inside the picture */
  const px = L.nx * L.d, py = L.ny * L.d; let lo = s0, hi = s1;
  const clip = (p, dir, max) => { if (Math.abs(dir) < 1e-9) { if (p < 0 || p > max) { lo = 1; hi = 0; } return; } let a0 = (0 - p) / dir, a1 = (max - p) / dir; if (a0 > a1) { const t = a0; a0 = a1; a1 = t; } lo = Math.max(lo, a0); hi = Math.min(hi, a1); };
  clip(px, L.tx, w - 1); clip(py, L.ty, h - 1);
  if (hi <= lo) return { seen: 0, on: 0, all: s1 - s0 };
  const i0 = Math.max(0, Math.ceil(lo) + L.D), i1 = Math.min(L.sum.length - 1, Math.floor(hi) + L.D + 1);
  return { seen: hi - lo, on: i1 > i0 ? L.sum[i1] - L.sum[i0] : 0, all: s1 - s0 };
}

/* is this the picture of a sheet of A4? Tries both ways of laying the long side. Returns the better way: { turn, f, error } */
export function likeA4(corners, cx, cy, size) {
  let best = null;
  for (let turn = 0; turn < 2; turn++) {
    const H = homography([0, 1, 2, 3].map((i) => CORNERS[(i + turn) & 3]), corners.map((c) => [c[0] - cx, c[1] - cy]));
    if (!H) continue;
    const r = focalOf(H, size * 0.35, size * 4);
    if (!best || r.error < best.error) best = { turn, f: r.f, error: r.error, edge: r.edge };
  }
  return best;
}

/* could a camera above a desk see a sheet of A4 like this? Works out where the camera would be */
export function plausible(corners, cx, cy, size, shape) {
  const H = homography([0, 1, 2, 3].map((i) => CORNERS[(i + shape.turn) & 3]), corners.map((c) => [c[0] - cx, c[1] - cy]));
  if (!H) return false;
  const p = poseOf(H, shape.edge ? size * 0.72 : shape.f), C = centre(p.R, p.t), away = Math.hypot(C[0], C[1], C[2]);
  return C[1] > 0 && away > 180 && away < 3000 && C[1] / away > 0.12;
}

function coarse(img, rgb, w, h, note) {
  const L = lines(img, rgb, w, h).sort((a, b) => a.angle - b.angle), n = L.length, lo = 22 * Math.PI / 180, hi = 158 * Math.PI / 180;
  const gap = (a, b) => { let g = L[b].angle - L[a].angle; if (g < 0) g += TWO_PI; return g; };
  const at = (x, y) => (x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1 ? sample(img, w, h, x, y) : -1);
  const mid = (list) => { list.sort((x, y) => x - y); return list[list.length >> 1]; };
  let best = null; const no = (k) => { if (note) note[k] = (note[k] || 0) + 1; };
  if (note) note.lines = n;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const g1 = gap(a, b); if (g1 < lo || g1 > hi) continue;
    for (let c = b + 1; c < n; c++) {
      const g2 = gap(b, c); if (g2 < lo || g2 > hi) continue;
      for (let e = c + 1; e < n; e++) {
        const g3 = gap(c, e), g4 = gap(e, a); if (g3 < lo || g3 > hi || g4 < lo || g4 > hi) continue;
        const S = [L[a], L[b], L[c], L[e]], Q = [meet(S[0], S[1]), meet(S[1], S[2]), meet(S[2], S[3]), meet(S[3], S[0])];
        if (Q.some((q) => !q || Math.abs(q[0]) > 4 * w || Math.abs(q[1]) > 4 * h)) continue;
        /* every corner on the bright side of the two edges that do not pass through it */
        let ok = true;
        for (let i = 0; i < 4 && ok; i++) for (const k of [(i + 2) & 3, (i + 3) & 3]) if (S[k].nx * Q[i][0] + S[k].ny * Q[i][1] - S[k].d < 2) { ok = false; break; }
        if (!ok) { no('side'); continue; }
        let area = 0; for (let i = 0; i < 4; i++) { const p = Q[i], q = Q[(i + 1) & 3]; area += p[0] * q[1] - q[0] * p[1]; } area /= 2;
        if (area < 0.012 * w * h) { no('small'); continue; }
        /* edges: line i runs from corner i - 1 to corner i */
        let on = 0, seen = 0, all = 0, good = 0;
        const part = [];
        for (let i = 0; i < 4; i++) { const s = stretch(S[i], Q[(i + 3) & 3], Q[i], w, h); part.push(s); on += s.on; seen += s.seen; all += s.all; if (s.seen >= 8 && s.on >= 0.4 * s.seen) good++; }
        if (good < 3 || seen < 0.45 * all || on < 0.5 * seen) { no('edges'); continue; }
        /* bright inside, darker just outside, on every edge that can be seen */
        const inside = [], outside = []; let flat = false, step = 0, sides = 0;
        for (let i = 0; i < 4 && !flat; i++) {
          const p = Q[(i + 3) & 3], q = Q[i], a = [], b = [];
          for (let k = 1; k < 14; k++) { const x = p[0] + (q[0] - p[0]) * k / 14, y = p[1] + (q[1] - p[1]) * k / 14, u = at(x + 3.5 * S[i].nx, y + 3.5 * S[i].ny), v = at(x - 3.5 * S[i].nx, y - 3.5 * S[i].ny); if (u >= 0 && v >= 0) { a.push(u); b.push(v); inside.push(u); outside.push(v); } }
          if (a.length >= 5) { const d = mid(a) - mid(b); if (d < 8) flat = true; step += d; sides++; }
        }
        if (flat || inside.length < 12 || sides < 3) { no('flat'); continue; }
        inside.sort((x, y) => x - y);
        const paper = inside[Math.floor(inside.length * 0.6)], desk = mid(outside);
        if (paper - desk < 10) { no('dull'); continue; }
        let bright = 0, count = 0;
        for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
          const u = i / 10, v = j / 10, x = (Q[0][0] * (1 - u) + Q[1][0] * u) * (1 - v) + (Q[3][0] * (1 - u) + Q[2][0] * u) * v, y = (Q[0][1] * (1 - u) + Q[1][1] * u) * (1 - v) + (Q[3][1] * (1 - u) + Q[2][1] * u) * v, g = at(x, y);
          if (g < 0) continue; count++; if (g > paper - 0.45 * (paper - desk)) bright++;
        }
        if (count < 20 || bright < 0.45 * count) { no('dark'); continue; }
        const shape = likeA4(Q, (w - 1) / 2, (h - 1) / 2, Math.max(w, h));
        if (!shape || shape.error > 0.05 || !plausible(Q, (w - 1) / 2, (h - 1) / 2, Math.max(w, h), shape)) { no('shape'); continue; }
        no('fit');
        /* the middle of the picture should be on the sheet or near it: that is where people point the phone */
        let far = 0; for (let i = 0; i < 4; i++) far = Math.max(far, -(S[i].nx * w / 2 + S[i].ny * h / 2 - S[i].d));
        const score = Math.sqrt(on) * (on / Math.max(1, seen)) * (bright / count) * (1 - 6 * shape.error) / (1 + 3 * far / Math.max(w, h));
        if (!best || score > best.score) best = { score, corners: Q, paper, desk };
      }
    }
  }
  return best;
}

/* ---------- step 2: every edge in the full picture ---------- */
/* corners: four points clockwise as seen. reach: how far from the guessed edge to look, in pixels.
   Returns { corners, sides: [{ nx, ny, d, points: [[x, y], ...], share, rms }] } or null */
export function measure(img, w, h, corners, reach, loose = false) {
  let Q = corners.map((c) => [c[0], c[1]]), sides = null;
  const N = 56, prof = new Float64Array(2 * 64 + 3);
  for (let pass = 0; pass < 3; pass++) {
    const R = Math.max(3, Math.round(pass === 0 ? reach : pass === 1 ? Math.max(4, reach / 3) : 3)), found = [], strengths = [];
    for (let s = 0; s < 4; s++) {
      const a = Q[s], b = Q[(s + 1) & 3], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 12) return null;
      const nx = -dy / len, ny = dx / len, list = []; let visible = 0;
      for (let i = 0; i < N; i++) {
        const u = 0.05 + 0.9 * (i + 0.5) / N, x = a[0] + dx * u, y = a[1] + dy * u;
        if (x - (R + 1) * Math.abs(nx) < 1 || x + (R + 1) * Math.abs(nx) > w - 2 || y - (R + 1) * Math.abs(ny) < 1 || y + (R + 1) * Math.abs(ny) > h - 2) continue;
        visible++;
        for (let o = -R - 1; o <= R + 1; o++) prof[o + R + 1] = sample(img, w, h, x + o * nx, y + o * ny);
        let best = 0, at = 0;
        for (let o = -R; o <= R; o++) { const g = prof[o + R + 2] - prof[o + R]; if (g > best) { best = g; at = o; } }
        if (best < 6) continue;
        /* the middle of the rise, weighed by its steepness */
        let sw = 0, so = 0;
        for (let o = at; o <= R; o++) { const g = prof[o + R + 2] - prof[o + R]; if (g < best * 0.4) break; sw += g; so += g * o; }
        for (let o = at - 1; o >= -R; o--) { const g = prof[o + R + 2] - prof[o + R]; if (g < best * 0.4) break; sw += g; so += g * o; }
        const off = so / sw; list.push([x + off * nx, y + off * ny, best]); strengths.push(best);
      }
      found.push({ list, nx, ny, d: nx * a[0] + ny * a[1], visible });
    }
    if (strengths.length < 24) return null;
    strengths.sort((x, y) => x - y);
    const need = Math.max(6, 0.3 * strengths[strengths.length >> 1]);
    sides = [];
    for (const F of found) {
      const pts = F.list.filter((p) => p[2] >= need);
      let nx = F.nx, ny = F.ny, d = F.d, scale = pass === 0 ? Math.max(2, R / 2) : 1.5, inl = pts;
      for (let it = 0; it < 6 && pts.length >= 5; it++) {
        let sw = 0, sx = 0, sy = 0;
        const wt = pts.map((p) => { const r = (nx * p[0] + ny * p[1] - d) / scale; return Math.abs(r) < 1 ? (1 - r * r) ** 2 : 0; });
        for (let i = 0; i < pts.length; i++) { sw += wt[i]; sx += wt[i] * pts[i][0]; sy += wt[i] * pts[i][1]; }
        if (sw < 3) break;
        const mx = sx / sw, my = sy / sw; let a = 0, b = 0, c = 0;
        for (let i = 0; i < pts.length; i++) { const x = pts[i][0] - mx, y = pts[i][1] - my; a += wt[i] * x * x; b += wt[i] * x * y; c += wt[i] * y * y; }
        const th = 0.5 * Math.atan2(2 * b, a - c); let ux = -Math.sin(th), uy = Math.cos(th);
        if (ux * F.nx + uy * F.ny < 0) { ux = -ux; uy = -uy; }
        if (ux * F.nx + uy * F.ny < 0.94) break;                     /* an edge does not turn by more than 20 degrees while it is measured */
        nx = ux; ny = uy; d = nx * mx + ny * my;
        const res = pts.map((p) => Math.abs(nx * p[0] + ny * p[1] - d)).sort((x, y) => x - y);
        scale = Math.max(pass === 2 ? 1.2 : 1.6, Math.min(scale, 3 * res[res.length >> 1] + 0.5));
      }
      inl = pts.filter((p) => Math.abs(nx * p[0] + ny * p[1] - d) < 1.5);
      let ss = 0; for (const p of inl) ss += (nx * p[0] + ny * p[1] - d) ** 2;
      sides.push({ nx, ny, d, points: inl, share: F.visible ? inl.length / F.visible : 0, seen: F.visible / N, rms: inl.length ? Math.sqrt(ss / inl.length) : 0 });
    }
    const next = [0, 1, 2, 3].map((i) => meet(sides[(i + 3) & 3], sides[i]));
    if (next.some((q) => !q)) return null;
    Q = next;
  }
  const strong = sides.filter((s) => s.points.length >= 10 && s.share >= 0.3).length;
  if (strong < (loose ? 3 : 4) && !(strong === 3 && sides.every((s) => s.points.length >= 5 || s.seen < 0.25))) return null;
  let area = 0; for (let i = 0; i < 4; i++) { const p = Q[i], q = Q[(i + 1) & 3]; area += p[0] * q[1] - q[0] * p[1]; }
  if (area <= 0) return null;
  return { corners: Q, sides };
}

/* The sheet in one picture, found from nothing. data: RGBA, grey: brightness of every pixel. Returns null if there is no sheet to be
   seen, else { corners (clockwise as seen), sides, shape: { turn, f, error } } */
export function findSheet(data, grey, w, h, note) {
  const k = Math.max(1, Math.round(Math.max(w, h) / 400)), s = shrink(grey, w, h, k), img = soften(s.data, s.width, s.height), rgb = shrinkRGB(data, w, h, k).data;
  const c = coarse(img, rgb, s.width, s.height, note);
  if (!c) return null;
  const up = c.corners.map((q) => [q[0] * k + (k - 1) / 2, q[1] * k + (k - 1) / 2]);
  const m = measure(grey, w, h, up, 2.5 * k + 3);
  if (!m) { if (note) note.measure = 1; return null; }
  const shape = likeA4(m.corners, (w - 1) / 2, (h - 1) / 2, Math.max(w, h));
  if (!shape || shape.error > 0.02) return null;
  return { corners: m.corners, sides: m.sides, shape, paper: c.paper, desk: c.desk };
}

/* for the tests */
export const inner = { edges, lines, coarse, stretch };
