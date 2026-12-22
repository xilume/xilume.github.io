/* The visitor's arm in four rows: flange, supply, bus and payload. Used by the arm check, the request form and the integration form.
   The rows are written by scripts/toolplace/forms.py (arm_rows), what is entered is kept by site.js (XLArm).
     XLArmRows(box, changed)   keeps the rows in box and XLArm in step; changed(arm) runs after every change
     XLArmRows.states(arm)     what each entered value means for Basalt: { row, name, state, word, text, part }
                               The check compares numbers and promises nothing: the supply rows state the number and carry no word,
                               and a bus of the same kind is still checked with the visitor before anything is connected.
     XLArmRows.needs(arm)      the parts it takes, as a list
     XLArmRows.report(arm)     the same in English, for the hidden field arm_check of the forms */
window.XLArmRows = (function () {
  'use strict';
  var chinese = /^zh/i.test(document.documentElement.lang || '');
  var NAMES = { flange: ['Flange', '法兰'], supply: ['Supply', '供电'], bus: ['Bus', '总线'] };
  var STATE = { same: ['Same', '相同'], part: ['Needs a part', '需要一个零件'], ask: ['We check', '由我们核对'] };
  var PARTS = {
    plate: ['Adapter plate', '转接板'],
    power: ['24 V cable to the side port', '接到侧面接口的 24 V 电缆'],
    bus: ['Bus cable to the side port', '接到侧面接口的总线电缆']
  };
  /* state, English, Chinese, part. A row whose state is "says" has no word in front of its sentence */
  var SAY = {
    flange: {
      50: ['same', 'Basalt bolts to this pattern with four M6 screws.', 'Basalt 用四颗 M6 螺钉直接装在这种法兰上'],
      '*': ['part', 'An adapter plate goes between your flange and Basalt. It adds height and weight.', '法兰和 Basalt 之间要加一块转接板，它会增加高度和重量', 'plate'],
      other: ['ask', 'Send the model or a drawing of the flange with your request.', '提交需求时请附上型号或法兰图纸'],
      unsure: ['ask', 'Send the model or a drawing of the flange with your request.', '提交需求时请附上型号或法兰图纸']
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
  function states(arm, zh) {
    var k = (zh === undefined ? chinese : zh) ? 1 : 0;
    return ['flange', 'supply', 'bus'].filter(function (row) { return arm && arm[row]; }).map(function (row) {
      var v = String(arm[row]), low = row === 'supply' && v === '24' && +arm.amps > 0 && +arm.amps < 3, s = SAY[row][low ? 'low' : v] || SAY[row]['*'];
      return { row: row, name: NAMES[row][k], state: s[0], word: s[0] === 'says' ? '' : STATE[s[0]][k], text: s[1 + k].replace('{a}', arm.amps), part: s[3] };
    });
  }
  function needs(arm, zh) {
    var k = (zh === undefined ? chinese : zh) ? 1 : 0;
    return [['Basalt, one per arm', 'Basalt，每台机械臂一个'][k]].concat(
      states(arm, zh).filter(function (s) { return s.part; }).map(function (s) { return PARTS[s.part][k]; }),
      ['One tool module in each tool (coming next)', '每把工具里一个工具模块（即将推出）'][k]);
  }
  function report(arm) {
    if (!arm) return '';
    var unit = { flange: ' mm', supply: ' V', amps: ' A', payload: ' kg' }, lines = arm.name ? ['Arm: ' + arm.name] : [];
    lines.push('Entered: ' + ['flange', 'supply', 'amps', 'bus', 'payload'].filter(function (k) { return arm[k]; }).map(function (k) { return k + ' ' + arm[k] + (isFinite(arm[k]) ? unit[k] || '' : ''); }).join(', '));
    states(arm, false).forEach(function (s) { lines.push(s.name + ': ' + (s.word ? s.word + '. ' : '') + s.text); });
    lines.push('What it takes: ' + needs(arm, false).join('; '));
    return lines.join('\n');
  }

  /* a number the visitor typed, with a point or a comma; null when it is none, or outside low to high */
  function number(text, low, high) {
    var t = String(text).trim().replace(',', '.'), v = /^\d*\.?\d*$/.test(t) ? parseFloat(t) : NaN;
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
    return { fill: fill, wrong: function () { return pay.value.trim() && !number(pay.value, 0.1, 500) ? pay : null; } };
  }
  XLArmRows.states = states; XLArmRows.needs = needs; XLArmRows.report = report;
  return XLArmRows;
})();