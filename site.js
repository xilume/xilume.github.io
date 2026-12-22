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

/* What the visitor picked, kept on their own device only: the tools in their request and their robot arm.
   Every page can show it. When the browser refuses storage, everything works and nothing is remembered.
     XLRequest.list()        slugs of tools and briefs, in the order they were picked
     XLRequest.set(slugs)    also updates every [data-count]
     XLArm.get()             { id, name, flange, supply, amps, bus, payload } or null; empty parts are missing
     XLArm.set(arm or null)
     XLArm.line(arm)         one line, for example "50 mm flange, 24 V, CAN, 5 kg payload"
   A change fires "xl-request" or "xl-arm" on window. */
(() => {
  const chinese = document.documentElement.lang.toLowerCase().startsWith("zh");
  const held = {};          /* when the browser refuses storage, a pick holds until the page is left */
  const read = (key) => { try { return window.localStorage.getItem(key) || held[key] || null; } catch { return held[key] || null; } };
  const write = (key, value) => { held[key] = ""; try { if (value) window.localStorage.setItem(key, value); else window.localStorage.removeItem(key); } catch { held[key] = value; } };
  const tell = (name) => window.dispatchEvent(new CustomEvent(name));

  const list = () => (read("xl-request") || "").split(",").filter(Boolean);
  const show = () => {
    const count = list().length;
    document.querySelectorAll("[data-count]").forEach((badge) => {
      badge.textContent = count;
      badge.hidden = !count;
      const link = badge.closest("a");
      if (!link) return;
      const menu = link.classList.contains("site-menu"), name = menu ? (chinese ? "菜单" : "Menu") : chinese ? "提交需求" : "Request tools";
      const said = count ? (chinese ? `${name}，已选 ${count} 项` : `${name}, ${count} picked`) : "";
      if (menu) link.dataset.said = said;          /* the open menu says "Close" */
      if (said && link.getAttribute("aria-expanded") !== "true") link.setAttribute("aria-label", said);
      else link.removeAttribute("aria-label");
    });
  };
  window.XLRequest = { list, set(slugs) { write("xl-request", [...new Set(slugs.filter(Boolean))].join(",")); show(); tell("xl-request"); } };
  show();
  window.addEventListener("pageshow", show);

  window.XLArm = {
    get() {
      try { const arm = JSON.parse(read("xl-arm")); return arm && typeof arm === "object" && Object.keys(arm).length ? arm : null; } catch { return null; }
    },
    set(arm) {
      const kept = Object.fromEntries(Object.entries(arm || {}).filter(([, value]) => value !== "" && value != null));
      write("xl-arm", Object.keys(kept).length ? JSON.stringify(kept) : "");
      tell("xl-arm");
    },
    line(arm) {
      if (!arm) return "";
      const known = (value) => value && !["unsure", "none", "other"].includes(value), parts = [];
      if (arm.flange === "50-7") parts.push(chinese ? "50 mm 七孔法兰" : "50 mm flange with 7 holes");
      else if (known(arm.flange)) parts.push(chinese ? `${arm.flange} mm 法兰` : `${arm.flange} mm flange`);
      if (known(arm.supply)) parts.push(`${arm.supply} V`);
      if (known(arm.bus)) parts.push(arm.bus === "can" ? "CAN" : "RS-485");
      if (arm.payload) parts.push(chinese ? `负载 ${arm.payload} kg` : `${arm.payload} kg payload`);
      const facts = parts.join(chinese ? "，" : ", ");
      return arm.name ? arm.name + (facts ? (chinese ? "：" : ": ") + facts : "") : facts;
    }
  };
})();

/* The browser fades from page to page (@view-transition in xl.css). When a visitor goes on before the fade has begun, it drops the
   fade; that is no error, so nothing is written to the console. */
["pageswap", "pagereveal"].forEach((name) => window.addEventListener(name, (event) => {
  const change = event.viewTransition;
  if (change) [change.ready, change.finished, change.updateCallbackDone].forEach((part) => part && part.catch(() => {}));
}));

/* <button class="copybtn" data-copy="text"> or data-copy-from="#id": copies the text and says so for two seconds.
   data-copy-form on a button inside a form copies the answers as plain text, for a visitor whose network does not open the
   verification page and who writes an email instead. Nothing is sent and nothing is kept. A hidden field takes part when it
   carries data-say="its name". */
(() => {
  const chinese = document.documentElement.lang.toLowerCase().startsWith("zh");
  const words = (node, without) => { const copy = node.cloneNode(true); copy.querySelectorAll(without).forEach((part) => part.remove()); return copy.textContent.replace(/\s+/g, " ").trim(); };
  const answers = (form) => {
    const lines = new Map(), colon = chinese ? "：" : ": ", subject = form.elements._subject;
    for (const field of form.elements) {
      if (!field.name || field.matches(":disabled") || field.name.startsWith("_") || field.closest("[hidden]") || (field.type === "hidden" && !field.dataset.say)) continue;
      const choice = field.type === "radio" || field.type === "checkbox", label = field.labels && field.labels[0];
      const said = choice ? (field.checked ? (label ? words(label, "small") : field.value) : "") : field.value.trim();
      if (!said) continue;
      const group = choice && field.closest("fieldset"), head = group ? group.querySelector("legend") : choice ? null : label;
      const name = field.dataset.say || (head && (words(head, "small, span") || words(head, "small"))) || field.name;
      lines.set(name, lines.has(name) ? lines.get(name) + (chinese ? "，" : ", ") + said : said);
    }
    return [subject ? subject.value : document.title, "", ...[...lines].map(([name, said]) => name.replace(/[?？:：]$/, "") + (said.includes("\n") ? colon.trim() + "\n" : colon) + said)].join("\n");
  };
  document.querySelectorAll("[data-copy], [data-copy-from], [data-copy-form]").forEach((button) => {
    const label = button.textContent;
    let timer = 0;
    button.setAttribute("aria-live", "polite");
    button.addEventListener("click", async () => {
      const source = button.dataset.copyFrom && document.querySelector(button.dataset.copyFrom);
      const text = source ? source.innerText : button.form && "copyForm" in button.dataset ? answers(button.form) : button.dataset.copy;
      let done = true;
      try { await navigator.clipboard.writeText(text); } catch {
        const box = document.body.appendChild(Object.assign(document.createElement("textarea"), { value: text, style: "position:fixed;left:-9999px;top:0" }));
        box.select();
        done = document.execCommand("copy");
        box.remove();
        if (!done && source) getSelection().selectAllChildren(source);
      }
      button.textContent = done ? (chinese ? "已复制" : "Copied") : (chinese ? "按 Ctrl+C 复制" : "Press Ctrl+C");
      clearTimeout(timer);
      timer = setTimeout(() => { button.textContent = label; }, 2000);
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
