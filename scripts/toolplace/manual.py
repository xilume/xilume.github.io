"""/toolplace/manual/: large drawings with thin leaders and few words, like a printed manual.

The drawings are flat views of the same 3D parts as everywhere on the site. PICS keeps the camera of each picture, so a label points
at a part by its place in millimetres and stays on it when the layout changes. A drawing can have two layouts: one for a wide page
and one for a phone."""
from html import escape
from math import acos, atan2, cos, degrees, radians, sin
import json
import re

from .core import ARMS, BY, NB, SITE, arm_line, kg, kv, need, page, size, steps
from .data import listing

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


# ---------------------------------------------------------------- pieces that the briefs page uses too
TAGS = '(?:<[^>]+>)*'


def joined(html):
    """Where a line must not break: between a number and its unit, after an article or a short first word, and in Chinese at the thin space
    beside a Latin word."""
    html = re.sub(r'(?<![<\w])(a|an|A|An|The|It|If|We|To|Do|No) (?=[a-z0-9])', r'\1&nbsp;', html)
    html = re.sub(r'(?<=\d) (?=(?:V|A|W|N|mm|m/s|s|kg|bytes|days)\b)', '&nbsp;', html)
    html = re.sub(f'(?<=[\u4e00-\u9fff])({TAGS}) (?={TAGS}[A-Za-z0-9Ø])', r'\1&nbsp;', html)
    return re.sub(f'(?<=[A-Za-z0-9°%])({TAGS}) (?={TAGS}[\u4e00-\u9fff])', r'\1&nbsp;', html)


def said(text):
    """Two or three sentences of a paragraph, each in a span: where there is room each one starts a line of its own (.s in the style sheets)."""
    parts = re.split(r'(?<=[\w)>]\.) (?=[A-Z<])|(?<=。)(?=.)', text)
    return text if len(parts) == 1 else ('' if '。' in text else ' ').join(f'<span class="s">{part}</span>' for part in parts)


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
                      Tag(t('Mount face', '安装面'), '', (0, 23.5, 0, 8.5), ('r', 374, 146), ('b', 222, 110), slim_at=(0, -9, 0, 26))],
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
        Tag(t('Robot arm', '机械臂'), t('Basalt is bolted to its flange.', 'Basalt 装在<wbr>它的法兰上'), (0, 0, 184, 0, -33), ('b', 278, 158), side, slim_at=(0, 0, 174, 0, 33)),
        Tag('Basalt', t('Stays on the arm.', '一直留在<wbr>机械臂上'), (0, 0, 109, 0, -27), ('b', 278, 122), side, slim_at=(0, 0, 112, 0, 28)),
        Tag(t('Tool module', '工具模块'), t('Fitted in the tool.<br>It stores the&nbsp;description.', '装在工具里，存着它的描述'), (0, 0, 45.5, 0, -22), ('b', 278, 210), side, slim_at=(0, 0, 57, 0, 23)),
        Tag(t('Your tool', '你的工具'), t('A motor, a heater, a light, or&nbsp;nothing&nbsp;electric.', '电机、加热、&#8288;灯，也可以不带电'), (0, 0, -52, 0, -17), ('b', 278, 240), side, slim_at=(0, 0, -30, 0, 17))],
        Sheet(350, 592, Put('chain', 0.284, 6, -4)))


def sizes(t, tool):
    """The numbers a tool needs, on a tool from the catalogue."""
    s, long, wide_mm = tool['spec'], size(tool)[2], size(tool)[0]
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


def file_row(t, number, address, name, what, kind):
    """One file: a link that opens it, and a button that copies its full address. Line ends stand between the parts: joined() turns a space beside
    Chinese into a fixed one, and a fixed space would be a part of the row's grid."""
    return (f'<li><a class="rowlink" id="file-{number}" href="{address}"><b>{name}</b>\n<span>{what}</span>\n<small>{kind}</small></a>'
            f'<button type="button" class="copybtn" data-copy="{SITE}{address}" aria-describedby="file-{number}">{t("Copy link", "复制链接")}</button></li>')


def key_table(t, tool):
    """What stands in tool.json, with the values of one tool. They are read from the same place as the file itself."""
    d = listing(tool)
    s, part = d['description'], d['description']['working_part']
    control = s['controls'][0]
    dump = lambda value: json.dumps(value, ensure_ascii=False)
    rows = [
        ('format', t('Name and number of the format', '格式的名称和编号'), d['format']),
        ('card', t('Six lines of text', '六行文字'), ', '.join(s['card'])),
        ('level', t('0, 1 or 2', '等级：0、1 或 2'), s['level']),
        ('mass_kg', t('Mass', '质量'), dump(s['mass_kg'])),
        ('centre_of_mass_m', t('Centre of mass: x, y, z', '质心：x、y、z'), dump(s['centre_of_mass_m'])),
        ('bounds_m', t('Two corners of the box round the tool', '包围盒的两个角'), dump(s['bounds_m'])),
        ('working_part', t('Name, kind, position, size and limits', '工作部位：名称、类型、位置、尺寸、限值'), f'{part["name"]}, {part["kind"]}, {dump(part["at_m"])}, {dump(part["press_n"])}'),
        ('controls', t('Name, type, range and off value', '控制项：名称、类型、范围、关闭值'), f'{control["name"]}, {control["type"]}, {control["min"]}–{control["max"]} {control["unit"]}, {control["off"]}'),
        ('readings', t('Name, type and unit', '读数：名称、类型、单位'), ', '.join(r['name'] for r in s['readings'])),
        ('hazards, hazards_after_off', t('What is dangerous, also after switching off', '危险，以及关掉之后<wbr>还剩哪些'), escape(t.of(d['hazards']))),
        ('frame', t('Origin, Z axis and units', '坐标系：原点、Z 轴、单位'), d['frame']['units']),
        ('revision, changed', t('Version of the listing and its date', '版次与更新日期'), f'{d["revision"]}, {d["changed"]}')]
    body = ''.join(f'<tr><th scope="row"><code>{key.replace(", ", "</code>, <code>")}</code></th><td>{what}</td><td><code>{value}</code></td></tr>' for key, what, value in rows)
    return f'<table class="mn-keys"><thead><tr><th scope="col">{t("Key", "字段")}</th><th scope="col">{t("Meaning", "含义")}</th><th scope="col">{t.of(tool["name"])}</th></tr></thead><tbody>{body}</tbody></table>'


def manual(t):
    driver = BY['driver']
    framed = lambda drawing: f'<div class="leadcard">{drawing}</div>'
    warn = lambda en, zh: f'<p class="mn-warn">{WARN}<span>{said(t(en, zh))}</span></p>'
    note = lambda en, zh: f'<p class="mn-foot">{said(t(en, zh))}</p>'
    under = lambda links: f'<p class="under">{links}</p>'

    def acts(drawings, words, tag='ol', cls=''):
        """Drawings side by side with a few words under each. In a numbered list each one is a step with one action."""
        return f'<{tag} class="mn-acts{cls}">' + ''.join(f'<li>{framed(d)}<div><h3>{h}</h3><p>{p}</p></div></li>' for d, (h, p) in zip(drawings, words)) + f'</{tag}>'

    site = BY['iron']['spec']['site']
    low, high = site['press']
    flange, sender = t.url('arms/') + '#flange', t.url('publish/')
    iso = f'<a href="{flange}">ISO&nbsp;9409{NB}1{NB}50{NB}4{NB}M6</a>'
    small = lambda en, zh: f'<small>{t(en, zh)}</small>'
    brief = lambda slug, name: f'<a href="{t.url("briefs/")}#{slug}">{name}</a>'

    # ------------------------------------------------ use: id, title, lead, body
    use = [
        ('glance', t('Basalt at a glance', 'Basalt 一览'),
         t('Basalt is the tool base on the arm. It brings power and data to the tool.', 'Basalt 是装在机械臂上的工具底座，为装上的工具接通电源和数据'),
         framed(glance(t))),
        ('mount', t('Mount it on the arm', '装到机械臂上'), '',
         warn('Switch the arm off before you connect the cable.', '接线前先关掉机械臂电源')
         + acts([bolt(t), plug(t)], [
             (t('Bolt', '拧上螺钉'), said(t(f'Fix Basalt to the flange with four M6 screws on a 50 mm circle. The pattern is {iso}.', f'用四颗 M6 螺钉把 Basalt 固定在法兰上，孔位在 50 mm 圆周上。标准是 {iso}'))),
             (t('Connect', '接线'), t(f'Connect 24 V and one bus, CAN&nbsp;or&nbsp;{RS}, through the flange or a side port.', f'接上 24 V 和一路总线（CAN 或 {RS}），经法兰或侧面接口走线'))], cls=' mn-acts--2')
         + under(arm_line(t))),
        ('differs', t('When the arm differs', '接口不一样怎么办'),
         t(f'Basalt needs an {iso} flange, 24 V DC and&nbsp;CAN&nbsp;or&nbsp;{RS}. If your arm has another hole pattern, another voltage or another&nbsp;bus, send its model with your request and we check it with you.',
           f'Basalt 需要 {iso} 法兰、24 V 直流供电，以及 CAN 或 {RS} 总线。如果你的机械臂孔位、电压或总线不同，提交需求时写上型号，我们和你一起核对'),
         under(arm_line(t) + f'<a class="line-link" href="{t.p}/integration/#start">{t.say("discuss")}</a>')),
        ('change', t('Change a tool', '换工具'),
         t('There are no screws to turn and no cable to plug in.', '不用拧螺丝，也不用插线'),
         acts(moves(t), [
             (t('Press', '按下'), t('Basalt and the tool are pressed together, face to face.', 'Basalt 和工具<wbr>面对面压紧')),
             (t('Twist 40°', '旋转 40°'), t('The ramps pull the tool in and lock it.', '斜面把工具拉紧并锁住')),
             (t('Lift', '抬起'), t('The tool is now on the arm.', '工具已经装在机械臂上'))])
         + note('Ground connects first, power follows once the tool is seated.', '接地先接通，工具到位后再供电')
         + warn('Before you take a tool off, read its Main hazards line. Some tools stay hot or sharp.', '取下工具前先看它的“主要危险”&#8288;一行，有些工具仍然烫或锋利')),
        ('read', t('After the tool is on', '装上之后'),
         t(f'The host is the program on the robot&#8217;s side that speaks ToolIF. <a href="{t.p}/contact/">Ask us about it.</a>', f'主机是机器人一侧支持 ToolIF 的程序，<a href="{t.p}/contact/">可以向我们咨询</a>'),
         steps([(t('Attach', '连接'), t('Power and bus connect.', '电源和总线接通')), (t('Describe', '描述'), t('The tool sends its description.', '工具发出自己的描述')),
                (t('Build', '生成'), t('The host builds controls and readings from the description.', '主机按描述<wbr>生成控制项和读数')), (t('Run', '运行'), t('The host sends commands and receives readings.', '主机发送指令并接收读数'))])
         + under(f'<a class="line-link" href="{t.p}/toolif/">{t.say("how")}</a>')),
        ('limits', t('Stay inside the limits', '在限值之内使用'),
         t('Each tool&#8217;s limits are in its description. These are the clothes iron&#8217;s.', '每把工具的限值写在描述里，下面是熨斗的数值'),
         acts(limits(t), [
             (t('Press force', '下压力'), t(f'Press with {low}–{high} N. The arm must reach {low} N and must not go above {high} N.', f'{low}–{high} N：机械臂至少要压到 {low} N，不能超过 {high} N')),
             (t('Speed', '速度'), t(f'At most {kg(site["speed"])} m/s along the work.', f'沿工件移动，最快 {kg(site["speed"])} m/s')),
             (t('Time on one spot', '单点停留'), t(f'At most {kg(site["dwell"])} s in one place.', f'在一个位置最多停 {kg(site["dwell"])} s'))], 'ul', ' mn-acts--plain')
         + warn('Some tools stay dangerous after their controls are off. Each tool&#8217;s page lists this under Main hazards.', '有些工具关掉以后仍然危险，每把工具的页面在“主要危险”&#8288;一行里写明')
         + f'<p class="mn-foot">{said(t.say("risk"))}</p>')]

    # ------------------------------------------------ make
    guide = {'what': t('What it is, in a few words.', '几个词说清它是什么'), 'does': t('What changes when it works.', '用它会带来什么变化'), 'use': t('The steps, one short sentence each.', '一步一句，写短句'),
             'avoid': t('What would hurt someone or break something.', '会伤人或弄坏东西的做法'), 'done': t('What the robot should see at the end.', '做完时应该看到什么'), 'fail': t('One likely problem and what to do.', '最可能的一个问题和处理办法')}
    lines = ''.join(f'<div><dt>{k}</dt><dd class="mn-card6__why">{why}</dd><dd lang="en">{said(escape(driver["spec"]["card"][k]))}</dd></div>' for k, why in guide.items())
    files = [('/toolplace/catalog.json', t('Catalogue', '目录'), t('Every tool and open brief.', '全部工具和公开征集'), 'JSON'),
             (f'/toolplace/{driver["slug"]}/tool.json', t('One tool', '单个工具'), t('The description, here the screwdriver&#8217;s.', '工具的描述，这里是电动螺丝刀'), 'JSON'),
             (f'/toolplace/{driver["slug"]}/shape.ply', t('Shape', '外形'), t('The shape of the tool, as points.', '以点表示的工具外形'), 'PLY')]
    if ARMS:
        files += [('/toolplace/arms/arms.json', t('Robot arms', '机械臂'), t('The arm table with sources.', '带来源的机械臂对照表'), 'JSON'), ('/toolplace/arms/arms.csv', t('Robot arms', '机械臂'), t('The same table for a spreadsheet.', '同一张表，可用表格软件打开'), 'CSV')]
    make = [
        ('stack', t('What a tool is made of', '工具的组成'), '', framed(stack(t))),
        ('module', t('The tool module', '工具模块'),
         t('Each tool carries one. All modules run the same firmware, so you do not write any.', '每把工具装一个，所有模块用同一套固件，不需要你写程序'),
         f'<div class="mn-duo">{framed(module_figure(t))}<div><h3>{t("What the mount gives you", "底座能提供什么")}</h3>{kv(mount_rows(t))}{note("The tool module is coming next.", "工具模块即将推出")}</div></div>'),
        ('level', t('Choose a level', '选择等级'), t('There are three levels, by what the tool does on the bus.', '按工具在总线上做什么，分为三个等级'),
         kv([(t('0, passive', '0，无源'), t('Identification only. No controls.', '只有身份，没有控制项') + small(f'For example the {brief("kitchen-turner", "kitchen turner")} and the {brief("brush", "brush")}.', f'例如{brief("kitchen-turner", "锅铲")}和{brief("brush", "刷子")}')),
             (t('1, sensing', '1，可读数'), t('Reports readings.', '上报读数')),
             (t('2, actuating', '2，可控制'), t('Accepts commands.', '接受指令') + small(f'For example the <a href="{t.url()}#tools">five tools</a> from Xilume.', f'例如熙联迈的<a href="{t.url()}#tools">五把工具</a>'))], 'mn-levels')),
        ('measure', t('Measure the tool', '测量工具'),
         t('Every number starts at the centre of the mount&nbsp;face. Z&nbsp;points out of the mount, away from the arm.', '所有数字从安装面中心算起，Z 轴从安装面指向工具前端'),
         framed(sizes(t, driver)) + note(f'Drop your file on the <a href="{sender}">Publish page</a> and the size of your part is measured for you. The tool module is not in your file, so its height comes on top.', f'在<a href="{sender}">发布页</a>拖入文件，就能量出你这部分的尺寸。文件里没有工具模块，它的高度要另外加上')),
        ('card', t('Write the card', '写工具卡'),
         t('The card has six lines and at most 512 bytes. Write it in plain&nbsp;English, because the card is read by robots everywhere.', '工具卡一共六行，最多 512 字节。用简单的英文写，因为每台机器人都要读'),
         f'<dl class="mn-card6">{lines}</dl>'),
        ('data', t('The data files', '数据文件'),
         t('Every tool on ToolPlace has a tool.json and a shape.ply at a fixed address. Lengths are in metres from the mount face, mass in kilograms.', 'ToolPlace 上每把工具<wbr>都有固定地址的 tool.json 和 shape.ply。长度以米为单位，从安装面算起，质量以千克为单位'),
         f'<ul class="mn-files">{"".join(file_row(t, i, *f) for i, f in enumerate(files, 1))}</ul><h3>{t("What is in tool.json", "tool.json 里有什么")}</h3>{key_table(t, driver)}'
         + note('Keys are only added within a format number. A change that removes a key gets a new number.', '同一格式编号内只增加字段，删除字段时换新编号')
         + note('The address stays the same. The content&nbsp;can&nbsp;change: check <code>revision</code> and <code>changed</code> in the file.', '地址保持不变，内容可能更新，请查看文件里的 <code>revision</code> 和 <code>changed</code>')),
        ('publish', t('Publish it', '发布'),
         t('A link, a licence and an email are enough to start. Xilume writes the ToolIF description with you, and the first description costs nothing.', '一个链接、一份许可、一个邮箱就能开始。ToolIF 描述由熙联迈和你一起写，第一份描述不收费'),
         f'<div class="actions"><a class="btn btn--ink" href="{sender}">{t.say("publish")}</a><a class="line-link" href="/toolif/describe/toolif-tool-form.pdf">{t("Download blank form (PDF)", "下载空白表格（PDF，英文）")}</a></div>')]

    links = lambda parts: '<ul>' + ''.join(f'<li><a href="#{p[0]}">{p[1]}</a></li>' for p in parts) + '</ul>'
    contents = f'<p>{t("Use", "使用")}</p>{links(use)}<p>{t("Make", "制作")}</p>{links(make)}'
    part = lambda i, name, lead, body, fold='': f'''
            <section class="mn-part" id="{i}"{fold} aria-labelledby="{i}-t"><h2 id="{i}-t">{name}</h2>{f'<p class="mn-lead">{said(lead)}</p>' if lead else ''}{body}</section>'''
    # on a small screen manual.js folds the second half and shows the heading above it
    text = ''.join(part(*p) for p in use) + f'''
            <h2 class="mn-group" hidden>{t('Make a tool', '制作工具')}</h2>''' + ''.join(part(*p, ' data-fold') for p in make)
    title, label = t('Manual', '使用手册'), t('Manual contents', '手册目录')
    # the picture is hidden on a phone; lazy, so a phone does not load it
    body = f'''
    <section class="ptop mn-top" aria-labelledby="top-title">
      <div class="wrap">
        <div>
          <h1 id="top-title" class="t-display">{title}</h1>
          <p>{t('Mount Basalt on the arm, change the end effector in three moves, and prepare a tool of your own.', '把 Basalt 装到机械臂上，用三个动作换末端工具&#8288;（末端执行器），再准备你自己的工具')}</p>
        </div>
        <img class="mn-top__art" src="/images/toolplace/manual-cover-night.webp" width="1240" height="900" alt="" loading="lazy" decoding="async">
      </div>
    </section>

    <div class="sheet">
      <section class="band mn-band">
        <div class="wrap mn">
          <nav class="mn-toc" aria-label="{label}">{contents}</nav>
          <details class="mn-drop"><summary><b>{t('Contents', '目录')}</b><span data-here></span></summary><nav aria-label="{label}">{contents}</nav></details>
          <div class="mn-text">{text}
          </div>
        </div>
      </section>
    </div>''' + need(t)
    page(t, 'manual/', t('Manual: mount Basalt, change tools, make a tool | ToolPlace', '使用手册：安装、换工具、做工具 | ToolPlace'),
         t('How to bolt Basalt to the arm flange, change a tool in three moves, and prepare your own tool: module, level, measurements and the six-line card.',
           '怎么把 Basalt 装到机械臂法兰上、三个动作换末端工具，以及怎么准备你自己的工具：模块、等级、尺寸和六行工具卡'),
         joined(body), 'manual', ('/toolplace/toolplace.js', '/toolplace/manual.js'), ('leadfig', 'manual'), trail=[(title, SITE + t.url('manual/'))])
