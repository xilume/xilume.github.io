"""The page of a tool, /toolplace/<slug>/: one template for every tool in the shop, whoever provides it.

    head       pictures (cover, the model to turn, dimension drawing) · name and facts with the documents · the buying box
    below      Specifications · How to use it · What the robot reads · Other tools

Nothing about a tool is typed here. Every value comes from the record of the tool in data.py (catalog.json, toolif/tools.js,
or the folder of a tool by another provider). One rule for a field without data: it has no row. A planned tool therefore
shows fewer rows, and a section without anything to say is left out together with its entry in the menu. Name and link of another provider
are text from a stranger: they pass escape(), and their links carry rel="noopener nofollow"."""
from html import escape
from urllib.parse import quote
import array
import base64
import json
import math
import re
import struct

from .core import (CATEGORIES, FILE_KB, MAIL, PICTURES, ROOT, SHAPES, SITE, TOOLS, button, buy, card, cards, cart, category, crumbs, group, kg, level,
                   mass, menu, nb, note, numbered, page, picture, price, provider, section, size, spec, status, table, wrap)
from .order import no_script

MONTHS = 'January February March April May June July August September October November December'.split()
# the names a tool stores, in Chinese. A name that is not here is shown as it is stored
PARTS = {'sole': '底板', 'blade': '刀刃', 'bit': '批头', 'lens': '灯头', 'tip': '胶嘴'}
SETS = {'heat': '加热', 'speed': '速度', 'turn': '转动', 'light': '亮度', 'feed': '出胶'}
READS = {'supply_v': ('Supply voltage', '供电电压'), 'on_time': ('On time', '已开启时间'), 'ready': ('Ready', '就绪'), 'heat_on': ('Heat on', '加热中'),
         'feed_now': ('Actual glue feed', '当前出胶量'), 'speed_now': ('Actual speed', '当前速度'), 'turn_now': ('Actual turning speed', '当前转速'), 'light_now': ('Actual brightness', '当前亮度')}
STATES = {'off': '关', 'on': '开', 'no': '否', 'yes': '是'}
GLOSS = {'what': '是什么', 'does': '做什么', 'use': '怎么用', 'avoid': '不要做什么', 'done': '怎样算完成', 'fail': '出错时怎么办'}
NBSP = '\u00a0'
USE = 'use'          # the name of the shop's filter for the use of a tool: /toolplace/?use=fasten


def e(text):
    return escape(str(text), quote=True)


def day(t, iso):
    year, month, date = map(int, iso.split('-'))
    return t(f'{date} {MONTHS[month - 1]} {year}', f'{year} 年 {month} 月 {date} 日')


def planned(tool):
    return tool['status'] == 'planned'


# ---------------------------------------------------------------- the stored data in words
def part(t, tool):
    """The working part: "Bit, a point", "Blade, a 200 mm edge", "Lens, a 52 × 52 mm flat face"; for a tool without a description, the words of its record."""
    site = (tool['spec'] or {}).get('site') or {}
    if not site.get('name'):
        return e(t.of(tool['working'])) if tool['working'] else ''
    name = e(t.of(tool['working']) if tool['working'] else PARTS.get(site['name'], site['name']) if t.zh else site['name'][:1].upper() + site['name'][1:])
    span = [round(v * 1000) for v in site.get('size', ())]
    if site.get('kind') == 'point':
        return t(f'{name}, a point', f'{name}，一个点')
    if site.get('kind') == 'edge':          # a provider gives the kind, seldom its size
        return t(f'{name}, a {span[0]} mm edge', f'{name}，刃口长 {span[0]} mm') if span else t(f'{name}, an edge', f'{name}，一条刃口')
    if site.get('kind') == 'plane':
        return t(f'{name}, a {span[0]} × {span[1]} mm flat face', f'{name}，{span[0]} × {span[1]} mm 平面') if len(span) == 2 else t(f'{name}, a flat face', f'{name}，平面')
    return name


def labelled(t, x):
    """The name a provider gave a control or a reading in both languages, or ''."""
    label = x.get('label')
    return e(t.of(label)) if isinstance(label, dict) and label.get('en') and label.get('zh') else ''


def control_name(t, a):
    return labelled(t, a) or e(t.of(a['label']) if a.get('label') else SETS.get(a['name'], a['name']) if t.zh else a['name'].replace('_', ' ').capitalize())          # label: a tool by another maker brings its words (designs.py)


def control_range(t, a):
    """What a control can be set to: "off / on", "0–100 %"."""
    if a.get('kind') == 'switch':
        return ' / '.join(e(STATES.get(x, x) if t.zh else x) for x in a.get('labels', ('off', 'on')))
    if 'max' in a:
        return e(f'{a.get("min", 0):g}–{a["max"]:g} {a.get("unit", "")}'.rstrip())
    return e(a.get('unit', ''))


def reading_name(t, o):
    if labelled(t, o):
        return labelled(t, o)
    if o['name'] in READS:
        return READS[o['name']][1 if t.zh else 0]
    return e(t.of(o['label']) if o.get('label') else o['name'].replace('_', ' ').capitalize())


def reading_range(t, o, controls):
    """What a reading shows: the two words of a state, the range of the control it follows, the time until the tool switches off."""
    unit = o.get('unit', '')
    if o.get('labels'):
        return ' / '.join(e(STATES.get(x, x) if t.zh else x) for x in o['labels'])
    if 'max' in o:
        return e(f'0–{o["max"]:g} {unit}'.rstrip())
    of = next((a for a in controls if a['name'] == o.get('of') and 'max' in a), None)
    return control_range(t, of) if of else e(unit)


def press(t, pair):
    """The press force in figures and in a sentence. A tool that needs no least force names only the greatest."""
    low, high = pair
    if not low:
        return t(f'up to {high:g} N', f'最大 {high:g} N'), t(f'The arm must not press harder than {high:g} N.', f'机械臂的下压力不能超过 {high:g} N')
    return f'{low:g}–{high:g} N', t(f'The arm must press with at least {low:g} N and never with more than {high:g} N.', f'机械臂至少要压到 {low:g} N，不能超过 {high:g} N')


def limits(t, tool):
    """[(name, value)] of every limit the data holds. Forces stay forces: none is turned into kilograms."""
    x, rows = tool['limits'] or {}, []
    if x.get('press_n'):
        rows.append((t('Press force', '下压力'), press(t, x['press_n'])[0]))
    if x.get('distance_m'):
        rows.append((t('Working distance', '工作距离'), f'{round(x["distance_m"][0] * 1000)}–{round(x["distance_m"][1] * 1000)} mm'))
    if x.get('max_speed_mps'):
        rows.append((t('Speed along the work', '沿工件移动的速度'), t(f'up to {x["max_speed_mps"]:g} m/s', f'最大 {x["max_speed_mps"]:g} m/s')))
    if x.get('max_dwell_s'):
        rows.append((t('Time on one spot', '单点停留'), t(f'up to {x["max_dwell_s"]:g} s', f'最长 {x["max_dwell_s"]:g} s')))
    return rows


def hazards(t, tool):
    first = t.of(tool['hazards']) if tool['hazards'] else ''
    after = t.of(tool['spec']['residual']) if tool['spec'] and tool['spec'].get('residual') else ''
    return e(f'{first}{t(" ", "。") if first and after else ""}{after}')


def base_line(t, tool, linked=False):
    """What the tool goes on. linked: Basalt leads to its page, for a visitor who has never heard of it."""
    basalt = f'<a href="{t.p}/products/basalt/">Basalt</a>' if linked else 'Basalt'
    return t(f'Lumi, plugged into {basalt}', f'Lumi，插在 {basalt} 上') if tool['holder'] == 'lumi' else basalt


def base_help(t, tool):
    """What Basalt (and Lumi) is, in one line beside its name."""
    if tool['holder'] == 'lumi':
        return t('Lumi clamps the tool. Basalt is the base on the flange of your arm.', 'Lumi 夹住工具，Basalt 是装在机械臂法兰上的底座')
    return t('The base on your arm. It stays on the flange when you change tools.', '装在机械臂法兰上的底座，换工具时留在机械臂上')


def supply(t, tool):
    """The same words for every electric tool that the base feeds. How much it draws is known only when its provider says so."""
    if tool['level'] == 0:
        return t('None', '不用电')
    if not tool['supply']:
        return ''
    most = t(f'the tool draws up to {tool["amps"]:g} A', f'这把工具最大用 {tool["amps"]:g} A') if tool['amps'] else t('which gives a tool up to 3 A', '最大 3 A')
    return t(nb('24 V DC from Basalt, '), f'由 Basalt 提供 <span class="nw">{nb("24 V 直流")}，</span>') + f'<span class="tool__one">{nb(most)}</span>'


def supply_help(t, tool):
    """A tool one can order without a current in its record: the row says where the figure comes from. No other tool has this line."""
    if tool['level'] == 0 or tool['amps'] or planned(tool) or not tool['supply']:
        return ''
    return t('Our reply gives the current of this tool.', '这把工具的电流在回复里告诉你')


def measured(t, tool):
    """The size in words. Figures measured from the video of a tool stand with "about": 'about 167 × 114 × 25 mm'."""
    return (t('about ', '约 ') if tool['model_from'] == 'scan' and size(tool) else '') + size(tool)


def size_help(t, tool, full=False):
    """What the three figures of the size are. Ours count from the mount face; a provider measures the own part, without the tool module.
    full: says what a tool module is, where the page names it first."""
    if tool['level'] == 0:
        return t('Width × depth × height, lying on the sheet of A4', '宽 × 深 × 高，平放在 A4 纸上') + (t(', from the scan', '，由扫描量出') if tool['model_from'] == 'scan' else '')
    what = t(', the part inside the tool that locks into Basalt', '（工具里和 Basalt 锁在一起的那个零件）') if full else ''
    return (t('Width × depth × length, without the tool module', '宽 × 深 × 长，不含工具模块') if tool['design'] else t('Width × depth × length, with the tool module', '宽 × 深 × 长，含工具模块')) + what


def places(tool):
    """(centre of mass, working part) of an electric tool, metres from the face where its figures begin; None for what is not known."""
    if tool['level'] == 0:
        return None, None
    s = tool['design']['tool'] if tool['design'] else tool['spec'] or {}
    return s.get('com'), (s.get('site') or {}).get('at')


def face(t, tool):
    """The face where the figures along a tool begin."""
    return t('the face towards the tool module', '接工具模块的一面') if tool['design'] else t('the mount face', '安装面')


def by_line(t, tool):
    """Who provides the tool, with the provider's own link when there is one. '' for a planned tool: the row is absent."""
    by, text = tool['by'], provider(t, tool)
    return f'<a href="{e(by["url"])}" rel="noopener nofollow">{text}</a>' if isinstance(by, dict) and by.get('url') else text


def licence(t, tool):
    """The sentence of the licence, and its name as a link to its text."""
    x = tool['licence']
    name = e(x.get('name') or '')
    named = f'<a href="{e(x["url"])}" rel="noopener nofollow">{name}</a>' if name and x.get('url') else name
    return e(t.of(x)), named


def use_link(t, tool):
    return f'<a href="{t.url()}?{USE}={tool["category"]}">{category(t, tool)}</a>' if category(t, tool) else ''


def facts(t, tool):
    """The rows beside the pictures: what the tool is, who provides it, its key figures. The same order on every tool; a row without a value is
    absent. The status stands in the buying box, which is always in view."""
    rows = [(t('Item no.', '编号'), f'<span class="code">{tool["no"]}</span>' if tool['no'] else ''),
            (t.say('provider'), by_line(t, tool)),
            (t('Use', '用途'), use_link(t, tool)),
            (t('Level', '等级'), level(t, tool, full=True)),
            (t.say('step2'), base_line(t, tool, linked=True), base_help(t, tool)),
            (t.say('mass'), mass(tool)),
            (t.say('size'), measured(t, tool), size_help(t, tool, full=True)),
            (t.say('supply'), supply(t, tool), supply_help(t, tool))]
    if tool['licence']:
        said, named = licence(t, tool)
        rows.append((t('Licence', '许可'), said, named))
    if tool['link']:
        rows.append((t('Design files', '设计文件'), f'<a href="{e(tool["link"]["url"])}" rel="noopener nofollow">{e(tool["link"]["host"])}</a>'))
    return [row for row in rows if row[1]]


def params(t, tool):
    """The one table of "Specifications": the technical data, in the same order for all. What the tool is and who provides it stands in the head,
    controls and readings under "What the robot reads": below the head every fact has one place."""
    com = places(tool)[0]
    rows = [(t.say('step2'), base_line(t, tool)),
            (t.say('mass'), mass(tool)),
            (t.say('size'), measured(t, tool), size_help(t, tool)),
            (t('Centre of mass', '质心'), nb(t(f'{round(com[2] * 1000)} mm from {face(t, tool)}', f'距{face(t, tool)} {round(com[2] * 1000)} mm')) if com else ''),
            (t('Grip', '夹持位置'), e(t.of(tool['grip'])) if tool['grip'] else ''),
            (t('Working part', '工作部位'), nb(part(t, tool)))]
    rows += [(name, nb(value), nb(press(t, tool['limits']['press_n'])[1]) if name == t('Press force', '下压力') else '') for name, value in limits(t, tool)]
    rows += [(t.say('supply'), supply(t, tool), supply_help(t, tool)),
             (t('Main hazards', '主要危险'), hazards(t, tool))]
    return [row for row in rows if row[1]]


# ---------------------------------------------------------------- the dimension drawing
def cloud(tool):
    """The public points of a tool's shape in millimetres, [(x, y, z)], or [] when it has none."""
    if tool['key'] in SHAPES:
        p = array.array('h'); p.frombytes(base64.b64decode(SHAPES[tool['key']]['p']))          # tenths of a millimetre
        return [(p[i] / 10, p[i + 1] / 10, p[i + 2] / 10) for i in range(0, len(p) - 2, 3)]
    if not tool['design']:
        return []
    try:
        raw = (tool['design']['folder'] / 'shape.ply').read_bytes()
        end = raw.index(b'end_header')
        head, start = raw[:end].decode('latin-1').splitlines(), raw.index(b'\n', end) + 1
        kinds = {'char': 'b', 'uchar': 'B', 'short': 'h', 'ushort': 'H', 'int': 'i', 'uint': 'I', 'float': 'f', 'double': 'd'}
        props = [line.split()[1:] for line in head if line.startswith('property ')]
        row = struct.Struct('<' + ''.join(kinds[p[0].rstrip('0123456789') if p[0][:1] in 'fd' else p[0]] for p in props))
        at = [[p[-1] for p in props].index(k) for k in 'xyz']
        count = next(int(line.split()[2]) for line in head if line.startswith('element vertex'))
        return [tuple(v[i] * 1000 for i in at) for v in row.iter_unpack(raw[start:start + count * row.size])]
    except (OSError, ValueError, KeyError, StopIteration, struct.error):
        return []


OUTLINES = {}          # both languages draw the same outline: it is worked out once


def outline(points, across, along, cells=200):
    """The outline of points on a surface, seen flat: rings of corners [(across, along)] in millimetres, a hole is a ring of its own.
    across, along: the axes of the view, 0 to 2. Every point grows to a disc wide enough to meet its neighbours, and the edge of all the discs
    moves back in by the same width. scripts/render/datasheet.cjs draws an outline in the same way."""
    known = (len(points), points[0], points[-1], across, along) if points else None
    if len(points) < 200:
        return []
    if known in OUTLINES:
        return OUTLINES[known]
    us, vs = [p[across] for p in points], [p[along] for p in points]
    u0, v0, wide, high = min(us), min(vs), max(us) - min(us), max(vs) - min(vs)
    cell = max(wide, high) / cells
    some = points[::max(1, len(points) // 100)]
    apart = sorted(math.sqrt(min(d for q in points if (d := (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2) > 1e-6)) for p in some)
    r = min(max(apart[len(apart) // 2] * 4, cell * 2), max(wide, high) / 12) / cell
    pad = math.ceil(r) + 4
    W, H = math.ceil(wide / cell) + 2 * pad, math.ceil(high / cell) + 2 * pad

    def discs(centres, far, start):
        field = [start] * (W * H)
        for x, y in centres:
            for j in range(max(0, math.ceil(y - far)), min(H - 1, int(y + far)) + 1):
                for i in range(max(0, math.ceil(x - far)), min(W - 1, int(x + far)) + 1):
                    d = (i - x) ** 2 + (j - y) ** 2
                    if d < field[j * W + i]:
                        field[j * W + i] = d
        return [math.sqrt(d) for d in field]
    to = discs({(round((u - u0) / cell + pad, 1), round((v - v0) / cell + pad, 1)) for u, v in zip(us, vs)}, r + 2, 1e6)
    rim = []
    for j in range(1, H - 1):
        for i in range(1, W - 1):
            here = to[j * W + i] - r
            for di, dj in ((1, 0), (0, 1)):
                there = to[(j + dj) * W + i + di] - r
                if (here <= 0) != (there <= 0):
                    q = min(1, max(0, here / (here - there)))
                    rim.append((i + di * q, j + dj * q))
    off = discs(rim, r + 3, (r + 3) ** 2)
    field = [f - r if d <= r else -r - f for d, f in zip(to, off)]          # above zero inside the outline
    # the line where the field is zero, square by square, joined into rings
    after, key = {}, lambda p: (round(p[0] * 1e4), round(p[1] * 1e4))
    for j in range(H - 1):
        for i in range(W - 1):
            corner = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))
            value = [field[y * W + x] for x, y in corner]
            if all(v > 0 for v in value) or all(v <= 0 for v in value):
                continue
            leave, enter = [], []
            for n in range(4):
                m = (n + 1) % 4
                if (value[n] > 0) != (value[m] > 0):
                    low, top = (m, n) if value[n] > 0 else (n, m)
                    q = value[low] / (value[low] - value[top])
                    (leave if value[n] > 0 else enter).append(tuple(corner[low][c] + (corner[top][c] - corner[low][c]) * q for c in (0, 1)))
            for p, q in zip(leave, enter):
                after[key(p)] = (p, q)
    rings = []
    while after:
        at, ring = next(iter(after)), []
        while at in after:
            p, q = after.pop(at)
            ring.append(p)
            at = key(q)
        n = len(ring)
        if n < 9 or abs(sum(ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1] for i in range(n))) / 2 < r * r * 2:
            continue
        soft = [tuple(sum(ring[(i + o) % n][c] for o in range(-3, 4)) / 7 for c in (0, 1)) for i in range(n)]          # evens out the steps of the grid
        soft.append(soft[0])
        keep, todo = {0, n // 2, n}, [(0, n // 2), (n // 2, n)]
        while todo:          # points that say nothing go
            first, last = todo.pop()
            (ax, ay), (bx, by) = soft[first], soft[last]
            size = math.hypot(bx - ax, by - ay) or 1e-9
            far, where = max(((abs((soft[i][0] - ax) * (by - ay) - (soft[i][1] - ay) * (bx - ax)) / size, i) for i in range(first + 1, last)), default=(0, 0))
            if far > 0.3:
                keep.add(where)
                todo += [(first, where), (where, last)]
        rings.append([((soft[i][0] - pad) * cell + u0, (soft[i][1] - pad) * cell + v0) for i in sorted(keep)[:-1]])
    OUTLINES[known] = rings
    return rings


def spread(labels, low, high, line=16, gap=8):
    """Labels beside a drawing, each near its own height and none on top of another. labels: [(y, [lines])] -> [(new y of the first line, [lines], y)]."""
    out, floor = [], low
    for y, lines in sorted(labels):
        at = max(y, floor)
        out.append([at, lines, y])
        floor = at + line * len(lines) + gap
    edge = high
    for one in reversed(out):          # what ran below the edge moves up again
        one[0] = min(one[0], edge - line * (len(one[1]) - 1))
        edge = one[0] - line - gap
    return out


def drawing(t, tool):
    """The outside sizes of a tool as a drawing to scale: its outline from the public points where it has them, the box of its three sizes,
    and the places its data names (mount face, centre of mass, working part; for a tool in Lumi the sheet of A4, grip and working part).
    '' for a tool without a size."""
    x = tool['size_mm']
    if not x:
        return ''
    name, points, s = t.of(tool['name']), cloud(tool), tool['spec'] or {}
    W, H, out, labels = 360, 320, [], []
    line = lambda d, cls='': out.append(f'<path{f" class=\"{cls}\"" if cls else ""} d="{d}"/>')
    text = lambda px, py, words, cls='', anchor='': out.append(f'<text x="{px:.1f}" y="{py:.1f}"{f" class=\"{cls}\"" if cls else ""}{f" text-anchor=\"{anchor}\"" if anchor else ""}>{e(words)}</text>')
    shape = lambda rings: out.append('<path class="tooldim__shape" fill-rule="evenodd" d="' + ''.join('M' + 'L'.join(f'{px:.1f} {py:.1f}' for px, py in ring) + 'Z' for ring in rings) + '"/>') if rings else None
    if tool['level'] == 0:
        # lying on the sheet of A4, seen from above: the long side of the sheet runs across the picture
        wide, deep, high = x
        k = min(332 / max(297, wide + 24), 214 / max(210, deep + 24))
        cx, cy = 180, 140
        made = (tool['design'] or {}).get('tool') or {}
        (ax, _, az), (bx, _, bz) = made.get('bbox') or ((-wide / 2000, 0, -deep / 2000), (wide / 2000, 0, deep / 2000))
        px, py = lambda v: cx + v * k, lambda v: cy + v * k
        out.append(f'<rect class="tooldim__sheet" x="{px(-148.5):.1f}" y="{py(-105):.1f}" width="{297 * k:.1f}" height="{210 * k:.1f}"/>')
        left, right, top, bottom = px(ax * 1000), px(bx * 1000), py(az * 1000), py(bz * 1000)
        out.append(f'<rect class="tooldim__box" x="{left:.1f}" y="{top:.1f}" width="{right - left:.1f}" height="{bottom - top:.1f}"/>')
        shape([[(px(u), py(v)) for u, v in ring] for ring in outline(points, 0, 2)])
        line(f'M{left:.1f} {bottom + 14:.1f}H{right:.1f}M{left:.1f} {bottom + 9:.1f}v10M{right:.1f} {bottom + 9:.1f}v10')
        text((left + right) / 2, bottom + 32, f'{wide} mm', 'tooldim__n', 'middle')
        line(f'M{right + 14:.1f} {top:.1f}V{bottom:.1f}M{right + 9:.1f} {top:.1f}h10M{right + 9:.1f} {bottom:.1f}h10')
        text(right + 22, (top + bottom) / 2 + 5, f'{deep} mm', 'tooldim__n')
        grip, work = made.get('grip'), (made.get('site') or {}).get('at')
        if grip and work:
            gx, gy, wx, wy = px(grip[0] * 1000), py(grip[2] * 1000), px(work[0] * 1000), py(work[2] * 1000)
            line(f'M{gx:.1f} {gy:.1f}L{wx:.1f} {wy:.1f}', 'tooldim__reach')
            out.append(f'<circle class="tooldim__grip" cx="{gx:.1f}" cy="{gy:.1f}" r="5"/><circle class="tooldim__dot" cx="{wx:.1f}" cy="{wy:.1f}" r="4"/>')
        text(px(-148.5), py(-105) - 10, t(f'Sheet of A4, 297 × 210 mm · height {high} mm', f'A4 纸 297 × 210 mm · 高 {high} mm'))
        if grip and work:
            out.append(f'<circle class="tooldim__grip" cx="{px(-148.5) + 5:.1f}" cy="{H - 17:.1f}" r="5"/><circle class="tooldim__dot" cx="{W / 2 - 15:.1f}" cy="{H - 17:.1f}" r="4"/>')
            text(px(-148.5) + 17, H - 12, t('Grip', '夹持位置'))
            text(W / 2 - 4, H - 12, t('Working part', '工作部位') + (f' · {tool["reach_mm"]} mm' if tool['reach_mm'] else ''))
        said = t(f'Dimension drawing of the {name}, seen from above on a sheet of A4: {wide} mm wide, {deep} mm deep, {high} mm high.',
                 f'{name}的尺寸图，平放在 A4 纸上的俯视图：宽 {wide} mm，深 {deep} mm，高 {high} mm')
    else:
        # standing on its mount face, as in the picture: the arm is below, the working part above
        spans = [sum(abs(p[i]) for p in points) for i in (0, 1)] if points else x[:2]          # the side that shows more of the tool
        axis = 0 if x[0] > x[1] or (x[0] == x[1] and spans[0] > spans[1]) else 1
        across, length = x[axis], x[2]
        middle, work = places(tool)
        made, site = not tool['design'], {**(s.get('site') or {}), 'at': work}
        k = min(228 / length, 128 / across)
        bw, bh = across * k, length * k
        com = round(middle[2] * 1000) if middle else 0
        words = ([[t('Centre of mass', '质心'), f'{com} mm']] if com else []) + ([[t('Working part', '工作部位')]] if site.get('at') else [])
        room = max((sum(13 if ord(c) > 0x2E7F else 7.2 for c in x) for lines in words for x in lines), default=0)          # about as wide as the longest label
        left = max(92, (W - bw - 92 - 40 - room) / 2 + 92 if room else (W - bw) / 2)
        cx, right, low = left + bw / 2, left + bw, (H + bh) / 2 + 6
        y0 = low - bh
        out.append(f'<rect class="tooldim__box" x="{left:.1f}" y="{y0:.1f}" width="{bw:.1f}" height="{bh:.1f}"/>')
        shape([[(cx + u * k, low - v * k) for u, v in ring] for ring in outline(points, axis, 2)])
        line(f'M{left - 10:.1f} {low:.1f}H{right + 10:.1f}', 'tooldim__face')
        text(left - 10, low + 20, t('Mount face', '安装面') if made else t('Face towards the tool module', '接工具模块的一面'))
        line(f'M{left - 22:.1f} {y0:.1f}V{low:.1f}M{left - 27:.1f} {y0:.1f}h10M{left - 27:.1f} {low:.1f}h10')
        text(left - 32, (y0 + low) / 2 + 5, f'{length} mm', 'tooldim__n', 'end')
        line(f'M{left:.1f} {y0 - 14:.1f}H{right:.1f}M{left:.1f} {y0 - 19:.1f}v10M{right:.1f} {y0 - 19:.1f}v10')
        text(cx, y0 - 24, f'{across} mm', 'tooldim__n', 'middle')
        marks = {}          # height of a mark -> where its line to the label begins
        if com:
            cy = low - com * k
            out.append(f'<path class="tooldim__com" d="M{cx - 9:.1f} {cy:.1f}h18M{cx:.1f} {cy - 9:.1f}v18"/><circle class="tooldim__com" cx="{cx:.1f}" cy="{cy:.1f}" r="5"/>')
            labels.append((cy, words[0]))
            marks[cy] = cx + 9
        if site.get('at'):
            wy, wx, span = low - site['at'][2] * 1000 * k, cx + site['at'][axis] * 1000 * k, [v * 1000 * k for v in site.get('size', ())]
            begin = wx + 4
            if site.get('kind') == 'edge' and span:
                line(f'M{wx:.1f} {wy - span[0] / 2:.1f}V{wy + span[0] / 2:.1f}', 'tooldim__work')
            elif site.get('kind') == 'plane' and len(span) == 2:
                begin = wx + span[axis] / 2
                line(f'M{wx - span[axis] / 2:.1f} {wy:.1f}H{begin:.1f}', 'tooldim__work')
            else:
                out.append(f'<circle class="tooldim__dot" cx="{wx:.1f}" cy="{wy:.1f}" r="4"/>')
            labels.append((wy, words[-1]))
            marks[wy] = begin
        for y, lines, mark in spread(labels, y0, low + 6):
            line(f'M{marks[mark]:.1f} {mark:.1f}H{right + 14:.1f}L{right + 28:.1f} {y:.1f}h6', 'tooldim__lead')
            for n, x in enumerate(lines):
                text(right + 38, y + 5 + n * 16, x)
        said = t(f'Dimension drawing of the {name}: {across} mm {"deep" if axis else "wide"} and {length} mm long' + ('' if not made else ', measured from the mount face') + '.',
                 f'{name}的尺寸图：{"深" if axis else "宽"} {across} mm，长 {length} mm' + ('' if not made else '，从安装面量起'))
    return f'<svg class="tooldim" viewBox="0 0 {W} {H}" role="img" aria-label="{e(said)}"><g id="tooldim">{"".join(out)}</g></svg>'


# ---------------------------------------------------------------- the head: pictures, facts, documents, buying box
def gallery(t, tool):
    """Cover, the model to turn, dimension drawing. Without the script the cover and the drawing stand under each other.
    The three buttons stand before the pictures in the page and under them on the screen: the keyboard reaches the picture from its button.
    The line under the pictures names the sheet of A4 where the tool has a size. A planned tool has none: there tool.js writes how to turn it."""
    slug, name = tool['slug'], t.of(tool['name'])
    drawn = drawing(t, tool)
    turn, glb = (f'/{PICTURES}/{slug}{end}' if (ROOT / PICTURES / f'{slug}{end}').is_file() else '' for end in ('-turn.webp', '.glb'))
    small = f'<img src="/{PICTURES}/{slug}-s.webp" width="64" height="64" alt="" loading="lazy" decoding="async">' if (ROOT / PICTURES / f'{slug}-s.webp').is_file() else ''
    thumb = lambda inside, text: f'<i class="toolgal__thumb" aria-hidden="true">{inside}</i><span>{text}</span>'
    round_ = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M6.5 2.8v4h4"/></svg>'
    tabs = [('picture', thumb(small, t('Picture', '图片')))]
    if turn:
        tabs.append(('turn', thumb(small + round_, t('Turn it', '转动查看'))))
    if drawn:          # no drawing, no button: a tool without a size has nothing to show there
        tabs.append(('size', thumb('<svg viewBox="0 0 360 320" class="tooldim"><use href="#tooldim"/></svg>', t('Dimensions', '尺寸图'))))
    sheet = ('' if planned(tool) else
             f'<span data-cap>{t("The tool is shown on a sheet of A4", "工具放在一张 A4 纸")}<span class="toolgal__mm">'
             + t(' (210 × 297 mm)', '（210 × 297 mm）').replace(' × ', NBSP + '×' + NBSP).replace(' mm', NBSP + 'mm') + f'</span>{t(".", "上")}</span>')
    return f'''<div class="toolgal" data-gal{f' data-turn="{turn}"' if turn else ''}{f' data-glb="{glb}"' if glb else ''} data-name="{e(name)}"{f' data-size-help="{e(size_help(t, tool))}"' if drawn else ''} data-drag="{t('Drag to turn', '拖动可以转动')}" data-keys="{t('Turn with the left and right arrow keys', '用左右方向键转动')}">
            {group('toolview', tabs, 'picture', label=t('Views of the tool', '查看方式'), cls='toolgal__tabs')}
            <div class="toolgal__stage" data-stage>
              {picture(t, tool, eager=True, large=True, cls='toolgal__pic')}
              {f'<div class="toolgal__size" data-size>{drawn}</div>' if drawn else ''}
            </div>
            <p class="toolgal__cap"><span data-help></span>{sheet}</p>
          </div>'''


def pdf(file):
    """(pages, KB) of a PDF, pages 0 when they cannot be counted."""
    data = file.read_bytes()
    return len(re.findall(rb'/Type\s*/Page(?![A-Za-z])', data)), max(1, round(len(data) / 1024))


def documents(t, tool):
    """The files of a tool as equal tiles, each with its format and its size. Only files that exist. Data sheet and skill are there to be read: they open in the browser."""
    slug, tiles = tool['slug'], []
    comma = t(', ', '，')
    sheet = ROOT / t.p.strip('/') / 'toolplace' / slug / 'datasheet.pdf'
    if sheet.is_file():
        pages, kb = pdf(sheet)
        count = (t(f'{pages} page{"" if pages == 1 else "s"}', f'{pages} 页') + comma) if pages else ''
        tiles.append((t('Data sheet', '数据手册'), f'PDF{comma}{count}{kb} KB', f'{t.p}/toolplace/{slug}/datasheet.pdf', ''))
    if tool['listing'] and slug in FILE_KB:
        tiles.append((t('Description file', '描述文件'), f'ToolIF{comma}JSON{comma}{FILE_KB[slug][0]} KB', tool['listing'], f'{slug}.json'))
    if tool['shape'] and slug in FILE_KB:
        tiles.append((t('Shape file', '外形文件'), f'PLY{comma}{FILE_KB[slug][1]} KB', tool['shape'], f'{slug}.ply'))
    model = ROOT / PICTURES / f'{slug}.glb'
    if model.is_file() and (tool['licence'] or {}).get('key') != 'shown':
        tiles.append((t('3D model', '3D 模型'), f'GLB{comma}{max(1, round(model.stat().st_size / 1024))} KB', f'/{PICTURES}/{slug}.glb', f'{slug}.glb'))
    if tool['skill'] and slug in FILE_KB:
        tiles.append((t('Skill for AI agents (SKILL.md)', '给智能体用的 skill（SKILL.md）'), f'Markdown{comma}{FILE_KB[slug][2]} KB', tool['skill'], ''))
    if not tiles:
        return ''
    items = ''.join(f'<li><a href="{href}"{f" download=\"{name}\"" if name else ""}><b>{title}</b><span>{nb(what)}</span></a></li>' for title, what, href, name in tiles)
    return f'<h2 class="toolinfo__h">{t("Documents", "文件")}</h2><ul class="tooldocs">{items}</ul>'


def invitation(t, tool):
    """In place of the documents of a planned tool: how to provide it. The way depends on whether it uses electricity: a brush is there and has to be
    filmed, a glue gun has to be converted."""
    slug = tool['slug']
    head = t('You can build this tool', '你可以来做这把工具')
    if tool['level'] == 0:
        head = t('You can list this tool', '你可以上架这把工具')
        line = t('Put it on a sheet of A4 and film once around it with a phone. The page makes a 3D model from the video, and you send us that model.', '放在 A4 纸上，用手机拍一圈，网页生成模型，再发给我们。')
        acts = button(t('Film your tool', '去拍一圈'), f'{t.url("publish/scan/")}?tool={slug}')
    else:
        line = t('Follow the design guide to convert or design it, then send us the files.', '按设计教程改装或设计，把文件发给我们。')
        acts = (button(t('Read the design guide', '看设计教程'), t.url('design/'))
                + f'<a class="tlink" href="{t.url("publish/files/")}?tool={slug}">{t("Already built: send your design", "已经做好了，发送设计")}</a>')
    return f'''<div class="toolmake">
              <h2 class="toolinfo__h">{head}</h2>
              <p>{line}{t(' ToolPlace takes 0% commission and has no listing fee.', 'ToolPlace 佣金 0%，没有上架费')}</p>
              <div class="acts">{acts}</div>
            </div>'''


def record(t, tool):
    """Revision, day of the last change, and the way to report a mistake."""
    subject = quote(t(f'ToolPlace {tool["no"] or ""} {tool["slug"]}: a mistake in the data', f'ToolPlace {tool["no"] or ""} {tool["slug"]}：数据有误'))
    when = day(t, tool['changed'])
    stamp = f'<time datetime="{tool["changed"]}">{t(f"Revision {tool["revision"]}, {when}", f"第 {tool["revision"]} 版，{when}") if tool["revision"] else t(f"Updated {when}", f"更新于 {when}")}</time>'
    return f'<p class="toolinfo__rev">{stamp}<a class="tlink" href="mailto:{MAIL}?subject={subject}">{t("Report a mistake", "报告数据有误")}</a></p>'


def buybox(t, tool):
    """Price, status, base, the buying control and the way to the order; under them the arm of the order beside the mass of this tool.
    tool.js fills the last part from the order. Without the script it says what comes first."""
    slug, held = tool['slug'], tool['holder'] == 'lumi'
    rows = [(t.say('step2'), base_line(t, tool), t('One Lumi is added with the tool.', '加入购物车时会带上 1 个 Lumi') if held else t('One for each arm', '每台机械臂一个'))]
    said = t.say('soon_line') if tool['status'] == 'soon' else ''          # what the reply holds stands above, under the price: it is said once
    help_ = (t('Adding this tool to your order is a request: it tells us that you need it. You get a reply within one working day.', '下单时带上这把工具，就是登记需求，让我们知道你需要它。提交订单后，一个工作日内收到回复') if planned(tool)
             else '' if tool['price'] else t('You get a reply within one working day after you place the order. It gives the price and the lead time of what we can quote today.', '提交订单后，一个工作日内收到回复，能报价的写明价格和交期'))
    asked = f'<p class="toolbuy__help">{help_}</p>' if help_ else ''
    return f'''<aside class="pane toolbuy" aria-label="{t('Order this tool', '订购这把工具')}" data-toolbuy="{slug}"{f' data-mass="{kg(tool["mass_kg"])}"' if tool['mass_kg'] is not None else ''}>
          <p class="toolbuy__price"><span>{price(t, tool)}</span>{status(t, tool['status'])}</p>
          {asked}
          {spec(rows, cls='toolbuy__rows')}
          <noscript><p class="toolbuy__help">{no_script(t)}</p></noscript>
          <div class="toolbuy__act">
            {buy(t, tool, large=True)}
            <a class="btn-buy btn--l" href="{t.url('order/')}" data-tool-go hidden>{t.say('to_order')}</a>
          </div>
          <div class="toolbuy__slot">
            {f'<p class="toolbuy__note">{said}</p>' if said else ''}
            <p class="toolbuy__in"><span data-in-cart="{slug}" hidden></span><button type="button" class="tlink" data-cart-open data-tool-in hidden>{t.say('open_cart')}</button></p>
          </div>
          <div class="toolbuy__arm" data-tool-arm>
            <p>{t('Choose your arm and the base first. This tool then goes into the cart.', '先选机械臂和底座，选好后这把工具会加入购物车')}</p>
            <p><a class="tlink" href="{t.url('arms/')}?tool={slug}">{t.say('pick_arm')}</a></p>
          </div>
        </aside>'''


# ---------------------------------------------------------------- the sections below
def using(t, tool):
    first = (t('Clamp the tool in Lumi, then plug Lumi into Basalt.', '把工具夹在 Lumi 上，再把 Lumi 插到 Basalt 上') if tool['holder'] == 'lumi'
             else t('Line Basalt up with the tool, press, twist 40° and lift.', '把 Basalt 对准工具按下，旋转 40°，抬起') if planned(tool)
             else t('Line Basalt up with the tool, press, twist 40° and lift. The robot then reads the description of the tool.',
                    '把 Basalt 对准工具按下，旋转 40°，抬起。机器人随即读取这把工具的描述'))
    steps = numbered([first] + [nb(e(x)) for x in (t.of(tool['use']) if tool['use'] else ())])
    avoid = (f'<div class="tooluse__not"><h3>{t("What to avoid", "不要做什么")}</h3><ul>' + ''.join(f'<li>{nb(e(x))}</li>' for x in t.of(tool['avoid'])) + '</ul></div>') if tool['avoid'] else ''
    after = [(name, nb(e(t.of(tool[key])))) for key, name in (('done', t('Done when', '怎样算完成')), ('fail', t('If it fails', '出错时怎么办'))) if tool[key]]
    side = avoid + (spec(after, cls='tooluse__after') if after else '')
    return f'<div class="tooluse"><div><h3>{t("Steps", "步骤")}</h3>{steps}</div><div>{side}</div></div>' if side else steps


def reads(t, tool):
    """What the robot gets from the tool: the stored description with controls and readings; for a tool in Lumi its shape and two places;
    for a planned electric tool the controls and readings we suggest to whoever builds it. '' when there is no such thing: the page then has no such section."""
    s, how = tool['spec'] or {}, f'<a class="tlink" href="{t.p}/toolif/">{t("How ToolIF works", "ToolIF 工作原理")}</a>'
    if tool['level'] == 0:
        if planned(tool):
            return ''
        rows = [(t('Shape', '外形'), t('Made from one phone video around the tool.', '由手机拍的一圈视频生成') if tool['model_from'] == 'scan' else ''),
                (t('From the grip to the working part', '夹持位置到工作部位'), nb(f'{tool["reach_mm"]} mm') if tool['reach_mm'] else '')]
        return (note(t('A tool without electricity has no controls and no readings. The robot reads its shape, its grip and its working part from the description file.',
                       '不用电的工具没有控制项和读数。机器人从描述文件里读到它的外形、夹持位置和工作部位'), 'toolread__lead')
                + (spec([r for r in rows if r[1]]) if any(r[1] for r in rows) else ''))
    if not s.get('card'):
        if not planned(tool):          # an electric tool without a description
            return ''
        rows = [(t('Controls', '控制项'), t(', ', '、').join(map(e, t.of(tool['controls']))) if tool['controls'] else ''),
                (t('Readings', '读数'), t(', ', '、').join(map(e, t.of(tool['readings']))) if tool['readings'] else '')]
        rows = [r for r in rows if r[1]]
        return spec(rows, two=True) + f'<p class="tnote">{how}</p>' if rows else ''
    tied = lambda text: re.sub(r'(?<=\d) (?=(?:mm|s|N|V|A|g|kg)\b)', '&nbsp;', e(text))          # a number stays with its unit
    stored = ''.join(f'<div><dt>{k}{f"<small lang=\"zh-CN\">{GLOSS[k]}</small>" if t.zh else ""}</dt><dd>{tied(s["card"][k])}</dd></div>' for k in GLOSS if s['card'].get(k))
    used = sum(len(v.encode()) for v in s['card'].values())
    act, obs = s.get('act') or [], s.get('obs') or []
    heads = [t('Name', '名称'), t('Field', '字段'), t('Range', '范围')]
    field = lambda name: f'<code class="code">{e(name)}</code>'
    tables = ''
    if act:
        tables += table(heads, [[control_name(t, a), field(a['name']), nb(control_range(t, a))] for a in act], t('Controls', '控制项'), nums=(2,))
    if obs:
        tables += table(heads, [[reading_name(t, o), field(o['name']), nb(reading_range(t, o, act))] for o in obs], t('Readings', '读数'), nums=(2,))
    if tool['skill']:
        file, place = f'<a class="tlink" href="{tool["skill"]}">SKILL.md</a>', f'<code class="code">{tool["slug"]}/SKILL.md</code>'
        tables += f'<div><h3>{t("Skill for AI agents", "给智能体用的 skill")}</h3>' + note(t(
            f'{file} holds this description for an AI agent: instructions to read and functions to call. Save it as {place} in the skills folder of your agent.',
            f'{file} 是给智能体的同一段描述：一份说明，加上可以调用的函数。把它存到智能体的 skills 文件夹里，路径是 {place}')) + '</div>'
    return (note(t('The description below is stored in the tool. It is written in English to ToolIF 1.0, an open protocol. When the tool is attached, the robot reads it and builds the controls and readings from it.',
                   '下面这段描述存在工具里，按开放协议 ToolIF 1.0 用英文书写。工具装上后，机器人读取它，并按它生成控制项和读数'), 'toolread__lead')
            + f'''<div class="toolread">
            <div>
              <h3>{t('Tool card', '工具卡')}</h3>
              <dl class="toolread__card" lang="en">{stored}</dl>
              <p class="tnote">{nb(t(f'{used} of 512 bytes', f'{used} / 512 字节'))} · ToolIF 1.0 · {how}</p>
            </div>
            <div class="toolread__tables">{tables}</div>
          </div>''')


def similar(t, tool):
    """One full row of other tools: those for the same use first, then those for the nearest uses. Returns (the link to all of the same use, the tools)."""
    order = [c['key'] for c in CATEGORIES]
    here = order.index(tool['category']) if tool['category'] in order else 0
    others = [o for o in TOOLS if o is not tool]
    same = [o for o in others if o['category'] == tool['category']]
    near = sorted((o for o in others if o['category'] != tool['category'] and o['category'] in order), key=lambda o: (abs(order.index(o['category']) - here), o['level'] != tool['level']))
    name = category(t, tool)
    link = f'<a class="tlink" href="{t.url()}?{USE}={tool["category"]}">{t(f"See all tools in “{name}”", f"查看“{name}”的全部工具")}</a>' if name else ''
    return link, (same + near)[:5]


# ---------------------------------------------------------------- the page
def fit(texts, most, width):
    """The first of the texts that a search result shows whole; the last one when none does."""
    return next((text for text in texts if width(text) <= most), texts[-1])


def describe(t, tool):
    """Title and description, as long as a search result shows them."""
    name, does = t.of(tool['name']), t.of(tool['does'])
    wide = (lambda text: sum(1 if ord(c) > 0x2E7F else .5 for c in text)) if t.zh else len
    title = fit([t(f'{name} for robot arms', f'{name}：机械臂末端工具'), name], t(61, 30) - t(12, 6), wide)
    figures = t(', ', '，').join(x for x in (level(t, tool), mass(tool), measured(t, tool)) if x).replace('\u00a0', ' ')
    state = t.say(tool['status'])
    if planned(tool):
        texts = [t(f'{does} Planned. Put it in your order to tell us you need it, or list yours.',
                   f'{does}。{level(t, tool)}的机械臂末端工具，规划中。可以把它写进订单，让我们知道你需要它，也可以由你来上架'),
                 t(f'{does} Planned. Put it in your order, or list yours.', f'{does}。{level(t, tool)}的机械臂末端工具，规划中。可以把它写进订单，也可以由你来上架'),
                 t(f'{does} Planned.', f'{does}。{level(t, tool)}的机械臂末端工具，规划中')]
    else:
        texts = [t(f'{does} {figures}. {state}. Specifications, documents and how to use it.', f'{does}。{figures}，{state}。含参数、使用方法和机器人读到的内容'),
                 t(f'{does} {figures}. {state}. Specifications and documents.', f'{does}。{figures}，{state}。含参数和使用方法'),
                 t(f'{does} {figures}. {state}.', f'{does}。{figures}，{state}')]
    return title, fit(texts, t(155, 80), wide)


def about(t, tool):
    """The tool for search engines. A Product stands there only with a price: without one, and without a review, search engines refuse it
    (scripts/check-site.py checks that). Until then the page itself has the name, the description and the picture."""
    file = f'{PICTURES}/{tool["slug"]}.webp'
    cover = f'{SITE}/{file}' if (ROOT / file).is_file() else ''
    says = {'name': t.of(tool['name']), **({'primaryImageOfPage': {'@type': 'ImageObject', 'url': cover, 'width': 1000, 'height': 1000, 'caption': t.of(tool['alt'])}, 'image': cover} if cover else {})}
    if not tool['price'] or planned(tool):
        return says
    more = [{'@type': 'PropertyValue', 'name': 'Mass', 'value': tool['mass_kg'], 'unitCode': 'KGM'}] if tool['mass_kg'] is not None else []
    more += [{'@type': 'PropertyValue', 'name': 'Size', 'value': ' × '.join(map(str, tool['size_mm'])) + ' mm'}] if tool['size_mm'] else []
    out = {'@type': 'Product', 'name': t.of(tool['name']), 'description': t.of(tool['does']), 'category': category(t, tool), 'sku': tool['no'],
           'offers': {'@type': 'Offer', 'price': tool['price']['cny' if t.zh else 'usd'], 'priceCurrency': t('USD', 'CNY'), 'url': f'{SITE}{t.tool(tool)}'}}
    return {**says, 'mainEntity': {**out, **({'image': cover} if cover else {}), **({'brand': {'@type': 'Brand', 'name': tool['maker']}} if tool['maker'] else {}), **({'additionalProperty': more} if more else {})}}


# Before the first paint: is an arm in the order? The buying box then keeps the room that the arm takes in it, and nothing moves
# when tool.js writes the arm there.
EARLY = '''
  <script>(function(){var o=null;try{o=JSON.parse(localStorage.getItem("xl-order"))}catch(e){}if(o&&o.arm&&typeof o.arm==="object")document.documentElement.classList.add("tool-arm")})()</script>'''


def tool_page(t, tool):
    slug, name = tool['slug'], e(t.of(tool['name']))
    trail = [(category(t, tool), f'{t.url()}?{USE}={tool["category"]}')] if category(t, tool) else []
    line, row = similar(t, tool)
    parts = [('params', t('Specifications', '参数'), spec(params(t, tool), two=True) + (note(t.say('risk')) if tool['limits'] else '')),
             ('use', t('How to use it', '怎么用'), using(t, tool)),
             ('robot', t('Suggested controls and readings', '建议的控制项和读数') if planned(tool) else t('What the robot reads', '机器人读到的内容'), reads(t, tool))]
    parts = [x for x in parts if x[2]]
    others = t('Other tools', '其他工具')
    short = {'robot': t('Controls and readings', '控制项和读数')} if planned(tool) else {}          # the bar over the sections: all of it is seen on a phone
    words = {'your': t('Your robot arm', '你的机械臂'), 'payload': t('Payload of the arm', '机械臂负载'), 'this': t('This tool', '这把工具'),
             'no_payload': t('No data', '未查到'), 'not_entered': t('Not entered', '未填写'),
             'load': t.say('load'), 'load_plate': t.say('load_plate'), 'not_now': t('Basalt does not support the {arm}. Choose another arm to put this tool into the cart.', 'Basalt 不支持 {arm}。换一款机械臂，就可以把这把工具加入购物车'),
             'not_more': t('Basalt does not support the {arm}. The tools in your cart are kept. Order them after you change the arm, or once there is a base.', 'Basalt 不支持 {arm}。购物车里的工具会保留，换一款机械臂或等到有底座时再下单'),
             'no_base': t.say('no_base'), 'pick_base': t.say('pick_base'), 'change': t.say('change'), 'change_arm': t.say('change_arm'),
             'arms': t.url('arms/'), 'base': t.url('base/'), 'notify': t.say('notify'),
             'turn': t('Turn the {name}', '转动{name}'), 'view': t('View {n} of 24', '第 {n} 个角度，共 24 个')}
    # the white sheet lies under pictures, name and facts as an item of the same grid: each of them can then take its own place at every width
    body = wrap(f'''{crumbs(t, trail + [(name, '')])}
      <div class="tool">
        <div class="tool__sheet"></div>
        <div class="tool__title">
          <h1 class="h1">{name}</h1>
          <p class="tool__does">{e(t.of(tool['does']))}</p>
        </div>
        {gallery(t, tool)}
        <div class="tool__facts">
          {spec(facts(t, tool))}
          {f'<p class="tnote">{t.say("community")}</p>' if tool['design'] else ''}
          {invitation(t, tool) if planned(tool) else documents(t, tool)}
          {record(t, tool)}
        </div>
        {buybox(t, tool)}
        <div class="pane tool__body">
          {menu(t, [(key, short.get(key, title)) for key, title, _ in parts] + [('same', others)])}
          {(chr(10) + ' ' * 10).join(section(*x) for x in parts)}
        </div>
      </div>
      <section class="toolsame" id="same" aria-labelledby="same-h">
        <div class="toolsame__h"><h2 id="same-h">{others}</h2>{line}</div>
        {cards([card(t, o, anchor=False) for o in row], 'cards--row')}
      </section>
      <script type="application/json" id="tool-words">{json.dumps(words, ensure_ascii=False).replace('<', '\\u003c')}</script>''', 'toolpage') + '\n    ' + cart(t, 'sheet', bar=True)
    title, description = describe(t, tool)
    head = (f'\n  <link rel="alternate" type="application/json" href="{tool["listing"]}" title="ToolPlace listing">' if tool['listing'] else '') \
        + (f'\n  <link rel="alternate" type="text/markdown" href="{tool["skill"]}" title="Skill for AI agents">' if tool['skill'] else '') + EARLY
    page(t, slug + '/', title, description, body, step=3, styles=('tool',), scripts=('/toolplace/tool.js',), share=slug, image_alt=t.of(tool['alt']),
         trail=[(t.of(tool['name']), f'{SITE}{t.tool(tool)}')], kind='ItemPage', extra=about(t, tool), head=head)


def tool(t):
    """Every tool of the shop gets its page, in the language of t."""
    for item in TOOLS:
        tool_page(t, item)
