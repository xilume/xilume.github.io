"""/toolplace/policy/: the rules of ToolPlace. In each section the first sentence is the rule itself, the rest explains it."""
from .core import SITE, TOOLS, kv, need, page
from .manual import joined, said

CHANGED = ('2026-12-22', '22 December 2026', '2026 年 12 月 22 日')          # the day the text below was last edited


def policy(t):
    li = lambda *rows: '<ul>' + ''.join(f'<li>{said(r)}</li>' for r in rows) + '</ul>'
    mail = '<a href="mailto:contact@xilume.co">contact@xilume.co</a>'
    day, en, zh = CHANGED
    date = f'<time datetime="{day}">{t(en, zh)}</time>'
    five = f'<small>{t(f"The <a href=\"{t.url()}#tools\">{ {5: "five"}.get(len(TOOLS), len(TOOLS)) } tools</a> from Xilume carry this label today.", f"目前熙联迈的<a href=\"{t.url()}#tools\">{ {5: "五"}.get(len(TOOLS), len(TOOLS)) }把工具</a>都是这个状态")}</small>'
    labels = [
        (t('Coming next', '即将推出'), said(t('The description and the shape are public. The tool cannot be ordered yet.', '描述和外形已经公开，工具还不能下单')) + five),
        (t('Community', '社区提供'), said(t.say('community'))),
        (t('Run on an arm', '已在机械臂上运行'), said(t('Xilume has run the tool on a real arm. The page gives the date and shows a clip.', '熙联迈在真实机械臂上运行过这把工具，页面写明日期，并附实拍视频')))]
    rules = [
        ('list', t('What can be listed', '什么可以上架'), li(
            t('A tool, a holder or a sensor that a robot arm can carry.', '可以装在机械臂末端的工具、夹具或传感器'),
            t('Files or a product page that anyone can open.', '任何人都能打开的文件或产品页'),
            t('No weapons and no copied designs.', '不接受武器和抄袭的设计'))),
        ('own', t('Who owns the design', '设计归谁'), li(
            t('You keep all rights to your design.', '设计的全部权利归你'),
            t('You choose the licence, and the tool&#8217;s page shows it.', '许可由你选，写在工具页上'),
            t.say('files'),
            t('While the tool is listed, Xilume may show the design, its&nbsp;description, its shape and the pictures you send on ToolPlace.', '上架期间，熙联迈可以在 ToolPlace 上展示设计、描述、外形和你发来的图片'),
            t(f'To take it down, write to {mail}. We take the page, the description and the shape down and leave one line at its address.', f'想下架，写信到 {mail}。我们撤下页面、&#8288;描述和外形，原地址只留一句说明'))),
        ('fees', t('Fees', '费用'), li(
            t('ToolPlace takes 0% commission and has no listing fee.', 'ToolPlace 佣金 0%，没有上架费'),
            t.say('earns').replace('收入来自', '收入来自<wbr>'),
            t('If this changes, we say so here and by email before it starts.', '如果有变化，会在生效前在这里写明，并用邮件通知'),
            t('Xilume writes the ToolIF description with you. ', 'ToolIF 描述由熙联迈和你一起写，') + t.say('first'))),
        ('buy', t('Buying', '购买'), li(
            t('A request costs nothing and does not commit you to buy.', '提交需求不收费，也不代表你要购买'),
            t.say('quote'),
            t('For a tool that is coming next, our reply says what we can quote today.', '对即将推出的工具，回复里会告诉你现在能不能报价'),
            t.say('pay'),
            t.say('module'),
            t.say('basalt'))),
        ('labels', t('What the labels mean', '标签的含义'), kv(labels, 'rule__labels')),
        ('addresses', t('Addresses', '地址'), li(
            t('A listing keeps its address.', '每个上架工具的地址保持不变'),
            t('The address of each file stays the same. The content&nbsp;can&nbsp;change: check <code>revision</code> and <code>changed</code> in the file.', '文件地址保持不变，内容可能更新，请查看文件里的 <code>revision</code> 和 <code>changed</code>'),
            t('A listing that was taken down leaves one line at its address.', '下架后，原地址只留一句说明'))),
        ('safe', t('Safety', '安全'), li(
            t('Each tool&#8217;s limits are in its description. Keep the robot inside them.', '每把工具的限值写在描述里，机器人要在限值之内运行'),
            t.say('risk'),
            t(f'If a tool is unsafe, write to {mail}. We reply within one working day and take the listing down if the report holds.', f'如果某把工具不安全，请写信到 {mail}。我们在一个工作日内回复，情况属实就下架'))),
        ('copy', t('If someone copied your design', '如果有人<wbr>抄袭了你的设计'), li(
            t(f'Send a link to the original to {mail}.', f'把原设计的链接发到 {mail}'),
            t('We reply within one working day and take the copy down if the report holds.', '我们在一个工作日内回复，情况属实就下架'))),
        ('data', t('Your data', '你的数据'), li(
            t('The pages set no cookies. Cloudflare hosts the site and counts page views without cookies.', '网页不写 Cookie。网站由 Cloudflare 托管，它统计浏览量，同样不用 Cookie'),
            t('The tools you pick and the arm you enter are saved in this browser only.', '选中的工具和填写的机械臂<wbr>只存在这个浏览器里'),
            t('A model file you open on the Publish page stays on your device. Neither the file nor its name is sent.', '在发布页打开的模型文件留在你的设备上，文件和文件名都不会发送'),
            t(f'A form goes to {mail} through FormSubmit, which keeps it for 30 days. A Google reCAPTCHA check comes before it is sent.', f'表单经 FormSubmit <wbr>发到 {mail}，FormSubmit 保留 30 天。发送前有一步 Google reCAPTCHA 验证'),
            t(f'We use it to answer you. To have it deleted, write to {mail}.', f'我们用它来回复你，想删除就发邮件到 {mail}'),
            t('A maker&#8217;s address is also used to pass requests for the tool to the maker.', '设计者的邮箱也用于把相关需求转给设计者'))),
        ('changes', t('Changes to these rules', '规则的变更'), li(t(f'Last changed on {date}.', f'最近更新：{date}')))]
    index = ''.join(f'<li><a href="#{i}">{h}</a></li>' for i, h, _ in rules)
    text = ''.join(f'''
          <section class="rule" id="{i}" aria-labelledby="{i}-t"><h2 id="{i}-t">{h}</h2>{b}</section>''' for i, h, b in rules)
    title = t('Rules', '规则')
    body = f'''
    <section class="ptop pl-top" aria-labelledby="top-title">
      <div class="wrap">
        <div>
          <h1 id="top-title" class="t-display">{title}</h1>
          <p>{t('What can be listed, who owns a design, how buying works and what happens to your data.', '能上架什么、设计归谁、怎么购买，以及你的数据怎么处理')}</p>
        </div>
        <nav class="pl-index" aria-label="{t('Sections of the rules', '规则目录')}"><ul style="--rows:{(len(rules) + 1) // 2}">{index}</ul></nav>
      </div>
    </section>

    <div class="sheet">
      <div class="band pl-band">
        <div class="wrap">{text}
        </div>
      </div>
    </div>''' + need(t)
    page(t, 'policy/', t('ToolPlace rules: listing, ownership, fees, buying | Xilume', 'ToolPlace 规则：上架、归属、费用与购买 | 熙联迈'),
         t('What can be listed on ToolPlace, who owns a design, what it costs (0% commission, no listing fee), how buying works and what happens to your data.',
           'ToolPlace 能上架什么、设计归谁、费用（佣金 0%，没有上架费）、怎么购买，以及你的数据怎么处理'),
         joined(body), 'policy', ('/toolplace/toolplace.js',), ('policy',), trail=[(title, SITE + t.url('policy/'))], extra={'dateModified': day})
