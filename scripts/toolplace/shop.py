"""The shop: /toolplace/ and /zh-cn/toolplace/, step 3 of an order.

    band       without an arm: the question, what the tools go on, a field that finds arms while one types, a few common arms, the library.
               With an arm the cart beside the products says what comes next. Below 1040 px the cart is a sheet: there one line says it, as long as no base is chosen
    filters    use, electricity, status, provider (with two providers or more), mass, price (with two prices or more); every value with its count
    list       the name of the page, the number of results, the chosen filters, sort, and two views: cards and a list of rows
    cart       the frame's panel on the right once an arm is chosen; before that the catalogue has the whole width

The page holds the cards of the first FIRST tools as HTML and every tool as data. toolplace/shop.js searches, filters, sorts and draws from the
data; a tool beyond the first page is drawn from the card of core.card() itself (templates()), so there is one card and not two.
Search, filters, sort, view and page stand in the address: ?q= use= power= status= by= mass= price= sort= view= p=.
Texts: COPY.md of the build, sections 3 and 4; what only this page says is in TEXT."""
from html import escape
import json

from . import armdata
from .core import (CATEGORIES, OFTEN, PICTURES, SITE, TOOLS, alt as alt_text, button, buy, card, cards, cart, cols, cover, filter_row, filters, group, kg, more, nb, notes, page, pane,
                   picture, price, provider, seat, sortbar, status, wrap)

FIRST = 48          # cards in the page and in every further part of the list; the list view shows ROWS at a time
ROWS = 96

TEXT = {
    'title': ('ToolPlace: the shop for robot arm tools', 'ToolPlace 商城：机械臂末端工具'),
    'description': ('End effectors for robot arms. Choose arm, base and tools, and order with your email address. You get a reply within one working day. Nothing is paid now.',
                    '机械臂末端工具（末端执行器）商城。先选机械臂，再选底座和工具，留下邮箱提交订单，一个工作日内收到回复，现在不付款'),
    'h1': ('Tools for robot arms', '机械臂末端工具'),
    # 3.1 the band above the products
    'ask': ('Which robot arm do you have?', '你用哪款机械臂？'),
    'why': ('Tools go on a base, and the base bolts to your arm. The base today is Basalt.', '工具装在底座上，底座装在机械臂法兰上。现在的底座是 Basalt'),
    'ask_hint': ('Maker or model, like UR5e', '输入厂商或型号，例如 UR5e'),
    'common': ('Common arms', '常见型号'),
    'browse': ('Browse all {n} robot arms', '浏览全部 {n} 款机械臂'),
    'ask_none': ('Nothing found for “{q}”. Filter the library, or enter the model and the flange by hand.', '没有找到“{q}”。到机械臂库里筛选，或者自己填写型号和法兰'),
    'ask_n': ('{n} robot arms found', '找到 {n} 款机械臂'),
    'ask_n_1': ('1 robot arm found', '找到 1 款机械臂'),
    'ask_all': ('See all {n} results', '查看全部 {n} 个结果'),
    'ask_list': ('Robot arms', '机械臂'),
    'ask_wait': ('Loading the robot arms', '正在读取机械臂库'),
    # shop.js puts the space before a name that begins with a Latin letter: 已选 UR5e, but 已选节卡 Zu7
    'next_base': ('The {arm} is chosen. Choose the base next. After that, tools can go into the cart.', '已选{arm}。下一步选底座，之后就能把工具加入购物车'),
    'next_none': ('Basalt does not support the {arm} yet. You can look at the tools now, and order after you change the arm or once there is a base.', 'Basalt 暂不支持{arm}。你可以先看工具，换一款机械臂或等到有底座时再下单'),
    # 3.2 filters, sort, result
    'skip': ('Skip to the results', '跳到结果'),
    'filter_label': ('Filter the tools', '筛选工具'),
    'use': ('Use', '用途'),
    'power_help': ('A tool without electricity is clamped in Lumi. A sensing tool reports readings to the robot. A powered tool has a part that the robot controls, for example a motor, a heater or a lamp.',
                   '不用电的工具夹在 Lumi 上。带传感器的工具向机器人上报读数。带驱动的工具里有机器人控制的部件，例如电机、加热器或灯'),
    'mass_lo': ('Under {a} kg', '{a} kg 以下'),
    'mass_mid': ('{a}–{b} kg', '{a}–{b} kg'),
    'mass_hi': ('Over {b} kg', '{b} kg 以上'),
    'mass_none': ('Not given', '未给出'),
    'price': ('Price', '价格'),
    'price_lo': ('Under US${a}', '¥{a} 以下'),
    'price_mid': ('US${a}–{b}', '¥{a}–{b}'),
    'price_hi': ('Over US${b}', '¥{b} 以上'),
    'sort_rel': ('Relevance', '综合'),
    'sort_new': ('Newest', '最新'),
    'sort_name': ('Name', '名称'),
    'sort_mass_sr': ('By mass, lightest first', '按质量从轻到重'),
    'sort_price_sr': ('By price, lowest first', '按价格从低到高'),
    'view_cards': ('Cards', '卡片'),
    'view_list': ('List', '列表'),
    'n_all': ('{n} tools', '共 {n} 把工具'),
    'n_all_1': ('1 tool', '共 1 把工具'),
    'n_found': ('{n} tools found', '找到 {n} 把工具'),
    'n_found_1': ('1 tool found', '找到 1 把工具'),
    'n_q': ('{n} tools found for “{q}”', '“{q}”找到 {n} 把工具'),
    'n_q_1': ('1 tool found for “{q}”', '“{q}”找到 1 把工具'),
    'n_near': ('Nothing found for “{q}”. These are the results for “{near}”.', '没有找到“{q}”，下面是“{near}”的结果'),
    'done': ('Show {n} tools', '查看 {n} 把工具'),
    'done_1': ('Show 1 tool', '查看 1 把工具'),
    # the list view: heads of its columns
    'col_pic': ('Picture', '图片'),
    'col_tool': ('Tool', '工具'),
    'col_no': ('Item no.', '编号'),
    # 3.3 no result
    'empty_q': ('Nothing found for “{q}”', '没有找到“{q}”'),
    'empty_f': ('No tool matches all of these filters', '没有符合这些筛选条件的工具'),
    'empty_both': ('{n} tools found for “{q}”, but none of them matches these filters', '“{q}”有 {n} 把工具，但都不符合当前的筛选条件'),
    'empty_both_1': ('1 tool found for “{q}”, but it does not match these filters', '“{q}”有 1 把工具，但不符合当前的筛选条件'),
    'empty_1': ('Try other words, or one of the common searches.', '换一个说法再搜，或者试试常用搜索'),
    'ask_arms': ('Search the robot arms for “{q}”', '在机械臂库里搜索“{q}”'),
    'is_base': ('Basalt is the base that tools go on.', 'Basalt 是安装工具的底座'),
    'see_base': ('Full specification of Basalt', 'Basalt 的完整规格'),
    'is_plate': ('Some arms take an adapter plate first. When you choose such an arm and Basalt, the plate is added to the order automatically.',
                 '有的机械臂要先装转接板。选好这样的机械臂和 Basalt，订单里会自动加上转接板'),
    'see_plate': ('Arms that take an adapter plate', '要先装转接板的机械臂'),
    'empty_2': ('Perhaps nobody has listed this tool yet. You can build it and list it on ToolPlace.', '这把工具可能还没有人上架。你可以把它做出来，在 ToolPlace 上架'),
    # 3.4 under the products
    'note_planned': ('Tools marked “Planned” have no provider yet. They are listed to show which tools are meant to come. You are welcome to list one.',
                     '标着“规划中”的工具还没有提供方。放在这里，是让你看到以后会有哪些工具，也欢迎你来上架'),
    'note_price': ('Items marked “Price on request” have no published price. You get a reply within one working day after you place the order. It gives the price and the lead time of what we can quote today and says what cannot ship yet.',
                   '标着“询价”的商品没有公开价格。提交订单后，一个工作日内收到回复：能报价的写明价格和交期，还不能发货的也会说明'),
    'makers': ('If you build tools, you can list them here. ToolPlace takes 0% commission and has no listing fee.', '做工具的人可以在这里上架。ToolPlace 佣金 0%，没有上架费'),
    'noscript': ('With JavaScript on you can search, filter and order. Every tool is listed below.', '启用 JavaScript 后可以搜索、筛选和下单。所有工具都列在下面'),
}
# what toolplace/shop.js says: these, and the words of the frame it cannot get from XLToolPlace.t()
SCRIPT = ('why', 'ask_none', 'ask_n', 'ask_n_1', 'ask_all', 'ask_list', 'ask_wait', 'common', 'n_all', 'n_all_1', 'n_found', 'n_found_1', 'n_q', 'n_q_1', 'n_near', 'done', 'done_1',
          'empty_q', 'empty_f', 'empty_both', 'empty_both_1', 'ask_arms', 'is_base', 'see_base', 'is_plate', 'see_plate')
FRAME = ('yes', 'plate', 'ask', 'no', 'arms', 'all_shown', 'mass', 'size', 'ask_price', 'by_name', 'none', 'clear_all', 'clear_search')

# the values a filter of figures can cut at: the two that lie nearest to one third and two thirds of what the tools have
MASS_AT = (0.05, 0.1, 0.2, 0.3, 0.5, 1, 2, 3, 5, 10, 20, 50)
PRICE_AT = (10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000)


def cuts(values, places):
    """Where a row of three ranges is cut: (a, b), or None when there is nothing to cut. Below a · a to b · above b."""
    values = sorted(values)
    if not values:
        return None
    third = lambda part: values[min(len(values) - 1, int(len(values) * part))]
    near = lambda v: min(places, key=lambda place: abs(place - v))
    a, b = near(third(1 / 3)), near(third(2 / 3))
    if b <= a:
        b = next((place for place in places if place > a), a * 2)
    return a, b


def band_of(value, at):
    """The range of a figure: lo, mid, hi, or none when the tool does not give it."""
    if value is None or at is None:
        return 'none'
    return 'lo' if value < at[0] else 'hi' if value > at[1] else 'mid'


def by_key(tool):
    """The provider of a tool as a value of the filter: xilume, none (a planned tool), unnamed, or the name."""
    by = tool['by']
    return 'xilume' if by == 'xilume' else 'none' if not by else by.get('name') or 'unnamed'


def arm_label(t, row):
    """A common arm as people say it: 'UR5e', 'Franka Research 3', 'JAKA Zu 5' (节卡 Zu 5). The maker is left out where the model already names it."""
    maker, model = row['maker'], row['model']
    first, initials = maker.split()[0].lower(), ''.join(word[0] for word in maker.split()).lower()
    if model.lower().startswith(first) or len(initials) > 1 and model.lower().startswith(initials):
        return model
    return f'{row["maker_zh"] if t.zh and row["maker_zh"] else maker} {model}'


def templates(t):
    """The card of core.card() and the picture of core.picture() with places for the values of one tool: {slug}, {en}, {zh}, {does} …
    shop.js fills them for the tools that are not in the page as HTML. When the frame changes its card so that a place is lost,
    the build stops here and says so, because the script would otherwise draw another card than the frame."""
    fake = {'slug': '{slug}', 'no': '{no}', 'level': 2, 'status': 'soon', 'by': 'xilume', 'price': None, 'mass_kg': None, 'size_mm': None,
            'name': {'en': '{en}', 'zh': '{zh}'}, 'does': {t.key: '{does}'}, 'alt': {t.key: '{alt}'}}
    html, control = card(t, fake), buy(t, fake)
    none = picture(t, fake)

    def swap(text, pairs, part):
        for old, new in pairs:
            if text.count(old) != 1:
                raise SystemExit(f'scripts/toolplace/shop.py, templates(): core.{part}() no longer holds {old!r} exactly once. The shop draws tools beyond the first {FIRST} '
                                 'and the rows of its list from this markup: change templates() and toolplace/shop.js together with the frame.')
            text = text.replace(old, new)
        return ' '.join(text.split())
    own = [('data-level="2"', 'data-level="{level}"'), ('data-status="soon"', 'data-status="{key}"')]
    html = swap(html, [(none, '{pic}'), (status(t, 'soon'), '{status}'), (f'<span class="mark">{provider(t, fake)}</span>', '<span class="mark">{by}</span>'),
                       (f'<p class="pc__seat">{seat(t, fake)}</p>', '<p class="pc__seat">{seat}</p>'), ('<div class="pc__figs"></div>', '{figs}'),
                       (f'<p class="pc__price">{price(t, fake)}</p>', '<p class="pc__price">{price}</p>'), ('<span class="code">{no}</span>', '{code}')] + own, 'card')
    real = next((tool for tool in TOOLS if (cover(tool) or ('',))[0].startswith(f'/{PICTURES}/')), None)
    shot = picture(t, real).replace(escape(alt_text(t, real), quote=True), '{alt}').replace(f'/{PICTURES}/{real["slug"]}', f'/{PICTURES}/{{slug}}') if real else none
    return html, swap(control, own, 'buy'), shot, none


def fill(template, **values):
    """A template of templates() with the values of one tool, as shop.js fills it."""
    for key, value in values.items():
        template = template.replace('{' + key + '}', value)
    return template


def data(t, mass_at, price_at):
    """Everything shop.js needs: every tool as one short row, the templates of the frame's card, the words."""
    card_, control, shot, none = templates(t)
    money_ = 'usd' if not t.zh else 'cny'
    rows = []
    for tool in TOOLS:
        own = picture(t, tool)
        look = 1 if own == fill(shot, slug=tool['slug'], alt=escape(alt_text(t, tool), quote=True)) else 0 if own == none else own
        rows.append([tool['slug'], tool['no'] or '', tool['name']['en'], tool['name']['zh'], t.of(tool['does']), alt_text(t, tool), tool['category'], tool['level'], tool['status'],
                     by_key(tool), tool.get('mass_kg'), tool.get('size_mm'), tool['price'][money_] if tool.get('price') else None, tool.get('changed') or '', tool.get('words') or '', look])
    words = {key: t(*TEXT[key]) for key in SCRIPT}
    words.update({key: t.say(key) for key in FRAME})
    return {
        'first': FIRST, 'rows': ROWS, 'home': t.url(), 'money': t('US$', '¥'),
        'cats': {c['key']: t.of(c) for c in CATEGORIES},
        'levels': [t.say(f'l{n}') for n in (0, 1, 2)],
        'status': {key: status(t, key) for key in ('available', 'soon', 'planned')},
        'seat': [seat(t, {'level': n}) for n in (0, 1, 2)],
        'by': {'xilume': t.say('by_xilume'), 'none': t.say('no_maker_card'), 'unnamed': t.say('no_name')},
        'card': card_, 'buy': control, 'pic': shot, 'nopic': none, 'small': f'/{PICTURES}/{{slug}}-s.webp',
        'mass': mass_at, 'price': price_at,
        'kinds': {key: list(names) for key, names in armdata.KINDS.items()},
        'words': words, 'tools': rows,
    }


def band(t, arms):
    """The band above the products. Which of its three parts shows is decided by a class on <html>, set before the first paint (HEAD)."""
    say = lambda key, **v: t(*TEXT[key]).format(**v) if v else t(*TEXT[key])
    known = {row['id']: row for row in arms}
    common = [known[i] for i in armdata.COMMON if i in known][:8]
    links = ''.join(f'<li><a href="{t.url("base/")}?arm={row["id"]}">{escape(arm_label(t, row))}</a></li>' for row in common)
    name = '<span data-arm-name></span>'
    return f'''<div class="shop__band pane">
          <form class="shop__ask" action="{t.url('arms/')}" method="get" role="search" data-ask>
            <div class="shop__l"><label class="shop__q" for="shop-arm">{say('ask')}</label>
            <p class="shop__why" id="shop-why">{say('why')}</p></div>
            <div class="shop__r"><span class="shop__f"><input id="shop-arm" name="q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="80" placeholder="{escape(say('ask_hint'), quote=True)}" aria-describedby="shop-why"></span>
            <div class="shop__common"><span id="shop-common">{say('common')}</span><ul aria-labelledby="shop-common">{links}</ul></div>
            <a class="shop__all" href="{t.url('arms/')}">{say('browse', n=f'<span data-catalog-count="arms">{len(arms):,}</span>')}</a></div>
          </form>
          <div class="shop__next shop__next--base"><p>{say('next_base', arm=name)}</p></div>
          <div class="shop__next shop__next--none"><p>{say('next_none', arm=name)}</p>{button(t.say('notify'), t.url('base/') + '#notify', 'line')}</div>
        </div>'''


# Before the first paint: is an arm chosen, and does the address ask for something else than the whole list? The page then starts in the
# right layout and nothing moves. shop.js sets the same classes again from the order itself.
HEAD = '''
  <script>(function(){var c=document.documentElement.classList,o=null;try{o=JSON.parse(localStorage.getItem("xl-order"))}catch(e){}var a=o&&o.arm&&typeof o.arm==="object"?o.arm:null;if(a){c.add("shop-arm");c.add(a.basalt==="no"?"shop-none":o.base?"shop-base":"shop-nobase")}if(/[?&](q|use|power|status|by|mass|price|sort|view|p)=./.test(location.search)){c.add("shop-wait");setTimeout(function(){c.remove("shop-wait")},4000)}})()</script>'''


def shop(t):
    say = lambda key, **v: t(*TEXT[key]).format(**v) if v else t(*TEXT[key])
    arms = armdata.load()['arms']
    n = lambda test: sum(1 for tool in TOOLS if test(tool))

    # ---- filters: only values that a tool of the catalogue has; the counts are those of the whole list, the script counts again
    mass_at = cuts([tool['mass_kg'] for tool in TOOLS if tool.get('mass_kg') is not None], MASS_AT)
    money_ = 'usd' if not t.zh else 'cny'
    prices = [tool['price'][money_] for tool in TOOLS if tool.get('price')]
    price_at = cuts(prices, PRICE_AT) if len(prices) > 1 else None
    uses = [(c['key'], t.of(c), n(lambda tool, key=c['key']: tool['category'] == key)) for c in CATEGORIES]
    uses = [use for use in uses if use[2]]
    levels = [(str(k), t.say(f'l{k}'), n(lambda tool, k=k: tool['level'] == k)) for k in (0, 1, 2)]
    states = [(key, t.say(key), n(lambda tool, key=key: tool['status'] == key)) for key in ('available', 'soon', 'planned')]
    names = sorted({by_key(tool) for tool in TOOLS} - {'xilume', 'none', 'unnamed'}, key=str.lower)
    owners = [('xilume', t.say('by_xilume'))] + [(name, escape(name)) for name in names] + [('unnamed', t.say('no_name')), ('none', t.say('no_maker'))]
    owners = [(key, text, n(lambda tool, key=key: by_key(tool) == key)) for key, text in owners]
    owners = [owner for owner in owners if owner[2]]
    lines = [filter_row(t, 'use', say('use'), uses, more=True),
             filter_row(t, 'power', t.say('power'), [level for level in levels if level[2]], help=say('power_help')),
             filter_row(t, 'status', t.say('status'), [state for state in states if state[2]])]
    if sum(1 for key, _, _ in owners if key != 'none') > 1:
        lines.append(filter_row(t, 'by', t.say('provider'), owners, more=True))
    if mass_at:
        a, b = (kg(v) for v in mass_at)
        ranges = [('lo', nb(say('mass_lo', a=a))), ('mid', nb(say('mass_mid', a=a, b=b))), ('hi', nb(say('mass_hi', b=b))), ('none', say('mass_none'))]
        ranges = [(key, text, n(lambda tool, key=key: band_of(tool.get('mass_kg'), mass_at) == key)) for key, text in ranges]
        lines.append(filter_row(t, 'mass', t.say('mass'), [r for r in ranges if r[2]]))
    if price_at:
        a, b = (f'{v:,}' for v in price_at)
        ranges = [('lo', say('price_lo', a=a)), ('mid', say('price_mid', a=a, b=b)), ('hi', say('price_hi', b=b)), ('none', t.say('ask_price'))]
        ranges = [(key, text, n(lambda tool, key=key: band_of(tool['price'][money_] if tool.get('price') else None, price_at) == key)) for key, text in ranges]
        lines.append(filter_row(t, 'price', say('price'), [r for r in ranges if r[2]]))
    # two short rows share one line where the block is wide enough (shop.css): the first row of products stays in the first screen
    status_row = next(line for line in lines if 'data-filter="status"' in line)
    mass_row = next((line for line in lines if 'data-filter="mass"' in line), '')
    if mass_row:
        lines = [f'<div class="shop__pair">{line}{mass_row}</div>' if line is status_row else line for line in lines if line is not mass_row]
    block = pane(filters(t, lines, say('filter_label'), done=say('done', n=len(TOOLS))), 'shop__filters')
    # on a phone the uses stand above the products as one row that scrolls sideways; the other filters open as a sheet
    quick = group('use', [('', t.say('all'))] + uses, label=say('use'), cls='shop__uses')

    sorts = [('', say('sort_rel')), ('new', say('sort_new')), ('mass', t.say('mass'), None, say('sort_mass_sr')), ('name', say('sort_name'))]
    if price_at:
        sorts.append(('price', say('price'), None, say('sort_price_sr')))
    head = sortbar(t, say('h1'), sorts=sorts, views=[('cards', say('view_cards')), ('list', say('view_list'))], sorted_by='', view='cards', filters='filters')
    head = head.replace('<h1 class="sortbar__h">', '<h1 class="sortbar__h" tabindex="-1">', 1)          # after Enter in the search field the keyboard goes on here (shop.js)
    head = head.replace('data-result role="status"></span>', f'data-result role="status">{say("n_all_1" if len(TOOLS) == 1 else "n_all", n=len(TOOLS))}</span>', 1)

    # ---- the list: the first cards as HTML, the rows of the list view come from the script
    first, rest = TOOLS[:FIRST], TOOLS[FIRST:]
    grid = cards([card(t, tool, eager=i < 6) for i, tool in enumerate(first)], 'shop__cards')
    heads = [(say('col_pic'), 'c-pic', True), (say('col_tool'), 'c-name', False), (say('col_no'), 'c-no', False), (say('use'), 'c-use', False), (t.say('power'), 'c-power', False),
             (t.say('mass'), 'c-kg num', False), (t.say('size'), 'c-mm num', False), (t.say('status'), 'c-status', False), (say('price'), 'c-price num', False), (t.say('add'), 'c-buy', True)]
    table = pane('<table class="shop__t"><thead><tr>'
                 + ''.join(f'<th scope="col" class="{cls}">{f"<span class=\"visually-hidden\">{text}</span>" if quiet else text}</th>' for text, cls, quiet in heads)
                 + '</tr></thead><tbody data-rows></tbody></table>', 'shop__list', attrs='data-list hidden')
    words = ''.join(f'<button type="button" class="shop__word" data-word>{escape(t(*word))}</button>' for word in OFTEN)
    nothing = pane(f'<div class="shop__nil"><h2 data-empty-h>{say("empty_f")}</h2><div data-empty-q hidden><p>{say("empty_1")}</p><div class="shop__words" role="group" aria-label="{t.say("often")}">{words}</div><p class="shop__else" data-empty-else></p></div>'
                   f'<div class="acts">{button(t.say("clear_all"), kind="line", attrs="data-shop-clear")}</div></div>'
                   f'<div class="shop__nil" data-empty-build><p>{say("empty_2")}</p><div class="acts">{button(t.say("list"), t.url("publish/"))}</div></div>', 'shop__empty', attrs='data-empty hidden')
    left = more(t, len(rest), len(TOOLS)) if rest else more(t, 0, len(TOOLS)).replace('<p class="more">', '<p class="more" hidden>', 1)
    # without the script the tools beyond the first cards are a plain list of links, so that every tool is in the page
    plain = ('<ul class="shop__rest">' + ''.join(f'<li><a href="{t.tool(tool)}">{escape(t.of(tool["name"]))}</a> <span class="code">{tool["no"] or ""}</span></li>' for tool in rest) + '</ul>') if rest else ''
    off = f'<noscript><p class="tnote shop__off">{say("noscript")}</p></noscript>'          # above the products: the buttons on the cards need the script
    plain = f'<noscript>{plain}</noscript>' if plain else ''
    under = notes([t.say('picture'), say('note_planned'), say('note_price')])
    makers = f'<div class="shop__makers pane"><p>{say("makers")}</p>{button(t.say("list"), t.url("publish/"), "line")}</div>'
    payload = json.dumps(data(t, mass_at, price_at), ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')

    main = f'''{band(t, arms)}
          <div class="shop__cat" id="find">
            <a class="skip-link shop__skip" href="#results">{say("skip")}</a>
            {block}
            {quick}
            {head}
            {off}
            <div class="shop__results" id="results" tabindex="-1" data-results>
              <h2 class="visually-hidden">{t.say("step3")}</h2>
              {grid}
              {table}
              {nothing}
              {left}
            </div>
            {plain}
          </div>
          {under}
          {makers}
          <script type="application/json" id="shop-data">{payload}</script>'''
    body = wrap(cols(main, cart(t, 'panel', bar=True)), 'shop')
    items = [{'@type': 'ListItem', 'position': i + 1, 'name': t.of(tool['name']), 'url': f'{SITE}{t.tool(tool)}'} for i, tool in enumerate(first)]
    page(t, '', say('title'), say('description'), body, step=3, search='tools', current='shop', styles=('shop',), scripts=('/toolplace/find.js', '/toolplace/shop.js'),
         kind='CollectionPage', extra={'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(TOOLS), 'itemListElement': items}}, head=HEAD)
