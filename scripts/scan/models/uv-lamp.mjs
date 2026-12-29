/* UV lamp for curing glue and resin: a square finned head of milled aluminium with a violet lens over four rows of diodes. A 50 mm fan behind it blows through the fins.
   Metres, origin on the mount face, +z to the lens. The front is -y. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, part, solid, outline, rect, disc, line, plain, cut, skin, print, capScrew, sticker } from './dispenser.mjs';

export const pose = { how: 'stand', turn: 14, roll: 0 };
const RAD = Math.PI / 180;
export function build(T, M) {
  const g = new THREE.Group(), add = (...m) => g.add(...m);
  const alu = cut(0xd3d7dc, 51, { roughness: 0.3 }), frame = skin(0x1f2125, 52, { roughness: 0.5 }), zinc = plain(0xc9ced4, 0.34, 0.95), dark = plain(0x232529, 0.45, 0.6), violet = skin(0x6a35c9, 53, { roughness: 0.32, metalness: 0.4, depth: 0.02 });
  add(buildModule(M));
  /* foot and four posts: the fan draws its air in between them */
  add(part(solid(disc(0.0290), 0.0195, 0.0235, 0.0007, [], 56), violet));
  const at = [[-0.0200, -0.0200], [0.0200, -0.0200], [0.0200, 0.0200], [-0.0200, 0.0200]];
  for (const p of at) add(part(lathe(can(0.0034, 0.0234, 0.0350, 0.0005, 2), 20), zinc, { pos: [p[0], p[1], 0] }));
  /* fan: frame, hub, blades, struts */
  const F0 = 0.0348, F1 = 0.0498, S = 0.0500;
  add(part(solid(rect(S, S, 0.0040), F0, F0 + 0.0034, 0.0004, [disc(0.0234), ...at.map((p) => disc(0.0020, p[0], p[1]))], 24), frame), part(solid(rect(S, S, 0.0040), F1 - 0.0034, F1, 0.0004, [disc(0.0234)], 24), frame));
  add(part(lathe([[0.0232, F0 + 0.001], [0.0246, F0 + 0.001], [0.0246, F1 - 0.001], [0.0232, F1 - 0.001], [0.0232, F0 + 0.001]], 64), frame));
  for (const p of at) add(part(lathe(can(0.0036, F0 + 0.002, F1 - 0.002, 0.0002, 1), 16), frame, { pos: [p[0], p[1], 0] }));
  add(part(lathe(can(0.0110, F0 + 0.0014, F1 - 0.0012, 0.0010), 36), frame));
  for (let k = 0; k < 7; k++) { const b = new THREE.BoxGeometry(0.0125, 0.0100, 0.0009, 6, 4, 1), q = b.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i) + 0.0168, y = q.getY(i), t = 0.62 - (x - 0.0105) * 14; q.setXYZ(i, x, y * Math.cos(t), q.getZ(i) + y * Math.sin(t) + F0 + 0.0074); } add(part(b, frame, { rot: [0, 0, k * 360 / 7] })); }
  for (const a of [40, 140, 260]) add(part(solid(outline([[0.009, -0.0012], [0.0240, -0.0012], [0.0240, 0.0012], [0.009, 0.0012]]), F0, F0 + 0.0020, 0.0003), frame, { rot: [0, 0, a] }));
  /* head: a block with slots milled all round for the air, darker inside than on the faces */
  const H0 = F1 + 0.0002, HF = H0 + 0.0250, H1 = HF + 0.0110, W = 0.0560, n = 12, pitch = (W - 0.0052) / n, deep = 0.0075, shade = plain(0x5a5f67, 0.5, 0.8);
  add(part(new THREE.BoxGeometry(W - 2 * deep, W - 2 * deep, 0.0252), plain(0x2c2f34, 0.7, 0.5), { pos: [0, 0, H0 + 0.0126] }));
  for (let q = 0; q < 4; q++) for (let k = 0; k <= n; k++) {
    const x = (k - n / 2) * pitch, end = k === 0 || k === n, w = end ? 0.0044 : 0.0021, at = [x, -W / 2, H0 + 0.0126], side = new THREE.Group();
    side.add(part(new THREE.BoxGeometry(w - 0.0002, deep, 0.0250), shade, { pos: [at[0], at[1] + deep / 2 + 0.0003, at[2]] }));
    if (!end) side.add(part(solid(rect(w, 0.0007, 0), H0, HF + 0.0006, 0.0002, [], 2, 1), alu, { pos: [x, -W / 2 + 0.00035, 0] }));
    else if (k === 0) side.add(part(solid(rect(0.0048, 0.0048, 0.0010), H0, HF + 0.0006, 0.0003, [], 6), alu, { pos: [x, -W / 2 + 0.0024, 0] }));
    side.rotation.z = q * Math.PI / 2; add(side);
  }
  add(part(solid(rect(W, W, 0.0030), HF, H1, 0.0009, [], 10, 3), alu));
  /* frame of the lens with its screws, seal, diodes on a white board, violet glass */
  const B = 0.0498;
  add(part(solid(rect(B, B, 0.0060), H1 - 0.0004, H1 + 0.0046, 0.0008, [disc(0.0192)], 40, 3), violet));
  for (const p of at) add(capScrew(0.0030, zinc, [p[0] * 1.0, p[1] * 1.0, H1 + 0.0044]));
  add(part(lathe([[0.0180, H1 + 0.001], [0.0193, H1 + 0.001], [0.0193, H1 + 0.0050], [0.0188, H1 + 0.0054], [0.0180, H1 + 0.0054], [0.0180, H1 + 0.001]], 60), plain(0x17181b, 0.7)));
  /* sixteen small diodes on a white board at the bottom of a polished funnel; they are lit */
  add(part(new THREE.CircleGeometry(0.0152, 48), plain(0xf1f0ea, 0.6), { pos: [0, 0, H1 + 0.0008] }));
  add(part(lathe([[0.0150, H1 + 0.0008], [0.0182, H1 + 0.0040], [0.0186, H1 + 0.0040], [0.0186, H1 + 0.0008], [0.0150, H1 + 0.0008]], 60), plain(0xe9ecf1, 0.1, 1)));
  const tile = plain(0xe9e2cf, 0.5), lit = new THREE.MeshStandardMaterial({ color: 0x2b0f66, emissive: 0x9a4dff, emissiveIntensity: 1, roughness: 0.3 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = (i - 1.5) * 0.0058, y = (j - 1.5) * 0.0058; add(part(new THREE.BoxGeometry(0.0035, 0.0035, 0.0008), tile, { pos: [x, y, H1 + 0.0012] }), part(new THREE.BoxGeometry(0.0017, 0.0017, 0.0003), lit, { pos: [x, y, H1 + 0.00175] })); }
  for (const [x, y] of [[-0.0128, 0.004], [-0.0128, -0.004]]) add(part(new THREE.BoxGeometry(0.0022, 0.0030, 0.0005), plain(0xd9a93e, 0.35, 1), { pos: [x, y, H1 + 0.0011] }));
  /* the lens: a low dome of violet glass */
  const dome = [], open = 34, rr = 0.0181 / Math.sin(open * RAD); for (let k = 0; k <= 12; k++) { const a = k / 12 * open * RAD; dome.push([rr * Math.sin(a), H1 + 0.0044 + rr * (Math.cos(a) - Math.cos(open * RAD))]); }
  dome.push([0.0181, H1 + 0.0036]);
  add(part(lathe(dome, 60), new THREE.MeshStandardMaterial({ color: 0x8b4dff, roughness: 0.04, transparent: true, opacity: 0.42, depthWrite: false }), { crease: 60 }));
  /* warning on the front of the head */
  add(sticker(0.0330, 0.0088, print(768, 205, (c, w, h) => {
    c.fillStyle = '#ffc400'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111215'; c.fillStyle = '#111215'; c.lineWidth = 13; c.lineJoin = 'round'; c.beginPath(); c.moveTo(112, 26); c.lineTo(202, 178); c.lineTo(22, 178); c.closePath(); c.stroke();
    c.beginPath(); c.arc(112, 134, 15, 0, 7); c.fill(); c.lineWidth = 7; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; c.beginPath(); c.moveTo(112 + Math.cos(a) * 21, 134 + Math.sin(a) * 21); c.lineTo(112 + Math.cos(a) * 31, 134 + Math.sin(a) * 31); c.stroke(); }
    c.font = 'bold 124px Arial'; c.fillText('UV', 236, 150); c.font = 'bold 66px Arial'; c.fillText('385 nm', 446, 92); c.font = '56px Arial'; c.fillText('24 V  1.5 A', 446, 162);
  }), { rot: [90, 0, 0], pos: [0, -W / 2 - 0.0001, (HF + H1) / 2 + 0.0001] }));
  /* two leads of the fan and the lamp cable, tied to a post */
  const mantle = plain(0x2a2c31, 0.55);
  add(part(line([[-0.0230, -0.0050, F0 + 0.0030], [-0.0275, -0.0052, F0 + 0.0024], [-0.0300, -0.0060, F0 - 0.0035], [-0.0260, -0.0068, 0.0262], [-0.0200, -0.0070, 0.0248], [-0.0160, -0.0070, 0.0225]], 0.0008, 40, 8), plain(0xc92a22, 0.45), { crease: 60 }), part(line([[-0.0230, -0.0072, F0 + 0.0030], [-0.0285, -0.0076, F0 + 0.0024], [-0.0312, -0.0084, F0 - 0.0040], [-0.0266, -0.0090, 0.0258], [-0.0200, -0.0092, 0.0248], [-0.0160, -0.0092, 0.0225]], 0.0008, 40, 8), plain(0x15161a, 0.45), { crease: 60 }));
  add(part(lathe(can(0.0042, 0, 0.0050, 0.0008), 20), dark, { look: [1, 0, 0], pos: [W / 2 - 0.0004, -0.0130, (HF + H1) / 2] }));
  add(part(line([[W / 2 + 0.002, -0.0130, (HF + H1) / 2], [W / 2 + 0.0060, -0.0130, (HF + H1) / 2 - 0.0012], [W / 2 + 0.0078, -0.0131, (HF + H1) / 2 - 0.0070], [W / 2 + 0.0074, -0.0133, 0.0600], [W / 2 + 0.0062, -0.0135, 0.0440], [W / 2 + 0.0030, -0.0136, 0.0330], [W / 2 - 0.0040, -0.0132, 0.0280], [W / 2 - 0.0105, -0.0120, 0.0266], [W / 2 - 0.0138, -0.0112, 0.0236]], 0.0019, 70, 12), mantle, { crease: 60 }));
  add(part(lathe([[0.0022, 0.0232], [0.0040, 0.0232], [0.0040, 0.0252], [0.0022, 0.0252], [0.0022, 0.0232]], 20), dark, { pos: [W / 2 - 0.0135, -0.0112, 0] }));
  return g;
}
