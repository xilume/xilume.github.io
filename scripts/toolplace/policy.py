"""/toolplace/policy/: the rules of ToolPlace. In each section the first sentence is the rule itself, the rest explains it.
The section "data" is linked from the footer of every page and from every form: keep its id, and change its text whenever a form,
the count of visits or what the browser keeps changes (docs/WEBSITE_CONTACT.md)."""
from .core import MAIL, closing, crumbs, head, menu, page, pane, section, spec, status, wrap
from .data import SITE, TOOLS
from .manual import code, joined

CHANGED = ('2026-12-30', '30 December 2026', '2026 年 12 月 30 日')          # the day the text below was last edited


def policy(t):
    li = lambda *rows: '<ul>' + ''.join(f'<li>{r}</li>' for r in rows) + '</ul>'
    mail = f'<a href="mailto:{MAIL}">{MAIL}</a>'
    day, en, zh = CHANGED
    date = f'<time datetime="{day}">{t(en, zh)}</time>'
    link = lambda path, text: f'<a href="{t.url(path)}">{text}</a>'

    def number(key):
        n = sum(tool['status'] == key for tool in TOOLS)
        shown = f'<span data-catalog-count="{key}">{n}</span>'
        return t(f'{shown} tool{"" if n == 1 else "s"} in the shop today.', f'商城里现在有 {shown} 把')
    labels = [
        (status(t, 'available'), t('We quote a price and a lead time for it, and ship it.', '可以报价和发货')),
        (status(t, 'soon'), t('It cannot ship yet. Our reply to an order says what we can quote today.', '还不能发货。回复订单时，我们写明现在能不能报价'), number('soon')),
        (status(t, 'planned'), t('It has no provider yet. Its picture shows a model. Anybody may build it and list it.', '还没有提供方，图里是模型。谁都可以来做，做好后上架'), number('planned')),
        (t.say('by_xilume'), t('Xilume provides the tool. It has the same page, the same kind of picture and the same data as every other tool.', '由熙联迈提供。页面、商品图和数据的格式与其他工具相同')),
        (t('By another provider', '其他提供方'), t.say('community')),
        (f'{status(t, "yes")}', t(f'It means that Basalt can be mounted on the flange of this arm. It does not mean that a tool has run on it. {link("manual/#differs", "Which arms Basalt supports")}', f'表示 Basalt 可以装在这款机械臂的法兰上，不表示某把工具已经在这款机械臂上<span class="nw">运行过。</span>{link("manual/#differs", "Basalt 支持哪些机械臂")}')),
        (f'{status(t, "plate")}', t('The flange of the arm has another hole pattern. An adapter plate from Xilume goes between the flange and Basalt. The plate is coming soon and cannot ship yet.', '机械臂法兰的孔位不同，法兰和 Basalt 之间加一块熙联迈的转接板。转接板即将推出，现在还不能发货'))]
    rules = [
        ('list', t('What can be listed', '什么可以上架'), t('Listing', '上架'), li(
            t('A tool that a robot arm can use, with or without electricity.', '机械臂末端用的工具，用电的和不用电的都可以'),
            t(f'A tool without electricity needs a model made from a video of it on a sheet of A4. If the video gives no model, a 3D file of the tool will do. An electric tool needs its 3D file. {link("publish/", "How to list a tool")}', f'不用电的工具需要一个模型，由它在 A4 纸上的视频生成；视频生成不了模型时，可以用它的 3D 文件。用电的工具需要 3D 文件。{link("publish/", "怎样上架")}'),
            t('You see the product page first. The tool is listed after you confirm it.', '商品页先发给你看，你确认后才上架'),
            t('No weapons and no copied designs.', '不接受武器和抄袭的设计'))),
        ('own', t('Who owns the design', '设计归谁'), t('Ownership', '归属'), li(
            t('You keep all rights to your design.', '设计的全部权利归你'),
            t('You choose the licence, and the page of the tool shows it. While you have not decided, the page is not public.', '许可由你选，写在商品页上。还没有选好的时候，页面不公开'),
            t('While the tool is listed, Xilume may show its page, its model, its description and the pictures you send on ToolPlace. Files behind a link of yours stay where they are.', '上架期间，熙联迈可以在 ToolPlace 上展示商品页、模型、描述和你发来的图片。放在你自己链接里的文件留在原处'),
            t(f'To take it down, write to {mail}. We remove the page, the pictures and the files, and one line stays at its address.', f'想下架，写信到 {mail}。我们撤下页面、图片和文件，原地址只留一句说明'))),
        ('fees', t('Fees', '费用'), t('Fees', '费用'), li(
            t('ToolPlace takes 0% commission and has no listing fee.', 'ToolPlace 佣金 0%，没有上架费'),
            t('On ToolPlace Xilume earns from its own products: the bases, the tool module in each electric tool, and its own tools.', '熙联迈在 ToolPlace 上的收入来自自己的产品：底座、用电的工具里的工具模块，以及熙联迈自己的工具'),
            t('Xilume writes the ToolIF description of an electric tool with you. The first description costs nothing.', '用电的工具，ToolIF 描述由熙联迈和你一起写，第一份描述不收费'),
            t('If this changes, we say so here and by email before it starts.', '如果有变化，会在生效前在这里写明，并用邮件通知'))),
        ('buy', t('Buying', '购买'), t('Buying', '购买'), li(
            t('Placing an order costs nothing and does not commit you to buy.', '提交订单不收费，也不代表你一定要购买'),
            t('You get a reply within one working day. It gives the price and the lead time of what we can quote today and says what cannot ship yet. A quote also says who builds the tool.', '一个工作日内收到回复：能报价的写明价格和交期，还不能发货的也会说明。报价里还写明由谁制作'),
            t('You pay only after you accept the quote. Nothing is paid on this site.', '接受报价之后才付款，网站上不收款'),
            t('Each arm needs one Basalt. An arm marked “Adapter plate first” also needs one adapter plate for each Basalt. An electric tool holds a tool module from Xilume, and a tool without electricity is clamped in Lumi. The adapter plate, the tool module and Lumi are coming soon.', '每台机械臂需要一个 Basalt。标着“先装转接板”的机械臂，每个 Basalt 还要配一块转接板。用电的工具里有一个熙联迈的工具模块，不用电的工具夹在 Lumi 上。转接板、工具模块和 Lumi 即将推出'),
            t('You can order for an arm that is to be confirmed. We check its flange with you in our reply.', '待确认的机械臂可以下单，我们在回复里和你确认法兰'),
                t(f'An order for an arm that Basalt does not support yet cannot be placed. Leave your email address on the {link("base/", "page of the base")} and we write to you when there is a base for it.', f'Basalt 暂不支持的机械臂，订单还不能提交。在{link("base/", "选底座")}页留下邮箱，有底座时我们通知你'))),
        ('labels', t('What the labels mean', '标签的含义'), t('Labels', '标签'), spec(labels)),
        ('addresses', t('Numbers and addresses', '编号和地址'), t('Addresses', '地址'), li(
            t('A listed tool keeps its item number and its address.', '上架的工具，编号和地址都不变'),
            t(f'The addresses of its files stay the same as well. Their content can change: check {code("revision")} and {code("changed")} in the file.', f'文件的地址也不变，内容可能更新，请看文件里的 {code("revision")} 和 {code("changed")}'),
            t('When a planned tool has a provider, it gets a new number and a new address. The old address leads to the new page.', '规划中的工具有了提供方以后，会有新的编号和地址，原来的地址自动跳转到新页面'),
            t('The number and the address of a tool that was taken down are not given to another tool.', '下架的工具，编号和地址不再给别的工具用'))),
        ('safe', t('Safety', '安全'), t('Safety', '安全'), li(
            t('Keep the robot inside the limits of the tool.', '机器人要在工具的限值之内运行'),
            t.say('risk'),
            t(f'If a tool is unsafe, write to {mail}. We reply within one working day and take the tool down if the report holds.', f'如果某把工具不安全，请写信到 {mail}。我们在一个工作日内回复，情况属实就下架'))),
        ('copy', t('If someone copied your design', '如果有人抄袭了你的设计'), t('Copies', '抄袭'), li(
            t(f'Send a link to the original to {mail}.', f'把原设计的链接发到 {mail}'),
            t('We reply within one working day and take the copy down if the report holds.', '我们在一个工作日内回复，情况属实就下架'))),
        ('data', t('Your data', '你的数据'), t('Your data', '你的数据'), li(
            t('This site does not use cookies. What you choose stays in your browser until you send a form.', '网站不使用 Cookie。你选的东西留在你的浏览器里，直到你发送表单'),
            t('Your browser keeps the arm, the base and the tools in your cart. Xilume does not see them before you place the order.', '购物车里的机械臂、底座和工具保存在你的浏览器里，提交订单之前熙联迈看不到'),
            t('A video you open on the page for tools without electricity stays on your device, and so does a 3D file you open on the page for electric tools. Neither the file nor its name is sent.', '在“不用电的工具”页打开的视频、在“用电的工具”页打开的 3D 文件，都留在你的设备上。文件和文件名都不会发送'),
            t('An order sends the arm, the bases, the tools with their quantities, and your email address. A form for a tool sends what you entered and the figures measured from your file.', '订单发送机械臂、底座、工具和数量，以及你的邮箱。上架工具的表单发送你填的内容，以及从文件里量出的数字'),
            t(f'Forms go to {mail} through FormSubmit, which keeps them for 30 days. A Google reCAPTCHA check comes before they are sent. {"<a href=\"https://formsubmit.co/privacy.pdf\">FormSubmit’s privacy policy</a>"}', f'表单经 FormSubmit 发到 {mail}，FormSubmit 保留 30 天。发送前有一步 Google reCAPTCHA 验证。{"<a href=\"https://formsubmit.co/privacy.pdf\">FormSubmit 隐私政策</a>"}'),
            t('We use your details to answer you. The address you leave to hear about a base is used for that one email and nothing else. The address of a provider is also used to pass on orders for the tool.', '你的信息用于回复你。为底座通知留下的邮箱，只用于那一封通知邮件。提供方的邮箱也用于把相关的订单转给他'),
            t('Your email address, the link to your video and the names of your files are never published.', '你的邮箱、视频链接和文件名不会公开'),
            t(f'To have your details deleted, write to {mail}.', f'想删除你的信息，写信到 {mail}'),
            t('Cloudflare hosts the site and counts page views without cookies.', '网站由 Cloudflare 托管，它统计浏览量，同样不用 Cookie'))),
        ('changes', t('Changes to these rules', '规则的变更'), t('Changes', '变更'), li(t(f'Last changed on {date}.', f'最近更新：{date}')))]
    title = t.say('rules')
    text = ''.join(section(key, name, body, cls='rule') for key, name, _, body in rules)
    body = wrap(head(t, title, t('What can be listed, who owns a design, how buying works and what happens to your data.', '什么可以上架、设计归谁、怎么购买，以及你的数据怎么处理'), above=crumbs(t, [(title, '')]))
                + pane(menu(t, [(key, short) for key, _, short, _ in rules]) + text) + closing(t))
    page(t, 'policy/', t('Rules: listing, ownership, fees, buying, data', '规则：上架、归属、费用、购买和数据'),
         t('What can be listed on ToolPlace, who owns a design, what it costs (0% commission, no listing fee), how buying works and what happens to your data.',
           'ToolPlace 什么可以上架、设计归谁、费用（佣金 0%，没有上架费）、怎么购买，以及你的数据怎么处理'),
         joined(body), styles=('policy',), share='shop', trail=[(title, SITE + t.url('policy/'))], extra={'dateModified': day})
