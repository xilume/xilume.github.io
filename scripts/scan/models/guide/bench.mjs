/* What stands around the tool in some pictures: a bench supply with two clips, a piece of wood with screws, a phone in a hand.
   These are drawn standing: millimetres, x to the right, y up, z towards the viewer. */
import { THREE, lathe, mesh, print, milled, coated, plain, cyl, pipe, brick, cable, stuff, group, loft, PI, V3 } from './kit.mjs';
import { tapper } from './parts.mjs';

const stand = (geo) => geo.rotateX(-PI / 2);          /* a piece made along z, set upright */
/* one figure of a seven-segment display, h high, at x, y (top left); slanted a little as they are */
function figure(c, x, y, h, n, dot) {
  const w = h * 0.5, t = h * 0.11, on = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'][n], g = t * 0.22;
  const bar = (x0, y0, x1, y1) => { c.beginPath(); if (y0 === y1) { c.moveTo(x0 + g, y0); c.lineTo(x0 + g + t / 2, y0 - t / 2); c.lineTo(x1 - g - t / 2, y0 - t / 2); c.lineTo(x1 - g, y0); c.lineTo(x1 - g - t / 2, y0 + t / 2); c.lineTo(x0 + g + t / 2, y0 + t / 2); } else { c.moveTo(x0, y0 + g); c.lineTo(x0 + t / 2, y0 + g + t / 2); c.lineTo(x0 + t / 2, y1 - g - t / 2); c.lineTo(x0, y1 - g); c.lineTo(x0 - t / 2, y1 - g - t / 2); c.lineTo(x0 - t / 2, y0 + g + t / 2); } c.closePath(); c.fill(); };
  c.save(); c.translate(x, y); c.transform(1, 0, -0.09, 1, h * 0.09, 0);
  const S = { a: [0, 0, w, 0], g: [0, h / 2, w, h / 2], d: [0, h, w, h], f: [0, 0, 0, h / 2], b: [w, 0, w, h / 2], e: [0, h / 2, 0, h], c: [w, h / 2, w, h] };
  for (const k of 'abcdefg') { c.fillStyle = on.includes(k) ? '#ff3b24' : '#3a0d0a'; bar(...S[k]); }
  c.fillStyle = dot ? '#ff3b24' : '#3a0d0a'; c.beginPath(); c.arc(w + t * 1.5, h, t * 0.62, 0, 7); c.fill(); c.restore();
}
/* bench supply, 150 wide, 80 high, 190 deep; its front at z = 0. volts and amps: what the display shows, as text ('3.60', '0.60') */
export function supply(volts = '3.60', amps = '0.60') {
  const S = stuff(), g = new THREE.Group(), W = 150, H = 80, k = 8;
  g.add(mesh(brick(W, H - 6, -190, -1.5, 3, 1.2), S.case, { pos: [0, H / 2 + 3, 0] }));
  for (const x of [-58, 58]) for (const z of [-170, -22]) g.add(mesh(stand(cyl(7, 0, 6.5, 1, 20)), S.rubber, { pos: [x, 0, z] }));
  g.add(mesh(brick(W + 1.6, H - 4.4, -1.6, 0, 3.6, 0.5), S.panel, { pos: [0, H / 2 + 3, 0] }));
  const face = print(W * k, (H - 6) * k, (c, w, h) => {
    c.fillStyle = '#e4e6e9'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#0b0b0c'; c.beginPath(); c.roundRect(9 * k, 8 * k, 78 * k, 44 * k, 2.4 * k); c.fill();
    const line = (text, y, unit) => { let x = 16 * k; [...text].forEach((ch, i) => { if (ch === '.') return; figure(c, x, y, 15 * k, +ch, text[i + 1] === '.'); x += 13.4 * k; }); c.fillStyle = '#ff3b24'; c.font = `700 ${9 * k}px Arial`; c.fillText(unit, 70 * k, y + 14.6 * k); };
    line(volts, 11.5 * k, 'V'); line(amps, 32 * k, 'A');
    c.fillStyle = '#2b2e33'; c.font = `600 ${3.6 * k}px Arial`; c.textAlign = 'center';
    c.fillText('V', 104 * k, 12 * k); c.fillText('A', 132 * k, 12 * k); c.fillText('CV', 104 * k, 46 * k); c.fillText('CC', 132 * k, 46 * k);
    c.fillText('−', 107 * k, 71 * k); c.fillText('+', 129 * k, 71 * k); c.fillText('0 – 30 V     0 – 10 A', 48 * k, 60.5 * k);
    for (const [x, col] of [[104, '#35d04a'], [132, '#5b2220']]) { c.fillStyle = col; c.beginPath(); c.arc(x * k, 51.5 * k, 1.5 * k, 0, 7); c.fill(); }
    c.strokeStyle = '#2b2e33'; c.lineWidth = 0.35 * k; for (const x of [104, 132]) for (let a = -2.3; a <= 2.31; a += 0.46) { c.beginPath(); c.moveTo((x + 10.6 * Math.sin(a)) * k, (27 - 10.6 * Math.cos(a)) * k); c.lineTo((x + 12.2 * Math.sin(a)) * k, (27 - 12.2 * Math.cos(a)) * k); c.stroke(); }
  }, { roughness: 0.5 });
  g.add(mesh(new THREE.PlaneGeometry(W, H - 6), face, { keep: true, pos: [0, H / 2 + 3, 0.06] }));
  const y = (v) => H - v;          /* the panel is drawn from its top edge, 3 mm under the top of the case */
  /* the scale runs from -2.3 to 2.3: 3.6 of 30 V, and the limit at 2 of 10 A */
  for (const [x, a] of [[-75 + 104, 1.75], [-75 + 132, 1.38]]) {
    const kn = group(mesh(lathe([[0, 0], [8.6, 0], [8.2, 11], [7.2, 12.2], [0, 12.2]], 36), S.black), mesh(brick(1.1, 6.4, 12.15, 12.3, 0.4, 0.03), S.white, { pos: [0, 4.6, 0] })); kn.position.set(x, y(27), 0); kn.rotation.z = a; g.add(kn);
  }
  /* switch and the two sockets */
  g.add(mesh(brick(11, 7, 0, 2.2, 1, 0.5), S.black, { pos: [-75 + 22, y(68.5), 0] }), mesh(brick(7.6, 4.6, 1.6, 3.6, 0.6, 0.5), S.red, { pos: [-75 + 22, y(68.8), 0], rot: [0.16, 0, 0] }));
  const post = {};
  for (const [k2, x, mat] of [['minus', 107, S.black], ['plus', 129, S.red]]) {
    g.add(mesh(lathe([[2.1, 0], [6.2, 0], [6.2, 2], [5.4, 3], [5.4, 9.4], [4.6, 10.2], [2.1, 10.2], [2.1, 0]], 28), mat, { pos: [-75 + x, y(60), 0] }));
    post[k2] = [-75 + x, y(60), 10];
  }
  g.userData.at = post;
  return g;
}
/* a test lead: plug in the socket, cable, and a crocodile clip that bites at `tip`. from: the socket, in the same frame; dir: the way the clip points;
   roll: turn of the jaws about that; via: points the cable passes */
export function lead(mat, from, tip, dir, roll, via) {
  const S = stuff(), g = new THREE.Group(), d = V3(...dir).normalize(), c = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [2, 0], [2, 6], [4.3, 7], [4.3, 26], [3.2, 30], [0, 30]], 20), mat, { pos: [from[0], from[1], from[2] - 5] }));
  /* the clip, made pointing along +z with its tip at 0: two steel jaws, a sleeve */
  for (const s of [1, -1]) {
    const j = new THREE.Group(); j.add(mesh(brick(4.6, 1, -15, 0, 0.4, 0.2), S.plated, { pos: [0, s * 0.6, 0] }), mesh(brick(4.6, 2.6, -15, -9, 0.4, 0.3), S.plated, { pos: [0, s * 1.6, 0] }));
    for (let i = 0; i < 5; i++) j.add(mesh(brick(4.4, 0.7, -1.4 - i * 1.5, -0.6 - i * 1.5, 0.1, 0.1), S.plated, { pos: [0, s * 0.05, 0] }));
    j.position.set(0, s * 1.1, -15); j.rotation.x = s * 0.075; j.children.forEach((m) => { m.position.z += 15; }); c.add(j);
  }
  const ring = (z, w, h) => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 2 * PI; return V3(w * Math.cos(a), h * Math.sin(a), z); });
  c.add(mesh(loft([ring(-34, 2.4, 2.4), ring(-31, 3.2, 3.4), ring(-22, 3.9, 5.2), ring(-12.5, 3.6, 4.4), ring(-9.5, 3.3, 3.4)]), mat, { deg: 60 }));
  c.quaternion.setFromUnitVectors(V3(0, 0, 1), d).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), roll)); c.position.set(...tip); g.add(c);
  const end = V3(...tip).addScaledVector(d, -33.5), near = V3(...tip).addScaledVector(d, -44);
  g.add(cable([[from[0], from[1], from[2] + 24], [from[0], from[1] - 1, from[2] + 34], ...via, near.toArray(), end.toArray()], 1.7, mat, 140));
  return g;
}
/* a piece of wood, 150 x 70 x 18, with a row of screws: the first ones driven, the others started */
export function work() {
  const g = new THREE.Group(), wood = milled(0xcfa873, { roughness: 0.72, metalness: 0, tile: 70, deep: 0.25, seed: 4 });
  g.add(mesh(stand(brick(150, 70, 0, 18, 1.2, 0.6)), wood));
  const at = [];
  [-48, -16, 16, 48].forEach((x, i) => { const s = tapper(16); s.rotation.x = -PI / 2; const h = i < 1 ? 18.1 : 18 + 9; s.position.set(x, h, 0); g.add(s); at.push([x, h + 1.9, 0]); });
  g.userData.at = at;
  return g;
}

/* ---------- a phone in a right hand, filming ---------- */
/* phone: 71 x 147 x 8, its screen towards +z, its top towards +y. picture: what the screen shows (a canvas), or nothing */
export function phone(picture) {
  const S = stuff(), g = new THREE.Group();
  g.add(mesh(brick(71, 147, -4, 4, 9.5, 1.6), plain(0x22252a, 0.3, 0.6)));
  const screen = new THREE.MeshStandardMaterial({ map: picture ? Object.assign(new THREE.CanvasTexture(picture), { colorSpace: THREE.SRGBColorSpace }) : null, color: picture ? 0xffffff : 0x08090a, roughness: 0.16, metalness: 0 });
  g.add(mesh(new THREE.PlaneGeometry(65.4, 141.4), screen, { keep: true, pos: [0, 0, 4.04] }));
  g.add(mesh(brick(24, 26, -5.6, -4, 6, 0.5), plain(0x1a1c20, 0.25, 0.7), { pos: [-17, 52, 0] }));
  for (const p of [[-22, 58], [-22, 46], [-11, 52]]) g.add(mesh(cyl(4.2, -6.4, -5.5, 0.3, 20), S.hole, { pos: [p[0], p[1], 0] }));
  return g;
}
/* what the phone's screen shows round its picture: nothing but the marks of a camera */
export function finder(shot, w = 327, h = 707) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h); if (shot) x.drawImage(shot, 0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 5; x.beginPath(); x.arc(w / 2, h - 62, 30, 0, 7); x.stroke(); x.fillStyle = '#ff3b30'; x.beginPath(); x.roundRect(w / 2 - 13, h - 75, 26, 26, 6); x.fill();
  x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.roundRect(w / 2 - 50, 30, 100, 34, 17); x.fill(); x.fillStyle = '#ff3b30'; x.beginPath(); x.arc(w / 2 - 30, 47, 7, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '600 22px Arial'; x.fillText('0:12', w / 2 - 14, 55);
  return c;
}
/* the hand that holds it, in the phone's frame: fingers round its left edge, the thumb on its right edge, a sleeve */
export function hand() {
  const g = new THREE.Group(), skin = plain(0xdca988, 0.55), cloth = coated(0x2c3644, { roughness: 0.9, grain: 120, deep: 1, tile: 14 });
  const limb = (pts, r) => { const m = cable(pts, r, skin, 40); g.add(m); for (const p of [pts[0], pts[pts.length - 1]]) g.add(mesh(new THREE.SphereGeometry(r, 20, 14), skin, { pos: p, deg: 80 })); };
  g.add(mesh(brick(74, 78, -27, -4.6, 22, 9), skin, { pos: [5, -44, 0], deg: 60 }));
  [[-9, 6.5], [-26, 6.9], [-43, 6.7], [-59, 5.9]].forEach(([y, r], i) => limb([[-12, y - 4, -14], [-30, y - 1, -13], [-39 - r * 0.3, y + 1, -7.5], [-40.5 - r * 0.3, y + 2, 0.5], [-37.4, y + 2.8, 4.2 + r * 0.45], [-33.2 + i * 0.5, y + 3.2, 4.4 + r * 0.6]], r));
  limb([[30, -84, -16], [40, -66, -10], [43.4, -48, -1.5], [40, -34, 6.2], [34.6, -25, 8.6]], 8.4);
  g.add(mesh(brick(60, 40, -30, -6, 17, 9), skin, { pos: [12, -98, 0], deg: 60 }));
  const arm = [[14, -112, -19], [22, -160, -30], [34, -260, -52], [50, -420, -84]];
  g.add(cable(arm, 31, cloth, 30), mesh(pipe(27, 33.5, -9, 9, 32, 2.5), cloth, { pos: arm[0], rot: [PI / 2 - 0.2, 0, 0.16] }));
  return g;
}
