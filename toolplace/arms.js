/* The arm check on /toolplace/arms/: four values of an arm, what it takes to put Basalt on it, and how much payload each tool uses.
   The arm is found by name in the table of published data, or entered by hand. Without this file the page shows what Basalt needs,
   the five masses and the whole table. The rows are kept by arm.js (XLArmRows), the arm by site.js (XLArm). Nothing is sent. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, $ = TP.$, $$ = TP.$$, kg = TP.kg;
  var box = $('[data-check]'), out = $('[data-result]');
  if (!box || !out) return;
  var W = zh ? {
    stop: '。', draw: '看示意图', given: function (f) { return '厂家给出的法兰是 ' + f + '，我们对照 Basalt 的孔位后在回复里告诉你'; }, as: '厂家公布：', choose: '，请按你的实际情况选择', unsaid: '厂家没有给出这一项，请自己选',
    from: function (n) { return '已按 ' + n + ' 的公开数据填写，和你的机械臂不一样的地方可以改'; }, source: '来源', inuse: '正在使用',
    none: '没有找到这台机械臂，请在下面自己填四项', wrong: '请填写以千克为单位的负载，例如 5',
    of: function (m, p, left) { return m + ' kg / ' + p + ' kg，留给 Basalt 和工件 ' + left + ' kg'; }, heavy: '超过这个负载',
    press: function (n) { return '下压上限 ' + n + ' N'; }, named: function (n) { return n + ' 公布的数据'; },
    count: function (n, all) { return all + ' 台中有 ' + n + ' 台符合'; }, pay: function (p) { return '负载 ' + p + ' kg'; }
  } : {
    stop: '.', draw: 'See the drawing', given: function (f) { return 'The maker gives this flange as ' + f + '. We compare it with the pattern of Basalt and tell you in our reply.'; }, as: 'As published: ', choose: '. Choose what applies to your arm.', unsaid: 'The maker does not state this. Choose it yourself.',
    from: function (n) { return 'Filled from ' + n + ', as the maker publishes it. Change anything that differs on your arm.'; }, source: 'Source', inuse: 'In use',
    none: 'No arm matches. Enter the four values below.', wrong: 'Enter the payload in kilograms, for example 5.',
    of: function (m, p, left) { return m + ' kg of ' + p + ' kg. ' + left + ' kg left for Basalt and the workpiece.'; }, heavy: 'Heavier than this payload.',
    press: function (n) { return 'Press limit ' + n + ' N.'; }, named: function (n) { return 'Published numbers for ' + n; },
    count: function (n, all) { return n + ' of ' + all + ' arms'; }, pay: function (p) { return p + ' kg payload'; }
  };
  function el(tag, text, cls) { var e = d.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function again(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }

  /* ---------- the arms of the table ---------- */
  var table = $('[data-armtable]'), arms = $$('tbody tr', table || d.createElement('i')).map(function (row) {
    return { row: row, id: row.id, name: row.getAttribute('data-name'), words: row.getAttribute('data-name').toLowerCase(), kg: +row.getAttribute('data-kg'), use: $('[data-use]', row) };
  });
  var byId = {};
  arms.forEach(function (a) { byId[a.id] = a; });
  function squeeze(s) { return s.replace(/[^a-z0-9\u4e00-\u9fff]/g, ''); }
  function match(a, q) {
    return q.trim().toLowerCase().split(/\s+/).every(function (p) { return a.words.indexOf(p) >= 0 || (squeeze(p) && squeeze(a.words).indexOf(squeeze(p)) >= 0); });
  }
  function printed(a, col) {
    var cell = $('[data-col="' + col + '"] > div', a.row);
    return $('.unsaid', cell) ? '' : cell.textContent.trim();
  }

  /* ---------- the result ---------- */
  var title = $('#result-title'), lede = $('[data-result-lede]', out), who = $('[data-result-arm]', out), needs = $('[data-needs]', out), hint = $('[data-pay-hint]', out), said = $('[data-said]', out);
  var base = {}, manual = (zh ? '/zh-cn' : '') + '/toolplace/manual/#differs', later;
  $$('[data-row]', out).forEach(function (r) { base[r.getAttribute('data-row')] = $('dd', r).innerHTML; });
  function result(arm) {
    arm = arm || {};
    var found = {}, heard = [];
    var named = arm.id && byId[arm.id], flange = named && named.row.getAttribute('data-flange') === 'other' && printed(named, 'flange');
    XLArmRows.states(arm).forEach(function (s) {
      /* a named arm whose pattern is none of the five: say what the maker gives, and that we look at it */
      if (s.row === 'flange' && arm.flange === 'other' && flange) s.text = W.given(flange);
      found[s.row] = s; heard.push(s.name + (zh ? '：' : ': ') + (s.word || s.text.replace(/[.。]$/, '')));
    });
    ['flange', 'supply', 'bus'].forEach(function (key) {
      var row = $('[data-row="' + key + '"]', out), dd = $('dd', row), s = found[key], now = s ? s.state + s.text : '';
      if (row.xl === now) return;
      if (!s) dd.innerHTML = base[key];
      else {
        dd.textContent = '';
        if (s.word) dd.appendChild(el('b', s.word + W.stop));
        dd.appendChild(d.createTextNode((zh || !s.word ? '' : ' ') + s.text + (s.part && !zh ? ' ' : s.part ? '，' : '')));
        if (s.part) { var a = el('a', W.draw); a.href = manual; dd.appendChild(a); }
      }
      if (row.xl !== undefined) again(dd, 'is-new');
      row.xl = now;
    });
    var list = XLArmRows.needs(arm), was = $$('li', needs).map(function (li) { return li.textContent; });
    if (list.join('|') !== was.join('|')) {
      needs.textContent = '';
      list.forEach(function (text) { var li = el('li', text); if (was.length && was.indexOf(text) < 0) li.className = 'is-new'; needs.appendChild(li); });
    }
    lede.hidden = heard.length > 0 || !!named;
    var pay = arm.payload > 0 && arm.payload <= 500 ? +arm.payload : 0;
    hint.hidden = !!pay;
    $$('[data-loads] li', out).forEach(function (li) {
      var mass = +li.getAttribute('data-mass'), press = +li.getAttribute('data-press'), bar = $('.paybar', li), text = $('p', li);
      bar.hidden = text.hidden = !pay;
      $('b', li).hidden = !!pay;
      if (!pay) return;
      bar.style.setProperty('--m', Math.min(100, mass / pay * 100) + '%');
      text.textContent = '';
      text.appendChild(el('span', mass > pay ? W.heavy : W.of(kg(mass), kg(pay), kg(pay - mass)), mass > pay ? 'is-over' : ''));
      if (press) text.appendChild(el('span', W.press(press)));
    });
    /* said once for each change, after the visitor has stopped */
    clearTimeout(later);
    later = setTimeout(function () { said.textContent = heard.concat(pay ? [W.pay(kg(pay))] : []).join(zh ? '，' : '. '); }, 600);
  }

  /* ---------- the rows ---------- */
  box.hidden = false;
  var finder = $('[data-finder]', box), find = $('#arm-find'), found = $('#arm-found'), say = $('[data-finder-say]', box), sayWas = say && say.innerHTML;
  var payField = $('[name="arm_payload_kg"]', box);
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
      if (a) lines[key].textContent = !text ? W.unsaid : W.as + text + (a.row.getAttribute('data-' + key) ? '' : W.choose);
    });
    who.hidden = !a;
    if (!title.xl) title.xl = title.textContent;
    title.textContent = a ? W.named(a.name) : title.xl;
    if (!finder) return;
    if (a) {
      if (d.activeElement !== find) find.value = a.name;
      say.textContent = W.from(a.name) + ' ';
      var link = el('a', W.source, 'line-link');
      link.href = $('[data-col="source"] a', a.row).href; link.rel = 'noopener';
      say.appendChild(link);
    } else if (say.innerHTML !== sayWas && !say.xl) say.innerHTML = sayWas;
  }
  function wrong() {
    var bad = rows && rows.wrong(), id = 'arm-kg-error', line = d.getElementById(id);
    if (!bad) { if (line) line.remove(); payField.removeAttribute('aria-invalid'); payField.removeAttribute('aria-describedby'); return; }
    if (line) return;
    line = el('p', W.wrong, 'field__error'); line.id = id;
    payField.closest('.field').appendChild(line);
    payField.setAttribute('aria-invalid', 'true'); payField.setAttribute('aria-describedby', id);
  }
  var rows = XLArmRows(box, function (arm) { result(arm); picked(arm); wrong(); });
  payField.addEventListener('input', wrong);
  $('[data-clear]', box).addEventListener('click', function () {
    XLArm.set(null);
    payField.value = '';
    if (find) find.value = '';
    wrong();
    (find || $('input', box)).focus();
  });

  /* ---------- "Use this arm": the rows fill, the page goes to the answer, and the heading of the answer gets the focus ---------- */
  function use(a, fromTable) {
    var r = a.row, single = window.matchMedia && matchMedia('(max-width: 900px)').matches;
    XLArm.set({ id: a.id, name: a.name, flange: r.getAttribute('data-flange'), supply: r.getAttribute('data-supply'), amps: +r.getAttribute('data-amps') || null, bus: r.getAttribute('data-bus'), payload: a.kg });
    if (find) find.value = a.name;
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
      shown = q.trim() ? arms.filter(function (a) { return match(a, q); }).slice(0, 6) : [];
      found.textContent = '';
      shown.forEach(function (a, i) {
        var li = el('li');
        li.id = 'arm-found-' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
        li.appendChild(el('b', a.name)); li.appendChild(el('span', kg(a.kg) + ' kg'));
        li.addEventListener('mousedown', function (e) { e.preventDefault(); });
        li.addEventListener('click', function () { take(a); });
        found.appendChild(li);
      });
      found.hidden = !shown.length;
      find.setAttribute('aria-expanded', shown.length ? 'true' : 'false');
      at = -1;
      say.xl = !!q.trim() && !shown.length;
      if (say.xl) say.textContent = W.none; else picked(XLArm.get());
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

  /* ---------- the table: a filter, and a short first view ---------- */
  var bar = $('[data-armbar]');
  if (bar && table) {
    bar.hidden = false;
    var text = $('#arm-filter'), count = $('[data-arm-n]', bar), none = $('[data-arm-none]'), more = $('[data-arm-more]'), whole = false, total = count.textContent;
    var sift = function () {
      var q = text.value, mode = ($('[name="armshow"]:checked', bar) || {}).value || '', n = 0, plain = !q.trim() && !mode;
      arms.forEach(function (a) {
        var ok = match(a, q) && (mode !== 'same' || a.row.getAttribute('data-flange') === '50') && (mode !== 'light' || a.kg <= 5);
        a.row.hidden = !ok;
        if (ok) n++;
      });
      table.classList.toggle('is-short', plain && !whole);
      more.hidden = !(plain && !whole);
      none.hidden = n > 0;
      table.hidden = !n;
      count.textContent = plain ? total : W.count(n, arms.length);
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
