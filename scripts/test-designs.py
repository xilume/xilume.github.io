#!/usr/bin/env python3
"""Checks of the designs from other makers: the loader, the command and the three examples in scripts/toolplace/fixtures/.

    python scripts/test-designs.py

Standard library only. The picture check at the end runs when Node.js is on this computer and is skipped when it is not."""
from html import escape
from pathlib import Path
import json
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from toolplace import designs as D          # noqa: E402

FIXTURES = ROOT / 'scripts/toolplace/fixtures'
FULL, NUMBERS, LEAST = 'example-stripper', 'example-scraper', 'example-hook'
NEVER = [r'\bfits?\b', r'\bworks? with\b', r'\bcompatib', r'\bcertif', '适配', '兼容', '能装', '认证']
FRAME = {'origin': 'centre of the mount face', 'z': 'out of the mount face, away from the arm', 'handedness': 'right', 'units': 'm, kg, s, N'}


def sent(**more):
    """A tool.json as the Publish page saves it, with the least a listing needs."""
    data = {'format': 'toolplace-listing/1', 'name': {'en': 'test hook'}, 'maker': 'Example Maker', 'design': 'https://example.com/hook',
            'licence': 'Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', 'mount': 'Xilume Basalt', 'frame': FRAME,
            'description': {'protocol': 'ToolIF 1.0', 'card': {'what': 'test hook', 'does': 'Lifts a bag by its handle.'}}}
    for key, value in more.items():
        if key in ('name', 'maker', 'design', 'licence', 'hazards', 'format', 'shape', 'note'):
            data[key] = value
        else:
            data['description'][key] = value
    return {k: v for k, v in data.items() if v is not None}


def cloud(scale=1.0, lo=(-0.02, -0.01, 0.0), hi=(0.02, 0.01, 0.1), ascii_=False):
    """A shape file: the six faces of a box, 600 points."""
    points = []
    for axis in range(3):
        u, v = [a for a in range(3) if a != axis]
        for side, at in ((-1, lo[axis]), (1, hi[axis])):
            for i in range(10):
                for j in range(10):
                    p, n = [0.0] * 3, [0.0] * 3
                    p[axis], n[axis] = at, side
                    p[u], p[v] = lo[u] + (i + 0.5) / 10 * (hi[u] - lo[u]), lo[v] + (j + 0.5) / 10 * (hi[v] - lo[v])
                    points.append(([c * scale for c in p], n, 1 if axis == 2 and side == 1 else 0))
    head = f'ply\nformat {"ascii" if ascii_ else "binary_little_endian"} 1.0\nelement vertex {len(points)}\n' + ''.join(f'property float {k}\n' for k in ('x', 'y', 'z', 'nx', 'ny', 'nz')) + 'property uchar working_part\nend_header\n'
    if ascii_:
        return (head + ''.join(' '.join(f'{c:g}' for c in (*p, *n, f)) + '\n' for p, n, f in points)).encode()
    return head.encode() + b''.join(struct.pack('<6fB', *p, *n, f) for p, n, f in points)


class Command(unittest.TestCase):
    """python scripts/add-design.py, as the person with the maker's email runs it."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.mail, self.listed = Path(self.temp.name) / 'mail', Path(self.temp.name) / 'designs'
        self.mail.mkdir()

    def tearDown(self):
        self.temp.cleanup()

    def write(self, data, name='tool.json'):
        path = self.mail / name
        path.write_bytes(data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False, indent=2).encode('utf-8'))
        return str(path)

    def run_it(self, *args):
        run = subprocess.run([sys.executable, str(ROOT / 'scripts/add-design.py'), *args, '--folder', str(self.listed), '--no-pictures'],
                             capture_output=True, text=True, encoding='utf-8')
        return run.returncode, run.stdout + run.stderr

    def refused(self, words, *args):
        code, out = self.run_it(*args)
        self.assertEqual(code, 1, out)
        lines = out.strip().splitlines()
        self.assertEqual(len(lines), 2, out)          # one clear sentence, and that nothing was written
        self.assertTrue(lines[0].startswith('Not listed. '), out)
        self.assertEqual(lines[1], 'Nothing was written.')
        self.assertRegex(lines[0], words)
        self.assertNotIn('Traceback', out)
        self.assertFalse(self.listed.exists() and any(self.listed.iterdir()), 'a refused design left files behind')

    def test_adds_a_design_and_says_what_is_left(self):
        raw = self.write(sent(mass_kg=0.2, bounds_m=[[-0.02, -0.01, 0], [0.02, 0.01, 0.1]], note='a field of a later form'))
        shape = self.write(cloud(), 'shape.ply')
        code, out = self.run_it(raw, shape, '--date', '2027-02-03')
        self.assertEqual(code, 0, out)
        folder = self.listed / 'test-hook'
        self.assertEqual((folder / 'tool.json').read_bytes(), Path(raw).read_bytes(), 'the maker\'s file is kept as sent')
        self.assertEqual((folder / 'shape.ply').read_bytes(), Path(shape).read_bytes())
        page = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
        self.assertEqual([page[k] for k in ('slug', 'design', 'build', 'listed', 'changed', 'revision')], ['test-hook', 'https://example.com/hook', 'ask', '2027-02-03', '2027-02-03', 1])
        self.assertEqual(page['licence']['key'], 'sell')
        self.assertEqual(page['name'], {'en': 'Test hook', 'zh': ''})
        for line in ('0.2 kg', '40 × 20 × 100 mm', '600 points', 'name.zh', 'does.zh', 'node scripts/render/designs.cjs', 'python scripts/build-toolplace.py'):          # noqa: E501
            self.assertIn(line, out)
        self.assertLess(max(len(line) for line in out.splitlines()), 260)
        # the folder is not complete yet, and the loader says so in the same words
        _, problems = D.load(self.listed)
        self.assertTrue(any('name.zh' in p for p in problems) and any('pictures are not drawn' in p for p in problems), problems)

    def test_refuses_with_one_sentence(self):
        ok = sent()
        cases = [
            ('link', sent(design=None), []),
            ('https', sent(design='http://example.com/hook'), []),
            ('https', sent(design='javascript:alert(1)'), []),
            ('--link must', ok, ['--link', 'ftp://example.com/x']),
            ('licence', sent(licence=None), []),
            ('licence', sent(licence='Not decided'), []),
            ('512', sent(card={'what': 'hook', 'does': 'x' * 520}), []),
            ('above 2 m.*millimetres', sent(bounds_m=[[-20, -10, 0], [20, 10, 100]]), []),
            ('under 5 mm', sent(bounds_m=[[-0.002, -0.001, 0], [0.002, 0.001, 0.004]]), []),
            ('behind its mount face', sent(bounds_m=[[-0.02, -0.01, -0.1], [0.02, 0.01, 0]]), []),
            ('above 50 kg.*grams', sent(mass_kg=420), []),
            ('more than zero', sent(mass_kg=-0.4), []),
            ('tool or an open brief', ok, ['--slug', 'glue-gun']),
            ('tool or an open brief', ok, ['--slug', 'gripper']),
            ('page of ToolPlace', ok, ['--slug', 'publish']),
            ('page of ToolPlace', ok, ['--slug', 'arms']),
            ('cannot be an address', ok, ['--slug', '../../toolplace/x']),
            ('cannot be an address', ok, ['--slug', 'Cable Stripper']),
            ('not listed', ok, ['--slug', 'nothing-here', '--update']),
            ('ToolPlace listing', sent(format='toolplace-listing/9'), []),
            ('ToolPlace listing', ['a', 'list'], []),
        ]
        for words, data, more in cases:
            with self.subTest(words=words, more=more):
                self.refused(words, self.write(data), *more)
        self.refused('No listing was found', self.write(b'{"format": '))
        self.refused('cannot be opened', str(self.mail / 'no-such-file.json'))

    def test_refuses_a_shape_that_is_not_the_tool(self):
        raw = self.write(sent(bounds_m=[[-0.02, -0.01, 0], [0.02, 0.01, 0.1]]))
        self.refused('millimetres', raw, self.write(cloud(1000), 'mm.ply'))
        self.refused('inches or another unit', raw, self.write(cloud(39.37), 'inch.ply'))
        self.refused('more than 5 %', raw, self.write(cloud(1.08), 'wider.ply'))
        self.refused('not a PLY file', raw, self.write(b'solid cube\nfacet normal 0 0 1\n', 'stl.ply'))
        self.refused('ends before', raw, self.write(cloud()[:-900], 'cut.ply'))
        self.refused('no directions', raw, self.write(b'ply\nformat ascii 1.0\nelement vertex 60\nproperty float x\nproperty float y\nproperty float z\nend_header\n' + b'0 0 0\n' * 60, 'bare.ply'))
        self.refused('between 50 and 400,000', raw, self.write(cloud().replace(b'vertex 600', b'vertex 6'), 'few.ply'))
        # within 5 %: taken; a text shape file reads like a binary one
        code, out = self.run_it(raw, self.write(cloud(1.03, ascii_=True), 'near.ply'))
        self.assertEqual(code, 0, out)

    def test_never_writes_over_a_design_and_updates_on_request(self):
        raw = self.write(sent(mass_kg=0.2))
        self.assertEqual(self.run_it(raw, '--date', '2027-02-03')[0], 0)
        folder = self.listed / 'test-hook'
        page = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
        page['name']['zh'], page['does']['zh'] = '测试钩', '钩住提手把袋子提起来'
        (folder / 'page.json').write_text(json.dumps(page, ensure_ascii=False, indent=2), encoding='utf-8')
        before = {p.name: p.read_bytes() for p in folder.iterdir()}
        code, out = self.run_it(raw)
        self.assertEqual(code, 1)
        self.assertRegex(out, 'listed already.*--update')
        self.assertEqual({p.name: p.read_bytes() for p in folder.iterdir()}, before)

        newer = self.write(sent(mass_kg=0.25, name={'en': 'test hook mk2'}), 'tool-2.json')
        code, out = self.run_it(newer, '--slug', 'test-hook', '--update', '--date', '2027-03-01')
        self.assertEqual(code, 0, out)
        after = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
        self.assertEqual([after['revision'], after['listed'], after['changed']], [2, '2027-02-03', '2027-03-01'])
        self.assertEqual([after['name'], after['does']], [page['name'], page['does']], 'texts written by hand stay')
        self.assertEqual((folder / 'tool.json').read_bytes(), Path(newer).read_bytes())
        self.assertIn('now calls the tool', out)
        designs, problems = D.load(self.listed)
        self.assertEqual(problems, [])
        self.assertEqual(D.values(designs[0])['mass'], 0.25)

    def test_reports_what_a_maker_may_not_promise(self):
        raw = self.write(sent(card={'what': 'hook', 'does': 'Fully compatible with every UR arm and CE certified.', 'use': 'Safe for children.'}))
        code, out = self.run_it(raw)
        self.assertEqual(code, 0, out)
        for word in ('"compatible"', '"certified"', '"a mark of conformity"', '"safe"'):
            self.assertIn(word, out)

    def test_takes_the_whole_mail(self):
        self.refused('No listing was found', self.write(b'Hello, I have a tool for you.', 'chat.txt'), '--slug', 'nothing')
        listing = sent(mass_kg=0.2)
        mail = 'From: someone\nSubject: ToolPlace design\n\nname: Example Maker\ntool_json: ' + json.dumps(listing) + '\nshape_points: 2000\n\n-- \n{"not": "this"}\n'
        code, out = self.run_it(self.write(mail.encode(), 'mail.txt'))
        self.assertEqual(code, 0, out)
        self.assertEqual(json.loads((self.listed / 'test-hook/tool.json').read_text(encoding='utf-8')), listing)
        escaped = self.write(('<td>tool_json</td><td>' + json.dumps(listing).replace('"', '&quot;') + '</td>').encode(), 'mail.html')
        self.assertEqual(self.run_it(escaped, '--slug', 'from-html')[0], 0)
        answers = 'New tool for ToolPlace\n\nWhat is the tool: cord winder\nLink to the design: https://example.com/winder\nWhat may others do with it: Share-alike (CERN-OHL-S, CC BY-SA)\nDoes: Winds a cord.\n页面上的署名：Example Maker\n'
        code, out = self.run_it(self.write(answers.encode(), 'answers.txt'))
        self.assertEqual(code, 0, out)
        self.assertIn('copied answers', out)
        page = json.loads((self.listed / 'cord-winder/page.json').read_text(encoding='utf-8'))
        self.assertEqual([page['design'], page['licence']['key'], page['maker']['name'], page['does']['en']], ['https://example.com/winder', 'share', 'Example Maker', 'Winds a cord.'])

    def test_takes_a_design_down_and_keeps_one_line(self):
        self.assertEqual(self.run_it(self.write(sent()), '--date', '2027-02-03')[0], 0)
        code, out = subprocess.run([sys.executable, str(ROOT / 'scripts/add-design.py'), '--remove', 'test-hook', '--folder', str(self.listed), '--date', '2027-04-01'], capture_output=True, text=True, encoding='utf-8').returncode, ''
        self.assertEqual(code, 0)
        self.assertFalse((self.listed / 'test-hook').exists())
        self.assertEqual(D.removed(self.listed), [{'slug': 'test-hook', 'name': {'en': 'Test hook', 'zh': ''}, 'date': '2027-04-01'}])
        self.assertEqual(D.load(self.listed), ([], []))
        code, out = self.run_it(self.write(sent()))          # the old address is not given to another design
        self.assertEqual(code, 1)
        self.assertIn('was taken down', out)
        code, out = self.run_it('--remove', 'test-hook')
        self.assertEqual(code, 1)
        self.assertIn('nothing to take down', out)

    def test_what_the_email_says_fills_what_the_file_lacks(self):
        raw = self.write(sent(design=None, licence=None, maker=None))
        code, out = self.run_it(raw, '--link', 'https://example.com/files', '--licence', 'own', '--licence-name', 'CERN-OHL-W-2.0', '--maker', 'Example Maker', '--build', 'maker')
        self.assertEqual(code, 0, out)
        page = json.loads((self.listed / 'test-hook/page.json').read_text(encoding='utf-8'))
        self.assertEqual([page['design'], page['licence']['key'], page['licence']['name'], page['maker']['name'], page['build']],
                         ['https://example.com/files', 'own', 'CERN-OHL-W-2.0', 'Example Maker', 'maker'])


class Stranger(unittest.TestCase):
    """Everything in tool.json comes from someone Xilume does not know."""

    def test_text_is_stripped_and_capped(self):
        self.assertEqual(D.clean('  a\x00b\x1b[31m\u202ec\u200b\n\td  '), 'ab[31mc d')
        self.assertEqual(len(D.clean('x' * 900, 60)), 60)
        self.assertEqual(D.clean(None), '')
        self.assertEqual(D.clean(['a']), '')
        tool, _ = D.listing(sent(name={'en': 'n' * 500}, maker='m' * 500, hazards={'en': 'h' * 900}))
        self.assertEqual([len(tool['name']), len(tool['maker']), len(tool['hazards'])], [60, 60, 200])

    def test_only_https_addresses_pass(self):
        for good in ('https://example.com', 'https://example.com/a/b?c=d&e=f#g', 'https://sub.example.co.uk:8443/x'):
            self.assertEqual(D.https(good), good)
        for bad in ('http://example.com', 'javascript:alert(1)', 'data:text/html,x', '//example.com', 'https://', 'https://localhost/x', 'https://user:pw@example.com/',
                    'https://example.com/"onmouseover="x', "https://example.com/'x", 'https://example.com/<script>', 'https://exa mple.com', ' ', None, 7,
                    'https://example.com/\\x', 'https://.example.com', 'HTTPS://EXAMPLE.COM/x' + 'y' * 400):
            self.assertEqual(D.https(bad), '', bad)

    def test_tags_and_quotes_stay_text(self):
        nasty = '<script>alert("x")</script><img src=x onerror=y> & \'q\''
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp) / 'designs' / 'nasty-tool'
            shutil.copytree(FIXTURES / LEAST, folder)
            data = sent(name={'en': nasty}, maker=nasty, hazards={'en': nasty}, card={'what': nasty, 'does': nasty},
                        working_part={'name': nasty}, controls=[{'name': nasty, 'type': 'level', 'unit': nasty, 'min': '<b>', 'max': 4}], readings=[{'name': nasty, 'unit': nasty}])
            (folder / 'tool.json').write_text(json.dumps(data), encoding='utf-8')
            page = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
            page.update(slug='nasty-tool', maker={'name': nasty, 'url': 'javascript:alert(1)'})
            (folder / 'page.json').write_text(json.dumps(page), encoding='utf-8')
            found = D.load_design(folder)
            self.assertTrue(any('maker.url' in p for p in found['problems']), 'an address that is not https stops the build')
            page['maker'] = {'name': nasty}
            (folder / 'page.json').write_text(json.dumps(page), encoding='utf-8')
            designs, problems = D.load(folder.parent)
            self.assertEqual(problems, [])
            for zh in (False, True):
                v = D.values(designs[0], zh)
                flat = json.dumps(v, ensure_ascii=False)
                self.assertNotIn('javascript:', flat)
                self.assertNotIn('<', escape(flat))
                self.assertNotIn('"', escape(v['maker']))
                self.assertNotIn('<', D.script_json(v))
                self.assertEqual(json.loads(D.script_json(v)), json.loads(flat))
            self.assertNotIn('</script', D.script_json(D.public_listing(designs[0])))

    def test_wrong_order_sign_and_kind_are_caught(self):
        tool, notes = D.listing(sent(bounds_m=[[0.02, 0.01, 0.1], [-0.02, -0.01, 0]], centre_of_mass_m=[0, 0, 0.5], level=7, max_current_a=30,
                                     working_part={'name': 'tip', 'kind': 'banana', 'at_m': [0, 0, 0.3], 'press_n': [-5, 'x']},
                                     controls=[{'name': 'speed', 'type': 'level', 'min': 100, 'max': 0}, {'type': 'level'}, 'x', {'name': 'heat', 'type': '<b>'}], readings='x'))
        self.assertEqual(tool['bbox'], [[-0.02, -0.01, 0], [0.02, 0.01, 0.1]])
        self.assertNotIn('level', tool)
        self.assertNotIn('amp', tool)
        self.assertEqual(tool['site'], {'name': 'tip', 'at': [0, 0, 0.3]})
        self.assertEqual(tool['act'], [{'name': 'speed', 'kind': 'level', 'min': 0, 'max': 100}, {'name': 'heat', 'kind': 'switch', 'labels': ['off', 'on']}])
        self.assertEqual(tool['obs'], [])
        said = ' '.join(notes)
        for words in ('wrong way round', 'centre of mass lies outside', 'level is not 0, 1 or 2', '30 A', 'working part lies outside', 'press force'):
            self.assertIn(words, said)
        for value in (float('nan'), float('inf'), True, 'abc', [1], None):
            self.assertIsNone(D.number(value))
        self.assertEqual(D.number(' 0.4 '), 0.4)

    def test_words_xilume_does_not_publish_are_found(self):
        found = {word for _, word, _ in D.claims([('a', 'Fits the UR5e and works with any cobot.'), ('b', '兼容所有机械臂，已通过安全认证'), ('c', 'ISO 9409 flange, TUV tested')])}
        self.assertEqual(found, {'fits', 'works with', '兼容', '认证', '安全', 'a standard', 'a mark of conformity', 'tested'})
        self.assertEqual(D.claims([('a', 'Strips the insulation from a cable. Set speed to 60.'), ('b', 'A safety note? No: a profit. Outfit.')]), [('b', 'safe', 'A safety note? No: a profit. Outfit.')])

    def test_a_listing_claim_in_page_json_stops_the_build(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp) / 'designs' / LEAST
            shutil.copytree(FIXTURES / LEAST, folder)
            page = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
            page['does'] = {'en': 'Fits every arm.', 'zh': '适配所有机械臂'}
            (folder / 'page.json').write_text(json.dumps(page, ensure_ascii=False), encoding='utf-8')
            designs, problems = D.load(folder.parent)
            self.assertEqual(designs, [])
            self.assertEqual(len(problems), 2, problems)

    def test_names_that_are_taken(self):
        for slug in ('clothes-iron', 'driver', 'gripper', 'publish', 'request', 'arms', 'manual', 'policy', 'briefs', 'catalog', 'a', 'UPPER', 'a--b', '-a', 'a.b', 'a/b', 'x' * 41):
            self.assertTrue(D.taken(slug, FIXTURES), slug)
        self.assertEqual(D.taken('cable-stripper', FIXTURES), '')
        self.assertIn('listed already', D.taken(FULL, FIXTURES))
        self.assertEqual(D.slug_of('Câble  Stripper (v2)!'), 'cable-stripper-v2')
        self.assertEqual(D.slug_of('剥线钳'), '')


class Examples(unittest.TestCase):
    """The three made-up designs: everything, numbers without a shape, the least."""

    @classmethod
    def setUpClass(cls):
        cls.designs, cls.problems = D.load(FIXTURES)
        cls.by = {d['slug']: d for d in cls.designs}

    def test_all_three_load(self):
        self.assertEqual(self.problems, [])
        self.assertEqual([d['slug'] for d in self.designs], [FULL, NUMBERS, LEAST], 'oldest listing first')
        for d in self.designs:
            self.assertIn(d['maker']['name'], ('Example Maker', ''), 'an example must look like one')
            self.assertRegex(d['design'], r'^https://example\.(com|org|net)/')
            self.assertTrue(d['slug'].startswith('example-'))

    def test_values_hold_what_is_known_and_nothing_else(self):
        full, numbers, least = (D.values(self.by[k]) for k in (FULL, NUMBERS, LEAST))
        self.assertEqual([full['mass'], full['size'], full['press'], full['amp'], full['level']], [0.42, [46, 38, 132], [0, 10], 1.2, 2])
        self.assertEqual(full['facts'], [('0.42 kg', 'Mass'), ('46 × 38 × 132 mm', 'Size of the part, without the tool module'), ('0–10 N', 'Press force')])
        for key in ('len', 'com'):          # no distance from the mount face while the height of the tool module is not given
            self.assertNotIn(key, full)
        self.assertNotIn('at', full['site'])
        self.assertFalse(full['module'])
        self.assertEqual([full['licence_name'], full['host'], full['by']], ['CERN-OHL-P-2.0', 'example.com', 'By Example Maker'])
        self.assertEqual(full['shape']['points'], 3728)
        self.assertGreater(full['shape']['working'], 10)
        self.assertEqual(numbers['size'], [60, 24, 142])
        for key in ('shape', 'art', 'com', 'amp', 'picture', 'maker_url', 'licence_url'):
            self.assertNotIn(key, numbers)
        for key in ('mass', 'size', 'len', 'bbox', 'level', 'site', 'press', 'shape', 'art', 'hazards'):
            self.assertNotIn(key, least)
        self.assertEqual(least['facts'], [])
        self.assertEqual([least['name'], least['does'], least['card_bytes'], least['by'], least['maker']], ['Bag hook', 'Lifts a bag by its handle.', 34, 'Designer not named', ''])
        self.assertEqual(D.values(self.by[LEAST], True)['by'], '设计者未署名')
        self.assertNotIn('maker', D.public_listing(self.by[LEAST]))
        zh = D.values(self.by[FULL], True)
        self.assertEqual([zh['name'], zh['by'], zh['site']['name'], zh['facts'][0], zh['size_label']], ['剥线钳', 'Example Maker 设计', '钳口', ('0.42 kg', '质量'), '不含工具模块的尺寸'])
        self.assertNotIn('hazards', zh, 'the maker wrote them in English only')

    def test_no_value_says_more_than_xilume_knows(self):
        for d in self.designs:
            for zh in (False, True):
                v = D.values(d, zh)
                text = json.dumps({k: v[k] for k in v if k not in ('card', 'words')}, ensure_ascii=False)
                with self.subTest(design=d['slug'], zh=zh):
                    for word in NEVER:
                        self.assertIsNone(re.search(word, text, re.I), word)
                    self.assertFalse(text.count('。'), 'no full stop at the end of Chinese sentences')
                    self.assertIn('没有在机械臂上运行过' if zh else 'has not run this tool on an arm', v['state'][1])
                    self.assertNotRegex(text, r'draft|demo|beta|草案|演示|测试|免费|\bfree\b')

    def test_public_files_are_built_from_cleaned_values(self):
        for d in self.designs:
            sent_file = json.loads((d['folder'] / 'tool.json').read_text(encoding='utf-8'))
            public, entry = D.public_listing(d), D.catalog_entry(d)
            with self.subTest(design=d['slug']):
                self.assertEqual([public['format'], public['id'], public['revision'], public['mount']], ['toolplace-listing/1', d['slug'], 1, 'Xilume Basalt'])
                self.assertEqual(public['description']['card'], sent_file['description']['card'])
                self.assertEqual(public['description'].get('bounds_m'), sent_file['description'].get('bounds_m'))
                self.assertIn('tool module not included', public['frame']['origin'])
                self.assertEqual(public['description'].get('controls'), sent_file['description'].get('controls'))
                self.assertEqual('shape' in public, (d['folder'] / 'shape.ply').is_file())
                self.assertEqual(entry['page'], f'https://xilume.co/toolplace/{d["slug"]}/')
                self.assertIn(entry['licence'], D.LICENCES)
                json.dumps(D.spec(d))

    def test_with_the_height_of_the_module_lengths_count_from_the_mount_face(self):
        D.MODULE_HEIGHT_M = 0.02
        try:
            designs, problems = D.load(FIXTURES)
            v = D.values(next(d for d in designs if d['slug'] == FULL))
        finally:
            D.MODULE_HEIGHT_M = None
        self.assertEqual(problems, [])
        self.assertEqual([v['size'], v['len'], v['com'], v['site']['at'], v['size_label'], v['module']], [[46, 38, 152], 152, [0, 0, 0.065], [0, 0, 0.152], 'Size', True])

    def test_shape_and_numbers_agree(self):
        d = self.by[FULL]
        raw = (d['folder'] / 'shape.ply').read_bytes()
        head, body = raw.split(b'end_header\n', 1)
        count = int(re.search(rb'element vertex (\d+)', head).group(1))
        self.assertEqual(len(body), count * 25, 'the layout of toolplace/mesh.mjs')
        low, high = d['tool']['bbox']
        for axis in range(3):
            self.assertAlmostEqual(d['shape']['low'][axis], low[axis], delta=0.002)
            self.assertAlmostEqual(d['shape']['high'][axis], high[axis], delta=0.002)
        for a, b in zip(D.read_ply(cloud(ascii_=True))['high'], D.read_ply(cloud())['high']):
            self.assertAlmostEqual(a, b, places=6)

    def test_pictures_are_of_this_shape_and_on_the_scale_of_the_tools(self):
        d = self.by[FULL]
        art = d['art']
        self.assertEqual([art['len'], art['side'], art['module_mm']], [152, 44, 19.5], 'the part, 132 mm, under the tool module')
        for name, (w, h) in art['sizes'].items():
            side = art['side_x'] if name == 'line-x' else art['side_y'] if name == 'line-y' else art['side']
            with self.subTest(picture=name):
                self.assertEqual([w, h], [round(side * 2 * 3.2), round((art['len'] + 18) * 3.2)], '3.2 px for a millimetre, 8 mm above the mount face, 10 below the tool')
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp) / 'designs' / FULL
            shutil.copytree(d['folder'], folder)
            raw = bytearray((folder / 'shape.ply').read_bytes())
            raw[-20] ^= 1
            (folder / 'shape.ply').write_bytes(bytes(raw))
            _, problems = D.load(folder.parent)
            self.assertEqual(len(problems), 1)
            self.assertRegex(problems[0], r'another shape\.ply\. Run: node scripts/render/designs\.cjs ')
            (folder / 'picture.webp').write_bytes((folder / 'pictures/day.webp').read_bytes())
            self.assertTrue(any('at least 1200 px' in p for p in D.load(folder.parent)[1]))

    def test_an_example_is_never_on_the_site(self):
        for slug in (FULL, NUMBERS, LEAST):
            for prefix in ('toolplace', 'zh-cn/toolplace', 'images/toolplace', 'scripts/toolplace/designs'):
                self.assertFalse((ROOT / prefix / slug).exists(), f'{prefix}/{slug}')
        for path in ('toolplace/catalog.json', 'toolplace/index.html', 'zh-cn/toolplace/index.html', 'sitemap.xml'):
            if (ROOT / path).is_file():
                self.assertNotIn('Example Maker', (ROOT / path).read_text(encoding='utf-8'), path)


class Listed(unittest.TestCase):
    def test_every_listed_design_is_complete(self):
        """scripts/toolplace/designs/ is not there until the first maker is listed. From then on every folder in it must build."""
        designs, problems = D.load()
        self.assertEqual(problems, [])
        self.assertEqual(bool(designs), D.FOLDER.is_dir() and any(p.is_dir() for p in D.FOLDER.iterdir()))
        for d in designs:
            self.assertNotIn('example', d['slug'])

    def test_the_procedure_names_real_things(self):
        text = (ROOT / 'docs/TOOLPLACE_LISTING.md').read_text(encoding='utf-8')
        for name in re.findall(r'(?:python|node) (scripts/[\w./-]+)', text):
            self.assertTrue((ROOT / name).is_file(), name)
        for words in ('佣金 0%', '没有上架费', '一个工作日', 'contact@xilume.co'):
            self.assertIn(words, text)
        self.assertEqual(len(re.findall(r'^### ', text, re.M)), 6, 'six replies, each in both languages')


class Drawing(unittest.TestCase):
    def test_the_drawing_is_as_large_as_the_shape(self):
        """Draws the example again and measures the ink: the outline ends where the points end, to a millimetre and a half."""
        node = shutil.which('node')
        if not node:
            self.skipTest('Node.js is not on this computer')
        run = subprocess.run([node, str(ROOT / 'scripts/render/designs.cjs'), '--ply', str(FIXTURES / FULL / 'shape.ply'), '--check'], capture_output=True, text=True, encoding='utf-8')
        self.assertEqual(run.returncode, 0, run.stderr)
        seen = json.loads(run.stdout)
        saved = json.loads((FIXTURES / FULL / 'pictures/pictures.json').read_text(encoding='utf-8'))
        self.assertEqual({k: seen[k] for k in saved}, saved, 'run node scripts/render/designs.cjs scripts/toolplace/fixtures/example-stripper')
        (x0, y0, _), (x1, y1, z1) = seen['box_mm']
        for name in ('line-x', 'line-y'):
            ink, half = seen['ink'][name], (y1 - y0) / 2 if name == 'line-x' else (x1 - x0) / 2
            with self.subTest(picture=name):
                self.assertAlmostEqual(ink['left'], -half, delta=1.5)
                self.assertAlmostEqual(ink['right'], half, delta=1.5)
                self.assertAlmostEqual(ink['bottom'], z1, delta=1.5)
                self.assertAlmostEqual(ink['top'], 0, delta=1.5)


if __name__ == '__main__':
    unittest.main()
