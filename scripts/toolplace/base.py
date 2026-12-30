"""/toolplace/base/: step 2, the base for the chosen arm. From top to bottom: the arm, the adapter plate if the arm needs one, Basalt on it, Lumi in
Basalt; then the comparison row by row, and the flanges no base serves yet. An arm Basalt does not go onto gets the reason, both hole patterns and one email field.

The page is the same for every arm. toolplace/base.js reads the arm from the order (or from ?arm=<id>), fetches its data and writes the
sentences; what is compared with what stands there in one function, compare(), and the sentences stand here in SAID.
The data of one arm comes from one of the small files /toolplace/base/arms/<nn>.json, which this module writes from arms.json: a page
that needs one arm does not load all of them. drawer() says in which file an arm lies; base.js has the same rule.

/toolplace/base/sent/: where the form service returns after "Tell me when there is a base"."""
from collections import Counter
import json
import re

from . import armdata
from .core import ISO, MAIL, ROOT, SAY, SITE, button, field, head, mark, note, page, pane, price, status, stepper, wrap
from .forms import hidden, privacy, reply
from .order_sent import sent_page

DRAWERS = 128
KEYS = {'maker': 'maker', 'zh': 'maker_zh', 'model': 'model', 'kind': 'kind', 'axes': 'axes', 'kg': 'payload_kg', 'kg_note': 'payload_note', 'mm': 'reach_mm', 'mm_note': 'reach_note',
        'flange': 'flange', 'pcd': 'pcd_mm', 'holes': 'holes', 'thread': 'thread', 'v': 'supply_v', 'a': 'supply_a', 'v_note': 'supply_note', 'bus': 'bus', 'bus_note': 'bus_note',
        'basalt': 'basalt', 'source': 'source', 'source_flange': 'source_flange', 'source_wrist': 'source_wrist'}

# What base.js says. COPY.md, section 7. {places} are filled in there.
SAID = {
    # the arm
    'type': ('{type} · {axes} axes', '{type} · {axes} 轴'),
    'payload': ('Payload {kg} kg', '负载 {kg} kg'),
    'reach': ('Reach {mm} mm', '臂展 {mm} mm'), 'reach_only': ('Reach', '臂展'),
    'flange': ('Flange {flange}', '法兰 {flange}'),
    'by_hand': ('Entered by hand', '自己填写'),
    'ended': ('Earlier model', '旧型号'),
    'source': ('Source: {links}', '数据来源：{links}'),
    'supports': ('Basalt supports the {arm}.', 'Basalt 支持 {arm}'),
    'best': ('The base for this arm', '推荐的底座'),
    'best_ask': ('The base for this arm · flange to be confirmed', '推荐的底座 · 法兰待确认'),
    'plate_fit': ('Adapter plate first, then Basalt', '先装转接板，再装 Basalt'),
    'best_heavy': ('The only base today · flange to be checked', '现在唯一的底座 · 法兰请先核对'),
    'waits': ('{names} will go into the cart once the base is chosen.', '选好底座后，{names}会加入购物车'),
    'go': ('Choose Basalt and go to the tools', '选择 Basalt，去选工具'),
    'go_on': ('Go to the tools', '去选工具'),
    'compare': ('Basalt and the {model}, row by row', 'Basalt 和 {model} 逐项对照'),
    'flange_set': ('Flange noted: {flange}', '法兰已记下：{flange}'),
    'flange_unset': ('Flange to be confirmed. We confirm it with you in our reply.', '法兰待确认，我们在回复里和你确认'),
    # an arm without a base
    'no_head': ('The {arm} is not supported yet', '暂不支持 {arm}'),
    'no_holes': (f'Its flange is {{flange}}. Basalt uses {ISO}, and the holes do not line up. Bases for other flanges are in development.', f'法兰是 {{flange}}，Basalt 用 {ISO}，孔位对不上。其他规格的底座在开发中'),
    'no_text': (f'The maker states: {{flange}}. Basalt needs four M6 holes on a 50 mm circle ({ISO}). Bases for other flanges are in development.', f'厂商写明：{{flange}}。Basalt 要装在 50 mm 圆周的四个 M6 孔上（{ISO}）。其他规格的底座在开发中'),
    'no_own': (f'Its flange has another pattern. Basalt uses {ISO}, and the holes do not line up. Bases for other flanges are in development.', f'它的法兰是其他规格，Basalt 用 {ISO}，孔位对不上。其他规格的底座在开发中'),
    'kept': ('The tools in your cart are kept. Order them after you change the arm, or once there is a base.', '购物车里的工具会保留，换一款机械臂或等到有底座时再下单'),
    'once_flange': ('When there is a base for the {flange} flange, we send one email to this address. The address is used for nothing else.', '有适合 {flange} 法兰的底座时，我们给这个邮箱发一封邮件。邮箱只用于这一件事'),
    'once_arm': ('When there is a base for the {arm}, we send one email to this address. The address is used for nothing else.', '有适合 {arm} 的底座时，我们给这个邮箱发一封邮件。邮箱只用于这一件事'),
    'other_pattern': ('another pattern', '其他规格'), 'other_flange': ('Flange with another pattern', '法兰为其他规格'),
    # words of the comparison
    'same': ('Matches', '一致'),
    'differs': ('Different', '不一致'),
    'ask': ('To be confirmed', '待确认'),
    'plate': ('Adapter plate first', '先装转接板'),
    'less': ('Less current', '电流较小'),
    'cable': ('Cable needed', '需要外接电缆'),
    'blank': ('Not entered', '未填写'),
    'none': ('None', '没有'),
    'confirm': ('We confirm it with you in our reply.', '我们在回复里和你确认'),
    'noted': ('Note: {note}.', '说明：{note}'),
    'noted_small': ('Note: {note}', '说明：{note}'),
    'and': (' and ', ' 和 '),
    # flange
    'f_same': ('The flange is {flange}. Basalt bolts straight on with four M6 screws.', '法兰是 {flange}，Basalt 用四颗 M6 螺钉直接装上'),
    'f_seven': ('The flange has seven M6 holes on a 50 mm circle. Four of them are the pattern Basalt uses.', '法兰是 50 mm 圆周上的 7 × M6，其中四个孔就是 Basalt 用的 4 × M6'),
    'f_more': ('The flange is {flange}. Four of these holes are the pattern Basalt uses.', '法兰是 {flange}，其中四个孔就是 Basalt 用的 4 × M6'),
    'f_plate': (f'The flange is {{flange}}, and Basalt uses {ISO}. The B601 plate bolts to the flange, and Basalt bolts to the plate.', f'法兰是 {{flange}}，Basalt 用 {ISO}。先把 B601 转接板装在法兰上，再把 Basalt 装在转接板上'),
    'f_other': (f'The flange is {{flange}}. Basalt uses {ISO}, and the holes do not line up.', f'法兰是 {{flange}}，Basalt 用 {ISO}，孔位对不上'),
    'f_text': (f'Basalt needs four M6 holes on a 50 mm circle ({ISO}).', f'Basalt 要装在 50 mm 圆周的四个 M6 孔上（{ISO}）'),
    'f_other_own': (f'The flange has another pattern. Basalt uses {ISO}, and the holes do not line up.', f'法兰是其他规格，Basalt 用 {ISO}，孔位对不上'),
    'f_unpublished': ('We found no public figure for the flange of the {model}. You can go on with the order, and we confirm it with you in our reply.', '没有查到 {model} 法兰的公开数据。可以继续下单，我们在回复里和你确认'),
    'f_screws': (f'The maker states: {{flange}}. Basalt needs four M6 holes on a 50 mm circle ({ISO}). You can go on with the order, and we confirm it with you in our reply.', f'厂商写明：{{flange}}。Basalt 要装在 50 mm 圆周的四个 M6 孔上（{ISO}）。可以继续下单，我们在回复里和你确认'),
    'f_ask_own': ('You did not enter the flange. You can go on with the order, and we confirm it with you in our reply.', '你没有填写法兰。可以继续下单，我们在回复里和你确认'),
    'f_heavy': (f'Basalt is made for the flange {ISO}. No arm above {{heavy}} kg in this library has it, and we found no public figure for this one. Please check the flange before you go on.', f'Basalt 用于 {ISO} 法兰。这个库里没有 {{heavy}} kg 以上的机械臂用这种法兰，这一款也没有查到公开数据。继续之前请先核对法兰'),
    'f_heavy_own': (f'Basalt is made for the flange {ISO}. No arm above {{heavy}} kg in this library has it, and you did not enter the flange of this one. Please check the flange before you go on.', f'Basalt 用于 {ISO} 法兰。这个库里没有 {{heavy}} kg 以上的机械臂用这种法兰，你也没有填写这一款的法兰。继续之前请先核对法兰'),
    'f_check': ('We found no public figure for the flange of the {model}. Please check it before you go on.', '没有查到 {model} 法兰的公开数据。继续之前请先核对'),
    'f_check_own': ('You did not enter the flange. Please check it before you go on.', '你没有填写法兰。继续之前请先核对'),
    'f_yours': ('Chosen by you', '你选的'),
    'f_tool_maker': ('Flange from the mounting documents of a tool manufacturer', '法兰数据来自一家工具厂家的安装资料'),
    # supply
    's_same': ('The wrist has 24 V, up to {a} A. Basalt passes up to 3 A to a tool.', '末端有 24 V，最大 {a} A。Basalt 给工具最大 3 A'),
    's_has': ('The wrist has 24 V, up to {a} A.', '末端有 24 V，最大 {a} A'),
    's_has_24': ('The arm has 24 V for tools.', '机械臂给工具提供 24 V'),
    's_less': ('The wrist has 24 V, up to {a} A. Basalt passes up to 3 A to a tool. A tool that draws more than {a} A needs a 24 V cable from outside the arm to the side port of Basalt. Do not connect the 24 V of the wrist at the same time.', '末端有 24 V，最大 {a} A，Basalt 给工具最大 3 A。电流超过 {a} A 的工具，要从机械臂外部接一根 24 V 电缆到 Basalt 的侧面接口，这时不要再接末端的 24 V'),
    's_less_noted': ('The wrist has 24 V. This page assumes {a} A, and Basalt passes up to 3 A to a tool. A tool that draws more than {a} A needs a 24 V cable from outside the arm to the side port of Basalt. Do not connect the 24 V of the wrist at the same time.', '末端有 24 V，这里按 {a} A 计算，Basalt 给工具最大 3 A。电流超过 {a} A 的工具，要从机械臂外部接一根 24 V 电缆到 Basalt 的侧面接口，这时不要再接末端的 24 V'),
    's_which': ('Our reply says which of your tools need it.', '你的工具里哪些需要，我们在回复里说明'),
    's_amps': ('The wrist has 24 V. We found no public figure for the current.', '末端有 24 V，没有查到电流的公开数据'),
    's_volts': ('The wrist has {v} V, and Basalt runs on 24 V. It needs a 24 V cable from outside the arm to the side port of Basalt. Do not connect the {v} V of the wrist to Basalt.', '末端是 {v} V，Basalt 用 24 V。要从机械臂外部接一根 24 V 电缆到 Basalt 的侧面接口，不要把末端的 {v} V 接到 Basalt'),
    's_none': ('The wrist has no supply. Basalt needs a 24 V cable from outside the arm to its side port.', '末端没有供电。要从机械臂外部接一根 24 V 电缆到 Basalt 的侧面接口'),
    's_wires': ('The wrist has no supply, {wires}. Our reply says whether they can feed Basalt with 24 V. If not, a 24 V cable from outside the arm goes to the side port of Basalt.', '末端没有供电，{wires}。能不能用它给 Basalt 供 24 V，我们在回复里告诉你。如果不能，就从机械臂外部接一根 24 V 电缆到 Basalt 的侧面接口'),
    's_wires_only': ('The wrist has no supply, {wires}.', '末端没有供电，{wires}'),
    'wires_first': ('but free wires run through the arm: wires that you may use yourself', '机械臂内有留给用户接线的导线（用户线）'),
    'wires': ('but free wires run through the arm', '机械臂内有用户线'),
    's_unpublished': ('We found no public figure for the supply at the wrist of the {model}.', '没有查到 {model} 末端供电的公开数据'),
    # bus
    'b_same': ('The wrist has {bus}. Basalt takes CAN or RS‑485.', '末端有 {bus}，Basalt 接 CAN 或 RS‑485'),
    'b_has': ('The wrist has {bus}.', '末端有 {bus}'),
    'b_takes': ('Basalt takes CAN or RS‑485.', 'Basalt 接 CAN 或 RS‑485'),
    'b_other': ('The wrist has {bus}, and Basalt takes CAN or RS‑485. It needs a CAN or RS‑485 line from outside the arm to the side port of Basalt.', '末端是 {bus}，Basalt 接 CAN 或 RS‑485。要从机械臂外部另接一路 CAN 或 RS‑485 到 Basalt 的侧面接口'),
    'b_dio': ('For tools the arm has digital I/O only, and Basalt takes CAN or RS‑485. It needs a CAN or RS‑485 line from outside the arm to the side port of Basalt.', '这款机械臂给工具的只有数字量 I/O，Basalt 接 CAN 或 RS‑485。要从机械臂外部另接一路 CAN 或 RS‑485 到 Basalt 的侧面接口'),
    'b_none': ('The wrist has no bus. Basalt needs a CAN or RS‑485 line from outside the arm to its side port.', '末端没有总线。要从机械臂外部另接一路 CAN 或 RS‑485 到 Basalt 的侧面接口'),
    'b_wires': ('The wrist has no CAN and no RS‑485, {wires}. Our reply says whether they can carry CAN or RS‑485. If not, a line from outside the arm goes to the side port of Basalt.', '末端没有 CAN 和 RS‑485，{wires}。能不能用它接 CAN 或 RS‑485，我们在回复里告诉你。如果不能，就从机械臂外部另接一路到 Basalt 的侧面接口'),
    'b_wires_only': ('The wrist has no CAN and no RS‑485, {wires}.', '末端没有 CAN 和 RS‑485，{wires}'),
    'b_unpublished': ('We found no public figure for the bus at the wrist of the {model}.', '没有查到 {model} 末端总线的公开数据'),
    'dio_only': ('Digital I/O only', '只有数字量 I/O'),
    # payload
    'p_known': ('This is the payload {maker} publishes. The page of each tool shows its mass beside this figure, where the mass is known.', '这是 {maker} 公布的负载。已经给出质量的工具，商品页会把工具质量和这个负载并排显示'),
    'p_own': ('This is the payload you entered. The page of each tool shows its mass beside this figure, where the mass is known.', '这是你填写的负载。已经给出质量的工具，商品页会把工具质量和这个负载并排显示'),
    'p_adds': ('Basalt and the workpiece add to the load.', 'Basalt 和工件的质量要另外加上'),
    'p_plate': ('The adapter plate, Basalt and the workpiece add to the load.', '转接板、Basalt 和工件的质量要另外加上'),
    'p_mass': ('Our reply gives the mass of Basalt.', 'Basalt 的质量在回复里给出'),
    'p_unpublished': ('We found no public figure for the payload of the {model}. Look it up in the manual of the arm and set it against the mass of the tools.', '没有查到 {model} 负载的公开数据。请在机械臂手册里查到它，再和工具的质量对照'),
    'p_blank': ('You did not enter the payload. With it, the page of each tool shows the mass of the tool beside the payload, where the mass is known.', '你没有填写负载。填上以后，已经给出质量的工具，商品页会把工具质量和负载并排显示'),
    'p_enter': ('Enter the payload', '填写负载'),
    # a row nobody has data for
    'row_own': ('An arm entered by hand does not carry this figure. We ask you in our reply.', '自己填写的机械臂没有这一项。我们在回复里问你'),
    'row_no': ('There is no figure for this arm here.', '这里没有这款机械臂的数据'),
    'row_lost': ('The data of this arm did not load. Reload the page, or go on: we confirm it with you in our reply.', '这款机械臂的数据没有加载出来。可以刷新页面，也可以继续，我们在回复里和你确认'),
}


HEAVY = 50          # kg. An arm above it whose flange we have not found is not called one for Basalt


def heavy(rows):
    """The payload above which no arm of the library has the flange Basalt takes: HEAVY, or 0 when an arm above it has (then the page must not say so)."""
    return 0 if any(r['basalt'] == 'yes' and (r['payload_kg'] or 0) > HEAVY for r in rows) else HEAVY


def drawer(name):
    """The number of the file that holds this arm. toolplace/base.js counts the same way."""
    n = 0
    for letter in name:
        n = (n * 31 + ord(letter)) % 4294967296
    return n % DRAWERS


# The figures of the arm start to load before the styles and the scripts have arrived: base.js then asks for the same address and gets what is
# already on its way. The rule for the number is drawer() once more; scripts/test-base.cjs compares the two
SOON = f'''
  <script>(function(){{var q=/[?&]arm=([^&#]*)/.exec(location.search),id=q&&q[1],n=0,i,l;if(q&&!/^[a-z0-9-]{{1,100}}$/.test(id))return;if(!id)try{{id=JSON.parse(localStorage.getItem("xl-order")).arm.id}}catch(e){{}}if(!id)return;for(i=0;i<id.length;i++)n=(n*31+id.charCodeAt(i))%4294967296;l=document.createElement("link");l.rel="preload";l.as="fetch";l.crossOrigin="anonymous";l.href="/toolplace/base/arms/"+n%{DRAWERS}+".json";document.head.appendChild(l)}})()</script>'''


def write_drawers(rows):
    folder = ROOT / 'toolplace' / 'base' / 'arms'
    folder.mkdir(parents=True, exist_ok=True)
    held = [{} for _ in range(DRAWERS)]
    for row in rows:
        short = {key: row[name] for key, name in KEYS.items() if row[name] is not None}
        for a, b in (('source_flange', 'source'), ('source_wrist', 'source')):          # the same document twice says nothing
            if short.get(a) == short.get(b):
                short.pop(a, None)
        if row['sold'] == 'ended':
            short['ended'] = 1
        if row['flange_from'] == 'tool-maker':
            short['tool_maker'] = 1
        for part in sorted(armdata.doubts(row)):          # bus_ask, supply_ask: a note limits this figure, so the page does not say "matches"
            short[f'{part}_ask'] = 1
        held[drawer(row['id'])][row['id']] = short
    for i, arms in enumerate(held):
        lines = ',\n'.join(f'{json.dumps(name)}:{json.dumps(arms[name], ensure_ascii=False, separators=(",", ":"))}' for name in sorted(arms))
        (folder / f'{i}.json').write_text('{' + lines + '}\n', encoding='utf-8', newline='\n')


def patterns(rows):
    """The hole patterns of the arms no base serves yet: [(circle, holes, thread, arms)], the most frequent first, and the number of all other arms."""
    no = [r for r in rows if r['basalt'] == 'no']
    seen = Counter((r['pcd_mm'], r['holes'], r['thread']) for r in no if r['pcd_mm'] and r['holes'] and re.fullmatch(r'M[\d.]+', r['thread'] or ''))
    top = [(*key, n) for key, n in sorted(seen.items(), key=lambda x: (-x[1], x[0][0]))[:11]]
    return top, len(no) - sum(n for *_, n in top)


def draw(pcd=0, holes=0, thread='', kind=''):
    """The place of a hole pattern. base.js draws it from the three figures; its text stands beside it. kind: other or unsure, without figures."""
    data = f' data-pcd="{pcd:g}" data-holes="{holes}" data-thread="{thread}"' if pcd else f' data-kind="{kind}"' if kind else ''
    return f'<svg class="bpat" viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-pattern{data}></svg>'


HONEY = '<div class="honey" aria-hidden="true"><label for="f-web">Leave this field empty</label><input id="f-web" type="text" name="_honey" tabindex="-1" autocomplete="off"></div>'


def notify_form(t):
    letter = reply(t, 'We have noted your email address. We write to you once, when a base for the {arm} (flange: {flange}) can be ordered.',
                   '我们已记下你的邮箱。适合 {arm}（法兰：{flange}）的底座可以订购时，我们会给你发一封邮件。')
    fields = hidden(t, 'base/', 'ToolPlace base notice', letter, sent='base/sent/')
    way_out = t(f'Sending opens FormSubmit, where you complete a verification step. If that page does not open, <button type="button" data-copy-form>copy the model of your arm</button> and email it to <a href="mailto:{MAIL}">{MAIL}</a>.',
                f'提交后会打开 FormSubmit 页面完成验证。打不开时，可以<button type="button" data-copy-form>复制机械臂型号</button>，发到 <a class="nw" href="mailto:{MAIL}">{MAIL}</a>')
    return f'''<form class="bnotify" id="notify" method="post" action="https://formsubmit.co/{MAIL}" data-notify-form>
              {fields}
              <input type="hidden" name="Robot arm" value="" data-say="{t('Robot arm', '机械臂')}" data-f-arm>
              <input type="hidden" name="Flange" value="" data-say="{t('Flange', '法兰')}" data-f-flange>
              {field(t, t('Email', '邮箱'), 'email', 'email', required=True, placeholder='you@example.com', attrs='autocomplete="email" inputmode="email" maxlength="254"').replace('aria-describedby="email-err"', 'aria-describedby="email-hint email-err"')}
              {HONEY}
              <div class="acts bnotify__go">{button(t.say('notify'), attrs='type="submit"', size='l')}{button(t.say('change_arm'), t.url('arms/'), 'line', 'l')}</div>
              <p class="note" id="email-hint">{t('When there is a base for this arm, we send one email to this address. The address is used for nothing else.', '有适合这款机械臂的底座时，我们给这个邮箱发一封邮件。邮箱只用于这一件事')}</p>
              <p class="form__status">{way_out}</p>
              <p class="note">{privacy(t)}</p>
            </form>'''


def base(t):
    rows = armdata.load()['arms']
    if not t.zh:
        write_drawers(rows)
    top, rest = patterns(rows)
    words = {key: value[1 if t.zh else 0] for key, value in SAID.items()}
    words['kinds'] = {key: value[1 if t.zh else 0] for key, value in armdata.KINDS.items()}
    words['buses'] = {key: value[1 if t.zh else 0] for key, value in armdata.BUSES.items()}
    words['buses']['other'] = t('another bus', '其他总线')
    words['heavy'] = heavy(rows)
    words['on_flange'] = t.say('basalt_is')
    words['on_plate'] = t.say('basalt_is').replace(t('hold it on the flange', '装在法兰上'), t('hold it on the adapter plate', '装在转接板上'))
    assert words['on_plate'] != words['on_flange'], 'basalt_is has other words now: the sentence for an arm with an adapter plate has to follow it'
    words['unpublished'] = t.say('unpublished')          # and never "the maker does not publish it": we have not found a figure, that is all we know
    words = json.dumps(words, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    label = lambda pcd, holes, thread: f'{pcd:g}&nbsp;mm · {holes}&nbsp;×&nbsp;{thread}'

    arm = f'''<section class="brow brow--arm" data-row="arm" hidden>
          <div class="bfig" data-arm-draw aria-hidden="true"></div>
          <div class="btext">
            <h2><small>{t('Your robot arm', '你的机械臂')}</small><span data-arm-name></span></h2>
            <p class="bits" data-arm-line></p>
            <p class="bsmall" data-arm-note hidden></p>
            <p class="bsmall" data-arm-source hidden></p>
          </div>
          <div class="bside"><a class="tlink bchange" href="{t.url('arms/')}">{t.say('change')}</a></div>
        </section>'''

    mail = f'<a class="tlink" href="mailto:{MAIL}">{MAIL}</a>'
    no_script = t(f'Ordering needs JavaScript. You can also email the model of your arm and the tools you want to {mail}.', f'下单需要启用 JavaScript。也可以把机械臂型号和需要的工具直接发到 {mail}')
    none = f'''<section class="brow brow--none" data-row="none">
          <div class="bfig" aria-hidden="true"></div>
          <div class="btext">
            <h2 data-none-text data-wait="{t('Loading the data of this arm.', '正在读取这款机械臂的数据')}" data-opening="{t('No arm is chosen yet. Opening the library of robot arms.', '还没有选机械臂，正在打开机械臂库')}" data-unknown="{t('The arm named in this link is not in the library. Choose it again.', '链接里的机械臂不在库里，请重新选择')}" data-lost="{t('The data of the arm did not load. Try again, or choose the arm in the library.', '机械臂的数据没有加载出来。可以重试，也可以在机械臂库里重新选择')}">{t('The order has no arm yet. Choose your arm first.', '还没有选机械臂。先选机械臂，再选底座')}</h2>
            <p>{t.say('why_arm')}</p>
            <noscript><p>{no_script}</p></noscript>
            <div class="acts">{button(t('Try again', '重试'), size='l', attrs='data-retry hidden')}{button(t.say('pick_arm'), t.url('arms/'), size='l')}</div>
          </div>
        </section>'''

    tiles = [('50-4', 50, 4, 'M6', label(50, 4, 'M6')), ('50-7', 50, 7, 'M6', label(50, 7, 'M6')), ('other', 0, 0, '', t('Other', '其他')), ('', 0, 0, '', t('Not sure', '不确定'))]
    know = t('If you know it, choose it here. If not, go on: we confirm it with you in our reply.', '知道就选一下，不知道也可以继续，我们在回复里和你确认')
    question = f'''<div class="bask" data-ask hidden>
              <h3 id="ask-h">{t('Do you know its flange?', '你知道它的法兰规格吗？')}</h3>
              <p class="bsmall" data-ask-go>{know}</p>
              <div class="bask__v" role="group" aria-labelledby="ask-h" data-pick="flange">{''.join(f'<button type="button" class="btile" data-value="{v}" aria-pressed="false">{draw(pcd, n, m) if pcd else draw(kind=v or "unsure")}<span>{text}</span></button>' for v, pcd, n, m, text in tiles)}</div>
            </div>'''
    plate = f'''<section class="brow brow--plate" data-row="plate" hidden>
          <div class="bfig" aria-hidden="true"><span class="lumi">{t(*SAY['plate_block'])}</span></div>
          <div class="btext">
            <h2><small>{t('Between the flange and Basalt', '装在法兰和 Basalt 之间')}</small><span>{t(*SAY['plate_name'])}</span>{status(t, 'soon')}</h2>
            <p>{t('This flange and Basalt have different hole patterns, so an adapter plate from Xilume goes between them.', '这款机械臂的法兰孔位和 Basalt 不同，所以要加一块熙联迈的转接板')}</p>
            <p class="bsmall">{t.say('soon_note')}</p>
          </div>
          <div class="bside bbuy" data-buybox hidden>
            <p class="bprice">{t.say('ask_price')}</p>
            <p class="bsmall">{t('One for each Basalt<span>. It is added to the order automatically.</span>', '每个 Basalt 配一块<span>，订单里会自动加上</span>')}</p>
          </div>
        </section>'''
    cells = ''.join(f'<div><dt>{name}</dt><dd data-sum="{key}"></dd></div>' for key, name in (('flange', t('Flange', '法兰')), ('supply', t('Supply', '供电')), ('bus', t('Bus', '总线')), ('payload', t('Payload', '负载'))))
    basalt = f'''<section class="brow brow--base" data-row="base">
          <div class="bfig bfig--base"><span class="bpic"><img src="/images/basalt/basalt-side-day-640.webp" width="640" height="580" alt="{t('The tool side of Basalt: ten spring contacts and three locking ramps', 'Basalt 的工具面：十个弹簧触点和三道锁紧斜面')}" decoding="async"><span>{t('Views', '外观')}</span></span></div>
          <div class="btext">
            <h2><small data-best>{t('The base on the arm', '机械臂上的底座')}</small><span>Basalt</span></h2>
            <p class="bfit" data-fit hidden></p>
            <p data-is>{t.say('basalt_is')}</p>
            <p class="bsmall bits bits--in"><span>Ø70 × 31.5&nbsp;mm</span> <span>{t('24&nbsp;V to the tool, up to 3&nbsp;A', '给工具 24&nbsp;V，最大 3&nbsp;A')}</span> <span>{t('10 spring contacts', '10&nbsp;个弹簧触点')}</span> <span><a class="tlink" href="{t.p}/products/basalt/">{t('Full specification of Basalt', 'Basalt 的完整规格')}</a></span></p>
            <p class="bsmall bonly">{t('Basalt is the only base today. <a class="tlink" href="#more-h">Bases for other flanges</a> are in development.', '现在只有 Basalt 一款底座，<a class="tlink" href="#more-h">其他规格的底座</a>在开发中')}</p>
            {question}
            <div class="bsum" data-summary hidden><dl>{cells}</dl><a class="tlink" href="#cmp-h">{t('Row by row', '逐项对照')}</a></div>
          </div>
          <div class="bside bbuy" data-buybox hidden>
            <p class="bprice">{price(t, {})}</p>
            <div class="bqty"><span>{t('Quantity', '数量')}</span>{stepper(t, 'Basalt', bind='base', quoted=False)}<small>{t('One for each arm', '每台机械臂一个')}</small></div>
            {button(t.say('pick_basalt_go'), attrs='data-choose', size='l', full=True)}
            <p class="bsmall">{t('Nothing is paid now. The order asks for one thing, your email address.', '现在不付款，下单时也只填一个邮箱')}</p>
          </div>
        </section>'''

    no = f'''<section class="brow brow--no" data-row="no" hidden>
          <div class="bfig" aria-hidden="true"><span class="bghost">{t.say('step2')}</span></div>
          <div class="btext">
            <h2 data-no-head></h2>
            <p data-no-text></p>
            <p class="bsmall" data-no-kept hidden></p>
            {'{ask}'}
            <div class="bpair">
              <figure>{draw()}<figcaption><strong data-pair-arm></strong><span data-pair-flange></span></figcaption></figure>
              <figure>{draw(50, 4, 'M6')}<figcaption><strong>Basalt</strong><span>{label(50, 4, 'M6')}</span></figcaption></figure>
            </div>
          </div>
          <div class="bside">
            {notify_form(t)}
          </div>
        </section>'''.replace('{ask}', question.replace('ask-h', 'ask-no-h').replace(know, t('This is what you chose. You can change it here.', '这是你选的规格，可以在这里改')))

    lumi = f'''<section class="brow brow--lumi" data-row="lumi">
          <div class="bfig" aria-hidden="true"><i></i><span class="lumi">Lumi</span></div>
          <div class="btext">
            <h2><small>{t('An addition for tools without electricity', '不用电的工具还要一个 Lumi')}</small><span>{t('Add a Lumi', '加一个 Lumi')}</span>{status(t, 'soon')}</h2>
            <p>{t('Tools that need no electricity, such as a spatula or a brush, are clamped in Lumi. Lumi is a small base that plugs into Basalt.', '锅铲、刷子这类不用电的工具要夹在 Lumi 上。Lumi 是插在 Basalt 上的小底座')}</p>
            <p class="bsmall">{t.say('soon_note')}</p>
          </div>
          <div class="bside bbuy" data-buybox hidden>
            <p class="bprice">{t.say('ask_price')}</p>
            <div class="bqty"><span>{t('Quantity', '数量')}</span>{stepper(t, 'Lumi', 0, low=0, bind='lumi', quoted=False)}</div>
            <p class="bsmall">{t('You can leave it at 0. When a tool without electricity goes into the cart, one Lumi is added with it.', '现在不选也可以。把不用电的工具加入购物车时，会自动加上 1 个')}</p>
          </div>
        </section>'''

    after = f'''<section class="brow brow--next" data-row="next" hidden>
          <div class="bfig" aria-hidden="true"><span class="bghost">{t.say('step3')}</span></div>
          <div class="btext"><p>{t('Next, the tools: electric tools go straight onto Basalt, tools without electricity are clamped in Lumi.', '下一步选工具：用电的工具直接装在 Basalt 上，不用电的工具夹在 Lumi 上')}</p></div>
        </section>'''

    line = lambda key, name, own: (f'<tr role="row"><th role="rowheader" scope="row">{name}</th><td role="cell" data-cell="{key}"></td><td role="cell" class="bcmp__own"><span class="bcmp__k">Basalt</span>{own}</td><td role="cell" data-result="{key}"></td></tr>')
    table = f'''<table class="bcmp" role="table" aria-labelledby="cmp-h">
            <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">{t('Item', '项目')}</th><th role="columnheader" scope="col" data-cmp-model></th><th role="columnheader" scope="col">Basalt</th><th role="columnheader" scope="col">{t('Result', '结果')}</th></tr></thead>
            <tbody role="rowgroup">{line('flange', t('Flange', '法兰'), f'<span class="nw">{ISO}</span>')}{line('supply', t('Supply', '供电'), t('24&nbsp;V DC, up to 3&nbsp;A to the tool', '24&nbsp;V 直流，给工具最大 3&nbsp;A'))}{line('bus', t('Bus', '总线'), t('CAN or RS‑485', 'CAN 或 RS‑485'))}{line('payload', t('Payload', '负载'), '—')}</tbody>
          </table>'''
    compare = pane(f'''<h2 id="cmp-h" data-cmp-head></h2>
          {table}
          <div class="bneed" data-need><h3>{t('Besides Basalt you need', '除了 Basalt，还需要')}</h3>
            <ul><li data-need-plate hidden>{t('The B601 plate, between the flange and Basalt. It is coming soon and cannot ship yet.', 'B601 转接板，装在法兰和 Basalt 之间。即将推出，现在还不能发货')}</li><li data-need-cable hidden>{t('The cable named above. Our reply says how it is connected.', '上面写明的电缆。接线方式写在我们的回复里')}</li><li data-need-some hidden>{t('For some tools: a 24&nbsp;V cable. Our reply says which of your tools need it.', '部分工具：一根 24&nbsp;V 电缆。你的工具里哪些需要，我们在回复里说明')}</li><li>{t('A program on the robot controller or a PC. It reads the description stored in the tool and sends commands in ToolIF, an open protocol. Our reply explains this part for your arm.', '机器人控制器或电脑上的一个程序。它读取存在工具里的描述，再用开放协议 ToolIF 发指令。你的机械臂这一步怎么做，我们在回复里说明')}{t(' ', '。')}<a class="tlink nw" href="{t.p}/toolif/">{t('How ToolIF works', 'ToolIF 怎样工作')}</a></li></ul></div>
          {note(t.say('diagram'))}
          {note(t.say('supports'), 'bmeans')}''', 'bpane', 'section', 'data-compare hidden aria-labelledby="cmp-h"')

    entry = lambda svg, name, n: f'<li>{svg}<strong>{name}</strong><span>{t(f"{n:,} robot arms" if n != 1 else "1 robot arm", f"{n:,} 款机械臂")}</span></li>'
    others = pane(f'''<h2 id="more-h">{t('Bases for other flanges', '其他规格的底座')}{mark('none', t.say('dev'))}</h2>
          <p class="bmore__p">{t('The library holds arms with these flanges, and there is no base for them yet:', '机械臂库里的这些法兰目前还没有对应的底座：')}</p>
          <ul class="bflanges">{''.join(entry(draw(pcd, n, m), label(pcd, n, m), arms_) for pcd, n, m, arms_ in top)}{entry(draw(kind='other'), t('Other flanges and shafts', '其他法兰和轴端'), rest)}</ul>''', 'bpane', 'section', 'aria-labelledby="more-h" data-others')

    body = wrap(f'''<div data-base>
      {head(t, t('Choose the base', '选底座'))}
      <p class="bwaits" data-waits hidden></p>
      {pane(chr(10).join((none, arm, plate, basalt, no, lumi, after)), 'bstack')}
      {compare}
      {others}
      <script type="application/json" id="base-words">{words}</script>
      </div>''', 'basepage')
    page(t, 'base/', t('Choose the base: Basalt compared with your arm', '选底座：Basalt 与你的机械臂逐项对照'),
         t('Basalt is the tool base that bolts to the flange of a robot arm. This page compares it with your arm row by row: flange, supply, bus and payload.',
           'Basalt 是装在机械臂法兰上的工具底座。选好机械臂后，这里逐项对照法兰、供电、总线和负载，写明还需要什么'),
         body, step=2, first=SOON, styles=('base',), scripts=('/toolplace/forms.js', '/toolplace/base.js'), trail=[(t('Choose the base', '选底座'), SITE + t.url('base/'))])
    base_sent(t)


def base_sent(t):
    """Says what follows. It never says that an email has arrived, and it says "sent" only when this browser has just sent the form."""
    title = t('Email address sent', '邮箱已提交')
    sent_page(t, 'base/sent/', 'base', title,
              lead=t(f'If you completed the verification step, your address is on its way to {MAIL}. We write to you once, when there is a base for your arm.',
                     f'完成验证后，你的邮箱会发到 {MAIL}。有适合你这款机械臂的底座时，我们给你发一封邮件'),
              direct=t('This is the page shown after an email address for a base notice is sent.', '这是提交邮箱、等待底座通知之后看到的页面'),
              direct_head=t('After you send your email address', '提交邮箱之后'),
              steps=[], kept='',
              rows=[(t('Confirmation email', '确认邮件'), t('It may be in the spam folder. If you know the hole pattern of your flange, reply to it with the figures.', '可能在垃圾邮件里。如果你知道法兰的孔位，可以直接回复那封邮件告诉我们')),
                    (t('Your order', '你的订单'), t('The tools in your cart are kept. Order them after you change the arm, or once there is a base.', '购物车里的工具会保留，换一款机械臂或等到有底座时再下单'))],
              actions=button(t.say('back_shop'), t.url(), size='l') + button(t.say('change_arm'), t.url('arms/'), 'line', 'l'),
              direct_actions=button(t.say('pick_base'), t.url('base/'), size='l') + button(t.say('back_shop'), t.url(), 'line', 'l'),
              trail=(t('Choose the base', '选底座'), SITE + t.url('base/')))
