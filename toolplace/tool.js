/* A tool page: the controls and readings, built from the description of the tool. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, reduce = TP.reduce, $ = TP.$, $$ = TP.$$;

  /* ---------- tool page: the panel built from the description, ready to be tried ---------- */
  $$('[data-panel]').forEach(function (el) {
    var tool = window.XL_TOOLS && window.XL_TOOLS[el.getAttribute('data-panel')], X = window.XLLive;
    if (!tool || !X) return;
    var live = X.panel(el, tool, { onchange: go }), raf = 0, last = 0, seen = false;
    function step(now) { raf = 0; live.tick(Math.min(0.05, (now - (last || now)) / 1000)); last = now; if (seen) raf = requestAnimationFrame(step); }
    function go() { if (!raf && seen) { last = 0; raf = requestAnimationFrame(step); } }
    new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; go(); }).observe(el);
  });
})();
