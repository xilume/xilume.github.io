"""One page per tool: the live model, what the robot reads, every number, the files and one action.
Nothing about a tool is typed here. The numbers come from toolif/tools.js, the rest from catalog.json."""
from html import escape
from urllib.parse import quote

from .core import POSTER, SITE, TOOLS, ask, card, kg, kv, mm, need, page, size
from .data import FILE_KB

KINDS = {'plane': ('flat face', '平面'), 'edge': ('edge', '刃口'), 'point': ('point', '点')}
PARTS = {'sole': '底板', 'blade': '刀刃', 'bit': '批头', 'lens': '镜头', 'tip': '胶嘴'}
LEVELS = {0: ('passive', '无源'), 1: ('sensing', '可感知'), 2: ('actuating', '可控制')}
READS = {'supply_v': ('Supply voltage', '供电电压'), 'on_time': ('On time', '已开启时间'), 'ready': ('Ready', '就绪'), 'heat_on': ('Heat on', '加热中')}


def reading(t, name):
    """A reading's name for people, from its field name."""
    if name in READS:
        return READS[name][1 if t.zh else 0]
    if name.endswith('_now'):
        return t(f'{name[:-4].capitalize()} now', f'当前 {name[:-4].capitalize()}')
    return name.replace('_', ' ').capitalize()


def coords(v, unit='mm'):
    return ', '.join(f'{mm(x)}' for x in v) + f' {unit}'


def limit(tool):
    """The press limit in newtons. It stays a force: pressing down does not make the tool heavier."""
    press = tool['spec']['site'].get('press')
    return press[1] if press else None


def part(t, site):
    return site['name'].capitalize() if not t.zh else PARTS[site['name']]


def point_name(t, site):
    """What the third controller row is called: the tool point, or the centre of a face or an edge."""
    if site['kind'] == 'point':
        return t('Tool point', '工具点')
    return t(f'{part(t, site)} centre', f'{part(t, site)}中心')


def control_text(t, a):
    if a['kind'] == 'switch':
        return f'{a["name"]}{t(", ", "，")}{a["labels"][0]}{t(" or ", " 或 ")}{a["labels"][1]}'
    return f'{a["name"]}{t(", ", "，")}{a.get("min", 0)}–{a["max"]}\u00a0{a.get("unit", "")}'.rstrip()


def numbers(t, tool):
    """The table of section "Size and limits". A row whose data is missing is absent."""
    s, x = tool['spec'], size(tool)
    site = s['site']
    kind = KINDS[site['kind']][1 if t.zh else 0]
    span = f' {mm(site["size"][0])} × {mm(site["size"][1])} mm' if site['kind'] == 'plane' else f' {mm(site["size"][0])} mm' if site['kind'] == 'edge' else ''
    rows = [(t('Mass', '质量'), f'{kg(s["mass"])} kg'),
            (t('Size', '尺寸'), f'{x[0]} × {x[1]} × {x[2]} mm'),
            (t('Centre of mass', '质心'), t(f'{mm(s["com"][2])} mm from the mount face', f'距安装面 {mm(s["com"][2])} mm')),
            (t('Working part', '工作部位'), f'{part(t, site)}{t(", ", "，")}{kind}{span}')]
    if site.get('press'):
        rows.append((t('Press force', '下压力'), f'{site["press"][0]}–{site["press"][1]} N'))
    if site.get('speed'):
        rows.append((t('Speed', '速度'), t(f'up to {site["speed"]:g} m/s', f'最大 {site["speed"]:g} m/s')))
    if site.get('dwell'):
        rows.append((t('Time on one spot', '单点停留'), t(f'up to {site["dwell"]} s', f'最长 {site["dwell"]} s')))
    if s.get('act'):
        rows.append((t('Controls', '控制项'), t('; ', '；').join(control_text(t, a) for a in s['act'])))
    if s.get('obs'):
        rows.append((t('Readings', '读数'), t(', ', '、').join(reading(t, o['name']) for o in s['obs'])))
    rows.append((t('Level', '等级'), f'{s["level"]}{t(", ", "，")}{LEVELS[s["level"]][1 if t.zh else 0]}'))
    rows.append((t('Hazards', '危险'), hazards(t, s)))
    return rows


def hazards(t, s):
    first, after = t.of(s['hazards']), t.of(s['residual']) if 'residual' in s else ''
    return f'{first}{" " if not t.zh else "，"}{after}' if after else first


def drawing(t, tool, narrow=False):
    """Two views with sizes, in millimetres. Long tools lie along the page, the iron stands.
    narrow: the same drawing for a phone, with larger words and, for the iron, one view under the other."""
    key, length = tool['key'], tool['len']
    s, (dx, dy, dz) = tool['spec'], size(tool)
    com, site = mm(s['com'][2]), s['site']
    mark = 'b' if narrow else 'a'
    a = f'marker-start="url(#{mark})" marker-end="url(#{mark})"'
    label = lambda x, y, text, extra='': f'<text x="{x:g}" y="{y:g}"{extra}>{text}</text>'
    com_text = t(f'Centre of mass, {com} mm', f'质心，{com} mm')
    out = []
    if dy > dz:                                                   # wide and short: two upright views
        wx, wy, gap, left = 124, 260, 46, 40
        W = left + wy + 10 if narrow else left + wx + gap + wy + 10
        fs = W / (30 if narrow else 58)
        head = fs * 2.6
        block = length + 34 + fs * 1.6
        views = [(left + wy / 2 if narrow else left + wx / 2, head, wx, dx, f'{key}-line-x', mm(site['size'][0]) / 2),
                 (left + wy / 2 if narrow else left + wx + gap + wy / 2, head + block + fs * 2.2 if narrow else head, wy, dy, f'{key}-line-y', mm(site['size'][1]) / 2)]
        H = views[1][1] + block + 4
        for c, top, w, d, name, half in views:
            out.append(f'<image href="/images/toolplace/{name}.webp" x="{c - w / 2:g}" y="{top - 8:g}" width="{w}" height="{length + 18}"/>')
            y = top + length + 17
            out.append(f'<path class="ext" d="M{c - d / 2:g} {top + length + 4:g}V{y + 4:g}M{c + d / 2:g} {top + length + 4:g}V{y + 4:g}"/><path class="dim" d="M{c - d / 2:g} {y:g}H{c + d / 2:g}" {a}/>' + label(c, y + fs * 1.25, f'{d} mm', ' text-anchor="middle"'))
            out.append(f'<path class="axis" d="M{c:g} {top - 6:g}V{top + length + 9:g}"/>')
            out.append(f'<path class="work" d="M{c - half:g} {top + length + 0.6:g}H{c + half:g}"/><circle class="com" cx="{c:g}" cy="{top + com:g}" r="{fs * 0.3:.2f}"/>')
        c, top, w, d = views[0][:4]
        x = c - d / 2 - 16
        out.append(f'<path class="ext" d="M{x - 4:g} {top:g}H{c - d / 2 - 3:g}M{x - 4:g} {top + length:g}H{c - d / 2 - 3:g}"/><path class="dim" d="M{x:g} {top:g}V{top + length:g}" {a}/>')
        out.append(f'<text x="{x - 4:g}" y="{top + length / 2:g}" text-anchor="middle" transform="rotate(-90 {x - 4:g} {top + length / 2:g})">{length} mm</text>')
        out.append(label(c, top - fs * 1.1, com_text, ' text-anchor="middle"'))
        c, top, w, d, _, half = views[1]
        edge = c + d / 2 + 5
        out.append(label(edge + 2, top - fs * 1.1, t('Working part', '工作部位'), ' text-anchor="end"') + f'<path class="ext" d="M{edge:g} {top - fs * 0.6:g}V{top + length + 0.6:g}H{c + half + 2:g}"/>')
    else:                                                         # long: two views, one under the other, mount at the left
        left, right, lane = 20, 30, 30
        if not narrow and length < 250:                           # a short tool keeps the scale and the size of words of a long one
            left, right = left + (250 - length) / 2, right + (250 - length) / 2
        W = left + length + right
        fs = W / (30 if narrow else 48)
        head = fs * 2.4
        c1 = head + lane
        c2 = c1 + 2 * lane + fs * 1.6
        H = c2 + lane + fs * 4.2
        for c, name in ((c1, f'{key}-line-y'), (c2, f'{key}-line-x')):
            out.append(f'<g transform="translate({left} {c:g}) rotate(-90)"><image href="/images/toolplace/{name}.webp" x="-44" y="-8" width="88" height="{length + 18}"/></g>')
            out.append(f'<path class="axis" d="M{left - 12} {c:g}H{left + length + 12}"/><circle class="com" cx="{left + com}" cy="{c:g}" r="{fs * 0.26:g}"/>')
        y = c2 + lane + fs * 1.5
        out.append(f'<path class="ext" d="M{left} {c2 + lane + 1:g}V{y + 3:g}M{left + length} {c2 + 4:g}V{y + 3:g}"/><path class="dim" d="M{left} {y:g}H{left + length}" {a}/>' + label(left + length / 2, y + fs * 1.3, f'{length} mm', ' text-anchor="middle"'))
        out.append(f'<path class="ext" d="M{left + com} {c1 - lane - fs * 0.5:g}V{c1:g}"/>' + label(left + com, c1 - lane - fs * 0.9, com_text, ' text-anchor="middle"'))
        if site['kind'] == 'edge':
            # in the upper view the tool's +y points up the page: the edge that works lies above the axis
            z0, span, off = mm(site['at'][2]) - mm(site['size'][0]) / 2, mm(site['size'][0]), mm(site['at'][1])
            out.append(f'<path class="work" d="M{left + z0:g} {c1 - off - 1.2:g}H{left + z0 + span:g}"/>')
            out.append(f'<path class="work work--thin" d="M{left + z0:g} {c2:g}H{left + z0 + span:g}"/>')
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
    alt = t(f'{name}, two views with sizes', f'{name}，两个方向的尺寸图')
    return f'''<svg class="draw__{'narrow' if narrow else 'wide'}" viewBox="0 0 {W:g} {H:.1f}" style="--fs:{fs:.2f}px;--ar:{W / H:.3f}" role="img" aria-label="{alt}"><defs><marker id="{mark}" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="{fs * 0.62:.2f}" markerHeight="{fs * 0.62:.2f}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 1.6 9.6 5 0 8.4Z" fill="#4b566c"/></marker></defs>{''.join(out)}</svg>'''


def panel(t, tool):
    """Controls and readings, built from the description. tool.js makes them run; without it they stay as they are."""
    s, out = tool['spec'], []
    if s.get('act'):
        out.append(f'<h3>{t("Controls", "控制项")}</h3>')
        for a in s['act']:
            ident, name = f'ctl-{a["name"]}', a['name'].capitalize()
            if a['kind'] == 'switch':
                out.append(f'<div class="ctl"><span class="ctl__name" id="{ident}">{name}</span><span class="seg" role="group" aria-labelledby="{ident}">'
                           f'<button type="button" data-act="{a["name"]}" data-v="0" aria-pressed="true" disabled>{a["labels"][0]}</button>'
                           f'<button type="button" data-act="{a["name"]}" data-v="1" aria-pressed="false" disabled>{a["labels"][1]}</button></span></div>')
            else:
                low, unit = a.get('min', 0), f' {a["unit"]}' if a.get('unit') else ''
                out.append(f'<div class="ctl"><label class="ctl__name" for="{ident}">{name}</label>'
                           f'<input id="{ident}" type="range" min="{low}" max="{a["max"]}" step="1" value="{low}" data-act="{a["name"]}" data-unit="{a.get("unit", "")}" disabled>'
                           f'<output for="{ident}">{low}{unit}</output></div>')
    if s.get('obs'):
        out.append(f'<h3>{t("Readings", "读数")}</h3><dl class="obs">')
        for o in s['obs']:
            unit = f' {o["unit"]}' if o.get('unit') else ''
            first = o['labels'][0] if o['kind'] == 'state' else f'0.0{unit}' if o['kind'] == 'timer' else f'{o["value"]:.{o.get("digits", 0)}f}{unit}' if o['kind'] == 'fixed' else f'0{unit}'
            more = ''.join(f' data-{k}="{escape(str(v), quote=True)}"' for k, v in (('of', o.get('of')), ('unit', o.get('unit')), ('max', o.get('max')), ('labels', '|'.join(o['labels']) if 'labels' in o else None)) if v is not None)
            out.append(f'<div><dt>{reading(t, o["name"])}</dt><dd data-obs="{o["kind"]}"{more}>{first}</dd></div>')
        out.append('</dl>')
    out.append(f'<noscript><p class="live__none">{t("Turn on JavaScript to try the controls.", "启用 JavaScript 后可以试用控制项")}</p></noscript>')
    return f'<div class="live__panel" data-panel>{"".join(out)}</div>'


def tool_page(t, tool):
    s, x, name, slug, key = tool['spec'], size(tool), t.of(tool['name']), tool['slug'], tool['key']
    site, com = s['site'], s['com']
    here = f'xilume.co{t.url(slug + "/")}'
    level = f'{s["level"]}{t(", ", "，")}{LEVELS[s["level"]][1 if t.zh else 0]}'
    facts = [(f'{kg(s["mass"])} kg', t('Mass', '质量')), (f'{x[0]} × {x[1]} × {x[2]} mm', t('Size', '尺寸')),
             (f'{site["press"][0]}–{site["press"][1]} N', t('Press force', '下压力')) if site.get('press') else (level, t('Level', '等级'))]
    states = [t('Description', '描述'), t('Shape', '外形'), t('Run on an arm', '在机械臂上运行'), t('Clip', '实拍视频')]
    track = ''.join(f'<li{" class=\"is-done\"" if i < tool["steps"] else ""}>{n}<span class="visually-hidden">{t(": done", "：已完成") if i < tool["steps"] else t(": not yet", "：尚未完成")}</span></li>' for i, n in enumerate(states))
    text = ''.join(f'<div><dt>{k}</dt><dd>{escape(s["card"][k])}</dd></div>' for k in ('what', 'does', 'use', 'avoid', 'done', 'fail'))
    size_card = sum(len(v.encode()) for v in s['card'].values())
    others = [o for o in TOOLS if o is not tool]
    where, centre = ','.join(f'{v:g}' for v in site['at']), ','.join(f'{v:g}' for v in com)
    pw, ph = POSTER[key]
    box_h, length = tool['h'], tool['len']
    above = 97.5 + (box_h - length - 97.5) / 4                     # millimetres of the first picture above the mount face: see model.mjs
    mail = lambda en, zh: f'mailto:contact@xilume.co?subject={quote(t(f"ToolPlace {slug}: {en}", f"ToolPlace {slug}：{zh}"))}'
    record = [(t('Maker', '设计者'), 'Xilume' if not t.zh else '熙联迈'),
              (t('Description', '描述'), t(f'ToolIF 1.0, revision {tool["revision"]}', f'ToolIF 1.0，第 {tool["revision"]} 版')),
              (t('Changed', '更新日期'), f'<time datetime="{tool["changed"]}">{tool["changed"]}</time>'),
              (t('Address', '地址'), f'<span class="record__url">{here}</span><button type="button" class="copybtn" data-copy="https://{here}">{t("Copy address", "复制地址")}</button>')]
    lines = [(t('Payload mass', '负载质量'), f'{kg(s["mass"])} kg', ''),
             (t('Centre of mass, X Y Z', '质心 X Y Z'), coords(com), ','.join(str(mm(v)) for v in com)),
             (f'{point_name(t, site)}{t(", X Y Z", " X Y Z")}', coords(site['at']), ','.join(str(mm(v)) for v in site['at']))]
    values = ''.join(f'<div><dt>{a}</dt><dd{f" data-mm=\"{raw}\"" if raw else ""}>{b}</dd></div>' for a, b, raw in lines)
    plain = ''.join(f'<span{f" data-mm=\"{raw}\"" if raw else ""} data-name="{a.replace(", X Y Z", "").replace(" X Y Z", "")}">{a.replace(", X Y Z", "").replace(" X Y Z", "")} {b}</span>' for a, b, raw in lines)
    heavy = limit(tool)
    get = [(t('Send a request', '提交需求'), t('Tell us the tool, the quantity and your arm.', '告诉我们工具、数量和你的机械臂')),
           (t('Get a quote', '收到报价'), t('It names who builds the tool, the price and the lead time.', '写明由谁制作、价格和交期')),
           (t('Pay after you agree', '同意后再付款'), t('Nothing is paid on this site.', '网站上不收任何费用'))]
    body = f'''
    <section class="tl" aria-labelledby="tl-title">
      <div class="wrap">
        <div class="tl__stage" data-model="{key}" data-turn="{tool['turn']}" data-w="{tool['w']}" data-h="{box_h}" data-len="{length}" data-front="{tool['front']}" data-shape="/toolplace/{slug}/shape.ply" style="--ar:{pw / ph:.4f}">
          <div class="tl__still">
            <img class="tl__poster" src="/images/toolplace/{key}-poster.webp" width="{pw}" height="{ph}" alt="{escape(t.of(tool['alt']), quote=True)}" fetchpriority="high">
            <img class="tl__points" data-src="/images/toolplace/{key}-points-night.webp" width="{round(tool['side'] * 6.4)}" height="{round((length + 18) * 3.2)}" style="top:{(above - 8) / box_h * 100:.2f}%;height:{(length + 18) / box_h * 100:.2f}%" alt="">
          </div>
          <canvas tabindex="0" role="img" aria-label="{t(f'{name}, 3D model. Drag or use the arrow keys to turn it.', f'{name}的 3D 模型，拖动或用方向键转动')}"></canvas>
          <div class="tl__tags" aria-hidden="true">
            <div class="tl__tag" data-at="{centre}"><p><b>{t('Centre of mass', '质心')}</b><span>{t(f'{mm(com[2])} mm from the mount face', f'距安装面 {mm(com[2])} mm')}</span></p></div>
            <div class="tl__tag" data-at="{where}"><p><b>{t('Working part', '工作部位')}</b><span>{part(t, site)}{t(', ', '，')}{KINDS[site['kind']][1 if t.zh else 0]}</span></p></div>
          </div>
          <div class="tl__bar"><div class="flip flip--night" role="group" aria-label="{t('View', '视图')}"><button type="button" data-view="look" aria-pressed="true">{t.say('look')}</button><button type="button" data-view="robot" aria-pressed="false">{t.say('robot')}</button></div><span class="tl__hint">{t('Drag to turn', '拖动旋转')}</span></div>
        </div>
        <div class="tl__info">
          <p class="trail"><a href="{t.url()}#tools" data-back>ToolPlace</a><span>{t('By Xilume', '熙联迈设计')}</span></p>
          <h1 id="tl-title" class="t-display">{name}</h1>
          <p class="tl__does">{t.of(tool['does'])}</p>
          <ul class="facts">{''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in facts)}</ul>
          <div class="track">
            <p><b>{t.say('next')}</b><span>{t(f'{tool["steps"]} of 4 steps done', f'已完成 {tool["steps"]} / 4 步')}</span></p>
            <ol>{track}</ol>
            <p class="track__now">{t('Today you can load the description and the shape, and send a request.', '现在可以先载入描述和外形，并提交需求')}</p>
          </div>
          <div class="actions">{ask(t, tool)}<a class="line-link" href="#files">{t('Files', '文件')}</a></div>
        </div>
      </div>
    </section>

    <div class="sheet">
      <section class="band band--record" aria-label="{t('Listing', '条目信息')}">
        <div class="wrap">
          <dl class="record">{''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in record)}</dl>
          <p class="record__note"><span>{t('This address stays the same when the tool is updated.', '工具更新后，这个地址不变')}</span><a class="line-link" href="{mail('wrong number', '数据有误')}">{t('Report a wrong number', '报告数据有误')}</a><a class="line-link" href="{mail('change or remove listing', '修改或下架')}">{t('Change or remove this listing', '修改或下架这个条目')}</a></p>
        </div>
      </section>

      <section class="band" aria-labelledby="reads-title">
        <div class="wrap">
          <div class="band__head"><h2 id="reads-title" class="t-h2">{t('What the robot reads', '机器人读到的内容')}</h2><p>{t('This text is stored in the tool. The controls beside it are built from the same description, so you can try them here.', '这段文字存在工具里。旁边的控制项由同一份描述生成，可以直接在这里试')}</p></div>
          <div class="tl-reads">
            <dl class="card" lang="en">{text}</dl>
            {panel(t, tool)}
          </div>
          <p class="under"><span>{size_card} / 512 {t('bytes', '字节')}</span><span>ToolIF 1.0</span><a class="line-link" href="{t.p}/toolif/">{t.say('how')}</a><span class="under__sim">{t('The readings here are computed in this page.', '这里的读数由页面计算得出')}</span></p>
        </div>
      </section>

      <section class="band" aria-labelledby="size-title">
        <div class="wrap">
          <div class="band__head"><h2 id="size-title" class="t-h2">{t('Size and limits', '尺寸与限值')}</h2></div>
          <div class="sized">
            <div class="sized__draw">
              <div class="draw">{drawing(t, tool)}{drawing(t, tool, True)}</div>
              <p class="sized__note">{t('The limits protect the tool and the work. Whoever sets up the robot does the risk assessment for it.', '这些限值保护的是工具和工件，机器人的风险评估由负责安装调试的人来做')} <a class="line-link" href="{t.url('manual/')}#limits">{t('Safety in the Manual', '使用手册里的安全说明')}</a></p>
            </div>
            {kv(numbers(t, tool))}
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="arm-title">
        <div class="wrap">
          <div class="band__head"><h2 id="arm-title" class="t-h2">{t('On your arm', '装到你的机械臂上')}</h2></div>
          <div class="armnum">
            <div class="armnum__ctl">
              <div class="armnum__top"><h3 class="t-h3" id="ctl-title">{t('Enter in your controller', '填进控制器')}</h3>
                <fieldset class="units"><legend class="visually-hidden">{t('Unit of length', '长度单位')}</legend><label><input type="radio" name="unit" value="mm" checked><span>mm</span></label><label><input type="radio" name="unit" value="m"><span>m</span></label></fieldset></div>
              <dl class="kv" data-values>{values}</dl>
              <div class="armnum__copy"><button type="button" class="copybtn" data-copy-from="#ctl-plain">{t('Copy values', '复制数值')}</button><p>{t('Measured from the centre of the mount face, where the tool meets Basalt. Z points along the tool, away from the arm.', '从安装面中心量起，也就是工具和 Basalt 贴合的面。Z 轴沿工具方向，背离机械臂')}</p></div>
              <div class="visually-hidden plain" id="ctl-plain" aria-hidden="true">{plain}</div>
            </div>
            <div class="pay" data-pay data-mass="{kg(s['mass'])}"{f' data-press="{site["press"][1]}"' if heavy else ''}>
              <h3 class="t-h3">{t('Payload', '负载')}</h3>
              <p class="pay__arm" data-pay-arm hidden><span></span><a class="line-link" href="{t.url('arms/')}">{t('Change', '修改')}</a></p>
              <div class="field field--unit" data-pay-field hidden><label for="pay-kg">{t('Payload of your arm', '你的机械臂负载')}</label><input id="pay-kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-describedby="pay-hint" maxlength="8"><i>kg</i></div>
              <p class="field__hint" id="pay-hint" data-pay-hint hidden>{t('Enter a payload to see how much of it this tool takes.', '填入负载，就能看到这把工具占多少')}</p>
              <div class="pay__bar" data-pay-bar hidden aria-hidden="true"><i></i><span>0</span><span data-pay-end></span></div>
              <p class="pay__line" data-pay-weight hidden></p>
              <p class="pay__line" data-pay-press hidden></p>
              <p class="pay__note">{t.say('load')}</p>
              <a class="line-link" href="{t.url('arms/')}" data-pay-check>{t.say('check')}</a>
            </div>
          </div>
          <dl class="record record--three">
            <div><dt>{t('Mount', '接口')}</dt><dd>{t('Basalt. Press, twist 40°, lift', 'Basalt：按下，旋转 40°，抬起')}</dd></div>
            <div><dt>{t('Power', '供电')}</dt><dd>{t('24 V DC from Basalt, which gives a tool up to 3 A', '由 Basalt 提供 24 V 直流，最大 3 A')}</dd></div>
            <div><dt>{t('Bus', '总线')}</dt><dd>{t('CAN through Basalt, 1 Mbit/s', '经 Basalt 接入 CAN，1 Mbit/s')}</dd></div>
          </dl>
        </div>
      </section>

      <section class="band" aria-labelledby="get-title">
        <div class="wrap">
          <div class="band__head"><h2 id="get-title" class="t-h2">{t('How to get it', '怎么拿到它')}</h2></div>
          <div class="get">
            <ol class="steps">{''.join(f'<li><h3>{h}</h3><p>{p}</p></li>' for h, p in get)}</ol>
            <div class="get__ask">{ask(t, tool, 'btn btn--ink')}<p>{t.say('reply')}</p></div>
          </div>
        </div>
      </section>

      <section class="band" id="files" aria-labelledby="files-title">
        <div class="wrap files">
          <div class="band__head"><h2 id="files-title" class="t-h2">{t('Files', '文件')}</h2><p>{t('Load the description and the points before you have the tool. The address of each file stays the same.', '拿到工具之前，就可以先载入描述和点云。每个文件的地址保持不变')}</p></div>
          <div class="files__rows">
            <a class="rowlink" href="/toolplace/{slug}/tool.json" download="{slug}.json"><b>{t('Description', '描述')}</b><span>{t('Mass, limits, controls and the card, as the tool sends them.', '质量、限值、控制项和工具卡，与工具发出的内容一致')}</span><small>JSON{t(', ', '，')}{FILE_KB[slug][0]} KB</small></a>
            <a class="rowlink" href="/toolplace/{slug}/shape.ply" download="{slug}.ply"><b>{t('Shape', '外形')}</b><span>{t(f'{tool["points"]:,} points for collision checks.', f'{tool["points"]:,} 个点，用于碰撞检查')}</span><small>PLY{t(', ', '，')}{FILE_KB[slug][1]} KB</small></a>
            <button type="button" class="rowlink" data-print><b>{t('Data sheet', '规格页')}</b><span>{t('One page to print or save as PDF.', '一页，可打印或存为 PDF')}</span><small>A4</small></button>
            <p class="files__note">{t('Lengths are in metres. The origin is the centre of the mount face.', '长度单位是米，原点在安装面中心')}</p>
          </div>
        </div>
      </section>
      <p class="printfoot">ToolPlace · {here} · {t(f'revision {tool["revision"]} · changed {tool["changed"]}', f'第 {tool["revision"]} 版 · 更新于 {tool["changed"]}')}</p>
    </div>

    <section class="band band--more" aria-labelledby="more-title">
      <div class="wrap">
        <div class="headrow"><h2 id="more-title" class="t-h2">{t('More tools', '更多工具')}</h2><a class="line-link" href="{t.url()}#tools">{t('All tools', '全部工具')}</a></div>
        <div class="more">
          {(chr(10) + '          ').join(card(t, o) for o in others)}
        </div>
      </div>
    </section>
{need(t)}'''
    title = t(f'{name} for robot arms, {kg(s["mass"])} kg | ToolPlace', f'机械臂用{name}，{kg(s["mass"])} kg | ToolPlace')
    dims = f'{x[0]} × {x[1]} × {x[2]} mm'
    description = t(f'{t.of(tool["does"])} {kg(s["mass"])} kg, {dims}. ToolIF description, limits, 3D shape and files to download. Coming next.',
                    f'{t.of(tool["does"])}。{kg(s["mass"])} kg，{dims}。可查看 ToolIF 描述和限值，转动 3D 外形，下载文件。即将推出')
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
    head = (f'\n  <link rel="alternate" type="application/json" href="/toolplace/{slug}/tool.json" title="ToolPlace listing">'
            f'\n  <link rel="prefetch" as="script" href="/toolplace/model.mjs" data-module>')
    page(t, slug + '/', title, description, body, 'tool', ('/toolplace/toolplace.js', '/toolplace/tool.js'), ('tool',), f'/images/toolplace/og-{key}.jpg',
         [(name, f'{SITE}{t.tool(tool)}')], extra={'mainEntity': work}, head=head,
         image_alt=t(f'{name} on Basalt, {kg(s["mass"])} kg, {x[2]} mm long.', f'装在 Basalt 上的{name}，{kg(s["mass"])} kg，长 {x[2]} mm'))
