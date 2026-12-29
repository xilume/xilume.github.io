/* Camera: a finned cube camera with a C-mount lens on a bent sheet-metal bracket, a ring of LEDs clamped on the end of the lens.
   Drawn in millimetres and turned into metres at the end. Frame as in stage/geo.mjs. */
import { lathe, crease, buildModule } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 14 };

export function build(THREE, M) {
  const g = new THREE.Group(), PI = Math.PI;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, pos, rot, to = g, deg) => { const m = new THREE.Mesh(deg === 0 ? geo : crease(geo, deg), mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); to.add(m); return m; };
  const picture = (w, h, draw, data) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (!data) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  /* a box with all edges rounded */
  const box = (w, d, h, r = 1, n = 2) => {
    const N = 2 * n + 1, b = new THREE.BoxGeometry(w, d, h, N, N, N), p = b.attributes.position, q = b.attributes.normal, H = [w / 2, d / 2, h / 2], v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const c = [0, 0, 0], o = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const j = Math.round((p.getComponent(i, k) / H[k] / 2 + 0.5) * N), s = j <= n ? -1 : 1, e = s < 0 ? 1 - j / n : (j - n - 1) / n; c[k] = s * (H[k] - r); o[k] = s * Math.tan(e * PI / 4); }
      v.set(...o).normalize(); q.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c[0] + v.x * r, c[1] + v.y * r, c[2] + v.z * r);
    }
    return b;
  };
  const rect = (w, h, r, x = 0, y = 0, S = THREE.Shape) => { const s = new S(), a = w / 2, b = h / 2; s.moveTo(x - a + r, y - b); s.lineTo(x + a - r, y - b); s.absarc(x + a - r, y - b + r, r, -PI / 2, 0); s.lineTo(x + a, y + b - r); s.absarc(x + a - r, y + b - r, r, 0, PI / 2); s.lineTo(x - a + r, y + b); s.absarc(x - a + r, y + b - r, r, PI / 2, PI); s.lineTo(x - a, y - b + r); s.absarc(x - a + r, y - b + r, r, PI, PI * 1.5); return s; };
  const plate = (s, t, e = 0.35, seg = 8) => { const x = new THREE.ExtrudeGeometry(s, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: seg }); x.translate(0, 0, e); return x; };
  const cable = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), 90, r, 12), mat, null, null, g, 60);
  const steel = std({ color: 0xc9ced4, roughness: 0.32, metalness: 1 }), black = std({ color: 0x101114, roughness: 0.7 }), blackOx = std({ color: 0x26282c, roughness: 0.42, metalness: 0.8 });
  const screw = (r, pos, rot, mat = steel, to = g) => { const s = new THREE.Group(); add(lathe([[0, 0], [r, 0], [r, r * 0.95], [r * 0.9, r * 1.1], [0, r * 1.1]], 24), mat, null, null, s); add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.1, 6).rotateX(PI / 2), black, [0, 0, r * 1.1 + 0.02], null, s); s.position.set(...pos); if (rot) s.rotation.set(...rot); to.add(s); };

  const blue = std({ color: 0x1259b8, roughness: 0.46, metalness: 0.05, normalMap: picture(256, 256, (c, w) => {          /* powder coat: a fine orange peel */
    const h = new Float32Array(w * w), im = c.createImageData(w, w); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 900; k++) { const x = rnd() * w, y = rnd() * w, r = 5 + rnd() * 6, a = rnd() - 0.4; for (let j = -r | 0; j <= r; j++) for (let i = -r | 0; i <= r; i++) { const d = 1 - (i * i + j * j) / r / r; if (d > 0) h[((y + j + w) % w | 0) * w + ((x + i + w) % w | 0)] += a * d * d; } }
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, at = (i, j) => h[((j + w) % w) * w + (i + w) % w]; im.data[o] = 128 - (at(x + 1, y) - at(x - 1, y)) * 22; im.data[o + 1] = 128 + (at(x, y + 1) - at(x, y - 1)) * 22; im.data[o + 2] = 250; im.data[o + 3] = 255; }
    c.putImageData(im, 0, 0);
  }, true) });
  blue.normalMap.wrapS = blue.normalMap.wrapT = THREE.RepeatWrapping;
  const metric = (geo, k = 1 / 12) => { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * k, u.getY(i) * k); return geo; };
  const body = std({ color: 0xcdd1d6, roughness: 0.42, metalness: 0.75 }), alu = std({ color: 0xd3d7dc, roughness: 0.38, metalness: 0.75 });
  const lensBlack = std({ color: 0x17181b, roughness: 0.38, metalness: 0.55 }), jacket = std({ color: 0x1b1d21, roughness: 0.6 });

  /* ----- adapter, turned aluminium, on the tool module ----- */
  add(lathe([[0, 19.5], [26, 19.5], [27, 20.5], [27, 32], [26, 33], [0, 33]], 96), alu);
  add(lathe([[26.6, 25.4], [27.15, 25.4], [27.15, 26.6], [26.6, 26.6]], 96), blackOx);

  /* ----- bracket: 3 mm sheet, bent twice, powder coated ----- */
  const foot = rect(52, 43, 5, 0, -1.5);
  for (const x of [-19, 19]) for (const y of [-16, 13]) { const h = new THREE.Path(); h.absarc(x, y, 1.6, 0, 2 * PI, true); foot.holes.push(h); }
  add(metric(plate(foot, 3)), blue, [0, 0, 33]);
  for (const x of [-19, 19]) for (const y of [-16, 13]) screw(3.4, [x, y, 36], null, steel);
  const bend = (z, yc, a0) => { const s = new THREE.Shape(); s.absarc(0, 0, 5, a0, a0 + PI / 2, false); s.absarc(0, 0, 2, a0 + PI / 2, a0, true); s.closePath(); const b = new THREE.ExtrudeGeometry(s, { depth: 52, bevelEnabled: false, curveSegments: 10 }); b.rotateY(PI / 2).rotateX(PI / 2); return add(metric(b), blue, [-26, yc, z]); };
  bend(38, 22, -PI / 2);
  const up = new THREE.Shape();          /* upright, x across, y up from z = 38 */
  up.moveTo(-26, 0); up.lineTo(26, 0); up.lineTo(26, 85); up.absarc(20, 85, 6, 0, PI / 2, false); up.lineTo(-20, 91); up.absarc(-20, 85, 6, PI / 2, PI, false); up.closePath();
  up.holes.push(rect(20, 14, 3, 0, 15, THREE.Path));
  for (const x of [-22.6, 22.6]) up.holes.push(rect(3, 40, 1.5, x, 46, THREE.Path));
  add(metric(plate(up, 3)).rotateX(PI / 2), blue, [0, 27, 38]);
  /* camera is held to the upright from behind */
  for (const x of [-14, 14]) for (const z of [96, 116]) screw(2.8, [x, 27, z], [-PI / 2, 0, 0]);
  add(box(40, 2.4, 48, 0.4), black, [0, 23, 100]);

  /* ----- cube camera, 44 x 44 x 52 ----- */
  const Z = 74;
  add(box(39, 39, 50, 1), body, [0, 0, Z + 25], null, g, 0);
  add(box(44, 44, 5, 1), body, [0, 0, Z + 2.5], null, g, 0);
  for (let k = 0; k < 5; k++) add(box(44, 44, 2, 0.6), body, [0, 0, Z + 8.4 + k * 4.1], null, g, 0);
  add(box(44, 44, 24, 1.2, 3), body, [0, 0, Z + 40], null, g, 0);
  for (const x of [-18, 18]) for (const y of [-18, 18]) screw(2.1, [x, y, Z + 51.6], null, blackOx);
  /* plate on the front: what it is, and no figure, because nobody has built it */
  const label = picture(512, 256, (c, w, h) => { c.fillStyle = '#15171b'; c.fillRect(0, 0, w, h); c.fillStyle = '#eef1f4'; c.font = '700 84px Arial'; c.fillText('CAMERA', 28, 108); c.fillStyle = '#e8b23c'; c.fillRect(420, 46, 62, 62); c.fillStyle = '#5d636b'; c.fillRect(30, 152, 452, 5); c.strokeStyle = '#eef1f4'; c.lineWidth = 7; c.beginPath(); c.arc(60, 204, 24, 0, 7); c.stroke(); c.beginPath(); c.arc(60, 204, 9, 0, 7); c.fillStyle = '#eef1f4'; c.fill(); });
  const tag = std({ map: label, roughness: 0.5 });
  add(new THREE.PlaneGeometry(34, 17), tag, [0, -22.06, Z + 40], [PI / 2, 0, 0], g, 0);
  add(new THREE.CylinderGeometry(1.2, 1.2, 0.5, 14), std({ color: 0x45d06a, roughness: 0.3 }), [22, -14, Z + 45], [0, 0, PI / 2]);

  /* ----- lens ----- */
  const L = Z + 52;                                                        /* mount plane of the lens */
  add(lathe([[0, 0], [15.5, 0], [15.5, 2.6], [14.6, 3.2], [0, 3.2]], 64), steel, [0, 0, L]);
  add(lathe([[0, 3], [16.6, 3], [17.2, 3.6], [17.2, 9.4], [16.6, 10], [16.2, 10], [16.2, 11], [18, 11], [18.4, 11.4], [18.4, 21.4], [18, 21.8], [16.8, 21.8], [16.8, 23], [18.6, 23], [19.2, 23.6], [19.2, 38.4], [18.4, 39.4], [17.4, 39.4], [17, 39], [15.6, 36.4], [15.6, 33], [0, 33]], 96), lensBlack, [0, 0, L]);
  const knurl = (r, z0, z1, n) => { const s = new THREE.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * 2 * PI, q = r + [0, 0.55, 0.55, 0][i % 4]; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); const h = new THREE.Path(); h.absarc(0, 0, r - 1.4, 0, 2 * PI, true); s.holes.push(h); add(plate(s, z1 - z0, 0.3, 8), lensBlack, [0, 0, z0], null, g, 20); };
  knurl(18.5, L + 12.4, L + 16.6, 64); knurl(19.3, L + 30, L + 37, 68);
  const scale = (r, z, h, text) => {          /* white figures printed round the barrel */
    const t = picture(2048, 64, (c, w, ht) => { c.fillStyle = '#17181b'; c.fillRect(0, 0, w, ht); c.fillStyle = '#f4f5f2'; c.font = '700 50px Arial'; c.textAlign = 'center'; for (let k = 0; k < 2; k++) text.forEach((q, i) => c.fillText(q, (k + (i + 0.5) / text.length) * w / 2, 50)); });
    add(new THREE.CylinderGeometry(r, r, h, 72, 1, true).rotateX(PI / 2), std({ map: t, roughness: 0.42, metalness: 0.3 }), [0, 0, z], null, g, 60);
  };
  scale(17.26, L + 6.4, 4.4, ['|', '·', '|', '·', '|', '·', '|', '·']);
  scale(19.26, L + 26.6, 4.6, ['∞', '·', '|', '·', '|', '·']);
  for (const a of [-1.15, 1.7]) { const s = new THREE.Group(); add(lathe([[0, 0], [1.5, 0], [1.5, 3], [2.4, 3.2], [2.4, 6.4], [2, 6.8], [0, 6.8]], 20), steel, null, null, s); s.position.set(Math.cos(a) * 17.6, Math.sin(a) * 17.6, L + 19.2); s.rotation.set(0, PI / 2, 0); s.rotation.order = 'ZYX'; s.rotation.z = a; g.add(s); }
  const eye = picture(256, 256, (c, w) => {          /* what one sees in a coated lens: dark, with rings of green and violet */
    const r = c.createRadialGradient(118, 112, 4, 128, 128, 126); r.addColorStop(0, '#0a0d16'); r.addColorStop(0.34, '#0b1020'); r.addColorStop(0.5, '#1d2c5c'); r.addColorStop(0.62, '#12283a'); r.addColorStop(0.8, '#3c2a66'); r.addColorStop(0.93, '#141826'); r.addColorStop(1, '#050608'); c.fillStyle = r; c.fillRect(0, 0, w, w);
    c.fillStyle = 'rgba(190,215,255,.75)'; c.beginPath(); c.ellipse(86, 78, 26, 13, -0.75, 0, 7); c.fill(); c.fillStyle = 'rgba(160,255,215,.35)'; c.beginPath(); c.ellipse(168, 176, 13, 7, -0.75, 0, 7); c.fill();
  });
  const glass = new THREE.SphereGeometry(34, 48, 8, 0, 2 * PI, 0, 0.476).rotateX(PI / 2), u = glass.attributes.uv, gp = glass.attributes.position;
  for (let i = 0; i < u.count; i++) u.setXY(i, 0.5 + gp.getX(i) / 31.4, 0.5 + gp.getY(i) / 31.4);
  add(glass, new THREE.MeshPhysicalMaterial({ map: eye, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }), [0, 0, L + 38.6 - 34], null, g, 60);

  /* ----- ring light: sits on the front of the lens, held by three thumbscrews ----- */
  const R = L + 25.4;
  add(lathe([[20.6, 0], [34.2, 0], [35, 0.8], [35, 2.6], [34.2, 3], [34.2, 4], [35, 4.4], [35, 6.2], [34.2, 6.6], [34.2, 7.6], [35, 8], [35, 12.4], [34.5, 13], [33.4, 13], [33.2, 12.8], [33.2, 10.6], [22.6, 10.6], [22.6, 12.8], [22.4, 13], [21, 13], [20.6, 12.6], [20.6, 0]], 112), blackOx, [0, 0, R]);
  const board = std({ color: 0xf1f3f1, roughness: 0.55 }), chip = std({ color: 0xffffff, roughness: 0.4 }), glow = std({ color: 0xffc400, roughness: 0.35 });
  add(new THREE.RingGeometry(22.6, 33.2, 96), board, [0, 0, R + 10.8], null, g, 0);
  const cg = new THREE.BoxGeometry(3.2, 3.2, 1), gg = new THREE.CircleGeometry(1.35, 12);
  for (const [r, n, o] of [[25.3, 18, 0], [30.5, 24, 0.5]]) for (let i = 0; i < n; i++) { const a = (i + o) / n * 2 * PI; add(cg.clone(), chip, [Math.cos(a) * r, Math.sin(a) * r, R + 11.3], [0, 0, a]); add(gg.clone(), glow, [Math.cos(a) * r, Math.sin(a) * r, R + 11.84], null, g, 0); }
  for (const a of [-PI / 2, PI / 6, 5 * PI / 6]) {
    const s = new THREE.Group(), n = 20, k = new THREE.Shape();
    for (let i = 0; i < n * 2; i++) { const t = i / (n * 2) * 2 * PI, q = 3.3 + (i % 2 ? 0.34 : 0); k[i ? 'lineTo' : 'moveTo'](Math.cos(t) * q, Math.sin(t) * q); }
    add(lathe([[0, 0], [1.9, 0], [1.9, 1.6], [0, 1.6]], 20), steel, null, null, s); add(plate(k, 4.4, 0.4, 1), steel, [0, 0, 1.4], null, s, 20);
    s.rotation.order = 'ZYX'; s.rotation.set(0, PI / 2, a); s.position.set(Math.cos(a) * 34.4, Math.sin(a) * 34.4, R + 5.3); g.add(s);
  }

  /* ----- cables: the camera's goes straight down through a grommet in the foot, the light's down the edge of the upright into a gland ----- */
  add(lathe([[0, 0], [7.4, 0], [7.4, 2], [6.9, 2.4], [6.9, 4], [0, 4]], 40), steel, [0, -4, Z - 4]);
  knurlPlug(6.8, Z - 15, Z - 4);
  function knurlPlug(r, z0, z1) { const s = new THREE.Shape(), n = 28; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 2 * PI, q = r + (i % 2 ? 0.5 : 0); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); add(plate(s, z1 - z0, 0.4, 1), steel, [0, -4, z0], null, g, 20); }
  add(lathe([[0, 0], [3.6, 0], [4.6, 1.4], [5.6, 6], [5.6, 7], [0, 7]], 32), black, [0, -4, Z - 22]);
  add(lathe([[0, 0], [6.4, 0], [6.8, 0.5], [6.8, 1.5], [5.2, 2.6], [3.6, 2.6], [3.3, 2.2], [0, 2.2]], 32), black, [0, -4, 36]);
  cable([[0, -4, Z - 18], [0.5, -4.3, Z - 24], [0.6, -4.3, 44], [0, -4, 39], [0, -4, 35]], 2.9, jacket);
  const gland = (a, r) => { const s = new THREE.Group(); add(lathe([[0, 0], [r + 2.6, 0], [r + 2.6, 3.4], [r + 2.2, 3.8], [0, 3.8]], 6), black, null, null, s); add(lathe([[0, 3.6], [r + 1.9, 3.6], [r + 1.7, 7.6], [r + 0.9, 9.2], [0, 9.2]], 28), black, null, null, s); s.rotation.order = 'ZYX'; s.rotation.set(0, PI / 2, a); s.position.set(Math.cos(a) * 26.4, Math.sin(a) * 26.4, 26); g.add(s); };
  const B = 1.05;
  gland(B, 1.7);
  const on = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  add(lathe([[0, -5], [2.1, -5], [2.8, -1], [2.8, 0], [0, 0]], 20), black, [26.6, 17, R]);
  cable([[26.6, 17, R - 2], [26.7, 17.6, R - 8], [28, 26, 132], [28, 29.6, 118], [28, 29.8, 98], [28, 29.8, 84], [28, 29.8, 70], [29, 34, 40], [24, 39, 28.5], on(B, 40, 26), on(B, 32, 26)], 1.6, jacket);
  /* cable ties to the edge of the upright */
  const nylon = std({ color: 0xf2f2ec, roughness: 0.6 });
  for (const z of [70, 97]) { const s = rect(8, 10.4, 2, 27.2, 27.4); s.holes.push(rect(6.6, 9, 1.4, 27.2, 27.4, THREE.Path)); add(plate(s, 2.6, 0.2, 5), nylon, [0, 0, z - 1.3]); add(box(3.6, 3.4, 3.8, 0.5, 1), nylon, [32, 29, z]); }

  const seen = new Set();
  g.traverse((o) => { o.position.multiplyScalar(0.001); if (o.isMesh && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.scale(0.001, 0.001, 0.001); } });
  g.add(buildModule(M));
  return g;
}
