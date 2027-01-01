// Run with Node.js 24: node scripts/test-contact-form.cjs
// Offline behavior tests: execute the full contact script, and the part of site.js that writes the email, with a minimal DOM
// and network tripwires. These do not prove browser rendering, and no email is opened or sent.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'contact/contact.js'), 'utf8');
const siteSource = fs.readFileSync(path.join(root, 'site.js'), 'utf8');
const prefillSource = fs.readFileSync(path.join(root, 'shop/contact-prefill.js'), 'utf8');
const catalog = require('../shop/catalog.js');
const tests = [];
const test = (name, run) => tests.push({ name, run });

function attributes(text) {
  const result = new Map();
  for (const [, name, value] of text.matchAll(/([\w-]+)="([^"]*)"/g)) result.set(name, value);
  return result;
}

class Element {
  constructor(text = '') {
    this.attributes = new Map();
    this.listeners = new Map();
    this.dataset = {};
    this.children = [];
    this._text = text;
    this.hidden = false;
    this.disabled = false;
  }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  set textContent(value) { this._text = String(value); this.children = []; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(callback);
  }
  emit(type, event = {}) { return Promise.all((this.listeners.get(type) ?? []).map(callback => callback(event))); }
  querySelector(selector) {
    return this.children.find(child => child.selector === selector) ?? null;
  }
}

class Field extends Element {
  constructor(markup) {
    super();
    this.attributes = attributes(markup);
    this.name = this.getAttribute('name');
    this.type = this.getAttribute('type') ?? 'text';
    this.required = /\srequired(?:\s|>|=)/.test(markup);
    this.defaultValue = this.getAttribute('value') ?? '';
    this.value = this.defaultValue;
    this.validationMessage = '';
  }
  setCustomValidity(message) { this.validationMessage = message; }
  // What Chrome says about the few addresses used below
  get validity() { return { typeMismatch: this.type === 'email' && this.value !== '' && !/^[\w.+-]+@[a-z\d-]+(\.[a-z\d-]+)*$/i.test(this.value) }; }
  // Only the constraints exercised here are modeled. Real browser validation is
  // checked separately; this is not intended as an HTML constraint implementation.
  checkValidity() {
    return !this.validationMessage && (!this.required || this.value !== '') &&
      (this.type !== 'email' || this.value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.value));
  }
}

function page(language = 'en', fetchImplementation = async () => response({ success: true }), features = {}) {
  const relative = language === 'en' ? 'contact/index.html' : 'zh-cn/contact/index.html';
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  const formMarkup = html.match(/<form\b[^>]*data-contact-form[^>]*>([\s\S]*?)<\/form>/);
  assert.ok(formMarkup, `${relative}: real contact form exists`);
  const form = new Element();
  form.attributes = attributes(formMarkup[0].slice(0, formMarkup[0].indexOf('>')));
  const fields = {};
  for (const [markup] of formMarkup[1].matchAll(/<(?:input|textarea)\b[^>]*>/g)) {
    const field = new Field(markup);
    if (!field.name) continue;
    if (field.type === 'radio') {
      if (/\schecked(?:\s|>|=)/.test(markup)) fields[field.name] = field;
    } else fields[field.name] = field;
  }
  assert.match(html, /data-contact-context hidden/, 'product context stays hidden without JavaScript');
  const context = new Element();
  context.selector = '[data-contact-context]';
  context.hidden = true;
  const productName = new Element();
  productName.selector = '[data-contact-product]';
  const intentName = new Element();
  intentName.selector = '[data-contact-intent]';
  const productLink = new Element();
  productLink.selector = '[data-contact-product-link]';
  productLink.href = '';
  context.children = [productName, intentName, productLink];
  form.children = [context];
  const copyButton = new Element();
  copyButton.hidden = true;
  const copyStatus = new Element();
  form.elements = { namedItem(name) { return fields[name] ?? null; } };
  form.reportValidity = () => Object.values(fields).every(field => field.checkValidity());
  form.resetCount = 0;
  form.reset = () => {
    form.resetCount++;
    for (const field of Object.values(fields)) field.value = field.defaultValue;
  };
  form.submit = form.requestSubmit = () => { throw new Error('Automatic form submission'); };
  for (const [name, value] of Object.entries(features.initialFields || {})) fields[name].value = value;
  const requests = [];
  const emails = [];
  const clipboardWrites = [];
  const timers = new Map();
  let nextTimer = 0;
  const window = {
    // A synthetic visitor URL catches accidental forwarding of query/hash data.
    location: new URL(features.url || 'https://xilume.co/contact/?private=visitor-only@example.invalid&token=DO_NOT_FORWARD#private-fragment'),
    XilumeShop: features.catalog === false ? undefined : catalog,
    navigator: features.clipboard === false ? {} : { clipboard: { async writeText(value) {
      if (features.clipboardFailure) throw new Error('Clipboard access denied');
      clipboardWrites.push(value);
    } } },
    AbortController: features.abort === false ? undefined : AbortController,
    fetch: features.fetch === false ? undefined : (url, options) => {
      requests.push({ url, options });
      return fetchImplementation(url, options);
    },
    XLMail: opened => emails.push(opened),
    setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); }
  };
  const document = {
    documentElement: { lang: html.match(/<html\b[^>]*lang="([^"]+)"/)[1] },
    querySelector: selector => ({
      '[data-contact-form]': form,
      '[data-contact-copy-email]': copyButton,
      '[data-contact-copy-status]': copyStatus
    }[selector] || null)
  };
  Object.defineProperty(window, 'localStorage', { get() { throw new Error('Visitor input must not be persisted'); } });
  const noLogging = { log() { throw new Error('Visitor input must not be logged'); }, error() { throw new Error('Visitor input must not be logged'); } };
  // No host fetch or filesystem APIs are exposed to the tested script.
  vm.runInNewContext(source, { window, document, AbortController: window.AbortController, console: noLogging }, { filename: 'contact/contact.js' });
  vm.runInNewContext(prefillSource, { window, document, URL, console: noLogging }, { filename: 'shop/contact-prefill.js' });
  return {
    form, fields, requests, emails, timers,
    context, productName, intentName, productLink, copyButton, copyStatus, clipboardWrites,
    copyEmail() { return copyButton.emit('click'); },
    fill(values = {}) {
      const defaults = { email: 'visitor@example.com', name: 'Sample Visitor', message: 'What is the price for 10 units of Octant?' };
      for (const [name, value] of Object.entries({ ...defaults, ...values })) fields[name].value = value;
    },
    // how many emails this click opened. The browser never sends the form itself
    async submit(timeStamp = 5000) {
      const event = { timeStamp, prevented: false, preventDefault() { this.prevented = true; } }, before = emails.length;
      await form.emit('submit', event);
      assert.equal(event.prevented, true, 'the page stays');
      assert.equal(requests.length, 0, 'nothing is sent by a script');
      return emails.length - before;
    },
    expectPreserved(values) {
      for (const [name, value] of Object.entries(values)) assert.equal(fields[name].value, value, `${name} remains available`);
      assert.equal(form.resetCount, 0, 'form was not reset');
    }
  };
}

function response(result, ok = true) { return { ok, json: async () => result }; }

// The part of site.js that writes the email, with a form that has only what this part asks for
function email({ language = 'en', agent = 'Mozilla/5.0 (Macintosh)', subject = 'Xilume website enquiry', answers, clipboard = true, file }) {
  const start = siteSource.indexOf('(() => {', siteSource.indexOf('XLMail(form, file): a form of ours')), part = siteSource.slice(start, siteSource.indexOf('\n})();', start) + 6);
  const words = text => ({ cloneNode: () => ({ textContent: text, querySelectorAll: () => [] }) });
  const line = { textContent: '', scrollIntoView() {} }, copied = [], location = {}, form = { action: `mailto:contact@xilume.co?subject=${encodeURIComponent(subject)}` };
  form.elements = Object.entries(answers).map(([name, value]) => ({ name, value, type: 'text', dataset: {}, labels: [words(name)], matches: () => false, closest: () => null }));
  form.querySelector = selector => selector === '[data-said]' ? line : { scrollIntoView() {} };
  const box = { select() {}, remove() {} }, window = {};
  const document = { documentElement: { lang: language }, activeElement: { focus() {} }, querySelectorAll: () => [], createElement: () => box, body: { appendChild: element => element },
    execCommand: () => { if (clipboard) copied.push(box.value); return clipboard; } };
  vm.runInNewContext(part, { window, document, location, URL, navigator: { userAgent: agent, clipboard: { async writeText(text) { copied.push(text); } } } }, { filename: 'site.js' });
  window.XLMail(form, file);
  const url = new URL(location.href);
  return { href: location.href, to: url.pathname, subject: url.searchParams.get('subject'), body: url.searchParams.get('body'), said: line.textContent, copied };
}
const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

test('the email carries every answer, line by line, to our address', () => {
  const mail = email({ answers: { 'Work email': 'visitor@example.com', 'Your question': 'Price for 10 & more?\n50 % now = yes, #1 + 2' } });
  assert.deepEqual([mail.to, mail.subject], ['contact@xilume.co', 'Xilume website enquiry']);
  assert.equal(mail.body, 'Work email: visitor@example.com\r\nYour question:\r\nPrice for 10 & more?\r\n50 % now = yes, #1 + 2');
  assert.match(mail.href, /^mailto:contact@xilume\.co\?subject=Xilume%20website%20enquiry&body=[\w%.!~*'()-]+$/, 'no plus sign for a space: a mail program would show it');
  assert.match(mail.said, /press send in the email that has opened/);
  assert.deepEqual(mail.copied, [], 'the clipboard stays as it is');
});

test('a text that Windows does not hand to a mail program is copied, and the email asks for it', () => {
  for (const [language, long, asks, said] of [['en', 'word '.repeat(500), /^\(Paste the copied text here/, /the text is copied\. Paste it into the email that has opened/], ['zh-CN', '中文'.repeat(120), /^（把复制好的内容粘贴在这里/, /内容已经复制好，粘贴到打开的邮件里/]]) {
    for (const clipboard of [true, false]) {
      const mail = email({ language, agent: windows, subject: '熙联迈网站咨询', answers: { question: long }, clipboard });
      assert.ok(mail.href.length < 2048, `${mail.href.length} characters`);
      assert.match(mail.body, asks);
      assert.match(mail.said, said);
      assert.equal(mail.copied.length, 1, 'also where the old way of copying is refused');
      assert.ok(mail.copied[0].startsWith('熙联迈网站咨询\n\nquestion') && mail.copied[0].includes(long.trim()), 'the whole text, with its subject');
    }
    assert.ok(email({ language, answers: { question: long } }).body.includes(long.trim()), 'another system takes it as it is');
  }
  const short = email({ language: 'zh-CN', agent: windows, answers: { 邮箱: 'visitor@example.com' } });
  assert.equal(short.body, '邮箱：visitor@example.com');
  assert.equal(short.said, '还差一步：在打开的邮件里点“发送”');
});

test('half an emoji in an answer does not stop the email', () => {
  assert.equal(email({ answers: { question: 'a \uD83D b \u{1F600}' } }).body, 'question: a \uFFFD b \u{1F600}');
});

test('a file that belongs to the email is named, because no page can attach it', () => {
  const said = (language, file, long) => email({ language, file, agent: windows, answers: { question: long ? 'word '.repeat(500) : 'word' } }).said;
  assert.deepEqual([said('en'), said('en', 'clip.glb'), said('en', '', true), said('en', 'clip.glb', true)], [
    'One step left: press send in the email that has opened.',
    'One step left: attach clip.glb to the email that has opened, then press send.',
    'One step left: the text is copied. Paste it into the email that has opened, then press send.',
    'One step left: the text is copied. Paste it into the email that has opened, attach clip.glb, then press send.']);
  assert.deepEqual([said('zh-CN', 'clip.glb'), said('zh-CN', '', true), said('zh-CN', 'clip.glb', true)], [
    '还差一步：在打开的邮件里附上 clip.glb，再点“发送”',
    '还差一步：内容已经复制好，粘贴到打开的邮件里，再点“发送”',
    '还差一步：内容已经复制好，粘贴到打开的邮件里，附上 clip.glb，再点“发送”']);
});

for (const language of ['en', 'zh-CN']) {
  test(`${language}: a click opens one email to our address`, async () => {
    const p = page(language);
    assert.match(p.form.getAttribute('action'), /^mailto:contact@xilume\.co\?subject=[\w%-]+$/);
    assert.equal(p.form.getAttribute('method').toLowerCase(), 'post');
    assert.equal(p.form.getAttribute('enctype'), 'text/plain', 'without the script the browser writes one answer in a line');
    assert.equal(p.fields.email.required, true);
    assert.equal(p.fields.message.required, true);
    assert.equal(p.fields.name.required, false);
    p.fill({ name: '' });
    assert.equal(await p.submit(0), 1, 'also in the first second');
    assert.equal(p.emails[0], p.form);
    assert.deepEqual([await p.submit(9000), await p.submit(9400), await p.submit(10100)], [1, 0, 1], 'the second click of a double click opens nothing');
    p.expectPreserved({ email: 'visitor@example.com', name: '' });
  });

  test(`${language}: invalid input opens no email and recovers after editing`, async () => {
    const p = page(language);
    for (const invalid of [{ email: '' }, { message: '' }, { email: '   ' }, { message: '   ' }, { email: 'not-an-email' }, { email: 'visitor@example.com,' }, { email: 'visitor@example..com' }, { email: '<visitor@example.com>' }]) {
      p.fill(invalid);
      await p.fields.email.emit('input');
      await p.fields.message.emit('input');
      assert.equal(await p.submit(), 0, JSON.stringify(invalid));
      assert.equal(p.form.resetCount, 0);
    }
    p.fill({ email: ' visitor@example.com ', name: ' Sample Visitor ', message: ' A price question ' });
    await p.fields.email.emit('input');
    await p.fields.message.emit('input');
    assert.equal(await p.submit(6000), 1);
    p.expectPreserved({ email: 'visitor@example.com', name: 'Sample Visitor', message: 'A price question' });
    // a space that nobody sees, as it comes with pasting
    p.fill({ email: '\u00a0visitor@example.com\u3000' });
    assert.equal(await p.submit(8000), 1);
    p.expectPreserved({ email: 'visitor@example.com' });
  });

  test(`${language}: nothing of the address of the page gets into the form`, async () => {
    const p = page(language, undefined, { fetch: false, abort: false });
    p.fill();
    assert.equal(await p.submit(), 1);
    assert.doesNotMatch(JSON.stringify(Object.fromEntries(Object.entries(p.fields).map(([key, field]) => [key, field.value]))), /visitor-only|DO_NOT_FORWARD|private-fragment/);
  });

  test(`${language}: email copy works only on click and failures give a manual fallback`, async () => {
    for (const options of [{}, { clipboardFailure: true }, { clipboard: false }]) {
      const p = page(language, undefined, { ...options, initialFields: { message: 'Keep this draft' } });
      assert.equal(p.copyButton.hidden, false);
      assert.equal(p.clipboardWrites.length, 0, 'loading never writes to the clipboard');
      await p.copyEmail();
      if (options.clipboardFailure || options.clipboard === false) {
        assert.equal(p.clipboardWrites.length, 0);
        assert.match(p.copyStatus.textContent, language === 'en' ? /copy it manually/ : /手动复制/);
      } else {
        assert.deepEqual(p.clipboardWrites, ['contact@xilume.co']);
        assert.match(p.copyStatus.textContent, /contact@xilume\.co/);
      }
      assert.equal(p.requests.length, 0);
      p.expectPreserved({ message: 'Keep this draft' });
    }
  });

  const products = {
    'mini-pcie-canfd-rs485': ['Mini PCIe CAN FD + RS-485', 'Mini PCIe CAN FD + RS-485 扩展卡', '/products/mini-pcie-canfd-rs485/'],
    dualcanfd: ['Dual Mini PCIe CAN FD', '双路 Mini PCIe CAN FD', '/products/mini-pcie-dual-can-fd/'],
    octant: ['Octant', 'Octant', '/products/8hub/'],
    xe826: ['XE826', 'XE826', '/products/8hub-embedded/'],
    xl1326: ['XL1326', 'XL1326', '/products/interface-ics/xl1326/'],
    'xl1326-a': ['XL1326-A', 'XL1326-A', '/products/interface-ics/xl1326-a/'],
    'interface-ics': ['Xilume interface ICs', '熙联迈接口芯片', '/products/interface-ics/']
  };
  for (const [id, [enName, zhName, productPath]] of Object.entries(products)) {
    test(`${language} ${id}: product context and four editable intent templates`, () => {
      const prefix = language === 'en' ? '' : '/zh-cn';
      for (const intent of ['order', 'quote', 'samples', 'integration', null]) {
        const p = page(language, undefined, {
          url: `https://xilume.co${prefix}/contact/?product=${id}${intent ? '&intent=' + intent : ''}&email=DO_NOT_FORWARD&message=DO_NOT_FORWARD&price=0&redirect=https://evil.invalid#private-fragment`
        });
        const effectiveIntent = intent || (catalog.product(id) ? 'order' : 'quote');
        assert.equal(p.context.hidden, false);
        assert.equal(p.productName.textContent, language === 'en' ? enName : zhName);
        assert.equal(p.productLink.href, prefix + productPath);
        assert.equal(p.fields.product.value, id);
        assert.equal(p.fields.intent.value, effectiveIntent);
        assert.equal(p.fields.topic.value, effectiveIntent === 'samples' ? 'samples' : effectiveIntent === 'integration' ? 'selection' : 'price');
        assert.ok(p.fields.message.value.includes(language === 'en' ? enName : zhName));
        assert.ok(p.fields.message.value.includes('\n'), 'template uses actual editable line breaks');
        assert.equal(p.fields.email.value, '', 'query cannot fill an email');
        assert.equal(p.fields.name.value, '');
        assert.deepEqual(Object.entries(p.fields).filter(([, field]) => field.required).map(([name]) => name).sort(), ['email', 'message']);
        if (!catalog.product(id) || effectiveIntent !== 'order') assert.doesNotMatch(p.fields.message.value, /US\$/);
        if (effectiveIntent === 'order' && catalog.product(id)) assert.ok(p.fields.message.value.includes(`US$${(catalog.product(id).priceCents / 100).toFixed(2)}`));
        assert.doesNotMatch(JSON.stringify(Object.fromEntries(Object.entries(p.fields).map(([name, field]) => [name, field.value]))), /DO_NOT_FORWARD|evil\.invalid|private-fragment/);
        assert.equal(p.requests.length, 0, 'prefill never calls the network');
      }
    });
  }

  test(`${language}: the design guide leads to our engineers, and only that link does`, () => {
    const en = language === 'en', prefix = en ? '' : '/zh-cn';
    const p = page(language, undefined, { url: `https://xilume.co${prefix}/contact/?product=tool-design&email=DO_NOT_FORWARD#private-fragment` });
    assert.equal(p.context.hidden, false);
    assert.match(p.productName.textContent, en ? /robot tool/i : /机械臂末端工具/);
    assert.equal(p.intentName.textContent, en ? 'Free of charge' : '全部免费');
    assert.equal(p.productLink.href, prefix + '/toolplace/design/');
    assert.deepEqual([p.fields.product.value, p.fields.intent.value, p.fields.topic.value], ['tool-design', 'design', 'design']);
    assert.equal(p.fields.message.value.split('\n').length, 4, 'one sentence and three lines to fill in');
    assert.equal(p.fields.email.value, '');
    assert.doesNotMatch(JSON.stringify(Object.fromEntries(Object.entries(p.fields).map(([name, field]) => [name, field.value]))), /DO_NOT_FORWARD|private-fragment|US\$/);
    for (const query of ['?product=tool-design&intent=quote', '?product=tool-design&intent=order', '?product=octant&intent=design', '?intent=design']) {
      const blank = page(language, undefined, { url: 'https://xilume.co/contact/' + query });
      assert.equal(blank.context.hidden, true, query);
      assert.equal(blank.fields.message.value, '', query);
    }
  });

  test(`${language}: the pages about ToolIF lead to the host program, and only that link does`, () => {
    const en = language === 'en', prefix = en ? '' : '/zh-cn';
    for (const name of ['toolif', 'toolplace/manual']) {
      const html = fs.readFileSync(path.join(root, prefix, name, 'index.html'), 'utf8');
      const links = [...html.slice(html.indexOf('<main'), html.indexOf('</main>')).matchAll(/ href="((?:\/zh-cn)?\/contact\/[^"]*)"/g)].map(([, href]) => href);
      assert.ok(links.length, `${name}: who runs a robot can ask about the host program`);
      assert.deepEqual([...new Set(links)], [`${prefix}/contact/?product=host-program#contact-form-title`], name);
    }
    const p = page(language, undefined, { url: `https://xilume.co${prefix}/contact/?product=host-program&email=DO_NOT_FORWARD#private-fragment` });
    assert.equal(p.context.hidden, false);
    assert.equal(p.productName.textContent, en ? 'The ToolIF host program' : 'ToolIF 主机程序');
    assert.equal(p.intentName.textContent, en ? 'Runs on the robot’s side' : '在机器人一侧运行');
    assert.equal(p.productLink.href, prefix + '/toolif/');
    assert.deepEqual([p.fields.product.value, p.fields.intent.value, p.fields.topic.value], ['host-program', 'host', 'selection']);
    assert.ok(p.fields.message.value.includes(en ? 'the ToolIF host program' : 'ToolIF 主机程序'));
    assert.equal(p.fields.message.value.split('\n').length, 4, 'one sentence and three lines to fill in');
    assert.equal(p.fields.email.value, '');
    assert.doesNotMatch(JSON.stringify(Object.fromEntries(Object.entries(p.fields).map(([name, field]) => [name, field.value]))), /DO_NOT_FORWARD|private-fragment|US\$/);
    for (const query of ['?product=host-program&intent=quote', '?product=host-program&intent=design', '?product=tool-design&intent=host', '?product=octant&intent=host', '?intent=host']) {
      const blank = page(language, undefined, { url: 'https://xilume.co/contact/' + query });
      assert.equal(blank.context.hidden, true, query);
      assert.equal(blank.fields.message.value, '', query);
    }
  });

  test(`${language}: unknown, inherited and ambiguous query values leave a normal blank form`, () => {
    for (const query of ['', '?intent=samples', '?product=unknown', '?product=__proto__', '?product=constructor',
      '?product=toString', '?product=%3Cscript%3E', '?product=XL1326-A', '?product=xl1326-a&intent=unknown',
      '?product=octant&intent=__proto__', '?product=octant&intent=', '?product=octant&product=xe826',
      '?product=octant&intent=quote&intent=samples']) {
      const p = page(language, undefined, { url: 'https://xilume.co/contact/' + query });
      assert.equal(p.context.hidden, true, query);
      assert.equal(p.fields.message.value, '', query);
      assert.equal(p.fields.product.value, '', query);
      assert.equal(p.fields.intent.value, '', query);
    }
  });

  test(`${language}: restored drafts and custom topic survive prefill, catalog is optional`, () => {
    for (const draft of ['An existing project question', '  ', '\nKeep all lines\n']) {
      const initialFields = { message: draft, email: 'existing@example.invalid', name: 'Existing Name', topic: 'support' };
      const p = page(language, undefined, { url: 'https://xilume.co/contact/?product=xl1326-a&intent=samples', initialFields, catalog: false });
      p.expectPreserved(initialFields);
      assert.equal(p.context.hidden, false);
      assert.equal(p.fields.product.value, 'xl1326-a');
    }
    const p = page(language, undefined, { url: 'https://xilume.co/contact/?product=xe826&intent=integration', catalog: false, initialFields: { topic: 'support' } });
    assert.equal(p.fields.topic.value, 'support', 'a restored non-default topic is preserved');
    assert.ok(p.fields.message.value.includes('XE826'));
    assert.doesNotMatch(p.fields.message.value, /US\$/);
  });
}

(async () => {
  for (const { name, run } of tests) {
    await run();
    console.log(`PASS ${name}`);
  }
  console.log(`Passed ${tests.length} contact form scenarios (offline; no email sent).`);
})().catch(error => { console.error(error); process.exitCode = 1; });
