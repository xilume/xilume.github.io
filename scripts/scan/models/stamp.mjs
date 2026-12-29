/* Round hand stamp, 46 mm: turned handle of varnished beech with a brass ring, base, foam layer, rubber face with raised, mirrored lettering that has been inked.
   Frame: metres, origin at the end of the handle, +z towards the face, +y up as it lies on the sheet; the brass pin on the base marks the top of the imprint. */
import { bake, fbm, fillet, loft, mix, noise, relief, settled, smooth, solid, step, turned, wood } from './hook.mjs';

export const pose = { how: 'lie', turn: -82, roll: 0 };          /* the face looks towards the light and the camera */
const R = 23, FACE = 92, BEECH = { light: [222, 158, 92], dark: [172, 104, 50], ring: 2.7, pores: 0.4 };

export function build(THREE, M) {
  const g = new THREE.Group();
  const varnish = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.26 });
  const turnedWood = (T, look, tint = (c) => c) => bake(THREE, 1024, 1024, (u, v) => { const p = T.at(v), a = u * 2 * Math.PI; return tint(wood(Math.cos(a) * p.r, Math.sin(a) * p.r, p.z, look), p, u); });
  /* handle: a ball for the palm, a waist for the fingers, a foot */
  const H = turned(THREE, smooth(THREE, [[0, 0], [7.5, 1.5], [13.2, 6.6], [15.4, 14.5], [13.6, 23], [9.8, 31], [8.2, 39], [8.8, 47], [11.6, 55], [15.6, 61]], 90, [], [[15.9, 62], [0, 62]]), 80);
  g.add(solid(THREE, H.geo, varnish(turnedWood(H, { ...BEECH, pith: [20, -24] }, (c, p) => c.map((n) => n * (0.93 + 0.07 * step(0, 8, p.z)) * (p.z > 60 ? 0.8 : 1)))), 38));
  /* brass ring between handle and base; it starts where the foot of the handle ends, so that no wood passes through it */
  g.add(solid(THREE, turned(THREE, fillet([[12, 62.02], [16.5, 62.02, 0.7], [17.3, 63.5, 0.9], [16.5, 64.98, 0.7], [12, 64.98]], 6), 72).geo, new THREE.MeshStandardMaterial({ color: 0xc9983c, roughness: 0.24, metalness: 1 })));
  const B = turned(THREE, fillet([[0, 64.4], [15.8, 64.4, 0.5], [17.4, 67, 1.2], [22.2, 71, 2.6], [R + 0.8, 74, 1.4], [R + 0.8, 85, 0.6], [0, 85]], 7), 96);
  /* ink from fingers and from the pad, on the lower half of the rim */
  g.add(solid(THREE, B.geo, varnish(turnedWood(B, { ...BEECH, pith: [30, -14], seed: 4 }, (c, p, u) => mix(c, [34, 44, 128], 0.62 * step(76.5, 84.5, p.z) * step(0.50, 0.66, fbm(Math.cos(u * 6.283) * p.r * 0.10, Math.sin(u * 6.283) * p.r * 0.10, p.z * 0.09) + 0.02 * (p.z - 80))))), 34));
  const pin = solid(THREE, turned(THREE, [[0, 0.7], [1.0, 0.55], [1.7, 0], [1.7, -1], [0, -1]], 24).geo, new THREE.MeshStandardMaterial({ color: 0xe0b65e, roughness: 0.3, metalness: 0.95 })); pin.rotation.x = -Math.PI / 2; pin.position.set(0, (R + 0.8) / 1000, 0.0785); g.add(pin);
  /* foam, then rubber */
  const foam = bake(THREE, 512, 64, (u, v) => { const n = noise(u * 256, v * 32, 1) * 0.6 + 0.4 * noise(u * 120, v * 14, 2); return [58 + 44 * n, 60 + 44 * n, 66 + 44 * n]; });
  g.add(solid(THREE, turned(THREE, fillet([[0, 85], [R - 0.3, 85], [R - 0.7, 87], [R - 0.3, 89], [0, 89]]), 80).geo, new THREE.MeshStandardMaterial({ map: foam, roughness: 0.95 })));
  const INK = [24, 40, 158], RUB = [240, 132, 104];
  const S = turned(THREE, fillet([[0, 89], [R, 89, 0.2], [R, FACE - 0.05, 0.25], [R - 0.6, FACE - 0.05]]), 96);
  g.add(solid(THREE, S.geo, new THREE.MeshStandardMaterial({ map: bake(THREE, 512, 128, (u, v) => { const z = S.at(v).z; return mix(RUB, INK, step(0.42, 0.62, fbm(u * 14, z, 3) + 0.22 * (z - 90.6))); }), roughness: 0.7 })));

  /* the face: lettering is drawn the right way round and then mirrored, as on every stamp */
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.translate(n / 2, n / 2); x.scale(-n / (2 * R), n / (2 * R)); x.strokeStyle = x.fillStyle = '#fff';
  const circle = (r, w) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }; circle(21.4, 1.5); circle(12.9, 0.8);
  x.font = '800 6.2px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const round = (text, from, to) => [...text].forEach((l, i) => { const a = (from + (to - from) * i / (text.length - 1)) * Math.PI / 180, flip = Math.abs(from) > 90; x.save(); x.rotate(a); x.translate(0, -16.9); if (flip) x.rotate(Math.PI); x.fillText(l, 0, 0.3); x.restore(); });
  round('INSPECTED', -74, 74); round('PASSED', 226, 134);
  for (const s of [-1, 1]) { x.save(); x.rotate(s * 105 * Math.PI / 180); x.translate(0, -16.9); x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 1.0 : 2.4; x.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } x.fill(); x.restore(); }
  x.font = '800 13.4px "Arial Black", Arial, sans-serif'; x.fillText('QC', 0, 0.7);
  x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'blur(2px)'; x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, n, n).data, up = (u, v) => d[4 * (Math.min(n - 1, Math.floor((1 - v) * n)) * n + Math.min(n - 1, Math.floor(u * n)))] / 255;
  /* the ground lies deeper and stays the colour of the rubber, with ink only where the pad has touched it; next to the raised lines it is in their shadow */
  const map = bake(THREE, n, n, (u, v) => { const k = up(u, v), s = fbm(u * 18, v * 18, 1), low = mix(RUB, INK, 0.02 + 0.26 * step(0.58, 0.76, s)), top = INK.map((q) => q * (0.72 + 0.5 * s)); return mix(low.map((q) => q * (0.98 - 0.42 * step(0.0, 0.3, k))), top, step(0.3, 0.55, k)); });
  const wet = bake(THREE, n / 2, n / 2, (u, v) => [255, up(u, v) > 0.5 ? 92 + 60 * fbm(u * 30, v * 30, 2) : 190, 0], false);
  const face = new THREE.CircleGeometry((R - 0.45) / 1000, 96); face.translate(0, 0, FACE / 1000);
  g.add(new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map, roughnessMap: wet, roughness: 1, normalMap: relief(THREE, n, n, (u, v) => 6 * up(u, v) + 0.12 * noise(u * 200, v * 200, 3), 0.9) })));
  return settled(THREE, g, 62);
}