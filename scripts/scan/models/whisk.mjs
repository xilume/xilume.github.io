/* Balloon whisk, 28 cm: four loops of spring wire in a thick coat of silicone, 5.2 mm across, set in a moulded handle with a soft grip.
   Origin at the end of the handle, +z towards the balloon. It lies on the balloon and the end of the handle. */
import { mm, settle, grain, moulded } from './kitchen-turner.mjs';

export const pose = { how: 'lie', turn: 6, roll: 0 };

export function build(THREE, M) {
  const tool = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); tool.add(o); return o; };
  const GREEN = '#86a60a', GRIP = '#2f3d1c', END = 128;
  const skin = (o) => new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0, ...o });
  const silicone = skin({ color: new THREE.Color(GREEN) });
  const body = skin({ map: moulded(THREE, { base: GREEN, seed: 19, w: 512, h: 1024, draw(g, w, h) { const y = (p) => h * (1 - p / END); g.fillStyle = GRIP; g.fillRect(0, y(100), w, y(20) - y(100)); g.fillStyle = 'rgba(8,24,8,.8)'; g.fillRect(0, y(100) - 3, w, 6); g.fillRect(0, y(20) - 3, w, 6); } }), normalMap: grain(THREE), normalScale: new THREE.Vector2(0.18, 0.18) });
  const smooth = (list, n) => new THREE.SplineCurve(list.map((p) => new THREE.Vector2(...p))).getPoints(n).map((p) => [p.x, p.y]);
  /* handle: round in section, a flare at the end, palm swell, waist, a collar in which the loops stand */
  const prof = [[0, 0], ...smooth([[4, 0.1], [9, 1.6], [12.6, 6], [13.4, 12], [12.8, 20], [13.2, 34], [14, 52], [13, 74], [11.4, 92], [11.6, 104], [14, 116], [14.6, 122]], 70), [14.2, 125.4], [12.6, 127.4], [10, 128], [0, 128]];
  const lathe = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(Math.max(1e-6, r * mm), z * mm)), 56), uv = lathe.attributes.uv, pos = lathe.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / (END * mm));
  add(lathe, body).rotation.x = Math.PI / 2;
  const N = 4, half = [[9, 118], [9.6, 130], [13.6, 148], [21, 172], [28.6, 198], [33.4, 222], [33.6, 242], [27.6, 260], [16, 271], [6, 275]];
  for (let i = 0; i < N; i++) {
    const a = i * Math.PI / N + 0.35, k = 1 - i * 0.031, p = (r, z) => new THREE.Vector3(Math.cos(a) * r * mm, Math.sin(a) * r * mm, (z < 134 ? z : 134 + (z - 134) * k) * mm);
    const pts = [...half.map(([r, z]) => p(r, z)), p(0, 276), ...half.slice().reverse().map(([r, z]) => p(-r, z))];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 120, 2.6 * mm, 14), silicone);
  }
  /* the plug that holds the loops: a cone of silicone between them, so that no batter gets into the handle */
  add(new THREE.LatheGeometry([[9.6, 126], [9.8, 131], [9.4, 137], [8.2, 143], [6, 148.5], [3, 152], [0, 153]].map(([x, y]) => new THREE.Vector2(Math.max(1e-6, x * mm), y * mm)), 40), silicone).rotation.x = Math.PI / 2;
  return settle(THREE, tool, 130 * mm);
}