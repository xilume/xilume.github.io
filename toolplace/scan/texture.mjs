/* The colours of the shape, taken from the pictures.

   The skin is cut into patches that each face one of the six directions of space and are laid flat side by side into one square
   picture (the atlas). Every dot of the atlas is a place on the skin; its colour comes from the pictures that look at that place
   most squarely, are not hidden by the tool itself, and do not see the sheet there. The pictures are evened in brightness with
   the same factors as for finding the plane, and the paper is made neutral.

   The model is a little wider than the tool, so some pictures see the paper just past it. Where other pictures show a colour
   that paper cannot have, those are believed. Under the tool, where no picture shows anything but paper and shadow, the skin
   takes the colour of what is next to it. `like` says how much of the skin has a colour that paper or its shadow could have.

   paint(mesh, frames, cams, { gains, white, masks, G, phi, D, size }) ->
     { pos, normal, uv, tri, image: { data, width, height }, patches }      pos in millimetres; a corner that lies in two patches is doubled */
import { BACK } from './ground.mjs';

const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], BASE = 6;

export function paint(mesh, frames, cams, { gains, white, masks = null, G = null, phi = null, D = null, size = 1024, tell = () => {} } = {}) {
  const { pos, tri, base } = mesh, nv = pos.length / 3, nf = tri.length / 3, n = frames.length;
  /* which way every triangle and every corner faces */
  const fn = new Float32Array(nf * 3), vn = new Float32Array(nv * 3), label = new Uint8Array(nf);
  for (let f = 0; f < nf; f++) {
    const a = tri[f * 3] * 3, b = tri[f * 3 + 1] * 3, c = tri[f * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, len = Math.hypot(x, y, z) || 1;
    fn[f * 3] = x / len; fn[f * 3 + 1] = y / len; fn[f * 3 + 2] = z / len;
    const flat = base[tri[f * 3]] && base[tri[f * 3 + 1]] && base[tri[f * 3 + 2]] && y < 0;
    if (flat) { label[f] = BASE; continue; }
    for (const q of [a, b, c]) { vn[q] += x; vn[q + 1] += y; vn[q + 2] += z; }
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    label[f] = ay >= ax && ay >= az ? (y >= 0 ? 2 : 3) : ax >= az ? (x >= 0 ? 0 : 1) : (z >= 0 ? 4 : 5);
  }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(vn[i * 3], vn[i * 3 + 1], vn[i * 3 + 2]); if (l > 0) { vn[i * 3] /= l; vn[i * 3 + 1] /= l; vn[i * 3 + 2] /= l; } else vn[i * 3 + 1] = -1; }
  /* neighbours across the three sides of every triangle */
  const across = new Int32Array(nf * 3).fill(-1), sides = new Map();
  for (let f = 0; f < nf; f++) for (let e = 0; e < 3; e++) {
    const a = tri[f * 3 + e], b = tri[f * 3 + (e + 1) % 3], key = a < b ? a * nv + b : b * nv + a, other = sides.get(key);
    if (other === undefined) sides.set(key, f * 3 + e); else { across[f * 3 + e] = other; across[other] = f * 3 + e; }
  }
  /* a triangle that faces another way than the ones around it joins them, unless it would be seen edge-on */
  for (let round = 0; round < 3; round++) for (let f = 0; f < nf; f++) {
    if (label[f] === BASE) continue;
    const l = [0, 1, 2].map((e) => (across[f * 3 + e] < 0 ? -1 : label[(across[f * 3 + e] / 3) | 0]));
    const to = l[0] === l[1] || l[0] === l[2] ? l[0] : l[1] === l[2] ? l[1] : -1;
    if (to < 0 || to === BASE || to === label[f]) continue;
    const ax = AXES[to]; if (fn[f * 3] * ax[0] + fn[f * 3 + 1] * ax[1] + fn[f * 3 + 2] * ax[2] > 0.35) label[f] = to;
  }
  /* patches: triangles that touch and face the same way */
  const patch = new Int32Array(nf).fill(-1), patches = [], stack = [];
  for (let f0 = 0; f0 < nf; f0++) {
    if (patch[f0] >= 0) continue;
    const id = patches.length, l = label[f0], list = []; patch[f0] = id; stack.push(f0);
    while (stack.length) { const f = stack.pop(); list.push(f); for (let e = 0; e < 3; e++) { const o = across[f * 3 + e]; if (o < 0) continue; const g = (o / 3) | 0; if (patch[g] < 0 && label[g] === l) { patch[g] = id; stack.push(g); } } }
    patches.push({ label: l, faces: list });
  }
  const flatOf = (l, i, out) => { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (l < 2) { out[0] = z; out[1] = -y; } else if (l < 4 || l === BASE) { out[0] = x; out[1] = z; } else { out[0] = x; out[1] = -y; } };
  const uvw = [0, 0];
  for (const p of patches) {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const f of p.faces) for (let e = 0; e < 3; e++) { flatOf(p.label, tri[f * 3 + e], uvw); if (uvw[0] < u0) u0 = uvw[0]; if (uvw[0] > u1) u1 = uvw[0]; if (uvw[1] < v0) v0 = uvw[1]; if (uvw[1] > v1) v1 = uvw[1]; }
    p.u0 = u0; p.v0 = v0; p.w = u1 - u0; p.h = v1 - v0;
  }
  /* as large as fits: rows of patches, tallest first, a margin of three dots round each */
  const pad = 3, order = patches.map((p, i) => i).sort((a, b) => patches[b].h - patches[a].h || patches[b].w - patches[a].w);
  const pack = (s) => {
    let x = 0, y = 0, row = 0;
    for (const i of order) {
      const p = patches[i], w = p.label === BASE ? 8 : Math.ceil(p.w * s) + 2 * pad + 1, h = p.label === BASE ? 8 : Math.ceil(p.h * s) + 2 * pad + 1;
      if (w > size) return false;
      if (x + w > size) { x = 0; y += row; row = 0; }
      if (y + h > size) return false;
      p.x = x; p.y = y; x += w; if (h > row) row = h;
    }
    return true;
  };
  let area = 0; for (const p of patches) if (p.label !== BASE) area += (p.w + 2) * (p.h + 2);
  let s = Math.min(3, Math.sqrt(0.8 * size * size / Math.max(1, area)));
  while (!pack(s) && s > 0.02) s *= 0.94;
  /* corners, doubled where patches meet */
  const ids = new Map(), outPos = [], outNormal = [], outUV = [], outTri = new Uint32Array(nf * 3), from = [];
  for (let pi = 0; pi < patches.length; pi++) {
    const p = patches[pi];
    for (const f of p.faces) for (let e = 0; e < 3; e++) {
      const i = tri[f * 3 + e], key = i * patches.length + pi; let id = ids.get(key);
      if (id === undefined) {
        id = outPos.length / 3; ids.set(key, id); from.push(i);
        outPos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        if (p.label === BASE) { outNormal.push(0, -1, 0); outUV.push((p.x + 4) / size, (p.y + 4) / size); }
        else { outNormal.push(vn[i * 3], vn[i * 3 + 1], vn[i * 3 + 2]); flatOf(p.label, i, uvw); outUV.push((p.x + pad + 0.5 + (uvw[0] - p.u0) * s) / size, (p.y + pad + 0.5 + (uvw[1] - p.v0) * s) / size); }
      }
      outTri[f * 3 + e] = id;
    }
  }
  tell(0.1);
  /* for every corner: the pictures that see it best, and how much each counts */
  const K = 4, pick = new Int16Array(nv * K).fill(-1), weight = new Float32Array(nv * K), top = D ? D.ny * D.v : 0;
  const solid = (x, y, z) => { const i = Math.floor((x - D.x0) / D.v), j = Math.floor(y / D.v), k = Math.floor((z - D.z0) / D.v); return i >= 0 && j >= 0 && k >= 0 && i < D.nx && j < D.ny && k < D.nz && phi[(k * D.ny + j) * D.nx + i] > 0.35 * D.v; };
  const cw = new Float32Array(n);
  for (let i = 0; i < nv; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], nx = vn[i * 3], ny = vn[i * 3 + 1], nz = vn[i * 3 + 2];
    for (let c = 0; c < n; c++) {
      cw[c] = 0;
      const C = cams[c].C; let dx = C[0] - x, dy = C[1] - y, dz = C[2] - z; const dist = Math.hypot(dx, dy, dz); dx /= dist; dy /= dist; dz /= dist;
      const facing = nx * dx + ny * dy + nz * dz; if (facing < 0.15) continue;
      const cam = cams[c], R = cam.R, t = cam.t, Zc = R[6] * x + R[7] * y + R[8] * z + t[2]; if (Zc < 1) continue;
      const xn = (R[0] * x + R[1] * y + R[2] * z + t[0]) / Zc, yn = (R[3] * x + R[4] * y + R[5] * z + t[1]) / Zc, d = 1 + cam.k1 * (xn * xn + yn * yn), u = cam.cx + cam.f * xn * d, v = cam.cy + cam.f * yn * d;
      if (u < 2 || v < 2 || u > frames[c].width - 3 || v > frames[c].height - 3) continue;
      if (masks && C[1] - y > 20) {                         /* this picture sees the sheet along this ray: the tool is not there for it */
        const k = C[1] / (C[1] - y), a = Math.floor((C[0] + (x - C[0]) * k - G.x0) / G.s), b = Math.floor((C[2] + (z - C[2]) * k - G.z0) / G.s);
        if (a >= 0 && b >= 0 && a < G.w && b < G.h && masks[c][b * G.w + a] === BACK) continue;
      }
      if (phi) {                                            /* hidden behind another part of the tool? */
        const step = 0.8 * D.v; let hidden = false;
        for (let r = 2.5 * D.v; r < dist; r += step) {
          const px = x + dx * r, py = y + dy * r, pz = z + dz * r;
          if (py > top || px < D.x0 || pz < D.z0 || px > D.x0 + D.nx * D.v || pz > D.z0 + D.nz * D.v) break;
          if (solid(px, py, pz)) { hidden = true; break; }
        }
        if (hidden) continue;
      }
      cw[c] = facing * facing * facing;
    }
    for (let q = 0; q < K; q++) { let b = -1, bw = 0; for (let c = 0; c < n; c++) if (cw[c] > bw) { bw = cw[c]; b = c; } if (b < 0) break; pick[i * K + q] = b; weight[i * K + q] = bw; cw[b] = 0; }
    if (pick[i * K] < 0) {                                 /* seen by nobody: take the pictures that at least face it */
      let b = -1, bw = -2; for (let c = 0; c < n; c++) { const C = cams[c].C, dist = Math.hypot(C[0] - x, C[1] - y, C[2] - z), f = (nx * (C[0] - x) + ny * (C[1] - y) + nz * (C[2] - z)) / dist; if (f > bw) { bw = f; b = c; } }
      pick[i * K] = b; weight[i * K] = 1e-3;
    }
    if (i % 1024 === 0) tell(0.1 + 0.25 * i / nv);
  }
  /* the atlas */
  const data = new Uint8ClampedArray(size * size * 4), filled = new Uint8Array(size * size), wl = white[0] * 0.3 + white[1] * 0.59 + white[2] * 0.11;
  const tone = white.map((w) => wl / Math.max(1, w)), gain = gains || frames.map(() => [1, 1, 1]);
  const views = new Int16Array(3 * K), vw = new Float32Array(3 * K * 3), rgb = [0, 0, 0];
  const look = (c, x, y, z) => {
    const cam = cams[c], R = cam.R, t = cam.t, Zc = R[6] * x + R[7] * y + R[8] * z + t[2]; if (Zc < 1) return false;
    const xn = (R[0] * x + R[1] * y + R[2] * z + t[0]) / Zc, yn = (R[3] * x + R[4] * y + R[5] * z + t[1]) / Zc, d = 1 + cam.k1 * (xn * xn + yn * yn), u = cam.cx + cam.f * xn * d, v = cam.cy + cam.f * yn * d, fr = frames[c], w = fr.width;
    if (!(u >= 0 && v >= 0 && u < w - 1 && v < fr.height - 1)) return false;
    const iu = u | 0, iv = v | 0, a = u - iu, b = v - iv, px = fr.data, p = (iv * w + iu) * 4, q = p + w * 4, w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b, g = gain[c];
    rgb[0] = (px[p] * w00 + px[p + 4] * w10 + px[q] * w01 + px[q + 4] * w11) * g[0] * tone[0];
    rgb[1] = (px[p + 1] * w00 + px[p + 5] * w10 + px[q + 1] * w01 + px[q + 5] * w11) * g[1] * tone[1];
    rgb[2] = (px[p + 2] * w00 + px[p + 6] * w10 + px[q + 2] * w01 + px[q + 6] * w11) * g[2] * tone[2];
    return true;
  };
  let sumR = 0, sumG = 0, sumB = 0, sumN = 0, done = 0, like = 0;                       /* like: dots with a colour that paper or its shadow could have */
  const pale = (cr, cg, cb) => { const mx = Math.max(cr, cg, cb), mn = Math.min(cr, cg, cb); return mn >= 0.28 * wl && mx <= 1.25 * wl && mx - mn <= 0.16 * mx + 0.02 * wl; };
  /* Where the tool meets the sheet and where it hangs over it, the pictures show paper and shadow just past the model rather than
     the tool. Corners of the net that come out paper-coloured there take the colour of what is next to them on the tool, over
     12 mm at most. A part that is pale all round has nothing else next to it and stays pale. */
  const under = (y, ny) => ny < -0.2 || (y < 2 && ny < 0.5);
  /* The pictures are looked at a millimetre inside the skin. Seen squarely that is the same place; seen along the skin it is a dot
     or two inside the outline of the tool, away from the rim where the tool's colour and the paper's run into each other. */
  const IN = 1;
  const vc = new Float32Array(nv * 3), state = new Uint8Array(nv);       /* 0 no colour, 1 its own, 2 its own but paper-coloured, 3 waits for one, 4 was given one */
  for (let i = 0; i < nv; i++) {
    const y = pos[i * 3 + 1], x = pos[i * 3] - IN * vn[i * 3], yi = y - IN * vn[i * 3 + 1], z = pos[i * 3 + 2] - IN * vn[i * 3 + 2]; let r = 0, g = 0, b = 0, ws = 0, r2 = 0, g2 = 0, b2 = 0, w2 = 0;
    for (let q = 0; q < K; q++) {
      const c = pick[i * K + q]; if (c < 0) break; const w = weight[i * K + q]; if (!look(c, x, yi, z)) continue;
      r += rgb[0] * w; g += rgb[1] * w; b += rgb[2] * w; ws += w;
      if (!pale(rgb[0], rgb[1], rgb[2])) { r2 += rgb[0] * w; g2 += rgb[1] * w; b2 += rgb[2] * w; w2 += w; }
    }
    const down = under(y, vn[i * 3 + 1]);
    if (!ws) { state[i] = down ? 3 : 0; continue; }
    if (w2 > 0.25 * ws) { r = r2; g = g2; b = b2; ws = w2; }
    vc[i * 3] = r / ws; vc[i * 3 + 1] = g / ws; vc[i * 3 + 2] = b / ws;
    state[i] = !pale(r / ws, g / ws, b / ws) ? 1 : down ? 3 : 2;
  }
  {
    const first = new Int32Array(nv + 1); for (let t = 0; t < tri.length; t++) first[tri[t] + 1] += 2;
    for (let i = 0; i < nv; i++) first[i + 1] += first[i];
    const next = first.slice(0, nv), near = new Int32Array(tri.length * 2), far = new Float32Array(nv);
    for (let f = 0; f < nf; f++) for (let e = 0; e < 3; e++) { const a = tri[f * 3 + e]; near[next[a]++] = tri[f * 3 + (e + 1) % 3]; near[next[a]++] = tri[f * 3 + (e + 2) % 3]; }
    for (let round = 0; round < 64; round++) {
      const add = [];
      for (let i = 0; i < nv; i++) {
        if (state[i] !== 3) continue;
        let r = 0, g = 0, b = 0, c = 0, d = Infinity;
        for (let e = first[i]; e < first[i + 1]; e++) {
          const o = near[e]; if (state[o] !== 1 && state[o] !== 4) continue;
          r += vc[o * 3]; g += vc[o * 3 + 1]; b += vc[o * 3 + 2]; c++;
          const len = far[o] + Math.hypot(pos[o * 3] - pos[i * 3], pos[o * 3 + 1] - pos[i * 3 + 1], pos[o * 3 + 2] - pos[i * 3 + 2]); if (len < d) d = len;
        }
        if (c && d <= 12) add.push(i, r / c, g / c, b / c, d);
      }
      if (!add.length) break;
      for (let q = 0; q < add.length; q += 5) { const i = add[q]; vc[i * 3] = add[q + 1]; vc[i * 3 + 1] = add[q + 2]; vc[i * 3 + 2] = add[q + 3]; far[i] = add[q + 4]; state[i] = 4; }
    }
  }
  for (const p of patches) {
    if (p.label === BASE) continue;
    for (const f of p.faces) {
      const ia = tri[f * 3], ib = tri[f * 3 + 1], ic = tri[f * 3 + 2], oa = outTri[f * 3] * 2, ob = outTri[f * 3 + 1] * 2, oc = outTri[f * 3 + 2] * 2;
      const x0 = outUV[oa] * size, y0 = outUV[oa + 1] * size, x1 = outUV[ob] * size, y1 = outUV[ob + 1] * size, x2 = outUV[oc] * size, y2 = outUV[oc + 1] * size, det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(det) < 1e-9) continue;
      const ad = Math.abs(det), h0 = ad / (Math.hypot(x2 - x1, y2 - y1) || 1), h1 = ad / (Math.hypot(x2 - x0, y2 - y0) || 1), h2 = ad / (Math.hypot(x1 - x0, y1 - y0) || 1);
      /* the pictures of the three corners together */
      let m = 0;
      for (let cnr = 0; cnr < 3; cnr++) { const i = cnr === 0 ? ia : cnr === 1 ? ib : ic; for (let q = 0; q < K; q++) { const c = pick[i * K + q]; if (c < 0) break; let at = 0; while (at < m && views[at] !== c) at++; if (at === m) { views[m++] = c; vw[at * 3] = vw[at * 3 + 1] = vw[at * 3 + 2] = 0; } vw[at * 3 + cnr] = weight[i * K + q]; } }
      const i0 = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 1)), i1 = Math.min(size - 1, Math.ceil(Math.max(x0, x1, x2) + 1)), j0 = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 1)), j1 = Math.min(size - 1, Math.ceil(Math.max(y0, y1, y2) + 1));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = i + 0.5, py = j + 0.5; let b1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / det, b2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / det, b0 = 1 - b1 - b2;
        const inside = b0 >= -1e-4 && b1 >= -1e-4 && b2 >= -1e-4, o = j * size + i;
        if (!inside) {                                      /* up to a dot and a half past the side of the triangle, where nothing else has been drawn */
          if (filled[o] || b0 * h0 < -1.5 || b1 * h1 < -1.5 || b2 * h2 < -1.5) continue;
          b0 = Math.max(0, b0); b1 = Math.max(0, b1); b2 = Math.max(0, b2); const sum = b0 + b1 + b2; b0 /= sum; b1 /= sum; b2 /= sum;
        }
        const y = b0 * pos[ia * 3 + 1] + b1 * pos[ib * 3 + 1] + b2 * pos[ic * 3 + 1], ny = b0 * vn[ia * 3 + 1] + b1 * vn[ib * 3 + 1] + b2 * vn[ic * 3 + 1];
        const x = b0 * pos[ia * 3] + b1 * pos[ib * 3] + b2 * pos[ic * 3] - IN * (b0 * vn[ia * 3] + b1 * vn[ib * 3] + b2 * vn[ic * 3]), yi = y - IN * ny, z = b0 * pos[ia * 3 + 2] + b1 * pos[ib * 3 + 2] + b2 * pos[ic * 3 + 2] - IN * (b0 * vn[ia * 3 + 2] + b1 * vn[ib * 3 + 2] + b2 * vn[ic * 3 + 2]);
        /* The model is a little wider than the tool, so a picture that looks along its side may see the paper just past it.
           Where some pictures show a colour that paper cannot have, those are believed and the paper-coloured ones left out. */
        let r = 0, g = 0, b = 0, wsum = 0, r2 = 0, g2 = 0, b2c = 0, w2 = 0;
        for (let q = 0; q < m; q++) {
          const w = b0 * vw[q * 3] + b1 * vw[q * 3 + 1] + b2 * vw[q * 3 + 2]; if (w <= 0 || !look(views[q], x, yi, z)) continue;
          r += rgb[0] * w; g += rgb[1] * w; b += rgb[2] * w; wsum += w;
          if (!pale(rgb[0], rgb[1], rgb[2])) { r2 += rgb[0] * w; g2 += rgb[1] * w; b2c += rgb[2] * w; w2 += w; }
        }
        if (!wsum) continue;
        if (w2 > 0.25 * wsum) { r = r2; g = g2; b = b2c; wsum = w2; }
        let cr = r / wsum, cg = g / wsum, cb = b / wsum; const isPale = pale(cr, cg, cb);
        if (isPale && (state[ia] === 4 || state[ib] === 4 || state[ic] === 4) && under(y, ny)) {
          /* paper-coloured, under the tool, next to corners that were given a colour: theirs, and its own for the other corners */
          const ka = state[ia] === 4 || state[ia] === 1, kb = state[ib] === 4 || state[ib] === 1, kc = state[ic] === 4 || state[ic] === 1, r0 = cr, g0 = cg, bl0 = cb;
          cr = b0 * (ka ? vc[ia * 3] : r0) + b1 * (kb ? vc[ib * 3] : r0) + b2 * (kc ? vc[ic * 3] : r0);
          cg = b0 * (ka ? vc[ia * 3 + 1] : g0) + b1 * (kb ? vc[ib * 3 + 1] : g0) + b2 * (kc ? vc[ic * 3 + 1] : g0);
          cb = b0 * (ka ? vc[ia * 3 + 2] : bl0) + b1 * (kb ? vc[ib * 3 + 2] : bl0) + b2 * (kc ? vc[ic * 3 + 2] : bl0);
        }
        data[o * 4] = cr; data[o * 4 + 1] = cg; data[o * 4 + 2] = cb; data[o * 4 + 3] = 255;
        if (inside) {
          if (filled[o] !== 2) { sumR += cr; sumG += cg; sumB += cb; sumN++; if (isPale) like++; }
          filled[o] = 2;
        } else if (filled[o] !== 2) filled[o] = 1;
      }
      if (++done % 512 === 0) tell(0.35 + 0.55 * done / nf);
    }
  }
  /* the margins take the colour of what is next to them, and the rest the average, so that nothing foreign shows at a seam */
  const mean = sumN ? [sumR / sumN, sumG / sumN, sumB / sumN] : [128, 128, 128];
  for (let round = 0; round < 4; round++) {
    const add = [];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const o = j * size + i; if (filled[o]) continue;
      let r = 0, g = 0, b = 0, c = 0;
      if (i > 0 && filled[o - 1]) { r += data[(o - 1) * 4]; g += data[(o - 1) * 4 + 1]; b += data[(o - 1) * 4 + 2]; c++; }
      if (i < size - 1 && filled[o + 1]) { r += data[(o + 1) * 4]; g += data[(o + 1) * 4 + 1]; b += data[(o + 1) * 4 + 2]; c++; }
      if (j > 0 && filled[o - size]) { r += data[(o - size) * 4]; g += data[(o - size) * 4 + 1]; b += data[(o - size) * 4 + 2]; c++; }
      if (j < size - 1 && filled[o + size]) { r += data[(o + size) * 4]; g += data[(o + size) * 4 + 1]; b += data[(o + size) * 4 + 2]; c++; }
      if (c) add.push(o, r / c, g / c, b / c);
    }
    for (let q = 0; q < add.length; q += 4) { const o = add[q]; data[o * 4] = add[q + 1]; data[o * 4 + 1] = add[q + 2]; data[o * 4 + 2] = add[q + 3]; data[o * 4 + 3] = 255; filled[o] = 1; }
  }
  for (let o = 0; o < size * size; o++) if (!filled[o]) { data[o * 4] = mean[0]; data[o * 4 + 1] = mean[1]; data[o * 4 + 2] = mean[2]; data[o * 4 + 3] = 255; }
  for (const p of patches) if (p.label === BASE) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const o = ((p.y + j) * size + p.x + i) * 4; data[o] = mean[0] * 0.8; data[o + 1] = mean[1] * 0.8; data[o + 2] = mean[2] * 0.8; data[o + 3] = 255; }
  tell(1);
  return { pos: Float32Array.from(outPos), normal: Float32Array.from(outNormal), uv: Float32Array.from(outUV), tri: outTri, image: { data, width: size, height: size }, patches: patches.length, scale: s, mean, like: sumN ? like / sumN : 0 };
}
