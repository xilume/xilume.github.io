/* Round holding magnet, 80 mm across: a steel pot painted red with openings in its wall, the copper coil inside, and the bare ground pole face on top.
   Under it a lantern turned and milled from one piece of aluminium carries the load; the board that switches the coil sits inside, seen through four windows. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, PI, mesh, coated, milled, plain, picture, print, plate, arc, wire, aim, screw, gland, box, wrapped, dice } from './gripper.mjs';

export const pose = { how: 'stand', turn: 38 };

export function build(_, M) {
  const g = new THREE.Group(), put = (...a) => g.add(mesh(...a));
  const paint = coated(0xae1a22, { roughness: 0.36, metalness: 0.2, grain: 56, deep: 0.28, tile: 0.03, uneven: 0.14, marks: 26, clear: 0.5 });
  const steel = milled(0xb7bcc1, { roughness: 0.4, metalness: 0.85, deep: 0.2 }), alu = milled(0xc9ccd0, { seed: 4, metalness: 0.7 }), dark = plain(0x0b0c0e, 0.7), zinc = plain(0xc9ccd0, 0.3, 0.9), brass = plain(0xc9a050, 0.3, 0.95), black = plain(0x1b1d20, 0.5), rubber = plain(0x202225, 0.72);
  g.add(buildModule(M));
  put(lathe([[0, 0.0195], [0.0282, 0.0195], [0.0286, 0.0199], [0.0286, 0.0246], [0.0282, 0.0250], [0, 0.0250]], 64), alu);

  /* the lantern: four pillars and a top ring, and the board inside on two short spacers */
  for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; put(plate(arc(0.0256, 0.0286, a - 0.27, a + 0.27), 0.0248, 0.0440, 0.0004, 8, 1), alu); }
  put(lathe([[0.0240, 0.0436], [0.0282, 0.0436], [0.0286, 0.0440], [0.0286, 0.0463], [0.0282, 0.0467], [0.0240, 0.0467]], 64), alu);
  for (const a of [0.2, PI + 0.2]) put(lathe([[0, 0.0248], [0.0026, 0.0248], [0.0026, 0.0332], [0, 0.0332]], 6), brass, { pos: [Math.cos(a) * 0.0215, Math.sin(a) * 0.0215, 0] });
  const board = new THREE.Shape().absarc(0, 0, 0.0250, 0, PI * 2, false);
  put(plate(board, 0.0330, 0.0346, 0.0002, 28, 1), plain(0x146b3c, 0.42));
  const part = (w, d, z0, z1, x, y, m, r = 0) => put(box(w, d, z0, z1, 0.0005, 0.0003), m, { pos: [x * 0.8, y * 0.8, 0], rot: [0, 0, r] });
  part(0.0100, 0.0046, 0.0345, 0.0440, -0.004, -0.0215, black, 0.12); part(0.0098, 0.0015, 0.0345, 0.0458, -0.0042, -0.0186, zinc, 0.12);
  part(0.0104, 0.0078, 0.0345, 0.0440, 0.0140, -0.0185, plain(0x2f8f4e, 0.5), 0.62); part(0.0062, 0.0040, 0.0345, 0.0362, 0.0215, -0.0015, black);
  put(lathe(can(0.0040, 0.0345, 0.0440, 0.0007), 24), plain(0x25323f, 0.4), { pos: [-0.0144, -0.0108, 0] });
  part(0.0100, 0.0070, 0.0345, 0.0370, 0.010, 0.017, black); part(0.0120, 0.0080, 0.0345, 0.0430, -0.012, 0.018, plain(0x1f62b8, 0.5), 0.3);

  /* the pot: back plate, three pillars, front ring. Outer radius 40 mm */
  const R = 0.040, zb = 0.0465, w0 = 0.0555, w1 = 0.0755, top = 0.0865;
  put(lathe([[0, zb], [R - 0.0030, zb], [R - 0.0009, zb + 0.0008], [R, zb + 0.0030], [R, w0 - 0.0006], [R - 0.0006, w0], [0.0355, w0], [0, w0]], 88), paint);
  put(lathe([[0.0345, w1], [R - 0.0006, w1], [R, w1 + 0.0006], [R, top - 0.0018], [R - 0.0006, top - 0.0014], [0.0345, top - 0.0014], [0.0345, w1]], 88), paint);
  for (const a of [-PI / 2, PI / 6, PI * 5 / 6]) put(plate(arc(0.0352, R, a - 0.30, a + 0.30), w0 - 0.0003, w1 + 0.0003, 0.0002, 10, 1), paint);
  for (const a of [-PI / 2, PI / 6, PI * 5 / 6]) for (const e of [-0.21, 0.21]) for (const z of [0.0512, 0.0808]) { const s = screw(0.0019, 0.0008, zinc, dark); const b = a + e; if (z > 0.06 || e > 0) g.add(aim(s, [Math.cos(b) * (R - 0.0001), Math.sin(b) * (R - 0.0001), z], [Math.cos(b), Math.sin(b), 0])); }

  /* the coil: enamelled wire laid in even turns, a strip of tape, the two ends coming out */
  const p = [[0.028, w0]], turns = 19, dz = (w1 - w0) / turns; for (let k = 0; k < turns; k++) { const z = w0 + k * dz; p.push([0.0337, z + dz * 0.04], [0.0344, z + dz * 0.3], [0.0344, z + dz * 0.7], [0.0337, z + dz * 0.96]); } p.push([0.028, w1]);
  const r = dice(4), streak = picture(256, 256, (c, w, h) => { c.fillStyle = '#c8691f'; c.fillRect(0, 0, w, h); for (let k = 0; k < 900; k++) { c.fillStyle = r() < 0.5 ? 'rgba(255,170,90,0.13)' : 'rgba(110,40,8,0.13)'; c.fillRect(r() * w, r() * h, 10 + r() * 90, 2); } });
  const copper = new THREE.MeshStandardMaterial({ map: streak, roughness: 0.3, metalness: 0.7 }); copper.userData.tile = 0.03;
  put(lathe(p, 60), copper, { deg: 60 });
  put(plate(arc(0.0340, 0.0349, 0.62, 0.86).clone(), w0, w1, 0.0001, 6, 1), plain(0xe9c95a, 0.45));

  /* the pole face, ground bright: outer ring, cast resin, core with a thread */
  const face = (r0, r1) => put(lathe([[r0, top - 0.0060], [r0, top - 0.0004], [r0 + 0.0004, top], ...Array.from({ length: 5 }, (_, k) => [r0 + 0.0004 + (r1 - r0 - 0.0010) * (k + 1) / 5, top]), [r1, top - 0.0006], [r1, top - 0.0060], [r0, top - 0.0060]], 96), steel, { keep: true });
  face(0.0325, R - 0.0008); face(0.0034, 0.0185);
  put(lathe([[0, w1], [0.0328, w1], [0.0328, top - 0.0008], [0.0180, top - 0.0008], [0.0180, w1], [0, w1]], 72), plain(0x1c1411, 0.3));
  put(lathe([[0, w1], [0.0036, w1], [0.0036, top - 0.0045], [0, top - 0.0045]], 20), dark);

  /* warning: strong magnetic field */
  g.add(wrapped(R + 0.00012, -PI / 2, 0.0186, 0.0570, 0.0743, print(512, 476, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.lineJoin = 'round'; c.fillStyle = '#ffcf1a'; c.strokeStyle = '#141414';
    c.beginPath(); c.moveTo(w / 2, 26); c.lineTo(w - 26, h - 26); c.lineTo(26, h - 26); c.closePath(); c.lineWidth = 48; c.strokeStyle = '#ffcf1a'; c.stroke(); c.lineWidth = 26; c.strokeStyle = '#141414'; c.fill(); c.stroke();
    c.lineWidth = 46; c.lineCap = 'butt'; c.beginPath(); c.moveTo(w / 2 - 58, 232); c.lineTo(w / 2 - 58, 300); c.arc(w / 2, 300, 58, PI, 0, true); c.lineTo(w / 2 + 58, 232); c.stroke();
    c.strokeStyle = '#ffcf1a'; c.lineWidth = 8; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(w / 2 + s * 58 - 26, 262); c.lineTo(w / 2 + s * 58 + 26, 262); c.stroke(); }
    c.strokeStyle = '#141414'; c.lineWidth = 9; c.beginPath(); c.moveTo(w / 2 - 40, 214); c.quadraticCurveTo(w / 2, 170, w / 2 + 40, 214); c.stroke();
  }, { clear: true, roughness: 0.45 }), 14));

  /* terminal box on the left pillar, and the thick cable */
  const b = new THREE.Group(), add = (...a) => b.add(mesh(...a)), th = PI * 5 / 6 + 0.42; b.rotation.z = th; g.add(b);
  add(box(0.0175, 0.0280, 0.0540, 0.0790, 0.0030, 0.0012), paint, { pos: [0.0470, 0, 0] });
  add(plate(new THREE.Shape(box2(0.0250, 0.0220)), 0, 0.0030, 0.0008, 6).rotateY(PI / 2), black, { pos: [0.0552, 0, 0.0665] });
  for (const y of [-0.0098, 0.0098]) for (const z of [0.0583, 0.0747]) b.add(aim(screw(0.0015, 0.0010, zinc, dark), [0.0580, y, z], [1, 0, 0]));
  b.add(aim(gland(0.0036, plain(0x8b9096, 0.4, 0.6), rubber), [0.0470, 0, 0.0542], [0, 0, -1]));
  add(wire([[0.0470, 0, 0.0310], [0.0468, 0, 0.0262], [0.0430, 0, 0.0226], [0.0360, 0, 0.0222], [0.0260, 0, 0.0222]], 0.0036, 40, 16), rubber);
  add(lathe(can(0.0058, 0, 0.0080, 0.0009), 6).rotateY(PI / 2), plain(0x8b9096, 0.4, 0.6), { pos: [0.0284, 0, 0.0222] });
  return g;
}
const box2 = (w, h) => { const q = 0.003, x = w / 2, y = h / 2, p = []; for (const [cx, cy, a] of [[x - q, -y + q, -PI / 2], [x - q, y - q, 0], [-x + q, y - q, PI / 2], [-x + q, -y + q, PI]]) for (let k = 0; k <= 5; k++) p.push(new THREE.Vector2(cx + q * Math.cos(a + k * PI / 10), cy + q * Math.sin(a + k * PI / 10))); return p; };
