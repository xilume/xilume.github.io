#!/usr/bin/env python3
"""Write the pages and data files under /toolplace/ and /zh-cn/toolplace/.

    python scripts/build-toolplace.py                 every page
    python scripts/build-toolplace.py manual arms     only these pages
    python scripts/sync-site-chrome.py                then fills in the header, the footer and the asset versions

One module per page in scripts/toolplace/. The list of tools and briefs is scripts/toolplace/catalog.json, the arms are in arms.json.
Mass, size, limits, controls and card text are read from toolif/tools.js, the points from toolif/shapes.js: nothing is typed twice.
A design by another maker is a folder in scripts/toolplace/designs/ and comes with "tool": docs/TOOLPLACE_LISTING.md.
Standard library only. The output is committed, like every other page.
"""
from importlib import import_module
import shutil
import sys

from toolplace.core import DESIGNS, REMOVED, ROOT, TOOLS, Lang

PAGES = {'home': 'wall', 'tool': 'tool', 'briefs': 'briefs', 'arms': 'arms', 'publish': 'publish', 'publish_sent': 'publish_sent', 'request': 'request', 'request_sent': 'request_sent', 'manual': 'manual', 'policy': 'policy'}

wanted = sys.argv[1:] or list(PAGES)
unknown = [name for name in wanted if name not in PAGES]
if unknown:
    sys.exit(f'Unknown page: {", ".join(unknown)}. Choose from {", ".join(PAGES)}')
count = 0
for name in wanted:
    module = import_module(f'toolplace.{PAGES[name]}')
    for zh in (False, True):
        if name == 'tool':
            for item in TOOLS:
                module.tool_page(Lang(zh), item)
                count += 1
            from toolplace import design
            for item in DESIGNS:
                design.design_page(Lang(zh), item)
                count += 1
            for item in REMOVED:
                design.removed_page(Lang(zh), item)
                count += 1
        else:
            getattr(module, name)(Lang(zh))
            count += 1
# A folder with this mark was written for a maker's design. When the design is gone the folder goes too; no other folder is ever touched.
listed, gone = {d['slug'] for d in DESIGNS}, {r['slug'] for r in REMOVED}
for mark in (ROOT / 'toolplace').glob('*/design.marker'):
    slug = mark.parent.name
    if slug in listed:
        continue
    for folder in (mark.parent, ROOT / 'zh-cn' / 'toolplace' / slug):
        if slug not in gone:
            shutil.rmtree(folder, ignore_errors=True)
        else:
            for file in folder.glob('*'):
                if file.name != 'index.html':
                    file.unlink()
print(f'Wrote {count} pages')
