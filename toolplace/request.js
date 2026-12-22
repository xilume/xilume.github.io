/* The request form: keeps the picked tools in step with the visitor's request. Works without this file. */
(function () {
  'use strict';
  var zh = /^zh/i.test(document.documentElement.lang || ''), here = new URLSearchParams(location.search);
  function each(list, f) { Array.prototype.forEach.call(list, f); }

  /* ---------- request ---------- */
  var req = document.querySelector('[data-request-form]');
  if (!req) return;
  var picks = req.querySelectorAll('[data-pick]'), job = req.querySelector('[data-job-text]'), sum = req.querySelector('[data-summary]');
  var known = {};
  each(picks, function (p) { known[p.getAttribute('data-pick')] = p; });
  var kept = XLRequest.list(), asked = here.get('tool');
  if (asked && known[asked] && kept.indexOf(asked) < 0) kept.push(asked);
  kept.forEach(function (k) { if (known[k]) known[k].checked = true; });
  /* what was typed into the search on the tools page and found nothing: used once, then forgotten */
  try { var said = sessionStorage.getItem('xl-job'); if (said && job && !job.value && !kept.length) job.value = said; sessionStorage.removeItem('xl-job'); } catch (e) { /* private mode */ }
  var chosen = function () { var out = []; each(picks, function (p) { if (p.checked) out.push(p); }); return out; };
  var keep = function () {
    var on = chosen();
    XLRequest.set(on.map(function (p) { return p.getAttribute('data-pick'); }));
    sum.value = on.map(function (p) { return p.getAttribute('data-name'); }).join(', ');
  };
  req.addEventListener('change', keep);
  job.addEventListener('input', keep);
  keep();
  XLForm(req, [
    { at: picks[0], problem: function () { return chosen().length || job.value.trim() ? '' : zh ? '请选一把工具，或描述要做的事' : 'Pick a tool or describe the job.'; } },
    XLForm.email(req.elements.email)
  ], keep);
})();
