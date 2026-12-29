"""/toolplace/design/: how to turn an electric hand tool into a tool for a robot arm.

Every text stands in guide-text.json by its key, English and 中文 side by side (those that other pages use too: SHARED); the drawings are in guide_draw.py. Marks that never go away:
（建议）/ (advice) a value we recommend, 算例 / Example value a reading that only shows how the sum works.

The page is read in two depths. What everybody must do or know stands open: the first screen (interface, limits, the eight steps), then
each section in a few lines with its picture. Above them stands who helps: our engineers, free of charge (user, 2026-12-29). The same link closes the menu,
so it stays in view on a wide screen. What only some readers need (a worked sum, the reason for a rule, a long table) is in a
fold(): closed, with a title that says what is inside. Limits and everything that keeps people safe are never folded."""
import json
import re
from urllib.parse import quote

from . import guide_draw as draw
from .core import HERE, MAIL, SITE, TOOLS, BY_SLUG, button, crumbs, head, menu, note, numbered, page, section, spec, table, wrap

DATA = json.loads((HERE / 'guide-text.json').read_text(encoding='utf-8'))
# The first one is the record of the thesis, not its file: the file is 17 MB and the server took 22 to 54 s for it in December 2026.
PUBLISHED = ('https://hdl.handle.net/11572/491133', 'https://edepot.wur.nl/509137',
             'https://repositum.tuwien.at/handle/20.500.12708/139262', 'https://arxiv.org/html/2603.18520', 'https://github.com/BerkeleyAutomation/RobotToolChanger/tree/trimmerTool')
W, H = 1600, 1067          # every picture of the guide
SMALL = (320, 213)         # the same pictures in the strip of the first screen: step-N-t.webp (scripts/scan/models/guide/thumbs.cjs)
SHARED = {'draw.b1': 'mail', 'draw.b2': 'copy_mail', 'draw.reply': 'reply', 'size.7 more': 'diagram', 's8.4': 'risk', 'send.next quoted': 'community', 'send.terms': 'terms'}
UNIT = r'(?:Mbit/s|N·m|mm²|m/s²|mm|kg|µF|kΩ|Ω|°C|V|A|W|N|m|s|g|%)'
SUM = re.compile(rf'\d[\d.]*(?: {UNIT})?(?: [×÷=≈−→] \d[\d.]*(?: {UNIT})?)+')
# A step with a fold: the lines that stand open, and the lines inside the fold. The other steps are short enough to stand open whole.
# Whoever opens no fold still builds a safe tool: what protects the reader, the boards and the tool stands open, the reason is in the fold.
STEPS = {4: (('s4.do.1', 's4.do.2', 's4.do.3', 's4.do.4', 's4.4'), ('s4.1', 's4.2', 's4.3')),
         5: (('s5.do.1', 's5.do.2', 's5.3', 's5.5'), ('s5.1', 's5.2', 's5.4')),
         6: (('s6.do.1', 's6.do.2', 's6.do.3', 's6.do.4'), ('s6.1', 's6.6', 's6.2', 's6.3', 's6.4', 's6.5')),
         7: (('s7.1', 's7.do.2', 's7.do.3', 's7.4'), ('s7.2', 's7.3'))}


def tidy(text):
    """A figure keeps its unit, and a sum keeps its line where it is short enough for a phone."""
    text = re.sub(rf'(\d) ({UNIT})(?![\w²])', '\\1\u00a0\\2', text)
    text = SUM.sub(lambda m: f'<span class="nw">{m.group(0)}</span>' if len(m.group(0)) < 34 else m.group(0), text.replace('\u00a0', ' '))
    text = re.sub(rf'(\d) ({UNIT})(?![\w²])', '\\1\u00a0\\2', text)
    text = re.sub(r'(?<![\w>])\d[\d.]*–\d[\d.]*(?:\u00a0' + UNIT + r')?(?!\w)', r'<span class="nw">\g<0></span>', text)
    text = text.replace('ISO 9409', 'ISO\u00a09409')
    text = re.sub(r'([×÷]) (?=\d)', '\\1\u00a0', text)          # a longer sum breaks before a sign, not behind it
    return re.sub(r'（(?:都是)?建议）|(?<!\w)\((?:all )?advice\)|算例：|Example value:', r'<span class="gd-mark">\g<0></span>', text)


def words(t):
    """w('sup.r1'): a text of the guide in this language. w('who', ('who link1', href), …): with a part of it as a link."""
    def w(key, *links, raw=False):
        text = t.say(SHARED[key]) if key in SHARED else t.of(DATA['text'][key])
        for part, href in links:
            name = t.of(DATA['text'][part])
            if name not in text:
                raise SystemExit(f'guide-text.json: "{name}" ({part}) is not a part of "{key}".')
            text = text.replace(name, f'<a class="tlink" href="{href}">{name}</a>', 1)
        return text if raw else tidy(text)
    return w


def mail_link(subject, lines):
    """An email that opens with its subject and the lines to fill in."""
    return f'mailto:{MAIL}?subject={quote(subject)}&amp;body={quote("".join(line.strip() + chr(13) + chr(10) for line in lines.split(" / ")))}'


def letter(t, href, reply=True):
    """Our address, large, with the two ways to use it. The page for manufacturers uses it too."""
    return (f'<p class="gd-mail"><a href="{href}">{MAIL}</a></p><div class="acts">{button(t.say("mail"), href, size="l")}'
            + button(t.say('copy_mail'), kind='line', size='l', attrs=f'data-copy="{MAIL}"') + '</div>'
            + (note(t.say('reply')) if reply else ''))


def fold(title, body, key=''):
    """What only some readers need, closed until they ask. title says what is inside. An address with #key, or with the id of anything
    inside, opens it (toolplace/guide.js), and so does the search of the browser; on paper every fold is open."""
    return f'<details class="gd-fold"{f" id=\"{key}\"" if key else ""}><summary><span>{title}</span></summary><div class="gd-fold__in">{body}</div></details>'


def photo(t, w, name):
    """One picture of the guide. Its labels are numbers on it, named in one line below (guide-text.json, "labels")."""
    rows = DATA['labels'].get(name, [])
    labels, axis = [], None
    for row in rows:
        points = [(x * W / 100, y * H / 100) for x, y in row['at']]
        if len(points) == 2:
            axis = points
        labels.append({'at': points[-1], 'text': tidy(t.of(row))})
    src = f'/images/toolplace/guide/{name}'
    img = (f'<img src="{src}-s.webp" srcset="{src}-s.webp 800w, {src}.webp 1600w" sizes="(max-width: 699px) 100vw, 440px" width="{W}" height="{H}"'
           f' alt="{w(name + " alt", raw=True)}" loading="lazy" decoding="async">')
    cap = f'<figcaption class="gd-cap">{w(name + " caption")}</figcaption>'
    return f'<figure class="gd-fig gd-photo">{draw.plate(img, (0, 0, W, H), labels, axis=axis, beside=False)}{cap}</figure>'


def guide(t):
    w = words(t)
    data = lambda key: DATA['tables'][key]
    rows = lambda key: [[tidy(c) for c in row] for row in data(key)[t.key]]
    heads = lambda key: t.of(data(key)['heads'])
    p = lambda key, *links, cls='': f'<p{f" class=\"{cls}\"" if cls else ""}>{w(key, *links)}</p>'
    h3 = lambda key, anchor='': f'<h3{f" id=\"{anchor}\"" if anchor else ""}>{w(key)}</h3>'
    dots = lambda keys, links={}: '<ul class="gd-list">' + ''.join(f'<li>{w(k, *([links[k]] if k in links else []))}</li>' for k in keys) + '</ul>'
    rules = lambda keys, cls='': numbered([(w(f'{k} name'), w(k)) for k in keys], f'gd-rules{" " + cls if cls else ""}')
    whys = lambda keys, more={}: spec([(w(f'{k} name'), w(f'{k} why') + (t(' ', '。') + w(more[k]) if k in more else '')) for k in keys], cls='gd-why')
    ours = [tool for tool in TOOLS if tool['by'] == 'xilume' and tool['mass_kg']]
    span = lambda values: f'{min(values):g}–{max(values):g}'
    five = lambda text: text.replace('0.24–0.76', span([x['mass_kg'] for x in ours])).replace('124–440', span([x['size_mm'][2] for x in ours]))
    driver = BY_SLUG['screwdriver']['spec']['card']
    size = sum(len(v.encode()) for v in driver.values())

    # ---- the first screen: what the interface looks like, what the limits are, how it is done
    limit = lambda i: (w(f'top.l{i}.dt'), f'<b>{five(w(f"top.l{i}.dd"))}</b>', five(w(f'top.l{i}.small')))
    strip = ''.join(f'<li><a href="#step-{i}"><img src="/images/toolplace/guide/step-{i}-t.webp" width="{SMALL[0]}" height="{SMALL[1]}" alt="" decoding="async">'
                    f'<span><b>{i}</b>{w(f"top.s{i}")}</span></a></li>' for i in range(1, 9))
    glance = (f'<div class="gd-glance"><div class="gd-q gd-q--1"><h2>{w("top.q1")}</h2>{draw.stack(t, w)}<p class="gd-small">{w("top.change")}</p>'
              f'<p class="gd-go bits bits--in"><span><a class="tlink" href="#interface">{w("top.q1 more")}</a></span><span><a class="tlink" href="#drawing">{w("send.b3")}</a></span></p></div>'
              f'<div class="gd-q gd-q--2"><h2>{w("top.q2")}</h2>{spec([limit(i) for i in range(1, 6)], cls="gd-lim")}'
              f'<p class="gd-small">{w("top.open", ("top.open link", "#open"))}{t(" ", "。")}{w("top.q2 more", ("top.q2 link1", "#size"), ("top.q2 link2", "#supply"))}</p></div>'
              f'<div class="gd-q gd-q--3"><h2>{w("top.q3")}</h2><ol class="gd-strip" aria-label="{w("top.steps", raw=True)}">{strip}</ol></div></div>')
    ask = f'{t.p}/contact/?product=tool-design'          # shop/contact-prefill.js knows this address: the topic, and three lines to fill in
    helps = (f'<section class="gd-help" id="help" aria-labelledby="help-h"><div><h2 id="help-h">{w("help.h2")}</h2><p>{w("help.p")}</p><p><strong>{w("help.free")}</strong></p></div>'
             f'<div class="gd-help__go">{button(w("help.b"), ask, size="l")}<a class="tlink" href="{mail_link(w("help.subject", raw=True), w("help.body", raw=True))}">{MAIL}</a></div></section>')
    lead = (head(t, w('h1'), w('lead'), above=crumbs(t, [(w('h1'), '')])) + helps + glance
            + f'<p class="gd-who">{w("sell")}{t(" ", "。")}{w("who", ("who link1", t.url("publish/scan/")), ("who link2", t.url("suppliers/")))}</p>'
            + note(w('fig.p')))

    cand = (p('cand.intro') + table(heads('cand.table'), rows('cand.table'), label=w('cand.h2'), cls='gd-t3')
            + p('cand.mains', cls='gd-key') + p('cand.other'))

    # ---- the three ways: one block each, with the rows of their comparison
    blocks, more = '', []
    for n, (key, name) in enumerate((('a', 'way-whole'), ('b', 'way-core'), ('c', 'way-new')), 1):
        chosen = f' <small>{w("ways.b.mark")}</small>' if key == 'b' else ''
        blocks += (f'<li class="gd-way"><h3>{w(f"ways.{key}.h3")}{chosen}</h3>{photo(t, w, name)}'
                   + spec([(row[0], row[n]) for row in rows('ways.table')]) + '</li>')
        more.append((w(f'ways.{key}.h3'), w(f'ways.{key}.p')))
    ways = (p('ways.intro') + p('ways.key', cls='tnote') + f'<ul class="gd-ways">{blocks}</ul>' + p('ways.new', cls='gd-key')
            + fold(w('fold.ways'), spec(more, cls='gd-why')))

    both = lambda key: spec([(w(f'{key}.{i}.dt'), w(f'{key}.{i}.dd')) for i in range(1, 5)])
    face = (p('if.intro') + draw.interface(t, w)
            + f'<div class="gd-pair"><div>{h3("if.bring.h3")}{both("if.bring")}</div><div>{h3("if.do.h3")}{both("if.do")}</div></div>'
            + f'<div class="gd-box" id="drawing">{h3("draw.h3")}{p("draw.p")}{letter(t, mail_link(w("draw.subject", raw=True), w("draw.body", raw=True)))}</div>')

    limits = (p('size.intro') + draw.axis(t, w, rules([f'size.{i}' for i in range(1, 8)]))
              + h3('size.open.h3', 'open') + p('size.open.p').replace(MAIL, f'<a class="tlink" href="mailto:{MAIL}">{MAIL}</a>')
              + table(heads('size.open.table'), rows('size.open.table'), label=w('size.open.h3')) + p('size.torque', cls='gd-key')
              + fold(w('fold.size'), whys([f'size.{i}' for i in (2, 4, 5, 6, 7)], {'size.7': 'size.7 more'}) + draw.axis_why(t, w)))

    power = (table(heads('sup.table'), rows('sup.table'), label=w('sup.h2'), cls='gd-t3') + p('sup.sum.2', ('sup.sum.2 link', t.url('arms/')), cls='gd-key')
             + draw.supply(t, w) + h3('sup.rules.h3') + rules([f'sup.r{i}' for i in range(1, 8)], 'gd-rules--two')
             + h3('sup.keep.h3') + dots([f'sup.keep.{i}' for i in range(1, 5)])
             + fold(w('fold.sup'), f'<p class="gd-head">{w("sup.sum.h3")}</p>' + p('sup.sum.1') + whys([f'sup.r{i}' for i in (3, 4, 6)])))

    # ---- the example: every step with its picture, a few lines, what to write down, and one fold where it has more
    sums = [[a, ''.join(f'<span class="gd-sum">{part}</span>' for part in re.split(r'[；;] ?', re.sub('</?span[^>]*>', '', b)))] for a, b in rows('s4.table')]
    extra = {4: ('', table(heads('s4.table'), sums, t('Example values', '算例'), cls='gd-tsum')), 5: (draw.force(t, w), '')}
    links = {'s4.do.4': ('s4.do.4 link', '#ways'), 's5.5': ('s5.5 link', '#drawing'), 's6.6': ('s6.6 link', '#drawing'), 's8.1': ('s8.1 link', '#checks')}
    steps = (p('ex.intro') + p('need.1.dd', ('need.1.dd link', '#drawing')) + p('help.step', ('help.step link', ask))
             + fold(w('fold.need'), spec([(w('need.2.dt'), w('need.2.dd')), (w('need.3.dt'), w('need.3.dd'))], cls='gd-why'), 'need'))
    for i in range(1, 9):
        number, name = re.split(r'[\s\u3000]+', w(f's{i}.h3'), maxsplit=1)
        k, whole = 1, []
        while f's{i}.{k}' in DATA['text'] or f's{i}.{k}' in SHARED:
            whole.append(f's{i}.{k}')
            k += 1
        shown, inside = STEPS.get(i, (whole, ()))
        lost = set(whole) - set(shown) - set(inside)
        if lost:
            raise SystemExit(f'guide.py: step {i} shows neither open nor in its fold: {", ".join(sorted(lost))}.')
        before, after = extra.get(i, ('', ''))
        more = fold(w(f'fold.s{i}'), before + dots(inside, links) + after, f'step-{i}-more') if inside else ''
        steps += (f'<div class="gd-step" id="step-{i}"><h3><span class="gd-n">{number}</span> {name}</h3>{photo(t, w, f"step-{i}")}'
                  f'<div class="gd-step__do">{dots(shown, links)}<p class="gd-note"><strong>{w("ex.note")}</strong> <span>{w(f"s{i}.note")}</span></p></div>{more}</div>')

    said = {line: f'<span{" lang=\"en\"" if t.zh else ""}>{text}</span>' for line, text in driver.items()}
    card = [[a, b, said[re.sub('<[^>]+>', '', a)]] for a, b, _ in rows('card.table')]
    six = (f'<p>{w("card.intro").replace("385", str(size))}</p>' + table(heads('card.table'), card, label=w('card.h2'), cls='gd-six') + p('card.rule') + p('card.hazard')
           + fold(w('fold.card'), table(heads('card.fig'), rows('card.fig'), label=w('card.fig.h3')), 'figures')
           + p('card.more', ('card.more link', t.url('manual/#data'))))

    ticks = ''.join(f'<li><label for="c{i}"><input type="checkbox" id="c{i}"><span><strong>{w(f"c{i} name")}</strong> {w(f"c{i}")}</span></label></li>' for i in range(1, 11))
    count = w('chk.count').replace('{n}', '<b data-done>0</b>')
    checks = (p('chk.intro') + f'<div class="gd-checks" data-checks><div class="gd-checks__top"><p>{count}</p><button type="button" class="btn-line btn--s" data-clear disabled>{w("chk.clear")}</button></div>'
              f'<ol>{ticks}</ol><p class="tnote gd-kept" data-blocked="{w("chk.blocked")}">{w("chk.kept")}</p></div>' + p('chk.after'))

    send = (p('send.intro') + dots([f'send.{i}' for i in (1, 2, 3)]) + p('send.next')
            + f'<blockquote class="gd-quote">{w("send.next quoted")}</blockquote>' + p('send.terms')
            + f'<div class="acts">{button(w("send.b1"), t.url("publish/files/"), size="l")}<a class="tlink" href="{t.url("screwdriver/")}">{w("send.b2")}</a><a class="tlink" href="#drawing">{w("send.b3")}</a><a class="tlink" href="{ask}">{w("help.b")}</a></div>')

    others = p('pub.intro') + '<ul class="gd-links">' + ''.join(f'<li><a class="tlink" href="{url}" target="_blank" rel="noopener">{w(f"pub.{i}")}</a></li>' for i, url in enumerate(PUBLISHED, 1)) + '</ul>'

    parts = [('candidates', 'cand.h2', cand), ('ways', 'ways.h2', ways), ('interface', 'if.h2', face), ('size', 'size.h2', limits), ('supply', 'sup.h2', power),
             ('example', 'ex.h2', steps), ('card', 'card.h2', six), ('checks', 'chk.h2', checks), ('send', 'send.h2', send), ('published', 'pub.h2', others)]
    contents = menu(t, [(m['key'], t.of(m)) for m in DATA['menu']]).replace('</nav>', f'<a class="gd-ask" href="{ask}">{w("help.b")}</a></nav>')
    body = (f'<div class="gd"><div class="gd-top pane"><div class="gd-hero">{lead}</div></div>{contents}'
            f'<div class="gd-main pane">{"".join(section(key, w(name), text) for key, name, text in parts)}</div></div>')
    page(t, 'design/', w('title', raw=True), w('description', raw=True), wrap(body), current='guide', styles=('guide',), scripts=('/toolplace/guide.js',), share='design',
         kind='TechArticle', trail=[(w('h1'), f'{SITE}{t.url("design/")}')])
