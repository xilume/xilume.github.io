"""Two pictures of the arm library on the Company pages, /about/ and /zh-cn/about/. The rest of those pages is written by hand and is not touched, byte for byte.

flange wall     every hole pattern that a flange in the library has, drawn once, all to one scale, from the largest to the smallest, after their number.
                The pattern of Basalt is gold. A flange without a complete pattern (circle, number and thread) is not drawn.
base and arms   how many arms of the library Basalt supports, how many are to be confirmed, how many it does not support. The arms that take an
                adapter plate first are so few that nobody would see their part of the bar: the sentence above it names their number.

Each stands between two comments. Its numbers stand in elements with data-catalog-count, so scripts/check-site.py counts them again.
In a copy of the repository that has no Company page nothing is written.

The home pages can show the same flanges without the words: home.py takes bare_wall()."""
from collections import Counter
import re

from . import armdata
from .core import ROOT

BLOCKS = {name: (f'<!-- {name}: written by scripts/build-toolplace.py company, never by hand -->', f'<!-- /{name} -->') for name in ('flange wall', 'base and arms')}
BASALT = (50, 4, 'M6')
SCREENS = {'wide': (.6, 66, .0255, .031), 'mid': (.9, 100, .03, .036), 'slim': (1.35, 100, .051, .06)}          # gap, how much of the first row the words take, smallest and largest scale
ARMS = armdata.load()['arms']


def patterns(arms):
    """(circle in mm, number of holes, thread) -> how many arms have it."""
    return Counter((a['pcd_mm'], a['holes'], a['thread']) for a in arms if a.get('pcd_mm') and a.get('holes') and a.get('thread'))


def short(value):
    return f'{value:.1f}'.rstrip('0').rstrip('.')


def count(key, number):
    return f'<span data-catalog-count="{key}">{number:,}</span>'


def rim(key):
    """The radius of the drawn edge: a quarter wider than the circle of the holes, and never closer to a hole than 1 mm."""
    return max(key[0] * .63, (key[0] + float(key[2][1:])) / 2 + 1)


def last_row(widths, scale, gap, words, full=100):
    """How much of the last row is taken when the flanges follow the words one after the other. Everything in percent of the width of the wall."""
    used = words
    for width in widths:
        used = used + gap + width * scale if used + gap + width * scale <= full else width * scale
    return used


def scales(keys, bare=False):
    """Percent of the width of the wall for one millimetre, on wide, middle and small screens: the scale that leaves the least room in the last row.
    A scale at which a row only just holds its flanges is passed over: a browser may round the other way. bare: no words stand in the first row."""
    widths, found = [2 * rim(key) + 2 for key in keys], {}
    for name, (gap, words, low, high) in SCREENS.items():
        words = 100 if bare else words          # behind a full row the flanges begin with a row of their own
        steps = [low + (high - low) * i / 400 for i in range(401)]
        safe = [k for k in steps if last_row(widths, k, gap, words, 99.75) == last_row(widths, k, gap, words, 100.25)]
        found[name] = max(safe or steps, key=lambda k: last_row(widths, k, gap, words))
    return found


def flange(key, arms=0):
    """One flange in millimetres: its edge, and the holes as the round dots of a dashed line. Seven and eleven holes are the patterns of ISO 9409
    for eight and twelve with one place left empty. With arms it can say what it is: about/about.js reads that."""
    pcd, n, thread = key
    edge, gap = rim(key), n in (7, 11)
    side = edge + 1
    dots = ' '.join(['0 1'] * (n - 1) + ['0 2']) if gap else '0 1'
    turn = {4: ' transform="rotate(45)"', 6: ' transform="rotate(30)"'}.get(n, '')
    gold = ' class="is-basalt"' if key == BASALT else ''
    said = f' data-f="{short(pcd)}|{n}|{thread}|{arms}"' if arms else ''
    return (f'<svg{gold} style="--d:{short(2 * side)}" viewBox="{short(-side)} {short(-side)} {short(2 * side)} {short(2 * side)}"{said}><circle class="b" r="{short(edge)}"/>'
            f'<circle class="h" r="{short(pcd / 2)}" pathLength="{n + gap}" stroke-dasharray="{dots}" stroke-width="{short(float(thread[1:]))}"{turn}/></svg>')


def sizes(keys, bare=False):
    return ';'.join([f'--{name}:{k:.4f}' for name, k in scales(keys, bare).items()] + [f'--most:{short(2 * rim(keys[0]) + 2)}'])


def bare_wall():
    """The flanges alone, for a page that says in its own words what they are."""
    keys = sorted(patterns(ARMS), reverse=True)
    return f'<div class="fw" style="{sizes(keys, bare=True)}" aria-hidden="true">{"".join(map(flange, keys))}</div>'


def wall(t):
    found = patterns(ARMS)
    keys = sorted(found, reverse=True)
    arms, kinds, same = count('holes', sum(found.values())), count('patterns', len(found)), count('supported', sum(a['basalt'] == 'yes' for a in ARMS))
    return '\n'.join([
        f'<figure class="fw" style="{sizes(keys)}" data-wall data-one="{t("1 arm has this pattern.", "1 款机械臂是这种孔位")}" data-many="{t("{n} arms have this pattern.", "{n} 款机械臂是这种孔位")}">',
        '  <figcaption>',
        f'    <p class="fw__n"><b>{kinds}</b> {t("flange hole patterns", "种法兰孔位")}</p>',
        '    <p class="fw__lead">' + t(f'A tool bolts to the flange at the end of the arm. A bracket made for one hole pattern rarely fits another. These are the patterns of {arms} arms, drawn to one scale.',
                                      f'工具固定在机械臂末端的法兰上。为一种孔位做的支架，很少能装到另一种上。这些孔位来自 {arms}&nbsp;款机械臂，按同一比例画出') + '</p>',
        '    <p class="fw__one" data-say><b>50 mm · 4 × M6</b> <span>' + t(f'{same} arms have these four holes. Basalt, our tool base, uses them.', f'{same}&nbsp;款机械臂的法兰上<wbr>有这四个孔，我们的底座&nbsp;Basalt&nbsp;用的就是它们') + '</span></p>',
        '  </figcaption>',
        f'  <div class="fw__all" aria-hidden="true">{"".join(flange(key, found[key]) for key in keys)}</div>',
        '</figure>'])


def fit(t):
    n = Counter(a['basalt'] for a in ARMS)
    rows = (('yes', 'supported', t('supported', '支持')), ('ask', 'asked', t('to be confirmed', '待确认')), ('no', 'unsupported', t('not supported', '不支持')))
    return '\n'.join([
        '<div class="co-fit">',
        f'  <p aria-hidden="true">{"".join(f"""<i class="is-{key}" style="flex-grow:{n[key]}"></i>""" for key, _, _ in rows)}</p>',
        f'  <ul>{"".join(f"""<li class="is-{key}"><b>{count(name, n[key])}</b> {words}</li>""" for key, name, words in rows)}</ul>',
        '</div>'])


def between(page, begin, end, text, where):
    """The page with text between two comments, every line as far to the right as the first of them."""
    if page.count(begin) != 1 or page.count(end) != 1 or page.index(begin) > page.index(end):
        raise SystemExit(f'{where}: a picture of the library stands between {begin} and {end}. Put both comments back, once each')
    top, rest = page.split(begin)
    line, pad = '\r\n' if '\r\n' in page else '\n', re.match(r'[ \t]*', top[top.rfind('\n') + 1:]).group()
    return top + begin + line + ''.join(pad + x + line for x in text.split('\n')) + pad + end + rest.split(end)[1]


def company(t):
    file = ROOT / t.p.strip('/') / 'about/index.html'
    if not file.is_file():
        return print(f'No {file.relative_to(ROOT).as_posix()} here: its pictures of the library are not written')
    page = file.read_bytes().decode('utf-8')
    for (begin, end), draw in zip(BLOCKS.values(), (wall, fit)):
        page = between(page, begin, end, draw(t), file.relative_to(ROOT).as_posix())
    file.write_bytes(page.encode('utf-8'))
