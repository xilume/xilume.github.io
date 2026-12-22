/* Basalt: twist the ring of a tool by hand, 0 to 40 degrees. The slider holds the value; the picture can be dragged as well.
   It writes nothing, starts nothing and loads nothing. Without this script the pictures and the three steps stay as they are. */
(() => {
  const root = document.querySelector('[data-twist]');
  if (!root) return;
  const range = root.querySelector('input'), out = root.querySelector('output'), dial = root.querySelector('.bs-dial'), steps = root.querySelectorAll('.bs-steps li');
  const MAX = 40, limit = (v) => Math.min(MAX, Math.max(0, v));

  const show = () => {
    const v = +range.value, deg = Math.round(v);
    root.style.setProperty('--v', v);
    root.style.setProperty('--turn', v + 'deg');
    range.style.setProperty('--fill', v / MAX * 100 + '%');
    range.setAttribute('aria-valuetext', deg + '°');
    out.textContent = deg + '°';
    const on = v < 0.5 ? 0 : v < MAX - 0.5 ? 1 : 2;
    steps.forEach((li, i) => (i === on ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current')));
  };
  const set = (v) => { range.value = limit(v); show(); };

  range.addEventListener('input', show);
  /* the slider moves in tenths of a degree under the hand, in whole degrees on the keyboard */
  range.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    set(Math.round(+range.value) + by);
  });

  /* on the picture the ring follows the angle of the pointer round the middle of the base */
  let held = null;
  const angle = (e) => {
    const r = dial.firstElementChild.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height * 0.4997), e.clientX - (r.left + r.width * 0.4998)) * 180 / Math.PI;
  };
  dial.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = { id: e.pointerId, a: angle(e), v: +range.value };
    dial.setPointerCapture(e.pointerId);
    dial.classList.add('is-held');
  });
  dial.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    let by = angle(e) - held.a;
    by -= Math.round(by / 360) * 360;
    held.a += by;
    held.v += by;                                  /* counted past the stops, so the ring does not jump when the hand comes back */
    set(held.v);
  });
  const drop = () => { held = null; dial.classList.remove('is-held'); };
  dial.addEventListener('pointerup', drop);
  dial.addEventListener('pointercancel', drop);

  root.querySelector('.bs-ctl').hidden = false;
  show();
  addEventListener('pageshow', show);              /* on the way back the browser puts the slider where it was: the ring follows */
})();
