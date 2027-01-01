/* The film of the homepage as data: five rooms, one loop of 90.70 s. Nothing in here draws or keeps a time of its own: the same second always gives the same state. It also runs in Node.

     import * as F from './film.mjs';
     F.arm(F.RIGHT, 8)                               the right wrist at second 8: { p, a, f, tw, tool, ... }, see arm(). F.LEFT: the left one
     F.camera(8), F.head(8), F.lean(8), F.glow(8)    the camera, the head and the body of the robot, the light of the room
     F.world(8)                                      what has happened to the things on the five worktops
     F.reading('driver', 10)                         what the tool answers: "turn_now: 100 %"
     F.CALLS, F.CLICKS, F.ROLLS                      the calls to the tools, the clicks, the ways from room to room

   clock.mjs plays these tables. The modules of the rooms, things and words take their sizes and seconds from here. The page gets this module as `F` of the player: home.js reads ROOMS,
   LENGTH, CALLS, TOOLS, brings() and writes().
   Seconds and metres. Angles are radians for the camera and degrees for the head and for `tw`.

   Clocks. t in the functions is the second of the loop. Every key in ROOMS counts on the clock of its own room, `at` is second 0 of that room in the loop. At -2.45 the robot sets off
   to the room, at 0.35 it has come to rest there. So a room can be moved in the loop, or chosen by a visitor, and nothing in it changes.
   Frame of a room; it moves with the robot: origin on the worktop in the middle of the work place, +x to the viewer's right (the robot's own left), +y up, +z towards the viewer.

   A key of an arm is one gesture. It starts at t0, ends at t1 and runs through all its points without a stop, with one ease (see EASE). What it does not name stays as it is.
   Gestures may overlap: the later one takes over from wherever the earlier one is.
     p       where the middle of the mount face goes, the face between base and tool.  via: points on the way.  follow: a function of 0..1 in the place of p
     a, f    directions: where the tool points, and where its own +y looks
     tip     points for the working end; the wrist goes where it has to while the tool turns
     tw      twist of the base in degrees: -40 before the twist, 0 after it.  lock: this tool hangs on the wrist from t1 on.  tool: null: the wrist is bare
     hold, open, draw       see arm().  All other names are marks that tie a thing in the room to the gesture, see ROOMS
     e       where the elbow should be, for pose() only. The robot of the film finds its elbow by itself (arms.mjs)

   After a change run  node scripts/build-stage.mjs  and  node scripts/test-stage.mjs  in the root folder of the repository. The second one looks at the calls, at the reach, the joints and
   the speed of both arms, and at the direction of blade and lamp. It does not see whether two things touch: look at the picture for that. */

export const LENGTH = 90.70;           /* seconds of the loop */
export const STATION = 1.6;            /* from one work place to the next */
export const ROLL = 2.8;               /* seconds that the robot rolls from one to the next. START in clock.mjs is 0.35 - ROLL: change both together */
export const WALL = { w: 0.58, soft: 0.08, z: 1.25 };          /* the wall between two rooms passes close to the camera and wipes the picture. w: how thick it is (along x), soft: width of its soft edge, z: how far it stands in front of the work place */
export const SEAT = { x: 0.19, y: 0.22, z: -0.26 };          /* the two places at which the wrists take a tool, x for the left arm and -x for the right one. y, z: the line on which the mount faces of all tools in their holders lie */
/* A low bar at the back edge of the worktop, with one holder for each tool. A holder is a small fork: half a ring at the back, two straight arms to the front, so it is open to the top and to the front.
   It carries its tool from below, and its height makes up for the length of the tool: so all mount faces lie on one line, and every tool can be lifted straight up and then taken forward.
   RAIL: height and z of the axis of the bar, its radius, half its length.
   HOLD: how far below the mount face the tool rests. RING: half the width of the fork there; everything below is narrower. Both follow the shapes in tools.mjs.
   The soft gripper has nothing narrow below. It sits on a slim post that stands between its fingers and carries its palm: POST is the radius of that post */
export const RAIL = { y: 0.036, z: -0.309, r: 0.012, half: 0.70 };
/* the worktop, in z: front edge, where the work place ends at the back, the slot behind it into which long tools hang, the back edge behind the strip that carries the bar; thick: its thickness.
   rooms.mjs builds the worktop from a TOP of its own: change both together */
export const TOP = { front: 0.300, back: -0.195, slot: [-0.195, -0.282], end: -0.345, thick: 0.038 };
export const HOLD = { iron: 0.124, torch: 0.152, driver: 0.130, pipette: 0.167, knife: 0.205, glue: 0.134, soft: 0.0725 };
export const RING = { iron: 0.030, torch: 0.0265, driver: 0.0218, pipette: 0.0113, knife: 0.0174, glue: 0.0180 }, POST = { soft: 0.012 };
export const D = 0.1315;               /* wrist joint to mount face: 0.100 to the face of the flange, as in arms.mjs, and 0.0315 for the base, as in tools.mjs */
export const TW = 40;                  /* degrees of the twist, in the same direction on both wrists: clockwise, seen from above. TWIST in tools.mjs is the same angle: change both together */
/* x: middle of the body to a shoulder joint, y, z: where the shoulders are when `lean` is 0, L1: shoulder to elbow, L2: elbow to wrist. TEAM in arms.mjs repeats x, L1 and L2: change both together */
export const SHOULDER = { x: 0.19, y: 0.54, z: -0.477, L1: 0.345, L2: 0.325 };
export const POLE = [0.90, -0.40, -0.18], HIGH = [0.90, -0.10, -0.18];          /* for `e`: where the elbow should be, seen from the left shoulder; for the right arm x changes its sign. HIGH: for a tool that points down onto something high */
export const LEN = { iron: 0.124, torch: 0.152, driver: 0.235, pipette: 0.2504, knife: 0.440, glue: 0.200, soft: 0.1677 };          /* mount face to the working end, as tools.mjs builds the tools: change both together */

/* ---------- easing: share of the time -> share of the way ---------- */
const trap = (a, b = a) => (u) => { const v = 1 / (1 - a / 2 - b / 2); return u < a ? v * u * u / (2 * a) : u > 1 - b ? 1 - v * (1 - u) * (1 - u) / (2 * b) : v * (u - a / 2); };          /* constant speed v between a ramp at the start and one at the end; a, b: their shares of the time */
const even = trap(0.35);
const bez = (x1, y1, x2, y2) => (u) => {          /* like cubic-bezier() in CSS */
  let a = 0, b = 1, t = u;
  const B = (p, q, t) => 3 * (1 - t) * (1 - t) * t * p + 3 * (1 - t) * t * t * q + t * t * t;
  for (let i = 0; i < 24; i++) { t = (a + b) / 2; if (B(x1, x2, t) < u) a = t; else b = t; }
  return u <= 0 ? 0 : u >= 1 ? 1 : B(y1, y2, t);
};
export const EASE = {
  glide: (u) => u * u * u * (10 - 15 * u + 6 * u * u),          /* from rest to rest with the least jerk: for every free move of arms, camera and body */
  press: (u) => u * u * (3 - 2 * u),
  snap: bez(0.55, 0, 0.25, 1),                                   /* the twist: soft start, quick middle, firm stop. It must not go too far and back: the click is its end */
  work: trap(0.10),                                              /* constant speed with short ramps: the blade */
  iron: trap(0.25, 0.06),                                        /* the iron moves already when it comes down, has its working speed after a quarter of the time of a stroke, and goes up before it stops: it never stands on the cloth */
  line: trap(0.025),                                             /* constant speed almost from the first moment, because the bead of glue has to be even */
  away: (u, k = 3.47) => (k ** even(u) - 1) / (k - 1),           /* the camera goes into a near view or out of it: the picture grows or shrinks at an even pace. k: how many times wider it is at the end */
  lin: (u) => u
};
export const mix = (a, b, u) => a + (b - a) * u, mixV = (a, b, u) => a.map((v, i) => mix(v, b[i], u));
export const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp01 = (v) => Math.max(0, Math.min(1, v)), sum = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

/* ---------- where the work lies ---------- */
/* Room 1: a low wooden stool stands on the worktop. Its two front legs are loose and lean outward; each is held by one screw that goes in from above, through the seat.
   x, z: middle of the seat; w, d: its size; top: the height to which the end of the bit comes down with a screw. The seat itself is 3.8 mm higher, because the bit stands that deep in the cross of
   a screw, see stool.mjs. seat: its thickness; screws: [x, z] in the frame of the room, a front leg stands right under each screw;
   proud: how far a loose screw stands out; lean: how far a loose leg leans about its upper end, degrees, the foot goes outward; leg: thickness of a leg; back: z of the two firm legs at the back,
   their x is that of the front ones */
export const STOOL = { x: -0.005, z: -0.055, w: 0.26, d: 0.17, top: 0.150, seat: 0.022, screws: [[-0.095, 0.0], [0.085, 0.0]], proud: 0.009, lean: 9, leg: 0.028, back: -0.110 };
/* Room 2. xs, z: the four vials; foot: the height at which they stand; h, r: their height and radius; beaker: its [x, z]; deep: height of the tip of the pipette when it is in the beaker;
   fill: height of the liquid in a vial above the worktop, before and after */
export const VIALS = { xs: [-0.042, 0.006, 0.054, 0.102], z: 0.01, foot: 0.010, h: 0.052, r: 0.0165, beaker: [-0.135, 0.0], deep: 0.020, fill: [0.036, 0.0375] };
/* Room 3: two clips hold the left edge of the shirt, and the strokes of the iron go away from them. clips: their x; lie: how high the smooth cloth lies above the worktop, padded cover and shirt together;
   z: the work light and the last way of the iron count from here.
   LANE: a stroke of the iron. x0: x of the mount face where a stroke begins, ends: where each of the two strokes ends, z: the middle of the two lanes, which overlap by 10 mm;
   x1: where the way back from the first lane to the second one begins, 14 mm above the cloth */
export const CLOTH = { z: -0.05, clips: -0.236, lie: 0.0035 }, LANE = { x0: -0.090, x1: 0.125, ends: [0.125, 0.115], z: [-0.085, 0.005] };
/* Room 4. x, z: middle of the melon; board: height of the upper face of the board; a: half the length of the melon (along z), b: its radius; cuts: z of the two cuts, from the middle of the melon;
   wide: the board, from x to x and from z to z. Its left end stays clear of the handle of the knife, which is lower than the board at the end of a cut */
export const MELON = { x: 0.045, z: -0.105, board: 0.075, a: 0.098, b: 0.064, cuts: [0.064, 0.036], wide: [-0.040, 0.185, -0.140, 0.110] };
/* Room 5: a small wooden house gets its roof. The gable looks at the viewer, the ridge runs along z. x, z: middle of the house; w, d, h: outer size of its walls; wall: their thickness;
   line: height of the bead of glue, flat: the height that is left of it after the press.
   roof: x, z: where it waits beside the house, flat on the worktop; w, d: its size with the eaves; h: from its flat lower face to the ridge;
   chimney: [x of its axis, seen from the ridge; the height at which the fingertips hold it]; side: width of the square chimney; top: its upper end. Both heights count from the lower face of the roof.
   The chimney has to be this high: so the fingertips, open or closed, pass over the ridge */
export const HOUSE = { x: 0.0, z: -0.055, w: 0.12, d: 0.085, h: 0.085, wall: 0.010, line: 0.003, flat: 0.0015, roof: { x: 0.245, z: -0.055, w: 0.15, d: 0.115, h: 0.055, chimney: [0.022, 0.062], side: 0.022, top: 0.088 } };
/* The bead of glue runs along the middle of the walls of the house, without a gap: it begins on the back wall, goes round the far corner on the viewer's right, along that side, the front and the other side.
   bead(u): the point at the share u of its length, on the upper edge of the walls.  BEAD: x, z: half its width and depth, r: radius of its corners, arc: length of one corner;
   back, side, front, end: how much of each wall it takes, all: its whole length */
export const BEAD = (() => { const H = HOUSE, x = (H.w - H.wall) / 2, z = (H.d - H.wall) / 2, r = 0.008, arc = r * Math.PI / 2, back = 0.024, side = 2 * (z - r), front = 2 * (x - r), end = side - 0.028; return { x, z, r, arc, back, side, front, end, all: back + side + front + end + 3 * arc }; })();
export function bead(u) {
  const B = BEAD, H = HOUSE, { r } = B, X = B.x - r, Z = B.z - r, bow = (x, z, a) => [x + r * Math.cos(a), z + r * Math.sin(a)]; let s = clamp01(u) * B.all, q;
  if (s < B.back) q = [X - B.back + s, -B.z];
  else if ((s -= B.back) < B.arc) q = bow(X, -Z, s / r - Math.PI / 2);
  else if ((s -= B.arc) < B.side) q = [B.x, -Z + s];
  else if ((s -= B.side) < B.arc) q = bow(X, Z, s / r);
  else if ((s -= B.arc) < B.front) q = [X - s, B.z];
  else if ((s -= B.front) < B.arc) q = bow(-X, Z, Math.PI / 2 + s / r);
  else q = [-B.x, Z - (s - B.arc)];
  return [H.x + q[0], H.h, H.z + q[1]];
}
/* A finger of the soft gripper turns about one point. pivot, tip: that point and the fingertip as [distance from the axis, distance from the mount face].
   The others are values for `open`, half the gap between two opposite fingertips. rest: as the fingers hang by themselves, so the gripper waits in its holder; wide: over the melon; melon, chimney: when they hold it;
   ready: over the chimney.
   finger(open): turn: how far a finger is turned outward for this gap, radians, reach: how far the fingertips then are from the mount face */
export const FINGER = { pivot: [0.036, 0.070], tip: [0.0205, 0.1677], rest: 0.0205, wide: 0.0675, melon: 0.056, chimney: HOUSE.roof.side / 2, ready: 0.030 };
export function finger(open) { const [px, pz] = FINGER.pivot, x = FINGER.tip[0] - px, z = FINGER.tip[1] - pz, l = Math.hypot(x, z), turn = Math.asin((open - px) / l) - Math.atan2(x, z); return { turn, reach: pz - x * Math.sin(turn) + z * Math.cos(turn) }; }

export const UPRIGHT = -0.02;          /* `lean` between two jobs and during every change: the body stands 20 mm back, so that the elbows have room over the tools */
const down = [0, -1, 0], yOut = [1, 0, 0], yFront = [0, 0, 1], S = SEAT;
/* How a tool waits in its holder: mount face up, its own +y to the front. Two of them are turned: the nose of the iron looks to the viewer's right, where it will go. The edge of the knife looks to the left,
   so that a quarter turn is enough: it brings the blade level with its edge down. rest(tool, x): { p, a, f } of the mount face, in the frame of the room */
const REST = { iron: yOut, knife: [-1, 0, 0] };
export const rest = (tool, x) => ({ p: [x, S.y, S.z], a: down, f: REST[tool] || yFront });
const lamp = (at, a, dist) => { const n = norm(a); return { p: sum(at, n, -(dist + LEN.torch)), a: n }; };          /* the place of the work light. at: what it lights, a: the direction of its beam, dist: from the lens to that point */
const screwY = STOOL.top + STOOL.proud + LEN.driver;          /* height of the mount face when the bit is in the head of a loose screw */
const overV = VIALS.foot + VIALS.h + 0.009 + LEN.pipette, inB = VIALS.deep + LEN.pipette;          /* height of the mount face over a vial and in the beaker. The tip of the pipette stays 9 mm above a vial and never touches the liquid in it */
const flat = LEN.iron + CLOTH.lie;          /* height of the mount face when the sole lies on the cloth */
const cz = (i) => MELON.z + MELON.cuts[i], rind = (i) => MELON.board + MELON.b + MELON.b * Math.sqrt(1 - (MELON.cuts[i] / MELON.a) ** 2), edge = 0.0125;          /* cz: z of a cut, rind: height of the rind there, edge: from the axis of the knife to its cutting edge. The teeth in tools.mjs end 0.7 mm before that, and melon.mjs lifts the melon by as much */
/* The gripper holds the melon from the side of its own arm, from above and a little from behind. All four fingertips lie on the rind, nothing goes in, and the knife stays clear of them.
   offMelon: where it stands before it comes to the melon and after it has let go: 36 mm back, and a little higher */
const GRIP = { p: [MELON.x + 0.1524, MELON.board + 0.1325, MELON.z - 0.1356], a: [-0.7602, -0.3420, 0.5523], f: [0.6463, -0.4846, 0.5895] }, offMelon = sum(sum(GRIP.p, GRIP.a, -0.036), [-0.014, 0.041, 0]);
const KX = [MELON.x - 0.4040, MELON.x - 0.3890], DRAW = [0.036, 0.045], OUTER = 0;          /* The mount face of the knife during a cut: it goes to the right while it goes down. KX: its x at the end of each cut, DRAW: how far to the left it begins, OUTER: how much
             further to the left it is half way. From the middle of a cut on, the end of the blade comes out of the melon once in every stroke */
/* Whenever the blade turns, its tip stays low, about as high as the board, and the wrist comes down to it or rises from it: so it never points at the viewer.
   LIFTED: the knife still points down, its tip is over the worktop. SIDE: the blade lies level beside the melon, its tip towards it. HANGS: it points down again, beside the board.
   IN, OUT: the ways of the tip between them */
const LIFTED = [-S.x, S.y + 0.280, S.z + 0.055], side = (i) => [-0.032, 0.221, i ? -0.026 : -0.022], SIDE = (i) => sum(side(i), [-LEN.knife, 0, 0]), HANGS = [-0.235, 0.515, -0.130];
const IN = [[LIFTED[0], LIFTED[1] - LEN.knife, LIFTED[2]], [-0.165, 0.086, -0.165], [-0.100, 0.098, -0.095], [-0.056, 0.128, -0.050], side(0)], OUT = [side(1), [-0.056, 0.140, -0.050], [-0.094, 0.084, -0.080], [-0.166, 0.074, -0.110], [HANGS[0], HANGS[1] - LEN.knife, HANGS[2]]];
/* The glue gun leans back a little, so that the viewer sees its nozzle and the wrist bends less. nozzle(u, h): the mount face when the nozzle is h above the wall of the house, at the share u of the bead */
const lean5 = norm([0.06, -1, 0.22]), GAP = 0.002, nozzle = (u, h = GAP) => sum(sum(bead(u), [0, h, 0]), lean5, -LEN.glue);
/* the mount face of the gripper when its fingertips hold the chimney of a roof whose lower face is at [x, y, z] */
const RF = HOUSE.roof, held = finger(FINGER.chimney).reach, grab = (x, y, z) => [x + RF.chimney[0], y + RF.chimney[1] + held, z];
export const roofUnder = (mount) => [mount[0] - RF.chimney[0], mount[1] - RF.chimney[1] - held, mount[2]];          /* the way back: where the roof is while the gripper holds it */

/* the places of the work light. spot: on each of the two screws, row: on the vials, ahead: there it waits before it comes forward, over0 to over4: on the shirt */
const spot = STOOL.screws.map(([x, z]) => lamp([x, STOOL.top, z], [-0.78, -0.56, 0.16], 0.20));
const row = lamp([0.03, 0.042, VIALS.z - 0.035], [-0.815, -0.505, 0.27], 0.205), above = lamp([0.03, 0.042, VIALS.z - 0.035], [-0.26, -0.96, -0.03], 0.205);          /* above: the work light hangs over the vials while its word is read, and the forearm lies nearly level */
const over0 = lamp([0.015, 0.0, CLOTH.z + 0.015], [-0.76, -0.64, 0.16], 0.225), over1 = lamp([0.02, 0.0, CLOTH.z + 0.01], [-0.85, -0.50, 0.18], 0.30), over2 = lamp([0.05, 0.0, CLOTH.z + 0.035], [-0.85, -0.50, 0.18], 0.30), over3 = lamp([0.050, 0.0, CLOTH.z + 0.050], [-0.85, -0.50, 0.17], 0.30), over4 = lamp([-0.06, 0.0, CLOTH.z + 0.03], [-0.85, -0.50, 0.17], 0.32);
/* CARRY: how the wrists carry their tools when the robot rolls on: close to the body, tilted a little to the middle and to the front. In this pose they pass the wall.
   BARE: how they begin in a new room: the mount faces of the two bases turned towards the viewer, so that everybody sees a base in the place of a hand.
   The two arms never stand like mirror images, except in the click of both */
const CARRY = { right: { p: [-0.215, 0.40, -0.11], a: [0.22, -0.93, 0.28], f: yFront }, left: { p: [0.265, 0.335, -0.10], a: [-0.22, -0.93, 0.28], f: yFront } };
const HIGHER = { p: [-0.215, 0.455, -0.11], a: [0.22, -0.93, 0.28], f: yFront };          /* in the place of CARRY: above the stool, which passes under the tool when the robot rolls on */
const CLAW = { p: [0.285, 0.41, -0.11], a: [-0.14, -0.95, 0.28], f: yFront };          /* the same for the gripper: above the melon, and above the house */
const BLADE = { p: [-0.440, 0.505, -0.42], a: down, f: [-1, 0, 0] };          /* the same for the knife: it hangs down behind the bar, where nothing stands in its way while the robot rolls on */
const BARE = { right: { p: [-0.225, 0.43, -0.07], a: [0.10, -0.70, 0.70], f: yOut, e: POLE }, left: { p: [0.262, 0.350, -0.055], a: [-0.16, -0.68, 0.70], f: yFront, e: POLE } };
export const WIPE = { right: -0.90, left: -1.18 };          /* on the clock of the new room: the moment at which a wrist begins anew there, turned for its next tool; the left one goes first. These two times depend on WALL,
             STATION and ROLL: change them together */
/* How a wrist takes a tool, the same gestures on both arms: over the tool, press, twist by 40 degrees. The left arm is there first and waits for the right one; from the press on both move as one.
   o: other times than these: t0, t1: the way to the tool, p0, p1: the press, w0, w1: the twist. It ends with the click */
const change = (side, tool, o = {}) => {
  const x = side === 'right' ? -S.x : S.x, k = { ...(side === 'left' ? { t0: -1.12, t1: 0.48 } : { t0: -0.72, t1: 0.80 }), p0: 0.93, p1: 1.12, w0: 1.19, w1: 1.60, ...o };
  return [
    { t0: k.t0, t1: k.t1, p: [x, S.y + 0.012, S.z], via: [[x, S.y + 0.075, S.z + 0.055]], ease: 'glide' },
    { t0: +(k.t0 + 0.40).toFixed(2), t1: +(k.t1 - 0.20).toFixed(2), a: down, f: rest(tool).f, ease: 'glide' },
    { t0: k.p0, t1: k.p1, p: [x, S.y, S.z], ease: 'press' },
    { t0: k.w0, t1: k.w1, tw: 0, ease: 'snap', lock: tool }
  ];
};
/* A wrist at the beginning of a room. next: the tool that it takes there. The wrist is turned for it already, so that it only has to tilt on the way */
const bare = (side, next) => ({ t0: WIPE[side], t1: WIPE[side], tool: null, tw: -TW, open: FINGER.rest, hold: 0, ...BARE[side], f: rest(next).f });

/* ---------- the rooms ----------
   id: its name for pick() and in the events; at: its second 0 in the loop. When a room gets longer, `at` of all rooms after it and LENGTH grow by as much.  change: 'both': both arms take a tool here, 'right': only the right one, the left one keeps what it has.
   chip: name on the button; request: what a person asks for. index.html and zh-cn/index.html have the same words in their own text (data-rooms and the buttons): change them together.
   rack: every tool that waits in a holder of this room, [tool, x]. Those that the arms take stand first, at x = -SEAT.x and SEAT.x; rooms.mjs needs this order.  spare: x of the others.

   right, left: the gestures of the two arms, see the head. Their marks:
     screw: i, bit: i       this gesture drives screw i, the bit lands in the head of screw i
     draw, vial: i          the pipette fills or empties, into vial i
     lane: i                stroke i of the iron.  meets: so many seconds before the end of the gesture the sole reaches the crests of the creases
     cut: i                 cut i through the melon
     glue, press, roof      the bead is laid; the roof is pressed on; where the roof is from the start of this gesture on: 'hand' or 'house'
     touch                  what comes into contact at the end of this gesture. Only 'sole' has an effect, see world()
   camera  t: the point it looks at; w, h: metres round this point that must fit into the picture; az, el: from where, radians, 0, 0 is level from the front, az grows to the viewer's right, el upward;
           pw, ph: width and height for the narrow picture of a phone, go: how far it looks to the right and up from there; far: the wide picture FAR
   head    yaw, pitch: degrees; 0, 0 is straight ahead, yaw grows to the viewer's right, pitch upward.  lean: v: metres that the body leans towards the work.  glow: v: light of the room, 1 is full
   steps   the seconds at which the press, the twist and the lift begin, for the events of clock.mjs
   labels  what a tool is told in this room. arm, tool, t0, calls: [{ c: the second at which the call goes to the tool, fn: its function (left out: the first one of the tool), v: the value, on: the second at which the
           tool does it, and calm, word, set for a call that stands on the arm, see CALLS }]. `on` has to fit the gesture that needs it: the screw turns from `on` on */
export const ROOMS = [
  {
    id: 'bench', at: 0, change: 'both', spare: [-0.47], rack: [['driver', -S.x], ['torch', S.x], ['glue', -0.47]],
    chip: { en: 'Workshop', zh: '工作间' }, request: { en: 'Tighten the legs of this stool', zh: '把这张凳子的腿拧紧' },
    right: [
      ...change('right', 'driver', { t1: 0.95, p0: 1.10, p1: 1.30, w0: 1.38, w1: 1.80 }),
      { t0: 2.38, t1: 2.84, p: [-S.x, S.y + 0.04, S.z], ease: 'glide' },
      { t0: 2.50, t1: 3.48, p: [STOOL.screws[0][0], screwY + 0.027, STOOL.screws[0][1]], via: [[-S.x, 0.368, -0.222], [-0.165, 0.422, -0.115]], e: HIGH, ease: 'glide' },
      { t0: 3.36, t1: 3.78, p: [STOOL.screws[0][0], screwY, STOOL.screws[0][1]], ease: 'glide', bit: 0, touch: 'bit' },
      { t0: 9.27, t1: 10.47, p: [STOOL.screws[0][0], screwY - STOOL.proud, STOOL.screws[0][1]], ease: 'lin', screw: 0 },
      { t0: 10.49, t1: 11.42, p: [STOOL.screws[1][0], screwY, STOOL.screws[1][1]], via: [[STOOL.screws[0][0] + 0.010, screwY + 0.036, STOOL.screws[0][1]], [STOOL.screws[1][0] - 0.008, screwY + 0.036, STOOL.screws[1][1]]], ease: 'glide', bit: 1, touch: 'bit' },
      { t0: 11.72, t1: 13.77, p: [STOOL.screws[1][0], screwY - STOOL.proud, STOOL.screws[1][1]], ease: 'lin', screw: 1 },
      { t0: 14.02, t1: 15.52, ...HIGHER, via: [[0.045, screwY + 0.095, -0.010]], ease: 'glide' }
    ],
    left: [
      ...change('left', 'torch', { t1: 0.55, p0: 1.10, p1: 1.30, w0: 1.38, w1: 1.80 }),
      { t0: 2.38, t1: 2.70, p: [S.x, S.y + 0.035, S.z], ease: 'glide' },
      { t0: 2.52, t1: 3.30, p: spot[0].p, a: spot[0].a, f: yFront, via: [[S.x + 0.012, S.y + 0.095, S.z + 0.105]], ease: 'glide' },
      { t0: 10.44, t1: 11.49, p: spot[1].p, a: spot[1].a, ease: 'glide' },
      { t0: 15.08, t1: 16.26, ...CARRY.left, ease: 'glide' }
    ],
    camera: [
      { t0: -0.15, t1: 1.34, t: [-0.200, 0.226, -0.260], w: 0.265, h: 0.2445, az: 0.10, el: 0.10, pw: 0.252, ph: 0.200, ease: 'away' },
      { t0: 2.42, t1: 3.62, t: [-0.125, 0.269, -0.050], w: 0.80, h: 0.62, az: -0.12, el: 0.22, pw: 0.71, ph: 0.71, go: [0.008, 0.045], ease: 'away' },
      { t0: 8.56, t1: 9.56, t: [-0.074, 0.268, -0.010], w: 0.425, h: 0.38, az: -0.20, el: 0.17, pw: 0.44, ph: 0.44, go: [0, 0] },
      { t0: 10.39, t1: 11.59, t: [-0.012, 0.256, -0.040], w: 0.70, h: 0.55, az: -0.12, el: 0.22, pw: 0.66, ph: 0.57, go: [0.03, 0.020] },
      { t0: 14.02, t1: 14.76, t: [0.040, 0.120, -0.020], w: 0.50, h: 0.36, az: -0.14, el: 0.20, pw: 0.48, go: [0, 0] },
      { t0: 15.16, t1: 16.52, far: true }
    ],
    head: [{ t0: -0.90, t1: -0.10, yaw: 0, pitch: -42 }, { t0: 2.42, t1: 2.92, yaw: -2, pitch: -41 }, { t0: 6.80, t1: 7.10, yaw: -8, pitch: -47 }, { t0: 10.39, t1: 10.89, yaw: 6, pitch: -47 }, { t0: 15.08, t1: 15.68, yaw: 34, pitch: -30 }],
    lean: [{ t0: 2.52, t1: 3.78, v: 0.04 }, { t0: 14.02, t1: 15.52, v: UPRIGHT }],
    glow: [{ t0: -1.30, t1: -0.30, v: 0.90 }, { t0: 2.38, t1: 3.28, v: 0.60 }, { t0: 9.36, t1: 10.56, v: 0.45 }, { t0: 15.16, t1: 16.14, v: 0.80 }],
    steps: { t0: 0.85, press: 1.10, twist: 1.38, lift: 2.38, t1: 2.68, at: 'middle' },
    labels: [
      { arm: 'right', tool: 'driver', t0: 2.68, late: 7.54, t1: 14.27, pin: [0, 0.42, 'l'], calls: [{ c: 8.42, v: '100', on: 9.27, calm: 3.80, word: 4.80, set: 7.14, slow: 1.3 }, { c: 10.14, v: '0', on: 10.47 }, { c: 11.42, v: '100', on: 11.72 }, { c: 13.02, v: '0', on: 13.77, calm: 11.73, word: 12.20 }] },
      { arm: 'left', tool: 'torch', t0: 1.90, t1: 5.98, pin: [1, 0.42, 'r'], calls: [{ c: 1.80, v: '80', on: 1.98 }] }
    ]
  },
  {
    id: 'lab', at: 17.09, change: 'right', spare: [-0.47], rack: [['pipette', -S.x], ['driver', -0.47]],
    chip: { en: 'Lab', zh: '实验室' }, request: { en: 'Light these four vials and add dye', zh: '照亮这四个样品瓶，再加染料' },
    right: [
      bare('right', 'pipette'),
      ...change('right', 'pipette', { t1: 0.88, p0: 1.02, p1: 1.20, w0: 1.28, w1: 1.68 }),
      { t0: 1.90, t1: 2.46, p: [-S.x, S.y + 0.09, S.z], ease: 'glide' },
      { t0: 2.28, t1: 3.14, p: [VIALS.beaker[0], overV + 0.012, VIALS.beaker[1]], via: [[-S.x + 0.008, S.y + 0.115, S.z + 0.13]], ease: 'glide' },
      { t0: 6.54, t1: 7.02, p: [VIALS.beaker[0], inB, VIALS.beaker[1]], ease: 'glide', touch: 'tip' },
      { t0: 7.32, t1: 7.84, ease: 'glide', draw: 1 },
      { t0: 7.87, t1: 8.29, p: [VIALS.beaker[0], overV + 0.012, VIALS.beaker[1]], ease: 'glide' },
      { t0: 8.18, t1: 8.83, p: [VIALS.xs[0], overV, VIALS.z], via: [[-0.095, overV + 0.012, VIALS.z]], ease: 'glide' },
      { t0: 8.85, t1: 9.25, ease: 'glide', draw: 0.75, vial: 0 },
      { t0: 9.27, t1: 9.65, p: [VIALS.xs[1], overV, VIALS.z], ease: 'glide' },
      { t0: 9.67, t1: 10.07, ease: 'glide', draw: 0.5, vial: 1 },
      { t0: 10.09, t1: 10.47, p: [VIALS.xs[2], overV, VIALS.z], ease: 'glide' },
      { t0: 10.49, t1: 10.89, ease: 'glide', draw: 0.25, vial: 2 },
      { t0: 10.91, t1: 11.29, p: [VIALS.xs[3], overV, VIALS.z], ease: 'glide' },
      { t0: 11.31, t1: 11.71, ease: 'glide', draw: 0, vial: 3 },
      { t0: 11.80, t1: 13.27, ...CARRY.right, via: [[0.03, overV + 0.06, 0.0]], ease: 'glide' }
    ],
    left: [
      { t0: 0.10, t1: 1.80, p: above.p, a: above.a, f: yFront, ease: 'glide' },
      { t0: 6.40, t1: 7.40, p: row.p, a: row.a, f: yFront, ease: 'glide' },
      { t0: 12.56, t1: 13.70, p: [0.290, 0.425, -0.13], a: [0.40, -0.86, 0.32], f: yFront, ease: 'glide' }
    ],
    camera: [
      { t0: -0.50, t1: 1.02, t: [-0.165, 0.226, -0.260], w: 0.265, h: 0.2445, az: 0.0, el: 0.10, pw: 0.252, ph: 0.200 },
      { t0: 1.99, t1: 3.36, t: [0.120, 0.250, -0.080], w: 0.76, h: 0.60, az: 0.14, el: 0.20, pw: 0.70, ph: 0.57, go: [0.012, 0.012], ease: 'away' },
      { t0: 6.50, t1: 7.84, t: [0.008, 0.180, -0.010], w: 0.475, h: 0.35, az: 0.12, el: 0.13, pw: 0.46, ph: 0.46 },
      { t0: 7.84, t1: 11.74, t: [0.034, 0.160, -0.010], w: 0.46, h: 0.35, az: -0.08, el: 0.15, pw: 0.46, ph: 0.44, ease: 'lin' },
      { t0: 12.52, t1: 14.06, far: true }
    ],
    head: [{ t0: -0.50, t1: 0.20, yaw: -16, pitch: -42 }, { t0: 1.90, t1: 2.40, yaw: -8, pitch: -42 }, { t0: 3.28, t1: 3.58, yaw: 2, pitch: -47 }, { t0: 6.48, t1: 6.88, yaw: -10, pitch: -46 }, { t0: 8.84, t1: 11.54, yaw: 8, pitch: -46 }, { t0: 12.50, t1: 13.10, yaw: 34, pitch: -30 }],
    lean: [{ t0: 2.24, t1: 3.54, v: 0.035 }, { t0: 11.80, t1: 13.27, v: UPRIGHT }],
    glow: [{ t0: 2.04, t1: 3.24, v: 0.55 }, { t0: 6.50, t1: 7.80, v: 0.40 }],
    labels: [
      { arm: 'left', tool: 'torch', t0: 3.49, t1: 7.24, pin: [1, 0.72, 'r'], calls: [{ c: 5.48, v: '80', on: 6.30, calm: 3.40, word: 3.86 }] }
    ]
  },
  {
    id: 'home', at: 31.69, change: 'right', spare: [-0.47], rack: [['iron', -S.x], ['glue', -0.47]],
    chip: { en: 'Home', zh: '家里' }, request: { en: 'Iron this shirt', zh: '把这件衬衫熨平' },
    right: [
      bare('right', 'iron'),
      ...change('right', 'iron'),
      { t0: 2.18, t1: 2.74, p: [-S.x, S.y + 0.035, S.z], ease: 'glide' },
      { t0: 2.38, t1: 3.58, p: [LANE.x0, flat + 0.12, LANE.z[0]], via: [[-S.x + 0.004, S.y + 0.080, S.z + 0.10]], ease: 'glide' },
      { t0: 7.04, t1: 7.74, p: [LANE.x0, flat, LANE.z[0]], ease: 'glide', touch: 'sole', meets: 0.13 },
      { t0: 7.52, t1: 9.38, lane: 0, p: [LANE.ends[0], flat, LANE.z[0]], ease: 'iron' },
      { t0: 9.22, t1: 10.48, p: [LANE.x0, flat, LANE.z[1]], via: [[LANE.x1 - 0.012, flat + 0.014, LANE.z[0] + 0.010], [LANE.x0 + 0.015, flat + 0.014, LANE.z[1] - 0.010]], ease: 'glide', touch: 'sole', meets: 0.21 },
      { t0: 10.23, t1: 12.98, lane: 1, p: [LANE.ends[1], flat, LANE.z[1]], ease: 'iron' },
      { t0: 12.90, t1: 13.50, p: [0.030, flat + 0.120, CLOTH.z + 0.01], a: norm([0.34, -0.94, 0]), ease: 'glide' },
      { t0: 13.26, t1: 14.60, ...CARRY.right, ease: 'glide' }
    ],
    left: [
      { t0: -0.75, t1: 0.80, p: over0.p, a: over0.a, f: yFront, ease: 'glide' },
      { t0: 7.02, t1: 8.80, p: over2.p, a: over2.a, ease: 'glide' },
      { t0: 9.48, t1: 10.46, p: over1.p, a: over1.a, ease: 'glide' },
      { t0: 10.48, t1: 12.40, p: over3.p, a: over3.a, ease: 'glide' },
      { t0: 13.12, t1: 14.02, p: over4.p, a: over4.a, ease: 'glide' },
      { t0: 14.00, t1: 15.30, ...CARRY.left, ease: 'glide' }
    ],
    camera: [
      { t0: -0.45, t1: 1.02, t: [-0.165, 0.182, -0.263], w: 0.363, h: 0.32, az: 0, el: 0.0995, pw: 0.340, ph: 0.260 },
      { t0: 2.20, t1: 3.38, t: [-0.100, 0.232, -0.140], w: 0.74, h: 0.55, az: -0.08, el: 0.20, pw: 0.77, ph: 0.52, go: [-0.022, -0.024], ease: 'away' },
      { t0: 7.04, t1: 8.30, t: [-0.015, 0.135, -0.030], w: 0.48, h: 0.36, az: -0.30, el: 0.20, pw: 0.48, go: [0, 0] },
      { t0: 8.30, t1: 9.42, t: [0.045, 0.135, -0.030], w: 0.48, h: 0.36, az: -0.27, el: 0.20, pw: 0.48, go: [0, 0], ease: 'lin' },
      { t0: 9.42, t1: 10.30, t: [0.000, 0.108, -0.030], w: 0.66, h: 0.44, az: -0.22, el: 0.25, pw: 0.66, go: [-0.030, -0.015] },
      { t0: 10.30, t1: 12.86, t: [0.004, 0.105, -0.030], w: 0.69, h: 0.44, az: -0.18, el: 0.26, pw: 0.69, go: [-0.030, -0.015], ease: 'lin' },
      { t0: 13.94, t1: 15.30, far: true }
    ],
    head: [{ t0: -0.30, t1: 0.40, yaw: -18, pitch: -42 }, { t0: 2.18, t1: 2.68, yaw: -4, pitch: -41 }, { t0: 4.30, t1: 4.60, yaw: 0, pitch: -46 }, { t0: 7.02, t1: 7.42, yaw: -8, pitch: -46 }, { t0: 7.52, t1: 9.18, yaw: 8, pitch: -46 }, { t0: 9.28, t1: 10.28, yaw: -8, pitch: -47 }, { t0: 10.38, t1: 12.40, yaw: 8, pitch: -47 }, { t0: 13.70, t1: 14.30, yaw: 34, pitch: -30 }],
    lean: [{ t0: 2.54, t1: 3.58, v: 0.035 }, { t0: 10.21, t1: 12.40, v: 0.075 }, { t0: 13.04, t1: 14.60, v: UPRIGHT }],
    glow: [{ t0: -2.60, t1: -1.20, v: 0.62 }, { t0: -0.60, t1: 0.80, v: 0.50 }, { t0: 7.04, t1: 8.30, v: 0.38 }],
    steps: { t0: 0.85, press: 0.97, twist: 1.24, lift: 2.18, t1: 2.48, at: 'right' },
    labels: [
      { arm: 'right', tool: 'iron', t0: 2.48, late: 5.34, t1: 8.14, pin: [0, 0.42, 'l'], calls: [{ c: 5.92, v: '"on"', on: 6.72, calm: 2.99, word: 3.62, set: 4.63 }] },
      { arm: 'right', tool: 'iron', t0: 10.90, t1: 13.62, pin: [0, 0.42, 'l'], calls: [{ c: 11.86, v: '"off"', on: 12.61, calm: 10.28, word: 10.92 }] }
    ]
  },
  {
    id: 'kitchen', at: 47.59, change: 'both', spare: [0.475], rack: [['knife', -S.x], ['soft', S.x], ['glue', 0.475]],
    chip: { en: 'Kitchen', zh: '厨房' }, request: { en: 'Cut two slices off this melon', zh: '从这个瓜上切下两片' },
    right: [
      bare('right', 'knife'),
      ...change('right', 'knife'),
      { t0: 1.86, t1: 2.74, p: LIFTED, via: [[-S.x, S.y + 0.15, S.z + 0.014]], ease: 'glide' },
      { t0: 3.10, t1: 5.10, tip: IN, a: [1, 0, 0], f: down, ease: 'glide' },
      { t0: 7.59, t1: 8.20, p: [KX[0] - DRAW[0], rind(0) + edge, cz(0)], ease: 'glide', touch: 'blade' },
      { t0: 8.20, t1: 11.03, p: [KX[0], MELON.board + edge, cz(0)], via: [[KX[0] - OUTER, mix(rind(0), MELON.board, 0.52) + edge, cz(0)]], ease: 'work', cut: 0 },
      { t0: 11.05, t1: 11.51, p: [KX[1] - DRAW[1] - 0.026, rind(1) + edge + 0.016, cz(0) + 0.002], ease: 'glide' },
      { t0: 11.26, t1: 11.78, p: [KX[1] - DRAW[1], rind(1) + edge, cz(1)], ease: 'glide', touch: 'blade' },
      { t0: 11.78, t1: 14.86, p: [KX[1], MELON.board + edge, cz(1)], via: [[KX[1] - OUTER, mix(rind(1), MELON.board, 0.52) + edge, cz(1)]], ease: 'work', cut: 1 },
      { t0: 14.89, t1: 15.66, p: SIDE(1), ease: 'glide' },
      { t0: 18.04, t1: 19.54, tip: OUT, a: down, f: [-1, 0, 0], ease: 'glide' },
      { t0: 19.57, t1: 20.67, ...BLADE, via: [[-0.360, 0.512, -0.275]], ease: 'glide' }
    ],
    left: [
      bare('left', 'soft'),
      ...change('left', 'soft'),
      { t0: 1.86, t1: 2.60, p: [S.x, S.y + 0.112, S.z], ease: 'glide' },
      { t0: 2.32, t1: 3.30, p: offMelon, a: GRIP.a, f: GRIP.f, via: [[S.x + 0.030, S.y + 0.095, S.z + 0.040]], open: FINGER.wide, ease: 'glide' },
      { t0: 3.18, t1: 3.71, p: GRIP.p, ease: 'glide', hold: 1, open: FINGER.melon, touch: 'fingers' },
      { t0: 18.90, t1: 19.28, p: offMelon, ease: 'glide', hold: 0, open: FINGER.wide },
      { t0: 19.10, t1: 20.34, ...CLAW, ease: 'glide' }
    ],
    camera: [
      { t0: -0.35, t1: 1.00, t: [0, 0.190, -0.26], w: 0.60, h: 0.43, az: 0, el: 0.11, pw: 0.62 },
      { t0: 1.90, t1: 3.19, t: [-0.230, 0.270, -0.120], w: 0.80, h: 0.66, az: 0.30, el: 0.25, pw: 0.78, ph: 0.60, go: [-0.005, 0.010] },
      { t0: 7.60, t1: 9.10, t: [0.050, 0.165, -0.060], w: 0.46, h: 0.40, az: 0.36, el: 0.25, pw: 0.50, ph: 0.42, go: [0, 0] },
      { t0: 9.10, t1: 12.30, t: [0.060, 0.148, -0.060], w: 0.46, h: 0.40, az: 0.34, el: 0.28, pw: 0.50, ph: 0.42, go: [0, 0], ease: 'lin' },
      { t0: 13.50, t1: 15.15, t: [-0.215, 0.250, -0.080], w: 0.80, h: 0.66, az: 0.30, el: 0.25, pw: 0.78, ph: 0.62, go: [-0.005, 0.018], ease: 'away' },
      { t0: 18.06, t1: 19.42, t: [0.055, 0.115, -0.020], w: 0.46, h: 0.36, az: 0.05, el: 0.26, pw: 0.46, ph: 0.40, go: [0, 0] },
      { t0: 19.97, t1: 21.25, far: true }
    ],
    head: [{ t0: -0.90, t1: -0.10, yaw: 0, pitch: -42 }, { t0: 1.86, t1: 2.36, yaw: -2, pitch: -41 }, { t0: 4.80, t1: 5.10, yaw: 3, pitch: -46 }, { t0: 19.51, t1: 20.11, yaw: 34, pitch: -30 }],
    lean: [{ t0: 2.66, t1: 4.90, v: 0.086 }, { t0: 18.04, t1: 19.52, v: UPRIGHT }],
    glow: [{ t0: -1.20, t1: 0.00, v: 1 }],
    steps: { t0: 0.85, press: 0.97, twist: 1.24, lift: 1.86, t1: 2.16, at: 'middle' },
    labels: [
      { arm: 'right', tool: 'knife', t0: 2.16, late: 5.27, t1: 9.10, pin: [0, 0.66, 'l'], calls: [{ c: 6.57, v: '60', on: 7.37, calm: 5.12, word: 5.62 }] },
      { arm: 'right', tool: 'knife', t0: 15.84, t1: 18.24, pin: [0, 0.66, 'l'], calls: [{ c: 17.04, v: '0', on: 17.79, calm: 15.58, word: 16.06 }] }
    ]
  },
  {
    id: 'craft', at: 69.60, change: 'right', spare: [-0.47, 0.60], rack: [['glue', -S.x], ['driver', -0.47], ['torch', 0.60]],
    chip: { en: 'Crafts', zh: '手工' }, request: { en: 'Glue the roof on this house', zh: '把屋顶粘到小房子上' },
    right: [
      bare('right', 'glue'),
      ...change('right', 'glue'),
      { t0: 2.18, t1: 2.74, p: [-S.x, S.y + 0.080, S.z], ease: 'glide' },
      { t0: 2.38, t1: 3.54, p: nozzle(0, 0.035), a: lean5, e: HIGH, via: [[-0.140, 0.340, -0.205]], ease: 'glide' },
      { t0: 5.52, t1: 6.00, p: nozzle(0), ease: 'glide', touch: 'nozzle' },
      { t0: 8.12, t1: 14.56, follow: nozzle, ease: 'line', glue: true },
      { t0: 14.71, t1: 15.11, p: nozzle(1, 0.045), ease: 'glide' },
      { t0: 14.95, t1: 16.25, p: [-0.205, 0.40, -0.13], a: [0.20, -0.94, 0.26], f: yFront, e: POLE, ease: 'glide' }
    ],
    left: [
      { t0: -0.65, t1: 0.72, p: sum(grab(RF.x, 0, RF.z), [0, 0.045, 0]), a: down, f: yFront, e: HIGH, open: FINGER.ready, ease: 'glide' },
      { t0: 0.70, t1: 1.16, p: grab(RF.x, 0, RF.z), ease: 'glide' },
      { t0: 2.44, t1: 2.88, hold: 1, open: FINGER.chimney, ease: 'glide', touch: 'fingers' },
      { t0: 10.97, t1: 12.07, p: grab(RF.x + 0.010, 0.105, RF.z - 0.005), roof: 'hand', ease: 'glide' },
      { t0: 14.71, t1: 15.85, p: grab(HOUSE.x, HOUSE.h + 0.045, HOUSE.z), ease: 'glide' },
      { t0: 15.75, t1: 16.35, p: grab(HOUSE.x, HOUSE.h + HOUSE.line, HOUSE.z), ease: 'glide', touch: 'roof' },
      { t0: 16.65, t1: 16.80, p: grab(HOUSE.x, HOUSE.h + HOUSE.flat, HOUSE.z), ease: 'press', press: true },
      { t0: 17.12, t1: 17.39, p: sum(grab(HOUSE.x, HOUSE.h + HOUSE.flat, HOUSE.z), [0, 0.004, 0]), hold: 0, open: FINGER.ready, roof: 'house', ease: 'glide' },
      { t0: 17.33, t1: 18.25, p: [0.185, 0.405, -0.11], a: CLAW.a, e: POLE, via: [sum(grab(HOUSE.x, HOUSE.h + HOUSE.flat, HOUSE.z), [0.012, 0.085, -0.006])], ease: 'glide' },
      { t0: 18.68, t1: 19.90, ...CLAW, e: POLE, open: FINGER.wide, ease: 'glide' }
    ],
    camera: [
      { t0: -0.45, t1: 1.02, t: [-0.165, 0.152, -0.263], w: 0.363, h: 0.32, az: 0, el: 0.0995, pw: 0.340, ph: 0.260 },
      { t0: 2.20, t1: 3.38, t: [-0.045, 0.210, -0.115], w: 0.81, h: 0.57, az: 0.04, el: 0.24, pw: 0.77, go: [0, 0.018], ease: 'away' },
      { t0: 7.40, t1: 8.54, t: [0.012, 0.190, -0.055], w: 0.42, h: 0.36, az: 0.12, el: 0.36, pw: 0.42, ph: 0.42 },
      { t0: 8.54, t1: 11.34, t: [0.020, 0.154, -0.055], w: 0.40, h: 0.34, az: -0.03, el: 0.36, pw: 0.42, ph: 0.40, ease: 'lin' },
      { t0: 10.86, t1: 12.02, t: [-0.020, 0.215, -0.070], w: 0.82, h: 0.58, az: -0.08, el: 0.26, pw: 0.74, ease: 'away' },
      { t0: 14.73, t1: 16.13, t: [0.020, 0.155, -0.055], w: 0.58, h: 0.42, az: -0.14, el: 0.24, pw: 0.47, ph: 0.47, go: [0.012, 0.030] },
      { t0: 16.13, t1: 17.12, t: [0.012, 0.128, -0.055], w: 0.53, h: 0.36, az: -0.1, el: 0.23, pw: 0.46, ph: 0.43, go: [0.020, 0.045], ease: 'lin' },
      { t0: 17.20, t1: 18.20, t: [-0.030, 0.215, -0.090], w: 0.56, h: 0.47, az: -0.06, el: 0.20, pw: 0.54, ph: 0.50, go: [0.020, 0] },
      { t0: 19.00, t1: 20.30, far: true }
    ],
    head: [{ t0: -0.70, t1: 0.00, yaw: 18, pitch: -42 }, { t0: 1.40, t1: 1.89, yaw: -8, pitch: -42 }, { t0: 2.70, t1: 3.00, yaw: 4, pitch: -46 }, { t0: 5.54, t1: 5.84, yaw: 6, pitch: -47 }, { t0: 8.12, t1: 14.12, yaw: -7, pitch: -46 }, { t0: 14.56, t1: 14.96, yaw: 16, pitch: -45 }, { t0: 14.96, t1: 16.06, yaw: 2, pitch: -46 }, { t0: 18.60, t1: 19.20, yaw: 34, pitch: -30 }],
    lean: [{ t0: 2.38, t1: 3.54, v: 0.035 }, { t0: 17.24, t1: 18.24, v: UPRIGHT }],
    glow: [{ t0: -1.20, t1: 0.00, v: 0.95 }],
    labels: [
      { arm: 'right', tool: 'glue', t0: 2.14, late: 4.83, t1: 15.24, pin: [0, 0.42, 'l'], calls: [{ c: 4.63, fn: 'heat', v: '"on"', on: 5.30, calm: 2.94, word: 3.60 }, { c: 7.30, fn: 'feed', v: '50', on: 8.10, calm: 5.80, word: 6.37 }, { c: 13.70, fn: 'feed', v: '0', on: 14.45, calm: 12.06, word: 12.73 }] }
    ]
  }
];
/* The tools. fns: the functions that a tool brings; read: the reading with which it answers; unit, or words: ['off', 'on'] and at: over this level the second word counts, 0: it changes with the call;
   tau: how fast the tool follows a call, seconds. fn, read, unit, tau repeat the first function, for the tools that have only one. A tool that gets no call in the film has only its name */
const tool = (name, zh, fns) => { const [fn] = Object.keys(fns || {}), f = fn ? fns[fn] : {}; return { name, zh, ...(fns ? { fns, fn, read: f.read, unit: f.unit || '', tau: f.tau } : {}) }; };
export const TOOLS = {
  torch: tool('Work light', '工作灯', { light: { read: 'light_now', unit: '%', tau: 0.13 } }),
  iron: tool('Clothes iron', '熨斗', { heat: { read: 'heat_on', words: ['off', 'on'], at: 0, tau: 0.10 } }),
  driver: tool('Screwdriver', '电动螺丝刀', { turn: { read: 'turn_now', unit: '%', tau: 0.10 } }),
  knife: tool('Carving knife', '电动刀', { speed: { read: 'speed_now', unit: '%', tau: 0.12 } }),
  glue: tool('Glue gun', '热熔胶枪', { heat: { read: 'ready', words: ['no', 'yes'], at: 90, tau: 0.12 }, feed: { read: 'feed_now', unit: '%', tau: 0.10 } }),
  soft: tool('Soft gripper', '柔性夹爪'),
  pipette: tool('Pipette', '移液器')
};

/* ---------- the loop: the rooms on one clock ----------
   TIMES: the fields that hold a second.  later: the same key, dz seconds later.  string: the keys of one kind from all rooms in a row. The first keys of the first room come once more at the end,
   so that the loop closes */
const FAR = { t: [0.0, 0.378, -0.24], w: 1.16, h: 0.99, az: 0.0, el: 0.165 };
const TIMES = ['t0', 't1', 'press', 'twist', 'lift', 'c', 'on', 'late', 'calm', 'word', 'set'];
const later = (k, dz) => { const o = { ...k }; for (const q of TIMES) if (typeof o[q] === 'number') o[q] = +(o[q] + dz).toFixed(3); if (o.calls) o.calls = o.calls.map((c) => later(c, dz)); return o; };
const string = (name) => [...ROOMS.flatMap((R) => (R[name] || []).map((k) => ({ ...later(k, R.at), room: R.id }))), ...(ROOMS[0][name] || []).filter((k) => k.t0 < 0.5).map((k) => ({ ...later(k, LENGTH), room: ROOMS[0].id }))];
const START = -99;
const first = (side) => bare(side, ROOMS[0][side].find((k) => k.lock).lock);          /* a wrist as the first room needs it: before second 0 and again at the end of the loop */
export const RIGHT = [{ ...first('right'), t0: START, t1: START }, ...string('right')], LEFT = [{ ...first('left'), t0: START, t1: START }, ...string('left')];
for (const [keys, side] of [[RIGHT, 'right'], [LEFT, 'left']]) { keys.push({ ...later(first(side), LENGTH), room: ROOMS[0].id }); keys.sort((x, y) => x.t0 - y.t0); }
export const CAMERA = [{ t0: START, t1: START, ...FAR }, ...string('camera').map((k) => (k.far ? { ...k, ...FAR } : k))].map((k) => ({ ...k, pw: [k.pw || +(k.w * 0.80).toFixed(3), ...(k.go || [0, 0]), k.ph || k.h] }));          /* pw: the box for a phone: [width (0.80 of w if the key has no pw), how far it looks to the right and up from t, height] */
export const HEAD = [{ t0: START, t1: START, yaw: 34, pitch: -30 }, ...string('head')];
export const LEAN = [{ t0: START, t1: START, v: UPRIGHT }, ...string('lean')];
export const GLOW = [{ t0: START, t1: START, v: 0.95 }, ...string('glow')];
export const LABELS = string('labels').filter((k) => k.t0 < LENGTH);
/* The calls that end with a room: [room, arm, tool, function, value]. They come between two rooms and have no word on the arm */
for (const [id, arm, name, fn, v] of [['bench', 'left', 'torch', 'light', '0'], ['home', 'left', 'torch', 'light', '0'], ['craft', 'right', 'glue', 'heat', '"off"']]) {
  const i = ROOMS.findIndex((R) => R.id === id), t = +((i + 1 < ROOMS.length ? ROOMS[i + 1].at : LENGTH) + WIPE[arm]).toFixed(2); LABELS.push({ arm, tool: name, silent: true, room: id, t0: t, t1: t, pin: [], calls: [{ c: +(t - 0.01).toFixed(2), fn, v, on: t }] });
}
export const CALLS = LABELS.flatMap((l) => l.calls.map((c) => ({ ...c, fn: c.fn || TOOLS[l.tool].fn, arm: l.arm, tool: l.tool, silent: l.silent, room: l.room }))).sort((a, b) => a.c - b.c);
/* CALLS: every call in the order of time. A call with a word stands on the arm (words.mjs): from `calm` on nothing else moves, so its line may come; at `word` it stands complete; at `set` the range,
   turn(0–100), that came out of the base becomes the value, turn(100). Then it runs into the base, and the line is in just before `on`.
   This needs about 0.6 s from `calm` to `word`, and 1.7 s from the finished call to `on`. With less the line starts before `calm`, or the call folds before it has stood for one second (REST in words.mjs).
   SETS: seconds in which the range becomes the value.  stands(c): the second from which the finished call can be read. A call without a word: from c on */
export const SETS = 0.4, stands = (c) => (c.set ? c.set + SETS : c.word || c.c);
/* The same for a page that writes the calls beside the film. brings: the tool brings the function with its range, writes: the language model has written the value; the tool does it at `on` */
export const brings = (c) => (c.set ? c.word : c.word ? c.word - 0.35 : c.c), writes = (c) => c.set || c.word || c.c;
/* STEPS: press, twist and lift. CLICKS: the moments at which a twist ends and the tool hangs on the wrist, both: on both arms. ROLLS: the ways of the robot, from room to room; -1 and 5 stand for the last and the first room */
export const STEPS = ROOMS.filter((R) => R.steps).map((R) => later(R.steps, R.at));
export const CLICKS = ROOMS.map((R) => ({ t: +(R.at + R.right.find((k) => k.lock).t1).toFixed(2), both: R.change === 'both', room: R.id }));
export const ROLLS = [...ROOMS.map((R, i) => ({ t0: +(R.at + 0.35 - ROLL).toFixed(2), t1: +(R.at + 0.35).toFixed(2), from: i - 1, to: i })), { t0: +(LENGTH + 0.35 - ROLL).toFixed(2), t1: LENGTH + 0.35, from: ROOMS.length - 1, to: ROOMS.length }];
export const WIPES = [...ROOMS.slice(1).map((R) => R.at), LENGTH].map((q) => +(q - 1.05).toFixed(2));          /* the middle of each moment in which the wall fills the picture */

/* ---------- reading the tables ---------- */
/* from the direction a to the direction b, along the shortest way */
export function slerp(a, b, u) {
  const d = Math.max(-1, Math.min(1, dot(a, b))), th = Math.acos(d);
  if (th < 1e-4) return norm(mixV(a, b, u));
  return norm(a.map((v, i) => (Math.sin((1 - u) * th) * v + Math.sin(u * th) * b[i]) / Math.sin(th)));
}
/* a smooth line through points, at u = share of its length */
function along(pts, u) {
  if (pts.length === 2) return mixV(pts[0], pts[1], u);
  const N = 40, out = [], P = [pts[0].map((v, i) => 2 * v - pts[1][i]), ...pts, pts[pts.length - 1].map((v, i) => 2 * v - pts[pts.length - 2][i])];
  for (let s = 0; s < pts.length - 1; s++) for (let k = s ? 1 : 0; k <= N; k++) {
    const t = k / N, [a, b, c, d] = [P[s], P[s + 1], P[s + 2], P[s + 3]];
    out.push(b.map((_, i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t)));
  }
  let L = 0; const acc = [0];
  for (let i = 1; i < out.length; i++) { L += Math.hypot(...out[i].map((v, k) => v - out[i - 1][k])); acc.push(L); }
  const g = u * L; let i = 1; while (i < acc.length - 1 && acc[i] < g) i++;
  return mixV(out[i - 1], out[i], (g - acc[i - 1]) / Math.max(1e-9, acc[i] - acc[i - 1]));
}
/* how far a key is at t, 0..1: part as a share of its time, eased as a share of its way */
const part = (k, t) => (k.t1 > k.t0 ? clamp01((t - k.t0) / (k.t1 - k.t0)) : t >= k.t0 ? 1 : 0), eased = (k, t) => (EASE[k.ease] || EASE.glide)(part(k, t));
/* One gesture on top of the state s. s is where the earlier gesture is right now, so two gestures that overlap make no corner */
function gesture(s, k, u) {
  const e = (EASE[k.ease] || EASE.glide)(u), n = { ...s, doing: u < 1 ? k : null };
  if (k.tip) n.p = sum(sum(s.p, sum(along(k.tip, e), k.tip[0], -1)), sum(slerp(s.a, norm(k.a), e), s.a, -1), -LEN[s.tool]); else if (k.follow) n.p = k.follow(e); else if (k.p) n.p = u >= 1 ? k.p : k.via ? along([s.p, ...k.via, k.p], e) : mixV(s.p, k.p, e);
  if (k.a) n.a = slerp(s.a, norm(k.a), e);
  if (k.f) n.f = slerp(s.f, norm(k.f), e);
  if (k.e) n.e = slerp(s.e, norm(k.e), e);
  for (const q of ['tw', 'hold', 'open', 'draw']) if (k[q] !== undefined) n[q] = mix(s[q], k[q], e);
  if (k.lock && u >= 1) n.tool = k.lock;
  if (k.tool !== undefined) n.tool = k.tool;
  return n;
}
/* the state after every gesture, when it and all before it are over: arm() starts from there instead of from the first second */
const over = new WeakMap();
const done = (keys) => { let q = over.get(keys); if (!q) { let s = { p: keys[0].p, a: norm(keys[0].a), f: norm(keys[0].f), e: norm(keys[0].e || POLE), tw: keys[0].tw, tool: null, hold: 0, open: FINGER.rest, draw: 0, doing: null }, end = keys[0].t1; q = [{ end, s }]; for (let i = 1; i < keys.length; i++) { s = gesture(s, keys[i], 1); end = Math.max(end, keys[i].t1); q.push({ end, s }); } over.set(keys, q); } return q; };
/* One arm at second t; keys: RIGHT or LEFT. What comes back: p, a, f, e, tw: see the head of this file; tool: the name of the tool on the wrist, or null; draw: how full the pipette is, 0..1;
   hold: 1: the gripper holds something; open: half the gap between its fingertips; doing: the gesture that is going on */
export function arm(keys, t) {
  const q = done(keys); let a = 0, b = q.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (q[m].end <= t) a = m; else b = m - 1; }
  let s = q[a].s; for (let i = a + 1; i < keys.length && keys[i].t0 <= t; i++) s = gesture(s, keys[i], part(keys[i], t));
  return s;
}
/* the same for camera, head, body and light: the fields `names` at t */
const scalar = (keys, t, names) => {
  let s = { ...keys[0] };
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i]; if (k.t0 > t) break;
    const e = k.ease === 'away' ? EASE.away(part(k, t), k.w / s.w) : eased(k, t), n = { ...s };
    for (const q of names) n[q] = Array.isArray(k[q]) ? mixV(s[q], k[q], e) : mix(s[q], k[q], e);
    s = n;
  }
  return s;
};
/* Two still pictures of the first room. start: the second of the one that a wide page shows until the film moves, taken by the camera of the film. at: the second of the other one, with
   the tools on the wrists and the call on the arm: for a phone before the tap, a page with reduced motion or without WebGL, a shared link. desktop, phone: its cameras. still() of player.mjs draws it */
export const STILL = { start: 0, at: 7.90, desktop: { t: [-0.025, 0.382, -0.2], w: 0.98, h: 0.98, az: -0.14, el: 0.18 }, phone: { t: [0.005, 0.382, -0.2], w: 0.92, h: 0.98, az: -0.14, el: 0.18, alone: true } };          /* alone: the tools that only wait are left out, because the edge of this picture would cut through them */
/* the box of the camera for a phone, made from q = camera(t): narrower, because the picture is nearly square there and has no text on it */
export const phone = (q) => ({ ...q, alone: true, w: q.pw[0], h: q.pw[3], t: [q.t[0] + q.pw[1], q.t[1] + q.pw[2], q.t[2]] });
export const camera = (t) => scalar(CAMERA, t, ['t', 'w', 'h', 'az', 'el', 'pw']);
export const head = (t) => scalar(HEAD, t, ['yaw', 'pitch']);
export const lean = (t) => scalar(LEAN, t, ['v']).v;
export const glow = (t) => scalar(GLOW, t, ['v']).v;          /* light of the room, 1 is full. It goes down before the work light comes on */
/* how far the robot has rolled, metres: 0 in the first room, STATION in the second one */
export function roll(t) {
  let x = -1 * STATION;
  for (const r of ROLLS) { if (t < r.t0) break; x = mix(r.from, r.to, EASE.glide(clamp01((t - r.t0) / (r.t1 - r.t0)))) * STATION; }
  return x;
}
/* The thin blue line on the lower edge of the base: grow: the share of the edge that it covers, line: how strong it is, 0..1. At every other moment line is 0.
   At a click it grows with the twist to a ninth of the edge, closes all round within 0.12 s, stays until 0.52 s and fades within 0.2 s. It shines for 0.4 s when a tool brings its functions, just before the
   line goes up the arm (`calm`), and for 0.3 s when the end of a call has run into the base (`on`) */
export function sign(side, t) {
  const c = CLICKS.find((q) => (q.both || side === 'right') && t > q.t - 1 && t < q.t + 0.72), s = c && t - c.t, u = (v) => EASE.press(clamp01(v));
  if (c) return { grow: s < 0 ? clamp01(1 + arm(side === 'right' ? RIGHT : LEFT, t).tw / TW) / 9 : mix(1 / 9, 1, u(s / 0.12)), line: 1 - u((s - 0.52) / 0.2) };
  const k = CALLS.find((q) => q.set && q.arm === side && t > q.calm - 0.16 && t < q.calm + 0.24), o = k ? t - k.calm + 0.16 : 0; if (k) return { grow: 1, line: u(o / 0.1) * (1 - u((o - 0.2) / 0.2)) };
  const w = CALLS.find((q) => q.word && q.arm === side && t > q.on - 0.05 && t < q.on + 0.25), v = w ? t - w.on + 0.05 : 0;
  return { grow: 1, line: u(v / 0.05) * (1 - u((v - 0.14) / 0.16)) };
}
/* the value that a tool follows at t, with its short run-up: 0..100, "on" is 100. For a tool with two functions fn says which one */
const num = (v) => (v === '"on"' ? 100 : v === '"off"' ? 0 : Number(v));
export function level(name, t, fn) {
  const T = TOOLS[name] || {}, f = fn || T.fn, tau = T.fns && T.fns[f] ? T.fns[f].tau : 0.16; let v = 0, was = 0, at = null;
  for (const c of CALLS) if (c.tool === name && c.fn === f && c.on <= t) { if (at !== null) was = v + (was - v) * Math.exp(-(c.on - at) / tau); v = num(c.v); at = c.on; }
  const rest = at === null ? 0 : (was - v) * Math.exp(-(t - at) / tau); return Math.abs(rest) < 0.1 ? v : v + rest;
}
/* a reading in the form in which the tool sends it: reading('glue', t, 'heat') is "ready: no" and, when it is hot, "ready: yes" */
export function reading(name, t, fn) {
  const T = TOOLS[name], f = T.fns && T.fns[fn || T.fn]; if (!f) return '';
  const v = level(name, t, fn), last = CALLS.filter((c) => c.tool === name && c.fn === (fn || T.fn) && c.on <= t).pop();          /* at: see TOOLS */
  return `${f.read}: ${f.words ? f.words[+(f.at ? v > f.at : !!last && num(last.v) > 0)] : Math.round(v) + ' ' + f.unit}`;
}
/* a simple arm of two links at t, without joint limits: sh, el, w: shoulder, elbow and wrist joint, reach: from shoulder to wrist, s: the state from arm(). For a drawing without arms.mjs */
export function pose(name, t) {
  const sx = name === 'right' ? -1 : 1, s = arm(name === 'right' ? RIGHT : LEFT, t), L = lean(t), a = norm(s.a), w = sum(s.p, a, -D), sh = [sx * SHOULDER.x, SHOULDER.y - L * 0.25, SHOULDER.z + L];
  const dv = sum(w, sh, -1), len = Math.hypot(...dv), d = Math.min(SHOULDER.L1 + SHOULDER.L2 - 0.003, len), u = dv.map((v) => v / len), P0 = [sx * s.e[0], s.e[1], s.e[2]], k = dot(P0, u), e = norm(P0.map((v, i) => v - u[i] * k));
  const c = (SHOULDER.L1 ** 2 + d * d - SHOULDER.L2 ** 2) / (2 * d), h = Math.sqrt(Math.max(0, SHOULDER.L1 ** 2 - c * c));
  return { s, a, sh, el: sh.map((v, i) => v + u[i] * c + e[i] * h), w, reach: len };
}
/* ---------- the state of the rooms at t: what has happened to the things on the worktop ----------
   Every room lives on its own clock (clock(id, t)), from 30 s before its second 0 on, so everything in it is new again long before the robot comes back.
   A value moves only while the tool that moves it is in contact. The heads of stool.mjs, lab.mjs, shirt.mjs, melon.mjs and house.mjs say what the values mean */
const R0 = Object.fromEntries(ROOMS.map((R) => [R.id, R])), soft = (u) => EASE.press(clamp01(u));
export const clock = (id, t) => (((t - R0[id].at + 30) % LENGTH) + LENGTH) % LENGTH - 30;
const last = (keys, name, t, v0) => keys.reduce((v, k) => (k[name] === undefined || k.t0 > t ? v : mix(v, k[name], eased(k, t))), v0);
const key = (id, side, name, i) => R0[id][side].find((k) => (i === undefined ? k[name] !== undefined : k[name] === i));
const wobble = (s) => (s <= 0 || s > 0.7 ? 0 : 1.25 * Math.exp(-s / 0.13) * Math.sin(s * 40));          /* how a loose leg shakes, s seconds after the bit has landed: about 6 swings in a second, over after half a second */
const SOLE = { back: 0.112, full: 0.070 };          /* the sole of the iron has its full width from `back` behind its axis to `full` in front of it. SOLE in shirt.mjs has the same numbers: change both together */
const fall = (s) => (s <= 0 ? 0 : s >= 1 ? 1 : (Math.cosh(3.4 * s) - 1) / (Math.cosh(3.4) - 1));          /* a slice tips over: slowly at first, then quickly */
/* the drops of the pipette: one every 0.125 s, they fall freely from the tip to the liquid. FALL: how long that takes, seconds.
   lab.mjs draws a ring on the liquid at every quarter of a dose, which is every 0.10 s. It finds these moments from `vials` below and turns the curve of EASE.press back for that: change both together */
const DROP = { every: 0.125, from: VIALS.foot + VIALS.h + 0.009, g: 9.81 }, FALL = Math.sqrt(2 * (DROP.from - VIALS.fill[1]) / DROP.g);

export function world(t) {
  const b = clock('bench', t), l = clock('lab', t), h = clock('home', t), k = clock('kitchen', t), c = clock('craft', t), B = R0.bench, L = R0.lab, W = R0.home, K = R0.kitchen, C = R0.craft;
  const vial = [0, 1, 2, 3].map((i) => key('lab', 'right', 'vial', i)), now = vial.findIndex((v) => l >= v.t0 && l < v.t1), s = now < 0 ? 0 : (l - vial[now].t0) % DROP.every, y = DROP.from - DROP.g * s * s / 2;
  const down = W.right.filter((k) => k.touch === 'sole'), lane = (i) => { const q = key('home', 'right', 'lane', i), T = down[i].t1 - down[i].meets, x = (s) => mix(LANE.x0, LANE.ends[i], eased(q, s)), on = soft((h - T) / 0.18); return h < T ? [x(T), x(T)] : [x(T) - on * SOLE.back, x(h) + on * SOLE.full]; };          /* the smooth part of a lane, from x to x. At T the sole meets the crests of the creases and presses them down as it sinks. When it lies on the cloth, all under it is smooth, and the smooth part grows with the stroke */
  const cut = [0, 1].map((i) => key('kitchen', 'right', 'cut', i));
  const line = key('craft', 'right', 'glue'), up = key('craft', 'left', 'roof', 'hand'), set = key('craft', 'left', 'roof', 'house'), push = key('craft', 'left', 'press');
  const where = c < up.t0 ? 'table' : c < set.t0 ? 'hand' : 'house';
  return {
    light: level('torch', t) / 100,
    bench: { screw: [0, 1].map((i) => part(key('bench', 'right', 'screw', i), b)), shake: Math.max(-1, Math.min(1, B.right.reduce((v, q) => v + (q.bit === undefined ? 0 : wobble(b - q.t1)), 0))) },
    lab: { beaker: 1 - eased(key('lab', 'right', 'draw'), l), tip: last(L.right, 'draw', l, 0), vials: vial.map((v) => EASE.press(clamp01((l - v.t0 - FALL) / (v.t1 - v.t0)))), even: vial.map((v) => EASE.press(clamp01((l - v.t0 - FALL) / 1.15))), drop: now >= 0 && y > VIALS.fill[1] ? { i: now, y } : null },
    home: { flat: [lane(0), lane(1)], steam: 0, hot: level('iron', t) / 100 },
    kitchen: { cuts: cut.map((q) => eased(q, k)), pieces: cut.map((q) => fall((k - q.t1 + 0.05) / (q.cut ? 0.7 : 1.05))), hold: last(K.left, 'hold', k, 0), blade: Math.min(1, level('knife', t) / 60) },
    craft: { glue: eased(line, c), hot: level('glue', t, 'heat') / 100, roof: where, press: eased(push, c), hold: last(C.left, 'hold', c, 0),
      at: where === 'table' ? [RF.x, 0, RF.z] : where === 'house' ? [HOUSE.x, HOUSE.h + HOUSE.flat, HOUSE.z] : roofUnder(arm(LEFT, t).p) }
  };
}

/* how far the side of the base with the name (`wall` in tools.mjs) is turned on the wrist, so that the name looks at the viewer: degrees from 0 to 360, one value for each room and arm */
export const TURN = { bench: { right: 174, left: 177 }, lab: { right: 178, left: 171 }, home: { right: 99, left: 183 }, kitchen: { right: 258, left: 136 }, craft: { right: 184, left: 105 } };
