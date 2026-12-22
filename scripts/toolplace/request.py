"""/toolplace/request/: ask for tools, or describe a job."""
from html import escape

from .core import ARMS, BRIEFS, SITE, TOOLS, img, page, top
from .forms import chips, end_of_form, hidden, reply

def request(t):
    opt = f'<small>{t("Optional", "选填")}</small>'

    def pick(item):
        brief = 'spec' not in item
        picture = f'{item["key"]}-day'
        w, h = round(item['side'] * 6.4), round((item['len'] + 18) * 3.2)
        return f'<label><input type="checkbox" name="{"brief" if brief else "tool"}_{item["slug"].replace("-", "_")}" value="yes" data-pick="{item["key"]}" data-name="{escape(item["name"]["en"], quote=True)}">{img(picture, w, h, "", " loading=\"lazy\"")}<span>{t.of(item["name"])}</span></label>'
    form = f'''<form class="form" method="post" action="https://formsubmit.co/contact@xilume.co" data-request-form>
            {hidden(t, 'request/', 'ToolPlace request', reply(t, 'We have received your request and will reply within one working day.' + chr(10) + 'To add drawings or details about your arm, simply reply to this email.', '我们已收到你的需求，会在一个工作日内回复。' + chr(10) + '如需补充图纸或机械臂资料，直接回复本邮件即可。'))}
            <div class="group">
              <fieldset class="field"><legend>{t('Tools', '工具')}</legend><div class="choose">{''.join(pick(x) for x in TOOLS)}</div></fieldset>
              <fieldset class="field"><legend>{t('Open briefs', '公开征集')}<small>{t('Not built yet', '还没有做出来')}</small></legend><div class="choose choose--small">{''.join(pick(x) for x in BRIEFS)}</div></fieldset>
              <div class="field"><label for="r-job">{t('Something else', '其他工具')}{opt}</label><textarea id="r-job" name="other_tool" rows="3" maxlength="3000" placeholder="{t('What should the arm do? For example: peel oranges, 200 an hour.', '想让机械臂做什么？例如：给橙子去皮，每小时 200 个')}" data-job-text></textarea></div>
              <p class="field__error" role="alert" data-need hidden>{t('Pick a tool or describe the job.', '请选一把工具，或描述要做的事')}</p>
            </div>
            <div class="group">
              <div class="form__row">
                <div class="field"><label for="r-arm">{t('Your arm', '你的机械臂')}{opt}</label><input id="r-arm" name="arm" type="text" maxlength="160" list="arm-list" placeholder="{t('Model, or flange and payload', '型号，或法兰与负载')}" autocomplete="off"><datalist id="arm-list">{''.join(f'<option value="{escape(a["maker"] + " " + a["model"], quote=True)}"></option>' for a in ARMS)}</datalist></div>
                <div class="field"><label for="r-qty">{t('How many of each', '每种几把')}{opt}</label><input id="r-qty" name="quantity" type="number" min="1" max="100000" step="1" inputmode="numeric" placeholder="1"></div>
              </div>
              <fieldset class="field"><legend>{t('When', '什么时候要')}</legend>{chips('timing', [('now', t('As soon as possible', '越快越好')), ('3 months', t('Within 3 months', '3 个月内')), ('exploring', t('Just looking', '先了解'))], 'exploring')}</fieldset>
            </div>
            <div class="group">
              <div class="form__row">
                <div class="field"><label for="r-email">{t('Email', '邮箱')}</label><input id="r-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" inputmode="email" maxlength="254" required></div>
                <div class="field"><label for="r-name">{t('Name or company', '姓名或公司')}{opt}</label><input id="r-name" name="name" type="text" autocomplete="name" maxlength="100"></div>
              </div>
              <div class="field"><label for="r-notes">{t('Notes', '补充说明')}{opt}</label><textarea id="r-notes" name="notes" rows="3" maxlength="3000"></textarea></div>
              <input type="hidden" name="tools" value="" data-summary>
            </div>
            {end_of_form(t, t('Send request', '提交需求'), 'Used only to reply to you. Sent via <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a>.', '仅用于回复你，通过 <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a> 发送')}
          </form>'''
    after = ''.join(f'<li><span><b>{h}</b><br>{p}</span></li>' for h, p in [
        (t('We reply within one working day', '一个工作日内回复'), t('With what is ready now and what is still in work.', '说明哪些已经能提供，哪些还在做')),
        (t('You get a quote', '你收到报价'), t('It names who builds the tool, the price and the lead time.', '写明由谁制作、价格和交期')),
        (t('You pay after you agree', '同意后再付款'), t('Nothing is charged on this page.', '这个页面不收任何费用'))])
    body = top(t, t('Request tools', '提交需求'), t('Pick the tools and tell us about the arm. We reply within one working day.', '选好工具，告诉我们用在哪只臂上，我们一个工作日内回复')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Request form', '需求表单')}">
        <div class="wrap two">
          {form}
          <div class="stick"><div class="after"><h2>{t('What happens next', '接下来会发生什么')}</h2><ol>{after}</ol><p>{t('The five tools from Xilume are coming next. Your request tells us which one to finish first.', '熙联迈的五把工具即将推出，你的需求会影响先做完哪一把')}</p></div></div>
        </div>
      </section>
    </div>'''
    page(t, 'request/', t('Request robot tools | ToolPlace', '提交机械臂工具需求 | ToolPlace'),
         t('Pick tools for your robot arm or describe the job. Xilume replies within one working day with who builds the tool, the price and the lead time.',
           '为你的机械臂选工具，或描述要做的事。熙联迈一个工作日内回复，说明由谁制作、价格和交期'),
         body, 'request', ('/toolplace/toolplace.js', '/toolplace/forms.js'), ('forms',), trail=[(t('Request tools', '提交需求'), SITE + t.url('request/'))])
