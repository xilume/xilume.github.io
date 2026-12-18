/* Basalt page: turn the base. 29 pictures, 5 degrees apart, from -70 to +70. Drag the picture or use the slider. */
(function () {
  var root = document.querySelector('[data-turn]');
  if (!root) return;
  var view = root.querySelector('.turn__view'), canvas = root.querySelector('canvas');
  var range = root.querySelector('input[type="range"]'), out = root.querySelector('output');
  var src = root.getAttribute('data-frames'), count = +root.getAttribute('data-count'), step = +root.getAttribute('data-step');
  if (!view || !canvas || !range || !count) return;
  var g = canvas.getContext('2d'), frames = [], started = false, touched = false, cur = +range.value, shown = -1, raf = 0;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var mid = (count - 1) / 2;

  function ready(i) { var im = frames[i]; return im && im.complete && im.naturalWidth > 0; }
  function paint(i) {
    var k, a, b;
    if (!ready(i)) {            /* not here yet: the nearest picture that is */
      for (k = 1; k < count; k++) { a = i - k; b = i + k; if (ready(a)) { i = a; break; } if (ready(b)) { i = b; break; } }
      if (!ready(i)) return;
    }
    if (i === shown) return;
    shown = i;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(frames[i], 0, 0, canvas.width, canvas.height);
    view.classList.add('is-live');     /* the canvas has taken over from the still picture */
  }
  function set(v) {
    cur = Math.max(0, Math.min(count - 1, v));
    var i = Math.round(cur), deg = Math.round((i - mid) * step);
    range.value = i;
    range.style.setProperty('--fill', (i / (count - 1) * 100) + '%');
    if (out) out.textContent = (deg > 0 ? '+' : deg < 0 ? '\u2212' : '') + Math.abs(deg) + '\u00b0';
    paint(i);
  }
  function load() {
    if (started) return;
    started = true;
    var order = [], k, left = count;
    for (k = 0; k < count; k++) order.push(Math.round(mid) + (k % 2 ? (k + 1) / 2 : -k / 2));
    order.forEach(function (i) {
      if (i < 0 || i >= count) { left--; return; }
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () { if (Math.round(cur) === i || shown < 0) { shown = -1; paint(Math.round(cur)); } if (!--left) sweep(); };
      im.onerror = function () { if (!--left) sweep(); };
      im.src = src + (i < 10 ? '0' : '') + i + '.webp';
      frames[i] = im;
    });
  }
  /* once, when the pictures are in: a slow look left and right */
  function sweep() {
    if (reduce || touched) return;
    var t0 = 0, span = Math.min(9, mid), from = cur;
    function tick(now) {
      if (touched) return;
      if (!t0) t0 = now;
      var p = (now - t0) / 3600;
      if (p >= 1) { set(from); return; }
      set(from + span * Math.sin(p * 6.2832) * (1 - 0.15 * p));
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
  }
  function touch() { touched = true; if (raf) cancelAnimationFrame(raf); }

  var down = null;
  view.addEventListener('pointerdown', function (e) {
    touch();
    load();
    down = { x: e.clientX, v: cur };
    view.setPointerCapture(e.pointerId);
    view.classList.add('is-held');
  });
  view.addEventListener('pointermove', function (e) {
    if (!down) return;
    set(down.v + (e.clientX - down.x) / (view.clientWidth || 600) * (count - 1) * 0.9);
  });
  function up() { down = null; view.classList.remove('is-held'); }
  view.addEventListener('pointerup', up);
  view.addEventListener('pointercancel', up);
  range.addEventListener('input', function () { touch(); load(); set(+range.value); });
  set(cur);

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '500px' });
    io.observe(root);
  } else { load(); }
})();
