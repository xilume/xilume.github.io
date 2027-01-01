"""What the generator writes on the two home pages, / and /zh-cn/. The rest of those pages is written by hand and is not touched, byte for byte.

row of tools    between BEGIN and END: the five electric tools in ORDER, each with its picture, name, mass, one call of its function, the button and the status.
                Name, mass, status and what the button needs come from the catalogue, the call is checked against the line "use" of the tool.
                The pictures are images/home/slice-*.webp, the styles stand in home.css
flange wall     between WALL and WALL_END, on a page that has these two comments: the flanges of the Company page without its words (company.py).
                The page says in its own words what they are. The styles are those of .fw in xl-pages.css

In a copy of the repository that holds only the shop there is no home page: then nothing is written."""
from html import escape
import re

from .company import bare_wall, between
from .core import ROOT, TOOLS, mass

BEGIN = '<!-- row of tools: written by scripts/build-toolplace.py home, never by hand -->'
END = '<!-- /row of tools -->'
WALL = '<!-- flange wall: written by scripts/build-toolplace.py home, never by hand -->'
WALL_END = '<!-- /flange wall -->'
# slug: picture, function, value, what the picture shows. In this order the five stand everywhere on the page
ROW = {
    'screwdriver': ('bench', 'turn', '100', 'The wrist of a white robot arm with the Basalt base and a screwdriver. Its bit stands on a screw in the seat of a wooden stool.',
                    '白色机械臂的手腕上是 Basalt 底座和电动螺丝刀，批头对着木凳凳面上的螺丝'),
    'work-light': ('light', 'light', '80', 'The same wrist and base with a work light straight above four glass vials. Its beam lights the pink liquid and the pale tray they stand on.',
                   '同样的手腕和底座，装着工作灯，光束垂直照在四个玻璃样品瓶上，瓶里的粉色液体和下面的托盘被照亮'),
    'clothes-iron': ('home', 'heat', '"on"', 'The same wrist and base with a clothes iron on a light blue shirt, on a small ironing board. The cloth is creased before the tip of the iron and smooth behind it. A folded white shirt lies on the table.',
                     '同样的手腕和底座，装着熨斗，平放在小熨衣板上的浅蓝色衬衫上，尖端前面的布还皱着，熨过的地方已经平整，桌上放着一件叠好的白衬衫'),
    'carving-knife': ('knife', 'speed', '60', 'The same wrist and base with a carving knife, blade down, in front of the red cut face of half a watermelon on a wooden board. A fresh slice lies in front of it.',
                      '同样的手腕和底座，装着电动刀，刀刃朝下，贴着半个西瓜的红色切面，西瓜平放在木砧板上，前面是刚切下的一片'),
    'glue-gun': ('craft', 'feed', '50', 'The same wrist and base with a glue gun over the wall of a small wooden house. Its roof lies beside it.',
                 '同样的手腕和底座，装着热熔胶枪，对着小木屋的墙，屋顶放在旁边'),
}
ORDER = tuple(ROW)
WIDE = '(min-width: 700.02px), (max-width: 1px) and (pointer: fine)'
SHARP = '(min-width: 1000px) and (min-resolution: 1.5dppx), (max-width: 1px) and (pointer: fine) and (min-resolution: 1.5dppx)'          # the same line as at the other pictures of the page
# The arm of the visitor may be one that Basalt does not support yet: then the buttons are quiet here as they are in the shop, from the first paint on
STATE = ('<script>(function(c){function f(){var o;try{o=JSON.parse(localStorage.getItem("xl-order"))}catch(e){}c.toggle("tp-no",!!(o&&o.arm&&o.arm.basalt==="no"))}'
         'f();addEventListener("xl-order",f);addEventListener("pageshow",f)})(document.documentElement.classList)</script>')


def place(t, tool):
    """One tool of the row. The button works like the one on a product card (home.js); without JavaScript it leads to the arm library."""
    pic, fn, value, *shows = ROW[tool['slug']]
    use = tool['spec']['card']['use']
    if not re.search(rf'\b{fn} to {re.escape(value.strip(chr(34)))}\b', use):
        raise SystemExit(f'{tool["slug"]}: the home page shows {fn}({value}), but the tool says: {use}')
    name = {k: escape(v, quote=True) for k, v in tool['name'].items()}
    return f'''<li data-tool="{tool['slug']}">
            <picture><source media="{SHARP}" srcset="/images/home/slice-{pic}-l.webp" width="800" height="1556"><source media="{WIDE}" srcset="/images/home/slice-{pic}.webp" width="540" height="1050"><img src="/images/home/slice-{pic}-s.webp" width="780" height="1200" alt="{escape(shows[t.zh], quote=True)}" loading="lazy" decoding="async"></picture>
            <h4 class="h-4"><a href="{t.tool(tool)}">{name[t.key]}</a></h4>
            <p class="h-five__mass">{mass(tool)}</p>
            <p class="h-five__call"><code class="h-call">{fn}(<mark>{value}</mark>)</code></p>
            <p class="h-five__buy" data-buy="{tool['slug']}" data-no="{tool['no'] or ''}" data-level="{tool['level']}" data-status="{tool['status']}" data-en="{name['en']}" data-zh="{name['zh']}"><a data-add href="{t.url('arms/')}?tool={tool['slug']}">{t.say('add')}<span class="visually-hidden">{t(f' “{name["en"]}”', f'“{name["zh"]}”')}</span></a></p>
            <p class="h-five__state">{t.say(tool['status'])}</p>
          </li>'''


def row(t):
    """The five tools beside each other. The heading above them has the id t3c. data-added: what the shop says when it opens with the tool in the cart."""
    tools = {x['slug']: x for x in TOOLS}
    return f'<ul class="h-five" aria-labelledby="t3c" data-added="{t.say("added")}">\n          ' + '\n          '.join(place(t, tools[slug]) for slug in ORDER) + '\n        </ul>'


def home(t):
    file = ROOT / t.p.strip('/') / 'index.html'
    if not file.is_file():
        return print(f'No {file.relative_to(ROOT).as_posix()} here: its row of tools is not written')
    page = file.read_bytes().decode('utf-8')
    if page.count(BEGIN) != 1 or page.count(END) != 1 or page.index(BEGIN) > page.index(END):
        raise SystemExit(f'{file.relative_to(ROOT).as_posix()}: the row of tools stands between {BEGIN} and {END}. Put both comments back, once each')
    top, rest = page.split(BEGIN)
    end = rest.split(END)[1]
    line = '\r\n' if '\r\n' in page else '\n'
    lines = '\n'.join([BEGIN, *(x.rstrip() for x in f'{STATE}\n{row(t)}'.split('\n')), '        ' + END])
    page = re.sub(r'<!-- flange wall:.*?-->', WALL, top + lines.replace('\n', line) + end)          # whatever the first comment says after its name
    if WALL in page or WALL_END in page:
        page = between(page, WALL, WALL_END, bare_wall(), file.relative_to(ROOT).as_posix())
    file.write_bytes(page.encode('utf-8'))
