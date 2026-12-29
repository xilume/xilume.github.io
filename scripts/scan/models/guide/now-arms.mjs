/* Two robot arms that hold the screwdriver, each with a bracket and a cable of its own.
   Orange is what somebody had to make for this one pair of tool and arm; the arms themselves have no orange.
   Most parts are drawn in the frame of the tool (see now.mjs): z runs down the barrel from its rear end, the grip points to -y, the label looks to -x.
   A place round the barrel is given as an angle in that frame: 90 is the back of the barrel, 180 the label, 270 the grip. */
import { THREE, lathe, can, mesh, plate, soft, coated, milled, plain, cyl, pipe, brick, side, hexagon, turned, face, cable, aim, basis, stuff, group, PI, RAD } from './kit.mjs';
import { bolt } from './robot.mjs';

const round = (r, deg, z) => [r * Math.cos(deg * RAD), r * Math.sin(deg * RAD), z];
/* a turned piece from angle a0 to a1 (degrees) with its two flat ends closed. profile: [r, z], round the piece */
function sector(profile, a0, a1, mat, seg = 40) {
  const g = new THREE.Group(), s = new THREE.Shape(); profile.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1])); s.closePath();
  g.add(mesh(turned([...profile, profile[0]], a0 * RAD, a1 * RAD, seg), mat));
  for (const a of [a0 * RAD, a1 * RAD]) g.add(mesh(face(s, (r, z) => [r * Math.cos(a), r * Math.sin(a), z]), mat));
  return g;
}
/* a group that has the frame of the tool */
function frame(tool) { const g = new THREE.Group(); g.position.copy(tool.position); g.quaternion.copy(tool.quaternion); return g; }
/* a cap screw driven in along `dir`: the underside of its head at `at` */
const drive = (len, r, at, dir) => aim(bolt(len, r), at, dir.map((v) => -v));

let own = null;
/* what the two arms are made of */
function arms() {
  return own || (own = {
    paint: coated(0xd3d7dc, { roughness: 0.4, grain: 70, deep: 0.1, uneven: 0.03, tile: 40, clear: 0.35 }),          /* the big arm: light grey paint */
    seam: coated(0x24272c, { roughness: 0.5, grain: 80, deep: 0.25, tile: 20 }),
    alu: milled(0xc3c8ce, { roughness: 0.34, metalness: 0.9, tile: 30, deep: 0.1 }),
    sheet: milled(0x868c93, { roughness: 0.46, metalness: 0.8, tile: 30, deep: 0.12, seed: 5 }),          /* the plates of the small arm: a darker, duller metal */
    dark: milled(0x34383f, { roughness: 0.42, metalness: 0.7, tile: 30, deep: 0.1, seed: 12 }),          /* the small arm: anthracite anodised plates */
    lead: plain(0xf55f0f, 0.5),          /* the sheath of a cable somebody made */
    cast: coated(0x2a2d32, { roughness: 0.55, grain: 70, deep: 0.35, tile: 20, seed: 31 })
  });
}

/* ---------- the big arm: its wrist comes from above ---------- */
const FLANGE = -30;          /* the face of its flange, this far above the rear end of the barrel */
/* the last link with the flange looking down, the wrist joint and the lower end of the forearm. Drawn with z up, the face of the flange at z = 0;
   the joint turns about y, the forearm leans to -x */
function wrist() {
  const A = arms(), S = stuff(), g = new THREE.Group(), H = 74, add = (geo, mat, q) => { const m = mesh(geo, mat, q); g.add(m); return m; };
  add(lathe([[0, 0], [30.6, 0], [31.5, 0.9], [31.5, 7.2], [30.8, 8], [0, 8]], 72), A.alu);
  add(lathe(can(29.6, 7.8, 13, 0.4), 64), A.seam);
  add(lathe([[0, 12.4], [35.4, 12.4], [37.5, 14.6], [37.5, H], [0, H]], 72), A.paint);
  /* the joint: a drum across, with a dark cover on each end; the screws of the cover sit sunk in it */
  const drum = new THREE.Group(); drum.position.z = H; drum.rotation.x = PI / 2; g.add(drum);          /* its own z lies along y */
  drum.add(mesh(cyl(42, -48, 48, 4.4, 120), A.paint));
  for (const s of [1, -1]) {
    const c = new THREE.Group(); c.rotation.y = s > 0 ? 0 : PI; c.position.z = s * 47.6; drum.add(c);
    c.add(mesh(lathe(can(34.2, 0, 2.2, 0.4), 64), A.seam), mesh(lathe(can(33, 0, 6.6, 2.2), 64), A.paint));
    for (let k = 0; k < 6; k++) { const p = round(27, k * 60 + 30, 0); c.add(drive(6, 1.25, [p[0], p[1], 4.2], [0, 0, -1]), mesh(pipe(2.3, 3.2, 6.4, 6.64, 24, 0.02), S.hole, { pos: [p[0], p[1], 0] })); }
  }
  /* the forearm: a tube that goes on out of the picture */
  const fore = new THREE.Group(); fore.position.z = H; fore.rotation.y = -34 * RAD; g.add(fore);
  fore.add(mesh(lathe([[0, 20], [34, 20], [34, 60], [39, 520], [0, 520]], 72), A.paint), mesh(lathe([[33.6, 64], [34.5, 64], [34.6, 67], [33.7, 67]], 72), A.seam));
  /* the housing is one casting: where the last link and the forearm run into the drum there is a fillet */
  const low = mesh(blend(37.5, 42, 6), A.paint, { deg: 70 }); low.rotation.x = PI; low.position.z = H; g.add(low); fore.add(mesh(blend(34, 42, 6), A.paint, { deg: 70 }));
  return g;
}
/* the fillet between a drum along y (radius b) and a tube along +z (radius a) that runs into it: the path of a ball of radius f that rolls along both */
function blend(a, b, f, n = 120, m = 8) {
  const P = [], I = [];
  for (let i = 0; i <= n; i++) {
    const q = i / n * 2 * PI, c = Math.cos(q), s = Math.sin(q), z = Math.sqrt((b + f) ** 2 - ((a + f) * c) ** 2), d1 = V(-c, -s, 0), d2 = V(-(a + f) * c / (b + f), 0, -z / (b + f)), w = d1.angleTo(d2);
    for (let k = 0; k <= m; k++) { const t = k / m, d = d1.clone().multiplyScalar(Math.sin((1 - t) * w) / Math.sin(w)).addScaledVector(d2, Math.sin(t * w) / Math.sin(w)); P.push((a + f) * c + f * d.x, (a + f) * s + f * d.y, z + f * d.z); }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const p = i * (m + 1) + k, r = p + m + 1; I.push(p, p + 1, r, r, p + 1, r + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* the bracket for the big arm: a plate on the flange, a neck with four pockets for its screws, a short cup over the rear end of the barrel,
   and a tongue to a saddle that holds the tool where a hand holds it, at the grip. The barrel stays free */
function capBracket() {
  const S = stuff(), g = new THREE.Group(), add = (geo, q) => g.add(mesh(geo, S.body, q)), TOP = FLANGE;
  add(lathe([[0, TOP], [31, TOP], [32, TOP + 1], [32, TOP + 5.2], [31.2, TOP + 6], [0, TOP + 6]], 72));
  add(lathe([[0, TOP + 5.8], [15, TOP + 5.8], [15, -4.8], [0, -4.8]], 48));
  for (let k = 0; k < 4; k++) {
    g.add(sector([[14, TOP + 5.8], [31.2, TOP + 5.8], [26, -4.8], [14, -4.8]], k * 90 - 26, k * 90 + 26, S.body, 16));
    g.add(drive(16, 3, round(25, 45 + k * 90, TOP + 6), [0, 0, -1]));
  }
  add(lathe([[0, -5], [25.2, -5], [26, -4.2], [26, -0.6], [0, -0.6]], 72));
  g.add(sector([[22.2, -1], [26, -1], [26, 11], [25.2, 12], [22.2, 12]], -29, 209, S.body, 64));
  /* the tongue: from the foot over the back of the grip, into the saddle */
  add(side(soft([[-0.8, -14], [-24.2, -14], [-24.2, -31, 1.5], [-11.1, -40, 14], [-13.6, -56.3], [-7.7, -57.1], [-6.3, -47.5], [-2.7, -22], [-0.8, -16]]), -12, 12, 1, 12, 2));
  /* the saddle round the grip, square to the grip: the half at the back is one piece with the tongue, the half in front carries the solenoid.
     Drawn in the frame of the grip: y up the grip, z from its back to its front */
  const G = new THREE.Group(); G.position.set(0, GRIP[0], GRIP[1]); G.rotation.x = LEAN; g.add(G);
  const r = 18, R = 24, cb = -4.7, cf = 4.5, cut = 14, e = 29.5, a = Math.acos((cut + 0.2 - cf) / r);
  const put = (shape) => { const m = mesh(plate(shape, BAND[0], BAND[1], 1, 24, 2), S.body); basis(m, [0, 0, 1], [1, 0, 0], [0, 1, 0]); G.add(m); };
  const back = new THREE.Shape(); back.moveTo(cut - 0.2, -R); back.lineTo(cb, -R); back.absarc(cb, 0, R, -PI / 2, PI / 2, true); back.lineTo(cut - 0.2, R); back.lineTo(cut - 0.2, r); back.lineTo(cb, r); back.absarc(cb, 0, r, PI / 2, -PI / 2, false); back.lineTo(cut - 0.2, -r); back.closePath(); put(back);
  const cap = new THREE.Shape(); cap.moveTo(cut + 0.2, -R); cap.lineTo(e - 5, -R); cap.quadraticCurveTo(e, -R, e, -R + 5); cap.lineTo(e, R - 5); cap.quadraticCurveTo(e, R, e - 5, R); cap.lineTo(cut + 0.2, R); cap.lineTo(cut + 0.2, r * Math.sin(a)); cap.absarc(cf, 0, r, a, -a, true); cap.closePath(); put(cap);
  for (const x of [-21, 21]) G.add(drive(20, 1.5, [x, HALF, e], [0, 0, -1]));
  for (const u of CLIPS) G.add(mesh(brick(6.4, 9.5, u - 2.8, u + 2.8, 2, 0.7), S.black, { pos: [-R - 2.6, HALF, 0] }));
  /* the holder of the solenoid: a wall in front of the trigger, one piece with the front half of the saddle */
  add(side(soft([[56, -27, 2], [56, -67.5, 5], [42, -66.6, 0.5], [43.5, -55.5, 0.5], [49, -51, 2.5], [49, -27, 1]]), -10, 10, 0.8, 10, 2));
  return g;
}
/* the saddle: a point of the middle of the grip [y, z], how much the grip leans back, the width of the band along the grip, its middle, and where the clips sit */
const GRIP = [-56, 15.5], LEAN = Math.asin(0.147), BAND = [-4.6, 5.7], HALF = 0.5, CLIPS = [21, -4];
/* a point of the cable on the near side of the saddle, u millimetres in front of the middle of the grip */
const onBand = (u, x = -26.4) => [x, GRIP[0] + HALF * Math.cos(LEAN) - u * Math.sin(LEAN), GRIP[1] + HALF * Math.sin(LEAN) + u * Math.cos(LEAN)];

export function onArm(s, tool) {
  const A = arms(), S = stuff(), T = s.put(frame(tool));
  T.add(capBracket());
  /* at the trigger: a small solenoid on the holder; its pin goes through the wall and pushes the trigger in */
  T.add(mesh(cyl(6.6, 55.8, 74, 0.8, 32), S.black, { pos: [0, -39.5, 0] }), mesh(cyl(5.2, 73.6, 75.4, 0.5, 28), S.plated, { pos: [0, -39.5, 0] }), mesh(cyl(2.2, 44.8, 56, 0.4, 20), S.plated, { pos: [0, -39.5, 0] }));
  /* the cable: out of the solenoid, over the near side of the saddle under two clips, and in a free loop above the grip to the plug at the wrist */
  const D = 262, at = (q, z) => round(q, D, z), PLUG = -53;
  T.add(mesh(cyl(3.2, 5.5, 10.5, 0.6, 20).rotateX(PI / 2), S.black, { pos: [0, -39.5, 66] }));
  T.add(cable([[0, -49.5, 66], [-0.8, -54, 66.2], [-4.5, -59.5, 65.5], [-10.5, -64, 63], [-17, -66.5, 59], [-22.5, -66, 53.5], [-25.8, -63.5, 47.5], [-26.5, -61.2, 42.5], onBand(24), onBand(14), onBand(2), onBand(-8), onBand(-16, -26.5), [-26.6, -53.5, -8], [-26.3, -56, -17], [-24.5, -64, -25], [-21, -75, -31], [-17, -85.5, -36], [-14, -91.5, -43.5], [-12.5, -89.5, -51], at(80, PLUG - 0.5), at(72, PLUG), at(66, PLUG), at(61.5, PLUG)], 2.1, A.lead, 260));
  /* a round plug with a knurled nut in the socket of the arm */
  const plug = group(mesh(cyl(7.4, -1, 3.4, 0.6, 32), A.seam), mesh(cyl(6.3, 3.2, 11.6, 0.7, 32), S.plated), mesh(cyl(5.2, 11.4, 18.5, 0.8, 28), S.black), mesh(lathe([[0, 18.3], [4.4, 18.3], [3, 26.5], [0, 26.5]], 24), S.body));
  for (let k = 0; k < 18; k++) plug.add(mesh(brick(0.8, 1.3, 4.2, 10.6, 0.3, 0.2), S.plated, { pos: round(6.3, k * 20, 0), rot: [0, 0, k * 20 * RAD] }));
  T.add(aim(plug, at(36.8, PLUG), round(1, D, 0)));
  /* the arm itself: upright over the barrel, turned so that the joint shows its cover and the forearm leaves to the upper left */
  const W = group(wrist()), G = group(W); W.rotation.x = -PI / 2; G.rotation.y = -25 * RAD; G.position.set(...tool.userData.to([0, 0, FLANGE])); s.put(G);
}

/* ---------- the small arm: its last link comes from the right ---------- */
const ROBOT = 62;          /* where round the barrel the small arm stands: a little behind the right side */
const REACH = 70, MID = 37, RISE = 45, PIVOT = 82;          /* the face of its flange: this far from the axis of the barrel, its middle this far down the barrel */
const slot = (x0, x1, y, r) => { const p = new THREE.Path(); p.moveTo(x0, y - r); p.lineTo(x1, y - r); p.absarc(x1, y, r, -PI / 2, PI / 2, false); p.lineTo(x0, y + r); p.absarc(x0, y, r, PI / 2, PI * 1.5, false); return p; };
/* drawn with x along the last link away from the tool, y up, z towards the viewer; the face of the flange at x = 0 */
function smallArm() {
  const A = arms(), S = stuff(), g = new THREE.Group(), ax = new THREE.Group(); ax.rotation.y = PI / 2; g.add(ax);          /* what is turned about the link is made along z */
  ax.add(mesh(lathe([[0, 0], [19.2, 0], [20, 0.8], [20, 5.4], [19.4, 6], [0, 6]], 64), A.alu), mesh(lathe(can(17.2, 5.8, 8.4, 0.3), 48), A.cast));
  ax.add(mesh(lathe([[0, 8], [21.6, 8], [23, 9.4], [23, 64], [0, 64]], 64), A.dark), mesh(pipe(22.4, 23.5, 56, 59.5, 64, 0.4), A.alu));
  /* the block that tilts between the two plates of the forearm */
  g.add(mesh(brick(36, 38, -23.6, 23.6, 3, 1), A.dark, { pos: [PIVOT - 2, 0, 0] }));
  for (const x of [PIVOT - 14.5, PIVOT + 10.5]) for (const z of [-15, 15]) g.add(drive(6, 1.5, [x, 19, z], [0, -1, 0]));
  /* the forearm: two plates with long holes on a dark body, the joint on its end; it rises to the elbow, out of the picture */
  const f = new THREE.Group(); f.position.set(PIVOT, 0, 0); f.rotation.z = RISE * RAD; g.add(f);
  const s = new THREE.Shape(); s.moveTo(0, 22); s.absarc(0, 0, 22, PI / 2, PI * 1.5, false); s.lineTo(460, -22); s.lineTo(460, 22); s.closePath();
  for (let k = 0; k < 4; k++) s.holes.push(slot(44 + k * 84, 96 + k * 84, 2.5, 6.5));
  for (const z of [24, -29]) f.add(mesh(plate(s, z, z + 5, 0.5, 20, 1), A.sheet));
  f.add(mesh(brick(430, 42, -24, 24, 4, 1), A.dark, { pos: [250, 0, 0] }));          /* the body between the plates, with the drive of the wrist in it; its cover is screwed on from above */
  for (let k = 0; k < 6; k++) for (const z of [-17, 17]) f.add(drive(6, 1.5, [60 + k * 70, 21, z], [0, -1, 0]));
  for (let k = 0; k < 5; k++) { const x = 112 + k * 84; f.add(drive(8, 2, [x, 2.5, 29], [0, 0, -1]), drive(8, 2, [x, 2.5, -29], [0, 0, 1])); }
  /* the joint: a square motor stands on the near plate, four long screws through its end plate */
  f.add(mesh(brick(30, 30, 28.8, 32, 3, 0.5), A.alu), mesh(brick(29, 29, 31.8, 55, 3.5, 0.6), A.cast), mesh(brick(30, 30, 54.8, 58, 3, 0.6), A.alu), mesh(cyl(9, 57.8, 59.4, 0.5, 32), A.cast));
  for (const x of [-11, 11]) for (const y of [-11, 11]) f.add(drive(6, 1.25, [x, y, 58], [0, 0, -1]));
  f.add(mesh(lathe([[0, -29], [19, -29], [19, -53], [17.5, -55], [0, -55]], 56), A.dark));
  /* its own cable: from the flat plug in the box, over the joint, along the upper edge of the plate */
  const on = (x) => [PIVOT + x * Math.cos(RISE * RAD) - 19.2 * Math.sin(RISE * RAD), x * Math.sin(RISE * RAD) + 19.2 * Math.cos(RISE * RAD), 31.4];
  g.add(cable([[27, 19, 32.5], [27.4, 24.5, 32.5], [31.5, 31.5, 32.4], [42, 34.5, 32.2], [56, 32.5, 32], [70, 30, 31.8], [82, 32, 31.6], on(38), on(58), on(120), on(240), on(440)], 2.4, S.wBlack, 200));
  for (const x of [58, 142]) { const p = on(x); g.add(mesh(brick(5, 9, 29, 35, 1.2, 0.6), S.black, { pos: [p[0], p[1], 0], rot: [0, 0, RISE * RAD] })); }
  return g;
}
/* the box that turns the signal of the small arm into the pulses the servo wants: strapped to the last link, a flat plug in its end */
function signalBox() {
  const S = stuff(), g = new THREE.Group();
  g.add(mesh(brick(34, 23, 20.5, 37, 2.5, 1), S.body, { pos: [27, 0, 0] }), mesh(brick(14, 9, 29.7, 35.3, 0.8, 0.5), S.black, { pos: [27, 15, 0] }));
  g.add(drive(5, 1.2, [14.5, 7.5, 37], [0, 0, -1]), drive(5, 1.2, [39.5, -7.5, 37], [0, 0, -1]));
  g.add(mesh(cyl(2.8, 6.6, 10.4, 0.5, 20).rotateY(PI / 2), S.body, { pos: [0, -3, 28.5] }));
  /* two straps round the link and the box */
  const loop = (r, h, w, s) => { const u = Math.sqrt(r * r - h * h), a = Math.asin(h / r); s.moveTo(u, h); s.lineTo(w, h); s.lineTo(w, -h); s.lineTo(u, -h); s.absarc(0, 0, r, -a, a, true); return s; };
  const band = loop(24, 12.4, 37.9, new THREE.Shape()); band.holes.push(loop(23.05, 11.5, 37, new THREE.Path()));
  for (const x of [16, 36]) g.add(basis(mesh(plate(band, 0, 3.4, 0.3, 24, 1), S.black), [0, 0, 1], [0, -1, 0], [1, 0, 0], [x, 0, 0]));
  return g;
}
/* the bracket for the small arm, drawn with x from the barrel to the arm, y towards the viewer and z down the barrel:
   a rest against the back of the barrel with a stop over its rear end, a clamp of two halves, and a ribbed beam to a round plate on the flange */
function sideBracket() {
  const S = stuff(), g = new THREE.Group(), add = (geo, q) => g.add(mesh(geo, S.body, q)), r = 21.8, a = Math.acos(0.6 / r);
  const fixed = new THREE.Shape(); fixed.moveTo(0.6, -34); fixed.lineTo(25, -34); fixed.lineTo(30, -29); fixed.lineTo(30, 29); fixed.lineTo(25, 34); fixed.lineTo(0.6, 34); fixed.absarc(0, 0, r, a, -a, true); fixed.closePath();
  const cap = new THREE.Shape(), b = Math.atan2(26.4, -13); cap.moveTo(-0.6, 34); cap.lineTo(-13, 34); cap.absarc(0, 0, 29.5, b, 2 * PI - b, false); cap.lineTo(-13, -34); cap.lineTo(-0.6, -34); cap.absarc(0, 0, r, -(PI - a), PI - a - 2 * PI, true); cap.closePath();
  add(plate(fixed, 48, 60, 0.7, 20, 2)); add(plate(cap, 48, 60, 0.7, 20, 2));
  for (const y of [-30.2, 30.2]) g.add(drive(18, 2, [-13, y, 54], [1, 0, 0]));
  /* the rest: a shell against the back of the barrel with rounded edges, and a tongue over the rear end as a stop */
  const R = 27, h = 32 * RAD, k = 0.07, rest = new THREE.Shape(); rest.moveTo(r * Math.cos(h), -r * Math.sin(h)); rest.lineTo((R - 1.6) * Math.cos(h), -(R - 1.6) * Math.sin(h)); rest.quadraticCurveTo(R * Math.cos(h), -R * Math.sin(h), R * Math.cos(h - k), -R * Math.sin(h - k));
  rest.absarc(0, 0, R, -(h - k), h - k, false); rest.quadraticCurveTo(R * Math.cos(h), R * Math.sin(h), (R - 1.6) * Math.cos(h), (R - 1.6) * Math.sin(h)); rest.lineTo(r * Math.cos(h), r * Math.sin(h)); rest.absarc(0, 0, r, h, -h, true); rest.closePath();
  add(plate(rest, -4, 48.5, 0.8, 24, 2)); add(brick(21, 25, -5.4, -0.4, 6, 1), { pos: [16, 0, 0] });
  /* the beam: a web, a flange above and below, two ribs across */
  add(brick(42, 5, MID - 21, MID + 21, 1, 0.5), { pos: [44, 0, 0] });
  for (const z of [MID - 21, MID + 17]) add(brick(43, 26, z, z + 4, 2, 0.6), { pos: [43.5, 0, 0] });
  for (const x of [38.5, 52]) add(brick(3.6, 26, MID - 18, MID + 18, 0.8, 0.4), { pos: [x, 0, 0] });
  add(cyl(21, 0, 6, 0.8, 64).rotateY(PI / 2), { pos: [REACH - 6, 0, MID] });
  for (let k = 0; k < 6; k++) g.add(drive(9, 1.5, [REACH - 6, 15.5 * Math.cos(k * PI / 3), MID + 15.5 * Math.sin(k * PI / 3)], [1, 0, 0]));
  return g;
}
export function onOther(s, tool) {
  const A = arms(), S = stuff(), T = s.put(frame(tool)), B = new THREE.Group(); B.rotation.z = ROBOT * RAD; T.add(B);
  B.add(sideBracket());
  const arm = group(smallArm(), signalBox()); basis(arm, [1, 0, 0], [0, 0, -1], [0, 1, 0], [REACH, 0, MID]); B.add(arm);
  /* at the trigger: a small servo in a printed pocket that hangs from the clamp; its horn carries a pin that pushes the trigger in */
  const add = (geo, mat, q) => T.add(mesh(geo, mat, q)), box = (z0, z1, y0, y1, r) => soft([[z0, y0, r], [z1, y0, r], [z1, y1, r], [z0, y1, r]]);
  add(side(box(48, 60.5, -27, -52, 1), -11, -7, 0.5, 6, 1), S.body); add(side(box(47.5, 60.5, -50, -76, 1.5), -11, 3.5, 0.7, 6, 2), S.body);
  add(side(box(48.7, 59.3, -51.5, -74.5, 1), -9.5, 10.5, 0.5, 6, 1), S.black); add(cyl(3, 10.3, 13.2, 0.3, 20).rotateY(-PI / 2), S.black, { pos: [0, -57, 54] });
  add(side(soft([[57.05, -55.5, 2], [48.75, -40.9, 2], [45.5, -39.8, 2], [44.45, -43.1, 2], [50.95, -58.5, 2], [55.5, -60.1, 2]]), 13, 15.6, 0.5, 8, 1), S.body);
  add(cyl(2, -5, 15.6, 0.4, 20).rotateY(-PI / 2), S.body, { pos: [0, -42, 46.6] }); add(cyl(1.5, 15.4, 16.4, 0.3, 16).rotateY(-PI / 2), S.plated, { pos: [0, -57, 54] });
  /* the lead of the servo: it hangs under the clamp, runs under the beam in a clip and goes up into the box */
  const c = Math.cos(ROBOT * RAD), n = Math.sin(ROBOT * RAD), fromB = (x, y, z) => [x * c - y * n, x * n + y * c, z], at = (r, deg, z) => fromB(...round(r, deg, z));
  T.add(cable([[-3, -71, 60.3], [-3.5, -71.5, 65], at(58, 192, 72), at(40, 180, 76), at(31, 150, 77), at(29.5, 112, 74), at(31, 78, 68), fromB(27, 19, 63.5), fromB(36, 10, 61.4), fromB(46, 8, 60.2), fromB(60, 8, 60.4), fromB(70, 13, 60), fromB(76, 22.5, 54), fromB(77.4, 28, 43.5), fromB(79, 28.5, 40), fromB(81, 28.5, 40)], 1.5, A.lead, 200));
  add(brick(5, 7, 57.6, 62.8, 1.5, 0.6), S.body, { pos: fromB(48, 8, 0), rot: [0, 0, ROBOT * RAD] });
}
