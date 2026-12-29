"""/toolplace/publish/sent/: where the verification step returns after "Send the tool details" and "Send your design".
It says what was sent and what follows. It claims nothing about delivery, so it also reads correctly when it is opened directly.
Both forms end here. Before it leaves, a form notes its name for this tab (toolplace/scan-page.js, files.js), and the page then shows only what belongs to
that form. Without the note, for example without storage or when the page is opened directly, both next steps stand under their own names.
scan-link: the form went without a model and with a link to the video, so nothing has to follow."""
from .core import MAIL, SITE, button, crumbs, head, page, pane, wrap


def publish_sent(t):
    steps = [t('Sent', '已发送'), t('We check and reply', '我们核对并回复'), t('You confirm the product page', '你确认商品页'), t('The tool is listed', '工具上架')]
    line = ''.join(f'<li{" aria-current=\"step\"" if i == 0 else ""}>{x}</li>' for i, x in enumerate(steps))
    mail = f'<a href="mailto:{MAIL}">{MAIL}</a>'
    parts = [
        ('scan', t('One step is left', '还差一步'), t('A tool without electricity', '不用电的工具'),
         t('Reply to the confirmation email with the saved model file (GLB), your own 3D file or a link to the video.', '请直接回复确认邮件，附上保存的模型文件（GLB）、你自己的 3D 文件，或者视频的链接')),
        ('scan-link', t('No file is needed', '不用再发文件'), t('A tool without electricity', '不用电的工具'),
         t('You gave the link to your video in the form. We make the model from it.', '你已经在表单里给了视频的链接，由我们来生成模型')),
        ('files', t('Have this ready for our reply', '收到回复前，可以先准备'), t('An electric tool', '用电的工具'),
         t('Keep the files or the link at hand. Weigh the built tool and find its balance point. We ask for both. You can also reply to the confirmation email and attach the 3D file.', '把文件或链接放在手边。做好的工具请称一下质量，找出平衡点，这两项我们都会问。也可以直接回复确认邮件，附上 3D 文件')),
        ('', t('No reply', '没有收到回复'), '', t(f'If there is no reply after one working day, write to {mail}.', f'一个工作日后还没有收到回复，请写信到 {mail}')),
    ]
    rest = ''.join(f'<div{f" data-of={chr(34)}{form}{chr(34)}" if form else ""}{" hidden" if form == "scan-link" else ""}><h2>{title}{f"<small>{small}</small>" if small else ""}</h2><p>{text}</p></div>' for form, title, small, text in parts)
    name = t('Sent', '已发送')
    body = wrap(f'<div class="pubsent">'
                + head(t, name, t('If you completed the verification step, your entries are on their way to contact@xilume.co and you get a confirmation email. We reply within one working day.',
                                  '完成验证后，你填的内容会发到 contact@xilume.co，你会收到一封确认邮件。我们在一个工作日内回复'),
                       above=crumbs(t, [(t.say('list'), t.url('publish/')), (name, '')]))
                + pane(f'<ol class="pubsent__line">{line}</ol><div class="pubsent__next">{rest}</div>')
                + "<script>try{var f=sessionStorage.getItem('xl-sent-tool');if(f==='scan'||f==='scan-link'||f==='files')document.querySelectorAll('[data-of]').forEach(function(x){x.hidden=x.getAttribute('data-of')!==f})}catch(e){}</script>"
                + f'<div class="acts">{button(t.say("back_shop"), t.url())}{button(t("Read the design guide", "看设计教程"), t.url("design/"), "line")}</div></div>')
    page(t, 'publish/sent/', t('List a tool: sent', '发布工具：已发送'), '', body, current='publish', styles=('publish',), share='publish',
         trail=[(t.say('list'), SITE + t.url('publish/')), (name, SITE + t.url('publish/sent/'))], robots='noindex, follow')
