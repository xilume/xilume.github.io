/* Window squeegee, 22 cm: channel, yoke and handle are one moulding of violet polypropylene, a soft sleeve sits on the handle, and a strip of black rubber
   is pressed into the channel from the end.
   Frame: metres, origin at the end of the handle, +z towards the rubber, the channel across (x), +y up as it lies on the sheet. */
import { loft, noise, relief, settled, smooth, solid, step } from './hook.mjs';

/* Filmed with the ordinary settings (walk begins at 20 degrees), the phone is highest on the side that the cover shows; the scan lays the tool the other way round
   on the sheet, so the preview of this drawing shows its back. */
export const pose = { how: 'lie', turn: 108, roll: 0 };

const line = (THREE, pts) => { const c = smooth(THREE, pts, 500); return (z) => { let i = 0; while (i < c.length - 2 && c[i + 1][0] < z) i++; const [a, b] = [c[i], c[i + 1]], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0] || 1))); return a[1] + (b[1] - a[1]) * t; }; };
const oval = (a, b, k, n) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI, c = Math.cos(t), d = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** (2 / k) * a, Math.sign(d) * Math.abs(d) ** (2 / k) * b]; });

export function build(THREE, M) {
  const g = new THREE.Group(), N = 72;
  const nap = relief(THREE, 512, 512, (u, v) => 0.5 * noise(u * 300, v * 300, 3) + 0.5 * noise(u * 140, v * 140, 7), 0.35);
  const violet = new THREE.MeshStandardMaterial({ color: 0x6b3fa6, roughness: 0.6, normalMap: nap }), soft = new THREE.MeshStandardMaterial({ color: 0x3c2560, roughness: 0.88, normalMap: nap }), rubber = new THREE.MeshPhysicalMaterial({ color: 0x141517, roughness: 0.95, specularIntensity: 0.4 });

  /* handle and yoke: oval in the hand, a waist, then spreading into the back of the channel; the front is bent down so that the rubber meets the glass */
  const wide = line(THREE, [[0, 11.6], [10, 13.6], [32, 14.4], [58, 13], [78, 12], [90, 13.6], [102, 20], [113, 30], [122, 39], [128, 43]]);
  const high = line(THREE, [[0, 9.6], [10, 11.2], [32, 12], [58, 11], [78, 9.8], [90, 8.8], [102, 7.8], [113, 7.2], [128, 6.8]]);
  const drop = (z) => -9.5 * step(70, 134, z), butt = (z) => (z < 9 ? Math.max(0.04, Math.sqrt(1 - ((9 - z) / 9) ** 2)) : 1), rows = [];
  for (let i = 0; i <= 9; i++) rows.push(9 * (1 - Math.cos(i / 9 * Math.PI / 2)));
  for (let z = 11; z <= 128; z += 1.8) rows.push(z);
  const square = (z) => 2.5 + 2.5 * step(86, 122, z);
  /* the yoke is dished between two raised borders, which run on into the handle */
  const dish = (x, y, z) => -Math.sign(y) * 1.2 * step(98, 110, z) * step(wide(z) - 5, wide(z) - 9.5, Math.abs(x));
  g.add(solid(THREE, loft(THREE, rows.map((z) => oval(wide(z) * butt(z), high(z) * butt(z), square(z), N * 2).map(([x, y]) => [x, y + drop(z) + dish(x, y, z), z])), true), violet, 40));
  /* sleeve with rings for the fingers */
  const A = 15, B = 80, zs = [A - 0.5]; for (let z = A; z <= B; z += 0.8) zs.push(z); zs.push(B + 0.5);
  g.add(solid(THREE, loft(THREE, zs.map((z, i) => { const end = i === 0 || i === zs.length - 1 ? -1 : 1.3 * Math.sqrt(Math.min(1, (z - A) / 1.5 + 0.1, (B - z) / 1.5 + 0.1)), cut = 1.1 * Math.max(0, Math.cos((z - 47) / 9 * 2 * Math.PI)) ** 4 * step(20, 26, z) * step(75, 69, z), e = end - cut; return oval(wide(z) + e, high(z) + e, 2.5, N).map(([x, y]) => [x, y + drop(z), z]); }), true), soft, 50));

  /* channel: round at the back, thinner towards the rubber; its ends are rounded over */
  const L = 108, head = new THREE.Group(), prof = [];
  for (let i = 0; i <= 20; i++) { const a = (80 + 200 * i / 20) * Math.PI / 180; prof.push([8.4 * Math.cos(a), 8.4 * Math.sin(a)]); }
  prof.push([7, -7], [12, -6], [15.2, -5.2], [16, -4.4], [16, 4.4], [15.2, 5.2], [12, 6], [7, 7]);
  const xs = []; for (let i = 0; i <= 6; i++) xs.push(-L + 3 * (1 - Math.cos(i / 6 * Math.PI / 2))); for (let x = -L + 8; x < L - 4; x += 8) xs.push(x); for (let i = 6; i >= 0; i--) xs.push(L - 3 * (1 - Math.cos(i / 6 * Math.PI / 2)));
  head.add(solid(THREE, loft(THREE, xs.map((x) => { const d = L - Math.abs(x), k = d < 3 ? 1 - 3 / 9 * (1 - Math.sqrt(Math.max(0, 1 - ((3 - d) / 3) ** 2))) : 1; return prof.map(([z, y]) => [x, y * k, 3 + (z - 3) * (0.5 + 0.5 * k)]); }), true), violet, 32));
  /* the strip: 5 mm at the root, a square edge of 4 mm */
  const r = [[10, 2.6], [18, 2.6], [23, 2.3], [33.4, 1.9], [34, 1.4], [34, -1.4], [33.4, -1.9], [23, -2.3], [18, -2.6], [10, -2.6]], X = [-L - 2, -L - 1.6]; for (let x = -L + 10; x < L; x += 12) X.push(x); X.push(L + 1.6, L + 2);
  head.add(solid(THREE, loft(THREE, X.map((x, i) => r.map(([z, y]) => [x, y * (i && i < X.length - 1 ? 1 : 0.7), z])), true), rubber, 30));
  head.position.set(0, -0.0097, 0.131); head.rotation.x = 21 * Math.PI / 180; g.add(head);
  return settled(THREE, g, 100);
}
