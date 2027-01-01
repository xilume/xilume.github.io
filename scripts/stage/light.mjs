/* The light of the five rooms. RoomLight is Moods (moods.mjs) with two moods more, kitchen and craft, and with one brightness for the whole room.

     const light = new RoomLight(renderer, scene);          puts the lamps and the environment map into the scene
     light.between('home', 'kitchen', 0.4, colour);         0: only the first mood, 1: only the second. colour (THREE.Color): mean colour of the worktop, which gives light back
     light.dim(0.6);                                        1: full light. The room goes down so that the work light on the wrist can be seen
     Object.assign(view.o, light.look);                     softness of the shadows, contrast and saturation, for view.mjs

   between() and dim() can be called in every frame. between() draws a new environment map only when something has changed, and gives back true then. The first use of a mood takes
   longer, because its own map is made then; light.map('kitchen') makes it ahead.
   The names are names of moods, not of rooms: MOOD in rooms.mjs says which mood a room has.
   In the film player.mjs writes its own lamps (LIGHT) over key, cards, arches and rim of all five moods before it makes a RoomLight. From the lists below and in moods.mjs the film
   keeps glow, window, pool, size, grade, the colours of fill, and a share of room.
   Units, angles and the meaning of each entry stand in moods.mjs. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { Moods, MOODS, NAMES } from './moods.mjs';

const ADDED = {
  /* a warm lamp over the worktop, warm light from the left as from under a cupboard, blue night from behind */
  kitchen: {
    key: { az: 34, el: 52, r: 2.0, w: 1.10, h: 0.84, c: [1, 0.87, 0.70], k: 16.0, soft: [0.14, 0.16], ramp: [0.9, 1, 1, 1] },
    arches: [
      { ang: 72, w: 14, from: -14, to: 122, ends: 14, c: [1, 0.91, 0.78], c2: [1, 0.84, 0.66], k: 9.5, tail: [32, 9, 0.12] },
      { ang: 110, w: 7, from: -138, to: -44, ends: 16, c: [1, 0.74, 0.46], c2: [0.44, 0.60, 1], k: 4.6, tail: [24, 12, 0.10] },
      { ang: 156, w: 7, from: -128, to: -40, ends: 32, c: [0.30, 0.52, 1], c2: [0.42, 0.60, 1], k: 4.2, tail: [12, 8, 0.10] },
      { ang: 158, w: 5, from: 30, to: 116, ends: 32, c: [1, 0.78, 0.52], c2: [1, 0.72, 0.44], k: 4.0, tail: [12, 8, 0.10] }
    ],
    cards: [{ az: -20, el: 5, r: 3.4, w: 4.4, h: 4.2, c: [0.86, 0.88, 1], k: 0.40, soft: [0.48, 0.34], ramp: [0.9, 1.1, 1.8, 0.65] }],
    room: [[0.0018, 0.0024, 0.0052], [0.0056, 0.0078, 0.0170], [0.0048, 0.0062, 0.0130]], glow: { az: 172, el: 4, k: [0.0300, 0.0270, 0.0380], tight: 7 },
    wall: { k: [0, 0, 0], az: 177, el: 2.5, size: [0.25, 0.01], soft: [0.05, 0.02], bars: [1, 1], dark: 0, lean: 0, keep: 1 },
    window: 0, pool: 0.60, rim: { az: -150, el: 32, c: [0.42, 0.60, 1], k: 0.5 }, fill: { sky: [0.15, 0.16, 0.25], ground: [0.05, 0.04, 0.03], k: 0.42 }, size: 0.11, grade: { contrast: 1.18, saturation: 1.0 }
  },
  /* soft: one large lamp, like a lamp with a paper shade. From behind comes cool light on the left and warm light on the right */
  craft: {
    key: { az: 46, el: 44, r: 2.2, w: 1.70, h: 1.30, c: [1, 0.92, 0.80], k: 11.5, soft: [0.16, 0.18], ramp: [0.95, 1, 1.05, 0.9] },
    arches: [
      { ang: 68, w: 17, from: -40, to: 124, ends: 16, c: [1, 0.95, 0.87], c2: [1, 0.86, 0.70], k: 8.5, tail: [32, 9, 0.14] },
      { ang: 112, w: 8, from: -142, to: -46, ends: 16, c: [0.52, 0.52, 1], c2: [0.70, 0.74, 1], k: 4.8, tail: [24, 12, 0.10] },
      { ang: 156, w: 7, from: -128, to: -40, ends: 32, c: [0.46, 0.52, 1], c2: [0.56, 0.64, 1], k: 4.2, tail: [12, 8, 0.10] },
      { ang: 158, w: 5, from: 30, to: 116, ends: 32, c: [1, 0.80, 0.56], c2: [1, 0.76, 0.50], k: 4.0, tail: [12, 8, 0.10] }
    ],
    cards: [{ az: -16, el: 6, r: 3.4, w: 4.5, h: 4.3, c: [1, 0.94, 0.94], k: 0.66, soft: [0.48, 0.34], ramp: [0.9, 1.1, 1.6, 0.7] }],
    room: [[0.0026, 0.0030, 0.0066], [0.0082, 0.0100, 0.0215], [0.0070, 0.0080, 0.0165]], glow: { az: 170, el: 5, k: [0.0420, 0.0340, 0.0520], tight: 6 },
    wall: { k: [0, 0, 0], az: 177, el: 2.5, size: [0.25, 0.01], soft: [0.05, 0.02], bars: [1, 1], dark: 0, lean: 0, keep: 1 },
    window: 0, pool: 0.45, rim: { az: -150, el: 34, c: [0.56, 0.62, 1], k: 0.5 }, fill: { sky: [0.22, 0.21, 0.30], ground: [0.07, 0.055, 0.045], k: 0.45 }, size: 0.15, grade: { contrast: 1.16, saturation: 1.0 }
  }
};
for (const [k, m] of Object.entries(ADDED)) if (!MOODS[k]) { MOODS[k] = m; NAMES.push(k); }          /* the order of NAMES is the order of the shares in light.w */

const V4 = () => new THREE.Vector4(1, 1, 1, 1);
export class RoomLight extends Moods {
  constructor(renderer, scene, o = {}) {
    super(renderer, scene, { centre: [0, 0, -0.08], bench: { x: 0, z: 0.05, w: 12, d: 0.50, y: 0 }, floor: -0.9, ...o });
    /* bench is the worktop: one slab through all rooms, its upper face at y = 0. The floor lies 0.9 m below it */
    this.room.visible = false;          /* behind the robot stand the pictures of rooms.mjs, so the backdrop and the floor of Moods stay hidden */
    /* a, b: the two moods that are mixed, m: the share of b, level: the brightness. With a = '' the next between() draws the environment map again: needed after the graphics card was lost */
    this.a = this.b = ''; this.m = 0; this.level = 1;
  }
  /* Moods has one map and one wall for every mood, but its mixer adds up three maps and its shader reads three walls. Never more than two moods are mixed, so the mixer gets the
     maps with the largest shares, and the lists of the walls are made long enough for apply() to write all of them. The constructor of Moods calls apply() before there is a level */
  apply(env) {
    if (!this.wide) {
      this.wide = true; const u = this.skyU, draw = this.mixer.draw.bind(this.mixer);
      for (const k of ['wallX', 'wallY', 'wallS', 'wallB']) while (u[k].value.length < NAMES.length) u[k].value.push(V4());
      while (u.wallK.value.length < NAMES.length) u.wallK.value.push(new THREE.Vector3());
      this.mixer.draw = (r, maps, w) => { const on = maps.map((_, i) => i).filter((i) => maps[i]).sort((a, b) => w[b] - w[a]).slice(0, 3); draw(r, on.map((i) => maps[i]), on.map((i) => w[i])); };
    }
    if (this.level === undefined) return super.apply(env);
    this.env = this.level; super.apply(env); this.scene.environmentIntensity = this.lights.rim.intensity = this.lights.fill.intensity = this.level;
  }
  between(a, b, mix, top) {
    if (a === this.a && b === this.b && Math.abs(mix - this.m) < 1e-4) return false; this.a = a; this.b = b; this.m = mix; if (top) this.top.copy(top);
    this.go = null; for (let i = 0; i < NAMES.length; i++) this.w[i] = (NAMES[i] === a ? 1 - mix : 0) + (NAMES[i] === b ? mix : 0); this.apply(true); return true;
  }
  /* Lamps, environment and the light from the worktop go down together, without a new environment map. In the film player.mjs then sets the key light again: it goes down less (keep in LIGHT) */
  dim(v) { if (Math.abs(v - this.level) < 1e-3) return; this.level = v; this.apply(false); }
}
