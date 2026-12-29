/* Sealant gun: a small cartridge in a cradle of bent sheet steel, powder-coated red. Behind it an electric actuator: a geared motor lies beside the
   guide tube, a cast gear case joins the two, and a screw inside the tube pushes a steel rod out. The rod's plate presses on the piston of the cartridge.
   The tube is as long as the travel of the piston, so the rod never has to go back past the mount.
   Metres, origin on the mount face, +z to the nozzle. It lies on the sheet: +y is up, -x is the side towards the viewer. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, part, solid, outline, disc, arc, line, canvas, plain, cut, skin, print, band, capScrew, tie } from './dispenser.mjs';

export const pose = { how: 'lie', turn: 12, roll: 13 };
export function build(T, M) {
  const g = new THREE.Group(), add = (...m) => g.add(...m);
  const red = skin(0xd3161c, 11, { roughness: 0.34, depth: 0.1 }), alu = cut(0xc4c9cf, 5, { roughness: 0.4 }), steel = cut(0xd0d4d9, 6, { roughness: 0.28 }), zinc = plain(0xc9ced4, 0.34, 0.95), dark = plain(0x25272b, 0.5, 0.5), black = skin(0x222428, 12, { roughness: 0.6 }), white = plain(0xf3f3ef, 0.4);
  const cast = skin(0xb7bcc4, 14, { roughness: 0.46, metalness: 0.78, uneven: 0.05, depth: 0.1, grain: 60 });
  add(buildModule(M));
  add(part(lathe(can(0.0225, 0.0190, 0.0245, 0.0006), 48), dark));
  /* gear case: two cast halves with a seal between them. Below sits the screw of the actuator, above the motor */
  const MY = 0.0375, G0 = 0.0238, G1 = 0.0500;
  const shell = (d) => outline([[-0.0245 + d, -0.0250 + d, 0.011], [0.0245 - d, -0.0250 + d, 0.011], [0.0190 - d, 0.0570 - d, 0.017], [-0.0190 + d, 0.0570 - d, 0.017]]);
  add(part(solid(shell(0), G0, 0.0362, 0.0016, [], 16, 3), cast), part(solid(shell(0), 0.0366, G1, 0.0016, [], 16, 3), cast), part(solid(shell(0.0011), 0.0350, 0.0378, 0, [], 16), dark));
  for (const x of [-0.0160, 0.0160]) add(capScrew(0.003, dark, [x, 0.0290, G1 - 0.0002]));
  /* motor with its gear head, parallel to the tube */
  const mo = new THREE.Group();
  mo.add(part(lathe(can(0.0150, G1 - 0.0002, G1 + 0.0032, 0.0006, 2), 48), zinc), part(lathe(can(0.0138, G1 + 0.0030, 0.0690, 0.0006, 2), 48), steel, { uv: 'round' }), part(lathe(can(0.0141, 0.0688, 0.0708, 0.0004, 2), 48), dark));
  mo.add(part(lathe(can(0.0138, 0.0706, 0.1080, 0.0010), 48), black, { uv: 'round' }), part(lathe(can(0.0131, 0.1078, 0.1136, 0.0012), 48), plain(0x34373d, 0.6)));
  mo.add(band(0.01392, 0.0755, 0.1035, print(512, 560, (c, W, H) => {
    c.save(); c.translate(0, H); c.rotate(-Math.PI / 2);                       /* the words run along the motor */
    c.fillStyle = '#eceef0'; c.fillRect(0, 0, H, W); c.fillStyle = '#c8171d'; c.fillRect(0, 0, H, 46);
    c.fillStyle = '#14161a'; c.font = 'bold 96px Arial'; c.fillText('24 V DC', 34, 170); c.font = '62px Arial'; c.fillText('46 rpm   i = 139', 36, 264); c.fillText('6 N m', 36, 344);
    for (let i = 0; i < 40; i++) c.fillRect(36 + i * 9, 392, [3, 6, 2, 5][(i * 7 + (i >> 2)) % 4], 70);
    c.restore();
  }), 152, 104));
  for (const s of [-1, 1]) mo.add(part(lathe(can(0.0016, 0.1130, 0.1158, 0.0003, 1), 12), plain(0xd9a441, 0.3, 1), { pos: [s * 0.0048, 0.0052, 0] }));
  mo.position.y = MY; add(mo);
  /* its two leads run back along the motor into the gear case */
  [0xc92a22, 0x1b1c20].forEach((c, i) => { const s = i ? 1 : -1; add(part(line([[s * 0.0048, MY + 0.0052, 0.1150], [s * 0.0046, MY + 0.0085, 0.1190], [s * 0.0030, MY + 0.0142, 0.1165], [s * 0.0014, MY + 0.0150, 0.1060], [s * 0.0012, MY + 0.0150, 0.0760], [s * 0.0012, MY + 0.0160, 0.0580], [s * 0.0012, 0.0592, 0.0500], [s * 0.0012, 0.0606, 0.0440], [s * 0.0012, 0.0594, 0.0406], [s * 0.0012, 0.0560, 0.0400]], 0.0010, 60, 8), plain(c, 0.45), { crease: 60 })); });
  add(part(lathe(can(0.0046, -0.0005, 0.0030, 0.0008, 2), 22), black, { look: [0, 1, 0], pos: [0, 0.0565, 0.0400] }), tie(0.0152, plain(0x17181b, 0.6), [0, MY + 0.0008, 0.0900], [0, 0, 1], 60));
  /* back plate of the cradle, bolted to the gear case */
  const L0 = 0.0528;
  add(part(solid(outline([[-0.0275, -0.0275, 0.010], [0.0275, -0.0275, 0.010], [0.0275, 0.0205, 0.008], [-0.0275, 0.0205, 0.008]]), G1 + 0.0002, L0, 0.0004, [disc(0.0130)], 14), red));
  for (const p of [[-0.0195, -0.0195], [0.0195, -0.0195], [-0.0195, 0.0125], [0.0195, 0.0125]]) add(capScrew(0.004, zinc, [p[0], p[1], L0 - 0.0002], [0, 0, 1], zinc));
  /* guide tube, its front bearing, the rod and the plate that presses on the piston */
  const D = 0.012;
  add(part(lathe(can(0.0168, L0 - 0.0004, L0 + 0.0036, 0.0008, 2), 48), zinc), part(lathe(can(0.0128, L0, 0.1425, 0.0006, 2), 48), alu, { uv: 'round' }));
  add(part(lathe(can(0.0146, 0.1400, 0.1492, 0.0012, 3), 48), black, { uv: 'round' }), part(lathe(can(0.0082, 0.1485, 0.1640, 0.0004, 2), 36), steel, { uv: 'round' }));
  add(part(lathe([[0, 0.1490 + D], [0.0090, 0.1490 + D], [0.0090, 0.1530 + D], [0.0195, 0.1540 + D], [0.0212, 0.1552 + D], [0.0212, 0.1575 + D], [0, 0.1575 + D]], 44), zinc));
  /* cradle: a half pipe with a rolled rim, long holes in the part round the tube */
  const L1 = 0.2670 + D, R = 0.0252, half = 92;
  const skinned = (a0, a1, z0, z1) => add(part(solid(arc(R, R + 0.0013, a0, a1), z0, z1, 0.0002, [], 26, 1), red, { uv: 'round' }));
  skinned(-90 - half, -90 + half, 0.1380, L1); skinned(-90 - half, -90 + half, L0 - 0.0004, 0.0680);
  for (const [a0, a1] of [[-182, -156], [-120, -60], [-24, 2]]) skinned(a0, a1, 0.0675, 0.1385);
  for (const s of [-1, 1]) add(part(solid(disc(0.0017), L0 + 0.001, L1, 0.0003, [], 8, 1), red, { pos: [s * (R + 0.0008), 0.0013, 0] }));
  /* front plate with the slot the nozzle drops into. It is as large as the mount, so the gun lies level */
  const F = new THREE.Shape(), w = 0.0122; F.absarc(0, 0, 0.0298, (90 + 25) * Math.PI / 180, (90 - 25 + 360) * Math.PI / 180, false); F.lineTo(w, 0.0205); F.lineTo(w, 0); F.absarc(0, 0, w, 0, -Math.PI, true); F.lineTo(-w, 0.0205); F.closePath();
  add(part(solid(F, L1 - 0.0005, L1 + 0.0024, 0.0004, [], 24), red));
  /* a scale for what is left */
  const scale = canvas(1024, 112, (c, W, H) => { c.fillStyle = '#f4f4f1'; c.fillRect(0, 0, W, H); c.fillStyle = '#15161a'; c.font = 'bold 44px Arial'; for (let i = 0; i <= 20; i++) c.fillRect(26 + i * 46, 0, 5, i % 2 ? 24 : 44); for (let i = 0; i <= 8; i += 2) c.fillText(String(i * 10), (i ? 4 : 18) + i * 92, 94); c.fillText('mm', 930, 94); });
  { const a0 = 187 * Math.PI / 180, a1 = 209 * Math.PI / 180, r = R + 0.0015, pos = [], uv = [], idx = [], N = 6;
    for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; pos.push(r * Math.cos(a), r * Math.sin(a), 0.1420 + D, r * Math.cos(a), r * Math.sin(a), 0.2590 + D); uv.push(0, 1 - i / N, 1, 1 - i / N); if (i < N) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx);
    add(part(b, new THREE.MeshStandardMaterial({ map: scale, roughness: 0.5 }), { uv: 'keep', crease: 60 })); }
  /* the cartridge: open at the back, its own piston inside, label, shoulder and thread */
  const C = 0.0238, c0 = 0.1420 + D, c1 = 0.2600 + D;
  add(part(lathe([[C - 0.0013, 0.1630 + D], [C - 0.0013, c0 + 0.0003], [C - 0.0009, c0], [C - 0.0002, c0], [C, c0 + 0.0003], [C, c1], [C - 0.0004, c1 + 0.0010], [C - 0.0030, c1 + 0.0028], [0.0120, c1 + 0.0062], [0.0098, c1 + 0.0070], [0.0098, c1 + 0.0150], [0, c1 + 0.0150]], 72), white));
  add(part(lathe([[0, 0.1578 + D], [C - 0.0014, 0.1578 + D], [C - 0.0014, 0.1630 + D], [0, 0.1630 + D]], 40), plain(0x2f6fb8, 0.5)));
  add(band(C + 0.00012, 0.1530 + D, 0.2530 + D, print(1536, 1024, (c, W, H) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(0, H); c.rotate(-Math.PI / 2);                       /* the words run along the cartridge */
    c.fillStyle = '#17324f'; c.fillRect(0, 0, 640, W); c.fillStyle = '#19a3c4'; c.fillRect(640, 0, 34, W);
    for (const y0 of [930, 162]) {
      c.fillStyle = '#ffffff'; c.font = 'bold 124px Arial'; c.fillText('SEALANT', 40, y0 - 60); c.font = '56px Arial'; c.fillText('hybrid polymer', 44, y0 + 12); c.fillText('white', 44, y0 + 74);
      c.fillStyle = '#17324f'; c.font = 'bold 84px Arial'; c.fillText('160 ml', 706, y0 - 66); c.font = '40px Arial'; c.fillText('+5 ... +35 °C', 710, y0 - 4); c.fillText('EXP 08 / 28', 710, y0 + 48);
      for (let i = 0; i < 34; i++) c.fillRect(710 + i * 7, y0 + 70, [3, 5, 2, 4][(i * 7 + (i >> 2)) % 4], 58);
    }
    c.restore();
  }, { roughness: 0.38 }), 90, 359.9, C + 0.00012, 72));
  add(part(lathe([[0.0235, c0 - 0.0002], [C + 0.0008, c0 - 0.0002], [C + 0.0010, c0 + 0.0004], [C + 0.0010, c0 + 0.0024], [C + 0.0007, c0 + 0.0030], [0.0235, c0 + 0.0030], [0.0235, c0 - 0.0002]], 64), white));
  /* nozzle, shortened and cut at an angle for a wide bead, with a little sealant at its mouth */
  const tone = plain(0xe3dfcb, 0.4), n0 = c1 + 0.0120, tip = n0 + 0.0680, nz = lathe([[0, n0], [0.0122, n0], [0.0126, n0 + 0.0006], [0.0126, n0 + 0.0092], [0.0120, n0 + 0.0100], [0.0098, n0 + 0.0106], [0.0090, n0 + 0.0150], [0.0074, n0 + 0.0380], [0.0050, tip - 0.0060], [0.0047, tip - 0.0010], [0.0034, tip - 0.0010], [0, tip - 0.0060]], 40), q = nz.attributes.position;
  for (let i = 0; i < q.count; i++) if (q.getZ(i) > tip - 0.0062) q.setZ(i, q.getZ(i) - q.getY(i) * 1.0);
  add(part(nz, tone));
  for (let k = 0; k < 18; k++) { const a = k * 20 * Math.PI / 180; add(part(new THREE.BoxGeometry(0.0010, 0.0013, 0.0084), tone, { pos: [Math.cos(a) * 0.0126, Math.sin(a) * 0.0126, n0 + 0.0048], rot: [0, 0, k * 20] })); }
  const drop = new THREE.SphereGeometry(0.0037, 18, 14); drop.scale(1, 1, 1.15); add(part(drop, white, { pos: [0, 0.0002, tip - 0.0024] }));
  return g;
}
