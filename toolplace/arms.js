/* The library of robot arms (/toolplace/arms/) and the makers' pages below it: one list, two views.
   The page holds the arms many people own as rows of a table (scripts/toolplace/arms.py). This file fetches /toolplace/arms/list.json,
   then searches (XLFind.arms), filters, sorts and counts over all arms, and writes only the rows near the screen: .armw is as long as
   the whole list, .armv stays under the shop bar while the page scrolls through it. On a maker's page the rows of the HTML are the
   list, and nothing is fetched. "Choose" stores the arm in the order (XLOrder) and leads to step 2.
   Search, filters and sort are kept in the address; the view is remembered in the browser. No global name.
   Nothing here is needed to read the page: without this file the table of the HTML stays as it is. */
(function () {
  'use strict';
  /* ---------- plain functions without a page: scripts/test-order.cjs runs them ---------- */
  /* what a column is sorted by. 0 means "no figure" and stands last in both directions; the first kind of arm, cobot, is no such 0 */
  var ORDER = { kind: function (a) { return a.kind + 1; }, axes: function (a) { return a.axes; }, kg: function (a) { return a.kg; }, mm: function (a) { return a.mm; },
    mass: function (a) { return a.mass; }, rep: function (a) { return a.rep; }, ok: function (a) { return 'ypan'.indexOf(a.b) + 1; } };
  function sorter(name, dir) { var key = ORDER[name]; return function (x, y) { var u = key(x), v = key(y); return !u || !v ? (u ? -1 : v ? 1 : 0) : dir * (u - v); }; }
  /* a figure as people type it: "5", "12,5", "5 kg", "5公斤". null when the field is empty, NaN when it is no figure of this unit */
  function amount(text, units) {
    var m = /^(\d*[.,]?\d+) ?(\D*)$/.exec(text = text.normalize('NFKC').trim().toLowerCase());
    return !text ? null : m && (!m[2] || units.indexOf(m[2]) >= 0) ? Number(m[1].replace(',', '.')) : NaN;
  }
  /* a name as people search for it: Stäubli is also found by "staubli" */
  function simple(text) { return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  /* the hole pattern a flange says in English words, as the key of the filter: 50-4-M6. '' when the words name none. table.<lang>.json has it as figures;
     the words stand in for it until that file is here, and when it does not come */
  function holes(text) {
    var m = /9409-1-([\d.]+)-(\d+)-(M[\d.]+)/.exec(text);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = /(\d+) × (M[\d.]+)(?: at \d+°)? on an? ([\d.]+) mm circle/.exec(text);
    return m ? m[3] + '-' + m[1] + '-' + m[2] : '';
  }
  /* no space between two Chinese words: 已选节卡 Zu7 */
  function firm(text) { return text.replace(/([\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])/g, '$1'); }
  if (typeof module === 'object' && module.exports) { module.exports = { sorter: sorter, amount: amount, simple: simple, holes: holes, firm: firm }; return; }

  var doc = document, root = doc.documentElement, cfg = doc.getElementById('arms-cfg'), table = doc.querySelector('[data-arms]'), me = doc.currentScript;
  if (!cfg || !table) return;
  var C = JSON.parse(cfg.textContent), T = C.t, ZH = /^zh/i.test(root.lang), TP = window.XLToolPlace || {}, D = window.XLArmDraw;
  var $ = function (s, el) { return (el || doc).querySelector(s); }, $$ = function (s, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(s)); };
  var esc = TP.esc || function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fill = function (text, values) { return text.replace(/\{(\w+)\}/g, function (m, k) { return values[k] == null ? m : values[k]; }); };
  var num = function (n) { return n.toLocaleString('en-US'); };
  var order = function () { try { return window.XLOrder ? window.XLOrder.get() : {}; } catch (e) { return {}; } };

  var W = $('[data-armw]'), V = $('[data-armv]'), tbody = table.tBodies[0], thead = table.tHead, page = table.closest('.armpage');
  var field = doc.getElementById('tp-q'), result = $('[data-result]'), heading = doc.getElementById('arms-h'), stateEl = $('[data-armstate]'), none = $('[data-armnone]'), end = $('.armend'), filtersEl = doc.getElementById('filters');
  var library = !C.maker, FACETS = ['maker', 'kind', 'kg', 'mm', 'flange', 'base', 'sold'], sets = FACETS.map(function () { return new Set(); });
  var A = [], byId = {}, makers = [], X = null, full = false, failed = false, silent = false, index = null, shown = [], pics = {}, counts = null, measured = false;
  var view = root.dataset.armview === 'cards' ? 'cards' : 'table', sort = 'rel', dir = 1, picked = '', near = '', PAGE = C.first || 48;
  /* the table goes on by 200 rows, so that the notes, the makers and the foot of the page stay within reach; the link beside the button shows all.
     How far it went is kept with the page in the history, so that the way back leads to the same row. For the cards it is their number and the
     length of the list (hold): a browser that builds the page anew finds its place only in a page that is as long as before */
  var was = history.state || {}, STEP = 200, tableN = library ? Math.max(STEP, Number(was.armRows) || 0) : Infinity;
  var pageN = Math.max(PAGE, Number(was.armCards) || 0), hold = was.armWide === window.innerWidth ? Number(was.armLong) || 0 : 0;
  function rowsKept() { try { history.replaceState(Object.assign({}, history.state, { armRows: tableN }), ''); } catch (x) { /* a page opened from a file */ } }
  /* full: the whole list is here. failed: it did not come, the page has only its own rows. silent: the search did not come.
     pending: what is asked for cannot be answered yet, so nothing is said about it */
  var pending = false, said = result ? result.textContent : '', common = $$('[data-pick="flange"] button[data-value]').map(function (b) { return b.dataset.value; });
  var narrow = window.matchMedia('(max-width: 699px)'), composing = false, query = '';

  /* ---------- the arms: from the rows of the page, then from list.json ---------- */
  function bucket(v, edges) { if (!v) return ''; for (var i = 0; i < edges.length; i++) if (v <= edges[i]) return String(i); return String(edges.length); }
  function facets(a) {
    var p = !X ? holes(a.fl) : a.x && a.x[0] ? X.patterns[a.x[0] - 1] : '';
    a.f = [a.slug, C.keys[a.kind], bucket(a.kg, C.kg), bucket(a.mm, C.mm), !a.fl ? 'none' : p && (X ? X.common : common).indexOf(p) >= 0 ? p : 'other', a.b, a.old ? 'old' : 'now'];
    a.sk = (a.mk + ' ' + a.model).toLowerCase();
    return a;
  }
  function harvest() {
    return Array.prototype.map.call(tbody.rows, function (tr, i) {
      var d = (tr.dataset.d || '').split(','), m = (tr.dataset.m || '|').split('|'), fl = $('.c-fl', tr), text = fl && !fl.classList.contains('nil') ? ($('.an', fl) || fl.firstChild).firstChild.nodeValue : '', whole = (tr.dataset.f || text).split('|');
      return facets({ i: i, id: tr.id, mk: m[0], zh: m[1], slug: C.maker || slugOf(m[0]), model: $('strong', tr).firstChild.nodeValue, kind: +d[0] || 0, axes: +d[1] || 0, kg: +d[2] || 0, mm: +d[3] || 0,
        mass: +d[4] || 0, rep: +d[5] || 0, b: d[6] || 'a', old: d[7] ? 1 : 0, fl: whole[0], flZh: whole[1] || '', also: '', series: '', h: tr.outerHTML });
    });
  }
  /* the makers as the page itself names them, at its end: the filter works with them until list.json is here */
  function slugOf(name) { var m = makers.filter(function (x) { return x[0] === name; })[0]; return m ? m[2] : ''; }
  function ofPage() {
    return $$('.armidx li a').map(function (a) { var b = $('b', a), zh = $('span', b); return [b.firstChild.nodeValue.trim(), zh ? zh.textContent : '', a.pathname.split('/').slice(-2)[0]]; });
  }
  function take(list) {
    A = list;
    byId = {};
    A.forEach(function (a) { byId[a.id] = a; });
    index = null;
  }
  function useList(L) {
    if (!L || !L.arms || !L.makers) return missing();
    makers = L.makers;
    take(L.arms.map(function (x, i) {
      var m = makers[x[1]] || ['', '', ''];
      return facets({ i: i, id: x[0], mk: m[0], zh: m[1], slug: m[2], model: x[2], series: x[3] || '', kind: x[4] || 0, axes: x[5] || 0, kg: x[6] || 0, mm: x[7] || 0, b: x[8] || 'a',
        fl: x[9] || '', flZh: x[10] || '', volt: x[11] === undefined ? '' : x[11], amp: x[12] || 0, bus: x[13] === undefined ? '' : x[13], mass: x[14] || 0, rep: x[15] || 0, old: x[16] ? 1 : 0, also: x[17] || '' });
    }));
    full = true;
    failed = false;
    sets[0].forEach(function (slug) { if (!makers.some(function (m) { return m[2] === slug; })) sets[0].delete(slug); });
    makerList();
    apply();
    finder();
    fetch(C.more).then(function (r) { return r.ok ? r.json() : null; }).then(useMore).catch(function () {});
    if (window.location.hash && window.scrollY < 40) seekTarget();          /* the arm of the address may be one of those that came now */
  }
  /* An answer that has not come after 15 seconds counts as none, so that the page can say what it has. If it comes later, it is taken all the same */
  var asking = 0;
  function fetchList() {
    var mine = ++asking, late = setTimeout(miss, 15000);
    function miss() { clearTimeout(late); if (mine === asking && !full) missing(); }
    failed = false;
    fetch(C.list).then(function (r) { return r.ok ? r.json() : null; }).then(function (L) { clearTimeout(late); if (!full) useList(L); }).catch(miss);
  }
  function missing() { failed = true; makerList(); apply(); }
  function retry() {
    if (!full) fetchList();
    if (silent) { silent = false; finding = null; finder(); }
    apply();
    if (heading) heading.focus({ preventScroll: true });          /* the button goes when the list comes */
  }
  /* table.<lang>.json: the hole patterns and the notes. It counts only when it was written from the same arms as list.json */
  function useMore(M) {
    var c = M && M.check;
    if (!c || !M.rows || c[0] !== A.length || M.rows.length !== A.length || A[0].id !== c[1] || A[A.length >> 1].id !== c[2] || A[A.length - 1].id !== c[3]) return;
    X = M;
    A.forEach(function (a, i) { a.x = M.rows[i]; a.h = ''; facets(a); });
    apply();
  }
  /* the search (find.js) is fetched after the list, or at the first letter: the first view does not wait for it */
  var finding = null;
  function finder() {
    if (window.XLFind) return idle(build);
    if (finding || !me || !me.src) return;
    finding = doc.createElement('script');
    finding.src = me.src.replace(/arms\.js/, 'find.js');
    finding.onload = function () { if (field && field.value.trim()) apply(); else idle(build); };
    finding.onerror = function () { silent = true; if (field && field.value.trim()) apply(); };
    doc.head.appendChild(finding);
  }
  function idle(run) { (window.requestIdleCallback || function (f) { return setTimeout(f, 200); })(run, { timeout: 1500 }); }
  function build() {
    if (index || !window.XLFind) return;
    index = window.XLFind.arms(A.map(function (a) {
      return { key: a.id, model: a.model, makers: [a.mk, a.zh, a.mk === 'Universal Robots' ? 'UR' : ''].filter(Boolean), also: a.also ? a.also.split('|') : [],
        words: [C.words[a.kind], a.series, a.kg && a.kg + ' kg', a.mm && a.mm + ' mm', a.axes && a.axes + ' axes', a.axes && a.axes + '轴'].filter(Boolean).join('|') };
    }));
    idle(learn);
  }
  /* the words for misspelt names follow in idle time, a few milliseconds at a time: the first misspelt word then costs no more than the next one */
  function learn(left) { if (index && !index.learn(left && left.timeRemaining ? Math.min(12, Math.max(3, left.timeRemaining())) : 6)) idle(learn); }

  /* ---------- one row. The same markup as row() in scripts/toolplace/arms.py: change both together ---------- */
  function noted(text, note) { return note ? '<span class="an" tabindex="0">' + text + '<small>' + esc(note) + '</small></span>' : text; }
  /* a plain hole pattern in the words of the flange filter: 4 × M6 on a 50 mm circle -> 50 mm · 4 × M6 (short_flange() in arms.py) */
  function shortFlange(text) {
    var m = /^(\d+ × M[\d.]+) on an? ([\d.]+) mm circle(?: \(ISO 9409-1\))?$/.exec(text);
    if (m) return m[2] + ' mm · ' + m[1];
    m = /^([\d.]+) mm 圆周上 (\d+ × M[\d.]+)(?:（ISO 9409-1）)?$/.exec(text);
    return m ? m[1] + ' mm · ' + m[2] : text;
  }
  function rowHtml(a) {
    var x = a.x || [], note = function (k) { return x[k] && X ? X.notes[x[k] - 1] : ''; };
    var cell = function (key, v, n) { return v ? '<td class="c-' + key + ' num">' + noted(String(v), n) + '</td>' : '<td class="c-' + key + ' num nil">' + T.unpublished + '</td>'; };
    var kind = C.kinds[a.kind], flange = shortFlange(ZH ? a.flZh || a.fl : a.fl), state = a.b === 'y' ? ['full', T.yes] : a.b === 'n' ? ['not', T.no] : ['half', a.b === 'p' ? T.plate : T.ask];
    var supply = a.volt === null ? [T.unpublished, ' nil'] : !a.volt ? [T.nothing, ''] : [String(a.volt).split('/').join(' / ') + '\u00a0V' + (a.amp ? C.comma + a.amp + '\u00a0A' : ''), ''];
    var bus = a.bus === null ? [T.unpublished, ' nil'] : !a.bus ? [T.nothing, ''] : [a.bus === 'DIO' ? T.dio_only : a.bus.split(' ').map(function (b) { return (C.bus[b] || b).replace(/ /g, '\u00a0'); }).join(' · '), ''];
    return '<tr id="' + a.id + '"><th scope="row" class="c-name"><i class="c-pic"></i><span>' + esc(ZH && a.zh ? a.zh + ' ' + a.mk : a.mk) + '</span><strong>' + esc(a.model) + '</strong>'
      + '<em>' + kind + (a.axes ? ' · ' + a.axes + (ZH ? ' 轴' : ' axes') : '') + (a.old ? ' · ' + T.ended : '') + '</em></th><td class="c-ok"><span class="status status--' + state[0] + '">' + state[1] + '</span></td><td class="c-kind">' + kind + (a.old ? '<small>' + T.ended + '</small>' : '') + '</td>'
      + cell('axes', a.axes) + cell('kg', a.kg, note(1)) + cell('mm', a.mm, note(2)) + cell('mass', a.mass, note(3)) + cell('rep', a.rep)
      + (flange ? '<td class="c-fl"><div>' + noted(esc(flange), x[6] ? T.tool_maker : '') + '</div></td>' : '<td class="c-fl nil">' + T.unpublished + '</td>')
      + '<td class="c-sup' + supply[1] + '"><div>' + noted(supply[0], note(4)) + '</div></td><td class="c-bus' + bus[1] + '"><div>' + noted(bus[0], note(5)) + '</div></td>'
      + '<td class="c-src"><a href="' + C.arms + a.slug + '/#' + a.id + '">' + T.source + '</a></td>'
      + '<td class="c-pick"><a class="btn-line btn--s" href="' + C.base + '?arm=' + a.id + '" data-choose>' + T.pick + '<span class="visually-hidden"> ' + esc((ZH && a.zh || a.mk) + ' ' + a.model) + '</span></a></td></tr>';
  }
  function pic(a) {
    if (!D) return '';
    var mode = view === 'table' ? 'r' : narrow.matches ? 'p' : 'c', key = mode + a.kind + '|' + a.axes + '|' + a.mm + '|' + a.kg;
    return pics[key] || (pics[key] = D.draw({ kind: C.keys[a.kind], axes: a.axes, reach_mm: a.mm, payload_kg: a.kg }, mode === 'r' ? { mode: 'row' } : mode === 'p' ? { mode: 'row', w: 104, h: 80 } : { mode: 'card' }));
  }
  function rowAt(k) {
    var a = shown[k], h = a.h || (a.h = rowHtml(a)), on = a.id === picked;
    h = '<tr data-i="' + k + '" aria-rowindex="' + (k + 2) + '"' + (on ? ' class="is-picked"' : a.id === target ? ' class="is-target"' : '') + h.slice(3).replace('<i class="c-pic"></i>', '<i class="c-pic">' + pic(a) + '</i>');
    return on ? h.replace(/data-choose(="")?>[^<]*</, 'data-choose aria-current="true">' + T.picked + '<') : h;          /* ="" in the rows that are read from the page */
  }

  /* ---------- what is on the screen ---------- */
  var rowH = 54, headH = 46, barH = 56, barsH = 0, from = -1, to = -1, later = 0, filling = 0, target = '';
  function barHeight() { barH = parseFloat(getComputedStyle(doc.body).getPropertyValue('--bar-h')) || 56; }
  function measure() {
    barHeight();
    if (view !== 'table' || !tbody.rows.length) return;
    rowH = tbody.rows[0].getBoundingClientRect().height || rowH;
    headH = thead.getBoundingClientRect().height || headH;
    barsH = V.offsetHeight - V.clientHeight;
    V.classList.toggle('is-wide', V.scrollWidth > V.clientWidth + 1);
    stop();
  }
  /* the list is a stop of the Tab key only where the arrow keys do something in it: the table, when it is wider than its place */
  function stop() { if (view === 'table' && V.classList.contains('is-wide')) V.tabIndex = 0; else V.removeAttribute('tabindex'); }
  /* until list.json is here the list is already as long as it will be, so that the browser can return to the place it left */
  function span() { return Math.min(tableN, library && !full && !failed ? Math.max(shown.length, C.total || 0) : shown.length); }
  function rows(a, b) {
    var keep = doc.activeElement && tbody.contains(doc.activeElement) ? doc.activeElement : null, tr = keep && keep.closest('tr'), at = tr ? $$('a, [tabindex]', tr).indexOf(keep) : -1, id = tr && tr.id, html = '';
    for (var k = a; k < b; k++) html += rowAt(k);
    tbody.innerHTML = html;
    from = a;
    to = b;
    if (id && (tr = doc.getElementById(id)) && tbody.contains(tr) && (keep = $$('a, [tabindex]', tr)[at])) keep.focus({ preventScroll: true });
  }
  function append(b) {
    for (var html = '', k = to; k < b; k++) html += rowAt(k);
    if (html) tbody.insertAdjacentHTML('beforeend', html);
    to = Math.max(to, b);
  }
  /* the table: the rows between from and to are in the page, and .armv is moved so that the right ones show.
     top: where .armw stood before this change, when the caller has read it; reading it here costs a layout */
  function place(force, top, soon) {
    if (view !== 'table') return;
    var n = Math.min(tableN, shown.length), all = headH + span() * rowH, vh = Math.min(all + barsH, window.innerHeight - barH) - barsH;
    if (top === undefined) top = W.getBoundingClientRect().top;
    var off = Math.min(Math.max(0, all - vh), Math.max(0, barH - top)), first = Math.floor(off / rowH);
    var last = first + Math.ceil(vh / rowH) + 1, over = soon ? 2 : 6, a = Math.min(n, Math.max(0, first - over)), b = Math.min(n, last + over);
    /* while the rows on the screen are among those in the page, only .armv moves */
    if (!force && from <= first && to >= Math.min(n, last)) a = from;
    /* soon: on a phone a typed letter shows its first rows at once and the rest a moment later */
    else if (soon && narrow.matches && b - a > 8) { rows(a, a + 8); filling = setTimeout(function () { append(b); }, 90); }
    else rows(a, b);
    V.scrollTop = off - a * rowH;
  }
  /* all rows are here again: the place that was kept for them is given up, unless the library itself is still on its way */
  function free() { if (!hold || !library || full || failed) { hold = 0; W.style.minHeight = ''; } }
  function tail(upTo) {
    var n = shown.length, more = $('.more:not(.more--end)', end), all = $('[data-all-shown]', end), every = more && $('[data-all-list]', more);
    if (!more) return;
    more.hidden = upTo >= n;
    $('[data-more-list]', more).textContent = fill(T.more, { n: num(n - upTo) });
    if (every) every.hidden = view !== 'table' || n - upTo <= STEP;
    all.hidden = upTo < n || n <= PAGE;
    all.textContent = all.textContent.replace(/\d[\d,]*/, num(n));
  }
  /* After a search, a filter or a sort the visitor has to see what it gave. When the head of the list lies above the lower edge of the shop bar,
     the page goes to it, at once: a smooth way back through thousands of rows shows nothing. When it is in view, nothing moves.
     An open keyboard leaves half the screen of a phone: then the first hit has to stand in what is left.
     top: where the list stood before the change, if that is known. True when the page moved */
  function toHead(top) {
    var eye = window.visualViewport, foot = eye ? eye.offsetTop + eye.height : window.innerHeight, keyboard = eye && eye.height * eye.scale < window.innerHeight - 120;
    if (top >= barH - 1 && !keyboard) return false;
    barHeight();
    var row = tbody.rows[0], hit = !shown.length ? 60 : view === 'table' ? headH + rowH : row ? row.offsetHeight : 0;
    top = (shown.length || !none ? W : none).getBoundingClientRect().top;
    if (top >= barH - 1 && !(keyboard && top + hit > foot)) return false;
    var head = $('.sortbar', page).getBoundingClientRect().top;          /* the line that says how many there are, unless the first hit then has no room */
    window.scrollTo(0, window.scrollY + (barH + top - head + hit > foot ? top : head) - barH);
    return true;
  }
  function draw(top, soon, home) {
    var n = shown.length, upTo = end && $('.more', end) ? Math.min(n, pageN) : n;
    clearTimeout(filling);
    cancelAnimationFrame(later);
    /* the table gets its whole length in one step. The browser must not take that for a shift and carry the page along with what stands under the list */
    root.style.overflowAnchor = view === 'table' ? 'none' : '';
    W.hidden = !n && !(pending && (view === 'table' || hold));          /* while the list is on its way, its place is kept */
    if (end) end.hidden = !n && !pending;
    if (none) none.hidden = !!n || pending;
    table.setAttribute('aria-rowcount', n + 1);
    if (view === 'table') {
      if (!measured && n) { rows(0, Math.min(n, 2)); measure(); measured = true; top = undefined; } else if (!measured) measure();
      W.style.minHeight = '';
      W.style.height = n || pending ? headH + span() * rowH + barsH + 'px' : '';
      if (home && toHead(n ? top : undefined)) top = undefined;
      place(true, top, soon);
      if (end) tail(Math.min(n, tableN));
      if (top !== undefined && !soon) later = requestAnimationFrame(function () { place(); });
      return;
    }
    stop();
    /* cards: the first ones at once, the rest of the page a moment later, so that a typed letter shows without waiting.
       When it is the same list once more, the page keeps its length until they are all back: whoever is far down in it would be thrown to its foot */
    W.style.height = '';
    W.style.minHeight = home ? '' : Math.max(hold, W.offsetHeight) + 'px';
    rows(0, Math.min(upTo, narrow.matches ? 6 : 15));
    tail(upTo);
    if (home) toHead(n ? top : undefined);
    filling = setTimeout(function step() {
      append(Math.min(upTo, to + 24));
      if (to < upTo) filling = setTimeout(step, 40); else free();
    }, 80);
  }
  /* an address with #id of an arm: the row may not be in the page yet */
  function seekTarget() {
    var id = '', k = -1;
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch (e) { /* a broken % in the address names no arm */ }
    target = byId[id] ? id : '';
    if (!target) return;
    shown.some(function (a, i) { return a.id === id && ((k = i), true); });
    if (k < 0) return;
    if (view === 'table') { if (k >= tableN) tableN = Math.ceil((k + 1) / STEP) * STEP, draw(); window.scrollTo(0, window.scrollY + W.getBoundingClientRect().top - barH + Math.max(0, k - 1) * rowH); return place(true); }
    clearTimeout(filling);
    pageN = Math.max(pageN, k + 1);
    rows(0, Math.min(shown.length, Math.max(pageN, k + 1)));
    tail(to);
    doc.getElementById(id).scrollIntoView({ block: 'center' });
  }

  /* ---------- search, filters, sort ---------- */
  var collate = window.Intl && Intl.Collator ? new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare : function (a, b) { return a < b ? -1 : a > b ? 1 : 0; };
  function label(name, value) {
    var m = name === 'maker' && makers.filter(function (x) { return x[2] === value; })[0];
    if (m) return ZH && m[1] || m[0];
    var b = $('[data-pick="' + name + '"] button[data-value="' + value + '"]');
    return b ? b.firstChild.nodeValue.trim() : value;
  }
  function asked(typed) { apply(typed, true); }          /* the visitor changed the search, a filter or the sort */
  function apply(typed, home) {
    var q = library && field ? field.value.trim() : '', base = A, i, k, a, fail, fails, cnt = FACETS.map(function () { return {}; }), out = [];
    var top = (measured || view !== 'table') && !W.hidden ? W.getBoundingClientRect().top : undefined;
    near = '';
    query = q;
    if (q) {
      if (!window.XLFind) finder();
      build();
      var hits = index ? index.find(q) : null;
      if (hits && !hits.length && (near = index.near(q))) hits = index.find(near) || [];
      if (hits) base = hits.map(function (h) { return byId[h.key]; }).filter(Boolean);
    }
    for (i = 0; i < base.length; i++) {
      a = base[i];
      fails = 0;
      for (k = 0; k < 7 && fails < 2; k++) if (sets[k].size && !sets[k].has(a.f[k])) { fails++; fail = k; }
      if (!fails) { out.push(a); for (k = 0; k < 7; k++) cnt[k][a.f[k]] = (cnt[k][a.f[k]] || 0) + 1; }
      else if (fails === 1) cnt[fail][a.f[fail]] = (cnt[fail][a.f[fail]] || 0) + 1;
    }
    if (sort === 'name' || sort === 'maker') out.sort(function (x, y) { return dir * collate(x.sk, y.sk); });
    else if (ORDER[sort]) out.sort(sorter(sort, dir));
    shown = out;
    if (home) pageN = PAGE;          /* another list starts with its first cards and rows again; the same list keeps them, also when the rest of it arrives */
    if (home && library && tableN > STEP) { tableN = STEP; rowsKept(); }
    var some = !!q || sets.some(function (s) { return s.size; }), n = out.length, part = library && failed, few = num(A.length);
    pending = library && (some && !full && !failed || !!q && !index);
    if (stateEl) {
      var lost = part || silent && !!q;
      $('p', stateEl).textContent = part ? fill(T.lost, { n: few }) : lost ? T.lost_find : pending ? T.loading : '';
      $$('button, a', stateEl).forEach(function (el) { el.hidden = !lost; });
      stateEl.hidden = !lost && !pending;
    }
    var head = n ? '' : part ? (q ? fill(T.part_q, { q: q, n: few }) : fill(T.part_f, { n: few })) : !base.length ? fill(T.none_q, { q: q }) : q ? fill(base.length === 1 ? T.none_both_1 : T.none_both, { n: num(base.length), q: near || q }) : T.none_f;
    if (result) {
      result.textContent = pending ? '' : library && !full && !some ? (failed ? fill(T.part, { n: few, total: num(C.total) }) : said) : !n ? head : near ? fill(T.near, { q: q, near: near }) : some ? (n === 1 ? T.found_1 : fill(T.found, { n: num(n) }))
        : library ? fill(T.count, { n: num(n), m: num(makers.length || $$('.armidx li').length) }) : n === 1 ? T.count_1 : fill(T.count_maker, { n: num(n) });
    }
    if (library) {
      counts = cnt;
      if (full) FACETS.forEach(function (name, f) { $$('#filters [data-pick="' + name + '"]').forEach(function (g) { tally(g, cnt[f]); }); });
      var dlg = doc.getElementById('makers');
      if (dlg && dlg.open) tally($('[data-makers]', dlg), cnt[0]);
      var chips = [];
      FACETS.forEach(function (name, f) { sets[f].forEach(function (v) { chips.push({ key: name, value: v, text: label(name, v) }); }); });
      if (TP.chips) TP.chips($('[data-picked]'), chips);
      if (TP.t) $$('[data-filter-n]').forEach(function (b) { b.textContent = chips.length ? TP.t('filters_n', { n: chips.length }) : TP.t('filters'); });
      var done = n === 1 ? T.show_1 : fill(T.show, { n: num(n) });
      if (filtersEl) filtersEl.dataset.done = done;
      $$('[data-armdone]').forEach(function (b) { b.textContent = done; });
      if (none && !n) {
        /* what was too much, the search or the filters, and only that is offered to be cleared */
        $('h2', none).textContent = head;
        $('p', none).textContent = part ? T.part_line : base.length ? T.none_f_line : T.none_q_line;
        $('[data-clear-all]', none).textContent = base.length ? T.clear_all : T.clear_search;
      }
      address(q);
    }
    draw(top, typed === true, home);
  }
  function tally(group, map) {
    if (!group || !TP.counts) return;
    var all = {};
    $$('button[data-value]', group).forEach(function (b) { if (b.dataset.value) all[b.dataset.value] = map[b.dataset.value] || 0; });
    TP.counts(group, all);
  }
  /* the address follows a moment later: browsers limit how often it may change */
  var addr = 0, next = null;
  function address(q) {
    var p = [];
    if (q) p.push('q=' + encodeURIComponent(q));
    FACETS.forEach(function (name, f) { if (sets[f].size) p.push(name + '=' + Array.from(sets[f]).map(encodeURIComponent).join(',')); });
    if (sort !== 'rel') p.push('sort=' + sort + (dir < 0 ? '-desc' : ''));
    next = window.location.pathname + (p.length ? '?' + p.join('&') : '') + window.location.hash;
    clearTimeout(addr);
    addr = setTimeout(written, 300);
  }
  function written() {
    clearTimeout(addr);
    if (next === null) return;
    try { history.replaceState(history.state, '', next); } catch (e) { /* a page opened from a file */ }
    next = null;
    window.dispatchEvent(new Event('popstate'));          /* site.js writes the language links again: the other language shows the same search */
  }
  function left() {
    written();
    if (library && view === 'cards') try { history.replaceState(Object.assign({}, history.state, { armCards: pageN, armLong: W.offsetHeight, armWide: window.innerWidth }), ''); } catch (e) { /* a page opened from a file */ }
  }
  window.addEventListener('pagehide', left);
  doc.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-language-link]')) written(); }, true);
  function sorted() {
    $$('th', thead).forEach(function (th) {
      var b = $('[data-sort]', th), on = b && (b.dataset.sort === sort || (sort === 'maker' && b.dataset.sort === 'name'));
      if (on) th.setAttribute('aria-sort', dir < 0 ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort');
    });
    var group = $('[data-pick="sort"]');
    if (group && TP.pick) $$('button', group).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.value === sort ? 'true' : 'false'); });
  }
  function press() {
    /* a maker chosen in the dialog that is not one of the known ones stands in the row as well */
    var line = $('.armfm .frow__v');
    if (line && makers.length) {
      $$('[data-extra]', line).forEach(function (b) { if (!sets[0].has(b.dataset.value)) b.remove(); });
      makers.forEach(function (m) {
        if (!sets[0].has(m[2]) || $('button[data-value="' + m[2] + '"]', line)) return;
        line.firstElementChild.insertAdjacentHTML('afterend', '<button type="button" class="fval" data-extra data-value="' + m[2] + '" aria-pressed="true">' + esc(ZH && m[1] || m[0]) + '</button>');
      });
      trim();
    }
    FACETS.forEach(function (name, f) { $$('[data-pick="' + name + '"]').forEach(function (g) { if (TP.pick) TP.pick(g, Array.from(sets[f])); }); });
  }

  /* ---------- all makers: the dialog behind the first row of filters ---------- */
  function makerList() {
    var box = $('[data-makers]');
    if (!box || !makers.length || (box.firstChild && box.closest('dialog').open)) return;
    box.innerHTML = makers.map(function (m) {
      return '<button type="button" class="fval" data-value="' + m[2] + '" aria-pressed="false" data-find="' + esc(simple(m.join(' '))) + '">' + esc(ZH && m[1] ? m[0].replace(/ \(.*/, '') : m[0]) + (ZH && m[1] ? ' <span>' + esc(m[1].replace(/（.*/, '')) + '</span>' : '') + ' <small></small></button>';
    }).join('');
    press();
  }
  function trim() {
    var line = $('.armfm .frow__v'), top = null;
    if (!line) return;
    $$('button', line).forEach(function (b) { b.inert = false; if (top === null) top = b.offsetTop; b.inert = !narrow.matches && b.offsetTop > top + 6; });
  }

  /* ---------- the note of a figure, and a text that does not fit its cell ---------- */
  var tip = doc.createElement('div'), tipFor = null;
  tip.className = 'armtip';
  tip.hidden = true;
  tip.setAttribute('role', 'tooltip');
  tip.id = 'armtip';
  doc.body.appendChild(tip);
  function show(el, text) {
    tipFor = el;
    tip.textContent = text;
    tip.hidden = false;
    var r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    tip.style.left = x + 'px';
    tip.style.top = (r.bottom + h + 12 > window.innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px';
  }
  function hide() { if (tipFor) { tipFor = null; tip.hidden = true; } }
  function hint(e) {
    var el = e.target.nodeType === 1 ? e.target : e.target.parentElement, an = el && el.closest('.an'), cell;
    if (an) { an.setAttribute('aria-describedby', 'armtip'); return show(an, $('small', an).textContent); }
    if (view !== 'table' || e.type === 'focusin' || !el) return hide();
    cell = el.closest('.c-name span, .c-name strong') || (el = el.closest('td.c-fl, td.c-bus, td.c-sup')) && el.firstElementChild;
    if (cell && (cell.scrollWidth > cell.clientWidth + 1 || cell.scrollHeight > cell.clientHeight + 3)) show(cell, cell.textContent); else hide();
  }
  ['mouseover', 'focusin', 'click'].forEach(function (kind) { tbody.addEventListener(kind, hint); });
  tbody.addEventListener('mouseleave', hide);
  tbody.addEventListener('focusout', hide);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });

  /* ---------- the arm of the order ---------- */
  var coming = false;
  function lead() {
    var o = order(), arm = o.arm, box = $('[data-armlead]'), line = $('[data-armlead-t]'), go = $('[data-armlead-go]'), pics = $('[data-armlead-pics]'), was = picked;
    picked = arm && arm.id ? arm.id : '';
    if (box) {
      if (!box.dataset.text) box.dataset.text = line.textContent;
      var based = !!(arm && o.base), no = !!arm && arm.basalt === 'no', names = !arm && o.want && o.want.length ? window.XLOrder.waiting(ZH ? 'zh' : 'en') : '';
      line.textContent = arm && arm.model ? firm(fill(no ? T.chosen_no : based ? T.chosen_base : T.chosen, { arm: TP.armName ? TP.armName(arm) : arm.model })) : names && TP.t ? TP.t('need_arm', { name: names }) : box.dataset.text;
      go.textContent = no && TP.t ? TP.t('notify') : based ? T.back_shop : T.pick_base;
      go.href = no ? C.base + '#notify' : based ? C.shop : C.base;
      go.hidden = !(arm && arm.model);
      pics.hidden = !(names && TP.thumb);
      pics.innerHTML = pics.hidden ? '' : o.want.slice(-3).map(function (x) { return TP.thumb(x.slug); }).join('');
      root.classList.toggle('arm-wait', !!names || (coming && !arm));          /* coming: the tool named in the address is being looked up */
      box.classList.toggle('is-set', !!names || !coming);
    }
    return was !== picked;
  }
  function choose(a) {
    if (!window.XLOrder || !a) return;
    try {
      window.XLOrder.setArm({ id: a.id, maker: a.mk, zh: a.zh, model: a.model, kind: C.keys[a.kind], axes: a.axes, kg: a.kg, mm: a.mm,
        flange: a.flZh && a.flZh !== a.fl ? { en: a.fl, zh: a.flZh } : a.fl, basalt: { y: 'yes', p: 'plate', n: 'no' }[a.b] || 'ask' });
    } catch (e) { /* the link leads on with ?arm= */ }
  }
  tbody.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[data-choose]');
    if (e.target.closest && e.target.closest('a')) left();
    if (link) choose(byId[link.closest('tr').id]);
  });
  /* a row that gets the focus is brought into view by the page, not by .armv */
  tbody.addEventListener('focusin', function (e) {
    var tr = e.target.closest('tr'), k = tr ? +tr.dataset.i : NaN;
    if (view !== 'table' || isNaN(k)) return;
    var top = W.getBoundingClientRect().top, vh = V.clientHeight, off = Math.min(Math.max(0, headH + span() * rowH - vh), Math.max(0, barH - top));
    var y = k * rowH - off, room = Math.min(vh, window.innerHeight - Math.max(top, barH)) - headH;
    if (y < 0) window.scrollBy(0, y); else if (y + rowH > room) window.scrollBy(0, y + rowH - room);
    if (y < 0 || y + rowH > room) place();          /* at once: the next Tab needs the rows that follow */
    var cell = e.target.closest('td:not(.c-pick)');          /* sideways the browser does nothing for a figure that is partly in view, and it may be the part under a fixed column */
    if (!cell) { V.scrollLeft = 0; return; }          /* "Choose" always stands at the right edge. Beside it one has to see whether Basalt supports the arm */
    var v = V.getBoundingClientRect(), r = e.target.getBoundingClientRect(), left = v.left + tr.cells[0].offsetWidth + 6, right = v.right - tr.cells[tr.cells.length - 1].offsetWidth - 6;
    if (r.left < left) V.scrollLeft -= left - r.left; else if (r.right > right) V.scrollLeft += Math.min(r.right - right, r.left - left);
  });

  /* ---------- an arm entered by hand ---------- */
  var own = $('[data-own]');
  function wrong(key, text) {
    var input = doc.getElementById(key);
    doc.getElementById(key + '-err').textContent = text;
    if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    return text ? input : null;
  }
  if (own) {
    own.addEventListener('submit', function (e) {
      e.preventDefault();
      var model = own.elements.model.value.trim(), hole = own.elements.flange.value, kg = amount(own.elements.kg.value, ['kg', 'kgs', '公斤', '千克']);
      var bad = wrong('own-model', model ? '' : T.own_no_model), bad2 = wrong('own-kg', kg === null || (kg > 0 && kg <= 5000) ? '' : T.own_no_kg);
      if (bad || bad2) return (bad || bad2).focus();
      if (!window.XLOrder) return;
      /* the order keeps the hole pattern as it was chosen (80-6-M8) and knows what Basalt takes */
      try { if (window.XLOrder.setArm({ own: true, model: model, flange: hole, kg: kg }) !== false) window.location.href = C.base; } catch (x) { /* the order cannot be kept */ }
    });
    doc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-open="own"]'), q = field && library ? field.value.trim() : '', arm = order().arm;
      if (!b || own.elements.model.value) return;
      if (q) own.elements.model.value = q;
      else if (arm && arm.own) {          /* the arm that was entered before, to complete or correct it */
        own.elements.model.value = arm.model;
        own.elements.kg.value = arm.kg || '';
        own.elements.flange.value = arm.flange || '';
        if (own.elements.flange.selectedIndex < 0) own.elements.flange.value = 'other';
      }
    }, true);
  }

  /* …/arms/#own opens the entry by hand: the base page leads here when a figure of it is missing */
  function openOwn() {
    var b = window.location.hash === '#own' && $('[data-open="own"]');
    if (!b) return;
    try { history.replaceState(history.state, '', window.location.pathname + window.location.search); } catch (e) { /* a page opened from a file */ }
    b.click();
  }

  /* ---------- paper: the whole table, also when the page shows cards. The library holds its first 200 rows, a maker's page all of them ---------- */
  var PAPER = 200, paper = false, stood = null;
  function print() {
    paper = true;
    /* the page is shorter while the sheets are made. Afterwards it stands where it stood, and so does the focus. Two prints in a row: the first place counts.
       A card on a phone has its true height only once it has been in view, so the first card in the window is remembered with its place */
    var at = doc.activeElement, tr = at && tbody.contains(at) && at.closest('tr');
    var eye = view === 'cards' && $$('tr[data-i]', tbody).filter(function (x, i, all) { return i === all.length - 1 || x.getBoundingClientRect().bottom > barH; })[0];
    if (!stood) stood = { y: window.scrollY, row: eye ? eye.id : '', top: eye ? eye.getBoundingClientRect().top : 0, id: tr ? tr.id : '', nth: tr ? $$('a, [tabindex]', tr).indexOf(at) : -1 };
    var n = library ? Math.min(shown.length, PAPER) : shown.length, line = $('[data-armprint]'), was = view;
    if (line) line.textContent = n < shown.length ? fill(T.print_part, { n: num(n), total: num(shown.length) }) : '';
    clearTimeout(filling);
    root.dataset.armview = view = 'table';
    W.style.height = W.style.minHeight = '';
    rows(0, n);
    V.scrollTop = 0;
    view = was;
  }
  function settle(was) { var tr = was.row && doc.getElementById(was.row); if (tr) window.scrollBy(0, tr.getBoundingClientRect().top - was.top); }
  function printed() {
    var was = stood, tr, at;
    paper = false;
    stood = null;
    root.dataset.armview = view;
    measured = false;
    draw();
    if (!was) return;
    if (view === 'cards') { clearTimeout(filling); append(end && $('.more', end) ? Math.min(shown.length, pageN) : shown.length); free(); }
    window.scrollTo(0, was.y);
    place(true);
    if (view === 'cards') { settle(was); requestAnimationFrame(function () { requestAnimationFrame(function () { settle(was); }); }); }          /* the cards that come into view then get their heights */
    tr = was.id && doc.getElementById(was.id);
    at = tr && tbody.contains(tr) && $$('a, [tabindex]', tr)[was.nth];
    if (at) at.focus({ preventScroll: true });
  }
  window.addEventListener('beforeprint', print);
  window.addEventListener('afterprint', printed);

  /* ---------- what the visitor does ---------- */
  doc.addEventListener('xl-pick', function (e) {
    var name = e.detail.name, f = FACETS.indexOf(name);
    if (name === 'view') {
      view = e.detail.value === 'cards' ? 'cards' : 'table';
      root.dataset.armview = view;
      try { localStorage.setItem('xl-armview', view); } catch (x) { /* not remembered */ }
      measured = false;
      V.scrollTop = 0;
      return draw();
    }
    if (name === 'sort') { sort = e.detail.value || 'rel'; dir = 1; sorted(); return asked(); }
    if (f < 0) return;
    if (!e.detail.values.length) sets[f].clear();
    else $$('button[data-value]', e.target).forEach(function (b) { if (b.dataset.value) sets[f][b.getAttribute('aria-pressed') === 'true' ? 'add' : 'delete'](b.dataset.value); });
    press();
    asked();
  });
  doc.addEventListener('xl-chip', function (e) {
    var d = e.detail, f = FACETS.indexOf(d.key);
    if (d.all) sets.forEach(function (s) { s.clear(); }); else if (f >= 0) sets[f].delete(d.value);
    press();
    asked();
  });
  doc.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target : e.target.parentElement, b;
    if (!el) return;
    if ((b = el.closest('[data-sort]'))) {
      var key = b.dataset.sort;
      if (sort === key || (sort === 'maker' && key === 'name')) dir = -dir; else { sort = key; dir = 1; }
      sorted();
      return asked();
    }
    if ((b = el.closest('[data-clear-all]')) && b.textContent === T.clear_search) { field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true })); return field.focus(); }
    if (b) return void $('[data-picked]').dispatchEvent(new CustomEvent('xl-chip', { bubbles: true, detail: { all: true } }));
    if (el.closest('[data-open="makers"]') && counts) { if (!$('[data-makers]').firstChild) makerList(); tally($('[data-makers]'), counts[0]); $('#mk-q').value = ''; seek(); return; }
    if (el.closest('[data-armretry]')) return retry();
    if ((b = el.closest('[data-more-list], [data-all-list]'))) {
      var had = Math.min(shown.length, view === 'table' ? tableN : pageN);
      if (view === 'table') {
        tableN = b.hasAttribute('data-all-list') ? Infinity : tableN + STEP;
        rowsKept();
        draw();
      } else {
        clearTimeout(filling);
        pageN += 96;
        append(Math.min(shown.length, pageN));
        tail(to);
      }
      var row = $('tr[data-i="' + had + '"] a[data-choose]', tbody);
      if (row) row.focus({ preventScroll: view === 'table' });
    }
  });
  function seek() {
    var box = $('[data-makers]'), q = simple($('#mk-q').value), any = false;
    $$('button', box).forEach(function (b) { b.hidden = !!q && b.dataset.find.indexOf(q) < 0; any = any || !b.hidden; });
    $('[data-makers-none]').hidden = any;
  }
  if ($('#mk-q')) $('#mk-q').addEventListener('input', seek);
  /* While the field of the bar has the focus, the browser keeps the caret below the scroll padding of the page (116px, toolplace.css): the field
     stands above it, so every letter would move the page up by 98 pixels */
  if (field) ['focus', 'blur'].forEach(function (kind) { field.addEventListener(kind, function () { root.style.scrollPaddingTop = kind === 'focus' ? '0px' : ''; }); });
  function typing() { if (field.value.trim() !== query) asked(true); }          /* a space asks for nothing new */
  if (field && library) {
    field.addEventListener('compositionstart', function () { composing = true; });
    field.addEventListener('compositionend', function () { composing = false; typing(); });
    field.addEventListener('input', function (e) { if (!composing && !e.isComposing) typing(); });
    field.form.addEventListener('submit', function (e) { 
      e.preventDefault();
      asked();
      /* Enter leads to what was found: the head of the list says how many there are, and Tab goes on from there. It also closes the keyboard of a phone */
      if (shown.length && heading && !pending) heading.focus({ preventScroll: true }); else if (narrow.matches) field.blur();
    });
  } else if (field) {
    /* on a maker's page the field leads to the library, and so do the words it offers */
    var often = $('[data-often]', field.form);
    if (often) often.addEventListener('click', function (e) { var a = e.target.closest('a'); if (a) { e.stopPropagation(); window.location.href = a.href; } }, true);
  }
  window.addEventListener('scroll', function () { hide(); place(); }, { passive: true });
  V.addEventListener('scroll', function () { hide(); place(); }, { passive: true });
  /* Another window or other fonts: the table is measured and drawn anew. The cards stay as they are. On a phone this happens each time the bar of the
     browser goes or comes, in the middle of a scroll */
  function refit() { trim(); barHeight(); if (view === 'table') { measured = false; draw(); } }
  var waiting = 0;
  window.addEventListener('resize', function () { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(refit); });
  /* A phone that is turned: the drawings of the cards have another size there (pic). Only they are exchanged. The rows, the place in the list and the
     focus stay. Not while the page is printed: a sheet is wider than a phone, and the table for it has the small drawings. Safari before 14 has no such event */
  function turned() {
    if (view === 'table' || paper) return;
    $$('tr[data-i]', tbody).forEach(function (tr) { var box = $('.c-pic', tr), a = shown[+tr.dataset.i]; if (box && a) box.innerHTML = pic(a); });
  }
  if (narrow.addEventListener) narrow.addEventListener('change', turned);
  window.addEventListener('xl-order', function () { if (lead()) draw(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted && lead()) draw(); });

  /* ---------- start: the address, the rows of the page, then the whole list ---------- */
  var P = new URLSearchParams(window.location.search), want = P.get('sort') || '', tool = P.get('tool');
  /* "Add to cart" without an arm leads here with ?tool=: the tool joins those that wait in the order until arm and base are chosen */
  coming = !!tool && /^[a-z0-9-]+$/.test(tool) && !!window.XLOrder && ![].concat(order().want || [], order().items || []).some(function (x) { return x.slug === tool; });
  if (library) {
    /* other pages write ?base=yes, the list and its buttons have y, p, n and a */
    FACETS.forEach(function (name, f) { (P.get(name) || '').split(',').forEach(function (v) { if (name === 'base') v = v.charAt(0); if (v && (name === 'maker' ? /^[a-z0-9-]+$/.test(v) : /^[\w.-]+$/.test(v) && $('#filters [data-pick="' + name + '"] button[data-value="' + v + '"]'))) sets[f].add(v); }); });
    if (/^(maker|name|kind|axes|kg|mm|mass|rep|ok)(-desc)?$/.test(want)) { sort = want.replace('-desc', ''); dir = /-desc$/.test(want) ? -1 : 1; }
    press();
  }
  var views = $('[data-pick="view"]');
  if (views) $$('button', views).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.value === view ? 'true' : 'false'); });
  if (library) makers = ofPage();
  take(harvest());
  lead();
  sorted();
  trim();
  apply();
  seekTarget();
  window.addEventListener('hashchange', function () { seekTarget(); openOwn(); });
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(refit);
  if (library) fetchList();
  if (window.location.hash === '#own') setTimeout(openOwn);          /* toolplace.js listens by then */
  if (coming) {
    fetch(C.catalog).then(function (r) { return r.ok ? r.json() : null; }).then(function (cat) {
      var t = cat && (cat.tools || []).filter(function (x) { return x.id === tool; })[0];
      coming = false;
      if (t) window.XLOrder.put({ slug: t.id, level: t.level, status: t.status, en: t.name.en, zh: t.name.zh }, 1);
      lead();
    }).catch(function () { coming = false; lead(); });
  }
})();
