/* The clock of the film. It plays the data of film.mjs with the moves of motion.mjs: both wrists, camera, head and light follow the data, and a visitor can choose a room at
   any moment. It draws nothing, needs no page and gets the time from its caller, so it also runs in Node. player.mjs uses it under the name Clock.

     const P = new Player(F);                 F: the module film.mjs
     P.on('attached', (e) => ...);            the events are listed below
     P.step(dt);                              once in every frame, seconds
     P.hands.right.place(), P.tool.right      the place { p, q } of the mount face on the right wrist, and the name of the tool that hangs there, or null. The same for left
     P.look                                   the camera: t, w, h, az, el, pw; the head: yaw, pitch; lean, glow; light: the work light, 0..1. Units as in film.mjs
     P.roll                                   { from, to, u }: on the way from one room to the next, u from 0 to 1. `to` always stands to the right of `from`
     P.world()                                the state of the things in every room, see world() in film.mjs. After a pick the old room stays as it was at that moment
     P.level('driver')                        the value that a tool follows, 0..100
     P.at, P.room                             the second of the film; the room that counts for the words on the page. After a pick it is the new one as soon as the tool leaves the old work
     P.pick('kitchen'); P.pause(true); P.seek(6.1);

   Events. Each has `type` and `at`, the second of the film.
     room      the robot has come to rest: room                          done      it sets off to the next room: room
     step      a part of the change begins: step (press, twist, lift)    attached  the click: arm, tool
     call      a call goes to a tool: arm, tool, fn, value; works: seconds until the tool does it
     bare      a wrist begins anew in the next room: arm                  picked    a visitor has chosen a room: room
     paused    after pause(true)                                         goes on   after pause(false)

   What a pick does. A part that must not be cut is finished first, at 1.5 times the speed (`hurry` in motion.mjs): a change from the start of the press to 0.3 s after
   the click, a slice in the air, a roll that has begun. Then the tool goes straight up out of the work, and the clock of the new room starts. All that follows is the film
   itself: the same roll, the same wall, the same change. That is why the new room always stands to the right, whichever it is. Between the rooms both wrists go over to what
   the film has there. When the new room is finished the film stands still for 2.5 s and goes on. */
import { add, aim, clamp, len, mix, mul, qrot, sub } from './arms.mjs';
import { Director, glide } from './motion.mjs';

const SIDES = ['right', 'left'], START = -2.45, CLEAR = 0.06;          /* START: the second of a room's own clock at which the robot sets off to it. It is 0.35 - ROLL of film.mjs: change both together. CLEAR: metres, see pick() */

export class Player {
  constructor(F) {
    this.F = F; const D = this.D = new Director(), L = F.LENGTH, N = F.ROOMS.length; this.on = (type, fn) => { D.on(type, fn); return this; };
    this.keys = { right: F.RIGHT, left: F.LEFT }; this.offset = 0; this.free = {}; this.old = null; this.cut = null; this.stands = 0; this.halted = false; this.room = F.ROOMS[0].id; this.tool = { right: null, left: null }; this.memo = {};
    this.hands = {}; for (const s of SIDES) this.hands[s] = D.hand(this.film(s, 0)); this.eye = D.mover(this.values(0));
    /* never: the parts that must not be cut, [from, to] in seconds of the film: a change, from the start of the press to 0.3 s after the click; a roll, from 0.25 s after its start;
       a slice in the air. Parts that are closer than 0.05 s become one */
    const never = [], open = []; for (const s of SIDES) this.keys[s].forEach((k, i, K) => { if (k.lock) never.push([K[i - 1].t0, k.t1 + 0.3]); });
    for (const r of F.ROLLS) never.push([r.t0 + 0.25, Math.min(L, r.t1)]);
    let on = null; for (let t = 0; t < L; t += 1 / 60) { const air = F.world(t).kitchen.pieces.some((v) => v > 0.001 && v < 0.999); if (air && on === null) on = t; if (!air && on !== null) { never.push([on - 0.05, t + 0.15]); on = null; } }
    never.sort((a, b) => a[0] - b[0]); for (const k of never) { const w = open[open.length - 1]; if (w && k[0] <= w[1] + 0.05) w[1] = Math.max(w[1], k[1]); else open.push([...k]); } this.never = open;
    /* marks: the events in the order of time */
    const M = this.marks = [], put = (t, type, detail) => { if (t >= 0 && t < L) M.push({ t, type, detail }); };
    F.ROOMS.forEach((R, i) => { put(R.at + 0.35, 'room', { room: R.id }); put((i + 1 < N ? F.ROOMS[i + 1].at : L) + START, 'done', { room: R.id }); });
    for (const s of SIDES) this.keys[s].forEach((k) => { if (k.lock) put(k.t1, 'attached', { arm: s, tool: k.lock }); if (k.tool === null) put(k.t1, 'bare', { arm: s }); });
    for (const c of F.CALLS) put(c.c, 'call', { arm: c.arm, tool: c.tool, fn: c.fn, value: c.v, works: c.on - c.c }); for (const q of F.STEPS) for (const name of ['press', 'twist', 'lift']) put(q[name], 'step', { step: name });
    M.sort((a, b) => a.t - b.t); this.seek(0);
  }
  /* ---------- the data at a moment ----------
     film: one wrist, its place { p, q }, the numbers of arm() in film.mjs, and the name of its tool. props: the things on the worktops. values: what P.look gives.
     D.t, the clock of motion.mjs, never goes back; `offset` leads from it to the second of the film */
  loop(t) { const L = this.F.LENGTH; return ((t % L) + L) % L; }
  once(name, x, f) { const m = this.memo[name]; if (m && m.x === x) return m.v; const v = f(x); this.memo[name] = { x, v }; return v; }          /* one frame asks for the same moment several times */
  film(s, t) { return this.once(s, this.loop(t), (x) => { const k = this.F.arm(this.keys[s], x); return { ...aim(k.p, k.a, k.f), spin: k.tw, open: k.open || 0, hold: k.hold || 0, draw: k.draw || 0, tool: k.tool }; }); }
  props(t) { return this.once('props', this.loop(t), (x) => this.F.world(x)); }
  values(t) { return this.once('values', this.loop(t), (x) => this.read(x)); }
  read(x) { const F = this.F, c = F.camera(x), h = F.head(x); return { t: c.t, w: c.w, h: c.h, az: c.az, el: c.el, pw: c.pw, yaw: h.yaw, pitch: h.pitch, lean: F.lean(x), glow: F.glow(x), light: this.props(x).light }; }
  get at() { return this.loop(this.D.t + this.offset); }
  get look() { return this.eye.at(this.D.t); }
  get roll() {
    const F = this.F, N = F.ROOMS.length, o = this.old; if (o) return { from: o.room, to: o.next, u: glide(clamp((this.D.t + this.offset - o.at) / F.ROLL, 0, 1)) };
    const t = this.at; let r = null; for (const k of F.ROLLS) if (t >= k.t0) r = k;
    if (!r) return { from: F.ROOMS[0].id, to: F.ROOMS[0].id, u: 0 };
    const u = clamp((t - r.t0) / (r.t1 - r.t0), 0, 1), to = F.ROOMS[r.to % N].id; return { from: F.ROOMS[(r.from + N) % N].id, to, u: glide(u) };
  }
  world() {
    /* After a pick the old room keeps its state. Only what the gripper holds goes along with the wrist; its x grows by the way of the robot, because the frame of the old room rolls away */
    const w = { ...this.props(this.at) }, o = this.old; w.light = this.look.light; if (!o) return w;
    w[o.room] = o.state; if (o.grip) { const r = this.roll, p = this.hands.left.at(this.D.t).p; w[o.room] = { ...o.state, at: o.grip.map((v, i) => v + p[i] - o.hand[i] + (i || r.from !== o.room ? 0 : r.u * this.F.STATION)) }; }
    return w;
  }
  /* after a pick the old value goes over into the new one within 0.3 s */
  level(name, fn) { const v = this.F.level(name, this.at, fn), c = this.cut, u = c ? clamp((this.D.t - c.t) / 0.3, 0, 1) : 1; return u < 1 ? c.level(name, fn) * (1 - glide(u)) + v * glide(u) : v; }

  /* ---------- running ----------
     follow, watch: functions of time for a move whose target is the film. more: seconds that it looks ahead */
  follow(s, more = 0) { const o = this.offset + more; return (t) => this.film(s, t + o); }
  watch() { const o = this.offset; return (t) => this.values(t + o); }
  step(dt) {
    if (this.stands > 0 && !this.halted && (this.stands -= dt) <= 0) this.D.rate = 1;
    this.D.step(dt); const t = this.at; for (const s of SIDES) if (!this.free[s]) this.tool[s] = this.film(s, t).tool;
    if (this.old && this.roll.u >= 1) this.old = null;
  }
  pause(on) { this.halted = on; this.D.rate = on || this.stands > 0 ? 0 : 1; this.D.emit(on ? 'paused' : 'goes on', { at: this.at }); }
  /* goes to a second of the film at once, without a way: at the start, and for a still picture */
  seek(t) {
    const D = this.D, me = this; if (D.main) D.stop(D.main); D.kept = 0; D.wish = null; this.offset = t - D.t; this.old = this.cut = null; this.free = {}; this.stands = 0; D.rate = this.halted ? 0 : 1; this.room = this.nearest();
    const put = () => { const v = me.values(t); me.eye.set(v); me.eye.live = me.held(me.watch(), v); for (const s of SIDES) { const f = me.film(s, t); me.hands[s].set(f); me.hands[s].live = me.held(me.follow(s), f); me.tool[s] = f.tool; } };
    D.play(function* () { put(); yield* me.run(); }); put(); return this;
  }
  /* every value of v follows f, all but the name of the tool */
  held(f, v) { return Object.fromEntries(Object.keys(v).filter((k) => k !== 'tool').map((k) => [k, f])); }
  nearest() { const r = this.roll; return r.u > 0.5 ? r.to : r.from; }
  /* A way on which the arm does not have to fold further than it can. Where the straight line from a to b would bring the wrist nearer than 0.26 m to the shoulder, it passes
     at 0.285 m. Gives back the point to pass, for `via` in motion.mjs, or nothing */
  round(s, a, b) {
    const { SHOULDER: H, D } = this.F, L = this.look.lean, S = [s === 'right' ? -H.x : H.x, H.y - L * 0.25, H.z + L], wrist = (g) => add(g.p, qrot(g.q, [0, 0, -D])), A = wrist(a), B = wrist(b); let near = 9, at = null;
    for (let u = 0.05; u < 0.96; u += 0.05) { const d = sub(mix(A, B, u), S), m = len(d); if (m < near) { near = m; at = [u, mul(d, 1 / m)]; } }
    return near < 0.26 ? [add(mix(a.p, b.p, at[0]), mul(at[1], 0.285 - near))] : undefined;
  }
  /* The script of the film. tell: sends the events, keep: holds a pick back while a part of `never` runs, rest: lets the film stand still when a room that was picked is finished.
     result: the second of the film at which it is finished */
  *run(result = null) {
    const D = this.D, me = this, now = () => me.loop(D.now + me.offset), L = this.F.LENGTH;
    const tell = function* () { for (;;) { const t = now(), m = me.marks.find((k) => k.t > t + 1e-6); if (!m) { yield L - t + 1e-5; continue; } yield m.t - t; for (const k of me.marks) if (k.t === m.t) { if (k.type === 'room') me.room = k.detail.room; D.emit(k.type, { ...k.detail, at: k.t }); } } };
    const keep = function* () { for (;;) { const t = now(), k = me.never.find((q) => q[1] > t + 1e-6); if (!k) { yield L - t + 1e-5; continue; } if (k[0] > t) yield k[0] - t; yield* D.keep(function* () { yield k[1] - now(); }); } };
    const rest = function* () { if (result === null) return; yield me.loop(result - now()); me.stands = 2.5; D.rate = 0; };
    yield* D.all(tell(), keep(), rest());
  }
  pick(id) {
    const F = this.F, D = this.D, i = F.ROOMS.findIndex((r) => r.id === id), R = F.ROOMS[i], me = this; if (!R) return false;
    D.emit('picked', { room: id, at: this.at }); this.stands = 0; if (!this.halted) D.rate = 1;
    D.play(function* () {
      const t = me.loop(D.now + me.offset), here = me.nearest(), n = F.ROOMS.findIndex((r) => r.id === here), end = (n + 1 < F.ROOMS.length ? F.ROOMS[n + 1].at : F.LENGTH) - 1.3, w = F.world(t), was = { ...w[here] }; if ('drop' in was) was.drop = null;
      /* old: the room that is left. at: the second at which the roll begins, state: its things as they stand now, a falling drop left out, grip: where the roof is if the gripper holds it,
         hand: where the left wrist is now. end: the second at which the film itself carries the tools of this room to the wall */
      me.old = { room: here, next: id, at: R.at + 0.35 - F.ROLL, state: was, grip: was.roof === 'hand' && was.at ? [...was.at] : null, hand: me.hands.left.at().p }; me.cut = { t: D.now, level: (name, fn) => F.level(name, t, fn) }; me.free = { right: true, left: true }; me.room = id;
      /* First the tool goes straight up out of the work, to the height at which the film carries it. Over the holders it goes up only by CLEAR, because the shoulder is near.
         Then it comes close to the body, turned as the film carries it */
      const out = me.hands.right, high = me.film('right', end), p = out.at().p, up = Math.max(p[1] + 0.02, Math.min(high.p[1], p[1] + (p[2] < F.SEAT.z + 0.12 ? CLEAR : 1))), lift = out.go({ p: [p[0], up, p[2]] }, { v: 0.8, a: 4.5, least: 0.25 });
      const right = (function* () { yield lift.T * 0.55; yield* out.to({ p: high.p, q: high.q, raise: 0 }, { v: 0.7, a: 3.2, w: 3, via: me.round('right', out.at(), high) }); })();
      /* if the gripper holds something, the left wrist only moves and does not turn */
      const side = me.film('left', end), g = me.old.grip, left = me.hands.left.to(g ? { p: [side.p[0], Math.max(side.p[1], me.old.hand[1] + 0.05), side.p[2]] } : { p: side.p, q: side.q, hold: 0, open: side.open }, { v: 0.6, a: 3, w: 2.6 });
      /* the clock of the new room starts `lead` seconds before START, so that the roll begins when the tool is free */
      const lead = lift.T * 0.6; me.offset = R.at + START - lead - D.now; me.eye.go(me.watch(), { t: 0.9 });
      /* between the rooms: WIPE of film.mjs is the second at which this wrist begins anew. There it goes over to the film */
      const wall = function* (s) { yield lead - START + F.WIPE[s]; const o = me.film(s, D.now + me.offset + 1e-6); me.hands[s].set(o); me.hands[s].live = me.held(me.follow(s, 1e-6), o); me.free[s] = false;          /* 1e-6 s: both read the film just after the moment at which the wrist begins anew. Without it one of them could still read the tool of the old room */
         if (!g || s === 'left') { if (me.old) me.old.grip = null; } D.emit('bare', { arm: s, at: me.loop(D.now + me.offset) }); };
      yield* D.keep(function* () { yield* D.all(right, left, wall('left'), wall('right')); });
      yield* me.run((i + 1 < F.ROOMS.length ? F.ROOMS[i + 1].at : F.LENGTH) + START - 0.05);
    });
    return true;
  }
}
