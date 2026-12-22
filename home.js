/* Home, first screen. The buttons under the stage and the dock below it.
   With no tool on the arm the dock is about the base: pictures, connections, a few figures.
   With a tool on, it shows what the tool says (its card, word for word from toolif/tools.js), its shape as points,
   and what the robot sets and the tool reports.
   The stage (stage/stage.mjs) tells this script what is happening through 'xl-stage' events.
   Without WebGL the picture stays still and the buttons still show each tool's card and shape. */
(function () {
  'use strict';
  var TOOLS = window.XL_TOOLS || {}, LIVE = window.XLLive;
  var root = document.querySelector('[data-stage]'), dock = document.getElementById('dock');
  if (!root || !dock) return;
  var me = document.currentScript && document.currentScript.src || '';
  var ver = (me.match(/[?&]v=([\w.-]+)/) || [])[1];
  var picks = Array.prototype.slice.call(root.querySelectorAll('[data-pick]'));
  var cardEl = document.getElementById('dock-card'), factsEl = document.getElementById('dock-facts');
  var setEl = document.getElementById('dock-set'), repEl = document.getElementById('dock-rep');
  var canvas = document.getElementById('dock-view');
  var view = LIVE && canvas ? new LIVE.Viewer(canvas, { labels: false }) : null;
  var play = root.querySelector('[data-play]'), small = window.matchMedia('(max-width: 900px)').matches || !!(navigator.connection && navigator.connection.saveData);
  var stage = null, asleep = false, asked = null, points = null, cur = null, sim = null, steps = [], doneRow = null, raf = 0, last = 0, evenAt = 0;

  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function row(parent, name, value) {
    var r = el('div'), dd = value && value.nodeType ? el('dd') : el('dd', value);
    if (value && value.nodeType) dd.appendChild(value);
    r.appendChild(el('dt', name));
    r.appendChild(dd);
    parent.appendChild(r);
    return r;
  }
  /* which button is on: a tool, or the base when there is none. next: the one being changed to */
  function mark(key, next) {
    picks.forEach(function (b) {
      var k = b.getAttribute('data-pick'), on = k === (key || 'base');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('is-next', !on && next !== undefined && k === (next || 'base'));
      if (on) reveal(b);
    });
  }
  /* on a narrow screen the row of buttons scrolls sideways: keep the one that is on in sight. Only the row moves, never the page */
  function reveal(b) {
    var row = b.parentNode;
    if (!row || row.scrollWidth <= row.clientWidth + 2) return;
    var to = Math.max(0, row.scrollLeft + b.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - b.offsetWidth) / 2);
    if (Math.abs(to - row.scrollLeft) < 4) return;
    if (row.scrollTo) row.scrollTo({ left: to, behavior: 'smooth' }); else row.scrollLeft = to;
  }

  /* the points of all tools, fetched once and only when something shows them. Settles in any case: without them the card still stands */
  function shapes() {
    points = points || new Promise(function (done) {
      var s = el('script');
      s.src = '/toolif/shapes.js' + (ver ? '?v=' + ver : '');
      s.onload = s.onerror = done;
      document.head.appendChild(s);
    });
    return points;
  }

  /* ---------- the dock ---------- */
  function show(key, reveal) {
    var tool = TOOLS[key];
    if (!tool) return;
    cur = key;
    dock.setAttribute('data-state', 'tool');
    dock.classList.remove('is-waiting');
    if (evenAt !== dock.offsetWidth) even();
    fill(tool);
    if (view) shapes().then(function () { if (cur === key) { size(tool, true); view.set(tool, reveal); } });
    mark(key);
    if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
  }
  /* On a narrow screen the columns stand one below the other and every tool is of another length. The dock takes the length of the longest,
     so that the page below stands still while the tools change. On a wide one the style sheet sees to that */
  function even() {
    var most = 0;
    evenAt = dock.offsetWidth;
    dock.style.minHeight = '';
    if (!window.matchMedia('(max-width: 900px)').matches) return;
    picks.forEach(function (b) {
      var t = TOOLS[b.getAttribute('data-pick')];
      if (t) { fill(t); most = Math.max(most, dock.offsetHeight); }
    });
    dock.style.minHeight = most + 'px';
  }
  window.addEventListener('resize', function () { if (evenAt && evenAt !== dock.offsetWidth) { evenAt = 0; dock.style.minHeight = ''; } });
  /* card, figures and lists of one tool */
  function fill(tool) {
    cardEl.textContent = '';
    row(cardEl, 'what', tool.card.what);
    var ol = el('ol');
    steps = (tool.card.use.match(/[^.]+\./g) || [tool.card.use]).map(function (s) { var li = el('li', s.trim()); ol.appendChild(li); return li; });
    row(cardEl, 'use', ol);
    row(cardEl, 'avoid', tool.card.avoid).lastChild.className = 'is-quiet';
    doneRow = row(cardEl, 'done', tool.card.done);
    doneRow.lastChild.className = 'is-quiet';

    size(tool, !!window.XL_SHAPES);

    sim = { tool: tool, cmd: {}, time: {}, now: {}, set: {}, rep: [] };
    setEl.textContent = '';
    repEl.textContent = '';
    (tool.act || []).forEach(function (a) {
      sim.cmd[a.name] = 0; sim.time[a.name] = 0; sim.now[a.name] = 0;
      sim.set[a.name] = row(setEl, a.name, '');
    });
    (tool.obs || []).forEach(function (o) { sim.rep.push(row(repEl, o.name, '').lastChild); });
    paint(0);
  }
  /* number of points, outer size and mass. How many points there are is known when they have been fetched. A line may end after a dot, not inside a size */
  function size(tool, counted) {
    factsEl.textContent = (LIVE ? LIVE.facts(tool) : []).slice(counted ? 0 : 1, 3).map(function (r) { return r[1].replace(/ /g, '\u00a0'); }).join('\u00a0\u00b7 ');
  }
  function base() {
    cur = null; sim = null; steps = []; doneRow = null;
    dock.setAttribute('data-state', 'base');
    dock.classList.remove('is-waiting');
    if (view) view.set(null);
    mark(null);
  }
  function step(i) {
    steps.forEach(function (li, k) {
      li.classList.toggle('is-now', k === i);
      li.classList.toggle('is-past', i >= 0 ? k < i : li.classList.contains('is-past') || li.classList.contains('is-now'));
    });
  }
  function fresh() {
    steps.forEach(function (li) { li.classList.remove('is-now', 'is-past'); });
    if (doneRow) doneRow.classList.remove('is-done');
  }
  function act(name, value) {
    if (!sim || !(name in sim.cmd)) return;
    sim.cmd[name] = value;
    if (!value) sim.time[name] = 0;
    var r = sim.set[name];
    r.classList.remove('is-new');
    void r.offsetWidth;
    r.classList.add('is-new');
    paint(0);
  }
  /* controls and readings, from the same rules as the panel on the ToolIF page */
  function paint(dt) {
    if (!sim) return;
    var t = sim.tool, level = 0;
    (t.act || []).forEach(function (a) {
      var v = sim.cmd[a.name], dd = sim.set[a.name].lastChild, text;
      if (a.kind === 'level') {
        sim.now[a.name] += (v - sim.now[a.name]) * Math.min(1, dt * 2.4);
        if (Math.abs(v - sim.now[a.name]) < 0.4) sim.now[a.name] = v;
        level = Math.max(level, sim.now[a.name] / ((a.max || 100) - (a.min || 0) || 1));
        text = v + (a.unit ? ' ' + a.unit : '');
      } else {
        if (v) level = 1;
        text = (a.labels || ['off', 'on'])[v ? 1 : 0];
      }
      if (v) sim.time[a.name] += dt;
      if (dd.textContent !== text) dd.textContent = text;
      dd.classList.toggle('is-on', !!v);
    });
    (t.obs || []).forEach(function (o, i) {
      var text = '';
      if (o.kind === 'state') text = (o.labels || ['off', 'on'])[sim.cmd[o.of] ? 1 : 0];
      else if (o.kind === 'timer') text = sim.time[o.of].toFixed(1) + ' ' + (o.unit || 's');
      else if (o.kind === 'follow') text = Math.round(sim.now[o.of]) + (o.unit ? ' ' + o.unit : '');
      else if (o.kind === 'fixed') text = Number(o.value).toFixed(o.digits || 0) + (o.unit ? ' ' + o.unit : '');
      if (sim.rep[i].textContent !== text) sim.rep[i].textContent = text;
    });
    if (view) view.act = level;
  }
  function tick(now) {
    raf = 0;
    if (!sim) return;
    var dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    last = now;
    paint(dt);
    raf = requestAnimationFrame(tick);
  }

  /* ---------- the buttons ---------- */
  picks.forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-pick');
      if (asleep) wake(key);
      else if (stage) { if (key === 'base') stage.showBase(); else stage.pick(key); }
      else {          /* the scene is not there, or not yet: the dock answers by itself */
        asked = cur === key ? 'base' : key;
        if (asked === 'base') base(); else show(key, true);
      }
    });
  });

  /* ---------- a picture of the base, enlarged ---------- */
  var zoom = document.getElementById('zoom');
  if (zoom && zoom.showModal) {
    var big = zoom.querySelector('img');
    Array.prototype.forEach.call(dock.querySelectorAll('[data-zoom]'), function (b) {
      b.addEventListener('click', function () {
        var small = b.querySelector('img');
        big.src = b.getAttribute('data-zoom');
        big.alt = small ? small.alt : '';
        zoom.showModal();
      });
    });
    zoom.addEventListener('click', function (e) { if (e.target === zoom || e.target === big) zoom.close(); });
  }

  /* ---------- what the stage reports ---------- */
  document.addEventListener('xl-stage', function (e) {
    var d = e.detail || {};
    if (d.type === 'target') { mark(cur, d.tool); if (d.tool) root.classList.remove('is-close'); if (d.tool && cur && d.tool !== cur) dock.classList.add('is-waiting'); }
    else if (d.type === 'attached') show(d.tool, true);
    else if (d.type === 'working') fresh();
    else if (d.type === 'step') step(d.index);
    else if (d.type === 'act') act(d.name, d.value);
    else if (d.type === 'done') { step(steps.length); if (doneRow) doneRow.classList.add('is-done'); }
    else if (d.type === 'base') { base(); root.classList.toggle('is-close', !!d.inspect); }
    else if (d.type === 'lost') { stage = null; base(); }
    else if (d.type === 'hover') picks.forEach(function (b) { b.classList.toggle('is-hot', b.getAttribute('data-pick') === d.tool); });
  });

  /* ---------- start the stage, if this browser can draw it ---------- */
  function can3d() {
    try { var c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch (err) { return false; }
  }
  function begin() {
    if (!can3d()) return Promise.reject(new Error('no WebGL 2'));
    return Promise.all([import('/stage/stage.mjs' + (ver ? '?v=' + ver : '')), shapes()]).then(function (m) { stage = m[0].start(root); });
  }
  function failed(err) {
    stage = null;
    if (window.console && err) console.warn('Stage not started:', err.message);
  }
  /* what was picked while the scene was loading is done now. The dock shows that tool already and goes on showing it */
  function start() {
    begin().then(function () {
      if (asked === 'base') stage.showBase();
      else if (asked) { stage.pick(asked); show(asked); }
    }, failed);
  }
  /* On a phone the still picture stands until somebody touches it or picks a tool: the scene and its points weigh a megabyte.
     What was asked for meanwhile is done as soon as the scene is there; if it cannot be drawn, the dock shows the tool. */
  function wake(key) {
    var first = !asked;
    asked = key;
    mark(null, key);
    if (!first) return;
    play.setAttribute('aria-busy', 'true');
    begin().then(function () {
      if (asked === 'touch') stage.pick('iron', false); else if (asked === 'base') stage.showBase(); else stage.pick(asked);
    }, function (err) {
      failed(err);
      if (asked !== 'base') show(asked === 'touch' ? 'iron' : asked, true);
    }).then(function () {
      asleep = false;
      if (document.activeElement === play) picks[0].focus({ preventScroll: true });          /* the button goes, the focus stays in the row beside it */
      play.hidden = true;
    });
  }
  if (small && play && window.WebGL2RenderingContext) {
    asleep = true;
    play.hidden = false;
    play.addEventListener('click', function () { wake('touch'); });
    /* a tap or a sideways drag; a finger that scrolls the page ends in pointercancel and loads nothing */
    root.querySelector('canvas').addEventListener('pointerup', function () { if (asleep) wake('touch'); });
  } else if (document.prerendering) document.addEventListener('prerenderingchange', start, { once: true });          /* a page the browser has loaded ahead of a click stays still until somebody looks at it */
  else start();
})();
