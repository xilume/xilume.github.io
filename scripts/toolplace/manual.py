"""/toolplace/manual/: drawings with numbers and short lines of text, like a printed manual."""
from html import escape

from .core import BY, NB, SITE, page, steps, top
from .tool import drawing

def plan(name, w, h, marks=(), extra='', view=None, label='', turn=False):
    """A line drawing with numbers on it. The names stand beside or below it as text, as in a printed manual."""
    dots = ''.join(f'<path class="lead" d="M{px} {py}L{x} {y}"/><circle class="dot" cx="{px}" cy="{py}" r="8"/><circle class="no" cx="{x}" cy="{y}"/><text class="no" x="{x}" y="{y}">{i}</text>' for i, (px, py, x, y) in enumerate(marks, 1))
    picture = f'<image href="/images/toolplace/{name}.webp" width="{w}" height="{h}"/>'
    if turn:                                                       # the drawing lies on its side, the arm at the left
        picture = f'<g transform="translate(0 {w}) rotate(-90)">{picture}</g>'
        w, h = h, w
    return f'<svg viewBox="{view or f"0 0 {w} {h}"}" role="img" aria-label="{escape(label, quote=True)}">{picture}{dots}{extra}</svg>'


def key(items, cls=''):
    return f'<ol class="key{cls}">' + ''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in items) + '</ol>'


ARROW = '<marker id="m" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke="#0a56d8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></marker>'
WARN = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M11 3 20 19H2ZM11 9v4.6M11 16.4v.1"/></svg>'


def manual(t):
    toc_use = [('glance', t('Basalt at a glance', '认识 Basalt')), ('mount', t('Mount it on the arm', '装到机械臂上')), ('change', t('Change a tool', '换工具')), ('read', t('What happens then', '装上之后')), ('limits', t('Stay inside the limits', '不要超出限制'))]
    toc_make = [('stack', t('What a tool is made of', '一把工具由什么组成')), ('module', t('The tool module', '工具模块')), ('level', t('Choose a level', '选择等级')), ('measure', t('Measure the tool', '量出工具')), ('card', t('Write the card', '写工具卡')), ('publish', t('Publish it', '发布'))]
    nav = lambda items: ''.join(f'<a href="#{i}">{n}</a>' for i, n in items)
    warn = lambda en, zh: f'<p class="warn">{WARN}<span>{t(en, zh)}</span></p>'

    face = plan('manual-face', 1000, 1000, [(604, 500, 1090, 500), (367, 281, 60, 90), (905, 330, 1090, 170)], view='0 20 1150 960', label=t('The tool side of Basalt with three parts numbered.', 'Basalt 工具侧，标出三个部分'))
    side = plan('manual-side', 1000, 520, extra=f'<path class="lead" d="M80 16H920M80 2V30M920 2V30M16 62V440M2 62H30M2 440H30"/><text x="500" y="-14" text-anchor="middle">Ø70 mm</text><text x="-14" y="251" text-anchor="middle" transform="rotate(-90 -14 251)">31.5 mm</text>', view='-90 -80 1090 640', label=t('Basalt from the side with its size.', 'Basalt 侧面和尺寸'))
    glance = f'<div class="fig fig--pair"><div>{face}{side}</div>' + key([(t('10 spring contacts', '10 个弹针触点'), t('24 V, 5 V, CAN and ground.', '24 V、5 V、CAN 和地')), (t('3 locking ramps', '3 段锁紧斜面'), t('They hold the tool after the twist.', '旋转后锁住工具')), (t('2 side ports', '2 个侧面接口'), t(f'24 V with CAN or RS{NB}485, when the flange has no wiring.', f'法兰里没有走线时，从这里接 24 V 和 CAN 或 RS{NB}485'))], ' key--row') + '</div>'
    bolt = f'<figure class="fig"><svg viewBox="0 0 900 900" role="img" aria-label="{t("Four screws go up through Basalt into the flange.", "四颗螺丝从下往上穿过 Basalt，拧进法兰")}"><defs>{ARROW}</defs><image href="/images/toolplace/manual-bolt.webp" width="900" height="900"/><path class="move" d="M770 840V640" marker-end="url(#m)"/></svg><figcaption>{t("Bolt", "上螺丝")}<span>{t("Four M6 holes on a 50 mm circle.", "50 mm 圆周上的四个 M6 孔")}</span></figcaption></figure>'
    wire = f'<figure class="fig"><svg viewBox="0 0 900 900" role="img" aria-label="{t("A cable plugs into a side port.", "电缆插进侧面接口")}"><image href="/images/toolplace/manual-wire.webp" width="900" height="900"/></svg><figcaption>{t("Connect", "接线")}<span>{t(f"24 V and one bus, CAN or RS{NB}485. Through the flange or a side port.", f"24 V 和一路总线（CAN 或 RS{NB}485），从法兰内部或侧面接口接入")}</span></figcaption></figure>'

    def move(name, title, text, path):
        return f'<figure class="fig"><svg viewBox="0 0 760 900" role="img" aria-label="{title}"><defs>{ARROW}</defs><image href="/images/toolplace/{name}.webp" width="760" height="900"/>{path}</svg><figcaption>{title}<span>{text}</span></figcaption></figure>'
    change = '<div class="figs">' + move('manual-press', t('Press', '按下'), t('Basalt goes straight down onto the tool.', 'Basalt 垂直压到工具上'), '<path class="move" d="M700 300V480" marker-end="url(#m)"/>') \
        + move('manual-twist', t('Twist 40°', '旋转 40°'), t('The ramps pull the tool up and lock it.', '斜面把工具拉紧并锁住'), '<path class="move" d="M150 700c60 56 340 60 460 4" marker-end="url(#m)"/>') \
        + move('manual-lift', t('Lift', '抬起'), t('Ground connects first. Power follows once the tool is seated.', '先接地，到位后再通电'), '<path class="move" d="M700 480V300" marker-end="url(#m)"/>') + '</div>'
    then = steps([(t('Attach', '装上'), t('Power and bus connect.', '供电和总线接通')), (t('Describe', '发送描述'), t('The tool sends its description.', '工具发出自己的描述')), (t('Build', '生成'), t('The robot builds the controls and readings.', '机器人据此生成控制项和读数')), (t('Run', '运行'), t('Commands and readings share one cycle.', '指令与读数使用统一的控制周期'))])
    stack = '<div class="fig">' + plan('manual-stack', 620, 1560, [(90, 310, 90, 60), (400, 310, 400, 60), (606, 310, 606, 60), (1010, 310, 1010, 60)], turn=True, view='0 0 1560 600', label=t('Robot arm, Basalt, tool module and tool, one after the other.', '依次是机械臂、Basalt、工具模块和工具')) + key([(t('Robot arm', '机械臂'), t('A flange with four M6 holes.', '法兰上有四个 M6 孔')), ('Basalt', t('Stays on the arm.', '一直留在臂上')), (t('Tool module', '工具模块'), t('Stores the description of the tool.', '存着这把工具的描述')), (t('Your tool', '你的工具'), t('Motor, heater, light, or nothing electric.', '电机、加热、灯，也可以不带电'))], ' key--row') + '</div>'
    module = '<div class="fig fig--side">' + plan('manual-module', 900, 640, [(480, 214, 850, 90), (590, 352, 850, 340), (272, 487, 60, 590)], view='0 40 920 610', label=t('The tool module with three parts numbered.', '工具模块，标出三个部分')) + key([(t('10 contact pads', '10 个触点'), t('They meet the spring contacts on Basalt.', '对上 Basalt 的弹针')), (t('3 lugs', '3 个凸耳'), t('They slide under the locking ramps.', '滑进锁紧斜面')), (t('Housing', '外壳'), t('It bolts to your tool.', '固定在你的工具上'))]) + '</div>'
    levels = [(t('0, passive', '0，无源'), t('A brush or a turner. It only says what it is.', '刷子、锅铲，只说明自己是什么')), (t('1, sensing', '1，传感'), t('A probe or a scale. It also reports readings.', '探头、秤，还会回传读数')), (t('2, actuating', '2，带驱动'), t('A screwdriver or an iron. It also takes commands.', '螺丝刀、熨斗，还能接收指令'))]
    s = BY['driver']['spec']
    guide = {'what': t('What it is, in a few words.', '几个词说清它是什么'), 'does': t('What changes in the world when it works.', '用它会带来什么变化'), 'use': t('The steps, one short sentence each.', '一步一句，写短句'), 'avoid': t('What would hurt someone or break something.', '会伤人或弄坏东西的做法'), 'done': t('What the robot should see at the end.', '做完时应该看到什么'), 'fail': t('One likely problem and what to do.', '最可能的一个问题和处理办法')}
    card_rows = ''.join(f'<div><dt><em>{guide[k]}</em></dt><dt>{k}</dt><dd lang="en">{escape(s["card"][k])}</dd></div>' for k in guide)
    ptitle = lambda i, n: f'<h2 id="{i}-t">{n}</h2>'
    body = top(t, t('Manual', '使用手册'), t('How to use Basalt with a tool, and how to turn your own tool into one that a robot can read.', '怎么用 Basalt 装工具，以及怎么把你自己的工具变成机器人能读懂的工具')) + f'''

    <div class="sheet">
      <section class="band">
        <div class="wrap man">
          <nav class="man__nav" aria-label="{t('Manual contents', '手册目录')}"><b>{t('Use', '使用')}</b>{nav(toc_use)}<b>{t('Make', '制作')}</b>{nav(toc_make)}</nav>
          <div>
            <section class="plate" id="glance" aria-labelledby="glance-t">{ptitle('glance', toc_use[0][1])}{glance}</section>
            <section class="plate" id="mount" aria-labelledby="mount-t">{ptitle('mount', toc_use[1][1])}<div class="figs figs--2">{bolt}{wire}</div>{warn('Switch the arm off before you connect the cable.', '接线前先关掉机械臂电源')}</section>
            <section class="plate" id="change" aria-labelledby="change-t">{ptitle('change', toc_use[2][1])}<p>{t('To take a tool off, do the same in reverse.', '取下工具时，把动作反过来做一遍')}</p>{change}{warn('Set every control to off before you take a tool off. A hot plate or a blade is still dangerous after that.', '取下工具前先把所有控制项关掉，热底板和刀刃这时仍然危险')}</section>
            <section class="plate" id="read" aria-labelledby="read-t">{ptitle('read', toc_use[3][1])}{then}<p class="under"><a class="line-link" href="{t.p}/toolif/">{t('See it with five tools', '用五把工具看一遍')}</a></p></section>
            <section class="plate" id="limits" aria-labelledby="limits-t">{ptitle('limits', toc_use[4][1])}<dl class="defs"><div><dt>{t('Press', '压力')}</dt><dd>{t('How hard the working part may push, in newtons.', '工作部位能压多重，单位牛')}</dd></div><div><dt>{t('Speed', '速度')}</dt><dd>{t('How fast it may move along the work.', '沿工件移动能多快')}</dd></div><div><dt>{t('In one place', '单点停留')}</dt><dd>{t('How long it may stay on one spot.', '在一个点上能停多久')}</dd></div></dl>{warn('The limits protect the tool and the work. Safety around people is the job of whoever sets up the robot.', '这些限制保护工具和工件，人的安全由搭建机器人的一方负责')}</section>

            <section class="plate" id="stack" aria-labelledby="stack-t">{ptitle('stack', toc_make[0][1])}{stack}</section>
            <section class="plate" id="module" aria-labelledby="module-t">{ptitle('module', toc_make[1][1])}<p>{t('Each tool carries one. All modules run the same firmware, so you do not write any.', '每把工具带一个，所有模块用同一份固件，不需要你写程序')}</p>{module}<p class="under"><span>{t('The module is coming next.', '工具模块即将推出')}</span><a class="line-link" href="{t.p}/contact/">{t('Ask about availability', '询问供货时间')}</a></p></section>
            <section class="plate" id="level" aria-labelledby="level-t">{ptitle('level', toc_make[2][1])}<dl class="defs">{''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in levels)}</dl></section>
            <section class="plate" id="measure" aria-labelledby="measure-t">{ptitle('measure', toc_make[3][1])}<p>{t('Every number starts at the mount face, where the tool meets Basalt.', '所有数字都从安装面算起，也就是工具和 Basalt 贴合的那一面')}</p><div class="plate__draw">{drawing(t, BY['driver'])}</div></section>
            <section class="plate" id="card" aria-labelledby="card-t">{ptitle('card', toc_make[4][1])}<p>{t('Six lines, 512 bytes in all. Use plain English, because every robot has to read it.', '六行，总共 512 字节，用简单的英文写，因为每台机器人都要读')}</p><div class="cardex"><dl class="card">{card_rows}</dl></div></section>
            <section class="plate" id="publish" aria-labelledby="publish-t">{ptitle('publish', toc_make[5][1])}<p>{t('A link, a licence and an email are enough to start. We write the description with you (first one free).', '一个链接、一份许可证、一个邮箱就能开始，描述由我们和你一起写（初次免费）')}</p><div class="actions"><a class="btn btn--ink" href="{t.url('publish/')}">{t('Publish a design', '发布设计')}</a><a class="line-link" href="/toolif/describe/toolif-tool-form.pdf">{t('Blank form, PDF', '空白表格（PDF，英文）')}</a></div></section>
          </div>
        </div>
      </section>
    </div>'''
    page(t, 'manual/', t('Manual: use and make robot tools | ToolPlace', '使用手册：使用和制作机械臂工具 | ToolPlace'),
         t('How to mount Basalt on a robot arm, change a tool, and prepare your own tool: module, level, size, and the six-line card.',
           '怎么把 Basalt 装到机械臂上、怎么换工具，以及怎么准备你自己的工具：模块、等级、尺寸和六行工具卡'),
         body, 'manual', ('/toolplace/toolplace.js', '/toolplace/manual.js'), ('manual',), trail=[(t('Manual', '使用手册'), SITE + t.url('manual/'))])
