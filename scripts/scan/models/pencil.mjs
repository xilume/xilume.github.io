/* Pencil, 175 mm with its eraser, 7 mm across the flats: cedar in yellow lacquer, an aluminium ferrule pressed on with two pairs of rings, a pink eraser that has been used, the point cut with a hand sharpener.
   Where the cone meets the six sides the lacquer ends in waves, as it does on a real one.
   Frame: metres, origin at the end of the eraser, +z towards the point, +y up as it lies on the sheet. */
import { bake, fbm, fillet, loft, mix, noise, relief, settled, solid, step, turned, wood } from './hook.mjs';

export const pose = { how: 'lie', turn: 70, roll: 0 };
const LEN = 175, HALF = 3.5, SLOPE = Math.tan(10.6 * Math.PI / 180), LEAD = 1.15, TIP = 0.24, N = 96, WOOD = 9, SHOULDER = 19.2;

export function build(THREE, M) {
  const g = new THREE.Group();
  const side = (a) => { const d = ((a + Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6; return Math.min(HALF / Math.cos(d), 3.86 - 0.05 * Math.cos(d * 6)); };   /* sides with rounded corners; corners at 30, 90 ... so a side lies on the paper after the quarter turn below */
  const cone = (z) => TIP + (LEN - z) * SLOPE, ring = (z, f) => Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI, r = f(a, z); return [Math.cos(a) * r, Math.sin(a) * r, z]; });
  const cut = LEN - (3.95 - TIP) / SLOPE;

  /* body: the end is turned round for the ferrule, then six lacquered sides */
  const zs = [WOOD, SHOULDER - 0.15, SHOULDER]; for (let i = 1; i <= 30; i++) zs.push(SHOULDER + (cut - SHOULDER) * i / 30);
  const body = loft(THREE, zs.map((z) => ring(z, (a) => (z < SHOULDER ? 3.28 : side(a)))), true), zAt = (v) => WOOD + v * (cut - WOOD);
  { const p = body.attributes.position, q = body.attributes.uv; for (let i = 0; i < p.count; i++) q.setY(i, (p.getZ(i) * 1000 - WOOD) / (cut - WOOD)); }
  const lac = (u, z) => { const a = u * 2 * Math.PI, n = fbm(Math.cos(a) * 2, Math.sin(a) * 2, z * 0.12), chip = noise(Math.cos(a) * 4, Math.sin(a) * 4, z * 0.7) > 0.93 && Math.abs(((u * 6) % 1) - 0.5) > 0.34; return chip ? [196, 146, 92] : [244, 166 + 8 * n, 4 + 6 * n]; };
  const paint = bake(THREE, 256, 4096, (u, v) => { const z = zAt(v); return z < SHOULDER - 0.05 ? [206, 160, 110] : lac(u, z); }, true, (c, w, h) => {
    const s = h / (cut - WOOD);                      /* pixels per millimetre along; round about it is w / 21.9 */
    c.save(); c.translate(w / 6, h - (42 - WOOD) * s); c.scale(w / 21.9, s); c.rotate(-Math.PI / 2); c.fillStyle = '#1f2a1c'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '700 3px Arial, sans-serif'; c.fillText('HB', 72, 0.1); c.font = '600 2.1px Arial, sans-serif'; c.fillText('DRAWING PENCIL', 18, 0.1); c.fillRect(46, -0.12, 22, 0.24); c.restore();
  });
  const gloss = { roughness: 0.34, clearcoat: 0.3, clearcoatRoughness: 0.2 };
  g.add(solid(THREE, body, new THREE.MeshPhysicalMaterial({ map: paint, ...gloss }), 22));

  /* ferrule and eraser */
  g.add(solid(THREE, turned(THREE, fillet([[3.2, 5.6], [3.56, 5.6, 0.2], [3.62, 6.0], [3.62, 8.3, 0.2], [3.46, 8.65, 0.2], [3.62, 9.0, 0.2], [3.62, 9.9, 0.2], [3.46, 10.25, 0.2], [3.62, 10.6, 0.2], [3.62, 14.6, 0.2], [3.46, 14.95, 0.2], [3.62, 15.3, 0.2], [3.62, 16.2, 0.2], [3.46, 16.55, 0.2], [3.62, 16.9, 0.2], [3.62, 19.3, 0.2], [3.5, 19.7], [3.2, 19.7]], 3), 56).geo, new THREE.MeshStandardMaterial({ color: 0xdcdfe3, roughness: 0.27, metalness: 1 }), 50));
  const E = turned(THREE, fillet([[0, 0], [3.3, 0, 0.9], [3.3, 12], [0, 12]], 6), 48);
  const pink = bake(THREE, 256, 256, (u, v) => { const p = E.at(v), n = fbm(u * 14, v * 14, 3), used = step(1.6, 0, p.z) * (0.35 + 0.45 * noise(Math.cos(u * 6.283) * p.r * 0.9, Math.sin(u * 6.283) * p.r * 0.9, 2)); return mix([228, 122, 128].map((k) => k * (0.93 + 0.1 * n)), [128, 108, 112], used); });
  g.add(solid(THREE, E.geo, new THREE.MeshStandardMaterial({ map: pink, roughness: 0.94 }), 50));

  /* sharpened end: the sides as far as the cone has not reached them */
  const zc = []; for (let i = 0; i <= 34; i++) zc.push(cut + 5 * i / 34); for (let i = 1; i <= 22; i++) zc.push(cut + 5 + (LEN - cut - 5) * i / 22);
  const point = loft(THREE, [...zc.map((z) => ring(z, (a) => Math.min(side(a), cone(z)))), ring(LEN + 0.12, () => TIP * 0.6)], true), Q = point.userData.v, zz = [...zc, LEN + 0.12];
  const zP = (v) => { let i = 1; while (i < Q.length - 1 && Q[i] < v) i++; return zz[i - 1] + (zz[i] - zz[i - 1]) * (v - Q[i - 1]) / (Q[i] - Q[i - 1] || 1); };
  const ridge = (u, z) => noise(z * 3.2 + u * 1.5, u * 2, 3) * 0.7 + noise(z * 8 + u * 3, u * 3, 5) * 0.3;            /* traces of the sharpener's blade run round, slightly slanted */
  const shave = bake(THREE, 512, 1024, (u, v) => {
    const z = zP(v), a = u * 2 * Math.PI, r = cone(z), d = r - side(a), lead = LEAD + 0.12 * (noise(u * 9, 1.5) - 0.5) + 0.06 * noise(u * 30, 2);
    if (d > 0) return d < 0.02 ? [206, 158, 88] : lac(u, z);
    if (r < lead) { const k = 46 + 26 * ridge(u, z); return [k, k, k + 5]; }
    const c = wood(Math.cos(a) * r, Math.sin(a) * r, z, { light: [236, 188, 138], dark: [186, 122, 76], ring: 1.3, pith: [9, -7], pores: 0.35 }), k = 0.92 + 0.12 * ridge(u, z);
    return mix(c.map((n) => n * k), [120, 104, 92], 0.35 * step(LEAD + 0.55, LEAD, r));
  });
  const dull = bake(THREE, 256, 512, (u, v) => { const z = zP(v), r = cone(z); return [255, r > side(u * 2 * Math.PI) ? 80 : r < LEAD ? 105 : 190, r < LEAD ? 90 : 0]; }, false);
  g.add(solid(THREE, point, new THREE.MeshStandardMaterial({ map: shave, roughnessMap: dull, metalnessMap: dull, roughness: 1, metalness: 1, normalMap: relief(THREE, 512, 1024, (u, v) => { const z = zP(v); return cone(z) < side(u * 2 * Math.PI) ? 0.5 * ridge(u, z) : 0; }, 1.6) }), 22));
  g.rotation.z = Math.PI / 6;
  const all = new THREE.Group(); all.add(g); return settled(THREE, all, 96);          /* it rests on the ferrule and on the far end of one side */
}