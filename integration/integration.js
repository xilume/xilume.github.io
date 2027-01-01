/* The integration form. The field for the robot arm suggests arms of the library while the visitor types; any other name can be sent as well.
   An arm that stands in the order is filled in. A line under the field says what is known about the arm, and the drawing beside the form
   sets its published figures above those of Basalt.
   Needs toolplace/find.js (search), toolplace/forms.js (checks) and /toolplace/arms/list.json, which is read when the field is used.
   The form works without all of them. Nothing is sent by a script, and the order is never changed here. */
(function () {
  'use strict';
  var form = document.querySelector('[data-integration-form]');
  if (!form) return;
  var zh = /^zh/i.test(document.documentElement.lang || ''), field = form.querySelector('[data-arm-field]'), box = field.querySelector('.intg-find__box');
  var input = form.elements.arm, data = form.elements.arm_data, from = field.querySelector('[data-arm-from]'), rig = document.querySelector('[data-rig]');
  var say = function (en, cn) { return zh ? cn : en; }, MOST = 8;
  var el = function (tag, name, text) { var e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; return e; };

  /* ---------- the library ---------- */
  var arms = null, index = null, asked = null, byName = new Map(), byModel = new Map(), byId = new Map();
  var plain = function (text) { return text.toLowerCase().replace(/[\u2010\u2011]/g, '-').replace(/\s+/g, ' ').trim(); };
  function library() {
    if (!asked) asked = fetch('/toolplace/arms/list.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (list) {
      var at = {};
      list.columns.forEach(function (name, i) { at[name] = i; });
      arms = list.arms.map(function (row) {
        var get = function (name) { return row[at[name]]; }, maker = list.makers[get('maker')];
        var a = { id: get('id'), maker: maker[0], zh: maker[1] || '', model: get('model'), series: get('series') || '', kind: list.kinds[get('kind')] || '', axes: get('axes'), kg: get('kg'), mm: get('mm'),
          basalt: { y: 'yes', p: 'plate', n: 'no' }[get('basalt')] || 'ask', flange: get('flange') || '', flange_zh: get('flange_zh') || get('flange') || '', volt: get('volt'), ampere: get('ampere'), bus: get('bus'), also: String(get('also') || '').split('|').filter(Boolean) };
        byId.set(a.id, a);
        [a.maker + ' ' + a.model, a.zh + ' ' + a.model].forEach(function (n) { if (!byName.has(plain(n))) byName.set(plain(n), a); });
        byModel.set(plain(a.model), byModel.has(plain(a.model)) ? null : a);          /* two makers with one model name: the visitor has to say which */
        return a;
      });
    }).catch(function () { arms = []; asked = null; });          /* without the library the field is an ordinary one; the next visit to it tries again */
    return asked || Promise.resolve();
  }
  var KIND = { cobot: 'cobot|协作', industrial: 'industrial|工业', scara: 'SCARA', desktop: 'desktop|桌面', dual: 'dual arm|双臂', palletizer: 'palletizer|码垛', delta: 'delta|并联' };
  function search(text) {
    if (!arms || !arms.length || !window.XLFind) return [];
    index = index || XLFind.arms(arms.map(function (a) {
      return { key: a.id, model: a.model, makers: [a.maker, a.zh, a.maker === 'Universal Robots' ? 'UR' : ''].filter(Boolean), also: a.also,
        words: [KIND[a.kind], a.series, a.kg && a.kg + ' kg', a.axes && a.axes + ' axes', a.axes && a.axes + '轴'].filter(Boolean).join('|') };
    }));
    var hits = index.find(text), near = hits && !hits.length && index.near(text);
    if (near) hits = index.find(near);
    return (hits || []).slice(0, MOST).map(function (h) { return byId.get(h.key); });
  }
  var name = function (a) { return (say(a.maker, a.zh || a.maker) + ' ' + a.model).trim(); };

  /* ---------- the figures in words ---------- */
  var BUS = { DIO: ['digital I/O', '数字量 I/O'], Ethernet: ['Ethernet', '以太网'], wires: ['free wires', '用户线'], other: ['another bus', '其他总线'] };
  var firm = function (text) { return String(text).replace(/ISO [\d-]+(?:-M\d+)?/g, function (s) { return s.replace(/-/g, '\u2011'); }).replace(/RS-/g, 'RS\u2011').replace(/(\d) (?=(?:mm|kg|V|A|×)(?![a-z]))/g, '$1\u00a0'); };
  function facts(a) {
    var t = say;
    var bus = String(a.bus || '').split(/[ |]+/).filter(Boolean).map(function (b) { return BUS[b] ? t(BUS[b][0], BUS[b][1]) : b; }).join(t(', ', '、'));
    return {
      flange: t(a.flange, a.flange_zh),
      supply: a.volt == null ? '' : a.volt === '' ? t('no supply', '没有供电') : String(a.volt).split('/').join(t(' or ', ' 或 ')) + ' V' + (a.ampere ? t(', ', '，') + a.ampere + ' A' : ''),
      bus: a.bus == null ? '' : bus || t('no bus', '没有总线')
    };
  }

  /* ---------- what is known about the arm ---------- */
  var line = el('div', 'intg-said'), sentence = el('p'), list = el('dl');
  sentence.setAttribute('aria-live', 'polite');
  line.append(sentence, list);
  line.hidden = true;
  box.after(line);
  var chosen = null, shown = '';
  function tell(a, text) {
    var key = a ? a.id || a.model + '|' + a.flange : text ? '?' + text : '', f = a && a.id ? facts(a) : {}, none = say('no data', '未查到');
    /* one line for the email. An arm typed in by hand carries the hole pattern it was entered with: XLOrder.flange() says it in words */
    var flange = a && a.own ? XLOrder.flange(a) || (a.flange === 'other' ? say('another flange', '其他法兰') : say('not entered', '未填写')) : f.flange || none;
    data.value = !a || !(a.own || a.id) ? '' : [[say('flange', '法兰'), flange], [say('supply', '供电'), a.id && (f.supply || none)], [say('bus', '总线'), a.id && (f.bus || none)], [say('payload', '负载'), a.kg && a.kg + ' kg'], [say('reach', '臂展'), a.id && a.mm && a.mm + ' mm'],
      ['Basalt', a.id && { yes: say('supported', '支持'), plate: say('adapter plate first', '先装转接板'), no: say('not supported', '不支持'), ask: say('to be confirmed', '待确认') }[a.basalt]]].filter(function (x) { return x[1]; }).map(function (x) { return x.join(say(': ', '：')); }).join(say('; ', '；'));
    if (key === shown) return;
    shown = key;
    line.hidden = !key;
    sentence.textContent = '';
    list.textContent = '';
    var plate = !!a && a.basalt === 'plate';
    if (a && (a.basalt === 'yes' || plate)) {
      sentence.append(plate ? say('This arm takes the B601\u00a0plate from Xilume first, then Basalt. The plate is coming soon. ', '这款机械臂要先装熙联迈的 B601\u00a0转接板，再装 Basalt。转接板即将推出。') : say('Basalt supports this arm. ', 'Basalt 支持这款机械臂，'));
      if (a.id) {
        var link = el('a', '', plate ? say('Compare the arm with Basalt', '逐项对照') : say('Compare the two', '逐项对照'));
        link.href = (zh ? '/zh-cn' : '') + '/toolplace/base/?arm=' + encodeURIComponent(a.id);
        sentence.append(link);
      } else sentence.textContent = say('Basalt supports this flange.', 'Basalt 支持这种法兰');
    } else if (a && a.basalt === 'no') sentence.textContent = say('Basalt does not support this arm: its flange is different. Bases for other flanges are in development. Write to us about your arm.', 'Basalt 不支持这款机械臂，它的法兰不同。其他规格的底座在开发中，欢迎写信给我们');
    else if (a && a.id) sentence.textContent = say('We check the flange of the ' + a.model + ' and tell you in our reply.', a.model + ' 的法兰由我们核对，在回复里告诉你');
    else if (key) sentence.textContent = say('This name is not in our library. You can send it all the same. Add the flange, supply and bus below if you know them.', '机械臂库里没有这个名字，照样可以发送。知道法兰、供电和总线的话，请写在下面');
    if (a && a.id) [[say('Flange', '法兰'), f.flange], [say('Supply', '供电'), f.supply], [say('Bus', '总线'), f.bus]].forEach(function (pair) {
      var row = el('div');
      row.append(el('dt', '', pair[0]), el('dd', '', firm(pair[1] || none)));
      list.append(row);
    });
    /* the drawing */
    var label = rig.querySelector('[data-rig-name]');
    label.textContent = a ? a.model : say('Your arm', '你的机械臂');
    if (a && a.id) label.prepend(el('span', 'intg-rig__maker', name(a).slice(0, -a.model.length)));
    rig.classList.toggle('has-gap', !!a && a.basalt === 'no');
    rig.classList.toggle('has-plate', plate);
    if (plate || a && a.basalt === 'no') {          /* a red word for the gap, or the name of the plate with a line to its place */
      var tag = rig.querySelector('.intg-rig__tag--gap');
      tag.textContent = plate ? say('B601 plate', 'B601 转接板') : say('Different flange', '法兰不同');
      if (plate) tag.append(el('i'));
    }
    [['flange', say('Flange: no data', '法兰未查到')], ['supply', say('Supply: no data', '供电未查到')], ['bus', say('Bus: no data', '总线未查到')]].forEach(function (pair) {
      var own = rig.querySelector('[data-rig-own="' + pair[0] + '"]'), text = a && a.id ? f[pair[0]] || pair[1] : '';
      text = firm(text && !zh ? text[0].toUpperCase() + text.slice(1) : text);
      if (own.textContent === text) return;
      own.textContent = text;
      own.classList.remove('is-new');
      void own.offsetWidth;
      if (text && rig.classList.contains('is-live')) own.classList.add('is-new');
    });
  }
  /* the text in the field: an arm of the library when it is exactly its name. left: the visitor has finished typing */
  function read(left) {
    var text = input.value.trim(), own = chosen && !chosen.id && chosen.model === text ? chosen : null;
    var a = own || (chosen && chosen.id && name(chosen) === text ? chosen : byName.get(plain(text)) || null);
    if (!a && left && (a = byModel.get(plain(text)) || null)) input.value = name(a);          /* "UR5e" is enough: the field then shows the full name */
    chosen = a;
    tell(a, !a && left && arms && arms.length ? text : '');
  }

  /* ---------- the suggestions ---------- */
  var menu = el('ul', 'intg-find__list'), hits = [], at = -1;
  menu.id = 'i-arm-list';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', say('Robot arms', '机械臂'));
  menu.hidden = true;
  box.append(menu);
  [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-expanded', 'false'], ['aria-controls', menu.id]].forEach(function (p) { input.setAttribute(p[0], p[1]); });
  function close() { menu.hidden = true; at = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
  function mark(i) {
    at = i;
    Array.prototype.forEach.call(menu.children, function (li, n) { li.setAttribute('aria-selected', String(n === i)); if (n === i) li.scrollIntoView({ block: 'nearest' }); });
    if (i < 0) input.removeAttribute('aria-activedescendant'); else input.setAttribute('aria-activedescendant', menu.children[i].id);
  }
  function open() {
    var text = input.value;
    hits = text.trim() ? search(text) : [];
    if (!hits.length || (hits.length === 1 && name(hits[0]) === text.trim()) || document.activeElement !== input) return close();
    menu.textContent = '';
    hits.forEach(function (a, i) {
      var li = el('li');
      li.id = 'i-arm-' + i;
      li.setAttribute('role', 'option');
      li.append(el('b', '', name(a)), el('span', '', [a.kg && a.kg + ' kg', a.mm && a.mm + ' mm'].filter(Boolean).join(' · ')));
      menu.append(li);
    });
    menu.hidden = false;
    menu.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
    mark(-1);
  }
  function pick(i) {
    chosen = hits[i];
    input.value = name(chosen);
    from.hidden = true;
    close();
    input.dispatchEvent(new Event('input', { bubbles: true }));          /* takes an error line away */
    close();
  }
  var busy = false;          /* a Chinese word is being put together */
  function typed() {
    from.hidden = true;
    read(false);
    library().then(function () { if (!busy) { read(false); if (!chosen) open(); else close(); } });
  }
  input.addEventListener('compositionstart', function () { busy = true; });
  input.addEventListener('compositionend', function () { busy = false; typed(); });
  input.addEventListener('input', function (e) { if (!busy && !e.isComposing) typed(); });
  /* the browser's own list would cover ours, so it is off while the field is in use. Not longer: a field that is "off" is empty after Back */
  input.addEventListener('focus', function () { input.setAttribute('autocomplete', 'off'); library(); });
  ['blur', 'change'].forEach(function (when) { input.addEventListener(when, function () { input.removeAttribute('autocomplete'); }); });
  window.addEventListener('pagehide', function () { input.removeAttribute('autocomplete'); });
  form.addEventListener('submit', function () { input.removeAttribute('autocomplete'); });
  input.addEventListener('blur', function () { close(); library().then(function () { if (document.activeElement !== input) read(true); }); });
  input.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && menu.hidden) { if (input.value.trim()) { e.preventDefault(); library().then(open); } return; }
    if (menu.hidden) return;
    var n = hits.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); mark(at + 1 < n ? at + 1 : 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mark(at > 0 ? at - 1 : n - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (at >= 0) pick(at); else close(); }          /* the first Enter closes the list, it does not send the form */
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab' && at >= 0) pick(at);
  });
  menu.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') e.preventDefault(); });          /* the field keeps the focus */
  menu.addEventListener('mousedown', function (e) { e.preventDefault(); });
  menu.addEventListener('click', function (e) { var li = e.target.closest('li'); if (li) pick(Array.prototype.indexOf.call(menu.children, li)); });

  /* ---------- the arm of the order ---------- */
  var given = '';          /* what this script wrote into the field itself */
  function fill() {
    var a = window.XLOrder && XLOrder.get().arm, text = input.value.trim();
    if (text && text !== given) { library().then(function () { read(true); }); return; }          /* the visitor's own words stay, also after Back */
    given = !a ? '' : a.own ? a.model : name(a);
    input.value = given;
    from.hidden = !a;
    chosen = null;
    if (!a) { tell(null, ''); return; }
    if (a.own) { chosen = a; tell(a, ''); return; }
    library().then(function () {
      if (input.value !== given) return;
      chosen = byId.get(a.id) || null;
      if (chosen) tell(chosen, '');
    });
  }
  fill();
  window.addEventListener('pageshow', fill);          /* the browser has put back what was typed before */
  window.addEventListener('xl-order', fill);
  requestAnimationFrame(function () { requestAnimationFrame(function () { rig.classList.add('is-live'); }); });

  XLForm(form, [
    { at: input, under: box, problem: function () { return input.value.trim() || form.elements.message.value.trim() ? '' : say('Tell us the arm, or what it should do.', '请填写机械臂，或者说明要让它做什么'); } },
    XLForm.email(form.elements.email)
  ], function () { read(false); });
})();
