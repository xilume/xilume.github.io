/* Two scenes for the ToolIF page: a tool while it works, and the base as it looks once a tool is seated. The list is toolif.cjs */
export function install(S) {
  const { THREE, studio, labMaterials, thing, hang } = S;
  /* the view of <tool>-night.webp once more, with the working part lit and what moves blurred.
     light: how bright the working part is; tone: its colour under the light; move: metres each blade of the knife goes to and fro */
  S.work = async (o) => {
    const { k, side, above, below } = o, W = Math.round(side * 2 * k), H = Math.round((above + below) * k), el = 5 * Math.PI / 180;
    const M = labMaterials('night', o), sc = new THREE.Scene(), t = thing(o.key, M);
    M.led.emissiveIntensity = o.led || 1.5;
    const lit = (m) => { m.material = m.material.clone(); m.material.emissive = new THREE.Color(o.glow); m.material.emissiveIntensity = o.light; if (o.tone) m.material.color.set(o.tone); };
    const part = (paint) => t.children.find((m) => m.isMesh && m.material === M[paint]);
    let each = null;
    if (o.key === 'iron') lit(part('steel'));
    if (o.key === 'glue') lit(part('gold'));
    if (o.key === 'knife') {
      const [a, b] = ['bladeA', 'bladeB'].map((n) => t.getObjectByName(n));
      lit(a); lit(b); each = (i, n, h) => { a.position.z = Math.sin(h(i, 17) * 2 * Math.PI) * o.move; b.position.z = -a.position.z; };
    }
    if (o.key === 'driver') { const spin = t.getObjectByName('spin'); lit(spin.children[spin.children.length - 1]); each = (i, n, h) => { spin.rotation.z = h(i, 17) * 2 * Math.PI; }; }
    sc.add(hang(t, o.turn));
    const cam = new THREE.OrthographicCamera(-W / 2 / k / 1000, W / 2 / k / 1000, H / 2 / k / 1000, -H / 2 / k / 1000, 0.01, 20), mid = (above - below) / 2000, dith = studio.fin.uniforms.dith;
    cam.position.set(0, mid + 3 * Math.sin(el), 3 * Math.cos(el)); cam.lookAt(0, mid, 0);
    dith.value = 0;          /* the glow is thin: grain would show in it */
    studio.shoot(sc, { cam, W, H, mode: 'night', n: o.n, target: new THREE.Vector3(0, mid, 0), reach: Math.max(side, (above + below) / 2) / 1000 * 1.15, front: o.front || 1.6, bloom: o.bloom, bloomAt: 0.9, each });
    dith.value = 1;
    return studio.png();
  };
  /* base and arm with a tool in place. The tool is left out of the picture and still hides what lies behind it */
  S.seated = async (o) => {
    const M = labMaterials('night', o), sc = new THREE.Scene(), put = (g, y) => { const h = new THREE.Group(); h.add(g); h.position.y = y; sc.add(h); };
    const arm = S.MAKE.forearm(M, {}), tool = hang(thing(o.key, M), o.turn), block = new THREE.MeshBasicMaterial({ colorWrite: false });
    arm.traverse((m) => { if (m.isMesh) { m.material = M[o.paint[m.userData.mat] || o.paint.all]; m.castShadow = m.receiveShadow = true; } });
    tool.traverse((m) => { if (m.isMesh) { m.material = block; m.renderOrder = -1; } });
    put(hang(thing('basalt', M), 110), 0.0315 + o.lift); put(arm, 0.0315 + o.lift); put(tool, o.lift);
    studio.shoot(sc, Object.assign({ cam: S.camera(o.W, o.H, o.look, o.az, o.el, o.high, o.fov), target: new THREE.Vector3(...o.look) }, o));
    return studio.png();
  };
}
