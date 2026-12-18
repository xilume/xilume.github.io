/* The home stage: an arm with the base on its wrist, a rack of tools, and a bench to work at.
   With no tool on, the arm holds the base out to the viewer: it can be clicked for a close look and walked round by dragging.
   Pick a tool from there: the base seats on it, twists 40 degrees to lock, reads it, and the arm goes to work with it.
   From one tool to the next there is no walk back to the rack: a flash, and the next tool is on the arm, over its work.
   The page hears about each step through 'xl-stage' events on document (see home.js). */
import * as THREE from '../vendor/three/three.module.min.mjs';
import { K, BENCH, JOB, materials, studio, lights, floor, Arm, Rack, rest, buildTools, buildBench, buildJobs, Cloth, Melon } from './rig.mjs';

const TW = 40 * Math.PI / 180;                       /* the twist that locks a tool */
const DOWN = -Math.PI / 2;
const PACE = 1.5;                                    /* the show runs faster than an arm would really move */
const ORDER = ['iron', 'knife', 'driver', 'torch', 'glue'];
const CARRY = { r: 0.30, y: 0.86 };                  /* where a long tool is held while the base turns */
const SHOW = { r: 0.74, y: 0.5, phi: 0.3, psi: -0.66, roll: 0.35 };       /* the base alone: held out beside the rack, its face to the viewer */
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out = (t) => 1 - Math.pow(1 - t, 3);
const lin = (t) => t;
const soft = (t) => t * t * (3 - 2 * t);
const trap = (u) => { const a = 0.12, k = 2 * a * (1 - a); return u < a ? u * u / k : u > 1 - a ? 1 - (1 - u) * (1 - u) / k : (u - a / 2) / (1 - a); };
const mix = (a, b, u) => a + (b - a) * u;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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
  idle: { t: [0.675, 0.42, 0.08], w: 0.76, h: 0.46, az: 0.44, el: 0.2, n: { t: [0.53, 0.43, 0.11], w: 0.5, h: 0.5 } },
  base: { t: [0, 0, 0], w: 0.2, h: 0.16, az: 0.66, el: 0.2, n: { w: 0.17, h: 0.2 } },          /* its point follows the base */
  pick: { t: [0.67, 0.5, 0], w: 0.46, h: 0.4, az: -0.3, el: 0.2, n: { w: 0.42, h: 0.46 } },          /* from the arm's side: the tools next along the rack do not stand in the way */
  /* at the bench the camera comes in on the work: the tool, the wrist that carries it and what it is working on */
  iron: { t: [-0.43, 0.41, 0], w: 0.8, h: 0.5, az: -0.3, el: 0.3, n: { w: 0.62, h: 0.6 } },
  knife: { t: [-0.78, 0.41, 0], w: 0.8, h: 0.5, az: -0.55, el: 0.34, n: { t: [-0.8, 0.42, 0], w: 0.62, h: 0.6 } },
  driver: { t: [-0.5, 0.5, 0], w: 0.5, h: 0.5, az: -0.35, el: 0.34, n: { w: 0.4, h: 0.52 } },
  torch: { t: [-0.47, 0.5, 0], w: 0.66, h: 0.56, az: -0.4, el: 0.3, n: { w: 0.5, h: 0.58 } },
  glue: { t: [-0.5, 0.47, 0], w: 0.52, h: 0.5, az: -0.3, el: 0.42, n: { w: 0.44, h: 0.52 } }
};
const TAGS = { arm: [-112, -74], base: [-92, -8], tool: [-100, 52] };          /* during a tool change: the notes stand left of the wrist */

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
    this.melon = new Melon(M);
    const J = this.jobs = buildJobs(M);
    /* what lies on the bench depends on the tool in hand */
    this.props = { iron: [this.cloth.mesh], knife: [J.board, this.melon.root], driver: [J.driver.group], torch: [J.torch.group], glue: [J.glue.group] };
    for (const key of ORDER) for (const o of this.props[key]) { o.visible = false; scene.add(o); }
    this.hits = [];
    scene.traverse((o) => { if (o.userData.pick) this.hits.push(o); });

    this.camera = new THREE.PerspectiveCamera(21, 1, 0.15, 40);
    this.cam = null;
    this.vel = {};
    this.shotName = 'idle';
    this.shotY = 0;
    this.look = { x: 0, y: 0, tx: 0, ty: 0 };

    this.held = null;          /* the tool locked on, if any */
    this.want = undefined;     /* what was asked for and is not done yet: a tool, or null for the base alone */
    this.inspect = false;      /* the viewer asked for a close look at the base */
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
    this.turn = { sway: 0, held: false, rest: 9 };                           /* the base alone turns a little by itself */
    this.orbit = { az: 0, el: 0, x: 0, y: 0 };                               /* how far the viewer has walked round it */
    this.glow = 0;

    this.tags = Array.prototype.map.call(root.querySelectorAll('[data-tag]'), (el) => ({ el, key: el.getAttribute('data-tag'), line: el.querySelector('i'), box: el.querySelector('p'), a: 0 }));
    this.stepEl = root.querySelector('[data-steps]');
    this.steps = this.stepEl ? JSON.parse(this.stepEl.getAttribute('data-steps')) : [];
    this.flashEl = root.querySelector('[data-flash]');
    this.stepA = 0;
    this.flip = false;
    this.ray = new THREE.Raycaster();
    this.bind();
    this.size();
    this.place(null);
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
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.still = true;
      this.live = false;
      root.classList.remove('is-live');
      this.emit('lost');
    });
    const at = (e) => {
      const b = c.getBoundingClientRect();
      const p = new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height * 2 - 1));
      this.ray.setFromCamera(p, this.camera);
      const h = this.ray.intersectObjects(this.hits, false)[0];
      return h ? h.object.userData.pick : null;
    };
    let down = null;
    const point = (key) => { c.style.cursor = key ? 'pointer' : (this.inspect && !this.held && !this.script ? 'grab' : ''); };
    c.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, moved: false, key: at(e), id: e.pointerId };
      /* with no tool on, a drag walks the view round the base */
      if (!this.held && !this.script && (e.pointerType === 'mouse' || this.inspect)) { this.turn.held = true; try { c.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } }
    });
    c.addEventListener('pointermove', (e) => {
      const b = c.getBoundingClientRect();
      if (e.pointerType === 'mouse') { this.look.tx = (e.clientX - b.left) / b.width * 2 - 1; this.look.ty = (e.clientY - b.top) / b.height * 2 - 1; }
      if (down && this.turn.held) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (!down.moved && Math.hypot(dx, dy) > 5) {
          down.moved = true; down.px = e.clientX; down.py = e.clientY;
          this.auto = false;
          c.classList.add('is-held');
          if (!this.inspect) this.showBase();
        }
        if (down.moved) {
          this.orbit.az = clamp(this.orbit.az - (e.clientX - down.px) * 0.008, -1.5, 1.15);
          this.orbit.el = clamp(this.orbit.el + (e.clientY - down.py) * 0.006, -0.42, 0.85);
          down.px = e.clientX; down.py = e.clientY;
          this.turn.rest = 0;
        }
        return;
      }
      const key = at(e);
      if (key !== this.hot) { this.hot = key; this.emit('hover', { tool: key }); }
      point(key);
    });
    const up = (e) => {
      const d = down;
      down = null;
      this.turn.held = false;
      c.classList.remove('is-held');
      if (!d || d.moved || e.type !== 'pointerup') return;
      const key = at(e);
      if (!key && !d.key && this.inspect && !this.held && !this.script) { this.showBase(); point(null); return; }          /* a click beside the base steps back from the close look */
      if (!key || key !== d.key) return;
      if (key === 'yours') { const a = root.querySelector('[data-form]'); if (a) a.click(); return; }
      if (key === 'base' || key === this.held) this.showBase(); else this.pick(key);
      point(key);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.look.tx = this.look.ty = 0; if (this.hot) { this.hot = null; c.style.cursor = ''; this.emit('hover', { tool: null }); } });
  }

  size() {
    const b = this.canvas.getBoundingClientRect(), w = Math.max(2, Math.round(b.width)), h = Math.max(2, Math.round(b.height));
    if (w === this.W && h === this.H) return;
    this.W = w; this.H = h;
    if (this.tags) for (const t of this.tags) t.w = 0;
    this.narrow = window.matchMedia('(max-width: 900px)').matches;       /* the same line the page layout turns on */
    const copy = this.el.querySelector('.st__copy');
    this.edge = copy && !this.narrow ? copy.getBoundingClientRect().right - b.left + 14 : 6;      /* where the headline's side ends */
    this.shift = this.narrow ? 0 : clamp((this.edge + 60) / (2 * w), 0.1, 0.28);          /* the scene is framed in what is left of the width */
    this.tight = this.narrow || w - this.edge < 760;          /* too little room for notes beside the wrist: two of them go to a corner */
    this.el.classList.toggle('is-tight', this.tight);
    this.el.style.setProperty('--edge', this.narrow ? '0px' : Math.round(this.edge) + 'px');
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
    if (this.shotName === 'base') { const p = this.arm.base.localToWorld(new THREE.Vector3(0, 0, K.TB * 0.5)); t[0] = p.x; t[1] = p.y - 0.012; t[2] = p.z; }
    return { x: t[0], y: t[1], z: t[2], w: n.w || s.w, h: n.h || s.h, az: s.az, el: s.el };
  }
  aim(dt) {
    const to = this.frame(), c = this.cam, slow = 0.5;
    for (const k of Object.keys(to)) { const o = damp(c[k], this.vel[k] || 0, to[k], slow, dt); c[k] = o[0]; this.vel[k] = o[1]; }
    const L = this.look;
    L.x += (L.tx - L.x) * Math.min(1, dt * 3); L.y += (L.ty - L.y) * Math.min(1, dt * 3);
    const cam = this.camera, f = Math.tan(cam.fov * Math.PI / 360), a = this.W * (1 - 2 * this.shift) / this.H;
    const O = this.orbit, near = this.shotName === 'base' ? 1 : 0;
    O.x += (O.az * near - O.x) * Math.min(1, dt * 7); O.y += (O.el * near - O.y) * Math.min(1, dt * 7);
    const d = Math.max(c.h / 2 / f, c.w / 2 / (f * a)), az = c.az + L.x * 0.05 + O.x, el = clamp(c.el - L.y * 0.03 + O.y, -0.3, 1.2);
    cam.position.set(c.x + d * Math.sin(az) * Math.cos(el), c.y + d * Math.sin(el), c.z + d * Math.cos(az) * Math.cos(el));
    cam.lookAt(c.x, c.y, c.z);
    cam.updateMatrixWorld();
  }

  /* ---------- what the page asks for ---------- */
  pick(key, byHand = true) {
    if (!this.tools[key] || key === 'yours') return;
    if (byHand) this.auto = false;
    this.inspect = false;
    this.orbit.az = this.orbit.el = 0;
    if (this.reduce) return this.snap(key);
    if (key === this.held && this.want === undefined) {          /* same tool again: do the job again */
      if (!this.script) { this.resetWork(); this.todo = 'work'; }
      return;
    }
    this.want = key;
    this.emit('target', { tool: key });
    if (this.script && !this.atomic) this.script = null;
  }
  /* the base alone. asked for by hand, it is shown from close by */
  showBase(byHand = true) {
    if (byHand) { this.auto = false; this.inspect = !(this.inspect && !this.held && !this.script); }
    if (!this.inspect) this.orbit.az = this.orbit.el = 0;
    if (this.reduce) return this.snap(null);
    if (!this.held && !this.script) { this.shot(this.inspect ? 'base' : 'idle'); this.emit('base', { inspect: this.inspect }); return; }
    this.want = null;
    this.emit('target', { tool: null });
    if (this.script && !this.atomic) this.script = null;
  }
  detach(byHand = true) { this.showBase(byHand); }
  /* no motion: go straight to the end state */
  snap(key) {
    this.script = null; this.want = undefined; this.todo = null;
    this.place(key, true);
    if (key) { this.emit('attached', { tool: key }); this.done = true; }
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
  /* the same place, with the tool pointing straight down at height y */
  over(x, z, y) { const q = this.at(x, z); return { r: q.r, psi: q.psi, roll: q.psi + Math.PI, y, phi: DOWN }; }
  setW(x, z, y) { const A = this.arm, q = this.over(x, z, y); Object.assign(A.pose, A.ik(q.r, y, DOWN), { psi: q.psi, roll: q.roll }); A.apply(); }
  /* the tool face, in the room */
  face() { const A = this.arm, f = A.fk(); return { x: f.r * Math.cos(A.pose.psi), y: f.y, z: -f.r * Math.sin(A.pose.psi) }; }
  /* a straight line over the bench with the tool pointing down and square to the bench */
  *moveW(x, z, y, dur, ease = io) {
    const p = this.face(), y0 = p.y;
    yield* tween(dur, (u) => this.setW(mix(p.x, x, u), mix(p.z, z, u), mix(y0, y, u)), ease);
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
  resetWork() { this.cloth.reset(); this.melon.reset(); this.jobs.driver.reset(); this.jobs.glue.reset(); this.done = false; }
  pose(q) { const A = this.arm; Object.assign(A.pose, A.ik(q.r, q.y, q.phi), { psi: q.psi, roll: q.roll }); A.apply(); }

  /* ---------- where each job begins: the pose the arm holds just before its first step ---------- */
  /* the knife level over cut i, its edge at height y */
  slice(i, y) { const mx = BENCH.melon.x; return { r: -mx - 0.327, y, phi: 0, psi: -Math.PI + Math.atan2(this.melon.cutZ(i), -mx), roll: Math.PI }; }
  /* the work light held so that the middle of its beam falls on the tray, at distance r from the arm */
  lit(r) { const phi = -1.15, reach = 0.152 + 0.22; return { r: r - reach * Math.cos(phi), y: this.jobs.torch.top - reach * Math.sin(phi), phi, psi: -Math.PI, roll: Math.PI }; }
  startOf(key) {
    const J = this.jobs;
    if (key === 'iron') return this.over(BENCH.cloth.x + 0.1, 0.05, K.BENCH + 0.126 + 0.07);
    if (key === 'knife') return this.slice(0, BENCH.board.top + 2 * this.melon.b + 0.06);
    if (key === 'driver') return this.over(J.driver.xs[0], 0, J.driver.top + J.driver.proud + 0.235 + 0.05);
    if (key === 'torch') return this.lit(-JOB.x - 0.09);
    const p = J.glue.curve.getPointAt(0);
    return this.over(p.x, p.z, J.glue.top + 0.0064 + 0.2 + 0.05);
  }
  /* go to where the job begins: a short hop if the arm is already at the bench, a swing round if it comes from the rack */
  *reach(key) {
    const q = this.startOf(key), turn = Math.abs(q.psi - this.arm.pose.psi);
    const f = this.arm.fk();
    if (turn + Math.abs(f.r - q.r) + Math.abs(f.y - q.y) + Math.abs(f.phi - q.phi) < 0.01) return;          /* already there */
    if (key === 'knife' && turn > 0.7) {
      yield* this.moveL({ r: CARRY.r, y: CARRY.y }, 0.7);                           /* clear of the rack, blade hanging */
      yield* this.moveJ({ psi: q.psi, roll: Math.PI }, 1.7, soft);                  /* turn to the bench */
      yield* this.moveJ({ phi: 0 }, 0.7);                                           /* lay the blade level */
      yield* this.moveL(q, 0.7);                                                    /* and bring it over the food */
    } else yield* this.moveJ(q, clamp(0.55 + turn * 0.52, 0.6, 2.1), soft);
  }

  /* put everything where it is when the base stands alone (key null), is seated on a tool in the rack and about to lock,
     or (bench) already carries the tool and holds it over its work */
  place(key, bench) {
    const A = this.arm;
    this.act(null);
    this.pressing = false;
    this.bg = [];
    this.todo = null;
    this.say(-1);
    for (const k of ORDER) { const c = this.tools[k].userData.cloud; if (c) { c.visible = false; c.material.opacity = 0; } }
    if (this.held) { const was = this.held; rest(this.tools[was], was, this.rack.place[was]); this.held = null; this.emit('detached', { tool: was }); }
    this.resetWork();
    for (const k of ORDER) for (const o of this.props[k]) o.visible = k === key;
    if (key) this.rack.turn = this.rack.turnFor(key);
    if (key && bench) {
      this.lock(key);
      this.pose(this.startOf(key));
      this.shot(key, 0, true);
    } else if (key) {
      const yk = K.DECK + K.REST[key];
      this.pose({ r: K.PICK, y: yk, phi: DOWN, psi: 0, roll: -TW });
      this.shot('pick', yk, true);
    } else {
      this.turn.sway = 0;
      this.turn.rest = 9;
      this.pose(SHOW);
      this.arm.root.updateMatrixWorld(true);
      this.shot(this.inspect ? 'base' : 'idle', 0, true);
      this.emit('base', { inspect: this.inspect });
    }
  }
  /* one bright frame hides the change of scene */
  *cut(fn) {
    if (this.flashEl) this.flashEl.classList.add('is-on');
    yield* wait(0.1 * PACE);
    fn();
    yield* wait(0.07 * PACE);
    if (this.flashEl) this.flashEl.classList.remove('is-on');
  }

  *scan(key, dur) {
    const c = this.tools[key].userData.cloud;
    if (!c) { yield* wait(dur); return; }
    c.visible = true;
    c.material.opacity = 1;
    yield* tween(dur, (u) => c.geometry.setDrawRange(0, Math.floor(c.userData.n * u)), soft);
    this.bg.push((function* () { yield* wait(1.2); yield* tween(0.8, (u) => { c.material.opacity = 1 - u; }, lin); c.visible = false; })());
  }

  /* from the base alone: go to the tool in the rack, press onto it, twist to lock, read it, lift it out */
  *attach(key) {
    const A = this.arm, yk = K.DECK + K.REST[key], rack = this.rack;
    this.atomic = true;
    this.doing = key;
    for (const k of ORDER) for (const o of this.props[k]) o.visible = k === key;
    this.shot('pick', yk);
    const t0 = rack.turn, t1 = rack.turnFor(key);
    yield* par(
      tween(0.35 + Math.abs(t1 - t0) * 0.22, (u) => { rack.turn = mix(t0, t1, u); }),
      this.moveJ({ r: K.PICK, y: Math.max(yk + 0.07, K.DECK + 0.275), phi: DOWN, psi: 0, roll: -TW }, 1.05)          /* over the tops of the other tools */
    );
    this.say(0);
    yield* this.moveL({ y: yk }, 0.5, out);
    this.say(1);
    yield* tween(0.45, (u) => { A.pose.roll = -TW * (1 - u); A.apply(); });
    this.lock(key);
    if (this.want === key) this.want = undefined;
    this.emit('attached', { tool: key });
    this.say(3);
    yield* this.scan(key, 0.7);
    yield* wait(0.3);
    this.say(2);
    yield* this.moveL({ y: yk + 0.035 }, 0.3);
    this.shot(key);
    yield* this.moveL({ r: K.PICK - 0.17 }, 0.4);
    this.say(-1);
    this.atomic = false;
    this.todo = 'work';
  }
  /* from another tool: a flash, and the next tool is on the arm, over its work, being read */
  *swap(key) {
    this.atomic = true;
    this.doing = key;
    yield* this.cut(() => this.place(key, true));
    if (this.want === key) this.want = undefined;
    this.emit('attached', { tool: key });
    this.say(3);
    yield* this.scan(key, 0.6);
    yield* wait(0.25);
    this.say(-1);
    this.atomic = false;
    this.todo = 'work';
  }
  /* back to the base alone */
  *toBase() {
    this.atomic = true;
    this.doing = null;
    yield* this.cut(() => this.place(null));
    if (this.want === null) this.want = undefined;
    this.atomic = false;
  }

  *iron() {
    const c = BENCH.cloth, ys = K.BENCH + 0.002 + 0.124, lanes = [0.05, -0.05], xa = c.x + 0.1, xb = c.x - 0.1;
    this.emit('step', { index: 0 });
    this.act('heat', 1);
    yield* wait(0.45);
    this.emit('step', { index: 1 });
    yield* this.moveL({ y: ys }, 0.45, out);
    this.pressing = true;
    yield* wait(0.15);
    this.emit('step', { index: 2 });
    for (let i = 0; i < lanes.length; i++) {
      if (i) yield* this.moveW(xa, lanes[i], ys, 0.55, soft);
      yield* this.moveW(xb, lanes[i], ys, 1.2, soft);
      yield* this.moveW(xa, lanes[i], ys, 1.2, soft);
    }
    this.pressing = false;
    this.act('heat', 0);
    yield* this.moveL({ y: ys + 0.1 }, 0.45);
    this.emit('step', { index: -1 });
  }

  *knife() {
    const m = this.melon, yEnd = BENCH.board.top + 0.0125, hi = BENCH.board.top + 2 * m.b + 0.06;
    this.emit('step', { index: 0 });
    this.act('speed', 60);
    yield* wait(0.4);
    for (let i = 0; i < m.cuts.length; i++) {
      if (i) yield* this.moveL(this.slice(i, hi), 0.4);
      this.emit('step', { index: 1 });
      yield* this.moveL({ y: m.top(i) + 0.0125 }, 0.35, out);
      yield* wait(0.12);
      this.emit('step', { index: 2 });
      yield* this.moveL({ y: yEnd }, 1.4, trap);
      this.bg.push(tween(0.8, (u) => m.drop(i, u), lin));
      yield* wait(0.12);
      yield* this.moveL({ y: hi }, 0.42);
    }
    this.act('speed', 0);
    this.emit('step', { index: -1 });
    yield* this.moveL({ y: hi + 0.03, r: this.slice(0, hi).r - 0.06 }, 0.45);
  }

  *driver() {
    const J = this.jobs.driver, L = 0.235, hover = J.top + J.proud + L + 0.05;
    for (let i = 0; i < J.xs.length; i++) {
      if (i) yield* this.moveW(J.xs[i], 0, hover, 0.45);
      this.emit('step', { index: 0 });
      yield* this.moveL({ y: J.top + J.proud + L + 0.0004 }, 0.36, out);
      yield* wait(0.12);
      this.emit('step', { index: 1 });
      this.act('turn', 100);
      yield* wait(0.18);
      this.emit('step', { index: 2 });
      yield* tween(0.85, (u) => { const o = J.proud * (1 - u); J.set(i, o, u * 15); this.setW(J.xs[i], 0, J.top + o + L + 0.0004); }, lin);
      this.act('turn', 0);
      yield* wait(0.1);
      yield* this.moveL({ y: hover }, 0.3);
    }
    this.emit('step', { index: -1 });
  }

  *torch() {
    this.emit('step', { index: 0 });
    yield* wait(0.3);
    this.emit('step', { index: 1 });
    yield* wait(0.3);
    this.emit('step', { index: 2 });
    this.act('light', 80);
    yield* wait(0.5);
    yield* this.moveL(this.lit(-JOB.x + 0.1), 1.5, soft);
    yield* this.moveL(this.lit(-JOB.x - 0.02), 1.0, soft);
    this.emit('step', { index: -1 });
  }

  *glue() {
    const J = this.jobs.glue, c = J.curve, y = J.top + 0.0064 + 0.2;
    this.emit('step', { index: 0 });
    this.act('heat', 1);
    yield* wait(0.7);
    this.emit('step', { index: 1 });
    yield* this.moveL({ y }, 0.4, out);
    yield* wait(0.12);
    this.emit('step', { index: 2 });
    this.act('feed', 50);
    yield* tween(3.3, (u) => { const p = c.getPointAt(u % 1); this.setW(p.x, p.z, y); J.draw(u); }, trap);
    this.act('feed', 0);
    yield* wait(0.12);
    yield* this.moveL({ y: y + 0.07 }, 0.4);
    this.emit('step', { index: -1 });
  }

  *work(key) {
    this.done = false;
    this.shot(key);
    yield* this.reach(key);
    this.emit('working', { tool: key });
    yield* this[key]();
    this.done = true;
    this.emit('done', { tool: key });
  }

  /* ---------- every frame ---------- */
  next() {
    if (this.want !== undefined && this.want !== this.held) {
      if (this.want === null) return this.toBase();
      return this.held ? this.swap(this.want) : this.attach(this.want);
    }
    if (this.want !== undefined) this.want = undefined;
    if (this.todo === 'work' && this.held) { this.todo = null; return this.work(this.held); }
    return null;
  }
  step(dt) {
    this.time += dt;
    const A = this.arm;
    if (!this.script && dt > 0) {
      const g = this.next();
      if (g) { g.next(); this.script = g; this.idle = 0; }
      else if (this.auto) {                                                   /* nobody has chosen yet: show the next thing */
        this.idle += dt;
        if (!this.held && this.idle > 3.4) this.pick(ORDER[0], false);
        else if (this.held && this.done && this.idle > 1.3) {
          const i = ORDER.indexOf(this.held);
          if (i === ORDER.length - 1) this.showBase(false); else this.pick(ORDER[i + 1], false);
        }
      }
    } else if (this.script && dt > 0) {
      const g = this.script;
      const hurry = this.atomic && this.want !== undefined && this.want !== this.doing ? 1.5 : 1;          /* someone is waiting */
      if (g.next(dt * PACE * hurry).done && this.script === g) this.script = null;
    }
    if (this.bg.length && dt > 0) this.bg = this.bg.filter((g) => { if (!g.live) { g.live = true; g.next(); } return !g.next(dt * PACE).done; });

    /* the base alone: it turns a little by itself, and follows a drag */
    if (!this.held && !this.script) {
      const u = this.turn;
      u.rest += dt;
      if (!u.held && u.rest > 2.2) u.sway += dt;
      const sway = this.reduce ? 0 : Math.min(1, Math.max(0, (u.rest - 2.2) / 1.2));
      Object.assign(A.pose, A.ik(SHOW.r, SHOW.y, SHOW.phi + 0.05 * sway * Math.sin(u.sway * 0.53)), { psi: SHOW.psi, roll: SHOW.roll + 0.34 * sway * Math.sin(u.sway * 0.7) });
      A.apply();
    }

    if (this.pressing) { const p = this.face(); this.cloth.press(p.x, p.z); }
    this.cloth.update(dt || 1);
    const k = Math.min(1, dt * 7), T = this.tools;
    const led = T.iron.userData.led.material, gled = T.glue.userData.led.material;
    led.emissiveIntensity += ((this.ctl.heat && this.held === 'iron' ? 3.2 : 0) - led.emissiveIntensity) * k;
    gled.emissiveIntensity += ((this.ctl.heat && this.held === 'glue' ? 3.2 : 0) - gled.emissiveIntensity) * k;
    const bl = T.knife.userData.blades, o = this.ctl.speed ? 0.0017 * Math.sin(this.time * 58) : 0;
    bl[0].position.z = o; bl[1].position.z = -o;
    if (this.ctl.turn) T.driver.userData.spin.rotation.z += dt * 26;
    const li = T.torch.userData.light;
    this.glow += ((this.ctl.light ? this.ctl.light / 100 : 0) - this.glow) * Math.min(1, dt * 5);
    li.lens.material.emissiveIntensity = this.glow * 7;
    li.spot.intensity = this.glow * 2.2;
    li.beam.visible = this.glow > 0.01;
    li.beam.material.opacity = this.glow * 0.22;
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.warm = (this.warm || 0) + ((this.hot === 'base' && !this.held ? 1 : 0) - (this.warm || 0)) * Math.min(1, dt * 8);          /* the ring answers the pointer */
    A.ring.material.emissiveIntensity = (this.held ? 2.3 : 1.5) + this.flash * 7 + this.warm * 2.2 + 0.25 * Math.sin(this.time * 2.2);
    A.halo.material.opacity = (this.held ? 0.5 : 0.4) + this.flash * 0.5 + this.warm * 0.25;

    if (!this.cam) this.cam = this.frame();
    this.aim(dt);
    let v2 = 0;
    for (const key of Object.keys(this.vel)) v2 += this.vel[key] * this.vel[key];
    this.calm = !this.script && !this.bg.length && !this.auto && !!this.held && v2 < 1e-6 && Math.abs(this.look.tx - this.look.x) + Math.abs(this.look.ty - this.look.y) < 0.004;
    const lamp = this.lights.lamp, bp = A.base.getWorldPosition(new THREE.Vector3());
    lamp.position.copy(this.camera.position).sub(bp).setLength(0.3).add(bp).setY(bp.y + 0.1);
    lamp.intensity += ((this.held || this.script ? 0.22 : 0.5) - lamp.intensity) * Math.min(1, dt * 4);
    this.label(dt);
  }

  /* the notes on the picture follow what they point at */
  label(dt) {
    const A = this.arm, W = this.W, cam = this.camera, v = new THREE.Vector3(), k = Math.min(1, (dt || 1) * 6);
    const px = (p) => { p.project(cam); return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * this.H]; };
    const side = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const alone = !this.held && !this.script, near = this.shotName === 'idle' || this.shotName === 'base' || this.shotName === 'pick';
    const mid = () => A.base.localToWorld(v.set(0, 0, K.TB * 0.5));
    const left = () => mid().addScaledVector(side, -0.0345);
    /* during a change the wrist is seen from the side, and each note touches its part's left edge.
       with the base alone its face is turned to the viewer: one note at the housing, one at the contacts, one at the plug */
    const where = [{
      arm: () => A.plug.localToWorld(v.set(0, 0, 0.044)),
      base: left,
      tool: () => A.mount.localToWorld(v.set(0, 0, 0.0098)).addScaledVector(side, -0.0295)
    }, {
      arm: () => A.plug.localToWorld(v.set(0, 0, 0.044)),
      base: () => {          /* the point of the rim that is up and to the right as the viewer sees it (down and to the right where the corner holds notes) */
        const m = A.base.matrixWorld, o = A.base.localToWorld(new THREE.Vector3(0, 0, K.TB)), q = px(o.clone()), up = this.tight ? -0.8 : 0.8;
        const ux = new THREE.Vector3().setFromMatrixColumn(m, 0), uy = new THREE.Vector3().setFromMatrixColumn(m, 1);
        const a = px(o.clone().addScaledVector(ux, 0.034)), b = px(o.clone().addScaledVector(uy, 0.034));
        const t = Math.atan2((b[0] - q[0]) * 0.6 - (b[1] - q[1]) * up, (a[0] - q[0]) * 0.6 - (a[1] - q[1]) * up);
        return v.copy(o).addScaledVector(ux, 0.0338 * Math.cos(t)).addScaledVector(uy, 0.0338 * Math.sin(t));
      },
      tool: () => A.mount.localToWorld(v.set(0, 0, -0.0026))
    }];
    const s = this.narrow ? 0.6 : 1, mode = alone ? 1 : 0;
    const facing = new THREE.Vector3().setFromMatrixColumn(A.base.matrixWorld, 2).dot(cam.position.clone().sub(mid())) > 0.02;
    /* where each note would sit; if one would run into the headline, they all go to the other side,
       and stay there until there is clear room again */
    let least = 1e9, most = -1e9;
    for (const t of this.tags) {
      let on = near && (alone || (t.key === 'base' ? this.stepText < 0 && this.shotName === 'pick' : this.atomic && this.stepText >= 0));
      if (alone && t.key === 'tool' && !facing) on = false;          /* the contacts are on the far side just now */
      if (t.mode === undefined) t.mode = mode;
      if (t.mode !== mode) { if (t.a < 0.03) t.mode = mode; else on = false; }          /* a note changes its place only while it is out of sight */
      t.a += ((on ? 1 : 0) - t.a) * k;
      t.el.style.opacity = t.a.toFixed(3);
      t.p = null;
      if (t.a < 0.01 || (this.tight && t.key !== 'base')) continue;          /* where room is short the two wiring notes sit in a corner (see the stylesheet) */
      if (!t.w) t.w = t.box.offsetWidth;
      t.p = px(where[t.mode][t.key]());
      if (t.mode) continue;
      const reach = Math.abs(TAGS[t.key][0]) * s + t.w;
      least = Math.min(least, t.p[0] - reach);
      most = Math.max(most, t.p[0] + reach);
    }
    if (this.flip) { if (least > this.edge + 56 || most > W - 6) this.flip = false; } else if (least < this.edge && most < W - 6) this.flip = true;
    /* the column beside the base: to its right, or to its left where the right has no room */
    const c = px(mid()), rad = Math.abs(px(mid().addScaledVector(side, 0.0345))[0] - c[0]);
    /* with the base alone: its name and what goes to the tool stand on the tool side, what comes from the arm under the wrist */
    const gap = rad * 0.3 + 22 * s;
    let wide = 0;
    for (const t of this.tags) if (t.p && t.mode && t.key !== 'arm') wide = Math.max(wide, t.w);
    const toLeft = c[0] + rad + gap + wide > W - 8;
    for (const t of this.tags) {
      if (!t.p) continue;
      const p = t.p, o = TAGS[t.key];
      let dx = (this.flip ? -o[0] : o[0]) * s, dy = o[1] * s, back = dx < 0;
      if (t.mode) {
        back = toLeft && t.key !== 'arm';
        if (t.key === 'arm') { dx = c[0] - rad * 0.9 - p[0]; dy = c[1] + rad * 1.36 + 34 * s - p[1]; }
        else { dx = c[0] + (toLeft ? -1 : 1) * (rad + gap) - p[0]; dy = c[1] + (t.key === 'base' ? (this.tight ? 1 : -1) * (rad * 0.62 + 18) : 5) - p[1]; }
      }
      t.el.style.transform = 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px)';
      t.line.style.width = Math.hypot(dx, dy).toFixed(1) + 'px';
      t.line.style.transform = 'rotate(' + Math.atan2(dy, dx).toFixed(4) + 'rad)';
      t.box.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) translate(' + (back ? '-100%' : '0') + ',-50%)';
    }
    if (this.stepEl) {
      this.stepA += ((this.stepText >= 0 ? 1 : 0) - this.stepA) * k;
      this.stepEl.style.opacity = this.stepA.toFixed(3);
      if (this.stepA > 0.01) {
        const p = px(left()), flip = this.flip;
        if (flip) p[0] = px(mid().addScaledVector(side, 0.0345))[0];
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
    return { held: this.held, want: this.want === undefined ? 'none' : this.want, busy: !!this.script, done: this.done, shot: this.shotName, inspect: this.inspect, psi: +this.arm.pose.psi.toFixed(3), r: +f.r.toFixed(3), y: +f.y.toFixed(3), t: +this.time.toFixed(2) };
  }
}

export function start(root) {
  const s = new Stage(root);
  window.XLStage = s;
  return s;
}
