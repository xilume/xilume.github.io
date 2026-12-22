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

  /* ---------- request sent: the list is empty again, the arm stays and is shown ---------- */
  var sent = d.querySelector('[data-request-sent]');
  if (sent) {
    var done = function () {
      var arm = XLArm.get(), line = arm ? XLArm.line(arm) : '', left = false;
      try { left = sessionStorage.getItem('xl-sent') === 'request'; if (left) sessionStorage.removeItem('xl-sent'); } catch (e) { /* private mode: the list stays */ }
      if (left && XLRequest.list().length) XLRequest.set([]);          /* only after a request left this browser, not when the page is opened by its address */
      sent.querySelector('[data-sent-arm]').hidden = !line;
      sent.querySelector('[data-sent-arm-line]').textContent = line;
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

  /* ---------- the arm: known from the arm check, it is shown as a few lines; "Change" opens the rows in place ---------- */
  var box = req.querySelector('[data-arm-box]'), open = req.querySelector('[data-arm-open]'), card = req.querySelector('[data-arm-known]'), edit = req.querySelector('[data-arm-edit]');
  var model = req.querySelector('[data-arm-model]'), optional = req.querySelector('[data-model-optional]'), check = req.querySelector('[data-arm-check]');
  var some = function (arm) { return !!arm && !!(arm.flange || arm.supply || arm.bus || arm.payload); };
  var opened = !some(XLArm.get());          /* rows that the visitor fills in here stay open */
  var W = zh ? { flangeRow: '法兰', supplyRow: '供电', busRow: '总线', none: '未选择', as: '厂家公布：', sep: '，', pay: '负载', need: '需要：', join: '、', stop: '',
                 basalt: 'Basalt（每台机械臂一个）', module: '每把工具里一个工具模块（即将推出）', plate: '转接板', power: '接到侧面接口的 24 V 电缆', bus: '接到侧面接口的总线电缆' }
             : { flangeRow: 'Flange', supplyRow: 'Supply', busRow: 'Bus', none: 'Not chosen', as: 'As published: ', sep: ', ', pay: 'Payload', need: 'You need: ', join: ', ', stop: '.',
                 basalt: 'Basalt (one per arm)', module: 'one tool module in each tool (coming next)', plate: 'an adapter plate', power: 'a 24 V cable to the side port', bus: 'a bus cable to the side port' };
  /* an arm of the table: what its maker publishes, read from the table's own file when such an arm is in use */
  var table = null, asked = false;
  function listed(arm) {
    if (!arm || !arm.id) return null;
    if (!table && !asked) {
      asked = true;
      fetch('/toolplace/arms/arms.json').then(function (r) { return r.json(); }).then(function (data) {
        table = {};
        data.arms.forEach(function (a) { table[a.id] = a; });
        show(XLArm.get());
      }).catch(function () { /* the lines then show what was chosen */ });
    }
    return table && table[arm.id] || null;
  }
  function text(value, lang) { return !value ? '' : typeof value === 'string' ? value : value[lang]; }
  function published(rec, lang) {
    if (!rec) return undefined;
    var supply = text(rec.supply, lang);
    if (supply && rec.supply_a) supply += (lang === 'zh' ? '，' : ', ') + rec.supply_a + ' A';
    return { flange: text(rec.flange, lang), supply: supply, bus: text(rec.bus, lang) };
  }
  function chip(name) { var r = box.querySelector('[name="' + name + '"]:checked'); return r ? r.nextElementSibling.textContent : ''; }
  function show(arm) {
    var rec = listed(arm), pub = published(rec, zh ? 'zh' : 'en'), states = XLArmRows.states(arm || {}, undefined, pub), state = {};
    check.value = XLArmRows.report(arm, published(rec, 'en'));          /* kept current, so "copy your answers" has it too */
    states.forEach(function (s) { state[s.row] = s; });
    var folded = some(arm) && !opened;
    card.hidden = !folded;
    open.hidden = folded;
    edit.setAttribute('aria-expanded', folded ? 'false' : 'true');
    /* the name of an arm of the table stands in the lines; any other arm is named by the visitor, and must be when we are to look it up */
    model.hidden = folded && !!arm.id;
    optional.hidden = ['flange', 'bus'].some(function (row) { return state[row] && state[row].state === 'ask'; });
    if (!folded) return;
    var name = card.querySelector('[data-known-name]'), rows = card.querySelector('[data-known-rows]'), needs = card.querySelector('[data-known-needs]');
    name.hidden = !arm.id || !arm.name;
    name.textContent = arm.name || '';
    rows.textContent = '';
    var own = { flange: chip('arm_flange'), supply: arm.supply === '24' ? '24 V' + (arm.amps ? W.sep + arm.amps + ' A' : '') : chip('arm_supply'), bus: chip('arm_bus') };
    ['flange', 'supply', 'bus'].forEach(function (key) {
      var s = state[key], row = el('div'), dd = el('dd'), word, value;
      if (!arm[key]) { word = W.none; value = pub && pub[key] ? W.as + pub[key] : ''; }
      else {
        word = s.word;
        /* the words of the maker, as long as the choice is the one the table makes for this arm */
        var same = rec && rec[key + '_key'] === arm[key] && (key !== 'supply' || (rec.supply_a || null) === (arm.amps || null));
        value = same && pub[key] ? pub[key] : own[key];
      }
      if (word) dd.appendChild(el('b', word));
      if (word && value) dd.appendChild(d.createTextNode(' · '));
      if (value) dd.appendChild(d.createTextNode(value));
      row.appendChild(el('dt', W[key + 'Row'])); row.appendChild(dd); rows.appendChild(row);
    });
    if (arm.payload) { var pay = el('div'); pay.appendChild(el('dt', W.pay)); pay.appendChild(el('dd', arm.payload + ' kg')); rows.appendChild(pay); }
    needs.textContent = W.need + [W.basalt].concat(states.filter(function (s) { return s.part; }).map(function (s) { return W[s.part]; }), W.module).join(W.join) + W.stop;
  }
  var arms = XLArmRows(box, show);
  edit.addEventListener('click', function () {
    opened = true;
    show(XLArm.get());
    (open.querySelector('input:checked') || open.querySelector('input')).focus();
  });

  /* ---------- sending ---------- */
  var pay = box.querySelector('[name="arm_payload_kg"]'), amps = box.querySelector('[name="arm_supply_a"]'), qty = req.elements.quantity;
  XLForm(req, [
    { at: first, under: line, problem: function () { return chosen().length || job.value.trim() ? '' : zh ? '请勾选工具，或描述任务' : 'Pick a tool or describe the job.'; } },
    { at: amps, problem: function () { return !open.hidden && arms.wrongAmps() ? (zh ? '请填写以安培为单位的电流，例如 1.5' : 'Enter the current in amperes, for example 1.5.') : ''; } },
    { at: pay, problem: function () { return !open.hidden && arms.wrong() ? (zh ? '请填写以千克为单位的负载，例如 5' : 'Enter the payload in kilograms, for example 5.') : ''; } },
    { at: qty, problem: function () {
      var v = qty.value.trim(), n = XLArmRows.number(v, 1, 100000);
      if (v && (!n || n % 1)) return zh ? '请填写数量，例如 2' : 'Enter a number, for example 2.';
      if (v) qty.value = n;          /* full-width digits leave as plain ones */
      return '';
    } },
    XLForm.email(req.elements.email)
  ], function () {
    keep();
    show(XLArm.get());
  });
  }
})();
