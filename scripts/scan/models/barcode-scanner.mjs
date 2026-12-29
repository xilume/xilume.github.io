/* Barcode scanner: a rugged hand scanner, yellow with black rubber, its grip shortened and bolted into a printed socket on the tool module.
   The scanner is drawn as one holds it (window towards -y, grip down) and then leaned back by 20 degrees, so that it reads a little upwards
   and its head stays over the module. Millimetres, turned into metres at the end. */
import { lathe, crease, buildModule } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 2 };

export function build(THREE, M) {
  const g = new THREE.Group(), PI = Math.PI, RAD = PI / 180;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, pos, rot, to = g, deg) => { const m = new THREE.Mesh(deg === 0 ? geo : crease(geo, deg), mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); to.add(m); return m; };
  const picture = (w, h, draw, data) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (!data) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const rect = (w, h, r, S = THREE.Shape) => { const s = new S(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, PI / 2); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, PI / 2, PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, PI, PI * 1.5); return s; };
  const plate = (s, t, e = 0.35, seg = 10) => { const x = new THREE.ExtrudeGeometry(s, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: seg }); x.translate(0, 0, e); return x; };
  /* a skin over rounded rectangles. Each: [y, z, angle of the section in the y-z plane, half width, half height, corner radius] */
  const loft = (sec, steps = 4, ends = [1, 1]) => {
    const rows = [], K = 6, E = 3;
    for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < steps || (i === sec.length - 2 && j === steps); j++) {
      const t = j / steps, p = [sec[Math.max(0, i - 1)], sec[i], sec[i + 1], sec[Math.min(sec.length - 1, i + 2)]];
      rows.push(p[1].map((_, k) => { const m0 = (p[2][k] - p[0][k]) / 2, m1 = (p[3][k] - p[1][k]) / 2, a = 2 * t ** 3 - 3 * t * t + 1; return a * p[1][k] + (t ** 3 - 2 * t * t + t) * m0 + (1 - a) * p[2][k] + (t ** 3 - t * t) * m1; }));
    }
    const pos = [], uv = [], idx = []; let n = 0, run = 0, last;
    for (const [y, z, a, w, h, r0] of rows) {
      const r = Math.min(r0, w, h), pts = [];
      for (let q = 0; q < 4; q++) {
        const cx = [1, -1, -1, 1][q] * (w - r), cy = [1, 1, -1, -1][q] * (h - r), nx = [1, -1, -1, 1][(q + 1) % 4] * (w - r), ny = [1, 1, -1, -1][(q + 1) % 4] * (h - r);
        for (let k = 0; k <= K; k++) { const b = (q + k / K) * PI / 2; pts.push([cx + r * Math.cos(b), cy + r * Math.sin(b)]); }
        const b = (q + 1) * PI / 2, s = [cx + r * Math.cos(b), cy + r * Math.sin(b)], e = [nx + r * Math.cos(b), ny + r * Math.sin(b)];
        for (let k = 1; k < E; k++) pts.push([s[0] + (e[0] - s[0]) * k / E, s[1] + (e[1] - s[1]) * k / E]);
      }
      pts.push(pts[0]); n = pts.length; if (last) run += Math.hypot(y - last[0], z - last[1]); last = [y, z];
      let per = 0; pts.forEach(([u, v], k) => { if (k) per += Math.hypot(u - pts[k - 1][0], v - pts[k - 1][1]); pos.push(u, y + v * Math.cos(a), z + v * Math.sin(a)); uv.push(per / 60, run / 60); });
    }
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
    [0, rows.length - 1].forEach((i, e) => { if (!ends[e]) return; const m = pos.length / 3; pos.push(0, rows[i][0], rows[i][1]); uv.push(0, 0); for (let k = 0; k < n - 1; k++) { if (e) idx.push(i * n + k, i * n + k + 1, m); else idx.push(i * n + k + 1, i * n + k, m); } });
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx);
    let vol = 0; const P = (k) => new THREE.Vector3(pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]); for (let k = 0; k < idx.length; k += 3) vol += P(idx[k]).dot(P(idx[k + 1]).cross(P(idx[k + 2])));
    if (vol < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = t; }
    b.setIndex(idx); return b;
  };

  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const worn = picture(512, 512, (c, w) => {          /* moulded plastic that has been used: scuffs and a little dirt */
    c.fillStyle = '#f7bd06'; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 60; i++) { const x = rnd() * w, y = rnd() * w, r = 20 + rnd() * 70, q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(96,66,0,${rnd() * 0.07})`); q.addColorStop(1, 'rgba(96,66,0,0)'); c.fillStyle = q; c.fillRect(0, 0, w, w); }
    for (let i = 0; i < 46; i++) { c.strokeStyle = i % 3 ? `rgba(255,240,180,${0.15 + rnd() * 0.3})` : `rgba(60,45,10,${0.12 + rnd() * 0.25})`; c.lineWidth = 0.6 + rnd() * 1.2; const x = rnd() * w, y = rnd() * w, a = rnd() * 6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * rnd() * 46, y + Math.sin(a) * rnd() * 46); c.stroke(); }
  });
  worn.wrapS = worn.wrapT = THREE.RepeatWrapping;
  const yellow = std({ map: worn, roughness: 0.42 }), rubber = std({ color: 0x191a1c, roughness: 0.74 }), black = std({ color: 0x0c0d0f, roughness: 0.5 }), steel = std({ color: 0xc9ced4, roughness: 0.32, metalness: 1 });
  /* printed nylon: layers of 0.5 mm, each a little different in width and shade. v of the picture runs along the tool axis */
  const PERIOD = 16, tone = Array.from({ length: 32 }, () => [rnd(), rnd()]);
  const relief = picture(8, 512, (c, w, h) => { const im = c.createImageData(w, h); for (let y = 0; y < h; y++) { const f = ((y & 15) + 0.5) / 8 - 1, n = -f * Math.abs(f) * (0.7 + 0.4 * tone[y >> 4][0]); for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; im.data[o] = 128; im.data[o + 1] = 128 - n * 96; im.data[o + 2] = 128 + 127 * Math.sqrt(1 - n * n * 0.5); im.data[o + 3] = 255; } } c.putImageData(im, 0, 0); }, true);
  const layers = picture(8, 512, (c, w, h) => { for (let y = 0; y < h; y++) { const f = Math.abs(((y & 15) + 0.5) / 8 - 1), q = (1 + (tone[y >> 4][1] - 0.5) * 0.09) * (1 - 0.24 * f ** 5); c.fillStyle = `rgb(${172 * q | 0},${177 * q | 0},${184 * q | 0})`; c.fillRect(0, y, w, 1); } });
  relief.wrapS = relief.wrapT = layers.wrapS = layers.wrapT = THREE.RepeatWrapping;
  const nylon = std({ map: layers, normalMap: relief, roughness: 0.62 });
  const layered = (geo) => { const u = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i), p.getZ(i) / PERIOD); return geo; };
  const screw = (r, pos, rot, to = g, mat = steel) => { const s = new THREE.Group(); add(lathe([[0, 0], [r, 0], [r, r * 0.8], [r * 0.86, r], [0, r]], 24), mat, null, null, s); add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.1, 6).rotateX(PI / 2), black, [0, 0, r + 0.02], null, s); s.position.set(...pos); if (rot) s.rotation.set(...rot); to.add(s); return s; };

  /* The socket is an elbow: it leaves the flange upright and turns back by LEAN on a radius of BEND. The grip stands on its floor,
     and from that follows where the scanner is. The middle of the head ends up 17 mm behind the tool axis */
  const LEAN = 20, S = Math.sin(LEAN * RAD), C = Math.cos(LEAN * RAD), BEND = 30, FOOT = [-2, 24], FLOOR = -82, AXIS = 11.8;
  const at = [0, FOOT[0] + BEND * (1 - C) - AXIS * C - FLOOR * S, FOOT[1] + BEND * S + AXIS * S - FLOOR * C];
  const gun = new THREE.Group(); gun.position.set(...at); gun.rotation.x = -LEAN * RAD; g.add(gun);
  const up = PI / 2, put = (geo, mat, pos, rot, deg) => add(geo, mat, pos, rot, gun, deg);

  /* ----- head: a wedge that opens towards the window ----- */
  put(loft([[50, 1, up, 14, 9, 8], [48, 1, up, 22, 14.5, 10], [42, 0.6, up, 26.5, 19, 11], [26, 0, up, 29, 22, 11], [4, 0, up, 31.5, 24, 10], [-18, 0.4, up, 34.5, 25.6, 9], [-36, 1, up, 37.5, 27, 9]], 4), yellow, null, null, 38);
  /* rubber: the rim round the window, and a cap over the back */
  const f = up + 0.10;          /* the front leans forward at the top */
  put(loft([[-30, 1, up, 36.8, 26.6, 9], [-31, 1, up + 0.02, 39.6, 29.2, 10.5], [-34, 1, up + 0.03, 40.6, 30.2, 11], [-42, 1.2, up + 0.06, 41.4, 30.8, 11], [-52, 1.4, f, 41.8, 31.2, 11], [-54.6, 1.4, f, 40.6, 30, 10.4], [-55, 1.4, f, 38.6, 28, 9]], 3, [1, 0]), rubber, null, null, 40);
  put(loft([[-55, 1.4, f, 38.6, 28, 9], [-54.9, 1.4, f, 35.6, 25, 7], [-49.6, 1.4, f, 33.6, 22.6, 5]], 2, [0, 0]), black, null, null, 30);
  put(loft([[30, 0, up, 28.6, 21.6, 11], [31, 0, up, 30.6, 23.6, 12], [34, 0.2, up, 30.6, 23.6, 12], [44, 0.8, up, 28.4, 20.6, 12], [51, 1, up, 22, 14.6, 10], [53.4, 1, up, 13, 8, 7]], 4), rubber, null, null, 40);
  /* window: a pane of deep red plastic set back in the rim. Behind it a black well with the optics: the lens in its holder,
     four lamps in reflectors, the aiming diode. In the well's own frame z points out through the pane */
  const well = new THREE.Group(); well.position.set(0, -41.6, 1.2); well.rotation.x = f; gun.add(well);
  const inside = std({ color: 0x0b0b0d, roughness: 0.7 }), chrome = std({ color: 0xe4e6ea, roughness: 0.16, metalness: 1 }), lit = (color, k) => std({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 });
  const tube = rect(69.6, 48, 5.4); tube.holes.push(rect(67.2, 45.2, 4.4, THREE.Path));
  add(new THREE.ExtrudeGeometry(tube, { depth: 8.6, bevelEnabled: false, curveSegments: 6 }), inside, null, null, well);
  add(new THREE.ShapeGeometry(rect(68, 46, 4.6), 6), inside, [0, 0, 0.02], null, well, 0);
  add(plate(rect(30, 30, 5), 2.4, 0.5), std({ color: 0x1b1c20, roughness: 0.5 }), null, null, well);
  add(lathe([[0, 2], [10.4, 2], [10.4, 5.4], [9.6, 6.2], [7.4, 6.2], [6.6, 4.6], [0, 4.6]], 48), std({ color: 0x24262b, roughness: 0.34, metalness: 0.7 }), null, null, well);
  const iris = new THREE.SphereGeometry(13, 32, 6, 0, 2 * PI, 0, Math.asin(6.6 / 13)).rotateX(PI / 2); iris.translate(0, 0, 4.6 - Math.sqrt(13 * 13 - 6.6 * 6.6));
  add(iris, new THREE.MeshPhysicalMaterial({ color: 0x0c0610, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }), null, null, well, 60);
  for (const x of [-24.4, 24.4]) for (const y of [-12.6, 12.6]) {
    add(lathe([[0, 0], [1.6, 0], [1.6, 0.8], [4.6, 3.2], [5.2, 3.2], [5.2, 0], [0, 0]], 32), chrome, [x, y, 0.1], null, well);
    add(new THREE.CircleGeometry(1.7, 20), lit(0xff5a3c, 1.5), [x, y, 1.0], null, well, 0);
  }
  add(plate(rect(5, 3.4, 0.8), 1.6, 0.3), std({ color: 0x1b1c20, roughness: 0.5 }), [0, -18.2, 0], null, well);
  add(new THREE.CircleGeometry(0.9, 16), lit(0xff2a20, 2), [0, -18.2, 1.66], null, well, 0);
  add(new THREE.ShapeGeometry(rect(68.6, 47, 5), 8), new THREE.MeshPhysicalMaterial({ color: 0x9c0810, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.78, depthWrite: false }), [0, 0, 8.4], null, well, 0);
  /* top: status light and a keypad pad in rubber */
  put(plate(rect(30, 34, 6), 2, 0.6), rubber, [0, 4, 23.6], [-0.05, 0, 0]);
  put(plate(rect(17, 5, 2.4), 1.2, 0.4), std({ color: 0x37c55c, roughness: 0.25 }), [0, -5, 25.4], [-0.05, 0, 0]);
  for (let k = 0; k < 4; k++) put(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 14).rotateX(PI / 2), black, [-6 + k * 4, 12, 25.35]);
  /* sides: rating plate with a code, three ribs, screws */
  const code = picture(512, 288, (c, w, h) => { c.fillStyle = '#f7f7f3'; c.fillRect(0, 0, w, h); c.fillStyle = '#101114'; let x = 30; const bars = [3, 1, 2, 1, 1, 3, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 1, 2, 3, 1, 2, 1, 3, 1, 1, 2, 1, 2]; bars.forEach((b, i) => { if (!(i % 2)) c.fillRect(x, 26, b * 5.4, 150); x += b * 5.4; }); c.font = '700 50px Arial'; c.fillText('5 V  0.3 A  660 nm', 30, 244); });
  for (const s of [-1, 1]) {
    const turn = Math.atan2(3, 22), q = new THREE.Group(); q.position.set(s * 33.1, -7, 1.5); q.rotation.set(0, 0, -s * -turn); gun.add(q);
    const m = add(new THREE.PlaneGeometry(31, 17.4), std({ map: code, roughness: 0.5 }), [s * 0.35, 0, 0], null, q, 0);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, s, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, 0, 0)));
    screw(1.9, [s * 29.6, 21, 9], [0, s * PI / 2, 0], gun, black); screw(1.9, [s * 29.6, 21, -9], [0, s * PI / 2, 0], gun, black);
  }

  /* ----- grip: rubber over plastic, ribbed, with the trigger in front ----- */
  const down = PI, grip = [];
  put(loft([[8, -14, down, 24, 30, 12], [9, -22, down, 21.5, 27.5, 12], [10, -29, down, 19.2, 24.6, 12], [10.6, -34, down, 18, 23, 12]], 4), yellow, null, null, 40);
  for (let z = -32; z > FLOOR; z -= 1) { const rib = z < -40 && z > -70 ? [0, 0.8, 0.9, 0.8][-z % 4] : 0.5; grip.push([10.8 + (-32 - z) * 0.03, z, down, 17 + rib, 21.4 + rib * 0.8, 11.5]); }
  put(loft(grip, 1), rubber, null, null, 50);
  const tr = new THREE.Shape(); tr.moveTo(-14, -24); tr.quadraticCurveTo(-20.5, -25, -21.5, -30); tr.quadraticCurveTo(-17.2, -39, -19.4, -52); tr.quadraticCurveTo(-18, -55, -10, -55); tr.lineTo(-6, -24); tr.closePath();
  const tg = plate(tr, 14, 3.2, 12); tg.rotateX(PI / 2).rotateZ(PI / 2); put(tg, yellow, [-7, 0, 0]);

  /* ----- socket, printed in one piece: a flange on the module and an elbow of constant section that takes the end of the grip.
     Two bolts go through socket and grip ----- */
  const w = (y, z) => [at[1] + y * C + z * S, at[2] - y * S + z * C];          /* scanner frame to tool frame, in the y-z plane */
  const cup = (z, a, b, r) => [...w(AXIS, z), -LEAN * RAD, a, b, r], elbow = [[FOOT[0], FOOT[1] - 1, 0, 21.3, 25.5, 14.6]];
  for (let k = 0; k <= 5; k++) { const t = k / 5 * LEAN * RAD; elbow.push([FOOT[0] + BEND * (1 - Math.cos(t)), FOOT[1] + BEND * Math.sin(t), -t, 21.3, 25.5, 14.6]); }
  elbow.push(cup(-61.4, 21.3, 25.5, 14.6), cup(-60.4, 20.6, 24.8, 13.9), cup(-60.4, 18.2, 22.5, 11.9), cup(-63, 18.2, 22.5, 11.9));
  add(layered(lathe([[0, 19.5], [28.9, 19.5], [29.5, 20.1], [29.5, 23.4], [28.9, 24], [0, 24]], 96)), nylon);
  add(layered(loft(elbow, 1, [0, 0])), nylon, null, null, g, 40);
  for (const v of [-9.5, 9.5]) for (const s of [-1, 1]) {
    const q = w(AXIS + v, -72), b = new THREE.Group(); b.position.set(s * 21.25, q[0], q[1]); b.rotation.y = s * PI / 2; g.add(b);
    add(lathe([[0, 0], [4.6, 0], [4.6, 0.8], [0, 0.8]], 28), steel, null, null, b);
    if (s > 0) screw(3, [0, 0, 0.8], null, b);
    else { add(lathe([[0, 0.8], [4.1, 0.8], [4.1, 3.4], [3.7, 3.8], [0, 3.8]], 6), steel, null, [0, 0, 0.4], b, 20); add(lathe([[0, 3.6], [1.9, 3.6], [1.9, 5], [1.6, 5.3], [0, 5.3]], 20), steel, null, null, b); }
  }
  for (const a of [4, 90, 176]) screw(2, [Math.cos(a * RAD) * 26.8, Math.sin(a * RAD) * 26.8, 24]);

  const seen = new Set();
  g.traverse((o) => { o.position.multiplyScalar(0.001); if (o.isMesh && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.scale(0.001, 0.001, 0.001); } });
  g.add(buildModule(M));
  return g;
}
