"""/toolplace/arms/: the arm check. Four values of an arm next to what Basalt needs, how much payload each tool uses,
and the table of arms with the data each maker publishes. The table also leaves as arms.csv and arms.json.
The page compares published numbers and promises nothing: the sentences of each row are in toolplace/arm.js."""
from html import escape
import csv
import io
import json
import re

from .core import ARMS, HERE, NB, ROOT, SITE, TOOLS, kg, page, top
from .forms import arm_rows

CHECKED = json.loads((HERE / 'arms.json').read_text(encoding='utf-8')).get('checked', '')          # the month of the check: 2026-12
MONTHS = 'January February March April May June July August September October November December'.split()
FLANGE = f'ISO 9409{NB}1{NB}50{NB}4{NB}M6'


def said(t, value):
    """A text of the list: one string, or one per language. None when the maker does not state it."""
    return value[t.key] if isinstance(value, dict) else value


def firm(text):
    """A designation does not break at its hyphens, and a number keeps its unit. XLArmRows.firm in toolplace/arm.js does the same."""
    text = escape(text)
    for loose, whole in ((r'(\d) (?=(?:V|A|kg|mm|N)\b)', r'\1&nbsp;'), (r'(\d) ([/×]) (?=M?\d)', r'\1&nbsp;\2&nbsp;'), (r'ISO (?=\d)', 'ISO&nbsp;')):
        text = re.sub(loose, whole, text)
    return text.replace('-', NB)


def flange_drawing(lettered=True):
    """The face of a flange: four threaded holes on a 50 mm circle. Only these two facts are lettered."""
    holes = [(100 + 60 * x, 100 + 60 * y) for x, y in ((0.7071, -0.7071), (-0.7071, -0.7071), (-0.7071, 0.7071), (0.7071, 0.7071))]
    dots = ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7.2"/>' for x, y in holes)
    threads = ''.join(f'<path d="M{x - 9.6:.1f} {y:.1f}a9.6 9.6 0 1 1 9.6 9.6"/>' for x, y in holes)
    line = '<path class="fl__dim" d="M40 100H160"/><path class="fl__tip" d="M40 100l10 -3.4v6.8zM160 100l-10 -3.4v6.8z"/>'
    if not lettered:
        return f'<svg viewBox="16 16 168 168" width="96" height="96" aria-hidden="true" focusable="false"><circle cx="100" cy="100" r="78"/><circle class="fl__ring" cx="100" cy="100" r="60"/>{dots}{line}</svg>'
    return f'''<svg viewBox="10 12 268 176" role="img" aria-labelledby="fl-alt"><title id="fl-alt">{{alt}}</title>
              <circle cx="100" cy="100" r="78"/>
              <g data-part="d"><circle class="fl__ring" cx="100" cy="100" r="60"/>{line}<text x="100" y="92" text-anchor="middle">50</text></g>
              <g data-part="n">{dots}</g>
              <g data-part="m"><g class="fl__thread">{threads}</g><path class="fl__dim" d="M{holes[0][0] + 7:.1f} {holes[0][1] - 7:.1f}L198 34h12"/><text x="216" y="39">4 × M6</text></g>
            </svg>'''


def arms(t):
    def host(u, maker):
        """The domain of a source, without its sub-domains, so that the link stays on one line. A page on a shared platform keeps its full name.
        A file on a storage service carries the name of the maker: the name of the service says nothing about the source."""
        name = re.sub(r'^www\.', '', u.split('/')[2])
        return maker if name.endswith('.storyblok.com') else name if name.endswith('.yuque.com') else '.'.join(name.split('.')[-2:])
    none = f'<span class="unsaid" title="{t("Not stated by the maker", "厂家未给出")}"><span aria-hidden="true">—</span><span class="visually-hidden">{t("Not stated by the maker", "厂家未给出")}</span></span>'
    makers = len({a['maker'] for a in ARMS})

    # ------------------------------------------------------------ the check
    help_ = f'<p class="armrow__help">{flange_drawing(False)}<span>{t("Measure across the hole circle and count the screws.", "量一下孔位圆的直径，数一数螺钉")} <a class="line-link" href="#flange">{t("What the designation means", "型号里的数字是什么意思")}</a></span></p>'
    finder = f'''<div class="finder" data-finder hidden>
              <div class="field"><label for="arm-find">{t('Find your arm', '找到你的机械臂')}</label><input id="arm-find" type="text" inputmode="search" enterkeyhint="search" maxlength="60" placeholder="{t('Maker or model', '厂商或型号')}" autocomplete="off" autocapitalize="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="arm-found" aria-autocomplete="list"><ul id="arm-found" class="finder__list" role="listbox" aria-label="{t('Arms that match', '符合的机械臂')}" hidden></ul></div>
              <p class="finder__say" data-finder-say>{t(f'{len(ARMS)} arms from {makers} makers, with the data each maker publishes.', f'{makers} 家厂商的 {len(ARMS)} 款机械臂，数据来自各家公开资料。')} <a class="line-link" href="#arms">{t('See the table', '查看对照表')}</a></p>
              <p class="finder__or">{t('Or enter the four values yourself', '或者自己填四项数据')}</p>
            </div>''' if ARMS else ''
    base = [('flange', t('Flange', '法兰'), f'<a href="#flange">{FLANGE}</a>'), ('supply', t('Supply', '供电'), t('24 V DC', '24 V 直流')), ('bus', t('Bus', '总线'), t(f'CAN or RS{NB}485', f'CAN 或 RS{NB}485')), ('', t('Space at the flange', '法兰处空间'), 'Ø70 × 31.5 mm')]
    states = '<dl class="kv" data-states>' + ''.join(f'<div{f""" data-row="{key}" """.rstrip() if key else ""}><dt>{name}</dt><dd>{value}</dd></div>' for key, name, value in base) + '</dl>'
    # the same four sentences as XLArmRows.needs in toolplace/arm.js, which adds the adapter plate when the hole pattern is another one
    needs = [t('Basalt, one per arm. Order by enquiry.', 'Basalt，每台机械臂一个，询价订购'),
             t('Power and bus from the arm’s tool connector to Basalt. We settle the cable with you.', '从机械臂工具接口到 Basalt 的供电和总线，电缆由我们和你一起确定'),
             t('A program on your controller or PC that speaks ToolIF. Ask us about it.', '控制器或电脑上支持 ToolIF 的程序，可以向我们咨询'),
             t('One tool module in each tool (coming next).', '每把工具里一个工具模块（即将推出）')]
    # the press force of a tool is a range with a floor and a ceiling; it is no demand on the arm
    press = lambda x: '–'.join(f'{v:g}' for v in x['spec']['site']['press']) if x['spec']['site'].get('press') else ''
    add = lambda x: (f'<span class="chips pays__add" data-add hidden><label><input type="checkbox" value="{x["slug"]}" aria-label="{escape(t(f"Add the {x["name"]["en"].lower()} to your request", f"把{x["name"]["zh"]}加到需求单"), quote=True)}">'
                     f'<span data-on="{t.say("in_request")}">{t("Add to request", "加到需求单")}</span></label></span>')
    loads = ''.join(f'<li data-slug="{x["slug"]}" data-mass="{kg(x["spec"]["mass"])}" data-press="{press(x)}"><a href="{t.tool(x)}">{t.of(x["name"])}</a><b>{kg(x["spec"]["mass"])} kg</b><div class="paybar" hidden><i></i></div><p hidden></p>{add(x)}</li>' for x in sorted(TOOLS, key=lambda x: x['len']))          # the wall's order: short to long
    check = f'''
      <section class="band" id="check" aria-labelledby="result-title">
        <div class="wrap chk">
          <form class="chk__in" data-check novalidate>
            <h2 class="visually-hidden">{t('Your arm', '你的机械臂')}</h2>
            {finder}
            {arm_rows(t, help=help_)}
            <p class="chk__clear" data-clear-row hidden><button type="reset" class="line-link" data-clear>{t('Clear', '清空')}</button></p>
            <noscript><p class="chk__note">{t('Turn on JavaScript to compare your values.', '启用 JavaScript 后可以对照你填的数据')}</p></noscript>
          </form>
          <div class="chk__out" data-result>
            <h2 id="result-title" class="t-h2" tabindex="-1">{t('On your arm', '装在你的机械臂上')}</h2>
            <p class="chk__lede" data-result-lede data-hand="{t('Your values next to what Basalt needs. We confirm them with you before you order.', '你填的数据和 Basalt&nbsp;的要求放在一起对照，下单前我们再和你确认')}" data-arm="{t('The maker’s published numbers next to what Basalt needs. We confirm them with you before you order.', '厂商公布的数据和 Basalt&nbsp;的要求放在一起对照，下单前我们再和你确认')}">{t('What Basalt needs from an arm.', 'Basalt 对机械臂的要求')}</p>
            <p class="chk__src" data-result-source hidden>{t('Source: ', '来源：')}<a rel="noopener"></a>{t('. Change anything that differs on your arm.', '，和你的机械臂不一样的地方可以改')}</p>
            {states}
            <h3>{t('What you need', '你需要的东西')}</h3>
            <ul class="needlist" data-needs>{''.join(f'<li>{n}</li>' for n in needs)}</ul>
            <h3>{t('Payload', '负载')}</h3>
            <ul class="pays" data-loads data-came="{t('The tool you were looking at', '你刚才看的工具')}">{loads}</ul>
            <p class="chk__note" data-pay-hint>{t('Enter a payload to see how much of it each tool uses.', '填入负载，就能看到每把工具占多少')}</p>
            <p class="chk__note">{t.say('load')}</p>
            <p class="chk__note">{t.say('diagram')}</p>
            <div class="actions"><a class="btn btn--ink" href="{t.url('request/')}" data-go>{t.say('request')}<b data-count hidden></b></a><a class="line-link" href="{t.p}/integration/#start">{t.say('discuss')}</a></div>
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
        small = lambda key: f'<small>{firm(said(t, a[key]))}</small>' if a.get(key) else ''          # note: to the payload. supply_note: what the maker adds to the current
        doc = f'<small>{firm(said(t, a["document"]))}</small>' if a.get('document') else ''
        pdf = ' (PDF)' if '.pdf' in a['source'].lower() or 'DocumentID' in a['source'] else ''
        keys = ''.join(f' data-{k}="{a[f"{k}_key"]}"' for k in ('flange', 'supply', 'bus') if a.get(f'{k}_key'))
        amps = f' data-amps="{a["supply_a"]:g}"' if a.get('supply_a') and a.get('supply_key') == '24' else ''
        rows += f'''
              <tr role="row" id="{a['id']}" data-name="{escape(name, quote=True)}" data-kg="{a['payload_kg']:g}" data-label="{escape(f'{maker} {a["model"]}', quote=True)}" data-words="{escape(words, quote=True)}"{keys}{amps}><th scope="row" role="rowheader"><b>{firm(a['model'])}</b><span>{escape(maker)}</span></th>{cell('kg', short[1], f'{a["payload_kg"]:g} kg', small('note'))}{cell('reach', short[2], mm)}{cell('flange', short[3], said(t, a['flange']))}{cell('supply', short[4], supply, small('supply_note'))}{cell('bus', short[5], said(t, a['bus']))}<td role="cell" data-col="source" data-label="{short[6]}"><div><a href="{escape(a['source'], quote=True)}" rel="noopener">{host(a['source'], a['maker'])}{pdf}</a>{doc}</div></td><td role="cell" data-col="use"><button type="button" class="btn btn--line" data-use aria-pressed="false" hidden>{t('Use this arm', '用这台机械臂')}</button></td></tr>'''
    year, month = (CHECKED.split('-') + ['1'])[:2] if CHECKED else ('', '1')
    when = t(f'{MONTHS[int(month) - 1]} {year}', f'{year} 年 {int(month)} 月')
    report = 'mailto:contact@xilume.co?subject=' + t('Arm%20table%3A%20a%20wrong%20number', '%E6%9C%BA%E6%A2%B0%E8%87%82%E5%AF%B9%E7%85%A7%E8%A1%A8%EF%BC%9A%E6%95%B0%E6%8D%AE%E6%9C%89%E8%AF%AF')
    table = f'''
      <section class="band" id="arms" aria-labelledby="arms-title">
        <div class="wrap">
          <div class="band__head"><h2 id="arms-title" class="t-h2">{t('Published arm data', '各家公布的数据')}</h2><p>{t('Copied from each maker. Pick a row to fill the check above.', '数据来自各家官网，点一行就能填好上面的核对')}</p></div>
          <div class="armbar" data-armbar hidden>
            <div class="field"><label class="visually-hidden" for="arm-filter">{t('Filter by maker or model', '按厂商或型号筛选')}</label><input id="arm-filter" type="text" inputmode="search" enterkeyhint="search" maxlength="60" placeholder="{t('Maker or model', '厂商或型号')}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
            <div class="chips" role="radiogroup" aria-label="{t('Show', '显示')}"><label><input type="radio" name="armshow" value="" checked><span>{t('All', '全部')}</span></label><label><input type="radio" name="armshow" value="f50"><span>{t('Flange 50 mm, 4 × M6', '法兰 50 mm，4 × M6')}</span></label><label><input type="radio" name="armshow" value="light"><span>{t('Payload up to 5 kg', '负载 5 kg 以内')}</span></label></div>
            <p class="armbar__n" role="status" data-arm-n>{t(f'{len(ARMS)} arms', f'{len(ARMS)} 款机械臂')}</p>
          </div>
          <table class="armtable" role="table" data-armtable>
            <caption class="visually-hidden">{t('Robot arms with the payload, reach, flange, supply and bus that each maker publishes', '各厂商公布的机械臂负载、臂展、法兰、供电和总线')}</caption>
            <thead role="rowgroup"><tr role="row">{''.join(f'<th scope="col" role="columnheader">{h}</th>' for h in heads)}<th scope="col" role="columnheader"><span class="visually-hidden">{t('Fill the check', '填入核对')}</span></th></tr></thead>
            <tbody role="rowgroup">{rows}
            </tbody>
          </table>
          <p class="armnone" data-arm-none hidden>{t('No arm matches. ', '没有符合的机械臂，可以')}<button type="button" class="line-link" data-arm-reset>{t('Clear the filter', '清除筛选')}</button>{t(', or ', '，或')}<a class="line-link" href="#check">{t('enter your arm’s four values above', '在上面直接填写四项数据')}</a>{t('.', '')}</p>
          <p class="armmore" data-arm-more hidden><button type="button" class="btn btn--line">{t(f'Show all {len(ARMS)} arms', f'显示全部 {len(ARMS)} 款机械臂')}</button></p>
          <div class="armfoot">
            <p>{t('Names belong to their owners. Being on this list does not mean that a maker endorses Xilume, or that a tool has been run on the arm.', '名称归各自所有者所有。出现在这张表里，不代表厂商认可熙联迈，也不代表有工具在这台机械臂上运行过')}</p>
            <p>{t(f'Figures are from each maker’s public data, checked in {when}. Check the maker’s current data sheet before you order.', f'数据来自各厂商公开资料，核对时间 {when}。下单前请以厂商最新规格书为准')}</p>
            <p>{t('Makers measure reach to different points, the wrist or the flange.', '各家量臂展的终点不同，有的量到手腕，有的量到法兰')}</p>
            <p class="armfoot__links"><a class="line-link" href="/toolplace/arms/arms.csv" download>{t('Arm table (CSV)', '机械臂对照表（CSV）')}</a><a class="line-link" href="/toolplace/arms/arms.json" download>{t('Arm table (JSON)', '机械臂对照表（JSON）')}</a><a class="line-link" href="{report}">{t('Report a wrong number', '报告数据有误')}</a></p>
          </div>
        </div>
      </section>''' if ARMS else ''

    # ------------------------------------------------------------ the page
    lede = t('Find your arm by name, or enter four values. You see its published numbers next to what Basalt needs, and how much payload each tool uses.', '按型号找到你的机械臂，或者填四项数据，就能把它的公开数据和 Basalt&nbsp;的要求放在一起对照，并看到每把工具占多少负载') if ARMS else t('Enter four values of your arm. You see them next to what Basalt needs, and how much payload each tool uses.', '填四项机械臂的数据，就能把它们和 Basalt 的要求放在一起对照，并看到每把工具占多少负载')
    body = top(t, t('Check your robot arm', '核对你的机械臂'), lede).replace('class="ptop"', 'class="ptop armtop"') + f'''

    <div class="sheet">{check}{flange}{table}
    </div>'''
    title = t('Check your robot arm: flange, power, payload | ToolPlace', '核对机械臂：法兰、末端供电与负载 | ToolPlace')
    description = t('Find your robot arm or enter its flange, wrist supply, bus and payload. See the published numbers next to what Basalt needs, and what each tool weighs.',
                    '按型号找到你的机械臂，或填写法兰、末端供电、末端总线和负载，把公开数据和 Basalt 的要求放在一起对照，并看到每把工具的质量')
    extra = {'mainEntity': {
        '@type': 'Dataset', 'name': t('Robot arm flange, supply, bus and payload as published by each maker', '各厂商公布的机械臂法兰、供电、总线和负载'),
        'description': t(f'{len(ARMS)} robot arms from {makers} makers: payload, reach, flange pattern, supply and bus at the flange, each with a link to the maker’s source. Checked in {when}.',
                         f'{makers} 家厂商的 {len(ARMS)} 款机械臂：负载、臂展、法兰孔位、法兰处的供电和总线，每一项都附厂商资料链接。核对时间 {when}'),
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
    columns = ['id', 'maker', 'maker_zh', 'model', 'also', 'payload_kg', 'payload_note', 'reach_mm', 'flange', 'flange_key', 'supply', 'supply_a', 'supply_note', 'supply_key', 'bus', 'bus_key', 'document', 'source', 'checked']
    out = io.StringIO(newline='')
    sheet = csv.writer(out, lineterminator='\r\n')
    sheet.writerow(columns)
    for a in ARMS:
        line = {**a, 'payload_note': a.get('note'), 'checked': CHECKED}
        sheet.writerow(['' if line.get(c) is None else f'{line[c]:g}' if isinstance(line[c], (int, float)) else en(line[c]) for c in columns])
    (folder / 'arms.csv').write_bytes(b'\xef\xbb\xbf' + out.getvalue().encode('utf-8'))          # the mark tells a spreadsheet program that this is UTF-8
    data = {'format': 'toolplace-arms/1',
            'about': 'Robot arm data as each maker publishes it. A text is one string, or one per language. null: the maker does not state it. maker_zh is the name of the maker in Chinese, also holds short names people search by. note belongs to the payload, supply_note to the current: for example which pins or which connector it is for. A row has these fields only where they are needed. reach_mm is measured to different points, the wrist or the flange. flange_key, supply_key and bus_key are the choices in the arm check; null leaves the choice to the reader. Being on this list does not mean that a maker endorses Xilume, or that a tool has been run on the arm.',
            'page': f'{SITE}/toolplace/arms/', 'checked': CHECKED, 'arms': ARMS}
    (folder / 'arms.json').write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
