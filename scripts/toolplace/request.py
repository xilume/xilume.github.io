"""/toolplace/request/: ask for tools, or describe a job. The arm comes along from the arm check."""
from html import escape

from . import designs
from .core import BRIEFS, DESIGNS, SITE, TOOLS, img, page, top
from .forms import arm_rows, chips, end_of_form, hidden, reply


def request(t):
    opt = f'<small>{t.say("optional")}</small>'

    # the five tools stand in one row at one scale, short to long, as a small copy of the wall
    tools = sorted(TOOLS, key=lambda x: x['len'])

    def pick(item):
        brief = 'spec' not in item
        w, h = round(item['side'] * 6.4), round((item['len'] + 18) * 3.2)
        state = '' if brief else f'<small>{t.say("next")}</small>'
        box = f'<input type="checkbox" name="{"brief" if brief else "tool"}_{item["slug"].replace("-", "_")}" value="yes" id="p-{item["slug"]}" data-pick="{item["slug"]}" data-name="{escape(item["name"]["en"], quote=True)}">'
        art = img(item['key'] + '-day', w, h, '', ' loading="lazy"')
        if brief:
            return f'<label>{box}{art}<span>{t.of(item["name"])}</span></label>'
        return f'<label style="--len:{item["len"]}">{box}<i>{art}</i><span>{t.of(item["name"])}{state}</span></label>'

    def made(d):
        """A design by another maker. Its name and the maker's are text from a stranger, so they are escaped."""
        v, slug = designs.values(d, t.zh), escape(d['slug'], quote=True)
        art = ''
        if 'art' in v:
            w, h = v['art']['sizes']['points-day']
            art = f'<img src="/toolplace/{slug}/points-day.webp" width="{w}" height="{h}" alt="" loading="lazy" decoding="async">'
        box = f'<input type="checkbox" name="tool_{slug.replace("-", "_")}" value="yes" id="p-{slug}" data-pick="{slug}" data-name="{escape(designs.values(d, False)["name"], quote=True)}">'
        return f'<label{"" if art else ' class="noart"'}>{box}{art}<span>{escape(v["name"])}<small>{escape(v["by"])}</small></span></label>'

    others = f'''
              <fieldset class="field"><legend class="choosehead">{t('Tools from other makers', '其他设计者的工具')}</legend><div class="choose choose--small">{''.join(made(d) for d in DESIGNS)}</div></fieldset>''' if DESIGNS else ''

    # Basalt is the one part that can be ordered today, so it is the first thing that can be picked
    basalt = f'''<fieldset class="field pickbase"><legend class="visually-hidden">{t('Base on the arm', '机械臂上的底座')}</legend>
                <label><input type="checkbox" name="basalt" value="yes" id="p-basalt" data-pick="basalt" data-name="Basalt"><i><img src="/images/basalt/basalt-float-night-900.webp" width="72" height="72" alt="" decoding="async"></i><span><b>Basalt</b><small>{t(', the base on the arm. One per arm. Order by enquiry.', '，装在机械臂上的底座，每台机械臂一个，询价订购')}</small></span></label>
                <div class="field pickbase__qty"><label for="r-basalt-qty">{t('How many arms', '几台机械臂')}{opt}</label><input id="r-basalt-qty" name="basalt_qty" type="text" inputmode="numeric" maxlength="3" placeholder="1"></div>
              </fieldset>'''

    # the arm as the arm check left it: a few lines, and one control that opens the rows in place
    known = f'''<div class="armknown" data-arm-known hidden>
                <p class="armknown__from">{t('From your arm check', '来自你的机械臂核对')}</p>
                <p class="armknown__name" data-known-name hidden></p>
                <dl class="kv" data-known-rows></dl>
                <p class="armknown__do"><button type="button" class="line-link" data-arm-edit aria-expanded="false" aria-controls="arm-open">{t('Change', '修改')}</button></p>
              </div>'''
    # the model stands above the rows and stays in view while they are folded, unless the arm comes from the table and has its name
    model = f'<div class="field" data-arm-model><label for="arm-model">{t("Model", "型号")}<small data-model-optional>{t.say("optional")}</small></label><input id="arm-model" name="arm" type="text" maxlength="160" placeholder="{t("Maker and model", "厂商和型号")}" autocomplete="off"></div>'
    form = f'''<form class="form" method="post" action="https://formsubmit.co/contact@xilume.co" data-request-form>
            {hidden(t, 'request/', 'ToolPlace request', reply(t, 'We have received your request and will reply within one working day.' + chr(10) + 'To add drawings or details about your arm, simply reply to this email.', '我们已收到你的需求，会在一个工作日内回复。' + chr(10) + '如需补充图纸或机械臂资料，直接回复本邮件即可。'), sent='request/sent/')}
            <div class="group">
              <h2 id="tools-title">{t('What you need', '你需要的东西')}</h2>
              <p class="reqcount" role="status" data-count-line data-none="{t('Nothing picked yet. Pick below or describe the job.', '还没有选，在下面勾选，或直接描述任务')}" hidden></p>
              {basalt}
              <fieldset class="field"><legend class="choosehead">{t('Tools from Xilume', '熙联迈的工具')}<small>{t('Lines are 100&nbsp;mm apart', '刻度线间隔 100&nbsp;mm')}</small></legend><div class="choose">{''.join(pick(x) for x in tools)}</div></fieldset>{others}
              <fieldset class="field"><legend class="choosehead">{t('Open briefs', '公开征集')}<small>{t('No design yet', '还没有设计')}</small></legend><div class="choose choose--small">{''.join(pick(x) for x in BRIEFS)}</div></fieldset>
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
            </div>
            <div class="group">
              <h2>{t('How many, and when', '数量和时间')}</h2>
              <div class="field reqqty"><label for="r-qty">{t('How many of each tool', '每种工具几把')}{opt}</label><input id="r-qty" name="quantity" type="text" inputmode="numeric" maxlength="6" placeholder="1"></div>
              <fieldset class="field"><legend>{t('When', '什么时候要')}{opt}</legend>{chips('timing', [('now', t('As soon as possible', '尽快')), ('3 months', t('Within 3 months', '3 个月内')), ('exploring', t('Just looking', '先了解'))])}</fieldset>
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
            {end_of_form(t, t.say('send_request'),
                         f'Your details are used to reply to you. <a href="{t.url("policy/")}#data">What happens to your data</a> · <a href="https://formsubmit.co/privacy.pdf">FormSubmit’s privacy policy</a>',
                         f'你的信息只用于回复你。<a href="{t.url("policy/")}#data">你的数据怎么处理</a> · <a href="https://formsubmit.co/privacy.pdf">FormSubmit 隐私政策</a>')}
          </form>'''
    # the third step is the shared sentence "pay", cut after its first part
    pay = t.say('pay').split(t('. ', '，'), 1)
    after = ''.join(f'<li><span><b>{h}</b><br>{p}</span></li>' for h, p in [
        (t('We reply within one working day.', '一个工作日内回复'), t('We tell you what we can quote for your arm and what we still need to know.', '说明现在能报价的部分，以及还需要你补充什么')),
        (t('You get a quote.', '你收到报价'), t('It names who builds the tool, the price and the lead time.', '写明由谁制作、价格和交期')),
        (pay[0] + t('.', ''), pay[1])])
    body = top(t, t('Request tools', '提交需求'), t('Pick the tools and tell us about the arm. We reply within one working day.', '选好工具，说说你的机械臂，我们在一个工作日内回复')).replace('class="ptop"', 'class="ptop reqtop"') + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Request form', '需求表单')}">
        <div class="wrap reqgrid">
          {form}
          <aside class="after" aria-labelledby="next-title"><h2 id="next-title">{t('What happens next', '提交之后')}</h2><ol>{after}</ol><p><a href="{t.p}/products/basalt/">Basalt</a>{t(' is ordered by enquiry. The five tools from Xilume are coming next. Tell us which one you need.', ' 询价订购。熙联迈的五把工具即将推出，告诉我们你需要哪一把')}</p></aside>
        </div>
      </section>
    </div>'''
    page(t, 'request/', t('Request end-of-arm tools for your robot arm | ToolPlace', '为你的机械臂提交末端工具需求 | ToolPlace'),
         t('Pick tools or describe the job, and add your arm. Xilume replies within one working day. Nothing is paid on ToolPlace.',
           '选工具，或描述要做的事，再填上机械臂。熙联迈在一个工作日内回复，ToolPlace 上不收任何费用'),
         body, 'request', ('/toolplace/toolplace.js', '/toolplace/forms.js', '/toolplace/arm.js', '/toolplace/request.js'), ('forms', 'request'), trail=[(t.say('request'), SITE + t.url('request/'))])
