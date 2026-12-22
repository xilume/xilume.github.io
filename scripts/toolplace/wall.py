"""/toolplace/: the first screen, the wall of tools, open briefs, how it works and the two sides."""
from html import escape

from .core import BRIEFS, BY, CATALOG, TOOLS, arm_select, card, img, kg, page, rail, twin

def home(t):
    order = ['iron', 'torch', 'glue', 'driver', 'knife']
    hero = ''.join(f'''
      <a class="ht" data-tool="{k}" href="{t.tool(BY[k])}">{twin(BY[k], 'night', '', True)}{img('basalt-night', 282, 131, '', ' class="ht__base"')}{img('wrist-night', 282, 259, '', ' class="ht__wrist"')}<span class="ht__name"><b>{t.of(BY[k]['name'])}</b><span>{kg(BY[k]['spec']['mass'])} kg</span></span></a>''' for k in order)
    jobs = ''.join(f'<button type="button" data-job="{j}" aria-pressed="false">{j}</button>' for j in CATALOG['jobs'][t.key])
    cards = '\n            '.join(card(t, tool, i < 2) for i, tool in enumerate(TOOLS))
    path = [
        ('driver-line-night', t('Design', '设计'), t('A maker shares the files and picks a licence.', '作者公开文件，并选定许可证')),
        ('driver-points-night', t('Description', '描述'), t('Xilume writes the ToolIF description: shape, limits and controls.', '熙联迈写好 ToolIF 描述，包括外形、限制和控制项')),
        ('driver-night', t('Build', '制作'), t('The maker, a workshop or your own team builds it.', '由作者、加工厂或你自己的团队做出来')),
        ('driver-night', t('Mount', '装上'), t('Press, twist 40° and lift. The robot reads the description and uses the tool.', '按下、旋转 40°、抬起，机器人读到描述后就能使用')),
    ]
    states = ''.join(f'''
          <li><div class="path__art">{img(name, 282, 810, '', ' class="path__tool" loading="lazy"')}{(img('basalt-night', 282, 131, '', ' class="path__base" loading="lazy"') + img('wrist-night', 282, 259, '', ' class="path__wrist" loading="lazy"')) if i == 3 else ''}</div><h3>{h}</h3><p>{p}</p></li>''' for i, (name, h, p) in enumerate(path))
    terms = [
        ('0%', t('Commission on sales', '销售佣金')),
        (t('$0', '0 元'), t('Listing fee', '上架费')),
        (t('Yours', '归你'), t('All rights to your design stay with you', '设计的全部权利都归你')),
        (t('No account', '不用注册'), t('A link, a licence and an email are enough', '一个链接、一份许可证、一个邮箱就够')),
    ]
    body = f'''
    <section class="th" aria-labelledby="tp-title">{hero}
      <div class="th__copy">
        <div class="wrap">
          <h1 id="tp-title">ToolPlace</h1>
          <p>{t('Open tool designs for robot arms. Every tool uses the same mount.', '机械臂工具的开放目录，每把工具都用同一个接口')}</p>
          <div class="actions"><a class="btn btn--light" href="#tools">{t('Find a tool', '找工具')}</a><a class="line-link" href="{t.url('publish/')}">{t('Publish a design', '发布设计')}</a></div>
        </div>
      </div>
    </section>

    <div class="sheet">
      <section class="band" id="tools" aria-labelledby="tools-title">
        <div class="wrap">
          <h2 id="tools-title" class="visually-hidden">{t('Tools', '工具')}</h2>
          <form class="find" role="search">
            <div class="find__q"><label class="visually-hidden" for="q">{t('What should the arm do?', '想让机械臂做什么？')}</label><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.6" cy="8.6" r="6.2"/><path d="m13.3 13.3 5 5"/></svg><input id="q" type="search" placeholder="{t('What should the arm do?', '想让机械臂做什么？')}" autocomplete="off" enterkeyhint="search" data-q></div>
            <div class="pickarm"><label class="visually-hidden" for="arm">{t('Your arm', '你的机械臂')}</label>{arm_select(t, 'arm')}</div>
            <div class="flip" role="group" aria-label="{t('View', '视图')}"><button type="button" data-see="product" aria-pressed="true">{t('Product', '实物')}</button><button type="button" data-see="robot" aria-pressed="false">{t('Robot view', '机器人视角')}</button></div>
          </form>
          <div class="jobs" role="group" aria-label="{t('Common jobs', '常见任务')}">{jobs}</div>
          <div class="found"><p data-found aria-live="polite">{t('The first five tools are from Xilume and are coming next. Each one already has its full description.', '头五把来自熙联迈，即将推出，每把的完整描述现在就能看')}</p><p>{t('All drawn at one scale. One line is 50 mm.', '所有工具同一比例，一格 50 mm')}</p></div>
          <div class="wall" data-wall>
            {cards}
            <div class="nothing" data-none hidden>
              <h3 class="t-h2" data-none-title></h3>
              <p>{t('Tell us what the tool should do and we reply within one working day.', '告诉我们这把工具要做什么，我们一个工作日内回复')}</p>
              <p data-none-brief>{t('One of the open briefs below is close to it.', '下面的公开征集里有相近的工具')}</p>
              <a class="btn btn--ink" href="{t.url('request/')}">{t('Describe the job', '描述这个任务')}</a>
            </div>
          </div>
        </div>
      </section>

      <section class="band" id="briefs" aria-labelledby="briefs-title">
        <div class="wrap">
          <div class="headrow">
            <div class="band__head"><h2 id="briefs-title" class="t-h2">{t('Open briefs', '公开征集')}</h2><p>{t('Tools that arms need next. Design one, or tell us you need it.', '机械臂接下来需要的工具，你可以来设计，也可以告诉我们你需要它')}</p></div>
            <a class="line-link" href="{t.url('briefs/')}">{t('All briefs', '全部征集')}</a>
          </div>
          {rail(t)}
        </div>
      </section>
    </div>

    <section class="band" aria-labelledby="path-title">
      <div class="wrap">
        <h2 id="path-title" class="t-h2">{t('From a design to a working tool', '一份设计怎么变成能用的工具')}</h2>
        <ol class="path">{states}
        </ol>
      </div>
    </section>

    <section class="band band--join" aria-labelledby="sides-title">
      <div class="wrap">
        <h2 id="sides-title" class="visually-hidden">{t('Who it is for', '给谁用')}</h2>
        <div class="sides">
          <div class="side side--robot">
            <h3>{t('You build robot arms', '你做机械臂')}</h3>
            <ul><li>{t('Fit Basalt to the flange once.', '法兰上装一次 Basalt')}</li><li>{t('After that, any tool here mounts the same way.', '之后这里的工具都用同一种方式装上')}</li></ul>
            <a class="btn btn--light" href="{t.url('request/')}">{t('Request tools', '提交需求')}</a>
            {img('arm-cobot-night', 540, 1065, '', ' loading="lazy"')}
          </div>
          <div class="side side--maker">
            <h3>{t('You design tools', '你做工具设计')}</h3>
            <ul><li>{t('Paste a link, pick a licence, leave your email.', '贴上链接，选好许可证，留下邮箱')}</li><li>{t('Your name stays on the page.', '工具页上一直写着你的名字')}</li></ul>
            <a class="btn btn--light" href="{t.url('publish/')}">{t('Publish a design', '发布设计')}</a>
            {img('gripper-night', 384, 538, '', ' loading="lazy"')}
          </div>
        </div>
        <ul class="terms">{''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in terms)}</ul>
        <p class="terms__more"><a class="line-link" href="{t.url('policy/')}">{t('ToolPlace rules', 'ToolPlace 规则')}</a></p>
      </div>
    </section>

    <aside class="band band--join" aria-label="{t('Debug tools', '调试工具')}">
      <div class="wrap"><a class="corner" href="{t.p}/shop/"><img src="/images/tiles/octant.webp" width="900" height="563" alt="" loading="lazy" decoding="async"><span><b>{t('Debug tools', '调试工具')}</b><span>{t('CAN FD and serial adapters for robot development', '机器人开发用的 CAN FD 与串口适配器')}</span></span></a></div>
    </aside>'''
    page(t, '', t('ToolPlace: open tool designs for robot arms | Xilume', 'ToolPlace：机械臂工具的开放目录 | 熙联迈'),
         t('Browse open tool designs for robot arms, request the tools you need, or publish your own design. Every tool uses the same mount and the same description format.',
           '浏览机械臂工具的开放设计，提交你需要的工具，或发布你自己的设计。每把工具都用同一个接口和同一种描述格式'),
         body, 'home', ('/toolplace/toolplace.js', '/toolplace/wall.js'), ('wall',), kind='CollectionPage')
