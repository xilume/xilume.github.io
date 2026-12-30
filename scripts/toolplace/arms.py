"""/toolplace/arms/: the library of robot arms, step 1 of an order, and one page per maker below it (/toolplace/arms/<maker>/).

The library is one list in two views, cards and comparison table, with the same search, filters, sort and address. Its HTML holds the
arms many people own (armdata.COMMON) and a link to every maker; toolplace/arms.js fetches list.json and draws only the rows near the
screen. A maker's page holds that maker's complete table in the HTML: without JavaScript and for search engines it is the whole table.
Both are built by the same functions here, and one row has the same markup whether Python writes it or arms.js (row() there).

Besides the pages this module writes the files anybody may take (armdata.write_public: arms.json, arms.csv, list.json) and
/toolplace/arms/table.en.json and table.zh.json: what the table shows and list.json does not hold (the hole pattern as figures for the flange filter, the notes of the makers). The addresses of the sources stand in the makers' pages.
Every number of arms and makers on these pages is counted here; none is written by hand."""
from collections import Counter
from html import escape
import json
import re
from urllib.parse import urlsplit

from . import armdata
from .core import MAIL, ROOT, SITE, button, crumbs, dialog, empty, field, filter_row, filters, more, notes, number, page, pane, select, sortbar, status, wrap

SP = '\u00a0'          # keeps a figure and its unit, and the words of one bus, on one line
DATA = armdata.load()
ROWS = armdata.ranked(DATA['arms'])          # the order of list.json: the place in it is the order of the library
CHECKED = DATA.get('checked', '')          # the month of the check: 2026-12
MONTHS = 'January February March April May June July August September October November December'.split()
FIRST = len(armdata.COMMON)          # how many arms the HTML of the library holds
KINDS = list(armdata.KINDS)
KIND = {'cobot': ('Cobot', '协作'), 'industrial': ('Industrial', '工业'), 'scara': ('SCARA', 'SCARA'), 'desktop': ('Desktop', '桌面'),
        'dual': ('Dual-arm', '双臂'), 'palletizer': ('Palletizer', '码垛'), 'delta': ('Delta', '并联')}
KG = (3, 6, 12, 25, 80, 300)          # the edges of the payload filter, each range up to and including its upper edge
MM = (500, 900, 1300, 2000, 3000)
PATTERNS = 14          # how many hole patterns the flange filter names; the others are "Other"
KNOWN = 14          # how many makers the first row of filters names; all of them are in the dialog


def pattern(r):
    """The hole pattern of a flange as a key: 50-4-M6. '' when the maker gives no bolt circle."""
    return f'{r["pcd_mm"]:g}-{r["holes"]}-{r["thread"]}' if r['pcd_mm'] and r['holes'] and r['thread'] else ''


def bucket(value, edges):
    return None if not value else next((i for i, edge in enumerate(edges) if value <= edge), len(edges))


COMMON_PATTERNS = [key for key, _ in Counter(pattern(r) for r in ROWS if pattern(r)).most_common(PATTERNS)]


def short_flange(text):
    """A plain hole pattern in the words of the flange filter, so that the column can be compared by eye: 4 × M6 on a 50 mm circle -> 50 mm · 4 × M6.
    Every other text stays as it is. arms.js does the same (shortFlange)."""
    m = re.fullmatch(r'(\d+ × M[\d.]+) on an? ([\d.]+) mm circle(?: \(ISO 9409-1\))?', text) or re.fullmatch(r'(?P<b>[\d.]+) mm 圆周上 (?P<a>\d+ × M[\d.]+)(?:（ISO 9409-1）)?', text)
    return text if not m else f'{m["b"]} mm · {m["a"]}' if 'b' in m.groupdict() else f'{m[2]} mm · {m[1]}'


def flange_key(r):
    """The value of the flange filter: one of the common patterns, other, or none when we found no public figure for the flange."""
    key = pattern(r)
    return key if key in COMMON_PATTERNS else 'other' if r['flange'] else 'none'


def makers():
    """[(name, 中文 or '', slug, number of models)] from A to Z."""
    n = Counter(r['maker'] for r in ROWS)
    zh = {r['maker']: r['maker_zh'] or '' for r in ROWS}
    return [(name, zh[name], armdata.slug(name), n[name]) for name in sorted(n, key=str.lower)]


MAKERS = makers()
SLUG = {name: slug for name, _, slug, _ in MAKERS}


def n_(value):
    return f'{value:,}'


def fig(value):
    return '' if value is None else f'{value:g}'


def words(t):
    """The texts of these pages (COPY.md, section 6). The ones arms.js needs go into the page as JSON."""
    y, m = (CHECKED.split('-') + ['1'])[:2]
    return {
        'title': t('Robot arms: flange, payload and wrist data', '机械臂库：按型号查法兰、负载与末端接口'),
        'h1': t('Robot arms', '机械臂库'),
        'lead': t('Find your arm and select “Choose”. Tools go on a base, and the base bolts to the flange of your arm. The base today is Basalt.', '找到你的机械臂，点“选择”。工具装在底座上，底座装在机械臂法兰上。现在的底座是 Basalt'),
        'count': t('{n} robot arms from {m} makers', '{n} 款，{m} 家厂商'),
        'count_maker': t('{n} robot arms', '{n} 款机械臂'),
        'count_1': t('1 robot arm', '1 款机械臂'),
        'found': t('{n} robot arms found', '找到 {n} 款机械臂'),
        'found_1': t('1 robot arm found', '找到 1 款机械臂'),
        'near': t('Nothing found for “{q}”. These are the results for “{near}”.', '没有找到“{q}”，下面是“{near}”的结果'),
        'chosen': t('The {arm} is chosen. Go on to the base, or choose another arm below.', '已选 {arm}。可以直接去选底座，也可以在下面换一款'),
        'chosen_no': t('Basalt does not support the {arm} yet. You can choose another arm below.', 'Basalt 暂不支持 {arm}。可以在下面换一款'),
        'chosen_base': t('The {arm} and Basalt are chosen. Go back to the shop, or choose another arm below.', '已选 {arm} 和 Basalt。可以回到商城，也可以在下面换一款'),
        'pick_base': t.say('pick_base'), 'back_shop': t.say('back_shop'),
        'none_q': t('Nothing found for “{q}”', '没有找到“{q}”'),
        'none_q_line': t('Try another spelling, for example only the letters and digits of the model. If it is still not there, enter it by hand.', '换一种写法再搜，例如只输入型号里的数字和字母。还是没有，就自己填写'),
        'none_f': t('No robot arm matches these filters', '没有符合这些筛选条件的机械臂'),
        'none_f_line': t('Clear one of the filters, or all of them. If your arm is not in the library, enter it by hand.', '清除其中一项筛选，或者全部清除。库里没有你的机械臂，就自己填写'),
        'none_both': t('{n} robot arms found for “{q}”, but none of them matches these filters', '“{q}”有 {n} 款机械臂，但都不符合当前的筛选条件'),
        'none_both_1': t('1 robot arm found for “{q}”, but it does not match these filters', '“{q}”有 1 款机械臂，但不符合当前的筛选条件'),
        # the whole list comes after the page: while it is on its way and when it does not come, nothing is said about arms that were not searched
        'loading': t('Loading the robot arms', '正在读取机械臂库'),
        'lost': t('The full list did not load. This page can search only the {n} most common robot arms.', '完整的列表没有加载出来，现在只能搜索常见的 {n} 款机械臂'),
        'lost_find': t('The search did not load.', '搜索功能没有加载出来'),
        'retry': t('Try again', '重试'),
        'part': t('{n} of {total} robot arms', '{total} 款中的 {n} 款'),
        'part_q': t('“{q}” is not among the {n} most common robot arms', '常见的 {n} 款里没有“{q}”'),
        'part_f': t('None of the {n} most common robot arms matches these filters', '常见的 {n} 款里没有符合这些筛选条件的机械臂'),
        'part_line': t('Load the full list again, or look for the arm under its maker at the end of the page.', '可以重试，也可以在页面底部按厂商查找'),
        'print_part': t('This print holds the first {n} of {total} robot arms. Narrow the list with the search or the filters, or download the whole table.', '这里打印的是 {total} 款中的前 {n} 款。可以先用搜索或筛选缩小范围，也可以下载整张表'),
        'skip': t('Skip to the results', '跳到结果'),
        'clear_all': t.say('clear_all'), 'clear_search': t.say('clear_search'),
        'more': t.say('show_more_arms', n='{n}'),
        'own': t('Enter it by hand', '自己填写'),
        'own_link': t('Your arm is not in the library: enter it by hand', '没有找到你的机械臂，自己填写'),
        'own_h': t('Enter your arm by hand', '自己填写机械臂'),
        'own_line': t('Three entries are enough. Flange and payload are in the manual of the arm, in the chapter on the mechanical interface or the tool flange.', '三项就够，法兰和负载在机械臂手册的“机械接口”或“末端法兰”一章里'),
        'own_model': t('Maker and model', '厂商和型号'),
        'own_flange': t('Flange', '法兰'),
        'own_flange_help': t('Measure the diameter of the circle the threaded holes lie on, and count the holes.', '量一下螺纹孔所在圆的直径，数一数孔的个数'),
        'own_kg': t('Payload', '负载'),
        'own_no_model': t('Enter the maker and the model.', '请填写厂商和型号'),
        'own_no_kg': t('Enter the payload as a number, for example 5.', '负载请填数字，例如 5'),
        'cancel': t('Cancel', '取消'),
        'other': t('Other', '其他'),
        'unsure': t('Not sure', '不确定'),
        'unpublished': t.say('unpublished'),
        'nothing': t('None', '没有'),
        'dio_only': t('Digital I/O only', '只有数字量 I/O'),
        'pick': t.say('pick'), 'picked': t.say('picked'), 'ended': t.say('ended'),
        'yes': t.say('yes'), 'plate': t.say('plate'), 'no': t.say('no'), 'ask': t.say('ask'),
        'source': t('Source', '来源'),
        'source_flange': t('Flange', '法兰'), 'source_wrist': t('Wrist', '末端'),
        'tool_maker': t('Flange from the mounting documents of a tool manufacturer', '法兰数据来自一家工具厂家的安装资料'),
        'all_makers': t('All {m} makers', '全部 {m} 家厂商'),
        'makers_h': t('All makers', '全部厂商'),
        'makers_find': t('Search makers', '搜索厂商'),
        'makers_none': t('No maker of that name.', '没有这个名字的厂商'),
        'show': t('Show {n} robot arms', '查看 {n} 款机械臂'),
        'show_1': t('Show 1 robot arm', '查看 1 款机械臂'),
        'by_maker': t('Browse by maker', '按厂商查看'),
        'by_maker_line': t('Every maker has a page with its complete table.', '每家厂商有一页，列出它的完整对照表'),
        'all_arms': t('All robot arms', '全部机械臂'),
        'caption': t('Robot arm data as published by the makers', '各厂商公布的机械臂数据'),
        'sort_by': t('Sort by {name}', '按{name}排序'),
        'view': t('View', '显示方式'),
        'filters': t('Filter the robot arms', '筛选机械臂'),
        'noscript': t('With JavaScript on you can search, filter, sort and choose. This table holds the arms many people own. The complete table of every maker is linked at the end of the page.',
                      '启用 JavaScript 后可以搜索、筛选、排序和选择。这张表先列出常见的机械臂，每家厂商的完整表格见页面底部的厂商列表'),
        'noscript_maker': t('With JavaScript on you can sort and choose. Every robot arm of this maker is in the table below.', '启用 JavaScript 后可以排序和选择。这家厂商的所有机械臂都列在下面的表里'),
        'checked': t(f'Checked in {MONTHS[int(m) - 1]} {y}.', f'核对于 {y} 年 {int(m)} 月'),
        'drawings': t('The drawings are made from the published type, number of axes, reach and payload. They are not the makers’ product pictures.', '图是按公开的类型、轴数、臂展和负载画出的线稿，不是厂商的产品图'),
        'kept_by': t('Some of these documents are kept by dealers or document sites.', '部分厂商资料由经销商或资料网站保存'),
        'files': t('Download the whole table', '下载整张表'),
        'mistake': t(f'If a figure is wrong, write to <a href="mailto:{MAIL}">{MAIL}</a> and include the address of the maker’s document.', f'发现数据有误，请写信到 <a href="mailto:{MAIL}">{MAIL}</a>，并附上厂商资料的地址'),
        'sources_here': t('In this table “Source” leads to the row on the maker’s page, where the addresses of the documents are listed.', '这张表里的“来源”会打开厂商页面上对应的一行，资料的地址写在那里'),
    }


# "Base" stands beside the model: it is the answer this step is about, and a narrow window cuts the last columns
HEADS = (('name', 'Model', '型号', ''), ('ok', 'Base', '底座', ''), ('kind', 'Type', '类型', ''), ('axes', 'Axes', '轴数', ''), ('kg', 'Payload', '负载', 'kg'), ('mm', 'Reach', '臂展', 'mm'),
         ('mass', 'Mass', '自重', 'kg'), ('rep', 'Repeatability', '重复精度', '± mm'), ('fl', 'Flange', '法兰', ('Bolt circle · threads', '分布圆直径 · 螺纹孔')), ('sup', 'Wrist supply', '末端供电', ''),
         ('bus', 'Wrist bus', '末端总线', ''), ('src', 'Source', '来源', ''))
SORTABLE = {'name', 'kind', 'axes', 'kg', 'mm', 'mass', 'rep', 'ok'}
NUMS = {'axes', 'kg', 'mm', 'mass', 'rep'}


def thead(t, w):
    def cell(key, en, zh, unit):
        name, unit = t(en, zh), t(*unit) if isinstance(unit, tuple) else unit
        inner = f'<button type="button" data-sort="{key}" aria-label="{escape(w["sort_by"].format(name=name), quote=True)}">{name}</button>' if key in SORTABLE else name
        return f'<th scope="col" class="c-{key}{" num" if key in NUMS else ""}">{inner}{f"<small>{unit}</small>" if unit else ""}</th>'
    return '<thead><tr>' + ''.join(cell(*h) for h in HEADS) + f'<th scope="col" class="c-pick"><span class="visually-hidden">{w["pick"]}</span></th></tr></thead>'


def noted(text, note):
    """A figure with a note of the maker: the note opens on hover, focus and tap, and a screen reader reads it after the figure."""
    return f'<span class="an" tabindex="0">{text}<small>{escape(note)}</small></span>' if note else text


def domain(address):
    return urlsplit(address).netloc.removeprefix('www.').split(':')[0]


def kind_line(t, r):
    """Type and axes in one line, for the card: 协作 · 6 轴."""
    kind = KIND[r['kind']][1 if t.zh else 0]
    return kind + (t(f' · {r["axes"]} axes', f' · {r["axes"]} 轴') if r['axes'] else '') + (f' · {t.say("ended")}' if r['sold'] == 'ended' else '')


def row(t, r, w, sources=True):
    """One arm as a row of the table. arms.js writes the same markup from list.json (row() there): change both together."""
    zh = t.zh
    said = lambda name: armdata.words(r[name], zh)
    maker = f'{r["maker_zh"]} {r["maker"]}' if zh and r['maker_zh'] else r['maker']
    arm = f'{(zh and r["maker_zh"]) or r["maker"]} {r["model"]}'
    num = lambda key, value, note='': f'<td class="c-{key} num">{noted(fig(value), note)}</td>' if value else f'<td class="c-{key} num nil">{w["unpublished"]}</td>'
    if r['supply_v'] is None:
        supply, cls = w['unpublished'], ' nil'
    elif not r['supply_v']:
        supply, cls = w['nothing'], ''
    else:
        supply, cls = ' / '.join(fig(v) for v in r['supply_v']) + f'{SP}V' + (t(', ', '，') + f'{fig(r["supply_a"])}{SP}A' if r['supply_a'] else ''), ''
    supply = f'<td class="c-sup{cls}"><div>{noted(supply, said("supply_note"))}</div></td>'
    if r['bus'] is None:
        bus, cls = w['unpublished'], ' nil'
    elif not r['bus']:
        bus, cls = w['nothing'], ''
    else:
        bus, cls = (w['dio_only'] if r['bus'] == ['DIO'] else ' · '.join(armdata.BUSES[b][1 if zh else 0].replace(' ', SP) for b in r['bus'])), ''
    bus = f'<td class="c-bus{cls}"><div>{noted(bus, said("bus_note"))}</div></td>'
    if r['flange']:
        flange = f'<td class="c-fl"><div>{noted(escape(short_flange(said("flange"))), w["tool_maker"] if r["flange_from"] == "tool-maker" else "")}</div></td>'
    else:
        flange = f'<td class="c-fl nil">{w["unpublished"]}</td>'
    if sources:
        link = lambda address, text: f'<a href="{escape(address, quote=True)}" title="{escape(domain(address), quote=True)}" rel="noopener nofollow">{text}</a>'
        parts = ' '.join(link(r[name], w[name]) for name in ('source_flange', 'source_wrist') if r[name] and r[name] != r['source'])
        source = link(r['source'], w['source']) + (f'<span>{parts}</span>' if parts else '')
    else:
        source = f'<a href="{t.url("arms/" + SLUG[r["maker"]] + "/")}#{r["id"]}">{w["source"]}</a>'
    data = ','.join([str(KINDS.index(r['kind'])), fig(r['axes']), fig(r['payload_kg']), fig(r['reach_mm']), fig(r['mass_kg']), fig(r['repeat_mm']), r['basalt'][0], '1' if r['sold'] == 'ended' else ''])
    full = [armdata.words(r['flange'], False), armdata.words(r['flange'], True)]          # what the order gets, when the cell shows a shorter form
    full = '' if full[0] == full[1] == short_flange(full[0]) else f' data-f="{escape("|".join(dict.fromkeys(full)), quote=True)}"'
    ended = f'<small>{w["ended"]}</small>' if r['sold'] == 'ended' else ''
    return (f'<tr id="{r["id"]}"{full} data-d="{data}" data-m="{escape(r["maker"], quote=True)}|{escape(r["maker_zh"] or "", quote=True)}">'
            f'<th scope="row" class="c-name"><i class="c-pic"></i><span>{escape(maker)}</span><strong>{escape(r["model"])}</strong><em>{kind_line(t, r)}</em></th>'
            f'<td class="c-ok">{status(t, r["basalt"])}</td><td class="c-kind">{KIND[r["kind"]][1 if zh else 0]}{ended}</td>'
            + num('axes', r['axes']) + num('kg', r['payload_kg'], said('payload_note')) + num('mm', r['reach_mm'], said('reach_note'))
            + num('mass', r['mass_kg'], said('mass_note')) + num('rep', r['repeat_mm']) + flange + supply + bus
            + f'<td class="c-src">{source}</td>'
            f'<td class="c-pick"><a class="btn-line btn--s" href="{t.url("base/")}?arm={r["id"]}" data-choose>{w["pick"]}<span class="visually-hidden"> {escape(arm)}</span></a></td></tr>')


def table(t, w, rows, sources, total):
    """The list: W gives the page its length, V stays under the shop bar while the page scrolls through W (arms.js), and holds the table."""
    body = '\n            '.join(row(t, r, w, sources) for r in rows)
    return f'''<div class="armw" data-armw>
          <div class="armv" data-armv role="region" aria-label="{w['caption']}" tabindex="0">
            <table class="armlist{' armlist--full' if sources else ''}" data-arms aria-rowcount="{total + 1}">
            <caption class="visually-hidden">{w['caption']}</caption>
            {thead(t, w)}
            <tbody>
            {body}
            </tbody>
            </table>
          </div>
        </div>'''


def config(t, w, maker=''):
    """What arms.js reads from the page: addresses, the edges of the filters, and its texts in the language of the page."""
    keys = ('count', 'count_maker', 'count_1', 'found', 'found_1', 'near', 'chosen', 'chosen_no', 'chosen_base', 'pick_base', 'back_shop', 'loading', 'lost', 'lost_find', 'part', 'part_q', 'part_f', 'part_line', 'print_part', 'none_q', 'none_q_line', 'none_f', 'none_f_line', 'none_both', 'none_both_1', 'clear_all', 'clear_search', 'more', 'own_no_model', 'own_no_kg', 'unpublished', 'nothing', 'dio_only',
            'pick', 'picked', 'ended', 'yes', 'plate', 'no', 'ask', 'source', 'tool_maker', 'show', 'show_1')
    data = {'list': '/toolplace/arms/list.json', 'more': f'/toolplace/arms/table.{t.key}.json', 'catalog': '/toolplace/catalog.json', 'base': t.url('base/'), 'arms': t.url('arms/'), 'shop': t.url(),
            'maker': maker, 'first': FIRST, 'total': len(ROWS), 'kg': KG, 'mm': MM, 'keys': KINDS, 'words': [f'{en}|{zh}' for en, zh in armdata.KINDS.values()], 'kinds': [KIND[k][1 if t.zh else 0] for k in KINDS], 'bus': {k: v[1 if t.zh else 0] for k, v in armdata.BUSES.items()},
            'comma': t(', ', '，'), 't': {k: w[k] for k in keys}}
    return '<script type="application/json" id="arms-cfg">' + json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c') + '</script>'


# the choice of the view is known before the first paint, so that a phone starts with the cards and nothing changes its place afterwards.
# arm-wait: a tool waits for its arm (?tool= in the address, or kept in the order), and the notice above the list has its place from the start
VIEW = '''
  <script>(function(d){var v='',o={};try{v=localStorage.getItem('xl-armview');o=JSON.parse(localStorage.getItem('xl-order'))||o}catch(e){}if(!o.arm&&(/[?&]tool=[a-z0-9]/.test(location.search)||[].concat(o.want||[]).length))d.classList.add('arm-wait');d.dataset.armview=v==='cards'||v==='table'?v:matchMedia('(max-width:699px)').matches?'cards':'table'})(document.documentElement)</script>'''


def lead(t, w):
    return (f'<div class="armlead" data-armlead><span class="armlead__pics" data-armlead-pics hidden></span><p data-armlead-t>{w["lead"]}</p>'
            + button(t.say('pick_base'), t.url('base/'), size='s', attrs='data-armlead-go hidden') + '</div>')


def own(t, w):
    """The arm typed in by hand: model as free text, flange, payload. It is the rare case and opens from the end of the list and from an empty result."""
    values = [('31.5-4-M5', '31.5 mm, 4 × M5'), ('40-4-M6', '40 mm, 4 × M6'), ('50-4-M6', '50 mm, 4 × M6'), ('50-7-M6', '50 mm, 7 × M6'), ('63-4-M6', '63 mm, 4 × M6'), ('80-6-M8', '80 mm, 6 × M8')]
    options = [(v, text.replace(', ', '，') if t.zh else text) for v, text in values] + [('other', w['other']), ('', w['unsure'])]
    body = (f'<form id="own-form" class="armown" data-own novalidate><p>{w["own_line"]}</p>'
            + field(t, w['own_model'], 'model', required=True, attrs='maxlength="80" autocomplete="off"', key='own-model')
            + select(t, w['own_flange'], 'flange', options, value='', hint=w['own_flange_help'], key='own-flange')
            + number(t, w['own_kg'], 'kg', unit='kg', optional=True, key='own-kg') + '</form>')
    foot = button(w['cancel'], kind='line', attrs='data-close') + button(w['pick'], attrs='type="submit" form="own-form"')
    return dialog(t, 'own', w['own_h'], body, foot)


def under(t, w, rows, library=False):
    """The small print under the list: where the figures come from and when they were checked, what "supported" means, what an adapter plate is where
    an arm of the list needs one, the drawings, the files."""
    files = f'{w["files"]}{t(": ", "：")}<a href="/toolplace/arms/arms.json" download>JSON</a> · <a href="/toolplace/arms/arms.csv" download>CSV</a>'
    items = [f'{t.say("sources")}{t(" ", "。")}{w["kept_by"]}{t(" ", "。")}{w["checked"]}' + (f'{t(" ", "。")}{w["sources_here"]}' if library else ''), t.say('supports'), *([t.say('plates')] if any(r['basalt'] == 'plate' for r in rows) else []), w['drawings'], f'{files}{t(". ", "。")}{w["mistake"]}']
    return notes(items)


def results(bar):
    """The head of the list can take the focus: "Skip to the results" leads to it, and so does Enter in the search."""
    return bar.replace('<h1 class="sortbar__h">', '<h1 class="sortbar__h" id="arms-h" tabindex="-1">', 1)


def state(w):
    """The line between the head and the list: the full list is on its way, or it did not come. arms.js writes it."""
    return f'<div class="armstate" data-armstate hidden><p role="status"></p><button type="button" class="btn-line btn--s" data-armretry hidden>{w["retry"]}</button><a class="tlink" href="#by-maker" hidden>{w["by_maker"]}</a></div>'


def ending(t, w, left, total):
    every = f'<button type="button" class="tlink" data-all-list hidden>{t("Show all", "显示全部")}</button>'          # for the table, whose button goes on by 200 rows
    return (f'<div class="armend">{more(t, left, total, arms=True, beside=every)}'
            f'<p class="armend__own"><button type="button" class="tlink" data-open="own">{w["own_link"]}</button></p></div>')


def nothing(t, w):
    acts = button(t.say('clear_all'), kind='line', attrs='data-clear-all') + button(w['own'], attrs='data-open="own"')
    return f'<div class="armnone" data-armnone hidden>{empty(w["none_f"], [w["none_f_line"]], acts)}</div>'


def index(t, w):
    """A link to every maker's page, from A to Z: the way to the whole library without JavaScript."""
    items = ''.join(f'<li><a href="{t.url("arms/" + slug + "/")}"><b>{escape(name)}{f" <span>{escape(zh)}</span>" if zh and t.zh else ""}</b><small>{n_(n)}</small></a></li>' for name, zh, slug, n in MAKERS)
    return pane(f'<h2 id="by-maker">{w["by_maker"]}</h2><p>{w["by_maker_line"]}</p><ul>{items}</ul>', 'armidx', 'section', 'aria-labelledby="by-maker"')


def library(t, w):
    count = Counter
    by_maker, by_kind, by_base = count(r['maker'] for r in ROWS), count(r['kind'] for r in ROWS), count(r['basalt'] for r in ROWS)
    by_kg, by_mm = count(bucket(r['payload_kg'], KG) for r in ROWS), count(bucket(r['reach_mm'], MM) for r in ROWS)
    by_flange, ended = count(flange_key(r) for r in ROWS), sum(r['sold'] == 'ended' for r in ROWS)
    zh_of = {name: zh for name, zh, _, _ in MAKERS}
    known = list(dict.fromkeys(r['maker'] for r in ROWS[:FIRST]))[:KNOWN]
    span = lambda edges, unit: ([(0, t(f'Up to {edges[0]} {unit}', f'{edges[0]} {unit} 以下'))] + [(i, f'{edges[i - 1]}–{edges[i]} {unit}') for i in range(1, len(edges))]
                                + [(len(edges), t(f'Over {edges[-1]} {unit}', f'{edges[-1]} {unit} 以上'))])
    flange_text = lambda key: '{} mm · {} × {}'.format(*key.split('-'))
    maker_row = filter_row(t, 'maker', t.say('maker'), [(SLUG[m], escape((t.zh and zh_of[m]) or m), by_maker[m]) for m in known], multi=True)
    maker_row = maker_row.replace('class="frow"', 'class="frow armfm"', 1)[:-len('</div>')] + (
        f'<button type="button" class="frow__more" data-open="makers">{w["all_makers"].format(m=len(MAKERS))}</button></div>')
    rows = [
        maker_row,
        filter_row(t, 'kind', t('Type', '类型'), [(k, KIND[k][1 if t.zh else 0], by_kind[k]) for k in armdata.FIRST if by_kind[k]], multi=True),
        filter_row(t, 'kg', t('Payload', '负载'), [(str(i), text, by_kg[i]) for i, text in span(KG, 'kg')], multi=True),
        filter_row(t, 'mm', t('Reach', '臂展'), [(str(i), text, by_mm[i]) for i, text in span(MM, 'mm')], multi=True),
        filter_row(t, 'flange', t('Flange', '法兰'), [(k, flange_text(k), by_flange[k]) for k in COMMON_PATTERNS] + [('other', w['other'], by_flange['other']), ('none', w['unpublished'], by_flange['none'])], multi=True, more=True),
        filter_row(t, 'base', t.say('step2'), [(k[0], t.say(k), by_base[k]) for k in ('yes', 'plate', 'no', 'ask')], multi=True),
        filter_row(t, 'sold', t.say('status'), [('now', t('Current model', '现行型号'), len(ROWS) - ended), ('old', w['ended'], ended)], multi=True),
    ]
    total = n_(len(ROWS))
    bar = sortbar(t, w['h1'], sorts=[('rel', t('Relevance', '综合')), ('maker', t.say('maker')), ('kg', t('Payload', '负载')), ('mm', t('Reach', '臂展'))],
                  views=[('cards', t('Cards', '卡片')), ('table', t('Table', '对照表'))], sorted_by='rel', view='table', filters='filters')
    bar = bar.replace('role="status"></span>', f'role="status">{w["count"].format(n=total, m=len(MAKERS))}</span>', 1)
    mk = (f'<div class="armmk__f"><label class="visually-hidden" for="mk-q">{w["makers_find"]}</label>'
          f'<input id="mk-q" type="search" autocomplete="off" spellcheck="false" placeholder="{w["makers_find"]}"></div>'
          f'<div class="armmk" role="group" aria-label="{t.say("maker")}" data-pick="maker" data-multi data-makers></div><p class="armmk__none" data-makers-none hidden>{w["makers_none"]}</p>')
    body = wrap(
        lead(t, w) + f'<a class="skip-link" href="#arms-h">{w["skip"]}</a>'
        + pane(filters(t, rows, w['filters'], done=w['show'].format(n=total)), 'armfilters')
        + pane(results(bar) + '<div class="armbox">' + f'<noscript><p class="armno">{w["noscript"]}</p></noscript>' + state(w) + '<p class="armprint" data-armprint></p>' + table(t, w, ROWS[:FIRST], False, len(ROWS)) + ending(t, w, len(ROWS) - FIRST, len(ROWS)) + nothing(t, w) + '</div>', 'armpane')
        + under(t, w, ROWS, True) + index(t, w)
        + own(t, w) + dialog(t, 'makers', w['makers_h'], mk, button(w['show'].format(n=total), attrs='data-close data-armdone'), wide=True)
        + config(t, w), 'armpage')
    description = t(f'Search {total} robot arms: payload, reach, flange, wrist supply and bus, each with its source. Choose yours to see if Basalt supports it.',
                    f'{total} 款机械臂的公开数据：负载、臂展、法兰、末端供电和总线，每行带来源。搜索型号，选择你的机械臂，下一步看 Basalt 是否支持')
    page(t, 'arms/', w['title'], description, body, step=1, search='arms', current='arms', styles=('arms',), scripts=('/toolplace/arms.js',), share='arms', head=VIEW,
         trail=[(w['h1'], f'{SITE}{t.url("arms/")}')], kind='CollectionPage')


def maker_page(t, w, name, zh, slug, rows):
    """One maker: its complete comparison table in the HTML, like a brand page in a parts shop."""
    both = f'{zh} {name}' if zh and t.zh else name
    total = n_(len(rows))
    count = w['count_1'] if len(rows) == 1 else w['count_maker'].format(n=total)
    wide = lambda text: sum(1 if ord(c) > 0x2E7F else .5 for c in text) if t.zh else len(text)     # as scripts/test-pages.py counts
    title = next(x for x in (t(f'{name} robot arms: flange, payload and wrist data', f'{both} 机械臂：法兰、负载与末端接口'), t(f'{name} robot arms', f'{both} 机械臂'), t(f'{name} robot arms', f'{name} 机械臂'))
                 if wide(x + ' | ToolPlace') <= t(61, 30))
    bar = sortbar(t, escape(both), sorts=[('rel', t('Relevance', '综合')), ('kg', t('Payload', '负载')), ('mm', t('Reach', '臂展'))],
                  views=[('cards', t('Cards', '卡片')), ('table', t('Table', '对照表'))], sorted_by='rel', view='table')
    bar = bar.replace('role="status"></span>', f'role="status">{count}</span>', 1)
    back = f'<p class="armend__own"><a class="tlink" href="{t.url("arms/")}">{w["all_arms"]}</a> · <button type="button" class="tlink" data-open="own">{w["own_link"]}</button></p>'
    body = wrap(
        crumbs(t, [(w['h1'], t.url('arms/')), (escape(both), '')]) + lead(t, w)
        + pane(bar + '<div class="armbox">' + f'<noscript><p class="armno">{w["noscript_maker"]}</p></noscript>' + table(t, w, rows, True, len(rows)) + f'<div class="armend">{back}</div></div>', 'armpane')
        + under(t, w, rows) + own(t, w) + config(t, w, slug), 'armpage')
    said = f'{count[0].upper() + count[1:]} by {name}: payload, reach, flange, wrist supply and bus'
    description = next(x for x in (
        t(f'{said}, each with its source. Choose yours to see if Basalt supports it.', f'{both} {total} 款机械臂的公开数据：负载、臂展、法兰、末端供电和总线，每行带来源。选择你的机械臂，下一步看 Basalt 是否支持'),
        t(f'{said}. Choose yours to see if Basalt supports it.', f'{both} {total} 款机械臂的公开数据：负载、臂展、法兰、末端供电和总线。选择你的机械臂，下一步看 Basalt 是否支持'),
        t(f'{said}, each with its source.', f'{both} {total} 款机械臂的公开数据：负载、臂展、法兰、末端供电和总线，每行带来源')) if wide(x) <= t(155, 80))
    page(t, f'arms/{slug}/', title, description, body, step=1, search='arms', current='arms', styles=('arms',), scripts=('/toolplace/arms.js',), share='arms', head=VIEW,
         trail=[(w['h1'], f'{SITE}{t.url("arms/")}'), (both, f'{SITE}{t.url(f"arms/{slug}/")}')], kind='CollectionPage')


def extras(lang):
    """table.<lang>.json: for every arm, in the order of list.json, the hole pattern and the notes of the maker, each as a place in a list (0: none).
    check lets arms.js see that this file and list.json were written from the same arms.json."""
    zh = lang == 'zh'
    texts, patterns, lines = {}, {}, []

    def place(store, value):
        return store.setdefault(value, len(store) + 1) if value else 0
    for r in ROWS:
        line = [place(patterns, pattern(r))] + [place(texts, armdata.words(r[name], zh)) for name in ('payload_note', 'reach_note', 'mass_note', 'supply_note', 'bus_note')]
        line.append(1 if r['flange_from'] == 'tool-maker' else 0)
        while line and not line[-1]:
            line.pop()
        lines.append(json.dumps(line, separators=(',', ':')))
    head = json.dumps({'format': 'toolplace-arms-table/1', 'checked': CHECKED, 'check': [len(ROWS), ROWS[0]['id'], ROWS[len(ROWS) // 2]['id'], ROWS[-1]['id']],
                       'common': COMMON_PATTERNS, 'patterns': list(patterns), 'notes': list(texts)}, ensure_ascii=False, separators=(',', ':'))
    folder = ROOT / 'toolplace' / 'arms'
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f'table.{lang}.json').write_text(head[:-1] + ',"rows":[\n' + ',\n'.join(lines) + '\n]}\n', encoding='utf-8', newline='\n')


def arms(t):
    if not t.zh:          # once for both languages. scripts/sync-site-chrome.py takes the number of arms for the other pages from these files
        armdata.write_public(DATA['arms'], CHECKED)
    w = words(t)
    library(t, w)
    groups = {}
    for r in ROWS:
        groups.setdefault(r['maker'], []).append(r)
    for name, zh, slug, _ in MAKERS:
        maker_page(t, w, name, zh, slug, sorted(groups[name], key=lambda r: not r['payload_kg']))          # a model without figures does not stand at the top
    extras(t.key)
