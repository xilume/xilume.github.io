/* /toolplace/manual/: the list of contents marks where the reader is. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, reduce = TP.reduce, $ = TP.$, $$ = TP.$$;

  /* ---------- manual: mark where the reader is ---------- */
  var toc = $('.man__nav');
  if (toc && window.IntersectionObserver) {
    var links = $$('a[href^="#"]', toc), seen = {};
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { seen[e.target.id] = e.isIntersecting; });
      var on = links.filter(function (a) { return seen[a.getAttribute('href').slice(1)]; })[0];
      if (on) links.forEach(function (a) { a.classList.toggle('is-on', a === on); if (a === on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    }, { rootMargin: '-90px 0px -55% 0px' });
    links.forEach(function (a) { var t = d.getElementById(a.getAttribute('href').slice(1)); if (t) io.observe(t); });
  }
})();
