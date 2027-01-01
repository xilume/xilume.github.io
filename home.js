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

/* Home, the part about ToolPlace.
   "Which robot arm do you have?" finds arms while somebody types, as the band above the products of the shop does: the list of arms
   (/toolplace/arms/list.json) and the search (/toolplace/find.js) are fetched when somebody goes to the field, never before.
   An arm leads to step 2, /toolplace/base/?arm=ID, where the order takes it. The arrow keys choose a line and Enter takes it;
   Enter with no line chosen searches the library, as in the shop.
   Without this script, and until the list is there, the field is a plain search that leads to the library with ?q=.
   "Add to cart" on a product card: with arm and base chosen the tool goes into the order and the shop opens with its cart;
   otherwise the visitor goes where the order starts, and the tool waits there (XLOrder in site.js keeps it). */
(function () {
  'use strict';
  var form = document.querySelector('[data-armfind]');
  var zh = /^zh/i.test(document.documentElement.lang), shop = (zh ? '/zh-cn' : '') + '/toolplace/';

  /* ---------- "Add to cart" ---------- */
  document.addEventListener('click', function (e) {
    var add = e.target.closest ? e.target.closest('.home-shop [data-buy] [data-add]') : null, buy = add && add.closest('[data-buy]'), words = buy && buy.closest('[data-added]'), answer;
    if (!buy || !window.XLOrder || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    try { answer = window.XLOrder.add({ slug: buy.getAttribute('data-buy'), level: buy.getAttribute('data-level'), status: buy.getAttribute('data-status'), en: buy.getAttribute('data-en'), zh: buy.getAttribute('data-zh') }); } catch (err) { return; }
    if (answer === 'in') {
      /* the shop says what happened when it opens: the same place toolplace.js uses for a message that a new page cut short */
      try { if (words && window.XLOrder.kept()) window.sessionStorage.setItem('tp-say', JSON.stringify([Date.now(), words.getAttribute('data-added').split('{name}').join(buy.getAttribute(zh ? 'data-zh' : 'data-en'))])); } catch (err) { /* then the cart alone shows it */ }
      e.preventDefault();
      window.location.href = shop + '#cart';
    } else if (answer === 'base' || answer === 'none') {          /* an arm is chosen: the base page says what comes next, or why there is no base yet */
      e.preventDefault();
      window.location.href = shop + 'base/';
    }          /* 'arm': the link itself leads to the library, which names the tool that waits */
  });

  /* ---------- the finder ---------- */
  var input = form && form.querySelector('input'), list = form && form.querySelector('[role="listbox"]');
  if (!input || !list || !window.fetch || !window.Promise) return;
  var KINDS = { cobot: 'Cobot|协作机械臂', industrial: 'Industrial robot|工业机器人', scara: 'SCARA', desktop: 'Desktop arm|桌面机械臂', dual: 'Dual-arm robot|双臂机器人', palletizer: 'Palletizer|码垛机器人', delta: 'Delta robot|并联机器人' };
  var STATUS = { y: ['full', 'data-yes'], p: ['half', 'data-plate'], a: ['half', 'data-ask'], n: ['not', 'data-no'] };
  var MOST = 8;
  var base = form.getAttribute('data-armfind'), library = form.getAttribute('action');
  var me = (document.querySelector('script[src*="/home.js"]') || {}).src || '', ver = (me.match(/[?&]v=([\w.-]+)/) || [])[1];
  var wanted = null, arms = null, index = null, lines = [], sel = -1, typing = false, telling = 0;
  var say = document.createElement('p');
  say.className = 'visually-hidden';
  say.setAttribute('role', 'status');
  form.appendChild(say);

  function text(key, values) {
    var t = form.getAttribute(key) || '';
    Object.keys(values || {}).forEach(function (k) { t = t.split('{' + k + '}').join(values[k]); });
    return t;
  }
  function el(tag, words, cls) {
    var n = document.createElement(tag);
    if (words != null) n.textContent = words;
    if (cls) n.className = cls;
    return n;
  }
  /* list.json and find.js, once, when somebody goes to the field. If one of them does not arrive the field stays a plain search */
  function fetchAll() {
    wanted = wanted || Promise.all([
      window.fetch(shop.replace(/^\/zh-cn/, '') + 'arms/list.json').then(function (r) { if (!r.ok) throw new Error('list.json ' + r.status); return r.json(); }),
      window.XLFind ? null : new Promise(function (done, fail) {
        var s = document.createElement('script');
        s.src = '/toolplace/find.js' + (ver ? '?v=' + ver : '');
        s.onload = done;
        s.onerror = function () { fail(new Error('find.js')); };
        document.head.appendChild(s);
      })
    ]).then(function (got) {
      var data = got[0], at = {}, rows;
      if (!data || !Array.isArray(data.arms) || !Array.isArray(data.columns) || !window.XLFind) throw new Error('list.json');
      data.columns.forEach(function (name, i) { at[name] = i; });
      arms = {};
      rows = data.arms.map(function (r) {
        var maker = (data.makers || [])[r[at.maker]] || [], kind = (data.kinds || [])[r[at.kind]] || '';
        var a = { id: r[at.id], maker: maker[0] || '', makerZh: maker[1] || '', model: r[at.model], kg: r[at.kg] || 0, mm: r[at.mm] || 0, basalt: r[at.basalt] };
        arms[a.id] = a;
        return {
          key: a.id, model: a.model, makers: [a.maker, a.makerZh, a.maker === 'Universal Robots' ? 'UR' : ''].filter(Boolean), also: String(r[at.also] || '').split('|').filter(Boolean),
          words: [KINDS[kind], r[at.series], a.kg && a.kg + ' kg', a.mm && a.mm + ' mm', r[at.axes] && r[at.axes] + ' axes', r[at.axes] && r[at.axes] + '轴'].filter(Boolean).join('|')
        };
      });
      return new Promise(function (go) { setTimeout(function () { go(rows); }, 250); });          /* not while the finger is still on the field: building the index takes a slow phone a quarter of a second */
    }).then(function (ready) {
      index = window.XLFind.arms(ready);
      later(learn);
      input.setAttribute('role', 'combobox');
      input.setAttribute('aria-autocomplete', 'list');
      input.setAttribute('aria-controls', list.id);
      input.setAttribute('aria-expanded', 'false');
      if (document.activeElement === input) draw();
    }).catch(function (err) {
      index = null;
      if (window.console) console.warn('Arm finder not started:', err.message);
    });
    return wanted;
  }

  /* what the corrections of a misspelt model need is worked out in small parts while nothing else happens: otherwise the first typing error waits for it */
  function later(work) { if (window.requestIdleCallback) window.requestIdleCallback(work, { timeout: 600 }); else setTimeout(work, 60); }
  function learn(left) { if (index && index.learn && !index.learn(left && left.timeRemaining ? Math.min(12, Math.max(3, left.timeRemaining())) : 6)) later(learn); }

  /* the number of arms, or that there is none, for a screen reader: when the typing pauses, not after every letter */
  function tell(words) { clearTimeout(telling); telling = setTimeout(function () { if (say.textContent !== words) say.textContent = words; }, 500); }

  function shut() {
    tell('');
    list.hidden = true;
    lines = [];
    sel = -1;
    if (index) input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function mark() {
    lines.forEach(function (li, i) { li.setAttribute('aria-selected', i === sel ? 'true' : 'false'); });
    if (sel >= 0) { input.setAttribute('aria-activedescendant', lines[sel].id); if (lines[sel].scrollIntoView) lines[sel].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  function line(href, cls) {
    var li = el('li', null, cls), a = el('a');
    li.id = 'home-arm-' + lines.length;
    li.setAttribute('role', 'option');
    a.href = href;
    a.tabIndex = -1;          /* the field keeps the focus; the arrow keys move through the lines */
    li.appendChild(a);
    list.appendChild(li);
    lines.push(li);
    return a;
  }
  function draw() {
    var q = input.value.trim().slice(0, 80), hits, near = '', to = library + '?q=' + encodeURIComponent(q);
    if (!index || !q) return shut();
    hits = index.find(q);
    if (!hits) return shut();          /* nothing to search for yet */
    if (!hits.length && (near = index.near(q))) hits = index.find(near) || [];
    list.textContent = '';
    lines = [];
    if (near && hits.length) list.appendChild(el('li', text('data-near', { q: q, near: near }), 'home-find__note')).setAttribute('role', 'presentation');
    hits.slice(0, MOST).forEach(function (hit) {
      var arm = arms[hit.key], state = STATUS[arm.basalt] || STATUS.a, a = line(base + '?arm=' + encodeURIComponent(arm.id));
      a.appendChild(el('strong', arm.model));
      a.appendChild(el('span', [zh && arm.makerZh || arm.maker, arm.kg && arm.kg + '\u00a0kg', arm.mm && arm.mm + '\u00a0mm'].filter(Boolean).join(' \u00b7 ')));
      a.appendChild(el('span', text(state[1]), 'status status--' + state[0]));
    });
    if (hits.length > MOST) line(near ? library + '?q=' + encodeURIComponent(near) : to, 'home-find__more').textContent = text('data-all', { n: hits.length });
    if (!hits.length) line(to, 'home-find__none').textContent = text('data-none', { q: q });
    sel = -1;
    mark();
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    tell(!hits.length ? text('data-none', { q: q }) : near ? text('data-near', { q: q, near: near }) : text(hits.length === 1 ? 'data-found-1' : 'data-found', { n: hits.length }));
  }

  input.addEventListener('focus', function () { fetchAll(); draw(); });
  input.addEventListener('pointerenter', fetchAll);
  input.addEventListener('compositionstart', function () { typing = true; });
  input.addEventListener('compositionend', function () { typing = false; draw(); });
  input.addEventListener('input', function (e) { fetchAll(); if (!typing && !e.isComposing) draw(); });          /* not while an input method is still composing the word */
  input.addEventListener('keydown', function (e) {
    if (e.isComposing || typing) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && lines.length) {
      e.preventDefault();
      sel = sel < 0 ? (e.key === 'ArrowDown' ? 0 : lines.length - 1) : (sel + (e.key === 'ArrowDown' ? 1 : lines.length - 1)) % lines.length;
      mark();
    } else if (e.key === 'ArrowDown' && list.hidden) draw();
    else if (e.key === 'Enter' && !list.hidden && lines[sel]) {
      e.preventDefault();
      window.location.href = lines[sel].firstChild.href;
    } else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); shut(); }
  });
  input.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== input) shut(); }, 160); });          /* a click on a line comes first */
  list.addEventListener('mousedown', function (e) { e.preventDefault(); });          /* the field keeps the focus while a line is clicked */
  document.addEventListener('pointerdown', function (e) { if (!form.contains(e.target)) shut(); });
  form.addEventListener('submit', function (e) { if (!input.value.trim()) { e.preventDefault(); window.location.href = library; } });          /* nothing typed: the whole library */
})();
