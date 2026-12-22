/* The arm check on /toolplace/arms/: four values of an arm next to what Basalt needs, and how much payload each tool uses.
   The arm is found by name in the table of published data, or entered by hand. Without this file the page shows the four rows,
   what Basalt needs, the five masses and the whole table. The rows are kept by arm.js (XLArmRows), which also holds the sentence
   of every row; the arm is kept by site.js (XLArm). Nothing is sent. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, $ = TP.$, $$ = TP.$$, kg = TP.kg;
  var box = $('[data-check]'), out = $('[data-result]');
  if (!box || !out) return;
  var W = zh ? {
    stop: '。', differs: '接口不一样怎么办', as: '厂家公布：', choose: '，请按你的实际情况选择', unsaid: '厂家没有给出这一项，请自己选', inuse: '正在使用',
    kept: function (n) { return '对照表里没有这个型号。可以直接在下面填四项数据，“' + n + '”会作为型号带到需求单，收到需求后我们再查这台机械臂'; },
    of: function (m, p) { return m + ' kg / ' + p + ' kg 负载'; }, heavy: '超过这个负载',
    press: function (n) { return '下压力 ' + n + ' N'; }, named: ['', ' 公布的数据'],
    count: function (n, all) { return all + ' 款中有 ' + n + ' 款符合'; }, pay: function (p) { return '负载 ' + p + ' kg'; }
  } : {
    stop: '.', differs: 'What to do when the arm differs', as: 'As published: ', choose: '. Choose what applies to your arm.', unsaid: 'The maker does not state this. Choose it yourself.', inuse: 'In use',
    kept: function (n) { return 'No arm with that name in the table. Enter the four values below; “' + n + '” goes along as the model, and we look the arm up when your request comes in.'; },
    of: function (m, p) { return m + ' kg of ' + p + ' kg payload'; }, heavy: 'Heavier than this payload.',
    press: function (n) { return 'Press with ' + n + ' N.'; }, named: ['Published numbers for ', ''],
    count: function (n, all) { return n + ' of ' + all + ' arms'; }, pay: function (p) { return p + ' kg payload'; }
  };
  function el(tag, text, cls) { var e = d.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function again(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }

  /* ---------- the arms of the table ---------- */
  var table = $('[data-armtable]'), arms = $$('tbody tr', table || d.createElement('i')).map(function (row) {
    return { row: row, id: row.id, name: row.getAttribute('data-name'), label: row.getAttribute('data-label'), words: row.getAttribute('data-words'), kg: +row.getAttribute('data-kg'), use: $('[data-use]', row) };
  });
  var byId = {};
  arms.forEach(function (a) { byId[a.id] = a; });
  /* what was typed, as the table has it: the full-width letters and digits of a Chinese keyboard become plain ones */
  function typed(q) { return (q.normalize ? q.normalize('NFKC') : q).trim().toLowerCase(); }
  function squeeze(s) { return s.replace(/[^a-z0-9\u4e00-\u9fff]/g, ''); }
  function match(a, q) {
    return typed(q).split(/\s+/).every(function (p) { return a.words.indexOf(p) >= 0 || (squeeze(p) && squeeze(a.words).indexOf(squeeze(p)) >= 0); });
  }
  /* what the table says in a column; the small line below the supply stands in brackets after the current */
  function printed(a, col) {
    var cell = $('[data-col="' + col + '"] > div', a.row), add = noted(a, col), copy;
    if ($('.unsaid', cell)) return '';
    copy = cell.cloneNode(true);
    $$('small', copy).forEach(function (s) { s.remove(); });
    return copy.textContent.trim() + (add ? (zh ? '（' + add + '）' : ' (' + add + ')') : '');
  }
  function noted(a, col) { var s = $('[data-col="' + col + '"] small', a.row); return s ? s.textContent.trim() : ''; }
  /* the same as XLArmRows.published, read from the table of this page */
  function published(a) { return { flange: printed(a, 'flange'), supply: printed(a, 'supply'), bus: printed(a, 'bus'), amps: +a.row.getAttribute('data-amps') || 0, note: noted(a, 'supply') }; }

  /* ---------- the result ---------- */
  var title = $('#result-title'), lede = $('[data-result-lede]', out), source = $('[data-result-source]', out), needs = $('[data-needs]', out), hint = $('[data-pay-hint]', out), said = $('[data-said]', out);
  var base = {}, manual = (zh ? '/zh-cn' : '') + '/toolplace/manual/#differs', later, ledeWas = lede.textContent;
  $$('[data-row]', out).forEach(function (r) { base[r.getAttribute('data-row')] = $('dd', r).innerHTML; });
  function result(arm) {
    arm = arm || {};
    var found = {}, heard = [];
    /* an arm of the table: a row without a choice says what its maker publishes, never what Basalt needs */
    var named = arm.id && byId[arm.id], pub = named ? published(named) : undefined;
    XLArmRows.states(arm, undefined, pub).forEach(function (s) {
      found[s.row] = s; heard.push(s.name + (zh ? '：' : ': ') + (s.word ? s.word + W.stop + (zh ? '' : ' ') : '') + s.text);
    });
    ['flange', 'supply', 'bus'].forEach(function (key) {
      var row = $('[data-row="' + key + '"]', out), dd = $('dd', row), s = found[key], now = s ? s.state + s.text : '';
      if (row.xl === now) return;
      if (!s) dd.innerHTML = base[key];
      else {
        /* the word or the fact in bold, the sentence after it; a row that we check ends with the way to the manual */
        var head = XLArmRows.firm(s.lead || (s.word ? s.word + W.stop : ''));
        dd.textContent = '';
        if (head) dd.appendChild(el('b', head));
        dd.appendChild(d.createTextNode((zh || !head ? '' : ' ') + XLArmRows.firm(s.rest) + (s.state !== 'ask' ? '' : zh ? '。' : ' ')));
        if (s.state === 'ask') { var a = el('a', W.differs); a.href = manual; dd.appendChild(a); }
      }
      if (row.xl !== undefined) again(dd, 'is-new');
      row.xl = now;
    });
    var list = XLArmRows.needs(arm), was = $$('li', needs).map(function (li) { return li.textContent; });
    if (list.join('|') !== was.join('|')) {
      needs.textContent = '';
      list.forEach(function (text) { var li = el('li', text); if (was.length && was.indexOf(text) < 0) li.className = 'is-new'; needs.appendChild(li); });
    }
    out.classList.toggle('is-told', heard.length > 0);          /* sentences instead of short values: a phone gives them the whole width */
    var pay = arm.payload > 0 && arm.payload <= 500 ? +arm.payload : 0;
    /* the line under the heading says whose numbers these are */
    lede.textContent = named ? lede.getAttribute('data-arm') : heard.length || pay ? lede.getAttribute('data-hand') : ledeWas;
    source.hidden = !named;
    if (named) { var from = $('[data-col="source"] a', named.row), link = $('a', source); link.href = from.href; link.textContent = from.textContent; }
    hint.hidden = !!pay;
    $$('[data-loads] li', out).forEach(function (li) {
      var mass = +li.getAttribute('data-mass'), press = li.getAttribute('data-press'), bar = $('.paybar', li), text = $('p', li);
      bar.hidden = text.hidden = !pay;
      $('b', li).hidden = !!pay;
      if (!pay) return;
      bar.style.setProperty('--m', Math.min(100, mass / pay * 100) + '%');
      text.textContent = '';
      text.appendChild(el('span', mass > pay ? W.heavy : W.of(kg(mass), kg(pay)), mass > pay ? 'is-over' : ''));
      if (press) text.appendChild(el('span', W.press(press)));
    });
    stick();
    /* said once for each change, and always what the rows show now: a cleared arm is never read out again */
    clearTimeout(later);
    var now = heard.concat(pay ? [W.pay(kg(pay))] : []).join(zh ? '；' : ' ');
    if (!now) said.textContent = '';
    else later = setTimeout(function () { said.textContent = now; }, 200);
  }

  /* ---------- the rows ---------- */
  box.addEventListener('submit', function (e) { e.preventDefault(); });          /* Enter in a field sends nothing */
  var finder = $('[data-finder]', box), find = $('#arm-find'), found = $('#arm-found'), say = $('[data-finder-say]', box), sayWas = say && say.innerHTML;
  var payField = $('[name="arm_payload_kg"]', box), ampField = $('[name="arm_supply_a"]', box);
  var lines = {};
  ['flange', 'supply', 'bus'].forEach(function (key) {
    var set = $('[name="arm_' + key + '"]', box).closest('fieldset'), line = el('p', '', 'armrow__says');
    line.hidden = true;
    set.insertBefore(line, $('.chips', set).nextSibling);
    lines[key] = line;
  });
  function picked(arm) {
    var a = arm && arm.id && byId[arm.id];
    arms.forEach(function (x) {
      var on = x === a;
      x.row.classList.toggle('is-used', on);
      x.use.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!x.use.xl) x.use.xl = x.use.textContent;
      x.use.textContent = on ? W.inuse : x.use.xl;
    });
    ['flange', 'supply', 'bus'].forEach(function (key) {
      var text = a ? printed(a, key) : '';
      lines[key].hidden = !a;
      if (a) lines[key].textContent = !text ? W.unsaid : W.as + XLArmRows.firm(text) + (a.row.getAttribute('data-' + key) ? '' : W.choose);
    });
    if (!title.xl) title.xl = title.textContent;
    title.textContent = a ? W.named[0] : title.xl;
    if (a) { title.appendChild(el('span', XLArmRows.firm(a.label))); title.appendChild(d.createTextNode(W.named[1])); }
    if (!finder) return;
    var own = !a && arm && arm.name;          /* a name that is not in the table goes along as the model */
    if (own && !pending) {
      if (d.activeElement !== find) find.value = arm.name;
      say.xl = true; say.textContent = W.kept(arm.name);
    }
    if (a && d.activeElement !== find) find.value = a.label;
    if ((a || !say.xl) && say.innerHTML !== sayWas) say.innerHTML = sayWas;
  }
  /* a payload or a current that is no number in its range: one line under the field */
  function wrong() {
    [[payField, rows && rows.payProblem()], [ampField, rows && rows.ampsProblem()]].forEach(function (f) {
      var field = f[0], id = field.id + '-error', line = d.getElementById(id);
      if (!f[1]) { if (line) line.remove(); field.removeAttribute('aria-invalid'); field.removeAttribute('aria-describedby'); return; }
      if (line) { if (line.textContent !== f[1]) line.textContent = f[1]; return; }
      line = el('p', f[1], 'field__error'); line.id = id;
      field.closest('.field').appendChild(line);
      field.setAttribute('aria-invalid', 'true'); field.setAttribute('aria-describedby', id);
    });
    stick();
  }
  /* the shorter of the two columns stays in view while the longer one passes: a column that is higher than the window
     stops when its last line is in view. With just enough room it keeps its distance from the bar above, which is 54 px high */
  function stick() {
    [box, out].forEach(function (c) { var top = window.innerHeight - c.offsetHeight - 24; c.style.setProperty('--top', (top > 44 ? 78 : top) + 'px'); });
  }
  window.addEventListener('resize', stick);
  /* a name typed into the search that is not in the table: kept as the model once a value of the arm is entered */
  var pending = '', byHand = false;
  box.addEventListener('input', function (e) { byHand = !!e.target.name; }, true);
  var rows = XLArmRows(box, function (arm) {
    var has = arm && (arm.flange || arm.supply || arm.bus || arm.payload);
    if (pending && has && arm.name !== pending && (byHand || !arm.id)) {
      byHand = false;
      XLArm.set({ flange: arm.flange, supply: arm.supply, amps: arm.amps, bus: arm.bus, payload: arm.payload, name: pending });          /* comes back here */
      return;
    }
    byHand = false;
    result(arm); picked(arm); wrong();
    /* "Clear" is there as soon as there is something to clear */
    $('[data-clear-row]', box).hidden = !arm && !payField.value && !ampField.value;
  });
  var named = function (name) {
    var arm = XLArm.get();
    pending = name;
    if (name && arm && arm.id) XLArm.set({ name: name });          /* another name is another arm: the values of the old one go */
    else if (name) { if (!arm || arm.name !== name) XLArm.set(Object.assign({}, arm || {}, { name: name })); }
    else if (arm && !arm.id && arm.name) XLArm.set(Object.assign({}, arm, { name: '' }));
  };
  payField.addEventListener('input', wrong);
  ampField.addEventListener('input', wrong);
  $('[data-clear]', box).addEventListener('click', function (e) {
    e.preventDefault();          /* without this file the button resets the rows; here the saved arm goes as well */
    pending = '';
    if (say) say.xl = false;
    XLArm.set(null);
    payField.value = ampField.value = '';
    if (find) find.value = '';
    wrong();
    (find || $('input', box)).focus();
  });

  /* ---------- "Use this arm": the rows fill, the page goes to the answer, and the heading of the answer gets the focus ---------- */
  function use(a, fromTable) {
    var r = a.row, single = window.matchMedia && matchMedia('(max-width: 900px)').matches;
    XLArm.set({ id: a.id, name: a.name, flange: r.getAttribute('data-flange'), supply: r.getAttribute('data-supply'), amps: +r.getAttribute('data-amps') || null, bus: r.getAttribute('data-bus'), payload: a.kg });
    pending = '';
    if (find) find.value = a.label;
    /* a long way up the page is a jump, not a ride */
    var goal = single ? out : $('#check'), far = Math.abs(goal.getBoundingClientRect().top) > 2 * window.innerHeight;
    if (single || fromTable) goal.scrollIntoView({ behavior: TP.reduce || far ? 'auto' : 'smooth', block: 'start' });
    title.focus({ preventScroll: true });
    again(out, 'is-filled');
  }
  arms.forEach(function (a) {
    a.use.hidden = false;
    a.use.addEventListener('click', function () { use(a, true); });
  });

  /* ---------- find an arm by maker or model ---------- */
  if (finder) {
    finder.hidden = false;
    var at = -1, shown = [];
    var close = function () { found.hidden = true; find.setAttribute('aria-expanded', 'false'); find.removeAttribute('aria-activedescendant'); at = -1; };
    var mark = function (i) {
      at = i;
      $$('li', found).forEach(function (li, n) { li.setAttribute('aria-selected', n === i ? 'true' : 'false'); });
      if (i >= 0) find.setAttribute('aria-activedescendant', 'arm-found-' + i); else find.removeAttribute('aria-activedescendant');
    };
    var take = function (a) { close(); say.xl = false; use(a, false); };
    var search = function () {
      var q = find.value;
      /* an arm that holds the words as they were typed, or whose words begin with them, stands before one that only holds them somewhere */
      var whole = squeeze(typed(q)), parts = typed(q).split(/\s+/);
      var near = function (a) {
        var words = a.words.split(/[\s-]+/);
        return (whole && squeeze(a.words).indexOf(whole) >= 0 ? 100 : 0) + parts.filter(function (p) { return words.some(function (w) { return w.indexOf(p) === 0; }); }).length;
      };
      shown = q.trim() ? arms.filter(function (a) { return match(a, q); }).sort(function (a, b) { return near(b) - near(a); }).slice(0, 6) : [];
      found.textContent = '';
      shown.forEach(function (a, i) {
        var li = el('li');
        li.id = 'arm-found-' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
        li.appendChild(el('b', a.label)); li.appendChild(el('span', kg(a.kg) + ' kg'));
        li.addEventListener('mousedown', function (e) { e.preventDefault(); });
        li.addEventListener('click', function () { take(a); });
        found.appendChild(li);
      });
      found.hidden = !shown.length;
      find.setAttribute('aria-expanded', shown.length ? 'true' : 'false');
      at = -1;
      say.xl = !!q.trim() && !shown.length;
      named(say.xl ? q.trim() : '');
      if (say.xl) say.textContent = W.kept(q.trim()); else picked(XLArm.get());
    };
    find.addEventListener('input', search);
    find.addEventListener('focus', function () { find.select(); });
    find.addEventListener('blur', function () { setTimeout(close, 120); });
    find.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { close(); return; }
      if (found.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && find.value.trim()) search();
      if (found.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); mark((at + 1) % shown.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark((at + shown.length - 1) % shown.length); }
      else if (e.key === 'Enter') { e.preventDefault(); take(shown[Math.max(0, at)]); }
    });
  }

  /* ---------- a tool goes into the request from its payload row; the tool page the visitor came from is marked ---------- */
  var adds = $$('[data-add]', out), tools = {};
  $$('[data-loads] li', out).forEach(function (li) { tools[li.getAttribute('data-slug')] = li; });
  var inRequest = function () {
    var list = XLRequest.list();
    adds.forEach(function (add) {
      var input = $('input', add), text = $('span', add), on = list.indexOf(input.value) >= 0;
      if (!text.xl) text.xl = text.textContent;
      input.checked = on;
      text.textContent = on ? text.getAttribute('data-on') : text.xl;
    });
  };
  adds.forEach(function (add) {
    add.hidden = false;
    $('input', add).addEventListener('change', function (e) {
      var list = XLRequest.list().filter(function (s) { return s !== e.target.value; });
      XLRequest.set(e.target.checked ? list.concat(e.target.value) : list);
    });
  });
  var start = function () { inRequest(); window.addEventListener('xl-request', inRequest); window.addEventListener('pageshow', inRequest); };
  if (d.prerendering) d.addEventListener('prerenderingchange', start, { once: true }); else start();
  var came = new URLSearchParams(location.search).get('tool');
  if (!tools[came]) {
    came = '';
    try {
      var from = new URL(d.referrer), m = from.origin === location.origin && from.pathname.match(/\/toolplace\/([a-z0-9-]+)\/$/);
      if (m && tools[m[1]]) { came = m[1]; history.replaceState(history.state, '', location.pathname + '?tool=' + came + location.hash); }
    } catch (e) { /* no page before this one */ }
  }
  if (came) {          /* marked, not added: the visitor decides what goes into the request */
    tools[came].classList.add('is-came');
    $('a', tools[came]).appendChild(el('small', $('[data-loads]', out).getAttribute('data-came')));
  }

  /* ---------- the table: a filter, and a short first view ---------- */
  var bar = $('[data-armbar]');
  if (bar && table) {
    bar.hidden = false;
    var text = $('#arm-filter'), count = $('[data-arm-n]', bar), none = $('[data-arm-none]'), more = $('[data-arm-more]'), whole = false, total = count.textContent;
    var sift = function () {
      var q = text.value, mode = ($('[name="armshow"]:checked', bar) || {}).value || '', n = 0, plain = !q.trim() && !mode;
      arms.forEach(function (a) {
        var ok = match(a, q) && (mode !== 'f50' || a.row.getAttribute('data-flange') === '50') && (mode !== 'light' || a.kg <= 5);
        a.row.hidden = !ok;
        if (ok) n++;
      });
      table.classList.toggle('is-short', plain && !whole);
      more.hidden = !(plain && !whole);
      none.hidden = n > 0;
      table.hidden = !n;
      /* nothing found: the sentence in the place of the rows says so, and only a screen reader gets it from the count */
      count.textContent = plain ? total : n ? W.count(n, arms.length) : none.textContent.trim();
      count.classList.toggle('visually-hidden', !plain && !n);
    };
    bar.addEventListener('input', sift);
    $('button', more).addEventListener('click', function () {
      var first = arms.filter(function (a) { return a.row.offsetParent === null; })[0];
      whole = true;
      sift();
      if (first) first.use.focus();
    });
    $('[data-arm-reset]', none).addEventListener('click', function () {
      text.value = '';
      $('[name="armshow"]', bar).checked = true;
      sift();
      text.focus();
    });
    /* the address of one arm, such as #universal-robots-ur5e, opens the whole table there */
    var linked = byId[location.hash.slice(1)];
    whole = !!linked;
    sift();

    /* on a phone each arm is one short row that opens on a tap */
    var small = window.matchMedia ? matchMedia('(max-width: 700px)') : { matches: false };
    arms.forEach(function (a) {
      var head = $('th', a.row), knob = d.createElement('button');
      knob.type = 'button'; knob.setAttribute('aria-expanded', 'false');
      while (head.firstChild) knob.appendChild(head.firstChild);
      head.appendChild(knob);
      a.knob = knob;
      a.row.addEventListener('click', function (e) {
        if (!small.matches || e.target.closest('a, [data-use]')) return;
        knob.setAttribute('aria-expanded', a.row.classList.toggle('is-open') ? 'true' : 'false');
      });
    });
    var fold = function () {
      table.classList.toggle('is-folding', small.matches);
      arms.forEach(function (a) { a.knob.tabIndex = small.matches ? 0 : -1; });
    };
    if (small.addEventListener) small.addEventListener('change', fold);
    fold();
    if (linked) {
      if (small.matches) { linked.row.classList.add('is-open'); linked.knob.setAttribute('aria-expanded', 'true'); }
      linked.row.scrollIntoView();
    }
  }

  /* ---------- the designation: each part shows what it names on the drawing ---------- */
  var fl = $('[data-flange]');
  if (fl) {
    var kept = '';
    var show = function (key) { $$('[data-part]', fl).forEach(function (p) { p.classList.toggle('is-on', p.getAttribute('data-part') === key); }); };
    $$('[data-part]', fl).forEach(function (p) {
      var key = p.getAttribute('data-part');
      p.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') show(key); });
      p.addEventListener('pointerleave', function () { show(kept); });
      p.addEventListener('focus', function () { show(key); });
      p.addEventListener('blur', function () { show(kept); });
      p.addEventListener('click', function () {
        kept = kept === key ? '' : key;
        $$('button[data-part]', fl).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-part') === kept ? 'true' : 'false'); });
        show(kept);
      });
    });
  }
})();
