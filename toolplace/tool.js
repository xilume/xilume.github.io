/* A tool page: the live model and its two views, the panel built from the description, and how much of the visitor's payload
   the tool takes. The page reads complete without this file. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, $ = TP.$, $$ = TP.$$, own = d.currentScript;
  var media = function (q) { return !!(window.matchMedia && matchMedia(q).matches); };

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
      var text = r.value + (unit ? ' ' + unit : '');
      r.nextElementSibling.textContent = text;
      r.setAttribute('aria-valuetext', text);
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
  /* on a phone the panel, and the rows about mount, power and bus, are one line each until they are asked for. A wide page always shows them */
  var narrow = window.matchMedia && matchMedia('(max-width: 700px)');
  if (narrow) {
    var fold = function () { $$('[data-fold]').forEach(function (f) { f.open = !narrow.matches; $('summary', f).tabIndex = narrow.matches ? 0 : -1; }); };
    fold();
    narrow.addEventListener('change', fold);
  }

  /* ---------- the first picture: a still, then the live model. The switch works with either ---------- */
  var stage = $('[data-model]');
  if (stage) {
    var buttons = $$('[data-view]', stage), hint = $('.tl__hint', stage), points = $('.tl__points', stage), said = hint.textContent;
    var model = null, live = false, asked = false, robot = /(?:^|[?&])view=robot(?:&|$)/.test(location.search);
    var press = function () { buttons.forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-view') === 'robot') === robot)); }); };
    var address = function () {
      var q = location.search.replace(/(^\?|&)view=[^&]*/g, '').replace(/^&/, '?');
      if (robot) q += (q ? '&' : '?') + 'view=robot';
      try { history.replaceState(history.state, '', location.pathname + q + location.hash); } catch (e) { return; }
      window.dispatchEvent(new Event('popstate'));      /* site.js then writes the new address into the language link */
    };
    /* until the model runs, and where it cannot, Robot view is a still picture of the same points in the same place */
    var still = function () {
      if (!robot) { stage.classList.remove('is-robot'); return; }
      var src = points.getAttribute('data-src'), done = function () { if (robot && !live) stage.classList.add('is-robot'); };
      if (!src) { done(); return; }
      points.removeAttribute('data-src');
      points.addEventListener('load', done);
      points.src = src;
    };
    var fall = function () {
      model = null; live = false;
      stage.classList.remove('is-live', 'is-asking'); stage.classList.add('is-still');
      still();
    };
    var show = function () {
      press();
      if (!live) { still(); if (model) model.view(robot, true).catch(fall); return; }
      var want = robot;
      model.view(want).catch(function () { if (robot === want) fall(); });
    };
    /* fetches the model once. The address carries the version of this file, so that both are always of one age */
    var begin = function () {
      if (asked) return;
      asked = true; hint.textContent = hint.getAttribute('data-wait');
      import('/toolplace/model.mjs' + (own.src.match(/\?.*$/) || [''])[0]).then(function (m) {
        model = m.start(stage, { robot: robot, hello: !touch, onlost: fall, onlive: function () { live = true; hint.textContent = said; } });
        window.xlModel = model;
      }).catch(fall);
    };
    buttons.forEach(function (b) { b.addEventListener('click', function () { robot = b.getAttribute('data-view') === 'robot'; address(); show(); }); });
    press();
    still();
    /* asked of a canvas of its own, so that a browser without WebGL shows the still and prints nothing in the console */
    var gl = null, touch = media('(pointer: coarse)') || media('(max-width: 699px)');
    try { gl = d.createElement('canvas').getContext('webgl2'); } catch (e) { gl = null; }
    var lose = gl && gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    if (!gl || navigator.connection && navigator.connection.saveData) fall();
    else if (touch) {
      /* on a phone the model is a megabyte nobody asked for yet: the first touch of the picture fetches it */
      stage.classList.add('is-asking');
      ['pointerdown', 'keydown'].forEach(function (n) { stage.addEventListener(n, function (e) { if (n !== 'keydown' || /^(Arrow|Enter| )/.test(e.key)) begin(); }); });
    } else {
      /* reading comes first: the model is fetched when the page has loaded and has nothing better to do, and only for a page that is looked at */
      var idle = window.requestIdleCallback ? function () { requestIdleCallback(begin, { timeout: 1500 }); } : function () { setTimeout(begin, 200); };
      var ready = function () { if (d.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true }); };
      if (d.prerendering) d.addEventListener('prerenderingchange', ready, { once: true }); else ready();
    }
  }

  /* ---------- "ToolPlace" in the trail goes back to where the visitor was on the wall ---------- */
  var back = $('[data-back]');
  if (back) back.addEventListener('click', function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || history.length < 2) return;
    var from = d.referrer && new URL(d.referrer);
    if (!from || from.origin !== location.origin || from.pathname !== new URL(back.href).pathname) return;
    e.preventDefault();
    history.back();
  });

  /* ---------- payload: how much of it the tool takes ---------- */
  var pay = $('[data-pay]');
  if (pay) {
    var mass = +pay.getAttribute('data-mass'), wait = 0, typed = false;
    var field = $('[data-pay-field]', pay), input = $('input', field), note = $('[data-pay-hint]', pay), bar = $('[data-pay-bar]', pay), share = $('[data-pay-weight]', pay);
    var line = $('[data-pay-arm]', pay), empty = note.textContent;
    var kg = function (n) { return String(+n.toFixed(2)); };
    /* what people type: "5", "3,5", "5 kg", "５．５公斤". Full-width signs come from a Chinese keyboard */
    var plain = function (text) {
      return text.replace(/[\uff01-\uff5e]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }).trim().replace(/\s*(kg|千克|公斤)$/i, '').replace(',', '.');
    };
    var read = function (text) { text = plain(text); return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? parseFloat(text) : NaN; };
    var fits = function (n) { return n >= 0.1 && n <= 500; };
    var draw = function (n) {
      bar.hidden = share.hidden = !(n > 0);
      if (!(n > 0)) { share.textContent = ''; return; }
      bar.style.setProperty('--tool', Math.min(100, mass / n * 100) + '%');
      $('[data-pay-end]', bar).textContent = kg(n) + ' kg';
      share.textContent = (mass > n ? (zh ? '这把工具比你填写的负载重' : 'This tool is heavier than the payload you entered.')
        : zh ? '负载 ' + kg(n) + ' kg，工具占 ' + kg(mass) + ' kg' : kg(mass) + ' kg of ' + kg(n) + ' kg payload.').replace(/ kg/g, '\u00a0kg');
    };
    var say = function (text, bad) {
      note.textContent = text; note.hidden = !text;
      note.className = bad ? 'field__error' : 'field__hint';
      if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    };
    var wrong = function (n) {
      return isNaN(n) ? (zh ? '请填写以千克为单位的负载，例如 5' : 'Enter the payload in kilograms, for example 5.')
        : zh ? '请填写 0.1 到 500 kg 之间的负载' : 'Enter a payload between 0.1 and 500 kg.';
    };
    /* an arm from the arm check is shown as one line; a payload alone stays in the field, where it can be changed */
    var arm = function () {
      if (typed && d.activeElement === input) return;
      var mine = XLArm.get() || {}, n = +mine.payload || 0, whole = n > 0 && Object.keys(mine).some(function (k) { return k !== 'payload'; });
      line.hidden = !whole; field.hidden = whole;
      if (whole) { $('span', line).textContent = (zh ? '你的机械臂：' : 'Your arm: ') + XLArm.line(mine); say('', false); draw(n); return; }
      input.value = n ? kg(n) : '';
      say(n ? '' : empty, false); draw(n);
    };
    input.addEventListener('input', function () {
      typed = true; clearTimeout(wait);
      var text = plain(input.value), n = read(input.value), mine = XLArm.get() || {};
      if (!text) { say(empty, false); draw(0); delete mine.payload; XLArm.set(mine); return; }
      if (fits(n)) { say('', false); draw(n); mine.payload = n; XLArm.set(mine); return; }
      draw(0);
      /* "0" and "0." are on the way to 0.5: they are called wrong only when nothing more comes */
      if (/^0?\.?0*$/.test(text)) { say(empty, false); wait = setTimeout(function () { say(wrong(n), true); }, 900); } else say(wrong(n), true);
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') input.blur(); });
    input.addEventListener('blur', function () {
      typed = false; clearTimeout(wait);
      var n = read(input.value);
      if (fits(n)) arm(); else if (plain(input.value)) say(wrong(n), true);
    });
    arm();
    window.addEventListener('pageshow', function (e) { if (e.persisted) { typed = false; arm(); } });
    window.addEventListener('xl-arm', arm);
  }

  /* ---------- the data sheet is this page, printed ---------- */
  $$('[data-print]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });
})();
