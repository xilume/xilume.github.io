/* /toolplace/: search, job chips and the two views of the wall. */
(function () {
  'use strict';
  var d = document, zh = TP.zh, reduce = TP.reduce, $ = TP.$, $$ = TP.$$;

  /* ---------- the wall: product or robot view, search, arm ---------- */
  var wall = $('[data-wall]');
  if (wall) {
    var cards = $$('[data-words]', wall), briefs = $$('.rail [data-words]'), q = $('[data-q]'), jobs = $$('[data-job]'), out = $('[data-found]'), none = $('[data-none]');
    var said = out ? out.textContent : '';
    $$('[data-see]').forEach(function (b) {
      b.addEventListener('click', function () {
        var robot = b.getAttribute('data-see') === 'robot';
        $$('[data-see]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        $$('.twin', wall).forEach(function (t, i) { TP.load(t); setTimeout(function () { t.classList.toggle('is-robot', robot); TP.moving(t); }, reduce ? 0 : i * 70); });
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
        try { sessionStorage.setItem('xl-job', text.trim()); } catch (e) { /* private mode */ }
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
})();
