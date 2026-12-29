/* The form on /toolplace/publish/files/. While the maker types it fills in the product card and writes the description (tool_json).
   The form is a plain POST and works without this file. Nothing here is sent by a script and nothing of the form is stored.
   drop.mjs (the 3D file) talks to this file through window.XLPublish:
     shape(result or null)   a file was opened, changed or removed. result: { example, size_mm, bounds, points, unit, side (1 to 6), quarter }. Never the name of the file.
     picture(view)           the open view of model-view.mjs: its first picture goes on the card
     fill()                  "Fill in the size": the three sizes go into the fields and stay in step with the file until the maker changes them
   Mass and balance point are never filled in by the page. Every text comes from the page (scripts/toolplace/files.py).
   The first part, window.XLBring, serves /toolplace/publish/scan/ too, which loads this file before its own (the rest does nothing there). It reads a link and a
   mass as scripts/toolplace/designs.py reads them (https, kilograms), so that nothing passes on a page that is refused when the tool is listed.
     link(input, words)      watches a field for an address and returns its rule for XLForm. words: { link, link_odd, link_use }
     grams(text, unit)       grams from a mass as people write it, 0 when it is none. unit: what a bare number counts in, 'g' or 'kg' */
window.XLBring = (function () {
  'use strict';
  var PLAIN = /^https:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[^\s"'<>\\`{}|^]*)?$/, EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/, NAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

  /* the address when it is a plain https address of a named host, else '' */
  function https(text) {
    var u;
    try { u = new URL(text); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || u.username || u.password || !NAME.test(u.hostname) || EMAIL.test(text)) return '';
    return [text, u.href].filter(function (x) { return PLAIN.test(x) && x.length <= 300; })[0] || '';
  }
  /* most people paste a repository without the scheme */
  function bare(text) { return !/^[a-z][a-z0-9+.-]*:/i.test(text) && /^[^\s\/.]+\.[^\s\/]+/.test(text) ? https('https://' + text) : ''; }
  /* the https form of an address that begins with http://, or the address in the words around it */
  function instead(text) {
    var found = /https?:\/\/[^\s"'<>\\`{}|^，。；、（）]+/i.exec(text);
    return found ? https(found[0].replace(/^https?/i, 'https')) : '';
  }

  function link(input, words) {
    var line = document.getElementById(input.id + '-err'), offer = document.createElement('button');
    offer.type = 'button'; offer.className = 'tlink scan__offer'; offer.hidden = true;
    line.after(offer);
    function problem() {
      var text = input.value.trim(), good = https(text) || bare(text), other = good ? '' : instead(text);
      if (good && good !== input.value) input.value = good;
      offer.hidden = !other; offer.textContent = other ? words.link_use.replace('{link}', other) : ''; offer.xl = other;
      return good || !text ? '' : /^https:/i.test(text) ? words.link_odd : words.link;
    }
    function clear() { line.textContent = ''; input.removeAttribute('aria-invalid'); offer.hidden = true; }
    input.addEventListener('input', clear);
    input.addEventListener('change', function () { var text = problem(); line.textContent = text; if (text) input.setAttribute('aria-invalid', 'true'); });
    offer.addEventListener('click', function () {
      input.value = offer.xl;
      ['input', 'change'].forEach(function (name) { input.dispatchEvent(new Event(name, { bubbles: true })); });
      input.focus({ preventScroll: true });
    });
    return problem;
  }

  /* a comma or a point before exactly three figures separates thousands: 1,250 g and 1.250 g are 1250 g. 0,250 and 85,5 are decimals, and so is 1,250 kg */
  function grams(text, unit) {
    var found = /^([1-9]\d{0,2}(?:[.,]\d{3})+|\d+)?(?:[.,](\d+))?(?:(kg|kilos?|kilograms?|千克|公斤)|g|gr|grams?|克)?\.?$/i.exec(String(text).replace(/\s/g, '').replace(/，/g, ',').replace(/．/g, '.'));
    if (!found || !(found[1] || found[2])) return 0;
    var heavy = !!found[3] || (unit === 'kg' && /[\d.,]$/.test(text.trim())), whole = found[1] || '0', cut = whole.split(/[.,]/);
    var v = heavy && cut.length === 2 && !found[2] ? cut.join('.') : cut.join('') + '.' + (found[2] || '0');
    return Math.round(parseFloat(v) * (heavy ? 1000 : 1) * 1000) / 1000;
  }
  return { link: link, https: https, grams: grams };
})();

(function () {
  'use strict';
  var d = document, form = d.querySelector('[data-tool-form]');
  if (!form || !window.XLForm || !window.XLBring) return;
  var $ = function (s, c) { return (c || form).querySelector(s); }, $$ = function (s, c) { return Array.prototype.slice.call((c || form).querySelectorAll(s)); };
  var zh = /^zh/i.test(d.documentElement.lang || ''), here = new URLSearchParams(location.search), el = form.elements;
  var TEXT = JSON.parse(form.getAttribute('data-texts')), PLANNED = JSON.parse(form.getAttribute('data-planned')), KEYS = ['does', 'use', 'avoid', 'done', 'fail'], FROM = ['size_x_mm', 'size_y_mm', 'size_z_mm'];
  var link = el.design_link, note = $('[data-link-note]'), fold = $('[data-details]'), hint = $('#design-link-hint'), enc = window.TextEncoder ? new TextEncoder() : null;
  var asked = here.get('tool'), brief = asked && Object.prototype.hasOwnProperty.call(PLANNED, asked) ? asked : '', plan = brief ? PLANNED[brief] : null, shape = null, filled = false, leaving = false;
  function bytes(s) { return enc ? enc.encode(s).length : unescape(encodeURIComponent(s)).length; }
  function val(name) { var x = el[name]; return x && x.value != null ? String(x.value).trim() : ''; }
  function num(name) { var v = parseFloat(val(name).replace(',', '.')); return isFinite(v) && v > 0 ? v : 0; }
  /* a figure of a control: below zero too, with a decimal point or comma, "10,000" and what a Chinese keyboard writes. '' when it is none */
  function figure(name) {
    var v = val(name).normalize('NFKC').replace(/^[\u2212\u2013]/, '-');
    v = /^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(v) ? v.replace(/,/g, '') : v.replace(',', '.');
    return v !== '' && isFinite(v) ? v : '';
  }
  function kilos() { return window.XLBring.grams(val('mass_kg'), 'kg') / 1000; }
  function own() { return shape && !shape.example ? shape : null; }

  function gather() {
    var t = { card: {}, level: val('level') ? parseInt(val('level'), 10) : 0, act: [], obs: [], size: FROM.map(num) }, lv = t.level || 2, i, n;
    if (val('tool_what')) t.card.what = val('tool_what');
    KEYS.forEach(function (k) { var v = $('[data-k="' + k + '"]').value.trim(); if (v) t.card[k] = v; });
    for (i = 1; i <= 4; i++) {
      n = val('control_' + i + '_name');
      if (n && lv >= 2) t.act.push({ name: n, type: val('control_' + i + '_type'), unit: val('control_' + i + '_unit'), min: figure('control_' + i + '_min'), max: figure('control_' + i + '_max') });
      n = val('reading_' + i + '_name');
      if (n) t.obs.push({ name: n, unit: val('reading_' + i + '_unit') });
    }
    t.harmless = $('[data-hazard-none]').checked;
    t.hazards = $$('[data-hazard]').filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-hazard'); });
    return t;
  }
  /* the description in the form scripts/add-design.py reads. What nobody gave is left out */
  function listing(t) {
    var r4 = function (v) { return Math.round(v * 1e4) / 1e4; }, s = t.size, has = s[0] && s[1] && s[2], o = { format: 'toolplace-listing/2' }, about = { protocol: 'ToolIF 1.0' }, part = {}, file = own();
    var said = function (text) { var x = {}; x[/[\u3400-\u9fff]/.test(text) ? 'zh' : 'en'] = text; return x; };
    if (t.card.what) o.name = said(t.card.what);
    if (t.card.does) o.does = said(t.card.does);
    if (val('category')) o.category = val('category');
    if (brief) o.brief = brief;
    if (val('name')) o.maker = val('name');
    if (val('licence')) o.licence = val('licence');
    if (!link.disabled && val('design_link')) o.design = val('design_link');
    if (val('build')) o.build = val('build');
    o.mount = 'Xilume Basalt';
    o.frame = { origin: "centre of the top of the maker's part, tool module not included", z: 'away from the arm', handedness: 'right', units: 'm, kg, s, N' };
    if (t.level) about.level = t.level;
    if (Object.keys(t.card).length) about.card = t.card;
    if (kilos()) about.mass_kg = r4(kilos());
    if (num('com_z_mm')) about.centre_of_mass_m = [0, 0, r4(num('com_z_mm') / 1000)];
    if (has && file && filled) about.bounds_m = file.bounds.map(function (p) { return p.map(r4); });
    else if (has) about.bounds_m = [[r4(-s[0] / 2000), r4(-s[1] / 2000), 0], [r4(s[0] / 2000), r4(s[1] / 2000), r4(s[2] / 1000)]];
    if (val('working_part')) part.name = val('working_part');
    if (val('working_part_kind')) part.kind = val('working_part_kind');
    if (part.name || part.kind) {
      /* the far end: a part that reaches behind its mount face, for example with a cable, is longer than that */
      if (has || s[2]) part.at_m = [0, 0, has ? about.bounds_m[1][2] : r4(s[2] / 1000)];
      if (num('press_max_n')) part.press_n = [num('press_min_n'), num('press_max_n')];
      about.working_part = part;
    }
    if (t.act.length) about.controls = t.act.map(function (a) {
      var c = { name: a.name };
      if (a.type) c.type = a.type;          /* the preset of a planned tool names a control and leaves its type to the maker */
      if (a.type === 'level') { if (a.unit) c.unit = a.unit; if (a.min !== '') c.min = +a.min; if (a.max !== '') c.max = +a.max; c.off = Math.min(Math.max(c.min || 0, 0), a.max !== '' ? c.max : Infinity); }          /* off is zero, or what is nearest to it: -100 to 100 stops at 0 */ else if (a.type) c.off = 'off';
      return c;
    });
    if (t.obs.length) about.readings = t.obs.map(function (r) { var c = { name: r.name }; if (r.unit) c.unit = r.unit; return c; });
    if (num('max_current_a')) about.max_current_a = num('max_current_a');
    o.description = about;
    if (t.hazards.length) o.hazards = { en: t.hazards.join('. ') + '.' }; else if (t.harmless) o.hazards = {};          /* nothing chosen stays out, and then we ask */
    if (file) { o.model = { from: 'file', unit: file.unit, side: file.side, quarter: file.quarter }; if (file.points) o.model.points = file.points; }
    return o;
  }

  /* ---------- the card, the count and the description, after every change ---------- */
  function update() {
    var t = gather(), total = 0, s = t.size, size = s[0] && s[1] && s[2] ? s : shape ? shape.size_mm : null;
    var shown = { name: t.card.what, does: t.card.does, mass: kilos() ? Math.round(kilos() * 1e4) / 1e4 + '\u00a0kg' : '', size: size ? size.map(Math.round).join(' × ') + '\u00a0mm' : '',
      by: val('name') ? (zh ? val('name') + ' 提供' : 'By ' + val('name')) : '', seat: t.level ? TEXT['seat' + t.level] : '' };
    $$('[data-pv]').forEach(function (x) {
      var key = x.getAttribute('data-pv'), text = shown[key] || x.getAttribute('data-none');
      if (x.textContent !== text) x.textContent = text;
      x.classList.toggle('is-empty', !shown[key] && key !== 'by' && key !== 'seat');
    });
    Object.keys(t.card).forEach(function (k) { total += bytes(t.card[k]); });
    var meter = $('[data-meter]'), words = meter.lastElementChild, over = $('[data-long]');
    meter.style.setProperty('--v', Math.min(100, total / 5.12) + '%'); meter.classList.toggle('is-over', total > 512);
    words.textContent = words.getAttribute('data-text').replace('{n}', total);
    over.hidden = total <= 512; if (total > 512) over.textContent = TEXT.over.replace('{n}', total);
    var amp = $('[data-amp]'), much = num('max_current_a') > 3 ? TEXT.amp : ''; if (amp.textContent !== much) amp.textContent = much;
    var n = [t.card.does, t.card.use, t.card.avoid, t.card.done, t.card.fail, t.level, kilos(), s[0] && s[1] && s[2], num('com_z_mm'), val('working_part') || val('working_part_kind'), t.act.length, t.obs.length].filter(Boolean).length;
    var count = $('[data-count-filled]'); count.textContent = count.getAttribute('data-of').replace('{n}', n); count.classList.toggle('is-on', n > 0);
    $('[data-filled]').hidden = !(filled && own());
    el.tool_json.value = JSON.stringify(listing(t));
    return n;
  }

  /* ---------- what depends on an earlier answer ---------- */
  function gate() {
    var lv = val('level') ? parseInt(val('level'), 10) : 2, off = link.disabled, free = !!brief || el.goal.checked;
    $$('[data-needs]').forEach(function (g) { var no = lv < +g.getAttribute('data-needs'); g.hidden = no; $$('input, select', g).forEach(function (x) { x.disabled = no; }); });
    /* a link is needed for a listing; not for a planned tool, a description alone, or files that come by email */
    link.required = !free && !off;
    link.placeholder = off ? TEXT.none : 'https://';
    hint.textContent = off ? TEXT.hint_none : brief ? TEXT.hint_planned : TEXT.hint_link;
    $('[data-nolink]').hidden = false; $('[data-nolink-on]').hidden = off; $('[data-nolink-off]').hidden = !off;
    /* without a repository there is no licence in it */
    var repo = $('input[name="licence"][value^="As in"]');
    repo.disabled = off; repo.closest('.opt').classList.toggle('is-off', off);
    if (off && repo.checked) $('input[name="licence"][value="Not decided"]').checked = true;
    /* a licence that reserves commercial use: a workshop cannot simply build it */
    var nc = /^Non-commercial/.test(val('licence')), any = $('input[name="build"][value^="Any workshop"]');
    any.disabled = nc; if (nc) any.checked = false;
    $('[data-build-nc]').hidden = !nc;
  }
  function nolink(on) {
    /* the address steps aside while the files come by email, and a message about it goes with it */
    if (on) { link.xlKept = link.value; link.value = ''; link.dispatchEvent(new Event('input', { bubbles: true })); } else if (!link.value) link.value = link.xlKept || '';
    link.disabled = note.checked = on;          /* a checkbox, because the browser puts its state back after Back; a hidden field it does not */
    gate(); update();
  }
  $('[data-nolink-on]').addEventListener('click', function () { nolink(true); $('[data-nolink-off]').focus(); });
  $('[data-nolink-off]').addEventListener('click', function () { nolink(false); link.focus(); });
  var address = window.XLBring.link(link, TEXT);
  /* a robot sets a control by its name, so there is one of each. A name counts as scripts/toolplace/designs.py stores it: Motor speed is motor_speed */
  function twice(input) {
    var kind = input.name.split('_')[0], plain = function (x) { return x.disabled ? '' : x.value.trim().toLowerCase().replace(/[\s_]+/g, '_'); }, name = plain(input);
    return name && $$('input[name^="' + kind + '_"][name$="_name"]').some(function (x) { return x !== input && plain(x) === name && x.compareDocumentPosition(input) & 4; }) ? TEXT.twice.replace('{name}', input.value.trim()) : '';
  }
  var names = $$('input[name^="control_"][name$="_name"], input[name^="reading_"][name$="_name"]');
  function same() { names.forEach(function (x) { var text = twice(x), line = d.getElementById(x.id + '-err'); if (line.textContent !== text) line.textContent = text; if (text) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); }); }
  names.forEach(function (x) { x.addEventListener('change', same); x.addEventListener('input', function () { if (x.getAttribute('aria-invalid')) same(); }); });
  /* "None of these" and a hazard take each other away */
  form.addEventListener('change', function (e) {
    var x = e.target, none = $('[data-hazard-none]');
    if (x === none && x.checked) $$('[data-hazard]').forEach(function (h) { h.checked = false; }); else if (x.hasAttribute('data-hazard') && x.checked) none.checked = false;
  });
  /* two rows stand there; "Add" brings in the next one */
  function rows() {
    $$('[data-needs]').forEach(function (group) {
      var list = $$('[data-row]', group), add = $('[data-row-add]', group), rest = function () { add.hidden = !list.some(function (r) { return r.hidden; }); };
      list.forEach(function (r, i) { r.hidden = i > 1 && !$$('input, select', r).some(function (x) { return x.value; }); });
      rest();
      if (add.xl) return;
      add.xl = true;
      add.addEventListener('click', function () { var next = list.filter(function (r) { return r.hidden; })[0]; if (next) { next.hidden = false; $('input', next).focus(); } rest(); });
    });
  }

  /* ---------- the 3D file ---------- */
  function sizes() { shape.size_mm.forEach(function (v, i) { el[FROM[i]].value = String(Math.round(v)); }); }
  window.XLPublish = {
    shape: function (result) {
      var was = own(); shape = result;
      var old = $('[data-pic] canvas'); if (old && !result) { old.remove(); $('[data-pic]').classList.remove('has-pic'); }
      if (filled && own()) sizes();
      else if (filled && was) { FROM.forEach(function (n) { el[n].value = ''; }); filled = false; }
      update();
    },
    picture: function (v) {
      /* what the viewer shows before it is turned: the light, the paper and the viewpoint of every cover in the shop */
      var host = $('[data-pic]'), canvas = d.createElement('canvas'), pen = canvas.getContext('2d'), test = d.createElement('canvas').getContext('2d', { willReadFrequently: true }), tries = 0;
      canvas.width = canvas.height = 500; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', TEXT.pic); test.canvas.width = test.canvas.height = 2;
      (function snap() {
        if (!v.canvas.isConnected || v.turn !== 0 || ++tries > 240) return;
        var c = v.canvas, side = Math.min(c.width, c.height);
        test.clearRect(0, 0, 2, 2); test.drawImage(c, 0, 0, 2, 2);
        if (test.getImageData(0, 0, 1, 1).data[3] > 200) {
          pen.drawImage(c, (c.width - side) / 2, (c.height - side) / 2, side, side, 0, 0, 500, 500);
          if (!canvas.parentNode) { var old = $('canvas', host); if (old) old.remove(); host.append(canvas); host.classList.add('has-pic'); }
        }
        if (!v.steady) requestAnimationFrame(snap);
      })();
    },
    fill: function () {
      if (!own()) return;
      filled = true; sizes(); fold.open = true; update();
      var first = el.size_x_mm; first.closest('section').scrollIntoView({ block: 'center', behavior: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); first.focus({ preventScroll: true });
    }
  };
  form.addEventListener('input', function (e) { if (FROM.indexOf(e.target.name) >= 0) filled = false; });          /* the maker's own figure stays, also when the file is turned */

  /* ---------- a planned tool, only the description ---------- */
  if (brief) { var strip = $('[data-brief-strip]'); strip.hidden = false; strip.firstElementChild.textContent = TEXT.planned.replace('{name}', plan.name); $('[data-brief]').value = brief; }
  function preset() {          /* only into fields that are still empty: after Back the maker's own text is there */
    var put = function (name, v) { if (v && !val(name)) el[name].value = v; };
    if (plan) {
      put('tool_what', plan.name); put('category', plan.category); put('tool_does', plan.does); put('level', plan.level); put('working_part', plan.part);
      plan.controls.slice(0, 4).forEach(function (n, i) { put('control_' + (i + 1) + '_name', n); }); plan.readings.slice(0, 4).forEach(function (n, i) { put('reading_' + (i + 1) + '_name', n); });
    }
    if (here.get('goal') === 'describe' && !form.xlGoal) { form.xlGoal = true; el.goal.checked = true; fold.open = true; }
  }

  /* ---------- sending ---------- */
  var save = $('[data-save-json]'); save.hidden = false;
  save.addEventListener('click', function () {
    var a = d.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(listing(gather()), null, 2) + '\n'], { type: 'application/json' }));
    a.href = url; a.download = 'tool.json'; d.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  });
  function sync() { link.disabled = note.checked; gate(); rows(); return update(); }
  form.addEventListener('input', update);
  form.addEventListener('change', function () { gate(); update(); });
  /* leaving with a half-written form: the browser asks first. What the page itself wrote does not count */
  form.setAttribute('data-asks', '');          /* site.js then does not ask a second time at a language link */
  var typed = false; form.addEventListener('input', function (e) { if (e.isTrusted && e.target.name && e.target.name !== 'file_unit') typed = true; });
  window.addEventListener('beforeunload', function (e) { if (!leaving && typed) { e.preventDefault(); e.returnValue = ''; } });
  var limits = $$('[name^="control_"]').filter(function (x) { return /_(min|max)$/.test(x.name); });
  window.XLForm(form, [
    { at: el.tool_what, problem: function () { return val('tool_what') ? '' : TEXT.name; } },
    { at: link, problem: function () { return link.disabled ? '' : address() || (link.required && !val('design_link') ? TEXT.link : ''); } },
    window.XLForm.email(el.email)
  ].concat(limits.map(function (x) { return { at: x, problem: function () { var bad = !x.disabled && x.value.trim() && figure(x.name) === ''; if (bad) fold.open = true; return bad ? TEXT.figure : ''; } }; }), names.map(function (x) { return { at: x, problem: function () { var text = twice(x); if (text) fold.open = true; return text; } }; })), function () {
    update(); leaving = true;
    try { sessionStorage.setItem('xl-sent-tool', 'files'); } catch (e) { /* without storage the next page shows both ways on */ }
    /* what was left empty stays out of the email, and so does the unit switch of the 3D file */
    $$('input, textarea, select').forEach(function (x) { if (x.name && !/^_/.test(x.name) && !x.disabled && (x.name === 'file_unit' || (x.type !== 'radio' && x.type !== 'checkbox' && !x.value))) { x.disabled = true; x.xlEmpty = true; } });
  });
  /* back from the verification page, a reload, or no answer from it (forms.js): the browser has put the answers back */
  form.addEventListener('xl-ready', function () { leaving = false; $$('input, textarea, select').forEach(function (x) { if (x.xlEmpty) x.disabled = x.xlEmpty = false; }); preset(); if (sync() && !brief) fold.open = true; });
  preset(); sync();
})();
