/* The integration form. The arm that the visitor entered on another page is already filled in. Each answer shows in words what it means
   for Basalt, and the drawing beside the form shows the parts it takes. The form works without this file. Nothing is sent by a script. */
(function () {
  'use strict';
  var form = document.querySelector('[data-integration-form]');
  if (!form) return;
  var zh = /^zh/i.test(document.documentElement.lang || ''), means = {}, last = '';
  var known = form.querySelector('[data-arm-from]'), open = form.querySelector('[data-arm-open]');
  var rig = document.querySelector('[data-rig]'), wire = rig.querySelector('[data-rig-wire]');

  /* one line under each row of choices */
  ['flange', 'supply', 'bus'].forEach(function (row) {
    var line = document.createElement('div');
    line.className = 'intg-means';
    line.innerHTML = '<div><p><b></b><span></span></p></div>';
    form.querySelector('[name="arm_' + row + '"]').closest('fieldset').appendChild(line);
    means[row] = line;
  });
  function explain(arm) {
    var said = {};
    last = JSON.stringify(arm);
    XLArmRows.states(arm).forEach(function (s) { said[s.row] = s; });
    Object.keys(means).forEach(function (row) {
      var s = said[row], word = means[row].querySelector('b'), text = means[row].querySelector('span');
      means[row].classList.toggle('is-on', !!s);
      if (!s || text.textContent === s.text) return;
      word.textContent = s.word ? s.word + (zh ? '：' : '. ') : '';
      text.textContent = s.text;
    });
    /* the drawing: a plate for another flange, one cable for what the wrist does not give */
    var part = function (row) { return !!(said[row] && said[row].part); }, power = part('supply'), bus = part('bus');
    rig.classList.toggle('has-plate', part('flange'));
    rig.classList.toggle('has-cable', power || bus);
    if (power || bus) wire.textContent = power && bus ? (zh ? '24 V 和总线电缆' : '24 V and bus cable') : bus ? (zh ? '总线电缆' : 'Bus cable') : (zh ? '24 V 电缆' : '24 V cable');
  }
  /* says where the values come from, unless they were entered here. The entry in the history remembers that for a reload or Back */
  function origin() {
    var arm = XLArm.get();
    if (JSON.stringify(arm) === last || (history.state && history.state.armHere)) return;
    known.hidden = !arm;
    open.hidden = !!arm;
  }
  origin();
  window.addEventListener('pageshow', origin);

  var box = form.querySelector('[data-arm-rows]'), rows = XLArmRows(box, explain);
  box.addEventListener('input', function () { if (known.hidden && !history.state) history.replaceState({ armHere: true }, ''); });
  /* Chrome may have loaded this page ahead, before the arm was changed */
  document.addEventListener('prerenderingchange', function () { origin(); rows.fill(); });
  /* from now on: read out what an answer means, and move the parts of the drawing */
  Object.keys(means).forEach(function (row) { means[row].querySelector('p').setAttribute('aria-live', 'polite'); });
  requestAnimationFrame(function () { requestAnimationFrame(function () { rig.classList.add('is-live'); }); });

  XLForm(form, [
    XLForm.email(form.elements.email),
    { at: form.elements.arm_payload_kg, problem: function () { return !rows.wrong() ? '' : zh ? '请填写以千克为单位的负载，例如 5' : 'Enter the payload in kilograms, for example 5.'; } }
  ], function () { form.elements.arm_check.value = XLArmRows.report(XLArm.get()); });
})();
