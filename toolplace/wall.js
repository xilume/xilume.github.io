/* /toolplace/: the first screen, the finder (search, job chips, the two views), the wall that follows it, and the free place on it.
   The search words and the view are kept in the address (?q=, &view=robot), so Back, reload and the language link keep them.
   Without this file the page shows every tool and every brief. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, reduce = TP.reduce, $ = TP.$, $$ = TP.$$;

  /* ---------- the first screen: every tool is built once, from the mount down (wall.css has the rest) ---------- */
  var row = $('.th__row');
  function build() {
    var wait = [], begun = false;
    function go() {
      if (begun) return;
      begun = true;
      row.classList.add('is-on');
      setTimeout(function () { row.classList.remove('is-on'); row.classList.add('is-done'); }, 760);
    }
    $$('.ht .twin', row).forEach(function (t) {
      var a = $('.twin__a', t);
      if (!a.offsetParent) return;          /* a phone shows three of the five, and no points before somebody asks for them */
      wait.push(a);
      if (TP.wide) wait.push(TP.load(t));
    });
    Promise.all(wait.map(function (i) { return i.decode ? i.decode().catch(function () { /* a picture that fails holds nothing up */ }) : null; }))
      .then(function () { requestAnimationFrame(function () { requestAnimationFrame(go); }); });          /* the page is on screen before it starts */
    setTimeout(go, 1000);
  }
  if (row && !reduce && matchMedia('(scripting: enabled)').matches) {
    if (d.prerendering) d.addEventListener('prerenderingchange', build, { once: true }); else build();
  }

  /* ---------- the free place: a file can be chosen as well as dropped, and goes along to Publish the same way ---------- */
  var place = $('[data-carry]'), pick = $('[data-pick]'), file = $('[data-file]');
  if (window.XLCarry && place && pick && file) {
    pick.hidden = false;
    pick.addEventListener('click', function () { file.value = ''; file.click(); });
    file.addEventListener('change', function () {
      function go() { location.href = place.getAttribute('data-carry'); }
      if (file.files[0]) (window.indexedDB ? window.XLCarry.put(file.files[0]) : Promise.reject()).then(go, go);
    });
  }

  var wall = $('[data-wall]'), q = $('[data-q]');
  if (!wall || !q) return;
  var form = q.form, clear = $('[data-clear]'), out = $('[data-found]'), none = $('[data-none]');
  var jobs = $$('[data-job]'), views = $$('input[name="view"]', form), panels = $$('.wf', wall), notes = $$('[data-note]');
  var said = out.textContent, tall = $('.wc--tall', wall);
  var title = none.insertBefore(d.createElement('h3'), none.firstChild);          /* the headline of the panel for "no tool"; empty, it would be a heading without words */
  title.className = 't-h2';

  /* ---------- words ---------- */
  var CJK = /[\u3400-\u9fff]/, END = /^(s|es|ed|ing|er|ers|ting|ning)$/;
  /* small words carry no job; a search made only of them shows everything */
  var STOP = ['a', 'an', 'the', 'to', 'of', 'and', 'or', 'with', 'for', 'in', 'on', 'at', 'my', 'me', 'our', 'some', 'it', 'i', 'we', 'is', 'that', 'this', 'can', 'do', 'does',
    'want', 'need', 'looking', 'find', 'get', 'robot', 'robots', 'robotic', 'arm', 'arms', 'cobot', 'tool', 'tools'];
  var SOFT = ['机械臂', '机械手臂', '机器人', '协作臂', '有没有', '我想', '我要', '想要', '需要', '帮我', '怎么', '可以', '一个', '一把', '什么', '的', '吗', '呢', '让', '给', '请', '要', '想', '能', '用', '把', '找', '有'];
  function norm(s) {
    s = String(s || '');
    if (s.normalize) s = s.normalize('NFKC');
    return s.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u3400-\u9fff]+/g, ' ').trim();
  }
  var any = (q.getAttribute('data-any') || '').split('|').map(norm).filter(Boolean).sort(function (a, b) { return b.length - a.length; });
  var anyLatin = new RegExp('\\b(' + any.filter(function (w) { return !CJK.test(w); }).join('|') + ')\\b', 'g');
  var anyCjk = any.filter(function (w) { return CJK.test(w); });
  function item(el) {
    var words = el.getAttribute('data-words').split('|').map(norm).filter(Boolean), parts = [];
    words.forEach(function (w) { if (!CJK.test(w)) w.split(' ').forEach(function (p) { if (parts.indexOf(p) < 0) parts.push(p); }); });
    return { el: el, key: el.getAttribute('data-tool'), next: el.hasAttribute('data-next'), words: words, parts: parts, joined: words.map(function (w) { return w.replace(/ /g, ''); }) };
  }
  var cards = $$('.wc', wall).map(item), briefs = $$('.rail .rb').map(item), every = cards.concat(briefs);
  /* how well does this tool answer the word? 0 is not at all. Latin words match from their start ("screw" finds "screwdriver",
     "screwdrivers" finds it too). A Chinese sentence has no spaces: a tool matches when one of its words is in the sentence, or the
     other way round, and the longest word that matches counts, so "抓取零件" finds what picks parts up and not what only has parts. */
  function score(it, t) {
    if (!CJK.test(t)) {
      /* a whole word counts more than its first letters, so "paint a car" is not answered by "carve" */
      if (it.parts.some(function (p) { return p === t || (p.length > 3 && t.indexOf(p) === 0 && END.test(t.slice(p.length))); }) || it.joined.indexOf(t) >= 0) return 1;
      return it.parts.some(function (p) { return p.indexOf(t) === 0; }) || it.joined.some(function (w) { return w.indexOf(t) === 0; }) ? 0.5 : 0;
    }
    var best = 0;
    it.words.forEach(function (w) {
      if (!CJK.test(w)) return;
      var v = w === t ? w.length + 0.5 : w.indexOf(t) >= 0 ? t.length : (w.length > 1 ? t.indexOf(w) >= 0 : t.indexOf(w) === 0 && t.length < 4) ? w.length : 0;
      if (v > best) best = v;
    });
    return best;
  }
  function has(it, t) { return score(it, t) > 0; }
  /* one wrong, missing, extra or swapped letter */
  function near(a, b) {
    var la = a.length, lb = b.length, i = 0;
    if (Math.abs(la - lb) > 1) return false;
    while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  function mend(t) {
    if (CJK.test(t) || t.length < 5 || every.some(function (it) { return has(it, t); })) return t;
    var found = '';
    every.some(function (it) { return it.parts.some(function (p) { if (p.length > 3 && near(t, p)) { found = p; return true; } return false; }); });
    return found || t;
  }
  function soft(t) {
    if (!CJK.test(t)) return t.length < 2 || STOP.indexOf(t) >= 0;          /* one letter names no job */
    SOFT.forEach(function (w) { t = t.split(w).join(''); });
    return !t;
  }
  function terms(text) {
    var s = norm(text).replace(anyLatin, ' ');
    anyCjk.forEach(function (w) { s = s.split(w).join(' '); });
    return s.split(' ').filter(function (t) { return t && !soft(t); }).map(mend);
  }

  /* ---------- what is shown ---------- */
  function quote(text, most) {
    text = text.replace(/\s+/g, ' ').trim();
    return '\u201c' + (text.length > most ? text.slice(0, most).trim() + '\u2026' : text) + '\u201d';
  }
  function count(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  var NUMBER = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  /* the result in one line: how many, that they are coming next, and a way to the open briefs that match as well */
  function tell(n, m, next, name) {
    var parts = [], a;
    if (m) { a = d.createElement('a'); a.href = '#briefs'; a.textContent = zh ? m + ' 项公开征集' : count(m, 'open brief', 'open briefs'); }
    if (zh) {
      parts.push(name + '：' + n + ' 把工具' + (next ? '，即将推出' : ''));
      if (m) parts.push('，另有 ', a);
    } else if (m) parts.push(count(n, 'tool', 'tools') + (next ? ', coming next, and ' : ' and '), a, ' for ' + name);
    else parts.push(count(n, 'tool', 'tools') + ' for ' + name + (next ? ', coming next' : ''));
    out.textContent = '';
    parts.forEach(function (p) { out.appendChild(typeof p === 'string' ? d.createTextNode(p) : p); });
  }
  function find() {
    var text = q.value, want = terms(text), on = want.length > 0;
    /* the tools that answer most of the words stay; a search made of small words only shows everything */
    var top = 0;
    every.forEach(function (it) { it.sum = want.reduce(function (sum, t) { return sum + score(it, t); }, 0); if (it.sum > top) top = it.sum; });
    var hit = function (it) { return !on || (top > 0 && it.sum === top); };
    var n = 0, m = 0, next = true, last = null;
    cards.forEach(function (c) { var ok = hit(c); c.el.hidden = !ok; c.el.classList.remove('is-last'); if (ok) { n++; last = c; if (!c.next) next = false; } });
    briefs.forEach(function (b) { b.ok = hit(b); b.el.classList.toggle('is-off', !b.ok); if (b.ok) m++; });
    /* the grid stays full: one tool gets its card text beside it, two and four stand in pairs, an odd one on a phone takes the row */
    var long = !!tall && !tall.hidden && n > 1;
    if (n > 0 && n < cards.length) wall.setAttribute('data-n', n); else wall.removeAttribute('data-n');
    wall.classList.toggle('is-long', long);
    if (n % 2 === 1 && !long && last) last.el.classList.add('is-last');
    panels.forEach(function (p) { p.hidden = !(n === 1 && n < cards.length && last.key === p.getAttribute('data-for')); });
    wall.hidden = n === 0;
    none.hidden = n > 0;
    out.parentNode.classList.toggle('is-none', n === 0);
    out.parentNode.classList.toggle('is-one', n === 1);
    clear.hidden = !text;
    jobs.forEach(function (b) { b.setAttribute('aria-pressed', String(on && norm(b.getAttribute('data-job')) === norm(text))); });
    if (!on) { if (out.textContent !== said) out.textContent = said; return; }
    if (n) { tell(n, m, next, quote(text, 40)); return; }
    var name = quote(text, 24);
    out.textContent = title.textContent = m
      ? (zh ? '还没有' + name + '的工具，有\u00a0' + m + '\u00a0项\u200b公开征集\u200b与它相关' : 'No tool for ' + name + ' yet. ' + NUMBER[m] + (m === 1 ? ' open brief matches.' : ' open briefs match.'))
      : (zh ? '还没有' + name + '的工具\u200b或征集' : 'No tool or brief for ' + name + ' yet');
    $$('[data-brief]', none).forEach(function (r) { r.hidden = !briefs.some(function (b) { return b.ok && b.key === r.getAttribute('data-brief'); }); });
    $('[data-none-briefs]', none).hidden = !m;
    $('.btn', $('[data-none-ask]', none)).className = m ? 'btn btn--line' : 'btn btn--ink';
  }

  /* ---------- the two views ---------- */
  function robot() { return views.some(function (v) { return v.checked && v.value === 'robot'; }); }
  function see(quick) {
    var on = robot(), i = 0;
    wall.classList.toggle('is-still', !!quick);
    notes.forEach(function (p) { p.hidden = (p.getAttribute('data-note') === 'robot') !== on; });
    $$('.twin', wall).forEach(function (t) {
      if (on) TP.load(t);
      if (quick || reduce || t.closest('[hidden]')) { t.classList.toggle('is-robot', on); return; }
      setTimeout(function () { t.classList.toggle('is-robot', on); TP.moving(t); }, i++ * 45);
    });
    cards.forEach(function (c) {
      if (!c.href) c.href = c.el.getAttribute('href');
      c.el.setAttribute('href', c.href + (on ? '?view=robot' : ''));
    });
  }

  /* ---------- the address ---------- */
  var later = 0;
  function address() {
    clearTimeout(later);
    var p = new URLSearchParams(location.search), text = q.value.trim();
    if (text) p.set('q', text); else p.delete('q');
    if (robot()) p.set('view', 'robot'); else p.delete('view');
    var s = p.toString();
    try { history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) { return; }          /* a file opened from disk */
    window.dispatchEvent(new Event('popstate'));          /* site.js then writes the new address into the language link */
  }
  function read() {
    var p = new URLSearchParams(location.search), want = p.get('view') === 'robot';
    q.value = (p.get('q') || '').slice(0, 80);
    views.forEach(function (v) { v.checked = (v.value === 'robot') === want; });
    find();
    see(true);
  }

  /* ---------- controls ---------- */
  q.addEventListener('input', function () { find(); clearTimeout(later); later = setTimeout(address, 250); });
  q.addEventListener('keydown', function (e) { if (e.key === 'Escape' && q.value) { e.preventDefault(); q.value = ''; find(); address(); } });
  form.addEventListener('submit', function (e) { e.preventDefault(); find(); address(); out.focus(); });
  clear.addEventListener('click', function () { q.value = ''; find(); address(); q.focus(); });
  jobs.forEach(function (b) {
    b.addEventListener('click', function () {
      q.value = b.getAttribute('aria-pressed') === 'true' ? '' : b.getAttribute('data-job');
      find(); address();
    });
  });
  views.forEach(function (v) { v.addEventListener('change', function () { see(false); address(); }); });
  /* the words go with the visitor into the request form */
  $('.btn', $('[data-none-ask]', none)).addEventListener('click', function () { try { sessionStorage.setItem('xl-job', q.value.trim()); } catch (e) { /* private mode */ } });
  /* "Find a tool" lands in the search field; so does "/". On a touch screen the keyboard would cover the tools, so there the page only moves */
  var fine = matchMedia('(pointer: fine)').matches;
  function go(typed) { if (fine || typed) q.focus({ preventScroll: true }); form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
  $$('a[href="#find"]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); go(false); }); });
  d.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable) return;
    e.preventDefault(); go(true);
  });

  read();
  /* a link that brings a search (from the 404 page, from a colleague) opens at its result. Back and reload keep the place the visitor left */
  var visit = window.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (q.value && !location.hash && visit && visit.type === 'navigate') form.scrollIntoView({ behavior: 'auto', block: 'start' });
  /* the browser moves focus to the target after this file has run */
  window.addEventListener('load', function () { if (fine && location.hash === '#find') q.focus({ preventScroll: true }); });
  /* coming back from a tool page, or the language link: the address says what to show */
  window.addEventListener('pageshow', function (e) { if (e.persisted) read(); });
})();
