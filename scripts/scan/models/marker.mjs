/* Thick felt marker, chisel tip, red, with its cap put on the back.
   Frame: metres, origin at the closed end of the cap, +z towards the tip, +y up as it lies on the sheet. */
import { bake, fbm, fillet, loft, mix, noise, relief, settled, solid, step, turned } from './hook.mjs';

export const pose = { how: 'lie', turn: 62, roll: 0 };
const RED = [206, 14, 24];

export function build(THREE, M) {
  const g = new THREE.Group(), plastic = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.22, ...o });
  /* cap: closed end with a step, 24 grip flutes, a smooth lip, open towards the barrel; small vent slots in the end as the standard for caps asks */
  const C = turned(THREE, fillet([[0, 0.9], [6.4, 0.9, 0.5], [7.0, 0, 0.5], [8.8, 0, 1.4], [10.0, 4, 2], [10.35, 34, 0.4], [10.35, 35.5, 0.3], [10.75, 36, 0.4], [10.75, 45, 0.7], [9.3, 45, 0.4], [9.3, 30]], 6), 192);
  { const p = C.geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i) * 1000, r = Math.hypot(x, y) * 1000; if (r < 9.6) continue; const k = 1 - 0.05 * step(5, 7, z) * (1 - step(31.5, 33.5, z)) * Math.max(0, Math.cos(Math.atan2(y, x) * 24)) ** 0.7; p.setX(i, x * k); p.setY(i, y * k); } }
  g.add(solid(THREE, C.geo, plastic({ map: bake(THREE, 256, 256, (u, v) => { const n = fbm(u * 8, v * 8, 1), p = C.at(v); return p.r < 9.4 && p.z > 20 ? [80, 6, 10] : RED.map((c) => c * (0.95 + 0.1 * n)); }) }), 38));
  const vent = new THREE.MeshStandardMaterial({ color: 0x2a0508, roughness: 0.9 });
  for (let i = 0; i < 3; i++) { const m = solid(THREE, loft(THREE, [0.86, 0.95].map((z) => Array.from({ length: 24 }, (_, j) => { const t = j / 24 * 2 * Math.PI; return [Math.cos(t) * 0.55, 4.1 + Math.sin(t) * 0.55 + Math.sign(Math.sin(t)) * 0.9, z]; })), true), vent); m.rotation.z = i * 2.0944; g.add(m); }

  /* barrel with its print; the front third is stepped down for the cap and grooved for the fingers */
  const front = []; for (let z = 126.5; z <= 134; z += 0.3) front.push([7.9 - 0.32 * Math.max(0, Math.sin((z - 126.5) / 2.5 * 2 * Math.PI)), z]);
  const B = turned(THREE, [...fillet([[8.6, 32], [8.95, 33, 0.3], [9.0, 118, 0.9], [8.3, 119.4, 0.6]], 6)], 96);
  const label = bake(THREE, 1024, 2048, (u, v) => { const z = B.at(v).z, n = fbm(u * 10, z * 0.12, 1), rub = step(0.66, 0.80, fbm(u * 26, z * 0.45, 6)) * step(96, 116, z) * 0.10; if (z < 47 || z > 114.5) return RED; if (z < 48 || z > 113.5) return [236, 236, 234]; return mix([30 + 6 * n, 31 + 6 * n, 35 + 6 * n], [160, 160, 160], rub); }, true, (c, w, h) => {
    const s = h / 89.2, k = w / 56.5, y = (z) => h - (z - 32) * s;
    for (const at of [0.36, 0.86]) {                 /* the same print on both sides, so that one can always read it */
      c.save(); c.translate(w * at, y(52)); c.scale(k, s); c.rotate(-Math.PI / 2); c.textBaseline = 'middle'; c.textAlign = 'left';
      c.fillStyle = '#fff'; c.font = '800 7.6px "Arial Black", Arial, sans-serif'; c.fillText('MARKER', 0, -2.6); c.font = '600 3.5px Arial, sans-serif'; c.fillText('PERMANENT INK', 0.3, 4.2);
      c.fillStyle = 'rgb(232,36,40)'; c.beginPath(); c.moveTo(41, -6.4); c.lineTo(58, -6.4); c.lineTo(58, 0.4); c.lineTo(41, -3.9); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.font = '700 4.1px Arial, sans-serif'; c.fillText('2\u20137 mm', 41, 4.1); c.restore();
      c.save(); c.translate(w * ((at + 0.25) % 1), y(54)); c.scale(k, s); c.rotate(-Math.PI / 2); c.fillStyle = 'rgba(255,255,255,0.75)'; c.font = '500 2.3px Arial, sans-serif'; c.fillText('Paper \u00b7 wood \u00b7 metal \u00b7 plastic', 0, -1.5); c.fillText('Close the cap after use', 0, 2); c.restore();
    }
  });
  g.add(solid(THREE, B.geo, plastic({ map: label, roughness: 0.3 }), 30));
  g.add(solid(THREE, turned(THREE, fillet([[8.0, 118.6], [8.3, 119.2, 0.3], [8.3, 122, 0.3], [7.5, 122.4, 0.2], [7.5, 124.6, 0.2], [7.9, 125, 0.2], ...front, [7.9, 135, 0.4], [6.9, 137.4, 0.8], [6.2, 140, 0.6], [6.0, 146.5, 0.8], [4.9, 147.2], [4.9, 144]]), 72).geo, plastic({ color: 0x17181b, roughness: 0.42 }), 32));

  /* tip: pressed felt, 8 by 4.6 mm, cut at a slant, darker where it has been written with */
  const bar = (w, h, zAt, r = 0.9) => Array.from({ length: 64 }, (_, i) => { const a = i / 64 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), k = Math.min(w / 2 / Math.max(1e-6, Math.abs(c)), h / 2 / Math.max(1e-6, Math.abs(s))), n = 7, q = 1 / ((Math.abs(c) * 2 / w) ** n + (Math.abs(s) * 2 / h) ** n) ** (1 / n); const x = c * Math.min(k, q), y = s * Math.min(k, q); return [x, y, zAt(x, y)]; });
  /* a block of felt that keeps its thickness to the end; the end is one slanted face with soft edges, worn darker and a little shiny where it writes */
  const slant = (x) => 155.6 + 0.62 * x, tip = [bar(8, 5, () => 142), bar(8, 5, () => 147), bar(8, 5, () => 149.4), bar(8, 4.9, (x) => 150.4 + 0.25 * x), bar(7.95, 4.8, (x) => slant(x) - 1.7), bar(7.8, 4.5, (x) => slant(x) - 0.75), bar(7.4, 3.9, (x) => slant(x) - 0.22), bar(6.6, 3.0, slant)];
  const felt = bake(THREE, 512, 512, (u, v) => { const f = noise(u * 150, v * 10, 1), n = fbm(u * 26, v * 16, 4), k = 0.70 + 0.26 * f + 0.14 * n; return mix([170, 12, 22], [92, 3, 10], step(0.62, 0.97, v) * 0.75).map((c) => c * k); });
  g.add(solid(THREE, loft(THREE, tip, true), new THREE.MeshStandardMaterial({ map: felt, normalMap: relief(THREE, 512, 512, (u, v) => noise(u * 150, v * 10, 2) + 0.5 * noise(u * 70, v * 70, 3), 0.9), roughness: 1 }), 40));
  return settled(THREE, g, 82);
}