"""/toolplace/arms/: the arm check. Four values of an arm, what it takes to put Basalt on it, how much payload each tool uses,
and the table of arms with the data each maker publishes. The table also leaves as arms.csv and arms.json."""
from html import escape
import csv
import io
import json
import re

from .core import ARMS, HERE, NB, ROOT, SITE, TOOLS, img, kg, kv, page, webp_size
from .forms import arm_rows

CHECKED = json.loads((HERE / 'arms.json').read_text(encoding='utf-8')).get('checked', '')          # the month of the check: 2026-12
MONTHS = 'January February March April May June July August September October November December'.split()
FLANGE = f'ISO 9409{NB}1{NB}50{NB}4{NB}M6'


def said(t, value):
    """A text of the list: one string, or one per language. None when the maker does not state it."""
    return value[t.key] if isinstance(value, dict) else value


def firm(text):
    """A designation does not break at its hyphens."""
    return escape(text).replace('-', NB)


def flange_drawing(lettered=True):
    """The face of a flange: four threaded holes on a 50 mm circle. Only these two facts are lettered."""
    holes = [(100 + 60 * x, 100 + 60 * y) for x, y in ((0.7071, -0.7071), (-0.7071, -0.7071), (-0.7071, 0.7071), (0.7071, 0.7071))]
    dots = ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7.2"/>' for x, y in holes)
    threads = ''.join(f'<path d="M{x - 9.6:.1f} {y:.1f}a9.6 9.6 0 1 1 9.6 9.6"/>' for x, y in holes)
    line = '<path class="fl__dim" d="M40 100H160"/><path class="fl__tip" d="M40 100l10 -3.4v6.8zM160 100l-10 -3.4v6.8z"/>'
    if not lettered:
        return f'<svg viewBox="16 16 168 168" width="64" height="64" aria-hidden="true" focusable="false"><circle cx="100" cy="100" r="78"/><circle class="fl__ring" cx="100" cy="100" r="60"/>{dots}{line}</svg>'
    return f'''<svg viewBox="10 12 268 176" role="img" aria-labelledby="fl-alt"><title id="fl-alt">{{alt}}</title>
              <circle cx="100" cy="100" r="78"/>
              <g data-part="d"><circle class="fl__ring" cx="100" cy="100" r="60"/>{line}<text x="100" y="92" text-anchor="middle">50</text></g>
              <g data-part="n">{dots}</g>
              <g data-part="m"><g class="fl__thread">{threads}</g><path class="fl__dim" d="M{holes[0][0] + 7:.1f} {holes[0][1] - 7:.1f}L198 34h12"/><text x="216" y="39">4 × M6</text></g>
            </svg>'''


def arms(t):
    def host(u):
        """The domain of a source, without its sub-domains, so that the link stays on one line. A page on a shared platform keeps its full name."""
        name = re.sub(r'^www\.', '', u.split('/')[2])
        return name if name.endswith('.yuque.com') else '.'.join(name.split('.')[-2:])
    none = f'<span class="unsaid" title="{t("Not stated by the maker", "厂家未给出")}"><span aria-hidden="true">—</span><span class="visually-hidden">{t("Not stated by the maker", "厂家未给出")}</span></span>'
    makers = len({a['maker'] for a in ARMS})

    # ------------------------------------------------------------ the check
    help_ = f'<p class="armrow__help">{flange_drawing(False)}<span>{t("Measure across the hole circle and count the screws.", "量一下孔位圆的直径，数一数螺钉")} <a class="line-link" href="#flange">{t("What the designation means", "法兰代号怎么读")}</a></span></p>'
    finder = f'''<div class="finder" data-finder hidden>
              <div class="field"><label for="arm-find">{t('Find your arm', '查找机械臂')}</label><input id="arm-find" type="text" inputmode="search" enterkeyhint="search" maxlength="60" placeholder="{t('Maker or model', '厂商或型号')}" autocomplete="off" autocapitalize="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="arm-found" aria-autocomplete="list"><ul id="arm-found" class="finder__list" role="listbox" aria-label="{t('Arms that match', '符合的机械臂')}" hidden></ul></div>
              <p class="finder__say" data-finder-say>{t(f'{len(ARMS)} arms from {makers} makers, with the data each maker publishes.', f'收录 {makers} 家厂商的 {len(ARMS)} 台机械臂，数据来自各家公开资料')} <a class="line-link" href="#arms">{t('See the table', '看对照表')}</a></p>
              <p class="finder__or">{t('Or enter the four values yourself', '也可以自己填这四项')}</p>
            </div>''' if ARMS else ''
    base = [('flange', t('Flange', '法兰'), f'<a href="#flange">{FLANGE}</a>'), ('supply', t('Supply', '供电'), t('24 V DC', '24 V 直流')), ('bus', t('Bus', '总线'), t(f'CAN or RS{NB}485', f'CAN 或 RS{NB}485')), ('', t('Basalt takes up', 'Basalt 占用空间'), 'Ø70 × 31.5 mm')]
    states = '<dl class="kv" data-states>' + ''.join(f'<div{f""" data-row="{key}" """.rstrip() if key else ""}><dt>{name}</dt><dd>{value}</dd></div>' for key, name, value in base) + '</dl>'
    press = lambda x: (x['spec']['site'].get('press') or [0, 0])[1]
    add = lambda x: (f'<span class="chips pays__add" data-add hidden><label><input type="checkbox" value="{x["slug"]}" aria-label="{escape(t(f"Add the {x["name"]["en"].lower()} to your request", f"把{x["name"]["zh"]}加入需求单"), quote=True)}">'
                     f'<span data-on="{t("In request", "已在需求单")}">{t("Add to request", "加入需求单")}</span></label></span>')
    loads = ''.join(f'<li data-slug="{x["slug"]}" data-mass="{kg(x["spec"]["mass"])}" data-press="{press(x)}"><a href="{t.tool(x)}">{t.of(x["name"])}</a><b>{kg(x["spec"]["mass"])} kg</b><div class="paybar" hidden><i></i></div><p hidden></p>{add(x)}</li>' for x in TOOLS)
    check = f'''
      <section class="band" id="check" aria-labelledby="result-title">
        <div class="wrap chk">
          <div class="chk__in" data-check hidden>
            <h2 class="visually-hidden">{t('Your arm', '你的机械臂')}</h2>
            {finder}
            {arm_rows(t, help=help_)}
            <p class="chk__clear"><button type="button" class="line-link" data-clear>{t('Clear', '清空')}</button></p>
          </div>
          <div class="chk__out" data-result>
            <h2 id="result-title" class="t-h2" tabindex="-1">{t('On your arm', '装在你的机械臂上')}</h2>
            <p class="chk__lede" data-result-arm hidden>{t('This compares published numbers. Nothing was mounted to produce it.', '这里只对照公开数据，没有实际安装过')}</p>
            <p class="chk__lede" data-result-lede>{t('What Basalt needs from an arm.', 'Basalt 对机械臂的要求')}</p>
            {states}
            <h3>{t('What you need', '需要准备')}</h3>
            <ul class="needlist" data-needs><li>{t('Basalt, one per arm', 'Basalt，每台机械臂一个')}</li><li>{t('One tool module in each tool (coming next)', '每把工具里一个工具模块（即将推出）')}</li></ul>
            <div class="actions"><a class="btn btn--ink" href="{t.url('request/')}" data-go>{t.say('request')}<b data-count hidden></b></a><a class="line-link" href="{t.p}/integration/#start">{t.say('discuss')}</a></div>
            <h3>{t('Payload', '负载')}</h3>
            <ul class="pays" data-loads data-came="{t('The tool you were looking at', '你刚才看的工具')}">{loads}</ul>
            <p class="chk__note" data-pay-hint>{t('Enter a payload to see how much of it each tool uses.', '填入负载，就能看到每把工具占多少')}</p>
            <p class="chk__note">{t('A press limit is a force: the arm must be able to push with it at the tool point. Makers publish payload for a load close to the flange, so for a long tool check the load diagram in your arm’s manual.', '下压上限是力，机械臂要能在工具末端推出这个力。厂家公布的负载按重物靠近法兰计算，工具较长时请对照机械臂手册里的负载图')}</p>
            <p class="visually-hidden" role="status" data-said></p>
          </div>
        </div>
      </section>'''

    # ------------------------------------------------------------ the flange
    part = lambda key, text: f'<span data-part="{key}">{text}</span>'
    parts = [('d', '50', t('diameter of the hole circle in mm', '孔所在圆的直径，单位 mm')), ('n', '4', t('number of holes', '孔的数量')), ('m', 'M6', t('thread of the holes', '孔的螺纹规格'))]
    flange = f'''
      <section class="band" id="flange" aria-labelledby="flange-title">
        <div class="wrap fl" data-flange>
          <div class="fl__draw">{flange_drawing().replace('{alt}', t('The face of a flange: four threaded M6 holes on a 50 mm circle.', '法兰端面：50 mm 的圆周上有四个 M6 螺纹孔'))}</div>
          <div class="fl__text">
            <h2 id="flange-title" class="t-h2">ISO 9409{NB}1{NB}{part('d', '50')}{NB}{part('n', '4')}{NB}{part('m', 'M6')}</h2>
            <p>{t('Four M6 threaded holes sit on a 50 mm circle. Basalt bolts to this pattern.', '50 mm 的圆周上有四个 M6 螺纹孔，Basalt 就装在这种法兰上')}</p>
            <ul class="fl__parts">{''.join(f'<li><button type="button" data-part="{k}" aria-pressed="false"><b>{a}</b><span>{b}</span></button></li>' for k, a, b in parts)}</ul>
            <p><a class="line-link" href="{t.url('manual/')}#mount">{t('How to mount and connect Basalt', '怎样安装和接线')}</a></p>
          </div>
        </div>
      </section>'''

    # ------------------------------------------------------------ the table
    rows = ''
    heads = [t('Arm', '机械臂'), t('Payload', '负载'), t('Reach', '臂展'), t('Flange', '法兰'), t('Supply at the flange', '法兰处供电'), t('Bus at the flange', '法兰处总线'), t('Source', '来源')]
    short = [heads[0], heads[1], heads[2], heads[3], t('Supply', '供电'), t('Bus', '总线'), heads[6]]          # beside a value, when each arm is a block
    for a in ARMS:
        name = f'{a["maker"]} {a["model"]}'
        maker = f'{a["maker"]} {a["maker_zh"]}' if t.zh and a.get('maker_zh') else a['maker']
        words = ' '.join(x for x in (name, a.get('maker_zh'), a.get('also')) if x).lower()          # what the search finds this arm by, in both languages
        mm = f'{int(a["reach_mm"] + 0.5)} mm'          # whole millimetres here; the files keep the figure of the maker
        supply = said(t, a['supply'])
        if supply and a.get('supply_a'):
            supply += t(f', {a["supply_a"]:g} A', f'，{a["supply_a"]:g} A')
        cell = lambda col, head, value, extra='': f'<td role="cell" data-col="{col}" data-label="{head}"><div>{firm(value) if value else none}{extra}</div></td>'
        note = f'<small>{escape(said(t, a["note"]))}</small>' if a.get('note') else ''
        doc = f'<small>{firm(said(t, a["document"]))}</small>' if a.get('document') else ''
        pdf = ' (PDF)' if '.pdf' in a['source'].lower() or 'DocumentID' in a['source'] else ''
        keys = ''.join(f' data-{k}="{a[f"{k}_key"]}"' for k in ('flange', 'supply', 'bus') if a.get(f'{k}_key'))
        amps = f' data-amps="{a["supply_a"]:g}"' if a.get('supply_a') and a.get('supply_key') == '24' else ''
        rows += f'''
              <tr role="row" id="{a['id']}" data-name="{escape(name, quote=True)}" data-kg="{a['payload_kg']:g}" data-label="{escape(f'{maker} {a["model"]}', quote=True)}" data-words="{escape(words, quote=True)}"{keys}{amps}><th scope="row" role="rowheader"><b>{firm(a['model'])}</b><span>{escape(maker)}</span></th>{cell('kg', short[1], f'{a["payload_kg"]:g} kg', note)}{cell('reach', short[2], mm)}{cell('flange', short[3], said(t, a['flange']))}{cell('supply', short[4], supply)}{cell('bus', short[5], said(t, a['bus']))}<td role="cell" data-col="source" data-label="{short[6]}"><div><a href="{escape(a['source'], quote=True)}" rel="noopener">{host(a['source'])}{pdf}</a>{doc}</div></td><td role="cell" data-col="use"><button type="button" class="btn btn--line" data-use aria-pressed="false" hidden>{t('Use this arm', '用这台机械臂')}</button></td></tr>'''
    year, month = (CHECKED.split('-') + ['1'])[:2] if CHECKED else ('', '1')
    when = t(f'{MONTHS[int(month) - 1]} {year}', f'{year} 年 {int(month)} 月')
    report = 'mailto:contact@xilume.co?subject=' + t('Arm%20table%3A%20a%20wrong%20number', '%E6%9C%BA%E6%A2%B0%E8%87%82%E5%AF%B9%E7%85%A7%E8%A1%A8%EF%BC%9A%E6%95%B0%E6%8D%AE%E6%9C%89%E8%AF%AF')
    table = f'''
      <section class="band" id="arms" aria-labelledby="arms-title">
        <div class="wrap">
          <div class="band__head"><h2 id="arms-title" class="t-h2">{t('Published arm data', '各家公布的数据')}</h2><p>{t('Copied from each maker. “Use this arm” fills the check above.', '数据抄自各厂商的公开资料，点“用这台机械臂”，上面的四项就填好了')}</p></div>
          <div class="armbar" data-armbar hidden>
            <div class="field"><label class="visually-hidden" for="arm-filter">{t('Filter by maker or model', '按厂商或型号筛选')}</label><input id="arm-filter" type="text" inputmode="search" enterkeyhint="search" maxlength="60" placeholder="{t('Filter the table', '筛选表格')}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
            <div class="chips" role="radiogroup" aria-label="{t('Show', '显示')}"><label><input type="radio" name="armshow" value="" checked><span>{t('All', '全部')}</span></label><label><input type="radio" name="armshow" value="same"><span>{t('Same flange pattern as Basalt', '法兰孔位与 Basalt 相同')}</span></label><label><input type="radio" name="armshow" value="light"><span>{t('Payload up to 5 kg', '负载 5 kg 以内')}</span></label></div>
            <p class="armbar__n" role="status" data-arm-n>{t(f'{len(ARMS)} arms', f'{len(ARMS)} 台机械臂')}</p>
          </div>
          <table class="armtable" role="table" data-armtable>
            <caption class="visually-hidden">{t('Robot arms with the payload, reach, flange, supply and bus that each maker publishes', '各厂商公布的机械臂负载、臂展、法兰、供电和总线')}</caption>
            <thead role="rowgroup"><tr role="row">{''.join(f'<th scope="col" role="columnheader">{h}</th>' for h in heads)}<th scope="col" role="columnheader"><span class="visually-hidden">{t('Fill the check', '填入核对')}</span></th></tr></thead>
            <tbody role="rowgroup">{rows}
            </tbody>
          </table>
          <p class="armnone" data-arm-none hidden>{t('No arm matches. ', '没有符合的机械臂，可以')}<button type="button" class="line-link" data-arm-reset>{t('Clear the filter', '清除筛选')}</button>{t(', or ', '，或')}<a class="line-link" href="#check">{t('enter your arm’s four values above', '在上面直接填写四项数据')}</a>{t('. We look the arm up when your request comes in.', '，收到需求后我们来查这台机械臂')}</p>
          <p class="armmore" data-arm-more hidden><button type="button" class="btn btn--line">{t(f'Show all {len(ARMS)} arms', f'显示全部 {len(ARMS)} 台机械臂')}</button></p>
          <div class="armfoot">
            <p>{t(f'Figures are from each maker’s public data, checked in {when}. Check the maker’s current data sheet before you order.', f'数据来自各厂商公开资料，核对时间 {when}。下单前请以厂商最新规格书为准')}</p>
            <p>{t('Being on this list is no endorsement by a maker or by Xilume. Names belong to their owners.', '列在这里不代表厂商或熙联迈的认可，名称归各自所有者')}</p>
            <p class="armfoot__links"><a class="line-link" href="/toolplace/arms/arms.csv" download>{t('Arm table (CSV)', '机械臂对照表（CSV）')}</a><a class="line-link" href="/toolplace/arms/arms.json" download>{t('Arm table (JSON)', '机械臂对照表（JSON）')}</a><a class="line-link" href="{report}">{t('Report a wrong number', '报告数据有误')}</a></p>
          </div>
        </div>
      </section>''' if ARMS else ''

    # ------------------------------------------------------------ the page
    sizes = {k: webp_size(ROOT / 'images' / 'toolplace' / f'arm-{k}-night.webp') for k in ('desk', 'cobot', 'scara', 'mobile')}
    row = ''.join(img(f'arm-{k}-night', *sizes[k], '', f' style="--w:{sizes[k][0]}"' + (' fetchpriority="high"' if k == 'cobot' else '')) for k in sizes)
    lede = t('Find your arm by name, or enter four things about it. You see what it takes to put Basalt on it, and how much payload each tool uses.', '按名称找到你的机械臂，或者填四项数据，就能看到装上 Basalt 需要什么，以及每把工具占多少负载') if ARMS else t('Enter four things about your arm. You see what it takes to put Basalt on it, and how much payload each tool uses.', '填四项机械臂的数据，就能看到装上 Basalt 需要什么，以及每把工具占多少负载')
    body = f'''
    <section class="ptop armtop" aria-labelledby="top-title">
      <div class="wrap">
        <div><h1 id="top-title" class="t-display">{t('Robot arms', '机械臂')}</h1>
        <p>{lede}</p></div>
        <div class="armtop__row" role="img" aria-label="{t('Four kinds of robot arm, each with Basalt on its flange.', '四种机械臂，法兰上都装着 Basalt')}">{row}</div>
      </div>
    </section>

    <div class="sheet">{check}{flange}{table}
    </div>'''
    title = t('Check your robot arm: flange, wrist power, payload | ToolPlace', '核对机械臂：法兰、末端供电与负载 | ToolPlace')
    description = t('Enter the flange, wrist supply, wrist bus and payload of your robot arm. See what it takes to put Basalt on it and how much payload each tool uses.',
                    '填写机械臂的法兰、末端供电、末端总线和负载，就能看到装上 Basalt 需要什么，以及每把工具占多少负载')
    extra = {'mainEntity': {
        '@type': 'Dataset', 'name': t('Robot arm flange, supply, bus and payload as published by each maker', '各厂商公布的机械臂法兰、供电、总线和负载'),
        'description': t(f'{len(ARMS)} robot arms from {makers} makers: payload, reach, flange pattern, supply and bus at the flange, each with a link to the maker’s source. Checked in {when}.',
                         f'{makers} 家厂商的 {len(ARMS)} 台机械臂：负载、臂展、法兰孔位、法兰处的供电和总线，每一项都附厂商资料链接。核对时间 {when}'),
        'creator': {'@type': 'Organization', 'name': 'Xilume', 'url': SITE + '/'}, 'dateModified': CHECKED, 'isAccessibleForFree': True,
        'distribution': [{'@type': 'DataDownload', 'encodingFormat': 'text/csv', 'contentUrl': f'{SITE}/toolplace/arms/arms.csv'},
                         {'@type': 'DataDownload', 'encodingFormat': 'application/json', 'contentUrl': f'{SITE}/toolplace/arms/arms.json'}]}} if ARMS else None
    head = '\n  <link rel="alternate" type="application/json" href="/toolplace/arms/arms.json" title="Robot arm data">' if ARMS else ''
    page(t, 'arms/', title, description, body, 'arms', ('/toolplace/toolplace.js', '/toolplace/arm.js', '/toolplace/arms.js'), ('arms',),
         trail=[(t('Robot arms', '机械臂'), SITE + t.url('arms/'))], extra=extra, head=head)
    if ARMS and not t.zh:
        files(ROOT / 'toolplace' / 'arms')


def files(folder):
    """The table for a spreadsheet and for a program. One copy, under the English address."""
    en = lambda v: v['en'] if isinstance(v, dict) else v
    columns = ['id', 'maker', 'maker_zh', 'model', 'also', 'payload_kg', 'payload_note', 'reach_mm', 'flange', 'flange_key', 'supply', 'supply_a', 'supply_key', 'bus', 'bus_key', 'document', 'source', 'checked']
    out = io.StringIO(newline='')
    sheet = csv.writer(out, lineterminator='\r\n')
    sheet.writerow(columns)
    for a in ARMS:
        line = {**a, 'payload_note': a.get('note'), 'checked': CHECKED}
        sheet.writerow(['' if line.get(c) is None else f'{line[c]:g}' if isinstance(line[c], (int, float)) else en(line[c]) for c in columns])
    (folder / 'arms.csv').write_bytes(b'\xef\xbb\xbf' + out.getvalue().encode('utf-8'))          # the mark tells a spreadsheet program that this is UTF-8
    data = {'format': 'toolplace-arms/1',
            'about': 'Robot arm data as each maker publishes it. A text is one string, or one per language. null: the maker does not state it. maker_zh is the name of the maker in Chinese, also holds short names people search by. flange_key, supply_key and bus_key are the choices in the arm check; null leaves the choice to the reader. Being on this list is no endorsement by a maker or by Xilume.',
            'page': f'{SITE}/toolplace/arms/', 'checked': CHECKED, 'arms': ARMS}
    (folder / 'arms.json').write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
