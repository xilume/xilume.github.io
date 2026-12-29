/* Suction cup: a blue silicone bellows cup on a sprung rod in a bracket of bent, zinc-plated sheet steel.
   A small diaphragm pump is tied to the bracket; a milky hose takes the air from the cup to the pump. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, V3, PI, flow, mesh, coated, milled, plain, outline, plate, front, soft, wire, aim, screw, box, tie, print, sticker, wrapped } from './gripper.mjs';

export const pose = { how: 'stand', turn: 30 };

export function build(_, M) {
  const g = new THREE.Group(), put = (...a) => g.add(mesh(...a));
  const coat = milled(0xb3b9bf, { roughness: 0.46, metalness: 0.78, deep: 0.1, seed: 17, tile: 0.05 }), silicone = coated(0x1759b8, { roughness: 0.38, grain: 20, deep: 0.12, uneven: 0.12, tile: 0.04 });
  const black = coated(0x1c1e21, { roughness: 0.5, grain: 60, deep: 0.3 }), steel = plain(0xd4d8dc, 0.24, 0.95), can1 = plain(0xc3c7cb, 0.3, 0.9), dark = plain(0x0b0c0e, 0.7), zinc = plain(0xc9ccd0, 0.3, 0.9), brass = plain(0xc9a050, 0.3, 0.95), white = plain(0xf0efe9, 0.45);
  const clear = new THREE.MeshStandardMaterial({ color: 0xeef1ee, roughness: 0.3, transparent: true, opacity: 0.82 });
  g.add(buildModule(M));
  put(lathe([[0, 0.0195], [0.0275, 0.0195], [0.0280, 0.0200], [0.0280, 0.0275], [0.0275, 0.0280], [0, 0.0280]], 64), black);

  /* bracket, 2 mm sheet, bent twice: foot, web, and an arm that guides the rod */
  const X = 0.0165, T = 0.0020, zf = 0.0280, zt = 0.0880, ri = 0.0030, prof = new THREE.Shape();
  const L = -0.0245;          /* the web stands at x = X, foot and arm reach to L */
  prof.moveTo(X - ri, zf); prof.absarc(X - ri, zf + ri + T, ri + T, -PI / 2, 0, false); prof.lineTo(X + T, zt - ri - T); prof.absarc(X - ri, zt - ri - T, ri + T, 0, PI / 2, false);
  prof.lineTo(X - ri, zt - T); prof.absarc(X - ri, zt - T - ri, ri, PI / 2, 0, true); prof.lineTo(X, zf + T + ri); prof.absarc(X - ri, zf + T + ri, ri, 0, -PI / 2, true); prof.closePath();
  put(front(prof, -0.0210, 0.0210, 0.0003, 8, 1), coat);
  for (const z of [zf, zt - T]) put(plate(soft([[L, -0.0210, 0.009], [X - ri + 0.0002, -0.0210, 0], [X - ri + 0.0002, 0.0210, 0], [L, 0.0210, 0.009]]), z, z + T, 0.0003, 8, 1), coat);
  for (const z of [0.0420, 0.0720]) put(front(outline(0.0004, 0.004, 0.0002), -0.0040, 0.0040, 0.0001, 3, 1), dark, { pos: [X - 0.0001, 0, z] });
  for (const [x, y] of [[-0.016, -0.0135], [-0.016, 0.0135], [0.008, -0.0135], [0.008, 0.0135]]) { const s = screw(0.0027, 0.0026, zinc, dark); s.position.set(x, y, zf + T); g.add(s); put(lathe([[0, 0], [0.0040, 0], [0.0040, 0.0006], [0, 0.0006]], 20), zinc, { pos: [x, y, zf + T] }); }

  /* the rod with its spring: gives way when the cup touches */
  put(lathe(can(0.0085, zt - 0.0085, zt - T, 0.0005, 2), 6), brass); put(lathe(can(0.0085, zt, zt + 0.0060, 0.0006, 2), 6), brass);
  put(lathe(can(0.0050, 0.0530, 0.1220, 0.0005, 2), 28), steel);
  const spring = []; for (let k = 0; k <= 6.5 * 18; k++) { const a = k / 18 * 2 * PI, u = k / (6.5 * 18); spring.push([Math.cos(a) * 0.0073, Math.sin(a) * 0.0073, 0.0952 + u * 0.0185]); }
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spring.map((p) => V3(...p))), 150, 0.0008, 7, false), plain(0x9fa4aa, 0.28, 0.95));
  put(lathe([[0, 0.1142], [0.0098, 0.1142], [0.0100, 0.1146], [0.0100, 0.1168], [0.0098, 0.1172], [0, 0.1172]], 32), zinc);
  /* hexagon of the cup's fitting */
  put(lathe(can(0.0108, 0.1172, 0.1255, 0.0007, 2), 6), can1);

  /* the cup: three sharp folds with deep valleys, then a shallow thin lip that is hardly wider than the folds.
     A steep, deep lip would read as a funnel; a bellows is known by its folds */
  const c = [[0, 0.1250], [0.0125, 0.1250], [0.0142, 0.1257], [0.0150, 0.1272], [0.0152, 0.1290]];
  for (let k = 0; k < 3; k++) { const z = 0.1290 + k * 0.0095; c.push(...flow([[0.0178, z + 0.0004], [0.0220, z + 0.0023], [0.0253, z + 0.0038], [0.0264, z + 0.00475], [0.0253, z + 0.0057], [0.0220, z + 0.0072], [0.0182, z + 0.0092]], 14)); }
  c.push(...flow([[0.0186, 0.1579], [0.0215, 0.1598], [0.0262, 0.1616], [0.0292, 0.1626]], 9), [0.0296, 0.1630], [0.0293, 0.1634]);          /* outside of the lip */
  c.push(...flow([[0.0285, 0.1631], [0.0245, 0.1618], [0.0195, 0.1601], [0.0150, 0.1590]], 9), [0.0128, 0.1582], [0.0120, 0.1560], [0.0120, 0.1500], [0.0050, 0.1496], [0.0045, 0.1470], [0, 0.1470]);
  put(lathe(c, 76), silicone, { deg: 40 });
  for (let k = 0; k < 8; k++) { const a = k * PI / 4 + 0.2, m = mesh(box(0.0070, 0.0016, -0.0006, 0.0008, 0.0006, 0.0003), silicone); m.position.set(Math.cos(a) * 0.0215, Math.sin(a) * 0.0215, 0.1611); m.rotation.set(0, 0, a); m.rotateY(-0.295); g.add(m); }
  put(lathe([[0, 0.1468], [0.0043, 0.1468], [0.0043, 0.1473], [0, 0.1473]], 16), dark);

  /* the pump, upright on the outside of the web: motor below, head with two ports above */
  const P = new THREE.Group(), add = (...a) => P.add(mesh(...a)); P.position.set(X + T + 0.0135, 0, 0); g.add(P);
  add(lathe([[0, 0.0345], [0.0036, 0.0345], [0.0040, 0.0365], [0.0116, 0.0365], [0.0124, 0.0373], [0.0124, 0.0668], [0, 0.0668]], 44), can1);
  add(lathe([[0.0123, 0.0420], [0.0126, 0.0420], [0.0126, 0.0580], [0.0123, 0.0580]], 44), plain(0xf4f3ee, 0.5));
  add(box(0.0270, 0.0270, 0.0660, 0.0740, 0.0030, 0.0007), black); add(box(0.0270, 0.0270, 0.0743, 0.0790, 0.0030, 0.0005), white); add(box(0.0270, 0.0270, 0.0793, 0.0880, 0.0030, 0.0009), black);
  for (const x of [-0.0102, 0.0102]) for (const y of [-0.0102, 0.0102]) { const s = screw(0.0017, 0.0013, zinc, dark); s.position.set(x, y, 0.0876); P.add(s); }
  const port = (y) => add(lathe([[0, 0.0870], [0.0034, 0.0870], [0.0034, 0.0890], [0.0020, 0.0895], [0.0020, 0.0930], [0.0026, 0.0935], [0.0021, 0.0960], [0, 0.0960]], 18), black, { pos: [0.0010, y, 0] });
  port(-0.0052); port(0.0052);
  for (const s of [-1, 1]) add(box(0.0050, 0.0012, 0.0330, 0.0368, 0.0003, 0.0002), brass, { pos: [0, s * 0.0070, 0] });
  for (const z of [0.0398, 0.0618]) { const t = tie(0.0140, black, 0.0036); t.position.z = z; t.rotation.z = -1.9; P.add(t); }
  P.add(wrapped(0.01268, -1.0, 0.0200, 0.0425, 0.0575, print(400, 300, (q, w, h) => { q.fillStyle = '#f4f3ee'; q.fillRect(0, 0, w, h); q.fillStyle = '#16181b'; q.font = '700 118px Arial'; q.textAlign = 'center'; q.fillText('24 V', w / 2, 138); q.fillStyle = '#1759b8'; q.fillRect(40, 176, w - 80, 14); q.fillStyle = '#16181b'; q.font = '600 62px Arial'; q.fillText('DC PUMP', w / 2, 256); })));
  /* and a sign on the inside of the web */
  const label = sticker(0.0230, 0.0150, print(460, 300, (q, w, h) => {
    q.fillStyle = '#f7f7f4'; q.fillRect(0, 0, w, h); q.fillStyle = '#1759b8'; q.fillRect(0, 0, w, 74); q.fillStyle = '#fff'; q.font = '700 54px Arial'; q.textAlign = 'center'; q.fillText('VACUUM', w / 2, 56);
    q.fillStyle = '#16181b'; q.font = '700 104px Arial'; q.fillText('24 V', w / 2 - 44, 196); q.fillRect(w / 2 + 92, 146, 72, 10); for (let k = 0; k < 3; k++) q.fillRect(w / 2 + 92 + k * 27, 170, 18, 10); q.font = '500 42px Arial'; q.fillText('- kPa', w / 2, 266);
  })); g.add(label); label.position.set(X - 0.00015, 0, 0.0600); label.rotation.set(PI / 2, -PI / 2, 0);

  /* milky hose from the pump to the elbow on the rod, silencer on the other port */
  const px = P.position.x + 0.0010, ex = 0.0106;
  put(wire([[px, -0.0052, 0.0905], [px + 0.0005, -0.0054, 0.1000], [px - 0.0010, -0.0062, 0.1130], [px - 0.0110, -0.0070, 0.1232], [ex + 0.0110, -0.0050, 0.1222], [ex + 0.0030, -0.0015, 0.1213]], 0.0031, 60, 14), clear);
  put(wire([[px, -0.0052, 0.0960], [px + 0.0005, -0.0054, 0.1000], [px - 0.0010, -0.0062, 0.1130], [px - 0.0110, -0.0070, 0.1232], [ex + 0.0110, -0.0050, 0.1222], [ex + 0.0060, -0.0025, 0.1216]], 0.0019, 60, 10), plain(0xa9c4cf, 0.4));
  put(lathe([[0, 0], [0.0042, 0], [0.0042, 0.0020], [0.0021, 0.0024], [0.0021, 0.0070], [0.0027, 0.0076], [0.0021, 0.0098], [0, 0.0098]], 18).rotateY(PI / 2), brass, { pos: [0.0088, -0.0008, 0.1213], rot: [0, 0, -0.25] });
  put(lathe([[0, 0.0885], [0.0040, 0.0885], [0.0044, 0.0893], [0.0044, 0.1000], [0.0032, 0.1020], [0, 0.1020]], 20), coated(0xb98a3e, { roughness: 0.75, metalness: 0.5, grain: 80, deep: 1.6, tile: 0.02 }), { pos: [px, 0.0052, 0] });

  /* two motor leads, twisted together down to the module */
  for (const s of [-1, 1]) { const pts = [[P.position.x, s * 0.0070, 0.0335], [P.position.x - 0.001, s * 0.0062, 0.0285]]; for (let k = 0; k <= 7; k++) { const a = k * 1.7 + (s > 0 ? 0 : PI), u = k / 7; pts.push([P.position.x - 0.002 - 0.0085 * u + Math.cos(a) * 0.0009, Math.sin(a) * 0.0012, 0.0262 - 0.0028 * Math.sin(u * PI / 2)]); } put(wire(pts, 0.0009, 50, 7), plain(s > 0 ? 0xc8231a : 0x17191c, 0.45)); }
  return g;
}
