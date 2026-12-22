"""/toolplace/request/sent/: where the verification step returns after "Send request".
It says what was sent and what follows. It claims nothing about delivery, so it also reads correctly when it is opened directly.
toolplace/request.js empties the request list here; the arm stays, so a second request does not start from nothing."""
from .core import SITE, page, top


def request_sent(t):
    done = [t('Sent', '已发出'), t('We reply within one working day', '一个工作日内回复'), t('You get a quote', '收到报价'), t('You pay after you agree', '同意后再付款')]
    rows = [
        (t('Confirmation', '确认邮件'), t('The confirmation is sent by FormSubmit. Look in the spam folder if it is missing; to add a drawing, reply to it.', '确认邮件由 FormSubmit 发出，没看到时请查看垃圾邮件。要补充图纸，直接回复那封邮件即可'), ''),
        (t('No reply', '没有收到回复'), t('After one working day without a reply, write to <a href="mailto:contact@xilume.co">contact@xilume.co</a>.', '一个工作日后还没收到回复，请写信到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>'), ''),
        # shown by toolplace/request.js when an arm is kept in this browser
        (t('Your arm', '你的机械臂'), f'<span data-sent-arm-line></span> <a class="line-link" href="{t.url("arms/")}">{t("Change", "修改")}</a><small>{t("Kept in this browser, so the next request starts with it.", "保存在这个浏览器里，下次提交时不用再填")}</small>', ' data-sent-arm hidden')]
    body = top(t, t('Request sent', '需求已发出'), t('A confirmation goes to your email. We reply within one working day.', '确认邮件会发到你的邮箱，我们在一个工作日内回复')) + f'''

    <div class="sheet">
      <section class="band band--tight" aria-label="{t('What happens next', '提交之后')}">
        <div class="wrap reqsent" data-request-sent>
          <div class="statusline"><ol>{''.join(f'<li{' class="is-done"' if i == 0 else ''}>{x}</li>' for i, x in enumerate(done))}</ol></div>
          <dl class="kv">{''.join(f'<div{extra}><dt>{a}</dt><dd>{b}</dd></div>' for a, b, extra in rows)}</dl>
          <div class="actions"><a class="btn btn--ink" href="{t.url()}#tools">{t('Back to the tools', '回到工具')}</a><a class="btn btn--line" href="{t.url('manual/')}">{t('Read the Manual', '看使用手册')}</a></div>
        </div>
      </section>
    </div>'''
    page(t, 'request/sent/', t('Request sent | ToolPlace', '需求已发出 | ToolPlace'), '', body, 'request', ('/toolplace/request.js',), ('request',),
         trail=[(t.say('request'), SITE + t.url('request/')), (t('Request sent', '需求已发出'), SITE + t.url('request/sent/'))], robots='noindex, follow')
