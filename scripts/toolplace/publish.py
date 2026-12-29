"""/toolplace/publish/: one question, three doors. A tool without electricity is filmed on a sheet of A4 (publish/scan/), an electric
tool is built to the design guide and its design is sent (publish/files/), a manufacturer writes to us (suppliers/).
The page has no form and no script of its own. Its look is toolplace/publish.css."""
from .core import BY_SLUG, MAIL, SITE, button, card, crumbs, head, note, page, pane, spec, wrap

PICTURES = '/images/toolplace/'
SEEN = 'screwdriver'          # the listed tool whose card stands under the doors


def door(t, key, picture, alt, title, small, line, stack, steps, actions, eager=False):
    """One door: picture, head, one sentence, where the tool goes, three steps, the button.
    stack: the places from the arm to the tool in their order; the last one is the visitor's own."""
    load = ' fetchpriority="high"' if eager else ' loading="lazy"'
    places = ''.join(f'<li>{place}</li>' for place in stack)
    items = ''.join(f'<li><p>{text}</p></li>' for text in steps)
    return pane(f'''
          <img class="pub__pic" src="{PICTURES}{picture}-s.webp" srcset="{PICTURES}{picture}-s.webp 800w, {PICTURES}{picture}.webp 1600w" sizes="(max-width: 979px) calc(100vw - 40px), 430px" width="800" height="533" alt="{alt}"{load} decoding="async">
          <h2 class="pub__h" id="{key}-h">{title}{f"<small>{small}</small>" if small else ""}</h2>
          <p class="pub__line">{line}</p>
          <ol class="pub__stack" aria-label="{t('How it goes together', '怎样组合')}">{places}</ol>
          <ol class="usesteps pub__steps">{items}</ol>
          <div class="acts pub__acts">{actions}</div>
        ''', 'pub__door', 'section', f'id="{key}" aria-labelledby="{key}-h"')


def publish(t):
    filmed = BY_SLUG['kitchen-turner']['name']          # the tool of the picture, under the name it has in the shop
    arm, yours = t('Arm', '机械臂'), t('Your tool', '你的工具')
    mail = f'<a href="mailto:{MAIL}">{MAIL}</a>'
    doors = [
        door(t, 'without', 'scan/door', t(f'A {t.of(filmed).lower()} on a sheet of A4, filmed with a phone held over it', f'一把{t.of(filmed)}放在 A4 纸上，手机举在上方拍摄'),
             t('A tool without electricity', '不用电的工具'), t('Level 0', '0 级'),
             t('Put it on a sheet of A4, film once around it with a phone and send us the model.', '放在 A4 纸上，用手机拍一圈，把模型发给我们'),
             [arm, 'Basalt', 'Lumi', yours],
             [t('Put the tool on a sheet of A4 and film once around it', '把工具放在 A4 纸上，用手机绕着拍一圈'),
              t('The page makes the model, and you mark where it is held and where it works', '网页生成模型，你在模型上点出夹持位置和工作部位'),
              t('Enter name and mass and send it to us', '填名称和质量，发给我们')],
             button(t('Film your tool', '去拍一圈'), t.url('publish/scan/'), size='l'), True),
        door(t, 'electric', 'guide/door-electric', t('An opened cordless screwdriver beside the finished tool made from it, standing on its tool module', '打开的充电螺丝刀，旁边立着用它改成的工具，底部是工具模块'),
             t('An electric tool', '用电的工具'), t('Levels 1 and 2', '1 级、2 级'),
             t('Follow the design guide to convert or design it, then send us the files.', '按设计教程改装或设计，把文件发给我们'),
             [arm, 'Basalt', t('Tool module + your tool', '工具模块 + 你的工具')],
             [t('Read the design guide: interface, size limits and supply', '看设计教程：接口、尺寸限制和供电'),
              t('Convert or design your tool like the screwdriver in the example, with free help from our engineers', '照着电动螺丝刀的例子改装或设计，工程师免费协助'),
              t('Send us the files', '把文件发给我们')],
             button(t('Read the design guide', '看设计教程'), t.url('design/'), size='l') + f'<a class="tlink" href="{t.url("publish/files/")}">{t("Already built: send your design", "已经做好了，发送设计")}</a>', True),
        door(t, 'makers', 'guide/door-maker', t('Eight identical nut runners standing in a row', '八把相同的电动扳手排成一排'),
             t('Tool manufacturers', '工具厂家'), '',
             t('You make tools in quantity. Talk to us directly.', '批量生产，直接和我们谈'),
             [yours, t('We design the interface', '我们设计接口'), t('Sold on ToolPlace', '在 ToolPlace 上卖')],
             [t(f'Write to {mail}', f'写邮件到 {mail}'),
              t('We design the interface for your tool', '我们为你的工具设计接口'),
              t('You become a supplier, and customers buy your tool on ToolPlace', '你成为供应商，客户在 ToolPlace 上买到你的工具')],
             button(t.say('makers'), t.url('suppliers/'), size='l'), True),
    ]

    seen = BY_SLUG[SEEN]
    parts = spec([
        (t('Picture', '商品图'), t('The tool on a sheet of A4 (210\u00a0×\u00a0297\u00a0mm), always from the same viewpoint. The sheet shows how large the tool is.', '工具放在一张 A4 纸（210\u00a0×\u00a0297\u00a0mm）上，视角都相同，对着纸就能看出工具有多大')),
        (t('Number', '编号'), t('Each tool has its own number. You can search for it, and it is shown in the order.', '每把工具一个，搜索时能找到它，订单里也写着它')),
        (t.say('provider'), t('Your name or that of your company. Xilume’s own tools say “By Xilume”.', '你的名字或者公司名。熙联迈自己的工具写“熙联迈官方”')),
        (t('Data', '数据'), t('Mass and size on the card, everything else on the page of the tool.', '卡片上有质量和尺寸，其余的写在商品页上')),
        (t('Price', '价格'), t('A tool without a price says “Price on request”.', '没有价格的工具写“询价”')),
    ], cls='pub__parts')
    same = f'''<section class="pub__same" aria-labelledby="same-h">
        <div class="pub__card">{card(t, seen, h='h3', anchor=False, tag='div')}</div>
        <div class="pane pub__text">
          <h2 class="pub__h2" id="same-h">{t('Every picture and every page has the same format', '每把工具的商品图和页面格式相同')}</h2>
          <p>{t('Every picture shows the tool on a sheet of A4. The page of a tool with a provider gives its specifications, its files and how to use it. Xilume’s own tools are listed in the same way.', '商品图里，工具都放在一张 A4 纸上。有提供方的工具，页面上都有参数、文件和使用方法。熙联迈自己的工具也是这样上架的')}</p>
          {parts}
          <p>{t.say('terms')}</p>
          <p class="acts"><a class="tlink" href="{t.url('policy/')}">{t('ToolPlace rules', 'ToolPlace 规则')}</a><a class="tlink" href="{t.tool(seen)}">{t('See a listed tool', '看一把已上架的工具')}</a></p>
        </div>
      </section>'''

    title = t.say('list')
    body = wrap(crumbs(t, [(title, '')]) + head(t, title)
                + f'''
      <div class="pub__ask"><p class="pub__q">{t('Does your tool use electricity?', '你的工具用电吗？')}</p><p>{t('A tool without electricity and an electric tool are listed in different ways. Manufacturers write to us directly.', '不用电的工具和用电的工具，上架的方式不一样。批量生产的厂家直接写信给我们')}</p></div>
      <div class="pub__doors">{''.join(doors)}</div>
      {note(t('Basalt is the base on the robot arm. Lumi is a small base that plugs into Basalt and clamps tools without electricity. The tool module is the part with interface and board inside an electric tool.', 'Basalt 是装在机械臂末端的底座。Lumi 是插在 Basalt 上的小底座，用来夹住不用电的工具。工具模块是用电的工具里带接口和电路板的那一部分'), 'pub__words')}
      {same}''')
    page(t, 'publish/', t('List your tool for robot arms', '发布工具：把你的机械臂末端工具上架'),
         t('Three ways to list a tool: film one without electricity on A4, send your design of an electric one, or write to us as a manufacturer. 0% commission.',
           '三种方式把工具放上 ToolPlace：不用电的工具放在 A4 纸上拍一圈；用电的工具按设计教程改装后发文件；工具厂家直接写信。佣金 0%，没有上架费'),
         body, current='publish', styles=('publish',), share='publish', trail=[(title, SITE + t.url('publish/'))])
