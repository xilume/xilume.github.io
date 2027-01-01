#!/usr/bin/env python3
"""Checks of the way a tool by another maker takes into the shop: the mail, the command, its number, its data, the model and the procedure.

    python scripts/test-designs.py

Standard library only, and everything happens in temporary folders. No picture is drawn here: small files with the right head stand for them.
The checks that make a model run in Node.js 24 without packages (PATH, or the variable NODE) and are skipped where there is none."""
from email.message import EmailMessage
from pathlib import Path
import base64
import contextlib
import io
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from toolplace import designs as D          # noqa: E402
from toolplace import fixtures          # noqa: E402

FIX = fixtures.HERE
FULL, HELD, LEAST = fixtures.SLUGS
CATALOG = json.loads((ROOT / 'scripts/toolplace/catalog.json').read_text(encoding='utf-8'))
NODE = os.environ.get('NODE') or shutil.which('node')
MAKES = unittest.skipUnless(NODE, 'Node.js is not here, and the model is made with it')
BLIND = 0 if NODE else 1          # without it the command has one reason more: it cannot open the 3D file
DAY = '2027-03-02'
# what Xilume never says about a tool on an arm it has not run
NEVER = r'(?i)\bfits?\b|\bworks? with\b|\bcompatib|\bcertif|\btested\b|适配|兼容|能装|认证'


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def files(root):
    """{path: bytes} of everything below a folder."""
    return {p.relative_to(root).as_posix(): p.read_bytes() for p in Path(root).rglob('*') if p.is_file()}


def sent(**more):
    """The tool_json of the form for a design: the example, with some of it changed. None takes a value out."""
    data, _ = D.find_listing((FIX / 'stripper-mail.txt').read_text(encoding='utf-8'))
    for key, value in more.items():
        (data if key in ('format', 'name', 'does', 'category', 'maker', 'design', 'licence', 'hazards', 'mount', 'model', 'brief') else data['description'])[key] = value
    data['description'] = {k: v for k, v in data['description'].items() if v is not None}
    return {k: v for k, v in data.items() if v is not None}


def table(fields):
    """A mail as FormSubmit writes it: a line of what happened, then a table."""
    return 'Someone just submitted your form on https://xilume.co/toolplace/publish/. Here is what they had to say:\n\nName\tValue\n' + ''.join(f'{k}\t{v}\n' for k, v in fields.items())


# ---------------------------------------------------------------- small 3D files
def block(low, high):
    """The twelve triangles of a box, facing out."""
    c = [[(low, high)[(i >> k) & 1][k] for k in range(3)] for i in range(8)]
    return [tuple(tuple(c[i]) for i in t) for a, b, d, e in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)) for t in ((a, b, d), (a, d, e))]


BODIES = [block((-20, -15, 0), (20, 15, 100)), block((-8, -6, 100), (8, 6, 130))]          # millimetres, z up: 40 x 30 x 130, held at the bottom
CORNERS = [point for body in BODIES for triangle in body for point in triangle]
ITS_SIZE = {'bounds_m': [[-0.02, -0.015, 0], [0.02, 0.015, 0.13]], 'model': {'from': 'file', 'unit': 'mm'}}          # what the form says of it


def as_stl(bodies=BODIES):
    triangles = [t for body in bodies for t in body]
    return bytes(80) + struct.pack('<I', len(triangles)) + b''.join(struct.pack('<12fH', 0, 0, 0, *(v for p in t for v in p), 0) for t in triangles)


def as_obj():
    lines, n = [], 0
    for k, body in enumerate(BODIES):
        lines.append(f'o part{k}')
        for t in body:
            lines += [f'v {x} {y} {z}' for x, y, z in t] + [f'f {n + 1} {n + 2} {n + 3}']
            n += 3
    return '\n'.join(lines).encode()


def as_3mf():
    objects = ''.join(f'<object id="{k + 1}" type="model"><mesh><vertices>' + ''.join(f'<vertex x="{x}" y="{y}" z="{z}"/>' for t in body for x, y, z in t) + '</vertices><triangles>' + ''.join(f'<triangle v1="{i}" v2="{i + 1}" v3="{i + 2}"/>' for i in range(0, len(body) * 3, 3)) + '</triangles></mesh></object>' for k, body in enumerate(BODIES))
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as pack:
        pack.writestr('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        pack.writestr('3D/3dmodel.model', f'<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources>{objects}</resources><build>' + ''.join(f'<item objectid="{k + 1}"/>' for k in range(len(BODIES))) + '</build></model>')
    return out.getvalue()


def as_ply(faces=True):
    head = f'ply\nformat binary_little_endian 1.0\nelement vertex {len(CORNERS)}\nproperty float x\nproperty float y\nproperty float z\n' + (f'element face {len(CORNERS) // 3}\nproperty list uchar int vertex_indices\n' if faces else '') + 'end_header\n'
    return head.encode() + b''.join(struct.pack('<3f', *p) for p in CORNERS) + (b''.join(struct.pack('<B3i', 3, i, i + 1, i + 2) for i in range(0, len(CORNERS), 3)) if faces else b'')


def as_glb():
    points = [(x / 1000, z / 1000, -y / 1000) for x, y, z in CORNERS]          # metres, y up, as every .glb
    data, low, high = b''.join(struct.pack('<3f', *p) for p in points), [min(p[k] for p in points) for k in range(3)], [max(p[k] for p in points) for k in range(3)]
    text = json.dumps({'asset': {'version': '2.0'}, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}], 'meshes': [{'primitives': [{'attributes': {'POSITION': 0}}]}], 'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(points), 'type': 'VEC3', 'min': low, 'max': high}],
                       'bufferViews': [{'buffer': 0, 'byteLength': len(data)}], 'buffers': [{'byteLength': len(data)}]}).encode()
    text += b' ' * (-len(text) % 4)
    return struct.pack('<4sIII4s', b'glTF', 2, 28 + len(text) + len(data), len(text), b'JSON') + text + struct.pack('<I4s', len(data), b'BIN\0') + data


class Rooted(unittest.TestCase):
    """A temporary copy of the folders the command writes to, and a folder for the mail."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root, self.mail = Path(self.temp.name) / 'site', Path(self.temp.name) / 'mail'
        self.root.mkdir()
        self.mail.mkdir()

    def tearDown(self):
        self.temp.cleanup()

    def save(self, data, name='mail.txt'):
        (self.mail / name).write_bytes(data if isinstance(data, bytes) else (data if isinstance(data, str) else json.dumps(data, ensure_ascii=False)).encode('utf-8'))
        return self.mail / name

    def command(self, *args, **env):
        run = subprocess.run([sys.executable, str(ROOT / 'scripts/add-design.py'), *map(str, args), '--root', str(self.root), '--no-pictures', '--date', DAY],
                             capture_output=True, text=True, encoding='utf-8', env={**os.environ, **({'NODE': NODE} if NODE else {}), **env})
        self.assertNotIn('Traceback', run.stderr, run.stderr)
        return run

    def done(self, *args):
        run = self.command(*args)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        return run.stdout

    def refused(self, words, *args, **env):
        """The command says no and every reason, and nothing is different afterwards. Returns the reasons, and the lines for the maker in Chinese and in English."""
        before = files(self.root)
        run = self.command(*args, **env)
        self.assertEqual(run.returncode, 1, run.stdout + run.stderr)
        self.assertRegex(run.stdout, r'^Not (listed|updated|taken down)(\. |, for \d+ reasons:\n  1\. )')
        self.assertEqual(run.stdout.splitlines()[-1], 'Nothing was written.')
        for word in [words] if isinstance(words, str) else words:
            self.assertIn(word, run.stdout)
        self.assertEqual(files(self.root), before)
        reasons = re.findall(r'^  \d+\. (.+)$', run.stdout, re.M) or [run.stdout.splitlines()[0].split('. ', 1)[1]]
        maker = re.findall(r'^- (.+)$', run.stdout, re.M)
        zh, en = maker[:len(maker) // 2], maker[len(maker) // 2:]
        self.assertEqual((len(zh), [bool(D.CJK.search(line)) for line in zh], [line for line in en if re.match(r'[\u3400-\u9fff]', line)]), (len(en), [True] * len(zh), []), run.stdout)
        return reasons, zh, en

    def folder(self, slug):
        return self.root / 'scripts/toolplace/designs' / slug

    def page(self, slug):
        return read(self.folder(slug) / 'page.json')


# ---------------------------------------------------------------- what a stranger writes
class Words(unittest.TestCase):
    def test_what_belongs_to_a_person_is_found(self):
        for text in ('Write to someone@example.com.', 'someone @ example.co.uk', 'someone＠example.com', 'call +49 30 0000 0000', 'call +49 30 - 0000 0000', '电话 130 0000 0000', '010-00000000', '(555) 555-0100', '微信：tool_maker', '微信号 tool_maker', 'WhatsApp: tool.maker'):
            self.assertTrue(D.private(text), text)
        for text in ('2027-01-15', 'TP-2001', 'CERN-OHL-P-2.0', '1600 x 1200 mm', 'M6 x 20', 'Set turn to 100. Press 0.5 mm.', 'ISO 9409-1-50-4-M6', '0.0001', '24 V, 3 A', '把 grip 设为 60', 'Scans a WeChat code.', 'https://example.com/1300000'):
            self.assertEqual(D.private(text), [], text)

    def test_only_the_private_part_of_a_sentence_goes(self):
        for text, left in (('Scrapes paint off a wall, write to someone@example.com or call +49 30 0000 0000', 'Scrapes paint off a wall'), ('Lifts a bag (someone@example.com)', 'Lifts a bag'), ('刮掉旧漆，电话 130 0000 0000', '刮掉旧漆'),
                           ('Lifts a bag. Write to someone@example.com.', 'Lifts a bag.'), ('someone@example.com', '')):
            self.assertEqual(D.without_private(text), left)

    def test_a_mass_as_people_write_it(self):
        for text, said in (('0.42', (0.42, True)), ('0,42 kg', (0.42, True)), ('420 g', (0.42, True)), ('1,200 g', (1.2, True)), ('1.2公斤', (1.2, True)), ('ca. 85 g', (0.085, False)), ('~85g', (0.085, False)), ('about 85 grams', (0.085, False)), ('约 85 克', (0.085, False)), ('85克左右', (0.085, False)),
                           ('80-90 g', (None, False)), ('light', (None, False)), ('', (None, False)), (None, (None, False))):
            self.assertEqual(D.kilograms(text), said, text)
        self.assertEqual(D.kilograms('85', 'g'), (0.085, True))

    def test_hazards_as_a_person_types_them(self):
        both = {'en': 'Sharp edge. Moving blade.'}
        for text, said in (('sharp edge, moving blade', both), ('锋利边缘、运动刀片', both), ('none', {}), ('无', {}), ('fire, 高温物料', {'en': 'Fire. Hot material.'}), ('Can start a fire', {'en': 'Fire.'}), ('Splinters fly, wear glasses', {'en': 'Splinters fly. Wear glasses.'}), ('会飞出木屑', {'zh': '会飞出木屑'})):
            self.assertEqual(D.hazards_of(text), said, text)

    def test_text_is_plain_and_short(self):
        self.assertEqual(D.clean('a\u202eb\x00 c\n\n d\u200b'), 'ab c d')
        self.assertEqual(len(D.clean('x' * 500, 60)), 60)
        for value in (None, 5, ['a'], {'en': 'a'}):
            self.assertEqual(D.clean(value), '')

    def test_only_plain_https_addresses_pass(self):
        for good in ('https://example.com', 'https://github.com/someone/thing/tree/main?tab=readme#top', 'https://example.com/@someone/thing.html'):
            self.assertEqual(D.https(good), good)
        for bad in ('http://example.com', 'javascript:alert(1)', 'https://user@example.com/', 'https://example.com/share?to=someone@example.com', 'https://localhost/x', 'https://example.com/"><script>', 'https://exa mple.com', 'https://.example.com', 'example.com', None, 7):
            self.assertEqual(D.https(bad), '', bad)
        self.assertEqual(D.host('https://www.github.com/someone'), 'github.com')

    def test_sentences_become_the_steps_of_the_page(self):
        self.assertEqual(D.sentences('Set turn to 100. Press 0.5 mm. pull back'), ['Set turn to 100.', 'Press 0.5 mm.', 'Pull back.'])
        self.assertEqual(D.sentences('把 grip 设为 0。夹住电缆；向后拉'), ['把 grip 设为 0', '夹住电缆', '向后拉'])
        self.assertEqual((D.sentence('strips a cable..'), D.sentence('剥线。', True)), ('Strips a cable.', '剥线'))

    def test_a_name_becomes_an_address(self):
        self.assertEqual([D.slug_of(t) for t in ('Cable stripper (v2)', 'Écrou  8/10', 'Große Zange', 'Æbleskræller', 'Łopatka', '剥线钳')], ['cable-stripper-v2', 'ecrou-8-10', 'grosse-zange', 'aebleskraeller', 'lopatka', ''])

    def test_json_in_a_page_cannot_close_the_script(self):
        text = D.script_json({'name': '</script><script>alert(1)</script>&\u2028'})
        self.assertNotRegex(text, '[<>&\u2028]')
        self.assertEqual(json.loads(text), {'name': '</script><script>alert(1)</script>&\u2028'})

    def test_the_words_of_both_forms_give_a_licence(self):
        for said, key in (('CC BY 4.0', 'by'), ('任何人都可以使用，注明来源（CC BY 4.0）', 'by'), ('ToolPlace only', 'shown'), ('只在 ToolPlace 上展示', 'shown'), ('As in repository', 'own'), ('Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', 'sell'),
                          ('Share-alike (CERN-OHL-S, CC BY-SA)', 'share'), ('Non-commercial (for example CC BY-NC)', 'ask'), ('Not decided', ''), ('还没想好', ''), ('', ''), (None, '')):
            self.assertEqual(D.licence_key(said), key, said)
        for key, (_, english, chinese) in D.LICENCES.items():
            self.assertRegex(english, r'[^.]\.$', key)
            self.assertFalse(chinese.endswith('。'), key)


class Mail(unittest.TestCase):
    """What somebody saved from the mail program, in every shape it comes in."""
    STRIPPER = (FIX / 'stripper-mail.txt').read_text(encoding='utf-8')
    HOOK = (FIX / 'hook-mail.txt').read_text(encoding='utf-8')

    def found(self, raw):
        data, how = D.find_listing(D.mail_text(raw if isinstance(raw, bytes) else raw.encode('utf-8')), CATALOG['categories'])
        tool, _ = D.listing(data)
        return tool, how

    def test_the_mail_of_either_form(self):
        tool, how = self.found(self.STRIPPER)
        self.assertEqual((how, tool['name'], tool['maker'], tool['category'], tool['level'], tool['build']), ('mail', {'en': 'practice stripper'}, 'Example Maker', 'cut', 2, 'workshop'))
        tool, how = self.found(self.HOOK)
        self.assertEqual((how, tool['name'], tool['maker'], tool['category'], tool['level'], tool['mass']), ('mail', {'zh': '练习用提袋钩'}, '', 'grip', 0, 0.065))

    def test_the_same_tool_comes_out_of_every_way_to_save_it(self):
        plain, _ = self.found(self.STRIPPER)
        fields = dict(line.split('\t', 1) for line in self.STRIPPER.splitlines() if '\t' in line)
        html = '<html><head><style>td{color:#111}</style></head><body><table>' + ''.join(f'<tr><td><strong>{k}</strong></td><td>{v.replace("&", "&amp;").replace("<", "&lt;").replace(chr(34), "&quot;")}</td></tr>' for k, v in fields.items()) + '</table></body></html>'
        message = EmailMessage()
        message['From'], message['To'], message['Subject'] = 'form@example.com', 'someone@example.com', 'ToolPlace design — English'
        message.set_content('This mail has a table.')
        message.add_alternative(html, subtype='html', cte='base64')
        for name, raw in (('.eml', message.as_bytes()), ('.html', html.encode()), ('utf-16', self.STRIPPER.encode('utf-16')), ('quoted', '\n'.join('> ' + line for line in self.STRIPPER.splitlines()).encode())):
            with self.subTest(name):
                self.assertEqual(self.found(raw), (plain, 'mail'))
        text = self.STRIPPER[self.STRIPPER.index('{"format"'):]
        self.assertEqual(self.found(text), (plain, 'file'))

    def test_a_chinese_mail_in_an_old_encoding(self):
        self.assertEqual(self.found(self.HOOK.encode('gb18030'))[0]['name'], {'zh': '练习用提袋钩'})

    def test_the_answers_alone_are_read_in_both_languages(self):
        tool, how = self.found('ToolPlace tool, no electricity — 中文\n\n名称：提袋钩\n用途：夹取与吸附\n一句话说明它做什么：钩住提手把袋子提起来\n质量（g）：65\n别人可以怎么用这个模型：任何人都可以使用，注明来源（CC BY 4.0）\n邮箱：someone@example.com'.replace('夹取与吸附', next(c['zh'] for c in CATALOG['categories'] if c['key'] == 'grip')))
        self.assertEqual((how, tool['name'], tool['level'], tool['mass'], D.licence_key(tool['licence_said'])), ('answers', {'zh': '提袋钩'}, 0, 0.065, 'by'))
        self.assertNotIn('someone@example.com', json.dumps(D.stored(tool)))
        tool, how = self.found('ToolPlace design — English\n\nWhat is the tool: cable stripper\nLink to the design: https://example.com/x\nWhat may others do with it: Anyone may build and sell it, and must share changes\nEmail: someone@example.com\nDoes: Strips a cable.\nUse:\nPut it in.\nPull.\nMass (kg): 0,4')
        self.assertEqual((how, tool['design'], tool['card']['use'], tool['mass'], D.licence_key(tool['licence_said'])), ('answers', 'https://example.com/x', 'Put it in. Pull.', 0.4, 'share'))
        self.assertNotIn('level', tool)

    def test_a_field_that_was_left_empty_takes_nothing_from_the_next_one(self):
        mail = table({'tool_what': 'hook', 'name': '', 'email': 'someone@example.com', 'tool_does': 'Lifts a bag.', 'licence': 'Not decided'})
        self.assertEqual(self.found(mail)[0]['maker'], '')

    def test_a_mass_that_is_more_or_less_is_read_and_kept_as_it_was_said(self):
        """The page puts only a number into tool_json. The plain field holds what the maker typed."""
        for said, mass, heard in (('ca. 65 g', 0.065, 'ca. 65 g'), ('约 65 克', 0.065, '约 65 克'), ('60-70', None, '60-70'), ('65', 0.065, None)):
            with self.subTest(said):
                data, _ = D.find_listing(re.sub(r'(?m)^mass_g\t.*$', f'mass_g\t{said}', self.HOOK).replace('"mass_kg": 0.065, ', ''), CATALOG['categories'])
                self.assertEqual((data['description'].get('mass_kg'), data.get('heard')), (mass, heard))
        for said, put, mass, heard in (('1,200', '0.0012', 1.2, '1,200'), ('85,55', '0.0856', 0.0856, None), ('ca. 65 g', '0.065', 0.065, None)):          # what the page made of the same words
            with self.subTest(said, put=put):
                data, _ = D.find_listing(re.sub(r'(?m)^mass_g\t.*$', f'mass_g\t{said}', self.HOOK).replace('"mass_kg": 0.065', f'"mass_kg": {put}'), CATALOG['categories'])
                self.assertEqual((data['description'].get('mass_kg'), data.get('heard')), (mass, heard))

    def test_a_bare_number_for_the_mass_counts_in_the_unit_of_its_page(self):
        """Before 2027 the button "copy your answers" left the unit out. The page for a scan asks for grams, the one for files for kilograms."""
        for head, line, mass in (('ToolPlace tool, no electricity — English', 'What may others do with the model: Anyone may use it if they name the source (CC BY 4.0)\nMass: 85', 0.085), ('ToolPlace tool, no electricity — 中文', '质量：1,250', 1.25),
                                 ('ToolPlace tool, no electricity — 中文', '质量：85 克', 0.085), ('ToolPlace design — English', 'Mass: 0.4', 0.4), ('ToolPlace design — 中文', '质量：420 g', 0.42),
                                 ('ToolPlace tool, no electricity', 'Mass: 85 g', 0.085), ('ToolPlace 不用电的工具', '质量：85 g', 0.085), ('ToolPlace 不用电的工具', '质量：85', 0.085), ('ToolPlace 工具设计', '质量：0.4 kg', 0.4)):
            with self.subTest(line):
                self.assertEqual(self.found(f'{head}\n\nName: bag hook\n{line}')[0]['mass'], mass)

    def test_who_wants_only_the_description_is_known(self):
        for text in (table({'tool_what': 'pipette', 'licence': 'Not decided', 'goal': 'Only the ToolIF description', 'tool_json': json.dumps(sent())}), 'ToolPlace design — English\n\nWhat is the tool: pipette\ngoal: Only the ToolIF description'):
            self.assertEqual(D.find_listing(text)[0].get('goal'), 'Only the ToolIF description')
        for text in ('ToolPlace design\n\nWhat is the tool: pipette\nListing: Do not list it. I only want the ToolIF description.', 'ToolPlace 工具设计\n\n这是什么工具：移液器\n上架：不上架，我只需要 ToolIF 描述'):
            self.assertTrue(D.find_listing(text)[0].get('goal'), text)
        self.assertNotIn('goal', D.find_listing(self.STRIPPER)[0])

    def test_a_mail_program_may_paint_the_table(self):
        fields = dict(line.split('\t', 1) for line in self.HOOK.splitlines() if '\t' in line)
        cell = '<td style="padding:4px 8px;border:1px solid #ddd" width=120>'
        html = '<html><body><table cellpadding="0" class=\'t\'>' + ''.join(f'<tr valign="top">{cell}<b>{k}</b></td>{cell}{v.replace("&", "&amp;").replace("<", "&lt;").replace(chr(34), "&quot;")}</td></tr>' for k, v in fields.items()) + '</table></body></html>'
        self.assertEqual(self.found(html), self.found(self.HOOK))
        bare = html.replace(html[html.index('<tr valign="top">' + cell + '<b>tool_json'):html.index('</table>')], '')
        self.assertEqual({k: self.found(bare)[0].get(k) for k in ('name', 'does', 'mass', 'category', 'level')}, {k: self.found(self.HOOK)[0].get(k) for k in ('name', 'does', 'mass', 'category', 'level')})

    def test_the_hazards_are_read_from_the_plain_fields_too(self):
        """Without JavaScript tool_json is empty, and answers that somebody copied carry the labels of the page."""
        for fields, said in (({'hazards': 'Sharp edge'}, {'en': 'Sharp edge.'}), ({'hazards': 'None'}, {}), ({'hazard_hot_surface': 'yes', 'hazard_fire': 'yes'}, {'en': 'Hot surface. Fire.'}), ({'hazard_none': 'yes'}, {}), ({}, None)):
            data, how = D.find_listing(table({'tool_what': 'hook', **fields, 'tool_json': ''}), CATALOG['categories'])
            self.assertEqual((how, data.get('hazards')), ('answers', said), fields)
            self.assertEqual(D.listing(data)[0].get('hazards'), said)
        for line, said in (('主要危险：高温表面，起火风险', {'en': 'Hot surface. Fire.'}), ('主要危险：以上都没有', {}), ('主要危险：没有', {}), ('Main hazards: Moving blade, Sharp edge', {'en': 'Moving blade. Sharp edge.'}), ('Main hazards: None of these', {})):
            self.assertEqual(D.find_listing(f'名称：钩\n{line}\n邮箱：someone@example.com', CATALOG['categories'])[0].get('hazards'), said, line)
        data, _ = D.find_listing((FIX / 'stripper-mail.txt').read_text(encoding='utf-8').replace('hazard_sharp_edge\tyes', 'hazard_fire\tyes'))
        self.assertEqual(data['hazards'], {'en': 'Sharp edge.'})          # tool_json goes first

    def test_the_planned_tool_a_maker_answers_is_read_from_the_plain_field_too(self):
        self.assertEqual(self.found(self.STRIPPER.replace('brief\t', 'brief\twire-stripper'))[0]['brief'], 'wire-stripper')
        self.assertEqual(D.find_listing(json.dumps(sent(brief='wire-stripper')))[0]['brief'], 'wire-stripper')

    def test_answers_copied_from_the_scan_page_fill_a_mail_with_a_video_only(self):
        full = json.loads(self.HOOK[self.HOOK.index('{"format"'):])
        video = json.loads(json.dumps(full))
        video['does'], video['model'] = {'zh': '客户自己写的一句话'}, {'from': 'video'}
        for key in ('bounds_m', 'grip', 'working_part'):
            del video['description'][key]
        tool, _ = self.found(table({'tool_what': '提袋钩', 'video_link': 'https://example.com/clip.mp4', 'tool_json': json.dumps(video, ensure_ascii=False)}) + '\n\n名称：提袋钩\ntool_json：' + json.dumps(full, ensure_ascii=False))
        self.assertEqual(tool['does'], {'zh': '客户自己写的一句话'})
        bare = {'format': D.FORMAT, 'name': {}, 'licence': 'Not decided', 'mount': 'Xilume Lumi', 'description': {k: full['description'][k] for k in ('protocol', 'level', 'bounds_m', 'grip', 'working_part')}, 'model': full['model']}          # the form on the page was left empty
        again, _ = self.found(table({'tool_what': '提袋钩', 'tool_json': json.dumps(video, ensure_ascii=False)}) + '\n\ntool_json：' + json.dumps(bare))
        self.assertEqual({k: again[k] for k in ('name', 'does', 'mass', 'bbox', 'grip', 'licence_said')}, {k: tool[k] for k in ('name', 'does', 'mass', 'bbox', 'grip', 'licence_said')})
        self.assertEqual((tool['bbox'], tool['grip'], tool['site']['at']), (full['description']['bounds_m'], full['description']['grip']['at_m'], full['description']['working_part']['at_m']))
        # the same with a whole message, where the pasted words stand behind its last part
        html = '<table><tr><td>tool_what</td><td>提袋钩</td></tr><tr><td>tool_json</td><td>' + json.dumps(video, ensure_ascii=False).replace('"', '&quot;') + '</td></tr></table>'
        coded, pasted = base64.encodebytes(html.encode()).decode(), 'ToolPlace tool, no electricity — 中文\n\ntool_json：' + json.dumps(bare)
        kind = 'Content-Type: text/html; charset=utf-8\nContent-Transfer-Encoding: '
        for name, body in (('several parts', f'Content-Type: multipart/alternative; boundary="b1"\n\n--b1\n{kind}base64\n\n{coded}--b1--\n'), ('no line end behind the parts', f'Content-Type: multipart/alternative; boundary="b1"\n\n--b1\n{kind}base64\n\n{coded}--b1--'),
                           ('one part, coded', f'{kind}base64\n\n{coded}'), ('one part, as it is', f'{kind}8bit\n\n{html}\n')):
            for end in ('\n', '\r\n'):
                with self.subTest(name, end=end):
                    mail = 'From: form@example.com\nTo: someone@example.com\nMIME-Version: 1.0\n' + body
                    self.assertNotIn('grip', self.found(mail.replace('\n', end))[0])
                    self.assertEqual(self.found((mail + pasted).replace('\n', end))[0], again)

    def test_the_price_and_the_height_are_remarks_and_are_not_kept(self):
        """Both are for the person who lists the tool: a note, and nothing in the public folder."""
        for text in ('tool_what\tcable stripper\nprice_each\t45 EUR\nreal_height_mm\t12,5\nemail\tx@example.com\n', 'What is the tool: cable stripper\nYour price for one tool, with currency: 45 EUR\nReal height: 12,5\nEmail: x@example.com\n',
                     '这是什么工具：剥线钳\n你的单价和币种：45 EUR\n实际高度：12,5\n邮箱：x@example.com\n'):
            data, _ = D.find_listing(text)
            tool, notes = D.listing(data)
            self.assertEqual([sum(words in n for n in notes) for words in ('"45 EUR" for one tool', '"12,5" mm')], [1, 1], notes)
            self.assertNotIn('45', json.dumps(D.stored(tool)))
            self.assertNotIn('12,5', json.dumps(D.stored(tool)))

    def test_the_lines_of_the_card_are_read_under_their_names_of_today(self):
        for text in ('What is the tool: cable stripper\nHow to use it: Put it in.\nWhat to avoid: Live cables.\nDone when: It is bare.\nIf it fails: Try again.\n', 'What is the tool: cable stripper\nUse: Put it in.\nAvoid: Live cables.\nDone: It is bare.\nFail: Try again.\n'):
            self.assertEqual(D.find_listing(text)[0]['description']['card'], {'use': 'Put it in.', 'avoid': 'Live cables.', 'done': 'It is bare.', 'fail': 'Try again.'})

    """What arrives since January 2027: the page for electric tools puts its answers into an email of the visitor. Both texts were taken from a browser."""
    FORM = {lang: (FIX / f'form-{lang}.txt').read_text(encoding='utf-8') for lang in ('en', 'zh')}

    def heard(self, text):
        """(what is stored of the tool, the remarks for the person who lists it)"""
        data, _ = D.find_listing(text if isinstance(text, str) else D.mail_text(text), CATALOG['categories'])
        tool, notes = D.listing(data)
        return tool, [n for n in notes if 'says something else' in n]

    def test_an_email_of_the_visitor_is_read_whole(self):
        for lang, name in (('en', 'cable stripper'), ('zh', '剥线钳')):
            tool, changed = self.heard(self.FORM[lang])
            self.assertEqual((tool['name'], tool['category'], tool['level'], tool['mass'], tool['site']['name'], tool['build'], D.licence_key(tool['licence_said']), changed),
                             ({lang: name}, 'cut', 2, 0.42, 'jaws' if lang == 'en' else '钳口', 'workshop', 'sell', []))

    def test_a_quoted_email_with_broken_lines_is_the_same_tool(self):
        """An answer quotes the email: a program has broken its lines and put > before each. A break inside a Chinese sentence was no space."""
        for lang, wide in (('en', 76), ('zh', 38)):
            whole = self.heard(self.FORM[lang])
            lines = [part for line in self.FORM[lang].split('\n') for part in re.sub(rf'(.{{{wide // 2},{wide}}})(?: |(?<=[\u2e80-\uffef])(?=[\u2e80-\uffef]))', r'\1\n', line).split('\n')]          # at a space, or between two Chinese letters
            self.assertGreater(len(lines), len(self.FORM[lang].split('\n')) + 5)
            for mark in ('', '> ', '>> '):
                with self.subTest(lang, mark=mark):
                    self.assertEqual(self.heard('Here is the file.\n\n' + '\n'.join(mark + line for line in lines)), whole)

    def test_a_chinese_windows_says_gb2312_and_writes_more(self):
        text = self.FORM['zh'].replace('示例工坊', '喆工坊').replace('露出铜线', '露出铜线——不伤线芯')
        raw = b'From: visitor@example.com\r\nTo: contact@xilume.co\r\nSubject: ToolPlace\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset="gb2312"\r\nContent-Transfer-Encoding: 8bit\r\n\r\n' + text.replace('\n', '\r\n').encode('gb18030')
        tool, _ = self.heard(raw)
        self.assertEqual((tool['maker'], tool['card']['done']), ('喆工坊', '露出铜线——不伤线芯'))

    def test_an_answer_corrected_in_the_email_is_said(self):
        """tool_json does not know what the visitor changed in the email that had opened."""
        for lang, old, new, key in (('en', 'with it: Anyone may build and sell it', 'with it: Ask me first', 'licence'), ('zh', '页面上的署名：示例工坊', '页面上的署名：另一家工坊', 'maker'), ('en', 'What to avoid: Do not close the jaws on a finger.', 'What to avoid: Live cables.', 'avoid')):
            with self.subTest(new):
                self.assertEqual(self.FORM[lang].count(old), 1)
                changed = self.heard(self.FORM[lang].replace(old, new))[1]
                self.assertEqual(len(changed), 1, changed)
                self.assertIn(f'"{re.split("[:：] ?", new)[1]}" ({key})', changed[0])

    def test_without_its_last_line_the_answers_are_still_there(self):
        """The line for the page looks odd, and a visitor may take it out."""
        for lang in self.FORM:
            with self.subTest(lang):
                tool, _ = self.heard(self.FORM[lang][:self.FORM[lang].index('{"format"')].rsplit('\n', 1)[0])
                self.assertEqual((tool['category'], tool['mass'], tool['level'], D.licence_key(tool['licence_said'])), ('cut', 0.42, 2, 'sell'))

    def test_a_note_that_begins_like_an_answer_is_a_note(self):
        for lang, line in (('en', 'Goal: 100 pieces a month.'), ('zh', '上架：请用公司的名字')):
            text = self.FORM[lang].replace('\nData for', f'\n{line}\nData for').replace('\n商品页数据', f'\n{line}\n商品页数据')
            self.assertIn(line, text)
            self.assertNotIn('goal', D.find_listing(text, CATALOG['categories'])[0])

    def test_a_mail_without_a_tool_or_with_a_damaged_one_is_refused(self):
        for text, words in (('Hello, are you open on Friday?', 'No tool was found'), (self.STRIPPER.replace('"mass_kg": 0.42,', '"mass_kg": 0.4\n=\n2 '), 'damaged')):
            with self.assertRaisesRegex(D.Refuse, words):
                self.found(text)

    def test_the_first_format_is_still_read(self):
        old = {'format': 'toolplace-listing/1', 'name': {'en': 'bag hook'}, 'design': 'https://example.net/hook', 'licence': 'As in repository', 'mount': 'Xilume Basalt', 'placement': {'unit': 'mm', 'side': 2},
               'description': {'protocol': 'ToolIF 1.0', 'level': 1, 'card': {'what': 'bag hook', 'does': 'Lifts a bag by its handle.'}, 'mass_kg': 0.2, 'readings': [{'name': 'load', 'unit': 'N'}]}, 'shape': 'shape.ply'}
        tool, _ = self.found(json.dumps(old))
        self.assertEqual((tool['name'], tool['does'], tool['level'], tool['model'], tool['obs']), ({'en': 'bag hook'}, {'en': 'Lifts a bag by its handle.'}, 1, {'unit': 'mm', 'side': 2}, [{'name': 'load', 'unit': 'N'}]))
        self.assertEqual(D.stored(tool)['format'], D.FORMAT)


class Values(unittest.TestCase):
    """The words and numbers of a stranger."""

    def test_reading_what_was_stored_changes_nothing(self):
        for slug in fixtures.SLUGS:
            tool, notes = D.listing(read(FIX / slug / 'tool.json'))
            self.assertEqual(notes, [])
            self.assertEqual(D.stored(tool), read(FIX / slug / 'tool.json'))

    def test_what_cannot_be_is_refused(self):
        for change, words in (({'format': 'toolplace-listing/9'}, 'not a ToolPlace listing'), ({'mass_kg': 0}, 'more than zero'), ({'mass_kg': 420}, '--mass 420g'), ({'bounds_m': [[-23, -22, 0], [23, 22, 132]]}, 'are metres'), ({'bounds_m': [[0, 0, 0], [0.001, 0.001, 0.002]]}, 'under 5 mm'),
                              ({'bounds_m': [[-0.02, -0.02, -0.13], [0.02, 0.02, 0]]}, 'behind its mount face')):
            with self.subTest(words), self.assertRaisesRegex(D.Refuse, re.escape(words)):
                D.listing(sent(**change))

    def test_what_is_odd_is_put_right_and_said(self):
        for change, words, key, value in (({'bounds_m': [[0.023, 0.022, 0.132], [-0.023, -0.022, 0]]}, 'wrong way round', 'bbox', [[-0.023, -0.022, 0], [0.023, 0.022, 0.132]]), ({'bounds_m': [1, 2]}, 'bounds_m', 'bbox', None), ({'max_current_a': 9}, 'up to 3 A', 'amp', None),
                                          ({'centre_of_mass_m': [0, 0, 0.5]}, 'outside the box', 'com', [0, 0, 0.5]), ({'level': 7}, 'not 0, 1 or 2', 'level', None), ({'card': {'what': 'x', 'does': 'y' * 600}}, '512 fit', 'level', 2)):
            with self.subTest(words):
                tool, notes = D.listing(sent(**change))
                self.assertIn(words, ' '.join(notes))
                self.assertEqual(tool.get(key), value)
        tool, _ = D.listing(sent(mass_kg='0,42', controls=[{'name': 'grip', 'type': 'level', 'min': 100, 'max': 0}, {'type': 'level'}, 'x', {'name': 'lamp', 'type': 'on/off'}], readings='none', hazards=['x'], centre_of_mass_m=['a', 0, 0], model={'from': 'file', 'unit': 'feet', 'side': 99}))
        self.assertEqual((tool['mass'], [a['name'] for a in tool['act']], tool['act'][0]['min'], tool['obs'], tool['model']), (0.42, ['grip', 'lamp'], 0, [], {'from': 'file'}))
        self.assertFalse({'com', 'hazards'} & set(tool))

    def test_a_control_a_robot_cannot_set_is_asked_about(self):
        """The form lets a maker name a control and leave the rest open. As a switch it would be a guess."""
        for control in ({'name': 'brake'}, {'name': 'brake', 'type': 'level', 'unit': '%'}, {'name': 'brake', 'type': 'level', 'min': 0}):
            with self.subTest(control), self.assertRaises(D.Refuse) as why:
                D.listing(sent(controls=[{'name': 'speed', 'type': 'level', 'max': 100}, control]))
            self.assertEqual([('--control "brake on/off"' in r.text, '“brake”' in r.zh, '"brake"' in r.en) for r in why.exception.reasons], [(True, True, True)])
        for text, said in (('brake on/off', {'name': 'brake', 'type': 'on/off'}), ('brake 0 100 %', {'name': 'brake', 'type': 'level', 'min': 0, 'max': 100, 'unit': '%'}), ('jaw opening 0.5-12mm', {'name': 'jaw opening', 'type': 'level', 'min': 0.5, 'max': 12, 'unit': 'mm'}),
                           ('tilt -30 to 30 °', {'name': 'tilt', 'type': 'level', 'min': -30, 'max': 30, 'unit': '°'}), ('gear 1 3', {'name': 'gear', 'type': 'level', 'min': 1, 'max': 3}), ('转速 0 24000 rpm', {'name': '转速', 'type': 'level', 'min': 0, 'max': 24000, 'unit': 'rpm'}), ('brake', None), ('on/off', None), ('brake fast', None)):
            self.assertEqual(D.control_of(text), said, text)

    def test_off_is_zero_where_a_control_goes_below_it(self):
        """A spindle that turns both ways stops at 0. Its lowest value is full speed backwards."""
        for low, high, off in ((-100, 100, 0), (0, 100, 0), (20, 100, 20), (-100, -10, -10)):
            tool, _ = D.listing(sent(controls=[{'name': 'speed', 'type': 'level', 'unit': '%', 'min': low, 'max': high}]))
            self.assertEqual(D.describe(tool, True)['controls'][0]['off'], off, (low, high))

    def test_what_the_form_fills_in_itself_is_understood(self):
        """The working part stands at the far end, and the form counts the whole length to it, also where the tool reaches behind its mount face."""
        for at, box, there in ([0, 0, 0.189], [[-0.03, -0.03, -0.01], [0.0751, 0.03, 0.1787]], [0, 0, 0.1787]), ([0, 0, 0.132], [[-0.02, -0.02, 0], [0.02, 0.02, 0.132]], [0, 0, 0.132]), ([0.01, 0, 0.189], [[-0.03, -0.03, -0.01], [0.0751, 0.03, 0.1787]], [0.01, 0, 0.189]):
            tool, notes = D.listing(sent(bounds_m=box, working_part={'name': 'cutter', 'kind': 'point', 'at_m': at}, centre_of_mass_m=None))
            self.assertEqual((tool['site']['at'], any('working part lies outside' in note for note in notes)), (there, there[2] > box[1][2]))

    def test_a_name_that_was_cut_is_said(self):
        tool, notes = D.listing(sent(name={'en': 'Edge milling spindle for plates of aluminium and of steel up to 12 mm'}))
        self.assertEqual((len(tool['name']['en']), ['longer than 60 characters and was cut' in note for note in notes]), (60, [True]), notes)

    def test_the_hazards_of_the_first_form_have_the_words_of_today(self):
        tool, _ = D.listing(sent(hazards={'en': 'Hot material. Can start a fire.'}))
        self.assertEqual((tool['hazards'], D.new_page(tool, 'glue-gun', 'TP-2001', DAY)['hazards']), ({'en': 'Hot material. Fire.'}, {'en': 'Hot material. Fire.', 'zh': '高温材料，起火风险'}))

    def test_no_address_and_no_telephone_gets_through(self):
        card = {'what': 'cable stripper', 'does': 'Strips a cable. Ask someone@example.com.', 'use': 'Set grip to 60. Call +49 30 0000 0000, if it stops.', 'avoid': 'Do not cut a live cable. 微信：tool_maker'}
        tool, notes = D.listing(sent(card=card, does={'en': 'Strips a cable. Write to someone@example.com!'}, maker='Example (555) 555-0100', hazards={'en': 'Sharp edge. 130 0000 0000'}))
        self.assertEqual(D.private(json.dumps(D.stored(tool), ensure_ascii=False)), [])
        self.assertEqual(sum('taken out: the repository is public' in note for note in notes), 6, notes)
        self.assertEqual((tool['maker'], tool['card']['use'], tool['card']['does'], tool['does']), ('Example', 'Set grip to 60.', 'Strips a cable.', {'en': 'Strips a cable.'}))          # the whole sentence goes, if there is another one
        page = D.new_page(tool, 'cable-stripper', 'TP-2001', DAY)
        self.assertEqual(D.private(json.dumps(page, ensure_ascii=False)), [])

    def test_a_promise_is_found(self):
        for text in ('Fits every arm.', 'Works with most robots.', 'For any robot.', 'CE certified.', 'Safe near people.', '适配所有机械臂', '通过了安全测试'):
            self.assertTrue(D.claims([('does.en', text)]), text)
        self.assertEqual([word for _, word, _ in D.claims([('does.en', 'Compatible with any robot, fits all arms.')])], ['Compatible', 'any robot', 'fits', 'all arms'])          # as the maker wrote it, so that they find it
        self.assertEqual(D.claims([('does.en', 'Strips the insulation from the end of a cable.'), ('does.zh', '剥掉电缆端头的绝缘层')]), [])

    def test_a_name_is_the_tool_alone(self):
        """No arm and no brand of somebody else in the name, no arm in the line about the tool. The maker's own name is no brand of somebody else."""
        for name, does, maker, words in (('Knife for UR5', 'Cuts foam.', '', [['UR5']]), ('Dremel holder', 'Holds a Dremel.', '', [['Dremel']]), ('Screwdriver', 'Turns screws on a KUKA.', '', [['KUKA']]), ('Universal knife compatible with UR', 'Cuts foam.', '', [['compatible', 'UR']]),
                                         ('Makita sander', 'Sands wood.', 'Makita Werkzeug', []), ('Fast cutter', 'Cuts a curve in our foam.', '', []), ('Bosch', 'Bosch', 'Example', [['Bosch']])):
            with self.subTest(name):
                tool, _ = D.listing(sent(name={'en': name}, does={'en': does}, maker=maker))
                self.assertEqual([re.findall(r'"([^".]+)"', r.text.split(' says ')[1].split('. ')[0]) for r in D.objections(tool)], words)
        tool, _ = D.listing(sent(name={'zh': '适配优傲的刀'}, does={'zh': '切泡沫'}))
        self.assertEqual([r.text.split('. ')[0] for r in D.objections(tool)], ['The name says "适配", "优傲"'])
        self.assertEqual(D.objections(D.listing(sent(name={'en': 'Dremel holder'}))[0], {('name', 'en')}), [])          # somebody at Xilume has typed it and answers for it

    def test_a_blade_without_a_hazard_is_asked_about(self):
        plain = {'what': 'x', 'does': 'Lifts a bag.'}
        for change, words in (({'name': {'en': 'Bread knife'}}, ['Sharp edge']), ({'does': {'en': 'Welds two sheets with a laser.'}}, ['Hot surface', 'Bright light', 'Fire']), ({'name': {'zh': '电磨'}}, ['Rotating part']), ({'name': {'en': 'Bag hook'}}, [])):
            with self.subTest(change):
                self.assertEqual(D.unsaid(D.listing(sent(**{'name': {'en': 'Hook'}, 'does': {'en': 'Lifts a bag.'}, 'card': plain, 'hazards': None, 'working_part': None, **change}))[0])[1], words)
        self.assertEqual(D.unsaid(D.listing(sent(name={'en': 'Bread knife'}))[0]), ([], []))          # the example names its sharp edge
        for none in ({}, {'en': 'None.'}, {'zh': '没有'}, 'none'):          # nobody asks twice
            tool, _ = D.listing(sent(name={'en': 'Bread knife'}, hazards=none))
            self.assertEqual((D.unsaid(tool), tool['hazards'], D.new_page(tool, 'bread-knife', 'TP-2001', DAY).get('hazards'), D.stored(tool)['hazards']), (([], []), {}, None, {}))

    def test_a_language_stands_under_its_own_name(self):
        tool, _ = D.listing(sent(name={'en': '剥线钳'}, does={'zh': 'Strips a cable.'}))
        self.assertEqual((tool['name'], tool['does']), ({'zh': '剥线钳'}, {'en': 'Strips a cable.'}))
        page = D.new_page(tool, 'x-tool', 'TP-2001', DAY)
        self.assertEqual((page['name'], page['does']), ({'en': '', 'zh': '剥线钳'}, {'en': 'Strips a cable.', 'zh': ''}))
        self.assertLessEqual({'name.en', 'does.zh', 'use.zh', 'avoid.zh', 'done.zh', 'fail.zh', 'working.zh'}, {field for field, _ in D.todo(page, tool)})


# ---------------------------------------------------------------- the command
class Refusals(Rooted):
    """Every reason at once, and nothing is written. Without Node.js the 3D file is not looked at, and that is said too."""

    def test_what_is_missing_is_said_all_at_once(self):
        mail = table({'tool_what': 'cable tie holder', 'licence': 'Not decided', 'email': 'someone@example.com'})
        reasons, zh, en = self.refused(['--level 1', '--category', 'No licence is chosen', 'No 3D file'], self.save(mail))
        self.assertEqual((len(reasons), len(zh)), (4, 3))          # the use is ours to choose, and a link is good to have
        held = table({'tool_what': '提袋钩', 'category': 'grip', 'tool_does': '钩住提手', 'mass_g': '', 'licence': 'Not decided'})
        reasons, zh, en = self.refused(['--licence by', '--mass', 'the .glb the maker saved', '--grip', '--name-en'], self.save(held), '--level', '0')
        self.assertEqual((len(reasons), len(zh)), (5, 3))          # the two places and the address are ours to give
        self.refused('Give the mail of the form')

    def test_each_needed_thing_alone(self):
        for change, words, theirs in (({'licence': 'Not decided'}, 'No licence is chosen', '许可'), ({'design': None, 'licence': 'As in repository'}, 'there is no link to it', '没有仓库的链接'), ({'design': 'http://example.com/x'}, '--link https://example.com/x', '链接 http://example.com/x 不是 https 开头的'),
                                      ({'design': 'example.com/x'}, '--link https://example.com/x', '不是 https 开头的'), ({'design': 'my website'}, 'no plain https address', '“my website”不完整'), ({'category': None}, 'No use is chosen', ''), ({'name': {}, 'card': {}}, 'No name is given', '名称')):
            with self.subTest(change):
                reasons, zh, en = self.refused(words, self.save(sent(**change), 'tool.json'), FIX / 'stripper.stl')
                self.assertEqual((len(reasons), [theirs in line for line in zh]), (1 + BLIND, [True] if theirs else []), reasons)
        self.refused('No 3D file: add the STL', self.save(sent(), 'tool.json'))

    def test_who_wants_only_the_description_is_asked_for_nothing(self):
        mail = self.save(table({'tool_what': 'pipette', 'licence': 'Not decided', 'goal': 'Only the ToolIF description'}))
        self.assertEqual([len(part) for part in self.refused('Send them the description', mail)], [1, 0, 0])
        self.refused(['No licence is chosen', 'No 3D file'], mail, '--list')

    def test_a_mass_nobody_can_read_goes_back_to_the_maker(self):
        mail = re.sub(r'(?m)^mass_g\t.*$', 'mass_g\t60-70 g', (FIX / 'hook-mail.txt').read_text(encoding='utf-8')).replace('"mass_kg": 0.065, ', '')
        reasons, zh, en = self.refused('The maker writes "60-70 g" for the mass', self.save(mail), FIX / 'hook.glb', '--name-en', 'practice hook')
        self.assertEqual((len(reasons), '“60-70 g”' in zh[0], '"60-70 g"' in en[0]), (1 + BLIND, True, True))

    def test_what_is_typed_is_as_public_as_the_rest(self):
        mail, stl = self.save(sent(), 'tool.json'), FIX / 'stripper.stl'
        for option, text, words in (('--maker', 'Example, someone@example.com', '--maker holds an email address'), ('--does-en', 'Strips a cable. Call +49 30 0000 0000', '--does-en holds a telephone number'), ('--hazards', 'ask 130 0000 0000', '--hazards holds a telephone number'), ('--maker-link', 'http://example.com', '--maker-link is an address')):
            with self.subTest(option):
                self.refused(words, mail, stl, option, text)

    def test_wrong_options_and_files(self):
        mail, stl = self.save(sent(), 'tool.json'), self.save(as_stl(), 'part.stl')
        for words, args in (('--link is an address', [mail, stl, '--link', 'http://example.com']), ('--mass heavy is no mass', [mail, stl, '--mass', 'heavy']), ('--control brake is no control', [mail, stl, '--control', 'brake']), ('--grip is a place', [mail, stl, '--grip', '1,2']), ('is not there', [mail, self.mail / 'none.stl']), ('is a folder. Give the file in it', [mail, self.mail]), ('can only be opened by Outlook', [self.save(b'x', 'mail.msg'), stl]), ('of one kind', [mail, stl, FIX / 'hook.glb']), ('mail.pdf is no mail and no 3D file', [self.save(b'%PDF-1.7', 'mail.pdf'), stl]),
                            ('is a page of ToolPlace', [mail, stl, '--slug', 'order']), ('folder on Windows', [mail, stl, '--slug', 'con']), ('already the name of a tool in the shop', [mail, stl, '--slug', CATALOG['tools'][0]['slug']]), ('cannot be an address', [mail, stl, '--slug', '../x']), ('nothing to update', [mail, stl, '--update', 'no-such-tool']),
                            ('nothing to take down', ['--remove', 'no-such-tool']), ('nothing to take down', ['--remove', '../designs']), ('No tool was found', [self.save('Hello', 'other.txt'), stl])):
            with self.subTest(words):
                self.refused(words, *args)
        self.refused('Give the English name', self.save(sent(name={'zh': '剥线钳'}, card={}), 'tool.json'), stl)

    def test_a_video_alone_does_not_say_where_the_tool_is_held(self):
        data = json.loads((FIX / 'hook-mail.txt').read_text(encoding='utf-8').split('tool_json\t')[1])
        for key in ('bounds_m', 'grip', 'working_part'):
            del data['description'][key]
        self.refused(['The two places on the model', '/toolplace/publish/scan/'], self.save(data, 'tool.json'), '--video', self.save(b'x', 'clip.mp4'), '--slug', 'practice-hook')

    def test_a_3d_file_that_was_promised_is_asked_for_by_its_name(self):
        """The video gave no model and the page told the maker to attach a 3D file of their own: there is no .glb from the page, and no video."""
        data = json.loads((FIX / 'hook-mail.txt').read_text(encoding='utf-8').split('tool_json\t')[1])
        for key in ('bounds_m', 'grip', 'working_part'):
            del data['description'][key]
        mail = self.save({**data, 'model': {'from': 'file'}}, 'tool.json')
        reasons, zh, en = self.refused(['No 3D file: add the STL', 'where it works. Give --grip'], mail, '--name-en', 'practice hook')
        self.assertEqual((len(reasons), len(zh), len(en)), (2, 1, 1), reasons)
        for line in (zh[0], en[0]):
            self.assertIn('STL', line)
            self.assertNotIn('.glb', line)
        self.assertNotIn('Open the video', ' '.join(str(x) for x in reasons))

    def test_without_node_it_says_what_to_install(self):
        self.refused('Install Node.js 24', FIX / 'stripper-mail.txt', FIX / 'stripper.stl', NODE='', PATH=str(self.mail))

    def test_a_tool_is_not_listed_twice(self):
        fixtures.install(self.root)
        self.refused('is listed already', self.save(sent(), 'tool.json'), self.save(as_stl(), 'part.stl'), '--slug', FULL)

    def test_a_new_picture_needs_the_file_again(self):
        fixtures.install(self.root)
        self.refused('the 3D file is needed once more', '--update', FULL, '--turn', '90')


@MAKES
class Listing(Rooted):
    """From the mail and the 3D file to a complete entry, as docs/TOOLPLACE_LISTING.md has it, without pictures."""

    def test_an_electric_tool(self):
        said = self.done(FIX / 'stripper-mail.txt', FIX / 'stripper.stl')
        folder, page, tool = self.folder('practice-stripper'), self.page('practice-stripper'), read(self.folder('practice-stripper') / 'tool.json')
        self.assertEqual(sorted(p.name for p in folder.iterdir()), ['page.json', 'shape.ply', 'tool.json'])
        self.assertEqual((page['no'], page['status'], page['category'], page['listed'], page['revision'], page['by']['name'], page['licence']['key'], page['price']), ('TP-2001', 'available', 'cut', DAY, 1, 'Example Maker', 'sell', None))
        self.assertEqual((tool['format'], tool['description']['level'], tool['description']['mass_kg'], tool['mount']), (D.FORMAT, 2, 0.42, 'Xilume Basalt'))
        self.assertEqual([round((b - a) * 1000) for a, b in zip(*tool['description']['bounds_m'])], [46, 44, 132])
        self.assertEqual((self.root / 'images/toolplace/tools/practice-stripper.glb').read_bytes()[:4], b'glTF')
        # Chinese is asked for by name and never filled in, except where the form itself has both languages
        self.assertEqual((page['name'], page['does']['zh'], page['use']['zh'], page['fail']['zh'], page['hazards']), ({'en': 'Practice stripper', 'zh': ''}, '', [], '', {'en': 'Sharp edge.', 'zh': '锋利边缘'}))
        for field in ('name.zh', 'does.zh', 'use.zh', 'avoid.zh', 'done.zh', 'fail.zh', 'working.zh'):
            self.assertIn(f'write {field}', said)
        self.assertIn('The site is not built before', said)
        # and nothing in the public folder says where the maker can be reached
        for name, data in files(self.root).items():
            self.assertNotIn(b'maker@example.com', data, name)

    def test_a_place_typed_by_hand_has_to_be_on_the_model(self):
        for typed, words in (('-62,25,-30', 'is a place in metres'), ('0.2,0.01,0', '--grip 0.2,0.01,0 lies outside the model'), ('here', 'is a place in metres')):
            self.refused(words, FIX / 'hook-mail.txt', FIX / 'hook.glb', '--name-en', 'practice hook', '--grip', typed)

    def test_a_tool_without_electricity_from_a_chinese_mail(self):
        said = self.done(FIX / 'hook-mail.txt', FIX / 'hook.glb', '--name-en', 'practice hook', '--grip', '-0.062,0.025,-0.03')
        page, tool = self.page('practice-hook'), read(self.folder('practice-hook') / 'tool.json')
        self.assertEqual((page['name'], page['does'], page['category'], page['licence']), ({'en': 'Practice hook', 'zh': '练习用提袋钩'}, {'en': '', 'zh': '钩住提手把袋子提起来'}, 'grip', {'key': 'by', 'name': 'CC BY 4.0', 'url': 'https://creativecommons.org/licenses/by/4.0/'}))
        self.assertIn('write does.en', said)
        self.assertNotIn('design', page)
        self.assertEqual((tool['mount'], tool['description']['level'], tool['description']['mass_kg'], tool['model']['from']), ('Xilume Lumi', 0, 0.065, 'scan'))
        self.assertEqual(D.size_mm(D.listing(tool)[0]), [167, 114, 25])
        self.assertAlmostEqual(D.reach_mm(D.listing(tool)[0]), 129, delta=2)

    def test_a_bad_one_hears_every_reason_in_words_for_the_maker(self):
        """A brand and a promise in the name, an arm in the line, a link without https, a blade without a hazard, and a web page saved as the 3D file."""
        mail = self.save(sent(name={'en': 'Dremel knife compatible with UR'}, does={'en': 'Cuts meat and everything, fits UR5.'}, design='http://example.com/knife', hazards=None), 'tool.json')
        reasons, zh, en = self.refused([], mail, self.save(b'<!DOCTYPE html><html><body>Sign in</body></html>', 'knife.stl'))
        for theirs, words in ((reasons, ('"compatible", "UR", "Dremel"', '"fits", "UR5"', '--link https://example.com/knife', '--hazards "sharp edge', 'knife.stl is a web page')), (zh, ('名称里有“compatible”、“UR”、“Dremel”', '“fits”、“UR5”', '不是 https 开头的', '没有写明危险', 'knife.stl 是一个网页')),
                              (en, ('The name says "compatible", "UR", "Dremel"', '"fits", "UR5"', 'does not begin with https', 'No hazard is named', 'knife.stl is a web page'))):
            self.assertEqual(([word in line for word, line in zip(words, theirs)], len(theirs)), ([True] * 5, 5), theirs)
        for line in zh + en:
            self.assertNotRegex(line, r'--[a-z]')          # an option says nothing to the maker

    def test_hazards_are_typed_here_after_the_maker_answered(self):
        mail = self.save(sent(name={'en': 'Foam knife'}, hazards=None, **ITS_SIZE), 'tool.json')
        self.done(mail, self.save(as_stl(), 'part.stl'), '--hazards', 'sharp edge, 旋转部件')
        self.assertEqual(self.page('foam-knife')['hazards'], {'en': 'Sharp edge. Rotating part.', 'zh': '锋利边缘，旋转部件'})
        self.done('--update', 'foam-knife', '--hazards', 'none')
        self.assertNotIn('hazards', self.page('foam-knife'))
        self.assertNotIn('hazards', read(self.folder('foam-knife') / 'tool.json'))
        self.assertIn('hazards   none\n', self.done(mail, self.save(as_stl(), 'part.stl'), '--hazards', 'none', '--slug', 'dull-knife'))          # what the refusal says to write is taken
        self.assertNotIn('hazards', self.page('dull-knife'))

    def test_files_by_email_and_a_control_that_was_left_open(self):
        """Both are ways the form offers: no link, and a control with nothing but a name."""
        given = [self.save(sent(**ITS_SIZE, design=None, controls=[{'name': 'speed', 'type': 'level', 'unit': '%', 'min': 0, 'max': 100}, {'name': 'brake'}]), 'tool.json'), self.save(as_stl(), 'part.stl'), '--slug', 'edge-mill']
        self.assertEqual([len(part) for part in self.refused('--control "brake on/off"', *given)], [1, 1, 1])
        said = self.done(*given, '--control', 'brake on/off')
        self.assertIn('Good to have: design', said)
        self.assertNotIn('write design', said)
        self.assertEqual([c['name'] for c in read(self.folder('edge-mill') / 'tool.json')['description']['controls']], ['speed', 'brake'])
        self.done('--update', 'edge-mill', '--control', 'brake 0 5 N')          # the others stay
        there = lambda: [(c['name'], c['type'], c.get('max')) for c in read(self.folder('edge-mill') / 'tool.json')['description']['controls']]
        self.assertEqual(there(), [('speed', 'level', 100), ('brake', 'level', 5)])
        self.done('--update', 'edge-mill', '--control', '转速 0 9000 rpm', '--control', 'Brake on/off')
        self.assertEqual(there(), [('speed', 'level', 100), ('brake', 'on/off', None), ('转速', 'level', 9000)])
        page = read(self.folder('edge-mill') / 'page.json')
        (self.folder('edge-mill') / 'page.json').write_text(json.dumps({**page, 'names': {**page['names'], '转速': 'Spindle speed'}}, ensure_ascii=False), encoding='utf-8')
        self.done('--update', 'edge-mill', '--control', 'spindle speed 0 12000 rpm')          # the name that stands on the page means the same control
        self.assertEqual(there(), [('speed', 'level', 100), ('brake', 'on/off', None), ('转速', 'level', 12000)])

    def test_a_scan_whose_hazards_are_left_open_is_a_note(self):
        """The answer is optional there, so a blade is a hint, and what is typed here comes on the page like that of every other tool."""
        hook = [FIX / 'hook-mail.txt', FIX / 'hook.glb', '--does-en', 'Cuts the string of a bag.']
        said = self.done(*hook, '--name-en', 'String cutter')
        self.assertIn('--hazards "sharp edge"', said)
        self.done(*hook, '--name-en', 'String knife', '--hazards', 'sharp edge')
        self.assertEqual(self.page('string-knife')['hazards'], {'en': 'Sharp edge.', 'zh': '锋利边缘'})
        mail, start = (FIX / 'hook-mail.txt').read_text(encoding='utf-8'), '{"format": "toolplace-listing/2", '
        for k, (answer, kept) in enumerate((('{}', None), ('{"en": "Sharp edge."}', {'en': 'Sharp edge.', 'zh': '锋利边缘'}))):          # answered on the page: nobody asks again
            given = self.save(mail.replace(start, f'{start}"hazards": {answer}, ').encode('utf-8'), 'scan-mail.txt')
            self.assertNotIn('left the hazards open', self.done(given, FIX / 'hook.glb', '--does-en', 'Cuts the string of a bag.', '--name-en', f'Bag cutter {k + 1}'))
            self.assertEqual(self.page(f'bag-cutter-{k + 1}').get('hazards'), kept)

    def test_a_size_that_is_a_guess_is_not_listed(self):
        """32 long may be millimetres or centimetres. Nobody has said it, neither the file nor the form."""
        small = self.save(as_stl([[tuple(tuple(v / 4 for v in p) for p in t) for t in body] for body in BODIES]), 'small.stl')
        words = [small, '--level', '1', '--category', 'inspect', '--name-en', 'Small probe', '--does-en', 'Measures a gap.', '--licence', 'shown', '--link', 'https://example.org/probe']
        said = self.done(*words, '--dry-run')
        self.assertIn('It is listed only with --unit', said)
        shutil.rmtree(re.search(r'The folder (.+?) can be deleted', said).group(1))
        reasons, zh, en = self.refused('The size is a guess', *words)
        self.assertEqual((len(reasons), len(zh)), (1, 1))
        self.done(*words, '--unit', 'mm')
        self.assertEqual(sorted(D.size_mm(D.listing(read(self.folder('small-probe') / 'tool.json'))[0])), [8, 10, 32])

    def test_a_working_part_off_the_model_is_left_out(self):
        """Some count from the lowest point, for example from the end of a cable behind the mount face."""
        given = [self.save(sent(**ITS_SIZE, working_part={'name': 'jaws', 'kind': 'edge', 'at_m': [0, 0, 0.14]}), 'tool.json'), self.save(as_stl(), 'part.stl')]
        self.assertIn('(0,0,0.14) lies outside the model', self.done(*given, '--slug', 'first-one'))
        self.assertEqual(read(self.folder('first-one') / 'tool.json')['description']['working_part'], {'name': 'jaws', 'kind': 'edge'})
        self.refused('Count in metres from the middle of the mount face', *given, '--slug', 'second-one', '--work', '0,0,0.14')
        self.done(*given, '--slug', 'second-one', '--work', '0,0,0.128')
        self.assertEqual(read(self.folder('second-one') / 'tool.json')['description']['working_part']['at_m'], [0, 0, 0.128])
        # three figures typed by hand, and a cable behind the mount face: the form counts all of it to the far end
        given = [self.save(sent(bounds_m=[[-0.02, -0.015, 0], [0.02, 0.015, 0.142]], model=None, working_part={'name': 'jaws', 'kind': 'edge', 'at_m': [0, 0, 0.142]}), 'tool.json'), self.save(as_stl(BODIES + [block((-3, 12, -12), (3, 15, 20))]), 'part.stl')]
        self.assertNotIn('working part', self.done(*given, '--slug', 'third-one', '--unit', 'mm', '--up', 'z'))
        self.assertEqual([read(self.folder('third-one') / 'tool.json')['description'][key] for key in ('bounds_m', 'working_part')], [[[-0.02, -0.015, -0.012], [0.02, 0.015, 0.13]], {'name': 'jaws', 'kind': 'edge', 'at_m': [0, 0, 0.13]}])

    def test_everything_by_options_without_a_mail(self):
        said = self.done(self.save(as_stl(), 'part.stl'), '--level', '1', '--category', 'inspect', '--name-en', 'Depth probe', '--name-zh', '测深探头', '--does-en', 'measures how deep a hole is', '--does-zh', '测量孔有多深。', '--licence', 'own', '--licence-name', 'MIT', '--link', 'https://example.org/probe', '--mass', '180g', '--status', 'soon', '--maker', 'Example Works')
        page = self.page('depth-probe')
        self.assertEqual((page['does'], page['status'], page['by']['name'], page['licence']['name']), ({'en': 'Measures how deep a hole is.', 'zh': '测量孔有多深'}, 'soon', 'Example Works', 'MIT'))
        self.assertEqual(read(self.folder('depth-probe') / 'tool.json')['description']['mass_kg'], 0.18)
        self.assertNotIn('write does', said)
        fixtures.pictures(self.root / 'images/toolplace/tools', 'depth-probe')
        self.assertEqual(D.load(self.folder(''), self.root / 'images/toolplace/tools')[1], [])

    def test_a_trial_changes_nothing(self):
        fixtures.install(self.root)
        before = files(self.root)
        said = self.done(FIX / 'stripper-mail.txt', FIX / 'stripper.stl', '--dry-run')
        self.assertIn('nothing in the repository was changed', said)
        self.assertIn('TP-2004', said)
        self.assertEqual(files(self.root), before)
        shutil.rmtree(re.search(r'The folder (.+?) can be deleted', said).group(1))

    def test_the_wrong_file_is_refused(self):
        self.refused(['is 130 x 40 x 30 mm and the form says 132 x 46 x 44 mm', 'not the same tool'], FIX / 'stripper-mail.txt', self.save(as_stl(), 'part.stl'))
        small = as_stl([[tuple(tuple(v / 10 for v in p) for p in t) for t in body] for body in BODIES])          # the same part, written in centimetres
        for change in ({}, {'model': None}):          # read as millimetres because the form says so, or as inches because that is the likelier size
            reasons, zh, _ = self.refused('the same tool in another unit: --unit cm', self.save(sent(**{**ITS_SIZE, **change}), 'tool.json'), self.save(small, 'small.stl'))
            self.assertEqual((len(reasons), zh), (1, []), reasons)          # nothing to ask the maker
        self.done(self.mail / 'tool.json', self.mail / 'small.stl', '--unit', 'cm', '--slug', 'in-centimetres')
        self.refused('is cut short', FIX / 'stripper-mail.txt', self.save((FIX / 'stripper.stl').read_bytes()[:40000], 'part.stl'))
        self.refused('is a STEP file: export it as STL, OBJ or 3MF first', FIX / 'stripper-mail.txt', self.save(b'ISO-10303-21;\nHEADER;\n', 'part.step'))
        self.done(FIX / 'stripper-mail.txt', self.save(as_stl(), 'part.stl'), '--measure')
        self.assertEqual([round((b - a) * 1000) for a, b in zip(*read(self.folder('practice-stripper') / 'tool.json')['description']['bounds_m'])], [40, 30, 130])
        for k, box in enumerate(([[-23, -22, 0], [23, 22, 132]], [[-0.02, -0.02, -0.13], [0.02, 0.02, 0]])):          # a size that cannot be is one reason and not two, and the same option settles it
            given = [self.save(sent(bounds_m=box, working_part=None), 'odd.json'), self.save(as_stl(), 'part.stl'), '--slug', f'odd-{k}']
            self.assertEqual(len(self.refused('add --measure', *given)[0]), 1)
            self.done(*given, '--measure')

    def test_a_card_that_is_too_long_is_shortened_here(self):
        """Xilume writes the description with the maker, so nobody has to fill in the form again for it."""
        long = {'what': 'stripper', 'does': 'Strips a cable.', 'use': ' '.join(f'Set grip to {k} and wait for the jaw.' for k in range(16)), 'avoid': 'Do not cut a live cable.'}
        said = self.done(self.save(sent(card=long, **ITS_SIZE), 'tool.json'), self.save(as_stl(), 'part.stl'))
        self.assertRegex(said, r'the English lines in page\.json make a card of \d+ bytes, and 512 fit')

    def test_a_place_of_the_form_off_the_model_is_not_listed(self):
        data = json.loads((FIX / 'hook-mail.txt').read_text(encoding='utf-8').split('tool_json\t')[1])
        data['description']['grip']['at_m'] = [0.3, 0.02, 0]
        reasons, *_ = self.refused('The grip of the form (0.3,0.02,0) lies outside the model', self.save(data, 'tool.json'), FIX / 'hook.glb', '--slug', 'practice-hook')
        self.assertRegex(reasons[0], r'hook\.glb reaches from -0\.114\d*,0,-0\.05\d+ to 0\.05\d+,0\.025,0\.05\d+\.')          # in the numbers of the file, which is turned for its picture

    def test_a_new_file_for_a_listed_tool(self):
        fixtures.install(self.root)
        upside = as_stl([[(a[:2] + (-a[2],), c[:2] + (-c[2],), b[:2] + (-b[2],)) for a, b, c in body] for body in BODIES])          # the same part, drawn hanging down
        share = self.root / 'images/toolplace/share'
        share.mkdir(parents=True)
        for name in (f'{FULL}.jpg', f'{FULL}-zh.jpg', f'{LEAST}.jpg'):
            (share / name).write_bytes(b'x')
        said = self.done('--update', FULL, self.save(upside, 'part.stl'), '--up', '-z')
        self.assertIn('mount face +z', said)
        self.assertEqual([p for p in files(self.root / 'images/toolplace') if FULL in p], [f'tools/{FULL}.glb'])          # no picture of the model before stays beside the new one
        self.assertIn(f'{FULL}.webp, {FULL}-s.webp, {FULL}-turn.webp are missing in images/toolplace/tools/. Run: node scripts/scan/cover.cjs', said)
        self.assertTrue((share / f'{LEAST}.jpg').is_file())
        self.assertEqual(self.page(FULL).pop('picture'), {'up': '-z'})          # remembered for the next file
        tool = read(self.folder(FULL) / 'tool.json')
        self.assertEqual([round((b - a) * 1000) for a, b in zip(*tool['description']['bounds_m'])], [40, 30, 130])
        self.assertEqual(tool['description']['mass_kg'], 0.42)
        self.assertEqual({k: v for k, v in self.page(FULL).items() if k != 'picture'}, read(FIX / FULL / 'page.json'))

    def test_a_longer_model_takes_its_working_part_along_and_other_places_are_asked_for(self):
        """A robot goes to the working part of tool.json. On a part that grew it must not stay inside the new model."""
        fixtures.install(self.root)
        file = self.folder(FULL) / 'tool.json'
        place = lambda: (lambda d: (d['working_part']['at_m'], d['bounds_m'][1][2], d['centre_of_mass_m']))(read(file)['description'])
        (_, _, before), end, _ = place()
        self.assertAlmostEqual(before, end, places=3)          # the example works with its far end
        longer = as_stl([[tuple((x, y, z * 1.1) for x, y, z in corner) for corner in body] for body in BODIES])
        said = self.done('--update', FULL, self.save(longer, 'part.stl'))
        (_, _, after), end, _ = place()
        self.assertEqual((round(after, 3), round(end, 3)), (0.143, 0.143))
        self.assertIn('The working part was the far end of the model before', said)
        self.assertIn('is still the one of the file before', said)          # the balance point: nobody can work it out
        said = self.done('--update', FULL, self.save(longer, 'part.stl'), '--work', '0,0,0.1')
        self.assertEqual(place()[0], [0, 0, 0.1])
        self.assertNotIn('The working part', said)
        said = self.done('--update', FULL, self.save(longer, 'part.stl'))
        self.assertEqual(place()[0], [0, 0, 0.1])
        self.assertIn('The working part (0,0,0.1) is still the one of the file before', said)

    def test_a_new_scan_keeps_the_mass_and_asks_for_the_two_places(self):
        fixtures.install(self.root)
        reasons, zh, en = self.refused('The two places on the model are missing', '--update', HELD, FIX / 'hook.glb')          # they belong to the model of before
        self.assertRegex(reasons[0], r'In metres hook\.glb reaches from -0\.\d+,0,-0\.\d+ to 0\.\d+,0\.025,0\.\d+\.$')          # so that somebody can count to them
        self.assertEqual((len(reasons), zh), (1, []))
        self.done('--update', HELD, FIX / 'hook.glb', '--grip', '-0.062,0.025,-0.03', '--work', '0.05,0.01,0.03')
        self.assertEqual(read(self.folder(HELD) / 'tool.json')['description']['mass_kg'], 0.065)


class Changing(Rooted):
    """Changing and taking down. No model is made, so this runs without Node.js."""

    def setUp(self):
        super().setUp()
        fixtures.install(self.root)

    def public(self, slug):
        """As if the site had been built with it."""
        d = D.load_design(self.folder(slug), self.root / 'images/toolplace/tools')
        self.assertEqual(d['problems'], [])
        folder = self.root / 'toolplace' / slug
        folder.mkdir(parents=True, exist_ok=True)
        (folder / 'tool.json').write_text(json.dumps(D.public_listing(d), ensure_ascii=False), encoding='utf-8')
        shutil.copyfile(self.folder(slug) / 'shape.ply', folder / 'shape.ply')

    def test_the_revision_counts_what_a_robot_can_read(self):
        self.done('--update', FULL, '--mass', '0.5')
        self.assertEqual((self.page(FULL)['revision'], self.page(FULL)['changed']), (1, '2027-01-15'))          # it is not on the site yet
        self.public(FULL)
        self.done('--update', FULL, '--mass', '500g')
        self.assertEqual((self.page(FULL)['revision'], self.page(FULL)['changed']), (1, '2027-01-15'))          # the same mass
        self.done('--update', FULL, '--mass', '510g')
        self.assertEqual((self.page(FULL)['revision'], self.page(FULL)['changed']), (2, DAY))
        self.done('--update', FULL, '--mass', '520g')
        self.assertEqual(self.page(FULL)['revision'], 2)          # once per version that was on the site

    def test_words_written_by_hand_stay(self):
        page = self.page(FULL)
        page['does']['en'], page['words'] = 'Takes the insulation off the end of a cable.', 'my|own|words'
        (self.folder(FULL) / 'page.json').write_text(json.dumps(page, ensure_ascii=False), encoding='utf-8')
        card = {**sent()['description']['card'], 'what': 'cable stripper', 'does': 'Removes the jacket.', 'fail': 'The jacket stays on: turn the cable and start again.'}
        said = self.done('--update', FULL, self.save(sent(name={'en': 'cable stripper'}, card=card, does={'en': 'Removes the jacket.'}, category='heat'), 'tool.json'))
        after = self.page(FULL)
        self.assertEqual((after['does']['en'], after['words'], after['category'], after['name']), (page['does']['en'], 'my|own|words', 'heat', page['name']))
        self.assertIn('page.json keeps yours', said)
        self.assertEqual(after['fail']['en'], 'The jacket stays on: turn the cable and start again.')
        self.assertIn('Read fail.zh again', said)

    def test_taking_down_keeps_the_number_and_one_line(self):
        self.public(FULL)
        share = self.root / 'images/toolplace/share'
        share.mkdir(parents=True)
        for name in (f'{FULL}.jpg', f'{FULL}-zh.jpg', 'other.jpg'):
            (share / name).write_bytes(b'x')
        before = files(self.root)
        self.assertIn('nothing was deleted', self.done('--remove', FULL, '--dry-run'))
        self.assertEqual(files(self.root), before)
        self.done('--remove', FULL)
        left = files(self.root)
        self.assertEqual([p for p in left if FULL in p and not p.startswith('toolplace/')], [])
        self.assertIn('images/toolplace/share/other.jpg', left)
        self.assertEqual(D.removed(self.folder('')), [{'slug': FULL, 'name': {'en': 'Cable stripper', 'zh': '剥线钳'}, 'no': 'TP-2001', 'date': DAY}])
        self.assertIn('was taken down', D.taken(FULL, self.folder('')))
        self.assertEqual(D.next_no(self.folder('')), 'TP-2004')

    def test_a_tool_that_was_never_on_the_site_leaves_its_number_only(self):
        self.done('--remove', LEAST)
        self.assertEqual(D.records(self.folder('')), [{'no': 'TP-2003', 'date': DAY}])
        self.assertEqual((D.removed(self.folder('')), D.taken(LEAST, self.folder('')), D.next_no(self.folder(''))), ([], '', 'TP-2004'))


class Numbers(Rooted):
    def test_only_a_page_of_toolplace_blocks_an_address(self):
        self.assertIn('is a page of ToolPlace', D.taken('order', self.root))
        self.assertEqual((D.taken('practice-stripper', self.root), D.taken('practice-hook', self.root)), ('', ''))          # the examples of the procedure are always free

    def test_the_address_that_is_named_instead_is_free(self):
        folder = fixtures.install(self.root)
        (folder / 'removed.json').write_text(json.dumps([{'slug': slug, 'no': no, 'name': {'en': 'Bag hook', 'zh': '提袋钩'}, 'date': DAY} for slug, no in (('bag-hook', 'TP-2004'), ('bag-hook-2', 'TP-2005'))]), encoding='utf-8')
        long = 'a-very-long-name-for-one-little-tool-abc'
        (folder / long).mkdir()
        for slug, other in (('bag-hook', 'bag-hook-3'), (FULL, f'{FULL}-2'), ('order', 'order-tool'), ('con', 'con-tool'), (CATALOG['tools'][0]['slug'], f'{CATALOG["tools"][0]["slug"]}-by-maker'), (long, 'a-very-long-name-for-one-little-tool-a-2')):
            named = re.search(r'--slug (\S+)$', D.taken(slug, folder)).group(1)
            self.assertEqual((named, D.taken(named, folder)), (other, ''))

    def test_the_range_is_never_that_of_the_catalogue(self):
        self.assertTrue(all(int(tool['no'][3:]) < D.FIRST_NO for tool in CATALOG['tools']))
        self.assertEqual(D.next_no(self.root), 'TP-2001')

    def test_a_number_given_twice_stops_the_build(self):
        folder = fixtures.install(self.root)
        self.assertEqual([self.page(slug)['no'] for slug in fixtures.SLUGS], ['TP-2001', 'TP-2002', 'TP-2003'])
        page = self.page(HELD)
        for change, words in (({'no': 'TP-2001'}, 'TP-2001 was given to'), ({'no': 'TP-1001'}, 'from TP-2001 on')):
            (folder / HELD / 'page.json').write_text(json.dumps({**page, **change}), encoding='utf-8')
            self.assertIn(words, ' '.join(D.load(folder, self.root / 'images/toolplace/tools')[1]))
        (folder / HELD / 'page.json').write_text(json.dumps(page), encoding='utf-8')
        (folder / 'removed.json').write_text(json.dumps([{'no': 'TP-2002', 'date': DAY}]), encoding='utf-8')
        self.assertIn('TP-2002 was given to a tool that was taken down', ' '.join(D.load(folder, self.root / 'images/toolplace/tools')[1]))

    def test_a_damaged_list_of_removed_tools_stops_the_build(self):
        folder = fixtures.install(self.root)
        self.assertEqual(D.records(folder), [])
        for text in ('[{"no": "TP-2004", }]', '<<<<<<< HEAD', '{"no": "TP-2004"}'):          # read as empty, TP-2004 would be given a second time
            (folder / 'removed.json').write_text(text, encoding='utf-8')
            with self.assertRaises(SystemExit) as stop:
                D.next_no(folder)
            self.assertIn('removed.json is damaged', str(stop.exception))


# ---------------------------------------------------------------- a folder, and what the shop makes of it
class Folder(Rooted):
    """A folder is complete, or the site is not built and somebody is told why."""

    def problems(self, slug=FULL):
        return D.load_design(self.folder(slug), self.root / 'images/toolplace/tools')['problems']

    def test_the_examples_are_complete(self):
        folder = fixtures.install(self.root)
        found, problems = D.load(folder, self.root / 'images/toolplace/tools')
        self.assertEqual((problems, [d['slug'] for d in found], [d['level'] for d in found]), ([], [FULL, HELD, LEAST], [2, 0, 1]))

    def test_what_stops_the_build(self):
        fixtures.install(self.root)
        path, page = self.folder(FULL) / 'page.json', self.page(FULL)
        for change, words in (({'name': {'en': 'Cable stripper', 'zh': ''}}, 'write name.zh'), ({'does': {**page['does'], 'zh': '剥线。'}}, 'does.zh in page.json ends with 。'), ({'does': {**page['does'], 'en': 'Strips a cable'}}, 'one full stop'), ({'does': {**page['does'], 'en': 'Fits every arm.'}}, 'says "Fits"'),
                              ({'name': {**page['name'], 'zh': '适配剥线钳'}}, 'says "适配"'), ({'use': {**page['use'], 'zh': page['use']['zh'][:2]}}, 'write use.zh'), ({'words': 'stripper|someone@example.com'}, 'holds an email address'), ({'by': {'name': 'Example 130 0000 0000', 'url': ''}}, 'holds a telephone number'),
                              ({'by': {'name': 'Example', 'url': 'http://example.com'}}, 'by.url'), ({'licence': {'key': 'free', 'name': '', 'url': ''}}, 'without a licence'), ({'design': 'http://example.com/x'}, 'write design'), ({'design': '', 'licence': {'key': 'own', 'name': 'MIT', 'url': ''}}, 'write design'), ({'category': 'garden'}, '"category"'), ({'status': 'planned'}, '"status"'), ({'changed': '2027-13-01'}, '"changed"'), ({'revision': 0}, '"revision"'),
                              ({'price': {'usd': 90}}, '"price"'), ({'slug': 'other'}, '"slug"'), ({'use': {'en': ['Press. ' * 90], 'zh': ['按' * 300]}}, '512 fit'), ({'no': 7}, 'item number')):
            with self.subTest(words):
                path.write_text(json.dumps({**page, **change}, ensure_ascii=False), encoding='utf-8')
                self.assertIn(words, ' '.join(self.problems()))
        path.write_text('{', encoding='utf-8')
        self.assertIn('cannot be read', ' '.join(self.problems()))

    def test_the_words_that_our_own_tools_have_are_asked_for_too(self):
        """The two places of a tool in Lumi, and a control or a reading whose name is not a common one. Else the page of a maker's tool has fewer rows, or English in Chinese."""
        fixtures.install(self.root)
        page = self.page(HELD)
        for change, words in (({'grip': {'en': '', 'zh': ''}}, ['write grip.en and grip.zh']), ({'grip': None, 'working': None}, ['write grip.en and grip.zh', 'write working.en and working.zh']), ({'working': {'en': 'The hook', 'zh': ''}}, ['write working.zh'])):
            (self.folder(HELD) / 'page.json').write_text(json.dumps({**page, **change}), encoding='utf-8')
            found = self.problems(HELD)
            self.assertEqual((len(found), [w for w in words if w not in ' '.join(found)]), (len(words), []), found)
        page = self.page(FULL)
        (self.folder(FULL) / 'page.json').write_text(json.dumps({**page, 'names': {}}), encoding='utf-8')
        self.assertEqual([p.split(' in page.json')[0] for p in self.problems()], [f'{FULL}: write names.jaw_opening'])          # and not for the names that many tools share
        self.assertEqual([name for name, word in D.SHARED.items() if not D.CJK.search(word) or not re.fullmatch('[a-z]+(_[a-z]+)*', name)], [])
        self.assertEqual((len({*D.SHARED.values()}), [word for word in [*D.ENGLISH.values(), *D.UNITS.values()] if D.CJK.search(word)]), (len(D.SHARED), []))

    def test_every_control_has_a_name_of_its_own_in_the_style_of_ours(self):
        tool, notes = D.listing(sent(controls=[{'name': 'Motor speed', 'type': 'level', 'max': 100}, {'name': 'motor_speed', 'type': 'on/off'}, {'name': '转速', 'type': 'level', 'max': 9}, {'name': '速度', 'type': 'level', 'max': 9}],
                                     readings=[{'name': 'On Time', 'unit': 's'}, {'name': 'on time', 'unit': 'min'}]))
        self.assertEqual(([a['name'] for a in tool['act']], tool['obs']), (['motor_speed', '转速', '速度'], [{'name': 'on_time', 'unit': 's'}]))
        self.assertEqual([note[:note.index(', and a robot')] for note in notes if 'cannot tell them apart' in note], ['Two controls are called "motor_speed"', 'Two readings are called "on_time"'])
        page = D.new_page(tool, 'new-tool', 'TP-2001', DAY)
        self.assertEqual(page['names'], {'motor_speed': '', '转速': 'speed', '速度': 'speed'})
        names = lambda: [(field, what.split(':')[0]) for field, what in D.todo(page, tool) if field.startswith('names.')]
        self.assertEqual(names(), [('names.motor_speed', '"motor speed" in Chinese, for the table of controls and readings'), ('names.速度', 'another English name for "速度"')])
        page['names'].update(motor_speed='电机转速', 速度='Feed speed')
        self.assertEqual((names(), D.robot_name('速度', page['names'])), ([], 'feed_speed'))

    def test_a_maker_who_writes_chinese_reaches_a_robot_in_english(self):
        """The form says 可以写中文，我们会译成英文: names of controls and readings, their units and the working part."""
        fixtures.install(self.root)
        path, page, tool = self.folder(FULL), self.page(FULL), read(self.folder(FULL) / 'tool.json')
        tool['description'].update(controls=[{'name': '转速', 'type': 'level', 'unit': '转/分', 'max': 24000}, {'name': '冷却风', 'type': 'on/off'}], readings=[{'name': '电机电流', 'unit': '安'}, {'name': '磨损', 'unit': '成'}], working_part={'name': '铣刀', 'kind': 'point'})
        (path / 'tool.json').write_text(json.dumps(tool, ensure_ascii=False), encoding='utf-8')
        said, notes = D.listing(tool)
        new = D.new_page(said, FULL, 'TP-2001', DAY)
        self.assertEqual((new['names'], new['working']), ({'转速': 'speed', '冷却风': '', '电机电流': 'motor_current', '磨损': ''}, {'en': '', 'zh': '铣刀'}))
        self.assertIn('The unit "成" of "磨损" has no sign here', ' '.join(notes))
        write = lambda names, working: (path / 'page.json').write_text(json.dumps({**page, 'names': names, 'working': working}, ensure_ascii=False), encoding='utf-8')
        write(new['names'], new['working'])
        self.assertEqual([p.split(' in page.json')[0] for p in self.problems()], [f'{FULL}: write {field}' for field in ('working.en', 'names.冷却风', 'names.磨损')])
        write({**new['names'], '冷却风': '风扇', '磨损': 'wear'}, {'en': 'cutter', 'zh': '铣刀'})
        self.assertEqual([p.split(': "')[0] for p in self.problems()], [f'{FULL}: write names.冷却风 in page.json'])          # the same language twice helps nobody
        write({**new['names'], '冷却风': 'Cooling air', '磨损': 'wear'}, {'en': 'cutter', 'zh': '铣刀'})
        self.assertEqual(self.problems(), [])
        d = D.load_design(path, self.root / 'images/toolplace/tools')
        self.assertEqual({x['name']: (x['label'], x.get('unit')) for x in D.spec(d)['act'] + D.spec(d)['obs']},
                         {'speed': ({'en': 'Speed', 'zh': '转速'}, 'rpm'), 'cooling_air': ({'en': 'Cooling air', 'zh': '冷却风'}, None), 'motor_current': ({'en': 'Motor current', 'zh': '电机电流'}, 'A'), 'wear': ({'en': 'Wear', 'zh': '磨损'}, None)})
        self.assertNotRegex(json.dumps(D.public_listing(d)['description'], ensure_ascii=False), D.CJK)

    def test_a_picture_that_is_missing_or_not_like_the_others(self):
        fixtures.install(self.root)
        cover = self.root / f'images/toolplace/tools/{FULL}.webp'
        for data, words in ((fixtures.webp(1200, 1200), '1000 x 1000 px'), (b'\x89PNG\r\n', 'not a WebP'), (None, 'is missing')):
            cover.unlink() if data is None else cover.write_bytes(data)
            self.assertIn(words, ' '.join(self.problems()))
        (self.root / f'images/toolplace/tools/{HELD}.glb').write_bytes(b'glTF' + bytes(900001))
        self.assertIn('at most 900 KB', ' '.join(self.problems(HELD)))

    def test_points_and_box_belong_together(self):
        fixtures.install(self.root)
        shutil.copyfile(self.folder(HELD) / 'shape.ply', self.folder(FULL) / 'shape.ply')
        self.assertIn('do not describe the same thing', ' '.join(self.problems()))
        (self.folder(FULL) / 'shape.ply').write_bytes((self.folder(HELD) / 'shape.ply').read_bytes()[:3000])
        self.assertIn('ends before its points do', ' '.join(self.problems()))
        (self.folder(FULL) / 'shape.ply').unlink()
        self.assertIn('shape.ply is missing', ' '.join(self.problems()))


class Shop(unittest.TestCase):
    """The records and public files of the examples, made by scripts/toolplace/data.py in a copy."""
    DUMP = '''import json, sys
sys.path.insert(0, 'scripts')
from toolplace import data
print(json.dumps({'tools': [{k: v for k, v in t.items() if k != 'design'} for t in data.TOOLS], 'keys': [sorted(t) for t in data.TOOLS], 'kb': data.FILE_KB, 'removed': data.designs.removed()}))'''

    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.site = Path(cls.temp.name)
        for name in ('scripts/toolplace/__init__.py', 'scripts/toolplace/data.py', 'scripts/toolplace/designs.py', 'scripts/toolplace/catalog.json', 'toolif/tools.js', 'toolif/shapes.js'):
            (cls.site / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / name, cls.site / name)
        fixtures.install(cls.site)
        cls.made = json.loads(cls.build(cls.site).stdout)
        cls.tools = {t['slug']: t for t in cls.made['tools']}

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    @classmethod
    def build(cls, site, good=True):
        run = subprocess.run([sys.executable, '-X', 'utf8', '-c', cls.DUMP], cwd=site, capture_output=True, text=True, encoding='utf-8')
        if good and run.returncode:
            raise AssertionError(run.stdout + run.stderr)
        return run

    def test_a_tool_of_somebody_else_has_the_same_fields_as_ours(self):
        for slug, keys in zip(self.tools, self.made['keys']):
            self.assertEqual(keys, self.made['keys'][0], slug)
        self.assertEqual(list(self.tools)[-3:], [FULL, HELD, LEAST])          # behind the catalogue, in the order of the numbers

    def test_the_electric_one(self):
        t = self.tools[FULL]
        self.assertEqual((t['base'], t['holder'], t['level'], t['mass_kg'], t['size_mm'], t['supply_v'], t['amps'], t['limits'], t['reach_mm'], t['model_from'], t['maker']), ('basalt', None, 2, 0.42, [46, 44, 132], 24, 1.2, {'press_n': [0, 10]}, None, 'file', 'Example Maker'))
        self.assertEqual((t['link'], t['licence']), ({'url': 'https://example.com/example-maker/cable-stripper', 'host': 'example.com'}, {'key': 'sell', 'name': 'CERN-OHL-P-2.0', 'url': 'https://example.com/example-maker/cable-stripper/LICENCE', 'en': 'Anyone may build and sell this tool.', 'zh': '任何人都可以制作和销售这把工具'}))
        self.assertEqual((t['page'], t['listing'], t['shape'], t['points']), (f'/toolplace/{FULL}/', f'/toolplace/{FULL}/tool.json', f'/toolplace/{FULL}/shape.ply', D.read_ply((FIX / FULL / 'shape.ply').read_bytes())['points']))
        self.assertEqual(sorted(t['spec']), ['act', 'bbox', 'card', 'hazards', 'label', 'level', 'mass', 'obs', 'site'])
        self.assertEqual(t['spec']['site'], {'name': 'jaws', 'kind': 'edge', 'press': [0, 10]})          # no place on the tool: the height of the tool module is not published
        self.assertEqual(t['hazards'], t['spec']['hazards'])
        self.assertEqual({x['name']: x['label']['zh'] for x in t['spec']['act'] + t['spec']['obs']}, {'grip': '夹紧', 'jaw_opening': '钳口开度'})
        self.assertNotIn('label', json.dumps(read(self.site / f'toolplace/{FULL}/tool.json')))          # a robot reads the names
        self.assertLessEqual(sum(len(v.encode()) for v in t['spec']['card'].values()), D.CARD_BYTES)
        self.assertEqual(t['spec']['card']['use'], ' '.join(t['use']['en']))

    def test_the_one_without_electricity(self):
        t = self.tools[HELD]
        self.assertEqual((t['base'], t['holder'], t['level'], t['mass_kg'], t['size_mm'], t['spec'], t['supply_v'], t['link'], t['model_from'], t['maker'], t['by']), ('basalt', 'lumi', 0, 0.065, [167, 114, 25], None, None, None, 'scan', None, {'name': None, 'url': None}))
        self.assertAlmostEqual(t['reach_mm'], 129, delta=2)
        self.assertEqual((t['grip'], t['working']), ({'en': 'The handle', 'zh': '手柄'}, {'en': 'The inside of the hook', 'zh': '钩子内侧'}))          # as on every tool of ours in Lumi
        self.assertEqual(t['licence']['key'], 'by')

    def test_every_tool_says_its_hazards_in_one_place(self):
        """Also one without electricity, which has no spec."""
        self.assertTrue(all(t['hazards'] is None or set(t['hazards']) == {'en', 'zh'} for t in self.tools.values()))
        self.assertIsNone(self.tools[HELD]['hazards'])
        self.assertEqual([t['slug'] for t in self.tools.values() if t['spec'] and t['spec'].get('hazards') != t['hazards'] and t['hazards']], [])
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder) / 'site'
            shutil.copytree(self.site, site)
            path = site / f'scripts/toolplace/designs/{HELD}/page.json'
            path.write_text(json.dumps({**read(path), 'hazards': {'en': 'Sharp edge.', 'zh': '锋利边缘'}}), encoding='utf-8')
            made = json.loads(self.build(site).stdout)
            self.assertEqual(next(t['hazards'] for t in made['tools'] if t['slug'] == HELD), {'en': 'Sharp edge.', 'zh': '锋利边缘'})
            self.assertEqual(read(site / f'toolplace/{HELD}/tool.json')['hazards'], {'en': 'Sharp edge.', 'zh': '锋利边缘'})

    def test_what_the_card_calls_the_tool_is_the_name_we_chose(self):
        """The maker's own word for it, with a brand or a promise in it, does not reach the robot by the back door."""
        with tempfile.TemporaryDirectory() as folder:
            fixtures.install(folder)
            path = Path(folder) / 'scripts/toolplace/designs' / FULL
            tool = read(path / 'tool.json')
            tool['description']['card']['what'] = 'Dremel stripper compatible with UR'
            (path / 'tool.json').write_text(json.dumps(tool), encoding='utf-8')
            public = json.dumps(D.public_listing(D.load_design(path, Path(folder) / 'images/toolplace/tools')))
        self.assertNotRegex(public, 'Dremel|compatible')

    def test_what_is_not_known_is_none(self):
        t = self.tools[LEAST]
        self.assertEqual({k: t[k] for k in ('mass_kg', 'amps', 'limits', 'use', 'avoid', 'done', 'fail', 'working', 'grip', 'price', 'key', 'data')}, dict.fromkeys(('mass_kg', 'amps', 'limits', 'use', 'avoid', 'done', 'fail', 'working', 'grip', 'price', 'key', 'data')))
        self.assertNotIn('mass', t['spec'])

    def test_no_word_says_more_than_xilume_knows(self):
        for slug in fixtures.SLUGS:
            self.assertNotRegex(json.dumps(self.tools[slug], ensure_ascii=False), NEVER)
        for _, english, chinese in D.LICENCES.values():
            self.assertNotRegex(english + chinese, NEVER)

    def test_the_public_files(self):
        lines = {t['id']: t for t in read(self.site / 'toolplace/catalog.json')['tools']}
        for slug in fixtures.SLUGS:
            with self.subTest(slug):
                folder, t = self.site / 'toolplace' / slug, self.tools[slug]
                tool = read(folder / 'tool.json')
                self.assertEqual((tool['format'], tool['id'], tool['no'], tool['name'], tool['does'], tool['category'], tool['page']), (D.FORMAT, slug, t['no'], t['name'], t['does'], t['category'], f'https://xilume.co/toolplace/{slug}/'))
                self.assertIn('origin', tool['frame'])
                self.assertEqual(tool['licence']['key'], t['licence']['key'])
                self.assertEqual((folder / 'shape.ply').read_bytes(), (FIX / slug / 'shape.ply').read_bytes())
                self.assertTrue((folder / 'design.marker').is_file())
                self.assertEqual((lines[slug]['no'], lines[slug]['mass_kg'], lines[slug]['size_mm'], lines[slug]['by']), (t['no'], t['mass_kg'], t['size_mm'], t['by']))
                self.assertEqual(D.private(json.dumps({k: v for k, v in tool.items() if k not in ('design', 'page', 'shape')}, ensure_ascii=False)), [])
                self.assertIn(slug, self.made['kb'])
        self.assertEqual([sorted(line) for line in lines.values()].count(sorted(lines[FULL])), len(lines))

    def test_one_of_our_own_becomes_real_only_with_its_figures(self):
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder) / 'site'
            shutil.copytree(self.site, site)
            path = site / 'scripts/toolplace/catalog.json'
            catalog = read(path)
            tool = next(t for t in catalog['tools'] if t['level'] == 0 and t['status'] == 'planned')
            for change, words in (({'mass_kg': 0.085}, 'for a tool of level 0 that exists'), ({'status': 'soon'}, 'says who provides it'), ({'status': 'soon', 'by': 'xilume'}, 'weighed and measured')):
                path.write_text(json.dumps({**catalog, 'tools': [{**t, **change} if t is tool else t for t in catalog['tools']]}), encoding='utf-8')
                run = self.build(site, good=False)
                self.assertEqual((run.returncode, words in run.stderr), (1, True), run.stderr)
            electric = next(t for t in catalog['tools'] if t['level'] == 2 and t['status'] == 'planned')
            path.write_text(json.dumps({**catalog, 'tools': [{**t, 'status': 'soon', 'by': 'xilume'} if t is electric else t for t in catalog['tools']]}), encoding='utf-8')
            self.assertIn('name them with "key"', self.build(site, good=False).stderr)
            tool.update(status='available', by='xilume', mass_kg=0.085, size_mm=[320, 82, 38], reach_mm=268)
            path.write_text(json.dumps(catalog), encoding='utf-8')
            made = json.loads(self.build(site).stdout)
            t = next(t for t in made['tools'] if t['slug'] == tool['slug'])
            self.assertEqual((t['mass_kg'], t['size_mm'], t['reach_mm'], t['maker'], t['status'], t['no']), (0.085, [320, 82, 38], 268, 'Xilume', 'available', tool['no']))
            self.assertEqual(len({tuple(keys) for keys in made['keys']}), 1)

    def test_an_unfinished_tool_stops_the_build_and_one_taken_down_leaves_its_line(self):
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder) / 'site'
            shutil.copytree(self.site, site)
            page = read(site / f'scripts/toolplace/designs/{LEAST}/page.json')
            page['does']['zh'], page['name']['en'] = '', 'Scraper <img src=x>'
            (site / f'scripts/toolplace/designs/{LEAST}/page.json').write_text(json.dumps(page), encoding='utf-8')
            run = self.build(site, good=False)
            self.assertEqual(run.returncode, 1)
            self.assertIn(f'{LEAST}: write does.zh', run.stderr)
            run = subprocess.run([sys.executable, str(ROOT / 'scripts/add-design.py'), '--remove', LEAST, '--root', str(site), '--date', DAY], capture_output=True, text=True, encoding='utf-8')
            self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
            made = json.loads(self.build(site).stdout)
            self.assertNotIn(LEAST, [t['slug'] for t in made['tools']])
            self.assertEqual([(r['slug'], r['no'], r['date']) for r in made['removed']], [(LEAST, 'TP-2003', DAY)])
            for name in ('core.py', 'design.py'):          # and its address says so
                shutil.copyfile(ROOT / 'scripts/toolplace' / name, site / 'scripts/toolplace' / name)
            run = subprocess.run([sys.executable, '-X', 'utf8', '-c', "import sys; sys.path.insert(0, 'scripts')\nfrom toolplace.core import Lang\nfrom toolplace.design import design\nfor zh in (False, True): design(Lang(zh))"], cwd=site, capture_output=True, text=True, encoding='utf-8')
            self.assertEqual(run.returncode, 0, run.stderr)
            for start, title in (('', 'Scraper &lt;img src=x&gt; was taken down'), ('zh-cn/', f'{page["name"]["zh"]}已下架')):
                html = (site / f'{start}toolplace/{LEAST}/index.html').read_text(encoding='utf-8')
                self.assertEqual((re.findall(r'<h1[^>]*>(.*?)</h1>', html), 'content="noindex, follow"' in html, '<img src=x>' in html), ([title], True, False))


# ---------------------------------------------------------------- the model
@MAKES
class Model(unittest.TestCase):
    """scripts/scan/bring.cjs: any 3D file of a maker becomes the .glb of the standard."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.folder = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def bring(self, data, name, *options):
        (self.folder / name).write_bytes(data)
        run = subprocess.run([NODE, str(ROOT / 'scripts/scan/bring.cjs'), str(self.folder / name), '--slug', 'part', '--out', str(self.folder), '--no-pictures', '--report', str(self.folder / 'report.json'), *options], capture_output=True, text=True, encoding='utf-8')
        self.assertNotIn('    at ', run.stderr)
        return run, read(self.folder / 'report.json')

    def model(self):
        """What is in the .glb: (JSON, least corner, greatest corner, triangles)."""
        data = (self.folder / 'part.glb').read_bytes()
        self.assertEqual((data[:4], struct.unpack('<I', data[8:12])[0]), (b'glTF', len(data)))
        self.assertLessEqual(len(data), 900000)
        text = json.loads(data[20:20 + struct.unpack('<I', data[12:16])[0]])
        parts = [p for mesh in text['meshes'] for p in mesh['primitives']]
        places = [text['accessors'][p['attributes']['POSITION']] for p in parts]
        return text, [min(p['min'][k] for p in places) for k in range(3)], [max(p['max'][k] for p in places) for k in range(3)], sum(text['accessors'][p['indices']]['count'] // 3 for p in parts)

    def test_five_kinds_of_file_give_the_same_tool(self):
        for name, data in (('part.stl', as_stl()), ('part.obj', as_obj()), ('part.3mf', as_3mf()), ('part.ply', as_ply()), ('small.glb', as_glb())):
            with self.subTest(name):
                run, report = self.bring(data, name)
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertEqual([round(v) for v in report['size_mm']], [40, 30, 130])
                text, low, high, triangles = self.model()
                self.assertAlmostEqual(low[1], 0, delta=0.0002)          # it stands on the paper
                self.assertGreater(high[1], 0.13)          # with the tool module under it
                self.assertLess(max(abs(low[0] + high[0]), abs(low[2] + high[2])), 0.03)          # in the middle of the sheet
                self.assertLessEqual(triangles, 60000)
                self.assertGreater(len({tuple(m['pbrMetallicRoughness']['baseColorFactor']) for m in text['materials']}), 2)          # not one grey

    def test_a_scan_stays_as_it_was_filmed_with_its_picture(self):
        run, report = self.bring((FIX / 'hook.glb').read_bytes(), 'hook.glb', '--level', '0')
        self.assertEqual((run.returncode, report['how'], report['scan'], report['unit']), (0, 'sheet', True, 'm'), run.stderr)
        text, low, high, _ = self.model()
        self.assertEqual([round((b - a) * 1000) for a, b in zip(low, high)], [167, 25, 114])
        self.assertEqual(len(text['images']), 1)
        self.assertTrue(any('baseColorTexture' in m['pbrMetallicRoughness'] for m in text['materials']))

    def test_what_a_person_says_wins(self):
        for options, size in ((['--unit', 'cm'], [400, 300, 1300]), (['--unit', 'in', '--scale', '0.1'], [102, 76, 330]), (['--up', 'x'], [30, 130, 40])):
            with self.subTest(options):
                run, report = self.bring(as_stl(), 'part.stl', *options)
                if max(size) > 1000:
                    self.assertEqual(run.returncode, 1)
                    self.assertIn('Say its unit', run.stderr)
                else:
                    self.assertEqual(sorted(round(v) for v in report['size_mm']), sorted(size), run.stderr)
                    self.assertEqual(round(report['size_mm'][2]), size[2])
        run, report = self.bring(as_stl(), 'part.stl', '--colour', 'orange,black', '--ply', str(self.folder / 'shape.ply'))
        self.assertEqual(run.returncode, 0, run.stderr)
        shape = D.read_ply((self.folder / 'shape.ply').read_bytes())
        self.assertEqual(D.differ([0.04, 0.03, 0.13], [b - a for a, b in zip(shape['low'], shape['high'])]), '')

    def test_a_first_look_only_opens_and_measures(self):
        run, report = self.bring(as_stl(), 'part.stl', '--check')
        self.assertEqual((run.returncode, report['unit'], report['sure'], [[round(v, 3) for v in p] for p in report['bounds_m']]), (0, 'mm', True, [[-0.02, -0.015, 0], [0.02, 0.015, 0.13]]), run.stderr)
        self.assertEqual(sorted(p.name for p in self.folder.iterdir()), ['part.stl', 'report.json'])

    def test_a_working_part_off_the_model_is_no_place_on_it(self):
        for typed, place in (('0,0,0.13', [0, 0, 0.13]), ('0,0,0.14', None)):
            run, report = self.bring(as_stl(), 'part.stl', '--level', '2', '--work', typed)
            self.assertEqual((run.returncode, report['work_m']), (0, place), run.stderr)

    def test_a_colour_can_be_named_by_its_number_because_the_part_is_described(self):
        run, _ = self.bring(as_stl(), 'part.stl')
        lines = [line.split() for line in run.stdout.splitlines() if re.match(r'\s+\d\s+\w+\s+\d+ %', line)]
        self.assertEqual([(line[0], ' '.join(line[4:])) for line in lines], [('1', '100 x 40 x 30 mm, the whole length'), ('2', '30 x 16 x 12 mm, at the far end')], run.stdout)

    def test_a_file_that_cannot_be_used_is_named_in_one_sentence(self):
        for name, data, words in (('part.stl', as_stl()[:700], 'part.stl is cut short'), ('part.step', b'ISO-10303-21;\nHEADER;\n', 'is a STEP file: export it as STL, OBJ or 3MF first'), ('page.stl', b'<!DOCTYPE html><html><body>Sign in</body></html>', 'is a web page and not a 3D file'), ('points.ply', as_ply(faces=False), 'holds points and no surface'),
                                  ('part.obj', b'v 0 0 0\nv 1 0 0\n', 'holds no surface'), ('part.zip', b'PK\x05\x06' + bytes(18), 'part.zip'), ('photo.jpg', b'\xff\xd8\xff\xe0' + bytes(40), 'is a picture'), ('empty.stl', b'', 'empty.stl')):
            with self.subTest(name):
                run, report = self.bring(data, name)
                self.assertEqual(run.returncode, 1, run.stdout)
                self.assertEqual(sorted(report['maker'] or {}), [] if name == 'part.zip' else ['en', 'zh'], report)          # and in words for the maker. A .zip is opened here
                self.assertIn(words, run.stderr)
                self.assertEqual(len(run.stderr.strip().splitlines()), 1, run.stderr)
                self.assertFalse((self.folder / 'part.glb').exists())


# ---------------------------------------------------------------- the repository as it is
class Site(unittest.TestCase):
    def test_every_listed_tool_is_complete(self):
        """scripts/toolplace/designs/ is not there until the first tool is listed. From then on each folder in it must build, with its share pictures."""
        found, problems = D.load()
        self.assertEqual(problems, [])
        for d in found:
            for name in (f'{d["slug"]}.jpg', f'{d["slug"]}-zh.jpg'):
                self.assertTrue((ROOT / 'images/toolplace/share' / name).is_file(), f'{name} is missing. Run: node scripts/render/share.cjs {d["slug"]}')

    def test_an_example_is_never_on_the_site(self):
        for slug in fixtures.SLUGS:
            for place in ('toolplace', 'zh-cn/toolplace', 'scripts/toolplace/designs'):
                self.assertFalse((ROOT / place / slug).exists(), f'{place}/{slug}')
            self.assertFalse((ROOT / f'images/toolplace/tools/{slug}.webp').exists(), slug)
        self.assertNotIn('example-', (ROOT / 'toolplace/catalog.json').read_text(encoding='utf-8'))

    def test_the_examples_name_nobody(self):
        for name, data in files(FIX).items():
            if name.endswith(('.txt', '.json')):
                for what, words in D.private(data.decode('utf-8')):
                    self.assertTrue(words.endswith('@example.com'), f'{name} holds {what}: {words}')

    def test_the_forms_send_what_is_read_here(self):
        """The contract between the two pages and this folder: names of the fields, keys of the uses, words of the licences."""
        for page, needed in (('scan', ('tool_what', 'category', 'tool_does', 'mass_g', 'real_height_mm', 'licence', 'video_link', 'email', 'name', 'tool_json')), ('files', ('tool_what', 'category', 'licence', 'design_link', 'price_each', 'email', 'name', 'tool_json'))):
            for start in ('', 'zh-cn/'):
                path = ROOT / f'{start}toolplace/publish/{page}/index.html'
                if not path.is_file():
                    continue
                html = path.read_text(encoding='utf-8')
                with self.subTest(path.relative_to(ROOT).as_posix()):
                    names = set(re.findall(r'<(?:input|textarea|select)\b[^>]*\bname="([^"]+)"', html))
                    self.assertLessEqual(set(needed), names)
                    self.assertRegex(html, r'<input\b(?=[^>]*\bname="tool_json")[^>]*\bdata-say="', 'without data-say the button "copy your answers" leaves out the size and the places')
                    # an answer copied from the page is read by its label, so every label of these is known here
                    for name, key in (('real_height_mm', 'height'),) if page == 'scan' else (('price_each', 'price'), ('card_use', 'use'), ('card_avoid', 'avoid'), ('card_done', 'done'), ('card_fail', 'fail')):
                        label = re.search(rf'<label for="{name.replace("_", "-")}">([^<]+)', html).group(1).strip().lower()
                        self.assertEqual((D.FIELDS.get(name), D.LABELS.get(label)), (key, key), label)
                    self.assertNotIn('type="number"', html)          # it empties a figure with a decimal comma without a word
                    uses = re.search(r'<select\b[^>]*\bname="category".*?</select>', html, re.S)
                    said = [v for v in (re.findall(r'<option\b[^>]*\bvalue="([^"]*)"', uses.group(0)) if uses else re.findall(r'<input\b(?=[^>]*\bname="category")[^>]*\bvalue="([^"]*)"', html)) if v]
                    self.assertEqual(sorted(said), sorted(c['key'] for c in CATALOG['categories']))
                    values = re.findall(r'<input\b(?=[^>]*\bname="licence")[^>]*\bvalue="([^"]*)"', html) or re.findall(r'<option\b[^>]*\bvalue="([^"]+)"', (re.search(r'<select\b[^>]*\bname="licence".*?</select>', html, re.S) or [''])[0])
                    self.assertGreaterEqual(len(values), 3)
                    self.assertEqual([v for v in values if not D.licence_key(v)], ['Not decided'])
                    self.assertRegex(html, r'<input\b(?=[^>]*\bname="tool_what")[^>]*\bmaxlength="60"')          # what listing() keeps of a name
                    self.assertRegex(html, r'<input\b(?=[^>]*\bname="tool_does")[^>]*\bmaxlength="140"')
                    asks = ' '.join(re.findall(r'<p>[^<]*(?:attach|附)[^<]*</p>', html, re.I))
                    self.assertTrue(asks)
                    self.assertNotIn('STEP', asks)          # the page asks only for files that can be read here
                    if page == 'scan':
                        known = {'None': '没有' if start else 'None', **{en: zh if start else en for en, zh in D.HAZARDS.items()}}
                        asked = re.findall(r'name="hazards" value="([^"]+)"[^>]*><span>([^<]+)</span>', html)
                        self.assertEqual([v for v, _ in asked], ['Sharp edge', 'None'])
                        self.assertEqual([text for _, text in asked], [known[v] for v, _ in asked])
                    if page == 'files':
                        self.assertEqual(re.findall(r'name="hazard_none"[^>]*><span>([^<]+)</span>', html), ['以上都没有' if start else 'None of these'])
                        self.assertLessEqual(set(re.findall(r'name="(hazard_\w+)"', html)), set(D.FIELDS))
                        self.assertEqual({en: zh for en, zh in re.findall(r'data-hazard="([^"]+)"><span>([^<]+)</span>', html)}, D.HAZARDS if start else {en: en for en in D.HAZARDS})
                        self.assertEqual(re.findall(r'<input\b(?=[^>]*\bname="goal")[^>]*\bvalue="([^"]*)"', html), ['Only the ToolIF description'])

    @MAKES
    def test_the_pages_read_a_link_and_a_mass_as_this_folder_does(self):
        """What passes on a page is not refused when the tool is listed. window.XLBring in toolplace/files.js is run without a page."""
        links = ['https://example.org/part', 'http://example.org/part', 'https://localhost/x', 'https://me@example.org/x', 'https://example.org/a b', 'https://example.org/?to=me@example.org', 'https://example.org:8080/x#y', 'https://192.168.1.4/x', 'ftp://example.org/x', 'example.org']
        masses = ['1,250', '1.250', '1250', '0,25', '0.250', '1.5', '85,5', '85 g', '1.2 kg', '1,250 kg', '12,500', '420', 'heavy', '-5']
        script = ("global.window={};global.document={querySelector:()=>null};require(process.argv[1]);const [l,m]=JSON.parse(process.argv[2]),B=window.XLBring;"
                  "console.log(JSON.stringify([l.map(x=>B.https(x)),m.map(x=>B.grams(x,'g')/1000),m.map(x=>B.grams(x,'kg')/1000)]))")
        run = subprocess.run([NODE, '-e', script, str(ROOT / 'toolplace/files.js'), json.dumps([links, masses])], capture_output=True, text=True, encoding='utf-8')
        self.assertEqual(run.returncode, 0, run.stderr)
        passed, grams, kilos = json.loads(run.stdout)
        self.assertEqual([x for x in passed if x and not D.https(x)], [])          # an address with a space comes back as the browser writes it
        self.assertEqual(passed[:4], [links[0], '', '', ''])
        for unit, here in (('g', grams), ('kg', kilos)):
            for text, value in zip(masses, here):
                self.assertAlmostEqual(value, D.kilograms(text, unit)[0] or 0, 6, f'{text} in {unit}')

    def test_every_warning_of_the_scan_has_its_words_here(self):
        """tool_json carries the codes. A code alone tells the person who lists the tool nothing."""
        codes = set(re.findall(r"\bwarn\('([a-z-]+)'", (ROOT / 'toolplace/scan/engine.mjs').read_text(encoding='utf-8')))
        known = re.search(r'^WARNINGS = \{.*?\}', (ROOT / 'scripts/add-design.py').read_text(encoding='utf-8'), re.S | re.M).group(0)
        self.assertGreater(len(codes), 3)
        self.assertEqual([code for code in sorted(codes) if f"'{code}':" not in known], [])


class Procedure(unittest.TestCase):
    """docs/TOOLPLACE_LISTING.md, for a person who has never done it."""
    TEXT = (ROOT / 'docs/TOOLPLACE_LISTING.md').read_text(encoding='utf-8')

    def test_it_names_real_files_and_options(self):
        for name in sorted(set(re.findall(r'(?:scripts|docs|images|toolplace)/[\w./-]+\.(?:py|cjs|mjs|json|md|txt|stl|glb|webp)', self.TEXT))):
            if not re.search(r'cable-stripper|removed\.json|/designs/', name):
                self.assertTrue((ROOT / name).is_file(), name)
        ours = subprocess.run([sys.executable, str(ROOT / 'scripts/add-design.py'), '--help'], capture_output=True, text=True, encoding='utf-8').stdout
        blocks = re.findall(r'^```sh\n(.*?)^```', self.TEXT, re.S | re.M)
        said = [line for block in blocks for line in block.splitlines()] + re.findall(r'`([^`\n]+)`', re.sub(r'(?sm)^```sh\n.*?^```', '', self.TEXT))
        used = 0
        for words in said:
            if words.startswith('python -m http.server'):
                continue
            program = re.search(r'scripts/[\w./-]+\.(?:py|cjs|mjs)', words)
            known = ours if not program or program.group(0) == 'scripts/add-design.py' else (ROOT / program.group(0)).read_text(encoding='utf-8')
            for option in re.findall(r'(?<![\w-])--[a-z][a-z-]+', words):
                used += 1
                self.assertRegex(known, rf'{option}\b', words)
        self.assertGreater(used, 25)

    def test_what_the_command_points_to_is_there(self):
        """The command names an answer and a chapter of this file by its title."""
        script = (ROOT / 'scripts/add-design.py').read_text(encoding='utf-8')
        titles = re.findall(r'^#+ (.+)$', self.TEXT, re.M)
        named = re.findall(r'“([^“”{}]*[\u4e00-\u9fff][^“”{}]*)”', ' '.join(line for line in script.splitlines() if 'DOC' in line))
        self.assertEqual((len(set(named)), [name for name in named if name not in titles]), (2, []), named)
        self.assertIn('**4. ', self.TEXT)

    def test_it_promises_what_the_site_promises(self):
        for words in ('佣金 0%', '没有上架费', '一个工作日', 'contact@xilume.co', '发布工具', '订单', '商城', '2026-12-22'):
            self.assertIn(words, self.TEXT)
        self.assertEqual(re.findall(r'工具墙|征集|提交需求|designs\.cjs|shape\.ply 画|免费', self.TEXT), [])

    def test_every_answer_stands_in_both_languages(self):
        answers = self.TEXT[self.TEXT.index('## 回信'):].split('\n### ')[1:]
        self.assertGreaterEqual(len(answers), 6)
        for answer in answers:
            title, body = answer.split('\n', 1)
            blocks = [b for b in body.strip().split('\n\n') if b.startswith('>')]
            self.assertRegex(title, r'^[^/]*[\u4e00-\u9fff][^/]* / [A-Z][^/]*$')
            self.assertEqual([bool(re.search(r'[\u4e00-\u9fff]', b)) for b in blocks], [True, False], title)
            self.assertNotRegex(body.replace('能装、适配、兼容', ''), NEVER, title)


if __name__ == '__main__':
    with contextlib.suppress(AttributeError):
        sys.stdout.reconfigure(encoding='utf-8')
    unittest.main(verbosity=1)
