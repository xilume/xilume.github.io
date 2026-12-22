/* Line drawings from the same solids: every sample draws surface direction, depth and part number, then finds where they jump.
   Averaged over many sub-pixel shifts this gives an even, hidden-line-free drawing like the ones in a printed manual. */
export function install(S) {
  const { THREE, studio, thing, hang, labMaterials } = S, DEG = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const FILLS = 24;
  const gmat = () => new THREE.ShaderMaterial({ uniforms: { id: { value: 0 }, paint: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying float vD; void main(){ vN = normalMatrix * normal; vec4 q = modelViewMatrix * vec4(position, 1.0); vD = -q.z; gl_Position = projectionMatrix * q; }',
    fragmentShader: 'uniform float id, paint; varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n.x, n.y, vD, id + paint * 1000.0 + 1.0); }' });
  const edge = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true,
    uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 }, out1: { value: 1.6 }, in1: { value: 0.8 }, crease: { value: 0.86 }, mm: { value: 1 }, gap: { value: 0.0011 }, line: { value: new THREE.Color() }, thin: { value: 1 }, fills: { value: [] }, body: { value: new THREE.Vector4() }, shade: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 px; uniform float k, out1, in1, crease, mm, gap, thin, shade; uniform vec3 line; uniform vec4 fills[${FILLS}]; uniform vec4 body; varying vec2 vUv;
      vec3 nor(vec4 c){ return vec3(c.xy, sqrt(max(0.0, 1.0 - dot(c.xy, c.xy)))); }
      void main(){
        vec4 c = texture2D(t, vUv); float e = 0.0; bool hit = c.a > 0.5; vec3 n = nor(c);
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 0.5235988; vec2 d = vec2(cos(a), sin(a));
          vec4 o = texture2D(t, vUv + d * px * out1);
          if (hit != (o.a > 0.5)) e = 1.0;
          else if (hit) {
            /* in front of something further away: the outline of one part over another */
            float tilt = length(n.xy) / max(n.z, 0.03), jump = o.b - c.b;
            if (jump > mm * (0.8 + 1.25 * out1 * tilt) + gap) e = max(e, 1.0);
            vec4 q = texture2D(t, vUv + d * px * in1);
            if (q.a > 0.5) {
              if (abs(q.a - c.a) > 0.5) e = max(e, thin);
              vec3 m = nor(q);
              if (dot(n, m) < crease && min(n.z, m.z) > 0.10) e = max(e, thin);
            }
          }
        }
        vec4 f = vec4(0.0);
        if (hit) { int p = int(floor((c.a - 1.0) / 1000.0)); f = body; f.rgb *= f.a; for (int i = 1; i < ${FILLS}; i++) if (i == p) { f = fills[i]; f.rgb *= f.a; }
          float l = clamp(dot(n, normalize(vec3(-0.5, 0.62, 0.6))), 0.0, 1.0); f.rgb *= 1.0 - shade * (1.0 - l); }
        vec4 col = f * (1.0 - e) + vec4(line, 1.0) * e;
        gl_FragColor = col * k;
      }` });
  const last = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: null } }, vertexShader: edge.vertexShader,
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec4 c = texture2D(t, vUv); gl_FragColor = clamp(c, 0.0, 1.0); }' });
  const rgb = (h) => { const c = new THREE.Color(h).convertLinearToSRGB(); return c; };

  /* o.items: [{ key | make, at, turn, tilt, base, hide:[names] }]. o.k = pixels per mm. o.fill = { material: [colour, alpha] }.
     o.gap: the step in depth, in mm, from which one part is outlined in front of another. More of it for round parts seen along their flank */
  S.line = async (o) => {
    const M = labMaterials('day', {}), sc = new THREE.Scene(), W = o.W, H = o.H, k = o.k;
    const paints = Object.keys(o.fill || {});
    let id = 1;
    const own = [];
    const add = (g) => g.traverse((m) => {
      if (!m.isMesh) return;
      const mt = gmat(); own.push(mt);
      const nm = m.userData.mat || (m.material && m.material.userData && m.material.userData.mat), p = paints.indexOf(nm);
      mt.uniforms.id.value = id++ % 900; mt.uniforms.paint.value = p < 0 ? 0 : p + 1;
      m.material = mt;
    });
    const root = new THREE.Group(); sc.add(root);
    for (const it of o.items) {
      const g = new THREE.Group();
      if (it.make) g.add(S.MAKE[it.make](M, it)); else g.add(hang(thing(it.key, M), it.turn || 0));
      if (it.base) { const h = hang(thing('basalt', M), (it.turn || 0) + 90); h.position.y = 0.0315; g.add(h); }
      if (it.hide) g.traverse((m) => { if (it.hide.includes(m.name) || it.hide.includes(m.userData.mat)) m.visible = false; });
      if (it.only) g.traverse((m) => { if (m.isMesh && !it.only.includes(m.name) && !it.only.includes(m.userData.mat)) m.visible = false; });
      if (it.tilt) g.rotation.set(it.tilt[0] * DEG, it.tilt[1] * DEG, it.tilt[2] * DEG);
      if (it.at) g.position.set(...it.at);
      if (it.scale) g.scale.setScalar(it.scale);
      root.add(g);
    }
    if (o.turn) root.rotation.y = o.turn * DEG;
    add(root);
    const az = (o.az || 0) * DEG, el = (o.el === undefined ? 0 : o.el) * DEG, look = V(...(o.look || [0, 0, 0]));
    const cam = new THREE.OrthographicCamera(-W / 2 / k / 1000, W / 2 / k / 1000, H / 2 / k / 1000, -H / 2 / k / 1000, 0.01, 20);
    cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(3).add(look);
    if (Math.abs(o.el) > 89) cam.up.set(0, 0, o.el > 0 ? -1 : 1);
    cam.lookAt(look);
    const r = studio.r; r.setSize(W, H, false);
    const opt = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const g1 = new THREE.WebGLRenderTarget(W, H, opt), acc = new THREE.WebGLRenderTarget(W, H, opt);
    const U = edge.uniforms, n = o.n || 48;
    U.px.value.set(1 / W, 1 / H); U.k.value = 1 / n; U.out1.value = o.outer || 1.5; U.in1.value = o.inner || 0.75; U.crease.value = Math.cos((o.crease || 26) * DEG); U.mm.value = 0.001 / k; U.gap.value = (o.gap || 1.1) / 1000;
    U.line.value.copy(rgb(o.color || '#0b1326')); U.thin.value = o.thin === undefined ? 0.62 : o.thin; U.shade.value = o.shade || 0;
    const b = o.body || [0, 0]; const bc = b[1] ? rgb(b[0]) : new THREE.Color(0); U.body.value.set(bc.r, bc.g, bc.b, b[1]);
    const fills = [new THREE.Vector4()]; for (const p of paints) { const c = rgb(o.fill[p][0]); fills.push(new THREE.Vector4(c.r, c.g, c.b, o.fill[p][1])); }
    while (fills.length < FILLS) fills.push(new THREE.Vector4());
    U.fills.value = fills;
    r.setRenderTarget(acc); r.setClearColor(0, 0); r.clear();
    for (let i = 1; i <= n; i++) {
      cam.setViewOffset(W, H, halton(i, 2) - 0.5, halton(i, 3) - 0.5, W, H); cam.updateProjectionMatrix();
      r.setRenderTarget(g1); r.clear(); r.render(sc, cam);
      U.t.value = g1.texture; r.autoClear = false; studio.pass(edge, acc); r.autoClear = true;
    }
    last.uniforms.t.value = acc.texture; studio.pass(last, null);
    g1.dispose(); acc.dispose(); own.forEach((m) => m.dispose());
    return studio.png();
  };

  /* extra parts for the manual's drawings */
  const { lathe, can, crease } = S.GEO, mk = (geo, name, pos) => { const m = new THREE.Mesh(crease(geo), null); m.userData.mat = name; if (pos) m.position.set(...pos); return m; };
  S.MAKE = {
    /* the last link of an arm with its round flange: axis along y, mount face at y = 0, looking down */
    wrist() {
      const g = new THREE.Group(), t = new THREE.Group();
      const c = lathe([[0, 0.002], [0.0350, 0.002], [0.0362, 0.0032], [0.0362, 0.0150], [0.0350, 0.0162], [0.0350, 0.0180], [0.0400, 0.0200], [0.0412, 0.0216], [0.0412, 0.0760], [0.0390, 0.0800], [0, 0.0800]], 96);
      t.add(mk(c, 'arm'));
      t.add(mk(lathe([[0, 0], [0.0155, 0], [0.0157, 0.0002], [0.0157, 0.004], [0, 0.004]], 64), 'arm'));
      for (let i = 0; i < 4; i++) { const a = (45 + i * 90) * DEG; t.add(mk(new THREE.CylinderGeometry(0.0030, 0.0030, 0.0004, 20).rotateX(Math.PI / 2), 'hole', [Math.cos(a) * 0.025, Math.sin(a) * 0.025, 0.0019])); }
      t.rotation.x = -Math.PI / 2; g.add(t);
      return g;
    },
    /* the same link, long enough to run out of the picture */
    forearm() {
      const g = new THREE.Group(), t = new THREE.Group();
      t.add(mk(lathe([[0, 0.002], [0.0350, 0.002], [0.0362, 0.0032], [0.0362, 0.0150], [0.0350, 0.0162], [0.0350, 0.0180], [0.0400, 0.0200], [0.0412, 0.0216], [0.0412, 0.3], [0, 0.3]], 96), 'arm'));
      t.add(mk(lathe([[0, 0], [0.0155, 0], [0.0157, 0.0002], [0.0157, 0.004], [0, 0.004]], 64), 'arm'));
      t.rotation.x = -Math.PI / 2; g.add(t);
      return g;
    },
    /* one cap screw, head up, tip down */
    screw() {
      const g = new THREE.Group(), t = new THREE.Group();
      t.add(mk(lathe(can(0.005, 0, 0.006, 0.0005), 36), 'screw'));
      t.add(mk(new THREE.CylinderGeometry(0.0027, 0.0027, 0.0004, 6).rotateX(Math.PI / 2), 'hole', [0, 0, 0.0061]));
      t.add(mk(lathe(can(0.003, -0.016, 0.0002, 0.0004), 28), 'screw'));
      for (let k = 0; k < 9; k++) t.add(mk(new THREE.TorusGeometry(0.0030, 0.00018, 6, 28), 'screw', [0, 0, -0.0145 + k * 0.0014]));
      t.rotation.x = -Math.PI / 2; g.add(t);
      return g;
    },
    /* cable and plug in the side port that faces the viewer's right */
    lead() {
      const g = new THREE.Group(), h = new THREE.Group(), p = S.MAKE.plug();
      /* the port sits at angle 0.42 from +y in the base's frame, 34.4 mm out, 22.4 mm down from the flange; the base hangs turned by 90 */
      const a = 0.42, x = Math.sin(a), y = Math.cos(a); p.position.z = 0.0362; h.add(p); h.rotation.y = Math.atan2(y, -x) ; h.position.y = -0.0224; g.add(h);
      return g;
    },
    /* a cable end with its plug, along +z towards the port */
    plug() {
      const g = new THREE.Group(), box = (w, h, d, z, n) => mk(new THREE.BoxGeometry(w, h, d), n, [0, 0, z]);
      g.add(box(0.0118, 0.0062, 0.0100, 0.0050, 'plug')); g.add(box(0.0096, 0.0046, 0.0040, -0.0018, 'plug'));
      const c = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0.010], [0, 0, 0.022], [0.002, 0.004, 0.036], [0.006, 0.016, 0.050], [0.010, 0.036, 0.058]].map((p) => V(...p))), 40, 0.0024, 16, false);
      g.add(mk(c, 'cable'));
      return g;
    }
  };
}
