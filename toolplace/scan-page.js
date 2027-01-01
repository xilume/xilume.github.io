/* /toolplace/publish/scan/: opens the visitor's video, has toolplace/scan/ make the model, takes the two clicks, and keeps the product card and the
   description in step with the form. The video never leaves the browser: it is read here, and neither it nor its name goes into the form.
   The form opens an email and works without this file (with a link to the video). Every text comes from the page (scripts/toolplace/scan.py). */
(function () {
  'use strict';
  var d = document, form = d.querySelector('[data-scan-form]');
  if (!form || !window.XLForm || !window.XLBring) return;
  var $ = function (s, c) { return (c || form).querySelector(s); }, $$ = function (s, c) { return Array.prototype.slice.call((c || form).querySelectorAll(s)); };
  var read = function (key) { return JSON.parse(form.getAttribute('data-' + key) || '{}'); };
  var zh = /^zh/i.test(d.documentElement.lang || ''), TEXT = read('texts'), WHY = read('why'), WARN = read('warnings'), PLANNED = read('planned'), TAPED = form.getAttribute('data-taped').split(' ');
  var el = form.elements, work = $('[data-work]'), stage = $('[data-model]'), clicked = $('[data-clicked]'), title = $('#open-h'), video = $('#video-link'), keep = $('#save-model'), keepHead = $('[data-keep-head]').textContent, keepText = $('[data-keep-text]').textContent;
  var calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var job = null, turn = 0, result = null, example = false, view = null, noView = false, spots = { grip: null, work: null }, brief = '', leaving = false, typed = false, saved = '', savedAt = 0;
  function fill(text, values) { return text.replace(/ mm/g, '\u00a0mm').replace(/ × /g, '\u00a0×\u00a0').replace(/\{(\w+)\}/g, function (all, k) { return values[k] === undefined ? all : values[k]; }); }
  function val(name) { return String(el[name].value || '').trim(); }
  function grams() { return window.XLBring.grams(val('mass_g'), 'g'); }
  var scale = $('#mass-g-hint'), weigh = scale.textContent;

  /* ---------- the film that shows how, and the phone that goes round with it ---------- */
  (function film() {
    var box = d.querySelector('[data-film]'), clip = box && box.querySelector('video'), button = box && box.querySelector('[data-pause]');
    if (!clip) return;
    var path = JSON.parse(box.getAttribute('data-path')), top = d.querySelector('[data-phone="top"]'), side = d.querySelector('[data-phone="side"]'), gone = d.querySelector('[data-gone]');
    var RAD = Math.PI / 180, wanted = !calm.matches && !(navigator.connection && navigator.connection.saveData), seen = false, frame = 0;
    clip.controls = false; button.hidden = false;
    function draw() {
      var at = (clip.duration ? clip.currentTime / clip.duration : 0) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(at)), f = at - i;
      var a = path[i][0] + (path[i + 1][0] - path[i][0]) * f, e = path[i][1] + (path[i + 1][1] - path[i][1]) * f, from = path[0][0];
      var p = function (deg, r) { return (Math.sin(deg * RAD) * r).toFixed(1) + ' ' + (Math.cos(deg * RAD) * r).toFixed(1); };
      top.setAttribute('transform', 'translate(' + p(a, 330) + ') rotate(' + (-a).toFixed(1) + ')');
      side.setAttribute('transform', 'translate(' + (Math.cos(e * RAD) * 520).toFixed(1) + ' ' + (-Math.sin(e * RAD) * 520).toFixed(1) + ') rotate(' + (270 - e).toFixed(1) + ')');
      gone.setAttribute('d', a - from < 0.5 ? '' : 'M' + p(from, 330) + 'A330 330 0 ' + (a - from > 180 ? 1 : 0) + ' 0 ' + p(Math.min(a, from + 359), 330));
    }
    function loop() { draw(); frame = clip.paused ? 0 : requestAnimationFrame(loop); }
    function name() { button.textContent = button.getAttribute(clip.paused ? 'data-play' : 'data-stop'); }
    function go() { if (wanted && seen && !d.hidden) { var p = clip.play(); if (p) p.catch(function () { wanted = false; name(); }); } else clip.pause(); }
    clip.addEventListener('play', function () { name(); if (!frame) loop(); });
    clip.addEventListener('pause', name);
    button.addEventListener('click', function () { wanted = clip.paused; go(); });
    d.addEventListener('visibilitychange', go);
    if (window.IntersectionObserver) new IntersectionObserver(function (list) { seen = list[list.length - 1].isIntersecting; go(); }, { threshold: 0.2 }).observe(clip); else { seen = true; go(); }
  })();

  /* ---------- opening a video ---------- */
  function show(state) {
    work.setAttribute('data-state', state);
    $('[data-drop]').hidden = state !== 'empty'; $('[data-busy]').hidden = state !== 'busy'; $('[data-no]').hidden = state !== 'no'; $('[data-done]').hidden = state !== 'done';
  }
  function state() { return work.getAttribute('data-state'); }
  function forget() {
    if (view) { view.close(); view = null; }
    result = null; noView = false; example = false; saved = ''; spots.grip = spots.work = null; tell('');
    $$('[data-mark]').forEach(function (m) { m.hidden = true; });
    var old = $('[data-pic] canvas'); if (old) old.remove();
    $('[data-pic]').classList.remove('has-pic'); $('[data-done]').classList.remove('is-blind');
  }
  function isVideo(file) { return /^video\//.test(file.type) || (!file.type && /\.(mp4|mov|m4v|webm|mkv|avi|3gp|hevc)$/i.test(file.name || '')); }
  function complain(text) { var line = $('[data-odd]'); if (!line) { line = d.createElement('p'); line.className = 'field__error scan__odd'; line.setAttribute('data-odd', ''); line.setAttribute('role', 'alert'); work.before(line); } line.textContent = text; }
  /* takes a message of XLForm away once what it asked for is done */
  function unsay(x) { var line = d.getElementById(x.id + '-error'); if (line) line.remove(); x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }
  function take(files) {
    var file = files && files[0];
    if (!file) return;
    if (!isVideo(file)) { complain(TEXT.video_only); return; }
    if (own() && !kept() && !window.confirm(TEXT.replace)) return;
    run(file, false);
  }
  var BAR = { reading: [0, 35], sheet: [35, 45], shape: [45, 97], colour: [97, 100] }, ORDER = ['reading', 'sheet', 'shape', 'colour'];
  function progress(p) {
    var r = BAR[p.state], v = Math.round(r[0] + (r[1] - r[0]) * p.part), bar = $('[data-bar]'), now = ORDER.indexOf(p.state);
    bar.setAttribute('aria-valuenow', v); bar.firstElementChild.style.width = v + '%';
    $$('[data-stage]').forEach(function (li, i) {
      li.className = i < now ? 'is-done' : i === now ? 'is-now' : '';
      if (i === now) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      if (i === 0) { var text = now > 0 ? li.xl : fill(TEXT.reading, { n: Math.round(p.part * 80), m: 80 }); if (li.firstElementChild.textContent !== text) li.firstElementChild.textContent = text; }
    });
    bar.setAttribute('aria-valuetext', v + '%, ' + $$('[data-stage]')[now].textContent);
  }
  $$('[data-stage]').forEach(function (li) { li.xl = li.textContent; });
  function run(source, sample) {
    var mine = ++turn, was = job;
    if (was) was.cancel();
    forget(); example = sample; complain('');
    [title, $('[data-result]'), keep].forEach(unsay); show('busy'); progress({ state: 'reading', part: 0 }); update();
    title.focus({ preventScroll: true });
    work.parentNode.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
    /* the example comes as a whole before it is read: a server that sends no parts of a file would give the same picture again and again */
    var whole = sample ? fetch(source).then(function (r) { if (!r.ok) throw new Error('missing'); return r.blob(); }) : source;
    Promise.all([whole, import('/toolplace/scan/scan.mjs'), was ? was.done : null]).then(function (ready) {
      if (mine !== turn) return null;
      job = ready[1].scan(ready[0], { name: 'tool', onProgress: function (p) { if (mine === turn) progress(p); } });
      return job.done;
    }, function () { return { ok: false, code: 'not-loaded' }; }).then(function (r) {
      if (mine !== turn || !r) return;
      job = null;
      if (r.ok) made(r, mine); else refused(r);
    });
  }
  function refused(r) {
    var report = r.report || {};
    example = false; unsay(title);
    show(r.code === 'stopped' ? 'empty' : 'no'); update();
    if (r.code === 'stopped') { complain(TEXT.stopped); $('[data-choose]').focus(); return; }
    $('[data-no-why]').textContent = fill(WHY[r.code] || WHY.failed, { deg: report.around ? Math.round(report.around.degrees) : '' });
    $('[data-tape]').hidden = TAPED.indexOf(r.code) < 0;
    $('[data-again-line]').hidden = TAPED.indexOf(r.code) >= 0 || ['too-large', 'failed', 'not-loaded', 'too-slow', 'no-video'].indexOf(r.code) >= 0;
    $('[data-no-h]').focus({ preventScroll: true });
  }

  /* ---------- the model ---------- */
  function sizes(r) { var s = r.report.size; return { w: Math.round(s.x), d: Math.round(s.z), h: Math.round(s.y) }; }
  function made(r, mine) {
    result = r; show('done'); unsay(title);
    var s = sizes(r), line = $('[data-result]');
    line.textContent = fill(example ? TEXT.done_example : TEXT.done, { w: s.w, d: s.d, h: s.h, n: r.report.frames.used });
    var list = $('[data-warn]');
    list.textContent = '';
    r.warnings.forEach(function (w) { if (!WARN[w.code]) return; var li = d.createElement('li'); li.textContent = WARN[w.code]; list.append(li); });
    list.hidden = !list.children.length;
    line.focus({ preventScroll: true });
    step(); update();
    import('/toolplace/model-view.mjs').then(function (m) {
      return m.open(stage, {
        src: r.glb.buffer.slice(r.glb.byteOffset, r.glb.byteOffset + r.glb.byteLength), label: line.textContent,
        help: zh ? '方向键转动，加号和减号缩放，Shift 加方向键移动十字，回车标出十字所在的位置' : 'Arrow keys turn, plus and minus zoom, Shift and arrow keys move the cross, Enter marks the place under it',
        onpick: function (point) { if (mine === turn) pick(point); }, onview: function () { if (mine === turn) place(); }, onlost: function () { if (mine === turn) { view = null; blind(); } }
      });
    }).then(function (v) {
      if (mine !== turn) { v.close(); return; }
      view = v; place(); portrait(v);
    }).catch(function () { if (mine === turn) blind(); });
  }
  /* no 3D on this device: the model is there and can be saved, and the two places are set by us */
  function blind() { noView = true; $('[data-done]').classList.add('is-blind'); tell(TEXT.shown); $$('[data-mark]').forEach(function (m) { m.hidden = true; }); update(); }

  /* the picture on the card is what the viewer shows before it is turned: the light, the paper and the viewpoint of every cover in the shop */
  function portrait(v) {
    var host = $('[data-pic]'), canvas = d.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = canvas.height = 500; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', TEXT.pic);
    var tries = 0;
    (function snap() {
      if (view !== v || v.turn !== 0 || ++tries > 240) return;
      var c = v.canvas, side = Math.min(c.width, c.height), test = d.createElement('canvas').getContext('2d', { willReadFrequently: true });
      test.canvas.width = test.canvas.height = 2; test.drawImage(c, 0, 0, 2, 2);
      if (test.getImageData(0, 0, 1, 1).data[3] > 200) {
        pen.drawImage(c, (c.width - side) / 2, (c.height - side) / 2, side, side, 0, 0, 500, 500);
        if (!canvas.parentNode) { host.append(canvas); host.classList.add('has-pic'); }
      }
      if (!v.steady) requestAnimationFrame(snap);
    })();
  }

  /* ---------- the two clicks ---------- */
  function far() { var a = spots.grip, b = spots.work; return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 1000; }
  function step() {
    var now = !spots.grip ? 1 : !spots.work ? 2 : 3;
    $$('[data-click]').forEach(function (li) { var n = +li.getAttribute('data-click'); li.className = n < now ? 'is-done' : n === now ? 'is-now' : ''; if (n === now) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('[data-reset]').hidden = now === 1;
  }
  /* where the lines about the clicks stand below the model, a strip on the model says the same (scan.css) */
  function tell(text) { clicked.classList.toggle('is-heard', text === TEXT.click2); clicked.textContent = $('[data-heard]').textContent = text; }
  function pick(point) {
    if (spots.grip && spots.work) return;
    unsay($('[data-result]'));          /* the red line about the missing places would hide what this click is answered with */
    if (!point) { tell(TEXT.beside); return; }
    if (!spots.grip) { spots.grip = point; tell(TEXT.click2); }
    else {
      spots.work = point;
      if (far() < 15) { spots.work = null; tell(TEXT.near); }
      else tell(fill(TEXT.between, { n: Math.round(far()) }));
    }
    step(); place(); update();
  }
  function place() {
    if (!view) return;
    $$('[data-mark]').forEach(function (m) {
      var p = spots[m.getAttribute('data-mark')];
      m.hidden = !p;
      if (!p) return;
      var s = view.spot(p);
      m.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px)';
      m.classList.toggle('is-behind', s.hidden);
      m.classList.toggle('is-left', s.x > stage.clientWidth - m.lastElementChild.offsetWidth - 20);
    });
  }
  $('[data-reset]').addEventListener('click', function () { spots.grip = spots.work = null; tell(''); step(); place(); update(); if (view) view.canvas.focus({ preventScroll: true }); });
  $$('[data-save]').forEach(function (b) { b.addEventListener('click', function () {
    if (!result) return;
    var mine = turn, high = height(), part = tall();
    (part === 1 ? Promise.resolve(result.glb) : import('/toolplace/scan/glb.mjs').then(function (m) { return m.squeeze(result.glb, part); })).then(function (glb) {
      if (mine !== turn) return;
      var a = d.createElement('a'), url = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' })), name = val('tool_what').replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
      a.href = url; a.download = (name || 'tool') + '-' + new Date().toTimeString().slice(0, 8).replace(/:/g, '') + '.glb'; d.body.append(a);          /* the time: a second file of the same name would get a number from the browser, and the email would ask for the first one */
      a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
      if (own()) { saved = a.download; savedAt = high; unsay(keep); update(); if (b !== keep && window.XLToolPlace) window.XLToolPlace.say(fill(TEXT.saved, { file: saved })); }
    }).catch(function () { complain(WHY['not-loaded']); });
  }); });

  /* ---------- the card and the description ---------- */
  function own() { return result && !example ? result : null; }
  /* A flat tool comes out too thick, so its maker may give the height. It then counts on the card, in the description and in the saved file. tall(): how much
     of the measured height is left. kept(): the file that was saved has the height that stands in the field now */
  function height() { var v = window.XLBring.measure(val('real_height_mm'), 'mm'); return own() && v > 0 && v <= 2 * result.report.size.y ? v : 0; }
  function tall() { return height() ? height() / result.report.size.y : 1; }
  function kept() { return saved && savedAt === height(); }
  function kilos(g) { return String(Math.round(g * 1000) / 1e6).replace(/^(\d+\.\d*?)0+$/, '$1') + '\u00a0kg'; }
  function update() {
    var s = result ? sizes(result) : null, g = grams(), shown = {
      name: val('tool_what') || (example ? form.getAttribute('data-example-name') : ''), does: val('tool_does'), mass: g ? kilos(g) : '',
      size: s ? s.w + ' × ' + s.d + ' × ' + (height() ? Math.max(1, Math.round(height())) : s.h) + '\u00a0mm' : '', by: val('name') ? (zh ? val('name') + ' 提供' : 'By ' + val('name')) : ''
    };
    $$('[data-pv]').forEach(function (x) {
      var key = x.getAttribute('data-pv'), text = shown[key] || x.getAttribute('data-none');
      if (x.textContent !== text) x.textContent = text;
      x.classList.toggle('is-empty', !shown[key] && key !== 'by' && key !== 'seat');
    });
    /* how the figure was understood stands under it: people write 1,250 and 1.250 for the same mass */
    var said = g ? fill(TEXT.read, { g: g, kg: Math.round(g * 1000) / 1e6 }) : weigh; if (scale.textContent !== said) scale.textContent = said;
    $('[data-keep]').hidden = $('[data-height]').hidden = el.real_height_mm.disabled = !own();          /* a height typed for a model that is gone is not sent */
    $('[data-keep-head]').textContent = kept() ? TEXT.kept : keepHead;
    $('[data-keep-text]').textContent = kept() ? fill(TEXT.saved, { file: saved }) : saved ? TEXT.again : keepText;
    el.tool_json.value = JSON.stringify(listing());
    el.model_file.value = own() && kept() ? saved + (zh ? '，附在这封邮件里' : ', attached to this email') : '';
  }
  function listing() {
    var said = function (text) { var o = {}; o[/[\u3400-\u9fff]/.test(text) ? 'zh' : 'en'] = text; return o; }, r = own(), g = grams(), part = tall();
    var at = function (p) { return [p.x, p.y * part, p.z].map(function (v) { return Math.round(v * 1e4) / 1e4; }); }, box = function (p) { return [p[0], p[1] * part, p[2]].map(function (v) { return Math.round(v * 10) / 1e4; }); };
    var o = { format: 'toolplace-listing/2' }, picked = $('input[name="licence"]:checked'), hurts = $('input[name="hazards"]:checked');
    if (val('tool_what')) o.name = said(val('tool_what'));
    if (val('tool_does')) o.does = said(val('tool_does'));
    if (val('category')) o.category = val('category');
    if (brief) o.brief = brief;
    if (val('name')) o.maker = val('name');
    if (picked) o.licence = picked.value;
    if (hurts) o.hazards = hurts.value === 'None' ? {} : { en: hurts.value + '.' };
    o.mount = 'Xilume Lumi';
    var about = { protocol: 'ToolIF 1.0', level: 0 };
    if (g) about.mass_kg = Math.round(g * 1000) / 1e6;
    if (r) {
      o.frame = { origin: 'middle of the sheet of A4', x: 'along the long side of the sheet', y: 'up, out of the sheet', handedness: 'right', units: 'm, kg, s, N' };
      about.bounds_m = [box(r.report.box.min), box(r.report.box.max)];
      if (spots.grip) about.grip = { at_m: at(spots.grip) };
      if (spots.work) about.working_part = { at_m: at(spots.work) };
      o.description = about;
      o.model = { from: 'scan', triangles: r.report.triangles, frames: r.report.frames.used, warnings: r.warnings.map(function (w) { return w.code; }) };
    } else { o.description = about; if (val('video_link')) o.model = { from: 'video' }; else if (state() === 'no') o.model = { from: 'file' }; }
    return o;
  }

  /* ---------- buttons, dropping, a planned tool ---------- */
  var file = $('[data-file]'), camera = $('[data-camera]');
  $$('[data-choose]').forEach(function (b) { b.addEventListener('click', function () { file.click(); }); });
  $('[data-film-now]').addEventListener('click', function () { camera.click(); });
  [file, camera].forEach(function (input) { input.addEventListener('change', function () { take(input.files); input.value = ''; }); });
  $('[data-try]').addEventListener('click', function () { run(form.getAttribute('data-example'), true); });
  $('[data-stop-scan]').addEventListener('click', function () { if (job) job.cancel(); else { turn++; refused({ code: 'stopped' }); } });
  $('[data-link-instead]').addEventListener('click', function () { video.closest('.field').scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); video.focus({ preventScroll: true }); });
  var over = 0, carries = function (e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; };
  window.addEventListener('dragenter', function (e) { if (carries(e)) { over++; work.classList.add('is-over'); } });
  window.addEventListener('dragleave', function (e) { if (carries(e) && --over <= 0) { over = 0; work.classList.remove('is-over'); } });
  window.addEventListener('dragover', function (e) { if (carries(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  window.addEventListener('drop', function (e) { if (!carries(e)) return; e.preventDefault(); over = 0; work.classList.remove('is-over'); take(e.dataTransfer.files); });

  var asked = new URLSearchParams(location.search).get('tool');
  if (asked && Object.prototype.hasOwnProperty.call(PLANNED, asked)) {
    var plan = PLANNED[asked], strip = $('[data-brief-strip]'), words = strip.firstElementChild;
    brief = asked; $('[data-brief]').value = asked; strip.hidden = false; words.textContent = fill(words.getAttribute('data-text'), { name: plan.name });
  }
  function preset() {          /* only into fields that are still empty: after Back the visitor's own answers are there */
    if (!brief) return;
    if (!val('tool_what')) el.tool_what.value = PLANNED[brief].name;
    if (!val('category')) el.category.value = PLANNED[brief].category;
    if (!val('tool_does')) el.tool_does.value = PLANNED[brief].does;
  }

  /* ---------- sending ---------- */
  var address = window.XLBring.link(video, TEXT);
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  /* what the page itself wrote does not count as typed */
  form.addEventListener('input', function (e) { if (e.isTrusted && e.target.name) typed = true; });
  var weight = window.XLBring.figure(el.mass_g, function (g) { return g >= 1 ? '' : g > 0 ? TEXT.light : TEXT.mass; });
  window.XLForm(form, [
    /* a video that gave no model: the page then says to send the form and to attach a 3D file to the email, so the form goes */
    { at: title, under: title, problem: function () { return own() || val('video_link') || state() === 'no' ? '' : example ? TEXT.example : state() === 'busy' ? TEXT.busy : TEXT.model; } },
    { at: $('[data-result]'), under: clicked, problem: function () { return !own() || noView || (spots.grip && spots.work) ? '' : TEXT.clicks; } },
    { at: el.real_height_mm, problem: window.XLBring.figure(el.real_height_mm, function () { return !own() || height() ? '' : fill(TEXT.tall, { h: sizes(result).h }); }) },
    { at: el.tool_what, problem: function () { return val('tool_what') ? '' : TEXT.name; } },
    { at: el.category, problem: function () { return val('category') ? '' : TEXT.category; } },
    { at: el.tool_does, problem: function () { return val('tool_does') ? '' : TEXT.does; } },
    { at: el.mass_g, problem: function () { return weight() || (val('mass_g') ? '' : TEXT.mass); } },
    { at: video, problem: address },
    window.XLForm.email(el.email),
    /* the model lives only on this page, and we need it with the reply: nobody leaves without the file, unless a link to the video goes with the form */
    { at: keep, under: $('[data-keep]'), problem: function () { return !own() || kept() || val('video_link') ? '' : saved ? TEXT.again : TEXT.save; } }
  ], function () {
    update(); leaving = true;          /* some browsers take the address of an email for a page to go to, and would ask whether to leave this one */
    return own() && kept() ? saved : val('video_link') ? '' : TEXT.file;
  });
  form.setAttribute('data-asks', '');          /* site.js then does not ask a second time at a language link */
  /* our address below the button opens an email and leaves nothing */
  d.addEventListener('click', function (e) { if (e.target.closest('a[href^="mailto:"]')) { leaving = true; setTimeout(function () { leaving = false; }, 1000); } });
  window.addEventListener('beforeunload', function (e) { if (!leaving && (typed || job || own())) { e.preventDefault(); e.returnValue = ''; } });
  form.addEventListener('xl-ready', function () { leaving = false; preset(); update(); });
  show('empty'); preset(); update();
})();
