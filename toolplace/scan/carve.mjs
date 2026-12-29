/* The shape, cut out of a block of space by the outlines of the tool in all pictures.

   A point of space is looked at from every camera: the ray from the camera through the point ends on the plane of the sheet, and
   the picture says whether there is tool on that ray (ground.mjs). The point is outside the tool when enough pictures see the
   plane behind it. That is a vote, not a veto: one picture in which the tool has the colour of the paper does not cut a hole.

   The block is a grid of nodes, node (i, j, k) at x0 + (i + 0.5) v, (j + 0.5) v, z0 + (k + 0.5) v. The result is a number for
   every node, in millimetres: more than 0 inside, about the distance to the surface near it. */

export function block(x0, x1, z0, z1, top, v) {
  return { x0, z0, v, nx: Math.max(2, Math.ceil((x1 - x0) / v)), ny: Math.max(2, Math.ceil(top / v)), nz: Math.max(2, Math.ceil((z1 - z0) / v)) };
}

/* views: [{ C, away, edge: Int8Array from outline(), mask: from plane() }], G: their raster. Returns a function (x, y, z) ->
   millimetres. A point is outside when enough of the pictures that can tell see the plane behind it. How many are enough depends
   on what the other pictures see there: if they see something that cannot be paper (red, black, wood), a few pictures that see
   the plane are believed (`strict`), and the outline is followed closely. If they see something pale that paper or its shadow
   could also look like, a picture that "sees the plane" may be looking at the tool, and more of them are asked for (`share`): a
   white or shiny part is then not eaten away. Never fewer than `need` pictures. A point is inside only if enough pictures can
   tell at all. */
export function measure(views, G, need, share = 0.15, strict = 0.07) {
  const n = views.length, W = G.w, H = G.h, inv = 1 / G.s, ox = -G.x0 * inv - 0.5, oz = -G.z0 * inv - 0.5, maxx = W - 1, maxz = H - 1, K = 32;
  const Cx = Float64Array.from(views, (v) => v.C[0]), Cy = Float64Array.from(views, (v) => v.C[1]), Cz = Float64Array.from(views, (v) => v.C[2]);
  const sc = Float64Array.from(views, (v) => G.s / 4 / v.away), E = views.map((v) => v.edge), M = views.map((v) => v.mask), lows = new Float64Array(K), cap = 31 * G.s * 0.3, least = Math.max(6, Math.round(0.15 * n));
  return (x, y, z) => {
    let inf = 0, front = 0, pale = 0; for (let i = 0; i < K; i++) lows[i] = 1e9;
    for (let v = 0; v < n; v++) {
      const h = Cy[v] - y; if (h < 30) continue;
      const s = Cy[v] / h, fx = (Cx[v] + (x - Cx[v]) * s) * inv + ox, fz = (Cz[v] + (z - Cz[v]) * s) * inv + oz;
      if (!(fx >= 0 && fz >= 0 && fx < maxx && fz < maxz)) continue;
      const ix = fx | 0, iz = fz | 0, d = E[v], q = iz * W + ix, a = d[q], b = d[q + 1], c = d[q + W], e = d[q + W + 1];
      if (a === -128 || b === -128 || c === -128 || e === -128) continue;
      const tx = fx - ix, tz = fz - iz, val = ((a + (b - a) * tx) * (1 - tz) + (c + (e - c) * tx) * tz) * sc[v] * h;
      inf++;
      if (val > 0) { front++; if (M[v][tz < 0.5 ? (tx < 0.5 ? q : q + 1) : (tx < 0.5 ? q + W : q + W + 1)] === 3) pale++; }
      if (val < lows[K - 1]) { let i = K - 1; while (i > 0 && lows[i - 1] > val) { lows[i] = lows[i - 1]; i--; } lows[i] = val; }
    }
    if (inf < least) return -cap;
    const p = front ? pale / front : 0, part = p <= 0.15 ? strict : p >= 0.45 ? share : strict + (share - strict) * (p - 0.15) / 0.3;
    const r = lows[Math.min(K, Math.max(need, Math.ceil(part * inf))) - 1];
    return r > cap ? cap : r < -cap ? -cap : r;
  };
}
/* the number for every node. Whole blocks of nodes far from the surface are filled without looking at each node */
export function cut(views, G, D, { need = 3, share = 0.15, strict = 0.07, tell = () => {} } = {}) {
  const at = measure(views, G, need, share, strict), { nx, ny, nz, v } = D, phi = new Float32Array(nx * ny * nz), S = 4, far = S * v * 0.87 * 1.2;
  let looked = 0;
  for (let bk = 0; bk < nz; bk += S) {
    for (let bj = 0; bj < ny; bj += S) for (let bi = 0; bi < nx; bi += S) {
      const mid = at(D.x0 + (bi + S / 2) * v, (bj + S / 2) * v, D.z0 + (bk + S / 2) * v), whole = Math.abs(mid) > far;
      const i1 = Math.min(nx, bi + S), j1 = Math.min(ny, bj + S), k1 = Math.min(nz, bk + S);
      for (let k = bk; k < k1; k++) for (let j = bj; j < j1; j++) for (let i = bi, p = (k * ny + j) * nx + bi; i < i1; i++, p++) {
        if (whole) phi[p] = mid; else { phi[p] = at(D.x0 + (i + 0.5) * v, (j + 0.5) * v, D.z0 + (k + 0.5) * v); looked++; }
      }
    }
    tell(bk / nz);
  }
  return { phi, looked };
}
/* Evens the numbers out between neighbouring nodes (a quarter, a half, a quarter along each of the three directions), so that
   the surface does not follow the chance of single votes. A flat or gently curved surface stays where it is. */
export function soften(phi, D, rounds = 1) {
  const { nx, ny, nz } = D, n = nx * ny * nz, tmp = new Float32Array(n), sy = nx, sz = nx * ny;
  for (let r = 0; r < rounds; r++) {
    for (let p = 0; p < n; p++) { const i = p % nx; tmp[p] = 0.25 * phi[i > 0 ? p - 1 : p] + 0.5 * phi[p] + 0.25 * phi[i < nx - 1 ? p + 1 : p]; }
    for (let p = 0; p < n; p++) { const j = ((p / nx) | 0) % ny; phi[p] = 0.25 * tmp[j > 0 ? p - sy : p] + 0.5 * tmp[p] + 0.25 * tmp[j < ny - 1 ? p + sy : p]; }
    for (let p = 0; p < n; p++) { const k = (p / sz) | 0; tmp[p] = 0.25 * phi[k > 0 ? p - sz : p] + 0.5 * phi[p] + 0.25 * phi[k < nz - 1 ? p + sz : p]; }
    phi.set(tmp);
  }
  return phi;
}
/* How much of what the pictures show in front of the plane the shape does not account for: of all dots under the block that a
   picture calls "something in front", the part behind which the shape is not (two dots of leeway). Every `every`-th picture is
   asked, and the answer is the share that three quarters of them reach: a part that was lost is missing in every picture, while
   a picture that came out brighter or darker than the others shows "something" all over the paper and must not count. Near 0
   when the shape explains what was seen. Only the plane under the block counts: further out, other things on the desk are in
   front of the plane too. */
export function missed(views, G, phi, D, every = 3) {
  const { nx, ny, nz, v } = D, W = G.w, H = G.h, inv = 1 / G.s, mark = new Uint8Array(W * H), wide = new Uint8Array(W * H);
  let count = 0; for (let p = 0; p < phi.length; p++) if (phi[p] > 0) count++;
  const list = new Int32Array(count); for (let p = 0, o = 0; p < phi.length; p++) if (phi[p] > 0) list[o++] = p;
  const i0 = Math.max(0, Math.floor((D.x0 - G.x0) * inv)), i1 = Math.min(W, Math.ceil((D.x0 + nx * v - G.x0) * inv)), j0 = Math.max(0, Math.floor((D.z0 - G.z0) * inv)), j1 = Math.min(H, Math.ceil((D.z0 + nz * v - G.z0) * inv));
  const shares = [];
  for (let i = 0; i < views.length; i += every) {
    let front = 0, lost = 0;
    const { C, mask } = views[i]; mark.fill(0);
    for (let o = 0; o < count; o++) {
      const p = list[o], ix = p % nx, r = (p - ix) / nx, iy = r % ny, iz = (r - iy) / ny, h = C[1] - (iy + 0.5) * v; if (h < 30) continue;
      const s = C[1] / h, tx = ((C[0] + (D.x0 + (ix + 0.5) * v - C[0]) * s) - G.x0) * inv | 0, tz = ((C[2] + (D.z0 + (iz + 0.5) * v - C[2]) * s) - G.z0) * inv | 0;
      if (tx >= 0 && tz >= 0 && tx < W && tz < H) mark[tz * W + tx] = 1;
    }
    for (let j = 0; j < H; j++) for (let x = 0, p = j * W; x < W; x++, p++) wide[p] = mark[p] | (x > 0 && mark[p - 1]) | (x > 1 && mark[p - 2]) | (x < W - 1 && mark[p + 1]) | (x < W - 2 && mark[p + 2]);
    for (let j = j0; j < j1; j++) for (let x = i0, p = j * W + i0; x < i1; x++, p++) {
      if (mask[p] !== 1 && mask[p] !== 3) continue;
      front++;
      if (!(wide[p] | (j > 0 && wide[p - W]) | (j > 1 && wide[p - 2 * W]) | (j < H - 1 && wide[p + W]) | (j < H - 2 && wide[p + 2 * W]))) lost++;
    }
    if (front) shares.push(lost / front);
  }
  if (!shares.length) return 0;
  shares.sort((a, b) => a - b);
  return shares[Math.floor(0.25 * (shares.length - 1))];
}
/* Air that the shape closes in on all sides, or leaves open only towards the sheet, was seen by no camera: it comes from single
   votes, not from the tool, and would become skin inside the model. It is filled. The air outside is everything that is reached
   from the sides and the top of the block, from node to node along the three directions. Returns how many nodes were filled. */
export function fill(phi, D, level = 0) {
  const { nx, ny, nz, v } = D, sy = nx, sz = nx * ny, n = nx * ny * nz, air = new Uint8Array(n), queue = new Int32Array(n);
  let head = 0, tail = 0, filled = 0;
  for (let p = 0; p < n; p++) if (!(phi[p] > level)) air[p] = 1;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, p = (k * ny + j) * nx; i < nx; i++, p++) {
    if (air[p] === 1 && (i === 0 || k === 0 || i === nx - 1 || k === nz - 1 || j === ny - 1)) { air[p] = 2; queue[tail++] = p; }
  }
  while (head < tail) {
    const p = queue[head++], i = p % nx, j = ((p - i) / nx) % ny, k = (p - i - j * nx) / sz;
    if (i > 0 && air[p - 1] === 1) { air[p - 1] = 2; queue[tail++] = p - 1; }
    if (i < nx - 1 && air[p + 1] === 1) { air[p + 1] = 2; queue[tail++] = p + 1; }
    if (j > 0 && air[p - sy] === 1) { air[p - sy] = 2; queue[tail++] = p - sy; }
    if (j < ny - 1 && air[p + sy] === 1) { air[p + sy] = 2; queue[tail++] = p + sy; }
    if (k > 0 && air[p - sz] === 1) { air[p - sz] = 2; queue[tail++] = p - sz; }
    if (k < nz - 1 && air[p + sz] === 1) { air[p + sz] = 2; queue[tail++] = p + sz; }
  }
  for (let p = 0; p < n; p++) if (air[p] === 1) { phi[p] = level + 0.25 * v; filled++; }
  return filled;
}
/* Keeps what is the tool: the largest piece whose middle is over the sheet or near it, and with it every piece that is at least
   `share` of its size. Nodes count as solid above `level`. Returns the box of what is kept, or null if there is nothing */
export function keep(phi, D, { reachX = 200, reachZ = 160, share = 0.1, level = 0 } = {}) {
  const { nx, ny, nz, v } = D, n = nx * ny * nz, label = new Int32Array(n), queue = new Int32Array(n), sx = nx, sy = nx * ny, pieces = [];
  for (let p0 = 0; p0 < n; p0++) {
    if (!(phi[p0] > level) || label[p0]) continue;
    const id = pieces.length + 1; let head = 0, tail = 0, mx = 0, mz = 0; const box = [nx, ny, nz, 0, 0, 0];
    label[p0] = id; queue[tail++] = p0;
    while (head < tail) {
      const p = queue[head++], i = p % nx, j = ((p - i) / nx) % ny, k = (p - i - j * nx) / sy;
      mx += i; mz += k;
      if (i < box[0]) box[0] = i; if (j < box[1]) box[1] = j; if (k < box[2]) box[2] = k; if (i > box[3]) box[3] = i; if (j > box[4]) box[4] = j; if (k > box[5]) box[5] = k;
      if (i > 0 && phi[p - 1] > level && !label[p - 1]) { label[p - 1] = id; queue[tail++] = p - 1; }
      if (i < nx - 1 && phi[p + 1] > level && !label[p + 1]) { label[p + 1] = id; queue[tail++] = p + 1; }
      if (j > 0 && phi[p - sx] > level && !label[p - sx]) { label[p - sx] = id; queue[tail++] = p - sx; }
      if (j < ny - 1 && phi[p + sx] > level && !label[p + sx]) { label[p + sx] = id; queue[tail++] = p + sx; }
      if (k > 0 && phi[p - sy] > level && !label[p - sy]) { label[p - sy] = id; queue[tail++] = p - sy; }
      if (k < nz - 1 && phi[p + sy] > level && !label[p + sy]) { label[p + sy] = id; queue[tail++] = p + sy; }
    }
    const cx = D.x0 + (mx / tail + 0.5) * v, cz = D.z0 + (mz / tail + 0.5) * v;
    pieces.push({ id, size: tail, box, near: Math.abs(cx) <= reachX && Math.abs(cz) <= reachZ });
  }
  const most = pieces.reduce((m, p) => (p.near && p.size > m ? p.size : m), 0);
  if (!most) return null;
  const kept = new Uint8Array(pieces.length + 1), box = [nx, ny, nz, 0, 0, 0]; let size = 0, count = 0;
  for (const p of pieces) if (p.near && p.size >= share * most) { kept[p.id] = 1; size += p.size; count++; for (let c = 0; c < 3; c++) { box[c] = Math.min(box[c], p.box[c]); box[c + 3] = Math.max(box[c + 3], p.box[c + 3]); } }
  for (let p = 0; p < n; p++) if (phi[p] > level && !kept[label[p]]) phi[p] = Math.min(phi[p], level - 0.25 * v);
  return { size, kept: count, pieces: pieces.length, box, x: [D.x0 + box[0] * v, D.x0 + (box[3] + 1) * v], y: [box[1] * v, (box[4] + 1) * v], z: [D.z0 + box[2] * v, D.z0 + (box[5] + 1) * v] };
}