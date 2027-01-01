"""The drawings of the design guide, and the labels on its pictures.

Drawings are SVG in millimetres (A, B) or in free units (C, D), made from figures that are public. Not drawn as a figure anywhere: the height
of the tool module, and any size of lugs, contacts and lock. The lugs and pads stand where stage/geo.mjs draws them; their exact
positions are in the interface drawing.

A label is one text in the page with two looks (toolplace/guide.css): where the page is wide it stands beside the picture with a hairline
to its point; on a narrow page the point carries a number and the texts follow the caption as one numbered line."""
from html import escape
from math import ceil, cos, radians, sin

COLUMN = 152          # width of a label beside a picture, px


def n(v):
    """A number for SVG: two decimals, no zeros at the end."""
    return f'{v:.2f}'.rstrip('0').rstrip('.') if '.' in f'{v:.2f}' else f'{v:g}'


class Ink:
    """Lines, texts and arrows of one drawing. u: how long a unit is on the page is up to the page; u is 1 px at about the size it is shown."""
    def __init__(self, x, y, w, h, u=0.42):
        self.box, self.u, self.out = (x, y, w, h), u, []

    def add(self, s):
        self.out.append(s)
        return self

    def path(self, cls, d):
        return self.add(f'<path class="{cls}" d="{d}"/>')

    def line(self, cls, x1, y1, x2, y2):
        return self.path(cls, f'M{n(x1)} {n(y1)}L{n(x2)} {n(y2)}')

    def poly(self, cls, points, close=True):
        return self.path(cls, 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in points) + ('Z' if close else ''))

    def rect(self, cls, x1, y1, x2, y2, r=0):
        return self.add(f'<rect class="{cls}" x="{n(x1)}" y="{n(y1)}" width="{n(x2 - x1)}" height="{n(y2 - y1)}"{f" rx=\"{n(r)}\"" if r else ""}/>')

    def circle(self, cls, x, y, r):
        return self.add(f'<circle class="{cls}" cx="{n(x)}" cy="{n(y)}" r="{n(r)}"/>')

    def text(self, x, y, s, cls='', anchor='middle', turn=0):
        """Text on its middle line. A white edge keeps lines away from it."""
        spin = f' transform="rotate({turn} {n(x)} {n(y)})"' if turn else ''
        return self.add(f'<text class="tx{" " + cls if cls else ""}" x="{n(x)}" y="{n(y)}" text-anchor="{anchor}" dy=".35em"{spin}>{s}</text>')

    def tip(self, x, y, turn, cls='tip', size=1.0):
        """An arrowhead whose point is at x, y. turn: 0 points right, 90 down."""
        a, k = radians(turn), self.u * size
        at = lambda p, q: (x + (p * cos(a) - q * sin(a)) * k, y + (p * sin(a) + q * cos(a)) * k)
        return self.poly(cls, [(x, y), at(-9, -3), at(-9, 3)])

    def arrow(self, cls, x1, y1, x2, y2, turn, size=1.6):
        a, k = radians(turn), 7 * self.u * size
        return self.line(cls, x1, y1, x2 - cos(a) * k, y2 - sin(a) * k).tip(x2, y2, turn, 'tip', size)

    def across(self, x1, x2, y, s, at=None):
        """A size between two vertical edges, its figure in the line."""
        return self.line('dim', x1, y, x2, y).tip(x1, y, 180).tip(x2, y, 0).text((x1 + x2) / 2 if at is None else at, y, s, 'fig')

    def down(self, x, y1, y2, s, turned=True):
        return self.line('dim', x, y1, x, y2).tip(x, y1, 270).tip(x, y2, 90).text(x, (y1 + y2) / 2, s, 'fig', turn=-90 if turned else 0)

    def arc(self, cls, cx, cy, r, a0, a1, both=False, size=1.2):
        """An arc from angle a0 to a1 (0 right, 90 down) with an arrowhead at its end, or at both ends."""
        p = lambda a: (cx + r * cos(radians(a)), cy + r * sin(radians(a)))
        way = 1 if a1 > a0 else -1
        (x0, y0), (x1, y1) = p(a0), p(a1)
        self.path(cls, f'M{n(x0)} {n(y0)}A{n(r)} {n(r)} 0 {1 if abs(a1 - a0) > 180 else 0} {1 if way > 0 else 0} {n(x1)} {n(y1)}')
        lean = way * 4.5 * self.u * size / r * 57.3
        self.tip(x1, y1, a1 + way * 90 - lean, 'tip', size)
        return self.tip(x0, y0, a0 - way * 90 + lean, 'tip', size) if both else self

    def cut(self, cls, x1, x2, y, over=3, wave=1.0):
        """A break line: the part goes on, or a piece of it is left out."""
        m = (x1 + x2) / 2
        return self.path(cls, f'M{n(x1 - over)} {n(y)}H{n(m - 3 * wave)}l{n(1.5 * wave)} {n(-2.6 * wave)} {n(3 * wave)} {n(5.2 * wave)} {n(1.5 * wave)} {n(-2.6 * wave)}H{n(x2 + over)}')

    def svg(self, alt='', cls='', defs=''):
        x, y, w, h = self.box
        name = f' role="img" aria-label="{escape(alt, quote=True)}"' if alt else ' aria-hidden="true"'
        return f'<svg class="gd-svg{" " + cls if cls else ""}" viewBox="{n(x)} {n(y)} {n(w)} {n(h)}" focusable="false"{name}>{defs}{"".join(self.out)}</svg>'


def hatch(key, cls, step, turn=45):
    """The hatching of a cut part or of a room that stays empty."""
    return f'<defs><pattern id="{key}" width="{n(step)}" height="{n(step)}" patternUnits="userSpaceOnUse" patternTransform="rotate({turn})"><path class="{cls}" d="M0 0V{n(step)}"/></pattern></defs>'


# ---------------------------------------------------------------- labels
def tall(text):
    """About how high a label is beside its picture, in px."""
    wide = sum(13.2 if ord(c) > 0x2e80 else 6.7 for c in text)
    return ceil(wide / COLUMN) * 18 + 12


def spread(items, low, high):
    """Moves labels of one side apart. items: [wanted middle, height]; returns the middles, in the same order."""
    order = sorted(range(len(items)), key=lambda i: items[i][0])
    at = [items[i][0] for i in order]
    high_ = [items[i][1] for i in order]
    for _ in range(400):
        for i in range(len(at) - 1):
            short = (high_[i] + high_[i + 1]) / 2 - (at[i + 1] - at[i])
            if short > 0.01:
                at[i] -= short / 2
                at[i + 1] += short / 2
        for i in range(len(at)):
            at[i] = min(max(at[i], low + high_[i] / 2), high - high_[i] / 2)
    out = [0] * len(items)
    for place, i in enumerate(order):
        out[i] = at[place]
    return out


def apart(points, least):
    """Moves the numbers on a picture apart until none covers another on the narrowest screen (320 px)."""
    points = [list(p) for p in points]
    for _ in range(200):
        for i, a in enumerate(points):
            for b in points[i + 1:]:
                dx, dy = b[0] - a[0], b[1] - a[1]
                far = (dx * dx + dy * dy) ** .5
                if far < least:
                    ux, uy = (dx / far, dy / far) if far else (0, 1)
                    push = (least - far) / 2 + least / 1000
                    a[0], a[1], b[0], b[1] = a[0] - ux * push, a[1] - uy * push, b[0] + ux * push, b[1] + uy * push
    return points


def plate(inner, box, labels, caption='', cls='', ref=640, under='', axis=None, beside=True):
    """A picture or drawing with its labels.
    inner    the <img> or <svg>; box: its (x, y, width, height) in the units of the labels
    labels   [{'at': (x, y), 'text': ..., 'side': 'l' or 'r', 'no': (x, y)}]: the point it names; where the number stands on a narrow page
    ref      how many px wide the picture is where labels stand beside it (the smallest case), to keep them apart
    axis     ((x, y), (x, y)): one more line on the picture, seen at every width
    beside   False: the labels are numbers at every width (the small pictures of the steps), and need no side"""
    x0, y0, w, h = box
    k = ref / w
    lines, tags, marks = '', [], ''
    if not beside:
        tags = [(i, f'<li><span>{a["text"]}</span></li>') for i, a in enumerate(labels)]
    for side in 'lr' if beside else '':
        mine = [(i, a) for i, a in enumerate(labels) if a['side'] == side]
        ys = spread([((a['at'][1] - y0) * k, tall(a['text'])) for _, a in mine], -14, h * k + 14)
        for (i, a), y in zip(mine, ys):
            px, py = a['at'][0] - x0, a['at'][1] - y0
            ly, edge = y / k, 0 if side == 'l' else w
            bend = px + (abs(ly - py) if side == 'r' else -abs(ly - py))
            bend = min(max(bend, 0), w)
            d = f'M{n(edge + (6 / k if side == "r" else -6 / k))} {n(ly)}L{n(bend)} {n(ly)}L{n(px)} {n(py)}'
            lines += f'<path class="halo" d="{d}"/><path class="lead" d="{d}"/><path class="dot" d="M{n(px)} {n(py)}h.01"/>'
            tags.append((i, f'<li class="is-{side}" style="--k:{ly / w:.4f}"><span>{a["text"]}</span></li>'))
    for i, (x, y) in enumerate(apart([a.get('no') or a['at'] for a in labels], 29 * w / 280), 1):
        marks += f'<i class="gd-no" style="left:{(x - x0) / w * 100:.2f}%;top:{(y - y0) / h * 100:.2f}%">{i}</i>'
    extra = ''
    if axis:
        d = 'M' + 'L'.join(f'{n(x - x0)} {n(y - y0)}' for x, y in axis)
        extra = f'<svg class="gd-over gd-over--axis" viewBox="0 0 {n(w)} {n(h)}" aria-hidden="true" focusable="false"><path class="halo" d="{d}"/><path class="axis" d="{d}"/></svg>'
    over = f'<svg class="gd-over" viewBox="0 0 {n(w)} {n(h)}" aria-hidden="true" focusable="false">{lines}</svg>' if lines else ''
    names = f'<ol class="gd-tags">{"".join(s for _, s in sorted(tags))}</ol>' if tags else ''
    words = (f'<p class="gd-cap">{caption}</p>' if caption else '') + names + under
    return (f'<div class="gd-plate{" " + cls if cls else ""}"><div class="gd-pic">{inner}{extra}{over}<span class="gd-nos" aria-hidden="true">{marks}</span></div>'
            f'{words}</div>')


# ---------------------------------------------------------------- A: the interface
PINS = ((0.1, 8.7), (8.9, 7.4), (11.2, 3.9), (-6.4, 2.4), (-9.6, 0.6), (-3.7, -4.5), (-0.9, -3.9), (8.4, -6.7), (11.6, -5.8), (7.4, -12.2))          # stage/geo.mjs
LUGS = (86.5, 206.5, 326.5)


def base(d, cls='h', port=True):
    """Basalt from the side, hanging under the flange of an arm. The mount face is y = 0."""
    d.rect('part ' + cls, -35, -31.5, 35, 0)
    if port:
        d.rect('part l', 35, -23, 41, -9)
    return d


def stack(t, w):
    """The first screen of the guide: what hangs under the flange, in one small drawing with its names in it.
    Only public sizes. The tool module and your part are broken off: the height of the one is not public, the other is yours."""
    raw = lambda key: w(key, raw=True)
    d = Ink(-38, -58, 146, 130, 0.5)
    d.rect('part', -31.5, -52, 31.5, -31.5).path('d', 'M-31.5 -52V-31.5M31.5 -52V-31.5').cut('l', -31.5, 31.5, -52, 3, 1.2)
    base(d, port=False)
    d.rect('part', -30, 0, 30, 22).path('l', 'M-30 0V22M30 0V22')
    d.rect('yours', -30, 22, 30, 64).path('mine', 'M-30 22V64M30 22V64').line('mine', -30, 22, 30, 22).cut('mine', -30, 30, 64, 3, 1.2)
    d.path('gap', 'M-34 12H-3l1.5 -2.6 3 5.2 1.5 -2.6H34V16H3l-1.5 2.6 -3 -5.2 -1.5 2.6H-34Z').cut('t', -30, 30, 12).cut('t', -30, 30, 16)
    d.line('c', 0, -58, 0, 70).line('x', -35, 0, 35, 0)
    d.text(0, -21, 'Basalt', 'b').text(0, -10, 'Ø70 × 31.5', 'fig').text(0, 43, raw('A.part'), 'b on')
    for (x, y), to, key in (((31.5, -42), -42, 'top.flange'), ((35, 0), -1, 'top.face'), ((30, 6), 10, 'top.module')):
        d.path('t', f'M{n(x)} {n(y)}L{n(x + abs(to - y) + 2)} {n(to)}H42').text(44, to, raw(key), '', 'start')
    return d.svg(raw('top.alt'), 'gd-svg--top')


def interface(t, w):
    raw = lambda key: w(key, raw=True)
    a = Ink(-76, -62, 144, 144)
    a.rect('keep', -62, -50, -35, 0).rect('keep', 35, -50, 62, 0)
    a.rect('part', -31.5, -50, 31.5, -31.5).path('d', 'M-31.5 -50V-31.5M31.5 -50V-31.5').cut('l', -31.5, 31.5, -50)
    base(a)
    a.path('d', 'M41 -16H49Q54 -16 54 -21V-58').cut('l', 51, 57, -58, 0, 0.9)
    a.rect('part', -30, 0, 30, 22).path('l', 'M-30 0V22M30 0V22')
    a.rect('yours', -30, 22, 30, 70).path('mine', 'M-30 22V70M30 22V70').line('mine', -30, 22, 30, 22).cut('mine', -30, 30, 70)
    a.path('gap', 'M-34 12H-3l1.5 -2.6 3 5.2 1.5 -2.6H34V16H3l-1.5 2.6 -3 -5.2 -1.5 2.6H-34Z').cut('t', -30, 30, 12).cut('t', -30, 30, 16)
    a.line('c', 0, -58, 0, 82).line('c', -25, -48, -25, -24).line('c', 25, -48, 25, -24)
    a.line('ext', -72, -31.5, -35, -31.5).line('ext', -72, 0, -35, 0).line('x', -35, 0, 35, 0)
    a.across(-25, 25, -42, 'Ø50, 4 × M6').text(0, -21, 'Basalt', 'b').across(-35, 35, -9, 'Ø70').across(-30, 30, 5.6, 'Ø60').down(-68, -31.5, 0, '31.5')
    a.text(0, 46, raw('A.part'), 'b on').arrow('m', 0, 70, 0, 80, 90, 1.3).text(-4, 76, 'z', 'fig', 'end')
    one = plate(a.svg(raw('A.alt'), 'gd-svg--a', hatch('gd-keep', 'hl', 3.4)), a.box, [
        {'at': (31.5, -44), 'no': (20, -55), 'text': w('A.flange'), 'side': 'r'},
        {'at': (-48, -46), 'no': (-48, -44), 'text': w('A.clear'), 'side': 'l'},
        {'at': (41, -16), 'no': (45, -7), 'text': w('A.port'), 'side': 'r'},
        {'at': (-52, 0), 'no': (-52, 7), 'text': w('A.face'), 'side': 'l'},
        {'at': (30, 7), 'no': (37, 5.5), 'text': w('A.module'), 'side': 'r'},
        {'at': (32, 14), 'no': (42, 14), 'text': w('A.break'), 'side': 'r'},
        {'at': (30, 22), 'no': (37, 23), 'text': w('A.joint'), 'side': 'r'},
        {'at': (0, 74), 'no': (8, 76), 'text': w('A.z'), 'side': 'r'}], ref=320)
    b = Ink(-52, -52, 104, 104)
    b.circle('part h', 0, 0, 30).circle('d', 0, 0, 35)
    b.circle('l', 0, 0, 16.6)
    r0, r1, half, d = 19.5, 26.8, 7.5, ''
    p = lambda r, g: f'{n(r * cos(radians(g)))} {n(r * sin(radians(g)))}'
    for i, g in enumerate(LUGS):          # the collar with its lugs as one outline
        d += f'{"L" if i else "M"}{p(r0, g - half)}L{p(r1, g - half)}A{r1} {r1} 0 0 1 {p(r1, g + half)}L{p(r0, g + half)}A{r0} {r0} 0 0 1 {p(r0, LUGS[(i + 1) % 3] - half)}'
    b.path('m', d + 'Z')
    for x, y in PINS:
        b.circle('pad', -y, x, 1.3)
    b.line('c', -41, 0, 41, 0).line('c', 0, -41, 0, 41)
    b.circle('part l', 0, 0, 2.1).path('l', 'M-1.5 -1.5 1.5 1.5M1.5 -1.5-1.5 1.5').text(-4.4, 5, 'z', 'fig')
    ray = lambda g, r2, r3: b.line('ext', r2 * cos(radians(g)), r2 * sin(radians(g)), r3 * cos(radians(g)), r3 * sin(radians(g)))
    ray(-65, 31, 45), ray(-25, 31, 45)
    b.arc('m', 0, 0, 40.5, -65, -25, both=True).text(34.8, -35.8, '40°', 'fig')
    lug = lambda g, r: (r * cos(radians(g)), r * sin(radians(g)))
    two = plate(b.svg('', 'gd-svg--a'), b.box, [
        {'at': lug(-30, 40.5), 'no': (20, -46), 'text': w('A.twist'), 'side': 'r'},
        {'at': lug(326.5, 23.5), 'no': (28, -22), 'text': w('A.lugs'), 'side': 'r'},
        {'at': (0, 0), 'no': (-8, -4), 'text': w('A.origin'), 'side': 'r'},
        {'at': (5.8, 11.6), 'no': (11, 14.5), 'text': w('A.pads'), 'side': 'r'}], ref=232, under=f'<p class="gd-small">{w("A.note2")}</p>')
    three = ''
    for i, key in enumerate(('A.step1', 'A.step2', 'A.step3')):
        s, lift = Ink(0, 0, 150, 104, 1), 14 if i == 2 else 0
        y = 34 - lift
        s.path('d', f'M58 {y - 26}V{y - 15}M92 {y - 26}V{y - 15}').cut('l', 58, 92, y - 26, 3, 1.4).rect('part h', 56, y - 15, 94, y)
        s.rect('part l', 59, y, 91, y + 10).rect('yours', 59, y + 10, 91, y + 40).rect('mine', 59, y + 10, 91, y + 40).rect('mine', 72, y + 40, 78, y + 54).line('t', 30, 88.5, 120, 88.5)
        if i == 0: s.arrow('m', 112, 8, 112, 34, 90)
        if i == 1: s.path('m', 'M47 40C47 53 103 53 103 40').tip(103, 37, -86, size=1.4).tip(47, 37, -94, size=1.4).text(122, 42, '40°', 'fig')
        if i == 2: s.arrow('m', 112, 34, 112, 8, 270)
        three += f'<li>{s.svg()}<span>{w(key)}</span></li>'
    return (f'<figure class="gd-fig gd-a"><div class="gd-two"><div class="gd-view"><p class="gd-head">{w("A.view1")}</p>{one}</div>'
            f'<div class="gd-view gd-view--2"><p class="gd-head">{w("A.view2")}</p>{two}</div></div><ol class="gd-three">{three}</ol>'
            f'<figcaption class="gd-cap">{w("A.caption")}</figcaption></figure>')


# ---------------------------------------------------------------- B: axis, length, centre of mass
# Half the width of the screwdriver of the shop, from its points in toolif/shapes.js. The step behind the tool module is drawn as a slope:
# the height of the module is not published.
DRIVER = ((30, 0), (30, 16), (23.5, 28), (23.5, 48), (25.2, 50), (25.2, 105), (23.5, 107), (23.5, 118), (21.2, 137), (18, 152), (15.6, 159), (13, 161), (13, 173), (9, 187), (3, 189), (3, 226), (1, 235))


def driver_line(sx=1, turn=False):
    side = [(x * sx, z * sx) for x, z in DRIVER]
    points = side + [(-x, z) for x, z in reversed(side)]
    return [(z, x) for x, z in points] if turn else points


def mass_sign(d, x, y, r):
    d.circle('part m', x, y, r)
    return d.path('tip', f'M{n(x)} {n(y)}V{n(y - r)}A{n(r)} {n(r)} 0 0 1 {n(x + r)} {n(y)}ZM{n(x)} {n(y)}V{n(y + r)}A{n(r)} {n(r)} 0 0 1 {n(x - r)} {n(y)}Z')


def axis(t, w, beside):
    """The screwdriver of the shop under Basalt, to scale. beside: the rules, which stand at its right where there is room."""
    a = Ink(-84, -46, 152, 316, 0.56)
    a.rect('part', -31.5, -42, 31.5, -31.5).path('d', 'M-31.5 -42V-31.5M31.5 -42V-31.5').cut('l', -31.5, 31.5, -42, 3, 1.3)
    a.rect('part l', -35, -31.5, 35, 0).text(0, -16, 'Basalt', 'b')
    a.poly('body l', driver_line()).line('x', -45, 0, 45, 0).line('c', 0, -46, 0, 268)
    a.line('l', -60, 0, -60, 235)
    for z, to in ((0, -45), (85, -5), (235, -2)):
        a.line('m', -64, z, -56, z).line('ext', -56, z, to, z).text(-66, z, str(z), 'fig slim', 'end')
    a.across(-30, 30, 11, 'Ø60')
    mass_sign(a, 0, 85, 5.6).circle('make', 0, 235, 2.6).arrow('h', 0, 264, 0, 240, 270, 1.7)
    a.arrow('m', 54, 8, 54, 30, 90, 1.3).text(49, 20, 'z', 'fig', 'end')
    one = plate(a.svg(w('B.alt', raw=True), 'gd-svg--b'), a.box, [
        {'at': (-60, 0), 'no': (-48, -9), 'text': w('B.t0'), 'side': 'l'}, {'at': (-60, 85), 'no': (-46, 76), 'text': w('B.t85'), 'side': 'l'},
        {'at': (-60, 235), 'no': (-46, 226), 'text': w('B.t235'), 'side': 'l'}, {'at': (54, 19), 'no': (54, 42), 'text': w('B.z'), 'side': 'r'},
        {'at': (0, 252), 'no': (13, 254), 'text': w('B.press'), 'side': 'r'}], ref=270)
    return (f'<div class="gd-b"><figure class="gd-fig"><p class="gd-head">{w("B.head")}</p>{one}<figcaption class="gd-cap">{w("B.caption")}</figcaption></figure>'
            f'<div class="gd-b__side">{beside}</div></div>')


def axis_why(t, w):
    """Two small drawings with their sums: why the working part belongs on the axis, and what the tool weighs on the mount face when it is held level."""
    def stub(d, x, y, turn=False):
        if turn:
            d.rect('part t', x - 11, y - 19, x, y + 19).line('x', x, y - 21, x, y + 21)
        else:
            d.rect('part t', x - 19, y - 11, x + 19, y).line('x', x - 21, y, x + 21, y)
    s = Ink(0, 0, 240, 122, 0.75)
    stub(s, 60, 14), stub(s, 180, 14)
    s.poly('body l', [(76, 14), (76, 58), (66, 68), (66, 76), (62, 78), (62, 92), (58, 92), (58, 78), (54, 76), (54, 68), (44, 58), (44, 14)])
    s.poly('body l', [(196, 14), (196, 52), (208, 60), (208, 76), (204, 78), (204, 92), (200, 92), (200, 78), (196, 76), (196, 66), (178, 58), (164, 52), (164, 14)])
    s.line('c', 60, 2, 60, 120).line('c', 180, 2, 180, 112).arrow('h', 60, 116, 60, 94, 270, 1.4).arrow('h', 202, 120, 202, 94, 270, 1.4)
    s.line('ext', 202, 92, 202, 112).line('dim', 166, 106, 202, 106).tip(180, 106, 180).tip(202, 106, 0).text(158, 106, '40', 'fig').arc('m', 180, 14, 31, 52, 2).text(67, 104, '30 N', 'fig', 'start').text(209, 104, '30 N', 'fig', 'start')
    m = Ink(0, 0, 240, 96, 0.75)
    k = 0.8
    o = 44
    stub(m, o, 52, True)
    m.poly('body l', [(o + z, 52 + x) for z, x in driver_line(k, True)]).line('c', 14, 52, 238, 52)
    c = o + 85 * k
    m.line('ext', c, 14, c, 52).line('ext', o, 14, o, 34).across(o, c, 18, '85')
    mass_sign(m, c, 52, 5).arrow('h', c, 58, c, 92, 90, 1.4).text(c + 6, 84, '4.0 N', 'fig', 'start').arc('m', o, 52, 31, 138, 212)
    inset = lambda key, d, texts: f'<div class="gd-inset"><p class="gd-head">{w(key)}</p>{d.svg("", "gd-svg--in")}<p class="gd-sums">{"".join(f"<span>{w(x)}</span>" for x in texts)}</p></div>'
    return '<div class="gd-insets">' + inset('B.in1.head', s, ('B.in1.a', 'B.in1.b')) + inset('B.in2.head', m, ('B.in2.a', 'B.in2.b')) + '</div>'


# ---------------------------------------------------------------- C: the supply
def supply(t, html):
    w = lambda key: html(key, raw=True)
    d = Ink(0, 0, 374, 618, 1)
    box = lambda x1, y1, x2, y2, *words, cls='part l': (d.rect(cls, x1, y1, x2, y2, 4), [d.text((x1 + x2) / 2, (y1 + y2) / 2 + (i - (len(words) - 1) / 2) * 17, s, 'b' if i == 0 else '') for i, s in enumerate(words)])
    d.rect('frame', 8, 312, 366, 610, 6)
    d.line('h', 128, 52, 128, 78).line('t', 276, 52, 276, 78)
    box(60, 4, 330, 52, w('C.arm'), w('C.arm.sub'))
    box(16, 78, 358, 106, 'Basalt')
    d.path('h', 'M128 106V352').path('t', 'M240 106V212M276 106V212M322 106V594')
    box(16, 196, 358, 266)
    d.path('h', 'M128 196V266').path('t', 'M240 196V212M276 196V212M322 196V266').circle('dot', 240, 212, 3).circle('dot', 276, 212, 3)
    d.text(225, 230, w('C.module'), 'b').text(225, 249, w('C.module.sub'))
    d.rect('face', 8, 132, 366, 158).text(187, 145, w('C.face'), 'inv')
    for x, key in ((128, 'C.24'), (240, 'C.5'), (276, 'C.can'), (322, 'C.gnd')):
        words = w(key).replace('（', '|（').replace(' (72', '|(72').split('|')
        for i, s in enumerate(words):
            d.text(x + 6, 170 + i * 15, s, 'hug', 'start')
    d.line('dash', 0, 290, 374, 290)
    d.text(20, 331, w('C.part'), 'b on', 'start')
    d.path('t', 'M322 266V594M262 266V482H212').tip(208, 482, 180, size=1.1)
    d.path('hh', 'M128 422V462').path('h', 'M128 380V394').path('hh', 'M84 492V544H105M172 492V544H151')
    d.path('t', 'M48 408H22V594H322M48 477H34V594').path('t', 'M262 482V508M262 548V594').rect('part t', 255, 508, 269, 548).circle('dot', 262, 482, 2.6).circle('dot', 322, 594, 3.4)
    box(48, 352, 208, 380, w('C.fuse'), cls='part mine'), box(48, 394, 208, 422, w('C.conv'), cls='part mine'), box(48, 462, 208, 492, w('C.driver'), cls='part mine')
    d.circle('part mine', 128, 546, 24).text(128, 546, 'M', 'b')
    d.path('dd', 'M84 508H118M138 508H172').path('dl', 'M118 501V515L138 508ZM138 501V515')
    d.path('t', 'M322 594V600M313 600H331M316 603.5H328M319 607H325')
    pic = plate(d.svg(w('C.alt'), 'gd-svg--c'), d.box, [
        {'at': (128, 387), 'no': (222, 387), 'text': html('C.i24'), 'side': 'l'}, {'at': (128, 442), 'no': (146, 442), 'text': html('C.imotor'), 'side': 'l'},
        {'at': (84, 532), 'no': (70, 536), 'text': html('C.wire'), 'side': 'l'}, {'at': (128, 508), 'no': (188, 508), 'text': html('C.diode'), 'side': 'l'},
        {'at': (366, 290), 'no': (348, 290), 'text': html('C.dashed'), 'side': 'r'}, {'at': (262, 436), 'no': (262, 430), 'text': html('C.cmd'), 'side': 'r'},
        {'at': (269, 528), 'no': (284, 528), 'text': html('C.pull'), 'side': 'r'}, {'at': (322, 594), 'no': (342, 588), 'text': html('C.ground'), 'side': 'r'}], ref=430)
    return f'<figure class="gd-fig gd-c">{pic}<figcaption class="gd-cap">{html("C.caption")}</figcaption></figure>'


# ---------------------------------------------------------------- D: where the force flows
def force(t, w):
    d = Ink(-48, -44, 168, 262, 0.45)
    d.rect('part grey', -35, -32, 35, 0).rect('part grey', -30, 0, 30, 16)
    d.path('gap', 'M-33 7H-3l1.5 -2.6 3 5.2 1.5 -2.6H33V11H3l-1.5 2.6 -3 -5.2 -1.5 2.6H-33Z').cut('grey', -30, 30, 7, 2).cut('grey', -30, 30, 11, 2)
    d.rect('part t', -20, 26, -4, 30).rect('part t', 4, 26, 20, 30)
    both = lambda cls, points: [d.poly(cls, [(s * x, z) for x, z in points]) for s in (1, -1)]
    both('cut', [(30, 22), (30, 46), (27, 58), (27, 140), (17, 140), (17, 132), (21, 132), (21, 126), (17, 126), (17, 120), (21, 120), (21, 57), (24, 45), (24, 22)])
    d.rect('cut', -30, 16, 30, 22).poly('cut', [(-21.8, 54), (8, 54), (8, 57), (-21, 57)])
    both('cut', [(21, 62), (15.4, 62), (15.4, 68), (21, 68)])
    d.path('t', 'M9 30V46C9 52 10.4 50 10.4 56V60M15 30V46C15 52 12.4 50 12.4 56V60')
    d.rect('body l', -14, 60, 14, 100, 1).rect('body l', -16, 100, 16, 132).rect('body l', -20, 126, 20, 132).rect('body l', -12, 132, 12, 140)
    d.rect('body l', 16, 104, 19, 112).rect('body l', -19, 104, -16, 112)
    d.rect('body l', -19, 140, 19, 166, 1.5).rect('body l', -6, 166, 6, 178).poly('body l', [(3, 178), (3, 198), (1, 204), (-1, 204), (-3, 198), (-3, 178)])
    d.path('t', ''.join(f'M{x} 158V163' for x in (-15, -10, -5, 5, 10, 15)))
    d.line('c', 0, -40, 0, 212)
    d.line('no', 0, 100, 0, 24).path('m', 'M-3 57.5 3 63.5M3 57.5-3 63.5')
    d.text(0, -16, 'Basalt').text(-12, 80, w('D.motor', raw=True), 'hug', 'start').text(0, 116, w('D.gear', raw=True), 'hug')
    path = [f'M0 214V133Q0 129 {s * 4} 129H{s * 15}Q{s * 19} 129 {s * 19} 126V125Q{s * 19} 122 {s * 21} 121.4Q{s * 24} 120 {s * 24} 116V58L{s * 27} 46V-24' for s in (1, -1)]
    for p in path: d.path('force', p)
    d.tip(27, -30, 270, 'tip', 1.9).tip(-27, -30, 270, 'tip', 1.9).tip(0, 206, 270, 'tip', 1.9).tip(24, 84, 270, 'tip', 1.6).tip(-24, 84, 270, 'tip', 1.6)
    d.path('c', 'M-42 108H-29M29 108H42').text(-44, 104, 'A', 'b').text(44, 104, 'A', 'b')
    x, y = 88, 108          # the section A–A
    d.circle('cut', x, y, 27).circle('part l', x, y, 21).text(x, y - 36, 'A–A', 'b')
    for s in (1, -1):
        d.poly('cut', [(x + s * 14, y - 7), (x + s * 22, y - 7), (x + s * 22, y + 7), (x + s * 14, y + 7)])
    d.circle('body l', x, y, 16)
    for s in (1, -1):
        d.poly('body l', [(x + s * 15.6, y - 3.4), (x + s * 19.4, y - 3.4), (x + s * 19.4, y + 3.4), (x + s * 15.6, y + 3.4)])
    d.path('c', f'M{x - 31} {y}H{x + 31}M{x} {y - 31}V{y + 31}').arc('m', x, y, 9, -150, -30, both=True, size=1.3)
    pic = plate(d.svg(w('D.alt', raw=True), 'gd-svg--d', hatch('gd-cut', 'hm', 2.6)), d.box, [
        {'at': (27, 4), 'no': (41, 4), 'text': w('D.path'), 'side': 'r'}, {'at': (-29, 19), 'no': (-38, 19), 'text': w('D.plate'), 'side': 'l'},
        {'at': (-12, 28), 'no': (-12, 37), 'text': w('D.elec'), 'side': 'l'}, {'at': (14, 55.5), 'no': (36, 54), 'text': w('D.notch'), 'side': 'r'},
        {'at': (0, 60), 'no': (6.5, 69), 'text': w('D.nopath'), 'side': 'r'}, {'at': (-17, 65), 'no': (-32, 65), 'text': w('D.rear'), 'side': 'l'},
        {'at': (x + 18, y - 5.4), 'no': (x + 26, y - 12), 'text': w('D.aa'), 'side': 'r'}, {'at': (-19, 129), 'no': (-32, 129), 'text': w('D.seat'), 'side': 'l'},
        {'at': (19, 148), 'no': (28, 152), 'text': w('D.clutch'), 'side': 'r'}, {'at': (6, 172), 'no': (15, 172), 'text': w('D.holder'), 'side': 'r'},
        {'at': (3, 192), 'no': (12, 192), 'text': w('D.bit'), 'side': 'r'}], ref=410)
    return f'<figure class="gd-fig gd-d">{pic}<figcaption class="gd-cap">{w("D.caption")}</figcaption></figure>'
