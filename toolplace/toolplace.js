/* ToolPlace, on every page: a tool in two views, the state of the visitor's request, and how much of the arm's payload a tool uses.
   Every page works without this file. What the visitor picked is kept by site.js (XLRequest, XLArm).
   TP is what the page scripts beside this file share: wall.js, tool.js, manual.js, request.js, publish.js, arms.js. */
(function () {
  'use strict';
  var d = document, zh = /^zh/i.test(d.documentElement.lang || '');
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }

  /* ---------- a tool in two views ---------- */
  var twins = $$('.twin');
  function load(t) { var b = $('.twin__b[data-src]', t); if (b) { b.src = b.getAttribute('data-src'); b.removeAttribute('data-src'); } return $('.twin__b', t); }
  function moving(t) { t.classList.add('is-moving'); clearTimeout(t.xl); t.xl = setTimeout(function () { t.classList.remove('is-moving'); }, 640); }
  twins.forEach(function (t) {
    var host = t.closest('.ht, .wc');
    if (!host) return;
    ['pointerenter', 'pointerleave', 'focus', 'blur'].forEach(function (n) { host.addEventListener(n, function (e) { if (e.pointerType === 'touch' || t.classList.contains('is-robot')) return; load(t); moving(t); }); });
  });
  /* the first screen shows it once by itself: a line passes over the tools from left to right, and back */
  var first = $$('.ht .twin'), wide = window.matchMedia && matchMedia('(min-width: 701px)').matches;
  function intro() {
    if (!first.length || reduce) return;
    first.sort(function (a, b) { return a.getBoundingClientRect().left - b.getBoundingClientRect().left; });
    Promise.all(first.map(function (t) { var b = load(t); return b && b.decode ? b.decode().catch(function () {}) : null; })).then(function () {
      first.forEach(function (t, i) {
        setTimeout(function () { t.classList.add('is-robot'); moving(t); }, 400 + i * 90);
        setTimeout(function () { t.classList.remove('is-robot'); moving(t); }, 2000 + i * 90);
      });
    });
  }
  var later = window.requestIdleCallback || function (f) { setTimeout(f, 300); };
  window.addEventListener('load', function () { later(function () { intro(); if (wide) twins.forEach(load); }); });

  /* ---------- "Request this tool" has two states, and every place on the page shows the same one ---------- */
  function asks() {
    var list = XLRequest.list();
    $$('[data-ask]').forEach(function (a) {
      var on = list.indexOf(a.getAttribute('data-ask')) >= 0;
      a.classList.toggle('is-in', on);
      $('.ask__add', a).hidden = on;
      $('.ask__in', a).hidden = !on;
      $('[data-n]', a).textContent = zh ? '（' + list.length + '）' : ' (' + list.length + ')';
    });
    $$('[data-asked]').forEach(function (m) { m.hidden = list.indexOf(m.getAttribute('data-asked')) < 0; });
  }
  $$('[data-ask]').forEach(function (a) {
    var slug = a.getAttribute('data-ask');
    $('.ask__add', a).addEventListener('click', function () { XLRequest.set(XLRequest.list().concat(slug)); });
    $('[data-drop]', a).addEventListener('click', function () {
      XLRequest.set(XLRequest.list().filter(function (k) { return k !== slug; }));
      $('.ask__add', a).focus();
    });
  });

  /* ---------- the visitor's arm: one line that says what we know, and a bar for each tool ---------- */
  function kg(n) { return (Math.round(n * 100) / 100).toString(); }
  function arm() {
    var mine = XLArm.get(), line = XLArm.line(mine), pay = mine && +mine.payload || 0;
    $$('[data-arm-line]').forEach(function (a) {
      if (!a.xl) a.xl = a.textContent;
      a.textContent = line ? (zh ? '你的机械臂：' : 'Your arm: ') + line : a.xl;
    });
    $$('.load[data-mass]').forEach(function (l) {
      var mass = +l.getAttribute('data-mass');
      l.hidden = !pay;
      if (!pay) return;
      l.classList.toggle('is-over', mass > pay);
      $('i', l).style.setProperty('--v', Math.min(100, mass / pay * 100) + '%');
      $('span', l).textContent = mass > pay ? (zh ? '超过你填写的负载' : 'Heavier than the payload you entered') : zh ? kg(mass) + ' kg / ' + kg(pay) + ' kg 负载' : kg(mass) + ' kg of ' + kg(pay) + ' kg payload';
    });
  }
  function all() { asks(); arm(); }
  all();
  window.addEventListener('pageshow', all);
  window.addEventListener('xl-request', asks);
  window.addEventListener('xl-arm', arm);

  window.TP = { zh: zh, reduce: reduce, $: $, $$: $$, kg: kg, load: load, moving: moving };
})();
