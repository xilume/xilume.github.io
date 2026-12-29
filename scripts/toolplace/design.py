"""/toolplace/<slug>/ of a tool that was taken down: the address stays and says so, without a reason. No search engine keeps it.
A tool that is listed has its page from tool.py, whoever made it. scripts/add-design.py --remove takes one down."""
from datetime import date
from html import escape

from .core import REMOVED, SITE, button, crumbs, head, page, wrap

MONTHS = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')


def design(t):
    for gone in REMOVED:
        name, on = gone['name']['zh' if t.zh else 'en'], date.fromisoformat(gone['date'])
        title, shown = t('{} was taken down', '{}已下架'), escape(name)
        when = t(f'It left ToolPlace on {on.day} {MONTHS[on.month - 1]} {on.year}.', f'下架日期：{on.year} 年 {on.month} 月 {on.day} 日')
        body = wrap(head(t, title.format(shown), when, button(t.say('back_shop'), t.url()), crumbs(t, [(shown, '')])))
        page(t, f'{gone["slug"]}/', title.format(name), when, body, robots='noindex, follow', trail=[(name, SITE + t.url(f'{gone["slug"]}/'))])
