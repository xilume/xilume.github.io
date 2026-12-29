/* The pictures of the design guide, one function each. A scene is laid out in millimetres on the sheet of A4:
   x to the right, y up, z towards the viewer, the middle of the sheet at 0. It gives back
     root   the things, already scaled to metres
     view   { at: [x, y, z] the point looked at, away (metres), above, aside (degrees), lens }
     marks  what a label may point at: name -> [part, [x, y, z] in the part's own frame] or [x, y, z] on the sheet */
import { THREE, group, basis, stuff, plain, PI, RAD, V3 } from './kit.mjs';
import * as P from './parts.mjs';
import { half } from './shell.mjs';
import * as R from './robot.mjs';
import * as B from './bench.mjs';
import { Arm } from '/stage/rig.mjs';
import { build as runner } from '../nut-runner.mjs';
import * as N from './now.mjs';
import { byHand } from './now-hand.mjs';
import { onArm, onOther } from './now-arms.mjs';

/* the hand tool and its housing lie on their side: LIE with half B up and the bit to the right, LID is half B opened like a book.
   UP: a tool standing on its module; DOWN: a part made lying, turned over */
const LIE = [[0, -1, 0], [0, 0, -1], [1, 0, 0]], LID = [[0, 1, 0], [0, 0, -1], [-1, 0, 0]], UP = [[1, 0, 0], [0, 0, -1], [0, 1, 0]], DOWN = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
/* put a thing on the sheet. o.basis: where its own x, y, z point; o.tilt: degrees about the sheet's x, y, z after that; o.at: [x, z] of its middle
   (o.origin: of its own origin instead); o.turn: degrees about the vertical; o.lift: millimetres above the paper */
function rest(obj, o = {}) {
  const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group(); a.add(obj); b.add(a); c.add(b);
  if (o.basis) basis(a, ...o.basis);
  if (o.tilt) b.rotation.set(o.tilt[0] * RAD, o.tilt[1] * RAD, o.tilt[2] * RAD);
  b.rotation.order = 'YXZ'; b.rotation.y += (o.turn || 0) * RAD;
  c.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c, true), m = box.getCenter(V3(0, 0, 0)), at = o.at || o.origin || [0, 0];
  b.position.set(o.origin ? 0 : -m.x, -box.min.y + (o.lift || 0), o.origin ? 0 : -m.z); c.position.set(at[0], 0, at[1]);
  return c;
}
async function scene(view, fill) {
  const root = new THREE.Group(), marks = {}; root.scale.setScalar(0.001);
  await fill({ root, add: (obj, o) => { const r = rest(obj, o); root.add(r); return r; }, put: (obj) => { root.add(obj); return obj; }, mark: (name, part, p) => { marks[name] = p ? [part, p] : part; },
    /* where a point of a part is on the sheet */
    spot: (part, p) => { root.updateMatrixWorld(true); return root.worldToLocal(part.localToWorld(V3(...p))).toArray(); } });
  return { root, view, marks };
}
/* a model of the shop, which is in metres */
const metres = (tool) => { const g = group(tool); g.scale.setScalar(1000); return g; };
const ROBOT = (s, t) => { s.mark('module', t, [-29, 0, 10]); s.mark('body', t, [-23, 0, 92]); s.mark('collar', t, [-19, 0, 140]); s.mark('bit', t, [0, 0, 178]); };

export const SCENES = {
  /* ---------- the three ways ---------- */
  'way-whole': () => scene({ at: [22, 26, 22], away: 0.52, above: 40, aside: 8 }, (s) => {
    const t = R.bracketed(); s.add(t, { basis: LIE, tilt: [6.2, 0, -5], at: [18, 16] });
    s.mark('module', t, [-29, 0, 10]); s.mark('bracket', t, [-18, 18, 62]); s.mark('ring', t, [-25, 0, 84]); s.mark('cable', t, [-23, -27, 52]); s.mark('tool', t, [-18, -80, 36]);
  }),
  'way-core': () => scene({ at: [0, 18, -6], away: 0.56, above: 44, aside: 8 }, (s) => {
    const t = R.robotTool({ open: true }); s.add(t, { basis: LIE, tilt: [0, 0, -7], at: [0, 40] });
    s.add(R.lid(), { basis: LID, tilt: [0, 0, 5.1], at: [-34, -50] });
    s.mark('module', t, [-29, 0, 10]); s.mark('core', t, [-14, 0, 90]); s.mark('body', t, [0, -23, 100]); s.mark('boards', t, [5, 0, 33]); s.mark('lid', [-34, 24, -50]);
  }),
  'way-new': () => scene({ at: [6, 22, 4], away: 0.46, above: 38, aside: 8 }, (s) => {
    const t = R.slimTool(); s.add(t, { basis: LIE, tilt: [0, 0, -6.75], at: [0, 0] });
    s.mark('module', t, [-29, 0, 10]); s.mark('motor', t, [-12, 0, 78]); s.mark('coupling', t, [-6.4, 0, 118]); s.mark('bearings', t, [-6.5, 0, 136]); s.mark('driver', t, [2, 0, 34]); s.mark('bit', t, [0, 0, 178]);
  }),

  /* ---------- the example in eight steps ---------- */
  /* 1  the tool as bought */
  'step-1': () => scene({ at: [-10, 12, -18], away: 0.45, above: 42, aside: 8 }, (s) => {
    const t = P.handTool(); s.add(t, { basis: LIE, tilt: [1.6, 0, 0], at: [0, 0] });
    s.mark('tool', t, [0, -20, 40]); s.mark('trigger', t, [-6, -38, 46]); s.mark('slider', t, [-21, -21.8, 11.5]); s.mark('bit', t, [0, 0, 136]); s.mark('collar', t, [-18, 0, 97]); s.mark('grip', t, [-17, -85, 8]); s.mark('clip', t, [-21, -80, 2.5]); s.mark('label', t, [-21, 0, 32]);
  }),
  /* 2  opened */
  'step-2': () => scene({ at: [-4, 10, 4], away: 0.58, above: 48, aside: 8 }, (s) => {
    const t = P.opened(); s.add(t, { basis: LIE, tilt: [1.6, 0, 0], at: [58, 4] });
    s.add(group(half(-1), P.sliderIn()), { basis: LID, tilt: [1.6, 0, 0], at: [-84, -6] });
    [0, 1, 2, 3, 4].forEach((i) => s.add(P.tapper(), { tilt: [-10, 0, 0], at: [-118 + i * 9, 88] }));
    s.mark('motor', t, [-13.8, 0, 35]); s.mark('gearbox', t, [-15.5, 0, 63]); s.mark('collar', t, [-19, 0, 97]); s.mark('cell', t, [-9, -85, 1]); s.mark('board', t, [3, -30, 18]); s.mark('trigger', t, [-6, -38, 42]); s.mark('socket', t, [0, -116, 12]); s.mark('lamp', t, [-2, -25.5, 84]);
    s.mark('lid', [-84, 10, -6]); s.mark('screws', [-100, 3, 88]);
  }),
  /* 3  what stays and what goes */
  'step-3': () => scene({ at: [2, 6, 6], away: 0.65, above: 52, aside: 8 }, (s) => {
    const c = P.core(); s.add(c, { basis: LIE, tilt: [0, 0, 4.8], at: [66, 66] });
    const sh = group(half(1), half(-1), P.sliderIn()); s.add(sh, { basis: LIE, tilt: [1.6, 0, 0], at: [-84, -14] });
    const h = P.harness({ loose: true }); s.add(h, { basis: LIE, at: [52, -46] });
    const tr = P.trigger(); s.add(tr, { basis: LIE, at: [-14, 12] }); s.add(P.spring(), { basis: LIE, at: [-14, 32] });
    s.add(P.clip(), { at: [-112, 86], turn: 0 });
    [0, 1, 2, 3, 4].forEach((i) => s.add(P.tapper(), { tilt: [-10, 0, 0], at: [-76 + i * 9, 86] }));
    s.mark('stays', c, [-14, 0, 60]); s.mark('motor', c, [-13.8, 0, 35]); s.mark('gearbox', c, [-15.5, 0, 63]); s.mark('collar', c, [-19, 0, 97]); s.mark('holder', c, [-5.6, 0, 120]);
    s.mark('shell', sh, [-21, 0, 40]); s.mark('grip', sh, [-17, -85, 8]); s.mark('cell', h, [-9, -84.6, 1.2]); s.mark('board', h, [7, -30, 18]); s.mark('socket', h, [7, -114, 12]); s.mark('lamp', h, [6, -25.5, 84]); s.mark('trigger', tr, [-6.5, -38, 40]); s.mark('clip', [-108, 4, 86]); s.mark('screws', [-58, 3, 86]);
  }),
  /* 4  measuring the current on the bench */
  'step-4': () => scene({ at: [-4, 36, -60], away: 0.74, above: 30, aside: 8 }, (s) => {
    const c = P.core(); s.add(c, { basis: LIE, tilt: [0, 0, 4.8], at: [52, 40] });
    const u = B.supply('3.60', '0.60'); u.position.set(-52, 0, -112); s.put(u);
    const post = (k) => u.userData.at[k].map((v, i) => v + u.position.getComponent(i)), far = s.spot(c, [0, 9.2, 9.4]), near = s.spot(c, [0, -9.2, 9.4]);
    s.put(B.lead(plain(0xd0281e, 0.5), post('plus'), far, [0.9, 0.24, 0.36], PI / 2, [[post('plus')[0], 7, -58], [post('plus')[0] - 10, 1.8, -34], [far[0] - 42, 1.8, far[2] - 30]]));
    s.put(B.lead(plain(0x1b1c1f, 0.5), post('minus'), near, [0.9, 0.24, -0.36], PI / 2, [[post('minus')[0] - 4, 7, -58], [post('minus')[0] - 30, 1.8, -34], [near[0] - 84, 1.8, near[2] - 44], [near[0] - 78, 1.8, near[2] + 8]]));
    s.mark('display', [-79, 50, -112]); s.mark('volts', [-88, 61, -112]); s.mark('amps', [-88, 40.5, -112]); s.mark('clips', [far[0] - 12, far[1], (far[2] + near[2]) / 2]); s.mark('motor', c, [-13.8, 0, 35]); s.mark('supply', [-52, 80, -200]);
  }),
  /* 5  the new body, one half open, the core in its pockets */
  'step-5': () => scene({ at: [6, 16, 2], away: 0.5, above: 46, aside: 8 }, (s) => {
    const t = R.robotTool({ open: true, bare: true }); s.add(t, { basis: LIE, tilt: [0, 0, -7], at: [14, 42] });
    s.add(R.lid({ screws: false }), { basis: LID, tilt: [0, 0, 5.1], at: [-30, -46] });
    [0, 1, 2, 3].forEach((i) => s.add(R.bolt(), { basis: DOWN, at: [72 + i * 11, -44] }));
    s.mark('front', t, [-18.3, 0, 122.5]); s.mark('rear', t, [-14, 0, 64.5]); s.mark('key', t, [0, -17.6, 105]); s.mark('insert', t, [0, -25.8, 74]); s.mark('notch', t, [0, 0, 46.6]); s.mark('bit', t, [0, 0, 178]); s.mark('axis', t, [0, 0, 150]);
    s.mark('lid', [-30, 24, -46]); s.mark('screws', [88, 14, -44]); s.mark('flange', t, [0, 0, 19.5]);
  }),
  /* 6  driver, converter and cables, the tool module on top */
  'step-6': () => scene({ at: [-2, 20, 0], away: 0.42, above: 52, aside: 8 }, (s) => {
    const t = R.robotTool({ open: true }); s.add(t, { basis: LIE, tilt: [0, 0, -7], at: [0, 0] });
    s.mark('module', t, [-29, 0, 10]); s.mark('converter', t, [5, -13, 33]); s.mark('driver', t, [5, 13, 33]); s.mark('plug', t, [1, 0, 24]); s.mark('fuse', t, [-3.3, -12.2, 28.6]); s.mark('clamp', t, [-2.2, 0, 46.6]); s.mark('motor', t, [-13.8, 0, 78]); s.mark('bit', t, [0, 0, 178]);
  }),
  /* 7  the finished tool */
  'step-7': () => scene({ at: [18, 30, 0], away: 0.44, above: 34, aside: 8 }, (s) => {
    const t = R.robotTool(); s.add(t, { basis: LIE, tilt: [0, 0, -7], turn: 32, at: [14, 6] }); ROBOT(s, t);
  }),
  /* 8  on Basalt at the wrist of an arm */
  'step-8': () => scene({ at: [-20, 178, 0], away: 1.18, above: 16, aside: 12 }, (s) => {
    const w = B.work(); s.add(w, { origin: [30, 24], turn: -8 });
    const arm = new Arm(R.rig()), kill = []; arm.root.traverse((o) => { if (o.isSprite || (o.isMesh && (o.material.visible === false || o.material.opacity === 0))) kill.push(o); }); kill.forEach((o) => o.parent.remove(o));
    const t = R.robotTool(); t.scale.setScalar(0.001); arm.mount.add(t);
    const p = s.spot(w, w.userData.at[1]), psi = 0.3, r = 0.5;
    arm.pose = { psi, ...arm.ik(r, (p[1] + 182.2) / 1000, -PI / 2), roll: 0.5 }; arm.apply();
    const a = metres(arm.root); a.position.set(p[0] - r * 1000 * Math.cos(psi), 0, p[2] + r * 1000 * Math.sin(psi)); s.put(a);
    ROBOT(s, t); s.mark('base', arm.base, [0, 0, 0.016]); s.mark('wrist', arm.base, [0, 0, -0.05]); s.mark('work', [30, 20, 24]);
  }),

  /* ---------- two of the three doors of the page "List a tool"; the first door uses the picture of the scan page ---------- */
  'door-electric': () => scene({ at: [10, 62, 0], away: 0.72, above: 34, aside: 8 }, (s) => {
    const t = P.opened(); s.add(t, { basis: LIE, tilt: [1.6, 0, 0], at: [-58, 8] });
    const r = R.robotTool(); s.add(r, { basis: UP, at: [96, -14], turn: 150 });
    s.mark('opened', t, [-13.8, 0, 35]); ROBOT(s, r);
  }),
  'door-maker': () => scene({ at: [150, 84, 0], away: 1.3, above: 20, aside: -50 }, (s) => {
    const M = R.rig();
    for (let i = 0; i < 8; i++) s.add(metres(runner(THREE, M)), { basis: UP, turn: -90, at: [-108 + i * 84, 0] });
    s.mark('first', [-108, 110, 0]); s.mark('last', [-108 + 7 * 84, 110, 0]);
  }).then((s) => ({ ...s, paper: false })),      /* a manufacturer scans nothing: no sheet of A4 */

  /* ---------- the Company page: one screwdriver, and what holds it ---------- */
  'now-hand': () => scene(N.VIEW, (s) => byHand(s, N.tool(s))).then((s) => ({ ...s, paper: false, size: N.SIZE, rays: N.RAYS })),
  'now-arm': () => scene(N.VIEW, (s) => onArm(s, N.tool(s))).then((s) => ({ ...s, paper: false, size: N.SIZE, rays: N.RAYS })),
  'now-other': () => scene(N.VIEW, (s) => onOther(s, N.tool(s))).then((s) => ({ ...s, paper: false, size: N.SIZE, rays: N.RAYS }))
};
