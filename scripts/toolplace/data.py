"""Data files: one listing and one shape per tool, and the catalogue."""
import array
import base64
import hashlib
import json
import shutil
import struct
import sys

from . import designs
from .core import BRIEFS, DESIGNS, ROOT, SHAPES, SITE, size, TOOLS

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
    """One tool as data. The same fields describe a tool from any maker. Within one format number, keys are only added."""
    s = tool['spec']
    site = {'name': s['site']['name'], 'kind': s['site']['kind'], 'at_m': s['site']['at']}
    for key, out in (('size', 'size_m'), ('press', 'press_n'), ('distance', 'distance_m'), ('speed', 'max_speed_mps'), ('dwell', 'max_dwell_s')):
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


def fingerprint(tool):
    """Changes when anything a robot reads from this tool changes: its description or its points."""
    data = {k: v for k, v in listing(tool).items() if k not in ('revision', 'changed')}
    return hashlib.sha256(json.dumps(data, ensure_ascii=False, sort_keys=True).encode() + shape_file(tool)).hexdigest()[:12]


def write_designs():
    """The files of the designs by other makers. tool.json is written from the checked values, never copied from the maker.
    design.marker tells build-toolplace.py that it may delete the folder when the design is taken down."""
    for d in DESIGNS:
        folder = ROOT / 'toolplace' / d['slug']
        folder.mkdir(parents=True, exist_ok=True)
        (folder / 'design.marker').write_bytes(b'')
        (folder / 'tool.json').write_text(json.dumps(designs.public_listing(d), ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
        for name in ('shape.ply', 'picture.webp'):
            if (d['folder'] / name).is_file():
                shutil.copyfile(d['folder'] / name, folder / name)
        for name in ('points-day', 'points-night') if 'art' in d else ():
            shutil.copyfile(d['folder'] / 'pictures' / f'{name}.webp', folder / f'{name}.webp')


def write_data():
    """Writes the data files. Returns, per tool, the size of tool.json and of shape.ply in KB."""
    sizes, old = {}, [tool for tool in TOOLS if tool['data'] != fingerprint(tool)]
    if old:
        sys.exit('The data of these tools changed. In scripts/toolplace/catalog.json raise "revision", set "changed" to today and write the new fingerprint:\n' + '\n'.join(f'  {x["slug"]}: "data": "{fingerprint(x)}"' for x in old))
    for tool in TOOLS:
        folder = ROOT / 'toolplace' / tool['slug']
        folder.mkdir(parents=True, exist_ok=True)
        text, shape = json.dumps(listing(tool), ensure_ascii=False, indent=2) + '\n', shape_file(tool)
        (folder / 'tool.json').write_text(text, encoding='utf-8', newline='\n')
        (folder / 'shape.ply').write_bytes(shape)
        sizes[tool['slug']] = (max(1, round(len(text.encode()) / 1024)), round(len(shape) / 1024))
    write_designs()
    index = {'format': 'toolplace-catalog/1', 'site': f'{SITE}/toolplace/', 'changed': max(x['changed'] for x in TOOLS + DESIGNS),
             'tools': [{'id': x['slug'], 'name': x['name'], 'does': x['does'], 'maker': x['maker'], 'status': 'coming next', 'level': x['spec']['level'], 'mass_kg': x['spec']['mass'], 'size_mm': size(x), 'revision': x['revision'], 'changed': x['changed'], 'page': f'{SITE}/toolplace/{x["slug"]}/', 'listing': f'{SITE}/toolplace/{x["slug"]}/tool.json'} for x in TOOLS] + [designs.catalog_entry(d) for d in DESIGNS],
             'briefs': [{'id': b['slug'], 'name': b['name'], 'does': b['does'], 'level': b['level'], 'page': f'{SITE}/toolplace/briefs/#{b["slug"]}'} for b in BRIEFS]}
    (ROOT / 'toolplace' / 'catalog.json').write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    return sizes


FILE_KB = write_data()
