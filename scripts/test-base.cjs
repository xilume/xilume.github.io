/* The judgement of the base page (compare() in toolplace/base.js) over every arm of the library and over an arm typed in by hand, in both languages:
   each combination of figures found and not found gives a true and whole sentence, and no note of a maker is lost. Then what the base page and the
   library of robot arms must keep in their files. Node built-ins only.
     node scripts/test-base.cjs [folder of the built site]     --show prints one example of every kind */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { test } = require('node:test');
const args = process.argv.slice(2), show = args.includes('--show') || process.env.SHOW;
const ROOT = path.join(__dirname, '..'), SITE = path.resolve(args.find((a) => !a.startsWith('--')) || ROOT);
const { compare, pattern, typed, drawer, shaftOf } = require('../toolplace/base.js');
const library = JSON.parse(fs.readFileSync(path.join(__dirname, 'toolplace', 'arms.json'), 'utf8')).arms;
const WORDS = ['', 'zh-cn/'].map((p) => JSON.parse(/<script type="application\/json" id="base-words">(.*?)<\/script>/s.exec(fs.readFileSync(path.join(SITE, p, 'toolplace', 'base', 'index.html'), 'utf8'))[1]));
const files = new Map(), fileOf = (n) => { if (!files.has(n)) files.set(n, JSON.parse(fs.readFileSync(path.join(SITE, 'toolplace', 'base', 'arms', `${n}.json`), 'utf8'))); return files.get(n); };
const plain = (s) => String(s).replace(/\u00a0/g, ' ').replace(/\u2011/g, '-').replace(/([\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])/g, '$1');
const words = (v, zh) => (!v ? '' : typeof v === 'string' ? v : zh ? v.zh : v.en);
const ROWS = ['flange', 'supply', 'bus', 'payload'];

function whole(result, zh, name) {
  for (const key of ROWS) {
    const r = result[key], all = [r.word, r.text, r.cell, ...r.small];
    for (const text of all) {
      assert.ok(text && typeof text === 'string', `${name} ${key}: something is empty: ${JSON.stringify(r)}`);
      assert.doesNotMatch(text, /[{}]|undefined|null|NaN|\[object|  |。。|\.\.|。$|^ | $/, `${name} ${key}: ${text}`);
    }
    if (!zh) { assert.match(r.text, /[.)]$/, `${name} ${key}: ${r.text}`); assert.doesNotMatch(r.word + r.cell, /[\u4e00-\u9fff]/, name); }
  }
}

test('every arm of the library, both languages', () => {
  const kinds = new Map();
  for (const row of library) {
    const arm = fileOf(drawer(row.id))[row.id];
    assert.ok(arm, `${row.id} is not in its file`);
    assert.deepEqual([arm.model, arm.basalt, arm.kg ?? null, arm.v ?? null, arm.bus ?? null], [row.model, row.basalt, row.payload_kg, row.supply_v, row.bus], row.id);
    for (const zh of [false, true]) {
      const r = compare(arm, WORDS[+zh], zh), name = `${row.id} ${zh ? 'zh' : 'en'}`, { flange, supply, bus, payload } = r;
      whole(r, zh, name);
      assert.equal(flange.key, { yes: 'same', plate: 'plate', no: 'differs' }[row.basalt] || (row.flange ? 'ask' : 'unpublished'), name);          /* a circle of 50 mm without its screws is said, and asked about */
      if (row.flange) assert.ok(plain(flange.cell).includes(plain(words(row.flange, zh))), name);
      /* an adapter plate is named where the flange is compared, its place is said, and it counts as load. No other arm hears of one */
      assert.equal(/B601 plate|B601 转接板/.test(plain(flange.text)), row.basalt === 'plate', name);
      if (row.basalt === 'plate') assert.ok(plain(flange.text).includes(zh ? '装在转接板上' : 'bolts to the plate') && plain(payload.text).includes(plain(WORDS[+zh].p_plate)) && plain(payload.text).includes(plain(WORDS[+zh].p_mass)), name);
      else assert.ok(!plain(payload.text).includes(plain(WORDS[+zh].p_plate)) && (!row.payload_kg || plain(payload.text).includes(plain(WORDS[+zh].p_adds))), name);
      /* a note beside a figure is never left out; it takes "matches" back when doubts() in armdata.py says that it limits the figure, and only then */
      for (const [part, note] of [[supply, row.supply_note], [bus, row.bus_note], [payload, row.payload_note]]) {
        if (note) assert.ok(plain([part.text, ...part.small].join('|')).includes(plain(words(note, zh))), `${name}: the note is lost: ${words(note, zh)}`);
      }
      if (arm.bus_ask) assert.ok(row.bus_note && bus.key === 'ask', name);
      if (arm.supply_ask) assert.ok(row.supply_note && supply.key === 'ask', name);
      const v = row.supply_v, a = row.supply_a, has = (x) => (row.bus || []).includes(x);
      if (v && v.includes(24) && a >= 3) assert.equal(supply.key, arm.supply_ask ? 'ask' : 'same', name); else assert.notEqual(supply.key, 'same', name);
      if (supply.key === 'less') assert.ok(v.includes(24) && a < 3, name);
      if (supply.key === 'cable') assert.ok(v && !v.includes(24) && !(v.length === 0 && has('wires')), name);
      if (supply.key === 'unpublished') assert.equal(v, null, name);
      if (has('CAN') || has('RS-485')) assert.equal(bus.key, arm.bus_ask ? 'ask' : 'same', name); else assert.notEqual(bus.key, 'same', name);
      if (bus.key === 'cable') assert.ok(row.bus && !has('CAN') && !has('RS-485') && !has('wires'), name);
      if (bus.key === 'unpublished') assert.equal(row.bus, null, name);
      assert.equal(r.cable, supply.key === 'cable' || bus.key === 'cable', name);
      assert.equal(r.some, supply.key === 'less' && row.basalt !== 'no', name);
      assert.equal(!!r.heavy, row.basalt === 'ask' && !row.flange && row.payload_kg > WORDS[0].heavy, `${name}: an arm above ${WORDS[0].heavy} kg whose flange is not known is not called one for Basalt`);
      /* what free wires are is said once, and an arm without a base gets no promise of a reply */
      const all = ROWS.map((key) => r[key].text).join(' ');
      assert.ok(all.split(plain(WORDS[+zh].wires_first)).length <= 2, `${name}: free wires are explained twice`);
      if (has('wires') && !has('CAN') && !has('RS-485')) assert.ok(all.includes(WORDS[+zh].wires_first), name);
      if (row.basalt === 'no') assert.doesNotMatch(all, /[Oo]ur reply|回复里/, name);
      if (row.payload_kg) assert.equal(plain(payload.word), `${row.payload_kg} kg`);
      for (const key of ROWS) {
        const cut = (s) => plain(s).replace(/[\d.]+/g, '#').slice(0, 26), id = `${key} ${r[key].key.replace(/[\d.]+/, '#')} ${cut(r[key].text)}`;
        if (key !== 'payload' && !kinds.has(id) && !zh) kinds.set(id, [row.id, key]);
      }
    }
  }
  if (show) for (const [id, key] of kinds.values()) for (const zh of [false, true]) {
    const r = compare(fileOf(drawer(id))[id], WORDS[+zh], zh)[key];
    console.log(`${zh ? '  ' : `\n${id} ${key}\n  `}${r.cell} | ${r.small.join(' / ')} | ${r.word}: ${r.text}`);
  }
});

test('an arm typed in by hand, and one whose data did not load', () => {
  for (const zh of [false, true]) {
    const W = WORDS[+zh];
    for (const [basalt, flange, key] of [['yes', 'ISO 9409-1-50-4-M6', 'same'], ['no', '', 'differs'], ['ask', '', 'ask']]) for (const kg of [null, 5]) {
      const r = compare({ own: true, basalt, flange, pcd: flange ? 50 : 0, holes: flange ? 4 : 0, kg }, W, zh);
      whole(r, zh, `own ${basalt} ${kg}`);
      assert.equal(r.flange.key, key);
      assert.equal(r.supply.key, 'ask');
      assert.equal(r.bus.key, 'ask');
      assert.equal(r.payload.key, kg ? r.payload.word : 'blank');
      assert.equal(r.cable, false);
    }
    /* the pattern chosen in the entry by hand is named, and it decides */
    for (const [value, key, said] of [['80-6-M8', 'differs', zh ? '80 mm 圆周上 6 × M8' : '6 × M8 on an 80 mm circle'], ['31.5-4-M5', 'differs', zh ? '31.5 mm 圆周上 4 × M5' : '4 × M5 on a 31.5 mm circle'], ['50-7-M6', 'same', zh ? '50 mm 圆周上 7 × M6' : '7 × M6 on a 50 mm circle'], ['50-4-M6', 'same', 'ISO 9409-1-50-4-M6']]) {
      const r = compare({ own: true, basalt: key === 'same' ? 'yes' : 'no', ...typed(value), kg: 5 }, W, zh);
      whole(r, zh, value);
      assert.deepEqual([r.flange.key, plain(r.flange.cell)], [key, said]);
      assert.equal(pattern(typed(value)).split('p-hole').length - 1, Number(value.split('-')[1]), `${value}: the drawing`);
    }
    /* the plate belongs to an arm of the library: the same holes typed in by hand get none */
    assert.equal(compare({ own: true, basalt: 'no', ...typed('27-6-M3'), kg: 5 }, W, zh).flange.key, 'differs');
    for (const value of ['other', '', undefined, '80-6', '<i>']) assert.deepEqual(typed(value), {});
    whole(compare({ lost: true, maker: 'KUKA', zh: '库卡', basalt: 'yes', flange: 'ISO 9409-1-50-4-M6', kg: 5 }, W, zh), zh, 'lost');
  }
});

test('the page asks for the figures of the arm before its styles and scripts arrive, with the same address as base.js', () => {
  for (const p of ['', 'zh-cn/']) {
    const html = fs.readFileSync(path.join(SITE, p, 'toolplace', 'base', 'index.html'), 'utf8'), at = html.indexOf('<script>(function(){var q='), code = html.slice(at + 8, html.indexOf('</script>', at));
    assert.ok(at > 0 && at < html.indexOf('<link rel="stylesheet"'), 'the script stands before the first style sheet: behind it, it would wait for it');
    const asks = (search, stored) => {
      const links = [], document = { createElement: () => ({}), head: { appendChild: (l) => links.push(l) } }, localStorage = { getItem: () => { if (stored === null) throw new Error('blocked'); return stored; } };
      new Function('location', 'document', 'localStorage', code)({ search }, document, localStorage);
      return links;
    };
    for (const row of library.filter((_, i) => i % 97 === 0)) {
      const [link, more] = asks(`?tool=scoop&arm=${row.id}`, null);
      assert.equal(more, undefined);
      assert.deepEqual([link.href, link.rel, link.as, link.crossOrigin], [`/toolplace/base/arms/${drawer(row.id)}.json`, 'preload', 'fetch', 'anonymous']);
      assert.equal(asks('', JSON.stringify({ arm: { id: row.id } }))[0].href, link.href);
    }
    for (const no of ['UR5E', 'ur5e%20x', '', '../x', 'a'.repeat(101)]) assert.deepEqual(asks(`?arm=${no}`, '{"arm":{"id":"universal-robots-ur5e"}}'), [], `base.js does not ask for "${no}"`);
    for (const stored of [null, '', '{}', '{"arm":null}', '{"arm":{"own":true,"model":"A1"}}', 'nonsense']) assert.deepEqual(asks('', stored), []);
  }
});

test('the drawing of a hole pattern has as many holes as the maker says', () => {
  for (const row of library.filter((r) => r.pcd_mm && r.holes && r.thread)) assert.equal(pattern({ pcd: row.pcd_mm, holes: row.holes, thread: row.thread }, 0).split('p-hole').length - 1, row.holes, row.id);
  assert.equal(shaftOf({ flange: { en: 'Tool shaft, 25 mm diameter', zh: '丝杆轴，直径 25 mm' } }), 25);
  assert.equal(shaftOf({ flange: 'ISO 9409-1-50-4-M6', pcd: 50 }), 0);
});

/* ---------- what stands in the files of the page and of the library ---------- */
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8'), rule = (css, selector) => { const at = css.indexOf(`${selector} {`); return at < 0 ? '' : css.slice(at, css.indexOf('}', at)); };
const PAGES = ['', 'zh-cn/'].map((p) => read(SITE, p, 'toolplace', 'base', 'index.html')), ARMS = ['', 'zh-cn/'].map((p) => read(SITE, p, 'toolplace', 'arms', 'index.html'));

test('no arm above 50 kg of the library has the flange of Basalt: the page says so, and it is true', () => {
  for (const W of WORDS) assert.equal(W.heavy, 50, 'an arm above 50 kg has this flange now: scripts/toolplace/base.py leaves the sentence out, and f_heavy needs another figure');
  assert.deepEqual(library.filter((row) => row.basalt === 'yes' && row.payload_kg > 50).map((row) => row.id), []);
});

test('which notes take a match back', () => {
  const marks = (id) => { const arm = fileOf(drawer(id))[id]; return [!!arm.bus_ask, !!arm.supply_ask]; };
  /* optional connector; Modbus only; the line of the maker's own hand; the manual of other models */
  for (const id of ['aubo-s2', 'rainbow-robotics-rb3-730', 'abb-crb-1900-7-0-91', 'franka-robotics-franka-production-3', 'tianji-marvin-m6s-lite-ccs-750']) assert.equal(marks(id)[0], true, id);
  /* pins shared with inputs, other pins beside it, CAN FD beside RS-485, a second connector, Ethernet beside it, outputs that can be switched to RS-485 */
  for (const id of ['jaka-minicobo', 'dobot-cr3', 'fairino-fr3', 'fanuc-crx-5-10a', 'hans-echo-3', 'techman-robot-tm5s', 'universal-robots-ur10g-1750', 'aubo-g35']) assert.equal(marks(id)[0], false, id);
  assert.equal(marks('elite-robots-cs63')[1], true, 'the current is that of three pins together');
  assert.equal(marks('tianji-marvin-m3-ccs-615')[1], false, 'the note only names the connector');
});

test('the words of the base page', () => {
  for (const [i, W] of WORDS.entries()) {
    const said = Object.values(W).filter((x) => typeof x === 'string').join('\n');
    assert.doesNotMatch(said, /does not publish|Not published|user wire|没有公布|未公布/i, 'we say what we found, not what the maker does');
    assert.equal(W.unpublished, i ? '未查到' : 'No data');
    assert.equal(W.blank, i ? '未填写' : 'Not entered');
    const page = PAGES[i];
    assert.match(page, new RegExp(`href="${i ? '/zh-cn' : ''}/toolif/"[^>]*>${i ? 'ToolIF 怎样工作' : 'How ToolIF works'}<`));
    assert.match(page, /data-need-some hidden/);
    assert.match(page, /<noscript><p>[^<]*<a[^>]*href="mailto:contact@xilume\.co"/, 'without JavaScript the page says how to order');
    assert.match(page, /<button[^>]*data-retry hidden/);
  }
  for (const basalt of ['yes', 'ask', 'no']) for (const zh of [false, true]) {
    const r = compare({ maker: 'A', model: 'B', basalt, flange: basalt === 'ask' ? '' : 'ISO 9409-1-50-4-M6', pcd: 50, holes: 4, kg: 5, v: [24], a: 1, bus: ['CAN'] }, WORDS[+zh], zh), W = WORDS[+zh];
    assert.equal(r.payload.text.includes(W.p_mass), basalt !== 'no');
    assert.equal(r.supply.text.includes(W.s_which), basalt !== 'no');
  }
  const modbus = compare({ maker: 'A', model: 'B', basalt: 'yes', flange: 'ISO 9409-1-50-4-M6', v: [24], a: 1, bus: ['DIO', 'other'], bus_note: 'Modbus RTU' }, WORDS[0], false);
  assert.equal(modbus.bus.key, 'ask', 'a line whose kind is not known is no certain cable');
  const heavy = compare({ own: true, model: 'B', basalt: 'ask', kg: 80 }, WORDS[0], false);
  assert.ok(heavy.heavy && !compare({ own: true, model: 'B', basalt: 'ask', kg: 50 }, WORDS[0], false).heavy);
});

test('the scripts of both pages', () => {
  const base = read(ROOT, 'toolplace', 'base.js'), arms = read(ROOT, 'toolplace', 'arms.js'), css = read(ROOT, 'toolplace', 'base.css'), table = read(ROOT, 'toolplace', 'arms.css');
  /* several tools can wait for arm and base: an empty list is true in an "if" */
  for (const [name, text] of [['base.js', base], ['arms.js', arms]]) {
    assert.match(text, /\.waiting\(/, `${name} names the tools that wait with XLOrder.waiting()`);
    assert.doesNotMatch(text, /!order\(\)\.want\b|\.want\.(?:en|zh|slug)\b/, `${name} reads the list as one tool`);
  }
  assert.match(base, /AbortController/, 'a request that hangs ends after a while');
  assert.ok(library.some((row) => row.reach_note && !row.reach_mm), 'an arm whose maker gives a note and no figure for the reach');
  assert.match(base, /lib\.mm \? say\('reach', \{ mm: lib\.mm \}\) : W\.reach_only/, 'such a note stands behind "Reach", not behind "Reach  mm"');
  assert.match(rule(css, '.brow > .btext'), /grid-template-columns: minmax\(0, 1fr\)/, 'a long line does not widen the text over the buying column');
  assert.match(rule(css, '.bsum'), /flex-wrap: wrap/);
  assert.match(css, /max-width: 1339px\) \{\s*\.bsum dl:lang\(en\) \{ grid-template-columns: repeat\(2, auto\)/, 'the four results stand in two rows where four times "To be confirmed" is too wide');
  assert.match(table, /\[data-armview="cards"\] \.armlist thead button \{ visibility: hidden/, 'no stop of the Tab key on a head that is not seen');
  /* the library */
  assert.match(arms, /try \{[^}]*decodeURIComponent/, 'an address with a broken % does not stop the page');
  assert.match(table, /size: A4 landscape/);
  assert.match(arms, /function refit\(\) \{[^}]*if \(view === 'table'\)/, 'the bar of a phone that goes or comes does not empty the cards');
  assert.match(arms, /if \(home\) pageN = PAGE;/, 'the way back leads to the same card, also behind "Show more"');
  assert.match(arms, /T\.chosen_no/, 'an arm that Basalt does not support does not lead on to the base');
  assert.match(arms, /beforeprint/);
  assert.match(table, /scroll-padding-inline/, 'a figure that gets the focus is not hidden behind the fixed columns');
  for (const [i, page] of ARMS.entries()) {
    assert.ok(page.indexOf('class="skip-link" href="#arms-h"') > 0 && page.indexOf('class="skip-link" href="#arms-h"') < page.indexOf('data-pick="maker"'), 'a way past the filters');
    assert.match(page, /<h1[^>]*id="arms-h"[^>]*tabindex="-1"/);
    assert.match(page, /data-armstate/);
    assert.doesNotMatch(page, i ? />未公布</ : />Not published</);
  }
  const intg = read(ROOT, 'integration', 'integration.js');
  assert.doesNotMatch(intg, /not publish|未公布|没有公布|user wires/);
  assert.match(intg, /XLOrder\.flange\(a, 'en'\)/, 'our mail names the hole pattern of an arm typed in by hand');
});

test('the library reads a flange also without the file of the hole patterns', () => {
  const { holes, firm } = require('../toolplace/arms.js'), of = (row) => (row.pcd_mm && row.holes && row.thread ? `${row.pcd_mm}-${row.holes}-${row.thread}` : '');
  const wrong = library.filter((row) => row.flange && holes(words(row.flange, false)) !== of(row));
  assert.ok(wrong.length < library.length / 100, `${wrong.length} flanges are read wrongly: ${wrong.slice(0, 5).map((row) => row.id)}`);
  assert.deepEqual(['已选 节卡 Zu7', '已选 KUKA KR 6'].map(firm), ['已选节卡 Zu7', '已选 KUKA KR 6']);
});
