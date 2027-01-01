"""/toolplace/publish/scan/: a tool without electricity. How to film it, the video, the model that this browser makes of it, two clicks on the
model, and the form with the product card beside it. toolplace/scan-page.js runs the page, toolplace/scan/ is the program that makes the model.
Without JavaScript the page still says how to film, and the form takes a link to the video.
The film, its still and the example are made by scripts/scan/film.cjs from our own model of a spatula; TOP is the outline of that model."""
from html import escape
import json
import math

from .core import BY_SLUG, CATEGORIES, MAIL, SHEET, SITE, TOOLS, button, choices, crumbs, field, head, mark, number, page, pane, select, spec, wrap
from .designs import HAZARDS
from .forms import chips, end_of_form, hidden, privacy, reply

MEDIA = '/images/toolplace/scan/'
LICENCES = [('CC BY 4.0', ('Anyone may use it if they name the source', '任何人都可以使用，注明来源'), ('Licence CC\u00a0BY\u00a04.0', '许可 CC\u00a0BY\u00a04.0')),
            ('ToolPlace only', ('It is shown on ToolPlace only', '只在 ToolPlace 上展示'), ('The page offers no download of the model. The description and the shape as points are public, because robots read them.', '页面上不提供模型下载。描述和点云外形是公开的，机器人要读取它们')),
            ('Not decided', ('Not decided yet', '还没想好'), ('We ask you again by email. The page is public only after you choose.', '我们会用邮件再问你一次，选好之后页面才公开'))]
# where the phone is in loop.mp4: degrees around the sheet and above the desk, at 29 moments spread evenly over the film
PATH = [(20, 21), (38, 23), (53, 25), (61, 25), (61, 23), (66, 23), (74, 26), (84, 31), (98, 38), (116, 45), (135, 50), (151, 53), (163, 55), (168, 56), (176, 58),
        (186, 59), (200, 60), (220, 58), (244, 54), (266, 49), (282, 43), (294, 39), (308, 34), (327, 28), (347, 24), (354, 23), (363, 22), (370, 21), (379, 20)]
# the spatula of the film on its sheet, seen from above, in millimetres
TOP = 'M-109 -86 -105 -86 -99 -83 -67 -65 -63 -63 -60 -59 -56 -54 -53 -48 -48 -32 -37 -25 -11 -14 36 -1 52 5 86 19 108 26 123 33 125 36 127 39 128 45 125 51 121 55 116 56 113 56 101 52 92 49 77 42 51 33 33 26 -19 3 -44 -6 -57 -7 -60 -6 -74 2 -78 4 -84 5 -91 5 -130 -3 -134 -4 -137 -6 -139 -9 -139 -12 -133 -31 -115 -79 -112 -84ZM-101 -70 -103 -69 -105 -66 -105 -64 -104 -62 -74 -49 -71 -48 -70 -49 -68 -51 -68 -54 -70 -56ZM-110 -54 -112 -53 -113 -51 -113 -48 -111 -47 -71 -31 -69 -30 -67 -31 -65 -34 -65 -36 -67 -38 -107 -54ZM-116 -38 -119 -36 -119 -33 -118 -31 -77 -16 -74 -16 -72 -16 -71 -19 -71 -21 -72 -23 -113 -38ZM-119 -22 -121 -21 -123 -18 -123 -16 -121 -14 -88 -4 -87 -4 -85 -7 -85 -9 -86 -11 -116 -21ZM104 35 102 36 101 38 100 39 102 42 105 45 110 45 113 44 114 42 113 39 111 37 109 35Z'
R = 330          # radius of the circle in the two drawings

# what the script writes while it works, and why there is no model. {…} is filled in by toolplace/scan-page.js
SAY = {
    'reading': ('Reading the video: picking sharp frames ({n} of {m})', '读取视频：取出清晰的画面（{n} / {m}）'),
    'done': ('The model is ready: {w} × {d} × {h} mm, from {n} frames.', '模型已生成：{w} × {d} × {h} mm，用了 {n} 帧画面'),
    'done_example': ('The model of the example is ready: {w} × {d} × {h} mm, from {n} frames.', '示例的模型已生成：{w} × {d} × {h} mm，用了 {n} 帧画面'),
    'between': ('{n} mm from the grip to the working part', '夹持位置到工作部位 {n} mm'),
    'near': ('The two places are too close together. Put the second click on the end that does the work.', '两个位置太近了。请把第 2 下点在工具干活的那一端'),
    'beside': ('That click did not meet the tool. Click on the tool itself.', '没有点到工具，请点在工具上'),
    'click1': ('Click 1: where Lumi holds it, usually on the handle', '第 1 下：点 Lumi 夹住的位置，一般在手柄上'),
    'click2': ('Click 2: the working part, where the tool touches the workpiece', '第 2 下：点工作部位，也就是工具接触工件的地方'),
    'stopped': ('Stopped. Start again, or use another video.', '已停止。可以重新开始，或者换一段视频'),
    'shown': ('The model cannot be shown on this device, but it is made and you can save it. Leave the two clicks out. We set both places and send them to you for a check.', '这台设备显示不了模型，但是模型已经生成，可以保存。两个位置可以不点，由我们标出来再发给你核对'),
    'pic': ('Your tool on a sheet of A4', '你的工具，放在 A4 纸上'),
    'video_only': ('This is not a video. Choose the video file from your phone.', '这不是视频文件，请选择手机拍出的视频'),
    'name': ('Enter the name of the tool.', '请填写工具的名称'),
    'category': ('Choose what the tool is used for.', '请选择工具的用途'),
    'does': ('Say in one line what the tool does.', '请用一句话说明它做什么'),
    'mass': ('Enter the mass in grams, for example 85.', '请填写质量，单位是克，例如 85'),
    'light': ('This is less than one gram. Enter grams, or write kg after the figure.', '这还不到 1 克。请填克数，或在数字后面写上 kg'),
    'read': ('We read this as {g} g ({kg} kg).', '读作 {g} g（{kg} kg）'),
    'link': ('Paste the link to the video. It begins with https://.', '请粘贴视频的链接，以 https:// 开头'),
    'link_odd': ('Paste the link alone, without other words or an email address in it.', '请只粘贴链接本身，里面不要有别的文字或邮箱地址'),
    'link_use': ('Use {link}', '改用 {link}'),
    'model': ('There is no model yet. Open your video to make one, or enter a link to the video.', '还没有模型。请先打开视频生成模型，或者填上视频的链接'),
    'busy': ('The model is still being made. Send the form when it is ready.', '模型还在生成，完成后再发送'),
    'clicks': ('Mark the grip and the working part on the model first.', '请先在模型上点出夹持位置和工作部位'),
    'save': ('Save the model first. It is gone once you leave this page.', '请先保存模型，离开这个页面后模型就没有了'),
    'kept': ('The model is saved', '模型已保存'),
    'saved': ('Saved as {file}. After sending you get a confirmation email. Attach this file to your reply.', '已保存为 {file}。提交后你会收到一封确认邮件，回复时附上这个文件'),
    'again': ('The height has changed. Save the model once more.', '高度改过了，请再保存一次模型'),
    'replace': ('The model is not saved yet. Use another video and drop this model?', '模型还没有保存。要换一段视频，放弃这个模型吗？'),
    'tall': ('Enter the height in mm, with the tool as it lay on the sheet. The video gave {h} mm.', '请按毫米填写工具放在纸上时的高度，视频量出的是 {h} mm'),
    'example': ('This is the example. Open your own video, or enter a link to it.', '现在是示例。请打开你自己的视频，或者填上视频的链接'),
}
NAME_HINT = ('Say what the tool is, in at most 60 characters. Leave out robot arms, brand names and advertising.', '只写这是什么工具，最多 60 个字符。不要写机械臂型号、品牌和宣传语')          # files.py has it too
TAPE = ('Put coloured matte tape on a steel, white or grey tool first. It looks too much like the paper.', '钢制、白色或灰色的工具和纸太像，先贴一层彩色哑光胶带再拍')
WHY = {
    'no-video': ('This browser cannot open this file. Try it in a current Chrome or Edge, or send us a link to the video.', '这个浏览器打不开这个文件。请换新版的 Chrome 或 Edge 再试，或者把视频的链接发给我们'),
    'not-loaded': ('The page could not load what it needs. Check the connection and try again.', '页面没有加载完整，请检查网络后再试'),
    'few-pictures': ('The video is too short, which gives too few frames. Film for 20 to 40 seconds and go all the way round.', '视频太短，画面不够。请拍 20 到 40 秒，绕满一圈'),
    'no-sheet': ('No sheet of A4 was found in most of the frames. Use white A4 paper on a desk that is darker than the paper, and step back so that all four edges stay in view.', '大部分画面里没有找到完整的 A4 纸。请用白色 A4 纸，放在比纸颜色深的桌面上，站远一点，让四条边一直在画面里'),
    'camera-error': ('The sheet does not measure like a flat A4, or it moved while you filmed. Lay a real sheet of A4 flat, set the tool down firmly and film again.', '量出来的纸不像一张平整的 A4 纸，或者拍摄过程中动过。请换一张 A4 纸铺平，工具放稳，再拍一次'),
    'half-circle': ('The video goes only about {deg}° around the tool, so its back was not seen. Walk one full circle.', '只绕了大约 {deg}°，背面没有拍到。请绕工具走完整的一圈'),
    'no-paper': ('Paper and desk cannot be told apart. Put the sheet on a desk that is clearly darker than the paper.', '分不清纸和桌面。请把纸放在颜色明显更深的桌面上'),
    'nothing-found': ('Nothing was found on the sheet. Put the tool in the middle of the sheet and film again.', '纸上没有找到工具。请把工具放在纸中间再拍一次'),
    'too-large': ('The tool is longer than 60 cm or stands far out over the sheet. This page cannot measure it.', '工具超过 60 cm，或者伸出纸外太多，这个网页量不了'),
    'pieces': ('The model came out in separate pieces: a part of the tool is too thin, or its colour is too close to the paper.', '生成的模型断成了几块：工具有一段太细，或者颜色和纸太接近'),
    'parts-lost': ('Parts of the tool are missing from the model: they are too thin, or their colour is too close to the paper.', '模型缺了几处：这些部分太细，或者颜色和纸太接近'),
    'like-paper': ('The tool is too close in colour to the paper, so its outline cannot be found.', '工具的颜色和纸太接近，分不出轮廓'),
    'too-slow': ('The work stopped half way because it took too long on this device. Try again on a computer.', '处理到一半停下了，这台设备太慢。请在电脑上再试'),
    'failed': ('This browser cannot process the video. Open this page in a current Chrome or Edge on a computer.', '这个浏览器处理不了这段视频。请在电脑上用新版的 Chrome 或 Edge 打开本页'),
}
TAPED = ('like-paper', 'parts-lost', 'pieces')          # these three start with the tape
WARN = {
    'sheet-hidden': ('The sheet was cut off in some frames, so the shape is rough in places.', '有些画面里纸没有拍全，外形有些地方是粗略的'),
    'sheet-not-flat': ('The sheet was not quite flat, so the size may be off by a few millimetres.', '纸不太平，尺寸可能差几毫米'),
    'part-circle': ('One side was seen in few frames, so the shape is rough on that side.', '有一侧拍到的画面较少，那一侧的外形是粗略的'),
    'camera-high': ('The phone never came low, so the tool is shown taller than it is. Start lower next time.', '手机一直偏高，模型会比实物高一些。重拍时请从低一点的位置开始'),
    'pale-parts': ('The colour of glossy, pale or very dark surfaces may be off, and pale parts may be missing.', '反光、很浅或很深的表面颜色可能不准，很浅的部分可能没有生成出来'),
    'off-sheet': ('Parts that stand out over the sheet are rough underneath.', '伸出纸外的部分，下面的外形是粗略的'),
}


def drop_line(mouse, finger):
    """What to do with a file: nobody drops one with a finger."""
    return f'<p class="scan__big"><span class="scan__mouse">{mouse}</span><span class="scan__finger">{finger}</span></p>'


def drawings(t):
    """The way of the phone, from above and from the side. The phone stands where the film begins; the script moves it with the film."""
    def spot(a, r=R):
        return f'{math.sin(math.radians(a)) * r:.0f} {math.cos(math.radians(a)) * r:.0f}'
    phone = '<g class="scan__phone" data-phone="{0}" transform="{1}"><path d="M0 -4L-58 -200H58Z"/><rect x="-38" y="-9" width="76" height="18" rx="6"/></g>'
    a, e = PATH[0]
    top = (f'<svg viewBox="-400 -400 800 800" role="img" aria-label="{t("Seen from above: the tool in the middle of a sheet of A4, and the path of the phone as a circle around it", "俯视图：A4 纸中间放着工具，手机沿一个圆绕着它走")}">'
           f'<circle class="scan__way" r="{R}"/><path class="scan__gone" data-gone d=""/><rect class="scan__sheet" x="-148.5" y="-105" width="297" height="210"/><path class="scan__tool" fill-rule="evenodd" d="{TOP}"/>'
           f'<path class="scan__arrow" d="M{spot(74, R + 34)}A{R + 34} {R + 34} 0 0 0 {spot(100, R + 34)}"/><path class="scan__tip" transform="translate({spot(102, R + 34)}) rotate(-102)" d="M-6 -12 14 0 -6 12Z"/>'
           + phone.format('top', f'translate({spot(a)}) rotate({-a})') + '</svg>')
    reach = lambda x: (math.cos(math.radians(x)) * 520, -math.sin(math.radians(x)) * 520)
    (x0, y0), (x1, y1) = reach(14), reach(66)
    px, py = reach(e)
    side = (f'<svg viewBox="-190 -560 790 640" role="img" aria-label="{t("Seen from the side: the phone starts a little above the desk and is higher half way round", "侧视图：手机开始时略高于桌面，走到一半时更高")}">'
            f'<path class="scan__desk" d="M-190 6H600"/><path class="scan__sheet" d="M-148 0H148V6H-148Z"/><path class="scan__tool" d="M-139 0C-120 -8 -78 -14 -50 -48C-30 -70 -4 -66 20 -52C60 -34 100 -14 128 -14V0H110C60 -4 20 -24 -8 -40C-26 -50 -40 -36 -56 -20C-80 -4 -100 0 -139 0Z"/>'
            f'<path class="scan__way" d="M{x0:.0f} {y0:.0f}A520 520 0 0 0 {x1:.0f} {y1:.0f}"/>'
            + phone.format('side', f'translate({px:.0f} {py:.0f}) rotate({270 - e})') + '</svg>')
    return (f'<figure class="scan__draw">{top}<figcaption>{t("From above: once around", "俯视：绕一整圈")}</figcaption></figure>'
            f'<figure class="scan__draw">{side}<figcaption>{t("From the side: low, high, low", "侧视：低，高，低")}</figcaption></figure>')


def how(t):
    """How to film: the real film and what it takes to succeed. The rest lies in a fold that is open where there is room for it: on a phone the button for the
    video has to be near. The way of the phone belongs to the fold there (scan.css)."""
    steps = [(t('Put it on white A4 paper', '把工具放在白色 A4 纸中间'), t('On a desk darker than the paper. Keep tool and paper still.', '桌面颜色比纸深，工具和纸都不要动')),
             (t('Film once around it', '用手机绕着拍一整圈'), t('20 to 40 seconds, the whole sheet always in view. Start low, go high half way, come down again.', '20 到 40 秒，整张纸一直在画面里。从低处开始，走到一半时举高，再放低'))]
    tips = [(t('Position', '摆放'), t('Stand the tool up if it stays up, otherwise lay it down.', '能立住就立着放，立不住就平放')),
            (t('Length', '长度'), t('Lay a long tool across the sheet from corner to corner.', '放不下就沿对角线斜着放')),
            (t('Height', '高度'), t('Begin a little above the desk. Half way round, look down at the tool from a steep angle.', '开始时略高于桌面，走到一半时从斜上方往下看')),
            (t('Distance', '距离'), t('Hold the phone about an arm’s length from the tool and walk slowly.', '手机离工具大约一臂远，走慢一点')),
            (t('Light', '光线'), t('Film in good light and avoid strong reflections. 1080p is enough.', '光线亮一些，避开强烈的反光。1080p 就够'))]
    seen = t.of(BY_SLUG['kitchen-turner']['name'])          # the tool of the film, under the name it has in the shop
    path = escape(json.dumps(PATH, separators=(',', ':')), quote=True)
    items = ''.join(f'<li><div><strong>{a}</strong><p>{b}</p></div></li>' for a, b in steps)
    return pane(f'''
        <h2 class="scan__h" id="how-h">{t('How to film', '怎样拍')}</h2>
        <div class="scan__how">
          <div class="scan__film" data-film data-path="{path}">
            <video src="{MEDIA}loop.mp4" poster="{MEDIA}loop.webp" width="264" height="468" muted loop playsinline controls preload="none" aria-label="{t(f'Example: a {seen.lower()} on a sheet of A4, filmed once around', f'示例：一把{seen}放在 A4 纸上，绕着拍一圈')}"></video>
            <button type="button" class="scan__pause" data-pause data-play="{t('Play', '播放')}" data-stop="{t('Pause', '暂停')}" hidden>{t('Play', '播放')}</button>
          </div>
          <div class="scan__draws">{drawings(t)}</div>
          <div class="scan__steps">
            <ol class="usesteps">{items}</ol>
            <p class="scan__tape">{t(*TAPE)}</p>
            <details class="scan__more" open><summary>{t('More about filming', '更多拍摄要点')}</summary>{spec(tips, cls='scan__tips')}</details>
            <script>if(matchMedia('(max-width:699px)').matches)document.currentScript.previousElementSibling.open=false</script>
          </div>
        </div>''', 'scan__pane', 'section', 'aria-labelledby="how-h"')


def work(t):
    """The place where the video is opened, and what becomes of it: waiting, working, no model, the model."""
    stages = [('reading', t('Reading the video: picking sharp frames', '读取视频：取出清晰的画面')),
              ('sheet', t('Finding the sheet: locating its four edges in every frame and working out where the phone was', '找到 A4 纸：在每一帧里定位纸的四条边，算出手机的位置')),
              ('shape', t('Building the shape: combining the outlines seen from all sides into one solid', '生成外形：把各个方向看到的轮廓合成一个立体外形')),
              ('colour', t('Colouring: taking the colour from the sharpest frames', '上色：从最清晰的画面里取颜色'))]
    lines = ''.join(f'<li data-stage="{k}"><span>{text}</span></li>' for k, text in stages)
    again = t('Use another video', '换一段视频')
    return pane(f'''
        <h2 class="scan__h" id="open-h" tabindex="-1">{t('Open your video', '打开你的视频')}</h2>
        <noscript><p class="scan__none">{t(f'This browser runs no JavaScript, so it cannot make the model. Fill in the form with a link to the video, or email the link to <a href="mailto:{MAIL}">{MAIL}</a>.', f'这个浏览器没有开启 JavaScript，不能生成模型。请在表单里填视频的链接，或者把链接发到 <a href="mailto:{MAIL}">{MAIL}</a>')}</p></noscript>
        <div class="scan__work" data-work data-state="empty">
          <div class="scan__drop" data-drop>
            <div data-empty>
              {drop_line(t('Drop the video here, or choose it.', '把视频拖到这里，或者选择视频'), t('Choose your video, or film now.', '选择拍好的视频，或者现在拍'))}
              <div class="acts">{button(t('Choose a video', '选择视频'), attrs='data-choose', size='l')}{button(t('Film now', '现在拍'), attrs='data-film-now', kind='line', size='l')}</div>
              <p class="scan__private">{t('The video is processed in this browser and is not uploaded. The model on its sheet is the product picture.', '视频只在这个浏览器里处理，不会上传。放在 A4 纸上的模型就是商品图')}</p>
              <button type="button" class="scan__try" data-try><img src="{MEDIA}loop.webp" width="360" height="640" alt="" loading="lazy"><span>{t('See the result with an example video first', '先用一段示例视频看看结果')}</span></button>
            </div>
            <p class="scan__over" aria-hidden="true">{t('Release to read the video', '松开即可读取')}</p>
          </div>
          <div class="scan__busy" data-busy hidden>
            <div class="scan__bar" role="progressbar" aria-label="{t('Progress of the model', '生成模型的进度')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-bar><i></i></div>
            <ol class="scan__stages">{lines}</ol>
            <div class="acts">{button(t('Stop', '停止'), kind='line', attrs='data-stop-scan')}<p class="scan__quiet">{t('This takes a while. Keep this page open and in front while it works.', '需要一点时间。处理过程中请不要关闭或切换这个页面')}</p></div>
          </div>
          <div class="scan__no" data-no hidden>
            <h3 tabindex="-1" data-no-h>{t('No model could be made from this video', '这段视频生成不了模型')}</h3>
            <p data-no-why></p>
            <p class="scan__do">{t('What you can do', '可以这样做')}</p>
            <ol class="usesteps"><li data-tape><p>{t('Put coloured matte tape on the tool and film again', '在工具上贴一层彩色哑光胶带，再拍一次')}</p></li><li data-again-line><p>{t('Film again as shown above', '按上面的方法再拍一次')}</p></li><li><p>{t('Send a link to the video in the form below, and we work on it ourselves', '在下面的表单里填视频的链接，由我们来处理')}</p></li><li><p>{t('If you already have a 3D file (STL, OBJ, 3MF or GLB), send the form and attach the file to your reply to the confirmation email', '已经有 3D 文件（STL、OBJ、3MF 或 GLB）的话，先发送表单，再回复确认邮件并附上文件')}</p></li></ol>
            <div class="acts">{button(again, attrs='data-choose')}{button(t('Send a link to the video instead', '改为发视频链接'), kind='line', attrs='data-link-instead')}</div>
          </div>
          <div class="scan__done" data-done hidden>
            <p class="scan__result" id="result" data-result tabindex="-1"></p>
            <div class="scan__model" data-model><div class="scan__lines" aria-hidden="true"><p class="scan__heard" data-heard></p><p class="scan__keys">{t('Arrow keys turn, Shift and arrow keys move the cross, Enter marks', '方向键转动，Shift 加方向键移动十字，回车标记')}</p></div><span class="scan__mark" data-mark="grip" hidden><i></i><b>{t('Grip', '夹持位置')}</b></span><span class="scan__mark" data-mark="work" hidden><i></i><b>{t('Working part', '工作部位')}</b></span></div>
            <p class="scan__help">{t('Drag to turn. Scroll or pinch to zoom.', '拖动可以转动，滚轮或双指可以缩放')}</p>
            <div class="scan__clicks">
              <h3>{t('Two clicks on the model', '在模型上点两下')}</h3>
              <p>{t('A robot needs two places: where Lumi holds the tool and where the tool does its work.', '机器人要知道两个位置：Lumi 夹在哪里，工具在哪里干活')}</p>
              <ol><li data-click="1">{t(*SAY['click1'])}</li><li data-click="2">{t(*SAY['click2'])}</li></ol>
              <p class="scan__said" data-clicked role="alert"></p>
            </div>
            <ul class="scan__warn" data-warn hidden></ul>
            <div class="scan__measure">
              <p class="scan__size">{t('The size is measured against the sheet of A4. If it is far from the real tool, film again with the whole sheet in the picture all the time.', '尺寸是按 A4 纸量出来的。和实物差得多的话，请重拍一次，让整张纸一直在画面里')}</p>
              <div data-height hidden><p class="scan__size">{t('If your tool is flat, measure its height with a ruler and enter it as “Real height”.', '平的工具，请用尺量出高度，填进“实际高度”')}</p>{number(t, t('Real height', '实际高度'), 'real_height_mm', 'mm', optional=True, hint=t('Measured with the tool as it lay on the sheet. The card and the saved model take this height.', '按工具放在纸上的样子量。卡片和保存的模型会用这个高度'))}</div>
            </div>
            <div class="acts">{button(t('Save the model (GLB)', '保存模型（GLB）'), attrs='data-save', kind='line')}{button(t('Set both again', '重新点'), kind='line', attrs='data-reset hidden')}{button(again, kind='line', attrs='data-choose')}</div>
          </div>
          <input class="visually-hidden" type="file" accept="video/*,.mp4,.mov,.m4v,.webm" tabindex="-1" aria-hidden="true" data-file>
          <input class="visually-hidden" type="file" accept="video/*" capture="environment" tabindex="-1" aria-hidden="true" data-camera>
        </div>''', 'scan__pane', 'section', 'id="open" aria-labelledby="open-h"')


def questions(t):
    pick = [('', t('Choose one', '请选择'))] + [(c['key'], t.of(c)) for c in CATEGORIES]
    licences = [(v, t(*a), *([t(*b)] if b else [])) for v, a, b in LICENCES]
    return pane(f'''
        <h2 class="scan__h">{t('About the tool', '这把工具')}</h2>
        <p class="scan__brief" data-brief-strip hidden><span data-text="{t('You are listing a planned tool: {name}.', '你要上架的是规划中的工具：{name}')}"></span> <a class="tlink" href="{t.url('publish/scan/')}">{t('Not this one', '不是这把')}</a></p>
        <div class="scan__fields">
          {field(t, t('Name', '名称'), 'tool_what', required=True, placeholder=t.of(BY_SLUG['kitchen-turner']['name']), hint=t(*NAME_HINT), attrs='maxlength="60"')}
          {select(t, t('Use', '用途'), 'category', pick, required=True)}
          {number(t, t('Mass', '质量'), 'mass_g', 'g', required=True, hint=t('Weigh it on kitchen scales.', '用厨房秤称一下'))}
          {field(t, t('What it does, in one line', '一句话说明它做什么'), 'tool_does', required=True, placeholder=t('Slides under food in a pan and turns it over.', '伸到锅里的食物下面，把它翻面'), attrs='maxlength="140"')}
          <fieldset class="field scan__hazard"><legend>{t('Main hazards', '主要危险')} <small>{t.say('optional')}</small></legend>{chips('hazards', [(en, t(en, HAZARDS[en])) for en in ('Sharp edge',)] + [('None', t('None', '没有'))])}
            <p class="field__hint">{t('A robot will hold this tool. Say whether it has a blade or a sharp edge.', '机器人会拿着这把工具，请说明它有没有刀刃或锋利的边缘')}</p></fieldset>
          {choices(t, t('What may others do with the model?', '别人可以怎么用这个模型？'), 'licence', licences, checked='Not decided', required=True)}
          {field(t, t('Link to the video', '视频的链接'), 'video_link', 'url', optional=True, placeholder='https://', hint=t('Fill this in if the browser could not make the model. A share link from a drive or an album that opens without signing in.', '浏览器生成不了模型时填写。网盘或相册的分享链接，不用登录就能打开'), attrs='maxlength="300" autocapitalize="off" spellcheck="false"')}
          {field(t, t('Email', '邮箱'), 'email', 'email', required=True, placeholder='you@example.com', attrs='maxlength="254" autocomplete="email"')}
          {field(t, t('Name on the page', '页面上的署名'), 'name', optional=True, hint=t('Without a name the page says “Provider not named”.', '不填的话，页面上写“提供方未署名”'), attrs='maxlength="60" autocomplete="name"')}
        </div>''', 'scan__pane scan__ask', 'section', f'aria-label="{t("About the tool", "这把工具")}"')


def own_card(t, seat, wait):
    """The visitor's own card, in the format of card() in core.py, beside this form and beside the one for electric tools (files.py).
    The script fills it in; without it the card shows what will stand where. seat: where the tool goes; wait: what stands in place of the picture."""
    hint = lambda key, text: f'<span data-pv="{key}" data-none="{escape(text, quote=True)}">{text}</span>'
    return f'''<aside class="scan__side" aria-labelledby="card-h">
          <div class="scan__stick">
            <h2 id="card-h">{t('Your product card', '你的商品卡片')}</h2>
            <p>{t('It has the format of every card in the shop and shows what you enter as you type.', '和商城里的每一张卡片格式相同，你填什么，这里就显示什么')}</p>
            <div class="pc scan__pc" data-card>
              <div class="pc__pic"><span class="pic" data-pic>{SHEET}<span class="scan__wait">{wait}</span></span>{mark('half', t('Waiting for your confirmation', '等待确认'))}</div>
              <p class="pc__top"><span class="scan__num">{t("No number yet", "编号待定")}</span><span class="mark">{hint('by', t.say('no_name'))}</span></p>
              <h3 class="pc__name">{hint('name', t('Name', '名称'))}</h3>
              <p class="pc__does">{hint('does', t('What it does, in one line', '一句话说明它做什么'))}</p>
              <p class="pc__seat">{hint('seat', seat)}</p>
              <dl class="pc__figs"><div><dt>{t.say('mass')}</dt><dd>{hint('mass', '—')}</dd></div><div><dt>{t.say('size')}</dt><dd>{hint('size', '—')}</dd></div></dl>
              <p class="pc__price">{t.say('ask_price')}</p>
              <span class="buy" aria-hidden="true"><span class="btn-buy scan__buy">{t.say('add')}</span></span>
            </div>
          </div>
        </aside>'''


def scan(t):
    policy = t.url('policy/')
    auto = reply(t, 'We have received your tool. We look at it and reply within one working day.\nThe model file was not sent with the form. Please reply to this email with the model file you saved (.glb). If the video gave no model, reply with your own 3D file (STL, OBJ, 3MF or GLB) or with a link to the video. If you gave the link in the form, no file is needed.',
                 '我们已收到你的工具，会先看一遍，并在一个工作日内回复。\n模型文件没有随表单发送。请回复本邮件，附上你保存的模型文件（.glb）；视频没有生成模型的，附上你自己的 3D 文件（STL、OBJ、3MF 或 GLB），或者写上视频的链接。如果表单里已经填了视频链接，就不用再发文件。')
    planned = {x['slug']: {'name': t.of(x['name']), 'category': x['category'], 'does': t.of(x['does'])} for x in TOOLS if x['level'] == 0 and x['status'] == 'planned'}
    after = [t('We check the model and your entries and reply within one working day.', '我们核对模型和你填的内容，一个工作日内回复'),
             t('We send you the product page to look at.', '我们把商品页发给你看'),
             t('After you confirm, the tool is listed.', '你确认后，工具上架')]
    end = pane(f'''
        <p>{t('The form carries what you entered, the measured size and the two places. The video and the model file are not sent with it.', '表单里只有你填的内容、量出的尺寸和两个位置。视频和模型文件不随表单发送')}</p>
        <p>{t('After sending you get a confirmation email. Reply to it with the saved model file (GLB). If the video gave no model, reply with your own 3D file or with a link to the video. If you gave the link in the form, no file is needed.', '提交后你会收到一封确认邮件。请直接回复，附上保存的模型文件（GLB）；视频没有生成模型的，附上你自己的 3D 文件，或者写上视频的链接。表单里填了链接就不用再发文件')}</p>
        <p>{t('Sending allows Xilume to show the page, the model and the description of this tool on ToolPlace.', '发送即表示同意熙联迈在 ToolPlace 上展示这把工具的页面、模型和描述。')} <a class="tlink" href="{policy}">{t('ToolPlace rules', 'ToolPlace 规则')}</a></p>
        <div class="scan__keep" data-keep hidden><div><strong data-keep-head>{t('Save the model before you send', '发送之前，先保存模型')}</strong><p data-keep-text>{t('Sending leads away from this page, and the model is not kept here. You attach the file to your reply.', '发送后会离开这个页面，模型不会留在这里。回信时要附上这个文件')}</p></div>{button(t('Save the model (GLB)', '保存模型（GLB）'), kind='line', size='l', attrs='data-save id="save-model"')}</div>
        {end_of_form(t, t.say('send_tool'),
                     f'Your details are used to list the tool and to pass orders for it on to you. {privacy(t)}',
                     f'你的信息用于上架这把工具，以及把相关的订单转给你{privacy(t)}')}
        <div class="scan__next"><h2>{t('What happens next', '接下来')}</h2><ol class="usesteps">{''.join(f'<li><p>{x}</p></li>' for x in after)}</ol></div>''', 'scan__pane scan__end')
    say = {k: t(*v) for k, v in SAY.items()}
    form = f'''<form class="scan__form" method="post" action="https://formsubmit.co/{MAIL}" data-scan-form
          data-texts="{escape(json.dumps(say, ensure_ascii=False), quote=True)}"
          data-why="{escape(json.dumps({k: t(*v) for k, v in WHY.items()}, ensure_ascii=False), quote=True)}"
          data-warnings="{escape(json.dumps({k: t(*v) for k, v in WARN.items()}, ensure_ascii=False), quote=True)}"
          data-taped="{' '.join(TAPED)}" data-example="{MEDIA}example.mp4" data-example-name="{t('Example', '示例')}"
          data-planned="{escape(json.dumps(planned, ensure_ascii=False), quote=True)}">
        {hidden(t, 'publish/scan/', 'ToolPlace tool, no electricity', auto, sent='publish/sent/')}
        <input type="hidden" name="brief" value="" data-brief>
        <input type="hidden" name="tool_json" value="" data-say="tool_json" data-json>
        {work(t)}
        {questions(t)}
        {own_card(t, t.say('l0_lumi'), t('The picture appears here once the model is made.', '模型生成后，商品图会出现在这里'))}
        {end}
      </form>'''
    name = t('A tool without electricity', '不用电的工具')
    body = wrap(head(t, t('Film a tool without electricity', '不用电的工具：拍一圈上架'),
                     t('Lumi, a small base that plugs into Basalt on the robot arm, holds a tool of this kind. Lumi is coming soon.', '这类工具夹在 Lumi 上使用。Lumi 是插在 Basalt 上的小底座，即将推出。')
                     + f' <a class="tlink" href="{t.url("design/")}">{t("For an electric tool, read the design guide.", "用电的工具请看设计教程")}</a>',
                     actions=f'<a class="tlink scan__jump" href="#open">{t("Already filmed: open your video", "已经拍好了，打开视频")}</a>',
                     above=crumbs(t, [(t.say('list'), t.url('publish/')), (name, '')]))
                + how(t) + form)
    page(t, 'publish/scan/', t('List a tool without electricity: film it on A4', '不用电的工具：放在 A4 纸上拍一圈上架'),
         t('Put a tool without electricity on a sheet of A4 and film once around it with a phone. This browser builds the model. The video is not uploaded.',
           '锅铲、刷子、铅笔这类不用电的工具：放在一张 A4 纸中间，用手机绕着拍一圈，浏览器当场生成模型和商品卡片，视频不上传'),
         body, current='publish', styles=('forms', 'scan'), scripts=('/toolplace/forms.js', '/toolplace/files.js', '/toolplace/scan-page.js'), share='publish',
         trail=[(t.say('list'), SITE + t.url('publish/')), (name, SITE + t.url('publish/scan/'))])
