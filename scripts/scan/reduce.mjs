/* Makes a mesh smaller without a visible difference. Plain arrays in, plain arrays out; no library.
   A part is { p: positions, n: normals, u: uv or null, i: triangle corners }.
     weld(part)                 corners that agree in place, normal and uv become one vertex
     smooth(part)               first, for bristles and wires: one normal for every place
     thin(part, limit)          merges edges as long as the surface moves by less than `limit` metres
   Edges between two smooth faces, edges of the texture and open edges stay where they are: only their points may slide together along them. */

export function weld({ p, n, u, c, i }, near = 0.994) {
  const at = new Map(), P = [], N = [], U = u ? [] : null, C = c ? [] : null, out = new Uint32Array(i.length), q = (v) => Math.round(v * 1e6);
  let k = 0;
  for (let a = 0; a < i.length; a++) {
    const v = i[a], x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], key = q(x) + ',' + q(y) + ',' + q(z), list = at.get(key);
    let hit = -1;
    if (list) for (const w of list) {
      if (N[w * 3] * n[v * 3] + N[w * 3 + 1] * n[v * 3 + 1] + N[w * 3 + 2] * n[v * 3 + 2] < near) continue;
      if (u && (Math.abs(U[w * 2] - u[v * 2]) > 2e-5 || Math.abs(U[w * 2 + 1] - u[v * 2 + 1]) > 2e-5)) continue;
      if (c && (Math.abs(C[w * 3] - c[v * 3]) + Math.abs(C[w * 3 + 1] - c[v * 3 + 1]) + Math.abs(C[w * 3 + 2] - c[v * 3 + 2]) > 0.004)) continue;
      hit = w; break;
    }
    if (hit < 0) { hit = k++; P.push(x, y, z); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); if (u) U.push(u[v * 2], u[v * 2 + 1]); if (c) C.push(c[v * 3], c[v * 3 + 1], c[v * 3 + 2]); if (list) list.push(hit); else at.set(key, [hit]); }
    out[a] = hit;
  }
  /* triangles without area go */
  const T = []; for (let a = 0; a < out.length; a += 3) { const [x, y, z] = [out[a], out[a + 1], out[a + 2]]; if (x !== y && y !== z && z !== x && area(P, x, y, z) > 1e-14) T.push(x, y, z); }
  return pack({ p: P, n: N, u: U, c: C, i: T });
}
/* Bristles, wires and threads: pieces thinner than `max` metres are smooth all round. Nobody sees their edges, and each corner is needed once instead of four times */
export function smooth(part, max = 0.0022, most = 96) {
  const { p, n, u, c, i } = part, V = p.length / 3, up = new Uint32Array(V), at = new Map(), same = new Uint32Array(V), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let v = 0; v < V; v++) { up[v] = v; const k = Math.round(p[v * 3] * 1e6) + ',' + Math.round(p[v * 3 + 1] * 1e6) + ',' + Math.round(p[v * 3 + 2] * 1e6), f = at.get(k); if (f === undefined) { at.set(k, v); same[v] = v; } else { same[v] = f; up[v] = find(f); } }
  for (let a = 0; a < i.length; a += 3) { const r = find(i[a]); up[find(i[a + 1])] = r; up[find(i[a + 2])] = r; }
  const sum = new Map(); for (let a = 0; a < i.length; a += 3) { const r = find(i[a]); let s = sum.get(r); if (!s) sum.set(r, s = { A: 0, t: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); s.A += area(p, i[a], i[a + 1], i[a + 2]); s.t++; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const x = p[i[a + k] * 3 + j]; if (x < s.lo[j]) s.lo[j] = x; if (x > s.hi[j]) s.hi[j] = x; } }
  const thin = new Uint8Array(V); let any = 0; for (const [r, s] of sum) { const L = Math.hypot(s.hi[0] - s.lo[0], s.hi[1] - s.lo[1], s.hi[2] - s.lo[2]); if (s.t <= most && s.A / (Math.PI * L) < max) { thin[r] = 1; any++; } }
  if (!any) return part;
  const N = new Float32Array(V * 3); for (let a = 0; a < i.length; a += 3) { const [x, y, z] = [i[a], i[a + 1], i[a + 2]]; if (!thin[find(x)]) continue; const ux = p[y * 3] - p[x * 3], uy = p[y * 3 + 1] - p[x * 3 + 1], uz = p[y * 3 + 2] - p[x * 3 + 2], vx = p[z * 3] - p[x * 3], vy = p[z * 3 + 1] - p[x * 3 + 1], vz = p[z * 3 + 2] - p[x * 3 + 2], g = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const v of [x, y, z]) for (let k = 0; k < 3; k++) N[same[v] * 3 + k] += g[k]; }
  const out = Float32Array.from(n); for (let v = 0; v < V; v++) if (thin[find(v)]) { const s = same[v] * 3, l = Math.hypot(N[s], N[s + 1], N[s + 2]); if (l > 0) for (let k = 0; k < 3; k++) out[v * 3 + k] = N[s + k] / l; }
  /* nor does anybody see where their picture begins and ends, if that is a small step */
  const U = u && Float32Array.from(u); if (u) for (let v = 0; v < V; v++) { const s = same[v]; if (s !== v && thin[find(v)] && Math.abs(u[v * 2] - u[s * 2]) < 0.02 && Math.abs(u[v * 2 + 1] - u[s * 2 + 1]) < 0.02) { U[v * 2] = U[s * 2]; U[v * 2 + 1] = U[s * 2 + 1]; } }
  return { ...part, p, n: out, u: U, c, i };
}
const area = (p, a, b, c) => { const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2]; return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; };
/* drops vertices nobody uses, and puts the rest in the order in which they are first used */
export function pack({ p, n, u, c, i }) {
  const map = new Int32Array(p.length / 3).fill(-1), out = new Uint32Array(i.length); let k = 0;
  for (let a = 0; a < i.length; a++) { if (map[i[a]] < 0) map[i[a]] = k++; out[a] = map[i[a]]; }
  const take = (s, w) => { if (!s) return null; const d = new Float32Array(k * w); for (let v = 0; v < map.length; v++) if (map[v] >= 0) for (let j = 0; j < w; j++) d[map[v] * w + j] = s[v * w + j]; return d; };
  return { p: take(p, 3), n: take(n, 3), u: take(u, 2), c: take(c, 3), i: out };
}

const NONE = -1, INNER = 0, BORDER = 1, SEAM = 2, FIXED = 3;
const MAY = [[1, 1, 1, 1], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0]];         /* may a vertex of the first kind move onto one of the second */
const TWICE = [[1, 1, 1, 1], [1, 0, 1, 0], [1, 1, 1, 1], [1, 0, 1, 0]];        /* such an edge is seen from both of its triangles */

/* the sum of squared distances to a set of planes, kept as ten numbers and a weight */
const Q = 11;
function plane(q, o, a, b, c, d, w) {
  q[o] += a * a * w; q[o + 1] += b * b * w; q[o + 2] += c * c * w; q[o + 3] += a * b * w; q[o + 4] += a * c * w; q[o + 5] += b * c * w; q[o + 6] += a * d * w; q[o + 7] += b * d * w; q[o + 8] += c * d * w; q[o + 9] += d * d * w; q[o + 10] += w;
}
function error(q, o, x, y, z) {
  const rx = q[o] * x + 2 * (q[o + 3] * y + q[o + 4] * z + q[o + 6]), ry = q[o + 1] * y + 2 * (q[o + 5] * z + q[o + 7]), rz = q[o + 2] * z + 2 * q[o + 8];
  return q[o + 10] > 0 ? Math.abs(rx * x + ry * y + rz * z + q[o + 9]) / q[o + 10] : 0;
}

export function thin(part, limit) {
  const { p } = part, V = p.length / 3; let idx = Uint32Array.from(part.i);
  if (idx.length < 36) return part;
  /* vertices in the same place: a ring of copies that differ in normal or uv */
  const same = new Uint32Array(V), ring = new Uint32Array(V), at = new Map(), q6 = (v) => Math.round(v * 1e6);
  for (let v = 0; v < V; v++) { const k = q6(p[v * 3]) + ',' + q6(p[v * 3 + 1]) + ',' + q6(p[v * 3 + 2]), f = at.get(k); ring[v] = v; if (f === undefined) { at.set(k, v); same[v] = v; } else { same[v] = f; ring[v] = ring[f]; ring[f] = v; } }
  /* open edges, seen by vertex numbers: at a border and along a seam */
  const N = V + 1, edges = new Set(); for (let a = 0; a < idx.length; a += 3) for (let e = 0; e < 3; e++) edges.add(idx[a + e] * N + idx[a + (e + 1) % 3]);
  const next = new Int32Array(V).fill(NONE), prev = new Int32Array(V).fill(NONE);
  for (let a = 0; a < idx.length; a += 3) for (let e = 0; e < 3; e++) { const s = idx[a + e], t = idx[a + (e + 1) % 3]; if (edges.has(t * N + s)) continue; next[s] = next[s] === NONE ? t : s; prev[t] = prev[t] === NONE ? s : t; }
  const kind = new Uint8Array(V);
  for (let v = 0; v < V; v++) {
    if (same[v] !== v) continue;
    if (ring[v] === v) kind[v] = next[v] === NONE && prev[v] === NONE ? INNER : next[v] !== NONE && prev[v] !== NONE && next[v] !== v && prev[v] !== v ? BORDER : FIXED;
    else if (ring[ring[v]] === v) {
      const w = ring[v], ok = [next[v], prev[v]].every((x) => x !== NONE && x !== v) && [next[w], prev[w]].every((x) => x !== NONE && x !== w);
      kind[v] = ok && same[prev[v]] === same[next[w]] && same[next[v]] === same[prev[w]] ? SEAM : FIXED;
    } else kind[v] = FIXED;
  }
  for (let v = 0; v < V; v++) kind[v] = kind[same[v]];
  /* how far a point is from the faces and edges it stands for */
  const quad = new Float64Array(V * Q);
  for (let a = 0; a < idx.length; a += 3) {
    const t = [idx[a], idx[a + 1], idx[a + 2]], [x0, y0, z0] = [p[t[0] * 3], p[t[0] * 3 + 1], p[t[0] * 3 + 2]], ux = p[t[1] * 3] - x0, uy = p[t[1] * 3 + 1] - y0, uz = p[t[1] * 3 + 2] - z0, vx = p[t[2] * 3] - x0, vy = p[t[2] * 3 + 1] - y0, vz = p[t[2] * 3 + 2] - z0;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-20) continue; nx /= l; ny /= l; nz /= l;
    for (const v of t) plane(quad, same[v] * Q, nx, ny, nz, -(nx * x0 + ny * y0 + nz * z0), l / 2);
    for (let e = 0; e < 3; e++) {
      const i0 = t[e], i1 = t[(e + 1) % 3], i2 = t[(e + 2) % 3], k0 = kind[i0], k1 = kind[i1];
      if (!((k0 === BORDER || k0 === SEAM) || (k1 === BORDER || k1 === SEAM)) || next[i0] !== i1) continue;
      const ex = p[i1 * 3] - p[i0 * 3], ey = p[i1 * 3 + 1] - p[i0 * 3 + 1], ez = p[i1 * 3 + 2] - p[i0 * 3 + 2], L = Math.hypot(ex, ey, ez); if (L < 1e-12) continue;
      let a1 = p[i2 * 3] - p[i0 * 3], b1 = p[i2 * 3 + 1] - p[i0 * 3 + 1], c1 = p[i2 * 3 + 2] - p[i0 * 3 + 2]; const d = (a1 * ex + b1 * ey + c1 * ez) / (L * L); a1 -= ex * d; b1 -= ey * d; c1 -= ez * d; const m = Math.hypot(a1, b1, c1); if (m < 1e-12) continue; a1 /= m; b1 /= m; c1 /= m;
      const w = L * L * (k0 === BORDER || k1 === BORDER ? 6 : 1.2), D = -(a1 * p[i0 * 3] + b1 * p[i0 * 3 + 1] + c1 * p[i0 * 3 + 2]);
      plane(quad, same[i0] * Q, a1, b1, c1, D, w); plane(quad, same[i1] * Q, a1, b1, c1, D, w);
    }
  }
  const max = limit * limit, cost = (a, b) => { const o = same[b] * 3; return error(quad, same[a] * Q, p[o], p[o + 1], p[o + 2]); };
  const move = new Uint32Array(V), busy = new Uint8Array(V);
  for (let pass = 0; pass < 60; pass++) {
    /* triangles round every place */
    const start = new Uint32Array(V + 1); for (const v of idx) start[same[v] + 1]++; for (let v = 0; v < V; v++) start[v + 1] += start[v];
    const list = new Uint32Array(idx.length), fill = start.slice(); for (let a = 0; a < idx.length; a++) list[fill[same[idx[a]]]++] = a - a % 3;
    const A = [], B = [], E = [];
    for (let a = 0; a < idx.length; a += 3) for (let e = 0; e < 3; e++) {
      const i0 = idx[a + e], i1 = idx[a + (e + 1) % 3]; if (same[i0] === same[i1]) continue;
      const k0 = kind[i0], k1 = kind[i1], f = MAY[k0][k1], g = MAY[k1][k0]; if (!f && !g) continue;
      if (TWICE[k0][k1] && same[i1] > same[i0]) continue;
      if (k0 === k1 && (k0 === BORDER || k0 === SEAM) && next[i0] !== i1) continue;
      const ef = f ? cost(i0, i1) : Infinity, eg = g ? cost(i1, i0) : Infinity, m = Math.min(ef, eg); if (m > max) continue;
      if (ef <= eg) { A.push(i0); B.push(i1); } else { A.push(i1); B.push(i0); } E.push(m);
    }
    if (!E.length) break;
    const order = Uint32Array.from(E, (_, i) => i).sort((a, b) => E[a] - E[b]), stop = 1.6 * E[order[Math.min(order.length - 1, Math.floor(order.length / 5))]] + 1e-16;
    for (let v = 0; v < V; v++) move[v] = v; busy.fill(0); let done = 0;
    for (const o of order) {
      if (E[o] > stop) break;
      const a = A[o], b = B[o], ra = same[a], rb = same[b]; if (busy[ra] || busy[rb]) continue;
      /* no triangle may turn over */
      let bad = false; const bx = p[rb * 3], by = p[rb * 3 + 1], bz = p[rb * 3 + 2], ax = p[ra * 3], ay = p[ra * 3 + 1], az = p[ra * 3 + 2];
      for (let s = start[ra]; s < start[ra + 1]; s++) {
        const t = list[s], c = [idx[t], idx[t + 1], idx[t + 2]].map((v) => same[move[v]]), j = c.indexOf(ra); if (j < 0) continue; const c1 = c[(j + 1) % 3], c2 = c[(j + 2) % 3]; if (c1 === rb || c2 === rb || c1 === c2) continue;
        const x1 = p[c1 * 3], y1 = p[c1 * 3 + 1], z1 = p[c1 * 3 + 2], ex = p[c2 * 3] - x1, ey = p[c2 * 3 + 1] - y1, ez = p[c2 * 3 + 2] - z1;
        const n0 = [ey * (az - z1) - ez * (ay - y1), ez * (ax - x1) - ex * (az - z1), ex * (ay - y1) - ey * (ax - x1)], n1 = [ey * (bz - z1) - ez * (by - y1), ez * (bx - x1) - ex * (bz - z1), ex * (by - y1) - ey * (bx - x1)];
        const d = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2], l = Math.hypot(...n0) * Math.hypot(...n1); if (d <= 0.35 * l) { bad = true; break; }
      }
      if (bad) continue;
      if (kind[a] === SEAM) { const s0 = ring[a], s1 = ring[b]; move[a] = b; move[s0] = s1; } else move[a] = b;
      for (let j = 0; j < Q; j++) quad[rb * Q + j] += quad[ra * Q + j];
      busy[ra] = busy[rb] = 1; done++;
    }
    if (!done) break;
    /* open edges follow their points */
    for (const loop of [next, prev]) { const old = loop.slice(); for (let v = 0; v < V; v++) { const l = old[v]; if (l === NONE || l === v) continue; const r = move[l]; if (r === v) loop[v] = old[l] !== NONE && old[l] !== v && old[l] !== l ? move[old[l]] : NONE; else loop[v] = r; } }
    const T = []; for (let a = 0; a < idx.length; a += 3) { const x = move[idx[a]], y = move[idx[a + 1]], z = move[idx[a + 2]]; if (same[x] !== same[y] && same[y] !== same[z] && same[z] !== same[x]) T.push(x, y, z); }
    if (T.length === idx.length) break; idx = Uint32Array.from(T);
  }
  return pack({ ...part, i: idx });
}
