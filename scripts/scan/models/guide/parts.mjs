/* What is inside the cordless screwdriver, part by part, and the tool put together from them.
   Frame of the hand tool as in shell.mjs: millimetres, z along the barrel to the bit, y up, the two halves meet in x = 0. */
import { THREE, lathe, mesh, plate, outline, soft, loft, wrapped, print, aim, cyl, pipe, brick, side, hexagon, helix, cable, basis, where, ink, stuff, group, PI, V3 } from './kit.mjs';
import { half, out, SCREWS, CELL, SLIDER, LED } from './shell.mjs';

const flat = (o, at) => { o.rotation.y = -PI / 2; o.position.set(...at); return o; };          /* a part drawn lying, seen from above: its top goes to -x */

/* ---------- the block that is kept: motor, gearbox with its ring, clutch collar, bit holder ---------- */
export function core(o = {}) {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, q) => { const m = mesh(geo, mat, q); g.add(m); return m; };
  /* brushed can motor, 27.7 x 38 mm: end bell with bearing and two tabs, steel can */
  put(cyl(4.5, 11.6, 14.4, 0.5, 28), S.black); put(cyl(2.2, 11.3, 11.8, 0.1, 18), S.bronze);
  put(lathe([[0, 14], [12.6, 14], [13.4, 14.8], [13.4, 19.4], [0, 19.4]], 56), S.black);
  for (const s of [1, -1]) { put(plate(outline(3.2, 0.5, 0.1), 8, 15, 0.1, 3, 1), S.brass, { pos: [0, s * 9.2, 0] }); put(cyl(0.7, -0.32, 0.32, 0.05, 12).rotateX(PI / 2), S.hole, { pos: [0, s * 9.2, 9.8] }); }
  put(cyl(1, 13.9, 14.12, 0.05, 14), S.red, { pos: [4.2, 9.2, 0] });
  put(lathe([[0, 19], [13.2, 19], [13.85, 19.7], [13.85, 51.2], [13.1, 52], [0, 52]], 64), S.can);
  for (const a of [PI * 0.72, PI * 1.28, 0]) g.add(wrapped(13.9, a, 7.5, 22.2, 25.6, S.hole));
  g.add(wrapped(13.91, PI, 15, 29, 49, ink(400, 300, (c, w, h) => { c.fillStyle = '#16181b'; c.font = '700 112px Arial'; c.fillText('3.6 V', 40, 130); c.font = '500 70px Arial'; c.fillText('380   2612', 40, 240); }, { roughness: 0.4, metalness: 0.5 })));
  /* gearbox: steel plate on the motor, the ring of the planetary stage with its two keys, front housing with the flange that takes the thrust */
  put(cyl(16.4, 52, 54.2, 0.3, 56), S.plated);
  put(lathe([[0, 54], [15.5, 54], [15.5, 70.2], [0, 70.2]], 64), S.nylon); for (const z of [54.7, 68.3]) put(pipe(15.4, 15.95, z, z + 1.2, 64, 0.2), S.nylon);
  for (const s of [1, -1]) put(plate(outline(6, 3.6, 0.6), 57.7, 68, 0.3, 4), S.nylon, { pos: [0, s * 16.8, 0] });
  put(lathe([[0, 70], [15.5, 70], [15.5, 78.8], [15.7, 79], [18, 79], [18.3, 79.3], [18.3, 81.7], [18, 82], [16, 82], [16, 86.7], [0, 86.7]], 64), S.black);
  /* collar of the clutch, with its figures */
  put(lathe([[0, 86.6], [18.6, 86.6], [19.6, 87.5], [19.6, 93], [19.1, 94.2], [17.4, 105.4], [16.3, 107.4], [13, 108.2], [0, 108.2]], 72), S.char);
  for (let k = 0; k < 18; k++) { const b = new THREE.Group(), m = mesh(brick(2.3, 1.7, -5, 5, 0.7, 0.5), S.char); m.position.set(17.75, 0, 100); m.rotation.y = -0.16; b.add(m); b.rotation.z = k * PI / 9; g.add(b); }
  g.add(wrapped(19.66, PI, 2 * PI * 19.66, 88, 92.6, print(2048, 76, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#eef0f1'; c.font = '700 66px Arial'; c.textAlign = 'center'; ['1', '2', '3', '4', '5', '6', '7', '8'].forEach((t, i) => c.fillText(t, (i + 0.5) * w / 8, 62)); for (let i = 0; i < 8; i++) c.fillRect((i + 1) * w / 8 - 5, 22, 10, 30); }, { clear: true }), 72));
  put(lathe([[0, 108], [11, 108], [11, 110], [9.4, 111.6], [0, 111.6]], 48), S.black);
  /* spindle with the hexagon socket and the magnet at its bottom */
  put(cyl(5.6, 109, 114.2, 0.2, 36), S.steel);
  const ring = new THREE.Shape().absarc(0, 0, 5.6, 0, 2 * PI, false); ring.holes.push(hexagon(3.75, new THREE.Path()));
  put(plate(ring, 114, 128, 0.35, 24, 2), S.steel); put(pipe(5.5, 5.78, 121.4, 122.4, 36, 0.1), S.oxide); put(cyl(3.2, 114, 114.7, 0.1, 20), S.magnet);
  if (o.bit !== false) { const b = bit(); b.position.z = 116; g.add(b); }
  g.userData.at = { plus: [0, 9.2, 8.6], minus: [0, -9.2, 8.6] };
  return g;
}
/* a 25 mm cross bit with a 6.35 mm hexagon, lying along z from 0 */
export function bit() {
  const S = stuff(), g = new THREE.Group(), R = 2.3, rings = [];
  g.add(mesh(plate(hexagon(3.66), 0, 13.4, 0.3, 1, 1), S.bitSteel), mesh(lathe([[0, 13], [3.1, 13], [2.3, 15], [2.3, 20.2], [0, 20.2]], 24), S.bitSteel));
  for (let j = 0; j <= 10; j++) { const t = j / 10, r = R * (1 - 0.74 * t ** 1.3), m = Math.min(1, t * 3.2); rings.push(Array.from({ length: 48 }, (_, i) => { const a = i / 48 * 2 * PI, q = r * (1 - m * 0.52 * (1 - Math.abs(Math.cos(2 * a)) ** 1.6)); return V3(q * Math.cos(a), q * Math.sin(a), 20 + 5 * t); })); }
  g.add(mesh(loft(rings), S.bitSteel, { deg: 50 }));
  return g;
}

/* ---------- what is taken out ---------- */
/* cylindrical lithium cell, 18.3 x 65 mm, along z from its minus end, a nickel strip welded to each end and bent down the side that faces -y */
export function cell() {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, q) => g.add(mesh(geo, mat, q));
  put(cyl(9.15, 0.5, 64.4, 0.9, 56), S.cell); put(cyl(8.6, 0, 0.7, 0.2, 40), S.plated); put(pipe(4, 8.7, 64.1, 64.75, 40, 0.1), S.white); put(cyl(3.7, 64, 65.2, 0.3, 28), S.plated);
  g.add(wrapped(9.19, PI, 17, 5, 60, ink(900, 280, (c, w, h) => { c.fillStyle = '#f4f6f8'; c.font = '700 96px Arial'; c.fillText('3.6 V', 150, 120); c.font = '500 78px Arial'; c.fillText('1500 mAh   Li-ion', 150, 222); c.font = '700 120px Arial'; c.fillText('−', 30, 150); c.fillText('+', 800, 150); }, { roughness: 0.3 })));
  for (const [z, d] of [[0, -1], [65.2, 1]]) {
    put(brick(6.5, 15, z + (d < 0 ? -0.25 : 0), z + (d < 0 ? 0 : 0.25), 0.8, 0.05), S.nickel, { pos: [0, -2.4, 0] });
    put(brick(6.5, 0.25, Math.min(z, z - d * 11), Math.max(z, z - d * 11), 0.05, 0.05), S.nickel, { pos: [0, -9.6, 0] });
    for (const x of [-1.3, 1.3]) put(cyl(0.45, z + (d < 0 ? -0.33 : 0.2), z + (d < 0 ? -0.2 : 0.33), 0.05, 10), S.oxide, { pos: [x, -0.5, 0] });
  }
  g.userData.at = { minus: [0, -9.85, 8], plus: [0, -9.85, 57.5] };
  return g;
}
/* the switch board, drawn lying: 26 x 23 mm, parts on top. A slide switch for the direction, a small switch with a lever for the trigger */
export function board() {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, q) => g.add(mesh(geo, mat, q)), pads = { bp: [3, 1.6], bn: [7, 1.6], up: [11.5, 1.6], un: [15, 1.6], mp: [16.8, 21.4], mn: [21, 21.4], lp: [24.4, 21.4], ln: [24.4, 17.6] };
  put(brick(26, 23, -1.2, 0, 1, 0.1), S.pcb, { pos: [13, 11.5, 0] });
  g.add(mesh(new THREE.PlaneGeometry(26, 23), print(520, 460, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.strokeStyle = c.fillStyle = '#e9efe9'; c.lineWidth = 4; c.font = '600 30px Arial';
    const k = 20; for (const [t, p] of [['B+', pads.bp], ['B−', pads.bn], ['U+', pads.up], ['U−', pads.un]]) c.fillText(t, p[0] * k - 20, h - (p[1] + 2.2) * k);
    c.fillText('M+', pads.mp[0] * k - 22, h - (pads.mp[1] - 3.4) * k); c.fillText('M−', pads.mn[0] * k - 22, h - (pads.mn[1] - 3.4) * k);
    c.strokeRect(56, h - 244, 138, 128); c.strokeRect(236, h - 216, 92, 60); c.strokeRect(236, h - 136, 72, 40);
  }, { clear: true }), { keep: true, pos: [13, 11.5, 0.04] }));
  /* slide switch */
  put(brick(12.7, 6.6, 0, 4.6, 0.3, 0.2), S.plated, { pos: [8.35, 19.3, 0] }); put(brick(8.4, 3, 4.5, 4.75, 0.2, 0.05), S.hole, { pos: [8.35, 19.3, 0] }); put(brick(3.4, 2.8, 4.4, 8.6, 0.3, 0.3), S.black, { pos: [6.4, 19.3, 0] });
  /* trigger switch: body, red button, steel lever */
  put(brick(6.5, 12.8, 0, 5.8, 0.4, 0.2), S.black, { pos: [22.45, 6.8, 0] }); put(brick(2, 1.6, 1.6, 4.2, 0.2, 0.2), S.red, { pos: [26.2, 9.4, 0] });
  const lever = mesh(brick(0.3, 11.4, 1.1, 4.7, 0.05, 0.05), S.steel); lever.position.set(27.3, 6.9, 0); lever.rotation.z = -0.19; g.add(lever);
  /* the transistor that carries the motor current, a diode, a resistor */
  put(brick(6.6, 6.1, 0, 2.3, 0.3, 0.2), S.chip, { pos: [6.2, 9.4, 0] }); put(brick(5.2, 2, 0, 1.2, 0.1, 0.1), S.plated, { pos: [6.2, 13.2, 0] });
  put(brick(4.3, 2.6, 0, 2.2, 0.2, 0.2), S.chip, { pos: [14.4, 10.6, 0] }); put(brick(3.2, 1.6, 0, 0.6, 0.1, 0.1), S.chip, { pos: [14.4, 14.6, 0] });
  for (const p of Object.values(pads)) put(lathe([[0, 0], [1.25, 0], [1.1, 0.5], [0.6, 0.95], [0, 1.05]], 16), S.solder, { pos: [p[0], p[1], 0] });
  g.userData.at = Object.fromEntries(Object.entries(pads).map(([k, p]) => [k, [p[0], p[1], 0.9]]));
  return g;
}
/* charging socket on its own small board, drawn lying, the mouth of the socket towards -y */
export function socket() {
  const S = stuff(), g = new THREE.Group(), put = (geo, mat, q) => g.add(mesh(geo, mat, q));
  put(brick(9, 13, -1, 0, 0.6, 0.1), S.pcb, { pos: [4.5, 6.5, 0] }); put(brick(7.5, 5.6, 0, 2.6, 0.5, 0.2), S.plated, { pos: [4.5, 2.6, 0] }); put(brick(6.3, 0.5, 0.45, 2.15, 0.4, 0.05), S.hole, { pos: [4.5, -0.22, 0] });
  for (const x of [2.6, 6.4]) put(lathe([[0, 0], [1.1, 0], [0.95, 0.45], [0.5, 0.85], [0, 0.95]], 14), S.solder, { pos: [x, 11.2, 0] });
  g.userData.at = { p: [2.6, 11.2, 0.8], n: [6.4, 11.2, 0.8] };
  return g;
}
/* 5 mm lamp, along z, its two legs to the rear */
export function lamp() {
  const S = stuff(), g = new THREE.Group();
  g.add(mesh(cyl(2.9, 0, 1, 0.15, 24), S.led), mesh(lathe([[0, 1], [2.5, 1], [2.5, 5.2], ...Array.from({ length: 8 }, (_, i) => { const a = (i + 1) / 8 * PI / 2; return [2.5 * Math.cos(a), 5.2 + 2.5 * Math.sin(a)]; })], 24), S.led));
  for (const y of [-1.27, 1.27]) g.add(mesh(cyl(0.28, -6, 0, 0.05, 8), S.plated, { pos: [0, y, 0] }));
  g.userData.at = { a: [0, 1.27, -6], k: [0, -1.27, -6] };
  return g;
}
export function trigger() {
  const S = stuff();
  return mesh(side(soft([[34.2, -27.8, 1], [45.9, -28.4, 2.2], [43.9, -38.2, 11], [46.1, -47.8, 2.2], [34.2, -48.4, 1]]), -6.5, 6.5, 1.1, 12, 3), S.char, { deg: 50 });
}
export const spring = () => mesh(helix(2.1, 0.33, 25.5, 34.3, 6), stuff().steel, { deg: 80 });
/* the slider for the direction: a ribbed pad outside, a stem with a fork that takes the knob of the slide switch. Drawn lying, the pad on top */
export function slider(stem = 15) {
  const S = stuff(), g = new THREE.Group();
  g.add(mesh(brick(13, 6.6, -0.6, 1.7, 2, 0.6), S.char)); for (const x of [-3.9, -1.3, 1.3, 3.9]) g.add(mesh(brick(1.1, 5.2, 1.5, 2.3, 0.5, 0.3), S.char, { pos: [x, 0, 0] }));
  g.add(mesh(brick(9, 3.6, -2.7, -0.5, 1, 0.2), S.char), mesh(brick(16.5, 8.4, -3.7, -2.6, 2, 0.2), S.char));
  for (const x of [-2.7, 2.7]) g.add(mesh(brick(1.6, 3.6, -stem, -3.6, 0.4, 0.2), S.char, { pos: [x, 0, 0] }));
  return g;
}
/* self-tapping screw, 2.9 x 13 mm, pan head with a cross: the underside of the head at z = 0, the point at z = -13 */
export function tapper(len = 13) {
  const S = stuff(), g = new THREE.Group(), p = [[0, 0], [1.05, 0]];
  for (let z = -1.2; z > -len + 3; z -= 1.05) p.push([1.05, z], [1.48, z - 0.5], [1.05, z - 1]);
  p.push([0.9, -len + 2.4], [0.15, -len], [0, -len]);
  g.add(mesh(lathe([[0, 1.9], [1.5, 1.9], [2.35, 1.35], [2.65, 0.5], [2.65, 0], [0, 0]], 28), S.oxide), mesh(lathe(p.reverse(), 16), S.oxide, { deg: 20 }));
  for (const a of [0, PI / 2]) g.add(mesh(brick(3, 0.75, 1.86, 1.94, 0.2, 0.02), S.hole, { rot: [0, 0, a] }));
  return g;
}
/* belt clip of black spring steel with its screw; drawn with x along the grip and y away from the shell, 11 mm wide along z */
export function clip() {
  const S = stuff(), g = new THREE.Group(), top = [[-6, 0.8], [5, 0.8], [8, 3.8], [30, 3], [33.5, 1.6], [37.5, 3.4]], t = 0.8;
  const s = new THREE.Shape(); top.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1])); [...top].reverse().forEach((p) => s.lineTo(p[0] + (p[1] > 1 ? 0.25 : 0), p[1] - t)); s.closePath();
  g.add(mesh(plate(s, -5.5, 5.5, 0.15, 4, 1), S.oxide, { deg: 25 }));
  const head = mesh(lathe([[0, 2.4], [1.8, 2.4], [2.7, 1.7], [2.9, 0.8], [0, 0.8]], 24), S.plated); head.rotation.x = -PI / 2; g.add(head);          /* its axis along y */
  for (const a of [0, PI / 2]) { const m = mesh(brick(3.2, 0.8, 2.36, 2.44, 0.2, 0.02), S.hole, { rot: [0, 0, a] }); const q = group(m); q.rotation.x = -PI / 2; g.add(q); }
  return g;
}

/* ---------- how the parts sit in the tool ---------- */
const CELLDIR = [0, -CELL.dir[1], -CELL.dir[0]], cellFoot = [0, CELL.top[1] + CELL.dir[1] * 65.2, CELL.top[0] + CELL.dir[0] * 65.2];
/* a place beside the cell: l millimetres down from its top, w in front of its axis: [y, z] */
const beside = (l, w) => [CELL.top[1] + CELL.dir[1] * l + CELL.across[1] * w, CELL.top[0] + CELL.dir[0] * l + CELL.across[0] * w];
/* cell, board, socket, lamp and their wires: one harness, soldered together. loose: lying on a table instead of sitting in the shell;
   the two motor wires then end free */
export function harness(o = {}) {
  const S = stuff(), g = new THREE.Group(), L = !!o.loose, low = 9.15;
  const c = aim(cell(), cellFoot, CELLDIR), b = flat(board(), [L ? low - 1.2 : 4, -41, 5]), u = flat(socket(), [L ? low - 1 : 1.5, -119.4, 8]), l = lamp();
  l.rotation.z = PI / 2; l.position.set(L ? low - 2.9 : 0, LED[1], 80.2); g.add(c, b, u, l);
  const P = (obj, k) => where(obj, obj.userData.at[k]), run = (pts, r, mat) => g.add(cable(pts.map((p) => (p.length === 3 ? p : [L ? low - r : p[0], ...p[1]])), r, mat));
  const v = (x, yz) => [x, yz];          /* a point of a wire: depth in the shell, then [y, z] */
  /* cell: plus from the top strip, minus up along the front of the cell; both through the notches of the ribs */
  run([P(c, 'plus'), v(1.8, beside(4.5, 10.6)), v(3.2, beside(-2.4, 10.6)), v(3.2, [-46, 12]), P(b, 'bp')], 0.7, S.wRed);
  run([P(c, 'minus'), v(1.6, beside(55, 10.5)), v(3.2, beside(49, 12)), v(3.2, beside(30, 12)), v(3.2, beside(9, 12)), v(3.2, beside(-2.4, 12)), v(3.2, [-46, 15]), P(b, 'bn')], 0.7, S.wBlack);
  /* charging socket */
  run([P(u, 'p'), v(1.6, [-105.6, 11.4]), v(3.4, beside(47.5, 13.6)), v(3.4, beside(30, 13.6)), v(3.4, beside(9, 13.6)), v(3.4, beside(-2.4, 13.6)), v(3.2, [-46, 18.4]), P(b, 'up')], 0.5, S.wRed);
  run([P(u, 'n'), v(1.6, [-105.6, 14.8]), v(3.4, beside(47.5, 15)), v(3.4, beside(30, 15)), v(3.4, beside(9, 15)), v(3.4, beside(-2.4, 15)), v(3.2, [-46.5, 21.4]), P(b, 'un')], 0.5, S.wBlack);
  /* lamp: two thin wires in the notches under the motor and the gearbox */
  run([P(b, 'lp'), v(3.6, [-18.6, 33]), v(4.2, [-17.1, 45]), v(4.2, [-17.1, 60]), v(4, [-17.6, 69.2]), v(2.6, [-21.4, 75.4]), P(l, 'k')], 0.4, S.wWhite);
  run([P(b, 'ln'), v(4, [-19.6, 34.5]), v(5.05, [-17.1, 45]), v(5.05, [-17.1, 60]), v(4.6, [-17.9, 69.2]), v(1, [-21, 76.6]), P(l, 'a')], 0.4, S.wGreen);
  /* motor: to the two tabs behind the end bell, or cut off, with a bare end */
  if (L) {
    for (const [k, pts, mat] of [['mp', [[-13, 20], [-3, 13], [8, 15.5]], S.wYellow], ['mn', [[-14.5, 26.5], [-6, 29], [3.5, 34]], S.wBlue]]) {
      const all = [P(b, k), ...pts.map((p) => v(0, p))]; run(all, 0.7, mat);
      const e = pts[2], d = [e[0] - pts[1][0], e[1] - pts[1][1]], n = Math.hypot(...d); g.add(aim(mesh(cyl(0.42, 0.4, 3, 0.1, 10), S.copper), [low - 0.7, e[0], e[1]], [0, d[0] / n, d[1] / n]));
    }
  } else {
    run([P(b, 'mp'), [3.8, -17.8, 16], [3.8, -16.7, 11.5], [3.6, -13.5, 7], [3.2, -3, 4.4], [2.4, 6.5, 5], [0.9, 9.2, 8.2]], 0.7, S.wYellow);
    run([P(b, 'mn'), [2.2, -17.5, 19], [2.2, -17.3, 11.5], [2, -14, 8], [0.9, -9.2, 8.2]], 0.7, S.wBlue);
    for (const y of [9.2, -9.2]) g.add(mesh(lathe([[0, 0], [1.5, 0], [1.3, 0.6], [0.7, 1.1], [0, 1.2]], 14).rotateY(-PI / 2), S.solder, { pos: [-0.25, y, 8.6] }));
  }
  return g;
}
/* the screws of the housing, their heads in half B */
export function screws() { const g = new THREE.Group(); for (const [z, y] of SCREWS) { const s = tapper(); s.rotation.y = -PI / 2; s.position.set(-(out(z, y) - 6), y, z); g.add(s); } return g; }
export function sliderIn() { const d = out(...SLIDER); return flat(slider(d - 3.4), [-(d - 0.4), SLIDER[1], SLIDER[0] - 2]); }
export function clipOn() { const z = 2.5, y = -100; return basis(clip(), [0, 1, 0], [-1, 0, 0], [0, 0, 1], [-out(z, y) - 0.75, y, z]); }
/* the tool as bought. o.trigger false: without it (for the way that keeps the whole tool) */
export function handTool(o = {}) {
  const g = group(half(1), half(-1), core(), screws(), sliderIn(), clipOn());
  const l = lamp(); l.position.set(0, LED[1], 80.2); g.add(l);
  if (o.trigger !== false) g.add(trigger());
  return g;
}
/* opened: half A with everything in it */
export function opened() { const s = spring(); s.position.set(0, -44.6, 0); return group(half(1), core(), harness(), trigger(), s); }
