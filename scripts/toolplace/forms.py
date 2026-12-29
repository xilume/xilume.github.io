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


def privacy(t):
    """The two links below every form, on a line of their own. Where it is full, the second goes to the next one: no dot is left alone at its end."""
    return (f'<span class="bits bits--in"><span><a href="{t.url("policy/")}#data">{t("What happens to your data", "你的数据怎么处理")}</a></span> '
            f'<span><a href="https://formsubmit.co/privacy.pdf">{t("FormSubmit’s privacy policy", "FormSubmit 隐私政策")}</a></span></span>')


def end_of_form(t, button, note_en, note_zh):
    return f'''<div class="honey" aria-hidden="true"><label for="f-web">Leave this field empty</label><input id="f-web" type="text" name="_honey" tabindex="-1" autocomplete="off"></div>
            <div class="send"><button class="btn btn--ink" type="submit">{button}</button></div>
            <p class="form__status">{t('Sending opens FormSubmit, where you complete a verification step. If that page does not open, <button type="button" data-copy-form>copy your answers</button> and email them to <a href="mailto:contact@xilume.co">contact@xilume.co</a>.', '提交后会打开 FormSubmit 页面完成验证。<span>打不开时，<span>可以<button type="button" data-copy-form>复制填好的内容</button>，</span>发到 <a href="mailto:contact@xilume.co">contact@xilume.co</a></span>')}</p>
            <p class="note">{t(note_en, note_zh)}</p>'''
