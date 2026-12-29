/* Hand brush, 28 cm: block and handle in one piece of oiled beech, four rows of drilled holes, horsehair and plant fibre punched in tufts and trimmed level.
   Origin at the end of the handle, +z towards the front of the block, bristles down (-y). It stands on its bristles. */
import { mm, noise, plate, creased, range, wood, bake } from './kitchen-turner.mjs';

export const pose = { how: 'lie', turn: 48, roll: 0 };          /* along the diagonal: the handle must not hang over the edge of the sheet */

/* hair: across the tones of single hairs, along the hair from the dark root (v = 0) to the lighter tip */
function hair(THREE) {
  const c = document.createElement('canvas'), W = c.width = 256, H = c.height = 128, g = c.getContext('2d'), r = noise(41), tones = ['#3d2b1f', '#4d3524', '#5d4029', '#2c211a', '#6f4d30', '#876240', '#45301f', '#51382a', '#a5855a', '#1f1814', '#3a2a20', '#7a5636'];
  for (let x = 0; x < W; x += 2) { g.fillStyle = tones[Math.floor(r() * tones.length)]; g.fillRect(x, 0, 2, H); }
  const a = g.createLinearGradient(0, 0, 0, H); a.addColorStop(0, 'rgba(214,170,118,.34)'); a.addColorStop(0.35, 'rgba(120,80,50,.06)'); a.addColorStop(1, 'rgba(12,8,5,.5)'); g.fillStyle = a; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

export function build(THREE, M) {
  const tool = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); tool.add(o); return o; }, r = noise(1234);
  const beech = new THREE.MeshStandardMaterial({ map: wood(THREE, { worn: 24 }), roughness: 0.55 }), fibre = new THREE.MeshStandardMaterial({ map: hair(THREE), roughness: 0.8, side: THREE.DoubleSide });
  const step = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };

  /* block and handle: outline from above, all edges rounded, the handle thinner and lifted */
  const s = new THREE.Shape(), side = new THREE.SplineCurve([[13.2, 12], [12.4, 32], [10.6, 58], [11.2, 88], [13.6, 106], [18.6, 119], [21.4, 130], [22, 146], [22, 200], [21.8, 262]].map(([x, z]) => new THREE.Vector2(x * mm, z * mm))).getPoints(56);
  s.moveTo(0, 0); s.bezierCurveTo(8 * mm, 0, 13 * mm, 3.5 * mm, side[0].x, side[0].y); side.slice(1).forEach((p) => s.lineTo(p.x, p.y)); s.bezierCurveTo(21.6 * mm, 276 * mm, 17 * mm, 282 * mm, 0, 282 * mm);
  s.bezierCurveTo(-17 * mm, 282 * mm, -21.6 * mm, 276 * mm, -side.at(-1).x, side.at(-1).y); side.slice(0, -1).reverse().forEach((p) => s.lineTo(-p.x, p.y)); s.bezierCurveTo(-13 * mm, 3.5 * mm, -8 * mm, 0, 0, 0);
  const eye = new THREE.Path(); eye.absarc(0, 15 * mm, 3.2 * mm, 0, 2 * Math.PI, false); s.holes.push(eye);
  const lift = (z) => 12 * mm * (1 - step((z - 0.004) / 0.128)) ** 1.1, slim = (z) => 0.78 + 0.22 * step((z - 0.085) / 0.045);
  add(plate(THREE, s, { thick: 21 * mm, edge: 4.6 * mm, steps: 6, curve: 16, sharp: 50, cutS: range(24, 134, 24).map((v) => v * mm + 1e-6), warp: ([x, y, z]) => [x, y * slim(z) + lift(z), z], uv: ([x, y, z]) => [(x + y * 0.8) / (74 * mm) + 0.5, z / (150 * mm)] }), beech);

  /* tufts: a dense bundle each, and single hairs around it, spread a little towards the outside, with the bend of use */
  const tris = [], uvs = [], ROWS = 4, COLS = 17, LONG = 47;
  const tube = (path, rad, n, u, wide) => { for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j < n; j++) {
    const at = (q, m) => { const t = m / n * 2 * Math.PI; return [path[q][0] + Math.cos(t) * rad[q], path[q][1], path[q][2] + Math.sin(t) * rad[q]]; }, V = (q) => path[q][3], a = at(i, j), b = at(i, (j + 1) % n), c = at(i + 1, (j + 1) % n), d = at(i + 1, j), U = (m) => u + m / n * wide;
    tris.push([a, b, c], [a, c, d]); uvs.push([[U(j), V(i)], [U(j + 1), V(i)], [U(j + 1), V(i + 1)]], [[U(j), V(i)], [U(j + 1), V(i + 1)], [U(j), V(i + 1)]]); } };
  for (let a = 0; a < ROWS; a++) for (let b = 0; b < COLS; b++) {
    const x0 = (a - (ROWS - 1) / 2) * 10.2, z0 = 134 + b * 8.7 + (a % 2 ? 0 : 1.6), out = (a - (ROWS - 1) / 2) * 3.0, fore = (b / (COLS - 1) - 0.5) ** 3 * 44;
    const lean = (t) => [out * t ** 1.6, fore * t ** 1.6 + 1.1 * t * t], put = (dx, dz, t, len) => { const [lx, lz] = lean(t); return [(x0 + dx + lx) * mm, (-9.8 - len * t) * mm, (z0 + dz + lz) * mm, t]; };
    /* the body of the tuft ends inside it and is closed to a point, so that only single hairs are seen at the trimmed face */
    const n = 6; for (let k = 0; k < 4; k++) { const q = k * 2.1 + r(), d = k ? 1.8 : 0, l = LONG - 5 - r() * 4; tube([0, 0.5, 0.94, 1].map((t) => put(Math.cos(q) * d * (1 + t * 0.55), Math.sin(q) * d * (1 + t * 0.55), t, l)), [1.5, 1.7, 1.25, 0.05].map((v) => v * mm), n, r(), 0.16); }
    for (let k = 0; k < 41; k++) { const q = r() * 6.28, d = 3 * Math.sqrt(0.25 + 0.75 * r()), l = LONG - (r() ** 3) * 5, w = (r() - 0.5) * 2.4, e = (r() - 0.5) * 2.4, g = 1.55 + r() * 0.2; tube([0, 0.55, 1].map((t) => put(Math.cos(q) * d * (1 + t * (g - 1)) + w * t * t, Math.sin(q) * d * (1 + t * (g - 1)) + e * t * t, t, l)), [0.26, 0.24, 0.13].map((v) => v * mm), 3, r(), 0.006); }
  }
  add(creased(THREE, tris, uvs, 80), fibre);
  return bake(THREE, tool);
}