#!/usr/bin/env python3
"""Bring rows into the library of robot arms, scripts/toolplace/arms.json.

    python scripts/import-arms.py FILE [FILE ...]        rows from research files: { "rows": [ ... ] } or a plain list
    python scripts/import-arms.py                        only check the list and write it in order again
    --month 2026-12      the month in which the figures were checked, shown on the page
    --replace            the files are the whole list; rows that are not in them go
    --dry                say what would change and write nothing

A row with a known id replaces the old one. Fields and rules: scripts/toolplace/armdata.py. The field "basalt" is computed here.
Fields that only the research needs (quote_flange, unsure) are left out. Standard library only.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from toolplace import armdata  # noqa: E402

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument('files', nargs='*', type=Path)
parser.add_argument('--month')
parser.add_argument('--replace', action='store_true')
parser.add_argument('--dry', action='store_true')
args = parser.parse_args()
if args.replace and not args.files:
    parser.error('--replace needs the files that are the whole list')
if args.month and not re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])', args.month):
    parser.error('--month is written 2026-12')


def clean(note):
    """A note stands in a table: no full stop at its end."""
    return {k: clean(v) for k, v in note.items()} if isinstance(note, dict) else re.sub(r'\s*(?<!etc)[.。]$', '', note.strip())


old = armdata.load()
rows = {} if args.replace else {r['id']: r for r in old['arms']}
before, came = {r['id'] for r in old['arms']}, Counter()
for file in args.files:
    data = json.loads(file.read_text(encoding='utf-8'))
    for row in data['rows'] if isinstance(data, dict) else data:
        row = {k: v for k, v in row.items() if k not in ('quote_flange', 'unsure')}
        if not row.get('id'):
            sys.exit(f'Nothing was written.\n  {file}: a row has no id: {str(row)[:120]}')
        for name in ('payload_note', 'reach_note', 'mass_note', 'supply_note', 'bus_note', 'flange'):
            if row.get(name):
                row[name] = clean(row[name])
        row['basalt'] = armdata.basalt(row)
        came[row['id']] += 1
        rows[row['id']] = row
for row in rows.values():          # the rule may have changed since a row came in: it is worked out again for all of them
    row['basalt'] = armdata.basalt(row)
bad = [f'{i}: comes {n} times' for i, n in came.items() if n > 1]
for i, row in rows.items():
    bad += [f'{i}: {p}' for p in armdata.problems(row)]
# the same arm under two ids: two researchers met at the edge of their groups
same = {}
for i, row in rows.items():
    same.setdefault(re.sub(r'[^a-z0-9]', '', (row['maker'] + row['model']).lower()), []).append(i)
bad += [f'{" and ".join(ids)}: the same maker and model' for ids in same.values() if len(ids) > 1]
makers = {}
for row in rows.values():
    makers.setdefault(re.sub(r'[^a-z0-9]|robotics?|robots?$', '', row['maker'].lower()), set()).add((row['maker'], row.get('maker_zh')))
bad += [f'maker written in more than one way: {sorted(map(str, names))}' for names in makers.values() if len(names) > 1]
if bad:
    sys.exit('Nothing was written.\n  ' + '\n  '.join(bad[:80]) + (f'\n  ... and {len(bad) - 80} more' if len(bad) > 80 else ''))
count = Counter(r['basalt'] for r in rows.values())
print(f'{len(rows)} arms by {len({r["maker"] for r in rows.values()})} makers, {len(set(rows) - before)} new, {len(before - set(rows))} gone. Basalt: {count["yes"]} yes, {count["plate"]} with an adapter plate, {count["ask"]} to be confirmed, {count["no"]} no')
if not args.dry:
    armdata.save(rows.values(), args.month or old['checked'])
