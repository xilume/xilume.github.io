"""What the generator writes on the two home pages, / and /zh-cn/. The rest of those pages is written by hand and is not touched, byte for byte.

product cards   between BEGIN and END: the first tools of the catalogue, in the order in which the page names them (ORDER)
flange wall     between WALL and WALL_END, on a page that has these two comments: the flanges of the Company page without its words (company.py).
                The page says in its own words what they are. The styles are those of .fw in xl-pages.css

In a copy of the repository that holds only the shop there is no home page: then nothing is written."""
import re

from .company import bare_wall, between
from .core import ROOT, TOOLS, card, cards

BEGIN = '<!-- product cards: written by scripts/build-toolplace.py home, never by hand -->'
END = '<!-- /product cards -->'
WALL = '<!-- flange wall: written by scripts/build-toolplace.py home, never by hand -->'
WALL_END = '<!-- /flange wall -->'
ORDER = ('screwdriver', 'work-light', 'clothes-iron', 'carving-knife', 'glue-gun')          # one row on a wide screen. The same order as in the section about language models: five tools in two orders look like two lists
# The arm of the visitor may be one that Basalt does not support yet: then the buttons are quiet here as they are in the shop, from the first paint on
STATE = ('<script>(function(c){function f(){var o;try{o=JSON.parse(localStorage.getItem("xl-order"))}catch(e){}c.toggle("tp-no",!!(o&&o.arm&&o.arm.basalt==="no"))}'
         'f();addEventListener("xl-order",f);addEventListener("pageshow",f)})(document.documentElement.classList)</script>')


def home(t):
    file = ROOT / t.p.strip('/') / 'index.html'
    if not file.is_file():
        return print(f'No {file.relative_to(ROOT).as_posix()} here: its product cards are not written')
    page = file.read_bytes().decode('utf-8')
    if page.count(BEGIN) != 1 or page.count(END) != 1 or page.index(BEGIN) > page.index(END):
        raise SystemExit(f'{file.relative_to(ROOT).as_posix()}: the product cards stand between {BEGIN} and {END}. Put both comments back, once each')
    top, rest = page.split(BEGIN)
    end = rest.split(END)[1]
    line = '\r\n' if '\r\n' in page else '\n'
    block = f'{STATE}\n{cards([card(t, tool, anchor=False) for tool in sorted(TOOLS[:len(ORDER)], key=lambda x: ORDER.index(x["slug"]))], "cards--row")}'
    lines = '\n'.join([BEGIN, *(x.rstrip() for x in block.split('\n')), '            ' + END])
    page = re.sub(r'<!-- flange wall:.*?-->', WALL, top + lines.replace('\n', line) + end)          # whatever the first comment says after its name
    if WALL in page or WALL_END in page:
        page = between(page, WALL, WALL_END, bare_wall(), file.relative_to(ROOT).as_posix())
    file.write_bytes(page.encode('utf-8'))
