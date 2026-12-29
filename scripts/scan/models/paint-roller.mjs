/* Small paint roller, 100 mm: fleece sleeve with blue paint dried into it, bent wire frame, yellow plastic handle with a rubber grip and a socket for a pole.
   Frame: metres, origin at the end of the handle, +z towards the roller, +y up as it lies on the sheet. The roller turns about x. */
import { across, arc, bake, fbm, fillet, loft, mix, noise, random, relief, settled, solid, step, turned, walk } from './hook.mjs';

export const pose = { how: 'lie', turn: 38, roll: 0 };
const AXIS = 232, W = 50, NAP = 17.6, BLUE = [18, 92, 178];

export function build(THREE, M) {
  const g = new THREE.Group();
  /* handle: from the bottom of the pole socket out and over the outside */
  const oval = (geo, k) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) * 1000, r = Math.hypot(p.getX(i), p.getY(i)) * 1000; if (r > 9.5) p.setY(i, p.getY(i) * (1 - k * step(9.5, 12, r) * step(8, 26, z) * (1 - step(98, 112, z)))); } return geo; };
  const H = turned(THREE, fillet([[0, 26], [7.2, 26], [7.2, 1.6, 0.5], [8.0, 0, 0.6], [12.6, 0, 2.2], [14.2, 5, 5], [14.6, 20, 9], [12.2, 36], [12.2, 90], [14.0, 99, 5], [15.2, 104, 1.6], [13.4, 107.5, 2], [8.6, 113, 6], [6.6, 125, 1], [3.4, 125.6], [3.4, 122]], 6), 60);
  /* spatter thrown off the roller: mostly specks, a few that landed slanting and ran a little, none of them round */
  const drops = (() => { const r = random(12), d = Array.from({ length: 34 }, () => [r(), 86 + 40 * r() ** 0.6, 0.22 + 1.5 * r() ** 4, 1 + 1.6 * r() ** 2, r() * Math.PI]); return (u, z) => d.some(([a, b, s, e, t]) => { const x = ((u - a + 1.5) % 1 - 0.5) * 2 * Math.PI * 11, y = z - b, p = x * Math.cos(t) + y * Math.sin(t), q = y * Math.cos(t) - x * Math.sin(t), k = s * (0.72 + 0.56 * noise(x * 1.7 + a * 40, y * 1.7, 5)); return (p / e) ** 2 + q * q < k * k; }); })();
  const yellow = bake(THREE, 1024, 1024, (u, v) => { const p = H.at(v), n = fbm(u * 9, v * 14, 2), dirt = step(0.62, 0.85, fbm(u * 5, v * 7, 9)) * 0.22; if (p.r < 7.6 && p.z < 60) return [70 + 60 * step(20, 0, p.z), 52 + 40 * step(20, 0, p.z), 6]; return p.z > 80 && drops(u, p.z) ? BLUE : mix([255, 190 + 8 * n, 14], [150, 118, 50], dirt); });
  g.add(solid(THREE, oval(H.geo, 0.12), new THREE.MeshStandardMaterial({ map: yellow, roughness: 0.42 }), 40));
  /* rubber grip, moulded on: ribs across, smooth lips at both ends */
  const ribs = [[11.8, 27.5], [14.3, 27.5], [14.75, 28.2], [14.6, 32]]; for (let z = 33; z <= 91; z += 0.5) { const k = z > 38 && z < 86 ? Math.max(0, Math.sin((z - 38) / 4 * 2 * Math.PI - 0.6)) ** 0.5 : 0; ribs.push([14.6 - 1.15 * Math.sin((z - 32) / 60 * Math.PI) - 1.15 * k, z]); } ribs.push([14.55, 92], [14.6, 94.2], [14.1, 94.9], [11.8, 94.9]);
  const G = turned(THREE, ribs, 56), rub = bake(THREE, 512, 512, (u, v) => { const n = fbm(u * 12, v * 12, 4), w = step(0.6, 0.8, fbm(u * 4, v * 5, 1)); return mix([44 + 10 * n, 46 + 10 * n, 50 + 10 * n], [92, 90, 86], w * 0.35); });
  g.add(solid(THREE, oval(G.geo, 0.12), new THREE.MeshStandardMaterial({ map: rub, roughness: 0.82, normalMap: relief(THREE, 512, 512, (u, v) => noise(u * 220, v * 220, 1), 0.5) }), 45));

  /* frame: 6 mm wire, bent out, up and into the axle of the roller */
  const path = walk([[22, 0], arc(16, 62), [53.2, 0], arc(16, -62), [27, 0], arc(12, -90), [106, 0]], 118, 1.1), all = path[path.length - 1].s;
  const smear = (u, s) => step(0.60, 0.625, fbm(Math.cos(u * 6.283) * 1.1, Math.sin(u * 6.283) * 1.1, s * 0.16 + 3) + 0.22 * step(118, 176, s) - 0.05) * step(84, 128, s);          /* paint that crept along the wire from the roller */
  const zinc = bake(THREE, 128, 2048, (u, v) => { const s = v * all, n = 0.5 * noise(s * 0.35, u * 6, 2) + 0.5 * noise(s * 2.2, u * 14, 7); return mix([182 + 22 * n, 185 + 22 * n, 190 + 22 * n], BLUE, smear(u, s)); });
  const orm = bake(THREE, 128, 2048, (u, v) => { const s = v * all, p = smear(u, s); return [255, 78 + 70 * p + 20 * noise(s * 2, u * 9, 5), 240 * (1 - p)]; }, false);
  g.add(solid(THREE, loft(THREE, path.map((p) => across(p, 3, 24)), true), new THREE.MeshStandardMaterial({ map: zinc, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 })));

  /* sleeve: long rows of fleece, matted where the paint has dried; built along z, then laid across */
  const roll = new THREE.Group(); roll.position.z = AXIS / 1000; roll.rotation.y = Math.PI / 2;
  const S = turned(THREE, (() => { const p = [[11.6, -W + 1.5], [13, -W - 0.4], [15.2, -W - 0.6], [16.8, -W + 0.5], [NAP - 0.15, -W + 2]]; for (let i = 1; i < 72; i++) p.push([NAP, -W + 2 + (2 * W - 4) * i / 72]); return [...p, [NAP - 0.15, W - 2], [16.8, W - 0.5], [15.2, W + 0.6], [13, W + 0.4], [11.6, W - 1.5]]; })(), 96);
  const paint = (a, z) => step(0.40, 0.52, fbm(Math.cos(a) * 1.3, Math.sin(a) * 1.3, z * 0.045 + 5) + 0.05 * noise(a * 9, z * 0.9, 3) + 0.16 - 0.34 * step(37, 50, Math.abs(z)));
  const lump = (a, z) => 0.6 * noise(Math.cos(a) * 9, Math.sin(a) * 9, z * 0.5) + 0.4 * noise(Math.cos(a) * 22, Math.sin(a) * 22, z * 1.25);
  { const p = S.geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i) * 1000, r = Math.hypot(x, y) * 1000; if (r < 14) continue; const a = Math.atan2(y, x), k = (r + 1.5 * (lump(a, z) - 0.55)) / r; p.setX(i, x * k); p.setY(i, y * k); } }
  const nap = (u, z) => { const a = u * 2 * Math.PI; return 0.5 * noise(a * 26, z * 1.7, 1) + 0.3 * noise(a * 55, z * 3.4, 2) + 0.2 * noise(a * 12, z * 0.8, 3); };
  const cloth = bake(THREE, 1024, 1024, (u, v) => { const p = S.at(v), a = u * 2 * Math.PI, n = nap(u, p.z), k = paint(a, p.z), deep = 0.62 + 0.50 * n; return mix([238, 226, 196], mix(BLUE, [70, 150, 220], step(0.5, 0.8, n) * 0.55), k).map((c) => c * deep * (p.r < 12.6 ? 0.6 : 1)); });
  const fleece = new THREE.MeshStandardMaterial({ map: cloth, normalMap: relief(THREE, 1024, 1024, (u, v) => nap(u, S.at(v).z), 5), roughness: 0.96, side: THREE.DoubleSide });
  roll.add(solid(THREE, S.geo, fleece, 60));
  /* single tufts that stand out, so that the edge is not a clean line */
  const r = random(5), P = [], T = [], N = [], zv = (z) => { let lo = 0, hi = 1; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; S.at(m).z < z || S.at(m).r < 14 && m < 0.5 ? lo = m : hi = m; } return lo; };
  for (let i = 0; i < 7600; i++) {
    const a = r() * 2 * Math.PI, z = (r() * 2 - 1) * (W - 0.6), q = NAP - 0.5 + 1.5 * (lump(a, z) - 0.55), h = 0.9 + 1.3 * r() * (1 - 0.45 * paint(a, z)), w = (0.5 + 0.5 * r()) / q, b = a + (r() - 0.5) * 0.12, y = z + (r() - 0.5) * 1.6, v = zv(z);
    for (const [c, s, t] of [[a - w / 2, q, z], [a + w / 2, q, z], [b, q + h, y]]) { P.push(Math.cos(c) * s / 1000, Math.sin(c) * s / 1000, t / 1000); T.push(a / 2 / Math.PI, v); N.push(Math.cos(a), Math.sin(a), 0); }
  }
  const tufts = new THREE.BufferGeometry(); tufts.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tufts.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); tufts.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  roll.add(new THREE.Mesh(tufts, new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.96, side: THREE.DoubleSide })));
  /* end pieces of the core with the bearing; on the free side a pushed-on cap holds the roller on the wire */
  const nylon = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.55 });
  for (const s of [-1, 1]) { const m = solid(THREE, turned(THREE, fillet([[3.1, -4], [3.1, 1.8, 0.3], [5.2, 1.8, 0.4], [5.6, -0.8, 0.5], [10.4, -0.8, 0.5], [10.8, 0.6, 0.4], [12.2, 0.6, 0.5], [12.2, -4]]), 48).geo, nylon); m.position.z = s * W / 1000; if (s < 0) m.rotation.y = Math.PI; roll.add(m); }
  const cap = solid(THREE, turned(THREE, fillet([[0, 6.2], [3.4, 6.0, 1.4], [4.8, 4.6, 1], [4.8, 1.9, 0.3], [0, 1.9]]), 32).geo, dark); cap.position.z = W / 1000; roll.add(cap);
  g.add(roll);
  return settled(THREE, g, 150);
}