/* Draws the pictures of a maker's design from its shape.ply, in the style and at the scale of the tools of pictures.cjs.
   node scripts/render/designs.cjs scripts/toolplace/designs/<slug>      writes <folder>/pictures/ and its pictures.json
   node scripts/render/designs.cjs <folder> --turn 35                    another view angle for the card (default: page.json, else 20)
   node scripts/render/designs.cjs --ply some.ply --out some/dir         any shape file, to look at it before it is listed
   node scripts/render/designs.cjs --ply some.ply --check                numbers only, as JSON; needs no sharp and writes nothing
   node scripts/render/designs.cjs --ply some.ply --out some/dir --bare  a shape that holds its own tool module, as the five tools of Xilume do

   A maker's file holds only the maker's part. The tool module that every tool carries is drawn above it, as on the Publish page.

   A shape file holds points and their directions, no edges. So the solid is rebuilt first: near each point the surface is the
   plane through it; planes of like direction are blended, planes that meet at a corner are cut against each other. The picture
   is then found the way lines.mjs finds it: where a ray passes close by the solid there is an outline, where two planes meet
   on the visible side there is a thin line. Nothing is drawn that the points do not say.

   Pictures, all at 3.2 px per mm with the mount face 8 mm under the top edge:
     day.webp, night.webp                  the card on the wall: lines, seen from 5 degrees above, turned by `turn`
     points-day.webp, points-night.webp    the same view as points, the working part in amber
     line-x.webp, line-y.webp              the two views of the size drawing, seen level along y and along x
   Needs sharp in NODE_PATH to write WebP. Chrome is not needed. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const DEG = Math.PI / 180, K = 3.2, ABOVE = 8, BELOW = 10, BIG = 1e9;
const INK = [11, 19, 38], PAPER = [248, 249, 251], NIGHTLINE = [157, 188, 255], NIGHTBODY = [11, 24, 51];
const LIKE = 0.64;          /* planes less than 50 degrees apart are one surface */
const REACH = 2;            /* a point is felt this far, in units of its room */
const SOFT = 1.0;           /* how far a point's plane is felt, in units of its room */
const BORDER = 0.6;         /* a half plane of points pulls 0.56 to its side */
const VOXELS = 4.5e6;         /* memory: eight numbers per cell while a solid is built */
const MODULE = { r: 30, h: 19.5 };          /* the tool module as toolplace/drop-view.mjs draws it (MOD_R, MOD), in millimetres. Drawn, never lettered */

/* ---------------------------------------------------------------- the file */
const BYTES = { char: 1, int8: 1, uchar: 1, uint8: 1, short: 2, int16: 2, ushort: 2, uint16: 2, int: 4, int32: 4, uint: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };
const READ = { char: 'getInt8', int8: 'getInt8', uchar: 'getUint8', uint8: 'getUint8', short: 'getInt16', int16: 'getInt16', ushort: 'getUint16', uint16: 'getUint16', int: 'getInt32', int32: 'getInt32', uint: 'getUint32', uint32: 'getUint32', float: 'getFloat32', float32: 'getFloat32', double: 'getFloat64', float64: 'getFloat64' };

/* Points in millimetres, directions of length 1, and 1 where a point is on the working part. Throws a sentence a person can read. */
function readPly(buf) {
  const end = buf.indexOf('end_header');
  if (buf.toString('latin1', 0, 3) !== 'ply' || end < 0 || end > 8192) throw new Error('This is not a PLY file.');
  const start = buf.indexOf(10, end) + 1, props = [];
  let format = '', n = 0, mine = false, seen = 0;
  for (const w of buf.toString('latin1', 0, end).split(/\r?\n/).map((l) => l.trim().split(/\s+/))) {
    if (w[0] === 'format') format = w[1];
    else if (w[0] === 'element') {
      mine = w[1] === 'vertex';
      if (mine && seen) throw new Error('The points must be the first element of the PLY file.');
      if (mine) n = +w[2];
      seen++;
    } else if (w[0] === 'property' && mine) {
      if (!BYTES[w[1]]) throw new Error('The PLY file has a point property of a kind that cannot be read: ' + w[1] + '.');
      props.push({ type: w[1], name: w[2] });
    }
  }
  if (!(n >= 50 && n <= 400000)) throw new Error('The PLY file must hold between 50 and 400,000 points.');
  const at = (name) => props.findIndex((p) => p.name === name), want = ['x', 'y', 'z', 'nx', 'ny', 'nz'].map(at), flagAt = at('working_part');
  if (want.slice(0, 3).some((i) => i < 0)) throw new Error('The PLY file has no x, y and z.');
  if (want.slice(3).some((i) => i < 0)) throw new Error('The PLY file has no directions (nx, ny, nz). Save it from the Publish page.');
  const rows = new Float64Array(n * props.length);
  if (format === 'binary_little_endian') {
    const stride = props.reduce((s, p) => s + BYTES[p.type], 0), view = new DataView(buf.buffer, buf.byteOffset + start, buf.length - start);
    if (view.byteLength < n * stride) throw new Error('The PLY file ends before its points do.');
    for (let i = 0, o = 0; i < n; i++) for (let k = 0; k < props.length; k++) { rows[i * props.length + k] = view[READ[props[k].type]](o, true); o += BYTES[props[k].type]; }
  } else if (format === 'ascii') {
    const words = buf.toString('latin1', start).split(/\s+/).filter(Boolean);
    if (words.length < rows.length) throw new Error('The PLY file ends before its points do.');
    for (let i = 0; i < rows.length; i++) rows[i] = +words[i];
  } else throw new Error('The PLY file must be ascii or binary_little_endian.');
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), flag = new Uint8Array(n);
  let bare = 0;
  for (let i = 0; i < n; i++) {
    const r = i * props.length, v = want.map((k) => rows[r + k]);
    if (!v.every(Number.isFinite)) throw new Error('The PLY file holds a value that is not a number.');
    const l = Math.hypot(v[3], v[4], v[5]);
    if (l < 1e-6) bare++;
    for (let c = 0; c < 3; c++) { pos[i * 3 + c] = v[c] * 1000; nor[i * 3 + c] = l < 1e-6 ? 0 : v[3 + c] / l; }
    flag[i] = flagAt >= 0 && rows[r + flagAt] ? 1 : 0;
  }
  if (bare > n * 0.02) throw new Error('The points in the PLY file have no directions. Save it from the Publish page.');
  return { n, pos, nor, flag };
}

/* Box, room of each point, and directions that point out of the solid. */
function measure(c) {
  const n = c.n, P = c.pos, lo = [BIG, BIG, BIG], hi = [-BIG, -BIG, -BIG];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const d = [0, 1, 2].map((k) => Math.max(hi[k] - lo[k], 1e-3));
  /* the sixth nearest neighbour says how much surface a point stands for */
  const cell = Math.max(Math.sqrt(2 * (d[0] * d[1] + d[1] * d[2] + d[2] * d[0]) / n) * 1.6, 1e-3), dims = d.map((v) => Math.floor(v / cell) + 1);
  const key = (i) => { const a = Math.floor((P[i * 3] - lo[0]) / cell), b = Math.floor((P[i * 3 + 1] - lo[1]) / cell), e = Math.floor((P[i * 3 + 2] - lo[2]) / cell); return a + dims[0] * (b + dims[1] * e); };
  const cells = new Map();
  for (let i = 0; i < n; i++) { const k = key(i); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  const room = new Float32Array(n), near = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((P[i * 3] - lo[0]) / cell), b = Math.floor((P[i * 3 + 1] - lo[1]) / cell), e = Math.floor((P[i * 3 + 2] - lo[2]) / cell);
    near.length = 0;
    for (let z = e - 1; z <= e + 1; z++) for (let y = b - 1; y <= b + 1; y++) for (let x = a - 1; x <= a + 1; x++) {
      if (x < 0 || y < 0 || z < 0 || x >= dims[0] || y >= dims[1] || z >= dims[2]) continue;
      const list = cells.get(x + dims[0] * (y + dims[1] * z));
      if (list) for (const j of list) if (j !== i) near.push((P[j * 3] - P[i * 3]) ** 2 + (P[j * 3 + 1] - P[i * 3 + 1]) ** 2 + (P[j * 3 + 2] - P[i * 3 + 2]) ** 2);
    }
    near.sort((p, q) => p - q);
    room[i] = near.length >= 6 ? Math.sqrt(Math.PI * near[5] / 6) : cell;
  }
  const sorted = Float32Array.from(room).sort(), mid = sorted[n >> 1];
  for (let i = 0; i < n; i++) room[i] = Math.min(Math.max(room[i], mid * 0.6), mid * 1.8);
  /* A sheet thinner than the room of its points: its faces lie closer together than anything here can tell apart, and in some
     files they are inside out. Such points are moved to the middle of the sheet and carry half its thickness; which way they
     face no longer matters. (A slot that narrow between thick walls is drawn closed.) */
  const N = c.nor, geo = Float32Array.from(P), thin = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor((P[i * 3] - lo[0]) / cell), b = Math.floor((P[i * 3 + 1] - lo[1]) / cell), e = Math.floor((P[i * 3 + 2] - lo[2]) / cell);
    let low = 0, high = 0, sheet = false;
    for (let z = e - 1; z <= e + 1; z++) for (let y = b - 1; y <= b + 1; y++) for (let x = a - 1; x <= a + 1; x++) {
      if (x < 0 || y < 0 || z < 0 || x >= dims[0] || y >= dims[1] || z >= dims[2]) continue;
      const list = cells.get(x + dims[0] * (y + dims[1] * z));
      if (list) for (const j of list) {
        const dot = N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2];
        if (dot > -0.7 && dot < 0.7) continue;
        const dx = P[j * 3] - P[i * 3], dy = P[j * 3 + 1] - P[i * 3 + 1], dz = P[j * 3 + 2] - P[i * 3 + 2], along = dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2];
        if (dx * dx + dy * dy + dz * dz - along * along > (room[i] * 1.5) ** 2 || Math.abs(along) > room[i] * 1.5) continue;
        if (along < low) low = along; if (along > high) high = along;
        if (dot < 0 && Math.abs(along) < room[i] * 0.6) sheet = true;
      }
    }
    if (!sheet || high - low > room[i] * 1.5) continue;
    thin[i] = Math.max((high - low) / 2, 0.2);
    for (let k = 0; k < 3; k++) geo[i * 3 + k] += N[i * 3 + k] * (low + high) / 2;
  }
  /* a closed surface with outward directions has a positive volume under this sum */
  let out = 0, sheets = 0;
  const m = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  for (let i = 0; i < n; i++) if (thin[i]) sheets++; else out += room[i] * room[i] * ((P[i * 3] - m[0]) * N[i * 3] + (P[i * 3 + 1] - m[1]) * N[i * 3 + 1] + (P[i * 3 + 2] - m[2]) * N[i * 3 + 2]);
  const turned = out < 0;
  if (turned) for (let i = 0; i < n * 3; i++) N[i] = -N[i];
  return Object.assign(c, { lo, hi, room, geo, thin, spacing: mid, turned, sheets });
}

/* ---------------------------------------------------------------- the solid, in the frame of one view */
/* view: { turn, el (degrees), len (mm) }. Screen x is to the right, y up from the middle of the picture, d towards the viewer.
   The tool hangs: mount face up, far end down, as in studio.mjs. */
function place(from, view, shift = true) {
  const n = from.length / 3, to = new Float32Array(n * 3), mid = shift ? (ABOVE - view.len - BELOW) / 2 : 0;
  const ct = Math.cos(view.turn * DEG), st = Math.sin(view.turn * DEG), ce = Math.cos(view.el * DEG), se = Math.sin(view.el * DEG);
  for (let i = 0; i < n; i++) {
    const x = from[i * 3], y = from[i * 3 + 1], z = from[i * 3 + 2], a = x * ct + y * st, b = -x * st + y * ct, h = -z - mid;
    to[i * 3] = a; to[i * 3 + 1] = h * ce - b * se; to[i * 3 + 2] = h * se + b * ce;
  }
  return to;
}

function solid(c, view) {
  const P = place(c.geo, view), N = place(c.nor, view, false), n = c.n, room = c.room, thin = c.thin;
  let reach = 0;
  const lo = [BIG, BIG, BIG], hi = [-BIG, -BIG, -BIG];
  for (let i = 0; i < n; i++) { reach = Math.max(reach, room[i] * REACH); for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
  let vx = Math.max(c.spacing / 4, 0.35), dim;
  for (;;) {
    dim = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k] + 2 * reach) / vx) + 3);
    if (dim[0] * dim[1] * dim[2] <= VOXELS) break;
    vx *= 1.08;
  }
  const o = lo.map((v) => v - reach - vx), [nu, nv, nd] = dim, size = nu * nv * nd;
  const dist = new Float32Array(size).fill(BIG), who = new Int32Array(size).fill(-1);
  /* every cell within reach of point i; d is the fastest index, so one ray is one run of memory */
  const each = (i, fn) => {
    const r = room[i] * REACH, pu = P[i * 3], pv = P[i * 3 + 1], pd = P[i * 3 + 2];
    const u0 = Math.max(0, Math.ceil((pu - r - o[0]) / vx)), u1 = Math.min(nu - 1, Math.floor((pu + r - o[0]) / vx));
    const v0 = Math.max(0, Math.ceil((pv - r - o[1]) / vx)), v1 = Math.min(nv - 1, Math.floor((pv + r - o[1]) / vx));
    const d0 = Math.max(0, Math.ceil((pd - r - o[2]) / vx)), d1 = Math.min(nd - 1, Math.floor((pd + r - o[2]) / vx));
    for (let iv = v0; iv <= v1; iv++) for (let iu = u0; iu <= u1; iu++) {
      const du = o[0] + iu * vx - pu, dv = o[1] + iv * vx - pv, flat = du * du + dv * dv, base = nd * (iu + nu * iv);
      for (let id = d0; id <= d1; id++) { const dd = o[2] + id * vx - pd, r2 = flat + dd * dd; if (r2 <= r * r) fn(base + id, du, dv, dd, r2); }
    }
  };
  /* 1 or -1 when point i belongs to the surface of point a (for two sheet points either way round), else 0 */
  const like = (i, a) => {
    if (a === i) return 1;
    const dot = N[i * 3] * N[a * 3] + N[i * 3 + 1] * N[a * 3 + 1] + N[i * 3 + 2] * N[a * 3 + 2];
    return dot > LIKE ? 1 : dot < -LIKE && thin[i] && thin[a] ? -1 : 0;
  };
  /* 1. the nearest point of every cell; a cell far from every point is not known */
  for (let i = 0; i < n; i++) each(i, (cell, du, dv, dd, r2) => { if (r2 < dist[cell]) { dist[cell] = r2; who[cell] = i; } });
  for (let cell = 0; cell < size; cell++) { const a = who[cell]; if (a >= 0 && dist[cell] > (room[a] * 1.6) ** 2) who[cell] = -1; }
  /* 2. the direction of the surface at every cell: that of the points around it that face like the nearest one.
     rim: a face ends where its points end. A cell with all of them to one side lies past the border; rim is how far past, in mm */
  const mu = new Float32Array(size), mv = new Float32Array(size), md = new Float32Array(size), rim = new Float32Array(size);
  {
    const bu = new Float32Array(size), bv = new Float32Array(size), bd = dist.fill(0);
    for (let i = 0; i < n; i++) {
      const h2 = (room[i] * SOFT) ** 2;
      each(i, (cell, du, dv, dd, r2) => {
        const a = who[cell], s = a < 0 ? 0 : like(i, a);
        if (!s) return;
        const w = Math.exp(-r2 / h2) + 1e-9;
        mu[cell] += w * s * N[i * 3]; mv[cell] += w * s * N[i * 3 + 1]; md[cell] += w * s * N[i * 3 + 2];
        bu[cell] += w * du; bv[cell] += w * dv; bd[cell] += w * dd; rim[cell] += w;
      });
    }
    for (let cell = 0; cell < size; cell++) {
      const a = who[cell];
      if (a < 0) continue;
      const l = Math.hypot(mu[cell], mv[cell], md[cell]) || 1, x = mu[cell] /= l, y = mv[cell] /= l, z = md[cell] /= l;
      const u = bu[cell] / rim[cell], v = bv[cell] / rim[cell], d = bd[cell] / rim[cell], up = u * x + v * y + d * z;
      rim[cell] = Math.hypot(u - up * x, v - up * y, d - up * z) - BORDER * SOFT * room[a];
    }
  }
  /* 3. distance to the surface. Points that face alike are blended; the chord to a point, measured along the mean of the two
     directions, is exact on a plane, a cylinder and a sphere. Points that face otherwise cut (outer corner) or join (inner corner). */
  const num = new Float32Array(size), den = new Float32Array(size), cut = new Float32Array(size).fill(-BIG), join = new Float32Array(size).fill(BIG);
  for (let i = 0; i < n; i++) {
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], h2 = (room[i] * SOFT) ** 2;
    each(i, (cell, du, dv, dd, r2) => {
      const a = who[cell];
      if (a < 0) return;
      const s = like(i, a);
      if (s) {
        const w = Math.exp(-r2 / h2) + 1e-9, x = mu[cell], y = mv[cell], z = md[cell];
        num[cell] += w * (du * (s * nx + x) + dv * (s * ny + y) + dd * (s * nz + z)); den[cell] += w * (1 + s * (nx * x + ny * y + nz * z));
        return;
      }
      if (thin[i] || r2 > (room[i] * 1.5) ** 2) return;          /* the middle of a sheet is not a face of the solid, and a far point no corner */
      const off = du * nx + dv * ny + dd * nz, ax = P[i * 3] - P[a * 3], ay = P[i * 3 + 1] - P[a * 3 + 1], az = P[i * 3 + 2] - P[a * 3 + 2];
      const behind = ax * N[a * 3] + ay * N[a * 3 + 1] + az * N[a * 3 + 2], back = -(ax * nx + ay * ny + az * nz);
      if (behind < 0 && back < 0) { if (off > cut[cell]) cut[cell] = off; } else if (behind > 0 && back > 0) { if (off < join[cell]) join[cell] = off; }
    });
  }
  /* 4. one distance per cell (negative inside), and how far the next plane is: small along an edge of the solid */
  const f = num, edge = den;
  for (let cell = 0; cell < size; cell++) {
    const a = who[cell];
    if (a < 0) { f[cell] = NaN; edge[cell] = 3; continue; }
    const own = thin[a] ? Math.abs(num[cell] / den[cell]) - Math.max(thin[a], vx * 0.7) : num[cell] / den[cell], outer = Math.max(own, cut[cell]);
    edge[cell] = Math.min(3, Math.abs(own - cut[cell]), Math.abs(join[cell] - outer));
    f[cell] = Math.min(Math.max(outer, rim[cell]), join[cell]);
  }
  /* per ray: the run of cells that are known */
  const top = new Int32Array(nu * nv).fill(-1), low = new Int32Array(nu * nv).fill(nd);
  for (let col = 0; col < nu * nv; col++) for (let id = 0; id < nd; id++) if (f[col * nd + id] === f[col * nd + id]) { if (id < low[col]) low[col] = id; top[col] = id; }
  return { P: place(c.pos, view), N, f, edge, top, low, o, vx, nu, nv, nd };
}
/* ---------------------------------------------------------------- one view: what each ray meets */
/* W, H in picture pixels, ss rays per pixel each way. Returns per ray: hit, depth (mm towards the viewer), pass (how close
   the ray came to something it did not hit, mm) and edge (distance to the nearest edge of the solid on the hit surface, mm). */
function look(S, W, H, ss, rise = 0.6) {
  const w = W * ss, h = H * ss, hit = new Uint8Array(w * h), depth = new Float32Array(w * h), pass = new Float32Array(w * h).fill(BIG), edge = new Float32Array(w * h).fill(3);
  const { f, nu, nv, nd, vx, o, top, low } = S, step = 1 / (K * ss);
  for (let py = 0; py < h; py++) {
    const gv = (H / (2 * K) - (py + 0.5) * step - o[1]) / vx, iv = Math.floor(gv), fv = gv - iv;
    if (iv < 0 || iv >= nv - 1) continue;
    for (let px = 0; px < w; px++) {
      const gu = ((px + 0.5) * step - W / (2 * K) - o[0]) / vx, iu = Math.floor(gu), fu = gu - iu;
      if (iu < 0 || iu >= nu - 1) continue;
      const c00 = iu + nu * iv, c10 = c00 + 1, c01 = c00 + nu, c11 = c01 + 1;
      const from = Math.max(top[c00], top[c10], top[c01], top[c11]), to = Math.min(low[c00], low[c10], low[c01], low[c11]);
      if (from < 0) continue;
      const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv, b00 = c00 * nd, b10 = c10 * nd, b01 = c01 * nd, b11 = c11 * nd;
      let least = BIG, close = BIG, before = NaN, lost = -1, at = -1;
      for (let id = from; id >= to; id--) {
        const v = w00 * f[b00 + id] + w10 * f[b10 + id] + w01 * f[b01 + id] + w11 * f[b11 + id];
        if (v !== v) {          /* not known: the ray has left what it passed */
          if (before === before && lost < 0) lost = id + 1;
          if (least < close) close = least;
          least = BIG; before = NaN; continue;
        }
        /* inside. Coming out of the unknown straight into the solid, the ray went through a gap in its skin: the skin is where it was lost */
        if (v < 0) { at = before === before ? id + v / (v - before) : lost >= 0 ? lost : id + 0.5; break; }
        if (v < least) least = v; else if (v > least + rise) { if (least < close) close = least; least = BIG; }
        before = v;
      }
      const i = py * w + px;
      if (at < 0) { if (least < close) close = least; } else {
        hit[i] = 1; depth[i] = o[2] + at * vx;
        const id = Math.min(nd - 2, Math.floor(at)), k = at - id, e = S.edge;
        edge[i] = (1 - k) * (w00 * e[b00 + id] + w10 * e[b10 + id] + w01 * e[b01 + id] + w11 * e[b11 + id]) + k * (w00 * e[b00 + id + 1] + w10 * e[b10 + id + 1] + w01 * e[b01 + id + 1] + w11 * e[b11 + id + 1]);
      }
      pass[i] = close;
    }
  }
  /* a gap smaller than the points can show is closed: it is where two of them stand a little too far apart */
  const gap = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gap[i] = hit[i] ? 0 : 1;
  for (let x = 0; x < w; x++) { gap[x] = gap[(h - 1) * w + x] = 0.5; }
  for (let y = 0; y < h; y++) { gap[y * w] = gap[y * w + w - 1] = 0.5; }
  tidy(gap, w, h, Math.round(5 * K * ss), 0.9);
  for (let i = 0; i < w * h; i++) if (!hit[i] && gap[i] === 0) { hit[i] = 1; depth[i] = depth[i - 1] || depth[i - w] || 0; pass[i] = BIG; }
  /* the same for a pinhole: a ray that went through the skin and met the far wall, with nearer surface on all four sides */
  const fixed = [];
  for (const mm of [0.8, 1.6]) {
    const r = Math.round(mm * K * ss);
    for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
      const i = y * w + x, d = depth[i] + 1.5;
      if (hit[i] && hit[i - r] && hit[i + r] && hit[i - r * w] && hit[i + r * w] && depth[i - r] > d && depth[i + r] > d && depth[i - r * w] > d && depth[i + r * w] > d) fixed.push(i, (depth[i - r] + depth[i + r] + depth[i - r * w] + depth[i + r * w]) / 4);
    }
    for (let k = 0; k < fixed.length; k += 2) { depth[fixed[k]] = fixed[k + 1]; pass[fixed[k]] = BIG; edge[fixed[k]] = 3; }
    fixed.length = 0;
  }
  return { w, h, ss, hit, depth, pass, edge };
}

/* ---------------------------------------------------------------- pictures */
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const RING = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);

/* A stroke shorter than `least` pixels, or a blot, says nothing about the shape: points a few millimetres apart cannot show it. */
function tidy(ink, w, h, least, from = 0.4) {
  const seen = new Uint8Array(w * h), stack = [], part = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || ink[s] < from) continue;
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    part.length = 0; stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w;
      part.push(i);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const ax = x + dx, ay = y + dy, j = ay * w + ax;
        if (ax >= 0 && ay >= 0 && ax < w && ay < h && !seen[j] && ink[j] >= from) { seen[j] = 1; stack.push(j); }
      }
    }
    const long = Math.hypot(x1 - x0, y1 - y0), blot = part.length > 0.3 * (x1 - x0 + 1) * (y1 - y0 + 1);
    if (long < least || (blot && long < 2.5 * least)) for (const i of part) ink[i] = 0;
  }
  /* the soft rim of a stroke that is gone */
  if (from > 0.1) for (let i = 0; i < w * h; i++) if (ink[i] && ink[i] < from && !seen[i]) { const x = i % w; let kept = false; for (const j of [i - 1, i + 1, i - w, i + w, i - 2, i + 2, i - 2 * w, i + 2 * w]) if (j >= 0 && j < w * h && Math.abs(j % w - x) < 3 && ink[j] >= from) kept = true; if (!kept) ink[i] = 0; }
}

/* Lines as in lines.mjs: `outer` and `inner` are half widths in picture pixels, thin is the strength of the inner lines.
   Returns RGBA, not premultiplied. */
function lines(L, W, H, o) {
  const { w, h, ss, hit, depth, pass, edge } = L, ink = new Float32Array(w * h), aa = 1 / (K * ss);
  const wide = 2 * o.outer / K, inside = Math.max(1, Math.round(wide * 0.3 * K * ss)), outside = wide * 0.7, half = o.inner / K, jump = 1.2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let a = pass[i] < BIG ? clamp((outside - pass[i]) / aa + 0.5) : 0;
    if (hit[i] && a < 1) {
      /* the inner third of an outline: next to nothing, or next to something much further away than the surface runs */
      for (const [cx, cy] of RING) {
        const ax = Math.round(x + cx * inside), ay = Math.round(y + cy * inside);
        if (ax < 0 || ay < 0 || ax >= w || ay >= h) { a = 1; break; }
        const j = ay * w + ax;
        if (!hit[j]) { a = 1; break; }
        const bx = Math.round(x - cx * inside), by = Math.round(y - cy * inside), k = by * w + bx, run = bx >= 0 && by >= 0 && bx < w && by < h && hit[k] ? Math.max(0, depth[k] - depth[i]) : 0;
        if (depth[i] - depth[j] - run > jump) { a = 1; break; }
      }
      if (a < 1) a = Math.max(a, o.thin * clamp((half - edge[i]) / aa + 0.5));
    }
    ink[i] = a;
  }
  tidy(ink, w, h, Math.round((o.least || 8) * K * ss));
  const out = new Uint8Array(W * H * 4), n = ss * ss;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, al = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const i = (y * ss + sy) * w + x * ss + sx, a = ink[i], body = hit[i];
      r += o.line[0] * a + o.body[0] * body * (1 - a); g += o.line[1] * a + o.body[1] * body * (1 - a); b += o.line[2] * a + o.body[2] * body * (1 - a);
      al += body ? 1 : a;
    }
    const p = (y * W + x) * 4;
    if (al > 0) { out[p] = Math.round(r / al); out[p + 1] = Math.round(g / al); out[p + 2] = Math.round(b / al); out[p + 3] = Math.round(al / n * 255); }
  }
  return out;
}

/* Points as in studio.mjs: round dots that are larger and brighter where they face the light, amber on the working part.
   A dot behind the solid is left out; a dot that faces away stays faint. */
function dots(c, S, L, W, H, night, dot = 1.25) {
  const ss = 3, w = W * ss, h = H * ss, acc = new Float32Array(w * h * 4), light = [-0.5, 0.55, 0.62].map((v) => v / Math.hypot(0.5, 0.55, 0.62));
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  for (let i = 0; i < c.n; i++) {
    const u = S.P[i * 3], v = S.P[i * 3 + 1], d = S.P[i * 3 + 2], nz = S.N[i * 3 + 2];
    const lx = Math.floor((u + W / (2 * K)) * K * L.ss), ly = Math.floor((H / (2 * K) - v) * K * L.ss);
    if (lx < 0 || ly < 0 || lx >= L.w || ly >= L.h) continue;
    if (L.hit[ly * L.w + lx] && L.depth[ly * L.w + lx] - d > 1.5) continue;
    const lit = clamp(S.N[i * 3] * light[0] + S.N[i * 3 + 1] * light[1] + nz * light[2]);
    let a = nz < 0.02 ? (night ? 0.12 : 0.10) : night ? 0.5 + 0.5 * lit : 0.92 - 0.42 * lit;
    let col = night ? mix([126, 158, 236], [222, 234, 255], lit) : mix([24, 34, 66], [40, 88, 190], lit);
    if (c.flag[i]) { col = night ? [255, 196, 104] : [201, 138, 27]; a = Math.max(a, night ? 0.95 : 0.9); }
    const r = dot * K * (0.8 + 0.55 * lit) / 2 * ss, cx = (u + W / (2 * K)) * K * ss, cy = (H / (2 * K) - v) * K * ss;
    for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(h - 1, Math.ceil(cy + r + 1)); y++) for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(w - 1, Math.ceil(cx + r + 1)); x++) {
      const cover = clamp(r - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + 0.5) * a, p = (y * w + x) * 4;
      if (!cover) continue;
      acc[p] = col[0] * cover + acc[p] * (1 - cover); acc[p + 1] = col[1] * cover + acc[p + 1] * (1 - cover); acc[p + 2] = col[2] * cover + acc[p + 2] * (1 - cover); acc[p + 3] = cover + acc[p + 3] * (1 - cover);
    }
  }
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, al = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) { const p = ((y * ss + sy) * w + x * ss + sx) * 4; r += acc[p]; g += acc[p + 1]; b += acc[p + 2]; al += acc[p + 3]; }
    const p = (y * W + x) * 4;
    if (al > 0) { out[p] = Math.round(r / al); out[p + 1] = Math.round(g / al); out[p + 2] = Math.round(b / al); out[p + 3] = Math.round(al / (ss * ss) * 255); }
  }
  return out;
}

/* The part under its tool module: the part moves down by the height of the module, and the module is added as points of the same
   spacing. Where the top of the part lies against the module neither has a surface, so the two are one solid. */
function carry(raw, step, turned) {
  const { r, h } = MODULE, pos = [], nor = [], flag = [], top = [], sign = turned ? -1 : 1;
  for (let i = 0; i < raw.n; i++) {
    const x = raw.pos[i * 3], y = raw.pos[i * 3 + 1], z = raw.pos[i * 3 + 2], nz = sign * raw.nor[i * 3 + 2];
    if (z < 0.5 && nz < -0.7) { top.push(x, y); if (Math.hypot(x, y) < r) continue; }
    pos.push(x, y, z + h); nor.push(sign * raw.nor[i * 3], sign * raw.nor[i * 3 + 1], nz); flag.push(raw.flag[i]);
  }
  const add = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); flag.push(0); };
  const round = Math.round(2 * Math.PI * r / step), rows = Math.max(2, Math.round(h / step)), count = Math.round(Math.PI * r * r / step / step), near = (1.3 * step) ** 2;
  for (let i = 0; i < round; i++) for (let j = 0; j < rows; j++) { const a = (i + 0.5 * (j % 2)) * 2 * Math.PI / round; add(r * Math.cos(a), r * Math.sin(a), (j + 0.5) * h / rows, Math.cos(a), Math.sin(a), 0); }
  for (let i = 0; i < count; i++) {
    const d = r * Math.sqrt((i + 0.5) / count), a = i * 2.399963, x = d * Math.cos(a), y = d * Math.sin(a);
    add(x, y, 0, 0, 0, -1);
    let free = true;
    for (let k = 0; k < top.length && free; k += 2) if ((top[k] - x) ** 2 + (top[k + 1] - y) ** 2 < near) free = false;
    if (free) add(x, y, h, 0, 0, 1);
  }
  return { n: flag.length, pos: new raw.pos.constructor(pos), nor: new raw.nor.constructor(nor), flag: new raw.flag.constructor(flag) };
}

/* Every picture of one shape. Returns { name: { width, height, data (RGBA) } } and the numbers the generator needs. */
function draw(c, turn = 20, ss = 3) {
  const len = Math.max(1, Math.round(c.hi[2])), H = Math.round((len + ABOVE + BELOW) * K), out = {}, wide = {};
  const room = (half) => Math.max(44, 2 * Math.ceil((half + 5) / 2));          /* millimetres to each side of the axis, 44 as for the tools */
  for (const [name, angle, el] of [['card', turn, 5], ['x', 0, 0], ['y', 90, 0]]) {
    const view = { turn: angle, el, len }, S = solid(c, view);
    let half = 0;
    for (let i = 0; i < c.n; i++) half = Math.max(half, Math.abs(S.P[i * 3]));
    const side = room(half), W = Math.round(side * 2 * K), L = look(S, W, H, ss);
    wide[name] = side;
    if (name === 'card') {
      out.day = { width: W, height: H, data: lines(L, W, H, { outer: 1.5, inner: 0.8, thin: 0.68, line: INK, body: PAPER }) };
      out.night = { width: W, height: H, data: lines(L, W, H, { outer: 1.5, inner: 0.8, thin: 0.68, line: NIGHTLINE, body: NIGHTBODY }) };
      out['points-day'] = { width: W, height: H, data: dots(c, S, L, W, H, false) };
      out['points-night'] = { width: W, height: H, data: dots(c, S, L, W, H, true) };
    } else out['line-' + name] = { width: W, height: H, data: lines(L, W, H, { outer: 1.6, inner: 0.85, thin: 0.66, line: INK, body: PAPER }) };
  }
  return { pictures: out, numbers: { k: K, above: ABOVE, len, turn, side: wide.card, side_x: wide.x, side_y: wide.y, points: c.n, working: c.flag.reduce((s, v) => s + v, 0), spacing_mm: +c.spacing.toFixed(2) } };
}

/* Where the ink of a picture lies, in millimetres from the axis and from the mount face: the test compares it with the box. */
function extent(p) {
  let x0 = p.width, x1 = -1, y0 = p.height, y1 = -1, area = 0;
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) if (p.data[(y * p.width + x) * 4 + 3] > 127) { area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const r = (v) => Math.round(v * 100) / 100;
  return { left: r((x0 - p.width / 2) / K), right: r((x1 + 1 - p.width / 2) / K), top: r(y0 / K - ABOVE), bottom: r((y1 + 1) / K - ABOVE), area_mm2: Math.round(area / K / K) };
}

/* ---------------------------------------------------------------- the command */
async function main(args) {
  const opt = { turn: null };
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') opt.check = true;
    else if (args[i] === '--bare') opt.bare = true;
    else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
    else rest.push(args[i]);
  }
  const folder = rest[0] ? path.resolve(rest[0]) : null, file = opt.ply ? path.resolve(opt.ply) : folder && path.join(folder, 'shape.ply');
  if (!file) { console.error('Name a design folder, or --ply FILE with --out DIR. The head of this file lists the forms.'); process.exit(2); }
  if (!fs.existsSync(file)) { console.error('There is no ' + file + '. A design without a shape has no pictures: its page shows the box from its sizes.'); process.exit(2); }
  const bytes = fs.readFileSync(file);
  let c, turned = false;
  try {
    c = measure(readPly(bytes));
    turned = c.turned;
    if (!opt.bare) c = measure(carry(readPly(bytes), c.spacing, turned));
  } catch (e) { console.error(e.message); process.exit(1); }
  let turn = opt.turn === null ? 20 : +opt.turn;
  if (opt.turn === null && folder && fs.existsSync(path.join(folder, 'page.json'))) { const t = JSON.parse(fs.readFileSync(path.join(folder, 'page.json'), 'utf8')).turn; if (Number.isFinite(t)) turn = t; }
  if (!Number.isFinite(turn)) { console.error('--turn takes a number of degrees.'); process.exit(2); }
  const made = draw(c, turn, opt.check ? 2 : 3), numbers = Object.assign({ shape: crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12) }, made.numbers);
  numbers.module_mm = opt.bare ? 0 : MODULE.h;
  if (turned) numbers.directions_turned = true;
  if (opt.check) {
    numbers.box_mm = [c.lo.map((v) => +v.toFixed(2)), c.hi.map((v) => +v.toFixed(2))];
    numbers.ink = Object.fromEntries(Object.entries(made.pictures).map(([k, p]) => [k, Object.assign({ width: p.width, height: p.height }, extent(p))]));
    console.log(JSON.stringify(numbers));
    return;
  }
  let sharp;
  try { sharp = require('sharp'); } catch (e) { console.error('The pictures are drawn but cannot be saved: sharp is missing. Set NODE_PATH to a folder that holds sharp, as for render.cjs.'); process.exit(1); }
  const out = path.resolve(opt.out || path.join(folder, 'pictures'));
  fs.mkdirSync(out, { recursive: true });
  for (const [name, p] of Object.entries(made.pictures)) {
    const info = await sharp(Buffer.from(p.data.buffer), { raw: { width: p.width, height: p.height, channels: 4 } }).webp({ quality: /points/.test(name) ? 80 : 82, alphaQuality: 92, effort: 5 }).toFile(path.join(out, name + '.webp'));
    console.log(`${name}.webp`, `${info.width}x${info.height}`, `${Math.round(info.size / 1024)} KB`);
  }
  fs.writeFileSync(path.join(out, 'pictures.json'), JSON.stringify(numbers, null, 2) + '\n');
  if (turned) console.log('The directions in the file pointed into the solid. They were turned for the pictures; the file is unchanged.');
}

module.exports = { readPly, measure, carry, solid, look, lines, dots, draw, extent };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(1); });
