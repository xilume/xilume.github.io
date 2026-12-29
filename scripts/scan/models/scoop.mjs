/* Ice cream scoop, 19 cm, moulded in one piece from raspberry pink nylon: a thick handle that fills the palm, a short neck,
   and a wide bowl with a thin rim that is tipped forward, so that it cuts into the ice.
   Frame: metres, origin at the end of the handle, +z towards the bowl, the bowl opens upwards (+y). It lies on the bowl and the end of the handle. */
import { loft, noise, relief, settled, smooth, solid, step } from './hook.mjs';

/* Filmed with the ordinary settings (walk begins at 20 degrees), the phone is highest on the side that the cover shows; the scan lays the tool the other way round
   on the sheet, so the preview of this drawing shows its back. */
export const pose = { how: 'lie', turn: 216, roll: 0 };

const line = (THREE, pts) => { const c = smooth(THREE, pts, 500); return (z) => { let i = 0; while (i < c.length - 2 && c[i + 1][0] < z) i++; const [a, b] = [c[i], c[i + 1]], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0] || 1))); return a[1] + (b[1] - a[1]) * t; }; };
const oval = (a, b, k, n) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI, c = Math.cos(t), d = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** (2 / k) * a, Math.sign(d) * Math.abs(d) ** (2 / k) * b]; });

export function build(THREE, M) {
  const g = new THREE.Group(), N = 72;
  const nap = relief(THREE, 512, 512, (u, v) => 0.5 * noise(u * 300, v * 300, 3) + 0.5 * noise(u * 140, v * 140, 7), 0.35);
  const berry = new THREE.MeshStandardMaterial({ color: 0xd12a6c, roughness: 0.6, normalMap: nap });
  /* handle */
  const wide = line(THREE, [[0, 12], [8, 14.4], [30, 15.6], [60, 14.2], [88, 13.2], [106, 11.6], [120, 10.2], [131, 10.4]]), high = line(THREE, [[0, 11], [8, 13], [30, 14], [60, 12.8], [88, 11.6], [106, 10], [120, 8.6], [131, 8.4]]);
  const butt = (z) => (z < 10 ? Math.max(0.04, Math.sqrt(1 - ((10 - z) / 10) ** 2)) : 1), rows = []; for (let i = 0; i <= 10; i++) rows.push(10 * (1 - Math.cos(i / 10 * Math.PI / 2))); for (let z = 11.5; z <= 131; z += 1.5) rows.push(z);
  const grip = (z) => 0.9 * Math.max(0, Math.cos((z - 58) / 12 * 2 * Math.PI)) ** 5 * step(26, 34, z) * step(92, 84, z);
  g.add(solid(THREE, loft(THREE, rows.map((z) => oval((wide(z) - grip(z)) * butt(z), (high(z) - grip(z)) * butt(z), 2.4, N).map(([x, y]) => [x, y, z])), true), berry, 40));
  /* bowl: 66 mm, 23 mm deep, wall 3.4 mm at the bottom and 2.8 mm at the rim */
  const R = 33, D = 23, bowl = new THREE.Group(), out = [], inn = [];
  for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI / 2; out.push([R * Math.sin(a) ** 0.94, -D * Math.cos(a)]); inn.push([(R - 2.8) * Math.sin(a) ** 0.94, -(D - 3.4) * Math.cos(a)]); }
  const prof = [...out, [R - 0.4, 0.8], [R - 1.4, 1.2], [R - 2.4, 0.8], ...inn.reverse()], S = 96;
  bowl.add(solid(THREE, loft(THREE, prof.map(([r, y]) => Array.from({ length: S }, (_, i) => { const t = i / S * 2 * Math.PI; return [Math.cos(t) * Math.max(r, 1e-3), y, Math.sin(t) * Math.max(r, 1e-3)]; }))), berry, 40));
  bowl.position.set(0, 0.002, 0.160); bowl.rotation.x = 27 * Math.PI / 180; g.add(bowl);
  return settled(THREE, g, 120);
}
