"""/toolplace/publish/sent/: where the verification step returns after "Send design".
It says what was sent and what follows. It claims nothing about delivery, so it also reads correctly when it is opened directly."""
from .core import SITE, page, top


def publish_sent(t):
    done = [t('Sent', '已发出'), t('We check the link', '我们核对链接'), t('We write the description with you', '我们和你一起写描述'), t('Your tool is listed', '工具上架')]
    body = top(t, t('Design sent', '设计已发出'), t('A confirmation goes to your email. We open your link and reply within one working day.', '确认邮件会发到你的邮箱。我们会打开你的链接，并在一个工作日内回复')) + f'''

    <div class="sheet">
      <section class="band band--tight" aria-label="{t('What happens next', '接下来会发生什么')}">
        <div class="wrap pubsent">
          <div class="statusline"><ol>{''.join(f'<li{' class="is-done"' if i == 0 else ''}>{x}</li>' for i, x in enumerate(done))}</ol></div>
          <p class="pubsent__line">{t('No reply after one working day? Write to <a href="mailto:contact@xilume.co">contact@xilume.co</a>.', '一个工作日后还没收到回复，请写信到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>')}</p>
          <div class="actions"><a class="btn btn--ink" href="{t.url('briefs/')}">{t('See the open briefs', '看公开征集')}</a><a class="btn btn--line" href="{t.url('manual/')}#stack">{t("Read the maker's part of the Manual", '看手册里做工具的部分')}</a></div>
        </div>
      </section>
    </div>'''
    page(t, 'publish/sent/', t('Design sent | ToolPlace', '设计已发出 | ToolPlace'), '', body, 'publish', ('/toolplace/toolplace.js',), ('publish',),
         trail=[(t.say('publish'), SITE + t.url('publish/')), (t('Design sent', '设计已发出'), SITE + t.url('publish/sent/'))], robots='noindex, follow')
