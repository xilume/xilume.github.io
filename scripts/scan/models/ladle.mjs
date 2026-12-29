/* Soup ladle, 0.15 litre, 26 cm: moulded in one piece from nylon. A round bowl with a thick lip, a handle that flows out of its back in a swan neck, an eye to hang it up.
   Origin at the end of the handle, +z towards the bowl, y up. */
import { mm, plate, bent, settle, range, grain, moulded, outline, through } from './kitchen-turner.mjs';

export const pose = { how: 'lie', turn: 6, roll: 0 };

export function build(THREE, M) {
  const tool = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); tool.add(o); return o; };
  const RED = '#c22a1c', skin = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.66, metalness: 0, normalMap: grain(THREE), normalScale: new THREE.Vector2(0.18, 0.18) });
  const body = skin(moulded(THREE, { base: RED, seed: 43 })), shell = skin(moulded(THREE, { base: RED, seed: 77, w: 1024, h: 1024, draw(g, w, h) { g.fillStyle = '#8a1a12'; g.fillRect(0, 0, w, h * 0.45); for (const [v, t] of [[0.68, 9], [0.80, 8]]) { g.fillStyle = 'rgba(66,8,4,.85)'; g.fillRect(0, h * (1 - v), w, t); } } }));

  const parts = [[142, 0], [34, -48], [9, 0], [38, 55]].map(([l, a]) => [l * mm, a]), total = parts.reduce((n, p) => n + p[0], 0), line = bent(parts, 0, 0), R = 43 * mm;
  const wide = [[13, 13.6], [26, 14.4], [52, 11.8], [84, 11], [120, 9.6], [150, 9], [180, 9.8], [204, 13], [215, 15]], h = outline(THREE, wide, { far: 'round' }), eye = new THREE.Path();
  eye.absellipse(0, 20 * mm, 6.2 * mm, 10 * mm, 0, 2 * Math.PI, false, 0); h.holes.push(eye);
  const deep = through([[0, 0.52], [34, 0.56], [62, 0.95], [100, 0.95], [146, 0.84], [184, 0.55], [226, 0.14]]), wrap = through([[182, 0], [202, 1]]);
  const half = through(wide), round = (x, p) => Math.sqrt(1 - 0.72 * Math.min(1, (x / mm / half(p / mm)) ** 2));      /* oval in section */
  add(plate(THREE, h, { thick: 14 * mm, edge: 3.2 * mm, steps: 3, curve: 12, sharp: 60, cutS: range(38, 226, 30).map((v) => v * mm + 1e-6), cutX: [-9.6, -7.6, -5, -2, 2, 5, 7.6, 9.6].map((v) => v * mm + 3e-6),
    warp: ([x, y, p]) => { const c = line(p), d = y * deep(p / mm) * round(x, p) + wrap(p / mm) * 0.9 * (R - Math.sqrt(R * R - x * x)); return [x, c.y + d * Math.cos(c.a), c.z - d * Math.sin(c.a)]; },
    uv: ([x, , p]) => [x / (32 * mm) + 0.5, p / total] }), body);

  /* the bowl: outside a half ball with a short collar, 2.6 mm thick, a round lip */
  const at = line(total - 38 * mm), w = 2.6 * mm, up = new THREE.Vector3(0, Math.cos(at.a), -Math.sin(at.a)), axis = new THREE.Vector3(0, -Math.sin(at.a), -Math.cos(at.a)), centre = new THREE.Vector3(0, at.y, at.z).addScaledVector(up, R + 1 * mm), collar = 4 * mm, q = [], D = Math.PI / 180;
  range(-90, 0, 40).forEach((a) => q.push([Math.cos(a * D) * R, Math.sin(a * D) * R * 0.86])); q.push([R, collar * 0.7]);
  range(-60, 210, 16).forEach((a) => q.push([R - 0.7 * mm + Math.cos(a * D) * 2.3 * mm, collar + 2 * mm + Math.sin(a * D) * 2.3 * mm]));
  q.push([R - w, collar * 0.4]); range(0, -90, 40).forEach((a) => q.push([Math.max(0, Math.cos(a * D) * (R - w)), Math.sin(a * D) * (R * 0.86 - w)]));
  const bowl = add(new THREE.LatheGeometry(q.map(([x, y]) => new THREE.Vector2(Math.max(1e-6, x), y)), 80), shell); bowl.position.copy(centre); bowl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  return settle(THREE, tool, 170 * mm);
}