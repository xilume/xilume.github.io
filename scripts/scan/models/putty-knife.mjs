/* Filling knife of plastic, 85 mm: blade and handle are one stout moulding of green polypropylene, the blade flat and drawn out to a thin edge,
   with a soft spine that carries the hand's pressure into it, and a dark pad of rubber let into each face of the handle.
   Frame: metres, origin at the end of the handle, +z towards the edge of the blade, +y up as it lies on the sheet. */
import { loft, noise, relief, settled, smooth, solid, step } from './hook.mjs';

export const pose = { how: 'lie', turn: 66, roll: 0 };
const END = 218;

/* a curve through [z, value] points */
const line = (THREE, pts) => { const c = smooth(THREE, pts, 500); return (z) => { let i = 0; while (i < c.length - 2 && c[i + 1][0] < z) i++; const [a, b] = [c[i], c[i + 1]], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0] || 1))); return a[1] + (b[1] - a[1]) * t; }; };
/* a rounded section, a wide and b high (halves), k = 2 round to 14 square, n points evenly round it, starting on the right */
function section(a, b, k, n) {
  const N = 360, p = [], s = [0], out = [];
  for (let i = 0; i <= N; i++) { const t = i / N * 2 * Math.PI, c = Math.cos(t), d = Math.sin(t); p.push([Math.sign(c) * Math.abs(c) ** (2 / k) * a, Math.sign(d) * Math.abs(d) ** (2 / k) * b]); if (i) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); }
  for (let i = 0, j = 0; i < n; i++) { const w = i / n * s[N]; while (s[j + 1] < w) j++; const t = (w - s[j]) / (s[j + 1] - s[j] || 1); out.push([p[j][0] + (p[j + 1][0] - p[j][0]) * t, p[j][1] + (p[j + 1][1] - p[j][1]) * t]); }
  return out;
}

export function build(THREE, M) {
  const g = new THREE.Group();
  const wide = line(THREE, [[0, 13.2], [10, 15.4], [30, 16.6], [58, 14.4], [84, 15.6], [104, 14], [116, 14.6], [128, 21.5], [143, 31], [162, 37.6], [188, 40.6], [218, 42.4]]);
  const high = line(THREE, [[0, 10], [10, 11.4], [30, 12.4], [58, 11.2], [84, 9.5], [100, 8], [114, 6.2], [128, 4.4], [144, 3.2], [165, 2.6], [190, 2.3], [206, 1.7], [218, 0.7]]);
  const square = (z) => 2.7 + 13 * step(108, 146, z), butt = (z) => (z < 9 ? Math.max(0.04, Math.sqrt(1 - ((9 - z) / 9) ** 2)) : 1);
  const front = (z) => (z > END - 3 ? 3 * (1 - Math.sqrt(Math.max(0, 1 - ((z - END + 3) / 3) ** 2))) : 0);       /* the two corners of the edge are broken */
  /* the blade is thickest along its middle: a soft spine runs out of the neck and is gone before the edge */
  const spine = (x, z) => 3.6 * step(112, 138, z) * step(208, 150, z) * (1 - Math.min(1, Math.abs(x) / wide(z)) ** 1.6);
  const N = 150, rows = [];
  for (let i = 0; i <= 9; i++) rows.push(9 * (1 - Math.cos(i / 9 * Math.PI / 2)));
  for (let z = 11; z < END - 3; z += 2) rows.push(z);
  for (let i = 0; i <= 5; i++) rows.push(END - 3 + 3 * Math.sin(i / 5 * Math.PI / 2));
  const ring = (z, out) => section((wide(z) - front(z)) * butt(z), high(z) * butt(z), square(z), N).map(([x, y]) => out(x, y, z));
  const nap = relief(THREE, 512, 1024, (u, v) => 0.5 * noise(u * 400, v * 800, 3) + 0.5 * noise(u * 190, v * 380, 7), 0.35);
  const green = new THREE.MeshStandardMaterial({ color: 0x3d9a35, roughness: 0.62, normalMap: nap }), soft = new THREE.MeshStandardMaterial({ color: 0x2c3230, roughness: 0.88, normalMap: nap });
  const body = loft(THREE, rows.map((z) => ring(z, (x, y) => [x, y + (y > 0 ? spine(x, z) : 0), z])), true);
  g.add(solid(THREE, body, green, 40));

  /* the pads: the skin of the handle set out by 0.9 mm inside a long oval, and below the handle's own skin outside it */
  const A = 15, B = 97, pad = (x, z) => { const c = Math.min(B - 11, Math.max(A + 11, z)), r = 10.6 - 1.6 * Math.exp(-(((z - 58) / 20) ** 2)); return r - Math.hypot(x, (z - c) * r / 11); };
  const cut = (z) => 0.75 * Math.max(0, Math.cos((z - 56) / 7 * 2 * Math.PI)) ** 3 * step(24, 30, z) * step(88, 82, z), zs = []; for (let z = A - 2; z <= B + 2; z += 1.1) zs.push(z);
  g.add(solid(THREE, loft(THREE, zs.map((z) => ring(z, (x, y) => { const d = pad(x, z), e = -1.2 + 2.1 * step(-1, 0.8, d) - cut(z) * step(1, 3, d), l = Math.hypot(x / wide(z) ** 2, y / high(z) ** 2) || 1; return [x + x / wide(z) ** 2 / l * e, y + y / high(z) ** 2 / l * e, z]; })), true), soft, 50));
  return settled(THREE, g, 92);
}
