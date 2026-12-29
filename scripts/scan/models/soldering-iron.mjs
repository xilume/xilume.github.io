/* Soldering iron: the pencil of a soldering station, held in a split clamp on three hexagonal posts. Its cable is cut short and goes from the back end straight into the foot.
   Metres, origin on the mount face, +z to the tip. The front is -y. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, part, solid, outline, disc, hexagon, spline, canvas, plain, cut, skin, capScrew } from './dispenser.mjs';

export const pose = { how: 'stand', turn: 26, roll: 0 };
const RAD = Math.PI / 180;
export function build(T, M) {
  const g = new THREE.Group(), add = (...m) => g.add(...m);
  const plate = skin(0x17191d, 31, { roughness: 0.42, metalness: 0.35, grain: 110, depth: 0.04 }), brass = plain(0xdcaa48, 0.28, 1), steel = cut(0xd6dadf, 33, { along: false, roughness: 0.24 }), zinc = plain(0xc9ced4, 0.34, 0.95);
  const shell = skin(0x2b2e33, 34, { roughness: 0.5 }), pale = skin(0xd9dcdf, 35, { roughness: 0.5 }), blue = skin(0x1c63d6, 36, { roughness: 0.62, uneven: 0.03 }), rubber = plain(0x1a1b1e, 0.7);
  add(buildModule(M));
  /* foot, posts, upper plate */
  add(part(solid(disc(0.0285), 0.0195, 0.0240, 0.0006, [], 52), plate));
  const posts = [60, 180, 300].map((a) => [Math.cos(a * RAD) * 0.0215, Math.sin(a * RAD) * 0.0215]);
  for (const p of posts) {
    add(part(solid(hexagon(0.0036), 0.0240, 0.0580, 0.0004, [], 6, 1), brass, { pos: [p[0], p[1], 0] }));
    add(capScrew(0.003, zinc, [p[0], p[1], 0.0620], [0, 0, 1], zinc));
  }
  const tri = outline(posts.map((p) => [p[0] * 2.05, p[1] * 2.05, 0.0135]).reverse());
  add(part(solid(tri, 0.0580, 0.0620, 0.0005, [disc(0.0122)], 16), plate));
  /* split clamp with one long screw */
  const C = new THREE.Shape(); C.moveTo(0.0009, -0.0240); C.lineTo(0.0009, -0.0118); C.absarc(0, 0, 0.0118, -85.6 * RAD, 265.6 * RAD, false); C.lineTo(-0.0009, -0.0240); C.lineTo(-0.0085, -0.0240); C.lineTo(-0.0085, -0.0158); C.absarc(0, 0, 0.0179, (180 + 61.8) * RAD, -61.8 * RAD, true); C.lineTo(0.0085, -0.0240); C.closePath();
  add(part(solid(C, 0.0622, 0.0760, 0.0007, [], 40), cut(0xc0c6cd, 37, { roughness: 0.34 })));
  add(capScrew(0.004, zinc, [-0.0083, -0.0198, 0.0691], [-1, 0, 0], zinc), part(solid(hexagon(0.0039), 0, 0.0032, 0.0003), zinc, { look: [1, 0, 0], pos: [0.0083, -0.0198, 0.0691] }));
  for (const a of [20, 160]) add(capScrew(0.003, zinc, [Math.cos(a * RAD) * 0.0149, Math.sin(a * RAD) * 0.0149, 0.0758]));
  /* the pencil: tail, body, soft grip with ribs, guard */
  add(part(lathe([[0, 0.0395], [0.0068, 0.0395], [0.0088, 0.0405], ...spline([[0.0098, 0.0425], [0.0116, 0.0480], [0.0118, 0.0580], [0.0118, 0.0760], [0.0114, 0.0900]], 22), [0.0112, 0.0910], [0, 0.0910]], 56), shell, { uv: 'round' }));
  add(part(lathe([[0.0100, 0.0898], [0.0122, 0.0898], [0.0126, 0.0904], [0.0126, 0.0928], [0.0122, 0.0934], [0.0100, 0.0934]], 52), pale, { uv: 'round' }));
  const grip = [[0, 0.0930], [0.0116, 0.0930], [0.0121, 0.0936]];
  for (let k = 0; k < 9; k++) { const z = 0.0950 + k * 0.0037, r = 0.0122 - 0.0022 * Math.sin(k / 8 * Math.PI * 0.62); grip.push([r - 0.0002, z], [r - 0.0011, z + 0.0006], [r - 0.0011, z + 0.0012], [r - 0.0002, z + 0.0018]); }
  grip.push(...spline([[0.0104, 0.1290], [0.0112, 0.1325], [0.0142, 0.1362], [0.0149, 0.1378]], 12), [0.0147, 0.1392], [0.0138, 0.1398], [0, 0.1398]);
  add(part(lathe(grip, 60), blue, { uv: 'round', crease: 40 }));
  /* union nut, slotted heat-proof collar, heater tube with its colours of heat, tip */
  add(part(lathe([[0, 0.1390], [0.0078, 0.1390], [0.0078, 0.1440], [0.0070, 0.1446], [0, 0.1446]], 36), plain(0x35373c, 0.6)));
  add(part(lathe([[0, 0.1440], [0.0066, 0.1440], [0.0070, 0.1444], [0.0070, 0.1534], [0.0062, 0.1546], [0, 0.1546]], 44), steel, { uv: 'round' }));
  for (let k = 0; k < 26; k++) add(part(new THREE.BoxGeometry(0.0007, 0.0007, 0.0068), steel, { pos: [Math.cos(k * 0.24166) * 0.0070, Math.sin(k * 0.24166) * 0.0070, 0.1489], rot: [0, 0, k * 13.846 + 45] }));
  const heat = new THREE.MeshStandardMaterial({ roughness: 0.27, metalness: 0.95, map: canvas(64, 512, (c, w, h) => { const q = c.createLinearGradient(0, h, 0, 0); for (const [t, k] of [[0, '#d9dcdf'], [0.35, '#d8d6cf'], [0.52, '#d8cba6'], [0.66, '#bba07c'], [0.76, '#92828f'], [0.86, '#8492aa'], [1, '#959ca6']]) q.addColorStop(t, k); c.fillStyle = q; c.fillRect(0, 0, w, h); c.globalAlpha = 0.05; for (let i = 0; i < 60; i++) { c.fillStyle = i % 2 ? '#fff' : '#333'; c.fillRect(0, (i * 97) % h, w, 1 + i % 3); } }) });
  heat.userData.tile = [0.02, 0.0480];
  const tube = part(lathe([[0, 0], [0.0036, 0], [0.0036, 0.0452], [0.0033, 0.0455], [0, 0.0455]], 36), heat, { uv: 'round' }); tube.position.z = 0.1540; add(tube);
  add(part(lathe([[0.0030, 0.1960], [0.0046, 0.1960], [0.0049, 0.1963], [0.0049, 0.1998], [0.0043, 0.2004], [0.0030, 0.2004]], 30), steel, { uv: 'round' }));
  const copper = plain(0xa9a7a2, 0.34, 0.95), tin = plain(0xe9edf0, 0.14, 1);
  add(part(lathe([[0, 0.1995], [0.0032, 0.1995], [0.0032, 0.2065], [0.0028, 0.2085], [0.0011, 0.2205], [0, 0.2205]], 32), copper), part(lathe([[0, 0.2175], [0.00155, 0.2175], [0.0009, 0.2235], [0.0004, 0.2252], [0, 0.2254]], 20), tin));
  /* cable: cut short. From the sleeve at the tail it goes straight down through a gland in the middle of the foot */
  add(part(lathe([[0, 0.0310], [0.0036, 0.0310], [0.0042, 0.0318], [0.0056, 0.0400], [0, 0.0400]], 28), rubber));
  for (let k = 0; k < 3; k++) add(part(lathe([[0.0030, 0.0325 + k * 0.0024], [0.0052 + k * 0.0004, 0.0325 + k * 0.0024], [0.0052 + k * 0.0004, 0.0337 + k * 0.0024], [0.0030, 0.0337 + k * 0.0024]], 26), rubber));
  add(part(lathe(can(0.0021, 0.0240, 0.0315, 0.0002, 1), 20), plain(0x8d949c, 0.62)));                                    /* silicone, so that it does not burn */
  add(part(lathe(can(0.0074, 0.0238, 0.0262, 0.0003, 1), 6), zinc), part(lathe([[0.0022, 0.0258], [0.0050, 0.0258], [0.0050, 0.0282], [0.0044, 0.0290], [0.0022, 0.0290], [0.0022, 0.0258]], 26), plain(0x2c2e33, 0.5)));
  return g;
}
