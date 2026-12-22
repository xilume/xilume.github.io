/* The publish form. While you type it shows the card ToolPlace would hang on the wall and what a robot would read.
   The form is a plain POST and works without this file. Nothing here is sent by a script and nothing of the form is stored.
   drop.mjs (the file stage) talks to this file through window.XLPublish:
     shape(result or null)   a file was placed, changed or removed. result: { size_mm (the maker's part), total_mm (with the tool module),
                             points, unit, side (1 to 6), quarter, picture: { canvas, k, axis, top } }. Never the name of the file.
     fill()                  "Fill in the form": the three sizes go into the fields and are marked "from your file"
     name()                  what the maker typed as the tool's name
   Mass and balance point are never filled in by the page. */
(function () {
  'use strict';
  var d = document, zh = /^zh/i.test(d.documentElement.lang || ''), here = new URLSearchParams(location.search);
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  /* the Sent page: the mark that a design left this browser is read and removed, once a real visit has started */
  if (/\/publish\/sent\/$/.test(location.pathname)) {
    var seen = function () { try { sessionStorage.removeItem('xl-sent'); } catch (e) { /* private mode */ } };
    if (d.prerendering) d.addEventListener('prerenderingchange', seen, { once: true }); else seen();
  }
  var form = $('[data-tool-form]');
  if (!form) return;
  var X = window.XLLive, pv = $('[data-preview]'), fold = $('[data-fold]', form), link = $('[data-link]', form), linkNote = $('[data-link-note]', form);
  var cardEl = $('[data-pv-card]'), meter = $('[data-pv-meter]'), panelEl = $('[data-pv-panel]'), board = $('[data-pv-shape]'), wallCard = $('.pv__card'), robot = $('[data-pv-robot]');
  var KEYS = ['what', 'does', 'use', 'avoid', 'done', 'fail'], LEVELS = ['passive', 'sensing', 'actuating'], enc = window.TextEncoder ? new TextEncoder() : null;
  var BRIEFS = JSON.parse(form.getAttribute('data-briefs') || '{}'), brief = BRIEFS[here.get('brief')] ? here.get('brief') : '';
  var FROM = ['size_x_mm', 'size_y_mm', 'size_z_mm'], marked = {}, shape = null, MODULE = 19.5, sending = false;
  var ORIGIN = "top of the maker's part, tool module not included";
  function bytes(s) { return enc ? enc.encode(s).length : unescape(encodeURIComponent(s)).length; }
  function val(name) { var el = form.elements[name]; return el && el.value != null ? String(el.value).trim() : ''; }
  function num(name) { var v = parseFloat(val(name).replace(',', '.')); return isFinite(v) && v > 0 ? v : 0; }
  function set(name, value) { var el = form.elements[name]; if (el) el.value = value; }
  function say(el, key, n) { return (el.getAttribute(key) || '').replace('{n}', n); }
  function mm(v) { return String(Math.round(v)); }
  function calm() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  function gather() {
    var t = { card: {}, level: val('level') ? parseInt(val('level'), 10) : null, act: [], obs: [] }, i, n, lv;
    KEYS.forEach(function (k) { var el = $('[data-k="' + k + '"]', form); t.card[k] = el ? el.value.trim() : ''; });
    lv = t.level === null ? 2 : t.level;
    t.mass = num('mass_kg');
    t.size = [num('size_x_mm'), num('size_y_mm'), num('size_z_mm')];
    t.com = num('com_z_mm');
    t.sitename = val('working_part');
    t.sitekind = val('working_part_kind');
    t.press = [num('press_min_n'), num('press_max_n')];
    for (i = 1; i <= 4; i++) {
      n = val('control_' + i + '_name');
      if (n && lv >= 2) t.act.push({ name: n, type: val('control_' + i + '_type') || 'on/off', unit: val('control_' + i + '_unit'), min: val('control_' + i + '_min'), max: val('control_' + i + '_max') });
      n = val('reading_' + i + '_name');
      if (n && lv >= 1) t.obs.push({ name: n, unit: val('reading_' + i + '_unit') });
    }
    t.amp = lv >= 1 ? num('max_current_a') : 0;
    t.hazards = $$('[data-hazard]', form).filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-hazard'); });
    t.only = !!form.elements.goal.checked;
    return t;
  }

  /* ---------- the card on the wall: the picture. The board is the wall's: the mount face is its top edge, a line every 50 mm.
     A tool that is longer than the board is drawn smaller, lines included, and never cut. ---------- */
  var pen = board ? board.getContext('2d') : null;
  function picture(t) {
    if (!pen) return false;
    var box = board.parentNode, w = box.clientWidth, h = box.clientHeight, r = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return false;
    if (board.width !== Math.round(w * r) || board.height !== Math.round(h * r)) { board.width = Math.round(w * r); board.height = Math.round(h * r); }
    pen.setTransform(r, 0, 0, r, 0, 0);
    pen.clearRect(0, 0, w, h);
    var p = shape && shape.picture, s = t.size, typed = s[0] && s[2];
    var total = p ? shape.total_mm : typed ? s[2] + MODULE : 0, wide = p ? 0 : typed ? Math.max(s[0], 60) : 60;
    var K = Math.min(h / 254, (h - 30) / (total + 6), wide ? (w - 96) / wide : 9);
    wallCard.style.setProperty('--k', K.toFixed(4) + 'px');
    if (p) {          /* the points of the dropped file under the module, as the stage drew them */
      var f = K / p.k;
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(p.canvas, w / 2 - p.axis * f, -p.top * f, p.canvas.width * f, p.canvas.height * f);
      return true;
    }
    /* no file: the tool module, and under it the box the three sizes describe, or the room for a tool */
    var m = MODULE * K, x = (typed ? s[0] : 60) * K, z = (typed ? s[2] : 150) * K, l = w / 2 - x / 2;
    pen.lineJoin = 'round'; pen.lineWidth = 1.25; pen.strokeStyle = '#0b1326';
    pen.beginPath(); pen.moveTo(w / 2 - 30 * K, 0); pen.lineTo(w / 2 - 30 * K, m - 2); pen.quadraticCurveTo(w / 2 - 30 * K, m, w / 2 - 30 * K + 2, m); pen.lineTo(w / 2 + 30 * K - 2, m); pen.quadraticCurveTo(w / 2 + 30 * K, m, w / 2 + 30 * K, m - 2); pen.lineTo(w / 2 + 30 * K, 0); pen.stroke();
    pen.strokeStyle = typed ? '#0b1326' : '#8791a5'; pen.setLineDash([5, 4]);
    pen.beginPath(); pen.moveTo(l, m); pen.lineTo(l, m + z); pen.lineTo(l + x, m + z); pen.lineTo(l + x, m); pen.stroke();
    pen.setLineDash([]);
    if (!typed) return false;
    pen.strokeStyle = pen.fillStyle = '#c98a1b'; pen.lineWidth = 3; pen.lineCap = 'round';
    if (t.sitekind === 'point') { pen.beginPath(); pen.arc(w / 2, m + z, 3.5, 0, 6.2832); pen.fill(); }
    else if (t.sitekind) { var half = (t.sitekind === 'edge' ? 0.5 : 1) * x / 2; pen.beginPath(); pen.moveTo(w / 2 - half, m + z); pen.lineTo(w / 2 + half, m + z); pen.stroke(); }
    return true;
  }

  /* ---------- the preview ---------- */
  var sig = '';
  function more() { var s = $('.pv__scroll', robot); robot.classList.toggle('is-more', s.scrollHeight - s.scrollTop - s.clientHeight > 6); }
  function render() {
    var t = gather(), total = 0;
    $$('[data-pv-what]').forEach(function (el) { var text = t.card.what || el.getAttribute('data-none'); if (el.textContent !== text) el.textContent = text; });
    var does = $('[data-pv-does]'), nums = $('[data-pv-nums]'), by = $('[data-pv-by]'), lic = $('[data-pv-lic]'), pick = $('input[name="licence"]:checked', form);
    var len = t.size[2] || (shape ? shape.size_mm[2] : 0), parts = [];
    if (t.mass) parts.push(t.mass + ' kg');
    if (len) parts.push(say(nums, 'data-len', mm(len)));
    nums.innerHTML = parts.map(function (p) { return '<span>' + p + '</span>'; }).join(''); nums.hidden = !parts.length;
    by.textContent = val('name') ? say(by, 'data-text', val('name')) : by.getAttribute('data-none');
    if (pick) lic.textContent = pick.getAttribute('data-words');
    KEYS.forEach(function (k) {
      var dd = $('[data-k="' + k + '"]', cardEl);
      if (dd && dd.textContent !== t.card[k]) dd.textContent = t.card[k];
      total += bytes(t.card[k]);
    });
    meter.style.setProperty('--v', Math.min(100, total / 512 * 100) + '%');
    meter.classList.toggle('is-over', total > 512);
    meter.lastElementChild.textContent = say(meter, 'data-text', total);
    var bar = $('[data-pv-bytes]'); bar.textContent = say(bar, 'data-text', total);
    var over = $('[data-over]', form);
    over.hidden = total <= 512;
    if (total > 512) over.textContent = zh ? '工具卡有 ' + total + ' 字节，工具里能存 512 字节。可以先发送，我们一起缩短' : 'The card is ' + total + ' bytes and 512 fit in the tool. Send it as it is and we shorten it with you.';
    var drawn = picture(t);
    /* an empty board says how to fill it, where the sentence about the tool will stand */
    does.textContent = t.card.does || (drawn ? '' : does.getAttribute('data-none'));
    does.hidden = !does.textContent; does.classList.toggle('is-hint', !t.card.does);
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
        panelEl.hidden = !(shown.act.length || shown.obs.length);
        if (!panelEl.hidden) X.panel(panelEl, shown, { still: true }); else panelEl.innerHTML = '';
      }
    }
    /* how much of the description the maker has written: twelve answers */
    var filled = [t.card.does, t.card.use, t.card.avoid, t.card.done, t.card.fail, t.level !== null, t.mass, t.size[0] && t.size[1] && t.size[2], t.com, t.sitename || t.sitekind, t.act.length, t.obs.length].filter(Boolean).length;
    var count = $('[data-count-filled]', form);
    count.textContent = say(count, 'data-of', filled);
    count.classList.toggle('is-on', filled > 0);
    more();
    return t;
  }

  /* ---------- the same answers as text (sent along with the form) and in the form scripts/add-design.py reads ---------- */
  function placement() { return shape ? 'unit ' + shape.unit + '; side ' + shape.side + ' of 6' + (shape.quarter ? '; turned ' + shape.quarter * 90 + '°' : '') : ''; }
  function compile(t) {
    var out = ['# ToolPlace design, xilume.co'], total = 0;
    if (t.only) out.push('goal: only the ToolIF description, not listed');
    if (val('brief')) out.push('brief: ' + val('brief'));
    out.push('design: ' + (link.disabled ? 'files by email' : val('design_link')));
    out.push('licence: ' + val('licence'));
    if (val('build')) out.push('build: ' + val('build'));
    KEYS.forEach(function (k) { if (t.card[k]) out.push(k + ': ' + t.card[k]); total += bytes(t.card[k]); });
    out.push('card_bytes: ' + total + ' of 512');
    if (t.level !== null) out.push('level: ' + t.level + ' (' + LEVELS[t.level] + ')');
    if (t.mass) out.push('mass_kg: ' + t.mass);
    if (t.size[0] || t.size[1] || t.size[2]) out.push('size_of_part_mm: [' + t.size.join(', ') + '] (without the tool module)');
    if (t.com) out.push('balance_point_from_top_of_part_mm: ' + t.com);
    if (t.sitename || t.sitekind) out.push('working_part: ' + (t.sitename || '?') + (t.sitekind ? ' (' + t.sitekind + ')' : ''));
    if (t.press[0] || t.press[1]) out.push('press_force_n: ' + (t.press[0] || '?') + ' to ' + (t.press[1] || '?'));
    if (t.act.length) {
      out.push('controls:');
      t.act.forEach(function (a) { out.push('  - ' + a.name + ', ' + a.type + (a.unit ? ', ' + a.unit : '') + (a.min !== '' || a.max !== '' ? ', ' + (a.min === '' ? '?' : a.min) + ' to ' + (a.max === '' ? '?' : a.max) : '')); });
    }
    if (t.obs.length) {
      out.push('readings:');
      t.obs.forEach(function (o) { out.push('  - ' + o.name + (o.unit ? ', ' + o.unit : '')); });
    }
    if (t.amp) out.push('max_current_a: ' + t.amp);
    if (t.hazards.length) out.push('hazards: ' + t.hazards.join(', '));
    if (shape) out.push('shape: ' + shape.points + ' points, ' + shape.size_mm.map(mm).join(' x ') + ' mm; ' + ORIGIN + '; ' + placement());
    if (val('notes')) out.push('notes: ' + val('notes'));
    return out.join('\n');
  }
  function listing(t) {
    var r3 = function (v) { return Math.round(v * 1e6) / 1e6; }, s = t.size, des = { protocol: 'ToolIF 1.0' }, card = {}, o = { format: 'toolplace-listing/1' };
    KEYS.forEach(function (k) { if (t.card[k]) card[k] = t.card[k]; });
    o.name = { en: t.card.what || 'tool' };
    if (val('name')) o.maker = val('name');
    if (!link.disabled && val('design_link')) o.design = val('design_link');
    if (val('licence') && !/^(Not decided|As in)/.test(val('licence'))) o.licence = val('licence');
    o.mount = 'Xilume Basalt';
    o.frame = { origin: ORIGIN, z: 'away from the arm', handedness: 'right', units: 'm, kg, s, N' };
    if (shape) o.placement = { unit: shape.unit, side: shape.side, quarter: shape.quarter, points: shape.points };
    if (t.level !== null) des.level = t.level;
    des.card = card;
    if (t.mass) des.mass_kg = t.mass;
    if (t.com) des.centre_of_mass_m = [0, 0, r3(t.com / 1000)];
    if (s[0] && s[1] && s[2]) des.bounds_m = [[r3(-s[0] / 2000), r3(-s[1] / 2000), 0], [r3(s[0] / 2000), r3(s[1] / 2000), r3(s[2] / 1000)]];
    if (t.sitename || t.sitekind) {
      des.working_part = { name: t.sitename || 'working part' };
      if (t.sitekind) des.working_part.kind = t.sitekind;
      if (s[2]) des.working_part.at_m = [0, 0, r3(s[2] / 1000)];
      if (t.press[1]) des.working_part.press_n = [t.press[0] || 0, t.press[1]];
    }
    if (t.act.length) des.controls = t.act.map(function (a) {
      var c = { name: a.name, type: a.type === 'level' ? 'level' : 'on/off' };
      if (a.type === 'level') { if (a.unit) c.unit = a.unit; if (a.min !== '') c.min = +a.min; if (a.max !== '') c.max = +a.max; c.off = a.min !== '' ? +a.min : 0; } else c.off = 'off';
      return c;
    });
    if (t.obs.length) des.readings = t.obs.map(function (r) { var c = { name: r.name }; if (r.unit) c.unit = r.unit; return c; });
    if (t.amp) des.max_current_a = t.amp;
    o.description = des;
    if (t.hazards.length) o.hazards = { en: t.hazards.join('. ') + '.' };
    if (shape) o.shape = 'shape.ply';
    return o;
  }

  /* ---------- what depends on an earlier answer ---------- */
  function gate() {
    var lv = val('level') ? parseInt(val('level'), 10) : 2;
    $$('[data-needs]', form).forEach(function (g) {
      var off = lv < +g.getAttribute('data-needs');
      g.hidden = off;
      $$('input, select, textarea', g).forEach(function (el) { el.disabled = off; });
    });
    /* a link is needed for a listing; not for a brief, a description alone, or files that come by email */
    var free = !!brief || form.elements.goal.checked, off2 = link.disabled;
    link.required = !free && !off2;
    $('[data-link-opt]', form).hidden = !free || off2;
    if (!link.xl) link.xl = link.placeholder;
    link.placeholder = off2 ? link.getAttribute('data-none') : link.xl;
    var hint = $('[data-link-hint]', form);
    if (!hint.xl) hint.xl = hint.textContent;
    hint.textContent = off2 ? hint.getAttribute('data-none-hint') : brief ? hint.getAttribute('data-brief-hint') : hint.xl;
    $('[data-nolink]', form).hidden = false;
    $('[data-nolink-on]', form).hidden = off2;
    $('[data-nolink-off]', form).hidden = !off2;
    $('[data-link-field]', form).classList.toggle('is-off', off2);
    /* without a repository there is no licence in it */
    var own = $('input[name="licence"][value^="As in"]', form), lh = $('[data-lic-hint]', form);
    if (!lh.xl) lh.xl = lh.textContent;
    own.disabled = off2;
    if (off2 && own.checked) $('input[name="licence"][value="Not decided"]', form).checked = true;
    own.parentNode.classList.toggle('is-off', off2);
    lh.textContent = off2 ? lh.getAttribute('data-none') : lh.xl;
    /* a licence that reserves commercial use: a workshop cannot simply build it */
    var nc = /^Non-commercial/.test(val('licence')), any = $('input[name="build"][value^="Any workshop"]', form);
    any.disabled = nc;
    if (nc && any.checked) any.checked = false;
    $('[data-build-nc]', form).hidden = !nc;
  }
  function nolink(on) {
    /* the address steps aside while the files come by email, and a message about it goes with it */
    if (on) { link.xlKept = link.value; link.value = ''; link.dispatchEvent(new Event('input', { bubbles: true })); }
    else if (!link.value) link.value = link.xlKept || '';
    link.disabled = on;
    linkNote.checked = on;          /* a checkbox, because the browser puts its state back after Back; a hidden field it does not */
    gate(); render();
  }
  $('[data-nolink-on]', form).addEventListener('click', function () { nolink(true); $('[data-nolink-off]', form).focus(); });
  $('[data-nolink-off]', form).addEventListener('click', function () { nolink(false); link.focus(); });
  /* most people paste a repository without the scheme */
  function scheme() { var v = link.value.trim(); if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && /^[^\s\/.]+\.[^\s\/]+/.test(v)) link.value = 'https://' + v; }
  link.addEventListener('change', scheme);

  /* show two rows; "Add" brings in the next one */
  function rows() {
    $$('.group', form).forEach(function (group) {
      var list = $$('[data-row]', group), add = $('[data-add]', group);
      if (!list.length || !add) return;
      list.forEach(function (r, i) { r.hidden = i > 1 && !$$('input, select', r).some(function (el) { return el.value; }); });
      add.hidden = !list.some(function (r) { return r.hidden; });
      if (add.xl) return;
      add.xl = true;
      add.addEventListener('click', function () {
        var next = list.filter(function (r) { return r.hidden; })[0];
        if (next) { next.hidden = false; $('input', next).focus(); }
        add.hidden = !list.some(function (r) { return r.hidden; });
      });
    });
  }

  /* ---------- fields that came from the dropped file: the three sizes, nothing else ---------- */
  var filledNote = $('[data-filled]', form);
  function mark(name, on) {
    marked[name] = on;
    var el = form.elements[name], host = el && el.closest('.field'), m = host && $('[data-from]', host);
    if (m) m.hidden = !on;
  }
  function fromShape(all) {
    if (!shape) return;
    FROM.forEach(function (name, i) {
      if (!(marked[name] || (all && !val(name)))) return;
      set(name, mm(shape.size_mm[i]));
      mark(name, true);
    });
  }
  function helps() {
    $$('[data-shape]', form).forEach(function (h) {
      h.value = !shape ? '' : h.getAttribute('data-shape') === 'points' ? shape.points.toLocaleString('en-US') + ' points, ' + shape.size_mm.map(mm).join(' × ') + ' mm' : 'top of the part, tool module not included; ' + placement();
    });
    if (!FROM.some(function (n) { return marked[n]; })) filledNote.hidden = true;
  }
  form.addEventListener('input', function (e) {
    var n = e.target.name;
    if (marked[n]) { mark(n, false); helps(); }
  });
  window.XLPublish = {
    shape: function (result) {
      shape = result;
      if (!result) FROM.forEach(function (name) { if (marked[name]) { set(name, ''); mark(name, false); } });
      else fromShape(false);
      helps(); render();
    },
    fill: function () {
      fromShape(true); helps();
      fold.open = true;
      filledNote.hidden = !FROM.some(function (n) { return marked[n]; });
      render();
      /* the maker goes on with the first of the answers that are needed */
      var first = [form.elements.tool_what, link, form.elements.email].filter(function (el) { return !el.disabled && !el.value.trim(); })[0] || form.elements.tool_what;
      (filledNote.hidden ? first.closest('.field') : filledNote).scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
      first.focus({ preventScroll: true });
    },
    name: function () { return val('tool_what'); }
  };

  /* ---------- a worked example: the clothes iron, as it is described on its own page. It never touches the name ---------- */
  var EXAMPLE = {
    tool_does: 'Flattens fabric with a heated flat plate.',
    card_use: 'Set heat to on. Press the sole flat on the fabric. Move in slow straight strokes.',
    card_avoid: 'Do not touch skin or plastic with the sole. Do not leave the sole on one place for more than 3 s.',
    card_done: 'The fabric is flat and has no wrinkles.', card_fail: 'Heat goes off after 60 s: set heat to off, then set heat to on.',
    mass_kg: '0.76', working_part: 'sole', working_part_kind: 'plane', press_min_n: '2', press_max_n: '15', level: '2 actuating',
    control_1_name: 'heat', control_1_type: 'on/off', reading_1_name: 'heat_on', reading_2_name: 'on_time', reading_2_unit: 's', hazard_hot_surface: true, hazard_fire: true
  };
  var starter = $('[data-starter]', form), kept = null;
  function parts() { return $$('input, textarea, select', fold).filter(function (el) { return el.name && el.name !== 'goal'; }); }
  function put(el, v) { if (el.type === 'radio' || el.type === 'checkbox') el.checked = el.type === 'radio' ? el.value === v : !!v; else el.value = v == null ? '' : v; }
  starter.hidden = false;
  $('[data-example]', starter).addEventListener('click', function () {
    /* what the maker had written comes back with "Clear the details" */
    kept = parts().map(function (el) { return [el, el.type === 'radio' || el.type === 'checkbox' ? el.checked : el.value]; });
    $$('[data-needs] input, [data-needs] select', form).forEach(function (el) { el.disabled = false; });
    parts().forEach(function (el) { put(el, EXAMPLE[el.name]); });
    FROM.forEach(function (n) { mark(n, false); });
    $('[data-example]', starter).hidden = true; $('[data-example-on]', starter).hidden = false;
    helps(); sync();
    $('[data-clear]', starter).focus();
  });
  $('[data-clear]', starter).addEventListener('click', function () {
    (kept || []).forEach(function (p) { if (p[0].type === 'radio' || p[0].type === 'checkbox') p[0].checked = p[1]; else p[0].value = p[1]; });
    kept = null;
    $('[data-example]', starter).hidden = false; $('[data-example-on]', starter).hidden = true;
    sync();
    $('[data-example]', starter).focus();
  });

  /* ---------- "Design this tool" on an open brief, and "only the description" ---------- */
  if (brief) {
    var b = BRIEFS[brief], strip = $('[data-brief-strip]', form), lede = $('[data-lede]'), ledeBrief = $('[data-lede-brief]');
    strip.hidden = false;
    $$('[data-brief-name]').forEach(function (el) { el.textContent = b.name; });
    $('[data-brief-img]', strip).src = b.art;
    $('[data-brief]', form).value = brief;
    form.elements._subject.value = form.elements._subject.value.replace(' — ', ', brief: ' + b.what.toLowerCase() + ' — ');
    if (lede && ledeBrief) { lede.hidden = true; ledeBrief.hidden = false; }
    fold.open = true;
  }
  function prefill() {          /* only into fields that are still empty: after Back the maker's own text is there */
    if (brief) {
      var b = BRIEFS[brief];
      if (!val('tool_what')) set('tool_what', zh ? b.name : b.what);
      if (!val('level')) set('level', b.level);
      Object.keys(b.fields).forEach(function (k) { if (!val(k)) set(k, b.fields[k]); });
    }
    if (here.get('goal') === 'describe' && !form.xlGoal) { form.xlGoal = true; form.elements.goal.checked = true; fold.open = true; }
  }

  /* ---------- the preview is a column beside the form, and a bar that opens on a phone ---------- */
  var narrow = window.matchMedia ? matchMedia('(max-width: 900px)') : { matches: false };
  function column() { pv.open = !narrow.matches || pv.xlOpen === true; }
  $('summary', pv).addEventListener('click', function (e) { if (!narrow.matches) e.preventDefault(); else pv.xlOpen = !pv.open; });
  if (narrow.addEventListener) narrow.addEventListener('change', column);
  pv.addEventListener('toggle', render);
  $('.pv__scroll', robot).addEventListener('scroll', more, { passive: true });
  window.addEventListener('resize', more);
  if (window.ResizeObserver && board) new ResizeObserver(function () { picture(gather()); }).observe(board.parentNode);

  function sync() { link.disabled = linkNote.checked; rows(); gate(); render(); }
  form.addEventListener('input', render);
  form.addEventListener('change', function () { gate(); render(); });
  /* leaving with a half-written form: the browser asks first. Not while the form itself is leaving */
  function typed() { return $$('input[type="text"], input[type="url"], input[type="email"], textarea', form).some(function (el) { return el.name && !/^_/.test(el.name) && el.name !== 'description' && !el.disabled && el.value.trim() && !(brief && el.name === 'tool_what') && !BRIEF_FIELD(el.name); }); }
  function BRIEF_FIELD(name) { return !!(brief && BRIEFS[brief].fields[name] !== undefined); }
  window.addEventListener('beforeunload', function (e) { if (!sending && typed()) { e.preventDefault(); e.returnValue = ''; } });
  form.addEventListener('submit', scheme);          /* before the checks */
  XLForm(form, [
    { at: form.elements.tool_what, problem: function () { return val('tool_what') ? '' : zh ? '用几个词说出工具是什么，例如剥线钳' : 'Name the tool in a few words, for example cable stripper.'; } },
    { at: link, problem: function () { var v = val('design_link'); return link.disabled || (!v && !link.required) || /^https?:\/\/[^\s.]+\.\S+/i.test(v) ? '' : zh ? '请粘贴任何人都能打开的链接' : 'Paste a link that anyone can open.'; } },
    XLForm.email(form.elements.email)
  ], function () {
    var t = gather();
    $('[data-compiled]', form).value = compile(t);
    $('[data-json]', form).value = JSON.stringify(listing(t));
    helps();
    sending = true;
    /* what was left empty stays out of the email */
    $$('input, textarea, select', form).forEach(function (el) { if (el.name && !/^_/.test(el.name) && el.name !== 'language' && el.type !== 'radio' && el.type !== 'checkbox' && !el.value && !el.disabled) { el.disabled = true; el.xlEmpty = true; } });
  });
  /* back from the verification page, or a reload: the browser has put the answers back */
  window.addEventListener('pageshow', function () { sending = false; $$('input, textarea, select', form).forEach(function (el) { if (el.xlEmpty) { el.disabled = el.xlEmpty = false; } }); prefill(); column(); sync(); if (/^[1-9]/.test($('[data-count-filled]', form).textContent.replace(/\D*/, ''))) fold.open = true; });
  prefill(); column(); sync();
})();
