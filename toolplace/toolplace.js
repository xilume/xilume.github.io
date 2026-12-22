/* ToolPlace: the two views of a tool, search, the payload check and the request list.
   Every page works without this file; it only adds what needs a script. */
(function () {
  'use strict';
  var d = document, zh = /^zh/i.test(d.documentElement.lang || '');
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function read(store, key) { try { return window[store].getItem(key); } catch (e) { return null; } }
  function write(store, key, v) { try { if (v) window[store].setItem(key, v); else window[store].removeItem(key); } catch (e) { /* private mode: the page still works */ } }

  /* ---------- request list: which tools this visitor picked. Kept on their own device only ---------- */
  function list() { return (read('localStorage', 'xl-request') || '').split(',').filter(Boolean); }
  function count() {
    var n = list().length;
    $$('[data-count]').forEach(function (b) { b.textContent = n; b.hidden = !n; });
  }
  function set(keys) { write('localStorage', 'xl-request', keys.filter(function (k, i) { return k && keys.indexOf(k) === i; }).join(',')); count(); }
  window.XLRequest = { list: list, set: set };
  $$('[data-take]').forEach(function (a) { a.addEventListener('click', function () { set(list().concat(a.getAttribute('data-take'))); }); });
  count();
  window.addEventListener('pageshow', count);

  /* ---------- a tool in two views ---------- */
  var twins = $$('.twin');
  function load(t) { var b = $('.twin__b[data-src]', t); if (b) { b.src = b.getAttribute('data-src'); b.removeAttribute('data-src'); } return $('.twin__b', t); }
  function moving(t) { t.classList.add('is-moving'); clearTimeout(t.xl); t.xl = setTimeout(function () { t.classList.remove('is-moving'); }, 980); }
  twins.forEach(function (t) {
    var host = t.closest('.ht, .wc');
    if (!host) return;
    ['pointerenter', 'pointerleave', 'focus', 'blur'].forEach(function (n) { host.addEventListener(n, function (e) { if (e.pointerType === 'touch') return; load(t); moving(t); }); });
  });
  /* the first screen shows it once by itself: a line passes over the tools from left to right, and back */
  var first = $$('.ht .twin'), wide = window.matchMedia && matchMedia('(min-width: 701px)').matches;
  function intro() {
    if (!first.length || reduce) return;
    first.sort(function (a, b) { return a.getBoundingClientRect().left - b.getBoundingClientRect().left; });
    Promise.all(first.map(function (t) { var b = load(t); return b && b.decode ? b.decode().catch(function () {}) : null; })).then(function () {
      first.forEach(function (t, i) {
        setTimeout(function () { t.classList.add('is-robot'); moving(t); }, 500 + i * 170);
        setTimeout(function () { t.classList.remove('is-robot'); moving(t); }, 2700 + i * 170);
      });
    });
  }
  var later = window.requestIdleCallback || function (f) { setTimeout(f, 300); };
  window.addEventListener('load', function () { later(function () { intro(); if (wide) twins.forEach(load); }); });

  /* ---------- the wall: product or robot view, search, arm ---------- */
  var wall = $('[data-wall]');
  if (wall) {
    var cards = $$('[data-words]', wall), briefs = $$('.rail [data-words]'), q = $('[data-q]'), jobs = $$('[data-job]'), out = $('[data-found]'), none = $('[data-none]');
    var said = out ? out.textContent : '';
    $$('[data-see]').forEach(function (b) {
      b.addEventListener('click', function () {
        var robot = b.getAttribute('data-see') === 'robot';
        $$('[data-see]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        $$('.twin', wall).forEach(function (t, i) { load(t); setTimeout(function () { t.classList.toggle('is-robot', robot); moving(t); }, reduce ? 0 : i * 70); });
      });
    });
    var find = function (text) {
      var terms = text.toLowerCase().replace(/[，。、,.?？!！]/g, ' ').split(/\s+/).filter(Boolean);
      /* a Chinese sentence has no spaces: a card matches when one of its words is in the sentence, or the other way round */
      var hit = function (el) {
        if (!terms.length) return true;
        var words = el.getAttribute('data-words').split('|');
        return terms.every(function (t) {
          if (STOP.indexOf(t) >= 0) return true;
          return words.some(function (w) { return w.indexOf(t) >= 0 || (w.length > 1 && /[\u4e00-\u9fff]/.test(w) && t.indexOf(w) >= 0) || (w.length > 3 && t.length > w.length && t.indexOf(w) === 0); });
        }) && terms.some(function (t) { return STOP.indexOf(t) < 0; });
      };
      var n = 0, m = 0;
      cards.forEach(function (c) { var on = hit(c); c.hidden = !on; if (on) n++; });
      briefs.forEach(function (c) { var on = hit(c); c.classList.toggle('is-off', !on); if (on) m++; });
      wall.classList.toggle('is-few', terms.length > 0 && n < 4);
      if (none) none.hidden = n > 0;
      if (none && !n) {
        $('[data-none-title]', none).textContent = zh ? '还没有能做「' + text.trim() + '」的工具' : 'No tool for \u201c' + text.trim() + '\u201d yet';
        var b = $('[data-none-brief]', none); if (b) b.hidden = !m;
        write('sessionStorage', 'xl-job', text.trim());
      }
      if (out) out.textContent = !terms.length ? said : zh ? n + ' 把工具，' + m + ' 个公开征集' : n + (n === 1 ? ' tool, ' : ' tools, ') + m + (m === 1 ? ' open brief' : ' open briefs');
    };
    var STOP = ['a', 'an', 'the', 'to', 'of', 'and', 'or', 'with', 'for', 'in', 'on', 'my', 'some', 'it', 'i', 'want', 'need', 'robot', 'arm', 'tool', 'tools'];
    var typed = 0;
    if (q) {
      q.addEventListener('input', function () { clearTimeout(typed); typed = setTimeout(function () { find(q.value); jobs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-job') === q.value)); }); }, 90); });
      q.form && q.form.addEventListener('submit', function (e) { e.preventDefault(); find(q.value); });
    }
    jobs.forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-pressed') !== 'true';
        jobs.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b && on)); });
        q.value = on ? b.getAttribute('data-job') : '';
        find(q.value);
      });
    });
    /* coming back from a tool page: the browser may have kept the words, so the wall has to follow */
    window.addEventListener('pageshow', function () { if (q && q.value) find(q.value); });
  }

  /* ---------- the visitor's arm: how much of its payload each tool uses ---------- */
  var arms = $$('[data-arm]');
  function kg(n) { return (Math.round(n * 100) / 100).toString(); }
  function weigh(pay) {
    $$('.load[data-mass]').forEach(function (l) {
      var mass = +l.getAttribute('data-mass'), bar = $('i', l), text = $('span', l);
      l.hidden = !pay;
      if (!pay) return;
      bar.style.setProperty('--v', Math.min(100, mass / pay * 100) + '%');
      l.classList.toggle('is-over', mass > pay);
      text.textContent = zh ? kg(mass) + ' kg / ' + kg(pay) + ' kg 负载' : kg(mass) + ' kg of ' + kg(pay) + ' kg payload';
    });
    $$('[data-noarm]').forEach(function (n) { n.hidden = !!pay; });
    $$('[data-witharm]').forEach(function (n) { n.hidden = !pay; });
  }
  if (arms.length) {
    var saved = read('localStorage', 'xl-arm');
    var apply = function (id) {
      var pay = 0;
      arms.forEach(function (s) {
        var o = $$('option', s).filter(function (x) { return x.value === id; })[0];
        s.value = o ? id : '';
        if (o) pay = +o.getAttribute('data-kg') || 0;
      });
      weigh(pay);
    };
    arms.forEach(function (s) { s.addEventListener('change', function () { write('localStorage', 'xl-arm', s.value); apply(s.value); }); });
    apply(saved || '');
  }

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
