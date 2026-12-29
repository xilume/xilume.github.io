/* The design guide: its folds and its checklist.

   Folds      <details class="gd-fold">. The browser opens and closes them, finds text inside them and opens the one that holds it.
              This script adds two things: an address with the id of a fold, or of anything inside one, opens that fold; and on paper
              every fold is open (for browsers that cannot do that from the style sheet), closed again afterwards as it was.
   Checklist  the ticks stay in this browser under one key and go nowhere else. Without storage the boxes still tick, and the page
              says that they are not kept. */
(() => {
  const folds = [...document.querySelectorAll('details.gd-fold')];
  if (folds.length) {
    const reveal = (move) => {
      let id = '';
      try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
      const target = id && document.getElementById(id);
      if (!target) return;
      let opened = false;
      for (let fold = target.closest('details'); fold; fold = fold.parentElement && fold.parentElement.closest('details')) {
        if (!fold.open) { fold.open = true; opened = true; }
      }
      if (opened && move) target.scrollIntoView();
    };
    window.addEventListener('hashchange', () => reveal(true));
    /* a link to the address the page already has changes nothing in the address, so it is looked at here */
    document.addEventListener('click', (event) => {
      const link = event.target.closest && event.target.closest('a[href^="#"]');
      if (link && link.getAttribute('href') === location.hash) reveal(true);
    });
    reveal(true);

    let shut = [];
    const open = () => { if (!shut.length) { shut = folds.filter((fold) => !fold.open); shut.forEach((fold) => { fold.open = true; }); } };
    const back = () => { shut.forEach((fold) => { fold.open = false; }); shut = []; };
    window.addEventListener('beforeprint', open);
    window.addEventListener('afterprint', back);
  }

  const list = document.querySelector('[data-checks]');
  if (!list) return;
  const KEY = 'xl-guide-checks', boxes = [...list.querySelectorAll('input[type="checkbox"]')];
  const done = list.querySelector('[data-done]'), clear = list.querySelector('[data-clear]'), kept = list.querySelector('[data-blocked]');
  const show = () => {
    const n = boxes.filter((box) => box.checked).length;
    done.textContent = n;
    clear.disabled = !n;
  };
  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
      boxes.forEach((box) => { box.checked = Array.isArray(saved) && saved.includes(box.id); });
    } catch { /* nothing readable: the boxes stay as they are */ }
    show();
  };
  const keep = () => {
    show();
    try {
      const ids = boxes.filter((box) => box.checked).map((box) => box.id);
      if (ids.length) localStorage.setItem(KEY, JSON.stringify(ids)); else localStorage.removeItem(KEY);
    } catch { kept.textContent = kept.dataset.blocked; }
  };
  try { void localStorage.length; } catch { kept.textContent = kept.dataset.blocked; }
  list.addEventListener('change', keep);
  clear.addEventListener('click', () => { boxes.forEach((box) => { box.checked = false; }); boxes[0].focus(); keep(); });
  window.addEventListener('storage', (event) => { if (event.key === KEY || event.key === null) read(); });
  window.addEventListener('pageshow', (event) => { if (event.persisted) read(); });
  read();
})();
