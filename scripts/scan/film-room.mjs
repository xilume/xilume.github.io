/* The room in which the phone videos are drawn: a desk, a sheet of A4, a window, a lamp, a few things that lie around.
   Metres, y up, the desk top just below y = 0. The light that falls on desk and paper is worked out once, with hundreds of light samples,
   because nothing in the room moves. The tool is lit in film.mjs with the same lights. */
import * as THREE from '/vendor/three/three.module.min.mjs';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/* reflections come from the room, diffuse light does not: it is given sample by sample, with shadows */
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');

const NOISE = `float h1(vec2 p){ p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 17.1; a *= .5; } return s; }`;
/* colour of the desk top, p in metres, x along the grain; linear light */
const DESKS = {
  oak: `vec3 desk(vec2 p){ float w = .118, row = floor(p.y / w + .5), s = h1(vec2(row, 3.7)), s2 = h1(vec2(row, 9.2)); vec2 q = vec2(p.x + s * 5., p.y - row * w);
    float heart = (s2 - .5) * .19, warp = fbm(vec2(q.x * 1.25 + s * 31., q.y * 5.5)) - .5, r = sqrt(pow(q.y - heart, 2.) + pow(.007 + .085 * abs(fbm(vec2(q.x * .62 + s * 9., 2.)) - .37), 2.)) + warp * .03;
    float u = r * 135. + 2.6 * fbm(vec2(r * 55., s * 5.)), g = fract(u), k = h1(vec2(floor(u), row)), ring = pow(g, 1.5) * (1. - smoothstep(.88, 1., g)) * (.3 + .7 * k);
    float fib = fbm(vec2(q.x * 13., q.y * 1150.)), fine = n2(vec2(q.x * 38., q.y * 2500.)), pore = smoothstep(.72, .88, fine) * (.25 + .75 * smoothstep(.2, .7, g)), cloud = fbm(vec2(q.x * 2.2, q.y * 13. + s * 7.));
    vec3 c = mix(vec3(.475, .315, .178), vec3(.30, .178, .088), .62 * ring + .34 * (fib - .45)); c *= .86 + .24 * s; c *= .84 + .32 * cloud; c = mix(c, c * .46, pore * .5);
    float gap = smoothstep(.0008, .0002, abs(abs(q.y) - w * .5)); return mix(c, c * .3, gap); }`,
  grey: `vec3 desk(vec2 p){ float a = fbm(p * 900.), b = fbm(p * 8.); return vec3(.255, .262, .272) * (.93 + .1 * a + .05 * b); }`,
  white: `vec3 desk(vec2 p){ return vec3(.70, .70, .69) * (.985 + .03 * fbm(p * 60.)); }`,
  walnut: `vec3 desk(vec2 p){ float wob = (fbm(vec2(p.x * 1.1, p.y * 5.)) - .5) * .11, r = length(vec2(p.y - .11 + wob, .02 + .03 * fbm(vec2(p.x * .7, 1.)))), g = fract(r * 95.), ring = smoothstep(0., .8, g) * (1. - smoothstep(.86, 1., g));
    float fib = fbm(vec2(p.x * 11., p.y * 900.)); vec3 c = mix(vec3(.19, .098, .052), vec3(.066, .034, .02), ring * .75 + .5 * (fib - .5)); return c * (.88 + .3 * fbm(p * 2.3)); }`,
  blocks: `vec3 desk(vec2 p){ float w = .042, row = floor(p.y / w), s = h1(vec2(row, 1.3)), len = .19 + .12 * h1(vec2(row, 8.1)), col = floor((p.x + s) / len), t = h1(vec2(col, row)); vec2 q = vec2(p.x + t * 7., p.y);
    float g = fract((q.y + .012 * fbm(vec2(q.x * 3., q.y * 22. + t * 50.))) * (150. + 120. * t)), fib = fbm(vec2(q.x * 16., q.y * 1000.)); vec3 c = mix(vec3(.58, .37, .19), vec3(.16, .078, .036), t * t); c *= .8 + .34 * smoothstep(.1, .7, g) * (1. - smoothstep(.85, 1., g)) + .25 * (fib - .5);
    vec2 e = vec2(abs(fract((p.x + s) / len) - .5) * len, abs(fract(p.y / w) - .5) * w); float gap = max(smoothstep(.0008, .0002, len * .5 - e.x), smoothstep(.0008, .0002, w * .5 - e.y)); return mix(c, c * .3, gap); }`
};
function drawn(r, w, h, frag) {                                         /* a texture made by the graphics card */
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; t.texture.anisotropy = 16;
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `precision highp float; in vec2 uv0; out vec4 px; ${NOISE} ${frag}`, depthTest: false });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); r.setRenderTarget(t); r.render(s, new THREE.Camera()); r.setRenderTarget(null); m.dispose();
  return t.texture;
}
/* a box whose sides are as bright as the window makes them; not lit by the lights of the scene */
function solid(w, h, d, color, x, y, z, turn = 0, k = 1) {
  const g = new THREE.BoxGeometry(w, h, d), c = new THREE.Color(color), n = g.attributes.normal, a = [], v = V3(0, 0, 0), up = V3(0, 1, 0);
  for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i).applyAxisAngle(up, turn); const b = 1.3 * k * (0.42 + 0.42 * Math.max(0, -v.x) + 0.3 * Math.max(0, v.y) - 0.2 * Math.max(0, -v.y) + 0.08 * v.z); a.push(c.r * b, c.g * b, c.b * b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })); m.position.set(x, y, z); m.rotation.y = turn; return m;
}
const lathe = (p, seg = 64) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(Math.max(a, 1e-5), b)), seg);

/* what lies on the edge of the desk */
function thing(kind, rnd) {
  const g = new THREE.Group(), pick = (l) => l[Math.floor(rnd() * l.length)], std = (color, roughness = 0.6, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
  if (kind === 'mug') {
    const m = std(pick([0x2f5d8a, 0xc9c2b4, 0x8a3b2e, 0x3d5c49, 0xe8e6e0]), 0.25), out = [[0, 0], [0.034, 0], [0.038, 0.003], [0.041, 0.02], [0.0415, 0.088], [0.0405, 0.09], [0.0385, 0.0885], [0.038, 0.02], [0.034, 0.008], [0, 0.008]];
    g.add(new THREE.Mesh(lathe(out), m)); const h = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0052, 14, 40, Math.PI * 1.08), m); h.position.set(0.039, 0.046, 0); h.rotation.z = -Math.PI / 2 - 0.12; g.add(h);
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.0384, 48), std(0x1a0d06, 0.08)); c.rotation.x = -Math.PI / 2; c.position.y = 0.067; g.add(c);
  }
  if (kind === 'book') {
    const c = std(pick([0x20303f, 0x9d3a2c, 0x5f7a52, 0xd8b04a, 0x3b3b40]), 0.7); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.013, 0.21), c));
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.0094, 0.2065), std(0xe9e4d6, 0.9)); p.position.x = 0.0022; g.children[0].position.y = 0.0065; p.position.y = 0.0065; g.add(p);
    const pen = new THREE.Group(), b = std(pick([0x1d1f24, 0x21509c, 0xb8bcc2]), 0.35); pen.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.118, 20), b)); const t = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.013, 20), std(0xb9bdc4, 0.3, { metalness: 0.9 })); t.position.y = 0.0655; pen.add(t);
    pen.rotation.set(Math.PI / 2, 0, 0.5 + rnd()); pen.position.set(0.012, 0.0172, 0.01); g.add(pen);
  }
  if (kind === 'tape') { const m = new THREE.Mesh(lathe([[0.0395, 0], [0.051, 0], [0.0515, 0.0008], [0.0515, 0.0232], [0.051, 0.024], [0.0395, 0.024], [0.0395, 0]]), std(pick([0xb98f52, 0x2a5fae, 0xd9d3bf]), 0.35)); g.add(m); const k = new THREE.Mesh(lathe([[0.038, 0], [0.0396, 0], [0.0396, 0.024], [0.038, 0.024], [0.038, 0]]), std(0xa98b62, 0.9)); g.add(k); }
  if (kind === 'plant') {
    g.add(new THREE.Mesh(lathe([[0, 0], [0.033, 0], [0.044, 0.07], [0.046, 0.071], [0.046, 0.079], [0.042, 0.079], [0.041, 0.07], [0, 0.068]]), std(0xb5623c, 0.85)));
    const leaf = std(0x3f7a3a, 0.5, { side: THREE.DoubleSide }); for (let i = 0; i < 16; i++) { const s = new THREE.PlaneGeometry(0.02, 0.085, 2, 6), p = s.attributes.position; for (let k = 0; k < p.count; k++) { const v = (p.getY(k) + 0.0425) / 0.085; p.setX(k, p.getX(k) * Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.04)) * 1.1); p.setZ(k, -0.045 * v * v + Math.abs(p.getX(k)) * 0.3); p.setY(k, v * 0.078); } s.computeVertexNormals(); const m = new THREE.Mesh(s, leaf); m.rotation.order = 'YXZ'; m.rotation.y = i * 2.4; m.rotation.x = -0.15 - 0.5 * rnd(); m.position.y = 0.066; g.add(m); }
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  return g;
}

export function furnish(r, scene, o, rnd, tool) {
  const room = { window: { x: -2.1, y0: 0.22, y1: 1.72, z0: -0.95, z1: 0.75 }, lamp: { p: V3(0.52, 0.66, -0.46), r: 0.055 } };
  const wall = new THREE.Color(['#d9d6cf', '#cfd6da', '#d8d2c4', '#c9d3c9'][Math.floor(rnd() * 4)]), back = new THREE.Group(), X0 = -2.1, X1 = 2.5, Z0 = -2.3, Z1 = 2.4, Y0 = -0.74, Y1 = 1.85;
  /* walls, darker away from the window */
  const face = (w, h, pos, rot, shade) => { const g = new THREE.PlaneGeometry(w, h, 24, 12), p = g.attributes.position, a = []; for (let i = 0; i < p.count; i++) { const k = shade(p.getX(i) / w, p.getY(i) / h); a.push(wall.r * k, wall.g * k, wall.b * k); } g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })); m.position.set(...pos); m.rotation.set(...rot); back.add(m); return m; };
  const W = X1 - X0, D = Z1 - Z0, HH = Y1 - Y0, cy = (Y0 + Y1) / 2, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  face(W, HH, [cx, cy, Z0], [0, 0, 0], (u, v) => 0.95 - 0.5 * u + 0.14 * v); face(W, HH, [cx, cy, Z1], [0, Math.PI, 0], (u, v) => 0.92 + 0.5 * u + 0.12 * v);
  face(D, HH, [X1, cy, cz], [0, -Math.PI / 2, 0], (u, v) => 1.2 - 1.0 * u * u + 0.08 * v); face(D, HH, [X0, cy, cz], [0, Math.PI / 2, 0], () => 0.46);
  face(W, D, [cx, Y1, cz], [Math.PI / 2, 0, 0], (u) => 1.05 - 0.5 * u);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ color: new THREE.Color('#9a8468').multiplyScalar(0.72) })); floor.rotation.x = -Math.PI / 2; floor.position.set(cx, Y0, cz); back.add(floor);
  /* the window: sky, a line of trees and houses, white bars */
  const win = room.window, sky = drawn(r, 512, 512, `void main(){ vec2 p = uv0; float t = .30 + .09 * fbm(p * vec2(7., 1.)) + .05 * fbm(p * vec2(31., 3.)); vec3 c = mix(vec3(12.5, 13.6, 15.), vec3(16., 16.2, 16.5), smoothstep(1., .3, p.y)); float tree = smoothstep(t + .015, t - .015, p.y); vec3 g = mix(vec3(1.5, 2.1, 1.), vec3(3.2, 4., 2.2), fbm(p * 38.)); float house = step(.56, p.x) * step(p.x, .86) * step(p.y, .47); c = mix(c, g, tree); c = mix(c, vec3(5.6, 4.9, 4.2) * (.8 + .3 * step(.5, fract(p.x * 23.)) * step(.5, fract(p.y * 17.))), house); px = vec4(c, 1.); }`);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(win.z1 - win.z0, win.y1 - win.y0), new THREE.MeshBasicMaterial({ map: sky })); pane.rotation.y = Math.PI / 2; pane.position.set(win.x + 0.004, (win.y0 + win.y1) / 2, (win.z0 + win.z1) / 2); back.add(pane);
  const bar = (h, d, y, z) => back.add(solid(0.05, h, d, '#e9e9e6', win.x + 0.02, y, z, 0, 0.9)), zc = (win.z0 + win.z1) / 2, yc = (win.y0 + win.y1) / 2;
  for (const z of [win.z0, zc, win.z1]) bar(win.y1 - win.y0 + 0.08, 0.06, yc, z); for (const y of [win.y0, win.y1]) bar(0.06, win.z1 - win.z0, y, zc);
  back.add(solid(0.2, 0.025, win.z1 - win.z0 + 0.2, '#e3e1da', win.x + 0.1, win.y0 - 0.04, zc));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) back.add(solid(0.04 + 0.02 * (i % 2), 1.95, 0.052, '#b9b3a6', win.x + 0.07 + 0.02 * (i % 2), 0.86, (s < 0 ? win.z0 - 0.02 : win.z1 + 0.02) + s * i * 0.05, 0, 0.8));
  /* a shelf with books and boxes, a door, two pictures, a chair */
  const tones = ['#31506e', '#a5452f', '#d8cfae', '#4f6b4a', '#23262b', '#c98f2f', '#7b8792', '#e6e2d8', '#6d4a7a', '#2f7a7a'], tone = () => tones[Math.floor(rnd() * tones.length)];
  const sx = 1.25 + 0.5 * rnd(), sz = Z0 + 0.17; back.add(solid(1.5, 0.03, 0.3, '#b89468', sx, -0.35, sz), solid(1.5, 0.03, 0.3, '#b89468', sx, 0.1, sz), solid(1.5, 0.03, 0.3, '#b89468', sx, 0.55, sz), solid(1.5, 0.03, 0.3, '#b89468', sx, 1.0, sz), solid(0.03, 1.78, 0.3, '#a98459', sx - 0.75, 0.13, sz), solid(0.03, 1.78, 0.3, '#a98459', sx + 0.75, 0.13, sz));
  for (const y of [-0.335, 0.115, 0.565, 1.015]) for (let x = -0.71; x < 0.64;) { const w = rnd() < 0.8 ? 0.022 + 0.03 * rnd() : 0.16 + 0.1 * rnd(), h = 0.17 + 0.14 * rnd(); if (rnd() < 0.88) back.add(solid(w * 0.96, h, 0.2, tone(), sx + x + w / 2, y + h / 2, sz + 0.02, 0, 0.9)); x += w; }
  back.add(solid(0.05, 1.98, 0.86, '#c9c4b8', X1 - 0.02, 0.25, 1.1, 0, 0.8), solid(0.07, 0.02, 0.12, '#8b8f94', X1 - 0.07, 0.22, 0.78));
  back.add(solid(0.62, 0.46, 0.02, '#26292e', -0.65, 0.86, Z0 + 0.02), solid(0.54, 0.38, 0.024, tone(), -0.65, 0.86, Z0 + 0.021), solid(0.34, 0.46, 0.02, '#e6e3dc', 0.5 - 0.6 * rnd(), 0.9, Z1 - 0.02), solid(0.7, 0.05, 0.42, '#3b4048', -0.5, -0.3, 1.5, 0.4), solid(0.46, 0.5, 0.05, '#454b55', -0.58, 0.05, 1.72, 0.4));
  back.add(solid(0.9, 0.62, 0.45, '#ded9cd', X1 - 0.5, Y0 + 0.31, -0.9), solid(0.3, 0.2, 0.22, tone(), X1 - 0.55, Y0 + 0.72, -0.8, 0.3));
  scene.add(back);
  /* the lamp */
  const metal = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.45, metalness: 0.4 }), L = room.lamp.p, lamp = new THREE.Group(), rod = (a, b, k) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(k, k, a.distanceTo(b), 14), metal); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); lamp.add(m); }, foot = V3(0.6, 0, -0.33);
  const disc = new THREE.Mesh(lathe([[0, 0], [0.075, 0], [0.078, 0.003], [0.078, 0.014], [0.07, 0.018], [0, 0.019]]), metal); disc.position.copy(foot); lamp.add(disc); const knee = V3(0.72, 0.42, -0.5); rod(foot.clone().setY(0.01), knee, 0.006); rod(knee, L.clone().add(V3(0.01, 0.075, 0)), 0.006);
  const shade = new THREE.Mesh(lathe([[0.022, 0.075], [0.03, 0.07], [0.074, 0.0], [0.0725, 0.0], [0.028, 0.067], [0.02, 0.072]]), new THREE.MeshStandardMaterial({ color: 0xdadcdf, roughness: 0.4, side: THREE.DoubleSide })); shade.position.copy(L); lamp.add(shade);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.058, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.84, 0.62).multiplyScalar(26) })); bulb.rotation.x = Math.PI / 2; bulb.position.copy(L).y += 0.004; lamp.add(bulb);
  if (o.things) scene.add(lamp);
  lamp.traverse((m) => { if (m.isMesh && m !== bulb) m.castShadow = false; });
  /* things on the desk, on the side where the camera is high */
  const things = new THREE.Group(), kinds = ['mug', 'book', 'tape', 'plant'], half = [0.72, 0.44];
  if (o.things) { const first = Math.floor(rnd() * 4); for (let i = 0; i < 3; i++) { const g = thing(kinds[(first + i) % 4], rnd); let a = (o.start + o.dir * (128 + 52 * i + 16 * rnd())) * Math.PI / 180, q = 0.335 + 0.05 * rnd(); const p = V3(Math.sin(a) * q * 1.25, 0, Math.cos(a) * q); p.x = Math.max(-half[0] + 0.09, Math.min(half[0] - 0.09, p.x)); p.z = Math.max(-half[1] + 0.07, Math.min(half[1] - 0.07, p.z)); if (Math.abs(p.x) < 0.255 && Math.abs(p.z) < 0.2) p.x = 0.265 * Math.sign(p.x || 1); g.position.copy(p); g.rotation.y = rnd() * 6.28; things.add(g); } }
  scene.add(things);

  /* desk top and sheet carry their light in a map of their own */
  const own = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse = vec3(0.); reflectedLight.directSpecular = vec3(0.);'); }; return m; };
  const SX = half[0] * 2, SZ = half[1] * 2, flat = (w, d, nx, nz) => { const g = new THREE.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2); return g; };
  const wood = drawn(r, 8192, 5008, `${DESKS[o.desk] || DESKS.oak} void main(){ px = vec4(desk((uv0 - .5) * vec2(${SX.toFixed(4)}, ${SZ.toFixed(4)}) + vec2(${(rnd() * 3).toFixed(3)}, ${(rnd() * 3).toFixed(3)})), 1.); }`);
  const area = [SX, SZ], light = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const deskLight = light(2880, 1760), sheetLight = light(2376, 1680); for (const t of [deskLight, sheetLight]) t.texture.channel = 1;
  const top = new THREE.Mesh(flat(SX, SZ, 1, 1), own(new THREE.MeshStandardMaterial({ map: wood, lightMap: deskLight.texture, roughness: { grey: 0.62, white: 0.35 }[o.desk] || 0.46 }))); top.geometry.setAttribute('uv1', top.geometry.attributes.uv.clone()); top.position.y = -0.0002;
  const slab = solid(SX, 0.03, SZ, o.desk === 'grey' ? '#5c6067' : o.desk === 'white' ? '#cfcfcc' : o.desk === 'walnut' ? '#4a2f1f' : '#a87a4c', 0, -0.0155, 0, 0, 0.7);
  scene.add(slab, top); for (const x of [-1, 1]) for (const z of [-1, 1]) scene.add(solid(0.05, 0.7, 0.05, '#4a4d52', x * (half[0] - 0.06), -0.39, z * (half[1] - 0.06)));
  const paperG = flat(0.297, 0.210, 99, 70), pp = paperG.attributes.position;
  if (o.curl > 0) for (let i = 0; i < pp.count; i++) {                  /* one corner lifts, along a line across the corner */
    const cxn = 0.1485 - pp.getX(i), czn = 0.105 - pp.getZ(i), reach = 0.085, s = reach - (cxn + czn) / Math.SQRT2;
    if (s > 0) { const R = reach * reach / (2 * o.curl / 1000), a = s / R, back2 = s - R * Math.sin(a); pp.setY(i, R * (1 - Math.cos(a))); pp.setX(i, pp.getX(i) - back2 / Math.SQRT2); pp.setZ(i, pp.getZ(i) - back2 / Math.SQRT2); }
  }
  paperG.computeVertexNormals(); paperG.setAttribute('uv1', paperG.attributes.uv.clone());
  const fibre = drawn(r, 1024, 1024, 'void main(){ float a = fbm(uv0 * 320.), b = fbm(uv0 * 26.); px = vec4(vec3(.845, .852, .862) * (.985 + .022 * a + .012 * b), 1.); }'); fibre.repeat.set(3, 2);
  const paper = new THREE.Mesh(paperG, own(new THREE.MeshStandardMaterial({ map: fibre, lightMap: sheetLight.texture, roughness: 0.82, side: THREE.DoubleSide }))); paper.name = 'sheet'; paper.position.y = 0.00005; scene.add(paper);
  room.area = area;

  let total = 0;
  room.paper = () => 0.853 * total / Math.PI;
  room.bake = (lights) => {
    const s = new THREE.Scene(), hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), ghost = (g) => { const c = g.clone(true); c.traverse((m) => { if (m.isMesh) { m.material = hidden; m.castShadow = true; m.receiveShadow = false; } }); s.add(c); return c; };
    ghost(tool); ghost(things); const sheetGhost = new THREE.Mesh(paperG, hidden); sheetGhost.castShadow = true; sheetGhost.position.copy(paper.position); s.add(sheetGhost);
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, depthTest: false, transparent: true });
    const a = new THREE.Mesh(top.geometry, white), b = new THREE.Mesh(paperG, white); a.position.copy(top.position); b.position.copy(paper.position); for (const m of [a, b]) { m.receiveShadow = true; s.add(m); }
    const l = new THREE.DirectionalLight(0xffffff, 1), c = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.set(2048, 2048); c.left = c.bottom = -0.62; c.right = c.top = 0.62; c.near = 0.3; c.far = 3.2; l.shadow.bias = -0.00012; l.shadow.normalBias = 0.0004; l.shadow.radius = 1.4; s.add(l, l.target);
    const view = (w, d) => { const v = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0.1, 3); v.position.set(0, 2, 0); v.up.set(0, 0, -1); v.lookAt(0, 0, 0); v.updateMatrixWorld(); return v; }, va = view(SX, SZ), vb = view(0.297, 0.210);
    r.autoClear = false; r.setClearColor(0, 0); for (const t of [deskLight, sheetLight]) { r.setRenderTarget(t); r.clear(); }
    for (const { dirs, power, tint } of lights) {
      total += power * (0.3 * tint.r + 0.6 * tint.g + 0.1 * tint.b);
      const f = dirs.reduce((n, d) => n + d.clone().normalize().y, 0); l.color.copy(tint); l.intensity = power / f * Math.PI;
      for (const d of dirs) { l.position.copy(d).normalize().multiplyScalar(1.7); a.visible = true; b.visible = false; sheetGhost.visible = o.curl > 0; r.setRenderTarget(deskLight); r.render(s, va); a.visible = false; b.visible = true; sheetGhost.visible = o.curl > 0; l.shadow.autoUpdate = o.curl > 0; r.setRenderTarget(sheetLight); r.render(s, vb); l.shadow.autoUpdate = true; }
    }
    r.autoClear = true; l.dispose();
    /* what the tool mirrors: the room as seen from the middle of the sheet */
    tool.visible = false; const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(scene, 0, 0.05, 12, { size: 256, position: V3(0, Math.max(0.05, o.look), 0) }).texture; tool.visible = true; pm.dispose(); r.setRenderTarget(null);
  };
  return room;
}
