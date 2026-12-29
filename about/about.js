/* The wall of hole patterns on the Company page: the gold line above it names the flange that the pointer is on, and goes back to the pattern of Basalt.
   The picture and everything it says are in the page; without this script nothing is missing. scripts/toolplace/company.py writes the markup. */
(function () {
  'use strict';
  var wall = document.querySelector('[data-wall]'), say = wall && wall.querySelector('[data-say]');
  if (!say) return;
  var name = say.querySelector('b'), text = say.querySelector('span'), first = [name.innerHTML, text.innerHTML], on = null;
  function pick(flange) {
    if (flange && flange.classList.contains('is-basalt')) flange = null;          /* the words at rest are about this one */
    if (flange === on) return;
    if (on) on.classList.remove('is-on');
    else say.style.minHeight = say.getBoundingClientRect().height + 'px';          /* the wall under the words stays where it is */
    on = flange;
    if (!on) { name.innerHTML = first[0]; text.innerHTML = first[1]; say.style.minHeight = ''; return; }
    on.classList.add('is-on');
    var f = on.getAttribute('data-f').split('|'), arms = +f[3];
    name.textContent = f[0] + ' mm · ' + f[1] + ' × ' + f[2];
    text.textContent = arms === 1 ? wall.getAttribute('data-one') : wall.getAttribute('data-many').replace('{n}', arms.toLocaleString('en'));
  }
  /* a mouse names what it is on; a finger names what it taps, and that stays until the next tap. A swipe that only scrolls names nothing */
  wall.addEventListener('pointerover', function (e) { var flange = e.pointerType === 'mouse' && e.target.closest('svg'); if (flange) pick(flange); });
  wall.addEventListener('click', function (e) { pick(e.target.closest('svg')); });
  wall.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') pick(null); });
}());
