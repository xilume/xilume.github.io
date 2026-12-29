/* Spray gun: the head of an ordinary aluminium paint gun. Handle sawn off and closed with a plug, trigger gone; a pull magnet between two cheeks of sheet
   aluminium draws the needle back. Cup on top, air through a blue hose from a push-in union beside the mount.
   Metres, origin on the mount face, +z to the nozzle. It lies on the rim of its mount and on the rest of the handle: +y is up, -x is towards the viewer. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, part, solid, solidYZ, outline, rect, disc, spline, line, plain, cut, skin, print, band, capScrew, panScrew } from './dispenser.mjs';

export const pose = { how: 'lie', turn: 20, roll: 0 };
export function build(T, M) {
  const g = new THREE.Group(), add = (...m) => g.add(...m), up = (m, z, y = 0) => { m.rotation.x = -Math.PI / 2; m.position.set(0, y, z); return m; };
  const cast = skin(0xc9cdd2, 21, { roughness: 0.3, metalness: 0.85, uneven: 0.04, depth: 0.05, grain: 80 }), sheet = cut(0xb4bac1, 22, { roughness: 0.42 }), turned = cut(0xd2d6db, 23, { along: false, roughness: 0.26 }), brass = cut(0xe0ae4c, 24, { along: false, roughness: 0.26, metalness: 1 });
  const zinc = plain(0xc9ced4, 0.34, 0.95), dark = plain(0x26282c, 0.5, 0.5), black = plain(0x202226, 0.55), coil = skin(0x1f5f3a, 25, { roughness: 0.5 });
  add(buildModule(M));
  /* mount plate and two cheeks */
  add(part(solid(disc(0.0285), 0.0195, 0.0240, 0.0006, [], 48), sheet));
  for (const s of [-1, 1]) {
    const c = outline([[-0.0170, 0.0236, 0.002], [0.0170, 0.0236, 0.002], [0.0170, 0.0560, 0.006], [0.0125, 0.0720, 0.006], [0.0125, 0.1040, 0.006], [-0.0040, 0.1040, 0.006], [-0.0170, 0.0880, 0.006]]);
    add(part(solidYZ(c, s > 0 ? 0.0118 : -0.0148, s > 0 ? 0.0148 : -0.0118, 0.0004, s > 0 ? [] : [rect(0.018, 0.0085, 0.0042, 0.0000, 0.0660)], 10), sheet));
    add(part(solid(outline([[s * 0.0118, -0.0150], [s * 0.0225, -0.0150, 0.002], [s * 0.0225, 0.0150, 0.002], [s * 0.0118, 0.0150]]), 0.0238, 0.0266, 0.0004), sheet));
    for (const y of [-0.0095, 0.0095]) add(capScrew(0.003, zinc, [s * 0.0185, y, 0.0264]));
    for (const p of [[0.0040, 0.0960], [-0.0080, 0.0830]]) add(capScrew(0.004, dark, [s * 0.0146, p[0], p[1]], [s, 0, 0], zinc));
  }
  /* pull magnet, its plunger and the link to the needle */
  add(part(solid(rect(0.0232, 0.0270, 0.001), 0.0280, 0.0300, 0.0003), zinc), part(solid(rect(0.0232, 0.0270, 0.001), 0.0545, 0.0565, 0.0003), zinc), part(solidYZ(outline([[0.0125, 0.0281], [0.0142, 0.0281], [0.0142, 0.0564], [0.0125, 0.0564]]), -0.0112, 0.0112, 0.0003), zinc));
  add(part(lathe(can(0.0112, 0.0298, 0.0547, 0.0012), 40), coil, { uv: 'round' }));
  for (const y of [-0.004, 0.004]) add(panScrew(0.003, zinc, [-0.0148, y * 1.6, 0.0425], [-1, 0, 0], 35));
  add(part(lathe(can(0.0045, 0.0480, 0.0640, 0.0006), 24), zinc), part(solid(outline([[-0.0035, -0.0045, 0.001], [0.0035, -0.0045, 0.001], [0.0035, 0.0045, 0.001], [-0.0035, 0.0045, 0.001]]), 0.0630, 0.0700, 0.0004), brass), part(lathe(can(0.0016, 0.0690, 0.0900, 0.0003, 2), 14), turned));
  /* body: one casting with the stump of the handle and the neck for the cup */
  const side = outline([[0.0115, 0.0740, 0.003], [0.0135, 0.0980, 0.010], [0.0205, 0.1020, 0.004], [0.0205, 0.1230, 0.004], [0.0130, 0.1270, 0.004], [0.0122, 0.1430, 0.002], [-0.0122, 0.1430, 0.003], [-0.0135, 0.1130, 0.012], [-0.0262, 0.1050, 0.003], [-0.0262, 0.0790, 0.003], [-0.0120, 0.0780, 0.009], [-0.0110, 0.0740, 0.002]]);
  add(part(solidYZ(side, -0.0112, 0.0112, 0.0046, [], 12, 5), cast, { crease: 44 }));
  add(part(lathe([[0, 0.0725], [0.0085, 0.0725], [0.0092, 0.0732], [0.0092, 0.0760], [0, 0.0760]], 28), turned, { uv: 'round' }));
  /* plug in the sawn handle */
  add(part(solid(rect(0.0190, 0.0225, 0.0045), -0.0031, 0.0008, 0.0006), black, { rot: [90, 0, 0], pos: [0, -0.0269, 0.0920] }));
  /* front: ring, knurled nut, air cap with its two horns, fluid nozzle */
  add(part(lathe([[0, 0.1395], [0.0140, 0.1395], [0.0146, 0.1401], [0.0146, 0.1440], [0.0138, 0.1448], [0, 0.1448]], 56), turned, { uv: 'round' }));
  add(part(lathe([[0, 0.1444], [0.0164, 0.1444], [0.0170, 0.1450], [0.0170, 0.1462], [0.0164, 0.1466], [0.0164, 0.1562], [0.0170, 0.1566], [0.0170, 0.1578], [0.0158, 0.1590], [0, 0.1590]], 60), turned, { uv: 'round' }));
  for (let k = 0; k < 44; k++) { const a = k / 44 * 2 * Math.PI; add(part(new THREE.BoxGeometry(0.0009, 0.0011, 0.0094).toNonIndexed(), turned, { pos: [Math.cos(a) * 0.0166, Math.sin(a) * 0.0166, 0.1514], rot: [0, 0, k * 360 / 44 + 45] })); }
  add(part(lathe([[0, 0.1585], [0.0142, 0.1585], [0.0142, 0.1612], [0.0126, 0.1632], [0.0070, 0.1640], [0.0058, 0.1646], [0, 0.1646]], 52), brass, { uv: 'round' }));
  for (const s of [-1, 1]) {
    add(part(solidYZ(outline([[s * 0.0072, 0.1620], [s * 0.0138, 0.1605], [s * 0.0138, 0.1690, 0.0015], [s * 0.0118, 0.1726, 0.0012], [s * 0.0096, 0.1726, 0.001]]), -0.0044, 0.0044, 0.0009, [], 6), brass));
    add(part(new THREE.CircleGeometry(0.0009, 10), plain(0x08090b, 0.9), { look: [0, -s * 0.86, 0.5], pos: [0, s * 0.00878, 0.1687] }));
  }
  add(part(lathe([[0, 0.1640], [0.0036, 0.1640], [0.0036, 0.1652], [0.0021, 0.1672], [0.0012, 0.1674], [0, 0.1674]], 24), zinc), part(lathe([[0, 0.166], [0.0006, 0.166], [0.0005, 0.1686], [0, 0.1696]], 10), zinc));
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) * 45 * Math.PI / 180; add(part(new THREE.CircleGeometry(0.0007, 8), plain(0x08090b, 0.9), { pos: [Math.cos(a) * 0.0088, Math.sin(a) * 0.0088, 0.16385] })); }
  /* fan knob on the viewer's side */
  const knob = new THREE.Group(); knob.add(part(lathe([[0, 0], [0.0042, 0], [0.0042, 0.0030], [0.0066, 0.0034], [0.0070, 0.0040], [0.0070, 0.0110], [0.0062, 0.0120], [0, 0.0120]], 30), turned, { uv: 'round' }));
  for (let k = 0; k < 18; k++) knob.add(part(new THREE.BoxGeometry(0.0008, 0.0009, 0.0068).toNonIndexed(), turned, { pos: [Math.cos(k * 0.349) * 0.0070, Math.sin(k * 0.349) * 0.0070, 0.0075], rot: [0, 0, k * 20 + 45] }));
  knob.rotation.y = -Math.PI / 2; knob.position.set(-0.0106, -0.0025, 0.1230); add(knob);
  /* cup on its threaded neck, half full of yellow paint */
  const Z = 0.1125, cup = new THREE.Group(), tone = plain(0xffa800, 0.35);
  cup.add(part(lathe(can(0.0098, 0.0185, 0.0235, 0.0008), 6), turned), part(lathe([[0, 0.0230], [0.0078, 0.0230], [0.0078, 0.0290], [0, 0.0290]], 28), turned));
  const milky = new THREE.MeshStandardMaterial({ color: 0xf2f5f5, roughness: 0.25, transparent: true, opacity: 0.2, depthWrite: false });
  const wall = [[0.0088, 0.0268], [0.0098, 0.0272], [0.0098, 0.0325], ...spline([[0.0112, 0.0345], [0.0225, 0.0410], [0.0300, 0.0475], [0.0318, 0.0540]], 14), [0.0326, 0.0905]];
  cup.add(part(lathe([[0, 0.0285], [0.0086, 0.0285], [0.0086, 0.0330], ...spline([[0.0104, 0.0352], [0.0218, 0.0418], [0.0292, 0.0482], [0.0308, 0.0542]], 12), [0.0312, 0.0745], [0, 0.0745]], 56), tone), part(lathe(wall, 64), milky, { crease: 50 }));
  cup.add(part(lathe([[0.0326, 0.0900], [0.0346, 0.0900], [0.0346, 0.0918], [0.0326, 0.0918], [0.0326, 0.0900]], 56), milky));
  const lid = skin(0x2a2d32, 26, { roughness: 0.55, depth: 0.04 });
  cup.add(part(lathe([[0, 0.0915], [0.0340, 0.0915], [0.0348, 0.0921], [0.0348, 0.0982], [0.0340, 0.0992], [0.0304, 0.0996], [0.0296, 0.0986], [0.0170, 0.0986], [0.0164, 0.0992], [0, 0.0992]], 64), lid));
  for (let k = 0; k < 48; k++) cup.add(part(new THREE.BoxGeometry(0.0010, 0.0014, 0.0058), lid, { pos: [Math.cos(k * 0.1309) * 0.0348, Math.sin(k * 0.1309) * 0.0348, 0.0952], rot: [0, 0, k * 7.5] }));
  cup.add(part(lathe([[0, 0.0990], [0.0046, 0.0990], [0.0042, 0.1034], [0.0032, 0.1042], [0, 0.1042]], 24), plain(0xe7e8e6, 0.5), { pos: [0.0215, 0.0040, 0] }));
  cup.add(band(0.0326, 0.0535, 0.0900, print(512, 448, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#101114'; for (let i = 0; i <= 10; i++) c.fillRect(150, h - 14 - i * 41, i % 2 ? 60 : 120, 7); c.font = 'bold 50px Arial'; c.fillText('100', 290, h - 14 - 8 * 41 + 20); c.fillText('75', 290, h - 14 - 6 * 41 + 20); c.fillText('50', 290, h - 14 - 4 * 41 + 20); c.fillText('25', 290, h - 14 - 2 * 41 + 20); c.fillText('ml', 290, 46); }, { clear: true }), 182, 86, 0.03272));
  add(up(cup, Z));
  /* air: elbow in the handle stump, hose laid on the sheet, magnet leads */
  const blue = plain(0x1b78e0, 0.32), hx = -0.0112, hy = -0.0165, hz = 0.0915;
  add(part(lathe(can(0.0058, 0, 0.0040, 0.0004, 2), 6), zinc, { look: [-1, 0, 0], pos: [hx + 0.0004, hy, hz] }), part(lathe(can(0.0062, 0.0035, 0.0155, 0.0010), 28), black, { look: [-1, 0, 0], pos: [hx, hy, hz] }), part(lathe(can(0.0056, 0.0150, 0.0178, 0.0006), 28), blue, { look: [-1, 0, 0], pos: [hx, hy, hz] }));
  /* the hose ends in a push-in union held by an angle on the cheek. Its free side, next to the mount, takes the air line that comes down the arm */
  const ux = -0.0360;
  add(part(line([[hx - 0.012, hy, hz], [hx - 0.0215, hy, hz - 0.0008], [-0.0405, hy, hz - 0.0070], [-0.0432, hy, hz - 0.0170], [-0.0408, hy, hz - 0.0300], [-0.0370, hy, hz - 0.0395], [ux, hy, 0.0455]], 0.0030, 70, 14), blue, { crease: 60 }));
  add(part(solid(outline([[-0.0450, -0.0255, 0.004], [-0.0148, -0.0255], [-0.0148, -0.0075], [-0.0450, -0.0075, 0.004]]), 0.0340, 0.0356, 0.0003, [disc(0.0050, ux, hy)], 12), sheet));
  add(part(solidYZ(outline([[-0.0255, 0.0342], [-0.0075, 0.0342], [-0.0075, 0.0500, 0.003], [-0.0255, 0.0500, 0.003]]), -0.0164, -0.0148, 0.0003), sheet), capScrew(0.003, zinc, [-0.0163, -0.0125, 0.0445], [-1, 0, 0]));
  add(part(lathe(can(0.0060, 0.0285, 0.0445, 0.0008, 2), 28), black, { pos: [ux, hy, 0] }), part(lathe(can(0.0078, 0.0356, 0.0384, 0.0004, 1), 6), zinc, { pos: [ux, hy, 0] }), part(lathe(can(0.0078, 0.0312, 0.0340, 0.0004, 1), 6), zinc, { pos: [ux, hy, 0] }));
  for (const [z0, z1] of [[0.0443, 0.0462], [0.0268, 0.0287]]) add(part(lathe(can(0.0054, z0, z1, 0.0005, 2), 28), blue, { pos: [ux, hy, 0] }));
  add(part(new THREE.CircleGeometry(0.0031, 20), plain(0x08090b, 0.9), { look: [0, 0, -1], pos: [ux, hy, 0.02675] }));
  [[0xc92a22, 0.0045], [0x1b1c20, 0.0075]].forEach(([c, x]) => add(part(line([[x - 0.006, 0.0130, 0.0300], [x - 0.006, 0.0195, 0.0310], [x - 0.007, 0.0225, 0.0275], [x - 0.007, 0.0205, 0.0215]], 0.0009, 24, 8), plain(c, 0.45), { crease: 60 })));
  return g;
}
