/* The blank ToolIF form as a PDF: toolif/describe/toolif-tool-form.pdf, A4, two pages, English, in the look of the data sheets.
   It can be filled in by hand on paper or on screen. It asks what toolif/describe/index.html asks, in the same order: the script reads
   the names of the fields from that page and stops when one is missing here or stands in another place.

   node scripts/render/form.cjs              write the form
   node scripts/render/form.cjs --check      is the form in the repository made from today's page, styles and fonts? Exit code 1 when not. Needs Node only
   --out FILE     write to (or check) another file
   --html FILE    also keep the page as HTML, to look at it in a browser

   Styles: datasheet.css next to this file, and the few rules for boxes below. The fonts are frozen by the functions in datasheet.cjs.
   The PDF carries "data:<12 hex digits>" in its keywords, the fingerprint of what it was made from. The same input gives the same bytes.
   Rendering needs Chrome, and playwright-core, sharp and pdf-lib in NODE_PATH. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..'), HOST = 'http://sheet.invalid', MAIL = 'contact@xilume.co';
const PAGE = path.join(ROOT, 'toolif', 'describe', 'index.html'), CSS = path.join(__dirname, 'datasheet.css'), SHEETS = path.join(__dirname, 'datasheet.cjs');
const LOGO = path.join(ROOT, 'images', 'xilume-official-wordmark.webp');
const FONTS = ['hubot-sans-latin.woff2', 'xl-zero.woff2', 'martian-mono-latin.woff2'].map((f) => path.join(ROOT, 'fonts', f));
const CHANGED = '2026-12-29';          /* the day in the document properties: set it when the form changes */

const args = process.argv.slice(2);
function fail(message) { console.error(message); process.exit(2); }
const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] || fail(`${name} needs a file`); };
const OUT = path.resolve(option('--out') || path.join(ROOT, 'toolif', 'describe', 'toolif-tool-form.pdf')), HTML = option('--html');
const CHECK = args.includes('--check') && args.splice(args.indexOf('--check'), 1);
if (args.length) fail(`Unknown: ${args.join(' ')}`);
const text = (file) => fs.readFileSync(file, 'utf8').replace(/\r/g, '');

/* ------------------------------------------------------------------ the form */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const label = (name, more) => `<p class="q">${name}${more ? `<small>${more}</small>` : ''}</p>`;
/* a box to write in. tip: what a screen reader and the pointer say about it */
const box = (name, tip, cls = '') => `<div class="box ${cls}" data-text="${name}" data-tip="${esc(tip)}"></div>`;
const field = (name, title, more, cls) => `<div class="fld">${label(title, more)}${box(name, title.replace(/&nbsp;/g, ' '), cls)}</div>`;
const choice = (name, title, options, more) => `<div class="fld">${label(title, more)}<ul class="ticks">${options.map(([value, words]) => `<li><i data-tick="${name}" data-value="${esc(value)}" data-tip="${title}"></i>${words}</li>`).join('')}</ul></div>`;
const row = (cls, ...cells) => `<div class="row ${cls}">${cells.join('')}</div>`;
const h2 = (title, more) => `<h2>${title}${more ? `<small>${more}</small>` : ''}</h2>`;
const block = (...parts) => `<section class="blk">${parts.join('')}</section>`;
const table = (what, cols, count) => `<table class="write"><thead><tr>${cols.map(([, title, width]) => `<th scope="col" style="width:${width}mm">${title}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: count }, (_, i) =>
  `<tr>${cols.map(([key, title]) => `<td>${box(`${what.toLowerCase()}_${i + 1}_${key}`, `${what} ${i + 1}: ${title.toLowerCase()}`)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

const TITLE = 'ToolIF tool form', SUBJECT = 'Describe your tool. Xilume writes its ToolIF description. The first one costs nothing.';
const FIRST = [
  `<header class="blk"><h1>${TITLE}</h1><p class="title__does">We write your tool’s ToolIF description and email it to you. The first one costs nothing.</p>
   <p class="note">Fill in this form by hand or on screen, and email it to <a href="mailto:${MAIL}">${MAIL}</a>.</p></header>`,
  block(h2('The tool'),
    field('tool_what', 'What it is', 'For example: electric clothes iron'),
    field('tool_does', 'What it does', 'Optional'),
    choice('level', 'Level', [['0 passive', 'No electricity: nothing to control'], ['1 sensing', 'Sensing: reports readings'], ['2 actuating', 'Powered: takes commands']])),
  block(h2('How to use it', 'Use short sentences. English preferred.'),
    field('card_use', 'How to use it', '', 'box--tall'),
    field('card_avoid', 'What to avoid', '', 'box--tall'),
    row('row--2', field('card_done', 'Done when', '', 'box--two'), field('card_fail', 'If it fails', '', 'box--two'))),
  block(h2('Body', 'Optional'),
    row('row--4', field('mass_kg', 'Mass, kg'), field('size_x_mm', 'Width, mm'), field('size_y_mm', 'Depth, mm'), field('size_z_mm', 'Length, mm', 'From the mount face')),
    field('model_link', '3D model, link', 'STEP or STL. Without a model, we use a box with the size above.'),
    row('row--2', field('working_part', 'Working part', 'The part that contacts the workpiece'), choice('working_part_kind', 'Contact shape', [['plane', 'Flat face'], ['edge', 'Edge'], ['point', 'Point']])))];
const SECOND = [
  block(h2('Controls', 'What the robot can set. Powered tools only.'),
    table('Control', [['name', 'Name', 58], ['type', 'Type: on/off or value', 44], ['unit', 'Unit', 27], ['min', 'Min', 27], ['max', 'Max', 24]], 4)),
  block(h2('Readings', 'What the tool reports.'),
    table('Reading', [['name', 'Name', 129], ['unit', 'Unit', 51]], 4)),
  block(h2('Power and bus', 'Optional'),
    row('row--2', choice('supply', 'Supply', [['24 V', '24&nbsp;V'], ['5 V', '5&nbsp;V'], ['other', 'Other']]), field('max_current_a', 'Max current, A')),
    choice('bus', 'Bus', [['CAN', 'CAN'], ['RS-485', 'RS&#8209;485'], ['not sure', 'Not sure']])),
  block(h2('Contact details'),
    row('row--2', field('email', 'Email'), field('name', 'Name or company', 'Optional')),
    field('notes', 'Notes', 'Optional', 'box--notes'))];

const STYLE = `
.page { word-spacing: 0.08em; }
.page__body { font-size: 8.6pt; }
.page:not(.page--first) .blk:first-child h2 { border-top: 0; padding-top: 0; }
h2 { margin-bottom: 1mm; }
h2 small { margin-left: 0.6mm; }
.blk + .blk { margin-top: 5.4mm; }
.fld { padding-top: 1.7mm; }
.q { font-size: 7.8pt; line-height: 3.8mm; height: 3.8mm; margin-bottom: 0.7mm; white-space: nowrap; }
.q small { margin-left: 2mm; font-size: 7pt; color: var(--ink-2); }
.box { height: 9mm; border: 0.2mm solid var(--rule-2); border-radius: 0.6mm; }
.box--two { height: 18mm; }
.box--tall { height: 26mm; }
.box--notes { height: 62mm; }
.row { display: grid; column-gap: 6mm; }
.row--2 { grid-template-columns: 1fr 1fr; }
.row--4 { grid-template-columns: repeat(4, 1fr); column-gap: 4mm; }
.ticks { display: flex; column-gap: 9mm; min-height: 6mm; align-items: center; }
.ticks li { display: flex; align-items: center; gap: 1.8mm; white-space: nowrap; }
.ticks i { flex: none; width: 4mm; height: 4mm; border: 0.2mm solid var(--rule-2); border-radius: 0.4mm; }
.row--2 .ticks { min-height: 9mm; }
.write { table-layout: fixed; margin: 1mm 0 -1mm; }
.write th { padding: 0 3mm 0.8mm 0; font-size: 7.8pt; font-weight: 400; text-align: left; }
.write td { padding: 0 3mm 2mm 0; }
.write tr > :last-child { padding-right: 0; }
`;

const page = (blocks, n) => `<div class="page${n === 1 ? ' page--first' : ''}">${n === 1
  ? '<header class="band"><img src="/_logo.jpg" width="1024" height="398" alt="Xilume"><p><b>ToolIF</b><span class="mono">1.0</span></p></header>'
  : `<header class="head"><span><b>${TITLE}</b></span><span>${MAIL}</span></header>`}<main class="page__body">${blocks.join('\n')}</main>
<footer class="foot"><span><a href="mailto:${MAIL}">${MAIL}</a></span><span class="mono"><a href="https://xilume.co/toolif/describe/">xilume.co/toolif/describe/</a></span><span>${n} / 2</span></footer></div>`;
const FACES = [['Hubot Sans', 'sans', 400], ['Hubot Sans', 'sans', 600], ['Martian Mono', 'mono', 400]];
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${TITLE} | Xilume</title>
<link rel="stylesheet" href="/scripts/render/datasheet.css">
<style>${FACES.map(([family, file, weight]) => `@font-face { font-family: "${family}"; src: url("/_${file}-${weight}.ttf") format("truetype"); font-weight: ${weight}; }`).join('\n')}${STYLE}</style>
</head>
<body>
${page(FIRST, 1)}
${page(SECOND, 2)}
</body>
</html>
`;

/* ------------------------------------------------------------------ the page on the site asks the same, in the same order */
const once = (list) => list.filter((x, i) => list.indexOf(x) === i);
function compare() {
  const form = (text(PAGE).match(/<form[^>]*data-tool-form[\s\S]*?<\/form>/) || [''])[0].replace(/<!--[\s\S]*?-->/g, '');
  const asked = once([...form.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)].map((m) => m[0]).filter((tag) => !/type="hidden"|\shidden[\s>]|name="_/.test(tag)).map((tag) => (tag.match(/\sname="([^"]+)"/) || [])[1]).filter(Boolean));
  const here = once([...html.matchAll(/data-(?:text|tick)="([^"]+)"/g)].map((m) => m[1]));
  if (!asked.length) fail('toolif/describe/index.html: no form found');
  const at = asked.findIndex((x, i) => x !== here[i]);
  if (at >= 0 || asked.length !== here.length) fail(`The form and toolif/describe/index.html do not ask the same. The page asks:\n  ${asked.join(' ')}\nthe form:\n  ${here.join(' ')}`);
}

/* ------------------------------------------------------------------ fonts: the functions of the data sheets, taken from their script, which runs when it is loaded */
function fontCode() {
  const all = text(SHEETS), from = all.indexOf('\nconst KNOWN = ['), to = all.indexOf('\n/* ------------------------------------------------------------------ render */');
  if (from < 0 || to < from) fail('scripts/render/datasheet.cjs no longer has its font functions between "const KNOWN" and "render": correct fontCode() in scripts/render/form.cjs');
  return all.slice(from, to);
}
function fingerprint() {
  const sum = crypto.createHash('sha256');
  for (const part of [text(__filename), text(CSS), fontCode(), ...[LOGO, ...FONTS].map((f) => fs.readFileSync(f))]) sum.update(crypto.createHash('sha256').update(part).digest());
  return sum.digest('hex').slice(0, 12);
}

/* ------------------------------------------------------------------ render */
async function render() {
  const { chromium } = require('playwright-core'), sharp = require('sharp'), { PDFDocument, PDFName, PDFString, PDFHexString, PDFDict, PDFArray, StandardFonts, rgb } = require('pdf-lib');
  const { instance, graft, unwoff2 } = new Function('require', 'fs', 'path', 'fail', `'use strict';${fontCode()}\nreturn { instance, graft, unwoff2 };`)(require, fs, path, fail);
  const [sans, zero, mono] = FONTS.map((f) => unwoff2(fs.readFileSync(f))), made = new Map();
  for (const [wght, style] of [[400, 'Regular'], [600, 'SemiBold']]) {
    const at = { wght, wdth: 100 }, look = { family: 'Xilume Sheet Sans', style };
    made.set(`/_sans-${wght}.ttf`, ['font/ttf', graft(instance(sans, at, null, look), instance(zero, at, null, look), 0x30)]);
  }
  made.set('/_mono-400.ttf', ['font/ttf', instance(mono, { wght: 400, wdth: 87.5 }, null, { family: 'Xilume Sheet Mono', style: 'Regular' })]);
  made.set('/_logo.jpg', ['image/jpeg', await sharp(LOGO).resize({ width: 760 }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer()]);
  made.set('/_form.html', ['text/html; charset=utf-8', html]);
  made.set('/scripts/render/datasheet.css', ['text/css', text(CSS)]);
  if (HTML) fs.writeFileSync(HTML, html);

  const browser = await chromium.launch({ executablePath: process.env.CHROME, channel: process.env.CHROME ? undefined : 'chrome', headless: true, args: ['--force-color-profile=srgb', '--font-render-hinting=none'] });
  let raw, spots;
  try {
    const context = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 1, locale: 'en-GB', timezoneId: 'UTC' });
    const problems = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), file = url.origin === HOST && made.get(url.pathname);
      if (!file) { problems.push(`nothing at ${url.href}`); return route.abort(); }
      return route.fulfill({ status: 200, contentType: file[0], body: file[1] });
    });
    const tab = await context.newPage();
    tab.on('pageerror', (err) => problems.push(err.message));
    await tab.goto(`${HOST}/_form.html`, { waitUntil: 'load' });
    await tab.evaluate(async () => { await Promise.all(Array.from(document.fonts).map((f) => f.load())); await document.fonts.ready; await Promise.all(Array.from(document.images).map((i) => i.decode())); });
    if (problems.length) throw new Error(problems.join('; '));
    /* where the boxes are, in points from the lower left corner of their page */
    const seen = await tab.evaluate(() => {
      const pt = 72 / 96, spots = [], room = [];
      document.querySelectorAll('.page').forEach((el, page) => {
        const p = el.getBoundingClientRect(), body = el.querySelector('.page__body'), b = body.getBoundingClientRect();
        room.push({ over: body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1, free: Math.round((b.bottom - body.lastElementChild.getBoundingClientRect().bottom) * 25.4 / 96) });
        el.querySelectorAll('[data-text], [data-tick]').forEach((x) => {
          const r = x.getBoundingClientRect(), d = x.dataset;
          spots.push({ page, name: d.text || d.tick, tick: !!d.tick, value: d.value, tip: d.tip, tall: x.className.includes('box--'), x: (r.left - p.left) * pt, y: (p.bottom - r.bottom) * pt, width: r.width * pt, height: r.height * pt });
        });
      });
      return { spots, room };
    });
    if (seen.room.some((r) => r.over)) throw new Error(`the form is taller or wider than its page: ${seen.room.map((r) => `${r.free} mm free`).join(', ')}`);
    spots = seen.spots;
    console.log(`free ${seen.room.map((r) => r.free).join(', ')} mm`);
    raw = await tab.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: false, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  } finally { await browser.close(); }

  const doc = await PDFDocument.load(raw, { updateMetadata: false });
  if (doc.getPageCount() !== 2) throw new Error(`${doc.getPageCount()} pages instead of 2`);
  /* Chrome names table cells by a count that differs from run to run. Nothing in this form points to such a name, so they go */
  for (const [, el] of doc.context.enumerateIndirectObjects()) if (el instanceof PDFDict && el.get(PDFName.of('ID')) instanceof PDFString && /^node\d+$/.test(el.get(PDFName.of('ID')).asString())) el.delete(PDFName.of('ID'));
  const tree = doc.catalog.lookupMaybe(PDFName.of('StructTreeRoot'), PDFDict);
  if (tree) {
    const drop = (ref) => { const node = doc.context.lookup(ref, PDFDict), kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray); if (kids) kids.asArray().forEach(drop); doc.context.delete(ref); };
    const index = tree.get(PDFName.of('IDTree'));
    if (index && !(index instanceof PDFDict)) drop(index);
    tree.delete(PDFName.of('IDTree'));
  }

  /* boxes that can be filled in on screen. What somebody types is set in Helvetica, which every PDF reader has; it is not part of the printed page */
  const form = doc.getForm(), font = await doc.embedFont(StandardFonts.Helvetica), groups = new Map(), ink = rgb(0.043, 0.075, 0.149);
  const tip = (f, words) => f.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(words));
  for (const s of spots) {
    const dx = s.tick ? 1.5 : 4, dy = s.tick || !s.tall ? 1.5 : 3;          /* inside the printed line: a chosen tick paints its own ground, and words keep off the edge */
    const at = { x: s.x + dx, y: s.y + dy, width: s.width - 2 * dx, height: s.height - 2 * dy, borderWidth: 0, borderColor: undefined, backgroundColor: undefined, textColor: ink };
    if (s.tick) {
      if (!groups.has(s.name)) { groups.set(s.name, form.createRadioGroup(s.name)); groups.get(s.name).enableOffToggling(); tip(groups.get(s.name), s.tip); }
      groups.get(s.name).addOptionToPage(s.value, doc.getPage(s.page), at);
    } else {
      const f = form.createTextField(s.name);
      if (s.tall) f.enableMultiline();
      f.addToPage(doc.getPage(s.page), { ...at, font });
      f.setFontSize(10);
      tip(f, s.tip);
    }
  }
  form.updateFieldAppearances(font);
  for (const p of doc.getPages()) p.node.set(PDFName.of('Tabs'), PDFName.of('R'));          /* the Tab key goes line by line */

  const info = doc.getInfoDict(), when = PDFString.fromDate(new Date(`${CHANGED}T00:00:00Z`)), put = (k, v) => info.set(PDFName.of(k), v);
  put('Title', PDFHexString.fromText(`${TITLE} | Xilume`)); put('Subject', PDFHexString.fromText(SUBJECT)); put('Author', PDFString.of('Xilume')); put('Creator', PDFString.of('Xilume, scripts/render/form.cjs'));
  put('Producer', PDFString.of('Xilume')); put('CreationDate', when); put('ModDate', when); put('Keywords', PDFString.of(`data:${fingerprint()}, ToolIF 1.0, en`));
  doc.catalog.set(PDFName.of('Lang'), PDFString.of('en'));
  const bytes = Buffer.from(await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false }));
  const alien = once((bytes.toString('latin1').match(/\/BaseFont\s*\/[^\s/<>\[\]()]+/g) || []).map((n) => n.replace(/^.*\//, '').replace(/^[A-Z]{6}\+/, ''))).filter((n) => !/^XilumeSheet/.test(n) && n !== 'Helvetica');
  if (alien.length) throw new Error(`a sign is missing in the form's own fonts, Chrome took it from ${alien.join(', ')}`);
  fs.writeFileSync(OUT, bytes);
  console.log(`${path.relative(ROOT, OUT).replace(/\\/g, '/')}  2 pages  ${Math.round(bytes.length / 1024)} KB  ${form.getFields().length} fields`);
}

compare();
if (CHECK) {
  const has = fs.existsSync(OUT) && (fs.readFileSync(OUT, 'latin1').match(/data:([0-9a-f]{12})/) || [])[1];
  if (has !== fingerprint()) { console.error(`${has ? 'The form is older than what it is made from' : 'The form is missing'}. Make it again: node scripts/render/form.cjs`); process.exit(1); }
  console.log('The form is up to date');
} else render().catch((err) => { console.error(err); process.exit(1); });
