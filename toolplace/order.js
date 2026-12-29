/* /toolplace/order/ and the pages after a form (/toolplace/order/sent/, /toolplace/base/sent/).
   The order itself is drawn by toolplace.js. This file writes it into the form as readable text, shows the form only when arm and base are
   chosen, and keeps the text of "copy the order" up to date. The browser sends the form; nothing is sent from here. */
(() => {
  'use strict';
  const doc = document, order = window.XLOrder, zh = /^zh/i.test(doc.documentElement.lang);
  const MARK = 'xl-sent', TIME = 'xl-sent-at', MAIL = 'xl-order-email';          /* MARK is set by forms.js when a form leaves, with the name of its page; TIME by this file, when the order leaves */
  const read = (key) => { try { return sessionStorage.getItem(key); } catch { return null; } };
  const keep = (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* not kept */ } };
  const drop = (...keys) => { try { keys.forEach((key) => sessionStorage.removeItem(key)); } catch { /* nothing was kept */ } };
  /* the mark counts for an hour: whoever goes back from the verification page, looks at the order and goes forward again has still sent it */
  const mark = () => (Date.now() - Number((read(MARK) === 'order' && read(TIME)) || Date.now()) < 3600000 ? read(MARK) : null);
  const unmark = () => drop(MARK, TIME);

  /* ---------- after sending ---------- */
  const sent = doc.querySelector('[data-sent]');
  if (sent) {
    let from = '';
    try { from = doc.referrer ? new URL(doc.referrer).hostname : ''; } catch { /* no address */ }
    /* back from the form service: this browser has just sent the form, and the page before was not one of ours */
    const back = mark() === sent.dataset.sent && (!from || from !== location.hostname);
    if (mark() === sent.dataset.sent) unmark();
    if (!back) return;
    if (order && sent.dataset.sent === 'order') order.sent();
    const title = sent.querySelector('h1');
    title.textContent = title.dataset.sentTitle;
    sent.querySelectorAll('[data-direct]').forEach((el) => { el.hidden = true; });
    sent.querySelectorAll('[data-back]').forEach((el) => { el.hidden = false; });
    return;
  }

  /* ---------- the order page ---------- */
  const form = doc.querySelector('[data-order-form]'), words = doc.getElementById('order-words');
  if (!form || !order || !words) return;
  const W = JSON.parse(words.textContent), $ = (sel) => form.querySelector(sel), copy = $('[data-copy-form]'), email = form.elements.email;
  const fill = (text, values) => Object.keys(values).reduce((all, key) => all.split(`{${key}}`).join(values[key]), text);
  /* the copied order is written here line by line; site.js only copies it */
  copy.removeAttribute('data-copy-form');

  /* the cart may be older than the shop: what was taken down goes out of it, and every tool carries the name, the level and the status of today */
  const refresh = () => {
    const o = order.get(), gone = [];
    o.items.concat(o.want).forEach((tool) => {
      const [, level, status, en, chinese] = W.tools[tool.slug] || [];
      if (!status) { gone.push(tool); order.put(tool, 0); }
      else if (level !== tool.level || status !== tool.status || en !== tool.en || chinese !== tool.zh) order.put({ slug: tool.slug, level, status, en, zh: chinese }, tool.qty);
    });
    const line = doc.querySelector('[data-gone]');
    if (gone.length && line) { line.textContent = fill(gone.length > 1 ? W.gone_all : W.gone, { name: order.waiting(zh ? 'zh' : 'en', gone) }); line.hidden = false; }
  };
  const text = () => {
    const o = order.get(), said = order.text(zh ? 'zh' : 'en');
    return {
      arm: (o.arm && o.arm.own ? W.by_hand : '') + said.arm,
      base: said.base,
      tools: o.items.map((tool) => fill(W.item, { name: (zh ? tool.zh : tool.en) || tool.slug, n: tool.qty, more: [(W.tools[tool.slug] || [])[0], W[tool.status]].filter(Boolean).join(W.comma) })).join('\n') || W.none
    };
  };
  const write = () => {
    const said = text(), lines = [['[data-o-arm]', said.arm], ['[data-o-base]', said.base], ['[data-o-tools]', said.tools]].map(([sel, value]) => {
      const field = $(sel);
      field.value = value;
      return value.includes('\n') ? `${field.dataset.say}${W.colon.trim()}\n${value}` : field.dataset.say + W.colon + value;
    });
    if (email.value.trim()) lines.push(email.labels[0].textContent.trim() + W.colon + email.value.trim());
    copy.dataset.copy = [W.head, '', ...lines, '', W.ask].join('\n');
  };
  /* Below 1040 px the field stands under the list. A bar at the lower edge leads to it, and goes as soon as the field is in view */
  const bar = doc.createElement('div');
  let ahead = false;
  bar.className = 'cartbar obar';
  bar.hidden = true;
  bar.innerHTML = `<p class="obar__sum"><strong>${W.bar_sum}</strong><span><i></i><i></i></span></p><a class="btn-buy btn--l" href="#${email.id}">${W.to_mail}</a>`;
  doc.querySelector('main').appendChild(bar);
  const dock = () => { bar.hidden = !ahead || form.hidden; doc.body.classList.toggle('has-obar', !bar.hidden); };
  bar.querySelector('a').addEventListener('click', (event) => { event.preventDefault(); email.focus({ preventScroll: true }); email.scrollIntoView({ block: 'center' }); });
  if ('IntersectionObserver' in window) {
    /* the area reaches far above the window: a jump over the field, to the end of the page or back, is a change as well */
    new IntersectionObserver((seen) => { ahead = seen[seen.length - 1].intersectionRatio < 0.9; dock(); }, { rootMargin: '100000px 0px -72px 0px', threshold: 0.9 }).observe(email);
  }
  const show = () => {
    const o = order.get(), ready = !!o.arm && o.arm.basalt !== 'no' && !!o.base;
    form.hidden = !ready;
    form.closest('.tpcols').classList.toggle('is-alone', !ready);
    dock();
    if (!ready) return;
    $('[data-sum-base]').textContent = [`Basalt × ${o.base.qty}`, o.base.lumi && `Lumi × ${o.base.lumi}`].filter(Boolean).join(W.comma);
    const n = order.count(), base = $('[data-sum-base]').textContent;
    $('[data-sum-tools]').textContent = n ? W.pieces.replace('{n}', n) : W.none;
    const [first, second] = bar.querySelectorAll('i');          /* on a narrow phone only the number of the tools has room (order.css) */
    first.textContent = n ? base + W.comma : base;
    second.textContent = n ? fill(n === 1 ? W.bar_1 : W.bar, { n }) : '';
    write();
  };
  email.addEventListener('input', write);
  /* the address is kept over a change of language and for nothing else: written when a language link is pressed, read once, deleted */
  const typed = read(MAIL);
  drop(MAIL);
  if (typed && !email.value) email.value = typed;
  doc.addEventListener('click', (event) => { if (event.target.closest && event.target.closest('[data-language-link]') && email.value.trim()) keep(MAIL, email.value.trim()); });
  refresh();
  window.addEventListener('xl-order', show);
  /* whoever opens this page anew starts another order: the mark of an earlier one goes. Not on the way back from the verification page */
  window.addEventListener('pageshow', (event) => { const way = performance.getEntriesByType('navigation')[0]; if (!event.persisted && !(way && way.type === 'back_forward')) unmark(); });
  if (window.XLForm) window.XLForm(form, [window.XLForm.email(email)], () => { write(); keep(TIME, Date.now()); });
  show();
  doc.querySelector('.orderpage').classList.add('is-on');
})();
