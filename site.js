/* Shared behaviour for every page: the language links, the small-screen menu, what the visitor picked, and copy buttons.
   No library. The header markup comes from scripts/sync-site-chrome.py. */
(() => {
  const headers = document.querySelectorAll(".site-header");
  const desktopNavigation = window.matchMedia("(min-width: 981px)");
  const isSimplifiedChinese = document.documentElement.lang.toLowerCase().startsWith("zh");

  headers.forEach((header) => {
    const inner = header.querySelector(".header-inner");
    const navigation = inner?.querySelector(":scope > nav");
    if (!inner || !navigation) return;

    /* The language links of header, menu and footer stand in the markup; here they take along the query and the
       anchor. Targets come from the page's hreflang links; pages without a Chinese version fall back to the
       Chinese downloads overview or home, without query or anchor. */
    const alternatePath = (language) => {
      const link = document.querySelector(`link[rel="alternate"][hreflang="${language}"]`);
      return link ? new URL(link.href, window.location.href).pathname : null;
    };
    const englishPath = alternatePath("en") || (isSimplifiedChinese
      ? window.location.pathname.replace(/^\/zh-cn(?=\/|$)/, "") || "/"
      : window.location.pathname);
    const chinesePath = alternatePath("zh-CN") || (isSimplifiedChinese
      ? window.location.pathname
      : window.location.pathname.startsWith("/downloads/") ? "/zh-cn/downloads/" : "/zh-cn/");
    const hasChineseAlternate = !!document.querySelector('link[rel="alternate"][hreflang="zh-CN"]');
    const languageLinks = document.querySelectorAll("[data-language-link]");
    const updateLanguageLinks = () => {
      const locationSuffix = hasChineseAlternate ? `${window.location.search}${window.location.hash}` : "";
      languageLinks.forEach((link) => {
        link.setAttribute("href", `${isSimplifiedChinese ? englishPath : chinesePath}${locationSuffix}`);
      });
    };
    updateLanguageLinks();
    window.addEventListener("hashchange", updateLanguageLinks);
    window.addEventListener("popstate", updateLanguageLinks);
    /* What somebody wrote into a form stays on its page, so the link asks first. The order keeps its one field in both languages, and a form
       with data-asks asks by itself. */
    const written = (field) => field.type !== "hidden" && !field.closest(".honey") && (field.tagName === "SELECT"
      ? [...field.options].some((option) => option.selected !== option.defaultSelected) && field.selectedIndex > 0
      : /^(checkbox|radio)$/.test(field.type) ? field.checked !== field.defaultChecked : "defaultValue" in field && field.value.trim() !== field.defaultValue.trim());
    languageLinks.forEach((link) => link.addEventListener("click", (event) => {
      const open = [...document.querySelectorAll('form[method="post"]:not([data-order-form], [data-asks])')].some((form) => [...form.elements].some(written));
      if (open && !window.confirm(isSimplifiedChinese ? "填写的内容不会带到英文页面。仍然切换语言吗？" : "What you wrote in the form does not move to the Chinese page. Change the language anyway?")) event.preventDefault();
    }));

    /* Small-screen menu. The control is a link to the footer, so it still leads to every page
       when this script does not run. */
    const button = inner.querySelector(".site-menu");
    const menu = header.querySelector(".menu");
    if (!button || !menu) return;
    const labels = isSimplifiedChinese ? ["菜单", "关闭"] : ["Menu", "Close"];
    const word = button.querySelector("span") || button;          /* beside it: the number of picked tools */
    const setMenu = (open) => {
      menu.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      word.textContent = labels[open ? 1 : 0];
      if (!open && button.dataset.said) button.setAttribute("aria-label", button.dataset.said); else button.removeAttribute("aria-label");
      document.documentElement.classList.toggle("menu-open", open);
      document.querySelectorAll("main, .site-footer").forEach((element) => { element.inert = open; });
      if (open) window.scrollTo(0, 0);
    };
    button.addEventListener("click", (event) => {
      event.preventDefault();
      setMenu(menu.hidden);
    });
    button.addEventListener("keydown", (event) => {
      if (event.key !== " ") return;
      event.preventDefault();
      setMenu(menu.hidden);
    });
    menu.addEventListener("click", (event) => {
      if (event.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || menu.hidden) return;
      setMenu(false);
      button.focus();
    });
    const handleViewport = () => { if (desktopNavigation.matches && !menu.hidden) setMenu(false); };
    if (typeof desktopNavigation.addEventListener === "function") {
      desktopNavigation.addEventListener("change", handleViewport);
    } else {
      desktopNavigation.addListener(handleViewport);
    }
  });
})();

/* On a phone the second line of navigation is longer than the screen. It starts where the current page stands in it. */
(() => {
  const here = document.querySelector(".subnav__links [aria-current]");
  if (!here) return;
  const show = () => {
    const line = here.parentElement, name = here.getBoundingClientRect(), view = line.getBoundingClientRect();
    if (name.right > view.right - 36) line.scrollLeft += name.right - view.right + 60;
  };
  show();
  window.addEventListener("load", show, { once: true });          /* once more when the typeface is there: its words are wider */
})();

/* The order: robot arm, base, tools. It is kept on the visitor's own device only, under one name for both languages, and nothing is
   sent. When the browser refuses storage, it holds until the page is left. What stands in storage is never trusted: every reading
   goes through tidy(), and what is not an order is an empty one.
     XLOrder.get()                a copy: { v, arm, base, items, want }
                                  want: the tools that wait for arm and base, a LIST of tools of the same shape as items, [] when none waits.
                                  For whoever reads it:
                                    does something wait?   order.want.length > 0   (an empty list is true in an if: never ask "if (order.want)")
                                    its name in words      XLOrder.waiting(lang), with the quotation marks: one “A”, two “A” and “B” / “A”和“B”,
                                                           more “A”, “B” and 2 more / “A”、“B”等 4 把工具, '' when none waits.
                                                           The sentence around it writes no quotation marks of its own, and its verb suits one and several
                                    is this tool among them?   order.want.some((tool) => tool.slug === slug)
                                    let one more wait      XLOrder.put(tool, 1); it joins the others, the same tool replaces itself, quantity 0 takes it out
     XLOrder.setArm(arm | null)   the base goes away without an arm, or when the arm cannot take it (basalt "no"); the tools stay.
                                  basalt "plate": an adapter plate goes between the flange and Basalt, one for each Basalt. It follows from
                                  the arm and is not kept in the order; text() names it. An order kept before 2026-12-30 says "no" for these
                                  arms: reading it puts that right
                                  false when arm is not an arm; then nothing changes
     XLOrder.setBase(qty, lumi)   0 takes the base away. lumi only when the visitor sets it by hand; until then one Lumi comes along with
                                  a tool of level 0. false without an arm that takes the base. The tools that wait go in, and their list
                                  is returned; true when none waited
     XLOrder.put(tool, qty)       "in", or where the visitor has to go first: "arm", "base", or "none" (no base for this arm). The tool
                                  then joins those that wait (want). qty 0 takes it out. false when tool is not a tool
     XLOrder.add(tool)            one more of it, same answers
     XLOrder.waiting(lang, tools) the names of the tools that wait, in words; tools: another list of tools, named in the same way
     XLOrder.flange(arm, lang)    the flange of an arm in words, also of one typed in by hand (80-6-M8 is "6 × M8 on an 80 mm circle"); '' when
                                  it is not known or when the visitor chose "other"
     XLOrder.kept()               false when the browser refused to keep the last change: it holds on this page and is gone on the next
     XLOrder.count()              pieces of tools
     XLOrder.stage()              the first step that is not done: 1 arm, 2 base, 3 tools; 4 when there are tools
     XLOrder.text(lang)           { arm, base, tools, line } in plain words
     XLOrder.sent()               empties the tools, keeps arm and base
     XLOrder.clear()              empties everything
   A change fires "xl-order" on window; detail.why is "arm" (also after clear), "base", "items", "sent", "other tab" or "back".
   Names of arms and tools are plain text: write them with textContent. */
(() => {
  const KEY = "xl-order", MOST = 99;
  const page = document.documentElement.lang;
  const isChinese = (lang) => /^zh/i.test(lang || page);
  let held = null;          /* the order as text, while the browser refuses to keep it */

  /* ---------- from anything to an order ---------- */
  const thing = (value) => (value && typeof value === "object" ? value : {});
  const words = (value) => (typeof value === "string" ? value.slice(0, 400).replace(/[\s\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 120).replace(/\p{Cs}/gu, "").trim() : "");          /* never half an emoji: addresses cannot hold it */
  const code = (value) => (typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,99}$/.test(value) ? value : "");
  const number = (value) => { const n = typeof value === "string" && value.trim() ? Number(value) : value; return typeof n === "number" && Number.isFinite(n) ? n : null; };
  const figure = (value, most) => { const n = number(value); return n > 0 && n <= most ? n : null; };
  const whole = (value, most, otherwise) => { const n = number(value); return n === null ? otherwise : Math.min(Math.max(Math.trunc(n), 0), most); };
  const one = (value, list, otherwise) => (list.includes(value) ? value : otherwise);
  /* the flange of an arm typed in by hand: its hole pattern as the visitor chose it (80-6-M8: circle, holes, thread), "other", or "" when it is not known */
  const PATTERN = /^\d{1,3}(?:\.\d)?-\d{1,2}-M\d{1,2}(?:\.\d)?$/, TAKES = /^50-[478]-M6$/;
  const patternWords = (hole) => {
    const [circle, holes, thread] = hole.split("-");
    return hole === "50-4-M6" ? { en: "ISO 9409-1-50-4-M6", zh: "ISO 9409-1-50-4-M6" } : { en: `${holes} × ${thread} on a${/^8|^1[18]$/.test(circle) ? "n" : ""} ${circle} mm circle`, zh: `${circle} mm 圆周上 ${holes} × ${thread}` };
  };
  /* a flange without an ISO name comes in two languages */
  const flange = (value) => { const en = words(thing(value).en), zh = words(thing(value).zh); return en || zh ? { en: en || zh, zh: zh || en } : words(value); };

  /* the arms with an adapter plate, by their id: PLATES in scripts/toolplace/armdata.py, compared by scripts/test-toolplace.py */
  const PLATED = ["seeed-rebot-arm-b601-dm", "seeed-rebot-arm-b601-rs"];
  const armOf = (value) => {
    const a = thing(value), model = words(a.model), answers = ["yes", "no", "ask"];
    if (!model) return null;
    if (a.own === true) {
      const hole = typeof a.flange === "string" && PATTERN.test(a.flange) ? a.flange : one(a.flange, ["other"], "");
      return { own: true, model, flange: hole, kg: figure(a.kg, 5000), basalt: one(a.basalt, answers, hole ? (TAKES.test(hole) ? "yes" : "no") : "ask") };
    }
    return code(a.id) ? { id: a.id, maker: words(a.maker), zh: words(a.zh), model, kind: words(a.kind), axes: figure(a.axes, 50), kg: figure(a.kg, 10000), mm: figure(a.mm, 20000),
      flange: flange(a.flange), basalt: PLATED.includes(a.id) ? "plate" : one(a.basalt, [...answers, "plate"], "ask") } : null;
  };
  const toolOf = (value, qty) => {
    const t = thing(value), slug = code(t.slug), en = words(t.en), zh = words(t.zh);
    return slug ? { slug, qty: whole(qty, MOST, 1), level: whole(t.level, 2, 2), status: one(t.status, ["available", "soon", "planned"], "planned"), en: en || zh || slug, zh: zh || en || slug } : null;
  };
  const toolsOf = (value) => {
    const tools = [], seen = new Set();
    for (const entry of Array.isArray(value) ? value : []) {
      const tool = toolOf(entry, thing(entry).qty);
      if (tool && tool.qty && !seen.has(tool.slug)) { seen.add(tool.slug); tools.push(tool); }
    }
    return tools;
  };
  const tidy = (value) => {
    const o = thing(value), arm = armOf(o.arm), items = toolsOf(o.items);
    const b = thing(o.base), qty = arm && arm.basalt !== "no" && b.id === "basalt" ? whole(b.qty, MOST, 0) : 0, byHand = b.lumiSet === true;
    const base = qty ? { id: "basalt", qty, lumi: byHand ? whole(b.lumi, MOST, 0) : Number(items.some((tool) => tool.level === 0)), lumiSet: byHand } : null;
    return { v: 1, arm, base, items, want: base ? [] : toolsOf([].concat(o.want)) };          /* an earlier version kept one tool, not a list */
  };

  /* ---------- keeping it ---------- */
  const load = () => {
    let text = held;
    try {
      if (text === null) text = window.localStorage.getItem(KEY);
      const order = JSON.parse(text);
      return tidy(thing(order).v === 1 ? order : null);
    } catch { return tidy(null); }
  };
  const save = (order, why) => {
    const text = JSON.stringify(tidy(order));
    if (text === JSON.stringify(load())) return;          /* nothing changed, nobody is told */
    const keep = () => { try { window.localStorage.setItem(KEY, text); held = null; return true; } catch { return false; } };
    /* a full storage often takes the new order once the old one is gone, and an old order must not come back on the next page */
    if (!keep()) { try { window.localStorage.removeItem(KEY); } catch { /* it takes nothing at all */ } if (!keep()) held = text; }
    tell(why);
  };
  const tell = (why) => { show(); window.dispatchEvent(new CustomEvent("xl-order", { detail: { why } })); };

  const count = () => load().items.reduce((sum, tool) => sum + tool.qty, 0);
  /* the number on every [data-count]. A link that carries one says the number in words as well */
  const show = () => {
    const pieces = count(), chinese = isChinese();
    document.querySelectorAll("[data-count]").forEach((badge) => {
      const link = badge.closest("a"), menu = link && link.classList.contains("site-menu");
      badge.textContent = "";
      const written = link && link.textContent.replace(/\s+/g, " ").trim();
      const name = menu ? (chinese ? "菜单" : "Menu") : written || (chinese ? "购物车" : "Cart");
      badge.textContent = pieces;
      badge.hidden = !pieces;
      if (!link) return;
      const cart = /cart|购物车/i.test(name);          /* "Cart, 2 tools", but "Menu, 2 tools in the cart" */
      const said = pieces ? (chinese ? `${name}，${cart ? "" : "购物车里有 "}${pieces} 把工具` : `${name}, ${pieces} ${pieces === 1 ? "tool" : "tools"}${cart ? "" : " in the cart"}`)
        : cart && link.hasAttribute("data-cart-link") ? (chinese ? `${name}，没有工具` : `${name}, no tools`) : "";          /* the cart of the shop says that it is empty */
      if (menu) link.dataset.said = said;          /* the open menu says "Close" */
      if (said && link.getAttribute("aria-expanded") !== "true") link.setAttribute("aria-label", said);
      else if (!written) link.setAttribute("aria-label", name);          /* a link that is only a picture is never without a name */
      else link.removeAttribute("aria-label");
    });
  };

  /* ---------- changing it ---------- */
  const place = (list, tool) => {
    const at = list.findIndex((item) => item.slug === tool.slug);
    if (at < 0) list.push(tool); else list[at] = tool;
  };
  const put = (tool, qty, more) => {
    const order = load(), had = order.items.find((item) => item.slug === thing(tool).slug), now = had ? had.qty : 0;
    const next = toolOf({ ...had, ...thing(tool) }, more ? now + 1 : whole(qty, MOST, now || 1));
    if (!next) return false;
    const first = !order.arm ? "arm" : order.arm.basalt === "no" ? "none" : !order.base ? "base" : "";
    const waits = first && next.qty > now;          /* a tool that is already in can always become fewer */
    if (waits) place(order.want, next);
    else {
      /* Lumi at 0 by hand was meant for the tools that were in the cart then. The first tool that needs one again brings one again */
      if (order.base && !order.base.lumi && !now && next.qty && next.level === 0 && order.items.every((item) => item.level > 0)) order.base.lumiSet = false;
      if (next.qty) place(order.items, next); else order.items = order.items.filter((item) => item !== had);
      order.want = order.want.filter((item) => item.slug !== next.slug);
    }
    save(order, "items");
    return waits ? first : "in";
  };

  const holesOf = (arm, lang) => {
    const hole = thing(arm).flange, said = !hole || (arm.own && hole === "other") ? "" : typeof hole === "string" && PATTERN.test(hole) ? patternWords(hole) : hole;
    return typeof said === "string" ? said : (isChinese(lang) ? said.zh : said.en) || "";
  };
  const waiting = (lang, tools) => {
    const chinese = isChinese(lang), names = toolsOf(tools || load().want).map((tool) => `“${chinese ? tool.zh : tool.en}”`), n = names.length;
    if (n < 3) return names.join(chinese ? "和" : " and ");
    return chinese ? `${names[0]}、${names[1]}等 ${n} 把工具` : `${names[0]}, ${names[1]} and ${n - 2} more`;
  };
  const text = (lang) => {
    const { arm, base, items } = load(), chinese = isChinese(lang), comma = chinese ? "，" : ", ", say = (en, zh) => (chinese ? zh : en);
    const holes = !arm ? "" : holesOf(arm, lang) || (!arm.own ? say("no data for the flange", "法兰未查到") : arm.flange ? say("another flange", "其他法兰") : say("flange not entered", "法兰未填写"));
    const said = {
      arm: arm ? [`${say(arm.maker, arm.zh || arm.maker) || ""} ${arm.model}`.trim(), arm.kg && `${arm.kg} kg`, arm.mm && `${arm.mm} mm`, holes].filter(Boolean).join(comma) : "",
      base: base ? [arm.basalt === "plate" && `${say("B601 plate", "B601 转接板")} × ${base.qty}`, `Basalt × ${base.qty}`, base.lumi && `Lumi × ${base.lumi}`].filter(Boolean).join(comma) : "",
      tools: items.map((tool) => `${say(tool.en, tool.zh)} × ${tool.qty}`).join(comma)
    };
    return { ...said, line: [said.arm, said.base, said.tools].filter(Boolean).join(chinese ? "；" : "; ") };
  };

  window.XLOrder = {
    get: load,
    setArm(value) {
      const arm = armOf(value);
      if (!arm && value !== null) return false;          /* an arm that was not found is undefined and must not empty the order */
      const order = load(), one = (a) => (a && a.kind === "dual" ? 2 : 1);          /* one base for each wrist. A number that the visitor has set stays */
      if (arm && order.arm && order.base && order.base.qty === one(order.arm)) order.base.qty = one(arm);
      save({ ...order, arm }, "arm");
      return true;
    },
    setBase(qty, lumi) {
      const order = load(), old = order.base, byHand = whole(lumi, MOST, null);
      if (!order.arm || order.arm.basalt === "no") return false;
      const pieces = whole(qty, MOST, old ? old.qty : 1), came = pieces ? order.want : [];
      order.base = pieces ? { id: "basalt", qty: pieces, lumi: byHand ?? (old ? old.lumi : 0), lumiSet: byHand !== null || !!old && old.lumiSet } : null;
      came.forEach((tool) => place(order.items, tool));
      if (pieces) order.want = [];
      save(order, "base");
      return came.length ? came : true;
    },
    put: (tool, qty) => put(tool, qty, false),
    add: (tool) => put(tool, 0, true),
    count,
    stage() { const { arm, base, items } = load(); return !arm ? 1 : !base ? 2 : items.length ? 4 : 3; },
    text,
    waiting,
    flange: holesOf,
    kept: () => held === null,
    sent() { save({ ...load(), items: [], want: [] }, "sent"); },
    clear() { save(null, "arm"); }
  };

  /* The scripts in the head of the pages read the kept text itself, before this file runs. An answer that reading put right is kept as well */
  try {
    const was = JSON.parse(window.localStorage.getItem(KEY)).arm.basalt, now = load();
    if (now.arm && now.arm.basalt !== was) window.localStorage.setItem(KEY, JSON.stringify(now));
  } catch { /* nothing is kept, or it is not an order */ }
  ["xl-request", "xl-arm"].forEach((old) => { try { window.localStorage.removeItem(old); } catch { /* nothing was kept */ } });          /* names of an earlier version */
  show();
  window.addEventListener("storage", (event) => { if (event.key === KEY || event.key === null) { held = null; if (!document.prerendering) tell("other tab"); } });          /* a page prepared in advance hears it too, and reads the order when it opens (below) */
  /* a page from the history, or one the browser prepared in advance, may be older than the order */
  window.addEventListener("pageshow", (event) => { if (event.persisted) tell("back"); else show(); });
  document.addEventListener("prerenderingchange", () => tell("back"));
})();

/* The browser fades from page to page (@view-transition in xl.css). When a visitor goes on before the fade has begun, it drops the
   fade; that is no error, so nothing is written to the console. */
["pageswap", "pagereveal"].forEach((name) => window.addEventListener(name, (event) => {
  const change = event.viewTransition;
  if (change) [change.ready, change.finished, change.updateCallbackDone].forEach((part) => part && part.catch(() => {}));
}));

/* <button class="copybtn" data-copy="text"> or data-copy-from="#id": copies the text and says so for two seconds.
   data-copy-form on a button inside a form copies the answers as plain text. Nothing is sent and nothing is kept. A hidden field
   takes part when it carries data-say="its name".

   XLMail(form, file): a form of ours goes out as an email that the visitor sends. Its action is our address with the subject,
   mailto:contact@xilume.co?subject=... The script of the form checks the answers and calls this. An email opens in the visitor's
   own program, with the text that the copy button under the form gives, and the line data-said says what is left to do. file: the
   name of a file that belongs to it, because no page can attach one.
   Windows hands no address of more than 2,048 characters to a program: a longer text is copied, and the email asks for it. */
(() => {
  const chinese = document.documentElement.lang.toLowerCase().startsWith("zh");
  const words = (node, without = "small") => { const copy = node.cloneNode(true); copy.querySelectorAll(without).forEach((part) => part.remove()); return copy.textContent.replace(/\s+/g, " ").trim(); };
  const subject = (form) => new URL(form.action).searchParams.get("subject");
  const answers = (form) => {
    const lines = new Map(), colon = chinese ? "：" : ": ";
    for (const field of form.elements) {
      if (!field.name || field.matches(":disabled") || field.name.startsWith("_") || field.closest("[hidden]") || (field.type === "hidden" && !field.dataset.say)) continue;
      const choice = field.type === "radio" || field.type === "checkbox", label = field.labels && field.labels[0];
      let said = choice ? (field.checked ? (label ? words(label, "small") : field.value) : "") : field.tagName === "SELECT" && field.value ? words(field.selectedOptions[0]) : field.value.trim();
      if (!said) continue;
      if (/\d$/.test(said) && field.matches(".field--unit > input")) said += " " + field.nextElementSibling.textContent;          // the page shows the unit inside the field
      const group = choice && (field.closest("fieldset") || field.closest("[role=group]"));          // its name is a legend, the element that labels it, or a label of its own
      const head = group ? group.querySelector("legend") || document.getElementById(group.getAttribute("aria-labelledby")) : choice ? null : label;
      const name = field.dataset.say || (head && (words(head, "small, span") || words(head, "small"))) || ((group || field).getAttribute("aria-label") || "").replace(/[:：]\s*/, chinese ? "，" : ", ") || field.name;
      lines.set(name, lines.has(name) ? lines.get(name) + (chinese ? "，" : ", ") + said : said);
    }
    return [subject(form), "", ...[...lines].map(([name, said]) => name.replace(/[?？:：]$/, "") + (said.includes("\n") ? colon.trim() + "\n" : colon) + said)].join("\n");
  };
  const said = (button) => (button.form && "copyForm" in button.dataset ? `${chinese ? "收件人：" : "To: "}${new URL(button.form.action).pathname}\n${chinese ? "主题：" : "Subject: "}${answers(button.form)}` : button.dataset.copy);          // whoever copies has no email yet
  /* the way without the clipboard of the browser. It works at once, and where that one is not allowed */
  const put = (text) => {
    const had = document.activeElement, box = document.body.appendChild(Object.assign(document.createElement("textarea"), { value: text, style: "position:fixed;left:-9999px;top:0" }));
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    if (had) had.focus({ preventScroll: true });
    return done;
  };
  window.XLMail = (form, file) => {
    const line = form.querySelector("[data-said]"), way = form.querySelector(".form__status"), text = answers(form);
    const mail = (body) => `${form.action}&body=${encodeURIComponent(body.replace(/\p{Cs}/gu, "\uFFFD").replace(/\n/g, "\r\n"))}`;
    const whole = mail(text.replace(subject(form), "").trim()), long = whole.length > (/Windows/.test(navigator.userAgent) ? 2000 : 16000);
    if (long && !put(text) && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
    line.textContent = chinese
      ? `还差一步：${long ? "内容已经复制好，粘贴到" : "在"}打开的邮件里${file ? `${long ? "，" : ""}附上 ${file}` : ""}${long || file ? "，再点" : "点"}“发送”`
      : `One step left: ${[long && "the text is copied. Paste it into the email that has opened", file && `attach ${file}${long ? "" : " to the email that has opened"}`, long || file ? "then press send" : "press send in the email that has opened"].filter(Boolean).join(", ")}.`;
    way.scrollIntoView({ block: "nearest" });
    location.href = long ? mail(chinese ? "（把复制好的内容粘贴在这里，再发送）" : "(Paste the copied text here, then press send.)") : whole;
  };
  document.querySelectorAll("[data-copy], [data-copy-from], [data-copy-form]").forEach((button) => {
    const label = button.textContent;
    let timer = 0;
    button.setAttribute("aria-live", "polite");
    button.addEventListener("click", async () => {
      const source = button.dataset.copyFrom && document.querySelector(button.dataset.copyFrom);
      const text = source ? source.innerText : said(button);
      let done = true;
      try { await navigator.clipboard.writeText(text); } catch {
        done = put(text);
        if (!done && source) getSelection().selectAllChildren(source);
      }
      button.style.minWidth = button.getBoundingClientRect().width + "px";          // the shorter word must not move what stands beside the button
      button.textContent = done ? (chinese ? "已复制" : "Copied") : (chinese ? "按 Ctrl+C 复制" : "Press Ctrl+C");
      clearTimeout(timer);
      timer = setTimeout(() => { button.textContent = label; button.style.minWidth = ""; }, 2000);
    });
  });
})();

(() => {
  document.querySelectorAll("[data-production-toggle]").forEach((button) => {
    const frame = button.closest(".ic-production-video-frame");
    const video = frame && frame.querySelector("video");
    if (!video) return;

    const icon = button.querySelector("[data-production-icon]");
    const label = button.querySelector("[data-production-label]");
    const isSimplifiedChinese = document.documentElement.lang.toLowerCase().startsWith("zh");
    const sync = () => {
      const paused = video.paused;
      if (icon) icon.textContent = paused ? "▶" : "Ⅱ";
      if (label) label.textContent = isSimplifiedChinese ? (paused ? "播放视频" : "暂停视频") : (paused ? "Play film" : "Pause film");
      button.setAttribute("aria-label", isSimplifiedChinese ? (paused ? "播放生产视频" : "暂停生产视频") : (paused ? "Play production film" : "Pause production film"));
    };

    button.addEventListener("click", () => {
      if (video.paused) video.play().catch(sync);
      else video.pause();
    });
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) { video.autoplay = false; video.pause(); }
    video.addEventListener("play", sync);
    video.addEventListener("pause", sync);
    sync();
  });
})();
