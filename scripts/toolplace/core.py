"""What every ToolPlace page shares: the data, one language at a time, the page shell and the pieces used on several pages."""
from html import escape
from pathlib import Path
import base64
import json
import re
import sys

from . import designs

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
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
# designs by other makers, each in its own folder under designs/: docs/TOOLPLACE_LISTING.md
DESIGNS, _problems = designs.load()
if _problems:
    sys.exit('A design in scripts/toolplace/designs/ is not complete:\n  ' + '\n  '.join(_problems))
REMOVED = designs.removed()


def mm(value):
    return round(value * 1000)


def size(tool):
    low, high = tool['spec']['bbox']
    return [mm(high[i] - low[i]) for i in range(3)]


def kg(value):
    return f'{value:g}'


def img(name, width, height, alt='', extra=''):
    return f'<img src="/images/toolplace/{name}.webp" width="{width}" height="{height}" alt="{escape(alt, quote=True)}"{extra} decoding="async">'


# ---------------------------------------------------------------- words that more than one page uses: one string each
WORDS = {
    # one name per action
    'find': ('Find a tool', '找工具'),
    'publish': ('Publish a design', '发布设计'),
    'request': ('Request tools', '提交需求'),
    'add': ('Request this tool', '提交这把工具的需求'),
    'design': ('Design this tool', '设计这把工具'),
    'describe': ('Describe the job', '描述任务'),
    'check': ('Check your arm', '核对机械臂'),
    'discuss': ('Discuss a solution', '咨询方案'),
    'send_design': ('Send design', '发送设计'),
    'send_request': ('Send request', '发送需求'),
    'sending': ('Sending', '正在发送'),
    'how': ('How ToolIF works', 'ToolIF 工作原理'),
    'in_request': ('In your request', '已在需求单里'),
    'review': ('Open the request', '查看需求单'),
    'remove': ('Remove', '移除'),
    # fixed terms
    'next': ('Coming next', '即将推出'),
    'look': ('Appearance', '外观'),
    'robot': ('Robot view', '机器人视角'),
    'optional': ('Optional', '选填'),
    # whole sentences
    'reply': ('We reply within one working day.', '我们在一个工作日内回复'),
    'quote': ('The quote names who builds the tool, the price and the lead time.', '报价写明由谁制作、价格和交期'),
    'pay': ('You pay only after you accept a quote. Nothing is paid on ToolPlace.', '接受报价之后才付款，ToolPlace 上不收任何费用'),
    'coming': ('This tool is coming next. Our reply says what we can quote today.', '这把工具即将推出，回复里会告诉你现在能不能报价'),
    'terms': ('ToolPlace takes 0% commission and has no listing fee. You keep all rights to your design, and you need no account.', 'ToolPlace 佣金 0%，没有上架费。设计的全部权利归你，也不用注册'),
    'earns': ('Xilume earns from the base on the arm and the module in each tool.', '熙联迈的收入来自机械臂上的底座和每把工具里的模块'),
    'first': ('The first description costs nothing.', '第一份描述不收费'),
    'load': ('This is the tool alone. Basalt and the workpiece add to the load.', '只算工具本身，Basalt 和工件的重量要另外加上'),
    'diagram': ('Makers publish payload for a load close to the flange. For a long tool, check the load diagram in your arm’s manual.', '厂家公布的负载按重物靠近法兰计算，工具较长时请对照机械臂手册里的负载图'),
    'five': ('These five tools are by Xilume and are coming next. Their descriptions and shapes are public.', '这五把工具由熙联迈设计，即将推出，描述和外形已经公开'),
    'module': ('Every tool needs a tool module from Xilume, which is coming next.', '每把工具都需要熙联迈的工具模块，工具模块即将推出'),
    'basalt': ('The arm also needs one Basalt, which is ordered by enquiry.', '机械臂上还需要一个 Basalt，询价订购'),
    'risk': ('The limits protect the tool and the work, not the people near it. Whoever sets up the robot does the risk assessment for the whole cell.', '这些限值保护的是工具和工件，不保护旁边的人。整个工位的风险评估由负责安装调试的人来做'),
    'community': ('The design and its numbers come from the maker. Xilume has not run this tool on an arm.', '设计和数据由设计者提供，熙联迈没有在机械臂上运行过这把工具'),
    'files': ('Your files stay at your link. ToolPlace shows a page, a description and a shape made of points from your design.', '文件留在你的链接里。ToolPlace 展示页面、描述，以及由你的设计生成的点云外形'),
}
WORDS['soon'] = WORDS['coming']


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

    def say(self, key):
        return WORDS[key][1 if self.zh else 0]

    def url(self, path=''):
        return f'{self.p}/toolplace/{path}'

    def tool(self, item):
        return self.url(item['slug'] + '/') if 'spec' in item else self.url('briefs/#' + item['slug'])


def subnav(t, current):
    def link(path, key, text):
        state = ' aria-current="page"' if key == current else ''
        return f'<a href="{t.url(path)}"{state}>{text}</a>'
    return f'''<nav class="subnav" aria-label="ToolPlace">
      <div class="wrap">
        <div class="subnav__links">
          {link('', 'home', t('Tools', '工具'))}
          {link('briefs/', 'briefs', t('Open briefs', '公开征集'))}
          {link('arms/', 'arms', t('Robot arms', '机械臂'))}
          {link('manual/', 'manual', t('Manual', '使用手册'))}
        </div>
        {link('publish/', 'publish', t('Publish a design', '发布设计')).replace('<a ', '<a class="subnav__more" ')}
        <a class="btn btn--light" data-request href="{t.url('request/')}"{' aria-current="page"' if current == 'request' else ''}>{t('Request tools', '提交需求')}<b data-count hidden></b></a>
      </div>
    </nav>'''


def page(t, path, title, description, body, current='', scripts=(), styles=(), image='/images/toolplace/og.jpg', trail=(), kind='WebPage', extra=None, robots='index, follow', image_alt='', head=''):
    """A whole page. Header and footer are filled in by scripts/sync-site-chrome.py.
    extra: more JSON-LD for the page itself. head: more tags for <head>, one per line, two spaces in front."""
    en, zh = f'{SITE}/toolplace/{path}', f'{SITE}/zh-cn/toolplace/{path}'
    here = zh if t.zh else en
    picture = image.replace('.jpg', '-zh.jpg') if t.zh else image          # share pictures: scripts/render/share.json
    crumbs = [(t('Home', '首页'), f'{SITE}{t.p}/'), ('ToolPlace', f'{SITE}{t.p}/toolplace/')] + list(trail)
    graph = [{'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': u} for i, (n, u) in enumerate(crumbs)]},
             {'@type': kind, 'name': title, 'description': description, 'url': here, 'inLanguage': t('en', 'zh-CN'), **(extra or {})}]
    data = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, indent=2).replace('<', '\\u003c')
    tags = ''.join(f'\n  <script {"type=\"module\"" if s.endswith(".mjs") else "defer"} src="{s}"></script>' for s in ('/site.js', *scripts))
    sheets = ''.join(f'\n  <link rel="stylesheet" href="/toolplace/{name}.css">' for name in styles)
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
  <link rel="stylesheet" href="/toolplace/toolplace.css">{sheets}
  <meta name="robots" content="{robots}">
  <link rel="canonical" href="{here}">
  <link rel="alternate" hreflang="en" href="{en}">
  <link rel="alternate" hreflang="zh-CN" href="{zh}">
  <link rel="alternate" hreflang="x-default" href="{en}">
  <meta property="og:site_name" content="Xilume">
  <meta property="og:locale" content="{t('en_GB', 'zh_CN')}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{escape(title, quote=True)}">
  <meta property="og:description" content="{escape(description, quote=True)}">
  <meta property="og:url" content="{here}">
  <meta property="og:image" content="{SITE}{picture}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="{escape(image_alt or t('Five tools for robot arms drawn at one scale.', '按同一比例画出的五把机械臂末端工具'), quote=True)}">
  <meta name="twitter:card" content="summary_large_image">{head}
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


def marks(last):
    """Scale marks of a board: one every 50 mm below the mount face."""
    return ''.join(f'<span class="wc__mm" style="--at:{v}">{v}{"<i> mm</i>" if v == 50 else ""}</span>' for v in range(50, last + 1, 50))


# What a robot can set, in the reader's words. The names inside the tool's own data stay English.
SETS = {'heat': '加热', 'speed': '速度', 'turn': '转动', 'light': '亮度', 'feed': '出胶'}


def controls(t, tool):
    """The controls of a tool in one short line: "heat on/off, feed 0–100 %". Empty when a tool has none."""
    line = []
    for a in tool['spec'].get('act') or []:
        name = SETS.get(a['name'], a['name']) if t.zh else a['name']
        line.append(f'{name} {t("on/off", "开/关")}' if a['kind'] == 'switch' else f'{name} {a.get("min", 0)}–{a["max"]} {a.get("unit", "")}'.rstrip())
    comma = t(',', '，')
    return t(' ', '').join(f'<span class="wc__set">{escape(item)}{comma if i < len(line) - 1 else ""}</span>' for i, item in enumerate(line))


def does(t, item):
    """What a tool does, for a narrow place. Chinese has no spaces: a line may end at a comma and at these marks, so it does not end inside a word."""
    text = t.of(item['does'])
    return re.sub('(?<=.)(?=把|正在|来回|涂出|并)' + ('' if '，' in text else '|(?<=的)(?=.)'), '<wbr>', text) if t.zh else text


def card(t, tool, eager=False, also='', last=0):
    """One tool on the wall. The whole card is one link. also: more search words, used by the wall only.
    last: the last scale mark in millimetres, for a row whose boards have a height of their own.
    data-next: the tool is coming next; the result line of the finder says so when it holds for every tool it found."""
    tall = ' wc--tall' if tool.get('tall') else ''
    words = tool['words'] + ('|' + also if also else '')
    below = t(f'{tool["len"]} mm<i> below the mount</i>', f'<i>安装面以下 </i>{tool["len"]} mm')
    sets = controls(t, tool)
    sets = f'<p class="wc__nums wc__sets"><i>{t("Controls ", "控制项 ")}</i>{sets}</p>' if sets else ''
    return f'''<a class="wc{tall}" data-tool="{tool['key']}" data-next data-words="{escape(words, quote=True)}" href="{t.tool(tool)}">
              <div class="wc__board"><div aria-hidden="true">{marks(last or (800 if tool.get('tall') else 600))}</div>{twin(tool, 'day', t.of(tool['alt']), eager)}</div>
              <div class="wc__text"><h3 class="t-h3">{t.of(tool['name'])}</h3><small class="wc__state">{t.say('next')}</small><p>{does(t, tool)}</p><p class="wc__nums"><span>{kg(tool['spec']['mass'])} kg</span><span>{below}</span></p>{sets}{load_bar(tool)}{asked(t, tool)}</div>
            </a>'''


def rail(t, also=None):
    """The open briefs as line drawings that hang from one rule, all at one scale, short to long. also: more search words by key."""
    items = ''.join(f'''
            <a class="rb" data-tool="{b['key']}" data-words="{escape(b['words'] + ('|' + also[b['key']] if also and also.get(b['key']) else ''), quote=True)}" style="--side:{b['side']};--len:{b['len']}" href="{t.tool(b)}"><span class="rb__art">{img(f"{b['key']}-day", round(b['side'] * 6.4), round((b['len'] + 18) * 3.2), '', ' loading="lazy"')}</span><b>{t.of(b['name'])}</b><span>{does(t, b)}</span></a>''' for b in sorted(BRIEFS, key=lambda b: b['len']))
    return f'<div class="rail">{items}\n          </div>'


def steps(items, cls='steps'):
    return f'<ol class="{cls}">' + ''.join(f'<li><h3>{h}</h3><p>{p}</p></li>' for h, p in items) + '</ol>'


def ask(t, item, cls='btn btn--light'):
    """The request control of one tool or brief. It has two states; toolplace.js keeps every one on the page in step.
    data-n: how many are in the request, as the same round badge the navigation has."""
    slug = item['slug']
    return (f'<span class="ask" data-ask="{slug}"><a class="ask__add {cls}" href="{t.url("request/")}?tool={slug}">{t.say("add")}</a>'
            f'<span class="ask__in" hidden><b>{t.say("in_request")}</b><a class="ask__go" href="{t.url("request/")}"><span class="line-link">{t.say("review")}</span><b data-n></b></a><button type="button" class="line-link" data-drop>{t.say("remove")}</button></span></span>')


def asked(t, item):
    """One small line for a card or a row: this tool is in the visitor's request."""
    return f'<small class="asked" data-asked="{item["slug"]}" hidden>{t.say("in_request")}</small>'


def arm_line(t, cls='line-link'):
    """A link to the arm check. With a saved arm it reads "Your arm: 50 mm flange, 24 V, CAN, 5 kg payload"."""
    return f'<a class="{cls}" href="{t.url("arms/")}" data-arm-line>{t.say("check")}</a>'


def kv(rows, cls=''):
    """Names and values on hairlines."""
    return f'<dl class="kv{" " + cls if cls else ""}">' + ''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in rows) + '</dl>'


def need(t):
    """The closing band of every ToolPlace page that ends with one."""
    return closing(t, t('Need a tool that is not here?', '没有找到你要的工具？'), f'<a class="btn btn--light" href="{t.url("request/")}#job">{t.say("describe")}</a><a class="btn btn--line" href="{t.url("publish/")}">{t.say("publish")}</a>')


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


def spec_table(rows, cls='spec'):
    return f'<table class="{cls}"><tbody>' + ''.join(f'<tr><th scope="row">{a}</th><td>{b}</td></tr>' for a, b in rows) + '</tbody></table>'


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


POSTER = {tool['key']: webp_size(ROOT / 'images' / 'toolplace' / f'{tool["key"]}-poster.webp') for tool in TOOLS}
