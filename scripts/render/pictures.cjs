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
/* the working part is tinted. FINE: pixels per millimetre, twice what a wide page shows, so that lines have one weight there */
const WORK = { iron: 'steel', knife: 'steel', driver: 'steel', torch: 'lens', glue: 'gold' }, FINE = { iron: 4.6, torch: 5.8, glue: 5.8, driver: 5.2, knife: 4.2 };
const pen = (k, more) => Object.assign({ k, outer: 2, inner: 1.05, thin: 0.62, color: INK, body: PAPER, n: 64 }, more);
for (const [k, [, len, side]] of Object.entries(T)) {
  const paint = Object.assign({}, fill, { led: ['#dfe3ea', 1], [WORK[k]]: ['#f4dcae', 1] }), s = FINE[k];
  const upright = (v, turn, half, px, more) => shot(`${k}-line-${v}`, 86, pen(px, Object.assign({ items: [{ key: k, turn }], W: Math.round(half * 2 * px), H: Math.round((len + 18) * px), el: 0, look: [0, (8 - len - 10) / 2000, 0], fill: paint }, more)), 'line');
  /* the two blades of the knife are 1.6 mm each when seen from their edge: more pixels keep them apart */
  upright('x', 0, k === 'iron' ? 62 : side, k === 'knife' ? 6 : s, k === 'iron' ? { gap: 12 } : k === 'knife' ? { gap: 6, crease: 80, outer: 2.6, inner: 1.4 } : {});
  upright('y', k === 'knife' ? -90 : 90, side, s);                           /* the knife cuts downwards when the drawing lies */
  /* seen from the working end: 72 mm across, the iron 260 x 120 */
  const [across, down] = k === 'iron' ? [260, 120] : [72, 72], e = k === 'knife' ? 5.8 : s;
  shot(`${k}-line-end`, 86, pen(e, Object.assign({ items: [{ key: k, turn: k === 'iron' ? 90 : 0 }], W: Math.round(across * e), H: Math.round(down * e), el: -90, look: [0, 0, 0], fill: paint }, k === 'knife' ? { gap: 8, crease: 60 } : {})), 'line');
}
/* the mount face, the same on every tool: 72 mm across */
for (const [name, s] of [['mount-line', 5.6], ['mount-line-small', 3.2]]) shot(name, 86, pen(s, { items: [{ key: 'module', turn: 180 }], W: Math.round(72 * s), H: Math.round(72 * s), el: 90, look: [0, 0, 0], fill }), 'line');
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
/* a tool on Basalt, for the share pictures (poster) and as the first picture of its page (still): the same view the live model starts from.
   Turn and length of the tool, millimetres across and down, and how much more of the arm a still shows, so that it always runs out of the top of the screen.
   catalog.json has the same numbers as turn, len, w, h and up */
const P = { iron: [58, 124, 320, 262, 190], torch: [20, 152, 230, 284, 100], glue: [-28, 200, 250, 334, 80], driver: [20, 235, 260, 372, 70], knife: [76, 440, 300, 580, 30] };
for (const [k, [turn, len, w, h, up]] of Object.entries(P)) {
  const s = k === 'knife' ? 2.5 : 3.4, mid = (31.5 + 66 - len - (h - len - 31.5 - 66) * 0.5) / 2000, tall = h + 2 * up;
  const view = { mode: 'night', W: Math.round(w * s), ring: false, front: k === 'knife' ? 5 : 1.6, lamp: 1.5, look: [0, mid, 0], az: 0, el: 9, reach: Math.max(w, h) / 1000 * 0.62 };
  const items = (robot) => [Object.assign({ key: k, turn, base: true }, robot ? { points: s, dot: 1.25 } : {}), { make: 'forearm', paint: { all: 'shell', hole: 'rubber' }, at: [0, 0.0315, 0] }];
  shot(`${k}-poster`, 88, Object.assign({ H: Math.round(h * s), n: 240, high: h / 1000, fov: 14, items: items(false) }, view), 'shot');
  /* the lens stays where it is and sees more above and below; what is below is cut off again */
  for (const robot of [false, true]) shot(`${k}-still${robot ? '-robot' : ''}`, robot ? 84 : 88, Object.assign({ H: Math.round(tall * s), n: robot ? 160 : 240, high: tall / 1000, fov: 2 * Math.atan(tall / h * Math.tan(7 * Math.PI / 180)) * 180 / Math.PI, items: items(robot) }, view), 'shot',
    { crop: { left: 0, top: 0, width: Math.round(w * s), height: Math.round((h + up) * s) } });
}
/* the company page: arm, base and tool pulled apart along one lying axis. Three layers of one field; render.cjs prints where each one sits, and the page needs these places */
const shell = { all: 'shell', hole: 'rubber' }, gap = 0.085, end = -0.074 - 0.0315 - gap;
const lying = (x) => [{ make: 'forearm', paint: shell, at: [x, 0, 0] }, { make: 'forearm', paint: shell, at: [x - 0.27, 0, 0] }];
const low = { mode: 'night', n: 260, ring: false, front: 2.6, reach: 0.5, tint: { ramp: 0xf2f4f8, anodized: 0x5a5f69 } };
const sun = (z, key, rim) => ({ key: { at: [0.3, 1.5, z], size: 0.6, k: key, c: 0xffffff }, rim: { at: [-0.9, 0.7, -6 * z], size: 0.5, k: rim, c: 0xa9c4ff }, sky: { k: 0.25, top: 0xc4d4ff, low: 0x2c3f66 } });
const apart = (name, items) => shot(`stack-${name}-night`, 86, Object.assign({ items, W: 3600, H: 940, high: 0.154, fov: 16, az: 40, el: 10, look: [-0.012, -0.009, 0], lens: 0.0014, focus: [-gap, 0, 0.03], light: sun(0.2, 2.4, 3.6) }, low), 'row', { trim: true });
apart('arm', [...lying(end), { make: 'wrist', hide: ['arm'], paint: { all: 'rubber' }, at: [end, 0, 0] }]);
apart('base', [{ key: 'basalt', turn: 90, at: [-0.0315 - gap, 0, 0] }]);
apart('tool', [{ key: 'driver', turn: 20, at: [0, 0, 0] }]);
/* the three things that are paid for, by daylight: 116 x 98 mm each, one scale, one line to stand on */
const day = { key: { at: [-0.75, 1.6, 0.55], size: 0.55, k: 3.0, c: 0xffffff }, rim: { at: [0.7, 1.5, -0.7], size: 0.5, k: 1.3, c: 0xffffff }, sky: { k: 1.9, top: 0xffffff, low: 0xe9ebf0 } };
const earn = (name, items, y, el, more) => shot(`earn-${name}-day`, 84, Object.assign({ items, mode: 'day', W: 812, H: 686, high: 0.098, n: 260, ring: false, fov: 12, el, az: 0, look: [0, y, 0], reach: 0.16 }, more), 'shot');
const floor = { ground: 0, shadowK: 0.36, shadow: 0x0e1628, fade: [0.028, 0.055], light: day };
earn('basalt', [{ key: 'basalt', turn: 20, tilt: [180, 0, 0] }], 0.0190, 34, floor);
earn('module', [{ key: 'module', turn: 30, at: [0, 0.0195, 0] }], 0.0224, 34, floor);
earn('arm', [{ make: 'forearm', paint: shell, at: [0, 0.0315, 0] }, { key: 'basalt', turn: 75, at: [0, 0.0315, 0] }], 0.0281, -18);
/* the page that is not here: an arm with an empty base, and the outline of the missing tool. One field of 430 x 145 mm, 4 px per mm */
const gone = { W: 1720, H: 580, az: 138, el: 14, look: [0.0265, 0.0265, 0] };
shot('missing-arm-night', 86, Object.assign({ items: [...lying(-0.0955), { key: 'basalt', turn: 90, at: [-0.0955, 0, 0] }], high: 0.145, fov: 1.6, light: sun(-0.2, 2.2, 3.2) }, low, gone), 'row', { trim: true });
shot('missing-tool-night', 80, Object.assign({ items: [{ key: 'driver', turn: 20, tilt: [0, 0, 90], at: [0, 0, 0] }], k: 4, n: 64, outer: 1.4, inner: 0.75, thin: 0.42, color: '#86a3dd' }, gone), 'line', { trim: true });
/* the integration page. By night: Basalt under a flange with its four screws, and on the arm with a cable. By day: the layers of the figure beside the form.
   Frames are left, right, top and bottom in millimetres from the middle of the flange; the left edge is the widest part of the arm or the plate. The parts are in integration.mjs */
{
  const rad = Math.PI / 180, az = 50, first = 23, casing = { make: 'casing', turn: az - 99 };
  const dark = { color: NIGHTLINE, body: ['#0f2146', 1], fill: { arm: ['#060e1f', 1], housing: ['#0f2146', 1], lower: ['#0c1b3a', 1], socket: ['#12254b', 1], dark: ['#060e1f', 1], gold: ['#eab65a', 1], steel: ['#1a2f5a', 1], bore: ['#040b1a', 1], screw: ['#1a3060', 1], added: ['#1a3060', 1] } };
  const light = { color: INK, body: PAPER, fill: { arm: PAPER, housing: ['#e4e8ef', 1], lower: ['#d6dce6', 1], socket: ['#e4e8ef', 1], dark: ['#c9d0dc', 1], gold: ['#e2a83f', 1], steel: ['#dfe3ea', 1], hole: ['#0b1326', 0.85], added: ['#bfd3fb', 1] } };
  const draw = (name, ink, k, [left, right, top, bottom], items) => shot(`integration-${name}`, 86, Object.assign({ items, W: Math.round((right - left) * k), H: Math.round((top - bottom) * k), k, el: 14, look: [(left + right) / 2000, (top + bottom) / 2000 / Math.cos(14 * rad), 0], outer: 1.9 * k / 7, inner: 1.05 * k / 7, thin: 0.6, n: 72 }, ink), 'line');
  const screws = [0, 90, 180, 270].map((a) => ({ make: 'screw', tilt: [180, 0, 0], at: [Math.cos((first + a) * rad) * 0.025, -0.0640, Math.sin((first + a) * rad) * 0.025] }));
  draw('bolt', dark, 7, [-41.9, 42.1, 62, -76], [{ make: 'link', at: [0, 0.029, 0] }, casing, { make: 'bores', first }, ...screws]);
  draw('wire', dark, 7, [-41.9, 53.3, 62, -76], [{ make: 'link' }, casing, { make: 'cable', az }]);
  const frame = [-45.7, 53.3, 52, -44];
  draw('arm', light, 6, frame, [{ make: 'link' }]);
  draw('plate', light, 6, frame, [{ make: 'plate' }]);
  draw('base', light, 6, frame, [casing]);
}
jobs.push(...require('./toolif.cjs'));
module.exports = jobs;
