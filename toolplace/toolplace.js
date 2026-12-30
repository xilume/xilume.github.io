/* ToolPlace: what moves on every page of the shop. Loaded after site.js (the order: XLOrder) and arm-draw.js (XLArmDraw).
   A page is whole without this file: links lead on, and the cart says what to do. With it:

     [data-buy]       the buying control of a tool: "Add to cart", then − 1 +. Kept in step with the order on every page
     [data-in-cart]   a line that says how many of the tool named in it are in the cart
     [data-cart]      the cart: the arm, the base on it, the tools on the base. panel (in the page), sheet (over the page), order (wide)
     [data-steps]     the four steps: what was chosen, which step is done
     [data-say]       the one live region; XLToolPlace.say(text) speaks through it
     [data-open]      opens a dialog (core.dialog), the cart, or a part that is a sheet on a phone. [data-close] closes
     [data-pick]      buttons of which one is pressed, or several: fires xl-pick { name, value, values }.
                      XLToolPlace.pick(group, values) presses them from a script, XLToolPlace.counts(group, { value: n }) writes their numbers
     [data-stepper]   a quantity that stands alone: fires xl-qty { value }
     [data-order]     a quantity of Basalt ("base") or Lumi ("lumi") in a page: it shows and changes what the order holds.
                      While the order has no base it counts by itself and fires xl-qty, like [data-stepper]
     [data-picked]    the chosen filters; XLToolPlace.chips(element, items) writes them, a click fires xl-chip { key, value } or { all }
     [data-fold]      "More" at a row of values that keeps one line
     [data-menu]      the small menu of a long page: marks the section one is reading, the first one at the top of the page
     .tpsearch        the search field of the bar: its ×, its short placeholder on a phone, the words of ?q=, the words the empty field offers

   One global: XLToolPlace = { say, t, sync, open, close, openCart, chips, pick, counts, render, thumb, armName, unbroken, esc, nb }.
   The texts stand in the page (<script id="tp-words">, written by core.page), so a text is changed in core.py and nowhere else.
   Storage, the network, XLOrder and XLArmDraw may each be missing: nothing here stops then.
   Three marks on <html> are set in the head of the page (core.EARLY), before the first paint, and kept here: tp-arm (an arm is chosen), tp-no
   (Basalt does not support it: the buying controls are quiet) and tp-wait (the page shows an order: cart and steps are seen once they are filled). */
(() => {
  'use strict';
  const doc = document, html = doc.documentElement, body = doc.body, main = doc.querySelector('.tp > main');
  if (!main || window.XLToolPlace) return;
  const zh = /^zh/i.test(html.lang), home = (zh ? '/zh-cn' : '') + '/toolplace/';
  const $ = (sel, root) => (root || doc).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || doc).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nb = (s) => String(s).replace(/(\d) (kg|mm|g|V|A|W|N|s|%)(?!\w)/g, '$1\u00a0$2');          /* a figure and its unit stay on one line */
  const firm = (s) => nb(s).replace(/(\d) × (?=M?\d)/g, '$1\u00a0×\u00a0').replace(/\bISO (?=\d)/g, 'ISO\u00a0');          /* and so do a pattern of holes and the name of a standard */
  const BASALT = '/images/basalt/basalt-side-day-160.webp';
  /* the empty sheet of A4 where a cover is missing: the same drawing as core.SHEET */
  const SHEET = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="M5.5 67.9 33.7 46.8 93.1 63.2 71.7 92.7Z"/></svg>';
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)'), wide = window.matchMedia('(min-width: 1040px)'), phone = window.matchMedia('(max-width: 699px)');
  html.classList.add('tpjs');

  /* ---------- words ---------- */
  let W = {};
  try { W = JSON.parse($('#tp-words').textContent) || {}; } catch { /* a page without its words says less and does the same */ }
  const t = (key, values) => {
    let text = typeof W[key] === 'string' ? W[key] : '';
    for (const k in values || {}) text = text.split('{' + k + '}').join(values[k]);
    return zh && values ? text.replace(/([\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])/g, '$1') : text;          /* 已选节卡 Zu7: no space between two Chinese characters */
  };
  const write = (el, value) => { if (el.textContent !== String(value)) el.textContent = value; };          /* what does not change is not written, so nothing is read out again */
  /* English has a form for one: the key that ends with _1 */
  const many = (key, n, values) => t(n === 1 && W[key + '_1'] ? key + '_1' : key, Object.assign({ n }, values));

  /* ---------- the order, and what the browser keeps for one visit ---------- */
  const EMPTY = { v: 1, arm: null, base: null, items: [], want: [] };
  const order = () => { try { return window.XLOrder.get() || EMPTY; } catch { return EMPTY; } };
  const keeps = (() => { try { const s = window.localStorage; s.setItem('xl-check', '1'); s.removeItem('xl-check'); return true; } catch { return false; } })();
  const kept = () => { try { return window.XLOrder.kept() !== false; } catch { return true; } };          /* false: the browser refused the last change */
  /* the tools that wait for arm and base, named in words with their quotation marks; '' for none */
  const names = (tools) => { try { return window.XLOrder.waiting(zh ? 'zh' : 'en', tools || []); } catch { return ''; } };
  const session = (() => { try { const s = window.sessionStorage; s.getItem('tp-say'); return s; } catch { return null; } })();
  const remember = (key, value) => { try { session.setItem(key, JSON.stringify(value)); } catch { /* not kept */ } };
  const peek = (key) => { try { return JSON.parse(session.getItem(key)); } catch { return null; } };
  const recall = (key) => { const value = peek(key); try { session.removeItem(key); } catch { /* nothing was kept */ } return value; };

  const nameOf = (tool) => (zh ? tool.zh : tool.en) || tool.slug;
  /* a short part such as B601-DM does not break at its hyphen. A longer one may, so that the model keeps to its two lines */
  const unbroken = (name) => String(name).replace(/\S+/g, (part) => (part.length < 10 ? part.replace(/-/g, '\u2011') : part));
  const armName = (arm) => (!arm ? '' : arm.own ? arm.model : `${(zh ? arm.zh || arm.maker : arm.maker) || ''} ${arm.model}`.trim());
  const armKey = (arm) => (!arm ? '' : arm.own ? 'own ' + arm.model : arm.id);
  const flange = (arm) => {
    if (arm && arm.own && arm.flange === 'other') return t('flange_other');
    try { return window.XLOrder.flange(arm, zh ? 'zh' : 'en').replace(/-/g, '\u2011'); } catch { return ''; }          /* the words of a hole pattern stand in site.js alone */
  };
  const count = (o) => o.items.reduce((sum, item) => sum + item.qty, 0);

  /* ---------- the message after an action ---------- */
  const toast = $('.toast[data-say]');          /* hidden fields of the forms carry data-say as well */
  let sayTimer = 0, said = null, used = null;          /* used: where the control stood that was pressed last */
  /* the message stands at the lower edge. Would it lie over the control that was just pressed, or over any other buying control, it stands under
     the bar of the shop, unless it covers more of them there. A buying control is also the choice of the base and a quantity */
  const aside = () => {
    toast.style.top = toast.style.bottom = '';
    if (toast.closest('dialog') || toast.classList.contains('is-heard')) return;
    const bar = $('.tpbar'), spots = $$('.buy, [data-choose], [data-order]', main).filter((buy) => !buy.closest('.cartbar')).map((buy) => buy.getBoundingClientRect());
    const over = () => {
      const a = toast.getBoundingClientRect(), hit = (b) => b.width && a.left < b.right && a.right > b.left && a.top - 8 < b.bottom && a.bottom + 8 > b.top;
      return spots.filter(hit).length + (used && hit(used) ? 99 : 0);
    };
    const below = over();
    if (!below) return;
    toast.style.top = Math.max(0, bar ? bar.getBoundingClientRect().bottom : 0) + 8 + 'px';
    toast.style.bottom = 'auto';
    if (over() >= below) toast.style.top = toast.style.bottom = '';
  };
  /* On a wide screen the cart stands beside the tools: the row that came in lights up there and a line says what to do next. A message with the same words
     would only cover the tools, so it is then for screen readers alone. At the end of the list the cart leaves the window with its column: then it is drawn */
  const beside = () => wide.matches && !!panel && !panel.closest('dialog') && panel.getBoundingClientRect().top >= 0;
  const say = (text, again, heard) => {          /* again: the page before said it already. heard: it is seen in the cart, so it is read out and not drawn */
    if (!toast || !text) return;
    const place = $('dialog.tpsheet[open]') || main;          /* over a dialog nothing else is seen or read */
    if (toast.parentNode !== place) place.appendChild(toast);
    clearTimeout(sayTimer);
    said = { text, at: Date.now(), again: again === true, heard: heard || false };
    const put = () => { toast.textContent = text; toast.classList.toggle('is-heard', heard === true); aside(); toast.classList.add('is-on'); };
    if (toast.textContent === text) { toast.textContent = ''; window.requestAnimationFrame(put); } else put();          /* the same words again are said again */
    sayTimer = setTimeout(() => {
      toast.classList.remove('is-on');
      sayTimer = setTimeout(() => { toast.textContent = ''; }, 400);
    }, Math.min(9000, 1500 + text.length * (zh ? 110 : 55)));          /* about 2 seconds for a quantity, longer for a sentence with something new in it */
  };
  /* a message that the next page cut short is said there once more, and never a third time */
  window.addEventListener('pagehide', () => { if (said && !said.again && Date.now() - said.at < 1500) remember('tp-say', [Date.now(), said.text, said.heard]); });

  /* ---------- dialogs and sheets: one <dialog>, so focus stays inside and Escape closes ---------- */
  let host = null, held = null;
  const lock = () => {
    const open = !!$('dialog.tpsheet[open]');
    if (open === html.classList.contains('tp-lock')) return;
    const gap = window.innerWidth - html.clientWidth;          /* the page must not jump when its scrollbar goes */
    html.classList.toggle('tp-lock', open);
    html.style.setProperty('--gone', open && gap > 0 ? gap + 'px' : '0px');
  };
  const show = (dialog) => {
    if (!dialog.open) { try { dialog.showModal(); } catch { dialog.setAttribute('open', ''); } }
    lock();
  };
  const done = (el) => {
    const button = host && $('.tpsheet__foot > button[data-done]', host);          /* the part itself carries data-done as well: never write into that */
    if (button && held && held.el === el) button.textContent = el.dataset.done || t('close');
  };
  const restore = () => {
    if (!held) return;
    const { el, mark } = held;
    held = null;
    if (toast && host.contains(toast)) main.appendChild(toast);
    mark.parentElement.classList.remove('tp-away');
    mark.replaceWith(el);
    host.textContent = '';
    el.dispatchEvent(new CustomEvent('xl-sheet', { bubbles: true, detail: { open: false } }));
  };
  /* el leaves its place and lies over the page until the sheet is closed */
  const sheet = (el, title, cls) => {
    if (!host) { host = doc.createElement('dialog'); main.appendChild(host); }
    if (host.open) host.close();
    restore();
    host.className = 'tpsheet' + (cls ? ' ' + cls : '');
    held = { el, mark: doc.createComment('') };
    el.before(held.mark);
    held.mark.parentElement.classList.add('tp-away');          /* a pane that held nothing else is not left standing as an empty white strip */
    if (title) {
      host.innerHTML = `<div class="tpsheet__head"><h2 id="tp-sheet-h">${esc(title)}</h2><button type="button" class="tpsheet__close" data-close aria-label="${esc(t('close'))}">×</button></div>`
        + '<div class="tpsheet__body"></div><div class="tpsheet__foot"><button type="button" class="btn-ink btn--l btn--full" data-close data-done></button></div>';
      $('.tpsheet__body', host).appendChild(el);
      host.setAttribute('aria-labelledby', 'tp-sheet-h');
      host.removeAttribute('aria-label');
      done(el);
    } else {
      host.textContent = '';
      host.appendChild(el);
      host.removeAttribute('aria-labelledby');
      host.setAttribute('aria-label', el.getAttribute('aria-label') || '');
    }
    show(host);
    el.dispatchEvent(new CustomEvent('xl-sheet', { bubbles: true, detail: { open: true } }));
  };
  const close = (dialog) => { const d = dialog || $('dialog.tpsheet[open]'); if (d && d.open) d.close(); };
  doc.addEventListener('close', (event) => {
    const d = event.target;
    if (!d.matches || !d.matches('dialog.tpsheet')) return;
    if (toast && d.contains(toast)) main.appendChild(toast);
    if (d === host && !host.open) restore();          /* not when it was opened again at once for something else */
    lock();
    used = null;
    window.requestAnimationFrame(() => { if (body.classList.contains('has-cartbar')) dock(); });
    if (toast && toast.classList.contains('is-on')) { aside(); window.requestAnimationFrame(aside); }          /* the message lies over the page again, and a filter may have moved the list */
  }, true);
  const openCart = () => {
    const el = $('[data-cart]');
    if (!el) return false;
    const kind = el.dataset.cart;
    if (el.closest('dialog[open]')) return true;
    if (kind === 'order' || (kind === 'panel' && wide.matches)) {          /* it stands in the page: go there, unless all of it is in view */
      const at = el.getBoundingClientRect(), bar = $('.tpbar');
      if (at.top < (bar ? bar.offsetHeight : 0) - 1 || at.bottom > window.innerHeight + 1) el.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
      el.focus({ preventScroll: true });
      el.classList.add('is-hit');
      setTimeout(() => el.classList.remove('is-hit'), 900);
    } else {
      sheet(el, '', 'tpsheet--cart');
      fit();
    }
    return true;
  };
  const open = (target) => {
    const el = typeof target === 'string' ? doc.getElementById(target) : target;
    if (!el) return false;
    if (el.matches('dialog')) show(el);
    else if (el.matches('[data-cart]')) return openCart();
    else sheet(el, el.dataset.sheetTitle || el.getAttribute('aria-label') || '', '');
    return true;
  };

  /* ---------- the buying control of every tool ---------- */
  const toolOf = (buy) => ({ slug: buy.dataset.buy, level: Number(buy.dataset.level), status: buy.dataset.status, en: buy.dataset.en, zh: buy.dataset.zh });
  const numbers = new Map(Object.entries(peek('tp-no') || {}));          /* item numbers this visit has seen: the order itself keeps none */
  const numberOf = (slug) => numbers.get(slug) || '';
  let asked = false;
  const learn = (o) => {
    $$('[data-buy][data-no]').forEach((buy) => { if (buy.dataset.no) numbers.set(buy.dataset.buy, buy.dataset.no); });
    const mine = {};
    o.items.forEach((item) => { if (numberOf(item.slug)) mine[item.slug] = numberOf(item.slug); });
    if (Object.keys(mine).length) remember('tp-no', mine);
    if (asked || !window.fetch || !$('[data-cart]') || o.items.every((item) => numberOf(item.slug))) return;
    asked = true;          /* once per page, and only when a number is missing */
    window.fetch('/toolplace/catalog.json').then((answer) => (answer.ok ? answer.json() : null)).then((data) => {
      const sold = ((data && data.tools) || []).filter((tool) => tool && tool.id && tool.no);
      sold.forEach((tool) => numbers.set(String(tool.id), String(tool.no)));
      if (sold.length) leave(sold);
      sync();
    }).catch(() => { /* the cart shows the tools without their numbers */ });
  };
  /* a cart can be older than the shop: a tool that was taken down goes out of it, and a line says so. order.js does the same on the order page */
  const leave = (sold) => {
    const o = order(), gone = o.items.concat(o.want).filter((item) => !sold.some((tool) => tool.id === item.slug));
    if (!gone.length) return;
    gone.forEach((tool) => window.XLOrder.put(tool, 0));
    say(t(gone.length > 1 ? 'gone_all' : 'gone', { name: window.XLOrder.waiting(zh ? 'zh' : 'en', gone) }));
  };
  let once = {};          /* lines the cart shows one time: { first: true } or { waited: name } */
  let fresh = '';          /* the tool that just arrived, or several: their rows in the cart light up once */
  const change = (tool, qty, from) => {
    const before = order(), had = before.items.find((item) => item.slug === tool.slug), now = had ? had.qty : 0, name = nameOf(tool);
    if (qty > 99) return;
    const comes = !now && qty > 0, zero = (o) => o.items.filter((item) => item.level === 0);
    once = comes && !before.items.length ? { first: true } : {};          /* set before the order changes: the cart is drawn while it does */
    fresh = comes ? tool.slug : '';
    let answer;
    try { answer = window.XLOrder.put(tool, qty); } catch { return; }
    const after = order(), lost = !kept();
    if (answer === 'arm') { window.location.href = `${home}arms/?tool=${tool.slug}`; return; }          /* that page says what happens next */
    if (answer === 'base') { window.location.href = `${home}base/`; return; }
    if (answer === 'none') {          /* why it does not go into the cart, and the page that says what one can do */
      say(t('not_now', { arm: armName(after.arm) }));
      window.location.href = `${home}base/`;
      return;
    }
    if (answer !== 'in') return;
    if (lost) say(t('storage_off'), true);          /* nobody is told "in your cart" when the next page will not know it */
    else if (!qty) {
      const lumiWent = tool.level === 0 && before.base && before.base.lumi > 0 && !before.base.lumiSet && !zero(after).length;
      say(t(lumiWent ? 'removed_lumi' : 'removed', { name }));
    } else if (comes) {
      const brought = tool.level === 0 && after.base && !after.base.lumiSet && zero(after).length === 1;
      const shares = tool.level === 0 && after.base && after.base.lumi > 0 && zero(after).length > 1;
      say(t(brought ? 'added_lumi' : shares ? 'added_share' : before.items.length ? 'added' : 'added_first', { name }), false, beside());
    } else say(qty >= 99 ? t('limit') : t('qty', { name, n: qty }), false, qty < 99 && beside());
    if (from) refocus(from);
  };
  /* the control that was used may be gone after the change: focus goes to what took its place */
  const refocus = (buy) => {
    const at = doc.activeElement;
    if (!buy.isConnected || (buy.contains(at) && at.offsetParent && !at.disabled)) return;
    const next = $('[data-add]:not([hidden])', buy) || $('.qty:not([hidden]) [data-more]:not(:disabled)', buy) || $('.qty:not([hidden]) [data-less]', buy);
    if (next) next.focus({ preventScroll: true });
  };
  const syncBuys = (o) => {
    const ready = !!(o.arm && o.base), had = new Map(o.items.map((item) => [item.slug, item.qty]));
    $$('[data-buy]').forEach((buy) => {
      const n = had.get(buy.dataset.buy) || 0, add = $('[data-add]', buy), qty = $('.qty', buy);
      if (!add || !qty || buy.closest('.cartbar')) return;          /* the bar writes its own, and must still know where the focus was */
      add.hidden = n > 0;
      qty.hidden = !n;
      write($('[data-qty]', qty), n || 1);
      $('[data-more]', qty).disabled = n >= 99 || !!(o.arm && o.arm.basalt === 'no');          /* what is in the cart stays there, and nothing more goes in while the arm has no base */
      if (ready) add.setAttribute('role', 'button'); else add.removeAttribute('role');          /* with arm and base it acts here; before that it leads to the next step */
    });
    $$('[data-in-cart]').forEach((line) => {
      const n = had.get(line.dataset.inCart) || 0;
      line.textContent = n ? t('in_cart', { n }) : '';
      line.hidden = !n;
    });
  };

  /* ---------- the four steps ---------- */
  const STEPS = ['arms/', 'base/', '', 'order/'];
  const stepsHtml = (o, own) => {
    const arm = o.arm, ok = !!arm && arm.basalt !== 'no', based = ok && !!o.base, n = count(o);
    const isDone = [!!arm, based, based && n > 0, false], isOpen = [true, !!arm, based, based];
    const first = !isDone[0] ? 1 : !isDone[1] ? 2 : own, now = own ? Math.min(first, own) : 0;
    const value = [arm ? (arm.own ? t('by_hand_model', { model: arm.model }) : arm.model) : '', based ? (o.base.lumi ? 'Basalt + Lumi' : 'Basalt') : arm && !ok ? t('no') : '', n ? t('pieces', { n }) : '', ''];
    return STEPS.map((path, i) => {
      const k = i + 1, cls = k === now ? 's-now' : isDone[i] ? 's-done' : isOpen[i] ? '' : 's-shut', link = isOpen[i] && k !== own;
      const sr = k === now ? t('step_now') : isDone[i] ? t('step_done') : isOpen[i] ? '' : t('step_shut');
      const inner = `<b>${k}</b><strong>${t('step' + k)}</strong>${value[i] ? `<em>${esc(value[i]).replace(/ yet$/, '<i class="tpsteps__yet"> yet</i>')}</em>` : ''}${sr ? `<i class="visually-hidden">${sr}</i>` : ''}`;
      return `<li${cls ? ` class="${cls}"` : ''}${k === now ? ' aria-current="step"' : ''}>${link ? `<a class="tpsteps__i" href="${home}${path}">${inner}</a>` : `<span class="tpsteps__i">${inner}</span>`}</li>`;
    }).join('');
  };
  let stepsWere = '';
  const syncSteps = (o) => {
    const nav = $('[data-steps]'), list = nav && $('ol', nav);
    if (!list) return;
    const out = stepsHtml(o, Number(nav.dataset.steps) || 0);
    if (out === stepsWere) return;
    const at = $$('a', list).indexOf(doc.activeElement);
    stepsWere = out;
    list.innerHTML = out;
    if (at >= 0) { const link = $$('a', list)[at] || $('a', list); if (link) link.focus({ preventScroll: true }); }
  };

  /* ---------- the cart: the arm, the base on it, the tools on the base ---------- */
  const noCover = new Set((body.dataset.nocover || '').split(' ').filter(Boolean));
  const thumb = (slug) => (noCover.has(slug) ? SHEET : `<img src="/images/toolplace/tools/${slug}-s.webp" alt="" width="40" height="40" loading="lazy" decoding="async">`);
  doc.addEventListener('error', (event) => {          /* a cover that is not there: the empty sheet */
    const img = event.target;
    if (img.matches && img.matches('.ti__thumb img:not([data-base])')) img.outerHTML = SHEET;
  }, true);
  const stepper = (name, n, low, bind, key, quoted) => `<span class="qty" role="group" aria-label="${esc(t(quoted ? 'qty_name' : 'qty_of', { name }))}" ${bind} data-min="${low}" data-max="99">`
    + `<button type="button" data-less data-k="${key}-" aria-label="${esc(t('less', { name }))}"${n <= low ? ' disabled' : ''}>−</button><output data-qty aria-live="off">${n}</output>`
    + `<button type="button" data-more data-k="${key}+" aria-label="${esc(t('more', { name }))}"${n >= 99 ? ' disabled' : ''}>+</button></span>`;
  const MARKS = { available: 'full', soon: 'half', planned: 'none', no: 'not' };
  const status = (key) => `<span class="status status--${MARKS[key] || 'none'}">${t(key)}</span>`;
  /* a small line of parts with a dot between them. It breaks between two parts, never inside one, and the dot
     at the break is not shown (.bits). inner: a part that the wide list of the order page shows in a column of its own */
  const bits = (parts) => `<span class="ti__small bits">${parts.filter((x) => x && x[0]).map(([text, cls]) => `<span${cls ? ` class="${cls}"` : ''}>${text}</span>`).join('')}</span>`;
  /* one row of the tree: picture, name, a small line, then quantity and "Remove" (acts).
     In the wide list of the order page status and price stand in columns of their own (c3, c4) */
  const row = (cls, attrs, pic, name, small, acts, c3, c4, after) => `<li class="ti ${cls}"${attrs}><div class="ti__row">${pic}${name}${small}`
    + `<span class="ti__c3">${c3}</span><span class="ti__c4">${c4}</span><div class="ti__acts">${acts}</div></div>${after || ''}</li>`;
  const sayRow = (cls, head, text) => `<li class="ti ${cls}"><div class="ti__row"><span class="ti__thumb${/ti--base/.test(cls) ? ' ti__thumb--base' : ''}"></span>`
    + `${head ? `<strong class="ti__name">${head}</strong>` : ''}<p class="ti__small ti__say">${esc(firm(text))}</p></div></li>`;
  const toolRow = (item, loose, lit) => {
    const name = nameOf(item), no = numberOf(item.slug) || item.no || '';
    return row(`ti--tool${lit ? ' is-new' : ''}`, ` data-item="${item.slug}"`, `<span class="ti__thumb">${thumb(item.slug)}</span>`,
      `<a class="ti__name" href="${home}${item.slug}/" data-k="a:${item.slug}"><strong>${esc(name)}</strong></a>`,
      bits([[esc(no), 'code'], [t(item.status), 'ti__in'], [t('ask_price'), 'ti__in']]),
      (loose ? `<span class="ti__x">× ${item.qty}</span>` : stepper(name, item.qty, 1, `data-order="item" data-slug="${item.slug}"`, `q:${item.slug}`, true))
      + `<button type="button" class="ti__rm" data-remove="${item.slug}" data-k="rm:${item.slug}" aria-label="${esc(t('remove_name', { name }))}">${t('remove')}</button>`,
      status(item.status), t('ask_price'));
  };
  /* the arm: its drawing, beside it what it is called, below it the figures of its maker */
  const armBlock = (arm, rail) => {
    let pic = '';
    try { pic = window.XLArmDraw.draw({ kind: arm.kind || 'cobot', axes: arm.axes, reach_mm: arm.mm, payload_kg: arm.kg }, { mode: 'stack', flangeX: 24, rail }); } catch { /* the cart names the arm without its drawing */ }
    const maker = arm.own ? t('by_hand') : (zh ? arm.zh || arm.maker : arm.maker) || '', holes = flange(arm);
    const figs = [[arm.kg && t('payload', { kg: arm.kg }), arm.mm && t('reach', { mm: arm.mm })].filter(Boolean).join(' · '),
      holes ? t('flange', { flange: holes }) : arm.own ? '' : t('flange_none')].filter(Boolean);
    return `<div class="tree__arm${pic ? '' : ' tree__arm--plain'}${rail === 'line' ? '' : ' is-open'}">${pic ? `<span class="tree__draw">${pic}</span>` : ''}`
      + `<div class="tree__armtext"><span class="tree__k">${t('step1')}</span><strong class="tree__model">${esc(unbroken(arm.model))}</strong>${maker ? `<span class="tree__d">${esc(maker)}</span>` : ''}</div>`
      + `<a class="tree__lk" href="${home}arms/" data-k="arm">${t('change')}</a>`
      + (figs.length ? `<p class="tree__d tree__figs">${figs.map((x) => `<span>${esc(firm(x))}</span>`).join('')}</p>` : '') + '</div>';
  };
  /* The panel and the sheet stand in the page as they are before an arm is chosen (no_order() in core.py). That is shown again whenever the order has no arm */
  const vacant = $('[data-cart]:not([data-cart="order"])'), blank = (part) => (vacant && $(part, vacant) ? $(part, vacant).innerHTML : ''), VACANT = [blank('.cart__body'), blank('.cart__foot')];
  /* what the cart shows for an order. kind: panel, sheet or order. flags: the lines that appear once, and the tool that just arrived */
  const cartHtml = (o, kind, flags) => {
    const arm = o.arm, list = kind === 'order', n = count(o), kinds = o.items.length, want = names(o.want), notes = [];
    const total = !n ? '' : n > kinds ? many('n_kinds', kinds, { n, k: kinds }) : many('n_tools', n);
    const go = (text, path, cls) => `<a class="${cls || 'btn-ink'} btn--l${list ? '' : ' btn--full'}" href="${home}${path}">${text}</a>`;
    const out = (inner, foot) => ({ n: total, body: inner + (notes.length ? `<div class="cart__notes">${notes.map((x) => `<p>${x}</p>`).join('')}</div>` : ''),
      foot: list && foot.startsWith('<a class="btn') ? `<div class="acts">${foot}</div>` : foot });
    const kept = () => o.items.map((item) => toolRow(item, true)).join('');
    if (flags.nostore || (!keeps && !list)) notes.push(t('storage_off'));          /* the order page says it in the line at its top */

    if (!arm) {
      const waits = want && !(list && kinds), need = waits ? esc(t('need_arm', { name: want })) : '', loose = kinds ? `<div class="tree"><ol class="tree__list tree__list--loose">${kept()}</ol></div>` : '';
      if (!list) return out((need && `<p class="cart__need">${need}</p>`) + VACANT[0] + loose, VACANT[1]);
      return out(`<div class="cart__msg">${!kinds && !waits ? `<h2>${t('o_empty_h')}</h2>` : ''}<p>${need || esc(t(kinds ? 'o_no_arm' : 'o_empty'))}</p></div>` + loose, go(t('pick_arm'), 'arms/'));
    }
    const ok = arm.basalt !== 'no', based = ok && !!o.base;
    let tree = armBlock(arm, based ? 'line' : 'dash'), rows = '';
    if (ok && arm.basalt === 'ask') rows += `<li class="ti ti--note"><p>${esc(list ? t('o_flange_ask') : arm.own ? t('flange_ask_own') : t('flange_ask'))}</p></li>`;

    if (!ok) {
      rows += sayRow('ti--base ti--stop', t('step2') + status('no'), list ? t('o_unsupported', { arm: armName(arm) }) : t('unsupported', { flange: flange(arm) || t('unpublished') })) + kept();
      if (kinds && !list) notes.unshift(t('kept'));
      return out(`<div class="tree">${tree}<ol class="tree__list is-open">${rows}</ol></div>`,
        list ? go(t('change_arm'), 'arms/') + go(t('notify'), 'base/#notify', 'btn-line') : go(t('notify'), 'base/#notify') + go(t('change_arm'), 'arms/', 'btn-line'));
    }
    if (!based) {
      rows += sayRow('ti--base ti--ghost', t('step2'), want && !(list && kinds) ? t('need_base', { name: want }) : list ? t('o_no_base', { arm: armName(arm) }) : t('no_base')) + kept();
      return out(`<div class="tree">${tree}<ol class="tree__list is-open">${rows}</ol></div>`, go(t('pick_base'), 'base/'));
    }

    const electric = o.items.filter((item) => item.level > 0), plain = o.items.filter((item) => item.level === 0), lumi = o.base.lumi, lit = (item) => [].concat(flags.fresh || []).includes(item.slug);
    const plate = arm.basalt === 'plate';          /* it goes on the flange before Basalt, one for each: the number is that of Basalt */
    if (plate) rows += row('ti--base ti--plate', '', `<span class="ti__thumb ti__thumb--base ti__thumb--plate" aria-hidden="true"><span class="lumi">${t('plate_block')}</span></span>`,
      `<strong class="ti__name">${t('plate_name')}</strong>`, bits([[t('soon'), 'ti__in'], [t('ask_price'), 'ti__in'], [t('plate_each')]]),
      `<span class="ti__x">× ${o.base.qty}</span>`, status('soon'), t('ask_price'));
    rows += row('ti--base', '', `<span class="ti__thumb ti__thumb--base"><img data-base src="${BASALT}" alt="" width="48" height="44" decoding="async"></span>`,
      '<strong class="ti__name">Basalt</strong>', bits([[t('ask_price'), 'ti__in'], [t('each_arm')]]),
      stepper('Basalt', o.base.qty, 1, 'data-order="base"', 'base', false), '', t('ask_price'));
    rows += electric.map((item) => toolRow(item, false, lit(item))).join('');
    if (lumi || plain.length) {
      const why = !lumi ? t('lumi_zero') : list ? '' : plain.length === 1 && !o.base.lumiSet ? t('lumi_added', { name: nameOf(plain[0]) }) : plain.length > 1 ? t('lumi_share') : '';
      rows += row(`ti--lumi${lumi ? '' : ' ti--ghost'}${plain.length ? ' ti--kids' : ''}`, '', '<span class="ti__thumb ti__thumb--lumi" aria-hidden="true"><span class="lumi">Lumi</span></span>',
        '<strong class="ti__name">Lumi</strong>', bits([[t('soon'), 'ti__in'], [t('ask_price'), 'ti__in']]),
        stepper('Lumi', lumi, 0, 'data-order="lumi"', 'lumi', false), status('soon'), t('ask_price'),
        (why ? `<p class="ti__note${lumi ? '' : ' cart__warn'}">${esc(why)}</p>` : '')
        + (plain.length ? `<ol class="tree__sub${lumi ? '' : ' is-open'}">${plain.map((item) => toolRow(item, false, lit(item))).join('')}</ol>` : ''));
    }
    if (!kinds) rows += sayRow('ti--none ti--ghost', '', t(list ? 'o_alone' : kind === 'panel' && wide.matches ? 'no_tools' : 'no_tools_shop'));
    tree += `<ol class="tree__list">${rows}</ol>`;

    if (list) {
      if (plate || lumi > 0 || o.items.some((item) => item.status !== 'available')) notes.unshift(t('o_note'));
      return out(`<div class="tree">${tree}</div>`, `<a class="tlink" href="${home}">${t('back_shop')}</a>`);
    }
    if (o.items.some((item) => item.status === 'planned')) notes.unshift(`<span class="status status--none">${t('planned_line')}</span>`);
    if (plate || lumi > 0 || o.items.some((item) => item.status === 'soon')) notes.unshift(`<span class="status status--half">${t('soon_cart')}</span>`);
    if (flags.waited && kinds) notes.unshift(esc(t('waited_line', { name: flags.waited })));
    else if (flags.first && kinds) notes.unshift(t('first_tool'));
    return out(`<div class="tree">${tree}</div>`, `<p class="cart__sum"><span>${t('total')}</span><strong>${t('ask_price')}</strong></p>${go(t('to_order'), 'order/', 'btn-buy')}`
      + (kinds ? '' : `<p class="cart__fine">${t('basalt_alone')}</p>`) + `<p class="cart__fine">${t('fine')}</p>`);
  };
  /* The panel is never taller than the room under it, so that its last line stays in view. An order that is longer than the panel as it stands
     at the top of the page (is-tight) shows the arm as one line that stays above the list: its drawing is there as a whole or not at all. That is
     decided when the order or the window changes (anew) and never while the page scrolls, so nothing jumps. is-more: the list goes on below */
  const panel = $('[data-cart="panel"]'), panelBody = panel && $('.cart__body', panel);
  const goesOn = () => panel.classList.toggle('is-more', panelBody.scrollHeight - panelBody.scrollTop - panelBody.clientHeight > 4);
  if (panelBody) panelBody.addEventListener('scroll', goesOn, { passive: true });
  const fit = (anew) => {
    if (!panelBody) return;
    const loose = !wide.matches || !!panel.closest('dialog');
    const room = (top) => (loose ? '' : Math.max(220, Math.round(window.innerHeight - Math.max(top, 0) - 12)) + 'px');
    const set = (height) => { if (panel.style.maxHeight !== height) panel.style.maxHeight = height; };
    if (anew) {
      panel.classList.remove('is-tight');
      if (!loose) {
        set(room((panel.closest('.tpcols') || panel).getBoundingClientRect().top + window.scrollY));
        panel.classList.toggle('is-tight', !!$('.tree__arm', panelBody) && panelBody.scrollHeight > panelBody.clientHeight + 1);
      }
    }
    set(room(panel.getBoundingClientRect().top));
    goesOn();
  };
  const fill = (el, out, live) => {
    const inner = $('.cart__body', el), foot = $('.cart__foot', el), head = $('[data-cart-n]', el);
    if (!inner || !foot) return;
    const at = live && el.contains(doc.activeElement) ? doc.activeElement : null, key = (at && at.dataset.k) || '';
    const place = at ? $$('.ti[data-item]', el).indexOf(at.closest('.ti[data-item]')) : -1, top = inner.scrollTop;
    if (head) head.textContent = out.n;
    inner.innerHTML = out.body;
    foot.innerHTML = out.foot;
    inner.scrollTop = top;
    if (!key) return;          /* focus stays on the control that was used, or goes to its neighbour, or to the cart */
    const all = $$('[data-k]', el), same = all.find((x) => x.dataset.k === key && !x.disabled);
    const twin = /[+-]$/.test(key) ? all.find((x) => x.dataset.k.slice(0, -1) === key.slice(0, -1) && !x.disabled) : null;
    const near = place >= 0 ? $$('.ti[data-item] .ti__rm', el) : [];
    (same || twin || near[Math.min(place, near.length - 1)] || el).focus({ preventScroll: true });
  };
  let cartWas = '';
  const syncCart = (o) => {
    const el = $('[data-cart]');
    if (!el) return;
    const out = cartHtml(o, el.dataset.cart, Object.assign({ fresh }, once)), mark = [out.n, out.body, out.foot].join('\u0000');
    if (mark !== cartWas) {
      const cols = el.closest('.tpcols');
      cartWas = mark;
      if (cols) cols.style.minHeight = cols.offsetHeight + 'px';          /* while the cart is measured the page does not get shorter: it would move */
      fill(el, out, true);
      fit(true);
      if (cols) cols.style.minHeight = '';
      const lit = $('.ti.is-new', el), inner = $('.cart__body', el), lid = el.classList.contains('is-tight') ? $('.tree__arm', el).offsetHeight : 0;
      if (lit && inner.scrollHeight > inner.clientHeight) {          /* the tool that arrived is shown, inside the cart only */
        const a = lit.getBoundingClientRect(), b = inner.getBoundingClientRect();
        if (a.bottom > b.bottom) inner.scrollTop += a.bottom - b.bottom + 8; else if (a.top < b.top + lid) inner.scrollTop -= b.top + lid - a.top + 8;
      }
    }
    fresh = '';
    fit();
  };
  /* on a phone: a bar at the lower edge with the arm, the count and the next step */
  let bar = null;
  const barWas = ['', ''];
  const ownBuy = $('[data-toolbuy] [data-buy]');          /* the page of one tool */
  /* While the buying control of that page is in view, between the bar of the shop and the lower edge, the bar at the lower edge is away: the same gold
     button does not stand twice on one screen. It stays while the keyboard is in it */
  let ownSeen = !!ownBuy && 'IntersectionObserver' in window;          /* taken as in view until the observer has looked: the bar comes, it never goes away again at once */
  const keyIn = () => { const at = doc.activeElement; if (!bar.contains(at)) return false; try { return at.matches(':focus-visible'); } catch (e) { return true; } };          /* a browser of 2020 does not know the word */
  const dock = () => { if (bar && !keyIn() && !$('dialog.tpsheet[open]')) bar.hidden = ownSeen; };          /* not under the open cart: the focus goes back to the button that opened it */
  if (ownSeen) {
    new IntersectionObserver((seen) => { ownSeen = seen[seen.length - 1].isIntersecting; if (body.classList.contains('has-cartbar')) dock(); }, { rootMargin: '-64px 0px -64px 0px', threshold: 0.6 }).observe(ownBuy.parentNode);
  }
  const syncBar = (o) => {
    const on = !!($('[data-cart][data-cartbar]') && o.arm);
    if (!on) { if (bar) bar.hidden = true; body.classList.remove('has-cartbar'); return; }
    if (!bar) {
      bar = doc.createElement('div');
      bar.className = 'cartbar';
      bar.innerHTML = `<button type="button" class="cartbar__open" data-cart-open aria-haspopup="dialog"><strong></strong><span>${t('open_cart')}</span></button><span class="cartbar__next" data-next></span>`;
      main.appendChild(bar);
      bar.addEventListener('focusout', () => window.requestAnimationFrame(() => { if (body.classList.contains('has-cartbar')) dock(); }));          /* it stayed for the keyboard only */
    }
    const n = count(o), ok = o.arm.basalt !== 'no', at = '\u0001';
    /* the first line: a long model is cut with an ellipsis, the count or the word behind it always stands whole */
    const [lead, tail] = (!ok ? `${at} · ${t('no')}` : n ? many('bar_tools', n, { model: at }) : o.base ? `${at} · Basalt` : at).split(at);
    const label = tail === undefined ? esc(lead) : `${esc(lead)}<i class="cartbar__m">${esc(o.arm.model)}</i>${tail && `<i class="cartbar__w">${esc(tail).replace(/^ · /, '<i class="cartbar__s"> · </i>')}</i>`}`;
    /* on the page of a tool the bar puts this tool into the cart; once it is in, and on every other page, it leads to the order */
    const mine = ok && o.base && ownBuy && !o.items.some((item) => item.slug === ownBuy.dataset.buy);
    const next = mine ? ownBuy.outerHTML : !ok ? `<a class="btn-line btn--l" href="${home}arms/">${t('change_arm')}</a>` : !o.base ? `<a class="btn-ink btn--l" href="${home}base/">${t('pick_base')}</a>` : `<a class="btn-buy btn--l" href="${home}order/">${t('to_order')}</a>`;
    if (label !== barWas[0]) $('strong', bar).innerHTML = barWas[0] = label;
    if (next !== barWas[1]) {
      const box = $('[data-next]', bar), had = box.contains(doc.activeElement), swap = !!$('[data-buy]', box);
      box.innerHTML = barWas[1] = next;
      if (had) $('a', box).focus({ preventScroll: true });
      if (swap) { box.classList.add('is-fresh'); setTimeout(() => box.classList.remove('is-fresh'), 600); }          /* the second tap of a double tap must not place an order */
    }
    bar.classList.toggle('cartbar--no', !ok);
    bar.hidden = false;
    dock();
    body.classList.add('has-cartbar');
  };

  /* a quantity of Basalt or Lumi that a page shows outside the cart: once the order has a base, it shows what the order holds */
  const syncBound = (o) => {
    if (!o.base) return;
    $$('.qty[data-order="base"], .qty[data-order="lumi"]').forEach((box) => {
      if (box.closest('.cart')) return;          /* the cart draws its own */
      const lumi = box.dataset.order === 'lumi', value = lumi ? o.base.lumi : o.base.qty;
      write($('[data-qty]', box), value);
      $('[data-less]', box).disabled = value <= (lumi ? 0 : 1);
      $('[data-more]', box).disabled = value >= 99;
      if (box.contains(doc.activeElement) && doc.activeElement.disabled) ($('button:not(:disabled)', box) || box).focus();
    });
  };

  /* the browser keeps nothing: said once, in plain sight, on every page of the order. The next page would not know what was chosen here */
  const syncOff = () => {
    if ((keeps && kept()) || !$('[data-steps]') || $('.tpoff')) return;
    const line = doc.createElement('p'), mail = 'contact@xilume.co';
    line.className = 'tpoff';
    line.innerHTML = `<span>${t('storage_line', { mail: `<a class="tlink" href="mailto:${mail}">${mail}</a>` })}</span>`;
    main.before(line);
  };

  let last = order();
  const sync = () => {
    const o = order();
    html.classList.toggle('tp-arm', !!o.arm);
    html.classList.toggle('tp-no', !!o.arm && o.arm.basalt === 'no');
    learn(o);
    syncBuys(o);
    syncBound(o);
    syncSteps(o);
    syncCart(o);
    syncBar(o);
    syncOff();
    html.classList.remove('tp-wait');
    last = o;
  };
  /* what another script or another tab changed is said here, so that no page has to say it */
  window.addEventListener('xl-order', (event) => {
    const why = event.detail && event.detail.why, was = last, o = order();
    if (why === 'other tab') say(t('other_tab'));
    if (why === 'arm' && was.arm && o.arm && armKey(was.arm) !== armKey(o.arm)) {
      const tools = o.items.length > 0;          /* only what is there is called kept */
      if (o.arm.basalt !== 'no') say(t(o.base ? (tools ? 'arm_changed_both' : 'arm_changed_base') : tools ? 'arm_changed_tools' : 'arm_changed', { arm: armName(o.arm) }));
      else if (was.base) say(t(tools ? 'arm_changed_no_tools' : 'arm_changed_no', { arm: armName(o.arm) }));
    }
    const came = why === 'base' && !was.base && o.base ? was.want.filter((tool) => o.items.some((item) => item.slug === tool.slug)) : [];
    if (came.length) {
      once = { waited: names(came) };
      fresh = came.map((tool) => tool.slug);
      remember('tp-once', once);          /* the next page is the shop: its cart says it once more */
      say(t('waited', { name: once.waited }), false, beside() || 'cart');          /* 'cart': the cart of the next page shows it, where it stands beside the tools */
    } else if (why !== 'items' && why !== 'back') once = {};
    sync();
  });

  /* ---------- lists: values to press, chosen filters, rows that fold ---------- */
  const pressed = (group) => $$('button[data-value][aria-pressed="true"]', group).map((b) => b.dataset.value).filter(Boolean);
  const filterCount = (inside) => {
    const block = inside.closest('[data-sheet]');
    if (!block || !block.id) return;
    const n = $$('[data-pick]', block).reduce((sum, group) => sum + pressed(group).length, 0);
    $$(`[data-open="${block.id}"][data-filter-n]`).forEach((b) => { b.textContent = n ? t('filters_n', { n }) : t('filters'); });
  };
  const pick = (group, values) => {
    const list = [].concat(values == null ? [] : values).map(String);
    $$('button[data-value]', group).forEach((b) => b.setAttribute('aria-pressed', (b.dataset.value ? list.includes(b.dataset.value) : !list.length) ? 'true' : 'false'));
    filterCount(group);
    lead(group);
  };
  const press = (button) => {
    const group = button.closest('[data-pick]'), value = button.dataset.value, on = button.getAttribute('aria-pressed') === 'true';
    const all = $$('button[data-value]', group), none = all.find((b) => b.dataset.value === '');
    if (!group.hasAttribute('data-multi') || !value) {
      if (on && (!none || !value)) return;          /* one of them is always pressed */
      all.forEach((b) => b.setAttribute('aria-pressed', b === (on ? none : button) ? 'true' : 'false'));
    } else {
      button.setAttribute('aria-pressed', on ? 'false' : 'true');
      if (none) none.setAttribute('aria-pressed', pressed(group).length ? 'false' : 'true');
    }
    filterCount(group);
    const values = pressed(group);
    group.dispatchEvent(new CustomEvent('xl-pick', { bubbles: true, detail: { name: group.dataset.pick, value: values[0] || '', values } }));
  };
  /* the number behind the values of a group: how many one gets by choosing that value now. map: { value: n }.
     A value that gives nothing keeps its place and cannot be chosen; one that is pressed can always be released */
  const counts = (group, map) => {
    $$('button[data-value]', group).forEach((b) => {
      const n = map ? map[b.dataset.value] : null;
      if (n == null) return;
      let small = $('small', b);
      if (!small) { small = doc.createElement('small'); b.append(' ', small); }
      small.textContent = `(${typeof n === 'number' ? n.toLocaleString('en-US') : n})`;
      b.disabled = !Number(n) && b.getAttribute('aria-pressed') !== 'true';
    });
    lead(group);          /* the numbers make the values longer or shorter */
  };
  const chips = (el, items) => {
    if (!el) return;
    const list = items || [], at = $$('button', el).indexOf(doc.activeElement);
    el.innerHTML = `<span class="picked__k">${t('chosen')}</span>`
      + list.map((item) => `<button type="button" data-chip="${esc(item.key)}" data-value="${esc(item.value == null ? '' : item.value)}" aria-label="${esc(t('chip_clear', { value: item.text }))}">${esc(item.text)}</button>`).join('')
      + `<button type="button" class="picked__all" data-chip-all>${t('clear_all')}</button>`;
    el.hidden = !list.length;
    if (at < 0) return;          /* the focus was on a chip that is gone: it goes to the one in its place, or to the name of the list */
    const left = $$('[data-chip]', el), head = $('.sortbar__h', main);
    if (!left.length && head) head.tabIndex = -1;
    const next = left.length ? left[Math.min(at, left.length - 1)] : head;
    if (next) next.focus({ preventScroll: true });
  };
  /* a folded row shows one line of its values. When the chosen one stands below that line, it comes first, so that the row says what is chosen */
  const lead = (inside) => {
    const line = inside.closest('.frow--more'), values = line && $('.frow__v', line), on = values && $('.fval[aria-pressed="true"]', values);
    if (!values) return;
    line.classList.remove('is-led');
    if (!on || !on.dataset.value || line.classList.contains('is-open')) return;
    if (on.getBoundingClientRect().top - values.getBoundingClientRect().top + values.scrollTop < values.clientHeight - 4) return;
    line.classList.add('is-led');
    values.scrollTop = 0;
  };
  const folds = () => $$('.frow--more').forEach((line) => {
    const values = $('.frow__v', line), button = $('[data-fold]', line);
    if (!values || !button || line.classList.contains('is-open') || !values.offsetParent) return;
    button.hidden = values.scrollHeight <= values.clientHeight + 2;          /* a row that has room for all its values needs no "More" */
  });

  /* the keyboard scrolls a folded row to the value it reaches. When it has gone through, the row shows its first line again, with what is chosen */
  doc.addEventListener('focusout', (event) => {
    const values = event.target.closest && event.target.closest('.frow--more:not(.is-open) .frow__v');
    if (values && !values.contains(event.relatedTarget)) values.scrollTop = 0;
  });

  /* ---------- quantities ---------- */
  const stepFree = (box, by) => {
    const out = $('[data-qty]', box), low = Number(box.dataset.min) || 0, high = Number(box.dataset.max) || 99;
    const value = Math.min(high, Math.max(low, (Number(out.textContent) || 0) + by)), field = $('input', box);
    out.textContent = value;
    if (field) field.value = value;
    $('[data-less]', box).disabled = value <= low;
    $('[data-more]', box).disabled = value >= high;
    if (doc.activeElement && doc.activeElement.disabled) ($('button:not(:disabled)', box) || box).focus();
    box.dispatchEvent(new CustomEvent('xl-qty', { bubbles: true, detail: { value } }));
  };
  const stepOrder = (box, by) => {
    const o = order(), bind = box.dataset.order;
    if (bind === 'item') {
      const item = o.items.find((x) => x.slug === box.dataset.slug);
      if (item) change(item, item.qty + by);
      return;
    }
    const tell = (value) => say(t('qty_plain', { name: bind === 'lumi' ? 'Lumi' : 'Basalt', n: value }));
    if (!o.base) {          /* nothing is chosen yet: the page counts, and reads the number when the base is chosen */
      if (box.closest('.cart')) return;
      stepFree(box, by);
      tell($('[data-qty]', box).textContent);
      return;
    }
    const value = (bind === 'lumi' ? o.base.lumi : o.base.qty) + by;
    if (value > 99 || value < (bind === 'lumi' ? 0 : 1)) return;
    once = {};
    try { if (bind === 'lumi') window.XLOrder.setBase(o.base.qty, value); else window.XLOrder.setBase(value); } catch { return; }
    tell(value);
  };

  /* ---------- one listener for every click ---------- */
  doc.addEventListener('click', (event) => {
    const el = event.target.nodeType === 1 ? event.target : event.target.parentElement;
    if (!el) return;
    const control = el.closest('.buy, .qty, button, a');
    used = control && control.getBoundingClientRect();
    const plain = !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    let hit;
    if (el.matches('dialog.tpsheet')) {          /* the ground behind a sheet */
      const box = el.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close(el);
      return;
    }
    if ((hit = el.closest('[data-close]'))) return close(hit.closest('dialog'));
    if (plain && (hit = el.closest('dialog.tpsheet a[href*="#"]')) && hit.pathname === window.location.pathname) return close(hit.closest('dialog'));          /* to a place on this page: the sheet lies over it */
    if ((hit = el.closest('[data-cart-link]'))) { if (plain && openCart()) event.preventDefault(); return; }
    if ((hit = el.closest('[data-cart-open]'))) return void openCart();
    if ((hit = el.closest('[data-open]'))) { if (open(hit.dataset.open)) event.preventDefault(); return; }
    if ((hit = el.closest('[data-add]'))) {
      const buy = hit.closest('[data-buy]');
      if (!buy || !plain || !window.XLOrder) return;          /* without the order the link leads to the arms */
      event.preventDefault();
      const tool = toolOf(buy), had = order().items.find((item) => item.slug === tool.slug);
      return change(tool, (had ? had.qty : 0) + 1, buy);
    }
    if ((hit = el.closest('.qty [data-less], .qty [data-more]'))) {
      const box = hit.closest('.qty'), by = hit.hasAttribute('data-more') ? 1 : -1, buy = box.closest('[data-buy]');
      if (buy) { const tool = toolOf(buy), had = order().items.find((item) => item.slug === tool.slug); return change(tool, (had ? had.qty : 0) + by, buy); }
      return box.dataset.order ? stepOrder(box, by) : stepFree(box, by);
    }
    if ((hit = el.closest('[data-remove]'))) { const item = order().items.find((x) => x.slug === hit.dataset.remove); if (item) change(item, 0); return; }
    if ((hit = el.closest('[data-pick] button[data-value]'))) return press(hit);
    if ((hit = el.closest('[data-chip], [data-chip-all]'))) {
      const detail = hit.hasAttribute('data-chip-all') ? { all: true } : { key: hit.dataset.chip, value: hit.dataset.value };
      return void hit.closest('[data-picked]').dispatchEvent(new CustomEvent('xl-chip', { bubbles: true, detail }));
    }
    if ((hit = el.closest('[data-fold]'))) {
      const on = hit.closest('.frow').classList.toggle('is-open');
      lead(hit);
      if (!hit.dataset.more) hit.dataset.more = hit.textContent;
      hit.setAttribute('aria-expanded', on ? 'true' : 'false');
      hit.textContent = on ? hit.dataset.less : hit.dataset.more;
      return;
    }
    if ((hit = el.closest('[data-search-clear]'))) {
      const input = $('input', hit.closest('form'));
      input.value = '';
      hit.hidden = true;
      input.focus();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  /* a link that acts as a button answers to the space bar as well */
  doc.addEventListener('keydown', (event) => {
    if (event.key === ' ' && event.target.matches && event.target.matches('a[data-add][role="button"]')) { event.preventDefault(); event.target.click(); }
  });

  /* ---------- the search field of the bar ---------- */
  const field = $('.tpsearch input');
  const short = () => {
    if (!field || !field.dataset.short) return;
    if (!field.dataset.long) field.dataset.long = field.placeholder;
    field.placeholder = phone.matches ? field.dataset.short : field.dataset.long;
  };
  if (field) {
    const clear = $('[data-search-clear]', field.form);
    const q = field.form.dataset.search === 'go' ? '' : (new URLSearchParams(window.location.search).get('q') || '').trim().slice(0, 80);
    if (q && !field.value) field.value = q;          /* the script of the page reads the same words and filters */
    const mark = () => { if (clear) clear.hidden = !field.value; };
    field.addEventListener('input', mark);
    mark();
    short();
    /* the empty field offers words. They close with Escape, after a choice, with the first letter, and when the focus leaves the field */
    const often = $('[data-often]', field.form);
    if (often) {
      let shut = false;
      const offer = () => { often.hidden = shut || !!field.value || doc.activeElement !== field; };
      ['focus', 'click', 'input'].forEach((kind) => field.addEventListener(kind, offer));
      field.form.addEventListener('focusout', (event) => { if (!field.form.contains(event.relatedTarget)) often.hidden = true; });
      field.form.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || often.hidden) return;
        event.preventDefault();
        shut = true;
        field.focus();
        offer();
        shut = false;
      });
      often.addEventListener('mousedown', (event) => event.preventDefault());          /* the field keeps the focus until the click has arrived */
      often.addEventListener('click', (event) => {
        const word = event.target.closest('a');
        if (!word || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        often.hidden = true;
        if (field.form.dataset.search === 'go') return;          /* the link leads to the shop */
        event.preventDefault();
        field.value = word.textContent;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
  }

  /* ---------- the small menu of a long page ---------- */
  /* The section one reads is the last one whose head has reached the line under the bar and the menu; above the first head it is the first one.
     At the end of the page the last sections are too short to get there: then it is the one that was asked for, or the last */
  const menu = $('[data-menu]'), stops = menu ? $$('a[href^="#"]', menu).map((a) => ({ a, part: doc.getElementById(a.getAttribute('href').slice(1)) })).filter((x) => x.part) : [];
  let aim = null;
  const mark = () => {
    if (!stops.length) return;
    const tops = stops.map((x) => x.part.getBoundingClientRect().top), line = 180, sill = window.innerHeight - 40;
    let at = 0;
    tops.forEach((top, i) => { if (top <= line) at = i; });
    if (window.scrollY > 2 && window.scrollY + window.innerHeight >= html.scrollHeight - 2) {
      tops.forEach((top, i) => { if (top < sill) at = i; });
      const asked = stops.findIndex((x) => x.a === aim);
      if (asked >= 0 && asked < at && tops[asked] > 0) at = asked;
    }
    stops.forEach(({ a }, i) => {
      if ((i === at) === a.hasAttribute('aria-current')) return;
      if (i !== at) { a.removeAttribute('aria-current'); return; }
      a.setAttribute('aria-current', 'location');
      const box = menu.getBoundingClientRect(), own = a.getBoundingClientRect();          /* a narrow menu scrolls its link into view, and only then */
      if (own.left < box.left + 16 || own.right > box.right - 16) menu.scrollTo({ left: Math.max(0, menu.scrollLeft + own.left - box.left - 20), behavior: calm.matches ? 'auto' : 'smooth' });
    });
  };
  if (menu) menu.addEventListener('click', (event) => { const a = event.target.closest('a'); if (a) { aim = a; soon(); } });

  /* ---------- parts that are a sheet on a phone ---------- */
  $$('[data-sheet="phone"]').forEach((el) => {
    new MutationObserver(() => done(el)).observe(el, { attributes: true, attributeFilter: ['data-done'] });
    filterCount(el);
  });
  const onWidth = () => {
    if (held && (held.el.matches('[data-cart]') ? held.el.dataset.cart === 'panel' && wide.matches : !phone.matches)) close(host);
    short();
    folds();
    $$('.frow--more').forEach(lead);
    cartWas = '';
    sync();
  };
  [wide, phone].forEach((query) => { if (query.addEventListener) query.addEventListener('change', onWidth); else query.addListener(onWidth); });          /* Safari 13 */
  let frame = 0, sized = false;
  const soon = (event) => {
    if (event && event.type === 'resize') sized = true;
    if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; fit(sized); if (sized) $$('.frow--more').forEach(lead); sized = false; folds(); mark(); });
  };
  window.addEventListener('resize', soon);
  window.addEventListener('scroll', soon, { passive: true });

  /* for the kit page and for tests: a cart or a step line that shows a given order and is not the one of the page.
     flags: { first: true } · { waited: name } · { fresh: slug } · { nostore: true }; an item may bring its number as no */
  const render = (el, o, flags) => {
    if (!el || !o) return;
    const given = Object.assign({}, EMPTY, o);
    if (el.matches('.tpsteps')) { const list = $('ol', el); if (list) list.innerHTML = stepsHtml(given, Number(el.dataset.own) || 0); return; }
    fill(el, cartHtml(given, el.classList.contains('cart--order') ? 'order' : 'panel', flags || {}), false);
  };

  window.XLToolPlace = { say: (text) => say(text), t, sync, open, close, openCart, chips, pick, counts, render, thumb, armName, unbroken, esc, nb };
  sync();
  folds();
  mark();
  /* what belongs to the moment the visitor arrives waits until the page is really shown */
  const arrive = () => {
    const cut = peek('tp-say'), late = recall('tp-once');
    if (late && typeof late === 'object' && late.waited && order().items.length) { once = { waited: String(late.waited) }; cartWas = ''; sync(); }
    if ($('[data-steps="4"]')) recall('tp-say');          /* the order page shows the order itself: "go to order" is not said there again */
    else if (Array.isArray(cut) && Date.now() - cut[0] < 6000) setTimeout(() => { recall('tp-say'); if (!said) say(String(cut[1]), true, cut[2] === true || (cut[2] === 'cart' && beside())); }, 400);          /* who leaves before that hears it on the next page */
    if (window.location.hash === '#cart') openCart();
  };
  if (doc.prerendering) doc.addEventListener('prerenderingchange', arrive, { once: true }); else arrive();
})();
