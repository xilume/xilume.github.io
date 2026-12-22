#!/usr/bin/env python3
"""List a maker's design on ToolPlace: check the files of the email and put them in scripts/toolplace/designs/<slug>/.

    python scripts/add-design.py tool.json                       the maker's file alone
    python scripts/add-design.py tool.json shape.ply             with the shape
    python scripts/add-design.py tool.json shape.ply --slug cable-stripper
    python scripts/add-design.py tool.json shape.ply --slug cable-stripper --update      new files for a design that is listed
    python scripts/add-design.py --remove cable-stripper         take a design down

Instead of tool.json the whole mail works too, saved as a text file: the command finds the listing in it.

What the email says and the file does not:
    --link https://...     where the design files are
    --licence sell         sell, share, ask or own (the licence in the maker's repository)
    --maker "Name"         the name the maker is shown under
    --build workshop       maker, workshop or ask
    --picture photo.webp   the maker's own picture, at least 1200 px wide

The command changes nothing outside the new folder and never writes over a folder that is there. It says what it took
over, what is missing and what to write where. docs/TOOLPLACE_LISTING.md is the whole procedure. Standard library only."""
from datetime import date
from pathlib import Path
import argparse
import json
import re
import shutil
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from toolplace import designs as D          # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def say(text=''):
    print(text)


def read_json(path):
    """(data, how it was found). A tool.json, or a mail that holds one."""
    try:
        text = Path(path).read_text(encoding='utf-8-sig')
    except OSError:
        raise D.Refuse(f'{path} cannot be opened. Give the path of the tool.json from the email.') from None
    except ValueError:
        raise D.Refuse(f'{path} is not a text file. Give the tool.json, or save the whole mail as a text file and give that.') from None
    return D.find_listing(text)


def read_shape(path):
    try:
        return D.read_ply(Path(path).read_bytes())
    except OSError:
        raise D.Refuse(f'{path} cannot be opened. Give the path of the shape.ply from the email, or leave it out.') from None


def licence_of(tool, args):
    """The licence key. The form leaves the licence out when the maker chose the one in the repository or none yet: then the email decides."""
    if args.licence:
        return args.licence
    for key, (said, _, _) in D.LICENCES.items():
        if said and tool['licence_said'].startswith(said):
            return key
    raise D.Refuse('No licence. A design without a licence is not listed: ask the maker which one applies, then add --licence sell, share, ask or own.')


def show(folder):
    return folder.relative_to(ROOT).as_posix() if folder.is_relative_to(ROOT) else str(folder)


def draw(folder):
    """The pictures, when Node is on this computer. Returns a sentence when a person has to run it."""
    command = f'node scripts/render/designs.cjs {show(folder)}'
    node = shutil.which('node')
    if not node:
        return f'Node.js was not found, so the pictures are not drawn. On a computer with Node.js 24 run: {command}'
    run = subprocess.run([node, str(ROOT / 'scripts/render/designs.cjs'), str(folder)], capture_output=True, text=True, encoding='utf-8')
    if run.returncode:
        return f'The pictures could not be drawn: {(run.stderr or run.stdout).strip().splitlines()[-1] if (run.stderr or run.stdout).strip() else "no message"} Then run: {command}'
    return ''


def report(folder, tool, page, notes, shape, drawn, updated):
    slug = page['slug']
    say(f'{"Updated" if updated else "Added"} {show(folder)}/' + (f'   revision {page["revision"]}, changed {page["changed"]}' if updated else ''))
    say()
    say('Taken over from the maker\'s file')
    took = [('name', tool['name']), ('maker', page['maker']['name']), ('link', page['design']), ('licence', f'{page["licence"].get("key")}: {D.LICENCES.get(page["licence"].get("key"), ("", "not one of sell, share, ask, own"))[1]}'),
            ('one sentence', tool['card'].get('does', '')), ('card', f'{sum(len(v.encode()) for v in tool["card"].values())} of {D.CARD_BYTES} bytes' if tool['card'] else ''),
            ('mass', f'{tool["mass"]:g} kg' if 'mass' in tool else ''), ('size', ' × '.join(str(v) for v in D.size_mm(tool)) + ' mm' if 'bbox' in tool else ''),
            ('working part', tool.get('site', {}).get('name', '')), ('press force', '{:g} to {:g} N'.format(*tool['site']['press']) if 'press' in tool.get('site', {}) else ''),
            ('controls', ', '.join(a['name'] for a in tool['act'])), ('readings', ', '.join(o['name'] for o in tool['obs'])),
            ('current', f'{tool["amp"]:g} A' if 'amp' in tool else ''), ('hazards', tool.get('hazards', '')),
            ('shape', f'{shape["points"]} points, {shape["working"]} of them on the working part' if shape else '')]
    for name, value in took:
        if value:
            say(f'  {name:<13}{value}')
    missing = [name if name != 'maker' else 'maker (the page says "Designer not named")' for name, value in took if not value and name not in ('hazards', 'controls', 'readings', 'current', 'press force')]
    if missing:
        say()
        say('Not in the maker\'s file. The page leaves these out; nothing is made up')
        say('  ' + ', '.join(missing))
    if notes:
        say()
        say('Read these before you go on')
        for note in notes:
            say(f'  - {note}')
    need, more = D.todo(page, tool), D.advice(page, tool)
    say()
    if need:
        say(f'Still to write in {show(folder)}/page.json. The site is not built until these are filled in')
        for field, what in need:
            say(f'  {field:<13}{what}')
    else:
        say('Nothing is missing in page.json.')
    if more and not updated:
        say()
        say('Good to have, not needed')
        for field, what in more:
            say(f'  {field:<13}{what}')
    say()
    say('Next')
    step = 1
    if drawn:
        say(f'  {step}. {drawn}')
        step += 1
    elif shape:
        say(f'  {step}. Look at the pictures in {show(folder)}/pictures/. A tool that hides its shape from the front: change "turn" in page.json and run node scripts/render/designs.cjs {show(folder)}')
        step += 1
    say(f'  {step}. python scripts/build-toolplace.py   then   python scripts/test-designs.py')
    say(f'  {step + 1}. Open /toolplace/{slug}/ in the preview and send the maker the link before it goes live. docs/TOOLPLACE_LISTING.md has the text.')


def add(args):
    folder_of_all = Path(args.folder).resolve() if args.folder else D.FOLDER
    today = args.date or date.today().isoformat()
    sent, how = read_json(args.tool)
    tool, notes = D.listing(sent)
    if how == 'answers':
        notes.append('The file held the copied answers of the form and no tool.json. Only name, link, licence and card were read: ask the maker for the numbers.')
    shape = read_shape(args.shape) if args.shape else None
    if shape:
        D.match_shape(tool, shape, notes)
    elif tool['shape']:
        notes.append('tool.json names a shape and no shape.ply was given. Without it the page has no drawing: ask the maker for the file.')
    picture = None
    if args.picture:
        try:
            picture = D.webp_size(Path(args.picture).read_bytes())
        except (OSError, ValueError):
            raise D.Refuse(f'{args.picture} is not a WebP picture. Save the maker\'s picture as WebP, at least 1200 px wide.') from None
        if picture[0] < 1200:
            raise D.Refuse(f'The picture is {picture[0]} px wide. It must be at least 1200 px: ask the maker for a larger one, or leave it out.')
    for flag, value in (('--link', args.link), ('--maker-link', args.maker_link), ('--licence-link', args.licence_link)):
        if value and not D.https(value):
            raise D.Refuse(f'{flag} must be an address that begins with https:// and nothing else.')
    if args.link:
        tool['design'] = D.https(args.link)
    if args.maker:
        tool['maker'] = D.clean(args.maker, 60)

    slug = args.slug or D.slug_of(tool['name'])
    if not slug:
        raise D.Refuse('The file gives no name in Latin letters to make an address from. Give one: --slug cable-stripper')
    folder = folder_of_all / slug
    if args.update:
        if not (folder / 'page.json').is_file():
            raise D.Refuse(f'{slug} is not listed, so there is nothing to update. Leave --update out to list it.')
        page = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
        if not tool['design']:
            tool['design'] = D.https(page.get('design'))
        if not shape and (folder / 'shape.ply').is_file():          # new numbers must still describe the shape that is listed
            shape = read_shape(folder / 'shape.ply')
            D.match_shape(tool, shape, notes)
    else:
        bad = D.taken(slug, folder_of_all)
        if bad:
            raise D.Refuse(bad)
    if not tool['design']:
        raise D.Refuse('No https link to the design files. A design is listed with a link people can open: ask the maker, then add --link https://...')

    if args.update:
        page['revision'] = int(page.get('revision') or 0) + 1
        page['changed'] = today
        if args.link:
            page['design'] = tool['design']
        if args.licence:
            page['licence'] = {**page.get('licence', {}), 'key': args.licence}
        if args.build:
            page['build'] = args.build
        if args.maker:
            page.setdefault('maker', {})['name'] = tool['maker']
        if tool['name'] and tool['name'].lower() != str(page.get('name', {}).get('en', '')).lower():
            notes.append(f'The maker\'s file now calls the tool "{tool["name"]}". page.json keeps "{page.get("name", {}).get("en", "")}": change it by hand if the name has changed.')
        if tool['card'].get('does') and tool['card']['does'] != page.get('does', {}).get('en'):
            notes.append('The sentence in the maker\'s card has changed. page.json keeps its own sentences: read both again.')
    else:
        key = licence_of(tool, args)
        licence = {'key': key, 'name': D.clean(args.licence_name, 60), 'url': D.https(args.licence_link)}
        page, _ = D.new_page(tool, slug, today, licence, args.build or 'ask', D.https(args.maker_link), args.turn if args.turn is not None else 20)
    if args.turn is not None:
        page['turn'] = args.turn
    for where, word, text in D.claims([('The card', v) for v in tool['card'].values()] + [('The name', tool['name']), ('The hazards', tool.get('hazards', ''))]):
        notes.append(f'{where} says "{word}": "{text[:90]}". Xilume has not run this tool on an arm and does not repeat this. Leave it out of page.json; the card itself is the maker\'s.')

    # everything is checked: only now is anything written
    folder.mkdir(parents=True, exist_ok=args.update)
    if how == 'file':
        shutil.copyfile(args.tool, folder / 'tool.json')          # kept as sent, byte for byte
    else:
        (folder / 'tool.json').write_text(json.dumps(sent, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    if args.shape:
        shutil.copyfile(args.shape, folder / 'shape.ply')
    if args.picture:
        shutil.copyfile(args.picture, folder / 'picture.webp')
    (folder / 'page.json').write_text(json.dumps(page, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    has_shape = (folder / 'shape.ply').is_file()
    drawn = draw(folder) if has_shape and (args.shape or args.turn is not None) and not args.no_pictures else ''
    if args.no_pictures and has_shape:
        drawn = f'Draw the pictures: node scripts/render/designs.cjs {show(folder)}'
    report(folder, tool, page, notes, shape, drawn, args.update)


def remove(args):
    """Take a design down: its folder goes, one line stays in removed.json so that the old address can say so."""
    folder_of_all = Path(args.folder).resolve() if args.folder else D.FOLDER
    slug, folder = args.remove, folder_of_all / args.remove
    if not re.fullmatch(r'[a-z0-9-]{3,40}', slug) or not (folder / 'page.json').is_file():
        raise D.Refuse(f'{slug} is not listed, so there is nothing to take down.')
    page = json.loads((folder / 'page.json').read_text(encoding='utf-8'))
    name = page.get('name') if isinstance(page.get('name'), dict) else {}
    record = {'slug': slug, 'name': {'en': D.clean(name.get('en'), 60), 'zh': D.clean(name.get('zh'), 60)}, 'date': args.date or date.today().isoformat()}
    records = [r for r in D.removed(folder_of_all) if r['slug'] != slug] + [record]
    shutil.rmtree(folder)
    (folder_of_all / 'removed.json').write_text(json.dumps(records, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    say(f'Taken down: {show(folder)}/ is deleted and {show(folder_of_all)}/removed.json keeps the name and the day.')
    say()
    say('Next')
    say('  1. python scripts/build-toolplace.py   then   python scripts/test-designs.py')
    say(f'  2. After publishing, open /toolplace/{slug}/: it shows one line, "This tool was taken down on {record["date"]}.", and the wall no longer has the card.')


def main():
    for stream in (sys.stdout, sys.stderr):          # a Chinese Windows console is not UTF-8 and the report holds × and names
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')
    p = argparse.ArgumentParser(description='List a maker\'s design on ToolPlace.', epilog='The whole procedure: docs/TOOLPLACE_LISTING.md')
    p.add_argument('tool', nargs='?', help='the tool.json from the maker\'s email, or the whole mail saved as text')
    p.add_argument('shape', nargs='?', help='the shape.ply from the email, when there is one')
    p.add_argument('--slug', help='the address: /toolplace/<slug>/. Left out: made from the name')
    p.add_argument('--update', action='store_true', help='replace the files of a design that is listed; texts in page.json stay')
    p.add_argument('--remove', metavar='SLUG', help='take a design down')
    p.add_argument('--link', help='https address of the design files, when tool.json has none')
    p.add_argument('--licence', choices=sorted(D.LICENCES), help='sell, share, ask or own')
    p.add_argument('--licence-name', default='', help='the exact name, for example CERN-OHL-P-2.0')
    p.add_argument('--licence-link', default='', help='https address of the licence text')
    p.add_argument('--maker', help='the name the maker is shown under, when tool.json has none')
    p.add_argument('--maker-link', default='', help='the maker\'s own page, https')
    p.add_argument('--build', choices=sorted(D.BUILDS), help='who builds it: maker, workshop or ask')
    p.add_argument('--picture', help='the maker\'s own picture as WebP, at least 1200 px wide')
    p.add_argument('--turn', type=float, help='degrees the tool is turned in the pictures, 20 when left out')
    p.add_argument('--date', help='the day of the listing as 2027-01-15, today when left out')
    p.add_argument('--folder', help='another folder than scripts/toolplace/designs/ (the tests use this)')
    p.add_argument('--no-pictures', action='store_true', help='do not draw the pictures now')
    args = p.parse_args()
    try:
        if args.remove:
            remove(args)
        elif args.tool:
            add(args)
        else:
            raise D.Refuse('Give the tool.json from the email: python scripts/add-design.py tool.json')
    except D.Refuse as why:
        say(f'Not listed. {why}')
        say('Nothing was written.')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
