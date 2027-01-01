/* The 3D file on /toolplace/publish/files/. A maker drops an STL, OBJ or 3MF file; it is read in a worker in this tab, stood on the tool module on
   the sheet of A4, and its size is read. Mass and balance point are never computed: a wrong one on a robot tool is a safety number.
   The file never leaves the computer: this module and the reader behind it (mesh-worker.mjs, mesh.mjs) make no request with it and store nothing.
   The form works without any of this. Without WebGL the size still comes. files.js takes the result through window.XLPublish. */
const d = document, zh = /^zh/i.test(d.documentElement.lang || '');
const $ = (s, c) => (c || d).querySelector(s), $$ = (s, c) => [...(c || d).querySelectorAll(s)];
const T = (en, cn) => (zh ? cn : en);
const work = $('[data-bench]');
if (work) init();

function init() {
  const stage = $('[data-model]', work), input = $('[data-file]', work), line = $('[data-odd]', work.parentNode), choose = $('[data-choose]', work);
  const P = window.XLPublish || { shape() {}, fill() {} };
  const SIDES = ['-z', '+z', '-y', '+y', '-x', '+x'];
  const small = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4;
  const LIMITS = small ? { bytes: 20e6, triangles: 300000 } : { bytes: 60e6, triangles: 1000000 };
  const n = (v) => Math.round(v).toLocaleString('en-US');
  let worker = null, id = 0, view = null, cur = null, round = 0;
  /* cur: what the reader said about the open file: { name, example, file, mesh, points, at, first } */

  /* ---------- what the page says when a file cannot be read: what it is, and the way out ---------- */
  const KIND = { step: 'STEP', iges: 'IGES', sldprt: 'SolidWorks', f3d: 'Fusion', glb: 'glTF', gltf: 'glTF', ply: 'PLY', fbx: 'FBX', dae: 'Collada', amf: 'AMF', '3ds': '3DS', parasolid: 'Parasolid', acis: 'ACIS', inventor: 'Inventor', catia: 'CATIA', prt: 'Creo / NX',
    solidedge: 'Solid Edge', jt: 'JT', '3dm': 'Rhino', skp: 'SketchUp', dwg: 'DWG', dxf: 'DXF', fcstd: 'FreeCAD', scad: 'OpenSCAD', brep: 'BREP', usd: 'USD', blend: 'Blender', gcode: 'G-code', zip: 'ZIP', pdf: 'PDF' };
  const PICTURE = /^(png|jpe?g|webp|gif|heic|heif|bmp|tiff?|svg|avif)$/;
  function sorry(e, name) {
    const mb = (b) => Math.ceil(b / 1e5) / 10;          /* up: 60.04 MB is over a limit of 60, not 60.0 */
    switch (e.code) {
      case 'unsupported': {
        const f = String(e.format || 'unknown');
        if (PICTURE.test(f)) return T('This is a picture. Export the tool from your CAD program as STL, OBJ or 3MF, or fill in the form without a file.', '这是图片。请在 CAD 软件里把工具导出为 STL、OBJ 或 3MF，没有 3D 文件也可以直接填表单');
        if (f === 'unknown') return T('This page reads STL, OBJ and 3MF files. Export the tool as one of them, or fill in the form without a file.', '本页可以读取 STL、OBJ 和 3MF 文件。请导出其中一种，没有 3D 文件也可以直接填表单');
        const k = KIND[f] || '.' + f;
        return T(`This is a ${k} file. Export the tool from your CAD program as STL, OBJ or 3MF, or fill in the form without a file.`, `这是 ${k} 文件。请在 CAD 软件里把工具导出为 STL、OBJ 或 3MF，没有 3D 文件也可以直接填表单`);
      }
      case 'truncated': return T('The file is incomplete. Export it again and choose the new file.', '文件不完整，请重新导出，再选择新的文件');
      case 'broken': return T('This 3MF file cannot be opened. Save it again from your CAD program or slicer, or export an STL file.', '这个 3MF 文件打不开。请在 CAD 或切片软件里重新保存，或者导出 STL 文件');
      case 'numbers': return e.detail === 'comma'
        ? T('This file writes decimals with a comma, so its numbers cannot be told apart. Export it again with a decimal point.', '这个文件的小数用逗号书写，数字分不清。请改用小数点重新导出')
        : T('The positions in this file are not valid numbers. Export it again and choose the new file.', '文件里的坐标不是有效数字，请重新导出，再选择新的文件');
      case 'empty': return T('The file holds no triangles. Export the solid body again as STL, OBJ or 3MF.', '文件里没有三角面。请把实体重新导出为 STL、OBJ 或 3MF');
      case 'too-large': return T(`This file is ${mb(e.bytes)}\u00a0MB and this device reads up to ${mb(e.limit)}\u00a0MB. Export it with a coarser tolerance: 0.1\u00a0mm is enough for the shape.`, `这个文件 ${mb(e.bytes)}\u00a0MB，这台设备最多读取 ${mb(e.limit)}\u00a0MB。请用更粗的精度重新导出，0.1\u00a0mm 就够描述外形`);
      case 'too-many-triangles': return T(`This file has ${e.atLeast && e.atLeast > e.triangles ? 'more than ' + n(e.atLeast) : n(e.triangles)} triangles and this device reads up to ${n(e.limit)}. Export it with a coarser tolerance: 0.1\u00a0mm is enough for the shape.`, `这个文件有${e.atLeast && e.atLeast > e.triangles ? '超过 ' + n(e.atLeast) : ' ' + n(e.triangles)} 个三角面，这台设备最多读取 ${n(e.limit)} 个。请用更粗的精度重新导出，0.1\u00a0mm 就够描述外形`);
      case 'out-of-memory': return T('The browser ran out of memory on this file. Close other tabs and try again, or export it with a coarser tolerance.', '浏览器读这个文件时内存不够。请关掉其他标签页再试，或者用更粗的精度重新导出');
      default: return T(`${name || 'This file'} could not be read here. Fill in the form without it and attach the file to the email that the form opens.`, `这里读不了${name ? ' ' + name : '这个文件'}。可以直接填表单，再把文件附在表单打开的邮件里`);
    }
  }

  /* ---------- the three states ---------- */
  function show(state) { work.setAttribute('data-state', state); $('[data-drop]', work).hidden = state !== 'empty'; $('[data-busy]', work).hidden = state !== 'busy'; $('[data-placed]', work).hidden = state !== 'placed'; }
  function progress(v) { const bar = $('[data-bar]', work); bar.setAttribute('aria-valuenow', Math.round(v * 100)); bar.firstElementChild.style.width = (v * 100).toFixed(1) + '%'; }
  function shut() { round++; if (view) { view.close(); view = null; } }
  function stop() { if (worker) { worker.terminate(); worker = null; } }
  function clear(words) {
    stop(); shut(); cur = null; show('empty'); line.textContent = words || ''; P.shape(null);
  }
  function post(m) { m.id = ++id; worker.postMessage(m); }
  function take(file, name, example) {
    stop(); shut(); cur = { name, example: !!example }; line.textContent = '';
    progress(0); $('[data-busy-text]', work).textContent = T('Reading the file', '正在读取文件'); show('busy');
    worker = new Worker(new URL('./mesh-worker.mjs', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => got(e.data);
    worker.onerror = () => fail({ code: 'internal' });
    post(Object.assign({ type: 'load', file, name, limits: LIMITS, points: 5000 }, example ? { unit: 'mm' } : {}));
  }
  function fail(error) { clear(sorry(error, cur && cur.name)); choose.focus({ preventScroll: true }); }
  function got(m) {
    if (!cur) return;
    if (m.type === 'progress') { progress(m.fraction); return; }
    if (m.type === 'error') { fail(m.error); return; }
    if (m.type === 'file') { cur.file = m.file; $('[data-busy-text]', work).textContent = T(`Reading ${n(m.file.triangles)} triangles`, `正在读取 ${n(m.file.triangles)} 个三角面`); return; }
    if (m.id !== id) return;
    if (m.type === 'mesh') { const first = !cur.mesh; cur.mesh = m; cur.at = sideOf(m); if (first || !m.placement.chosen.mount) cur.first = cur.at; placed(first); }
    if (m.type === 'points' && cur.mesh) { cur.points = m.n; tell(); }
  }

  /* ---------- a file is open ---------- */
  function sideOf(m) {
    const pl = m.placement, face = pl.face >= 0 && m.faces.find((f) => f.index === pl.face);
    return face && face.facing ? face.facing.toLowerCase() : pl.mount && pl.mount.axis ? pl.mount.axis : SIDES[0];
  }
  const step = () => (SIDES.indexOf(cur.at) - SIDES.indexOf(cur.first) + 6) % 6 + 1;
  function tell() {
    const pl = cur.mesh.placement;
    P.shape({ example: cur.example, size_mm: pl.size.map((v) => v * 1000), bounds: pl.bounds, points: cur.points, unit: pl.unit, side: step(), quarter: pl.quarter || 0 });
  }
  function placed(first) {
    const m = cur.mesh, pl = m.placement, u = cur.file.unit, says = $('[data-size]', work), fold = $('[data-unit]', work), note = $('[data-unit-note]', work), side = $('[data-side]', work);
    const size = pl.size.map((v) => Math.round(v * 1000)).join('\u00a0×\u00a0') + '\u00a0mm';
    show('placed');
    says.textContent = cur.example ? T(`Example, the screwdriver without its tool module: ${size}`, `示例，电动螺丝刀，不含工具模块：${size}`) : T(`Your part: ${size}`, `你做的部分：${size}`);
    $('[data-file-name]', work).textContent = cur.example ? '' : cur.name;          /* shown here only: it goes into no field */
    fold.hidden = cur.example;
    $$('input[name="file_unit"]', work).forEach((r) => { r.checked = r.value === pl.unit; });
    note.hidden = pl.chosen.unit || u.sure !== false || cur.example;
    if (first) fold.open = !note.hidden;          /* open by itself only where the unit is in doubt */
    if (!note.hidden) { const L = u.longest, other = pl.unit === 'mm' ? 'in' : 'mm', W = { mm: T('millimetres', '毫米'), cm: T('centimetres', '厘米'), m: T('metres', '米'), in: T('inches', '英寸') }; note.textContent = T(`The file does not say its unit. Read in ${W[pl.unit]}, the longest side is ${n(L[pl.unit])}\u00a0mm. Read in ${W[other]}, it is ${n(L[other])}\u00a0mm. Choose the unit that makes the size right.`, `文件没有写明单位。按${W[pl.unit]}读，最长边是 ${n(L[pl.unit])}\u00a0mm；按${W[other]}读是 ${n(L[other])}\u00a0mm。请选一个尺寸正确的单位`); }
    side.textContent = pl.chosen.mount ? side.getAttribute('data-text').replace('{n}', step()) : '';
    $('[data-fill]', work).hidden = cur.example;
    if (first) says.focus({ preventScroll: true }); else if (window.XLToolPlace && side.textContent) $('[data-spoken]', work).textContent = side.textContent + (zh ? '，' : '. ') + says.textContent;
    tell(); draw(m, says.textContent);
  }
  /* the part on its module on the sheet. The files for it are fetched when the first model is there */
  async function draw(m, label) {
    shut(); const mine = round;
    try {
      const [{ open }, { stand }] = await Promise.all([import('./model-view.mjs'), import('./drop-view.mjs')]);
      if (mine !== round) return;
      const v = await open(stage, { src: stand({ positions: m.positions, normals: m.normals, bounds: m.placement.bounds, closed: m.numbers.closed }), label, help: T('Arrow keys turn, plus and minus zoom', '方向键转动，加号和减号缩放'), onlost: () => { view = null; blind(true); } });
      if (mine !== round) { v.close(); return; }
      view = v; blind(false); if (P.picture) P.picture(v);
    } catch (e) { if (mine === round) blind(true); }
  }
  function blind(on) { $('[data-placed]', work).classList.toggle('is-blind', on); $('[data-blind]', work).hidden = !on; }

  /* ---------- the choices ---------- */
  work.addEventListener('change', (e) => { if (e.target.name === 'file_unit' && cur && cur.mesh && worker) post({ type: 'place', unit: e.target.value }); });
  /* "Turn it over" goes through the six sides of the file's box, beginning with the one the reader chose */
  $('[data-over]', work).addEventListener('click', () => {
    if (!cur || !cur.mesh || !worker) return;
    const m = cur.mesh, next = SIDES[(SIDES.indexOf(cur.at) + 1) % 6];
    /* the best flat face on that side; where there is none, that end of the box */
    const hit = m.mounts.find((x) => x.mount && x.mount.face !== undefined && x.behind <= 0.02 && (m.faces.find((f) => f.index === x.mount.face) || {}).facing === next.toUpperCase());
    post({ type: 'place', mount: hit ? hit.mount : { axis: next }, quarter: 0 });
  });
  $('[data-turn]', work).addEventListener('click', () => { if (cur && cur.mesh && worker) post({ type: 'place', quarter: ((cur.mesh.placement.quarter || 0) + 1) % 4 }); });
  $('[data-fill]', work).addEventListener('click', () => P.fill());
  [$('[data-away]', work), $('[data-stop]', work)].forEach((b) => b.addEventListener('click', () => { clear(); choose.focus({ preventScroll: true }); }));

  /* ---------- a file arrives: the button, a drop anywhere on the page, or the example ---------- */
  const pick = (list) => [...list].find((f) => /\.(stl|obj|3mf)$/i.test(f.name)) || list[0];
  $$('[data-choose]', work).forEach((b) => b.addEventListener('click', () => input.click()));
  input.addEventListener('change', () => { const f = pick(input.files); input.value = ''; if (f) take(f, f.name); });
  $('[data-try]', work).addEventListener('click', async () => {
    try { take((await import('./drop-view.mjs')).example(), T('screwdriver', '电动螺丝刀'), true); } catch (e) { clear(sorry({ code: 'internal' })); }
  });
  let over = 0;
  const files = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (!files(e)) return; e.preventDefault(); over++; work.classList.add('is-over'); });
  addEventListener('dragover', (e) => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  addEventListener('dragleave', (e) => { if (!files(e)) return; over = Math.max(0, over - 1); if (!over) work.classList.remove('is-over'); });
  addEventListener('drop', (e) => {
    if (!files(e)) return;
    e.preventDefault(); over = 0; work.classList.remove('is-over');
    const f = pick(e.dataTransfer.files); if (!f) return;
    take(f, f.name);
    if (work.getBoundingClientRect().top < 56) work.parentNode.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
}
