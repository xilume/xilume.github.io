/* The integration form. The arm that the visitor entered on another page is already filled in. Each answer shows in words what it means
   for Basalt, and the drawing beside the form shows the numbers of the arm above those of Basalt. The words come from toolplace/arm.js.
   The form works without this file. Nothing is sent by a script. */
(function () {
  'use strict';
  var form = document.querySelector('[data-integration-form]');
  if (!form) return;
  var zh = /^zh/i.test(document.documentElement.lang || ''), means = {}, last = '';
  var known = form.querySelector('[data-arm-from]'), open = form.querySelector('[data-arm-open]'), optional = form.querySelector('[for="arm-model"] small');
  var rig = document.querySelector('[data-rig]');

  /* one line under each row of choices */
  ['flange', 'supply', 'bus'].forEach(function (row) {
    var line = document.createElement('div');
    line.className = 'intg-means';
    line.innerHTML = '<div><p><b></b><span></span></p></div>';
    form.querySelector('[name="arm_' + row + '"]').closest('fieldset').appendChild(line);
    means[row] = line;
  });

  /* an arm of the table: what its maker publishes, read from the file of the table when such an arm is in use */
  var table = null, asked = false;
  function published(arm, lang) {
    if (!arm || !arm.id) return;
    if (!asked) {
      asked = true;
      fetch('/toolplace/arms/arms.json').then(function (r) { return r.json(); }).then(function (data) {
        table = {};
        data.arms.forEach(function (a) { table[a.id] = a; });
        explain(XLArm.get());
      }).catch(function () { /* the lines then speak of the choices only */ });
    }
    return XLArmRows.published(table && table[arm.id], lang);
  }
  /* a row that still waits for a choice */
  function waits(said) {
    if (!said) return zh ? '厂家没有给出这一项，知道的话请选一下' : 'The maker does not state this. Choose it if you know it.';
    return zh ? '厂家公布：' + said + '，请按你的实际情况选择' : 'As published: ' + said + '. Choose what applies to your arm.';
  }
  /* the numbers of the visitor's arm stand in the drawing, above those of Basalt. What is not known is left out */
  var OWN = zh ? { flange: { other: '其他法兰' }, supply: { 24: '24 V', other: '其他电压', none: '没有 24 V' }, bus: { none: '没有总线' } }
               : { flange: { other: 'Another flange' }, supply: { 24: '24 V', other: 'Another voltage', none: 'No 24 V' }, bus: { none: 'No bus' } };
  function values(arm, pub) {
    Object.keys(means).forEach(function (row) {
      var key = arm && arm[row], line = rig.querySelector('[data-rig-own="' + row + '"]'), chip = key && form.querySelector('[name="arm_' + row + '"][value="' + key + '"] + span');
      var text = !key || key === 'unsure' ? '' : OWN[row][key] || (chip ? chip.textContent : '');
      if (key === 'other' && pub && table[arm.id][row + '_key'] === key) text = pub[row];          /* none of the choices: the words of the maker */
      else if (row === 'supply' && key === '24' && arm.amps) text += (zh ? '，' : ', ') + arm.amps + ' A';
      text = XLArmRows.firm(text);
      if (line.textContent === text) return;
      line.textContent = text;
      line.classList.remove('is-new');
      void line.offsetWidth;
      if (text && rig.classList.contains('is-live')) line.classList.add('is-new');
    });
  }
  function explain(arm) {
    var said = {}, pub = published(arm, zh ? 'zh' : 'en');
    last = JSON.stringify(arm);
    XLArmRows.states(arm, zh, pub).forEach(function (s) { said[s.row] = s; });
    Object.keys(means).forEach(function (row) {
      var s = said[row], first = means[row].querySelector('b'), then = means[row].querySelector('span');
      means[row].classList.toggle('is-on', !!s);
      if (!s) return;
      /* what the row starts with: "We check", or the fact itself */
      var head = s.word ? s.word + (zh ? '。' : '.') : XLArmRows.firm(s.lead), rest = XLArmRows.firm(s.state === 'open' ? waits(s.said) : s.rest);
      if (head && !zh) head += ' ';
      if (first.textContent === head && then.textContent === rest) return;
      first.textContent = head;
      then.textContent = rest;
    });
    /* we can only look an arm up when it has a name */
    optional.hidden = ['flange', 'bus'].some(function (row) { return said[row] && said[row].state === 'ask'; });
    form.elements.arm_check.value = XLArmRows.report(arm, published(arm, 'en'));          /* always current: "copy your answers" takes it too */
    values(arm, pub);
    rig.classList.toggle('has-plate', !!(said.flange && said.flange.plate));          /* another hole pattern takes a plate in between */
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
    { at: form.elements.arm_supply_a, problem: rows.ampsProblem },
    { at: form.elements.arm_payload_kg, problem: rows.payProblem }
  ], function () { explain(XLArm.get()); });
})();
