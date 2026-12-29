/* The standard pictures of a product, from its .glb. Runs in the page that cover.cjs opens; the studio itself is in studio.mjs. */
import * as THREE from '/vendor/three/three.module.min.mjs';
import { load, SCENE } from '/toolplace/model-view.mjs';
import { Studio, farther } from './studio.mjs';

const studio = new Studio(); let reach = 0;
const send = async (canvas, name) => { const b = await new Promise((k) => canvas.toBlob(k, 'image/png')); await fetch('/save/' + name, { method: 'POST', body: b }); };

async function start(url) {
  const tool = await load(url), box = new THREE.Box3().setFromObject(tool, true), s = box.getSize(new THREE.Vector3()), v = new THREE.Vector3(); studio.model(tool);
  /* the farthest point from the middle: at some angle it is at the side of the picture */
  reach = 0; tool.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); reach = Math.max(reach, Math.hypot(v.x, v.z)); } } });
  return { size: s.toArray().map((x) => Math.round(x * 10000) / 10), low: +(box.min.y * 1000).toFixed(2), triangles: Math.round(tool.userData.triangles), bytes: tool.userData.bytes,
    warn: [box.min.y < -0.001 || box.min.y > 0.0015 ? `lowest point ${(box.min.y * 1000).toFixed(1)} mm above the paper` : '', s.length() > 0.8 || s.length() < 0.02 ? 'size looks wrong, metres expected' : ''].filter(Boolean) };
}
async function cover(name, o) { await send(await studio.picture(o), name); }
/* 24 views in 6 columns and 4 rows. A tool so long that it would leave the picture on its way round is seen from a little farther away */
async function turn(name, { size = 500, samples = 256, count = 24, columns = 6 }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), far = farther(reach); c.width = size * columns; c.height = size * Math.ceil(count / columns);
  for (let k = 0; k < count; k++) g.drawImage(await studio.picture({ size, samples, turn: k * 360 / count, view: { away: SCENE.away * far } }), (k % columns) * size, Math.floor(k / columns) * size);
  await send(c, name); return +far.toFixed(3);
}
window.cover = { start, cover, turn };
