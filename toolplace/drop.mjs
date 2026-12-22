/* The file stage of the publish page. A maker drops an STL, OBJ or 3MF file; it is read in a worker in this tab,
   hung under Basalt at true scale, and measured. The file never leaves the computer: this module and the engine behind it
   make no network request and store nothing. The form works without any of this.
   The 3D picture (drop-view.mjs) is fetched when the page is idle or when a file is chosen. Without WebGL the numbers still come. */
const d = document, zh = /^zh/i.test(d.documentElement.lang || '');
const $ = (s, c) => (c || d).querySelector(s), $$ = (s, c) => [...(c || d).querySelectorAll(s)];
const T = (en, cn) => (zh ? cn : en);
const stage = $('[data-stage]');
if (stage) init();

function init() {
  const grid = stage.closest('[data-publish]'), canvas = $('canvas', stage), intro = $('[data-intro]', grid), bench = $('[data-bench]', grid), read = $('[data-read]', grid), lineup = $('[data-lineup]');
  const emptyEl = $('[data-empty]', stage), line = $('[data-line]', stage), busy = $('[data-busy]', stage), flip = $('[data-flip]', stage), scale = $('.dropstage__scale', stage), input = $('[data-file]', stage), choose = $('[data-choose]', stage);
  const P = window.XLPublish || { shape() {}, fill() {}, save() {}, name: () => '' };
  const coarse = matchMedia('(pointer: coarse)').matches, small = coarse || (navigator.deviceMemory || 8) <= 4;
  const LIMITS = small ? { bytes: 20e6, triangles: 300000 } : { bytes: 60e6, triangles: 1000000 };
  const n = (v) => Math.round(v).toLocaleString('en-US'), mm = (a) => a.map((v) => Math.round(v * 1000));
  const askLine = line.textContent, label = canvas.getAttribute('aria-label');
  let worker = null, id = 0, view = null, viewing = null, noGL = false, state = 'empty', cur = null, wait = 0;
  /* cur: what the engine said about the file that hangs there: { name, example, file, mesh, points, len, side } */

  if (coarse) choose.textContent = choose.getAttribute('data-coarse');
  line.setAttribute('aria-live', 'polite');
  const slug = new URLSearchParams(location.search).get('brief'), art = slug && $$('[data-brief-art]', stage).find((i) => i.getAttribute('data-brief-art') === slug);
  if (art) { art.src = art.getAttribute('data-src'); art.hidden = false; $('.dropstage__ghost', stage).hidden = true; }

  /* ---------- where the camera stands ---------- */
  function framing() {
    const b = stage.getBoundingClientRect(), cs = getComputedStyle(stage), k0 = b.width / 330;
    if (!cur || !cur.mesh) return { k: k0, ax: parseFloat(cs.getPropertyValue('--ax')) / 100, y: parseFloat(cs.getPropertyValue('--y0')) * k0 };
    /* the tool, Basalt and a piece of the arm above it, clear of the switch at the bottom */
    const top = 60, k = Math.min(b.width / 240, (b.height - 62) / (cur.len + top + 6), b.width * 0.88 / (2 * cur.side));
    return { k, ax: 0.5, y: top * k };
  }
  function ruler(k) {
    const len = 50 * k < 30 ? 100 : 50 * k > 190 ? 10 : 50;
    scale.style.setProperty('--mm50', (len * k).toFixed(1) + 'px');
    scale.lastElementChild.textContent = len + ' mm';
  }
  function look() {
    if (view || noGL) return Promise.resolve(view);
    if (!viewing) viewing = import('./drop-view.mjs').then((m) => {
      canvas.hidden = false;
      view = m.start(canvas, { frame: framing, onscale: ruler,
        onlive: () => { stage.classList.add('is-live'); scale.hidden = false; },          /* publish.css shows the ruler only beside a tool */
        onlost: () => { stage.classList.remove('is-live'); view = null; noGL = true; scale.hidden = true; flip.hidden = true; if (cur && cur.points) flatStage(); },
        onview: (robot) => $$('[data-view]', flip).forEach((b) => b.setAttribute('aria-pressed', String((b.getAttribute('data-view') === 'robot') === robot))) });
      view.example = m.example;
      return view;
    }).catch(() => { noGL = true; canvas.hidden = true; return null; });
    return viewing;
  }
  /* the picture is not needed to read the page: fetch it when nothing else is going on */
  if (!(navigator.connection && navigator.connection.saveData)) {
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
        if (PICTURE.test(f)) return T('This is a picture. The stage reads the 3D shape itself: an STL, OBJ or 3MF file. Without one, the form below is enough.', '这是一张图片。这里读取的是三维外形：STL、OBJ 或 3MF 文件。没有的话，直接填下面的表单就够了');
        if (f === 'unknown') return T('This file type cannot be read here. Export the tool as STL, OBJ or 3MF, or fill in the form below without a file.', '这里读不了这种文件。请把工具导出为 STL、OBJ 或 3MF，或者不用文件，直接填下面的表单');
        const k = KIND[f] || '.' + f;
        return T(`This is a ${k} file. Export the tool as STL, OBJ or 3MF from your CAD program and drop that, or fill in the form below without a file.`, `这是 ${k} 文件。请在 CAD 软件里把工具导出为 STL、OBJ 或 3MF 再拖进来，或者不用文件，直接填下面的表单`);
      }
      case 'truncated': return T('This file ends before its triangles do, so the export or the copy was cut short. Export it again and drop the new file.', '文件在三角面读完之前就结束了，导出或复制时被截断。请重新导出后再拖进来');
      case 'broken': return T('This 3MF file cannot be opened. Save it again from your CAD program or slicer, or export an STL.', '这个 3MF 文件打不开。请在 CAD 或切片软件里重新保存，或者导出 STL');
      case 'empty': return T('There are no triangles in this file. Export the solid body again as STL, OBJ or 3MF.', '文件里没有三角面。请把实体重新导出为 STL、OBJ 或 3MF');
      case 'too-large': return T(`This file is ${mb(e.bytes)} MB and this device reads up to ${mb(e.limit)} MB. Export it with a coarser mesh, or put the link in the form below.`, `文件有 ${mb(e.bytes)} MB，这台设备最多读取 ${mb(e.limit)} MB。请用更粗的网格导出，或者在下面的表单里填链接`);
      case 'too-many-triangles': return T(`This file has ${e.atLeast && e.atLeast > e.triangles ? 'more than ' + n(e.atLeast) : n(e.triangles)} triangles and this device reads up to ${n(e.limit)}. Export it with a coarser mesh. A robot reads about 5,000 points.`, `文件有${e.atLeast && e.atLeast > e.triangles ? '超过 ' + n(e.atLeast) : ' ' + n(e.triangles)} 个三角面，这台设备最多读取 ${n(e.limit)} 个。请用更粗的网格导出，机器人读的只是约 5,000 个点`);
      case 'out-of-memory': return T('The browser ran out of memory on this file. Close other tabs and try again, or export a coarser mesh.', '浏览器读这个文件时内存不够。请关掉其他标签页再试，或者用更粗的网格导出');
      default: return T(`${name || 'The file'} could not be read here. The form below works without it, and you can send the file by email afterwards.`, `这里读不了${name ? ' ' + name : '这个文件'}。下面的表单不需要它，发出后可以再用邮件把文件发来`);
    }
  }

  /* ---------- the three states of the stage ---------- */
  function show(next, words) {
    state = next;
    stage.setAttribute('data-state', next === 'placed' ? 'placed' : next);
    stage.classList.toggle('is-error', !!words);
    stage.classList.toggle('has-tool', !!(cur && cur.mesh));
    line.textContent = words || askLine; line.classList.toggle('is-said', !!words);
    emptyEl.hidden = next !== 'empty';
    clearTimeout(wait);
    if (next === 'busy') wait = setTimeout(() => { busy.hidden = false; }, 300); else busy.hidden = true;      /* a small file is read before the bar would show */
    const on = next === 'placed';
    flip.hidden = !(on && view);
    bench.hidden = !on; read.hidden = !on;          /* publish.css takes the introduction away while a tool hangs there */
    grid.classList.toggle('is-placed', on);
    canvas.setAttribute('aria-label', on ? T('Your tool under Basalt on the end of a robot arm. Drag it or use the arrow keys to turn it.', '你的工具挂在机械臂末端的 Basalt 下方，拖动或用方向键可以转动') : label);
    if (!on) { lineup.hidden = true; stage.classList.remove('is-flat'); }
  }
  function stop() { if (worker) { worker.terminate(); worker = null; } }
  function clear(words) {
    stop(); cur = null;
    show('empty', words);
    if (view) { view.tool(null); view.glide(0.5); }
    else if (noGL && !canvas.hidden) { canvas.hidden = true; }
    P.shape(null);
  }
  function post(m) { m.id = ++id; worker.postMessage(m); }

  function take(file, name, example) {
    stop(); cur = { name, example: !!example };
    busy.firstElementChild.style.setProperty('--v', 0);
    $('[data-busy-text]', busy).textContent = T(`Reading ${name}`, `正在读取 ${name}`);
    show('busy');
    look();
    worker = new Worker(new URL('./mesh-worker.mjs', import.meta.url), { type: 'module' });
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
      cur.mesh = m; cur.work = m.working; cur.points = null;
      cur.len = m.placement.size[2] * 1000;
      cur.side = Math.max(22, Math.hypot(Math.max(-b[0][0], b[1][0]), Math.max(-b[0][1], b[1][1])) * 1000 + 4);
      if (first) cur.auto = m.working.kind;
      const v = await look();
      if (!cur || cur.mesh !== m) return;
      stage.classList.add('has-tool'); clearTimeout(wait); busy.hidden = true;          /* the tool itself now shows that something is happening */
      if (v) { v.tool({ positions: m.positions, normals: m.normals, len: cur.len / 1000, radius: cur.side / 1000, closed: m.numbers.closed }, first); v.glide(first ? 0.6 : 0.35); }
      return;
    }
    if (m.type === 'points' && cur.mesh) {
      cur.points = m; cur.work = m.working || cur.work;
      const v = await look();
      if (!cur || cur.points !== m) return;
      if (v) v.points(m);
      placed();
    }
  }

  /* ---------- a file hangs there ---------- */
  const KINDS = { point: T('Point', '点'), edge: T('Edge', '边'), plane: T('Face', '面') };
  function placed() {
    const m = cur.mesh, nums = m.numbers, size = mm(m.placement.size), w = cur.work, text = size.join(' × ') + ' mm';
    const was = state;
    show('placed');
    if (!view) flatStage();
    $('[data-say]', bench).textContent = cur.example
      ? T(`This is the screwdriver from ToolPlace, read the way your file will be: ${text} in ${n(cur.points.n)} points.`, `这是 ToolPlace 上的螺丝刀，读取方式和你的文件一样：${text}，${n(cur.points.n)} 个点`)
      : view ? T(`This is ${cur.name} under Basalt, as a robot will read it: ${text} in ${n(cur.points.n)} points.`, `这是挂在 Basalt 下的 ${cur.name}，机器人读到的就是这样：${text}，${n(cur.points.n)} 个点`)
        : T(`${cur.name} is read: ${text} in ${n(cur.points.n)} points. This browser cannot draw it in 3D, so the stage shows a flat picture.`, `已读取 ${cur.name}：${text}，${n(cur.points.n)} 个点。这个浏览器不能显示 3D，上面是平面图`);
    const set = (k, v) => { $('[data-r="' + k + '"]', read).textContent = v; };
    set('size', text); set('points', n(cur.points.n));
    set('volume', nums.volume ? (nums.volume * 1e6 >= 100 ? n(nums.volume * 1e6) : (nums.volume * 1e6).toFixed(1)) + ' cm³' : '—');
    set('centre', nums.centre ? T(`${n(nums.centre[2] * 1000)} mm from the mount`, `距安装面 ${n(nums.centre[2] * 1000)} mm`) : '—');
    set('work', T(`${KINDS[w.kind]}, ${n(w.at[2] * 1000)} mm from the mount`, `${KINDS[w.kind]}，距安装面 ${n(w.at[2] * 1000)} mm`));
    $('[data-note-centre]', read).hidden = !nums.centre;
    const open = $('[data-note-open]', read);
    open.hidden = !!nums.volume;
    if (!nums.volume) open.textContent = T(`The surface has ${n(nums.openEdges)} open edges, so there is no volume and no centre. Close the solid in your CAD program and export again to get them.`, `表面有 ${n(nums.openEdges)} 条开放边，所以算不出体积和中心。在 CAD 里把实体封闭后重新导出就有了`);
    else if (nums.overlap) { open.hidden = false; open.textContent = T('Some solids in this file run into each other, so the volume counts the shared part twice.', '文件里有实体互相穿插，重叠部分的体积被算了两次'); }

    /* the three choices, as the engine made them or as the maker changed them */
    const pl = m.placement, u = cur.file.unit;
    $$('input[name="file_unit"]', bench).forEach((r) => { r.checked = r.value === pl.unit; });
    const note = $('[data-unit-note]', bench);
    note.hidden = pl.chosen.unit || u.sure !== false || cur.example;
    note.classList.toggle('is-ask', !note.hidden);
    if (!note.hidden) { const L = u.longest; const U = { mm: T('millimetres', '毫米'), cm: T('centimetres', '厘米'), m: T('metres', '米'), in: T('inches', '英寸') }[pl.unit] || pl.unit; note.textContent = T(`The file does not say its unit. Read as ${U}, the longest side is ${n(L[pl.unit])} mm; read as millimetres, it is ${n(L.mm)} mm. Choose the unit your CAD program exported.`, `文件没有写明单位。按${U}读，最长边是 ${n(L[pl.unit])} mm；按毫米读是 ${n(L.mm)} mm。请选 CAD 软件导出时用的单位`); }
    const face = pl.face >= 0 && m.faces.find((f) => f.index === pl.face), side = face && face.facing ? face.facing.toLowerCase() : pl.mount && pl.mount.axis ? pl.mount.axis : '';
    $$('input[name="file_side"]', bench).forEach((r) => { r.checked = r.value === side; });
    $('[data-side-note]', bench).hidden = pl.chosen.mount;
    $$('input[name="file_work"]', bench).forEach((r) => { r.checked = r.value === w.kind; if (r.value === 'plane') r.disabled = cur.auto !== 'plane' && !farFace(); });
    $('[data-fill]', bench).hidden = $('[data-save-json]', bench).hidden = cur.example;

    /* the picture of points for the card, the line-up and the picture to save */
    const k = Math.min(2.4, 1900 / (cur.len + 18), 1900 / (2 * cur.side));
    const pic = (view && view.picture(cur.side / 1000, k)) || flat(k, false);
    cur.picture = { canvas: pic, k, axis: pic.width / 2, top: 8 * k };
    if (cur.example) { P.shape(null); lineup.hidden = true; }
    else {
      P.shape({ name: cur.name, example: false, size_mm: m.placement.size.map((v) => v * 1000), bounds_m: m.placement.bounds, volume_cm3: nums.volume ? nums.volume * 1e6 : null,
        centre_mm: nums.centre ? nums.centre.map((v) => v * 1000) : null, work: { kind: w.kind, at_mm: w.at.map((v) => v * 1000) }, points: cur.points.n, picture: cur.picture });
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
    for (let i = 0; i < p.n; i++) {
      /* the tool frame, hung and turned as in the 3D picture: x to the right, z down, y towards the eye */
      const x = p.positions[i * 3], y = p.positions[i * 3 + 1], z = p.positions[i * 3 + 2], nx = p.normals[i * 3], ny = p.normals[i * 3 + 1];
      const depth = -x * si + y * co, facing = -nx * si + ny * co;
      if (facing > 0.02) order.push([depth, (x * co + y * si) * 1000 * k + c.width / 2, (z * 1000 + 8) * k, facing, p.flags[i]]);
    }
    order.sort((a, b) => a[0] - b[0]);
    for (const [, x, y, f, site] of order) {
      g.fillStyle = site ? (night ? 'rgb(255,160,60)' : 'rgb(196,128,22)') : night ? `rgba(${Math.round(90 + 110 * f)},${Math.round(140 + 85 * f)},255,${0.5 + 0.5 * f})` : `rgba(${Math.round(14 + 20 * f)},${Math.round(28 + 60 * f)},${Math.round(70 + 110 * f)},${0.9 - 0.3 * f})`;
      g.beginPath(); g.arc(x, y, Math.max(0.7, 0.62 * k * (0.8 + 0.5 * f)), 0, 6.2832); g.fill();
    }
    return c;
  }

  /* ---------- your tool beside the five ---------- */
  function hangUp(fresh) {
    const mine = $('[data-mine]', lineup), c = $('canvas', mine), pic = cur.picture.canvas, frame = $('.lineup__frame', lineup);
    mine.style.setProperty('--side', cur.side.toFixed(1)); mine.style.setProperty('--len', cur.len.toFixed(1));
    c.width = pic.width; c.height = pic.height; c.getContext('2d').drawImage(pic, 0, 0);
    $('[data-mine-len]', mine).textContent = Math.round(cur.len) + ' mm';
    frame.style.setProperty('--tall', cur.len > 440 ? `calc(${Math.ceil(cur.len + 70)} * var(--k))` : '');
    lineup.hidden = false;
    lineup.classList.toggle('is-new', fresh);
    named();
  }
  function named() { const b = $('[data-mine-name]', lineup); if (b) b.textContent = P.name() || b.getAttribute('data-none') || b.textContent; }
  const mineName = $('[data-mine-name]', lineup); mineName.setAttribute('data-none', mineName.textContent);
  const what = $('#f-what'); if (what) what.addEventListener('input', named);

  /* ---------- the choices ---------- */
  function farFace() {
    const f = cur.mesh.faces.filter((x) => x.normal[2] > 0.9).sort((a, b) => b.centre[2] - a.centre[2])[0];
    return f && f.centre[2] > cur.len / 1000 * 0.6 ? f : null;
  }
  /* the far end of the tool, from the triangles: its middle, or the line across its longer side */
  function farEnd(kind) {
    const p = cur.mesh.positions, L = cur.len / 1000;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, sx = 0, sy = 0, c = 0;
    for (let i = 0; i < p.length; i += 3) if (p[i + 2] > L - 0.003) { const x = p[i], y = p[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; sx += x; sy += y; c++; }
    if (!c) return null;
    if (kind === 'point') return { kind: 'point', at: [sx / c, sy / c, L] };
    return x1 - x0 >= y1 - y0 ? { kind: 'edge', from: [x0, sy / c, L], to: [x1, sy / c, L] } : { kind: 'edge', from: [sx / c, y0, L], to: [sx / c, y1, L] };
  }
  bench.addEventListener('change', (e) => {
    const r = e.target; if (!cur || !cur.mesh || !worker) return;
    if (r.name === 'file_unit') post({ type: 'place', unit: r.value, working: null });
    else if (r.name === 'file_side') {
      /* the best flat face on that side; where there is none, that end of the file's box */
      const m = cur.mesh, hit = m.mounts.find((x) => x.mount && x.mount.face !== undefined && x.behind <= 0.02 && (m.faces.find((f) => f.index === x.mount.face) || {}).facing === r.value.toUpperCase());
      post({ type: 'place', mount: hit ? hit.mount : { axis: r.value }, quarter: 0, working: null });
    } else if (r.name === 'file_work') {
      const f = r.value === 'plane' && cur.auto !== 'plane' && farFace();
      post({ type: 'work', working: r.value === cur.auto ? null : f ? { face: f.index } : farEnd(r.value) });
    }
  });
  $('[data-turn]', bench).addEventListener('click', () => { if (cur && cur.mesh && worker) post({ type: 'place', quarter: (cur.mesh.placement.quarter + 1) % 4 }); });
  $$('[data-view]', flip).forEach((b) => b.addEventListener('click', () => { if (view) view.view(b.getAttribute('data-view') === 'robot'); }));

  /* ---------- what to take away ---------- */
  function download(name, blob) {
    const a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  const slugOf = () => (P.name() || (cur && cur.name.replace(/\.[^.]+$/, '')) || 'tool').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '') || 'tool';
  $('[data-fill]', bench).addEventListener('click', () => P.fill());
  $('[data-save-json]', bench).addEventListener('click', () => P.save());
  $('[data-save-ply]', bench).addEventListener('click', () => { if (worker && cur && cur.points) { const m = { type: 'ply', comment: `${slugOf()}, tool frame, metres, from xilume.co/toolplace/publish` }; m.id = id; worker.postMessage(m); } });
  $('[data-save-png]', bench).addEventListener('click', async () => {
    if (!cur || !cur.picture) return;
    const W = 2400, H = 1200, c = d.createElement('canvas'), g = c.getContext('2d'), cs = getComputedStyle(d.body), sans = cs.fontFamily, y0 = 112;
    const five = $$('a.lineup__tool', lineup).map((a) => ({ side: +a.style.getPropertyValue('--side'), len: +a.style.getPropertyValue('--len'), src: $('img', a).currentSrc || $('img', a).src, name: $('b', a).textContent, k: 3.2 }));
    const row = [{ side: cur.side, len: cur.len, img: cur.picture.canvas, name: cur.example ? T('Screwdriver', '螺丝刀') : P.name() || T('Your tool', '你的工具'), k: cur.picture.k, mine: true }, ...five];
    await Promise.all(five.map((t) => new Promise((ok) => { t.img = new Image(); t.img.onload = t.img.onerror = ok; t.img.src = t.src; })));
    const wide = row.reduce((s, t) => s + t.side * 2, 0), tall = Math.max(...row.map((t) => t.len)), k = Math.min(1.9, (H - y0 - 220) / (tall + 18), (W - 300 - 5 * 30) / wide), gap = (W - 300 - wide * k) / 5;
    c.width = W; c.height = H;
    g.fillStyle = '#f7f8fa'; g.fillRect(0, 0, W, H);
    g.font = `400 20px ui-monospace, Menlo, Consolas, monospace`; g.textBaseline = 'middle';
    for (let v = 0; v <= tall + 30; v += 50) { g.fillStyle = v ? 'rgba(190,198,211,0.55)' : '#0b1326'; g.fillRect(v ? 150 : 0, y0 + v * k - 1, W, v ? 2 : 3); if (v) { g.fillStyle = '#7b8598'; g.fillText(v + (v === 50 ? ' mm' : ''), 60, y0 + v * k); } }
    let x = 180;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const t of row) {
      const w = t.side * 2 * k, f = k / t.k, iw = (t.img.width || t.img.naturalWidth || 0) * f, ih = (t.img.height || t.img.naturalHeight || 0) * f;
      if (iw) g.drawImage(t.img, x + w / 2 - iw / 2, y0 - 8 * k, iw, ih);
      g.fillStyle = '#0b1326'; g.font = `600 27px ${sans}`; g.fillText(t.name, x + w / 2, y0 + (t.len + 18) * k + 34, Math.max(w + gap - 16, 200));
      g.fillStyle = '#566178'; g.font = `400 24px ${sans}`; g.fillText(Math.round(t.len) + ' mm', x + w / 2, y0 + (t.len + 18) * k + 68);
      if (t.mine) { g.fillStyle = '#c98a1b'; g.beginPath(); g.arc(x + w / 2, y0 + (t.len + 18) * k + 92, 5, 0, 6.2832); g.fill(); }
      x += w + gap;
    }
    g.textAlign = 'left'; g.fillStyle = '#0b1326'; g.font = `640 34px ${sans}`; g.fillText('ToolPlace', 60, H - 86);
    g.fillStyle = '#566178'; g.font = `400 24px ${sans}`; g.fillText('xilume.co/toolplace', 60, H - 50);
    c.toBlob((b) => download(`toolplace-${slugOf()}.png`, b), 'image/png');
  });
  $('[data-remove]', bench).addEventListener('click', () => { clear(); choose.focus({ preventScroll: true }); });
  $('[data-stop]', busy).addEventListener('click', () => { clear(); choose.focus({ preventScroll: true }); });

  /* ---------- a file arrives: the button, a drop anywhere on the page, or the example ---------- */
  const pick = (list) => [...list].find((f) => /\.(stl|obj|3mf)$/i.test(f.name)) || list[0];
  choose.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { const f = pick(input.files); input.value = ''; if (f) take(f, f.name); });
  $('[data-try]', stage).addEventListener('click', async () => {
    const v = await look();
    try { take((v ? v.example : (await import('./drop-view.mjs')).example)(), T('screwdriver', '螺丝刀'), true); } catch (err) { clear(sorry({ code: 'internal' })); }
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
    if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  /* a file let go on the home page or on the tools page comes along (carry.js) */
  if (window.XLCarry) window.XLCarry.take().then((f) => { if (f && state === 'empty') take(f, f.name); });
  addEventListener('resize', () => { if (state === 'placed' && !view && cur && cur.points) flatStage(); });
}
