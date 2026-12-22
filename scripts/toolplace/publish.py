"""/toolplace/publish/: drop a file and see the tool on the arm, then a name, a link, a licence and an email. Everything else is optional.
The stage is toolplace/drop.mjs, the form is toolplace/publish.js. The page works without either: it is a plain form."""
from html import escape
import json

from .core import BRIEFS, SITE, TOOLS, img, kv, page, size, steps
from .forms import chips, end_of_form, hidden, reply

LICENCES = [
    ('As in repository', ('The licence already in my repository', '沿用仓库里已有的许可'), ('We read it there and show it on the page.', '我们从仓库读取，并显示在页面上'), ('The licence in your repository', '沿用仓库里的许可')),
    ('Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', ('Anyone may build and sell it', '任何人都可以制作和销售'), ('CERN-OHL-P, MIT, Apache-2.0 or CC BY. You are named as the designer.', 'CERN-OHL-P、MIT、Apache-2.0 或 CC BY，注明你是设计者'), ('Anyone may build and sell it', '任何人可以制作和销售')),
    ('Share-alike (CERN-OHL-S, CC BY-SA)', ('Anyone may build and sell it, and must share changes', '任何人都可以制作和销售，改动也要公开'), ('CERN-OHL-S or CC BY-SA.', 'CERN-OHL-S 或 CC BY-SA'), ('Changes must be shared', '改动须同样公开')),
    ('Non-commercial (for example CC BY-NC)', ('Selling needs your permission', '销售须先征得你的同意'), ('For example CC BY-NC.', '例如 CC BY-NC'), ('Selling needs your permission', '销售须征得你同意')),
    ('Not decided', ('Not decided yet', '还没想好'), ('We go through the options with you by email.', '我们用邮件和你一起选'), ('Licence to be decided', '许可待定')),
]
HAZARDS = [('hot_surface', 'Hot surface', '高温表面'), ('sharp_edge', 'Sharp edge', '锋利边缘'), ('moving_blade', 'Moving blade', '运动刀片'),
           ('rotating_part', 'Rotating part', '旋转部件'), ('bright_light', 'Bright light', '强光'), ('hot_material', 'Hot material', '高温物料')]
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
    ghost = ''.join(f'<i style="--at:{v}">{v}{" mm" if v == 50 else ""}</i>' for v in (50, 100, 150))
    drawings = ''.join(f'<img data-brief-art="{b["slug"]}" data-src="/images/toolplace/{b["key"]}-night.webp" style="--side:{b["side"]}" width="{round(b["side"] * 6.4)}" height="{round((b["len"] + 18) * 3.2)}" alt="" hidden>' for b in BRIEFS)
    return f'''<div class="dropstage" data-stage data-state="empty">
          <div class="dropstage__still" aria-hidden="true">
            {img('wrist-night', 282, 259, '', ' class="dropstage__wrist"')}
            {img('basalt-night', 282, 131, '', ' class="dropstage__base" fetchpriority="high"')}
            <div class="dropstage__ghost">{ghost}</div>
            {drawings}
          </div>
          <canvas class="dropstage__view" tabindex="0" role="img" aria-label="{t('The end of a robot arm with Basalt on it. Your tool will hang under it.', '机械臂末端和装在上面的 Basalt，你的工具会挂在它下方')}" hidden></canvas>
          <p class="dropstage__scale" aria-hidden="true" hidden><i></i><span>50 mm</span></p>
          <div class="dropstage__empty" data-empty>
            <h2>{t('See your tool on a robot arm', '看看你的工具装在机械臂上的样子')}</h2>
            <p class="dropstage__line" data-line>{t('Drop an STL, OBJ or 3MF file here, or choose one.', '把 STL、OBJ 或 3MF 文件拖到这里，或者选择文件')}</p>
            <p class="dropstage__go"><button type="button" class="btn btn--light" data-choose data-coarse="{t('Choose an STL, OBJ or 3MF file', '选择 STL、OBJ 或 3MF 文件')}">{t('Choose a file', '选择文件')}</button><button type="button" class="line-link" data-try>{t('Try it with the screwdriver', '先用螺丝刀试一下')}</button></p>
            <p class="dropstage__private">{t('The file is read in this browser tab and is not uploaded.', '文件只在这个浏览器标签页里读取，不会上传')}</p>
          </div>
          <div class="dropstage__busy" data-busy hidden><i></i><span data-busy-text></span><button type="button" class="line-link" data-stop>{t('Stop', '停止')}</button></div>
          <p class="dropstage__over" aria-hidden="true">{t('Release to read the file', '松开即可读取')}</p>
          <div class="flip flip--night dropstage__flip" role="group" aria-label="{t('View', '视图')}" data-flip hidden><button type="button" data-view="look" aria-pressed="false">{t.say('look')}</button><button type="button" data-view="robot" aria-pressed="true">{t.say('robot')}</button></div>
          <input class="visually-hidden" type="file" accept=".stl,.obj,.3mf,model/stl,model/obj,model/3mf" tabindex="-1" aria-hidden="true" data-file>
        </div>'''


def bench(t):
    """Shown once a file is placed: the three choices the page made for the maker, and what to do with the result."""
    night = lambda name, items: chips(name, items).replace('class="chips"', 'class="chips chips--night"')
    sides = [(a, a.replace('-', '−').upper()) for a in ('+x', '-x', '+y', '-y', '+z', '-z')]
    return f'''<div class="bench" data-bench hidden>
          <p class="bench__say" role="status" data-say></p>
          <fieldset class="bench__set"><legend>{t('Unit of the file', '文件单位')}</legend>{night('file_unit', [(u, u) for u in ('mm', 'cm', 'm', 'in')])}<p class="bench__note" data-unit-note hidden></p></fieldset>
          <fieldset class="bench__set"><legend>{t('Which side meets the mount?', '哪一面贴着底座？')}</legend><div class="bench__row">{night('file_side', sides)}<button type="button" class="btn btn--line" data-turn>{t('Turn 90°', '旋转 90°')}</button></div><p class="bench__note" data-side-note>{t('We picked the flat side that a mount fits best. Choose another if it is wrong.', '已选最适合装底座的平面，不对的话请换一个')}</p></fieldset>
          <fieldset class="bench__set"><legend>{t('Working part at the far end', '最远端的工作部位')}</legend>{night('file_work', [('point', t('Point', '点')), ('edge', t('Edge', '边')), ('plane', t('Face', '面'))])}</fieldset>
          <div class="bench__acts">
            <button type="button" class="btn btn--light" data-fill>{t('Fill in the form', '填入表单')}</button>
            <button type="button" class="btn btn--line" data-save-json>{t('Save tool.json', '保存 tool.json')}</button>
            <button type="button" class="btn btn--line" data-save-ply>{t('Save shape.ply', '保存 shape.ply')}</button>
            <button type="button" class="btn btn--line" data-save-png>{t('Save picture', '保存图片')}</button>
            <button type="button" class="line-link" data-remove>{t('Remove the file', '移除文件')}</button>
          </div>
        </div>'''


def readout(t):
    rows = [('size', t('Size', '尺寸')), ('points', t('Points', '点数')), ('volume', t('Volume', '体积')), ('centre', t('Centre of volume', '体积中心')), ('work', t('Working part', '工作部位'))]
    return f'''<div class="dropread" data-read hidden>
          <dl>{''.join(f'<div><dt>{name}</dt><dd data-r="{key}"></dd></div>' for key, name in rows)}</dl>
          <p class="dropread__note" data-note-centre>{t('The centre of volume equals the centre of mass only if the tool is one solid material. Weigh the built tool for its mass.', '只有整把工具是同一种实心材料时，体积中心才等于质心。质量请称实物')}</p>
          <p class="dropread__note" data-note-open hidden></p>
        </div>'''


def lineup(t):
    """The maker's tool beside the five, all hanging from one line at one scale. The first place is drawn by drop.mjs."""
    five = ''.join(f'''
              <a class="lineup__tool" href="{t.tool(x)}" style="--side:{x['side']};--len:{x['len']}">{img(f"{x['key']}-points-day", round(x['side'] * 6.4), round((x['len'] + 18) * 3.2), '', ' loading="lazy"')}<span><b>{t.of(x['name'])}</b>{size(x)[2]} mm</span></a>''' for x in sorted(TOOLS, key=lambda x: x['len']))
    marks = ''.join(f'<i style="--at:{v}">{v}{" mm" if v == 50 else ""}</i>' for v in range(50, 451, 50))
    return f'''
      <section class="band lineup" aria-labelledby="lineup-title" data-lineup hidden>
        <div class="wrap">
          <div class="band__head"><h2 id="lineup-title" class="t-h2">{t('Your tool beside the five', '你的工具和这五把并排')}</h2><p>{t('All six are drawn at one scale. Your tool is shown on this device only.', '六把工具按同一比例绘制，你的工具只显示在这台设备上')}</p></div>
          <div class="lineup__frame" tabindex="0" role="group" aria-label="{t('Six tools at one scale', '按同一比例绘制的六把工具')}">
            <div class="lineup__marks" aria-hidden="true">{marks}</div>
            <div class="lineup__row">
              <div class="lineup__tool lineup__tool--mine" data-mine><canvas role="img" aria-label="{t('Your tool as points.', '以点显示的你的工具')}"></canvas><span><b data-mine-name>{t('Your tool', '你的工具')}</b><i data-mine-len></i></span></div>{five}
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
    briefs = {b['slug']: {'name': t.of(b['name']), 'what': b['name']['en'].lower(), 'key': b['key'], 'level': LEVELS[b['level']], 'fields': BRIEF_FIELDS[b['key']]} for b in BRIEFS}

    questions = f'''<div class="pub__q">
              <p class="pub-brief" data-brief-strip hidden><span class="pub-brief__art"><img alt="" width="64" height="64" data-brief-img></span><span>{t('You are answering the open brief:', '你正在回应公开征集：')} <b data-brief-name></b></span><a class="line-link" href="{t.url('publish/')}">{t('Not this one', '不是这个')}</a></p>
              <div class="group">
                <div class="field big"><label for="f-what">{t('What is the tool?', '这是什么工具？')}</label><input id="f-what" name="tool_what" type="text" placeholder="{t('cable stripper', '剥线钳')}" maxlength="80" required data-k="what"></div>
                <div class="field big" data-link-field><label for="f-link">{t('Link to the design', '设计的链接')}<small data-link-opt hidden>{t.say('optional')}</small></label><input id="f-link" name="design_link" type="url" placeholder="https://" maxlength="300" inputmode="url" required data-link>
                  <p class="field__hint" data-link-hint data-brief-hint="{t('No design yet? Send this now. We reply within one working day and send you the mount drawing.', '还没有设计？可以先发出。我们在一个工作日内回复，并把安装图发给你')}" data-none-hint="{t('Send the form. Then reply to our email with the files.', '先发出表单，再回复我们的邮件并附上文件')}">{t('A repository, a CAD page, a PDF or a product page that anyone can open.', '代码仓库、CAD 页面、PDF 或产品页，任何人都能打开即可')}</p>
                  <p class="pub-nolink" data-nolink hidden><button type="button" class="add" data-nolink-on>{t('My files are on my computer', '文件在我的电脑上')}</button><button type="button" class="add" data-nolink-off hidden>{t('I have a link', '我有链接')}</button></p>
                </div>
              </div>
              <div class="group">
                <fieldset class="field" data-licence><legend>{t('What may others do with it?', '别人可以怎么用它？')}</legend><div class="lic">{licences}</div></fieldset>
              </div>
              <div class="group">
                <fieldset class="field" data-build><legend>{t('If someone wants this tool built', '有人想要这把工具时')}</legend>{chips('build', [('I can build it', t('I can build it', '我可以制作')), ('Any workshop may build it', t('Any workshop may build it', '任何加工厂都可以制作')), ('Ask me each time', t('Ask me each time', '每次先问我'))])}
                  <p class="field__hint" data-build-nc hidden>{t('Your licence asks sellers to ask you first.', '你选的许可要求销售前先问你')}</p>
                  <p class="field__hint">{t('Requests come to Xilume first. We write to you before a quote goes out.', '需求先到熙联迈，报价发出前我们会先联系你')}</p></fieldset>
              </div>
              <div class="group">
                <div class="form__row">
                  <div class="field"><label for="f-email">{t('Email', '邮箱')}</label><input id="f-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" inputmode="email" maxlength="254" required></div>
                  <div class="field"><label for="f-name">{t('Name on the page', '页面上的署名')}{opt}</label><input id="f-name" name="name" type="text" autocomplete="name" maxlength="100"></div>
                </div>
              </div>
              <details class="fold" data-fold>
                <summary><span>{t("Write the robot's card yourself", '自己写机器人读的卡片')}<small>{t('Optional. What you fill in here appears in the preview at once.', '选填，这里填的内容会立刻出现在预览里')}</small></span><span class="fold__count" data-count-filled data-of="{t('{n} of 12 filled', '已填 {n} / 12')}"></span></summary>
                <div>
                  <p class="starter" data-starter hidden><button class="add" type="button" data-example>{t('Show the clothes iron as an example', '用熨斗做示例')}</button><span data-example-on hidden>{t("These are the clothes iron's details. Replace them with yours.", '这些是熨斗的数据，请换成你的')} <button class="add" type="button" data-clear>{t('Clear the details', '清空')}</button></span></p>
                  <div class="group">
                    <h3>{t('What the tool does', '工具说明')}<small>{t('Write short sentences, in English if you can.', '请用短句，可以写中文，我们会译成英文')}</small></h3>
                    <div class="field"><label for="f-does">{t('Does', '做什么')}</label><input id="f-does" name="tool_does" type="text" placeholder="Removes the jacket from the end of a cable." maxlength="140" data-k="does"></div>
                    <div class="field"><label for="f-use">{t('Use', '怎么用')}</label><textarea id="f-use" name="card_use" rows="2" maxlength="300" data-k="use" placeholder="Put the cable end in the slot. Set grip to on. Pull back 30 mm."></textarea></div>
                    <div class="field"><label for="f-avoid">{t('Avoid', '不能做什么')}</label><textarea id="f-avoid" name="card_avoid" rows="2" maxlength="300" data-k="avoid" placeholder="Do not use it on a live cable."></textarea></div>
                    <div class="form__row">
                      <div class="field"><label for="f-done">{t('Done', '怎样算完成')}</label><input id="f-done" name="card_done" type="text" placeholder="The copper is bare." maxlength="160" data-k="done"></div>
                      <div class="field"><label for="f-fail">{t('Fail', '出错时怎么办')}</label><input id="f-fail" name="card_fail" type="text" placeholder="The jacket slips: set grip to off and try again." maxlength="160" data-k="fail"></div>
                    </div>
                    <p class="field__error pub-over" data-over hidden></p>
                  </div>
                  <div class="group">
                    <fieldset class="field"><legend class="pub-h">{t('Level', '等级')}</legend>{chips('level', [(LEVELS[0], t('0 passive', '0 无源')), (LEVELS[1], t('1 sensing', '1 可读数')), (LEVELS[2], t('2 actuating', '2 可控制'))])}</fieldset>
                  </div>
                  <div class="group">
                    <h3>{t('Body', '本体')}<small>{t('Length is measured from the mount face.', '长度从安装面算起')}</small></h3>
                    <div class="form__row form__row--4">
                      {unit('f-mass', 'mass_kg', t('Mass', '质量'), 'kg', '0.4', '', ' aria-describedby="f-mass-help"')}
                      {unit('f-x', 'size_x_mm', t('Width', '宽'), 'mm', '60', mark)}
                      {unit('f-y', 'size_y_mm', t('Depth', '深'), 'mm', '60', mark)}
                      {unit('f-z', 'size_z_mm', t('Length', '长'), 'mm', '180', mark)}
                    </div>
                    <p class="field__hint" id="f-mass-help" data-mass-help data-text="{t('Volume {v} cm³. Weigh the built tool for the mass.', '体积 {v} cm³，质量请称实物')}" hidden></p>
                    <div class="form__row">
                      {unit('f-com', 'com_z_mm', t('Centre of mass from the mount face', '质心到安装面的距离'), 'mm', '85', mark, ' aria-describedby="f-com-help"')}
                      <p class="field__hint pub-beside" id="f-com-help" data-com-help hidden>{t('Filled from the shape. It is right only if the tool is one solid material.', '由外形算出，只有整把工具是同一种实心材料时才准确')}</p>
                    </div>
                  </div>
                  <div class="group">
                    <h3>{t('Working part', '工作部位')}<small>{t('The part that touches the work.', '接触工件的部位')}</small></h3>
                    <div class="form__row">
                      <div class="field"><label for="f-site">{t('Name', '名称')}</label><input id="f-site" name="working_part" type="text" placeholder="{t('blade', '英文，如 blade')}" maxlength="40"></div>
                      {unit('f-press', 'press_max_n', t('Press limit', '最大下压力'), 'N', '30')}
                    </div>
                    <fieldset class="field"><legend>{t('Its shape', '形状')}{mark}</legend>{chips('working_part_kind', [('point', t('Point', '点')), ('edge', t('Edge', '边')), ('plane', t('Face', '面'))])}</fieldset>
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
                    <div class="form__row">{unit('f-amp', 'max_current_a', t('Largest current at 24 V', '24 V 下的最大电流'), 'A', '1.5', '', ' aria-describedby="f-amp-help"')}<p class="field__hint pub-beside" id="f-amp-help">{t(f'Basalt passes up to 3{chr(160)}A.', 'Basalt 最大通过 3 A')}</p></div>
                  </div>
                  <div class="group">
                    <fieldset class="field"><legend class="pub-h">{t('Hazards', '危险')}</legend>{hazards}</fieldset>
                  </div>
                  <div class="group"><div class="field"><label for="f-notes" class="pub-h">{t('Notes', '备注')}</label><textarea id="f-notes" name="notes" rows="3" maxlength="3000"></textarea></div></div>
                  <div class="group"><label class="pub-check"><input type="checkbox" name="goal" value="Only the ToolIF description" data-goal><span>{t('Do not list it. I only want the ToolIF description.', '暂不上架，我只需要 ToolIF 描述')}</span></label></div>
                </div>
              </details>
              {kv([(t('Your files', '你的文件'), t('They stay at your link. ToolPlace links to them and does not copy them.', '留在你的链接里，ToolPlace 只链接，不复制')),
                   (t('Your rights', '你的权利'), t('All rights stay with you. The page shows the licence you chose.', '所有权利归你，页面显示你选的许可')),
                   (t('Before it is public', '公开之前'), t('We send you the page first. It goes live when you say yes.', '页面先发给你看，你同意后才上线')),
                   (t('Taking it down', '下架'), t('Write to <a href="mailto:contact@xilume.co">contact@xilume.co</a> and the page is removed.', '写信到 <a href="mailto:contact@xilume.co">contact@xilume.co</a>，页面随即撤下'))], 'pub-own')}
            </div>'''

    hints = [('what', t('What is the tool?', '这是什么工具？')), ('does', t('Does', '做什么')), ('use', t('Use', '怎么用')), ('avoid', t('Avoid', '不能做什么')), ('done', t('Done', '怎样算完成')), ('fail', t('Fail', '出错时怎么办'))]
    marks = ''.join(f'<span class="wc__mm" style="--at:{v}">{v}{" mm" if v == 50 else ""}</span>' for v in range(50, 201, 50))
    preview = f'''<details class="pv" data-preview open>
              <summary><h2 id="pv-title">{t('Your listing', '你的条目')}</h2><span class="pv__bar" aria-hidden="true"><b data-pv-what data-none="{t('Your tool', '你的工具')}">{t('Your tool', '你的工具')}</b><span data-pv-bytes data-text="{t('Preview · {n} / 512 bytes', '预览 · {n} / 512 字节')}">{t('Preview', '预览')}</span></span></summary>
              <div class="pv__body" aria-live="off">
                <h3>{t('Your card on ToolPlace', '你的工具在 ToolPlace 上的卡片')}</h3>
                <div class="pv__card">
                  <div class="wc__board"><div aria-hidden="true">{marks}</div><canvas data-pv-shape role="img" aria-label="{t('The outline of your tool under the mount.', '你的工具挂在安装座下方的外形')}"></canvas><p data-pv-empty>{t('Drop a file or enter the size to see the outline.', '拖入文件或填写尺寸后显示外形')}</p></div>
                  <div class="pv__text"><p class="t-h3" data-pv-what data-none="{t('Your tool', '你的工具')}">{t('Your tool', '你的工具')}</p><p data-pv-does hidden></p><p class="wc__nums" data-pv-nums hidden></p><p class="pv__by" data-pv-by data-none="{t('By you', '设计者：你')}" data-text="{t('By {n}', '设计者：{n}')}">{t('By you', '设计者：你')}</p><p class="pv__lic" data-pv-lic>{t(*LICENCES[-1][3])}</p></div>
                </div>
                <h3>{t('What the robot will read', '机器人读到的内容')}</h3>
                <div class="pv__robot">
                  <dl class="card" lang="en" data-pv-card>{''.join(f'<div><dt>{k}</dt><dd data-k="{k}" data-hint="{h}"></dd></div>' for k, h in hints)}</dl>
                  <div class="meter" data-pv-meter data-text="{t('{n} / 512 bytes', '{n} / 512 字节')}"><i></i><span>{t('0 / 512 bytes', '0 / 512 字节')}</span></div>
                  <div class="live__panel" data-pv-panel hidden></div>
                </div>
              </div>
            </details>'''

    after = steps([(t('We check the link', '我们核对链接'), t('We check that the files open and the licence is clear, and reply within one working day.', '确认文件能打开、许可明确，并在一个工作日内回复')),
                   (t('We write the description with you', '我们和你一起写描述'), t('It is written in ToolIF 1.0. The first one costs nothing.', '用 ToolIF 1.0 格式写，第一份不收费')),
                   (t('Your tool is listed', '工具上架'), t('The page shows your name, your link and your licence.', '页面写明你的名字、链接和许可'))])
    end = f'''<div class="pub__end">
              {end_of_form(t, t('Send design', '发出设计'), 'Used only to list and describe your tool. Sent via <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a>.', '仅用于上架和描述你的工具，通过 <a href="https://formsubmit.co/privacy.pdf">FormSubmit</a> 发送', f'<button class="btn btn--line" type="button" data-save hidden>{t("Save tool.json", "保存 tool.json")}</button><a class="line-link" href="/toolif/describe/toolif-tool-form.pdf">{t("Download blank form (PDF)", "下载空白表格（PDF，英文）")}</a>')}
              <p class="note" data-save-note hidden>{t('Put tool.json next to your design files. Robot software can load it from there, listed or not.', '把 tool.json 放在你的设计文件旁边，机器人软件可以直接读取，是否上架都可以用')}</p>
              <div class="pub-next">
                <h2 class="t-h3">{t('What happens next', '接下来会发生什么')}</h2>
                {after}
                <p>{t.say('terms')}{t(' ', '。')}{t.say('earns')} <a class="line-link" href="{t.url('policy/')}">{t('ToolPlace rules', 'ToolPlace 规则')}</a></p>
              </div>
            </div>'''

    auto = reply(t, 'We have received your design. We will open your link and reply within one working day.' + chr(10) + 'Next you get our questions about the tool, then the page to read before it is public.' + chr(10) + 'To add drawings, photos or a datasheet, simply reply to this email.',
                 '我们已收到你的设计，会先打开你的链接，并在一个工作日内回复。' + chr(10) + '接下来你会收到我们关于工具的几个问题，之后是公开前供你确认的页面。' + chr(10) + '如需补充图纸、照片或规格书，直接回复本邮件即可。')
    form = f'''<form class="form pub" method="post" action="https://formsubmit.co/contact@xilume.co" data-tool-form data-briefs="{escape(json.dumps(briefs, ensure_ascii=False), quote=True)}">
            {hidden(t, 'publish/', 'ToolPlace design', auto, sent='publish/sent/')}
            <input type="hidden" name="brief" value="" data-brief>
            <input type="hidden" name="design_link_note" value="" data-link-note>
            <input type="hidden" name="shape_points" value="" data-shape="points">
            <input type="hidden" name="centre_of_volume_mm" value="" data-shape="centre">
            <input type="hidden" name="working_part_at_mm" value="" data-shape="work">
            <textarea name="description" hidden aria-hidden="true" tabindex="-1" data-compiled></textarea>
            <h2 class="visually-hidden">{t('Your design', '你的设计')}</h2>
            {questions}
            {preview}
            {end}
          </form>'''

    facts = kv([('0%', t('commission, and no listing fee', '佣金，也没有上架费')), (t('All rights', '全部权利'), t('stay with you', '都归你')), (t('No account', '不用注册'), t('an email address is enough', '有邮箱就够了'))], 'pubfacts')
    body = f'''
    <section class="pubtop" aria-labelledby="top-title">
      <div class="wrap pubtop__grid" data-publish>
        <h1 id="top-title" class="t-display">{t.say('publish')}</h1>
        <div class="pubtop__intro" data-intro>
          <p class="pubtop__lede">{t('Keep your files where they are. ToolPlace adds a page, a description that robots can read, and requests from people with arms.', '文件留在原处。ToolPlace 为你的设计加上页面、机器人能读的描述，以及来自机械臂用户的需求')}</p>
          {facts}
          <p><a class="line-link" href="{t.url('screwdriver/')}">{t('See a finished page', '看一个完成的页面')}</a></p>
        </div>
        {stage(t)}
        {readout(t)}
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
    page(t, 'publish/', t('Publish an open end effector design, 0% commission | ToolPlace', '发布机械臂末端工具设计，佣金 0% | ToolPlace'),
         t('Drop an STL, OBJ or 3MF file to see your tool on a robot arm. List it with a link, a licence and an email. 0% commission, all rights stay with you.',
           '拖入 STL、OBJ 或 3MF 文件，先看工具装在机械臂上的样子，再用一个链接、一份许可和一个邮箱发布。佣金 0%，没有上架费，权利都归你'),
         body, 'publish', ('/toolif/viewer.js', '/toolplace/toolplace.js', '/toolplace/forms.js', '/toolplace/publish.js', '/toolplace/drop.mjs'), ('forms', 'publish'),
         image='/images/toolplace/og-publish.jpg', image_alt=t('A screwdriver shown as points under Basalt.', '以点显示的螺丝刀，挂在 Basalt 下方'),
         trail=[(t.say('publish'), SITE + t.url('publish/'))],
         head='\n  <noscript><style>.dropstage__empty, .pv > summary .pv__bar { display: none; }</style></noscript>')
