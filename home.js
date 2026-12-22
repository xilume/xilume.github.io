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
  var stage = null, cur = null, sim = null, steps = [], doneRow = null, raf = 0, last = 0;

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

  /* ---------- the dock ---------- */
  function show(key, reveal) {
    var tool = TOOLS[key];
    if (!tool) return;
    cur = key;
    dock.setAttribute('data-state', 'tool');
    dock.classList.remove('is-waiting');
    cardEl.textContent = '';
    row(cardEl, 'what', tool.card.what);
    var ol = el('ol');
    steps = (tool.card.use.match(/[^.]+\./g) || [tool.card.use]).map(function (s) { var li = el('li', s.trim()); ol.appendChild(li); return li; });
    row(cardEl, 'use', ol);
    row(cardEl, 'avoid', tool.card.avoid).lastChild.className = 'is-quiet';
    doneRow = row(cardEl, 'done', tool.card.done);
    doneRow.lastChild.className = 'is-quiet';

    if (view) view.set(tool, reveal);
    var f = LIVE ? LIVE.facts(tool) : [];
    factsEl.textContent = f.slice(0, 3).map(function (r) { return r[1]; }).join(' \u00b7 ');

    sim = { tool: tool, cmd: {}, time: {}, now: {}, set: {}, rep: [] };
    setEl.textContent = '';
    repEl.textContent = '';
    (tool.act || []).forEach(function (a) {
      sim.cmd[a.name] = 0; sim.time[a.name] = 0; sim.now[a.name] = 0;
      sim.set[a.name] = row(setEl, a.name, '');
    });
    (tool.obs || []).forEach(function (o) { sim.rep.push(row(repEl, o.name, '').lastChild); });
    paint(0);
    mark(key);
    if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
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
      if (key === 'base') { if (stage) stage.showBase(); else base(); return; }
      if (stage) stage.pick(key);
      else if (cur === key) base(); else show(key, true);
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
    if (!can3d()) return;
    import('/stage/stage.mjs' + (ver ? '?v=' + ver : '')).then(function (m) { stage = m.start(root); }).catch(function (err) {
      stage = null;
      if (window.console) console.warn('Stage not started:', err && err.message);
    });
  }
  /* a page the browser has loaded ahead of a click stays still until somebody looks at it */
  if (document.prerendering) document.addEventListener('prerenderingchange', begin, { once: true });
  else begin();
})();
