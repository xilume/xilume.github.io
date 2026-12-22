"""/toolplace/policy/: the rules of ToolPlace. In each section the first sentence is the rule itself, the rest explains it."""
from .core import SITE, TOOLS, kv, need, page

CHANGED = ('2026-12-22', '22 December 2026', '2026 年 12 月 22 日')          # the day the text below was last edited


def policy(t):
    li = lambda *rows: '<ul>' + ''.join(f'<li>{r}</li>' for r in rows) + '</ul>'
    mail = '<a href="mailto:contact@xilume.co">contact@xilume.co</a>'
    five = f'<small>{t(f"The <a href=\"{t.url()}#tools\">{ {5: "five"}.get(len(TOOLS), len(TOOLS)) } tools</a> from Xilume carry this label today.", f"目前熙联迈的<a href=\"{t.url()}#tools\">{ {5: "五"}.get(len(TOOLS), len(TOOLS)) }把工具</a>都是这个状态")}</small>'
    labels = [
        (t('Coming next', '即将推出'), t('The description and the shape are public. The tool cannot be ordered yet.', '描述和外形已经公开，工具还不能下单') + five),
        (t('Community', '社区提供'), t('Designed and described by its maker. Xilume has read the description and has not run the tool.', '由设计者设计并提供资料，熙联迈核对过描述，没有运行过工具')),
        (t('Run on an arm', '已在机械臂上运行'), t('Xilume has run the tool on a real arm. The page gives the date and shows a clip.', '熙联迈在真实机械臂上运行过这把工具，页面写明日期，并附实拍视频'))]
    rules = [
        ('list', t('What can be listed', '什么可以上架'), li(
            t('A tool, a holder or a sensor that a robot arm can carry.', '可以装在机械臂末端的工具、夹具或传感器'),
            t('Files or a product page that anyone can open.', '任何人都能打开的文件或产品页'),
            t('No weapons and no copied designs.', '不接受武器和抄袭的设计'))),
        ('own', t('Who owns the design', '设计归谁'), li(
            t('You keep all rights to your design.', '设计的全部权利归你'),
            t('You choose the licence, and the tool&#8217;s page shows it.', '许可由你选，写在工具页上'),
            t('Your files stay at your link. ToolPlace links to them and does not copy them.', '文件留在你的链接里，ToolPlace 只链接，不复制'),
            t('We send you the page before it is public. It goes live when you say yes.', '页面公开前先发给你看，你同意后才上线'),
            t(f'To take it down, write to {mail} and the page is removed.', f'想下架，写信到 {mail}，页面随即撤下'))),
        ('fees', t('Fees', '费用'), li(
            t('ToolPlace takes 0% commission and has no listing fee.', 'ToolPlace 佣金 0%，没有上架费'),
            t.say('earns'),
            t('If this changes, we say so here and by email before it starts.', '如果有变化，会在生效前在这里写明，并用邮件通知'),
            t('Xilume writes the ToolIF description with you. The first one costs nothing.', 'ToolIF 描述由熙联迈和你一起写，第一份不收费'))),
        ('buy', t('Buying', '购买'), li(
            t('A request costs nothing and does not commit you to buy.', '提交需求不收费，也不代表你要购买'),
            t('Requests come to Xilume first. We write to the maker before a quote goes out.', '需求先到熙联迈，报价发出前我们会先联系设计者'),
            t.say('quote'),
            t('You pay after you accept the quote. Nothing is paid on this site.', '你接受报价之后才付款，网站上不收任何费用'))),
        ('labels', t('What the labels mean', '标签的含义'), kv(labels, 'rule__labels')),
        ('addresses', t('Addresses', '地址'), li(
            t('A listing keeps its address.', '每个上架工具的地址保持不变'),
            t('The address of each file stays the same when the tool is updated.', '工具更新后，文件地址也不变'),
            t('A listing that was taken down leaves a short page at its address that says so.', '下架后，原地址留下一页简短说明'))),
        ('safe', t('Safety', '安全'), li(
            t('Each tool&#8217;s limits are in its description. Keep the robot inside them.', '每把工具的限制写在描述里，机器人要在限制之内运行'),
            t('Whoever sets up the robot does the risk assessment for it.', '风险评估由负责安装调试机器人的一方来做'),
            t(f'If a tool is unsafe, write to {mail}. We take it down while we look into it.', f'如果某把工具不安全，请写信到 {mail}，核实期间我们会先下架'))),
        ('data', t('Your data', '你的数据'), li(
            t('The pages set no cookies. Cloudflare hosts the site and counts page views without cookies.', '网页不写 Cookie。网站由 Cloudflare 托管，它统计浏览量，同样不用 Cookie'),
            t('The tools you pick and the arm you enter are saved in this browser only.', '选中的工具和填写的机械臂<wbr>只存在这个浏览器里'),
            t('A model file you open on the Publish page stays on your device. Neither the file nor its name is sent.', '在发布页打开的模型文件留在你的设备上，文件和文件名都不会发送'),
            t(f'A form goes to {mail} through FormSubmit, which keeps it for 30 days. A Google reCAPTCHA check comes before it is sent.', f'表单经 FormSubmit 发到 {mail}，FormSubmit 保留 30 天。发送前有一步 Google reCAPTCHA 验证'),
            t(f'We use it to answer you. To have it deleted, write to {mail}.', f'我们用它来回复你，想删除就发邮件到 {mail}'))),
        ('copy', t('If someone copied your design', '如果有人<wbr>抄袭了你的设计'), li(
            t(f'Send a link to the original to {mail}. We take the copy down while we check.', f'把原设计的链接发到 {mail}，核实期间我们会先下架')))]
    index = ''.join(f'<li><a href="#{i}">{h}</a></li>' for i, h, _ in rules)
    text = ''.join(f'''
          <section class="rule" id="{i}" aria-labelledby="{i}-t"><h2 id="{i}-t">{h}</h2>{b}</section>''' for i, h, b in rules)
    title, (day, en, zh) = t('Rules', '规则'), CHANGED
    body = f'''
    <section class="ptop pl-top" aria-labelledby="top-title">
      <div class="wrap">
        <div>
          <h1 id="top-title" class="t-display">{title}</h1>
          <p>{t('What can be listed, who owns&nbsp;it, and what the labels mean.', '能上架什么、权利归谁、标签是什么意思')}</p>
          <p class="pl-date">{t('Last changed on ', '最近更新：')}<time datetime="{day}">{t(en, zh)}</time></p>
        </div>
        <nav class="pl-index" aria-label="{t('Sections of the rules', '规则目录')}"><ul>{index}</ul></nav>
      </div>
    </section>

    <div class="sheet">
      <div class="band pl-band">
        <div class="wrap">{text}
        </div>
      </div>
    </div>''' + need(t)
    page(t, 'policy/', t('ToolPlace rules: listing, ownership, fees, buying | Xilume', 'ToolPlace 规则：上架、归属、费用与购买 | 熙联迈'),
         t('What can be listed on ToolPlace, who owns a design, what it costs (0% commission, no listing fee), how buying works and what each label means.',
           'ToolPlace 能上架什么、设计归谁、费用（佣金 0%，没有上架费）、怎么购买，以及每个标签的含义'),
         body, 'policy', ('/toolplace/toolplace.js',), ('policy',), trail=[(title, SITE + t.url('policy/'))], extra={'dateModified': day})
