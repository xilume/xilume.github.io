"""The library of robot arms as data: what a row holds, whether Basalt goes onto the flange, and the public files.

The list is scripts/toolplace/arms.json. Rows come in with scripts/import-arms.py. Every figure is copied from a document of the maker,
whose address stands in the row; what we did not find in a public document is null and never guessed. docs/TOOLPLACE.md says how to add an arm."""
import csv
import io
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LIST = HERE / 'arms.json'

TEXT, NUMBER, WORDS, LINES = 'text', 'number', 'two languages', 'list'
# field: (kind, may be null). The order is the order in the files.
FIELDS = {
    'id': (TEXT, False), 'maker': (TEXT, False), 'maker_zh': (TEXT, True), 'series': (TEXT, True), 'model': (TEXT, False), 'also': (LINES, False),
    'kind': (TEXT, False), 'axes': (NUMBER, True),
    'payload_kg': (NUMBER, True), 'payload_note': (WORDS, True), 'reach_mm': (NUMBER, True), 'reach_note': (WORDS, True), 'mass_kg': (NUMBER, True), 'mass_note': (WORDS, True), 'repeat_mm': (NUMBER, True),
    'flange': (WORDS, True), 'pcd_mm': (NUMBER, True), 'holes': (NUMBER, True), 'thread': (TEXT, True),
    'supply_v': (LINES, True), 'supply_a': (NUMBER, True), 'supply_note': (WORDS, True), 'bus': (LINES, True), 'bus_note': (WORDS, True),
    # sold: current, or ended when the maker names a successor or no longer sells the arm. The pages say 旧型号 / Earlier model.
    'sold': (TEXT, False), 'basalt': (TEXT, False), 'source': (TEXT, False), 'source_flange': (TEXT, True), 'source_wrist': (TEXT, True), 'flange_from': (TEXT, True)}
KINDS = {'cobot': ('Cobot', '协作机械臂'), 'industrial': ('Industrial robot', '工业机器人'), 'scara': ('SCARA', 'SCARA'), 'desktop': ('Desktop arm', '桌面机械臂'),
         'dual': ('Dual-arm robot', '双臂机器人'), 'palletizer': ('Palletizer', '码垛机器人'), 'delta': ('Delta robot', '并联机器人')}
# What the wrist offers, with the words of the pages. wires: plain wires through the arm that a customer may use, no supply and no bus of their own.
BUSES = {'RS-485': ('RS-485', 'RS-485'), 'CAN': ('CAN', 'CAN'), 'EtherCAT': ('EtherCAT', 'EtherCAT'), 'Ethernet': ('Ethernet', '以太网'), 'PROFINET': ('PROFINET', 'PROFINET'), 'PROFIBUS': ('PROFIBUS', 'PROFIBUS'),
         'IO-Link': ('IO-Link', 'IO-Link'), 'USB': ('USB', 'USB'), 'RS-232': ('RS-232', 'RS-232'), 'DIO': ('Digital I/O', '数字量 I/O'), 'wires': ('Free wires', '用户线'), 'other': ('Other', '其他')}
FITS = {'yes': ('Basalt supports it', 'Basalt 支持'), 'plate': ('Adapter plate first', '先装转接板'), 'ask': ('To be confirmed', '待确认'), 'no': ('Not supported yet', '暂不支持')}
# The adapter plates of Xilume: a plate bolts to the flange, and Basalt bolts to the plate. Xilume decides for which arms there is one (docs/WEBSITE_CONTEXT.md,
# 2026-12-30). It is never worked out from the hole pattern: another arm with the same holes gets the plate only when it is added here.
# There is one plate today, so its name is written out in site.js, integration/integration.js, SAY in core.py and base.py (f_plate and the list of what else is
# needed). site.js also knows the arms (PLATED), for orders that were kept before they had a plate. scripts/test-toolplace.py compares names and arms.
PLATES = {'b601': {'name': ('B601 plate', 'B601 转接板'), 'flange': (27, 6, 'M3'), 'arms': ('seeed-rebot-arm-b601-dm', 'seeed-rebot-arm-b601-rs')}}

# Arms that many people own, in the order in which the library and the finder show them before anybody searches: cobots first, then small and desktop
# arms, then one or two of every other kind. This is a choice of ours, not a ranking by sales.
COMMON = ('universal-robots-ur5e', 'franka-robotics-franka-research-3', 'ufactory-xarm-6', 'jaka-zu-5', 'universal-robots-ur10e', 'dobot-cr5a', 'aubo-i5', 'elite-robots-cs66',
          'universal-robots-ur3e', 'fanuc-crx-10ia-l', 'fairino-fr5', 'abb-gofa-crb-15000-5-0-95', 'kuka-lbr-iiwa-7-r800', 'techman-robot-tm5-900', 'doosan-robotics-m1013', 'realman-rm65-b',
          'seeed-rebot-arm-b601-dm', 'seeed-rebot-arm-b601-rs', 'agilex-robotics-piper', 'kinova-gen3-7-axes', 'hans-e05', 'flexiv-rizon-4', 'universal-robots-ur20', 'ufactory-lite-6', 'duco-gcr5-910', 'rokae-sr4',
          'yaskawa-hc10dtp', 'kuka-lbr-iisy-8-r930', 'ufactory-xarm-7', 'dobot-magician-e6', 'therobotstudio-so-101', 'elephant-robotics-mycobot-280', 'trossen-viperx-300-6dof', 'niryo-ned2',
          'annin-ar4-mk5', 'unitree-robotics-z1-pro', 'mecademic-meca500', 'denso-cobotta', 'fanuc-lr-mate-200id-7l', 'abb-irb-120-3-0-6', 'kuka-kr-6-r900-2', 'yaskawa-gp8',
          'abb-irb-1200-7-0-7', 'staubli-tx2-60', 'kawasaki-rs007l', 'epson-ls6-b602', 'fanuc-sr-6ia', 'abb-irb-14000', 'abb-irb-360-1-1130', 'rethink-robotics-sawyer')
FIRST = ('cobot', 'desktop', 'dual', 'industrial', 'scara', 'palletizer', 'delta')


def basalt(row):
    """Does Basalt go onto this flange? Its hole pattern is ISO 9409-1-50-4-M6: four M6 on a 50 mm circle, 90 degrees apart.
    The patterns with seven or eight M6 on the same circle hold these four holes. yes, no, or ask when we found too little to know:
    no flange at all, a 50 mm circle without the number or the thread of its holes and nothing in its text that rules M6 out, holes on a circle
    that nobody could read, or a flange of the maker that is bought extra and has this pattern. plate when the holes are others and there is an
    adapter plate for this arm."""
    said = row.get('flange')
    said = said if isinstance(said, str) else (said or {}).get('en', '')
    circle, holes, thread = row.get('pcd_mm'), row.get('holes'), row.get('thread')
    if circle == 50 and thread == 'M6' and holes in (4, 7, 8) or re.search(r'\b(?:9409-1-A?)?50-[478]-M6\b', said):
        return 'yes'
    if not said and not circle or 'circle not known' in said or re.search(r'\boptional\b.*\b[478] × M6 on (?:a )?50 mm\b', said):
        return 'ask'
    if circle == 50 and not (holes and thread) and thread in (None, 'M6') and may_be_m6(said):
        return 'ask'
    return 'plate' if plate(row) else 'no'


def plate(row):
    """The adapter plate for this arm, or None. The flange has to be the one the plate is made for: when the maker changes it, the arm is 'no' again."""
    return next((p for p in PLATES.values() if row.get('id') in p['arms'] and (row.get('pcd_mm'), row.get('holes'), row.get('thread')) == p['flange']), None)


def may_be_m6(said):
    """Do the hole sizes in the text of a flange leave room for M6? An M6 hole is drawn with 5 mm (the core) to 6.6 mm (a screw goes through).
    Text without a hole size leaves it open. The circle itself and pin holes are not screw holes."""
    sizes = [float(size) for size in re.findall(r'(?<![\d.])(\d+(?:\.\d+)?) mm\b(?! (?:bolt )?circle| pin)', said)]
    return not sizes or any(5 <= size <= 6.6 for size in sizes)


# A note beside a figure that really limits it. Everything else a note says (other pins, shared pins, a second connector, Ethernet beside it) leaves the figure as it is.
LINE = re.compile(r'\bCAN\b(?! FD)|DeviceNet|RS-485')
LIMITS_BUS = re.compile(r'Modbus|DeviceNet'          # the arm speaks one protocol on the line
                        r'|\boptional\b|\boptions?\b|\bon request\b|\bdepending on the version\b|\bin one version\b'          # not every arm of this model has the line
                        r'|maker[’\']s own|arm[’\']s own|other devices may not|media flange'          # the line is there for one hand, or with one flange only
                        r'|\bmanual of\b|\bnot stated\b', re.I)          # the figure belongs to another model, or it is not given
LIMITS_SUPPLY = re.compile(r'\bper (?:M\d+ )?pin\b|\bover one\b|\btogether\b|\bfuse\b|\bonly with\b|\bat the signal connector\b|\bmanual of\b|\bnot stated\b', re.I)


def doubts(row):
    """The figures of the wrist that a note takes back, as a set of 'bus' and 'supply': the base page then says "to be confirmed" where the figure alone would match.
    bus: the wrist has CAN or RS-485, and the note limits this line. A sentence of the note that names only another bus ("Gigabit Ethernet is a separate, optional
    connector") says nothing about it. supply: 24 V with 3 A or more, and the note says that one pin gives less, or that it needs something else."""
    out, buses = set(), set(row.get('bus') or [])
    note = words(row.get('bus_note'))
    if note and buses & {'CAN', 'RS-485'}:
        said = [part for part in re.split(r'(?<=[a-z\d)])[.] ', note) if LINE.search(part) or not re.search(r'Ethernet|EtherCAT|PROFI', part)]
        if any(LIMITS_BUS.search(part) for part in said):
            out.add('bus')
    if 24 in (row.get('supply_v') or []) and (row.get('supply_a') or 0) >= 3 and LIMITS_SUPPLY.search(words(row.get('supply_note'))):
        out.add('supply')
    return out


def problems(row):
    """What is wrong with a row, as sentences. Empty when it is in order."""
    out = [f'{name} is not a field' for name in row if name not in FIELDS]
    for name, (kind, empty) in FIELDS.items():
        value = row.get(name)
        if value is None:
            if not empty:
                out.append(f'{name} is missing')
        elif kind == TEXT and not (isinstance(value, str) and value.strip()):
            out.append(f'{name} must be text')
        elif kind == NUMBER and (isinstance(value, bool) or not isinstance(value, (int, float)) or value <= 0):
            out.append(f'{name} must be a number above 0')
        elif kind == LINES and not isinstance(value, list):
            out.append(f'{name} must be a list')
        elif kind == WORDS and not (isinstance(value, str) and value or isinstance(value, dict) and set(value) == {'en', 'zh'} and all(value.values())):
            out.append(f'{name} must be text, or en and zh')
    if out:
        return out
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', row['id']):
        out.append('id: small letters, figures and single hyphens')
    if row['kind'] not in KINDS:
        out.append(f'kind {row["kind"]} is unknown')
    if row['sold'] not in ('current', 'ended'):
        out.append('sold is current or ended')
    out += [f'bus {b} is unknown' for b in row.get('bus') or [] if b not in BUSES]
    out += [f'{name} is no web address' for name in ('source', 'source_flange', 'source_wrist') if row.get(name) and not re.fullmatch(r'https?://[^\s"<>]+', row[name])]
    if row['basalt'] != basalt(row):
        out.append(f'basalt must be {basalt(row)}')
    for name in ('payload_note', 'reach_note', 'mass_note', 'supply_note', 'bus_note'):
        for text in (row[name].values() if isinstance(row.get(name), dict) else [row[name]] if row.get(name) else []):
            if len(text) > 180 or re.search(r'[.。]$', text):
                out.append(f'{name}: at most 180 characters, no full stop at the end')
    return out


def tidy(row):
    """The row with exactly the fields of this file, in their order. A whole number is written without a decimal point."""
    plain = lambda v: int(v) if isinstance(v, float) and v.is_integer() else v
    return {name: [plain(x) for x in row[name]] if isinstance(row.get(name), list) else plain(row.get(name)) for name in FIELDS}


def order(rows):
    return sorted(rows, key=lambda r: (r['maker'].lower(), r['payload_kg'] or 0, r['reach_mm'] or 0, r['id']))


def ranked(rows):
    """The order of list.json and of the library before anybody sorts: the common arms, then what is sold today by kind and maker, then what is no longer sold.
    An arm without a figure for the payload comes last among those of its maker."""
    place = {name: i for i, name in enumerate(COMMON)}
    lost = [name for name in COMMON if name not in {r['id'] for r in rows}]
    if lost:
        print('armdata.COMMON names arms that are not in the library:', ', '.join(lost))
    return sorted(rows, key=lambda r: (place.get(r['id'], len(place)), r['sold'] == 'ended', FIRST.index(r['kind']), r['maker'].lower(), r['payload_kg'] is None, r['payload_kg'] or 0, r['reach_mm'] or 0, r['id']))


def load():
    return json.loads(LIST.read_text(encoding='utf-8'))


def save(rows, checked):
    """One row per line: a change of one figure is a change of one line in the history."""
    lines = ',\n'.join('    ' + json.dumps(tidy(r), ensure_ascii=False) for r in order(map(tidy, rows)))
    LIST.write_text('{\n  "_": "Robot arms. Fields and rules: scripts/toolplace/armdata.py. Add rows with scripts/import-arms.py.",\n'
                    f'  "checked": "{checked}",\n  "arms": [\n{lines}\n  ]\n}}\n', encoding='utf-8', newline='\n')


def words(value, zh=False):
    return '' if value is None else value if isinstance(value, str) else value['zh' if zh else 'en']


def slug(maker):
    """The address of a maker's page: Han's Robot -> hans-robot."""
    plain = maker.lower().replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue').replace("'", '')
    return re.sub(r'[^a-z0-9]+', '-', plain).strip('-')


def short(row):
    """One arm as a list for list.json, in the order of COLUMNS. Empty fields at the end are left away."""
    flange = row['flange']
    texts = (flange['en'], flange['zh']) if isinstance(flange, dict) else (flange or '', '')
    out = [row['id'], None, row['model'], row['series'] or '', list(KINDS).index(row['kind']), row['axes'] or 0, row['payload_kg'] or 0, row['reach_mm'] or 0, row['basalt'][0],
           texts[0], '' if texts[1] == texts[0] else texts[1], row['supply_v'] if row['supply_v'] is None else '/'.join(str(v) for v in row['supply_v']), row['supply_a'] or 0,
           row['bus'] if row['bus'] is None else ' '.join(row['bus']), row['mass_kg'] or 0, row['repeat_mm'] or 0, 1 if row['sold'] == 'ended' else 0, '|'.join(row['also'])]
    while out[-1] in (0, ''):
        out.pop()
    return out


COLUMNS = ['id', 'maker', 'model', 'series', 'kind', 'axes', 'kg', 'mm', 'basalt', 'flange', 'flange_zh', 'volt', 'ampere', 'bus', 'mass', 'repeat', 'ended', 'also']


def write_list(rows, checked, file):
    """list.json: every arm in a few bytes, for the finder on the pages and the library, in the order of ranked(). 0 or '' or missing at the end: no public figure found;
    volt and bus: null no public figure found, '' none. kind is a place in kinds, maker a place in makers, basalt y, p (plate), a (ask) or n."""
    makers = sorted({(r['maker'], r['maker_zh'] or '') for r in rows}, key=lambda m: m[0].lower())
    place = {m[0]: i for i, m in enumerate(makers)}
    lines = []
    for r in ranked(rows):
        line = short(r)
        line[1] = place[r['maker']]
        lines.append(json.dumps(line, ensure_ascii=False, separators=(',', ':')))
    head = json.dumps({'format': 'toolplace-arms-list/1', 'checked': checked, 'columns': COLUMNS, 'kinds': list(KINDS), 'makers': [[m, zh, slug(m)] for m, zh in makers]}, ensure_ascii=False, separators=(',', ':'))
    file.write_text(head[:-1] + ',"arms":[\n' + ',\n'.join(lines) + '\n]}\n', encoding='utf-8', newline='\n')


def write_public(rows, checked, site='https://xilume.co'):
    """The files anybody may read: arms.json with everything, arms.csv with the same columns for a spreadsheet program, and list.json, the short form for the pages."""
    folder = ROOT / 'toolplace' / 'arms'
    folder.mkdir(parents=True, exist_ok=True)
    write_list(rows, checked, folder / 'list.json')
    about = {'payload_kg': 'as published by the maker, for a load close to the flange', 'reach_mm': 'as published by the maker', 'flange': 'hole pattern of the tool flange',
             'supply_v': 'voltages at the wrist or tool connector; [] none, null no public figure found', 'bus': 'interfaces at the wrist; wires: free wires through the arm for the customer, DIO: digital signals; [] none, null no public figure found',
             'basalt': 'yes: the flange takes Basalt (ISO 9409-1-50-4-M6). plate: another hole pattern, an adapter plate goes between the flange and Basalt. no: another hole pattern. ask: no public figure found for the flange or its screws',
             'flange_from': 'tool-maker: the flange comes from the mounting list of a maker of end effectors', 'source': 'public document the figures were copied from'}
    lines = ',\n'.join(json.dumps(tidy(r), ensure_ascii=False, separators=(',', ':')) for r in rows)
    head = json.dumps({'format': 'toolplace-arms/2', 'site': f'{site}/toolplace/arms/', 'checked': checked, 'about': about}, ensure_ascii=False)
    (folder / 'arms.json').write_text(f'{head[:-1]}, "arms": [\n{lines}\n]}}\n', encoding='utf-8', newline='\n')
    out = io.StringIO()
    sheet = csv.writer(out, lineterminator='\r\n')
    sheet.writerow(FIELDS)
    for r in rows:
        cell = lambda v: '' if v is None else ('none' if not v else ' / '.join(str(x) for x in v)) if isinstance(v, list) else words(v) if isinstance(v, dict) else v
        sheet.writerow(['; '.join(r[n]) if n == 'also' else cell(r[n]) for n in FIELDS])          # other names: no "none", an arm without them is no finding
    (folder / 'arms.csv').write_bytes(b'\xef\xbb\xbf' + out.getvalue().encode('utf-8'))
