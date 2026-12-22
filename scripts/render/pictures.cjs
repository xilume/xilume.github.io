/* The list of pictures render.cjs draws. Sizes are millimetres; k = pixels per millimetre; n = passes added up per picture. */
const jobs = [];
const K = 3.2, INK = '#0b1326', PAPER = ['#f8f9fb', 1], NIGHTLINE = '#9dbcff', NIGHTBODY = ['#0b1833', 1];
const T = { iron: [58, 124, 130], torch: [20, 152, 44], glue: [-28, 200, 44], driver: [20, 235, 44], knife: [76, 440, 44] };
const shot = (name, quality, spec, fn = 'scale', extra = {}) => jobs.push(Object.assign({ name, quality, fn, spec }, extra));
const front = { knife: 5 };
for (const [k, [turn, len, side]] of Object.entries(T)) {
  const f = { key: k, turn, side, above: 8, below: len + 10, k: K, ring: false };
  shot(`${k}-day`, 88, Object.assign({ mode: 'day', n: 200 }, f));
  shot(`${k}-night`, 88, Object.assign({ mode: 'night', n: 220, front: front[k] || 1.6, lamp: 1.5 }, f));
  shot(`${k}-points-day`, 80, Object.assign({ mode: 'day', points: true, dot: 1.25, n: 48 }, f));
  shot(`${k}-points-night`, 80, Object.assign({ mode: 'night', points: true, dot: 1.25, n: 48 }, f));
}
shot('basalt-night', 90, { key: 'basalt', turn: 90, mode: 'night', n: 220, side: 44, above: 3, below: 38, k: K, ring: false, flip: true, front: 1.6 });
/* drawings with sizes: seen along y (width x) and along x (width y), no perspective */
const fill = { gold: ['#e2a83f', 1], ramp: ['#dfe3ea', 1], signal: ['#dfe3ea', 1], hole: ['#0b1326', 0.85], rubber: ['#dde1e9', 1], graphite: ['#eef0f4', 1], lens: ['#e9eefb', 1], led: ['#e2a83f', 1] };
for (const [k, [, len]] of Object.entries(T)) for (const [v, turn] of [['x', 0], ['y', 90]]) {
  const side = k === 'iron' ? (v === 'x' ? 62 : 130) : 44;
  shot(`${k}-line-${v}`, 82, { items: [{ key: k, turn }], W: Math.round(side * 2 * K), H: Math.round((len + 18) * K), k: K, el: 0, look: [0, (8 - len - 10) / 2000, 0], outer: 1.6, inner: 0.85, thin: 0.66, color: INK, body: PAPER, fill, n: 64 }, 'line');
}
/* open briefs */
const B = { gripper: [22, 150, 60], brush: [16, 168, 50], turner: [18, 306, 56], suction: [24, 112, 52], soldering: [20, 194, 40], pipette: [28, 234, 40] };
for (const [k, [turn, len, side]] of Object.entries(B)) for (const m of ['day', 'night'])
  shot(`${k}-${m}`, 82, { items: [{ key: k, turn }], W: Math.round(side * 2 * K), H: Math.round((len + 18) * K), k: K, el: 5, look: [0, (8 - len - 10) / 2000, 0], outer: 1.5, inner: 0.8, thin: 0.68, color: m === 'day' ? INK : NIGHTLINE, body: m === 'day' ? PAPER : NIGHTBODY, n: 64 }, 'line');
/* arms, each with the same base in gold */
const armFill = (m) => ({ base: [m === 'day' ? '#e2a83f' : '#eab65a', 1], dark: [m === 'day' ? '#dde1e9' : '#16294f', 1], hole: [m === 'day' ? INK : NIGHTLINE, 1] });
const A = { cobot: [900, 1100, 1.05, [{ make: 'cobot', pose: [1.9, 0.30, -1.5708] }], [0.13, 0.44, 0], -16, 8], scara: [900, 900, 1.15, [{ make: 'scara' }], [0.23, 0.33, 0], -16, 12], desk: [900, 900, 1.25, [{ make: 'desk' }], [0.05, 0.31, 0], -20, 8], mobile: [1000, 1000, 0.98, [{ make: 'mobile' }], [0.05, 0.42, 0], -20, 10] };
for (const [k, [W, H, s, items, look, az, el]] of Object.entries(A)) for (const m of ['day', 'night'])
  shot(`arm-${k}-${m}`, 82, { items, W, H, k: s, look, az, el, outer: 2.6, inner: 1.4, thin: 0.62, color: m === 'day' ? INK : NIGHTLINE, body: m === 'day' ? PAPER : NIGHTBODY, fill: armFill(m), n: 64 }, 'line', { width: Math.round(W * 0.6), trim: true });
/* small tools for the diagram: same height, thicker line */
const mini = { iron: [70, 124, 236], torch: [20, 152, 62], gripper: [22, 150, 90], suction: [24, 112, 60], glue: [-28, 200, 60], driver: [20, 235, 60], brush: [16, 168, 110], pipette: [28, 234, 60], soldering: [20, 194, 60], turner: [18, 306, 130] };
for (const [k, [turn, len, wide]] of Object.entries(mini)) for (const m of ['day', 'night']) {
  const s = Math.min(400 / len, 400 / wide);
  shot(`mini-${k}-${m}`, 82, { items: [{ key: k, turn }], W: 440, H: 440, k: s, el: 6, look: [0, -len / 2000, 0], outer: 2.8, inner: 1.5, thin: 0.6, color: m === 'day' ? INK : NIGHTLINE, body: m === 'day' ? PAPER : NIGHTBODY, n: 64 }, 'line', { width: 220 });
}
/* manual */
const line = (name, W, H, k, spec) => shot(`manual-${name}`, 84, Object.assign({ W, H, k, color: INK, body: PAPER, fill, outer: 1.8, inner: 1.0, thin: 0.7, n: 64 }, spec), 'line');
const wrist = { make: 'wrist' }, base = { key: 'basalt', turn: 90 };
line('face', 1000, 1000, 12, { items: [{ key: 'basalt', turn: 90, tilt: [180, 0, 0] }], el: 90, look: [0, 0, 0] });
line('angle', 1000, 700, 11, { items: [{ key: 'basalt', turn: 20, tilt: [180, 0, 0] }], el: 34, look: [0, 0.0158, 0] });
line('side', 1000, 520, 12, { items: [base], el: 0, look: [0, -0.0165, 0] });
line('stack', 620, 1560, 4.4, { items: [{ make: 'wrist', at: [0, 0.150, 0] }, Object.assign({ at: [0, 0.1240, 0] }, base), { key: 'module', turn: 0, at: [0, 0.054, 0] }, { key: 'driver', turn: 20, at: [0, 0.020, 0], hide: ['module', 'mate', 'index'] }], el: 14, look: [0, 0.002, 0] });
line('bolt', 900, 900, 6.6, { items: [Object.assign({}, wrist, { at: [0, 0.050, 0] }), Object.assign({ at: [0, 0.024, 0] }, base)].concat([45, 135, 225, 315].map((a) => ({ make: 'screw', tilt: [180, 0, 0], at: [Math.cos(a * Math.PI / 180) * 0.025, -0.040, Math.sin(a * Math.PI / 180) * 0.025] }))), el: 12, az: 22, look: [0, 0.016, 0] });
line('wire', 900, 900, 7.4, { items: [Object.assign({}, wrist, { at: [0, 0.0315, 0] }), Object.assign({ at: [0, 0.0315, 0] }, base), { make: 'lead', at: [0, 0.0315, 0] }], el: 10, look: [0.008, 0.028, 0] });
for (const [n, lift, tt] of [['press', 0.036, 40], ['twist', 0, 40], ['lift', 0, 0]])
  line(n, 760, 900, 6.4, { items: [{ make: 'wrist', at: [0, 0.0315 + lift, 0] }, Object.assign({ at: [0, 0.0315 + lift, 0] }, base), { key: 'driver', turn: 20 + tt }], el: 16, look: [0, 0.018, 0] });
line('module', 900, 640, 11, { items: [{ key: 'module', turn: 30 }], el: 32, look: [0, -0.008, 0] });
/* the wrist above the tools on the first screen, and the screwdriver as a drawing for the manual */
shot('wrist-night', 88, { make: 'wrist', paint: { all: 'shell', hole: 'rubber' }, mode: 'night', n: 240, side: 44, above: 78, below: 3, k: K, front: 1.6 });
shot('driver-line-night', 84, { items: [{ key: 'driver', turn: 20 }], W: 282, H: 810, k: K, el: 5, look: [0, -0.1185, 0], outer: 1.5, inner: 0.8, thin: 0.68, color: NIGHTLINE, body: NIGHTBODY, n: 64 }, 'line');
/* the first picture on each tool page: the same view the live model starts from. Turn and length of the tool, millimetres across and down */
const P = { iron: [58, 124, 320, 262], torch: [20, 152, 230, 284], glue: [-28, 200, 250, 334], driver: [20, 235, 260, 372], knife: [76, 440, 300, 580] };
for (const [k, [turn, len, w, h]] of Object.entries(P)) {
  const s = k === 'knife' ? 2.5 : 3.4, mid = (31.5 + 66 - len - (h - len - 31.5 - 66) * 0.5) / 2000;
  shot(`${k}-poster`, 88, { mode: 'night', W: Math.round(w * s), H: Math.round(h * s), n: 240, ring: false, front: k === 'knife' ? 5 : 1.6, lamp: 1.5, look: [0, mid, 0], az: 0, el: 9, high: h / 1000, fov: 14, reach: Math.max(w, h) / 1000 * 0.62,
    items: [{ key: k, turn, base: true }, { make: 'forearm', paint: { all: 'shell', hole: 'rubber' }, at: [0, 0.0315, 0] }] }, 'shot');
}
module.exports = jobs;
