/* The tool for the robot: the printed body that takes the core of the screwdriver, the two small boards, the cables, our tool module.
   Also the two other ways: a bracket round the whole hand tool, and a slim tool built new around a bare motor.
   Frame of a robot tool: millimetres, z = 0 on the face that meets the base, z along the axis to the bit. The body is split in the plane x = 0:
   half A (x > 0) is the one in which everything lies, half B the lid. */
import { THREE, lathe, mesh, plate, soft, print, wrapped, cyl, pipe, brick, side, hexagon, turned, face, cable, stuff, group, buildModule, ink, PI, where } from './kit.mjs';
import { materials } from '/stage/rig.mjs';
import { core, bit, handTool } from './parts.mjs';
import { out } from './shell.mjs';

export const OFF = 42;          /* the core sits this much farther along z than in the hand tool */
let M = null; export const rig = () => M || (M = materials());
/* our tool module, 60 mm across: the same model as in every tool of the shop */
export function module() { const g = buildModule(rig()); g.scale.setScalar(1000); return g; }

const shapeOf = (pts) => { const s = new THREE.Shape(); pts.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1])); s.closePath(); return s; };
/* a turned piece from angle a0 to a1 with its two flat ends closed. cut: the material of the flat ends */
function sector(profile, a0, a1, mat, cut = mat, seg = 48) {
  const g = new THREE.Group(), s = shapeOf(profile);
  g.add(mesh(turned([...profile, profile[0]], a0, a1, seg), mat));
  for (const a of [a0, a1]) g.add(mesh(face(s, (r, z) => [r * Math.cos(a), r * Math.sin(a), z]), cut));
  return g;
}
/* cap screw M3: the underside of the head at z = 0, the thread towards -z */
export function bolt(len = 14, r = 1.5) {
  const S = stuff(), g = new THREE.Group(), p = [[0, 0], [r, 0]];
  for (let z = -1; z > -len + 1; z -= 0.5) p.push([r, z], [r - 0.27, z - 0.25]);
  p.push([r - 0.3, -len], [0, -len]);
  g.add(mesh(lathe(p.reverse(), 18), S.oxide, { deg: 20 }), mesh(lathe([[0, 0], [r * 1.83, 0], [r * 1.83, r * 2 - 0.3], [r * 1.83 - 0.3, r * 2], [0, r * 2]], 28), S.oxide), mesh(plate(hexagon(r * 0.96), r * 2 - 0.02, r * 2 + 0.03, 0.01, 1, 1), S.hole));
  return g;
}
const along = (o, dir, at) => { o.rotation.y = dir * PI / 2; o.position.set(...at); return o; };          /* a part made along z, turned to point along x */

/* ---------- the body for the core of the screwdriver ---------- */
const WALL = [[30, 19.5], [30, 50], [23, 62], [23, 128], [16.3, 128], [16.3, 124.3], [20, 124.3], [20, 60], [26.5, 50], [26.5, 22.7], [9, 22.7], [9, 19.5]];
export const EARS = [[74, 25.8], [74, -25.8], [114, 25.8], [114, -25.8]];          /* [z, y] of the four screws that close the body */
export function body(s) {
  const S = stuff(), g = new THREE.Group(), a0 = s > 0 ? -PI / 2 : PI / 2, a1 = a0 + PI, add = (geo, q) => g.add(mesh(geo, S.body, q));
  g.add(sector(WALL, a0, a1, S.body));
  /* ribs: the back of the motor, the middle of the can, the gearbox before and behind its two keys, and the one the flange leans on */
  for (const [z0, z1, r, R] of [[62.5, 66.5, 14, 20.4], [80, 81.6, 14, 20.4], [97.5, 99.3, 15.7, 20.4], [110.4, 112.2, 15.7, 20.4], [118.7, 120.8, 15.7, 20.4]]) g.add(sector([[r, z0], [R, z0], [R, z1], [r, z1]], a0, a1, S.body, S.body, 40));
  /* the pockets that keep the gearbox from turning: a block beside each key of the ring */
  for (const y of [17.9, -17.9]) add(brick(4.8, 5, 99.2, 110.5, 0.5, 0.3), { pos: [s * 5.7, y, 0] });
  /* wall between the electronics and the motor, with the notch for the two motor wires */
  const w = new THREE.Shape(), n = s > 0 ? 3.6 : 9; w.moveTo(0, -s * 26.8); w.absarc(0, 0, 26.8, a0, a1, false); w.lineTo(0, s * n); w.lineTo(s * 6.5, s * n); w.lineTo(s * 6.5, -s * n); w.lineTo(0, -s * n); w.closePath();
  add(plate(w, 44.2, 49, 0.25, 24, 1));
  /* the ears that take the four screws: brass inserts in half A, clearance holes in half B */
  for (const [z, y] of EARS) {
    const e = soft([[z - 5, y - 3.8, 2.4], [z + 5, y - 3.8, 2.4], [z + 5, y + 3.8, 2.4], [z - 5, y + 3.8, 2.4]]), h = new THREE.Path(); h.absarc(z, y, s > 0 ? 2.25 : 1.7, 0, 2 * PI, true); e.holes.push(h);
    add(side(e, s > 0 ? -6.5 : 0, s > 0 ? 0 : 6.5, 0.3, 12, 2));
    if (s > 0) g.add(along(mesh(pipe(1.3, 2.3, 0.05, 5.2, 24, 0.2), S.brass), 1, [0, y, z]));
  }
  if (s > 0) {
    /* the shelf the two boards are screwed to, with their posts */
    add(brick(1.6, 51.4, 22.7, 44.2, 0.3, 0.1), { pos: [7.2, 0, 0] });
    for (const [z, y] of [[25.2, -19.5], [41.2, -19.5], [25.2, -6.5], [41.2, -6.5], [25.2, 5.5], [41.2, 5.5], [25.2, 20], [41.2, 20]]) g.add(along(mesh(cyl(1.5, 5, 6.5, 0.1, 14), S.body), 1, [0, y, z]));
  }
  return g;
}
/* the strap that holds the motor wires in their notch, with its two screws */
export function strap() {
  const S = stuff(), g = group(mesh(brick(2.2, 17, 44.5, 48.7, 0.8, 0.4), S.body, { pos: [-1.1, 0, 0] }));
  for (const y of [6.2, -6.2]) g.add(along(bolt(5, 1), -1, [-2.2, y, 46.6]));
  return g;
}

/* ---------- the two boards, drawn lying, parts on top; x runs along the tool ---------- */
const blob = (g, S, p) => g.add(mesh(lathe([[0, 0], [1.1, 0], [0.95, 0.45], [0.5, 0.85], [0, 0.95]], 14), S.solder, { pos: [p[0], p[1], 0] }));
const silk = (w, h, draw) => mesh(new THREE.PlaneGeometry(w, h), print(Math.round(w * 24), Math.round(h * 24), (c, W, H) => { c.clearRect(0, 0, W, H); c.fillStyle = c.strokeStyle = '#eef1f4'; c.lineWidth = 3; c.font = '600 28px Arial'; draw(c, 24, H); }, { clear: true }), { keep: true, pos: [w / 2, h / 2, 0.04] });
/* step-down converter: 24 V in, the voltage of the motor out. 20 x 17 mm */
export function converter() {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, pos) => g.add(mesh(geo, mat, { pos })), at = { ip: [1.7, 4], in: [1.7, 8], op: [9.5, 15.3], on: [13, 15.3] };
  put(brick(20, 17, -1.2, 0, 0.8, 0.1), S.pcbBlue, [10, 8.5, 0]);
  g.add(silk(20, 17, (c, k, H) => { c.fillText('IN+', 3.2 * k, H - 3.3 * k); c.fillText('IN−', 3.2 * k, H - 7.3 * k); c.fillText('OUT', 14.6 * k, H - 14.8 * k); c.fillText('+', 9 * k, H - 12.6 * k); c.fillText('−', 12.5 * k, H - 12.6 * k); }));
  put(brick(7, 7, 0, 3.4, 1, 0.5), S.chip, [12.5, 6.5, 0]);
  g.add(mesh(new THREE.PlaneGeometry(5, 3), print(200, 120, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#d7dadd'; c.font = '700 84px Arial'; c.textAlign = 'center'; c.fillText('4R7', w / 2, 90); }, { clear: true }), { keep: true, pos: [12.5, 6.5, 3.44] }));
  put(brick(3.2, 3.2, 0, 1.1, 0.2, 0.1), S.chip, [6, 11.6, 0]); put(brick(3.4, 3.4, 0, 1.6, 0.6, 0.3), S.plated, [17.2, 13, 0]);
  for (const p of [[5.6, 2.2], [5.6, 6.4], [17.4, 2.4]]) put(brick(2, 3.2, 0, 1.5, 0.2, 0.2), S.bronze, [p[0], p[1], 0]);
  Object.values(at).forEach((p) => blob(g, S, p)); g.userData.at = Object.fromEntries(Object.entries(at).map(([k, p]) => [k, [p[0], p[1], 0.8]]));
  return g;
}
/* motor driver with current limit: supply in, three signal wires in, two wires out to the motor. 20 x 19.5 mm */
export function driver() {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, pos) => g.add(mesh(geo, mat, { pos })), at = { vp: [4, 1.6], vn: [7.5, 1.6] };
  put(brick(20, 19.5, -1.2, 0, 0.8, 0.1), S.pcbBlack, [10, 9.75, 0]);
  g.add(silk(20, 19.5, (c, k, H) => { c.fillText('+', 3.4 * k, H - 3.2 * k); c.fillText('−', 7 * k, H - 3.2 * k); c.fillText('M', 14 * k, H - 8.4 * k); c.fillText('EN  DIR  PWM', 6.2 * k, H - 17.4 * k); c.strokeRect(5.4 * k, H - 13.6 * k, 6.2 * k, 5.6 * k); }));
  put(brick(5, 5, 0, 1.1, 0.3, 0.1), S.chip, [8.5, 10.8, 0]);
  put(brick(3.2, 1.6, 0, 0.6, 0.1, 0.1), S.chip, [15.5, 11, 0]);
  g.add(mesh(new THREE.PlaneGeometry(2.6, 1.2), print(156, 72, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#e4e6e8'; c.font = '700 56px Arial'; c.textAlign = 'center'; c.fillText('R010', w / 2, 58); }, { clear: true }), { keep: true, pos: [15.5, 11, 0.64] }));
  put(cyl(2.6, 0, 6.2, 0.4, 24), S.plated, [16.4, 16, 0]); put(cyl(2.3, 6.15, 6.25, 0.02, 24), S.chip, [16.4, 16, 0]);
  /* green terminal for the motor: the wires go in from the side that looks to the middle of the tool */
  put(brick(7.8, 5.6, 0, 6.6, 0.3, 0.3), stuff().wGreen, [14.8, 4.2, 0]);
  for (const x of [12.9, 16.7]) { put(cyl(1.25, 6.5, 6.75, 0.08, 16), S.plated, [x, 4.6, 0]); put(brick(2.1, 0.4, 6.72, 6.8, 0.1, 0.02), S.hole, [x, 4.6, 0]); put(brick(2.1, 1.9, 1.2, 3.5, 0.2, 0.1), S.hole, [x, 1.4, 0]); }
  /* three pins for the signals */
  put(brick(2.6, 7.8, 0, 2.6, 0.2, 0.2), S.chip, [2.2, 13.4, 0]);
  for (const y of [10.9, 13.4, 15.9]) put(cyl(0.32, 0, 5.4, 0.1, 8), S.brass, [2.2, y, 0]);
  Object.values(at).forEach((p) => blob(g, S, p));
  g.userData.at = { vp: [4, 1.6, 0.8], vn: [7.5, 1.6, 0.8], s1: [2.2, 10.9, 5], s2: [2.2, 13.4, 5], s3: [2.2, 15.9, 5], ma: [12.9, 1.6, 2.3], mb: [16.7, 1.6, 2.3] };
  return g;
}
/* the fuse in the red wire: a small ceramic one, along z from its middle, 9 mm between its ends */
function fuse() {
  const S = stuff(), g = group(mesh(cyl(1.75, -3.2, 3.2, 0.1, 28), S.white));
  for (const s of [-1, 1]) g.add(mesh(cyl(1.95, s > 0 ? 2.5 : -4.5, s > 0 ? 4.5 : -2.5, 0.25, 28), S.plated));
  g.add(wrapped(1.79, PI, 3.2, -2.3, 2.3, ink(230, 160, (c) => { c.fillStyle = '#16181b'; c.font = '700 120px Arial'; c.textAlign = 'center'; c.fillText('2 A', 115, 122); }, { roughness: 0.5 })));
  return g;
}
const lay = (o, at) => { o.rotation.y = -PI / 2; o.position.set(...at); return o; };          /* a lying part into half A: its top to -x, its x along the tool */

/* the electronics as they sit in half A: boards, the plug of the module, the cables. o.motor: [plus, minus] where the motor wires end */
export function electronics(o = {}) {
  const S = stuff(), g = new THREE.Group(), t = 3.8, c = lay(converter(), [t, -22, 23.4]), d = lay(driver(), [t, 3, 23.4]); g.add(c, d);
  const P = (b, k) => where(b, b.userData.at[k]), run = (pts, r, mat) => g.add(cable(pts, r, mat));
  /* the plug that comes up from the module, five wires */
  g.add(mesh(brick(5, 11.5, 19.8, 27.4, 0.6, 0.3), S.white, { pos: [3.4, 0, 0] }));
  const out = (y) => [3.4, y, 27.2], up = (y, k = 0) => [t - 4.6 - k, y, 31.5];
  const f = fuse(); f.rotation.x = -PI / 2; f.position.set(t - 5.2, -12.2, 28.6); g.add(f);
  run([out(-4.4), [t - 4.2, -4.7, 29.6], [t - 5.2, -6.4, 28.8], [t - 5.2, -8.2, 28.6]], 0.6, S.wRed); run([[t - 5.2, -16.4, 28.6], [t - 4.6, -18.6, 28], [t - 2, -18.8, 26], P(c, 'ip')], 0.6, S.wRed);
  run([out(-2.2), up(-2.6, 0.9), [t - 4.6, -8.5, 34], [t - 2.6, -13.6, 30.5], P(c, 'in')], 0.6, S.wBlack);
  [[0, 's1', S.wWhite], [2.2, 's2', S.wYellow], [4.4, 's3', S.wGreen]].forEach(([y, k, mat], i) => { const e = P(d, k); run([out(y), up(y + 0.4, 0.4 + i * 0.4), [e[0] - 2.6, e[1] - 4, 33 - i], [e[0] - 1.6, e[1], 28.5], e], 0.36, mat); });
  /* converter to driver: two short wires over the gap between the boards */
  [['op', 'vp', S.wRed], ['on', 'vn', S.wBlack]].forEach(([a, b, mat]) => { const p = P(c, a), q = P(d, b); run([p, [p[0] - 3.4, p[1] + 2.4, p[2] + 0.4], [q[0] - 3.4, q[1] - 2.4, q[2] - 0.4], q], 0.6, mat); });
  /* driver to motor: through the notch, under the strap, to the two tabs. The wires of the old tool, yellow and blue */
  const m = o.motor || [[0, 9.2, 50.6], [0, -9.2, 50.6]];
  run([P(d, 'ma'), [t - 2.6, 1.6, 38.4], [t - 1.4, 1.5, 43.6], [3, 1.6, 47], [2.2, 4.5, 50.2], [0.9, m[0][1], m[0][2]]], 0.7, S.wYellow);
  run([P(d, 'mb'), [t - 2.4, -0.2, 41.4], [t - 1.2, -1.4, 44.2], [3, -1.6, 47], [2.2, -4.5, 50.2], [0.9, m[1][1], m[1][2]]], 0.7, S.wBlue);
  for (const p of m) g.add(mesh(lathe([[0, 0], [1.5, 0], [1.3, 0.6], [0.7, 1.1], [0, 1.2]], 14).rotateY(-PI / 2), S.solder, { pos: [-0.25, p[1], p[2]] }));
  g.userData.parts = { converter: c, driver: d, fuse: f };
  return g;
}
export function coreIn(o) { const c = core(o); c.position.z = OFF; return c; }
/* the lid with its four screws in */
export function lid(o = {}) { const g = group(body(-1)); if (o.screws !== false) for (const [z, y] of EARS) g.add(along(bolt(), -1, [-6.5, y, z])); return g; }
/* the tool for the robot. o.open: without the lid; o.bare: without module and electronics (the body as it comes from the printer, with the core) */
export function robotTool(o = {}) {
  const g = group(body(1), coreIn());
  if (!o.bare) g.add(module());
  if (o.open && !o.bare) g.add(electronics(), strap());
  if (!o.open) g.add(lid());
  return g;
}

/* ---------- the other way 1: the whole hand tool in a bracket ---------- */
export const OFFW = 30.5;
export function bracketed() {
  const S = stuff(), g = new THREE.Group(), t = handTool({ trigger: false }); t.position.z = OFFW; g.add(t, module());
  const add = (geo, q) => g.add(mesh(geo, S.body, q)), z = (h) => h + OFFW, a = (d) => d * PI / 180;
  add(lathe([[0, 19.5], [29.4, 19.5], [30, 20.1], [30, 25.2], [29.2, 26], [25.4, 26.6], [25.4, 29.4], [0, 29.4]], 72));
  /* a cup round the rear end of the housing, open where the grip leaves it */
  g.add(sector([[21.8, 29.2], [25.4, 29.2], [25.4, z(15)], [24.6, z(16)], [21.8, z(16)]], a(-36), a(216), S.body));
  /* two rails along the barrel and a ring that is closed with one screw */
  for (const m of [42, 138]) g.add(sector([[21.8, z(15.5)], [25.4, z(15.5)], [25.4, z(49)], [21.8, z(49)]], a(m - 16), a(m + 16), S.body, S.body, 12));
  g.add(sector([[21.8, z(48.6)], [25.6, z(48.6)], [25.6, z(58.4)], [21.8, z(58.4)]], a(183), a(537), S.body, S.body, 72));
  for (const y of [-4, 4]) add(brick(7, 4.4, z(49.2), z(57.8), 0.8, 0.4), { pos: [-28, y * 1.02, 0] });
  const b = bolt(12); b.rotation.x = PI / 2; b.position.set(-28.4, -6.3, z(53.5)); g.add(b);
  /* where the trigger was: a printed plug, and the thin cable that now switches the tool */
  add(side(soft([[32, -27.9, 1], [45.6, -28.4, 2], [44.2, -38, 9], [45.8, -47.8, 2], [32, -48.3, 1]]), -6.4, 6.4, 0.8, 10, 2), { pos: [0, 0, OFFW] });
  g.add(mesh(cyl(2.3, 0, 4, 0.5, 18), S.black, { pos: [-6.2, -38, z(38.5)], rot: [0, -PI / 2, 0] }));
  /* the cable lies on the housing, under the slider, held by two printed clips, and goes into the foot of the bracket */
  const on = (h, y, up = 1.5) => [-(out(h, y) + up), y, z(h)];
  g.add(cable([[-9.5, -38, z(38.5)], on(37.5, -37.4, 2.2), on(33, -35.6), on(26, -34.4), on(17, -34), on(8, -34.4), on(1.5, -33.6, 1.8), [-19.5, -30, z(-3)], [-20.5, -24.5, z(-5.6)], [-20.5, -21, z(-7)]], 1.5, S.wBlack, 90));
  for (const h of [24, 9]) { const p = on(h, -34.2, 1.1); add(brick(3.4, 6.6, p[2] - 2, p[2] + 2, 1.2, 0.4), { pos: [p[0], p[1], 0] }); }
  g.userData.tool = t;
  return g;
}

/* ---------- the other way 2: a slim tool round a bare 24 V motor ---------- */
const SLIM = [[30, 19.5], [30, 40], [17, 54], [17, 150], [14.6, 153.4], [4.7, 153.4], [4.7, 151], [6.55, 151], [6.55, 146], [5.2, 146], [5.2, 128], [6.55, 128], [6.55, 123], [9.2, 123], [9.2, 110.2], [12.35, 110.2], [12.35, 58], [26.5, 46], [26.5, 22.7], [9, 22.7], [9, 19.5]];
/* geared motor, 24.4 mm across: along z from the rear of its can */
function gearMotor() {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, q) => g.add(mesh(geo, mat, q));
  put(lathe([[0, 0], [11, 0], [11.8, 0.8], [11.8, 4], [0, 4]], 48), S.black); for (const y of [6, -6]) put(brick(0.5, 2.8, -4.5, 0.4, 0.1, 0.1), S.brass, { pos: [0, y, 0] });
  put(lathe([[0, 3.8], [12.2, 3.8], [12.2, 30.6], [11.6, 31], [0, 31]], 56), S.can);
  g.add(wrapped(12.26, PI * 1.25, 13, 7, 27, ink(360, 240, (c) => { c.fillStyle = '#16181b'; c.font = '700 110px Arial'; c.fillText('24 V', 30, 120); c.font = '500 62px Arial'; c.fillText('1:19', 30, 205); }, { roughness: 0.4, metalness: 0.5 })));
  put(lathe([[0, 31], [12.2, 31], [12.2, 49.4], [11.6, 50], [0, 50]], 56), S.plated); for (const zz of [36.8, 43.2]) put(pipe(12.1, 12.28, zz, zz + 0.5, 56, 0.1), S.oxide);
  put(cyl(5, 50, 52.4, 0.4, 28), S.plated); put(cyl(2, 52, 60.5, 0.3, 16), S.steel);
  return g;
}
const bearing = (z) => { const S = stuff(); return group(mesh(pipe(3, 6.5, z, z + 5, 40, 0.3), S.steel), mesh(pipe(3.9, 5.6, z - 0.03, z + 5.03, 40, 0.02), S.oxide)); };
export function slimTool() {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, q) => g.add(mesh(geo, mat, q));
  g.add(sector(SLIM, -PI / 2, PI, S.body, S.cut, 72), module());
  const m = gearMotor(); m.position.z = 60; g.add(m);
  /* coupling with its two clamping screws, then the spindle: a shoulder between two bearings, the bit holder against the front one */
  put(cyl(6.4, 113, 122.6, 0.5, 32), S.plated); for (const zz of [115.4, 120.2]) put(cyl(1.3, 5.6, 6.5, 0.1, 12).rotateY(-PI / 2), S.hole, { pos: [0, 0, zz] });
  g.add(bearing(123), bearing(146));
  put(lathe([[0, 121], [3, 121], [3, 128.3], [4.3, 128.3], [4.3, 145.7], [3, 145.7], [3, 151.4], [5.6, 151.4], [5.6, 156], [0, 156]], 32), S.steel);
  const ring = new THREE.Shape().absarc(0, 0, 5.6, 0, 2 * PI, false); ring.holes.push(hexagon(3.75, new THREE.Path()));
  put(plate(ring, 155.8, 170, 0.35, 24, 2), S.steel); put(pipe(5.5, 5.78, 163.4, 164.4, 36, 0.1), S.oxide); put(cyl(3.2, 155.9, 156.6, 0.1, 20), S.magnet);
  const b = bit(); b.position.z = 158; g.add(b);
  /* the driver in the foot, the plug of the module, the wires to the motor */
  put(brick(1.6, 44, 22.7, 46, 0.3, 0.1), S.body, { pos: [9.8, 0, 0] });
  const d = lay(driver(), [7.6, -9.75, 24.4]); g.add(d); const P = (k) => where(d, d.userData.at[k]);
  put(brick(5, 11.5, 19.8, 27.2, 0.6, 0.3), S.white, { pos: [-4.5, 0, 0] });
  const f = fuse(); f.position.set(-5.4, -5, 34.6); g.add(f);
  g.add(cable([[-4.5, -4.4, 27], [-5.2, -4.8, 29], [-5.4, -5, 30.4]], 0.6, S.wRed), cable([[-5.4, -5, 38.8], [-4.6, -5.6, 40.6], [-0.5, -7.4, 39], [3.6, -8.1, 33], P('vp')], 0.6, S.wRed));
  [[-2.2, 'vn', S.wBlack, 0.6], [0, 's1', S.wWhite, 0.36], [2.2, 's2', S.wYellow, 0.36], [4.4, 's3', S.wGreen, 0.36]].forEach(([y, k, mat, r], i) => { const e = P(k); g.add(cable([[-4.5, y, 27], [-5.4, y, 31 + i * 0.6], [-3, (y + e[1]) / 2, 33.5 + i * 0.5], [e[0] - 3.2, e[1], e[2] + 2.4], e], r, mat)); });
  g.add(cable([P('ma'), [3.5, -8.6, 44], [0.6, -7, 51], [0, -6, 56]], 0.7, S.wRed), cable([P('mb'), [3.5, -7, 47.6], [1.4, 2, 52], [0.3, 6, 56]], 0.7, S.wBlack));
  g.userData.parts = { motor: m, driver: d };
  return g;
}
