"""Tools as data. Reads scripts/toolplace/catalog.json, adds what toolif/tools.js and toolif/shapes.js say about the tools
that have a description there, checks all of it, and writes the public files:

    /toolplace/catalog.json                 every tool of the shop, format toolplace-catalog/2
    /toolplace/<slug>/tool.json, shape.ply  one listing and one shape per tool with data, format toolplace-listing/1 (/2 for a tool by another maker)
    /toolplace/<slug>/SKILL.md              the description of an electric tool by Xilume as a skill for AI agents

What a page reads from here:

    CATEGORIES   [{'key', 'en', 'zh'}] in the order of the shop
    TOOLS        every tool in the order of the shop, then the tools by other makers. Every tool has the same keys: NOTHING
    BY_SLUG      the same tools by slug
    DESIGNS      the tools by other makers (scripts/toolplace/designs/), as designs.load() returns them
    FILE_KB      {slug: (KB of tool.json, KB of shape.ply, KB of SKILL.md)} for the tools with data, 0 for a tool without SKILL.md

This file imports no module of the pages, so each of them may import it. A file is written only when its content changes."""
import array
import base64
import hashlib
import json
import re
import struct
import sys
from pathlib import Path

from . import designs

HERE = Path(__file__).resolve().parent
ROOT, SITE = designs.ROOT, designs.SITE
PICTURES = 'images/toolplace/tools'          # <slug>.webp is the cover of a tool: its model on a sheet of A4
STATUS = ('available', 'soon', 'planned')
# what a line of catalog.json may hold; tool() gives every tool all of these keys, None where a tool has none
FIELDS = ('no', 'slug', 'key', 'level', 'supply', 'status', 'category', 'by', 'name', 'does', 'phrases', 'alt', 'price', 'holder', 'grip', 'working',
          'controls', 'readings', 'use', 'avoid', 'done', 'fail', 'sets', 'revision', 'changed', 'data', 'words', 'mass_kg', 'size_mm', 'reach_mm')
# every key of a tool as a page gets it: tool() and design_tool() fill in what is known
NOTHING = dict.fromkeys((*FIELDS, 'base', 'maker', 'spec', 'hazards', 'points', 'supply_v', 'amps', 'limits', 'page', 'listing', 'shape', 'skill', 'licence', 'link', 'model_from', 'design'))
# the limits of a working part: their names in toolif/tools.js and in the public files
LIMITS = (('press', 'press_n'), ('distance', 'distance_m'), ('speed', 'max_speed_mps'), ('dwell', 'max_dwell_s'))


def js_object(text):
    """The object literal in toolif/tools.js or toolif/shapes.js as Python data."""
    body = text[text.index('{', text.index('window.')):text.rindex('}') + 1]
    body = re.sub(r'"(?:\\.|[^"\\])*"|([A-Za-z_]\w*)\s*:', lambda m: m.group(0) if m.group(1) is None else f'"{m.group(1)}":', body)
    return json.loads(body)


CATALOG = json.loads((HERE / 'catalog.json').read_text(encoding='utf-8'))
CATEGORIES = CATALOG['categories']
SPECS = js_object((ROOT / 'toolif' / 'tools.js').read_text(encoding='utf-8'))
SHAPES = js_object((ROOT / 'toolif' / 'shapes.js').read_text(encoding='utf-8'))
DESIGNS, _problems = designs.load()
if _problems:
    sys.exit('A design in scripts/toolplace/designs/ is not complete:\n  ' + '\n  '.join(_problems))


# ---------------------------------------------------------------- the catalogue, checked
def both(value, kind=str):
    """True for {'en': …, 'zh': …} with a text, or a list of texts, in each language."""
    if not isinstance(value, dict) or set(value) != {'en', 'zh'}:
        return False
    if kind is list:
        return all(isinstance(v, list) and all(isinstance(x, str) and x.strip() for x in v) for v in value.values()) and len(value['en']) == len(value['zh'])
    return all(isinstance(v, str) and v.strip() for v in value.values())


def sentences(text):
    """The sentences of a card text, as the steps of a list."""
    return [s.strip() for s in re.findall(r'[^.]+\.', text)]


def problems(item, seen):
    """Why a line of catalog.json cannot be used, as sentences. seen: the numbers and slugs of the lines before it."""
    said, where = [], item.get('slug') or item.get('no') or '?'
    say = lambda text: said.append(f'{where}: {text}')
    for key in set(item) - set(FIELDS):
        say(f'"{key}" is not a field of the catalogue.')
    if not re.fullmatch(r'TP-\d{4}', str(item.get('no'))):
        say('"no" must be an item number like TP-1041.')
    if not re.fullmatch(r'[a-z][a-z0-9]*(-[a-z0-9]+)*', str(item.get('slug'))):
        say('"slug" must be small letters, digits and hyphens.')
    for key in ('no', 'slug'):
        if item.get(key) in seen:
            say(f'{item.get(key)} is used twice.')
        seen.add(item.get(key))
    if item.get('level') not in (0, 1, 2):
        say('"level" must be 0, 1 or 2.')
    if item.get('supply') not in (None, 'basalt') or item.get('supply') and item.get('level') == 0:
        say('"supply" is "basalt" for an electric tool that the base feeds. A tool of level 0 has none.')
    if item.get('status') not in STATUS:
        say(f'"status" must be one of {", ".join(STATUS)}.')
    if item.get('category') not in {c['key'] for c in CATEGORIES}:
        say(f'the category "{item.get("category")}" is not in "categories".')
    by = item.get('by')
    if not (by is None or by == 'xilume' or isinstance(by, dict) and by.get('name')):
        say('"by" must be "xilume", {"name", "url"} or null.')
    if (by is None) != (item.get('status') == 'planned'):
        say('a planned tool has "by": null, and every other tool says who provides it.')
    for key in ('name', 'does', 'alt'):
        if not both(item.get(key)):
            say(f'"{key}" needs a text in en and in zh.')
        elif item[key]['zh'].rstrip().endswith('。'):
            say(f'{key}.zh ends with 。.')
        elif key != 'name' and not re.search(r'[^.]\.$', item[key]['en']):          # the pages put figures behind the line
            say(f'{key}.en ends with one full stop, as the lines of the designs by other makers do.')
    if 'phrases' in item and str(item['phrases']).replace('|', '').replace('\u00a0', ' ') != (item.get('does') or {}).get('zh'):
        say('"phrases" is does.zh with | where a line may end, and nothing else.')
    if 'price' not in item or item['price'] is not None and not (isinstance(item['price'], dict) and set(item['price']) == {'usd', 'cny'}):
        say('"price" must be null or {"usd", "cny"}.')
    if not re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])', str(item.get('changed'))):
        say('"changed" must be a day, as in 2027-01-15.')
    if not isinstance(item.get('words'), str) or not item['words'].strip('|'):
        say('"words" needs search words, separated by |.')
    if item.get('key'):          # the tool has a description in toolif/tools.js: nothing here may say something else
        spec = SPECS.get(item['key'])
        if not spec or item['key'] not in SHAPES:
            return said + [f'{where}: toolif/tools.js or toolif/shapes.js has no "{item["key"]}".']
        if item.get('name') != spec['label'] or item.get('level') != spec['level']:
            say(f'name and level must be those of toolif/tools.js: {json.dumps(spec["label"], ensure_ascii=False)}, level {spec["level"]}.')
        for key in ('use', 'avoid'):
            if not both(item.get(key), list):
                say(f'"{key}" needs the same number of steps in en and in zh.')
            elif item[key]['en'] != sentences(spec['card'][key]):
                say(f'{key}.en must be the sentences of the card in toolif/tools.js: {json.dumps(sentences(spec["card"][key]))}')
        for key in ('done', 'fail'):
            if not both(item.get(key)) or item[key]['en'] != spec['card'][key]:
                say(f'{key}.en must be the card in toolif/tools.js: "{spec["card"][key]}", and {key}.zh says the same.')
        sets = item.get('sets') or {}
        if list(sets) != [a['name'] for a in spec['act']] or not all(isinstance(v, str) and re.fullmatch(r'[a-z]+(?: [a-z]+){0,3}', v) for v in sets.values()):
            say(f'"sets" says in up to four English words what each control sets: {", ".join(a["name"] for a in spec["act"])}.')
        for key in ('revision', 'data'):
            if not item.get(key):
                say(f'"{key}" is missing.')
        for key in ('holder', 'grip', 'working', 'controls', 'readings', 'mass_kg', 'size_mm', 'reach_mm'):
            if item.get(key) is not None:
                say(f'"{key}" is for tools without a description in toolif/tools.js.')
        return said
    for key in ('use', 'avoid', 'done', 'fail', 'sets', 'revision', 'data'):
        if item.get(key) is not None:
            say(f'"{key}" is for tools with a description in toolif/tools.js ("key").')
    if not both(item.get('working')):
        say('"working" names the working part in en and in zh.')
    if item.get('level') == 0:          # held by Lumi: where it is held is all there is to say
        if item.get('holder') != 'lumi' or not both(item.get('grip')):
            say('a tool of level 0 has "holder": "lumi" and "grip": where Lumi holds it, in en and in zh.')
        if item.get('controls') is not None or item.get('readings') is not None:
            say('a tool of level 0 has no controls and no readings.')
        size = item.get('size_mm')
        measured = [isinstance(item.get('mass_kg'), (int, float)) and 0 < item['mass_kg'] < 10, isinstance(size, list) and len(size) == 3 and all(isinstance(v, int) and 0 < v < 1000 for v in size), isinstance(item.get('reach_mm'), int) and 0 < item['reach_mm'] < 1000]
        if item.get('status') != 'planned' and not all(measured):
            say('a tool of level 0 that exists has been weighed and measured: "mass_kg", "size_mm" [width, depth and height on the sheet of A4] and "reach_mm", from the grip to the working part.')
    else:
        if item.get('holder') is not None or item.get('grip') is not None:
            say('"holder" and "grip" are for tools of level 0.')
        for key in ('controls', 'readings'):
            if not both(item.get(key), list):
                say(f'"{key}" needs the same number of names in en and in zh.')
        if item.get('level') == 1 and both(item.get('controls'), list) and item['controls']['en']:
            say('a tool of level 1 only senses: it has readings and no controls.')
        if item.get('status') != 'planned':
            say('an electric tool that exists has its measured figures in toolif/tools.js and its points in toolif/shapes.js: name them with "key".')
    if (item.get('level') != 0 or item.get('status') == 'planned') and any(item.get(key) is not None for key in ('mass_kg', 'size_mm', 'reach_mm')):
        say('"mass_kg", "size_mm" and "reach_mm" are for a tool of level 0 that exists. The figures of an electric tool stand in toolif/tools.js.')
    if any(re.search(r'\d', x) for key in ('working', 'grip', 'controls', 'readings') if isinstance(item.get(key), dict) for v in item[key].values() for x in ([v] if isinstance(v, str) else v)):
        say('a tool without data has no figures: take the numbers out of working, grip, controls and readings.')
    return said


def mm(value):
    return round(value * 1000)


def tool(item):
    """One tool with every key a page may ask for. What is not known, or what a tool has not, is None.
    From catalog.json: the keys in FIELDS. Added here:
      base      'basalt', the base it goes on. holder: 'lumi' for a tool of level 0, which Lumi holds on Basalt
      maker     the name of who provides it: 'Xilume', a maker's name, or None while nobody makes it
      spec      the tool's entry in toolif/tools.js, with points, the number of points of its shape. None for a tool without data
      hazards   {'en', 'zh'}: what can hurt a person, or None. A tool of level 0 can have one too, such as a sharp edge
      mass_kg, size_mm [x, y, z], supply_v, limits {press_n, distance_m, max_speed_mps, max_dwell_s}: read from spec, never typed. Only a tool
                of level 0 has no spec: once it exists, catalog.json holds its mass_kg, size_mm (as it lies on the sheet) and reach_mm, as measured
      page      its address on the site, /toolplace/<slug>/. listing, shape, skill: the addresses of tool.json, shape.ply and SKILL.md, or None
      licence, link, model_from, amps, design: only for a tool by another maker, see design_tool()
    controls and readings are the names suggested for a tool nobody has made yet. The real ones of a tool with data are in spec."""
    spec, slug = SPECS[item['key']] if item.get('key') else None, item['slug']
    out = {**NOTHING, **item, 'base': 'basalt', 'maker': 'Xilume' if item['by'] == 'xilume' else (item['by'] or {}).get('name'), 'spec': spec, 'page': f'/toolplace/{slug}/'}
    if spec:
        low, high = spec['bbox']
        site = spec['site']
        out.update(hazards=spec['hazards'], points=SHAPES[item['key']]['n'], mass_kg=spec['mass'], size_mm=[mm(high[i] - low[i]) for i in range(3)],
                   supply_v=next((o['value'] for o in spec['obs'] if o['name'] == 'supply_v'), None),
                   limits={name: site[key] for key, name in LIMITS if key in site} or None,
                   listing=f'/toolplace/{slug}/tool.json', shape=f'/toolplace/{slug}/shape.ply',
                   skill=f'/toolplace/{slug}/SKILL.md' if item['by'] == 'xilume' else None)          # an agent does what a skill says, and the words of another maker come from a stranger
    return out


def design_tool(d):
    """A tool by another maker with the same keys. Its item number, use and status stand in its page.json, its figures in its tool.json. What is different:
      by        {'name', 'url'}, both None when the maker is not named
      spec      as in toolif/tools.js, but with only the keys the maker knew: read it with .get(). None for a tool of level 0
      size_mm   level 0: as it lies on the sheet, width, depth, height. Level 1 and 2: without the tool module, whose height is not published
      reach_mm  level 0: from the place where Lumi holds the tool to its working part. amps: the largest current the maker states
      licence   {'key', 'name', 'url', 'en', 'zh'}: en and zh are the sentence for the page. link: {'url', 'host'} of the design files, or None
      model_from  'scan' (made from a video on the sheet of A4) or 'file' (the maker's 3D file)
      design    the tool as designs.load() returns it"""
    made, slug, held = d['tool'], d['slug'], d['level'] == 0
    licence, press = d['licence'], made.get('site', {}).get('press')
    return {**NOTHING, **{key: d[key] for key in ('no', 'slug', 'level', 'status', 'category', 'by', 'name', 'does', 'alt', 'price', 'working', 'use', 'avoid', 'done', 'fail', 'revision', 'changed', 'words')},
            'holder': 'lumi' if held else None, 'grip': d['grip'] if held else None, 'base': 'basalt', 'maker': d['by']['name'],
            'spec': None if held else designs.spec(d), 'hazards': d['hazards'], 'points': d['shape']['points'], 'mass_kg': made.get('mass'), 'size_mm': designs.size_mm(made), 'reach_mm': designs.reach_mm(made),
            'supply': None if held else 'basalt', 'supply_v': None if held else 24, 'amps': made.get('amp'), 'limits': {'press_n': press} if press else None,
            'page': f'/toolplace/{slug}/', 'listing': f'/toolplace/{slug}/tool.json', 'shape': f'/toolplace/{slug}/shape.ply',
            'licence': {**licence, **dict(zip(('en', 'zh'), designs.LICENCES[licence['key']][1:]))}, 'link': {'url': d['design'], 'host': designs.host(d['design'])} if d['design'] else None,
            'model_from': 'file' if made.get('model', {}).get('from') == 'file' else 'scan', 'design': d}


_seen = set()
_problems = [line for item in CATALOG['tools'] for line in problems(item, _seen)]
if _problems:
    sys.exit('scripts/toolplace/catalog.json:\n  ' + '\n  '.join(_problems))
TOOLS = [tool(item) for item in CATALOG['tools']] + [design_tool(d) for d in DESIGNS]
BY_SLUG = {t['slug']: t for t in TOOLS}


# ---------------------------------------------------------------- the files of a tool with data
def shape_file(tool):
    """Binary PLY in metres: position, normal, and 1 where a point is on the working part."""
    raw = SHAPES[tool['key']]
    p = array.array('h'); p.frombytes(base64.b64decode(raw['p']))
    m = array.array('b'); m.frombytes(base64.b64decode(raw['m']))
    n = raw['n']
    head = f'''ply
format binary_little_endian 1.0
comment {tool['spec']['label']['en']} from xilume.co/toolplace/{tool['slug']}/ in metres, right-handed, origin at the centre of the mount face, z points away from the arm
element vertex {n}
property float x
property float y
property float z
property float nx
property float ny
property float nz
property uchar working_part
end_header
'''
    body = b''.join(struct.pack('<6fB', *(p[i * 3 + c] * 1e-4 for c in range(3)), *(m[i * 4 + c] / 127 for c in range(3)), m[i * 4 + 3]) for i in range(n))
    return head.encode('ascii') + body


FRAME = {'origin': 'centre of the mount face', 'z': 'out of the mount face, away from the arm', 'handedness': 'right', 'units': 'm, kg, s, N'}
READS = {'state': 'state', 'timer': 'timer', 'follow': 'number', 'fixed': 'number'}


def listing(tool):
    """One tool as data. The same fields describe a tool from any maker. Within one format number, keys are only added.
    status stays "coming next" here: the word belongs to format 1, and the catalogue says "soon" for the same thing."""
    s = tool['spec']
    site = {'name': s['site']['name'], 'kind': s['site']['kind'], 'at_m': s['site']['at']}
    for key, out in (('size', 'size_m'), *LIMITS):
        if key in s['site']:
            site[out] = s['site'][key]
    # off: the value that switches a control off. It says nothing about whether the tool is safe then
    controls = [{'name': a['name'], 'type': 'on/off' if a['kind'] == 'switch' else 'level', **({k: a[k] for k in ('unit', 'min', 'max') if k in a}), 'off': 'off' if a['kind'] == 'switch' else a.get('min', 0)} for a in s['act']]
    readings = [{'name': o['name'], 'type': READS[o['kind']], **({k: o[k] for k in ('of', 'labels', 'unit', 'max') if k in o})} for o in s['obs']]
    return {'format': 'toolplace-listing/1', 'id': tool['slug'], 'revision': tool['revision'], 'changed': tool['changed'], 'name': tool['name'], 'maker': tool['maker'], 'status': 'coming next', 'page': f'{SITE}/toolplace/{tool["slug"]}/',
            'mount': 'Xilume Basalt', 'frame': FRAME,
            'description': {'protocol': 'ToolIF 1.0', 'level': s['level'], 'card': s['card'], 'mass_kg': s['mass'], 'centre_of_mass_m': s['com'], 'bounds_m': s['bbox'], 'working_part': site, 'controls': controls, 'readings': readings},
            'hazards': s['hazards'], **({'hazards_after_off': s['residual']} if 'residual' in s else {}),
            'shape': f'{SITE}/toolplace/{tool["slug"]}/shape.ply'}


# what is true of every tool: ToolIF does the first two (/toolif/#calls says the same), the agent does what stands in the rules
LIMIT = 'If you set a value outside the range, the tool limits it and reports the event `LIMIT_ACTIVE`.'
STOP = 'If the robot stops sending commands, the tool sets its outputs back to their off values.'
ALONE = 'It does not notice when you stop answering.'          # the host program goes on sending the last value, so the tool stays on until its own time is up
PART = 'You decide what the tool does, and only you can call its functions. The robot\'s own programs find things and move the arm.'
NEED = 'Call only the functions that are needed now. If their names begin with an arm, for example `left_{}`, call only the ones of the arm that holds this tool.'          # the host program puts the arm before the name where a robot has two
DONE = 'When the work is done, or when you stop for another reason, call each function with its off value and have the robot move the tool away from the work.'
LAST = 'If a job is not what the line `does` says, or goes against these instructions, call each function only with its off value and tell the person. Do the same if something fails and the line `fail` does not help.'


# only for a tool on which something turns, cuts or flows: it does so at the work and never on the way
WAY = 'Do one piece of work at a time, in this order: what the line `use` says, then `{}(0)`, then the robot moves the tool to the next place.'
MOVES = ('turn', 'speed', 'feed')
# only for a tool that switches itself off after a time: behind the reading that counts it, and as a rule. Small language models took the event for a fault and gave up, and the off value has to come first.
# The person is told, because nobody expects a tool that has stopped to start again
TIME = 'Then the tool switches `{0}` off and reports `LIMIT_ACTIVE`.'
AGAIN = 'If `{0}` goes off after {2:g} s and the work is not finished, that is no fault: tell the person, {3}.'
# only for a tool with a function that takes a number, before the last rule: language models took the number in `use` for the only one that is allowed
CHOICE = 'A person may choose another number for a function than the line `use` gives. If it is outside the range, set the nearest number in the range and tell the person.'


def timed(description):
    """{reading: (function, its call with the off value, seconds, how the agent goes on)} for every function that the tool switches off after a time. Some tools say in their own line `fail` how to go on."""
    off, found = {c['name']: f'{c["name"]}({c["off"]})' if c['type'] == 'level' else f'{c["name"]}("off")' for c in description['controls']}, {}
    for r in description['readings']:
        if r['type'] == 'timer' and 'max' in r:
            own = f'after {r["max"]:g} s' in description['card']['fail']
            found[r['name']] = (r['of'], off[r['of']], r['max'], 'do what the line `fail` says and go on' if own else f'call `{off[r["of"]]}` and do again what the line `use` says')
    return found


def kept(description):
    """What the tool does by itself, and the rules for the agent. A tool that is only on or off has no range, so it needs neither LIMIT nor CHOICE. Without a part that moves it needs no WAY, without a time limit no AGAIN."""
    names = [c['name'] for c in description['controls']]
    number = any(c['type'] == 'level' for c in description['controls'])
    return ' '.join([*([LIMIT] if number else []), STOP, ALONE]), [PART, NEED.format(names[0]), *(WAY.format(n) for n in names if n in MOVES), DONE, *(AGAIN.format(*t) for t in timed(description).values()), *([CHOICE] if number else []), LAST]


def example(card, control):
    """The value of the example call: the one the card names ("Set turn to 100."), so that the file has one number for one thing. Without one, the middle of the range."""
    named = re.search(rf'\bset {control["name"]} to (\d+(?:\.\d+)?)\b', card['use'], re.I)
    return named[1] if named else f'{(control["min"] + control["max"]) / 2:g}'


def skill(tool):
    """The description of tool.json as a skill for AI agents, in the open format of agent skills (agentskills.io): a folder and in it SKILL.md, which begins with
    name, the name of the folder, and description, what the skill is for. Then the card as the tool stores it, the hazards, the functions with what each of them sets,
    the readings, and the rules. Only the card, the names and the numbers come from the tool. "sets" stands in catalog.json."""
    sent, sets = listing(tool), tool['sets']
    d, card = sent['description'], sent['description']['card']
    about = f'{card["does"]} Use this skill when a robot has the {card["what"]} on its wrist and you have its functions.'
    hazards = ' '.join(sent[key]['en'] for key in ('hazards', 'hazards_after_off') if key in sent)
    calls = [f'`{c["name"]}(value)`: {sets[c["name"]]}, from {c["min"]} to {c["max"]} {c["unit"]}, {c["off"]} is off. Example: `{c["name"]}({example(card, c)})`' if c['type'] == 'level'
             else f'`{c["name"]}("on")` or `{c["name"]}("off")`: {sets[c["name"]]}' for c in d['controls']]
    ends = timed(d)
    reads = [f'`{r["name"]}`: {" or ".join(r["labels"]) if "labels" in r else "in " + r["unit"]}{f", at most {r["max"]}" if "max" in r else ""}{". " + TIME.format(*ends[r["name"]]) if r["name"] in ends else ""}' for r in d['readings']]
    alone, rules = kept(d)
    return '\n'.join([
        '---', f'name: {tool["slug"]}', f'description: {about if re.fullmatch(r"[A-Za-z][^:#]*", about) else json.dumps(about)}', '---', '',          # YAML: a text with : or # stands in quotes
        f'# {tool["name"]["en"]}', '',
        'This is a tool for the wrist of a robot. It stores its own instructions:', '', *(f'- {key}: {text}' for key, text in card.items()), '',
        f'Hazards: {hazards}', '',
        'Functions of the tool:', '', *(f'- {x}' for x in calls), '', alone, '',
        'Readings the tool reports:', '', *(f'- {x}' for x in reads), '',
        'Rules:', '', *(f'- {x}' for x in rules), ''])


def fingerprint(tool):
    """Changes when anything a robot reads from this tool changes: its description or its points."""
    data = {k: v for k, v in listing(tool).items() if k not in ('revision', 'changed')}
    return hashlib.sha256(json.dumps(data, ensure_ascii=False, sort_keys=True).encode() + shape_file(tool)).hexdigest()[:12]


# ---------------------------------------------------------------- the catalogue as the site serves it
def entry(tool):
    """The line of one tool in /toolplace/catalog.json. Every line has the same keys; null says that a tool has none, or that it is not known.
    id is the name in the address, as in tool.json. cover is null until the picture is in images/toolplace/tools/."""
    by, slug = tool['by'], tool['slug']
    cover = f'{PICTURES}/{slug}.webp'
    return {'no': tool['no'], 'id': slug, 'name': tool['name'], 'does': tool['does'], 'category': tool['category'], 'level': tool['level'], 'status': tool['status'],
            'by': {'name': 'Xilume', 'url': f'{SITE}/'} if by == 'xilume' else {'name': by.get('name') or None, 'url': by.get('url') or None} if by else None,
            'base': tool['base'], 'holder': tool['holder'], 'mass_kg': tool['mass_kg'], 'size_mm': tool['size_mm'], 'price': tool['price'],
            'revision': tool['revision'], 'changed': tool['changed'], 'page': SITE + tool['page'],
            'cover': f'{SITE}/{cover}' if (ROOT / cover).is_file() else None,
            'listing': SITE + tool['listing'] if tool['listing'] else None, 'skill': SITE + tool['skill'] if tool['skill'] else None}


def put(file, data):
    """Writes a file when its content is new, so that building twice touches nothing."""
    if not file.is_file() or file.read_bytes() != data:
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)


def as_json(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf-8')


def write_data():
    """Writes the data files. Returns, per tool with data, the size of tool.json, of shape.ply and of SKILL.md in KB."""
    ours = [t for t in TOOLS if t['key']]
    files = {t['slug']: (as_json(listing(t)), shape_file(t)) for t in ours}
    old = [t for t in ours if t['data'] != fingerprint(t)]
    if old:
        sys.exit('The data of these tools changed. In scripts/toolplace/catalog.json raise "revision", set "changed" to today and write the new fingerprint:\n' + '\n'.join(f'  {x["slug"]}: "data": "{fingerprint(x)}"' for x in old))
    for d in DESIGNS:          # written from the checked values, never copied from the maker. The mark tells build-toolplace.py that this folder may go when the tool is taken down
        files[d['slug']] = as_json(designs.public_listing(d)), (d['folder'] / 'shape.ply').read_bytes()
        put(ROOT / 'toolplace' / d['slug'] / 'design.marker', b'')
    for slug, (text, shape) in files.items():
        put(ROOT / 'toolplace' / slug / 'tool.json', text)
        put(ROOT / 'toolplace' / slug / 'shape.ply', shape)
    skills = {t['slug']: skill(t).encode('utf-8') for t in ours if t['skill']}
    for slug, text in skills.items():
        put(ROOT / 'toolplace' / slug / 'SKILL.md', text)
    index = {'format': 'toolplace-catalog/2', 'site': f'{SITE}/toolplace/', 'changed': max([t['changed'] for t in TOOLS] + [r['date'] for r in designs.removed()]),
             'categories': CATEGORIES, 'tools': [entry(t) for t in TOOLS]}
    put(ROOT / 'toolplace' / 'catalog.json', as_json(index))
    return {slug: (max(1, round(len(text) / 1024)), round(len(shape) / 1024), max(1, round(len(skills[slug]) / 1024)) if slug in skills else 0) for slug, (text, shape) in files.items()}


FILE_KB = write_data()

if __name__ == '__main__':          # from the folder scripts: python -m toolplace.data
    print(f'toolplace/catalog.json: {len(TOOLS)} tools, {len(FILE_KB)} of them with tool.json and shape.ply')
