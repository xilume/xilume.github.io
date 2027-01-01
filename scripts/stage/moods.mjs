/* The light of a room as a list of lamps, called a mood. MOODS has three of them; light.mjs adds two more. Moods puts a mood, or a mixture of moods, into a scene:
   an environment map, three lights, and the values that all materials read about the room (`room` in materials.mjs).

     const moods = new Moods(renderer, scene, { centre: [0, 0, -0.08], bench: { x: 0, z: 0.05, w: 12, d: 0.5, y: 0 }, floor: -0.9 });
     moods.set('home');                     at once. Or moods.to('laboratory', 1), within one second, with moods.update(dt) in every frame
     Object.assign(view.o, moods.look);     softness of the shadows, contrast and saturation, for view.mjs. After every change

   The lamps are drawn into the environment map that all surfaces mirror. The same list is also added up in numbers: that gives strength and colour of the key light, and how much light the worktop
   gives back. So the lamp that is seen in a mirror, the light and the shadow always belong together. Between two moods everything is mixed with the same shares, the environment maps as well
   (texel by texel, in every size), so nothing jumps and no shader is compiled again.

   The film uses RoomLight (light.mjs), which is built on this class: its between() and dim() take the place of set, to, blend, update and dress. The film does not call focus, feet, rings and
   prepare either. Before RoomLight is made, player.mjs writes its own lamps (LIGHT) over key, cards, arches and rim of all moods.

   Options. bench means the worktop, here and in all names below, not the room with that name:
     centre        [x, y, z]: the middle of what is lit                     bench         the worktop, which gives light back. x, z: its middle, w, d: width and depth, y: its upper face
     floor         height of the floor, 0                                   top           mean colour of the worktop
     turn          turns all lamps about the upward axis, radians           environment   strength of the environment, the key light and the light from the worktop, 1
     size          pixels of the environment maps, 256; 128 needs a quarter of the memory
     reach         half a side of the shadow map of a plain WebGLRenderer, 1.15. view.mjs draws shadow maps of its own
   Metres. y is up, the camera looks from +z. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { room, Surface } from './materials.mjs';

const RAD = Math.PI / 180, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/* where a lamp hangs, seen from the middle: az turns from the camera (0) to the right (90) and to the back (180), el is the angle above the horizon, both in degrees; r: metres */
const polar = (az, el, r = 1) => V3(Math.sin(az * RAD) * Math.cos(el * RAD) * r, Math.sin(el * RAD) * r, Math.cos(az * RAD) * Math.cos(el * RAD) * r);

/* ---------- the moods ----------
   All angles in degrees. c: a colour, linear red, green and blue; k: its strength. Where there is no c, k is the colour itself.
   key      the lamp with the shadow, a card like those in cards
   cards    flat lamps. az, el, r: place, see polar; w, h: size in metres; soft: how far the edge fades, as shares of the size [across, up]; ramp: light at the left, right, lower and upper edge, as
            shares; panes: [across, up] panes of a window, with dark bars between them; roll: turned in its own plane
   arches   long soft boxes, bent round the line of sight. ang: the angle between arch and line, w: width of the arch; from, to: where it starts and ends, 0 is above, 90 right, -90 left;
            ends: how softly. A tube mirrors an arch as one unbroken line along its whole length, whichever way the tube leans. c, c2: colour at the start and at the end.
            tail: [inwards, outwards, share]: the glow beside the arch, which gives metal its gradient
   room     light of the room itself: from above, at eye level, from below
   glow     the light behind everything: az, el, k; tight: the larger, the smaller it is
   wall     what is far behind and out of focus, seen only in the backdrop and in the floor: az, el, k; size and soft as tangents [across, up]; bars: fields [across, up]; dark: how dark the bars
            between them are; lean: how far it leans over; keep: how much of the blue night stays in it, 1: all
   window   how much of the key light comes through a window with bars, 0..1          pool   how much of it falls into a round pool, 0..1
   rim      a weak light from behind          fill   a weak light from above (sky) and below (ground). Both are for the matt parts
   size     how large the key light looks: tangent of half its angle. It makes the shadows soft          grade   contrast and saturation of the finished picture (view.mjs) */
export const MOODS = {
  home: {
    key: { az: 66, el: 32, r: 2.7, w: 1.36, h: 1.80, c: [1, 0.84, 0.66], k: 18.0, soft: [0.05, 0.04], ramp: [1, 0.85, 1.15, 0.75], panes: [2, 3] },
    arches: [
      { ang: 70, w: 16, from: -8, to: 132, ends: 16, c: [1, 0.88, 0.72], c2: [1, 0.81, 0.60], k: 10, tail: [30, 9, 0.12] },
      { ang: 108, w: 8, from: -140, to: -28, ends: 18, c: [0.22, 0.45, 1], c2: [0.40, 0.58, 1], k: 5.0, tail: [26, 12, 0.10] },
      { ang: 156, w: 7, from: -128, to: -40, ends: 32, c: [0.22, 0.45, 1], c2: [0.34, 0.54, 1], k: 4.6, tail: [12, 8, 0.10] },
      { ang: 158, w: 5, from: 30, to: 116, ends: 32, c: [1, 0.72, 0.44], c2: [1, 0.66, 0.36], k: 4.2, tail: [12, 8, 0.10] }
    ],
    cards: [{ az: -22, el: 5, r: 3.4, w: 4.4, h: 4.2, c: [0.70, 0.79, 1], k: 0.36, soft: [0.48, 0.34], ramp: [0.9, 1.1, 1.9, 0.6] }],
    room: [[0.0014, 0.0022, 0.0062], [0.0036, 0.0072, 0.0225], [0.0030, 0.0056, 0.0165]], glow: { az: 172, el: 2, k: [0.0120, 0.0260, 0.0800], tight: 9 }, wall: { k: [0.350, 0.170, 0.056], az: 175.5, el: 3.4, size: [0.110, 0.080], soft: [0.036, 0.030], bars: [2, 2], dark: 0.42, lean: 0.42, keep: 0.15 },
    window: 1, pool: 0, rim: { az: -150, el: 30, c: [0.35, 0.55, 1], k: 0.5 }, fill: { sky: [0.10, 0.15, 0.32], ground: [0.05, 0.03, 0.02], k: 0.4 }, size: 0.09, grade: { contrast: 1.18, saturation: 1.0 }
  },
  workshop: {
    key: { az: 40, el: 46, r: 1.8, w: 1.12, h: 0.74, c: [1, 0.95, 0.88], k: 18.0, soft: [0.12, 0.16], ramp: [0.9, 1, 1, 1] },
    arches: [
      { ang: 74, w: 14, from: -58, to: 66, ends: 12, c: [0.94, 0.97, 1], c2: [1, 0.97, 0.92], k: 11, tail: [34, 9, 0.12] },
      { ang: 78, w: 9, from: 78, to: 134, ends: 10, c: [1, 0.96, 0.90], c2: [1, 0.96, 0.90], k: 8, tail: [26, 9, 0.12] },
      { ang: 112, w: 8, from: -140, to: -62, ends: 14, c: [0.26, 0.50, 1], c2: [0.46, 0.66, 1], k: 5.0, tail: [24, 12, 0.10] },
      { ang: 156, w: 7, from: -128, to: -40, ends: 32, c: [0.28, 0.52, 1], c2: [0.40, 0.60, 1], k: 4.4, tail: [12, 8, 0.10] },
      { ang: 158, w: 5, from: 30, to: 116, ends: 32, c: [0.92, 0.96, 1], c2: [0.86, 0.93, 1], k: 3.8, tail: [12, 8, 0.10] }
    ],
    cards: [{ az: -20, el: 5, r: 3.4, w: 4.4, h: 4.2, c: [0.84, 0.92, 1], k: 0.48, soft: [0.48, 0.34], ramp: [0.9, 1.1, 1.8, 0.65] }],
    room: [[0.0018, 0.0026, 0.0056], [0.0050, 0.0084, 0.0205], [0.0044, 0.0072, 0.0165]], glow: { az: 168, el: 4, k: [0.0200, 0.0350, 0.0820], tight: 6 }, wall: { k: [0.050, 0.066, 0.092], az: 177, el: 2.5, size: [0.250, 0.0065], soft: [0.050, 0.014], bars: [3, 1], dark: 0.92, lean: 0.03, keep: 1 },
    window: 0, pool: 0.85, rim: { az: -150, el: 34, c: [0.55, 0.72, 1], k: 0.55 }, fill: { sky: [0.15, 0.19, 0.28], ground: [0.04, 0.04, 0.05], k: 0.45 }, size: 0.12, grade: { contrast: 1.18, saturation: 0.98 }
  },
  laboratory: {
    key: { az: 32, el: 50, r: 2.4, w: 2.1, h: 1.4, c: [0.93, 0.97, 1], k: 8.8, soft: [0.10, 0.14], ramp: [0.9, 1, 0.9, 1] },
    arches: [
      { ang: 64, w: 17, from: -136, to: 136, ends: 14, c: [0.84, 0.93, 1], c2: [0.95, 0.98, 1], k: 6.5, tail: [30, 7, 0.16] },
      { ang: 155, w: 8, from: -128, to: -36, ends: 32, c: [0.60, 0.80, 1], c2: [0.74, 0.88, 1], k: 4.6, tail: [12, 8, 0.10] },
      { ang: 157, w: 6, from: 36, to: 120, ends: 32, c: [0.92, 0.97, 1], c2: [0.86, 0.94, 1], k: 4.2, tail: [12, 8, 0.10] }
    ],
    cards: [{ az: -10, el: 8, r: 3.4, w: 4.6, h: 4.4, c: [0.90, 0.96, 1], k: 1.3, soft: [0.48, 0.34], ramp: [0.9, 1.1, 1.4, 0.8] }],
    room: [[0.0046, 0.0074, 0.0138], [0.0140, 0.0230, 0.0430], [0.0110, 0.0180, 0.0330]], glow: { az: 170, el: 6, k: [0.0520, 0.0880, 0.1600], tight: 4.5 }, wall: { k: [0.050, 0.078, 0.120], az: 177, el: 1.8, size: [0.240, 0.085], soft: [0.045, 0.040], bars: [5, 1], dark: 0.55, lean: 0, keep: 1 },
    window: 0, pool: 0.35, rim: { az: -150, el: 40, c: [0.75, 0.88, 1], k: 0.6 }, fill: { sky: [0.30, 0.36, 0.46], ground: [0.07, 0.08, 0.10], k: 0.5 }, size: 0.20, grade: { contrast: 1.14, saturation: 0.98 }
  }
};
export const NAMES = Object.keys(MOODS);          /* its order is the order of the shares in moods.w. light.mjs adds its moods at the end */
/* The arches are there for lacquer and metal. Matt surfaces get only this share of their light, so that the key light keeps its shape on them */
const MATT = 0.16;

/* ---------- cards ---------- */
const CARD = /* glsl */`
varying vec2 u; uniform vec3 c; uniform vec4 ramp; uniform vec2 soft, panes, size;
void main() {
  vec2 e = smoothstep(vec2(0.), soft, u) * smoothstep(vec2(0.), soft, 1. - u); float a = e.x * e.y, g = mix(ramp.x, ramp.y, u.x) * mix(ramp.z, ramp.w, u.y);
  if (panes.x > 0.) { vec2 d = (.5 - abs(fract(u * panes) - .5)) * size / panes, w = vec2(.026); vec2 b = smoothstep(w * .7, w * 1.3, d + step(u, .5 / panes) * step(u * size, vec2(.03)) ); g *= mix(.03, 1., b.x * b.y); }
  gl_FragColor = vec4(c * g, a);
}`;
function frame(d) { const at = polar(d.az, d.el, d.r), z = at.clone().normalize().negate(), x = V3().crossVectors(V3(0, 1, 0), z).normalize(), y = V3().crossVectors(z, x); if (d.roll) { const c = Math.cos(d.roll * RAD), s = Math.sin(d.roll * RAD), x2 = x.clone().multiplyScalar(c).addScaledVector(y, s); y.multiplyScalar(c).addScaledVector(x, -s); x.copy(x2); } return { at, x, y, z }; }
function card(d) {
  const f = frame(d), m = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: CARD,
    uniforms: { c: { value: new THREE.Color(...d.c).multiplyScalar(d.k) }, ramp: { value: new THREE.Vector4(...(d.ramp || [1, 1, 1, 1])) }, soft: { value: new THREE.Vector2(...(d.soft || [0.1, 0.1])) }, panes: { value: new THREE.Vector2(...(d.panes || [0, 0])) }, size: { value: new THREE.Vector2(d.w, d.h) } } }));
  m.matrixAutoUpdate = false; m.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.at); m.matrixWorldNeedsUpdate = true; return m;
}
/* the empty room: the same gradient stands in the backdrop and in the environment map */
const SKY = /* glsl */`
uniform vec3 top, mid, low, glow, wallK[3]; uniform vec4 glowAt, wallX[3], wallY[3], wallS[3], wallB[3];
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 sky(vec3 d) {
  vec3 c = mix(low, mid, smoothstep(-.34, .02, d.y)); c = mix(c, top, smoothstep(.0, .5, d.y)); c += glow * exp((dot(d, glowAt.xyz) - 1.) * glowAt.w) * (1. - smoothstep(.10, .62, d.y));
  /* wall: the light of a window on a wall, a row of lamps, or a lit partition. One for each of the first three moods */
  for (int i = 0; i < 3; i++) { if (wallK[i].g <= 0.) continue; vec2 q = vec2(dot(d, wallX[i].xyz), dot(d, wallY[i].xyz)), h = wallS[i].xy, s = wallS[i].zw; if (dot(d, cross(wallX[i].xyz, wallY[i].xyz)) < 0.) continue; q.x += q.y * wallX[i].w; vec2 e = smoothstep(h + s, h - s, abs(q)), n = wallB[i].xy, g = abs(fract((q / h * .5 + .5) * n + .5) - .5) * 2. * h / n, b = 1. - wallB[i].z * smoothstep(vec2(.024), vec2(0.), g) * step(vec2(1.5), n); float k = e.x * e.y * b.x * b.y; c = mix(c, c * vec3(.75, .40, .10), sqrt(k) * (1. - wallB[i].w)) + wallK[i] * k; }
  return c;
}`;
const ARCH = /* glsl */`
uniform vec4 a0[AN], a1[AN], a2[AN]; uniform vec3 c0[AN], c1[AN]; uniform vec3 up, side;
vec3 arches(vec3 d) {
  vec3 s = vec3(0.); float phi = degrees(atan(dot(d, side), dot(d, up)));
  for (int i = 0; i < AN; i++) { float t = degrees(acos(clamp(dot(d, a0[i].xyz), -1., 1.))) - a0[i].w, w = a1[i].w * .5, e = 1.6, u = clamp((phi - a1[i].x) / (a1[i].y - a1[i].x), 0., 1.); float k = smoothstep(w + e, w - e, abs(t)) + a2[i].z * (t < 0. ? exp(t / a2[i].x) * smoothstep(-a0[i].w + 4., -a0[i].w + 46., t) : exp(-t / a2[i].y)); s += mix(c0[i], c1[i], u) * k * smoothstep(a1[i].x - a1[i].z, a1[i].x + a1[i].z, phi) * (1. - smoothstep(a1[i].y - a1[i].z, a1[i].y + a1[i].z, phi)); }
  return s;
}`;
const LOOK = polar(0, 9), UP = V3(0, 1, 0).addScaledVector(LOOK, -LOOK.y).normalize(), SIDE = V3().crossVectors(UP, LOOK);
const skyUniforms = () => ({ top: { value: V3() }, mid: { value: V3() }, low: { value: V3() }, glow: { value: V3() }, glowAt: { value: new THREE.Vector4() }, ...Object.fromEntries(['wallX', 'wallY', 'wallS', 'wallB'].map((k) => [k, { value: [0, 1, 2].map(() => new THREE.Vector4(1, 1, 1, 1)) }])), wallK: { value: [V3(), V3(), V3()] } });
/* The inside of a large ball with the gradient and the arches: this goes into the environment map. share: this much of the arches */
function surround(m, share = 1) {
  const v4 = (f) => m.arches.map((a) => new THREE.Vector4(...f(a))), v3 = (f) => m.arches.map((a) => V3(...f(a)));
  return new THREE.Mesh(new THREE.SphereGeometry(20, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, defines: { AN: m.arches.length }, uniforms: { ...skyUniforms(), up: { value: UP }, side: { value: SIDE }, a0: { value: v4((a) => [LOOK.x, LOOK.y, LOOK.z, a.ang]) }, a1: { value: v4((a) => [a.from, a.to, a.ends, a.w]) }, a2: { value: v4((a) => [a.tail[0], a.tail[1], a.tail[2], 0]) }, c0: { value: v3((a) => a.c.map((v) => v * a.k * share)) }, c1: { value: v3((a) => (a.c2 || a.c).map((v) => v * a.k * share)) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; ${SKY} ${ARCH} void main(){ vec3 v = normalize(d); gl_FragColor = vec4(sky(v) + arches(v), 1.); }` }));
}
/* Fine noise against steps in the dark gradients, only where the picture is written in display values. backdrop(): the ball behind everything, R metres, with the gradient and the wall, without the
   arches. It is an ordinary material with a piece of shader, so view.mjs treats it like all others */
const FINE = /* glsl */`
  gl_FragColor.rgb += step(.01, linearToOutputTexel(vec4(.0031308, .0031308, .0031308, 1.)).r) * (hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 7.7) - 1.) / 255.;`;
function backdrop(R) {
  const u = skyUniforms(), m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), key = 'moods.mjs backdrop';
  const f = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = 'varying vec3 vMd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMd = position;'); sh.fragmentShader = 'varying vec3 vMd;\n' + sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SKY).replace('#include <opaque_fragment>', 'gl_FragColor = vec4(sky(normalize(vMd)), 1.);').replace('#include <dithering_fragment>', '#include <dithering_fragment>' + FINE); };
  f.toString = () => key; m.onBeforeCompile = f; m.customProgramCacheKey = () => key; const o = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), m); o.userData.u = u; o.name = 'backdrop'; return o;
}

/* ---------- the same lamps in numbers ----------
   added() looks into 6000 directions, spread evenly over the sphere. dir: direction to the key light; key: the light from it on a surface that faces it; up: the light from everything else on a
   surface that faces upwards; wide: cosine of half the angle that the key light fills */
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const DIRS = Array.from({ length: 6000 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 6000, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function added(mood) {
  const list = [mood.key, ...mood.cards].map((d) => ({ d, ...frame(d) })), key = [], rest = [];
  const rad = 180 / Math.PI, arch = (q, out) => { const dv = V3(...q), c = Math.acos(Math.min(1, Math.max(-1, dv.dot(LOOK)))) * rad, phi = Math.atan2(dv.dot(SIDE), dv.dot(UP)) * rad; for (const a of mood.arches) { const t = c - a.ang, k = (smooth(a.w / 2 + 1.6, a.w / 2 - 1.6, Math.abs(t)) + a.tail[2] * (t < 0 ? Math.exp(t / a.tail[0]) * smooth(4, 46, c) : Math.exp(-t / a.tail[1]))) * smooth(a.from - a.ends, a.from + a.ends, phi) * (1 - smooth(a.to - a.ends, a.to + a.ends, phi)) * a.k, u = Math.min(1, Math.max(0, (phi - a.from) / (a.to - a.from))); for (let i = 0; i < 3; i++) out[i] += MATT * k * mix(a.c[i], (a.c2 || a.c)[i], u); } };
  for (const q of DIRS) {
    const y = q[1], rm = mood.room, a = smooth(-0.34, 0.02, y), b = smooth(0, 0.5, y), c = [0, 1, 2].map((i) => mix(mix(rm[2][i], rm[1][i], a), rm[0][i], b)), kc = [0, 0, 0]; let isKey = 0; arch(q, c);
    list.forEach((f, n) => {
      const dn = -(q[0] * f.z.x + q[1] * f.z.y + q[2] * f.z.z); if (dn < 1e-3) return; const t = f.d.r / dn, px = q[0] * t - f.at.x, py = q[1] * t - f.at.y, pz = q[2] * t - f.at.z, u = (px * f.x.x + py * f.x.y + pz * f.x.z) / f.d.w + 0.5, v = (px * f.y.x + py * f.y.y + pz * f.y.z) / f.d.h + 0.5; if (u < 0 || u > 1 || v < 0 || v > 1) return;
      const s = f.d.soft || [0.1, 0.1], rp = f.d.ramp || [1, 1, 1, 1], e = smooth(0, s[0], u) * smooth(0, s[0], 1 - u) * smooth(0, s[1], v) * smooth(0, s[1], 1 - v), g = f.d.k * mix(rp[0], rp[1], u) * mix(rp[2], rp[3], v) * (f.d.panes ? 0.9 : 1);
      for (let i = 0; i < 3; i++) { if (n === 0) { kc[i] = f.d.c[i] * g * e; } else { c[i] = mix(c[i], f.d.c[i] * g, e); kc[i] *= 1 - e; } } if (n === 0) isKey = e;
    });
    if (isKey > 0) key.push([q, kc]); rest.push([q, c]);
  }
  const at = (l, n) => { const o = [0, 0, 0]; for (const [q, c] of l) { const k = q[0] * n.x + q[1] * n.y + q[2] * n.z; if (k > 0) for (let i = 0; i < 3; i++) o[i] += c[i] * k; } return o.map((v) => v * 4 * Math.PI / DIRS.length); };
  const dir = V3(); for (const [q, c] of key) dir.addScaledVector(V3(...q), c[1]); dir.normalize(); let cos = 0; for (const [q, c] of key) cos += (q[0] * dir.x + q[1] * dir.y + q[2] * dir.z) * c[1]; cos /= key.reduce((s, k) => s + k[1][1], 0) || 1;
  return { dir, key: at(key, dir), up: at(rest, V3(0, 1, 0)), wide: Math.max(0.5, 2 * cos - 1) };
}

/* ---------- one environment map mixed from three ----------
   The maps have the form that THREE.PMREMGenerator makes: a cube in several sizes, each size for one roughness, the smallest for matt surfaces. A mixture is drawn on the graphics card, every size
   with the same shares. FACES: for each side of the cube its direction across, its direction up and its middle */
const FACES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]].map((f) => new THREE.Matrix3().set(f[0][0], f[1][0], f[2][0], f[0][1], f[1][1], f[2][1], f[0][2], f[1][2], f[2][2]));
class Mixer {
  constructor(size) {
    this.levels = Math.log2(size) - 3; this.size = size;
    const t = this.target = new THREE.WebGLCubeRenderTarget(size, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
    for (let i = 0; i <= this.levels; i++) t.texture.mipmaps.push({ width: size >> i, height: size >> i }); t.texture.name = 'mood'; t.texture.isPMREMTexture = true;
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { a: { value: null }, b: { value: null }, c: { value: null }, w: { value: V3() }, lod: { value: 0 }, face: { value: null } }, vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 u; uniform samplerCube a, b, c; uniform vec3 w; uniform float lod; uniform mat3 face; void main(){ vec3 d = face * vec3(u, 1.); vec3 s = vec3(0.); if (w.x > 0.) s += w.x * textureLod(a, d, lod).rgb; if (w.y > 0.) s += w.y * textureLod(b, d, lod).rgb; if (w.z > 0.) s += w.z * textureLod(c, d, lod).rgb; gl_FragColor = vec4(s, 1.); }' });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  /* draws size number l of the target t, n pixels wide, out of three maps with three shares. lod: the size of the maps that is read. quiet() leaves the renderer as it was */
  level(r, t, n, l, maps, w, lod) {
    const u = this.mat.uniforms, some = maps.find((m) => m); u.a.value = maps[0] || some; u.b.value = maps[1] || some; u.c.value = maps[2] || some; u.w.value.set(maps[0] ? w[0] : 0, maps[1] ? w[1] : 0, maps[2] ? w[2] : 0);
    t.viewport.set(0, 0, n, n); t.scissor.set(0, 0, n, n); u.lod.value = lod; for (let f = 0; f < 6; f++) { u.face.value = FACES[f]; r.setRenderTarget(t, f, l); r.render(this.scene, this.cam); }
  }
  quiet(r, f) { const was = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel(), clear = r.autoClear, sh = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; f(); r.setRenderTarget(was, face, mip); r.autoClear = clear; r.shadowMap.autoUpdate = sh; r.shadowMap.needsUpdate = need; }
  copy(r, from, to) { this.quiet(r, () => this.level(r, to, 8, 0, [from], [1], this.levels)); }
  draw(r, maps, w) {
    const t = this.target, full = maps.map((m) => m && m.full.texture), low = maps.map((m) => m && m.low.texture);
    this.quiet(r, () => { for (let l = 0; l < this.levels; l++) this.level(r, t, this.size >> l, l, full, w, l); this.level(r, t, 8, this.levels, low, w, 0); }); t.viewport.set(0, 0, this.size, this.size); t.scissor.set(0, 0, this.size, this.size);
  }
}

/* ---------- */
export class Moods {
  constructor(renderer, scene, o = {}) {
    this.r = renderer; this.scene = scene; const c = this.centre = V3(...(o.centre || [0, 0.3, 0])), b = this.bench = o.bench || null, reach = this.reach = o.reach || 1.15, fl = this.floorY = o.floor || 0; this.env = o.environment || 1; this.turn = o.turn || 0;
    this.sum = {}; for (const k of NAMES) this.sum[k] = added(MOODS[k]);
    this.top = new THREE.Color(o.top === undefined ? 0x161c28 : o.top);          /* mean colour of the worktop: it colours the light that comes back */
    /* maps: the environment maps, one for each mood, made when the mood is first needed */
    this.maps = {}; this.mixer = new Mixer(this.size = o.size || 256); scene.environment = this.mixer.target.texture; scene.environmentIntensity = this.env;
    /* The lights: the key with its shadow, a weak rim and a weak fill for matt parts. view.mjs takes the first directional light with castShadow for the key light. The values of key.shadow are for a
       plain WebGLRenderer, view.mjs does not read them */
    const key = new THREE.DirectionalLight(0xffffff, 1), rim = new THREE.DirectionalLight(0xffffff, 0), hemi = new THREE.HemisphereLight(0xffffff, 0, 0); key.name = 'key'; rim.name = 'rim'; hemi.name = 'fill';
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); const s = key.shadow.camera; s.left = s.bottom = -reach; s.right = s.top = reach; s.near = 0.4; s.far = 6; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 3.2;
    key.target.position.copy(c).y += 0.12; scene.add(key, key.target, rim, rim.target, hemi); rim.target.position.copy(c); this.lights = { key, rim, fill: hemi };
    /* backdrop and floor. light.mjs hides both */
    const g = this.room = new THREE.Group(); g.name = 'room'; this.dome = backdrop(12); this.dome.position.copy(c); this.dome.renderOrder = 10; this.dome.frustumCulled = false; const su = this.skyU = this.dome.userData.u;
    this.floorM = new Surface({ color: 0x0c1630, roughness: 0.40, mt: { kind: 'floor', A: [0.035, 0.05, 0.9, 4.2], B: [1.3, 0, 0, 0], C: [c.x, c.y, c.z, 12], flags: ['MT_FLOOR'] } }); this.floorM.name = 'floor'; this.floorM.mt.more = { uniforms: su, head: SKY, last: FINE };
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(6, 96), this.floorM); this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(c.x, fl, c.z); this.floor.receiveShadow = true; this.floor.renderOrder = 9; this.floor.name = 'floor'; g.add(this.dome, this.floor); scene.add(g);
    /* The quiet side, for a headline on the left of the picture. player.mjs shows it only when a headline stands on the canvas (veil.visible). First comes a lid of night, right in front of the eye:
       what is behind it is never calculated. At the end comes the veil, which leads from the lid to the full picture and takes some light from its upper edge. x: where the veil begins and ends, as
       shares of the width. night is the colour of STANDARD.background in view.mjs: change both together */
    const night = { value: new THREE.Color(0x010611) }, x = { value: new THREE.Vector4(0.27, 0.47, 0, 0) }, sheet = (p, i) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(i); return q; };
    this.veil = new THREE.Mesh(sheet([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0.8, 0, 2, 0.8, 0, 2, 1, 0, 1, 1, 0], [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { night, x },
      vertexShader: 'varying vec2 u; uniform vec4 x; void main(){ u = vec2(position.x < .5 ? x.x : position.x < 1.5 ? x.y : 1., position.y); gl_Position = vec4(u * 2. - 1., 0., 1.); }',
      fragmentShader: `varying vec2 u; uniform vec3 night; uniform vec4 x; void main(){ float k = pow(smoothstep(x.x, x.y, u.x), 1.6) * mix(1., .55, smoothstep(.80, 1., u.y)); gl_FragColor = vec4(night, 1.);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * (1. - k), k); }` }));
    /* BackSide, and its triangles are turned to fit: for view.mjs a thing with BackSide is not solid, so the lid gets into no picture of depth and throws no shadow */
    this.lid = new THREE.Mesh(sheet([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], [0, 2, 1, 0, 3, 2]), new THREE.ShaderMaterial({ side: THREE.BackSide, depthFunc: THREE.AlwaysDepth, toneMapped: false, uniforms: { night, x }, vertexShader: 'uniform vec4 x; void main(){ gl_Position = vec4(position.x * x.x * 2. - 1., position.y * 2. - 1., -.99999, 1.); }',
      fragmentShader: `uniform vec3 night; void main(){ gl_FragColor = vec4(night, 1.);
        #include <colorspace_fragment>
      }` }));
    this.lid.renderOrder = -1e6; this.veil.renderOrder = 1e6; this.lid.name = 'lid'; this.veil.name = 'veil'; this.lid.frustumCulled = this.veil.frustumCulled = false; this.lid.raycast = this.veil.raycast = () => {}; this.veil.add(this.lid); scene.add(this.veil);
    this.w = NAMES.map(() => 0); this.w[0] = 1; this.go = null; this.apply(true);
  }
  /* The environment map of one mood, made at the first call: full for what mirrors, low for matt surfaces. After the graphics card was lost delete all entries of maps, then they are made again */
  map(k) {
    if (this.maps[k]) return this.maps[k];
    const m = MOODS[k], r = this.r, pm = this.pm || (this.pm = new THREE.PMREMGenerator(r)), tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    const film = (share) => { const s = new THREE.Scene(), d = surround(m, share), u = d.material.uniforms; this.sky(u, m); if (share < 1) for (const q of [u.top, u.mid, u.low, u.glow, ...u.c0.value.map((value) => ({ value })), ...u.c1.value.map((value) => ({ value }))]) { const v = q.value, l = 0.3 * v.x + 0.55 * v.y + 0.15 * v.z; v.lerp(V3(l * 1.08, l, l * 0.92), 0.5); } s.add(d); [m.key, ...m.cards].forEach((q, i) => { const p = card(q); p.renderOrder = i + 1; s.add(p); }); s.rotation.y = this.turn; s.updateMatrixWorld(true); const t = pm.fromScene(s, 0, 0.1, 60, { size: this.size }); s.traverse((q) => { if (q.isMesh) { q.geometry.dispose(); q.material.dispose(); } }); return t; };
    /* The smallest size is the light for matt surfaces. It comes from a second picture, with weaker arches and a paler room, of which only this size is kept */
    const full = film(1), weak = film(MATT), low = new THREE.WebGLCubeRenderTarget(8, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, generateMipmaps: false }); this.mixer.copy(r, weak.texture, low); weak.dispose(); r.toneMapping = tm;
    return (this.maps[k] = { full, low });
  }
  sky(u, m) { u.top.value.set(...m.room[0]); u.mid.value.set(...m.room[1]); u.low.value.set(...m.room[2]); u.glow.value.set(...m.glow.k); const g = polar(m.glow.az, m.glow.el); u.glowAt.value.set(g.x, g.y, g.z, m.glow.tight); }
  /* only for a plain WebGLRenderer: puts the whole shadow map on the part that is in the picture. p: its middle, r: how far it goes, metres */
  focus(p, r = 1.15) { const t = this.lights.key.target.position, c = this.lights.key.shadow.camera; t.set(p.x, p.y, p.z); r = Math.max(0.12, Math.min(this.reach, r)); if (Math.abs(c.right - r) > 1e-4) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); } const s = this.lights.key.shadow; s.normalBias = 0.0012 + r * 0.004; s.bias = -0.0001 - r * 0.0003; this.apply(false); }
  /* round things that stand on the floor and are mirrored in it, at most four: [x, z, radius, height] in metres. colour: one for all */
  feet(list = [], colour) { room.mtPost.value.forEach((v, i) => { const p = list[i]; if (p) v.set(...p); else v.set(0, 0, 0, 0); }); if (colour) { const c = new THREE.Color(colour); room.mtPostC.value.set(c.r, c.g, c.b); } }
  /* rings of light that shine on what is next to them, at most four: the meshes themselves. Their place is read in every update(); how bright they are follows their material */
  rings(list = []) { this.ring = list.slice(0, 4).map((mesh) => { const g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); const s = g.boundingBox.getSize(V3()), a = [s.x, s.y, s.z], n = a.indexOf(Math.min(...a)); return { mesh, c: g.boundingBox.getCenter(V3()), n: V3(+(n === 0), +(n === 1), +(n === 2)), r: Math.max(...a) / 2 }; }); this.shine(); }
  shine() { const C = V3(), A = V3(), S = V3(); room.mtRing.value.forEach((v, i) => { const q = (this.ring || [])[i], n = room.mtRingN.value[i]; if (!q) { n.w = 0; return; } q.mesh.updateWorldMatrix(true, false); const m = q.mesh.matrixWorld; C.copy(q.c).applyMatrix4(m); A.copy(q.n).transformDirection(m); S.setFromMatrixScale(m); v.set(C.x, C.y, C.z, q.r * Math.max(S.x, S.y, S.z)); let on = q.mesh.visible; for (let p = q.mesh.parent; on && p; p = p.parent) on = p.visible; n.set(A.x, A.y, A.z, on ? q.mesh.material.emissiveIntensity : 0); }); }
  /* the worktop gives light back in its own colour. top: a colour, or the material of the worktop; then its roughness counts as well */
  dress({ top } = {}) { if (top) { const x = top.isMaterial ? top : null; if (x) room.mtBenchG.value.set(0.04, Math.max(0.3, x.roughness), 0, 0); this.top.copy(x ? x.color : new THREE.Color(top)); if (x && x.mt && x.mt.kind === 'wood') { const t = x.mt.tint; this.top.lerp(new THREE.Color(t.x, t.y, t.z), 0.5); } this.apply(false); } }
  /* one mood alone, at once */
  set(k) { this.go = null; const i = NAMES.indexOf(k); if (i < 0) return; this.w = this.w.map((_, n) => (n === i ? 1 : 0)); this.apply(true); }
  /* from whatever is showing now to mood k */
  to(k, seconds = 1) { const i = NAMES.indexOf(k); if (i < 0) return; if (!(seconds > 0)) return this.set(k); this.map(k); this.go = { from: this.w.slice(), to: this.w.map((_, n) => (n === i ? 1 : 0)), t: 0, dur: seconds }; }
  /* any mixture, for example { home: 0.4, laboratory: 0.6 } */
  blend(o) { const s = NAMES.map((k) => Math.max(0, o[k] || 0)), n = s.reduce((a, b) => a + b, 0) || 1; this.go = null; this.w = s.map((v) => v / n); this.apply(true); }
  /* makes the environment maps of all moods ahead, so that a change does not stop for them */
  prepare() { for (const k of NAMES) this.map(k); }
  /* one step of the change that to() has begun. dt: seconds. true: something has changed */
  update(dt) { if (this.ring) this.shine(); const g = this.go; if (!g) return false; g.t = Math.min(g.dur, g.t + dt); const u = g.t / g.dur, e = u * u * u * (u * (u * 6 - 15) + 10); this.w = g.from.map((a, i) => a + (g.to[i] - a) * e); if (g.t >= g.dur) { this.w = g.to.slice(); this.go = null; } this.apply(true); return true; }
  /* how large the key light looks now: tangent of half its angle (view.o.softness) */
  get softness() { return NAMES.reduce((s, k, i) => s + this.w[i] * MOODS[k].size, 0); }
  /* what view.mjs has to know about the mood that shows now: Object.assign(view.o, moods.look) after every change */
  get look() { const g = (f) => NAMES.reduce((s, k, i) => s + this.w[i] * MOODS[k].grade[f], 0); return { softness: this.softness, contrast: g('contrast'), saturation: g('saturation') }; }
  get name() { return NAMES[this.w.indexOf(Math.max(...this.w))]; }

  /* Writes all that follows from the shares w: the lights, the values in `room` of materials.mjs, the backdrop and, if env is true, a new environment map. The map is the costly part. sum: the numbers
     of added() for each mood */
  apply(env) {
    const w = this.w, on = NAMES.map((k, i) => [k, w[i]]).filter((q) => q[1] > 1e-4), num = (f) => on.reduce((s, [k, a]) => s + a * f(MOODS[k], k), 0), vec = (f) => [0, 1, 2].map((i) => on.reduce((s, [k, a]) => s + a * f(MOODS[k], k)[i], 0));
    if (env) this.mixer.draw(this.r, NAMES.map((k, i) => (w[i] > 1e-4 ? this.map(k) : null)), w);
    const L = this.lights, c = this.centre, turn = (v) => v.applyAxisAngle(V3(0, 1, 0), this.turn), dir = V3(); for (const [k, a] of on) dir.addScaledVector(this.sum[k].dir, a); turn(dir.normalize());
    const e = vec((m, k) => this.sum[k].key), hot = Math.max(...e, 1e-6); L.key.color.setRGB(e[0] / hot, e[1] / hot, e[2] / hot); L.key.intensity = hot * this.env; L.key.position.copy(L.key.target.position).addScaledVector(dir, 3);
    const rc = vec((m) => m.rim.c.map((v) => v * m.rim.k)), rd = V3(); for (const [k, a] of on) rd.addScaledVector(polar(MOODS[k].rim.az, MOODS[k].rim.el), a); turn(rd.normalize()); L.rim.color.setRGB(...rc); L.rim.intensity = 1; L.rim.position.copy(c).addScaledVector(rd, 3);
    L.fill.color.setRGB(...vec((m) => m.fill.sky.map((v) => v * m.fill.k))); L.fill.groundColor.setRGB(...vec((m) => m.fill.ground.map((v) => v * m.fill.k))); L.fill.intensity = 1;
    /* what the surfaces know about the room */
    room.mtKey.value.set(dir.x, dir.y, dir.z, num((m, k) => this.sum[k].wide)); room.mtKeyE.value.set(...e);
    const win = num((m) => m.window), pool = num((m) => m.pool), x = V3().crossVectors(V3(0, 1, 0), dir).normalize(), y = V3().crossVectors(dir, x), o = V3(c.x + 0.02, c.y + 0.10, c.z); room.mtWinU.value.set(x.x, x.y, x.z, -o.dot(x)); room.mtWinV.value.set(y.x, y.y, y.z, -o.dot(y)); room.mtWin.value.set(0.62, 0.62, 0.040, win); room.mtPool.value.set(c.x, c.z, 0.70, pool);
    if (this.bench) { const b = this.bench, up = vec((m, k) => this.sum[k].up), l = [0, 1, 2].map((i) => this.top.toArray()[i] * (up[i] + e[i] * Math.max(0, dir.y) * 0.8) / Math.PI * this.env); room.mtBench.value.set(b.x, b.z, b.w / 2, b.d / 2); room.mtBenchL.value.set(l[0], l[1], l[2], b.y); } else room.mtBench.value.set(0, 0, -1, -1);
    /* backdrop */
    const u = this.skyU; u.top.value.set(...vec((m) => m.room[0])); u.mid.value.set(...vec((m) => m.room[1])); u.low.value.set(...vec((m) => m.room[2])); u.glow.value.set(...vec((m) => m.glow.k)); const gd = V3(); for (const [k, a] of on) gd.addScaledVector(polar(MOODS[k].glow.az, MOODS[k].glow.el), a); turn(gd.normalize()); u.glowAt.value.set(gd.x, gd.y, gd.z, num((m) => m.glow.tight)); NAMES.forEach((k, i) => { const q = MOODS[k].wall, z = turn(polar(q.az, q.el)), x = V3().crossVectors(V3(0, 1, 0), z).normalize(), y = V3().crossVectors(z, x); u.wallX.value[i].set(x.x, x.y, x.z, q.lean); u.wallY.value[i].set(y.x, y.y, y.z, 0); u.wallS.value[i].set(...q.size, ...q.soft); u.wallB.value[i].set(...q.bars, q.dark, 1 - (1 - q.keep) * w[i]); u.wallK.value[i].set(...q.k).multiplyScalar(w[i]); });
  }
  dispose() { for (const k of Object.keys(this.maps)) { this.maps[k].full.dispose(); this.maps[k].low.dispose(); } this.mixer.target.dispose(); if (this.pm) this.pm.dispose(); this.scene.remove(this.room, this.veil, this.lights.key, this.lights.key.target, this.lights.rim, this.lights.rim.target, this.lights.fill); }
}
