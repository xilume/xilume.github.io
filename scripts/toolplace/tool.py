"""One page per tool, with its drawing. The numbers come from toolif/tools.js."""
from html import escape

from .core import BY, GET, POSTER, ROOT, SITE, TOOLS, arm_select, card, img, kg, load_bar, mm, page, size, spec_table, steps
from .data import FILE_KB

KINDS = {'plane': ('flat face', '平面'), 'edge': ('edge', '刃口'), 'point': ('point', '点')}
PARTS = {'sole': '底板', 'blade': '刀刃', 'bit': '批头', 'lens': '镜头', 'tip': '胶嘴'}


def numbers(t, tool):
    s, x = tool['spec'], size(tool)
    site, com = s['site'], [mm(v) for v in s['com']]
    part = site['name'] if not t.zh else f'{PARTS[site["name"]]}（{site["name"]}）'
    kind = KINDS[site['kind']][1 if t.zh else 0]
    span = f' {mm(site["size"][0])} × {mm(site["size"][1])} mm' if site['kind'] == 'plane' and site.get('size') else f' {mm(site["size"][0])} mm' if site['kind'] == 'edge' else ''
    rows = [(t('Mass', '质量'), f'{kg(s["mass"])} kg'),
            (t('Size', '尺寸'), f'{x[0]} × {x[1]} × {x[2]} mm'),
            (t('Centre of mass', '质心'), t(f'{com[2]} mm from the mount face', f'距安装面 {com[2]} mm')),
            (t('Working part', '工作部位'), t(f'{part.capitalize()}, {kind}{span}', f'{part}，{kind}{span}'))]
    if site.get('press'):
        rows.append((t('Press', '压力'), f'{site["press"][0]}–{site["press"][1]} N'))
    if site.get('speed'):
        rows.append((t('Speed', '速度'), t(f'Up to {site["speed"]:g} m/s', f'最高 {site["speed"]:g} m/s')))
    if site.get('dwell'):
        rows.append((t('In one place', '单点停留'), t(f'Up to {site["dwell"]} s', f'最长 {site["dwell"]} s')))
    rows.append((t('Level', '等级'), t(f'{s["level"]}, actuating', f'{s["level"]}，带驱动')))
    return rows


def drawing(t, tool):
    """Two views with sizes, in millimetres. Long tools lie along the page, the iron stands."""
    key, length = tool['key'], tool['len']
    s, (dx, dy, dz) = tool['spec'], size(tool)
    com, site = mm(s['com'][2]), s['site']
    a = 'marker-start="url(#a)" marker-end="url(#a)"'
    label = lambda x, y, text, extra='': f'<text x="{x:g}" y="{y:g}"{extra}>{text}</text>'
    out = []
    if dy > dz:                                                   # wide and short: two upright views side by side
        wx, wy, gap, left, head = 124, 260, 46, 40, 26
        c1, c2 = left + wx / 2, left + wx + gap + wy / 2
        W, H = left + wx + gap + wy + 8, head + length + 40
        fs = W / 58
        for c, w, d, name in ((c1, wx, dx, f'{key}-line-x'), (c2, wy, dy, f'{key}-line-y')):
            out.append(f'<image href="/images/toolplace/{name}.webp" x="{c - w / 2:g}" y="{head - 8}" width="{w}" height="{length + 18}"/>')
            y = head + length + 17
            out.append(f'<path class="ext" d="M{c - d / 2:g} {head + length + 4}V{y + 4}M{c + d / 2:g} {head + length + 4}V{y + 4}"/><path class="dim" d="M{c - d / 2:g} {y}H{c + d / 2:g}" {a}/>' + label(c, y + fs * 1.25, f'{d} mm', ' text-anchor="middle"'))
            out.append(f'<path class="axis" d="M{c:g} {head - 14}V{head + length + 9}"/>')
        x = left - 18
        out.append(f'<path class="ext" d="M{x - 4} {head}H{c1 - dx / 2 - 3:g}M{x - 4} {head + length}H{c1 - dx / 2 - 3:g}"/><path class="dim" d="M{x} {head}V{head + length}" {a}/>')
        out.append(f'<text x="{x - 4:g}" y="{head + length / 2:g}" text-anchor="middle" transform="rotate(-90 {x - 4:g} {head + length / 2:g})">{length} mm</text>')
        half = mm(site['size'][1]) / 2
        out.append(f'<path class="work" d="M{c2 - half:g} {head + length + 0.6:g}H{c2 + half:g}"/><circle class="com" cx="{c2:g}" cy="{head + com}" r="2.6"/><circle class="com" cx="{c1:g}" cy="{head + com}" r="2.6"/>')
        out.append(f'<path class="lead" d="M{c1 + 5:g} {head + com}H{c1 + dx / 2 + 12:g}"/>' + label(c1 + dx / 2 + 14, head + com - fs * 0.2, t('Centre', '质心')) + label(c1 + dx / 2 + 14, head + com + fs * 1.0, f'{com} mm', ' class="soft"'))
    else:                                                         # long: two views, one under the other, mount at the left
        r, left, right, head = 30, 20, 30, 16
        W = left + length + right
        fs = W / 48
        lane = max(r, 24)
        head = fs * 2.4
        c1 = head + lane
        c2 = c1 + 2 * lane + fs * 1.6
        H = c2 + lane + fs * 4.2
        for c, name, d in ((c1, f'{key}-line-y', dy), (c2, f'{key}-line-x', dx)):
            out.append(f'<g transform="translate({left} {c:g}) rotate(-90)"><image href="/images/toolplace/{name}.webp" x="-44" y="-8" width="88" height="{length + 18}"/></g>')
            out.append(f'<path class="axis" d="M{left - 12} {c:g}H{left + length + 12}"/><circle class="com" cx="{left + com}" cy="{c:g}" r="{fs * 0.26:g}"/>')
        y = c2 + lane + fs * 1.5
        out.append(f'<path class="ext" d="M{left} {c2 + lane + 1:g}V{y + 3:g}M{left + length} {c2 + 4:g}V{y + 3:g}"/><path class="dim" d="M{left} {y:g}H{left + length}" {a}/>' + label(left + length / 2, y + fs * 1.3, f'{length} mm', ' text-anchor="middle"'))
        out.append(f'<path class="ext" d="M{left + com} {c1 - lane - fs * 0.5:g}V{c1:g}"/>' + label(left + com, c1 - lane - fs * 0.9, t(f'Centre of mass, {com} mm', f'质心，{com} mm'), ' text-anchor="middle"'))
        if site['kind'] == 'edge':
            z0, span, off = mm(site['at'][2]) - mm(site['size'][0]) / 2, mm(site['size'][0]), mm(site['at'][1])
            out.append(f'<path class="work" d="M{left + z0:g} {c1 + off:g}H{left + z0 + span:g}"/>')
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
    return f'''<div class="draw"><svg viewBox="0 0 {W:g} {H:.1f}" style="--fs:{fs:.2f}px" role="img" aria-label="{t(f'{name}, two views with sizes', f'{name}，两个方向的尺寸图')}"><defs><marker id="a" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="{fs * 0.62:.2f}" markerHeight="{fs * 0.62:.2f}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 1.6 9.6 5 0 8.4Z" fill="#4b566c"/></marker></defs>{''.join(out)}</svg></div>'''


def tool_page(t, tool):
    s, x, name = tool['spec'], size(tool), t.of(tool['name'])
    site, com = s['site'], s['com']
    facts = [(f'{kg(s["mass"])} kg', t('Mass', '质量')), (f'{x[0]} × {x[1]} × {x[2]} mm', t('Size', '尺寸'))]
    if site.get('press'):
        facts.append((f'{site["press"][0]}–{site["press"][1]} N', t('Press', '压力')))
    part = site['name'].capitalize() if not t.zh else PARTS[site['name']]
    states = [t('Description', '描述'), t('Shape', '外形'), t('Run on an arm', '上臂运行'), t('Clip', '实拍视频')]
    track = ''.join(f'<li{" class=\"is-done\"" if i < tool["steps"] else ""}>{n}</li>' for i, n in enumerate(states))
    text = ''.join(f'<div><dt>{k}</dt><dd>{escape(s["card"][k])}</dd></div>' for k in ('what', 'does', 'use', 'avoid', 'done', 'fail'))
    size_card = sum(len(v.encode()) for v in s['card'].values())
    others = [o for o in TOOLS if o is not tool]
    where = ','.join(f'{v:g}' for v in site['at'])
    centre = ','.join(f'{v:g}' for v in com)
    body = f'''
    <section class="tl" aria-labelledby="tl-title">
      <div class="wrap">
        <div class="tl__stage" data-model="{tool['key']}" data-turn="{tool['turn']}" data-w="{tool['w']}" data-h="{tool['h']}" data-len="{tool['len']}" data-front="{tool['front']}" data-shape="/toolplace/{tool['slug']}/shape.ply">
          <img class="tl__poster" src="/images/toolplace/{tool['key']}-poster.webp" width="{POSTER[tool['key']][0]}" height="{POSTER[tool['key']][1]}" style="--ar:{POSTER[tool['key']][0] / POSTER[tool['key']][1]:.4f}" alt="{escape(t.of(tool['alt']), quote=True)}" fetchpriority="high">
          <canvas tabindex="0" role="img" aria-label="{t(f'{name}, 3D model. Drag or use the arrow keys to turn it.', f'{name}的 3D 模型，拖动或用方向键转动')}"></canvas>
          <div class="tl__tags" aria-hidden="true">
            <div class="tl__tag" data-at="{centre}"><p><b>{t('Centre of mass', '质心')}</b><span>{t(f'{mm(com[2])} mm from the mount', f'距安装面 {mm(com[2])} mm')}</span></p></div>
            <div class="tl__tag" data-at="{where}"><p><b>{t('Working part', '工作部位')}</b><span>{part}{t(', ', '，')}{KINDS[site['kind']][1 if t.zh else 0]}</span></p></div>
          </div>
          <div class="tl__bar"><div class="flip flip--night" role="group" aria-label="{t('View', '视图')}"><button type="button" data-view="product" aria-pressed="true">{t('Product', '实物')}</button><button type="button" data-view="robot" aria-pressed="false">{t('Robot view', '机器人视角')}</button></div><span>{t('Drag to turn', '拖动旋转')}</span></div>
        </div>
        <div class="tl__info">
          <p class="trail"><a href="{t.url()}">ToolPlace</a><span>{t('By', '来自')} {tool['maker'] if not t.zh else '熙联迈'}</span></p>
          <h1 id="tl-title" class="t-display">{name}</h1>
          <p class="tl__does">{t.of(tool['does'])}</p>
          <ul class="facts">{''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in facts)}</ul>
          <div class="track"><p>{t('Coming next', '即将推出')}<span>{t(f'{tool["steps"]} of 4 steps done', f'4 步里完成了 {tool["steps"]} 步')}</span></p><ol>{track}</ol></div>
          <div class="actions"><a class="btn btn--light" href="{t.url('request/')}?tool={tool['key']}" data-take="{tool['key']}">{t('Request this tool', '我要这把工具')}</a><a class="line-link" href="#files">{t('Files', '文件')}</a></div>
        </div>
      </div>
    </section>

    <div class="sheet">
      <section class="band" aria-labelledby="reads-title">
        <div class="wrap">
          <div class="band__head"><h2 id="reads-title" class="t-h2">{t('What the robot reads', '机器人读到什么')}</h2><p>{t('This text is stored in the tool. The controls beside it are built from the same description, so you can try them here.', '左边的文字存在工具里，右边的控制项由同一份描述生成，可以直接试')}</p></div>
          <div class="reads">
            <dl class="card" lang="en">{text}</dl>
            <div class="live__panel" data-panel="{tool['key']}"><p class="live__none">{t('Controls need JavaScript', '控制项需要启用 JavaScript')}</p></div>
          </div>
          <p class="under"><span>{size_card} / 512 {t('bytes', '字节')}</span><span>ToolIF 1.0</span><a class="line-link" href="{t.p}/toolif/">{t('How ToolIF works', 'ToolIF 怎么工作')}</a></p>
        </div>
      </section>

      <section class="band" aria-labelledby="size-title">
        <div class="wrap">
          <div class="band__head"><h2 id="size-title" class="t-h2">{t('Size and limits', '尺寸与限制')}</h2></div>
          <div class="sized">
            {drawing(t, tool)}
            {spec_table(numbers(t, tool))}
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="arm-title">
        <div class="wrap">
          <div class="armline">
            <div><h2 id="arm-title" class="t-h2">{t('On your arm', '装在你的机械臂上')}</h2>{arm_select(t, 'arm', ' class="sel" aria-labelledby="arm-title"')}</div>
            <div><p class="armline__none" data-noarm>{t(f'This tool weighs {kg(s["mass"])} kg. Choose an arm to see how much of its payload that takes.', f'这把工具重 {kg(s["mass"])} kg，选一只机械臂，看它占多少负载')}</p>{load_bar(tool)}<p class="armline__none" data-witharm hidden>{t('Tool alone. Basalt and the work itself add to the load.', '只算工具本身，Basalt 和工件的重量要另外加上')}</p></div>
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="get-title">
        <div class="wrap get">
          <div class="band__head"><h2 id="get-title" class="t-h2">{t('How to get it', '怎么拿到它')}</h2><a class="btn btn--ink" href="{t.url('request/')}?tool={tool['key']}" data-take="{tool['key']}">{t('Request this tool', '我要这把工具')}</a></div>
          {steps(GET(t))}
        </div>
      </section>

      <section class="band" id="files" aria-labelledby="files-title">
        <div class="wrap get">
          <div class="band__head"><h2 id="files-title" class="t-h2">{t('Files', '文件')}</h2><p>{t('Load them into your planner or simulator before you have the tool.', '拿到工具之前，可以先放进规划或仿真软件')}</p></div>
          <div class="files">
            <a href="/toolplace/{tool['slug']}/tool.json" download="{tool['slug']}.json"><b>{t('Description', '描述')}</b><span>JSON, {FILE_KB[tool['slug']][0]} KB</span></a>
            <a href="/toolplace/{tool['slug']}/shape.ply" download="{tool['slug']}.ply"><b>{t('Shape', '外形')}</b><span>PLY, {t(f'{tool["points"]:,} points', f'{tool["points"]:,} 个点')}, {FILE_KB[tool['slug']][1]} KB</span></a>
          </div>
        </div>
      </section>
    </div>

    <section class="band" aria-labelledby="more-title">
      <div class="wrap">
        <div class="headrow"><h2 id="more-title" class="t-h2">{t('More tools', '其他工具')}</h2><a class="line-link" href="{t.url()}#tools">{t('All tools', '全部工具')}</a></div>
        <div class="more">
          {(chr(10) + '          ').join(card(t, o).replace(' wc--tall', '') for o in others)}
        </div>
      </div>
    </section>'''
    trail = [(name, f'{SITE}{t.tool(tool)}')]
    page(t, tool['slug'] + '/', t(f'{name} for robot arms | ToolPlace', f'机械臂用{name} | ToolPlace'),
         t(f'{t.of(tool["does"])} {kg(s["mass"])} kg, {x[2]} mm long. Read its ToolIF description, limits and controls, turn the 3D model, and request it from Xilume.',
           f'{t.of(tool["does"])}。{kg(s["mass"])} kg，长 {x[2]} mm。查看它的 ToolIF 描述、限制和控制项，转动 3D 模型，并向熙联迈提交需求'),
         body, 'tool', ('/toolif/tools.js', '/toolif/viewer.js', '/toolplace/toolplace.js', '/toolplace/model.mjs'), ('tool',), f'/images/toolplace/og-{tool["key"]}.jpg', trail)
