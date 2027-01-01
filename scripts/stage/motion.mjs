/* Moves for two arms, one camera and anything else that numbers describe, and the scripts that start them.

     const D = new Director(), right = D.hand(aim(...)), left = D.hand(aim(...));                 aim() and places { p, q }: see arms.mjs
     D.play(function* () {
       yield* D.all(take(right, stand, { lock }), left.to(there, { arc: true }));                 both at once; goes on when both are done. stand: the place of a tool in its holder
       yield* right.to(over, { arc: true, blend: 0.4 });                                          is already on its way to the next place when it gets there
       yield* right.touch(screw);                                                                 the last centimetres are a straight line, slow, and end at rest
       yield 0.2;                                                                                 waits 0.2 s
     });
     in every frame:   D.step(dt); two.set('right', right.place());                               two: TwoArms of arms.mjs
     at any moment:    D.play(anotherScript);                                                     the arms brake softly along their way and go on to the new places
     a still picture:  D.advance(3.2);                                                            goes on by 3.2 s

   How it works. A move is a function of time and belongs to the arm, not to the script. A script only starts moves and says when the next thing begins.
   A new move lies on top of the ones before it: at every moment it starts from where they are, not from where they were. So place, speed and
   acceleration never jump, whenever the new move begins, and a script can be stopped anywhere.
   Scripts run on an exact clock of their own. The state at 3.2 s is the same with 24, 60 or 144 frames a second, or in one leap.
   Seconds and metres; `spin` and `raise` of a wrist are degrees, the angles of a camera radians.

   In the film the places come from film.mjs, second by second. Its clock (clock.mjs) uses play(), all(), keep(), step(), hand(), mover() and glide.
   The rest is for scripts that are written by hand: take(), Eye, and the functions touch, leave, side, each, wait and advance. */
import { add, sub, mul, dot, cross, len, unit, mix, clamp, RAD, qmul, qinv, qrot, qturn, qlog, qexp, back, shift } from './arms.mjs';

/* ---------- how a move goes: share of the time -> share of the way ---------- */
export const glide = (u) => u * u * u * (10 + u * (6 * u - 15));          /* from rest to rest with the least jerk: for every free move */
export const land = (u) => glide(1 - Math.pow(1 - u, 1.6));                 /* the same with the highest speed early and a long soft end: for coming down to a surface */
/* constant speed between two soft ramps, each as long as the share r of the time: for a tool that works on a material */
export const even = (r) => (u) => { const f = (x) => x * x * x - x * x * x * x / 2, k = 1 - r; return u < r ? r * f(u / r) / k : u > k ? 1 - r * f((1 - u) / r) / k : (u - r / 2) / k; };
export const work = even(0.14);

/* Limits for a move that does not say how long it takes. v, w: highest speed in metres and in radians per second; a: highest acceleration in metres per second squared;
   least: shortest time in seconds */
export const PACE = { v: 0.62, a: 2.4, w: 2.6, least: 0.3 };
const Z = [0, 0, 1];

/* ---------- the way of a point from a to b ----------
   Straight if o says nothing. o.arc: an arc, its height in metres, or as [x, y, z], or true: a height that fits the length of the way. o.via: a list of points to pass.
   On an arc the point goes across slowly at both ends, so it leaves and arrives steeply */
function way(a, b, o) {
  if (o.via) return through([a, ...o.via, b]);
  if (!o.arc) return null;
  const h = o.arc === true ? [0, clamp(0.17 * len(sub(b, a)), 0.012, 0.09), 0] : typeof o.arc === 'number' ? [0, o.arc, 0] : o.arc;
  return (e) => { const k = e * (0.4 + 0.6 * e * (3 - 2 * e)), q = 4 * e * (1 - e); return [a[0] + (b[0] - a[0]) * k + h[0] * q, a[1] + (b[1] - a[1]) * k + h[1] * q, a[2] + (b[2] - a[2]) * k + h[2] * q]; };
}
/* a smooth curve through points: neither its direction nor its bend jumps */
function through(P) {
  const n = P.length - 1, t = [0]; for (let i = 1; i <= n; i++) t.push(t[i - 1] + Math.max(1e-5, len(sub(P[i], P[i - 1]))));
  const h = (i) => t[i + 1] - t[i], M = P.map(() => [0, 0, 0]), c = [0], d = [[0, 0, 0]];
  for (let i = 1; i < n; i++) { const m = 2 * (h(i - 1) + h(i)) - h(i - 1) * c[i - 1]; c[i] = h(i) / m; d[i] = mul(sub(mul(sub(mul(sub(P[i + 1], P[i]), 1 / h(i)), mul(sub(P[i], P[i - 1]), 1 / h(i - 1))), 6), mul(d[i - 1], h(i - 1))), 1 / m); }
  for (let i = n - 1; i > 0; i--) M[i] = sub(d[i], mul(M[i + 1], c[i]));
  return (e) => {
    const x = clamp(e, 0, 1) * t[n]; let i = 0; while (i < n - 1 && t[i + 1] < x) i++;
    const k = h(i), p = (t[i + 1] - x) / k, q = 1 - p, r = (p * p * p - p) * k * k / 6, s = (q * q * q - q) * k * k / 6;
    return [0, 1, 2].map((j) => p * P[i][j] + q * P[i + 1][j] + r * M[i][j] + s * M[i + 1][j]);
  };
}
/* The way of a turn: the tool's own axis swings over by the shortest way, and meanwhile the tool turns about it. So a pure twist moves the last joint only.
   size: the whole angle in radians, at(e): the turn at the share e of the way */
function swing(a, b) {
  const za = qrot(a, Z), zb = qrot(b, Z), c = cross(za, zb), s = len(c), n = s > 1e-6 ? mul(c, 1 / s) : qrot(a, [1, 0, 0]), w = Math.atan2(s, dot(za, zb));
  const spin = qlog(qmul(qinv(qmul(qturn(n, w), a)), b))[2];
  return { size: Math.hypot(w, spin), at: (e) => qmul(qmul(qturn(n, w * e), a), qturn(Z, spin * e)) };
}

/* ---------- one move ----------
   target: the values to which it goes: p and q of a place, t of a camera, and any number, such as raise. A value that is left out stays with the moves beneath.
     A function of time is a target that moves.
   o.t: how long it takes, seconds. Without it the move takes as long as the limits ask for: v, a, w and least of PACE, or the same names in o.
   o.arc, o.via: see way().  o.ease: one of the functions above */
class Move {
  constructor(from, target, t0, o, pace) {
    this.live = typeof target === 'function' ? target : null; this.t0 = t0; this.ease = o.ease || glide;
    const A = this.A = from, B = this.B = this.live ? target(t0) : target; this.keys = Object.keys(B).filter((k) => B[k] !== undefined && (typeof B[k] === 'number' || Array.isArray(B[k])));
    this.way = B.p && A.p ? way(A.p, B.p, o) : B.t && A.t ? way(A.t, B.t, o) : null; this.turn = B.q ? swing(A.q, B.q) : null;
    const v = { ...pace, ...o }, main = B.p ? 'p' : B.t ? 't' : null; let T = o.t;
    if (T === undefined) {          /* as long as the limits ask for */
      const N = 32, P = main ? this.way || ((e) => mix(A[main], B[main], e)) : () => [0, 0, 0]; let top = 0, bend = 0, slope = 0, p = P(0), s = 0, w = [0, 0, 0];
      for (let i = 1; i <= N; i++) { const e = this.ease(i / N), q = P(e), d = sub(q, p); top = Math.max(top, len(d) * N); bend = Math.max(bend, len(sub(d, w)) * N * N); slope = Math.max(slope, (e - s) * N); p = q; s = e; w = d; }
      T = Math.max(v.least, top / v.v, Math.sqrt(bend / v.a), this.turn ? this.turn.size * slope / v.w : 0);
    }
    this.T = Math.max(1e-6, T); this.end = t0 + this.T;
  }
  /* s: the values at t of everything beneath this move. What comes back are the values with this move on top */
  over(s, t) {
    const u = clamp((t - this.t0) / this.T, 0, 1), e = u < 1 ? this.ease(u) : 1, B = this.live ? this.live(t) : this.B, r = { ...s };
    for (const k of this.keys) {
      const x = s[k], b = B[k];
      if (e === 1) r[k] = b;
      else if (k === 'q') {
        let q = this.turn.at(e); const a = this.A.q;
        if (x !== a) q = qmul(qexp(mul(qlog(qmul(x, qinv(a))), 1 - e)), q);          /* what the moves beneath have added since this one began fades out */
        if (this.live) q = qmul(qexp(mul(qlog(qmul(b, qinv(this.B.q))), e)), q);          /* what the target has moved since this one began fades in */
        r.q = q;
      } else if (typeof b === 'number') r[k] = (x || 0) + (b - (x || 0)) * e;
      else if (this.way && (k === 'p' || k === 't')) r[k] = add(this.way(e), add(mul(sub(x, this.A[k]), 1 - e), mul(sub(b, this.B[k]), e)));
      else r[k] = b.map((v, i) => (x ? x[i] : v) + (v - (x ? x[i] : v)) * e);
    }
    return r;
  }
}

/* ---------- something that moves ----------
   s: its named values at rest.  live: values that follow a function of time.  list: the moves that lie on top, the oldest first */
const read = (m, t) => {
  let s = { ...m.s }, f = null, v = null;
  for (const k in m.live) { if (m.live[k] !== f) { f = m.live[k]; v = f(t); } s[k] = v[k]; }
  for (const g of m.list) if (t > g.t0) s = g.over(s, t);
  return s;
};
export class Mover {
  constructor(D, state, pace) { this.D = D; this.pace = { ...PACE, ...pace }; this.s = { ...state }; this.live = {}; this.list = []; this.rest = null; D.movers.push(this); }
  /* its values at a moment; without t at the moment of the script */
  at(t = this.D.now) { return read(this, t); }
  get moving() { return this.list.length > 0 || Object.keys(this.live).length > 0; }
  /* starts a move now and does not wait for it */
  go(target, o = {}) { const g = new Move(this.at(), target, this.D.now, o, this.pace); this.list.push(g); return g; }
  /* Starts a move and waits. blend: the script goes on before the move is over, this share of its time is left. The next move takes over in it: 0 stops at the target,
     0.4 passes it at nearly full speed */
  *to(target, o = {}) { const g = this.go(target, o); yield g.T * (1 - (o.blend || 0)); return g; }
  /* puts it somewhere at once: for a moment in which nobody sees it */
  set(state) { this.s = { ...this.at(), ...state }; this.live = {}; this.list = []; this.rest = null; }
  /* every move comes to rest softly, along its own way, within T seconds */
  brake(T = 0.28) {
    if (!this.moving) return;
    const t0 = this.D.now, was = { s: this.s, live: this.live, list: this.list }, f = (t) => { const x = clamp((t - t0) / T, 0, 1); return read(was, t0 + T * (x - x * x * x + x * x * x * x / 2)); };
    this.s = f(t0); this.live = {}; for (const k in this.s) this.live[k] = f;
    this.list = []; this.rest = { at: t0 + T, f };
  }
  /* moves that are over leave the list, their values stay in s or live */
  tidy(t) {
    if (this.rest && t >= this.rest.at) { const { at, f } = this.rest, e = f(at); for (const k in e) if (this.live[k] === f) { this.s[k] = e[k]; delete this.live[k]; } this.rest = null; }
    while (this.list.length && this.list[0].end <= t) { const g = this.list.shift(); for (const k of g.keys) if (g.live) this.live[k] = g.live; else { this.s[k] = g.B[k]; delete this.live[k]; } }
  }
}

/* ---------- a wrist: the place { p, q } of the mount face ----------
   spin: how far the base is turned about its own axis on top of q, degrees: -40 before the twist, 0 after it.  raise: see solve() in arms.mjs */
export class Hand extends Mover {
  constructor(D, state, pace) { super(D, { spin: 0, raise: 0, ...state }, pace); }
  place(t) { const s = this.at(t); return { p: s.p, q: s.spin ? qmul(s.q, qturn(Z, s.spin * RAD)) : s.q, raise: s.raise }; }
  /* goes to a contact: first to a point `gap` metres in front of it, then straight along the tool's own axis, slowly, until it rests */
  *touch(place, { gap = 0.06, v = 0.16, a = 1, ...o } = {}) {
    const near = back(place, gap); if (len(sub(this.at().p, near.p)) > 0.004) yield* this.to({ ...place, p: near.p }, { arc: true, blend: 0.3, ...o.way });
    return yield* this.to(place, { v, a, ease: land, ...o });
  }
  /* goes straight back from a contact, m metres along the tool's own axis */
  *leave(m = 0.05, o) { const s = this.at(); return yield* this.to({ p: back(s, m).p }, { v: 0.3, a: 1.6, ...o }); }
}

/* How a wrist takes a tool: the bare base goes over the tool, comes straight down on it, twists (the last joint only) and lifts the tool straight up.
   stand: the place of the tool's mount face in its holder.  gap, lift: metres above it before and after.  twist: degrees.
   A script that cuts in on the way down sends the wrist straight up again. From the moment at which the base meets the tool the twist is finished first; that takes 0.8 s.
   lock(): called at the click, when the twist ends: from here on the tool hangs on the wrist.  say('press' | 'twist' | 'lift'): called when each part begins */
export function* take(hand, stand, { gap = 0.07, lift = 0.06, twist = 40, blend = 0.25, lock, say = () => {}, way: o } = {}) {
  const D = hand.D, up = function* () { yield* hand.to(shift(stand, [0, lift, 0]), { v: 0.26, a: 1.3, blend }); };
  yield* hand.to({ ...back(stand, gap), spin: -twist }, { arc: true, blend: 0.22, ...o });
  try { say('press'); yield* hand.to(stand, { ease: land, v: 0.15, a: 1 }); } finally { D.first(hand.leave(gap)); }
  yield* D.keep(function* () { yield 0.12; say('twist'); yield* hand.to({ spin: 0 }, { t: 0.5 }); if (lock) lock(); yield 0.2; });
  try { say('lift'); yield* up(); } finally { D.first(up()); }
}

/* ---------- the camera ----------
   t: the point it looks at.  w, h: metres round this point that must fit into the picture.  az, el: from where, radians: 0, 0 is level from the front,
   az grows to the viewer's right, el upward */
export class Eye extends Mover {
  constructor(D, shot) { super(D, shot, { v: 0.9, a: 1.1 }); }
  /* Puts a three.js camera there and gives back its distance in metres. W, H: size of the picture. right: the picture moves this share of the width to the right, so that words
     have room on the left. turn: what is added to az and el, radians. a, b: the distances at which height and width fit; d is the larger one, with a soft change between them */
  aim(camera, W, H, { right = 0, turn = [0, 0] } = {}) {
    if (camera.aspect !== W / H || (camera.view ? camera.view.offsetX : 0) !== -right * W) { camera.aspect = W / H; if (right) camera.setViewOffset(W, H, -right * W, 0, W, H); else { camera.clearViewOffset(); camera.updateProjectionMatrix(); } }
    const s = this.at(), f = Math.tan(camera.fov * RAD / 2), a = s.h / 2 / f, b = s.w / 2 / (f * W * (1 - 2 * right) / H), d = (a + b + Math.sqrt((a - b) * (a - b) + 4e-4 * a * a)) / 2, az = s.az + turn[0], el = s.el + turn[1];
    camera.position.set(s.t[0] + d * Math.sin(az) * Math.cos(el), s.t[1] + d * Math.sin(el), s.t[2] + d * Math.cos(az) * Math.cos(el));
    camera.lookAt(s.t[0], s.t[1], s.t[2]); camera.updateMatrixWorld();
    return d;
  }
}

/* ---------- the clock and the scripts ----------
   A script is a generator function. In it:
     yield 0.3;                          waits 0.3 s
     yield;                              waits for the next frame
     yield* D.all(a, b, ...);            several scripts at once; goes on when all of them are over
     yield* D.each(0.8, (u) => ...);     calls the function in every frame for 0.8 s; u goes from 0 to 1, softly at both ends
     yield* D.keep(script);              a part that is never cut short
     try { ... } finally { ... }         the last block also runs when another script cuts in: switch a tool off there. D.first(script) in it is for
                                         what has to happen before the next script begins, such as pulling a blade out */
export class Director {
  constructor() {
    this.t = 0;             /* the time of the last frame, seconds */
    this.now = 0;           /* the moment at which a script is: exact, also between two frames */
    this.rate = 1;          /* slower or faster, for everything; 0 is a pause. The clock follows softly, within about 0.3 s */
    this.hurry = 1.5;       /* how much faster a kept part runs while another script waits for its end */
    this.flow = 1;          /* the rate at this moment, on its way to `rate` */
    this.lines = []; this.drawn = []; this.movers = []; this.ears = {}; this.main = this.wish = this.cur = this.out = null; this.kept = 0; this.busy = false; this.n = 0;
  }
  hand(state, pace) { return new Hand(this, state, pace); }
  eye(shot) { return new Eye(this, shot); }
  mover(state, pace) { return new Mover(this, state, pace); }
  /* events: on('*', fn) hears all of them */
  on(type, fn) { (this.ears[type] = this.ears[type] || []).push(fn); return this; }
  emit(type, detail = {}) { for (const fn of [...(this.ears[type] || []), ...(this.ears['*'] || [])]) fn({ type, at: this.now, ...detail }); }

  /* starts the main script. If another one is running it ends at once, or as soon as its kept part is over */
  play(script) { this.wish = script; if (!this.kept && !this.busy) this.swap(); return this; }
  /* starts a script beside the main one; it goes on when the main one changes */
  side(script) { return this.line(script); }
  *all(...scripts) { const me = this.cur; yield scripts.map((s) => this.line(s, me)); }
  *keep(script) { this.kept++; try { return yield* (typeof script === 'function' ? script() : script); } finally { this.kept--; } }
  *each(T, fn, ease = glide) { const d = { t0: this.now, T: Math.max(1e-6, T), fn, ease }; this.drawn.push(d); try { yield T; fn(1); } finally { this.drawn.splice(this.drawn.indexOf(d), 1); } }
  *wait(s) { yield s; }

  /* A line is one running script. at: when it goes on; waits: the lines whose end it waits for; frame: it waits for the next frame; kids: the lines that it has started.
     stop() ends a line and its kids, end() lets the lines go on that have waited for it */
  line(script, parent = null) { const l = { gen: typeof script === 'function' ? script() : script, at: this.now, n: this.n++, kids: [], waits: null, frame: false, over: false }; this.lines.push(l); if (parent) parent.kids.push(l); return l; }
  stop(l) { if (!l || l.over) return; for (const k of l.kids) this.stop(k); this.end(l); l.gen.return(); }
  end(l) {
    l.over = true; this.lines.splice(this.lines.indexOf(l), 1);
    for (const p of this.lines) if (p.waits && p.waits.every((k) => k.over)) { p.waits = null; p.at = this.now; }
  }
  /* only in a finally block: the next main script begins when this one is over. Without a next script nothing happens */
  first(script) { if (this.out) this.out.push(script); }
  /* the change to the next main script: all moves brake, the old script ends, then comes what it gave to first(), then the new script */
  swap() {
    const s = this.wish, D = this, out = this.out = []; this.wish = null;
    for (const m of this.movers) m.brake();
    if (this.main && !this.main.over) this.stop(this.main);
    this.out = null; this.main = this.line(!out.length ? s : function* () { yield* D.all(...out); yield* typeof s === 'function' ? s() : s; });
  }
  /* runs one line up to its next yield */
  resume(l) {
    this.cur = l; this.busy = true; let r; try { r = l.gen.next(); } finally { this.busy = false; }
    const y = r.value;
    if (r.done) this.end(l);
    else if (y === undefined) l.frame = true;
    else if (typeof y === 'number') l.at = this.now + Math.max(0, y);
    else { const w = (Array.isArray(y) ? y : [y]).filter((k) => !k.over); if (w.length) l.waits = w; else l.at = this.now; }
    if (this.wish && !this.kept) this.swap();
  }
  step(dt) {
    for (const m of this.movers) m.tidy(this.t);
    const goal = this.rate * (this.wish ? this.hurry : 1), k = Math.exp(-dt / 0.1), end = this.t + goal * dt + (this.flow - goal) * 0.1 * (1 - k); this.flow = goal + (this.flow - goal) * k;
    for (;;) {          /* all lines that go on within this step, in the order of time */
      let l = null; for (const k of this.lines) if (!k.waits && !k.frame && k.at <= end + 1e-9 && (!l || k.at < l.at || (k.at === l.at && k.n < l.n))) l = k;
      if (!l) break;
      this.now = Math.max(this.now, l.at); this.resume(l);
    }
    this.now = this.t = end;
    for (const l of this.lines.filter((k) => k.frame)) if (!l.over) { l.frame = false; this.resume(l); }
    for (const d of [...this.drawn]) d.fn(d.ease(clamp((end - d.t0) / d.T, 0, 1)));
  }
  /* goes on by hand, for a still picture: `seconds` in steps of about dt. frame(dt) is called after every step */
  advance(seconds, dt = 1 / 60, frame) { const n = Math.max(1, Math.round(seconds / dt)); for (let i = 0; i < n; i++) { this.step(seconds / n); if (frame) frame(seconds / n); } return this; }
}
