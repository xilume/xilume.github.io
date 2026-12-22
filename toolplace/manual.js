/* /toolplace/manual/: the contents follow the reader. Beside the text a mark moves down the list; on a small screen one row names the part being read. */
(function () {
  'use strict';
  var d = document, toc = d.querySelector('.mn-toc'), drop = d.querySelector('.mn-drop'), here = d.querySelector('[data-here]');
  if (!toc || !drop) return;
  var parts = [].slice.call(d.querySelectorAll('.mn-part')), lists = [toc, drop], now = '', due = false;
  var mark = toc.appendChild(d.createElement('i'));
  mark.className = 'mn-toc__mark';
  mark.setAttribute('aria-hidden', 'true');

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
  drop.addEventListener('click', function (e) { if (e.target.closest('a')) drop.open = false; });
  d.addEventListener('click', function (e) { if (drop.open && !drop.contains(e.target)) drop.open = false; });
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !drop.open) return;
    drop.open = false;
    drop.querySelector('summary').focus();
  });
})();
