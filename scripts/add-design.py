#!/usr/bin/env python3
"""List a tool by another maker on ToolPlace, from the mail of the form and the maker's 3D file.

    python scripts/add-design.py mail.txt tool.glb                       a tool without electricity, filmed on the sheet of A4
    python scripts/add-design.py mail.txt part.stl                       an electric tool. STL, OBJ, 3MF, PLY or GLB
    python scripts/add-design.py mail.txt part.stl --dry-run             makes everything in a temporary folder and changes nothing here
    python scripts/add-design.py --update cable-stripper part.stl        new files, figures or options for a tool that is listed
    python scripts/add-design.py --remove cable-stripper                 takes a tool down

mail.txt is the mail saved as text or .eml, or a tool.json. The files may stand in any order. Everything can also be said here, and wins over the mail:
    --name-en --name-zh --does-en --does-zh --category --level --mass 420g --hazards "sharp edge" --maker "Name" --maker-link --link https://... --licence sell
The model is made by scripts/scan/bring.cjs. After a look at the picture, what it guessed wrong is said here:
    --unit cm   --up z   --turn 204   --stand --hang --lie   --roll 90   --colour orange,black   --scale 2   --no-module

It writes scripts/toolplace/designs/<slug>/ and the four picture files in images/toolplace/tools/, all or nothing, and says what a person still has to
write: a language the maker did not write in is never filled in by the program. When a tool cannot be listed, it says every reason at once, and those that
only the maker can settle in Chinese and in English, for the reply. docs/TOOLPLACE_LISTING.md is the whole procedure.
Python's standard library; Node.js 24 for the model; Chrome, playwright-core and sharp for the pictures."""
from datetime import date
from pathlib import Path
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from toolplace import designs as D          # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
CATALOG = json.loads((ROOT / 'scripts/toolplace/catalog.json').read_text(encoding='utf-8'))
CATEGORIES = {c['key']: c for c in CATALOG['categories']}
USES = ', '.join(f'{key} {c["zh"]}' for key, c in CATEGORIES.items())
SAYS = {'by': 'CC BY 4.0', 'shown': 'ToolPlace only', 'sell': 'Permissive (CERN-OHL-P, MIT, Apache-2.0, CC BY)', 'share': 'Share-alike (CERN-OHL-S, CC BY-SA)', 'ask': 'Non-commercial (for example CC BY-NC)', 'own': 'As in repository'}
TEXTS, VIDEOS = ('', '.txt', '.json', '.eml', '.html', '.htm', '.md'), ('.mp4', '.mov', '.m4v', '.webm')
FILES = ('.webp', '-s.webp', '-turn.webp', '.glb')
UNITS = {'mm': 0.001, 'cm': 0.01, 'in': 0.0254, 'm': 1.0}
PICTURE = ('unit', 'scale', 'up', 'turn', 'roll', 'colour', 'how', 'module')          # what a person said about the picture. Kept in page.json for the next file
PAGE = 'https://xilume.co/toolplace/publish/scan/'
DOC, FILMED, PLACES = 'docs/TOOLPLACE_LISTING.md', '“只有视频，或者拍不出来”', 'The two places on the model are missing'
# what the scan page says about its own model, in short
WARNINGS = {'sheet-hidden': 'the sheet was not always fully in the picture', 'sheet-not-flat': 'the sheet did not lie flat, and sizes can be off by a few millimetres', 'part-circle': 'the film stops short of a full circle, and one side is less exact',
            'camera-high': 'the phone never came low, and flat or round tops are drawn too high',
            'pale-parts': 'parts are white, grey or shiny like the paper, and may be missing or too thick', 'off-sheet': 'the tool reaches over the edge of the sheet, and that part is less exact'}


def say(text=''):
    print(text)


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def node():
    found = os.environ.get('NODE') or shutil.which('node')
    if not found:
        raise D.Refuse('Node.js was not found, and without it no model can be made. Install Node.js 24, or set NODE to the path of node.')
    return found


# ---------------------------------------------------------------- what is given
def given(names):
    """{'mail', 'model', 'video'} from the files on the command line, in whatever order they stand."""
    files = {}
    for name in names:
        path = Path(name)
        if not path.is_file():
            raise D.Refuse(f'{name} is a folder. Give the file in it.' if path.is_dir() else f'{name} is not there.')
        if path.suffix.lower() == '.msg':
            raise D.Refuse(f'{path.name} can only be opened by Outlook. Save the mail there as text (.txt) or as .eml and give that.')
        kind = 'mail' if path.suffix.lower() in TEXTS else 'video' if path.suffix.lower() in VIDEOS else 'model'
        if kind in files:
            paper = next((f.name for f in (files[kind], path) if f.suffix.lower() in ('.pdf', '.doc', '.docx', '.rtf', '.odt')), '')
            raise D.Refuse(f'{paper} is no mail and no 3D file. Save the mail as .eml or as text (.txt).' if paper else f'{files[kind].name} and {path.name} are of one kind. Give one mail and one 3D file.')
        files[kind] = path
    return files


def typed(args):
    """The repository is public: what is typed here is looked at like the words of the maker."""
    for name in ('name_en', 'name_zh', 'does_en', 'does_zh', 'maker', 'hazards', 'licence_name'):
        for what, words in D.private(getattr(args, name)):
            raise D.Refuse(f'--{name.replace("_", "-")} holds {what}, {words}. The repository is public: leave it out.')
    for name in ('link', 'maker_link', 'licence_link'):
        if getattr(args, name) and not D.https(getattr(args, name)):
            raise D.Refuse(f'--{name.replace("_", "-")} is an address that begins with https:// and nothing else.')


def place(text, option):
    point = D.triple((text or '').split(','))
    if not point or max(map(abs, point)) > 1:
        raise D.Refuse(f'{option} is a place in metres, as it stands in the 3D file: {option} 0.012,0.02,-0.004')
    return point


def told(data, args, old, names):
    """The maker's data with what the command line says put on top. A control is one of several: those of the listed tool stay beside it. names: the English for one
    that the maker named in Chinese, so that both names mean the same control."""
    if not isinstance(data, dict):
        return data
    des = {**(data['description'] if isinstance(data.get('description'), dict) else {})}
    if args.measure:
        des.pop('bounds_m', None)
    if args.mass:
        des['mass_kg'], _ = D.kilograms(args.mass)
        if not des['mass_kg']:
            raise D.Refuse(f'--mass {args.mass} is no mass. Write kilograms or grams: --mass 0.42 or --mass 420g')
    if args.level is not None:
        des['level'] = args.level
    more = {'description': des, **({'mount': 'Xilume Basalt' if args.level else 'Xilume Lumi'} if args.level is not None else {})}
    for key, value in (('category', args.category), ('maker', args.maker), ('licence', SAYS.get(args.licence)), ('design', args.link), ('build', {'maker': 'I can build it', 'workshop': 'Any workshop may build it', 'ask': 'Ask me each time'}.get(args.build))):
        if value:
            more[key] = value
    if args.hazards:
        more['hazards'] = D.hazards_of(args.hazards)
    there = des.get('controls') or (D.describe(old, {}).get('controls') if old else None)
    for text in args.control or ():
        said, there = D.control_of(text), [c for c in there if isinstance(c, dict)] if isinstance(there, list) else []
        if not said:
            raise D.Refuse(f'--control {text} is no control. Write --control "lamp on/off" or --control "speed 0 100 %"')
        same = [D.field_name(said['name']) in (D.field_name(name), D.robot_name(name, names)) for name in (D.clean(c.get('name'), 40) for c in there)]          # in the place where the maker has it
        there = des['controls'] = [{**said, 'name': c['name']} if mine else c for c, mine in zip(there, same)] + ([] if any(same) else [said])
    return {**data, **more}


def named(tool, args):
    for key, cap, texts in (('name', 60, {'en': args.name_en, 'zh': args.name_zh}), ('does', 140, {'en': args.does_en, 'zh': args.does_zh})):
        for lang, text in texts.items():
            if text:
                tool[key][lang] = D.clean(text, cap) if key == 'name' else D.sentence(D.clean(text, cap), lang == 'zh')


def missing(data, tool, files, old):
    """What a tool is not listed without: [D.Reason]."""
    held, need = tool.get('level') == 0, []
    made = held and tool.get('model', {}).get('from') != 'file'          # 'file': the video gave no model, and the page asked for a 3D file of their own
    ask = lambda text, zh='', en='': need.append(D.Reason(text, zh, en))
    if 'level' not in tool:
        ask('No level is given: --level 1 when it senses, 2 when it is powered, 0 for a tool without electricity.', '这把工具只做检测，还是由底座供电来动作（例如电机、加热）？', 'Does the tool only sense, or does the base power it, for example a motor or a heater?')
    if not any(tool['name'].values()):
        ask('No name is given: --name-en "Cable stripper".', '没有写工具的名称', 'The name of the tool is missing.')
    if not tool.get('category'):
        ask(f'No use is chosen. We choose it: --category and one of {USES}.')
    if not D.licence_key(tool['licence_said']):
        ask('No licence is chosen. Ask the maker, then say it here. ' + ' '.join(f'--licence {key}: {D.LICENCES[key][1]}' for key in (('by', 'shown') if held else ('sell', 'share', 'ask', 'own', 'shown'))),
            '还没有选许可。请选一个：任何人都可以使用这个模型，注明来源（CC BY 4.0）；或者模型只在 ToolPlace 上展示' if held else '还没有选许可。别人可以制作和销售这把工具吗？改动要不要公开？仓库里已经有许可的，请告诉我们它的名称',
            'No licence is chosen yet. Please choose one: anyone may use the model if they name the source (CC BY 4.0), or the model is shown on ToolPlace only.' if held else 'No licence is chosen yet. May others build and sell this tool, and must they share their changes? If the repository already has a licence, please tell us its name.')
    if held and 'mass' not in tool and D.number(data['description'].get('mass_kg')) is None:          # an odd mass has its own reason
        heard = D.clean(data.get('heard'), 60)
        ask(f'The maker writes "{heard}" for the mass, and that is not one number. Ask, then --mass 85g.' if heard else 'No mass is given. Ask, then --mass 85g.',
            (f'质量写的是“{heard}”，读不出一个数' if heard else '没有写质量') + '。请用厨房秤称一下，告诉我们是多少克', (f'The mass is given as "{heard}", which is not one number.' if heard else 'The mass is missing.') + ' Please weigh the tool on kitchen scales and tell us the grams.')
    link = D.clean(data.get('design'), 200)
    if not held and not tool['design'] and (link or D.licence_key(tool['licence_said']) == 'own'):          # none at all is a way the form offers: the files come by email
        safe = link and D.https('https' + link[4:] if link.lower().startswith('http://') else 'https://' + link)
        ask(f'The link {link} does not begin with https. Open {safe} yourself: when it opens, --link {safe}' if safe else f'The link "{link}" is no plain https address: --link https://...' if link else 'The licence is said to stand in the repository of the maker, and there is no link to it: --link https://...',
            (f'链接 {link} 不是 https 开头的' if safe else f'链接“{link}”不完整' if link else '许可选的是“沿用仓库里已有的许可”，但没有仓库的链接') + '。请给一个 https 开头、不用登录就能打开的链接',
            (f'The link {link} does not begin with https.' if safe else f'The link "{link}" is not complete.' if link else 'You chose the licence that is already in your repository, and there is no link to the repository.') + ' Please send one that begins with https:// and opens without an account.')
    if not old and not files.keys() & {'model', 'video'}:
        ask('No 3D file: add ' + ('the .glb the maker saved to the command, or their video, --video clip.mp4.' if made else 'the STL, OBJ, 3MF, PLY or GLB file of the maker to the command.'),
            '还没有收到模型。请回这封邮件，附上你保存的模型文件（.glb），或者视频的链接' if made else '还没有收到 3D 文件。请回这封邮件，附上 STL、OBJ、3MF、PLY 或 GLB 文件',
            'We do not have the model yet. Please reply to this email with the model file you saved (.glb), or with a link to the video.' if made else 'We do not have the 3D file yet. Please reply to this email with the STL, OBJ, 3MF, PLY or GLB file.')
    if held and not (tool.get('grip') and tool.get('site', {}).get('at')):
        ask(f'{PLACES}, where Lumi holds the tool and where it works. ' + (f'Open the video on {PAGE}, click them and paste the copied answers behind the mail, or ' if made else 'Give ') + '--grip x,y,z --work x,y,z.')
    return need


def dangers(tool, notes):
    """[D.Reason] when the words of an electric tool speak of a blade, of heat or of light and no hazard is named. On the page for a tool without electricity the answer is optional and most of them are harmless, so there it is a note."""
    words, hazards = D.unsaid(tool)
    said, those = ', '.join(f'"{word}"' for word in words), ', '.join(hazards).lower()
    if words and tool.get('level') == 0:
        notes.append(f'The maker left the hazards open, and the words say {said}. Look at the model and ask the maker, then --hazards "{those}" or --hazards none')
    return [D.Reason(f'No hazard is named, and the words say {said}. Ask the maker, then --hazards "{those}" or --hazards none.',
                     f'没有写明危险。从说明看，可能有{"、".join(D.HAZARDS[h] for h in hazards)}。请告诉我们有哪些（{"、".join(D.HAZARDS.values())}），没有也请写明',
                     f'No hazard is named, and the description suggests {those}. Please tell us which of these it has ({", ".join(D.HAZARDS).lower()}), or that it has none.')] if words and tool.get('level') else []


# ---------------------------------------------------------------- the model and its pictures
def scan(video, work, notes):
    """The model of a tool without electricity, from the video of the maker, as the page would make it (scripts/scan/run.cjs, in Chrome)."""
    run = subprocess.run([node(), str(ROOT / 'scripts/scan/run.cjs'), str(video), '--out', str(work), '--name', 'scan', '--json'], capture_output=True, text=True, encoding='utf-8', errors='replace')
    try:
        said = json.loads((run.stdout or '').strip().splitlines()[-1])
    except (IndexError, ValueError):
        raise D.Refuse(f'{video.name} could not be read here ({last_line(run)[:160]}). Open it on {PAGE} instead, save the model and give the .glb.') from None
    if not said.get('ok') or not (work / 'scan.glb').is_file():
        raise D.Refuse(f'No model could be made from {video.name}. {D.clean(said.get("text"), 300)}')
    notes += ['The scan says: ' + D.clean(w.get('text'), 300) for w in (said.get('report') or {}).get('warnings') or [] if isinstance(w, dict)]
    return work / 'scan.glb'


def last_line(run):
    lines = ((run.stderr or '').strip() or (run.stdout or '').strip() or 'no message').splitlines()
    return lines[-1].strip()


def beside(tool):
    """Two covers of our own to hold the new one against: of the same use where there are some, and always of the same kind."""
    there = [t for t in CATALOG['tools'] if (ROOT / f'images/toolplace/tools/{t["slug"]}.webp').is_file()]
    return sorted(there, key=lambda t: ((t['level'] == 0) != (tool['level'] == 0), t['category'] != tool.get('category')))[:2]


def make(model, tool, slug, picture, args, work, look=(), check=False):
    """Runs bring.cjs into the folder work. Returns its report, with the lines it printed. look: two tools of ours for look.jpg. check: only opens and measures the file."""
    level, sent, options = tool.get('level', 2), tool.get('model', {}), ['--check'] if check else []
    for key in ('unit', 'side', 'quarter'):          # what the maker chose on the page, unless somebody says better here
        if key in sent and key not in picture and not (key != 'unit' and 'up' in picture):
            options += [f'--{key}', str(sent[key])]
    for key, value in picture.items():
        options += [f'--{value}'] if key == 'how' else ['--no-module'] if key == 'module' else [f'--{key}={value}']
    for key, at in (('grip', tool.get('grip') if level == 0 else None), ('work', tool.get('site', {}).get('at'))):
        options += [f'--{key}=' + ','.join(map(str, at))] if at else []
    if args.samples:
        options += ['--samples', str(args.samples)]
    for side, ours in zip(('--left', '--right'), look):
        options += [side, str(ROOT / f'images/toolplace/tools/{ours["slug"]}.webp')]
    run = subprocess.run([node(), str(ROOT / 'scripts/scan/bring.cjs'), str(model), '--slug', slug, '--out', str(work), '--level', str(level), '--report', str(work / 'report.json'), '--ply', str(work / 'shape.ply'),
                          *options, *(['--no-pictures'] if args.no_pictures else [])], capture_output=True, text=True, encoding='utf-8', errors='replace')
    said = read_json(work / 'report.json') if (work / 'report.json').is_file() else {}
    if run.returncode or not said:
        raise D.Refuse(D.Reason(last_line(run), **(said.get('maker') or {})))
    return {**said, 'printed': run.stdout.rstrip().splitlines()}


def compared(sent_box, made):
    """The reason when the 3D file has another size than the form says, else ''. When only the unit is wrong, that is ours to put right."""
    if not sent_box:
        return ''
    said, found = ([b - a for a, b in zip(*box)] for box in (sent_box, made['bounds_m']))
    wrong = D.differ(said, found)
    unit = wrong and next((u for u, size in UNITS.items() if u != made['unit'] and not D.differ(said, [v * size / UNITS[made['unit']] for v in found])), '')
    return D.Reason(f'{wrong.text.split(". ")[0]}. It is the same tool in another unit: --unit {unit}') if unit else wrong and wrong._replace(text=wrong.text + ' If the file is right, add --measure.')


def first_look(against, model, tool, picture, sent_box, args):
    """The reasons with what a quick look at the 3D file adds to them, so that the maker hears everything at once. Places on a tool without electricity are
    looked at here, in the numbers of the file: later the model is turned for its picture."""
    with tempfile.TemporaryDirectory(prefix='toolplace-') as work:
        try:
            made = make(model, tool, 'tool', picture, args, Path(work), check=True)
        except D.Refuse as why:
            return against + why.reasons
    low, high = (','.join(f'{v:g}' for v in p) for p in made['bounds_m'])          # places are typed in these numbers
    against = [r._replace(text=f'{r.text} In metres {model.name} reaches from {low} to {high}.') if r.text.startswith(PLACES) else r for r in against]
    for option, typed, name, where in (('--grip', args.grip, 'grip', tool.get('grip')), ('--work', args.work, 'working part', tool.get('site', {}).get('at'))) if tool.get('level') == 0 else ():          # a robot goes there
        if where and not D.inside(where, made['bounds_m'], 0.005):
            said = f'{option} {typed}' if typed else f'The {name} of the form ({",".join(f"{v:g}" for v in where)})'
            against = against + [D.Reason(f'{said} lies outside the model. In metres {model.name} reaches from {low} to {high}. Give the place there: {option} x,y,z')]
    wrong = compared(sent_box, made)
    return against + [wrong] if wrong else against


def settle(tool, made, sent_box, mailed, args, notes):
    """Size and places from the model that is shown, after a look whether it is the tool of the form."""
    (low, high), wrong = made['bounds_m'], compared(sent_box, made)
    if wrong:
        raise D.Refuse(wrong)
    if not sent_box and not made['sure'] and not args.measure:
        if not args.dry_run:
            guess = next((note for note in made['notes'] if 'does not say its unit' in note), 'the file does not say its unit')
            raise D.Refuse(D.Reason(f'The size is a guess: {guess}. Ask the maker how long the tool is, and add --unit also when the guess is right.', '3D 文件里没有写单位。请告诉我们单位，或者工具有多长', 'The 3D file does not state its unit. Please tell us the unit, or how long the tool is.'))
        notes.append('The unit is a guess, so the size can be wrong by far. Ask the maker how long the tool is. It is listed only with --unit, also when the guess is right.')
    elif not sent_box and mailed:
        notes.append('The form gave no size. It was measured on the 3D file: does it look right?')
    tool['bbox'], wrong = [low, high], D.odd_box(low, high, tool['level'] == 0)
    if wrong:
        raise D.Refuse(wrong)
    if tool['level'] == 0:
        tool['grip'], tool['site'] = made['grip_m'], {**tool.get('site', {}), 'at': made['work_m']}
    elif tool.get('site', {}).get('at') and not made['work_m']:          # counted from another point, for example from the end of a cable behind the mount face
        at = tool['site'].pop('at')
        said, reach = ','.join(f'{v:g}' for v in at), f'from {low[2]:g} to {high[2]:g} m away from the mount face'
        if args.work:
            raise D.Refuse(f'--work {said} lies outside the model, which reaches {reach}. Count in metres from the middle of the mount face, z away from the arm.')
        notes[:] = [note for note in notes if not note.startswith('The working part lies outside')]
        if at[:2] == [0, 0] and abs(at[2] - (high[2] - low[2])) < 0.002:          # the form means the far end, and counts the whole length to it
            tool['site']['at'] = [0, 0, high[2]]
        else:
            notes.append(f'The working part of the form ({said}) lies outside the model, which reaches {reach}, so its place was left out. If you know it, add it, for example --work 0,0,{high[2]:g}')
    tool['model'] = {**tool.get('model', {}), 'from': 'scan' if tool['level'] == 0 and made['scan'] else 'file'}


def grown(tool, old, stayed, notes):
    """Another 3D file of an electric tool, and nobody has said the two places again. A working part at the far end of the model before is at the far
    end of this one; every other place is said out loud, because a robot takes it for true."""
    before, now, at = old['bbox'][1][2], tool['bbox'][1][2], tool.get('site', {}).get('at')
    if 'site' in stayed and at:
        if abs(at[2] - before) > 0.001:
            notes.append(f'The working part ({",".join(f"{v:g}" for v in at)}) is still the one of the file before. Ask the maker whether it is right for this file; if not, add --work x,y,z')
        elif abs(now - before) > 0.0005:
            tool['site']['at'] = [at[0], at[1], now]
            notes.append(f'The working part was the far end of the model before, so it moved with it, from {before:g} to {now:g} m. If that is wrong: --work x,y,z')
    if 'com' in stayed and tool.get('com'):
        notes.append(f'The balance point ({tool["com"][2]:g} m from the mount face) is still the one of the file before. Ask the maker to measure it again.')


# ---------------------------------------------------------------- page.json
def options_of(args):
    how = next((k for k in ('stand', 'hang', 'lie') if getattr(args, k)), None)
    said = {'unit': args.unit, 'scale': args.scale, 'up': args.up, 'turn': args.turn, 'roll': args.roll, 'colour': args.colour, 'how': how, 'module': False if args.no_module else None}
    return {k: said[k] for k in PICTURE if said[k] is not None}


def on_top(page, args):
    """The options that stand in page.json and not in the maker's data."""
    if args.maker_link:
        page['by']['url'] = args.maker_link
    if args.licence_name:
        page['licence']['name'] = D.clean(args.licence_name, 60)
    if args.licence_link:
        page['licence']['url'] = args.licence_link
    if args.status:
        page['status'] = args.status
    if args.hazards and not D.hazards_of(args.hazards):          # --hazards none
        page.pop('hazards', None)


def merged(page, was, now, notes):
    """page.json with the maker's new words, where nobody at Xilume has written better ones in the meantime."""
    for key in ('category', 'design', 'build', 'licence'):
        if key in now and now[key] != was.get(key):
            page[key] = now[key]
    if now['by']['name'] != was['by']['name']:
        page['by'] = {**page['by'], 'name': now['by']['name']}
    if now.get('names'):          # a control or a reading that is new
        page['names'] = {**now['names'], **{name: word for name, word in page.get('names', {}).items() if word}}
    for key in ('name', 'does', 'working', 'grip', 'hazards', *D.STEPS, *D.LINES):
        for lang, other in (('en', 'zh'), ('zh', 'en')):
            new, before, here = (p.get(key, {}).get(lang) for p in (now, was, page))
            if not new or new == before or new == here:
                continue
            if here and here != before:
                notes.append(f'The maker now writes for {key}.{lang}: "{new if isinstance(new, str) else " ".join(new)}". page.json keeps yours.')
                continue
            page.setdefault(key, {'en': [], 'zh': []} if key in D.STEPS else {'en': '', 'zh': ''})[lang] = new
            if here and page[key][other]:
                notes.append(f'{key}.{lang} is new. Read {key}.{other} again.')
    return page


# ---------------------------------------------------------------- the commands
class Places:
    """Where everything lies. --root names another copy of these three folders (the tests use it)."""
    def __init__(self, root):
        self.root = Path(root).resolve() if root else ROOT
        self.designs, self.images, self.share, self.pages = (self.root / p for p in ('scripts/toolplace/designs', 'images/toolplace/tools', 'images/toolplace/share', 'toolplace'))

    def show(self, path):
        return path.relative_to(self.root).as_posix() if path.is_relative_to(self.root) else str(path)


def add(args, at):
    files = given(args.files + ([args.video] if args.video else []))
    typed(args)
    today, notes, against, old, picture = args.date or date.today().isoformat(), [], [], None, options_of(args)

    # what is said about the tool
    data, how = D.find_listing(D.mail_text(files['mail'].read_bytes(), files['mail'].name), CATALOG['categories']) if 'mail' in files else ({'format': D.FORMAT}, 'options')
    if args.update:
        slug = args.update if isinstance(args.update, str) else args.slug
        if not slug or not (at.designs / slug / 'page.json').is_file():
            raise D.Refuse(f'{slug} is not listed, so there is nothing to update.' if slug else 'Say which tool: --update cable-stripper')
        page = read_json(at.designs / slug / 'page.json')
        old, _ = D.listing(read_json(at.designs / slug / 'tool.json'))
    elif not files:
        raise D.Refuse('Give the mail of the form, saved as text, and the 3D file: python scripts/add-design.py mail.txt part.stl')
    elif isinstance(data, dict) and data.get('goal') and not args.list:
        raise D.Refuse('The maker ticked "Do not list it. I only want the ToolIF description." So there is no page and nothing to ask. Send them the description. When they want a page after all: --list')
    data = told(data, args, old, page['names'] if old and isinstance(page.get('names'), dict) else {})
    tool, more = D.listing(data, against)
    notes += more
    sent_box = tool.get('bbox')
    if args.grip:
        tool['grip'] = place(args.grip, '--grip')
    if args.work:
        tool['site'] = {**tool.get('site', {}), 'at': place(args.work, '--work')}
    named(tool, args)
    stayed = ()
    if old:          # what is not said again stays as it was. Places and size belong to the model they were taken on
        fresh = files.keys() & {'model', 'video'}
        stayed = [key for key, said in (('site', tool.get('site', {}).get('at')), ('com', tool.get('com'))) if not said]
        kept = {k: v for k, v in old.items() if not (fresh and k in ('bbox', 'grip', 'model')) and not (args.hazards and k == 'hazards')}
        if fresh and old.get('level') == 0:
            kept.pop('site', None)
        tool = {**kept, **{k: v for k, v in tool.items() if v not in (None, '', [], {})}, **{k: {**old[k], **tool[k]} for k in ('name', 'does', 'card')}}
    planned = next((t for t in CATALOG['tools'] if t['slug'] == tool.get('brief')), None)
    if planned and not tool.get('category'):
        tool['category'] = planned['category']
    if planned and not old:
        notes.append(f'The maker answers the planned tool {planned["no"]} "{planned["name"]["en"]}". docs/TOOLPLACE_LISTING.md says what happens to its page.')
    if 'level' not in tool and (tool['act'] or tool['obs']):
        tool['level'] = 2 if tool['act'] else 1
        notes.append(f'The form does not say the level. It was taken as {tool["level"]}, because the maker names ' + ('controls.' if tool['act'] else 'readings and no controls.'))
    if tool.get('model', {}).get('warnings'):
        notes.append(f'The scan of the maker has a warning: {"; ".join(WARNINGS.get(w, w) for w in tool["model"]["warnings"])}. Hold the model against the video or a photo of the tool. When something is missing: {DOC}, {FILMED}.')
    if data.get('heard') and 'mass' in tool and not args.mass:
        notes.append(f'The maker writes "{D.clean(data["heard"], 60)}" for the mass. It is read as {tool["mass"]:g} kg: ask whether that is right.')
    if how == 'answers':
        notes.append('This mail holds the answers and not the line “Data for the product page” (tool_json), so size and places are not in it.')

    # what speaks against it, all at once, and its address
    need = missing(data, tool, files, old)
    if not old:
        ours = {(key, lang) for key in ('name', 'does') for lang in ('en', 'zh') if getattr(args, f'{key}_{lang}')}
        words = D.objections(tool, ours)
        notes += [f'{r.text[:r.text.index(". ")]}. You typed it, so it stays.' for r in D.objections(tool) if r not in words]
        slug = args.slug or D.slug_of(tool['name'].get('en', ''))
        if args.slug or not any(r.text.startswith('The name') for r in words):          # another name is another address
            bad = D.taken(slug, at.designs) if slug else 'The name has no Latin letters, and the address needs them. Give the English name, --name-en "Spatula", or the address, --slug spatula.' if any(tool['name'].values()) else ''
            need += [D.Reason(bad)] if bad else []
        need = words + need + dangers(tool, notes)
    against = need + against
    if 'model' in files and (against or tool.get('level') == 0):
        against = first_look(against, files['model'], tool, {**(page.get('picture', {}) if old else {}), **picture}, sent_box, args)
    if against:
        raise D.Refuse(*against)
    if not old:
        page = D.new_page(tool, slug, D.next_no(at.designs), today)
    fresh = files.keys() & {'model', 'video'}
    if old and not fresh and (picture or args.grip or args.work):
        raise D.Refuse('This changes the model or its pictures, and for that the 3D file is needed once more: add it to the command.')

    # everything is made beside the repository and copied when it is complete
    work = Path(tempfile.mkdtemp(prefix='toolplace-'))
    try:
        folder, tools, made = work / 'designs' / slug, work / 'tools', None
        folder.mkdir(parents=True)
        tools.mkdir()
        if old:
            shutil.copytree(at.designs / slug, folder, dirs_exist_ok=True)
            for name in () if fresh else FILES:
                if (at.images / (slug + name)).is_file():
                    shutil.copyfile(at.images / (slug + name), tools / (slug + name))
        if fresh:
            picture = {**page.get('picture', {}), **picture}
            model = files['model'] if 'model' in files else scan(files['video'], work, notes)
            against = [] if 'model' in files else first_look([], model, tool, picture, sent_box, args)
            if against:
                raise D.Refuse(*against)
            look = beside(tool) if args.dry_run and not args.no_pictures else []
            made = make(model, tool, slug, picture, args, tools, look)
            settle(tool, made, sent_box, 'mail' in files, args, notes)
            if old and tool['level'] and old.get('bbox'):
                grown(tool, old, stayed, notes)
            shutil.move(tools / 'shape.ply', folder / 'shape.ply')
            (tools / 'report.json').unlink()
        if old:
            page = merged(page, D.new_page(old, slug, page['no'], today), D.new_page(tool, slug, page['no'], today), notes)
        on_top(page, args)
        if picture:
            page['picture'] = picture
        write_json(folder / 'tool.json', D.stored(tool))
        write_json(folder / 'page.json', page)
        d = D.load_design(folder, tools)
        if (at.pages / slug / 'tool.json').is_file() and 'no' in d:          # it is on the site: a robot has to see that something changed
            public = read_json(at.pages / slug / 'tool.json')
            same = lambda data: {k: v for k, v in data.items() if k not in ('revision', 'changed')}
            changed = same(json.loads(json.dumps(D.public_listing(d)))) != same(public) or (at.pages / slug / 'shape.ply').read_bytes() != (folder / 'shape.ply').read_bytes()
            page.update(revision=public['revision'] + changed, changed=today if changed else public['changed'])
            write_json(folder / 'page.json', page)
            d = D.load_design(folder, tools)
        for where, word, text in D.claims([(f'{key}.{lang}', text) for key in D.STEPS + D.LINES + ('hazards',) if d.get(key) for lang in ('en', 'zh') for text in ([d[key][lang]] if isinstance(d[key][lang], str) else d[key][lang])]):
            notes.append(f'{where} says "{word}": "{text[:90]}". Xilume has not tried this. Write it differently if it promises something.')
        if not args.dry_run:
            shutil.copytree(folder, at.designs / slug, dirs_exist_ok=True)
            at.images.mkdir(parents=True, exist_ok=True)
            for there in [at.images / (slug + name) for name in FILES] + [at.share / (slug + name) for name in ('.jpg', '-zh.jpg')] if fresh else ():
                if (tools / there.name).is_file():
                    shutil.copyfile(tools / there.name, there)
                else:          # a picture of the model before never stays beside the new one
                    there.unlink(missing_ok=True)
        report(args, at, d, page, made, notes, work if args.dry_run else None, bool(old), look if made else [])
    except BaseException:
        shutil.rmtree(work, ignore_errors=True)
        raise
    if not args.dry_run:
        shutil.rmtree(work, ignore_errors=True)


def report(args, at, d, page, made, notes, trial, updated, look):
    """What was made, what to read, what to write, what to do next."""
    tool, slug, size = d['tool'], page['slug'], D.size_mm(d['tool'])
    say(f'{"Trial, nothing in the repository was changed" if trial else "Updated" if updated else "Listed"}: {page["no"]}, /toolplace/{slug}/' + (f', revision {page["revision"]} of {page["changed"]}' if updated else ''))
    say()
    for name, value in (('name', ' / '.join(v for v in d['name'].values() if v)), ('does', ' / '.join(v for v in d['does'].values() if v)), ('use', CATEGORIES.get(page['category'], {}).get('en')), ('level', f'{d["level"]}, {page["status"]}'), ('by', page['by']['name'] or 'not named'),
                        ('licence', f'{page["licence"]["key"]}: {D.LICENCES[page["licence"]["key"]][1]}' if page['licence']['key'] in D.LICENCES else ''), ('link', page.get('design')), ('mass', f'{tool["mass"]:g} kg' if 'mass' in tool else 'not given, so the page leaves it out'),
                        ('size', f'{size[0]} x {size[1]} x {size[2]} mm' + ('' if d['level'] == 0 else ', without the tool module') if size else ''), ('places', f'{D.reach_mm(tool)} mm from the grip to the working part' if D.reach_mm(tool) else ''),
                        ('card', f'{sum(len(v.encode()) for v in D.card(d).values())} of {D.CARD_BYTES} bytes' if d['level'] else ''), ('controls', ', '.join(a['name'] for a in tool['act'])), ('readings', ', '.join(o['name'] for o in tool['obs'])),
                        ('current', f'{tool["amp"]:g} A' if 'amp' in tool else ''), ('hazards', (d['hazards'] or {}).get('en') or (d['hazards'] or {}).get('zh') or ('none' if 'hazards' in tool else 'none named'))):
        if value:
            say(f'  {name:<10}{value}')
    if made:
        say()
        say('The model')
        for line in made['printed']:
            say('  ' + line)
    if notes:
        say()
        say('Read this')
        for note in notes:
            say(f'  - {note}')
    say()
    open_ = [line.removeprefix(slug + ': ').replace(' in page.json:', ':') for line in d['problems'] if not (trial and 'missing in images/' in line)]          # a trial without pictures misses none
    if open_:
        say(f'Still to do{", once it is listed," if trial else ""} in {at.show(at.designs / slug / "page.json")}. The site is not built before:')
        for line in open_:
            say('  - ' + line)
    else:
        say('Nothing is missing in page.json.')
    for field, what in D.advice(page, tool) if not updated else ():
        say(f'  Good to have: {field}, {what}.')
    say()
    say('Next')
    if made and made.get('pictures'):
        say('  - ' + (f'Open {trial / "tools/look.jpg"}: the new tool stands between {look[0]["slug"]} and {look[1]["slug"]}. Nobody should see which one is not ours.' if made.get('look') else f'Look at {at.show((trial / "tools" if trial else at.images) / (slug + ".webp"))} once more.')
            + (f' Holes, ragged edges or a missing part: {DOC}, {FILMED}.' if made['scan'] else ' Wrong way up, wrong side, size or colour: the same command with --up, --turn, --unit or --colour' + ('.' if trial or updated else f' and --update {slug}.')))
    say('  - ' + (f'Leave out --dry-run to list it. The folder {trial} can be deleted.' if trial else f'{DOC}, step 4: share picture, data sheet, pages, tests, and the page goes to the maker before it goes live.'))


def remove(args, at):
    """Takes a tool down: folder, model and pictures go. removed.json keeps one line, so that its number is never given again and its address can say so."""
    slug, folder = args.remove, at.designs / args.remove
    if not re.fullmatch(r'[a-z0-9-]{3,40}', slug) or not (folder / 'page.json').is_file():
        raise D.Refuse(f'{D.clean(slug, 60)} is not listed, so there is nothing to take down.')
    page, today = read_json(folder / 'page.json'), args.date or date.today().isoformat()
    name, known = page.get('name') or {}, (at.pages / slug / 'tool.json').is_file()          # known: it is on the site, or was built for it
    record = {**({'slug': slug, 'name': {'en': D.clean(name.get('en') or name.get('zh'), 60), 'zh': D.clean(name.get('zh') or name.get('en'), 60)}} if known else {}), 'no': page.get('no'), 'date': today}
    files = [f for f in [at.images / (slug + name) for name in FILES] + [at.share / (slug + name) for name in ('.jpg', '-zh.jpg')] if f.is_file()]
    if not args.dry_run:
        shutil.rmtree(folder)
        for file in files:
            file.unlink()
        write_json(at.designs / 'removed.json', [r for r in D.records(at.designs) if not known or r.get('slug') != slug] + [record])
    say(('Trial, nothing was deleted. Would be taken down' if args.dry_run else 'Taken down') + f': {page.get("no")}, /toolplace/{slug}/')
    say(f'  deleted: {at.show(folder)}/' + ''.join(f', {file.name}' for file in files))
    say(f'  kept: the {"name, the number" if known else "number"} and the day, in {at.show(at.designs / "removed.json")}')
    say()
    if known:
        say(f'Next: docs/TOOLPLACE_LISTING.md, step 4: build the pages, run the tests, publish. /toolplace/{slug}/ then says that the tool was taken down on {today}.')
    else:
        say(f'Its page was never built, so /toolplace/{slug}/ is free again.')


def main():
    for stream in (sys.stdout, sys.stderr):          # a Chinese Windows console is not UTF-8
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')
    argv, k = sys.argv[1:], 0
    while k < len(argv) - 1:          # a value may begin with a minus: --up -z
        if argv[k] in ('--up', '--turn', '--roll', '--grip', '--work'):
            argv[k:k + 2] = [f'{argv[k]}={argv[k + 1]}']
        k += 1
    p = argparse.ArgumentParser(description='List a tool by another maker on ToolPlace.', epilog='The whole procedure: docs/TOOLPLACE_LISTING.md')
    p.add_argument('files', nargs='*', metavar='FILE', help='the mail of the form as text or .eml (or a tool.json), and the 3D file: STL, OBJ, 3MF, PLY or GLB')
    p.add_argument('--update', nargs='?', const=True, metavar='SLUG', help='change a tool that is listed: new files, new figures, new options. Texts written by hand stay')
    p.add_argument('--remove', metavar='SLUG', help='take a tool down')
    p.add_argument('--dry-run', action='store_true', help='make everything in a temporary folder and change nothing in the repository')
    p.add_argument('--slug', help='the address, /toolplace/<slug>/. Left out: made from the English name')
    said = p.add_argument_group('what the mail does not say, or says wrongly')
    for name in ('--name-en', '--name-zh', '--does-en', '--does-zh'):
        said.add_argument(name, metavar='TEXT')
    said.add_argument('--category', choices=list(CATEGORIES), help=f'the use: {USES}')
    said.add_argument('--level', type=int, choices=(0, 1, 2), help='0 without electricity, 1 it senses, 2 it is powered')
    said.add_argument('--status', choices=D.STATUS, help='available when left out')
    said.add_argument('--mass', help='0.42 (kilograms) or 420g')
    said.add_argument('--hazards', metavar='TEXT', help=f'"sharp edge, moving blade", or none. Known in both languages: {", ".join(D.HAZARDS)}')
    said.add_argument('--control', action='append', metavar='TEXT', help='what a robot can set: "lamp on/off" or "speed 0 100 %%". Once for each')
    said.add_argument('--maker', help='the name the maker is shown under')
    said.add_argument('--maker-link', metavar='URL', help='their own page')
    said.add_argument('--link', metavar='URL', help='where the design files are')
    said.add_argument('--licence', choices=list(D.LICENCES), help='by, shown: a scanned model. sell, share, ask, own: a design')
    said.add_argument('--licence-name', metavar='NAME', help='for example CERN-OHL-P-2.0')
    said.add_argument('--licence-link', metavar='URL', help='the text of the licence')
    said.add_argument('--build', choices=list(D.BUILDS), help='who builds one when it is ordered')
    said.add_argument('--list', action='store_true', help='the maker wants a page after all, although the form says only the description')
    said.add_argument('--grip', metavar='X,Y,Z', help='level 0: where Lumi holds the tool, metres, as it lies in the file')
    said.add_argument('--work', metavar='X,Y,Z', help='where it works, metres. Level 0: as it lies in the file. Level 1 and 2: from the middle of the mount face, z away from the arm')
    said.add_argument('--measure', action='store_true', help='take the size from the 3D file although the form says another one')
    look = p.add_argument_group('the model and its pictures (scripts/scan/bring.cjs)')
    look.add_argument('--video', metavar='FILE', help='level 0: the video of the maker, when there is no .glb')
    look.add_argument('--unit', choices=('mm', 'cm', 'm', 'in'), help='the unit of the numbers in the file')
    look.add_argument('--scale', type=float, help='all of it so many times larger')
    look.add_argument('--up', help='the way of the file that points up: x, y, z, -x, -y, -z')
    for name, text in (('--stand', 'on its mount'), ('--hang', 'on its working end'), ('--lie', 'lying')):
        look.add_argument(name, action='store_true', help=text)
    look.add_argument('--turn', type=float, help='degrees round, seen by the camera')
    look.add_argument('--roll', type=float, help='degrees round its long axis, for a lying tool')
    look.add_argument('--colour', help='orange,black for the largest and the second body, or 3=steel')
    look.add_argument('--no-module', action='store_true', help='the file already has the tool module')
    look.add_argument('--samples', type=int, help='128 for a quick picture, for a first look')
    look.add_argument('--no-pictures', action='store_true', help='only the .glb, on a computer without Chrome')
    p.add_argument('--date', help='the day as 2027-01-15, today when left out')
    p.add_argument('--root', help=argparse.SUPPRESS)
    args = p.parse_args(argv)
    if isinstance(args.update, str) and (Path(args.update).suffix or Path(args.update).is_file()):          # --update stood before a file
        args.files, args.update = [args.update, *args.files], True
    try:
        (remove if args.remove else add)(args, Places(args.root))
    except D.Refuse as why:
        refused(why.reasons, 'taken down' if args.remove else 'updated' if args.update else 'listed')
        return 1
    return 0


def refused(reasons, what):
    """Every reason, and what only the maker can settle once more in both languages, ready for the reply."""
    if len(reasons) == 1:
        say(f'Not {what}. {reasons[0].text}')
    else:
        say(f'Not {what}, for {len(reasons)} reasons:')
        for k, reason in enumerate(reasons, 1):
            say(f'  {k}. {reason.text}')
    ask = [reason for reason in reasons if reason.zh]
    if ask:
        say()
        say(f'For the reply “这把工具暂时不能上架 / We cannot list this yet” in {DOC}:')
        for lines in ([reason.zh for reason in ask], [reason.en for reason in ask]):
            say()
            for line in lines:
                say(f'- {line}')
        say()
    say('Nothing was written.')


if __name__ == '__main__':
    sys.exit(main())
