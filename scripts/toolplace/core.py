"""The frame of the shop: what more than one ToolPlace page uses.

    data       CATEGORIES, TOOLS, BY_SLUG, DESIGNS, REMOVED, SHAPES, FILE_KB, ROOT, SITE (read in data.py, passed on here)
    words      WORDS and SAY: every text that more than one page shows, in both languages. Lang gives one language at a time
    page()     a whole page: head, shop bar with search and cart, step line, the cart, one live region
    layout     wrap, cols, pane, crumbs, head, menu, section, closing
    a tool     picture, card, cards, seat, figures, status, mark, price, provider, buy, stepper, lumi
    the order  cart, stepline, bar, often
    lists      filters, filter_row, group, picked, sortbar, more, empty
    text       table, spec, numbered, note, notes
    forms      button, field, number, select, choices
    over it    dialog

Each part is one function that returns HTML. Its look is in toolplace/toolplace.css, what moves in toolplace/toolplace.js.
The kit page (scripts/toolplace/kit.py) shows every part in every state; FRAME.md of the build describes each one."""
from html import escape
from pathlib import Path
import json
import re
from urllib.parse import quote

from . import designs
from .data import BY_SLUG, CATEGORIES, DESIGNS, FILE_KB, PICTURES, ROOT, SHAPES, SITE, TOOLS, mm

HERE = Path(__file__).resolve().parent
NB = '&#8209;'          # a hyphen that does not break a standard's name
REMOVED = designs.removed()
MAIL = 'contact@xilume.co'
ISO = 'ISO 9409‑1‑50‑4‑M6'          # the flange Basalt bolts to, with hyphens that do not break
CATEGORY = {c['key']: c for c in CATEGORIES}


# ---------------------------------------------------------------- words: one string each, English first (COPY.md, sections 1, 2, 4 and 5)
WORDS = {
    # 1.1 one name per action
    'shop': ('Shop', '商城'),
    'shop_tools': ('Shop tools', '选购工具'),
    'pick': ('Choose', '选择'),
    'picked': ('Chosen', '已选择'),
    'pick_arm': ('Choose your arm', '选机械臂'),
    'pick_base': ('Choose the base', '选底座'),
    'pick_basalt': ('Choose Basalt', '选择 Basalt'),
    'pick_basalt_go': ('Choose Basalt and go to the tools', '选择 Basalt，去选工具'),
    'add': ('Add to cart', '加入购物车'),
    'cart': ('Cart', '购物车'),
    'to_order': ('Go to order', '去下单'),
    'place': ('Place order', '提交订单'),
    'change': ('Change', '更换'),
    'change_arm': ('Change the arm', '更换机械臂'),
    'remove': ('Remove', '移除'),
    'notify': ('Tell me when there is a base', '有底座时通知我'),
    'list': ('List a tool', '发布工具'),
    'guide': ('Design guide', '设计教程'),
    'makers': ('For tool manufacturers', '工具厂家合作'),
    'manual': ('Manual', '使用手册'),
    'rules': ('Rules', '规则'),
    'arms': ('Robot arms', '机械臂库'),
    'search': ('Search', '搜索'),
    'clear': ('Clear', '清除'),
    'clear_all': ('Clear all filters', '清除全部筛选'),
    'back_shop': ('Back to the shop', '回到商城'),
    'mail': ('Write an email', '写邮件'),
    'copy_mail': ('Copy the address', '复制邮箱'),
    'send_tool': ('Send the tool details', '发送工具资料'),
    'send_design': ('Send your design', '发送设计'),
    # 1.2 things
    'step1': ('Robot arm', '机械臂'),
    'step2': ('Base', '底座'),
    'step3': ('Tools', '工具'),
    'step4': ('Order', '下单'),
    'your_order': ('Your order', '确认订单'),
    'l0': ('No electricity', '不用电'),
    'l1': ('Sensing', '带传感器'),
    'l2': ('Powered', '带驱动'),
    'level': ('Level {n}', '{n} 级'),
    'l0_lumi': ('No electricity, clamped in Lumi', '不用电，夹在 Lumi 上'),
    'on_basalt': ('{level}, on Basalt', '{level}，装在 Basalt 上'),
    'module': ('Tool module', '工具模块'),
    'wrist': ('wrist', '末端'),
    'maker': ('Maker', '厂商'),
    'provider': ('Provider', '提供方'),
    # 1.3 status words
    'soon': ('Coming soon', '即将推出'),
    'planned': ('Planned', '规划中'),
    'available': ('Available', '可订购'),
    'by_xilume': ('By Xilume', '熙联迈官方'),
    'by_name': ('By {name}', '{name} 提供'),
    'no_maker': ('No provider yet', '暂无提供方'),
    'no_maker_card': ('No provider', '暂无提供方'),          # beside the number on the card, where a phone has room for one line
    'no_name': ('Provider not named', '提供方未署名'),
    'ask_price': ('Price on request', '询价'),
    'yes': ('Basalt supports it', 'Basalt 支持'),
    'plate': ('Adapter plate first', '先装转接板'),
    'no': ('Not supported yet', '暂不支持'),
    'ask': ('To be confirmed', '待确认'),
    'dev': ('In development', '开发中'),
    'same': ('Matches', '一致'),
    'differs': ('Different', '不一致'),
    'unpublished': ('No data', '未查到'),
    'ended': ('Earlier model', '旧型号'),
    'none': ('—', '—'),
    'optional': ('Optional', '选填'),
    # 1.4 sentences used on more than one page
    'why_arm': ('Tools go on a base, and the base bolts to the flange of your arm. That is why the order starts with the arm.', '工具装在底座上，底座装在机械臂法兰上，所以先选机械臂'),
    'no_pay': ('Nothing is paid now. You get a reply within one working day. It gives the price and the lead time of what we can quote today and says what cannot ship yet. You pay only after you accept the quote.', '现在不付款。一个工作日内收到回复：能报价的写明价格和交期，还不能发货的也会说明。接受报价之后才付款'),
    'reply': ('We reply within one working day.', '我们在一个工作日内回复'),
    'soon_note': ('Coming soon, so it cannot ship yet.', '即将推出，现在还不能发货'),
    'supports': (f'“Basalt supports it” means that the flange of the arm has the {ISO} pattern: four M6 holes on a 50 mm circle, which the seven-hole pattern also contains. Basalt then bolts straight on. Supply and bus come from the wrist where it has 24 V and CAN or RS‑485. Whatever is missing there comes from a cable outside the arm.',
                 f'“Basalt 支持”的意思是：机械臂法兰上有 {ISO} 的孔位（50 mm 圆周上四个 M6，七孔法兰也包含这四个孔），Basalt 可以直接用螺钉装上。末端有 24 V 和 CAN（或 RS‑485）时，供电和总线从末端接。缺哪一项，就从机械臂外部接电缆'),
    'plates': ('“Adapter plate first” means that the flange of the arm has another hole pattern, and that Xilume has an adapter plate for this arm. The plate bolts to the flange, and Basalt bolts to the plate. The plate is coming soon and cannot ship yet.',
               '“先装转接板”的意思是：机械臂法兰的孔位不同，中间要加一块熙联迈的转接板。转接板装在法兰上，Basalt 装在转接板上。转接板即将推出，现在还不能发货'),
    'basalt_is': ('Basalt is the tool base that stays on the arm. Four M6 screws hold it on the flange, and it gives electric tools 24 V and CAN. To change a tool: press, twist 40°, lift.', 'Basalt 是留在机械臂上的工具底座：用四颗 M6 螺钉装在法兰上，给用电的工具接通 24 V 和 CAN。换工具时按下，旋转 40°，抬起'),
    'lumi_is': ('Lumi is a small base that plugs into Basalt. It clamps tools that need no electricity, such as a spatula or a brush.', 'Lumi 是插在 Basalt 上的小底座，用来夹住锅铲、刷子这类不用电的工具'),
    'load': ('This is the tool alone. Basalt and the workpiece add to the load. Our reply gives the mass of Basalt.', '只算工具本身，Basalt 和工件的质量要另外加上。Basalt 的质量在回复里给出'),
    'load_plate': ('This is the tool alone. The adapter plate, Basalt and the workpiece add to the load. Our reply gives the mass of Basalt.', '只算工具本身，转接板、Basalt 和工件的质量要另外加上。Basalt 的质量在回复里给出'),
    'diagram': ('Makers publish payload for a load close to the flange. For a long tool, check the load diagram in the manual of your arm.', '厂商公布的负载按重物靠近法兰计算，工具较长时请对照机械臂手册里的负载图'),
    'risk': ('The limits protect the tool and the work, not the people near it. Whoever sets up the robot does the risk assessment for the whole cell.', '这些限值保护的是工具和工件，不保护旁边的人。整个工位的风险评估由负责安装调试的人来做'),
    'terms': ('ToolPlace takes 0% commission and has no listing fee. You keep all rights to your design. You need no account.', 'ToolPlace 佣金 0%，没有上架费。设计的全部权利归你。不用注册'),
    'community': ('The design and its figures come from the provider. Xilume has not run this tool on an arm.', '设计和数据由提供方给出，熙联迈没有在机械臂上运行过这把工具'),
    'picture': ('Every tool is shown on a sheet of A4 (210 × 297 mm), from the same viewpoint and at the same scale, so sizes can be compared by eye.', '每把工具都放在一张 A4 纸（210 × 297 mm）上，视角和比例都相同，大小可以直接比较'),
    'sources': ('The figures are copied from public documents, most of them on the makers’ own websites, and every row names its source. For a few arms the flange comes from the mounting documents of a tool manufacturer; the row says so. “No data” means that we found no public figure. A listing here does not mean that the maker endorses Xilume.', '数据摘自公开的资料，大多来自厂商自己的网站，每一行都带来源。少数机械臂的法兰数据来自工具厂家的安装资料，该行会注明。“未查到”表示我们没有查到公开数据。列在这里不代表厂商认可熙联迈'),
    'storage_off': ('This browser does not let the site save data, so the cart is not kept when you leave this page.', '这个浏览器不允许网站保存数据，离开这一页后购物车不会保留'),
    # {mail}: the address as a link, written by toolplace.js
    'storage_line': ('This browser does not let the site save data, so your arm and your tools are lost on the next page. Please email us the model of your arm and the tools you want: {mail}', '这个浏览器不允许网站保存数据，选好的机械臂和工具到下一页就没有了。请把机械臂型号和需要的工具发到 {mail}'),
    'other_tab': ('The order was changed in another tab. This page now shows the new state.', '订单在另一个标签页里改过，这里已经更新'),
    # 2.1 the shop bar
    'bar_label': ('ToolPlace shop', 'ToolPlace 商城导航'),
    'search_tools': ('Search tools', '搜索工具'),
    'search_tools_hint': ('Search tools, for example “drive screws”', '搜索工具，例如“拧螺丝”'),
    'search_arms': ('Search robot arms', '搜索机械臂'),
    'search_arms_hint': ('Search by maker or model, for example UR5e', '搜索厂商或型号，例如 UR5e'),
    'clear_search': ('Clear the search', '清除搜索'),
    'often': ('Common searches', '常用搜索'),
    # 2.2 the step line
    'steps_label': ('Steps of the order', '订单步骤'),
    'step_done': ('done, select to change it', '已完成，点击可以修改'),
    'step_now': ('current step', '当前步骤'),
    'step_shut': ('not open yet', '还不能进行'),
    # 3.2 lists
    'all': ('All', '全部'),
    'more_values': ('More', '更多'),
    'fewer_values': ('Fewer', '收起'),
    'chosen': ('Chosen', '已选'),
    'sort': ('Sort by', '排序'),
    'view': ('View', '显示方式'),
    'filters': ('Filters', '筛选'),
    'show_more': ('Show more ({n} left)', '显示更多（还有 {n} 把）'),
    'all_shown': ('All {n} tools are shown.', '已显示全部 {n} 把工具'),
    'show_more_arms': ('Show more ({n} left)', '显示更多（还有 {n} 款）'),
    'all_shown_arms': ('All {n} robot arms are shown.', '已显示全部 {n} 款机械臂'),
    # 4 the product card
    'mass': ('Mass', '质量'),
    'size': ('Size', '尺寸'),
    'supply': ('Supply', '供电'),
    'power': ('Electricity', '用电'),
    'status': ('Status', '状态'),
    'supply_a': ('24 V, up to {a} A', '24 V，最大 {a} A'),
    'alt': ('{name} on a white sheet of A4', '{name}，放在一张白色 A4 纸上'),
    'alt_planned': ('A model of the {name} on a white sheet of A4', '{name} 的模型，放在一张白色 A4 纸上'),
    # 5 the cart
    'cart_label': ('Cart and progress of the order', '购物车和订单进度'),
    'cart_empty': ('Cart, no tools', '购物车，没有工具'),
    'slot_arm': ('Step 1: find your model', '第 1 步：找到你的型号'),
    'slot_base': ('Step 2: we recommend one for its flange', '第 2 步：按法兰推荐'),
    'slot_tools': ('Step 3: choose them in the shop', '第 3 步：在商城里挑选'),
    'slot_order': ('Step 4: order with your email address. Nothing is paid now.', '第 4 步：填一个邮箱下单，现在不付款'),
    'close': ('Close', '关闭'),
    'total': ('Total', '合计'),
    # 8.4, 14 and the parts of the frame that COPY.md had no line for (section 2.5 there)
    'menu_label': ('On this page', '本页内容'),
    'crumbs_label': ('You are here', '当前位置'),
    'skip': ('Skip to content', '跳到正文'),
    'home': ('Home', '首页'),
    'closing': ('If the tool you need is not here, you can build it.', '没有你要的工具，可以由你来做'),
}

# What toolplace.js says and writes. It reads these from the page, so a text is changed here and nowhere else.
# {name} a tool (in waited, need_arm, need_base, waited_line, gone and gone_all the words of XLOrder.waiting(): one name or several, with their quotation marks), {arm} maker and model, {model}, {maker}, {flange}, {n}, {k}, {kg}, {mm}. A key that ends with _1 is the English form for one.
SAY = {
    # 2.4 messages in the live region
    'added': ('“{name}” is in your cart.', '“{name}”已加入购物车'),
    'added_first': ('“{name}” is in your cart. When you have all your tools, select “Go to order”.', '“{name}”已加入购物车。选完工具后点“去下单”'),
    'added_lumi': ('“{name}” is in your cart. A tool without electricity is clamped in Lumi, so one Lumi was added as well.', '“{name}”已加入购物车。不用电的工具要夹在 Lumi 上，所以同时加入了 1 个 Lumi'),
    'added_share': ('“{name}” is in your cart. It shares the Lumi with your other tools without electricity.', '“{name}”已加入购物车，和其他不用电的工具共用同一个 Lumi'),
    'waited': ('Arm and base are chosen. Your cart now holds {name}, which you picked earlier.', '机械臂和底座已选好。你之前选的{name}已加入购物车'),
    'qty': ('“{name}” × {n}', '“{name}” × {n}'),
    'qty_plain': ('{name} × {n}', '{name} × {n}'),
    'limit': ('The cart takes at most 99 of one tool. If you need more, tell us when you get our reply.', '每种工具最多 99 把。需要更多，请在收到回复后告诉我们'),
    'removed': ('“{name}” was removed.', '“{name}”已移除'),
    'gone': ('{name} is no longer in the shop and was removed from your order.', '{name}已下架，已从订单移除'),
    'gone_all': ('{name} are no longer in the shop and were removed from your order.', '{name}已下架，已从订单移除'),
    'removed_lumi': ('“{name}” was removed. No tool without electricity is left, so Lumi was removed as well.', '“{name}”已移除。购物车里没有不用电的工具了，Lumi 也一并移除'),
    'need_arm': ('Choose your arm and the base first. After that, {name} will go into the cart.', '先选机械臂和底座，选好后{name}会加入购物车'),
    'need_base': ('Choose the base first. After that, {name} will go into the cart.', '先选底座，选好后{name}会加入购物车'),
    'not_now': ('Basalt does not support the {arm} yet, so tools cannot go into the cart now.', 'Basalt 暂不支持 {arm}，现在不能把工具加入购物车'),
    'arm_changed': ('The arm is now the {arm}.', '机械臂已换成 {arm}'),
    'arm_changed_both': ('The arm is now the {arm}. Base and tools are kept.', '机械臂已换成 {arm}，底座和工具保留'),
    'arm_changed_base': ('The arm is now the {arm}. The base is kept.', '机械臂已换成 {arm}，底座保留'),
    'arm_changed_tools': ('The arm is now the {arm}. Your tools are kept. Please choose the base again.', '机械臂已换成 {arm}，工具保留，请重新选底座'),
    'arm_changed_no': ('The arm is now the {arm}. Basalt does not support it yet, so the base was removed from the order.', '机械臂已换成 {arm}。Basalt 暂不支持它，底座已从订单移除'),
    'arm_changed_no_tools': ('The arm is now the {arm}. Basalt does not support it yet, so the base was removed from the order. Your tools are kept.', '机械臂已换成 {arm}。Basalt 暂不支持它，底座已从订单移除，工具保留'),
    'mail_copied': (f'{MAIL} copied.', f'已复制 {MAIL}'),
    # 2.2 the step line
    'by_hand_model': ('{model} (entered by hand)', '{model}（自己填写）'),
    'pieces': ('{n}', '{n} 把'),
    # 4 the stepper of a tool
    'less': ('One “{name}” fewer', '减少“{name}”的数量'),
    'qty_name': ('Quantity of “{name}”', '“{name}”的数量'),
    'more': ('One more “{name}”', '增加“{name}”的数量'),
    'in_cart': ('{n} in your cart', '购物车里有 {n} 把'),
    # 5.1 the cart: what is always there
    'payload': ('Payload {kg} kg', '负载 {kg} kg'),
    'reach': ('Reach {mm} mm', '臂展 {mm} mm'),
    'flange': ('Flange {flange}', '法兰 {flange}'),
    'by_hand': ('Entered by hand', '自己填写'),
    'flange_other': ('another pattern', '其他规格'),
    'flange_none': ('Flange: no data', '法兰：未查到'),
    'each_arm': ('One for each arm', '每台机械臂一个'),
    'plate_name': ('B601 plate', 'B601 转接板'),          # armdata.PLATES
    'plate_block': ('Plate', '转接板'),
    'plate_each': ('One for each Basalt', '每个 Basalt 配一块'),
    'lumi_share': ('Tools without electricity share one Lumi. Raise the number if each tool is to have its own.', '不用电的工具共用一个 Lumi。想让每把工具各有一个，就把数量调大'),
    'qty_of': ('Quantity of {name}', '{name} 的数量'),
    'remove_name': ('Remove “{name}”', '移除“{name}”'),
    'n_tools': ('{n} tools', '共 {n} 把工具'),
    'n_tools_1': ('1 tool', '共 1 把工具'),
    'n_kinds': ('{n} tools of {k} kinds', '共 {n} 把工具，{k} 种'),
    'n_kinds_1': ('{n} tools of 1 kind', '共 {n} 把工具，1 种'),
    'fine': ('Nothing is paid now. The next step asks for one thing, your email address.', '现在不付款。下一步只填一个邮箱'),
    'bar_tools': ('{model} · {n} tools', '{model} · {n} 把工具'),
    'bar_tools_1': ('{model} · 1 tool', '{model} · 1 把工具'),
    'open_cart': ('Open the cart', '打开购物车'),
    # 5.2 the cart: its states
    'no_base': ('Choose the base next. After that, tools can go into the cart.', '下一步选底座。选好之后就可以把工具加入购物车'),
    'unsupported': (f'Basalt does not support this arm yet. Flange of the arm: {{flange}}. Basalt uses {ISO}. Bases for other flanges are in development.', f'Basalt 暂不支持这款机械臂：法兰是 {{flange}}，Basalt 用 {ISO}。其他规格的底座在开发中'),
    'kept': ('The tools in your cart are kept. Order them after you change the arm, or once there is a base.', '购物车里的工具会保留，换一款机械臂或等到有底座时再下单'),
    'flange_ask': ('Flange to be confirmed: we found no complete public figures for it. You can go on with base and tools, and we confirm it with you in our reply.', '法兰待确认：没有查到完整的公开数据。可以继续选底座和工具，我们在回复里和你确认'),
    'flange_ask_own': ('Flange to be confirmed: you did not enter the flange. You can go on with base and tools, and we confirm it with you in our reply.', '法兰待确认：你没有填法兰。可以继续选底座和工具，我们在回复里和你确认'),
    'no_tools': ('No tools yet. Find the tool you need on the left and select “Add to cart”.', '还没有工具。在左边找到要用的工具，点“加入购物车”'),
    'no_tools_shop': ('No tools yet. Find the tool you need in the shop and select “Add to cart”.', '还没有工具。在商城里找到要用的工具，点“加入购物车”'),
    'basalt_alone': ('You can also order without tools.', '不选工具也可以下单'),
    'first_tool': ('Added. Go on choosing, then select “Go to order”.', '已加入。继续选工具，选完后点“去下单”'),
    'lumi_added': ('“{name}” needs no electricity and is clamped in Lumi, so one Lumi was added.', '“{name}”不用电，要夹在 Lumi 上，所以加了 1 个 Lumi'),
    'lumi_zero': ('Your cart holds tools without electricity. They are clamped in Lumi and cannot go on Basalt without one.', '购物车里有不用电的工具，它们要夹在 Lumi 上，没有 Lumi 就装不到 Basalt 上'),
    'waited_line': ('Your cart now holds {name}, which you picked earlier.', '你之前选的{name}已加入购物车'),
    'soon_line': ('Coming soon. It cannot ship yet.', '即将推出，现在还不能发货'),
    'soon_cart': ('Items marked “Coming soon” cannot ship yet.', '标着“即将推出”的还不能发货'),
    'planned_line': ('Items marked “Planned” have no provider yet.', '标着“规划中”的还没有提供方'),
    # 9 and 9.1 the same cart on the order page
    'o_no_arm': ('The order has no arm yet. Choose your arm first, then the base and the tools.', '订单里还没有机械臂。先选机械臂，再选底座和工具'),
    'o_no_base': ('The {arm} is chosen. The base is still missing.', '已选 {arm}，还没有选底座'),
    'o_unsupported': ('Basalt does not support the {arm} yet, so this order cannot be placed now. Change the arm, or leave your email address, and we tell you when there is a base.', 'Basalt 暂不支持 {arm}，这份订单现在不能提交。可以换一款机械臂，或者留下邮箱，有底座时我们通知你'),
    'o_empty_h': ('Your cart is empty', '购物车是空的'),
    'o_empty': ('Choose your arm first, then the base and the tools.', '先选机械臂，再选底座和工具'),
    'o_alone': ('No tools in this order.', '这份订单里没有工具'),
    'o_note': ('Items marked “Coming soon” or “Planned” cannot ship yet. Our reply says for each item what we can quote today.', '标着“即将推出”和“规划中”的还不能发货。回复里写明每一项现在能不能报价'),
    'o_flange_ask': ('Flange to be confirmed. We confirm it with you in our reply.', '法兰待确认，我们在回复里和你确认'),
    # 3.2 filters and chips
    'chip_clear': ('Clear the filter “{value}”', '清除筛选“{value}”'),
    'filters_n': ('Filters · {n}', '筛选 · {n}'),
}
# the words of WORDS that toolplace.js needs as well
SHARED = ('add', 'cart', 'to_order', 'change', 'change_arm', 'remove', 'notify', 'pick_arm', 'pick_base', 'back_shop', 'step1', 'step2', 'step3', 'step4',
          'soon', 'planned', 'available', 'ask_price', 'no', 'unpublished', 'storage_off', 'storage_line', 'other_tab', 'step_done', 'step_now', 'step_shut',
          'close', 'total', 'clear_all', 'chosen', 'filters')


# ---------------------------------------------------------------- one language at a time
class Lang:
    def __init__(self, zh):
        self.zh = zh
        self.p = '/zh-cn' if zh else ''
        self.key = 'zh' if zh else 'en'

    def __call__(self, en, zh):
        return zh if self.zh else en

    def of(self, value):
        """The text of {'en': …, 'zh': …} in this language."""
        return value[self.key]

    def say(self, key, **values):
        """A text of WORDS or SAY. values fill its {places}."""
        text = (WORDS.get(key) or SAY[key])[1 if self.zh else 0]
        if not values:
            return text
        text = text.format(**values)
        return re.sub('([\u4e00-\u9fff）]) (?=[\u4e00-\u9fff（])', r'\1', text) if self.zh else text          # no space between two Chinese characters, as t() in toolplace.js

    def url(self, path=''):
        """The address of a ToolPlace page: t.url() the shop, t.url('arms/'), t.url('order/')."""
        return f'{self.p}/toolplace/{path}'

    def tool(self, item):
        """The address of a tool's page."""
        return self.url(item['slug'] + '/')

    def words(self):
        """What toolplace.js reads from the page: SAY and the shared words, in this language."""
        return {key: self.say(key) for key in (*SAY, *SHARED)}


# ---------------------------------------------------------------- figures
def kg(value):
    return f'{value:g}'


def nb(text):
    """A figure and its unit stay on one line: '0.41 kg' with a space that does not break."""
    return re.sub(r'(\d) (kg|mm|g|V|A|W|N|s|KB|%)\b', '\\1\u00a0\\2', text)


def mass(tool):
    """'0.41 kg', or '' for a tool whose mass is not given."""
    return nb(f'{kg(tool["mass_kg"])} kg') if tool.get('mass_kg') is not None else ''


def size(tool):
    """'60 × 60 × 235 mm', or ''."""
    return nb(' × '.join(str(v) for v in tool['size_mm']) + ' mm') if tool.get('size_mm') else ''


def level(t, tool, full=False):
    """'Powered'; full: 'Powered · Level 2', as on the tool page."""
    name = t.say(f'l{tool["level"]}')
    return f'{name} · {t.say("level", n=tool["level"])}' if full else name


def category(t, tool):
    """The name of the tool's use, or ''."""
    return t.of(CATEGORY[tool['category']]) if tool.get('category') in CATEGORY else ''


def count(t, n, key='n_tools'):
    """'40 tools', '1 tool', '共 40 把工具'."""
    return t.say(f'{key}_1' if n == 1 and f'{key}_1' in SAY else key, n=n)


def webp_size(path):
    """Width and height from a WebP header (VP8, VP8L or VP8X)."""
    d = path.read_bytes()[:40]
    kind = d[12:16]
    if kind == b'VP8X':
        return 1 + int.from_bytes(d[24:27], 'little'), 1 + int.from_bytes(d[27:30], 'little')
    if kind == b'VP8L':
        b = int.from_bytes(d[21:25], 'little')
        return (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
    return int.from_bytes(d[26:28], 'little') & 0x3FFF, int.from_bytes(d[28:30], 'little') & 0x3FFF


# ---------------------------------------------------------------- the picture of a tool
# The empty sheet of A4, seen as in every cover (its corners measured there). It stands where a cover is not made yet, so that the place
# and its proportions are the same. toolplace.js draws the same sheet for the small pictures in the cart.
SHEET = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="M5.5 67.9 33.7 46.8 93.1 63.2 71.7 92.7Z"/></svg>'


def cover(tool, small=True):
    """(address, width, height) of the cover, or None while it is not made. small: 500 px, otherwise 1000 px."""
    file = ROOT / PICTURES / f'{tool["slug"]}{"-s" if small else ""}.webp'
    return (f'/{PICTURES}/{file.name}', *webp_size(file)) if file.is_file() else None


NO_COVER = ' '.join(tool['slug'] for tool in TOOLS if not (ROOT / PICTURES / f'{tool["slug"]}-s.webp').is_file())


def alt(t, tool):
    """What the cover shows. The catalogue says it; a tool without that line gets the sentence of COPY.md."""
    if tool.get('alt'):
        return t.of(tool['alt'])
    return t.say('alt_planned' if tool['status'] == 'planned' else 'alt', name=t.of(tool['name']))


def picture(t, tool, eager=False, large=False, sizes='(max-width: 699px) 50vw, 250px', cls=''):
    """The cover of a tool in its square. While the cover is missing, the empty sheet stands there, in the same place and proportions.
    eager: the picture is in the first screen. large: the 1000 px file alone, as on the tool page.
    sizes: how wide the picture is shown, for the browser's choice between 500 and 1000 px. cls: 'pic--round' where it stands alone."""
    box = f'pic{" " + cls if cls else ""}'
    small, big = cover(tool), cover(tool, small=False)
    if not small and not big:
        return f'<span class="{box} pic--none">{SHEET}</span>'
    src, w, h = big if large and big else small or big
    more = f' srcset="{small[0]} {small[1]}w, {big[0]} {big[1]}w" sizes="{sizes}"' if small and big and not large and small[0] != big[0] else ''
    load = ' fetchpriority="high"' if eager else ' loading="lazy"'
    return f'<span class="{box}"><img src="{src}"{more} width="{w}" height="{h}" alt="{escape(alt(t, tool), quote=True)}"{load} decoding="async"></span>'


def lumi(large=False):
    """Lumi where the pages show how things stack: an outlined block with its name. It has no picture, and nothing may suggest a shape."""
    return f'<span class="lumi{" lumi--l" if large else ""}" aria-hidden="true">Lumi</span>'


# ---------------------------------------------------------------- status, price, buttons
MARKS = {'available': 'full', 'soon': 'half', 'planned': 'none', 'yes': 'full', 'plate': 'half', 'ask': 'half', 'no': 'not'}


def mark(kind, text):
    """A status word with its square. kind: full (it is there), half (coming, or to be confirmed), none (not yet: grey),
    not (a fact that stands against something, such as 暂不支持, 不一致: ink with the outlined square, never red or blue)."""
    return f'<span class="status status--{kind}">{text}</span>'


def status(t, key):
    """The status of a tool (available, soon, planned) or of an arm for Basalt (yes, plate, ask, no)."""
    return mark(MARKS[key], t.say(key))


def money(value):
    return f'{value:,.2f}'.removesuffix('.00')


def price(t, tool):
    """The price in the currency of the language, or 询价 / Price on request."""
    p = tool.get('price')
    return t(f'US${money(p["usd"])}', f'¥{money(p["cny"])}') if p else t.say('ask_price')


def provider(t, tool):
    """Who provides a tool, as the mark on its card: 熙联迈官方, '{name} 提供', 提供方未署名, and 暂无提供方 for a planned tool."""
    by = tool['by']
    if by == 'xilume':
        return t.say('by_xilume')
    if not by:
        return t.say('no_maker_card')
    return t.say('by_name', name=escape(by['name'])) if by.get('name') else t.say('no_name')


def button(text, href='', kind='ink', size='', attrs='', full=False):
    """A button. kind: buy (gold, only for buying), ink (the main action), line (a second action). size: '', s (in a table row), l.
    With href it is a link, otherwise <button type="button">; attrs: more attributes, for example 'type="submit"' or 'data-open="makers"'."""
    cls = f'btn-{kind}' + (f' btn--{size}' if size else '') + (' btn--full' if full else '')
    more = f' {attrs}' if attrs else ''
    if href:
        return f'<a class="{cls}" href="{href}"{more}>{text}</a>'
    return f'<button class="{cls}"{"" if "type=" in attrs else " type=\"button\""}{more}>{text}</button>'


def stepper(t, name, value=1, low=1, high=99, bind='', quoted=True, hidden=False):
    """− 1 +   One control everywhere a quantity changes.
    Without bind it stands alone: toolplace.js changes the number and fires xl-qty on it (detail.value).
    bind: 'base' or 'lumi' (with low=0) is the number of Basalt or Lumi in the order: it shows what the order holds, and − and + change
    the order at once (XLOrder.setBase). While the order has no base it counts by itself and fires xl-qty, so that the page can read
    the number when the visitor chooses the base. Inside buy() the control belongs to that tool."""
    label = t.say('qty_name' if quoted else 'qty_of', name=name)
    mode = f' data-order="{bind}"' if bind else ' data-stepper'
    return (f'<span class="qty" role="group" aria-label="{escape(label, quote=True)}"{mode} data-min="{low}" data-max="{high}"{" hidden" if hidden else ""}>'
            f'<button type="button" data-less aria-label="{escape(t.say("less", name=name), quote=True)}"{" disabled" if value <= low else ""}>−</button>'
            f'<output data-qty aria-live="off">{value}</output>'          # the message of the page says the change, once
            f'<button type="button" data-more aria-label="{escape(t.say("more", name=name), quote=True)}"{" disabled" if value >= high else ""}>+</button></span>')


def buy(t, tool, large=False):
    """The buying control of one tool: the button 加入购物车, and the stepper that takes its place once the tool is in the cart.
    toolplace.js runs every one on the page. Without JavaScript, and without an arm, the button leads to the arm library."""
    name = {k: escape(v, quote=True) for k, v in tool['name'].items()}
    return (f'<span class="buy{" buy--l" if large else ""}" data-buy="{tool["slug"]}" data-no="{tool["no"] or ""}" data-level="{tool["level"]}" data-status="{tool["status"]}" data-en="{name["en"]}" data-zh="{name["zh"]}">'
            f'<a class="btn-buy{" btn--l" if large else ""}" data-add href="{t.url("arms/")}?tool={tool["slug"]}">{t.say("add")}<span class="visually-hidden">{t(f" “{name["en"]}”", f"“{name["zh"]}”")}</span></a>'
            + stepper(t, tool['name'][t.key], hidden=True, low=0).replace(' data-stepper', '', 1) + '</span>')


# ---------------------------------------------------------------- the product card
def seat(t, tool):
    """Whether the tool uses electricity, and where it goes: '不用电，夹在 Lumi 上', '带驱动，装在 Basalt 上'. The same words on the card, in the list and in the cart."""
    return t.say('l0_lumi') if tool['level'] == 0 else t.say('on_basalt', level=level(t, tool))


def figures(t, tool):
    """The key figures of a card: mass and size, when the tool has them. A figure without a value has no row."""
    return [(t.say(key), value) for key, value in (('mass', mass(tool)), ('size', size(tool))) if value]


def card(t, tool, eager=False, h='h3', anchor=True, attrs='', tag='li'):
    """One tool as a product card: cover with the status on it, item number and provider, name, one line, where it goes, mass and size,
    the price, and the buying control over the whole width. Picture and name lead to the tool page.
    anchor: the card carries id="<slug>" (once per page). attrs: more attributes for the page's script.
    tag: 'li' inside cards(), 'div' where it stands alone."""
    name, href = escape(t.of(tool['name'])), t.tool(tool)
    figs = ''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in figures(t, tool))
    return f'''<{tag} class="pc"{f' id="{tool["slug"]}"' if anchor else ''} data-tool="{tool['slug']}"{' ' + attrs if attrs else ''}>
            <div class="pc__pic">{picture(t, tool, eager)}{status(t, tool['status'])}</div>
            <p class="pc__top">{f'<span class="code">{tool["no"]}</span>' if tool['no'] else ''}<span class="mark">{provider(t, tool)}</span></p>
            <{h} class="pc__name"><a href="{href}">{name}</a></{h}>
            <p class="pc__does">{escape(t.of(tool['does']))}</p>
            <p class="pc__seat">{seat(t, tool)}</p>
            {f'<dl class="pc__figs">{figs}</dl>' if figs else '<div class="pc__figs"></div>'}
            <p class="pc__price">{price(t, tool)}</p>
            {buy(t, tool)}
          </{tag}>'''


def cards(items, cls=''):
    """Product cards in a grid. It stands directly on the ground of the page, never inside pane(): every card is a white sheet of its own.
    items: what card() returned. cls: 'cards--row' keeps them in one full row: as many cards as fit beside each other, the rest is left out (give five).
    On a phone that row holds all of them and moves sideways."""
    grid = f'<ul class="cards{" " + cls if cls else ""}">\n          ' + '\n          '.join(items) + '\n        </ul>'
    return f'<div class="cardsrow">{grid}</div>' if 'cards--row' in cls else grid


# ---------------------------------------------------------------- the cart
# The arm that is still missing: the outline of the drawing that arm-draw.js puts here once an arm is chosen (144 x 132, its flange above the line of the chain)
NO_ARM = ('<svg viewBox="0 0 144 132" width="144" height="132" aria-hidden="true" focusable="false"><path d="M95.8 116.6h43.6M24 68.2V132"/>'
          '<path d="M101.8 112.6h31.6v3.4h-31.6zM107.8 87.5h19.5v25.1h-19.5z"/><path d="M124.44 84.43 93.06 13.96A7.52 7.52 0 0 0 79.33 20.08l31.37 70.47a7.52 7.52 0 0 0 13.74-6.12z"/>'
          '<path d="M83.6 10.61 21.41 35.74a6.91 6.91 0 0 0 5.18 12.82l62.2-25.13a6.91 6.91 0 0 0-5.19-12.82z"/><path d="M17.99 42.15v21.22a6.01 6.01 0 0 0 12.02 0V42.15a6.01 6.01 0 0 0-12.02 0z"/>'
          '<circle cx="117.57" cy="87.49" r="9.77"/><circle cx="86.19" cy="17.02" r="9.02"/><circle cx="24" cy="42.15" r="7.97"/></svg>')


def no_order(t):
    """The cart before an arm is chosen: the places of arm, base and tools, one below the other, as they will hang. toolplace.js shows this markup again whenever the order has no arm."""
    place = lambda cls, thumb, key, line: (f'<li class="ti ti--{cls} ti--ghost"><div class="ti__row"><span class="ti__thumb{thumb}"></span>'
                                           f'<strong class="ti__name">{t.say(key)}</strong><p class="ti__small ti__say">{t.say(line)}</p></div></li>')
    return (f'<div class="tree tree--empty"><div class="tree__arm is-open"><span class="tree__draw">{NO_ARM}</span>'
            f'<div class="tree__armtext"><strong class="tree__model">{t.say("step1")}</strong><span class="tree__d">{t.say("slot_arm")}</span></div></div>'
            f'<ol class="tree__list is-open">{place("base", " ti__thumb--base", "step2", "slot_base")}{place("none", "", "step3", "slot_tools")}</ol></div>')


def cart(t, kind='panel', bar=False, label=''):
    """The cart: the arm, Basalt on it, and the tools on Basalt. toolplace.js fills it from the order; here it holds the state without an arm.
    kind: 'panel' stands in the page and stays in view (below 1040 px it is a sheet), 'sheet' opens over the page from the cart in the bar,
    'order' is the wide list of the order page with status and price in columns of their own.
    bar: below 1040 px a bar at the lower edge shows arm and count and opens the sheet. label: its name for screen readers.
    One cart per page; id="cart"."""
    wide = kind == 'order'
    tag = 'section' if wide else 'aside'
    go = button(t.say('pick_arm'), t.url('arms/'), size='l', full=not wide)
    return f'''<{tag} class="cart cart--{kind}" id="cart" data-cart="{kind}"{' data-cartbar' if bar else ''} aria-label="{escape(label or t.say('cart_label'), quote=True)}" tabindex="-1">
          <div class="cart__head"><h2>{t.say('cart')}</h2><span class="cart__n" data-cart-n></span><button type="button" class="cart__close" data-close aria-label="{t.say('close')}">×</button></div>
          <div class="cart__body">{f'<div class="cart__msg"><h2>{t.say("o_empty_h")}</h2><p>{t.say("o_empty")}</p></div>' if wide else no_order(t)}</div>
          <div class="cart__foot">{f'<div class="acts">{go}</div>' if wide else f'{go}<p class="cart__fine">{t.say("slot_order")}</p>'}</div>
        </{tag}>'''


# ---------------------------------------------------------------- the shop bar and the step line
LINKS = (('arms', 'arms/', 'arms'), ('publish', 'publish/', 'list'), ('guide', 'design/', 'guide'), ('manual', 'manual/', 'manual'))
STEPS = ('arms/', 'base/', '', 'order/')
# what the empty search field offers while it has the focus. Every one of them must find something
OFTEN = (('drive screws', '拧螺丝'), ('glue', '涂胶'), ('cut food', '切食物'), ('iron fabric', '熨平布料'), ('light', '照明'), ('pick parts', '抓取零件'))
OFTEN_ARMS = (('UR5e', 'UR5e'), ('Franka Research 3', 'Franka Research 3'), ('xArm 6', 'xArm 6'), ('JAKA Zu5', '节卡 Zu5'), ('UR10e', 'UR10e'), ('Dobot CR5A', '越疆 CR5A'), ('AUBO i5', '遨博 i5'), ('Elite CS66', '艾利特 CS66'))


def often(t, arms=False):
    """The words under the empty search field (toolplace.js opens and closes them). Without the script they stay hidden."""
    words = [t.of({'en': en, 'zh': zh}) for en, zh in (OFTEN_ARMS if arms else OFTEN)]
    page_ = t.url('arms/' if arms else '')
    return (f'<div class="tpsearch__often" role="group" aria-label="{t.say("often")}" data-often hidden><span aria-hidden="true">{t.say("often")}</span>'
            + ''.join(f'<a href="{page_}?q={quote(word)}">{escape(word)}</a>' for word in words) + '</div>')


def bar(t, search='go', current=''):
    """The white bar under the site header. search: 'tools' on the shop (its script filters in place), 'arms' in the arm library
    and on the makers' pages (the field searches arms there), 'go' everywhere else (the field leads to the shop).
    current: shop, arms, publish, guide or manual."""
    arms = search == 'arms'
    label = t.say('search_arms' if arms else 'search_tools')
    links = ''.join(f'<a href="{t.url(path)}"{" aria-current=\"page\"" if key == current else ""}>{t.say(word)}</a>' for key, path, word in LINKS)
    return f'''<div class="tpbar">
      <nav class="tpbar__in" aria-label="{t.say('bar_label')}">
        <a class="tpbar__name" href="{t.url()}"{' aria-current="page"' if current == 'shop' else ''}>ToolPlace</a>
        <form class="tpsearch" role="search" action="{t.url('arms/' if arms else '')}" data-search="{search}">
          <label class="visually-hidden" for="tp-q">{label}</label>
          <span class="tpsearch__f"><input id="tp-q" name="q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="80" placeholder="{escape(t.say('search_arms_hint' if arms else 'search_tools_hint'), quote=True)}" data-short="{label}"><button type="button" class="tpsearch__x" data-search-clear aria-label="{t.say('clear_search')}" hidden>×</button></span>
          {often(t, arms)}
          <button type="submit" class="tpsearch__go">{t.say('search')}</button>
        </form>
        <div class="tpbar__links">{links}</div>
        <a class="tpbar__cart" href="{t.url()}#cart" data-cart-link aria-label="{t.say('cart_empty')}">{t.say('cart')}<b data-count hidden aria-hidden="true">0</b></a>
      </nav>
    </div>'''


def stepline(t, own):
    """The four steps of an order. own: the step of this page (1 arm library, 2 base, 3 shop and tool page, 4 order).
    Here nothing is chosen yet; toolplace.js writes what the order holds and which step is done. page(step=…) puts it under the bar."""
    items = []
    for k in range(1, 5):
        inner = f'<b>{k}</b><strong>{t.say(f"step{k}")}</strong><i class="visually-hidden">{t.say("step_now" if k == 1 else "step_shut")}</i>'
        if k == 1:
            items.append('<li class="s-now" aria-current="step">' + (f'<a class="tpsteps__i" href="{t.url(STEPS[0])}">{inner}</a>' if own != 1 else f'<span class="tpsteps__i">{inner}</span>') + '</li>')
        else:
            items.append(f'<li class="s-shut"><span class="tpsteps__i">{inner}</span></li>')
    return f'''<nav class="tpsteps" aria-label="{t.say('steps_label')}" data-steps="{own}">
      <ol>{''.join(items)}</ol>
    </nav>'''


# ---------------------------------------------------------------- the page
# Pages the browser may load ahead of a click. Not the ones that change the order when they open (base/?arm=…), carry a form or load a model.
# scripts/sync-site-chrome.py writes its own rule over this one; the two are kept the same.
AHEAD = r'''<script type="speculationrules">{"prerender":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":["/*shop/*","/*downloads/*","/*toolplace/base/*","/*toolplace/order/*","/*toolplace/publish/*","/*\\?*","/*.pdf","/*.json","/*.csv","/*.ply","/*.glb"]}}]},"eagerness":"moderate"}]}</script>'''


# What is known before the first paint, as classes of <html>. toolplace.js keeps them right afterwards.
#   tpjs     the script of the page is on its way: controls that need it are there
#   tp-arm   an arm is chosen
#   tp-no    Basalt does not support the chosen arm: the buying controls stand without their gold
#   tp-wait  the order holds something (or cannot be read): cart and steps are seen once toolplace.js has filled them
EARLY = ('<script>(function(c){var o={},a;c.add("tpjs");try{o=JSON.parse(localStorage.getItem("xl-order"))||o}catch(e){c.add("tp-wait")}a=o.arm;'
         'if(a)c.add("tp-arm");if(a&&a.basalt==="no")c.add("tp-no");if(a||[].concat(o.want||[],o.items||[]).length)c.add("tp-wait")})(document.documentElement.classList)</script>')


def script(src):
    """One script tag. toolplace.js that does not arrive takes its mark off the page, so that nothing waits for it."""
    how = 'type="module"' if src.endswith('.mjs') else 'defer'
    lost = ' onerror="document.documentElement.classList.remove(\'tpjs\')"' if src == '/toolplace/toolplace.js' else ''
    return f'\n  <script {how} src="{src}"{lost}></script>'


def page(t, path, title, description, body, *, step=0, search='go', current='', styles=(), scripts=(), share='shop', image_alt='', trail=(),
         kind='WebPage', extra=None, robots='index, follow', first='', head='', ending=None):
    """Writes one page in the language of t. Header and footer of the site are filled in by scripts/sync-site-chrome.py.
    The shop bar and the step line stand before <main>, so "Skip to content" leads past them and <main> holds what only this page has.

    path         below /toolplace/: '' the shop, 'arms/', 'order/sent/', '<slug>/'
    title        without its ending: ' | ToolPlace' is added (the shop: ' | Xilume' / ' | 熙联迈'); ending: another one, '' for none
    body         what stands in <main>: the page below the shop bar and the step line. A page has exactly one h1, and it is in here
    step         1 to 4 puts the step line under the bar: 1 arm library, 2 base, 3 shop and tool page, 4 order. 0: no step line
    search       what the field in the bar does: 'tools' (the shop), 'arms' (arm library and makers' pages), 'go' (leads to the shop)
    current      the link of the bar that is this page: shop, arms, publish, guide, manual
    styles       names of more style sheets in /toolplace/: ('shop',) loads /toolplace/shop.css
    scripts      addresses of more scripts, after site.js, arm-draw.js and toolplace.js; a name ending in .mjs is loaded as a module
    share        the share picture: shop, arms, publish, design, suppliers, manual or the slug of a tool (/images/toolplace/share/<name>.jpg, 中文 <name>-zh.jpg)
    image_alt    what the share picture shows; the title when left out
    trail        for search engines: [(name, address)] after Home and ToolPlace
    kind, extra  the schema.org type of the page and more JSON-LD for it
    robots       'noindex, follow' for the pages after a form
    head         more tags for <head>, one per line, two spaces in front

    When the body holds no cart(), the cart is added as a sheet, so that the cart in the bar opens on every page."""
    en, zh = f'{SITE}/toolplace/{path}', f'{SITE}/zh-cn/toolplace/{path}'
    here = zh if t.zh else en
    full = title + ((' | ' + t('Xilume', '熙联迈') if path == '' else ' | ToolPlace') if ending is None else ending)
    image = f'{SITE}/images/toolplace/share/{share}{"-zh" if t.zh else ""}.jpg'
    crumbs_ = [(t.say('home'), f'{SITE}{t.p}/'), ('ToolPlace', f'{SITE}{t.p}/toolplace/')] + list(trail)
    graph = [{'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': u} for i, (n, u) in enumerate(crumbs_)]},
             {'@type': kind, 'name': title, 'description': description, 'url': here, 'inLanguage': t('en', 'zh-CN'), **(extra or {})}]
    data = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, indent=2).replace('<', '\\u003c')
    words = json.dumps(t.words(), ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    tags = ''.join(script(s) for s in ('/site.js', '/toolplace/arm-draw.js', '/toolplace/toolplace.js', *scripts))
    sheets = ''.join(f'\n  <link rel="stylesheet" href="/toolplace/{name}.css">' for name in styles)
    if ' data-cart="' not in body:
        body = body.rstrip() + '\n    ' + cart(t, 'sheet')
    html = f'''<!DOCTYPE html>
<html lang="{t('en', 'zh-CN')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">{first}
  <meta name="description" content="{escape(description, quote=True)}">
  <title>{escape(full)}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/xilume-icon-180.png" sizes="180x180">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="application-name" content="Xilume">
  <meta name="apple-mobile-web-app-title" content="Xilume">
  <meta name="theme-color" content="#010611">
  <link rel="stylesheet" href="/xl.css">
  <link rel="stylesheet" href="/xl-pages.css">
  <link rel="stylesheet" href="/toolplace/toolplace.css">{sheets}
  <meta name="robots" content="{robots}">
  <link rel="canonical" href="{here}">
  <link rel="alternate" hreflang="en" href="{en}">
  <link rel="alternate" hreflang="zh-CN" href="{zh}">
  <link rel="alternate" hreflang="x-default" href="{en}">
  <meta property="og:site_name" content="Xilume">
  <meta property="og:locale" content="{t('en_GB', 'zh_CN')}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{escape(full, quote=True)}">
  <meta property="og:description" content="{escape(description, quote=True)}">
  <meta property="og:url" content="{here}">
  <meta property="og:image" content="{image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="{escape(image_alt or title, quote=True)}">
  <meta name="twitter:card" content="summary_large_image">{head}
  <script type="application/ld+json">
{data}
  </script>
  {EARLY}
  <script type="application/json" id="tp-words">{words}</script>{tags}
  {AHEAD}
</head>
<body class="xl tpbody"{f' data-nocover="{NO_COVER}"' if NO_COVER else ''}>
  <a class="skip-link" href="#main-content">{t.say('skip')}</a>
  <header class="site-header"></header>
  <div class="tp">
    {bar(t, search, current)}{chr(10) + '    ' + stepline(t, step) if step else ''}
    <main id="main-content">
{body.rstrip()}
    <p class="toast" role="status" data-say></p>
    </main>
  </div>
  <footer></footer>
</body>
</html>
'''
    file = ROOT / t.p.strip('/') / 'toolplace' / path / 'index.html'
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(html, encoding='utf-8', newline='\n')


# ---------------------------------------------------------------- the head of a page
def crumbs(t, trail):
    """The breadcrumb: ToolPlace › a use › the tool. trail: [(text, address)], the last one is this page and needs no address."""
    items = [('ToolPlace', t.url())] + list(trail)
    last = len(items) - 1
    return (f'<nav class="crumbs" aria-label="{t.say("crumbs_label")}"><ol>'
            + ''.join(f'<li><a href="{href}">{text}</a></li>' if i < last and href else f'<li aria-current="page">{text}</li>' for i, (text, href) in enumerate(items))
            + '</ol></nav>')


def head(t, title, lead='', actions='', above=''):
    """The head of a page that is not a list: the one h1, a lead, buttons. above: a breadcrumb from crumbs()."""
    return f'''<header class="phead">{above}
        <h1 class="h1">{title}</h1>{f"""
        <p class="phead__lead">{lead}</p>""" if lead else ''}{f"""
        <div class="acts">{actions}</div>""" if actions else ''}
      </header>'''


def wrap(body, cls=''):
    """The column of the page: as wide as the site, with the gutters of the site."""
    return f'<div class="tpwrap{" " + cls if cls else ""}">\n      {body}\n    </div>'


def cols(main, side):
    """Content on the left and a column of 320 px on the right that stays in view while the page scrolls: the cart, and what belongs beside it.
    Below 1040 px the two stand under each other, and a column that holds the cart alone gives its room away."""
    return f'<div class="tpcols">\n        <div class="tpcols__main">{main}</div>\n        <div class="tpcols__side">{side}</div>\n      </div>'


def pane(body, cls='', tag='div', attrs=''):
    """A white sheet with the hairline edge. Everything that lies on the grey ground is one."""
    return f'<{tag} class="pane{" " + cls if cls else ""}"{" " + attrs if attrs else ""}>{body}</{tag}>'


def menu(t, items):
    """The small menu of a long page. It stays under the shop bar and shows which section one is reading.
    items: [(id of the section, text)]."""
    return f'<nav class="tmenu" aria-label="{t.say("menu_label")}" data-menu>' + ''.join(f'<a href="#{key}">{text}</a>' for key, text in items) + '</nav>'


def section(key, title, body, h='h2', cls=''):
    """A section of a long page. key: its id, the same as in menu()."""
    return f'''<section class="tsec{" " + cls if cls else ""}" id="{key}" aria-labelledby="{key}-h">
          <{h} id="{key}-h">{title}</{h}>
          {body}
        </section>'''


# ---------------------------------------------------------------- lists: filters, chosen filters, sort
def group(name, items, picked='', multi=False, label='', cls='pick'):
    """Buttons of which one is pressed (or several, multi). toolplace.js presses them and fires xl-pick on the group:
    detail = {name, value, values}. items: [(value, text)] or [(value, text, count)] or [(value, text, count, label for screen readers)].
    A count says how many one gets by choosing the value now. With 0 the value keeps its place and cannot be chosen.
    When search or another filter changes the counts, the page's script writes them with XLToolPlace.counts(group, {value: n})."""
    out = []
    for item in items:
        value, text, n, said = (*item, None, None)[:4]
        on = value in picked if isinstance(picked, (list, tuple, set)) else value == picked
        shown = f'{n:,}' if isinstance(n, int) else n
        out.append(f'<button type="button" class="fval" data-value="{escape(str(value), quote=True)}" aria-pressed="{"true" if on else "false"}"'
                   f'{f" aria-label=\"{escape(said, quote=True)}\"" if said else ""}{" disabled" if n == 0 and not on else ""}>'
                   f'{text}{f" <small>({shown})</small>" if n is not None else ""}</button>')
    return f'<div class="{cls}" role="group"{f" aria-label=\"{escape(label, quote=True)}\"" if label else ""} data-pick="{name}"{" data-multi" if multi else ""}>{"".join(out)}</div>'


def filter_row(t, key, name, values, picked='', multi=False, more=False, help=''):
    """One row of filters: its name, 全部, and the values with their counts. values: [(value, text, count)].
    more: the row keeps one line and gets 更多 / 收起. help: one small line that explains the row."""
    items = [('', t.say('all'))] + list(values)
    fold = f'<button type="button" class="frow__more" id="m-{key}" data-fold aria-expanded="false" aria-labelledby="m-{key} f-{key}" data-less="{t.say("fewer_values")}">{t.say("more_values")}</button>' if more else ''
    return (f'<div class="frow{" frow--more" if more else ""}" data-filter="{key}"><span class="frow__k" id="f-{key}">{name}</span>'
            + group(key, items, picked, multi, cls='frow__v').replace(' role="group"', f' role="group" aria-labelledby="f-{key}"', 1)
            + fold + (f'<p class="frow__help">{help}</p>' if help else '') + '</div>')


def filters(t, rows, label, key='filters', done=''):
    """The block of filter rows above a list. label: its name for screen readers (筛选工具). On a phone it opens as a sheet from the button
    that sortbar(filters=key) brings. done: the text of the button that closes the sheet (查看 40 把工具); the page's script keeps it
    up to date by writing the attribute data-done. Without it the button says 关闭."""
    return (f'<div class="filters" id="{key}" role="group" aria-label="{escape(label, quote=True)}" data-sheet="phone" data-sheet-title="{t.say("filters")}"'
            f'{f" data-done=\"{escape(done, quote=True)}\"" if done else ""}>{"".join(rows)}</div>')


def picked(t):
    """The place of the chosen filters. Empty here; a page script fills it with XLToolPlace.chips(element, [{key, value, text}])."""
    return f'<span class="picked" data-picked hidden><span class="picked__k">{t.say("chosen")}</span></span>'


def sortbar(t, title, sorts=(), views=(), sorted_by='', view='', h='h1', filters=''):
    """The bar between filters and list: the name of the list (the one h1 of a list page), the number of results, the chosen filters, sort and view.
    sorts, views: [(value, text)] or [(value, text, None, label for screen readers)]. filters: the id of the filter block, for the phone's button 筛选."""
    right = (f'<span class="sorts"><span id="sort-k">{t.say("sort")}</span>{group("sort", sorts, sorted_by, cls="sorts__v").replace(" role=\"group\"", " role=\"group\" aria-labelledby=\"sort-k\"", 1)}</span>' if sorts else '') \
        + (group('view', views, view, label=t.say('view'), cls='views') if views else '')
    phone = f'<button type="button" class="filters__open" data-open="{filters}" data-filter-n>{t.say("filters")}</button>' if filters else ''
    return f'''<div class="sortbar">
          <div class="sortbar__l"><{h} class="sortbar__h">{title}</{h}><span class="sortbar__n" data-result role="status"></span>{picked(t)}</div>
          <div class="sortbar__r">{phone}{right}</div>
        </div>'''


def more(t, left, total, arms=False, beside=''):
    """The end of a long list: one button that shows the next part, and the line that says when everything is shown.
    A page script shows the rest, writes the new number into [data-left] and swaps the two.
    arms: the list is one of robot arms (款) and not of tools (件); both numbers are counted by the page, never written by hand.
    beside: a second, quiet control beside the button."""
    kind = '_arms' if arms else ''
    return (f'<p class="more"><button type="button" class="btn-line" data-more-list><span>{t.say("show_more" + kind, n=f"<span data-left>{left:,}</span>")}</span></button>{beside}</p>'
            f'<p class="more more--end" data-all-shown hidden>{t.say("all_shown" + kind, n=f"{total:,}")}</p>')


def empty(title, lines=(), actions='', h='h2'):
    """What a list shows when it has nothing: a head, what to do, and buttons."""
    return (f'<div class="empty"><{h}>{title}</{h}>' + ''.join(f'<p>{line}</p>' for line in lines)
            + (f'<div class="acts">{actions}</div>' if actions else '') + '</div>')


# ---------------------------------------------------------------- text and figures
def table(heads, rows, caption='', nums=(), cls='', label=''):
    """A table of figures. heads: the column heads; rows: lists of cells; nums: the columns with numbers (they stand right);
    the first cell of a row is its head. It scrolls sideways inside itself when the screen is narrow, and its caption stays where it is.
    label: its name when it has no caption."""
    def cell(i, text):
        tag = 'th scope="row"' if i == 0 else 'td'
        return f'<{tag}{" class=\"num\"" if i in nums else ""}>{text}</{tag.split()[0]}>'
    top = ''.join(f'<th scope="col"{" class=\"num\"" if i in nums else ""}>{text}</th>' for i, text in enumerate(heads))
    lines = ''.join('<tr>' + ''.join(cell(i, text) for i, text in enumerate(row)) + '</tr>' for row in rows)
    name = f' aria-label="{escape(label or caption, quote=True)}"' if label or caption else ''
    return (f'<div class="tscroll" role="region"{name} tabindex="0"><table class="mini{" " + cls if cls else ""}">'
            + (f'<caption><span>{caption}</span></caption>' if caption else '') + f'<thead><tr>{top}</tr></thead><tbody>{lines}</tbody></table></div>')


def spec(rows, two=False, cls=''):
    """Names and values on hairlines. rows: [(name, value)] or [(name, value, small line under the value)]. two: two columns side by side."""
    def row(name, value, small=''):
        return f'<div><dt>{name}</dt><dd>{value}{f"<small>{small}</small>" if small else ""}</dd></div>'
    return f'<dl class="pv{" pv--two" if two else ""}{" " + cls if cls else ""}">' + ''.join(row(*r) for r in rows) + '</dl>'


def numbered(items, cls=''):
    """Steps in their order, numbered. items: texts, or (head, text)."""
    def item(x):
        return f'<li><div><strong>{x[0]}</strong><p>{x[1]}</p></div></li>' if isinstance(x, (list, tuple)) else f'<li><p>{x}</p></li>'
    return f'<ol class="usesteps{" " + cls if cls else ""}">' + ''.join(item(x) for x in items) + '</ol>'


def note(text, cls=''):
    """One small line under a table, a list or a form."""
    return f'<p class="tnote{" " + cls if cls else ""}">{text}</p>'


def notes(items):
    """The small print under a list, in two columns."""
    return '<div class="notes">' + ''.join(f'<p>{x}</p>' for x in items) + '</div>'


def closing(t):
    """The last band of a ToolPlace page that ends with one: who misses a tool can build it."""
    return (f'<div class="endband pane"><p>{t.say("closing")}</p><div class="acts">'
            + button(t.say('list'), t.url('publish/')) + button(t.say('guide'), t.url('design/'), 'line') + '</div></div>')


# ---------------------------------------------------------------- forms
def field(t, label, name, kind='text', value='', hint='', optional=False, required=False, placeholder='', unit='', attrs='', key=''):
    """One text field with its label above, a line of help and the place for a message. key: its id, the name when left out.
    kind: text, email, url, tel, search, or area for several lines. unit: a unit that stands in the field, for example kg.
    A message goes into #<key>-err (role="alert"); set aria-invalid="true" on the field with it."""
    key = key or name.replace('_', '-')
    said = ' '.join(x for x in (f'{key}-hint' if hint else '', f'{key}-err') if x)
    rest = (f'{f" placeholder=\"{escape(placeholder, quote=True)}\"" if placeholder else ""}{" required" if required else ""} aria-describedby="{said}"{" " + attrs if attrs else ""}')
    if kind == 'area':
        box = f'<textarea id="{key}" name="{name}" rows="4"{rest}>{escape(value)}</textarea>'
    else:
        box = f'<input id="{key}" name="{name}" type="{kind}"{f" value=\"{escape(value, quote=True)}\"" if value else ""}{rest}>'
    return (f'<div class="field{" field--unit" if unit else ""}"><label for="{key}">{label}{f" <small>{t.say("optional")}</small>" if optional else ""}</label>'
            + box + (f'<i>{unit}</i>' if unit else '') + (f'<p class="field__hint" id="{key}-hint">{hint}</p>' if hint else '')
            + f'<p class="field__error" id="{key}-err" role="alert"></p></div>')


def number(t, label, name, unit='', value='', hint='', optional=False, required=False, attrs='', key=''):
    """A field for one figure. It takes a decimal point or comma and shows the number pad on a phone. It has no autocomplete="off": with it the
    browser does not put the figure back when the visitor returns to a half filled form. The name ends in the unit, for example size_x_mm: XLBring.figure in
    toolplace/files.js reads it there and takes other units too (12 cm), so there is room for them."""
    return field(t, label, name, 'text', value, hint, optional, required, '', unit, ('inputmode="decimal" maxlength="16" ' + attrs).strip(), key)


def select(t, label, name, options, value='', hint='', optional=False, required=False, attrs='', key=''):
    """A list to choose one value from. options: [(value, text)]; give ('', text) first when nothing is chosen yet."""
    key = key or name.replace('_', '-')
    opts = ''.join(f'<option value="{escape(str(v), quote=True)}"{" selected" if str(v) == str(value) else ""}>{text}</option>' for v, text in options)
    return (f'<div class="field field--select"><label for="{key}">{label}{f" <small>{t.say("optional")}</small>" if optional else ""}</label>'
            f'<select id="{key}" name="{name}"{" required" if required else ""}{f" aria-describedby=\"{key}-hint\"" if hint else ""}{" " + attrs if attrs else ""}>{opts}</select>'
            + (f'<p class="field__hint" id="{key}-hint">{hint}</p>' if hint else '') + '</div>')


def choices(t, legend, name, items, kind='radio', checked=(), hint='', optional=False, required=False):
    """Rows to choose from: one (radio) or several (check). items: [(value, text)] or [(value, text, small line under it)]."""
    picked_ = set(checked) if isinstance(checked, (list, tuple, set)) else {checked}
    box = 'radio' if kind == 'radio' else 'checkbox'
    rows = ''.join(
        f'<label class="opt"><input type="{box}" name="{name}" value="{escape(str(v), quote=True)}"{" checked" if v in picked_ else ""}{" required" if required and box == "radio" and i == 0 else ""}>'
        f'<span>{text}{f"<small>{small[0]}</small>" if small else ""}</span></label>' for i, (v, text, *small) in enumerate(items))
    return (f'<fieldset class="field field--opts"><legend>{legend}{f" <small>{t.say("optional")}</small>" if optional else ""}</legend>'
            f'<div class="opts">{rows}</div>' + (f'<p class="field__hint">{hint}</p>' if hint else '') + '</fieldset>')


# ---------------------------------------------------------------- what lies over the page
def dialog(t, key, title, body, foot='', wide=False):
    """A dialog: in the middle of a wide screen, a sheet from the lower edge on a phone. Focus stays inside, Escape and the ground behind it close it.
    Any element with data-open="<key>" opens it; inside, data-close closes it. foot: buttons that stay in view under the content."""
    return f'''<dialog class="tpsheet{" tpsheet--wide" if wide else ""}" id="{key}" aria-labelledby="{key}-h">
          <div class="tpsheet__head"><h2 id="{key}-h">{title}</h2><button type="button" class="tpsheet__close" data-close aria-label="{t.say('close')}">×</button></div>
          <div class="tpsheet__body">{body}</div>{f"""
          <div class="tpsheet__foot">{foot}</div>""" if foot else ''}
        </dialog>'''
