"""Designs from other makers: one folder each in scripts/toolplace/designs/, checked here and turned into the values a page needs.
No HTML is written here. docs/TOOLPLACE_LISTING.md is the procedure, scripts/add-design.py the command that fills a folder.

    tool.json      the maker's file, format toolplace-listing/1 as toolplace/publish.js saves it. Kept as sent.
    page.json      what Xilume adds: slug, names and sentences in both languages, maker, link, licence, who builds it.
    shape.ply      optional. Points and directions in metres, origin at the centre of the mount face, z out of it.
    picture.webp   optional. The maker's own picture, at least 1200 px wide.
    pictures/      drawn from shape.ply by scripts/render/designs.cjs, with pictures.json beside them.

Every word in tool.json comes from a stranger. listing() strips it, caps it and keeps only https addresses; the values
below are plain text, so a page must still pass each of them through html.escape, and JSON for a <script> through script_json.
Standard library only. Importing this module reads and writes nothing."""
from pathlib import Path
from urllib.parse import urlsplit
import hashlib
import json
import math
import re
import struct
import unicodedata

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FOLDER = HERE / 'designs'
SITE = 'https://xilume.co'
FORMAT = 'toolplace-listing/1'
CARD = ('what', 'does', 'use', 'avoid', 'done', 'fail')
CARD_BYTES = 512
FRAME = {'origin': 'centre of the mount face', 'z': 'out of the mount face, away from the arm', 'handedness': 'right', 'units': 'm, kg, s, N'}
# A maker's file holds only the maker's part. Between it and Basalt sits the tool module, and every length "from the mount face" needs
# its height. It is empty until the owner gives it: until then a page states the size of the part and no distance from the mount face.
MODULE_HEIGHT_M = None
PART_ORIGIN = 'centre of the top of the maker\'s part, tool module not included'

# the choices of the Publish form. said: how the form's value begins; then one plain sentence in each language
LICENCES = {
    'sell': ('Permissive', 'Anyone may build and sell this tool.', '任何人都可以制作和销售这把工具'),
    'share': ('Share-alike', 'Anyone may build and sell this tool. Changes must be shared under the same licence.', '任何人都可以制作和销售这把工具，改动要按同样的许可公开'),
    'ask': ('Non-commercial', 'Anyone may build this tool for their own use. Selling it needs the maker\'s permission.', '任何人都可以制作自用，销售要先征得设计者同意'),
    'own': ('', 'The licence in the maker\'s repository applies.', '以设计者仓库里的许可为准'),
}
BUILDS = {
    'maker': ('The maker builds it.', '由设计者制作'),
    'workshop': ('Any workshop may build it from the files.', '任何加工厂都可以按文件制作'),
    'ask': ('The maker decides for each request.', '每个需求由设计者决定怎么制作'),
}
KINDS = ('plane', 'edge', 'point')
# names a design cannot take: pages of ToolPlace and words that would read as one
RESERVED = {'arms', 'briefs', 'manual', 'policy', 'publish', 'request', 'sent', 'index', 'catalog', 'tools', 'tool', 'design', 'designs',
            'makers', 'maker', 'new', 'search', 'images', 'toolif', 'basalt', 'xilume', 'toolplace', 'fixtures', 'pictures', 'shape', 'example'}
# words a maker may write in good faith and Xilume may not publish: a person reads the sentence again
CLAIMS = [(r'compatib\w*', 'compatible'), (r'\bfits?\b', 'fits'), (r'\bworks? with\b', 'works with'), (r'\bcertifi\w*', 'certified'), (r'\bapproved\b', 'approved'),
          (r'\bsafe(ty|ly)?\b', 'safe'), (r'\b(CE|UL|TUV|TÜV|FCC|RoHS)\b', 'a mark of conformity'), (r'\bISO[ -]?\d+', 'a standard'), (r'\btested\b', 'tested'),
          (r'适配', '适配'), (r'兼容', '兼容'), (r'能装', '能装'), (r'认证', '认证'), (r'安全', '安全'), (r'通过.{0,6}测试', '通过测试')]


class Refuse(Exception):
    """One clear sentence: why this design cannot be listed as it is."""


# ---------------------------------------------------------------- text and addresses from a stranger
def clean(value, cap=200):
    """Plain text of at most `cap` characters: no control or invisible characters, one space between words."""
    if not isinstance(value, str):
        return ''
    text = ''.join(' ' if c.isspace() else c for c in value if c.isspace() or unicodedata.category(c) not in ('Cc', 'Cf', 'Cs', 'Co', 'Cn'))
    return ' '.join(text.split())[:cap].strip()


def https(value):
    """The address when it is a plain https address of a named host, else ''."""
    url = clean(value, 300)
    if not re.fullmatch(r'https://[A-Za-z0-9.-]+(:\d+)?(/[^\s"\'<>\\`{}|^]*)?', url):
        return ''
    parts = urlsplit(url)
    name = parts.hostname or ''
    if '@' in parts.netloc or '.' not in name or name.startswith('.') or name.endswith('.') or '..' in name:
        return ''
    return url


def host(url):
    """github.com for https://www.github.com/someone/thing"""
    name = urlsplit(url).hostname or ''
    return name[4:] if name.startswith('www.') else name


def number(value):
    """A finite number, or None. A number typed as text counts: makers copy from emails."""
    if isinstance(value, bool):
        return None
    if isinstance(value, str):
        try:
            value = float(value.strip())
        except ValueError:
            return None
    return float(value) if isinstance(value, (int, float)) and math.isfinite(value) else None


def triple(value):
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        return None
    out = [number(v) for v in value]
    return None if None in out else out


def claims(texts):
    """[(where, word, sentence)] for every place where a maker's text promises what Xilume does not."""
    found = []
    for where, text in texts:
        for pattern, word in CLAIMS:
            if text and re.search(pattern, text, re.I if word != 'a mark of conformity' else 0):
                found.append((where, word, text))
    return found


def script_json(data):
    """JSON that can stand inside <script>: a maker's text cannot close the tag."""
    return json.dumps(data, ensure_ascii=False, indent=2).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')


# ---------------------------------------------------------------- what arrives in the mail
# the answers of the Publish form when a maker copied them into an email: field names and the labels of the form, in both languages
ANSWERS = {'what': ('tool_what', 'what is the tool', '这是什么工具'), 'does': ('tool_does', 'does', '做什么'), 'use': ('card_use', 'use', '怎么用'),
           'avoid': ('card_avoid', 'avoid', '不能做什么'), 'done': ('card_done', 'done', '怎样算完成'), 'fail': ('card_fail', 'fail', '出错时怎么办'),
           'design': ('design_link', 'link to the design', '设计的链接'), 'maker': ('name', 'name on the page', '页面上的署名'),
           'licence': ('licence', 'what may others do with it', '别人可以怎么用它')}


def find_listing(text):
    """The listing in what was given: a tool.json, a whole mail that holds one (the hidden field tool_json), or the copied answers.
    Returns (data, how): how is 'file', 'mail' or 'answers'."""
    text = text.lstrip('\ufeff')
    try:
        return json.loads(text), 'file'
    except ValueError:
        pass
    from html import unescape
    decoder = json.JSONDecoder()
    for source in (text, unescape(text)):
        for found in re.finditer(r'\{', source):
            try:
                data, _ = decoder.raw_decode(source, found.start())
            except ValueError:
                continue
            if isinstance(data, dict) and data.get('format') == FORMAT:
                return data, 'mail'
    said = {}
    for line in text.splitlines():
        name, colon, value = line.partition('：' if '：' in line.split(':')[0] else ':')
        name = name.strip().lower().rstrip('?？')
        for key, names in ANSWERS.items():
            if colon and name in names and value.strip() and key not in said:
                said[key] = value.strip()
    if 'what' not in said:
        raise Refuse('No listing was found in this file. Give the tool.json, or save the whole mail as a text file and give that.')
    data = {'format': FORMAT, 'name': {'en': said['what']}, 'mount': 'Xilume Basalt',
            'description': {'protocol': 'ToolIF 1.0', 'card': {k: said[k] for k in CARD if k in said}}}
    data.update({k: said[k] for k in ('maker', 'design', 'licence') if k in said})
    return data, 'answers'


# ---------------------------------------------------------------- the shape file
TYPES = {'char': 'b', 'int8': 'b', 'uchar': 'B', 'uint8': 'B', 'short': 'h', 'int16': 'h', 'ushort': 'H', 'uint16': 'H',
         'int': 'i', 'int32': 'i', 'uint': 'I', 'uint32': 'I', 'float': 'f', 'float32': 'f', 'double': 'd', 'float64': 'd'}


def read_ply(raw):
    """Count, box (metres) and number of working-part points of a shape file. The same rules as scripts/render/designs.cjs."""
    end = raw.find(b'end_header')
    if not raw.startswith(b'ply') or end < 0 or end > 8192:
        raise Refuse('The shape is not a PLY file.')
    start = raw.find(b'\n', end) + 1
    form, count, mine, seen, props = '', 0, False, 0, []
    for line in raw[:end].decode('latin-1').splitlines():
        w = line.split()
        if not w:
            continue
        if w[0] == 'format' and len(w) > 1:
            form = w[1]
        elif w[0] == 'element' and len(w) > 2:
            mine = w[1] == 'vertex'
            if mine and seen:
                raise Refuse('The points must be the first element of the PLY file.')
            if mine:
                count = int(w[2]) if w[2].isdigit() else 0
            seen += 1
        elif w[0] == 'property' and mine and len(w) > 2:
            if w[1] not in TYPES:
                raise Refuse(f'The PLY file has a point property of a kind that cannot be read: {clean(w[1], 20)}.')
            props.append((w[1], w[2]))
    names = [name for _, name in props]
    if not 50 <= count <= 400000:
        raise Refuse('The PLY file must hold between 50 and 400,000 points.')
    if any(k not in names for k in 'xyz'):
        raise Refuse('The PLY file has no x, y and z.')
    if any(k not in names for k in ('nx', 'ny', 'nz')):
        raise Refuse('The PLY file has no directions (nx, ny, nz). Save it from the Publish page.')
    if form == 'binary_little_endian':
        row = struct.Struct('<' + ''.join(TYPES[kind] for kind, _ in props))
        if len(raw) - start < count * row.size:
            raise Refuse('The PLY file ends before its points do.')
        rows = row.iter_unpack(raw[start:start + count * row.size])
    elif form == 'ascii':
        words = raw[start:].split()
        if len(words) < count * len(props):
            raise Refuse('The PLY file ends before its points do.')
        try:
            rows = [[float(v) for v in words[i * len(props):(i + 1) * len(props)]] for i in range(count)]
        except ValueError:
            raise Refuse('The PLY file holds a value that is not a number.') from None
    else:
        raise Refuse('The PLY file must be ascii or binary_little_endian.')
    at, flag = [names.index(k) for k in 'xyz'], names.index('working_part') if 'working_part' in names else -1
    low, high, working = [math.inf] * 3, [-math.inf] * 3, 0
    for values in rows:
        for axis in range(3):
            v = values[at[axis]]
            if v < low[axis]:
                low[axis] = v
            if v > high[axis]:
                high[axis] = v
        if flag >= 0 and values[flag]:
            working += 1
    if not all(math.isfinite(v) for v in low + high):
        raise Refuse('The PLY file holds a value that is not a number.')
    return {'points': count, 'low': low, 'high': high, 'working': working, 'bytes': len(raw), 'print': hashlib.sha256(raw).hexdigest()[:12]}


# ---------------------------------------------------------------- the maker's file
def listing(data):
    """(tool, notes). tool holds what tool.json says, cleaned, in the words of toolif/tools.js: name, maker, design, licence_said,
    level, card, mass, com, bbox, site, act, obs, amp, hazards, shape. A value that is missing or unusable is absent.
    notes are sentences for the person who lists it. Raises Refuse where the design cannot be listed."""
    if not isinstance(data, dict) or data.get('format') != FORMAT:
        raise Refuse(f'This is not a ToolPlace listing: "format" must be "{FORMAT}". Save tool.json from the Publish page.')
    notes, tool = [], {}
    des = data.get('description') if isinstance(data.get('description'), dict) else {}
    raw_card = des.get('card') if isinstance(des.get('card'), dict) else {}
    card = {k: clean(raw_card.get(k), 4000) for k in CARD if clean(raw_card.get(k), 4000)}          # measured whole: a card is never cut to make it pass
    size = sum(len(v.encode()) for v in card.values())
    if size > CARD_BYTES:
        raise Refuse(f'The card is {size} bytes and {CARD_BYTES} fit in a tool. Shorten it with the maker, then run this again.')
    if any(ord(c) > 126 for v in card.values() for c in v):
        notes.append('The card holds characters outside plain English. ToolIF 1.0 stores the card in English: rewrite it with the maker.')
    tool['card'] = card
    name = data.get('name') if isinstance(data.get('name'), dict) else {}
    tool['name'] = clean(name.get('en'), 60) or card.get('what', '')
    if tool['name'] == 'tool':          # what publish.js writes when the maker gave no name
        tool['name'] = ''
    for key, cap in (('maker', 60), ('licence', 80)):
        tool['licence_said' if key == 'licence' else key] = clean(data.get(key), cap)
    tool['design'] = https(data.get('design'))
    if data.get('design') and not tool['design']:
        notes.append('The link in tool.json is not a plain https address and was left out.')
    level = number(des.get('level'))
    if level in (0, 1, 2):
        tool['level'] = int(level)
    elif des.get('level') is not None:
        notes.append('The level is not 0, 1 or 2 and was left out.')

    mass = number(des.get('mass_kg'))
    if mass is not None:
        if mass <= 0:
            raise Refuse(f'The mass is {mass:g} kg. A mass is more than zero.')
        if mass > 50:
            raise Refuse(f'The mass is {mass:g} kg, above 50 kg. If the number is in grams, divide it by 1000 in tool.json.')
        tool['mass'] = mass
    bounds = des.get('bounds_m')
    low, high = (triple(bounds[0]), triple(bounds[1])) if isinstance(bounds, (list, tuple)) and len(bounds) == 2 else (None, None)
    if low and high:
        if any(a > b for a, b in zip(low, high)):
            notes.append('The two corners of the box were the wrong way round and were put in order.')
            low, high = [min(a, b) for a, b in zip(low, high)], [max(a, b) for a, b in zip(low, high)]
        tool['bbox'] = check_box(low, high)
    elif bounds is not None:
        notes.append('The box (bounds_m) is not two corners of three numbers and was left out.')
    com = triple(des.get('centre_of_mass_m'))
    if com:
        tool['com'] = com
        if 'bbox' in tool and not inside(com, tool['bbox'], 0.02):
            notes.append('The centre of mass lies outside the box of the tool. Ask the maker which of the two is right.')
    amp = number(des.get('max_current_a'))
    if amp is not None and 0 < amp <= 3:
        tool['amp'] = amp
    elif amp is not None:
        notes.append(f'The current is {amp:g} A. Basalt gives a tool up to 3 A: ask the maker.')

    part = des.get('working_part') if isinstance(des.get('working_part'), dict) else None
    if part:
        site = {'name': clean(part.get('name'), 40) or 'working part'}
        if part.get('kind') in KINDS:
            site['kind'] = part['kind']
        where = triple(part.get('at_m'))
        if where:
            site['at'] = where
            if 'bbox' in tool and not inside(where, tool['bbox'], 0.005):
                notes.append('The working part lies outside the box of the tool. Ask the maker.')
        press = part.get('press_n')
        press = [number(v) for v in press] if isinstance(press, (list, tuple)) and len(press) == 2 else None
        if press and None not in press and max(press) > 0 and min(press) >= 0:
            site['press'] = sorted(press)
        elif part.get('press_n') is not None:
            notes.append('The press force is not a range from zero upwards and was left out.')
        tool['site'] = site
    tool['act'], tool['obs'] = controls(des.get('controls'), notes), readings(des.get('readings'))
    hazards = data.get('hazards') if isinstance(data.get('hazards'), dict) else {}
    if clean(hazards.get('en'), 200):
        tool['hazards'] = clean(hazards.get('en'), 200)
    tool['shape'] = bool(data.get('shape'))
    return tool, notes


def check_box(low, high):
    size = [b - a for a, b in zip(low, high)]
    if max(size) > 2:
        raise Refuse(f'The tool is {max(size):g} m long, above 2 m. Lengths in tool.json are metres: if these are millimetres, divide them by 1000.')
    if max(size) < 0.005:
        raise Refuse(f'The tool is {max(size) * 1000:g} mm long, under 5 mm. Lengths in tool.json are metres: check the unit with the maker.')
    if high[2] <= 0.001:
        raise Refuse(f'The tool lies behind its mount face (z from {low[2]:g} to {high[2]:g} m). In ToolIF z points out of the mount face, away from the arm.')
    return [low, high]


def inside(point, box, slack):
    return all(box[0][i] - slack <= point[i] <= box[1][i] + slack for i in range(3))


def controls(value, notes):
    out = []
    for item in value[:8] if isinstance(value, list) else []:
        name = clean(item.get('name'), 40) if isinstance(item, dict) else ''
        if not name:
            continue
        if item.get('type') != 'level':
            out.append({'name': name, 'kind': 'switch', 'labels': ['off', 'on']})
            continue
        a = {'name': name, 'kind': 'level'}
        low, high = number(item.get('min')), number(item.get('max'))
        if low is not None and high is not None and low > high:
            notes.append(f'Control "{name}": the least and the greatest value were the wrong way round and were put in order.')
            low, high = high, low
        for key, v in (('min', low), ('max', high)):
            if v is not None:
                a[key] = int(v) if v == int(v) else v
        if clean(item.get('unit'), 12):
            a['unit'] = clean(item.get('unit'), 12)
        out.append(a)
    return out


def readings(value):
    out = []
    for item in value[:8] if isinstance(value, list) else []:
        name = clean(item.get('name'), 40) if isinstance(item, dict) else ''
        if name:
            out.append({'name': name, **({'unit': clean(item.get('unit'), 12)} if clean(item.get('unit'), 12) else {})})
    return out


def match_shape(tool, shape, notes):
    """The shape and the numbers must describe the same thing. Without a box in tool.json the box of the shape is taken."""
    low, high = shape['low'], shape['high']
    size = [b - a for a, b in zip(low, high)]
    if 'bbox' not in tool:
        tool['bbox'] = check_box([round(v, 6) for v in low], [round(v, 6) for v in high])
        notes.append('tool.json gives no size. The size was taken from the shape.')
        return
    said = [b - a for a, b in zip(*tool['bbox'])]
    for axis, name in enumerate('xyz'):
        if abs(size[axis] - said[axis]) > max(0.05 * said[axis], 0.002):
            ratio = size[axis] / said[axis] if said[axis] else 0
            unit = ' The shape seems to be in millimetres: it must be in metres.' if 300 < ratio < 3000 else ' The shape seems to be in inches or another unit: it must be in metres.' if ratio > 5 or 0 < ratio < 0.2 else ''
            raise Refuse(f'The shape is {size[axis] * 1000:.1f} mm along {name} and tool.json says {said[axis] * 1000:.1f} mm. They differ by more than 5 %.{unit} Ask the maker to save both again from the Publish page.')
    if low[2] < -0.008:
        notes.append(f'{-low[2] * 1000:.0f} mm of the shape lie behind the mount face. The pictures show 8 mm above it: ask the maker where the mount face is.')


# ---------------------------------------------------------------- names
def slug_of(text):
    """cable-stripper for "Cable stripper (v2)". Empty when the text has no Latin letters."""
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', text).strip('-')[:40].strip('-')


def removed(folder=FOLDER):
    """The designs that were taken down: [{'slug', 'name': {en, zh}, 'date'}], oldest first. Their addresses keep one line and no reason."""
    try:
        records = json.loads((Path(folder) / 'removed.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return []
    return sorted((r for r in records if isinstance(r, dict) and re.fullmatch(r'[a-z0-9-]{3,40}', str(r.get('slug'))) and re.fullmatch(r'20\d\d-\d\d-\d\d', str(r.get('date')))),
                  key=lambda r: (r['date'], r['slug']))


def taken(slug, folder=FOLDER, own=True):
    """A sentence when the slug cannot be used, else ''. own: an existing folder of this name counts."""
    if not re.fullmatch(r'[a-z][a-z0-9]*(-[a-z0-9]+)*', slug) or not 3 <= len(slug) <= 40:
        return f'"{slug}" cannot be an address. Use 3 to 40 small letters, digits and hyphens, beginning with a letter: --slug cable-stripper'
    catalog = json.loads((HERE / 'catalog.json').read_text(encoding='utf-8'))
    names = {item[k] for item in catalog['tools'] + catalog['briefs'] for k in ('slug', 'key')}
    if slug in names:
        return f'"{slug}" is the name of a tool or an open brief. Give another one: --slug {slug}-by-maker'
    if slug in RESERVED or (ROOT / 'toolplace' / slug).is_dir() and not (Path(folder) / slug).is_dir() and not any(r['slug'] == slug for r in removed(folder)):
        return f'"{slug}" is a page of ToolPlace. Give another name: --slug {slug}-tool'
    if own and any(r['slug'] == slug for r in removed(folder)):
        return f'A design at /toolplace/{slug}/ was taken down, and that address says so. Give another one: --slug {slug}-2'
    if own and (Path(folder) / slug).exists():
        return f'{slug} is listed already. To replace its files run the command again with --update; to list a second design give --slug.'
    return ''


# ---------------------------------------------------------------- page.json
def new_page(tool, slug, today, licence=None, build='ask', maker_url='', turn=20):
    """page.json with everything the maker's file says, and [(field, what to write)] for what a person still has to add."""
    key = licence['key'] if licence else next((k for k, v in LICENCES.items() if v[0] and tool['licence_said'].startswith(v[0])), '')
    name = tool['name'][:1].upper() + tool['name'][1:]
    part = tool.get('site', {}).get('name', '')
    page = {
        'slug': slug,
        'name': {'en': name, 'zh': ''},
        'does': {'en': tool['card'].get('does', ''), 'zh': ''},
        'alt': {'en': '', 'zh': ''},
        'words': '|'.join(dict.fromkeys(w for w in [name.lower(), *re.findall(r'[a-z]{3,}', name.lower()), tool['maker'].lower()] if w)),
        'maker': {'name': tool['maker'], **({'url': maker_url} if maker_url else {})},
        'design': tool['design'],
        'licence': {'key': key, 'name': (licence or {}).get('name', ''), **({'url': licence['url']} if licence and licence.get('url') else {})},
        'build': build,
        'listed': today, 'changed': today, 'revision': 1,
        'part': {'en': part, 'zh': ''} if part and part != 'working part' else {'en': '', 'zh': ''},
        'turn': turn,
    }
    return page, todo(page, tool)


def todo(page, tool):
    """What a person still writes or decides: (field in page.json, sentence). The first group stops the build while it is open."""
    need = []
    ask = lambda field, text: need.append((field, text))
    if not page['name']['en']:
        ask('name.en', 'the name of the tool in English, two or three words')
    if not page['name']['zh']:
        ask('name.zh', 'the name in Chinese')
    if not page['does']['en']:
        ask('does.en', 'one sentence: what the tool does')
    if not page['does']['zh']:
        ask('does.zh', 'the same sentence in Chinese, without 。at the end')
    if not page['design']:
        ask('design', 'the https address of the design files')
    if page['licence']['key'] not in LICENCES:
        ask('licence.key', 'sell, share, ask or own. A design without a licence is not listed')
    elif page['licence']['key'] == 'own' and not page['licence']['name']:
        ask('licence.name', 'the name of the licence in the repository, for example CERN-OHL-P-2.0')
    if page['build'] not in BUILDS:
        ask('build', 'who builds it: maker, workshop or ask')
    if page['part']['en'] and not page['part']['zh']:
        ask('part.zh', f'"{page["part"]["en"]}" in Chinese: the name of the working part')
    return need


def advice(page, tool):
    """Good to have, never needed: (field, sentence)."""
    more = []
    if page['licence']['key'] in LICENCES and not page['licence']['name']:
        more.append(('licence.name', 'the exact name of the licence, as the repository states it'))
    if not page['licence'].get('url'):
        more.append(('licence.url', 'the https address of the licence text'))
    if not page['maker'].get('name'):
        more.append(('maker.name', 'the name the maker wants to be shown under. Empty: "Designer not named"'))
    if not page['maker'].get('url'):
        more.append(('maker.url', 'the maker\'s own page, https'))
    if not page['alt']['en'] or not page['alt']['zh']:
        more.append(('alt', 'what the picture shows, in both languages. Empty: "Line drawing of the {name}"'))
    if page['build'] == 'ask':
        more.append(('build', 'maker or workshop, when the maker has said who builds it. ask: the maker decides for each request'))
    more.append(('words', 'more search words in both languages, separated by |'))
    return more


# ---------------------------------------------------------------- one folder
def load_design(folder):
    """One design as data. design['problems'] lists why it cannot be built; it is empty when the folder is complete."""
    folder, problems = Path(folder), []
    where = folder.name
    try:
        page = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
        raw = json.loads((folder / 'tool.json').read_text(encoding='utf-8'))
        tool, notes = listing(raw)
    except (OSError, ValueError) as error:
        return {'slug': where, 'folder': folder, 'problems': [f'{where}: page.json or tool.json cannot be read ({error}).']}
    except Refuse as error:
        return {'slug': where, 'folder': folder, 'problems': [f'{where}: {error}']}
    d = {'slug': where, 'folder': folder, 'tool': tool, 'notes': notes, 'problems': problems, 'maker_made': True}
    if not isinstance(page, dict) or page.get('slug') != where:
        problems.append(f'{where}: "slug" in page.json must be the name of the folder.')
        return d
    bad = taken(where, folder.parent, own=False)
    if bad:
        problems.append(f'{where}: {bad}')
    text = lambda v, cap: {k: clean((v or {}).get(k) if isinstance(v, dict) else '', cap) for k in ('en', 'zh')}
    maker, licence = (page.get(k) if isinstance(page.get(k), dict) else {} for k in ('maker', 'licence'))
    d.update(name=text(page.get('name'), 60), does=text(page.get('does'), 160), alt=text(page.get('alt'), 200), part=text(page.get('part'), 40),
             words=clean(page.get('words'), 400), maker={'name': clean(maker.get('name'), 60), 'url': https(maker.get('url'))},
             design=https(page.get('design')), build=page.get('build'), listed=clean(page.get('listed'), 10), changed=clean(page.get('changed'), 10),
             licence={'key': licence.get('key'), 'name': clean(licence.get('name'), 60), 'url': https(licence.get('url'))},
             revision=page.get('revision') if isinstance(page.get('revision'), int) and page.get('revision') > 0 else 0,
             turn=number(page.get('turn')) if number(page.get('turn')) is not None else 20)
    for field, what in todo({**d, 'slug': where}, tool):
        problems.append(f'{where}: write {field} in page.json: {what}.')
    for key in ('listed', 'changed'):
        if not re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])', d[key]):
            problems.append(f'{where}: "{key}" in page.json must be a day, as in 2027-01-15.')
    if not d['revision']:
        problems.append(f'{where}: "revision" in page.json must be a whole number from 1.')
    for key, given in (('maker', maker), ('licence', licence)):
        if given.get('url') and not d[key]['url']:
            problems.append(f'{where}: {key}.url in page.json must be an https address.')
    for at, word, _ in claims([(f'{k}.{lang}', d[k][lang]) for k in ('name', 'does', 'alt') for lang in ('en', 'zh')]):
        problems.append(f'{where}: {at} in page.json says "{word}". Xilume has not run this tool on an arm: say what it does and give numbers instead.')
    shape = folder / 'shape.ply'
    if shape.is_file():
        try:
            d['shape'] = read_ply(shape.read_bytes())
            match_shape(tool, d['shape'], notes)
        except Refuse as error:
            problems.append(f'{where}: {error}')
        art(d, problems)
    if MODULE_HEIGHT_M is not None:
        lift(tool, MODULE_HEIGHT_M)
    picture = folder / 'picture.webp'
    if picture.is_file():
        try:
            d['picture'] = webp_size(picture.read_bytes())
        except ValueError:
            problems.append(f'{where}: picture.webp is not a WebP picture.')
        else:
            if d['picture'][0] < 1200:
                problems.append(f'{where}: picture.webp is {d["picture"][0]} px wide. It must be at least 1200 px.')
    return d


def lift(tool, by):
    """With the tool module on top: the far end, the centre of mass and the working part counted from the mount face."""
    up = lambda p: [p[0], p[1], round(p[2] + by, 6)]
    if 'bbox' in tool:
        tool['bbox'] = [tool['bbox'][0], up(tool['bbox'][1])]
    if 'com' in tool:
        tool['com'] = up(tool['com'])
    if 'at' in tool.get('site', {}):
        tool['site']['at'] = up(tool['site']['at'])


def art(d, problems):
    """The pictures drawn from the shape. They must be there and belong to this shape."""
    folder, where = d['folder'] / 'pictures', d['slug']
    command = f'node scripts/render/designs.cjs {d["folder"].relative_to(ROOT).as_posix() if d["folder"].is_relative_to(ROOT) else d["folder"]}'
    try:
        numbers = json.loads((folder / 'pictures.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        problems.append(f'{where}: the pictures are not drawn yet. Run: {command}')
        return
    if 'shape' in d and numbers.get('shape') != d['shape']['print']:
        problems.append(f'{where}: the pictures were drawn from another shape.ply. Run: {command}')
        return
    sizes = {}
    for name in ('day', 'night', 'points-day', 'points-night', 'line-x', 'line-y'):
        try:
            sizes[name] = webp_size((folder / f'{name}.webp').read_bytes())
        except (OSError, ValueError):
            problems.append(f'{where}: pictures/{name}.webp is missing. Run: {command}')
            return
    d['art'] = {**{k: numbers.get(k) for k in ('len', 'side', 'side_x', 'side_y', 'turn', 'module_mm')}, 'sizes': sizes}


def webp_size(data):
    """Width and height from a WebP header (VP8, VP8L or VP8X)."""
    if len(data) < 30 or data[:4] != b'RIFF' or data[8:12] != b'WEBP':
        raise ValueError('not WebP')
    kind = data[12:16]
    if kind == b'VP8X':
        return 1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little')
    if kind == b'VP8L':
        bits = int.from_bytes(data[21:25], 'little')
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    if kind == b'VP8 ':
        return int.from_bytes(data[26:28], 'little') & 0x3FFF, int.from_bytes(data[28:30], 'little') & 0x3FFF
    raise ValueError('not WebP')


def load(folder=FOLDER):
    """Every design in the folder, oldest listing first. (designs, problems): the build stops when problems is not empty.
    No folder, no designs: that is the state of the site until the first maker is listed."""
    folder = Path(folder)
    found = [load_design(p) for p in sorted(folder.iterdir()) if p.is_dir() and not p.name.startswith(('.', '_'))] if folder.is_dir() else []
    gone = {r['slug'] for r in removed(folder)}
    found = [d if d['slug'] not in gone else {**d, 'problems': [f'{d["slug"]}: this address is in removed.json. Delete the folder, or take the line out of removed.json.']} for d in found]
    problems = [line for d in found for line in d['problems']]
    return sorted((d for d in found if not d['problems']), key=lambda d: (d['listed'], d['slug'])), problems


# ---------------------------------------------------------------- what a page needs
def mm(value):
    return round(value * 1000)


def kg(value):
    return f'{value:g}'


def size_mm(tool):
    """[x, y, z] in millimetres, or None when the maker gave no size."""
    return [mm(b - a) for a, b in zip(*tool['bbox'])] if 'bbox' in tool else None


def values(d, zh=False):
    """Everything a page, a card or the finder shows of one design, in one language, as plain text and numbers.
    A key is absent when the value is not known: the page leaves that row out. Text from the maker is NOT escaped here."""
    tool, lang, pick = d['tool'], 'zh' if zh else 'en', 1 if zh else 0
    name = d['name'][lang]
    v = {
        'slug': d['slug'], 'name': name, 'does': d['does'][lang],
        'maker': d['maker']['name'],
        'by': ('设计者未署名' if zh else 'Designer not named') if not d['maker']['name'] else f'{d["maker"]["name"]} 设计' if zh else f'By {d["maker"]["name"]}',
        'design': d['design'], 'host': host(d['design']),
        'licence': LICENCES[d['licence']['key']][1 + pick], 'build': BUILDS[d['build']][pick],
        'state': ('设计文件公开' if zh else 'Design files are open',
                  '数据由设计者提供，熙联迈没有在机械臂上运行过这把工具' if zh else 'Numbers come from the maker. Xilume has not run this tool on an arm.'),
        'first': ('需求发到熙联迈，由我们转给设计者' if zh else 'A request goes to Xilume, and we pass it on to the maker.'),
        'alt': d['alt'][lang] or (f'{name}的线稿，接口在上' if zh else f'Line drawing of the {name[:1].lower() + name[1:]}, mount on top.'),
        'words': '|'.join(w for w in (d['words'], d['name']['en'].lower(), d['name']['zh'], d['maker']['name'].lower()) if w),
        'listed': d['listed'], 'changed': d['changed'], 'revision': d['revision'], 'turn': d['turn'],
        'card': tool['card'], 'card_bytes': sum(len(x.encode()) for x in tool['card'].values()),
        'controls': tool['act'], 'readings': tool['obs'],
    }
    if d['maker']['url']:
        v['maker_url'] = d['maker']['url']
    if d['licence']['url']:
        v['licence_url'] = d['licence']['url']
    if d['licence']['name']:
        v['licence_name'] = d['licence']['name']
    if 'mass' in tool:
        v['mass'] = tool['mass']
    if 'level' in tool:
        v['level'] = tool['level']
    known = MODULE_HEIGHT_M is not None          # with the module every length counts from the mount face; without it only the part is stated
    v['module'] = known
    if 'bbox' in tool:
        v['size'], v['bbox'] = size_mm(tool), tool['bbox']
        v['size_label'] = ('尺寸' if zh else 'Size') if known else ('不含工具模块的尺寸' if zh else 'Size of the part, without the tool module')
        if known:
            v['len'] = mm(tool['bbox'][1][2])
    if 'com' in tool and known:
        v['com'] = tool['com']
    if 'amp' in tool:
        v['amp'] = tool['amp']
    if 'hazards' in tool and not zh:          # the maker wrote them in English only
        v['hazards'] = tool['hazards']
    if 'site' in tool:
        site = dict(tool['site'])
        site['name'] = d['part'][lang] or (site['name'] if not zh else '')
        if not known:
            site.pop('at', None)
        v['site'] = site
        if 'press' in site:
            v['press'] = site['press']
    if 'shape' in d:
        v['shape'] = {'points': d['shape']['points'], 'working': d['shape']['working'], 'kb': round(d['shape']['bytes'] / 1024)}
    if 'art' in d:
        v['art'] = d['art']
    if 'picture' in d:
        v['picture'] = d['picture']
    facts = [(f'{kg(v["mass"])} kg', '质量' if zh else 'Mass')] if 'mass' in v else []
    if 'size' in v:
        facts.append((' × '.join(str(x) for x in v['size']) + ' mm', v['size_label']))
    if 'press' in v:
        facts.append((f'{v["press"][0]:g}–{v["press"][1]:g} N', '下压力' if zh else 'Press force'))
    elif 'level' in v:
        facts.append((f'{v["level"]}{"，" if zh else ", "}{(("passive", "无源"), ("sensing", "可读数"), ("actuating", "可控制"))[v["level"]][pick]}', '等级' if zh else 'Level'))
    v['facts'] = facts[:3]
    return v


def spec(d):
    """The design in the shape of an entry of toolif/tools.js, with only the keys that are known: for code that draws a tool."""
    tool = d['tool']
    out = {'label': d['name'], 'card': tool['card'], 'act': tool['act'], 'obs': tool['obs']}
    for key in ('level', 'mass', 'com', 'bbox', 'site'):
        if key in tool:
            out[key] = tool[key]
    if 'hazards' in tool:
        out['hazards'] = {'en': tool['hazards']}
    return out


def public_listing(d):
    """tool.json as the site serves it: the catalogue's own format, built from the cleaned values, never the maker's bytes."""
    tool, slug = d['tool'], d['slug']
    des = {'protocol': 'ToolIF 1.0', **({'level': tool['level']} if 'level' in tool else {}), 'card': tool['card']}
    for key, name in (('mass', 'mass_kg'), ('com', 'centre_of_mass_m'), ('bbox', 'bounds_m')):
        if key in tool:
            des[name] = tool[key]
    if 'site' in tool:
        site = tool['site']
        des['working_part'] = {'name': site['name'], **({'kind': site['kind']} if 'kind' in site else {}), **({'at_m': site['at']} if 'at' in site else {}), **({'press_n': site['press']} if 'press' in site else {})}
    if tool['act']:
        des['controls'] = [{'name': a['name'], 'type': 'on/off' if a['kind'] == 'switch' else 'level', **{k: a[k] for k in ('unit', 'min', 'max') if k in a}, 'off': 'off' if a['kind'] == 'switch' else a.get('min', 0)} for a in tool['act']]
    if tool['obs']:
        des['readings'] = tool['obs']
    if 'amp' in tool:
        des['max_current_a'] = tool['amp']
    licence = {'key': d['licence']['key'], **({k: d['licence'][k] for k in ('name', 'url') if d['licence'][k]})}
    return {'format': FORMAT, 'id': slug, 'revision': d['revision'], 'changed': d['changed'], 'name': d['name'],
            **({'maker': d['maker']['name']} if d['maker']['name'] else {}), 'design': d['design'], 'licence': licence, 'page': f'{SITE}/toolplace/{slug}/',
            'mount': 'Xilume Basalt', 'frame': FRAME if MODULE_HEIGHT_M is not None else {**FRAME, 'origin': PART_ORIGIN}, 'description': des,
            **({'hazards': {'en': tool['hazards']}} if 'hazards' in tool else {}),
            **({'shape': f'{SITE}/toolplace/{slug}/shape.ply'} if 'shape' in d else {})}


def catalog_entry(d):
    """The line of this design in /toolplace/catalog.json."""
    tool, slug = d['tool'], d['slug']
    return {'id': slug, 'name': d['name'], 'does': d['does'], **({'maker': d['maker']['name']} if d['maker']['name'] else {}),
            **({'level': tool['level']} if 'level' in tool else {}), **({'mass_kg': tool['mass']} if 'mass' in tool else {}),
            **({'size_mm': size_mm(tool)} if 'bbox' in tool else {}), 'licence': d['licence']['key'],
            'revision': d['revision'], 'changed': d['changed'], 'page': f'{SITE}/toolplace/{slug}/', 'listing': f'{SITE}/toolplace/{slug}/tool.json'}
