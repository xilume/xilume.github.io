/* Shapes for the six open briefs. Same frame as the tools: metres, origin on the mount face, +z from the mount to the far end.
   They stand for a job, not for a product, so they are only ever shown as line drawings. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { lathe, can, crease, buildModule } from '/stage/geo.mjs';

const V2 = (x, y) => new THREE.Vector2(x, y);
const flow = (pts, n = 18) => new THREE.SplineCurve(pts.map((p) => V2(p[0], p[1]))).getPoints(n).map((p) => [p.x, p.y]);
function mesh(geo, mats, name, pos, deg) {
  const m = new THREE.Mesh(crease(geo, deg), mats[name]);
  m.userData.mat = name;
  if (pos) m.position.set(...pos);
  return m;
}
/* a block with rounded upright edges, from z0 to z1 */
export function block(w, d, z0, z1, r = 0.004, edge = 0.0008) {
  const s = new THREE.Shape(), x = w / 2 - edge, y = d / 2 - edge, q = Math.min(r, x, y);
  s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.absarc(x - q, -y + q, q, -Math.PI / 2, 0, false);
  s.lineTo(x, y - q); s.absarc(x - q, y - q, q, 0, Math.PI / 2, false);
  s.lineTo(-x + q, y); s.absarc(-x + q, y - q, q, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + q); s.absarc(-x + q, -y + q, q, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * edge, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, z0 + edge);
  return g;
}
const ring = (r, t, seg = 64) => new THREE.TorusGeometry(r, t, 8, seg);

export const BRIEFS = {
  gripper(M) {
    const g = new THREE.Group();
    g.add(buildModule(M));
    g.add(mesh(lathe(can(0.021, 0.0195, 0.029, 0.001), 48), M, 'graphite'));
    g.add(mesh(block(0.088, 0.050, 0.028, 0.078, 0.009, 0.0014), M, 'shell'));
    g.add(mesh(block(0.080, 0.018, 0.0775, 0.0815, 0.002), M, 'alu'));
    g.add(mesh(block(0.030, 0.0012, 0.044, 0.050, 0.0006, 0.0002), M, 'graphite', [0, 0.0252, 0]));
    for (const s of [-1, 1]) {
      g.add(mesh(block(0.018, 0.026, 0.0812, 0.0935, 0.003), M, 'graphite', [s * 0.0245, 0, 0]));
      const f = new THREE.Shape([V2(s * 0.0335, 0.093), V2(s * 0.0335, 0.103), V2(s * 0.0225, 0.149), V2(s * 0.0165, 0.149), V2(s * 0.0165, 0.093)]);
      const e = new THREE.ExtrudeGeometry(f, { depth: 0.0176, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2 });
      e.rotateX(Math.PI / 2); e.translate(0, 0.0088, 0);
      g.add(mesh(e, M, 'graphite'));
      g.add(mesh(block(0.0026, 0.0168, 0.112, 0.1475, 0.001, 0.0003), M, 'rubber', [s * 0.0148, 0, 0]));
      for (const y of [-0.007, 0.007]) g.add(mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.0008, 6).rotateX(Math.PI / 2), M, 'alu', [s * 0.0245, y, 0.0938]));
    }
    return g;
  },
  brush(M) {
    const g = new THREE.Group();
    g.add(buildModule(M));
    g.add(mesh(lathe([[0, 0.0195], [0.0175, 0.0195], ...flow([[0.0182, 0.021], [0.0178, 0.034], [0.0142, 0.056], [0.0148, 0.076], [0.0168, 0.0862]], 26), [0, 0.0862]], 72), M, 'wood'));
    g.add(mesh(block(0.066, 0.024, 0.086, 0.114, 0.006, 0.0008), M, 'alu'));
    for (const z of [0.0925, 0.1075]) g.add(mesh(block(0.0672, 0.0252, z - 0.0009, z + 0.0009, 0.006, 0.0003), M, 'steel'));
    const N = 25;
    for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) {
      const u = (i + (r % 2 ? 0.5 : 0)) / (N - 1) * 2 - 1;
      if (u > 1) continue;
      const y = (r - 1) * 0.0066, end = 0.166 - 0.004 * u * u - (r === 1 ? 0 : 0.0016), c = new THREE.CylinderGeometry(0.00125, 0.00105, end - 0.1135, 8);
      c.rotateX(Math.PI / 2);
      const m = mesh(c, M, 'bristle', [u * 0.0302 + u * 0.0016, y * 1.05, (end + 0.1135) / 2]);
      m.rotation.y = u * 0.06; m.rotation.x = -(r - 1) * 0.05;
      g.add(m);
    }
    return g;
  },
  turner(M) {
    const g = new THREE.Group();
    g.add(buildModule(M));
    g.add(mesh(lathe([[0, 0.0195], [0.0170, 0.0195], ...flow([[0.0176, 0.021], [0.0172, 0.045], [0.0150, 0.085], [0.0154, 0.120], [0.0128, 0.136]], 30), [0, 0.1375]], 72), M, 'graphite'));
    for (const z of [0.040, 0.049, 0.058]) g.add(mesh(ring(0.0174, 0.0006), M, 'rubber', [0, 0, z]));
    g.add(mesh(lathe([[0, 0.1365], [0.0092, 0.1365], [0.0092, 0.144], [0.0068, 0.147], [0, 0.147]], 40), M, 'alu'));
    g.add(mesh(block(0.0105, 0.0036, 0.146, 0.222, 0.0016, 0.0005), M, 'steel'));
    const s = new THREE.Shape();
    s.moveTo(-0.006, 0.214); s.bezierCurveTo(-0.010, 0.226, -0.032, 0.222, -0.0350, 0.234);
    s.lineTo(-0.0405, 0.300); s.quadraticCurveTo(-0.0405, 0.305, -0.0355, 0.305); s.lineTo(0.0355, 0.305); s.quadraticCurveTo(0.0405, 0.305, 0.0405, 0.300);
    s.lineTo(0.0350, 0.234); s.bezierCurveTo(0.032, 0.222, 0.010, 0.226, 0.006, 0.214); s.closePath();
    for (let k = -1.5; k <= 1.5; k++) {
      const h = new THREE.Path(), x0 = k * 0.0148, x1 = k * 0.0164, r = 0.0030;
      h.moveTo(x0 - r, 0.246); h.absarc(x0, 0.246, r, Math.PI, 2 * Math.PI, false); h.lineTo(x1 + r, 0.287); h.absarc(x1, 0.287, r, 0, Math.PI, false); h.closePath();
      s.holes.push(h);
    }
    const p = new THREE.ExtrudeGeometry(s, { depth: 0.0016, bevelEnabled: false, curveSegments: 14 });
    p.rotateX(Math.PI / 2); p.translate(0, 0.0008, 0);
    const a = p.attributes.position;                              /* the blade leans forward a little after the neck */
    for (let i = 0; i < a.count; i++) { const u = Math.max(0, a.getZ(i) - 0.218) / 0.087; a.setY(i, a.getY(i) + 0.020 * u); }
    g.add(mesh(p, M, 'steel', null, 20));
    return g;
  },
  suction(M) {
    const g = new THREE.Group();
    g.add(buildModule(M));
    g.add(mesh(lathe(can(0.0205, 0.0195, 0.046, 0.0016), 64), M, 'shell'));
    g.add(mesh(ring(0.0206, 0.0007), M, 'graphite', [0, 0, 0.0335]));
    g.add(mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.012, 6).rotateZ(Math.PI / 2), M, 'alu', [0.0245, 0, 0.0365]));
    g.add(mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.016, 28).rotateZ(Math.PI / 2), M, 'graphite', [0.0365, 0, 0.0365]));
    g.add(mesh(lathe(can(0.0110, 0.0455, 0.056, 0.0008), 6), M, 'alu'));
    g.add(mesh(lathe(can(0.0066, 0.0555, 0.072, 0.0006), 40), M, 'steel'));
    const c = [[0, 0.070], [0.0120, 0.070], [0.0132, 0.0712], [0.0132, 0.0765]];
    for (let k = 0; k < 2; k++) { const z = 0.0765 + k * 0.0105; c.push(...flow([[0.0135, z], [0.0215, z + 0.0032], [0.0222, z + 0.0050], [0.0150, z + 0.0086], [0.0140, z + 0.0100]], 14)); }
    c.push(...flow([[0.0142, 0.0982], [0.0180, 0.1020], [0.0262, 0.1082], [0.0272, 0.1096]], 12), [0.0262, 0.1100], [0, 0.1100]);
    g.add(mesh(lathe(c, 96), M, 'rubber'));
    return g;
  },
  soldering(M) {
    const g = new THREE.Group();
    g.add(buildModule(M));
    g.add(mesh(lathe([[0, 0.0195], [0.0165, 0.0195], ...flow([[0.0172, 0.021], [0.0170, 0.040], [0.0148, 0.066], [0.0132, 0.088], [0.0150, 0.104], [0.0136, 0.112]], 34), [0, 0.1125]], 72), M, 'graphite'));
    for (let k = 0; k < 6; k++) g.add(mesh(ring(0.0151 - k * 0.00036, 0.0007), M, 'rubber', [0, 0, 0.0645 + k * 0.0046]));
    g.add(mesh(lathe([[0, 0.112], [0.0098, 0.112], [0.0098, 0.1165], [0.0076, 0.1195], [0, 0.1195]], 44), M, 'alu'));
    g.add(mesh(lathe(can(0.0050, 0.119, 0.158, 0.0004), 36), M, 'steel'));
    for (let k = 0; k < 4; k++) for (const s of [0, 1]) g.add(mesh(block(0.0014, 0.0003, 0.1245 + k * 0.0078, 0.1295 + k * 0.0078, 0.0004, 0.0001), M, 'rubber', [s ? 0.0021 : -0.0021, 0.0045, 0]));
    g.add(mesh(lathe([[0, 0.157], [0.0062, 0.157], [0.0062, 0.1635], [0.0046, 0.165], [0, 0.165]], 6), M, 'alu'));
    g.add(mesh(lathe([[0, 0.1645], [0.0031, 0.1645], [0.0031, 0.1770], [0.0006, 0.1920], [0, 0.1922]], 32), M, 'gold'));
    return g;
  },
  pipette(M) {
    const g = new THREE.Group();
    g.add(buildModule(M));
    g.add(mesh(lathe(can(0.0165, 0.0195, 0.027, 0.001), 48), M, 'graphite'));
    g.add(mesh(lathe([[0, 0.0265], [0.0190, 0.0265], ...flow([[0.0200, 0.0275], [0.0208, 0.034], [0.0200, 0.066], [0.0166, 0.100], [0.0126, 0.128], [0.0098, 0.139]], 34), [0, 0.1400]], 88), M, 'shell'));
    g.add(mesh(block(0.0112, 0.0024, 0.040, 0.066, 0.0022, 0.0006), M, 'graphite', [0, 0.0206, 0]));
    for (let k = 0; k < 3; k++) g.add(mesh(block(0.0064, 0.0012, 0.0435 + k * 0.0072, 0.0480 + k * 0.0072, 0.0008, 0.0002), M, 'index', [0, 0.0218, 0]));
    g.add(mesh(block(0.0046, 0.0052, 0.070, 0.150, 0.0012, 0.0005), M, 'graphite', [0.0172, 0, 0]));
    g.add(mesh(lathe([[0, 0.139], [0.0086, 0.139], [0.0086, 0.143], [0.0062, 0.146], [0.0052, 0.176], [0, 0.1762]], 48), M, 'shell'));
    g.add(mesh(lathe([[0, 0.172], [0.0068, 0.172], [0.0068, 0.1785], [0.0060, 0.1795], [0.0042, 0.206], [0.0011, 0.2320], [0, 0.2322]], 48), M, 'lens'));
    for (const z of [0.186, 0.1935]) g.add(mesh(ring(0.0056 - (z - 0.186) * 0.06, 0.00022, 44), M, 'lens', [0, 0, z]));
    return g;
  }
};
