"""The kit: every part of the frame in every state, in the language of the page. For the people who build the pages.

    python scripts/build-toolplace.py kit          writes /toolplace/kit/ and /zh-cn/toolplace/kit/

It is built only when it is named, a build without names removes it, and it is never published. The arms on it are made up
(Example Robotics), and so is the one price: a state has to be shown, and no real figure may be invented for it.
What a part looks like in a state it cannot be clicked into is shown as a still: it takes no click and no focus."""
from html import escape
import json

from .core import (BY_SLUG, CATEGORIES, ISO, TOOLS, button, buy, card, cards, cart, choices, closing, cols, crumbs, dialog, empty, field,
                   filter_row, filters, head, lumi, mark, menu, more, note, notes, number, numbered, often, page, pane, picture, price, provider,
                   seat, section, select, sortbar, spec, status, stepline, stepper, table, wrap)

MAKER = {'maker': 'Example Robotics', 'zh': '示例机器人'}
ARMS = {
    'yes': {'id': 'kit-ex-5', **MAKER, 'model': 'EX-5', 'kind': 'cobot', 'axes': 6, 'kg': 5, 'mm': 850, 'flange': 'ISO 9409-1-50-4-M6', 'basalt': 'yes'},
    'plate': {'id': 'kit-ex-4', **MAKER, 'model': 'EX-4', 'kind': 'desktop', 'axes': 6, 'kg': 1.5, 'mm': 600,
              'flange': {'en': '6 × M3 on a 27 mm circle', 'zh': '27 mm 圆周上 6 × M3'}, 'basalt': 'plate'},
    'ask': {'id': 'kit-ex-12', **MAKER, 'model': 'EX-12', 'kind': 'industrial', 'axes': 6, 'kg': 12, 'mm': 1300, 'flange': '', 'basalt': 'ask'},
    'no': {'id': 'kit-ex-mini', **MAKER, 'model': 'EX-3 Mini', 'kind': 'desktop', 'axes': 6, 'kg': 0.5, 'mm': 280,
           'flange': {'en': 'four M3 holes on a 20 mm circle', 'zh': '20 mm 圆周上四个 M3'}, 'basalt': 'no'},
    'long': {'id': 'kit-ex-long', 'maker': 'Example Robotics and Automation Technology', 'zh': '示例机器人自动化技术', 'model': 'EX-20 Long Reach Pro 2000', 'kind': 'scara',
             'axes': 4, 'kg': 20, 'mm': 2000, 'flange': 'ISO 9409-1-50-4-M6', 'basalt': 'yes'},
    'own': {'own': True, 'model': 'Lab arm 7', 'flange': '50-4-M6', 'kg': 7, 'basalt': 'yes'},
    'own_ask': {'own': True, 'model': 'Lab arm 7', 'flange': '', 'kg': None, 'basalt': 'ask'},
    'own_no': {'own': True, 'model': 'Lab arm 7', 'flange': 'other', 'kg': 3, 'basalt': 'no'},
}

STYLE = '''
  <style>
    .kit__ground { padding: 16px; border-radius: var(--r); background: var(--bg); }
    .kit__cap { margin: 0 0 6px; font: 500 12px/16px var(--mono); font-stretch: 87.5%; color: var(--ink2); }
    .kit__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 320px)); gap: 24px 20px; align-items: start; }
    /* carts at their real width of 320, three beside each other where the page is wide enough */
    .kit__carts { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 288px), 320px)); gap: 24px 8px; align-items: start; margin: 0 -8px; }
    /* a still shows the whole cart; the last one keeps a height, to show how a long list scrolls inside */
    .kit__carts .cart--panel { max-height: none; }
    .kit__carts .kit__cell:last-child .cart--panel { max-height: 600px; }
    .kit__stack { display: grid; gap: 20px; }
    .kit__stack .tpsteps { box-shadow: 0 0 0 1px var(--line); }
    .kit__stack .tpsteps ol { padding: 0 16px; }
    .kit__row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px 28px; }
    .kit__cell { min-width: 0; }
    .kit__often { position: relative; max-width: 620px; min-height: 96px; }
    .kit__often .tpsearch__often { position: static; }
    .kit__often + .kit__often { margin-top: 12px; }
    .kit__first { margin: 0 0 12px; }
    .kit__sub { margin: 24px 0 10px; font-size: 15px; line-height: 22px; font-weight: 650; }
    .kit__sub:first-child { margin-top: 0; }
    .kit__sw { display: inline-block; width: 28px; height: 28px; margin-right: 8px; border-radius: 6px; box-shadow: inset 0 0 0 1px var(--line); vertical-align: middle; }
    .kit__pic { width: 208px; }
    .kit__form { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 16px 24px; align-items: start; max-width: 900px; }
    .kit__arms { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 232px), 1fr)); gap: 20px; align-items: end; }
    .kit__arms figure { display: grid; justify-items: start; gap: 4px; }
    .kit__arms svg { max-width: 100%; height: auto; }
    /* on a phone the ground and the step lines reach the edges of the section, so they are about as wide as on a real page */
    @media (max-width: 699px) {
      .kit__ground { margin: 0 -16px; padding: 10px; border-radius: 0; }
      .kit__stack .tpsteps { margin: 0 -16px; }
    }
  </style>'''


def cap(text):
    return f'<p class="kit__cap">{text}</p>'


def cell(label, body):
    return f'<div class="kit__cell">{cap(label)}{body}</div>'


def grid(cells, cls='kit__grid'):
    """cls: kit__grid (cells of 280 to 320), kit__carts (carts at 320), kit__stack (one under the other, full width), kit__row (in a line)."""
    return f'<div class="{cls}">{"".join(cells)}</div>'


def sub(text):
    return f'<h3 class="kit__sub">{text}</h3>'


def ground(body):
    """The ground of a page: product cards and the head line of a list stand on it, not in a pane."""
    return f'<div class="kit__ground">{body}</div>'


def still(body):
    """A part as the picture of one state."""
    return f'<div inert>{body}</div>'


def item(slug, qty=1, **more_):
    """A tool as the order keeps it. The number comes along, so that the stills can show it."""
    tool = BY_SLUG[slug]
    return {'slug': slug, 'qty': qty, 'level': tool['level'], 'status': tool['status'], 'en': tool['name']['en'], 'zh': tool['name']['zh'], 'no': tool['no'], **more_}


def order(arm=None, base=None, items=(), want=()):
    return {'v': 1, 'arm': arm, 'base': base, 'items': list(items), 'want': list(want)}


def base(qty=1, lumi_=0, chosen=False):
    return {'id': 'basalt', 'qty': qty, 'lumi': lumi_, 'lumiSet': chosen}


def drawn(shell, state, flags=None):
    """A cart or a step line that XLToolPlace.render() fills with a given order."""
    data = escape(json.dumps({'order': state, 'flags': flags or {}}, ensure_ascii=False), quote=True)
    return f'<div inert data-kit-render="{data}">{shell}</div>'


def cart_still(t, label, state, kind='panel', flags=None):
    shell = cart(t, kind).replace(' id="cart"', '', 1).replace(f' data-cart="{kind}"', '', 1).replace(' tabindex="-1"', '', 1)
    return cell(label, drawn(shell, state, flags))


def steps_still(t, label, own, state):
    return cell(label, drawn(stepline(t, own).replace(f' data-steps="{own}"', f' data-own="{own}"', 1), state))


def not_run(html):
    """A buying control that toolplace.js leaves alone."""
    return html.replace(' data-buy="', ' data-kit-buy="')


def in_cart(html, n=2):
    """The buying control as it stands once the tool is in the cart."""
    return html.replace(' data-add ', ' data-add hidden ', 1).replace('data-max="99" hidden>', 'data-max="99">', 1).replace('<output data-qty>1</output>', f'<output data-qty>{n}</output>', 1)


def kit(t):
    screw, light, turner, camera, hook = (BY_SLUG[s] for s in ('screwdriver', 'work-light', 'kitchen-turner', 'camera', 'hook'))
    priced = {**light, 'status': 'available', 'price': {'usd': 129, 'cny': 899}}
    bare = {**hook, 'slug': 'kit-no-cover'}
    named = {**BY_SLUG['uv-lamp'], 'by': {'name': 'Example Tools Workshop', 'url': None}, 'status': 'available',
             'name': {'en': 'UV curing lamp with a name that needs two lines', 'zh': '名字要占两行的 UV 固化灯（长名称）'}}
    unnamed = {**BY_SLUG['brush'], 'by': {'name': None, 'url': None}, 'status': 'available'}
    yes, plate, ask, no = ARMS['yes'], ARMS['plate'], ARMS['ask'], ARMS['no']
    full = [item('screwdriver', 2), item('gripper'), item('camera'), item('kitchen-turner'), item('brush', 3)]
    many = [item(tool['slug']) for tool in TOOLS[:14]]
    long_ = {**item('uv-lamp'), 'en': named['name']['en'], 'zh': named['name']['zh']}

    # ---------------- type, colour, distances
    sizes = table([t('Size', '字号'), t('Used for', '用在'), t('Where', '位置')], [
        ['12', t('item numbers, counts in a filter, the small line of a field', '编号、筛选里的数量、字段的小字'), '<span class="code">.code</span>, small'],
        ['13', t('labels, second lines, status words, notes, tables', '标签、第二行、状态词、说明、表格'), '.mark .status .tnote .mini'],
        ['15', t('text, names, buttons', '正文、名称、按钮'), '.tp'],
        ['16', t('large buttons, the name and the price on a product card', '大按钮、商品卡片上的名称和价格'), '.btn--l .btn--xl .pc__name .pc__price'],
        ['20', t('the name of a list, the head of a section, a dialog, an empty list, the closing band', '列表名称、段落标题、对话框标题、空列表标题、页尾一行'), '.sortbar__h, .tsec h2, .tpsheet__head, .empty h2, .endband'],
        ['28', t('the one name of a page that is not a list', '非列表页面的页面名称，一页只有一个'), '.h1'],
    ], nums=(0,), label=t('Type sizes', '字号'))
    colours = table([t('Colour', '颜色'), t('Name', '名字'), t('Means', '含义')], [
        [f'<span class="kit__sw" style="background:{value}"></span><span class="code">{value}</span>', f'<span class="code">{name}</span>', means]
        for value, name, means in (
            ('#0b1326', '--ink', t('text, the main button, lines of the tree', '文字、主按钮、树的连线')),
            ('#4b566c', '--ink2', t('second lines, and all grey text of 13 px and smaller', '第二行文字，以及 13 px 以下的所有灰字')),
            ('#5f6a80', '--ink3', t('only a label beside its value, on white', '只用于数值旁边的标签，而且在白底上')),
            ('#dfe3ea', '--line', t('the one hairline', '唯一的细线')),
            ('#8791a5', '--edge', t('the edge of a control', '控件的边')),
            ('#f3f4f7', '--bg', t('the ground of the page', '页面底色')),
            ('#0a56d8', '--blue', t('a link, what is chosen, the current step', '链接、已选中、当前步骤')),
            ('#eef4ff', '--tint', t('the ground of what is chosen', '已选中的底色')),
            ('#eab65a', '--gold', t('buying, and nothing else', '只用于购买')),
            ('#e7ebee', '--ground', t('the ground of every tool picture', '工具图片的底色')),
            ('#aab2c0', '--dash', t('what is not there yet', '还没有的东西')),
            ('#b42318', '--alert', t('a mistake in a form, and nothing else', '只用于表单里填错的地方')),
        )], label=t('Colours', '颜色'))
    distances = table([t('Measure', '尺寸'), t('Value', '数值')], [
        [t('page column', '页面宽度'), '1344 px + ' + t('gutter', '页边') + ' clamp(20px, 3.4vw, 48px)'],
        [t('content and cart', '内容和购物车'), t('content | 24 | 320', '内容 | 24 | 320')],
        [t('pane, section', '白色面板、段落'), t('padding 16 to 20, corners 10', '内边距 16 至 20，圆角 10')],
        [t('controls', '控件'), t('height 28 (filter value) · 32 · 36 · 40 (field) · 44 · 48, corners 6; with a finger at least 44', '高 28（筛选值）· 32 · 36 · 40（输入框）· 44 · 48，圆角 6；用手指点的地方至少 44')],
        [t('product card', '商品卡片'), t('a white sheet of its own on the ground, at least 232 wide, 16 apart, padding 14; two in a row on a phone, 10 apart', '每张都是底色上独立的白卡，最窄 232，间隔 16，内边距 14；手机上一行两张，间隔 10')],
        [t('bar, steps', '导航条、步骤条'), t('56 and 44 high; on a phone 52 and 50', '高 56 和 44；手机上 52 和 50')],
        [t('widths', '断点'), t('1040 the cart becomes a sheet · 980 the links leave the bar · 700 phone · 360 one card in a row', '1040 购物车变成抽屉 · 980 导航链接收起 · 700 手机 · 360 一行一张卡片')],
    ], label=t('Distances', '间距'))

    # ---------------- buttons, status, price
    kinds = [(k, s) for k in ('buy', 'ink', 'line') for s in ('s', '', 'l')]
    words = {'buy': t.say('add'), 'ink': t.say('pick_arm'), 'line': t.say('change')}
    buttons = grid([cell(f'button(kind="{k}"{f", size=\"{s}\"" if s else ""})', button(words[k], kind=k, size=s)) for k, s in kinds]
                   + [cell('href=…', button(t.say('guide'), t.url('design/'), 'line')),
                      cell('attrs="disabled"', button(t.say('place'), kind='buy', size='l', attrs='disabled')),
                      cell('attrs=\'aria-disabled="true"\'', button(t.say('to_order'), kind='ink', size='l', attrs='aria-disabled="true"')),
                      cell('size="xl"', button(t.say('pick_basalt_go'), kind='ink', size='xl'))], 'kit__row')
    full_button = cell('full=True', button(t.say('to_order'), kind='buy', size='l', full=True))
    marks = grid([cell(f'status(t, "{key}")', status(t, key)) for key in ('available', 'soon', 'planned', 'yes', 'plate', 'ask', 'no')]
                 + [cell('mark("half", …)', mark('half', t.say('dev'))),
                    cell('mark("not", …)', mark('not', t.say('differs'))),
                    cell('seat()', f'<span class="pc__seat">{seat(t, screw)}</span>'),
                    cell('seat()', f'<span class="pc__seat">{seat(t, turner)}</span>'),
                    cell('provider()', f'<span class="mark">{provider(t, screw)}</span>'),
                    cell('provider()', f'<span class="mark">{provider(t, named)}</span>'),
                    cell('provider()', f'<span class="mark">{provider(t, unnamed)}</span>'),
                    cell('provider()', f'<span class="mark">{provider(t, hook)}</span>'),
                    cell('price()', f'<span class="pc__price">{price(t, screw)}</span>'),
                    cell('price() ' + t('made up', '编的'), f'<span class="pc__price">{price(t, priced)}</span>'),
                    cell('.code', f'<span class="code">{screw["no"]}</span>')], 'kit__row')

    # ---------------- quantity and the buying control
    qty = grid([cell('stepper() 1', stepper(t, 'Basalt', 1, quoted=False)), cell('5', stepper(t, 'Basalt', 5, quoted=False)), cell('99', stepper(t, 'Basalt', 99, quoted=False)),
                cell('low=0', stepper(t, 'Lumi', 0, low=0, quoted=False)),
                cell('xl-qty → <span data-kit-qty>–</span>', ''),
                cell('bind="base"', stepper(t, 'Basalt', 1, bind='base', quoted=False)), cell('bind="lumi", low=0', stepper(t, 'Lumi', 0, low=0, bind='lumi', quoted=False)),
                cell('buy() ' + t('still', '静态'), still(not_run(buy(t, screw)))), cell(t('in the cart', '已在购物车'), still(in_cart(not_run(buy(t, screw))))),
                cell('buy(large=True)', still(not_run(buy(t, screw, large=True)))), cell(t('in the cart', '已在购物车'), still(in_cart(not_run(buy(t, screw, large=True)), 12)))], 'kit__row')

    # ---------------- cards
    live = cards([card(t, screw, eager=True, h='h4'), card(t, camera, h='h4'), card(t, turner, h='h4'), card(t, BY_SLUG['scoop'], h='h4')])
    stills = cards([not_run(card(t, priced, h='h4', anchor=False, attrs='inert')), in_cart(not_run(card(t, screw, h='h4', anchor=False, attrs='inert')), 3),
                    not_run(card(t, named, h='h4', anchor=False, attrs='inert')), not_run(card(t, unnamed, h='h4', anchor=False, attrs='inert')),
                    not_run(card(t, bare, h='h4', anchor=False, attrs='inert'))])
    row = cards([not_run(card(t, tool, h='h4', anchor=False)) for tool in TOOLS[5:10]], 'cards--row')
    pictures = grid([cell('picture()', f'<div class="kit__pic">{picture(t, screw)}</div>'), cell('cls="pic--round"', f'<div class="kit__pic">{picture(t, turner, cls="pic--round")}</div>'),
                     cell(t('no cover yet', '还没有封面'), f'<div class="kit__pic">{picture(t, bare, cls="pic--round")}</div>'),
                     cell('lumi(large=True)', lumi(large=True)), cell('lumi()', f'<span class="ti__thumb ti__thumb--lumi">{lumi()}</span>')], 'kit__row')

    # ---------------- the step line and the cart
    lines = grid([
        steps_still(t, t('own=3, nothing chosen', 'own=3，什么都没选'), 3, order()),
        steps_still(t, t('own=1, in the arm library', 'own=1，在机械臂库'), 1, order()),
        steps_still(t, t('own=2, the arm is chosen', 'own=2，已选机械臂'), 2, order(yes)),
        steps_still(t, t('own=2, arm not supported', 'own=2，机械臂暂不支持'), 2, order(no)),
        steps_still(t, t('own=3, an arm entered by hand, base chosen', 'own=3，自己填写的机械臂，已选底座'), 3, order(ARMS['own'], base())),
        steps_still(t, t('own=3, base with Lumi, tools', 'own=3，底座带 Lumi，有工具'), 3, order(yes, base(1, 1), full)),
        steps_still(t, t('own=4, on the order page', 'own=4，在下单页'), 4, order(yes, base(1, 1), full)),
        steps_still(t, t('own=1, back in the arm library with a whole order', 'own=1，订单选好后回到机械臂库'), 1, order(ARMS['long'], base(), full)),
    ], 'kit__stack')
    panels = grid([
        cart_still(t, t('no arm', '没有机械臂'), order()),
        cart_still(t, t('no arm, a tool waits', '没有机械臂，有一把工具在等'), order(want=[item('screwdriver')])),
        cart_still(t, t('no arm, several tools wait', '没有机械臂，有几把工具在等'), order(want=[item('screwdriver'), item('brush', 2), item('work-light')])),
        cart_still(t, t('no arm, tools kept', '没有机械臂，工具保留'), order(items=[item('screwdriver'), item('brush', 2)])),
        cart_still(t, t('arm, no base', '有机械臂，没有底座'), order(yes)),
        cart_still(t, t('arm, no base, a tool waits', '有机械臂，没有底座，有工具在等'), order(yes, want=[item('glue-gun')])),
        cart_still(t, t('flange to be confirmed', '法兰待确认'), order(ask)),
        cart_still(t, t('entered by hand, flange not given, base chosen', '自己填写，没填法兰，已选底座'), order(ARMS['own_ask'], base())),
        cart_still(t, t('not supported', '暂不支持'), order(no)),
        cart_still(t, t('not supported, tools kept', '暂不支持，工具保留'), order(no, items=[item('work-light'), item('hook')])),
        cart_still(t, t('entered by hand, another flange', '自己填写，其他法兰'), order(ARMS['own_no'])),
        cart_still(t, t('base, no tools', '有底座，没有工具'), order(yes, base())),
        cart_still(t, t('the first tool', '第一把工具'), order(yes, base(), [item('screwdriver')]), flags={'first': True}),
        cart_still(t, t('soon and planned, several of one', '即将推出和规划中，数量不止一把'), order(yes, base(2), [item('screwdriver', 2), item('gripper'), item('camera', 99)])),
        cart_still(t, t('a tool without electricity brings Lumi', '不用电的工具带来 Lumi'), order(yes, base(1, 1), [item('kitchen-turner')])),
        cart_still(t, t('tools share one Lumi', '几把工具共用一个 Lumi'), order(yes, base(1, 1), [item('screwdriver'), item('kitchen-turner'), item('brush', 2)])),
        cart_still(t, t('an adapter plate under each Basalt', '每个 Basalt 配一块转接板'), order(plate, base(2, 1), [item('screwdriver'), item('brush')])),
        cart_still(t, t('Lumi set to 0', 'Lumi 调成 0'), order(yes, base(1, 0, True), [item('brush')])),
        cart_still(t, t('Lumi alone', '只有 Lumi'), order(yes, base(1, 2, True))),
        cart_still(t, t('the tool that waited is in', '之前等着的工具已加入'), order(yes, base(), [item('glue-gun')]), flags={'waited': '“' + t.of(BY_SLUG['glue-gun']['name']) + '”'}),
        cart_still(t, t('long names', '很长的名称'), order(ARMS['long'], base(), [long_])),
        cart_still(t, t('storage is off', '浏览器不让保存'), order(yes, base(), [item('work-light')]), flags={'nostore': True}),
        cart_still(t, t('many tools: the list scrolls inside', '工具很多：在面板里滚动'), order(yes, base(1, 1), many)),
    ], 'kit__carts')
    wide = grid([
        cart_still(t, t('order: empty', '下单页：空'), order(), 'order'),
        cart_still(t, t('order: no arm, tools kept', '下单页：没有机械臂，工具保留'), order(items=[item('screwdriver'), item('brush', 2)]), 'order'),
        cart_still(t, t('order: no base', '下单页：没有底座'), order(yes), 'order'),
        cart_still(t, t('order: not supported', '下单页：暂不支持'), order(no, items=[item('work-light')]), 'order'),
        cart_still(t, t('order: Basalt alone', '下单页：只订 Basalt'), order(yes, base()), 'order'),
        cart_still(t, t('order: an adapter plate, Lumi, tools', '下单页：有转接板、Lumi 和工具'), order(plate, base(2, 1), full), 'order'),
        cart_still(t, t('order: flange to be confirmed, Lumi, tools', '下单页：法兰待确认，有 Lumi 和工具'), order(ask, base(1, 1), full + [long_]), 'order'),
    ], 'kit__stack')
    sets = ''.join(button(text, kind='line', size='s', attrs=f'data-kit-set="{key}"') for key, text in (
        ('clear', t('Empty order', '清空订单')), ('yes', 'EX-5'), ('plate', 'EX-4 · ' + t.say('plate')), ('ask', 'EX-12 · ' + t.say('ask')), ('no', 'EX-3 Mini · ' + t.say('no')),
        ('own', t.say('by_hand')), ('base', 'Basalt'), ('nobase', t('No base', '去掉底座')), ('open', t.say('open_cart'))))

    # ---------------- lists
    per = {key: sum(1 for tool in TOOLS if tool['category'] == key) for key in (c['key'] for c in CATEGORIES)}
    levels = [(str(n), t.say(f'l{n}'), sum(1 for tool in TOOLS if tool['level'] == n)) for n in (0, 1, 2)]
    states = [(key, t.say(key), sum(1 for tool in TOOLS if tool['status'] == key)) for key in ('available', 'soon', 'planned')]
    block = filters(t, [
        filter_row(t, 'use', t('Use', '用途'), [(c['key'], t.of(c), per[c['key']]) for c in CATEGORIES], more=True),
        filter_row(t, 'level', t.say('power'), levels, multi=True, help=t('multi=True: several values at once', 'multi=True：可以同时选几个')),
        filter_row(t, 'state', t.say('status'), states),
    ], t('Filter tools', '筛选工具'), done=t('Show {n} tools', '查看 {n} 把工具').format(n=len(TOOLS)))
    bar = sortbar(t, t('Tools', '工具'), sorts=[('no', t('Item no.', '编号')), ('mass', t.say('mass')), ('name', t('Name', '名称'))],
                  views=[('cards', t('Cards', '卡片')), ('list', t('List', '列表'))], sorted_by='no', view='cards', h='h3', filters='filters')
    nothing = empty(t('No tool matches “{q}”', '没有找到“{q}”').format(q='xyz'), [t('Check the spelling, or clear a filter.', '检查一下拼写，或者清除一个筛选')],
                    button(t.say('clear_all'), kind='line') + button(t.say('list'), t.url('publish/')), h='h4')

    # ---------------- text
    figures_ = table([t('Tool', '工具'), t.say('mass'), t.say('size'), t.say('status')],
                     [[escape(t.of(tool['name'])), f'{tool["mass_kg"]:g} kg' if tool.get('mass_kg') is not None else t.say('none'),
                       ' × '.join(str(v) for v in tool['size_mm']) + ' mm' if tool.get('size_mm') else t.say('none'), status(t, tool['status'])] for tool in TOOLS[:6]],
                     caption=t('A table: the first cell of a row is its head, figures stand right', '表格：每行第一格是行名，数字靠右'), nums=(1, 2))
    values = [(t.say('mass'), '0.41 kg'), (t.say('size'), '60 × 60 × 235 mm'), (t.say('supply'), '24 V', t('from the connector of Basalt', '来自 Basalt 的接口')),
              (t.say('provider'), t.say('by_xilume')), (t('Source', '来源'), f'<a href="{t.url("manual/")}">{t.say("manual")}</a>')]

    # ---------------- forms
    form = f'''<div class="kit__form">
          {field(t, t('Email', '邮箱'), 'kit_email', 'email', hint=t.say('reply'), required=True, placeholder='name@example.com')}
          {field(t, t('Name', '姓名'), 'kit_name', optional=True)}
          {field(t, t('Model', '型号'), 'kit_bad', value='?', key='kit-bad').replace(' aria-describedby=', ' aria-invalid="true" aria-describedby=', 1).replace('role="alert"></p>', f'role="alert">{t("Enter the model of the arm.", "请填写机械臂型号")}</p>', 1)}
          {number(t, t('Payload', '负载'), 'kit_kg', 'kg', value='5', hint=t('A point or a comma', '小数点或逗号都可以'))}
          {select(t, t('Flange', '法兰'), 'kit_flange', [('', t('Choose one', '请选择')), ('50-4-M6', ISO), ('other', t.say('flange_other'))], hint=t('select()', 'select()'))}
          {field(t, t('Notes', '备注'), 'kit_notes', 'area', optional=True)}
          {choices(t, t('One of them', '选一个'), 'kit_one', [('a', 'Basalt'), ('b', 'Basalt + Lumi', t.say('lumi_is'))], checked='a')}
          {choices(t, t('Several', '可以多选'), 'kit_many', [('a', t.say('l0')), ('b', t.say('l1')), ('c', t.say('l2'))], kind='check', checked=('a', 'c'), optional=True)}
          <fieldset class="field"><legend>{t('The chips of the site', '网站原有的 chips')}</legend><div class="chips">{''.join(f'<label><input type="radio" name="kit_chip" value="{n}"{" checked" if n == 1 else ""}><span>{t.say("level", n=n)}</span></label>' for n in (0, 1, 2))}</div></fieldset>
        </div>'''

    # ---------------- over the page
    over = grid([cell('dialog()', button(t('Open a dialog', '打开对话框'), kind='line', attrs='data-open="kit-dialog"')),
                 cell('dialog(wide=True)', button(t('Open a wide dialog', '打开宽对话框'), kind='line', attrs='data-open="kit-wide"')),
                 cell('XLToolPlace.say()', button(t('A short message', '一条短消息'), kind='line', attrs='data-kit-say="short"')),
                 cell('XLToolPlace.say()', button(t('A long message', '一条长消息'), kind='line', attrs='data-kit-say="long"')),
                 cell('XLToolPlace.openCart()', button(t.say('open_cart'), kind='line', attrs='data-kit-set="open"'))], 'kit__row')
    dialogs = (dialog(t, 'kit-dialog', t('A dialog', '对话框'), f'<p>{t.say("basalt_is")}</p>', button(t.say('close'), kind='line', size='l', attrs='data-close') + button(t.say('pick_basalt'), kind='ink', size='l', attrs='data-close'))
               + dialog(t, 'kit-wide', t('A wide dialog with a long text', '内容很长的宽对话框'), ''.join(f'<p>{t.say(key)}</p><br>' for key in ('supports', 'diagram', 'risk', 'sources', 'picture', 'terms', 'supports', 'diagram', 'risk')), wide=True))

    parts = [
        ('k-type', t('Type, colour, distances', '字号、颜色、间距'), sizes + '<br>' + colours + '<br>' + distances),
        ('k-buttons', t('Buttons, status, price', '按钮、状态、价格'), buttons + f'<div style="max-width:320px;margin-top:16px">{full_button}</div>' + sub(t('Status words, provider, price', '状态词、提供方、价格')) + marks),
        ('k-qty', t('Quantity and the buying control', '数量和购买控件'), qty + note(t('Live buying controls are on the cards below. They need an arm and a base: set them with the buttons at the top.', '可以点的购买控件在下面的卡片上，需要先有机械臂和底座：用页面顶部的按钮设置'))),
        ('k-cards', t('Product cards and pictures', '商品卡片和图片'), sub('cards([card(), …])') + ground(live) + f'<p class="tnote" data-in-cart="screwdriver" hidden></p>'
         + sub(t('Stills: available with a price, in the cart, another provider, provider not named, no cover yet', '静态：可订购且有价格、已在购物车、其他提供方、提供方未署名、还没有封面')) + ground(stills)
         + sub('cards(…, "cards--row")') + ground(row) + sub('picture(), lumi()') + pictures),
        ('k-steps', t('The step line', '步骤条'), lines),
        ('k-cart', t('The cart', '购物车'), sub(t('Set the order of this page', '设置这一页的订单')) + f'<div class="acts">{sets}</div>'
         + note(t('The cart of this page is on the right; below 1040 px it is the bar at the lower edge. Tools go in from the cards above.', '这一页的购物车在右边；窄于 1040 px 时是底部那一条。工具从上面的卡片加入'))
         + sub('cart(t, "panel")') + panels + sub('cart(t, "order")') + wide),
        ('k-lists', t('Lists: filters, sort, more, nothing found', '列表：筛选、排序、更多、没有结果'),
         note(t('The numbers follow the other rows: a value that would give nothing stays in its place and cannot be chosen. The script of this page shows how a page keeps them up to date with XLToolPlace.counts().',
                '数量跟着其他几行变化：选了也没有结果的值留在原位，不能点。这一页的脚本就是页面用 XLToolPlace.counts() 更新数量的写法'), 'kit__first')
         + ground(pane(block) + bar + pane(nothing)) + more(t, 28, len(TOOLS))
         + sub(t('often(): what the empty search field offers while it has the focus (tools, arms)', 'often()：搜索框空着并且有焦点时给出的词（工具、机械臂）'))
         + still(f'<div class="kit__often">{often(t).replace(" hidden>", ">", 1)}</div><div class="kit__often">{often(t, arms=True).replace(" hidden>", ">", 1)}</div>')),
        ('k-text', t('Tables and text', '表格和文字'), figures_ + sub('spec()') + spec(values) + sub('spec(two=True)') + spec(values[:4], two=True)
         + sub('numbered()') + numbered([(t('Press', '按下'), t('Push the tool onto Basalt.', '把工具按到 Basalt 上')), (t('Twist', '旋转'), t('Turn it by 40°.', '旋转 40°')), t('A step without a head.', '没有标题的一步')])
         + note(t.say('load')) + notes([t.say('sources'), t.say('picture'), t.say('diagram'), t.say('risk')]) + closing(t)),
        ('k-forms', t('Forms', '表单'), form),
        ('k-over', t('Dialog, sheet, message', '对话框、抽屉、消息'), over),
        ('k-arms', t('Arm drawings', '机械臂线稿'), '<div class="kit__arms" data-kit-arms></div>'),
    ]
    top = head(t, 'Kit', t('Every part of the frame in every state. It is built only by name and is never published. The arms on this page are made up, and so is the one price.',
                           '框架的每个部件和它的每种状态。只在点名时生成，不会发布。这一页上的机械臂是编的，那一个价格也是编的'),
               button(t.say('back_shop'), t.url(), 'line'), above=crumbs(t, [('Kit', '')]))
    main = top + pane(menu(t, [(key, title) for key, title, _ in parts]) + ''.join(section(key, title, body) for key, title, body in parts), 'kit')
    script = f'''<script>
    document.addEventListener('DOMContentLoaded', () => {{
      const TP = window.XLToolPlace, O = window.XLOrder, ARMS = {json.dumps(ARMS, ensure_ascii=False)};
      if (!TP) return;
      document.querySelectorAll('[data-kit-render]').forEach((box) => {{ const d = JSON.parse(box.dataset.kitRender); TP.render(box.firstElementChild, d.order, d.flags); }});
      const block = document.getElementById('filters'), chosen = document.querySelector('[data-picked]'), result = document.querySelector('[data-result]');
      /* a list as a page filters it: every tool with its use, its level and its status */
      const ROWS = {json.dumps([[tool['category'], str(tool['level']), tool['status']] for tool in TOOLS])}, KEYS = ['use', 'level', 'state'];
      const groups = () => KEYS.map((key) => block.querySelector('[data-pick="' + key + '"]'));
      const pressed = (g) => Array.from(g.querySelectorAll('button[aria-pressed="true"]')).filter((b) => b.dataset.value);
      const show = () => {{
        const picked = groups().map((g) => pressed(g).map((b) => b.dataset.value));
        const stays = (row, skip) => picked.every((values, i) => i === skip || !values.length || values.includes(row[i]));
        const n = ROWS.filter((row) => stays(row, -1)).length;
        /* the number behind a value: what one gets by choosing it now, with the other rows as they are */
        groups().forEach((g, i) => {{
          const map = {{}};
          g.querySelectorAll('button[data-value]').forEach((b) => {{ if (b.dataset.value) map[b.dataset.value] = ROWS.filter((row) => stays(row, i) && row[i] === b.dataset.value).length; }});
          TP.counts(g, map);
        }});
        TP.chips(chosen, groups().flatMap((g) => pressed(g).map((b) => ({{ key: g.dataset.pick, value: b.dataset.value, text: b.firstChild.textContent.trim() }}))));
        result.textContent = TP.t(n === 1 ? 'n_tools_1' : 'n_tools', {{ n }});
        block.dataset.done = {json.dumps(t('Show {n} tools', '查看 {n} 把工具'), ensure_ascii=False)}.replace('{{n}}', n);
      }};
      document.addEventListener('xl-pick', (e) => {{ if (block.contains(e.target)) show(); }});
      document.addEventListener('xl-chip', (e) => {{
        groups().forEach((g) => {{ if (e.detail.all) TP.pick(g, []); else if (g.dataset.pick === e.detail.key) TP.pick(g, pressed(g).map((b) => b.dataset.value).filter((v) => v !== e.detail.value)); }});
        show();
      }});
      show();
      document.addEventListener('xl-qty', (e) => {{ document.querySelector('[data-kit-qty]').textContent = e.detail.value; }});
      document.addEventListener('click', (e) => {{
        const b = e.target.closest('[data-kit-set], [data-kit-say], [data-more-list]');
        if (!b) return;
        const set = b.dataset.kitSet;
        if (b.dataset.kitSay) TP.say(b.dataset.kitSay === 'short' ? TP.t('mail_copied') : TP.t('added_lumi', {{ name: {json.dumps(t.of(turner['name']), ensure_ascii=False)} }}));
        else if (b.hasAttribute('data-more-list')) {{
          const left = b.querySelector('[data-left]'), n = Math.max(0, Number(left.textContent) - 12);
          left.textContent = n;
          if (!n) {{ b.parentNode.hidden = true; document.querySelector('[data-all-shown]').hidden = false; }}
        }}
        else if (set === 'open') TP.openCart();
        else if (!O) return;
        else if (set === 'clear') O.clear();
        else if (set === 'base') O.setBase(1);
        else if (set === 'nobase') O.setBase(0);
        else O.setArm(ARMS[set]);
      }});
      const arms = document.querySelector('[data-kit-arms]'), D = window.XLArmDraw;
      if (arms && D) arms.innerHTML = D.kinds.map((kind) => {{
        const arm = {{ kind, axes: kind === 'scara' || kind === 'palletizer' ? 4 : kind === 'delta' ? 3 : 6, reach_mm: 900, payload_kg: 5 }};
        return ['row', 'card', 'stack', 'plate'].map((mode) => '<figure>' + D.draw(arm, {{ mode, flangeX: 24, rail: 'line', labels: {{ reach: '900 mm', payload: '5 kg' }} }}) + '<figcaption class="kit__cap">' + kind + ' · ' + mode + '</figcaption></figure>').join('');
      }}).join('');
    }});
    </script>'''
    page(t, 'kit/', 'Kit', t('Every part of the ToolPlace frame in every state. For the people who build the pages. Not published.', 'ToolPlace 框架的每个部件和它的每种状态，给做页面的人看，不发布'),
         wrap(cols(main, cart(t, 'panel', bar=True)) + dialogs) + '\n    ' + script, step=3, robots='noindex, nofollow', head=STYLE)
