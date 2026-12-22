/* A tool page: the live model and its two views, the panel built from the description, the values for a controller,
   and how much of the visitor's payload the tool takes. The page reads complete without this file. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, reduce = TP.reduce, $ = TP.$, $$ = TP.$$;

  /* ---------- the panel: controls and readings, computed here from what the description says ---------- */
  $$('[data-panel]').forEach(function (el) {
    var acts = {}, outs = $$('[data-obs]', el), raf = 0, last = 0, seen = false;
    $$('[data-act]', el).forEach(function (c) {
      var name = c.getAttribute('data-act');
      acts[name] = acts[name] || { cmd: 0, now: 0, time: 0, trip: false, level: c.type === 'range' };
      c.disabled = false;
    });
    function on(name) { var a = acts[name]; return !!a && a.cmd > 0 && !a.trip; }
    function set(name, v) { var a = acts[name]; a.cmd = v; if (!v) { a.time = 0; a.trip = false; } go(); }
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]');
      if (!b) return;
      $$('button', b.parentNode).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      set(b.getAttribute('data-act'), +b.getAttribute('data-v'));
    });
    el.addEventListener('input', function (e) {
      var r = e.target, unit = r.getAttribute('data-unit');
      if (r.type !== 'range') return;
      r.nextElementSibling.textContent = r.value + (unit ? ' ' + unit : '');
      r.style.setProperty('--fill', ((r.value - r.min) / ((r.max - r.min) || 1) * 100) + '%');
      set(r.getAttribute('data-act'), +r.value);
    });
    function tick(dt) {
      var busy = false, name, a, target;
      for (name in acts) {
        a = acts[name]; target = on(name) ? a.cmd : 0;
        if (a.level) {
          a.now += (target - a.now) * Math.min(1, dt * 2.4);
          if (Math.abs(target - a.now) < 0.4) a.now = target; else busy = true;
        }
        if (on(name)) { a.time += dt; busy = true; }
      }
      outs.forEach(function (n) {
        var kind = n.getAttribute('data-obs'), of = acts[n.getAttribute('data-of')], unit = n.getAttribute('data-unit'), max = +n.getAttribute('data-max'), text;
        if (!of) return;
        if (kind === 'timer') {
          /* the tool switches itself off when its timer is full, as its card says */
          if (max && of.time >= max) { of.time = max; of.trip = true; }
          text = of.time.toFixed(1) + ' ' + (unit || 's');
        } else if (kind === 'state') text = n.getAttribute('data-labels').split('|')[on(n.getAttribute('data-of')) ? 1 : 0];
        else if (kind === 'follow') text = Math.round(of.now) + (unit ? ' ' + unit : '');
        else return;
        if (n.textContent !== text) n.textContent = text;
      });
      return busy;
    }
    function step(now) { raf = 0; var busy = tick(Math.min(0.05, (now - (last || now)) / 1000)); last = now; if (busy && seen) raf = requestAnimationFrame(step); }
    function go() { if (!raf && seen) { last = 0; raf = requestAnimationFrame(step); } }
    new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; go(); }).observe(el);
  });

  /* ---------- the first picture: a still, then the live model. The switch works with either ---------- */
  var stage = $('[data-model]');
  if (stage) {
    var buttons = $$('[data-view]', stage), model = null, robot = /(?:^|[?&])view=robot(?:&|$)/.test(location.search), still = $('.tl__points', stage);
    var press = function () { buttons.forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-view') === 'robot') === robot)); }); };
    var address = function () {
      var q = location.search.replace(/(^\?|&)view=[^&]*/g, '').replace(/^&/, '?');
      if (robot) q += (q ? '&' : '?') + 'view=robot';
      try { history.replaceState(history.state, '', location.pathname + q + location.hash); } catch (e) { return; }
      window.dispatchEvent(new Event('popstate'));      /* site.js then writes the new address into the language link */
    };
    /* without the model, Robot view is the still picture of the same points */
    var flat = function () {
      if (robot && still.getAttribute('data-src')) { still.src = still.getAttribute('data-src'); still.removeAttribute('data-src'); }
      stage.classList.toggle('is-robot', robot);
    };
    var show = function (instant) {
      press();
      if (!model) { if (stage.classList.contains('is-still')) flat(); return; }
      var want = robot;
      model.view(want, instant).catch(function () { if (robot === want) { model = null; stage.classList.remove('is-live'); stage.classList.add('is-still'); flat(); } });
    };
    buttons.forEach(function (b) { b.addEventListener('click', function () { robot = b.getAttribute('data-view') === 'robot'; address(); show(false); }); });
    press();
    var fall = function () { model = null; stage.classList.remove('is-live'); stage.classList.add('is-still'); flat(); };
    var link = $('link[data-module]'), slow = navigator.connection && navigator.connection.saveData;
    var begin = function () {
      import(link.href).then(function (m) {
        model = m.start(stage, { onlive: function () { if (robot) show(false); }, onlost: fall });
        window.xlModel = model;
      }).catch(function () { fall(); });
    };
    /* asked of a canvas of its own, so that a browser without WebGL shows the still and prints nothing in the console */
    var gl = null;
    try { gl = d.createElement('canvas').getContext('webgl2'); } catch (e) { gl = null; }
    var lose = gl && gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    if (link && gl && !slow) {
      /* reading comes first: the model is fetched and built when the page has loaded and has nothing better to do */
      var idle = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 1500 }); } : function (f) { setTimeout(f, 200); };
      if (d.readyState === 'complete') idle(begin); else window.addEventListener('load', function () { idle(begin); }, { once: true });
    } else fall();
  }

  /* ---------- "ToolPlace" in the trail goes back to where the visitor was on the wall ---------- */
  var back = $('[data-back]');
  if (back) back.addEventListener('click', function (e) {
    var from = d.referrer && new URL(d.referrer);
    if (!from || from.origin !== location.origin || !/^\/(zh-cn\/)?toolplace\/$/.test(from.pathname) || history.length < 2 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    history.back();
  });

  /* ---------- the values for a controller, in millimetres or metres ---------- */
  var values = $('[data-values]'), plain = $('#ctl-plain');
  if (values) {
    var units = function (unit) {
      $$('[data-mm]', values).concat($$('[data-mm]', plain)).forEach(function (n) {
        var v = n.getAttribute('data-mm').split(',').map(function (x) { return unit === 'm' ? String(+(x / 1000).toFixed(4)) : x; }).join(', ') + ' ' + unit, name = n.getAttribute('data-name');
        n.textContent = name ? name + ' ' + v : v;
      });
    };
    $$('input[name="unit"]').forEach(function (r) { r.addEventListener('change', function () { if (r.checked) units(r.value); }); if (r.checked) units(r.value); });
  }

  /* ---------- payload: how much of it the tool takes ---------- */
  var pay = $('[data-pay]');
  if (pay) {
    var mass = +pay.getAttribute('data-mass'), force = +pay.getAttribute('data-press') || 0;
    var field = $('[data-pay-field]', pay), input = $('input', field), hint = $('[data-pay-hint]', pay), bar = $('[data-pay-bar]', pay), w = $('[data-pay-weight]', pay), p = $('[data-pay-press]', pay);
    var line = $('[data-pay-arm]', pay), check = $('[data-pay-check]', pay), said = hint.textContent, typed = false;
    var kg = function (n) { return String(+n.toFixed(2)); };
    var read = function (text) {
      text = text.trim().replace(/\s*(kg|千克|公斤)$/i, '').replace(/[，,]/, '.');
      var n = /^\d+(\.\d+)?$|^\.\d+$/.test(text) ? parseFloat(text) : NaN;
      return n >= 0.1 && n <= 500 ? n : NaN;
    };
    var draw = function (n) {
      var known = n > 0;
      bar.hidden = w.hidden = !known;
      p.hidden = !known || !force;
      if (!known) return;
      bar.style.setProperty('--tool', Math.min(100, mass / n * 100) + '%');
      $('[data-pay-end]', bar).textContent = kg(n) + ' kg';
      w.textContent = mass > n ? (zh ? '这把工具比你填写的负载重' : 'This tool is heavier than the payload you entered.')
        : zh ? '负载 ' + kg(n) + ' kg，工具占 ' + kg(mass) + ' kg，留给 Basalt 和工件 ' + kg(n - mass) + ' kg'
          : kg(mass) + ' kg of ' + kg(n) + ' kg payload. ' + kg(n - mass) + ' kg left for Basalt and the workpiece.';
      w.textContent = w.textContent.replace(/ (kg|N)\b/g, '\u00a0$1');
      /* a force stays a force: pressing down does not make the tool heavier, so it is never turned into kilograms */
      if (force) p.textContent = (zh ? '下压上限 ' + force + ' N，请对照机械臂在工具点能施加的力' : 'Press limit ' + force + ' N. Check it against the force your arm can apply at the tool point.').replace(/ N\b/g, '\u00a0N');
    };
    var state = function (text, bad) {
      hint.textContent = text; hint.hidden = !text;
      hint.className = bad ? 'field__error' : 'field__hint';
      if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    };
    /* an arm from the arm check is shown as one line; a payload alone stays in the field, where it can be changed */
    var arm = function () {
      if (typed && d.activeElement === input) return;
      var mine = XLArm.get() || {}, n = +mine.payload || 0, whole = Object.keys(mine).some(function (k) { return k !== 'payload'; }) && n > 0;
      line.hidden = !whole; field.hidden = whole; check.hidden = whole;
      if (whole) { $('span', line).textContent = (zh ? '你的机械臂：' : 'Your arm: ') + XLArm.line(mine); state('', false); draw(n); return; }
      input.value = n ? kg(n) : '';
      state(n ? '' : said, false); draw(n);
    };
    input.addEventListener('input', function () {
      typed = true;
      var text = input.value.trim(), n = read(text), mine = XLArm.get() || {};
      if (!text) { state(said, false); draw(0); delete mine.payload; XLArm.set(mine); return; }
      if (isNaN(n)) { state(zh ? '请填写以千克为单位的负载，例如 5' : 'Enter the payload in kilograms, for example 5.', true); draw(0); return; }
      state('', false); draw(n);
      mine.payload = n; XLArm.set(mine);
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') input.blur(); });
    input.addEventListener('blur', function () { typed = false; if (!isNaN(read(input.value))) arm(); });
    arm();
    window.addEventListener('pageshow', function () { typed = false; arm(); });
    window.addEventListener('xl-arm', arm);
  }

  /* ---------- the data sheet is this page, printed ---------- */
  $$('[data-print]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });
})();
