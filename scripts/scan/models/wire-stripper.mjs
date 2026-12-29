/* Wire stripper: two hardened, blackened jaws with a bright ground edge and notches for six wire sizes, each on its own pivot. A gear motor turns a cam between their lower ends;
   the cam spreads the ends and the jaws close, a spring opens them again. Everything sits in a body printed in green. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, V3, PI, mesh, printed, coated, plain, print, sticker, plate, front, soft, hole, outline, loft, wire, aim, screw, tie, box } from './gripper.mjs';

export const pose = { how: 'stand', turn: 34 };
const SIZES = [[2.6, 0.1110], [2.0, 0.1172], [1.6, 0.1226], [1.0, 0.1274], [0.8, 0.1316], [0.5, 0.1354]];

/* right jaw in x and z: lower end on the cam, pivot, cutting edge along x = 0.
   With `land` it is only the strip along the cutting edge that is ground bright and carries the notches */
function jaw(k, x0, land) {
  const pts = land ? [[0.0052, 0.0990, 0], [x0, 0.0990, 0], [x0, 0.1070, 0]] : [[0.0140, 0.0560, 0.0030], [0.0075, 0.0540, 0.0025], [0.0068, 0.0620, 0.0030], [0.0062, 0.0720, 0.0040], [0.0040, 0.0830, 0.0060], [x0, 0.0990, 0.0010], [x0, 0.1070, 0]];
  if (land) for (const [d, z] of SIZES) { const r = d / 2000 + 0.0002; pts.push([x0, z - r - 0.0007, 0]); for (let i = 0; i <= 6; i++) { const a = -PI / 2 + i / 6 * PI; pts.push([x0 + r * Math.cos(a) * 1.0 + 0.0003, z + r * Math.sin(a), 0]); } pts.push([x0, z + r + 0.0007, 0]); }
  pts.push([x0, 0.1385, 0.0005], [x0, 0.1440, 0.0008], [x0 + 0.0024, 0.1478, 0.0012]);
  if (land) pts.push([0.0052, 0.1478, 0]);
  else pts.push([0.0150, 0.1478, 0.0040], [0.0186, 0.1370, 0.0080], [0.0215, 0.1080, 0.0160], [0.0235, 0.0850, 0.0120], [0.0215, 0.0700, 0.0100]);          /* blunt, broad nose: stripping pliers, not scissors */
  const s = soft(k > 0 ? pts : pts.map((p) => [-p[0], p[1], p[2]]).reverse());
  if (!land) s.holes.push(hole(0.0042, k * 0.0135, 0.0800));
  return s;
}

export function build(_, M) {
  const g = new THREE.Group(), put = (...a) => g.add(mesh(...a));
  const green = printed(0x2f9e58, { layers: 30, tile: 0.018, deep: 1.4, uneven: 0.06 }), lid = printed(0x24282c, { layers: 30, tile: 0.018, seed: 31, uneven: 0.05 }), blade = coated(0x383b40, { roughness: 0.36, metalness: 0.35, grain: 80, deep: 0.25, marks: 60, uneven: 0.2, tile: 0.03 }), edge = plain(0xe4e8eb, 0.24, 0.9), dark = plain(0x0a0b0c, 0.75), zinc = plain(0xc9ccd0, 0.3, 0.9), black = plain(0x1b1d20, 0.5), brass = plain(0xc9a050, 0.3, 0.95), motor = plain(0xb9bec4, 0.3, 0.9);
  g.add(buildModule(M));

  /* body: round foot on the module, then a box open to the front where cam and jaws move */
  const sq = (w, d, z, p, cy = 0) => Array.from({ length: 80 }, (_, i) => { const t = i / 80 * 2 * PI, c = Math.cos(t), s = Math.sin(t), k = (Math.abs(c) ** p + Math.abs(s) ** p) ** (-1 / p); return V3(c * k * w, cy + s * k * d, z); });
  put(loft([sq(0.0275, 0.0275, 0.0195, 2), sq(0.0282, 0.0282, 0.0201, 2), sq(0.0284, 0.0282, 0.0260, 2.1), sq(0.0325, 0.0262, 0.0370, 4, 0.001), sq(0.0335, 0.0243, 0.0415, 14, 0.0025), sq(0.0335, 0.0243, 0.0440, 24, 0.0025)]), green, { deg: 40 });
  const y0 = -0.0215, y1 = 0.0265, yb = -0.0040, shell = soft([[-0.0335, 0.0430, 0], [0.0335, 0.0430, 0], [0.0335, 0.0880, 0.006], [0.0255, 0.0985, 0.006], [-0.0255, 0.0985, 0.006], [-0.0335, 0.0880, 0.006]]);
  put(front(shell, yb, y1, 0.0010, 8), green);
  /* cheeks in front of the back wall leave the works open in the middle */
  for (const s of [-1, 1]) { const c = [[0.0335, 0.0430, 0], [0.0335, 0.0880, 0.006], [0.0290, 0.0940, 0.003], [0.0268, 0.0900, 0.003], [0.0268, 0.0500, 0.004], [0.0200, 0.0430, 0]].map((p) => [s * p[0], p[1], p[2]]); if (s < 0) c.reverse(); put(front(soft(c), y0, yb + 0.0005, 0.0008, 6), green); }

  /* cam on the motor shaft */
  const cam = new THREE.Shape(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 2 * PI, r = 0.0056 + 0.0017 * Math.cos(2 * a - 0.5); const x = r * Math.cos(a), y = 0.0535 + r * Math.sin(a); if (i) cam.lineTo(x, y); else cam.moveTo(x, y); }
  put(front(cam, -0.0160, -0.0070, 0.0005, 4), brass, { deg: 30 });
  put(lathe(can(0.0024, 0, 0.0145, 0.0003, 1), 20).rotateX(PI / 2), motor, { pos: [0, -0.0032, 0.0535] });
  /* jaws, on shoulder screws with washers */
  for (const s of [-1, 1]) {
    put(front(jaw(s, 0.0005, true), -0.0126, -0.0109, 0.0002, 5, 1), edge, { deg: 24 }); put(front(jaw(s, 0.0027), -0.0135, -0.0100, 0.0006, 5, 2), blade, { deg: 24 });          /* thick jaw, ground thin along the cutting edge; nearly closed, so the notches show as a row of holes */
    put(lathe(can(0.0066, 0, 0.0034, 0.0002, 1), 28).rotateX(PI / 2), zinc, { pos: [s * 0.0135, -0.0134, 0.0800] });
    for (const [x, z] of [[0.0135, 0.0800], [0.0300, 0.0855], [0.0300, 0.0745]]) g.add(aim(screw(x < 0.02 ? 0.0030 : 0.0020, x < 0.02 ? 0.0008 : 0.0016, x < 0.02 ? black : zinc, dark), [s * x, y0 - 0.0027, z], [0, -1, 0]));
    put(lathe(can(0.0060, 0, 0.0062, 0.0003, 1), 24).rotateX(PI / 2), brass, { pos: [s * 0.0135, -0.0038, 0.0800] });
    g.add(aim(screw(0.0016, 0.0026, zinc, dark), [s * 0.0165, -0.0134, 0.0655], [0, -1, 0]));
  }
  /* bridge in front of the jaws: holds the outer ends of both pivots */
  put(front(outline(0.0660, 0.0190, 0.005, 0, 0.0800), y0 - 0.0028, y0, 0.0007, 8), lid);
  g.add(sticker(0.0190, 0.0095, print(380, 190, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#f2f3f1'; c.textAlign = 'center'; c.font = '700 80px Arial'; c.fillText('0.5-2.6', w / 2, 86); c.font = '600 62px Arial'; c.fillText('mm', w / 2, 158); }, { clear: true }), { pos: [0, y0 - 0.0029, 0.0800], rot: [PI / 2, 0, 0] }));
  /* return spring across the two lower ends */
  const sp = []; for (let k = 0; k <= 11 * 14; k++) { const a = k / 14 * 2 * PI; sp.push(V3(-0.0125 + 0.025 * k / 154, -0.0156 + Math.cos(a) * 0.0017, 0.0655 + Math.sin(a) * 0.0017)); }
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-0.0165, -0.0156, 0.0655), ...sp, V3(0.0165, -0.0156, 0.0655)]), 200, 0.00038, 6, false), motor);

  /* sizes beside the notches */
  g.add(sticker(0.0085, 0.0300, print(204, 720, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#f1f2f0'; c.font = '700 74px Arial'; for (const [d, z] of SIZES) { const y = (0.1380 - z) / 0.03 * h; c.fillRect(0, y - 4, 26, 8); c.fillText(d.toFixed(1), 40, y + 26); } }, { clear: true }), { pos: [0.0011 + 0.0027 + 0.00425, -0.0136, 0.1230], rot: [PI / 2, 0, 0] }));

  /* gear motor out of the back, held by a printed strap */
  const back = (p, m, o = {}, seg = 40) => put(lathe(p, seg).rotateX(-PI / 2), m, { pos: [0, 0.0255, 0.0600], ...o });
  back([[0, 0], [0.0142, 0], [0.0142, 0.0060], [0.0125, 0.0062], [0.0125, 0.0225], [0.0120, 0.0230], [0, 0.0230]], motor); back([[0, 0.0229], [0.0100, 0.0229], [0.0100, 0.0245], [0, 0.0245]], black);
  back([[0.0124, 0.0085], [0.0128, 0.0085], [0.0128, 0.0190], [0.0124, 0.0190]], plain(0x1a4e8a, 0.4));
  for (const s of [-1, 1]) { put(box(0.0014, 0.0040, -0.002, 0.002, 0.0003, 0.0002), brass, { pos: [s * 0.0060, 0.0515, 0.0600] }); }
  /* leads, tied together, go back into the foot */
  for (const [s, col] of [[-1, 0xc8231a], [1, 0x17191c]]) put(wire([[s * 0.0060, 0.0525, 0.0600], [s * 0.0050, 0.0580, 0.0560], [s * 0.0012, 0.0585, 0.0460], [s * 0.0010, 0.0500, 0.0340], [s * 0.0010, 0.0380, 0.0285], [s * 0.0010, 0.0260, 0.0265]], 0.0011, 40, 8), plain(col, 0.45));
  const t = tie(0.0023, black); aim(t, [0, 0.0560, 0.0410], [0, 0.35, 1]); g.add(t);

  /* cover of the electronics on the right side, and the sign: a wire with a bare end */
  put(plate(outline(0.0360, 0.0350, 0.004), 0, 0.0030, 0.0008, 6).rotateY(PI / 2), lid, { pos: [0.0332, 0.0060, 0.0660] });
  for (const y of [-0.0085, 0.0205]) for (const z of [0.0515, 0.0805]) g.add(aim(screw(0.0018, 0.0014, zinc, dark), [0.0360, y, z], [1, 0, 0]));
  g.add(sticker(0.0230, 0.0170, print(460, 340, (c, w, h) => {
    c.fillStyle = '#f4f4f0'; c.beginPath(); c.roundRect(0, 0, w, h, 26); c.fill(); c.lineCap = 'round'; c.lineWidth = 62; c.strokeStyle = '#d3322a'; c.beginPath(); c.moveTo(62, 112); c.lineTo(230, 112); c.stroke(); c.lineCap = 'butt'; c.lineWidth = 24; c.strokeStyle = '#c47a2c'; c.beginPath(); c.moveTo(258, 112); c.lineTo(416, 112); c.stroke();
    c.fillStyle = '#17191b'; c.font = '700 100px Arial'; c.textAlign = 'center'; c.fillText('24 V', w / 2, 284);
  }, { clear: true }), { pos: [0.03635, 0.0060, 0.0660], rot: [PI / 2, PI / 2, 0] }));
  return g;
}
