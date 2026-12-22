"""/toolplace/publish/sent/: where the verification step returns after "Send design".
It says what was sent and what follows. It claims nothing about delivery, so it also reads correctly when it is opened directly."""
from .core import SITE, img, kv, page


def publish_sent(t):
    done = [t('Sent', '已发送'), t('We check the link', '我们核对链接'), t('We write the description with you', '我们和你一起写描述'), t('Your tool is listed', '工具上架')]
    line = ''.join(f'<li{" class=\"is-done\" aria-current=\"step\"" if i == 0 else ""}>{x}{"<span class=\"visually-hidden\">" + t(", done", "，已完成") + "</span>" if i == 0 else ""}</li>' for i, x in enumerate(done))
    manual = t.url('manual/') + '#stack'
    ready = kv([(t('The built tool', '做好的工具'), t('Weigh it and find its balance point. We ask for both.', '称一下质量，找出平衡点，这两项我们都会问')),
                (t('Your files', '你的文件'), t('Keep the files or the link at hand for our questions.', '把文件或链接放在手边，方便回答我们的问题')),
                (t('The mount', '安装接口'), t(f'What a tool needs to sit on Basalt is in <a href="{manual}">the Manual</a>.', f'工具装上 Basalt 需要什么，写在<a href="{manual}">使用手册</a>里')),
                (t('No reply', '没有收到回复'), t('After one working day without a reply, write to <a href="mailto:contact@xilume.co">contact@xilume.co</a>.', '一个工作日后还没收到回复，请写信到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>'))])
    body = f'''
    <section class="ptop pubsent-top" aria-labelledby="top-title">
      <div class="wrap">
        <div>
          <h1 id="top-title" class="t-display">{t('Design sent', '设计已发送')}</h1>
          <p>{t('If you completed the verification step, your design is on its way to contact@xilume.co and you get an automatic reply. We answer within one working day.', '完成验证后，设计会发到 contact@xilume.co，你会收到一封自动回复。我们在一个工作日内答复')}</p>
        </div>
        <div class="pubsent-top__art" aria-hidden="true">{img('module-night', 282, 83, '', ' class="is-module"')}{img('basalt-night', 282, 131, '', ' class="is-base"')}{img('wrist-night', 282, 259, '', ' class="is-wrist"')}</div>
      </div>
    </section>

    <div class="sheet">
      <section class="band band--tight" aria-labelledby="next-title">
        <div class="wrap pubsent">
          <div class="statusline"><ol>{line}</ol></div>
          <div class="pubsent__ready">
            <h2 id="next-title" class="t-h2">{t('Have this ready for our reply', '回复到来之前，可以先准备')}</h2>
            {ready}
          </div>
          <div class="actions"><a class="btn btn--ink" href="{manual}">{t("Read the maker's part of the Manual", '看手册里做工具的部分')}</a><a class="btn btn--line" href="{t.url()}#tools">{t('See the tools on ToolPlace', '看 ToolPlace 上的工具')}</a></div>
        </div>
      </section>
    </div>'''
    page(t, 'publish/sent/', t('Design sent | ToolPlace', '设计已发送 | ToolPlace'), '', body, 'publish', ('/toolplace/toolplace.js', '/toolplace/publish.js'), ('publish',),
         trail=[(t.say('publish'), SITE + t.url('publish/')), (t('Design sent', '设计已发送'), SITE + t.url('publish/sent/'))], robots='noindex, follow')