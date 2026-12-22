/* Four generic arms for the diagrams. None of them is a particular product. Metres, y up, foot at y = 0. */
export function install(S) {
  const { THREE, RIG, GEO } = S, { lathe, can, crease } = GEO, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mk = (geo, name, pos) => { const m = new THREE.Mesh(crease(geo), null); m.userData.mat = name; if (pos) m.position.set(...pos); return m; };
  const up = (g) => g.rotateX(-Math.PI / 2), along = (g) => g.rotateY(Math.PI / 2);
  const cylY = (r, y0, y1, f = 0.004, seg = 64) => up(lathe(can(r, y0, y1, f), seg));
  const cylX = (r, x0, x1, f = 0.004, seg = 56) => along(lathe(can(r, x0, x1, f), seg));
  const cylZ = (r, z0, z1, f = 0.004, seg = 56) => lathe(can(r, z0, z1, f), seg);
  /* a bar with round ends in the xy plane, from a to b, extruded in z */
  const bar = (a, b, r0, r1, z0, z1, e = 0.004) => {
    const d = Math.atan2(b[1] - a[1], b[0] - a[0]), s = new THREE.Shape();
    s.absarc(a[0], a[1], r0 - e, d + Math.PI / 2, d + Math.PI * 1.5, false); s.absarc(b[0], b[1], r1 - e, d - Math.PI / 2, d + Math.PI / 2, false); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 2, curveSegments: 24 });
    g.translate(0, 0, z0 + e); return g;
  };
  const seat = (x, y, dir = [0, -1]) => {          /* a small Basalt on the end, its axis along dir */
    const g = new THREE.Group(), b = GEO.buildBase(null);
    b.traverse((m) => { if (m.isMesh) m.userData.mat = 'base'; });
    g.add(b); g.position.set(x, y, 0);
    g.quaternion.setFromUnitVectors(V(0, 0, 1), V(dir[0], dir[1], 0).normalize());
    return g;
  };
  Object.assign(S.MAKE, {
    cobot(M, it) {
      const a = new RIG.Arm(M), p = it.pose || [1.95, 0.32, -Math.PI / 2];
      Object.assign(a.pose, { psi: it.psi || 0, a1: p[0], a2: p[1], a3: p[2] }); a.apply();
      a.root.traverse((o) => { if (o.isSprite || (o.isMesh && o.material && (o.material.visible === false || o.material.opacity === 0))) o.visible = false; });
      let n = a.base; n.traverse((m) => { if (m.isMesh) m.userData.mat = 'base'; });
      return a.root;
    },
    scara() {
      const g = new THREE.Group();
      g.add(mk(new THREE.BoxGeometry(0.22, 0.018, 0.20), 'arm', [0, 0.009, 0]));
      g.add(mk(cylY(0.074, 0.018, 0.40, 0.006), 'arm'));
      g.add(mk(cylY(0.082, 0.40, 0.425, 0.004), 'dark'));
      const a = new THREE.Group(); a.position.y = 0.465;
      const flat = (x0, x1, r0, r1, y0, y1) => bar([x0, 0], [x1, 0], r0, r1, y0, y1).rotateX(-Math.PI / 2);
      a.add(mk(flat(0, 0.27, 0.082, 0.062, -0.038, 0.038), 'arm'));
      a.add(mk(flat(0.27, 0.51, 0.066, 0.056, 0.042, 0.135), 'arm'));
      a.add(mk(cylY(0.050, 0.134, 0.144, 0.002), 'dark', [0.27, 0, 0]));
      a.add(mk(cylY(0.0125, -0.200, 0.235, 0.001), 'arm', [0.51, 0, 0]));
      a.add(mk(cylY(0.026, 0.13, 0.156, 0.002), 'dark', [0.51, 0, 0]));
      a.add(mk(cylY(0.034, -0.212, -0.198, 0.002), 'arm', [0.51, 0, 0]));
      g.add(a); g.add(seat(0.51, 0.465 - 0.212));
      return g;
    },
    desk() {
      const g = new THREE.Group();
      g.add(mk(cylY(0.095, 0, 0.020, 0.004), 'arm'));
      g.add(mk(cylY(0.072, 0.020, 0.110, 0.006), 'arm'));
      g.add(mk(cylY(0.066, 0.108, 0.118, 0.001), 'dark'));
      const s = [0, 0.190], e = [-0.125, 0.475], w = [0.205, 0.560];
      g.add(mk(bar([0, 0.128], s, 0.050, 0.050, -0.058, 0.058), 'arm'));
      for (const z of [[-0.080, -0.060], [0.060, 0.080]]) { g.add(mk(bar(s, e, 0.046, 0.040, z[0], z[1]), 'arm')); g.add(mk(cylZ(0.024, z[1] > 0 ? 0.079 : -0.085, z[1] > 0 ? 0.085 : -0.079, 0.001), 'dark', [s[0], s[1], 0])); }
      g.add(mk(bar(e, w, 0.042, 0.032, -0.056, 0.056), 'arm'));
      g.add(mk(cylZ(0.022, 0.079, 0.085, 0.001), 'dark', [e[0], e[1], 0]));
      g.add(mk(cylZ(0.036, -0.062, 0.062), 'arm', [w[0] + 0.014, w[1], 0]));
      g.add(mk(cylY(0.030, -0.105, -0.020, 0.004), 'arm', [w[0] + 0.014, w[1], 0]));
      g.add(mk(cylY(0.034, -0.116, -0.104, 0.002), 'arm', [w[0] + 0.014, w[1], 0]));
      g.add(seat(w[0] + 0.014, w[1] - 0.116));
      return g;
    },
    mobile(M) {
      const g = new THREE.Group(), body = new THREE.Group();
      const s = new THREE.Shape(), L = 0.36, H = 0.20, r = 0.045;
      s.moveTo(-L + r, 0.07); s.lineTo(L - r, 0.07); s.absarc(L - r, 0.07 + r, r, -Math.PI / 2, 0, false); s.lineTo(L, 0.07 + H - r); s.absarc(L - r, 0.07 + H - r, r, 0, Math.PI / 2, false); s.lineTo(-L + r, 0.07 + H); s.absarc(-L + r, 0.07 + H - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-L, 0.07 + r); s.absarc(-L + r, 0.07 + r, r, Math.PI, Math.PI * 1.5, false);
      const b = new THREE.ExtrudeGeometry(s, { depth: 0.40, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 12 }); b.translate(0, 0, -0.20);
      body.add(mk(b, 'arm'));
      body.add(mk(new THREE.BoxGeometry(0.60, 0.012, 0.004), 'dark', [0, 0.20, 0.208]));
      for (const x of [-0.21, 0.21]) { body.add(mk(cylZ(0.080, 0.205, 0.250, 0.008), 'arm', [x, 0.080, 0])); body.add(mk(cylZ(0.040, 0.250, 0.256, 0.002), 'dark', [x, 0.080, 0])); }
      g.add(body);
      const a = S.MAKE.cobot(M, { pose: [1.75, 0.10, -1.35] }); a.scale.setScalar(0.72); a.position.set(-0.10, 0.27, 0);
      g.add(a);
      return g;
    }
  });
}
