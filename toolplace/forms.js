/* The two ToolPlace forms. Both are plain POST forms that work without this file.
   Publish: shows, while you type, what a robot would read. Request: keeps the picked tools in step with the request list. */
(function () {
  'use strict';
  var zh = /^zh/i.test(document.documentElement.lang || ''), here = new URLSearchParams(location.search);
  function each(list, f) { Array.prototype.forEach.call(list, f); }

  /* ---------- request ---------- */
  var req = document.querySelector('[data-request-form]');
  if (req) {
    var picks = req.querySelectorAll('[data-pick]'), job = req.querySelector('[data-job-text]'), need = req.querySelector('[data-need]'), sum = req.querySelector('[data-summary]');
    var known = {};
    each(picks, function (p) { known[p.getAttribute('data-pick')] = p; });
    var kept = window.XLRequest ? window.XLRequest.list() : [], asked = here.get('tool');
    if (asked && known[asked] && kept.indexOf(asked) < 0) kept.push(asked);
    kept.forEach(function (k) { if (known[k]) known[k].checked = true; });
    /* what was typed into the search on the tools page and found nothing: used once, then forgotten */
    try { var said = sessionStorage.getItem('xl-job'); if (said && job && !job.value && !kept.length) job.value = said; sessionStorage.removeItem('xl-job'); } catch (e) { /* private mode */ }
    var chosen = function () { var out = []; each(picks, function (p) { if (p.checked) out.push(p); }); return out; };
    var keep = function () {
      var on = chosen();
      if (window.XLRequest) window.XLRequest.set(on.map(function (p) { return p.getAttribute('data-pick'); }));
      sum.value = on.map(function (p) { return p.getAttribute('data-name'); }).join(', ');
      if (on.length || job.value.trim()) need.hidden = true;
    };
    req.addEventListener('change', keep);
    job.addEventListener('input', keep);
    keep();
    req.addEventListener('submit', function (e) {
      keep();
      if (chosen().length || job.value.trim()) return;
      e.preventDefault();
      need.hidden = false;
      need.scrollIntoView({ block: 'center' });
      picks[0].focus({ preventScroll: true });
    });
  }

  /* ---------- publish ---------- */
  var form = document.querySelector('[data-tool-form]');
  if (!form) return;
  var X = window.XLLive, pv = document.querySelector('[data-preview]'), fold = form.querySelector('[data-fold]');
  var cardEl = document.querySelector('[data-pv-card]'), meter = document.querySelector('[data-pv-meter]');
  var panelEl = document.querySelector('[data-pv-panel]'), empty = document.querySelector('[data-pv-empty]');
  var canvas = pv && pv.querySelector('canvas'), compiled = form.querySelector('[data-compiled]'), save = form.querySelector('[data-save]'), link = form.querySelector('[data-link]');
  var viewer = X && canvas ? new X.Viewer(canvas) : null, none = panelEl ? panelEl.innerHTML : '';
  var KEYS = ['what', 'does', 'use', 'avoid', 'done', 'fail'], LEVELS = ['passive', 'sensing', 'actuating'], enc = window.TextEncoder ? new TextEncoder() : null;
  function bytes(s) { return enc ? enc.encode(s).length : unescape(encodeURIComponent(s)).length; }
  function val(name) { var el = form.elements[name]; return el && el.value != null ? String(el.value).trim() : ''; }
  function num(name) { var v = parseFloat(val(name)); return isFinite(v) && v > 0 ? v : 0; }

  function gather() {
    var t = { card: {}, level: parseInt(val('level'), 10) || 0, act: [], obs: [] }, i, n;
    KEYS.forEach(function (k) { var el = form.querySelector('[data-k="' + k + '"]'); t.card[k] = el ? el.value.trim() : ''; });
    t.mass = num('mass_kg');
    t.size = [num('size_x_mm'), num('size_y_mm'), num('size_z_mm')];
    t.sitename = val('working_part');
    t.sitekind = val('working_part_kind') || 'plane';
    for (i = 1; i <= 4; i++) {
      n = val('control_' + i + '_name');
      if (n && t.level >= 2) t.act.push({ name: n, type: val('control_' + i + '_type') || 'on/off', unit: val('control_' + i + '_unit'), min: val('control_' + i + '_min'), max: val('control_' + i + '_max') });
      n = val('reading_' + i + '_name');
      if (n && t.level >= 1) t.obs.push({ name: n, unit: val('reading_' + i + '_unit') });
    }
    t.supply = t.level >= 1 ? val('supply') : '';
    t.amp = t.level >= 1 ? val('max_current_a') : '';
    t.bus = t.level >= 1 ? val('bus') : '';
    return t;
  }

  var sig = '', boxsig = '';
  function render() {
    var t = gather(), total = 0, open = !!(fold && fold.open);
    if (pv) pv.hidden = !open;
    if (cardEl) KEYS.forEach(function (k) {
      var dd = cardEl.querySelector('[data-k="' + k + '"]');
      if (dd && dd.textContent !== t.card[k]) dd.textContent = t.card[k];
      total += bytes(t.card[k]);
    });
    if (meter) {
      meter.style.setProperty('--v', Math.min(100, total / 512 * 100) + '%');
      meter.classList.toggle('is-over', total > 512);
      meter.lastElementChild.textContent = total + ' / 512 ' + (zh ? '字节' : 'bytes');
    }
    var s = t.size, has = !!(s[0] && s[1] && s[2]);
    if (viewer) {
      if (has) {
        var x = s[0] / 1000, y = s[1] / 1000, z = s[2] / 1000, kind = t.sitekind;
        var tool = { bbox: [[-x / 2, -y / 2, 0], [x / 2, y / 2, z]], site: { name: t.sitename, kind: kind, at: kind === 'edge' ? [0, 0, z * 0.7] : [0, 0, z], size: kind === 'plane' ? [x, y] : [z * 0.5, 0.002] } };
        var key = JSON.stringify(tool);
        if (key !== boxsig) { boxsig = key; viewer.set(tool); }
      }
      canvas.style.visibility = has ? '' : 'hidden';
      if (empty) empty.hidden = has;
    }
    if (pv) pv.classList.toggle('has-box', has);
    if (X && panelEl) {
      var shown = {
        act: t.act.map(function (a) {
          var lo = parseFloat(a.min), hi = parseFloat(a.max);
          return a.type === 'level' ? { name: a.name, kind: 'level', unit: a.unit, min: isFinite(lo) ? lo : 0, max: isFinite(hi) ? hi : 100 } : { name: a.name, kind: 'switch' };
        }),
        obs: t.obs.map(function (o) { return { name: o.name, unit: o.unit }; })
      };
      var now = JSON.stringify(shown);
      if (now !== sig) {
        sig = now;
        if (shown.act.length || shown.obs.length) X.panel(panelEl, shown, { still: true }); else panelEl.innerHTML = none;
      }
    }
    return t;
  }

  /* the same answers as text: sent along with the form, and what "Save a copy" downloads */
  function compile(t) {
    var out = ['# ToolPlace design, xilume.co'], total = 0;
    if (val('goal')) out.push('goal: ' + val('goal'));
    if (val('brief')) out.push('brief: ' + val('brief'));
    out.push('design: ' + val('design_link'));
    out.push('licence: ' + val('licence'));
    KEYS.forEach(function (k) { out.push(k + ': ' + t.card[k]); total += bytes(t.card[k]); });
    out.push('card_bytes: ' + total + ' of 512');
    out.push('level: ' + t.level + ' (' + LEVELS[t.level] + ')');
    if (t.mass) out.push('mass_kg: ' + t.mass);
    if (t.size[0] || t.size[1] || t.size[2]) out.push('size_mm: [' + t.size.join(', ') + ']');
    if (t.sitename) out.push('working_part: ' + t.sitename + ' (' + t.sitekind + ')');
    if (t.act.length) {
      out.push('controls:');
      t.act.forEach(function (a) { out.push('  - ' + a.name + ', ' + a.type + (a.unit ? ', ' + a.unit : '') + (a.min !== '' || a.max !== '' ? ', ' + (a.min === '' ? '?' : a.min) + ' to ' + (a.max === '' ? '?' : a.max) : '')); });
    }
    if (t.obs.length) {
      out.push('readings:');
      t.obs.forEach(function (o) { out.push('  - ' + o.name + (o.unit ? ', ' + o.unit : '')); });
    }
    if (t.supply) out.push('supply: ' + t.supply);
    if (t.amp) out.push('max_current_a: ' + t.amp);
    if (t.bus) out.push('bus: ' + t.bus);
    if (val('notes')) out.push('notes: ' + val('notes'));
    return out.join('\n');
  }

  /* parts a passive or sensing tool does not need; the link is only needed for a listing */
  function gate() {
    var lv = parseInt(val('level'), 10) || 0;
    each(form.querySelectorAll('[data-needs]'), function (g) {
      var off = lv < +g.getAttribute('data-needs');
      g.hidden = off;
      each(g.querySelectorAll('input, select, textarea'), function (el) { el.disabled = off; });
    });
    if (link) link.required = val('goal') !== 'Only write the description';
  }

  /* show two rows; "Add" brings in the next one */
  each(form.querySelectorAll('.group'), function (group) {
    var rows = Array.prototype.slice.call(group.querySelectorAll('[data-row]')), add = group.querySelector('[data-add]');
    if (!rows.length || !add) return;
    rows.forEach(function (r, i) {
      var filled = Array.prototype.some.call(r.querySelectorAll('input'), function (el) { return el.value; });
      if (i > 1 && !filled) r.hidden = true;
    });
    function sync() { add.hidden = !rows.some(function (r) { return r.hidden; }); }
    add.addEventListener('click', function () {
      var next = rows.filter(function (r) { return r.hidden; })[0];
      if (next) { next.hidden = false; var first = next.querySelector('input'); if (first) first.focus(); }
      sync();
    });
    sync();
  });

  if (save) {
    save.hidden = false;
    save.addEventListener('click', function () {
      var t = gather(), text = compile(t) + '\n';
      var slug = (t.card.what || 'tool').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'tool';
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      a.download = 'toolplace-' + slug + '.txt';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
  }

  /* a worked example: the clothes iron, as it is described on its own page */
  var EXAMPLE = {
    tool_does: 'Flattens fabric with a heated flat plate.',
    card_use: 'Set heat to on. Press the sole flat on the fabric. Move in slow straight strokes.',
    card_avoid: 'Do not touch skin or plastic with the sole. Do not leave the sole on one place for more than 3 s.',
    card_done: 'The fabric is flat and has no wrinkles.', card_fail: 'Heat goes off after 60 s: set heat to off, then set heat to on.',
    mass_kg: '0.76', size_x_mm: '100', size_y_mm: '236', size_z_mm: '124', working_part: 'sole', working_part_kind: 'plane', level: '2 actuating',
    control_1_name: 'heat', control_1_type: 'on/off', reading_1_name: 'heat_on', reading_2_name: 'on_time', reading_2_unit: 's'
  };
  var starter = form.querySelector('[data-starter]');
  if (starter) {
    starter.hidden = false;
    starter.querySelector('[data-example]').addEventListener('click', function () {
      each(form.querySelectorAll('[data-needs] input, [data-needs] select'), function (el) { el.disabled = false; });
      Object.keys(EXAMPLE).forEach(function (k) { var el = form.elements[k]; if (el) el.value = EXAMPLE[k]; });
      if (!val('tool_what')) form.elements.tool_what.value = 'electric clothes iron';
      gate();
      render();
    });
    starter.querySelector('[data-clear]').addEventListener('click', function () {
      each(fold.querySelectorAll('input:not([type="radio"]), textarea, select'), function (el) { el.value = ''; });
      render();
    });
  }

  /* "Design this tool" on the briefs page */
  var BRIEFS = { gripper: 'gripper', suction: 'suction cup', soldering: 'soldering iron', pipette: 'pipette', turner: 'kitchen turner', brush: 'brush' }, brief = here.get('brief');
  if (brief && Object.prototype.hasOwnProperty.call(BRIEFS, brief)) {
    form.querySelector('[data-brief]').value = BRIEFS[brief];
    if (!val('tool_what')) form.elements.tool_what.value = BRIEFS[brief];
  }

  form.addEventListener('input', render);
  form.addEventListener('change', function () { gate(); render(); });
  form.addEventListener('submit', function () { if (compiled) compiled.value = compile(gather()); });
  if (fold) fold.addEventListener('toggle', render);
  gate();
  render();
})();
