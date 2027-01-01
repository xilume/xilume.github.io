/* /toolplace/base/: the base for the chosen arm.

   compare(arm, W, zh) is the whole judgement of the page and has no page in it, so scripts/test-base.cjs runs it over every arm of the library:
     arm   { own, lost, maker, zh, model, kg, kg_note, flange, pcd, holes, thread, v, a, v_note, supply_ask, bus, bus_note, bus_ask, basalt, tool_maker, chosen }
           a row of /toolplace/base/arms/<nn>.json. For a figure that is missing we found no public one; v: [] and bus: [] mean there is none.
           own: typed in by hand, only flange and payload are known (typed() reads the pattern in the order). lost: from the library, but its data did not load.
           chosen: the flange was chosen on this page ("50-4", "50-7", "other")
     W     the sentences (SAID in scripts/toolplace/base.py), zh: whether they are Chinese
     gives { flange, supply, bus, payload, cable, some, heavy }: for each row cell (what the arm has), small (lines under it), word (the result), mark (its square),
           text (the sentence). cable: a cable from outside is needed for certain; some: for some tools, those that draw more than the wrist gives.
           heavy: above W.heavy kg no arm of the library has the flange of Basalt and the flange of this one is not known: what the page says instead of
           calling Basalt the base for it, else ''.
   A note of the maker beside a figure can take a match back ("for our own hand only"). Which notes do is decided once, by doubts() in
   scripts/toolplace/armdata.py, and stands in the data as bus_ask and supply_ask: the result is then "to be confirmed" and the note stands in the
   sentence. Every other note stands under the figure. No note is ever left out. */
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
  /* "The flange is 4 × M6 on ..." reads well only when the text begins with the pattern. Everything else is given in the maker's own words. */
  const patterned = (arm) => { const said = words(arm.flange); return /^(ISO|DIN|\d+ × M)/.test(said) || (!!arm.pcd && /^\d/.test(said)); };

  const compare = (arm, W, zh) => {
    const say = (key, values) => fill(W[key], values), note = (value) => words(value, zh), join = (...parts) => parts.filter(Boolean).join(zh ? '。' : ' ');
    const maker = (zh && arm.zh) || arm.maker || '', row = (mark, word, text, cell, small) => ({ mark, word: W[word] || word, key: word, text, cell, small: (small || []).filter(Boolean).map(firm) });
    const model = model1(arm.model || ''), noted = (value) => say('noted', { note: note(value) }), under = (value) => (value ? note(value) : '');

    const no = arm.basalt === 'no', confirm = no ? '' : W.confirm;          /* no order, no reply to promise */

    /* ---------- flange ---------- */
    const holes = firm(note(arm.flange)), source = arm.chosen ? W.f_yours : arm.tool_maker ? W.f_tool_maker : '';
    const heavy = arm.basalt === 'ask' && !holes && W.heavy > 0 && arm.kg > W.heavy;
    let flange;
    if (arm.basalt === 'yes') {
      const more = arm.holes > 4 ? (arm.holes === 7 ? 'f_seven' : 'f_more') : 'f_same';
      flange = row('full', 'same', say(more, { flange: holes }), holes, [source]);
    } else if (arm.basalt === 'plate') flange = row('half', 'plate', say('f_plate', { flange: holes }), holes, [source]);
    else if (arm.basalt === 'no') {
      const kind = patterned(arm) ? 'f_other' : holes && !arm.chosen ? 'f_text' : 'f_other_own';
      flange = row('not', 'differs', say(kind, { flange: holes }), kind === 'f_other_own' ? W.other_pattern : holes, [source]);
    } else if (arm.own) flange = row('half', 'ask', say(heavy ? 'f_check_own' : 'f_ask_own'), W.blank);
    else if (holes) flange = row('half', 'ask', say('f_screws', { flange: holes }), holes, [source]);          /* a circle of 50 mm, and the maker does not say which screws */
    else flange = row('half', 'unpublished', say(heavy ? 'f_check' : 'f_unpublished', { model }), W.unpublished);

    /* ---------- supply at the wrist ---------- */
    const v = arm.v, a = arm.a, bus = arm.bus, wires = !!bus && bus.includes('wires');
    const volts = v && v.length ? firm(`${v.join(' / ')} V${a ? (zh ? `，${a} A` : `, ${a} A`) : ''}`) : '';
    const unknown = (needs) => row('half', 'ask', say(no ? needs : arm.own ? 'row_own' : 'row_lost'), '—');          /* needs: what Basalt runs on or takes */
    let supply;
    if (arm.own || arm.lost) supply = unknown('s_unpublished');
    else if (!v) supply = arm.v_note ? row('half', 'ask', join(noted(arm.v_note), confirm), W.unpublished) : row('half', 'unpublished', join(say('s_unpublished'), confirm), W.unpublished);
    else if (!v.length) supply = wires ? row('half', 'ask', say(no ? 's_wires_only' : 's_wires', { wires: W.wires_first }), W.none, [under(arm.v_note)]) : row('not', 'cable', say('s_none'), W.none, [under(arm.v_note)]);
    else if (!v.includes(24)) supply = row('not', 'cable', say('s_volts', { v: v.join(' / ') }), volts, [under(arm.v_note)]);
    else if (!a) supply = arm.v_note ? row('half', 'ask', join(W.s_has_24.replace(/\.$/, zh ? '' : '.'), noted(arm.v_note), confirm), volts) : row('half', 'ask', say(no ? 's_24' : 's_amps'), volts);
    else if (a < 3) supply = row('half', 'less', join(say(arm.v_note ? 's_less_noted' : 's_less', { a }), no ? '' : W.s_which), volts, [under(arm.v_note)]);
    else supply = arm.supply_ask ? row('half', 'ask', join(say('s_has', { a }), noted(arm.v_note), confirm), volts) : row('full', 'same', say('s_same', { a }), volts, [under(arm.v_note)]);

    /* ---------- bus at the wrist ---------- */
    const called = (list) => list.map((name) => (W.buses && W.buses[name]) || name), low = (name) => name.replace(/^(Digital|Free)\b/, (x) => x.toLowerCase());
    const chain = (list) => { const all = called(list).map(low); return all.length < 2 ? all.join('') : all.slice(0, -1).join(zh ? '、' : ', ') + W.and + all[all.length - 1]; };
    const taken = bus ? bus.filter((name) => name === 'CAN' || name === 'RS-485') : [], cell = bus && bus.length ? (bus.length === 1 && bus[0] === 'DIO' ? W.dio_only : called(bus).join(' · ').replace(/^./, (x) => x.toUpperCase())) : '';
    let line;
    if (arm.own || arm.lost) line = unknown('b_unpublished');
    else if (!bus) line = arm.bus_note ? row('half', 'ask', join(noted(arm.bus_note), confirm), W.unpublished) : row('half', 'unpublished', join(say('b_unpublished'), confirm), W.unpublished);
    else if (taken.length) line = arm.bus_ask ? row('half', 'ask', join(say('b_has', { bus: chain(taken) }), noted(arm.bus_note), confirm), firm(cell)) : row('full', 'same', say('b_same', { bus: chain(taken) }), firm(cell), [under(arm.bus_note)]);
    else if (wires) line = row('half', 'ask', say(no ? 'b_wires_only' : 'b_wires', { wires: v && !v.length ? W.wires : W.wires_first }), firm(cell), [under(arm.bus_note)]);          /* what free wires are is said once */
    else if (!bus.length) line = row('not', 'cable', say('b_none'), W.none, [under(arm.bus_note)]);
    else if (bus.includes('other') && arm.bus_note) line = row('half', 'ask', join(say('b_has', { bus: chain(bus) }), noted(arm.bus_note), W.b_takes, confirm), firm(cell));          /* "Modbus RTU": the note does not say on which line */
    else line = row('not', 'cable', bus.length === 1 && bus[0] === 'DIO' ? say('b_dio') : say('b_other', { bus: chain(bus) }), firm(cell), [under(arm.bus_note)]);

    /* ---------- payload ---------- */
    const kg = arm.kg ? firm(`${arm.kg} kg`) : '';
    const payload = kg ? row('', kg, join(say(arm.own ? 'p_own' : 'p_known', { maker }), arm.basalt === 'plate' ? W.p_plate : W.p_adds, no ? '' : W.p_mass), kg, [arm.kg_note ? say('noted_small', { note: note(arm.kg_note) }) : ''])
      : arm.own ? row('none', 'blank', say('p_blank'), W.blank) : row('half', 'unpublished', say('p_unpublished'), W.unpublished, [arm.kg_note ? say('noted_small', { note: note(arm.kg_note) }) : '']);
    return { flange, supply, bus: line, payload, cable: supply.key === 'cable' || line.key === 'cable', some: supply.key === 'less' && !no,
      heavy: heavy ? say('f_heavy', { heavy: W.heavy }) : '' };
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
  /* a line that hangs is a line that failed: after eight seconds the page says so */
  const get = (id) => {
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 8000);
    return fetch(`/toolplace/base/arms/${drawer(id)}.json`, { signal: stop.signal }).then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error('no file')))).then((all) => all[id] || null).finally(() => clearTimeout(late));
  };

  /* When the visitor chooses the flange of an arm of the library here, the order holds an arm entered by hand, so that our mail shows from whom
     the flange comes. This note remembers which arm it was: name (the text in the order), id, chosen. Kept on this device like the order.
     It holds only as long as the order has the flange chosen here: the same arm entered by hand with another flange is another arm. */
  const noteOf = (arm) => { try { const n = JSON.parse(localStorage.getItem(NOTE)); return arm && arm.own && n && n.name === arm.model && /^[a-z0-9-]+$/.test(n.id) && arm.flange === (n.chosen === 'other' ? 'other' : `${n.chosen}-M6`) ? n : null; } catch { return null; } };
  const keep = (value) => { try { if (value) localStorage.setItem(NOTE, JSON.stringify(value)); else localStorage.removeItem(NOTE); } catch { /* the choice stands in the order all the same */ } };
  const armOf = (id, r) => ({ id, maker: r.maker, zh: r.zh || '', model: r.model, kind: r.kind, axes: r.axes || null, kg: r.kg || null, mm: r.mm || null, flange: r.flange || '', basalt: r.basalt });

  let held = null;          /* { id, row } the data of the arm in view; row null: it did not load */
  let lumiSet = false;          /* the visitor touched the number of Lumi */
  let missed = '';          /* the arm of the link in the address: 'unknown' (not in the library) or 'lost' (its data did not load). The page then shows no other arm in its place */
  const NONE = $('[data-none-text]').textContent;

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
    if (!arm || missed) {
      show(missed === 'lost' ? ['none'] : ['none', 'base']);
      text('[data-none-text]', missed ? $('[data-none-text]').dataset[missed] : NONE);
      $('[data-retry]').hidden = missed !== 'lost';
      $$('[data-buybox], [data-summary], [data-ask], [data-compare]').forEach((el) => { el.hidden = true; });
      text('[data-waits]', ''); text('[data-fit]', '');
      $('[data-is]').textContent = W.on_flange;
      root.dataset.state = missed || 'none';
      root.classList.remove('is-loading');
      return;
    }
    const from = noteOf(arm), id = from ? from.id : arm.own ? '' : arm.id, ready = !id || (held && held.id === id), row = ready && held && id ? held.row : null;
    const lib = row || (arm.own ? {} : { maker: arm.maker, zh: arm.zh, model: arm.model, kind: arm.kind, axes: arm.axes, kg: arm.kg, mm: arm.mm, flange: arm.flange });
    const chosen = from ? from.chosen : arm.own && root.dataset.chosen === arm.model ? 'yes' : '';
    const own = arm.own ? typed(from && from.chosen === '50-7' ? '50-7-M6' : arm.flange) : {};          /* orders of an earlier version say 50-4-M6 for the seven holes as well */
    const a = { ...lib, ...(arm.own ? { flange: '', pcd: 0, holes: 0, tool_maker: 0, ...own, kg: arm.kg } : {}), own: arm.own && !row, lost: !!id && ready && !row, basalt: arm.basalt, chosen };
    const maker = (zh && lib.zh) || lib.maker || '', name = lib.model ? `${maker} ${lib.model}`.trim() : TP.armName(arm), model = lib.model || arm.model, ok = arm.basalt !== 'no', plate = arm.basalt === 'plate', done = ok && !!o.base;

    /* the arm */
    root.dataset.state = arm.basalt;
    show(ok ? ['arm', plate && 'plate', 'base', 'lumi', 'next'] : ['arm', 'no']);
    $$('[data-buybox]').forEach((el) => { el.hidden = false; });
    text('[data-arm-name]', model1(name));
    const facts = [!lib.kind && arm.own ? W.by_hand : '', W.kinds[lib.kind] ? (lib.axes ? say('type', { type: W.kinds[lib.kind], axes: lib.axes }) : W.kinds[lib.kind]) : '', a.kg ? say('payload', { kg: a.kg }) : '', lib.mm ? say('reach', { mm: lib.mm }) : '',
      !lib.kind && arm.own && arm.flange ? (words(own.flange, zh) ? say('flange', { flange: words(own.flange, zh) }) : W.other_flange) : '', lib.ended ? W.ended : ''];
    $('[data-arm-line]').innerHTML = facts.filter(Boolean).map((x) => `<span>${TP.esc(x)}</span>`).join(' ');
    text('[data-arm-note]', lib.mm_note ? `${lib.mm ? say('reach', { mm: lib.mm }) : W.reach_only}${zh ? '：' : ': '}${firm(words(lib.mm_note, zh))}` : '');
    const hosts = new Set(), links = [lib.source, a.chosen ? '' : lib.source_flange, lib.source_wrist].filter(Boolean).map((x) => link(x, maker)).filter((x) => { const host = x.replace(/<[^>]*>/g, ''); return x && !hosts.has(host) && hosts.add(host); }), source = $('[data-arm-source]');
    source.hidden = !links.length;
    source.innerHTML = W.source.replace('{links}', links.join(' · '));
    if (id && !ready) { source.hidden = false; source.innerHTML = '\u00a0'; }          /* its line keeps its place while the data loads */
    draw(lib, ok);

    /* Basalt, or why not */
    const names = ok ? order.waiting(zh ? 'zh' : 'en') : '', c = compare(a, W, zh);
    text('[data-waits]', names ? say('waits', { names }) : '');
    text('[data-best]', c.heavy ? W.best_heavy : arm.basalt === 'ask' ? W.best_ask : W.best);
    $('[data-fit]').innerHTML = c.heavy ? TP.esc(c.heavy) : `<span class="status status--${plate ? 'half' : 'full'}">${TP.esc(plate ? W.plate_fit : say('supports', { arm: model1(name) }))}</span>`;
    $('[data-is]').textContent = plate ? W.on_plate : W.on_flange;
    $('[data-fit]').hidden = arm.basalt !== 'yes' && !plate && !c.heavy;          /* flange not known: the question below says how it goes on */
    $$('[data-row="base"] [data-ask-go]').forEach((el) => { el.hidden = !!c.heavy; });          /* "if not, go on" is no advice for it */
    $('[data-choose]').textContent = done ? W.go_on : W.go;
    $$('[data-ask]').forEach((el) => { el.hidden = !(arm.basalt === 'ask' || chosen); });
    const pressed = chosen === 'yes' ? arm.flange.replace(/-M6$/, '') : chosen;
    $$('[data-pick="flange"] button').forEach((b) => b.setAttribute('aria-pressed', String((chosen ? pressed : '') === b.dataset.value)));
    if (!ok) refusal(o, a, name, model);

    /* row by row */
    const pane = $('[data-compare]'), sum = $('[data-summary]');
    if (id && !ready) { root.classList.add('is-loading'); pane.hidden = true; sum.hidden = false; return; }
    root.classList.remove('is-loading');
    ['flange', 'supply', 'bus', 'payload'].forEach((key) => {
      const r = c[key];
      $(`[data-sum="${key}"]`).innerHTML = result(r);
      $(`[data-cell="${key}"]`).innerHTML = `<span class="bcmp__k">${TP.esc(model)}</span>${TP.esc(r.cell)}${r.small.map((x) => `<small>${TP.esc(x)}</small>`).join('')}`;
      $(`[data-result="${key}"]`).innerHTML = `${r.mark ? result(r) : ''}<p>${TP.esc(r.text)}</p>`;
    });
    if (c.payload.key === 'blank') $('[data-result="payload"]').insertAdjacentHTML('beforeend', `<p><a class="tlink" href="${home}arms/#own">${TP.esc(W.p_enter)}</a></p>`);
    text('[data-cmp-head]', say('compare', { model: model1(model) }));
    text('[data-cmp-model]', model1(model));
    $('[data-need-plate]').hidden = !plate;
    $('.bmeans').hidden = plate;          /* what "supports" means: this arm has another word */
    $('[data-need-cable]').hidden = !c.cable;
    $('[data-need-some]').hidden = !c.some;
    $('[data-need]').hidden = !ok;
    sum.hidden = false;
    pane.hidden = false;
  };

  /* the arm stands on the left, and a line runs from its flange to the base */
  let drawn = '';
  const small = window.matchMedia('(max-width: 699px)'), middle = window.matchMedia('(max-width: 1179px)');
  [small, middle].forEach((query) => { if (query.addEventListener) query.addEventListener('change', () => render()); else query.addListener(() => render()); });          /* Safari 13 */
  const draw = (lib, ok) => {
    const mark = JSON.stringify([lib.kind, lib.axes, lib.mm, lib.kg, ok, small.matches, middle.matches]), box = $('[data-arm-draw]');
    if (mark === drawn) return;
    drawn = mark;
    try { box.innerHTML = window.XLArmDraw.draw({ kind: lib.kind || 'cobot', axes: lib.axes, reach_mm: lib.mm, payload_kg: lib.kg }, { mode: 'stack', ...(small.matches ? { w: 112, h: 104, flangeX: 32 } : { w: middle.matches ? 200 : 240, h: 150, flangeX: middle.matches ? 100 : 120 }), rail: ok ? 'line' : small.matches ? '' : 'dash' }); } catch { box.innerHTML = ''; }
  };

  const refusal = (o, a, name, model) => {
    const holes = firm(words(a.flange, zh)), known = !!holes && patterned(a), label = a.pcd && a.holes && a.thread ? firm(`${a.pcd} mm · ${a.holes} × ${a.thread}`) : holes && holes.length < 60 ? holes : W.other_pattern;
    const shaft = shaftOf(a), reach = Math.max(a.pcd || 0, 50) * 0.66;
    text('[data-no-head]', say('no_head', { arm: model1(zh ? name : model) }));          /* the maker stands in the row above; the English sentence is long enough */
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
      /* the arm may have been changed in another tab while the answer was on its way */
      const now = order.get().arm, noted = noteOf(now);
      if ((noted ? noted.id : now && !now.own ? now.id : '') !== id) return;
      held = { id, row };
      /* the library may know more today than on the day the arm was chosen */
      if (row && now && !now.own && now.id === id) order.setArm(armOf(id, row));
      render();
    });
  };

  /* ---------- what the visitor does ---------- */
  /* the numbers set before Basalt is chosen stand only on this page. They are kept until the tab is closed, so that a way to another page and back,
     to another arm for example, does not set them to 1 again */
  const COUNT = 'xl-base-count', box = (bind) => $(`[data-buybox] .qty[data-order="${bind}"]`);
  const recount = () => {
    let n = null;
    try { n = JSON.parse(sessionStorage.getItem(COUNT)); } catch { /* nothing is kept */ }
    const { arm, base } = order.get();
    if (base) return;
    /* until the visitor sets a number: one for each arm, so two for a robot with two arms */
    if (!n) n = { base: arm && arm.kind === 'dual' ? 2 : 1, lumi: 0 };
    [['base', 1, n.base], ['lumi', 0, n.lumi]].forEach(([bind, low, value]) => {
      if (!Number.isInteger(value) || value < low || value > 99) return;
      $('[data-qty]', box(bind)).textContent = value;
      $('[data-less]', box(bind)).disabled = value <= low;
      $('[data-more]', box(bind)).disabled = value >= 99;
    });
    lumiSet = n.set === true;
  };
  recount();
  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-retry]')) return arrive();
    if (!event.target.closest('[data-choose]')) return;
    if (!order.get().base) {
      const number = (bind) => Number($(`.qty[data-order="${bind}"] [data-qty]`).textContent) || 0, lumi = number('lumi');
      if (!(lumiSet && lumi > 0 ? order.setBase(number('base'), lumi) : order.setBase(number('base')))) return;
      try { sessionStorage.removeItem(COUNT); } catch { /* nothing was kept */ }
    }
    window.location.href = home;
  });
  root.addEventListener('xl-qty', (event) => {
    if (event.target.dataset.order === 'lumi') lumiSet = true;
    const number = (bind) => Number($('[data-qty]', box(bind)).textContent) || 0;
    try { sessionStorage.setItem(COUNT, JSON.stringify({ base: number('base'), lumi: number('lumi'), set: lumiSet })); } catch { /* they hold on this page */ }
  });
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
  window.addEventListener('xl-order', (event) => { if (event.detail && event.detail.why === 'arm') { missed = ''; recount(); } load(); });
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
  const arrive = () => {
    missed = '';
    root.dataset.state = 'wait';
    show(['none']);
    $('[data-retry]').hidden = true;
    text('[data-none-text]', $('[data-none-text]').dataset.wait);
    return (/^[a-z0-9-]{1,100}$/.test(asked) ? get(asked) : Promise.resolve(null)).then((row) => {
      if (!row) { missed = 'unknown'; render(); reveal(); return; }
      held = { id: asked, row };
      const now = order.get().arm, from = noteOf(now);
      if (!from || from.id !== asked) order.setArm(armOf(asked, row));
      /* the address has done its work: going back to it later must not change the arm again */
      const rest = new URLSearchParams(location.search);
      rest.delete('arm');
      history.replaceState(history.state, '', location.pathname + (rest.size ? `?${rest}` : '') + location.hash);
      window.dispatchEvent(new Event('popstate'));          /* site.js writes the language links again */
      return load().then(reveal).then(toForm);
    }).catch(() => {
      /* the arm of the order may be this one: then the page is there, without the rows. Any other arm would be the wrong one under this address */
      const now = order.get().arm, from = noteOf(now);
      if (now && (from ? from.id : now.id) === asked) held = { id: asked, row: null }; else missed = 'lost';
      render();
      reveal();
    });
  };
  if (asked) arrive();
  else if (!order.get().arm) {
    text('[data-none-text]', $('[data-none-text]').dataset.opening);
    show(['none']);
    root.dataset.state = 'none';
    reveal();
    location.replace(`${home}arms/`);
  } else load().then(reveal).then(toForm);
  window.addEventListener('hashchange', toForm);
})();
