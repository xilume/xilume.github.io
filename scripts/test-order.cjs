// Run with Node.js 24: node scripts/test-order.cjs
// The order store in site.js (XLOrder), the search in toolplace/find.js (XLFind) and the plain functions of the library of robot arms
// (toolplace/arms.js). Node built-ins only, no browser, no network.
// The search is tested with fixed words first, then with the arms and tools of the repository.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const site = read('site.js');
let count = 0;
function test(name, run) { run(); count++; console.log(`PASS ${name}`); }
const plain = value => JSON.parse(JSON.stringify(value));          // objects from another context have another prototype
const same = (value, expected, message) => assert.deepEqual(plain(value), expected, message);

/* ==================== the order ==================== */

// A browser profile: one storage, several tabs. As in a browser, a change is told to every tab but the one that made it.
// room: how many letters the storage takes, as one that other pages have filled.
function browser({ stored = {}, refuse = '', room = Infinity } = {}) {
  const data = new Map(Object.entries(stored)), tabs = [];
  function tab({ lang = 'en', links = [] } = {}) {
    const window = new EventTarget(), document = new EventTarget(), told = [];
    const say = (key, newValue) => tabs.forEach(other => { if (other.window !== window) other.window.dispatchEvent(Object.assign(new Event('storage'), { key, newValue })); });
    const storage = {
      getItem(key) { if (refuse === 'read') throw new Error('refused'); return data.has(key) ? data.get(key) : null; },
      setItem(key, value) {
        if (refuse || [...data].reduce((sum, [name, text]) => sum + (name === key ? 0 : name.length + text.length), key.length + String(value).length + (data.get(key) || '').length) > room) throw new Error('refused');
        data.set(key, String(value)); say(key, value);
      },
      removeItem(key) { if (refuse) throw new Error('refused'); if (data.delete(key)) say(key, null); }
    };
    Object.defineProperty(window, 'localStorage', { get() { if (refuse === 'all') throw new Error('refused'); return refuse === 'missing' ? null : storage; } });
    window.location = new URL('https://xilume.co/toolplace/');
    window.matchMedia = () => ({ matches: true, addEventListener() {} });
    const badges = links.map(badge);
    document.documentElement = { lang };
    document.querySelector = () => null;
    document.querySelectorAll = selector => selector === '[data-count]' ? badges : [];
    window.addEventListener('xl-order', event => told.push(event.detail.why));
    vm.runInNewContext(site, { document, window, URL, CustomEvent }, { filename: 'site.js' });
    const page = { window, document, order: window.XLOrder, told, badges, fire: (name, more) => window.dispatchEvent(Object.assign(new Event(name), more)) };
    tabs.push(page);
    return page;
  }
  return { tab, data, clear() { data.clear(); tabs.forEach(page => page.fire('storage', { key: null })); } };
}
function badge({ words = '', menu = false, open = false, link = true, shop = false }) {
  const attributes = new Map(open ? [['aria-expanded', 'true']] : shop ? [['data-cart-link', '']] : []);
  const mark = { textContent: '', hidden: true, closest: () => holder };
  const holder = link ? {
    classList: { contains: name => menu && name === 'site-menu' }, dataset: {}, get textContent() { return words + mark.textContent; },
    getAttribute: name => attributes.get(name) ?? null, hasAttribute: name => attributes.has(name), setAttribute: (name, value) => attributes.set(name, String(value)), removeAttribute: name => attributes.delete(name)
  } : null;
  return Object.assign(mark, { holder });
}

const UR5E = { id: 'universal-robots-ur5e', maker: 'Universal Robots', zh: '优傲', model: 'UR5e', kind: 'cobot', axes: 6, kg: 5, mm: 850, flange: 'ISO 9409-1-50-4-M6', basalt: 'yes' };
const FR5 = { id: 'fairino-fr5', maker: 'FAIRINO', zh: '法奥', model: 'FR5', kind: 'cobot', axes: 6, kg: 5, mm: 922, flange: '', basalt: 'ask' };
const UR20 = { ...UR5E, id: 'universal-robots-ur20', model: 'UR20', kg: 20, mm: 1750, flange: 'ISO 9409-1-80-6-M8', basalt: 'no' };
const B601 = { id: 'seeed-rebot-arm-b601-dm', maker: 'Seeed Studio', zh: '矽递科技', model: 'reBot Arm B601-DM', kind: 'desktop', axes: 6, kg: 1.5, mm: 607, flange: { en: '6 × M3 on a 27 mm circle', zh: '27 mm 圆周上 6 × M3' }, basalt: 'plate' };
const DRIVER = { slug: 'screwdriver', level: 2, status: 'soon', en: 'Screwdriver', zh: '电动螺丝刀' };
const IRON = { slug: 'clothes-iron', level: 2, status: 'soon', en: 'Clothes iron', zh: '熨斗' };
const TURNER = { slug: 'kitchen-turner', level: 0, status: 'planned', en: 'Spatula', zh: '锅铲' };
const BRUSH = { slug: 'brush', level: 0, status: 'planned', en: 'Brush', zh: '刷子' };
const EMPTY = { v: 1, arm: null, base: null, items: [], want: [] };
const ready = (options, page) => { const b = browser(options), t = b.tab(page); assert.equal(t.order.setArm(UR5E), true); assert.equal(t.order.setBase(1), true); t.told.length = 0; return { ...t, browser: b }; };

test('a new visitor has an empty order; loading a page writes nothing and says nothing', () => {
  const b = browser(), { order, told } = b.tab();
  same(order.get(), EMPTY);
  assert.equal(order.count(), 0);
  assert.equal(order.stage(), 1);
  assert.equal(b.data.size, 0);
  assert.deepEqual(told, []);
});

test('one direction: arm, base, tools', () => {
  const b = browser(), { order, told } = b.tab();
  order.setArm(UR5E);
  same(order.get().arm, UR5E);
  assert.equal(order.stage(), 2);
  assert.equal(order.setBase(1), true);
  same(order.get().base, { id: 'basalt', qty: 1, lumi: 0, lumiSet: false });
  assert.equal(order.stage(), 3);
  assert.equal(order.put(DRIVER, 1), 'in');
  same(order.get().items, [{ slug: 'screwdriver', qty: 1, level: 2, status: 'soon', en: 'Screwdriver', zh: '电动螺丝刀' }]);
  assert.equal(order.stage(), 4);
  assert.deepEqual(told, ['arm', 'base', 'items']);
  same(JSON.parse(b.data.get('xl-order')), plain(order.get()));
  same([...b.data.keys()], ['xl-order']);
});

test('no tool before arm and base: it waits, and goes in when the base is chosen', () => {
  const { order } = browser().tab();
  assert.equal(order.put(DRIVER, 2), 'arm');
  assert.equal(order.count(), 0);
  same(order.get().want, [{ ...DRIVER, qty: 2 }]);
  assert.equal(order.setBase(1), false, 'no base without an arm');
  order.setArm(UR5E);
  assert.equal(order.count(), 0, 'the arm alone is not enough');
  assert.equal(order.add(DRIVER), 'base');
  same(order.get().want, [{ ...DRIVER, qty: 1 }], 'the last number counts, and the tool waits once');
  same(order.setBase(1), [{ ...DRIVER, qty: 1 }], 'the tools that went in are returned');
  same(order.get().want, []);
  assert.equal(order.count(), 1);
  assert.equal(order.setBase(2), true, 'nothing is waiting any more');
});

test('every tool that was put in before arm and base waits, and all of them go in; a wish can be withdrawn', () => {
  const b = browser(), { order } = b.tab(), slugs = list => plain(list).map(tool => [tool.slug, tool.qty]);
  order.put(IRON); order.put(DRIVER, 2); order.put(BRUSH);
  same(slugs(order.get().want), [['clothes-iron', 1], ['screwdriver', 2], ['brush', 1]]);
  assert.equal(order.put(IRON, 0), 'in');
  same(slugs(b.tab().order.get().want), [['screwdriver', 2], ['brush', 1]], 'the others stay, also on the next page');
  order.setArm(UR5E);
  same(slugs(order.setBase(1)), [['screwdriver', 2], ['brush', 1]]);
  same(slugs(order.get().items), [['screwdriver', 2], ['brush', 1]]);
  same(order.get().base, { id: 'basalt', qty: 1, lumi: 1, lumiSet: false });
  same(order.get().want, []);
});

test('an order of an earlier version kept one tool that waits, not a list', () => {
  for (const [want, kept] of [[{ ...DRIVER, qty: 2 }, [{ ...DRIVER, qty: 2 }]], [null, []], [{ ...DRIVER, qty: 0 }, []], [[DRIVER, null, { ...BRUSH, qty: 3 }, DRIVER], [{ ...DRIVER, qty: 1 }, { ...BRUSH, qty: 3 }]]]) {
    const { order } = browser({ stored: { 'xl-order': JSON.stringify({ v: 1, arm: null, base: null, items: [], want }) } }).tab();
    same(order.get().want, kept);
    order.setArm(UR5E); order.setBase(1);
    same(order.get().items, kept);
  }
});

test('the tools that wait, named in a sentence', () => {
  const { order } = browser().tab(), said = () => [order.waiting('en'), order.waiting('zh-CN')];
  same(said(), ['', '']);
  order.put(DRIVER); same(said(), ['“Screwdriver”', '“电动螺丝刀”']);
  order.put(TURNER); same(said(), ['“Screwdriver” and “Spatula”', '“电动螺丝刀”和“锅铲”']);
  order.put(BRUSH); same(said(), ['“Screwdriver”, “Spatula” and 1 more', '“电动螺丝刀”、“锅铲”等 3 把工具']);
  order.put(IRON); same(said(), ['“Screwdriver”, “Spatula” and 2 more', '“电动螺丝刀”、“锅铲”等 4 把工具']);
  assert.equal(order.waiting(), order.waiting('en'));
  assert.equal(order.waiting('en', [BRUSH]), '“Brush”', 'another list in the same words');
  assert.equal(order.waiting('en', []), '');
});

test('put and add: quantities, order of the list, removing', () => {
  const { order, told } = ready();
  order.add(DRIVER); order.add(IRON); order.add(DRIVER);
  assert.deepEqual(plain(order.get().items).map(i => [i.slug, i.qty]), [['screwdriver', 2], ['clothes-iron', 1]]);
  assert.equal(order.count(), 3);
  order.put(DRIVER, 5);
  assert.equal(order.count(), 6);
  assert.equal(order.put({ slug: 'screwdriver' }, 3), 'in');
  assert.equal(order.get().items[0].zh, '电动螺丝刀', 'what is known about a tool stays when only its slug is given');
  order.put({ slug: 'screwdriver' }, 0); order.put({ slug: 'clothes-iron' }, 0);
  same(order.get().items, []);
  assert.equal(order.stage(), 3, 'arm and base stay');
  const before = told.length;
  order.put({ slug: 'clothes-iron' }, 0);
  assert.equal(told.length, before, 'no change, no event');
  order.put({ slug: 'brush', level: '0', status: 'planned', en: 'Brush' }, '2');
  same(order.get().items, [{ ...BRUSH, zh: 'Brush', qty: 2 }], 'values from data- attributes are text');
});

test('numbers out of range', () => {
  const { order } = ready();
  for (const [given, kept] of [[100, 99], [1e9, 99], ['12', 12], [2.9, 2], [undefined, 2], [NaN, 2], [Infinity, 2], ['', 2], ['many', 2], [null, 2], [{}, 2], [[7], 2]]) {
    assert.equal(order.put(DRIVER, given), 'in');
    assert.equal(order.count(), kept, `put ${String(given)}`);
  }
  order.put(DRIVER, 99); order.add(DRIVER);
  assert.equal(order.count(), 99);
  order.put(DRIVER, -4);
  assert.equal(order.count(), 0, 'less than one takes it out');
  for (const [given, kept] of [[500, 99], ['3', 3], [NaN, 3], [undefined, 3]]) { order.setBase(given); assert.equal(order.get().base.qty, kept); }
  order.setBase(1, 1000);
  assert.equal(order.get().base.lumi, 99);
  order.setBase(1, -2);
  assert.equal(order.get().base.lumi, 0);
  order.setBase(-1);
  assert.equal(order.get().base, null);
  order.setArm({ ...UR5E, kg: -3, mm: 'far', axes: Infinity });
  same([order.get().arm.kg, order.get().arm.mm, order.get().arm.axes], [null, null, null]);
});

test('what is not a tool or not an arm changes nothing', () => {
  const { order, told } = ready();
  const before = plain(order.get());
  for (const wrong of [null, undefined, '', 'screwdriver', 5, [], {}, { slug: '' }, { slug: '../x' }, { slug: '<b>' }, { slug: 'A B' }, { slug: {} }]) { assert.equal(order.put(wrong, 1), false); assert.equal(order.add(wrong), false); }
  for (const wrong of [undefined, '', 0, false, 'ur5e', 7, true, [], {}, { id: 'x' }, { model: 'UR5e' }, { id: '"><img>', model: 'x' }, { own: true }, { own: true, model: '   ' }]) assert.equal(order.setArm(wrong), false);
  same(order.get(), before);
  assert.deepEqual(told, []);
});

test('Lumi follows the cart until the visitor sets it', () => {
  const { order } = ready();
  const lumi = () => [order.get().base.lumi, order.get().base.lumiSet];
  order.add(DRIVER);
  same(lumi(), [0, false], 'an electric tool goes straight onto Basalt');
  order.add(TURNER);
  same(lumi(), [1, false]);
  order.put(BRUSH, 4);
  same(lumi(), [1, false], 'several tools share one');
  order.setBase(3);
  same(lumi(), [1, false], 'the number of bases does not set it');
  order.put(TURNER, 0); order.put(BRUSH, 0);
  same(lumi(), [0, false]);
  order.setBase(1, 2);
  same(lumi(), [2, true]);
  order.add(TURNER); order.put(TURNER, 0);
  same(lumi(), [2, true], 'set by hand it stays');
  order.add(BRUSH); order.setBase(1, 0);
  same(lumi(), [0, true]);
  order.setBase(4);
  same([order.get().base.qty, ...lumi()], [4, 0, true], 'none by hand stays none');
  order.add(TURNER); order.add(BRUSH); order.add(DRIVER);
  same(lumi(), [0, true], 'also with more tools, while one of those it was meant for is in the cart');
  order.put(TURNER, 0); order.put(BRUSH, 0);
  same(lumi(), [0, true]);
  order.add(TURNER);
  same(lumi(), [1, false], 'all of them were taken out: the next tool that needs Lumi brings one');
});

test('Lumi comes along with a waiting tool of level 0', () => {
  const { order } = browser().tab();
  order.setArm(FR5); order.put(TURNER, 1);
  same(order.setBase(1).map(tool => tool.slug), ['kitchen-turner']);
  same(order.get().base, { id: 'basalt', qty: 1, lumi: 1, lumiSet: false });
});

test('another arm: tools stay, the base goes when the arm cannot take it', () => {
  const { order } = ready();
  order.put(DRIVER, 2); order.setBase(2);
  order.setArm(FR5);
  assert.equal(order.get().base.qty, 2, 'an arm whose flange is not published can go on');
  order.setArm(UR20);
  assert.equal(order.get().base, null);
  assert.equal(order.count(), 2);
  assert.equal(order.stage(), 2);
  assert.equal(order.setBase(1), false);
  assert.equal(order.add(IRON), 'none');
  same(order.get().want.map(tool => tool.slug), ['clothes-iron']);
  assert.equal(order.put(DRIVER, 1), 'in', 'what is in the cart can become fewer while the order waits');
  assert.equal(order.put(DRIVER, 3), 'none', 'but not more');
  assert.equal(order.count(), 1);
  assert.equal(order.put(DRIVER, 0), 'in');
  order.add(IRON);
  order.setArm(UR5E);
  assert.equal(order.get().base, null, 'the base is chosen again');
  same(order.setBase(1).map(tool => tool.slug), ['clothes-iron']);
  order.setArm(null);
  same(order.get().base, null);
  assert.equal(order.count(), 1);
  assert.equal(order.stage(), 1);
});

test('a waiting tool that is already in the cart becomes the wished number, not a second line', () => {
  const { order } = ready();
  order.put(DRIVER, 2);
  order.setBase(0);
  assert.equal(order.stage(), 2);
  assert.equal(order.add(DRIVER), 'base');
  same(order.setBase(1).map(tool => tool.qty), [3]);
  assert.equal(order.get().items.length, 1);
});

test('an arm that takes an adapter plate goes all the way, with one plate for each Basalt', () => {
  const b = browser(), { order } = b.tab();
  order.add(TURNER);
  assert.equal(order.setArm(B601), true);
  assert.equal(order.get().arm.basalt, 'plate');
  assert.equal(order.stage(), 2);
  assert.equal(order.text('en').base, '', 'no plate without a base');
  same(order.setBase(2).map(tool => tool.slug), ['kitchen-turner']);
  assert.equal(order.put(DRIVER, 1), 'in');
  assert.equal(order.stage(), 4);
  assert.equal(order.text('zh').base, 'B601 转接板 × 2，Basalt × 2，Lumi × 1');
  assert.equal(order.text('en').base, 'B601 plate × 2, Basalt × 2, Lumi × 1');
  assert.equal(order.text('zh').line, '矽递科技 reBot Arm B601-DM，1.5 kg，607 mm，27 mm 圆周上 6 × M3；B601 转接板 × 2，Basalt × 2，Lumi × 1；锅铲 × 1，电动螺丝刀 × 1');
  order.setBase(3);
  assert.match(order.text('en').line, /B601 plate × 3, Basalt × 3/, 'the number follows Basalt');
  same(Object.keys(order.get().base), ['id', 'qty', 'lumi', 'lumiSet'], 'it follows from the arm and is not kept');
  assert.equal(b.tab().order.get().arm.basalt, 'plate', 'the next page reads it');
  order.setArm(UR5E);
  assert.equal(order.text('en').base, 'Basalt × 3, Lumi × 1', 'another arm needs none');
  order.setArm({ own: true, model: 'My arm', flange: '27-6-M3', basalt: 'plate' });
  assert.equal(order.get().arm.basalt, 'no', 'a plate belongs to an arm of the library, not to a hole pattern typed in by hand');
});

test('an order kept before the arm had an adapter plate is put right as soon as a page reads it', () => {
  for (const id of [B601.id, 'seeed-rebot-arm-b601-rs']) for (const was of ['no', 'ask', undefined]) {
    const b = browser({ stored: { 'xl-order': JSON.stringify({ v: 1, arm: { ...B601, id, basalt: was }, base: null, items: [], want: [{ ...DRIVER, qty: 2 }] }) } }), { order, told } = b.tab();
    assert.equal(order.get().arm.basalt, 'plate', `${id}, ${was}`);
    assert.equal(JSON.parse(b.data.get('xl-order')).arm.basalt, 'plate', 'and it is kept: the scripts in the head of the pages read the text itself');
    assert.equal(order.add(TURNER), 'base', 'the tools go on from here');
    same(order.setBase(1).map(tool => tool.slug), ['screwdriver', 'kitchen-turner']);
    assert.equal(order.stage(), 4);
    assert.deepEqual(told, ['items', 'base'], 'nobody is told while the page loads');
  }
  for (const arm of [UR20, UR5E, FR5]) {
    const text = JSON.stringify({ arm, v: 1, base: null, items: [], want: [] }), b = browser({ stored: { 'xl-order': text } });
    assert.equal(b.tab().order.get().arm.basalt, arm.basalt);
    assert.equal(b.data.get('xl-order'), text, 'any other order stays as it is until something changes');
  }
});

test('an arm typed in by hand', () => {
  const { order } = browser().tab();
  for (const [given, flange, basalt] of [['50-4-M6', '50-4-M6', 'yes'], ['50-7-M6', '50-7-M6', 'yes'], ['80-6-M8', '80-6-M8', 'no'], ['31.5-4-M5', '31.5-4-M5', 'no'], ['50-6-M6', '50-6-M6', 'no'], ['other', 'other', 'no'], ['', '', 'ask'], ['<i>', '', 'ask'],
    ['80-6-M8<i>', '', 'ask'], ['1e9-6-M8', '', 'ask'], [{ en: '80-6-M8' }, '', 'ask'], [undefined, '', 'ask']]) {
    assert.equal(order.setArm({ own: true, model: '  My\n arm  7 ', flange: given, kg: '4.5' }), true);
    same(order.get().arm, { own: true, model: 'My arm 7', flange, kg: 4.5, basalt });
  }
  order.setArm({ own: true, model: 'x', flange: 'other', kg: null, basalt: 'ask' });
  assert.equal(order.get().arm.basalt, 'ask', 'the page knows better');
  order.setArm({ own: true, model: 'long '.repeat(500) });
  assert.ok(order.get().arm.model.length <= 120);
  order.setArm({ own: true, model: 'x' + '🤖'.repeat(80) });
  assert.ok(encodeURIComponent(order.text().line), 'an emoji cut in half would stop a link to an email');
});

test('the hole pattern chosen by hand is kept, and orders of an earlier version stay as they were', () => {
  const b = browser(), { order } = b.tab();
  order.setArm({ own: true, model: 'Acme X5', flange: '80-6-M8', kg: 5 });
  same(b.tab({ lang: 'zh-CN' }).order.get().arm, { own: true, model: 'Acme X5', flange: '80-6-M8', kg: 5, basalt: 'no' }, 'the next page reads it');
  assert.equal(order.setBase(1), false, 'and it takes no base');
  for (const [flange, basalt, en] of [['50-4-M6', 'yes', 'ISO 9409-1-50-4-M6'], ['other', 'no', 'another flange'], ['', 'ask', 'flange not entered']]) {
    const arm = { own: true, model: 'Old arm', flange, kg: 3, basalt }, base = basalt === 'no' ? null : { id: 'basalt', qty: 2, lumi: 0, lumiSet: false };
    const old = browser({ stored: { 'xl-order': JSON.stringify({ v: 1, arm, base, items: [{ ...DRIVER, qty: 2 }], want: null }) } }).tab().order;
    same(old.get().arm, arm); same(old.get().base, base); assert.equal(old.count(), 2);
    assert.equal(old.text('en').arm, `Old arm, 3 kg, ${en}`);
  }
  /* every pattern the page offers has the same words in the order and on the base page */
  const { typed } = require('../toolplace/base.js'), offered = [...read('toolplace/arms/index.html').match(/<select id="own-flange"[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]*)"/g)].map(m => m[1]);
  assert.ok(offered.filter(value => /\d/.test(value)).length > 3 && offered.includes('other') && offered.includes(''));
  for (const value of offered.filter(Boolean)) {
    order.setArm({ own: true, model: 'x', flange: value });
    assert.equal(order.get().arm.flange, value);
    if (value === 'other') { same(typed(value), {}); continue; }
    const { flange, pcd, holes, thread } = typed(value);
    assert.equal(`${pcd}-${holes}-${thread}`, value);
    for (const lang of ['en', 'zh']) assert.equal(order.text(lang).arm, `x${lang === 'en' ? ', ' : '，'}${flange[lang] || flange}`);
    for (const lang of ['en', 'zh']) assert.equal(order.flange(order.get().arm, lang), flange[lang] || flange, 'the cart reads the same words');
  }
});

test('names with quotes, slashes and signs, read again in the other language', () => {
  const b = browser(), english = b.tab(), names = ['CR7-7/0.98C', 'Gen3 7 DoF', '6" arm \\ "B"', "Han's <b>E10</b> & more", 'KR 10 R1100-2; "x"'];
  for (const model of names) {
    english.order.setArm({ ...UR5E, model });
    const chinese = b.tab({ lang: 'zh-CN' });
    assert.equal(chinese.order.get().arm.model, model);
    assert.equal(chinese.order.text().arm, `优傲 ${model}，5 kg，850 mm，ISO 9409-1-50-4-M6`);
  }
});

test('forty tools with 99 pieces each, clicked in two tabs in turn', () => {
  const b = browser(), one = b.tab({ links: [{ words: 'Cart' }] }), two = b.tab({ lang: 'zh-CN' });
  one.order.setArm(UR5E); two.order.setBase(1);
  for (let i = 0; i < 40 * 99; i++) assert.equal((i % 2 ? one : two).order.add({ slug: `tool-${i % 40}`, level: 2, status: 'planned', en: `Tool ${i % 40}`, zh: `工具 ${i % 40}` }), 'in');
  assert.equal(two.order.count(), 3960);
  assert.equal(one.badges[0].textContent, 3960);
  assert.equal(one.order.text('zh').tools.split('，').length, 40);
  for (let i = 0; i < 40; i++) (i % 2 ? one : two).order.put({ slug: `tool-${i}` }, 0);
  same([one.order.count(), one.order.stage()], [0, 3]);
});

test('get() is a copy, and what was handed over is not kept', () => {
  const { order } = ready();
  const mine = { ...DRIVER };
  order.put(mine, 1); mine.en = 'changed';
  const copy = order.get();
  copy.items.length = 0; copy.arm.model = 'changed'; copy.base = null;
  assert.equal(order.count(), 1);
  assert.equal(order.get().arm.model, 'UR5e');
  assert.equal(order.get().items[0].en, 'Screwdriver');
});

test('sent() empties the tools; clear() empties everything', () => {
  const { order, told } = ready();
  order.add(DRIVER); order.add(TURNER);
  order.sent();
  same(order.get(), { ...EMPTY, arm: UR5E, base: { id: 'basalt', qty: 1, lumi: 0, lumiSet: false } });
  order.sent();
  order.clear();
  same(order.get(), EMPTY);
  assert.deepEqual(told, ['items', 'items', 'sent', 'arm']);
});

test('whatever stands in storage, the page works', () => {
  const deep = '['.repeat(20000) + ']'.repeat(20000);
  const nothing = ['', ' ', 'null', 'true', '0', '"text"', '[]', '{}', '{"v":1}', '{"v":2,"arm":{"id":"a","model":"A"}}', '{"v":"1","arm":{"id":"a","model":"A"}}', '{"arm":{"id":"a","model":"A"}}', '{"v":1,', 'undefined', 'NaN',
    '<script>alert(1)</script>', 'screwdriver,brush', deep, '\u0000', '{"v":1,"arm":5,"base":7,"items":"x","want":[]}', '{"v":1,"arm":[],"base":[],"items":{"length":3},"want":true}',
    '{"v":1,"arm":{"id":"universal-robots-ur5e"},"base":{"id":"basalt","qty":1},"items":[null,1,"a",[],{},{"slug":5}]}',
    '{"v":1,"arm":{"own":{"name":"old shape"}},"items":[]}', '{"v":1,"__proto__":{"arm":{"id":"a","model":"A"}},"constructor":1}', '{"v":1,"want":{"slug":"brush","qty":0}}'];
  for (const text of nothing) {
    const { order } = browser({ stored: { 'xl-order': text } }).tab();
    same(order.get(), EMPTY, text.slice(0, 80));
    same(order.text(), { arm: '', base: '', tools: '', line: '' });
    assert.equal(order.put(DRIVER, 1), 'arm');
    order.setArm(UR5E);
    same(order.setBase(1).map(tool => tool.slug), ['screwdriver'], 'and the order goes on from here');
  }
});

test('what is right in a damaged order is kept, what is wrong is mended', () => {
  const stored = { v: 1, arm: { ...UR5E, extra: { a: 1 }, basalt: 'perhaps', kg: '5' }, base: { id: 'basalt', qty: 700, lumi: -3, lumiSet: 'yes' },
    items: [{ ...TURNER, qty: 2 }, { ...TURNER, qty: 9 }, { slug: 'brush', qty: 'x' }, { ...DRIVER, qty: 0 }, { ...IRON, qty: 1, level: 9, status: 'sold out', en: 5 }], want: DRIVER };
  const { order } = browser({ stored: { 'xl-order': JSON.stringify(stored) } }).tab();
  same(order.get(), { v: 1, arm: { ...UR5E, basalt: 'ask' }, base: { id: 'basalt', qty: 99, lumi: 1, lumiSet: false },
    items: [{ ...TURNER, qty: 2 }, { slug: 'brush', qty: 1, level: 2, status: 'planned', en: 'brush', zh: 'brush' }, { ...IRON, qty: 1, status: 'planned', en: '熨斗' }], want: [] });
  for (const [arm, base] of [[UR20, { id: 'basalt', qty: 1 }], [null, { id: 'basalt', qty: 1 }], [UR5E, { id: 'granite', qty: 1 }], [UR5E, { id: 'basalt', qty: 0 }]]) {
    const page = browser({ stored: { 'xl-order': JSON.stringify({ v: 1, arm, base, items: [{ ...DRIVER, qty: 1 }] }) } }).tab();
    assert.equal(page.order.get().base, null, 'no base without an arm that takes it');
    assert.equal(page.order.count(), 1);
  }
});

test('ten thousand random orders in storage: nothing throws, and reading is stable', () => {
  let seed = 7;
  const next = most => (seed = (seed * 48271) % 2147483647) % most;
  const odd = () => [null, true, -1, 0, 1, 2.5, 1e300, '', '3', 'yes', 'no', 'basalt', 'brush', '<b>x</b>', '\ud800', [], {}, UR5E, UR20, DRIVER, TURNER, { own: true, model: 'x' }][next(22)];
  const thing = keys => Object.fromEntries(keys.filter(() => next(4)).map(key => [key, next(3) ? odd() : key === 'qty' ? 2 : key]));
  const data = {}, b = browser({ stored: data }), { order } = b.tab();
  for (let i = 0; i < 10000; i++) {
    const value = { v: next(9) ? 1 : odd(), arm: next(2) ? odd() : thing(['id', 'model', 'maker', 'basalt', 'own', 'kg', 'flange']), base: next(2) ? { id: 'basalt', qty: odd(), lumi: odd(), lumiSet: odd() } : odd(),
      items: next(5) ? [odd(), thing(['slug', 'qty', 'level', 'en', 'zh']), { slug: 'a-' + next(3), qty: odd() }] : odd(), want: odd() };
    b.data.set('xl-order', JSON.stringify(value));
    const state = plain(order.get());
    assert.ok(!state.base || (state.arm && state.arm.basalt !== 'no' && state.base.qty >= 1 && state.base.qty <= 99 && !state.want.length));
    assert.ok(Array.isArray(state.want) && state.want.every(tool => tool.slug && tool.qty >= 1));
    assert.ok(state.items.every(item => item.slug && item.qty >= 1 && item.qty <= 99 && item.en && item.zh));
    assert.ok(order.stage() >= 1 && typeof order.text('zh').line === 'string');
    b.data.set('xl-order', JSON.stringify(state));
    same(order.get(), state);
  }
});

test('storage refused: the order holds within the page', () => {
  for (const refuse of ['all', 'missing', 'read', 'write']) {
    const b = browser({ refuse }), { order, told } = b.tab();
    same(order.get(), EMPTY);
    order.put(DRIVER, 1); order.setArm(UR5E); order.setBase(2); order.add(TURNER);
    assert.equal(order.count(), 2, refuse);
    assert.equal(order.stage(), 4);
    assert.deepEqual(told, ['items', 'arm', 'base', 'items']);
    assert.equal(order.kept(), false, 'the page can say so');
    order.sent(); order.clear();
    same(order.get(), EMPTY);
    assert.equal(b.data.size, 0);
  }
});

test('full storage: the change counts and not the older order that is still stored', () => {
  const old = JSON.stringify({ v: 1, arm: FR5, base: null, items: [], want: null });
  const { order } = browser({ refuse: 'write', stored: { 'xl-order': old } }).tab();
  assert.equal(order.get().arm.model, 'FR5');
  order.setArm(UR5E);
  assert.equal(order.get().arm.model, 'UR5e');
  assert.equal(order.kept(), false);
});

test('almost full storage: the old order makes room for the new one; if that is not enough, no old order comes back', () => {
  const old = JSON.stringify({ v: 1, arm: FR5, base: null, items: [], want: [] }), most = 'xl-order'.length + old.length;
  const tight = browser({ room: most + 40, stored: { 'xl-order': old } }), one = tight.tab().order;
  one.setArm(UR5E);
  assert.equal(one.kept(), true);
  assert.equal(tight.tab().order.get().arm.model, 'UR5e', 'the next page knows it');
  const full = browser({ room: most, stored: { 'xl-order': old } }), two = full.tab().order;
  two.setArm(FR5); two.put(DRIVER, 1);
  assert.equal(two.get().want.length, 1);
  assert.equal(two.kept(), false);
  same(full.tab().order.get(), EMPTY);
});

test('two tabs share one order and neither overwrites the other', () => {
  const b = browser(), one = b.tab({ links: [{ words: 'Cart' }] }), two = b.tab({ lang: 'zh-CN', links: [{ words: '购物车' }] });
  one.order.setArm(UR5E); one.order.setBase(1);
  assert.deepEqual([one.told, two.told], [['arm', 'base'], ['other tab', 'other tab']]);
  one.order.add(DRIVER); two.order.add(IRON); one.order.add(DRIVER);
  assert.equal(one.order.count(), 3);
  assert.equal(two.order.count(), 3);
  assert.equal(one.badges[0].textContent, 3);
  assert.equal(two.badges[0].textContent, 3);
  two.order.setArm(UR20);
  assert.equal(one.order.add(DRIVER), 'none', 'the other tab took another arm');
  one.told.length = 0;
  one.fire('storage', { key: 'something-else' });
  assert.deepEqual(one.told, []);
  b.clear();
  assert.deepEqual(one.told, ['other tab']);
  assert.equal(one.order.stage(), 1);
  assert.equal(one.badges[0].hidden, true);
});

test('a listener that changes the order again does not run forever', () => {
  const { order, window, told } = ready();
  window.addEventListener('xl-order', () => { if (order.get().arm) order.setArm(FR5); order.setBase(2); });
  order.add(DRIVER);
  assert.ok(told.length < 8);
  assert.equal(order.get().base.qty, 2);
});

test('back from the history, and a page prepared in advance', () => {
  const b = browser(), page = b.tab({ links: [{ words: 'Cart' }] });
  b.data.set('xl-order', JSON.stringify({ v: 1, arm: UR5E, base: { id: 'basalt', qty: 1 }, items: [{ ...DRIVER, qty: 4 }] }));
  page.fire('pageshow', { persisted: false });
  assert.equal(page.badges[0].textContent, 4);
  assert.deepEqual(page.told, []);
  page.fire('pageshow', { persisted: true });
  assert.deepEqual(page.told, ['back']);
  page.document.dispatchEvent(new Event('prerenderingchange'));
  assert.deepEqual(page.told, ['back', 'back']);
});

test('a page prepared in advance says nothing about another tab, and shows the order when it opens', () => {
  const b = browser(), one = b.tab({ links: [{ words: 'Cart' }] }), ahead = b.tab({ links: [{ words: 'Cart' }] });
  ahead.document.prerendering = true;
  one.order.setArm(UR5E); one.order.setBase(1); one.order.add(DRIVER);
  assert.deepEqual(ahead.told, []);
  ahead.document.prerendering = false;
  ahead.document.dispatchEvent(new Event('prerenderingchange'));
  assert.deepEqual(ahead.told, ['back']);
  assert.equal(ahead.badges[0].textContent, 1);
  assert.equal(ahead.order.get().arm.model, 'UR5e');
});

test('one base for each wrist, also when the arm changes later; a number that the visitor has set stays', () => {
  const PAIR = { ...UR5E, id: 'a-robot-with-two-arms', model: 'Two', kind: 'dual' }, { order } = ready(), bases = arm => { order.setArm(arm); return order.get().base.qty; };
  assert.deepEqual([bases(PAIR), bases(UR5E), bases(FR5), bases(PAIR)], [2, 1, 1, 2]);
  order.setBase(1);
  assert.deepEqual([bases(UR5E), bases(FR5)], [1, 1], 'one base for a robot with two arms was the choice of the visitor');
  order.setBase(3);
  assert.deepEqual([bases(PAIR), bases(UR5E)], [3, 3]);
});

test('the names of the earlier version are gone, from storage and from the page', () => {
  const b = browser({ stored: { 'xl-request': 'screwdriver,brush', 'xl-arm': '{"name":"UR5e"}', other: 'stays' } }), { window } = b.tab();
  assert.deepEqual([...b.data.keys()], ['other']);
  assert.equal(window.XLRequest, undefined);
  assert.equal(window.XLArm, undefined);
});

test('the count on every page, in words for a screen reader', () => {
  for (const [lang, cart, one, menu, three, none] of [['en', 'Cart', 'Cart, 1 tool', 'Menu, 3 tools in the cart', 'Cart, 3 tools', 'Cart, no tools'], ['zh-CN', '购物车', '购物车，1 把工具', '菜单，购物车里有 3 把工具', '购物车，3 把工具', '购物车，没有工具']]) {
    const { order, badges } = ready({}, { lang, links: [{ words: cart }, { words: '', }, { words: 'Menu', menu: true }, { words: 'Close', menu: true, open: true }, { link: false }, { words: cart, shop: true }] });
    const said = () => badges.map(b => b.holder && b.holder.getAttribute('aria-label'));
    assert.ok(badges.every(b => b.hidden));
    const quiet = [null, cart, null, null, null, none];          // a link that is only a picture keeps its name at 0, and the cart of the shop says that it is empty
    assert.deepEqual(said(), quiet);
    order.add(DRIVER);
    assert.equal(said()[0], one);
    order.put(DRIVER, 3);
    assert.ok(badges.every(b => !b.hidden && b.textContent === 3));
    assert.deepEqual(said(), [three, three, menu, null, null, three], 'an icon without words is the cart; the open menu says Close');
    assert.equal(badges[3].holder.dataset.said, menu);
    order.put(DRIVER, 0);
    assert.deepEqual(said(), quiet);
    assert.ok(badges.every(b => b.hidden));
  }
});

test('the order in plain words, in both languages', () => {
  const { order } = ready();
  order.put(DRIVER, 2); order.add(TURNER);
  same(order.text('en'), { arm: 'Universal Robots UR5e, 5 kg, 850 mm, ISO 9409-1-50-4-M6', base: 'Basalt × 1, Lumi × 1', tools: 'Screwdriver × 2, Spatula × 1',
    line: 'Universal Robots UR5e, 5 kg, 850 mm, ISO 9409-1-50-4-M6; Basalt × 1, Lumi × 1; Screwdriver × 2, Spatula × 1' });
  same(order.text('zh-CN'), { arm: '优傲 UR5e，5 kg，850 mm，ISO 9409-1-50-4-M6', base: 'Basalt × 1，Lumi × 1', tools: '电动螺丝刀 × 2，锅铲 × 1',
    line: '优傲 UR5e，5 kg，850 mm，ISO 9409-1-50-4-M6；Basalt × 1，Lumi × 1；电动螺丝刀 × 2，锅铲 × 1' });
  same(order.text('zh'), plain(order.text('zh-CN')));
  same(order.text(), plain(order.text('en')), 'without a language it is that of the page');
  same(ready({}, { lang: 'zh-CN' }).order.text().arm, '优傲 UR5e，5 kg，850 mm，ISO 9409-1-50-4-M6');
  order.setArm(FR5);
  assert.equal(order.text('en').arm, 'FAIRINO FR5, 5 kg, 922 mm, no data for the flange');
  assert.equal(order.text('zh').arm, '法奥 FR5，5 kg，922 mm，法兰未查到');
  order.setArm({ ...UR5E, zh: null, kg: null, flange: { en: '6 × M3 on a 27 mm circle', zh: '27 mm 圆周上 6 × M3' } });
  assert.equal(order.text('en').arm, 'Universal Robots UR5e, 850 mm, 6 × M3 on a 27 mm circle');
  assert.equal(order.text('zh').arm, 'Universal Robots UR5e，850 mm，27 mm 圆周上 6 × M3');
  for (const [flange, en, zh] of [['50-4-M6', 'ISO 9409-1-50-4-M6', 'ISO 9409-1-50-4-M6'], ['80-6-M8', '6 × M8 on an 80 mm circle', '80 mm 圆周上 6 × M8'], ['50-7-M6', '7 × M6 on a 50 mm circle', '50 mm 圆周上 7 × M6'],
    ['31.5-4-M5', '4 × M5 on a 31.5 mm circle', '31.5 mm 圆周上 4 × M5'], ['other', 'another flange', '其他法兰'], ['', 'flange not entered', '法兰未填写']]) {
    order.setArm({ own: true, model: 'Old arm', flange, kg: 3 });
    assert.equal(order.text('en').arm, `Old arm, 3 kg, ${en}`);
    assert.equal(order.text('zh').arm, `Old arm，3 kg，${zh}`);
  }
});

/* ==================== what the pages of the shop do with the order ==================== */

// Rules that were broken once and that no test of the store can see. They are read in the files; a browser shows the rest.
test('the shop: messages, focus, touch, print, and what is asked before a list is empty', () => {
  const css = read('toolplace/toolplace.css'), js = read('toolplace/toolplace.js'), core = read('scripts/toolplace/core.py'), own = read('toolplace/order.js'), orderCss = read('toolplace/order.css');
  const has = (text, part, why) => assert.ok(text.includes(part), `${why}: ${part}`);
  has(css, 'dialog.tpsheet .toast { top: 16px; bottom: auto; }', 'a message over the open cart is a line, not a column');
  has(css, 'html:has(.tpbar :focus) { scroll-padding-top: 0; }', 'typing in the search field of the bar, or Tab through it, does not move the page');
  assert.match(own, /rootMargin: '\d{5,}px 0px -72px 0px'/, 'the bar of the order page also sees a jump over the email field');
  assert.match(css, /html:has\(> \.has-cartbar\) \{ scroll-padding-bottom: \d+px; \}/, 'the focus is not behind the bar at the lower edge');
  assert.match(css, /@media print \{[\s\S]*?print-color-adjust: exact/, 'the marks of the status are printed');
  assert.match(orderCss, /\.cart--order \.ti__rm \{[^}]*position: relative; z-index: \d/, 'Remove on the order page takes the click of the mouse');
  assert.equal((js + core).match(/<output data-qty(?! aria-live="off")/g), null, 'a number does not speak beside the message');
  assert.doesNotMatch(js + core, /o\.want\s*(?:\?|\|\|(?!\[\]))|if \(o\.want\)/, 'an empty list is true: ask for its length');
  has(js, "|| buy.closest('.cartbar')) return;", 'the bar of a tool page writes its own buying control, or the focus is lost');
  has(js, "n >= 99 || !!(o.arm && o.arm.basalt === 'no')", 'nothing is added while the arm has no base');
  assert.match(js, /new IntersectionObserver\([\s\S]{0,200}?\.observe\(ownBuy\.parentNode\)/, 'the bar of a tool page is away while the button of the page is in view');
  assert.ok(read('toolplace/arms.js').includes(`h.replace(/data-choose(="")?>[^<]*</, 'data-choose aria-current="true">' + T.picked + '<')`), 'the chosen arm says so on the page of its maker as well, where the rows are read from the page');
  has(js, "bar.addEventListener('focusout', () => window.requestAnimationFrame(() => { if (body.classList.contains('has-cartbar')) dock(); }));", 'the bar that stayed for the keyboard goes when the keyboard leaves it');
  assert.equal(js.split(':focus-visible').length, 2, ':focus-visible stands in one place');
  has(js, "try { return at.matches(':focus-visible'); } catch (e)", 'a browser that does not know :focus-visible still draws the cart');
  for (const rule of css.match(/^[^{}\n]*\.qty button:hover[^{}]*\{/gm)) assert.ok(rule.includes(':not(:disabled)') || rule.startsWith('.qty '), `a grey plus does not light up under the pointer: ${rule}`);
  const library = read('toolplace/arms.js');
  assert.match(library, /function print\(\) \{\s*paper = true;/, 'printing: the prepared table stays in the page');
  has(library, "window.addEventListener('afterprint', printed);", 'after printing');
  assert.match(library, /function printed\(\) \{[\s\S]*?paper = false;[\s\S]*?draw\(\);[\s\S]*?window\.scrollTo\(0, was\.y\);[\s\S]*?focus\(\{ preventScroll: true \}\);\n  \}/, 'after printing the list stands where it stood, and so does the focus');
  assert.match(library, /function print\(\) \{[\s\S]*?if \(!stood\) stood = \{ y: window\.scrollY,[\s\S]*?W\.style\.height = W\.style\.minHeight = '';[\s\S]*?\n  \}/, 'before printing the place is kept, and the room held for the list is given up');
  assert.match(library, /function printed\(\) \{[\s\S]*?append\([^\n]*free\(\); \}\n    window\.scrollTo\(0, was\.y\);\n    place\(true\);\n    if \(view === 'cards'\) \{ settle\(was\); requestAnimationFrame\(function \(\) \{ requestAnimationFrame\(function \(\) \{ settle\(was\); [\s\S]*?\n  \}/, 'after printing all cards and the rows of the window are there before the focus goes back, and the same card stands at the same height');
  assert.match(read('toolplace/arms.css'), /@media print \{[\s\S]*?\.armlist td > div \{ display: block; margin-inline: 0; padding: 0;/, 'on paper 0.02 and 50 mm do not run into 0.0250 mm');
  assert.match(library, /function turned\(\) \{\s*if \(view === 'table' \|\| paper\) return;(?:(?!draw\(|rows\()[\s\S])*?\n  \}/, 'a phone that is turned: the drawings alone are exchanged');
  has(library, "if (narrow.addEventListener) narrow.addEventListener('change', turned);", 'Safari before 14 has no such event and still shows the library');
  /* one missing guard and everything behind it in that file does not run: the choice of the base stood still in Safari 13 */
  for (const file of ['toolplace/toolplace.js', 'toolplace/base.js', 'toolplace/arms.js', 'network.js', 'products/fold.js', 'site.js']) {
    const text = read(file), named = [...text.matchAll(/(\w+) = (?:window\.)?matchMedia\(/g)].map((m) => m[1]).concat('query');
    for (const m of text.matchAll(/(\w+)\.addEventListener\(["']change["']/g)) if (named.includes(m[1])) assert.ok(text.slice(0, m.index).endsWith(`if (${m[1]}.addEventListener) `) || /typeof \w+\.addEventListener === ["']function["']\)? \{\s*$/.test(text.slice(0, m.index)), `${file}: ${m[1]} is asked for its event before it is used`);
  }
  has(js, "window.requestAnimationFrame(() => { if (body.classList.contains('has-cartbar')) dock(); });\n    if (toast &&", 'when the cart is closed the bar is asked again');
  has(css, '.toast.is-heard { clip-path: inset(50%);', 'what the cart beside the tools shows is read out and not drawn over the tools');
  has(own, "'[data-language-link]'", 'the email address is kept over a change of language');
  assert.doesNotMatch(own, /addEventListener\('pageshow', unmark\)/, 'on the way back from the verification page the order stays sent');
  assert.doesNotMatch(core, /inputmode="decimal" autocomplete="off"/, 'the browser puts a figure back when the visitor returns');
  assert.doesNotMatch(core, /[^ ]<small>\{t\.say\("optional"\)\}/, 'a label and the word behind it are read as two words');
  assert.match(core, /class="visually-hidden">\{t\(f" “/, 'a buying button names its tool');
  assert.doesNotMatch(js, /patternWords|9409/, 'the words of a hole pattern stand in site.js alone');
});

// The data say "plate" (list.json: p). Every page has to know the word, or a visitor reads "not supported" or misses the plate in the cart.
test('the adapter plate stands where a visitor looks for it', () => {
  const has = (file, part) => assert.ok(read(file).includes(part), `${file}: ${part}`);
  has('toolplace/toolplace.js', "const plate = arm.basalt === 'plate';");
  has('toolplace/toolplace.js', '<span class="ti__x">× ${o.base.qty}</span>');
  has('toolplace/toolplace.js', "if (plate || lumi > 0 || o.items.some((item) => item.status !== 'available')) notes.unshift(t('o_note'));");
  has('toolplace/base.js', "['arm', plate && 'plate', 'base', 'lumi', 'next']");
  has('toolplace/base.js', "$('[data-need-plate]').hidden = !plate;");
  has('toolplace/tool.js', "a.basalt === 'plate' ? words.load_plate : words.load");
  has('toolplace/shop.js', "p: ['half', W.plate]");
  has('home.js', "p: ['half', 'data-plate']");
  for (const file of ['toolplace/arms.js', 'integration/integration.js']) has(file, "{ y: 'yes', p: 'plate', n: 'no' }");
  has('toolplace/arms.js', "a.b === 'p' ? T.plate : T.ask");
  has('index.html', 'data-plate="Adapter plate first"');
  has('zh-cn/index.html', 'data-plate="先装转接板"');
  /* the rows, marks and sentences a visitor would miss when one of them goes */
  has('toolplace/toolplace.js', "if (plate) rows += row('ti--base ti--plate'");
  has('toolplace/toolplace.js', 'esc(unbroken(arm.model))');
  has('toolplace/tool.js', 'TP.unbroken(name)');
  has('toolplace/base.js', "$('[data-is]').textContent = plate ? W.on_plate : W.on_flange;");
  has('toolplace/base.js', "TP.esc(plate ? W.plate_fit : say('supports', ");
  has('toolplace/base.js', "$('.bmeans').hidden = plate;");
  has('toolplace/shop.js', 'hits = plate ? [] : search(S.q);');
  has('toolplace/shop.js', 'plate ? `${W.is_plate}<br><a class="tlink" href="${D.home}arms/?base=plate">${W.see_plate}</a>`');
  has('integration/integration.js', "if (a && (a.basalt === 'yes' || plate)) {");
  has('integration/integration.js', "rig.classList.toggle('has-plate', plate);");
  has('integration/integration.js', "plate: say('adapter plate first', '先装转接板')");
  /* B601-DM stays in one piece, and a longer part such as "(high-power" may still break */
  const unbroken = new Function('name', 'return ' + read('toolplace/toolplace.js').match(/const unbroken = \(name\) => (.+);/)[1]);
  assert.equal(unbroken('reBot Arm B601-DM'), 'reBot Arm B601\u2011DM');
  assert.equal(unbroken('Alicia-D (high-power version)'), 'Alicia\u2011D (high-power version)');
  /* the search field of the shop: the plate is no tool, and "plate" alone still finds the tools that have one */
  const plate = new RegExp(read('toolplace/shop.js').match(/const plate = \/(.+)\/i\.test\(S\.q\);/)[1], 'i');
  for (const text of ['转接板', 'B601 转接板', '转接', '法兰转接盘', 'adapter plate', 'Adaptor Plate', 'B601 plate', 'flange adapter', 'adapter-plate', 'adapter  plate', 'B601-plate', 'B601-DM plate', 'B601 adapter', 'plate for B601', '转接 板']) assert.ok(plate.test(text), text);
  for (const text of ['', 'plate', 'adapter', '电磁铁', '法兰', 'B601', 'hot plate']) assert.ok(!plate.test(text), text);
});

// The one-line functions of toolplace.js that decide what is hidden, run with stand-ins for the page.
test('the bar at the lower edge and the message beside the cart: when they are there and when not', () => {
  const js = read('toolplace/toolplace.js');
  const run = (name, world) => { const line = new RegExp(`\\n  const ${name} = (\\(\\) => .*?);(?: {2,}/\\*.*)?\\n`).exec(js); assert.ok(line, name); return vm.runInNewContext(`(${line[1]})()`, world); };
  const dock = (keyboard, cart, seen) => { const world = { bar: { hidden: !seen }, keyIn: () => keyboard, $: () => (cart ? {} : null), ownSeen: seen }; run('dock', world); return world.bar.hidden; };
  same([dock(false, false, true), dock(false, false, false)], [true, false], 'away while the button of the page is in view, there when it is not');
  same([dock(true, false, true), dock(false, true, true)], [false, false], 'it stays while the keyboard is in it, and under its own open cart');
  run('dock', { bar: null, keyIn() { throw new Error('asked without a bar'); }, $: () => null, ownSeen: true });
  const keyIn = (inside, matches) => run('keyIn', { doc: { activeElement: { matches } }, bar: { contains: () => inside } });
  same([keyIn(true, () => true), keyIn(true, () => false), keyIn(false, () => true), keyIn(true, () => { throw new SyntaxError('unknown'); })], [true, false, false, true], 'the keyboard, a finger, elsewhere, a browser of 2020');
  const beside = (top, wide = true, sheet = null, panel = true) => run('beside', { wide: { matches: wide }, panel: panel ? { closest: () => sheet, getBoundingClientRect: () => ({ top }) } : null });
  same([beside(10), beside(-10), beside(10, false), beside(10, true, {}), beside(10, true, null, false)], [true, false, false, false, false], 'the cart stands beside the tools and has not left the window with its column');
});

// A cart can be older than the shop: a tool was taken down, has another name, or can be ordered now.
test('the order page brings an old cart up to date and says what was taken out', () => {
  const source = read('toolplace/order.js').match(/const refresh = \(\) => \{[\s\S]*?\n {2}\};/)[0], fill = (text, values) => text.replace('{name}', values.name);
  const refresh = vm.runInNewContext(`(order, doc, W, zh, fill) => { ${source} refresh(); }`);
  assert.match(read('toolplace/order.js'), /\n {2}refresh\(\);/, 'the order page calls it');
  const W = { tools: { hook: ['TP-2001', 0, 'soon', 'Bag hook', '挂袋钩'] }, gone: '{name}: gone', gone_all: '{name}: all gone' };
  const tool = (slug, status) => ({ slug, level: 2, status, en: `The ${slug}`, zh: `旧${slug}` });
  for (const [lang, one, two] of [['en', '“The saw”: gone', '“The saw” and “The mill”: all gone'], ['zh-CN', '“旧saw”: gone', '“旧saw”和“旧mill”: all gone']]) {
    for (const chosen of [true, false]) {          // with arm and base the tools are in the cart, without an arm they wait for one
      const { order } = browser().tab({ lang }), line = { textContent: '', hidden: true }, run = () => refresh(order, { querySelector: () => line }, W, lang !== 'en', fill), list = () => order.get()[chosen ? 'items' : 'want'];
      if (chosen) { order.setArm(UR5E); order.setBase(1); }
      order.put(tool('hook', 'planned'), 3);
      run();
      assert.ok(line.hidden, 'nothing was taken out');
      same(list(), [{ slug: 'hook', qty: 3, level: 0, status: 'soon', en: 'Bag hook', zh: '挂袋钩' }]);
      order.put(tool('saw', 'available'), 1);
      run();
      assert.equal(line.textContent, one);
      assert.equal(line.hidden, false);
      order.put(tool('saw', 'available'), 1); order.put(tool('mill', 'available'), 2);
      run();
      assert.equal(line.textContent, two);
      assert.equal(list().map(item => item.slug).join(), 'hook');
    }
  }
  const catalogue = JSON.parse(read('scripts/toolplace/catalog.json')).tools;
  for (const file of ['toolplace/order/index.html', 'zh-cn/toolplace/order/index.html']) {
    const words = JSON.parse(read(file).match(/<script[^>]*id="order-words"[^>]*>([\s\S]*?)<\/script>/)[1]);
    for (const { slug, no, level, status, name } of catalogue) same(words.tools[slug], [no, level, status, name.en, name.zh]);
    for (const key of ['gone', 'gone_all']) assert.ok(words[key].includes('{name}'), key);
  }
});

test('the words of the shop have every place that is filled, in both languages', () => {
  for (const [file, lang] of [['toolplace/index.html', 'en'], ['zh-cn/toolplace/index.html', 'zh']]) {
    const words = JSON.parse(read(file).match(/<script[^>]*id="tp-words"[^>]*>([\s\S]*?)<\/script>/)[1]);
    for (const key of ['need_arm', 'need_base', 'waited', 'waited_line']) { assert.ok(words[key].includes('{name}'), key); assert.doesNotMatch(words[key], /[“”]/, `${key}: XLOrder.waiting() brings the quotation marks`); }
    for (const key of ['arm_changed', 'arm_changed_both', 'arm_changed_base', 'arm_changed_tools', 'arm_changed_no', 'arm_changed_no_tools']) assert.ok(words[key].includes('{arm}'), key);
    for (const key of ['arm_changed', 'arm_changed_no']) assert.doesNotMatch(words[key], /kept|保留/, `${key}: nothing is called kept that is not there`);
    assert.ok(words.storage_line.includes('{mail}'));
    assert.doesNotMatch(JSON.stringify(words), /[Nn]ot published|未公布/, lang);
  }
});

// The address is all an order leaves behind to answer to. The forms draw their own messages, so the browser does not stop a wrong one: it only says so.
test('the forms refuse an address that the browser calls wrong', () => {
  for (const [lang, empty, wrong] of [['en', /Enter your email/, /not an email address/], ['zh-CN', /请填写邮箱/, /邮箱格式不对/]]) {
    const window = {};
    vm.runInNewContext(read('toolplace/forms.js'), { window, document: { documentElement: { lang } } }, { filename: 'toolplace/forms.js' });
    // the browser is asked about what stands in the field at that moment: Chrome refuses an address with a space that nobody sees behind it
    const says = value => {
      const field = { value, get validity() { return { typeMismatch: !/^[\w.+-]+@[a-z\d-]+(\.[a-z\d-]+)*$/i.test(field.value) }; } }, text = window.XLForm.email(field).problem();
      return [text, field.value];
    };
    for (const value of ['you@example.com', ' you@example.com ', 'you@example.com\u3000', '\u00a0you@example.com\u00a0']) assert.deepEqual(says(value), ['', 'you@example.com'], JSON.stringify(value));
    for (const value of ['', ' ', '\u3000']) assert.match(says(value)[0], empty);
    for (const value of ['you@example.com,', 'you@example.com.', 'you@example..com', '<you@example.com>', 'you;me@example.com', 'you', 'you@example']) assert.match(says(value)[0], wrong, value);
    assert.equal(window.XLForm.email({ value: 'you@example.com' }).problem(), '', 'a browser without validity');
  }
});

/* ==================== the search ==================== */

const window = {};
vm.runInNewContext(read('toolplace/find.js'), { window }, { filename: 'toolplace/find.js' });
const { XLFind } = window, { sorter, amount, simple } = require('../toolplace/arms.js');
const keys = hits => hits && Array.from(hits, hit => hit.key);
const letters = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/* ---------- robot arms ---------- */
const KIND_WORDS = { cobot: 'Cobot|协作机械臂', industrial: 'Industrial robot|工业机器人', scara: 'SCARA', desktop: 'Desktop arm|桌面机械臂', dual: 'Dual-arm robot|双臂机器人', palletizer: 'Palletizer|码垛机器人', delta: 'Delta robot|并联机器人' };
// The library as the pages load it: the same file, the same order (the arms many people own first), the same words.
const armList = JSON.parse(read('toolplace/arms/list.json'));
const armRows = armList.arms.map(line => {
  const a = Object.fromEntries(armList.columns.map((name, i) => [name, line[i]])), [maker, zh] = armList.makers[a.maker], kind = armList.kinds[a.kind];
  return { key: letters(a.model), model: a.model, makers: [maker, zh, maker === 'Universal Robots' ? 'UR' : null].filter(Boolean), also: String(a.also || '').split('|').filter(Boolean), kind, kg: a.kg || 0, mm: a.mm || 0, axes: a.axes || 0,
    words: [KIND_WORDS[kind], a.series, a.kg && a.kg + ' kg', a.mm && a.mm + ' mm', a.axes && a.axes + ' axes', a.axes && a.axes + '轴'].filter(Boolean).join('|') };
});
const armIndex = XLFind.arms(armRows);
// text → the first result, or the beginning of the list, or [] for nothing
const ARM_QUERIES = [
  ['ur5e', 'UR5e'], ['UR5e', 'UR5e'], ['UR 5e', 'UR5e'], ['ur-5e', 'UR5e'], ['UR 5 e', 'UR5e'], ['ＵＲ５ｅ', 'UR5e'], ['  ur5e  ', 'UR5e'], ['ur5', 'UR5'], ['优傲ur5e', 'UR5e'], ['优傲 UR5e', 'UR5e'],
  ['universal robots ur5e', 'UR5e'], ['ur5e universal robots', 'UR5e'], ['Universal Robot UR 5e', 'UR5e'], ['universalrobots ur5e', 'UR5e'], ['universalrobotsur5e', 'UR5e'], ['universal robots 5e', 'UR5e'],
  ['my robot is a UR5e', 'UR5e'], ['I have a UR10e arm', 'UR10e'], ['我有一台优傲UR5e机械臂', 'UR5e'], ['我用的是优傲的UR20', 'UR20'], ['ur15', 'UR15'], ['ur17g', 'UR17g-1300'], ['ur17g 1300', 'UR17g-1300'],
  ['crx10', 'CRX-10iA'], ['crx-10ia', 'CRX-10iA'], ['CRX 10iA', 'CRX-10iA'], ['fanuc crx10', 'CRX-10iA'], ['fanuccrx10ia', 'CRX-10iA'], ['发那科crx5', 'CRX-5iA'], ['发那科 crx-5ia', 'CRX-5iA'],
  ['节卡zu5', 'Zu5'], ['节卡 zu 5', 'Zu5'], ['jaka zu 7', 'Zu7'], ['zu 5', 'Zu5'], ['minicobo', 'MiniCobo'], ['mini cobo', 'MiniCobo'], ['越疆cr5', 'CR5'], ['dobot cr5a', 'CR5A'], ['dobot nova5', 'Nova 5'], ['magician e6', 'Magician E6'],
  ['遨博i5', 'i5'], ['aubo i 5', 'i5'], ['i5', 'i5'], ['斗山 m0609', 'M0609'], ['doosan a0509', 'A0509'], ['艾利特 ec66', 'EC66'], ['elite cs66', 'CS66'], ['CS-66', 'CS66'], ['rizon4', 'Rizon 4'], ['非夕 rizon 4', 'Rizon 4'],
  ['fr3', 'FR3'], ['franka fr3', 'Franka Research 3'], ['franka', 'Franka Research 3'], ['franka research3', 'Franka Research 3'], ['弗兰卡', 'Franka Research 3'], ['gen3', 'Gen3 7 DoF'], ['kinova gen 3', 'Gen3 7 DoF'],
  ['lbr iisy 3', 'LBR iisy 3 R760'], ['iisy 6', 'LBR iisy 6 R1300'], ['kuka iisy6', 'LBR iisy 6 R1300'], ['库卡 r1300', 'LBR iisy 6 R1300'], ['rm65', 'RM65-B'], ['睿尔曼rm65-b', 'RM65-B'], ['xmate er3', 'ER3'], ['er3', 'ER3'],
  ['珞石 cr7', 'CR7-7/0.98C'], ['CR7-7/0.98C', 'CR7-7/0.98C'], ['tm5-900', 'TM5-900'], ['tm5 900', 'TM5-900'], ['tm5900', 'TM5-900'], ['达明 tm5s', 'TM5S'], ['lite6', 'Lite 6'], ['xarm6', 'xArm 6'], ['x arm 7', 'xArm 7'], ['ufactory 850', '850'], ['众为创造850', '850'],
  ['gofa', 'CRB 15000-5/0.95'], ['crb 15000', 'CRB 15000-5/0.95'], ['abb crb15000-5', 'CRB 15000-5/0.95'], ['gofa 0.95', 'CRB 15000-5/0.95'], ['crb15000-5/0.95', 'CRB 15000-5/0.95'], ['piper', 'PiPER'], ['松灵', 'PiPER'],
  ['<b>ur5e</b>', []], ['ur99', []], ['zu 99', []], ['节卡 zu 55', []], ['zu', 'Zu5'], ['pizza', []], ['отвёртка', []], ['ur5e pizza', []]
];
test(`robot arms: ${ARM_QUERIES.length} ways to type them`, () => {
  const wrong = [];
  for (const [text, first] of ARM_QUERIES) {
    const got = keys(armIndex.find(text));
    if (Array.isArray(first) ? !got || got.length : !got || got[0] !== letters(first)) wrong.push(`${text}: ${first} expected, got ${got && got.slice(0, 5)}`);
  }
  assert.deepEqual(wrong, []);
});

test('robot arms: lists while somebody types', () => {
  const list = text => keys(armIndex.find(text));
  assert.ok(['ur10e', 'ur12e', 'ur15'].every(m => list('ur1').includes(m)), 'ur1 offers what begins like this');
  assert.ok(!list('ur1').includes('ur5e'));
  assert.ok(!list('zu5').includes('zu7'));
  assert.ok(list('universal robots').length >= 8 && list('universal robots').every(m => m.startsWith('ur')));
  assert.deepEqual(list('优傲'), list('universal'));
  assert.deepEqual(list('u'), list('U'));
  assert.ok(list('u').includes('ur5e') && list('u').includes('xarm6'), 'one letter offers the makers that begin with it');
  const of = (field, value) => armRows.filter(a => field === 'kind' ? a.kind === value : a.makers[0] === value).map(a => a.key);
  assert.deepEqual([...list('kuk')].sort(), of('maker', 'KUKA').sort());
  for (const word of ['cobot', '协作']) { const got = new Set(list(word)); assert.deepEqual(of('kind', 'cobot').filter(key => !got.has(key)), [], `every cobot answers to ${word}`); assert.ok(!got.has('ls6b602'), 'and a SCARA does not'); }
  assert.ok(list('65').includes('rm65b') && list('65').includes('ls65'), 'a number without a maker offers all that carry it');
  assert.ok(list('5').includes('zu5') && list('5').includes('ur5e') && !list('5').includes('ur15') && !list('5').includes('ec66'), 'a number is a whole number');
  assert.equal(list('cr5')[0], 'cr5');
  assert.ok(list('cr5').includes('cr5a'));
  for (const q of ['KUKA KR 10', 'KUKA KR 100', 'KUKA KR 70', 'KUKA KR 30', 'KR 60']) assert.match(armRows.find((r) => r.key === armIndex.find(q)[0].key).model, new RegExp(`(^|\\D)${q.match(/\d+/)[0]}(\\D|$)`), `${q}: a longer number does not stand first`);
  const near35 = XLFind.arms([{ key: 35, model: 'Zu 35', makers: ['JAKA'] }, { key: 50, model: 'Zu 50', makers: ['JAKA'] }, { key: '5s', model: 'Zu 5s', makers: ['JAKA'] }, { key: 5, model: 'Zu 5', makers: ['JAKA'] }]);
  assert.deepEqual(keys(near35.find('zu 5')), [5, '5s', 50]);
  assert.deepEqual(keys(near35.find('jaka zu35')), [35]);
  const more = XLFind.arms([{ key: 'l', model: 'CRX-10iA/L', makers: ['FANUC', '发那科'] }, { key: 'short', model: 'CRX-10iA', makers: ['FANUC', '发那科'] }, { key: 'iiwa', model: 'LBR iiwa 7 R800', makers: ['KUKA', '库卡'] },
    { key: 'iiwa14', model: 'LBR iiwa 14 R820', makers: ['KUKA', '库卡'] }, { key: 'fr5', model: 'FR5', makers: ['FAIRINO', '法奥'] }, { key: 'hc', model: 'SR6-600', makers: ['Inovance', '汇川'], words: 'scara' }, { key: 'enlight', model: 'Enlight L', makers: ['Flexiv', '非夕'], also: ['初昕 L', '初昕'] }]);
  for (const [text, all] of [['crx10', ['short', 'l']], ['crx-10ia/l', ['l']], ['crx 10 l', ['l']], ['crx10ial', ['l']], ['lbr iiwa 7', ['iiwa']], ['iiwa7', ['iiwa']], ['r800', ['iiwa']], ['法奥 fr5', ['fr5']], ['法奥fr5', ['fr5']], ['汇川', ['hc']], ['汇川机器人', ['hc']], ['scara', ['hc']], ['初昕', ['enlight']], ['初昕L', ['enlight']], ['iiwa', ['iiwa', 'iiwa14']], ['enlight l', ['enlight']], ['sr6 6', ['hc']]]) assert.deepEqual(keys(more.find(text)), all, text);
});

test('robot arms: makers, kinds and series', () => {
  const row = (key, model, maker, zh, words, also) => ({ key, model, makers: [maker, zh].filter(Boolean), words, also });
  const cobot = 'Cobot|协作机械臂', scara = 'SCARA|SCARA', delta = 'Delta robot|并联机器人', industrial = 'Industrial robot|工业机器人';
  const index = XLFind.arms([row('d5', 'D5-650', 'Codian Robotics', '', delta, ['ABB D5']), row('mycobot', 'myCobot 280', 'Elephant Robotics', '大象机器人', 'Desktop arm|桌面机械臂'), row('scara4', 'sCara4-600', 'autonox', '', scara), row('rs007n', 'RS007N', 'Kawasaki', '川崎', industrial),
    row('rs020n', 'RS020N', 'Kawasaki', '川崎', industrial), row('irb120', 'IRB 120-3/0.6', 'ABB', '', industrial), row('irb910', 'IRB 910SC-3/0.45', 'ABB', '', scara), row('gofa', 'CRB 15000-5/0.95', 'ABB', '', cobot + '|GoFa'), row('drs', 'DRS40L3', 'Delta', '台达', scara),
    row('fr5', 'FR5', 'FAIRINO', '法奥', cobot), row('crx', 'CRX-10iA', 'FANUC', '发那科', cobot + '|6 axes|六轴|10 kg'), row('m20', 'M-20iA', 'FANUC', '发那科', industrial), row('gcr5', 'GCR5-910', 'DUCO', '新松多可', cobot), row('sa7', 'SA7A', 'SIASUN', '新松', scara)]);
  for (const [text, all] of [['abb', ['irb120', 'irb910', 'gofa', 'd5']], ['cobot', ['gofa', 'fr5', 'crx', 'gcr5', 'mycobot']], ['scara', ['scara4', 'irb910', 'drs', 'sa7']], ['delta', ['drs', 'd5']], ['delta robot', ['d5', 'drs']], ['Delta robots', ['d5', 'drs']], ['delta机器人', ['d5', 'drs']], ['parallel robot', ['d5']], ['spider robot', ['d5']], ['蜘蛛手', ['d5']], ['fanuc cobot', ['crx']], ['发那科协作机器人', ['crx']], ['abb scara', ['irb910']], ['协作臂', ['gofa', 'fr5', 'crx', 'gcr5']],
    ['gofa', ['gofa']], ['新松', ['sa7', 'gcr5']], ['新松多可gcr5', ['gcr5']], ['川崎', ['rs007n', 'rs020n']], ['rs20n', ['rs020n']], ['rs7n', ['rs007n']], ['kawasaki rs07', ['rs007n']], ['rs02', ['rs020n']], ['crx10 price', ['crx']], ['fr5说明书', ['fr5']], ['法兰 fr5', ['fr5']],
    ['法奥意威', ['fr5']], ['二手 fr5', ['fr5']], ['法奥直升机', ['fr5']], ['直升机', []], ['六轴', ['crx']], ['10kg', ['crx']], ['cobot 10kg', ['crx']], ['6 axes', ['crx']]]) assert.deepEqual(keys(index.find(text)), all, text);
});

// "Delta" is a company and a kind of robot. Whoever writes "robot" behind it, or "parallel", means the kind.
test('robot arms: a delta robot is not an arm of the company Delta', () => {
  const kind = armRows.filter(a => a.kind === 'delta').map(a => a.key).sort(), company = armRows.filter(a => a.makers[0] === 'Delta').map(a => a.key);
  assert.ok(kind.length > 100 && company.length > 10);
  for (const text of ['delta robot', 'delta机器人']) {
    const found = keys(armIndex.find(text));
    assert.deepEqual(found.slice(0, kind.length).sort(), kind, `${text}: the kind comes first`);
    assert.deepEqual(company.filter(key => !found.includes(key)), [], `${text}: the arms of the company follow`);
  }
  for (const text of ['parallel robot', 'parallel', '并联机器人']) assert.deepEqual([...keys(armIndex.find(text))].sort(), kind, `${text}: the kind alone`);
  assert.ok(company.includes(keys(armIndex.find('delta'))[0]), 'the name alone: the company first');
  assert.deepEqual([...keys(armIndex.find('台达'))].sort(), [...company].sort());
});

// An arm described and not named. Every arm of that kind with these figures is found, whatever the names of a few say ("Lexium Cobot 5 kg").
const is = (kind, figures) => a => (!kind || a.kind === kind) && Object.entries(figures || {}).every(([key, value]) => a[key] === value);
const by = (maker, kind, figures) => a => a.makers.includes(maker) && is(kind, figures)(a);
const FIVE = is('cobot', { kg: 5 }), TEN = is('scara', { kg: 10 }), SIX = is('cobot', { axes: 6 }), THREE = is('delta', { kg: 3 });
const DESCRIBED = [
  [FIVE, 'cobot 5 kg|cobot 5kg|5kg cobot|5 kg cobots|Cobot, 5 KG|５ｋｇ cobot|cobot 5.0 kg|collaborative robot 5kg|payload 5 kg cobot|cobot payload 5|cobot with 5 kg payload|cobto 5kg|协作 5kg|协作5kg|协作 5 公斤|协作机器人 5公斤|5公斤协作机械臂|5千克协作|负载5kg的协作机器人|负载 5 协作|我要一台5公斤的协作机器人'],
  [TEN, 'scara 10kg|scara 10 kg|10kg scara robot|SCARA 10公斤|水平多关节 10kg'], [THREE, 'delta 3 kg|3kg delta robot|parallel robot 3kg|spider robot 3 kg|并联 3kg|并联机器人3公斤|蜘蛛手 3kg'],
  [SIX, '6 axis cobot|6-axis cobot|six axis cobot|cobot 6 dof|cobot 6 axes|六轴协作机器人|6轴协作|6轴 协作|协作 6自由度'], [is('cobot', { axes: 7 }), '7 axis cobot|7-dof cobot|seven axis cobot|七轴协作机械臂|7轴 协作'],
  [is('palletizer', { kg: 100 }), 'palletizer 100 kg|palletizing robot 100kg|码垛 100kg|码垛机器人 100公斤'], [is('industrial', { kg: 20, axes: 6 }), 'industrial robot 20kg 6 axis|工业机器人 20kg 六轴'], [is('desktop', { kg: 1 }), 'desktop arm 1kg|桌面机械臂 1公斤'],
  [is('', { kg: 5 }), '5kg|5 kg|robot arm 5 kg|payload 5 kg|5公斤|能抓5公斤的机械臂|负载 5kg'], [is('', { kg: 2.5 }), '2.5 kg|2,5kg|2.5公斤'], [is('', { kg: 5, mm: 850 }), '5 kg 850 mm|850mm 5kg|负载5kg 臂展850mm'], [is('cobot', { mm: 900 }), 'cobot 900mm|reach 900 mm cobot|cobot 90 cm|cobot 0.9 m|协作 臂展900|臂展 900mm 协作'],
  [by('FANUC', 'cobot', { kg: 10 }), 'fanuc cobot 10 kg|10kg fanuc cobot|发那科 10kg 协作|发那科协作机器人10公斤'], [by('KUKA', '', { kg: 6 }), 'kuka 6 kg|库卡 6公斤'], [by('ABB', 'scara', { kg: 6 }), 'abb scara 6kg'], [by('JAKA', '', { kg: 5 }), 'jaka 5kg|节卡 5kg']
];
test(`robot arms: ${DESCRIBED.reduce((sum, [, texts]) => sum + texts.split('|').length, 0)} descriptions with a payload, a reach or a number of axes`, () => {
  for (const [fits, texts] of DESCRIBED) {
    const all = [...new Set(armRows.filter(fits).map(a => a.key))];
    assert.ok(all.length, texts);
    for (const text of texts.split('|')) {
      let hits = keys(armIndex.find(text));
      if (hits && !hits.length) hits = keys(armIndex.find(armIndex.near(text)));
      const got = new Set(hits);
      assert.deepEqual(all.filter(key => !got.has(key)), [], `${text}: these are missing`);
      /* besides them only arms whose maker or model carries the word (Delta Electronics, myCobot), and none with another figure */
      const more = armRows.filter(a => got.has(a.key) && !all.includes(a.key) && !/cobot|delta/i.test(a.makers[0] + a.model));
      assert.deepEqual(more.map(a => a.key), [], `${text}: these do not belong`);
    }
  }
  /* a name with a figure in it is still a name, and one arm named with its payload is found alone */
  for (const [text, first] of [['lexium cobot 5 kg', 'Lexium Cobot LXMRL05'], ['rebel 6 dof', 'ReBeL 6 DOF'], ['wam 7-dof', 'WAM 7-DOF'], ['gen3 7 axis', 'Gen3 7 DoF'], ['delta rl3-600-3kg', 'DELTA RL3-600-3kg'], ['ses-pro 550 mm 6dof', 'SES-PRO 550 mm 6DoF'], ['hornet 565 4-axis', 'Hornet 565 4-axis'], ['iiwa 14 kg', 'LBR iiwa 14 R820'], ['ur5e 5kg', 'UR5e'], ['UR5e 6轴', 'UR5e']])
    assert.deepEqual(keys(armIndex.find(text)), [letters(first)], text);
  for (const text of ['cobot 5.3 kg', 'ur5e 3kg']) assert.deepEqual(keys(armIndex.find(text)), [], `${text}: another figure is another arm`);
});

test('robot arms: the arms many people own come first by name, also with a payload or the number of axes', () => {
  for (const a of armRows.slice(0, 48)) for (const text of [a.model, `${a.makers[0]} ${a.model}`, `${a.model} ${a.kg} kg`, `${a.kg}kg ${a.model}`, `${a.makers[1] || a.makers[0]} ${a.model} ${a.axes}轴`]) {
    if (!a.kg && /kg/.test(text)) continue;
    const hits = armIndex.find(text);
    assert.ok(hits.length && Array.from(hits).filter(h => h.score >= hits[0].score - 1).some(h => h.key === a.key), `${text}: ${keys(hits).slice(0, 4)}`);
  }
});

test('robot arms: a word nobody knows beside a name that reads like another one (CR5 and RC 5) ends in an answer', () => {
  const sorted = text => [...(keys(armIndex.find(text)) || [])].sort();
  for (const name of ['CR5', 'CR3', 'CR10', 'SR4', 'RC5', 'RS4']) {
    assert.ok(sorted(name).length, name);
    for (const text of [`${name} 二手`, `二手 ${name}`, `${name}二手`]) assert.deepEqual(sorted(text), sorted(name), text);
  }
  assert.deepEqual(sorted('越疆CR5二手'), sorted('越疆 CR5'));
});

test('robot arms: every robot with two arms answers to the words people use for it', () => {
  const dual = armRows.filter(a => a.kind === 'dual').map(a => a.key).sort();
  for (const text of ['双臂', '双臂机器人', '人形机器人', '人形', '两只手臂', '两条手臂的机器人', '两只机械臂', 'dual arm', 'bimanual', 'humanoid', 'humanoid robot', 'two arms', 'two-arm robot', 'two-armed robot', 'robot with two arms'])
    assert.deepEqual([...new Set(keys(armIndex.find(text)))].sort(), [...new Set(dual)], text);
  assert.equal(armIndex.find('甲乙丙人形 A9').length, 0, 'a name that only contains the word stays a name');
});

test('robot arms: a name the library does not have brings no arm of another maker', () => {
  for (const text of ['宇树 G1', '宇树G1', '宇树 H2', '宇树科技 G1', '甲乙丙 A2', '甲乙丙 L7', '甲乙丙 T800', '甲乙丙 CL-1']) for (const ask of ['find', 'near']) assert.equal(armIndex[ask](text).length, 0, `${ask} ${text}`);
  assert.equal(armIndex.find('宇树 Z1').length, 2);
  for (const code of ['K1', 'N2']) {          // another maker has an arm of this very name: it is shown with the sentence that says so
    assert.equal(armIndex.find(`甲乙丙 ${code}`).length, 0);
    assert.equal(armIndex.near(`甲乙丙 ${code}`), code.toLowerCase());
  }
  for (const text of ['实验室的 Franka', '甲乙丙 UR5e']) assert.ok(armIndex.find(text).length, text);
});

test('robot arms: a maker of two letters with the last letter of a series, "URe"', () => {
  const series = armRows.filter(a => a.makers[0] === 'Universal Robots' && /^UR\d+e$/.test(a.model)).map(a => a.key).sort();
  assert.ok(series.length > 3);
  for (const text of ['URe', 'ur e', 'UR-e']) assert.deepEqual(series.filter(key => !keys(armIndex.find(text)).includes(key)), [], text);
});

test('robot arms: accents do not matter, in the search and in the list of makers', () => {
  const all = armRows.filter(a => a.makers[0] === 'Stäubli').map(a => a.key).sort();
  for (const text of ['staub', 'Staubli', 'STAUBLI', 'stäubli', 'Stäubli', 'STÄUBLI', 'Sta\u0308ubli', '史陶比尔']) assert.deepEqual([...keys(armIndex.find(text))].sort(), all, text);
  assert.equal(keys(armIndex.find('staubli tx2-60'))[0], keys(armIndex.find('Stäubli TX2-60'))[0]);
  for (const [text, name] of [['staub', 'Stäubli'], ['STÄUB', 'Stäubli'], ['stäubli', 'Staubli'], ['史陶', '史陶比尔'], ['Sta\u0308u', 'Stäubli']]) assert.ok(simple(name).includes(simple(text)), text);
});

test('robot arms: the words for misspelt names are made a part at a time and change nothing in the answer', () => {
  const index = XLFind.arms(armRows), fresh = XLFind.arms(armRows);
  let parts = 1;
  while (!index.learn(0)) assert.ok(++parts < 5000, 'it comes to an end');
  assert.ok(parts > 20, `${parts} parts`);
  assert.equal(index.learn(0), true);
  fresh.learn(0);          // begun and not finished: near() does the rest
  for (const text of ['fnauc', 'unversal robts', 'kinvoa gen3', '优奥 ur5e', 'dosan m0609', 'pizza', 'staublli']) assert.equal(index.near(text), fresh.near(text), text);
  assert.equal(index.near('fnauc'), 'fanuc');
});

/* ---------- the list of the library ---------- */
test('the library: what is not published stands last, and every kind of arm takes its turn', () => {
  const arms = armList.arms.map(line => ({ kind: line[4] || 0, axes: line[5] || 0, kg: line[6] || 0, mm: line[7] || 0, b: line[8], mass: line[14] || 0, rep: line[15] || 0 })), last = armList.kinds.length - 1;
  const kinds = dir => arms.slice().sort(sorter('kind', dir)).map(a => a.kind);
  assert.equal(kinds(1)[0], armList.kinds.indexOf('cobot'), 'cobots first');
  assert.equal(kinds(1).at(-1), last);
  assert.deepEqual([kinds(-1)[0], kinds(-1).at(-1)], [last, armList.kinds.indexOf('cobot')], 'and the other way round');
  assert.deepEqual(kinds(1), kinds(1).slice().sort((a, b) => a - b), 'no kind is torn apart');
  for (const name of ['axes', 'kg', 'mm', 'mass', 'rep']) for (const dir of [1, -1]) {
    const values = arms.slice().sort(sorter(name, dir)).map(a => a[name]), known = values.filter(Boolean);
    assert.deepEqual(values.slice(0, known.length), known, `${name}: blanks last`);
    assert.deepEqual(known, known.slice().sort((a, b) => dir * (a - b)), name);
  }
  for (const [dir, order] of [[1, 'ypan'], [-1, 'napy']]) assert.equal([...new Set(arms.slice().sort(sorter('ok', dir)).map(a => a.b))].join(''), order);
});

test('the entry by hand: a figure with or without its unit', () => {
  const kg = ['kg', 'kgs', '公斤', '千克'], mm = ['mm', '毫米'];
  for (const [text, units, value] of [['5', kg, 5], ['5 kg', kg, 5], ['5kg', kg, 5], [' 5 KG ', kg, 5], ['５ｋｇ', kg, 5], ['5 公斤', kg, 5], ['5公斤', kg, 5], ['5千克', kg, 5], ['12,5', kg, 12.5], ['12.5 kg', kg, 12.5], ['.5', kg, 0.5], ['', kg, null], ['  ', kg, null], ['850 mm', mm, 850], ['850mm', mm, 850], ['850 毫米', mm, 850], ['850', mm, 850]]) assert.equal(amount(text, units), value, text);
  for (const [text, units] of [['five', kg], ['-5', kg], ['5 mm', kg], ['5 lb', kg], ['5 kg 3', kg], ['1.2.3', kg], ['kg', kg], ['850 kg', mm]]) assert.ok(Number.isNaN(amount(text, units)), text);
});

test('robot arms: nothing to search for, and small words', () => {
  for (const text of ['', '   ', '\t\n', '---', '🤖', '🤖🔧', '。', 'robot', 'robot arm', 'my arm', '机械臂', '我的机械臂', '我要找一台机器人', null, undefined]) assert.equal(armIndex.find(text), null, String(text));
});

test('robot arms: spelling mistakes', () => {
  for (const [text, right, first] of [['unversal robts', 'universal robots', null], ['universel robots ur5e', 'universal robots ur5e', 'UR5e'], ['fanuk crx10', 'fanuc crx10', 'CRX-10iA'], ['fnauc', 'fanuc', null], ['kinvoa gen3', 'kinova gen3', 'Gen3 7 DoF'],
    ['frnaka', 'franka', 'Franka Research 3'], ['dosan m0609', 'doosan m0609', 'M0609'], ['ufactroy 850', 'ufactory 850', '850'], ['优奥 ur5e', '优傲 ur5e', 'UR5e'], ['艾力特ec66', '艾利特 ec66', 'EC66'], ['dobto cr5', 'dobot cr5', 'CR5'], ['minicbo', 'minicobo', 'MiniCobo'], ['jkaa zu5', 'jaka zu5', 'Zu5'], ['URE5', 'UR5e', 'UR5e'], ['ure10', 'UR10e', 'UR10e']]) {
    const now = keys(armIndex.find(text));
    if (now.length && first) { assert.equal(now[0], letters(first), text); continue; }          // the model alone was enough: nothing to correct
    assert.deepEqual(now, [], text);
    assert.equal(armIndex.near(text).replace('艾利特ec66', '艾利特 ec66'), right);
    if (first) assert.equal(keys(armIndex.find(right))[0], letters(first));
  }
  for (const text of ['ur6e', 'zu 55', 'pizza', '', '   ', '🤖', 'ur5e', '<script>alert(1)</script>', 'qqqqqqq']) assert.equal(armIndex.near(text), '', `${text}: figures are never changed, and nothing is made up`);
});

test('robot arms: each one is found first by its own name, however it is spaced', () => {
  // Thousands of arms: every fourth by its full name, every fortieth in every spelling, and other ones each time the library grows.
  for (const [i, a] of armRows.entries()) {
    if (i > 60 && i % 4) continue;
    const full = `${a.makers[0]} ${a.model}`;
    for (const text of i > 60 && i % 40 ? [full] : [full, full.toUpperCase(), a.model, a.model.replace(/[\s,-]+/g, ' '), `${a.makers.find(m => /[\u3400-\u9fff]/.test(m)) || a.makers[0]}${a.model}`, ...a.also]) {
      const hits = armIndex.find(text), best = hits && Array.from(hits).filter(h => h.score >= hits[0].score - 1).map(h => h.key);
      assert.ok(best && best.includes(a.key), `${text}: ${keys(hits) && keys(hits).slice(0, 4)}`);
    }
  }
});

/* ---------- tools ---------- */
// The forty tools of the shop with words of their own, so that these tests stay the same when the catalogue changes.
const FORTY = [
  ['screwdriver', 'Screwdriver', '电动螺丝刀', 'screwdriver|screw|screws|screwing|drive|driving|fasten|fastening|tighten|bolt|torque|assembly|assemble|electronics|furniture|电动螺丝刀|螺丝刀|螺丝|拧|拧螺丝|打螺丝|锁螺丝|锁付|紧固|拧紧|装配|组装|电子|家具'],
  ['clothes-iron', 'Clothes iron', '熨斗', 'iron|clothes iron|ironing|press|pressing|fabric|cloth|clothes|clothing|shirt|garment|laundry|textile|wrinkle|wrinkles|flatten|heat|熨斗|熨|熨衣服|熨烫|熨平|烫衣服|烫平|衣服|衬衫|布料|织物|服装|洗衣|褶皱|加热'],
  ['glue-gun', 'Glue gun', '热熔胶枪', 'glue|glue gun|gluing|hot glue|adhesive|bond|bonding|stick|seal|sealing|dispense|dispensing|bead|parts|assembly|assemble|box|热熔胶枪|胶枪|胶|涂胶|点胶|打胶|粘|粘接|粘合|密封|封箱|装配|组装|零件'],
  ['carving-knife', 'Carving knife', '电动刀', 'knife|carving knife|cut|cutting|slice|slicing|carve|food|meat|bread|melon|fruit|vegetable|kitchen|cook|cooking|foam|电动刀|刀|切|切割|切食物|切菜|切肉|切片|食物|面包|水果|西瓜|蔬菜|厨房|做菜|烹饪|泡沫'],
  ['work-light', 'Work light', '工作灯', 'light|work light|lamp|torch|flashlight|lighting|illuminate|bright|spot|area|inspect|inspection|dark|工作灯|灯|照明|照亮|打光|补光|手电|检查|检测|暗处'],
  ['gripper', 'Gripper', '夹爪', 'gripper|grip|grab|grasp|pick|pick up|picking|hold|small|part|parts|place|clamp|fold|夹爪|夹|夹取|抓|抓取|抓取零件|拿|拾取|搬运|零件|小零件|分拣'],
  ['suction-cup', 'Suction cup', '吸盘', 'suction|suction cup|vacuum|lift|lifting|pick|pick up|parts|part|flat|smooth|glass|sheet|box|boxes|carton|吸盘|吸|吸取|吸起|真空|搬运|抓取零件|拾取|玻璃|板材|纸箱|零件|分拣'],
  ['soldering-iron', 'Soldering iron', '电烙铁', 'soldering|soldering iron|solder|joint|circuit|circuit board|board|pcb|electronics|heat|电烙铁|烙铁|焊锡|焊电路板|焊点|电路板|电子|加热'],
  ['pipette', 'Pipette', '移液器', 'pipette|liquid|move liquid|sample|samples|lab|laboratory|dose|dosing|biology|chemistry|volume|移液器|移液|移液枪|液体|取样|样品|实验室|实验|化学|生物|定量'],
  ['kitchen-turner', 'Kitchen turner', '锅铲', 'turner|kitchen turner|spatula|cook|cooking|flip|turn over|pan|kitchen|food|egg|pancake|fry|锅铲|铲|翻面|翻炒|炒菜|做菜|烹饪|锅|厨房|食物|煎蛋'],
  ['brush', 'Brush', '刷子', 'brush|sweep|sweeping|clean|cleaning|dust|crumbs|chips|surface|table|wipe|paint|刷子|刷|扫|清扫|清洁|打扫|灰尘|碎屑|台面|桌面|擦'],
  ['soft-gripper', 'Soft gripper', '软体夹爪', 'soft|gripper|pick up|fruit|egg|eggs|delicate|fragile|food|tomato|柔性夹爪|软体|夹|抓|抓取|拿|水果|鸡蛋|草莓|易碎|怕压|食物'],
  ['electromagnet', 'Electromagnet', '电磁铁', 'magnet|magnetic|steel|iron part|metal|sheet metal|lift|磁铁|吸铁|铁件|钢板|金属|吸'],
  ['hook', 'Hook', '挂钩', 'hang|carry|bag|basket|handle|cable|钩|钩子|挂|提手|袋子|篮子|线缆'],
  ['nut-runner', 'Nut runner', '拧螺母机', 'nut|nuts|hex|bolt|wrench|spanner|socket|torque|tighten|螺母|螺帽|螺栓|扳手|六角|拧|拧紧|拧螺母|扭矩'],
  ['scissors', 'Electric scissors', '电动剪刀', 'scissor|cut|cutting|fabric|paper|card|cardboard|film|剪刀|剪|剪布|布料|纸板|薄膜|剪纸|裁剪'],
  ['pruner', 'Pruning shears', '修枝剪', 'prune|pruning|garden|branch|twig|harvest|fruit|stem|grape|剪枝|修枝|树枝|果柄|果园|采摘|园艺|剪'],
  ['wire-stripper', 'Wire stripper', '剥线钳', 'strip|cable|wire|wires|insulation|剥线|导线|电线|绝缘皮|线束'],
  ['sander', 'Sander', '砂光机', 'sand|sanding|sandpaper|wood|grind|paint|smooth|打磨|砂纸|木头|磨|磨平|漆面|抛光'],
  ['polisher', 'Polisher', '抛光机', 'polish|polishing|buff|shine|car|wax|抛光|抛亮|打蜡|上光|汽车|抛'],
  ['rotary-tool', 'Rotary tool', '电磨', 'deburr|deburring|burr|grind|grinding|engrave|carve|trim|dremel|去毛刺|毛刺|修边|雕刻|打磨|磨'],
  ['putty-knife', 'Putty knife', '刮刀', 'putty|filler|scrape|scraper|scraping|old paint|wall|plaster|刮|铲|腻子|刮腻子|刮墙|旧漆|墙面'],
  ['dispenser', 'Syringe dispenser', '点胶器', 'dispense|dispensing|syringe|glue|paste|solder paste|flux|dot|点胶|针筒|胶|锡膏|胶水|定量|涂胶'],
  ['sealant-gun', 'Sealant gun', '打胶枪', 'sealant|seal|sealing|silicone|caulk|caulking|joint|gap|bathroom|密封胶|玻璃胶|打胶|密封|缝隙|填缝|硅胶'],
  ['spray-gun', 'Spray gun', '喷枪', 'spray|spraying|paint|painting|coat|coating|varnish|mist|喷漆|喷涂|喷|油漆|涂料|上漆|涂装'],
  ['paint-roller', 'Paint roller', '滚筒刷', 'paint|painting|roll|wall|ceiling|刷墙|滚筒|涂料|墙面|油漆|刷漆|乳胶漆|墙'],
  ['hot-air-gun', 'Hot-air gun', '热风枪', 'hot air|heat gun|heat|shrink|shrink tube|tubing|rework|desolder|热风|热缩管|吹|加热|拆焊|吹风'],
  ['uv-lamp', 'UV curing lamp', '紫外固化灯', 'uv|uv glue|cure|curing|ultraviolet|resin|紫外|紫外线|固化|UV胶|树脂|UV灯'],
  ['vacuum-head', 'Vacuum head', '吸尘头', 'vacuum|vacuum cleaner|suck|dust|chips|clean|cleaning|hoover|吸尘|吸尘器|灰尘|碎屑|清洁|打扫|吸'],
  ['squeegee', 'Squeegee', '玻璃刮', 'window|windows|glass|wipe|water|clean|cleaning|dry|擦玻璃|擦窗|窗户|玻璃|水|刮水|清洁|刮'],
  ['camera', 'Camera', '相机', 'photo|picture|pictures|vision|image|inspect|inspection|look|see|拍照|拍|视觉|图像|检查|检测|摄像头|照相'],
  ['thermal-camera', 'Thermal camera', '热像仪', 'thermal|infrared|temperature|heat|hot spot|inspect|热成像|红外|测温|温度|过热|检测'],
  ['barcode-scanner', 'Barcode scanner', '扫码器', 'barcode|qr|qr code|scan|scanning|label|扫码|条码|二维码|扫描|标签|扫'],
  ['test-probe', 'Test probe', '测试探针', 'probe|voltage|measure|measuring|electrical|contact|multimeter|test|探针|测电压|电压|测量|万用表|测试|检测'],
  ['whisk', 'Whisk', '打蛋器', 'whip|beat|mix|mixing|stir|egg|eggs|cream|baking|kitchen|打蛋|打鸡蛋|搅拌|搅|鸡蛋|奶油|烘焙|厨房'],
  ['ladle', 'Ladle', '汤勺', 'soup|scoop|pour|serve|kitchen|汤|舀|舀汤|盛汤|勺子|厨房|勺'],
  ['scoop', 'Ice cream scoop', '冰淇淋勺', 'ice cream|icecream|ball|dessert|冰淇淋|冰激凌|雪糕|挖球|甜品|勺子|勺|挖'],
  ['pencil', 'Pencil', '铅笔', 'write|writing|draw|drawing|line|lines|mark|sketch|写字|画画|画线|画|写|标记|绘图|笔'],
  ['marker', 'Marker', '记号笔', 'write|writing|mark|marking|pen|label|box|马克笔|写字|标记|记号|笔|写|纸箱'],
  ['stamp', 'Stamp', '印章', 'stamping|seal|ink|paper|document|盖章|章|公章|文件|盖|纸']
];
const toolRows = FORTY.map(([slug, en, zh, words]) => ({ key: slug, name: `${en}|${zh}`, words }));
const toolIndex = XLFind.tools(toolRows);
// text → the first result
const TOOL_QUERIES = [
  ['screwdriver', 'screwdriver'], ['Screwdrivers', 'screwdriver'], ['screw driver', 'screwdriver'], ['screw', 'screwdriver'], ['screwd', 'screwdriver'], ['tighten screws', 'screwdriver'], ['drive a screw into wood', 'screwdriver'], ['I want my robot arm to drive screws', 'screwdriver'],
  ['拧螺丝', 'screwdriver'], ['我想让机械臂帮我拧螺丝', 'screwdriver'], ['有没有能打螺丝的工具', 'screwdriver'], ['螺丝刀', 'screwdriver'], ['螺', 'screwdriver'], ['把螺丝拧紧', 'screwdriver'], ['螺母', 'nut-runner'], ['拧螺母', 'nut-runner'], ['wrench', 'nut-runner'], ['扳手', 'nut-runner'],
  ['iron', 'clothes-iron'], ['iron a shirt', 'clothes-iron'], ['ironing shirts', 'clothes-iron'], ['熨衣服', 'clothes-iron'], ['帮我把衬衫熨平', 'clothes-iron'], ['给衣服熨一下', 'clothes-iron'], ['wrinkles', 'clothes-iron'],
  ['glue', 'glue-gun'], ['hot glue', 'glue-gun'], ['gluegun', 'glue-gun'], ['热熔胶', 'glue-gun'], ['胶枪', 'glue-gun'], ['粘东西', 'glue-gun'], ['silicone', 'sealant-gun'], ['玻璃胶', 'sealant-gun'], ['给浴室打玻璃胶', 'sealant-gun'], ['caulking', 'sealant-gun'],
  ['syringe', 'dispenser'], ['solder paste', 'dispenser'], ['锡膏', 'dispenser'], ['cut bread', 'carving-knife'], ['slicing meat', 'carving-knife'], ['切菜', 'carving-knife'], ['帮我切水果', 'carving-knife'], ['我想切个西瓜', 'carving-knife'], ['刀', 'carving-knife'],
  ['cut fabric', 'scissors'], ['剪布料', 'scissors'], ['剪刀', 'scissors'], ['修剪树枝', 'pruner'], ['prune branches', 'pruner'], ['strip wires', 'wire-stripper'], ['剥电线', 'wire-stripper'],
  ['lamp', 'work-light'], ['light', 'work-light'], ['照明', 'work-light'], ['一盏灯', 'work-light'], ['uv glue', 'uv-lamp'], ['UV胶', 'uv-lamp'], ['紫外线灯', 'uv-lamp'],
  ['pick up parts', 'gripper'], ['抓取零件', 'gripper'], ['grab', 'gripper'], ['something to pick up eggs', 'soft-gripper'], ['拿鸡蛋', 'soft-gripper'], ['抓草莓', 'soft-gripper'], ['fragile', 'soft-gripper'], ['吸玻璃', 'suction-cup'], ['搬运纸箱', 'suction-cup'], ['magnet', 'electromagnet'], ['吸铁', 'electromagnet'], ['carry a bag', 'hook'], ['挂篮子', 'hook'],
  ['solder a board', 'soldering-iron'], ['焊电路板', 'soldering-iron'], ['烙铁', 'soldering-iron'], ['heat gun', 'hot-air-gun'], ['hot air gun', 'hot-air-gun'], ['热缩管', 'hot-air-gun'],
  ['sanding wood', 'sander'], ['打磨木头', 'sander'], ['polish my car', 'polisher'], ['抛光汽车', 'polisher'], ['deburr', 'rotary-tool'], ['去毛刺', 'rotary-tool'], ['刮腻子', 'putty-knife'], ['scrape old paint', 'putty-knife'],
  ['paint a wall', 'paint-roller'], ['刷墙', 'paint-roller'], ['spray paint', 'spray-gun'], ['喷漆', 'spray-gun'], ['给零件喷漆', 'spray-gun'], ['vacuum cleaner', 'vacuum-head'], ['吸尘', 'vacuum-head'], ['sweep the table', 'brush'], ['扫灰尘', 'brush'], ['擦窗户', 'squeegee'], ['clean windows', 'squeegee'],
  ['take a photo', 'camera'], ['camera', 'camera'], ['相机', 'camera'], ['拍照', 'camera'], ['infrared', 'thermal-camera'], ['测温度', 'thermal-camera'], ['bar code', 'barcode-scanner'], ['qr codes', 'barcode-scanner'], ['扫二维码', 'barcode-scanner'], ['measure voltage', 'test-probe'], ['测电压', 'test-probe'],
  ['flip a pancake', 'kitchen-turner'], ['炒菜', 'kitchen-turner'], ['煎蛋翻面', 'kitchen-turner'], ['beat eggs', 'whisk'], ['打鸡蛋', 'whisk'], ['soup', 'ladle'], ['帮我盛碗汤', 'ladle'], ['ice cream', 'scoop'], ['冰激凌', 'scoop'], ['挖冰淇淋球', 'scoop'],
  ['pipetting', 'pipette'], ['移液', 'pipette'], ['move liquid samples', 'pipette'], ['draw a line', 'pencil'], ['画画', 'pencil'], ['写字', 'pencil'], ['马克笔', 'marker'], ['write on boxes', 'marker'], ['盖章', 'stamp'], ['stamp documents', 'stamp'],
  ['ＳＣＲＥＷ', 'screwdriver'], ['<b>screw</b>', 'screwdriver'], ['拧螺丝🔧', 'screwdriver'], ['blue screwdriver', 'screwdriver'], ['griper', 'gripper'], ['barcode scaner', 'barcode-scanner'], ['pipete', 'pipette'], ['用UR5e拧螺丝', 'screwdriver']
];
test(`tools: ${TOOL_QUERIES.length} searches in English and Chinese`, () => {
  const wrong = [];
  for (const [text, first] of TOOL_QUERIES) {
    const got = keys(toolIndex.find(text));
    if (!got || got[0] !== first) wrong.push(`${text}: ${first} expected, got ${got && got.slice(0, 5)}`);
  }
  assert.deepEqual(wrong, []);
});

test('tools: nothing to search for shows everything', () => {
  for (const text of ['', ' ', '   \t ', 's', 'x', '7', '🔧', '🔧🪛', '...', '的', '工具', '机械臂', '我想要一个工具', '机械臂末端工具', 'tool', 'robot arm tools', 'a tool for my robot', 'end effector', null, undefined]) assert.equal(toolIndex.find(text), null, String(text));
});

test('tools: a search without an answer has none', () => {
  for (const text of ['helicopter', 'отвёртка', '直升机', '洗碗机器', '把手', 'ding', '<script>alert(1)</script>', '"><img src=x onerror=alert(1)>', 'constructor', 'toString']) {
    assert.deepEqual(keys(toolIndex.find(text)), [], text);
    assert.equal(toolIndex.near(text), '', text);
  }
});

test('tools: the lists are short and to the point', () => {
  const list = text => keys(toolIndex.find(text));
  assert.ok(list('抓取零件').length <= 4);
  assert.ok(!list('拧螺丝').includes('nut-runner'));
  assert.ok(!list('切水果').includes('soft-gripper'));
  assert.ok(list('paint').length >= 3 && !list('paint').includes('clothes-iron'));
  assert.ok(list('cut').includes('scissors') && list('cut').includes('carving-knife'));
  assert.ok(list('iron').includes('soldering-iron'));
  assert.ok(list('厨房').length >= 4);
  assert.ok(list('camera').includes('thermal-camera'));
  assert.deepEqual(list('screwdriver'), ['screwdriver']);
});

test('tools: spelling mistakes', () => {
  for (const [text, right] of [['scredriver', 'screwdriver'], ['screwdirver', 'screwdriver'], ['skrewdriver', 'screwdriver'], ['vaccum', 'vacuum'], ['sodering', 'soldering'], ['scizzors', 'scissors'], ['wisk', 'whisk'], ['iorn', 'iron'], ['a camra for my robot', 'camera'],
    ['electric scredriver', 'electric screwdriver'], ['barcode scannre', 'barcode scanner'], ['罗丝刀', '螺丝刀'], ['我要一把罗丝刀', '螺丝刀'], ['电洛铁', '电烙铁']]) {
    assert.deepEqual(keys(toolIndex.find(text)), [], text);
    assert.equal(toolIndex.near(text), right, text);
    assert.ok(toolIndex.find(right).length, right);
  }
  for (const text of ['screwdriver', '', 's', '拧螺丝', 'helicopter', '   ']) assert.equal(toolIndex.near(text), '', text);
});

test('tools: every tool is found first by its own name in both languages', () => {
  for (const t of toolRows) for (const name of t.name.split('|')) assert.equal(keys(toolIndex.find(name))[0], t.key, name);
});

// The words of the shop itself change with every new tool, and then more than one answer may be right. So most of the searches have to
// arrive, not all; the others are printed for whoever keeps the catalogue.
test('the catalogue of the shop: every name and nearly every search arrives', () => {
  const rows = JSON.parse(read('scripts/toolplace/catalog.json')).tools.filter(t => t.name && t.words).map(t => ({ key: t.slug, name: `${t.name.en}|${t.name.zh}`, words: t.words }));
  const index = XLFind.tools(rows), listed = new Set(rows.map(t => t.key));
  for (const t of rows) {
    for (const name of t.name.split('|')) assert.equal(keys(index.find(name))[0], t.key, name);
    for (const word of t.words.split('|')) { const got = keys(index.find(word)); assert.ok(!got || got.includes(t.key), `${t.key} has the word "${word}" and is not found by it`); }
  }
  const asked = TOOL_QUERIES.filter(([, first]) => listed.has(first)), missed = asked.filter(([text, first]) => (keys(index.find(text)) || [])[0] !== first);
  for (const [text, first] of missed) console.log(`     "${text}" shows ${(keys(index.find(text)) || []).slice(0, 3).join(', ') || 'nothing'} before ${first}`);
  assert.ok(missed.length <= asked.length * 0.08, `${missed.length} of ${asked.length} searches do not arrive`);
});

test('the search takes whatever it is given', () => {
  for (const make of [XLFind.tools, XLFind.arms]) {
    for (const list of [undefined, null, [], 'x', [null, 1, {}, { key: 1 }, { key: 2, name: null, words: null, model: 5, makers: 'x', also: null }]]) {
      const index = make(list);
      for (const text of ['screw', '螺丝', '', {}, [], 5, '\ud83d', 'a'.repeat(1e5), '螺'.repeat(1e5), '( [ \\ * +', '.*', '$&']) { index.find(text); assert.equal(typeof index.near(text), 'string'); }
    }
  }
  const before = JSON.stringify(toolRows);
  XLFind.tools(toolRows).find('screw');
  assert.equal(JSON.stringify(toolRows), before);
});

/* ---------- speed ---------- */
// The plan: 5 ms on an ordinary laptop, 50 ms on a phone with the 2,400 arms of the library. Build machines are slower and busy, so the test stops at 25 ms; the figures are printed.
function time(index, texts) {
  const each = texts.map(text => { const runs = []; for (let i = 0; i < 15; i++) { const from = performance.now(); index.find(text); runs.push(performance.now() - from); } return [runs.sort((a, b) => a - b)[7], text]; });
  return each.sort((a, b) => b[0] - a[0])[0];
}
test('fast enough for 1,000 tools and 2,400 arms', () => {
  let seed = 11;
  const next = most => (seed = (seed * 48271) % 2147483647) % most;
  const pick = text => text[next(text.length)];
  const word = () => Array.from({ length: 3 + next(6) }, (_, i) => pick(i % 2 ? 'aeiou' : 'bcdfgklmnprst')).join('');
  const makers = Array.from({ length: 60 }, () => [word() + ' robotics', pick('东南西北新大华中天海') + pick('科达森迈思创博越锐川')]);
  const manyArms = armRows.concat(Array.from({ length: 2400 }, (_, i) => ({ key: 'x' + i, model: `${word().slice(0, 3).toUpperCase()}${pick(['-', ' ', ''])}${1 + next(40)}${pick(['', 'e', 'iA', 'iA/L', '-900', ' R800'])}`, makers: makers[next(60)], also: [word() + next(20)], words: 'industrial|工业' })));
  const manyTools = Array.from({ length: 25 }, (_, n) => toolRows.map(t => ({ key: t.key + n, name: n ? `${t.name.split('|')[0]} ${word()}|${t.name.split('|')[1]}` : t.name, words: `${t.words}|${word()}|${word()}|${word()}` }))).flat();
  assert.equal(manyTools.length, 1000);
  const from = performance.now(), arms = XLFind.arms(manyArms), between = performance.now(), tools = XLFind.tools(manyTools), done = performance.now();
  const [a, aText] = time(arms, ['u', 'ur5e', 'universal robots ur 5e', '节卡zu5', 'crx-10ia/l', '5', 'nothing like this', 'scara', '库卡码垛机器人', '我有一台优傲UR5e机械臂']);
  const [t, tText] = time(tools, ['sc', 'screw', '拧螺丝', '我想让机械臂帮我拧螺丝', 'something to pick up eggs', 'clean the dirty kitchen window with water', 'scredriver', '螺', '罗丝刀']);
  const nearFrom = performance.now(); tools.near('scredriver'); arms.near('unversal robts'); const near = performance.now() - nearFrom;
  console.log(`     ${manyArms.length} arms: index ${(between - from).toFixed(1)} ms, slowest search ${a.toFixed(2)} ms (${aText}); 1000 tools: index ${(done - between).toFixed(1)} ms, slowest search ${t.toFixed(2)} ms (${tText}); near() for both ${near.toFixed(1)} ms`);
  assert.ok(a < 25 && t < 25);
  assert.equal(keys(arms.find('ur5e'))[0], 'ur5e');
  assert.equal(keys(arms.find('节卡 zu 5'))[0], 'zu5');
  assert.equal(keys(tools.find('拧螺丝'))[0], 'screwdriver0');
});

console.log(`Passed ${count} tests of the order and the search (offline; nothing is sent).`);
