/* Pipette: a slim single-channel pipette held by its neck in a milled frame; a small stepper with a lead screw moves a crosshead that presses
   first the plunger and, at the end of its travel, the ejector. Drawn in millimetres and turned into metres at the end. Frame as in stage/geo.mjs. */
import { lathe, crease, buildModule } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 34 };

export function build(THREE, M) {
  const g = new THREE.Group(), PI = Math.PI;
  let into = g;          /* the group new parts go into */
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, pos, rot, to = into, deg) => { const m = new THREE.Mesh(deg === 0 ? geo : crease(geo, deg), mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); to.add(m); return m; };
  const picture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const rect = (w, h, r, x = 0, y = 0, S = THREE.Shape) => { const s = new S(), a = w / 2, b = h / 2; s.moveTo(x - a + r, y - b); s.lineTo(x + a - r, y - b); s.absarc(x + a - r, y - b + r, r, -PI / 2, 0); s.lineTo(x + a, y + b - r); s.absarc(x + a - r, y + b - r, r, 0, PI / 2); s.lineTo(x - a + r, y + b); s.absarc(x - a + r, y + b - r, r, PI / 2, PI); s.lineTo(x - a, y - b + r); s.absarc(x - a + r, y - b + r, r, PI, PI * 1.5); return s; };
  const plate = (s, t, e = 0.35, seg = 10) => { const x = new THREE.ExtrudeGeometry(s, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: seg }); x.translate(0, 0, e); return x; };
  const octagon = (w, c) => new THREE.Shape([[-w + c, -w], [w - c, -w], [w, -w + c], [w, w - c], [w - c, w], [-w + c, w], [-w, w - c], [-w, -w + c]].map((p) => new THREE.Vector2(...p)));
  /* a skin over rounded rectangles stacked along z. Each: [z, y of the middle, half width, half depth, corner radius]; u once round (front at 0.75), v along z */
  const loft = (sec, steps = 5) => {
    const rows = [], K = 8, E = 4, pos = [], uv = [], idx = [];
    for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < steps || (i === sec.length - 2 && j === steps); j++) {
      const t = j / steps, p = [sec[Math.max(0, i - 1)], sec[i], sec[i + 1], sec[Math.min(sec.length - 1, i + 2)]], a = 2 * t ** 3 - 3 * t * t + 1;
      rows.push(p[1].map((_, k) => a * p[1][k] + (t ** 3 - 2 * t * t + t) * (p[2][k] - p[0][k]) / 2 + (1 - a) * p[2][k] + (t ** 3 - t * t) * (p[3][k] - p[1][k]) / 2));
    }
    const z0 = sec[0][0], L = sec[sec.length - 1][0] - z0; let n = 0;
    for (const [z, y, w, h, r0] of rows) {
      const r = Math.min(r0, w, h), pts = [];
      /* starts in the middle of the +x side, so that the seam of the picture is there */
      const corner = [[w - r, h - r], [-w + r, h - r], [-w + r, -h + r], [w - r, -h + r]];
      for (let k = 0; k <= E; k++) pts.push([w, (h - r) * k / E]);
      for (let q = 0; q < 4; q++) {
        for (let k = 1; k <= K; k++) { const b = (q + k / K) * PI / 2; pts.push([corner[q][0] + r * Math.cos(b), corner[q][1] + r * Math.sin(b)]); }
        const s = pts[pts.length - 1], b = (q + 1) * PI / 2, e = q < 3 ? [corner[q + 1][0] + r * Math.cos(b), corner[q + 1][1] + r * Math.sin(b)] : [w, 0];
        for (let k = 1; k <= E; k++) pts.push([s[0] + (e[0] - s[0]) * k / E, s[1] + (e[1] - s[1]) * k / E]);
      }
      n = pts.length; let total = 0; const at = pts.map((p, k) => (total += k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0));
      pts.forEach((p, k) => { pos.push(p[0], y + p[1], z); uv.push(at[k] / total, (z - z0) / L); });
    }
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
    for (const i of [0, rows.length - 1]) { const m = pos.length / 3; pos.push(0, rows[i][1], rows[i][0]); uv.push(0.02, 0.02); for (let k = 0; k < n - 1; k++) { if (i) idx.push(i * n + k, i * n + k + 1, m); else idx.push(k + 1, k, m); } }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx); return b;
  };

  const alu = std({ color: 0xb3b8bf, roughness: 0.46, metalness: 0.9 }), steel = std({ color: 0xd3d7dc, roughness: 0.24, metalness: 1 }), dark = std({ color: 0x141518, roughness: 0.6 }), motor = std({ color: 0x1c1e22, roughness: 0.46, metalness: 0.3 });
  const iron = std({ color: 0x8b9097, roughness: 0.5, metalness: 0.9 }), brass = std({ color: 0xd6a84c, roughness: 0.32, metalness: 1 });
  const white = std({ color: 0xf3f4f3, roughness: 0.32 }), teal = std({ color: 0x0e9aa7, roughness: 0.36 }), grey = std({ color: 0xc3c8cc, roughness: 0.4 });
  const screw = (r, pos, rot, mat = steel) => { const s = new THREE.Group(); add(lathe([[0, 0], [r, 0], [r, r * 0.95], [r * 0.88, r * 1.1], [0, r * 1.1]], 24), mat, null, null, s); add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.1, 6).rotateX(PI / 2), dark, [0, 0, r * 1.1 + 0.02], null, s); s.position.set(...pos); if (rot) s.rotation.set(...rot); into.add(s); };

  /* ----- flange and stepper ----- */
  add(lathe([[0, 19.5], [26.6, 19.5], [27.4, 20.3], [27.4, 25.2], [26.6, 26], [0, 26]], 96), alu);
  for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; screw(2.2, [Math.cos(a) * 22.6, Math.sin(a) * 22.6, 26]); }
  add(plate(octagon(14, 2.2), 7, 0.5), motor, [0, 0, 26]);
  add(plate(octagon(13.6, 3), 8, 0.2), iron, [0, 0, 32]);
  for (let k = 1; k < 3; k++) add(plate(octagon(13.68, 3.05), 0.35, 0.05), dark, [0, 0, 32 + k * 2.6]);
  add(plate(octagon(14, 2.2), 7, 0.5), motor, [0, 0, 39]);
  const upper = new THREE.Group(); upper.position.z = -9; g.add(upper); into = upper;

  /* ----- frame: two milled plates on two ground pillars ----- */
  const TOP = 55, NECK = 91, PX = 18;
  add(plate(rect(46, 32, 5), 6, 0.5), alu, [0, 0, TOP]);
  const jaw = rect(46, 38, 6); jaw.holes.push(rect(1.4, 9, 0.6, 0, -15.4, THREE.Path));
  add(plate(jaw, 9, 0.6), alu, [0, 0, NECK]);
  for (const s of [-1, 1]) {
    add(lathe([[0, TOP + 5], [3, TOP + 5], [3, NECK + 1], [0, NECK + 1]], 32), steel, [s * PX, 0, 0]);
    screw(2.6, [s * PX, 0, NECK + 9]);
    screw(2.1, [s * 10.5, 10.5, TOP + 6]); screw(2.1, [s * 10.5, -10.5, TOP + 6]);
  }
  screw(2.3, [23, -14, NECK + 4.5], [0, PI / 2, 0]);
  /* lead screw, nut and crosshead */
  const th = [[0, TOP + 5]]; for (let z = TOP + 5; z < 74; z += 1.5) th.push([2.5, z], [3.2, z + 0.5], [3.2, z + 0.8], [2.5, z + 1.3]); th.push([2.5, 74], [0, 74]);
  add(lathe(th, 24), steel, null, null, into, 20);
  add(lathe([[0, 64], [6.4, 64], [6.4, 67], [0, 67]], 40), brass);
  const cross = rect(46, 13, 5); add(plate(cross, 6.5, 0.6), alu, [0, 0, 67]);
  for (const s of [-1, 1]) add(lathe([[0, 65.6], [5, 65.6], [5, 75], [4.6, 75.4], [0, 75.4]], 32), brass, [s * PX, 0, 0]);
  /* arm of the crosshead over the ejector button, with its set screw */
  add(plate(rect(9, 13, 3, 0, -11.5), 5, 0.5), alu, [0, 0, 67.6]);
  add(lathe([[0, 64], [2, 64], [2, 77], [0, 77]], 20), steel, [0, -13.5, 0]); add(lathe([[0, 65], [3.4, 65], [3.4, 67.6], [0, 67.6]], 6), steel, [0, -13.5, 0], null, into, 20);

  /* ----- pipette: plunger, ejector button, body with window and scale, hook, shaft, ejector sleeve ----- */
  add(lathe([[0, 73.6], [6.6, 73.6], [7.4, 74.4], [7.4, 78], [6.8, 79], [4, 79.6], [3.2, 81], [0, 81]], 48), teal, null, null, into, 40);
  add(lathe([[0, 80], [2.3, 80], [2.3, 92], [0, 92]], 28), steel);
  add(plate(rect(9, 6.4, 2.6, 0, -13), 4, 0.8), white, [0, 0, 80.4]); add(plate(rect(5, 3, 1.2, 0, -12.4), 9, 0.2), white, [0, 0, 84]);
  add(loft([[86.4, -1, 9, 11.6, 9], [87, -1, 11, 13.6, 10], [90, -1, 12.2, 14.8, 11], [93, -1, 12.6, 15.2, 11]], 3), teal, null, null, into, 40);
  const Z0 = 98.6, Z1 = 180, SPLIT = 137, W = 1024, Hh = 1024;
  const print = picture(W, Hh, (c, w, h) => {
    c.fillStyle = '#f3f4f3'; c.fillRect(0, 0, w, h);
    const y = (z) => h - (z - Z0) / (Z1 - Z0) * h, x = w * 0.75, mm = w / 78;
    c.fillStyle = '#383d44'; c.fillRect(0, y(SPLIT), w, h);          /* the part the hand held: dark, soft to the touch */
    c.fillStyle = '#0e9aa7'; c.fillRect(0, y(SPLIT + 1.3), w, y(SPLIT) - y(SPLIT + 1.3));          /* a line in the colour of the volume range */
    /* counter behind a window, four figures one above the other */
    c.fillStyle = '#c9ced1'; c.beginPath(); c.roundRect(x - 5.4 * mm, y(133), 10.8 * mm, y(105) - y(133), 40); c.fill();
    c.fillStyle = '#111317'; c.beginPath(); c.roundRect(x - 4.2 * mm, y(131.6), 8.4 * mm, y(106.4) - y(131.6), 26); c.fill();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 84px Arial';
    ['0', '2', '5', '0'].forEach((d, i) => { const m = (y(131.6) + (i + 0.5) * (y(106.4) - y(131.6)) / 4); c.fillStyle = '#f5f6f4'; c.fillText(d, x, m + 4); if (i) { c.fillStyle = '#5a5e64'; c.fillRect(x - 4.2 * mm, m - (y(106.4) - y(131.6)) / 8 - 2, 8.4 * mm, 4); } });
    /* printed scale */
    c.fillStyle = '#1a1c20'; c.textAlign = 'left'; c.font = '700 40px Arial';
    for (let i = 0; i <= 20; i++) { const q = y(140 + i * 1.55), l = i % 5 ? (2.6 * mm) : (4.6 * mm); c.fillRect(x - 4.6 * mm, q - 3, l, 6); if (i % 10 === 0) c.fillText(String(i * 50), x + 0.7 * mm, q + 2); }
    /* range, on the back */
    c.save(); c.translate(w * 0.25, y(118)); c.rotate(-PI / 2); c.textAlign = 'center'; c.fillStyle = '#f3f4f3'; c.font = '700 70px Arial'; c.fillText('100–1000 µL', 0, 0); c.restore();
  });
  add(loft([[Z0, -1, 12.6, 15.2, 11], [105, -1, 13, 15.6, 11], [118, -0.8, 12.7, 14.6, 10.6], [134, -0.4, 11.5, 12.4, 10], [152, 0, 10.4, 10.6, 9.6], [168, 0, 9.4, 9.4, 9.2], [178.6, 0, 8.8, 8.8, 8.8], [Z1, 0, 7.8, 7.8, 7.8]], 5), std({ map: print, roughness: 0.3 }), null, null, into, 40);
  /* hook for the finger, on the side */
  const hk = new THREE.Shape(); hk.moveTo(12, 101); hk.lineTo(24, 101.4); hk.bezierCurveTo(31, 102, 36, 106.5, 36.6, 114); hk.bezierCurveTo(36.7, 117.4, 32.8, 117.6, 32, 114.4); hk.bezierCurveTo(30.6, 109.6, 27, 108.6, 22, 109.4); hk.bezierCurveTo(17, 110.4, 14.6, 114, 13.4, 122); hk.lineTo(10, 122); hk.closePath();
  const hook = plate(hk, 12, 1.8, 14); hook.rotateX(PI / 2).rotateZ(PI); add(hook, std({ color: 0x383d44, roughness: 0.5 }), [0, -7, 3], null, g, 40);
  const far = new THREE.Group(); far.position.z = 3; g.add(far); into = far;
  /* shaft */
  add(lathe([[0, 166], [7.6, 166], [7.6, 170], [6.2, 172], [5.2, 192], [4.3, 194], [4.0, 197.4], [4.0, 201], [3.4, 202], [0, 202]], 48), grey);
  /* ejector: sleeve round the shaft and the bar that comes down from the body */
  add(lathe([[6.1, 173], [8, 173], [8.4, 173.6], [8.4, 180], [6.9, 183], [6.5, 191.6], [6.1, 192.2], [5.5, 192.2], [5.5, 173.4]], 56), teal, null, null, into, 34);
  const bar = new THREE.Shape(); bar.moveTo(12.9, 141); bar.quadraticCurveTo(12.9, 152, 11.5, 160); bar.quadraticCurveTo(10.8, 170, 8.6, 180); bar.lineTo(6, 180); bar.lineTo(7, 166); bar.lineTo(9, 141); bar.closePath();
  const strip = plate(bar, 6, 1, 10); strip.rotateX(PI / 2).translate(0, 3, 0); add(strip, teal, null, null, into, 40);

  /* ----- disposable tip: clear plastic with a thin wall, ribbed collar, one long taper ----- */
  const clear = new THREE.MeshPhysicalMaterial({ color: 0xd3e9f2, roughness: 0.06, transparent: true, opacity: 0.36, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide, depthWrite: false });
  const out = [[5.6, 194.6], [5.6, 202.6], [5.3, 203.6], [4.75, 204.4], [4.6, 206], [4.36, 212], [3.98, 218], [3.5, 224], [2.94, 230], [2.3, 236], [1.62, 241.6], [0.82, 247.4]];
  const tip = [[4.9, 194.4], [5.4, 194.4], ...out, ...out.slice(2).reverse().map(([r, z]) => [r - 0.42, z]), [4.9, 203]];
  add(lathe(tip, 56), clear, null, null, into, 50);
  for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI; add(new THREE.BoxGeometry(0.7, 0.8, 7), clear, [Math.cos(a) * 5.75, Math.sin(a) * 5.75, 198.6], [0, 0, a]); }

  into = g;
  /* ----- motor leads: four wires in a sleeve, into the flange ----- */
  const wires = [0xc4161c, 0x1b54b8, 0x15894a, 0x17181b];
  add(plate(rect(9, 4.4, 0.8), 6, 0.3), std({ color: 0xf0eee4, roughness: 0.5 }), [15.6, 0, 27.6], [0, 0, PI / 2]);
  wires.forEach((color, i) => {
    const o = (i - 1.5) * 1.9, c = new THREE.CatmullRomCurve3([[15.8, o, 32], [15.9, o, 36], [19, o * 0.9 - 1, 41], [24.6, o * 0.6 - 2.6, 39], [26, o * 0.45 - 3.6 + (i % 2), 33], [23.4, o * 0.4 - 4 + (i % 2), 28], [22, o * 0.4 - 4, 24]].map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    add(new THREE.TubeGeometry(c, 40, 0.8, 8), std({ color, roughness: 0.5 }), null, null, into, 60);
  });
  add(lathe([[0, 0], [4.2, 0], [4.2, 1], [3.4, 1.8], [0, 1.8]], 28), dark, [22, -3.8, 26]);

  const seen = new Set();
  g.traverse((o) => { o.position.multiplyScalar(0.001); if (o.isMesh && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.scale(0.001, 0.001, 0.001); } });
  g.add(buildModule(M));
  return g;
}
