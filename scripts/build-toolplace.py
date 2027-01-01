#!/usr/bin/env python3
"""Write the pages and data files under /toolplace/ and /zh-cn/toolplace/.

    python scripts/build-toolplace.py                 every page
    python scripts/build-toolplace.py shop arms       only these pages
    python scripts/build-toolplace.py kit             the kit: every part of the frame in every state. Only by name, never published
    python scripts/sync-site-chrome.py                then fills in the header, the footer and the asset versions

One module per page in scripts/toolplace/, named in PAGES. Each module has one function with the name of the module;
it is called once for every language with a Lang (core.py) and writes its pages with core.page():

    def shop(t): ...          # scripts/toolplace/shop.py writes /toolplace/ in the language of t
    def tool(t): ...          # scripts/toolplace/tool.py writes the page of every tool in core.TOOLS

A module that is missing or fails stops the build. Two of them write into pages made by hand, between two comments, and nothing else there:
home the row of five tools on / and /zh-cn/, and the hole patterns where a page has the two comments for them; company the hole patterns
and the share of supported arms on /about/ and /zh-cn/about/.
The frame of every page (bar, steps, cart, cards, forms) is scripts/toolplace/core.py, its data scripts/toolplace/data.py.
A design by another maker is a folder in scripts/toolplace/designs/ and comes with "tool": docs/TOOLPLACE_LISTING.md.
Standard library only. The output is committed, like every other page.
"""
from importlib import import_module
import shutil
import sys

from toolplace.core import DESIGNS, REMOVED, ROOT, Lang

# page -> module in scripts/toolplace/ (and the name of its function). In the order of a visit.
PAGES = {
    'shop': 'shop',                    # /toolplace/
    'arms': 'arms',                    # /toolplace/arms/ and /toolplace/arms/<maker>/
    'base': 'base',                    # /toolplace/base/
    'tool': 'tool',                    # /toolplace/<tool>/
    'order': 'order',                  # /toolplace/order/
    'order_sent': 'order_sent',        # /toolplace/order/sent/
    'publish': 'publish',              # /toolplace/publish/
    'scan': 'scan',                    # /toolplace/publish/scan/
    'files': 'files',                  # /toolplace/publish/files/
    'publish_sent': 'publish_sent',    # /toolplace/publish/sent/
    'guide': 'guide',                  # /toolplace/design/
    'suppliers': 'suppliers',          # /toolplace/suppliers/
    'manual': 'manual',                # /toolplace/manual/
    'policy': 'policy',                # /toolplace/policy/
    'design': 'design',                # what is left of a design that was taken down
    'home': 'home',                    # the row of five tools, and the hole patterns if there is a place for them, on / and /zh-cn/
    'company': 'company',              # the two pictures of the arm library on /about/ and /zh-cn/about/
}
KIT = 'kit'          # /toolplace/kit/: for the people who build the pages

names = sys.argv[1:]
unknown = [name for name in names if name not in PAGES and name != KIT]
if unknown:
    sys.exit(f'Unknown page: {", ".join(unknown)}. Choose from {", ".join(PAGES)}, or {KIT}')

done = []
for name in names or list(PAGES):
    module = KIT if name == KIT else PAGES[name]
    write = getattr(import_module(f'toolplace.{module}'), module, None)
    if write is None:
        sys.exit(f'scripts/toolplace/{module}.py has no function {module}(t). It is called once for each language.')
    for zh in (False, True):
        write(Lang(zh))
    done.append(name)

# The kit is built only when it is named. What an earlier run left behind goes, so that it cannot be published.
left = []
if KIT not in names:
    for folder in (ROOT / 'toolplace' / KIT, ROOT / 'zh-cn' / 'toolplace' / KIT):
        shutil.rmtree(folder, ignore_errors=True)
        if folder.exists():
            left.append(str(folder.relative_to(ROOT)))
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

print(f'Wrote {len(done)}: {", ".join(done)}')
if KIT in names:
    print('The kit is for the builders only. The next run without its name removes it; do not commit it.')
if left:
    sys.exit(f'The kit could not be removed and must not be published. Delete by hand: {", ".join(left)}')
