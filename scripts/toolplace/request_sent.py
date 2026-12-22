"""/toolplace/request/sent/: where the verification step returns after "Send request".
It says what was sent and what follows. It claims nothing about delivery, so it also reads correctly when it is opened directly.
toolplace/request.js empties the request list here; the arm stays, so a second request does not start from nothing."""
from .core import SITE, page, top


def request_sent(t):
    done = [t('Sent', '已发出'), t('We reply within one working day', '一个工作日内回复'), t('You get a quote', '收到报价'), t('You pay after you agree', '同意后再付款')]
    body = top(t, t('Request sent', '需求已发出'), t('A confirmation goes to your email. We reply within one working day.', '确认邮件会发到你的邮箱，我们在一个工作日内回复')) + f'''

    <div class="sheet">
      <section class="band band--tight" aria-label="{t('What happens next', '接下来会发生什么')}">
        <div class="wrap reqsent" data-request-sent>
          <div class="statusline"><ol>{''.join(f'<li{' class="is-done"' if i == 0 else ''}>{x}</li>' for i, x in enumerate(done))}</ol></div>
          <p class="reqsent__line">{t('No reply after one working day? Write to <a href="mailto:contact@xilume.co">contact@xilume.co</a>.', '一个工作日后还没收到回复，请写信到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>')}</p>
          <p class="reqsent__line" data-sent-arm hidden>{t('Your arm stays on this device, so the next request starts with it.', '你的机械臂数据还留在这台设备上，下次提交时不用再填')}</p>
          <div class="actions"><a class="btn btn--ink" href="{t.url()}#tools">{t('Back to the tools', '回到工具')}</a><a class="btn btn--line" href="{t.url('manual/')}">{t('Read the Manual', '看使用手册')}</a></div>
        </div>
      </section>
    </div>'''
    page(t, 'request/sent/', t('Request sent | ToolPlace', '需求已发出 | ToolPlace'), '', body, 'request', ('/toolplace/request.js',), ('request',),
         trail=[(t.say('request'), SITE + t.url('request/')), (t('Request sent', '需求已发出'), SITE + t.url('request/sent/'))], robots='noindex, follow')
