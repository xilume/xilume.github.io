/* The pictures of the design guide: the same sheet of A4, light, ground and tracer as the covers of the shop, in landscape 3:2.
   Runs in the page that scripts/scan/guide.cjs opens. A scene is made in scenes.mjs, in millimetres on the sheet. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { SCENE } from '/toolplace/model-view.mjs';
import { Studio, sheet } from '/scripts/scan/studio.mjs';
import { SCENES } from './scenes.mjs';

const RAD = Math.PI / 180;
/* the studio of the shop: its tracer, and how bright it makes paper and ground */
const studio = new Studio(), r = studio.r, tracer = studio.tracer, show = studio.show, flat = studio.flat, none = studio.none;
const pause = () => new Promise((k) => setTimeout(k, 0));

let now = null;          /* the scene that is loaded: { view, marks, whole } */

/* view: { at: [x, y, z] in millimetres on the sheet, away in metres, above and aside in degrees (aside counts from the short side of the sheet), lens }.
   The camera and the light stand as for the covers; the sheet is turned under them. */
function eye(v) {
  const turn = SCENE.aside - (v.aside ?? 12), e = (v.above ?? 38) * RAD, a = SCENE.aside * RAD, t = turn * RAD, p = v.at || [0, 30, 0];
  const at = [(p[0] * Math.cos(t) + p[2] * Math.sin(t)) / 1000, p[1] / 1000, (-p[0] * Math.sin(t) + p[2] * Math.cos(t)) / 1000], d = v.away ?? 0.8;
  return { turn, camera: { eye: [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d], at, lens: v.lens ?? 22 } };
}
/* a small picture of some things on the sheet from another place, as a canvas: what a phone over the sheet sees */
async function snap(root, view, size, samples = 64) {
  const whole = new THREE.Group(), v = eye(view); whole.add(sheet(), root); tracer.model(whole);
  let t = null; for (let done = 0; done < samples; done += 8) { t = tracer.picture({ size, camera: v.camera, turn: v.turn, ground: studio.ground, samples: 8, from: done, target: t }); r.getContext().flush(); await pause(); }
  r.setSize(size[0], size[1], false); show.uniforms.map.value = t.texture; show.uniforms.gain.value = studio.gain; r.setRenderTarget(null); r.render(flat, none); t.dispose();
  const c = document.createElement('canvas'); c.width = size[0]; c.height = size[1]; c.getContext('2d').drawImage(r.domElement, 0, 0); whole.remove(root); return c;
}
async function start(name) {
  const make = SCENES[name]; if (!make) throw new Error('no scene called ' + name);
  const t0 = performance.now(), s = await make({ snap }), whole = new THREE.Group(), page = sheet();
  if (s.paper !== false) whole.add(page);
  whole.add(s.root); tracer.model(whole);
  now = { view: s.view, marks: s.marks || {}, whole, root: s.root };
  return { triangles: tracer.triangles, ms: Math.round(performance.now() - t0), size: s.size, rays: s.rays };
}
async function save(file, o) {
  const t0 = performance.now(), W = o.size[0], H = o.size[1], v = eye({ ...now.view, ...(o.view || {}) });
  const gain = studio.gain, ground = studio.ground;
  let t = null; for (let done = 0; done < o.samples; done += 8) { t = tracer.picture({ size: [W, H], camera: v.camera, turn: v.turn, ground, samples: Math.min(8, o.samples - done), from: done, target: t }); r.getContext().flush(); await pause(); }
  r.setSize(W, H, false); show.uniforms.map.value = t.texture; show.uniforms.gain.value = gain; r.setRenderTarget(null); r.render(flat, none); t.dispose();
  const b = await new Promise((k) => r.domElement.toBlob(k, 'image/png'));
  await fetch('/save/' + file, { method: 'POST', body: b });
  /* where the named things are in the picture, in per cent from the left and from the top */
  const cam = new THREE.PerspectiveCamera(v.camera.lens, W / H, 0.01, 20); cam.position.set(...v.camera.eye); cam.lookAt(...v.camera.at); cam.updateMatrixWorld(true);
  now.whole.rotation.y = v.turn * RAD; now.whole.updateMatrixWorld(true);
  const marks = {}, p = new THREE.Vector3();
  for (const [k, m] of Object.entries(now.marks)) {
    if (Array.isArray(m) && m[0] && m[0].isObject3D) p.set(...m[1]).applyMatrix4(m[0].matrixWorld); else p.set(...m).applyMatrix4(now.root.matrixWorld);
    p.project(cam); marks[k] = [+(50 + p.x * 50).toFixed(1), +(50 - p.y * 50).toFixed(1)];
  }
  now.whole.rotation.y = 0; now.whole.updateMatrixWorld(true);
  return { ms: Math.round(performance.now() - t0), marks };
}
window.guide = { names: Object.keys(SCENES), start, save };
