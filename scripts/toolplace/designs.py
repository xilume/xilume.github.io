"""Tools from other makers: one folder each in scripts/toolplace/designs/, read and checked here. No HTML is written here.
docs/TOOLPLACE_LISTING.md is the procedure, scripts/add-design.py the command that fills a folder.

    tool.json    what the maker said about the tool, cleaned: format toolplace-listing/2, metres, kilograms, newtons
    page.json    what Xilume adds: item number, use, status, words in both languages, licence, link
    shape.ply    points of the model with their directions, metres
    and in images/toolplace/tools/, as for every tool: <slug>.webp, <slug>-s.webp, <slug>-turn.webp, <slug>.glb

Every word in tool.json comes from a stranger, and both files are public. listing() keeps the keys it knows, strips and caps the texts and
takes email addresses and telephone numbers out; load() stops the build when one is found. The values are plain text: a page passes each of
them through html.escape, and JSON for a <script> through script_json. Standard library only. Importing this module reads and writes nothing."""
from email import message_from_bytes, policy
from html import unescape
from pathlib import Path
from typing import NamedTuple
from urllib.parse import urlsplit
import hashlib
import json
import math
import re
import struct
import unicodedata

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FOLDER = HERE / 'designs'
PICTURES = ROOT / 'images/toolplace/tools'
SITE = 'https://xilume.co'
FORMAT, READS = 'toolplace-listing/2', ('toolplace-listing/1', 'toolplace-listing/2')
FIRST_NO = 2001          # the catalogue itself counts from TP-1001. A number is never given twice, also after a tool was taken down
STATUS = ('available', 'soon')          # "planned" is for tools nobody makes yet
CARD = ('what', 'does', 'use', 'avoid', 'done', 'fail')
CARD_BYTES = 512
STEPS, LINES = ('use', 'avoid'), ('done', 'fail')          # the card on the page: lists of steps, and single sentences
# where the numbers of a tool count from. The height of the tool module is not published, so an electric tool is measured without it
PART = {'origin': "centre of the top of the maker's part, tool module not included", 'z': 'away from the arm', 'handedness': 'right', 'units': 'm, kg, s, N'}
SHEET = {'origin': 'middle of the sheet of A4', 'x': 'along the long side of the sheet', 'y': 'up, out of the sheet', 'handedness': 'right', 'units': 'm, kg, s, N'}

# key: (how the form says it, the sentence on the page in English, in Chinese). "by" and "shown" are the choices for a scanned model
LICENCES = {
    'by': (r'CC BY 4\.0|name the source|注明来源', 'Anyone may use the model if they name the source.', '任何人都可以使用这个模型，注明来源'),
    'shown': (r'ToolPlace only|只在 ?ToolPlace', 'The model is shown on ToolPlace only.', '模型只在 ToolPlace 上展示'),
    'share': (r'^Share-alike|must share changes|改动也?要公开', 'Anyone may build and sell this tool. Changes must be shared under the same licence.', '任何人都可以制作和销售这把工具，改动要按同样的许可公开'),
    'ask': (r'^Non-commercial|Commercial use|商业使用', "Commercial use needs the provider's permission.", '商业使用要先征得提供方同意'),
    'own': (r'^As in repo|in my repository|仓库里', "The licence in the provider's repository applies.", '以提供方仓库里的许可为准'),
    'sell': (r'^Permissive|build and sell|制作和销售', 'Anyone may build and sell this tool.', '任何人都可以制作和销售这把工具'),
}
CC_BY = ('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')
BUILDS = {'maker': r'^I can build|我可以制作', 'workshop': r'^Any workshop|任何加工厂', 'ask': ''}          # who makes one when it is ordered. For us, not for the page
# the choices of both forms (files.py and scan.py take them from here), so that both languages come from one list. BEFORE: what the first form called them
HAZARDS = {'Hot surface': '高温表面', 'Sharp edge': '锋利边缘', 'Moving blade': '运动刀片', 'Rotating part': '旋转部件', 'Bright light': '强光', 'Hot material': '高温材料', 'Fire': '起火风险'}
BEFORE = {'Can start a fire': 'Fire', '高温物料': 'Hot material', '可能引燃': 'Fire'}
# names of controls and readings that many tools have, in Chinese for the page. A robot reads the English one. A name that is not here is written in page.json, under "names"
SHARED = {'heat': '加热', 'speed': '速度', 'turn': '转动', 'light': '亮度', 'lamp': '灯', 'feed': '出胶', 'grip': '夹紧', 'power': '功率', 'flow': '流量', 'vacuum': '真空度', 'heat_on': '加热中', 'speed_now': '当前速度', 'turn_now': '当前转速', 'light_now': '当前亮度', 'feed_now': '当前出胶量',
         'temperature': '温度', 'current': '电流', 'motor_current': '电机电流', 'voltage': '电压', 'supply_v': '供电电压', 'pressure': '压力', 'force': '力', 'torque': '扭矩', 'load': '负载', 'position': '位置', 'distance': '距离', 'depth': '深度', 'angle': '角度', 'weight': '重量',
         'humidity': '湿度', 'on_time': '已开启时间', 'ready': '就绪', 'running': '运行中', 'fault': '故障'}
# the other way round, for a maker who writes Chinese: what a robot reads is English, and a unit is a sign
ENGLISH = {**{zh: en for en, zh in SHARED.items()}, '转速': 'speed', '开度': 'opening', '电机温度': 'motor_temperature', '运行时间': 'on_time', '夹持力': 'grip_force', '剩余时间': 'time_left', '状态': 'state'}
UNITS = {'％': '%', '百分比': '%', '毫米': 'mm', '厘米': 'cm', '米': 'm', '克': 'g', '千克': 'kg', '公斤': 'kg', '牛': 'N', '牛顿': 'N', '牛米': 'N·m', '度': '°', '℃': '°C', '摄氏度': '°C', '毫秒': 'ms', '秒': 's', '分钟': 'min', '转/分': 'rpm', '转/分钟': 'rpm', '转每分钟': 'rpm',
         '毫米/秒': 'mm/s', '米/秒': 'm/s', '毫升': 'ml', '升': 'l', '毫升/分': 'ml/min', '升/分': 'l/min', '毫安': 'mA', '安': 'A', '安培': 'A', '伏': 'V', '伏特': 'V', '瓦': 'W', '赫兹': 'Hz', '帕': 'Pa', '千帕': 'kPa', '兆帕': 'MPa', '流明': 'lm'}
NO_HAZARD = re.compile(r'(?:none(?: of these)?|no hazards?|nothing|无|没有|以上都没有)[.。]?', re.I)          # the answer that there is none. In tool.json it is {}, and nothing at all when nobody has said anything
# words after which somebody asks, when the maker says nothing about hazards
HURTS = [('Sharp edge', re.compile(r'\bkni(?:fe|ves)\b|\bblades?\b|\bcut(?:s|ters?|ting)?\b|\bscissors?\b|\bshears?\b|\brazors?\b|\bscalpels?\b|\bchisel\w*|\bsaws?\b|\bsharp\w*|刀|刃|剪|锯|凿|锋利', re.I)),
         ('Hot surface', re.compile(r'\bheat\w*|\bhot\b|\bsolder\w*|\bweld\w*|\btorch\b|\bburn\w*|热|烫|焊|烙|熨', re.I)),
         ('Rotating part', re.compile(r'\bspindles?\b|\bmill(?:s|ing)?\b|\bdrill\w*|\bgrind\w*|\bsand(?:s|ers?|ing)\b|\bpolish\w*|\brotat\w*|\bspins?\b|铣|钻|磨|抛光|旋转', re.I)),
         ('Bright light', re.compile(r'\blasers?\b|\bUV\b|激光|紫外', re.I)), ('Fire', re.compile(r'\bflames?\b|\blasers?\b|火焰|明火|激光', re.I))]
KINDS = ('plane', 'edge', 'point')
# names a tool cannot take: pages of ToolPlace and words that would read as one
RESERVED = {'arms', 'base', 'order', 'suppliers', 'scan', 'files', 'kit', 'share', 'briefs', 'manual', 'policy', 'publish', 'request', 'sent', 'index', 'catalog', 'tools', 'tool', 'design', 'designs',
            'makers', 'maker', 'new', 'search', 'images', 'toolif', 'basalt', 'lumi', 'xilume', 'toolplace', 'fixtures', 'pictures', 'shape', 'example', 'guide', 'cart', 'help', 'about', 'contact', 'zh', 'zh-cn'}
# words a maker may write in good faith and Xilume may not publish: promises about arms the tool was never run on, and marks nobody here has seen
CLAIMS = re.compile(r'compatib\w*|\bfits?\b|\bworks? with\b|\b(?:any|every|all) (?:robots?|cobots?|arms?)\b|\bcertifi\w*|\bapproved\b|\bsafe(?:ty|ly)?\b|\b(?-i:CE|UL|TUV|TÜV|FCC|RoHS)\b|\bISO[ -]?\d+|\btested\b'
                    r'|适配|兼容|能装|(?:任何|所有|各种)(?:机械臂|机器人)|认证|安全|通过.{0,6}测试', re.I)
# A name is the tool alone: no arm and no brand of somebody else, and no arm in the line about it. Only the usual names are known here: a person reads both as well
NAMES = lambda words: re.compile(rf'(?<![A-Za-z0-9])(?:{words})(?![A-Za-z0-9])', re.I)          # noqa: E731
ARMS = NAMES(r"(?-i:UR ?\d{0,2}e?)|Universal Robots|ABB|YuMi|KUKA|iiwa|FANUC|Yaskawa|Kawasaki|Epson|Denso|St(?:ä|ae|a)ubli|Comau|Mitsubishi|Omron|Techman|Doosan|Hanwha|Kinova|Franka|Kassow|Mecademic|Niryo|Dobot|JAKA|AUBO|Elite Robots|ROKAE"
             r"|Flexiv|Han'?s Robot|FAIRINO|xArm|UFACTORY|Elephant Robotics|myCobot|RealMan|AgileX|Unitree|ESTUN|EFORT|SIASUN|Inovance|优傲|库卡|发那科|安川|川崎|爱普生|史陶比尔|柯马|三菱|欧姆龙|斗山|韩华|弗兰卡|越疆|节卡|遨博|艾利特|珞石|非夕"
             r"|大族|法奥|大象机器人|睿尔曼|宇树|埃斯顿|埃夫特|汇川")
BRANDS = NAMES(r'Bosch|Makita|DeWalt|Milwaukee|Metabo|Dremel|Proxxon|Hilti|Festool|Ryobi|Worx|Stihl|Husqvarna|Gardena|Black ?(?:&|and) ?Decker|Stanley|Knipex|Wera|Wiha|Olfa|Victorinox|Leatherman|Fiskars|Zwilling|WMF|Tefal|Philips|Braun|Dyson|Gillette'
               r'|Loctite|Weller|Hakko|3M|Robotiq|OnRobot|Schmalz|Piab|Schunk|Festo|IKEA|LEGO|GoPro|Xiaomi|DJI|博世|牧田|得伟|米沃奇|喜利得|史丹利|飞利浦|苏泊尔|九阳|双立人|张小泉|十八子|小米|大疆|乐高|宜家')
# what belongs to a person and never goes into the repository
PRIVATE = [('an email address', re.compile(r'[A-Za-z0-9._%+-]+\s?[@＠]\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}')),
           ('a telephone number', re.compile(r'(?<![0-9A-Za-z.])(?:(?:\+|00)\d{1,3}[ ()./-]{0,3}(?:\d[ ()./-]{0,3}){6,13}\d|1[3-9]\d[ -]?\d{4}[ -]?\d{4}|0\d{2,3}[ -]\d{7,8}|\(\d{3}\) ?\d{3}[ -]\d{4}|\d{3}-\d{3}-\d{4})(?!\.?\d)(?![A-Za-z])')),
           ('a chat account', re.compile(r'(?:微信|weixin|we ?chat|QQ|whats ?app|telegram)\s*(?:账号|帐号|号|id)?(?:\s*[:：＝=是]\s*|\s+(?=\S*[\d_]))@?[\w.+-]{4,}', re.I))]
CJK = re.compile(r'[\u3400-\u9fff]')


class Reason(NamedTuple):
    """Why a tool cannot be listed as it is. text is for us and names the option that settles it. zh and en are for the maker, ready for the reply, where only the maker can settle it."""
    text: str
    zh: str = ''
    en: str = ''


class Refuse(Exception):
    """The tool cannot be listed as it is, for one reason or several."""
    def __init__(self, *reasons):
        self.reasons = [r if isinstance(r, Reason) else Reason(r) for r in reasons]
        super().__init__(' '.join(r.text for r in self.reasons))


# ---------------------------------------------------------------- text and addresses from a stranger
def clean(value, cap=200):
    """Plain text of at most `cap` characters: no control or invisible characters, one space between words."""
    if not isinstance(value, str):
        return ''
    text = ''.join(' ' if c.isspace() else c for c in value if c.isspace() or unicodedata.category(c) not in ('Cc', 'Cf', 'Cs', 'Co', 'Cn'))
    return ' '.join(text.split())[:cap].strip()


def private(text):
    """[(what it is, the words)] for every email address, telephone number and chat account in a text."""
    return [(what, found.group(0)) for what, pattern in PRIVATE for found in pattern.finditer(text or '')]


def without_private(text):
    """The text without the sentences that hold an address or a number. Where nothing would be left, only that part of the sentence goes, and at last only the address itself."""
    for cut in (r'(?<=[.!?])\s+|(?<=[。！？；])\s*', r'(?<=[,;，、；])\s*|\s+(?=[(（–—-])'):
        left = ('' if CJK.search(text) else ' ').join(s for s in re.split(cut, text) if s and not private(s))
        if left and not private(left):
            return left.rstrip(' ,;，、；')
    for _, pattern in PRIVATE:
        text = pattern.sub(' ', text)
    return re.sub(r'\s+([,.;，。；])', r'\1', text).rstrip(' ,;，、；')


def language(text):
    return 'zh' if CJK.search(text) else 'en'


def sentence(text, zh=False):
    """As the lines of the catalogue: English ends with one full stop, Chinese with none."""
    text = text.rstrip(' .。')
    return text if zh or not text else text[:1].upper() + text[1:] + ('' if text[-1] in '!?' else '.')


def sentences(text):
    """The steps in a card text: 'Set turn to 100. Press 0.5 mm.' has two."""
    return [sentence(s, bool(CJK.search(text))) for s in re.split(r'(?<=[.!?])\s+(?=\S)|[。；;！]\s*|\n+', text) if s.strip(' .。')]


def https(value):
    """The address when it is a plain https address of a named host, else ''. One that carries an email address is none."""
    url = clean(value, 300)
    if not re.fullmatch(r'https://[A-Za-z0-9.-]+(:\d+)?(/[^\s"\'<>\\`{}|^]*)?', url):
        return ''
    parts = urlsplit(url)
    name = parts.hostname or ''
    if '@' in parts.netloc or '.' not in name or name.startswith('.') or name.endswith('.') or '..' in name or PRIVATE[0][1].search(url):
        return ''
    return url


def host(url):
    """github.com for https://www.github.com/someone/thing"""
    name = urlsplit(url).hostname or ''
    return name[4:] if name.startswith('www.') else name


def number(value):
    """A finite number, or None. A number typed as text counts: makers copy from emails."""
    if isinstance(value, bool):
        return None
    if isinstance(value, str):
        try:
            value = float(value.strip().replace(',', '.'))
        except ValueError:
            return None
    return float(value) if isinstance(value, (int, float)) and math.isfinite(value) else None


def triple(value):
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        return None
    out = [number(v) for v in value]
    return None if None in out else [round(v, 6) + 0.0 for v in out]


ABOUT = r'(?:ca|circa|approx(?:imately)?|about|around|roughly|etwa|or so|大约|大概|差不多|约|左右|上下)'
KILOS, GRAMS = r'(?:kg|kilos?|kilogram\w*|千克|公斤)', r'(?:g|gr|gram\w*|克)'


def kilograms(text, unit='kg'):
    """(kilograms, exact) from a mass as people write it: 0.42 · 420 g · 1,2 kg · ca. 85 g · 约 85 克. A bare number counts in unit. (None, False) when it is not one mass."""
    found = re.fullmatch(rf'[~≈\s]*(?:{ABOUT}[.:\s]*)?[~≈\s]*(\d+(?:[.,]\d+)?)\s*({KILOS}|{GRAMS})?[.\s]*(?:{ABOUT}[.\s]*)?', text or '', re.I)
    if not found:
        return None, False
    said, word = found.group(1), found.group(2) or unit
    heavy = bool(re.fullmatch(KILOS, word, re.I))
    if not heavy and re.fullmatch(r'[1-9]\d{0,2}[.,]\d{3}', said):          # 1,200 g
        said = re.sub(r'[.,]', '', said)
    return round(number(said) / (1 if heavy else 1000), 6), not re.search(rf'[~≈]|{ABOUT}', text, re.I)


def claims(texts):
    """[(where, word, sentence)] for every place where a maker's text promises what Xilume does not."""
    return [(where, word, text) for where, text in texts for word in dict.fromkeys(found.group(0) for found in CLAIMS.finditer(text or ''))]


def objections(tool, ours=()):
    """[Reason] against the name and the line of the maker: a promise, an arm, the brand of somebody else. ours: the (key, language) that somebody at Xilume has written,
    where only a promise counts, because a person may have good grounds for a brand."""
    out = []
    for key, us, zh, en, more in (
            ('name', 'The name says {}. A name is the tool alone: no arm, no brand of somebody else, no promise. Another one: --name-{} "..."',
             '名称里有{}：名称只写这是什么工具，不写机械臂和别人的品牌，也不写我们核实不了的承诺。请给一个新的名称',
             'The name says {}. A name says what the tool is, without an arm, the brand of another company or a promise that we cannot check. Please send another name.', (ARMS, BRANDS)),
            ('does', 'The line about the tool says {}. That line says what the tool does: no arm, and no promise that nobody here can check. Another one: --does-{} "..."',
             '一句话说明里有{}：这一句只写工具做什么，不写机械臂，也不写我们核实不了的承诺。请改写这一句',
             'The line about the tool says {}. It says what the tool does, without an arm or a promise that we cannot check. Please write it again.', (ARMS,))):
        for lang, text in tool[key].items():
            words = [found.group(0) for pattern in (CLAIMS, *(() if (key, lang) in ours else more)) for found in pattern.finditer(text)]
            words = [w for w in dict.fromkeys(words) if w.lower() not in tool['maker'].lower()]
            if words:
                out.append(Reason(us.format(', '.join(f'"{w}"' for w in words), lang), zh.format('、'.join(f'“{w}”' for w in words)), en.format(', '.join(f'"{w}"' for w in words))))
    return out


def unsaid(tool):
    """What the words say about hazards of which the maker says nothing: (words, hazards), both empty when there is nothing to ask."""
    text = ' '.join([*tool['name'].values(), *tool['does'].values(), *tool['card'].values(), tool.get('site', {}).get('name', '')])
    found = [] if 'hazards' in tool else [(pattern.search(text).group(0), hazard) for hazard, pattern in HURTS if pattern.search(text)]
    return list(dict.fromkeys(word for word, _ in found)), [hazard for _, hazard in found]


def hazards_of(text):
    """What --hazards says, as tool.json has it: {'en': 'Sharp edge. Moving blade.'} for "sharp edge, moving blade" and for 锋利边缘、运动刀片, {} for none."""
    said = [s.strip() for s in re.split(r'[,.;，、。；]', clean(text)) if s.strip()]
    if NO_HAZARD.fullmatch(clean(text)):
        return {}
    known = {**{en.lower(): en for en in HAZARDS}, **{zh: en for en, zh in HAZARDS.items()}, **{was.lower(): en for was, en in BEFORE.items()}}
    if all(s.lower() in known for s in said):
        return {'en': ' '.join(known[s.lower()] + '.' for s in said)}
    return {'zh': '，'.join(said)} if CJK.search(text) else {'en': ' '.join(sentence(s) for s in said)}


def script_json(data):
    """JSON that can stand inside <script>: a maker's text cannot close the tag."""
    return json.dumps(data, ensure_ascii=False, indent=2).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')


def licence_key(said):
    return next((key for key, (pattern, _, _) in LICENCES.items() if re.search(pattern, said or '')), '')


# ---------------------------------------------------------------- what arrives in the mail
# a mail of the form names the fields; answers that somebody copied from the page carry its labels
FIELDS = {'tool_what': 'what', 'tool_does': 'does', 'category': 'category', 'mass_g': 'mass_g', 'mass_kg': 'mass', 'licence': 'licence', 'design_link': 'design', 'name': 'maker',
          'build': 'build', 'price_each': 'price', 'real_height_mm': 'height', 'level': 'level', 'brief': 'brief', 'goal': 'goal', 'card_does': 'does', 'card_use': 'use', 'card_avoid': 'avoid', 'card_done': 'done', 'card_fail': 'fail',
          'hazards': 'hazards', 'hazard_none': 'hazard none', **{'hazard_' + en.lower().replace(' ', '_'): 'hazard ' + en for en in HAZARDS}}          # one box each on the page for files, one answer on the page for a scan
LABELS = {'主要危险': 'hazards', 'main hazards': 'hazards', '名称': 'what', 'name': 'what', '这是什么工具': 'what', 'what is the tool': 'what', '用途': 'category', 'use': 'use or category', '一句话说明它做什么': 'does', 'what it does, in one line': 'does',
          '做什么': 'does', 'does': 'does', '质量（g）': 'mass_g', 'mass (g)': 'mass_g', '质量（kg）': 'mass', 'mass (kg)': 'mass', '质量': 'mass', 'mass': 'mass',
          'from the balance point to the top face, the one that meets the tool module': 'balance', '平衡点到顶面的距离（顶面是朝工具模块的一面）': 'balance',          # not read here, but it ends the mass above it: the name is longer than other allows
          'tool_json': 'json', 'data for the product page': 'json', '商品页数据': 'json', 'model file': 'model file', '模型文件': 'model file', '等级': 'level', 'level': 'level', '别人可以怎么用这个模型': 'licence', 'what may others do with the model': 'licence',
          '别人可以怎么用它': 'licence', 'what may others do with it': 'licence', '设计的链接': 'design', 'link to the design': 'design', '页面上的署名': 'maker', 'name on the page': 'maker',
          '怎么用': 'use', '不要做什么': 'avoid', '不能做什么': 'avoid', 'avoid': 'avoid', '怎样算完成': 'done', 'done': 'done', '出错时怎么办': 'fail', 'fail': 'fail', 'goal': 'goal', 'listing': 'goal', '上架': 'goal',
          'how to use it': 'use', 'what to avoid': 'avoid', 'done when': 'done', 'if it fails': 'fail',          # the six lines of a card have these names since December 2026; the older ones above still arrive
          'your price for one tool, with currency': 'price', '你的单价和币种': 'price', 'real height': 'height', '实际高度': 'height'}

# a tag of HTML, with its attributes. Not every < in a mail begins one: the words of a maker may hold it too
TAG = r'''</?[A-Za-z][A-Za-z0-9:]*(?:\s+[A-Za-z:_-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*\s*/?>|<![^<>]*>'''


def mail_text(raw, name='The first file'):
    """The text of what somebody saved: a .txt or .json, a page saved as .html, or a whole message (.eml) with its parts decoded.
    Answers that a person pasted behind a saved message count too, although they belong to none of its parts."""
    if re.match(rb'(?:[A-Za-z][A-Za-z0-9-]*:[^\n]*\n(?:[ \t][^\n]*\n)*){3}', raw) and re.search(rb'^(?:MIME-Version|Content-Type):', raw, re.I | re.M):
        raw = re.sub(rb'(?i)(charset="?)gb2312\b', rb'\1gb18030', raw)          # Outlook and Foxmail write gb2312 and mean the code page 936, which has more characters
        message, tail, parts = message_from_bytes(raw, policy=policy.default), b'', []
        if message.is_multipart():
            end = b'--' + str(message.get_boundary()).encode('utf-8', 'surrogateescape') + b'--'
            message = message_from_bytes(raw.replace(end, end + b'\n'), policy=policy.default)
            tail = (message.epilogue or '').encode('utf-8', 'surrogateescape')
        elif str(message.get('Content-Transfer-Encoding')).lower() == 'base64':
            end = re.compile(rb'(?:[A-Za-z0-9+/=]*[ \t\r]*\n)*').match(raw, re.search(rb'\r?\n\r?\n', raw).end()).end()
            if re.search(rb'[^A-Za-z0-9+/=\s]', raw[end:]):
                message, tail = message_from_bytes(raw[:end], policy=policy.default), raw[end:]
        for part in message.walk():
            if part.get_content_maintype() == 'text':
                try:
                    parts.append(part.get_content())
                except (LookupError, UnicodeError):
                    parts.append((part.get_payload(decode=True) or b'').decode('utf-8', 'replace'))
        return '\n'.join([*parts, tail.decode('utf-8', 'replace')])
    for code in ('utf-16',) if raw[:2] in (b'\xff\xfe', b'\xfe\xff') else ('utf-8-sig', 'gb18030'):
        try:
            return raw.decode(code)
        except UnicodeError:
            continue
    raise Refuse(f'{name} is not a text file. Save the whole mail as text (.txt or .eml) and give that.')


def answers(text):
    """The answers in a mail of the form, or copied from the page: {key: words}. A value stands behind the name or below it."""
    names = FIELDS if re.search(r'^\W*tool_what\b', text, re.M) else LABELS
    # what ends an empty field, or one whose words fill several lines: a field that is not read here
    other = re.compile(r'(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)+|email|notes)\s*(?:$|[\t:：|=])' if names is FIELDS else r'[^：:.。]{1,40}[：:]\s*\S')
    lines, said, k = [line.strip(' \t|*>') for line in text.replace('\xa0', ' ').splitlines()], {}, 0          # some programs write every space as one that does not break
    lines = [line for line in lines if line]

    def split(line):
        for cut in (r'\t+', r'\s*[：:]\s*', r'\s*\|\s*', *([r'\s*=\s*'] if names is FIELDS else [])):          # = is how a browser without JavaScript writes an answer into the email
            name, *rest = re.split(cut, line, maxsplit=1)
            key = names.get(name.strip().lower().rstrip('?？:：').replace(' · 选填', '').replace(' · optional', '').strip())
            if key:
                return key, rest[0].strip() if rest else ''
        return None, ''
    while k < len(lines):
        key, value = split(lines[k])
        k += 1
        while key and k < len(lines) and (not value or names is LABELS) and not split(lines[k])[0] and not other.match(lines[k]):
            value = f'{value} {lines[k]}'.strip()
            k += 1
        if key and value and (key, value.lower()) != ('maker', 'value'):          # "Name | Value" is the head of the table in the mail
            said.setdefault(key, value if key in ('use', 'avoid', 'done', 'fail') else re.sub(r'(?<=[\u2e80-\uffef]) (?=[\u2e80-\uffef])', '', value))          # only these four have lines of their own. Elsewhere a mail program has broken the line, and inside a Chinese sentence that was no space
    return said


def category_key(said, categories):
    """The key of a use, from its key or its name in either language."""
    word = clean(said, 60).lower()
    return next((c['key'] for c in categories if word and word in (c['key'], c['en'].lower(), c['zh'])), '')


def fill(into, more):
    """Puts into the first what only the second has."""
    for key, value in more.items():
        if into.get(key) in (None, '', [], {}):
            into[key] = value
        elif isinstance(into[key], dict) and isinstance(value, dict):
            fill(into[key], value)
    return into


def find_listing(text, categories=()):
    """(listing, how) in what was given: how is 'file' for a tool.json, 'mail' for a mail that holds one (the hidden field tool_json),
    'answers' when there are only the answers of the form. What the hidden field lacks is taken from a second one in the same file: the
    answers copied from the page after Xilume opened the maker's video there. What no hidden field holds is read from the plain ones: format 1 left some answers out,
    and a mass such as "ca. 85 g" is no number for the page. heard: the maker's own words for the mass, where they are more or less than one number.
    goal: there when the maker ticked "Do not list it. I only want the ToolIF description." Nothing is listed then."""
    decoder, sent, how = json.JSONDecoder(strict=False), [], 'mail'
    plain = unescape(re.sub(TAG, ' ', re.sub(r'(?i)</t[dh]>|</?(?:tr|p|div|li|h\d)\b[^<>]*>|<br[^<>]*>', '\n', re.sub(r'(?is)<(style|script)\b.*?</\1>', ' ', text)))) if re.search(r'(?i)<(?:td|br|p|div)\b', text) else text
    try:
        return decoder.decode(text.strip()), 'file'
    except ValueError:
        pass
    for source in dict.fromkeys((text, unescape(text), plain)):          # the one that shows the most: a mail may hold one listing in HTML and one pasted behind it
        seen = []
        for found in re.finditer(r'\{\s*(?="format")', source):
            quoted = re.match(r'(?:[ \t]*>)*', source[source.rfind('\n', 0, found.start()) + 1:found.start()]).group(0).count('>')
            line = re.sub(r'[ \t]*\r?\n(?:[ \t]*>){0,%d}[ \t]?' % quoted, '\n', source[found.start():])          # the page writes it in one line: a mail program has broken it, and a quoted one has > before each line
            line = re.sub(r'(?<=[\u2e80-\uffef])\n(?=[\u2e80-\uffef])', '', line).replace('\n', ' ').replace('\xa0', ' ')          # a break inside a Chinese sentence was no space
            try:
                data, _ = decoder.raw_decode(line)
            except ValueError:
                continue
            if str(data.get('format')).startswith('toolplace-listing/'):
                seen.append(data)
        sent = seen if len(seen) > len(sent) else sent
    said = answers(plain)
    if not sent and 'toolplace-listing/' in text:
        raise Refuse('The line “Data for the product page” (tool_json) in this mail is damaged, and with it the size and the figures would be lost. Save the mail once more as .eml or .txt without changing it.')
    if not sent and 'what' not in said:
        raise Refuse('No tool was found in this file. Save the whole mail as text (.txt or .eml) and give that, or give the tool.json.')
    data, how = (sent[0], 'mail') if sent else ({'format': FORMAT}, 'answers')
    for more in sent[1:]:
        fill(data, more)
    if said.get('brief') and not data.get('brief'):          # the planned tool the maker answers
        data['brief'] = said['brief']
    both = said.pop('use or category', '')          # "Use" is the label of two fields
    if both:
        said.setdefault('category' if category_key(both, categories) else 'use', both)
    if category_key(said.get('category'), categories):
        said['category'] = category_key(said['category'], categories)
    ticked = [key[7:] for key in said if key.startswith('hazard ')]
    if 'hazards' not in data and (said.get('hazards') or ticked):
        data['hazards'] = hazards_of(said.get('hazards') or ', '.join([h for h in ticked if h != 'none'] or ticked))
    des = data.setdefault('description', {}) if isinstance(data.get('description', {}), dict) else data.update(description={}) or data['description']
    if not re.match(r'(?i)do not list|不上架|only the toolif|on$', said.get('goal', '')):          # a line of the maker's notes may begin with "Goal:" too
        said.pop('goal', None)
    for key in ('goal', 'price', 'height'):          # price and height are remarks for the person who lists it: stored() does not keep them, and no page shows them
        if said.get(key):
            data[key] = said[key]
    scanned = data.get('mount') == 'Xilume Lumi' or 'mass_g' in said or licence_key(said.get('licence')) in ('by', 'shown') or re.search('ToolPlace (?:tool, no electricity|不用电的工具)', text)
    weighed = said.get('mass_g') or said.get('mass')          # an email of before 2027 may say only "Mass: 85". The page for a scan asks for grams, the one for files for kilograms
    mass, exact = kilograms(weighed, 'g' if scanned else 'kg')
    put = number(des.get('mass_kg'))
    if weighed and (not exact and not put or put and mass and abs(mass - put) > max(0.0001, 0.02 * mass)):          # "1,200" grams, which the page took for 1.2: what was typed counts
        data['heard'] = weighed
        des.pop('mass_kg', None)
    level = number(said.get('level', '')[:1])
    for where, key, value in ((data, 'name', said.get('what')), (data, 'does', said.get('does')), (data, 'category', said.get('category')), (data, 'maker', said.get('maker')), (data, 'design', said.get('design')),
                              (data, 'licence', said.get('licence')), (data, 'build', said.get('build')), (data, 'mount', 'Xilume Lumi' if scanned else 'Xilume Basalt'),
                              (des, 'mass_kg', mass), (des, 'level', level)):
        if value not in (None, '') and not where.get(key):
            where[key] = value
    if how == 'answers':
        des['card'] = {k: said[k] for k in STEPS + LINES if k in said}
    else:          # the visitor can correct an answer in the email that has opened. tool_json does not know of it
        card = des.get('card') if isinstance(des.get('card'), dict) else {}
        bare = lambda text: re.sub(r'\W+', '', str(text)).lower()
        other = [(key, said[key]) for key, have in (('what', data.get('name')), ('does', data.get('does')), ('maker', data.get('maker')), ('design', data.get('design')), ('category', data.get('category')), *((k, card.get(k)) for k in ('use', 'avoid', 'done', 'fail')))
                 if said.get(key) and bare(said[key]) not in [bare(v) for v in (have.values() if isinstance(have, dict) else [have])]]
        if said.get('licence') and licence_key(said['licence']) != licence_key(data.get('licence')):
            other.append(('licence', said['licence']))
        data['corrected'] = other
    return data, how


# ---------------------------------------------------------------- the maker's words and numbers
def listing(data, against=None):
    """(tool, notes). tool holds what the maker said, cleaned, in the words of toolif/tools.js:
    name, does {en or zh}, category, brief, maker, design, licence_said, build, level, card, mass, com, bbox, grip, site {name, kind, at, press}, act, obs, amp, hazards, model.
    A value that is missing or unusable is absent. notes are sentences for the person who lists it. What speaks against the tool is raised as Refuse, all of it at once;
    with a list in against it goes there instead, and the caller looks for more."""
    if not isinstance(data, dict) or data.get('format') not in READS:
        raise Refuse(f'This is not a ToolPlace listing: "format" must be "{FORMAT}". Save the mail of the form as text and give that.')
    notes, tool, stop = [], {}, []

    def words(value, cap, where):
        text = clean(value, 4000)
        found = private(text)
        for what, _ in found:
            notes.append(f'{what[:1].upper() + what[1:]} in {where} was taken out: the repository is public. Read what is left of it.')
        text = clean(without_private(text) if found else text, 4000)
        if len(text) > cap:
            notes.append(f'{where[:1].upper() + where[1:]} is longer than {cap} characters and was cut: "{clean(text, cap)}". Give a shorter one.')
        return clean(text, cap)

    def worded(value, cap, where):          # under the language the words are in, whatever the file says
        out = {}
        for text in value.values() if isinstance(value, dict) else [value]:
            text = words(text, cap, where)
            if text and text != 'tool':          # what the first form wrote when nobody gave a name
                out.setdefault(language(text), text)
        return out

    part_of = lambda key, of: of.get(key) if isinstance(of.get(key), dict) else {}
    des = part_of('description', data)
    raw_card = part_of('card', des)
    card = {k: words(raw_card.get(k), 4000, f'the card ({k})') for k in CARD}          # measured whole: a card is never cut to make it pass
    tool['card'] = card = {k: v for k, v in card.items() if v}
    size = sum(len(v.encode()) for v in card.values())
    if size > CARD_BYTES and not any(CJK.search(v) for v in card.values()):          # a card in Chinese is written in English here, and measured then
        notes.append(f'The card is {size} bytes, and {CARD_BYTES} fit in a tool. Shorten the English lines in page.json. The maker reads them on the preview.')
    if any(CJK.search(v) for v in card.values()):
        notes.append('The maker wrote the card in Chinese. A tool stores it in English: the English lines in page.json become the card.')
    tool['name'] = worded(data.get('name'), 60, 'the name') or worded(card.get('what'), 60, 'the name')
    tool['does'] = {k: sentence(v, k == 'zh') for k, v in (worded(data.get('does'), 140, 'the line about the tool') or worded(card.get('does'), 140, 'the line about the tool')).items()}
    tool['maker'], tool['licence_said'] = words(data.get('maker'), 60, 'the name of the maker'), clean(data.get('licence'), 80)
    for key in ('category', 'brief'):
        if isinstance(data.get(key), str) and re.fullmatch(r'[a-z][a-z0-9-]{1,39}', data[key]):
            tool[key] = data[key]
    build = clean(data.get('build'), 60)
    if build:
        tool['build'] = next((k for k, pattern in BUILDS.items() if pattern and re.search(pattern, build)), 'ask')
    tool['design'] = https(data.get('design'))
    for key, text in data.get('corrected') or []:
        notes.append(f'The email says "{words(str(text), 160, "the email")}" ({key}), and its line for the product page (tool_json) says something else. The visitor has changed it in the email: ask, or give the option.')
    if data.get('price'):
        notes.append(f'The maker asks "{words(str(data["price"]), 40, "the price")}" for one tool. This is for our quote. No page shows it.')
    if data.get('height'):
        notes.append(f'The maker measured the height: "{words(re.sub(r' ?mm$', '', str(data["height"])), 12, "the height")}" mm. The size here and the saved model have it already. In a video that we work on ourselves, bring the model to it.')
    level = number(des.get('level'))
    if level in (0, 1, 2):
        tool['level'] = int(level)
    elif data.get('mount') == 'Xilume Lumi':
        tool['level'] = 0
    elif des.get('level') is not None:
        notes.append('The level is not 0, 1 or 2 and was left out.')
    flat = tool.get('level') == 0          # it lies on a sheet of A4, y up; every other tool has z away from the arm

    mass = number(des.get('mass_kg'))
    if mass is not None:
        odd = ('A mass is more than zero: ask the maker, then add --mass 0.42.' if mass <= 0 else f'That is above 50 kg. If these are grams, add --mass {mass:g}g.' if mass > 50 else
               f'That is less than a gram. If these are kilograms, add --mass {mass * 1000:g}.' if mass < 0.001 else '')
        if odd:
            stop.append(Reason(f'The mass is {mass:g} kg. {odd}', f'质量写的是 {mass:g} kg。请告诉我们实际的质量和单位', f'The mass is given as {mass:g} kg. Please tell us the real mass and its unit.'))
        else:
            tool['mass'] = round(mass, 4)
    bounds = des.get('bounds_m')
    low, high = (triple(bounds[0]), triple(bounds[1])) if isinstance(bounds, (list, tuple)) and len(bounds) == 2 else (None, None)
    if low and high:
        if any(a > b for a, b in zip(low, high)):
            notes.append('The two corners of the box were the wrong way round and were put in order.')
            low, high = [min(a, b) for a, b in zip(low, high)], [max(a, b) for a, b in zip(low, high)]
        odd = odd_box(low, high, flat)
        if odd:
            stop.append(odd._replace(text=odd.text + ' If the 3D file is right, add --measure.'))
        else:
            tool['bbox'] = [low, high]
    elif bounds is not None:
        notes.append('The box (bounds_m) is not two corners of three numbers and was left out.')
    com = triple(des.get('centre_of_mass_m'))
    if com:
        tool['com'] = com
        if 'bbox' in tool and not inside(com, tool['bbox'], 0.02):
            notes.append('The centre of mass lies outside the box of the tool. Ask the maker which of the two is right.')
    amp = number(des.get('max_current_a'))
    if amp is not None and 0 < amp <= 3:
        tool['amp'] = amp
    elif amp is not None:
        notes.append(f'The current is {amp:g} A. Basalt gives a tool up to 3 A: ask the maker.')

    grip = triple(part_of('grip', des).get('at_m'))
    if grip:
        tool['grip'] = grip
    part = part_of('working_part', des)
    site = {}
    if words(part.get('name'), 40, 'the working part') not in ('', 'working part'):
        site['name'] = words(part.get('name'), 40, 'the working part')
    if part.get('kind') in KINDS:
        site['kind'] = part['kind']
    if triple(part.get('at_m')):
        site['at'], box = triple(part['at_m']), tool.get('bbox')
        if box and not flat and site['at'][:2] == [0, 0] and abs(site['at'][2] - (box[1][2] - box[0][2])) < 0.001:          # the form puts it at the far end and counts the whole length to get there
            site['at'][2] = box[1][2]
    for where, name in ((tool.get('grip'), 'grip'), (site.get('at'), 'working part')):
        if where and 'bbox' in tool and not inside(where, tool['bbox'], 0.005):
            notes.append(f'The {name} lies outside the box of the tool. Ask the maker.')
    press = part.get('press_n')
    press = [number(v) for v in press] if isinstance(press, (list, tuple)) and len(press) == 2 else None
    if press and None not in press and max(press) > 0 and min(press) >= 0:
        site['press'] = sorted(press)
    elif part.get('press_n') is not None:
        notes.append('The press force is not a range from zero upwards and was left out.')
    if site:
        tool['site'] = site
    tool['act'], tool['obs'] = controls(des.get('controls'), words, notes, stop), readings(des.get('readings'), words, notes)
    hazards = worded(data.get('hazards'), 200, 'the hazards')
    for was, now in BEFORE.items():
        hazards = {lang: said.replace(was, now if lang == 'en' else HAZARDS[now]) for lang, said in hazards.items()}
    if hazards or data.get('hazards') == {}:
        tool['hazards'] = {} if all(NO_HAZARD.fullmatch(v) for v in hazards.values()) else hazards
    model, seen = {**part_of('placement', data), **part_of('model', data)}, {}
    if model.get('from') in ('scan', 'video', 'file'):
        seen['from'] = model['from']
    if model.get('unit') in ('mm', 'cm', 'm', 'in'):
        seen['unit'] = model['unit']
    for key, most in (('side', 6), ('quarter', 3), ('triangles', 2e6), ('frames', 1e4), ('points', 1e6)):
        value = number(model.get(key))
        if value is not None and 0 <= value <= most:
            seen[key] = int(value)
    if isinstance(model.get('warnings'), list):
        seen['warnings'] = [w for w in model['warnings'][:8] if isinstance(w, str) and re.fullmatch(r'[a-z][a-z-]{1,30}', w)]
    if seen:
        tool['model'] = seen
    if against is not None:
        against += stop
    elif stop:
        raise Refuse(*stop)
    return tool, notes


def odd_box(low, high, flat=False):
    """The reason when a box cannot be that of a tool, else None."""
    long = max(b - a for a, b in zip(low, high))
    if long > 2 or long < 0.005:
        us = 'above 2 m. Lengths in tool.json are metres: if these are millimetres, divide them by 1000.' if long > 2 else 'under 5 mm. Lengths in tool.json are metres: check the unit with the maker.'
        said = f'{long:g} m' if long > 2 else f'{long * 1000:g} mm'
        return Reason(f'The tool is {said} long, {us}', f'填写的尺寸有 {said} 长。请核对单位', f'The size you entered is {said} long. Please check the unit.')
    if not flat and high[2] <= 0.001:
        return Reason(f'The tool lies behind its mount face (z from {low[2]:g} to {high[2]:g} m). In ToolIF z points out of the mount face, away from the arm.',
                      '按填写的尺寸，工具在安装面的后面。请告诉我们哪一面连接底座', 'By the size you entered, the tool lies behind its mount face. Please tell us which face goes onto the base.')
    return None


def inside(point, box, slack):
    return all(box[0][i] - slack <= point[i] <= box[1][i] + slack for i in range(3))


def unit_of(item, words, notes):
    """{'unit': 'rpm'} for 转/分, {} when there is none, or none that a page in English can show."""
    said = words(item.get('unit'), 12, 'a unit')
    unit = UNITS.get(said, said)
    if CJK.search(unit):
        notes.append(f'The unit "{said}" of "{clean(item.get("name"), 40)}" has no sign here and was left out. Write its sign in tool.json, as in "unit": "rpm".')
        return {}
    return {'unit': unit} if unit else {}


def field_name(name):
    """A name as a robot reads it, in the style of our own: motor_speed. One in Chinese stays as it is until a person has written the English one."""
    return name if CJK.search(name) else '_'.join(name.lower().split())


def robot_name(name, names):
    """The same for a control or a reading of a listed tool. names: page.json has the English for what the maker wrote in Chinese."""
    said = clean(names.get(name), 40)
    return field_name(said) if CJK.search(name) and said and not CJK.search(said) else name


def twice(name, out, what, then, notes):
    """A robot sets a control by its name, so there is one of each."""
    if name in [row['name'] for row in out]:
        notes.append(f'Two {what} are called "{name}", and a robot cannot tell them apart. The second one was left out. Ask the maker for another name, then {then}.')
        return True
    return False


def controls(value, words, notes, stop):
    out = []
    for item in value[:8] if isinstance(value, list) else []:
        said = words(item.get('name'), 40, 'a control') if isinstance(item, dict) else ''
        name = field_name(said)
        if not name or twice(name, out, 'controls', 'add it with --control', notes):
            continue
        if item.get('type') == 'on/off':
            out.append({'name': name, 'kind': 'switch', 'labels': ['off', 'on']})
            continue
        low, high = number(item.get('min')), number(item.get('max'))
        if item.get('type') != 'level' or high is None:          # a robot cannot set it, and nobody guesses
            stop.append(Reason(f'Control "{said}" is neither on/off nor a value with a range. Ask the maker, then --control "{said} on/off" or, for a value, --control "{said} 0 100 %".',
                               f'控制项“{said}”是开关，还是可以设定的数值？是数值的话，请写出单位、最小值和最大值', f'Is the control "{said}" on/off, or a value that can be set? For a value, please tell us its unit, its smallest and its largest number.'))
            continue
        a = {'name': name, 'kind': 'level'}
        if low is not None and high is not None and low > high:
            notes.append(f'Control "{name}": the least and the greatest value were the wrong way round and were put in order.')
            low, high = high, low
        for key, v in (('min', low), ('max', high)):
            if v is not None:
                a[key] = int(v) if v == int(v) else v
        out.append({**a, **unit_of(item, words, notes)})
    return out


def control_of(text):
    """What --control says, as tool.json has it: "lamp on/off" or "speed 0 100 %". None when it is neither."""
    found = re.fullmatch(r'([^\W\d_][\w -]{0,39}?)\s+(?:(on/off)|(-?\d+(?:[.,]\d+)?)\s*(?:\s|-|–|to|bis|到|至)\s*(-?\d+(?:[.,]\d+)?)\s*(\S{0,12}))', clean(text))
    if not found:
        return None
    name, switch, low, high, unit = found.groups()
    return {'name': name, 'type': 'on/off'} if switch else {'name': name, 'type': 'level', 'min': number(low), 'max': number(high), **({'unit': unit} if unit else {})}


def readings(value, words, notes):
    out = []
    for item in value[:8] if isinstance(value, list) else []:
        name = field_name(words(item.get('name'), 40, 'a reading')) if isinstance(item, dict) else ''
        if name and not twice(name, out, 'readings', 'write it into tool.json', notes):
            out.append({'name': name, **unit_of(item, words, notes)})
    return out


def describe(tool, card):
    """The part "description" of a tool.json."""
    des = {'protocol': 'ToolIF 1.0', **({'level': tool['level']} if 'level' in tool else {}), **({'card': card} if card else {})}
    for key, name in (('mass', 'mass_kg'), ('com', 'centre_of_mass_m'), ('bbox', 'bounds_m')):
        if key in tool:
            des[name] = tool[key]
    if 'grip' in tool:
        des['grip'] = {'at_m': tool['grip']}
    if tool.get('site'):
        des['working_part'] = {out: tool['site'][key] for key, out in (('name', 'name'), ('kind', 'kind'), ('at', 'at_m'), ('press', 'press_n')) if key in tool['site']}
    if tool['act']:
        des['controls'] = [{'name': a['name'], 'type': 'on/off' if a['kind'] == 'switch' else 'level', **{k: a[k] for k in ('unit', 'min', 'max') if k in a}, 'off': 'off' if a['kind'] == 'switch' else min(max(a.get('min', 0), 0), a.get('max', float('inf')))} for a in tool['act']]
    if tool['obs']:
        des['readings'] = tool['obs']
    if 'amp' in tool:
        des['max_current_a'] = tool['amp']
    return des


def stored(tool):
    """tool.json as it is kept in the folder: only what listing() let through, so that reading it again gives the same tool."""
    flat = tool.get('level') == 0
    return {'format': FORMAT, 'name': tool['name'], **{k: tool[k] for k in ('does', 'category', 'brief', 'maker', 'design') if tool.get(k)}, 'licence': tool['licence_said'],
            **({'build': {'maker': 'I can build it', 'workshop': 'Any workshop may build it', 'ask': 'Ask me each time'}[tool['build']]} if 'build' in tool else {}),
            'mount': 'Xilume Lumi' if flat else 'Xilume Basalt', 'frame': SHEET if flat else PART, 'description': describe(tool, tool['card']),
            **{k: tool[k] for k in ('hazards', 'model') if k in tool}}


# ---------------------------------------------------------------- the shape file
TYPES = {'char': 'b', 'int8': 'b', 'uchar': 'B', 'uint8': 'B', 'short': 'h', 'int16': 'h', 'ushort': 'H', 'uint16': 'H',
         'int': 'i', 'int32': 'i', 'uint': 'I', 'uint32': 'I', 'float': 'f', 'float32': 'f', 'double': 'd', 'float64': 'd'}


def read_ply(raw):
    """Count, box (metres) and number of working-part points of a shape file as toolplace/mesh.mjs writes it."""
    end = raw.find(b'end_header')
    if not raw.startswith(b'ply') or end < 0 or end > 8192:
        raise Refuse('shape.ply is not a PLY file.')
    head, start = raw[:end].decode('latin-1').splitlines(), raw.find(b'\n', end) + 1
    props = [line.split()[1:] for line in head if line.startswith('property ')]
    count = next((int(line.split()[2]) for line in head if re.fullmatch(r'element vertex \d+', line.strip())), 0)
    names = [p[-1] for p in props]
    if 'format binary_little_endian 1.0' not in head or not 50 <= count <= 400000 or any(k not in names for k in ('x', 'y', 'z', 'nx', 'ny', 'nz')) or any(p[0] not in TYPES for p in props):
        raise Refuse('shape.ply is not a shape file of ToolPlace: 50 to 400,000 points with x, y, z and nx, ny, nz, binary.')
    row = struct.Struct('<' + ''.join(TYPES[p[0]] for p in props))
    if len(raw) - start < count * row.size:
        raise Refuse('shape.ply ends before its points do.')
    at, flag = [names.index(k) for k in 'xyz'], names.index('working_part') if 'working_part' in names else -1
    low, high, working = [math.inf] * 3, [-math.inf] * 3, 0
    for values in row.iter_unpack(raw[start:start + count * row.size]):
        for axis in range(3):
            low[axis], high[axis] = min(low[axis], values[at[axis]]), max(high[axis], values[at[axis]])
        working += 1 if flag >= 0 and values[flag] else 0
    if not all(math.isfinite(v) for v in low + high):
        raise Refuse('shape.ply holds a value that is not a number.')
    return {'points': count, 'low': low, 'high': high, 'working': working, 'bytes': len(raw), 'print': hashlib.sha256(raw).hexdigest()[:12]}


def differ(said, found, part=0.03, least=0.002):
    """'' when two sizes, in metres, are the same thing: within 3 % or 2 mm, whichever way it lies. Otherwise the reason."""
    a, b = sorted(said, reverse=True), sorted(found, reverse=True)
    if all(abs(x - y) <= max(part * x, least) for x, y in zip(a, b)):
        return ''
    b, a = (' x '.join(f'{v * 1000:.0f}' for v in size) for size in (b, a))
    return Reason(f'The 3D file is {b} mm and the form says {a} mm. This is not the same tool. Ask the maker for the right file.', f'3D 文件的尺寸是 {b} mm，填写的是 {a} mm，两者对不上。请发对应的文件，或者告诉我们正确的尺寸',
                  f'The 3D file is {b} mm and the size you entered is {a} mm. They do not agree. Please send the right file, or tell us the right size.')


# ---------------------------------------------------------------- names and numbers
LETTERS = str.maketrans({'ß': 'ss', 'æ': 'ae', 'Æ': 'ae', 'œ': 'oe', 'Œ': 'oe', 'ø': 'o', 'Ø': 'o', 'ł': 'l', 'Ł': 'l', 'đ': 'd', 'Đ': 'd', 'ð': 'd', 'Ð': 'd', 'þ': 'th', 'Þ': 'th', 'ı': 'i'})          # what NFKD does not take apart


def slug_of(text):
    """cable-stripper for "Cable stripper (v2)", grosse-zange for "Große Zange". Empty when the text has no Latin letters."""
    text = text.translate(LETTERS)
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', text).strip('-')[:40].strip('-')


def records(folder=FOLDER):
    """removed.json as it is: a line for every number that was given and is no longer in use. One without a slug was never on the site."""
    file = Path(folder) / 'removed.json'
    if not file.is_file():
        return []
    try:
        lines = json.loads(file.read_text(encoding='utf-8'))
        assert isinstance(lines, list)
    except (ValueError, AssertionError) as error:          # read as empty, a number would be given out a second time
        raise SystemExit(f'{file} is damaged ({error or "it is no list"}). It holds the numbers that are never given again: put it right first.') from None
    return [r for r in lines if isinstance(r, dict)]


def removed(folder=FOLDER):
    """The tools that were taken down: [{'slug', 'no', 'name': {en, zh}, 'date'}], oldest first. Their addresses keep one line and no reason."""
    return sorted((r for r in records(folder) if re.fullmatch(r'[a-z0-9-]{3,40}', str(r.get('slug'))) and re.fullmatch(r'20\d\d-\d\d-\d\d', str(r.get('date')))),
                  key=lambda r: (r['date'], r['slug']))


def next_no(folder=FOLDER):
    """The next free item number. It counts on from the highest one ever given, also when that tool was taken down."""
    given = [str(r.get('no')) for r in records(folder)]
    for file in Path(folder).glob('*/page.json'):
        try:
            given.append(str(json.loads(file.read_text(encoding='utf-8')).get('no')))
        except (OSError, ValueError, AttributeError) as error:
            raise SystemExit(f'{file} is damaged ({error}). It holds an item number, and a number is given only once: put it right first.') from None
    return f'TP-{max([FIRST_NO - 1] + [int(no[3:]) for no in given if re.fullmatch(r"TP-[0-9]{4}", no)]) + 1}'


def taken(slug, folder=FOLDER, own=True, other=True):
    """A sentence when the slug cannot be used, else ''. own: an existing folder of this name counts. other: the address that the sentence names is free itself."""
    def instead(tail):          # -2, -3 and so on
        names = [slug[:40 - len(t)].rstrip('-') + t for t in (tail, *(f'{tail.removesuffix("-2")}-{n}' for n in range(2, 100)))]
        return next((name for name in names if not taken(name, folder, own, False)), names[0]) if other else names[0]
    if not re.fullmatch(r'[a-z][a-z0-9]*(-[a-z0-9]+)*', slug) or not 3 <= len(slug) <= 40:
        return f'"{clean(slug, 60)}" cannot be an address. Use 3 to 40 small letters, digits and hyphens, beginning with a letter: --slug cable-stripper'
    catalog = json.loads((HERE / 'catalog.json').read_text(encoding='utf-8'))
    if slug in {item[k] for item in catalog['tools'] for k in ('slug', 'key') if item.get(k)}:
        return f'"{slug}" is already the name of a tool in the shop. Give another one, for example with the name of the maker: --slug {instead("-by-maker")}'
    gone = {r['slug'] for r in removed(folder)}
    page = ROOT / 'toolplace' / slug          # a folder with design.marker belongs to a tool like this one, and the folder of the designs says whether it is still listed
    if slug in RESERVED or page.is_dir() and not (page / 'design.marker').is_file() and slug not in gone:
        return f'"{slug}" is a page of ToolPlace, or reads like one. Give another address: --slug {instead("-tool")}'
    if re.fullmatch(r'con|prn|aux|nul|(?:com|lpt)\d', slug):
        return f'"{slug}" cannot be the name of a folder on Windows. Give another address: --slug {instead("-tool")}'
    if own and slug in gone:
        return f'A tool at /toolplace/{slug}/ was taken down, and that address says so. Give another one: --slug {instead("-2")}'
    if own and (Path(folder) / slug).exists():
        return f'{slug} is listed already. For new files or figures of the same tool add --update; for a second tool --slug {instead("-2")}'
    return ''


# ---------------------------------------------------------------- page.json
def new_page(tool, slug, no, today):
    """page.json with everything the maker's words give. The same names as in catalog.json; what a person still has to write is in todo()."""
    name = {k: tool['name'].get(k, '') for k in ('en', 'zh')}
    name['en'] = name['en'][:1].upper() + name['en'][1:]
    key = licence_key(tool['licence_said'])
    page = {'no': no, 'slug': slug, 'status': 'available', 'category': tool.get('category', ''), 'by': {'name': tool['maker'], 'url': ''}, 'name': name,
            'does': {k: tool['does'].get(k, '') for k in ('en', 'zh')}, 'price': None}
    for k in STEPS + LINES:
        said = tool['card'].get(k)
        if said:
            steps = sentences(said)
            page[k] = {lang: (steps if k in STEPS else sentence(said, lang == 'zh')) if lang == language(said) else ([] if k in STEPS else '') for lang in ('en', 'zh')}
    part = tool.get('site', {}).get('name')
    if tool.get('level') == 0:          # the maker clicks the two places. The page names them, as on every tool in Lumi
        page['grip'] = {'en': '', 'zh': ''}
    if part or tool.get('level') == 0:
        page['working'] = {k: part if part and k == language(part) else '' for k in ('en', 'zh')}
    if unnamed(tool):
        page['names'] = {name: ENGLISH.get(name, '') for name in unnamed(tool)}
    if tool.get('hazards'):
        page['hazards'] = {k: tool['hazards'].get(k, '') for k in ('en', 'zh')}
        known = [HAZARDS.get(h.strip()) for h in page['hazards']['en'].split('.') if h.strip()]
        if known and all(known) and not page['hazards']['zh']:
            page['hazards']['zh'] = '，'.join(known)
    if tool.get('level') != 0:
        page.update(design=tool['design'], build=tool.get('build', 'ask'))
    page.update(licence={'key': key, 'name': CC_BY[0] if key == 'by' else '', 'url': CC_BY[1] if key == 'by' else ''}, listed=today, changed=today, revision=1)
    names = [name['en'].lower(), *re.findall(r'[a-z]{3,}', name['en'].lower()), name['zh'], tool['maker'].lower()]
    page['words'] = '|'.join(dict.fromkeys(w for w in names if w))
    return page


def unnamed(tool):
    """The names of controls and readings whose other language is not in SHARED, and every one that is in Chinese."""
    return list(dict.fromkeys(x['name'] for x in tool['act'] + tool['obs'] if x['name'] not in SHARED))


def todo(page, tool):
    """What a person still writes: (field in page.json, sentence). The site is not built while one is open."""
    need, two = [], (('en', 'English', 'zh'), ('zh', 'Chinese', 'en'))
    of = lambda key: page.get(key) if isinstance(page.get(key), dict) else {}
    if not of('name').get('en'):
        need.append(('name.en', 'the name of the tool in English, two or three words'))
    if not of('name').get('zh'):
        need.append(('name.zh', 'the name in Chinese'))
    if not of('does').get('en'):
        need.append(('does.en', 'one sentence in English: what the tool does'))
    if not of('does').get('zh'):
        need.append(('does.zh', 'the same sentence in Chinese, without 。 at the end'))
    if not page.get('category'):
        need.append(('category', 'the use, as in "categories" of catalog.json'))
    for key in STEPS:
        for lang, name, other in two:
            there, here = of(key).get(other) or [], of(key).get(lang) or []
            if there and len(here) != len(there) and (not here or lang == 'zh'):
                need.append((f'{key}.{lang}', f'the {len(there)} steps of {key}.{other} in {name}, as a list of {len(there)}' if len(there) > 1 else f'the line of {key}.{other} in {name}, as a list of one'))
    for key in LINES + ('working', 'grip', 'hazards'):
        for lang, name, other in two:
            if of(key).get(other) and not of(key).get(lang):
                need.append((f'{key}.{lang}', f'"{of(key)[other]}" in {name}'))
    for key, what in (('grip', 'where Lumi holds it, for example "The handle" and "手柄"'), ('working', 'the part that does the work, for example "The front edge of the blade" and "刀片前缘"')) if tool.get('level') == 0 else ():
        if not of(key).get('en') and not of(key).get('zh'):
            need.append((f'{key}.en and {key}.zh', what))
    for name in unnamed(tool):
        said = clean(of('names').get(name), 40)
        if CJK.search(name) and (not said or CJK.search(said)):
            need.append((f'names.{name}', f'"{name}" in English, one or two words: a robot reads this name'))
        elif not said:
            need.append((f'names.{name}', f'"{name.replace("_", " ")}" in Chinese, for the table of controls and readings'))
    for rows, what in ((tool['act'], 'controls'), (tool['obs'], 'readings')):          # 速度 and 转速 are both "speed"
        heard = [robot_name(x['name'], of('names')) for x in rows]
        for i, name in enumerate(heard):
            if name in heard[:i]:
                which = next((x['name'] for x, said in zip(rows[i::-1], heard[i::-1]) if said == name and CJK.search(x['name'])), name)
                need.append((f'names.{which}', f'another English name for "{which}": two {what} are called "{name}", and a robot cannot tell them apart'))
    if of('licence').get('key') not in LICENCES:
        need.append(('licence.key', f'one of {", ".join(LICENCES)}. A tool without a licence is not listed'))
    elif of('licence')['key'] == 'own' and not of('licence').get('name'):
        need.append(('licence.name', "the name of the licence in the maker's repository, for example CERN-OHL-P-2.0"))
    if tool.get('level') != 0 and (page.get('design') or of('licence').get('key') == 'own') and not https(page.get('design')):          # files that came by email have no address
        need.append(('design', 'the https address of the design files'))
    return need


def advice(page, tool):
    """Good to have, never needed: (field, sentence)."""
    more = []
    if not page['by'].get('name'):
        more.append(('by.name', 'the name the maker wants to be shown under. Empty: "Provider not named"'))
    if page['licence']['key'] in ('sell', 'share', 'ask') and not page['licence']['name']:
        more.append(('licence.name', 'the exact name of the licence, as the repository states it, and licence.url, the https address of its text'))
    if tool.get('level') != 0 and not page.get('design'):
        more.append(('design', 'the https address of the design files, when they are somewhere. Without it the page has no such row'))
    if tool.get('level') != 0 and 'use' not in page:
        more.append(('use, avoid', 'how to use the tool, step by step, in both languages. Ask the maker'))
    more.append(('words', 'more search words in both languages, separated by |'))
    return more


# ---------------------------------------------------------------- one folder
def load_design(folder, pictures=PICTURES):
    """One tool as data. d['problems'] lists why it cannot be built; it is empty when the folder is complete."""
    folder, pictures, problems = Path(folder), Path(pictures), []
    where = folder.name
    say = lambda text: problems.append(f'{where}: {text}')
    d = {'slug': where, 'folder': folder, 'problems': problems}
    try:
        raw = [(folder / name).read_text(encoding='utf-8') for name in ('page.json', 'tool.json')]
        page, sent = map(json.loads, raw)
        tool, d['notes'] = listing(sent)
    except (OSError, ValueError) as error:
        say(f'page.json or tool.json cannot be read ({error}).')
        return d
    except Refuse as error:
        say(str(error))
        return d
    if not isinstance(page, dict) or page.get('slug') != where:
        say('"slug" in page.json must be the name of the folder.')
        return d
    bad = taken(where, folder.parent, own=False)
    if bad:
        say(bad)
    for name, value in (('page.json', page), ('tool.json', sent)):
        for at, text in every_text(value):
            for what, _ in private(text) if not text.startswith('https://') else ():
                say(f'{at} in {name} holds {what}. The repository is public: take it out.')
    catalog = json.loads((HERE / 'catalog.json').read_text(encoding='utf-8'))
    both = lambda key, cap: {k: clean((page.get(key) or {}).get(k) if isinstance(page.get(key), dict) else '', cap) for k in ('en', 'zh')}
    by, licence = (page.get(k) if isinstance(page.get(k), dict) else {} for k in ('by', 'licence'))
    d.update(tool=tool, no=clean(page.get('no'), 7), level=tool.get('level'), status=page.get('status'), category=page.get('category'), name=both('name', 60), does=both('does', 160), alt=both('alt', 200),
             by={'name': clean(by.get('name'), 60) or None, 'url': https(by.get('url')) or None}, price=page.get('price'), words=clean(page.get('words'), 600), design=https(page.get('design')) if tool.get('level') != 0 else '',
             licence={'key': licence.get('key'), 'name': clean(licence.get('name'), 60), 'url': https(licence.get('url'))}, build=page.get('build'), listed=clean(page.get('listed'), 10), changed=clean(page.get('changed'), 10),
             revision=page.get('revision') if isinstance(page.get('revision'), int) and page.get('revision') > 0 else 0)
    for key in STEPS:
        steps = page.get(key) if isinstance(page.get(key), dict) else {}
        d[key] = {k: [clean(s, 300) for s in steps.get(k) or [] if clean(s, 300)] for k in ('en', 'zh')} if steps.get('en') or steps.get('zh') else None
    for key in LINES + ('working', 'grip', 'hazards'):
        d[key] = both(key, 300) if any(both(key, 300).values()) else None
    d['names'] = {**SHARED, **{k: clean(v, 40) for k, v in (page['names'] if isinstance(page.get('names'), dict) else {}).items() if clean(v, 40)}}
    for field, what in todo(page, tool):
        say(f'write {field} in page.json: {what}.')
    for row in tool['act'] + tool['obs']:          # from here on every name is the one that a robot reads, and the word of the maker is its Chinese
        robot = robot_name(row['name'], d['names'])
        if robot != row['name']:
            d['names'][robot], row['name'] = row['name'], robot
    if tool.get('site', {}).get('name') and (d['working'] or {}).get('en'):
        tool['site']['name'] = d['working']['en']
    if d['alt']['en'] == '':
        d['alt'] = {'en': f'{d["name"]["en"]} on a white sheet of A4 paper.', 'zh': f'{d["name"]["zh"]}，放在一张白色 A4 纸上'}
    if not re.fullmatch(r'TP-\d{4}', d['no']) or int(d['no'][3:]) < FIRST_NO:
        say(f'"no" in page.json must be an item number from TP-{FIRST_NO} on.')
    if d['level'] not in (0, 1, 2):
        say('tool.json gives no level: 0 without electricity, 1 sensing, 2 powered.')
    if d['status'] not in STATUS:
        say(f'"status" in page.json must be {" or ".join(STATUS)}.')
    if d['category'] and d['category'] not in {c['key'] for c in catalog['categories']}:
        say(f'"category" in page.json must be one of {", ".join(c["key"] for c in catalog["categories"])}.')
    if d['price'] is not None and not (isinstance(d['price'], dict) and set(d['price']) == {'usd', 'cny'} and all(number(v) for v in d['price'].values())):
        say('"price" in page.json must be null or {"usd": 0, "cny": 0} with both figures.')
    for key in ('listed', 'changed'):
        if not re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])', d[key]):
            say(f'"{key}" in page.json must be a day, as in 2027-01-15.')
    if not d['revision']:
        say('"revision" in page.json must be a whole number from 1.')
    for key, given in (('by', by), ('licence', licence)):
        if given.get('url') and not d[key]['url']:
            say(f'{key}.url in page.json must be an https address.')
    for at, text in [(k, d[k][lang]) for k in ('name', 'does', 'alt') for lang in ('zh',)] + [(k, s) for k in STEPS if d[k] for s in d[k]['zh']] + [(k, d[k]['zh']) for k in LINES + ('hazards',) if d[k]]:
        if text.endswith('。'):
            say(f'{at}.zh in page.json ends with 。. Take it off.')
    for at in ('does', 'alt'):
        if d[at]['en'] and not re.search(r'[^.]\.$', d[at]['en']):
            say(f'{at}.en in page.json ends with one full stop.')
    for at, word, _ in claims([(f'{k}.{lang}', d[k][lang]) for k in ('name', 'does', 'alt') for lang in ('en', 'zh')]):
        say(f'{at} in page.json says "{word}". Xilume has not run this tool on an arm: say what it does and give numbers instead.')
    if tool.get('level') != 0:
        size = sum(len(v.encode()) for v in card(d).values())
        if size > CARD_BYTES:
            say(f'the English lines in page.json make a card of {size} bytes, and {CARD_BYTES} fit in a tool. Shorten use, avoid, done or fail.')
    elif 'mass' not in tool:
        say('tool.json gives no mass. A tool in Lumi needs it.')
    try:
        d['shape'] = read_ply((folder / 'shape.ply').read_bytes())
        if 'bbox' not in tool or differ([b - a for a, b in zip(*tool['bbox'])], [b - a for a, b in zip(d['shape']['low'], d['shape']['high'])], 0.15, 0.01):          # points can miss a thin tip
            say('shape.ply and the box in tool.json do not describe the same thing. Run add-design.py again with --update and the 3D file.')
    except OSError:
        say('shape.ply is missing. Run add-design.py again with --update and the 3D file.')
    except Refuse as error:
        say(str(error))
    lost = []
    for name, size in (('.webp', (1000, 1000)), ('-s.webp', (500, 500)), ('-turn.webp', (3000, 2000)), ('.glb', None)):
        try:
            data = (pictures / (where + name)).read_bytes()
            good = webp_size(data) == size if size else data[:4] == b'glTF' and len(data) <= 900000
        except OSError:
            if size:
                lost.append(where + name)
            else:
                say(f'{where}{name} is missing in images/toolplace/tools/. Run add-design.py again with --update and the 3D file.')
        except ValueError:
            good = False
            say(f'{where}{name} is not a WebP picture.')
        else:
            if not good:
                say(f'{where}{name} is not made like the others: ' + (f'{size[0]} x {size[1]} px. Run: {again(where)}' if size else 'a .glb of at most 900 KB.'))
    if lost:
        say(f'{", ".join(lost)} {"is" if len(lost) == 1 else "are"} missing in images/toolplace/tools/. Run: {again(where)}')
    return d


def again(slug):
    """The command that takes the pictures of a tool once more."""
    return f'node scripts/scan/cover.cjs --out images/toolplace/tools images/toolplace/tools/{slug}.glb'


def every_text(value, at=''):
    """(where, text) for every text in a JSON file."""
    if isinstance(value, str):
        yield at, value
    elif isinstance(value, (dict, list)):
        for key, inner in value.items() if isinstance(value, dict) else enumerate(value):
            yield from every_text(inner, f'{at}.{key}'.strip('.'))


def webp_size(data):
    """Width and height from a WebP header (VP8, VP8L or VP8X)."""
    if len(data) < 30 or data[:4] != b'RIFF' or data[8:12] != b'WEBP':
        raise ValueError('not WebP')
    kind = data[12:16]
    if kind == b'VP8X':
        return 1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little')
    if kind == b'VP8L':
        bits = int.from_bytes(data[21:25], 'little')
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    if kind == b'VP8 ':
        return int.from_bytes(data[26:28], 'little') & 0x3FFF, int.from_bytes(data[28:30], 'little') & 0x3FFF
    raise ValueError('not WebP')


def load(folder=FOLDER, pictures=PICTURES):
    """Every tool in the folder, in the order of the item numbers. (designs, problems): the build stops when problems is not empty.
    No folder, no tools of others: that is the state of the site until the first one is listed."""
    folder = Path(folder)
    found = [load_design(p, pictures) for p in sorted(folder.iterdir()) if p.is_dir() and not p.name.startswith(('.', '_'))] if folder.is_dir() else []
    gone, spent, numbers = {r['slug'] for r in removed(folder)}, {r['no'] for r in records(folder) if r.get('no')}, {}
    for d in found:
        if d['slug'] in gone:
            d['problems'].append(f'{d["slug"]}: this address is in removed.json. Delete the folder, or take the line out of removed.json.')
        if d.get('no') in numbers or d.get('no') in spent:
            d['problems'].append(f'{d["slug"]}: {d["no"]} was given to {numbers.get(d["no"], "a tool that was taken down")}. Give the newer one the next free number, {next_no(folder)}.')
        numbers.setdefault(d.get('no'), d['slug'])
    problems = [line for d in found for line in d['problems']]
    return sorted((d for d in found if not d['problems']), key=lambda d: d['no']), problems


# ---------------------------------------------------------------- what data.py takes from here
def size_mm(tool):
    """Whole millimetres. A tool on the sheet: along the long side, across, height. An electric tool: width, depth, length of the part without the tool module."""
    if 'bbox' not in tool:
        return None
    x, y, z = (round((b - a) * 1000) for a, b in zip(*tool['bbox']))
    return [x, z, y] if tool.get('level') == 0 else [x, y, z]


def reach_mm(tool):
    """From the place where Lumi holds the tool to the working part."""
    at = tool.get('site', {}).get('at')
    return round(math.dist(tool['grip'], at) * 1000) if tool.get('level') == 0 and 'grip' in tool and at else None


def card(d):
    """The card as the tool stores it, in English, from the lines in page.json: what a robot reads is what the page says."""
    name = d['name']['en']
    out = {'what': name if name[1:2].isupper() else name[:1].lower() + name[1:], 'does': d['does']['en']}
    out.update({k: ' '.join(d[k]['en']) for k in STEPS if d[k]}, **{k: d[k]['en'] for k in LINES if d[k]})
    return {k: v for k, v in out.items() if v}


def spec(d):
    """An electric tool in the shape of an entry of toolif/tools.js, with only the keys that are known. The height of the tool module is not
    published, so no place on the tool is given: centre of mass and working part stand in tool.json, with the frame they count in."""
    tool = d['tool']
    named = lambda rows: [{**row, 'label': {'en': row['name'].replace('_', ' ').capitalize(), 'zh': d['names'].get(row['name'], '')}} for row in rows]
    out = {'label': d['name'], 'level': d['level'], 'card': card(d), 'act': named(tool['act']), 'obs': named(tool['obs']), **{k: tool[k] for k in ('mass', 'bbox') if k in tool}}
    site = {**({'name': d['working']['en']} if d['working'] else {}), **{k: tool['site'][k] for k in ('kind', 'press') if k in tool.get('site', {})}}
    return {**out, **({'site': site} if site else {}), **({'hazards': d['hazards']} if d['hazards'] else {})}


def public_listing(d):
    """tool.json as the site serves it: built from the checked values, never the maker's bytes."""
    tool, slug, flat = d['tool'], d['slug'], d['level'] == 0
    licence = {'key': d['licence']['key'], **{k: d['licence'][k] for k in ('name', 'url') if d['licence'][k]}}
    return {'format': FORMAT, 'id': slug, 'no': d['no'], 'revision': d['revision'], 'changed': d['changed'], 'name': d['name'], 'does': d['does'], 'category': d['category'],
            **({'maker': d['by']['name']} if d['by']['name'] else {}), 'status': d['status'], **({'design': d['design']} if d['design'] else {}), 'licence': licence, 'page': f'{SITE}/toolplace/{slug}/',
            'mount': 'Xilume Lumi' if flat else 'Xilume Basalt', 'frame': SHEET if flat else PART, 'description': describe(tool, {} if flat else card(d)),
            **({'hazards': d['hazards']} if d['hazards'] else {}), **({'model': {'from': tool['model']['from']}} if tool.get('model', {}).get('from') else {}), 'shape': f'{SITE}/toolplace/{slug}/shape.ply'}
