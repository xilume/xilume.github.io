#!/usr/bin/env python3
"""Checks for ToolPlace: the committed pages are what the generator writes, the numbers agree everywhere,
the forms keep the rules of docs/WEBSITE_CONTACT.md, and the words stay honest.

Run with: python scripts/test-toolplace.py
Standard library only. Nothing is sent, and nothing in the repository is changed.
"""
import csv
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from toolplace.core import ARMS, BRIEFS, SITE, TOOLS, Lang, size  # noqa: E402
from toolplace.forms import arm_rows  # noqa: E402

PLACE = sorted([*(ROOT / 'toolplace').rglob('*.html'), *(ROOT / 'zh-cn' / 'toolplace').rglob('*.html')])
STORY = [ROOT / p / d / 'index.html' for p in ('', 'zh-cn') for d in ('', 'about', 'products/basalt', 'toolif', 'integration', 'contact')]
BY_HAND = [ROOT / p / d / 'index.html' for p in ('', 'zh-cn') for d in ('integration', 'contact/sent')]


class Page(HTMLParser):
    """Visible text, ids, links, titles, buttons and form fields of one page."""
    SKIP = {'script', 'style', 'template', 'noscript'}
    VOID = {'meta', 'link', 'img', 'input', 'br', 'hr', 'source', 'path', 'circle', 'rect', 'line', 'use', 'image'}

    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path, self.html = path, path.read_text(encoding='utf-8')
        self.text, self.ids, self.links, self.fields, self.forms = [], [], [], [], []
        self.short = []          # headings, buttons and links that look like buttons
        self._skip, self._open, self.main = 0, [], []
        self.feed(self.html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.append(a['id'])
        if tag == 'a' and a.get('href'):
            self.links.append(a['href'])
        if tag == 'form':
            self.forms.append(a)
        if tag in ('input', 'textarea', 'select') and self.forms:
            self.fields.append((tag, a))
        if tag in self.SKIP:
            self._skip += 1
        if tag not in self.VOID:
            loud = tag in ('h1', 'h2', 'h3', 'title', 'button') or 'btn' in (a.get('class') or '').split()
            self._open.append((tag, [] if loud else None))
        for key in ('alt', 'aria-label', 'placeholder', 'title'):
            if a.get(key):
                self.text.append(a[key])
        if tag == 'meta' and a.get('name') == 'description':
            self.text.append(a.get('content', ''))

    def handle_endtag(self, tag):
        while self._open:
            name, words = self._open.pop()
            if name in self.SKIP:
                self._skip -= 1
            if words:
                self.short.append(' '.join(' '.join(words).split()))
            if name == tag:
                break

    def handle_data(self, data):
        if self._skip or not data.strip():
            return
        self.text.append(data.strip())
        for _, words in self._open:
            if words is not None:
                words.append(data.strip())


def pages(paths):
    return [Page(p) for p in paths]


def name(path):
    return '/' + path.relative_to(ROOT).as_posix().removesuffix('index.html')


def made_in(folder, change=None):
    """The ToolPlace pages as the generator writes them, in a copy below folder. change(copy) may alter the data first."""
    copy = Path(folder) / 'site'
    for part in ('scripts', 'toolif', 'images/toolplace', 'toolplace', 'zh-cn/toolplace'):
        shutil.copytree(ROOT / part, copy / part, ignore=shutil.ignore_patterns('__pycache__'))
    if change:
        change(copy)
    for script in ('build-toolplace.py', 'sync-site-chrome.py'):
        run = subprocess.run([sys.executable, str(copy / 'scripts' / script)], capture_output=True, text=True, encoding='utf-8')
        if run.returncode:
            raise AssertionError(run.stdout + run.stderr)
    return copy


def in_node(code, data):
    """Runs code after toolplace/arm.js in Node.js with data as `given`, and returns what it leaves in `out`. None without Node.js."""
    node = shutil.which('node')
    if not node:
        return None
    start = ('globalThis.window = globalThis; globalThis.document = { documentElement: { lang: "en" } }; require(process.argv[1]);'
             'const given = JSON.parse(require("fs").readFileSync(0, "utf8")); let out = {};')
    run = subprocess.run([node, '-e', start + code + 'process.stdout.write(JSON.stringify(out));', str(ROOT / 'toolplace/arm.js')], input=json.dumps(data), capture_output=True, text=True, encoding='utf-8')
    if run.returncode:
        raise AssertionError(run.stderr)
    return json.loads(run.stdout)


class Generated(unittest.TestCase):
    def test_committed_pages_are_what_the_generator_writes(self):
        with tempfile.TemporaryDirectory() as folder:
            copy = made_in(folder)
            for made in sorted([*(copy / 'toolplace').rglob('*'), *(copy / 'zh-cn' / 'toolplace').rglob('*')]):
                if made.suffix not in ('.html', '.json', '.ply', '.csv'):
                    continue
                here = ROOT / made.relative_to(copy)
                with self.subTest(file=name(here)):
                    self.assertTrue(here.is_file(), 'run scripts/build-toolplace.py and scripts/sync-site-chrome.py')
                    self.assertEqual(made.read_bytes().replace(b'\r\n', b'\n') if made.suffix != '.ply' else made.read_bytes(),
                                     here.read_bytes().replace(b'\r\n', b'\n') if made.suffix != '.ply' else here.read_bytes(),
                                     'run scripts/build-toolplace.py and scripts/sync-site-chrome.py')


class Numbers(unittest.TestCase):
    def test_listing_and_shape_agree(self):
        for tool in TOOLS:
            folder = ROOT / 'toolplace' / tool['slug']
            data = json.loads((folder / 'tool.json').read_text(encoding='utf-8'))
            with self.subTest(tool=tool['slug']):
                self.assertEqual(data['format'], 'toolplace-listing/1')
                self.assertGreaterEqual(data['revision'], 1)
                self.assertRegex(data['changed'], r'^20\d\d-\d\d-\d\d$')
                self.assertLessEqual(sum(len(v.encode()) for v in data['description']['card'].values()), 512)
                raw = (folder / 'shape.ply').read_bytes()
                head, body = raw.split(b'end_header\n', 1)
                count = int(re.search(rb'element vertex (\d+)', head).group(1))
                self.assertEqual(len(body), count * 25)
                points = [struct.unpack_from('<6fB', body, i * 25) for i in range(count)]
                low, high = data['description']['bounds_m']
                for axis in range(3):
                    self.assertGreaterEqual(min(p[axis] for p in points), low[axis] - 0.004)
                    self.assertLessEqual(max(p[axis] for p in points), high[axis] + 0.004)
                self.assertGreater(sum(p[6] for p in points), 10, 'no point is marked as the working part')

    def test_every_page_shows_the_numbers_of_the_data(self):
        for prefix in ('', 'zh-cn/'):
            for tool in TOOLS:
                page = Page(ROOT / f'{prefix}toolplace/{tool["slug"]}/index.html')
                text = ' '.join(page.text)
                with self.subTest(page=name(page.path)):
                    self.assertIn(f'{tool["spec"]["mass"]:g} kg', text)
                    self.assertIn(' × '.join(str(v) for v in size(tool)) + ' mm', text)

    def test_home_counts_match_the_catalogue(self):
        for path, words in ((ROOT / 'index.html', ((rf'\b{len(TOOLS)} tools from Xilume\b', r'\b\d+ tools from Xilume\b'), (rf'\b{len(BRIEFS)} open briefs\b', r'\b\d+ open briefs\b'))),
                            (ROOT / 'zh-cn/index.html', ((rf'熙联迈的 ?{len(TOOLS)} 把工具', r'熙联迈的 ?\d+ 把工具'), (rf'{len(BRIEFS)} 项公开征集', r'\d+ 项公开征集')))):
            text = ' '.join(Page(path).text)
            for right, any_number in words:
                for found in re.findall(any_number, text):
                    with self.subTest(page=name(path), found=found):
                        self.assertRegex(found, right)

    def test_every_arm_has_a_source(self):
        """The arm list: every row has a source, a choice in the check is one the check offers, and nothing is guessed."""
        choices = {'flange_key': {'31.5', '40', '50', '50-7', '63', '80', 'other'}, 'supply_key': {'24', 'other', 'none'}, 'bus_key': {'can', 'rs485', 'other', 'none'}}
        text = lambda v: v is None or (isinstance(v, str) and v) or (isinstance(v, dict) and set(v) == {'en', 'zh'} and all(v.values()))
        listed = json.loads((ROOT / 'scripts/toolplace/arms.json').read_text(encoding='utf-8'))
        if ARMS:
            self.assertRegex(listed['checked'], r'^20\d\d-(0[1-9]|1[0-2])$')
        for arm in ARMS:
            with self.subTest(arm=arm.get('id')):
                self.assertRegex(arm['id'], r'^[a-z0-9-]+$')
                self.assertRegex(arm['source'], r'^https://')
                self.assertGreater(arm['payload_kg'], 0)
                self.assertGreater(arm['reach_mm'], 0)
                for key in ('flange', 'supply', 'bus'):
                    self.assertTrue(text(arm[key]), key)
                    self.assertIn(arm[f'{key}_key'], choices[f'{key}_key'] | {None})
                    if arm[key] is None:          # what the maker does not state is never chosen for the visitor
                        self.assertIsNone(arm[f'{key}_key'])
                self.assertTrue(arm['supply_a'] is None or 0 < arm['supply_a'] <= 10)
                for key, about in (('note', 'payload_kg'), ('supply_note', 'supply')):          # optional: a few words, set in small type and in brackets
                    if key in arm:
                        self.assertTrue(arm[key] and text(arm[key]) and arm[about], key)
                        for words in arm[key].values() if isinstance(arm[key], dict) else [arm[key]]:
                            self.assertLessEqual(len(words), 70, words)
                            self.assertNotRegex(words, r'[.。()（）]$|^[(（]', 'the page sets the brackets and the full stop')
        self.assertEqual(len({a['id'] for a in ARMS}), len(ARMS))
        self.assertEqual(ARMS, sorted(ARMS, key=lambda a: (a['maker'].lower(), a['payload_kg'])), 'sorted by maker, then payload')

    def test_arm_table_and_files_are_the_arm_list(self):
        """The table on both pages, arms.csv and arms.json hold the same arms and numbers as scripts/toolplace/arms.json."""
        folder = ROOT / 'toolplace/arms'
        for prefix in ('', 'zh-cn/'):
            html = (ROOT / f'{prefix}toolplace/arms/index.html').read_text(encoding='utf-8')
            with self.subTest(page=f'/{prefix}toolplace/arms/'):
                self.assertEqual(re.findall(r'<tr role="row" id="([a-z0-9-]+)" data-name', html), [a['id'] for a in ARMS])
                self.assertEqual([float(v) for v in re.findall(r'<tr role="row" id="[a-z0-9-]+" data-name="[^"]*" data-kg="([\d.]+)"', html)], [a['payload_kg'] for a in ARMS])
                self.assertEqual('id="arms"' in html, bool(ARMS), 'no table band while the list is empty')
                for arm in ARMS:
                    self.assertIn(f'href="{arm["source"].replace("&", "&amp;")}" rel="noopener"', html)
        if not ARMS:
            self.assertFalse((folder / 'arms.csv').exists() or (folder / 'arms.json').exists())
            return
        raw = (folder / 'arms.csv').read_bytes()
        self.assertTrue(raw.startswith(b'\xef\xbb\xbf'), 'a spreadsheet program needs the UTF-8 mark')
        lines = raw[3:].decode('utf-8').replace('\r\n', '\n').strip().split('\n')
        self.assertEqual(len(lines), len(ARMS) + 1)
        self.assertEqual([line.split(',')[0] for line in lines[1:]], [a['id'] for a in ARMS])
        public = json.loads((folder / 'arms.json').read_text(encoding='utf-8'))
        self.assertEqual(public['format'], 'toolplace-arms/1')
        self.assertEqual(public['arms'], ARMS)

    def test_a_note_to_the_current_shows_everywhere(self):
        """supply_note says what the maker adds to the current. A made-up note in a copy: the table, both files, the arm check and the request show it."""
        note, seen = {'en': 'two pins; 1 A with one', 'zh': '用两根针脚；只用一根时 1 A'}, {}

        def change(copy):
            path = copy / 'scripts/toolplace/arms.json'
            listed = json.loads(path.read_text(encoding='utf-8'))
            seen['arm'] = next(a for a in listed['arms'] if a['supply_key'] == '24' and a['supply_a'] and 'supply_note' not in a)
            seen['arm']['supply_note'] = note
            path.write_text(json.dumps(listed, ensure_ascii=False), encoding='utf-8')

        with tempfile.TemporaryDirectory() as folder:
            copy = made_in(folder, change)
            arm = seen['arm']
            for lang, prefix in (('en', ''), ('zh', 'zh-cn/')):
                html = (copy / f'{prefix}toolplace/arms/index.html').read_text(encoding='utf-8')
                cell = re.search(rf'<tr role="row" id="{arm["id"]}".*?data-col="supply"[^>]*><div>(.*?)</div>', html, re.S).group(1).replace('&nbsp;', ' ')
                self.assertTrue(cell.endswith(f' A<small>{note[lang]}</small>'), cell)
            with open(copy / 'toolplace/arms/arms.csv', encoding='utf-8-sig', newline='') as table:
                self.assertEqual({row['id']: row['supply_note'] for row in csv.DictReader(table)}[arm['id']], note['en'])
            public = json.loads((copy / 'toolplace/arms/arms.json').read_text(encoding='utf-8'))
            self.assertEqual({a['id']: a.get('supply_note') for a in public['arms']}[arm['id']], note)
            self.assertIn('supply_note', public['about'])
        said = in_node('const arm = { name: given.model, id: given.id, supply: "24", amps: given.supply_a };'
                       'for (const lang of ["en", "zh"]) { const pub = XLArmRows.published(given, lang), of = (a) => XLArmRows.states(a, lang === "zh", pub).find((s) => s.row === "supply").text;'
                       ' out[lang] = { published: pub.supply, answer: of(arm), other: of({ ...arm, amps: 0.4 }) }; } out.report = XLArmRows.report(arm, XLArmRows.published(given, "en"));', seen['arm'])
        if said is None:
            self.skipTest('Node.js is not on the path')
        amps = f'{seen["arm"]["supply_a"]:g} A'
        self.assertTrue(said['en']['published'].endswith(f', {amps} ({note["en"]})'), said['en']['published'])
        self.assertTrue(said['zh']['published'].endswith(f'，{amps}（{note["zh"]}）'), said['zh']['published'])
        self.assertTrue(said['en']['answer'].startswith(f'24 V, {amps} at the wrist ({note["en"]}). '), said['en']['answer'])
        self.assertTrue(said['zh']['answer'].startswith(f'法兰处 24 V，{amps}（{note["zh"]}）。'), said['zh']['answer'])
        self.assertIn(note['en'], said['report'])
        for lang in ('en', 'zh'):
            self.assertNotIn(note[lang], said[lang]['other'], 'the note belongs to the current of the maker, not to one the visitor entered')

    def test_arm_pages_claim_nothing_about_a_named_arm(self):
        """The check, the request form and its sent page never say that something fits, works with or is compatible."""
        never = [r'\bfit\b', r'\bfits\b', r'\bworks? with\b', r'\bcompatib', '适配', '兼容', '能装']
        for prefix in ('', 'zh-cn/'):
            for path in ('arms', 'request', 'request/sent'):
                page = Page(ROOT / f'{prefix}toolplace/{path}/index.html')
                main = '\n'.join(page.text)
                main = main.replace('适配器', '')          # the adapters of the debug tools, in the footer
                for script in ('arm.js', 'arms.js', 'request.js'):
                    main += '\n' + (ROOT / 'toolplace' / script).read_text(encoding='utf-8')
                for rule in never:
                    with self.subTest(page=name(page.path), rule=rule):
                        hit = re.search(rule, main, re.I)
                        self.assertIsNone(hit, main[max(0, hit.start() - 60):hit.end() + 60] if hit else '')

    def test_a_row_without_a_choice_says_what_the_maker_publishes(self):
        """Under the name of an arm, a row that the table leaves open never shows what Basalt needs: that would read as data of the arm.
        ABB publishes two free signal pairs for the GoFa, KUKA no supply for the LBR iisy 6. Runs toolplace/arm.js in Node.js."""
        text = lambda v, lang: '' if v is None else v if isinstance(v, str) else v[lang]
        said = in_node('for (const a of given) { const arm = {}, en = XLArmRows.published(a, "en"), zh = XLArmRows.published(a, "zh");'
                       ' for (const row of ["flange", "supply", "bus"]) if (a[row + "_key"]) arm[row] = a[row + "_key"];'
                       ' out[a.id] = { en: XLArmRows.states(arm, false, en), zh: XLArmRows.states(arm, true, zh), needs: XLArmRows.needs(arm, false), report: XLArmRows.report(arm, en) }; }', ARMS)
        if said is None:
            self.skipTest('Node.js is not on the path')
        needs = ('CAN or RS', '24 V DC', 'CAN 或', '24 V 直流', 'Ø70')
        for a in ARMS:
            for lang in ('en', 'zh'):
                rows = {s['row']: s for s in said[a['id']][lang]}
                for key in ('flange', 'supply', 'bus'):
                    with self.subTest(arm=a['id'], lang=lang, row=key):
                        self.assertEqual(rows[key]['state'] == 'open', a[f'{key}_key'] is None)
                        if a[f'{key}_key'] is None:
                            self.assertIn(text(a[key], lang) or ('Not stated by the maker' if lang == 'en' else '厂家未给出'), rows[key]['text'])
                            self.assertFalse(any(x in rows[key]['text'] for x in needs), rows[key]['text'])
        gofa, kuka = said['abb-gofa-crb-15000-5-0-95'], said['kuka-lbr-iisy-6-r1300']
        self.assertEqual({s['row']: s['text'] for s in gofa['en']}['bus'], 'As published: Two free signal pairs. Choose it under “Bus at the wrist”.')
        self.assertEqual({s['row']: s['text'] for s in kuka['en']}['supply'], 'Not stated by the maker. Choose it under “24 V at the wrist”.')
        self.assertEqual({s['row']: s['text'] for s in kuka['zh']}['supply'], '厂家未给出，请在“法兰处有 24 V 吗”一项里选择')
        self.assertIn('Bus: not chosen. As published: Two free signal pairs.', gofa['report'])
        self.assertNotIn('Bus cable', ' '.join(gofa['needs']), 'no part is named for a row that has no choice yet')

    def test_arms_are_found_by_either_name(self):
        """People in China look for an arm by the Chinese name of its maker; short names such as FR3 are known as well."""
        zh = (ROOT / 'zh-cn/toolplace/arms/index.html').read_text(encoding='utf-8')
        en = (ROOT / 'toolplace/arms/index.html').read_text(encoding='utf-8')
        for arm in ARMS:
            for word in filter(None, (arm.get('maker_zh'), arm.get('also'))):
                with self.subTest(arm=arm['id'], word=word):
                    for html in (en, zh):
                        self.assertRegex(html, rf'id="{arm["id"]}"[^>]* data-words="[^"]*{re.escape(word.lower())}')
            if arm.get('maker_zh'):
                self.assertIn(f'<span>{arm["maker"]} {arm["maker_zh"]}</span>', zh)
        if ARMS:
            self.assertEqual({a['maker']: a.get('maker_zh') for a in ARMS}.get('Universal Robots'), '优傲')


class Forms(unittest.TestCase):
    def test_forms_keep_the_contact_rules(self):
        found = 0
        for page in pages([p for p in PLACE if p.parent.name in ('publish', 'request')] + [ROOT / 'integration/index.html', ROOT / 'zh-cn/integration/index.html']):
            posts = [f for f in page.forms if (f.get('method') or '').lower() == 'post']
            zh = 'zh-cn' in page.path.parts
            with self.subTest(page=name(page.path)):
                self.assertEqual(len(posts), 1)
                self.assertEqual(posts[0]['action'], 'https://formsubmit.co/contact@xilume.co')
                fields = {a.get('name'): a for _, a in page.fields if a.get('name')}
                self.assertEqual(fields['_captcha']['value'], 'true')
                self.assertEqual(fields['language']['value'], 'zh-CN' if zh else 'en')
                self.assertIn('automated confirmation' if not zh else '系统自动确认', fields['_autoresponse']['value'])
                self.assertIn('_honey', fields)
                self.assertIn('required', fields['email'])
                self.assertEqual(fields['email']['type'], 'email')
                if '_next' in fields:
                    goal = fields['_next']['value']
                    self.assertTrue(goal.startswith(SITE + ('/zh-cn/' if zh else '/')))
                    self.assertTrue((ROOT / goal.removeprefix(SITE + '/') / 'index.html').is_file(), goal)
                found += 1
        self.assertEqual(found, 6)

    def test_integration_page_carries_the_shared_parts_as_they_are(self):
        """The integration page is written by hand. Its arm rows are those of the arm check, and its drawing is that of the Basalt page."""
        plain = lambda html: html.replace('\r\n', '\n').replace('&nbsp;', ' ')
        drawing = lambda html: re.search(r'<ol class="connline">.*?</ol>', html, re.S).group(0)
        for prefix in ('', 'zh-cn/'):
            html = (ROOT / f'{prefix}integration/index.html').read_text(encoding='utf-8')
            basalt = (ROOT / f'{prefix}products/basalt/index.html').read_text(encoding='utf-8')
            with self.subTest(page=f'/{prefix}integration/'):
                self.assertIn(arm_rows(Lang(bool(prefix)), True), html, 'paste what arm_rows(t, True) in scripts/toolplace/forms.py prints')
                self.assertEqual(plain(drawing(html)), plain(drawing(basalt)), f'copy the list "connline" from {prefix}products/basalt/index.html')

    def test_no_script_sends_anything(self):
        for script in sorted([*(ROOT / 'toolplace').glob('*.js'), *(ROOT / 'toolplace').glob('*.mjs'), ROOT / 'integration/integration.js']):
            code = script.read_text(encoding='utf-8')
            with self.subTest(script=script.name):
                self.assertNotRegex(code, r'XMLHttpRequest|sendBeacon|WebSocket|\.submit\(\)|formsubmit')
                for target in re.findall(r'fetch\(([^)]*)', code):
                    self.assertNotIn('http', target)

    def test_sent_pages_stay_out_of_search(self):
        listed = (ROOT / 'sitemap.xml').read_text(encoding='utf-8')
        for path in PLACE + BY_HAND:
            html = path.read_text(encoding='utf-8')
            address = SITE + name(path)
            with self.subTest(page=name(path)):
                if path.parent.name == 'sent':
                    self.assertIn('noindex', html)
                    self.assertNotIn(f'<loc>{address}</loc>', listed)
                elif 'noindex' not in html:
                    self.assertIn(f'<loc>{address}</loc>', listed)


class Words(unittest.TestCase):
    # said nowhere on the pages that present Basalt, ToolIF and ToolPlace
    NEVER = [r'\bdrafts?\b', r'\bbeta\b', r'\bdemos?\b', r'\bpreliminary\b', r'\bplaceholder\b', r'\bin development\b', r'\bmay change\b',
             r'\bfits?\s+(?:your|any|every|most|all)\b', r'\bcompatible with\b', r'\bworks with (?:any|every|all|your)\b', r'\bseamless', r'\bempower', r'\brevolution', r'\bone-stop\b', r'\bunlock', r'!(?:\s|$)',
             '草案', '演示', '开发中', '可能调整', '兼容', '适配(?!器)', '赋能', '一站式', '无缝', '颠覆', '助力', '！']
    FREE = [r'\bfree\b', '免费']

    def test_honest_words(self):
        for page in pages(PLACE + STORY):
            text = '\n'.join(page.text)
            for rule in self.NEVER:
                with self.subTest(page=name(page.path), rule=rule):
                    hit = re.search(rule, text, re.I)
                    self.assertIsNone(hit, text[max(0, hit.start() - 60):hit.end() + 60] if hit else '')

    def test_titles_and_buttons_do_not_say_free(self):
        for page in pages(PLACE + STORY):
            for line in page.short:
                for rule in self.FREE:
                    with self.subTest(page=name(page.path), line=line):
                        self.assertNotRegex(line.lower(), rule)

    def test_chinese_copy_has_no_final_stop_in_titles(self):
        for page in pages([p for p in PLACE + STORY if 'zh-cn' in p.parts]):
            for line in page.short:
                with self.subTest(page=name(page.path), line=line):
                    self.assertFalse(line.endswith('。'))


class Decisions(unittest.TestCase):
    """Decisions of 2026-12-22 that are easy to undo by accident. docs/WEBSITE_CONTEXT.md gives the reasons."""

    def absent(self, paths, rules):
        for page in pages(paths):
            text = ' '.join(' '.join(page.text).split())
            for rule, why in rules:
                with self.subTest(page=name(page.path), rule=rule):
                    hit = re.search(rule, text, re.I)
                    self.assertIsNone(hit, why + ': ' + text[max(0, hit.start() - 50):hit.end() + 50] if hit else '')

    def test_nothing_is_counted_as_zero(self):
        self.absent(PLACE + STORY, [(r'\b0\s+(?:other\s+)?designs?\b', 'an empty shelf is not advertised'), (r'(?<![\d.])0\s*个(?:其他)?(?:设计|作品)', 'an empty shelf is not advertised')])

    def test_renders_are_not_called_photos(self):
        self.absent([p for p in STORY if p.parent.name in ('basalt', 'zh-cn') or p.parent == ROOT], [(r'\bphotos?\b', 'the pictures of Basalt are renders'), ('照片', 'the pictures of Basalt are renders')])

    def test_a_force_is_not_shown_as_a_mass(self):
        self.absent(PLACE + STORY, [(r'\blike \d+(?:\.\d+)? kg\b', 'pressing down unloads the wrist'), (r'相当于\s*\d+(?:\.\d+)?\s*kg', 'pressing down unloads the wrist')])

    def test_the_arm_check_promises_no_part(self):
        """The arm check and the request form have two state words, Same and We check. They never offer the side port of Basalt or a part nobody has confirmed."""
        rules = [(r'side port', 'nobody has confirmed supply through the side port'), ('侧面接口', 'nobody has confirmed supply through the side port'), (r'needs a part', 'two state words only'), ('需要一个零件', 'two state words only'),
                 (r'see the drawing', 'the drawing is no answer'), (r'left for Basalt', 'the mass of Basalt is not published'), ('留给 Basalt', 'the mass of Basalt is not published')]
        self.absent([ROOT / zh / 'toolplace' / path / 'index.html' for zh in ('', 'zh-cn') for path in ('arms', 'request', 'request/sent')], rules)
        for script in ('arm.js', 'arms.js', 'request.js'):
            code = (ROOT / 'toolplace' / script).read_text(encoding='utf-8')
            for rule, why in rules:
                with self.subTest(script=script, rule=rule):
                    self.assertNotRegex(code, re.compile(rule, re.I), why)

    def test_the_request_form_assumes_nothing(self):
        """Nothing is chosen for the visitor, Basalt can be picked like a tool, and a tool that is not made yet says so."""
        for zh, soon, send, sent in (('', 'Coming next', 'Send request', 'Request sent'), ('zh-cn/', '即将推出', '发送需求', '需求已发送')):
            page = Page(ROOT / f'{zh}toolplace/request/index.html')
            with self.subTest(page=name(page.path)):
                self.assertEqual([a.get('name') for _, a in page.fields if 'checked' in a or 'selected' in a], [])
                self.assertEqual([a['name'] for _, a in page.fields if 'data-pick' in a][:2], ['basalt', 'tool_' + min(TOOLS, key=lambda x: x['len'])['slug'].replace('-', '_')])
                self.assertIn('basalt_qty', [a.get('name') for _, a in page.fields])
                self.assertEqual(page.html.count(f'<small>{soon}</small>'), len(TOOLS))
                self.assertIn(send, page.short)
                self.assertIn(sent, Page(ROOT / f'{zh}toolplace/request/sent/index.html').short)

    def test_the_name_of_a_model_file_stays_with_the_visitor(self):
        """The Publish page says so. Only the stage may show the name; nothing that goes into the form may know it."""
        form = (ROOT / 'toolplace' / 'publish.js').read_text(encoding='utf-8')
        self.assertNotIn('shape.name', form)

    def test_a_file_dropped_elsewhere_comes_along(self):
        self.assertIn('XLCarry.take()', (ROOT / 'toolplace' / 'drop.mjs').read_text(encoding='utf-8'))
        for zh in ('', 'zh-cn/'):
            for path in ('index.html', 'toolplace/index.html', 'toolplace/publish/index.html'):
                with self.subTest(page=zh + path):
                    html = (ROOT / (zh + path)).read_text(encoding='utf-8')
                    self.assertIn('/toolplace/carry.js', html)
                    if 'publish' not in path:
                        self.assertIn(f'data-carry="/{zh}toolplace/publish/"', html)

    def test_every_form_has_a_way_out(self):
        """The verification step needs a service that some networks do not reach: each form lets the visitor copy the answers for an email."""
        found = 0
        for page in pages(PLACE + STORY):
            for form in re.findall(r'<form\b[^>]*formsubmit\.co.*?</form>', page.html, re.S):
                found += 1
                with self.subTest(page=name(page.path)):
                    self.assertIn('data-copy-form', form)
                    self.assertIn('href="mailto:contact@xilume.co"', form)
                    self.assertIn('https://formsubmit.co/privacy.pdf', form)
        self.assertEqual(found, 8)


class Twins(unittest.TestCase):
    def test_both_languages_have_the_same_parts_and_links(self):
        for english in [p for p in PLACE + BY_HAND if 'zh-cn' not in p.parts]:
            chinese = ROOT / 'zh-cn' / english.relative_to(ROOT)
            with self.subTest(page=name(english)):
                self.assertTrue(chinese.is_file())
                a, b = Page(english), Page(chinese)
                self.assertEqual(sorted(a.ids), sorted(b.ids))
                self.assertEqual(len(a.ids), len(set(a.ids)), 'an id is used twice')
                strip = lambda links: sorted({unescape(x).replace('/zh-cn/', '/') for x in links if x.startswith(('/', '#')) and not x.startswith('/toolif/describe/')})
                self.assertEqual(strip(a.links), strip(b.links))


class Makers(unittest.TestCase):
    """Designs by other makers, built in a copy of the site: the three examples, one by a stranger who writes HTML, and one that was taken down."""
    LISTED = ('example-hook', 'example-scraper', 'example-stripper', 'odd-one')

    @classmethod
    def setUpClass(cls):
        def add(copy):
            folder = copy / 'scripts' / 'toolplace' / 'designs'
            shutil.copytree(copy / 'scripts' / 'toolplace' / 'fixtures', folder)
            odd = folder / 'odd-one'
            shutil.copytree(folder / 'example-stripper', odd)
            card = json.loads((odd / 'page.json').read_text(encoding='utf-8'))
            card.update(slug='odd-one', name={'en': 'Odd <b>one</b> & "two"', 'zh': '怪<i>东西</i>'}, maker={'name': '<script>alert(1)</script>', 'url': 'https://example.com/a&b'})
            (odd / 'page.json').write_text(json.dumps(card, ensure_ascii=False), encoding='utf-8')
            data = json.loads((odd / 'tool.json').read_text(encoding='utf-8'))
            data['description']['card']['does'] = 'Closes </script><script>alert("x")</script> & more.'
            data['hazards'] = {'en': '<img src=x onerror=alert(1)>'}
            (odd / 'tool.json').write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
            (folder / 'removed.json').write_text(json.dumps([{'slug': 'gone-tool', 'name': {'en': 'Gone tool', 'zh': '旧工具'}, 'date': '2027-02-01'}]), encoding='utf-8')
        cls.folder = tempfile.TemporaryDirectory()
        cls.site = made_in(cls.folder.name, add)

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    def pages(self, slug):
        return [(self.site / start / 'toolplace' / slug / 'index.html').read_text(encoding='utf-8') for start in ('.', 'zh-cn')]

    def test_every_design_has_a_page_and_its_files(self):
        for slug in self.LISTED:
            for html in self.pages(slug):
                with self.subTest(slug=slug):
                    self.assertEqual(html.count('<h1'), 1)
                    self.assertIn('index, follow', html)
                    self.assertIn('rel="nofollow ugc noopener"', html)
                    self.assertIn(f'/toolplace/{slug}/tool.json', html)
                    self.assertNotRegex(html, r'(?i)\bcompatible\b|\bworks with\b|兼容|适配|能装')
            self.assertEqual(json.loads((self.site / 'toolplace' / slug / 'tool.json').read_text(encoding='utf-8'))['id'], slug)
        listed = [item['id'] for item in json.loads((self.site / 'toolplace' / 'catalog.json').read_text(encoding='utf-8'))['tools']]
        self.assertEqual(listed[:len(TOOLS)], [tool['slug'] for tool in TOOLS])
        self.assertEqual(sorted(listed[len(TOOLS):]), sorted(self.LISTED))

    def test_what_a_maker_writes_stays_text(self):
        for html in self.pages('odd-one') + self.pages('request') + self.pages('.'):          # its own page, the request form and the wall
            for bad in ('<script>alert', '<b>one', '<i>东西', '<img src=x'):
                self.assertNotIn(bad, html)
            self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;', html)

    def test_the_wall_and_the_request_form_show_every_design(self):
        for wall, form in zip(self.pages('.'), self.pages('request')):
            for slug in self.LISTED:
                with self.subTest(slug=slug):
                    self.assertEqual(wall.count(f'data-tool="{slug}"'), 1)
                    self.assertEqual(form.count(f'data-pick="{slug}"'), 1)
                self.assertNotIn(f'data-tool="{slug}" data-next', wall)
            self.assertNotIn('gone-tool', wall + form)
            self.assertRegex(wall, r'4 more come from other makers|另有 4 把来自其他设计者')

    def test_a_design_that_was_taken_down_leaves_one_line(self):
        for html in self.pages('gone-tool'):
            self.assertIn('noindex', html)
            self.assertNotIn('Gone tool', html)
            self.assertNotIn('旧工具', html)
        self.assertNotIn('gone-tool', (self.site / 'toolplace' / 'catalog.json').read_text(encoding='utf-8'))

    def test_without_the_designs_nothing_of_them_is_left(self):
        with tempfile.TemporaryDirectory() as folder:
            copy = Path(folder) / 'site'
            shutil.copytree(self.site, copy)
            shutil.rmtree(copy / 'scripts' / 'toolplace' / 'designs')
            run = subprocess.run([sys.executable, str(copy / 'scripts' / 'build-toolplace.py')], capture_output=True, text=True, encoding='utf-8')
            self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
            for start in ('.', 'zh-cn'):
                left = {p.name for p in (copy / start / 'toolplace').iterdir() if p.is_dir()}
                self.assertFalse(left & set(self.LISTED), left)
                self.assertTrue({tool['slug'] for tool in TOOLS} <= left)


if __name__ == '__main__':
    unittest.main(verbosity=1)
