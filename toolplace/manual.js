/* /toolplace/manual/: the contents follow the reader. Beside the text a mark moves down the list; on a small screen one row names the part being read.
   On a small screen the parts about making a tool are folded: a tap opens one, and so does every link that leads to it. */
(function () {
  'use strict';
  var d = document, toc = d.querySelector('.mn-toc'), drop = d.querySelector('.mn-drop'), here = d.querySelector('[data-here]');
  if (!toc || !drop) return;
  var parts = [].slice.call(d.querySelectorAll('.mn-part')), lists = [toc, drop], now = '', due = false;
  var folds = [].slice.call(d.querySelectorAll('[data-fold]')), group = d.querySelector('.mn-group'), phone = window.matchMedia('screen and (max-width: 900px)');
  var mark = toc.appendChild(d.createElement('i'));
  mark.className = 'mn-toc__mark';
  mark.setAttribute('aria-hidden', 'true');

  /* ---- the folded half. Which parts are open is kept with this visit of the page, so Back and a reload find the same height ---- */
  function box(part) { return part && part.querySelector('details'); }
  function keep() {
    var state = Object.assign({}, history.state);
    state.open = folds.filter(function (p) { return box(p) && box(p).open; }).map(function (p) { return p.id; });
    history.replaceState(state, '');
  }
  function fold(paper) {
    var small = phone.matches && !paper, open = (history.state && history.state.open) || [];
    group.hidden = !small;
    folds.forEach(function (p) {
      var b = box(p), head;
      if (small === !!b) return;
      p.classList.toggle('is-fold', small);
      if (!b) {
        b = d.createElement('details');
        head = b.appendChild(d.createElement('summary'));
        head.appendChild(p.firstElementChild);
        while (p.firstChild) b.appendChild(p.firstChild);
        b.open = open.indexOf(p.id) > -1;
        b.addEventListener('toggle', keep);
        p.appendChild(b);
      } else {
        p.appendChild(b.firstElementChild.firstElementChild);
        while (b.children[1]) p.appendChild(b.children[1]);
        b.remove();
      }
    });
  }
  function reach(hash, jump) {
    var part = hash.length > 1 && d.getElementById(hash.slice(1)), b = box(part);
    if (!b) return;
    b.open = true;
    if (jump) part.scrollIntoView();
  }
  fold();
  reach(location.hash, true);                                        /* the browser went there before the parts above were folded */
  phone.addEventListener('change', function () { fold(); });
  window.addEventListener('hashchange', function () { reach(location.hash, true); });
  window.addEventListener('beforeprint', function () { fold(true); });          /* on paper nothing is folded */
  window.addEventListener('afterprint', function () { fold(); });

  /* ---- the contents ---- */
  function place() {
    var a = toc.querySelector('[aria-current]'), top;
    if (!a || !a.offsetParent) return;
    top = a.getBoundingClientRect().top - toc.getBoundingClientRect().top + toc.scrollTop;
    mark.style.height = a.offsetHeight + 'px';
    mark.style.transform = 'translateY(' + top + 'px)';
    /* a short window: keep the marked line inside the list */
    if (top < toc.scrollTop || top + a.offsetHeight > toc.scrollTop + toc.clientHeight) toc.scrollTop = top - toc.clientHeight / 2;
  }
  function read() {
    due = false;
    var line = 60 + window.innerHeight * 0.3, on = parts[0];
    parts.forEach(function (p) { if (p.getBoundingClientRect().top <= line) on = p; });
    if (window.innerHeight + window.scrollY >= d.documentElement.scrollHeight - 2) on = parts[parts.length - 1];
    if (on.id === now) return;
    now = on.id;
    lists.forEach(function (list) {
      [].forEach.call(list.querySelectorAll('a'), function (a) {
        if (a.getAttribute('href') === '#' + now) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
      });
    });
    here.textContent = on.querySelector('h2').textContent;
    place();
  }
  function soon() { if (!due) { due = true; requestAnimationFrame(read); } }
  window.addEventListener('scroll', soon, { passive: true });
  window.addEventListener('resize', function () { soon(); place(); });
  window.addEventListener('load', place);
  read();

  /* the small-screen row closes after a choice, a tap beside it, or Escape */
  drop.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a) { reach(a.hash); drop.open = false; }
  });
  d.addEventListener('click', function (e) { if (drop.open && !drop.contains(e.target)) drop.open = false; });
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !drop.open) return;
    drop.open = false;
    drop.querySelector('summary').focus();
  });
})();
