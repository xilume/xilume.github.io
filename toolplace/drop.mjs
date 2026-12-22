/* The file stage of the publish page. A maker drops an STL, OBJ or 3MF file; it is read in a worker in this tab,
   hung under Basalt and the tool module at true scale, and its size is read. Mass and balance point are never computed here. The file never leaves the computer: this module and the engine behind it
   make no network request and store nothing. The form works without any of this.
   The 3D picture (drop-view.mjs) is fetched when the page is idle or when a file is chosen. Without WebGL the numbers still come. */
const d = document, zh = /^zh/i.test(d.documentElement.lang || '');
const $ = (s, c) => (c || d).querySelector(s), $$ = (s, c) => [...(c || d).querySelectorAll(s)];
const T = (en, cn) => (zh ? cn : en);
const stage = $('[data-stage]');
if (stage) init();

function init() {
  const grid = stage.closest('[data-publish]'), canvas = $('canvas', stage), intro = $('[data-intro]', grid), bench = $('[data-bench]', grid), lineup = $('[data-lineup]');
  const emptyEl = $('[data-empty]', stage), line = $('[data-line]', stage), busy = $('[data-busy]', stage), flip = $('[data-flip]', stage), cap = $('.dropstage__cap', stage), status = $('[data-status]', stage), scale = $('.dropstage__scale', stage), input = $('[data-file]', stage), choose = $('[data-choose]', stage);
  const P = window.XLPublish || { shape() {}, fill() {}, name: () => '' };
  const MODULE = 19.5, SIDES = ['-z', '+z', '-y', '+y', '-x', '+x'];          /* the module is drawn, its height is never lettered */
  const coarse = matchMedia('(pointer: coarse)').matches, small = coarse || (navigator.deviceMemory || 8) <= 4;
  const LIMITS = small ? { bytes: 20e6, triangles: 300000 } : { bytes: 60e6, triangles: 1000000 };
  const n = (v) => Math.round(v).toLocaleString('en-US'), mm = (a) => a.map((v) => Math.round(v * 1000));
  const label = canvas.getAttribute('aria-label'), title = $('[data-title]', stage);
  let askLine = coarse ? line.getAttribute('data-coarse-line') : line.textContent;
  let worker = null, id = 0, view = null, viewing = null, noGL = false, state = 'empty', cur = null, wait = 0;
  /* cur: what the engine said about the file that hangs there: { name, example, file, mesh, points, part (mm), len (mm, with the module), side } */

  const slug = new URLSearchParams(location.search).get('brief'), art = slug && $$('[data-brief-art]', stage).find((i) => i.getAttribute('data-brief-art') === slug);
  if (art) {          /* an open brief is being answered: its drawing hangs where the tool will, and the stage says so */
    art.src = art.getAttribute('data-src'); art.hidden = false; $('.dropstage__ghost', stage).hidden = true; stage.setAttribute('data-brief', slug);
    const b = JSON.parse(($('[data-briefs]') || stage).getAttribute('data-briefs') || '{}')[slug];
    if (b) { title.textContent = title.getAttribute('data-brief-title').replace('{n}', b.low); askLine = line.getAttribute('data-brief-line'); }
  }
  line.textContent = askLine;
  /* a long drawing is made smaller: it ends inside the stage, and on a narrow screen above the words */
  function fitBrief() {
    if (!art || emptyEl.hidden) return;
    stage.style.removeProperty('--wide');
    const b = stage.getBoundingClientRect(), cs = getComputedStyle(stage), room = emptyEl.offsetWidth > b.width * 0.7 ? emptyEl.offsetTop - 14 : b.height - 22;
    const wide = Math.ceil(b.width * (parseFloat(cs.getPropertyValue('--y0')) + art.getAttribute('height') / 3.2 - 18) / room);
    if (wide > parseFloat(cs.getPropertyValue('--wide'))) stage.style.setProperty('--wide', wide);
  }
  fitBrief();

  /* ---------- where the camera stands ---------- */
  function framing() {
    const b = stage.getBoundingClientRect(), cs = getComputedStyle(stage), k0 = b.width / (parseFloat(cs.getPropertyValue('--wide')) || 330);
    if (!cur || !cur.mesh) return { k: k0, ax: parseFloat(cs.getPropertyValue('--ax')) / 100, y: parseFloat(cs.getPropertyValue('--y0')) * k0 };
    /* the tool, Basalt and a piece of the arm above it, clear of the switch at the bottom */
    const top = 60, k = Math.min(b.width / 240, (b.height - 62) / (cur.len + top + 6), b.width * 0.88 / (2 * cur.side));
    return { k, ax: 0.5, y: top * k };
  }
  /* the sentence about the module stays beside the module wherever the camera stands. It ends above a part that is wider than the module */
  let at = null, tall = 0;
  function caption(pose) {
    if (pose) at = pose;
    if (!view || !at) { stage.style.removeProperty('--cap-x'); stage.style.removeProperty('--cap-y'); return; }          /* publish.css places it on the still picture */
    if (!pose || !tall) tall = cap.offsetHeight;
    const tool = cur && cur.mesh, up = tool && cur.side > 40 ? cur.side * at.kx * Math.sqrt(Math.max(0, 1 - (at.k / at.kx) ** 2)) + 8 : 2;
    stage.style.setProperty('--cap-x', (at.w - at.x + (tool ? 37 * at.kx + 12 : 30 * at.kx + 14)).toFixed(0) + 'px');
    stage.style.setProperty('--cap-y', (tool ? at.y + MODULE * at.k - up - tall : at.y + 2 * at.k).toFixed(0) + 'px');
  }
  /* one line that is read aloud in every state */
  let spoken = 0;
  function announce(text) { clearTimeout(spoken); spoken = setTimeout(() => { status.textContent = text; }, 80); }
  function ruler(k) {
    const len = 50 * k < 30 ? 100 : 50 * k > 190 ? 10 : 50;
    scale.style.setProperty('--mm50', (len * k).toFixed(1) + 'px');
    scale.lastElementChild.textContent = len + ' mm';
  }
  /* the reader waits ready: the first file is read at once, also when the network is gone by then */
  let spare = null;
  const reader = () => new Worker(new URL('./mesh-worker.mjs', import.meta.url), { type: 'module' });
  function warm() { if (spare || worker) return; try { spare = reader(); spare.onerror = () => { spare = null; }; } catch (e) { spare = null; } }
  function look() {
    if (view || noGL) return Promise.resolve(view);
    if (!viewing) viewing = import('./drop-view.mjs').then(async (m) => {
      canvas.hidden = false;
      const v = await m.start(canvas, { frame: framing, onpose: (p) => { ruler(p.kx); caption(p); },
        onlive: () => { stage.classList.add('is-live'); scale.hidden = false; },          /* publish.css shows the ruler only beside a tool */
        onlost: () => { stage.classList.remove('is-live'); view = null; noGL = true; scale.hidden = true; flip.hidden = true; if (cur && cur.points) flatStage(); },
        onview: (robot) => $$('[data-view]', flip).forEach((b) => b.setAttribute('aria-pressed', String((b.getAttribute('data-view') === 'robot') === robot))) });
      v.example = m.example; view = v;
      warm();
      return v;
    }).catch(() => { noGL = true; canvas.hidden = true; return null; });
    return viewing;
  }
  /* the picture is not needed to read the page: fetch it when nothing else is going on */
  if (coarse) stage.addEventListener('pointerdown', look, { once: true });          /* on a phone the still picture stands until the stage is touched */
  else if (!(navigator.connection && navigator.connection.saveData)) {
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(look, { timeout: 2500 }) : setTimeout(look, 600));
    if (d.readyState === 'complete') idle(); else addEventListener('load', idle);
  }

  /* ---------- what the page says when a file cannot be read: what it is, and the way out ---------- */
  const KIND = { step: 'STEP', iges: 'IGES', sldprt: 'SolidWorks', f3d: 'Fusion', glb: 'glTF', gltf: 'glTF', ply: 'PLY', fbx: 'FBX', dae: 'Collada', amf: 'AMF', '3ds': '3DS', parasolid: 'Parasolid', acis: 'ACIS', inventor: 'Inventor', catia: 'CATIA', prt: 'Creo / NX',
    solidedge: 'Solid Edge', jt: 'JT', '3dm': 'Rhino', skp: 'SketchUp', dwg: 'DWG', dxf: 'DXF', fcstd: 'FreeCAD', scad: 'OpenSCAD', brep: 'BREP', usd: 'USD', blend: 'Blender', gcode: 'G-code', zip: 'ZIP', pdf: 'PDF' };
  const PICTURE = /^(png|jpe?g|webp|gif|heic|heif|bmp|tiff?|svg|avif)$/;
  function sorry(e, name) {
    const mb = (b) => (b % 1e6 ? (b / 1e6).toFixed(1) : b / 1e6);
    switch (e.code) {
      case 'unsupported': {
        const f = String(e.format || 'unknown');
        if (PICTURE.test(f)) return T('This is a picture. Export the tool from your CAD program as STL, OBJ or 3MF, or fill in the form without a file.', '这是图片。请在 CAD 软件里把工具导出为 STL、OBJ 或 3MF，没有也可以直接填表单');
        if (f === 'unknown') return T('This page reads STL, OBJ and 3MF files. Export the tool as one of them, or fill in the form without a file.', '本页可以读取 STL、OBJ 和 3MF 文件。请导出其中一种，没有也可以直接填表单');
        const k = KIND[f] || '.' + f;
        return T(`This is a ${k} file. Export the tool from your CAD program as STL, OBJ or 3MF, or fill in the form without a file.`, `这是 ${k} 文件。请在 CAD 软件里把工具导出为 STL、OBJ 或 3MF，没有也可以直接填表单`);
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
      default: return T(`${name || 'This file'} could not be read here. The form works without it, and you can send us the file by email afterwards.`, `这里读不了${name ? ' ' + name : '这个文件'}。表单不需要它，发送后可以再用邮件把文件发来`);
    }
  }

  /* ---------- the three states of the stage ---------- */
  /* a file let go further down the page brings the stage into view, and once more when the text above it has gone */
  let come = false;
  const bring = () => stage.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  function show(next, words) {
    state = next;
    if (come && next !== 'busy') { come = false; requestAnimationFrame(bring); }
    stage.setAttribute('data-state', next === 'placed' ? 'placed' : next);
    stage.classList.toggle('is-error', !!words);
    stage.classList.toggle('has-tool', !!(cur && cur.mesh));
    line.textContent = words || askLine; line.classList.toggle('is-said', !!words);
    emptyEl.hidden = next !== 'empty';
    clearTimeout(wait);
    if (next === 'busy') wait = setTimeout(() => { busy.hidden = false; }, 300); else busy.hidden = true;      /* a small file is read before the bar would show */
    const on = next === 'placed';
    flip.hidden = !(on && view);
    bench.hidden = !on;          /* publish.css takes the introduction away while a tool hangs there */
    grid.classList.toggle('is-placed', on);
    canvas.tabIndex = on && view ? 0 : -1;          /* the arrow keys turn a tool; without one there is nothing to turn */
    canvas.setAttribute('aria-label', on ? T(`${cur.example ? 'The screwdriver' : 'Your file'} as ${n(cur.points.n)} points under the tool module and Basalt. Drag it or use the arrow keys to turn it.`, `${cur.example ? '电动螺丝刀' : '你的文件'}显示为 ${n(cur.points.n)} 个点，挂在工具模块和 Basalt 下方，拖动或用方向键可以转动`) : label);
    if (next === 'empty') { announce(words || ''); fitBrief(); }
    caption();
    if (!on) { lineup.hidden = true; stage.classList.remove('is-flat'); }
  }
  function stop() { if (worker) { worker.terminate(); worker = null; } }
  function clear(words) {
    stop(); warm(); cur = null;
    show('empty', words);
    if (view) { view.tool(null); view.glide(0.5); }
    else if (noGL && !canvas.hidden) { canvas.hidden = true; }
    P.shape(null);
  }
  function post(m) { m.id = ++id; worker.postMessage(m); }

  function take(file, name, example) {
    stop(); cur = { name, example: !!example };
    busy.firstElementChild.style.setProperty('--v', 0);
    $('[data-busy-text]', busy).textContent = T('Reading the file', '正在读取文件');
    show('busy');
    look();
    worker = spare || reader(); spare = null;
    worker.onmessage = (e) => got(e.data);
    worker.onerror = () => clear(sorry({ code: 'internal' }, name));
    post(Object.assign({ type: 'load', file, name, limits: LIMITS, points: 5000 }, example ? { unit: 'mm' } : {}));
  }
  async function got(m) {
    if (!cur) return;
    if (m.type === 'progress') { busy.firstElementChild.style.setProperty('--v', m.fraction.toFixed(3)); return; }
    if (m.type === 'error') { clear(sorry(m.error, cur.name)); choose.focus({ preventScroll: true }); return; }
    if (m.type === 'file') { cur.file = m.file; $('[data-busy-text]', busy).textContent = T(`Reading ${n(m.file.triangles)} triangles`, `正在读取 ${n(m.file.triangles)} 个三角面`); return; }
    if (m.type === 'ply') { download('shape.ply', new Blob([m.bytes], { type: 'application/octet-stream' })); return; }
    if (m.id !== id) return;
    if (m.type === 'mesh') {
      const first = !cur.mesh, b = m.placement.bounds;
      cur.mesh = m; cur.points = null;
      cur.part = m.placement.size[2] * 1000; cur.len = cur.part + MODULE;
      cur.side = Math.max(34, Math.hypot(Math.max(-b[0][0], b[1][0]), Math.max(-b[0][1], b[1][1])) * 1000 + 4);
      cur.at = sideOf(m);
      if (first || !m.placement.chosen.mount) cur.first = cur.at;
      const v = await look();
      if (!cur || cur.mesh !== m) return;
      stage.classList.add('has-tool'); clearTimeout(wait); busy.hidden = true;          /* the tool itself now shows that something is happening */
      if (v) { v.tool({ positions: m.positions, normals: m.normals, len: cur.part / 1000, radius: cur.side / 1000, closed: m.numbers.closed }, first); v.glide(first ? 0.6 : 0.35); caption(); }
      return;
    }
    if (m.type === 'points' && cur.mesh) {
      cur.points = m;
      const v = await look();
      if (!cur || cur.points !== m) return;
      if (v) v.points(m);
      placed();
    }
  }

  /* ---------- a file hangs there ---------- */
  function sideOf(m) {
    const pl = m.placement, face = pl.face >= 0 && m.faces.find((f) => f.index === pl.face);
    return face && face.facing ? face.facing.toLowerCase() : pl.mount && pl.mount.axis ? pl.mount.axis : SIDES[0];
  }
  function placed() {
    const m = cur.mesh, size = mm(m.placement.size), text = '<span class="nb">' + size.join(' × ') + ' mm</span>', pts = n(cur.points.n);
    const was = state, shown = T(`<span class="nb">shown as ${pts} points.</span>`, `<span class="nb">显示为 ${pts} 个点</span>`), says = $('[data-say]', bench);
    show('placed');
    if (!view) flatStage();
    $('[data-bench-title]', bench).textContent = cur.example ? T('Screwdriver', '电动螺丝刀') : T('Your file', '你的文件');
    $('[data-file-name]', bench).textContent = cur.example ? '' : cur.name;          /* shown here only: it goes into no field */
    says.innerHTML = cur.example
      ? T(`The screwdriver from ToolPlace, read as a file: ${text}, ${shown}`, `ToolPlace 上的电动螺丝刀，按文件方式读取：${text}，${shown}`)
      : T(`Size of your file: ${text}, ${shown}`, `文件尺寸：${text}，${shown}`) + (view ? '' : T(' This browser cannot draw 3D, so the picture is flat. The size is ready for the form.', '。这个浏览器不能显示 3D，上面是平面图，尺寸可以填进表单'));

    /* the choices, as the engine made them or as the maker changed them */
    const pl = m.placement, u = cur.file.unit, fold = $('[data-unit]', bench);
    fold.hidden = cur.example;
    $$('input[name="file_unit"]', bench).forEach((r) => { r.checked = r.value === pl.unit; });
    const note = $('[data-unit-note]', bench);
    note.hidden = pl.chosen.unit || u.sure !== false || cur.example;
    note.classList.toggle('is-ask', !note.hidden);
    if (was !== 'placed') fold.open = !note.hidden;          /* open by itself only where the unit is in doubt */
    if (!note.hidden) { const L = u.longest, U = { mm: T('millimetres', '毫米'), cm: T('centimetres', '厘米'), m: T('metres', '米'), in: T('inches', '英寸') }[pl.unit] || pl.unit; note.textContent = T(`The file does not say its unit. Read as ${U}, the longest side is ${n(L[pl.unit])} mm; read as millimetres, it is ${n(L.mm)} mm. Basalt above it is 70 mm across, so choose the unit that makes the size right.`, `文件没有写明单位。按${U}读，最长边是 ${n(L[pl.unit])} mm；按毫米读是 ${n(L.mm)} mm。上方的 Basalt 直径 70 mm，请选一个尺寸正确的单位`); }
    const step = (SIDES.indexOf(cur.at) - SIDES.indexOf(cur.first) + 6) % 6 + 1, sideEl = $('[data-side]', bench);
    sideEl.textContent = pl.chosen.mount ? sideEl.getAttribute('data-text').replace('{n}', step) : '';
    announce((sideEl.textContent ? sideEl.textContent + T('. ', '，') : '') + says.textContent);
    $$('[data-mine-only]', bench).forEach((el) => { el.hidden = cur.example; });
    $('[data-own]', bench).hidden = !cur.example;

    /* the picture of points for the card, the line-up and the picture to save: the camera, the scale and the points of the five stills */
    const k = Math.min(2.4, 1900 / (cur.len + 18), 1900 / (2 * cur.side));
    const pic = (view && view.picture(cur.side / 1000, k)) || flat(k, false);
    cur.picture = { canvas: pic, k, axis: pic.width / 2, top: 8 * k };
    if (cur.example) { P.shape(null); lineup.hidden = true; }
    else {
      P.shape({ size_mm: m.placement.size.map((v) => v * 1000), total_mm: cur.len, points: cur.points.n, unit: pl.unit, side: step, quarter: pl.quarter || 0, picture: cur.picture });
      hangUp(was !== 'placed');
    }
  }
  /* without WebGL: the points, drawn flat over the still picture at its scale */
  function flatStage() {
    const b = stage.getBoundingClientRect(), k0 = b.width / 330, cs = getComputedStyle(stage), r = Math.min(window.devicePixelRatio || 1, 2);
    const pic = flat(k0 * r, true), g = (canvas.hidden = false, canvas.getContext('2d'));
    if (!g) return;
    canvas.width = Math.round(b.width * r); canvas.height = Math.round(b.height * r);
    g.drawImage(pic, parseFloat(cs.getPropertyValue('--ax')) / 100 * canvas.width - pic.width / 2, (parseFloat(cs.getPropertyValue('--y0')) - 8) * k0 * r);
    stage.classList.add('is-flat');
  }
  function flat(k, night) {
    const p = cur.points, c = d.createElement('canvas'), g = c.getContext('2d'), co = Math.cos(-28 * Math.PI / 180), si = Math.sin(-28 * Math.PI / 180), order = [];
    c.width = Math.round(cur.side * 2 * k); c.height = Math.round((cur.len + 18) * k);
    if (!night) { g.strokeStyle = 'rgba(14,40,110,0.75)'; g.lineWidth = Math.max(1, 0.5 * k); g.strokeRect(c.width / 2 - 30 * k, 8 * k, 60 * k, MODULE * k); }          /* the tool module above the part */
    for (let i = 0; i < p.n; i++) {
      /* the tool frame, hung and turned as in the 3D picture: x to the right, z down, y towards the eye */
      const x = p.positions[i * 3], y = p.positions[i * 3 + 1], z = p.positions[i * 3 + 2], nx = p.normals[i * 3], ny = p.normals[i * 3 + 1];
      const depth = -x * si + y * co, facing = -nx * si + ny * co;
      if (facing > 0.02) order.push([depth, (x * co + y * si) * 1000 * k + c.width / 2, (z * 1000 + 8 + MODULE) * k, facing, p.flags[i]]);
    }
    order.sort((a, b) => a[0] - b[0]);
    for (const [, x, y, f, site] of order) {
      g.fillStyle = site ? (night ? 'rgb(255,160,60)' : 'rgb(196,128,22)') : night ? `rgba(${Math.round(90 + 110 * f)},${Math.round(140 + 85 * f)},255,${0.5 + 0.5 * f})` : `rgba(${Math.round(14 + 20 * f)},${Math.round(28 + 60 * f)},${Math.round(70 + 110 * f)},${0.9 - 0.3 * f})`;
      g.beginPath(); g.arc(x, y, Math.max(0.7, 0.62 * k * (0.8 + 0.5 * f)) * (site ? 2 : 1), 0, 6.2832); g.fill();
    }
    return c;
  }

  /* ---------- your tool beside the five ---------- */
  function hangUp(fresh) {
    const mine = $('[data-mine]', lineup), frame = $('.lineup__frame', lineup);
    mine.style.setProperty('--side', cur.side.toFixed(1)); mine.style.setProperty('--len', cur.len.toFixed(1));
    $('[data-mine-len]', mine).innerHTML = bare(Math.round(cur.part)).join('<br>');
    if (frame.scrollLeft) frame.scrollLeft = 0;          /* on a phone the row begins at the visitor's tool */
    frame.style.setProperty('--mine', cur.len.toFixed(1));          /* the frame grows with a long tool */
    lineup.hidden = false;
    lineup.classList.toggle('is-new', fresh);
    draw(); named();
  }
  /* the length is that of the maker's part, the picture has the module above it: the label says so */
  const bare = (v) => (zh ? ['不含模块 ' + v + ' mm'] : [v + ' mm', 'without the module']);
  /* at exactly the size it is shown, so its points are as fine as those of the five beside it */
  function draw() {
    if (lineup.hidden || !cur || !cur.picture) return;
    const c = $('[data-mine] canvas', lineup), g = c.getContext('2d'), pic = cur.picture.canvas, f = parseFloat(getComputedStyle($('.lineup__frame', lineup)).getPropertyValue('--k')) * Math.min(window.devicePixelRatio || 1, 3) / cur.picture.k;
    c.width = Math.max(1, Math.round(pic.width * f)); c.height = Math.max(1, Math.round(pic.height * f));
    g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, c.width, c.height);
  }
  function named() { const b = $('[data-mine-name]', lineup); if (b) b.textContent = P.name() || b.getAttribute('data-none') || b.textContent; }
  const mineName = $('[data-mine-name]', lineup); mineName.setAttribute('data-none', mineName.textContent);
  const what = $('#f-what'); if (what) what.addEventListener('input', named);

  /* ---------- the choices ---------- */
  bench.addEventListener('change', (e) => {
    const r = e.target; if (!cur || !cur.mesh || !worker) return;
    if (r.name === 'file_unit') post({ type: 'place', unit: r.value });
  });
  /* "Turn it over" goes through the six sides of the file's box, beginning with the one the engine chose */
  $('[data-over]', bench).addEventListener('click', () => {
    if (!cur || !cur.mesh || !worker) return;
    const m = cur.mesh, next = SIDES[(SIDES.indexOf(cur.at) + 1) % 6];
    /* the best flat face on that side; where there is none, that end of the box */
    const hit = m.mounts.find((x) => x.mount && x.mount.face !== undefined && x.behind <= 0.02 && (m.faces.find((f) => f.index === x.mount.face) || {}).facing === next.toUpperCase());
    post({ type: 'place', mount: hit ? hit.mount : { axis: next }, quarter: 0 });
  });
  $('[data-turn]', bench).addEventListener('click', () => { if (cur && cur.mesh && worker) post({ type: 'place', quarter: ((cur.mesh.placement.quarter || 0) + 1) % 4 }); });
  $$('[data-view]', flip).forEach((b) => b.addEventListener('click', () => { if (view) view.view(b.getAttribute('data-view') === 'robot'); }));

  /* ---------- what to take away ---------- */
  function download(name, blob) {
    const a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  const slugOf = () => (P.name() || 'your tool').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '') || 'tool';
  $('[data-fill]', bench).addEventListener('click', () => P.fill());
  $('[data-save-ply]', bench).addEventListener('click', () => { if (worker && cur && cur.points) { const m = { type: 'ply', comment: `${slugOf()}, right-handed, metres, origin at the centre of the top of the maker's part (tool module not included), z away from the arm` }; m.id = id; worker.postMessage(m); } });
  $('[data-save-png]', bench).addEventListener('click', async () => {
    if (!cur || !cur.picture) return;
    const W = 2400, H = 1200, c = d.createElement('canvas'), g = c.getContext('2d'), sans = getComputedStyle(d.body).fontFamily, y0 = 56, edge = 60;
    try { await d.fonts.load('600 40px "Hubot Sans"'); } catch (e) { /* the system face will do */ }
    const five = $$('a.lineup__tool', lineup).map((a) => ({ side: +a.style.getPropertyValue('--side'), len: +a.style.getPropertyValue('--len'), src: $('img', a).currentSrc || $('img', a).src, name: $('b', a).textContent, k: 3.2 }));
    const row = [{ side: cur.side, len: cur.len, says: cur.part, img: cur.picture.canvas, name: P.name() || T('Your tool', '你的工具'), k: cur.picture.k, mine: true }, ...five];
    await Promise.all(five.map((t) => new Promise((ok) => { t.img = new Image(); t.img.onload = t.img.onerror = ok; t.img.src = t.src; })));
    const wide = row.reduce((s, t) => s + t.side * 2, 0), tall = Math.max(...five.map((t) => t.len)), k = Math.min(2.3, (H - y0 - 70) / (tall + 18), (H - y0 - 160) / (cur.len + 18), (W - 360 - 5 * 40) / wide), gap = (W - 360 - wide * k) / 5;
    c.width = W; c.height = H;
    g.fillStyle = '#f8f9fb'; g.fillRect(0, 0, W, H);
    g.font = '400 20px "Martian Mono", ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'middle';
    g.fillStyle = '#0b1326'; g.fillRect(edge, y0 - 1, W - 2 * edge, 3);          /* the line all six hang from */
    for (let v = 50; y0 + v * k < H - 40; v += 50) { g.fillStyle = 'rgba(190,198,211,0.55)'; g.fillRect(170, y0 + v * k - 1, W - 170 - edge, 2); g.fillStyle = '#5b667c'; g.fillText(v + (v === 50 ? ' mm' : ''), edge, y0 + v * k); }
    let x = 210;
    g.textBaseline = 'alphabetic';
    const cut = (text, room) => { if (g.measureText(text).width <= room) return text; while (text.length > 1 && g.measureText(text + '…').width > room) text = text.slice(0, -1); return text.trimEnd() + '…'; };
    const patch = (tx, ty, tw, th, align) => { g.fillStyle = '#f8f9fb'; g.fillRect(align === 'left' ? tx - 14 : align === 'right' ? tx - tw - 14 : tx - tw / 2 - 14, ty, tw + 28, th); };          /* no line runs through a name */
    for (const t of row) {
      const w = t.side * 2 * k, f = k / t.k, iw = (t.img.width || t.img.naturalWidth || 0) * f, ih = (t.img.height || t.img.naturalHeight || 0) * f, mid = x + w / 2, beside = !t.mine && t.len > 330, base = y0 + ((beside ? 330 : t.len) + 18) * k;
      if (iw) g.drawImage(t.img, mid - iw / 2, y0 - 8 * k, iw, ih);
      /* the name under the tool; beside it when the tool is as long as the picture */
      const tx = beside ? mid + 34 * k : mid, room = beside ? 320 : Math.max(w + gap - 60, 220), says = t.mine ? bare(Math.round(t.says)) : [t.len + ' mm'];
      g.textAlign = beside ? 'left' : 'center';
      g.font = `600 32px ${sans}`; const name = cut(t.name, room), wide1 = g.measureText(name).width, dot = t.mine ? 26 : 0;
      patch(tx, base + 2, Math.max(wide1 + dot, t.mine ? 230 : 0), 56 + 34 * says.length, g.textAlign);
      g.fillStyle = '#0b1326'; g.fillText(name, tx + dot / 2, base + 38);
      if (t.mine) { g.fillStyle = '#c98a1b'; g.beginPath(); g.arc(tx + dot / 2 - wide1 / 2 - 19, base + 27, 7, 0, 6.2832); g.fill(); }
      g.fillStyle = '#4b566c'; g.font = `400 27px ${sans}`; says.forEach((s, i) => g.fillText(s, tx, base + 76 + i * 34));
      x += w + gap;
    }
    g.textAlign = 'right'; g.font = `400 27px ${sans}`; patch(W - edge + 14, H - 136, g.measureText('xilume.co/toolplace').width, 100, 'right');
    g.fillStyle = '#4b566c'; g.fillText('xilume.co/toolplace', W - edge, H - 50);
    g.fillStyle = '#0b1326'; g.font = `640 40px ${sans}`; g.fillText('ToolPlace', W - edge, H - 92);
    c.toBlob((b) => download(`toolplace-${slugOf()}.png`, b), 'image/png');
  });
  $('[data-remove]', bench).addEventListener('click', () => { clear(); choose.focus({ preventScroll: true }); });
  $('[data-stop]', busy).addEventListener('click', () => { clear(); choose.focus({ preventScroll: true }); });

  /* ---------- a file arrives: the button, a drop anywhere on the page, or the example ---------- */
  const pick = (list) => [...list].find((f) => /\.(stl|obj|3mf)$/i.test(f.name)) || list[0];
  choose.addEventListener('click', () => input.click());
  $('[data-own]', bench).addEventListener('click', () => input.click());
  input.addEventListener('change', () => { const f = pick(input.files); input.value = ''; if (f) take(f, f.name); });
  $('[data-try]', stage).addEventListener('click', async () => {
    const v = await look();
    try { take((v ? v.example : (await import('./drop-view.mjs')).example)(), T('screwdriver', '电动螺丝刀'), true); } catch (err) { clear(sorry({ code: 'internal' })); }
  });
  let over = 0;
  const files = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (!files(e)) return; e.preventDefault(); over++; stage.classList.add('is-over'); });
  addEventListener('dragover', (e) => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  addEventListener('dragleave', (e) => { if (!files(e)) return; over = Math.max(0, over - 1); if (!over) stage.classList.remove('is-over'); });
  addEventListener('drop', (e) => {
    if (!files(e)) return;
    e.preventDefault(); over = 0; stage.classList.remove('is-over');
    const f = pick(e.dataTransfer.files); if (!f) return;
    take(f, f.name);
    if (stage.getBoundingClientRect().top < 56) { come = state !== 'placed'; bring(); }
  });
  /* a file let go on the home page or on the tools page comes along (carry.js) */
  if (window.XLCarry) window.XLCarry.take().then((f) => { if (f && state === 'empty') take(f, f.name); });
  addEventListener('resize', () => { fitBrief(); if (state === 'placed' && !view && cur && cur.points) flatStage(); caption(); draw(); });
}
