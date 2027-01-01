/* The shop, /toolplace/: search, filters, sort, two views, and the finder for the robot arm.
   The page (scripts/toolplace/shop.py) holds the first cards as HTML and every tool as data in #shop-data. Here:
     state     search, filters, sort, view and page live in the address: ?q= use= power= status= by= mass= price= sort= view= p=
               Typing and "show more" replace the entry of the history, a filter, a sort or a view adds one: Back undoes the last choice.
     counts    the number behind a filter value says how many tools one gets by choosing it now, with the search and the other rows as they are
     drawing   a card that came with the page is used as it is; any other is filled into the frame's own card (D.card). Rows of the list view are made here
     finder    the field of the band loads /toolplace/arms/list.json when it gets the focus and leads to base/?arm=<id>
   Needs XLToolPlace (toolplace.js). XLFind, XLOrder, the network and storage may each be missing: the list still filters by plain words,
   the field of the band still leads to the library. No global name. */
(() => {
  'use strict';
  const doc = document, html = doc.documentElement, TP = window.XLToolPlace, Find = window.XLFind;
  const ready = () => html.classList.remove('shop-wait');
  let D = null;
  try { D = JSON.parse(doc.getElementById('shop-data').textContent); } catch { /* without its data the page stays as it was written */ }
  if (!TP || !D) return void ready();

  const zh = /^zh/i.test(html.lang), W = D.words, esc = TP.esc, nb = TP.nb;
  const $ = (sel, root) => (root || doc).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || doc).querySelectorAll(sel));
  const whole = new Intl.NumberFormat('en-US'), cents = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });          /* made once: making one costs more than a search */
  const figure = (n) => whole.format(n);
  const say = (key, values) => {
    let text = W[key] || '';
    for (const k in values || {}) text = text.split('{' + k + '}').join(values[k]);
    return text;
  };
  const many = (key, n, values) => say(n === 1 && W[key + '_1'] ? key + '_1' : key, Object.assign({ n: figure(n) }, values));
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, key) => (key in values ? values[key] : all));
  const make = (markup) => { const t = doc.createElement('template'); t.innerHTML = markup; return t.content.firstElementChild; };
  const soon = window.requestIdleCallback ? (work) => window.requestIdleCallback(work, { timeout: 600 }) : (work) => setTimeout(work, 60);

  /* ---------- the tools ---------- */
  const range = (value, cut) => (value == null || !cut ? 'none' : value < cut[0] ? 'lo' : value > cut[1] ? 'hi' : 'mid');
  const T = D.tools.map((r, i) => ({
    i, slug: r[0], no: r[1], en: r[2], zh: r[3], name: zh ? r[3] : r[2], does: r[4], alt: r[5], level: r[7], status: r[8], by: r[9], kg: r[10], mm: r[11], cost: r[12],
    changed: r[13], words: r[14], look: r[15],
    v: { use: r[6], power: String(r[7]), status: r[8], by: r[9], mass: range(r[10], D.mass), price: range(r[12], D.price) },
  }));
  const bySlug = new Map(T.map((r) => [r.slug, r]));
  let index = null;
  const finder = () => {
    if (!index && Find) {
      try { index = Find.tools(T.map((r) => ({ key: r.slug, name: r.en + '|' + r.zh, words: [r.words, r.no, r.level === 0 ? 'Lumi|no electricity|不用电' : ''].filter(Boolean).join('|') }))); } catch { index = null; }
    }
    return index;
  };
  /* without find.js: every word of the search has to stand in the name, the number or the words of the tool */
  const plain = (q) => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return T.filter((r) => { const hay = (r.en + '|' + r.zh + '|' + r.no + '|' + r.words).toLowerCase(); return words.every((w) => hay.includes(w)); }).map((r) => ({ key: r.slug }));
  };
  const search = (q) => { const f = finder(); try { return f ? f.find(q) : plain(q); } catch { return plain(q); } };
  const mend = (q) => { const f = finder(); try { return f ? f.near(q) : ''; } catch { return ''; } };

  /* ---------- what the page holds ---------- */
  const field = doc.getElementById('tp-q'), form = field && field.form;
  const block = doc.getElementById('filters'), quick = $('.shop__uses');
  const resultsEl = $('[data-results]'), cardsEl = $('.shop__cards'), listEl = $('[data-list]'), rowsEl = $('[data-rows]'), emptyEl = $('[data-empty]'), emptyHead = $('[data-empty-h]'), emptyWords = $('[data-empty-q]'), emptyClear = $('[data-shop-clear]'), emptyBuild = $('[data-empty-build]'), emptyElse = $('[data-empty-else]');
  const result = $('[data-result]'), chosen = $('[data-picked]'), moreEl = $('[data-more-list]'), leftEl = $('[data-left]'), endEl = $('[data-all-shown]');
  if (!block || !resultsEl || !cardsEl || !listEl || !rowsEl || !emptyEl || !result) return void ready();
  const ALL = ['use', 'power', 'status', 'by', 'mass', 'price'];
  const G = {};          /* filter -> its groups of buttons: the row of the block, and for the use the row above the products on a phone */
  ALL.forEach((key) => { const g = $(`[data-pick="${key}"]`, block); if (g) G[key] = key === 'use' && quick ? [g, quick] : [g]; });
  const KEYS = Object.keys(G);
  const sortG = $('.sortbar [data-pick="sort"]'), viewG = $('.sortbar [data-pick="view"]');
  const values = (group) => $$('button[data-value]', group).map((b) => b.dataset.value).filter(Boolean);
  const label = (group, value) => { const b = $$('button[data-value]', group).find((x) => x.dataset.value === value); return b && b.firstChild ? b.firstChild.textContent.trim() : value; };

  /* ---------- the state, and the address that holds it ---------- */
  const read = () => {
    const p = new URLSearchParams(window.location.search), s = { q: (p.get('q') || '').trim().slice(0, 80), view: p.get('view') === 'list' ? 'list' : 'cards' };
    KEYS.forEach((key) => { const v = p.get(key) || ''; s[key] = values(G[key][0]).includes(v) ? v : ''; });
    s.sort = sortG && values(sortG).includes(p.get('sort')) ? p.get('sort') : '';
    s.p = Math.max(1, Math.min(999, parseInt(p.get('p'), 10) || 1));
    return s;
  };
  let S = read();
  const links = () => $$('[data-language-link]').forEach((a) => {          /* the other language opens with the same search and filters */
    try { a.setAttribute('href', new URL(a.getAttribute('href'), window.location.href).pathname + window.location.search + window.location.hash); } catch { /* the link stays */ }
  });
  const write = (how) => {
    const p = new URLSearchParams(window.location.search);
    ['q', 'sort', 'view', 'p'].concat(ALL).forEach((key) => p.delete(key));
    if (S.q) p.set('q', S.q);
    KEYS.forEach((key) => { if (S[key]) p.set(key, S[key]); });
    if (S.sort) p.set('sort', S.sort);
    if (S.view === 'list') p.set('view', 'list');
    if (S.p > 1) p.set('p', S.p);
    const query = p.toString(), url = window.location.pathname + (query ? '?' + query : '') + (how === 'push' ? '' : window.location.hash);
    if (url !== window.location.pathname + window.location.search + window.location.hash) {
      try { window.history[how === 'push' ? 'pushState' : 'replaceState'](window.history.state, '', url); } catch { /* the page works without the address */ }
    }
    links();
  };
  /* the controls show the state: after Back and Forward, and when the page opens with an address */
  const controls = () => {
    if (field && field.value.trim() !== S.q) {
      field.value = S.q;
      const x = $('[data-search-clear]', form);
      if (x) x.hidden = !S.q;
    }
    KEYS.forEach((key) => G[key].forEach((g) => TP.pick(g, S[key] ? [S[key]] : [])));
    if (sortG) TP.pick(sortG, S.sort ? [S.sort] : []);
    if (viewG) TP.pick(viewG, [S.view]);
  };

  /* ---------- one tool as a card and as a row ---------- */
  const kgOf = (r) => (r.kg == null ? '' : nb(`${r.kg} kg`));
  const mmOf = (r) => (r.mm && r.mm.length ? nb(`${r.mm.join(' × ')} mm`) : '');
  const costOf = (r) => (r.cost == null ? W.ask_price : D.money + cents.format(r.cost).replace(/\.00$/, ''));
  const ownerOf = (r) => (r.by === 'none' ? '' : `<span class="mark">${D.by[r.by] || say('by_name', { name: esc(r.by) })}</span>`);          /* the mark with the name of the provider, where a tool has one */
  const lineOf = (r) => esc(r.does).replace(/\u200b/g, '<wbr>');          /* where a line may end: phrases() in scripts/toolplace/core.py */
  const own = (r) => ({ slug: r.slug, no: esc(r.no), en: esc(r.en), zh: esc(r.zh), level: r.level, key: r.status });
  const cardNodes = new Map($$('li.pc[data-tool]', cardsEl).map((li) => [li.dataset.tool, li])), rowNodes = new Map();
  const cardOf = (r) => {
    let li = cardNodes.get(r.slug);
    if (!li) {
      const figs = [[W.mass, kgOf(r)], [W.size, mmOf(r)]].filter((f) => f[1]).map((f) => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('');
      const pic = r.look === 1 ? fill(D.pic, { slug: r.slug, alt: esc(r.alt) }) : r.look || D.nopic;
      li = make(fill(D.card, Object.assign(own(r), {
        code: r.no ? `<span class="code">${esc(r.no)}</span>` : '', does: lineOf(r), pic, status: D.status[r.status] || '', by: ownerOf(r), seat: D.seat[r.level] || '',
        figs: figs ? `<dl class="pc__figs">${figs}</dl>` : '<div class="pc__figs"></div>', price: costOf(r),
      })));
      cardNodes.set(r.slug, li);
    }
    return li;
  };
  const rowOf = (r) => {
    let tr = rowNodes.get(r.slug);
    if (!tr) {
      const href = `${D.home}${r.slug}/`, state = D.status[r.status] || '', price = costOf(r);
      const src = r.look === 1 ? fill(D.small, { slug: r.slug }) : r.look ? (/ src="([^"]+)"/.exec(r.look) || [])[1] : '';
      const thumb = src ? `<span class="pic"><img src="${src}" width="48" height="48" alt="" loading="lazy" decoding="async"></span>` : D.nopic;
      tr = make(`<tr id="${r.slug}" data-tool="${r.slug}">`
        + `<td class="c-pic"><a href="${href}" tabindex="-1" aria-hidden="true">${thumb}</a></td>`
        + `<th scope="row" class="c-name"><span class="shop__nm"><a href="${href}">${esc(r.name)}</a>${r.no ? `<span class="code shop__no">${esc(r.no)}</span>` : ''}</span><span class="shop__does">${lineOf(r)}</span><span class="shop__meta">${state}<b>${price}</b></span></th>`
        + `<td class="c-no"><span class="code">${esc(r.no)}</span></td>`
        + `<td class="c-use">${D.cats[r.v.use] || ''}</td>`
        + `<td class="c-power">${D.levels[r.level] || ''}</td>`
        + `<td class="c-kg num">${kgOf(r) || W.none}</td>`
        + `<td class="c-mm num">${mmOf(r) || W.none}</td>`
        + `<td class="c-status">${state}</td>`
        + `<td class="c-price num">${price}</td>`
        + `<td class="c-buy">${fill(D.buy, own(r))}</td></tr>`);
      rowNodes.set(r.slug, tr);
    }
    return tr;
  };
  const put = (parent, nodes, head) => {
    const now = parent.children;
    if (now.length === nodes.length && nodes.every((node, i) => node === now[i])) return false;
    parent.replaceChildren(...(head ? nodes.slice(0, head) : nodes));
    return true;
  };

  /* ---------- search, filter, count, sort, draw ---------- */
  const collator = new Intl.Collator(zh ? 'zh-Hans-CN' : 'en', { numeric: true, sensitivity: 'base' });
  const last = (v) => (v == null ? Infinity : v);
  /* While somebody types, the rows of the first screen are drawn at once and the rest when the typing pauses: with 1,000 tools
     the layout of 48 cards is what a keystroke costs on a phone, the search itself takes about a millisecond. */
  const QUICK = window.innerWidth < 700 ? { cards: 6, list: 10 } : { cards: 12, list: 16 }, PAUSE = 120;
  let found = [], turn = 0;
  /* After a search, a filter or a sort the visitor has to see what it gave. When the head of the list lies above the lower edge of the shop bar, the
     page goes to it, at once. When it is in view, nothing moves. An open keyboard leaves half the screen of a phone: then the first tool has to stand
     in what is left. toolplace/arms.js does the same for the library. must: the head of the list has to be in view, wherever it lies */
  const headEl = $('.sortbar'), nameEl = $('.sortbar__h'), barEl = $('.tpbar');
  const toHead = (must) => {
    if (!headEl) return;
    const eye = window.visualViewport, foot = eye ? eye.offsetTop + eye.height : window.innerHeight, keyboard = !!eye && eye.height * eye.scale < window.innerHeight - 120;
    const bar = barEl ? barEl.offsetHeight : 0, head = headEl.getBoundingClientRect().top, top = resultsEl.getBoundingClientRect().top;
    const first = emptyEl.hidden ? (S.view === 'list' ? rowsEl : cardsEl).children[0] : emptyHead, hit = first ? Math.min(first.offsetHeight, 200) : 0;
    if (head >= bar - 1 && !(keyboard && top + hit > foot) && !(must && head + headEl.offsetHeight > foot)) return;
    window.scrollTo(0, window.scrollY + (bar + top - head + hit > foot ? top : head - 4) - bar);          /* the line with the number, unless the first tool then has no room */
  };
  /* home: a visitor asked for another list, by typing, Enter, a filter, a chip, a sort or "clear". Never when the page opens, on Back, or for more of the same list */
  const show = (how, typing, home) => {
    let hits = null, near = '', met = 0;          /* met: what the search alone finds */
    /* an order can hold an adapter plate, but it is not a tool, and the word plate alone finds other things */
    const plate = /转接\s*(?:板|盘|法兰|件|$)|adapt[eo]r[\s-]*(?:plate|flange)|(?:plate|flange)[\s-]*adapt[eo]r|b601(?:[\s-]*(?:dm|rs))?[\s-]*(?:plate|adapt[eo]r)|(?:plate|adapt[eo]r) for .*b601/i.test(S.q);
    if (S.q) {
      hits = plate ? [] : search(S.q);
      if (hits && !hits.length && !plate && (near = mend(S.q))) hits = search(near) || [];
    }
    const rank = hits ? new Map(hits.map((h, i) => [h.key, i])) : null;
    const on = KEYS.filter((key) => S[key]), n = {};
    KEYS.forEach((key) => { n[key] = {}; });
    const out = [];
    for (const r of T) {
      if (rank && !rank.has(r.slug)) continue;
      met += 1;
      let miss = 0, which = '';
      for (const key of on) if (r.v[key] !== S[key]) { miss += 1; which = key; if (miss > 1) break; }
      if (!miss) { out.push(r); for (const key of KEYS) n[key][r.v[key]] = (n[key][r.v[key]] || 0) + 1; }
      else if (miss === 1) n[which][r.v[which]] = (n[which][r.v[which]] || 0) + 1;          /* it would come with the other value of that one row */
    }
    const by = {
      '': (a, b) => (rank ? rank.get(a.slug) - rank.get(b.slug) : 0) || a.i - b.i,
      new: (a, b) => (a.changed < b.changed ? 1 : a.changed > b.changed ? -1 : 0) || b.i - a.i,
      mass: (a, b) => last(a.kg) - last(b.kg) || a.i - b.i,
      name: (a, b) => collator.compare(a.name, b.name) || a.i - b.i,
      price: (a, b) => last(a.cost) - last(b.cost) || a.i - b.i,
    };
    out.sort(by[S.sort] || by['']);
    found = out;

    const list = S.view === 'list', size = list ? D.rows : D.first;
    S.p = Math.max(1, Math.min(S.p, Math.ceil(out.length / size)));
    const part = out.slice(0, S.p * size), left = out.length - part.length;
    const mine = ++turn, parent = list ? rowsEl : cardsEl, nodes = part.map(list ? rowOf : cardOf), head = typing && nodes.length > QUICK[S.view] ? QUICK[S.view] : 0;
    if (head) resultsEl.style.minHeight = resultsEl.offsetHeight + 'px';          /* the page keeps its height meanwhile */
    const changed = [put(parent, nodes, head), put(list ? cardsEl : rowsEl, [])];
    if (head && changed[0]) {
      window.setTimeout(() => {
        if (mine !== turn) return;          /* a newer list is on its way */
        parent.append(...nodes.slice(head));
        resultsEl.style.minHeight = '';
        TP.sync();
      }, PAUSE);
    } else resultsEl.style.minHeight = '';
    cardsEl.hidden = list || !out.length;
    listEl.hidden = !list || !out.length;
    emptyEl.hidden = out.length > 0;
    if (!out.length) {          /* what was too much, the search or the filters, and only that is offered to be cleared */
      const base = !met && !plate && /basalt|底座/i.test(S.q);          /* the field of the shop is the largest one: some look for their arm, for the base or for the plate in it */
      if (emptyHead) emptyHead.textContent = !met ? say('empty_q', { q: S.q }) : hits ? many('empty_both', met, { q: near || S.q }) : W.empty_f;
      if (emptyWords) emptyWords.hidden = met > 0;
      if (emptyElse) emptyElse.innerHTML = met ? '' : plate ? `${W.is_plate}<br><a class="tlink" href="${D.home}arms/?base=plate">${W.see_plate}</a>` : base ? `${W.is_base}<br><a class="tlink" href="${zh ? '/zh-cn' : ''}/products/basalt/">${W.see_base}</a>` : `<a class="tlink" href="${D.home}arms/?q=${encodeURIComponent(S.q)}">${esc(say('ask_arms', { q: S.q }))}</a>`;
      if (emptyBuild) emptyBuild.hidden = plate || base || (!!hits && met > 0);          /* the tool is there, only the filters hide it */
      if (emptyClear) emptyClear.textContent = met ? W.clear_all : W.clear_search;
    }
    if (moreEl) {
      moreEl.parentNode.hidden = left <= 0;
      if (leftEl) leftEl.textContent = figure(left);
    }
    if (endEl) {
      endEl.hidden = left > 0 || S.p < 2;
      if (!endEl.hidden) endEl.textContent = say('all_shown', { n: figure(out.length) });
    }
    KEYS.forEach((key) => G[key].forEach((g) => {
      const map = {};
      values(g).forEach((value) => { map[value] = n[key][value] || 0; });
      TP.counts(g, map);
    }));
    const text = near ? say('n_near', { q: S.q, near }) : hits ? many('n_q', out.length, { q: S.q }) : on.length ? many('n_found', out.length) : many('n_all', out.length);
    if (result.textContent !== text) result.textContent = text;
    TP.chips(chosen, on.map((key) => ({ key, value: S[key], text: label(G[key][0], S[key]) })));          /* the search stands in its field, with its own × */
    block.dataset.done = many('done', out.length);
    if (changed[0] || changed[1]) TP.sync();          /* the buying controls of what was just drawn show what the cart holds */
    if (how) write(how);
    if (home) toHead();
  };
  const clear = () => { KEYS.forEach((key) => { S[key] = ''; }); S.p = 1; controls(); show('push', false, true); };          /* the filters; the search stays */
  const seek = (q) => { S.q = q; S.p = 1; controls(); show('push', false, true); };
  const enter = (i) => { const next = (S.view === 'list' ? rowsEl : cardsEl).children[i], link = next && $('.pc__name a, .c-name a', next); if (link) link.focus({ preventScroll: true }); };          /* the button that was pressed is gone: the keyboard goes on with this tool */

  doc.addEventListener('xl-pick', (event) => {
    const group = event.target, name = event.detail && event.detail.name, value = (event.detail && event.detail.value) || '';
    if (G[name] && G[name].includes(group)) {
      S[name] = value;
      G[name].forEach((g) => { if (g !== group) TP.pick(g, value ? [value] : []); });
    } else if (group === sortG) S.sort = value;
    else if (group === viewG) S.view = value === 'list' ? 'list' : 'cards';
    else return;
    S.p = 1;
    show('push', false, group !== viewG);          /* cards or rows: the same tools, and the eye is on them already */
  });
  doc.addEventListener('xl-chip', (event) => {
    const d = event.detail || {};
    if (d.all) return clear();
    if (!G[d.key]) return;
    S[d.key] = '';
    S.p = 1;
    controls();
    show('push', false, true);
  });
  doc.addEventListener('click', (event) => {
    const el = event.target.closest ? event.target.closest('[data-more-list], [data-shop-clear], [data-word]') : null;
    if (!el) return;
    if (el.hasAttribute('data-word')) { seek(el.textContent); return void enter(0); }
    if (el.hasAttribute('data-shop-clear')) { if (KEYS.some((key) => S[key]) && el.textContent === W.clear_all) clear(); else seek(''); return void enter(0); }
    const had = (S.view === 'list' ? rowsEl : cardsEl).children.length;
    S.p += 1;
    show('replace');
    enter(had);
  });
  let stepped = false;
  if (field && form) {
    const typed = () => {
      const q = field.value.trim().slice(0, 80);
      if (q === S.q) return;
      const how = S.q || stepped ? 'replace' : 'push';          /* the first letter is a step one can go back from, everything typed after it changes that step */
      stepped = true;
      S.q = q;
      S.p = 1;
      show(how, true, true);
    };
    field.addEventListener('input', (event) => { if (!event.isComposing) typed(); });          /* not while 螺丝刀 is still luo'si'dao */
    field.addEventListener('compositionend', typed);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      typed();
      if (S.q && found.length) {          /* the list was asked for: the keyboard goes on at its name, not in front of all the filters */
        toHead(true);
        if (nameEl) nameEl.focus({ preventScroll: true });
      }
      if (window.matchMedia('(max-width: 699px)').matches) field.blur();          /* the keyboard of the phone gives the products their room back */
    });
    /* while the field has the focus, the browser keeps the caret below the scroll padding of the page (toolplace.css). The field stands above it,
       in the bar, so every letter would move the page */
    ['focus', 'blur'].forEach((kind) => field.addEventListener(kind, () => { html.style.scrollPaddingTop = kind === 'focus' ? '0px' : ''; }));
  }
  window.addEventListener('popstate', () => { stepped = false; S = read(); controls(); show(''); links(); });

  /* ---------- the band: which arm, and what comes next ---------- */
  const band = () => {
    let o = null;
    try { o = window.XLOrder.get(); } catch { /* no order: the band asks for the arm */ }
    const arm = (o && o.arm) || null, no = !!arm && arm.basalt === 'no', based = !!arm && !no && !!o.base, c = html.classList;
    c.toggle('shop-arm', !!arm);
    c.toggle('shop-none', no);
    c.toggle('shop-base', based);
    c.toggle('shop-nobase', !!arm && !no && !based);
    $$('.shop__next').forEach((el) => {
      $$('[data-arm-name]', el).forEach((s) => {
        const before = s.previousSibling;
        if (zh && arm && before && before.nodeType === 3) before.data = before.data.trimEnd() + (/^[\u4e00-\u9fff]/.test(TP.armName(arm)) ? '' : ' ');          /* 已选节卡 Zu7, but 已选 UR5e */
        s.textContent = arm ? TP.armName(arm) : ''; s.classList.toggle('nw', s.textContent.replace(/[^\u0000-\u2e7f]/g, '··').length < 26);          /* IRB 6700-150/3.20 stays on one line; a Chinese character takes the room of two letters */
      });
      el.classList.toggle('is-set', !!arm);
    });
  };
  window.addEventListener('xl-order', band);

  /* ---------- the finder for the arm ---------- */
  const ask = $('[data-ask]'), input = ask && $('input', ask);
  if (ask && input) {
    const base = D.home + 'base/?arm=', library = ask.getAttribute('action');
    const common = $$('.shop__common a', ask).map((a) => ({ id: (a.getAttribute('href').split('arm=')[1] || ''), text: a.textContent }));
    const drop = doc.createElement('div');
    drop.className = 'shop__drop';
    drop.hidden = true;
    input.parentNode.appendChild(drop);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    const live = doc.createElement('p');          /* how many arms there are, or that there is none, for a screen reader: when the typing pauses, not after every letter */
    live.className = 'visually-hidden';
    live.setAttribute('role', 'status');
    ask.appendChild(live);
    let telling = 0;
    const tell = (text) => { window.clearTimeout(telling); telling = window.setTimeout(() => { if (live.textContent !== text) live.textContent = text; }, 500); };
    let arms = null, byId = new Map(), armIndex = null, asked = false, failed = false, picked = -1;
    const STATE = { y: ['full', W.yes], p: ['half', W.plate], a: ['half', W.ask], n: ['not', W.no] };
    const load = () => {
      if (asked) return;
      asked = true;
      if (!window.fetch || !Find) { failed = true; return; }
      window.fetch('/toolplace/arms/list.json').then((answer) => (answer.ok ? answer.json() : Promise.reject(new Error('list')))).then((data) => {
        const makers = data.makers || [], kinds = data.kinds || [];
        arms = (data.arms || []).map((a) => { const m = makers[a[1]] || []; return { id: a[0], maker: m[0] || '', zh: m[1] || '', model: a[2], series: a[3] || '', kind: kinds[a[4]] || '', axes: a[5] || 0, kg: a[6] || 0, mm: a[7] || 0, fit: a[8] || 'a', also: a[17] || '' }; });
        byId = new Map(arms.map((a) => [a.id, a]));
        draw();
        soon(() => {
          try {
            armIndex = Find.arms(arms.map((a) => ({
              key: a.id, model: a.model, makers: [a.maker, a.zh, a.maker === 'Universal Robots' ? 'UR' : ''].filter(Boolean), also: a.also.split('|').filter(Boolean),
              words: (D.kinds[a.kind] || []).concat([a.series, a.kg && a.kg + ' kg', a.mm && a.mm + ' mm', a.axes && a.axes + ' axes', a.axes && a.axes + '轴']).filter(Boolean).join('|'),
            })));
          } catch { failed = true; }
          draw();
          soon(learn);
        });
      }).catch(() => { failed = true; draw(); });
    };
    /* what the corrections of a misspelt model need is worked out in small parts while nothing else happens: otherwise the first typing error waits for it */
    const learn = (left) => { if (armIndex && armIndex.learn && !armIndex.learn(left && left.timeRemaining ? Math.min(12, Math.max(3, left.timeRemaining())) : 6)) soon(learn); };
    /* 'Franka Research 3', not 'Franka Robotics Franka Research 3' */
    const named = (a) => (!zh && a.model.toLowerCase().startsWith(a.maker.split(' ')[0].toLowerCase()) ? a.model : TP.armName(a));
    const option = (i, id, name) => {
      const a = byId.get(id), state = a && STATE[a.fit], figures = a ? [a.kg && `${a.kg} kg`, a.mm && `${a.mm} mm`].filter(Boolean).join(' · ') : '';
      return `<li role="option" id="shop-arm-${i}" data-id="${esc(id)}" aria-selected="false"><span><strong>${esc(name || (a ? named(a) : id))}</strong>${figures ? `<i>${nb(figures)}</i>` : ''}</span>`
        + (state ? `<span class="status status--${state[0]}">${state[1]}</span>` : '') + '</li>';
    };
    const open = (on) => {
      const list = on && $('[role="listbox"]', drop);          /* a sentence alone is not a list that has opened */
      drop.hidden = !on;
      input.setAttribute('aria-expanded', list ? 'true' : 'false');
      if (list) input.setAttribute('aria-controls', 'shop-arms'); else input.removeAttribute('aria-controls');
      if (!on) { picked = -1; input.removeAttribute('aria-activedescendant'); tell(''); }
    };
    const draw = () => {
      if (doc.activeElement !== input) return;
      const q = input.value.trim().slice(0, 80), list = (items) => `<ul role="listbox" id="shop-arms" tabindex="-1" aria-label="${esc(W.ask_list)}">${items}</ul>`;
      let hits = null, near = '', out = '', heard = '';
      if (q && armIndex) {
        try { hits = armIndex.find(q); if (hits && !hits.length && (near = armIndex.near(q))) hits = armIndex.find(near) || []; } catch { hits = null; }
      }
      if (!q || (armIndex && !hits)) {          /* nothing to search for: why the arm comes first, and the arms many people own */
        out = `<p class="shop__say shop__say--why" aria-hidden="true">${W.why}</p>` + (common.length ? `<p class="shop__k">${W.common}</p>` + list(common.map((c, i) => option(i, c.id, byId.has(c.id) ? '' : c.text)).join('')) : '');
      } else if (!armIndex) {
        if (failed) return open(false);          /* Enter leads to the library, which searches itself */
        out = `<p class="shop__say">${W.ask_wait}</p>`;
      } else if (!hits.length) {
        heard = say('ask_none', { q });
        out = `<p class="shop__say">${esc(say('ask_none', { q }))}</p><a class="shop__more" href="${library}?q=${encodeURIComponent(q)}">${W.arms}</a>`;          /* there the empty list offers to enter the arm by hand */
      } else {
        heard = near ? say('n_near', { q, near }) : many('ask_n', hits.length);
        out = (near ? `<p class="shop__say">${esc(say('n_near', { q, near }))}</p>` : '') + list(hits.slice(0, 8).map((h, i) => option(i, h.key, '')).join(''))
          + (hits.length > 8 ? `<a class="shop__more" href="${library}?q=${encodeURIComponent(near || q)}">${say('ask_all', { n: figure(hits.length) })}</a>` : '');
      }
      drop.innerHTML = out;
      input.removeAttribute('aria-activedescendant');
      open(true);
      tell(heard);
    };
    const go = (id) => { if (id) window.location.href = base + encodeURIComponent(id); };
    const move = (by) => {
      const items = $$('[role="option"]', drop);
      if (drop.hidden || !items.length) return;
      picked = (picked + by + items.length + (picked < 0 && by < 0 ? 1 : 0)) % items.length;
      items.forEach((li, i) => li.setAttribute('aria-selected', i === picked ? 'true' : 'false'));
      input.setAttribute('aria-activedescendant', items[picked].id);
      items[picked].scrollIntoView({ block: 'nearest' });
    };
    input.addEventListener('focus', () => { load(); draw(); });
    input.addEventListener('input', (event) => { if (!event.isComposing) { picked = -1; draw(); } });
    input.addEventListener('compositionend', () => { picked = -1; draw(); });
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (drop.hidden) draw(); move(event.key === 'ArrowDown' ? 1 : -1); }
      else if (event.key === 'Escape' && !drop.hidden) { event.preventDefault(); open(false); }
      else if (event.key === 'Enter' && picked >= 0 && !drop.hidden) { event.preventDefault(); go(($$('[role="option"]', drop)[picked] || {}).dataset.id); }
    });
    drop.parentNode.addEventListener('focusout', (event) => { if (!drop.parentNode.contains(event.relatedTarget)) open(false); });          /* the menu lies over the common arms below the field: it goes when the focus goes there */
    const names = $('.shop__common ul', ask);          /* one line high: the keyboard scrolls it to the arms that did not fit, and it goes back afterwards */
    if (names) names.addEventListener('focusout', (event) => { if (!names.contains(event.relatedTarget)) names.scrollTop = 0; });
    drop.addEventListener('mousedown', (event) => { if (!event.target.closest('a')) event.preventDefault(); });          /* the field keeps the focus until the click has arrived */
    drop.addEventListener('click', (event) => { const li = event.target.closest('[role="option"]'); if (li) go(li.dataset.id); });
    ask.addEventListener('submit', (event) => { if (!input.value.trim()) { event.preventDefault(); window.location.href = library; } });
  }

  /* ---------- start ---------- */
  band();
  controls();
  show('');
  links();
  ready();
  soon(finder);
  /* an old link names a tool (/toolplace/#gripper). /toolplace/#find is the catalogue itself, the browser goes there alone */
  const reach = () => {
    let target = '';
    try { target = decodeURIComponent(window.location.hash.slice(1)); } catch { /* not a name */ }
    if (!bySlug.has(target)) return;
    const at = found.indexOf(bySlug.get(target)), size = S.view === 'list' ? D.rows : D.first;
    if (at >= S.p * size) { S.p = Math.ceil((at + 1) / size); show('replace'); }          /* it lies beyond what is shown: show that far */
    const el = doc.getElementById(target);
    if (el) el.scrollIntoView();
  };
  reach();
  window.addEventListener('hashchange', () => { reach(); links(); });
})();
