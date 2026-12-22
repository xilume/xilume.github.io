/* The request form: keeps the picked tools in step with the visitor's request and carries the arm from the arm check.
   Also the page after sending, which empties the request. Both pages work without this file. Nothing is sent by a script. */
(function () {
  'use strict';
  /* a page that is loaded ahead of a click must not touch what the visitor picked */
  if (document.prerendering) document.addEventListener('prerenderingchange', start, { once: true }); else start();
  function start() {
  var d = document, zh = /^zh/i.test(d.documentElement.lang || ''), here = new URLSearchParams(location.search);
  function each(list, f) { Array.prototype.forEach.call(list, f); }
  function el(tag, text) { var e = d.createElement(tag); if (text) e.textContent = text; return e; }

  /* ---------- request sent: the list is empty again, the arm stays ---------- */
  var sent = d.querySelector('[data-request-sent]');
  if (sent) {
    var done = function () {
      if (XLRequest.list().length) XLRequest.set([]);
      sent.querySelector('[data-sent-arm]').hidden = !XLArm.get();
    };
    done();
    window.addEventListener('pageshow', done);
    return;
  }

  var req = d.querySelector('[data-request-form]');
  if (!req) return;

  /* ---------- the tools ---------- */
  var picks = req.querySelectorAll('[data-pick]'), job = req.querySelector('[data-job-text]'), sum = req.querySelector('[data-summary]'), line = req.querySelector('[data-count-line]');
  var known = {};
  each(picks, function (p) { known[p.getAttribute('data-pick')] = p; });
  var chosen = function () { var out = []; each(picks, function (p) { if (p.checked) out.push(p); }); return out; };
  var count = function () {
    var n = chosen().length;
    line.hidden = false;
    line.textContent = !n ? line.getAttribute('data-none') : zh ? '需求单里有 ' + n + ' 把工具' : n + (n === 1 ? ' tool' : ' tools') + ' in this request';
    line.classList.toggle('is-some', n > 0);
  };
  var keep = function () {
    var on = chosen();
    XLRequest.set(on.map(function (p) { return p.getAttribute('data-pick'); }));
    sum.value = on.map(function (p) { return p.getAttribute('data-name'); }).join(', ');
    count();
  };
  /* what the visitor picked on other pages, and the tool whose button brought them here */
  var fill = function () {
    var kept = XLRequest.list(), asked = here.get('tool');
    if (asked && known[asked] && kept.indexOf(asked) < 0 && !fill.once) kept.push(asked);
    fill.once = true;
    each(picks, function (p) { p.checked = kept.indexOf(p.getAttribute('data-pick')) >= 0; });
    keep();
  };
  fill();
  window.addEventListener('pageshow', function (e) { if (e.persisted) fill(); });
  /* what was typed into the search on the tools page and found nothing: used once, then forgotten */
  try { var said = sessionStorage.getItem('xl-job'); if (said && job && !job.value && !chosen().length) job.value = said; sessionStorage.removeItem('xl-job'); } catch (e) { /* private mode */ }
  each(picks, function (p) { p.addEventListener('change', keep); });
  var first = picks[0];
  job.addEventListener('input', function () {
    var note = d.getElementById(first.id + '-error');
    if (note) { note.remove(); first.removeAttribute('aria-invalid'); first.removeAttribute('aria-describedby'); }
  });

  /* ---------- the arm: known from the arm check, it is shown as a few lines; "Change" opens the rows ---------- */
  var box = req.querySelector('[data-arm-rows]'), open = req.querySelector('[data-arm-open]'), card = req.querySelector('[data-arm-known]'), edit = req.querySelector('[data-arm-edit]');
  var opened = false, check = req.querySelector('[data-arm-check]');
  function chip(name) { var r = box.querySelector('[name="' + name + '"]:checked'); return r ? r.nextElementSibling.textContent : ''; }
  function show(arm) {
    check.value = XLArmRows.report(arm);          /* kept current, so "copy your answers" has it too */
    var has = arm && (arm.flange || arm.supply || arm.bus || arm.payload);
    var folded = !!has && !opened;
    card.hidden = !folded;
    open.hidden = folded;
    edit.setAttribute('aria-expanded', folded ? 'false' : 'true');
    if (!folded) return;
    var name = card.querySelector('[data-known-name]'), rows = card.querySelector('[data-known-rows]'), needs = card.querySelector('[data-known-needs]'), state = {};
    name.hidden = !arm.name;
    name.textContent = arm.name || '';
    XLArmRows.states(arm).forEach(function (s) { state[s.row] = s; });
    rows.textContent = '';
    [['flange', chip('arm_flange')], ['supply', arm.supply === '24' ? '24 V' + (arm.amps ? (zh ? '，' : ', ') + arm.amps + ' A' : '') : chip('arm_supply')], ['bus', chip('arm_bus')]].forEach(function (r) {
      var s = state[r[0]];
      if (!s) return;
      var row = el('div'), dd = el('dd');
      dd.appendChild(el('span', r[1])); dd.appendChild(el('b', s.word));
      row.appendChild(el('dt', s.name)); row.appendChild(dd); rows.appendChild(row);
    });
    if (arm.payload) { var pay = el('div'); pay.appendChild(el('dt', zh ? '负载' : 'Payload')); pay.appendChild(el('dd', arm.payload + ' kg')); rows.appendChild(pay); }
    needs.textContent = (zh ? '需要：' : 'It takes: ') + XLArmRows.needs(arm).join(' · ');
  }
  var arms = XLArmRows(box, show);
  edit.addEventListener('click', function () {
    opened = true;
    show(XLArm.get());
    (box.querySelector('input:checked') || box.querySelector('input')).focus();
  });

  /* ---------- sending ---------- */
  var pay = box.querySelector('[name="arm_payload_kg"]');
  XLForm(req, [
    { at: first, under: line, problem: function () { return chosen().length || job.value.trim() ? '' : zh ? '请勾选工具，或描述任务' : 'Pick a tool or describe the job.'; } },
    { at: pay, problem: function () { return arms.wrong() ? (zh ? '请填写以千克为单位的负载，例如 5' : 'Enter the payload in kilograms, for example 5.') : ''; } },
    XLForm.email(req.elements.email)
  ], function () {
    keep();
    check.value = XLArmRows.report(XLArm.get());
  });
  }
})();
