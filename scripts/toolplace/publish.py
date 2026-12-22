"""/toolplace/publish/: drop a file and see the tool on the arm, then a name, a link, a licence and an email. Everything else is optional.
The stage is toolplace/drop.mjs, the form is toolplace/publish.js. The page works without either: it is a plain form.
The page reads only the size of a file. Mass and balance point are never computed: a wrong one on a robot tool is a safety number."""
from html import escape
import json

from .core import BRIEFS, SITE, TOOLS, img, kv, page, size, steps
from .forms import chips, end_of_form, hidden, reply

# value sent with the form (scripts/toolplace/designs.py reads how it begins), title, detail, words on the card
LICENCES = [
    ('As in repository', ('The licence already in my repository', '沿用仓库里已有的许可'), ('We show the licence we find there. If there is none, we ask you to choose one before the page is public.', '页面显示仓库里的许可。仓库里没有许可时，公开前请你先选一个'), ('The licence in your repository', '沿用仓库里的许可')),
    ('Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', ('Anyone may build and sell it', '任何人都可以制作和销售'), ('CERN-OHL-P, MIT, Apache-2.0 or CC BY. You are named as the designer.', 'CERN-OHL-P、MIT、Apache-2.0 或 CC BY，注明你是设计者'), ('Anyone may build and sell it', '任何人可以制作和销售')),
    ('Share-alike (CERN-OHL-S, CC BY-SA)', ('Anyone may build and sell it, and must share changes', '任何人都可以制作和销售，改动也要公开'), ('CERN-OHL-S or CC BY-SA.', 'CERN-OHL-S 或 CC BY-SA'), ('Changes must be shared', '改动须同样公开')),
    ('Non-commercial (for example CC BY-NC)', ('Commercial use needs your permission', '商业使用须先征得你的同意'), ('For example CC BY-NC.', '例如 CC BY-NC'), ('Commercial use needs your permission', '商业使用须征得你同意')),
    ('Not decided', ('Not decided yet', '还没想好'), ('We send you these options again by email. The page is public only after you choose.', '我们会用邮件把这几个选项再发给你，选好之后页面才公开'), ('Licence to be decided', '许可待定')),
]
HAZARDS = [('hot_surface', 'Hot surface', '高温表面'), ('sharp_edge', 'Sharp edge', '锋利边缘'), ('moving_blade', 'Moving blade', '运动刀片'),
           ('rotating_part', 'Rotating part', '旋转部件'), ('bright_light', 'Bright light', '强光'), ('hot_material', 'Hot material', '高温物料'), ('fire', 'Can start a fire', '可能引燃')]
# what an open brief already says about the tool, in the form's own fields
BRIEF_FIELDS = {
    'gripper': {'working_part': 'finger pads', 'working_part_kind': 'plane', 'control_1_name': 'opening', 'control_1_type': 'level', 'control_2_name': 'grip_force', 'control_2_type': 'level', 'reading_1_name': 'opening_now', 'reading_2_name': 'part_held'},
    'suction': {'working_part': 'sealing lip', 'working_part_kind': 'plane', 'control_1_name': 'vacuum', 'control_1_type': 'on/off', 'reading_1_name': 'vacuum_level', 'reading_2_name': 'part_held'},
    'soldering': {'working_part': 'tip', 'working_part_kind': 'point', 'control_1_name': 'tip_temperature', 'control_1_type': 'level', 'control_1_unit': '°C', 'reading_1_name': 'temperature_now', 'reading_1_unit': '°C', 'reading_2_name': 'ready'},
    'pipette': {'working_part': 'tip', 'working_part_kind': 'point', 'control_1_name': 'volume', 'control_1_type': 'level', 'control_2_name': 'take_in', 'control_2_type': 'on/off', 'reading_1_name': 'volume_held'},
    'turner': {'working_part': 'front edge', 'working_part_kind': 'edge'},
    'brush': {'working_part': 'bristles', 'working_part_kind': 'edge'},
}
LEVELS = ['0 passive', '1 sensing', '2 actuating']


def stage(t):
    """The file stage. Before the 3D code is there it is a still picture; every size in it is millimetres times --k."""
    ghost = ''.join(f'<i style="--at:{v}">{v}{" mm" if v == 50 else ""}</i>' for v in (50, 100))
    drawings = ''.join(f'<img data-brief-art="{b["slug"]}" data-src="/images/toolplace/{b["key"]}-night.webp" style="--side:{b["side"]}" width="{round(b["side"] * 6.4)}" height="{round((b["len"] + 18) * 3.2)}" alt="" hidden>' for b in BRIEFS)
    return f'''<div class="dropstage" data-stage data-state="empty">
          <div class="dropstage__still" aria-hidden="true">
            {img('module-night', 282, 83, '', ' class="dropstage__mod"')}
            {img('basalt-night', 282, 131, '', ' class="dropstage__base" fetchpriority="high"')}
            {img('wrist-night', 282, 259, '', ' class="dropstage__wrist"')}
            <div class="dropstage__ghost">{ghost}</div>
            {drawings}
          </div>
          <canvas class="dropstage__view" tabindex="-1" role="img" aria-label="{t('The end of a robot arm with Basalt and the tool module. Your tool will hang under them.', '机械臂末端、Basalt 和工具模块，你的工具会挂在它们下方')}" hidden></canvas>
          <p class="dropstage__cap">{t('The tool module sits between Basalt and your design.', '<span class="nb">Basalt 和<wbr>你的设计</span><span class="nb">之间是<wbr>工具模块</span>')}</p>
          <p class="dropstage__scale" aria-hidden="true" hidden><i></i><span>50 mm</span></p>
          <div class="dropstage__empty" data-empty>
            <h2 data-title data-brief-title="{t('This is the place for your {n}', '这里留给你的{n}')}">{t('See your tool on a robot arm', '看看你的工具装在机械臂上的样子')}</h2>
            <p class="dropstage__line" data-line data-brief-line="{t('If you already have a model, choose the file.', '已经有模型的话，可以选择文件')}" data-coarse-line="{t('STL, OBJ or 3MF', 'STL、OBJ 或 3MF')}">{t('Drop an STL, OBJ or 3MF file here, or choose one.', '把 STL、OBJ 或 3MF 文件拖到这里，或者选择文件')}</p>
            <p class="dropstage__go"><button type="button" class="btn btn--light" data-choose>{t('Choose a file', '选择文件')}</button><button type="button" class="line-link" data-try>{t('Try it with the screwdriver', '先用电动螺丝刀试一下')}</button></p>
            <p class="dropstage__private">{t('Your file stays on your computer. It is opened in this browser tab and is not uploaded.', '文件只在你的电脑上打开，不会上传')}</p>
          </div>
          <div class="dropstage__busy" data-busy hidden><i></i><span data-busy-text></span><button type="button" class="line-link" data-stop>{t('Stop', '停止')}</button></div>
          <p class="dropstage__over" aria-hidden="true">{t('Release to read the file', '松开即可读取')}</p>
          <p class="visually-hidden" role="status" data-status></p>
          <div class="flip flip--night dropstage__flip" role="group" aria-label="{t('View', '视图')}" data-flip hidden><button type="button" data-view="look" aria-pressed="false">{t.say('look')}</button><button type="button" data-view="robot" aria-pressed="true">{t.say('robot')}</button></div>
          <input class="visually-hidden" type="file" accept=".stl,.obj,.3mf,model/stl,model/obj,model/3mf" tabindex="-1" aria-hidden="true" data-file>
        </div>'''


def bench(t):
    """The file panel: stands in place of the introduction while a file hangs on the stage."""
    night = lambda name, items: chips(name, items).replace('class="chips"', 'class="chips chips--night"')
    return f'''<div class="bench" data-bench hidden>
          <div class="bench__top">
            <h2 class="t-h3" data-bench-title>{t('Your file', '你的文件')}</h2>
            <p class="bench__name" data-file-name></p>
          </div>
          <p class="bench__say" data-say></p>
          <details class="bench__unit" data-unit>
            <summary>{t('Wrong size? Change the unit', '尺寸不对？换一个单位')}</summary>
            <div role="group" aria-label="{t('Unit of the file', '文件单位')}">{night('file_unit', [(u, u) for u in ('mm', 'cm', 'm', 'in')])}</div>
            <p class="bench__note" data-unit-note hidden></p>
          </details>
          <div class="bench__turn">
            <div class="bench__row"><button type="button" class="btn btn--line" data-over>{t('Turn it over', '翻面')}</button><button type="button" class="btn btn--line" data-turn>{t('Turn 90°', '旋转 90°')}</button><span class="bench__side" data-side data-text="{t('Side {n} of 6', '第 {n} / 6 面')}"></span></div>
            <p class="bench__note">{t('The side that meets the tool module is up.', '朝上的一面贴着工具模块')}</p>
          </div>
          <div class="bench__acts">
            <button type="button" class="btn btn--light" data-own hidden>{t('Choose a file', '选择文件')}</button>
            <button type="button" class="btn btn--light" data-fill data-mine-only>{t('Fill in the form', '填入表单')}</button>
            <button type="button" class="btn btn--line" data-save-png data-mine-only>{t('Save picture', '保存图片')}</button>
            <button type="button" class="btn btn--line" data-save-ply data-mine-only>{t('Save the shape', '保存外形')}</button>
          </div>
          <div class="bench__notes" data-mine-only>
            <p class="bench__note">{t('Only the numbers go into the form. The file and its name stay on this device.', '表单里只有数字，文件和文件名都留在这台设备上')}</p>
            <p class="bench__note">{t('Put the saved shape next to your design files. We use it for the picture on your page.', '把保存的外形文件和设计文件放在一起，我们用它做页面上的外形图')}</p>
          </div>
          <p><button type="button" class="line-link" data-remove>{t('Remove the file', '移除文件')}</button></p>
        </div>'''


def lineup(t):
    """The maker's tool beside the five, all hanging from one line at one scale. The first place is drawn by drop.mjs."""
    five = ''.join(f'''
              <a class="lineup__tool" href="{t.tool(x)}" style="--side:{x['side']};--len:{x['len']}">{img(f"{x['key']}-points-day", round(x['side'] * 6.4), round((x['len'] + 18) * 3.2), '', ' loading="lazy"')}<span><b>{t.of(x['name'])}</b>{size(x)[2]} mm</span></a>''' for x in sorted(TOOLS, key=lambda x: -x['len']))          # the longest first: on a phone it stands beside the maker's tool
    marks = ''.join(f'<i style="--at:{v}">{v}{" mm" if v == 50 else ""}</i>' for v in range(50, 601, 50))
    return f'''
      <section class="band lineup" aria-labelledby="lineup-title" data-lineup hidden>
        <div class="wrap">
          <div class="band__head"><h2 id="lineup-title" class="t-h2">{t('Your tool beside the five', '你的工具和这五把并排')}</h2><p>{t('All six are drawn at one scale. Your tool is shown on this device only.', '六把工具按同一比例绘制，你的工具只显示在这台设备上')}</p></div>
          <div class="lineup__frame" tabindex="0" role="group" aria-label="{t('Six tools at one scale', '按同一比例绘制的六把工具')}">
            <div class="lineup__marks" aria-hidden="true">{marks}</div>
            <div class="lineup__row">
              <div class="lineup__tool lineup__tool--mine" data-mine><canvas role="img" aria-label="{t('Your tool as points under the tool module.', '以点显示的你的工具，挂在工具模块下方')}"></canvas><span><b data-mine-name>{t('Your tool', '你的工具')}</b><i data-mine-len></i></span></div>{five}
            </div>
          </div>
        </div>
      </section>'''


def publish(t):
    opt = f'<small>{t.say("optional")}</small>'
    mark = f'<small class="pub-from" data-from hidden>{t("from your file", "来自你的文件")}</small>'
    control = lambda i: f'''<div class="rowx" data-row><input name="control_{i}_name" aria-label="{t(f'Control {i}: name', f'控制项 {i}：名称')}" placeholder="{['heat', 'speed', '', ''][i - 1]}" maxlength="40"><select name="control_{i}_type" aria-label="{t(f'Control {i}: type', f'控制项 {i}：类型')}"><option value="">{t('Type', '类型')}</option><option value="on/off">{t('On / off', '开 / 关')}</option><option value="level">{t('Level', '数值')}</option></select><input name="control_{i}_unit" aria-label="{t(f'Control {i}: unit', f'控制项 {i}：单位')}" placeholder="%" maxlength="12"><input name="control_{i}_min" aria-label="{t(f'Control {i}: minimum', f'控制项 {i}：最小值')}" type="number" step="any" placeholder="0"><input name="control_{i}_max" aria-label="{t(f'Control {i}: maximum', f'控制项 {i}：最大值')}" type="number" step="any" placeholder="100"></div>'''
    reading = lambda i: f'''<div class="rowx rowx--2" data-row><input name="reading_{i}_name" aria-label="{t(f'Reading {i}: name', f'读数 {i}：名称')}" placeholder="{['on_time', 'temperature', '', ''][i - 1]}" maxlength="40"><input name="reading_{i}_unit" aria-label="{t(f'Reading {i}: unit', f'读数 {i}：单位')}" placeholder="{['s', '°C', '', ''][i - 1]}" maxlength="12"></div>'''
    licences = ''.join(f'<label><input type="radio" name="licence" value="{escape(v, quote=True)}" data-words="{escape(t(*w), quote=True)}"{" checked" if v == "Not decided" else ""}><b>{t(*a)}</b><span>{t(*b)}</span></label>' for v, a, b, w in LICENCES)
    hazards = '<div class="chips">' + ''.join(f'<label><input type="checkbox" name="hazard_{k}" value="yes" data-hazard="{en}"><span>{t(en, zh)}</span></label>' for k, en, zh in HAZARDS) + '</div>'
    unit = lambda id_, name, label, u, ph, more='', extra='': f'<div class="field field--unit"><label for="{id_}">{label}{more}</label><input id="{id_}" name="{name}" type="text" inputmode="decimal" maxlength="9" placeholder="{ph}"{extra}><i>{u}</i></div>'
    briefs = {b['slug']: {'name': t.of(b['name']), 'what': b['name']['en'], 'low': t(b['name']['en'].lower(), b['name']['zh']), 'art': f"/images/toolplace/{b['key']}-day.webp", 'level': LEVELS[b['level']], 'fields': BRIEF_FIELDS[b['key']]} for b in BRIEFS}
    fold_name = t('Add the details a robot needs', '补充机器人需要的数据')

    questions = f'''<div class="pub__q">
              <p class="pub-brief" data-brief-strip hidden><span class="pub-brief__art"><img alt="" width="64" height="64" data-brief-img></span><span>{t('You are answering the open brief:', '你正在回应公开征集：')} <b data-brief-name></b></span><a class="line-link" href="{t.url('publish/')}">{t('Not this one', '不是这个')}</a></p>
              <p class="pub-filled" data-filled tabindex="-1" hidden>{t(f'The size is filled in from your file. It is in “{fold_name}”.', f'<span class="nb">尺寸已从文件填好，</span><span class="nb">在“{fold_name}”里</span>')}</p>
              <div class="group">
                <div class="field big"><label for="f-what">{t('What is the tool?', '这是什么工具？')}</label><input id="f-what" name="tool_what" type="text" placeholder="{t('cable stripper', '剥线钳')}" maxlength="80" required data-k="what"></div>
                <div class="field big" data-link-field><label for="f-link">{t('Link to the design', '设计的链接')}<small data-link-opt hidden>{t.say('optional')}</small></label><input id="f-link" name="design_link" type="url" placeholder="https://" maxlength="300" inputmode="url" autocapitalize="off" spellcheck="false" required data-link data-none="{t('Files by email', '文件通过邮件发送')}">
                  <p class="field__hint" data-link-hint data-brief-hint="{t('No design yet? Send this now. We reply within one working day.', '还没有设计？可以先发送，我们在一个工作日内回复')}" data-none-hint="{t('Send the form. Then reply to our email with the files.', '先发送表单，再回复我们的邮件并附上文件')}">{t('A repository, a CAD page, a PDF or a product page that anyone can open.', '代码仓库、CAD 页面、PDF 或产品页，任何人都能打开即可')}</p>
                  <p class="pub-nolink" data-nolink hidden><button type="button" class="add" data-nolink-on>{t('My files are on my computer', '文件在我的电脑上')}</button><button type="button" class="add" data-nolink-off hidden>{t('I have a link', '我有链接')}</button></p>
                </div>
              </div>
              <div class="group">
                <fieldset class="field" data-licence><legend>{t('What may others do with it?', '别人可以怎么用它？')}</legend><div class="lic">{licences}</div>
                  <p class="field__hint" data-lic-hint data-none="{t('No repository given.', '没有填仓库')}">{t('If your repository has a licence, choose the first answer.', '如果仓库里已有许可，请选第一项')}</p></fieldset>
              </div>
              <div class="group">
                <fieldset class="field" data-build><legend>{t('If someone wants this tool built', '有人想要这把工具时')}{opt}</legend>{chips('build', [('I can build it', t('I can build it', '我可以制作')), ('Any workshop may build it', t('Any workshop may build it', '任何加工厂都可以制作')), ('Ask me each time', t('Ask me each time', '每次先问我'))])}
                  <p class="field__hint" data-build-nc hidden>{t('Your licence asks for your permission first.', '你选的许可要求先征得你的同意')}</p></fieldset>
              </div>
              <div class="group">
                <div class="form__row">
                  <div class="field"><label for="f-email">{t('Email', '邮箱')}</label><input id="f-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" inputmode="email" maxlength="254" required></div>
                  <div class="field"><label for="f-name">{t('Name on the page', '页面上的署名')}{opt}</label><input id="f-name" name="name" type="text" autocomplete="name" maxlength="100" aria-describedby="f-name-help">
                    <p class="field__hint" id="f-name-help">{t('Without a name the page says “Designer not named”.', '不填的话，页面上写“设计者未署名”')}</p></div>
                </div>
              </div>
              <details class="fold" data-fold>
                <summary><span>{fold_name}<small>{t('Optional. What you fill in here appears in the preview at once.', '选填，这里填的内容会立刻出现在预览里')}</small></span><span class="fold__count" data-count-filled data-of="{t('{n} of 12 filled', '已填 {n} / 12')}"></span></summary>
                <div>
                  <p class="starter" data-starter hidden><button class="add" type="button" data-example>{t('Show the clothes iron as an example', '用熨斗做示例')}</button><span data-example-on hidden>{t("These are the clothes iron's details. Replace them with yours.", '这些是熨斗的数据，请换成你的')} <button class="add" type="button" data-clear>{t('Clear the details', '清空')}</button></span></p>
                  <div class="group">
                    <h3>{t('What the tool does', '工具说明')}<small>{t('Write short sentences, in English if you can.', '请用短句，可以写中文，我们会译成英文')}</small></h3>
                    <div class="field"><label for="f-does">{t('Does', '做什么')}</label><input id="f-does" name="tool_does" type="text" placeholder="Removes the jacket from the end of a cable." maxlength="140" data-k="does"></div>
                    <div class="field"><label for="f-use">{t('Use', '怎么用')}</label><textarea id="f-use" name="card_use" rows="2" maxlength="300" data-k="use" placeholder="Put the cable end in the slot. Set grip to on. Pull back 30 mm."></textarea></div>
                    <div class="field"><label for="f-avoid">{t('Avoid', '不能做什么')}</label><textarea id="f-avoid" name="card_avoid" rows="2" maxlength="300" data-k="avoid" placeholder="Do not use it on a live cable."></textarea></div>
                    <div class="form__row">
                      <div class="field"><label for="f-done">{t('Done', '怎样算完成')}</label><textarea id="f-done" name="card_done" rows="2" maxlength="160" data-k="done" placeholder="The copper is bare."></textarea></div>
                      <div class="field"><label for="f-fail">{t('Fail', '出错时怎么办')}</label><textarea id="f-fail" name="card_fail" rows="2" maxlength="160" data-k="fail" placeholder="The jacket slips: set grip to off and try again."></textarea></div>
                    </div>
                    <p class="field__hint pub-over" data-over hidden></p>
                  </div>
                  <div class="group">
                    <fieldset class="field"><legend class="pub-h">{t('Level', '等级')}</legend>{chips('level', [(LEVELS[0], t('0 passive', '0 无源')), (LEVELS[1], t('1 sensing', '1 可读数')), (LEVELS[2], t('2 actuating', '2 可控制'))])}</fieldset>
                  </div>
                  <div class="group">
                    <h3>{t('Body', '本体')}<small>{t('Sizes are those of your part, without the tool module.', '尺寸指你的部分，不含工具模块')}</small></h3>
                    <div class="form__row form__row--3">
                      {unit('f-x', 'size_x_mm', t('Width', '宽'), 'mm', '60', mark)}
                      {unit('f-y', 'size_y_mm', t('Depth', '深'), 'mm', '60', mark)}
                      {unit('f-z', 'size_z_mm', t('Length', '长'), 'mm', '180', mark)}
                    </div>
                    <div class="form__row form__row--3">
                      {unit('f-mass', 'mass_kg', t('Mass', '质量'), 'kg', '0.4', '', ' aria-describedby="f-mass-help"')}
                      {unit('f-com', 'com_z_mm', t('Balance point, from the top of your part', '平衡点，距你的部分顶面'), 'mm', '85', '', ' aria-describedby="f-mass-help"').replace('class="field field--unit"', 'class="field field--unit pub-wide"')}
                    </div>
                    <p class="field__hint" id="f-mass-help">{t('Weigh the built tool and find its balance point. Leave both empty if it is not built yet.', '请用实物称质量、找平衡点，还没做出来可以留空')}</p>
                  </div>
                  <div class="group">
                    <h3>{t('Working part', '工作部位')}<small>{t('The part that touches the work.', '接触工件的部位')}</small></h3>
                    <div class="form__row form__row--3 form__row--site">
                      <div class="field"><label for="f-site">{t('Name', '名称')}</label><input id="f-site" name="working_part" type="text" placeholder="{t('blade', '英文，如 blade')}" maxlength="40"></div>
                      {unit('f-press0', 'press_min_n', t('Press force, from', '下压力，最小'), 'N', '2')}
                      {unit('f-press', 'press_max_n', t('to', '最大'), 'N', '30')}
                    </div>
                    <fieldset class="field"><legend>{t('Its shape', '形状')}</legend>{chips('working_part_kind', [('point', t('Point', '点')), ('edge', t('Edge', '边')), ('plane', t('Face', '面'))])}</fieldset>
                  </div>
                  <div class="group" data-needs="2">
                    <h3>{t('Controls', '控制项')}<small>{t('What the robot can set.', '机器人能设定的量')}</small></h3>
                    <div class="rows"><div class="rowx rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Type', '类型')}</span><span>{t('Unit', '单位')}</span><span>{t('Min', '最小')}</span><span>{t('Max', '最大')}</span></div>{''.join(control(i) for i in range(1, 5))}</div>
                    <button class="add" type="button" data-add hidden>{t('Add a control', '再加一项')}</button>
                  </div>
                  <div class="group" data-needs="1">
                    <h3>{t('Readings', '读数')}<small>{t('What the tool reports.', '工具回传的量')}</small></h3>
                    <div class="rows"><div class="rowx rowx--2 rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Unit', '单位')}</span></div>{''.join(reading(i) for i in range(1, 5))}</div>
                    <button class="add" type="button" data-add hidden>{t('Add a reading', '再加一项')}</button>
                  </div>
                  <div class="group" data-needs="1">
                    <h3>{t('Power', '供电')}</h3>
                    <div class="form__row form__row--3">{unit('f-amp', 'max_current_a', t('Largest current at 24 V', '24 V 下的最大电流'), 'A', '1.5', '', ' aria-describedby="f-amp-help"')}</div>
                    <p class="field__hint" id="f-amp-help">{t(f'Basalt passes up to 3{chr(160)}A (72{chr(160)}W) to a tool.', 'Basalt 给工具最大 3 A（72 W）')}</p>
                  </div>
                  <div class="group">
                    <fieldset class="field"><legend class="pub-h">{t('Main hazards', '主要危险')}</legend>{hazards}</fieldset>
                  </div>
                  <div class="group"><div class="field"><label for="f-notes" class="pub-h">{t('Notes', '备注')}</label><textarea id="f-notes" name="notes" rows="3" maxlength="3000"></textarea></div></div>
                  <div class="group"><label class="pub-check"><input type="checkbox" name="goal" value="Only the ToolIF description" data-goal><span>{t('Do not list it. I only want the ToolIF description.', '暂不上架，我只需要 ToolIF 描述')}</span></label></div>
                </div>
              </details>
            </div>'''

    hints = [('what', t('What is the tool?', '这是什么工具？')), ('does', t('Does', '做什么')), ('use', t('Use', '怎么用')), ('avoid', t('Avoid', '不能做什么')), ('done', t('Done', '怎样算完成')), ('fail', t('Fail', '出错时怎么办'))]
    marks = ''.join(f'<span class="wc__mm" style="--at:{v}">{v}{"<i> mm</i>" if v == 50 else ""}</span>' for v in range(50, 601, 50))
    preview = f'''<details class="pv" data-preview open>
              <summary><h2 id="pv-title">{t('Your listing', '你的条目')}</h2><span class="pv__bar" aria-hidden="true"><b data-pv-what data-none="{t('Your tool', '你的工具')}">{t('Your tool', '你的工具')}</b><span data-pv-bytes data-text="{t('Preview · {n} / 512 bytes', '预览 · {n} / 512 字节')}">{t('Preview', '预览')}</span></span></summary>
              <div class="pv__body" aria-live="off">
                <h3>{t('Your card on ToolPlace', '你的工具在 ToolPlace 上的卡片')}</h3>
                <div class="wc pv__card">
                  <div class="wc__board"><div aria-hidden="true">{marks}</div><canvas data-pv-shape role="img" aria-label="{t('The outline of your tool under the tool module.', '你的工具挂在工具模块下方的外形')}"></canvas></div>
                  <div class="wc__text"><p class="t-h3" data-pv-what data-none="{t('Your tool', '你的工具')}">{t('Your tool', '你的工具')}</p><p data-pv-does data-none="{t('Drop a file or enter the size to see the outline.', '拖入文件或填写尺寸后显示外形')}" data-shown="{t('What the tool does stands here.', '这里写工具做什么')}"></p><p class="wc__nums" data-pv-nums data-len="{t('{n} mm<i> long without the module</i>', '<i>不含模块长 </i>{n} mm')}" hidden></p><p class="pv__by" data-pv-by data-none="{t('Designer not named', '设计者未署名')}" data-text="{t('By {n}', '{n} 设计')}">{t('Designer not named', '设计者未署名')}</p><p class="pv__lic" data-pv-lic>{t(*LICENCES[-1][3])}</p></div>
                </div>
                <h3>{t('What the robot will read', '机器人读到的内容')}</h3>
                <div class="pv__robot" data-pv-robot>
                  <div class="meter" data-pv-meter data-text="{t('{n} / 512 bytes', '{n} / 512 字节')}"><i></i><span>{t('0 / 512 bytes', '0 / 512 字节')}</span></div>
                  <div class="pv__scroll" tabindex="-1">
                    <dl class="card" lang="en" data-pv-card>{''.join(f'<div><dt>{k}</dt><dd data-k="{k}" data-hint="{h}"></dd></div>' for k, h in hints)}</dl>
                    <div class="live__panel" data-pv-panel hidden></div>
                  </div>
                </div>
              </div>
            </details>'''

    manual = f'<a href="{t.url("manual/")}#stack">'
    own = kv([(t('Your files', '你的文件'), t('They stay at your link. ToolPlace shows a page, a description and a shape made of points from your design.', '留在你的链接里。ToolPlace 展示页面、描述，以及由你的设计生成的点云外形')),
              (t('Your rights', '你的权利'), t('All rights stay with you. The page shows the licence you chose.', '所有权利归你，页面显示你选的许可')),
              (t('The mount', '安装接口'), t(f'What a tool needs to sit on Basalt is in {manual}the Manual</a>. Every tool needs a tool module from Xilume, which is coming next.', f'工具装上 Basalt 需要什么，写在{manual}使用手册</a>里。每把工具都需要熙联迈的工具模块，工具模块即将推出')),
              (t('Taking it down', '下架'), t('Write to <a href="mailto:contact@xilume.co">contact@xilume.co</a> and we take the page, the description and the shape down.', '写信到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>，我们撤下页面、描述和外形'))], 'pub-own')
    after = steps([(t('We check the link', '我们核对链接'), t('We check that the files open and the licence is clear, and reply within one working day.', '确认文件能打开、许可明确，并在一个工作日内回复')),
                   (t('We write the description with you', '我们和你一起写描述'), t('It is written in ToolIF 1.0. The first description costs nothing.', '用 ToolIF 1.0 格式写，第一份描述不收费')),
                   (t('Your tool is listed', '工具上架'), t('The page shows your name, your link and your licence.', '页面写明你的名字、链接和许可'))])
    policy = t.url('policy/')
    end = f'''<div class="pub__end">
              {own}
              <p class="pub-allow">{t('Sending allows Xilume to show your design on ToolPlace with its description and its shape.', '发送即表示同意熙联迈在 ToolPlace 上展示你的设计及其描述和外形')} <a class="line-link" href="{policy}">{t('ToolPlace rules', 'ToolPlace 规则')}</a></p>
              {end_of_form(t, t('Send design', '发送设计'),
                           f'Your details are used to list your tool and to pass requests for it to you. <span class="pub-part"><a href="{policy}#data">What happens to your data</a> · <a href="https://formsubmit.co/privacy.pdf">FormSubmit’s privacy policy</a></span>',
                           f'你的信息用于上架工具，以及把相关需求转给你。<span class="pub-part"><a href="{policy}#data">你的数据怎么处理</a> · <a href="https://formsubmit.co/privacy.pdf">FormSubmit 隐私政策</a></span>',
                           f'<a class="line-link" href="/toolif/describe/toolif-tool-form.pdf">{t("Download blank form (PDF)", "下载空白表格（PDF，英文）")}</a>')}
              <div class="pub-next">
                <h2 class="t-h3">{t('What happens next', '接下来会发生什么')}</h2>
                {after}
              </div>
            </div>'''

    auto = reply(t, 'We have received your design. We will look at it and reply within one working day.' + chr(10) + 'Next you get our questions about the tool. To show a photo of your tool on the page, reply to this email with it.',
                 '我们已收到你的设计，会先看一遍，并在一个工作日内回复。' + chr(10) + '接下来你会收到我们关于工具的几个问题。想在页面上放工具的照片，请回复这封邮件并附上。')
    form = f'''<form class="form pub" method="post" action="https://formsubmit.co/contact@xilume.co" data-tool-form data-briefs="{escape(json.dumps(briefs, ensure_ascii=False), quote=True)}">
            {hidden(t, 'publish/', 'ToolPlace design', auto, sent='publish/sent/')}
            <input type="hidden" name="brief" value="" data-brief>
            <input class="visually-hidden" type="checkbox" name="design_link_note" value="files by email" tabindex="-1" aria-hidden="true" data-link-note>
            <input type="hidden" name="shape_points" value="" data-shape="points" data-say="{t('Shape', '外形')}">
            <input type="hidden" name="shape_origin" value="" data-shape="origin">
            <input type="hidden" name="tool_json" value="" data-json>
            <textarea name="description" hidden aria-hidden="true" tabindex="-1" data-compiled></textarea>
            <h2 class="visually-hidden">{t('Your design', '你的设计')}</h2>
            {questions}
            {preview}
            {end}
          </form>'''

    facts = kv([(t('0%', '佣金 0%'), t('commission, and no listing fee', '没有上架费')), (t('All rights', '全部权利'), t('stay with you', '归你')), (t('No account', '不用注册'), t('an email address is enough', '有邮箱就行'))], 'pubfacts')
    body = f'''
    <section class="pubtop" aria-labelledby="top-title">
      <div class="wrap pubtop__grid" data-publish>
        <h1 id="top-title" class="t-display">{t.say('publish')}</h1>
        <div class="pubtop__intro" data-intro>
          <p class="pubtop__lede" data-lede>{t('Keep your files where they are. ToolPlace adds a page, a description that robots can read, and requests from people who use robot arms.', '文件留在原处。ToolPlace 为你的设计加上页面、机器人能读的描述，以及用机械臂的人提交的需求')}</p>
          <p class="pubtop__lede" data-lede-brief hidden>{t('You are answering the open brief: <b data-brief-name></b>. If you have no design yet, send the form now, and we reply within one working day.', '你正在回应公开征集：<b data-brief-name></b>。还没有设计的话，可以先发送表单，我们在一个工作日内回复')} <a class="line-link" href="{t.url('publish/')}">{t('Not this one', '不是这个')}</a></p>
          <div class="pubtop__facts">
            {facts}
            <p><a class="line-link" href="{t.url('screwdriver/')}">{t('See what a tool page looks like', '看看工具页的样子')}</a></p>
          </div>
        </div>
        {stage(t)}
        {bench(t)}
      </div>
    </section>

    <div class="sheet">{lineup(t)}
      <section class="band" aria-label="{t('Design form', '设计表单')}">
        <div class="wrap">
          {form}
        </div>
      </section>
    </div>'''
    page(t, 'publish/', t('Publish an end effector design, 0% commission | ToolPlace', '发布机械臂末端工具设计，佣金 0% | ToolPlace'),
         t('Drop your file to see your tool on a robot arm, then list it with a link, a licence and an email. 0% commission, no listing fee, all rights stay with you.',
           '拖入文件，先看工具装在机械臂上的样子，再用一个链接、一份许可和一个邮箱发布。佣金 0%，没有上架费，权利都归你'),
         body, 'publish', ('/toolif/viewer.js', '/toolplace/toolplace.js', '/toolplace/forms.js', '/toolplace/publish.js', '/toolplace/carry.js', '/toolplace/drop.mjs'), ('forms', 'publish'),
         image='/images/toolplace/og-publish.jpg', image_alt=t('A screwdriver shown as points under Basalt.', '以点显示的螺丝刀，挂在 Basalt 下方'),
         trail=[(t.say('publish'), SITE + t.url('publish/'))],
         head='\n  <noscript><style>.dropstage__empty, .pv > summary .pv__bar { display: none; }</style></noscript>')
