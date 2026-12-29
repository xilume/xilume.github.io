"""/toolplace/suppliers/: for manufacturers who make tools in quantity. One picture, four steps, our address, four lines to write. No form."""
from .core import SITE, crumbs, head, numbered, page, pane, wrap
from .guide import letter, mail_link


def suppliers(t):
    name = t.say('makers')
    href = mail_link(t('Tool manufacturer', '工具厂家合作'),
                     t('Product page or model: / Quantity: / Supply and power: / Can the housing be changed:', '产品页面或型号： / 数量： / 供电和功率： / 外壳能不能改：'))
    steps = [t('You write and tell us which tool it is.', '你写信告诉我们是哪一款工具'),
             t('We design the interface for it: the mount face, the tool module and a description that robots can read.', '我们为它设计接口：安装面、工具模块和一份机器人能读的描述'),
             t('You make the tool with the interface and become a supplier on ToolPlace.', '你生产带接口的工具，<span class="ib">成为 ToolPlace 的供应商</span>'),
             t('Customers choose their arm and base, and order your tool in the shop.', '客户选好机械臂和底座，<span class="ib">在商城里就能订到你的工具</span>')]
    facts = [t('0% commission, no listing fee', '佣金 0%，没有上架费'), t('One email is enough to start', '写一封邮件就可以开始'),
             t('Xilume earns from the base and the tool module in each electric tool', '熙联迈的收入来自底座和每把用电的工具里的工具模块'),
             t('The base, Basalt, gives a tool 24&nbsp;V, up to 3&nbsp;A (72&nbsp;W)', '底座 Basalt 给工具 24&nbsp;V，最大 3&nbsp;A（72&nbsp;W）'),
             t('We agree on the cost of the interface design, the quantity and the dates by email', '接口设计的费用、数量和交期在邮件里谈')]
    lines = [t('A link to the product page, or the model', '产品页面的链接，或者型号'), t('Quantity: roughly how many you make a month or a batch', '数量：每月或每批大约生产多少'),
             t('Supply and power: voltage, current or watts, and whether it runs on a battery or&nbsp;a&nbsp;cord', '供电和功率：电压、电流或瓦数，用电池还是电源线'), t('Whether the housing can be changed', '外壳能不能改')]
    src, alt = '/images/toolplace/guide/door-maker', t('Eight identical nut runners standing in a row', '八把相同的电动扳手站成一排')
    top = head(t, name, t('You make tools in quantity. We design our interface for your tool, so that a robot arm can pick it up and use it, and customers find it on ToolPlace.', '你批量生产工具，我们为你的工具设计接口。之后机器人可以更换并使用它，客户在 ToolPlace 上找到它'), above=crumbs(t, [(name, '')]))
    first = pane(f'''<div class="su-top__text"><h2>{t('The terms', '合作条件')}</h2>
          <ul class="su-facts">{''.join(f'<li>{x}</li>' for x in facts)}</ul></div>
        <figure class="su-top__pic"><img src="{src}.webp" srcset="{src}-s.webp 800w, {src}.webp 1600w" sizes="(max-width: 899px) 100vw, 640px" width="1600" height="1067" alt="{alt}" fetchpriority="high" decoding="async" style="max-height:none"></figure>''', 'su-top')
    write = pane(f'''<div class="su-mail"><h2>{t('Four lines for your first email', '第一封邮件里请写四项')}</h2>{numbered(lines)}</div>
        <div class="su-to">{letter(t, href)}</div>''', 'su-write', 'section')
    how = pane(f'''<h2>{t('What we do together', '我们一起做什么')}</h2><ol class="su-steps">{''.join(f'<li><p>{x}</p></li>' for x in steps)}</ol>''', 'su-how', 'section')
    makers = f'<a class="tlink" href="{t.url("publish/")}">{t.say("list")}</a>'
    last = f'<p class="su-last">{t(f"If you build one tool or a few, see “{makers}”.", f"只做一把或几把的话，请看{makers}")}</p>'
    page(t, 'suppliers/', t('Tool manufacturers: supply tools for robot arms', '工具厂家合作：为你的工具设计接口'),
         t('You make tools in quantity. We design our interface for your tool, so robots can use it and customers find it on ToolPlace. 0% commission, no listing fee.',
           '面向批量生产工具的厂家：我们为你的工具设计接口，机器人可以更换并使用它，客户在 ToolPlace 上找到它。佣金 0%，没有上架费'),
         wrap(f'<div class="su">{top}{first}{how}{write}{last}</div>'), styles=('guide',), share='suppliers', trail=[(name, f'{SITE}{t.url("suppliers/")}')])
