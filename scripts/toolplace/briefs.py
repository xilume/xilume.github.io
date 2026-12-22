"""/toolplace/briefs/: tools that nobody has built yet."""
from .core import BRIEFS, SITE, closing, img, page, spec_table, top

def briefs(t):
    level = {0: t('0, passive', '0，无源'), 1: t('1, sensing', '1，传感'), 2: t('2, actuating', '2，带驱动')}
    rows = ''
    for b in BRIEFS:
        name = t.of(b['name'])
        table = [(t('Level', '等级'), level[b['level']]), (t('Controls', '控制'), t.of(b['controls'])), (t('Readings', '读数'), t.of(b['readings'])), (t('Working part', '工作部位'), t.of(b['working'])), (t('Mount', '接口'), 'Basalt')]
        rows += f'''
          <article class="brief" id="{b['slug']}">
            <div class="brief__art" style="--side:{b['side']}">{img(f"{b['key']}-day", round(b['side'] * 6.4), round((b['len'] + 18) * 3.2), t(f'Line drawing of a {name.lower()} for a robot arm.', f'机械臂用{name}的线稿'), ' loading="lazy"')}</div>
            <div class="brief__body"><h2>{name}</h2><p>{t.of(b['does'])}</p><div class="actions"><a class="btn btn--ink" href="{t.url('publish/')}?brief={b['key']}">{t('Design this tool', '我来设计')}</a><a class="line-link" href="{t.url('request/')}?tool={b['key']}" data-take="{b['key']}">{t('I need this tool', '我需要它')}</a></div></div>
            {spec_table(table)}
          </article>'''
    body = top(t, t('Open briefs', '公开征集'), t('Six tools that robot arms need next. None of them is built yet, so the design is still open.', '机械臂接下来需要的六把工具，都还没有做出来，设计方案等你来定')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Briefs', '征集列表')}">
        <div class="wrap">{rows}
        </div>
      </section>
    </div>''' + closing(t, t('Is your tool not here?', '这里没有你要的工具？'), f'<a class="btn btn--light" href="{t.url("request/")}">{t("Describe the job", "描述这个任务")}</a><a class="line-link" href="{t.url("publish/")}">{t("Publish your own design", "发布你自己的设计")}</a>')
    page(t, 'briefs/', t('Open tool briefs for robot arms | ToolPlace', '机械臂工具公开征集 | ToolPlace'),
         t('Six tools that robot arms need next: gripper, suction cup, soldering iron, pipette, kitchen turner and brush. Design one, or tell Xilume that you need it.',
           '机械臂接下来需要的六把工具：夹爪、吸盘、电烙铁、移液器、锅铲和刷子。你可以来设计，也可以告诉熙联迈你需要它'),
         body, 'briefs', ('/toolplace/toolplace.js',), ('briefs',), trail=[(t('Open briefs', '公开征集'), SITE + t.url('briefs/'))])
