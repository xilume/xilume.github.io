/* The judgement of the base page (compare() in toolplace/base.js) over every arm of the library and over an arm typed in by hand, in both languages:
   each combination of what makers publish gives a true and whole sentence, and no note of a maker is lost. Node built-ins only.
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
      assert.equal(flange.key, { yes: 'same', no: 'differs' }[row.basalt] || (row.flange ? 'ask' : 'unpublished'), name);          /* a circle of 50 mm without its screws is said, and asked about */
      if (row.flange) assert.ok(plain(flange.cell).includes(plain(words(row.flange, zh))), name);
      /* a note beside a figure is never left out, and never stands beside "matches" */
      for (const [part, note] of [[supply, row.supply_note], [bus, row.bus_note], [payload, row.payload_note]]) {
        if (note) assert.ok(plain([part.text, ...part.small].join('|')).includes(plain(words(note, zh))), `${name}: the note is lost: ${words(note, zh)}`);
        if (note) assert.notEqual(part.key, 'same', name);
      }
      const v = row.supply_v, a = row.supply_a, has = (x) => (row.bus || []).includes(x);
      if (supply.key === 'same') assert.ok(v.includes(24) && a >= 3, name);
      if (supply.key === 'less') assert.ok(v.includes(24) && a < 3, name);
      if (supply.key === 'cable') assert.ok(v && !v.includes(24) && !(v.length === 0 && has('wires')), name);
      if (supply.key === 'unpublished') assert.equal(v, null, name);
      if (bus.key === 'same') assert.ok(has('CAN') || has('RS-485'), name);
      if (bus.key === 'cable') assert.ok(row.bus && !has('CAN') && !has('RS-485') && !has('wires'), name);
      if (bus.key === 'unpublished') assert.equal(row.bus, null, name);
      assert.equal(r.cable, supply.key === 'cable' || bus.key === 'cable', name);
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
    for (const value of ['other', '', undefined, '80-6', '<i>']) assert.deepEqual(typed(value), {});
    whole(compare({ lost: true, maker: 'KUKA', zh: '库卡', basalt: 'yes', flange: 'ISO 9409-1-50-4-M6', kg: 5 }, W, zh), zh, 'lost');
  }
});

test('the drawing of a hole pattern has as many holes as the maker says', () => {
  for (const row of library.filter((r) => r.pcd_mm && r.holes && r.thread)) assert.equal(pattern({ pcd: row.pcd_mm, holes: row.holes, thread: row.thread }, 0).split('p-hole').length - 1, row.holes, row.id);
  assert.equal(shaftOf({ flange: { en: 'Tool shaft, 25 mm diameter', zh: '丝杆轴，直径 25 mm' } }), 25);
  assert.equal(shaftOf({ flange: 'ISO 9409-1-50-4-M6', pcd: 50 }), 0);
});
