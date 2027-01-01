"""/toolplace/order/: step 4. The order as the cart shows it, wide, with quantities that can still be changed, and beside it one field: the
email address. The form opens an email with the order in it (docs/WEBSITE_CONTACT.md); toolplace/order.js writes the order into three hidden
fields as readable text and shows the form only when arm and base are chosen. What is missing is said by the cart, with one button."""
import json

from .core import MAIL, SAY, SITE, TOOLS, button, card, cards, cart, cols, field, head, page, pane, wrap
from .forms import STEP_LEFT, opens, privacy, way_out


def no_script(t):
    """How to order without the script: on this page and in the buying box of a tool."""
    mail = f'<a class="tlink" href="mailto:{MAIL}">{MAIL}</a>'
    return t(f'Ordering needs JavaScript. You can also email the model of your arm and the tools you want to {mail}.', f'下单需要启用 JavaScript。也可以把机械臂型号和需要的工具直接发到 {mail}')


def order(t):
    use = t(f'Your address is used only to reply to this order. {privacy(t)}',
                f'邮箱只用于回复这份订单{privacy(t)}')
    words = {'tools': {tool['slug']: [tool['no'], tool['level'], tool['status'], tool['name']['en'], tool['name']['zh']] for tool in TOOLS},          # what the shop says today
             'by_hand': t('Entered by hand: ', '自己填写：'), 'item': t('{name} × {n} ({more})', '{name} × {n}（{more}）'), 'comma': t(', ', '，'),
             'none': t('No tools', '没有工具'), 'head': t('ToolPlace order', 'ToolPlace 订单'), 'ask': t('Please reply with price and lead time.', '请回复价格和交期'), 'colon': t(': ', '：'),
             'pieces': t('{n}', '{n} 把'), 'soon': t.say('soon'), 'planned': t.say('planned'), 'available': t.say('available'),
             'gone': t(*SAY['gone']), 'gone_all': t(*SAY['gone_all']),
             'bar': t('{n} tools', '{n} 把工具'), 'bar_1': t('1 tool', '1 把工具'), 'bar_sum': t('Price on request', '合计 询价'), 'to_mail': t('Enter your email', '填写邮箱')}
    words = json.dumps(words, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    form = f'''<form class="pane oform" {opens(t('ToolPlace order', 'ToolPlace 订单'))} data-order-form hidden>
            <input type="hidden" name="Robot arm" value="" data-say="{t.say('step1')}" data-o-arm>
            <input type="hidden" name="Base" value="" data-say="{t.say('step2')}" data-o-base>
            <input type="hidden" name="Tools" value="" data-say="{t.say('step3')}" data-o-tools>
            <h2>{t.say('step4')}</h2>
            <dl class="osum"><div><dt>{t.say('step2')}</dt><dd data-sum-base></dd></div><div><dt>{t.say('step3')}</dt><dd data-sum-tools></dd></div><div><dt>{t.say('total')}</dt><dd><strong>{t.say('ask_price')}</strong></dd></div></dl>
            {field(t, t('Email', '邮箱'), 'email', 'email', required=True, placeholder='you@example.com', attrs='autocomplete="email" inputmode="email" enterkeyhint="send" maxlength="254"')}
            {button(t.say('place'), kind='buy', size='xl', attrs='type="submit"', full=True)}
            {STEP_LEFT}
            <p class="oform__pay">{t.say('no_pay')}</p>
            {way_out(t, ('your order', '订单已经写在里面'), ('copy the order', '复制订单'), 'it')}
            <p class="note">{use}</p>
          </form>'''
    without = pane(f'<p>{no_script(t)}</p>', 'oform')
    # nothing chosen yet: five tools of the shop and the way to all of them. Hidden from the first paint on as soon as the order holds something
    look = f'''<section class="omore" aria-labelledby="more-h">
        <div class="omore__h"><h2 id="more-h">{t('Tools in the shop', '商城里的工具')}</h2><a class="tlink" href="{t.url()}">{t('All tools', '全部工具')}</a></div>
        {cards([card(t, tool, anchor=False) for tool in TOOLS[:5]], 'cards--row')}
      </section>'''
    body = wrap(f'''{head(t, t.say('your_order'))}
      <p class="ogone" role="status" data-gone hidden></p>
      {cols(cart(t, 'order', label=t.say('your_order')), form + f'<noscript>{without}</noscript>')}
      {look}
      <script type="application/json" id="order-words">{words}</script>''', 'orderpage')
    page(t, 'order/', t.say('your_order'),
         t('Check the arm, the base and the tools, then place the order with your email address. Nothing is paid now. You get a reply within one working day.',
           '确认机械臂、底座和工具，留下邮箱提交订单。现在不付款，一个工作日内收到回复'),
         body, step=4, styles=('order',), scripts=('/toolplace/forms.js', '/toolplace/order.js'), trail=[(t.say('your_order'), SITE + t.url('order/'))])
