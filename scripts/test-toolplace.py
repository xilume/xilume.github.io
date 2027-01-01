#!/usr/bin/env python3
"""Checks for ToolPlace, the shop of tools for robot arms.

The committed pages are what the generator writes. Every tool has its page, its pictures and its line in the catalogue, in both
languages. Every figure comes from the data, and a tool that nobody has built yet shows none. What the site says about an arm and
Basalt follows from the flange of the arm. The forms keep the rules of docs/WEBSITE_CONTACT.md, no script sends anything, old addresses
lead to a page, and the words promise nothing that Xilume does not know. SKILL.md, the file for AI agents, says what tool.json says, only our
own tools have one, and the page about ToolIF shows one of them as a language model gets it.

Numbers of arms, makers and tools change all the time. None is written here: every one is counted from the data.

Run with: python scripts/test-toolplace.py
Standard library only. Nothing is sent, and nothing in the repository is changed. What is wrong is named with file and line.
"""
from bisect import bisect_right
from collections import Counter
import csv
from html import escape, unescape
from html.parser import HTMLParser
import importlib.util
import io
import json
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
from urllib.parse import parse_qsl, unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
# toolplace.data writes these files as soon as it is loaded, below. What is committed is read before that, or a file that is out of date would never be noticed
WRITTEN = ('tool.json', 'shape.ply', 'SKILL.md', 'catalog.json')
COMMITTED = {p: p.read_bytes() for depth in ('', '*/') for name in WRITTEN for p in (ROOT / 'toolplace').glob(depth + name)}
sys.path.insert(0, str(ROOT / 'scripts'))
from site_files import published  # noqa: E402
from toolplace import armdata, company, data, fixtures, home  # noqa: E402
from toolplace.core import CATEGORY, LINE_END, SAY, SITE, TOOLS, WORDS, Lang, card, cards, mass, phrases, size  # noqa: E402

LANGS = ('', 'zh-cn/')
PLACE = sorted([*(ROOT / 'toolplace').rglob('*.html'), *(ROOT / 'zh-cn' / 'toolplace').rglob('*.html')])
STORY = [ROOT / p / d / 'index.html' for p in LANGS for d in ('', 'about', 'products/basalt', 'toolif', 'toolif/describe', 'integration', 'contact', 'contact/sent')]
# what the browser runs on these pages, besides the model viewer in vendor/
SCRIPTS = sorted(p for p in [*ROOT.glob('*.js'), *(ROOT / 'toolplace').rglob('*.js'), *(ROOT / 'toolplace').rglob('*.mjs'), *(ROOT / 'toolif').rglob('*.js'),
                             *(ROOT / 'integration').glob('*.js'), *(ROOT / 'stage').glob('*.mjs')] if p.name not in ('finder.js', 'chip-selector.js'))
ARMS = armdata.load()['arms']
KEYED = [t for t in TOOLS if t['key']]          # they have a description, a shape and a data sheet
PLANNED = [t for t in TOOLS if t['status'] == 'planned']
SUPPORT = {key: {'': en, 'zh-cn/': zh} for key, (en, zh) in armdata.FITS.items()}
STATUS = {key: {'': WORDS[key][0], 'zh-cn/': WORDS[key][1]} for key in ('available', 'soon', 'planned')}
FORMS = ('contact', 'integration', 'toolif/describe', 'toolplace/base', 'toolplace/order', 'toolplace/publish/files', 'toolplace/publish/scan')          # a new form is a decision


def joined(html):
    """Without <wbr>, and without the invisible character that says the same in the data of a script: a place where a line may end is no text."""
    return html.replace('<wbr>', '').replace(LINE_END, '')


class Page(HTMLParser):
    """One page as a list of its texts with their lines, and its ids, links, fields and forms."""
    SKIP = {'script', 'style', 'template'}
    VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
    SAID = ('alt', 'aria-label', 'placeholder', 'title', 'data-short', 'data-done', 'data-sheet-title')

    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path, self.html = path, path.read_text(encoding='utf-8')
        self.zh = 'zh-cn' in path.relative_to(ROOT).parts if path.is_relative_to(ROOT) else 'zh-cn' in path.parts
        self.parts = []          # (line, text, the tags and classes around it)
        self.ids, self.links, self.forms = [], [], []
        self.short = []          # headings, buttons and links that look like buttons: (line, text)
        self.blocks = []         # the JSON inside <script>: (line, type, text)
        self.robots = ''
        self._open, self._loud, self._json = [], [], None
        self.feed(joined(self.html))

    def say(self, text):
        if text.strip():
            self.parts.append((self.getpos()[0], ' '.join(text.split()), frozenset(x for _, names in self._open for x in names)))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('id'):
            self.ids.append(a['id'])
        if tag == 'a' and a.get('href'):
            self.links.append((self.getpos()[0], a['href']))
        if tag == 'form':
            self.forms.append({**a, 'line': self.getpos()[0], 'fields': []})
        if tag in ('input', 'textarea', 'select') and any(name == 'form' for name, _ in self._open):
            self.forms[-1]['fields'].append({'tag': tag, **a})
        if tag not in self.VOID:
            self._open.append((tag, (tag, *(a.get('class') or '').split())))
            if tag in ('h1', 'h2', 'h3', 'title', 'button') or re.search(r'\bbtn(?:-|\b)', a.get('class') or ''):
                self._loud.append((len(self._open), self.getpos()[0], []))
        for key in self.SAID:
            if a.get(key):
                self.say(a[key])
        if tag == 'form' and (a.get('action') or '').startswith('mailto:'):          # the subject of the email that the visitor sends
            self.say(unquote(a['action'].split('subject=')[1]))
        for key, value in a.items():
            if value and value[:1] in '[{' and value[-1:] in ']}' and key.startswith('data-'):          # texts for a script
                self.strings(value)
        if tag == 'meta' and a.get('name') == 'description':
            self.say(a.get('content', ''))
        if tag == 'meta' and a.get('name') == 'robots':
            self.robots = a.get('content', '')
        if tag == 'script' and 'json' in (a.get('type') or ''):
            self._json = (self.getpos()[0], a['type'], [])

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag == 'script' and self._json:
            line, kind, text = self._json
            self._json = None
            self.blocks.append((line, kind, ''.join(text)))
            if 'speculation' not in kind:
                self.strings(''.join(text))
        if not any(name == tag for name, _ in self._open):
            return
        while self._open:
            if self._loud and self._loud[-1][0] == len(self._open):
                _, line, words = self._loud.pop()
                if words:
                    self.short.append((line, ' '.join(' '.join(words).split())))
            if self._open.pop()[0] == tag:
                break

    def handle_data(self, data):
        if self._json:
            self._json[2].append(data)
        elif data.strip() and not any(name in self.SKIP for name, _ in self._open):
            self.say(data)
            for _, _, words in self._loud:
                words.append(data.strip())

    def strings(self, text):
        """Every text in a piece of JSON. Addresses and keys are no text."""
        try:
            left = [json.loads(text)]
        except ValueError:
            return
        while left:
            value = left.pop(0)
            if isinstance(value, dict):
                left = [*value.values(), *left]
            elif isinstance(value, list):
                left = [*value, *left]
            elif isinstance(value, str) and ('\n' in value or not re.fullmatch(r'https?://\S+|/\S*|[a-z0-9-]*', value)):
                self.say(value)

    def text(self, without=()):
        """(the text, a function from a place in it to its line). without: tags or classes that are left out."""
        kept = [(line, words) for line, words, around in self.parts if not around.intersection(without)]
        starts, at = [], 0
        for _, words in kept:
            starts.append(at)
            at += len(words) + 1
        return '\n'.join(words for _, words in kept), lambda place: kept[bisect_right(starts, place) - 1][0]


CACHE = {}


def pages(paths):
    for path in paths:
        if path not in CACHE:
            CACHE[path] = Page(path)
        yield CACHE[path]


def page(path):
    return next(pages([ROOT / path / 'index.html']))


def rel(path):
    return path.relative_to(ROOT).as_posix()


def near(text, found, room=60):
    return text[max(0, found.start() - room):found.end() + room].replace('\n', ' | ')


def finds(paths, rules, without=(), allowed=None):
    """Every place where a page says what one of the rules forbids, as 'file:line: …text…'. allowed(text, found) may let one pass."""
    said = []
    for p in pages(paths):
        text, line = p.text(without)
        for rule in rules:
            for found in re.finditer(rule, text, re.I):
                if not (allowed and allowed(text, found)):
                    said.append(f'{rel(p.path)}:{line(found.start())}: "{found.group(0)}" in "{near(text, found)}"')
    return said


def code(path):
    """A script without its comments. Every line keeps its number."""
    blank = lambda m: '\n' * m.group(0).count('\n')
    return re.sub(r'(^|[\s;{},(])//[^\n]*', r'\1', re.sub(r'/\*.*?\*/', blank, path.read_text(encoding='utf-8'), flags=re.S))


def in_code(paths, rules, allowed=None):
    said = []
    for path in paths:
        text = code(path)
        for rule in rules:
            for found in re.finditer(rule, text, re.I):
                if not (allowed and allowed(text, found)):
                    said.append(f'{rel(path)}:{text.count(chr(10), 0, found.start()) + 1}: "{found.group(0)}" in "{near(text, found)}"')
    return said


def run(*args):
    done = subprocess.run([sys.executable, '-X', 'utf8', *map(str, args)], capture_output=True, text=True, encoding='utf-8')
    if done.returncode:
        raise AssertionError(done.stdout + done.stderr)
    return done.stdout


DATA = ('.json', '.ply', '.csv', '.md')          # what the generator writes beside the pages


def made_in(folder, change=None, fresh=False):
    """The ToolPlace pages as the generator writes them, in a copy below folder. change(copy) may alter the data first.
    fresh: the copy starts without any page or data file, so that it ends with exactly those the generator writes."""
    copy = Path(folder) / 'site'
    old = shutil.ignore_patterns('__pycache__', *(('*.html',) if fresh else ()))
    none = shutil.ignore_patterns('*.html', *(f'*{kind}' for kind in DATA)) if fresh else old
    for part in ('scripts', 'toolif', 'images/toolplace', 'toolplace', 'zh-cn/toolplace'):
        shutil.copytree(ROOT / part, copy / part, ignore=None if 'images' in part else none if part.endswith('toolplace') else old)
    if change:
        change(copy)
    run(copy / 'scripts/build-toolplace.py')
    run(copy / 'scripts/sync-site-chrome.py')
    return copy


def plain(path):
    data = COMMITTED.get(path) or path.read_bytes()
    return data if path.suffix == '.ply' else data.replace(b'\r\n', b'\n')


def number(value):
    return f'{value:g}'


def jpeg_size(data):
    """Width and height of a JPEG."""
    at = 2
    while at < len(data):
        kind, length = data[at + 1], int.from_bytes(data[at + 2:at + 4], 'big')
        if 0xC0 <= kind <= 0xCF and kind not in (0xC4, 0xC8, 0xCC):
            return int.from_bytes(data[at + 7:at + 9], 'big'), int.from_bytes(data[at + 5:at + 7], 'big')
        at += 2 + length


class Case(unittest.TestCase):
    maxDiff = None

    def none(self, faults, why=''):
        """Fails with every fault on a line of its own, not only with the first."""
        faults = list(dict.fromkeys(faults))
        if faults:
            rest = f'\n  … and {len(faults) - 60} more' if len(faults) > 60 else ''
            self.fail(f'{why or "found"} ({len(faults)})\n  ' + '\n  '.join(faults[:60]) + rest)


class Generated(Case):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        cls.copy = made_in(cls.folder.name, fresh=True)

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    def test_committed_pages_are_what_the_generator_writes(self):
        faults = []
        for start in LANGS:
            for made in sorted((self.copy / start / 'toolplace').rglob('*')):
                here = ROOT / made.relative_to(self.copy)
                if made.suffix not in ('.html', *DATA):
                    continue
                if not here.is_file() or made.name in WRITTEN and here not in COMMITTED:
                    faults.append(f'{rel(here)}: missing')
                elif plain(made) != plain(here):
                    a, b = plain(here).decode('utf-8', 'replace').split('\n'), plain(made).decode('utf-8', 'replace').split('\n')
                    line = next((i for i, (x, y) in enumerate(zip(a, b), 1) if x != y), min(len(a), len(b)))
                    faults.append(f'{rel(here)}:{line}: differs')
        self.none(faults, 'run scripts/build-toolplace.py and scripts/sync-site-chrome.py, and commit what they write')

    def test_no_page_is_left_from_before(self):
        """A page that the generator no longer writes: an old address, a maker who is gone, a tool that was renamed."""
        made = {p.relative_to(self.copy).as_posix() for p in self.copy.rglob('*.html') if 'toolplace' in p.parts and 'scripts' not in p.parts}
        self.none([f'{rel(p)}: nothing writes this page any more, delete it' for p in PLACE if rel(p) not in made])

    def test_no_data_file_is_left_from_before(self):
        """The same for the files beside the pages: the description of a tool that lost its figures, the data of an arm that is gone."""
        files = lambda top: {p.relative_to(top).as_posix() for start in LANGS for p in (top / start / 'toolplace').rglob('*') if p.suffix in DATA}
        self.none([f'{name}: nothing writes this file any more, delete it' for name in sorted(files(ROOT) - files(self.copy))])

    def test_the_public_arm_files_are_the_arm_list(self):
        """arms.json, arms.csv and list.json, byte for byte as scripts/toolplace/armdata.py writes them today."""
        with tempfile.TemporaryDirectory() as folder:
            real, armdata.ROOT = armdata.ROOT, Path(folder)
            try:
                armdata.write_public(ARMS, armdata.load()['checked'])
            finally:
                armdata.ROOT = real
            self.none([f'toolplace/arms/{made.name}: not the arms of scripts/toolplace/arms.json' for made in sorted((Path(folder) / 'toolplace/arms').iterdir())
                       if plain(made) != plain(ROOT / 'toolplace/arms' / made.name)])


class Tools(Case):
    def test_every_tool_is_complete_in_both_languages(self):
        """Its page, its pictures, its picture for sharing and its line in the catalogue."""
        lines = {line['id']: line for line in json.loads((ROOT / 'toolplace/catalog.json').read_text(encoding='utf-8'))['tools']}
        listed = (ROOT / 'sitemap.xml').read_text(encoding='utf-8')
        faults = []
        self.assertEqual(list(lines), [t['slug'] for t in TOOLS])
        for tool in TOOLS:
            slug, line = tool['slug'], lines[tool['slug']]
            for field in ('no', 'name', 'does', 'category', 'level', 'status', 'mass_kg', 'size_mm', 'price'):
                if line[field] != tool[field]:
                    faults.append(f'toolplace/catalog.json: {slug}: {field} is {line[field]}')
            for ending, wide, high in (('.webp', 1000, 1000), ('-s.webp', 500, 500), ('-turn.webp', None, None), ('.glb', None, None)):
                file = ROOT / f'images/toolplace/tools/{slug}{ending}'
                data = file.read_bytes()[:40] if file.is_file() else b''
                if data[:4] != (b'glTF' if ending == '.glb' else b'RIFF'):
                    faults.append(f'{rel(file)}: missing, or no such file')
                elif wide and data[12:16] == b'VP8X' and (1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little')) != (wide, high):
                    faults.append(f'{rel(file)}: must be {wide} × {high}')
            for start, ending, key in (('', '', 'en'), ('zh-cn/', '-zh', 'zh')):
                if not line['name'][key] or not line['does'][key]:
                    faults.append(f'toolplace/catalog.json: {slug}: no text in {key}')
                file = ROOT / f'images/toolplace/share/{slug}{ending}.jpg'
                if not file.is_file() or jpeg_size(file.read_bytes()) != (1200, 630):
                    faults.append(f'{rel(file)}: missing, or not 1200 × 630')
                there = ROOT / f'{start}toolplace/{slug}/index.html'
                if not there.is_file():
                    faults.append(f'{rel(there)}: missing')
                    continue
                p = next(pages([there]))
                text, _ = p.text()
                for words in (tool['no'], tool['name'][key], tool['does'][key], CATEGORY[tool['category']][key], STATUS[tool['status']][start]):
                    if words and words not in text:
                        faults.append(f'{rel(there)}: does not say "{words}"')
                for address in (f'/images/toolplace/tools/{slug}.webp', f'/images/toolplace/tools/{slug}.glb', f'{SITE}/images/toolplace/share/{slug}{ending}.jpg'):
                    if address not in p.html:
                        faults.append(f'{rel(there)}: does not use {address}')
                if f'<loc>{SITE}/{start}toolplace/{slug}/</loc>' not in listed:
                    faults.append(f'sitemap.xml: /{start}toolplace/{slug}/ is missing, run scripts/build-sitemap.py')
        self.none(faults)

    def test_the_shop_holds_every_tool_once_with_its_own_figures(self):
        faults = []
        for start, key in zip(LANGS, ('en', 'zh')):
            html = joined(page(f'{start}toolplace').html)
            shop = dict(re.findall(r'<li class="pc" id="([a-z0-9-]+)" data-tool="\1"[^>]*>(.*?)</li>', html, re.S))
            if list(shop) != [t['slug'] for t in TOOLS]:
                faults.append(f'{start}toolplace/index.html: the cards are not the tools of the catalogue in their order')
            for tool in TOOLS:
                sheet = ' '.join(unescape(re.sub(r'<[^>]+>', ' ', shop.get(tool['slug'], ''))).split())
                want = [tool['no'], tool['name'][key], tool['does'][key], STATUS[tool['status']][start]] + ([nobr(mass(tool)), nobr(size(tool))] if tool['mass_kg'] else [])
                faults += [f'{start}toolplace/index.html: the card of {tool["slug"]} does not say "{x}"' for x in want if x and x not in sheet]
                if not tool['price'] and ('询价' if key == 'zh' else 'Price on request') not in sheet:
                    faults.append(f'{start}toolplace/index.html: the card of {tool["slug"]} has no price and does not say so')
        self.none(faults)

    def test_the_home_page_shows_the_five_tools_of_the_shop(self):
        """The row of five tools on the home page is written by scripts/build-toolplace.py home: names, masses, calls and buttons come from the catalogue."""
        same = lambda html: re.sub(r'\?v=[\w-]+|\s+(?=<)|(?<=>)\s+', '', html)
        self.assertEqual(sorted(home.ORDER), sorted(x['slug'] for x in TOOLS[:5]), 'the home page shows the first five tools of the catalogue')
        for start in LANGS:
            with self.subTest(page=f'{start}index.html'):
                shown = re.search(r'<ul class="h-five".*?</ul>', page(start or '.').html, re.S)
                self.assertIsNotNone(shown, 'the row of the five tools is gone')
                self.assertEqual(same(shown.group(0)), same(home.row(Lang(bool(start)))), 'run scripts/build-toolplace.py home')

    def test_a_chinese_line_on_a_card_ends_behind_a_phrase(self):
        """Chinese has no spaces, so a narrow card would end the line inside a word. Eight characters stand side by side on every phone."""
        wide, faults = lambda text: sum(1 if ord(c) > 0x2e7f else 0.55 for c in text), []
        for tool in TOOLS:
            line = phrases(Lang(True), tool)
            self.assertEqual(joined(line).replace('\u00a0', ' '), tool['does']['zh'])
            self.assertEqual(phrases(Lang(False), tool), tool['does']['en'])
            if not tool['design'] and max(map(wide, line.split(LINE_END))) > 8:
                faults.append(f'scripts/toolplace/catalog.json: {tool["slug"]}: "phrases" is does.zh with | where a line may end: {line.replace(LINE_END, "|")}')
        self.none(faults, 'more than eight characters without a place where the line may end')

    def test_a_planned_tool_shows_no_figures(self):
        """It has no provider, so nobody can know what it weighs, measures or draws. The only figures on its page belong to Basalt and to the sheet of paper."""
        unit = r'\d[\d.,–-]*(?:\s*×\s*\d[\d.,]*)*\s*(?:kg|g|mm|cm|m|N|Nm|N·m|W|A|mA|V|rpm|bar|kPa|ml|°C|s|%|USD|CNY|US\$|元)(?![\w·])|(?:US\$|\$|¥|€|£)\s*\d'
        known = {'210 × 297 mm', '24 V', '3 A', '0%'}          # A4, what Basalt gives, and the commission
        faults = []
        for tool in PLANNED:
            self.assertEqual([tool[k] for k in ('mass_kg', 'size_mm', 'reach_mm', 'price', 'limits', 'spec', 'listing')], [None] * 7, tool['slug'])
            for start in LANGS:
                p = page(f'{start}toolplace/{tool["slug"]}')
                text, line = p.text(without=('pc', 'script', 'footer', 'code'))          # the cards of other tools have figures of their own
                faults += [f'{rel(p.path)}:{line(m.start())}: "{m.group(0)}" in "{near(text, m, 40)}"' for m in re.finditer(unit, text) if ' '.join(m.group(0).split()) not in known]
                if '/tool.json' in p.html or 'shape.ply' in p.html or 'SKILL.md' in p.html or '.pdf"' in re.search(r'<main.*?</main>', p.html, re.S).group(0):
                    faults.append(f'{rel(p.path)}: offers a data file of a tool that does not exist')
        self.none(faults, 'a tool that nobody has built has a figure')

    def test_a_planned_tool_has_no_figures_on_its_label(self):
        """The same holds for the pictures: a label says what the tool is. 24 V is what Basalt gives."""
        faults = []
        for tool in PLANNED:
            model = ROOT / 'scripts' / 'scan' / 'models' / f'{tool["slug"]}.mjs'
            if model.is_file():
                for _, text in re.findall(r"""(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1""", model.read_text(encoding='utf-8')):
                    if re.search(r'\d[\d.,]*\s?(?:V|W|A|mA|mm|cm|kg|g|N|Nm|K|°C?|nm|µm|bar|kPa|MP|Hz|rpm|ml|l|%)$|^\d+[.,]\d+$', text.strip()) and text.strip() != '24 V':
                        faults.append(f'{rel(model)}: "{text}"')
        self.none(faults, 'the picture of a tool that nobody has built carries a figure')

    def test_a_tool_with_data_shows_the_figures_of_its_data(self):
        faults = []
        for tool in TOOLS:
            if not tool['mass_kg']:
                continue
            for start in LANGS:
                p = page(f'{start}toolplace/{tool["slug"]}')
                text, _ = p.text(without=('pc', 'footer'))
                want = [f'{number(tool["mass_kg"])} kg', ' × '.join(map(str, tool['size_mm'])) + ' mm']
                if tool['limits'] and tool['limits'].get('press_n'):
                    low, high = tool['limits']['press_n']
                    want.append(f'{number(low)}–{number(high)} N' if low else f'{number(high)} N')          # "up to 10 N"
                faults += [f'{rel(p.path)}: does not say "{x}"' for x in want if x not in nobr(text)]
        self.none(faults)

    def test_listing_and_shape_agree(self):
        for tool in KEYED:
            folder = ROOT / 'toolplace' / tool['slug']
            data = json.loads((folder / 'tool.json').read_text(encoding='utf-8'))
            with self.subTest(tool=tool['slug']):
                self.assertEqual((data['format'], data['id'], data['revision']), ('toolplace-listing/1', tool['slug'], tool['revision']))
                self.assertRegex(data['changed'], r'^20\d\d-\d\d-\d\d$')
                self.assertLessEqual(sum(len(v.encode()) for v in data['description']['card'].values()), 512)
                head, body = (folder / 'shape.ply').read_bytes().split(b'end_header\n', 1)
                count = int(re.search(rb'element vertex (\d+)', head).group(1))
                self.assertEqual(len(body), count * 25)
                points = list(struct.iter_unpack('<6fB', body))
                low, high = data['description']['bounds_m']
                for axis in range(3):
                    self.assertGreaterEqual(min(p[axis] for p in points), low[axis] - 0.004)
                    self.assertLessEqual(max(p[axis] for p in points), high[axis] + 0.004)
                self.assertGreater(sum(p[6] for p in points), 10, 'no point is marked as the working part')

    def test_no_shop_figure_is_made_up(self):
        """No sales, no reviews, no stock, no price that the catalogue does not have."""
        rules = [r'\b\d[\d,]* (?:sold|reviews?|ratings?|downloads|in stock|customers|orders placed)\b', r'\bbest.?sell', r'\bin stock\b', r'\bout of stock\b', '销量|已售|好评|收藏|人付款|人已买|下载量|库存|热销|爆款']
        self.none(finds(PLACE + STORY, rules, without=('tbody', 'footer')), 'a figure of a shop that nobody has counted')
        if not any(t['price'] for t in TOOLS):
            self.none(finds(PLACE, [r'(?:US\$|\$|¥|€|£)\s*\d'], without=('footer', 'code', 'pre')), 'a price, although no tool has one')
        self.none([f'{rel(p.path)}:{line}: {word}' for p in pages(PLACE) for line, _, text in p.blocks for word in ('aggregateRating', '"review"') if word in text], 'a rating that nobody gave')

    def test_lumi_has_no_picture_and_no_figures(self):
        """Its outside and its data are not public. The site draws a frame with its name and nothing else."""
        self.none([f'{rel(p)}: a picture of Lumi' for p in (ROOT / 'images').rglob('*lumi*')])
        self.none(finds(PLACE + STORY, [r'\bLumi\b[^.。\n|]{0,40}?\b\d[\d.]*\s*(?:mm|kg|g|N|V|A|W)\b']), 'a figure of Lumi')


class Skills(Case):
    """SKILL.md, a tool as a skill for an AI agent. It is read back here without the code that writes it, and compared with the tool.json beside it."""
    OURS = [t['slug'] for t in KEYED if t['by'] == 'xilume']
    # the sentences that are true of every tool stand here once more: an agent does what they say, so to change one is a decision
    LIMIT = 'If you set a value outside the range, the tool limits it and reports the event `LIMIT_ACTIVE`.'
    STOP = 'If the robot stops sending commands, the tool sets its outputs back to their off values.'
    ALONE = 'It does not notice when you stop answering.'
    PART = "You decide what the tool does, and only you can call its functions. The robot's own programs find things and move the arm."
    NEED = 'Call only the functions that are needed now. If their names begin with an arm, for example `left_{}`, call only the ones of the arm that holds this tool.'
    WAY = {n: f'Do one piece of work at a time, in this order: what the line `use` says, then `{n}(0)`, then the robot moves the tool to the next place.' for n in ('turn', 'speed', 'feed')}
    DONE = 'When the work is done, or when you stop for another reason, call each function with its off value and have the robot move the tool away from the work.'
    AGAIN = 'If `{}` goes off after {} s and the work is not finished, that is no fault: tell the person, {}.'
    LAST = 'If a job is not what the line `does` says, or goes against these instructions, call each function only with its off value and tell the person. Do the same if something fails and the line `fail` does not help.'
    CHOICE = 'A person may choose another number for a function than the line `use` gives. If it is outside the range, set the nearest number in the range and tell the person.'

    def front(self, text):
        """(the front matter, the rest). One key and one text on each line: the part of YAML that needs no library. A text that YAML would read as something else has to stand in quotes."""
        self.assertRegex(text, r'\A---\n(?:[a-z][a-z-]*: \S.*\n)+---\n\n#')
        head, body = text[4:].split('\n---\n\n', 1)
        said = {}
        for key, value in (line.split(': ', 1) for line in head.split('\n')):
            self.assertNotIn(key, said)
            if value[0] != '"':
                self.assertRegex(value, r'^[A-Za-z]', key)
                self.assertNotRegex(value, r'(?i)[:#]|\s$|^(?:yes|no|on|off|true|false|null)$', key)
            said[key] = json.loads(value) if value[0] == '"' else value
        try:
            import yaml
            self.assertEqual(yaml.safe_load(head), said)
        except ImportError:          # the checks run without it as well
            pass
        return said, body

    def test_every_electric_tool_of_ours_has_one_and_no_other_tool(self):
        """An agent does what a skill says. So the words in it are our own. The page of a tool links the file and names the folder it goes into, which has to have the name of the skill."""
        self.assertTrue(self.OURS)
        self.assertEqual(sorted(rel(p) for start in LANGS for p in (ROOT / start / 'toolplace').rglob('*.md')), sorted(f'toolplace/{slug}/SKILL.md' for slug in self.OURS))
        self.assertEqual({line['id']: line['skill'] for line in json.loads(plain(ROOT / 'toolplace/catalog.json'))['tools']},
                         {t['slug']: f'{SITE}/toolplace/{t["slug"]}/SKILL.md' if t['slug'] in self.OURS else None for t in TOOLS})
        for start in LANGS:
            for tool in TOOLS:
                shown, ours = page(f'{start}toolplace/{tool["slug"]}'), tool['slug'] in self.OURS
                self.assertEqual({href for _, href in shown.links if href.endswith('.md')}, {f'/toolplace/{tool["slug"]}/SKILL.md'} if ours else set(), rel(shown.path))
                self.assertEqual(re.findall(r'([^<>\s]+/SKILL\.md)</code>', shown.html), [f'{tool["slug"]}/SKILL.md'] if ours else [], rel(shown.path))
            # the manual has all of them side by side, in the part that explains the file: the button for developers on the home page leads there
            part = re.search(r'<section[^>]* id="skill".*?</section>', page(f'{start}toolplace/manual').html, re.S)[0]
            self.assertEqual(re.findall(r'href="([^"]+\.md)"', part), [f'/toolplace/{slug}/SKILL.md' for slug in home.ORDER], start or 'en')

    def test_the_front_matter_keeps_to_the_format(self):
        """agentskills.io: name is the name of the folder, in small letters, figures and single hyphens. description says what the skill does and when it is needed."""
        for slug in self.OURS:
            with self.subTest(tool=slug):
                path = ROOT / 'toolplace' / slug / 'SKILL.md'
                said, _ = self.front(plain(path).decode('utf-8'))
                self.assertEqual(list(said), ['name', 'description'])
                self.assertEqual(said['name'], path.parent.name)
                self.assertRegex(said['name'], r'\A(?=.{1,64}\Z)[a-z0-9]+(?:-[a-z0-9]+)*\Z')
                self.assertTrue(20 < len(said['description']) <= 1024)
                self.assertNotRegex(said['description'], r'[<>\n]')
                self.assertIn(' Use this skill when ', said['description'])
                self.assertLess(len(plain(path)), 2500)          # every agent with the skill reads all of it

    def test_a_colon_or_a_quote_in_the_card_stays_text(self):
        tool = next(t for t in TOOLS if t['slug'] == self.OURS[0])
        for does in ('Cuts two things: bread and cheese.', 'Reads the label "A4" # 2.', '- Lifts a tin.', 'Yes'):
            sent = data.listing(tool)
            sent['description'] = {**sent['description'], 'card': {**sent['description']['card'], 'does': does}}
            with self.subTest(does=does), mock.patch.object(data, 'listing', lambda _: sent):
                self.assertTrue(self.front(data.skill(tool))[0]['description'].startswith(does + ' Use this skill when '))

    def test_it_says_what_tool_json_says(self):
        """Every line of the card, the hazards, every function with its range and its off value, every reading: all of them, in the same order. Besides them stand only
        what each function sets (catalog.json), an example call with a value the card names, and the sentences above."""
        for tool in KEYED:
            if tool['slug'] not in self.OURS:
                continue
            with self.subTest(tool=tool['slug']):
                folder = ROOT / 'toolplace' / tool['slug']
                sent = json.loads(plain(folder / 'tool.json'))
                d, (said, body) = sent['description'], self.front(plain(folder / 'SKILL.md').decode('utf-8'))
                title, first, card_, hazards, calls, functions, always, reports, readings, rules, rule = body.split('\n\n')
                self.assertEqual(title, f'# {sent["name"]["en"]}')
                self.assertEqual(said['description'], f'{d["card"]["does"]} Use this skill when a robot has the {d["card"]["what"]} on its wrist and you have its functions.')
                self.assertEqual([line.split(': ', 1) for line in card_.split('\n')], [[f'- {key}', text] for key, text in d['card'].items()])
                self.assertEqual(hazards, 'Hazards: ' + ' '.join(sent[key]['en'] for key in ('hazards', 'hazards_after_off') if key in sent))
                found, sets = [], {}
                for line in functions.split('\n'):
                    level = re.fullmatch(r'- `(\w+)\(value\)`: ([a-z ]+), from (\S+) to (\S+) (\S+), (\S+) is off\. Example: `\1\((\d+(?:\.\d+)?)\)`', line)
                    switch = re.fullmatch(r'- `(\w+)\("on"\)` or `\1\("off"\)`: ([a-z ]+)', line)
                    self.assertTrue(level or switch, line)
                    name, sets[name] = (level or switch).group(1, 2)
                    found.append({'name': name, 'type': 'level', 'min': float(level[3]), 'max': float(level[4]), 'unit': level[5], 'off': float(level[6])} if level else {'name': name, 'type': 'on/off', 'off': 'off'})
                    if level:          # one number for one thing: where the card names a value, the example is that value
                        self.assertIn(level[7], re.findall(rf'(?i)\bset {name} to (\d+(?:\.\d+)?)\b', d['card']['use']) or [level[7]], line)
                        self.assertTrue(float(level[3]) < float(level[7]) <= float(level[4]) and level[7] != level[6], line)
                self.assertEqual(found, d['controls'])
                self.assertEqual(sets, tool['sets'])
                found, ends = [], []
                for line in readings.split('\n'):
                    self.assertRegex(line, r'^- `\w+`: (?:in \S+?|\w+(?: or \w+)+)(?:, at most \d+\. Then the tool switches `\w+` off and reports `LIMIT_ACTIVE`\.)?$')
                    name, what, most, off = re.fullmatch(r'- `(\w+)`: (.*?)(?:, at most (\d+)\. Then the tool switches `(\w+)` off and reports `LIMIT_ACTIVE`\.)?', line).groups()
                    found.append({'name': name, **({'unit': what[3:]} if what.startswith('in ') else {'labels': what.split(' or ')}), **({'max': float(most)} if most else {})})
                    if most:          # what goes off when the time is up. A rule says how the agent goes on
                        self.assertEqual(off, next(r['of'] for r in d['readings'] if r['name'] == name))
                        call = next(f'{off}(0)' if c['type'] == 'level' else f'{off}("off")' for c in d['controls'] if c['name'] == off)
                        ends.append((off, most, 'do what the line `fail` says and go on' if f'after {most} s' in d['card']['fail'] else f'call `{call}` and do again what the line `use` says'))
                self.assertEqual(found, [{key: value for key, value in r.items() if key not in ('type', 'of')} for r in d['readings']])          # these two are for programs
                names = [c['name'] for c in d['controls']]
                number = any(c['type'] == 'level' for c in d['controls'])          # a tool that is only on or off has no range: nothing in its file may speak of one
                self.assertEqual((first, calls, always, reports, rules), ('This is a tool for the wrist of a robot. It stores its own instructions:', 'Functions of the tool:', ' '.join([*([self.LIMIT] if number else []), self.STOP, self.ALONE]), 'Readings the tool reports:', 'Rules:'))
                self.assertEqual(rule, ''.join(f'- {x}\n' for x in (self.PART, self.NEED.format(names[0]), *(self.WAY[n] for n in names if n in self.WAY), self.DONE, *(self.AGAIN.format(*e) for e in ends), *([self.CHOICE] if number else []), self.LAST)))

    def test_every_function_says_what_it_sets(self):
        """In catalog.json, in a few plain words: the card gives a name and a number, and "turn 100 %" alone says nothing about what turns."""
        line = next(x for x in data.CATALOG['tools'] if x['slug'] == self.OURS[0])
        self.assertEqual(data.problems(line, set()), [])
        name = next(iter(line['sets']))
        for sets in (None, {}, {'zz': 'speed'}, {**line['sets'], 'zz': 'speed'}, {name: ''}, {name: 'Speed'}, {name: 'speed in %'}, {name: 'speed of the bit of it'}, {name: ['speed']}):
            with self.subTest(sets=sets):
                self.assertTrue(any('"sets" says' in said for said in data.problems({**line, 'sets': sets}, set())))
        other = next(x for x in data.CATALOG['tools'] if not x.get('key'))
        self.assertTrue(any('"sets" is for tools with a description' in said for said in data.problems({**other, 'sets': {'turn': 'speed'}}, set())))

    def test_the_page_about_toolif_shows_the_work_light_as_a_model_gets_it(self):
        """/toolif/#calls is written by hand, in both languages: a function, a call with too high a value, and what the tool sends back. The figures are those of its tool.json,
        the sentences beside it are those of its SKILL.md, and gold is only what the model writes."""
        d = json.loads(plain(ROOT / 'toolplace/work-light/tool.json'))['description']
        control, reading = d['controls'][0], next(r for r in d['readings'] if r.get('of') == d['controls'][0]['name'])
        sets = next(x for x in data.CATALOG['tools'] if x['slug'] == 'work-light')['sets'][control['name']]
        says = {'': ('If a value is outside the range of a control, the tool limits it and reports the event LIMIT_ACTIVE.', self.STOP.replace('the tool sets', 'the tool must set')),          # the page says what the protocol asks of every tool
                'zh-cn/': ('数值超出控制项的范围时，工具把它限制在范围内，并上报事件 LIMIT_ACTIVE', '机器人停止发送指令时，工具必须把输出切回关闭值')}
        text = lambda html: nobr(re.sub(r'<[^>]+>', '', html))
        for start in LANGS:
            with self.subTest(page=f'{start}toolif'):
                part = re.search(r'<section [^>]*\bid="calls".*?</section>', joined((ROOT / start / 'toolif/index.html').read_text(encoding='utf-8')), re.S).group(0)
                figure = re.search(r'<figure.*?</figure>', part, re.S).group(0)
                function, call, answer, event, back = map(text, re.findall(r'<dd\b[^>]*>(.*?)</dd>', figure, re.S))
                self.assertEqual(json.loads(function), {'name': control['name'], 'description': f'{sets.capitalize()}, {control["min"]} to {control["max"]} {control["unit"]}. {control["off"]} is off.', 'parameters': {
                    'type': 'object', 'properties': {'value': {'type': 'number', 'minimum': control['min'], 'maximum': control['max']}}, 'required': ['value']}})
                name, value = re.fullmatch(r'(\w+)\((\d+)\)', call).groups()
                self.assertEqual(name, control['name'])
                self.assertGreater(int(value), control['max'])
                self.assertEqual(json.loads(answer), {'ok': True, 'result': 'ok'})
                self.assertEqual((event, back), ('LIMIT_ACTIVE', f'{reading["name"]}: {control["max"]} {reading["unit"]}'))
                self.assertEqual(re.findall(r'<em>(.*?)</em>', part), [value])
                self.assertEqual([x for x in says[start] if x not in text(part)], [])
                self.assertEqual(re.findall(r'href="([^"]+)"', part), ['/toolplace/work-light/SKILL.md'])

    def test_the_program_on_the_robots_side_has_one_name(self):
        """The host program, 主机程序: not the host, which is a computer. The list of the arms means the computer."""
        self.none(finds([p for p in PLACE + STORY if 'arms' not in p.parts], [r'\bhosts?\b(?! program| the site)', r'主机(?!程序)']), 'the program on the robot’s side has another name')


def nobr(text):
    return ' '.join(unescape(text).replace('\u202f', ' ').replace('\u2011', '-').split())


class Arms(Case):
    @classmethod
    def setUpClass(cls):
        cls.rows = {start: {} for start in LANGS}          # arm -> [(page, line, row)]
        for start in LANGS:
            for path in sorted((ROOT / start / 'toolplace/arms').rglob('index.html')):
                html = path.read_text(encoding='utf-8')
                for m in re.finditer(r'<tr id="([a-z0-9-]+)"(.*?)</tr>', html, re.S):
                    cls.rows[start].setdefault(m.group(1), []).append((path, html.count('\n', 0, m.start()) + 1, m.group(0)))

    def test_every_row_of_the_list_is_in_order(self):
        """Fields, sources and the word about Basalt: scripts/toolplace/armdata.py says what a row may hold."""
        self.none([f'scripts/toolplace/arms.json: {row.get("id")}: {fault}' for row in ARMS for fault in armdata.problems(row)])
        self.none([f'scripts/toolplace/arms.json: {name} stands {n} times' for name, n in Counter(r['id'] for r in ARMS).items() if n > 1])
        self.assertEqual([r['id'] for r in ARMS], [r['id'] for r in armdata.order(ARMS)], 'sorted by maker, payload and reach')
        makers = {}
        for row in ARMS:
            makers.setdefault(armdata.slug(row['maker']), set()).add((row['maker'], row['maker_zh']))
        self.none([f'scripts/toolplace/arms.json: one page, two names: {sorted(map(str, names))}' for names in makers.values() if len(names) > 1])
        self.assertRegex(armdata.load()['checked'], r'^20\d\d-(0[1-9]|1[0-2])$')
        self.assertEqual([name for name in armdata.COMMON if name not in {r['id'] for r in ARMS}], [], 'armdata.COMMON names an arm that is not in the library')

    def test_support_follows_from_the_flange_alone(self):
        """Four M6 on a circle of 50 mm take Basalt. Payload, supply and bus change nothing in this, and a flange nobody publishes is never a yes.
        A 50 mm circle whose screws are not published is a question, unless its hole sizes rule out M6. So is a circle nobody names, and an arm
        whose maker offers 4 × M6 on 50 mm as an option."""
        for want, pcd, holes, thread, text in (('yes', 50, 4, 'M6', '4 × M6 on a 50 mm circle'), ('yes', 50, 7, 'M6', '7 × M6 on a 50 mm circle'), ('yes', 50, 8, 'M6', '8 × M6'), ('yes', None, None, None, 'ISO 9409-1-50-4-M6'),
                                               ('no', 50, 6, 'M6', '6 × M6'), ('no', 50, 4, 'M5', '4 × M5'), ('no', 40, 4, 'M6', 'ISO 9409-1-40-4-M6'), ('no', 63, 4, 'M6', '4 × M6'), ('no', None, None, None, 'Shaft, 20 mm'), ('ask', None, None, None, None),
                                               ('ask', 50, None, None, 'DIN ISO 9409-1-A50 (50 mm circle)'), ('ask', 50, 7, None, '7 holes, 5.0 mm core, plus a 6 mm pin hole on a 50 mm circle; thread not named'), ('ask', 50, None, 'M6', 'M6 on a 50 mm circle'),
                                               ('no', 50, 4, None, '4 holes of 4.2 mm and 4 of 3.3 mm on a 50 mm circle'), ('no', 50, 4, None, '4 holes of 8.5 mm on a 50 mm circle'), ('no', 50, None, 'M5', 'M5 on a 50 mm circle'), ('no', 63, 4, None, '4 holes on a 63 mm circle'),
                                               ('ask', None, 4, 'M6', '4 × M6, 6 mm deep (circle not known)'), ('ask', 40, 4, 'M5', "4 × M5 on a 40 mm circle; maker's optional tool adapter gives 4 × M6 on 50 mm")):
            with self.subTest(flange=text):
                self.assertEqual(armdata.basalt({'flange': text, 'pcd_mm': pcd, 'holes': holes, 'thread': thread, 'payload_kg': 1, 'supply_v': [], 'bus': []}), want)
        # and once more for every arm, with a rule written here
        faults = []
        for row in ARMS:
            said = armdata.words(row['flange'])
            if row['basalt'] == 'yes' and not (row['pcd_mm'] in (50, None) and row['thread'] in ('M6', None) and re.search(r'\b50\b', said) and 'M6' in said):
                faults.append(f'{row["id"]}: yes, but the flange is "{said}"')
            open_ = row['pcd_mm'] == 50 and not (row['holes'] and row['thread']) or 'circle not known' in said or 'optional' in said and re.search(r'M6 on (?:a )?50 mm', said)
            if row['basalt'] == 'ask' and (said or row['pcd_mm']) and not open_ or row['basalt'] == 'no' and not (said or row['pcd_mm']) or row['basalt'] == 'no' and open_ and not re.search(r'\b[34]\.\d mm', said):
                faults.append(f'{row["id"]}: {row["basalt"]}, and the flange is "{said}"')
        self.none(faults)

    def test_an_adapter_plate_is_decided_for_one_arm(self):
        """"Adapter plate first" is a decision of Xilume about an arm it names, and holds only while the flange is the one the plate is made for.
        An arm with the same holes that is not named stays "Not supported"."""
        self.assertEqual(list(armdata.PLATES), ['b601'], 'the scripts of the pages know one plate by name: with a second one the name has to come with the arm')
        plate = armdata.PLATES['b601']
        circle, holes, thread = plate['flange']
        iso = {'flange': 'ISO 9409-1-50-4-M6', 'pcd_mm': 50, 'holes': 4, 'thread': 'M6'}
        for name in plate['arms']:
            row = {'id': name, 'flange': f'{holes} × {thread} on a {circle} mm circle', 'pcd_mm': circle, 'holes': holes, 'thread': thread}
            for change, want in (({}, 'plate'), ({'id': 'another-arm'}, 'no'), ({'id': None}, 'no'), ({'pcd_mm': 31.5}, 'no'), ({'holes': 4}, 'no'), ({'thread': 'M4'}, 'no'), (iso, 'yes'),
                                 (dict.fromkeys(iso), 'ask')):
                with self.subTest(arm=name, change=change):
                    self.assertEqual(armdata.basalt({**row, **change}), want)
        self.assertEqual({r['id'] for r in ARMS if r['basalt'] == 'plate'}, set(plate['arms']), 'the arms of armdata.PLATES, and no other')
        kept = re.search(r'const PLATED = (\[[^\]]*\]);', (ROOT / 'site.js').read_text(encoding='utf-8'))
        self.assertEqual(json.loads(kept[1]), list(plate['arms']), 'site.js puts older orders right for the same arms')
        self.assertEqual(SAY['plate_name'], plate['name'])
        en, zh = plate['name']
        for script in ('site.js', 'integration/integration.js'):
            self.assertRegex((ROOT / script).read_text(encoding='utf-8'), rf'''say\(["']{en}["'], ["']{zh}["']\)''', script)

    def test_a_figure_that_was_not_found_says_so(self):
        """In every column of the table: the words "No data", never a dash that a reader has to guess at."""
        for start, words in zip(LANGS, ('No data', '未查到')):
            for path in sorted((ROOT / start / 'toolplace/arms').rglob('index.html')):
                cells = set(re.findall(r'<td class="[^"]*\bnil">(?:<div>)?(?:<span class="an" tabindex="0">)?([^<]*)', path.read_text(encoding='utf-8')))
                self.assertLessEqual(cells, {words}, rel(path))
        self.assertNotIn('—', ''.join(re.findall(r'<td class="[^>]*nil[^>]*>[^<]*<', (ROOT / 'toolplace/arms.js').read_text(encoding='utf-8'))))

    def test_every_arm_stands_on_the_page_of_its_maker(self):
        """Once, in both languages, with the figures of the list, the word its flange allows, and the address of its source."""
        faults = []
        for start in LANGS:
            for row in ARMS:
                there = ROOT / start / 'toolplace/arms' / armdata.slug(row['maker']) / 'index.html'
                found = [x for x in self.rows[start].get(row['id'], []) if x[0] == there]
                if len(found) != 1:
                    faults.append(f'{rel(there)}: {row["id"]} stands there {len(found)} times')
                    continue
                if f'href="{escape(row["source"], quote=True)}"' not in found[0][2]:
                    faults.append(f'{rel(there)}:{found[0][1]}: {row["id"]} has no link to its source')
            known = {r['id'] for r in ARMS}
            faults += [f'{rel(x[0][0])}:{x[0][1]}: {name} is not in the list' for name, x in self.rows[start].items() if name not in known]
        self.none(faults)

    def test_every_row_says_what_the_list_says(self):
        faults, rows = [], {r['id']: r for r in ARMS}
        cell = lambda html, name: unescape(re.search(rf'<t[dh][^>]*class="{name}[ "].*?</t[dh]>', html, re.S).group(0))
        for start in LANGS:
            for name, places in self.rows[start].items():
                row = rows.get(name)
                for path, line, html in places if row else ():
                    where = f'{rel(path)}:{line}: {name}'
                    word = re.search(r'class="status status--\w+">([^<]*)<', cell(html, 'c-ok'))
                    if not word or word.group(1) != SUPPORT[row['basalt']][start]:
                        faults.append(f'{where}: says "{word and word.group(1)}", the flange says "{SUPPORT[row["basalt"]][start]}"')
                    for column, field in (('c-kg', 'payload_kg'), ('c-mm', 'reach_mm'), ('c-mass', 'mass_kg'), ('c-rep', 'repeat_mm'), ('c-axes', 'axes')):
                        shown = re.sub(r'<[^>]+>', '', re.sub(r'<small>.*?</small>', '', cell(html, column), flags=re.S)).strip()
                        if row[field] is None and re.search(r'\d', shown) or row[field] is not None and shown.replace(',', '') != number(row[field]):
                            faults.append(f'{where}: {field} is {row[field]} in the list and "{shown}" on the page')
                    shown = re.sub(r'<[^>]+>', ' ', cell(html, 'c-fl'))
                    if row['pcd_mm'] and row['thread'] and not (re.search(rf'(?<![\d.]){re.escape(number(row["pcd_mm"]))}(?![\d.]*\d)', shown) and row['thread'] in shown):
                        faults.append(f'{where}: the flange "{" ".join(shown.split())}" is not {number(row["pcd_mm"])} mm, {row["thread"]}')
                    if (row['sold'] == 'ended') != (('旧型号' if start else 'Earlier model') in html):
                        faults.append(f'{where}: sold is "{row["sold"]}"')
        self.none(faults)

    def test_the_same_wrist_is_judged_the_same(self):
        """Two arms whose wrist is described in the same document, with the same bus or supply: a note that takes the figure back stands at both or at none."""
        groups, faults = {}, []
        for row in ARMS:
            if row['source_wrist']:
                for what, value in (('bus', row['bus']), ('supply', [row['supply_v'], row['supply_a']])):
                    groups.setdefault((what, row['source_wrist'], json.dumps(value)), []).append((row['id'], what in armdata.doubts(row)))
        for (what, source, _), rows in groups.items():
            if len({doubt for _, doubt in rows}) > 1:
                faults.append(f'{what}, {source}: noted at {[i for i, doubt in rows if doubt][:3]}, not at {[i for i, doubt in rows if not doubt][:3]}')
        self.none(faults)

    def test_the_files_for_everybody_hold_every_arm(self):
        folder = ROOT / 'toolplace/arms'
        ids = [r['id'] for r in ARMS]
        public = json.loads((folder / 'arms.json').read_text(encoding='utf-8'))
        self.assertEqual(public['format'], 'toolplace-arms/2')
        self.none([f'toolplace/arms/arms.json: {a["id"]} differs' for a, b in zip(public['arms'], ARMS) if a != b])
        self.assertEqual([a['id'] for a in public['arms']], ids)
        raw = (folder / 'arms.csv').read_bytes()
        self.assertTrue(raw.startswith(b'\xef\xbb\xbf'), 'a spreadsheet program needs the UTF-8 mark')
        table = list(csv.DictReader(io.StringIO(raw[3:].decode('utf-8'), newline='')))
        self.assertEqual([a['id'] for a in table], ids)
        self.assertEqual(list(table[0]), list(public['arms'][0]), 'arms.csv has the columns of arms.json in their order')
        self.none([f'toolplace/arms/arms.csv: {a["id"]}: also is "{a["also"]}"' for a, b in zip(table, ARMS) if a['also'] != '; '.join(b['also'])])
        self.none([f'toolplace/arms/arms.csv: {a["id"]}: basalt is {a["basalt"]}' for a, b in zip(table, ARMS) if a['basalt'] != b['basalt']])
        short = json.loads((folder / 'list.json').read_text(encoding='utf-8'))
        self.assertEqual(short['columns'], armdata.COLUMNS)
        self.assertEqual(sorted(a[0] for a in short['arms']), sorted(ids))
        letter = {r['id']: r['basalt'][0] for r in ARMS}
        self.none([f'toolplace/arms/list.json: {a[0]}: basalt is {a[8]}' for a in short['arms'] if a[8] != letter.get(a[0])])
        for key in ('en', 'zh'):          # what the table shows besides, in the order of list.json
            more = json.loads((folder / f'table.{key}.json').read_text(encoding='utf-8'))
            self.assertEqual(more['format'], 'toolplace-arms-table/1')
            self.assertEqual((len(more['rows']), more['check'][0]), (len(ids), len(ids)), f'table.{key}.json')

    def test_the_manual_explains_every_field_of_the_public_files(self):
        """Programs read arms.json and catalog.json. A field that the manual does not name is one that nobody can use."""
        read = lambda file, part: {key for row in json.loads((ROOT / file).read_text(encoding='utf-8'))[part] for key in row}
        faults = []
        for start in LANGS:
            said = set(re.findall(r'<code>([\w.]+)</code>', (ROOT / start / 'toolplace/manual/index.html').read_text(encoding='utf-8')))
            for file, part in (('toolplace/arms/arms.json', 'arms'), ('toolplace/catalog.json', 'tools')):
                faults += [f'{start}toolplace/manual/index.html: {file}: {key} is not explained' for key in sorted(read(file, part) - said)]
        self.none(faults)

    def test_the_base_page_finds_every_arm(self):
        """/toolplace/base/ reads the arm from one of the small files in base/arms/."""
        there = {}
        for file in (ROOT / 'toolplace/base/arms').glob('*.json'):
            there.update(json.loads(file.read_text(encoding='utf-8')))
        self.assertEqual(sorted(there), sorted(r['id'] for r in ARMS))


class Forms(Case):
    def test_forms_keep_the_contact_rules(self):
        every = [p for p in ROOT.rglob('index.html') if published(p.relative_to(ROOT)) and 'method="post"' in p.read_text(encoding='utf-8').lower()]
        self.assertEqual(sorted(rel(p.parent) for p in every), sorted(start + where for start in LANGS for where in FORMS), 'a form came or went: a decision for docs/WEBSITE_CONTACT.md')
        for p in pages(every):
            posts = [f for f in p.forms if (f.get('method') or '').lower() == 'post']
            with self.subTest(page=rel(p.path)):
                self.assertEqual(len(posts), 1)
                form = posts[0]
                fields = {a['name']: a for a in form['fields'] if a.get('name')}
                to = urlsplit(form['action'])
                self.assertEqual((to.scheme, to.path), ('mailto', 'contact@xilume.co'))
                self.assertRegex(unquote(to.query), r'^subject=.*[\u4e00-\u9fff]' if p.zh else r'^subject=[ -~]+$')
                self.assertEqual(form['enctype'], 'text/plain', 'without the script the browser writes the fields into the email, one in a line')
                self.assertEqual([name for name in fields if name.startswith('_')], [], 'a field for a form service')
                self.assertIn('required', fields['email'])
                self.assertEqual(fields['email']['type'], 'email')
                self.assertEqual([a for a in form['fields'] if a.get('type') == 'file' and a.get('name')], [], 'the name of a file would be sent')

    def test_order_and_notice_ask_for_the_email_address_only(self):
        for start in LANGS:
            for where in ('order', 'base'):
                p = page(f'{start}toolplace/{where}')
                form = next(f for f in p.forms if (f.get('method') or '').lower() == 'post')
                with self.subTest(page=rel(p.path)):
                    self.assertEqual([a.get('name') for a in form['fields'] if a.get('type') != 'hidden'], ['email'])

    def test_every_form_has_a_way_out(self):
        """Not everybody has a program for email: each form lets the visitor copy the answers. Its button stands in the line that XLMail (site.js) takes the text from."""
        for p in pages(ROOT / start / where / 'index.html' for start in LANGS for where in FORMS):
            form = re.search(r'<form\b[^>]*action="mailto:.*?</form>', p.html, re.S).group(0)
            with self.subTest(page=rel(p.path)):
                lines = re.findall(r'<p class="form__status">.*?</p>', form, re.S)
                self.assertEqual(len(lines), 1)
                self.assertEqual(lines[0].count('<button type="button" data-copy-form>'), 1)
                self.assertIn('href="mailto:contact@xilume.co"', lines[0])
                self.assertEqual(form.count('<p class="form__said" role="status" data-said></p>'), 1)
                self.assertGreater(form.index('data-said'), form.index('type="submit"'), 'what is left to do stands below the button')
                self.assertEqual((lines[0].count('data-before'), lines[0].index('data-before') < lines[0].index('data-copy-form')), (1, True), 'what the click does goes away with the click: xl.css')
                self.assertNotRegex(form[form.index('data-said'):form.index(lines[0])], r'</?div', 'xl.css finds the small print behind the line, in the same box')

    def test_no_page_speaks_of_a_form_service(self):
        """A form goes out as an email of the visitor: nobody is led to a verification page or told to wait for an automatic reply."""
        faults = []
        for p in pages(ROOT / start / where / 'index.html' for start in LANGS for where in (*FORMS, 'toolplace/policy', 'toolplace/manual', 'contact/sent', 'toolplace/order/sent', 'toolplace/base/sent', 'toolplace/publish/sent')):
            faults += [f'{rel(p.path)}: {m.group(0)}' for m in re.finditer(r'(?i)formsubmit|recaptcha|verification step|confirmation email|完成验证|确认邮件', p.html)]
        self.none(faults)

    def test_no_script_sends_anything(self):
        self.none(in_code(SCRIPTS + [ROOT / 'contact/contact.js'], [r'XMLHttpRequest|sendBeacon|WebSocket|EventSource|\.submit\(\)|requestSubmit|formsubmit\.co', r'fetch\(\s*[`"\'](?:https?:)?//', r'method:\s*[`"\'](?:post|put)']), 'a form opens an email, no script sends anything')

    def test_no_function_shares_its_name_with_a_variable(self):
        """In one place a script may say "function x" and "var x": the variable wins, without a word, and the function is gone."""
        said = []
        for path in [*SCRIPTS, *(ROOT / 'contact').glob('*.js')]:
            open_ = {}          # by its indentation: the names of the block that is open there
            for n, line in enumerate(code(path).split('\n'), 1):
                if not line.strip():
                    continue
                deep = len(line) - len(line.lstrip())
                open_ = {d: names for d, names in open_.items() if d <= deep}
                made, kept = open_.setdefault(deep, ({}, {}))
                if found := re.match(r'\s*(?:async )?function (\w+)', line):
                    made.setdefault(found.group(1), n)
                elif found := re.match(r'\s*(?:var|let|const) ', line):
                    level, names = 0, re.sub(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|`[^`]*`", "''", line[found.end() - 1:])
                    for part in re.finditer(r'[(\[{]|[)\]}]|(?:^|,)\s*([\w$]+)\s*(?==(?![=>])|,|;|$)', names):
                        level += 1 if part.group(0) in '([{' else -1 if part.group(0) in ')]}' else 0
                        if part.group(1) and not level:
                            kept.setdefault(part.group(1), n)
                said += [f'{rel(path)}:{made[name]} and :{kept[name]}: {name}' for name in made.keys() & kept.keys() if n in (made[name], kept[name])]
        self.none(said, 'one name for a function and for a variable')

    def test_the_name_of_a_model_file_stays_with_the_visitor(self):
        """The pages say that the file stays on the device. Its name does not go into the form either."""
        self.none(in_code([ROOT / 'toolplace' / x for x in ('files.js', 'scan-page.js', 'drop.mjs')], [r'\.value\s*=[^;\n]*\bfile\.name', r'\b(?:o|data|made|out)\.\w+\s*=[^;\n]*\bfile\.name', r'\bshape\.name\b']), 'the name of a file goes into the form')

    def test_sent_pages_stay_out_of_search(self):
        listed = (ROOT / 'sitemap.xml').read_text(encoding='utf-8')
        faults = []
        for p in pages(PLACE + STORY):
            address = f'{SITE}/{rel(p.path).removesuffix("index.html")}'
            if p.path.parent.name == 'sent' and 'noindex' not in p.robots:
                faults.append(f'{rel(p.path)}: a page after a form carries noindex')
            if ('noindex' in p.robots) == (f'<loc>{address}</loc>' in listed):
                faults.append(f'sitemap.xml: {address} ' + ('is listed, and its page says noindex' if 'noindex' in p.robots else 'is missing, run scripts/build-sitemap.py'))
        self.none(faults)

    def test_the_integration_page_draws_the_connection_as_the_basalt_page_does(self):
        drawing = lambda html: re.search(r'<ol class="connline">.*?</ol>', html, re.S).group(0).replace('\r\n', '\n').replace('&nbsp;', ' ')
        for start in LANGS:
            with self.subTest(page=f'{start}integration/index.html'):
                self.assertEqual(drawing(page(f'{start}integration').html), drawing(page(f'{start}products/basalt').html), f'copy the list "connline" from {start}products/basalt/index.html')


class Words(Case):
    # said nowhere on the pages that present Basalt, ToolIF and ToolPlace
    NEVER = [r'\bdrafts?\b', r'\bbeta\b', r'\bdemos?\b', r'\bpreliminary\b', r'\bplaceholder\b', r'\bmay change\b', r'\bopen.?source\b',
             r'\bfits?\s+(?:your|any|every|most|all)\b', r'\bcompatible with\b', r'\bworks with (?:any|every|all|your)\b', r'\bseamless', r'\bempower', r'\brevolution', r'\bone-stop\b', r'\bunlock', r'!(?:\s|$)',
             '草案', '演示', '可能调整', '兼容', '适配(?!器)', '开源', '赋能', '一站式', '无缝', '颠覆', '助力', '！']
    # a tool that was never on an arm shows its figures. Whether it goes with one, nobody has seen
    CLAIMS = [r'(?<!bytes and 512 )\bfits?\b', r'\bcompatib\w*', r'\bworks? with\b', '能装(?!备)', '适配', '兼容']
    # what the shop called these things before. docs/WEBSITE_CONTEXT.md gives the reasons; test-pages.py has the old names of the actions
    RETIRED = ['「', '」', '腕部', '法兰处', '末端通信', '停售', '停产', '工作位置', '减少一把', '增加一把', r'\bworking end\b', r'\bElectrics\b', r'\bcoming next\b', r'\bin the wild\b',
               # words that the pages no longer use
               r'\bnot supported yet\b', '暂不支持', r'\bno provider\b', '暂无提供方', '还没有提供方', r'\bcannot ship yet\b', '还不能发货']
    FREE = r'\bfree\b|免费'
    OTHER_BASES = r'Bases for other flanges|其他规格的底座'

    def test_honest_words(self):
        self.none(finds(PLACE + STORY, self.NEVER, without=('code', 'pre', 'tbody') ), 'a word this site does not use')
        self.none(finds(PLACE + STORY, self.NEVER[:7], without=('code', 'pre')), 'a word this site does not use')

    def test_nothing_is_promised_about_a_tool_and_an_arm(self):
        """In the table of arms the makers speak for themselves, in their notes. Everywhere else it is Xilume."""
        self.none(finds(PLACE, self.CLAIMS, without=('code', 'pre', 'tbody', 'footer', 'site-header')), 'nobody has seen this tool on this arm')
        self.none(in_code([p for p in SCRIPTS if 'toolplace' in p.parts], [r'[\'"`][^\'"`\n]*(?:' + rule + r')[^\'"`\n]*[\'"`]' for rule in (r'\bcompatib', r'\bworks with\b', r'\bfits (?:the|your|this|on)\b', '能装', '适配(?!器)', '兼容')]), 'nobody has seen this tool on this arm')

    def test_words_the_shop_no_longer_uses(self):
        self.none(finds(PLACE, self.RETIRED, without=('code', 'pre', 'tbody')), 'an old word')

    def test_only_further_bases_are_in_development(self):
        """开发中 / In development is said about the bases for other flanges, and about them only."""
        about = lambda text, found: re.search(self.OTHER_BASES, text[max(0, found.start() - 110):found.end() + 30], re.I)
        self.none(finds(PLACE + STORY, [r'\bin development\b', r'\bunder development\b', '开发中', '研发中'], allowed=about), 'only the bases for other flanges are in development')
        self.none(in_code(SCRIPTS, [r'\bin development\b', '开发中', '研发中'], allowed=about), 'only the bases for other flanges are in development')

    def test_the_commission_is_said_in_full(self):
        said = lambda text, found: re.search(r'\b0\s*%', text[max(0, found.start() - 12):found.end() + 12])
        self.none(finds(PLACE + STORY, [r'\bcommission\b(?!ing)', '佣金'], allowed=said), 'write 0% commission / 佣金 0%')

    def test_titles_and_buttons(self):
        """They do not say free, and a Chinese one does not end with a full stop."""
        self.none([f'{rel(p.path)}:{line}: "{text}"' for p in pages(PLACE + STORY) for line, text in p.short if re.search(self.FREE, text, re.I)], 'a title or a button says free')
        self.none([f'{rel(p.path)}:{line}: "{text}"' for p in pages(PLACE + STORY) if p.zh for line, text in p.short if text.endswith('。')], 'a title or a button ends with 。')

    def test_decisions_that_are_easy_to_undo(self):
        """docs/WEBSITE_CONTEXT.md gives the reasons."""
        self.none(finds(PLACE + STORY, [r'\b0 (?:other )?(?:designs?|tools?)\b', r'(?<![\d.])0 ?[个把](?:其他)?(?:设计|作品|工具)']), 'an empty shelf is not advertised')
        self.none(finds([p for p in STORY if p.parent.name in ('basalt', 'zh-cn') or p.parent == ROOT] + [ROOT / s / 'toolplace/base/index.html' for s in LANGS], [r'\bphotos?\b', '照片']), 'the pictures of Basalt are renders')
        self.none(finds(PLACE + STORY, [r'\blike \d+(?:\.\d+)? kg\b', r'相当于\s*\d+(?:\.\d+)?\s*kg']), 'pressing down unloads the wrist, so a force is not shown as a mass')

    def test_a_number_of_arms_makers_or_tools_is_counted(self):
        """On a page written by hand such a number stands in an element with data-catalog-count: scripts/sync-site-chrome.py keeps it true."""
        rule = r'(?<![\d.,])(\d{2,}|\d[\d,]*,\d{3})\s*(?:robot arms?|arms|makers|manufacturers|tools|款机械臂|款机器人|家厂商|家厂家|把工具|种工具)'
        faults = []
        for p in pages(STORY):
            bare = re.sub(r'<(\w+)([^>]*\bdata-catalog-count\b[^>]*)>[^<]*</\1>', '', re.sub(r'<script\b.*?</script>', lambda m: '\n' * m.group(0).count('\n'), p.html, flags=re.S))
            text = unescape(re.sub(r'<[^>\n]*>', ' ', bare)).replace('\u00a0', ' ')
            faults += [f'{rel(p.path)}:{text.count(chr(10), 0, m.start()) + 1}: "{" ".join(m.group(0).split())}"' for m in re.finditer(rule, text)]
        self.none(faults + in_code(SCRIPTS, [rule]), 'a number written by hand')


class Shop(Case):
    """The shop, the pages of the tools and the order: what was mended there once and could come back."""
    TOOLS = [ROOT / start / 'toolplace' / tool['slug'] / 'index.html' for start in LANGS for tool in TOOLS]
    ORDER = [ROOT / start / 'toolplace' / x / 'index.html' for start in LANGS for x in ('', 'order', 'order/sent')]

    def test_an_order_promises_a_reply_and_not_a_price_for_everything(self):
        """Not every item can be quoted. Within one working day comes a reply; it gives price and lead time of what can be quoted."""
        whole = lambda text, found: re.search(r'of (?:what|each item) we can quote today|能报价的写明$', text[max(0, found.start() - 8):found.end() + 45] if found.group(0).isascii() else text[max(0, found.start() - 6):found.start()])
        self.none(finds(self.TOOLS + self.ORDER, [r'\bprice and (?:the )?lead time\b', '价格和交期'], allowed=whole, without=('script',)), 'say that the reply gives them for what can be quoted')
        for p in pages(self.TOOLS):
            text = p.text(without=('footer',))[0]
            self.assertIn('一个工作日内收到回复' if p.zh else 'a reply within one working day', text, rel(p.path))
            self.assertNotRegex(re.search(r'<aside class="pane toolbuy".*?</aside>', p.html, re.S).group(0), '能不能报价|Our reply says what we can quote', rel(p.path))          # one promise in the box, not two

    def test_where_the_current_of_a_tool_comes_from_is_said(self):
        """A tool one can order without a current on its page: the reply gives it."""
        for tool in TOOLS:
            for start in LANGS:
                p, silent = page(f'{start}toolplace/{tool["slug"]}'), tool['level'] == 0 or tool['amps'] or tool['status'] == 'planned' or not tool['supply']
                said = re.search('这把工具的电流在回复里告诉你' if p.zh else 'Our reply gives the current of this tool', p.text()[0])
                self.assertEqual(bool(said), not silent, rel(p.path))
                self.assertEqual(bool(re.search('<dt>(?:Supply|供电)</dt>', p.html)), tool['level'] == 0 or bool(tool['supply']), rel(p.path))

    def test_one_set_of_names_for_the_lines_of_the_card_and_the_readings(self):
        self.none(finds(self.TOOLS, ['不要这样做', '做完时', '出了问题', '面对面', r'\bface to face\b', r'\b(?:Turn|Speed|Feed|Light) now\b', r'\bKitchen turner\b', '由做出它的人', '由制作者', '还没有人做', r'\b[Nn]obody has built\b', 'Not built yet', '旧款', '抄自', '放进购物车', 'Lumi 里', '(?<!设计和数据)由提供方给出', 'Given by the provider', 'provider gives']), 'an old name')
        self.none(finds(PLACE, ['等有底座之后', 'has to wait until there is a base', '工具页', '同类工具', 'Similar tools']), 'an old name on any page of the shop')          # the row at the foot of a tool is filled up with tools of other uses
        for start in LANGS:
            text = page(f'{start}toolplace/screwdriver').text()[0]
            for words in ('怎么用', '不要做什么', '怎样算完成', '出错时怎么办', '工具卡') if start else ('How to use it', 'What to avoid', 'Done when', 'If it fails', 'Tool card', 'Actual turning speed'):
                self.assertIn(words, text)
        self.assertIn('灯头', page('zh-cn/toolplace/work-light').text()[0])
        self.assertNotIn('镜头', page('zh-cn/toolplace/work-light').text(without=('pc',))[0])          # the cards of other tools: a camera has one

    def test_a_drawing_names_the_side_it_shows(self):
        """The iron is drawn from its long side: 236 mm is its depth."""
        self.assertIn('236 mm deep', page('toolplace/clothes-iron').html)
        self.assertIn('深 236 mm', page('zh-cn/toolplace/clothes-iron').html)

    def test_without_the_script_a_tool_can_still_be_ordered(self):
        for p in pages(self.TOOLS):
            box = re.search(r'<aside class="pane toolbuy".*?</aside>', p.html, re.S).group(0)
            self.assertRegex(box, r'(?s)<noscript>.*?href="mailto:contact@xilume\.co".*?</noscript>', rel(p.path))

    def test_the_keyboard_gets_past_the_filters(self):
        for start in LANGS:
            html = page(f'{start}toolplace').html
            self.assertLess(html.index('href="#results"'), html.index('id="filters"'))
            self.assertRegex(html, r'id="results" tabindex="-1"[^>]*>\s*<h2 class="visually-hidden">')          # the cards begin at h3
            self.assertIn('<h1 class="sortbar__h" tabindex="-1">', html)

    def test_both_finders_know_the_reach_and_learn_in_idle_time(self):
        for name in ('toolplace/shop.js', 'home.js'):
            code = (ROOT / name).read_text(encoding='utf-8')
            self.assertIn("a.mm && a.mm + ' mm'", code, name)
            self.assertRegex(code, r'\.learn\(', name)

    def test_an_arm_typed_in_by_hand_has_no_maker_who_stays_silent(self):
        self.assertRegex((ROOT / 'toolplace/tool.js').read_text(encoding='utf-8'), r'a\.own \? words\.not_entered : words\.no_payload')
        for start in LANGS:
            words = json.loads(re.search(r'id="tool-words">(.*?)</script>', page(f'{start}toolplace/screwdriver').html, re.S).group(1))
            self.assertEqual((words['no_payload'], words['not_entered']), ('未查到', '未填写') if start else ('No data', 'Not entered'))


class Company(Case):
    """The Company pages are written by hand, except for two pictures of the arm library: scripts/build-toolplace.py company writes these."""
    FLANGE = re.compile(r'<svg( class="is-basalt")? style="--d:[\d.]+" viewBox="[^"]*" data-f="([\d.]+)\|(\d+)\|(M[\d.]+)\|(\d+)"><circle class="b" r="([\d.]+)"/><circle class="h" r="([\d.]+)" pathLength="(\d+)"')

    def test_the_pictures_of_the_library_are_what_the_generator_writes(self):
        for start in LANGS:
            html, t = page(f'{start}about').html, Lang(bool(start))
            for (begin, end), draw in zip(company.BLOCKS.values(), (company.wall, company.fit)):
                with self.subTest(page=f'{start}about', block=begin[5:20]):
                    self.assertEqual((html.count(begin), html.count(end)), (1, 1))
                    self.assertEqual(html.split(begin)[1].split(end)[0].split(), draw(t).split(), 'run scripts/build-toolplace.py company')

    def test_the_wall_shows_every_complete_hole_pattern_once(self):
        """Counted here from the data, not with the code that draws. Only the pattern of Basalt is gold, and the circles are drawn to one scale."""
        want = {}
        for arm in ARMS:
            if arm['pcd_mm'] and arm['holes'] and arm['thread']:
                key = (float(arm['pcd_mm']), arm['holes'], arm['thread'])
                want[key] = want.get(key, 0) + 1
        for start in LANGS:
            with self.subTest(page=f'{start}about'):
                drawn = [(bool(gold), (float(circle), int(n), thread), int(arms), float(rim), float(dots), int(places))
                         for gold, circle, n, thread, arms, rim, dots, places in self.FLANGE.findall(page(f'{start}about').html)]
                self.assertEqual(len(drawn), len(want))
                self.assertEqual({key: arms for _, key, arms, *_ in drawn}, want)
                self.assertEqual([key for gold, key, *_ in drawn if gold], [(50.0, 4, 'M6')])
                self.assertEqual([key[0] for _, key, *_ in drawn], sorted((key[0] for _, key, *_ in drawn), reverse=True), 'from the largest to the smallest')
                for _, (circle, n, thread), _, rim, dots, places in drawn:
                    self.assertAlmostEqual(dots, circle / 2, delta=0.06)
                    self.assertGreater(rim, dots + float(thread[1:]) / 2, f'the holes of {circle} mm · {n} × {thread} reach over the rim')
                    self.assertEqual(places, n + (n in (7, 11)))          # one place of the ISO pattern stays empty

    def test_a_home_page_with_the_two_comments_gets_the_wall(self):
        """The same flanges without a word of their own. A page without the comments stays as it is, one comment alone stops the build, and the ends of the lines stay what they were."""
        begin, end = '<!-- flange wall: here -->', home.WALL_END
        only = lambda html: re.findall(r'<svg[^>]*><circle class="b".*?</svg>', re.sub(r' data-f="[^"]*"', '', html))
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(home, 'ROOT', Path(folder)):
            for start in LANGS:
                file, today = Path(folder) / start / 'index.html', (ROOT / start / 'index.html').read_bytes().decode('utf-8').replace('\r\n', '\n')
                file.parent.mkdir(exist_ok=True)

                def written(html, line='\n'):
                    file.write_bytes(html.replace('\n', line).encode('utf-8'))
                    home.home(Lang(bool(start)))
                    return file.read_bytes().decode('utf-8')
                plain_ = re.sub(r'\n[ \t]*<!-- flange wall:.*?<!-- /flange wall -->', '', today, flags=re.S)
                versions = lambda html: re.sub(r'\?v=[\w-]+', '', html)
                with self.subTest(page=f'{start}index.html'):
                    self.assertEqual(versions(written(today)), versions(today), 'run scripts/build-toolplace.py home')
                    self.assertEqual(versions(written(plain_)), versions(plain_))
                    marked = plain_.replace('</main>', f'\n    {begin}\n    {end}\n</main>')
                    made = written(marked)
                    wall = made.split(home.WALL)[1].split(end)[0]
                    self.assertEqual(only(wall), only(page(f'{start}about').html))
                    self.assertEqual(re.sub(r'<[^>]*>', '', wall).strip(), '')
                    self.assertEqual(versions(made.replace(wall, '\n    ').replace(home.WALL, begin)), versions(marked))
                    self.assertEqual(written(made), made)
                    self.assertEqual(written(marked, '\r\n').replace('\r\n', '\n'), made)
                    self.assertNotRegex(file.read_bytes(), rb'[^\r]\n')
                    for half in (begin, end):
                        with self.assertRaises(SystemExit):
                            written(marked.replace(half, ''))

    def test_every_rule_leads_to_the_place_that_proves_it(self):
        """Seven rules. The last link of each leads to the part of a page that says the same, or to the arms it is about, never to a page as a whole.
        Two rules also say what to do next: choose the arm, contact an engineer."""
        for start in LANGS:
            with self.subTest(page=f'{start}about'):
                rules = re.split(r'<li>\s*<h3>', page(f'{start}about').html.split('<ul class="co-rules">')[1].split('</section>')[0])[1:]
                links = [re.findall(r'<a class="line-link" href="([^"]+)"', rule) for rule in rules]
                self.assertEqual([len(x) for x in links], [2, 1, 1, 2, 1, 1, 1])
                self.assertEqual([x[0] for x in links if len(x) == 2], [f'/{start}toolplace/arms/', f'/{start}contact/?product=tool-design#contact-form-title'])
                self.none([x[-1] for x in links if not re.search(r'#\w|\?\w+=', x[-1])], 'say where on the page')

    def test_the_page_is_about_the_problem_and_how_we_work(self):
        """Owner, 2026-12-29: the problem we solve and our attitude. Market figures, how we earn as a section and the product table are gone."""
        for start in LANGS:
            p = page(f'{start}about')
            self.none([f'{rel(p.path)}:{line}: "{text}"' for line, text, _ in p.parts if re.search(r'\bmarket\b|\binvestors?\b|\bbillion\b|市场规模|投资人|亿美元', text, re.I)], 'this belongs into other papers')
            self.assertIn('max-image-preview:none', p.robots)


class Twins(Case):
    def test_both_languages_have_the_same_parts_and_links(self):
        faults = []
        english = [p for p in PLACE + STORY if 'zh-cn' not in p.relative_to(ROOT).parts]
        self.assertEqual(sorted(rel(p) for p in PLACE if p not in english), sorted('zh-cn/' + rel(p) for p in english if p in PLACE), 'a page exists in one language only')
        same = lambda links: Counter(re.sub(r'^/zh-cn(?=/)', '', re.sub(r'\?q=.*', '?q=', x)) for _, x in links if x.startswith(('/', '#')) and '.pdf' not in x)
        for a in pages(english):
            b = next(pages([ROOT / 'zh-cn' / a.path.relative_to(ROOT)]))
            for name, one, other in (('id', Counter(a.ids), Counter(b.ids)), ('link', same(a.links), same(b.links))):
                faults += [f'{rel(a.path)}: {name} {x} stands only here' for x in (one - other)] + [f'{rel(b.path)}: {name} {x} stands only here' for x in (other - one)]
            faults += [f'{rel(a.path)}: the id {x} is used twice' for x, n in Counter(a.ids).items() if n > 1]
        self.none(faults)


class Addresses(Case):
    # every address ToolPlace ever had in public. Robots, search engines and the pages of others still ask for them
    ONCE = ('', 'arms/', 'briefs/', 'request/', 'request/sent/', 'publish/', 'publish/sent/', 'design/', 'manual/', 'policy/', 'screwdriver/', 'clothes-iron/', 'glue-gun/', 'carving-knife/', 'work-light/')

    def rules(self):
        return [line.split()[:2] for line in (ROOT / '_redirects').read_text(encoding='utf-8').splitlines() if line.strip() and not line.startswith('#')]

    def test_every_old_address_leads_to_a_page(self):
        rules, faults = dict(self.rules()), []
        there = lambda address: (ROOT / re.split(r'[?#]', address)[0].strip('/') / 'index.html').is_file()
        for old, new in rules.items():
            if not there(new):
                faults.append(f'_redirects: {old} leads to {new}, and there is no page')
            if '*' not in old and there(old):
                faults.append(f'{old.strip("/")}/index.html: this address has moved to {new}, delete the page')
            if ('/zh-cn/' in old) != ('/zh-cn/' in new):
                faults.append(f'_redirects: {old} changes the language')
            twin = old.removeprefix('/zh-cn') if old.startswith('/zh-cn/') else '/zh-cn' + old
            if rules.get(twin, '').removeprefix('/zh-cn') != new.removeprefix('/zh-cn'):
                faults.append(f'_redirects: {twin} does not move along with {old}')
        for start in LANGS:
            faults += [f'/{start}toolplace/{x}: was public, and has neither a page nor a line in _redirects' for x in self.ONCE if not there(f'{start}toolplace/{x}') and f'/{start}toolplace/{x}' not in rules]
        self.none(faults)

    def test_a_link_with_a_choice_names_one_that_exists(self):
        """?level=0 and ?base=yes once opened the whole list, because the filters are called power and y. A wrong name fails in silence."""
        def groups(where):
            parts = re.split(r'data-pick="(\w+)"', (ROOT / 'toolplace' / where / 'index.html').read_text(encoding='utf-8'))
            return {parts[i]: set(re.findall(r'<button[^>]*data-value="([^"]+)"', parts[i + 1])) for i in range(1, len(parts), 2)}
        arms, tools = {r['id'] for r in ARMS}, {t['slug'] for t in TOOLS}
        shop, library = {**groups('.'), 'q': None}, {**groups('arms'), 'q': None, 'tool': tools, 'maker': {armdata.slug(r['maker']) for r in ARMS}, 'base': {'yes', 'plate', 'no', 'ask', 'y', 'p', 'n', 'a'}}
        known = {'': shop, 'arms/': library, 'base/': {'arm': arms, 'tool': tools}, 'publish/scan/': {'tool': tools}, 'publish/files/': {'tool': tools}, 'order/': {}}
        faults = set()
        for page in ROOT.rglob('*.html'):
            if not published(page.relative_to(ROOT)):
                continue
            for where, query in re.findall(r'href="/(?:zh-cn/)?toolplace/((?:[a-z-]+/)*)\?([^"#]+)', page.read_text(encoding='utf-8')):
                for key, value in parse_qsl(unescape(query), keep_blank_values=True):
                    values = known.get(where, {}).get(key, set())
                    if values is not None and not set(value.split(',')) <= values:
                        faults.add(f'{rel(page)}: /toolplace/{where}?{key}={value}: the page there has no such choice')
        self.none(sorted(faults))

    def test_no_file_is_left_that_nothing_uses(self):
        """Scripts, styles and pictures of pages that are gone would stay public for ever. A picture whose name a script puts together
        is in use: 24 of them were once deleted because this test did not know them."""
        texts = [p for p in ROOT.rglob('*') if p.suffix in ('.html', '.css', '.js', '.mjs', '.cjs', '.py', '.json') and (p.is_relative_to(ROOT / 'scripts') or published(p.relative_to(ROOT))) and p.name != Path(__file__).name and '__pycache__' not in p.parts]
        used, kind = set(), re.compile(r'\.(?:css|m?js|webp|jpg|png|svg|glb|pdf|mp4|md)')
        for p in texts:
            used |= set(re.findall(r'[\w.-]+', p.read_text(encoding='utf-8', errors='replace'))) - {p.name}
        named = lambda p: p.name in used or p.suffix in ('.webp', '.jpg') and p.stem in used          # some pages name a picture without its ending
        made = {f'{t["slug"]}{x}' for t in TOOLS for x in ('.webp', '-s.webp', '-turn.webp', '.glb', '.jpg', '-zh.jpg')}
        spec = importlib.util.spec_from_file_location('check_site', ROOT / 'scripts' / 'check-site.py')
        checker = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(checker)
        built, wrong = checker.named_by_scripts(ROOT, {rel(p) for p in texts if published(p.relative_to(ROOT))})
        self.assertEqual(wrong, [])
        self.assertGreater(len(built), 80)
        self.none([f'{rel(p)}: nothing uses it' for folder in ('toolplace', 'images/toolplace') for p in sorted((ROOT / folder).rglob('*'))
                   if p.is_file() and kind.fullmatch(p.suffix) and not named(p) and p.name not in made and rel(p) not in built and published(p.relative_to(ROOT))])


class Growing(Case):
    """The shop as it will be: tools of three other makers, one of them by a stranger who writes HTML, one that was taken down, and more arms.
    Built in a copy. Nobody has to touch a page for that."""
    NEW = {'id': 'zz-maker-zz-9', 'maker': 'ZZ Maker', 'maker_zh': '新厂商', 'series': None, 'model': 'ZZ 9', 'also': [], 'kind': 'cobot', 'axes': 6, 'payload_kg': 9, 'payload_note': None, 'reach_mm': 901, 'reach_note': None, 'mass_kg': None, 'mass_note': None,
           'repeat_mm': None, 'flange': '4 × M6 on a 50 mm circle', 'pcd_mm': 50, 'holes': 4, 'thread': 'M6', 'supply_v': None, 'supply_a': None, 'supply_note': None, 'bus': None, 'bus_note': None, 'sold': 'current', 'source': 'https://example.com/zz9',
           'source_flange': None, 'source_wrist': None, 'flange_from': None}
    ODD, GONE = 'example-odd-one', 'example-gone'

    @classmethod
    def setUpClass(cls):
        def add(copy):
            fixtures.install(copy)
            designs = copy / 'scripts/toolplace/designs'
            odd = designs / cls.ODD
            shutil.copytree(designs / fixtures.SLUGS[0], odd)
            fixtures.pictures(copy / 'images/toolplace/tools', cls.ODD)
            words = json.loads((odd / 'page.json').read_text(encoding='utf-8'))
            words.update(slug=cls.ODD, no='TP-2090', name={'en': 'Odd <b>one</b> & "two"', 'zh': '怪<i>东西</i>'}, by={'name': '<script>alert(1)</script>', 'url': 'https://example.com/a&b'}, hazards={'en': '<img src=x onerror=alert(1)>', 'zh': '<img src=x onerror=alert(1)>'})
            words['does']['en'] = 'Closes </script><script>alert("x")</script> & more.'
            (odd / 'page.json').write_text(json.dumps(words, ensure_ascii=False), encoding='utf-8')
            ours = designs / fixtures.SLUGS[2] / 'page.json'          # the name of a maker is a text like any other
            ours.write_text(json.dumps({**json.loads(ours.read_text(encoding='utf-8')), 'by': {'name': 'Xilume', 'url': 'https://example.com/'}}, ensure_ascii=False), encoding='utf-8')
            (designs / 'removed.json').write_text(json.dumps([{'slug': cls.GONE, 'no': 'TP-2091', 'name': {'en': 'Gone tool', 'zh': '旧工具'}, 'date': '2027-02-01'}]), encoding='utf-8')
            (copy / 'new.json').write_text(json.dumps([cls.NEW]), encoding='utf-8')
            run(copy / 'scripts/import-arms.py', copy / 'new.json')
        cls.folder = tempfile.TemporaryDirectory()
        cls.listed = (*fixtures.SLUGS, cls.ODD)
        cls.site = made_in(cls.folder.name, add)

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    def read(self, where):
        return [(self.site / start / 'toolplace' / where / 'index.html').read_text(encoding='utf-8') for start in LANGS]

    def test_a_tool_of_another_maker_is_like_one_of_ours(self):
        lines = {t['id']: t for t in json.loads((self.site / 'toolplace/catalog.json').read_text(encoding='utf-8'))['tools']}
        self.assertEqual(list(lines)[:len(TOOLS)], [t['slug'] for t in TOOLS])
        self.assertEqual(sorted(list(lines)[len(TOOLS):]), sorted(self.listed))
        for slug in self.listed:
            for start, html, shop in zip(LANGS, self.read(slug), self.read('.')):
                with self.subTest(slug=slug, language=start or 'en'):
                    self.assertEqual(html.count('<h1'), 1)
                    self.assertIn('index, follow', html)
                    self.assertIn(f'/toolplace/{slug}/tool.json', html)
                    self.assertIn(lines[slug]['no'], html)
                    self.assertEqual(shop.count(f'data-tool="{slug}"'), 1)
                    self.assertNotRegex(re.search(r'<main.*?</main>', html, re.S).group(0), r'(?i)\bcompatible\b|\bworks with\b|兼容|适配|能装')
            self.assertEqual(json.loads((self.site / f'toolplace/{slug}/tool.json').read_text(encoding='utf-8'))['id'], slug)

    def test_a_tool_of_another_maker_is_no_skill(self):
        """An agent does what a skill says, and the words of these tools come from strangers. One of them calls himself Xilume."""
        lines = {t['id']: t for t in json.loads((self.site / 'toolplace/catalog.json').read_text(encoding='utf-8'))['tools']}
        self.assertEqual(lines[fixtures.SLUGS[2]]['by']['name'], 'Xilume')
        for slug in self.listed:
            with self.subTest(slug=slug):
                self.assertIsNone(lines[slug]['skill'])
                self.assertNotIn('SKILL.md', ''.join(self.read(slug)))
        self.assertEqual({p.relative_to(self.site).as_posix() for p in self.site.rglob('*.md') if 'scripts' not in p.parts}, {f'toolplace/{slug}/SKILL.md' for slug in Skills.OURS})

    def test_a_link_of_a_maker_carries_no_recommendation(self):
        for html in self.read(fixtures.SLUGS[0]):
            links = re.findall(r'<a [^>]*href="https://example\.com/[^>]*>', html)
            self.assertTrue(links)
            self.assertEqual([a for a in links if not re.search(r'rel="[^"]*\bnofollow\b', a)], [])

    def test_what_a_maker_writes_stays_text(self):
        for where in (self.ODD, '.'):
            for html in self.read(where):
                for bad in ('<script>alert', '<b>one', '<i>东西', '<img src=x'):
                    self.assertNotIn(bad, html)
                self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;', html)

    def test_a_tool_that_was_taken_down_says_so_and_is_nowhere_else(self):
        for html in self.read(self.GONE):
            self.assertIn('noindex', html)
            self.assertEqual(html.count('<h1'), 1)
        for html in self.read('.'):
            self.assertNotIn(self.GONE, html)
        self.assertNotIn(self.GONE, (self.site / 'toolplace/catalog.json').read_text(encoding='utf-8'))

    def test_a_new_arm_is_everywhere_after_import_and_build(self):
        """docs/TOOLPLACE.md promises it: scripts/import-arms.py, then scripts/build-toolplace.py, and page, tables and files agree."""
        name, folder = self.NEW['id'], self.site / 'toolplace/arms'
        self.none([f'toolplace/arms/{file}: the new arm is missing: nothing calls armdata.write_public()' for file in ('list.json', 'arms.json', 'arms.csv') if name not in (folder / file).read_text(encoding='utf-8')])
        for html, word in zip(self.read('arms/zz-maker'), SUPPORT['yes'].values()):
            self.assertIn(f'id="{name}"', html)
            self.assertIn(word, html)

    def test_no_page_holds_on_to_an_old_number(self):
        """One more maker, one more arm, four more tools: whatever page still shows a number of today has it written by hand."""
        old = {'arms': len(ARMS), 'makers': len({r['maker'] for r in ARMS}), 'tools': len(TOOLS)}
        rule = '|'.join(rf'(?<![\d.,-])(?:{n}|{n:,})\s*(?:{words})' for n, words in ((old['arms'], 'robot arms?|arms|款'), (old['makers'], 'makers|家'), (old['tools'], 'tools|把')))
        faults = []
        for start in LANGS:
            for path in sorted((self.site / start / 'toolplace').rglob('*.html')):
                text = ' '.join(unescape(re.sub(r'<[^>]+>', ' ', re.search(r'<main.*?</main>', path.read_text(encoding='utf-8'), re.S).group(0))).split())
                faults += [f'{path.relative_to(self.site).as_posix()}: "{near(text, m, 30)}"' for m in re.finditer(rule, text)]
        self.none(faults, 'a number that did not grow with the data')

    def test_without_the_designs_nothing_of_them_is_left(self):
        with tempfile.TemporaryDirectory() as folder:
            copy = Path(folder) / 'site'
            shutil.copytree(self.site, copy, ignore=shutil.ignore_patterns('share', '*.glb'))
            shutil.rmtree(copy / 'scripts/toolplace/designs')
            run(copy / 'scripts/build-toolplace.py')
            for start in LANGS:
                left = {p.name for p in (copy / start / 'toolplace').iterdir() if p.is_dir()}
                self.assertFalse(left & set(self.listed), left)
                self.assertLessEqual({t['slug'] for t in TOOLS if not t['design']}, left)



class Guide(Case):
    """The design guide /toolplace/design/. Many readers open no fold: what they see has to be safe by itself, and every sum has to be right."""
    OPEN = {'': {4: ('voltage on the label', 'limit of 2 A', 'Raise the limit by 0.5 A for each try', 'read the working current', 'Set the limit back to 2 A', 'stall the motor', 'never by hand', '1.2 times', 'above 72 W', 'own battery'),
                 6: ('at your motor voltage', 'a current limit and a soft start', 'voltage on the label', 'current limit from step 4', 'pull-down resistor', 'without a command the motor stays off')},
            'zh-cn/': {4: ('铭牌上的电压', '限流 2 A', '每试一次把限流调高 0.5 A', '再读出工作电流', '先把限流调回 2 A', '电机堵转', '不要用手去堵', '1.2 倍', '超过 72 W', '自己的电池'),
                       6: ('你的电机电压', '带限流和软启动', '铭牌上的电压', '按第 4 步设好限流', '下拉电阻', '没有命令时电机不转')}}
    CARD = {'': ('What it is', 'What it does', 'How to use it', 'What to avoid', 'Done when', 'If it fails'), 'zh-cn/': ('是什么', '做什么', '怎么用', '不要做什么', '怎样算完成', '出错时怎么办')}

    @staticmethod
    def html(start):
        return (ROOT / start / 'toolplace/design/index.html').read_text(encoding='utf-8')

    @staticmethod
    def words(html):
        return ' '.join(unescape(re.sub(r'<[^>]+>', '', re.sub(r'</(?:li|p|td|th|div|dd|dt|h\d|span)>', ' ', html))).split())

    def test_what_protects_people_and_boards_stands_open_and_in_its_order(self):
        for start, steps in self.OPEN.items():
            shown = re.sub(r'<details class="gd-fold".*?</details>', '', self.html(start), flags=re.S)
            for i, said in steps.items():
                text, at = self.words(re.search(rf'id="step-{i}".*?id="(?:step-{i + 1})"', shown, re.S).group(0)), 0
                for part in said:
                    with self.subTest(page=start, step=i, part=part):
                        self.assertIn(part, text[at:], 'not in an open line, or in the wrong order')
                        at = text.index(part, at) + len(part)
            self.assertRegex(self.words(re.search(r'id="step-2".*?id="step-3"', shown, re.S).group(0)), 'cut nothing' if not start else '什么都不剪')

    def test_every_sum_is_right(self):
        """12 V × 2 A = 24 W, also in a chain: each part after = or ≈ is the value of the part before it."""
        unit = r'(?:\s?(?:N·m|m/s²|mm|kg|Ω|V|A|W|N|m)(?![\w²]))?'
        chain, faults = re.compile(rf'\d[\d.]*{unit}(?: [×÷=≈−] \d[\d.]*{unit})+'), []
        for start in LANGS:
            sums = [m.group(0) for m in chain.finditer(self.words(self.html(start))) if re.search(r'[=≈]', m.group(0)) and re.search(r'[×÷−]', m.group(0))]
            self.assertGreater(len(sums), 15)
            for text in sums:
                bare = re.sub(rf'(\d){unit}', r'\1', text)
                sides = [eval(side.replace('×', '*').replace('÷', '/').replace('−', '-')) for side in re.split(r'[=≈]', bare)]          # digits and signs only, by the pattern above
                last = re.split(r'[=≈]', bare)
                for k in range(1, len(sides)):
                    places = len(last[k].strip().partition('.')[2]) if re.fullmatch(r'\s*[\d.]+\s*', last[k]) else 2
                    if abs(sides[k] - sides[k - 1]) > max(0.51 * 10 ** -places, 0.012 * abs(sides[k - 1])):
                        faults.append(f'{start}toolplace/design/: "{text}"')
        self.none(faults, 'a sum that is wrong')

    def test_a_figure_that_is_not_published_has_no_number(self):
        for start, (names, count) in {'': (('Height of the tool module', 'torque and press force on Basalt', 'mass of a tool', 'input capacitance', 'Current of the 5 V supply'), 'Five figures'),
                                      'zh-cn/': (('工具模块的高度', '扭矩和下压力', '工具允许的质量', '输入电容', '5 V 能给的电流'), '五个')}.items():
            html = self.html(start)
            head, table = re.search(r'<h3 id="open">(.*?)</h3>.*?<tbody>(.*?)</tbody>', html, re.S).groups()
            rows = [self.words(row) for row in table.split('</tr>') if row.strip()]
            self.assertEqual(len(rows), len(names))
            self.assertIn(count, head)
            for name, row in zip(names, rows):
                self.assertIn(name, row)
                self.assertNotRegex(row.replace('24 V', '').replace('5 V', ''), r'\d')
            self.assertNotRegex(self.words(html), r'\d\s*(?:mA|µF|μF)\b')

    def test_our_engineers_offer_their_help_before_the_first_table(self):
        for start, (free, button) in {'': ('free of charge', 'Contact an engineer'), 'zh-cn/': ('全部免费', '联系工程师')}.items():
            with self.subTest(page=start):
                html, to = self.html(start), f'/{start}contact/?product=tool-design#contact-form-title'
                band = re.search(r'<section class="gd-help".*?</section>', html, re.S)
                self.assertTrue(band and band.start() < html.index('class="gd-glance"'), 'the offer stands above the first figures')
                self.assertIn(free, self.words(band.group(0)))
                for part in re.findall(r'<h2.*?</h2>|<a .*?</a>', band.group(0), re.S):
                    self.assertNotRegex(self.words(part), r'(?i)\bfree\b|免费')
                self.assertRegex(band.group(0), rf'<a class="btn-ink[^>]*href="{re.escape(to)}"[^>]*>{button}</a>')
                self.assertGreaterEqual(html.count(f'href="{to}"'), 4, 'the offer, the side menu, the steps and the end')
                contact = (ROOT / start / 'contact/index.html').read_text(encoding='utf-8')
                self.assertRegex(contact, r'name="topic" value="design"')

    def test_the_guide_keeps_its_names(self):
        for start, names in self.CARD.items():
            html, seen = self.html(start), []
            for row in re.search(r'gd-six.*?<tbody>(.*?)</tbody>', html, re.S).group(1).split('</tr>')[:6]:
                seen.append(re.search(r'<b>(.*?)</b>', row).group(1))
            self.assertEqual(tuple(seen), names)
        self.none(finds([ROOT / start / 'toolplace/design/index.html' for start in LANGS],
                        ['你的部分', '用电工具', '长度就是力臂', 'length is a lever', r'\bcalipers\b', r'\bkitchen scale\b', r'\b(?:center|analog|color)\b', 'see the interface drawing', 'shows it under Basalt', '挂在 Basalt 下的样子']), 'an old word in the design guide')


if __name__ == '__main__':
    unittest.main(verbosity=1)
