"""The page of a maker's design, its card on the wall, and the note that stays when a design is taken down.
Everything shown comes from designs.values(). It is text from a stranger: every string passes e() before it reaches the page.
A value nobody stated has no row. Nothing here says what the tool can be mounted on: the pages show numbers."""
from datetime import date
from html import escape
from urllib.parse import quote

from . import designs
from .core import SETS, SITE, arm_line, ask, asked, kg, kv, marks, need, page
from .tool import LEVELS, MONTHS

UGC = 'rel="nofollow ugc noopener"'


def e(text):
    return escape(str(text), quote=True)


def day(t, iso):
    d = date.fromisoformat(iso)
    return t(f'{d.day} {MONTHS[d.month - 1]} {d.year}', f'{d.year} 年 {d.month} 月 {d.day} 日')


def picture(t, v, tone, extra=''):
    """The design as the robot reads it: points from the maker's own shape, at the scale of every other tool."""
    w, h = v['art']['sizes'][f'points-{tone}']
    return f'<img src="/toolplace/{v["slug"]}/points-{tone}.webp" width="{w}" height="{h}" alt="{e(t(v["name"] + " as points, mount on top.", v["name"] + "的点云外形，接口在上"))}"{extra} decoding="async">'


def controls(t, v):
    """Each control as data: its stored name in mono, in Chinese with its meaning in front where we know it."""
    lines = []
    for a in v['controls']:
        name = f'<code class="mono">{e(a["name"])}</code>'
        if t.zh and a['name'] in SETS:
            name = f'{SETS[a["name"]]} {name}'
        if a['kind'] == 'switch':
            lines.append(t(f'{name}, off or on', f'{name}，关或开'))
        elif 'max' in a:
            lines.append(f'{name}{t(", ", "，")}{a.get("min", 0):g}–{a["max"]:g} {e(a.get("unit", ""))}'.rstrip())
        else:
            lines.append(name)
    return '<br>'.join(lines)


def readings(t, v):
    return '<br>'.join(f'<code class="mono">{e(r["name"])}</code>' + (f'{t(", ", "，")}{e(r["unit"])}' if r.get('unit') else '') for r in v['readings'])


def numbers(t, d, v):
    rows = []
    if 'mass' in v:
        rows.append((t('Mass', '质量'), f'{kg(v["mass"])} kg'))
    if 'size' in v:
        rows.append((t('Size', '尺寸'), f'{" × ".join(map(str, v["size"]))} mm' + ('' if v['module'] else t(', without the tool module', '，不含工具模块'))))
    site = v.get('site') or {}
    if site.get('name'):
        rows.append((t('Working part', '工作部位'), e(site['name'][:1].upper() + site['name'][1:])))
    if 'press' in v:
        rows.append((t('Press force', '下压力'), f'{v["press"][0]:g}–{v["press"][1]:g} N'))
    if v['controls']:
        rows.append((t('Controls', '控制项'), controls(t, v)))
    if v['readings']:
        rows.append((t('Readings', '读数'), readings(t, v)))
    if 'amp' in v:
        rows.append((t('Current', '电流'), t(f'up to {v["amp"]:g} A', f'最大 {v["amp"]:g} A')))
    if 'level' in v:
        rows.append((t('Level', '等级'), f'{v["level"]}{t(", ", "，")}{LEVELS[v["level"]][1 if t.zh else 0]}'))
    if d['tool'].get('hazards'):
        words = e(d['tool']['hazards'])
        rows.append((t('Main hazards', '主要危险'), t(words, f'<span lang="en">{words}</span>')))
    return rows


def design_page(t, d):
    v = designs.values(d, t.zh)
    slug, name = v['slug'], e(v['name'])
    own = 'picture' in v
    if own:
        w, h = v['picture']
        hero = f'<figure class="dz__pic dz__pic--photo"><img src="/toolplace/{slug}/picture.webp" width="{w}" height="{h}" alt="{name}" fetchpriority="high" decoding="async"></figure>'
    elif 'art' in v:
        hero = f'<figure class="dz__pic">{picture(t, v, "night", " fetchpriority=\"high\"")}</figure>'
    else:
        hero = ''
    card = ''.join(f'<div><dt>{k}</dt><dd>{e(v["card"][k])}</dd></div>' for k in designs.CARD if v['card'].get(k))
    rows = numbers(t, d, v)
    licence = e(v.get('licence_name') or v['licence'])
    if 'licence_url' in v:
        licence = f'<a class="line-link" href="{e(v["licence_url"])}" {UGC}>{licence}</a>'
    maker = [(t('Designer', '设计者'), f'<a class="line-link" href="{e(v["maker_url"])}" {UGC}>{e(v["maker"])}</a>' if 'maker_url' in v else e(v['maker']))] if v['maker'] else []
    terms = maker + [(t('Files', '文件'), f'<a class="line-link" href="{e(v["design"])}" {UGC}>{e(v["host"])}</a>'),
             (t('Licence', '许可'), licence + (f'<br>{e(v["licence"])}' if 'licence_name' in v else '')),
             (t('Building it', '制作'), e(v['build'])),
             (t('Requests', '需求'), e(v['first']))]
    wrong = f'mailto:contact@xilume.co?subject={quote(t(f"ToolPlace {slug}: wrong number", f"ToolPlace {slug}：数据有误"))}'
    both = f'<div class="dz__points">{picture(t, v, "night", " loading=\"lazy\"")}</div>' if own and 'art' in v else ''
    body = f'''
    <section class="tl dz{'' if hero else ' dz--plain'}" aria-labelledby="tl-title">
      <div class="wrap">
        <div class="tl__info">
          <p class="trail"><a href="{t.url()}#tools" data-back>ToolPlace</a><span>{e(v['by'])}</span></p>
          <h1 id="tl-title" class="t-display">{name}</h1>
          <p class="tl__does">{e(v['does'])}</p>
          {f"""<ul class="facts">{''.join(f'<li><b>{e(a)}</b><span>{e(b)}</span></li>' for a, b in v['facts'])}</ul>""" if v['facts'] else ''}
          <div class="track">
            <p><b>{t('Community', '社区提供')}</b><span>{t('Design files are public', '设计文件已公开')}</span></p>
            <p class="track__now">{t.say('community')}</p>
          </div>
          <div class="actions"><a class="btn btn--light" href="{e(v['design'])}" {UGC}>{t('Open the design files', '打开设计文件')}</a>{ask(t, {'slug': slug}, 'btn btn--line')}</div>
        </div>
        {hero}
      </div>
    </section>

    <div class="sheet">'''
    if card:
        body += f'''
      <section class="band" aria-labelledby="reads-title">
        <div class="wrap">
          <div class="band__head"><h2 id="reads-title" class="t-h2">{t('What the robot reads', '机器人读到的内容')}</h2><p>{t('The maker wrote this text. A robot reads it when the tool is attached.', '这段文字由设计者撰写，装上工具后由机器人读取')}</p></div>
          <div class="{'tl-reads' if both else 'dz__card'}">
            <dl class="card" lang="en">{card}</dl>
            {both}
          </div>
          <p class="under"><span>{v['card_bytes']} / 512 {t('bytes', '字节')}</span><span>ToolIF 1.0</span><a class="line-link" href="{t.p}/toolif/">{t.say('how')}</a></p>
        </div>
      </section>'''
    if rows:
        body += f'''
      <section class="band" aria-labelledby="size-title">
        <div class="wrap">
          <div class="dz__two">
            <h2 id="size-title" class="t-h2">{t('Size and limits', '尺寸与限值')}</h2>
            <div>{kv(rows)}</div>
          </div>
          <p class="sized__risk">{t.say('risk')} <a class="line-link" href="{t.url('manual/')}#limits">{t('Safety in the Manual', '使用手册里的安全说明')}</a></p>
        </div>
      </section>'''
    body += f'''
      <section class="band" aria-labelledby="terms-title">
        <div class="wrap">
          <div class="dz__two">
            <h2 id="terms-title" class="t-h2">{t('Design and licence', '设计与许可')}</h2>
            <div>{kv(terms)}</div>
          </div>
        </div>
      </section>

      <section class="band" aria-labelledby="arm-title">
        <div class="wrap">
          <div class="dz__two">
            <h2 id="arm-title" class="t-h2">{t('On your arm', '装到你的机械臂上')}</h2>
            <div>
              <p>{t.say('basalt')}{t(' ', '。')}{t.say('module')}</p>
              <p>{t.say('load')}</p>
              <p>{arm_line(t)}</p>
            </div>
          </div>
        </div>
      </section>

      <section class="band" id="files" aria-labelledby="files-title">
        <div class="wrap">
          <div class="dz__two">
            <h2 id="files-title" class="t-h2">{t('Files for the robot', '给机器人的文件')}</h2>
            <div class="files__rows">
              <a class="rowlink" href="/toolplace/{slug}/tool.json" download="{slug}.json"><b>{t('Description', '描述')}</b><span>{t('Card, controls and limits, as the maker gave them.', '设计者提供的工具卡、控制项和限值')}</span><small>JSON</small></a>{f"""
              <a class="rowlink" href="/toolplace/{slug}/shape.ply" download="{slug}.ply"><b>{t('Shape', '外形')}</b><span>{t(f'{v["shape"]["points"]:,} points on the surface, in metres.', f'表面的 {v["shape"]["points"]:,} 个点，单位为米')}</span><small>PLY{t(', ', '，')}{v["shape"]["kb"]} KB</small></a>""" if 'shape' in v else ''}
            </div>
          </div>
          <p class="record">{e(v['by'])} · {t(f'Revision {v["revision"]}, {day(t, v["changed"])}', f'第 {v["revision"]} 版，{day(t, v["changed"])}')} · <a class="line-link" href="{wrong}">{t('Report a wrong number', '报告数据有误')}</a></p>
        </div>
      </section>
    </div>
{need(t)}'''
    mass = f', {kg(v["mass"])} kg' if 'mass' in v else ''
    title = t(f'{v["name"]} for robot arms{mass} | ToolPlace', f'机械臂用{v["name"]}{mass.replace(", ", "，")} | ToolPlace')
    description = t(f'{v["does"]} {v["by"]}. Design files, licence, limits and the text a robot reads.', f'{v["does"]}。{v["by"]}。设计文件、许可、限值和机器人读到的内容')
    work = {'@type': 'CreativeWork', 'name': v['name'], 'description': v['does'], 'dateModified': v['changed'], 'datePublished': v['listed'], 'version': str(v['revision']), 'sameAs': v['design'],
            **({'creditText': v['maker']} if v['maker'] else {}), **({'license': v['licence_url']} if 'licence_url' in v else {})}
    page(t, slug + '/', title, description, body, 'tool', ('/toolplace/toolplace.js',), ('tool', 'design'), '/images/toolplace/og.jpg',
         [(v['name'], f'{SITE}{t.url(slug + "/")}')], extra={'mainEntity': work},
         head=f'\n  <link rel="alternate" type="application/json" href="/toolplace/{slug}/tool.json" title="ToolPlace listing">')


def removed_page(t, r):
    """A design that was taken down keeps its address, so that a link to it says what happened. It names neither tool nor maker."""
    when = day(t, r['date'])
    body = f'''
    <section class="ptop" aria-labelledby="top-title">
      <div class="wrap">
        <h1 id="top-title" class="t-display">{t('This design was taken down', '这个设计已经下架')}</h1>
        <p>{t(f'It left ToolPlace on {when}.', f'下架日期：{when}')}</p>
        <div class="actions"><a class="btn btn--light" href="{t.url()}#tools">{t.say('find')}</a></div>
      </div>
    </section>'''
    page(t, r['slug'] + '/', t('Design taken down | ToolPlace', '设计已下架 | ToolPlace'), t('This design is no longer on ToolPlace.', '这个设计已经不在 ToolPlace 上'), body, 'tool', ('/toolplace/toolplace.js',), (), robots='noindex, follow')


def design_card(t, d, last=600):
    """The card on the wall: the same board and the same scale as every other tool."""
    v = designs.values(d, t.zh)
    art = ''
    if 'art' in v and v['art']['len'] <= last:
        w, h = v['art']['sizes']['points-day']
        art = f'<span class="twin"><img class="twin__a" src="/toolplace/{v["slug"]}/points-day.webp" width="{w}" height="{h}" alt="{e(v["alt"])}" loading="lazy" decoding="async"></span>'
    size = [f'<span>{kg(v["mass"])} kg</span>'] if 'mass' in v else []
    if 'size' in v:
        size.append(f'<span>{" × ".join(map(str, v["size"]))} mm</span>')
    return f'''<a class="wc" data-tool="{v['slug']}" data-maker data-words="{e(v['words'])}" href="{t.url(v['slug'] + '/')}">
              <div class="wc__board"><div aria-hidden="true">{marks(last)}</div>{art}</div>
              <div class="wc__text"><h3 class="t-h3">{e(v['name'])}</h3><small class="wc__state">{e(v['by'])}</small><p>{e(v['does'])}</p>{f'<p class="wc__nums">{"".join(size)}</p>' if size else ''}{f'<div class="load" data-mass="{kg(v["mass"])}" hidden><i></i><span></span></div>' if 'mass' in v else ''}{asked(t, {'slug': v['slug']})}</div>
            </a>'''
