"""Data files: one listing and one shape per tool, and the catalogue."""
import array
import base64
import json
import struct

from .core import BRIEFS, ROOT, SHAPES, SITE, TOOLS, size

def shape_file(tool):
    """Binary PLY in metres: position, normal, and 1 where a point is on the working part."""
    raw = SHAPES[tool['key']]
    p = array.array('h'); p.frombytes(base64.b64decode(raw['p']))
    m = array.array('b'); m.frombytes(base64.b64decode(raw['m']))
    n = raw['n']
    head = f'''ply
format binary_little_endian 1.0
comment {tool['spec']['label']['en']} from xilume.co/toolplace/{tool['slug']}/ in metres, origin on the mount face, z points away from the arm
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


def listing(tool):
    """One tool as data. The same fields describe a tool from any maker."""
    s = tool['spec']
    site = {'name': s['site']['name'], 'kind': s['site']['kind'], 'at_m': s['site']['at']}
    for key, out in (('size', 'size_m'), ('press', 'press_n'), ('speed', 'max_speed_mps'), ('dwell', 'max_dwell_s')):
        if key in s['site']:
            site[out] = s['site'][key]
    controls = [{'name': a['name'], 'type': 'on/off' if a['kind'] == 'switch' else 'level', **({k: a[k] for k in ('unit', 'min', 'max') if k in a})} for a in s['act']]
    readings = [{'name': o['name'], **({'unit': o['unit']} if 'unit' in o else {}), **({'max': o['max']} if 'max' in o else {})} for o in s['obs']]
    return {'format': 'toolplace-listing/1', 'id': tool['slug'], 'name': tool['name'], 'maker': tool['maker'], 'status': 'coming next', 'page': f'{SITE}/toolplace/{tool["slug"]}/',
            'mount': 'Xilume Basalt', 'description': {'protocol': 'ToolIF 1.0', 'level': s['level'], 'card': s['card'], 'mass_kg': s['mass'], 'centre_of_mass_m': s['com'], 'bounds_m': s['bbox'], 'working_part': site, 'controls': controls, 'readings': readings},
            'shape': f'{SITE}/toolplace/{tool["slug"]}/shape.ply'}


def write_data():
    sizes = {}
    for tool in TOOLS:
        folder = ROOT / 'toolplace' / tool['slug']
        folder.mkdir(parents=True, exist_ok=True)
        text, shape = json.dumps(listing(tool), ensure_ascii=False, indent=2) + '\n', shape_file(tool)
        (folder / 'tool.json').write_text(text, encoding='utf-8', newline='\n')
        (folder / 'shape.ply').write_bytes(shape)
        sizes[tool['slug']] = (max(1, round(len(text.encode()) / 1024)), round(len(shape) / 1024))
    index = {'format': 'toolplace-catalog/1', 'site': f'{SITE}/toolplace/',
             'tools': [{'id': x['slug'], 'name': x['name'], 'does': x['does'], 'maker': x['maker'], 'status': 'coming next', 'mass_kg': x['spec']['mass'], 'size_mm': size(x), 'listing': f'{SITE}/toolplace/{x["slug"]}/tool.json'} for x in TOOLS],
             'briefs': [{'id': b['slug'], 'name': b['name'], 'does': b['does'], 'level': b['level'], 'page': f'{SITE}/toolplace/briefs/#{b["slug"]}'} for b in BRIEFS]}
    (ROOT / 'toolplace' / 'catalog.json').write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    return sizes


FILE_KB = write_data()
