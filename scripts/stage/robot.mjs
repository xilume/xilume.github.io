/* The robot that carries the two arms: a plain white upper body on a lifting column, a head that is a lamp, two arms with seven joints each.
   One rule makes the form: every joint is a dark core, and a white hood closes over it. The last dark part of each arm is the base on the wrist.

     import { build } from './robot.mjs';
     const R = build(THREE, M);                   M: materials() of materials.mjs. A third argument takes options, see build()
     scene.add(R.root); R.root.position.set(0, floor, 0); R.setHeight(1.45);          the shoulders are 1.45 m above the floor

     R.parts.torso, .neck, .head                  groups, and for each side (.left, .right): shoulder, deltoid, upper, elbow, fore, wrist, flange
     R.parts.left.mount.add(tool);                the frame of a tool: origin on the mount face, +z to the working end
     R.look(point); R.glow(0..1);                 the head turns to a point in the world; how bright its lamp is
     R.ring(0..1.5, 'left');                      the blue ring on the plain base of one side
     R.detail(mm);                                millimetres that one pixel shows: hides the fine lines in wide pictures, where they would flicker
     R.size, R.M                                  the sizes and the materials that it is made of

   In the film actor.mjs gives it the sizes of film.mjs, puts the base of tools.mjs in the place of the plain one, and moves the arms with arms.mjs.

   Metres. Every arm hangs along -y when all angles are zero. The robot looks along +z, its left side is +x.
   Joints: shoulder.rotation.x, deltoid.rotation.z, upper.rotation.y, elbow.rotation.x (minus = bend), fore.rotation.y, wrist.rotation.x (plus = bend), flange.rotation.y.
   How far they can go: elbow 0 to 143 degrees, wrist 0 to 114, deltoid 88 outward and 8 inward. Up to there at least 1 mm of air stays between the shells.
   BODY in arms.mjs has the same limits: change both together. */

/* Distances from joint to joint. SX: middle of the body to a shoulder, L1: shoulder to elbow, L2: elbow to wrist, LW: wrist to the flange face, TB: height of the base.
   EO: the hinge of the elbow lies this far in front of the middle of both links, so that the arm can fold */
export const SIZE = { SX: 0.19, L1: 0.32, L2: 0.30, LW: 0.10, TB: 0.0315, EO: 0.016 };

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), pow = Math.pow, abs = Math.abs;

/* a smooth line through (t, v) that never overshoots */
function curve(ts, vs) {
  const n = ts.length, d = ts.slice(1).map((t, i) => (vs[i + 1] - vs[i]) / (t - ts[i])), m = ts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])));
  return (t) => { let i = 0; while (i < n - 2 && t > ts[i + 1]) i++; const h = ts[i + 1] - ts[i], u = clamp((t - ts[i]) / h, 0, 1), a = u * u, b = a * u; return (2 * b - 3 * a + 1) * vs[i] + (b - 2 * a + u) * h * m[i] + (3 * a - 2 * b) * vs[i + 1] + (b - a) * h * m[i + 1]; };
}

/* ================================================================ surfaces */
function kit(THREE, fine) {
  const seg = (n) => Math.max(12, 4 * Math.round(n * fine / 4));
  /* corners [x, y, radius] -> a line with true arcs. step: degrees between two points of an arc */
  function fillet(pts, step = 13) {
    const out = [];
    pts.forEach((p, i) => {
      const r = p[2] || 0; if (!r || !i || i === pts.length - 1) return out.push([p[0], p[1]]);
      const a = pts[i - 1], b = pts[i + 1]; let ux = a[0] - p[0], uy = a[1] - p[1], vx = b[0] - p[0], vy = b[1] - p[1]; const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); ux /= lu; uy /= lu; vx /= lv; vy /= lv;
      const ang = Math.acos(clamp(ux * vx + uy * vy, -1, 1)); if (Math.PI - ang < 2e-3) return out.push([p[0], p[1]]);
      const room = (l, q) => ((q[2] || 0) > 0 ? l * 0.5 : l * 0.98), d = Math.min(r / Math.tan(ang / 2), room(lu, a), room(lv, b)), rr = d * Math.tan(ang / 2), bx = ux + vx, by = uy + vy, bl = Math.hypot(bx, by), h = rr / Math.sin(ang / 2), cx = p[0] + bx / bl * h, cy = p[1] + by / bl * h, a0 = Math.atan2(p[1] + uy * d - cy, p[0] + ux * d - cx);
      let da = Math.atan2(p[1] + vy * d - cy, p[0] + vx * d - cx) - a0; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU;
      const n = Math.max(2, Math.ceil(abs(da) * 180 / Math.PI / step)); for (let k = 0; k <= n; k++) out.push([cx + rr * Math.cos(a0 + da * k / n), cy + rr * Math.sin(a0 + da * k / n)]);
    });
    return out;
  }
  /* a soft line through points, in n pieces */
  const flow = (pts, n) => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(n).map((p) => [p.x, p.y]);
  /* closed rings of points -> a surface with smooth normals. flip: false or true, which side is out; without it the side that looks away from the middle */
  function grid(rows, flip) {
    const R = rows.length, C = rows[0].length, W = C + 1, pos = [], nor = [], uv = [], idx = [], N = [];
    const pole = rows.map((r) => r.every((p) => abs(p[0] - r[0][0]) + abs(p[1] - r[0][1]) + abs(p[2] - r[0][2]) < 1e-7));
    for (let i = 0; i < R; i++) { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(R - 1, i + 1)], q = rows[i], n = []; for (let j = 0; j < C; j++) { const c = q[(j + C - 1) % C], d = q[(j + 1) % C], ux = b[j][0] - a[j][0], uy = b[j][1] - a[j][1], uz = b[j][2] - a[j][2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2], x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, l = Math.hypot(x, y, z); n.push(l > 1e-14 ? [x / l, y / l, z / l] : [0, 0, 0]); } N.push(n); }
    rows.forEach((r, i) => { if (!pole[i]) return; const s = [0, 0, 0]; for (const n of N[i ? i - 1 : 1]) for (let c = 0; c < 3; c++) s[c] += n[c]; const l = Math.hypot(...s) || 1; N[i] = N[i].map(() => s.map((x) => x / l)); });
    if (flip === undefined) { let s = 0; const m = [0, 0, 0]; let k = 0; for (const r of rows) for (const p of r) { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; k++; } m.forEach((x, c) => { m[c] = x / k; }); for (let i = 1; i < R; i++) for (let j = 0; j < C; j++) { const p = rows[i][j], o = rows[i - 1][j], n = N[i][j]; s += (n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) + n[2] * (p[2] - m[2])) * Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]); } flip = s < 0; }
    const g = flip ? -1 : 1; for (let i = 0; i < R; i++) for (let j = 0; j < W; j++) { const p = rows[i][j % C], n = N[i][j % C]; pos.push(...p); nor.push(n[0] * g, n[1] * g, n[2] * g); uv.push(j / C, i / R); }
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < C; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; if (!pole[i]) idx.push(...(flip ? [a, c, b] : [a, b, c])); if (!pole[i + 1]) idx.push(...(flip ? [b, c, d] : [b, d, c])); }
    return geo(pos, nor, uv, idx);
  }
  function geo(pos, nor, uv, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
  /* a turned part: profile [radius, height, corner radius]. o.axis: x, y or z; o.seg: steps round; o.raw: the profile stays as it is, without round corners;
     o.cz: how far the middle lies along z, one value or a function of the height */
  function turn(profile, o = {}) {
    const n = seg(o.seg || 64), ax = o.axis || 'y', cz = typeof o.cz === 'function' ? o.cz : () => o.cz || 0;
    return grid((o.raw ? profile : fillet(profile)).map(([r, h]) => Array.from({ length: n }, (_, j) => { const x = Math.cos(j / n * TAU) * r, z = Math.sin(j / n * TAU) * r; return ax === 'y' ? [x, h, z + cz(h)] : ax === 'x' ? [h, x, z] : [x, z, h]; })), o.flip);
  }
  /* The edge of an opening: it rolls over with the radius f, shows the thickness `wall` of the shell and goes back inside as far as `depth`.
     ring: its points as { p, n: normal of the surface, t: direction out of the edge }. k: steps of the round edge */
  function rim(ring, { f, wall, depth, k = 4 }) {
    const at = (q, n, t) => [0, 1, 2].map((c) => q.p[c] + q.n[c] * n + q.t[c] * t), out = [];
    for (let i = 0; i <= k; i++) { const a = i / k * Math.PI / 2; out.push(ring.map((q) => at(q, -f + f * Math.cos(a), f * Math.sin(a)))); }
    if (wall > 2 * f + 1e-6) out.push(ring.map((q) => at(q, f - wall, f)));
    for (let i = 1; i <= 2; i++) { const a = i / 2 * Math.PI / 2; out.push(ring.map((q) => at(q, f - wall - f * Math.sin(a), f * Math.cos(a)))); }
    const ins = [out[out.length - 1], ring.map((q) => at(q, -wall, -depth))];
    const side = (rows, sg) => { const g = grid(rows, false), a = g.attributes.normal; let s = 0; ring.forEach((q, j) => { s += (a.getX(j) * q.n[0] + a.getY(j) * q.n[1] + a.getZ(j) * q.n[2]) * sg; }); return s < 0 ? grid(rows, true) : g; };
    return { edge: side(out, 1), inside: side(ins, -1) };
  }
  /* a ring of points -> { p, n, t } for rim(). nrm: the normal of the surface at a point, into: a direction that leads into the opening */
  const edgeOf = (pts, nrm, into) => { const q = pts.filter((p, i) => { const o = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) > 1e-6; }), L = q.length; return q.map((p, i) => { const a = q[(i + L - 1) % L], b = q[(i + 1) % L], n = nrm(p, i), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = into(p); let t = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]; const l = Math.hypot(...t) * (t[0] * g[0] + t[1] * g[1] + t[2] * g[2] < 0 ? -1 : 1); t = t.map((x) => x / l); return { p, n, t }; }); };
  /* takes a hole out of a surface: everything goes where f(point) is negative, triangles on the border are divided */
  function cut(g, f) {
    const pos = [...g.attributes.position.array], nor = [...g.attributes.normal.array], uv = [...g.attributes.uv.array], ix = g.index.array, v = [], out = [], mid = new Map(); for (let i = 0; i < pos.length; i += 3) v.push(f([pos[i], pos[i + 1], pos[i + 2]]));
    const edge = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; if (mid.has(k)) return mid.get(k); const t = v[a] / (v[a] - v[b]), i = pos.length / 3; for (let c = 0; c < 3; c++) { pos.push(mix(pos[a * 3 + c], pos[b * 3 + c], t)); nor.push(mix(nor[a * 3 + c], nor[b * 3 + c], t)); } uv.push(mix(uv[a * 2], uv[b * 2], t), mix(uv[a * 2 + 1], uv[b * 2 + 1], t)); mid.set(k, i); return i; };
    for (let n = 0; n < ix.length; n += 3) { const q = [ix[n], ix[n + 1], ix[n + 2]], poly = []; q.forEach((a, k) => { const b = q[(k + 1) % 3]; if (v[a] >= 0) poly.push(a); if ((v[a] >= 0) !== (v[b] >= 0)) poly.push(edge(a, b)); }); for (let k = 2; k < poly.length; k++) out.push(poly[0], poly[k - 1], poly[k]); }
    const to = new Map(), P = [], N = [], U = []; const idx = out.map((i) => { if (!to.has(i)) { to.set(i, to.size); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); U.push(uv[i * 2], uv[i * 2 + 1]); } return to.get(i); }); return geo(P, N, U, idx);
  }
  /* turns a surface round, so that it is seen from inside. It changes g itself */
  const inward = (g) => { const i = g.index.array, n = g.attributes.normal.array; for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } for (let k = 0; k < n.length; k++) n[k] = -n[k]; return g; };
  /* a fine groove: a thin dark tube with the radius r, laid into the surface */
  const line = (pts, r, closed = true) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), seg(pts.length * 1.6), r, 5, closed);
  const mesh = (g, m, o = {}) => { const q = new THREE.Mesh(g, m); q.castShadow = o.cast !== false; q.receiveShadow = o.receive !== false; if (o.pos) q.position.set(...o.pos); if (o.rot) q.rotation.set(...o.rot); return q; };
  /* parts that never move against each other become one mesh per material; meshes with a name stay as they are */
  function merge(group) {
    group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), by = new Map(), keep = [];
    group.traverse((m) => { if (!m.isMesh) return; if (m.name) return keep.push(m); const k = m.material.uuid + m.castShadow + m.receiveShadow; (by.get(k) || by.set(k, []).get(k)).push(m); });
    const out = new THREE.Group(); for (const m of keep) out.attach(m);
    for (const list of by.values()) { const pos = [], nor = [], uv = [], idx = []; let o = 0; for (const m of list) { const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); } if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + o); else for (let i = 0; i < p.count; i++) idx.push(i + o); o += p.count; } const q = new THREE.Mesh(geo(pos, nor, uv, idx), list[0].material); q.castShadow = list[0].castShadow; q.receiveShadow = list[0].receiveShadow; out.add(q); }
    return out;
  }
  return { seg, fillet, flow, grid, geo, turn, rim, edgeOf, cut, inward, line, mesh, merge };
}

/* ================================================================ the hood
   Own frame: the joint turns about z, the limb runs down along -y. The shell is closed towards +x and open over the top and towards -x, where the link above swings.
   Above the joint it is a thick disc with soft edges, (rho / R)^n + (|z| / W)^n = 1. Below y = -y0 its outline flows into the circle of the seam (radius rs, middle at x = o, y = -h).
   The slot is 2 hw wide. It ends at y = low on the open side and `end` degrees above +x on the closed side; both ends are round (corner radius rc).
   f, wall, depth: the edge of the slot, see rim(). mat, dark, seam: the materials of the shell, of its inside and of the fine lines */
function makeHood(THREE, S, fine) {
  return function hood({ R, W, hw, h, rs, low, end, o = 0, y0 = R * 0.1, n = 2.7, rc = hw * 0.72, f = 0.0022, wall = 0.0055, depth = 0.012 }, mat, dark, seam) {
    const q = (k) => Math.max(3, Math.round(k * fine)), NT = q(11), N1 = q(12), N2 = q(6), N3 = q(13), NC = q(5), NF = q(4), NA = q(15), at = (y) => { const e = ease(clamp((-y - y0) / (h - y0), 0, 1)); return { a: mix(R, rs, e), w: mix(W, rs, e), m: mix(n, 2, e), c: o * e }; };
    const F = (x, y, z) => { if (y >= 0) return pow(Math.hypot(x, y) / R, n) + pow(abs(z) / W, n); const k = at(y); return pow(abs(x - k.c) / k.a, k.m) + pow(abs(z) / k.w, k.m); };
    const e = 2e-5, nrm = (p) => { const g = [F(p[0] + e, p[1], p[2]) - F(p[0] - e, p[1], p[2]), F(p[0], p[1] + e, p[2]) - F(p[0], p[1] - e, p[2]), F(p[0], p[1], p[2] + e) - F(p[0], p[1], p[2] - e)], l = Math.hypot(...g) || 1; return g.map((x) => x / l); };
    const off = (z, a, w, m) => a * pow(Math.max(0, 1 - pow(abs(z) / w, m)), 1 / m), polar = (t, a, w, m) => pow(pow(abs(Math.cos(t)) / a, m) + pow(abs(Math.sin(t)) / w, m), -1 / m), pos = [], nor = [], uv = [], idx = [];
    const sheet = (rows) => { const b = pos.length / 3, C = rows[0].length; for (const r of rows) for (const p of r) { pos.push(...p); nor.push(...nrm(p)); uv.push(p[0], p[1]); }
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < C - 1; j++) for (const t of [[0, C, C + 1], [0, C + 1, 1]]) { const [a, c, d] = t.map((x) => (b + i * C + j + x) * 3), ux = pos[c] - pos[a], uy = pos[c + 1] - pos[a + 1], uz = pos[c + 2] - pos[a + 2], wx = pos[d] - pos[a], wy = pos[d + 1] - pos[a + 1], wz = pos[d + 2] - pos[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; if (Math.hypot(nx, ny, nz) < 1e-13) continue; idx.push(...(nx * nor[a] + ny * nor[a + 1] + nz * nor[a + 2] > 0 ? [a / 3, c / 3, d / 3] : [a / 3, d / 3, c / 3])); } return rows; };
    /* steps across the slot: even in the middle, by angle in the round corners */
    const zs = []; for (let i = 0; i < NC; i++) zs.push(-hw + rc - rc * Math.cos(i / NC * Math.PI / 2)); for (let i = 0; i <= 2 * NF; i++) zs.push(mix(rc - hw, hw - rc, i / (2 * NF))); for (let i = NC - 1; i >= 0; i--) zs.push(hw - rc + rc * Math.cos(i / NC * Math.PI / 2));
    const corner = (z) => { const d = Math.max(0, abs(z) - (hw - rc)) / rc; return rc * (1 - Math.sqrt(Math.max(0, 1 - d * d))); }, rh = off(hw, R, W, n), aS = end * Math.PI / 180, t0 = Math.atan2(hw, rh), th = (j, q0) => (j <= NT ? mix(q0, Math.PI / 2, j / NT) : Math.PI - mix(q0, Math.PI / 2, (2 * NT - j) / NT));
    const yA = low + rc, ys = []; for (let i = 0; i < N2; i++) ys.push(yA * i / N2); for (let i = 0; i <= N3; i++) ys.push(mix(yA, -h, i / N3)); const aB = aS + rc / rh, as = []; for (let i = 0; i < N1; i++) as.push(aB * i / N1); for (let i = 0; i <= NA; i++) as.push(mix(aB, Math.PI, i / NA));
    const ch = {}; for (const s of [1, -1]) ch[s] = {
      up: sheet(as.map((al) => Array.from({ length: NT + 1 }, (_, j) => { const t = mix(t0, Math.PI / 2, j / NT), r = polar(t, R, W, n), rho = j === NT ? 0 : r * Math.cos(t); return [rho * Math.cos(al), rho * Math.sin(al), s * r * Math.sin(t)]; }))),
      dn: sheet(ys.map((y) => { const k = at(y), q0 = Math.atan2(hw, off(hw, k.a, k.w, k.m)); return Array.from({ length: 2 * NT + 1 }, (_, j) => { const t = th(j, q0), r = polar(t, k.a, k.w, k.m); return [k.c + (j === NT ? 0 : r * Math.cos(t)), y, s * r * Math.sin(t)]; }); })) };
    const limb = (y, z, sx) => { const k = at(y); return [k.c + sx * off(z, k.a, k.w, k.m), y, z]; }, back = [];
    for (let i = 0; i <= N1; i++) back.push(zs.map((z) => { const al = mix(aS + corner(z) / rh, 0, i / N1), r = off(z, R, W, n); return [r * Math.cos(al), r * Math.sin(al), z]; })); for (let i = 1; i < ys.length; i++) back.push(zs.map((z) => limb(ys[i], z, 1))); sheet(back);
    const front = sheet(Array.from({ length: N3 + 1 }, (_, i) => zs.map((z) => limb(mix(low + corner(z), -h, i / N3), z, -1))));
    const col = (rows, j) => rows.map((r) => r[j]), last = ys.length - 1, E = [-R * 0.72, R * 0.72, 0];
    const slot = S.edgeOf([...col(ch[1].up.slice(N1), 0), ...col(ch[1].dn.slice(0, N2 + 1), 2 * NT), ...front[0].slice().reverse(), ...col(ch[-1].dn.slice(0, N2 + 1), 2 * NT).reverse(), ...col(ch[-1].up.slice(N1), 0).reverse(), ...back[0]], nrm, (p) => [E[0] - p[0], E[1] - p[1], E[2] - p[2]]);
    const low1 = S.edgeOf([...ch[1].dn[last], ...front[N3].slice().reverse(), ...ch[-1].dn[last].slice().reverse(), ...back[back.length - 1]], nrm, () => [0, -1, 0]);
    const g = new THREE.Group(), r1 = S.rim(slot, { f, wall, depth }), r2 = S.rim(low1, { f: 0.0011, wall: 0.0038, depth: 0.008, k: 3 });
    g.add(S.mesh(S.geo(pos, nor, uv, idx), mat), S.mesh(r1.edge, mat, { cast: false }), S.mesh(r1.inside, dark, { cast: false }), S.mesh(r2.edge, mat, { cast: false }));
    /* a fine circle on both sides marks the axis of the joint */
    const rp = R * 0.44; for (const s of [1, -1]) g.add(S.mesh(S.line(Array.from({ length: 40 }, (_, i) => { const x = rp * Math.cos(i * TAU / 40), y = rp * Math.sin(i * TAU / 40), k = at(Math.min(0, y)), z = y >= 0 ? W * pow(1 - pow(rp / R, n), 1 / n) : k.w * pow(1 - pow(abs(x - k.c) / k.a, k.m), 1 / k.m); return [x, y, s * (z - 0.00025)]; }), 0.0007), seam, { cast: false }));
    return g;
  };
}

/* ================================================================ a smooth skin near given points
   The points form a cage of four-sided faces, { v: points, f: faces }. The edges of the openings pass exactly through their points. Between them the surface comes within a millimetre
   or two of the points and stays free of waves. rounds: how hard it is pulled to the points; more than 3 brings waves.
   skin(half, levels): the finished surface of a cage and its mirror image in x, divided `levels` times: { v, f, N: normals, rings: the open edges } */
function makeSkin() {
  const BIG = 1 << 20, key = (a, b) => (a < b ? a * BIG + b : b * BIG + a);
  function through(cage, rounds = 2) {
    const v = cage.v.map((p) => p.slice()), E = new Map(), F = v.map(() => []), N = v.map(() => new Set()), rand = v.map(() => []);
    for (const q of cage.f) q.forEach((a, i) => { const b = q[(i + 1) % 4], k = key(a, b); E.set(k, (E.get(k) || 0) + 1); N[a].add(b); N[b].add(a); F[a].push(q[(i + 2) % 4]); }); for (const [k, c] of E) if (c === 1) { const a = Math.floor(k / BIG), b = k % BIG; rand[a].push(b); rand[b].push(a); }
    for (let r = 0; r < 14; r++) { const L = v.map((p, i) => (r >= rounds && rand[i].length !== 2 ? cage.v[i] : rand[i].length === 2 ? [0, 1, 2].map((c) => (v[rand[i][0]][c] + 4 * p[c] + v[rand[i][1]][c]) / 6) : [0, 1, 2].map((c) => { const k = N[i].size; let s = k * k * p[c]; for (const j of N[i]) s += 4 * v[j][c]; for (const j of F[i]) s += v[j][c]; return s / (k * (k + 5)); }))); v.forEach((p, i) => { for (let c = 0; c < 3; c++) p[c] += cage.v[i][c] - L[i][c]; }); }
    return { v, f: cage.f };
  }
  function divide({ v, f }) {      /* one step of Catmull-Clark: every face becomes four; open edges stay sharp */
    const n = v.length, E = new Map(), fp = f.map((q) => [0, 1, 2].map((c) => (v[q[0]][c] + v[q[1]][c] + v[q[2]][c] + v[q[3]][c]) / 4)), at = v.map(() => ({ F: [0, 0, 0], k: 0, M: [0, 0, 0], m: 0, open: [] }));
    f.forEach((q, i) => q.forEach((a, j) => { const b = q[(j + 1) % 4], k = key(a, b), e = E.get(k); if (e) e.f.push(i); else E.set(k, { a, b, f: [i] }); at[a].k++; for (let c = 0; c < 3; c++) at[a].F[c] += fp[i][c]; }));
    let i = n + f.length; const ep = []; for (const e of E.values()) { const m = [0, 1, 2].map((c) => (v[e.a][c] + v[e.b][c]) / 2), open = e.f.length < 2; e.i = i++; ep.push(open ? m : [0, 1, 2].map((c) => (2 * m[c] + fp[e.f[0]][c] + fp[e.f[1]][c]) / 4)); for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) { at[p].m++; for (let c = 0; c < 3; c++) at[p].M[c] += m[c]; if (open) at[p].open.push(q); } }
    const nv = v.map((p, j) => { const t = at[j]; return t.open.length === 2 ? [0, 1, 2].map((c) => (v[t.open[0]][c] + 6 * p[c] + v[t.open[1]][c]) / 8) : [0, 1, 2].map((c) => (t.F[c] / t.k + 2 * t.M[c] / t.m + (t.m - 3) * p[c]) / t.m); }), nf = [];
    f.forEach((q, j) => q.forEach((a, c) => nf.push([a, E.get(key(a, q[(c + 1) % 4])).i, n + j, E.get(key(q[(c + 3) % 4], a)).i]))); return { v: nv.concat(fp, ep), f: nf };
  }
  function finish({ v, f }) {      /* normals, and the open edges as rings */
    const N = v.map(() => [0, 0, 0]), next = new Map(), seen = new Set();
    for (const q of f) { const [a, b, c, d] = q.map((i) => v[i]), u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const i of q) for (let k = 0; k < 3; k++) N[i][k] += x[k]; for (let j = 0; j < 4; j++) seen.add(q[j] * BIG + q[(j + 1) % 4]); }
    for (const n of N) { const l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) n[k] /= l; } for (const e of seen) { const a = Math.floor(e / BIG), b = e % BIG; if (!seen.has(b * BIG + a)) next.set(a, b); }
    const rings = []; while (next.size) { const s = next.keys().next().value, loop = []; let i = s; do { loop.push(i); const j = next.get(i); next.delete(i); i = j; } while (i !== s && i !== undefined); const L = loop.length; rings.push(loop.map((k, j) => { const a = v[loop[(j + L - 1) % L]], b = v[loop[(j + 1) % L]], n = N[k], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]], l = Math.hypot(...t); return { p: v[k], n, t: t.map((x) => x / l) }; })); }
    return { v, f, N, rings };
  }
  function mirror(h) { const v = h.v.map((p) => p.slice()), map = h.v.map((p, i) => (abs(p[0]) < 1e-9 ? i : v.push([-p[0], p[1], p[2]]) - 1)); return { v, f: h.f.concat(h.f.map((q) => q.map((i) => map[i]).reverse())) }; }
  /* the point at which a line from p along d meets the surface first, 0.3 mm below it: there a fine line is laid in */
  function hit(m, p, d) {
    let best = null; for (const q of m.f) for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) { const a = m.v[q[i]], b = m.v[q[j]], c = m.v[q[k]], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (abs(det) < 1e-14) continue; const s = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < -1e-6 || u > 1.000001) continue; const x = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], w = (d[0] * x[0] + d[1] * x[1] + d[2] * x[2]) / det; if (w < -1e-6 || u + w > 1.000001) continue; const t = (e2[0] * x[0] + e2[1] * x[1] + e2[2] * x[2]) / det; if (t > 0 && (!best || t < best.t)) best = { t, n: m.N[q[i]] }; }
    return best && [0, 1, 2].map((c) => p[c] + d[c] * best.t - best.n[c] * 0.0003);
  }
  const skin = (half, levels) => { let m = through(mirror(half)); for (let i = 0; i < levels; i++) m = divide(m); return finish(m); };
  return { skin, hit };
}

/* ================================================================ the robot
   o.fine: how finely the surfaces are divided, 1 for close pictures, 0.6 for small ones or a slow machine.  o.size: other sizes than SIZE.
   o.lamp: false leaves out the real light in the head.
   o.closed: true: the white cuff ends 1.2 mm above the base, a dark line lies between them, and the metal flange sits inside the cuff. So only one ring is seen on the wrist, the base.
     false: the cuff ends 12.5 mm above the base, and the flange is seen between them */
export function build(THREE, M0, o = {}) {
  const fine = o.fine ?? 1, closed = o.closed ?? true, S = kit(THREE, fine), Z = { ...SIZE, ...(o.size || {}) }, hood = makeHood(THREE, S, fine), { skin, hit } = makeSkin(), { turn, grid, rim, mesh, merge } = S, G = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
  const LU = Math.sqrt(Z.L1 ** 2 - Z.EO ** 2), LF = Math.sqrt(Z.L2 ** 2 - Z.EO ** 2), tint = (m, p) => { const k = m.clone(); for (const [a, b] of Object.entries(p)) if (a === 'color') k.color.setHex(b); else k[a] = b; return k; };
  const M = { ...M0,
    white: tint(M0.paint, { color: 0xe9e6e0 }), core: tint(M0.graphite, { color: 0x1f232b, roughness: 0.42 }),
    satin: tint(M0.alu, { color: 0xd5dae1, metalness: 0.7, roughness: 0.42 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x07080c, roughness: 0.92, envMapIntensity: 0.2 }), seam: new THREE.MeshStandardMaterial({ color: 0x54585f, roughness: 0.9, envMapIntensity: 0.3 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x05070b, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03 }), lensGlass: new THREE.MeshPhysicalMaterial({ color: 0x0c1428, roughness: 0.03, metalness: 0.35, clearcoat: 1 }) };
  const root = G(), parts = { left: {}, right: {} }, torso = parts.torso = G(); root.add(torso);

  /* ---------- body: one skin from the neck to the waist, an opening for each shoulder, a soft valley along the spine ---------- */
  {
    const st = G(), v = [], f = [], X = 0.129, rh = 0.0585, d = Math.SQRT1_2;
    /* outlines of the body from the shoulder line down: depth below it, half width, front, back */
    const T = [[0, 0.1290, 0.0845, 0.0880], [0.062, 0.1284, 0.0860, 0.0888], [0.130, 0.1178, 0.0828, 0.0850], [0.205, 0.1020, 0.0752, 0.0770], [0.270, 0.0880, 0.0660, 0.0680], [0.306, 0.0790, 0.0590, 0.0612]], ty = T.map((r) => r[0]), [wa, wf, wb] = [1, 2, 3].map((c) => curve(ty, T.map((r) => r[c])));
    /* half of such an outline, front middle to back middle. q: how full the corners are; v: how deep the valley along the spine is */
    const sec = (y, a, zf, zb, q = 0.8, v = 0) => [[0, y, zf], [a * 0.42, y, zf * 0.985], [a * q, y, zf * 0.80], [a * 0.985, y, zf * 0.36], [a, y, (zf + zb) / 2], [a * 0.985, y, zb * 0.36], [a * q, y, zb * 0.80], [a * 0.42, y, zb * 0.985 + v * 0.15], [0, y, zb + v]];
    const R = [Array.from({ length: 9 }, (_, k) => { const a = k / 8 * Math.PI; return [0.044 * Math.sin(a), 0.092, 0.044 * Math.cos(a) - 0.004]; }), sec(0.0815, 0.0820, 0.0580, -0.0640, 0.76), sec(0.0560, 0.1220, 0.0750, -0.0820, 0.8, 0.003), ...[[0, 0.0065], [-0.062, 0.0085], [-0.0970, 0.0088], [-0.1320, 0.0085], [-0.1670, 0.0078], [-0.2020, 0.0068], [-0.2370, 0.0055], [-0.2720, 0.0038], [-0.3060, 0.0018]].map(([y, v]) => sec(y, wa(-y), wf(-y), -wb(-y), 0.8, v)), sec(-0.3240, 0.0605, 0.0440, -0.0455)];
    for (const [i, j, y, z] of [[2, 3, d, d], [2, 4, 1, 0], [2, 5, d, -d], [3, 5, 0, -1], [4, 5, -d, -d], [4, 4, -1, 0], [4, 3, -d, d], [3, 3, 0, 1]]) R[i][j] = [X, y * rh, z * rh];
    R[2][2] = [0.104, 0.066, 0.0590]; R[2][6] = [0.104, 0.066, -0.0625]; R[3][2] = [0.108, 0, 0.0775]; R[3][6] = [0.108, 0, -0.0805]; R[1][4] = [0.086, 0.081, -0.002];
    const id = R.map((r, i) => r.map((p, j) => (i === 3 && j === 4 ? -1 : v.push(p) - 1)));
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 8; j++) if (!((i === 2 || i === 3) && (j === 3 || j === 4))) f.push([id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]]);
    const m = skin({ v, f }, fine > 0.7 ? 3 : 2), pos = m.v.flat(), nor = m.N.flat(), uv = m.v.flatMap((p) => [p[0], p[1]]), idx = m.f.flatMap((q) => [q[0], q[1], q[2], q[0], q[2], q[3]]); st.add(mesh(S.geo(pos, nor, uv, idx), M.white));
    for (const ring of m.rings) { const r = rim(ring, { f: 0.0028, wall: 0.0064, depth: ring[0].p[1] > 0.07 ? 0.016 : 0.022, k: 5 }); st.add(mesh(r.edge, M.white, { cast: false }), mesh(r.inside, M.dark, { cast: false })); }
    /* the seam between front and back: from the shoulder opening to the waist, and from the neck to the shoulder */
    const strip = (z) => ({ ...m, f: m.f.filter((q) => { let lo = 9, hi = -9; for (const i of q) { const w = m.v[i][2]; if (w < lo) lo = w; if (w > hi) hi = w; } return lo <= z && hi >= z; }) }), side = strip(-0.0010), top = strip(-0.0035);
    for (const s of [1, -1]) { const a = [], b = []; for (let i = 0; i <= 26; i++) { const q = hit(side, [0, mix(-0.0665, -0.3085, i / 26), -0.0010], [s, 0, 0]); if (q) a.push(q); } for (let i = 0; i <= 12; i++) { const q = hit(top, [s * mix(0.0520, 0.1210, i / 12), 0, -0.0035], [0, 1, 0]); if (q) b.push(q); } st.add(mesh(S.line(a, 0.0007, false), M.seam, { cast: false }), mesh(S.line(b, 0.0007, false), M.seam, { cast: false })); }
    st.add(mesh(turn([[0, -0.30], [0.045, -0.30, 0.004], [0.045, -0.343, 0.004], [0.0405, -0.348, 0.003], [0.0405, -0.40, 0.002], [0, -0.40]]), M.core), mesh(turn([[0, 0.05], [0.0375, 0.05], [0.0375, 0.0965, 0.002], [0.034, 0.0985, 0.001], [0, 0.0985]], { seg: 56 }), M.core));
    for (const s of [1, -1]) st.add(mesh(turn([[0, s * 0.08], [0.052, s * 0.08], [0.052, s * 0.1225, 0.002], [0.047, s * 0.1255, 0.0015], [0, s * 0.1255]], { axis: 'x', seg: 56 }), M.core));
    torso.add(merge(st));
  }

  /* ---------- head: a soft shell, hinged like every other joint: a dark core in a slot of the white hood. Its front is a shallow dish that gives light; the sensors sit in the dark crescent over the dish ---------- */
  /* the core of the head: stem radius r, core radius R, half width w; nod: how far the head goes up (minus) and down (plus), radians */
  const NK = { r: 0.0165, R: 0.0220, w: 0.0186, nod: [-0.35, 0.62] };
  const neck = parts.neck = G(0, 0.0985, -0.006), head = parts.head = G(0, 0.066, 0); torso.add(neck); neck.add(head);
  { const st = G(); st.add(mesh(turn([[0, 0], [0.0315, 0.0006, 0.001], [0.0255, 0.011, 0.01], [NK.r, 0.034, 0.022], [NK.r, 0.056], [0, 0.056]], { seg: 56 }), M.core), mesh(turn([[0, -NK.w], [NK.R, -NK.w, 0.0050], [NK.R, NK.w, 0.0050], [0, NK.w]], { axis: 'x', seg: 64 }), M.core, { pos: [0, 0.066, 0] })); neck.add(merge(st)); }
  {
    const st = G(0, 0.0585, 0.0350), tilt = 0.2, open = 0.0325, nu = Math.round(36 * fine), nv = S.seg(104), n = [0, -Math.sin(tilt), Math.cos(tilt)], up = [0, Math.cos(tilt), Math.sin(tilt)];
    /* the shell: a soft body, cut by the plane of the opening */
    const at = (th, ph) => { const s = Math.sin(th), d = [0, 1, 2].map((c) => -n[c] * Math.cos(th) + ((c === 0 ? -1 : 0) * Math.cos(ph) + up[c] * Math.sin(ph)) * s), r = 1 / pow(pow(pow(abs(d[0] / 0.0780), 2.3) + pow(abs(d[2] / 0.0800), 2.3), 2.25 / 2.3) + pow(abs(d[1] / 0.0780), 2.25), 1 / 2.25), p = d.map((x) => x * r), t = clamp(-p[1] / 0.0775, 0, 1); p[0] *= 1 - 0.07 * t * t; return p; };
    const rows = [], stop = []; for (let j = 0; j < nv; j++) { let lo = 1.2, hi = Math.PI - 0.2; for (let i = 0; i < 26; i++) { const k = (lo + hi) / 2, p = at(k, j / nv * TAU); if (open > p[1] * n[1] + p[2] * n[2]) lo = k; else hi = k; } stop.push(lo); }
    for (let i = 0; i <= nu; i++) rows.push(stop.map((e, j) => at(Math.max(1e-7, e * i / nu), j / nv * TAU)));
    const sg = grid(rows), sn = sg.attributes.normal, w = nv + 1, ring = S.edgeOf(rows[nu], (p, j) => [sn.getX(nu * w + j), sn.getY(nu * w + j), sn.getZ(nu * w + j)], () => n), e = rim(ring, { f: 0.0024, wall: 0.0056, depth: 0.012, k: 5 });
    /* The slot for the neck, across x and along the middle line b (angle from straight down, forward is plus). It is as long as `nod` needs and has round corners.
       parts.slot: where it begins and ends, degrees */
    const hw = NK.w + 0.0022, rc = 0.0135, RM = 0.079, [up0, dn0] = NK.nod, Cy = st.position.y, Cz = st.position.z;
    const Fs = (x, y, z) => { const t = clamp(-y / 0.0775, 0, 1); return pow(pow(abs(x / (1 - 0.07 * t * t) / 0.0780), 2.3) + pow(abs(z / 0.0800), 2.3), 2.25 / 2.3) + pow(abs(y / 0.0780), 2.25) - 1; }, ns = (p) => { const h = 2e-5, g = [0, 1, 2].map((k) => { const a = p.slice(), b = p.slice(); a[k] += h; b[k] -= h; return Fs(...a) - Fs(...b); }), l = Math.hypot(...g); return g.map((v) => v / l); };
    const on = (x, b) => { let lo = 0.03, hi = 0.11; for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; if (Fs(x, -k * Math.cos(b), k * Math.sin(b)) < 0) lo = k; else hi = k; } return [x, -lo * Math.cos(b), lo * Math.sin(b)]; };
    const swing = (b, a) => { const p = on(0, b), y = p[1] + Cy, z = p[2] + Cz; return { z: y * Math.sin(a) + z * Math.cos(a), d: Math.hypot(y, z) }; }, air = 0.0045; let b1 = -0.35, b0 = -0.45; while (b1 < 0.2 && swing(b1, dn0).z < NK.r + air) b1 += 0.004; while (b0 > -1.5 && (swing(b0, up0).z > -(NK.r + air) || swing(b0, 0).d < NK.R + air)) b0 -= 0.004;
    const mid = (b0 + b1) / 2, hl = RM * (b1 - b0) / 2, sd = (p) => { const u = abs(p[0]) - hw + rc, w = abs(RM * (Math.atan2(p[2], -p[1]) - mid)) - hl + rc; return Math.hypot(Math.max(u, 0), Math.max(w, 0)) + Math.min(Math.max(u, w), 0) - rc; }, line2 = [];
    for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) { for (let i = 0; i <= 9; i++) { const a = (a0 + i / 9) * Math.PI / 2; line2.push([sx * (hw - rc) + rc * Math.cos(a), sy * (hl - rc) + rc * Math.sin(a)]); } const last = line2[line2.length - 1], next = [[-(hw - rc), hl], [-hw, -(hl - rc)], [hw - rc, -hl], [hw, hl - rc]][a0], k = a0 % 2 ? 12 : 4; for (let i = 1; i < k; i++) line2.push([mix(last[0], next[0], i / k), mix(last[1], next[1], i / k)]); }
    const mc = on(0, mid), sr = rim(S.edgeOf(line2.map(([x, l]) => on(x, mid + l / RM)), ns, (p) => mc.map((v, k) => v - p[k])), { f: 0.0018, wall: 0.0050, depth: 0.010, k: 4 });
    const liner = []; for (let i = 0; i <= 14; i++) liner.push(stop.filter((_, j) => j % 4 === 0).map((e, j) => at(Math.max(1e-7, (e - 0.1) * i / 14), j * 4 / nv * TAU).map((v) => v * 0.925)));
    st.add(mesh(S.cut(sg, (p) => sd(p) + 0.0004), M.white), mesh(e.edge, M.white, { cast: false }), mesh(e.inside, M.dark, { cast: false }), mesh(sr.edge, M.white, { cast: false }), mesh(sr.inside, M.dark, { cast: false }), mesh(S.inward(grid(liner)), M.dark, { cast: false }));
    parts.slot = [b0, b1].map((b) => Math.round(b * 1800 / Math.PI) / 10);
    const c = [0, 1, 2].map((k) => ring.reduce((q, r) => q + r.p[k], 0) / ring.length), uw = ring.map((r) => { const q = r.p.map((x, k) => x - c[k]); return [q[0], q[1] * up[1] + q[2] * up[2]]; }), F = G(...c); F.rotation.x = tilt; st.add(F);
    const flat = (k, dy = 0, sx = 1, sy = 1) => uw.map(([x, y]) => [x * k * sx, y * k * sy + dy]), pr = flat(0.918);
    F.add(mesh(grid([[1, -0.012], [1, -0.0042], [0.985, -0.0034], [0.6, -0.0030], [0, -0.0028]].map(([k, z]) => pr.map(([x, y]) => [x * k, y * k, z])), false), M.glass, { cast: false }));
    /* the dish. Light comes from under the crescent, so it is brightest at the top */
    const DY = -0.0092, dish = flat(0.80, DY, 0.985, 0.90), dr = []; for (let i = 0; i <= 18; i++) { const q = i / 18, z = -0.0024 - 0.0125 * pow(1 - q * q, 0.72); dr.push(dish.map(([x, y]) => [x * q, y * q + DY * (1 - q), z])); }
    const dg = grid(dr, false), a = dg.attributes.position, col = [], hi = new THREE.Color(0xfff1de), lo = new THREE.Color(0xffcfa0), t = new THREE.Color(); for (let i = 0; i < a.count; i++) { const y = clamp((a.getY(i) + 0.064) / 0.112, 0, 1); const w = 1 - 0.42 * pow(Math.floor(i / (dish.length + 1)) / 18, 7) * (1 - y); t.copy(lo).lerp(hi, pow(y, 0.55)).multiplyScalar((0.62 + 4.1 * pow(y, 2.1)) * w); col.push(t.r, t.g, t.b); } dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    parts.glow = mesh(dg, new THREE.MeshBasicMaterial({ vertexColors: true }), { cast: false, receive: false }); parts.glow.name = 'glow'; F.add(parts.glow);
    F.add(mesh(grid([[1.026, -0.0032], [1.02, -0.0018], [1.004, -0.0016], [0.998, -0.0026]].map(([k, z]) => dish.map(([x, y]) => [x * k, (y - DY) * k + DY, z])), false), M.core, { cast: false }));
    /* the sensors: three openings, one larger than the two others, so that they do not look like a pair of eyes */
    const y0 = Math.max(...pr.map((q) => q[1])) - 0.0112; for (const [x, r] of [[-0.0190, 0.0056], [0.0070, 0.0034], [0.0220, 0.0034]]) { const p = [x, y0 - x * x * 3.4, 0]; F.add(mesh(turn([[r * 0.72, -0.0028], [r * 0.8, -0.0016, 0.0002], [r, -0.0016, 0.0003], [r, -0.0045]], { axis: 'z', seg: 32 }), M.core, { cast: false, pos: p }), mesh(turn([[0, -0.0012], [r * 0.4, -0.0015], [r * 0.74, -0.0027]], { axis: 'z', seg: 28, flip: false }), M.lensGlass, { cast: false, pos: p })); }
    const front = G(...F.position.toArray()); front.rotation.x = tilt; front.position.add(st.position); head.add(front);
    parts.eye = G(0, 0.05, 0.02); front.add(parts.eye);
    if (o.lamp !== false) { const l = parts.lamp = new THREE.SpotLight(0xffd3a0, 0, 2.2, 0.6, 1, 1.6); l.position.set(0, 0, 0.01); l.target.position.set(0, 0, 1); front.add(l, l.target); }
    const q = G(); q.add(st); head.add(merge(q)); parts.glow = head.getObjectByName('glow'); parts.gaze = tilt;
  }
  function glow(v) { parts.glow.material.color.setScalar(0.16 + 0.84 * v); if (parts.lamp) parts.lamp.intensity = 4.2 * v; }
  glow(1);

  /* ---------- one arm; the other one uses the same surfaces ----------
     JS, JE, JW: the hoods of shoulder, elbow and wrist, see makeHood() */
  const JS = { R: 0.0545, W: 0.0525, hw: 0.0262, h: 0.0900, rs: 0.0475, low: -0.0420, end: 73 }, JE = { R: 0.0460, W: 0.0430, hw: 0.0219, h: 0.0800, rs: 0.0402, low: -0.0575, end: 60, o: Z.EO, f: 0.0020, wall: 0.0052 }, JW = { R: 0.0390, W: 0.0368, hw: 0.0186, h: 0.0500, rs: 0.0338, low: -0.0370, end: 60, f: 0.0017, wall: 0.0048 };
  /* the core that fills a slot: its surface stays 1.8 mm below that of the hood, so it looks like a dark band let into the shell. stem: the neck between such a core and the part that carries it */
  const drum = (J) => { const n = 2.7, half = J.hw + 0.004, p = [[0, -half]]; for (let i = 0; i <= 12; i++) { const z = -half + 2 * half * i / 12; p.push([J.R * pow(1 - pow(abs(z) / J.W, n), 1 / n) - 0.0018, z]); } p.push([0, half]); return turn(p, { axis: 'z', seg: 64, raw: true }); };
  const stem = (J, r, len, axis, s, fl = 0.0055) => { const R0 = J.R - 0.0018, p = [[0, (R0 - 0.012) * s], [r + fl, (R0 - 0.012) * s]]; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push([r + fl - fl * Math.sin(a), (R0 - 0.004 + fl - fl * Math.cos(a)) * s]); } p.push([r, len * s], [0, len * s]); return turn(p, { axis, seg: 44, raw: true }); };
  /* the shell of a link: a turned sleeve, its end closed round the stem of the next joint (radius rn, middle at z = cz) */
  const sleeve = (y0, r0, mid, y1, r1, f1, rn, cz = 0) => {
    const g = G(), out = S.fillet([[r0 - 0.007, y0 - 0.0065], [r0 - 0.003, y0, 0.001], [r0, y0, 0.0012], ...S.flow([[r0, y0 - 0.0025], ...mid.map(([u, r]) => [r, mix(y0, y1, u)]), [r1 + 0.0007, y1 + 0.013]], Math.round(14 * fine)), [r1, y1, f1], [r1 - f1 - 0.0005, y1]]), n = S.seg(64), c = (r, y, z) => Array.from({ length: n }, (_, j) => [Math.cos(j / n * TAU) * r, y, Math.sin(j / n * TAU) * r + z]);
    const rows = out.map(([r, y]) => c(r, y, 0)), re = r1 - f1 - 0.0005, rh = rn + 0.0011; rows.push(c(mix(re, rh + 0.0010, 0.5), y1, cz * 0.5), c(rh + 0.0010, y1, cz), c(rh + 0.0003, y1 + 0.0003, cz), c(rh, y1 + 0.0010, cz)); g.add(mesh(grid(rows, false), M.white), mesh(turn([[0, y1 + 0.0058], [rh, y1 + 0.0058, 0.0008], [rh, y1 + 0.0009]], { seg: 64, flip: false, cz }), M.dark, { cast: false })); const a = g.children[0].geometry.attributes, k = Math.floor(rows.length / 3) * (n + 1); if (a.normal.getX(k) < 0) g.children[0].geometry = grid(rows, true); return g; };
  const plug = (r, y0, y1) => mesh(turn([[0, y0], [r, y0], [r, y1], [0, y1]], { seg: 40 }), M.dark, { cast: false });
  const H = Math.PI / 2, put = (m, p, r) => { if (p) m.position.set(...p); if (r) m.rotation.set(...r); return m; }, unit = (...m) => { const g = G(); g.add(...m.flat()); return merge(g); };
  const PART = {
    shoulderL: unit(mesh(drum(JS), M.core), mesh(stem(JS, 0.0222, 0.0705, 'x', -1), M.core)), shoulderR: unit(mesh(drum(JS), M.core), mesh(stem(JS, 0.0222, 0.0705, 'x', 1), M.core)),
    deltoidL: unit(hood(JS, M.white, M.dark, M.seam), plug(0.0432, -0.070, -0.100)), deltoidR: unit(put(hood(JS, M.white, M.dark, M.seam), null, [0, Math.PI, 0]), plug(0.0432, -0.070, -0.100)),
    upper: unit(sleeve(-0.0916, 0.0475, [[0.17, 0.0470], [0.46, 0.0445], [0.76, 0.0401]], -(LU - 0.068), 0.0368, 0.0095, 0.0172, 0.0068),
      put(mesh(drum(JE), M.core), [0, -LU, Z.EO], [0, H, 0]), mesh(turn([[0, -(LU - 0.0740)], [0.0172, -(LU - 0.0740)], [0.0172, -(LU - 0.0600)], [0.0172, -(LU - 0.0500)], [0.0173, -(LU - 0.0455)], [0.0186, -(LU - 0.0405)], [0, -(LU - 0.0280)]], { raw: true, seg: 44, cz: (y) => mix(Z.EO, 0.0068, ease(clamp((y + LU - 0.028) / 0.042, 0, 1))) }), M.core)),
    elbow: unit(put(hood(JE, M.white, M.dark, M.seam), null, [0, H, 0]), put(plug(0.0364, -0.0585, -0.092), [0, 0, -Z.EO])),
    fore: unit(sleeve(-0.0816, 0.0402, [[0.16, 0.0400], [0.45, 0.0380], [0.76, 0.0346]], -(LF - 0.050), 0.0322, 0.0085, 0.0158), put(mesh(drum(JW), M.core), [0, -LF, 0], [0, H, 0]), put(mesh(stem(JW, 0.0158, 0.0600, 'y', 1, 0.0045), M.core), [0, -LF, 0])),
    wrist: unit(put(hood(JW, M.white, M.dark, M.seam), null, [0, -H, 0]), plug(0.0300, -0.0375, -0.058)),
    flange: closed ? unit(mesh(turn([[0.0290, -0.0575], [0.0318, -0.0515, 0.0008], [0.0338, -0.0515, 0.001], [0.0338, -(Z.LW - 0.0012), 0.0012], [0.0311, -(Z.LW - 0.0012), 0.0004], [0.0311, -(Z.LW - 0.0060)]], { seg: 72, flip: false }), M.white), mesh(turn([[0.0298, -(Z.LW - 0.0060)], [0.0312, -(Z.LW - 0.0060)], [0.0312, -(Z.LW - 0.0003)], [0.0298, -(Z.LW - 0.0003)]], { seg: 72 }), M.dark, { cast: false }), mesh(turn([[0, -(Z.LW - 0.0060)], [0.0299, -(Z.LW - 0.0060)], [0.0299, -Z.LW, 0.0006], [0, -Z.LW]], { seg: 72 }), M.satin))
      : unit(mesh(turn([[0.0290, -0.0575], [0.0318, -0.0515, 0.0008], [0.0338, -0.0515, 0.001], [0.0338, -(Z.LW - 0.0125), 0.0022], [0.0302, -(Z.LW - 0.0125), 0.001], [0.0302, -(Z.LW - 0.014)]], { seg: 72, flip: false }), M.white), mesh(turn([[0, -(Z.LW - 0.0145)], [0.0296, -(Z.LW - 0.0145)], [0.0296, -(Z.LW - 0.009)], [0, -(Z.LW - 0.009)]], { seg: 48 }), M.dark, { cast: false }), mesh(turn([[0, -(Z.LW - 0.0100)], [0.0318, -(Z.LW - 0.0100), 0.0007], [0.0318, -Z.LW, 0.0007], [0, -Z.LW]], { seg: 72 }), M.satin))
  };
  /* the plain base: a dark ring of the right size with its blue line. In the film the finished base of tools.mjs takes its place */
  const base = merge((() => { const g = G(), line = mesh(new THREE.TorusGeometry(0.0344, 0.00075, 8, 112), M0.signal, { pos: [0, 0, 0.0125], cast: false }); line.name = 'ring'; g.add(mesh(turn([[0, 0], [0.035, 0, 0.002], [0.035, Z.TB, 0.0017], [0, Z.TB]], { axis: 'z', seg: 72 }), M.anodized || M0.graphite), line); return g; })());
  for (const [name, s] of [['left', 1], ['right', -1]]) {
    const P = parts[name], add = (key, g, src) => { P[key] = g; g.name = name + '.' + key; g.add(src.clone()); return g; };
    torso.add(add('shoulder', G(s * Z.SX, 0, 0), s > 0 ? PART.shoulderL : PART.shoulderR)); P.shoulder.add(add('deltoid', G(), s > 0 ? PART.deltoidL : PART.deltoidR));
    P.deltoid.add(add('upper', G(), PART.upper)); P.upper.add(add('elbow', G(0, -LU, Z.EO), PART.elbow)); P.elbow.add(add('fore', G(0, 0, -Z.EO), PART.fore)); P.fore.add(add('wrist', G(0, -LF, 0), PART.wrist)); P.wrist.add(add('flange', G(), PART.flange));
    const seat = G(0, -Z.LW, 0); seat.rotation.x = H; P.flange.add(seat); P.base = base.clone(); P.base.rotation.z = H; seat.add(P.base); P.ring = P.base.getObjectByName('ring'); P.ring.material = tint(M0.signal, { emissiveIntensity: 2.6 }); P.ring.material.emissive.setHex(0x1f6bff); P.mount = G(0, 0, Z.TB); seat.add(P.mount);
    /* the light that the blue ring of the plain base throws on the dark wall round it: two soft bands, each fades away from the ring */
    const hg = turn([[Z.TB * 0 + 0.03545, 0.0062], [0.03545, 0.0125], [0.03545, 0.0188]], { axis: 'z', seg: 56, raw: true }), hn = hg.attributes.position, hc = []; for (let i = 0; i < hn.count; i++) { const k = pow(1 - Math.min(1, abs(hn.getZ(i) - 0.0125) / 0.0063), 1.5); hc.push(0.10 * k, 0.36 * k, 1.0 * k); } hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3));
    P.halo = mesh(hg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), { cast: false, receive: false }); P.halo.name = 'halo'; seat.add(P.halo);
    P.arm = { s, S: [s * Z.SX, 0, 0], L1: Z.L1, L2: Z.L2, LW: Z.LW, TB: Z.TB, EO: Z.EO };
  }

  /* ---------- what carries it: a lifting column on a flat foot ---------- */
  const post = mesh(turn([[0, 0], [0.0355, 0], [0.0355, 1], [0, 1]], { seg: 48 }), M.anodized || M0.graphite); root.add(post);
  root.add(mesh(turn([[0, 0], [0.225, 0, 0.002], [0.225, 0.011, 0.0055], [0.080, 0.0175, 0.03], [0.0480, 0.042, 0.018], [0.0480, 0.085, 0.003], [0, 0.085]], { seg: 88 }), M.white));
  /* y: height of the shoulders above the foot */
  function setHeight(y) { torso.position.y = y; post.scale.y = y - 0.38; }
  setHeight(1.45);
  const v = new THREE.Vector3();
  function look(p) { root.updateMatrixWorld(true); const q = torso.worldToLocal(v.copy(p)).sub(neck.position); neck.rotation.y = clamp(Math.atan2(q.x, q.z), -1.3, 1.3); head.rotation.x = clamp(Math.atan2(0.066 - q.y, Math.hypot(q.x, q.z)) - parts.gaze, ...NK.nod); }
  /* how strongly the blue ring of the plain base shines, 0 to 1.5; both sides if none is named */
  function ring(v, side) { for (const n of side ? [side] : ['left', 'right']) { parts[n].ring.material.emissiveIntensity = 2.6 * v; parts[n].halo.material.color.setScalar(0.75 * v); } }
  ring(1);
  /* mm: how many millimetres one pixel of the canvas shows. The fine lines are 1.4 mm wide; thinner than a pixel they would flicker, so they are switched off */
  const detail = (mm) => { M.seam.visible = mm < 1.5; };
  torso.name = 'torso'; neck.name = 'neck'; head.name = 'head'; root.name = 'robot';
  return { root, parts, size: Z, setHeight, look, glow, ring, detail, M };
}
