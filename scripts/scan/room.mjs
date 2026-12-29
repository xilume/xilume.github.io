/* The scene in which every product of ToolPlace is shown: a sheet of A4 on a light ground, one camera, one light. Metres, y up, the sheet in the
   plane y = 0. The numbers of the scene are SCENE in toolplace/model-view.mjs, the studio that draws the pictures is studio.mjs.
   This module puts a model drawn in code on the sheet (place), and draws the preview for people who draw models. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { materials } from '/stage/rig.mjs';
import { SCENE } from '/toolplace/model-view.mjs';
import { Studio } from './studio.mjs';

export const VIEW = SCENE;
const RAD = Math.PI / 180;

/* pose.how: stand (mount or handle end down, far end up), hang (far end down), lie (axis along the sheet); pose.turn: degrees about the vertical,
   as seen by the camera; pose.roll: degrees about the tool's own axis, for lying tools. The sheet lies UNDER degrees round from the tool, so that
   its long side runs to the right in the picture. A lying tool longer than 30 cm points towards the camera far enough to stay in the picture. */
const UNDER = -22.6;
export function place(tool, pose) {
  const inner = new THREE.Group(), outer = new THREE.Group(); let turn = (pose.turn || 0) + UNDER;
  inner.add(tool);
  if (pose.how === 'stand') inner.rotation.x = -90 * RAD;
  else if (pose.how === 'hang') inner.rotation.x = 90 * RAD;
  else { tool.rotation.z = (pose.roll || 0) * RAD; inner.rotation.y = 90 * RAD; }
  outer.add(inner); outer.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(outer, true), m = b.getCenter(new THREE.Vector3()), long = b.max.x - b.min.x;      /* from the points themselves */
  inner.position.set(-m.x, -b.min.y, -m.z);
  if (inner.rotation.y && long > 0.3) {
    const least = Math.acos(0.3 / long) / RAD, now = ((turn + SCENE.turn - SCENE.aside + 90) % 180 + 180) % 180 - 90;
    if (Math.abs(now) < least) turn += (now < 0 ? -least : least) - now;
  }
  outer.rotation.y = turn * RAD;
  outer.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  return outer;
}

/* the pictures of the preview: as on the cover, and three closer ones, from the front, from behind and from above */
let studio = null;
async function views(slug, size) {
  studio ||= new Studio();
  const mod = await import(`/scripts/scan/models/${slug}.mjs?${Date.now()}`), tool = place(mod.build(THREE, materials()), mod.pose), out = []; tool.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(tool).getSize(new THREE.Vector3()), near = Math.max(0.26, Math.max(s.x, s.y, s.z) * 2.5), look = s.y / 2, drop = 0;
  studio.model(tool);
  for (const o of [{ samples: 256 }, { view: { away: near, above: 18, look, drop } }, { turn: 179, view: { away: near, above: 40, look, drop } }, { turn: -86, view: { away: near, above: 62, look, drop } }])
    out.push((await studio.picture({ size, samples: 128, ...o })).toDataURL('image/jpeg', 0.94));
  let triangles = 0; tool.traverse((o) => { if (o.isMesh) triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return { out, triangles, size: [s.x, s.y, s.z].map((n) => Math.round(n * 1000)) };
}
window.room = { THREE, materials, ready: true, views };

/* ---------- a quick scene with the lights of three.js, for looking at details while a model is being drawn ---------- */
export function renderer(size) {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(size, size);
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  return r;
}
export function daylight(r) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x8f949c);
  const panel = (w, h, k, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  panel(4, 4, 5, [-3, 4, 2]); panel(6, 2, 1.6, [3, 2.4, -3]); panel(12, 12, 0.5, [0, -2, 0]);
  return new THREE.PMREMGenerator(r).fromScene(s, 0.04).texture;
}
export function sheetScene(env) {
  const s = new THREE.Scene();
  s.environment = env; s.environmentIntensity = 0.75; s.background = new THREE.Color(VIEW.ground);
  const flat = (w, d, y, color) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0004, d), new THREE.MeshStandardMaterial({ color, roughness: 0.95 })); m.position.y = y; m.receiveShadow = true; s.add(m); return m; };
  flat(6, 6, -0.0008, 0xdfe3e8);
  const paper = flat(VIEW.sheet[0], VIEW.sheet[1], -0.0002, 0xfbfbf9); paper.name = 'sheet'; paper.castShadow = true;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2), c = sun.shadow.camera;
  sun.position.set(-0.6, 1, 0.55); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  c.left = c.bottom = -0.45; c.right = c.top = 0.45; c.near = 0.2; c.far = 2.4;
  sun.shadow.radius = 9; sun.shadow.blurSamples = 24; sun.shadow.bias = -0.0004; s.add(sun);
  return s;
}
export function camera(o = {}) {
  const v = { ...VIEW, ...o }, c = new THREE.PerspectiveCamera(v.lens, 1, 0.02, 10), e = v.above * RAD, a = v.aside * RAD;
  c.position.set(Math.sin(a) * Math.cos(e) * v.away, Math.sin(e) * v.away + v.look + v.drop, Math.cos(a) * Math.cos(e) * v.away);
  c.lookAt(0, v.look, 0);
  return c;
}
