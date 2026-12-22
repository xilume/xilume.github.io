"""One page per tool: the live model, what the robot reads, every number, how to ask for the tool, and its files.
Nothing about a tool is typed here. The numbers come from toolif/tools.js, the rest from catalog.json."""
from html import escape
from urllib.parse import quote
import array
import base64

from .core import ROOT, SETS, SHAPES, SITE, TOOLS, ask, card, kg, kv, mm, need, page, size, steps, webp_size
from .data import FILE_KB

PARTS = {'sole': '底板', 'blade': '刀刃', 'bit': '批头', 'lens': '镜头', 'tip': '胶嘴'}
LEVELS = {0: ('passive', '无源'), 1: ('sensing', '可读数'), 2: ('actuating', '可控制')}
READS = {'supply_v': ('Supply voltage', '供电电压'), 'on_time': ('On time', '已开启时间'), 'ready': ('Ready', '就绪'), 'heat_on': ('Heat on', '加热中'),
         'feed_now': ('Feed now', '当前出胶量'), 'speed_now': ('Speed now', '当前速度'), 'turn_now': ('Turn now', '当前转速'), 'light_now': ('Light now', '当前亮度')}
STATES = {'off': '关', 'on': '开', 'no': '否', 'yes': '是'}
MONTHS = 'January February March April May June July August September October November December'.split()


# ---------------------------------------------------------------- the stored data in words
def reading(t, name):
    """A reading's name for people, from its field name."""
    if name in READS:
        return READS[name][1 if t.zh else 0]
    return name.replace('_', ' ').capitalize()


def part(t, site, short=False):
    """The working part: "Bit, a point", "Blade, a 200 mm edge", "Lens, a 52 × 52 mm flat face". short: for a narrow place."""
    name = PARTS.get(site['name'], site['name']) if t.zh else site['name'].capitalize()
    if site['kind'] == 'point':
        return t(f'{name}, a point', f'{name}，一个点')
    if site['kind'] == 'edge':
        length = mm(site['size'][0])
        return t(f'{name}, {length} mm' if short else f'{name}, a {length} mm edge', f'{name}，刃口长 {length} mm')
    face = f'{mm(site["size"][0])} × {mm(site["size"][1])} mm'
    return t(f'{name}, {face}' if short else f'{name}, a {face} flat face', f'{name}，{face} 平面')


def control(t, a):
    """A control as data: its stored name in mono, in Chinese with its meaning in front."""
    name = f'<code class="mono">{escape(a["name"])}</code>'
    if t.zh and a['name'] in SETS:
        name = f'{SETS[a["name"]]} {name}'
    if a['kind'] == 'switch':
        off, on = a['labels']
        return t(f'{name}, {off} or {on}', f'{name}，{STATES.get(off, off)}或{STATES.get(on, on)}')
    return f'{name}{t(", ", "，")}{a.get("min", 0)}–{a["max"]} {a.get("unit", "")}'.rstrip()


def hazards(t, s):
    first, after = t.of(s['hazards']), t.of(s['residual']) if 'residual' in s else ''
    return f'{first}{t(" ", "，")}{after}' if after else first


def press(t, site):
    """The press force has a floor and a ceiling. It stays a force and is never turned into kilograms."""
    low, high = site['press']
    return t(f'Press with {low}–{high}\u00a0N. <span>The arm must reach {low}\u00a0N and must not go above {high}\u00a0N.</span>', f'下压力 {low}–{high}\u00a0N：<span>机械臂至少要压到\u00a0{low}\u00a0N，不能超过\u00a0{high}\u00a0N</span>')


def first_limit(t, site):
    """The third number of the first screen: the first limit of the working part that the data holds."""
    if site.get('press'):
        return f'{site["press"][0]}–{site["press"][1]} N', t('Press force', '下压力')
    if site.get('distance'):
        return f'{mm(site["distance"][0])}–{mm(site["distance"][1])} mm', t('Working distance', '工作距离')
    if site.get('speed'):
        return f'{site["speed"]:g} m/s', t('Along the line', '沿胶线移动') if site['name'] == 'tip' else t('Speed', '速度')
    return None


def numbers(t, tool):
    """The table of "Size and limits". A row whose data is missing is absent."""
    s, x, site = tool['spec'], size(tool), tool['spec']['site']
    at = mm(site['at'][2])
    centre = t('centre ', '中心') if site['kind'] == 'edge' else ''
    rows = [(t('Mass', '质量'), f'{kg(s["mass"])} kg'),
            (t('Size', '尺寸'), f'{x[0]} × {x[1]} × {x[2]} mm'),
            (t('Centre of mass', '质心'), t(f'{mm(s["com"][2])}\u00a0mm from the mount face', f'距安装面 {mm(s["com"][2])}\u00a0mm')),
            (t('Working part', '工作部位'), t(f'{part(t, site)}, {centre}{at}\u00a0mm from the mount face', f'{part(t, site)}，{centre}距安装面 {at}\u00a0mm'))]
    if site.get('press'):
        rows.append((t('Press force', '下压力'), f'{site["press"][0]}–{site["press"][1]} N'))
    if site.get('distance'):
        rows.append((t('Working distance', '工作距离'), f'{mm(site["distance"][0])}–{mm(site["distance"][1])} mm'))
    if site.get('speed'):
        rows.append((t('Speed', '速度'), t(f'up to {site["speed"]:g} m/s', f'最大 {site["speed"]:g} m/s')))
    if site.get('dwell'):
        rows.append((t('Time on one spot', '单点停留'), t(f'up to {site["dwell"]} s', f'最长 {site["dwell"]} s')))
    if s.get('act'):
        rows.append((t('Controls', '控制项'), '<br>'.join(control(t, a) for a in s['act'])))
    if s.get('obs'):
        rows.append((t('Readings', '读数'), t(', ', '、').join(reading(t, o['name']) for o in s['obs'])))
    rows.append((t('Level', '等级'), f'{s["level"]}{t(", ", "，")}{LEVELS[s["level"]][1 if t.zh else 0]}'))
    rows.append((t('Main hazards', '主要危险'), hazards(t, s)))
    return rows


# ---------------------------------------------------------------- the drawing with sizes
def put(cls, text='', tag='i', **at):
    """One piece of the drawing. x, y, w, h are millimetres, everything else in tool.css is pixels."""
    return f'<{tag} class="{cls}" style="{";".join(f"--{k}:{v:g}" for k, v in at.items())}">{text}</{tag}>'


def line_art(name, x, y, w, h, cls=''):
    width, height = webp_size(ROOT / 'images' / 'toolplace' / f'{name}.webp')
    return f'<img{f" class=\"{cls}\"" if cls else ""} src="/images/toolplace/{name}.webp" width="{width}" height="{height}" alt="" loading="lazy" decoding="async" style="--x:{x:g};--y:{y:g};--w:{w:g};--h:{h:g}">'


def widest(tool):
    """How far from the mount face the tool is widest, in millimetres. The shape holds x, y, z in tenths of a millimetre."""
    p = array.array('h'); p.frombytes(base64.b64decode(SHAPES[tool['key']]['p']))
    return max((max(abs(p[i]), abs(p[i + 1])), p[i + 2]) for i in range(0, len(p), 3))[1] / 10


def drawing(t, tool):
    """The outside sizes of a tool, its centre of mass and its working part, drawn to scale.
    A long tool lies along the page with the mount at the left, and both of its ends stand below. A wide one stands, with the view from below under it.
    Everything is placed in millimetres. tool.css turns them into pixels (--k), so words, lines and arrows have one size at every width."""
    key, length, site = tool['key'], tool['len'], tool['spec']['site']
    (dx, dy, dz), com = size(tool), mm(tool['spec']['com'][2])
    name, wide = t.of(tool['name']), dy > dz
    mass, works = t(f'Centre of mass, {com} mm', f'质心，{com} mm'), t('Working part', '工作部位')
    upright = lambda x, y, h: put('td__dim td__dim--up', f'<b>{h} mm</b>', x=x, y=y, w=h)
    if wide:
        half, sole = dy / 2, mm(site['size'][1])
        left, right, low = 50, 34, 62
        mass = t(f'Centre of mass<span>, {com} mm</span>', f'质心<span>，{com} mm</span>')          # the handle leaves no room for the number on a phone
        side = [line_art(f'{key}-line-y', half - 130, -8, 260, length + 18),
                put('td__ext', x=0, y=length), put('td__ext', x=dy, y=length), put('td__dim', f'<b>{dy} mm</b>', x=0, w=dy),
                put('td__ext td__ext--h', x=0, y=0), put('td__ext td__ext--h', x=0, y=length), upright(0, 0, length),
                put('td__face td__face--lying', x=half - sole / 2, y=length, w=sole),
                put('td__com', x=half, y=com), put('td__say td__say--near', mass, x=half, y=com),
                put('td__say td__say--low', t(f'Working part, {sole} mm', f'工作部位，{sole} mm'), x=half, y=length)]
        below = [line_art(f'{key}-line-end', half - 130, dx / 2 - 60, 260, 120),
                 put('td__ext td__ext--h', x=0, y=0), put('td__ext td__ext--h', x=0, y=dx), upright(0, 0, dx)]
        views = [put('td__v td__v--side', ''.join(side), 'div', w=dy, h=length),
                 put('td__v td__v--below', ''.join(below), 'div', w=dy, h=dx),
                 f'<p class="td__cap"><b>{works}</b><span>{part(t, site)}</span></p>']
        total, words = dy, t(f'{name} from the side and from below: {dy} mm long, {dx} mm wide and {length} mm high. The centre of mass and the working part are marked.',
                             f'{name}的侧视图和仰视图：长 {dy} mm，宽 {dx} mm，高 {length} mm，标出质心和工作部位')
    else:
        d = max(dx, dy)
        mid, far = d / 2, widest(tool)
        edge, right_end = site['kind'] == 'edge', far > length / 2
        left, right, low, total = 50, 16 if edge else 48, 30, length
        lie = lambda view: line_art(f'{key}-line-{view}', -8, mid + 44, 88, length + 18, 'td__lie')
        across = put('td__dim td__dim--up' + (' td__dim--right' if right_end else ''), f'<b>Ø{d}</b>', x=length if right_end else 0, y=0, w=d)
        across += ''.join(put('td__ext td__ext--h' + (' td__ext--right' if right_end else ''), x=far if right_end else 0, y=y) for y in (0, d))
        tip = mm(site['size'][0]) / 2 if site['kind'] == 'plane' else 12 if edge else 3
        along = put('td__ext', x=0, y=d) + put('td__ext', x=length, y=mid + tip) + put('td__dim', f'<b>{length} mm</b>', x=0, w=length)
        side = [lie('y'), put('td__axis', y=mid), across, put('td__com', x=com, y=mid), put('td__say', mass, x=com, y=mid, s=8)]
        more = []
        if edge:
            # the picture lies with the side that cuts pointing down the page
            start, span, off = mm(site['at'][2]) - mm(site['size'][0]) / 2, mm(site['size'][0]), abs(mm(site['at'][1]))
            side += [put('td__face td__face--lying', x=start, y=mid + off, w=span), put('td__say td__say--low', t(f'Working part, {span} mm', f'工作部位，{span} mm'), x=start + span / 2, y=mid + off)]
            more = [put('td__v td__v--side td__v--second', lie('x') + put('td__axis', y=mid) + put('td__face td__face--lying', x=start, y=mid, w=span) + put('td__com', x=com, y=mid) + along, 'div', w=length, h=d)]
        elif site['kind'] == 'plane':
            face = mm(site['size'][0])
            side += [along, put('td__face', x=length, y=mid - face / 2, h=face), put('td__say', works, x=length, y=mid - face / 2, s=0)]
        else:
            side += [along, put('td__dot', x=length, y=mid), put('td__say', works, x=length, y=mid, s=6)]
        end = lambda picture, a, b: f'<div class="td__end">{put("td__v", line_art(picture, mid - 36, mid - 36, 72, 72), "div", w=d, h=d)}<p><b>{a}</b><span>{b}</span></p></div>'
        views = [put('td__v td__v--side' + (' td__v--first' if edge else ''), ''.join(side), 'div', w=length, h=d)] + more + [
            f'<div class="td__ends">{end("mount-line", t("Mount face", "安装面"), t("The same on every tool", "每把工具都一样"))}{end(f"{key}-line-end", works, part(t, site))}</div>']
        words = t(f'{name} from the side and from both ends: {length} mm long, {d} mm in diameter. The centre of mass and the working part are marked.',
                  f'{name}的侧视图和两端视图：长 {length} mm，直径 {d} mm，标出质心和工作部位')
    return f'<div class="td{" td--wide" if wide else " td--short" if length < 180 else ""}" role="img" aria-label="{escape(words, quote=True)}"><div class="td__in" style="--total:{total};--l:{left};--r:{right};--low:{low}">{"".join(views)}</div></div>'


# ---------------------------------------------------------------- the panel built from the description
def panel(t, tool):
    """Controls and readings. tool.js makes them run; without it they stay as they are."""
    s, out = tool['spec'], []
    word = lambda label: STATES.get(label, label) if t.zh else label
    if s.get('act'):
        out.append(f'<h3>{t("Controls", "控制项")}</h3>')
        for a in s['act']:
            ident = f'ctl-{a["name"]}'
            name = f'{SETS.get(a["name"], a["name"])} <code class="mono">{escape(a["name"])}</code>' if t.zh else escape(a['name'].capitalize())
            if a['kind'] == 'switch':
                out.append(f'<div class="ctl"><span class="ctl__name" id="{ident}">{name}</span><span class="seg" role="group" aria-labelledby="{ident}">'
                           f'<button type="button" data-act="{a["name"]}" data-v="0" aria-pressed="true" disabled>{word(a["labels"][0])}</button>'
                           f'<button type="button" data-act="{a["name"]}" data-v="1" aria-pressed="false" disabled>{word(a["labels"][1])}</button></span></div>')
            else:
                low, unit = a.get('min', 0), f' {a["unit"]}' if a.get('unit') else ''
                out.append(f'<div class="ctl"><label class="ctl__name" for="{ident}">{name}</label>'
                           f'<input id="{ident}" type="range" min="{low}" max="{a["max"]}" step="1" value="{low}" aria-valuetext="{low}{unit}" data-act="{a["name"]}" data-unit="{a.get("unit", "")}" disabled>'
                           f'<output for="{ident}">{low}{unit}</output></div>')
    if s.get('obs'):
        out.append(f'<h3>{t("Readings", "读数")}</h3><dl class="obs">')
        for o in s['obs']:
            unit = f' {o["unit"]}' if o.get('unit') else ''
            # a state is stored as two words, "off, on" or "no, yes". In Chinese its name asks a question: 加热中 否
            labels = (['否', '是'] if t.zh else o['labels']) if 'labels' in o else None
            first = labels[0] if o['kind'] == 'state' else f'0.0{unit}' if o['kind'] == 'timer' else f'{o["value"]:.{o.get("digits", 0)}f}{unit}' if o['kind'] == 'fixed' else f'0{unit}'
            more = ''.join(f' data-{k}="{escape(str(v), quote=True)}"' for k, v in (('of', o.get('of')), ('unit', o.get('unit')), ('max', o.get('max')), ('labels', '|'.join(labels) if labels else None)) if v is not None)
            out.append(f'<div><dt>{reading(t, o["name"])}</dt><dd data-obs="{o["kind"]}"{more}>{first}</dd></div>')
        out.append(f'</dl><p class="tryit__note">{t("The readings here are computed in this page.", "这里的读数由页面计算得出")}</p>')
    out.append(f'<noscript><p class="live__none">{t("Turn on JavaScript to try the controls.", "启用 JavaScript 后可以试用控制项")}</p></noscript>')
    # on a phone the panel opens on a tap (tool.js closes it there); without a script it stays open everywhere
    return f'<details class="tryit" open data-fold><summary>{t("Try the controls", "试用控制项")}</summary><div class="live__panel" data-panel>{"".join(out)}</div></details>'


# ---------------------------------------------------------------- the page
def tags(t, tool):
    """The two names in Robot view. model.mjs hangs them beside the tool: data-out is how far from the axis they start (millimetres),
    data-over puts one that far above the mount face, data-under below the tool."""
    s, (dx, dy, dz) = tool['spec'], size(tool)
    wide, com = dy > dz, s['com']
    place = lambda v: ','.join(f'{x:g}' for x in v)
    beside = ' data-out="46" data-over="17"' if wide else f' data-out="{max(dx, dy) / 2:g}"'
    under = f' data-under="{max(dx, dy) / 2:g}"' if wide else beside
    return (f'<div class="tl__tags" aria-hidden="true"><svg><path/><path class="is-part"/><circle r="4.5"/><circle class="is-part" r="4.5"/></svg>'
            f'<p class="tl__tag" data-at="{place(com)}"{beside}><b>{t("Centre of mass", "质心")}</b><span class="tl__long">{t(f"{mm(com[2])} mm from the mount face", f"距安装面 {mm(com[2])} mm")}</span><span class="tl__short">{mm(com[2])} mm</span></p>'
            f'<p class="tl__tag" data-at="{place(s["site"]["at"])}"{under}><b>{t("Working part", "工作部位")}</b><span class="tl__long">{part(t, s["site"])}</span><span class="tl__short">{part(t, s["site"], True)}</span></p></div>')


def tool_page(t, tool):
    s, x, name, slug, key = tool['spec'], size(tool), t.of(tool['name']), tool['slug'], tool['key']
    here, site = f'xilume.co{t.url(slug + "/")}', s['site']
    third = first_limit(t, site)
    facts = [(f'{kg(s["mass"])} kg', t('Mass', '质量')), (f'{x[0]} × {x[1]} × {x[2]} mm', t('Size', '尺寸'))] + ([third] if third else [])
    states = [t('Description', '描述'), t('Shape', '外形'), t('Run on an arm', '在机械臂上运行'), t('Clip', '实拍视频')]
    track = ''.join(f'<li{" class=\"is-done\"" if i < tool["steps"] else ""}>{n}<span class="visually-hidden">{t(": done", "：已完成") if i < tool["steps"] else t(": not yet", "：尚未完成")}</span></li>' for i, n in enumerate(states))
    text = ''.join(f'<div><dt>{k}</dt><dd>{escape(s["card"][k])}</dd></div>' for k in ('what', 'does', 'use', 'avoid', 'done', 'fail'))
    size_card = sum(len(v.encode()) for v in s['card'].values())
    (pw, ph), (rw, rh) = (webp_size(ROOT / 'images' / 'toolplace' / f'{key}-{view}.webp') for view in ('still', 'still-robot'))
    year, month, day = map(int, tool['changed'].split('-'))
    changed = t(f'{day} {MONTHS[month - 1]} {year}', f'{year} 年 {month} 月 {day} 日')
    wrong = f'mailto:contact@xilume.co?subject={quote(t(f"ToolPlace {slug}: wrong number", f"ToolPlace {slug}：数据有误"))}'
    basalt = f'{t.p}/products/basalt/'
    order = t('ordered by enquiry', '询价订购')
    get = [(t('Send a request', '提交需求'), t('Tell us the tool, the quantity and your arm.', '告诉我们工具、数量和你的机械臂')),
           (t('We reply within one working day', '一个工作日内回复'), t.say('coming')),
           (t('You pay only after you accept a quote', '接受报价之后才付款'), t('Nothing is paid on ToolPlace.', 'ToolPlace 上不收任何费用'))]
    # one scale for the row: its longest tool, then the next mark of the scale, then the soft edge of the board
    others = sorted((o for o in TOOLS if o is not tool), key=lambda o: o['len'])
    last = (others[-1]['len'] // 50 + 1) * 50
    body = f'''
    <section class="tl" aria-labelledby="tl-title">
      <div class="wrap">
        <div class="tl__info">
          <p class="trail"><a href="{t.url()}#tools" data-back>ToolPlace</a><span>{t('By Xilume', '熙联迈设计')}</span></p>
          <h1 id="tl-title" class="t-display">{name}</h1>
          <p class="tl__does">{t.of(tool['does'])}</p>
          <ul class="facts">{''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in facts)}</ul>
          <div class="track">
            <p><b>{t.say('next')}</b><span>{t(f'{tool["steps"]} of 4 steps done', f'已完成 {tool["steps"]} / 4 步')}</span></p>
            <ol>{track}</ol>
            <p class="track__now">{t('You can download the description and the shape today, and send a request.', '现在可以下载描述和外形，也可以提交需求')}</p>
          </div>
          <div class="actions">{ask(t, tool)}<a class="line-link" href="#files">{t('Files', '文件')}</a></div>
          <p class="printmark" aria-hidden="true">Xilume · ToolPlace</p>
        </div>
        <div class="tl__stage" data-model="{key}" data-turn="{tool['turn']}" data-w="{tool['w']}" data-h="{tool['h']}" data-len="{tool['len']}" data-front="{tool['front']}" data-shape="/toolplace/{slug}/shape.ply" style="--w:{tool['w']};--h:{tool['h']};--up:{tool['up']}">
          <div class="tl__still">
            <img class="tl__poster" src="/images/toolplace/{key}-still.webp" width="{pw}" height="{ph}" alt="{escape(t.of(tool['alt']), quote=True)}" fetchpriority="high">
            <img class="tl__points" data-src="/images/toolplace/{key}-still-robot.webp" width="{rw}" height="{rh}" alt="">
          </div>
          <canvas tabindex="0" role="img" aria-label="{t(f'{name}, 3D model. Drag or use the arrow keys to turn it.', f'{name}的 3D 模型，拖动或用方向键转动')}"></canvas>
          {tags(t, tool)}
          <div class="tl__bar"><div class="flip flip--night" role="group" aria-label="{t('View', '视图')}"><button type="button" data-view="look" aria-pressed="true">{t.say('look')}</button><button type="button" data-view="robot" aria-pressed="false">{t.say('robot')}</button></div><span class="tl__hint" data-wait="{t('Loading', '正在载入')}">{t('Drag to turn', '拖动旋转')}</span></div>
        </div>
      </div>
    </section>

    <div class="sheet">
      <section class="band" aria-labelledby="reads-title">
        <div class="wrap">
          <div class="band__head"><h2 id="reads-title" class="t-h2">{t('What the robot reads', '机器人读到的内容')}</h2><p>{t('This text is stored in the tool. The controls below are built from the same description, so you can try them here.', '这段文字存在工具里。下面的控制项由同一份描述生成，可以直接在这里试')}</p></div>
          <div class="tl-reads">
            <dl class="card" lang="en">{text}</dl>
            {panel(t, tool)}
          </div>
          <p class="under"><span>{size_card} / 512 {t('bytes', '字节')}</span><span>ToolIF 1.0</span><a class="line-link" href="{t.p}/toolif/">{t.say('how')}</a></p>
        </div>
      </section>

      <section class="band" aria-labelledby="size-title">
        <div class="wrap">
          <div class="band__head"><h2 id="size-title" class="t-h2">{t('Size and limits', '尺寸与限值')}</h2></div>
          <div class="sized">
            {drawing(t, tool)}
            <div>
              {kv(numbers(t, tool))}{f"""
              <p class="sized__press">{press(t, site)}</p>""" if site.get('press') else ''}
            </div>
            <p class="sized__risk">{t.say('risk')} <a class="line-link" href="{t.url('manual/')}#limits">{t('Safety in the Manual', '使用手册里的安全说明')}</a></p>
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="arm-title">
        <div class="wrap">
          <div class="band__head"><h2 id="arm-title" class="t-h2">{t('On your arm', '装到你的机械臂上')}</h2></div>
          <div class="onarm">
            <div class="pay" data-pay data-mass="{kg(s['mass'])}">
              <h3 class="t-h3">{t('Payload', '负载')}</h3>
              <p class="pay__arm" data-pay-arm hidden><span></span><a class="line-link" href="{t.url('arms/')}">{t('Change', '修改')}</a></p>
              <div class="field field--unit" data-pay-field hidden><label for="pay-kg">{t('Payload of your arm', '你的机械臂负载')}</label><input id="pay-kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-describedby="pay-hint" maxlength="12"><i>kg</i></div>
              <p class="field__hint" id="pay-hint" aria-live="polite" data-pay-hint hidden>{t('Enter a payload to see how much of it this tool takes.', '填入负载，就能看到这把工具占多少')}</p>
              <div class="pay__bar" data-pay-bar hidden aria-hidden="true"><i></i><span>0</span><span data-pay-end></span></div>
              <div aria-live="polite"><p class="pay__line" data-pay-weight hidden></p></div>
              <p class="pay__note">{t.say('load')}</p>
              <p class="pay__note">{t.say('diagram')}</p>
              <a class="btn btn--line" href="{t.url('arms/')}" data-pay-check>{t.say('check')}</a>
            </div>
            <div>
              <details open data-fold><summary><h3 class="t-h3">{t('Mount, power and bus', '接口、供电和总线')}</h3></summary>
              {kv([(t('Mount', '接口'), f'<a class="line-link" href="{basalt}">Basalt</a>{t(". Press, twist 40°, lift", "。按下，旋转 40°，抬起")}<a class="line-link onarm__how" href="{t.url("manual/")}#mount">{t("How to mount it", "怎么安装")}</a>'),
                   (t('Power', '供电'), t('24&nbsp;V DC from Basalt, which gives a tool up to 3&nbsp;A', '由 Basalt 提供 24&nbsp;V 直流，最大 3&nbsp;A')),
                   (t('Bus', '总线'), t('CAN through Basalt, 1&nbsp;Mbit/s', '经 Basalt 的 CAN，1&nbsp;Mbit/s'))])}
              </details>
              <p class="onarm__also">{t.say('basalt').replace(order, f'<a class="line-link" href="{basalt}">{order}</a>')}</p>
            </div>
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="get-title">
        <div class="wrap">
          <div class="band__head"><h2 id="get-title" class="t-h2">{t.say('add')}</h2></div>
          <div class="get">
            {steps(get)}
            <div class="get__ask">{ask(t, tool, 'btn btn--ink')}</div>
          </div>
        </div>
      </section>

      <section class="band" id="files" aria-labelledby="files-title">
        <div class="wrap">
          <div class="files">
            <div class="band__head"><h2 id="files-title" class="t-h2">{t('Files', '文件')}</h2><p>{t('The address of each file stays the same. The content can change: check <code class="mono">revision</code> and <code class="mono">changed</code> in the file.', '每个文件的地址保持不变，内容可能更新，请查看文件里的 <code class="mono">revision</code> 和 <code class="mono">changed</code>')}</p></div>
            <div class="files__rows">
              <a class="rowlink" href="/toolplace/{slug}/tool.json" download="{slug}.json"><b>{t('Description', '描述')}</b><span>{t('Mass, limits, controls, hazards and the card of this tool.', '这把工具的质量、限值、控制项、危险和工具卡')}</span><small>JSON{t(', ', '，')}{FILE_KB[slug][0]} KB</small></a>
              <a class="rowlink" href="/toolplace/{slug}/shape.ply" download="{slug}.ply"><b>{t('Shape', '外形')}</b><span>{t(f'{tool["points"]:,} points on the surface of the tool, in metres.', f'工具表面的 {tool["points"]:,} 个点，单位为米')}</span><small>PLY{t(', ', '，')}{FILE_KB[slug][1]} KB</small></a>
              <button type="button" class="rowlink" data-print><b>{t('Data sheet', '规格页')}</b><span>{t('One page to print or save as PDF.', '一页，可打印或存为 PDF')}</span><small>A4</small></button>
              <p class="files__note">{t('Lengths are in metres. The origin is the centre of the mount face.', '长度单位是米，原点在安装面中心')}</p>
            </div>
          </div>
          <div class="files__foot">
            <p class="record">{t('By Xilume', '熙联迈设计')} · ToolIF 1.0 · <time datetime="{tool['changed']}">{t(f'Revision {tool["revision"]}, {changed}', f'第 {tool["revision"]} 版，{changed}')}</time><span> · </span><a class="line-link" href="{wrong}">{t('Report a wrong number', '报告数据有误')}</a></p>
            <p class="files__maker">{t('Every design on ToolPlace gets a page like this one.', 'ToolPlace 上的每个设计都有这样一页')} <a class="line-link" href="{t.url('publish/')}">{t.say('publish')}</a></p>
            <p class="printfoot" aria-hidden="true">{here}</p>
          </div>
        </div>
      </section>
    </div>

    <section class="band band--more" aria-labelledby="more-title">
      <div class="wrap">
        <div class="headrow"><h2 id="more-title" class="t-h2">{t('More tools', '更多工具')}</h2><a class="line-link" href="{t.url()}#tools">{t('All tools', '全部工具')}</a></div>
        <div class="more" style="--board:{last + 26}">
          {(chr(10) + '          ').join(card(t, o, last=last) for o in others)}
        </div>
      </div>
    </section>
{need(t)}'''
    title = t(f'{name} for robot arms, {kg(s["mass"])} kg | ToolPlace', f'机械臂用{name}，{kg(s["mass"])} kg | ToolPlace')
    dims = f'{x[0]} × {x[1]} × {x[2]} mm'
    description = t(f'{t.of(tool["does"])} {kg(s["mass"])} kg, {dims}. ToolIF description, limits, 3D shape and files to download. Coming next.',
                    f'{t.of(tool["does"])}。{kg(s["mass"])} kg，{dims}。查看 ToolIF 描述、限值和控制项，转动 3D 外形，下载文件。即将推出')
    work = {'@type': 'CreativeWork', 'name': name, 'description': t.of(tool['does']), 'creator': {'@type': 'Organization', 'name': 'Xilume', 'url': f'{SITE}/'},
            'creativeWorkStatus': 'Coming next', 'dateModified': tool['changed'], 'version': str(tool['revision']),
            'additionalProperty': [
                {'@type': 'PropertyValue', 'name': 'Mass', 'value': s['mass'], 'unitCode': 'KGM'},
                {'@type': 'PropertyValue', 'name': 'Size', 'value': dims},
                {'@type': 'PropertyValue', 'name': 'ToolIF level', 'value': s['level']},
                {'@type': 'PropertyValue', 'name': 'Mount', 'value': 'Xilume Basalt'}],
            'associatedMedia': [
                {'@type': '3DModel', 'contentUrl': f'{SITE}/toolplace/{slug}/shape.ply', 'encodingFormat': 'model/ply'},
                {'@type': 'DataDownload', 'contentUrl': f'{SITE}/toolplace/{slug}/tool.json', 'encodingFormat': 'application/json'}]}
    page(t, slug + '/', title, description, body, 'tool', ('/toolplace/toolplace.js', '/toolplace/tool.js'), ('tool',), f'/images/toolplace/og-{key}.jpg',
         [(name, f'{SITE}{t.tool(tool)}')], extra={'mainEntity': work},
         head=f'\n  <link rel="alternate" type="application/json" href="/toolplace/{slug}/tool.json" title="ToolPlace listing">',
         image_alt=t(f'{name} on Basalt, {kg(s["mass"])} kg, {x[2]} mm long.', f'装在 Basalt 上的{name}，{kg(s["mass"])} kg，长 {x[2]} mm'))
