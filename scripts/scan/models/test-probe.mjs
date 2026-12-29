/* Test probe: a red and a black probe with sprung needles, side by side in a slotted plate of glass-fibre laminate on brass spacers,
   a clear sleeve round both handles. Drawn in millimetres and turned into metres at the end. Frame as in stage/geo.mjs. */
import { lathe, crease, buildModule } from '/stage/geo.mjs';

export const pose = { how: 'stand', turn: 26 };

export function build(THREE, M) {
  const g = new THREE.Group(), PI = Math.PI;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, pos, rot, to = g, deg) => { const m = new THREE.Mesh(deg === 0 ? geo : crease(geo, deg), mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); to.add(m); return m; };
  const picture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const rect = (w, h, r, x = 0, y = 0, S = THREE.Shape) => { const s = new S(), a = w / 2, b = h / 2; s.moveTo(x - a + r, y - b); s.lineTo(x + a - r, y - b); s.absarc(x + a - r, y - b + r, r, -PI / 2, 0); s.lineTo(x + a, y + b - r); s.absarc(x + a - r, y + b - r, r, 0, PI / 2); s.lineTo(x - a + r, y + b); s.absarc(x - a + r, y + b - r, r, PI / 2, PI); s.lineTo(x - a, y - b + r); s.absarc(x - a + r, y - b + r, r, PI, PI * 1.5); return s; };
  const plate = (s, t, e = 0.35, seg = 12) => { const x = new THREE.ExtrudeGeometry(s, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: seg }); x.translate(0, 0, e); return x; };

  const brass = std({ color: 0xd6a84c, roughness: 0.3, metalness: 1 }), gold = std({ color: 0xeebb4d, roughness: 0.2, metalness: 1 }), steel = std({ color: 0xc9ced4, roughness: 0.32, metalness: 1 }), dark = std({ color: 0x141518, roughness: 0.6 });
  const pom = std({ color: 0xefede6, roughness: 0.46 });
  const red = std({ color: 0xd0141b, roughness: 0.34 }), black = std({ color: 0x17181b, roughness: 0.38 }), redSoft = std({ color: 0xb91218, roughness: 0.62 }), blackSoft = std({ color: 0x1c1d20, roughness: 0.66 });
  const screw = (r, pos, mat = steel) => { const s = new THREE.Group(); add(lathe([[0, 0], [r, 0], [r, r * 0.8], [r * 0.86, r], [0, r]], 24), mat, null, null, s); add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.1, 6).rotateX(PI / 2), dark, [0, 0, r + 0.02], null, s); s.position.set(...pos); g.add(s); };

  /* ----- foot, turned from white acetal ----- */
  const Z = 35;
  add(lathe([[0, 19.5], [27, 19.5], [27.6, 20.1], [27.6, 21.6], [27.1, 22], [27.1, 22.6], [27.6, 23], [27.6, 31.4], [27, 32.4], [25.4, Z - 0.6], [24.8, Z], [0, Z]], 96), pom, null, null, g, 30);
  /* four hexagonal brass spacers */
  const PZ = 60, T = 6;
  for (const x of [-12.5, 12.5]) for (const y of [-16.6, 16.6]) { add(lathe([[0, 0], [3, 0], [3.4, 0.5], [3.4, PZ - Z - 0.5], [3, PZ - Z], [0, PZ - Z]], 6), brass, [x, y, Z], [0, 0, 0.3], g, 20); }

  /* ----- plate: yellow-green laminate, slot for the pitch, printed scale ----- */
  const face = picture(1024, 647, (c, w, h) => {
    c.fillStyle = '#c3bf63'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { c.fillStyle = x % 16 ? 'rgba(255,255,210,.10)' : 'rgba(70,80,10,.08)'; c.fillRect(x, 0, 4, h); }
    for (let y = 0; y < h; y += 8) { c.fillStyle = y % 16 ? 'rgba(255,255,210,.10)' : 'rgba(70,80,10,.08)'; c.fillRect(0, y, w, 4); }
    c.fillStyle = '#23261a'; const mm = w / 76;
    for (let i = -28; i <= 28; i += 1) c.fillRect(w / 2 + i * mm - 2, h - 5.2 * mm - (i % 5 ? 0 : 16), 4, i % 5 ? 24 : 40);
    c.font = '700 46px Arial'; c.textAlign = 'center'; for (const i of [-20, -10, 0, 10, 20]) c.fillText(String(Math.abs(i)), w / 2 + i * mm, h - 0.6 * mm);
  });
  const slab = rect(76, 48, 5); slab.holes.push(rect(54, 8, 4, 0, 0, THREE.Path));
  const lam = plate(slab, T, 0.4), lu = lam.attributes.uv, ln = lam.attributes.normal, lp = lam.attributes.position;
  for (let i = 0; i < lu.count; i++) lu.setXY(i, lp.getX(i) / 76 + 0.5, Math.abs(ln.getZ(i)) > 0.5 ? lp.getY(i) / 48 + 0.5 : 0.55 + lp.getZ(i) / 300);
  add(lam, std({ map: face, roughness: 0.4 }), [0, 0, PZ]);
  for (const x of [-12.5, 12.5]) for (const y of [-16.6, 16.6]) screw(2.9, [x, y, PZ + T]);
  const edge = std({ color: 0x8d8a3c, roughness: 0.6 });
  for (const k of [2, 4]) add(plate(rect(76.12, 48.12, 5.06), 0.35, 0.05), edge, [0, 0, PZ + k - 0.17]);
  const top = PZ + T;

  /* ----- one probe: boot, handle with grooves, finger guard, nose, spring barrel, needle ----- */
  const probe = (x, hard, soft) => {
    const p = new THREE.Group(); p.position.x = x; g.add(p);
    const on = (prof, mat, seg = 48, deg) => add(lathe(prof, seg), mat, null, null, p, deg);
    on([[0, PZ - 15], [2.6, PZ - 15], [2.8, PZ - 13], ...[0, 1, 2].flatMap((k) => [[3 + k * 0.4, PZ - 12.6 + k * 3], [3.5 + k * 0.4, PZ - 12.2 + k * 3], [3.5 + k * 0.4, PZ - 10.9 + k * 3], [3 + k * 0.4, PZ - 10.5 + k * 3]]), [4.4, PZ - 3.6], [5.2, PZ - 3], [0, PZ - 3]], soft, 32);
    on([[0, PZ - 3.4], [7.4, PZ - 3.4], [7.8, PZ - 3], [7.8, PZ - 0.4], [7.4, PZ], [0, PZ]], brass, 6, 20);          /* nut under the plate */
    on([[0, top], [8.6, top], [8.6, top + 1.2], [0, top + 1.2]], steel, 40);
    /* handle */
    const h = [[0, top + 1], [6.6, top + 1], [7.1, top + 2]];
    for (let k = 0; k < 7; k++) { const z = top + 7 + k * 3.6; h.push([7.1, z], [6.2, z + 0.5], [6.2, z + 1.4], [7.1, z + 1.9]); }
    h.push([7.1, top + 35], [7.6, top + 38], [8.6, top + 40.4], [9.8, top + 41.6], [10.6, top + 42.4], [10.8, top + 43.2], [10.6, top + 44], [9.8, top + 44.4], [6.6, top + 45], [5.8, top + 46.6], [5, top + 54], [4, top + 63], [3.6, top + 66.4], [3.2, top + 67], [0, top + 67]);
    on(h, hard, 64, 30);
    /* sprung needle: nickel barrel with a crimp, gold plunger with a spear point */
    const b = top + 66;
    on([[0, b], [2.2, b], [2.2, b + 5], [2, b + 5.3], [2, b + 5.9], [2.2, b + 6.2], [2.2, b + 13], [1.9, b + 13.6], [0, b + 13.6]], steel, 28);
    on([[0, b + 13], [1.35, b + 13], [1.35, b + 26], [1.25, b + 27], [0.12, b + 33], [0, b + 33.05]], gold, 24, 20);
  };
  const P = 13.5;
  probe(-P, red, redSoft); probe(P, black, blackSoft);

  /* ----- clear sleeve: a stadium-shaped tube standing on the plate, held by two clips ----- */
  const clear = new THREE.MeshPhysicalMaterial({ color: 0x8fb9c4, roughness: 0.08, transparent: true, opacity: 0.13, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
  const rim = new THREE.MeshStandardMaterial({ color: 0xa9d3de, roughness: 0.2, transparent: true, opacity: 0.55, depthWrite: false });
  const wall = (z0, z1, mat, grow = 0) => { const s = rect(51 + grow, 25.4 + grow, 12.6 + grow / 2); s.holes.push(rect(47.4, 21.8, 10.8, 0, 0, THREE.Path)); add(plate(s, z1 - z0, 0.2, 20), mat, [0, 0, z0], null, g, 30).castShadow = false; };
  wall(top, top + 38, clear); wall(top + 38, top + 39.6, rim, 0.6); wall(top, top + 2.4, rim, 1.6);
  /* warning on the sleeve */
  const warn = picture(512, 224, (c, w, h) => { c.fillStyle = '#ffd400'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#111'; c.beginPath(); c.moveTo(112, 34); c.lineTo(196, 186); c.lineTo(28, 186); c.closePath(); c.fill(); c.fillStyle = '#ffd400'; c.beginPath(); c.moveTo(122, 74); c.lineTo(88, 134); c.lineTo(110, 134); c.lineTo(98, 176); c.lineTo(138, 120); c.lineTo(115, 120); c.closePath(); c.fill(); c.fillStyle = '#111'; c.font = '700 74px Arial'; c.fillText('60 V DC', 208, 100); c.font = '700 54px Arial'; c.fillText('max. 1 A', 210, 176); });
  add(new THREE.PlaneGeometry(22, 9.6), std({ map: warn, roughness: 0.45 }), [0, -12.76, top + 11], [PI / 2, 0, 0], g, 0);

  /* ----- leads: each straight down from its boot into the foot through a grommet, with a little slack for the pitch.
     On the side of the foot a filled mark in the colour of the lead above it ----- */
  const lead = (s, mat, hard) => {
    const x = s * P, c = new THREE.CatmullRomCurve3([[x, 0, PZ - 13], [x + s * 0.3, -0.4, PZ - 17], [x + s * 2.2, -2.4, PZ - 20.6], [x + s * 0.8, -1, Z + 1.6], [x, 0, Z - 2]].map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    add(new THREE.TubeGeometry(c, 40, 2.1, 14), mat, null, null, g, 60);
    add(lathe([[0, 0], [5, 0], [5.4, 0.5], [5.4, 1.3], [4, 2.4], [2.9, 2.4], [2.6, 2], [0, 2]], 32), dark, [x, 0, Z]);
    add(new THREE.CircleGeometry(2.6, 28), hard, [s * 27.66, 0, 26], [0, s * PI / 2, 0], g, 0);
  };
  lead(-1, redSoft, red); lead(1, blackSoft, black);

  const seen = new Set();
  g.traverse((o) => { o.position.multiplyScalar(0.001); if (o.isMesh && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.scale(0.001, 0.001, 0.001); } });
  g.add(buildModule(M));
  return g;
}
