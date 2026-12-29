"""/toolplace/order/: step 4. The order as the cart shows it, wide, with quantities that can still be changed, and beside it one field: the
email address. The form is a plain POST to the form service (docs/WEBSITE_CONTACT.md); toolplace/order.js writes the order into three hidden
fields as readable text and shows the form only when arm and base are chosen. What is missing is said by the cart, with one button."""
import json

from .core import MAIL, SITE, TOOLS, button, cart, cols, field, head, page, pane, wrap
from .forms import hidden, reply


def order(t):
    letter = reply(t, 'We have received your order from ToolPlace. Nothing is charged now.\nWithin one working day we reply with the price and the lead time of each item, and say which items cannot be ordered yet.\nTo change the order or to add details about your arm, reply to this email.',
                   '我们已收到你在 ToolPlace 提交的订单，现在不需要付款。\n一个工作日内，我们会回复每一项的价格和交期，并说明哪些暂时还不能订。\n要修改订单或补充机械臂的资料，直接回复本邮件即可。')
    way_out = t(f'Sending opens FormSubmit, where you complete a verification step. If that page does not open, <button type="button" data-copy-form>copy the order</button> and email it to <a href="mailto:{MAIL}">{MAIL}</a>.',
                f'提交后会打开 FormSubmit 页面完成验证。打不开时，可以<button type="button" data-copy-form>复制订单</button>，发到 <a class="nw" href="mailto:{MAIL}">{MAIL}</a>')
    privacy = t(f'Your address is used only to reply to this order. <a href="{t.url("policy/")}#data">What happens to your data</a> · <a href="https://formsubmit.co/privacy.pdf">FormSubmit’s privacy policy</a>',
                f'邮箱只用于回复这份订单。<a href="{t.url("policy/")}#data">你的数据怎么处理</a> · <a href="https://formsubmit.co/privacy.pdf">FormSubmit 隐私政策</a>')
    words = {'numbers': {tool['slug']: tool['no'] for tool in TOOLS}, 'by_hand': t('Entered by hand: ', '自己填写：'), 'item': t('{name} × {n} ({more})', '{name} × {n}（{more}）'), 'comma': t(', ', '，'),
             'none': t('No tools', '没有工具'), 'head': t('ToolPlace order', 'ToolPlace 订单'), 'ask': t('Please reply with price and lead time.', '请回复价格和交期'), 'colon': t(': ', '：'),
             'pieces': t('{n}', '{n} 件'), 'soon': t.say('soon'), 'planned': t.say('planned'), 'available': t.say('available'), 'copied': t.say('order_copied')}
    words = json.dumps(words, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    form = f'''<form class="pane oform" method="post" action="https://formsubmit.co/{MAIL}" data-order-form hidden>
            {hidden(t, 'order/', 'ToolPlace order', letter, sent='order/sent/')}
            <input type="hidden" name="Robot arm" value="" data-say="{t.say('step1')}" data-o-arm>
            <input type="hidden" name="Base" value="" data-say="{t.say('step2')}" data-o-base>
            <input type="hidden" name="Tools" value="" data-say="{t.say('step3')}" data-o-tools>
            <h2>{t.say('step4')}</h2>
            <dl class="osum"><div><dt>{t.say('step2')}</dt><dd data-sum-base></dd></div><div><dt>{t.say('step3')}</dt><dd data-sum-tools></dd></div><div><dt>{t.say('total')}</dt><dd><strong>{t.say('ask_price')}</strong></dd></div></dl>
            {field(t, t('Email', '邮箱'), 'email', 'email', required=True, placeholder='you@example.com', attrs='autocomplete="email" inputmode="email" enterkeyhint="send" maxlength="254"')}
            <div class="honey" aria-hidden="true"><label for="f-web">Leave this field empty</label><input id="f-web" type="text" name="_honey" tabindex="-1" autocomplete="off"></div>
            {button(t.say('place'), kind='buy', size='xl', attrs='type="submit"', full=True)}
            <p class="oform__pay">{t('Nothing is paid now. Within one working day we send the price and the lead time to this address. You pay only after you accept the quote.', '现在不付款。一个工作日内，我们把价格和交期发到这个邮箱，接受报价之后才付款')}</p>
            <p class="form__status">{way_out}</p>
            <p class="note">{privacy}</p>
          </form>'''
    without = pane(f'<p>{t(f"Ordering needs JavaScript. You can also email the model of your arm and the tools you want to <a class=&quot;tlink&quot; href=&quot;mailto:{MAIL}&quot;>{MAIL}</a>.", f"下单需要启用 JavaScript。也可以把机械臂型号和要的工具直接发到 <a class=&quot;tlink&quot; href=&quot;mailto:{MAIL}&quot;>{MAIL}</a>").replace("&quot;", chr(34))}</p>', 'oform')
    body = wrap(f'''{head(t, t.say('your_order'))}
      {cols(cart(t, 'order', label=t.say('your_order')), form + f'<noscript>{without}</noscript>')}
      <script type="application/json" id="order-words">{words}</script>''', 'orderpage')
    page(t, 'order/', t.say('your_order'),
         t('Check the arm, the base and the tools, then place the order with your email address. Nothing is paid now. Price and lead time come within one working day.',
           '确认机械臂、底座和工具，留下邮箱提交订单。现在不付款，一个工作日内我们把价格和交期发到你的邮箱'),
         body, step=4, styles=('order',), scripts=('/toolplace/forms.js', '/toolplace/order.js'), trail=[(t.say('your_order'), SITE + t.url('order/'))])
