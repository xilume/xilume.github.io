#!/usr/bin/env python3
"""Write every page and data file under /toolplace/ and /zh-cn/toolplace/.

Run after changing scripts/toolplace/*.json, toolif/tools.js, toolif/shapes.js or this file:
    python scripts/build-toolplace.py
    python scripts/sync-site-chrome.py
Technical data (mass, size, limits, controls, card text) is read from toolif/tools.js and never typed twice.
Standard library only. The output is committed, like every other page.
"""
from html import escape
from pathlib import Path
import array
import base64
import json
import math
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
HERE = ROOT / 'scripts' / 'toolplace'
SITE = 'https://xilume.co'
NB = '&#8209;'          # a hyphen that does not break a standard's name


def js_object(text):
    """The object literal in toolif/tools.js or toolif/shapes.js as Python data."""
    body = text[text.index('{', text.index('window.')):text.rindex('}') + 1]
    body = re.sub(r'"(?:\\.|[^"\\])*"|([A-Za-z_]\w*)\s*:', lambda m: m.group(0) if m.group(1) is None else f'"{m.group(1)}":', body)
    return json.loads(body)


CATALOG = json.loads((HERE / 'catalog.json').read_text(encoding='utf-8'))
ARMS = json.loads((HERE / 'arms.json').read_text(encoding='utf-8'))['arms']
SPECS = js_object((ROOT / 'toolif' / 'tools.js').read_text(encoding='utf-8'))
SHAPES = js_object((ROOT / 'toolif' / 'shapes.js').read_text(encoding='utf-8'))
TOOLS, BRIEFS = CATALOG['tools'], CATALOG['briefs']
for tool in TOOLS:
    tool.update(spec=SPECS[tool['key']], name=SPECS[tool['key']]['label'], points=SHAPES[tool['key']]['n'])
BY = {item['key']: item for item in TOOLS + BRIEFS}


def mm(value):
    return round(value * 1000)


def size(tool):
    low, high = tool['spec']['bbox']
    return [mm(high[i] - low[i]) for i in range(3)]


def kg(value):
    return f'{value:g}'


def img(name, width, height, alt='', extra=''):
    return f'<img src="/images/toolplace/{name}.webp" width="{width}" height="{height}" alt="{escape(alt, quote=True)}"{extra} decoding="async">'


# ---------------------------------------------------------------- one language at a time
class Lang:
    def __init__(self, zh):
        self.zh = zh
        self.p = '/zh-cn' if zh else ''
        self.key = 'zh' if zh else 'en'

    def __call__(self, en, zh):
        return zh if self.zh else en

    def of(self, value):
        return value[self.key]

    def url(self, path=''):
        return f'{self.p}/toolplace/{path}'

    def tool(self, item):
        return self.url(item['slug'] + '/') if 'spec' in item else self.url('briefs/#' + item['slug'])


def subnav(t, current):
    def link(path, key, text, cls=''):
        state = ' aria-current="page"' if key == current else ''
        return f'<a{cls} href="{t.url(path)}"{state}>{text}</a>'
    return f'''<nav class="tpnav" aria-label="ToolPlace">
      <div class="wrap">
        {link('', 'home', t('Tools', '工具'))}
        {link('briefs/', 'briefs', t('Open briefs', '公开征集'))}
        {link('arms/', 'arms', t('Robot arms', '机械臂'))}
        {link('manual/', 'manual', t('Manual', '使用手册'))}
        <span class="tpnav__end">{link('publish/', 'publish', t('Publish a design', '发布设计'))}<a class="btn btn--light" href="{t.url('request/')}"{' aria-current="page"' if current == 'request' else ''}>{t('Request tools', '提交需求')}<b data-count hidden></b></a></span>
      </div>
    </nav>'''


def page(t, path, title, description, body, current='', scripts=(), image='/images/toolplace/og.jpg', trail=(), kind='WebPage', extra=None, robots='index, follow'):
    """A whole page. Header and footer are filled in by scripts/sync-site-chrome.py."""
    en, zh = f'{SITE}/toolplace/{path}', f'{SITE}/zh-cn/toolplace/{path}'
    here = zh if t.zh else en
    crumbs = [(t('Home', '首页'), f'{SITE}{t.p}/'), ('ToolPlace', f'{SITE}{t.p}/toolplace/')] + list(trail)
    graph = [{'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': u} for i, (n, u) in enumerate(crumbs)]},
             {'@type': kind, 'name': title, 'description': description, 'url': here, 'inLanguage': t('en', 'zh-CN'), **(extra or {})}]
    data = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, indent=2)
    tags = ''.join(f'\n  <script {"type=\"module\"" if s.endswith(".mjs") else "defer"} src="{s}"></script>' for s in ('/site.js', *scripts))
    html = f'''<!DOCTYPE html>
<html lang="{t('en', 'zh-CN')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="description" content="{escape(description, quote=True)}">
  <title>{escape(title)}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/xilume-icon-180.png" sizes="180x180">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="application-name" content="Xilume">
  <meta name="apple-mobile-web-app-title" content="Xilume">
  <meta name="theme-color" content="#010611">
  <link rel="stylesheet" href="/xl.css">
  <link rel="stylesheet" href="/xl-pages.css">
  <link rel="stylesheet" href="/toolplace/toolplace.css">
  <meta name="robots" content="{robots}">
  <link rel="canonical" href="{here}">
  <link rel="alternate" hreflang="en" href="{en}">
  <link rel="alternate" hreflang="zh-CN" href="{zh}">
  <link rel="alternate" hreflang="x-default" href="{en}">
  <meta property="og:site_name" content="Xilume">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{escape(title, quote=True)}">
  <meta property="og:description" content="{escape(description, quote=True)}">
  <meta property="og:url" content="{here}">
  <meta property="og:image" content="{SITE}{image}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">
{data}
  </script>{tags}
  <script type="speculationrules">{{"prerender":[{{"where":{{"and":[{{"href_matches":"/*"}},{{"not":{{"href_matches":"/*shop/*"}}}},{{"not":{{"href_matches":"/*downloads/*"}}}},{{"not":{{"href_matches":"/*.pdf"}}}},{{"not":{{"href_matches":"/*.json"}}}},{{"not":{{"href_matches":"/*.ply"}}}}]}},"eagerness":"moderate"}}]}}</script>
</head>
<body class="xl">
  <a class="skip-link" href="#main-content">{t('Skip to content', '跳到正文')}</a>
  <header class="site-header"></header>
  <main id="main-content">
    {subnav(t, current)}
{body.rstrip()}
  </main>
  <footer></footer>
</body>
</html>
'''
    file = ROOT / t.p.strip('/') / 'toolplace' / path / 'index.html'
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(html, encoding='utf-8', newline='\n')


# ---------------------------------------------------------------- pieces used on several pages
def twin(tool, tone, alt='', eager=False):
    w, h = tool['side'] * 2, tool['len'] + 18
    w, h = round(w * 3.2), round(h * 3.2)
    load = ' fetchpriority="high"' if eager else ' loading="lazy"'
    return (f'<span class="twin">{img(f"{tool["key"]}-{tone}", w, h, alt, f" class=\"twin__a\"{load}")}'
            f'<img class="twin__b" data-src="/images/toolplace/{tool["key"]}-points-{tone}.webp" width="{w}" height="{h}" alt="" decoding="async"></span>')


def load_bar(tool):
    return f'<div class="load" data-mass="{kg(tool["spec"]["mass"])}" hidden><i></i><span></span></div>'


def card(t, tool, eager=False):
    tall = ' wc--tall' if tool.get('tall') else ''
    marks = ''.join(f'<span class="wc__mm" style="--at:{v}">{v}{" mm" if v == 50 else ""}</span>' for v in range(50, max(251, tool['len'] + 26), 50))
    return f'''<a class="wc{tall}" data-tool="{tool['key']}" data-words="{escape(tool['words'], quote=True)}" href="{t.tool(tool)}">
              <div class="wc__board"><div aria-hidden="true">{marks}</div>{twin(tool, 'day', t.of(tool['alt']), eager)}</div>
              <div class="wc__text"><h3 class="t-h3">{t.of(tool['name'])}</h3><p>{t.of(tool['does'])}</p><p class="wc__nums"><span>{kg(tool['spec']['mass'])} kg</span><span>{size(tool)[2]} mm</span></p>{load_bar(tool)}</div>
            </a>'''


def rail(t, tone='day'):
    items = ''.join(f'''
            <a class="rb" data-words="{escape(b['words'], quote=True)}" href="{t.tool(b)}"><span class="rb__art" style="--side:{b['side']}">{img(f"{b['key']}-{tone}", round(b['side'] * 6.4), round((b['len'] + 18) * 3.2), '', ' loading="lazy"')}</span><b>{t.of(b['name'])}</b><span>{t.of(b['does'])}</span></a>''' for b in BRIEFS)
    return f'<div class="rail{" rail--night" if tone == "night" else ""}">{items}\n          </div>'


def arm_select(t, id_, cls=''):
    """The list of arms with a published payload. Nothing is claimed about how a tool behaves on them."""
    groups = {}
    for a in ARMS:
        groups.setdefault(a['maker'], []).append(a)
    body = ''.join(f'<optgroup label="{escape(m, quote=True)}">' + ''.join(f'<option value="{a["id"]}" data-kg="{a["payload_kg"]:g}">{escape(a["model"])}, {a["payload_kg"]:g} kg</option>' for a in arms) + '</optgroup>' for m, arms in groups.items())
    return f'<select id="{id_}"{cls} data-arm><option value="">{t("Choose an arm", "选择机械臂")}</option>{body}</select>'


def steps(items, cls='steps'):
    return f'<ol class="{cls}">' + ''.join(f'<li><h3>{h}</h3><p>{p}</p></li>' for h, p in items) + '</ol>'


def closing(t, title, buttons, more=''):
    return f'''
    <section class="band closing" aria-labelledby="close-title">
      <div class="wrap">
        <h2 id="close-title" class="t-h2">{title}</h2>
        <div class="actions">{buttons}</div>{more}
      </div>
    </section>'''


def top(t, title, lede, trail='', actions=''):
    crumb = f'<p class="trail"><a href="{t.url()}">ToolPlace</a><span>{trail}</span></p>\n        ' if trail else ''
    return f'''
    <section class="ptop" aria-labelledby="top-title">
      <div class="wrap">
        <h1 id="top-title" class="t-display">{title}</h1>
        <p>{lede}</p>{f"""
        <div class="actions">{actions}</div>""" if actions else ''}
      </div>
    </section>'''


GET = lambda t: [
    (t('Send a request', '提交需求'), t('Tell us the tool, the quantity and your arm.', '告诉我们要什么工具、几把、装在哪只臂上')),
    (t('Get a quote', '收到报价'), t('It names who builds the tool, the price and the lead time.', '写明由谁制作、价格和交期')),
    (t('Pay after you agree', '同意后付款'), t('Nothing is charged before that.', '在此之前不收任何费用'))]


# ---------------------------------------------------------------- /toolplace/
def home(t):
    order = ['iron', 'torch', 'glue', 'driver', 'knife']
    hero = ''.join(f'''
      <a class="ht" data-tool="{k}" href="{t.tool(BY[k])}">{twin(BY[k], 'night', '', True)}{img('basalt-night', 282, 131, '', ' class="ht__base"')}{img('wrist-night', 282, 259, '', ' class="ht__wrist"')}<span class="ht__name"><b>{t.of(BY[k]['name'])}</b><span>{kg(BY[k]['spec']['mass'])} kg</span></span></a>''' for k in order)
    jobs = ''.join(f'<button type="button" data-job="{j}" aria-pressed="false">{j}</button>' for j in CATALOG['jobs'][t.key])
    cards = '\n            '.join(card(t, tool, i < 2) for i, tool in enumerate(TOOLS))
    path = [
        ('driver-line-night', t('Design', '设计'), t('A maker shares the files and picks a licence.', '作者公开文件，并选定许可证')),
        ('driver-points-night', t('Description', '描述'), t('Xilume writes the ToolIF description: shape, limits and controls.', '熙联迈写好 ToolIF 描述，包括外形、限制和控制项')),
        ('driver-night', t('Build', '制作'), t('The maker, a workshop or your own team builds it.', '由作者、加工厂或你自己的团队做出来')),
        ('driver-night', t('Mount', '装上'), t('Press, twist 40° and lift. The robot reads the description and uses the tool.', '按下、旋转 40°、抬起，机器人读到描述后就能使用')),
    ]
    states = ''.join(f'''
          <li><div class="path__art">{img(name, 282, 810, '', ' class="path__tool" loading="lazy"')}{(img('basalt-night', 282, 131, '', ' class="path__base" loading="lazy"') + img('wrist-night', 282, 259, '', ' class="path__wrist" loading="lazy"')) if i == 3 else ''}</div><h3>{h}</h3><p>{p}</p></li>''' for i, (name, h, p) in enumerate(path))
    terms = [
        ('0%', t('Commission on sales', '销售佣金')),
        (t('$0', '0 元'), t('Listing fee', '上架费')),
        (t('Yours', '归你'), t('All rights to your design stay with you', '设计的全部权利都归你')),
        (t('No account', '不用注册'), t('A link, a licence and an email are enough', '一个链接、一份许可证、一个邮箱就够')),
    ]
    body = f'''
    <section class="th" aria-labelledby="tp-title">{hero}
      <div class="th__copy">
        <div class="wrap">
          <h1 id="tp-title">ToolPlace</h1>
          <p>{t('Open tool designs for robot arms. Every tool uses the same mount.', '机械臂工具的开放目录，每把工具都用同一个接口')}</p>
          <div class="actions"><a class="btn btn--light" href="#tools">{t('Find a tool', '找工具')}</a><a class="line-link" href="{t.url('publish/')}">{t('Publish a design', '发布设计')}</a></div>
        </div>
      </div>
    </section>

    <div class="sheet">
      <section class="band" id="tools" aria-labelledby="tools-title">
        <div class="wrap">
          <h2 id="tools-title" class="visually-hidden">{t('Tools', '工具')}</h2>
          <form class="find" role="search">
            <div class="find__q"><label class="visually-hidden" for="q">{t('What should the arm do?', '想让机械臂做什么？')}</label><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.6" cy="8.6" r="6.2"/><path d="m13.3 13.3 5 5"/></svg><input id="q" type="search" placeholder="{t('What should the arm do?', '想让机械臂做什么？')}" autocomplete="off" enterkeyhint="search" data-q></div>
            <div class="pickarm"><label class="visually-hidden" for="arm">{t('Your arm', '你的机械臂')}</label>{arm_select(t, 'arm')}</div>
            <div class="flip" role="group" aria-label="{t('View', '视图')}"><button type="button" data-see="product" aria-pressed="true">{t('Product', '实物')}</button><button type="button" data-see="robot" aria-pressed="false">{t('Robot view', '机器人视角')}</button></div>
          </form>
          <div class="jobs" role="group" aria-label="{t('Common jobs', '常见任务')}">{jobs}</div>
          <div class="found"><p data-found aria-live="polite">{t('The first five tools are from Xilume and are coming next. Each one already has its full description.', '头五把来自熙联迈，即将推出，每把的完整描述现在就能看')}</p><p>{t('All drawn at one scale. One line is 50 mm.', '所有工具同一比例，一格 50 mm')}</p></div>
          <div class="wall" data-wall>
            {cards}
            <div class="nothing" data-none hidden>
              <h3 class="t-h2" data-none-title></h3>
              <p>{t('Tell us what the tool should do and we reply within one working day.', '告诉我们这把工具要做什么，我们一个工作日内回复')}</p>
              <p data-none-brief>{t('One of the open briefs below is close to it.', '下面的公开征集里有相近的工具')}</p>
              <a class="btn btn--ink" href="{t.url('request/')}">{t('Describe the job', '描述这个任务')}</a>
            </div>
          </div>
        </div>
      </section>

      <section class="band" id="briefs" aria-labelledby="briefs-title">
        <div class="wrap">
          <div class="headrow">
            <div class="band__head"><h2 id="briefs-title" class="t-h2">{t('Open briefs', '公开征集')}</h2><p>{t('Tools that arms need next. Design one, or tell us you need it.', '机械臂接下来需要的工具，你可以来设计，也可以告诉我们你需要它')}</p></div>
            <a class="line-link" href="{t.url('briefs/')}">{t('All briefs', '全部征集')}</a>
          </div>
          {rail(t)}
        </div>
      </section>
    </div>

    <section class="band" aria-labelledby="path-title">
      <div class="wrap">
        <h2 id="path-title" class="t-h2">{t('From a design to a working tool', '一份设计怎么变成能用的工具')}</h2>
        <ol class="path">{states}
        </ol>
      </div>
    </section>

    <section class="band band--join" aria-labelledby="sides-title">
      <div class="wrap">
        <h2 id="sides-title" class="visually-hidden">{t('Who it is for', '给谁用')}</h2>
        <div class="sides">
          <div class="side side--robot">
            <h3>{t('You build robot arms', '你做机械臂')}</h3>
            <ul><li>{t('Fit Basalt to the flange once.', '法兰上装一次 Basalt')}</li><li>{t('After that, any tool here mounts the same way.', '之后这里的工具都用同一种方式装上')}</li></ul>
            <a class="btn btn--light" href="{t.url('request/')}">{t('Request tools', '提交需求')}</a>
            {img('arm-cobot-night', 540, 1065, '', ' loading="lazy"')}
          </div>
          <div class="side side--maker">
            <h3>{t('You design tools', '你做工具设计')}</h3>
            <ul><li>{t('Paste a link, pick a licence, leave your email.', '贴上链接，选好许可证，留下邮箱')}</li><li>{t('Your name stays on the page.', '工具页上一直写着你的名字')}</li></ul>
            <a class="btn btn--light" href="{t.url('publish/')}">{t('Publish a design', '发布设计')}</a>
            {img('gripper-night', 384, 538, '', ' loading="lazy"')}
          </div>
        </div>
        <ul class="terms">{''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in terms)}</ul>
        <p class="terms__more"><a class="line-link" href="{t.url('policy/')}">{t('ToolPlace rules', 'ToolPlace 规则')}</a></p>
      </div>
    </section>

    <aside class="band band--join" aria-label="{t('Debug tools', '调试工具')}">
      <div class="wrap"><a class="corner" href="{t.p}/shop/"><img src="/images/tiles/octant.webp" width="900" height="563" alt="" loading="lazy" decoding="async"><span><b>{t('Debug tools', '调试工具')}</b><span>{t('CAN FD and serial adapters for robot development', '机器人开发用的 CAN FD 与串口适配器')}</span></span></a></div>
    </aside>'''
    page(t, '', t('ToolPlace: open tool designs for robot arms | Xilume', 'ToolPlace：机械臂工具的开放目录 | 熙联迈'),
         t('Browse open tool designs for robot arms, request the tools you need, or publish your own design. Every tool uses the same mount and the same description format.',
           '浏览机械臂工具的开放设计，提交你需要的工具，或发布你自己的设计。每把工具都用同一个接口和同一种描述格式'),
         body, 'home', ('/toolplace/toolplace.js',), kind='CollectionPage')


# ---------------------------------------------------------------- one page per tool
KINDS = {'plane': ('flat face', '平面'), 'edge': ('edge', '刃口'), 'point': ('point', '点')}
PARTS = {'sole': '底板', 'blade': '刀刃', 'bit': '批头', 'lens': '镜头', 'tip': '胶嘴'}


def numbers(t, tool):
    s, x = tool['spec'], size(tool)
    site, com = s['site'], [mm(v) for v in s['com']]
    part = site['name'] if not t.zh else f'{PARTS[site["name"]]}（{site["name"]}）'
    kind = KINDS[site['kind']][1 if t.zh else 0]
    span = f' {mm(site["size"][0])} × {mm(site["size"][1])} mm' if site['kind'] == 'plane' and site.get('size') else f' {mm(site["size"][0])} mm' if site['kind'] == 'edge' else ''
    rows = [(t('Mass', '质量'), f'{kg(s["mass"])} kg'),
            (t('Size', '尺寸'), f'{x[0]} × {x[1]} × {x[2]} mm'),
            (t('Centre of mass', '质心'), t(f'{com[2]} mm from the mount face', f'距安装面 {com[2]} mm')),
            (t('Working part', '工作部位'), t(f'{part.capitalize()}, {kind}{span}', f'{part}，{kind}{span}'))]
    if site.get('press'):
        rows.append((t('Press', '压力'), f'{site["press"][0]}–{site["press"][1]} N'))
    if site.get('speed'):
        rows.append((t('Speed', '速度'), t(f'Up to {site["speed"]:g} m/s', f'最高 {site["speed"]:g} m/s')))
    if site.get('dwell'):
        rows.append((t('In one place', '单点停留'), t(f'Up to {site["dwell"]} s', f'最长 {site["dwell"]} s')))
    rows.append((t('Level', '等级'), t(f'{s["level"]}, actuating', f'{s["level"]}，带驱动')))
    return rows


def spec_table(rows, cls='spec'):
    return f'<table class="{cls}"><tbody>' + ''.join(f'<tr><th scope="row">{a}</th><td>{b}</td></tr>' for a, b in rows) + '</tbody></table>'


def drawing(t, tool):
    """Two views with sizes, in millimetres. Long tools lie along the page, the iron stands."""
    key, length = tool['key'], tool['len']
    s, (dx, dy, dz) = tool['spec'], size(tool)
    com, site = mm(s['com'][2]), s['site']
    a = 'marker-start="url(#a)" marker-end="url(#a)"'
    label = lambda x, y, text, extra='': f'<text x="{x:g}" y="{y:g}"{extra}>{text}</text>'
    out = []
    if dy > dz:                                                   # wide and short: two upright views side by side
        wx, wy, gap, left, head = 124, 260, 46, 40, 26
        c1, c2 = left + wx / 2, left + wx + gap + wy / 2
        W, H = left + wx + gap + wy + 8, head + length + 40
        fs = W / 58
        for c, w, d, name in ((c1, wx, dx, f'{key}-line-x'), (c2, wy, dy, f'{key}-line-y')):
            out.append(f'<image href="/images/toolplace/{name}.webp" x="{c - w / 2:g}" y="{head - 8}" width="{w}" height="{length + 18}"/>')
            y = head + length + 17
            out.append(f'<path class="ext" d="M{c - d / 2:g} {head + length + 4}V{y + 4}M{c + d / 2:g} {head + length + 4}V{y + 4}"/><path class="dim" d="M{c - d / 2:g} {y}H{c + d / 2:g}" {a}/>' + label(c, y + fs * 1.25, f'{d} mm', ' text-anchor="middle"'))
            out.append(f'<path class="axis" d="M{c:g} {head - 14}V{head + length + 9}"/>')
        x = left - 18
        out.append(f'<path class="ext" d="M{x - 4} {head}H{c1 - dx / 2 - 3:g}M{x - 4} {head + length}H{c1 - dx / 2 - 3:g}"/><path class="dim" d="M{x} {head}V{head + length}" {a}/>')
        out.append(f'<text x="{x - 4:g}" y="{head + length / 2:g}" text-anchor="middle" transform="rotate(-90 {x - 4:g} {head + length / 2:g})">{length} mm</text>')
        half = mm(site['size'][1]) / 2
        out.append(f'<path class="work" d="M{c2 - half:g} {head + length + 0.6:g}H{c2 + half:g}"/><circle class="com" cx="{c2:g}" cy="{head + com}" r="2.6"/><circle class="com" cx="{c1:g}" cy="{head + com}" r="2.6"/>')
        out.append(f'<path class="lead" d="M{c1 + 5:g} {head + com}H{c1 + dx / 2 + 12:g}"/>' + label(c1 + dx / 2 + 14, head + com - fs * 0.2, t('Centre', '质心')) + label(c1 + dx / 2 + 14, head + com + fs * 1.0, f'{com} mm', ' class="soft"'))
    else:                                                         # long: two views, one under the other, mount at the left
        r, left, right, head = 30, 20, 30, 16
        W = left + length + right
        fs = W / 48
        lane = max(r, 24)
        head = fs * 2.4
        c1 = head + lane
        c2 = c1 + 2 * lane + fs * 1.6
        H = c2 + lane + fs * 4.2
        for c, name, d in ((c1, f'{key}-line-y', dy), (c2, f'{key}-line-x', dx)):
            out.append(f'<g transform="translate({left} {c:g}) rotate(-90)"><image href="/images/toolplace/{name}.webp" x="-44" y="-8" width="88" height="{length + 18}"/></g>')
            out.append(f'<path class="axis" d="M{left - 12} {c:g}H{left + length + 12}"/><circle class="com" cx="{left + com}" cy="{c:g}" r="{fs * 0.26:g}"/>')
        y = c2 + lane + fs * 1.5
        out.append(f'<path class="ext" d="M{left} {c2 + lane + 1:g}V{y + 3:g}M{left + length} {c2 + 4:g}V{y + 3:g}"/><path class="dim" d="M{left} {y:g}H{left + length}" {a}/>' + label(left + length / 2, y + fs * 1.3, f'{length} mm', ' text-anchor="middle"'))
        out.append(f'<path class="ext" d="M{left + com} {c1 - lane - fs * 0.5:g}V{c1:g}"/>' + label(left + com, c1 - lane - fs * 0.9, t(f'Centre of mass, {com} mm', f'质心，{com} mm'), ' text-anchor="middle"'))
        if site['kind'] == 'edge':
            z0, span, off = mm(site['at'][2]) - mm(site['size'][0]) / 2, mm(site['size'][0]), mm(site['at'][1])
            out.append(f'<path class="work" d="M{left + z0:g} {c1 + off:g}H{left + z0 + span:g}"/>')
            out.append(label(left + z0 + span / 2, c1 - lane + fs * 0.4, t(f'Working part, {span} mm', f'工作部位，{span} mm'), ' text-anchor="middle"'))
        elif site['kind'] == 'plane':
            half = mm(site['size'][0]) / 2
            for c in (c1, c2):
                out.append(f'<path class="work" d="M{left + length + 0.6:g} {c - half:g}V{c + half:g}"/>')
        else:
            for c in (c1, c2):
                out.append(f'<circle class="workdot" cx="{left + length}" cy="{c:g}" r="{fs * 0.28:g}"/>')
        if site['kind'] != 'edge':
            out.append(label(left + length + right - 2, c1 - lane - fs * 0.9, t('Working part', '工作部位'), ' text-anchor="end"') + f'<path class="ext" d="M{left + length:g} {c1 - lane - fs * 0.5:g}V{c1 - (mm(site["size"][0]) / 2 + 2 if site["kind"] == "plane" else fs * 0.5):g}"/>')
    name = t.of(tool['name'])
    return f'''<div class="draw"><svg viewBox="0 0 {W:g} {H:.1f}" style="--fs:{fs:.2f}px" role="img" aria-label="{t(f'{name}, two views with sizes', f'{name}，两个方向的尺寸图')}"><defs><marker id="a" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="{fs * 0.62:.2f}" markerHeight="{fs * 0.62:.2f}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 1.6 9.6 5 0 8.4Z" fill="#4b566c"/></marker></defs>{''.join(out)}</svg></div>'''


def tool_page(t, tool):
    s, x, name = tool['spec'], size(tool), t.of(tool['name'])
    site, com = s['site'], s['com']
    facts = [(f'{kg(s["mass"])} kg', t('Mass', '质量')), (f'{x[0]} × {x[1]} × {x[2]} mm', t('Size', '尺寸'))]
    if site.get('press'):
        facts.append((f'{site["press"][0]}–{site["press"][1]} N', t('Press', '压力')))
    part = site['name'].capitalize() if not t.zh else PARTS[site['name']]
    states = [t('Description', '描述'), t('Shape', '外形'), t('Run on an arm', '上臂运行'), t('Clip', '实拍视频')]
    track = ''.join(f'<li{" class=\"is-done\"" if i < tool["steps"] else ""}>{n}</li>' for i, n in enumerate(states))
    text = ''.join(f'<div><dt>{k}</dt><dd>{escape(s["card"][k])}</dd></div>' for k in ('what', 'does', 'use', 'avoid', 'done', 'fail'))
    size_card = sum(len(v.encode()) for v in s['card'].values())
    others = [o for o in TOOLS if o is not tool]
    where = ','.join(f'{v:g}' for v in site['at'])
    centre = ','.join(f'{v:g}' for v in com)
    body = f'''
    <section class="tl" aria-labelledby="tl-title">
      <div class="wrap">
        <div class="tl__stage" data-model="{tool['key']}" data-turn="{tool['turn']}" data-w="{tool['w']}" data-h="{tool['h']}" data-len="{tool['len']}" data-front="{tool['front']}" data-shape="/toolplace/{tool['slug']}/shape.ply">
          <img class="tl__poster" src="/images/toolplace/{tool['key']}-poster.webp" width="{POSTER[tool['key']][0]}" height="{POSTER[tool['key']][1]}" alt="{escape(t.of(tool['alt']), quote=True)}" fetchpriority="high">
          <canvas tabindex="0" role="img" aria-label="{t(f'{name}, 3D model. Drag or use the arrow keys to turn it.', f'{name}的 3D 模型，拖动或用方向键转动')}"></canvas>
          <div class="tl__tags" aria-hidden="true">
            <div class="tl__tag" data-at="{centre}"><p><b>{t('Centre of mass', '质心')}</b><span>{t(f'{mm(com[2])} mm from the mount', f'距安装面 {mm(com[2])} mm')}</span></p></div>
            <div class="tl__tag" data-at="{where}"><p><b>{t('Working part', '工作部位')}</b><span>{part}{t(', ', '，')}{KINDS[site['kind']][1 if t.zh else 0]}</span></p></div>
          </div>
          <div class="tl__bar"><div class="flip flip--night" role="group" aria-label="{t('View', '视图')}"><button type="button" data-view="product" aria-pressed="true">{t('Product', '实物')}</button><button type="button" data-view="robot" aria-pressed="false">{t('Robot view', '机器人视角')}</button></div><span>{t('Drag to turn', '拖动旋转')}</span></div>
        </div>
        <div class="tl__info">
          <p class="trail"><a href="{t.url()}">ToolPlace</a><span>{t('By', '来自')} {tool['maker'] if not t.zh else '熙联迈'}</span></p>
          <h1 id="tl-title" class="t-display">{name}</h1>
          <p class="tl__does">{t.of(tool['does'])}</p>
          <ul class="facts">{''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in facts)}</ul>
          <div class="track"><p>{t('Coming next', '即将推出')}<span>{t(f'{tool["steps"]} of 4 steps done', f'4 步里完成了 {tool["steps"]} 步')}</span></p><ol>{track}</ol></div>
          <div class="actions"><a class="btn btn--light" href="{t.url('request/')}?tool={tool['key']}" data-take="{tool['key']}">{t('Request this tool', '我要这把工具')}</a><a class="line-link" href="#files">{t('Files', '文件')}</a></div>
        </div>
      </div>
    </section>

    <div class="sheet">
      <section class="band" aria-labelledby="reads-title">
        <div class="wrap">
          <div class="band__head"><h2 id="reads-title" class="t-h2">{t('What the robot reads', '机器人读到什么')}</h2><p>{t('This text is stored in the tool. The controls beside it are built from the same description, so you can try them here.', '左边的文字存在工具里，右边的控制项由同一份描述生成，可以直接试')}</p></div>
          <div class="reads">
            <dl class="card" lang="en">{text}</dl>
            <div class="live__panel" data-panel="{tool['key']}"><p class="live__none">{t('Controls need JavaScript', '控制项需要启用 JavaScript')}</p></div>
          </div>
          <p class="under"><span>{size_card} / 512 {t('bytes', '字节')}</span><span>ToolIF 1.0</span><a class="line-link" href="{t.p}/toolif/">{t('How ToolIF works', 'ToolIF 怎么工作')}</a></p>
        </div>
      </section>

      <section class="band" aria-labelledby="size-title">
        <div class="wrap">
          <div class="band__head"><h2 id="size-title" class="t-h2">{t('Size and limits', '尺寸与限制')}</h2></div>
          <div class="sized">
            {drawing(t, tool)}
            {spec_table(numbers(t, tool))}
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="arm-title">
        <div class="wrap">
          <div class="armline">
            <div><h2 id="arm-title" class="t-h2">{t('On your arm', '装在你的机械臂上')}</h2>{arm_select(t, 'arm', ' class="sel" aria-labelledby="arm-title"')}</div>
            <div><p class="armline__none" data-noarm>{t(f'This tool weighs {kg(s["mass"])} kg. Choose an arm to see how much of its payload that takes.', f'这把工具重 {kg(s["mass"])} kg，选一只机械臂，看它占多少负载')}</p>{load_bar(tool)}<p class="armline__none" data-witharm hidden>{t('Tool alone. Basalt and the work itself add to the load.', '只算工具本身，Basalt 和工件的重量要另外加上')}</p></div>
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="get-title">
        <div class="wrap get">
          <div class="band__head"><h2 id="get-title" class="t-h2">{t('How to get it', '怎么拿到它')}</h2><a class="btn btn--ink" href="{t.url('request/')}?tool={tool['key']}" data-take="{tool['key']}">{t('Request this tool', '我要这把工具')}</a></div>
          {steps(GET(t))}
        </div>
      </section>

      <section class="band" id="files" aria-labelledby="files-title">
        <div class="wrap get">
          <div class="band__head"><h2 id="files-title" class="t-h2">{t('Files', '文件')}</h2><p>{t('Load them into your planner or simulator before you have the tool.', '拿到工具之前，可以先放进规划或仿真软件')}</p></div>
          <div class="files">
            <a href="/toolplace/{tool['slug']}/tool.json" download="{tool['slug']}.json"><b>{t('Description', '描述')}</b><span>JSON, {FILE_KB[tool['slug']][0]} KB</span></a>
            <a href="/toolplace/{tool['slug']}/shape.ply" download="{tool['slug']}.ply"><b>{t('Shape', '外形')}</b><span>PLY, {t(f'{tool["points"]:,} points', f'{tool["points"]:,} 个点')}, {FILE_KB[tool['slug']][1]} KB</span></a>
          </div>
        </div>
      </section>
    </div>

    <section class="band" aria-labelledby="more-title">
      <div class="wrap">
        <div class="headrow"><h2 id="more-title" class="t-h2">{t('More tools', '其他工具')}</h2><a class="line-link" href="{t.url()}#tools">{t('All tools', '全部工具')}</a></div>
        <div class="more">
          {(chr(10) + '          ').join(card(t, o).replace(' wc--tall', '') for o in others)}
        </div>
      </div>
    </section>'''
    trail = [(name, f'{SITE}{t.tool(tool)}')]
    page(t, tool['slug'] + '/', t(f'{name} for robot arms | ToolPlace', f'机械臂用{name} | ToolPlace'),
         t(f'{t.of(tool["does"])} {kg(s["mass"])} kg, {x[2]} mm long. Read its ToolIF description, limits and controls, turn the 3D model, and request it from Xilume.',
           f'{t.of(tool["does"])}。{kg(s["mass"])} kg，长 {x[2]} mm。查看它的 ToolIF 描述、限制和控制项，转动 3D 模型，并向熙联迈提交需求'),
         body, 'tool', ('/toolif/tools.js', '/toolif/viewer.js', '/toolplace/toolplace.js', '/toolplace/model.mjs'), f'/images/toolplace/og-{tool["key"]}.jpg', trail)


# ---------------------------------------------------------------- briefs
def briefs(t):
    level = {0: t('0, passive', '0，无源'), 1: t('1, sensing', '1，传感'), 2: t('2, actuating', '2，带驱动')}
    rows = ''
    for b in BRIEFS:
        name = t.of(b['name'])
        table = [(t('Level', '等级'), level[b['level']]), (t('Controls', '控制'), t.of(b['controls'])), (t('Readings', '读数'), t.of(b['readings'])), (t('Working part', '工作部位'), t.of(b['working'])), (t('Mount', '接口'), 'Basalt')]
        rows += f'''
          <article class="brief" id="{b['slug']}">
            <div class="brief__art" style="--side:{b['side']}">{img(f"{b['key']}-day", round(b['side'] * 6.4), round((b['len'] + 18) * 3.2), t(f'Line drawing of a {name.lower()} for a robot arm.', f'机械臂用{name}的线稿'), ' loading="lazy"')}</div>
            <div class="brief__body"><h2>{name}</h2><p>{t.of(b['does'])}</p><div class="actions"><a class="btn btn--ink" href="{t.url('publish/')}?brief={b['key']}">{t('Design this tool', '我来设计')}</a><a class="line-link" href="{t.url('request/')}?tool={b['key']}" data-take="{b['key']}">{t('I need this tool', '我需要它')}</a></div></div>
            {spec_table(table)}
          </article>'''
    body = top(t, t('Open briefs', '公开征集'), t('Six tools that robot arms need next. None of them is built yet, so the design is still open.', '机械臂接下来需要的六把工具，都还没有做出来，设计方案等你来定')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Briefs', '征集列表')}">
        <div class="wrap">{rows}
        </div>
      </section>
    </div>''' + closing(t, t('Is your tool not here?', '这里没有你要的工具？'), f'<a class="btn btn--light" href="{t.url("request/")}">{t("Describe the job", "描述这个任务")}</a><a class="line-link" href="{t.url("publish/")}">{t("Publish your own design", "发布你自己的设计")}</a>')
    page(t, 'briefs/', t('Open tool briefs for robot arms | ToolPlace', '机械臂工具公开征集 | ToolPlace'),
         t('Six tools that robot arms need next: gripper, suction cup, soldering iron, pipette, kitchen turner and brush. Design one, or tell Xilume that you need it.',
           '机械臂接下来需要的六把工具：夹爪、吸盘、电烙铁、移液器、锅铲和刷子。你可以来设计，也可以告诉熙联迈你需要它'),
         body, 'briefs', ('/toolplace/toolplace.js',), trail=[(t('Open briefs', '公开征集'), SITE + t.url('briefs/'))])


# ---------------------------------------------------------------- arms
def arms(t):
    needs = [(t('Flange', '法兰'), f'ISO 9409{NB}1{NB}50{NB}4{NB}M6'), (t('Supply', '供电'), t('24 V DC', '24 V 直流')), (t('Bus', '总线'), t(f'CAN or RS{NB}485', f'CAN 或 RS{NB}485')), (t('Space at the flange', '法兰处空间'), 'Ø70 × 31.5 mm')]
    loads = ''.join(f'<li><a class="line-link" href="{t.tool(x)}">{t.of(x["name"])}</a>{load_bar(x).replace("<span></span>", "<span hidden></span>")}<output data-load="{x["key"]}">{kg(x["spec"]["mass"])} kg</output></li>' for x in sorted(TOOLS, key=lambda v: v['spec']['mass']))
    host = lambda u: re.sub(r'^www\.', '', u.split('/')[2])
    rows = ''
    for a in ARMS:
        flange = escape(a['flange']).replace('-', NB) if a.get('flange') else t('Not published', '未公布')
        same = bool(a.get('same'))
        power = a.get('power', {}).get(t.key) or t('Not published', '未公布')
        rows += f'''
              <tr><th scope="row">{escape(a['model'])}<span>{escape(a['maker'])}</span></th><td data-label="{t('Payload', '负载')}">{a['payload_kg']:g} kg</td><td data-label="{t('Reach', '臂展')}">{a['reach_mm']:g} mm</td><td data-label="{t('Flange', '法兰')}"><div>{f'<span class="same">{flange}</span>' if same else flange}</div></td><td data-label="{t('Supply at the flange', '法兰处供电')}"><div>{power}</div></td><td data-label="{t('Source', '来源')}"><a href="{escape(a['source'], quote=True)}" rel="nofollow noopener">{host(a['source'])}</a></td></tr>'''
    table = f'''
      <section class="band" id="list" aria-labelledby="list-title">
        <div class="wrap">
          <div class="band__head"><h2 id="list-title" class="t-h2">{t('Published arm data', '各家公布的数据')}</h2><p>{t('Copied from each maker. A dot marks the flange pattern that Basalt also uses.', '数据来自各家官网，圆点表示法兰孔位与 Basalt 相同')}</p></div>
          <table class="armtable"><thead><tr><th>{t('Arm', '机械臂')}</th><th>{t('Payload', '负载')}</th><th>{t('Reach', '臂展')}</th><th>{t('Flange', '法兰')}</th><th>{t('Supply at the flange', '法兰处供电')}</th><th>{t('Source', '来源')}</th></tr></thead><tbody>{rows}
            </tbody></table>
          <p class="note armnote">{t('Names belong to their owners. Being on this list does not mean that a maker endorses Xilume, or that a tool has been run on the arm. Check the maker&#8217;s current datasheet before you order.', '名称归各公司所有。列在这里不代表厂商认可熙联迈，也不代表工具在这只臂上运行过，订购前请以厂商最新资料为准')}</p>
        </div>
      </section>''' if ARMS else ''
    body = top(t, t('Robot arms', '机械臂'), t('What Basalt needs from an arm, and how much each tool weighs on it.', 'Basalt 对机械臂有什么要求，每把工具又占多少负载')) + f'''

    <section class="band band--join" aria-labelledby="needs-title">
      <div class="wrap">
        <h2 id="needs-title" class="visually-hidden">{t('What Basalt needs', 'Basalt 的要求')}</h2>
        <dl class="needs">{''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in needs)}</dl>
      </div>
    </section>

    <div class="sheet">
      <section class="band" aria-labelledby="load-title">
        <div class="wrap armpick">
          <div class="band__head"><h2 id="load-title" class="t-h2">{t('Weight on your arm', '占多少负载')}</h2><p>{t('Tool alone. Basalt and the work itself add to the load.', '只算工具本身，Basalt 和工件的重量要另外加上')}</p>{arm_select(t, 'arm', ' class="sel" aria-labelledby="load-title"')}</div>
          <ul class="loads">{loads}</ul>
        </div>
      </section>{table}
    </div>''' + closing(t, t('You make an arm that is not here?', '你做的机械臂不在这里？'), f'<a class="btn btn--light" href="{t.p}/integration/#start">{t("Send your arm’s data", "发来机械臂资料")}</a><a class="line-link" href="{t.p}/products/basalt/#spec">{t("Basalt specification", "Basalt 规格")}</a>')
    page(t, 'arms/', t('Robot arms and tool weight | ToolPlace', '机械臂与工具负载 | ToolPlace'),
         t('What Basalt needs from a robot arm: flange, supply, bus and space. Compare tool weight with the published payload of common arms.',
           'Basalt 对机械臂的要求：法兰、供电、总线和空间。对照常见机械臂公布的负载，看每把工具占多少'),
         body, 'arms', ('/toolplace/toolplace.js',), trail=[(t('Robot arms', '机械臂'), SITE + t.url('arms/'))])


# ---------------------------------------------------------------- forms
def hidden(t, path, subject, reply):
    fields = [('_url', SITE + t.url(path)), ('_subject', f'{subject} — {t("English", "中文")}'), ('_template', 'table'), ('language', t('en', 'zh-CN')), ('_captcha', 'true'), ('_autoresponse', reply)]
    return '\n            '.join(f'<input type="hidden" name="{n}" value="{escape(v, quote=True).replace(chr(10), "&#10;")}">' for n, v in fields)


def reply(t, en, zh):
    return t(f'Thank you for writing to Xilume\n\nHello,\n{en}\n\nBest regards,\nXilume Team\ncontact@xilume.co\nxilume.co\n\nThis is an automated confirmation email.',
             f'感谢你联系熙联迈\n\n你好，\n{zh}\n\n熙联迈团队\ncontact@xilume.co\nxilume.co\n\n此邮件为系统自动确认。')


def chips(name, items, checked=None, required=False):
    return '<div class="chips">' + ''.join(f'<label><input type="radio" name="{name}" value="{escape(v, quote=True)}"{" checked" if v == checked else ""}{" required" if required and i == 0 else ""}><span>{text}</span></label>' for i, (v, text) in enumerate(items)) + '</div>'


def end_of_form(t, button, note_en, note_zh, extra=''):
    return f'''<div class="honey" aria-hidden="true"><label for="f-web">Leave this field empty</label><input id="f-web" type="text" name="_honey" tabindex="-1" autocomplete="off"></div>
            <div class="send"><button class="btn btn--ink" type="submit">{button}</button>{extra}</div>
            <p class="form__status">{t('Sending opens FormSubmit, where you complete a verification step. You can also write to <a href="mailto:contact@xilume.co">contact@xilume.co</a>', '提交后将打开 FormSubmit 页面完成验证，也可以直接发邮件到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>')}</p>
            <p class="note">{t(note_en, note_zh)}</p>'''


LICENCES = [
    ('Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', ('Anyone may build and sell it', '谁都可以制作和销售'), ('CERN-OHL-P, MIT, Apache-2.0 or CC BY. You are named as the designer.', 'CERN-OHL-P、MIT、Apache-2.0 或 CC BY，写明你是设计者')),
    ('Reciprocal (CERN-OHL-S, CC BY-SA)', ('Anyone may, and changes must be shared', '谁都可以，但改动也要公开'), ('CERN-OHL-S or CC BY-SA.', 'CERN-OHL-S 或 CC BY-SA')),
    ('Non-commercial', ('To sell it, they ask you first', '要销售，得先问你'), ('For example CC BY-NC. Building one for yourself is fine.', '例如 CC BY-NC，自己做一把来用没有问题')),
    ('Not decided', ('Not decided yet', '还没想好'), ('We go through the options with you by email.', '我们用邮件和你一起选')),
]


def publish(t):
    opt = f'<small>{t("Optional", "选填")}</small>'
    control = lambda i: f'''<div class="rowx" data-row><input name="control_{i}_name" aria-label="{t(f'Control {i}: name', f'控制 {i}：名称')}" placeholder="{['heat', 'speed', '', ''][i - 1]}" maxlength="40"><select name="control_{i}_type" aria-label="{t(f'Control {i}: type', f'控制 {i}：类型')}"><option value="">{t('Type', '类型')}</option><option value="on/off">{t('On / off', '开 / 关')}</option><option value="level">{t('Level', '数值')}</option></select><input name="control_{i}_unit" aria-label="{t(f'Control {i}: unit', f'控制 {i}：单位')}" placeholder="%" maxlength="12"><input name="control_{i}_min" aria-label="{t(f'Control {i}: minimum', f'控制 {i}：最小值')}" type="number" step="any" placeholder="0"><input name="control_{i}_max" aria-label="{t(f'Control {i}: maximum', f'控制 {i}：最大值')}" type="number" step="any" placeholder="100"></div>'''
    reading = lambda i: f'''<div class="rowx rowx--2" data-row><input name="reading_{i}_name" aria-label="{t(f'Reading {i}: name', f'读数 {i}：名称')}" placeholder="{['on_time', 'temperature', '', ''][i - 1]}" maxlength="40"><input name="reading_{i}_unit" aria-label="{t(f'Reading {i}: unit', f'读数 {i}：单位')}" placeholder="{['s', '°C', '', ''][i - 1]}" maxlength="12"></div>'''
    licences = ''.join(f'<label><input type="radio" name="licence" value="{escape(v, quote=True)}"{" checked" if v == "Not decided" else ""}><b>{t(*a)}</b><span>{t(*b)}</span></label>' for v, a, b in LICENCES)
    form = f'''<form class="form" method="post" action="https://formsubmit.co/contact@xilume.co" data-tool-form>
            {hidden(t, 'publish/', 'ToolPlace design', reply(t, 'We have received your design. We will check the link and reply within one working day.' + chr(10) + 'To add drawings, photos or a datasheet, simply reply to this email.', '我们已收到你的设计，会先核对链接，并在一个工作日内回复。' + chr(10) + '如需补充图纸、照片或规格书，直接回复本邮件即可。'))}
            <div class="group">
              <fieldset class="field"><legend>{t('What would you like?', '你想做什么？')}</legend>{chips('goal', [('List it on ToolPlace', t('List it on ToolPlace', '上架到 ToolPlace')), ('Only write the description', t('Only write its description', '只写工具描述'))], 'List it on ToolPlace')}</fieldset>
              <div class="field big"><label for="f-what">{t('What is the tool?', '这是什么工具？')}</label><input id="f-what" name="tool_what" type="text" placeholder="{t('cable stripper', 'cable stripper / 剥线器')}" maxlength="80" required data-k="what"></div>
              <div class="field big"><label for="f-link">{t('Link to the design', '设计链接')}</label><input id="f-link" name="design_link" type="url" placeholder="https://" maxlength="300" inputmode="url" required data-link><p class="field__hint">{t('A repository, a CAD page, a PDF or a product page. Anyone must be able to open it.', '代码仓库、CAD 页面、PDF 或产品页都可以，要能公开打开')}</p></div>
            </div>
            <div class="group">
              <fieldset class="field"><legend>{t('What may others do with it?', '别人可以怎么用它？')}</legend><div class="lic">{licences}</div></fieldset>
            </div>
            <div class="group">
              <div class="form__row">
                <div class="field"><label for="f-email">{t('Email', '邮箱')}</label><input id="f-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" inputmode="email" maxlength="254" required></div>
                <div class="field"><label for="f-name">{t('Name on the page', '页面上的署名')}{opt}</label><input id="f-name" name="name" type="text" autocomplete="name" maxlength="100"></div>
              </div>
            </div>
            <details class="fold" data-fold>
              <summary><span>{t('Add details now', '现在就补充资料')}<small>{t('Optional. It makes the description faster to write.', '选填，写描述会更快')}</small></span></summary>
              <div>
                <p class="starter" data-starter hidden><button class="add" type="button" data-example>{t('Fill with an example', '填入示例')}</button><button class="add" type="button" data-clear>{t('Clear the details', '清空资料')}</button></p>
                <div class="group">
                  <h2>{t('How it works', '怎么用')}<small>{t('Short sentences. English preferred.', '请用短句，可以写中文，我们会译成英文')}</small></h2>
                  <div class="field"><label for="f-does">{t('What it does', '它做什么')}</label><input id="f-does" name="tool_does" type="text" placeholder="Removes the jacket from the end of a cable." maxlength="140" data-k="does"></div>
                  <div class="field"><label for="f-use">{t('How to use it', '怎么用')}</label><textarea id="f-use" name="card_use" rows="2" maxlength="300" data-k="use" placeholder="Put the cable end in the slot. Set grip to on. Pull back 30 mm."></textarea></div>
                  <div class="field"><label for="f-avoid">{t('What to avoid', '不能做什么')}</label><textarea id="f-avoid" name="card_avoid" rows="2" maxlength="300" data-k="avoid" placeholder="Do not use it on a live cable."></textarea></div>
                  <div class="form__row">
                    <div class="field"><label for="f-done">{t('Done when', '怎样算完成')}</label><input id="f-done" name="card_done" type="text" placeholder="The copper is bare." maxlength="160" data-k="done"></div>
                    <div class="field"><label for="f-fail">{t('If it fails', '出问题时')}</label><input id="f-fail" name="card_fail" type="text" placeholder="The jacket slips: set grip to off and try again." maxlength="160" data-k="fail"></div>
                  </div>
                  <fieldset class="field"><legend>{t('Level', '等级')}</legend>{chips('level', [('0 passive', t('Passive', '无源')), ('1 sensing', t('Sensing', '传感')), ('2 actuating', t('Actuating', '带驱动'))], '2 actuating')}<p class="field__hint">{t('Passive: nothing to control. Sensing: reports readings. Actuating: takes commands.', '无源：无需控制；传感：回传读数；带驱动：接收指令')}</p></fieldset>
                </div>
                <div class="group">
                  <h2>{t('Body', '外形')}<small>{t('Length starts at the mount face.', '长度从安装面算起')}</small></h2>
                  <div class="form__row form__row--4">
                    <div class="field"><label for="f-mass">{t('Mass, kg', '质量 kg')}</label><input id="f-mass" name="mass_kg" type="number" placeholder="0.4" step="any" min="0" inputmode="decimal"></div>
                    <div class="field"><label for="f-x">{t('Width, mm', '宽 mm')}</label><input id="f-x" name="size_x_mm" type="number" placeholder="60" step="any" min="0" inputmode="decimal"></div>
                    <div class="field"><label for="f-y">{t('Depth, mm', '深 mm')}</label><input id="f-y" name="size_y_mm" type="number" placeholder="60" step="any" min="0" inputmode="decimal"></div>
                    <div class="field"><label for="f-z">{t('Length, mm', '长 mm')}</label><input id="f-z" name="size_z_mm" type="number" placeholder="180" step="any" min="0" inputmode="decimal"></div>
                  </div>
                  <div class="form__row">
                    <div class="field"><label for="f-site">{t('Working part', '工作部位')}</label><input id="f-site" name="working_part" type="text" placeholder="blade" maxlength="40"><p class="field__hint">{t('The part that touches the work.', '接触工件的部位')}</p></div>
                    <fieldset class="field"><legend>{t('Its shape', '它的形状')}</legend>{chips('working_part_kind', [('plane', t('Flat face', '平面')), ('edge', t('Edge', '刃口')), ('point', t('Point', '点'))], 'plane')}</fieldset>
                  </div>
                </div>
                <div class="group" data-needs="2">
                  <h2>{t('Controls', '控制')}<small>{t('What the robot can set.', '机器人能设定的量')}</small></h2>
                  <div class="rows"><div class="rowx rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Type', '类型')}</span><span>{t('Unit', '单位')}</span><span>{t('Min', '最小')}</span><span>{t('Max', '最大')}</span></div>{''.join(control(i) for i in range(1, 5))}</div>
                  <button class="add" type="button" data-add hidden>{t('Add a control', '再加一项')}</button>
                </div>
                <div class="group" data-needs="1">
                  <h2>{t('Readings', '读数')}<small>{t('What the tool reports.', '工具回传的量')}</small></h2>
                  <div class="rows"><div class="rowx rowx--2 rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Unit', '单位')}</span></div>{''.join(reading(i) for i in range(1, 5))}</div>
                  <button class="add" type="button" data-add hidden>{t('Add a reading', '再加一项')}</button>
                </div>
                <div class="group" data-needs="1">
                  <h2>{t('Power and bus', '供电与总线')}</h2>
                  <div class="form__row">
                    <fieldset class="field"><legend>{t('Supply', '供电')}</legend>{chips('supply', [('24 V', '24 V'), ('5 V', '5 V'), ('other', t('Other', '其他'))])}</fieldset>
                    <div class="field"><label for="f-amp">{t('Max current, A', '最大电流 A')}</label><input id="f-amp" name="max_current_a" type="number" placeholder="3" step="any" min="0" inputmode="decimal"></div>
                  </div>
                  <fieldset class="field"><legend>{t('Bus', '总线')}</legend>{chips('bus', [('CAN', 'CAN'), ('RS-485', f'RS{NB}485'), ('not sure', t('Not sure', '不确定'))])}</fieldset>
                </div>
                <div class="group"><div class="field"><label for="f-notes">{t('Notes', '补充说明')}</label><textarea id="f-notes" name="notes" rows="3" maxlength="3000"></textarea></div></div>
              </div>
            </details>
            <input type="hidden" name="brief" value="" data-brief>
            <textarea name="description" hidden aria-hidden="true" tabindex="-1" data-compiled></textarea>
            {end_of_form(t, t('Send', '提交'), 'Used only to list and describe your tool. Sent via <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a>.', '仅用于上架和描述你的工具，通过 <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a> 发送', f'<button class="btn btn--line" type="button" data-save hidden>{t("Save a copy", "保存一份")}</button><a class="line-link" href="/toolif/describe/toolif-tool-form.pdf">{t("Blank form, PDF", "空白表格（PDF，英文）")}</a>')}
          </form>'''
    hints = [('what', t('What is the tool?', '这是什么工具？')), ('does', t('What it does', '它做什么')), ('use', t('How to use it', '怎么用')), ('avoid', t('What to avoid', '不能做什么')), ('done', t('Done when', '怎样算完成')), ('fail', t('If it fails', '出问题时'))]
    aside = f'''<div class="stick">
            <div class="after">
              <h2>{t('What happens next', '接下来会发生什么')}</h2>
              <ol>
                <li><span><b>{t('We check the link', '我们核对链接')}</b><br>{t('Files open, licence clear. We reply within one working day.', '文件能打开、许可证清楚，一个工作日内回复')}</span></li>
                <li><span><b>{t('We write the description', '我们写描述')}</b><br>{t('Together with you, in ToolIF 1.0 (first one free).', '和你一起，用 ToolIF 1.0 格式（初次免费）')}</span></li>
                <li><span><b>{t('Your tool goes live', '工具上架')}</b><br>{t('With your name, your link and your licence.', '写明你的名字、链接和许可证')}</span></li>
              </ol>
              <p>{t('0% commission and no listing fee.', '佣金 0%，没有上架费')} <a href="{t.url('policy/')}">{t('Rules', '规则')}</a></p>
            </div>
            <aside class="preview mock" aria-labelledby="pv-title" data-preview hidden>
              <h2 id="pv-title">{t('What the robot will read', '机器人将读到')}</h2>
              <dl class="card" lang="en" data-pv-card>{''.join(f'<div><dt>{k}</dt><dd data-k="{k}" data-hint="{h}"></dd></div>' for k, h in hints)}</dl>
              <div class="meter" data-pv-meter><i></i><span>0 / 512 {t('bytes', '字节')}</span></div>
              <div class="preview__view"><canvas tabindex="0" role="img" aria-label="{t('The bounds of your tool, drawn from the size you enter.', '按你填的尺寸画出的工具外形范围')}"></canvas><p data-pv-empty>{t('Enter the size to see its outline', '填写尺寸后显示外形')}</p></div>
              <div class="live__panel" data-pv-panel><p class="live__none">{t('Controls and readings appear here', '控制项和读数会显示在这里')}</p></div>
            </aside>
          </div>'''
    body = top(t, t('Publish a design', '发布设计'), t('Paste a link, choose a licence and leave your email. Everything else can wait.', '贴上链接，选好许可证，留下邮箱，其余的以后再补')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Design form', '设计表单')}">
        <div class="wrap two">
          {form}
          {aside}
        </div>
      </section>
    </div>'''
    page(t, 'publish/', t('Publish a robot tool design | ToolPlace', '发布机械臂工具设计 | ToolPlace'),
         t('List your open tool design on ToolPlace with a link, a licence and an email. 0% commission. Xilume writes the ToolIF description with you (first one free).',
           '用一个链接、一份许可证和一个邮箱，把你的工具设计放上 ToolPlace。佣金 0%，熙联迈和你一起写 ToolIF 描述（初次免费）'),
         body, 'publish', ('/toolif/viewer.js', '/toolplace/toolplace.js', '/toolplace/forms.js'), trail=[(t('Publish a design', '发布设计'), SITE + t.url('publish/'))])


def request(t):
    opt = f'<small>{t("Optional", "选填")}</small>'

    def pick(item):
        brief = 'spec' not in item
        picture = f'{item["key"]}-day'
        w, h = round(item['side'] * 6.4), round((item['len'] + 18) * 3.2)
        return f'<label><input type="checkbox" name="{"brief" if brief else "tool"}_{item["slug"].replace("-", "_")}" value="yes" data-pick="{item["key"]}" data-name="{escape(item["name"]["en"], quote=True)}">{img(picture, w, h, "", " loading=\"lazy\"")}<span>{t.of(item["name"])}</span></label>'
    form = f'''<form class="form" method="post" action="https://formsubmit.co/contact@xilume.co" data-request-form>
            {hidden(t, 'request/', 'ToolPlace request', reply(t, 'We have received your request and will reply within one working day.' + chr(10) + 'To add drawings or details about your arm, simply reply to this email.', '我们已收到你的需求，会在一个工作日内回复。' + chr(10) + '如需补充图纸或机械臂资料，直接回复本邮件即可。'))}
            <div class="group">
              <fieldset class="field"><legend>{t('Tools', '工具')}</legend><div class="choose">{''.join(pick(x) for x in TOOLS)}</div></fieldset>
              <fieldset class="field"><legend>{t('Open briefs', '公开征集')}<small>{t('Not built yet', '还没有做出来')}</small></legend><div class="choose">{''.join(pick(x) for x in BRIEFS)}</div></fieldset>
              <div class="field"><label for="r-job">{t('Something else', '其他工具')}{opt}</label><textarea id="r-job" name="other_tool" rows="3" maxlength="3000" placeholder="{t('What should the arm do? For example: peel oranges, 200 an hour.', '想让机械臂做什么？例如：给橙子去皮，每小时 200 个')}" data-job-text></textarea></div>
              <p class="field__error" role="alert" data-need hidden>{t('Pick a tool or describe the job.', '请选一把工具，或描述要做的事')}</p>
            </div>
            <div class="group">
              <div class="form__row">
                <div class="field"><label for="r-arm">{t('Your arm', '你的机械臂')}{opt}</label><input id="r-arm" name="arm" type="text" maxlength="160" list="arm-list" placeholder="{t('Model, or flange and payload', '型号，或法兰与负载')}" autocomplete="off"><datalist id="arm-list">{''.join(f'<option value="{escape(a["maker"] + " " + a["model"], quote=True)}"></option>' for a in ARMS)}</datalist></div>
                <div class="field"><label for="r-qty">{t('How many of each', '每种几把')}{opt}</label><input id="r-qty" name="quantity" type="number" min="1" max="100000" step="1" inputmode="numeric" placeholder="1"></div>
              </div>
              <fieldset class="field"><legend>{t('When', '什么时候要')}</legend>{chips('timing', [('now', t('As soon as possible', '越快越好')), ('3 months', t('Within 3 months', '3 个月内')), ('exploring', t('Just looking', '先了解'))], 'exploring')}</fieldset>
            </div>
            <div class="group">
              <div class="form__row">
                <div class="field"><label for="r-email">{t('Email', '邮箱')}</label><input id="r-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" inputmode="email" maxlength="254" required></div>
                <div class="field"><label for="r-name">{t('Name or company', '姓名或公司')}{opt}</label><input id="r-name" name="name" type="text" autocomplete="name" maxlength="100"></div>
              </div>
              <div class="field"><label for="r-notes">{t('Notes', '补充说明')}{opt}</label><textarea id="r-notes" name="notes" rows="3" maxlength="3000"></textarea></div>
              <input type="hidden" name="tools" value="" data-summary>
            </div>
            {end_of_form(t, t('Send request', '提交需求'), 'Used only to reply to you. Sent via <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a>.', '仅用于回复你，通过 <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a> 发送')}
          </form>'''
    after = ''.join(f'<li><span><b>{h}</b><br>{p}</span></li>' for h, p in [
        (t('We reply within one working day', '一个工作日内回复'), t('With what is ready now and what is still in work.', '说明哪些已经能提供，哪些还在做')),
        (t('You get a quote', '你收到报价'), t('It names who builds the tool, the price and the lead time.', '写明由谁制作、价格和交期')),
        (t('You pay after you agree', '同意后再付款'), t('Nothing is charged on this page.', '这个页面不收任何费用'))])
    body = top(t, t('Request tools', '提交需求'), t('Pick the tools and tell us about the arm. We reply within one working day.', '选好工具，告诉我们用在哪只臂上，我们一个工作日内回复')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Request form', '需求表单')}">
        <div class="wrap two">
          {form}
          <div class="stick"><div class="after"><h2>{t('What happens next', '接下来会发生什么')}</h2><ol>{after}</ol><p>{t('The five tools from Xilume are coming next. Your request tells us which one to finish first.', '熙联迈的五把工具即将推出，你的需求会影响先做完哪一把')}</p></div></div>
        </div>
      </section>
    </div>'''
    page(t, 'request/', t('Request robot tools | ToolPlace', '提交机械臂工具需求 | ToolPlace'),
         t('Pick tools for your robot arm or describe the job. Xilume replies within one working day with who builds the tool, the price and the lead time.',
           '为你的机械臂选工具，或描述要做的事。熙联迈一个工作日内回复，说明由谁制作、价格和交期'),
         body, 'request', ('/toolplace/toolplace.js', '/toolplace/forms.js'), trail=[(t('Request tools', '提交需求'), SITE + t.url('request/'))])


# ---------------------------------------------------------------- manual
def fig(name, w, h, body='', view=None, label=''):
    v = view or f'0 0 {w} {h}'
    return f'<div class="fig"><svg viewBox="{v}" role="img" aria-label="{escape(label, quote=True)}"><image href="/images/toolplace/{name}.webp" width="{w}" height="{h}"/>{body}</svg></div>'


def call(points, x, y, text, soft='', anchor='start'):
    """A line from a dot on the drawing to its name."""
    (px, py), *rest = points
    path = f'M{px} {py}' + ''.join(f'L{a} {b}' for a, b in rest)
    dx = 10 if anchor == 'start' else -10
    return f'<path class="lead" d="{path}"/><circle class="dot" cx="{px}" cy="{py}" r="4.5"/><text x="{x + dx}" y="{y - (4 if soft else -6)}" text-anchor="{anchor}">{text}</text>' + (f'<text class="soft" x="{x + dx}" y="{y + 20}" text-anchor="{anchor}">{soft}</text>' if soft else '')


ARROW = '<marker id="m" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke="#0a56d8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></marker>'
WARN = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M11 3 20 19H2ZM11 9v4.6M11 16.4v.1"/></svg>'


def manual(t):
    toc_use = [('glance', t('Basalt at a glance', '认识 Basalt')), ('mount', t('Mount it on the arm', '装到机械臂上')), ('change', t('Change a tool', '换工具')), ('read', t('What happens then', '装上之后')), ('limits', t('Stay inside the limits', '不要超出限制'))]
    toc_make = [('stack', t('What a tool is made of', '一把工具由什么组成')), ('module', t('The tool module', '工具模块')), ('level', t('Choose a level', '选择等级')), ('measure', t('Measure the tool', '量出工具')), ('card', t('Write the card', '写工具卡')), ('publish', t('Publish it', '发布'))]
    nav = lambda items: ''.join(f'<a href="#{i}">{n}</a>' for i, n in items)
    warn = lambda en, zh: f'<p class="warn">{WARN}<span>{t(en, zh)}</span></p>'

    glance = fig('manual-face', 1000, 1000, call([(605, 500), (1060, 330)], 1060, 330, t('10 spring contacts', '10 个弹针触点'), t('24 V, 5 V, CAN and ground', '24 V、5 V、CAN 和地')) + call([(371, 262), (-70, 180)], -70, 180, t('3 locking ramps', '3 段锁紧斜面'), t('Hold the tool after the twist', '旋转后锁住工具'), 'end') + call([(905, 330), (1060, 560)], 1060, 560, t('2 side ports', '2 个侧面接口'), f'CAN, RS{NB}485'), '-420 30 1840 940', t('The tool side of Basalt with its parts named.', 'Basalt 工具侧，标出各部分'))
    side = fig('manual-side', 1000, 520, f'<path class="lead" d="M80 22H920M80 10V34M920 10V34"/><text x="500" y="8" text-anchor="middle">Ø70 mm</text><path class="lead" d="M20 62V440M8 62H32M8 440H32"/><text x="4" y="256" text-anchor="end">31.5 mm</text>', '-420 -40 1840 560', t('Basalt from the side with its size.', 'Basalt 侧面和尺寸'))
    bolt = f'<figure class="fig"><svg viewBox="0 0 900 900" role="img" aria-label="{t("Four screws go up through Basalt into the flange.", "四颗螺丝从下往上穿过 Basalt，拧进法兰")}"><defs>{ARROW}</defs><image href="/images/toolplace/manual-bolt.webp" width="900" height="900"/><path class="move" d="M770 840V640" marker-end="url(#m)"/></svg><figcaption>{t("Bolt", "上螺丝")}<span>{t("Four M6 holes on a 50 mm circle.", "50 mm 圆周上的四个 M6 孔")}</span></figcaption></figure>'
    wire = f'<figure class="fig"><svg viewBox="0 0 900 900" role="img" aria-label="{t("A cable plugs into a side port.", "电缆插进侧面接口")}"><image href="/images/toolplace/manual-wire.webp" width="900" height="900"/></svg><figcaption>{t("Connect", "接线")}<span>{t(f"24 V and one bus, CAN or RS{NB}485. Through the flange or a side port.", f"24 V 和一路总线（CAN 或 RS{NB}485），从法兰内部或侧面接口接入")}</span></figcaption></figure>'

    def move(name, title, text, path):
        return f'<figure class="fig"><svg viewBox="0 0 760 900" role="img" aria-label="{title}"><defs>{ARROW}</defs><image href="/images/toolplace/{name}.webp" width="760" height="900"/>{path}</svg><figcaption>{title}<span>{text}</span></figcaption></figure>'
    change = '<div class="figs">' + move('manual-press', t('Press', '按下'), t('Basalt goes straight down onto the tool.', 'Basalt 垂直压到工具上'), '<path class="move" d="M700 300V480" marker-end="url(#m)"/>') \
        + move('manual-twist', t('Twist 40°', '旋转 40°'), t('The ramps pull the tool up and lock it.', '斜面把工具拉紧并锁住'), '<path class="move" d="M150 700c60 56 340 60 460 4" marker-end="url(#m)"/>') \
        + move('manual-lift', t('Lift', '抬起'), t('Ground connects first. Power follows once the tool is seated.', '先接地，到位后再通电'), '<path class="move" d="M700 480V300" marker-end="url(#m)"/>') + '</div>'
    then = steps([(t('Attach', '装上'), t('Power and bus connect.', '供电和总线接通')), (t('Describe', '发送描述'), t('The tool sends its description.', '工具发出自己的描述')), (t('Build', '生成'), t('The robot builds the controls and readings.', '机器人据此生成控制项和读数')), (t('Run', '运行'), t('Commands and readings share one cycle.', '指令与读数使用统一的控制周期'))])
    stack = fig('manual-stack', 620, 1560, call([(420, 90), (720, 90)], 720, 90, t('Robot arm', '机械臂'), t('Flange with four M6 holes', '法兰上有四个 M6 孔')) + call([(420, 360), (720, 360)], 720, 360, 'Basalt', t('Stays on the arm', '一直留在臂上')) + call([(420, 620), (720, 620)], 720, 620, t('Tool module', '工具模块'), t('Stores the description', '存着工具的描述')) + call([(400, 1000), (720, 1000)], 720, 1000, t('Your tool', '你的工具'), t('Motor, heater, light, or nothing electric', '电机、加热、灯，也可以不带电')), '-360 0 1480 1560', t('Robot arm, Basalt, tool module and tool, one under the other.', '从上到下：机械臂、Basalt、工具模块、工具'))
    module = fig('manual-module', 900, 640, call([(545, 230), (960, 150)], 960, 150, t('10 contact pads', '10 个触点'), t('Meet the spring contacts on Basalt', '对上 Basalt 的弹针')) + call([(620, 365), (960, 330)], 960, 330, t('3 lugs', '3 个凸耳'), t('Slide under the ramps', '滑进锁紧斜面')) + call([(240, 520), (-60, 520)], -60, 520, t('Housing', '外壳'), t('Bolts to your tool', '固定在你的工具上'), 'end'), '-400 20 1720 620', t('The tool module with its parts named.', '工具模块，标出各部分'))
    levels = [(t('0, passive', '0，无源'), t('A brush or a turner. It only says what it is.', '刷子、锅铲，只说明自己是什么')), (t('1, sensing', '1，传感'), t('A probe or a scale. It also reports readings.', '探头、秤，还会回传读数')), (t('2, actuating', '2，带驱动'), t('A screwdriver or an iron. It also takes commands.', '螺丝刀、熨斗，还能接收指令'))]
    s = BY['driver']['spec']
    guide = {'what': t('What it is, in a few words.', '几个词说清它是什么'), 'does': t('What changes in the world when it works.', '用它会带来什么变化'), 'use': t('The steps, one short sentence each.', '一步一句，写短句'), 'avoid': t('What would hurt someone or break something.', '会伤人或弄坏东西的做法'), 'done': t('What the robot should see at the end.', '做完时应该看到什么'), 'fail': t('One likely problem and what to do.', '最可能的一个问题和处理办法')}
    card_rows = ''.join(f'<div><dt><em>{guide[k]}</em></dt><dt>{k}</dt><dd lang="en">{escape(s["card"][k])}</dd></div>' for k in guide)
    ptitle = lambda i, n: f'<h2 id="{i}-t">{n}</h2>'
    body = top(t, t('Manual', '使用手册'), t('How to use Basalt with a tool, and how to turn your own tool into one that a robot can read.', '怎么用 Basalt 装工具，以及怎么把你自己的工具变成机器人能读懂的工具')) + f'''

    <div class="sheet">
      <section class="band">
        <div class="wrap man">
          <nav class="man__nav" aria-label="{t('Manual contents', '手册目录')}"><b>{t('Use', '使用')}</b>{nav(toc_use)}<b>{t('Make', '制作')}</b>{nav(toc_make)}</nav>
          <div>
            <section class="plate" id="glance" aria-labelledby="glance-t">{ptitle('glance', toc_use[0][1])}{glance}{side}</section>
            <section class="plate" id="mount" aria-labelledby="mount-t">{ptitle('mount', toc_use[1][1])}<div class="figs figs--2">{bolt}{wire}</div>{warn('Switch the arm off before you connect the cable.', '接线前先关掉机械臂电源')}</section>
            <section class="plate" id="change" aria-labelledby="change-t">{ptitle('change', toc_use[2][1])}<p>{t('To take a tool off, do the same in reverse.', '取下工具时，把动作反过来做一遍')}</p>{change}{warn('Set every control to off before you take a tool off. A hot plate or a blade is still dangerous after that.', '取下工具前先把所有控制项关掉，热底板和刀刃这时仍然危险')}</section>
            <section class="plate" id="read" aria-labelledby="read-t">{ptitle('read', toc_use[3][1])}{then}<p class="under"><a class="line-link" href="{t.p}/toolif/">{t('See it with five tools', '用五把工具看一遍')}</a></p></section>
            <section class="plate" id="limits" aria-labelledby="limits-t">{ptitle('limits', toc_use[4][1])}<dl class="defs"><div><dt>{t('Press', '压力')}</dt><dd>{t('How hard the working part may push, in newtons.', '工作部位能压多重，单位牛')}</dd></div><div><dt>{t('Speed', '速度')}</dt><dd>{t('How fast it may move along the work.', '沿工件移动能多快')}</dd></div><div><dt>{t('In one place', '单点停留')}</dt><dd>{t('How long it may stay on one spot.', '在一个点上能停多久')}</dd></div></dl>{warn('The limits protect the tool and the work. Safety around people is the job of whoever sets up the robot.', '这些限制保护工具和工件，人的安全由搭建机器人的一方负责')}</section>

            <section class="plate" id="stack" aria-labelledby="stack-t">{ptitle('stack', toc_make[0][1])}{stack}</section>
            <section class="plate" id="module" aria-labelledby="module-t">{ptitle('module', toc_make[1][1])}<p>{t('Each tool carries one. All modules run the same firmware, so you do not write any.', '每把工具带一个，所有模块用同一份固件，不需要你写程序')}</p>{module}<p class="under"><span>{t('The module is coming next.', '工具模块即将推出')}</span><a class="line-link" href="{t.p}/contact/">{t('Ask about availability', '询问供货时间')}</a></p></section>
            <section class="plate" id="level" aria-labelledby="level-t">{ptitle('level', toc_make[2][1])}<dl class="defs">{''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in levels)}</dl></section>
            <section class="plate" id="measure" aria-labelledby="measure-t">{ptitle('measure', toc_make[3][1])}<p>{t('Every number starts at the mount face, where the tool meets Basalt.', '所有数字都从安装面算起，也就是工具和 Basalt 贴合的那一面')}</p><div class="plate__draw">{drawing(t, BY['driver'])}</div></section>
            <section class="plate" id="card" aria-labelledby="card-t">{ptitle('card', toc_make[4][1])}<p>{t('Six lines, 512 bytes in all. Use plain English, because every robot has to read it.', '六行，总共 512 字节，用简单的英文写，因为每台机器人都要读')}</p><div class="cardex"><dl class="card">{card_rows}</dl></div></section>
            <section class="plate" id="publish" aria-labelledby="publish-t">{ptitle('publish', toc_make[5][1])}<p>{t('A link, a licence and an email are enough to start. We write the description with you (first one free).', '一个链接、一份许可证、一个邮箱就能开始，描述由我们和你一起写（初次免费）')}</p><div class="actions"><a class="btn btn--ink" href="{t.url('publish/')}">{t('Publish a design', '发布设计')}</a><a class="line-link" href="/toolif/describe/toolif-tool-form.pdf">{t('Blank form, PDF', '空白表格（PDF，英文）')}</a></div></section>
          </div>
        </div>
      </section>
    </div>'''
    page(t, 'manual/', t('Manual: use and make robot tools | ToolPlace', '使用手册：使用和制作机械臂工具 | ToolPlace'),
         t('How to mount Basalt on a robot arm, change a tool, and prepare your own tool: module, level, size, and the six-line card.',
           '怎么把 Basalt 装到机械臂上、怎么换工具，以及怎么准备你自己的工具：模块、等级、尺寸和六行工具卡'),
         body, 'manual', ('/toolplace/toolplace.js',), trail=[(t('Manual', '使用手册'), SITE + t.url('manual/'))])


# ---------------------------------------------------------------- rules
def policy(t):
    li = lambda *rows: '<ul>' + ''.join(f'<li>{r}</li>' for r in rows) + '</ul>'
    mail = '<a href="mailto:contact@xilume.co">contact@xilume.co</a>'
    labels = [
        (t('Coming next', '即将推出'), t('The description and the shape are public. The tool cannot be ordered yet.', '描述和外形已经公开，工具还不能下单')),
        (t('Community', '社区提供'), t('Designed and described by its maker. Xilume has read the description and has not run the tool.', '由作者设计并提供资料，熙联迈核对过描述，没有运行过工具')),
        (t('Xilume tested', '熙联迈实测'), t('Run by Xilume on a real arm. The page names the arm and the date, and shows a clip.', '熙联迈在真实机械臂上运行过，页面写明机械臂和日期，并附实拍视频')),
    ]
    rules = [
        ('list', t('What can be listed', '什么可以上架'), li(t('A tool, a holder or a sensor that a robot arm can carry.', '机械臂能带着用的工具、夹具或传感器'), t('Files or a product page that anyone can open.', '任何人都能打开的文件或产品页'), t('No weapons and no copied designs.', '不接受武器，也不接受抄来的设计'))),
        ('own', t('Who owns the design', '设计归谁'), li(t('You keep all rights to your design.', '设计的全部权利归你'), t('You choose the licence, and the tool&#8217;s page shows it.', '许可证由你选，写在工具页上'), t('While the tool is listed, Xilume may show the design and its description on ToolPlace.', '上架期间，熙联迈可以在 ToolPlace 展示设计和描述'), t(f'To take it down, write to {mail}.', f'想下架，发邮件到 {mail} 即可'))),
        ('fees', t('Fees', '费用'), li(t('0% commission and no listing fee.', '佣金 0%，没有上架费'), t('If this changes, we say so here and by email before it starts.', '如果有变化，会在生效前在这里写明，并用邮件通知'), t('Xilume writes the ToolIF description with you (first one free).', 'ToolIF 描述由熙联迈和你一起写（初次免费）'))),
        ('buy', t('Buying', '购买'), li(t('A request costs nothing and does not commit you to buy.', '提交需求不收费，也不代表你要购买'), t('The quote names the seller, who builds the tool, the price and the lead time.', '报价写明卖方、由谁制作、价格和交期'), t('You pay after you accept the quote.', '你接受报价之后才付款'))),
        ('labels', t('What the labels mean', '标签是什么意思'), f'<table><thead><tr><th>{t("Label", "标签")}</th><th>{t("Meaning", "含义")}</th></tr></thead><tbody>' + ''.join(f'<tr><td>{a}</td><td>{b}</td></tr>' for a, b in labels) + '</tbody></table>'),
        ('safe', t('Safety', '安全'), li(t('Each tool&#8217;s limits are in its description. Keep the robot inside them.', '每把工具的限制写在描述里，机器人要在限制之内运行'), t('Whoever sets up the robot does the risk assessment for it.', '风险评估由搭建机器人的一方负责'), t(f'If a tool is unsafe, write to {mail}. We take it down while we look into it.', f'如果某把工具不安全，请发邮件到 {mail}，核实期间我们会先下架'))),
        ('copy', t('If someone copied your design', '如果有人抄了你的设计'), li(t(f'Send a link to the original to {mail}. We take the copy down while we check.', f'把原设计的链接发到 {mail}，核实期间我们会先下架'))),
    ]
    body = top(t, t('ToolPlace rules', 'ToolPlace 规则'), t('What can be listed, who owns it, and what the labels mean.', '能上架什么、权利归谁、标签是什么意思')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Rules', '规则')}">
        <div class="wrap">
          <div class="rules">{''.join(f"""
            <section class="rule" id="{i}"><h2>{h}</h2>{b}</section>""" for i, h, b in rules)}
          </div>
          <p class="note rules__date">{t('Last changed on 22 December 2026', '最近更新：2026 年 12 月 22 日')}</p>
        </div>
      </section>
    </div>'''
    page(t, 'policy/', t('ToolPlace rules | Xilume', 'ToolPlace 规则 | 熙联迈'),
         t('What can be listed on ToolPlace, who owns a design, what it costs, how buying works and what each label means.',
           'ToolPlace 能上架什么、设计归谁、费用是多少、怎么购买，以及每个标签的含义'),
         body, 'policy', ('/toolplace/toolplace.js',), trail=[(t('Rules', '规则'), SITE + t.url('policy/'))])


# ---------------------------------------------------------------- data files
def shape_file(tool):
    """Binary PLY in metres: position, normal, and 1 where a point is on the working part."""
    raw = SHAPES[tool['key']]
    p = array.array('h'); p.frombytes(base64.b64decode(raw['p']))
    m = array.array('b'); m.frombytes(base64.b64decode(raw['m']))
    n = raw['n']
    head = f'''ply
format binary_little_endian 1.0
comment {tool['spec']['label']['en']} from xilume.co/toolplace/{tool['slug']}/ in metres, origin on the mount face, z points away from the arm
element vertex {n}
property float x
property float y
property float z
property float nx
property float ny
property float nz
property uchar working_part
end_header
'''
    body = b''.join(struct.pack('<6fB', *(p[i * 3 + c] * 1e-4 for c in range(3)), *(m[i * 4 + c] / 127 for c in range(3)), m[i * 4 + 3]) for i in range(n))
    return head.encode('ascii') + body


def listing(tool):
    """One tool as data. The same fields describe a tool from any maker."""
    s = tool['spec']
    site = {'name': s['site']['name'], 'kind': s['site']['kind'], 'at_m': s['site']['at']}
    for key, out in (('size', 'size_m'), ('press', 'press_n'), ('speed', 'max_speed_mps'), ('dwell', 'max_dwell_s')):
        if key in s['site']:
            site[out] = s['site'][key]
    controls = [{'name': a['name'], 'type': 'on/off' if a['kind'] == 'switch' else 'level', **({k: a[k] for k in ('unit', 'min', 'max') if k in a})} for a in s['act']]
    readings = [{'name': o['name'], **({'unit': o['unit']} if 'unit' in o else {}), **({'max': o['max']} if 'max' in o else {})} for o in s['obs']]
    return {'format': 'toolplace-listing/1', 'id': tool['slug'], 'name': tool['name'], 'maker': tool['maker'], 'status': 'coming next', 'page': f'{SITE}/toolplace/{tool["slug"]}/',
            'mount': 'Xilume Basalt', 'description': {'protocol': 'ToolIF 1.0', 'level': s['level'], 'card': s['card'], 'mass_kg': s['mass'], 'centre_of_mass_m': s['com'], 'bounds_m': s['bbox'], 'working_part': site, 'controls': controls, 'readings': readings},
            'shape': f'{SITE}/toolplace/{tool["slug"]}/shape.ply'}


def write_data():
    sizes = {}
    for tool in TOOLS:
        folder = ROOT / 'toolplace' / tool['slug']
        folder.mkdir(parents=True, exist_ok=True)
        text, shape = json.dumps(listing(tool), ensure_ascii=False, indent=2) + '\n', shape_file(tool)
        (folder / 'tool.json').write_text(text, encoding='utf-8', newline='\n')
        (folder / 'shape.ply').write_bytes(shape)
        sizes[tool['slug']] = (max(1, round(len(text.encode()) / 1024)), round(len(shape) / 1024))
    index = {'format': 'toolplace-catalog/1', 'site': f'{SITE}/toolplace/',
             'tools': [{'id': x['slug'], 'name': x['name'], 'does': x['does'], 'maker': x['maker'], 'status': 'coming next', 'mass_kg': x['spec']['mass'], 'size_mm': size(x), 'listing': f'{SITE}/toolplace/{x["slug"]}/tool.json'} for x in TOOLS],
             'briefs': [{'id': b['slug'], 'name': b['name'], 'does': b['does'], 'level': b['level'], 'page': f'{SITE}/toolplace/briefs/#{b["slug"]}'} for b in BRIEFS]}
    (ROOT / 'toolplace' / 'catalog.json').write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    return sizes


def webp_size(path):
    """Width and height from a WebP header (VP8, VP8L or VP8X)."""
    d = path.read_bytes()[:40]
    kind = d[12:16]
    if kind == b'VP8X':
        return 1 + int.from_bytes(d[24:27], 'little'), 1 + int.from_bytes(d[27:30], 'little')
    if kind == b'VP8L':
        b = int.from_bytes(d[21:25], 'little')
        return (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
    return int.from_bytes(d[26:28], 'little') & 0x3FFF, int.from_bytes(d[28:30], 'little') & 0x3FFF


FILE_KB = write_data()
POSTER = {tool['key']: webp_size(ROOT / 'images' / 'toolplace' / f'{tool["key"]}-poster.webp') for tool in TOOLS}
for zh in (False, True):
    lang = Lang(zh)
    home(lang)
    for item in TOOLS:
        tool_page(lang, item)
    for build in (briefs, arms, publish, request, manual, policy):
        build(lang)
print(f'Wrote {2 * (7 + len(TOOLS))} pages, {len(TOOLS)} listings and the catalogue')
