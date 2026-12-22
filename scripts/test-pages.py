"""Reads every published page as a browser and a screen reader would, and checks what a visitor would stumble over:
ids, names of links and fields, headings, pictures, the length of titles, and that both languages say and offer the same.
Offline, a few seconds. Pages are found by themselves; a new page needs no entry here."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import unittest

from site_files import published

ROOT = Path(__file__).resolve().parents[1]
VOID = 'area base br col embed hr img input link meta source track wbr'.split()
SILENT = ('script', 'style', 'template', 'noscript')
# the debug tools keep the titles, texts and file names they had before the rebuild of December 2026
DEBUG = re.compile(r'(?:zh-cn/)?(?:products/(?!basalt)|shop|solutions|applications|documentation|downloads|chip-selector)')
# names an action used to have; docs/WEBSITE_CONTEXT.md lists the one name each action has now
RETIRED = ('Copy values', 'Save tool.json', 'Submit tool details', 'I need this tool', 'Need help choosing', 'Is your tool not here', '加入需求单', '我要这把工具', '我来设计', '发出需求', '发出设计', '发出咨询', '已发出', 'ToolIF 怎么工作')


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent, self.kids = tag, dict(attrs), parent, []

    def text(self):
        """What is read aloud: words and the alternatives of pictures, without what is hidden from a screen reader."""
        if self.tag in SILENT or self.attrs.get('aria-hidden') == 'true':
            return ''
        return self.attrs.get('alt') or '' if self.tag == 'img' else ''.join(k if isinstance(k, str) else k.text() for k in self.kids)

    def walk(self):
        yield self
        for kid in self.kids:
            if isinstance(kid, Node):
                yield from kid.walk()

    def inside(self, *tags):
        node = self.parent
        while node and node.tag not in tags:
            node = node.parent
        return node


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.top = self.at = Node('', [], None)
        self.feed(path.read_text(encoding='utf-8'))
        self.nodes = list(self.top.walk())
        self.ids = Counter(n.attrs['id'] for n in self.nodes if n.attrs.get('id'))
        self.moved = any(n.tag == 'meta' and n.attrs.get('http-equiv', '').lower() == 'refresh' for n in self.nodes)
        self.main = next((n for n in self.nodes if n.tag == 'main'), self.top)

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.at)
        self.at.kids.append(node)
        if tag not in VOID:
            self.at = node

    def handle_startendtag(self, tag, attrs):
        self.at.kids.append(Node(tag, attrs, self.at))

    def handle_endtag(self, tag):
        node = self.at
        while node and node.tag != tag:
            node = node.parent
        if node and tag not in VOID:
            self.at = node.parent

    def handle_data(self, data):
        self.at.kids.append(data)

    def meta(self, name):
        return next((n.attrs.get('content', '') for n in self.nodes if n.tag == 'meta' and n.attrs.get('name') == name), '')

    def title(self):
        return next((''.join(k for k in n.kids if isinstance(k, str)).strip() for n in self.nodes if n.tag == 'title'), '')


PAGES = {path.relative_to(ROOT).as_posix(): Page(path) for path in sorted(ROOT.rglob('*.html')) if published(path.relative_to(ROOT)) and path.parent.name != 'files'}          # files/ holds downloads
PAGES = {name: page for name, page in PAGES.items() if not page.moved and page.title()}
NEW = {name: page for name, page in PAGES.items() if not DEBUG.match(name)}
PAIRS = [(name, page, PAGES['zh-cn/' + name]) for name, page in NEW.items() if not name.startswith('zh-cn/') and 'zh-cn/' + name in PAGES]


def width(text):
    """Search results cut by width: a Chinese character counts one, a Latin letter half."""
    return sum(1 if ord(c) > 0x2E7F else .5 for c in text)


def address(href):
    """The same target in both languages: without the language, the subject of a mail and the language of a PDF."""
    return re.sub(r'\?subject=.*|_(?:EN|CN)(?=\.pdf)', '', re.sub(r'^/zh-cn(?=/)', '', href))


class Pages(unittest.TestCase):
    def each(self, check, pages=PAGES):
        for name, page in pages.items():
            with self.subTest(page=name):
                check(page)

    def test_an_id_is_used_once_and_every_reference_leads_somewhere(self):
        def check(page):
            self.assertEqual([k for k, n in page.ids.items() if n > 1], [])
            self.assertEqual([f'<{n.tag} {key}="{one}">' for n in page.nodes for key in ('for', 'list', 'aria-controls', 'aria-labelledby', 'aria-describedby')
                              for one in n.attrs.get(key, '').split() if one not in page.ids], [])
        self.each(check)

    def test_links_buttons_and_fields_have_a_name(self):
        def check(page):
            labels = {n.attrs.get('for') for n in page.nodes if n.tag == 'label'}
            silent = []
            for n in page.nodes:
                if n.attrs.get('aria-hidden') == 'true' or n.attrs.get('aria-label') or n.attrs.get('aria-labelledby'):
                    continue
                if n.tag == 'button' or n.tag == 'a' and 'href' in n.attrs:
                    named = n.text().strip() or n.attrs.get('title') or 'hidden' in n.attrs          # a control that starts out hidden gets its words from a script
                elif n.tag in ('select', 'textarea') or n.tag == 'input' and n.attrs.get('type') not in ('hidden', 'submit', 'button'):
                    named = n.attrs.get('id') in labels or n.inside('label')
                else:
                    continue
                if not named:
                    silent.append(f'<{n.tag} {n.attrs}>')
            self.assertEqual(silent, [])
        self.each(check)

    def test_one_main_heading_and_no_picture_without_an_alternative(self):
        def check(page):
            self.assertEqual(sum(n.tag == 'h1' for n in page.nodes), 1)
            self.assertEqual([n.attrs.get('src') for n in page.nodes if n.tag == 'img' and 'alt' not in n.attrs], [])
        self.each(check)

    def test_a_new_window_cannot_reach_back(self):
        self.each(lambda page: self.assertEqual([n.attrs.get('href') for n in page.nodes if n.attrs.get('target') == '_blank' and 'noopener' not in n.attrs.get('rel', '')], []))

    def test_titles_and_descriptions_are_shown_whole_in_search_results(self):
        for name, page in NEW.items():
            if 'noindex' in page.meta('robots'):
                continue
            with self.subTest(page=name):
                title, words = page.title(), page.meta('description')
                size, most = (width, (30, 80)) if name.startswith('zh-cn/') else (len, (61, 155))
                self.assertLessEqual(size(title), most[0], title)
                self.assertLessEqual(size(words), most[1], words)
                self.assertGreaterEqual(size(words), most[1] * .35, words)

    def test_pictures_keep_their_place_while_they_load(self):
        self.each(lambda page: self.assertEqual([n.attrs['src'] for n in page.nodes if n.tag == 'img' and n.attrs.get('src') and not (n.attrs.get('width') and n.attrs.get('height'))], []), NEW)

    def test_both_languages_offer_the_same(self):
        for name, page, other in PAIRS:
            with self.subTest(page=name):
                english, chinese = (Counter(address(n.attrs['href']) for n in p.main.walk() if n.tag == 'a' and n.attrs.get('href')) for p in (page, other))
                self.assertEqual(sorted((english - chinese).elements()), [], 'only in English')
                self.assertEqual(sorted((chinese - english).elements()), [], 'only in Chinese')
                english, chinese = (Counter(n.tag for n in p.main.walk() if n.tag in ('h1', 'h2', 'h3', 'section', 'figure', 'img', 'button', 'input', 'select', 'textarea', 'dt', 'tr', 'details')) for p in (page, other))
                self.assertEqual(english, chinese)

    def test_an_action_has_one_name(self):
        self.each(lambda page: self.assertEqual([word for word in RETIRED if word in page.main.text()], []), NEW)


if __name__ == '__main__':
    unittest.main()
