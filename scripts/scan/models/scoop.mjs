/* Ice cream scoop, 21 cm, moulded in one piece from blue nylon: a slender flat handle with a hole to hang it up,
   and a wide deep bowl with a thin rim that is tipped forward, so that it cuts into the ice.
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
  const blue = new THREE.MeshStandardMaterial({ color: 0x1c57b5, roughness: 0.55, normalMap: nap }), dark = new THREE.MeshStandardMaterial({ color: 0x0f2f66, roughness: 0.7 });
  /* handle */
  const wide = line(THREE, [[0, 10.4], [10, 12.2], [34, 12.4], [70, 10.6], [104, 8.8], [126, 7.8], [142, 8.6], [150, 9.8]]), high = line(THREE, [[0, 5], [10, 5.6], [34, 5.8], [70, 5.6], [104, 5.4], [126, 5.6], [142, 6], [150, 6]]);
  const butt = (z) => (z < 12 ? Math.max(0.04, Math.sqrt(1 - ((12 - z) / 12) ** 2)) : 1), rows = []; for (let i = 0; i <= 10; i++) rows.push(12 * (1 - Math.cos(i / 10 * Math.PI / 2))); for (let z = 13.5; z <= 150; z += 1.5) rows.push(z);
  g.add(solid(THREE, loft(THREE, rows.map((z) => oval(wide(z) * butt(z), high(z) * Math.min(1, butt(z) * 1.25), 2.8, N).map(([x, y]) => [x, y, z])), true), blue, 40));
  /* the eye to hang it up: a dark slot on both faces */
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.0004, 32), dark); eye.scale.z = 2; eye.position.set(0, s * 0.0057, 0.0185); g.add(eye); }
  /* bowl: 68 mm, 27 mm deep, wall 3.4 mm at the bottom and 2.8 mm at the rim */
  const R = 34, D = 27, bowl = new THREE.Group(), out = [], inn = [];
  for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI / 2; out.push([R * Math.sin(a) ** 0.94, -D * Math.cos(a)]); inn.push([(R - 2.8) * Math.sin(a) ** 0.94, -(D - 3.4) * Math.cos(a)]); }
  const prof = [...out, [R - 0.4, 0.8], [R - 1.4, 1.2], [R - 2.4, 0.8], ...inn.reverse()], S = 96;
  bowl.add(solid(THREE, loft(THREE, prof.map(([r, y]) => Array.from({ length: S }, (_, i) => { const t = i / S * 2 * Math.PI; return [Math.cos(t) * Math.max(r, 1e-3), y, Math.sin(t) * Math.max(r, 1e-3)]; }))), blue, 40));
  bowl.position.set(0, 0.004, 0.179); bowl.rotation.x = 24 * Math.PI / 180; g.add(bowl);
  return settled(THREE, g, 130);
}
