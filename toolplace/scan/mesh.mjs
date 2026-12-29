/* The skin of the shape: a net of triangles, closed, flat where the tool stands on the sheet.

   skin()   lays the net through the places where the numbers of carve.mjs change sign, one corner for every small cube of nodes
            that the surface passes through
   smooth() takes out the steps of the grid without letting the shape shrink
   thin()   takes corners away where the surface is flat anyway, until few enough triangles are left

   Positions are millimetres, y up, the sheet at y = 0. Triangles are counter-clockwise seen from outside. */

/* phi: a number for every node of the block D, more than `level` inside. Returns { pos, tri, base }; base marks the corners that
   lie on the sheet */
export function skin(phi, D, level = 0) {
  const { nx, ny, nz, v } = D, X = nx + 2, Y = ny + 2, Z = nz + 2, XY = X * Y, P = new Float32Array(X * Y * Z).fill(-1);
  /* one layer of outside all round, and under the sheet the mirror of the first layer: the surface then crosses exactly at y = 0 */
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
    const from = (k * ny + j) * nx, to = ((k + 1) * Y + j + 1) * X + 1;
    for (let i = 0; i < nx; i++) P[to + i] = phi[from + i] - level;
  }
  for (let k = 1; k <= nz; k++) for (let i = 1; i <= nx; i++) { const a = P[(k * Y + 1) * X + i]; P[k * XY + i] = a > 0 ? -a : -1; }
  const cell = new Int32Array(X * Y * Z).fill(-1), pos = [], base = [];
  const off = [0, 1, X, X + 1, XY, XY + 1, XY + X, XY + X + 1];
  const ends = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7], s = new Float32Array(8);
  for (let c = 0; c < Z - 1; c++) for (let b = 0; b < Y - 1; b++) for (let a = 0, p = (c * Y + b) * X; a < X - 1; a++, p++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { s[q] = P[p + off[q]]; if (s[q] > 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (let e = 0; e < 24; e += 2) {
      const q0 = ends[e], q1 = ends[e + 1];
      if ((s[q0] > 0) === (s[q1] > 0)) continue;
      const t = s[q0] / (s[q0] - s[q1]);
      x += (q0 & 1) + t * ((q1 & 1) - (q0 & 1)); y += ((q0 >> 1) & 1) + t * (((q1 >> 1) & 1) - ((q0 >> 1) & 1)); z += ((q0 >> 2) & 1) + t * (((q1 >> 2) & 1) - ((q0 >> 2) & 1)); n++;
    }
    cell[p] = pos.length / 3;
    pos.push(D.x0 + (a - 0.5 + x / n) * v, b === 0 ? 0 : Math.max(0, (b - 0.5 + y / n) * v), D.z0 + (c - 0.5 + z / n) * v);
    base.push(b === 0 ? 1 : 0);
  }
  const tri = [];
  const quad = (a, b, c, d, turn) => { if (turn) tri.push(a, d, c, a, c, b); else tri.push(a, b, c, a, c, d); };
  for (let c = 1; c < Z - 1; c++) for (let b = 1; b < Y - 1; b++) for (let a = 0, p = (c * Y + b) * X; a < X - 1; a++, p++) {
    const s0 = P[p] > 0;
    if (s0 !== (P[p + 1] > 0)) quad(cell[p - X - XY], cell[p - XY], cell[p], cell[p - X], !s0);
  }
  for (let c = 1; c < Z - 1; c++) for (let b = 0; b < Y - 1; b++) for (let a = 1, p = (c * Y + b) * X + 1; a < X - 1; a++, p++) {
    const s0 = P[p] > 0;
    if (s0 !== (P[p + X] > 0)) quad(cell[p - 1 - XY], cell[p - XY], cell[p], cell[p - 1], s0);
  }
  for (let c = 0; c < Z - 1; c++) for (let b = 1; b < Y - 1; b++) for (let a = 1, p = (c * Y + b) * X + 1; a < X - 1; a++, p++) {
    const s0 = P[p] > 0;
    if (s0 !== (P[p + XY] > 0)) quad(cell[p - 1 - X], cell[p - X], cell[p], cell[p - 1], !s0);
  }
  return { pos: Float64Array.from(pos), tri: Uint32Array.from(tri), base: Uint8Array.from(base) };
}

/* which corners every corner is joined to: start[i] .. start[i + 1] in list */
function joins(n, tri) {
  const count = new Uint32Array(n + 1);
  for (let t = 0; t < tri.length; t++) count[tri[t] + 1] += 2;
  for (let i = 0; i < n; i++) count[i + 1] += count[i];
  const list = new Uint32Array(count[n]), at = count.slice(0, n);
  for (let t = 0; t < tri.length; t += 3) for (let e = 0; e < 3; e++) { const a = tri[t + e], b = tri[t + (e + 1) % 3]; list[at[a]++] = b; list[at[b]++] = a; }
  return { start: count, list };
}

/* Smoothing that goes forward and back, so that a round handle stays as thick as it is. Corners on the sheet stay on it */
export function smooth(mesh, rounds = 6) {
  const { pos, tri, base } = mesh, n = pos.length / 3, { start, list } = joins(n, tri), next = new Float64Array(pos.length);
  for (let r = 0; r < rounds * 2; r++) {
    const f = r % 2 ? -0.53 : 0.5;
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, z = 0; const a = start[i], b = start[i + 1];
      if (a === b) { next[i * 3] = pos[i * 3]; next[i * 3 + 1] = pos[i * 3 + 1]; next[i * 3 + 2] = pos[i * 3 + 2]; continue; }
      for (let q = a; q < b; q++) { const o = list[q] * 3; x += pos[o]; y += pos[o + 1]; z += pos[o + 2]; }
      const m = 1 / (b - a);
      next[i * 3] = pos[i * 3] + f * (x * m - pos[i * 3]);
      next[i * 3 + 1] = base[i] ? 0 : Math.max(0, pos[i * 3 + 1] + f * (y * m - pos[i * 3 + 1]));
      next[i * 3 + 2] = pos[i * 3 + 2] + f * (z * m - pos[i * 3 + 2]);
    }
    pos.set(next);
  }
  return mesh;
}

/* Fewer triangles. Every corner remembers the planes of the triangles that met in it; two joined corners are drawn into one where
   that moves the surface least from those planes. A corner on the sheet stays on the sheet. Stops at `target` triangles */
export function thin(mesh, target) {
  const { pos, tri, base } = mesh, nv = pos.length / 3, nf = tri.length / 3;
  if (nf <= target) return mesh;
  const Q = new Float64Array(nv * 10), faces = new Array(nv), liveV = new Uint8Array(nv).fill(1), liveF = new Uint8Array(nf).fill(1), stamp = new Uint32Array(nv);
  for (let i = 0; i < nv; i++) faces[i] = [];
  for (let f = 0; f < nf; f++) {
    const a = tri[f * 3], b = tri[f * 3 + 1], c = tri[f * 3 + 2];
    faces[a].push(f); faces[b].push(f); faces[c].push(f);
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2], ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az, wx = pos[c * 3] - ax, wy = pos[c * 3 + 1] - ay, wz = pos[c * 3 + 2] - az;
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const len = Math.hypot(nx, ny, nz);
    if (len < 1e-12) continue;
    nx /= len; ny /= len; nz /= len; const d = -(nx * ax + ny * ay + nz * az), w = len / 2;
    const q = [nx * nx * w, nx * ny * w, nx * nz * w, nx * d * w, ny * ny * w, ny * nz * w, ny * d * w, nz * nz * w, nz * d * w, d * d * w];
    for (const vtx of [a, b, c]) for (let e = 0; e < 10; e++) Q[vtx * 10 + e] += q[e];
  }
  const q = new Float64Array(10), best = new Float64Array(4);
  const errorAt = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  /* where the two corners u and v are best drawn together, and what it costs: best = [x, y, z, cost] */
  const weigh = (u, v) => {
    for (let e = 0; e < 10; e++) q[e] = Q[u * 10 + e] + Q[v * 10 + e];
    const ux = pos[u * 3], uy = pos[u * 3 + 1], uz = pos[u * 3 + 2], vx = pos[v * 3], vy = pos[v * 3 + 1], vz = pos[v * 3 + 2];
    const take = (x, y, z) => { const c = errorAt(x, y, z); if (c < best[3]) { best[0] = x; best[1] = y; best[2] = z; best[3] = c; } };
    best[3] = Infinity;
    if (base[u] !== base[v]) { if (base[u]) take(ux, uy, uz); else take(vx, vy, vz); return; }
    take(ux, uy, uz); take(vx, vy, vz); take((ux + vx) / 2, (uy + vy) / 2, (uz + vz) / 2);
    if (base[u]) return;
    const a = q[0], b = q[1], c = q[2], d = q[4], e = q[5], f = q[7], det = a * (d * f - e * e) - b * (b * f - e * c) + c * (b * e - d * c);
    if (Math.abs(det) > 1e-9 * (Math.abs(a) + Math.abs(d) + Math.abs(f)) ** 3 && Math.abs(det) > 1e-18) {
      const r0 = -q[3], r1 = -q[6], r2 = -q[8];
      const x = (r0 * (d * f - e * e) - b * (r1 * f - e * r2) + c * (r1 * e - d * r2)) / det;
      const y = (a * (r1 * f - e * r2) - r0 * (b * f - e * c) + c * (b * r2 - r1 * c)) / det;
      const z = (a * (d * r2 - r1 * e) - b * (b * r2 - r1 * c) + r0 * (b * e - d * c)) / det;
      const span = Math.hypot(ux - vx, uy - vy, uz - vz);
      if (y >= 0 && Math.hypot(x - (ux + vx) / 2, y - (uy + vy) / 2, z - (uz + vz) / 2) < 2 * span) take(x, y, z);
    }
  };
  /* a heap of pairs, cheapest first; a pair is stale when one of its corners has been moved since */
  const hc = [], hu = [], hv = [], hs = [];
  const push = (cost, u, v) => {
    let i = hc.length; hc.push(cost); hu.push(u); hv.push(v); hs.push(stamp[u] + stamp[v]);
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= cost) break; hc[i] = hc[p]; hu[i] = hu[p]; hv[i] = hv[p]; hs[i] = hs[p]; i = p; }
    hc[i] = cost; hu[i] = u; hv[i] = v; hs[i] = stamp[u] + stamp[v];
  };
  const pop = () => {
    const top = [hc[0], hu[0], hv[0], hs[0]], cost = hc.pop(), u = hu.pop(), v = hv.pop(), st = hs.pop(), n = hc.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hc[c + 1] < hc[c]) c++; if (hc[c] >= cost) break; hc[i] = hc[c]; hu[i] = hu[c]; hv[i] = hv[c]; hs[i] = hs[c]; i = c; }
      hc[i] = cost; hu[i] = u; hv[i] = v; hs[i] = st;
    }
    return top;
  };
  for (let f = 0; f < nf; f++) for (let e = 0; e < 3; e++) { const a = tri[f * 3 + e], b = tri[f * 3 + (e + 1) % 3]; if (a < b) { weigh(a, b); push(best[3], a, b); } }
  const ring = (u) => { const out = []; for (const f of faces[u]) for (let e = 0; e < 3; e++) { const w = tri[f * 3 + e]; if (w !== u && !out.includes(w)) out.push(w); } return out; };
  /* would a triangle turn over or collapse when corner `moved` goes to (x, y, z)? */
  const turns = (moved, other, x, y, z) => {
    for (const f of faces[moved]) {
      const a = tri[f * 3], b = tri[f * 3 + 1], c = tri[f * 3 + 2];
      if (a === other || b === other || c === other) continue;
      const P0 = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], P1 = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]], P2 = [pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]];
      const n0 = cross(P0, P1, P2), M = [x, y, z], n1 = cross(a === moved ? M : P0, b === moved ? M : P1, c === moved ? M : P2);
      const l0 = Math.hypot(n0[0], n0[1], n0[2]), l1 = Math.hypot(n1[0], n1[1], n1[2]);
      if (l1 < 1e-9 || n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0.2 * l0 * l1) return true;
    }
    return false;
  };
  let left = nf;
  while (left > target && hc.length) {
    const [cost, u, v, st] = pop();
    if (!liveV[u] || !liveV[v] || st !== stamp[u] + stamp[v]) continue;
    const ru = ring(u), rv = ring(v); let shared = 0; for (const w of ru) if (rv.includes(w)) shared++;
    let both = 0; for (const f of faces[u]) if (tri[f * 3] === v || tri[f * 3 + 1] === v || tri[f * 3 + 2] === v) both++;
    if (shared !== both || both !== 2) continue;                       /* drawing these two together would pinch the surface */
    weigh(u, v); const x = best[0], y = best[1], z = best[2];
    if (best[3] > cost * 1.0001 + 1e-12) { push(best[3], u, v); continue; }
    if (turns(u, v, x, y, z) || turns(v, u, x, y, z)) continue;
    pos[u * 3] = x; pos[u * 3 + 1] = y; pos[u * 3 + 2] = z; base[u] = base[u] | base[v];
    for (let e = 0; e < 10; e++) Q[u * 10 + e] += Q[v * 10 + e];
    for (const f of faces[v]) {
      if (!liveF[f]) continue;
      const a = tri[f * 3], b = tri[f * 3 + 1], c = tri[f * 3 + 2];
      if (a === u || b === u || c === u) {                             /* the two triangles between u and v go */
        liveF[f] = 0; left--;
        const w = a !== u && a !== v ? a : b !== u && b !== v ? b : c;
        faces[w] = faces[w].filter((g) => g !== f); faces[u] = faces[u].filter((g) => g !== f);
      } else { for (let e = 0; e < 3; e++) if (tri[f * 3 + e] === v) tri[f * 3 + e] = u; faces[u].push(f); }
    }
    faces[v] = []; liveV[v] = 0; stamp[u]++;
    for (const w of ring(u)) { weigh(u, w); push(best[3], u, w); }
  }
  /* what is left, numbered anew */
  const id = new Int32Array(nv).fill(-1), outPos = [], outBase = [], outTri = [];
  for (let f = 0; f < nf; f++) {
    if (!liveF[f]) continue;
    for (let e = 0; e < 3; e++) { const a = tri[f * 3 + e]; if (id[a] < 0) { id[a] = outPos.length / 3; outPos.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]); outBase.push(base[a]); } outTri.push(id[a]); }
  }
  return { pos: Float64Array.from(outPos), tri: Uint32Array.from(outTri), base: Uint8Array.from(outBase) };
}

function cross(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
  return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
}

/* how much space the net encloses (mm3), its surface (mm2), its box, and whether it is closed: every edge is used as often one way
   as the other, so that inside and outside are told apart everywhere */
export function measureMesh(mesh) {
  const { pos, tri } = mesh; let vol = 0, area = 0; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], edges = new Map();
  for (let i = 0; i < pos.length; i += 3) for (let c = 0; c < 3; c++) { if (pos[i + c] < lo[c]) lo[c] = pos[i + c]; if (pos[i + c] > hi[c]) hi[c] = pos[i + c]; }
  const n = pos.length / 3;
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const nrm = cross([pos[a], pos[a + 1], pos[a + 2]], [pos[b], pos[b + 1], pos[b + 2]], [pos[c], pos[c + 1], pos[c + 2]]);
    area += Math.hypot(nrm[0], nrm[1], nrm[2]) / 2;
    vol += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6;
    for (let e = 0; e < 3; e++) { const p = tri[t + e], q = tri[t + (e + 1) % 3], key = p < q ? p * n + q : q * n + p; edges.set(key, (edges.get(key) || 0) + (p < q ? 1 : -1)); }
  }
  let open = 0; for (const c of edges.values()) if (c !== 0) open++;
  return { volume: vol, area, lo, hi, closed: open === 0, corners: n, triangles: tri.length / 3 };
}
