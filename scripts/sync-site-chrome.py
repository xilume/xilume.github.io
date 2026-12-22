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
# The pages of ToolPlace, listed under it in the small-screen menu.
PLACE = [('toolplace', '工具', 'Tools'), ('toolplace/briefs', '公开征集', 'Open briefs'), ('toolplace/arms', '机械臂', 'Robot arms'), ('toolplace/manual', '使用手册', 'Manual')]
# Older sections that belong to the debug tools line (CAN FD and serial hardware).
HARDWARE_SECTIONS = ('shop', 'solutions', 'downloads', 'documentation', 'applications', 'chip-selector')
# The second line of navigation on those pages, and the same column in the footer.
DEBUG = [('products', '产品', 'Products'), ('shop', '商店', 'Shop'), ('downloads', '软件与驱动', 'Software and drivers'),
         ('documentation', '技术资料', 'Documentation'), ('solutions', '选型指南', 'Selection guide'), ('applications', '安装示例', 'Installation examples')]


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


def links(zh, path, prefix, small=False):
    current = section(path, prefix)
    items = []
    for index, (target, cn, en) in enumerate(NAVIGATION):
        state = ''
        if path == f'{prefix}/{target}/':
            state = ' aria-current="page"'
        elif index == current:
            state = ' aria-current="true"'
        items.append(f'<a href="{prefix}/{target}/"{state}>{cn if zh else en}</a>')
        if small and target == 'toolplace':
            items.append('<span class="menu__sub">' + ''.join(f'<a href="{prefix}/{t}/"{" aria-current=\"page\"" if path == f"{prefix}/{t}/" else ""}>{c if zh else e}</a>' for t, c, e in PLACE) + '</span>')
    return ''.join(items)


def other_language(zh, path, name=''):
    """Static link to the same page in the other language; site.js refines it with query and anchor."""
    name = f'class="{name}" ' if name else ''
    target = path[len('/zh-cn'):] or '/' if zh else '/zh-cn' + path
    file = ROOT / target.strip('/') / 'index.html'
    if not file.is_file():
        target = '/' if zh else '/zh-cn/'
    if zh:
        return f'<a {name}data-language-link lang="en" hreflang="en" href="{target}">English</a>'
    return f'<a {name}data-language-link lang="zh-CN" hreflang="zh-CN" href="{target}">简体中文</a>'


def header(zh, path):
    p = '/zh-cn' if zh else ''
    name = '熙联迈' if zh else 'Xilume'
    nav = links(zh, path, p)
    return f'''<header class="site-header">
    <div class="header-inner">
      <a class="site-brand" href="{p}/" aria-label="{'熙联迈首页' if zh else 'Xilume home'}"><img src="/images/xilume-official-wordmark.webp" width="160" height="62" alt="{name}" fetchpriority="high"></a>
      <nav class="site-nav" aria-label="{'主导航' if zh else 'Primary navigation'}">{nav}</nav>
      {other_language(zh, path, 'site-lang')}
      <a class="site-cta btn btn--line" href="{p}/contact/">{'联系' if zh else 'Contact'}</a>
      <a class="site-menu" href="#site-foot" role="button" aria-expanded="false" aria-controls="site-menu"><span>{'菜单' if zh else 'Menu'}</span><b data-count hidden></b></a>
    </div>
    <div class="menu" id="site-menu" hidden>
      <nav aria-label="{'主导航，小屏' if zh else 'Primary navigation, small screens'}">{links(zh, path, p, small=True)}</nav>
      <div class="menu__end"><span class="menu__links"><a href="{p}/contact/">{'联系' if zh else 'Contact'}</a>{other_language(zh, path)}</span><span class="menu__act"><a class="btn btn--light" data-request href="{p}/toolplace/request/">{'提交需求' if zh else 'Request tools'}<b data-count hidden></b></a><a class="btn btn--line" href="{p}/toolplace/publish/">{'发布设计' if zh else 'Publish a design'}</a></span></div>
    </div>
  </header>'''


def debug_nav(zh, path):
    """The second line of navigation on the debug tools pages, the same shape as the one of ToolPlace."""
    p = '/zh-cn' if zh else ''
    local = path[len(p):].strip('/')
    first = local.split('/')[0]
    if local.startswith('shop/checkout') or not (first in HARDWARE_SECTIONS or (first == 'products' and local != 'products/basalt')):
        return ''
    items = ''.join(f'<a href="{p}/{target}/"{(" aria-current=\"page\"" if local == target else " aria-current=\"true\"") if first == target else ""}>{cn if zh else en}</a>' for target, cn, en in DEBUG)
    return f'<nav class="subnav subnav--debug" aria-label="{"调试工具" if zh else "Debug tools"}"><div class="wrap"><div class="subnav__links">{items}</div></div></nav>'


def footer(zh, path):
    p = '/zh-cn' if zh else ''
    name = '熙联迈' if zh else 'Xilume'

    def column(label, title, items):
        body = ''.join(f'<a href="{p}/{target}/">{text}</a>' for target, text in items)
        return f'<nav aria-label="{label}"><h2>{title}</h2>{body}</nav>'

    place = column('ToolPlace', 'ToolPlace', [
        *[(t, c if zh else e) for t, c, e in PLACE],
        ('toolplace/publish', '发布设计' if zh else 'Publish a design'), ('toolplace/request', '提交需求' if zh else 'Request tools'),
        ('toolplace/policy', '规则' if zh else 'Rules')])
    tool_base = column('平台' if zh else 'Platform', '平台' if zh else 'Platform', [
        ('products/basalt', 'Basalt'), ('toolif', 'ToolIF'), ('integration', '集成方案' if zh else 'Integration solutions')])
    hardware = column('调试工具' if zh else 'Debug tools', '调试工具' if zh else 'Debug tools',
                      [(t, ('全部调试工具' if zh else 'All debug tools') if t == 'products' else c if zh else e) for t, c, e in DEBUG])
    company = (f'<nav aria-label="{"公司" if zh else "Company"}"><h2>{"公司" if zh else "Company"}</h2>'
               f'<a href="{p}/about/">{"公司" if zh else "Company"}</a><a href="{p}/contact/">{"联系" if zh else "Contact"}</a>'
               f'<a href="mailto:contact@xilume.co">contact@xilume.co</a><a href="tel:+16573459435">+1 (657) 345-9435</a>'
               f'{other_language(zh, path)}</nav>')
    line = '机械臂的标准工具接口' if zh else 'The standard tool interface for robot arms.'
    return f'''<footer class="site-footer" id="site-foot">
    <div class="footer-inner">
      <div class="footer-cols">
        <div><a class="site-brand" href="{p}/" aria-label="{'熙联迈首页' if zh else 'Xilume home'}"><img src="/images/xilume-official-wordmark.webp" width="160" height="62" alt="{name}" loading="lazy"></a><p>{line}</p></div>
        {place}
        {tool_base}
        {hardware}
        {company}
      </div>
      <div class="footer-end"><span>© 2026 {name} <a href="{p}/toolplace/policy/#data">{'隐私' if zh else 'Privacy'}</a></span> <span>{'ToolIF 是熙联迈发起的开放协议' if zh else 'ToolIF is an open protocol initiated by Xilume.'}</span></div>
    </div>
  </footer>'''


FONT_PRELOAD = '<link rel="preload" href="/fonts/hubot-sans-latin.woff2" as="font" type="font/woff2" crossorigin>'
# Chrome loads a page ahead when the pointer rests on its link. A page loaded ahead already runs its scripts, so the two forms
# that remember what a visitor picked are left out, and so is every link with a question mark.
AHEAD = r'''<script type="speculationrules">{"prerender":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":["/*shop/*","/*downloads/*","/*toolplace/request/*","/*toolplace/publish/*","/*\\?*","/*.pdf","/*.json","/*.csv","/*.ply"]}}]},"eagerness":"moderate"}]}</script>'''
# The fade from page to page is switched on in xl.css. Chrome looks for it before the first picture of a page, and at that moment it may
# not have read the styles yet; then the fade is dropped with an error in the console. Asking for a size makes the browser read them.
READ_STYLES = '<script>document.documentElement.offsetWidth</script>'
# The picture that chat apps and search engines show for a link: page -> (file in /images, what it shows in English, in Chinese). A Chinese page
# takes the file whose name ends in -zh. scripts/render/share.cjs draws them; pages that are not listed here name their picture themselves.
ARM = ('A robot arm, Basalt and a screwdriver with its tool module, pulled apart along one line.', '机械臂、Basalt 和装着工具模块的电动螺丝刀，沿一条线拆开')
CARD = ('A clothes iron on a robot arm, next to the card that it stores.', '机械臂上的熨斗，旁边是它保存的工具卡')
BOARD = ('A Mini PCIe CAN FD and RS-485 adapter from Xilume.', '熙联迈的 Mini PCIe CAN FD 和 RS-485 模块')
SHARE = {
    '': ('share/home', *ARM), 'about': ('share/home', *ARM), 'contact': ('share/home', *ARM), 'contact/sent': ('share/home', *ARM),
    'products/basalt': ('share/basalt', 'Basalt, the tool base for robot arms, seen from its tool side.', '机械臂工具底座 Basalt，从工具一侧看'),
    'toolif': ('share/toolif', *CARD), 'toolif/describe': ('share/toolif', *CARD),
    'integration': ('share/integration', 'Line drawing of a robot arm with Basalt on its flange.', '机械臂线稿，法兰上装着 Basalt'),
    'products': ('share/debug', *BOARD), 'documentation': ('share/debug', *BOARD), 'downloads': ('share/debug', *BOARD),
    'toolplace/arms': ('toolplace/og-arms', 'Line drawings of three robot arms with Basalt on the flange.', '三台机械臂的线稿，法兰上都装着 Basalt'),
    'toolplace/briefs': ('toolplace/og-briefs', 'Line drawings of six tools: suction cup, gripper, brush, soldering iron, pipette and kitchen turner.', '六种工具的线稿：吸盘、夹爪、刷子、电烙铁、移液器和锅铲'),
    'toolplace/manual': ('toolplace/og-manual', 'Line drawing of the tool side of Basalt.', 'Basalt 工具一侧的线稿'),
}


def share(text, zh, path):
    """Name the share picture of a listed page, at the place where the page named one before."""
    local = path[len('/zh-cn'):].strip('/') if zh else path.strip('/')
    if local not in SHARE:
        return text
    file, en, cn = SHARE[local]
    tags = (f'<meta property="og:image" content="https://xilume.co/images/{file}{"-zh" if zh else ""}.jpg">', '<meta property="og:image:width" content="1200">',
            '<meta property="og:image:height" content="630">', f'<meta property="og:image:alt" content="{cn if zh else en}">')
    spot = re.search(r'\n([ \t]*)<meta property="og:image"', text)
    indent = spot.group(1) if spot else '  '
    text = re.sub(r'\n[ \t]*<meta (?:property="og:image(?::[a-z_]+)?"|name="twitter:image(?::alt)?")[^>]*>', '\0', text)
    block = ''.join(f'\n{indent}{tag}' for tag in tags)
    text = text.replace('\0', block, 1) if '\0' in text else text.replace('\n</head>', f'{block}\n</head>', 1)
    return text.replace('\0', '')


# Every stylesheet and script of this site; an address with a colon belongs to another site.
VERSIONED = r'(?!/vendor/)[^"?:]*\.(?:css|m?js)'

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
    text = re.sub(r'\s*(?:<p class="site-bridge">.*?</p>|<nav class="subnav subnav--debug".*?</nav>)', '', text, flags=re.S)
    text = re.sub(r'<header\b[^>]*class="[^"]*site-header[^>]*>.*?</header>', lambda _: header(zh, path) + ('\n  ' + debug_nav(zh, path) if debug_nav(zh, path) else ''), text, count=1, flags=re.S)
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
    text = re.sub(rf'(<(?:script|link)\b[^>]*(?:src|href)="{VERSIONED})(?:\?[^" ]*)?("[^>]*>)', rf'\g<1>?v={VERSION}\g<2>', text)
    text = re.sub(r'<link rel="icon"[^>]*>', f'<link rel="icon" href="/favicon.svg?v={VERSION}" type="image/svg+xml">', text)
    text = re.sub(r'(href="/(?:xilume-icon|brand-mark)-180\.png)(?:\?[^" ]*)?(" sizes="180x180")', rf'\g<1>?v={VERSION}\g<2>', text)
    text = re.sub(r'<script type="speculationrules">.*?</script>', lambda _: AHEAD, text, flags=re.S)
    text = re.sub(rf'\s*{re.escape(READ_STYLES)}', '', text).replace('</head>', f'  {READ_STYLES}\n</head>', 1)
    text = share(text, zh, path)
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
