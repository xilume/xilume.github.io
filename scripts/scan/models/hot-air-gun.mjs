/* Hot air gun: a shop-bought gun whose handle was sawn off below the trigger. The cut is closed with a plate, the cable leaves there and runs into the adapter behind the fan.
   Metres, origin on the mount face, +z to the nozzle. The front is -y, the rest of the handle is on +x. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, part, solid, solidXZ, outline, rect, spline, line, canvas, plain, cut, skin, print, band, capScrew, panScrew, printed } from './dispenser.mjs';

export const pose = { how: 'stand', turn: 32, roll: 0 };
const RAD = Math.PI / 180;
export function build(T, M) {
  const g = new THREE.Group(), add = (...m) => g.add(...m);
  const red = skin(0xcf1218, 41, { roughness: 0.36, uneven: 0.03, depth: 0.05 }), black = skin(0x232529, 42, { roughness: 0.62, depth: 0.16, grain: 100 }), hole = plain(0x0a0b0d, 0.9), zinc = plain(0xc9ced4, 0.34, 0.95), dark = plain(0x26282c, 0.5, 0.5), rubber = plain(0x1b1c1f, 0.7);
  add(buildModule(M));
  /* printed adapter, screwed to the back of the gun */
  add(part(lathe([[0, 0.0190], [0.0285, 0.0190], [0.0290, 0.0196], [0.0290, 0.0262], [0.0285, 0.0268], [0, 0.0268]], 72), printed(0x3a3d42, 43, 0.62), { uv: 'round' }));
  for (const a of [250, 312, 200]) add(capScrew(0.0025, zinc, [Math.cos(a * RAD) * 0.0286, Math.sin(a * RAD) * 0.0286, 0.0230], [Math.cos(a * RAD), Math.sin(a * RAD), 0]));
  /* rear cap with the air intake: ribs over a dark core */
  add(part(lathe([[0, 0.0262], [0.0288, 0.0262], [0.0318, 0.0275], [0.0326, 0.0290], [0.0326, 0.0318], [0.0290, 0.0322], [0, 0.0322]], 72), black, { uv: 'round' }), part(lathe(can(0.0286, 0.0315, 0.0520, 0.0002, 1), 48), hole));
  const rib = outline([[0.0278, -0.0011], [0.0324, -0.0009, 0.0004], [0.0324, 0.0009, 0.0004], [0.0278, 0.0011]]);
  for (let k = 0; k < 40; k++) add(part(solid(rib.clone(), 0.0314, 0.0502, 0, [], 2), black, { rot: [0, 0, k * 9] }));
  add(part(lathe([[0.0288, 0.0400], [0.0327, 0.0400], [0.0327, 0.0420], [0.0288, 0.0420], [0.0288, 0.0400]], 64), black, { uv: 'round' }));
  add(part(lathe([[0, 0.0496], [0.0326, 0.0496], [0.0332, 0.0502], [0.0332, 0.0556], [0.0328, 0.0561], [0, 0.0561]], 72), black, { uv: 'round' }));
  /* barrel: two red half shells, their joint runs through the handle */
  const body = [[0, 0.0558], [0.0326, 0.0558], [0.0334, 0.0566], ...spline([[0.0336, 0.0580], [0.0338, 0.0800], [0.0332, 0.1000], [0.0310, 0.1180], [0.0288, 0.1290]], 26), [0.0282, 0.1302], [0, 0.1302]];
  const R = (z) => { for (let i = 1; i < body.length; i++) if (body[i][1] >= z && body[i - 1][1] < z) { const u = (z - body[i - 1][1]) / (body[i][1] - body[i - 1][1]); return body[i - 1][0] + u * (body[i][0] - body[i - 1][0]); } return 0.03; };
  add(part(lathe(body, 88), red, { uv: 'round' }));
  for (const a of [0, 180]) add(part(solidXZ(outline([...Array.from({ length: 16 }, (_, i) => { const z = 0.0572 + i * 0.0048; return [R(z) + 0.00012, z]; }), [0.026, 0.1292], [0.026, 0.0572]]), -0.0003, 0.0003, 0, [], 2), plain(0x5a080b, 0.8), { rot: [0, 0, a] }));
  /* slots for cooling air, bent round the barrel */
  const slot = (a, z, span, h) => add(band(R(z) + 0.0004, z - h / 2, z + h / 2, hole, a, span, R(z + h / 2) + 0.0002 - (R(z + h / 2) - R(z)) * 0.5, 10));
  const lip = (a, z, span, h) => add(band(R(z - h) + 0.0002, z - h * 1.45, z - h / 2, plain(0xf0383c, 0.4), a, span, R(z - h / 2) + 0.0004, 10));
  for (let k = 0; k < 5; k++) for (const a of [-118, 62]) { slot(a - k * 2.2, 0.0900 + k * 0.0062, 40 - k * 2, 0.0027); lip(a - k * 2.2, 0.0900 + k * 0.0062, 40 - k * 2, 0.0027); }
  /* recessed screws of the shell */
  for (const [a, z] of [[-42, 0.0635], [-36, 0.1170], [-150, 0.0635]]) { const n = [Math.cos(a * RAD), Math.sin(a * RAD), 0], r = R(z); add(part(lathe([[0.0022, 0], [0.0040, 0], [0.0040, 0.0007], [0.0036, 0.0011], [0.0026, 0.0011], [0.0022, 0]], 22), red, { look: n, pos: [n[0] * (r - 0.0004), n[1] * (r - 0.0004), z] }), part(new THREE.CircleGeometry(0.0028, 18), hole, { look: n, pos: [n[0] * (r + 0.00025), n[1] * (r + 0.00025), z] }), panScrew(0.0022, zinc, [n[0] * (r - 0.0004), n[1] * (r - 0.0004), z], n, a)); }
  /* what is printed on the shell */
  add(band(0.0339, 0.0600, 0.0840, print(1024, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.font = 'bold 150px Arial'; c.fillText('HOT AIR', 60, 180);
    c.fillRect(66, 250, 600, 9); c.font = 'bold 92px Arial'; c.fillText('I', 70, 392); c.fillText('II', 300, 392); c.lineWidth = 12; c.strokeStyle = '#ffffff'; for (const [x, n] of [[130, 1], [390, 3]]) for (let k = 0; k < n; k++) { const u = x + k * 44; c.beginPath(); c.moveTo(u, 392); c.bezierCurveTo(u - 22, 366, u + 22, 350, u, 324); c.stroke(); }
  }, { clear: true, roughness: 0.4 }), -84, 78, 0.0339));
  /* front collar: heat guard with slots, warning label */
  add(part(lathe([[0.0180, 0.1290], [0.0284, 0.1290], [0.0292, 0.1298], [0.0292, 0.1335], [0.0286, 0.1342], [0.0280, 0.1480], [0.0274, 0.1500], [0.0252, 0.1520], [0.0205, 0.1524], [0.0200, 0.1516], [0.0180, 0.1500]], 80), black, { uv: 'round' }));
  for (let k = 0; k < 20; k++) { const a = k * 18 * RAD; if (Math.abs(((k * 18 + 84 + 180) % 360) - 180) < 24) continue; add(part(new THREE.BoxGeometry(0.0012, 0.0036, 0.0088), hole, { pos: [Math.cos(a) * 0.0280, Math.sin(a) * 0.0280, 0.1414], rot: [0, 0, k * 18] })); }
  add(band(0.0287, 0.1352, 0.1474, print(384, 256, (c, w, h) => {
    c.fillStyle = '#ffc400'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111215'; c.lineWidth = 13; c.lineJoin = 'round'; c.beginPath(); c.moveTo(108, 40); c.lineTo(190, 206); c.lineTo(26, 206); c.closePath(); c.stroke();
    c.lineWidth = 9; for (const x of [84, 108, 132]) { c.beginPath(); c.moveTo(x, 186); c.bezierCurveTo(x - 16, 160, x + 16, 146, x, 118); c.stroke(); }
    c.fillStyle = '#111215'; c.font = 'bold 80px Arial'; c.fillText('HOT', 204, 156);
  }), -84, 38, 0.0281));
  /* steel nozzle: seat, tube with its colours of heat, reducer pushed on and clamped */
  const heat = new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.95, side: THREE.DoubleSide, map: canvas(256, 512, (c, w, h) => { const q = c.createLinearGradient(0, h, 0, 0); for (const [t, k] of [[0, '#d8dbde'], [0.42, '#d6d4cd'], [0.6, '#d0bf92'], [0.74, '#b48d5c'], [0.85, '#86647e'], [0.94, '#566fa3'], [1, '#6c86ae']]) q.addColorStop(t, k); c.fillStyle = q; c.fillRect(0, 0, w, h); c.globalAlpha = 0.05; for (let i = 0; i < 90; i++) { c.fillStyle = i % 2 ? '#fff' : '#222'; c.fillRect(0, (i * 97) % h, w, 1 + i % 3); } }) });
  heat.userData.tile = [0.05, 0.0720];
  const tube = part(lathe([[0.0178, 0], [0.0190, 0.0004], [0.0190, 0.0040], [0.0176, 0.0060], [0.0176, 0.0330], [0.0182, 0.0338], [0.0182, 0.0370], [0.0170, 0.0390], [0.0118, 0.0480], [0.0112, 0.0500], [0.0112, 0.0690], [0.0118, 0.0700], [0.0113, 0.0705], [0.0106, 0.0700], [0.0106, 0.0490], [0.0100, 0.0380], [0.0100, 0.0200]], 72), heat, { uv: 'round' });
  tube.position.z = 0.1490; add(tube);
  /* inside the mouth: the wall burnt dark, the mica star of the heater and its wire */
  add(part(lathe([[0, 0.1700], [0.0108, 0.1700], [0.0108, 0.2020], [0, 0.2020]], 32), hole));
  add(part(lathe([[0.01045, 0.2010], [0.01045, 0.2189]], 48), new THREE.MeshStandardMaterial({ color: 0x4a443e, roughness: 0.55, metalness: 0.7, side: THREE.DoubleSide })));
  for (let k = 0; k < 3; k++) add(part(new THREE.BoxGeometry(0.0204, 0.0010, 0.0090), plain(0xcfc6b2, 0.8), { pos: [0, 0, 0.2085], rot: [0, 0, k * 60 + 10] }));
  for (const [r, z] of [[0.0086, 0.2075], [0.0062, 0.2095], [0.0038, 0.2075]]) add(part(new THREE.TorusGeometry(r, 0.00045, 6, 40), plain(0x8a7460, 0.5, 0.8), { pos: [0, 0, z], crease: 60 }));
  add(part(lathe([[0.0176, 0.1716], [0.0190, 0.1716], [0.0190, 0.1772], [0.0176, 0.1772], [0.0176, 0.1716]], 64), zinc), part(solid(rect(0.0090, 0.0052, 0.0008), -0.0036, 0.0036, 0.0004), zinc, { rot: [0, 90, 0], pos: [0.0010, -0.0212, 0.1744] }), capScrew(0.003, dark, [-0.0024, -0.0212, 0.1744], [-1, 0, 0]));
  /* what is left of the handle, leaning back: red root with the old trigger, rubber skin with ribs, cut and closed with a plate */
  const st = new THREE.Group(), oval = (a, b, x = 0) => outline([[x - a, -b, b * 0.95], [x + a, -b, b * 0.95], [x + a, b, b * 0.95], [x - a, b, b * 0.95]]);
  st.add(part(solid(oval(0.0212, 0.0176), 0.0180, 0.0470, 0.0012, [], 12, 3), red), part(solid(oval(0.0196, 0.0166), 0.0455, 0.0640, 0.0016, [], 12, 3), black));
  for (let k = 0; k < 3; k++) st.add(part(solid(oval(0.0201, 0.0171), 0.0496 + k * 0.0048, 0.0524 + k * 0.0048, 0.0008, [], 10, 2), black));
  st.add(part(solid(oval(0.0206, 0.0176), 0.0626, 0.0658, 0.0006, [], 12), cut(0xc4c9ce, 44, { roughness: 0.4 })));
  for (const x of [-0.0138, 0.0138]) st.add(capScrew(0.003, dark, [x, 0, 0.0656]));
  st.add(part(solid(rect(0.0100, 0.0128, 0.0030), 0.0295, 0.0495, 0.0016, [], 8, 3), plain(0x111215, 0.45), { pos: [-0.0172, 0, 0], rot: [0, -5, 0] }), part(solid(rect(0.0070, 0.0150, 0.0030), 0.0270, 0.0520, 0.0008, [], 8), red, { pos: [-0.0166, 0, 0] }));
  st.add(part(lathe(can(0.0060, 0.0654, 0.0695, 0.0005), 6), rubber), part(lathe([[0, 0.0690], [0.0056, 0.0690], [0.0056, 0.0735], [0.0040, 0.0775], [0, 0.0775]], 24), rubber));
  const lean = 101 * RAD; st.rotation.y = lean; st.position.z = 0.0940; add(st);
  const ex = Math.sin(lean) * 0.075, ez = 0.0940 + Math.cos(lean) * 0.075;
  add(part(line([[ex - 0.004, 0, ez + 0.0008], [ex + 0.0055, -0.0004, ez - 0.0018], [ex + 0.0110, -0.0018, ez - 0.0100], [ex + 0.0105, -0.0040, ez - 0.0250], [ex + 0.0030, -0.0072, 0.0370], [0.0590, -0.0100, 0.0268], [0.0450, -0.0118, 0.0234], [0.0340, -0.0112, 0.0229], [0.0250, -0.0095, 0.0229]], 0.0027, 90, 14), rubber, { crease: 60 }));
  add(part(lathe(can(0.0050, 0, 0.0065, 0.0008), 20), rubber, { look: [0.98, -0.2, 0], pos: [0.0262, -0.0100, 0.0229] }));
  return g;
}
