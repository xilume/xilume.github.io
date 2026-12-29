/* Soft gripper: four cast silicone fingers with air chambers on their backs, bolted to a printed hub.
   Air comes through one hose at the side; from the hub a short tube goes to the root of every finger. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, buildModule, V3, PI, mesh, printed, plain, picture, loft, wire, aim, screw, box } from './gripper.mjs';

export const pose = { how: 'stand', turn: -14 };

/* one finger in the plane x (outwards), z (up); y is its width. The flat side looks to the middle, the chambers look outwards */
function finger() {
  const path = new THREE.CatmullRomCurve3([[0.0350, 0.0668], [0.0375, 0.080], [0.0420, 0.104], [0.0400, 0.130], [0.0300, 0.152], [0.0205, 0.164]].map((p) => V3(p[0], 0, p[1])));
  const rings = [], uv = [], C = 8, n = 22, stops = [[0, 0], [0.04, 0.35], [0.10, 0.93], [0.17, 1], [0.68, 1], [0.75, 0.93], [0.81, 0.35], [0.85, 0]];
  const add = (t, up, k = 1) => {
    const o = path.getPointAt(Math.min(1, t)), d = path.getTangentAt(Math.min(1, t)), out = V3(d.z, 0, -d.x), taper = 1 - 0.24 * t;
    const w = (0.0096 + 0.0014 * up) * taper * k, th = (0.0066 + 0.0084 * up) * taper * k, r = Math.min(0.0026, w * 0.9, th * 0.45), ring = [];
    const mid = 0.003 * taper * (1 - k);
    for (let i = 0; i < n; i++) {          /* rounded rectangle, starting in the middle of the flat side */
      const a = -PI / 2 + (i / n) * 2 * PI, cx = Math.cos(a), cy = Math.sin(a), p = 0.32;
      const x = -Math.sign(cx) * Math.abs(cx) ** p * w, y = (Math.sign(cy) * Math.abs(cy) ** p * 0.5 + 0.5) * th;
      ring.push(V3(o.x + out.x * (y + mid), x, o.z + out.z * (y + mid)));
      const s = 1 - Math.abs(2 * i / n - 1); uv.push(s, t);
    }
    rings.push(ring);
  };
  add(0, 0.55); add(0.135, 0.55); add(0.15, 0);
  for (let c = 0; c < C; c++) for (const [u, h] of stops) add(0.165 + (c + u) / C * 0.745, h * (0.92 + 0.08 * Math.cos(c)));
  for (const [t, k, up] of [[0.918, 1, 0.46], [0.955, 1, 0.50], [0.978, 0.95, 0.48], [0.992, 0.82, 0.44], [1, 0.55, 0.38]]) add(t, up, k);          /* a solid, blunt tip */
  const g = loft(rings);
  uv.push(0, 0, 0.5, 1); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const skin = () => { const m = new THREE.MeshPhysicalMaterial({
  map: picture(64, 1024, (c, w, h) => {          /* thin edges let light through and look yellow, thick parts are deep orange */
    const top = (t) => h - t * h;
    c.fillStyle = '#e8590c'; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 8; k++) {
      const a = 0.165 + k / 8 * 0.745, b = 0.745 / 8, g = c.createLinearGradient(0, top(a), 0, top(a + b));
      for (const [u, q] of [[0, '#e0560a'], [0.09, '#ff8a1e'], [0.16, '#ffb04c'], [0.28, '#ff962c'], [0.58, '#ff962c'], [0.69, '#ffb04c'], [0.77, '#ff8a1e'], [0.86, '#e0560a'], [1, '#e0560a']]) g.addColorStop(u, q);
      c.fillStyle = g; c.fillRect(0, top(a + b), w, b * h + 1);
    }
    const s = c.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(244,122,30,0.85)'); s.addColorStop(0.3, 'rgba(244,122,30,0.45)'); s.addColorStop(0.5, 'rgba(244,122,30,0)'); c.fillStyle = s; c.fillRect(0, 0, w, h);
    const e = c.createLinearGradient(0, 0, 0, h * 0.1); e.addColorStop(0, '#ffb152'); e.addColorStop(1, 'rgba(255,150,50,0)'); c.fillStyle = e; c.fillRect(0, 0, w, h * 0.1);
  }), roughness: 0.44, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffc27a)          /* the light that goes through thin silicone is painted into the picture, so the look survives the .glb */
}); m.map.wrapS = m.map.wrapT = THREE.ClampToEdgeWrapping; return m; };

export function build(_, M) {
  const g = new THREE.Group(), put = (...a) => g.add(mesh(...a));
  const white = printed(0xeeece4, { layers: 30, tile: 0.018, deep: 1.3, roughness: 0.6, uneven: 0.035 }), grey = printed(0x3b4046, { layers: 30, tile: 0.018, seed: 8, uneven: 0.07 }), silicone = skin(), air = plain(0x1f6fd0, 0.3), dark = plain(0x0b0c0e, 0.7), zinc = plain(0xc6cacf, 0.32, 0.9), black = plain(0x17191c, 0.45), brass = plain(0xc9a050, 0.3, 0.95);
  g.add(buildModule(M));

  /* hub: round where it sits on the module, four lobes where the fingers are */
  const rings = [], n = 112;
  for (const [z, r, k] of [[0.0195, 0.0272, 0], [0.0200, 0.0280, 0], [0.0265, 0.0280, 0], [0.0300, 0.0284, 0.02], [0.0350, 0.0300, 0.14], [0.0410, 0.0322, 0.42], [0.0470, 0.0340, 0.75], [0.0520, 0.0350, 0.96], [0.0550, 0.0352, 1], [0.0668, 0.0352, 1], [0.0678, 0.0344, 1]])
    rings.push(Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, l = r + k * 0.0145 * (0.5 + 0.5 * Math.cos(4 * a)) ** 1.5; return V3(Math.cos(a) * l, Math.sin(a) * l, z); }));
  put(loft(rings), white, { deg: 40 });
  for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2, s = screw(0.0027, 0.0024, zinc, dark); s.position.set(Math.cos(a) * 0.0262, Math.sin(a) * 0.0262, 0.0676); g.add(s); }
  /* the palm: a cap over the air chamber */
  put(lathe([[0, 0.067], [0.0185, 0.067], [0.0185, 0.0702], [0.0175, 0.0714], [0.0110, 0.0720], [0.0104, 0.0712], [0, 0.0712]], 48), grey);
  put(lathe(can(0.0062, 0.0705, 0.0755, 0.0007), 6), brass);

  for (let k = 0; k < 4; k++) {
    const f = new THREE.Group(), add = (...a) => f.add(mesh(...a)); f.rotation.z = k * PI / 2; g.add(f);
    add(finger(), silicone, { deg: 52, keep: true });
    /* the root is held between the hub and a clamp with two screws */
    add(box(0.0060, 0.0270, 0.0655, 0.0790, 0.0022, 0.0007), grey, { pos: [0.0332, 0, 0] });
    add(box(0.0062, 0.0270, 0.0655, 0.0800, 0.0022, 0.0007), grey, { pos: [0.0478, 0, 0] });
    for (const y of [-0.0122, 0.0122]) { add(box(0.0150, 0.0028, 0.0655, 0.0785, 0.0008, 0.0004), grey, { pos: [0.0395, y, 0] }); const s = screw(0.0022, 0.0020, zinc, dark); aim(s, [0.0508, y * 0.72, 0.0755], [1, 0, 0]); f.add(s); }
    /* air tube from the hub to the root */
    add(lathe(can(0.0030, 0, 0.0060, 0.0005), 16).rotateY(PI / 2), black, { pos: [0.0490, 0, 0.0692] });
    add(lathe(can(0.0030, 0, 0.0060, 0.0005), 16).rotateY(PI / 2), black, { pos: [0.0395, 0, 0.0475] });
    add(wire([[0.0530, 0, 0.0692], [0.0595, 0, 0.0688], [0.0640, 0, 0.0620], [0.0610, 0, 0.0525], [0.0530, 0, 0.0480], [0.0440, 0, 0.0475]], 0.0020, 28, 10), air);
  }

  /* supply: push-in elbow low on the hub, the hose runs down to the paper */
  const a = -2.36, dir = [Math.cos(a), Math.sin(a), 0], P = (r, z, b = a) => [Math.cos(b) * r, Math.sin(b) * r, z];
  g.add(aim(mesh(lathe(can(0.0052, 0, 0.0040, 0.0005), 6), brass), P(0.0268, 0.0262), dir));
  g.add(aim(mesh(lathe(can(0.0056, 0, 0.0135, 0.0008), 24), black), P(0.0305, 0.0262), dir));
  g.add(aim(mesh(lathe([[0.0033, 0], [0.0050, 0], [0.0050, 0.0016], [0.0033, 0.0016]], 20), air), P(0.0440, 0.0262), dir));
  put(wire([P(0.042, 0.0262), P(0.056, 0.0258), P(0.070, 0.0200), P(0.081, 0.0092, a + 0.05), P(0.094, 0.0020, a + 0.16), P(0.105, 0.0006, a + 0.36), P(0.108, 0.0004, a + 0.62), P(0.104, 0.0006, a + 0.86)], 0.0030, 80, 14), air);
  const e = P(0.1045, 0.0004, a + 0.84), d = [0.93, 0.36, 0];
  const plug = aim(mesh(lathe([[0, 0], [0.0046, 0], [0.0046, 0.0100], [0.0040, 0.0106], [0.0040, 0.0140], [0.0032, 0.0145], [0.0032, 0.0200], [0, 0.0200]], 24), black), [e[0], e[1], 0.0018], d);
  plug.updateMatrix(); plug.geometry.applyMatrix4(plug.matrix); plug.position.set(0, 0, 0); plug.quaternion.identity(); g.add(plug);          /* turned in place, so that its box is exact and the tool stands on the paper */
  return g;
}
