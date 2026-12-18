/* Shapes used on the home stage: the two tools, the tool-side module and the base.
   Tool frame, as in a ToolIF description: metres, origin on the mount face, +z from the mount to the far end.
   The same shapes are sampled into the point clouds in /toolif/shapes.js (see scripts/sample-shapes.mjs). */
import * as THREE from '../vendor/three/three.module.min.mjs';

const V2 = (x, y) => new THREE.Vector2(x, y);
const pick = (mats, name) => (mats && mats[name]) || undefined;

/* a solid of revolution about z. profile: [[radius, z], ...] from one end of the axis to the other */
export function lathe(profile, seg = 64) {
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
function mesh(geo, mats, name, opt = {}) {
  const m = new THREE.Mesh(geo, pick(mats, name));
  m.userData.mat = name;
  m.castShadow = opt.cast !== false;
  m.receiveShadow = opt.receive !== false;
  if (opt.pos) m.position.set(opt.pos[0], opt.pos[1], opt.pos[2]);
  return m;
}

/* ---------- tool-side module: the round part every tool carries ---------- */
export function buildModule(mats) {
  const g = new THREE.Group();
  g.add(mesh(lathe(can(0.030, 0, 0.0195, 0.0016)), mats, 'module'));
  const ring = new THREE.TorusGeometry(0.0287, 0.0009, 10, 72);
  g.add(mesh(ring, mats, 'gold', { pos: [0, 0, 0.0052], cast: false }));
  const mark = mesh(new THREE.BoxGeometry(0.0016, 0.0024, 0.006), mats, 'gold', { pos: [0, 0.0288, 0.012], cast: false });
  g.add(mark);                                       /* index mark: shows the 40 degree twist */
  return g;
}

/* ---------- clothes iron: 102 x 236 x 124 mm, sole at z = 0.124 ---------- */
function ironOutline(W, Lr, Lf, n = 44) {
  const side = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, y = -Lr + u * (Lr + Lf);
    const rear = Math.pow(Math.min(1, u / 0.1), 0.5);
    const taper = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (u - 0.3) / 0.7), 1.9)), 0.62);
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
  /* body: the outline lofted up into a low shell, tall at the back and low at the tip */
  const base = ironOutline(0.0462, 0.112, 0.110), N = base.length, J = 12;
  const pos = [], idx = [];
  const zb = zSole - tSole;
  const H = (y) => 0.012 + 0.030 * (1 - (y + 0.112) / 0.222);          /* body height along the iron */
  for (let j = 0; j <= J; j++) {
    const t = j / J, s = Math.sin(t * Math.PI / 2);
    const w = 1 - 0.58 * t * t, l = 1 - 0.34 * t * t;
    for (let i = 0; i < N; i++) {
      const x = base[i][0] * w, y0 = base[i][1];
      const y = -0.012 * t * t + (y0 + 0.004) * l - 0.004;
      pos.push(x, y, zb - (t < 0.12 ? 0.0105 * (t / 0.12) : 0.0105 + (H(y0) - 0.0105) * ((s - 0.187) / 0.813)));
    }
  }
  let cy = 0, cz = 0;
  for (let i = 0; i < N; i++) { cy += pos[(J * N + i) * 3 + 1]; cz += pos[(J * N + i) * 3 + 2]; }
  pos.push(0, cy / N, cz / N - 0.003);
  for (let j = 0; j < J; j++) for (let i = 0; i < N; i++) {
    const a = j * N + i, b = j * N + (i + 1) % N, c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  for (let i = 0; i < N; i++) idx.push(J * N + i, (J + 1) * N, J * N + (i + 1) % N);
  pos.push(0, 0, zb);                                 /* closed underneath, so inside and outside are defined */
  for (let i = 0; i < N; i++) idx.push(i, (i + 1) % N, (J + 1) * N + 1);
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setIndex(idx);
  faceOut(body, new THREE.Vector3(0, -0.01, zb - 0.008));
  g.add(mesh(body, mats, 'shell'));
  /* dark band where the body meets the sole */
  const band = new THREE.ExtrudeGeometry(new THREE.Shape(ironOutline(0.0474, 0.1146, 0.1136).map((p) => V2(p[0], p[1]))), { depth: 0.0034, bevelEnabled: false, curveSegments: 4 });
  band.translate(0, 0, zb - 0.0034);
  g.add(mesh(band, mats, 'graphite'));
  /* handle: one bar from the back of the body to its nose */
  const curve = new THREE.CatmullRomCurve3([[-0.084, 0.092], [-0.092, 0.064], [-0.080, 0.043], [-0.044, 0.0375], [0.008, 0.0375], [0.048, 0.042], [0.074, 0.058], [0.084, 0.086], [0.086, 0.104]].map((p) => new THREE.Vector3(0, p[0], p[1])));
  const handle = new THREE.TubeGeometry(curve, 72, 0.0105, 18, false);
  handle.scale(1.42, 1, 1);
  g.add(mesh(handle, mats, 'graphite'));
  /* neck between the handle and the module */
  g.add(mesh(lathe([[0, 0.018], [0.0165, 0.018], [0.0165, 0.024], [0.0125, 0.03], [0.0125, 0.036], [0, 0.036]], 40), mats, 'anodized'));
  /* temperature dial and the light that shows heat is on */
  g.add(mesh(lathe(can(0.0115, 0.0715, 0.079, 0.0012), 36), mats, 'graphite', { pos: [0, -0.048, 0] }));
  const led = mesh(new THREE.CapsuleGeometry(0.0021, 0.011, 4, 10), mats, 'led', { pos: [0, 0.06, 0.0975], cast: false });
  led.rotation.x = 0.14;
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
  const s = new THREE.Shape();
  s.moveTo(0.214, -0.0108);
  s.lineTo(0.418, -0.0108);
  s.quadraticCurveTo(0.4375, -0.0102, 0.44, -0.0035);
  s.quadraticCurveTo(0.435, 0.0085, 0.408, 0.012);
  const pitch = 0.0056, teeth = Math.round((0.408 - 0.236) / pitch);
  for (let i = 0; i < teeth; i++) {
    const z = 0.408 - i * pitch;
    s.lineTo(z - pitch * 0.5, 0.0104);
    s.lineTo(z - pitch, 0.012);
  }
  s.lineTo(0.214, 0.0112);
  s.closePath();
  const blades = new THREE.Group();
  blades.name = 'blades';
  for (const sx of [-1, 1]) {
    const b = new THREE.ExtrudeGeometry(s, { depth: 0.00085, bevelEnabled: false, curveSegments: 10 });
    b.rotateY(-Math.PI / 2);                          /* shape (z, y) -> tool (x thin, y, z) */
    b.translate(sx > 0 ? 0.00115 : -0.0003, 0, 0);
    const m = mesh(b, mats, 'steel');
    m.name = sx > 0 ? 'bladeA' : 'bladeB';
    blades.add(m);
  }
  g.add(blades);
  g.add(buildModule(mats));
  return g;
}

/* ---------- the base, outside only: a 70 mm disc, 31.5 mm tall, robot side at z = 0 ---------- */
export function buildBase(mats) {
  const g = new THREE.Group();
  g.name = 'basalt';
  const R = 0.035, T = 0.0315;
  const p = [[0, 0], [R - 0.0022, 0], [R, 0.0022], [R, 0.0108], [R - 0.0009, 0.0114], [R - 0.0009, 0.0136], [R, 0.0142], [R, T - 0.0024], [R - 0.0024, T], [0, T]];
  g.add(mesh(lathe(p, 96), mats, 'anodized'));
  const glow = mesh(new THREE.TorusGeometry(R - 0.0006, 0.00075, 8, 96), mats, 'signal', { pos: [0, 0, 0.0125], cast: false });
  glow.name = 'ring';
  g.add(glow);
  /* two side ports */
  for (const a of [-0.42, 0.42]) {
    const port = new THREE.Group();
    port.add(mesh(new THREE.BoxGeometry(0.0155, 0.0036, 0.0098), mats, 'graphite', { cast: false }));
    port.add(mesh(new THREE.BoxGeometry(0.0118, 0.0042, 0.0062), mats, 'gold', { cast: false }));
    port.position.set(Math.sin(a) * (R - 0.0006), Math.cos(a) * (R - 0.0006), 0.0224);
    port.rotation.z = -a;
    g.add(port);
  }
  /* tool face: three ramps and the spring contacts */
  for (let k = 0; k < 3; k++) {
    const arc = mesh(new THREE.TorusGeometry(0.0262, 0.0016, 8, 30, 1.25), mats, 'graphite', { pos: [0, 0, T], cast: false });
    arc.rotation.z = k * 2.0944 + 0.4;
    g.add(arc);
  }
  const pins = [[-0.0076, 0.0038], [-0.0038, 0.0038], [0, 0.0038], [0.0038, 0.0038], [0.0076, 0.0038], [-0.0076, -0.0038], [-0.0038, -0.0038], [0, -0.0038], [0.0038, -0.0038], [0.0076, -0.0038]];
  for (const q of pins) g.add(mesh(lathe(can(0.0012, T - 0.0002, T + 0.0011, 0.0005, 3), 12), mats, 'gold', { pos: [q[0], q[1], 0], cast: false }));
  return g;
}
