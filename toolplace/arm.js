/* The visitor's arm in four rows: flange, supply, bus and payload. Used by the arm check, the request form and the integration form.
   The rows are written by scripts/toolplace/forms.py (arm_rows), what is entered is kept by site.js (XLArm).
     XLArmRows(box, changed)        keeps the rows in box and XLArm in step; changed(arm) runs after every change
     XLArmRows.states(arm, zh, pub) each entered value next to what Basalt needs: { row, name, state, word, lead, rest, text, plate }
                                    The check sets numbers side by side and promises nothing. There are two state words: "Same", for the
                                    hole pattern 50 mm, 4 × M6 and for nothing else, and "We check". A supply or bus row that can be
                                    stated starts with the fact itself (lead) and has no word. No cable, plate or port is named as
                                    the answer to a supply or a bus. text is what follows the word: lead and rest.
                                    pub: for an arm of the table, what its maker publishes, as published() writes it; '' when not stated.
                                    A row of such an arm that has no choice yet says what the maker publishes and asks for the choice
                                    (state "open"). It never falls back to what Basalt needs: that would read as data of the arm.
     XLArmRows.needs(arm, zh)       what it takes, as a list of sentences: four always, the adapter plate with another hole pattern
     XLArmRows.report(arm, pub)     the same in English, for the hidden field arm_check of the forms
     XLArmRows.published(rec, lang) a row of toolplace/arms/arms.json as text: { flange, supply, bus, amps, note }. note is what the maker
                                    adds to the current ("two pins; 1 A with one"): it stands in brackets after the current
     XLArmRows.firm(text)           the same text for the screen: "12 / 24 V", "7 × M6", "CRX-10iA", "ISO 9409-1-50-4-M6" and a question named in quotes stay on one line
     XLArmRows.number(text, low, high)  a number the visitor typed, or null */
window.XLArmRows = (function () {
  'use strict';
  var chinese = /^zh/i.test(document.documentElement.lang || '');
  var NAMES = { flange: ['Flange', '法兰'], supply: ['Supply', '供电'], bus: ['Bus', '总线'] };
  var ASKED = { flange: ['Flange', '法兰'], supply: ['24 V at the wrist', '法兰处有 24 V 吗'], bus: ['Bus at the wrist', '法兰处的总线'] };          /* the names of the rows, as forms.py writes them */
  var STATE = { same: ['Same', '相同'], ask: ['We check', '由我们核对'], open: ['Not chosen', '未选择'] };
  /* the choices in English, for the mailbox */
  var CHOICE = {
    flange: { '31.5': '31.5 mm, 4 × M5', 40: '40 mm, 4 × M6', 50: '50 mm, 4 × M6', '50-7': '50 mm, 7 × M6', 63: '63 mm, 4 × M6', 80: '80 mm, 6 × M8', other: 'another pattern', unsure: 'not sure' },
    supply: { 24: '24 V', other: 'another voltage', none: 'none', unsure: 'not sure' },
    bus: { can: 'CAN', rs485: 'RS-485', other: 'another bus', none: 'none', unsure: 'not sure' }
  };
  /* state, then English and Chinese: the fact the row starts with (rows of state "says" only) and the sentence after it. plate: another hole pattern */
  var DRAWING = ['Send the model or a drawing of the flange with your request.', '提交需求时请附上型号或法兰图纸'];
  var SAY = {
    flange: {
      50: { state: 'same', rest: ['Basalt bolts to this pattern with four M6 screws.', 'Basalt 用四颗 M6 螺钉直接装在这种法兰上'] },
      '50-7': { state: 'ask', rest: ['Basalt uses four M6 screws on this circle. We confirm the hole positions with you.', 'Basalt 在这个圆周上用四颗 M6 螺钉，孔位由我们和你确认'] },
      '*': { state: 'ask', plate: true, rest: ['Another hole pattern needs an adapter plate between the flange and Basalt. Send the model with your request.', '孔位不同时，法兰和 Basalt 之间要加转接板，提交需求时请写上型号'],
        /* the model of an arm of the table goes along by itself */
        listed: ['Another hole pattern needs an adapter plate between the flange and Basalt.', '孔位不同时，法兰和 Basalt 之间要加转接板'] },
      other: { state: 'ask', rest: DRAWING },
      unsure: { state: 'ask', rest: DRAWING },
      /* an arm of the table whose pattern is none of the choices */
      given: { state: 'ask', rest: ['The maker gives this flange as {f}. We compare it with the hole pattern of Basalt.', '厂家给出的法兰是 {f}，我们拿它和 Basalt 的孔位对照'] }
    },
    supply: {
      24: { state: 'says', lead: ['24 V at the wrist.', '法兰处有 24 V。'], rest: ['Basalt takes 24 V from the wrist. The arm’s manual lists the current, and a tool can draw no more than that.', 'Basalt 从法兰处取 24 V。电流见机械臂手册，工具最多只能用到这个值'] },
      amps: { state: 'says', lead: ['24 V, {a} A at the wrist.', '法兰处 24 V，{a} A。'], rest: ['A tool on this connector can draw no more than that.', '接在这个接口上的工具最多只能用到这个值'] },
      '*': { state: 'ask', rest: ['Basalt needs 24 V DC.', 'Basalt 需要 24 V 直流'] },
      unsure: { state: 'ask', rest: ['The arm’s manual lists the supply at the tool connector.', '机械臂手册里有工具接口的供电参数'] }
    },
    bus: {
      can: { state: 'says', lead: ['Same kind of bus.', '总线类型相同。'], rest: ['We check bit rate and IDs with you before anything is connected.', '接线前我们和你核对速率和 ID'] },
      rs485: { state: 'says', lead: ['Basalt also takes RS-485.', 'Basalt 也支持 RS-485。'], rest: ['We check the protocol with you.', '协议我们和你核对'] },
      '*': { state: 'ask', rest: ['Basalt needs CAN or RS-485. Tell us the controller.', 'Basalt 需要 CAN 或 RS-485，请告诉我们控制器型号'] },
      unsure: { state: 'ask', rest: ['Tell us the controller and we find the bus with you.', '告诉我们控制器型号，我们和你一起确认'] }
    }
  };
  var NEEDS = [
    ['Basalt, one per arm. Order by enquiry.', 'Basalt，每台机械臂一个，询价订购'],
    ['Power and bus from the arm’s tool connector to Basalt. We settle the cable with you.', '从机械臂工具接口到 Basalt 的供电和总线，电缆由我们和你一起确定'],
    ['A program on your controller or PC that speaks ToolIF. Ask us about it.', '控制器或电脑上支持 ToolIF 的程序，可以向我们咨询'],
    ['One tool module in each tool (coming next).', '每把工具里一个工具模块（即将推出）']
  ];
  var PLATE = ['An adapter plate between the flange and Basalt.', '法兰和 Basalt 之间的转接板'];
  var WRONG = {
    kg: ['Enter the payload in kilograms, for example 5.', '请填写以千克为单位的负载，例如 5'],
    kgRange: ['Enter a payload between 0.1 and 500 kg.', '请填写 0.1 到 500 kg 之间的负载'],
    amps: ['Enter the current in amperes, for example 1.5.', '请填写以安培为单位的电流，例如 1.5'],
    ampsRange: ['Enter a current between 0.1 and 10 A.', '请填写 0.1 到 10 A 之间的电流']
  };
  /* a row of a named arm that waits for the visitor: the words of the maker, never those of Basalt */
  function waits(row, said, k) {
    var where = ASKED[row][k];
    if (k) return (said ? '厂家公布：' + said : '厂家未给出') + '，请在“' + where + '”一项里选择';
    return (said ? 'As published: ' + said + '.' : 'Not stated by the maker.') + ' Choose it under “' + where + '”.';
  }
  function states(arm, zh, pub) {
    var k = (zh === undefined ? chinese : zh) ? 1 : 0;
    return ['flange', 'supply', 'bus'].filter(function (row) { return arm && (arm[row] || pub); }).map(function (row) {
      if (!arm[row]) return { row: row, name: NAMES[row][k], state: 'open', word: '', lead: '', rest: waits(row, pub[row], k), text: waits(row, pub[row], k), said: pub[row] || '' };
      var v = String(arm[row]), amps = row === 'supply' && v === '24' && +arm.amps > 0;
      var s = row === 'flange' && v === 'other' && pub && pub.flange ? SAY.flange.given : SAY[row][amps ? 'amps' : v] || SAY[row]['*'];
      var put = function (text) { return text.replace('{a}', arm.amps).replace('{f}', pub && pub.flange); };
      var lead = s.lead ? put(s.lead[k]) : '', rest = put((pub && s.listed || s.rest)[k]);
      /* what the maker adds to the current, as long as the current is the one the maker gives */
      var note = row === 'supply' && v === '24' && pub && pub.note && (+arm.amps || 0) === (+pub.amps || 0) ? pub.note : '';
      if (note) { lead = lead.slice(0, -1); rest = (k ? '（' + note + '）。' : '(' + note + '). ') + rest; }
      return { row: row, name: NAMES[row][k], state: s.state, word: s.state === 'says' ? '' : STATE[s.state][k], lead: lead, rest: rest, text: lead ? lead + (k ? '' : ' ') + rest : rest, plate: !!s.plate };
    });
  }
  function firm(text) {
    return text.replace(/(\d) (?=(?:V|A|kg|mm|N)(?![A-Za-z]))/g, '$1\u00a0').replace(/(\d) ([\/×]) (?=M?\d)/g, '$1\u00a0$2\u00a0')
      .replace(/ISO (?=\d)/g, 'ISO\u00a0').replace(/“[^”]*”/g, function (name) { return name.replace(/ /g, '\u00a0'); }).replace(/(\w)-(?=[\dA-Z])/g, '$1\u2011');
  }
  function published(rec, lang) {
    if (!rec) return undefined;
    var zh = lang === 'zh', text = function (value) { return !value ? '' : typeof value === 'string' ? value : value[lang]; };
    var supply = text(rec.supply), note = text(rec.supply_note);
    if (supply && rec.supply_a) supply += (zh ? '，' : ', ') + rec.supply_a + ' A';
    if (supply && note) supply += zh ? '（' + note + '）' : ' (' + note + ')';
    return { flange: text(rec.flange), supply: supply, bus: text(rec.bus), amps: rec.supply_a || 0, note: note };
  }
  function needs(arm, zh) {
    var k = (zh === undefined ? chinese : zh) ? 1 : 0, list = NEEDS.map(function (n) { return n[k]; });
    if (states(arm, zh).some(function (s) { return s.plate; })) list.splice(1, 0, PLATE[k]);
    return list;
  }
  function report(arm, pub) {
    if (!arm) return '';
    var lines = arm.name ? ['Arm: ' + arm.name + (arm.id ? '' : ' (typed by the visitor, not in the table)')] : [], entered = [];
    if (arm.flange) entered.push('flange ' + (CHOICE.flange[arm.flange] || arm.flange));
    if (arm.supply) entered.push('supply ' + (CHOICE.supply[arm.supply] || arm.supply));
    if (arm.amps) entered.push(arm.amps + ' A');
    if (arm.bus) entered.push('bus ' + (CHOICE.bus[arm.bus] || arm.bus));
    if (arm.payload) entered.push('payload ' + arm.payload + ' kg');
    if (entered.length) lines.push('Entered: ' + entered.join('; '));
    states(arm, false, pub).forEach(function (s) {
      lines.push(s.name + ': ' + (s.state === 'open' ? 'not chosen. ' + (s.said ? 'As published: ' + s.said + '.' : 'Not stated by the maker.') : (s.word ? s.word + '. ' : '') + s.text));
    });
    lines.push('What you need: ' + needs(arm, false).join(' '));
    return lines.join('\n');
  }

  /* what the visitor typed as a number: full-width digits and points of a Chinese keyboard become plain ones, a comma is a point */
  function plain(text) {
    var t = String(text);
    if (t.normalize) t = t.normalize('NFKC');
    return t.replace(/\u3002/g, '.').trim().replace(',', '.');
  }
  /* null when it is no number, or outside low to high */
  function number(text, low, high) {
    var t = plain(text), v = /^\d*\.?\d*$/.test(t) ? parseFloat(t) : NaN;
    return isFinite(v) && v >= (low || 0.01) && v <= (high || 1e6) ? Math.round(v * 100) / 100 : null;
  }
  /* the sentence for a field that holds no number, or one outside its range; '' when all is well */
  function problem(field, low, high, key) {
    if (!field.value.trim() || number(field.value, low, high)) return '';
    return WRONG[isFinite(parseFloat(plain(field.value))) && /^\d*\.?\d*$/.test(plain(field.value)) ? key + 'Range' : key][chinese ? 1 : 0];
  }
  function XLArmRows(box, changed) {
    var amps = box.querySelector('[name="arm_supply_a"]'), pay = box.querySelector('[name="arm_payload_kg"]'), model = box.querySelector('[name="arm"]'), own = false;
    function picked(name) { var r = box.querySelector('[name="' + name + '"]:checked'); return r ? r.value : ''; }
    /* the current belongs to 24 V only; a hidden field is not sent either */
    function shown() { amps.closest('[data-amps]').hidden = amps.disabled = picked('arm_supply') !== '24'; }
    function read() {
      var was = XLArm.get() || {}, arm = { flange: picked('arm_flange'), supply: picked('arm_supply'), bus: picked('arm_bus'), payload: number(pay.value, 0.1, 500) };
      if (arm.supply === '24') arm.amps = number(amps.value, 0.1, 10);
      var typed = model ? model.value.trim() : was.name;
      if (was.id && typed === was.name) arm.id = was.id;          /* another name is another arm */
      if (typed) arm.name = typed;
      return arm;
    }
    function fill() {
      var arm = XLArm.get() || {};
      [['arm_flange', arm.flange], ['arm_supply', arm.supply], ['arm_bus', arm.bus]].forEach(function (r) {
        Array.prototype.forEach.call(box.querySelectorAll('[name="' + r[0] + '"]'), function (i) { i.checked = i.value === r[1]; });
      });
      if (number(amps.value) !== (arm.amps || null)) amps.value = arm.amps || '';
      if (number(pay.value) !== (arm.payload || null)) pay.value = arm.payload || '';
      if (model && model.value.trim() !== (arm.name || '')) model.value = arm.name || '';
      shown();
      if (changed) changed(XLArm.get());
    }
    box.addEventListener('input', function (e) {
      if (!e.target.name) return;
      shown();
      own = true; XLArm.set(read()); own = false;
      if (changed) changed(XLArm.get());
    });
    /* "５,５" is written as 5.5 when the field is left */
    box.addEventListener('change', function (e) { var n = (e.target === amps || e.target === pay) && number(e.target.value); if (n) e.target.value = n; });
    window.addEventListener('xl-arm', function () { if (!own) fill(); });
    window.addEventListener('pageshow', fill);
    fill();
    return {
      fill: fill,
      /* the field whose text is no number in its range, or null */
      wrong: function () { return pay.value.trim() && !number(pay.value, 0.1, 500) ? pay : null; },
      wrongAmps: function () { return !amps.disabled && amps.value.trim() && !number(amps.value, 0.1, 10) ? amps : null; },
      /* the same as a sentence for the visitor, '' when all is well */
      payProblem: function () { return problem(pay, 0.1, 500, 'kg'); },
      ampsProblem: function () { return amps.disabled ? '' : problem(amps, 0.1, 10, 'amps'); }
    };
  }
  XLArmRows.states = states; XLArmRows.needs = needs; XLArmRows.report = report; XLArmRows.published = published; XLArmRows.firm = firm; XLArmRows.number = number;
  return XLArmRows;
})();
