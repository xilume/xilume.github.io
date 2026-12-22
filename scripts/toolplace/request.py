"""/toolplace/request/: ask for tools, or describe a job. The arm comes along from the arm check."""
from html import escape

from .core import BRIEFS, SITE, TOOLS, img, kg, page, top
from .forms import arm_rows, chips, end_of_form, hidden, reply


def request(t):
    opt = f'<small>{t.say("optional")}</small>'

    def pick(item):
        brief = 'spec' not in item
        w, h = round(item['side'] * 6.4), round((item['len'] + 18) * 3.2)
        mass = '' if brief else f'<small>{kg(item["spec"]["mass"])} kg</small>'
        return (f'<label><input type="checkbox" name="{"brief" if brief else "tool"}_{item["slug"].replace("-", "_")}" value="yes" id="p-{item["slug"]}" data-pick="{item["slug"]}" data-name="{escape(item["name"]["en"], quote=True)}">'
                f'{img(item["key"] + "-day", w, h, "", " loading=\"lazy\"")}<span>{t.of(item["name"])}{mass}</span></label>')

    # the arm as the arm check left it: a few lines, and one control that opens the rows in place
    known = f'''<div class="armknown" data-arm-known hidden>
                <p class="armknown__from">{t('From your arm check', '来自你的机械臂核对')}</p>
                <p class="armknown__name" data-known-name hidden></p>
                <dl class="kv" data-known-rows></dl>
                <p class="armknown__needs" data-known-needs></p>
                <p class="armknown__do"><button type="button" class="line-link" data-arm-edit aria-expanded="false" aria-controls="arm-open">{t('Change', '修改')}</button></p>
              </div>'''
    # the model stands above the rows and stays in view while they are folded, unless the arm comes from the table and has its name
    model = f'<div class="field" data-arm-model><label for="arm-model">{t("Maker and model", "厂商和型号")}<small data-model-optional>{t.say("optional")}</small></label><input id="arm-model" name="arm" type="text" maxlength="160" autocomplete="off"></div>'
    form = f'''<form class="form" method="post" action="https://formsubmit.co/contact@xilume.co" data-request-form>
            {hidden(t, 'request/', 'ToolPlace request', reply(t, 'We have received your request and will reply within one working day.' + chr(10) + 'To add drawings or details about your arm, simply reply to this email.', '我们已收到你的需求，会在一个工作日内回复。' + chr(10) + '如需补充图纸或机械臂资料，直接回复本邮件即可。'), sent='request/sent/')}
            <div class="group">
              <h2 id="tools-title">{t('Tools', '工具')}</h2>
              <p class="reqcount" role="status" data-count-line data-none="{t('No tool picked yet. Pick below or describe the job.', '还没有选工具，在下面勾选，或直接描述任务')}" hidden></p>
              <fieldset class="field"><legend class="visually-hidden">{t('Tools from Xilume', '熙联迈的工具')}</legend><div class="choose">{''.join(pick(x) for x in TOOLS)}</div></fieldset>
              <fieldset class="field"><legend class="choosehead">{t('Open briefs', '公开征集')}<small>{t('Not built yet', '还没有做出来')}</small></legend><div class="choose choose--small">{''.join(pick(x) for x in BRIEFS)}</div></fieldset>
              <div class="field" id="job"><label for="r-job">{t('Something else', '其他任务')}{opt}</label><textarea id="r-job" name="other_tool" rows="3" maxlength="3000" placeholder="{t('What should the arm do? For example: peel oranges, 200 an hour.', '机械臂要做什么？例如：剥橙子，每小时 200 个')}" data-job-text></textarea></div>
            </div>
            <div class="group">
              <h2 id="arm-title">{t('Your arm', '你的机械臂')}</h2>
              <div class="armbox" data-arm-box>
                {model}
                {known}
                <div class="armopen" id="arm-open" data-arm-open>
                  {arm_rows(t)}
                </div>
              </div>
              <fieldset class="field"><legend>{t('Basalt on this arm', '这台机械臂上有 Basalt 吗')}{opt}</legend>{chips('basalt', [('not yet', t('Not yet', '还没有')), ('mounted', t('Already mounted', '已经装了'))])}</fieldset>
            </div>
            <div class="group">
              <h2>{t('How many, and when', '数量和时间')}</h2>
              <div class="field reqqty"><label for="r-qty">{t('How many of each', '每种几把')}{opt}</label><input id="r-qty" name="quantity" type="text" inputmode="numeric" maxlength="6" placeholder="1" autocomplete="off"></div>
              <fieldset class="field"><legend>{t('When', '什么时候要')}</legend>{chips('timing', [('now', t('As soon as possible', '尽快')), ('3 months', t('Within 3 months', '3 个月内')), ('exploring', t('Just looking', '先了解'))], 'exploring')}</fieldset>
            </div>
            <div class="group">
              <h2>{t('Your email', '你的邮箱')}</h2>
              <div class="form__row">
                <div class="field"><label for="r-email">{t('Email', '邮箱')}</label><input id="r-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" inputmode="email" maxlength="254" required></div>
                <div class="field"><label for="r-name">{t('Name or company', '姓名或公司')}{opt}</label><input id="r-name" name="name" type="text" autocomplete="name" maxlength="100"></div>
              </div>
              <div class="field"><label for="r-notes">{t('Notes', '备注')}{opt}</label><textarea id="r-notes" name="notes" rows="3" maxlength="3000"></textarea></div>
              <input type="hidden" name="tools" value="" data-summary>
              <input type="hidden" name="arm_check" value="" data-arm-check data-say="{t('Arm check', '机械臂核对')}">
            </div>
            {end_of_form(t, t('Send request', '发出需求'), 'Used only to reply to you. Sent via <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a>.', '仅用于回复你，通过 <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a> 发送')}
          </form>'''
    after = ''.join(f'<li><span><b>{h}</b><br>{p}</span></li>' for h, p in [
        (t('We reply within one working day.', '一个工作日内回复'), t('We tell you what we can quote for your arm and what we still need to know.', '说明哪些工具可以报价，还需要你补充什么')),
        (t('You get a quote.', '你收到报价'), t('It names who builds the tool, the price and the lead time.', '写明由谁制作、价格和交期')),
        (t('You pay after you agree.', '同意后再付款'), t('Nothing is paid on this site.', '网站上不收任何费用'))])
    body = top(t, t('Request tools', '提交需求'), t('Pick the tools and tell us about the arm. We reply within one working day.', '选好工具，说说你的机械臂，我们在一个工作日内回复')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Request form', '需求表单')}">
        <div class="wrap reqgrid">
          {form}
          <aside class="after" aria-labelledby="next-title"><h2 id="next-title">{t('What happens next', '提交之后')}</h2><ol>{after}</ol><p>{t('The five tools from Xilume are coming next. Our reply says what we can quote today.', '熙联迈的五把工具即将推出，回复里会写明现在能报价的部分')}</p></aside>
        </div>
      </section>
    </div>'''
    page(t, 'request/', t('Request end-of-arm tools for your robot arm | ToolPlace', '为你的机械臂提交末端工具需求 | ToolPlace'),
         t('Pick tools or describe the job. Xilume replies within one working day. The quote names who builds the tool, the price and the lead time.',
           '选工具，或描述要做的事。熙联迈在一个工作日内回复，报价写明由谁制作、价格和交期'),
         body, 'request', ('/toolplace/toolplace.js', '/toolplace/forms.js', '/toolplace/arm.js', '/toolplace/request.js'), ('forms', 'request'), trail=[(t.say('request'), SITE + t.url('request/'))])
