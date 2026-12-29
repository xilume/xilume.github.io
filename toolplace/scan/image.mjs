/* Small tools for pictures held in typed arrays. No canvas, no DOM: the same code runs in a worker and in Node.
   A picture is { width, height, data } with data as RGBA bytes, row by row, as a canvas gives it. */

/* brightness of every pixel, 0 to 255 */
export function luma(data, n) {
  const out = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29 + 128) >> 8;
  return out;
}

/* a grey picture made smaller by a whole factor, every new pixel the mean of k x k old ones */
export function shrink(src, w, h, k) {
  const W = Math.floor(w / k), H = Math.floor(h / k), out = new Uint8Array(W * H), row = new Uint32Array(W), d = k * k;
  for (let y = 0; y < H; y++) {
    row.fill(0);
    for (let j = 0; j < k; j++) {
      let p = (y * k + j) * w;
      for (let x = 0; x < W; x++) { let s = 0; for (let i = 0; i < k; i++) s += src[p++]; row[x] += s; }
    }
    for (let x = 0; x < W; x++) out[y * W + x] = (row[x] + (d >> 1)) / d;
  }
  return { data: out, width: W, height: H };
}

/* the same for colour: RGBA in, RGB bytes out */
export function shrinkRGB(data, w, h, k) {
  const W = Math.floor(w / k), H = Math.floor(h / k), out = new Uint8Array(W * H * 3), d = k * k, half = d >> 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < k; j++) { let p = ((y * k + j) * w + x * k) * 4; for (let i = 0; i < k; i++, p += 4) { r += data[p]; g += data[p + 1]; b += data[p + 2]; } }
    const o = (y * W + x) * 3; out[o] = (r + half) / d; out[o + 1] = (g + half) / d; out[o + 2] = (b + half) / d;
  }
  return { data: out, width: W, height: H };
}

/* 1 2 1 blur in both directions */
export function soften(src, w, h) {
  const tmp = new Uint16Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const o = y * w; tmp[o] = src[o] * 3 + src[o + 1]; for (let x = 1; x < w - 1; x++) tmp[o + x] = src[o + x - 1] + 2 * src[o + x] + src[o + x + 1]; tmp[o + w - 1] = src[o + w - 2] + 3 * src[o + w - 1]; }
  for (let y = 0; y < h; y++) { const a = Math.max(0, y - 1) * w, b = y * w, c = Math.min(h - 1, y + 1) * w; for (let x = 0; x < w; x++) out[b + x] = (tmp[a + x] + 2 * tmp[b + x] + tmp[c + x] + 8) >> 4; }
  return out;
}

/* how sharp a small grey picture is: mean squared gradient. Only to compare pictures of the same thing */
export function sharpness(src, w, h) {
  let s = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1, p = y * w + 1; x < w - 1; x++, p++) { const gx = src[p + 1] - src[p - 1], gy = src[p + w] - src[p - w]; s += gx * gx + gy * gy; }
  return s / ((w - 2) * (h - 2));
}

/* grey value between pixels; pixel centres are at whole numbers */
export function sample(src, w, h, x, y) {
  if (x < 0) x = 0; else if (x > w - 1.001) x = w - 1.001;
  if (y < 0) y = 0; else if (y > h - 1.001) y = h - 1.001;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = y0 * w + x0;
  return (src[p] * (1 - fx) + src[p + 1] * fx) * (1 - fy) + (src[p + w] * (1 - fx) + src[p + w + 1] * fx) * fy;
}

/* squared distance of every pixel to the nearest pixel where mask is not zero (Felzenszwalb and Huttenlocher), then the root */
export function distance(mask, w, h, out) {
  const INF = 1e12, n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = out || new Float32Array(w * h);
  const pass = (len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s > z[k]) break; k--; }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = mask[y * w + x] ? 0 : INF;
    pass(h);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) f[x] = g[o + x];
    pass(w);
    for (let x = 0; x < w; x++) g[o + x] = Math.sqrt(d[x]);
  }
  return g;
}

/* signed distance to the outline of a mask, in pixels: above zero inside. `free` marks pixels that are neither in nor out (they count as inside
   but nothing is measured from them) */
export function signedDistance(mask, w, h) {
  const n = w * h, inv = new Uint8Array(n);
  let any = 0, all = 1;
  for (let i = 0; i < n; i++) { inv[i] = mask[i] ? 0 : 1; if (mask[i]) any = 1; else all = 0; }
  const out = new Float32Array(n);
  if (!any) return out.fill(-1e4);
  if (all) return out.fill(1e4);
  const a = distance(inv, w, h), b = distance(mask, w, h);        /* a: for pixels inside, how far to the nearest pixel outside */
  for (let i = 0; i < n; i++) out[i] = mask[i] ? a[i] - 0.5 : 0.5 - b[i];
  return out;
}

/* connected parts of a mask (4 neighbours). Returns labels (0: not in the mask) and the size of every part */
export function parts(mask, w, h) {
  const n = w * h, lab = new Int32Array(n), size = [0], stack = new Int32Array(n);
  let next = 0;
  for (let s = 0; s < n; s++) {
    if (!mask[s] || lab[s]) continue;
    let top = 0, count = 0; next++; stack[top++] = s; lab[s] = next;
    while (top) {
      const p = stack[--top], x = p % w; count++;
      if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = next; stack[top++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = next; stack[top++] = p + 1; }
      if (p >= w && mask[p - w] && !lab[p - w]) { lab[p - w] = next; stack[top++] = p - w; }
      if (p < n - w && mask[p + w] && !lab[p + w]) { lab[p + w] = next; stack[top++] = p + w; }
    }
    size.push(count);
  }
  return { labels: lab, size };
}

/* the k-th smallest of the first n values of a small array; the array is reordered */
export function select(a, n, k) {
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const pivot = a[(lo + hi) >> 1]; let i = lo, j = hi;
    while (i <= j) { while (a[i] < pivot) i++; while (a[j] > pivot) j--; if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
    if (k <= j) hi = j; else if (k >= i) lo = i; else break;
  }
  return a[k];
}
export const median = (list) => { const a = Float64Array.from(list); return a.length ? select(a, a.length, a.length >> 1) : NaN; };
