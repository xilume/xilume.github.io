"""/toolplace/arms/: what Basalt needs from an arm, and how much each tool weighs on it."""
from html import escape
import re

from .core import ARMS, NB, SITE, TOOLS, arm_select, closing, kg, load_bar, page, top

def arms(t):
    needs = [(t('Flange', '法兰'), f'ISO 9409{NB}1{NB}50{NB}4{NB}M6'), (t('Supply', '供电'), t('24 V DC', '24 V 直流')), (t('Bus', '总线'), t(f'CAN or RS{NB}485', f'CAN 或 RS{NB}485')), (t('Space at the flange', '法兰处空间'), 'Ø70 × 31.5 mm')]
    loads = ''.join(f'<li><a class="line-link" href="{t.tool(x)}">{t.of(x["name"])}</a>{load_bar(x).replace("<span></span>", "<span hidden></span>")}<output data-load="{x["key"]}">{kg(x["spec"]["mass"])} kg</output></li>' for x in sorted(TOOLS, key=lambda v: v['spec']['mass']))
    host = lambda u: re.sub(r'^www\.', '', u.split('/')[2])
    rows = ''
    for a in ARMS:
        flange = escape(a['flange']).replace('-', NB) if a.get('flange') else t('Not published', '未公布')
        same = bool(a.get('same'))
        power = a.get('power', {}).get(t.key) or t('Not published', '未公布')
        rows += f'''
              <tr><th scope="row">{escape(a['model'])}<span>{escape(a['maker'])}</span></th><td data-label="{t('Payload', '负载')}">{a['payload_kg']:g} kg</td><td data-label="{t('Reach', '臂展')}">{a['reach_mm']:g} mm</td><td data-label="{t('Flange', '法兰')}"><div>{f'<span class="same">{flange}</span>' if same else flange}</div></td><td data-label="{t('Supply at the flange', '法兰处供电')}"><div>{power}</div></td><td data-label="{t('Source', '来源')}"><a href="{escape(a['source'], quote=True)}" rel="nofollow noopener">{host(a['source'])}</a></td></tr>'''
    table = f'''
      <section class="band" id="list" aria-labelledby="list-title">
        <div class="wrap">
          <div class="band__head"><h2 id="list-title" class="t-h2">{t('Published arm data', '各家公布的数据')}</h2><p>{t('Copied from each maker. A dot marks the flange pattern that Basalt also uses.', '数据来自各家官网，圆点表示法兰孔位与 Basalt 相同')}</p></div>
          <table class="armtable"><thead><tr><th>{t('Arm', '机械臂')}</th><th>{t('Payload', '负载')}</th><th>{t('Reach', '臂展')}</th><th>{t('Flange', '法兰')}</th><th>{t('Supply at the flange', '法兰处供电')}</th><th>{t('Source', '来源')}</th></tr></thead><tbody>{rows}
            </tbody></table>
          <p class="note armnote">{t('Names belong to their owners. Being on this list does not mean that a maker endorses Xilume, or that a tool has been run on the arm. Check the maker&#8217;s current datasheet before you order.', '名称归各公司所有。列在这里不代表厂商认可熙联迈，也不代表工具在这只臂上运行过，订购前请以厂商最新资料为准')}</p>
        </div>
      </section>''' if ARMS else ''
    body = top(t, t('Robot arms', '机械臂'), t('What Basalt needs from an arm, and how much each tool weighs on it.', 'Basalt 对机械臂有什么要求，每把工具又占多少负载')) + f'''

    <section class="band band--join" aria-labelledby="needs-title">
      <div class="wrap">
        <h2 id="needs-title" class="visually-hidden">{t('What Basalt needs', 'Basalt 的要求')}</h2>
        <dl class="needs">{''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in needs)}</dl>
      </div>
    </section>

    <div class="sheet">
      <section class="band" aria-labelledby="load-title">
        <div class="wrap armpick">
          <div class="band__head"><h2 id="load-title" class="t-h2">{t('Weight on your arm', '占多少负载')}</h2><p>{t('Tool alone. Basalt and the work itself add to the load.', '只算工具本身，Basalt 和工件的重量要另外加上')}</p>{arm_select(t, 'arm', ' class="sel" aria-labelledby="load-title"')}</div>
          <ul class="loads">{loads}</ul>
        </div>
      </section>{table}
    </div>''' + closing(t, t('You make an arm that is not here?', '你做的机械臂不在这里？'), f'<a class="btn btn--light" href="{t.p}/integration/#start">{t("Send your arm’s data", "发来机械臂资料")}</a><a class="line-link" href="{t.p}/products/basalt/#spec">{t("Basalt specification", "Basalt 规格")}</a>')
    page(t, 'arms/', t('Robot arms and tool weight | ToolPlace', '机械臂与工具负载 | ToolPlace'),
         t('What Basalt needs from a robot arm: flange, supply, bus and space. Compare tool weight with the published payload of common arms.',
           'Basalt 对机械臂的要求：法兰、供电、总线和空间。对照常见机械臂公布的负载，看每把工具占多少'),
         body, 'arms', ('/toolplace/toolplace.js',), ('arms',), trail=[(t('Robot arms', '机械臂'), SITE + t.url('arms/'))])
