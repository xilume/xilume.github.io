"""/toolplace/: the first screen, the finder, the wall of tools, the place for makers, open briefs, how it works and where to start."""
from html import escape

from . import designs
from .core import BRIEFS, BY, CATALOG, DESIGNS, NB, SITE, TOOLS, arm_line, ask, card, controls, does, img, kg, kv, marks, page, rail, size, twin
from .design import design_card
from .tool import LEVELS

# Words people type that the catalogue's own lists do not hold. They are search words only and are never shown.
ALSO = {
    'iron': 'steam|linen|sewing|tailor|crease|熨衣|烫|烫衣|压平|布|面料|缝纫',
    'torch': 'led|lights|worklight|flash light|spotlight|shine|局部照明|照亮一处|灯光|光源|补光灯',
    'knife': 'knives|blade|blades|cutter|chop|chopping|slicer|刀具|刀片|切东西|切开|切面包|裁',
    'glue': 'gluegun|hot melt|hotmelt|glue stick|sealant|胶水|热熔胶|上胶|粘东西|胶棒',
    'driver': 'driver|screw driver|screwdriving|drive screws|bit|unscrew|螺钉|上螺丝|打螺钉|起子|电批|螺丝批|批头',
    'gripper': 'grippers|jaw|jaws|finger|fingers|two finger|pick and place|handling|machine tending|tending|夹持|夹具|抓手|手爪|机械手|电爪|气爪|取放|上下料|二指',
    'suction': 'vacuum gripper|suction gripper|sucker|palletizing|palletising|pallet|真空吸盘|吸附|码垛|拆垛|搬箱',
    'soldering': 'solder iron|soldering station|tin|烙铁头|锡|焊锡丝',
    'pipette': 'pipetting|pipettor|liquid handling|aspirate|reagent|试剂|加样|分液|吸液|液体处理',
    'turner': 'flipper|wok|stir|stir fry|炒|翻|煎|铲子|炒锅',
    'brush': 'broom|scrub|dusting|painting|刷漆|涂刷|除尘|清理|扫地',
}
# Words that mean "a tool for a robot arm" and nothing more: a search for them shows everything.
ANY = ('end of arm tooling|end of arm tool|end of arm|end effectors|end effector|endeffector|eoat|tool changer|tool change|quick changer|quick change|'
       'attachments|attachment|tooling|everything|all|末端执行器|末端工具|末端快换|工具快换|快换装置|换末端|换工具|机械臂工具|执行器|末端|快换|工具|全部|所有')

FIRST = sorted((tool for tool in TOOLS if tool['maker'] == 'Xilume'), key=lambda tool: tool['len'])          # the first screen, short to long
FLANGE = f'ISO 9409{NB}1{NB}50{NB}4{NB}M6'


def focus(t, tool):
    """What stands beside a tool when it is the only one a search finds: its own card text, its numbers and the request control."""
    s, x = tool['spec'], size(tool)
    used = sum(len(v.encode()) for v in s['card'].values())
    rows = ''.join(f'<div><dt>{k}</dt><dd>{escape(s["card"][k])}</dd></div>' for k in ('what', 'does', 'use', 'avoid', 'done', 'fail'))
    numbers = [(t('Mass', '质量'), f'{kg(s["mass"])} kg'),
               (t('Below the mount', '安装面以下'), f'{tool["len"]} mm'),
               (t('Size', '尺寸'), f'{x[0]} × {x[1]} × {x[2]} mm')]
    if s.get('act'):
        numbers.append((t('Controls', '控制项'), controls(t, tool)))
    numbers.append((t('Level', '等级'), f'{s["level"]}{t(", ", "，")}{LEVELS[s["level"]][1 if t.zh else 0]}'))
    return f'''<div class="wf{' wf--tall' if tool.get('tall') else ''}" data-for="{tool['key']}" hidden>
              <div class="wf__head"><h3 class="t-h3">{t('What the robot reads', '机器人读到的内容')}</h3><p>{t(f'Six lines stored in the tool, {used} of 512 bytes.', f'存在工具里的六行文字，按协议用英文书写，{used} / 512 字节')}</p></div>
              <dl class="wf__card" lang="en">{rows}</dl>
              {kv(numbers)}
              <div class="wf__end"><p>{t.say('coming')}</p><div class="actions">{ask(t, tool, 'btn btn--ink')}<a class="line-link" href="{t.tool(tool)}">{t('Size, limits and files', '尺寸、限值和文件')}</a></div></div>
            </div>'''


def who(t):
    """The line above the wall: whose tools these are and how far they are."""
    n = len(DESIGNS)
    if not n:
        return t.say('five')
    return t(f'The five tools from Xilume are coming next. {n} more {"comes" if n == 1 else "come"} from other makers.', f'熙联迈的五把工具即将推出，另有 {n} 把来自其他设计者')


def close_brief(t, b):
    """One open brief inside the panel that stands in for the wall when no tool matches."""
    return f'''<li data-brief="{b['key']}" hidden>{img(f"mini-{b['key']}-day", 220, 220, '', ' loading="lazy"')}<div><h4><a href="{t.tool(b)}">{t.of(b['name'])}</a></h4><p>{does(t, b)}</p></div><div class="actions">{ask(t, b, 'btn btn--ink')}<a class="line-link" href="{t.url('publish/')}?brief={b['slug']}">{t.say('design')}</a></div></li>'''


def place(t):
    """The place on the wall that is still free: the tool module, as at the top of every other card, and room for a design under it.
    A file dropped on the page or chosen here goes along to Publish (toolplace/carry.js). Without a script nothing takes a file,
    so the words that ask for one appear with the script."""
    return f'''<div class="yours" data-carry="{t.url('publish/')}">
            <div class="yours__board"><div class="yours__scale" aria-hidden="true">{marks(300)}</div>{img('driver-day', 282, 810, '', ' loading="lazy"')}
              <div class="yours__place"><i aria-hidden="true"></i>
                <button type="button" class="yours__pick" data-pick hidden><b>{t('Drop an STL, OBJ or 3MF file here', '把 STL、OBJ 或 3MF 文件拖到这里')}</b><span class="line-link">{t('or choose one', '或者选择文件')}</span><span class="line-link yours__tap">{t('Choose an STL, OBJ or 3MF file', '选择 STL、OBJ 或 3MF 文件')}</span></button>
                <p class="yours__over" aria-hidden="true">{t('Release to see it on an arm', '松开就能看到<wbr>它装在机械臂上')}</p>
              </div>
              <input class="visually-hidden" type="file" accept=".stl,.obj,.3mf,model/stl,model/obj,model/3mf" tabindex="-1" aria-hidden="true" data-file>
            </div>
            <div class="yours__text"><h3>{t('Your tool', '你的工具')}</h3><p>{t('<span>See it on the arm before you decide.</span> <span>The file stays on your device.</span>', '<span>先看它装在机械臂上的样子，再决定是否发布。</span><span>文件只留在你的设备上</span>')}</p><a class="btn btn--ink" href="{t.url('publish/')}">{t.say('publish')}</a></div>
          </div>'''


def home(t):
    hero = ''.join(f'''
        <a class="ht" data-tool="{tool['key']}" href="{t.tool(tool)}">{twin(tool, 'night', '', True)}{img('basalt-night', 282, 131, '', ' class="ht__base"')}{img('wrist-night', 282, 259, '', ' class="ht__wrist"')}<span class="ht__name"><b>{t.of(tool['name'])}</b><span>{kg(tool['spec']['mass'])} kg</span></span></a>''' for tool in FIRST)
    jobs = ''.join(f'<button type="button" data-job="{j}" aria-pressed="false">{j}</button>' for j in CATALOG['jobs'][t.key])
    cards = '\n            '.join([card(t, tool, False, ALSO.get(tool['key'], '')) for tool in TOOLS] + [design_card(t, d) for d in DESIGNS])
    panels = '\n            '.join(focus(t, tool) for tool in TOOLS)
    close = ''.join(close_brief(t, b) for b in BRIEFS)
    basalt = f'<a href="{t.p}/products/basalt/">Basalt</a>'
    path = [
        ('driver-line-night', t('Design', '设计'), t('A maker shares the files and picks a licence.', '设计者公开文件，并选好许可')),
        ('driver-points-night', t('Description', '描述'), t('Xilume writes the ToolIF description with the maker: shape, limits and controls.', '熙联迈和设计者一起写 ToolIF&nbsp;描述，包括<wbr class="s">外形、限值和控制项')),
        ('driver-night', t('Build', '制作'), t('The maker, a workshop or the buyer’s own team builds it around a tool module.', '由设计者、加工厂<wbr>或买方自己的团队<wbr>围绕工具模块制作')),
        ('driver-night', t('Mount', '安装'), t('Press, twist&nbsp;40° and lift. The robot reads the description and builds the controls.', '按下，旋转&nbsp;40°，抬起。机器人读取<wbr class="s">描述，并<wbr class="s">生成控制项')),
    ]
    states = ''.join(f'''
          <li><div class="path__art">{img(name, 282, 810, '', ' class="path__tool" loading="lazy"')}{(img('basalt-night', 282, 131, '', ' class="path__base" loading="lazy"') + img('wrist-night', 282, 259, '', ' class="path__wrist" loading="lazy"')) if i == 3 else ''}</div><h3>{h}</h3><p>{p}</p></li>''' for i, (name, h, p) in enumerate(path))
    q = t('What should the arm do?', '机械臂要做什么？')
    body = f'''
    <section class="th" aria-labelledby="tp-title">
      <div class="th__copy">
        <div class="wrap">
          <h1 id="tp-title">ToolPlace</h1>
          <p>{t('Tools for robot arms, all on one mount. <span>Find a tool for your arm, or publish your own design.</span>', '机械臂的末端工具（末端执行器），都用同一个接口。<span>给你的机械臂<wbr>找一把工具，或者<wbr>发布你的设计</span>')}</p>
          <div class="actions"><a class="btn btn--light" href="#find" data-find>{t.say('find')}</a><a class="line-link" href="{t.url('publish/')}">{t.say('publish')}</a></div>
        </div>
      </div>
      <div class="th__row">{hero}
      </div>
    </section>

    <div class="sheet">
      <section class="band band--find" id="tools" aria-labelledby="tools-title">
        <div class="wrap">
          <h2 id="tools-title" class="visually-hidden">{t('Tools', '工具')}</h2>
          <form class="find" id="find" role="search" action="{t.url()}">
            <div class="find__q"><label class="visually-hidden" for="q">{q}</label><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.6" cy="8.6" r="6.2"/><path d="m13.3 13.3 5 5"/></svg><input id="q" name="q" type="search" placeholder="{q}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="80" data-q data-any="{escape(ANY, quote=True)}"><button type="button" class="find__clear" data-clear hidden>{t('Clear search', '清除搜索')}</button></div>
            <fieldset class="flip"><legend class="visually-hidden">{t('View', '视图')}</legend><label><input type="radio" name="view" value="look" checked><span>{t.say('look')}</span></label><label><input type="radio" name="view" value="robot"><span>{t.say('robot')}</span></label></fieldset>
            <div class="jobs" role="group" aria-label="{t('Common jobs', '常见任务')}">{jobs}</div>
          </form>
          <div class="mountrow"><p>{t(f'Every tool goes on {basalt}, the base on your arm', f'所有工具都装在 {basalt} 上，Basalt 装在机械臂法兰上')}</p><ul><li>{t(f'Flange {FLANGE}', f'法兰 {FLANGE}')}</li><li>{t('24 V DC', '24 V 直流')}</li><li>{t(f'CAN or RS{NB}485', f'CAN 或 RS{NB}485')}</li></ul>{arm_line(t)}</div>
          <div class="found"><p data-found role="status" tabindex="-1">{who(t)}</p><p class="found__note" data-note="look">{t('All tools are drawn at one scale. Lines are 50&nbsp;mm apart.', '所有工具按同一比例绘制，刻度线间隔 50&nbsp;mm')}</p><p class="found__note" data-note="robot" hidden>{t('The shape each tool stores, as points. Amber marks the working part.', '每把工具存的外形，用点表示，琥珀色是工作部位')}</p></div>
          <div class="wall" data-wall>
            {cards}
            {panels}
          </div>
          <div class="loadnote" data-load-note hidden><i aria-hidden="true"></i><p>{t.say('load')}</p><p>{t.say('diagram')}</p></div>
          <div class="nothing" data-none hidden>
            <ul class="nothing__briefs" data-none-briefs>{close}</ul>
            <div class="nothing__ask" data-none-ask><p>{t(f'Tell us what the arm should do. {t.say("reply")}', f'告诉我们机械臂要做什么，{t.say("reply")}')}</p><a class="btn btn--ink" href="{t.url('request/')}#job">{t.say('describe')}</a></div>
          </div>
        </div>
      </section>

      <section class="band" id="makers" aria-labelledby="makers-title">
        <div class="wrap makers">
          <div class="makers__text">
            <h2 id="makers-title" class="t-h2">{t('Publish your design on ToolPlace', '在&nbsp;ToolPlace&nbsp;上<wbr>发布你的设计')}</h2>
            <p class="makers__lead">{t('Your design gets its own page with your name, a description that robots can read, and a button to request it. Your files stay at your link.', '你的设计会有自己的页面，署你的名字，附一份机器人能读的描述<wbr>和一个提交需求的按钮。文件留在你的链接里')}</p>
            <p>{t.say('terms')}</p>
            <div class="actions"><a class="line-link" href="{t.tool(BY['driver'])}">{t('See what a listing looks like', '看看上架后的页面')}</a><a class="line-link" href="{t.url('policy/')}">{t('ToolPlace rules', 'ToolPlace 规则')}</a></div>
          </div>
          {place(t)}
        </div>
      </section>

      <section class="band" id="briefs" aria-labelledby="briefs-title">
        <div class="wrap">
          <div class="headrow">
            <div class="band__head"><h2 id="briefs-title" class="t-h2">{t('Open briefs', '公开征集')}</h2><p>{t('Six tools we want on ToolPlace next. None of them is designed for Basalt yet.', '我们希望接下来上架的六种末端工具，目前都还没有按 Basalt 接口做的设计')}</p></div>
            <a class="line-link" href="{t.url('briefs/')}">{t('All briefs', '全部征集')}</a>
          </div>
          {rail(t, ALSO)}
          <p class="rail__note">{t('Drawn at 70% of the scale of the tools above.', '线稿按上方工具比例的 70% 绘制')}</p>
        </div>
      </section>
    </div>

    <section class="band" aria-labelledby="path-title">
      <div class="wrap">
        <h2 id="path-title" class="t-h2">{t('From a design to a working tool', '从设计到装上机械臂')}</h2>
        <ol class="path">{states}
        </ol>
        <p class="path__note">{t.say('module')}</p>
      </div>
    </section>

    <section class="band band--join" aria-labelledby="sides-title">
      <div class="wrap">
        <h2 id="sides-title" class="t-h2">{t('Where to start', '从哪里开始')}</h2>
        <div class="sides">
          <div class="side">
            <h3>{t('You have a robot arm', '你有机械臂')}</h3>
            <p>{t('Basalt goes on the flange once. After that, every tool on ToolPlace goes on with the same twist.', 'Basalt 在法兰上装一次。之后&nbsp;ToolPlace&nbsp;上的工具<wbr>都用同一个动作装上')}</p>
            <div class="actions"><a class="btn btn--light" href="{t.url('arms/')}">{t.say('check')}</a><a class="line-link" href="{t.url('request/')}#job">{t.say('describe')}</a></div>
            {img('arm-cobot-night', 540, 1065, '', ' loading="lazy"')}
          </div>
          <div class="side">
            <h3>{t('You design tools', '你设计工具')}</h3>
            <p>{t('A link to your files, a licence and an email are enough to publish.', '用一个文件链接、一份许可<wbr>和一个邮箱<wbr>就可以发布')}</p>
            <div class="actions"><a class="btn btn--light" href="{t.url('publish/')}">{t.say('publish')}</a></div>
            {img('gripper-night', 384, 538, '', ' loading="lazy"')}
          </div>
        </div>
        <a class="rowlink" href="{t.p}/products/"><img src="/images/tiles/octant.webp" width="900" height="563" alt="" loading="lazy" decoding="async"><b>{t('Debug tools', '调试工具')}</b><span>{t('CAN FD and serial adapters for robot development.', '机器人开发调试用的 CAN FD 与串口适配器')}</span></a>
      </div>
    </section>'''
    listing = {'@type': 'ItemList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': t.of(tool['name']), 'url': f'{SITE}{t.tool(tool)}'} for i, tool in enumerate(TOOLS)]
               + [{'@type': 'ListItem', 'position': len(TOOLS) + i + 1, 'name': designs.values(d, t.zh)['name'], 'url': f'{SITE}{t.url(d["slug"] + "/")}'} for i, d in enumerate(DESIGNS)]}
    page(t, '', t('ToolPlace: end effectors for robot arms on one mount | Xilume', 'ToolPlace：同一个接口的机械臂末端工具 | 熙联迈'),
         t('Tools for the end of a robot arm. Every tool uses the same mount and stores its own description. Find a tool, request it, or publish your own.',
           '机械臂的末端工具（末端执行器），都用同一个接口，并存有自己的描述。可以找工具、提交需求，或发布你的设计'),
         body, 'home', ('/toolplace/toolplace.js', '/toolplace/carry.js', '/toolplace/wall.js'), ('wall',), kind='CollectionPage', extra={'mainEntity': listing},
         head='\n  <link rel="alternate" type="application/json" href="/toolplace/catalog.json" title="ToolPlace catalogue">')
