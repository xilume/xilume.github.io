"""The product cards on the two home pages, / and /zh-cn/. The rest of those pages is written by hand and is not touched, byte for byte.

The block stands between two comments, BEGIN and END. The first tools of the catalogue stand in it, in the order of the catalogue.
In a copy of the repository that holds only the shop there is no home page: then nothing is written."""
from .core import ROOT, TOOLS, card, cards

BEGIN = '<!-- product cards: written by scripts/build-toolplace.py home, never by hand -->'
END = '<!-- /product cards -->'
MOST = 5          # one row on a wide screen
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
    block = f'{STATE}\n{cards([card(t, tool, anchor=False) for tool in TOOLS[:MOST]], "cards--row")}'
    lines = '\n'.join([BEGIN, *(x.rstrip() for x in block.split('\n')), '            ' + END])
    file.write_bytes((top + lines.replace('\n', line) + end).encode('utf-8'))
