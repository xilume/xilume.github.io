"""Three made-up tools by another maker, as scripts/add-design.py writes them, and the mails and 3D files of two of them.
For the tests, and for a person who wants to try the command first (docs/TOOLPLACE_LISTING.md). None of them is ever on the site.
Their addresses begin with example- and practice-, so they never meet a real tool.

    example-stripper   electric, with everything the form can say     stripper-mail.txt, stripper.stl
    example-hook       without electricity, made from a video         hook-mail.txt, hook.glb
    example-scraper    electric, with the least a tool needs"""
from pathlib import Path
import json
import shutil
import struct

from .. import designs

HERE = Path(__file__).resolve().parent
SLUGS = ('example-stripper', 'example-hook', 'example-scraper')


def webp(width, height):
    """The head of a WebP picture of this size, and nothing behind it."""
    body = b'WEBPVP8X' + struct.pack('<I', 10) + bytes(4) + (width - 1).to_bytes(3, 'little') + (height - 1).to_bytes(3, 'little')
    return b'RIFF' + struct.pack('<I', len(body)) + body


def pictures(folder, slug):
    """Small stand-ins for the four files of a tool in images/toolplace/tools/. The real ones are made with Chrome."""
    folder.mkdir(parents=True, exist_ok=True)
    for name, data in (('.webp', webp(1000, 1000)), ('-s.webp', webp(500, 500)), ('-turn.webp', webp(3000, 2000)), ('.glb', struct.pack('<4sII', b'glTF', 2, 12))):
        (folder / (slug + name)).write_bytes(data)


def install(root, slugs=SLUGS):
    """Lists the examples in a copy of the site at root, each with the next free number."""
    folder = Path(root) / 'scripts/toolplace/designs'
    for slug in slugs:
        no = designs.next_no(folder)
        shutil.copytree(HERE / slug, folder / slug)
        page = json.loads((folder / slug / 'page.json').read_text(encoding='utf-8'))
        (folder / slug / 'page.json').write_text(json.dumps({**page, 'no': no}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
        pictures(Path(root) / 'images/toolplace/tools', slug)
    return folder
