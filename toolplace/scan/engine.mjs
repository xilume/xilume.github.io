/* From pictures of a thing on a sheet of A4 to a model of it. Runs in a worker (scan-worker.mjs) or in Node; needs no page.

   reconstruct(frames, { tell }) -> { ok: true, glb, report, model } or { ok: false, code, text, report }

   frames: [{ data: RGBA bytes, width, height, time }], all of one size, in the order they were taken, once around the thing.
   tell(state, part): state is 'sheet', 'shape' or 'colour'; part runs from 0 to 1 within the state.

   It says no instead of handing out a wrong model (the codes and their plain words are in WORDS): when the cameras cannot be found
   from the sheet, when the film covers less than three quarters of a circle, when the shape comes out in pieces, when the pictures
   show much that the shape does not have, and when a large part of the skin has a colour that paper or its shadow could have.

   The shape is what the outlines leave (carve.mjs). That is all it knows: a flat top comes out too high, a hollow is filled. */
import { luma } from './image.mjs';
import { locate } from './track.mjs';
import { raster, flatten, plane, outline, mend, bridge } from './ground.mjs';
import { block, cut, keep, fill, soften, missed } from './carve.mjs';
import { skin, smooth, thin, measureMesh } from './mesh.mjs';
import { paint } from './texture.mjs';
import { encodeJPEG } from './jpeg.mjs';
import { writeGLB } from './glb.mjs';

export const LIMITS = { frames: 80, least: 24, long: 1280, triangles: 15000, texture: 1024, bytes: 900000, seconds: 60 };

export const WORDS = {
  'few-pictures': 'There are too few pictures. Film once around the tool, slowly, for 15 to 30 seconds.',
  'no-sheet': 'The sheet of A4 was not found. All four edges of the sheet have to be in the picture for most of the film, on a desk that is darker than the paper.',
  'sheet-hidden': 'The sheet was not fully in the picture some of the time. Those pictures were left out.',
  'sheet-not-flat': 'The edges of the sheet do not fit a flat sheet of A4 well. Sizes can be off by a few millimetres. Is the sheet lying flat?',
  'camera-error': 'The pictures do not fit a flat sheet of A4. Is it A4, lying flat, and was the tool left where it was?',
  'part-circle': 'The film stops a little short of a full circle. The side that was not filmed is less exact.',
  'half-circle': 'The film does not go far enough round the tool. Film once all the way around it.',
  'camera-high': 'The camera stayed high above the desk all the way round. Flat and round tops come out too high. Film again and hold the phone lower for part of the circle.',
  'no-paper': 'The paper could not be told from the rest. Use a plain white sheet in even light.',
  'nothing-found': 'Nothing was found on the sheet. Put the tool in the middle of the sheet; it must not have the colour of the paper.',
  'like-paper': 'A large part of the tool is white, grey or shiny like the paper and its shadow, so it cannot be told from them.',
  'pale-parts': 'Parts of the tool are white, grey or shiny like the paper and its shadow. They may be missing or too thick.',
  'pieces': 'The tool came out in separate pieces. A part between them is too thin, or too much like the paper, to be told from it.',
  'parts-lost': 'A large part of what the pictures show is not in the shape: thin wires, or parts that look like the paper.',
  'off-sheet': 'The tool reaches over the edge of the sheet. That part is less exact.',
  'too-large': 'The thing is larger than this can measure (60 cm).',
  'no-video': 'The film could not be read. Use an MP4 or MOV file from a phone.',
  'too-slow': 'This took far too long on this computer. Nothing was made.',
  'failed': 'Something went wrong while building the model. Nothing was made.',
  'stopped': 'Stopped.'
};
/* the same sentences for the Chinese pages, by the same codes */
export const WORDS_ZH = {
  'few-pictures': '画面太少。请绕着工具慢慢拍一整圈，拍 15 到 30 秒',
  'no-sheet': '没有找到 A4 纸。拍摄时纸的四条边要一直在画面里，桌面要比纸暗',
  'sheet-hidden': '有一段时间纸没有完整出现在画面里，这些画面没有用上',
  'sheet-not-flat': '纸的四条边和一张平放的 A4 纸对得不太准，尺寸可能差几毫米。纸放平了吗？',
  'camera-error': '画面和一张平放的 A4 纸对不上。请确认用的是 A4 纸，纸是平的，拍摄中没有动过工具',
  'part-circle': '没有拍满一整圈，没拍到的那一侧不够准',
  'half-circle': '绕工具拍得不够多。请绕着它拍完整的一圈',
  'camera-high': '手机一直举得比较高，平的和圆的顶面会偏高。请重拍，并在其中一段把手机放低',
  'no-paper': '分不出哪里是纸。请用一张纯白的纸，光线要均匀',
  'nothing-found': '纸上没有找到东西。请把工具放在纸的中间，工具不能和纸一个颜色',
  'like-paper': '工具上有一大部分是白色、灰色或反光的，和纸以及纸上的影子分不开',
  'pale-parts': '工具上有些部分是白色、灰色或反光的，和纸以及纸上的影子相近，这些部分可能缺失或偏厚',
  'pieces': '扫出来的工具断成了几块。中间那一段太细，或者和纸太像，分辨不出来',
  'parts-lost': '画面里看到的东西有一大部分没有进到模型里：细铁丝，或者和纸很像的部分',
  'off-sheet': '工具伸出了纸的边缘，伸出去的部分不够准',
  'too-large': '东西太大，超出了能测的范围（60 厘米）',
  'no-video': '这个视频读不出来。请用手机拍的 MP4 或 MOV 文件',
  'too-slow': '在这台电脑上花的时间太长，没有生成模型',
  'failed': '生成模型时出了错，没有生成模型',
  'stopped': '已停止'
};

const no = (code, report, extra = '') => ({ ok: false, code, text: WORDS[code] + extra, report });

export function reconstruct(frames, { tell = () => {}, name = 'scan', share = 0.15, strict = 0.07, blur = 1 } = {}) {
  const t0 = now(), report = { frames: { given: frames.length, used: 0 }, camera: null, around: null, size: null, triangles: 0, bytes: 0, seconds: {}, warnings: [] };
  const warn = (code, extra = '') => { if (!report.warnings.some((w) => w.code === code)) report.warnings.push({ code, text: WORDS[code] + extra }); };
  if (frames.length < LIMITS.least) return no('few-pictures', report);
  const w = frames[0].width, h = frames[0].height, unit = Math.max(w, h) / 1280;
  const made = []; for (const f of frames) if (!f.grey) { f.grey = luma(f.data, w * h); made.push(f); }

  /* 1. the sheet and the cameras */
  tell('sheet', 0);
  const found = locate(frames, (p) => tell('sheet', p));
  for (const f of made) f.grey = null;                                    /* only the sheet is looked for in grey */
  if (found.refuse) return no('no-sheet', report);
  const use = [], cams = [];
  for (let i = 0; i < frames.length; i++) if (found.cams[i]) { use.push(frames[i]); cams.push(found.cams[i]); }
  report.frames.used = use.length;
  report.camera = { error: round(found.rms / unit, 2), focal: round(found.f, 1), lens: round(found.k1, 4), width: w, height: h };
  if (use.length < LIMITS.least || use.length < 0.5 * frames.length) return no('no-sheet', report);
  if (use.length < 0.9 * frames.length) warn('sheet-hidden');
  if (found.rms / unit > 2.5) return no('camera-error', report);
  if (found.rms / unit > 1.0) warn('sheet-not-flat');
  const az = cams.map((c) => Math.atan2(c.C[2], c.C[0])).sort((a, b) => a - b); let gap = 2 * Math.PI - (az[az.length - 1] - az[0]);
  for (let i = 1; i < az.length; i++) gap = Math.max(gap, az[i] - az[i - 1]);
  const el = cams.map((c) => Math.atan2(c.C[1], Math.hypot(c.C[0], c.C[2])) * 180 / Math.PI);
  report.around = { degrees: Math.round(360 - gap * 180 / Math.PI), lowest: Math.round(Math.min(...el)), highest: Math.round(Math.max(...el)), away: Math.round(cams.reduce((s, c) => s + Math.hypot(c.C[0], c.C[1], c.C[2]), 0) / cams.length) };
  /* Measured: down to three quarters of a circle the model is as good as from a full one. With less, the paper behind the tool is
     hidden in most pictures, and what is taken for paper there is the tool: the shape grows lumps in the air. */
  if (report.around.degrees < 270) return no(use.length < 0.9 * frames.length ? 'no-sheet' : 'half-circle', report);
  if (report.around.degrees < 320) warn('part-circle');
  /* Outlines cannot cut the air above a flat or round top below the line of the lowest camera. What stays is as high as half the
     width of the top times the tangent of that camera's angle above the desk: a third of it at 20 degrees, all of it at 45. */
  if (report.around.lowest > 35) warn('camera-high');
  report.seconds.sheet = round((now() - t0) / 1000, 2);

  /* 2. the shape: first roughly in a wide block, then finely where the tool is */
  const t1 = now(); tell('shape', 0);
  const shapeOf = (g, G, D, pick, from, to, fine) => {
    const views = cams.map((c, i) => ({ C: c.C, away: c.away, edge: outline(g.masks[i], G.w, G.h), mask: g.masks[i] }));
    const c = cut(views, G, D, { need: 3, share, strict: fine ? strict : share, tell: (p) => tell('shape', from + (to - from) * p) });
    if (fine && blur) soften(c.phi, D, blur);
    const kept = keep(c.phi, D, pick);
    if (fine && kept) fill(c.phi, D);
    return { phi: c.phi, kept, lost: fine && kept ? missed(views, G, c.phi, D) : 0 };
  };
  const G0 = raster(-448, -448, 448, 448, 2), D0 = block(-300, 300, -300, 300, 240, 4);
  let land = flatten(use, cams, G0, { k: 2 }); tell('shape', 0.08);
  let g = plane(land); if (g.refuse) return no('no-paper', report);
  const gains = land.gains, rough = shapeOf(g, G0, D0, { share: 0.02, level: -3 }, 0.1, 0.18);
  land = null;
  if (!rough.kept) return no('nothing-found', report);
  const k0 = rough.kept;
  if (k0.x[0] <= -296 || k0.x[1] >= 296 || k0.z[0] <= -296 || k0.z[1] >= 296 || k0.y[1] >= 236) return no('too-large', report);
  const m = 6, bx = [k0.x[0] - m, k0.x[1] + m], bz = [k0.z[0] - m, k0.z[1] + m], top = k0.y[1] + m;
  const v = Math.max(0.6, Math.cbrt((bx[1] - bx[0]) * (bz[1] - bz[0]) * top / 3e6)), D = block(bx[0], bx[1], bz[0], bz[1], top, v);
  let rx0 = bx[0], rx1 = bx[1], rz0 = bz[0], rz1 = bz[1];                 /* the part of the plane that rays through the block can end on */
  for (const c of cams) for (const x of bx) for (const z of bz) { const s = c.C[1] / Math.max(40, c.C[1] - top), px = c.C[0] + (x - c.C[0]) * s, pz = c.C[2] + (z - c.C[2]) * s; rx0 = Math.min(rx0, px); rx1 = Math.max(rx1, px); rz0 = Math.min(rz0, pz); rz1 = Math.max(rz1, pz); }
  rx0 = Math.max(-448, rx0 - 4); rx1 = Math.min(448, rx1 + 4); rz0 = Math.max(-448, rz0 - 4); rz1 = Math.min(448, rz1 + 4);
  const s = Math.max(v, Math.sqrt((rx1 - rx0) * (rz1 - rz0) / 700e3)), G = raster(rx0, rz0, rx1, rz1, s);
  land = flatten(use, cams, G, { k: 1, gains }); tell('shape', 0.3);
  g = plane(land); if (g.refuse) return no('no-paper', report);
  land = null;
  /* Glints and white letters on the tool look like the plane. Strips of it up to 2 mm across between two parts of the tool, and
     islands of it up to 100 mm2 inside the tool, are taken as tool: a real hole of that size is closed with them. */
  for (const mask of g.masks) { bridge(mask, G.w, G.h, Math.max(1, Math.round(2 / s))); mend(mask, G.w, G.h, Math.round(100 / (s * s))); }
  tell('shape', 0.4);
  const fine = shapeOf(g, G, D, { share: 0.1, level: 0 }, 0.45, 0.8, true);
  if (!fine.kept) return no('nothing-found', report);
  report.lost = round(fine.lost, 3);                                      /* how much of what the pictures show the shape does not have */
  if (fine.kept.kept > 1) return no('pieces', report);                    /* a tool is one thing: a model in pieces is a wrong model */
  if (fine.lost > 0.2) return no('parts-lost', report);                   /* measured: 0.35 for a whisk, at most 0.1 for the others, 0.03 with a drifting exposure */
  let mesh = skin(fine.phi, D); tell('shape', 0.85);
  if (!mesh.tri.length) return no('nothing-found', report);
  smooth(mesh, 8); mesh = thin(mesh, LIMITS.triangles - 200); tell('shape', 1);
  const mm = measureMesh(mesh);
  if (!mm.closed || mm.volume < 30) return no('nothing-found', report);
  report.size = { x: round(mm.hi[0] - mm.lo[0], 1), y: round(mm.hi[1], 1), z: round(mm.hi[2] - mm.lo[2], 1), ...along(mesh) };
  report.box = { min: mm.lo.map((x) => round(x, 1)), max: mm.hi.map((x) => round(x, 1)) };
  report.volume = Math.round(mm.volume); report.grid = { step: round(v, 2), dot: round(s, 2) };
  if (mm.lo[0] < -150 || mm.hi[0] > 150 || mm.lo[2] < -106.5 || mm.hi[2] > 106.5) warn('off-sheet');
  report.seconds.shape = round((now() - t1) / 1000, 2);

  /* 3. the colours, and the file */
  const t2 = now(); tell('colour', 0);
  const skinned = paint(mesh, use, cams, { gains, white: g.white, masks: g.masks, G, phi: fine.phi, D, size: LIMITS.texture, tell: (p) => tell('colour', 0.8 * p) });
  report.grey = round(skinned.like, 2);                                   /* how much of the skin has a colour that paper or its shadow could have */
  /* Measured on twelve tools: the ones that came out right have at most 0.28 of such skin, the ones with torn blades and handles
     of steel 0.53 and more. The line is drawn between them. */
  if (skinned.like > 0.4) return no('like-paper', report);
  if (skinned.like > 0.33) warn('pale-parts');
  const pos = new Float32Array(skinned.pos.length); for (let i = 0; i < pos.length; i++) pos[i] = skinned.pos[i] / 1000;
  const extras = { toolplace: { kind: 'scan', size_mm: [report.size.x, report.size.y, report.size.z], pictures: use.length, camera_error_px: report.camera.error } };
  let glb = null, quality = 88;
  for (; quality >= 40; quality -= 12) {
    glb = writeGLB({ name, pos, normal: skinned.normal, uv: skinned.uv, tri: skinned.tri, jpeg: encodeJPEG(skinned.image, quality), extras });
    if (glb.length <= LIMITS.bytes) break;
  }
  tell('colour', 1);
  report.triangles = skinned.tri.length / 3; report.corners = pos.length / 3; report.bytes = glb.length; report.texture = { size: LIMITS.texture, quality: Math.max(40, quality), patches: skinned.patches, dots: round(skinned.scale, 2) };
  report.seconds.colour = round((now() - t2) / 1000, 2); report.seconds.all = round((now() - t0) / 1000, 2);
  return { ok: true, glb, report, model: { pos, normal: skinned.normal, uv: skinned.uv, tri: skinned.tri, image: skinned.image } };
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const round = (x, d) => { const k = 10 ** d; return Math.round(x * k) / k; };

/* the longest way across the tool seen from above, and the width at right angles to it */
function along(mesh) {
  const { pos } = mesh; let best = null;
  for (let a = 0; a < 180; a += 2) {
    const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let lo = Infinity, hi = -Infinity, lo2 = Infinity, hi2 = -Infinity;
    for (let i = 0; i < pos.length; i += 3) { const p = pos[i] * c + pos[i + 2] * s, q = -pos[i] * s + pos[i + 2] * c; if (p < lo) lo = p; if (p > hi) hi = p; if (q < lo2) lo2 = q; if (q > hi2) hi2 = q; }
    if (!best || (hi - lo) * (hi2 - lo2) < best.area) best = { area: (hi - lo) * (hi2 - lo2), a: hi - lo, b: hi2 - lo2 };
  }
  return { length: round(Math.max(best.a, best.b), 1), width: round(Math.min(best.a, best.b), 1) };
}
