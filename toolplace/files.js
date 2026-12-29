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
     measure(text, unit)     one figure as people write it, in that unit: 'mm', 'n', 'a', 'g', 'kg', or '' for a plain figure. NaN when it is not one
     grams(text, unit)       grams from a mass, 0 when it is none. unit: what a bare number counts in, 'g' or 'kg'
     figure(input, say)      watches a field for one figure and returns its rule for XLForm. say(value): the sentence for a value that cannot be used, or '' */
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

  /* A figure with another unit of the same kind is converted: 12 cm, 4.5 in, 500 mA. Marks for thousands count: 1,250.5 and 1.250,5 and 1 250. One mark before exactly
     three figures can mean both. In a small unit it separates thousands, in a large one it is the decimal mark: 1,250 g is 1250 g, 1,250 kg is 1.25 kg. A point does so for
     g and mA only, because a CAD program writes 35.250 mm. UNITS: for each unit of a field its own words first, then the others of the kind: [words, how many of the
     field's unit one of them is, marks that separate thousands] */
  var G = 'g|gr|grams?|克', KG = 'kg|kilos?|kilograms?|千克|公斤', UNITS = {
    g: [[G, 1, ',.'], [KG, 1000, '']],
    kg: [[KG, 1, ''], [G, 0.001, ',.']],
    mm: [['mm|millimet(?:er|re)s?|毫米', 1, ','], ['cm|centimet(?:er|re)s?|厘米|公分', 10, ''], ['m|met(?:er|re)s?|米', 1000, ''], ['in|inch(?:es)?|["\u201d]|[\'\u2019\u2032]{2}|英寸|吋', 25.4, '']],
    n: [['n|newtons?|牛顿?', 1, ','], ['kn|千牛', 1000, '']],
    a: [['a|amps?|amperes?|安培?', 1, ''], ['ma|毫安', 0.001, ',.']]
  };
  function measure(text, unit) {
    var said = String(text).normalize('NFKC').replace(/\u3002/g, '.').replace(/[\u2010-\u2014\u2212]/g, '-').replace(/\s+/g, ' ').trim().replace(/\.$/, '');          /* what a Chinese keyboard writes, too */
    var found = /^([+-]?) ?([1-9]\d{0,2}(?:([ ,.'\u2019])\d{3})(?:\3\d{3})*(?!\d)|\d+)?(?:([.,])(\d*))? ?(\D*)$/.exec(said);
    if (!found || !(found[2] || found[5]) || found[3] && found[3] === found[4]) return NaN;
    var kinds = UNITS[unit] || [['', 1, ',']], kind = found[6] ? kinds.filter(function (k) { return new RegExp('^(?:' + k[0] + ')$', 'i').test(found[6]); })[0] : kinds[0];
    if (!kind) return NaN;
    var cut = (found[2] || '0').split(found[3] || ' '), one = cut.length === 2 && !found[4] && /[.,]/.test(found[3]) && kind[2].indexOf(found[3]) < 0;
    return Math.round(parseFloat(found[1] + (one ? cut.join('.') : cut.join('') + '.' + (found[5] || '0'))) * kind[1] * 1e6) / 1e6;
  }
  function grams(text, unit) { var v = measure(text, unit); return v > 0 ? Math.round(v * (unit === 'kg' ? 1e6 : 1e3)) / 1e3 : 0; }
  /* The name of the field ends in its unit: size_x_mm, mass_kg. When the visitor leaves the field, the figure is written back as it was understood (12 cm becomes 120), and
     one that was not is said under the field at once. A field without a unit, the limit of a control, may be below zero */
  function figure(input, say) {
    var line = document.getElementById(input.id + '-err'), unit = input.name.split('_').pop();
    function problem() { return input.disabled || !input.value.trim() ? '' : say(measure(input.value, unit)); }
    function tell(text) { if (line) { line.textContent = text; if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); } }
    input.addEventListener('input', function () { tell(''); });
    input.addEventListener('change', function () {
      var v = measure(input.value, unit), text = input.value.trim();
      if ((v >= 0 || !UNITS[unit] && v < 0) && (parseFloat(text) !== v || !/^-?\d*\.?\d*$/.test(text))) input.value = String(v);
      tell(problem());
    });
    return problem;
  }
  return { link: link, https: https, measure: measure, grams: grams, figure: figure };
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
  function num(name) { var v = window.XLBring.measure(val(name), name.split('_').pop()); return v > 0 ? v : 0; }
  /* the limit of a control: below zero too. '' when it is no figure */
  function limit(name) { var v = window.XLBring.measure(val(name), ''); return isNaN(v) ? '' : v; }
  function kilos() { return window.XLBring.grams(val('mass_kg'), 'kg') / 1000; }
  function own() { return shape && !shape.example ? shape : null; }

  function gather() {
    var t = { card: {}, level: val('level') ? parseInt(val('level'), 10) : 0, act: [], obs: [], size: FROM.map(num) }, lv = t.level || 2, i, n;
    if (val('tool_what')) t.card.what = val('tool_what');
    KEYS.forEach(function (k) { var v = $('[data-k="' + k + '"]').value.trim(); if (v) t.card[k] = v; });
    for (i = 1; i <= 4; i++) {
      n = val('control_' + i + '_name');
      if (n && lv >= 2) t.act.push({ name: n, type: val('control_' + i + '_type'), unit: val('control_' + i + '_unit'), min: limit('control_' + i + '_min'), max: limit('control_' + i + '_max') });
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
      if (a.type === 'level') { if (a.unit) c.unit = a.unit; if (a.min !== '') c.min = a.min; if (a.max !== '') c.max = a.max; c.off = Math.min(Math.max(c.min || 0, 0), a.max !== '' ? c.max : Infinity); }          /* off is zero, or what is nearest to it: -100 to 100 stops at 0 */ else if (a.type) c.off = 'off';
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
  function sizes() { shape.size_mm.forEach(function (v, i) { el[FROM[i]].value = String(Math.round(v)); el[FROM[i]].dispatchEvent(new Event('change')); }); }          /* change: a message under the field goes */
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
  limits.forEach(function (x) { window.XLBring.figure(x, function () { return ''; }); });
  /* the figures with a unit. What cannot be read is said, never left out in silence */
  var EXAMPLE = { mm: '120', kg: '0.42', N: '20', A: '2.5' };
  var measured = $$('.field--unit input').map(function (x) {
    var unit = $('i', x.parentNode).textContent, rule = window.XLBring.figure(x, function (v) { return v >= 0 ? '' : TEXT.measure.replace('{unit}', unit).replace('{example}', EXAMPLE[unit]); });
    return { at: x, problem: function () { var text = rule(); if (text) fold.open = true; return text; } };
  });
  /* two figures that belong together: a press force from 30 to 2, a control from 100 to 0. One of them is wrong. The rules above speak when it is no figure (NaN) */
  var spans = $$('[name="press_max_n"], [name^="control_"][name$="_max"]').map(function (x) {
    var low = el[x.name.replace('_max', '_min')], unit = /_n$/.test(x.name) ? 'n' : '';
    return { at: x, also: low, problem: function () {
      var bad = !x.disabled && window.XLBring.measure(low.value, unit) > window.XLBring.measure(x.value, unit);
      if (bad) fold.open = true;
      return bad ? TEXT.span : '';
    } };
  });
  window.XLForm(form, [
    { at: el.tool_what, problem: function () { return val('tool_what') ? '' : TEXT.name; } },
    { at: link, problem: function () { return link.disabled ? '' : address() || (link.required && !val('design_link') ? TEXT.link : ''); } },
    window.XLForm.email(el.email)
  ].concat(measured, spans, limits.map(function (x) { return { at: x, problem: function () { var bad = !x.disabled && x.value.trim() && limit(x.name) === ''; if (bad) fold.open = true; return bad ? TEXT.figure : ''; } }; }), names.map(function (x) { return { at: x, problem: function () { var text = twice(x); if (text) fold.open = true; return text; } }; })), function () {
    update(); leaving = true;
    try { sessionStorage.setItem('xl-sent-tool', 'files'); } catch (e) { /* without storage the next page shows both ways on */ }
    /* what was left empty stays out of the email, and so does the unit switch of the 3D file */
    $$('input, textarea, select').forEach(function (x) { if (x.name && !/^_/.test(x.name) && !x.disabled && (x.name === 'file_unit' || (x.type !== 'radio' && x.type !== 'checkbox' && !x.value))) { x.disabled = true; x.xlEmpty = true; } });
  });
  /* back from the verification page, a reload, or no answer from it (forms.js): the browser has put the answers back */
  form.addEventListener('xl-ready', function () { leaving = false; $$('input, textarea, select').forEach(function (x) { if (x.xlEmpty) x.disabled = x.xlEmpty = false; }); preset(); if (sync() && !brief) fold.open = true; });
  preset(); sync();
})();
