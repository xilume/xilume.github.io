/* Shapes used on the home stage: the tools, the tool-side module and the base.
   Tool frame, as in a ToolIF description: metres, origin on the mount face, +z from the mount to the far end.
   The same shapes are sampled into the point clouds in /toolif/shapes.js (see scripts/sample-shapes.mjs). */
import * as THREE from '../vendor/three/three.module.min.mjs';

const V2 = (x, y) => new THREE.Vector2(x, y);
const pick = (mats, name) => (mats && mats[name]) || undefined;

/* a solid of revolution about z. profile: [[radius, z], ...] from one end of the axis to the other */
export function lathe(profile, seg = 72) {
  const g = new THREE.LatheGeometry(profile.map((p) => V2(Math.max(p[0], 1e-6), p[1])), seg);
  g.rotateX(Math.PI / 2);       /* three turns about y; the tools' axis is z */
  return faceOut(g);
}
/* make every face look away from the middle of the solid, whatever order it was built in */
export function faceOut(g, centre) {
  g.computeBoundingBox();
  const c = centre || g.boundingBox.getCenter(new THREE.Vector3());
  const p = g.attributes.position, i = g.index.array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  let sum = 0;
  for (let k = 0; k < i.length; k += 3) {
    a.fromBufferAttribute(p, i[k]); b.fromBufferAttribute(p, i[k + 1]); d.fromBufferAttribute(p, i[k + 2]);
    n.subVectors(b, a).cross(d.clone().sub(a));
    sum += n.dot(a.add(b).add(d).multiplyScalar(1 / 3).sub(c));
  }
  if (sum < 0) for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
  g.computeVertexNormals();
  return g;
}
/* profile of a cylinder with rounded edges, from z0 to z1 */
export function can(r, z0, z1, f = 0.002, n = 5) {
  const p = [[0, z0]];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI / 2; p.push([r - f + f * Math.cos(a), z0 + f + f * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; p.push([r - f + f * Math.cos(a), z1 - f + f * Math.sin(a)]); }
  p.push([0, z1]);
  return p;
}
/* normals: smooth across a curved surface, sharp where two faces meet at more than `deg` degrees */
export function crease(geo, deg = 34) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, a = p.array, cos = Math.cos(deg * Math.PI / 180);
  const fn = new Float32Array(n), w = new Float32Array(n), at = new Map(), keys = new Array(n), out = new Float32Array(n * 3);
  const q = (v) => Math.round(v * 2e6);
  for (let i = 0; i < n; i += 3) {
    const k = i * 3, ux = a[k + 3] - a[k], uy = a[k + 4] - a[k + 1], uz = a[k + 5] - a[k + 2], vx = a[k + 6] - a[k], vy = a[k + 7] - a[k + 1], vz = a[k + 8] - a[k + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1e-20;
    fn[i] = x / l; fn[i + 1] = y / l; fn[i + 2] = z / l; w[i] = l;
    for (let c = 0; c < 3; c++) {
      const e = (i + c) * 3, key = keys[i + c] = q(a[e]) + ',' + q(a[e + 1]) + ',' + q(a[e + 2]), l2 = at.get(key);
      if (l2) l2.push(i); else at.set(key, [i]);
    }
  }
  for (let i = 0; i < n; i++) {
    const f = i - i % 3;
    let x = 0, y = 0, z = 0;
    for (const o of at.get(keys[i])) if (fn[f] * fn[o] + fn[f + 1] * fn[o + 1] + fn[f + 2] * fn[o + 2] > cos) { x += fn[o] * w[o]; y += fn[o + 1] * w[o]; z += fn[o + 2] * w[o]; }
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}
/* points on a smooth line through the given ones */
const flow = (pts, n = 18) => new THREE.SplineCurve(pts.map((p) => V2(p[0], p[1]))).getPoints(n).map((p) => [p.x, p.y]);
function mesh(geo, mats, name, opt = {}) {
  const m = new THREE.Mesh(crease(geo, opt.crease), pick(mats, name));
  m.userData.mat = name;
  m.castShadow = opt.cast !== false;
  m.receiveShadow = opt.receive !== false;
  if (opt.pos) m.position.set(opt.pos[0], opt.pos[1], opt.pos[2]);
  return m;
}

/* a flat piece of a ring: radii r0 to r1, from angle a0 round to a1 (anticlockwise from +x), from z0 up to z1 */
function sector(r0, r1, a0, a1, z0, z1, edge = 0.00025) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1 - edge, a0, a1, false);
  s.absarc(0, 0, r0 + edge, a1, a0, true);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * edge, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, curveSegments: 30 });
  g.translate(0, 0, z0 + edge);
  return g;
}

/* ---------- the two faces that meet. The base's face has a well with three locking ramps round ten spring contacts.
   The tool's face has a collar with three lugs, and ten pads set inside the collar. The lugs drop through the gaps between the ramps,
   and a 40 degree twist carries them under the ramps while each pad comes to rest on its contact.
   Millimetres, in the base's own frame; the tool's frame is the same turned a quarter turn about z. ---------- */
const DEG = Math.PI / 180;
const PINS = [[0.1, 8.7], [8.9, 7.4], [11.2, 3.9], [-6.4, 2.4], [-9.6, 0.6], [-3.7, -4.5], [-0.9, -3.9], [8.4, -6.7], [11.6, -5.8], [7.4, -12.2]];
const RAMP = { r0: 0.0199, r1: 0.0272, at: [90, 210, 330], half: 43, lead: 13 };          /* each ramp, then its lower lead-in, then a gap */
const TWIST = 40;
const INDEX = 134;          /* where the base carries its index mark. Chosen so the mark faces the viewer while a tool is changed at the rack */

/* ---------- tool-side module: the round part every tool carries ---------- */
export function buildModule(mats) {
  const g = new THREE.Group();
  g.add(mesh(lathe(can(0.030, 0, 0.0195, 0.0016)), mats, 'module'));
  /* index marks on the side: a dot where the base's line stands when the base is pressed on,
     and a line that the base's line comes round to as the twist locks. They are markings, so they are left out of the sampled shape */
  const ia = (INDEX + 90) * DEG, io = ia - TWIST * DEG;
  const line = mesh(new THREE.BoxGeometry(0.0006, 0.0022, 0.0050), mats, 'index', { pos: [Math.cos(ia) * 0.03, Math.sin(ia) * 0.03, 0.0043], cast: false });
  line.rotation.z = ia;
  const dot = mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.0006, 18).rotateZ(Math.PI / 2), mats, 'index', { pos: [Math.cos(io) * 0.03, Math.sin(io) * 0.03, 0.0034], cast: false });
  dot.rotation.z = io;
  for (const m of [line, dot]) { m.name = 'index'; g.add(m); }
  /* the face that meets the base. It stands proud of the mount plane (z below 0) and goes into the base's well,
     so it is left out of the tool's sampled shape */
  const mate = (m) => { m.name = 'mate'; g.add(m); };
  const gap = RAMP.half + RAMP.lead + (120 - 2 * RAMP.half - RAMP.lead) / 2;          /* from a ramp's middle to the middle of the gap after it */
  /* one machined piece: a collar that goes into the channel round the base's contacts, with the three lugs standing out from it */
  mate(mesh(lathe([[0.0166, 0.0003], [0.0166, -0.0026], [0.0169, -0.0029], [0.0192, -0.0029], [0.0195, -0.0026], [0.0195, 0.0003]], 72), mats, 'alu', { cast: false }));
  for (const c of RAMP.at) {
    const a = (c + gap + 90 - TWIST) * DEG;                                           /* where the lug ends up once locked */
    mate(mesh(sector(0.0190, RAMP.r1 - 0.0004, a - 7.5 * DEG, a + 7.5 * DEG, -0.0029, 0.0003, 0.0003), mats, 'alu', { cast: false }));
  }
  /* inside the collar, lower than its rim: the pad carrier */
  mate(mesh(lathe([[0, -0.0015], [0.0167, -0.0015], [0.0167, 0.0003], [0, 0.0003]], 72), mats, 'graphite', { cast: false }));
  for (const q of PINS) {
    const pad = new THREE.CylinderGeometry(0.0013, 0.0013, 0.00014, 20).rotateX(Math.PI / 2);
    mate(mesh(pad, mats, 'gold', { pos: [-q[1] / 1000, q[0] / 1000, -0.00155], cast: false }));
  }
  return g;
}

/* ---------- clothes iron: 100 x 236 x 124 mm, sole at z = 0.124 ---------- */
function ironOutline(W, Lr, Lf, n = 90) {
  const side = [];
  for (let i = 0; i <= n; i++) {
    const u = (1 - Math.cos(i / n * Math.PI)) / 2, y = -Lr + u * (Lr + Lf);          /* points close together where the outline turns */
    const rear = Math.sqrt(1 - Math.pow(1 - Math.min(1, u / 0.15), 2.4));
    const taper = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (u - 0.26) / 0.74), 1.9)), 0.66);
    side.push([W * rear * taper, y]);
  }
  const out = side.slice();
  for (let i = n - 1; i > 0; i--) out.push([-side[i][0], side[i][1]]);
  return out;                                         /* rear centre, right side, tip, left side */
}
export function buildIron(mats) {
  const g = new THREE.Group();
  g.name = 'iron';
  const zSole = 0.124, tSole = 0.006;
  /* sole plate */
  const o = ironOutline(0.0486, 0.1166, 0.1166);
  const shape = new THREE.Shape(o.map((p) => V2(p[0], p[1])));
  const sole = new THREE.ExtrudeGeometry(shape, { depth: tSole - 0.0024, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 3, curveSegments: 4 });
  sole.translate(0, 0, zSole - tSole + 0.0012);
  g.add(mesh(sole, mats, 'steel'));
  /* body: a low dome over the outline, tall at the back and low at the nose */
  const base = ironOutline(0.0462, 0.112, 0.110), N = base.length, J = 26;
  const pos = [], idx = [];
  const zb = zSole - tSole;
  const H = (y) => 0.012 + 0.030 * (1 - (y + 0.112) / 0.222);          /* body height along the iron */
  for (let j = 0; j <= J; j++) {
    const a = j / J * Math.PI / 2, up = Math.pow(Math.sin(a), 0.84), w = j === J ? 0 : Math.pow(Math.cos(a), 0.58), l = 1 - 0.36 * (1 - Math.cos(a)), t = j / J;
    for (let i = 0; i < N; i++) pos.push(base[i][0] * w, (base[i][1] + 0.004) * l - 0.004 - 0.012 * t * t, zb - H(base[i][1]) * up);
  }
  for (let j = 0; j < J; j++) for (let i = 0; i < N; i++) {
    const a = j * N + i, b = j * N + (i + 1) % N, c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  pos.push(0, 0, zb);                                 /* closed underneath, so inside and outside are defined */
  for (let i = 0; i < N; i++) idx.push(i, (i + 1) % N, (J + 1) * N);
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setIndex(idx);
  faceOut(body, new THREE.Vector3(0, -0.01, zb - 0.008));
  g.add(mesh(body, mats, 'shell', { crease: 50 }));
  /* dark band where the body meets the sole */
  const band = new THREE.ExtrudeGeometry(new THREE.Shape(ironOutline(0.0474, 0.1146, 0.1136).map((p) => V2(p[0], p[1]))), { depth: 0.0034, bevelEnabled: false, curveSegments: 4 });
  band.translate(0, 0, zb - 0.0034);
  g.add(mesh(band, mats, 'graphite'));
  /* handle: one bar from the back of the body to its nose */
  const curve = new THREE.CatmullRomCurve3([[-0.083, 0.098], [-0.092, 0.066], [-0.080, 0.043], [-0.044, 0.0375], [0.008, 0.0375], [0.048, 0.042], [0.074, 0.058], [0.084, 0.086], [0.0862, 0.1125]].map((p) => new THREE.Vector3(0, p[0], p[1])));
  const handle = new THREE.TubeGeometry(curve, 128, 0.0105, 30, false);
  handle.scale(1.42, 1, 1);
  g.add(mesh(handle, mats, 'graphite', { crease: 60 }));
  /* neck between the handle and the module */
  g.add(mesh(lathe([[0, 0.018], [0.0165, 0.018], [0.0165, 0.024], [0.0125, 0.03], [0.0125, 0.036], [0, 0.036]], 40), mats, 'anodized'));
  /* temperature dial with its mark, and the light that shows heat is on */
  g.add(mesh(lathe(can(0.0125, 0.0862, 0.0905, 0.0006), 48), mats, 'alu', { pos: [0, -0.046, 0], cast: false }));
  g.add(mesh(lathe(can(0.0112, 0.0765, 0.0885, 0.0012), 48), mats, 'graphite', { pos: [0, -0.046, 0] }));
  const notch = mesh(new THREE.BoxGeometry(0.0011, 0.0056, 0.0006), mats, 'shell', { pos: [0, -0.0402, 0.0765], cast: false });
  notch.name = 'index';
  g.add(notch);
  const led = mesh(new THREE.CapsuleGeometry(0.0019, 0.010, 6, 14), mats, 'led', { pos: [0, 0.037, 0.1008], cast: false });
  led.rotation.x = 0.2;
  led.name = 'led';
  g.add(led);
  g.add(buildModule(mats));
  return g;
}

/* ---------- electric carving knife: 60 x 60 x 440 mm, edge on +y ---------- */
export function buildKnife(mats) {
  const g = new THREE.Group();
  g.name = 'knife';
  /* housing */
  const prof = [[0, 0.0185], [0.0150, 0.0185], [0.0190, 0.022], [0.0228, 0.034], [0.0252, 0.06], [0.0246, 0.09], [0.0222, 0.125], [0.0206, 0.155], [0.0212, 0.182], [0.0204, 0.198], [0.0168, 0.206], [0, 0.207]];
  const dense = new THREE.SplineCurve(prof.slice(1, -1).map((p) => V2(p[0], p[1]))).getPoints(40).map((p) => [p.x, p.y]);
  const house = lathe([prof[0], ...dense, prof[prof.length - 1]], 56);
  house.scale(1, 0.94, 1);
  g.add(mesh(house, mats, 'shell'));
  /* grip */
  const grip = lathe([[0.0240, 0.098], [0.0246, 0.101], [0.0224, 0.128], [0.0213, 0.150], [0.0207, 0.153]], 56);
  grip.scale(1.012, 0.951, 1);
  g.add(mesh(grip, mats, 'graphite', { cast: false }));
  /* switch on the back */
  const sw = new THREE.CapsuleGeometry(0.0042, 0.016, 5, 12);
  sw.rotateX(Math.PI / 2);
  g.add(mesh(sw, mats, 'graphite', { pos: [0, -0.0222, 0.074], cast: false }));
  /* vents */
  for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) {
    const v = mesh(new THREE.BoxGeometry(0.0012, 0.013, 0.0017), mats, 'graphite', { pos: [sx * (0.0222 + k * 0.0006), 0, 0.0325 + k * 0.0052], cast: false });
    g.add(v);
  }
  /* collar the blades run in */
  const collar = lathe([[0, 0.204], [0.0150, 0.204], [0.0150, 0.211], [0.0112, 0.2225], [0, 0.2225]], 28);
  collar.scale(0.42, 1.0, 1);
  g.add(mesh(collar, mats, 'graphite'));
  /* two serrated blades */
  const pitch = 0.0056;
  const arc = (z, a, c, b) => {          /* y on a quadratic curve a, c, b (each [z, y]) at a given z */
    let lo = 0, hi = 1;
    for (let k = 0; k < 24; k++) { const s = (lo + hi) / 2, v = (1 - s) * (1 - s) * a[0] + 2 * s * (1 - s) * c[0] + s * s * b[0]; if (v < z) lo = s; else hi = s; }
    const s = (lo + hi) / 2;
    return (1 - s) * (1 - s) * a[1] + 2 * s * (1 - s) * c[1] + s * s * b[1];
  };
  const spine = (z) => (z <= 0.418 ? -0.0108 : arc(z, [0.418, -0.0108], [0.4375, -0.0102], [0.44, -0.0035]));
  const round = (z) => (z <= 0.408 ? 0.0118 : arc(z, [0.408, 0.0118], [0.435, 0.0085], [0.44, -0.0035]));
  const zs = [0.214, 0.225, 0.236];
  const teeth = Math.round((0.408 - 0.236) / pitch);
  for (let i = 1; i <= teeth * 2; i++) zs.push(0.236 + i * pitch / 2);
  for (let i = 1; i <= 16; i++) zs.push(0.408 + 0.032 * Math.sin(i / 16 * Math.PI / 2));
  const edge = (z, i) => round(z) - (i > 2 && i <= 2 + teeth * 2 && i % 2 ? 0.0016 : 0);
  const blades = new THREE.Group();
  blades.name = 'blades';
  for (const sx of [-1, 1]) {
    /* across: spine outside, where the grind begins, the edge, back along the flat inner side */
    const pos = [], idx = [], x1 = sx * 0.00115, x0 = sx * 0.00028, xe = sx * 0.0004;
    zs.forEach((z, i) => {
      const ys = spine(z), ye = Math.max(ys + 0.00002, edge(z, i)), yb = Math.max(ys + 0.00001, Math.min(ye - 0.00001, round(z) - 0.0068));
      pos.push(x1, ys, z, x1, yb, z, xe, ye, z, x0, ye, z, x0, ys, z);
    });
    const C = 5, L = zs.length;
    for (let i = 0; i < L - 1; i++) for (let k = 0; k < C; k++) { const a = i * C + k, b = i * C + (k + 1) % C; idx.push(a, b, a + C, b, b + C, a + C); }
    for (const e of [0, (L - 1) * C]) for (let k = 1; k < C - 1; k++) { if (e) idx.push(e, e + k + 1, e + k); else idx.push(e, e + k, e + k + 1); }
    if (sx < 0) for (let k = 0; k < idx.length; k += 3) { const v = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = v; }
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.setIndex(idx);
    const m = mesh(b, mats, 'steel', { crease: 3 });
    m.name = sx > 0 ? 'bladeA' : 'bladeB';
    blades.add(m);
  }
  g.add(blades);
  g.add(buildModule(mats));
  return g;
}

/* ---------- electric screwdriver: 60 x 60 x 235 mm, bit tip at z = 0.235 ---------- */
export function buildDriver(mats) {
  const g = new THREE.Group();
  g.name = 'driver';
  g.add(mesh(lathe(can(0.018, 0.0195, 0.030, 0.001), 40), mats, 'graphite'));
  g.add(mesh(lathe([[0, 0.026], [0.0205, 0.026], ...flow([[0.0212, 0.0262], [0.0230, 0.0282], [0.0235, 0.0315]], 6), [0.0235, 0.106], ...flow([[0.0235, 0.109], [0.0231, 0.119], [0.0217, 0.131], [0.0194, 0.145], [0.0170, 0.1555]], 22), [0.0158, 0.1588], [0.0148, 0.1595], [0, 0.1595]], 88), mats, 'shell'));
  g.add(mesh(lathe([[0, 0.050], [0.0238, 0.050], ...flow([[0.0243, 0.0502], [0.0250, 0.0514], [0.0252, 0.0535]], 6), [0.0252, 0.1025], ...flow([[0.0252, 0.1028], [0.0250, 0.1048], [0.0243, 0.1058]], 6), [0.0238, 0.106], [0, 0.106]], 88), mats, 'graphite'));
  for (let k = 0; k < 5; k++) g.add(mesh(new THREE.TorusGeometry(0.0251, 0.0005, 8, 88), mats, 'rubber', { pos: [0, 0, 0.060 + k * 0.009], cast: false }));
  g.add(mesh(lathe(can(0.0212, 0.1375, 0.1402, 0.0005), 72), mats, 'alu', { cast: false }));
  /* the part that turns: chuck and bit */
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.add(mesh(lathe([[0, 0.158], [0.0125, 0.158], [0.0125, 0.176], [0.0085, 0.188], [0, 0.188]], 36), mats, 'graphite'));
  for (let k = 0; k < 3; k++) {
    const a = k * 2.0944, flat = mesh(new THREE.BoxGeometry(0.0022, 0.0052, 0.012), mats, 'alu', { pos: [Math.cos(a) * 0.0119, Math.sin(a) * 0.0119, 0.167], cast: false });
    flat.rotation.z = a;
    spin.add(flat);
  }
  const bit = lathe([[0, 0.186], [0.0034, 0.186], [0.0034, 0.2235], [0.0025, 0.2310], [0.0009, 0.2348], [0, 0.235]], 6);
  spin.add(mesh(bit, mats, 'steel'));
  g.add(spin);
  g.add(buildModule(mats));
  return g;
}

/* ---------- work light: 60 x 60 x 152 mm, lens at z = 0.152 ---------- */
export function buildTorch(mats) {
  const g = new THREE.Group();
  g.name = 'torch';
  g.add(mesh(lathe(can(0.0165, 0.0195, 0.029, 0.001), 40), mats, 'graphite'));
  g.add(mesh(lathe([[0, 0.026], [0.0160, 0.026], [0.0172, 0.0268], [0.0176, 0.0292], [0.0176, 0.099], ...flow([[0.0176, 0.1005], [0.0184, 0.1075], [0.0216, 0.1155], [0.0262, 0.1228], [0.0290, 0.1282]], 24), [0.0296, 0.1300], [0.0296, 0.1478], [0.0291, 0.1494], [0.0280, 0.1502], [0, 0.1502]], 96), mats, 'anodized'));
  g.add(mesh(lathe([[0, 0.044], [0.0180, 0.044], [0.0186, 0.0455], [0.0186, 0.0915], [0.0180, 0.093], [0, 0.093]], 48), mats, 'graphite'));
  for (let k = 0; k < 8; k++) g.add(mesh(new THREE.TorusGeometry(0.0187, 0.0005, 6, 48), mats, 'anodized', { pos: [0, 0, 0.0485 + k * 0.0057], cast: false }));
  g.add(mesh(new THREE.TorusGeometry(0.0272, 0.0011, 8, 64), mats, 'alu', { pos: [0, 0, 0.1502], cast: false }));
  for (let k = 0; k < 10; k++) {
    const a = k * 0.6283, fin = mesh(new THREE.BoxGeometry(0.0016, 0.004, 0.013), mats, 'graphite', { pos: [Math.cos(a) * 0.0289, Math.sin(a) * 0.0289, 0.1382], cast: false });
    fin.rotation.z = a + Math.PI / 2;
    g.add(fin);
  }
  const lens = mesh(new THREE.CircleGeometry(0.0263, 48), mats, 'lens', { pos: [0, 0, 0.1512], cast: false });
  lens.name = 'lens';
  g.add(lens);
  g.add(buildModule(mats));
  return g;
}

/* ---------- hot glue gun: 60 x 60 x 200 mm, tip at z = 0.2 ---------- */
export function buildGlue(mats) {
  const g = new THREE.Group();
  g.name = 'glue';
  g.add(mesh(lathe(can(0.018, 0.0195, 0.030, 0.001), 40), mats, 'graphite'));
  g.add(mesh(lathe([[0, 0.026], [0.0213, 0.026], ...flow([[0.0221, 0.0262], [0.0240, 0.0282], [0.0245, 0.0315]], 6), [0.0245, 0.112], ...flow([[0.0245, 0.114], [0.0241, 0.1215], [0.0226, 0.1290], [0.0206, 0.1332]], 16), [0.0198, 0.1335], [0, 0.1335]], 88), mats, 'shell'));
  g.add(mesh(lathe([[0, 0.060], [0.0248, 0.060], [0.0255, 0.0606], [0.0258, 0.0625], [0.0258, 0.0975], [0.0255, 0.0994], [0.0248, 0.100], [0, 0.100]], 88), mats, 'graphite'));
  g.add(mesh(lathe([[0, 0.132], [0.0165, 0.132], [0.0165, 0.150], [0.0125, 0.158], [0, 0.158]], 40), mats, 'anodized'));
  for (let k = 0; k < 3; k++) g.add(mesh(new THREE.TorusGeometry(0.0166, 0.0007, 6, 40), mats, 'graphite', { pos: [0, 0, 0.137 + k * 0.0048], cast: false }));
  g.add(mesh(lathe([[0, 0.1565], [0.0085, 0.1565], [0.0085, 0.162], [0.0072, 0.167], [0.0027, 0.1935], [0.0016, 0.2], [0, 0.2]], 28), mats, 'gold'));
  const led = mesh(new THREE.CapsuleGeometry(0.0021, 0.009, 4, 10), mats, 'led', { pos: [0, 0.0246, 0.044], cast: false });
  led.rotation.x = Math.PI / 2;
  led.name = 'led';
  g.add(led);
  g.add(buildModule(mats));
  return g;
}

/* ---------- the base, outside only: a 70 mm disc, 31.5 mm tall, robot side at z = 0 ---------- */
/* ---------- the base: 70 mm across, 31.5 mm tall. Its outside only, drawn from simple solids:
   a housing in stacked bands, two side ports, and the tool face with three locking ramps around ten spring contacts ---------- */
export function buildBase(mats) {
  const g = new THREE.Group();
  g.name = 'basalt';
  const R = 0.035, T = 0.0315, e = 0.0002;
  const WELL = 0.0276, FLOOR = T - 0.0034, DISC = T - 0.0028;
  /* housing and the outer ring of the face, down into the well */
  g.add(mesh(lathe([[0, 0], [R - 0.0022, 0], [R, 0.0022], [R, 0.0100], [R - 0.0009, 0.0106], [R - 0.0009, 0.0144], [R, 0.0150],
    [R, 0.0236], [R - 0.0007, 0.0239], [R - 0.0007, 0.0247], [R, 0.0250], [R, T - 0.0017], [R - 0.0005, T - 0.0008], [R - 0.0017, T],
    [WELL + e, T], [WELL, T - e], [WELL, FLOOR - 0.0006], [0, FLOOR - 0.0006]], 112), mats, 'anodized'));
  const glow = mesh(new THREE.TorusGeometry(R - 0.0006, 0.00075, 8, 112), mats, 'signal', { pos: [0, 0, 0.0125], cast: false });
  glow.name = 'ring';
  g.add(glow);
  /* the floor of the well, with the raised middle that carries the contacts */
  g.add(mesh(lathe([[0, DISC], [0.0160, DISC], [0.0162, DISC - e], [0.0162, FLOOR - 0.0003], [0.0197, FLOOR - 0.0003], [0.0197, FLOOR], [WELL - 0.0001, FLOOR], [WELL - 0.0001, FLOOR - 0.001], [0, FLOOR - 0.001]], 96), mats, 'graphite', { cast: false }));
  /* three locking ramps, each with its lower lead-in */
  const D = DEG;
  for (const at of RAMP.at) {
    const c = at * D, h = RAMP.half * D;
    g.add(mesh(sector(RAMP.r0, RAMP.r1, c - h, c + h, FLOOR, T - 0.0005), mats, 'ramp', { cast: false }));
    g.add(mesh(sector(RAMP.r0, RAMP.r1, c + h, c + h + RAMP.lead * D, FLOOR, T - 0.0021), mats, 'ramp', { cast: false }));
  }
  /* index line on the side: it starts over the tool's dot and comes round to the tool's line as the twist locks */
  const tick = mesh(new THREE.BoxGeometry(0.0006, 0.0022, 0.0044), mats, 'index', { pos: [Math.cos(INDEX * D) * R, Math.sin(INDEX * D) * R, 0.0275], cast: false });
  tick.rotation.z = INDEX * D;
  tick.name = 'index';
  g.add(tick);
  /* ten spring contacts, in the groups they are wired in */
  for (const q of PINS) {
    g.add(mesh(lathe(can(0.00105, DISC - 0.0002, DISC + 0.0012, 0.00045, 3), 14), mats, 'gold', { pos: [q[0] / 1000, q[1] / 1000, 0], cast: false }));
    g.add(mesh(new THREE.TorusGeometry(0.00155, 0.00028, 6, 18), mats, 'rubber', { pos: [q[0] / 1000, q[1] / 1000, DISC + 0.00005], cast: false }));
  }
  /* on the outer ring, at the angles of the real part: three locating studs and four screws */
  for (const at of [55, 203, 303]) {
    const a = at * D;
    g.add(mesh(lathe(can(0.00135, T - 0.0004, T + 0.0029, 0.0009, 4), 16), mats, 'gold', { pos: [Math.cos(a) * 0.0318, Math.sin(a) * 0.0318, 0], cast: false }));
  }
  for (const at of [114, 151, 231, 334]) {
    const b = at * D;
    g.add(mesh(lathe(can(0.00195, T - 0.0006, T + 0.00035, 0.0004, 3), 16), mats, 'steel', { pos: [Math.cos(b) * 0.0316, Math.sin(b) * 0.0316, 0], cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.00085, 0.00085, 0.0003, 6).rotateX(Math.PI / 2), mats, 'rubber', { pos: [Math.cos(b) * 0.0316, Math.sin(b) * 0.0316, T + 0.00032], cast: false }));
  }
  /* two side ports */
  for (const a of [-0.42, 0.42]) {
    const port = new THREE.Group();
    port.add(mesh(new THREE.BoxGeometry(0.0162, 0.0036, 0.0102), mats, 'graphite', { cast: false }));
    port.add(mesh(new THREE.BoxGeometry(0.0128, 0.0040, 0.0070), mats, 'rubber', { cast: false }));
    port.add(mesh(new THREE.BoxGeometry(0.0096, 0.0043, 0.0016), mats, 'gold', { pos: [0, 0, -0.0012], cast: false }));
    port.position.set(Math.sin(a) * (R - 0.0006), Math.cos(a) * (R - 0.0006), 0.0224);
    port.rotation.z = -a;
    g.add(port);
  }
  return g;
}
