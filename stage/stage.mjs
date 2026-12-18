/* The home stage: an arm with the base on its wrist, a rack of tools, and a bench to work at.
   Pick a tool: the rack turns, the arm presses, twists 40 degrees and lifts, reads the tool, and uses it.
   The page hears about each step through 'xl-stage' events on document (see home.js). */
import * as THREE from '../vendor/three/three.module.min.mjs';
import { K, BENCH, materials, studio, lights, floor, Arm, Rack, rest, buildTools, buildBench, Cloth, Melon } from './rig.mjs';

const TW = 40 * Math.PI / 180;                       /* the twist that locks a tool */
const DOWN = -Math.PI / 2;
const CARRY = { r: 0.30, y: 0.86 };                   /* where a long tool is held while the base turns */
const HOME = { r: 0.53, y: 0.575, phi: DOWN, psi: 0, roll: -TW };
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t) => 1 - Math.pow(1 - t, 3);
const lin = (t) => t;
const soft = (t) => t * t * (3 - 2 * t);
const trap = (u) => { const a = 0.12, k = 2 * a * (1 - a); return u < a ? u * u / k : u > 1 - a ? 1 - (1 - u) * (1 - u) / k : (u - a / 2) / (1 - a); };
const mix = (a, b, u) => a + (b - a) * u;

function* tween(dur, fn, ease = io) {
  let t = 0;
  while (t < dur) { t += yield; fn(ease(Math.min(1, t / dur))); }
  if (!(dur > 0)) fn(1);
}
function* wait(d) { let t = 0; while (t < d) t += yield; }
function* par(...gens) {
  let live = gens.filter((g) => !g.next().done);
  while (live.length) { const dt = yield; live = live.filter((g) => !g.next(dt).done); }
}
function damp(cur, vel, target, smooth, dt) {
  const w = 2 / smooth, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), c = cur - target, t = (vel + w * c) * dt;
  return [target + (c + t) * e, (vel - w * t) * e];
}

/* what the camera frames: a point, a width and height that must fit, and where it looks from */
const SHOTS = {
  idle: { t: [0.67, 0.47, 0], w: 0.80, h: 0.60, az: 0.36, el: 0.15, n: { t: [0.66, 0.48, 0], w: 0.76, h: 0.78 } },
  pick: { t: [0.67, 0.50, 0], w: 0.46, h: 0.40, az: 0.52, el: 0.2, n: { w: 0.42, h: 0.46 } },
  iron: { t: [-0.44, 0.50, 0], w: 1.15, h: 0.78, az: -0.3, el: 0.24, n: { t: [-0.40, 0.46, 0], w: 0.80, h: 0.72 } },
  knife: { t: [-0.60, 0.50, 0.04], w: 1.2, h: 0.76, az: -0.5, el: 0.32, n: { t: [-0.72, 0.45, 0.05], w: 0.74, h: 0.7 } }
};
const TAGS = { arm: [-112, -74], base: [-92, -8], tool: [-100, 52] };

class Stage {
  constructor(root) {
    this.el = root;
    const canvas = this.canvas = root.querySelector('canvas');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setClearColor(0x000000, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x010611, 5.2, 10.5);
    scene.environment = studio(r);
    scene.environmentIntensity = 0.85;
    this.lights = lights(scene);
    const M = this.M = materials();
    scene.add(floor(M));
    const arm = this.arm = new Arm(M);
    scene.add(arm.root);
    const rack = this.rack = new Rack(M);
    scene.add(rack.root);
    this.tools = buildTools(M);
    for (const key of Object.keys(this.tools)) rest(this.tools[key], key, rack.place[key]);
    scene.add(buildBench(M));
    this.cloth = new Cloth(M);
    scene.add(this.cloth.mesh);
    this.melon = new Melon(M);
    scene.add(this.melon.root);
    this.hits = [];
    scene.traverse((o) => { if (o.userData.pick) this.hits.push(o); });

    this.camera = new THREE.PerspectiveCamera(21, 1, 0.3, 40);
    this.cam = null;
    this.vel = {};
    this.shotName = 'idle';
    this.shotY = 0;
    this.look = { x: 0, y: 0, tx: 0, ty: 0 };

    this.held = null;          /* the tool locked on, if any */
    this.want = undefined;     /* what was asked for and is not done yet: a tool, or null for none */
    this.script = null;
    this.atomic = false;       /* a tool change in progress: it runs to its end */
    this.todo = null;
    this.done = false;
    this.bg = [];
    this.ctl = {};
    this.pressing = false;
    this.flash = 0;
    this.time = 0;
    this.idle = 0;
    this.doing = undefined;
    this.auto = !this.reduce;
    this.stepText = -1;
    this.live = true;

    Object.assign(arm.pose, arm.ik(HOME.r, HOME.y, HOME.phi), { psi: HOME.psi, roll: HOME.roll });
    arm.apply();

    this.tags = Array.prototype.map.call(root.querySelectorAll('[data-tag]'), (el) => ({ el, key: el.getAttribute('data-tag'), line: el.querySelector('i'), box: el.querySelector('p'), a: 0 }));
    this.stepEl = root.querySelector('[data-steps]');
    this.steps = this.stepEl ? JSON.parse(this.stepEl.getAttribute('data-steps')) : [];
    this.stepA = 0;
    this.flip = false;
    this.ray = new THREE.Raycaster();
    this.bind();
    this.size();
    this.shot('idle', 0, true);
    this.seen = true;
    this.still = false;
    this.calm = false;
    this.skip = 0;
    this.quality = 0;
    this.times = [];
    this.last = 0;
    this.loop = (now) => {
      this.raf = requestAnimationFrame(this.loop);
      if (!this.seen || this.still || document.hidden) { this.last = 0; return; }
      if (this.calm && (this.skip = (this.skip + 1) % 3)) return;
      const real = this.last ? (now - this.last) / 1000 : 0.016, dt = Math.min(0.12, real);
      this.last = now;
      if (real < 0.25) this.pace(real);          /* longer gaps mean the page was held back, not that drawing is slow */
      this.step(dt);
      this.render();
    };
    this.step(0);
    this.render();
    root.classList.add('is-live');
    this.emit('ready');
    this.raf = requestAnimationFrame(this.loop);
  }

  emit(type, more) { document.dispatchEvent(new CustomEvent('xl-stage', { detail: Object.assign({ type }, more) })); }

  bind() {
    const c = this.canvas, root = this.el;
    if ('ResizeObserver' in window) new ResizeObserver(() => this.size()).observe(c); else window.addEventListener('resize', () => this.size());
    if ('IntersectionObserver' in window) new IntersectionObserver((e) => { this.seen = e[0].isIntersecting; }, { rootMargin: '40px' }).observe(root);
    const at = (e) => {
      const b = c.getBoundingClientRect();
      const p = new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height * 2 - 1));
      this.ray.setFromCamera(p, this.camera);
      const h = this.ray.intersectObjects(this.hits, false)[0];
      return h ? h.object.userData.pick : null;
    };
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.still = true;
      this.live = false;
      root.classList.remove('is-live');
      this.emit('lost');
    });
    c.addEventListener('pointermove', (e) => {
      const b = c.getBoundingClientRect();
      if (e.pointerType === 'mouse') { this.look.tx = (e.clientX - b.left) / b.width * 2 - 1; this.look.ty = (e.clientY - b.top) / b.height * 2 - 1; }
      const key = at(e);
      if (key !== this.hot) { this.hot = key; c.style.cursor = key ? 'pointer' : ''; this.emit('hover', { tool: key }); }
    });
    c.addEventListener('pointerleave', () => { this.look.tx = this.look.ty = 0; if (this.hot) { this.hot = null; c.style.cursor = ''; this.emit('hover', { tool: null }); } });
    c.addEventListener('click', (e) => {
      const key = at(e);
      if (!key) return;
      if (key === 'yours') { const a = root.querySelector('[data-form]'); if (a) a.click(); return; }
      if (key === this.held && this.want === undefined) this.detach(); else this.pick(key);
    });
  }

  size() {
    const b = this.canvas.getBoundingClientRect(), w = Math.max(2, Math.round(b.width)), h = Math.max(2, Math.round(b.height));
    if (w === this.W && h === this.H) return;
    this.W = w; this.H = h;
    if (this.tags) for (const t of this.tags) t.w = 0;
    this.narrow = window.matchMedia('(max-width: 900px)').matches;       /* the same line the page layout turns on */
    this.shift = this.narrow ? 0 : 0.18;                  /* the scene sits to the right, clear of the headline */
    const copy = this.el.querySelector('.st__copy');
    this.edge = copy && !this.narrow ? copy.getBoundingClientRect().right - b.left + 14 : 6;      /* notes keep to the right of this */
    this.renderer.setPixelRatio(this.ratio());
    this.renderer.setSize(w, h, false);
    this.camera.setViewOffset(w * (1 + 2 * this.shift), h, 0, 0, w, h);
    if (this.cam) this.render();
  }

  /* sharp, but never more pixels than a modest graphics chip draws smoothly */
  ratio() { return this.quality > 0 ? 1 : Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (this.W * this.H)))); }
  /* if frames come slowly, first draw fewer pixels, then drop the shadows */
  pace(real) {
    if (this.quality > 1 || this.calm) return;
    this.times.push(real);
    if (this.times.length < 48) return;
    const mid = this.times.sort((a, b) => a - b)[24];
    this.times = [];
    if (mid < 0.042) return;                          /* slower than about 24 frames a second */
    this.quality++;
    if (this.quality === 1) { this.renderer.setPixelRatio(1); this.renderer.setSize(this.W, this.H, false); }
    else { this.lights.key.castShadow = false; this.renderer.shadowMap.needsUpdate = true; }
  }

  /* ---------- camera ---------- */
  shot(name, y, now) {
    this.shotName = name;
    if (y) this.shotY = y;
    if (now) { this.cam = this.frame(); this.vel = {}; }
  }
  frame() {
    const s = SHOTS[this.shotName], n = this.narrow && s.n || {}, t = (n.t || s.t).slice();
    if (this.shotName === 'pick') t[1] = this.shotY + 0.035;
    return { x: t[0], y: t[1], z: t[2], w: n.w || s.w, h: n.h || s.h, az: s.az, el: s.el };
  }
  aim(dt) {
    const to = this.frame(), c = this.cam, slow = this.shotName === 'pick' ? 0.75 : 1.15;
    for (const k of Object.keys(to)) { const o = damp(c[k], this.vel[k] || 0, to[k], slow, dt); c[k] = o[0]; this.vel[k] = o[1]; }
    const L = this.look;
    L.x += (L.tx - L.x) * Math.min(1, dt * 3); L.y += (L.ty - L.y) * Math.min(1, dt * 3);
    const cam = this.camera, f = Math.tan(cam.fov * Math.PI / 360), a = this.W * (1 - 2 * this.shift) / this.H;
    const d = Math.max(c.h / 2 / f, c.w / 2 / (f * a)), az = c.az + L.x * 0.05, el = c.el - L.y * 0.03;
    cam.position.set(c.x + d * Math.sin(az) * Math.cos(el), c.y + d * Math.sin(el), c.z + d * Math.cos(az) * Math.cos(el));
    cam.lookAt(c.x, c.y, c.z);
    cam.updateMatrixWorld();
  }

  /* ---------- what the page asks for ---------- */
  pick(key, byHand = true) {
    if (!this.tools[key] || key === 'yours') return;
    if (byHand) this.auto = false;
    if (this.reduce) return this.snap(key);
    if (key === this.held && this.want === undefined) {          /* same tool again: do the job again */
      if (!this.script) { this.resetWork(); this.todo = 'work'; }
      return;
    }
    this.want = key;
    this.emit('target', { tool: key });
    if (this.script && !this.atomic) this.script = null;
  }
  detach(byHand = true) {
    if (byHand) this.auto = false;
    if (this.reduce) return this.snap(null);
    if (!this.held && !this.script) return;
    this.want = null;
    this.emit('target', { tool: null });
    if (this.script && !this.atomic) this.script = null;
  }
  /* no motion: go straight to the end state */
  snap(key) {
    const A = this.arm;
    this.script = null; this.bg = []; this.want = undefined; this.todo = null;
    this.act(null);
    if (this.held) { rest(this.tools[this.held], this.held, this.rack.place[this.held]); this.emit('detached', { tool: this.held }); this.held = null; }
    this.resetWork();
    if (key) {
      this.rack.turn = this.rack.turnFor(key);
      this.lock(key);
      Object.assign(A.pose, A.ik(0.48, 0.6, DOWN), { psi: 0, roll: 0 });
      this.emit('attached', { tool: key });
      this.done = true;
    } else Object.assign(A.pose, A.ik(HOME.r, HOME.y, HOME.phi), { psi: 0, roll: HOME.roll });
    A.apply();
    this.shot('idle', 0, true);
    if (this.still) { this.step(0); this.render(); }
  }

  /* ---------- motion ---------- */
  *moveL(to, dur, ease = io) {
    const A = this.arm, a = Object.assign(A.fk(), { psi: A.pose.psi, roll: A.pose.roll }), b = Object.assign({}, a, to);
    yield* tween(dur, (u) => {
      Object.assign(A.pose, A.ik(mix(a.r, b.r, u), mix(a.y, b.y, u), mix(a.phi, b.phi, u)), { psi: mix(a.psi, b.psi, u), roll: mix(a.roll, b.roll, u) });
      A.apply();
    }, ease);
  }
  *moveJ(to, dur, ease = io) {
    const A = this.arm, a = Object.assign({}, A.pose), f = Object.assign(A.fk(), { psi: a.psi, roll: a.roll }, to);
    const b = Object.assign(A.ik(f.r, f.y, f.phi), { psi: f.psi, roll: f.roll });
    yield* tween(dur, (u) => { for (const k of Object.keys(b)) A.pose[k] = mix(a[k], b[k], u); A.apply(); }, ease);
  }
  /* bench side: a place on the bench, as a reach and a turn of the base */
  at(x, z) { return { r: Math.hypot(x, z), psi: -Math.PI + Math.atan2(z, -x) }; }
  /* the tool face, in the room */
  face() { const A = this.arm, f = A.fk(); return { x: f.r * Math.cos(A.pose.psi), y: f.y, z: -f.r * Math.sin(A.pose.psi) }; }
  /* a straight line over the bench with the tool pointing down and square to the bench */
  *moveW(x, z, y, dur, ease = io) {
    const A = this.arm, p = this.face(), y0 = p.y;
    yield* tween(dur, (u) => {
      const q = this.at(mix(p.x, x, u), mix(p.z, z, u));
      Object.assign(A.pose, A.ik(q.r, mix(y0, y, u), DOWN), { psi: q.psi, roll: q.psi + Math.PI });
      A.apply();
    }, ease);
  }

  say(i) { this.stepText = i; if (this.stepEl && i >= 0) this.stepEl.textContent = this.steps[i] || ''; }
  act(name, value) {
    if (name === null) { for (const k of Object.keys(this.ctl)) if (this.ctl[k]) this.act(k, 0); return; }
    this.ctl[name] = value;
    this.emit('act', { name, value });
  }
  lock(key) {
    const t = this.tools[key];
    this.arm.mount.add(t);
    t.position.set(0, 0, 0);
    t.quaternion.identity();
    this.held = key;
    this.flash = 1;
  }
  unlock(key) { rest(this.tools[key], key, this.rack.place[key]); this.held = null; this.flash = 0.6; }
  resetWork() { this.cloth.reset(); this.melon.reset(); this.done = false; }

  *scan(key, dur) {
    const c = this.tools[key].userData.cloud;
    if (!c) { yield* wait(dur); return; }
    c.visible = true;
    c.material.opacity = 1;
    yield* tween(dur, (u) => c.geometry.setDrawRange(0, Math.floor(c.userData.n * u)), soft);
    this.bg.push((function* () { yield* wait(1.5); yield* tween(0.9, (u) => { c.material.opacity = 1 - u; }, lin); c.visible = false; })());
  }

  *attach(key) {
    const A = this.arm, yk = K.DECK + K.REST[key], rack = this.rack;
    this.atomic = true;
    this.doing = key;
    this.shot('idle');
    const t0 = rack.turn, t1 = rack.turnFor(key), self = this;
    yield* par(
      tween(0.45 + Math.abs(t1 - t0) * 0.42, (u) => { rack.turn = mix(t0, t1, u); }),
      this.moveJ({ r: K.PICK, y: yk + 0.085, phi: DOWN, psi: 0, roll: -TW }, 1.2),
      (function* () { yield* wait(0.3); self.shot('pick', yk); })()
    );
    this.say(0);
    yield* this.moveL({ y: yk }, 0.6, out);
    yield* wait(0.14);
    this.say(1);
    yield* tween(0.6, (u) => { A.pose.roll = -TW * (1 - u); A.apply(); });
    this.lock(key);
    if (this.want === key) this.want = undefined;
    this.emit('attached', { tool: key });
    this.say(3);
    yield* this.scan(key, 1.0);
    yield* wait(0.6);
    this.say(2);
    yield* this.moveL({ y: yk + 0.035 }, 0.4);
    yield* this.moveL({ r: K.PICK - 0.17 }, 0.65);
    this.say(-1);
    this.atomic = false;
    this.todo = 'work';
  }

  *detach_() {
    const A = this.arm, key = this.held, yk = K.DECK + K.REST[key], rack = this.rack, self = this;
    this.atomic = true;
    this.doing = this.want;
    this.todo = null;
    this.pressing = false;
    this.act(null);
    this.emit('step', { index: -1 });
    const far = A.pose.psi < -0.6, t0 = rack.turn, t1 = rack.turnFor(key), back = { r: K.PICK - 0.17, y: yk + 0.035, phi: DOWN, psi: 0, roll: 0 };
    this.bg.push(tween(0.8, (u) => { rack.turn = mix(t0, t1, u); }));
    if (far && key === 'knife') {
      /* a long blade: straight up, stand it on end, then turn */
      if (A.pose.a3 > -0.8 && A.fk().y < 0.54) yield* this.moveL({ y: 0.56 }, 0.35);
      if (A.pose.a3 > -0.8) yield* this.moveL({ r: CARRY.r, y: CARRY.y, phi: 0 }, 0.9);
      yield* this.moveJ({ r: CARRY.r, y: CARRY.y, phi: DOWN }, 1.0);
      this.shot('idle');
      yield* par(this.moveJ({ psi: 0, roll: 0 }, 2.5, soft), (function* () { yield* wait(1.5); self.shot('pick', yk); })());
      yield* this.moveJ(back, 1.0);
    } else if (far) {
      yield* this.moveL({ y: Math.max(A.fk().y + 0.05, 0.56) }, 0.45);
      this.shot('idle');
      yield* par(this.moveJ(back, 2.9, soft), (function* () { yield* wait(1.7); self.shot('pick', yk); })());
    } else {
      this.shot('pick', yk);
      yield* this.moveJ(back, 0.9);
    }
    yield* this.moveL({ r: K.PICK }, 0.65);
    yield* this.moveL({ y: yk }, 0.4, out);
    this.say(4);
    this.unlock(key);
    yield* tween(0.55, (u) => { A.pose.roll = -TW * u; A.apply(); });
    this.emit('detached', { tool: key });
    this.resetWork();
    yield* this.moveL({ y: yk + 0.085 }, 0.45);
    this.say(-1);
    if (!this.want) {
      this.want = undefined;
      this.shot('idle');
      yield* this.moveJ(HOME, 0.9);
    }
    this.atomic = false;
  }

  *iron() {
    const c = BENCH.cloth, ys = K.BENCH + 0.002 + 0.124, lanes = [0.05, -0.05], xa = c.x + 0.1, xb = c.x - 0.1;
    this.shot('iron');
    const q = this.at(xa, lanes[0]);
    yield* this.moveJ({ r: q.r, psi: q.psi, roll: q.psi + Math.PI, y: ys + 0.07, phi: DOWN }, 3.0, soft);
    this.emit('step', { index: 0 });
    this.act('heat', 1);
    yield* wait(0.9);
    this.emit('step', { index: 1 });
    yield* this.moveL({ y: ys }, 0.7, out);
    this.pressing = true;
    yield* wait(0.35);
    this.emit('step', { index: 2 });
    for (let i = 0; i < lanes.length; i++) {
      if (i) yield* this.moveW(xa, lanes[i], ys, 0.8, soft);
      yield* this.moveW(xb, lanes[i], ys, 1.6, soft);
      yield* this.moveW(xa, lanes[i], ys, 1.6, soft);
    }
    this.pressing = false;
    this.act('heat', 0);
    yield* this.moveL({ y: ys + 0.1 }, 0.6);
    this.emit('step', { index: -1 });
  }

  *knife() {
    const m = this.melon, b = BENCH.board, rT = -b.x - 0.327, yEnd = b.top + 0.0125, hi = b.top + 2 * m.b + 0.07;
    const Q = (i, y) => ({ r: rT, y, phi: 0, psi: -Math.PI + Math.atan2(m.cutZ(i), -b.x), roll: Math.PI });
    this.shot('knife');
    yield* this.moveL({ r: CARRY.r, y: CARRY.y }, 0.9);                      /* clear of the rack, blade hanging */
    yield* this.moveJ({ psi: Q(0, hi).psi, roll: Math.PI }, 2.5, soft);           /* turn to the bench */
    yield* this.moveJ({ phi: 0 }, 1.0);                                        /* lay the blade level */
    yield* this.moveL(Q(0, hi), 1.0);                                          /* and bring it over the food */
    this.emit('step', { index: 0 });
    this.act('speed', 60);
    yield* wait(0.8);
    for (let i = 0; i < m.cuts.length; i++) {
      if (i) yield* this.moveL(Q(i, hi), 0.6);
      this.emit('step', { index: 1 });
      const yt = m.top(i) + 0.0125;
      yield* this.moveL({ y: yt }, 0.5, out);
      yield* wait(0.3);
      this.emit('step', { index: 2 });
      yield* this.moveL({ y: yEnd }, (yt - yEnd) / 0.05 / (1 - 0.12), trap);          /* never faster than 0.05 m/s */
      this.bg.push(tween(0.95, (u) => m.drop(i, u), lin));
      yield* wait(0.2);
      yield* this.moveL({ y: hi }, 0.65);
    }
    this.act('speed', 0);
    this.emit('step', { index: -1 });
    yield* this.moveL({ y: hi + 0.03, r: rT - 0.06 }, 0.6);
  }

  *work(key) {
    this.done = false;
    this.emit('working', { tool: key });
    yield* (key === 'iron' ? this.iron() : this.knife());
    this.done = true;
    this.emit('done', { tool: key });
  }

  /* ---------- every frame ---------- */
  next() {
    if (this.want !== undefined && this.want !== this.held) {
      if (this.held) return this.detach_();
      if (this.want) return this.attach(this.want);
      this.want = undefined;
    } else if (this.want !== undefined) this.want = undefined;
    if (this.todo === 'work' && this.held) { this.todo = null; return this.work(this.held); }
    return null;
  }
  step(dt) {
    this.time += dt;
    if (!this.script && dt > 0) {
      const g = this.next();
      if (g) { g.next(); this.script = g; this.idle = 0; }
      else if (this.auto) {                                                   /* nobody has chosen yet: show the next tool */
        this.idle += dt;
        if (!this.held && this.idle > 1.3) this.pick('iron', false);
        else if (this.held && this.done && this.idle > 3.4) this.pick(this.held === 'iron' ? 'knife' : 'iron', false);
      }
    } else if (this.script && dt > 0) {
      const g = this.script;
      const hurry = this.atomic && this.want !== undefined && this.want !== this.doing ? 1.5 : 1;          /* someone is waiting */
      if (g.next(dt * hurry).done && this.script === g) this.script = null;
    }
    if (this.bg.length && dt > 0) this.bg = this.bg.filter((g) => { if (!g.live) { g.live = true; g.next(); } return !g.next(dt).done; });

    if (this.pressing) { const p = this.face(); this.cloth.press(p.x, p.z); }
    this.cloth.update(dt || 1);
    const k = Math.min(1, dt * 6);
    const led = this.tools.iron.userData.led.material;
    led.emissiveIntensity += ((this.ctl.heat ? 3.2 : 0) - led.emissiveIntensity) * k;
    const bl = this.tools.knife.userData.blades, o = this.ctl.speed ? 0.0017 * Math.sin(this.time * 58) : 0;
    bl[0].position.z = o; bl[1].position.z = -o;
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.arm.ring.material.emissiveIntensity = (this.held ? 2.3 : 1.2) + this.flash * 7 + 0.2 * Math.sin(this.time * 2.2);
    this.arm.halo.material.opacity = (this.held ? 0.5 : 0.34) + this.flash * 0.5;

    if (!this.cam) this.cam = this.frame();
    this.aim(dt);
    let v2 = 0;
    for (const k of Object.keys(this.vel)) v2 += this.vel[k] * this.vel[k];
    this.calm = !this.script && !this.bg.length && !this.auto && v2 < 1e-6 && Math.abs(this.look.tx - this.look.x) + Math.abs(this.look.ty - this.look.y) < 0.004;
    const lamp = this.lights.lamp, bp = this.arm.base.getWorldPosition(new THREE.Vector3());
    lamp.position.copy(this.camera.position).sub(bp).setLength(0.3).add(bp).setY(bp.y + 0.1);
    this.label(dt);
  }

  /* the notes on the picture follow what they point at */
  label(dt) {
    const A = this.arm, W = this.W, H = this.H, v = new THREE.Vector3(), k = Math.min(1, (dt || 1) * 5);
    const px = (p) => { p.project(this.camera); return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H]; };
    /* each note points at the left edge of its part, as the camera sees it */
    const side = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const where = {
      arm: () => A.plug.localToWorld(v.set(0, 0, 0.044)),
      base: () => A.base.localToWorld(v.set(0, 0, K.TB * 0.5)).addScaledVector(side, -0.0345),
      tool: () => A.mount.localToWorld(v.set(0, 0, 0.0098)).addScaledVector(side, -0.0295)
    };
    const still = !this.script || (this.atomic && this.stepText >= 0 && this.stepText !== 4);
    const s = this.narrow ? 0.6 : 1;
    /* where each note would sit; if one would run into the headline, they all go to the other side,
       and stay there until there is clear room again */
    let least = 1e9, most = -1e9;
    for (const t of this.tags) {
      const on = t.key === 'base' ? (this.stepText < 0 && (this.shotName === 'idle' || this.shotName === 'pick')) : (still && (this.shotName === 'idle' || this.shotName === 'pick') && !(this.narrow && this.shotName === 'idle'));
      t.a += ((on ? 1 : 0) - t.a) * k;
      t.el.style.opacity = t.a.toFixed(3);
      t.p = null;
      if (t.a < 0.01 || (this.narrow && t.key !== 'base')) continue;          /* on a phone the two wiring notes sit in a corner (see the stylesheet) */
      if (!t.w) t.w = t.box.offsetWidth;
      t.p = px(where[t.key]());
      const reach = Math.abs(TAGS[t.key][0]) * s + t.w;
      least = Math.min(least, t.p[0] - reach);
      most = Math.max(most, t.p[0] + reach);
    }
    if (this.flip) { if (least > this.edge + 56 || most > W - 6) this.flip = false; } else if (least < this.edge && most < W - 6) this.flip = true;
    for (const t of this.tags) {
      if (!t.p) continue;
      const p = t.p, o = TAGS[t.key], dy = o[1] * s, dx = (this.flip ? -o[0] : o[0]) * s;
      t.el.style.transform = 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px)';
      t.line.style.width = Math.hypot(dx, dy).toFixed(1) + 'px';
      t.line.style.transform = 'rotate(' + Math.atan2(dy, dx).toFixed(4) + 'rad)';
      t.box.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) translate(' + (dx < 0 ? '-100%' : '0') + ',-50%)';
    }
    if (this.stepEl) {
      this.stepA += ((this.stepText >= 0 ? 1 : 0) - this.stepA) * k;
      this.stepEl.style.opacity = this.stepA.toFixed(3);
      if (this.stepA > 0.01) {
        const p = px(where.base()), flip = this.flip;
        if (flip) { const q = px(A.base.localToWorld(v.set(0, 0, K.TB * 0.5)).addScaledVector(side, 0.0345)); p[0] = q[0]; }
        this.stepEl.style.transform = 'translate(' + (p[0] + (flip ? 22 : -22) * s).toFixed(1) + 'px,' + p[1].toFixed(1) + 'px) translate(' + (flip ? '0' : '-100%') + ',-50%)';
      }
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }

  /* for stills and tests: stop the clock, then move it by hand */
  advance(sec, dt = 1 / 60) {
    for (let t = 0; t < sec - 1e-9; t += dt) this.step(dt);
    this.render();
    return this.state();
  }
  state() {
    const f = this.arm.fk();
    return { held: this.held, want: this.want === undefined ? 'none' : this.want, busy: !!this.script, done: this.done, shot: this.shotName, psi: +this.arm.pose.psi.toFixed(3), r: +f.r.toFixed(3), y: +f.y.toFixed(3), t: +this.time.toFixed(2) };
  }
}

export function start(root) {
  const s = new Stage(root);
  window.XLStage = s;
  return s;
}
