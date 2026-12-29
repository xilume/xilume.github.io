/* /toolplace/base/: the base for the chosen arm.

   compare(arm, W, zh) is the whole judgement of the page and has no page in it, so scripts/test-base.cjs runs it over every arm of the library:
     arm   { own, lost, maker, zh, kg, kg_note, flange, pcd, holes, thread, v, a, v_note, bus, bus_note, basalt, tool_maker, chosen }
           a row of /toolplace/base/arms/<nn>.json. A figure that is missing is not published; v: [] and bus: [] mean there is none.
           own: typed in by hand, only flange and payload are known (typed() reads the pattern in the order). lost: from the library, but its data did not load.
           chosen: the flange was chosen on this page ("50-4", "50-7", "other")
     W     the sentences (SAID in scripts/toolplace/base.py), zh: whether they are Chinese
     gives { flange, supply, bus, payload, cable }: for each row cell (what the arm has), small (lines under it), word (the result), mark (its square),
           text (the sentence). cable: a cable from outside is needed for certain.
   A note of the maker beside a figure can take a match back ("for our own hand only"). A program cannot judge the note, so the result is then
   "to be confirmed" and the note stands in the sentence; beside every other result it stands under the figure. No note is ever left out. */
(() => {
  'use strict';
  const HARD = '\u2011', DRAWERS = 128;

  /* which file holds an arm: the same rule as drawer() in scripts/toolplace/base.py */
  const drawer = (id) => { let n = 0; for (const letter of id) n = (n * 31 + letter.charCodeAt(0)) % 4294967296; return n % DRAWERS; };
  /* a figure keeps its unit, a designation does not break, and no space stands between two Chinese words */
  const firm = (text) => String(text).replace(/(\d) (kg|mm|V|A|W|N|%)(?![\w])/g, '$1\u00a0$2').replace(/(\d) × (?=M?\d)/g, '$1\u00a0×\u00a0')
    .replace(/\bISO \d[\w.-]*/g, (name) => name.replace(/-/g, HARD).replace(' ', '\u00a0')).replace(/\bRS-(?=\d)/g, `RS${HARD}`).replace(/([\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])/g, '$1');
  const fill = (text, values) => { let out = text || ''; for (const key in values || {}) out = out.split(`{${key}}`).join(values[key]); return firm(out); };
  /* a short model name stays on one line, also where it has a hyphen */
  const model1 = (name) => firm(name).replace(/\S+/g, (part) => (part.length < 18 ? part.replace(/-/g, HARD) : part));
  const plain = (text) => String(text).replace(/\u2011/g, '-').replace(/\u00a0/g, ' ');          /* for mail */
  const words = (value, zh) => (!value ? '' : typeof value === 'string' ? value : (zh ? value.zh : value.en) || '');

  const compare = (arm, W, zh) => {
    const say = (key, values) => fill(W[key], values), note = (value) => words(value, zh), join = (...parts) => parts.filter(Boolean).join(zh ? '。' : ' ');
    const maker = (zh && arm.zh) || arm.maker || '', row = (mark, word, text, cell, small) => ({ mark, word: W[word] || word, key: word, text, cell, small: (small || []).filter(Boolean).map(firm) });
    const noted = (value) => say('noted', { note: note(value) }), under = (value) => (value ? note(value) : '');

    const no = arm.basalt === 'no', confirm = no ? '' : W.confirm;          /* no order, no reply to promise */

    /* ---------- flange ---------- */
    const holes = firm(note(arm.flange)), source = arm.chosen ? W.f_yours : arm.tool_maker ? W.f_tool_maker : '';
    let flange;
    if (arm.basalt === 'yes') {
      const more = arm.holes > 4 ? (arm.holes === 7 ? 'f_seven' : 'f_more') : 'f_same';
      flange = row('full', 'same', say(more, { flange: holes }), holes, [source]);
    } else if (arm.basalt === 'no') {
      const kind = arm.flange && (arm.pcd || /^(ISO|\d+ × M)/.test(words(arm.flange))) ? 'f_other' : holes && !arm.chosen ? 'f_text' : 'f_other_own';
      flange = row('not', 'differs', say(kind, { flange: holes }), kind === 'f_other_own' ? W.other_pattern : holes, [source]);
    } else if (arm.own) flange = row('half', 'ask', say('f_ask_own'), W.blank);
    else if (holes) flange = row('half', 'ask', say('f_screws', { flange: holes }), holes, [source]);          /* a circle of 50 mm, and the maker does not say which screws */
    else flange = row('half', 'unpublished', say('f_unpublished', { maker }), W.unpublished);

    /* ---------- supply at the wrist ---------- */
    const v = arm.v, a = arm.a, bus = arm.bus, wires = !!bus && bus.includes('wires');
    const volts = v && v.length ? firm(`${v.join(' / ')} V${a ? (zh ? `，${a} A` : `, ${a} A`) : ''}`) : '';
    const unknown = () => row('half', 'ask', say(no ? 'row_no' : arm.own ? 'row_own' : 'row_lost'), '—');
    let supply;
    if (arm.own || arm.lost) supply = unknown();
    else if (!v) supply = arm.v_note ? row('half', 'ask', join(noted(arm.v_note), confirm), W.unpublished) : row('half', 'unpublished', join(say('s_unpublished', { maker }), confirm), W.unpublished);
    else if (!v.length) supply = wires ? row('half', 'ask', say(no ? 's_wires_only' : 's_wires'), W.none, [under(arm.v_note)]) : row('not', 'cable', say('s_none'), W.none, [under(arm.v_note)]);
    else if (!v.includes(24)) supply = row('not', 'cable', say('s_volts', { v: v.join(' / ') }), volts, [under(arm.v_note)]);
    else if (!a) supply = arm.v_note ? row('half', 'ask', join(W.s_has_24.replace(/\.$/, zh ? '' : '.'), noted(arm.v_note), confirm), volts) : row('half', 'ask', join(say('s_amps', { maker }), confirm), volts);
    else if (a < 3) supply = row('half', 'less', say('s_less', { a }), volts, [under(arm.v_note)]);
    else supply = arm.v_note ? row('half', 'ask', join(say('s_has', { a }), noted(arm.v_note), confirm), volts) : row('full', 'same', say('s_same', { a }), volts);

    /* ---------- bus at the wrist ---------- */
    const called = (list) => list.map((name) => (W.buses && W.buses[name]) || name), low = (name) => name.replace(/^(Digital|User)\b/, (x) => x.toLowerCase());
    const chain = (list) => { const all = called(list).map(low); return all.length < 2 ? all.join('') : all.slice(0, -1).join(zh ? '、' : ', ') + W.and + all[all.length - 1]; };
    const taken = bus ? bus.filter((name) => name === 'CAN' || name === 'RS-485') : [], cell = bus && bus.length ? (bus.length === 1 && bus[0] === 'DIO' ? W.dio_only : called(bus).join(' · ').replace(/^./, (x) => x.toUpperCase())) : '';
    let line;
    if (arm.own || arm.lost) line = unknown();
    else if (!bus) line = arm.bus_note ? row('half', 'ask', join(noted(arm.bus_note), confirm), W.unpublished) : row('half', 'unpublished', join(say('b_unpublished', { maker }), confirm), W.unpublished);
    else if (taken.length) line = arm.bus_note ? row('half', 'ask', join(say('b_has', { bus: chain(taken) }), noted(arm.bus_note), confirm), firm(cell)) : row('full', 'same', say('b_same', { bus: chain(taken) }), firm(cell));
    else if (wires) line = row('half', 'ask', say(no ? 'b_wires_only' : 'b_wires'), firm(cell), [under(arm.bus_note)]);
    else if (!bus.length) line = row('not', 'cable', say('b_none'), W.none, [under(arm.bus_note)]);
    else line = row('not', 'cable', bus.length === 1 && bus[0] === 'DIO' ? say('b_dio') : say('b_other', { bus: chain(bus) }), firm(cell), [under(arm.bus_note)]);

    /* ---------- payload ---------- */
    const kg = arm.kg ? firm(`${arm.kg} kg`) : '';
    const payload = kg ? row('', kg, say(arm.own ? 'p_own' : 'p_known', { maker }), kg, [arm.kg_note ? say('noted_small', { note: note(arm.kg_note) }) : ''])
      : arm.own ? row('none', 'blank', say('p_blank'), W.blank) : row('half', 'unpublished', say('p_unpublished', { maker }), W.unpublished, [arm.kg_note ? say('noted_small', { note: note(arm.kg_note) }) : '']);
    return { flange, supply, bus: line, payload, cable: supply.key === 'cable' || line.key === 'cable' };
  };

  /* a hole pattern as a drawing, from its figures alone: the circle, the number and the size of the holes. reach: half the width of the
     drawing in mm, so that two patterns side by side are true to scale to each other. shaft: a round end without holes */
  const pattern = ({ pcd, holes, thread, shaft, kind }, reach) => {
    const f = (n) => n.toFixed(1), out = [], big = reach || (pcd ? pcd * 0.66 : shaft ? shaft * 0.85 : 50), s = 47 / big;
    if (shaft) {
      const r = shaft / 2 * s;
      out.push(`<circle class="p-body" cx="50" cy="50" r="${f(r)}"/><path class="p-axis" d="M${f(50 - r - 4)} 50h${f(2 * r + 8)}M50 ${f(50 - r - 4)}v${f(2 * r + 8)}"/>`);
    } else if (pcd) {
      const turn = holes === 4 ? 45 : holes === 6 ? 30 : 0, places = holes === 7 || holes === 11 ? holes + 1 : holes;          /* 7 and 11: one place of the circle is left out */
      out.push(`<circle class="p-body" cx="50" cy="50" r="${f(Math.min(pcd * 0.63 * s, 48.5))}"/><circle class="p-ring" cx="50" cy="50" r="${f(pcd / 2 * s)}"/>`);
      for (let i = places - holes; i < places; i++) {
        const w = (turn + i * 360 / places) * Math.PI / 180;
        out.push(`<circle class="p-hole" cx="${f(50 + pcd / 2 * s * Math.cos(w))}" cy="${f(50 - pcd / 2 * s * Math.sin(w))}" r="${f(Math.max(parseFloat(String(thread).slice(1)) / 2 * s, 1.2))}"/>`);
      }
    } else out.push(`<circle class="p-open" cx="50" cy="50" r="38"/>${kind === 'unsure' ? '<text x="50" y="50" dy=".36em" text-anchor="middle">?</text>' : '<circle class="p-dot" cx="38" cy="50" r="2.4"/><circle class="p-dot" cx="50" cy="50" r="2.4"/><circle class="p-dot" cx="62" cy="50" r="2.4"/>'}`);
    return out.join('');
  };
  /* the hole pattern an arm typed in by hand carries in the order, "80-6-M8", as words and figures. The words are those of XLOrder.text() in site.js */
  const typed = (value) => {
    const [, pcd, holes, thread] = /^([\d.]+)-(\d+)-(M[\d.]+)$/.exec(value) || [];
    if (!pcd) return {};
    const flange = value === '50-4-M6' ? 'ISO 9409-1-50-4-M6' : { en: `${holes} × ${thread} on a${/^8|^1[18]$/.test(pcd) ? 'n' : ''} ${pcd} mm circle`, zh: `${pcd} mm 圆周上 ${holes} × ${thread}` };
    return { flange, pcd: Number(pcd), holes: Number(holes), thread };
  };
  const shaftOf = (arm) => { const text = words(arm.flange), mm = !arm.pcd && /shaft/i.test(text) && /(\d+(?:\.\d+)?) mm/.exec(text); return mm ? Number(mm[1]) : 0; };

  if (typeof module === 'object' && module.exports) { module.exports = { compare, pattern, typed, drawer, shaftOf }; return; }

  /* ==================== the page ==================== */
  const doc = document, root = doc.querySelector('[data-base]'), TP = window.XLToolPlace, order = window.XLOrder;
  if (!root) return;
  const $ = (sel, from) => (from || root).querySelector(sel), $$ = (sel, from) => Array.from((from || root).querySelectorAll(sel));
  $$('[data-pattern]').forEach((el) => { const d = el.dataset; if (d.pcd || d.kind) el.innerHTML = pattern({ pcd: Number(d.pcd) || 0, holes: Number(d.holes), thread: d.thread, kind: d.kind }); });
  if (!TP || !order) return;
  const zh = /^zh/i.test(doc.documentElement.lang), home = (zh ? '/zh-cn' : '') + '/toolplace/', NOTE = 'xl-base-arm';
  let W = {};
  try { W = JSON.parse($('#base-words').textContent); } catch { return; }
  const say = (key, values) => fill(W[key], values), text = (sel, value) => { const el = $(sel); if (el) { el.textContent = value; el.hidden = !value; } };
  const get = (id) => fetch(`/toolplace/base/arms/${drawer(id)}.json`).then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error('no file')))).then((all) => all[id] || null);

  /* When the visitor chooses the flange of an arm of the library here, the order holds an arm entered by hand, so that our mail shows from whom
     the flange comes. This note remembers which arm it was: name (the text in the order), id, chosen. Kept on this device like the order. */
  const noteOf = (arm) => { try { const n = JSON.parse(localStorage.getItem(NOTE)); return arm && arm.own && n && n.name === arm.model && /^[a-z0-9-]+$/.test(n.id) ? n : null; } catch { return null; } };
  const keep = (value) => { try { if (value) localStorage.setItem(NOTE, JSON.stringify(value)); else localStorage.removeItem(NOTE); } catch { /* the choice stands in the order all the same */ } };
  const armOf = (id, r) => ({ id, maker: r.maker, zh: r.zh || '', model: r.model, kind: r.kind, axes: r.axes || null, kg: r.kg || null, mm: r.mm || null, flange: r.flange || '', basalt: r.basalt });

  let held = null;          /* { id, row } the data of the arm in view; row null: it did not load */
  let lumiSet = false;          /* the visitor touched the number of Lumi */

  /* a document on a file server says whose it is, not the name of the server */
  const STORE = /cloudfront|amazonaws|windows\.net|shopify|website-files|wsimg|inwink|thefastfile|tradew|\bcdn\d*\./;
  const link = (address, maker) => {
    let host = '';
    try { host = new URL(address).hostname.replace(/^www\./, ''); } catch { return ''; }
    return /^https?:/.test(address) ? `<a class="tlink" href="${TP.esc(address)}" target="_blank" rel="noopener">${TP.esc(maker && STORE.test(host) ? maker : host)}</a>` : '';
  };
  const show = (names) => $$('[data-row]').forEach((el) => { el.hidden = !names.includes(el.dataset.row); });
  const result = (r) => (r.mark ? `<span class="status status--${r.mark}">${TP.esc(r.word)}</span>` : `<strong>${TP.esc(r.word)}</strong>`);

  const render = () => {
    const o = order.get(), arm = o.arm;
    if (!arm) {
      show(['none', 'base']);
      $$('[data-buybox], [data-summary], [data-ask], [data-compare]').forEach((el) => { el.hidden = true; });
      text('[data-waits]', ''); text('[data-fit]', '');
      root.dataset.state = 'none';
      return;
    }
    const from = noteOf(arm), id = from ? from.id : arm.own ? '' : arm.id, ready = !id || (held && held.id === id), row = ready && held && id ? held.row : null;
    const lib = row || (arm.own ? {} : { maker: arm.maker, zh: arm.zh, model: arm.model, kind: arm.kind, axes: arm.axes, kg: arm.kg, mm: arm.mm, flange: arm.flange });
    const chosen = from ? from.chosen : arm.own && root.dataset.chosen === arm.model ? 'yes' : '';
    const own = arm.own ? typed(from && from.chosen === '50-7' ? '50-7-M6' : arm.flange) : {};          /* orders of an earlier version say 50-4-M6 for the seven holes as well */
    const a = { ...lib, ...(arm.own ? { flange: '', pcd: 0, holes: 0, tool_maker: 0, ...own, kg: arm.kg } : {}), own: arm.own && !row, lost: !!id && ready && !row, basalt: arm.basalt, chosen };
    const maker = (zh && lib.zh) || lib.maker || '', name = lib.model ? `${maker} ${lib.model}`.trim() : TP.armName(arm), model = lib.model || arm.model, ok = arm.basalt !== 'no', done = ok && !!o.base;

    /* the arm */
    root.dataset.state = arm.basalt;
    show(ok ? ['arm', 'base', 'lumi', 'next'] : ['arm', 'no']);
    $$('[data-buybox]').forEach((el) => { el.hidden = false; });
    text('[data-arm-name]', model1(name));
    const facts = [!lib.kind && arm.own ? W.by_hand : '', W.kinds[lib.kind] ? (lib.axes ? say('type', { type: W.kinds[lib.kind], axes: lib.axes }) : W.kinds[lib.kind]) : '', a.kg ? say('payload', { kg: a.kg }) : '', lib.mm ? say('reach', { mm: lib.mm }) : '',
      !lib.kind && arm.own && arm.flange ? say('flange', { flange: words(own.flange, zh) || W.other_pattern }) : '', lib.ended ? W.ended : ''];
    $('[data-arm-line]').innerHTML = facts.filter(Boolean).map((x, i, all) => `<span class="nw">${TP.esc(x)}${i < all.length - 1 ? ' ·' : ''}</span>`).join(' ');
    text('[data-arm-note]', lib.mm_note ? `${say('reach', { mm: lib.mm })}${zh ? '：' : ': '}${firm(words(lib.mm_note, zh))}` : '');
    const hosts = new Set(), links = [lib.source, a.chosen ? '' : lib.source_flange, lib.source_wrist].filter(Boolean).map((x) => link(x, maker)).filter((x) => { const host = x.replace(/<[^>]*>/g, ''); return x && !hosts.has(host) && hosts.add(host); }), source = $('[data-arm-source]');
    source.hidden = !links.length;
    source.innerHTML = W.source.replace('{links}', links.join(' · '));
    if (id && !ready) { source.hidden = false; source.innerHTML = '\u00a0'; }          /* its line keeps its place while the data loads */
    draw(lib, ok);

    /* Basalt, or why not */
    const want = ok && !o.base && o.want;
    text('[data-waits]', want ? say('waits', { name: (zh ? want.zh : want.en) || want.slug }) : '');
    text('[data-best]', arm.basalt === 'ask' ? W.best_ask : W.best);
    $('[data-fit]').innerHTML = `<span class="status status--full">${TP.esc(say('supports', { arm: model1(name) }))}</span>`;
    $('[data-fit]').hidden = arm.basalt !== 'yes';          /* flange not known: the question below says how it goes on */
    $('[data-choose]').textContent = done ? W.go_on : W.go;
    $$('[data-ask]').forEach((el) => { el.hidden = !(arm.basalt === 'ask' || chosen); });
    const pressed = chosen === 'yes' ? arm.flange.replace(/-M6$/, '') : chosen;
    $$('[data-pick="flange"] button').forEach((b) => b.setAttribute('aria-pressed', String((chosen ? pressed : '') === b.dataset.value)));
    if (!ok) refusal(o, a, name, model);

    /* row by row */
    const pane = $('[data-compare]'), sum = $('[data-summary]');
    if (id && !ready) { root.classList.add('is-loading'); pane.hidden = true; sum.hidden = false; return; }
    root.classList.remove('is-loading');
    const c = compare(a, W, zh);
    ['flange', 'supply', 'bus', 'payload'].forEach((key) => {
      const r = c[key];
      $(`[data-sum="${key}"]`).innerHTML = result(r);
      $(`[data-cell="${key}"]`).innerHTML = `<span class="bcmp__k">${TP.esc(model)}</span>${TP.esc(r.cell)}${r.small.map((x) => `<small>${TP.esc(x)}</small>`).join('')}`;
      $(`[data-result="${key}"]`).innerHTML = `${r.mark ? result(r) : ''}<p>${TP.esc(r.text)}</p>`;
    });
    text('[data-cmp-head]', say('compare', { model: model1(model) }));
    text('[data-cmp-model]', model1(model));
    $('[data-need-cable]').hidden = !c.cable;
    $('[data-need]').hidden = !ok;
    sum.hidden = false;
    pane.hidden = false;
  };

  /* the arm stands on the left, and a line runs from its flange to the base */
  let drawn = '';
  const small = window.matchMedia('(max-width: 699px)'), middle = window.matchMedia('(max-width: 1179px)');
  [small, middle].forEach((query) => query.addEventListener('change', () => render()));
  const draw = (lib, ok) => {
    const mark = JSON.stringify([lib.kind, lib.axes, lib.mm, lib.kg, ok, small.matches, middle.matches]), box = $('[data-arm-draw]');
    if (mark === drawn) return;
    drawn = mark;
    try { box.innerHTML = window.XLArmDraw.draw({ kind: lib.kind || 'cobot', axes: lib.axes, reach_mm: lib.mm, payload_kg: lib.kg }, { mode: 'stack', ...(small.matches ? { w: 112, h: 104, flangeX: 32 } : { w: middle.matches ? 200 : 240, h: 150, flangeX: middle.matches ? 100 : 120 }), rail: ok ? 'line' : small.matches ? '' : 'dash' }); } catch { box.innerHTML = ''; }
  };

  const refusal = (o, a, name, model) => {
    const holes = firm(words(a.flange, zh)), known = !!holes && (a.pcd || /^(ISO|\d+ × M)/.test(words(a.flange))), label = a.pcd && a.holes && a.thread ? firm(`${a.pcd} mm · ${a.holes} × ${a.thread}`) : holes && holes.length < 60 ? holes : W.other_pattern;
    const shaft = shaftOf(a), reach = Math.max(a.pcd || 0, 50) * 0.66;
    text('[data-no-head]', say('no_head', { arm: model1(name) }));
    text('[data-no-text]', say(known ? 'no_holes' : holes ? 'no_text' : 'no_own', { flange: holes }));
    text('[data-no-kept]', o.items.length ? W.kept : '');
    const pair = $$('.bpair [data-pattern]');
    pair[0].innerHTML = a.pcd && a.holes && a.thread ? pattern(a, reach) : pattern({ shaft, kind: 'other' }, shaft ? 33 : 0);
    pair[1].innerHTML = pattern({ pcd: 50, holes: 4, thread: 'M6' }, reach);
    text('[data-pair-arm]', model1(model));
    text('[data-pair-flange]', label);
    const form = $('[data-notify-form]'), said = order.text(zh ? 'zh' : 'en').arm;
    $('[data-f-arm]').value = said;
    $('[data-f-flange]').value = plain(holes || W.other_pattern);
    text('#email-hint', /^ISO/.test(holes) ? say('once_flange', { flange: holes }) : say('once_arm', { arm: model1(name) }));
    const letter = form.elements._autoresponse;
    if (!letter.dataset.text) letter.dataset.text = letter.value;
    letter.value = letter.dataset.text.replace(zh && /^[\u4e00-\u9fff]/.test(name) ? ' {arm}' : '{arm}', name).replace('{flange}', plain(holes || W.other_pattern));
  };

  /* ---------- the data of the arm ---------- */
  const load = () => {
    const arm = order.get().arm, from = noteOf(arm), id = from ? from.id : arm && !arm.own ? arm.id : '';
    render();
    if (!id || (held && held.id === id)) return Promise.resolve();
    return get(id).catch(() => null).then((row) => {
      held = { id, row };
      const now = order.get().arm;
      /* the library may know more today than on the day the arm was chosen */
      if (row && now && !now.own && now.id === id) order.setArm(armOf(id, row));
      render();
    });
  };

  /* ---------- what the visitor does ---------- */
  root.addEventListener('click', (event) => {
    if (!event.target.closest('[data-choose]')) return;
    if (!order.get().base) {
      const number = (bind) => Number($(`.qty[data-order="${bind}"] [data-qty]`).textContent) || 0, lumi = number('lumi');
      if (!(lumiSet && lumi > 0 ? order.setBase(number('base'), lumi) : order.setBase(number('base')))) return;
    }
    window.location.href = home;
  });
  root.addEventListener('xl-qty', (event) => { if (event.target.dataset.order === 'lumi') lumiSet = true; });
  root.addEventListener('xl-pick', (event) => {
    if (event.detail.name !== 'flange') return;
    const value = event.target.querySelector('[aria-pressed="true"]'), chosen = value ? value.dataset.value : '', arm = order.get().arm, from = noteOf(arm);
    if (!arm) return;
    const id = from ? from.id : arm.own ? '' : arm.id, row = held && held.id === id ? held.row : null, flange = chosen && chosen !== 'other' ? `${chosen}-M6` : chosen;
    const name = arm.own ? arm.model : TP.armName(arm);
    if (!chosen && id && row) { keep(null); order.setArm(armOf(id, row)); }
    else {
      if (id && chosen) keep({ name, id, chosen });
      if (!id) root.dataset.chosen = chosen ? name : '';
      order.setArm({ own: true, model: name, flange, kg: arm.kg || null });
    }
    render();
    TP.say(chosen ? say('flange_set', { flange: chosen === 'other' ? W.other_pattern : chosen === '50-7' ? '50 mm · 7 × M6' : '50 mm · 4 × M6' }) + (chosen === 'other' ? '' : (zh ? '。' : '. ') + say('supports', { arm: name })) : W.flange_unset);
    const same = $$('[data-pick="flange"]').find((el) => el.offsetParent);
    if (same) { const b = $(`[data-value="${chosen}"]`, same); if (b) b.focus({ preventScroll: true }); }
  });
  window.addEventListener('xl-order', () => { load(); });
  if (window.XLForm) { const form = $('[data-notify-form]'); window.XLForm(form, [window.XLForm.email(form.elements.email)]); }

  /* ---------- arriving ---------- */
  const toForm = () => {
    if (location.hash !== '#notify' || order.get().arm?.basalt !== 'no') return;
    $('#notify').scrollIntoView({ block: 'center' });
    $('#email').focus({ preventScroll: true });
  };
  const asked = new URLSearchParams(location.search).get('arm');
  /* nothing is seen until the data of the arm is there, so nothing jumps; a slow network does not hold the page back for long */
  const reveal = () => root.classList.add('is-on');
  setTimeout(reveal, 1200);
  if (asked) {
    root.dataset.state = 'wait';
    show(['none']);
    text('[data-none-text]', $('[data-none-text]').dataset.wait);
    (/^[a-z0-9-]{1,100}$/.test(asked) ? get(asked) : Promise.resolve(null)).then((row) => {
      if (!row) { render(); show(['none', 'base']); text('[data-none-text]', root.querySelector('[data-none-text]').dataset.unknown); root.dataset.state = 'unknown'; reveal(); return; }
      held = { id: asked, row };
      const now = order.get().arm, from = noteOf(now);
      if (!from || from.id !== asked) order.setArm(armOf(asked, row));
      /* the address has done its work: going back to it later must not change the arm again */
      const rest = new URLSearchParams(location.search);
      rest.delete('arm');
      history.replaceState(history.state, '', location.pathname + (rest.size ? `?${rest}` : '') + location.hash);
      window.dispatchEvent(new Event('popstate'));          /* site.js writes the language links again */
      return load().then(reveal).then(toForm);
    }).catch(() => { render(); if (!order.get().arm) text('[data-none-text]', root.querySelector('[data-none-text]').dataset.lost); });
  } else if (!order.get().arm) {
    text('[data-none-text]', $('[data-none-text]').dataset.opening);
    show(['none']);
    root.dataset.state = 'none';
    reveal();
    location.replace(`${home}arms/`);
  } else load().then(reveal).then(toForm);
  window.addEventListener('hashchange', toForm);
})();
