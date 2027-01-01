/* Two arms for one robot: from the place of a tool to the pose of an arm.

     import { arm, aim, solve, DOWN, TEAM } from './arms.mjs';
     const A = arm('right', TEAM);                                  'left' or 'right'; TEAM: the sizes of the robot in the film. Without it BODY counts
     const r = solve(A, aim([-0.05, -0.45, 0.42], DOWN, [0, 0, 1], 0.235));       the working end of a tool 235 mm long stands at this point, the tool points down
     r.ok, r.reach, r.elbow, r.bend, r.why                          what the arm says about it, see solve()
     r.j                                                            seven joint angles in the order of JOINTS; pose() writes them into the groups of a robot

     const two = new TwoArms(torso, { left, right }, TEAM);         both arms of a robot made of three.js groups. actor.mjs uses it in the film
     two.update(); two.set('right', place);                         one wrist goes to a place in the world

   An arm is a shoulder (three axes through one point), an elbow (one axis) and a wrist (three axes through one point).
   A place is { p, q }: p is the middle of the mount face of a tool, q how the tool is turned, as a quaternion [x, y, z, w].
   The tool's own +z leads from the mount face to its working end, as in tools.mjs.
   Both arms have the same axes with the same signs. The right one is not a mirror image of the left one, because both bases lock in the same direction.
   Frame of the torso: origin in the middle between the two shoulder joints, +x to the robot's left (the viewer's right), +y up, +z to the front.
   Metres. Angles that people read or write are in degrees, joint angles in radians. Nothing is imported: joints() gets THREE from its caller, so all of it runs in Node. */

/* ---------- vectors [x, y, z] and turns [x, y, z, w] ----------
   qmul(a, b): first b, then a.  qrot(q, v): v turned by q.  qturn(axis, angle): the axis is a unit vector, the angle in radians */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = len(a) || 1e-12; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const RAD = Math.PI / 180;

export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const qrot = (q, v) => { const t = mul(cross(q, v), 2); return add(add(v, mul(t, q[3])), cross(q, t)); };
export const qturn = (axis, angle) => { const s = Math.sin(angle / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]; };
export const qunit = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
/* a turn as one vector: its direction is the axis, its length the angle in radians, never more than half a turn. qexp() leads back */
export const qlog = (q) => { const s = Math.hypot(q[0], q[1], q[2]), a = 2 * Math.atan2(s, Math.abs(q[3])), k = (s < 1e-9 ? 2 : a / s) * (q[3] < 0 ? -1 : 1); return [q[0] * k, q[1] * k, q[2] * k]; };
export const qexp = (r) => { const a = len(r); return a < 1e-12 ? [r[0] / 2, r[1] / 2, r[2] / 2, 1] : qturn(mul(r, 1 / a), a); };
/* the turn that brings the axes of the world to x, y, z: three unit vectors at right angles */
export function qbasis(x, y, z) {
  const t = x[0] + y[1] + z[2]; let s, q;
  if (t > 0) { s = 0.5 / Math.sqrt(t + 1); q = [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s]; }
  else if (x[0] > y[1] && x[0] > z[2]) { s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); q = [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); q = [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]; }
  return qunit(q);
}
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const axes = (q) => [qrot(q, X), qrot(q, Y), qrot(q, Z)];

/* ---------- places ---------- */
export const DOWN = [0, -1, 0];
/* the place of a tool whose working end is at `point`. dir: the direction in which the tool points; side: where its own +y looks (the nose of the iron,
   the edge of the knife); length: from the mount face to the working end */
export function aim(point, dir = DOWN, side = Z, length = 0) {
  const z = unit(dir); let y = sub(side, mul(z, dot(side, z)));
  if (len(y) < 1e-4) y = sub(X, mul(z, dot(X, z)));          /* side runs along the tool, so it says nothing: world x takes its place */
  y = unit(y);
  return { p: sub(point, mul(z, length)), q: qbasis(cross(y, z), y, z) };
}
/* points: the direction in which the tool of a place points. tip: its working end, for a tool of this length */
export const points = (place) => qrot(place.q, Z);
export const tip = (place, length = 0) => add(place.p, mul(points(place), length));
/* the same place, m metres back along its own axis: where a straight approach begins */
export const back = (place, m) => ({ ...place, p: sub(place.p, mul(points(place), m)) });
/* the same place, moved by [x, y, z] */
export const shift = (place, v) => ({ ...place, p: add(place.p, v) });
/* the same place, turned about its own axis. A positive angle is clockwise, seen from the wrist: the direction in which a tool locks */
export const turned = (place, degrees) => ({ ...place, q: qmul(place.q, qturn(Z, degrees * RAD)) });

/* ---------- sizes ---------- */
export const BODY = {
  half: 0.18,                    /* middle of the body to a shoulder joint */
  upper: 0.30, fore: 0.27,       /* shoulder joint to elbow joint, elbow joint to wrist joint */
  hand: 0.10, base: 0.0315,      /* wrist joint to flange face, height of the base on the wrist */
  hinge: 0,                      /* how far the elbow joint lies in front of the middle of both links */
  soft: 0.94, full: 0.995,       /* shares of the full length: up to `soft` a wrist goes exactly where it should, `full` is never passed. See tame() */
  fold: 37,                      /* the smallest angle between the two links, degrees */
  lift: 50,                      /* how far the elbow is lifted out from hanging straight down when nothing asks for more, degrees */
  calm: 88,                      /* a wrist that would be bent further than this lifts the elbow instead, degrees */
  limit: { deltoid: [-8, 88], elbow: [0, 143], wrist: [0, 114] }          /* the range that the shells of the robot leave free, degrees */
};
/* The sizes of the robot in the film. half, upper and fore are the numbers x, L1 and L2 of SHOULDER in film.mjs, hinge is EO of SIZE in robot.mjs. Change both places together:
   words.mjs takes the sizes of the arm from TEAM, while actor.mjs moves it with the numbers of film.mjs */
export const TEAM = { ...BODY, half: 0.19, upper: 0.345, fore: 0.325, hinge: 0.016 };

export function arm(side, body) {
  const b = { ...BODY, ...body }, s = side === 'left' ? 1 : -1, L1 = b.upper, L2 = b.fore;
  /* mid: the direction in which the wrist is most of the time, seen from the shoulder. low, out: the direction of the elbow for such a wrist, hanging down and lifted out by 90 degrees */
  const mid = unit([s * 0.15, -0.50, 0.85]), low = unit(sub(DOWN, mul(mid, -mid[1]))), out = mul(cross(mid, low), s);
  /* S: the shoulder joint.  D: from the wrist joint to the mount face.  a1, a2: angle between the axis of a link and the line from joint to joint, because the elbow joint
     lies in front of both links.  far, most, least: limits for the distance from shoulder to wrist, see tame() */
  return {
    side, s, body: b, S: [s * b.half, 0, 0], L1, L2, D: b.hand + b.base, mid, low, out,
    a1: Math.asin(b.hinge / L1), a2: Math.asin(b.hinge / L2),
    far: (L1 + L2) * b.soft, most: (L1 + L2) * b.full, least: Math.sqrt(L1 * L1 + L2 * L2 - 2 * L1 * L2 * Math.cos(b.fold * RAD))
  };
}

/* ---------- the elbow ----------
   The elbow can stand anywhere on a circle round the line from the shoulder to the wrist. If it always looked in one fixed direction, it would flip where the arm itself
   points that way. So its direction is set once, for the middle of the work place (`mid` in arm()), and the shortest turn carries it to every other direction of the arm.
   That is smooth everywhere but in one direction: up and back, behind the robot's head.
   u: direction from the shoulder to the wrist.  lift: 0 hangs straight down, 90 points straight out, degrees. It is one number, so it can be mixed like any other.
   solve() finds it by itself */
export function elbowAt(A, u, lift = A.body.lift) {
  const c = Math.cos(lift * RAD), s = Math.sin(lift * RAD), e = [A.low[0] * c + A.out[0] * s, A.low[1] * c + A.out[1] * s, A.low[2] * c + A.out[2] * s];
  return unit(sub(e, mul(add(A.mid, u), dot(u, e) / Math.max(1e-6, 1 + dot(A.mid, u)))));
}

/* Near full stretch, and when the arm is folded up, the wrist slows down and stays behind its target. Without this the elbow would snap.
   d: distance from the shoulder to the wrist that a place asks for; what comes back is the distance that the arm takes */
function tame(A, d) {
  const w = A.most - A.far, n0 = A.least, n1 = A.least * 1.06, v = n1 - n0;
  return d > A.far ? A.most - w * Math.exp((A.far - d) / w) : d < n1 ? n0 + v * Math.exp((d - n1) / v) : d;
}
/* 0 for everything below 0, then a soft corner that is w wide, then a straight line that rises by 1 for each 1 */
const over = (x, w) => (x <= 0 ? 0 : x < w ? x * x / (2 * w) : x - w / 2);

/* The elbow joint and the seven angles for one lift of the elbow. u, d: direction and distance from the shoulder to the wrist; [tx, ty, tz]: the axes of the tool.
   e: where the elbow looks, E: the elbow joint, inner: angle between the two links in radians, j: the seven angles */
function bones(A, u, d, [tx, ty, tz], lift) {
  const e = elbowAt(A, u, lift), c = (A.L1 * A.L1 - A.L2 * A.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A.L1 * A.L1 - c * c)), E = add(A.S, add(mul(u, c), mul(e, h)));
  /* the upper arm: y runs up along it, x is the axis of the elbow, z the side to which it bends. They come from u and e, so none of the three is lost when the arm is straight */
  const x = cross(u, e), y1 = unit(sub(A.S, E)), z1 = cross(x, y1), ca = Math.cos(A.a1), sa = Math.sin(A.a1), y = add(mul(y1, ca), mul(z1, sa)), z = sub(mul(z1, ca), mul(y1, sa));
  const inner = Math.acos(clamp((A.L1 * A.L1 + A.L2 * A.L2 - d * d) / (2 * A.L1 * A.L2), -1, 1)), j4 = Math.PI - inner + A.a1 + A.a2;
  /* The wrist makes the turn that is left between the forearm, before it turns about itself, and the flange. The flange: its x is the x of the tool, its y runs back from the tool,
     its z is the y of the tool. flat: forearm and tool stand in one line, then the flange alone makes the turn */
  const cb = Math.cos(j4), sb = Math.sin(j4), fy = sub(mul(y, cb), mul(z, sb)), fz = add(mul(z, cb), mul(y, sb)), hy = mul(tz, -1);
  const m01 = dot(x, hy), m11 = dot(fy, hy), m21 = dot(fz, hy), s6 = Math.hypot(m01, m21), flat = s6 < 1e-7;
  return { e, E, inner, j: [Math.atan2(y[2], y[1]), Math.asin(clamp(-y[0], -1, 1)), Math.atan2(z[0], x[0]), j4,
    flat ? 0 : Math.atan2(m01, m21), Math.atan2(s6, m11), flat ? Math.atan2(dot(x, ty), dot(x, tx)) : Math.atan2(dot(fy, tx), -dot(fy, ty))] };
}

/* ---------- from a place to an arm ----------
   A: from arm().  place: { p, q } in the frame of the torso.
   The elbow finds its height by itself: it hangs at `lift` of BODY and rises as far as the wrist, or an upper arm that reaches across the body, needs it.
   A place can carry `raise`: degrees that are added to that height, or `lift`: the height itself, then nothing else is asked (see elbowAt).
   o: another object to read these two from.
   What comes back, in the frame of the torso, metres and degrees:
     ok        the mount face is where it should be (to 0.5 mm) and no joint is past its limit
     short     how far it is from its target
     why       in words: 'too far', 'too near', and every joint that is past its limit with its angle
     reach     share of the full length that the target asks for; 1 is a straight arm
     elbow     angle between the two links; 180 is straight
     bend      angle between forearm and tool. Keep it above about 15: near 0 a small change of the place turns the forearm by a large angle
     lift, e   height of the elbow as an angle, and the direction in which it looks
     side      'left' or 'right'
     S, E, W   shoulder, elbow and wrist joint
     p, q      the place that the arm really takes
     j         joint angles in radians: shoulder x, deltoid z, upper y, elbow (its bend), fore y, wrist x (never negative), flange y */
export function solve(A, place, o = place) {
  const T = axes(place.q), z = T[2], v = sub(sub(place.p, mul(z, A.D)), A.S), d0 = len(v) || 1e-9, u = mul(v, 1 / d0), d = tame(A, d0), B = A.body;
  let lift = o.lift ?? B.lift, b = bones(A, u, d, T, lift);
  if (o.lift === undefined) {
    /* need: how much the wrist is bent past `calm`, and how far the upper arm reaches across the body. It brings the lift near to 95 degrees, never past it */
    const need = 1.5 * over(b.j[5] / RAD - B.calm, 20) + 2.2 * over(-3 - b.j[1] * A.s / RAD, 6), room = 95 - lift;
    lift += room * (1 - Math.exp(-need / room)) + (o.raise || 0);
    if (lift !== B.lift) b = bones(A, u, d, T, lift);
  }
  const short = Math.abs(d0 - d), tight = [], L = B.limit, at = { deltoid: b.j[1] * A.s / RAD, elbow: b.j[3] / RAD, wrist: b.j[5] / RAD }, W = add(A.S, mul(u, d));
  for (const k in L) if (at[k] < L[k][0] - 0.01 || at[k] > L[k][1] + 0.01) tight.push(k + ' ' + at[k].toFixed(0) + '\u00b0');
  return {
    ok: short < 5e-4 && !tight.length, short, why: [short < 5e-4 ? '' : d0 > d ? 'too far' : 'too near', ...tight].filter(Boolean).join(', '),
    reach: d0 / (A.L1 + A.L2), elbow: b.inner / RAD, bend: at.wrist, lift, side: A.side, S: A.S, E: b.E, W, e: b.e, p: add(W, mul(z, A.D)), q: place.q, j: b.j
  };
}

/* ---------- on a robot of three.js groups ---------- */
export const JOINTS = ['shoulder', 'deltoid', 'upper', 'elbow', 'fore', 'wrist', 'flange'];
/* The empty tree of one arm, for a robot that brings no groups of its own; the one in robot.mjs has them. Hang the shells into these groups: each has its joint at its
   origin, and the arm hangs along -y while all angles are zero. upper: the upper arm, from 0 to -L1.  fore: the forearm, from 0 to -L2.
   flange: what turns behind the wrist joint, from 0 to -hand.  seat: the base, z = 0 is where it sits on the flange.  mount: the frame of the tool */
export function joints(THREE, A) {
  const b = A.body, h = b.hinge, P = { arm: A }, g = (x = 0, y = 0, z = 0) => { const q = new THREE.Group(); q.position.set(x, y, z); return q; };
  P.shoulder = g(...A.S); P.deltoid = g(); P.upper = g(); P.elbow = g(0, -Math.sqrt(A.L1 * A.L1 - h * h), h); P.fore = g(0, 0, -h);
  P.wrist = g(0, -Math.sqrt(A.L2 * A.L2 - h * h), 0); P.flange = g(); P.seat = g(0, -b.hand, 0); P.seat.rotation.x = Math.PI / 2; P.mount = g(0, 0, b.base);
  [...JOINTS, 'seat', 'mount'].reduce((a, k) => { if (a) P[a].add(P[k]); return k; }, '');
  return P;
}
/* writes the seven angles of solve() into the groups. The elbow bends about -x */
export function pose(P, j) {
  P.shoulder.rotation.x = j[0]; P.deltoid.rotation.z = j[1]; P.upper.rotation.y = j[2]; P.elbow.rotation.x = -j[3];
  P.fore.rotation.y = j[4]; P.wrist.rotation.x = j[5]; P.flange.rotation.y = j[6];
}
/* A robot with two arms. torso: the group that carries both shoulders. It can stand, lean, turn or roll, the wrists stay where they are told.
   parts: { left, right }, each with the seven groups of JOINTS: from joints(), or from a robot that uses the same names.  body: other sizes than BODY */
export class TwoArms {
  constructor(torso, parts, body) {
    this.torso = torso; this.parts = parts;
    this.arms = { left: arm('left', body), right: arm('right', body) };
    this.last = { left: null, right: null };          /* the newest answer of solve() for each side */
    this.wound = { left: [0, 0], right: [0, 0] };          /* angles of forearm and flange in degrees, counted on past 180 without a jump: they show whether an arm winds itself up */
    this.onshort = null;          /* a function (side, answer of solve()): called when an arm cannot take its place */
    this.tq = torso.quaternion.clone(); this.tp = torso.position.clone();          /* turn and place of the torso in the world */
  }
  /* call once per frame, before set(), when the torso has moved */
  update() { this.torso.updateWorldMatrix(true, false); this.torso.getWorldQuaternion(this.tq); this.torso.getWorldPosition(this.tp); return this; }
  /* a place in the world, as the torso sees it */
  local(place) { const q = qinv(this.tq.toArray()); return { ...place, p: qrot(q, sub(place.p, this.tp.toArray())), q: qmul(q, place.q) }; }
  /* brings one wrist to a place in the world and gives back the answer of solve() */
  set(side, place, o = place) {
    const r = solve(this.arms[side], this.local(place), o), was = this.last[side], w = this.wound[side];
    pose(this.parts[side], r.j);
    [4, 6].forEach((k, i) => { const a = r.j[k] / RAD; w[i] = was ? w[i] + ((a - w[i] + 540) % 360 + 360) % 360 - 180 : a; });
    this.last[side] = r;
    if (!r.ok && this.onshort) this.onshort(side, r);
    return r;
  }
  /* a point of one arm in the world, after set(): 'S', 'E', 'W' or 'p' */
  point(side, name) { return add(qrot(this.tq.toArray(), this.last[side][name]), this.tp.toArray()); }
}

/* ---------- a table to read: can the arms reach these places? list: [[name, side, place, o], ...], places in the frame of the torso ---------- */
export function report(list, body) {
  const A = { left: arm('left', body), right: arm('right', body) };
  return list.map(([name, side, place, o]) => {
    const r = solve(A[side], place, o);
    return `${r.ok ? 'ok ' : 'NO '} ${name.padEnd(26)} ${side.padEnd(5)}  reach ${(r.reach * 100).toFixed(0).padStart(3)} %   elbow ${r.elbow.toFixed(0).padStart(3)}\u00b0   bend ${r.bend.toFixed(0).padStart(3)}\u00b0${r.ok ? '' : `   ${r.why}${r.short >= 5e-4 ? `, ${(r.short * 1000).toFixed(0)} mm short` : ''}`}`;
  }).join('\n');
}
