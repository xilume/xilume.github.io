"""What the forms of ToolPlace share. The rules are in docs/WEBSITE_CONTACT.md: a form opens an email to our public mailbox with the
answers in it, and the visitor sends it. XLMail in site.js writes it. Nothing is sent by a script."""
from html import escape
from urllib.parse import quote

from .core import MAIL


def opens(subject):
    """The attributes of a form, with the subject of the email. Without the script the browser puts the fields into the email by itself."""
    return f'method="post" action="mailto:{MAIL}?subject={quote(subject)}" enctype="text/plain"'


def chips(name, items, checked=None, required=False):
    return '<div class="chips">' + ''.join(f'<label><input type="radio" name="{name}" value="{escape(v, quote=True)}"{" checked" if v == checked else ""}{" required" if required and i == 0 else ""}><span>{text}</span></label>' for i, (v, text) in enumerate(items)) + '</div>'


STEP_LEFT = '<p class="form__said" role="status" data-said></p>'          # right below the button. XLMail writes here what is left to do once the email has opened


def way_out(t, inside=('your answers', '你填的内容都在里面'), copy=('copy your answers', '复制填好的内容'), them='them'):
    """What the button does, and what to do when no email opens. The first part, data-before, is not shown after the click (xl.css, .form__said)."""
    return ('<p class="form__status">'
            + t(f'<span data-before>An email opens with {inside[0]} in it. Press send there. </span>If no email opens, <button type="button" data-copy-form>{copy[0]}</button> and send {them} to <a href="mailto:{MAIL}">{MAIL}</a>.',
                f'<span data-before>点击后会打开一封写好的邮件，<span>{inside[1]}，</span>确认后发送即可。</span><span>没有打开时，<span>可以<button type="button" data-copy-form>{copy[1]}</button>，</span>发到 <a href="mailto:{MAIL}">{MAIL}</a></span>')
            + '</p>')


def privacy(t):
    """The link below every form."""
    return f'<span class="bits bits--in"><span><a href="{t.url("policy/")}#data">{t("What happens to your data", "你的数据怎么处理")}</a></span></span>'


def end_of_form(t, button, note_en, note_zh):
    return f'''<div class="send"><button class="btn btn--ink" type="submit">{button}</button></div>
            {STEP_LEFT}
            {way_out(t)}
            <p class="note">{t(note_en, note_zh)}</p>'''
