/* The housing of the cordless screwdriver: two moulded halves that meet in the plane x = 0.
   Frame of the hand tool: millimetres, z along the barrel from its rear end to the bit, y up, the grip hangs down towards -y.
   Half A (x > 0) is the one in which the parts lie when the tool is opened; half B (x < 0) is the lid, with the screw heads, the slider and the label. */
import { THREE, mesh, soft, print, wall, skin, field, region, points, pipe, cyl, smooth, stuff, PI } from './kit.mjs';

export const WALL = 2.2, FRONT = 86, LIP = 82.3;
/* side view, corners with their rounding. The nose is drawn too long and cut off at FRONT, so that the barrel ends open */
const LINE = [[120, 21, 0], [0, 21, 14], [-1, -18, 22], [-16, -119, 9], [23, -123, 9], [45.2, -21.5, 3], [60, -21.5, 3], [63.5, -29.5, 4], [120, -29.5, 0]];
const BOX = [-24, -128, 90, 24];
export const SCREWS = [[3.5, 12.5], [70, -25.2], [1.5, -35], [27, -78], [20.2, -113.5]];
export const CELL = { top: [5.9, -53], dir: [-0.147, -0.989], across: [0.989, -0.147] };          /* [z, y] */
export const SLIDER = [13.5, -21.8], LED = [0, -25.5];

let D = null;
const dist = (z, y) => (D || (D = field(region(points(soft(LINE), 10)), BOX, 0.5)))(z, y);
const high = (y) => 17 + 4 * smooth((y + 46) / 22);
const dome = (d, H) => (d <= 0 ? 0 : H * Math.sqrt(1 - (1 - Math.min(d / H, 1)) ** 2));
/* how far the outside and the inside of a half are from the plane in which the halves meet */
export const out = (z, y) => dome(dist(z, y), high(y));
export const inn = (z, y) => dome(dist(z, y) - WALL, high(y) - WALL);
/* openings: where the trigger comes out, and the slot of the slider */
const trigger = (z, y) => Math.max(Math.abs(y + 38) - 10.8, 30 - z, z - 52, out(z, y) - 6.9);
const slot = (z, y) => Math.max(Math.abs(z - SLIDER[0]) - 7, Math.abs(y - SLIDER[1]) - 2.3);
const zone = region(points(soft([[-9, -25, 5], [6, -34, 8], [3.5, -72, 10], [9, -108, 10], [15, -130, 0], [-28, -130, 0], [-28, -25, 0]]), 8));          /* soft grip on the back of the handle */

/* one half. s: +1 for A, -1 for B. o.plain: without the label and the marks */
export function half(s, o = {}) {
  const S = stuff(), g = new THREE.Group(), to = (z, y, h) => [s * h, y, z], B = s < 0;
  const holes = (z, y) => (B ? Math.min(...SCREWS.map((p) => Math.hypot(z - p[0], y - p[1]) - 3.3), slot(z, y)) : 99);
  const open = (z, y) => trigger(z, y);
  g.add(new THREE.Mesh(skin((z, y) => Math.min(dist(z, y), FRONT - z, open(z, y), holes(z, y)), out, BOX, 0.7, to), S.shell));
  g.add(new THREE.Mesh(skin((z, y) => Math.min(dist(z, y) - WALL, LIP - z, open(z, y), B ? slot(z, y) : 99), inn, BOX, 0.7, to), S.shell));
  g.add(new THREE.Mesh(skin((z, y) => Math.min(dist(z, y), WALL - dist(z, y), FRONT - z, open(z, y)), () => 0, BOX, 0.55, to), S.shell));
  /* soft grip: lies on the shell and ends flush with it */
  const k = (z, y) => 0.08 + 0.62 * smooth(zone(z, y) / 1.4);
  g.add(new THREE.Mesh(skin((z, y) => Math.min(dist(z, y) + 0.5, zone(z, y)), (z, y) => dome(dist(z, y) + k(z, y), high(y) + k(z, y)), BOX, 0.7, to, (z, y) => [z / 12, y / 12]), S.rubber));

  const add = (geo, mat = S.shell) => g.add(mesh(geo, mat)), floor = (z, y) => inn(z, y) + 0.3;
  /* front wall with the hole for the neck of the gearbox and the hole for the lamp */
  add(wall([(LIP + FRONT) / 2, -29.4], [(LIP + FRONT) / 2, 21], FRONT - LIP, (z, y) => Math.max(0, Math.sqrt(Math.max(0, 16.3 ** 2 - y * y)), Math.sqrt(Math.max(0, 2.7 ** 2 - (y - LED[1]) ** 2))), (z, y) => out(z, y) - 0.02, to, 160));
  /* ribs across the barrel: each has a seat for the round part it carries, and a notch underneath for the wires of the lamp */
  for (const [z, r] of [[11.5, 10.5], [25, 14], [45, 14], [56.6, 15.7], [69.1, 15.7], [78.1, 15.7]])
    add(wall([z, -18.8], [z, 18.8], 1.2, (a, y) => Math.max(y < -15.6 && y > -18.5 ? 5.8 : 0.6, Math.sqrt(Math.max(0, r * r - y * y))), floor, to, 120));
  /* ribs across the grip: seats for the cell, a notch in front of it for the wires, and a stop at each end */
  const c = CELL, at = (l) => [c.top[0] + c.dir[0] * l, c.top[1] + c.dir[1] * l];
  const seat = (l, top) => { const m = at(l); add(wall([m[0] - 14 * c.across[0], m[1] - 14 * c.across[1]], [m[0] + 30 * c.across[0], m[1] + 30 * c.across[1]], 1.2, (z, y) => top((z - m[0]) * c.across[0] + (y - m[1]) * c.across[1]), floor, to, 110)); };
  for (const l of [9, 30, 50]) seat(l, (w) => (Math.abs(w) < 9.5 ? Math.max(w > 0 ? 4.8 : 0.6, Math.sqrt(9.5 ** 2 - w * w)) : w > 0 && w < 17 ? 4.8 : 0.6));
  for (const l of [-2.4, 67.2]) seat(l, (w) => (Math.abs(w) < 3.6 || (w > 9.7 && w < 17) ? 6 : 0.6));
  /* guides of the trigger and the post its spring leans on */
  for (const y of [-26.9, -49.1]) add(wall([30.5, y], [42, y], 1.2, () => 0.6, floor, to, 24));
  add(wall([24.6, -47.8], [24.6, -41.4], 1.5, () => 0.6, floor, to, 12));
  /* screws: A has posts with a pilot hole; B has towers, sunk from outside, in which the heads sit */
  for (const [z, y] of SCREWS) {
    let low = 99; for (let q = 0; q < 12; q++) low = Math.min(low, out(z + 4.3 * Math.cos(q * PI / 6), y + 4.3 * Math.sin(q * PI / 6)));
    const deep = Math.min(out(z, y), low) - 0.15, p = B ? [[1.6, 0.4], [4.2, 0.4], [4.2, deep], [3.3, deep], [3.3, out(z, y) - 6], [1.6, out(z, y) - 6], [1.6, 0.4]] : [[1.1, 0.4], [3.3, 0.4], [3.3, inn(z, y) + 0.4], [1.1, inn(z, y) + 0.4], [1.1, 0.4]];
    const m = mesh(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(q[0], q[1])), 28).rotateX(PI / 2).rotateY(s * PI / 2), S.shell); m.position.set(0, y, z); g.add(m);
  }
  if (!B) for (const [z, y] of [[8, -20], [28, -20.5], [8, -39], [15, -39]]) { const m = mesh(cyl(1.3, 5.2, inn(z, y) + 0.3, 0.1, 12).rotateY(PI / 2), S.shell); m.position.set(0, y, z); g.add(m); }          /* the board lies on four pegs */
  /* the charging socket shows in the butt: half of its dark frame on each half */
  { const m = mesh(new THREE.BoxGeometry(2.1, 1.3, 10.4), S.char), h = mesh(new THREE.BoxGeometry(1.35, 0.5, 7.6), S.hole); m.position.set(s * 1.05, -122.25, 12.5); h.position.set(s * 0.675, -122.72, 12.5); m.rotation.x = h.rotation.x = 0.102; g.add(m, h); }
  if (B && !o.plain) {
    /* rating label on the side of the barrel, and the two arrows next to the slider: printed, following the shell */
    const patch = (z0, y0, w, h, lift, mat) => g.add(new THREE.Mesh(skin((z, y) => Math.min(z - z0, z0 + w - z, y - y0, y0 + h - y), (z, y) => out(z, y) + lift, [z0 - 1, y0 - 1, z0 + w + 1, y0 + h + 1], 0.7, to, (z, y) => [(z - z0) / w, (y - y0) / h]), mat));
    patch(17, -7.1, 30, 14.1, 0.07, print(680, 320, (c, w, h) => {
      c.fillStyle = '#d9dcdf'; c.beginPath(); c.roundRect(0, 0, w, h, 26); c.fill(); c.fillStyle = '#1b1d20'; c.font = '700 96px Arial'; c.fillText('3.6 V', 34, 118);
      c.fillRect(300, 62, 92, 9); for (let q = 0; q < 3; q++) c.fillRect(300 + q * 34, 88, 24, 9);
      c.font = '600 64px Arial'; c.fillText('1.5 Ah', 440, 112); c.font = '500 58px Arial'; c.fillText('215 /min', 34, 250); c.fillText('6.35 mm', 400, 250);
      c.lineWidth = 6; c.strokeStyle = '#1b1d20'; c.beginPath(); c.moveTo(34, 160); c.lineTo(w - 34, 160); c.stroke();
    }, { roughness: 0.4, metalness: 0.3 }));
    patch(SLIDER[0] - 9, SLIDER[1] - 8.2, 22, 3.6, 0.06, print(520, 84, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = '#e9eef0';
      for (const d of [-1, 1]) { c.beginPath(); c.moveTo(w / 2 + d * 236, h / 2); c.lineTo(w / 2 + d * 176, 12); c.lineTo(w / 2 + d * 176, h - 12); c.closePath(); c.fill(); c.fillRect(w / 2 + (d > 0 ? 96 : -176), h / 2 - 10, 80, 20); }
    }, { clear: true }));
  }
  return g;
}
