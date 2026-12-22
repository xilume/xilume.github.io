"""/toolplace/briefs/: six tools that are wanted, what the mount gives each of them, and the way to start."""
from .core import BRIEFS, SITE, ask, img, kv, need, page
from .manual import joined, module_figure, mount_rows


def drawing(b, tone, alt=''):
    """A brief as a line drawing. The mount face is 8 mm below the top edge of the picture; the page hangs it from a line there."""
    return img(f"{b['key']}-{tone}", round(b['side'] * 6.4), round((b['len'] + 18) * 3.2), alt, ' loading="lazy"')


def briefs(t):
    level = {n: f'<a href="{t.url("manual/")}#level">{words}</a>' for n, words in enumerate((t('0, passive', '0，无源'), t('1, sensing', '1，可读数'), t('2, actuating', '2，可控制')))}
    here = SITE + t.url('briefs/')
    title = t('Open briefs', '公开征集')
    scale = lambda b: f'style="--side:{b["side"]};--len:{b["len"]}"'

    # a small screen shows the drawings in the rows only. They are lazy, so it does not load these
    hang = ''.join(f'<a href="#{b["slug"]}" {scale(b)}><i>{drawing(b, "night")}</i><span>{t.of(b["name"])}</span></a>' for b in BRIEFS)
    rows = ''
    for b in BRIEFS:
        slug, name = b['slug'], t.of(b['name'])
        facts = kv([(t('Level', '等级'), level[b['level']]), (t('Controls', '控制项'), t.of(b['controls'])), (t('Readings', '读数'), t.of(b['readings'])), (t('Working part', '工作部位'), t.of(b['working'])), (t('Mount', '接口'), 'Basalt')])
        rows += f'''
          <article class="brief" id="{slug}" aria-labelledby="{slug}-t" {scale(b)}>
            <div class="brief__art">{drawing(b, 'day', t(f'Line drawing of a {name.lower()} for a robot arm.', f'机械臂用{name}的线稿'))}</div>
            <div class="brief__text"><h2 id="{slug}-t">{name}</h2><p>{t.of(b['does'])}</p><div class="actions"><a class="btn btn--ink" href="{t.url('publish/')}?brief={slug}">{t.say('design')}</a>{ask(t, b, 'line-link')}</div></div>
            <details class="brief__needs"><summary>{t('What it needs', '它需要什么')}</summary>{facts}</details>
            <button type="button" class="copybtn" data-copy="{here}#{slug}" aria-describedby="{slug}-t">{t('Copy link', '复制链接')}</button>
          </article>'''
    body = f'''
    <section class="ptop bf-top" aria-labelledby="top-title">
      <div class="wrap">
        <div>
          <h1 id="top-title" class="t-display">{title}</h1>
          <p>{t('Six tools we want on ToolPlace next. None of them is designed for Basalt yet.', '我们希望接下来上架的六种末端工具，目前都还没有按 Basalt 接口做的设计')}</p>
        </div>
        <nav class="hang" aria-label="{t('The six briefs', '六项征集')}">{hang}</nav>
      </div>
    </section>

    <div class="sheet">
      <section class="band bf-band" aria-labelledby="gives-t">
        <div class="wrap bf-gives">
          <div>
            <h2 id="gives-t">{t('What the mount gives you', '底座能提供什么')}</h2>
            <p>{t('Every tool is built around the same tool module, which is coming next.', '每把工具都围绕同一个工具模块来做，工具模块即将推出')}</p>
            {kv(mount_rows(t))}
            <p class="under"><a class="line-link" href="{t.url('manual/')}#stack">{t('The maker&#8217;s part of the Manual', '手册里做工具的部分')}</a></p>
          </div>
          <div class="leadcard">{module_figure(t)}</div>
        </div>
      </section>
      <section class="band" aria-label="{t('Briefs', '征集列表')}">
        <div class="wrap bf-list">{rows}
        </div>
      </section>
    </div>''' + need(t)
    listed = {'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(BRIEFS), 'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': t.of(b['name']), 'url': f'{here}#{b["slug"]}'} for i, b in enumerate(BRIEFS, 1)]}}
    page(t, 'briefs/', t('Open briefs: six end effectors wanted | ToolPlace', '公开征集：六种机械臂末端工具 | ToolPlace'),
         t('Six end effectors wanted on ToolPlace: gripper, suction cup, soldering iron, pipette, kitchen turner and brush. Design one, or request it.',
           'ToolPlace 征集六种末端工具：夹爪、吸盘、电烙铁、移液器、锅铲和刷子。你可以来设计，也可以提交需求'),
         joined(body), 'briefs', ('/toolplace/toolplace.js',), ('leadfig', 'briefs'), trail=[(title, here)], extra=listed)
