/* Nut runner: a cordless impact wrench, converted. The handle is sawn off and its stump closed with a printed plate;
   motor, gearbox and square drive are the original ones, with a black hexagon socket on the drive. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, V3, PI, flow, mesh, coated, printed, plain, print, wrapped, plate, poly, front, loft, wire, aim, screw, gland, box } from './gripper.mjs';

export const pose = { how: 'stand', turn: 26 };

/* ring round the axis: half widths a and b, squareness p (2 round, more is squarer) */
const ring = (a, b, z, p = 2.4, n = 72, cx = 0) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * PI, c = Math.cos(t), s = Math.sin(t), k = (Math.abs(c) ** p + Math.abs(s) ** p) ** (-1 / p); return V3(cx + c * k * a, s * k * b, z); });

export function build(_, M) {
  const g = new THREE.Group(), put = (...a) => g.add(mesh(...a));
  const yellow = coated(0xf5b500, { roughness: 0.42, grain: 70, deep: 0.35, uneven: 0.06, marks: 20 }), black = coated(0x1e2023, { roughness: 0.62, grain: 60, deep: 0.6, marks: 10 }), soft = coated(0x141517, { roughness: 0.88, grain: 90, deep: 0.8, tile: 0.02 });
  const cast = coated(0x9a9fa5, { roughness: 0.5, metalness: 0.7, grain: 60, deep: 0.5, marks: 20 }), phosphate = coated(0x2a2b2d, { roughness: 0.42, metalness: 0.75, grain: 70, deep: 0.35, marks: 50, uneven: 0.2 }), dark = plain(0x08090a, 0.8), zinc = plain(0xc9ccd0, 0.3, 0.9), steel = plain(0xb9bec4, 0.28, 0.95), print1 = printed(0x2b2e33, { seed: 12 });
  g.add(buildModule(M));

  /* printed seat that takes the rear cap, screwed to the module */
  put(loft([ring(0.0275, 0.0275, 0.0195, 2), ring(0.0282, 0.0282, 0.0200, 2), ring(0.0288, 0.0286, 0.0260, 2.05), ring(0.0328, 0.0312, 0.0345, 2.3), ring(0.0334, 0.0318, 0.0352, 2.3), ring(0.0334, 0.0318, 0.0410, 2.3), ring(0.0328, 0.0312, 0.0416, 2.3)]), print1);
  for (const a of [0.7, 2.44, 3.84, 5.58]) g.add(aim(screw(0.0023, 0.0018, zinc, dark), [Math.cos(a) * 0.0322, Math.sin(a) * 0.0308, 0.0380], [Math.cos(a), Math.sin(a), 0]));

  /* motor housing: rear cap black with air slots, shell yellow */
  put(loft([ring(0.0318, 0.0302, 0.0410), ring(0.0322, 0.0306, 0.0420), ring(0.0334, 0.0318, 0.0560), ring(0.0336, 0.0320, 0.0575)]), black);
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { const x = (k - 3) * 0.0054; put(box(0.0026, 0.0030, 0.0440, 0.0535, 0.0012, 0.0003), dark, { pos: [x, s * (0.0301 - Math.abs(k - 3) ** 2 * 0.00028), 0] }); }
  put(loft([ring(0.0328, 0.0312, 0.0572), ring(0.0340, 0.0324, 0.0580), ring(0.0344, 0.0328, 0.0640), ring(0.0345, 0.0329, 0.0900), ring(0.0342, 0.0326, 0.1060, 2.35), ring(0.0334, 0.0320, 0.1120, 2.3), ring(0.0322, 0.0310, 0.1140, 2.25)]), yellow, { deg: 40 });
  /* seam of the two half shells */
  for (const s of [-1, 1]) put(box(0.0006, 0.0005, 0.0580, 0.1125, 0.0002, 0.0001), dark, { pos: [s * 0.03425, 0, 0] });
  /* screws that hold the half shells, sunk in */
  for (const s of [-1, 1]) for (const [x, z] of [[-0.0185, 0.0650], [0.0185, 0.0650], [0.0185, 0.1050], [-0.0185, 0.1050]]) { const y = 0.0294, tilt = V3(x * 14, s, 0).toArray(); g.add(aim(mesh(lathe([[0.0022, -0.001], [0.0038, -0.001], [0.0038, 0.0009], [0.0031, 0.0013], [0.0022, 0.0009]], 20), black), [x, s * y, z], tilt), aim(screw(0.0025, 0.0009, zinc, dark), [x, s * y, z], tilt)); }
  /* label on the flat side */
  const label = print(580, 400, (c, w, h) => {
    c.fillStyle = '#17191b'; c.beginPath(); c.roundRect(0, 0, w, h, 40); c.fill();
    c.strokeStyle = '#f5b500'; c.lineWidth = 7; c.beginPath(); c.roundRect(18, 18, w - 36, h - 36, 28); c.stroke();
    c.save(); c.translate(138, 200); c.strokeStyle = '#fff'; c.lineWidth = 17; c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(78 * Math.cos(k * PI / 3), 78 * Math.sin(k * PI / 3)); c.closePath(); c.stroke(); c.lineWidth = 11; c.beginPath(); c.arc(0, 0, 38, 0, 7); c.stroke(); c.restore();
    c.fillStyle = '#fff'; c.font = '700 112px Arial'; c.fillText('24 V', 258, 188); c.font = '600 72px Arial'; c.fillStyle = '#f5b500'; c.fillText('1/2 in', 262, 300);
  }, { clear: true, roughness: 0.4 });
  for (const s of [-1, 1]) {          /* bent to the housing */
    const l = new THREE.PlaneGeometry(0.0290, 0.0200, 16, 1).rotateX(PI / 2).translate(0, 0, 0.0850), q = l.attributes.position;
    for (let i = 0; i < q.count; i++) q.setY(i, -0.03305 * (1 - (Math.abs(q.getX(i)) / 0.0346) ** 2.4) ** (1 / 2.4));
    g.add(mesh(l, label, { keep: true, rot: [0, 0, s > 0 ? PI : 0] }));
  }

  /* rubber bumper, then the gear case, cast aluminium */
  put(loft([ring(0.0322, 0.0312, 0.1125, 2.2), ring(0.0340, 0.0328, 0.1135, 2.2), ring(0.0345, 0.0334, 0.1160, 2.15), ring(0.0343, 0.0333, 0.1195, 2.1), ring(0.0330, 0.0325, 0.1212, 2.05), ring(0.0310, 0.0305, 0.1216, 2)]), soft, { deg: 40 });
  put(lathe([[0, 0.119], [0.0312, 0.119], [0.0312, 0.1240], ...flow([[0.0311, 0.1245], [0.0304, 0.1330], [0.0280, 0.1430], [0.0240, 0.1505], [0.0192, 0.1575]], 16), [0.0180, 0.1588], [0.0180, 0.1648], [0.0172, 0.1658], [0, 0.1658]], 76), cast);
  for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; put(lathe(can(0.0050, 0.1200, 0.1300, 0.0015), 20), cast, { pos: [Math.cos(a) * 0.0292, Math.sin(a) * 0.0292, 0] }); const s = screw(0.0029, 0.0022, zinc, dark); s.position.set(Math.cos(a) * 0.0296, Math.sin(a) * 0.0296, 0.1294); g.add(s); }
  for (let k = 0; k < 8; k++) { const f = flow([[0.0304, 0.1310], [0.0299, 0.1350], [0.0280, 0.1430], [0.0242, 0.1500], [0.0206, 0.1553]], 12), m = mesh(front(poly([...f.map((p, i) => [p[0] + 0.0013 * Math.sin(i / 12 * PI) ** 0.5, p[1]]), ...f.map((p) => [p[0] - 0.002, p[1]]).reverse()]), -0.0010, 0.0010, 0.0003, 2, 1), cast); m.rotation.z = PI / 8 + k * PI / 4; g.add(m); }
  put(lathe(can(0.0150, 0.1655, 0.1682, 0.0006, 2), 48), soft);
  put(lathe(can(0.0104, 0.1680, 0.1762, 0.0005, 2), 40), steel);          /* the anvil shows between the nose and the socket */

  /* square drive and the socket: 24 mm hexagon */
  put(box(0.0127, 0.0127, 0.1700, 0.1840, 0.0012, 0.0006), steel);
  const out = 0.0188, s0 = 0.1762, s1 = 0.2160, body = new THREE.Shape().absarc(0, 0, out, 0, PI * 2, false), hex = new THREE.Path(), q = 0.0122 / Math.cos(PI / 6);
  put(lathe([[0, s0], [0.0140, s0], [0.0146, s0 + 0.0006], [0.0146, s0 + 0.0110], [0.0151, s0 + 0.0140], [out, s0 + 0.0170], [out, s0 + 0.0200], [0, s0 + 0.0200]], 56), phosphate);
  for (let k = 0; k < 6; k++) { const a = -k * PI / 3; if (k) hex.lineTo(q * Math.cos(a), q * Math.sin(a)); else hex.moveTo(q, 0); } hex.closePath(); body.holes.push(hex);
  put(plate(body, s0 + 0.0190, s1, 0.0010, 28, 3), phosphate);
  put(new THREE.CircleGeometry(0.0150, 6), dark, { pos: [0, 0, s0 + 0.0202] });
  /* the end face is worn bright, so the hexagon can be read from far */
  const rim = new THREE.Shape().absarc(0, 0, out - 0.0011, 0, PI * 2, false), rh = new THREE.Path(); for (let k = 0; k < 6; k++) { const a = -k * PI / 3, e = q + 0.0002; if (k) rh.lineTo(e * Math.cos(a), e * Math.sin(a)); else rh.moveTo(e, 0); } rh.closePath(); rim.holes.push(rh);
  put(plate(rim, s1 - 0.0001, s1 + 0.00025, 0.00005, 28, 1), plain(0xb9bcc0, 0.5, 0.55));
  put(lathe([[out - 0.0001, s0 + 0.0215], [out + 0.00025, s0 + 0.0217], [out + 0.00025, s0 + 0.0227], [out - 0.0001, s0 + 0.0229]], 56), plain(0xd8dadd, 0.3, 0.8));
  put(lathe(can(0.0022, 0, 0.0006, 0.0002, 1), 16).rotateX(PI / 2), dark, { pos: [0, -0.0144, s0 + 0.0065] });
  for (const a of [-PI / 2, PI / 2]) g.add(wrapped(out + 0.0001, a, 0.0140, s0 + 0.0255, s0 + 0.0350, print(420, 285, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#e6e8ea'; c.font = '700 250px Arial'; c.textAlign = 'center'; c.fillText('24', w / 2, 232); }, { clear: true, roughness: 0.4, metalness: 0.4 })));

  /* what is left of the handle, on the left: rubber grip, saw cut, closing plate with the cable */
  const h = new THREE.Group(), add = (...a) => h.add(mesh(...a)); h.position.set(-0.0300, 0, 0.0830); h.rotation.set(0, -PI / 2, 0); g.add(h);      /* its +z leads away from the housing, its +x towards the socket */
  add(loft([ring(0.0265, 0.0215, -0.006, 2.6), ring(0.0240, 0.0200, 0.0040, 2.6), ring(0.0215, 0.0178, 0.0100, 2.5), ring(0.0206, 0.0168, 0.0170, 2.5), ring(0.0205, 0.0166, 0.0200, 2.5)]), yellow, { deg: 40 });
  add(loft([ring(0.0200, 0.0162, 0.0095, 2.5), ring(0.0216, 0.0178, 0.0108, 2.5), ring(0.0214, 0.0174, 0.0205, 2.5), ring(0.0200, 0.0160, 0.0206, 2.5)]), soft, { deg: 40 });
  add(loft([ring(0.0218, 0.0180, 0.0205, 2.8), ring(0.0222, 0.0184, 0.0209, 2.8), ring(0.0222, 0.0184, 0.0250, 2.8), ring(0.0214, 0.0176, 0.0258, 2.8)]), print1);
  for (const x of [-0.0145, 0.0145]) for (const y of [-0.0112, 0.0112]) { const s = screw(0.0022, 0.0018, zinc, dark); s.position.set(x, y, 0.0256); h.add(s); }
  h.add(aim(gland(0.0030, plain(0x24272b, 0.5), soft), [-0.0040, 0, 0.0255], [0, 0, 1]));
  put(wire([[-0.0770, 0, 0.0790], [-0.0880, 0, 0.0780], [-0.0960, -0.0005, 0.0660], [-0.0945, -0.0010, 0.0470], [-0.0800, -0.0010, 0.0300], [-0.0600, -0.0005, 0.0245], [-0.0400, 0, 0.0238], [-0.0270, 0, 0.0238]], 0.0030, 80, 14), soft);
  put(lathe(can(0.0054, 0, 0.0070, 0.0008), 6).rotateY(-PI / 2), plain(0x24272b, 0.5), { pos: [-0.0272, 0, 0.0238] });
  return g;
}
