"""/toolplace/publish/: a link, a licence and an email. Everything else is optional."""
from html import escape

from .core import NB, SITE, page, top
from .forms import chips, end_of_form, hidden, reply

LICENCES = [
    ('Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', ('Anyone may build and sell it', '谁都可以制作和销售'), ('CERN-OHL-P, MIT, Apache-2.0 or CC BY. You are named as the designer.', 'CERN-OHL-P、MIT、Apache-2.0 或 CC BY，写明你是设计者')),
    ('Reciprocal (CERN-OHL-S, CC BY-SA)', ('Anyone may, and changes must be shared', '谁都可以，但改动也要公开'), ('CERN-OHL-S or CC BY-SA.', 'CERN-OHL-S 或 CC BY-SA')),
    ('Non-commercial', ('To sell it, they ask you first', '要销售，得先问你'), ('For example CC BY-NC. Building one for yourself is fine.', '例如 CC BY-NC，自己做一把来用没有问题')),
    ('Not decided', ('Not decided yet', '还没想好'), ('We go through the options with you by email.', '我们用邮件和你一起选')),
]


def publish(t):
    opt = f'<small>{t("Optional", "选填")}</small>'
    control = lambda i: f'''<div class="rowx" data-row><input name="control_{i}_name" aria-label="{t(f'Control {i}: name', f'控制 {i}：名称')}" placeholder="{['heat', 'speed', '', ''][i - 1]}" maxlength="40"><select name="control_{i}_type" aria-label="{t(f'Control {i}: type', f'控制 {i}：类型')}"><option value="">{t('Type', '类型')}</option><option value="on/off">{t('On / off', '开 / 关')}</option><option value="level">{t('Level', '数值')}</option></select><input name="control_{i}_unit" aria-label="{t(f'Control {i}: unit', f'控制 {i}：单位')}" placeholder="%" maxlength="12"><input name="control_{i}_min" aria-label="{t(f'Control {i}: minimum', f'控制 {i}：最小值')}" type="number" step="any" placeholder="0"><input name="control_{i}_max" aria-label="{t(f'Control {i}: maximum', f'控制 {i}：最大值')}" type="number" step="any" placeholder="100"></div>'''
    reading = lambda i: f'''<div class="rowx rowx--2" data-row><input name="reading_{i}_name" aria-label="{t(f'Reading {i}: name', f'读数 {i}：名称')}" placeholder="{['on_time', 'temperature', '', ''][i - 1]}" maxlength="40"><input name="reading_{i}_unit" aria-label="{t(f'Reading {i}: unit', f'读数 {i}：单位')}" placeholder="{['s', '°C', '', ''][i - 1]}" maxlength="12"></div>'''
    licences = ''.join(f'<label><input type="radio" name="licence" value="{escape(v, quote=True)}"{" checked" if v == "Not decided" else ""}><b>{t(*a)}</b><span>{t(*b)}</span></label>' for v, a, b in LICENCES)
    form = f'''<form class="form" method="post" action="https://formsubmit.co/contact@xilume.co" data-tool-form>
            {hidden(t, 'publish/', 'ToolPlace design', reply(t, 'We have received your design. We will check the link and reply within one working day.' + chr(10) + 'To add drawings, photos or a datasheet, simply reply to this email.', '我们已收到你的设计，会先核对链接，并在一个工作日内回复。' + chr(10) + '如需补充图纸、照片或规格书，直接回复本邮件即可。'))}
            <div class="group">
              <fieldset class="field"><legend>{t('What would you like?', '你想做什么？')}</legend>{chips('goal', [('List it on ToolPlace', t('List it on ToolPlace', '上架到 ToolPlace')), ('Only write the description', t('Only write its description', '只写工具描述'))], 'List it on ToolPlace')}</fieldset>
              <div class="field big"><label for="f-what">{t('What is the tool?', '这是什么工具？')}</label><input id="f-what" name="tool_what" type="text" placeholder="{t('cable stripper', 'cable stripper / 剥线器')}" maxlength="80" required data-k="what"></div>
              <div class="field big"><label for="f-link">{t('Link to the design', '设计链接')}</label><input id="f-link" name="design_link" type="url" placeholder="https://" maxlength="300" inputmode="url" required data-link><p class="field__hint">{t('A repository, a CAD page, a PDF or a product page. Anyone must be able to open it.', '代码仓库、CAD 页面、PDF 或产品页都可以，要能公开打开')}</p></div>
            </div>
            <div class="group">
              <fieldset class="field"><legend>{t('What may others do with it?', '别人可以怎么用它？')}</legend><div class="lic">{licences}</div></fieldset>
            </div>
            <div class="group">
              <div class="form__row">
                <div class="field"><label for="f-email">{t('Email', '邮箱')}</label><input id="f-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" inputmode="email" maxlength="254" required></div>
                <div class="field"><label for="f-name">{t('Name on the page', '页面上的署名')}{opt}</label><input id="f-name" name="name" type="text" autocomplete="name" maxlength="100"></div>
              </div>
            </div>
            <details class="fold" data-fold>
              <summary><span>{t('Add details now', '现在就补充资料')}<small>{t('Optional. It makes the description faster to write.', '选填，写描述会更快')}</small></span></summary>
              <div>
                <p class="starter" data-starter hidden><button class="add" type="button" data-example>{t('Fill with an example', '填入示例')}</button><button class="add" type="button" data-clear>{t('Clear the details', '清空资料')}</button></p>
                <div class="group">
                  <h2>{t('How it works', '怎么用')}<small>{t('Short sentences. English preferred.', '请用短句，可以写中文，我们会译成英文')}</small></h2>
                  <div class="field"><label for="f-does">{t('What it does', '它做什么')}</label><input id="f-does" name="tool_does" type="text" placeholder="Removes the jacket from the end of a cable." maxlength="140" data-k="does"></div>
                  <div class="field"><label for="f-use">{t('How to use it', '怎么用')}</label><textarea id="f-use" name="card_use" rows="2" maxlength="300" data-k="use" placeholder="Put the cable end in the slot. Set grip to on. Pull back 30 mm."></textarea></div>
                  <div class="field"><label for="f-avoid">{t('What to avoid', '不能做什么')}</label><textarea id="f-avoid" name="card_avoid" rows="2" maxlength="300" data-k="avoid" placeholder="Do not use it on a live cable."></textarea></div>
                  <div class="form__row">
                    <div class="field"><label for="f-done">{t('Done when', '怎样算完成')}</label><input id="f-done" name="card_done" type="text" placeholder="The copper is bare." maxlength="160" data-k="done"></div>
                    <div class="field"><label for="f-fail">{t('If it fails', '出问题时')}</label><input id="f-fail" name="card_fail" type="text" placeholder="The jacket slips: set grip to off and try again." maxlength="160" data-k="fail"></div>
                  </div>
                  <fieldset class="field"><legend>{t('Level', '等级')}</legend>{chips('level', [('0 passive', t('Passive', '无源')), ('1 sensing', t('Sensing', '传感')), ('2 actuating', t('Actuating', '带驱动'))], '2 actuating')}<p class="field__hint">{t('Passive: nothing to control. Sensing: reports readings. Actuating: takes commands.', '无源：无需控制；传感：回传读数；带驱动：接收指令')}</p></fieldset>
                </div>
                <div class="group">
                  <h2>{t('Body', '外形')}<small>{t('Length starts at the mount face.', '长度从安装面算起')}</small></h2>
                  <div class="form__row form__row--4">
                    <div class="field"><label for="f-mass">{t('Mass, kg', '质量 kg')}</label><input id="f-mass" name="mass_kg" type="number" placeholder="0.4" step="any" min="0" inputmode="decimal"></div>
                    <div class="field"><label for="f-x">{t('Width, mm', '宽 mm')}</label><input id="f-x" name="size_x_mm" type="number" placeholder="60" step="any" min="0" inputmode="decimal"></div>
                    <div class="field"><label for="f-y">{t('Depth, mm', '深 mm')}</label><input id="f-y" name="size_y_mm" type="number" placeholder="60" step="any" min="0" inputmode="decimal"></div>
                    <div class="field"><label for="f-z">{t('Length, mm', '长 mm')}</label><input id="f-z" name="size_z_mm" type="number" placeholder="180" step="any" min="0" inputmode="decimal"></div>
                  </div>
                  <div class="form__row">
                    <div class="field"><label for="f-site">{t('Working part', '工作部位')}</label><input id="f-site" name="working_part" type="text" placeholder="blade" maxlength="40"><p class="field__hint">{t('The part that touches the work.', '接触工件的部位')}</p></div>
                    <fieldset class="field"><legend>{t('Its shape', '它的形状')}</legend>{chips('working_part_kind', [('plane', t('Flat face', '平面')), ('edge', t('Edge', '刃口')), ('point', t('Point', '点'))], 'plane')}</fieldset>
                  </div>
                </div>
                <div class="group" data-needs="2">
                  <h2>{t('Controls', '控制')}<small>{t('What the robot can set.', '机器人能设定的量')}</small></h2>
                  <div class="rows"><div class="rowx rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Type', '类型')}</span><span>{t('Unit', '单位')}</span><span>{t('Min', '最小')}</span><span>{t('Max', '最大')}</span></div>{''.join(control(i) for i in range(1, 5))}</div>
                  <button class="add" type="button" data-add hidden>{t('Add a control', '再加一项')}</button>
                </div>
                <div class="group" data-needs="1">
                  <h2>{t('Readings', '读数')}<small>{t('What the tool reports.', '工具回传的量')}</small></h2>
                  <div class="rows"><div class="rowx rowx--2 rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Unit', '单位')}</span></div>{''.join(reading(i) for i in range(1, 5))}</div>
                  <button class="add" type="button" data-add hidden>{t('Add a reading', '再加一项')}</button>
                </div>
                <div class="group" data-needs="1">
                  <h2>{t('Power and bus', '供电与总线')}</h2>
                  <div class="form__row">
                    <fieldset class="field"><legend>{t('Supply', '供电')}</legend>{chips('supply', [('24 V', '24 V'), ('5 V', '5 V'), ('other', t('Other', '其他'))])}</fieldset>
                    <div class="field"><label for="f-amp">{t('Max current, A', '最大电流 A')}</label><input id="f-amp" name="max_current_a" type="number" placeholder="3" step="any" min="0" inputmode="decimal"></div>
                  </div>
                  <fieldset class="field"><legend>{t('Bus', '总线')}</legend>{chips('bus', [('CAN', 'CAN'), ('RS-485', f'RS{NB}485'), ('not sure', t('Not sure', '不确定'))])}</fieldset>
                </div>
                <div class="group"><div class="field"><label for="f-notes">{t('Notes', '补充说明')}</label><textarea id="f-notes" name="notes" rows="3" maxlength="3000"></textarea></div></div>
              </div>
            </details>
            <input type="hidden" name="brief" value="" data-brief>
            <textarea name="description" hidden aria-hidden="true" tabindex="-1" data-compiled></textarea>
            {end_of_form(t, t('Send', '提交'), 'Used only to list and describe your tool. Sent via <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a>.', '仅用于上架和描述你的工具，通过 <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a> 发送', f'<button class="btn btn--line" type="button" data-save hidden>{t("Save a copy", "保存一份")}</button><a class="line-link" href="/toolif/describe/toolif-tool-form.pdf">{t("Blank form, PDF", "空白表格（PDF，英文）")}</a>')}
          </form>'''
    hints = [('what', t('What is the tool?', '这是什么工具？')), ('does', t('What it does', '它做什么')), ('use', t('How to use it', '怎么用')), ('avoid', t('What to avoid', '不能做什么')), ('done', t('Done when', '怎样算完成')), ('fail', t('If it fails', '出问题时'))]
    aside = f'''<div class="stick">
            <div class="after">
              <h2>{t('What happens next', '接下来会发生什么')}</h2>
              <ol>
                <li><span><b>{t('We check the link', '我们核对链接')}</b><br>{t('Files open, licence clear. We reply within one working day.', '文件能打开、许可证清楚，一个工作日内回复')}</span></li>
                <li><span><b>{t('We write the description', '我们写描述')}</b><br>{t('Together with you, in ToolIF 1.0 (first one free).', '和你一起，用 ToolIF 1.0 格式（初次免费）')}</span></li>
                <li><span><b>{t('Your tool goes live', '工具上架')}</b><br>{t('With your name, your link and your licence.', '写明你的名字、链接和许可证')}</span></li>
              </ol>
              <p>{t('0% commission and no listing fee.', '佣金 0%，没有上架费')} <a href="{t.url('policy/')}">{t('Rules', '规则')}</a></p>
            </div>
            <aside class="preview mock" aria-labelledby="pv-title" data-preview hidden>
              <h2 id="pv-title">{t('What the robot will read', '机器人将读到')}</h2>
              <dl class="card" lang="en" data-pv-card>{''.join(f'<div><dt>{k}</dt><dd data-k="{k}" data-hint="{h}"></dd></div>' for k, h in hints)}</dl>
              <div class="meter" data-pv-meter><i></i><span>0 / 512 {t('bytes', '字节')}</span></div>
              <div class="preview__view"><canvas tabindex="0" role="img" aria-label="{t('The bounds of your tool, drawn from the size you enter.', '按你填的尺寸画出的工具外形范围')}"></canvas><p data-pv-empty>{t('Enter the size to see its outline', '填写尺寸后显示外形')}</p></div>
              <div class="live__panel" data-pv-panel><p class="live__none">{t('Controls and readings appear here', '控制项和读数会显示在这里')}</p></div>
            </aside>
          </div>'''
    body = top(t, t('Publish a design', '发布设计'), t('Paste a link, choose a licence and leave your email. Everything else can wait.', '贴上链接，选好许可证，留下邮箱，其余的以后再补')) + f'''

    <div class="sheet">
      <section class="band" aria-label="{t('Design form', '设计表单')}">
        <div class="wrap two">
          {form}
          {aside}
        </div>
      </section>
    </div>'''
    page(t, 'publish/', t('Publish a robot tool design | ToolPlace', '发布机械臂工具设计 | ToolPlace'),
         t('List your open tool design on ToolPlace with a link, a licence and an email. 0% commission. Xilume writes the ToolIF description with you (first one free).',
           '用一个链接、一份许可证和一个邮箱，把你的工具设计放上 ToolPlace。佣金 0%，熙联迈和你一起写 ToolIF 描述（初次免费）'),
         body, 'publish', ('/toolif/viewer.js', '/toolplace/toolplace.js', '/toolplace/forms.js', '/toolplace/publish.js'), ('forms',), trail=[(t('Publish a design', '发布设计'), SITE + t.url('publish/'))])
