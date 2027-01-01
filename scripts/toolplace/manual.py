"""/toolplace/manual/: how to order, mount Basalt, change tools and list a tool, and what stands in the public data files.
How an electric tool is designed is in the design guide; the manual links to it and does not repeat it.

The drawings are flat views of the same 3D parts as everywhere on the site. PICS keeps the camera of each picture, so a label points
at a part by its place in millimetres and stays on it when the layout changes. A drawing can have two layouts: one for a wide page
and one for a phone."""
from html import escape
from math import acos, atan2, cos, degrees, radians, sin
import json
import re

from . import armdata
from .core import CATEGORY, ISO, MAIL, NB, button, closing, crumbs, head, kg, numbered, page, pane, section, spec, status, table, wrap
from .data import BY_SLUG, DONE, ROOT, SITE, TOOLS, entry, kept, listing, skill
from .home import ORDER

UP, DOWN, LEFT = -90, 90, 180
RS = f'RS{NB}485'


# ---------------------------------------------------------------- drawings: where things are
class Pic:
    """A picture and its camera. Millimetres: x to the right, y up along the arm, z towards the reader."""
    def __init__(self, name, w, h, k, el, look=(0, 0, 0), az=0):
        a, e = radians(az), radians(el)
        self.name, self.w, self.h, self.k, self.look = name, w, h, k, look
        self.right, self.up = (cos(a), 0, -sin(a)), (-sin(a) * sin(e), cos(e), -cos(a) * sin(e))

    def px(self, x, y, z=0, dx=0):
        d = [p - q for p, q in zip((x, y, z), self.look)]
        dot = lambda v: sum(p * q for p, q in zip(d, v))
        return self.w / 2 + self.k * (dot(self.right) + dx), self.h / 2 - self.k * dot(self.up)


A18 = radians(18)
PICS = {p.name: p for p in (
    Pic('front', 800, 800, 10.4, 90), Pic('profile', 800, 400, 10.4, 0, (0, -15.75, 0)),
    Pic('fix', 1020, 940, 6.6, 14, (19 * cos(A18), 30, -19 * sin(A18)), 18), Pic('join', 1020, 940, 6.6, 14, (19, 30, 0)),
    Pic('step-press', 668, 840, 5.2, 16, (0, 12, 0)), Pic('step-twist', 668, 840, 5.2, 16, (0, 12, 0)), Pic('step-lift', 668, 840, 5.2, 16, (0, 12, 0)),
    Pic('chain', 480, 2072, 5, 14), Pic('part', 1000, 720, 11.6, 34, (0, -8.3, 0)),
    Pic('size', 440, 1680, 6.8, 0, (0, -117.5, 0)), Pic('iron', 668, 460, 2.36, 0, (0, -50, 0)))}


class Put:
    """A picture laid on a sheet: how large, where, and turned by quarter turns (clockwise)."""
    def __init__(self, name, s, x, y, turn=0):
        self.pic, self.s, self.x, self.y, self.turn = PICS[name], s, x, y, turn

    def on(self, *point):
        (px, py), p = self.pic.px(*point), self.pic
        u, v = {0: (px, py), 90: (p.h - py, px), 180: (p.w - px, p.h - py), 270: (py, p.w - px)}[self.turn]
        return self.x + u * self.s, self.y + v * self.s

    def css(self, sheet, pre):
        p = self.pic
        ox, oy = {0: (0, 0), 90: (p.h, 0), 180: (p.w, p.h), 270: (0, p.w)}[self.turn]          # where the picture's own corner ends up
        return f'--{pre}x:{sheet.pc(self.x + ox * self.s)};--{pre}y:{sheet.pc(self.y + oy * self.s, 1)};--{pre}w:{sheet.pc(p.w * self.s)};--{pre}t:rotate({self.turn}deg)'


class Sheet:
    """One layout of a drawing. Lines keep their thickness and arrowheads their size, whatever the width of the page."""
    def __init__(self, w, h, *puts):
        self.w, self.h, self.puts, self.paths, self.heads, self.words, self.lead = w, h, puts, [], [], [], []

    def pc(self, v, tall=0):
        return f'{v / (self.h if tall else self.w) * 100:.2f}%'

    def path(self, cls, d):
        self.paths.append(f'<path class="{cls}" d="{d}"/>')
        return self

    def head(self, cls, x, y, turn, d='M-8-4 0 0-8 4'):
        self.heads.append(f'<svg x="{self.pc(x)}" y="{self.pc(y, 1)}" class="{cls}"><path d="{d}" transform="rotate({turn:.1f})"/></svg>')
        return self

    def word(self, text, x, y, cls=''):
        self.words.append((text, x, y, cls))
        return self

    def go(self, x, y, turn, both=False):
        """An arrow of a fixed size: this part moves this way."""
        return self.head('go', x, y, turn, 'M-26 0H24M15-9 25 0 15 9' + ('M-17-9-27 0-17 9' if both else ''))

    def across(self, x1, x2, y, text):
        """A size between two vertical edges."""
        return self.path('dim', f'M{x1} {y}H{x2}').head('tip', x2, y, 0).head('tip', x1, y, 180).word(text, (x1 + x2) / 2, y, 'dim')

    def down(self, x, y1, y2, text, turned=False):
        return self.path('dim', f'M{x} {y1}V{y2}').head('tip', x, y2, 90).head('tip', x, y1, 270).word(text, x, (y1 + y2) / 2, 'dim turned' if turned else 'dim')

    def ink(self, cls=''):
        return (f'<svg class="leadfig__ink{cls}" aria-hidden="true"><svg viewBox="0 0 {self.w} {self.h}" width="100%" height="100%">{"".join(self.lead)}{"".join(self.paths)}</svg>'
                f'{"".join(self.heads)}</svg>')


class Tag:
    """A name on a leader. at: the point it names (index of the picture, then millimetres). How it hangs on a sheet:
    ('l', x, w) from the left edge, text under the line; ('r', x, w) from the right edge; ('b', y, w) straight down; ('n', x) a number, for the list below."""
    def __init__(self, name, more='', at=(0, 0, 0, 0), wide=('l', 0, 0), slim=None, gap=0, slim_at=None, dot=True):
        self.name, self.more, self.at, self.wide, self.slim, self.gap, self.slim_at, self.dot = name, more, at, wide, slim or wide, gap, slim_at or at, dot


def figure(alt, wide, tags=(), slim=None, lazy=True):
    """The drawing with its labels. The labels are a list in the page, so they are read and found as text."""
    both = slim or wide
    keyed = any(tag.slim[0] == 'n' for tag in tags)
    load = ' loading="lazy"' if lazy else ' fetchpriority="high"'
    pics = ''.join(f'<img src="/images/toolplace/manual-{p.pic.name}.webp" width="{p.pic.w}" height="{p.pic.h}" alt="{escape(alt if i == 0 else "", quote=True)}" style="{p.css(wide, "")};{q.css(both, "s")}"{load} decoding="async">'
                   for i, (p, q) in enumerate(zip(wide.puts, both.puts)))
    items, numbers = '', ''
    for n, tag in enumerate(tags, 1):
        style = ''
        for sheet, how, at, pre in ((wide, tag.wide, tag.at, ''), (both, tag.slim, tag.slim_at, 's')):
            put = sheet.puts[at[0]]
            x, y = put.on(*at[1:])
            gap, kind = tag.gap * put.pic.k * put.s, how[0]
            if kind == 'b':
                line, dot, left, top, w = f'M{x:.1f} {y + gap:.1f}V{how[1]}', (x, y + gap), x, how[1], how[2]
            elif kind == 'r':
                line, dot, left, top, w = f'M{how[1] + how[2]} {y:.1f}H{x + gap:.1f}', (x + gap, y), how[1], y, how[2]
            else:
                side = -1 if how[1] > x else 1
                line, dot, left, top, w = f'M{how[1]} {y:.1f}H{x - side * gap:.1f}', (x - side * gap, y), how[1], y, how[2] if kind == 'l' else 0
            if pre == '' or slim:                                        # with one layout for every width the leader is drawn once
                sheet.lead.append(f'<path class="lead" d="{line}"/>' + (f'<path class="dot" d="M{dot[0]:.1f} {dot[1]:.1f}h.01"/>' if tag.dot else ''))
            style += f'--{pre}x:{sheet.pc(left)};--{pre}y:{sheet.pc(top, 1)};' + (f'--{pre}w:{sheet.pc(w)};' if w else '')
            if kind == 'n':
                numbers += f'<i class="leadfig__no" style="left:{sheet.pc(left)};top:{sheet.pc(top, 1)}" aria-hidden="true">{n}</i>'
        items += f'<li style="{style}"><b>{tag.name}</b>{f"<span>{tag.more}</span>" if tag.more else ""}</li>'
    words = ''
    for sheet, only in ((wide, ' only-wide' if slim else ''),) + (((slim, ' only-slim'),) if slim else ()):
        words += ''.join(f'<span class="leadfig__{c.replace("dim turned", "dim is-turned")}{only}" style="left:{sheet.pc(x)};top:{sheet.pc(y, 1)}">{text}</span>' for text, x, y, c in sheet.words)
    ink = wide.ink(' only-wide' if slim else '') + (slim.ink(' only-slim') if slim else '')
    names = f'<ol class="leadfig__tags">{items}</ol>' if items else ''
    return (f'<figure class="leadfig{" leadfig--key" if keyed else ""}" style="--ar:{wide.w}/{wide.h};--sar:{both.w}/{both.h}">'
            f'<div class="leadfig__sheet">{pics}{ink}{words}{numbers}</div>{names}</figure>')


def ring(sheet, cx, cy, r, tilt, hide, turn, text):
    """A circle round the tool, seen at an angle, with one part of it measured. hide: half width of what stands in front of its far side."""
    rx, ry = r, r * sin(radians(tilt))
    p = lambda a: (cx + rx * cos(radians(a)), cy + ry * sin(radians(a)))
    far = degrees(acos(hide / rx))
    (x1, y1), (x2, y2), (a1, b1), (a2, b2) = p(-far), p(180 + far), p(90 - turn / 2), p(90 + turn / 2)
    sheet.path('ring', f'M{x1:.1f} {y1:.1f}A{rx:.1f} {ry:.1f} 0 1 1 {x2:.1f} {y2:.1f}').path('turn', f'M{a1:.1f} {b1:.1f}A{rx:.1f} {ry:.1f} 0 0 1 {a2:.1f} {b2:.1f}')
    along = degrees(atan2(ry * sin(radians(turn / 2)), rx * cos(radians(turn / 2))))
    sheet.head('turn', a1, b1, -along, 'M-10-6 0 0-10 6').head('turn', a2, b2, 180 + along, 'M-10-6 0 0-10 6')
    return sheet.word(text, cx, cy + ry - 19, 'mark')


# ---------------------------------------------------------------- text
TAGS = '(?:<[^>]+>)*'


def joined(html):
    """Where a line must not break: between a number and its unit, after an article or a short first word, between a number
    and the Chinese word it counts, and inside the name of a standard."""
    html = re.sub(r'(?<![<\w])(a|an|A|An|The|It|If|We|To|Do|No) (?=[a-z0-9])', r'\1&nbsp;', html)
    html = re.sub(r'(?<=\d) (?=(?:V|A|W|N|mm|m/s|s|kg|bytes|days)\b)', '&nbsp;', html)
    html = html.replace('ISO 9409', 'ISO&nbsp;9409')
    return re.sub(f'(?<=[0-9°%])({TAGS}) (?={TAGS}[\u4e00-\u9fff])', r'\1&nbsp;', html)


def mount_rows(t):
    """What every tool gets from Basalt."""
    return [(t('Power', '供电'), t('24 V, up to 3 A (72 W)', '24 V，最大 3 A（72 W）')), (t('Logic', '逻辑电源'), '5 V'),
            (t('Data', '数据'), t('CAN, through 10 spring contacts', 'CAN，经 10 个弹簧触点')), (t('Tool change', '换工具'), t('Press, twist 40°, lift', '按下，旋转 40°，抬起'))]


def module_figure(t):
    """The tool module, seen from the side that meets Basalt."""
    return figure(t('The tool module: a round part with ten flat contacts inside a collar with three lugs.', '工具模块：圆柱形零件，中间一圈里有十个触点，外沿有三个凸耳'),
                  Sheet(540, 392, Put('part', 0.42, -6, 45)), [
                      Tag(t('3 lugs', '3 个凸耳'), '', (0, 10.6, 2.9, -21.2), ('r', 374, 146), ('r', 220, 118)),
                      Tag(t('10 contact pads', '10 个触点'), '', (0, 11.65, 1.55, -4.08), ('r', 374, 146), ('r', 220, 118), gap=1.4),
                      Tag(t('Mount&nbsp;face', '安装面'), '', (0, 23.5, 0, 8.5), ('r', 374, 146), ('b', 222, 110), slim_at=(0, -9, 0, 26))],
                  Sheet(350, 262, Put('part', 0.27, -24, 24)))


# ---------------------------------------------------------------- the drawings of the manual
def glance(t):
    wide = Sheet(1036, 492, Put('front', 0.5, 172, 50), Put('profile', 0.5, 635, 50, 90))
    wide.path('ext', 'M378 68H648M378 432H648M653 60V26M817 60V26').down(604, 68, 432, 'Ø70 mm').across(653, 817, 34, '31.5 mm')
    wide.word(t('Tool side', '工具侧'), 372, 464, 'view').word(t('Tool side', '工具侧'), 653, 464, 'view is-start').word(t('Arm side', '机械臂侧'), 817, 464, 'view is-end')
    slim = Sheet(350, 448, Put('front', 0.3077, 52, 34), Put('profile', 0.3077, 52, 298, 180))
    slim.path('ext', 'M63 166V306M287 166V306M291 309H318M291 410H318').across(63, 287, 287, 'Ø70 mm').down(311, 309, 410, '31.5 mm', True)
    slim.word(t('Tool side', '工具侧'), 175, 20, 'view').word(t('Arm side', '机械臂侧'), 175, 430, 'view')
    return figure(t('Basalt drawn from its tool side and from its edge, both at one scale.', 'Basalt 的工具侧视图和侧面视图，比例相同'), wide, [
        Tag(t('10 spring contacts', '10 个弹簧触点'), t('24 V, 5 V, CAN and ground.', '24 V、5 V、CAN 和地'), (0, -9.82, 0, -1.82), ('l', 28, 158), ('n', 24), gap=1.5),
        Tag(t('3 locking ramps', '3 道锁紧斜面'), t('They hold the tool after the twist.', '旋转之后锁住工具'), (0, -11.75, 0, -20.35), ('l', 28, 158), ('n', 326), slim_at=(0, 20.35, 0, -11.75)),
        Tag(t('Side port', '侧面接口'), '', (1, 0, -14.2, 31), ('r', 844, 164), ('n', 24), gap=3.2, slim_at=(1, 5, -14.2, 31))],
        slim, lazy=False)


def bolt(t):
    return figure(t('Four screws under Basalt point up through it into the arm flange.', '四颗螺钉在 Basalt 下方，朝上穿过它，拧进机械臂法兰'), Sheet(510, 470, Put('fix', 0.5, 0, 0)).go(58, 378, UP), [
        Tag(t('Arm flange', '机械臂法兰'), '', (0, 0, 75, 0, 33), ('r', 344, 150)),
        Tag('Basalt', '', (0, 0, 36.5, 0, 30.5), ('r', 344, 150)),
        Tag('4 × M6', '', (0, 19.43, -11, -15.73, 2.4), ('r', 344, 150))])


def plug(t):
    return figure(t('A cable with a plug next to a side port of Basalt.', '电缆插头对准 Basalt 的侧面接口'), Sheet(510, 470, Put('join', 0.5, 0, 0)).go(368, 396, LEFT + 8.6), [
        Tag(t('Side port', '侧面接口'), '', (0, 25.2, 1.8, 16.4), ('b', 420, 150))])


def moves(t):
    """The three moves of a tool change. Who turns, and which way, is not said."""
    view = lambda name: Sheet(334, 420, Put('step-' + name, 0.5, 0, 0))
    return [figure(t('Basalt on the arm, straight above the tool. An arrow points down.', 'Basalt 在工具正上方，箭头朝下'), view('press').go(299, 196, DOWN)),
            figure(t('Basalt sits on the tool. A circle round the tool has 40 degrees marked on it.', 'Basalt 已贴合工具，绕工具的圆周上标出 40 度'), ring(view('twist'), 167, 316, 132, 16, 80, 40, '40°')),
            figure(t('The arm, Basalt and the tool are one unit. An arrow points up.', '机械臂、Basalt 和工具连成一体，箭头朝上'), view('lift').go(299, 196, UP))]


def limits(t):
    """The clothes iron has all three limits, so it shows them. The clock is the only sign for time that needs no word."""
    sole = Put('iron', 0.5, 0, 0).on(0, -124)[1]
    work = lambda: Sheet(334, 252, Put('iron', 0.5, 0, 0)).path('work', f'M24 {sole + 4:.1f}H310')
    return [figure(t('A clothes iron with an arrow pressing down.', '熨斗，箭头向下压'), work().go(299, 54, DOWN)),
            figure(t('A clothes iron with an arrow to both sides.', '熨斗，箭头指向左右两侧'), work().go(167, sole + 24, 0, True)),
            figure(t('A clothes iron that stands still, with a clock.', '静止的熨斗，旁边是一个钟面'), work().head('go', 299, 46, 0, 'M0-15A15 15 0 1 1-.01-15M0-8V0L6 4'))]


def stack(t):
    side = ('r', 176, 158)
    return figure(t('In one line, pulled apart: robot arm, Basalt, tool module and a screwdriver.', '沿一条轴线拆开：机械臂、Basalt、工具模块和电动螺丝刀'), Sheet(1036, 372, Put('chain', 0.5, 0, 22, 270)), [
        Tag(t('Robot arm', '机械臂'), '', (0, 0, 184, 0, -33), ('b', 278, 158), side, slim_at=(0, 0, 174, 0, 33)),
        Tag('Basalt', t('Stays on the arm.', '一直留在<wbr>机械臂上'), (0, 0, 109, 0, -27), ('b', 278, 122), side, slim_at=(0, 0, 112, 0, 28)),
        Tag(t('Tool module', '工具模块'), t('Stores the description.', '保存工具的描述'), (0, 0, 45.5, 0, -22), ('b', 278, 210), side, slim_at=(0, 0, 57, 0, 23)),
        Tag(t('Your part', '你做的部分'), t('A motor, a heater, a light or a sensor.', '电机、加热、灯或传感器'), (0, 0, -52, 0, -17), ('b', 278, 240), side, slim_at=(0, 0, -30, 0, 17))],
        Sheet(350, 592, Put('chain', 0.284, 6, -4)))


def sizes(t, tool):
    """The numbers a tool needs, on a tool from the catalogue."""
    s, long, wide_mm = tool['spec'], tool['size_mm'][2], tool['size_mm'][0]
    com, half = round(s['com'][2] * 1000), wide_mm / 2
    wide, slim = Sheet(1036, 356, Put('size', 0.5, 82, 26, 270)), Sheet(350, 578, Put('size', 0.28, 40, 46))
    for sheet, way in ((wide, 0), (slim, 90)):
        put = sheet.puts[0]
        (x1, y1), (cx, cy), (tx, ty), (ax, ay) = put.on(0, -long - 24), put.on(0, -com), put.on(0, -long), put.on(0, 9)
        sheet.path('axis', f'M{ax:.1f} {ay:.1f}L{x1:.1f} {y1:.1f}').head('axis', x1, y1, way).word('Z', x1 + (0 if way else 16), y1 + (16 if way else 0), 'mark')
        # the usual sign for a centre of mass, and the working part in its own colour
        sheet.head('com', cx, cy, 0, 'M8 0A8 8 0 1 1 8-.01Z').head('com is-half', cx, cy, 0, 'M0-8A8 8 0 0 1 8 0H0ZM0 8A8 8 0 0 1-8 0H0Z').head('tipdot', tx, ty, 0, 'M0 0h.01')
    (x0, top), (_, low) = wide.puts[0].on(0, 0, 0, half), wide.puts[0].on(0, 0, 0, -half)
    wide.path('ext', f'M{x0 - 6:.1f} {top:.1f}H{x0 - 60:.1f}M{x0 - 6:.1f} {low:.1f}H{x0 - 60:.1f}').down(round(x0 - 53), top, low, f'{wide_mm} mm', True)
    (left, y0), (right, _) = slim.puts[0].on(-half, 0), slim.puts[0].on(half, 0)
    slim.path('ext', f'M{left:.1f} {y0 - 6:.1f}V18M{right:.1f} {y0 - 6:.1f}V18').across(left, right, 26, f'{wide_mm} mm')
    name = f'{t.of(tool["name"])}{t(", ", "，")}{kg(s["mass"])} kg'
    wide.word(name, 1008, 34, 'view is-end')
    slim.word(name, 336, 26, 'view is-end')
    return figure(t(f'A screwdriver with its sizes: {long} mm long, {wide_mm} mm wide, centre of mass {com} mm from the mount face.', f'标出尺寸的电动螺丝刀：长 {long} mm，宽 {wide_mm} mm，质心距安装面 {com} mm'), wide, [
        Tag(t('Mount face', '安装面'), '0 mm', (0, 0, 0, 0, -half), ('b', 272, 150), ('r', 186, 150), slim_at=(0, half, 0), dot=False),
        Tag(t('Centre of mass', '质心'), f'{com} mm', (0, 0, -com), ('b', 272, 150), ('r', 186, 150), gap=2.4, dot=False),
        Tag(t('Working part', '工作部位'), f'{long} mm', (0, 0, -long), ('b', 272, 116), ('r', 186, 150), gap=1.6, dot=False)], slim)


# ---------------------------------------------------------------- the page
WARN = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M11 3 20 19H2ZM11 9v4.6M11 16.4v.1"/></svg>'
code = lambda text: f'<code>{escape(str(text), quote=False)}</code>'
dump = lambda value: json.dumps(value, ensure_ascii=False)


def weight(path):
    """The size of a public file as a visitor reads it, or '' while the file is not there."""
    file = ROOT / path.lstrip('/')
    kb = file.stat().st_size / 1024 if file.is_file() else 0
    return f'{kb / 1024:.1f} MB' if kb >= 1000 else f'{max(1, round(kb))} KB' if kb else ''


def file_rows(t, files):
    """The public files: a link that opens each one, what is in it, and a button that copies its full address."""
    row = lambda n, path, name, what, kind: (
        f'<li><a href="{path}" id="file-{n}"><b>{name}</b>\n<code>{path[1:].replace("/", "/<wbr>")}</code></a><p>{what}</p>\n<span>{" · ".join(x for x in (kind, weight(path)) if x)}</span>'
        f'<button type="button" class="btn-line btn--s" data-copy="{SITE}{path}" aria-describedby="file-{n}">{t("Copy link", "复制链接")}</button></li>')
    return '<ul class="mn-files">' + ''.join(row(n, *f) for n, f in enumerate(files, 1)) + '</ul>'


def keys(t, name, example, rows):
    """What the keys of a file mean, with the values of one entry, read from the same place as the file itself. rows: (keys, meaning, value)."""
    body = [[code(k).replace(', ', '</code>, <wbr><code>'), what, value if value.startswith('<') else re.sub(r'(?<!<)/(?=\w)', '/<wbr>', code(value))] for k, what, value in rows]
    return table([t('Key', '字段'), t('Meaning', '含义'), example], body, cls='mn-keys', label=t(f'Keys of {name}', f'{name} 的字段'))


def catalogue_keys(t, tool):
    e = entry(tool)
    return keys(t, 'catalog.json', t.of(tool['name']), [
        ('format, site, changed', t('At the top of the file: format, address of the shop, day of the last change', '文件开头：格式、商城地址、最近更新的日期'), 'toolplace-catalog/2'),
        ('categories', t('The uses of the shop. Each has a key and a name in both languages', '商城里的用途，每一项有 key 和中英文名称'), dump(CATEGORY[tool['category']])),
        ('tools', t('All tools. Every entry has the keys below', '全部工具，下面这些字段每把工具都有'), f'<span>{t("one entry", "其中一项")}</span>'),
        ('no', t('Item number. It never changes', '编号，不会改变'), e['no']),
        ('id', t('The name in the address of the tool', '工具在网址里的名字'), e['id']),
        ('name, does', t('Name and one line, in English and Chinese', '名称和一句话说明，中英文都有'), dump(e['name'])),
        ('category', t('Key of the use', '用途的 key'), e['category']),
        ('level', t('0 no electricity, 1 sensing, 2 powered', '0 不用电，1 带传感器，2 带驱动'), str(e['level'])),
        ('status', t(f'{code("available")}, {code("soon")} for coming soon, or {code("planned")}', f'{code("available")} 可订购，{code("soon")} 即将推出，{code("planned")} 规划中'), e['status']),
        ('by', t('Who provides it: name and address', '提供方：名称和网址'), dump(e['by'])),
        ('base, holder', t(f'The base it goes on. {code("holder")} is {code("lumi")} for a tool without electricity', f'装在哪款底座上。不用电的工具 {code("holder")} 是 {code("lumi")}'), f'{e["base"]}, {dump(e["holder"])}'),
        ('mass_kg, size_mm', t('Mass, and width, depth and length', '质量，以及宽、深、长'), f'{e["mass_kg"]}, {dump(e["size_mm"])}'),
        ('price', t(f'{code("usd")} and {code("cny")}. {code("null")} is a price on request', f'{code("usd")} 和 {code("cny")} 两个数，{code("null")} 表示询价'), dump(e['price'])),
        ('revision, changed', t('Version of the data and its date', '数据的版次和日期'), f'{dump(e["revision"])}, {e["changed"]}'),
        ('page, cover', t('Addresses of the product page and the picture', '商品页和商品图的地址'), e['page']),
        ('listing', t('Address of tool.json', 'tool.json 的地址'), dump(e['listing']).strip('"')),
        ('skill', t(f'Address of SKILL.md. {code("null")} for a tool without one', f'SKILL.md 的地址，没有这个文件的工具是 {code("null")}'), dump(e['skill']).strip('"'))])


def tool_keys(t, tool):
    d = listing(tool)
    s, part = d['description'], d['description']['working_part']
    control = s['controls'][0]
    return keys(t, 'tool.json', t.of(tool['name']), [
        ('format', t('Name and number of the format', '格式的名称和编号'), d['format']),
        ('id, name, maker', t('Name in the address, name in both languages, provider', '网址里的名字、中英文名称、提供方'), f'{d["id"]}, {dump(d["name"])}, {d["maker"]}'),
        ('status', t(f'Format 1 writes {code("coming next")} where the shop says “Coming soon”', f'商城里的“即将推出”，格式 1 写成 {code("coming next")}'), d['status']),
        ('mount', t('The base the tool goes on', '工具装在哪款底座上'), d['mount']),
        ('frame', t('Where the numbers start, the Z axis and the units', '数字从哪里算起、Z 轴的方向、单位'), f'{d["frame"]["origin"]}; {d["frame"]["units"]}'),
        ('description.protocol', t('Protocol of the description', '描述所用的协议'), s['protocol']),
        ('description.level', t('1 sensing, 2 powered', '1 带传感器，2 带驱动'), str(s['level'])),
        ('description.card', t('The tool card: the six lines a robot reads', '工具卡：机器人读的六行文字'), ', '.join(s['card'])),
        ('description.mass_kg', t('Mass', '质量'), dump(s['mass_kg'])),
        ('description.centre_of_mass_m', t('Centre of mass: x, y, z', '质心：x、y、z'), dump(s['centre_of_mass_m'])),
        ('description.bounds_m', t('Two opposite corners of the box that encloses the whole tool', '把工具整个包住的长方体，它的两个对角'), dump(s['bounds_m'])),
        ('description.working_part', t('Name, kind, position, size and limits', '工作部位：名称、类型、位置、尺寸、限值'), f'{part["name"]}, {part["kind"]}, {dump(part["at_m"])}, {dump(part["press_n"])}'),
        ('description.controls', t('Name, type, unit, range and off value', '控制项：名称、类型、单位、范围、关闭值'), f'{control["name"]}, {control["type"]}, {control["min"]}–{control["max"]} {control["unit"]}, {control["off"]}'),
        ('description.readings', t('Name, type and unit', '读数：名称、类型、单位'), ', '.join(r['name'] for r in s['readings'])),
        ('hazards, hazards_after_off', t('What is dangerous, and what stays dangerous after switching off, where something does', '主要危险，以及关掉之后还剩哪些，没有就不写这一项'), dump(d['hazards'])),
        ('revision, changed', t('Version of the data and its date', '数据的版次和日期'), f'{d["revision"]}, {d["changed"]}'),
        ('page, shape', t('Addresses of the product page and of shape.ply', '商品页和 shape.ply 的地址'), d['shape'])])


def skill_keys(t, tool):
    """The parts of SKILL.md in their order. Every value is a line of the file itself."""
    d = listing(tool)['description']
    line = dict(re.findall(r'^(?:- )?`?([\w()]+)`?: (.+)$', skill(tool), re.M))
    call, readings = f'{d["controls"][0]["name"]}(value)', [r['name'] for r in d['readings']]
    return keys(t, 'SKILL.md', t.of(tool['name']), [
        ('name', t('The name of the tool in its address. The folder of the skill has the same name', '工具在网址里的名字，skill 的文件夹也用这个名字'), line['name']),
        ('description', t('What the tool does, and when an agent needs the skill', '工具做什么，智能体什么时候用这个 skill'), line['description']),
        (', '.join(d['card']), t('The tool card, word for word as in tool.json', '工具卡，和 tool.json 里的逐字相同'), line['what']),
        ('Hazards', t('The main hazards, as in tool.json', '主要危险，和 tool.json 里的相同'), line['Hazards']),
        (call, t('One function for each control: what it sets, its range, its off value and an example', '每个控制项一个函数：设定什么、范围、关闭值和一个例子'), line[call]),
        ('LIMIT_ACTIVE', t('What the tool does with a value outside the range, and when the robot stops sending commands', '数值超出范围时，以及机器人停止发送指令时，工具怎么做'), kept(d)[0]),
        (', '.join(readings), t('The readings, with their units', '读数和单位'), ', '.join(line[name] for name in readings)),
        ('Rules', t('What the agent does, also when the work is done or something fails', '智能体怎么做，包括工作完成后和出错时'), DONE)])


def arm_keys(t, r):
    """One arm of the library, as it stands in arms.json."""
    kinds = ', '.join(code(k) for k in armdata.KINDS)
    return keys(t, 'arms.json', f'{r["maker"]} {r["model"]}', [
        ('id', t('Name of the arm in addresses', '机械臂在网址里的名字'), r['id']),
        ('maker, maker_zh', t('Maker, and its Chinese name if it has one', '厂商，以及它的中文名'), f'{r["maker"]}, {dump(r["maker_zh"])}'),
        ('series, model, also', t('Series, model and other ways to write it', '系列、型号和其他写法'), f'{dump(r["series"])}, {r["model"]}, {dump(r["also"])}'),
        ('kind', t(f'One of {kinds}', f'类型，下面之一：{kinds}'), r['kind']),
        ('axes', t('Number of axes', '轴数'), dump(r['axes'])),
        ('payload_kg', t('Payload as the maker states it, for a load close to the flange', '厂商公布的负载，按重物靠近法兰计算'), dump(r['payload_kg'])),
        ('reach_mm', t('Reach as the maker states it. For a delta robot, the working diameter', '厂商公布的臂展。并联机器人是工作直径'), dump(r['reach_mm'])),
        ('mass_kg, repeat_mm', t('Mass of the arm, and repeatability as ±', '自重，以及重复精度（±）'), f'{dump(r["mass_kg"])}, {dump(r["repeat_mm"])}'),
        ('flange', t('The flange, as text or in both languages', '法兰，一段文字，或中英文各一段'), dump(r['flange'])),
        ('pcd_mm, holes, thread', t('Diameter of the hole circle, number of holes, thread', '孔分布圆直径、孔数、螺纹'), f'{dump(r["pcd_mm"])}, {dump(r["holes"])}, {dump(r["thread"])}'),
        ('supply_v, supply_a', t('Voltages at the wrist and the largest current', '末端的电压和最大电流'), f'{dump(r["supply_v"])}, {dump(r["supply_a"])}'),
        ('bus', t(f'Bus at the wrist. {code("DIO")} is digital I/O, {code("wires")} are free wires through the arm that you may use yourself', f'末端总线。{code("DIO")} 是数字量 I/O，{code("wires")} 是用户线，也就是机械臂内留给用户接线的导线'), dump(r['bus'])),
        ('payload_note, reach_note, mass_note, supply_note, bus_note', t('A condition the maker states for the figure', '厂商对这个数字的附注'), dump(r['reach_note'])),
        ('sold', t(f'{code("current")}, or {code("ended")} for an earlier model', f'{code("current")} 现行型号，{code("ended")} 旧型号'), r['sold']),
        ('basalt', t(f'{code("yes")} Basalt supports it, {code("plate")} an adapter plate goes first, {code("no")} not supported, {code("ask")} to be confirmed', f'{code("yes")} Basalt 支持，{code("plate")} 先装转接板，{code("no")} 不支持，{code("ask")} 待确认'), r['basalt']),
        ('source, source_flange, source_wrist', t('Documents the figures were copied from', '数据摘自哪些资料'), r['source']),
        ('flange_from', t(f'{code("maker")} the maker of the arm, {code("tool-maker")} the mounting documents of a tool manufacturer', f'法兰数据来自谁：{code("maker")} 机械臂厂商，{code("tool-maker")} 一家工具厂家的安装资料'), dump(r['flange_from']).strip('"'))])


def manual(t):
    driver, iron = BY_SLUG['screwdriver'], BY_SLUG['clothes-iron']
    arms = armdata.load()['arms']
    arm = next((r for r in arms if r['id'] == armdata.COMMON[0]), arms[0])
    framed = lambda drawing: f'<div class="leadcard">{drawing}</div>'
    warn = lambda en, zh: f'<p class="mn-warn">{WARN}<span>{t(en, zh)}</span></p>'
    para = lambda en, zh: f'<p class="mn-p">{t(en, zh)}</p>'
    link = lambda href, text: f'<a class="tlink" href="{href}">{text}</a>'
    to = lambda path, text: link(t.url(path), text)
    host = f'{t.p}/contact/?product=host-program#contact-form-title'
    of = lambda slug: link(t.tool(BY_SLUG[slug]), t.of(BY_SLUG[slug]['name']))
    acts_ = lambda *buttons: f'<div class="acts mn-go">{"".join(buttons)}</div>'
    mail = link(f'mailto:{MAIL}', MAIL)

    def acts(drawings, words, tag='ol', cls=''):
        """Drawings side by side with a few words under each. In a numbered list each one is a step with one action."""
        return f'<{tag} class="mn-acts{cls}">' + ''.join(f'<li>{framed(d)}<div><h3>{h}</h3><p>{p}</p></div></li>' for d, (h, p) in zip(drawings, words)) + f'</{tag}>'

    site = iron['spec']['site']
    low, high = site['press']
    counted = lambda key, n: f'<span data-catalog-count="{key}">{n:,}</span>'
    library, held, plated = counted('arms', len(arms)), counted('supported', sum(r['basalt'] == 'yes' for r in arms)), counted('plated', sum(r['basalt'] == 'plate' for r in arms))

    # ------------------------------------------------ use: id, title, lead, body
    use = [
        ('glance', t('Basalt at a glance', 'Basalt 一览'),
         t('Basalt is the tool base that stays on the arm. It brings power and data to the tool.', 'Basalt 是留在机械臂上的工具底座，为装上的工具接通电源和数据'),
         framed(glance(t))),
        ('order', t('Place an order', '怎样下单'), t.say('why_arm'),
         numbered([
             (t.say('step1'), t(f'Find your model in the {to("arms/", "library")} and select “Choose”. If it is not there, enter model, flange and payload by hand.', f'在{to("arms/", "机械臂库")}里找到你的型号，点“选择”。库里没有的，可以自己填写型号、法兰和负载')),
             (t.say('step2'), t('The page compares Basalt with your arm row by row: flange, supply, bus and payload. Select “Choose Basalt and go to the tools”.', '页面把 Basalt 和你的机械臂逐项对照：法兰、供电、总线和负载。点“选择 Basalt，去选工具”')),
             (t.say('step3'), t(f'Select “Add to cart” for each tool you need in the {to("", "shop")}. You can also order without tools.', f'在{to("", "商城")}里找到要用的工具，点“加入购物车”。不选工具也可以下单')),
             (t.say('step4'), t('Check the list, enter your email address, select “Place order” and press send in the email that opens.', '核对清单，填上邮箱，点“提交订单”，再在打开的邮件里点“发送”'))], 'mn-cols')
         + para(f'The order holds the arm, the bases, the tools with their quantities, and your email address. {t.say("no_pay")}', f'订单里有机械臂、底座、工具和数量，以及你的邮箱。{t.say("no_pay")}')
         + para(f'{t.say("o_note")} {to("policy/#labels", "What the labels mean")}', f'{t.say("o_note")}。{to("policy/#labels", "标签的含义")}')
         + acts_(button(t.say('pick_arm'), t.url('arms/')), button(t.say('shop_tools'), t.url(), 'line'))),
        ('differs', t('Which arms Basalt supports', 'Basalt 支持哪些机械臂'), t.say('supports'),
         table([t('Result', '结果'), t('The flange of the arm', '机械臂的法兰'), t('What you can do', '你可以做什么')], [
             [status(t, 'yes'), t(f'It has the {ISO} pattern.', f'有 {ISO} 的孔位'), t('Choose Basalt, then the tools.', '选择 Basalt，再选工具')],
             [status(t, 'plate'), t('It has another hole pattern, and an adapter plate goes between the flange and Basalt.', '孔位不同，法兰和 Basalt 之间要加一块转接板'), t('Choose Basalt, then the tools. The order adds one adapter plate for each Basalt. The plate is coming soon.', '选择 Basalt，再选工具。订单里每个 Basalt 自动配一块转接板。转接板即将推出')],
             [status(t, 'ask'), t('The library says “No data”, or you are not sure.', '机械臂库里写着“未查到”，或者你不确定'), t('Go on with the order. We confirm it with you in our reply.', '继续下单，我们在回复里和你确认')],
             [status(t, 'no'), t('It has another hole pattern.', '法兰的孔位不同'), t('Leave your email address, and we write to you when there is a base for it. Bases for other flanges are in development.', '留下邮箱，有底座时我们通知你。其他规格的底座在开发中')]], cls='mn-words', label=t('Basalt and the flange of the arm', 'Basalt 和机械臂法兰'))
         + para(f'The library holds {library} robot arms today, and Basalt supports {held} of them. Another {plated} need an adapter plate first.', f'机械臂库里现在有 {library} 款机械臂，Basalt 支持其中 {held} 款，另外 {plated} 款要先装转接板，再装 Basalt')
         + f'<h3>{t("When supply or bus differ", "供电或总线不一样时")}</h3>'
         + table([t('Item', '项目'), 'Basalt', t('If the wrist of the arm offers something else', '机械臂末端不一样时')], [
             [t('Supply', '供电'), t('24 V DC, up to 3 A to the tool', '24 V 直流，给工具最大 3 A'), t('No 24 V, another voltage, or less current than the tool draws: a 24 V cable from outside the arm goes to the side port of Basalt. Never connect this cable and the 24 V of the wrist at the same time.', '没有 24 V、是别的电压，或者电流小于工具需要的：从机械臂外部接一根 24 V 电缆到 Basalt 的侧面接口。这根电缆和末端的 24 V 绝不要同时接上')],
             [t('Bus', '总线'), t(f'CAN or {RS}', f'CAN 或 {RS}'), t(f'Neither of the two: a CAN or {RS} line from outside the arm goes to the side port of Basalt.', f'两种都没有：从机械臂外部另接一路 CAN 或 {RS} 到 Basalt 的侧面接口')],
             [t('Payload', '负载'), t('Adds to the load', '自身的质量计入负载'), t(f'Basalt, tool and workpiece count together. An adapter plate counts as well. {t.say("diagram")}', f'Basalt、工具和工件的质量要加在一起，有转接板的也要算上。{t.say("diagram")}')]], cls='mn-words', label=t('Supply, bus and payload', '供电、总线和负载'))
         + acts_(button(t.say('pick_arm'), t.url('arms/')), button(t('Discuss a solution', '咨询方案'), f'{t.p}/integration/', 'line'))),
        ('mount', t('Mount it on the arm', '装到机械臂上'), '',
         warn('Switch off the arm and any separate 24 V supply before you connect or disconnect a cable. Basalt runs on 24 V. Never connect another voltage, such as the 48 V at the wrist of some arms. Cover any open connector at the wrist. It can be live when the arm is on.', '接线或拔线之前，先关掉机械臂和外接的 24 V 电源。Basalt 用 24 V，绝不要接别的电压，例如有的机械臂末端的 48 V。末端空着的接头要盖好，机械臂通电时它可能带电')
         + para('If your arm is marked “Adapter plate first”, bolt the adapter plate to the flange before step 1. Basalt then bolts to the plate instead of the flange.', '机械臂标着“先装转接板”的，先把转接板装在法兰上，再做第 1 步，把 Basalt 装在转接板上')
         + acts([bolt(t), plug(t)], [
             (t('Bolt', '拧上螺钉'), t(f'Fix Basalt to the flange with four M6 screws on a 50 mm circle. The pattern is {ISO}.', f'用四颗 M6 螺钉把 Basalt 固定在法兰上，孔位在 50 mm 圆周上。标准是 {ISO}')),
             (t('Connect', '接线'), t(f'Connect 24 V and one bus, CAN&nbsp;or&nbsp;{RS}, through the flange or a side port.', f'接上 24 V 和一路总线（CAN 或 {RS}），经法兰或侧面接口走线'))], cls=' mn-acts--2')),
        ('change', t('Change a tool', '换工具'),
         t('There are no screws to turn and no cable to plug in.', '不用拧螺丝，也不用插线'),
         acts(moves(t), [
             (t('Press', '按下'), t('Line Basalt up with the tool and press them together.', '把 Basalt 对准工具<span class="nw">压紧</span>')),
             (t('Twist 40°', '旋转 40°'), t('The ramps pull the tool in and lock it.', '斜面把工具拉紧并<span class="nw">锁住</span>')),
             (t('Lift', '抬起'), t('The tool is now on the arm.', '工具已经装在<span class="nw">机械臂上</span>'))])
         + para('Ground connects first, power follows once the tool is seated.', '接地先接通，工具到位后再供电')
         + warn('Stop the tool before every change. Contacts that open under load burn. Before you take a tool off, read its “Main hazards” line. Some tools stay hot or sharp after they stop.', '每次换工具之前先让工具停下，带着电流分开的触点会烧蚀。取下工具前先看它的“主要危险”一行，有些工具停下后仍然烫或锋利')),
        ('lumi', t('Tools without electricity', '不用电的工具'), t.say('lumi_is'),
         f'<ol class="mn-chain"><li><b>{t.say("step1")}</b><span>{t("You have it", "你已经有的")}</span></li><li><b>Basalt</b><span>{t("Bolted to the flange", "用螺钉装在法兰上")}</span></li>'
         f'<li><b>Lumi</b><span>{t("Plugs into Basalt", "插在 Basalt 上")}</span>{status(t, "soon")}</li><li><b>{t("Tool", "工具")}</b><span>{t("Clamped in Lumi", "夹在 Lumi 上")}</span></li></ol>'
         + numbered([
             (t('Clamp', '夹住'), t('Clamp the tool in Lumi at its grip.', '把工具的夹持位置夹在 Lumi 上')),
             (t('Attach', '装上'), t('Plug Lumi into Basalt.', '把 Lumi 插到 Basalt 上')),
             (t('Use', '使用'), t('A tool without electricity has no controls and no readings. The robot reads its shape, its grip and its working part from the description file.', '不用电的工具没有控制项和读数。机器人从描述文件里读到它的外形、夹持位置和工作部位'))], 'mn-cols mn-cols--3')
         + para('When the first tool of this kind goes into the cart, one Lumi goes in with it. Further tools share it. Raise the number if each tool is to have its own.', '第一把不用电的工具加入购物车时，会同时加入 1 个 Lumi，后面的工具共用它。想让每把工具各有一个，就把数量调大')),
        ('read', t('After an electric tool is on', '用电的工具装上之后'),
         t(f'The host program runs on the robot’s side and uses ToolIF. {link(host, "Ask us about it.")}', f'主机程序运行在机器人一侧，使用 ToolIF，<span class="nw">{link(host, "可以向我们咨询")}</span>'),
         numbered([(t('Attach', '连接'), t('Power and bus connect.', '电源和总线接通')), (t('Describe', '描述'), t('The tool sends its description.', '工具发出自己的描述')),
                   (t('Build', '生成'), t('The host program builds controls and readings from the&nbsp;description.', '主机程序按描述<span class="nw">生成控制项和读数</span>')), (t('Run', '运行'), t('The host program sends commands and receives readings.', '主机程序发送指令<span class="nw">并接收读数</span>'))], 'mn-cols')
         + f'<p class="mn-p">{link(t.p + "/toolif/", t("How ToolIF works", "ToolIF 工作原理"))}</p>'),
        ('limits', t('Stay inside the limits', '在限值之内使用'),
         t('The limits of an electric tool are in its description. These are the limits of the clothes iron.', '用电的工具把限值写在描述里，下面是熨斗的数值'),
         acts(limits(t), [
             (t('Press force', '下压力'), t(f'{low}–{high} N: the arm must press with at least {low} N and never with more than {high} N.', f'{low}–{high} N：机械臂至少要压到 {low} N，不能超过 {high} N')),
             (t('Speed', '速度'), t(f'At most {kg(site["speed"])} m/s along the work.', f'沿工件移动，最快 {kg(site["speed"])} m/s')),
             (t('Time on one spot', '单点停留'), t(f'At most {kg(site["dwell"])} s in one place.', f'在一个位置最多停 {kg(site["dwell"])} s'))], 'ul', ' mn-acts--plain')
         + warn('Some tools stay dangerous after their controls are off. The page of each tool lists this under “Main hazards”.', '有些工具关掉以后仍然危险，每把工具的页面在“主要危险”一行里写明')
         + f'<p class="mn-p">{t.say("risk")}</p>')]

    # ------------------------------------------------ make
    levels = [f'{t.say(f"l{n}")}<small>{t.say("level", n=n)}</small>' for n in (0, 1, 2)]
    on_basalt = t('On Basalt, with a tool module inside', '装在 Basalt 上，里面有工具模块')
    guide = f'{to("design/", t.say("guide"))}{t(", then ", "，然后")}{to("publish/files/", t("send your design", "发送设计"))}'
    make = [
        ('level', t('The three levels', '工具的三个等级'), t('The level says whether a tool uses electricity, and what the robot can do with it. An electric tool has a tool module inside. This is a round part from Xilume that connects the tool to Basalt and stores its description.', '等级说明一把工具用不用电，以及机器人能对它做什么。用电的工具里有一个工具模块：这是熙联迈的圆形零件，把工具接到 Basalt 上，并存有这把工具的描述'),
         table([t('Level', '等级'), *levels], [
             [t('Where it goes', '装在哪里'), t('In Lumi, which plugs into Basalt', '夹在 Lumi 上，Lumi 插在 Basalt 上'), on_basalt, on_basalt],
             [t('What the robot reads', '机器人读到'), t('Shape, grip and working part', '外形、夹持位置和工作部位'), t('Description and readings', '描述和读数'), t('Description, controls and readings', '描述、控制项和读数')],
             [t('Takes commands', '接受指令'), t('No', '否'), t('No', '否'), t('Yes', '是')],
             [t('Examples', '例子'), f'{of("kitchen-turner")}{t(", ", "、")}{of("brush")}', f'{of("camera")}{t(", ", "、")}{of("barcode-scanner")}', f'{of("screwdriver")}{t(", ", "、")}{of("clothes-iron")}'],
             [t('How to list one', '怎样上架'), to('publish/scan/', t('Film it on a sheet of A4', '放在 A4 纸上拍一圈')), guide, guide]], cls='mn-levels', label=t('The three levels', '工具的三个等级'))),
        ('stack', t('What an electric tool is made of', '用电的工具由什么组成'), '', framed(stack(t))),
        ('module', t.say('module'),
         t(f'Every electric tool holds one. All modules run the same firmware, so you write no code. Interface, size limits and a complete example are in the {to("design/#interface", "design guide")}.',
           f'每把用电的工具里都有一个。所有模块用同一套固件，不需要你写程序。接口、尺寸限制和一个完整的例子都在{to("design/#interface", "设计教程")}里'),
         f'<div class="mn-duo">{framed(module_figure(t))}<div><h3>{t("What Basalt gives the tool", "Basalt 给工具什么")}</h3>{spec(mount_rows(t))}<p class="mn-p">{status(t, "soon")}</p></div></div>'),
        ('publish', t('List your tool', '把你的工具上架'), t.say('terms'),
         table([t('Your tool', '你的工具'), t('What you do', '你要做的'), t('What reaches us', '我们收到的'), t('Start here', '从这里开始')], [
             [t('Without electricity', '不用电'), t('Put it on a sheet of A4 and film once around it with a phone. The page makes the model, and you mark the grip and the working part on it.', '放在 A4 纸上，用手机绕着拍一圈。网页生成模型，你在模型上点出夹持位置和工作部位'),
              t('An email from you with what you entered and the model file, your own 3D file or a link to the video', '你的邮件：填好的内容，以及模型文件、自己的 3D 文件或视频链接'), to('publish/scan/', t('Film your tool', '去拍一圈'))],
             [t('Electric', '用电'), t('Follow the design guide to convert or design it.', '按设计教程改装或设计'),
              t('An email from you with what you entered and the 3D file, by link or attached', '你的邮件：填好的内容，以及 3D 文件，放在链接里或附在邮件里'), f'{to("design/", t.say("guide"))}<br>{to("publish/files/", t.say("send_design"))}'],
             [t('Made in quantity', '批量生产'), t('Write to us: product page or model, quantity, supply and power, and whether the housing can be changed. We design the interface for your tool.', '写信告诉我们：产品页面或型号、数量、供电和功率、外壳能不能改。我们为你的工具设计接口'),
              t(f'An email to {mail}', f'发到 {mail} 的邮件'), to('suppliers/', t.say('makers'))]], cls='mn-words mn-ways', label=t('Three ways to list a tool', '三种上架方式'))
         + f'<div class="mn-two"><div><h3>{t("Your video and your files", "你的视频和文件")}</h3><p class="mn-p">'
         + t('A video or a 3D file that you open on these pages is processed in this browser and is not uploaded. The form carries what you entered and the figures measured from it, not the file and not its name.', '在这些页面打开的视频和 3D 文件只在这个浏览器里处理，不会上传。表单里有你填的内容和量出的数字，没有文件，也没有文件名')
         + f'</p></div><div><h3>{t("What happens next", "接下来")}</h3><p class="mn-p">'
         + t('We check your entries and reply within one working day. We send you the product page to look at. After you confirm, the tool is listed.', '我们核对你填的内容，一个工作日内回复，再把商品页发给你看。你确认后，工具上架')
         + '</p></div></div>'
         + para(f'For an electric tool, Xilume writes the ToolIF description with you, and the first description costs nothing. {link("/toolif/describe/toolif-tool-form.pdf", "Blank form (PDF)")}', f'用电的工具，ToolIF 描述由熙联迈和你一起写，第一份描述不收费。{link("/toolif/describe/toolif-tool-form.pdf", "空白表格（PDF，英文）")}'))]

    # ------------------------------------------------ data
    own = f'/toolplace/{driver["slug"]}/'
    files = [('/toolplace/catalog.json', t('Catalogue', '商城目录'), t('Every tool of the shop', '商城里的全部工具'), 'JSON'),
             (own + 'tool.json', t('One tool', '单个工具'), t('Description of a tool, here the screwdriver', '一把工具的描述，这里是电动螺丝刀'), 'JSON'),
             (own + 'SKILL.md', t('Skill for AI agents (SKILL.md)', '给智能体用的 skill（SKILL.md）'), t('What an AI agent reads and which functions it calls, here for the screwdriver', '智能体要读的说明和可以调用的函数，这里是电动螺丝刀'), 'Markdown'),
             (own + 'shape.ply', t('Shape', '外形'), t('The shape of a tool as points, here the screwdriver', '用点表示的工具外形，这里是电动螺丝刀'), 'PLY'),
             ('/toolplace/arms/arms.json', t('Robot arms', '机械臂'), t('The whole library, with notes and sources', '整个机械臂库，带附注和来源'), 'JSON'),
             ('/toolplace/arms/arms.csv', t('Robot arms, table', '机械臂表格'), t('The same rows for a spreadsheet', '同样的数据，可用表格软件打开'), 'CSV')]
    data = [
        ('data', t('The data files', '数据文件'),
         t('Anybody can read these files, and a program can too. Their addresses stay the same.', '这些文件谁都可以读取，程序也可以。地址保持不变'),
         file_rows(t, files)
         + para(f'The content can change: check {code("revision")} and {code("changed")}, or {code("checked")} for the arms. Within a format number, keys are only added. A change that removes a key gets a new number.', f'内容可能更新：看 {code("revision")} 和 {code("changed")}，机械臂看 {code("checked")}。同一个格式编号内只增加字段，删除字段时换新编号')),
        ('catalog', t('The catalogue: catalog.json', '商城目录：catalog.json'),
         t(f'{code("null")} means that the tool has no value for this key. For a planned tool, {code("mass_kg")}, {code("size_mm")} and {code("by")} are {code("null")}.', f'{code("null")} 表示这把工具没有这一项的值。规划中的工具，{code("mass_kg")}、{code("size_mm")} 和 {code("by")} 都是 {code("null")}'),
         catalogue_keys(t, driver)),
        ('tool', t('One tool: tool.json', '单个工具：tool.json'),
         t(f'A tool with data has this file. The catalogue gives its address under {code("listing")}. Every number starts at the centre of the mount face, and Z points away from the arm. Lengths are in metres, mass in kilograms.', f'有数据的工具才有这个文件，地址在目录的 {code("listing")} 里。所有数字从安装面中心算起，Z 轴背离机械臂。长度以米为单位，质量以千克为单位'),
         framed(sizes(t, driver)) + tool_keys(t, driver)
         + para(f'A tool by another provider uses {code("toolplace-listing/2")}. It keeps these keys and adds {code("no")}, {code("does")}, {code("category")}, {code("licence")}, {code("design")} and {code("model")}. Its numbers start at another point, which {code("frame")} names: for a tool without electricity it is the middle of the sheet of A4, and {code("description.grip")} says where Lumi holds the tool.',
                f'别人提供的工具用 {code("toolplace-listing/2")}：保留这些字段，另有 {code("no")}、{code("does")}、{code("category")}、{code("licence")}、{code("design")} 和 {code("model")}。它的数字从另一个点算起，写在 {code("frame")} 里：不用电的工具从 A4 纸的中间算起，并用 {code("description.grip")} 写明夹持位置')),
        ('skill', t('A skill for AI agents: SKILL.md', '给智能体用的 skill：SKILL.md'),
         t(f'Each electric tool by Xilume has this file, in the open format for agent skills. To an AI agent it is a skill: instructions to read and functions to call. The catalogue gives its address under {code("skill")}.', f'熙联迈每把用电的工具都有这个文件，采用智能体 skill 的开放格式。对智能体来说，它就是一个 skill：一份说明，加上可以调用的函数。它的地址写在目录的 {code("skill")} 里')
         + '<br>' + t('Open a file: ', '打开文件：') + ' · '.join(f'<a class="tlink nw" href="{x["skill"]}">{t.of(x["name"])}</a>' for x in sorted((x for x in TOOLS if x['skill']), key=lambda x: ORDER.index(x['slug']))),
         skill_keys(t, driver)
         + para(f'Save it in the skills folder of your agent, in a folder with the name of the tool: {code(driver["slug"] + "/SKILL.md")}. On the robot’s side, the host program turns each control into one of these functions. {link(host, "Ask us about the host program")}.', f'把它存到智能体的 skills 文件夹里，放进和工具同名的文件夹：{code(driver["slug"] + "/SKILL.md")}。在机器人一侧，主机程序把每个控制项变成这样一个函数。{link(host, "向我们咨询主机程序")}')),
        ('shape', t('The shape: shape.ply', '外形：shape.ply'),
         t(f'A binary PLY file, little-endian, in metres. The file of the screwdriver holds {driver["points"]:,} points, and each point has seven values.', f'二进制 PLY 文件，小端序，以米为单位。电动螺丝刀的文件里有 {driver["points"]:,} 个点，每个点有七个值'),
         keys(t, 'shape.ply', t('Type', '类型'), [
             ('x, y, z', t('Position, from the same origin as in tool.json', '位置，原点和 tool.json 相同'), 'float'),
             ('nx, ny, nz', t('Direction of the surface at this point', '这一点上表面的朝向'), 'float'),
             ('working_part', t('1 on the working part, otherwise 0', '在工作部位上是 1，其他地方是 0'), 'uchar')])),
        ('arms', t('Robot arms: arms.json and arms.csv', '机械臂：arms.json 和 arms.csv'),
         t(f'The format is {code("toolplace-arms/2")}. {code("checked")} at the top is the month of the last check, and {code("arms")} holds one entry for each arm. {code("null")} means that we found no public figure, and {code("[]")} means that the arm has none.', f'格式是 {code("toolplace-arms/2")}。文件开头的 {code("checked")} 是最近一次核对的月份，{code("arms")} 里每款机械臂一项。{code("null")} 表示没有查到公开数据，{code("[]")} 表示机械臂没有这一项'),
         arm_keys(t, arm)
         + para(f'{code("arms.csv")} has the same columns, in UTF-8 with the names in the first line. Names in {code("also")} are separated by semicolons. An empty cell means that we found no public figure, {code("none")} means that the arm has none, and several values are separated by {code("/")}. Texts are in English.', f'{code("arms.csv")} 的列相同。文件是 <span class="nw">UTF-8</span>，第一行是列名，{code("also")} 里的几个名字用分号隔开。空格子表示没有查到公开数据，{code("none")} 表示没有，几个值之间用 {code("/")} 隔开，文字只有英文')
         + f'<p class="mn-p">{t.say("sources")}</p>')]

    groups = [(t('Use', '使用'), use), (t('Build and list', '做工具和上架'), make), (t('Data', '数据'), data)]
    toc = f'<nav class="mn-toc" aria-label="{t.say("menu_label")}" data-menu>' + ''.join(f'<p>{name}</p><ul>' + ''.join(f'<li><a href="#{p[0]}">{p[1]}</a></li>' for p in parts) + '</ul>' for name, parts in groups) + '</nav>'
    part = lambda key, name, lead, body: section(key, name, (f'<p class="mn-lead">{lead}</p>' if lead else '') + body, cls='mn-part')
    text = ''.join(f'<p class="mn-group" aria-hidden="true">{name}</p>' + pane(''.join(part(*p) for p in parts)) for name, parts in groups)
    title = t.say('manual')
    body = wrap(head(t, title, t('How to order, how to mount Basalt and change tools, and how to list a tool of your own.', '怎样下单，怎样安装 Basalt 和换工具，以及你自己的工具怎样上架'), above=crumbs(t, [(title, '')]))
                + f'<div class="mn">{toc}<div class="mn-text">{text}</div></div>' + closing(t))
    page(t, 'manual/', t('Manual: order, mount, change tools, data files', '使用手册：下单、安装、换工具和数据文件'),
         t('How to order on ToolPlace, bolt Basalt to the arm flange, change a tool in three moves, use Lumi, list your own tool and read the data files.',
           '怎样在 ToolPlace 下单，把 Basalt 装到机械臂法兰上，三个动作换末端工具，用 Lumi 夹住不用电的工具，把自己的工具上架，以及读取数据文件'),
         joined(body), current='manual', styles=('leadfig', 'manual'), share='manual', trail=[(title, SITE + t.url('manual/'))])
