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
  function moving(t) { t.classList.add('is-moving'); clearTimeout(t.xl); t.xl = setTimeout(function () { t.classList.remove('is-moving'); }, 640); }
  /* fetches the points. The tool gives way to them (.is-ready) only once they are there, so a slow line never leaves an empty board */
  function load(t) {
    var b = $('.twin__b', t), src = b.getAttribute('data-src');
    if (src) {
      b.addEventListener('load', function () { t.classList.add('is-ready'); if (t.classList.contains('is-robot') && !reduce) moving(t); });
      b.src = src;
      b.removeAttribute('data-src');
    }
    return b;
  }
  twins.forEach(function (t) {
    var host = t.closest('.ht, .wc');
    if (!host) return;
    ['pointerenter', 'pointerleave', 'focus', 'blur'].forEach(function (n) { host.addEventListener(n, function (e) { if (e.pointerType === 'touch' || t.classList.contains('is-robot')) return; load(t); moving(t); }); });
  });
  /* the points of a card are fetched when somebody asks for them: with the pointer, the keyboard, or Robot view */
  var wide = !!(window.matchMedia && matchMedia('(min-width: 701px)').matches);

  /* ---------- "Request this tool" has two states, and every place on the page shows the same one ---------- */
  function asks() {
    var list = XLRequest.list();
    $$('[data-ask]').forEach(function (a) {
      var on = list.indexOf(a.getAttribute('data-ask')) >= 0, go = $('.ask__go', a), n = $('[data-n]', a);
      a.classList.toggle('is-in', on);
      $('.ask__add', a).hidden = on;
      $('.ask__in', a).hidden = !on;
      /* the number stands in the same round badge as in the navigation; read aloud it is "Open the request, 2 picked" */
      n.textContent = list.length;
      go.setAttribute('aria-label', $('.line-link', go).textContent + (zh ? '，已选 ' + list.length + ' 项' : ', ' + list.length + ' picked'));
    });
    $$('[data-asked]').forEach(function (m) { m.hidden = list.indexOf(m.getAttribute('data-asked')) < 0; });
  }
  $$('[data-ask]').forEach(function (a) {
    var slug = a.getAttribute('data-ask');
    /* the button is a plain link: the request page adds the tool when it opens, so nothing is written here */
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
      a.textContent = line ? (zh ? '你的机械臂：' : 'Your arm: ') + line.replace(/([^,:，：]) /g, '$1\u00a0').replace(/-/g, '\u2011') : a.xl;          /* a line ends between two values, never inside one */
      a.classList.toggle('is-own', !!line);
    });
    $$('.load[data-mass]').forEach(function (l) {
      var mass = +l.getAttribute('data-mass');
      l.hidden = !pay;
      if (!pay) return;
      l.classList.toggle('is-over', mass > pay);
      $('i', l).style.setProperty('--v', Math.min(100, mass / pay * 100) + '%');
      $('span', l).textContent = mass > pay ? (zh ? '超过你填写的负载' : 'Heavier than the payload you entered') : zh ? kg(mass) + ' kg / ' + kg(pay) + ' kg 负载' : kg(mass) + '\u00a0kg of ' + kg(pay) + '\u00a0kg payload';
    });
    /* the share is that of the tool alone; the sentence that says so stands there while a share is shown */
    $$('[data-load-note]').forEach(function (n) { n.hidden = !pay; });
  }
  function all() { asks(); arm(); }
  all();
  window.addEventListener('pageshow', all);
  window.addEventListener('xl-request', asks);
  window.addEventListener('xl-arm', arm);

  window.TP = { zh: zh, reduce: reduce, wide: wide, $: $, $$: $$, kg: kg, load: load, moving: moving };
})();
