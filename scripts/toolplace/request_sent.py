"""/toolplace/request/sent/: where the verification step returns after "Send request".
It says what follows. It claims nothing about delivery, so it also reads correctly when it is opened directly.
toolplace/request.js empties the request list here, and only when this browser has just sent a request (the mark "xl-sent" that
toolplace/forms.js sets); the arm stays, so a second request does not start from nothing."""
from .core import SITE, page, top


def request_sent(t):
    done = [t('Sent', '已发送'), t('We reply within one working day', '一个工作日内回复'), t('You get a quote', '收到报价'), t('You pay after you accept it', '接受报价后付款')]
    rows = [
        (t('Automatic reply', '自动回复'), t('It may be in the spam folder. To add a drawing, reply to it.', '可能在垃圾邮件里。要补充图纸，直接回复那封邮件即可'), ''),
        (t('No reply', '没有收到回复'), t('No reply after one working day? Write to <a href="mailto:contact@xilume.co">contact@xilume.co</a>.', '一个工作日后还没收到回复，请写信到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>'), ''),
        # shown by toolplace/request.js when an arm is kept in this browser
        (t('Your arm', '你的机械臂'), f'<span data-sent-arm-line></span> <a class="line-link" href="{t.url("arms/")}">{t("Change", "修改")}</a><small>{t("Kept in this browser, so the next request starts with it.", "保存在这个浏览器里，下次提交时不用再填")}</small>', ' data-sent-arm hidden')]
    body = top(t, t('Request sent', '需求已发送'), t('If you completed the verification step, your request is on its way to contact@xilume.co and you get an automatic reply. We answer within one working day.', '完成验证后，需求会发到 contact@xilume.co，你会收到一封自动回复。我们在一个工作日内答复')).replace('class="ptop"', 'class="ptop reqtop"') + f'''

    <div class="sheet">
      <section class="band band--tight" aria-label="{t('What happens next', '提交之后')}">
        <div class="wrap reqsent" data-request-sent>
          <div class="statusline"><ol>{''.join(f'<li{' class="is-done"' if i == 0 else ''}>{x}</li>' for i, x in enumerate(done))}</ol></div>
          <dl class="kv">{''.join(f'<div{extra}><dt>{a}</dt><dd>{b}</dd></div>' for a, b, extra in rows)}</dl>
          <div class="actions"><a class="btn btn--ink" href="{t.url()}#tools">{t('Back to the tools', '回到工具')}</a><a class="btn btn--line" href="{t.url('manual/')}">{t('Read the Manual', '看使用手册')}</a></div>
        </div>
      </section>
    </div>'''
    page(t, 'request/sent/', t('Request sent | ToolPlace', '需求已发送 | ToolPlace'), '', body, 'request', ('/toolplace/request.js',), ('request',),
         trail=[(t.say('request'), SITE + t.url('request/')), (t('Request sent', '需求已发送'), SITE + t.url('request/sent/'))], robots='noindex, follow')
