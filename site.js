/* Shared behaviour for every page: the language switch and the small-screen menu.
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
