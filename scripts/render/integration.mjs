/* Parts for the drawings of the integration page, beside those of lines.mjs: Basalt as it looks from outside, the end of an arm,
   a plug with its cable, an adapter plate. Metres. The list of the drawings is in pictures.cjs. */
export function install(S) {
  const { THREE, GEO, hang } = S, { lathe, can, crease } = GEO, DEG = Math.PI / 180, V = (p) => new THREE.Vector3(...p);
  const mk = (geo, name, pos) => { const m = new THREE.Mesh(crease(geo), null); m.userData.mat = name; if (pos) m.position.set(...pos); return m; };
  const standing = (...parts) => { const g = new THREE.Group(), t = new THREE.Group(); t.add(...parts); t.rotation.x = -Math.PI / 2; g.add(t); return g; };          /* the axis z becomes up */
  const disc = (r, h, x, z, y, name) => mk(new THREE.CylinderGeometry(r, r, h, 28), name, [x, y, z]);
  const round = (n, first, r, fn) => Array.from({ length: n }, (_, i) => (first + i * 360 / n) * DEG).map((a) => fn(Math.cos(a) * r, Math.sin(a) * r, a));
  /* a piece of a ring, from angle a0 to a1 in degrees */
  const piece = (r0, r1, a0, a1, z0, z1, e) => {
    const s = new THREE.Shape(); s.absarc(0, 0, r1 - e, a0 * DEG, a1 * DEG, false); s.absarc(0, 0, r0 + e, a1 * DEG, a0 * DEG, true); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 2, curveSegments: 30 }).translate(0, 0, z0 + e);
  };

  /* Basalt after its pictures: the band of the tool side, a band with three openings and a connector in each, a narrower ring with small pockets.
     In its own frame the arm is at z = 0 and the tool at z = 31.5 mm; it hangs like the tools do. it.turn: degrees about the axis */
  S.MAKE.casing = (M, it) => {
    const g = new THREE.Group(), R = 0.035, T = 0.0315, z2 = T - 0.0124, z3 = T - 0.0222, z4 = T - 0.0236, open = [[183, 16], [265, 15.5], [351, 18]];
    g.add(mk(lathe([[0, z2 + 0.0002], [R - 0.0005, z2 + 0.0002], [R - 0.0001, z2 + 0.0006], [R - 0.0001, T - 0.0076], [R - 0.0004, T - 0.0072], [R, T - 0.0068], [R, T - 0.0014], [R - 0.0004, T - 0.0005], [R - 0.0013, T], [0, T]], 168), 'housing'));
    open.forEach(([at, half], i) => { const next = open[(i + 1) % 3]; g.add(mk(piece(R - 0.0034, R - 0.0002, at + half, next[0] - next[1] + (i === 2 ? 360 : 0), z3, z2 + 0.0002, 0.00035), 'housing')); });
    g.add(mk(lathe([[0, z4 + 0.0002], [R - 0.0006, z4 + 0.0002], [R - 0.0001, z4 + 0.0006], [R - 0.0001, z3 - 0.0002], [R - 0.0005, z3 + 0.0001], [0, z3 + 0.0001]], 168), 'housing'));
    g.add(mk(lathe([[0, z3], [0.0268, z3], [0.0268, z2], [0, z2]], 96), 'dark'));
    for (const [at] of open) {
      const c = new THREE.Group(), a = at * DEG;
      c.add(mk(new THREE.BoxGeometry(0.0118, 0.0024, 0.0068), 'socket'), mk(new THREE.BoxGeometry(0.0105, 0.0026, 0.0055), 'dark'));
      for (const x of [-0.0024, 0.0024]) c.add(mk(new THREE.CylinderGeometry(0.0007, 0.0007, 0.0030, 14), 'socket', [x, 0, 0.0008]));
      c.position.set(Math.cos(a) * (R - 0.0062), Math.sin(a) * (R - 0.0062), (z2 + z3) / 2 + 0.0008); c.rotation.z = a - Math.PI / 2; g.add(c);
    }
    g.add(mk(lathe([[0, 0], [R - 0.0034, 0], [R - 0.0014, 0.0008], [R - 0.0009, 0.0020], [R - 0.0009, z4 + 0.0003], [0, z4 + 0.0003]], 168), 'lower'));
    g.add(...round(12, 14, R - 0.0013, (x, y, a) => { const m = mk(new THREE.BoxGeometry(0.0010, 0.0046, 0.0030), 'dark', [x, y, 0.0046]); m.rotation.z = a; return m; }));
    /* what stands out of the tool side: the contacts for ground and the heads of the screws */
    for (const a of [55, 203, 303]) g.add(mk(lathe(can(0.00128, T - 0.001, T + 0.0021, 0.0007, 6), 28), 'gold', [Math.cos(a * DEG) * 0.0322, Math.sin(a * DEG) * 0.0322, 0]));
    for (const a of [113.9, 151, 231, 334]) g.add(mk(lathe([[0, T - 0.001], [0.00175, T - 0.001], [0.00175, T + 0.00005], [0.0016, T + 0.0003], [0, T + 0.0003]], 28), 'steel', [Math.cos(a * DEG) * 0.0321, Math.sin(a * DEG) * 0.0321, 0]));
    return hang(g, it.turn);
  };
  /* four holes for M6 on the arm side, on a circle of 50 mm, and the round boss between them. it.first: angle of the first hole */
  S.MAKE.bores = (M, it) => { const g = new THREE.Group(); g.add(...round(4, it.first, 0.025, (x, z) => disc(0.0033, 0.0003, x, z, 0.0001, 'bore')), mk(new THREE.CylinderGeometry(0.0157, 0.0157, 0.0003, 96), 'lower', [0, 0.00005, 0])); return g; };
  /* the last link of an arm, long enough to run out of the picture; its flange is at y = 0. The step above the flange is flat:
     a cone would be seen in the middle only, and the outline would end there */
  S.MAKE.link = () => standing(
    mk(lathe([[0, 0.002], [0.0350, 0.002], [0.0362, 0.0032], [0.0362, 0.0150], [0.0350, 0.0162], [0.0350, 0.0196], [0.0398, 0.0196], [0.0412, 0.0212], [0.0412, 0.3], [0, 0.3]], 128), 'arm'),
    mk(lathe([[0, 0], [0.0155, 0], [0.0157, 0.0002], [0.0157, 0.004], [0, 0.004]], 64), 'arm'));
  /* a plug in one of the openings and its cable: straight out, a quarter turn, up along the arm. it.az: where the opening looks, degrees from the front to the right */
  S.MAKE.cable = (M, it) => {
    const g = new THREE.Group(), h = new THREE.Group(), p = new THREE.Group(), out = 0.0205, r = 0.0150, way = [[0, 0, 0.010], [0, 0, 0.0125], [0, 0, 0.015], [0, 0, out]];
    for (let a = 5; a <= 90; a += 5) way.push([0, r * (1 - Math.cos(a * DEG)), out + r * Math.sin(a * DEG)]);
    for (const y of [r + 0.0045, r + 0.0105, 0.045, 0.080, 0.160]) way.push([0, y, out + r]);
    p.add(mk(new THREE.BoxGeometry(0.0118, 0.0062, 0.0100), 'added', [0, 0, 0.0050]), mk(new THREE.BoxGeometry(0.0096, 0.0046, 0.0040), 'added', [0, 0, -0.0018]));
    p.add(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(way.map(V), false, 'centripetal'), 160, 0.0024, 20, false), 'added'));
    p.position.z = 0.0302; h.add(p); h.rotation.y = it.az * DEG; h.position.y = -0.0151; g.add(h);
    return g;
  };
  /* an adapter plate, wider than the flange and the base, with six holes. Its upper face is at y = 0 */
  S.MAKE.plate = () => {
    const r = 0.045, h = 0.010, c = 0.0008, g = standing(mk(lathe([[0, 0], [r - c, 0], [r, c], [r, h - c], [r - c, h], [0, h]], 128), 'added')), all = new THREE.Group();
    g.add(...round(6, 30, 0.0405, (x, z) => disc(0.0028, 0.0003, x, z, h + 0.00005, 'hole'))); g.position.y = -h; all.add(g);
    return all;
  };
}
