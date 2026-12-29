"""/toolplace/publish/files/: an electric tool that is built to the design guide. A name, a link, a licence and an email are enough; everything
else is optional. The page reads a 3D file in the browser and shows the part on its tool module on the sheet of A4 (toolplace/drop.mjs); the form
is toolplace/files.js. The page works without either: it is a plain form. Its layout is that of the scan page (toolplace/scan.css).
The page reads only the size of a file. Mass and balance point are never computed: a wrong one on a robot tool is a safety number."""
from html import escape
import json

from . import designs
from .core import CATEGORIES, MAIL, SITE, TOOLS, button, choices, crumbs, field, head, number, page, pane, select, wrap
from .forms import chips, end_of_form, hidden, privacy, reply
from .scan import NAME_HINT, drop_line, own_card

# value sent with the form (scripts/toolplace/designs.py reads how it begins), title, detail
LICENCES = [
    ('As in repository', ('The licence already in my repository', '沿用仓库里已有的许可'), ('We show the licence we find there. If there is none, we ask you to choose one before the page is public.', '页面显示仓库里的许可。仓库里没有许可时，公开前请你先选一个')),
    ('Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', ('Anyone may build and sell it', '任何人都可以制作和销售'), ('CERN-OHL-P, MIT, Apache-2.0 or CC BY. You are named as the designer.', 'CERN-OHL-P、MIT、Apache-2.0 或 CC BY，注明你是设计者')),
    ('Share-alike (CERN-OHL-S, CC BY-SA)', ('Anyone may build and sell it, and must share changes', '任何人都可以制作和销售，改动也要公开'), ('CERN-OHL-S or CC BY-SA.', 'CERN-OHL-S 或 CC BY-SA')),
    ('Non-commercial (for example CC BY-NC)', ('Commercial use needs your permission', '商业使用须先征得你的同意'), ('For example CC BY-NC.', '例如 CC BY-NC')),
    ('Not decided', ('Not decided yet', '还没想好'), ('We send you these options again by email. The page is public only after you choose.', '我们会用邮件把这几个选项再发给你，选好之后页面才公开')),
]
HAZARDS = [(en.lower().replace(' ', '_'), en, zh) for en, zh in designs.HAZARDS.items()]          # one list for the form and for the person who lists the tool
LEVELS = [('1 sensing', ('1 Sensing', '1 带传感器')), ('2 actuating', ('2 Powered', '2 带驱动'))]
SAY = {
    'figure': ('Enter a number, for example -100 or 1.5.', '请填写数字，例如 -100 或 1.5'),
    'span': ('The first figure is higher than this one.', '前面的最小值比这个最大值大'),
    'measure': ('Enter one number in {unit}, for example {example}.', '请填写一个数字，单位是 {unit}，例如 {example}'),
    'planned': ('You are building a planned tool: {name}. If you have no design yet, send the form now, and we reply within one working day.', '你要做的是规划中的工具：{name}。还没有设计的话，也可以先发送表单，我们在一个工作日内回复'),
    'seat1': ('Sensing, on Basalt', '带传感器，装在 Basalt 上'), 'seat2': ('Powered, on Basalt', '带驱动，装在 Basalt 上'),
    'over': ('The card is {n} bytes and 512 fit in the tool. Send it as it is and we shorten it with you.', '工具卡有 {n} 字节，工具里能存 512 字节。可以先发送，我们一起缩短'),
    'name': ('Name the tool in a few words, for example cable stripper.', '用几个词说出工具是什么，例如剥线钳'),
    'link': ('Paste the link to your design. It begins with https://.', '请粘贴设计的链接，以 https:// 开头'),
    'link_odd': ('Paste the link alone, without other words or an email address in it.', '请只粘贴链接本身，里面不要有别的文字或邮箱地址'),
    'link_use': ('Use {link}', '改用 {link}'),
    'twice': ('“{name}” is there already. Give this one another name: a robot tells them apart by their names.', '“{name}”已经有了。请换一个名称，机器人靠名称区分它们'),
    'none': ('Files by email', '文件通过邮件发送'),
    'hint_link': ('A link to a repository, a CAD page, a PDF or a product page that opens without signing in.', '代码仓库、CAD 页面、PDF 或产品页的链接，不用登录就能打开'),
    'hint_none': ('Send the form. Then reply to the confirmation email with the files.', '先发送表单，再回复确认邮件并附上文件'),
    'hint_planned': ('No design yet? Send this now. We reply within one working day.', '还没有设计？可以先发送，我们在一个工作日内回复'),
    'pic': ('Your part on its tool module, on a sheet of A4', '你做的部分装在工具模块上，放在 A4 纸上'),
    'amp': ('This is more than Basalt gives. You can send the form, and we look at the supply with you.', '超过了 Basalt 能给的电流。可以先发送，我们一起看怎么供电'),
}


def reader(t):
    """The 3D file: waiting, reading, the part on its module on the sheet."""
    units = chips('file_unit', [(u, u) for u in ('mm', 'cm', 'm', 'in')])
    return pane(f'''
        <h2 class="scan__h" id="open-h">{t('See your tool on a sheet of A4', '看看你的工具放在 A4 纸上的样子')}</h2>
        <p class="files__why">{t('Every picture in the shop is made this way. A 3D file also fills in the size. You can leave this out and fill in the form.', '商城里的每张商品图都是这样做的。打开 3D 文件还能填好尺寸。也可以跳过这一步，直接填表单')}</p>
        <noscript><p class="scan__none">{t('Reading a file needs JavaScript. The form below works without it.', '读取文件需要 JavaScript，下面的表单不需要')}</p></noscript>
        <p class="field__error scan__odd" role="alert" data-odd></p>
        <div class="scan__work" data-bench data-state="empty">
          <div class="scan__drop" data-drop>
            <div>
              {drop_line(t('Drop an STL, OBJ or 3MF file here, or choose one.', '把 STL、OBJ 或 3MF 文件拖到这里，或者选择文件'), t('Choose an STL, OBJ or 3MF file.', '选择 STL、OBJ 或 3MF 文件'))}
              <div class="acts">{button(t('Choose a file', '选择文件'), attrs='data-choose', size='l')}</div>
              <p class="scan__private">{t('Your file stays on this device. It is opened in this browser tab and is not uploaded. From a STEP file, export an STL or 3MF first.', '文件只在这台设备上打开，不会上传。STEP 文件请先导出为 STL 或 3MF')}</p>
              <button type="button" class="scan__try files__try" data-try><img src="/images/toolplace/tools/screwdriver-s.webp" width="500" height="500" alt="" loading="lazy"><span>{t('Try it with the screwdriver', '先用电动螺丝刀试一下')}</span></button>
            </div>
            <p class="scan__over" aria-hidden="true">{t('Release to read the file', '松开即可读取')}</p>
          </div>
          <div class="scan__busy" data-busy hidden>
            <div class="scan__bar" role="progressbar" aria-label="{t('Progress of reading', '读取进度')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-bar><i></i></div>
            <p class="files__reading" data-busy-text></p>
            <div class="acts">{button(t('Stop', '停止'), kind='line', attrs='data-stop')}</div>
          </div>
          <div class="scan__done" data-placed hidden>
            <p class="scan__result" id="size" data-size tabindex="-1"></p>
            <div class="scan__model" data-model></div>
            <p class="scan__help">{t('Drag to turn. Scroll or pinch to zoom.', '拖动可以转动，滚轮或双指可以缩放')}</p>
            <div class="scan__clicks">
              <p class="files__name" data-file-name></p>
              <p class="files__blind" data-blind hidden>{t('This browser cannot draw 3D. The size is ready for the form.', '这个浏览器不能显示 3D，尺寸可以填进表单')}</p>
              <h3>{t('Which side meets the tool module?', '哪一面贴着工具模块？')}</h3>
              <p>{t('The grey disc at the bottom is the tool module. Your part stands on it.', '最下面的灰色圆盘是工具模块，你做的部分立在它上面')}</p>
              <div class="acts">{button(t('Turn it over', '翻面'), kind='line', attrs='data-over')}{button(t('Turn 90°', '旋转 90°'), kind='line', attrs='data-turn')}<span class="files__side" data-side data-text="{t('Side {n} of 6', '第 {n} / 6 面')}"></span></div>
              <details class="files__unit" data-unit>
                <summary>{t('Wrong size? Change the unit', '尺寸不对？换一个单位')}</summary>
                <div role="group" aria-label="{t('Unit of the file', '文件单位')}">{units}</div>
                <p class="files__note" data-unit-note hidden></p>
              </details>
              <p class="visually-hidden" role="alert" data-spoken></p>
            </div>
            <div class="acts">{button(t('Fill in the size', '把尺寸填入表单'), attrs='data-fill')}{button(t('Another file', '换一个文件'), kind='line', attrs='data-choose')}{button(t('Remove the file', '移除文件'), kind='line', attrs='data-away')}</div>
            <p class="scan__size">{t('Only the numbers go into the form. The file and its name stay on this device.', '表单里只有数字，文件和文件名都留在这台设备上')}</p>
          </div>
          <input class="visually-hidden" type="file" accept=".stl,.obj,.3mf,model/stl,model/obj,model/3mf" tabindex="-1" aria-hidden="true" data-file>
        </div>''', 'scan__pane', 'section', 'id="open" aria-labelledby="open-h"')


def needed(t):
    pick = [('', t('Choose one', '请选择'))] + [(c['key'], t.of(c)) for c in CATEGORIES]
    build = [('I can build it', t('I can build it', '我可以制作')), ('Any workshop may build it', t('Any workshop may build it', '任何加工厂都可以制作')), ('Ask me each time', t('Ask me each time', '每次先问我'))]
    opt = f' <small>{t.say("optional")}</small>'
    return pane(f'''
        <h2 class="scan__h">{t('Your tool', '你的工具')}</h2>
        <p class="scan__brief" data-brief-strip hidden><span></span> <a class="tlink" href="{t.url('publish/files/')}">{t('Not this one', '不是这把')}</a></p>
        <div class="files__fields">
          {field(t, t('What is the tool?', '这是什么工具？'), 'tool_what', required=True, placeholder=t('cable stripper', '剥线钳'), hint=t(*NAME_HINT), attrs='maxlength="60"')}
          {select(t, t('Use', '用途'), 'category', pick, optional=True)}
          <div class="files__wide" data-link-field>{field(t, t('Link to the design', '设计的链接'), 'design_link', 'url', required=True, placeholder='https://', hint=t(*SAY['hint_link']), attrs='maxlength="300" autocapitalize="off" spellcheck="false"')}
            <p class="files__nolink" data-nolink hidden><button type="button" class="tlink" data-nolink-on>{t('My files are on my computer', '文件在我的电脑上')}</button><button type="button" class="tlink" data-nolink-off hidden>{t('I have a link', '我有链接')}</button></p></div>
          <div class="files__wide" data-licence>{choices(t, t('What may others do with it?', '别人可以怎么用它？'), 'licence', [(v, t(*a), t(*b)) for v, a, b in LICENCES], checked='Not decided', required=True)}</div>
          <fieldset class="field files__wide" data-build><legend>{t('When somebody orders this tool', '有人订这把工具时')}{opt}</legend>{chips('build', build)}
            <p class="field__hint" data-build-nc hidden>{t('Your licence asks for your permission first.', '你选的许可要求先征得你的同意')}</p></fieldset>
          <div class="files__wide">{field(t, t('Your price for one tool, with currency', '你的单价和币种'), 'price_each', optional=True, hint=t('We use it to quote. It is not shown on the page.', '我们报价时用，不显示在页面上'), attrs='maxlength="40"')}</div>
          {field(t, t('Email', '邮箱'), 'email', 'email', required=True, placeholder='you@example.com', attrs='maxlength="254" autocomplete="email"')}
          {field(t, t('Name on the page', '页面上的署名'), 'name', optional=True, hint=t('Without a name the page says “Provider not named”.', '不填的话，页面上写“提供方未署名”'), attrs='maxlength="60" autocomplete="name"')}
        </div>''', 'scan__pane', 'section', f'aria-label="{t("Your tool", "你的工具")}"')


def details(t):
    """What a robot needs. All of it is optional: we ask for what is missing."""
    name = lambda i, what_en, what_zh, kind_en, kind_zh: t(f'{kind_en} {i}: {what_en}', f'{kind_zh} {i}：{what_zh}')
    c = lambda i, en, zh: name(i, en, zh, 'Control', '控制项')
    r = lambda i, en, zh: name(i, en, zh, 'Reading', '读数')
    # the name of a figure stands over its box where a narrow screen has no room for the head of the table
    cell = lambda text, box: f'<span class="files__cell"><b aria-hidden="true">{text}</b>{box}</span>'
    n_, u_ = t('Name', '名称'), t('Unit', '单位')
    control = ''.join(f'''<div class="rowx" data-row>{cell(n_, f'<input id="control-{i}-name" name="control_{i}_name" aria-label="{c(i, "name", "名称")}" aria-describedby="control-{i}-name-err" maxlength="40">')}{cell(t('Type', '类型'), f'<select name="control_{i}_type" aria-label="{c(i, "type", "类型")}"><option value="">{t("Choose one", "请选择")}</option><option value="on/off">{t("On / off", "开 / 关")}</option><option value="level">{t("Value", "数值")}</option></select>')}{cell(u_, f'<input name="control_{i}_unit" aria-label="{c(i, "unit", "单位")}" maxlength="12">')}{cell(t('Min', '最小'), f'<input name="control_{i}_min" aria-label="{c(i, "minimum", "最小值")}" type="text" maxlength="9">')}{cell(t('Max', '最大'), f'<input name="control_{i}_max" aria-label="{c(i, "maximum", "最大值")}" type="text" maxlength="9">')}<p class="field__error files__twice" id="control-{i}-name-err" role="alert"></p></div>''' for i in range(1, 5))
    reading = ''.join(f'''<div class="rowx rowx--2" data-row>{cell(n_, f'<input id="reading-{i}-name" name="reading_{i}_name" aria-label="{r(i, "name", "名称")}" aria-describedby="reading-{i}-name-err" maxlength="40">')}{cell(u_, f'<input name="reading_{i}_unit" aria-label="{r(i, "unit", "单位")}" maxlength="12">')}<p class="field__error files__twice" id="reading-{i}-name-err" role="alert"></p></div>''' for i in range(1, 5))
    hazards = '<div class="chips">' + ''.join(f'<label><input type="checkbox" name="hazard_{k}" value="yes" data-hazard="{en}"><span>{t(en, zh)}</span></label>' for k, en, zh in HAZARDS) + f'<label><input type="checkbox" name="hazard_none" value="yes" data-hazard-none><span>{t("None of these", "以上都没有")}</span></label></div>'
    text = lambda en, zh, key, card, example, most: field(t, t(en, zh), key, 'area', placeholder=example, attrs=f'maxlength="{most}" data-k="{card}"').replace('rows="4"', 'rows="2"')
    head_ = lambda en, zh, small_en='', small_zh='': f'<h3>{t(en, zh)}{f"<small>{t(small_en, small_zh)}</small>" if small_en else ""}</h3>'
    return f'''<details class="pane files__more" data-details>
          <summary><span>{t('Add the details a robot needs', '补充机器人需要的数据')}<small>{t('Optional. We ask for what is missing.', '选填，缺少的我们会再问你')}</small></span><span class="files__count" data-count-filled data-of="{t('{n} of 12 filled', '已填 {n} / 12')}"></span></summary>
          <div class="files__body">
            <section>{head_('Tool card', '工具卡', 'Write short sentences, in English if you can.', '请用短句，可以写中文，我们会译成英文')}
              {field(t, t('What it does, in one line', '一句话说明它做什么'), 'tool_does', placeholder=t('Removes the jacket from the end of a cable.', '剥掉电缆末端的外皮'), attrs='maxlength="140" data-k="does"')}
              <div class="files__pair">{text('How to use it', '怎么用', 'card_use', 'use', t('Put the cable end in the slot. Set grip to on. Pull back 30 mm.', '把电缆末端放进槽里。夹紧设为开。向后拉 30 mm。'), 300)}{text('What to avoid', '不能做什么', 'card_avoid', 'avoid', t('Do not use it on a live cable.', '不要用在带电的电缆上。'), 300)}{text('Done when', '怎样算完成', 'card_done', 'done', t('The copper is bare.', '铜线露出来。'), 160)}{text('If it fails', '出错时怎么办', 'card_fail', 'fail', t('The jacket slips: set grip to off and try again.', '外皮打滑：夹紧设为关，再试一次。'), 160)}</div>
              <p class="files__meter" data-meter><i></i><span data-text="{t('The robot reads these sentences from the tool: {n} of 512 bytes', '机器人从工具里读到这几句：{n} / 512 字节')}">{t('The robot reads these sentences from the tool: 0 of 512 bytes', '机器人从工具里读到这几句：0 / 512 字节')}</span></p>
              <p class="field__hint files__over" data-long hidden></p>
            </section>
            <section><fieldset class="field"><legend>{t('Level', '等级')}</legend>{chips('level', [(v, t(*x)) for v, x in LEVELS])}
              <p class="field__hint"><a class="tlink" href="{t.url('publish/scan/')}">{t('A tool without electricity is listed with a video instead.', '不用电的工具改用拍一圈的方式上架')}</a></p></fieldset></section>
            <section>{head_('Body', '本体', 'Sizes are those of your part, without the tool module.', '尺寸指你做的部分，不含工具模块')}
              <p class="files__filled" data-filled hidden>{t('The size comes from your file.', '尺寸来自你的文件')}</p>
              <div class="files__three">{number(t, t('Width', '宽'), 'size_x_mm', 'mm')}{number(t, t('Depth', '深'), 'size_y_mm', 'mm')}{number(t, t('Length', '长'), 'size_z_mm', 'mm')}{number(t, t('Mass', '质量'), 'mass_kg', 'kg')}<div class="files__two">{number(t, t('From the balance point to the top face, the one that meets the tool module', '平衡点到顶面的距离（顶面是朝工具模块的一面）'), 'com_z_mm', 'mm')}</div></div>
              <p class="field__hint">{t('Weigh the built tool and find its balance point. Leave both empty if it is not built yet.', '请用实物称质量、找平衡点，还没做出来可以留空')}</p>
            </section>
            <section>{head_('Working part', '工作部位', 'The part that touches the work.', '接触工件的部位')}
              <div class="files__three">{field(t, t('Name', '名称'), 'working_part', placeholder=t('blade', '刀片'), attrs='maxlength="40"')}{number(t, t('Press force, from', '下压力，最小'), 'press_min_n', 'N')}{number(t, t('to', '最大'), 'press_max_n', 'N')}</div>
              <fieldset class="field"><legend>{t('Its shape', '形状')}</legend>{chips('working_part_kind', [('point', t('Point', '点')), ('edge', t('Edge', '边')), ('plane', t('Face', '面'))])}</fieldset>
            </section>
            <section data-needs="2">{head_('Controls', '控制项', 'What the robot can set. Example: speed, a value in %, from 0 to 100.', '机器人能设定的量。例如：转速，数值，单位 %，最小 0，最大 100')}
              <div class="rows"><div class="rowx rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Type', '类型')}</span><span>{t('Unit', '单位')}</span><span>{t('Min', '最小')}</span><span>{t('Max', '最大')}</span></div>{control}</div>
              <button class="tlink files__add" type="button" data-row-add hidden>{t('Add a control', '再加一项')}</button>
            </section>
            <section data-needs="1">{head_('Readings', '读数', 'What the tool reports. Example: temperature in °C.', '工具回传的量。例如：温度，单位 °C')}
              <div class="rows"><div class="rowx rowx--2 rows__head" aria-hidden="true"><span>{t('Name', '名称')}</span><span>{t('Unit', '单位')}</span></div>{reading}</div>
              <button class="tlink files__add" type="button" data-row-add hidden>{t('Add a reading', '再加一项')}</button>
            </section>
            <section>{head_('Power', '供电')}
              <div class="files__three">{number(t, t('Largest current at 24 V', '24 V 下的最大电流'), 'max_current_a', 'A')}</div>
              <p class="field__hint">{t(f'Basalt passes up to 3{chr(160)}A (72{chr(160)}W) to a tool.', 'Basalt 给工具最大 3 A（72 W）')}</p>
              <p class="field__hint files__over" role="status" data-amp></p>
            </section>
            <section><fieldset class="field"><legend>{t('Main hazards', '主要危险')}</legend>{hazards}</fieldset></section>
            <section>{field(t, t('Notes', '备注'), 'notes', 'area', hint=t('Readings from the checks: largest torque (N·m), stall current, temperatures', '可以写你检查工具时量到的数：最大扭矩（N·m）、堵转电流、温度'), attrs='maxlength="3000"')}
              <label class="files__check"><input type="checkbox" name="goal" value="Only the ToolIF description" data-goal><span>{t('Do not list it. I only want the ToolIF description.', '暂不上架，我只需要 ToolIF 描述')}</span></label>
              <button type="button" class="tlink files__save" data-save-json hidden>{t("Save the description (tool.json)", "保存描述文件（tool.json）")}</button></section>
          </div>
        </details>'''


def files(t):
    policy = t.url('policy/')
    auto = reply(t, 'We have received your design. We will look at it and reply within one working day.\nThe 3D file was not sent with the form. If it is not behind your link, please reply to this email with it (STL, OBJ, 3MF, PLY or GLB). Photos of your tool are welcome too.',
                 '我们已收到你的设计，会先看一遍，并在一个工作日内回复。\n3D 文件没有随表单发送。你的链接里没有的话，请回复本邮件并附上（STL、OBJ、3MF、PLY 或 GLB）。也欢迎附上工具的照片。')
    kinds = {1: LEVELS[0][0], 2: LEVELS[1][0]}
    said = lambda x, key: t.of(x[key]) if x.get(key) else []
    planned = {x['slug']: {'name': t.of(x['name']), 'category': x['category'], 'does': t.of(x['does']), 'level': kinds[x['level']], 'part': said(x, 'working') or '', 'controls': said(x, 'controls'), 'readings': said(x, 'readings')}
               for x in TOOLS if x['level'] > 0 and x['status'] == 'planned'}
    after = [(t('We check the link', '我们核对链接'), t('We check that the files open and the licence is clear, and reply within one working day.', '确认文件能打开、许可明确，并在一个工作日内回复')),
             (t('We write the description with you', '我们和你一起写描述'), t('It is written in ToolIF 1.0.', '用 ToolIF 1.0 格式写')),
             (t('Your tool is listed', '工具上架'), t('After you confirm the product page. It shows your name, your link and your licence.', '你确认商品页之后上架。页面写明你的名字、链接和许可'))]
    own = [(t('Your files', '你的文件'), t('They stay at your link. ToolPlace shows a page, a description and a model made from your design.', '留在你的链接里。ToolPlace 展示页面、描述，以及由你的设计生成的模型')),
           (t('Your rights', '你的权利'), t('All rights stay with you. The page shows the licence you chose.', '所有权利归你，页面显示你选的许可')),
           (t('The mount', '安装接口'), t(f'What a tool needs to go on Basalt is in <a class="tlink" href="{t.url("design/")}">the design guide</a>. Every electric tool holds a tool module from Xilume, which is coming soon.', f'工具装上 Basalt 需要什么，写在<a class="tlink" href="{t.url("design/")}">设计教程</a>里。每把用电的工具里都有一个熙联迈的工具模块，工具模块即将推出')),
           (t('Taking it down', '下架'), t(f'Write to <a class="tlink" href="mailto:{MAIL}">{MAIL}</a> and we take the page, the description and the model down.', f'写信到 <a class="tlink" href="mailto:{MAIL}">{MAIL}</a>，我们撤下页面、描述和模型'))]
    end = pane(f'''
        <dl class="pv">{''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in own)}</dl>
        <p>{t('The form carries what you entered and, if you opened a 3D file, figures read from it. We download the 3D file from your link. Without a link, reply to our confirmation email and attach the file.', '表单里只有你填的内容，以及打开 3D 文件后读出的数字。3D 文件我们从你的链接下载；没有链接的话，收到我们的确认邮件后，直接回复并附上文件')}</p>
        <p>{t('Sending allows Xilume to show your design on ToolPlace with its description and its model.', '发送即表示同意熙联迈在 ToolPlace 上展示你的设计及其描述和模型。')} <a class="tlink" href="{policy}">{t('ToolPlace rules', 'ToolPlace 规则')}</a></p>
        {end_of_form(t, t.say('send_design'),
                     f'Your details are used to list the tool and to pass orders for it on to you. {privacy(t)}',
                     f'你的信息用于上架这把工具，以及把相关的订单转给你{privacy(t)}')}
        <div class="scan__next"><h2>{t('What happens next', '接下来')}</h2><ol class="usesteps">{''.join(f'<li><div><strong>{a}</strong><p>{b}</p></div></li>' for a, b in after)}</ol></div>''', 'scan__pane scan__end')
    form = f'''<form class="scan__form files__form" method="post" action="https://formsubmit.co/{MAIL}" data-tool-form
          data-texts="{escape(json.dumps({k: t(*v) for k, v in SAY.items()}, ensure_ascii=False), quote=True)}"
          data-planned="{escape(json.dumps(planned, ensure_ascii=False), quote=True)}">
        {hidden(t, 'publish/files/', 'ToolPlace design', auto, sent='publish/sent/')}
        <input type="hidden" name="brief" value="" data-brief>
        <input class="visually-hidden" type="checkbox" name="design_link_note" value="files by email" tabindex="-1" aria-hidden="true" data-link-note>
        <input type="hidden" name="tool_json" value="" data-say="tool_json" data-json>
        {reader(t)}
        {needed(t)}
        {details(t)}
        {own_card(t, t('An electric tool, on Basalt', '用电的工具，装在 Basalt 上'), t('The picture appears here once you open a 3D file.', '打开 3D 文件后，商品图会出现在这里'))}
        {end}
      </form>'''
    name = t('An electric tool', '用电的工具')
    body = wrap(head(t, t('Send your design', '发送设计'),
                     t('Fill in the form and send us the link to your design or its files. We make a product page for it and write with you the description that robots read. When somebody orders the tool, we pass the order on to you.', '填好表单，把设计的链接或文件发给我们。我们为它做商品页，和你一起写机器人能读的描述。有人订这把工具时，我们把订单转给你')
                     + "<br>" + t('If you have not read the {} yet, read it first. It has the interface, the physical limits and one complete example.', '还没有看过{}的话，请先看，里面有接口、尺寸限制和一个完整的例子').format(f'<a class="tlink" href="{t.url("design/")}">{t("design guide", "设计教程")}</a>'),
                     above=crumbs(t, [(t.say('list'), t.url('publish/')), (name, '')]))
                + form)
    page(t, 'publish/files/', t('Send your design of an electric tool', '用电的工具：发送设计'),
         t('Send your design of an electric tool built to the design guide. Open an STL, OBJ or 3MF file to see it on a sheet of A4 first. The file is not uploaded.',
           '按设计教程改装或设计好用电的工具后，在这里发送设计。打开 STL、OBJ 或 3MF 文件，先看它放在 A4 纸上的商品图，文件不上传'),
         body, current='publish', styles=('forms', 'scan', 'files'), scripts=('/toolplace/forms.js', '/toolplace/files.js', '/toolplace/drop.mjs'), share='publish',
         trail=[(t.say('list'), SITE + t.url('publish/')), (name, SITE + t.url('publish/files/'))])
