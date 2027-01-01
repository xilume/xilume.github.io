"""/toolplace/order/sent/: where the form service returns after "Place order". noindex.

The page has two states. The one in the markup is for whoever opens the address directly: nothing was sent, nothing changes. Only when this
browser has just sent the form (the mark xl-sent, set by toolplace/forms.js) does toolplace/order.js show the other one and empty the tools
of the cart. Neither says that an email has arrived. sent_page() writes the page of the base notice as well (base.py)."""
from .core import MAIL, SITE, button, page, pane, spec, wrap


def sent_page(t, path, form, title, lead, direct, direct_head, steps, kept, rows, actions, direct_actions, trail):
    """form: the name forms.js writes into the mark, the folder of the form's page. steps: what comes next, the first one is done."""
    way = f'<ol class="osteps">{"".join(f"<li{" class=\"is-done\"" if i == 0 else ""}>{x}</li>" for i, x in enumerate(steps))}</ol>' if steps else ''
    write_us = t(f'If there is no reply after one working day, write to <a href="mailto:{MAIL}">{MAIL}</a>.', f'一个工作日后还没有收到回复，请写信到 <a class="nw" href="mailto:{MAIL}">{MAIL}</a>')
    if form == 'order':
        rows = [*rows, (t('No reply', '没收到回复'), write_us)]
    body = wrap(f'''<div class="osent" data-sent="{form}">
        <header class="phead"><h1 class="h1" data-sent-title="{title}">{direct_head}</h1>
          <p class="phead__lead" data-direct>{direct}</p>
          <p class="phead__lead" data-back hidden>{lead}</p></header>
        <div class="acts" data-direct>{direct_actions}</div>
        <div data-back hidden>
          {pane(way + spec(rows) + (f'<p class="tnote">{kept}</p>' if kept else ''), 'osent__pane')}
          <div class="acts">{actions}</div>
        </div>
      </div>''')
    page(t, path, title, '', body, styles=('order',), scripts=('/toolplace/order.js',), trail=[trail, (title, SITE + t.url(path))], robots='noindex, follow')


def order_sent(t):
    sent_page(t, 'order/sent/', 'order', t('Order sent', '订单已提交'),
              lead=t(f'Your order goes to {MAIL}, and you get a confirmation email. Within one working day you get our reply. It goes through your order item by item and gives the price and the lead time of what we can quote today.',
                     f'订单会发到 {MAIL}，你会收到一封确认邮件。一个工作日内再收到我们的逐项回复，能报价的写明价格和交期'),
              direct=t('Your cart has not changed. When you get the confirmation email, your order has gone out, and our reply follows within one working day.', '购物车没有变。收到确认邮件，就说明订单已经发出，一个工作日内再收到我们的回复'),
              direct_head=t('After you place an order', '提交订单之后'),
              steps=[t('Sent', '已提交'), t('A reply within one working day', '一个工作日内收到回复'), t('You pay only after you accept the quote', '接受报价之后才付款')],
              kept=t('The tools were taken out of your cart. Arm and base are kept, so next time you start with the tools.', '购物车里的工具已清空。机械臂和底座还留着，下次可以直接选工具'),
              rows=[(t('Confirmation email', '确认邮件'), t('It may be in the spam folder. To change the order or add details, reply to it.', '可能在垃圾邮件里。要修改订单或补充资料，直接回复那封邮件'))],
              actions=button(t.say('back_shop'), t.url(), size='l') + button(t('Read the Manual', '看使用手册'), t.url('manual/'), 'line', 'l'),
              direct_actions=button(t.say('to_order'), t.url('order/'), size='l') + button(t.say('back_shop'), t.url(), 'line', 'l'),
              trail=(t.say('your_order'), SITE + t.url('order/')))
