/* The visitor's arm in four rows: flange, supply, bus and payload. Used by the arm check, the request form and the integration form.
   The rows are written by scripts/toolplace/forms.py (arm_rows), what is entered is kept by site.js (XLArm).
     XLArmRows(box, changed)        keeps the rows in box and XLArm in step; changed(arm) runs after every change
     XLArmRows.states(arm, zh, pub) what each entered value means for Basalt: { row, name, state, word, text, part }
                                    The check compares numbers and promises nothing: the supply rows state the number and carry no word,
                                    and a bus of the same kind is still checked with the visitor before anything is connected.
                                    pub: for an arm of the table, what its maker publishes: { flange, supply, bus }, '' when not stated.
                                    A row of such an arm that has no choice yet says what the maker publishes and asks for the choice
                                    (state "open"). It never falls back to what Basalt needs: that would read as data of the arm.
     XLArmRows.needs(arm, zh)       the parts it takes, as a list
     XLArmRows.report(arm, pub)     the same in English, for the hidden field arm_check of the forms
     XLArmRows.number(text, low, high)  a number the visitor typed, or null */
window.XLArmRows = (function () {
  'use strict';
  var chinese = /^zh/i.test(document.documentElement.lang || '');
  var NAMES = { flange: ['Flange', '法兰'], supply: ['Supply', '供电'], bus: ['Bus', '总线'] };
  var ASKED = { flange: ['Flange', '法兰'], supply: ['24 V at the wrist', '法兰处有 24 V 吗'], bus: ['Bus at the wrist', '法兰处的总线'] };          /* the names of the rows, as forms.py writes them */
  var STATE = { same: ['Same', '相同'], part: ['Needs a part', '需要一个零件'], ask: ['We check', '由我们核对'], open: ['Not chosen', '未选择'] };
  var PARTS = {
    plate: ['Adapter plate', '转接板'],
    power: ['24 V cable to the side port', '接到侧面接口的 24 V 电缆'],
    bus: ['Bus cable to the side port', '接到侧面接口的总线电缆']
  };
  /* the choices in English, for the mailbox */
  var CHOICE = {
    flange: { '31.5': '31.5 mm, 4 × M5', 40: '40 mm, 4 × M6', 50: '50 mm, 4 × M6', 63: '63 mm, 4 × M6', 80: '80 mm, 6 × M8', other: 'another pattern', unsure: 'not sure' },
    supply: { 24: '24 V', other: 'another voltage', none: 'none', unsure: 'not sure' },
    bus: { can: 'CAN', rs485: 'RS-485', other: 'another bus', none: 'none', unsure: 'not sure' }
  };
  /* state, English, Chinese, part. A row whose state is "says" has no word in front of its sentence */
  var MODEL = ['Name the maker and model when you write. A drawing can follow by email once we reply.', '来信时写明厂商和型号，图纸可以在我们回复后用邮件发来'];
  var SAY = {
    flange: {
      50: ['same', 'Basalt bolts to this pattern with four M6 screws.', 'Basalt 用四颗 M6 螺钉直接装在这种法兰上'],
      '*': ['part', 'An adapter plate goes between your flange and Basalt. It adds height and weight.', '法兰和 Basalt 之间要加一块转接板，它会增加高度和重量', 'plate'],
      other: ['ask', MODEL[0], MODEL[1]],
      unsure: ['ask', MODEL[0], MODEL[1]],
      /* an arm of the table whose pattern is none of the five */
      given: ['ask', 'The maker gives this flange as {f}. We compare it with the pattern of Basalt and tell you when we reply.', '厂家给出的法兰是 {f}，我们对照 Basalt 的孔位，回复时告诉你']
    },
    supply: {
      24: ['says', '24 V at the wrist. Basalt takes it from there and passes up to 3 A to the tool.', '法兰处有 24 V，Basalt 从这里取电，向工具提供最大 3 A'],
      low: ['says', '24 V, {a} A at the wrist. A tool that needs more gets 24 V through the side port of Basalt.', '法兰处有 24 V，{a} A。用电更大的工具从 Basalt 的侧面接口取 24 V'],
      '*': ['says', 'Basalt needs 24 V DC. A 24 V cable runs along the arm to the side port of Basalt.', 'Basalt 需要 24 V 直流，要沿机械臂走一根 24 V 电缆，接到 Basalt 的侧面接口', 'power'],
      unsure: ['says', 'The manual of the arm lists the supply at the tool connector.', '机械臂手册里有工具接口的供电参数']
    },
    bus: {
      can: ['says', 'Same kind of bus. We check bit rate and IDs with you before anything is connected.', '总线类型相同，接线前我们和你核对速率和 ID'],
      rs485: ['says', 'Basalt also takes RS-485. We check the protocol with you.', 'Basalt 也支持 RS-485，协议我们和你核对'],
      '*': ['part', 'Basalt needs CAN or RS-485. A bus cable runs from your controller or PC to the side port.', 'Basalt 需要 CAN 或 RS-485，要从控制器或电脑走一根总线电缆，接到侧面接口', 'bus'],
      unsure: ['ask', 'Tell us the controller and we find the bus with you.', '告诉我们控制器型号，我们和你一起确认']
    }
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
      if (!arm[row]) return { row: row, name: NAMES[row][k], state: 'open', word: '', text: waits(row, pub[row], k), said: pub[row] || '' };
      var v = String(arm[row]), low = row === 'supply' && v === '24' && +arm.amps > 0 && +arm.amps < 3;
      var s = row === 'flange' && v === 'other' && pub && pub.flange ? SAY.flange.given : SAY[row][low ? 'low' : v] || SAY[row]['*'];
      return { row: row, name: NAMES[row][k], state: s[0], word: s[0] === 'says' ? '' : STATE[s[0]][k], text: s[1 + k].replace('{a}', arm.amps).replace('{f}', pub && pub.flange), part: s[3] };
    });
  }
  function needs(arm, zh) {
    var k = (zh === undefined ? chinese : zh) ? 1 : 0;
    return [['Basalt, one per arm', 'Basalt，每台机械臂一个'][k]].concat(
      states(arm, zh).filter(function (s) { return s.part; }).map(function (s) { return PARTS[s.part][k]; }),
      ['One tool module in each tool (coming next)', '每把工具里一个工具模块（即将推出）'][k]);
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
    lines.push('What it takes: ' + needs(arm, false).join('; '));
    return lines.join('\n');
  }

  /* a number the visitor typed, with a point or a comma, also in the full-width digits of a Chinese keyboard;
     null when it is none, or outside low to high */
  function number(text, low, high) {
    var t = String(text).replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[\uFF0E\u3002\uFF0C]/g, '.').trim().replace(',', '.');
    var v = /^\d*\.?\d*$/.test(t) ? parseFloat(t) : NaN;
    return isFinite(v) && v >= (low || 0.01) && v <= (high || 1e6) ? Math.round(v * 100) / 100 : null;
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
    window.addEventListener('xl-arm', function () { if (!own) fill(); });
    window.addEventListener('pageshow', fill);
    fill();
    return {
      fill: fill,
      /* the field whose text is no number in its range, or null */
      wrong: function () { return pay.value.trim() && !number(pay.value, 0.1, 500) ? pay : null; },
      wrongAmps: function () { return !amps.disabled && amps.value.trim() && !number(amps.value, 0.1, 10) ? amps : null; }
    };
  }
  XLArmRows.states = states; XLArmRows.needs = needs; XLArmRows.report = report; XLArmRows.number = number;
  return XLArmRows;
})();
