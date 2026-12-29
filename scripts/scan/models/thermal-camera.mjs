/* Thermal camera: a 3D-printed housing with a germanium lens and an ordinary lens beside it, tilting in a printed yoke.
   Drawn in millimetres and turned into metres at the end. Frame as in stage/geo.mjs. */
import { lathe, crease, buildModule } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 33 };

export function build(THREE, M) {
  const g = new THREE.Group(), PI = Math.PI, LAYER = 0.45, PERIOD = 64 * LAYER;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, pos, rot, to = g, deg) => { const m = new THREE.Mesh(deg === 0 ? geo : crease(geo, deg), mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); to.add(m); return m; };
  const picture = (w, h, draw, data) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (!data) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
  /* a box with all edges rounded; uv in millimetres, v along z on the sides */
  const box = (w, d, h, r = 1, n = 2) => {
    const N = 2 * n + 1, b = new THREE.BoxGeometry(w, d, h, N, N, N), p = b.attributes.position, q = b.attributes.normal, t = b.attributes.uv, H = [w / 2, d / 2, h / 2], v = new THREE.Vector3(), side = (N + 1) * (N + 1);
    for (let i = 0; i < p.count; i++) {
      const c = [0, 0, 0], o = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const j = Math.round((p.getComponent(i, k) / H[k] / 2 + 0.5) * N), s = j <= n ? -1 : 1, e = s < 0 ? 1 - j / n : (j - n - 1) / n; c[k] = s * (H[k] - r); o[k] = s * Math.tan(e * PI / 4); }
      v.set(...o).normalize(); q.setXYZ(i, v.x, v.y, v.z);
      const x = c[0] + v.x * r, y = c[1] + v.y * r, z = c[2] + v.z * r, f = Math.floor(i / side);
      p.setXYZ(i, x, y, z); t.setXY(i, f < 2 ? y : f < 4 ? x : (x - y) * 0.7, f < 4 ? z : (x + y) * 0.7);
    }
    return b;
  };
  const rect = (w, h, r, x = 0, y = 0, S = THREE.Shape) => { const s = new S(), a = w / 2, b = h / 2; s.moveTo(x - a + r, y - b); s.lineTo(x + a - r, y - b); s.absarc(x + a - r, y - b + r, r, -PI / 2, 0); s.lineTo(x + a, y + b - r); s.absarc(x + a - r, y + b - r, r, 0, PI / 2); s.lineTo(x - a + r, y + b); s.absarc(x - a + r, y + b - r, r, PI / 2, PI); s.lineTo(x - a, y - b + r); s.absarc(x - a + r, y - b + r, r, PI, PI * 1.5); return s; };
  const plate = (s, t, e = 0.35, seg = 12) => { const x = new THREE.ExtrudeGeometry(s, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: seg }); x.translate(0, 0, e); return x; };
  const layered = (geo, about) => { const u = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (about ? u.getX(i) * about : u.getX(i)) / 40, (about ? p.getZ(i) : u.getY(i)) / PERIOD); return geo; };

  /* printed plastic: every layer a little different in width and shade */
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lines = Array.from({ length: 64 }, () => [rnd(), rnd()]);
  const reliefMap = picture(64, 1024, (c, w, h) => { const im = c.createImageData(w, h); for (let y = 0; y < h; y++) { const k = Math.floor(y / 16), f = (y % 16 + 0.5) / 16 * 2 - 1, n = -f * Math.pow(Math.abs(f), 1.6) * (0.75 + 0.4 * lines[k][0]); for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; im.data[o] = 128; im.data[o + 1] = 128 - n * 92; im.data[o + 2] = 128 + 127 * Math.sqrt(Math.max(0, 1 - n * n * 0.5)); im.data[o + 3] = 255; } } c.putImageData(im, 0, 0); }, true);
  const shade = (r, gr, b, k) => { const t = picture(256, 1024, (c, w, h) => { for (let i = 0; i < 64; i++) { const s = 1 + (lines[i][1] - 0.5) * k; for (let y = 0; y < 16; y++) { const f = Math.abs((y + 0.5) / 8 - 1), q = s * (1 - 0.30 * Math.pow(f, 5)); c.fillStyle = `rgb(${r * q | 0},${gr * q | 0},${b * q | 0})`; c.fillRect(0, i * 16 + y, w, 1); } } for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.07})`; c.fillRect(rnd() * w, Math.floor(rnd() * 64) * 16 + 3, 10 + rnd() * 60, 9); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  reliefMap.wrapS = reliefMap.wrapT = THREE.RepeatWrapping;
  const orange = std({ map: shade(244, 106, 20, 0.10), normalMap: reliefMap, roughness: 0.44 }), dark = std({ map: shade(72, 76, 84, 0.14), normalMap: reliefMap, roughness: 0.52 });
  const black = std({ color: 0x0f1013, roughness: 0.62 }), gloss = std({ color: 0x121318, roughness: 0.24 }), steel = std({ color: 0xc9ced4, roughness: 0.32, metalness: 1 }), brass = std({ color: 0xd9a94e, roughness: 0.32, metalness: 1 });
  const barrel = std({ color: 0x24272d, roughness: 0.36, metalness: 0.8 }), jacket = std({ color: 0x202227, roughness: 0.62 });
  const screw = (r, pos, rot, to = g) => { const s = new THREE.Group(); add(lathe([[0, 0], [r, 0], [r, r * 0.95], [r * 0.9, r * 1.1], [0, r * 1.1]], 24), steel, null, null, s); add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.1, 6).rotateX(PI / 2), black, [0, 0, r * 1.1 + 0.02], null, s); s.position.set(...pos); if (rot) s.rotation.set(...rot); to.add(s); };

  /* ----- yoke: round foot, floor and two arms ----- */
  const HUB = 70, IN = 35.4, T = 6;
  add(layered(lathe([[0, 19.5], [27.4, 19.5], [28, 20.1], [28, 26], [27, 28], [0, 28]], 96), 176), dark);
  add(layered(plate(rect(2 * (IN + T), 30, 5), 7, 0.6)), dark, [0, 0, 26.5]);
  for (const s of [-1, 1]) {
    const a = new THREE.Shape(); a.moveTo(-15, 27); a.lineTo(15, 27); a.lineTo(15, 36); a.quadraticCurveTo(13, 50, 14, HUB); a.absarc(0, HUB, 14, 0, PI); a.quadraticCurveTo(-13, 50, -15, 36); a.closePath();
    const h = new THREE.Path(); h.absarc(0, 48, 3.2, 0, 2 * PI, true); a.holes.push(h);
    const arm = plate(a, T, 0.6, 20);                                     /* drawn in y, z; thickness along x */
    arm.rotateX(PI / 2).rotateZ(PI / 2);
    add(layered(arm), dark, [s > 0 ? IN : -IN - T, 0, 0]);
    screw(2.4, [s * (IN - 5), 9, 33.4]); screw(2.4, [s * (IN - 5), -9, 33.4]);
    /* clamping knob with six lobes, brass insert */
    const k = new THREE.Shape(); for (let i = 0; i <= 96; i++) { const t = i / 96 * 2 * PI, r = 7.6 + 1.1 * Math.cos(6 * t); k[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r); }
    const knob = new THREE.Group(); add(plate(k, 8, 1.1), black, [0, 0, 1.6], null, knob); add(lathe([[0, 0], [5, 0], [5, 2], [0, 2]], 28), steel, null, null, knob); add(lathe([[0, 9], [2.6, 9], [2.6, 9.9], [0, 9.9]], 20), brass, null, null, knob);
    knob.position.set(s * (IN + T), 0, HUB); knob.rotation.y = s * PI / 2; g.add(knob);
  }
  /* degrees of tilt, on the outer face of both arms */
  const dial = std({ map: picture(256, 256, (c, w) => { c.fillStyle = '#26282c'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); c.fillStyle = c.strokeStyle = '#f1f2ee'; for (let a = -90; a <= 90; a += 10) { c.save(); c.rotate(a * PI / 180); c.fillRect(-2, -124, a % 30 ? 3 : 5, a % 30 ? 12 : 20); c.restore(); } }), roughness: 0.6 });
  for (const s of [-1, 1]) add(new THREE.CircleGeometry(13.6, 48), dial, [s * (IN + T + 0.05), 0, HUB], null, g, 0).quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, s, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, 0, 0)));

  /* ----- the head, tilted ----- */
  const head = new THREE.Group(); head.position.set(0, 0, HUB); head.rotation.x = 35 * PI / 180; g.add(head);
  const W = 68, D = 52, H = 54, top = H / 2;
  const shell = (h, z, r) => add(layered(box(W, D, h, r, 6)), orange, [0, 0, z], null, head, 0);
  shell(H, 0, 11);
  /* the joint between the two halves */
  add(plate(rect(W + 0.5, D + 0.5, 11.2), 0.9, 0.2, 12), black, [0, 0, 7], null, head);
  /* front: a glossy black panel in a raised orange frame, screwed at the corners */
  const frame = rect(W - 5, D - 5, 9); frame.holes.push(rect(W - 11, D - 11, 6, 0, 0, THREE.Path));
  add(layered(plate(frame, 4.6, 0.7)), orange, [0, 0, top - 2.2], null, head);
  add(plate(rect(W - 10.6, D - 10.6, 6), 3, 0.2), gloss, [0, 0, top - 2.2], null, head);
  for (const x of [-25.6, 25.6]) for (const y of [-17.6, 17.6]) screw(1.7, [x, y, top + 0.7], null, head);
  /* germanium lens: a dark mirror with a violet sheen */
  const gx = -9.5, gy = 5;
  add(lathe([[0, 0], [15, 0], [15, 5], [14.4, 5.6], [14.4, 6.6], [15, 7.2], [15, 10], [14.3, 10.8], [12.8, 10.8], [11.9, 9.4], [11.9, 7], [0, 7]], 72), barrel, [gx, gy, top], null, head);
  add(new THREE.TorusGeometry(13.55, 0.32, 8, 72), brass, [gx, gy, top + 10.75], null, head);
  const cap = (r, R, map, mat, pos) => { const s = new THREE.SphereGeometry(R, 48, 10, 0, 2 * PI, 0, Math.asin(r / R)).rotateX(PI / 2), u = s.attributes.uv, p = s.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5 + p.getX(i) / r / 2.02, 0.5 + p.getY(i) / r / 2.02); s.translate(0, 0, -Math.sqrt(R * R - r * r)); mat.map = map; add(s, mat, pos, null, head, 60); };
  const sheen = picture(256, 256, (c, w) => { const r = c.createRadialGradient(112, 104, 6, 128, 128, 130); r.addColorStop(0, '#4c4668'); r.addColorStop(0.35, '#353154'); r.addColorStop(0.7, '#262444'); r.addColorStop(0.9, '#5a3c62'); r.addColorStop(1, '#14131d'); c.fillStyle = r; c.fillRect(0, 0, w, w); });
  cap(11.9, 24, sheen, std({ roughness: 0.1, metalness: 0.9 }), [gx, gy, top + 7.6]);
  /* ordinary lens */
  const vx = 17.5, vy = 10.5;
  add(lathe([[0, 0], [6.6, 0], [6.6, 3.4], [6, 4], [4.8, 4], [4.2, 3], [4.2, 2.4], [0, 2.4]], 48), barrel, [vx, vy, top + 0.4], null, head);
  const eye = picture(128, 128, (c, w) => { const r = c.createRadialGradient(58, 54, 2, 64, 64, 64); r.addColorStop(0, '#05070c'); r.addColorStop(0.4, '#101c3c'); r.addColorStop(0.62, '#2a4f8a'); r.addColorStop(0.8, '#1a2036'); r.addColorStop(1, '#050608'); c.fillStyle = r; c.fillRect(0, 0, w, w); c.fillStyle = 'rgba(220,235,255,.85)'; c.beginPath(); c.ellipse(46, 42, 10, 6, -0.7, 0, 7); c.fill(); });
  cap(4.2, 7, eye, new THREE.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 }), [vx, vy, top + 3]);
  /* small lamp for the picture of the ordinary camera */
  add(lathe([[0, 0], [2.6, 0], [2.6, 1], [2.1, 1.4], [0, 1.4]], 28), steel, [vx, -2.6, top + 0.6], null, head);
  add(new THREE.CircleGeometry(1.5, 20), std({ color: 0xf6d86a, roughness: 0.3 }), [vx, -2.6, top + 2.05], null, head, 0);
  /* printed strip: the colours of the picture and the range */
  const strip = picture(1024, 230, (c, w, h) => { c.fillStyle = '#121318'; c.fillRect(0, 0, w, h); const q = c.createLinearGradient(20, 0, w - 20, 0); ['#10062e', '#3a0a78', '#8a1190', '#d2384f', '#f27c1e', '#fcc62c', '#fff6cf'].forEach((k, i, a) => q.addColorStop(i / (a.length - 1), k)); c.fillStyle = q; c.fillRect(20, 112, w - 40, 104); c.fillStyle = '#f4f5f2'; c.font = '700 84px Arial'; c.fillText('−20', 20, 88); c.textAlign = 'right'; c.fillText('400 °C', w - 20, 88); });
  add(new THREE.PlaneGeometry(45, 10.1), std({ map: strip, roughness: 0.24 }), [0, -14.6, top + 0.88], null, head, 0);

  /* louvres on both sides behind the joint and on the back */
  for (let k = 0; k < 5; k++) add(box(30, 1, 1.5, 0.4, 1), black, [0, D / 2 - 0.1, -14 + k * 3.6], null, head, 0);
  for (let k = 0; k < 5; k++) add(box(30, 1, 1.5, 0.4, 1), black, [0, -D / 2 + 0.1, -14 + k * 3.6], null, head, 0);

  /* ----- cable: out of the bottom of the head, round the arm, into the foot ----- */
  const hexed = (r, h) => lathe([[0, 0], [r, 0], [r, h - 0.4], [r - 0.4, h], [0, h]], 6);
  const out = new THREE.Group(); out.position.set(16, 12, -H / 2 + 0.6); out.rotation.x = PI; head.add(out);
  add(hexed(5.6, 4), black, null, null, out); add(lathe([[0, 4], [4.6, 4], [4.4, 7.4], [3.2, 9.4], [0, 9.4]], 28), black, null, null, out);
  g.updateMatrixWorld(true);
  const P = (z) => out.localToWorld(new THREE.Vector3(0, 0, z));
  const A = 0.30, on = (r, z) => new THREE.Vector3(Math.cos(A) * r, Math.sin(A) * r, z);
  const c = new THREE.CatmullRomCurve3([P(6), P(14), new THREE.Vector3(25, 43, 32), new THREE.Vector3(40, 40, 25), new THREE.Vector3(49, 28, 22), new THREE.Vector3(46, 17.5, 22.6), on(39, 23), on(28, 23)], false, 'centripetal');
  add(new THREE.TubeGeometry(c, 90, 2.4, 14), jacket, null, null, g, 60);
  const foot = new THREE.Group(); foot.position.copy(on(27, 23)); foot.rotation.order = 'ZYX'; foot.rotation.set(0, PI / 2, A); g.add(foot);
  add(hexed(5, 3.4), black, null, null, foot); add(lathe([[0, 3.2], [4.2, 3.2], [4, 6.4], [2.9, 8.4], [0, 8.4]], 28), black, null, null, foot);

  const seen = new Set();
  g.traverse((o) => { o.position.multiplyScalar(0.001); if (o.isMesh && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.scale(0.001, 0.001, 0.001); } });
  g.add(buildModule(M));
  return g;
}
