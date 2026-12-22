"""Pieces of the two forms. The rules for these forms are in docs/WEBSITE_CONTACT.md: a plain POST to the public mailbox,
the verification step and the automatic reply stay on, and nothing is sent by a script."""
from html import escape

from .core import SITE

def hidden(t, path, subject, reply, sent=None):
    """sent: the page of ours that FormSubmit opens after the verification step."""
    fields = [('_url', SITE + t.url(path)), ('_subject', f'{subject} — {t("English", "中文")}'), ('_template', 'table'), ('language', t('en', 'zh-CN')), ('_captcha', 'true'), ('_autoresponse', reply)]
    if sent:
        fields.append(('_next', SITE + t.url(sent)))
    return '\n            '.join(f'<input type="hidden" name="{n}" value="{escape(v, quote=True).replace(chr(10), "&#10;")}">' for n, v in fields)


def reply(t, en, zh):
    return t(f'Thank you for writing to Xilume\n\nHello,\n{en}\n\nBest regards,\nXilume Team\ncontact@xilume.co\nxilume.co\n\nThis is an automated confirmation email.',
             f'感谢你联系熙联迈\n\n你好，\n{zh}\n\n熙联迈团队\ncontact@xilume.co\nxilume.co\n\n此邮件为系统自动确认。')


def chips(name, items, checked=None, required=False):
    return '<div class="chips">' + ''.join(f'<label><input type="radio" name="{name}" value="{escape(v, quote=True)}"{" checked" if v == checked else ""}{" required" if required and i == 0 else ""}><span>{text}</span></label>' for i, (v, text) in enumerate(items)) + '</div>'


def arm_rows(t, model=False, help=''):
    """The four rows that describe an arm. toolplace/arm.js keeps them in step with what the visitor entered on other pages.
    The integration page carries the same markup by hand; scripts/test-toolplace.py compares the two.
    help: a line under the flange row, for the page that explains how to measure it."""
    opt = f'<small>{t("Optional", "选填")}</small>'
    screw = lambda d, n, m: f'{d} mm, {n} × {m}' if not t.zh else f'{d} mm，{n} × {m}'
    rows = [
        ('arm_flange', t('Flange', '法兰'), [('31.5', screw('31.5', 4, 'M5')), ('40', screw(40, 4, 'M6')), ('50', screw(50, 4, 'M6')), ('50-7', screw(50, 7, 'M6')), ('63', screw(63, 4, 'M6')), ('80', screw(80, 6, 'M8')), ('other', t('Other', '其他')), ('unsure', t('Not sure', '不确定'))]),
        ('arm_supply', t('24 V at the wrist', '法兰处有 24 V 吗'), [('24', t('Yes', '有')), ('other', t('Another voltage', '其他电压')), ('none', t('None', '没有')), ('unsure', t('Not sure', '不确定'))]),
        ('arm_bus', t('Bus at the wrist', '法兰处的总线'), [('can', 'CAN'), ('rs485', 'RS&#8209;485'), ('other', t('Another bus', '其他总线')), ('none', t('None', '没有')), ('unsure', t('Not sure', '不确定'))])]
    amps = f'<div class="field field--unit armrow__amps" data-amps hidden><label for="arm-amps">{t("Current", "电流")}{opt}</label><input id="arm-amps" name="arm_supply_a" type="text" inputmode="decimal" maxlength="6" autocomplete="off"><i>A</i></div>'
    out = [f'<fieldset class="field"><legend>{name}</legend>{chips(key, items)}{amps if key == "arm_supply" else help if key == "arm_flange" else ""}</fieldset>' for key, name, items in rows]
    out.append(f'<div class="field field--unit armrow__kg"><label for="arm-kg">{t("Payload", "负载")}</label><input id="arm-kg" name="arm_payload_kg" type="text" inputmode="decimal" maxlength="7" autocomplete="off"><i>kg</i></div>')
    if model:
        out.insert(0, f'<div class="field"><label for="arm-model">{t("Model", "型号")}{opt}</label><input id="arm-model" name="arm" type="text" maxlength="160" placeholder="{t("Maker and model", "厂商和型号")}" autocomplete="off"></div>')
    return '<div class="armrows" data-arm-rows>' + ''.join(out) + '</div>'


def end_of_form(t, button, note_en, note_zh, extra=''):
    return f'''<div class="honey" aria-hidden="true"><label for="f-web">Leave this field empty</label><input id="f-web" type="text" name="_honey" tabindex="-1" autocomplete="off"></div>
            <div class="send"><button class="btn btn--ink" type="submit">{button}</button>{extra}</div>
            <p class="form__status">{t('Sending opens FormSubmit, where you complete a verification step. If that page does not open, <button type="button" data-copy-form>copy your answers</button> and email them to <a href="mailto:contact@xilume.co">contact@xilume.co</a>.', '提交后会打开 FormSubmit 页面完成验证。<span>打不开时，<span>可以<button type="button" data-copy-form>复制填好的内容</button>，</span>发到 <a href="mailto:contact@xilume.co">contact@xilume.co</a></span>')}</p>
            <p class="note">{t(note_en, note_zh)}</p>'''
