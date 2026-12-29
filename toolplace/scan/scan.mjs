/* From a film of a tool on a sheet of A4 to a model of it, in the page. Nothing leaves the computer.

     import { scan } from './scan/scan.mjs';
     const job = scan(file, { onProgress: ({ state, part }) => ... });      // file: a video File or Blob (or its address on this site), or a list of pictures
     const result = await job.done;                                         // job.cancel() stops it
     if (result.ok) { result.glb, result.file, result.report, result.warnings } else { result.code, result.text }

   state is 'reading' (the film), 'sheet' (finding the sheet), 'shape' (building the shape) or 'colour' (colouring); part runs
   from 0 to 1 within each. The film is read here, on the page; the model is built in a worker (scan-worker.mjs).
   pick() and between() are for the two clicks on the finished model: where the gripper holds the tool, and where the tool works. */
import { LIMITS, WORDS, WORDS_ZH } from './engine.mjs';
import { luma, sharpness } from './image.mjs';

export { LIMITS, WORDS, WORDS_ZH };                       /* WORDS[code]: the sentence in English; WORDS_ZH[code]: in Chinese */
export const STATES = ['reading', 'sheet', 'shape', 'colour'];

const no = (code, extra = {}) => ({ ok: false, code, text: WORDS[code], report: null, warnings: [], ...extra });

export function scan(source, { onProgress = () => {}, name = 'scan' } = {}) {
  let worker = null, stopped = false, settle = null, timer = null;
  const tell = (state, part) => { if (!stopped) { try { onProgress({ state, part }); } catch (e) { /* the page's own business */ } } };
  const finish = (r) => { if (timer) clearTimeout(timer); if (worker) { worker.terminate(); worker = null; } if (settle) { const s = settle; settle = null; s(r); } };
  const done = new Promise((resolve) => {
    settle = resolve;
    (async () => {
      const t0 = performance.now();
      timer = setTimeout(() => { stopped = true; finish(no('too-slow')); }, 3 * LIMITS.seconds * 1000);
      tell('reading', 0);
      let frames;
      try { frames = Array.isArray(source) ? plain(source) : await read(source, (p) => tell('reading', p), () => stopped); } catch (e) { return finish(no(e && WORDS[e.message] ? e.message : Array.isArray(source) ? 'failed' : 'no-video', e && e.detail ? { detail: e.detail } : {})); }
      if (stopped) return;
      if (frames.length < LIMITS.least) return finish(no('few-pictures'));
      const reading = (performance.now() - t0) / 1000;
      worker = new Worker(new URL('./scan-worker.mjs', import.meta.url), { type: 'module' });
      worker.onerror = (e) => finish(no('failed', { detail: String((e && e.message) || e) }));
      worker.onmessage = (e) => {
        if (e.data.progress) return tell(e.data.progress.state, e.data.progress.part);
        const r = e.data.result;
        if (r.report) { r.report.seconds = { reading: Math.round(reading * 100) / 100, ...r.report.seconds, all: Math.round((performance.now() - t0) / 10) / 100 }; r.warnings = r.report.warnings; } else r.warnings = [];
        if (r.ok) r.file = new File([r.glb], `${name}.glb`, { type: 'model/gltf-binary' });
        finish(r);
      };
      worker.postMessage({ frames, name }, frames.map((f) => f.data));
    })().catch((e) => finish(no('failed', { detail: String((e && e.message) || e) })));      /* done always resolves */
  });
  return { done, cancel() { if (!settle) return; stopped = true; finish(no('stopped')); } };
}

/* pictures given by the page: ImageData, or { data, width, height }, all of one size, in the order they were taken. At most
   LIMITS.frames are used, spread evenly; larger ones are made smaller, to LIMITS.long on the long side. The page's own buffers
   are left alone. */
function plain(list) {
  const n = Math.min(list.length, LIMITS.frames), out = [];
  let canvas = null, small = null;
  for (let i = 0; i < n; i++) {
    const k = n === list.length ? i : Math.round(i * (list.length - 1) / (n - 1)), f = list[k], scale = LIMITS.long / Math.max(f.width, f.height);
    const bytes = f.data instanceof ArrayBuffer ? new Uint8ClampedArray(f.data) : new Uint8ClampedArray(f.data.buffer, f.data.byteOffset, f.data.byteLength);
    if (f.width !== list[0].width || f.height !== list[0].height || bytes.length !== f.width * f.height * 4) throw Object.assign(new Error('failed'), { detail: 'the pictures have to be RGBA and all of one size' });
    if (scale >= 1) { out.push({ data: bytes.slice().buffer, width: f.width, height: f.height, time: f.time ?? k / 30 }); continue; }
    const w = Math.round(f.width * scale), h = Math.round(f.height * scale);
    if (!canvas) { canvas = document.createElement('canvas'); small = document.createElement('canvas'); }
    canvas.width = f.width; canvas.height = f.height; small.width = w; small.height = h;
    canvas.getContext('2d').putImageData(new ImageData(bytes, f.width, f.height), 0, 0);
    const pen = small.getContext('2d', { willReadFrequently: true }); pen.drawImage(canvas, 0, 0, w, h);
    out.push({ data: pen.getImageData(0, 0, w, h).data.buffer, width: w, height: h, time: f.time ?? k / 30 });
  }
  return out;
}

/* The film: LIMITS.frames pictures spread evenly over it, the long side at most LIMITS.long. Of every three places looked at, the
   two sharpest are kept, so that pictures blurred by a shaking hand are left out. */
async function read(file, tell, stopped) {
  const own = typeof file !== 'string', url = own ? URL.createObjectURL(file) : file, video = document.createElement('video');      /* a film of the same site may be given by its address */
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  const wait = (name, ms) => new Promise((resolve, reject) => {
    const end = (f, v) => { clearTimeout(t); video.removeEventListener(name, ok); video.removeEventListener('error', bad); f(v); };
    const ok = () => end(resolve), bad = () => end(reject, new Error('no-video')), t = setTimeout(() => end(reject, new Error('no-video')), ms);
    video.addEventListener(name, ok); video.addEventListener('error', bad);
  });
  try {
    video.src = url;
    await wait('loadeddata', 20000);
    const length = video.duration, vw = video.videoWidth, vh = video.videoHeight;
    if (!(length > 0) || !isFinite(length) || !vw || !vh) throw new Error('no-video');
    if (length < 4) throw new Error('few-pictures');
    const k = Math.min(1, LIMITS.long / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k);
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    const groups = LIMITS.frames / 2, out = [];
    for (let g = 0; g < groups; g++) {
      const three = [];
      for (let j = 0; j < 3; j++) {
        if (stopped()) return [];
        const time = length * (0.01 + 0.98 * (g * 3 + j + 0.5) / (groups * 3));
        video.currentTime = time;
        await wait('seeked', 10000);
        pen.drawImage(video, 0, 0, w, h);
        const data = pen.getImageData(0, 0, w, h).data;
        three.push({ data: data.buffer, width: w, height: h, time, sharp: sharpness(luma(data, w * h), w, h) });
      }
      three.sort((a, b) => b.sharp - a.sharp); three.length = 2; three.sort((a, b) => a.time - b.time);
      for (const f of three) out.push({ data: f.data, width: f.width, height: f.height, time: f.time });
      tell((g + 1) / groups);
    }
    return out;
  } finally {
    video.removeAttribute('src'); video.load(); if (own) URL.revokeObjectURL(url);
  }
}

/* ---------- the two clicks ---------- */

/* Where a ray meets the model. model: result.model (pos in metres, tri); from, way: a point and a direction in the model's own
   space (metres, y up, the sheet at y = 0). Returns { point: [x, y, z], triangle } or null */
export function pick(model, from, way) {
  const { pos, tri } = model; let best = Infinity, hit = -1;
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2], e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
    const px = way[1] * e2z - way[2] * e2y, py = way[2] * e2x - way[0] * e2z, pz = way[0] * e2y - way[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-18) continue;
    const sx = from[0] - pos[a], sy = from[1] - pos[a + 1], sz = from[2] - pos[a + 2], u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (way[0] * qx + way[1] * qy + way[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const d = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (d > 1e-9 && d < best) { best = d; hit = t / 3; }
  }
  return hit < 0 ? null : { point: [from[0] + way[0] * best, from[1] + way[1] * best, from[2] + way[2] * best], triangle: hit };
}

/* From where the gripper holds the tool to where the tool works. grip, work: points on the model in metres, as pick() gives them.
   Returns millimetres: { distance, offset: [x, y, z], direction: [x, y, z] of length 1 } */
export function between(grip, work) {
  const o = [0, 1, 2].map((i) => (work[i] - grip[i]) * 1000), d = Math.hypot(o[0], o[1], o[2]), r = (x) => Math.round(x * 10) / 10;
  return { distance: r(d), offset: o.map(r), direction: d > 0 ? o.map((x) => Math.round(x / d * 1000) / 1000) : [0, 0, 0] };
}
