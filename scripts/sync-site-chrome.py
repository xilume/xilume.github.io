#!/usr/bin/env python3
"""Keep the header, menu, footer and shared asset links identical across every page.

Run after adding a page or changing the navigation:  python scripts/sync-site-chrome.py
New pages (<body class="xl">) load /xl.css themselves; older product pages keep their own
stylesheets and get /xl.css and /xl-legacy.css appended last so the shared header and footer
never inherit page overrides. The script is idempotent and needs no other repository file.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
VERSION = '20261222-toolplace'

# (path, Chinese label, English label). The longest matching path marks the current section.
NAVIGATION = [
    ('toolplace', 'ToolPlace', 'ToolPlace'),
    ('products/basalt', 'Basalt', 'Basalt'),
    ('toolif', 'ToolIF', 'ToolIF'),
    ('integration', '集成方案', 'Integration solutions'),
    ('products', '调试工具', 'Debug tools'),
    ('about', '公司', 'Company'),
]
# Older sections that belong to the debug tools line (CAN FD and serial hardware).
HARDWARE_SECTIONS = ('shop', 'solutions', 'downloads', 'documentation', 'applications', 'chip-selector')


def section(path, prefix):
    """Index of the navigation entry this page belongs to, or None."""
    local = path[len(prefix):].strip('/')
    best = None
    for index, (target, _, _) in enumerate(NAVIGATION):
        if local == target or local.startswith(target + '/'):
            if best is None or len(target) > len(NAVIGATION[best][0]):
                best = index
    if best is None and local.split('/')[0] in HARDWARE_SECTIONS:
        best = [target for target, _, _ in NAVIGATION].index('products')
    return best


def links(zh, path, prefix):
    current = section(path, prefix)
    items = []
    for index, (target, cn, en) in enumerate(NAVIGATION):
        state = ''
        if path == f'{prefix}/{target}/':
            state = ' aria-current="page"'
        elif index == current:
            state = ' aria-current="true"'
        items.append(f'<a href="{prefix}/{target}/"{state}>{cn if zh else en}</a>')
    return ''.join(items)


def other_language(zh, path):
    """Static link to the same page in the other language; site.js refines it with query and anchor."""
    target = path[len('/zh-cn'):] or '/' if zh else '/zh-cn' + path
    file = ROOT / target.strip('/') / 'index.html'
    if not file.is_file():
        target = '/' if zh else '/zh-cn/'
    if zh:
        return f'<a data-language-link lang="en" hreflang="en" href="{target}">English</a>'
    return f'<a data-language-link lang="zh-CN" hreflang="zh-CN" href="{target}">简体中文</a>'


def header(zh, path):
    p = '/zh-cn' if zh else ''
    name = '熙联迈' if zh else 'Xilume'
    nav = links(zh, path, p)
    return f'''<header class="site-header">
    <div class="header-inner">
      <a class="site-brand" href="{p}/" aria-label="{'熙联迈首页' if zh else 'Xilume home'}"><img src="/images/xilume-official-wordmark.webp" width="160" height="62" alt="{name}" fetchpriority="high"></a>
      <nav class="site-nav" aria-label="{'主导航' if zh else 'Primary navigation'}">{nav}</nav>
      <a class="site-cta btn btn--line" href="{p}/contact/">{'联系' if zh else 'Contact'}</a>
      <a class="site-menu" href="#site-foot" role="button" aria-expanded="false" aria-controls="site-menu">{'菜单' if zh else 'Menu'}</a>
    </div>
    <div class="menu" id="site-menu" hidden>
      <nav aria-label="{'主导航，小屏' if zh else 'Primary navigation, small screens'}">{nav}</nav>
      <div class="menu__end"><span class="menu__links"><a href="{p}/contact/">{'联系' if zh else 'Contact'}</a>{other_language(zh, path)}</span><a class="btn btn--light" href="{p}/integration/">{'咨询方案' if zh else 'Discuss a solution'}</a></div>
    </div>
  </header>'''


def bridge(zh, path):
    """One line under the header of the debug tools pages: whose bench these come from."""
    p = '/zh-cn' if zh else ''
    local = path[len(p):].strip('/')
    first = local.split('/')[0]
    if local.startswith('shop/checkout') or not (first in HARDWARE_SECTIONS or (first == 'products' and local not in ('products', 'products/basalt'))):
        return ''
    if zh:
        return f'<p class="site-bridge">这些调试工具也用于 Basalt 的开发 <a href="{p}/products/basalt/">了解 Basalt</a></p>'
    return f'<p class="site-bridge">We also use these debug tools to develop Basalt, our robot tool base. <a href="{p}/products/basalt/">About Basalt</a></p>'


def footer(zh, path):
    p = '/zh-cn' if zh else ''
    name = '熙联迈' if zh else 'Xilume'

    def column(label, title, items):
        body = ''.join(f'<a href="{p}/{target}/">{text}</a>' for target, text in items)
        return f'<nav aria-label="{label}"><h2>{title}</h2>{body}</nav>'

    place = column('ToolPlace', 'ToolPlace', [
        ('toolplace', '工具' if zh else 'Tools'), ('toolplace/briefs', '公开征集' if zh else 'Open briefs'),
        ('toolplace/publish', '发布设计' if zh else 'Publish a design'), ('toolplace/request', '提交需求' if zh else 'Request tools'),
        ('toolplace/manual', '使用手册' if zh else 'Manual')])
    tool_base = column('平台' if zh else 'Platform', '平台' if zh else 'Platform', [
        ('products/basalt', 'Basalt'), ('toolif', 'ToolIF'), ('toolplace/arms', '机械臂' if zh else 'Robot arms'),
        ('integration', '集成方案' if zh else 'Integration solutions')])
    hardware = column('调试工具' if zh else 'Debug tools', '调试工具' if zh else 'Debug tools', [
        ('products', '全部工具' if zh else 'All tools'), ('products/8hub', 'Octant'),
        ('products/interface-ics', '接口芯片' if zh else 'Interface ICs'), ('shop', '商店' if zh else 'Shop')])
    support = column('支持' if zh else 'Support', '支持' if zh else 'Support', [
        ('downloads', '软件与驱动' if zh else 'Software &amp; drivers'), ('documentation', '技术资料' if zh else 'Documentation'),
        ('applications', '安装与应用' if zh else 'Applications'), ('solutions', '解决方案' if zh else 'Solutions')])
    company = (f'<nav aria-label="{"公司" if zh else "Company"}"><h2>{"公司" if zh else "Company"}</h2>'
               f'<a href="{p}/about/">{"关于" if zh else "About"}</a><a href="{p}/contact/">{"联系" if zh else "Contact"}</a>'
               f'<a href="mailto:contact@xilume.co">contact@xilume.co</a><a href="tel:+16573459435">+1 (657) 345-9435</a>'
               f'{other_language(zh, path)}</nav>')
    line = '机器人与工具之间的标准接口' if zh else 'The standard interface between robots and tools.'
    return f'''<footer class="site-footer" id="site-foot">
    <div class="footer-inner">
      <div class="footer-cols">
        <div><a class="site-brand" href="{p}/" aria-label="{'熙联迈首页' if zh else 'Xilume home'}"><img src="/images/xilume-official-wordmark.webp" width="160" height="62" alt="{name}" loading="lazy"></a><p>{line}</p></div>
        {place}
        {tool_base}
        {hardware}
        {support}
        {company}
      </div>
      <div class="footer-end"><span>© 2026 {name}</span> <span>{'ToolIF 是由熙联迈发起的开放协议' if zh else 'ToolIF is an open protocol initiated by Xilume.'}</span></div>
    </div>
  </footer>'''


FONT_PRELOAD = '<link rel="preload" href="/fonts/hubot-sans-latin.woff2" as="font" type="font/woff2" crossorigin>'
VERSIONED = r'toolplace\.css|toolplace\.js|forms\.js|model\.mjs|shapes\.js|site\.js|finder\.js|home\.js|tools\.js|viewer\.js|toolif\.js|describe\.js|basalt\.js|styles\.css|zh-cn\.css|xl\.css|xl-pages\.css|xl-legacy\.css|contact\.css'

changed = []
for file in ROOT.rglob('*.html'):
    if any(part in {'.git', '_site', 'Xilume_Website_Codex_Handoff'} for part in file.relative_to(ROOT).parts):
        continue
    text = file.read_text(encoding='utf-8')
    if not re.search(r'<header\b[^>]*class="[^"]*site-header', text):
        continue
    rel = file.relative_to(ROOT)
    zh = rel.parts[0] == 'zh-cn'
    path = '/' + str(rel.parent).replace('\\', '/') + '/' if str(rel.parent) != '.' else '/'
    old = text
    text = re.sub(r'\s*<p class="site-bridge">.*?</p>', '', text, flags=re.S)
    text = re.sub(r'<header\b[^>]*class="[^"]*site-header[^>]*>.*?</header>', lambda _: header(zh, path) + ('\n  ' + bridge(zh, path) if bridge(zh, path) else ''), text, count=1, flags=re.S)
    # Only the last footer belongs to the shared site shell.
    matches = list(re.finditer(r'<footer\b[^>]*>.*?</footer>', text, re.S))
    if matches:
        m = matches[-1]
        text = text[:m.start()] + footer(zh, path) + text[m.end():]
    # Older pages: shared CSS follows page CSS so the header and footer never inherit page overrides.
    if re.search(r'<link rel="stylesheet" href="(?:\.{0,2}/)*styles\.css', text):
        text = re.sub(r'\s*<link rel="stylesheet" href="/(?:site-refinement|xl|xl-legacy)\.css[^"\n]*">', '', text)
        shared = ''.join(f'  <link rel="stylesheet" href="/{name}.css?v={VERSION}">\n' for name in ('site-refinement', 'xl', 'xl-legacy'))
        text = text.replace('</head>', f'{shared}</head>', 1)
    text = re.sub(r'\s*<link rel="preload" href="/fonts/hubot-sans-latin\.woff2"[^>]*>', '', text)
    text = re.sub(r'(\n[ \t]*)(<link rel="stylesheet")', lambda m: f'{m.group(1)}{FONT_PRELOAD}{m.group(1)}{m.group(2)}', text, count=1)
    text = re.sub(rf'(<(?:script|link)\b[^>]*(?:src|href)="[^"?]*(?:{VERSIONED}))(?:\?[^" ]*)?("[^>]*>)', rf'\g<1>?v={VERSION}\g<2>', text)
    text = re.sub(r'<link rel="icon"[^>]*>', f'<link rel="icon" href="/favicon.svg?v={VERSION}" type="image/svg+xml">', text)
    text = re.sub(r'(href="/(?:xilume-icon|brand-mark)-180\.png)(?:\?[^" ]*)?(" sizes="180x180")', rf'\g<1>?v={VERSION}\g<2>', text)
    text = re.sub(r'<meta name="theme-color" content="[^"]*">', '<meta name="theme-color" content="#010611">', text)
    if '<main' in text and 'class="skip-link"' not in text:
        main = re.search(r'<main\b[^>]*>', text)
        idmatch = re.search(r'\bid="([^"]+)"', main.group())
        mid = idmatch.group(1) if idmatch else 'main-content'
        if not idmatch:
            text = text[:main.start()] + main.group()[:-1] + ' id="main-content">' + text[main.end():]
        text = re.sub(r'(<body\b[^>]*>)', rf'\g<1>\n  <a class="skip-link" href="#{mid}">{"跳到正文" if zh else "Skip to content"}</a>', text, count=1)
    if text != old:
        file.write_text(text, encoding='utf-8')
        changed.append(str(rel))
print(f'Synchronized {len(changed)} pages')
