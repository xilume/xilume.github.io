/* ToolIF page. One tool is chosen for the whole page: the card, the picture beside it, the four frames and the drawing further
   down follow it, and it stays in the address as ?tool=<slug>. What the tools say comes from tools.js, word for word.
   The controls in the third frame and those beside the drawing run one tool together: viewer.js, sim. */
(function () {
  'use strict';
  var d = document, main = d.querySelector('.tif-page'), TOOLS = window.XL_TOOLS, LIVE = window.XLLive;
  if (!main || !TOOLS || !LIVE) return;
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  var ver = ((d.currentScript && d.currentScript.src || '').match(/\?v=[\w.-]+/) || [''])[0];
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)', PIC = '/images/toolplace/';
  var lists = $$('[role="tablist"]', main), about = {}, first = main.getAttribute('data-tool'), cur = first;
  $$('[data-slug]', main).forEach(function (b) { about[b.getAttribute('data-tool')] = { slug: b.getAttribute('data-slug'), points: +b.getAttribute('data-points'), name: b.textContent }; });
  function bytes(tool) { return Object.keys(tool.card).reduce(function (n, k) { return n + new TextEncoder().encode(tool.card[k]).length; }, 0); }
  function put(el, text) { if (el.textContent !== text) el.textContent = text; }

  /* ---------- the address ---------- */
  function asked() {
    var want = new URLSearchParams(location.search).get('tool');
    return Object.keys(about).filter(function (k) { return about[k].slug === want; })[0] || first;
  }
  function address() {
    var p = new URLSearchParams(location.search), s;
    if (cur === first) p.delete('tool'); else p.set('tool', about[cur].slug);
    s = p.toString();
    try { history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) { return; }
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));          /* site.js renews the links to the other language */
  }
  addEventListener('popstate', function () { if (asked() !== cur) pick(asked()); });

  /* ---------- the tabs, here and above the drawing ---------- */
  function mark(moves) {
    lists.forEach(function (list) {
      $$('[role="tab"]', list).forEach(function (b) {
        var on = b.getAttribute('data-tool') === cur;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
        if (!on) return;
        $('#' + b.getAttribute('aria-controls')).setAttribute('aria-labelledby', b.id);
        /* a narrow strip scrolls sideways: only the strip moves, never the page */
        var to = list.scrollLeft + b.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - b.offsetWidth) / 2;
        if (list.scrollWidth > list.clientWidth + 2) list.scrollTo({ left: Math.max(0, to), behavior: moves && !reduce ? 'smooth' : 'auto' });
      });
    });
  }
  lists.forEach(function (list) {
    var tabs = $$('[role="tab"]', list);
    list.addEventListener('click', function (e) { var b = e.target.closest('[role="tab"]'); if (b) pick(b.getAttribute('data-tool')); });
    list.addEventListener('keydown', function (e) {
      var i = tabs.indexOf(e.target), n = tabs.length, to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
      if (i < 0 || to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      to = tabs[(to + n) % n];
      to.focus({ preventScroll: true });
      pick(to.getAttribute('data-tool'));
    });
  });
  /* the other pictures are fetched when someone is about to ask for them */
  ['pointerenter', 'focusin', 'touchstart'].forEach(function (type) {
    lists[0].addEventListener(type, function () { Object.keys(about).forEach(function (k) { new Image().src = PIC + k + '-night.webp'; }); }, { once: true, passive: true });
  });

  /* ---------- first screen ---------- */
  var card = $('.tif__card .card'), foot = $('.tif__foot'), lines = $$('[data-line]', card), page = $('[data-toolpage]'), arm = $('.tif__arm'), held = $('.tif__tool', arm), line = $('.tif__line', arm), turn = 0;
  function write(key) { lines.forEach(function (n) { put(n, TOOLS[key].card[n.getAttribute('data-line')]); }); }
  function read(moves) {
    var n = bytes(TOOLS[cur]);
    if (moves) card.classList.add('is-set');
    write(cur);
    if (moves) {          /* printed again, line by line */
      void card.offsetWidth;
      card.classList.add('is-next');
      card.classList.remove('is-set');
    }
    put($('[data-bytes]', foot), String(n));
    foot.style.setProperty('--v', (n / 512).toFixed(3));
    page.href = page.getAttribute('href').replace(/[^/]+\/$/, about[cur].slug + '/');
  }
  /* the card keeps the height of the longest one, so nothing below it jumps */
  var width = 0;
  function level() {
    if (width === card.clientWidth) return;
    width = card.clientWidth;
    card.style.minHeight = '';
    var top = 0;
    Object.keys(about).forEach(function (k) { write(k); top = Math.max(top, card.offsetHeight); });
    write(cur);
    card.style.minHeight = top + 'px';
  }
  function hang(was, moves) {
    var alt = held.getAttribute('data-alt').replace('{tool}', about[cur].name), src = PIC + cur + '-night.webp', mine = ++turn, box = arm.getBoundingClientRect();
    if (!moves || reduce || !held.animate || box.bottom < 0 || box.top > innerHeight) { held.src = src; held.alt = alt; return; }
    var old = held.cloneNode();
    old.alt = '';
    old.style.setProperty('--side', was === 'iron' ? 130 : 44);
    old.style.animation = 'none';
    arm.insertBefore(old, held);
    old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(36px)' }], { duration: 190, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' }).onfinish = function () { old.remove(); };
    held.src = src;
    held.alt = alt;
    held.style.visibility = 'hidden';
    (held.decode ? held.decode() : Promise.resolve()).catch(function () {}).then(function () {
      if (mine !== turn) return;
      held.style.visibility = '';
      held.animate([{ opacity: 0, transform: 'translateY(44px)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 110, easing: EASE, fill: 'backwards' });
    });
    line.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: 460, easing: 'ease-out' });
  }

  /* ---------- one tool runs in both panels. The clock stands still when nothing runs or nobody looks ---------- */
  var steps = $('[data-steps]'), items = $$(':scope > li', steps), build = $('[data-build]', steps), sent = $('[data-sent]', steps), back = $('[data-back]', steps), size = $('[data-bytes]', steps), dots = $('[data-points]', steps);
  var live = $('[data-live]'), rows = $('.live__read', live), pan = $('.live__panel', live), still = $('.live__still', live), canvas = $('canvas', live), start = $('.live__start', live);
  var sim = null, given = {}, made = null, beside = null, view = null, seen = { steps: false, live: false }, raf = 0, last = 0;
  function order(a, v) { given[a.name] = v; put(sent, a.name + ' ' + (a.kind === 'level' ? v + ' ' + a.unit : a.labels[v])); }
  function show() {
    var obs = TOOLS[cur].obs, o = obs.filter(function (x) { return x.kind === 'follow'; })[0] || obs.filter(function (x) { return x.kind === 'timer'; })[0];
    if (made) made.tick(0);
    if (beside) beside.tick(0);
    items[3].style.setProperty('--level', Math.min(1, sim.level * 1.7).toFixed(3));          /* a tool at 60 % is plainly at work */
    put(back, o.name + ' ' + sim.text(o, true));
    if (view && view.act !== sim.level) { view.act = sim.level; view.kick(); }
  }
  function tick(now) {
    raf = 0;
    sim.step(Math.min(0.05, (now - (last || now)) / 1000));
    last = now;
    show();
    if (sim.busy() && (seen.steps || seen.live)) raf = requestAnimationFrame(tick);
  }
  function kick() { show(); if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
  function changed() {          /* someone took over */
    stop();
    TOOLS[cur].act.forEach(function (a) { if (sim.cmd[a.name] !== given[a.name]) order(a, sim.cmd[a.name]); });
    kick();
  }

  /* ---------- the four frames ----------
     They wait until they have been in view for a moment, then tell the sequence once: in, described, built, running. */
  var timers = [];
  function stop() { timers.forEach(clearTimeout); timers = []; }
  function after(ms, f) { timers.push(setTimeout(f, ms)); }
  /* what the card says to set: "Set speed to 60" */
  function orders(t) {
    var out = [];
    t.card.use.replace(/\bset (\w+) to (\w+)/gi, function (all, name, value) {
      t.act.forEach(function (a) { if (a.name === name) out.push([a, a.kind === 'level' ? +value : a.labels.indexOf(value)]); });
    });
    return out;
  }
  function frames() {
    var t = TOOLS[cur];
    stop();
    sim = LIVE.sim(t);
    t.act.slice().reverse().forEach(function (a) { order(a, 0); });
    $$('[data-pic]', steps).forEach(function (n) { n.src = PIC + n.getAttribute('data-pic').replace('*', cur) + '.webp'; });
    put(size, String(bytes(t)));
    put(dots, LIVE.num(about[cur].points));
    made = LIVE.panel(build, t, { sim: sim, head: 'h4', onchange: changed });
    if (reduce) { orders(t).forEach(function (o) { sim.set(o[0].name, o[1]); order(o[0], o[1]); }); sim.step(4.2); }
    else steps.classList.remove('is-attached');
    show();
    if (seen.steps) wait();
  }
  function wait() { if (!reduce && !timers.length && !steps.classList.contains('is-attached')) after(350, play); }
  function play() {
    var t = TOOLS[cur], n = bytes(t), p = about[cur].points, at = [0, 620, 1500, 2300];
    timers = [];
    items.forEach(function (li, i) { if (i) li.animate([{ opacity: 1 }, { opacity: 0.4, offset: 160 / (at[i] + 260) }, { opacity: 0.4, offset: at[i] / (at[i] + 260) }, { opacity: 1 }], { duration: at[i] + 260 }); });
    /* 1 */
    steps.classList.add('is-attached');
    $('.tif-near__tool img', steps).animate([{ transform: 'none' }, { transform: 'translateY(-10.26%)' }], { duration: 460, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' });
    $('.tif-near__rim', steps).animate([{ opacity: 0 }, { opacity: 1, offset: 0.36 }, { opacity: 1 }], { duration: 460 });          /* in front before the lugs get there */
    /* 2 */
    after(at[1], function () {
      $('.tif-rig__points', steps).animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 760, easing: 'cubic-bezier(0.3, 0, 0.5, 1)' });
      var t0 = performance.now();
      (function count(now) {
        if (TOOLS[cur] !== t) return;
        var u = Math.min(1, Math.max(0, (now - t0) / 760));
        put(size, String(Math.round(n * u)));
        put(dots, LIVE.num(Math.round(p * u)));
        if (u < 1) requestAnimationFrame(count);
      })(t0);
    });
    /* 3 */
    after(at[2], function () {
      $$('h4, .ctl, .obs > div', build).forEach(function (el, i) { el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: i * 80, easing: EASE, fill: 'backwards' }); });
    });
    /* 4: the host does what the card says */
    orders(t).forEach(function (o, i) { after(at[3] + i * 800, function () { sim.set(o[0].name, o[1]); order(o[0], o[1]); kick(); }); });
  }

  /* ---------- the drawing. The points are the largest file of the page: fetched when the drawing comes near, on a phone when it is touched ---------- */
  var small = matchMedia('(max-width: 700px)').matches || !!(navigator.connection && navigator.connection.saveData), fetched = false, label = $('span', start);
  function drawing(moves) {
    var t = TOOLS[cur], box = live.getBoundingClientRect();
    LIVE.readout(rows, t, about[cur].points);
    beside = LIVE.panel(pan, t, { sim: sim, onchange: changed });
    still.src = PIC + cur + '-points-night.webp';
    if (view) view.set(t, moves && box.bottom > 0 && box.top < innerHeight);
  }
  function load() {
    if (fetched) return;
    fetched = true;
    label.textContent = start.getAttribute('data-wait');
    var s = d.createElement('script');
    s.src = '/toolif/shapes.js' + ver;
    s.onload = function () {
      var here = d.activeElement === start;
      live.classList.remove('is-still');
      live.classList.add('is-live');
      view = new LIVE.Viewer(canvas, { calm: true });
      view.set(TOOLS[cur], true);
      if (here) canvas.focus({ preventScroll: true });
      show();
    };
    s.onerror = function () { fetched = false; s.remove(); label.textContent = start.getAttribute('data-again'); live.classList.add('is-still'); };
    d.head.appendChild(s);
  }
  if (small) live.classList.add('is-still');
  start.addEventListener('click', load);
  start.addEventListener('pointerup', load);          /* a sideways drag ends without a click */

  function pick(key, quiet) {
    var was = cur;
    if (!about[key] || (key === cur && !quiet)) return;
    cur = key;
    main.setAttribute('data-tool', key);
    mark(!quiet);
    read(!quiet);
    if (!quiet || key !== first) hang(was, !quiet);
    frames();
    drawing(!quiet);
    if (!quiet) address();
  }
  pick(asked(), true);
  level();
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { width = 0; level(); });
  addEventListener('resize', level);

  if (!window.IntersectionObserver) { load(); return; }
  new IntersectionObserver(function (e) {
    e = e[e.length - 1];
    seen.steps = e.isIntersecting && (e.intersectionRatio > 0.5 || e.intersectionRect.height > innerHeight * 0.5);
    if (seen.steps) { wait(); kick(); } else if (!steps.classList.contains('is-attached')) stop();
  }, { threshold: [0, 0.25, 0.5, 0.75] }).observe(steps);
  new IntersectionObserver(function (e) { seen.live = e[e.length - 1].isIntersecting; if (seen.live) kick(); }).observe(live);
  if (!small) new IntersectionObserver(function (e, io) { if (e[e.length - 1].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '700px 0px' }).observe(live);

  /* ---------- the call to the work light goes out once, when half of it is in view ---------- */
  var call = $('.tif-call__box');
  if (!reduce) new IntersectionObserver(function (e, io) {
    e = e[e.length - 1];
    if (!e.isIntersecting) return;
    call.classList.add('is-wait');
    if (e.intersectionRatio < 0.5 && e.intersectionRect.height < innerHeight * 0.5) return;
    io.disconnect();
    void call.offsetWidth;
    call.classList.remove('is-wait');
  }, { threshold: [0, 0.25, 0.5, 0.75] }).observe(call);
})();
