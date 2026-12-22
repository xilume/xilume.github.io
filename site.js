/* Shared behaviour for every page: the language switch, the small-screen menu, what the visitor picked, and copy buttons.
   No library. The header markup comes from scripts/sync-site-chrome.py. */
(() => {
  const headers = document.querySelectorAll(".site-header");
  const desktopNavigation = window.matchMedia("(min-width: 1041px)");
  const isSimplifiedChinese = document.documentElement.lang.toLowerCase().startsWith("zh");

  headers.forEach((header) => {
    const inner = header.querySelector(".header-inner");
    const navigation = inner?.querySelector(":scope > nav");
    if (!inner || !navigation) return;

    /* Language switch. Targets come from the page's hreflang links; pages without a Chinese
       version fall back to the Chinese downloads overview or home, without query or anchor. */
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
    const languageSwitch = document.createElement("nav");
    languageSwitch.className = "site-language-switch";
    languageSwitch.setAttribute("aria-label", isSimplifiedChinese ? "语言选择" : "Language selector");
    languageSwitch.innerHTML = `<a lang="zh-CN" hreflang="zh-CN" href="${chinesePath}"${isSimplifiedChinese ? ' aria-current="page"' : ""}>简体中文</a><span aria-hidden="true">/</span><a lang="en" hreflang="en" href="${englishPath}"${isSimplifiedChinese ? "" : ' aria-current="page"'}>English</a>`;
    const otherLanguageLinks = document.querySelectorAll("[data-language-link]");
    const updateLanguageLinks = () => {
      const locationSuffix = hasChineseAlternate ? `${window.location.search}${window.location.hash}` : "";
      languageSwitch.querySelector('[hreflang="zh-CN"]').setAttribute("href", `${chinesePath}${locationSuffix}`);
      languageSwitch.querySelector('[hreflang="en"]').setAttribute("href", `${englishPath}${locationSuffix}`);
      otherLanguageLinks.forEach((link) => {
        link.setAttribute("href", `${isSimplifiedChinese ? englishPath : chinesePath}${locationSuffix}`);
      });
    };
    updateLanguageLinks();
    window.addEventListener("hashchange", updateLanguageLinks);
    window.addEventListener("popstate", updateLanguageLinks);
    inner.appendChild(languageSwitch);

    /* Small-screen menu. The control is a link to the footer, so it still leads to every page
       when this script does not run. */
    const button = inner.querySelector(".site-menu");
    const menu = header.querySelector(".menu");
    if (!button || !menu) return;
    const labels = isSimplifiedChinese ? ["菜单", "关闭"] : ["Menu", "Close"];
    const setMenu = (open) => {
      menu.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      button.textContent = labels[open ? 1 : 0];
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
  const read = (key) => { try { return window.localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { if (value) window.localStorage.setItem(key, value); else window.localStorage.removeItem(key); } catch { /* private mode */ } };
  const tell = (name) => window.dispatchEvent(new CustomEvent(name));

  const list = () => (read("xl-request") || "").split(",").filter(Boolean);
  const show = () => {
    const count = list().length;
    document.querySelectorAll("[data-count]").forEach((badge) => {
      badge.textContent = count;
      badge.hidden = !count;
      const link = badge.closest("a");
      if (!link) return;
      if (count) link.setAttribute("aria-label", chinese ? `提交需求，已选 ${count} 项` : `Request tools, ${count} picked`);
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
      if (known(arm.flange)) parts.push(chinese ? `${arm.flange} mm 法兰` : `${arm.flange} mm flange`);
      if (known(arm.supply)) parts.push(`${arm.supply} V`);
      if (known(arm.bus)) parts.push(arm.bus === "can" ? "CAN" : "RS-485");
      if (arm.payload) parts.push(chinese ? `负载 ${arm.payload} kg` : `${arm.payload} kg payload`);
      const facts = parts.join(chinese ? "，" : ", ");
      return arm.name ? arm.name + (facts ? (chinese ? "：" : ": ") + facts : "") : facts;
    }
  };
})();

/* <button class="copybtn" data-copy="text"> or data-copy-from="#id": copies the text and says so for two seconds */
(() => {
  const chinese = document.documentElement.lang.toLowerCase().startsWith("zh");
  document.querySelectorAll("[data-copy], [data-copy-from]").forEach((button) => {
    const label = button.textContent;
    let timer = 0;
    button.setAttribute("aria-live", "polite");
    button.addEventListener("click", async () => {
      const source = button.dataset.copyFrom && document.querySelector(button.dataset.copyFrom);
      const text = source ? source.innerText : button.dataset.copy;
      let done = true;
      try { await navigator.clipboard.writeText(text); } catch {
        done = false;
        if (source) getSelection().selectAllChildren(source);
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
