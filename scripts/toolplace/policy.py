"""/toolplace/policy/: the rules of ToolPlace."""
from .core import SITE, page, top

def policy(t):
    li = lambda *rows: '<ul>' + ''.join(f'<li>{r}</li>' for r in rows) + '</ul>'
    mail = '<a href="mailto:contact@xilume.co">contact@xilume.co</a>'
    labels = [
        (t('Coming next', '即将推出'), t('The description and the shape are public. The tool cannot be ordered yet.', '描述和外形已经公开，工具还不能下单')),
        (t('Community', '社区提供'), t('Designed and described by its maker. Xilume has read the description and has not run the tool.', '由作者设计并提供资料，熙联迈核对过描述，没有运行过工具')),
        (t('Xilume tested', '熙联迈实测'), t('Run by Xilume on a real arm. The page names the arm and the date, and shows a clip.', '熙联迈在真实机械臂上运行过，页面写明机械臂和日期，并附实拍视频')),
    ]
    rules = [
        ('list', t('What can be listed', '什么可以上架'), li(t('A tool, a holder or a sensor that a robot arm can carry.', '机械臂能带着用的工具、夹具或传感器'), t('Files or a product page that anyone can open.', '任何人都能打开的文件或产品页'), t('No weapons and no copied designs.', '不接受武器，也不接受抄来的设计'))),
        ('own', t('Who owns the design', '设计归谁'), li(t('You keep all rights to your design.', '设计的全部权利归你'), t('You choose the licence, and the tool&#8217;s page shows it.', '许可证由你选，写在工具页上'), t('While the tool is listed, Xilume may show the design and its description on ToolPlace.', '上架期间，熙联迈可以在 ToolPlace 展示设计和描述'), t(f'To take it down, write to {mail}.', f'想下架，发邮件到 {mail} 即可'))),
        ('fees', t('Fees', '费用'), li(t('0% commission and no listing fee.', '佣金 0%，没有上架费'), t('If this changes, we say so here and by email before it starts.', '如果有变化，会在生效前在这里写明，并用邮件通知'), t('Xilume writes the ToolIF description with you (first one free).', 'ToolIF 描述由熙联迈和你一起写（初次免费）'))),
        ('buy', t('Buying', '购买'), li(t('A request costs nothing and does not commit you to buy.', '提交需求不收费，也不代表你要购买'), t('The quote names the seller, who builds the tool, the price and the lead time.', '报价写明卖方、由谁制作、价格和交期'), t('You pay after you accept the quote.', '你接受报价之后才付款'))),
        ('labels', t('What the labels mean', '标签是什么意思'), f'<table><thead><tr><th>{t("Label", "标签")}</th><th>{t("Meaning", "含义")}</th></tr></thead><tbody>' + ''.join(f'<tr><td>{a}</td><td>{b}</td></tr>' for a, b in labels) + '</tbody></table>'),
        ('safe', t('Safety', '安全'), li(t('Each tool&#8217;s limits are in its description. Keep the robot inside them.', '每把工具的限制写在描述里，机器人要在限制之内运行'), t('Whoever sets up the robot does the risk assessment for it.', '风险评估由搭建机器人的一方负责'), t(f'If a tool is unsafe, write to {mail}. We take it down while we look into it.', f'如果某把工具不安全，请发邮件到 {mail}，核实期间我们会先下架'))),
        ('copy', t('If someone copied your design', '如果有人抄了你的设计'), li(t(f'Send a link to the original to {mail}. We take the copy down while we check.', f'把原设计的链接发到 {mail}，核实期间我们会先下架'))),
    ]
    body = top(t, t('ToolPlace rules', 'ToolPlace 规则'), t('What can be listed, who owns it, and what the labels mean.', '能上架什么、权利归谁、标签是什么意思')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Rules', '规则')}">
        <div class="wrap">
          <div class="rules">{''.join(f"""
            <section class="rule" id="{i}"><h2>{h}</h2>{b}</section>""" for i, h, b in rules)}
          </div>
          <p class="note rules__date">{t('Last changed on 22 December 2026', '最近更新：2026 年 12 月 22 日')}</p>
        </div>
      </section>
    </div>'''
    page(t, 'policy/', t('ToolPlace rules | Xilume', 'ToolPlace 规则 | 熙联迈'),
         t('What can be listed on ToolPlace, who owns a design, what it costs, how buying works and what each label means.',
           'ToolPlace 能上架什么、设计归谁、费用是多少、怎么购买，以及每个标签的含义'),
         body, 'policy', ('/toolplace/toolplace.js',), ('policy',), trail=[(t('Rules', '规则'), SITE + t.url('policy/'))])
