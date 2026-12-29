/* The desk and the sheet, and what in every picture is neither.

   Every picture is laid flat onto the plane of the sheet (a raster of small squares, "texels"). A point of the plane looks the same
   from everywhere, so the colour that the pictures agree on is the plane itself; shadows are part of it, because neither the tool
   nor the light moves. A thing that stands up from the plane is seen at a different place in every picture.

   On the sheet the plane is paper, lit or in shadow: the colour that the pictures which show a paper colour agree on. On the desk
   it is whatever most pictures agree on. Where they do not agree, nothing is known about the plane.
   For every picture, every texel then says: this ray ends on the plane (BACK), on something else (FRONT), or nothing (UNKNOWN). */
import { shrinkRGB } from './image.mjs';
import { SHEET } from './camera.mjs';

export const UNSEEN = 0, MIXED = 1, PLANE = 2, TOOL = 3;
export const BACK = 0, FRONT = 1, UNKNOWN = 2, PALE = 3;      /* PALE: something in front of the plane that has a colour paper could have */

export function raster(x0, z0, x1, z1, s) { return { x0, z0, s, w: Math.max(4, Math.ceil((x1 - x0) / s)), h: Math.max(4, Math.ceil((z1 - z0) / s)) }; }

/* one picture laid flat. px: the picture made k times smaller, `step` bytes for a pixel. out: `stride` bytes for a texel starting
   at `at`: red, green, blue; red is 0 where the picture does not see the plane and never 0 where it does */
export function unroll(px, pw, ph, step, k, cam, G, out, at, stride) {
  const R = cam.R, t = cam.t, f = cam.f, k1 = cam.k1, cx = cam.cx, cy = cam.cy, s = G.s, inv = 1 / k, off = 0.5 * inv - 0.5, maxu = pw - 1.001, maxv = ph - 1.001;
  const dX = R[0] * s, dY = R[3] * s, dZ = R[6] * s;
  let o = at;
  for (let j = 0; j < G.h; j++) {
    const z = G.z0 + (j + 0.5) * s, x = G.x0 + 0.5 * s;
    let X = R[0] * x + R[2] * z + t[0], Y = R[3] * x + R[5] * z + t[1], Z = R[6] * x + R[8] * z + t[2];
    for (let i = 0; i < G.w; i++, o += stride, X += dX, Y += dY, Z += dZ) {
      if (Z < 1) { out[o] = 0; continue; }
      const xn = X / Z, yn = Y / Z, d = 1 + k1 * (xn * xn + yn * yn), u = (cx + f * xn * d) * inv + off, v = (cy + f * yn * d) * inv + off;
      if (!(u >= 0 && v >= 0 && u <= maxu && v <= maxv)) { out[o] = 0; continue; }
      const iu = u | 0, iv = v | 0, a = u - iu, b = v - iv, p = (iv * pw + iu) * step, q = p + pw * step;
      const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
      const r = px[p] * w00 + px[p + step] * w10 + px[q] * w01 + px[q + step] * w11 + 0.5;
      out[o] = r < 1 ? 1 : r;
      out[o + 1] = px[p + 1] * w00 + px[p + step + 1] * w10 + px[q + 1] * w01 + px[q + step + 1] * w11 + 0.5;
      out[o + 2] = px[p + 2] * w00 + px[p + step + 2] * w10 + px[q + 2] * w01 + px[q + step + 2] * w11 + 0.5;
    }
  }
}

/* All pictures laid flat, made equally bright. gains: from an earlier call, so that two rasters agree.
   Returns the "land": { G, n, cams, U, gains, where } with U four bytes for every texel and picture: red, green, blue, spare */
export function flatten(frames, cams, G, { k = 1, gains = null, tell = () => {} } = {}) {
  const n = frames.length, W = G.w, H = G.h, T = W * H, S = n * 4, U = new Uint8Array(T * S);
  const where = new Uint8Array(T), hx = SHEET[0] / 2, hz = SHEET[1] / 2;        /* 0 desk, 1 the band along the edge of the sheet, 2 sheet, 3 the ring just inside the edge */
  for (let j = 0, p = 0; j < H; j++) for (let i = 0; i < W; i++, p++) {
    const x = Math.abs(G.x0 + (i + 0.5) * G.s), z = Math.abs(G.z0 + (j + 0.5) * G.s), d = Math.min(hx - x, hz - z);
    where[p] = d < -3 ? 0 : d < 3 ? 1 : d < 9 ? 3 : 2;
  }
  const level = [];
  for (let i = 0; i < n; i++) {
    const fr = frames[i]; let px = fr.data, pw = fr.width, ph = fr.height, step = 4;
    if (k > 1) { const s = shrinkRGB(fr.data, fr.width, fr.height, k); px = s.data; pw = s.width; ph = s.height; step = 3; }
    unroll(px, pw, ph, step, k, cams[i], G, U, i * 4, S);
    if (!gains) {                                          /* how bright the paper is in this picture: the upper middle of the sheet */
      const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]; let count = 0;
      for (let p = 0; p < T; p++) { if (where[p] < 2) continue; const o = p * S + i * 4; if (!U[o]) continue; hist[0][U[o]]++; hist[1][U[o + 1]]++; hist[2][U[o + 2]]++; count++; }
      level.push(hist.map((hh) => { let acc = 0, m = 0; for (; m < 255; m++) { acc += hh[m]; if (acc >= count * 0.6) break; } return count > 50 ? Math.max(8, m) : 0; }));
    }
    if (i % 8 === 7) tell(i / n);
  }
  if (!gains) {
    const ref = [0, 1, 2].map((c) => { const v = level.map((l) => l[c]).filter((x) => x > 0).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 128; });
    gains = level.map((l) => l.map((v, c) => (v > 0 ? Math.max(0.5, Math.min(2, ref[c] / v)) : 1)));
  }
  const lut = new Uint8Array(256);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    const g = gains[i][c]; if (Math.abs(g - 1) < 0.004) continue;
    for (let v = 0; v < 256; v++) lut[v] = Math.max(1, Math.min(255, Math.round(v * g)));
    for (let p = 0, o = i * 4 + c, q = i * 4; p < T; p++, o += S, q += S) if (U[q]) U[o] = lut[U[o]];
  }
  return { G, n, cams, U, gains, where };
}

/* What the plane looks like and what every picture sees.
   Returns { G, B, state, masks, white, share, slack: [paper, desk] } or { refuse } */
export function plane(land, { edge = true, tell = () => {} } = {}) {
  const { G, n, U, where } = land, W = G.w, H = G.h, T = W * H, S = n * 4;
  /* the colour most pictures agree on */
  const B = new Uint8Array(T * 3), agree = new Uint8Array(T), seen = new Uint8Array(T), free = new Uint8Array(T), state = new Uint8Array(T);
  const hist = new Uint16Array(256), ys = new Uint8Array(n), ok = new Uint8Array(n);
  for (let p = 0; p < T; p++) {
    const base = p * S; let cnt = 0, fr = 0;
    hist.fill(0);
    for (let v = 0, o = base; v < n; v++, o += 4) {
      ok[v] = 0; if (!U[o]) continue; cnt++;
      const y = (U[o] * 77 + U[o + 1] * 150 + U[o + 2] * 29) >> 8; ys[v] = y; ok[v] = 1; hist[y]++; fr++;
    }
    seen[p] = cnt; free[p] = fr; if (fr < 4) continue;
    let acc = 0, m = 0; for (; m < 255; m++) { acc += hist[m]; if (acc * 2 >= fr) break; }
    const tol = 8 + 0.06 * m; let sw = 0, sr = 0, sg = 0, sb = 0;
    for (let v = 0, o = base; v < n; v++, o += 4) { if (!ok[v] || Math.abs(ys[v] - m) > tol) continue; sw++; sr += U[o]; sg += U[o + 1]; sb += U[o + 2]; }
    B[p * 3] = sr / sw + 0.5; B[p * 3 + 1] = sg / sw + 0.5; B[p * 3 + 2] = sb / sw + 0.5; agree[p] = Math.round(255 * sw / fr);
  }
  tell(0.4);
  /* the colour of lit paper: the brighter part of the sheet */
  const lum = []; for (let p = 0; p < T; p++) if (where[p] >= 2 && free[p] >= 6 && agree[p] >= 153) lum.push((B[p * 3] * 77 + B[p * 3 + 1] * 150 + B[p * 3 + 2] * 29) >> 8);
  if (lum.length < 50) return { refuse: 'no-paper' };
  lum.sort((a, b) => a - b); const top = lum[Math.floor(lum.length * 0.7)]; let sr = 0, sg = 0, sb = 0, sn = 0;
  for (let p = 0; p < T; p++) if (where[p] >= 2 && free[p] >= 6 && agree[p] >= 153) { const y = (B[p * 3] * 77 + B[p * 3 + 1] * 150 + B[p * 3 + 2] * 29) >> 8; if (Math.abs(y - top) <= 6) { sr += B[p * 3]; sg += B[p * 3 + 1]; sb += B[p * 3 + 2]; sn++; } }
  const white = [sr / sn, sg / sn, sb / sn], wl = white[0] * 0.3 + white[1] * 0.59 + white[2] * 0.11, kr = 1 / white[0], kg = 1 / white[1], kb = 1 / white[2];
  /* can paper have this colour, lit or in shadow? Not darker than a good quarter of lit paper, and without a colour of its own */
  const paper = (r, g, b) => { r *= kr; g *= kg; b *= kb; const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b); return mn >= 0.28 && mx <= 1.25 && mx - mn <= 0.16 * mx + 0.02; };
  /* On the sheet the plane is paper. Its colour at a texel is what the pictures that show a paper colour there agree on, even if
     they are few: under a part of the tool that hangs in the air only a few pictures see the paper. If hardly any picture shows
     a paper colour, the tool lies there. */
  let count = 0, inside = 0;
  for (let p = 0; p < T; p++) {
    const s = where[p];
    if (seen[p] < 6) { state[p] = UNSEEN; continue; }
    if (s < 2) { state[p] = free[p] >= 6 && agree[p] >= (s === 1 ? 153 : 128) ? PLANE : MIXED; continue; }
    inside++;
    const base = p * S, fr = free[p]; let np = 0;
    hist.fill(0);
    for (let v = 0, o = base; v < n; v++, o += 4) {
      ok[v] = 0; if (!U[o] || !paper(U[o], U[o + 1], U[o + 2])) continue;
      const y = (U[o] * 77 + U[o + 1] * 150 + U[o + 2] * 29) >> 8; ys[v] = y; ok[v] = 1; hist[y]++; np++;
    }
    if (np >= 5 && np >= 0.15 * fr) {
      let acc = 0, m = 0; for (; m < 255; m++) { acc += hist[m]; if (acc * 2 >= np) break; }
      const tol = 6 + 0.05 * m; let sw = 0; sr = 0; sg = 0; sb = 0;
      for (let v = 0, o = base; v < n; v++, o += 4) { if (!ok[v] || Math.abs(ys[v] - m) > tol) continue; sw++; sr += U[o]; sg += U[o + 1]; sb += U[o + 2]; }
      if (sw >= 0.6 * np) { B[p * 3] = sr / sw + 0.5; B[p * 3 + 1] = sg / sw + 0.5; B[p * 3 + 2] = sb / sw + 0.5; agree[p] = Math.round(255 * sw / fr); state[p] = PLANE; continue; }
    }
    state[p] = fr >= 6 && fr - np >= 0.5 * fr ? TOOL : MIXED; count++;
  }
  /* the darkest and the brightest of a texel and its eight neighbours: a picture may be laid half a texel off */
  const lo = new Uint8Array(T * 3), hi = new Uint8Array(T * 3);
  for (let j = 0, p = 0; j < H; j++) for (let i = 0; i < W; i++, p++) {
    if (state[p] !== PLANE) continue;
    for (let c = 0; c < 3; c++) {
      let a = 255, b = 0;
      for (let dj = -1; dj <= 1; dj++) { const jj = j + dj; if (jj < 0 || jj >= H) continue; for (let di = -1; di <= 1; di++) { const ii = i + di; if (ii < 0 || ii >= W) continue; const q = jj * W + ii; if (state[q] !== PLANE) continue; const v = B[q * 3 + c]; if (v < a) a = v; if (v > b) b = v; } }
      lo[p * 3 + c] = a; hi[p * 3 + c] = b;
    }
  }
  /* how much pictures of the same open paper, and of the same open desk, differ: that sets how strict the comparison can be.
     Strict is right: a picture that wrongly sees something in front of the plane is outvoted, but a tool that is taken for the
     plane is lost. So the limit is what nine pictures in ten stay within */
  const spread = (sheet) => {
    const dev = new Uint32Array(64); let devN = 0;
    for (let p = 0; p < T; p += 3) {
      if ((where[p] >= 2) !== sheet || where[p] === 1 || state[p] !== PLANE || agree[p] < 230) continue;
      for (let v = 0, o = p * S; v < n; v++, o += 4) {
        if (!U[o]) continue;
        const d = Math.max(lo[p * 3] - U[o], U[o] - hi[p * 3], lo[p * 3 + 1] - U[o + 1], U[o + 1] - hi[p * 3 + 1], lo[p * 3 + 2] - U[o + 2], U[o + 2] - hi[p * 3 + 2], 0);
        dev[d > 63 ? 63 : d]++; devN++;
      }
    }
    let x = 0; for (let acc = 0; x < 63; x++) { acc += dev[x]; if (acc >= 0.9 * devN) break; }
    return devN > 200 ? (sheet ? Math.max(3, Math.min(12, x + 2)) : Math.max(6, Math.min(24, x + 3))) : sheet ? 6 : 14;
  };
  const slackP = spread(true), slackD = spread(false);
  const slack = (p) => (where[p] >= 2 ? slackP * (0.45 + 0.55 * (B[p * 3] * 0.3 + B[p * 3 + 1] * 0.59 + B[p * 3 + 2] * 0.11) / wl) : slackD);
  tell(0.7);
  /* what every picture sees at every texel */
  const masks = []; for (let v = 0; v < n; v++) masks.push(new Uint8Array(T));
  for (let p = 0; p < T; p++) {
    const s = state[p], base = p * S;
    if (s === TOOL) { for (let v = 0, o = base; v < n; v++, o += 4) masks[v][p] = !U[o] ? UNKNOWN : paper(U[o], U[o + 1], U[o + 2]) ? PALE : FRONT; continue; }
    if (s === MIXED && where[p] >= 2) {                    /* no plane known here, but a colour that paper cannot have is the tool */
      for (let v = 0, o = base; v < n; v++, o += 4) masks[v][p] = U[o] && !paper(U[o], U[o + 1], U[o + 2]) ? FRONT : UNKNOWN;
      continue;
    }
    if (s !== PLANE) { for (let v = 0; v < n; v++) masks[v][p] = UNKNOWN; continue; }
    const t = slack(p), l0 = lo[p * 3] - t, l1 = lo[p * 3 + 1] - t, l2 = lo[p * 3 + 2] - t, h0 = hi[p * 3] + t, h1 = hi[p * 3 + 1] + t, h2 = hi[p * 3 + 2] + t;
    for (let v = 0, o = base; v < n; v++, o += 4) {
      const r = U[o]; if (!r) { masks[v][p] = UNKNOWN; continue; }
      masks[v][p] = r >= l0 && r <= h0 && U[o + 1] >= l1 && U[o + 1] <= h1 && U[o + 2] >= l2 && U[o + 2] <= h2 ? BACK : where[p] >= 2 && paper(r, U[o + 1], U[o + 2]) ? PALE : FRONT;
    }
  }
  /* The outline of the tool is soft in a picture: a dot at the edge is part tool, part plane, and the strict comparison calls all
     of them tool, which makes the tool a dot thicker all round. A dot at the edge belongs to the tool only if it differs from the
     plane at least half as much as the tool does just inside. */
  if (edge) {
    const off = (v, q) => {                                /* how far picture v is from the plane at texel q; 255 where the tool lies */
      if (state[q] !== PLANE) return state[q] === TOOL ? 255 : 0;
      const o = q * S + v * 4, r = U[o]; if (!r) return 0;
      return Math.max(lo[q * 3] - r, r - hi[q * 3], lo[q * 3 + 1] - U[o + 1], U[o + 1] - hi[q * 3 + 1], lo[q * 3 + 2] - U[o + 2], U[o + 2] - hi[q * 3 + 2], 0);
    };
    const soft = [];
    for (let v = 0; v < n; v++) {
      const mk = masks[v]; soft.length = 0;
      for (let j = 2; j < H - 2; j++) for (let i = 2, p = j * W + 2; i < W - 2; i++, p++) {
        if ((mk[p] !== FRONT && mk[p] !== PALE) || state[p] !== PLANE) continue;
        if (mk[p - 1] !== BACK && mk[p + 1] !== BACK && mk[p - W] !== BACK && mk[p + W] !== BACK) continue;
        const d = off(v, p); let m = d;
        for (let b = -2; b <= 2 && m < 2 * d; b++) for (let a = -2; a <= 2; a++) { const q = p + b * W + a; if (mk[q] !== FRONT && mk[q] !== PALE) continue; const x = off(v, q); if (x > m) m = x; }
        if (d * 2 < m) soft.push(p);
      }
      for (const p of soft) mk[p] = BACK;
    }
  }
  tell(1);
  return { G, B, state, masks, white, share: inside ? count / inside : 0, slack: [slackP, slackD] };
}
/* An island of "plane" that the tool closes in on all sides in one picture is a white letter, a label or a glint on the tool,
   not a hole through it: a hole of that size could not be told from them. Such islands of at most `most` texels count as a pale
   part of the tool, so that they cut no pits into the shape and keep their own colour. Texels where the picture cannot tell
   belong to the island they touch. Larger islands stay, and so does everything that reaches the paper around the tool:
   whether that is a hole is for the other pictures to say. Returns the number of texels changed. */
export function mend(mask, w, h, most) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p++) if (mask[p] === FRONT || mask[p] === PALE) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) return 0;
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1);
  const bw = x1 - x0 + 1, seen = new Uint8Array(bw * (y1 - y0 + 1)), queue = new Int32Array(seen.length); let mended = 0;
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const p0 = j * w + i;
    if (mask[p0] !== BACK || seen[(j - y0) * bw + i - x0]) continue;
    let head = 0, tail = 0, open = false; queue[tail++] = p0; seen[(j - y0) * bw + i - x0] = 1;
    while (head < tail) {
      const p = queue[head++], ci = p % w, cj = (p - ci) / w;
      if (ci === x0 || ci === x1 || cj === y0 || cj === y1) { open = true; }                 /* reaches the paper around the tool */
      for (let e = 0; e < 4; e++) {
        const ni = ci + (e === 0 ? -1 : e === 1 ? 1 : 0), nj = cj + (e === 2 ? -1 : e === 3 ? 1 : 0);
        if (ni < x0 || ni > x1 || nj < y0 || nj > y1) continue;
        const q = nj * w + ni, m = mask[q];
        if (m === BACK || m === UNKNOWN) { const s = (nj - y0) * bw + ni - x0; if (!seen[s]) { seen[s] = 1; queue[tail++] = q; } }
      }
    }
    if (!open && tail <= most) for (let e = 0; e < tail; e++) if (mask[queue[e]] === BACK) { mask[queue[e]] = PALE; mended++; }
  }
  return mended;
}
/* A thin strip of "plane" in one picture, with something on both sides of it that paper cannot be, is a glint on a rib or along
   an edge of the tool, or a slit too narrow for this to make. Strips of at most `reach` texels across, measured along rows,
   columns and both diagonals, count as a pale part of the tool. A real gap is still cut by the pictures that see it wider.
   Pale things do not count as sides: the shadow next to the tool is pale too, and the tool must not grow into it.
   Returns the number of texels changed. */
export function bridge(mask, w, h, reach) {
  const fill = [], steps = [1, w, w + 1, w - 1];
  for (let j = 0; j < h; j++) for (let i = 0, p = j * w; i < w; i++, p++) {
    if (mask[p] !== FRONT) continue;
    for (let d = 0; d < 4; d++) {
      const di = d === 0 || d === 2 ? 1 : d === 3 ? -1 : 0, dj = d === 0 ? 0 : 1, step = steps[d];
      let run = 0, q = p, qi = i, qj = j, end = -1;
      for (;;) {
        q += step; qi += di; qj += dj; if (qi < 0 || qi >= w || qj >= h) break;
        const t = mask[q];
        if (t === BACK) { if (++run > reach) break; continue; }
        if (run > 0 && t === FRONT) end = q;
        break;
      }
      if (end >= 0) for (let f = p + step; f !== end; f += step) fill.push(f);
    }
  }
  for (const f of fill) mask[f] = PALE;
  return fill.length;
}
/* How far every texel is from the outline of the tool in one picture, in quarters of a texel: more than 0 inside. -128: unknown */
export function outline(mask, w, h) {
  const n = w * h, a = new Uint16Array(n), b = new Uint16Array(n), FAR = 60000;
  for (let p = 0; p < n; p++) { const f = mask[p] === FRONT || mask[p] === PALE; a[p] = f ? 0 : FAR; b[p] = f ? FAR : 0; }
  for (const d of [a, b]) {
    for (let j = 0; j < h; j++) for (let i = 0, p = j * w; i < w; i++, p++) {
      let v = d[p]; if (!v) continue;
      if (i > 0 && d[p - 1] + 3 < v) v = d[p - 1] + 3;
      if (j > 0) { if (d[p - w] + 3 < v) v = d[p - w] + 3; if (i > 0 && d[p - w - 1] + 4 < v) v = d[p - w - 1] + 4; if (i < w - 1 && d[p - w + 1] + 4 < v) v = d[p - w + 1] + 4; }
      d[p] = v;
    }
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1, p = j * w + w - 1; i >= 0; i--, p--) {
      let v = d[p]; if (!v) continue;
      if (i < w - 1 && d[p + 1] + 3 < v) v = d[p + 1] + 3;
      if (j < h - 1) { if (d[p + w] + 3 < v) v = d[p + w] + 3; if (i < w - 1 && d[p + w + 1] + 4 < v) v = d[p + w + 1] + 4; if (i > 0 && d[p + w - 1] + 4 < v) v = d[p + w - 1] + 4; }
      d[p] = v;
    }
  }
  const out = new Int8Array(n);
  for (let p = 0; p < n; p++) {
    if (mask[p] === UNKNOWN) { out[p] = -128; continue; }
    const v = mask[p] === FRONT || mask[p] === PALE ? (b[p] / 3 - 0.5) * 4 : -(a[p] / 3 - 0.5) * 4;
    out[p] = v > 127 ? 127 : v < -127 ? -127 : Math.round(v);
  }
  return out;
}
