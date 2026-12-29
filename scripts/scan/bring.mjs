/* A maker's own 3D file, made into the standard .glb of a tool on ToolPlace: metres, y up, standing or lying on the paper in y = 0, the origin in the
   middle of a sheet of A4 whose long side runs along x.

     const file = await open(bytes, name, { beside });     bring.read.mjs
     const made = await bring(file, options);              { glb, ply, report }

   No page, no network, no packages: runs in Node (bring.cjs, scripts/test-designs.py). Winding, unit and mount face come from toolplace/mesh.mjs, the
   reader of the page on which makers open their file, so both see the same tool. When a file cannot be used, Stop is thrown with one plain sentence. */
import * as mesh from '../../toolplace/mesh.mjs';
import { SCENE } from '../../toolplace/model-view.mjs';
import { weld, smooth, thin } from './reduce.mjs';
import { glb } from './glb.mjs';
import { open, says, tells, Stop, stop, stuff, web, srgb, r4, n0 } from './bring.read.mjs';
export { open, says, Stop };

export const MOST = { bytes: 900e3, triangles: 60000 };
const RAD = Math.PI / 180, MODULE = 0.0195;          /* how thick the tool module is drawn under a part. The figure is a sketch: never print it */

/* ---------- materials ---------- */
/* those of the tools that Xilume shows, so that a part without colours looks like one of the family */
const coat = { extensions: { KHR_materials_clearcoat: { clearcoatFactor: 0.4, clearcoatRoughnessFactor: 0.3 } } };
const HOUSE = {
  light: () => stuff(web('dfe4ea'), 0, 0.36, coat), dark: () => stuff(web('23272e'), 0, 0.5), mid: () => stuff(web('8f98a5'), 0, 0.46), rubber: () => stuff(web('0d1016'), 0, 0.86),
  steel: () => stuff(web('c9ced4'), 0.95, 0.3), alu: () => stuff(web('a9b1bd'), 1, 0.34), brass: () => stuff(web('c9a14a'), 1, 0.32), wood: () => stuff(web('c79f70'), 0, 0.6)
};
const NAMED = { white: 'f1f3f4', grey: '8f98a5', black: '16181c', red: 'c8281e', orange: 'ee7a1a', yellow: 'f3b50c', green: '1f8f4c', teal: '14877f', blue: '1f56a8', violet: '5b3fa8', brown: '7a5236', beige: 'd9c9a8' };
export const COLOURS = [...Object.keys(HOUSE), ...Object.keys(NAMED)];
/* a word of the command line (--colour orange,black or --colour 2=steel), or six digits */
function called(word) {
  const w = String(word).trim().toLowerCase().replace('gray', 'grey');
  if (HOUSE[w]) return HOUSE[w]();
  return NAMED[w] || /^#?[0-9a-f]{6}$/.test(w) ? stuff(web(NAMED[w] || w), 0, 0.46) : stop(`"${word}" is no colour that is known here: ${COLOURS.join(', ')}, or six digits such as 1f56a8.`);
}
/* Bodies without a colour. Screws, shafts, wires and thin sheet are steel, cables are black, and the housings are light and dark plastic, so that two
   that touch can be told apart. A tool without electricity has a dark handle, because a white one is lost on white paper */
function dress(list, level) {
  const alike = (a, b) => a.n === b.n && Math.abs(a.area - b.area) < 0.01 * a.area, pair = (a, b) => alike(a, b) || (a.size.every((v, c) => Math.abs(v - b.size[c]) < 0.015 * v + 2e-4) && Math.abs(a.area - b.area) < 0.1 * a.area);
  const sort = (b) => {
    const [L, W, H] = b.size, across = b.open ? 1 : 4 * b.vol / b.area, along = b.vol / (Math.PI / 4 * across * across);          /* how thick and how long it would be as a wire; a sheet is half as thick */
    if (L < 0.05 && W < 0.014 && list.filter((x) => alike(x, b)).length > 1) return 'steel';          /* the same small body more than once: a screw, a pin, a nut */
    if (H / W > 0.88 && W < 0.016 && L / W > 2.5 && b.fill > 0.6) return 'steel';
    if (across < 0.0034 && L > 0.025) return 'steel';
    return across < 0.0095 && along > 8 * across && b.fill < 0.3 ? 'rubber' : '';
  };
  const big = list.filter((b) => !(b.look = sort(b))).sort((a, b) => b.seen - a.seen), sum = { light: 0, dark: 0, mid: 0 }, touch = (a, b) => [0, 1, 2].every((c) => a.lo[c] < b.hi[c] + 0.001 && b.lo[c] < a.hi[c] + 0.001);
  big.forEach((b, i) => {
    const twin = big.slice(0, i).find((x) => pair(x, b)); if (!i) b.look = level ? 'light' : 'dark'; else if (twin) b.look = twin.look;          /* two jaws are a pair */
    else {
      const near = { light: 0, dark: 0, mid: 0 }, all = sum.light + sum.dark + sum.mid || 1; for (const o of big.slice(0, i)) if (touch(o, b)) near[o.look] += Math.min(o.seen, 4 * b.seen);
      const cost = (k) => near[k] / (b.seen || 1e-9) + { dark: 0.9, light: 0.7, mid: 2.2 }[k] * sum[k] / all; b.look = ['dark', 'light', 'mid'].sort((p, q) => cost(p) - cost(q))[0];
    }
    sum[b.look] += b.seen;
  });
}

/* ---------- small sums ---------- */
const ONE = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul = (a, b) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
const apply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
const about = {
  x: (a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)], y: (a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)], z: (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1]
};
const turned = (m, X) => { const o = new Float32Array(X.length); for (let i = 0; i < X.length; i += 3) { const x = X[i], y = X[i + 1], z = X[i + 2]; o[i] = m[0] * x + m[1] * y + m[2] * z; o[i + 1] = m[3] * x + m[4] * y + m[5] * z; o[i + 2] = m[6] * x + m[7] * y + m[8] * z; } return o; };
const boxOf = (X) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < X.length; i++) { const c = i % 3; if (X[i] < lo[c]) lo[c] = X[i]; if (X[i] > hi[c]) hi[c] = X[i]; } return [lo, hi]; };
const facing = (X, o) => { const ux = X[o + 3] - X[o], uy = X[o + 4] - X[o + 1], uz = X[o + 5] - X[o + 2], vx = X[o + 6] - X[o], vy = X[o + 7] - X[o + 1], vz = X[o + 8] - X[o + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
const areaOf = (X, o) => Math.hypot(...facing(X, o)) / 2;
const mm1 = (v) => Math.round(v * 10000) / 10;

/* ---------- the surface ---------- */
/* mesh.mjs drops triangles that are none and turns others round. Their order stays, so each one finds its own again, and with it its colour */
const WAYS = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]];
function sound(file, notes) {
  let M; try { M = mesh.build({ positions: Float32Array.from(file.positions), count: file.count, format: file.format, unit: file.unit, bytes: file.bytes, badFaces: file.badFaces, perhapsCut: file.perhapsCut }); } catch (e) { throw e instanceof mesh.MeshError ? new Stop(says(e, file.name), tells(e, file.name)) : e; }
  const { T, idx, v } = M, p = file.positions, far = 2.5e-5 * M.diag, own = new Int32Array(T), way = new Uint8Array(T), near = (h, o) => Math.abs(v[h] - p[o]) <= far && Math.abs(v[h + 1] - p[o + 1]) <= far && Math.abs(v[h + 2] - p[o + 2]) <= far;
  for (let t = 0, s = 0; t < T; t++, s++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3; let q = 6;
    for (; s < file.count; s++) { const o = s * 9; for (q = 0; q < 6; q++) { const w = WAYS[q]; if (near(a, o + w[0] * 3) && near(b, o + w[1] * 3) && near(c, o + w[2] * 3)) break; } if (q < 6) break; }
    if (q > 5) { notes.push('the colours in the file could not be matched with its surface'); return { M, own: null, way }; }
    own[t] = s; way[t] = q;
  }
  return { M, own, way };
}
/* The bodies: surfaces that hang together. A surface with gaps in it is taken as one with the others of its part, or each face of a bad export would be a body */
function bodies(M, group) {
  const { T, idx } = M, H = T * 3, up = Int32Array.from({ length: T }, (_, t) => t), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }; let size = 1024; while (size < H) size *= 2;
  const head = new Int32Array(size).fill(-1), next = new Int32Array(H), one = new Int32Array(H), two = new Int32Array(H).fill(-1), n = new Uint8Array(H), A = new Uint32Array(H), B = new Uint32Array(H); let E = 0;
  for (let h = 0; h < H; h++) {
    const t = h - h % 3, x = idx[h], y = idx[t + (h + 1) % 3], a = x < y ? x : y, b = x < y ? y : x, k = ((Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0) & (size - 1); let e = head[k]; while (e >= 0 && (A[e] !== a || B[e] !== b)) e = next[e];
    if (e < 0) { e = E++; A[e] = a; B[e] = b; next[e] = head[k]; head[k] = e; one[e] = h; n[e] = 1; } else { if (n[e] === 1) two[e] = h; if (n[e] < 250) n[e]++; }
  }
  const first = (e) => (one[e] / 3) | 0, other = (e) => (two[e] / 3) | 0, apart = (e) => group && group[first(e)] !== group[other(e)];
  for (let e = 0; e < E; e++) if (n[e] === 2 && !apart(e)) up[find(first(e))] = find(other(e));
  const open = new Set(), loose = new Map(); for (let e = 0; e < E; e++) if (n[e] === 1 || (n[e] === 2 && apart(e))) open.add(find(first(e)));
  for (const r of open) { const g = group ? group[r] : 0; if (loose.has(g)) up[find(r)] = find(loose.get(g)); else loose.set(g, r); }
  const of = new Int32Array(T), name = new Map(); for (let t = 0; t < T; t++) { const r = find(t); if (!name.has(r)) name.set(r, name.size); of[t] = name.get(r); } return { of, count: name.size, open: new Set([...open].map((r) => name.get(find(r)))) };
}
/* the light on the corners: smooth round a curve, sharp at an edge of more than `deg` degrees, never from one body to the next. A flat face stays flat beside a small rounding */
function creased(M, of, deg) {
  const { T, V, idx, nrm, faceOf, v } = M, cos = Math.cos(deg * RAD), start = new Uint32Array(V + 2), list = new Uint32Array(T * 3), out = new Float32Array(T * 9), w = new Float32Array(T * 3);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const a = idx[t * 3 + k] * 3, b = idx[t * 3 + (k + 1) % 3] * 3, c = idx[t * 3 + (k + 2) % 3] * 3, ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], l = Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz);
    w[t * 3 + k] = (l ? Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / l))) : 0) * (faceOf[t] >= 0 ? 8 : 1);
  }
  for (let h = 0; h < T * 3; h++) start[idx[h] + 2]++; for (let i = 2; i < V + 2; i++) start[i] += start[i - 1]; for (let h = 0; h < T * 3; h++) list[start[idx[h] + 1]++] = h;
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const p = idx[t * 3 + k], nx = nrm[t * 3], ny = nrm[t * 3 + 1], nz = nrm[t * 3 + 2]; let x = 0, y = 0, z = 0;
    for (let i = start[p]; i < start[p + 1]; i++) { const u = (list[i] / 3) | 0, j = u * 3; if (of[u] === of[t] && nrm[j] * nx + nrm[j + 1] * ny + nrm[j + 2] * nz > cos) { const g = w[list[i]]; x += nrm[j] * g; y += nrm[j + 1] * g; z += nrm[j + 2] * g; } }
    const l = Math.hypot(x, y, z), o = t * 9 + k * 3; if (l > 0) { out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l; } else { out[o] = nx; out[o + 1] = ny; out[o + 2] = nz; }
  }
  return out;
}

/* ---------- what can be seen ---------- */
/* draws the numbers of the triangles into a square picture, seen from the direction d, nearest first */
function draw(X, T, { mid, R }, d, S, depth, who) {
  const h = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]; let ex = [h[1] * d[2] - h[2] * d[1], h[2] * d[0] - h[0] * d[2], h[0] * d[1] - h[1] * d[0]]; const l = Math.hypot(...ex); ex = ex.map((v) => v / l); const ey = [d[1] * ex[2] - d[2] * ex[1], d[2] * ex[0] - d[0] * ex[2], d[0] * ex[1] - d[1] * ex[0]], k = S / (2.002 * R), q = S / 2; depth.fill(-Infinity); who.fill(-1);
  const [a0, a1, a2] = ex.map((v) => v * k), [b0, b1, b2] = ey.map((v) => v * k), [c0, c1, c2] = d, ao = q - (mid[0] * a0 + mid[1] * a1 + mid[2] * a2), bo = q - (mid[0] * b0 + mid[1] * b1 + mid[2] * b2);
  for (let t = 0, i = 0; t < T; t++, i += 9) {
    const x0 = X[i] * a0 + X[i + 1] * a1 + X[i + 2] * a2 + ao, y0 = X[i] * b0 + X[i + 1] * b1 + X[i + 2] * b2 + bo, x1 = X[i + 3] * a0 + X[i + 4] * a1 + X[i + 5] * a2 + ao, y1 = X[i + 3] * b0 + X[i + 4] * b1 + X[i + 5] * b2 + bo, x2 = X[i + 6] * a0 + X[i + 7] * a1 + X[i + 8] * a2 + ao, y2 = X[i + 6] * b0 + X[i + 7] * b1 + X[i + 8] * b2 + bo;
    const left = Math.ceil(Math.min(x0, x1, x2) - 0.5), right = Math.floor(Math.max(x0, x1, x2) - 0.5), low = Math.ceil(Math.min(y0, y1, y2) - 0.5), high = Math.floor(Math.max(y0, y1, y2) - 0.5); if (left > right || low > high) continue;
    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0); if (area < 1e-9 && area > -1e-9) continue; const inv = 1 / area, z0 = X[i] * c0 + X[i + 1] * c1 + X[i + 2] * c2, z1 = X[i + 3] * c0 + X[i + 4] * c1 + X[i + 5] * c2, z2 = X[i + 6] * c0 + X[i + 7] * c1 + X[i + 8] * c2;
    const ax = (y1 - y2) * inv, bx = (y2 - y0) * inv, dz = ax * (z0 - z2) + bx * (z1 - z2);
    for (let y = low; y <= high; y++) {
      let a = ((x1 - left - 0.5) * (y2 - y - 0.5) - (y1 - y - 0.5) * (x2 - left - 0.5)) * inv, b = ((x2 - left - 0.5) * (y0 - y - 0.5) - (y2 - y - 0.5) * (x0 - left - 0.5)) * inv, z = z2 + a * (z0 - z2) + b * (z1 - z2);
      for (let x = left, p = y * S + left; x <= right; x++, p++, a += ax, b += bx, z += dz) if (a >= -1e-7 && b >= -1e-7 && a + b <= 1.0000001 && z > depth[p]) { depth[p] = z; who[p] = t; }
    }
  }
}
const middle = (X) => { const [lo, hi] = boxOf(X), mid = lo.map((v, c) => (v + hi[c]) / 2); let r = 0; for (let i = 0; i < X.length; i += 3) r = Math.max(r, (X[i] - mid[0]) ** 2 + (X[i + 1] - mid[1]) ** 2 + (X[i + 2] - mid[2]) ** 2); return { mid, R: Math.sqrt(r) || 1 }; };
/* n directions, evenly round a ball */
const round = (n) => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.399963, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
/* Which triangles somebody can see from outside. What is inside a housing goes: nobody misses it, and the file stays small. A sliver may fall between
   the dots of the picture: it stays when it touches a triangle that was seen. id: the number of the place of every corner */
function seen(X, T, id) {
  const ball = middle(X), many = T > 300000, S = many ? 800 : 1100, depth = new Float32Array(S * S), who = new Int32Array(S * S), out = new Uint8Array(T);
  for (const d of [[1, 0.001, 0], [-1, 0.001, 0], [0.001, 1, 0], [0.001, -1, 0], [0, 0.001, 1], [0, 0.001, -1], ...round(many ? 60 : 124)]) { draw(X, T, ball, d, S, depth, who); let last = -1; for (let p = 0; p < who.length; p++) if (who[p] !== last) { last = who[p]; if (last >= 0) out[last] = 1; } }
  const fine = 2 * ball.R / S * 2.2, touch = new Set(); for (let t = 0; t < T; t++) if (out[t]) for (let k = 0; k < 3; k++) touch.add(id[t * 3 + k]);
  for (let t = 0; t < T; t++) if (!out[t] && (touch.has(id[t * 3]) || touch.has(id[t * 3 + 1]) || touch.has(id[t * 3 + 2]))) { const o = t * 9, side = (a, b) => Math.hypot(X[o + a] - X[o + b], X[o + a + 1] - X[o + b + 1], X[o + a + 2] - X[o + b + 2]); if (2 * areaOf(X, o) / Math.max(side(0, 3), side(3, 6), side(6, 0), 1e-9) < fine) out[t] = 1; }
  return out;
}
/* how much there is to look at from the place of the camera when the tool is turned by `turn`: edges and joints, in dots of a small picture */
function detail(X, T, of, turn) {
  const S = 420, depth = new Float32Array(S * S), who = new Int32Array(S * S), a = (SCENE.aside - SCENE.turn - turn) * RAD, e = SCENE.above * RAD, N = new Map(), nor = (t) => { let n = N.get(t); if (!n) { n = facing(X, t * 9); const l = Math.hypot(...n) || 1; N.set(t, n = n.map((v) => v / l)); } return n; }; let sum = 0;
  draw(X, T, middle(X), [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], S, depth, who);
  for (let p = S; p < S * S; p++) for (const q of [p - 1, p - S]) if (who[p] !== who[q] && who[p] >= 0 && who[q] >= 0) { const m = nor(who[p]), n = nor(who[q]); if (of[who[p]] !== of[who[q]] || m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0.82) sum++; }
  return sum;
}

/* ---------- how it stands or lies ---------- */
/* the farthest points in many directions: all that can ever touch the table */
function corners(X) {
  const D = round(900), n = D.length, best = new Float64Array(n).fill(-Infinity), at = new Int32Array(n);
  for (let i = 0; i < X.length; i += 3) { const x = X[i], y = X[i + 1], z = X[i + 2]; for (let k = 0; k < n; k++) { const s = D[k][0] * x + D[k][1] * y + D[k][2] * z; if (s > best[k]) { best[k] = s; at[k] = i; } } }
  return [...new Set(at)].map((i) => [X[i], X[i + 1], X[i + 2]]);
}
/* A thing put down on the table tips and rolls until it lies: the edge of its outline under its weight comes down flat, seen from the front and from the side in turn */
function rest(points, weight) {
  let R = ONE, P = points, c = weight;
  for (let k = 0, still = 0; k < 60 && still < 2; k++) {
    const u = k % 2 ? 2 : 0, hull = []; for (const p of [...P].sort((a, b) => a[u] - b[u] || a[1] - b[1])) { while (hull.length > 1 && (hull.at(-1)[u] - hull.at(-2)[u]) * (p[1] - hull.at(-2)[1]) - (hull.at(-1)[1] - hull.at(-2)[1]) * (p[u] - hull.at(-2)[u]) <= 0) hull.pop(); hull.push(p); }
    let i = 0; while (i < hull.length - 2 && hull[i + 1][u] < c[u]) i++; const a = Math.atan2(hull[i + 1][1] - hull[i][1], hull[i + 1][u] - hull[i][u]); if (Math.abs(a) < 2e-4 || Math.abs(a) > 1.5) { still++; continue; } still = 0;
    R = mul(u ? about.x(a) : about.z(-a), R); P = points.map((p) => apply(R, p)); c = apply(R, weight);
  }
  return { R, height: c[1] - Math.min(...P.map((p) => p[1])) };
}
/* of twelve ways to put it down, the one in which it lies lowest */
function lying(X, weight, first) {
  const P = corners(X).map((p) => apply(first, p)), c = apply(first, weight); let best = null;
  for (let k = 0; k < 12; k++) { const r = about.x(k * 30 * RAD), t = rest(P.map((p) => apply(r, p)), apply(r, c)); if (!best || t.height < best.height * 0.97) best = { height: t.height, R: mul(t.R, r) }; }
  return mul(best.R, first);
}
/* the direction in which a surface is longest, and its middle */
function longest(X) {
  let A = 0; const c = [0, 0, 0], S = [0, 0, 0, 0, 0, 0], at = (o, q) => (X[o + q] + X[o + 3 + q] + X[o + 6 + q]) / 3; for (let o = 0; o < X.length; o += 9) { const a = areaOf(X, o); A += a; for (let q = 0; q < 3; q++) c[q] += a * at(o, q); } for (let q = 0; q < 3; q++) c[q] /= A || 1;
  for (let o = 0; o < X.length; o += 9) { const a = areaOf(X, o), p = [0, 1, 2].map((q) => at(o, q) - c[q]); S[0] += a * p[0] * p[0]; S[1] += a * p[0] * p[1]; S[2] += a * p[0] * p[2]; S[3] += a * p[1] * p[1]; S[4] += a * p[1] * p[2]; S[5] += a * p[2] * p[2]; }
  let v = [1, 0.9, 0.8]; for (let k = 0; k < 200; k++) { const w = [S[0] * v[0] + S[1] * v[1] + S[2] * v[2], S[1] * v[0] + S[3] * v[1] + S[4] * v[2], S[2] * v[0] + S[4] * v[1] + S[5] * v[2]], l = Math.hypot(...w) || 1; v = w.map((x) => x / l); }
  const most = v.reduce((a, x) => (Math.abs(x) > Math.abs(a) ? x : a), 0); return { v: most < 0 ? v.map((x) => -x) : v, c };
}
/* room.mjs turns a tool by UNDER under the camera, so that the long side of the paper runs to the right. A long tool points towards the camera far enough to stay in the picture */
const UNDER = -22.6;
function heading(turn, long) { let t = turn + UNDER; if (long > 0.3) { const least = Math.acos(0.3 / long) / RAD, now = ((t + SCENE.turn - SCENE.aside + 90) % 180 + 180) % 180 - 90; if (Math.abs(now) < least) t += (now < 0 ? -least : least) - now; } return t; }

/* The tool module that comes with every electric tool, as it is drawn on Xilume's own (stage/geo.mjs). It goes under the maker's part, so that all tools stand alike */
async function moduleUnder() {
  const { buildModule } = await import('../../stage/geo.mjs'), { materials } = await import('../../stage/rig.mjs'), g = buildModule(materials()), X = [], N = [], m = [], mats = [], at = new Map(); g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh) return; const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, e = o.matrixWorld.elements, s = o.material;
    if (!at.has(s)) { const glow = s.emissive.clone().multiplyScalar(s.emissiveIntensity).toArray(); at.set(s, mats.length); mats.push(stuff(s.color.toArray(), r4(s.metalness), r4(s.roughness), glow.some((v) => v > 0) ? { emissiveFactor: glow.map(r4) } : {})); }
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = n.getX(i), b = n.getY(i), c = n.getZ(i); for (let r = 0; r < 3; r++) { X.push(e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]); N.push(e[r] * a + e[4 + r] * b + e[8 + r] * c); } if (i % 3 === 0) m.push(at.get(s)); }
  });
  return { X: Float32Array.from(X), N: Float32Array.from(N), m, mats, T: m.length };
}

/* where a body sits on an electric tool, so that somebody can tell which one is number 3 */
const along = (from, to) => (to - from > 0.6 ? 'the whole length' : from + to < 0.66 ? 'at the mount' : from + to > 1.34 ? 'at the far end' : 'in the middle');

/* ---------- from the file to the sheet ---------- */
/* o: slug · level (0: no electricity; 1, 2: on a tool module) · unit, scale · up ('z', '-y' …: which way of the file is up) · side and quarter (what the
   maker chose on the page) · how ('stand', 'hang', 'lie') · turn, roll (degrees) · module (false: the file has one) · colours ('orange,black', '2=steel') ·
   grip, work (places in the frame of the tool or of the sheet, metres) · points · picture (makes a picture smaller) · most ·
   check (true: only the unit and the size, for a first look) */
export async function bring(file, o = {}) {
  const notes = [...file.notes], level = o.level === undefined || o.level === null ? 2 : +o.level, { M, own, way } = sound(file, notes), { T } = M;

  /* the unit */
  let { unit, sure, from } = mesh.proposeUnit(M); const across = Math.max(M.max[0] - M.min[0], M.max[1] - M.min[1], M.max[2] - M.min[2]);
  if (o.unit) { if (!mesh.UNITS[o.unit]) stop(`"${o.unit}" is no unit: ${Object.keys(mesh.UNITS).join(', ')}.`); unit = o.unit; sure = true; from = 'you'; }
  else if (file.format === 'glb' && (across > 2.5 || across < 0.004)) { unit = across > 2.5 ? 'mm' : 'm'; sure = false; from = 'size'; }          /* a .glb is in metres; some programs write millimetres all the same */
  const scale = +o.scale || 1, s = mesh.UNITS[unit] * scale, long = across * s * 1000;
  if (!sure) notes.push(`the file does not say its unit. Read in ${unit === 'in' ? 'inches' : unit}, the longest side is ${n0(long)} mm; ${['mm', 'cm', 'in', 'm'].filter((u) => u !== unit).map((u) => [u, across * mesh.UNITS[u] * scale * 1000]).filter(([, v]) => v > 15 && v < 800).map(([u, v]) => `as ${u} ${n0(v)} mm`).join(', ') || 'no other unit gives the size of a tool'}. Another unit: --unit ${unit === 'cm' ? 'in' : 'cm'}`);
  if (long > 1000 || long < 8) { const far = long > 1000 ? Math.round(long / 100) / 10 + ' m' : Math.round(long * 10) / 10 + ' mm'; stop(`${file.name} would be ${far} long. Say its unit: --unit mm, cm, m or in.`, { zh: `按 ${file.name} 里的数字，工具有 ${far} 长。请告诉我们文件的单位，或者工具有多长`, en: `By the numbers in ${file.name} the tool is ${far} long. Please tell us the unit of the file, or how long the tool is.` }); }

  /* the frame: that of the tool (z away from the arm), or that of the file. A model made on a sheet of A4 stays as it lies; everything else is put down here */
  const lies = level === 0 && file.format === 'glb' && !o.up && !o.how && Math.abs(M.min[1] * s) < 0.004 && Math.max(-M.min[0], M.max[0], -M.min[2], M.max[2]) * s < 0.4; let P, mount = null;
  if (level > 0) {
    const ranked = mesh.proposeMount(M, unit), side = (i) => { const f = M.faces[i], k = f ? f.n.findIndex((c) => Math.abs(c) > 0.9) : -1; return k < 0 ? '' : (f.n[k] > 0 ? '+' : '-') + 'xyz'[k]; }, SIDES = ['-z', '+z', '-y', '+y', '-x', '+x']; let down = '';
    if (o.up) { const m = /^([-+]?)([xyz])$/i.exec(o.up); if (!m) stop('--up takes x, y, z, -x, -y or -z.'); down = (m[1] === '-' ? '+' : '-') + m[2].toLowerCase(); }
    else if (+o.side > 1) down = SIDES[(SIDES.indexOf(ranked[0].mount.axis || side(ranked[0].mount.face) || SIDES[0]) + +o.side - 1) % 6];          /* the steps of "Turn it over" in toolplace/drop.mjs */
    mount = down ? (ranked.find((r) => r.mount.face !== undefined && r.behind <= 0.02 && side(r.mount.face) === down) || { mount: { axis: down } }).mount : ranked[0].mount; P = mesh.place(M, { unit: s, mount, quarter: +o.quarter || 0 }); mount = mount.axis || side(mount.face);
    if (P.behind > 0.02) notes.push(`${Math.round(P.behind * 100)} % of the part lies behind its mount face. If it stands the wrong way up: --up x, y, z, -x, -y or -z`);
  } else P = { matrix: [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1], metres: s, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const spin = [...P.x, ...P.y, ...P.z];
  if (o.check) { const V = new Float32Array(M.v.length); for (let i = 0; i < V.length; i += 3) V.set(mesh.toTool(P, [M.v[i], M.v[i + 1], M.v[i + 2]]), i); return { report: { name: file.name, unit, unit_from: from, sure, bounds_m: boxOf(V).map((p) => p.map(r4)) } }; }

  /* bodies, light and colours of the file, triangle by triangle */
  const group = file.body && own ? Int32Array.from(own, (k) => file.body[k]) : null, kin = bodies(M, group), pictured = !!(file.images && file.images.length && file.uv && own), scan = pictured && kin.count < 12 && T > 1500, corner = (t, k) => own[t] * 3 + WAYS[way[t]][k];
  const X = new Float32Array(T * 9); for (let h = 0; h < T * 3; h++) { const i = M.idx[h] * 3; X.set(mesh.toTool(P, [M.v[i], M.v[i + 1], M.v[i + 2]]), h * 3); }
  let N = null;
  if (file.normals && own) {
    let odd = 0; N = new Float32Array(T * 9);
    for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const q = corner(t, k) * 3, f = [M.nrm[t * 3], M.nrm[t * 3 + 1], M.nrm[t * 3 + 2]]; let n = [file.normals[q], file.normals[q + 1], file.normals[q + 2]]; const d = n[0] * f[0] + n[1] * f[1] + n[2] * f[2]; if (!(Math.abs(d) > 0.3)) { odd++; n = f; } else if (d < 0) n = n.map((v) => -v); N.set(apply(spin, n), t * 9 + k * 3); }
    if (odd > T * 0.45) N = null;
  }
  if (!N) N = turned(spin, creased(M, kin.of, scan ? 75 : 34));
  const mats = (file.mats || []).map((g) => { const c = { ...g }; delete c.set; delete c.named; return c; }), m = new Int32Array(T).fill(-1), U = pictured ? new Float32Array(T * 6) : null; let C = file.tint && own ? new Float32Array(T * 9) : null;
  if (own) for (let t = 0; t < T; t++) { if (file.mat) m[t] = file.mat[own[t]]; for (let k = 0; k < 3; k++) { const q = corner(t, k); if (U) { U[t * 6 + k * 2] = file.uv[q * 2]; U[t * 6 + k * 2 + 1] = file.uv[q * 2 + 1]; } if (C) for (let c = 0; c < 3; c++) C[t * 9 + k * 3 + c] = file.tint[q * 3 + c]; } }
  /* one grey over everything is what a CAD program writes when nobody chose a colour */
  const used = [...new Set(m)].filter((k) => k >= 0), hue = (k) => mats[k].pbrMetallicRoughness.baseColorFactor, bare = !pictured && !C && new Set(used.map((k) => hue(k).join())).size < 2 && used.every((k) => { const c = hue(k).slice(0, 3).map(srgb); return !mats[k].alphaMode && Math.max(...c) - Math.min(...c) < 0.04; }); if (bare) m.fill(-1);

  /* the module goes under the part, at the place where the arm holds it */
  const under = level > 0 && o.module !== false ? await moduleUnder() : null, lift = under ? MODULE : 0, all = T + (under ? under.T : 0), XX = new Float32Array(all * 9), NN = new Float32Array(all * 9), of = new Int32Array(all), id = new Float64Array(all * 3);
  XX.set(X); NN.set(N); of.set(kin.of); for (let h = 0; h < T * 3; h++) { XX[h * 3 + 2] += lift; id[h] = M.idx[h]; }
  if (under) { XX.set(under.X, T * 9); NN.set(under.N, T * 9); of.fill(kin.count, T); const at = new Map(); for (let h = 0; h < under.T * 3; h++) { const k = [0, 1, 2].map((c) => Math.round(under.X[h * 3 + c] * 1e6)).join(); if (!at.has(k)) at.set(k, M.V + at.size); id[T * 3 + h] = at.get(k); } }

  /* standing, hanging, lying */
  const tall = boxOf(XX), weight = M.centre ? mesh.toTool(P, M.centre) : longest(X).c, how = lies ? 'sheet' : o.how || (level === 0 || tall[1][2] - tall[0][2] > 0.3 ? 'lie' : 'stand'); let R = ONE, turn = o.turn === undefined || o.turn === null ? null : +o.turn, centre = [0, 0, 0], grip = o.grip || null, work = o.work || null; weight[2] += lift;
  if (how === 'stand') R = [1, 0, 0, 0, 0, 1, 0, -1, 0]; else if (how === 'hang') R = [1, 0, 0, 0, 0, -1, 0, 1, 0];
  else if (how === 'lie') {
    let first = [0, 0, 1, 0, 1, 0, -1, 0, 0];          /* z of the tool, from the arm to the far end, runs to the right */
    if (level === 0) { const { v } = longest(X), q = Math.abs(v[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], b = [v[1] * q[2] - v[2] * q[1], v[2] * q[0] - v[0] * q[2], v[0] * q[1] - v[1] * q[0]], l = Math.hypot(...b), z = b.map((x) => x / l), y = [z[1] * v[2] - z[2] * v[1], z[2] * v[0] - z[0] * v[2], z[0] * v[1] - z[1] * v[0]]; first = [...v, ...y, ...z]; }
    if (o.roll === undefined || o.roll === null) R = lying(XX, weight, first); else { first = mul(about.x(+o.roll * RAD), first); R = mul(rest(corners(XX).map((p) => apply(first, p)), apply(first, weight)).R, first); }
  } else if (how !== 'sheet') stop(`"${how}" is no way to put a tool down: stand, hang or lie.`);
  let Y = turned(R, XX);
  if (how === 'sheet') { centre[1] = boxOf(Y)[0][1]; if (turn === null) { const a = grip || [0, 0, 0]; turn = work && (work[0] - a[0]) * 0.8 + (work[2] - a[2]) * 0.6 < 0 ? 180 : 0; } }          /* the hand grips at the back on the left and the working end is in front on the right, as on the other pictures */
  else {
    const b = boxOf(Y); centre = [(b[0][0] + b[1][0]) / 2, b[0][1], (b[0][2] + b[1][2]) / 2];
    if (turn === null && how === 'lie') turn = 12;
    else if (turn === null) {          /* a broad side faces the camera, and of the broad ones that with more to look at */
      const wide = b[1][0] - b[0][0], deep = b[1][2] - b[0][2]; let most = 0;
      for (const q of wide > 1.4 * deep ? [0, 180] : deep > 1.4 * wide ? [90, 270] : [0, 180, 90, 270]) { const n = detail(Y, all, of, 24 + UNDER + q); if (n > 1.12 * most) { most = n; turn = 24 + q; } }
    }
    turn = how === 'lie' ? heading(turn, b[1][0] - b[0][0]) : turn + UNDER;
  }
  for (let i = 0; i < Y.length; i++) Y[i] -= centre[i % 3];
  const spinY = about.y(turn * RAD), W = mul(spinY, R), onSheet = (p) => apply(spinY, apply(R, [p[0], p[1], p[2] + lift]).map((v, k) => v - centre[k])), NY = turned(W, NN); Y = turned(spinY, Y);

  /* what nobody can see goes, except from a scan: there everything is the outside, and only crumbs go */
  const list = Array.from({ length: kin.count }, (_, k) => ({ k, n: 0, area: 0, seen: 0, vol: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], m: -2 }));
  for (let t = 0; t < T; t++) { const b = list[kin.of[t]], i = t * 9; b.n++; b.area += areaOf(X, i); b.vol += (X[i] * (X[i + 4] * X[i + 8] - X[i + 5] * X[i + 7]) - X[i + 1] * (X[i + 3] * X[i + 8] - X[i + 5] * X[i + 6]) + X[i + 2] * (X[i + 3] * X[i + 7] - X[i + 4] * X[i + 6])) / 6; for (let h = 0; h < 9; h++) { const c = h % 3, v = X[i + h]; if (v < b.lo[c]) b.lo[c] = v; if (v > b.hi[c]) b.hi[c] = v; } b.m = b.m === -2 || b.m === m[t] ? m[t] : -3; }
  const largest = Math.max(...list.map((b) => b.area)), keep = scan ? Uint8Array.from({ length: all }, (_, t) => +(t >= T || list[kin.of[t]].area > 0.004 * largest)) : seen(Y, all, id);
  for (let t = 0; t < T; t++) if (keep[t]) list[kin.of[t]].seen += areaOf(X, t * 9);
  for (const b of list) { b.size = b.lo.map((v, c) => b.hi[c] - v).sort((p, q) => q - p); b.vol = Math.abs(b.vol); b.open = kin.open.has(b.k); b.fill = b.vol / Math.max(1e-15, b.size[0] * b.size[1] * b.size[2]); }
  const shown = list.filter((b) => b.seen > 0).sort((a, b) => b.seen - a.seen), plain = C ? [] : shown.filter((b) => b.m === -1); dress(plain, level);
  if (o.colours) for (const [k, w] of String(o.colours).split(',').map((x, i) => { const [a, c] = x.split('='); return c === undefined ? [i + 1, a] : [+a, c]; })) { const b = shown[k - 1]; if (!b) stop(`There is no body number ${k}: ${file.name} has ${shown.length}.`); b.look = String(w).trim(); C = null; if (!plain.includes(b)) plain.push(b); }
  const give = new Map(), look = new Map(); for (const b of plain) { if (!look.has(b.look)) { look.set(b.look, mats.length); mats.push(called(b.look)); } give.set(b.k, look.get(b.look)); } for (let t = 0; t < T; t++) if (give.has(kin.of[t])) m[t] = give.get(kin.of[t]);
  if (m.includes(-1)) { const k = mats.length; mats.push(C ? stuff([1, 1, 1], 0, 0.7) : HOUSE.light()); for (let t = 0; t < T; t++) if (m[t] < 0) m[t] = k; }
  const base = mats.length; if (under) mats.push(...under.mats);

  /* one part for every material */
  const parts = new Map(); for (let t = 0; t < all; t++) { if (!keep[t]) continue; const k = t < T ? m[t] : base + under.m[t - T]; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(t); }
  const textured = (g) => [g, g.pbrMetallicRoughness].some((x) => Object.keys(x).some((k) => /Texture$/.test(k))), pick = (A, t, w) => { const a = new Float32Array(t.length * w); t.forEach((x, i) => a.set(A.subarray(x * w, x * w + w), i * w)); return a; };
  const sorted = [...parts].map(([k, t]) => weld(smooth({ p: pick(Y, t, 9), n: pick(NY, t, 9), u: U && k < base && textured(mats[k]) ? pick(U, t, 6) : null, c: C && k < base ? pick(C, t, 9) : null, i: Uint32Array.from({ length: t.length * 3 }, (_, i) => i) })));
  const made = await squeeze(sorted, [...parts.keys()].map((k) => JSON.parse(JSON.stringify(mats[k]))), file.images || [], { slug: o.slug || 'tool', most: { ...MOST, ...(o.most || {}) }, picture: o.picture, notes, part: level > 0 ? { turn: W.map(r4), at: onSheet([0, 0, 0]).map(r4) } : null });

  /* size and points: of the part alone in its own frame, or as it lies on the sheet */
  const sheet = level === 0, box = boxOf(sheet ? Y : X), size = box[1].map((v, c) => v - box[0][c]); let frame = P;
  if (sheet) { const A = mul(W, spin); frame = { matrix: [A[0] * s, A[3] * s, A[6] * s, 0, A[1] * s, A[4] * s, A[7] * s, 0, A[2] * s, A[5] * s, A[8] * s, 0, ...onSheet([0, 0, 0]), 1], metres: s, x: A.slice(0, 3), y: A.slice(3, 6), z: A.slice(6, 9) }; if (grip) grip = onSheet(grip); if (work) work = onSheet(work); }
  if (!sheet && work && work.some((v, c) => v < box[0][c] - 0.005 || v > box[1][c] + 0.005)) work = null;          /* no place on this tool: work_m says so */
  const pts = mesh.points(M, frame, work ? { kind: 'point', at: work } : null, { count: o.points || 5000 }), where = sheet ? 'metres, y up, origin in the middle of a sheet of A4 in the plane y = 0, its long side along x' : "metres, origin at the centre of the top of the maker's part (tool module not included), z away from the arm";
  const total = shown.reduce((a, b) => a + b.seen, 0), report = {
    name: file.name, format: file.format, unit, unit_from: from, sure, scale, scan: scan || (file.extras && file.extras.toolplace || {}).kind === 'scan', size_mm: (sheet ? [size[0], size[2], size[1]] : size).map(mm1), bounds_m: box.map((p) => p.map(r4)), how, turn: Math.round(((turn % 360) + 360) % 360 * 10) / 10, mount, module: !!under, closed: M.closed,
    triangles: { file: file.count, seen: keep.reduce((a, b) => a + b, 0), written: made.triangles }, bytes: made.glb.length, moved_mm: +(made.moved * 1000).toFixed(3), colours: pictured ? 'picture' : C ? 'points' : bare ? 'house' : 'file', points: pts.n, grip_m: grip && grip.map(r4), work_m: work && work.map(r4),
    bodies: shown.map((b, i) => ({ n: i + 1, share: +(b.seen / total).toFixed(3), size_mm: b.size.map(mm1), at: sheet ? '' : along((b.lo[2] - box[0][2]) / size[2], (b.hi[2] - box[0][2]) / size[2]), look: b.look || 'as in the file' })), hidden: list.length - shown.length, notes
  };
  return { glb: made.glb, ply: mesh.ply(pts, `${o.slug || 'tool'}, right-handed, ${where}`), report };
}

/* As much as needed and no more: edges are merged with a larger and larger step until the file is small enough, then back as far as it goes. Pictures get at most half of the room */
async function squeeze(parts, mats, images, { slug, most, picture, notes, part }) {
  const LIMIT = most.bytes * 0.985, uses = new Map(), seek = (g, f) => { for (const [k, v] of Object.entries(g)) if (v && typeof v === 'object') { if (/Texture$/.test(k) && v.index !== undefined) f(v, k); else seek(v, f); } }; for (const g of mats) seek(g, (v, k) => { if (!uses.has(v.index)) uses.set(v.index, { i: uses.size, k }); v.index = uses.get(v.index).i; });
  const first = [...uses.keys()].map((k) => images[k]), kinds = [...uses.values()].map((u) => u.k), weigh = (p) => p.reduce((n, x) => n + x.bytes.length, 0); let pics = first;
  if (weigh(pics) > LIMIT * 0.55) {
    if (!picture) stop('The pictures in the file are too large for the page, and the program that makes them smaller (sharp) is missing here.');
    for (const [side, quality] of [[2048, 84], [1536, 84], [1280, 82], [1024, 82], [896, 80], [768, 80], [640, 78], [512, 76], [384, 74], [256, 72]]) { pics = await Promise.all(first.map((p, i) => picture(p, side, kinds[i] === 'normalTexture' ? Math.max(quality, 88) : quality))); if (weigh(pics) <= LIMIT * 0.55) { notes.push(`its pictures were made smaller, to at most ${side} dots`); break; } }
  }
  const extras = { up: 'y', unit: 'metre', origin: 'middle of a sheet of A4 in the plane y = 0, long side along x', ...(part ? { part } : {}) }, count = (P) => P.reduce((n, q) => n + q.i.length / 3, 0), write = async (P) => new Uint8Array(await glb({ name: slug, parts: P.map((q, k) => ({ p: q.p, n: q.n, u: q.u, c: q.c, i: q.i, m: k })), materials: mats, images: pics, extras }).arrayBuffer());
  const at = async (P, limit) => { const Q = P.map((q) => (q.i.length >= 36 ? thin(q, limit) : q)); return { Q, limit, bytes: await write(Q), n: count(Q) }; }, fits = (r) => r.bytes.length <= LIMIT && r.n <= most.triangles;
  let best = { Q: parts, limit: 0, bytes: await write(parts), n: count(parts) }, base = parts, low = 0, spent = 0; if (best.n > 20000 || !fits(best)) best = await at(parts, 0.00002);          /* what nobody can see costs nothing */
  while (!fits(best) && best.limit < 0.004) { const over = Math.max(best.bytes.length / LIMIT, best.n / most.triangles); if (over > 3) { base = best.Q; spent += best.limit; } low = best.limit; best = await at(base, best.limit * (over > 3 ? 2 : 1.4)); }
  if (!fits(best)) stop('The shape is too fine to be made small enough for the page. Ask for a simpler export.', { zh: '模型的细节太多，网页上放不下。请导出一个简单一些的', en: 'The model has too much fine detail for a web page. Please export a simpler one.' });
  if (low) for (let k = 0, high = best.limit; k < 3; k++) { const mid = await at(base, Math.sqrt(low * high)); if (fits(mid)) { best = mid; high = mid.limit; } else low = mid.limit; }
  return { glb: best.bytes, triangles: best.n, moved: best.limit + spent };
}
