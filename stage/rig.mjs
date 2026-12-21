/* Everything that stands on the home stage: materials, light, the arm, the tool rack, the bench,
   and what each tool works on (cloth, melon, screws, a tray of parts, a plate to glue). Metres, y up.
   The arm works in one vertical plane that turns about its base. */
import * as THREE from '../vendor/three/three.module.min.mjs';
import { lathe, can, buildIron, buildKnife, buildDriver, buildTorch, buildGlue, buildBase, buildModule } from './geo.mjs';

export const K = { S: 0.36, L1: 0.44, L2: 0.40, LW: 0.10, TB: 0.0315, DECK: 0.30, CARX: 0.82, RP: 0.15, RD: 0.292, BENCH: 0.30 };
K.D = K.LW + K.TB;                    /* wrist joint to the face a tool mounts on */
K.PICK = K.CARX - K.RP;               /* where the rack presents a tool to the arm */
K.REST = { iron: 0.130, knife: 0.2055, driver: 0.185, torch: 0.1525, glue: 0.158, yours: 0.112 };   /* height of a resting tool's mount face above the deck */

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const latheY = (p, seg) => { const g = lathe(p, seg); g.rotateX(-Math.PI / 2); return g; };
const latheX = (p, seg) => { const g = lathe(p, seg); g.rotateY(Math.PI / 2); return g; };
function part(geo, mat, opt = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opt.cast !== false;
  m.receiveShadow = opt.receive !== false;
  if (opt.pos) m.position.set(opt.pos[0], opt.pos[1], opt.pos[2]);
  return m;
}
function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let glow = null;
function glowTexture() {
  if (glow || typeof document === 'undefined') return glow;
  glow = texture(128, 128, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.25, 'rgba(255,255,255,0.32)'); g.addColorStop(0.6, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
  });
  return glow;
}

export function materials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xe4e8ee, roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.32 }),
    graphite: std({ color: 0x1c212a, roughness: 0.5, metalness: 0.3 }),
    anodized: std({ color: 0x343d4d, roughness: 0.3, metalness: 0.86 }),
    module: std({ color: 0x6a7486, roughness: 0.34, metalness: 0.85 }),
    gold: std({ color: 0xe6b65a, roughness: 0.28, metalness: 1 }),
    steel: std({ color: 0xdde2e8, roughness: 0.3, metalness: 0.95 }),
    alu: std({ color: 0xa9b1bd, roughness: 0.32, metalness: 1 }),
    ramp: std({ color: 0x939ca9, roughness: 0.5, metalness: 0.78 }),
    index: std({ color: 0xf3e6c8, roughness: 0.5, emissive: 0xf0c878, emissiveIntensity: 0.4 }),          /* the index marks: filled engraving, readable from any side */
    shell: new THREE.MeshPhysicalMaterial({ color: 0xdfe4ea, roughness: 0.36, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    led: std({ color: 0x33221a, roughness: 0.4, emissive: 0xff8a2a, emissiveIntensity: 0 }),
    lens: std({ color: 0x1a202b, roughness: 0.18, emissive: 0xe6efff, emissiveIntensity: 0 }),
    bead: std({ color: 0xfff3d6, roughness: 0.3, emissive: 0xffb45a, emissiveIntensity: 0.5 }),
    signal: std({ color: 0x0c1f44, roughness: 0.4, emissive: 0x3d86ff, emissiveIntensity: 1.4 }),
    deck: std({ color: 0x151c29, roughness: 0.46, metalness: 0.7, envMapIntensity: 0.7 }),
    slate: std({ color: 0x1a2231, roughness: 0.66, metalness: 0.15 }),
    rubber: std({ color: 0x0d1016, roughness: 0.86 }),
    fabric: std({ color: 0x8aa3cf, roughness: 0.95, side: THREE.DoubleSide }),
    wood: std({ color: 0xc79f70, roughness: 0.6 }),
    floor: new THREE.MeshLambertMaterial({ color: 0x0f182c }),
    cable: std({ color: 0x2c3954, roughness: 0.55 })
  };
}

/* light to reflect: three soft panels in a dark room */
export function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x01030a);
  const panel = (w, h, color, k, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(look[0], look[1], look[2]);
    s.add(m);
  };
  panel(4.2, 2.6, 0xffffff, 10, [1.4, 4.4, 2.6], [0, 0.4, 0]);
  panel(1.4, 5.0, 0x9cbcff, 6, [-4.6, 1.8, 1.2], [0, 0.5, 0]);
  panel(6.0, 1.1, 0xcfe0ff, 7, [0.4, 2.4, -4.6], [0, 0.6, 0]);
  panel(9, 9, 0x0c1832, 1, [0, -1.6, 0], [0, 0, 0]);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.035).texture;
  pm.dispose();
  s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return tex;
}

export function lights(scene) {
  const key = new THREE.DirectionalLight(0xffffff, 2.9);
  key.position.set(1.7, 3.3, 2.5);
  key.target.position.set(0, 0.3, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const c = key.shadow.camera;
  c.left = -1.7; c.right = 1.7; c.top = 1.5; c.bottom = -1.1; c.near = 0.5; c.far = 9;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight(0x8fb4ff, 2.0);
  rim.position.set(-2.2, 1.7, -2.6);
  const hemi = new THREE.HemisphereLight(0x6f8fdc, 0x03050a, 0.22);
  const pool = new THREE.SpotLight(0xbfd0ff, 30, 9, 0.36, 1, 1.6);
  pool.position.set(0.1, 4.2, 0.9);
  pool.target.position.set(0.1, 0, 0);
  const lamp = new THREE.PointLight(0xdfe8ff, 0.22, 0.75, 2);          /* a small light that stays with the base */
  scene.add(key, key.target, rim, hemi, pool, pool.target, lamp);
  return { key, rim, hemi, pool, lamp };
}

export function floor(M) {
  const f = part(new THREE.CircleGeometry(9, 72), M.floor, { cast: false });
  f.rotation.x = -Math.PI / 2;
  return f;
}

/* ---------- the arm ---------- */
export class Arm {
  constructor(M) {
    const g = this.root = new THREE.Group();
    const { S, L1, L2, LW, TB } = K;
    const ringY = (r, y, t, mat) => { const m = part(new THREE.TorusGeometry(r, t, 10, 72), mat, { pos: [0, y, 0], cast: false }); m.rotation.x = Math.PI / 2; return m; };
    const cylZ = (r, z0, z1, f = 0.005) => lathe(can(r, z0, z1, f, 5), 56);
    const cap = (r, z, dir) => {                         /* the dark cover on the end of a joint */
      const c = new THREE.Group();
      c.add(part(cylZ(r, 0, 0.007, 0.0028), M.graphite, { cast: false }));
      c.add(part(new THREE.TorusGeometry(r * 0.62, 0.0012, 8, 48), M.alu, { pos: [0, 0, 0.0072], cast: false }));
      c.position.z = z;
      if (dir < 0) c.rotation.y = Math.PI;
      return c;
    };
    const tube = (x0, x1, r0, r1) => latheX([[0, x0], [r0 * 0.9, x0], [r0, x0 + 0.006], [r1, x1 - 0.006], [r1 * 0.9, x1], [0, x1]], 44);

    /* foot: stays put */
    g.add(part(latheY([[0, 0], [0.099, 0], [0.099, 0.010], [0.096, 0.014], [0.082, 0.024], [0.076, 0.030], [0.076, 0.158], [0.072, 0.164], [0, 0.164]], 64), M.paint));
    g.add(ringY(0.0905, 0.0185, 0.0016, M.signal));
    g.add(part(latheY(can(0.069, 0.162, 0.172, 0.002), 48), M.graphite, { cast: false }));

    /* everything above turns about the vertical */
    const yaw = this.yaw = new THREE.Group();
    g.add(yaw);
    yaw.add(part(latheY(can(0.076, 0.170, 0.318, 0.012), 64), M.paint));
    const sh = new THREE.Group();
    sh.position.y = S;
    yaw.add(sh);
    sh.add(part(cylZ(0.070, -0.070, 0.038, 0.008), M.paint));
    sh.add(cap(0.056, -0.070, -1));
    sh.add(part(cylZ(0.060, 0.034, 0.044, 0.001), M.graphite, { cast: false }));

    const up = this.up = new THREE.Group();
    sh.add(up);
    const zu = 0.081;
    up.add(part(cylZ(0.066, 0.042, 0.120, 0.008), M.paint));
    up.add(cap(0.052, 0.120, 1));
    up.add(part(tube(0.02, L1 - 0.02, 0.047, 0.043), M.paint, { pos: [0, 0, zu] }));
    up.add(part(cylZ(0.058, 0.042, 0.120, 0.008), M.paint, { pos: [L1, 0, 0] }));
    const c2 = cap(0.045, 0.120, 1); c2.position.x = L1; up.add(c2);
    up.add(part(cylZ(0.050, 0.034, 0.044, 0.001), M.graphite, { pos: [L1, 0, 0], cast: false }));

    const fore = this.fore = new THREE.Group();
    fore.position.x = L1;
    up.add(fore);
    fore.add(part(cylZ(0.056, -0.042, 0.036, 0.008), M.paint));
    fore.add(cap(0.044, -0.042, -1));
    fore.add(part(tube(0.02, L2 - 0.015, 0.039, 0.034), M.paint));
    fore.add(part(cylZ(0.042, -0.041, 0.041, 0.007), M.paint, { pos: [L2, 0, 0] }));
    const c3 = cap(0.032, 0.041, 1); c3.position.x = L2; fore.add(c3);
    const c4 = cap(0.032, -0.041, -1); c4.position.x = L2; fore.add(c4);

    const wrist = this.wrist = new THREE.Group();
    wrist.position.x = L2;
    fore.add(wrist);
    wrist.add(part(latheX(can(0.031, 0.0, 0.016, 0.001), 40), M.graphite, { cast: false }));
    const roll = this.roll = new THREE.Group();
    wrist.add(roll);
    roll.add(part(latheX([[0, 0.012], [0.036, 0.012], [0.0375, 0.016], [0.0375, LW - 0.016], [0.035, LW - 0.0125], [0, LW - 0.0125]], 48), M.paint));
    roll.add(part(latheX(can(0.0300, LW - 0.013, LW - 0.008, 0.0006), 40), M.graphite, { cast: false }));
    roll.add(part(latheX(can(0.0315, LW - 0.008, LW, 0.0012), 56), M.alu));

    /* the base on the flange: its axis along the last link, its two side ports turned to the front */
    const seat = new THREE.Group();
    seat.position.x = LW;
    seat.rotation.y = Math.PI / 2;
    roll.add(seat);
    const base = this.base = buildBase(M);
    base.rotation.z = Math.PI / 2;
    seat.add(base);
    this.ring = base.getObjectByName('ring');
    this.ring.material = M.signal.clone();
    const mount = this.mount = new THREE.Group();      /* a tool's own frame, once it is locked on */
    mount.position.z = TB;
    seat.add(mount);

    /* the cable from the arm's tool connector to a side port */
    const ax = LW - 0.046, dir = [-Math.sin(0.42), Math.cos(0.42)];           /* (y, z) of the port the cable uses */
    const turn = -Math.atan2(dir[0], dir[1]);
    const boss = part(lathe(can(0.0052, 0.035, 0.043, 0.0008), 18), M.graphite, { cast: false });
    boss.position.x = ax;
    boss.rotation.x = turn;
    roll.add(boss);
    const P = (x, k) => V3(x, dir[0] * k, dir[1] * k);
    const px = LW + 0.0224;
    const curve = new THREE.CatmullRomCurve3([P(ax, 0.042), P(ax + 0.004, 0.051), P(ax + 0.022, 0.0575), P(px - 0.02, 0.0585), P(px - 0.004, 0.054), P(px, 0.046), P(px, 0.041)], false, 'centripetal');
    roll.add(part(new THREE.TubeGeometry(curve, 48, 0.0021, 10, false), M.cable, { cast: false }));
    const plug = part(lathe(can(0.0043, 0.0355, 0.044, 0.0007), 16), M.graphite, { cast: false });
    plug.position.x = px;
    plug.rotation.x = turn;
    roll.add(plug);
    this.plug = plug;
    /* a soft light around the base's ring, so the eye finds it */
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x4d8dff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(0.2);
    halo.position.set(LW + 0.0125, 0, 0);
    roll.add(halo);
    this.halo = halo;
    /* the base can be clicked */
    roll.add(hit([0.046, 0.082, 0.082], [LW + 0.014, 0, 0], 'base'));

    this.pose = { psi: 0, a1: 1.2, a2: -0.4, a3: -Math.PI / 2, roll: 0 };
    this.apply();
  }
  apply() {
    const p = this.pose;
    this.yaw.rotation.y = p.psi;
    this.up.rotation.z = p.a1;
    this.fore.rotation.z = p.a2 - p.a1;
    this.wrist.rotation.z = p.a3 - p.a2;
    this.roll.rotation.x = p.roll;
  }
  /* where the tool face is: distance from the base axis, height, and which way the tool points */
  fk(p = this.pose) {
    const r = K.L1 * Math.cos(p.a1) + K.L2 * Math.cos(p.a2) + K.D * Math.cos(p.a3);
    const y = K.S + K.L1 * Math.sin(p.a1) + K.L2 * Math.sin(p.a2) + K.D * Math.sin(p.a3);
    return { r, y, phi: p.a3 };
  }
  ik(r, y, phi) {
    const wx = r - K.D * Math.cos(phi), wy = y - K.D * Math.sin(phi) - K.S;
    const d = Math.min(K.L1 + K.L2 - 0.004, Math.max(0.08, Math.hypot(wx, wy)));
    const t = Math.atan2(wy, wx);
    const a1 = t + Math.acos((K.L1 * K.L1 + d * d - K.L2 * K.L2) / (2 * K.L1 * d));          /* elbow up */
    const ex = K.L1 * Math.cos(a1), ey = K.L1 * Math.sin(a1);
    const k = d / Math.max(1e-6, Math.hypot(wx, wy));
    return { a1, a2: Math.atan2(wy * k - ey, wx * k - ex), a3: phi };
  }
}

/* ---------- the rack: a turntable with six places ---------- */
export class Rack {
  constructor(M) {
    const g = this.root = new THREE.Group();
    g.position.x = K.CARX;
    const { DECK, RP, RD } = K;
    g.add(part(latheY([[0, 0], [0.14, 0], [0.14, 0.010], [0.132, 0.016], [0.084, 0.028], [0.07, 0.040], [0.066, 0.236], [0.094, 0.258], [0.094, 0.268], [0, 0.268]], 56), M.slate));
    g.add(part(latheY(can(0.086, 0.266, 0.274, 0.001), 48), M.graphite, { cast: false }));
    const deck = this.deck = new THREE.Group();
    g.add(deck);

    const sixth = Math.PI / 3;
    this.angles = { iron: 0, driver: sixth, yours: 2 * sixth, glue: 3 * sixth, knife: 4 * sixth, torch: 5 * sixth };
    /* the plate: a disc with a slot at each place, open at the rim */
    const w = 0.0095, rin = RP - 0.017, s = new THREE.Shape(), N = 6;
    const gam = Math.asin(w / RD);
    for (let k = 0; k < N; k++) {
      const b = Math.PI + k * 2 * Math.PI / N, nb = Math.PI + (k + 1) * 2 * Math.PI / N;
      const ux = Math.cos(b), uy = Math.sin(b), tx = -uy, ty = ux;
      const out = (r, side) => [ux * r + tx * w * side, uy * r + ty * w * side];
      const p0 = out(Math.sqrt(RD * RD - w * w), -1), p1 = out(rin, -1), p2 = out(rin, 1), p3 = out(Math.sqrt(RD * RD - w * w), 1);
      if (k === 0) s.moveTo(p0[0], p0[1]); else s.lineTo(p0[0], p0[1]);
      s.lineTo(p1[0], p1[1]);
      s.absarc(ux * rin, uy * rin, w, b - Math.PI / 2, b + Math.PI / 2, true);
      s.lineTo(p3[0], p3[1]);
      s.absarc(0, 0, RD, b + gam, nb - gam, false);
    }
    const plate = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 40 });
    plate.rotateX(-Math.PI / 2);
    plate.translate(0, DECK - 0.024, 0);
    deck.add(part(plate, M.deck));
    const glow = part(new THREE.TorusGeometry(RD - 0.012, 0.0011, 8, 120), M.signal.clone(), { pos: [0, DECK + 0.0004, 0], cast: false });
    glow.rotation.x = Math.PI / 2;
    glow.material.emissiveIntensity = 0.55;
    deck.add(glow);
    deck.add(part(latheY(can(0.030, DECK - 0.001, DECK + 0.0035, 0.0012), 40), M.alu, { cast: false }));

    /* a frame at each place: x points to the hub, y up */
    this.place = {};
    for (const key of Object.keys(this.angles)) {
      const arm = new THREE.Group();
      arm.rotation.y = this.angles[key];
      const h = new THREE.Group();
      h.position.set(-RP, DECK, 0);
      arm.add(h);
      deck.add(arm);
      this.place[key] = h;
    }
    /* the iron stands on a mat */
    const mat = new THREE.Shape(), mw = 0.062, ml = 0.127, mr = 0.02;
    mat.moveTo(-ml + mr, -mw); mat.lineTo(ml - mr, -mw); mat.absarc(ml - mr, -mw + mr, mr, -Math.PI / 2, 0, false);
    mat.lineTo(ml, mw - mr); mat.absarc(ml - mr, mw - mr, mr, 0, Math.PI / 2, false);
    mat.lineTo(-ml + mr, mw); mat.absarc(-ml + mr, mw - mr, mr, Math.PI / 2, Math.PI, false);
    mat.lineTo(-ml, -mw + mr); mat.absarc(-ml + mr, -mw + mr, mr, Math.PI, 1.5 * Math.PI, false);
    const pad = new THREE.ExtrudeGeometry(mat, { depth: 0.0046, bevelEnabled: true, bevelThickness: 0.0007, bevelSize: 0.0007, bevelSegments: 1, curveSegments: 8 });
    pad.rotateX(-Math.PI / 2);
    this.place.iron.add(part(pad, M.rubber, { pos: [0, 0.0007, 0] }));

    this.turn = 0;
  }
  set turn(a) { this.deck.rotation.y = a; }
  get turn() { return this.deck.rotation.y; }
  /* the turn that brings a place in front of the arm, by the shorter way round */
  turnFor(key) {
    let d = (-this.angles[key] - this.turn) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    return this.turn + d;
  }
}

/* how a tool stands in its place: mount face up, its long side toward the hub */
const STAND = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(1, 0, 0), V3(0, -1, 0)));
export function rest(tool, key, place) {
  place.add(tool);
  tool.position.set(0, K.REST[key], 0);
  tool.quaternion.copy(STAND);
  tool.scale.setScalar(1);
}

/* the tool's shape as the points its description carries, drawn on the tool itself */
function cloud(key) {
  const src = (typeof window !== 'undefined' && window.XL_SHAPES || {})[key];
  if (!src) return null;
  const bytes = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const p = new Int16Array(bytes(src.p).buffer), m = new Int8Array(bytes(src.m).buffer), pos = new Float32Array(src.n * 3);
  for (let i = 0; i < src.n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p[i * 3 + k] * 1e-4 + m[i * 4 + k] / 127 * 0.0009;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9cc2ff, size: 0.0034, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  pts.visible = false;
  pts.userData.n = src.n;
  return pts;
}
/* something to click: a box around the tool that does not draw */
function hit(size, centre, key) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  m.position.set(centre[0], centre[1], centre[2]);
  m.userData.pick = key;
  return m;
}

export function buildTools(M) {
  const iron = buildIron(M);
  const led = iron.getObjectByName('led');
  led.material = M.led.clone();
  const knife = buildKnife(M);
  /* a tool that is not described yet: the module every tool carries, on a box that stands for the tool */
  const yours = new THREE.Group();
  yours.name = 'yours';
  yours.add(buildModule(M));
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.074, 0.074, 0.088)), new THREE.LineDashedMaterial({ color: 0x9cc2ff, dashSize: 0.007, gapSize: 0.005 }));
  box.computeLineDistances();
  box.position.z = 0.0195 + 0.047;
  yours.add(box);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.074, 0.088), new THREE.MeshBasicMaterial({ color: 0x5f97ff, transparent: true, opacity: 0.09, depthWrite: false }));
  glass.position.z = box.position.z;
  yours.add(glass);
  const driver = buildDriver(M), torch = buildTorch(M), glue = buildGlue(M);
  const out = { iron, knife, driver, torch, glue, yours };
  iron.add(hit([0.11, 0.25, 0.14], [0, 0, 0.066], 'iron'));
  knife.add(hit([0.075, 0.075, 0.45], [0, 0, 0.22], 'knife'));
  driver.add(hit([0.07, 0.07, 0.24], [0, 0, 0.118], 'driver'));
  torch.add(hit([0.075, 0.075, 0.16], [0, 0, 0.078], 'torch'));
  glue.add(hit([0.07, 0.07, 0.205], [0, 0, 0.1], 'glue'));
  yours.add(hit([0.09, 0.09, 0.12], [0, 0, 0.056], 'yours'));
  for (const key of ['iron', 'knife', 'driver', 'torch', 'glue']) {
    const c = cloud(key);
    if (c) { out[key].add(c); out[key].userData.cloud = c; }
  }
  iron.userData.led = led;
  knife.userData.blades = [knife.getObjectByName('bladeA'), knife.getObjectByName('bladeB')];
  driver.userData.spin = driver.getObjectByName('spin');
  const gled = glue.getObjectByName('led');
  gled.material = M.led.clone();
  glue.userData.led = gled;
  /* the work light: its lens, the light it throws and the beam you can see */
  const lens = torch.getObjectByName('lens');
  lens.material = M.lens.clone();
  const spot = new THREE.SpotLight(0xe9f1ff, 0, 1.4, 0.34, 0.55, 2);
  spot.position.set(0, 0, 0.15);
  spot.target.position.set(0, 0, 0.7);
  torch.add(spot, spot.target);
  const cg = new THREE.ConeGeometry(0.1, 0.3, 48, 1, true);
  cg.translate(0, -0.15, 0);
  cg.rotateX(-Math.PI / 2);
  const cc = new Float32Array(cg.attributes.position.count * 3);
  for (let i = 0; i < cg.attributes.position.count; i++) { const v = Math.pow(Math.max(0, 1 - cg.attributes.position.getZ(i) / 0.3), 1.5); cc[i * 3] = v; cc[i * 3 + 1] = v; cc[i * 3 + 2] = v; }
  cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  const beam = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xbcd3ff, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.z = 0.1515;
  beam.visible = false;
  torch.add(beam);
  torch.userData.light = { lens, spot, beam };
  return out;
}

/* ---------- the bench ---------- */
export const BENCH = { x0: -1.06, x1: -0.19, zh: 0.27, cloth: { x: -0.43, z: 0, w: 0.46, d: 0.225 }, board: { x: -0.886, z: 0.03, w: 0.268, d: 0.42, t: 0.045 }, melon: { x: -0.845, z: -0.08 } };
BENCH.board.top = K.BENCH + BENCH.board.t;

/* a flat piece with rounded corners, standing on y = 0 */
function slab(sx, sy, sz, r) {
  const s = new THREE.Shape(), a = sx / 2, b = sz / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false);
  s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
  s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, 1.5 * Math.PI, false);
  const e = new THREE.ExtrudeGeometry(s, { depth: sy - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 8 });
  e.rotateX(-Math.PI / 2);
  e.translate(0, 0.002, 0);
  return e;
}

export function buildBench(M) {
  const g = new THREE.Group();
  const w = BENCH.x1 - BENCH.x0, cx = (BENCH.x0 + BENCH.x1) / 2;
  g.add(part(slab(w, 0.032, BENCH.zh * 2, 0.02), M.deck, { pos: [cx, K.BENCH - 0.032, 0] }));
  for (const x of [BENCH.x0 + 0.07, BENCH.x1 - 0.07]) g.add(part(slab(0.036, K.BENCH - 0.034, BENCH.zh * 2 - 0.1, 0.012), M.slate, { pos: [x, 0, 0] }));
  g.add(part(slab(w - 0.17, 0.03, 0.05, 0.01), M.slate, { pos: [cx, 0.1, 0] }));
  return g;
}

/* ---------- what lies on the bench for each tool's job ---------- */
export const JOB = { x: -0.5 };                    /* where the screws, the parts tray and the glue plate sit */
export function buildJobs(M) {
  const Y = K.BENCH, out = {};
  /* the knife: a board for the melon */
  const b = BENCH.board;
  out.board = part(slab(b.w, b.t, b.d, 0.022), M.wood, { pos: [b.x, Y, b.z] });

  /* the screwdriver: a block of wood with three screws standing proud */
  const dg = new THREE.Group(), top = Y + 0.05;
  dg.add(part(slab(0.24, 0.05, 0.11, 0.008), M.wood, { pos: [JOB.x, Y, 0] }));
  const head = latheY([[0, -0.0042], [0.0019, -0.0042], [0.0054, -0.0007], [0.0054, 0], [0, 0]], 24);
  const shank = latheY(can(0.0019, -0.03, -0.004, 0.0004, 2), 12);
  const screws = [-0.07, 0, 0.07].map((dx) => {
    const sc = new THREE.Group();
    sc.add(part(head, M.steel, { cast: false }), part(shank, M.steel, { cast: false }));
    for (const r of [0, Math.PI / 2]) { const slot = part(new THREE.BoxGeometry(0.0078, 0.0007, 0.0013), M.graphite, { pos: [0, 0.00012, 0], cast: false }); slot.rotation.y = r; sc.add(slot); }
    sc.position.set(JOB.x + dx, top, 0);
    dg.add(sc);
    return sc;
  });
  out.driver = {
    group: dg, top, proud: 0.009, xs: screws.map((sc) => sc.position.x),
    /* how far screw i still stands out, and how far it has turned */
    set(i, out_, turn) { screws[i].position.y = top + out_; screws[i].rotation.y = -turn; },
    reset() { screws.forEach((sc, i) => this.set(i, this.proud, 0)); }
  };
  out.driver.reset();

  /* the work light: a tray of small parts */
  const tg = new THREE.Group(), tt = Y + 0.014;
  tg.add(part(slab(0.32, 0.014, 0.18, 0.014), M.slate, { pos: [JOB.x, Y, 0] }));
  const gear = (r, n, t) => {
    const sh = new THREE.Shape(), rr = r * 0.8;
    for (let k = 0; k < n; k++) {
      const a = k / n * 2 * Math.PI, d = 2 * Math.PI / n;
      const P = (rad, ang) => [Math.cos(ang) * rad, Math.sin(ang) * rad];
      const q = [P(rr, a), P(r, a + d * 0.18), P(r, a + d * 0.42), P(rr, a + d * 0.6)];
      if (k === 0) sh.moveTo(q[0][0], q[0][1]); else sh.lineTo(q[0][0], q[0][1]);
      for (let j = 1; j < 4; j++) sh.lineTo(q[j][0], q[j][1]);
    }
    sh.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, r * 0.26, 0, 2 * Math.PI, true);
    sh.holes.push(hole);
    const e = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 1, curveSegments: 10 });
    e.rotateX(-Math.PI / 2);
    return e;
  };
  const ring = (ro, ri, h) => latheY([[ri, 0], [ro - 0.001, 0], [ro, 0.001], [ro, h - 0.001], [ro - 0.001, h], [ri, h], [ri, 0]], 40);
  const nut = () => { const n = latheY([[0.0045, 0], [0.0095, 0], [0.0095, 0.0075], [0.0045, 0.0075], [0.0045, 0]], 6).toNonIndexed(); n.computeVertexNormals(); return n; };
  tg.add(part(gear(0.026, 14, 0.008), M.steel, { pos: [JOB.x - 0.085, tt + 0.0006, 0.022] }));
  tg.add(part(gear(0.017, 10, 0.007), M.gold, { pos: [JOB.x - 0.03, tt + 0.0006, -0.036] }));
  tg.add(part(ring(0.019, 0.011, 0.011), M.alu, { pos: [JOB.x + 0.035, tt, 0.03] }));
  tg.add(part(ring(0.0125, 0.0105, 0.0112), M.steel, { pos: [JOB.x + 0.035, tt, 0.03], cast: false }));
  tg.add(part(nut(), M.steel, { pos: [JOB.x + 0.095, tt, -0.03] }));
  tg.add(part(nut(), M.gold, { pos: [JOB.x - 0.11, tt, -0.05] }));
  tg.add(part(gear(0.012, 8, 0.006), M.steel, { pos: [JOB.x + 0.105, tt + 0.0006, 0.05] }));
  out.torch = { group: tg, top: tt };

  /* the glue gun: a cover plate, and the line of glue laid round its edge */
  const gg = new THREE.Group(), gt = Y + 0.018;
  gg.add(part(slab(0.32, 0.012, 0.19, 0.016), M.slate, { pos: [JOB.x, Y, 0] }));
  gg.add(part(slab(0.27, 0.006, 0.145, 0.03), M.module, { pos: [JOB.x, Y + 0.012, 0] }));
  const hw = 0.112, hd = 0.05, cr = 0.022, pts = [];
  const corner = (cx, cz, a0) => { for (let k = 0; k <= 6; k++) { const a = a0 + k / 6 * Math.PI / 2; pts.push(V3(JOB.x + cx + Math.cos(a) * cr, gt + 0.0016, cz + Math.sin(a) * cr)); } };
  corner(hw - cr, hd - cr, 0); corner(-hw + cr, hd - cr, Math.PI / 2); corner(-hw + cr, -hd + cr, Math.PI); corner(hw - cr, -hd + cr, 1.5 * Math.PI);
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2);
  const SEG = 260, RAD = 8;
  const bead = part(new THREE.TubeGeometry(curve, SEG, 0.0027, RAD, true), M.bead, { cast: false });
  gg.add(bead);
  out.glue = {
    group: gg, top: gt, curve,
    /* the line is laid as far as u, 0..1 round the plate */
    draw(u) { bead.geometry.setDrawRange(0, Math.floor(Math.max(0, Math.min(1, u)) * SEG) * RAD * 6); },
    reset() { this.draw(0); }
  };
  out.glue.reset();
  return out;
}

/* ---------- the cloth: creased until the sole has passed over it ---------- */
export class Cloth {
  constructor(M) {
    const c = BENCH.cloth, nx = 84, nz = 46;
    const g = new THREE.PlaneGeometry(c.w, c.d, nx, nz);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, n = p.count;
    this.h = new Float32Array(n);
    this.f = new Float32Array(n);
    this.goal = new Float32Array(n);
    /* creases: ridges of a few layers of noise, pushed around so none runs straight */
    const hash = (i, j) => { const t = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return t - Math.floor(t); };
    const lerp = (a0, b0, t) => a0 + (b0 - a0) * t;
    const noise = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a0 = u * u * (3 - 2 * u), b0 = v * v * (3 - 2 * v);
      return lerp(lerp(hash(i, j), hash(i + 1, j), a0), lerp(hash(i, j + 1), hash(i + 1, j + 1), a0), b0);
    };
    const fbm = (x, y) => 0.55 * noise(x, y) + 0.3 * noise(x * 2.1 + 5.2, y * 2.1 + 1.3) + 0.15 * noise(x * 4.3 + 9.1, y * 4.3 + 7.7);
    const crease = (t) => { const r = 1 - Math.abs(2 * t - 1); return r * r * r; };
    for (let i = 0; i < n; i++) {
      let x = p.getX(i), z = p.getZ(i);
      const ex = 1 - Math.abs(x) / (c.w / 2), ez = 1 - Math.abs(z) / (c.d / 2), edge = Math.min(1, Math.min(ex, ez) * 6);
      /* an edge that is not ruler straight */
      if (ex < 0.012) x += Math.sign(x) * 0.004 * Math.sin(z * 37 + 1.1);
      if (ez < 0.02) z += Math.sign(z) * 0.0045 * Math.sin(x * 29 + 0.4);
      p.setX(i, x); p.setZ(i, z);
      const wx = x + 0.035 * (fbm(x * 8 + 3, z * 8 + 1) - 0.5), wz = z + 0.035 * (fbm(x * 8 + 7, z * 8 + 4) - 0.5);
      const a0 = crease(fbm(wx * 11 + 2, wz * 21 + 6)), b0 = crease(fbm(wx * 23 + 11, wz * 9 + 5));
      this.h[i] = (0.013 * (0.75 * a0 + 0.55 * b0) + 0.004 * fbm(x * 7 + 1, z * 7 + 9)) * (0.3 + 0.7 * edge) + 0.0006;
    }
    this.geo = g;
    this.mesh = part(g, M.fabric, { cast: false });
    this.mesh.position.set(c.x, K.BENCH + 0.0012, c.z);
    this.dirty = true;
    this.update(1);
  }
  reset() { this.goal.fill(0); this.f.fill(0); this.dirty = true; }
  /* the sole is flat on the cloth at (x, z), its long side along x */
  press(x, z) {
    const p = this.geo.attributes.position, lx = x - this.mesh.position.x, lz = z - this.mesh.position.z;
    for (let i = 0; i < p.count; i++) {
      const u = Math.abs(p.getX(i) - lx), v = Math.abs(p.getZ(i) - lz);
      if (u > 0.126 || v > 0.058) continue;
      const k = Math.min(1, (0.058 - v) / 0.008) * Math.min(1, (0.126 - u) / 0.01);
      if (k > this.goal[i]) { this.goal[i] = k; this.dirty = true; }
    }
  }
  update(dt) {
    if (!this.dirty) return;
    const p = this.geo.attributes.position;
    let moving = false;
    for (let i = 0; i < p.count; i++) {
      const d = this.goal[i] - this.f[i];
      if (d > 0.002) { this.f[i] += d * Math.min(1, dt * 14); moving = true; } else this.f[i] = this.goal[i];
      p.setY(i, this.h[i] * (1 - 0.95 * this.f[i]));
    }
    p.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.dirty = moving;
  }
}

/* ---------- the melon: whole until the knife has been through it ---------- */
export class Melon {
  constructor(M) {
    const a = this.a = 0.098, b = this.b = 0.064;
    const g = this.root = new THREE.Group();
    const bd = BENCH.board;
    g.position.set(BENCH.melon.x, bd.top + b - 0.0015, BENCH.melon.z);
    const rindTex = texture(512, 128, (c, w, h) => {
      c.fillStyle = '#1d4f29'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 11; k++) {
        const x0 = (k + 0.5) * w / 11;
        c.beginPath();
        for (let y = 0; y <= h; y += 4) { const x = x0 + Math.sin(y * 0.19 + k * 2.1) * 7 + Math.sin(y * 0.53 + k) * 3 - 11; if (y) c.lineTo(x, y); else c.moveTo(x, y); }
        for (let y = h; y >= 0; y -= 4) c.lineTo(x0 + Math.sin(y * 0.23 + k * 1.3) * 6 + Math.sin(y * 0.61 + k * 3) * 3 + 11, y);
        c.closePath();
        c.fillStyle = '#4e8a3c'; c.fill();
      }
    });
    rindTex.wrapS = THREE.RepeatWrapping;
    const fleshTex = texture(256, 256, (c, w) => {
      const r = w / 2, grad = c.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, '#e5384c'); grad.addColorStop(0.7, '#ea4657'); grad.addColorStop(0.83, '#f07a78'); grad.addColorStop(0.885, '#f4e3cf'); grad.addColorStop(0.93, '#dbe8be'); grad.addColorStop(0.955, '#3c7a38'); grad.addColorStop(1, '#1d4f29');
      c.fillStyle = grad; c.fillRect(0, 0, w, w);
      c.fillStyle = '#2a1512';
      for (let k = 0; k < 26; k++) {
        const t = k * 2.399963 + 0.4, rr = r * (0.26 + 0.36 * ((k * 0.618) % 1));
        c.save(); c.translate(r + Math.cos(t) * rr, r + Math.sin(t) * rr); c.rotate(t + Math.PI / 2);
        c.beginPath(); c.ellipse(0, 0, 2.3, 4.3, 0, 0, 6.2832); c.fill(); c.restore();
      }
    });
    const rind = new THREE.MeshStandardMaterial({ map: rindTex, roughness: 0.42 });
    const flesh = new THREE.MeshStandardMaterial({ map: fleshTex, roughness: 0.5, emissive: 0x40090f, emissiveIntensity: 0.35 });
    const rad = (z) => b * Math.sqrt(Math.max(0, 1 - (z / a) * (z / a)));
    const SEG = 48;
    const skin = (z0, z1) => {
      const n = Math.max(3, Math.round((z1 - z0) / 0.005)), pos = [], nor = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const z = z0 + (z1 - z0) * i / n, r = rad(z);
        for (let j = 0; j <= SEG; j++) {
          const t = j / SEG * 2 * Math.PI, cx = Math.cos(t), cy = Math.sin(t);
          pos.push(r * cx, r * cy, z);
          const nn = V3(r * cx / (b * b), r * cy / (b * b), z / (a * a)).normalize();
          nor.push(nn.x, nn.y, nn.z);
          uv.push(j / SEG, (z + a) / (2 * a));
        }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < SEG; j++) {
        const p = i * (SEG + 1) + j, q = p + SEG + 1;
        idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      return geo;
    };
    this.cuts = [0.064, 0.036, 0.008];                 /* where the knife goes through, along the melon */
    const Z = [a, ...this.cuts, -a];
    this.pieces = [];
    for (let i = 0; i < Z.length - 1; i++) {
      const z1 = Z[i], z0 = Z[i + 1], c = (z0 + z1) / 2;
      const piv = new THREE.Group();
      piv.position.z = c;
      const body = new THREE.Group();
      body.position.z = -c;
      piv.add(body);
      body.add(part(skin(z0, z1), rind));
      if (z1 < a - 1e-6) body.add(part(new THREE.CircleGeometry(rad(z1), SEG), flesh, { pos: [0, 0, z1] }));
      if (z0 > -a + 1e-6) { const f = part(new THREE.CircleGeometry(rad(z0), SEG), flesh, { pos: [0, 0, z0] }); f.rotation.y = Math.PI; body.add(f); }
      g.add(piv);
      this.pieces.push({ piv, c, t: z1 - z0, r: Math.max(rad(z0), rad(z1)) });
    }
    /* how each cut piece comes to rest: tipped toward the front by rx, cut face up, leaning on the one before */
    this.land = [
      { rx: 1.50, slide: 0.111, lift: 0.000, rz: 0.06, x: 0.004 },
      { rx: 1.187, slide: 0.061, lift: 0.0015, rz: -0.03, x: -0.003 },
      { rx: 1.187, slide: 0.014, lift: 0.0015, rz: 0.02, x: 0.002 }
    ];
  }
  reset() { for (const p of this.pieces) { p.piv.position.set(0, 0, p.c); p.piv.rotation.set(0, 0, 0); p.cut = false; } }
  /* a cut piece tips over its lower front edge and settles. u: 0..1 through the fall */
  drop(i, u) {
    const p = this.pieces[i], L = this.land[i], R = p.r * 0.97, h = p.t / 2;
    const fall = Math.min(1, u / 0.76), k = fall * fall;
    const rock = u > 0.76 ? Math.sin((u - 0.76) / 0.24 * Math.PI) * 0.04 * (1 - (u - 0.76) / 0.24) : 0;
    const t = L.rx * k - rock, gap = (this.b - 0.0015 - R) * (1 - fall) * (1 - fall);
    p.piv.rotation.set(t, 0, L.rz * k);
    p.piv.position.set(L.x * k, R * Math.cos(t) + h * Math.sin(t) + gap + L.lift * k - (this.b - 0.0015), p.c + h + L.slide * k + R * Math.sin(t) - h * Math.cos(t));
    p.cut = true;
  }
  /* height of the rind above the board along the cut */
  top(i) { return this.root.position.y + this.b * Math.sqrt(1 - (this.cuts[i] / this.a) ** 2); }
  cutZ(i) { return this.root.position.z + this.cuts[i]; }
}
