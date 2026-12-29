/* The worker that builds the model, so that the page stays alive while it does. Started by scan.mjs.
   in:  { frames: [{ data: ArrayBuffer of RGBA bytes, width, height, time }], name }
   out: { progress: { state, part } } many times, then once { result } as engine.mjs returns it */
import { reconstruct, WORDS } from './engine.mjs';

self.onmessage = (e) => {
  const { frames, name } = e.data;
  const list = frames.map((f) => ({ data: new Uint8ClampedArray(f.data), width: f.width, height: f.height, time: f.time }));
  let state = '', last = 0;
  const tell = (s, part) => { const t = performance.now(); if (s === state && t - last < 120 && part < 1) return; state = s; last = t; self.postMessage({ progress: { state: s, part: Math.max(0, Math.min(1, part)) } }); };      /* not more often than the page can show */
  let r;
  try { r = reconstruct(list, { tell, name }); } catch (err) { r = { ok: false, code: 'failed', text: WORDS.failed, report: null, detail: String((err && err.message) || err) }; }
  const move = r.ok ? [r.glb.buffer, r.model.pos.buffer, r.model.normal.buffer, r.model.uv.buffer, r.model.tri.buffer, r.model.image.data.buffer] : [];
  self.postMessage({ result: r }, move);
};
