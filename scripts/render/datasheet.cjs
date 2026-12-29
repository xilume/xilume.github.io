/* The data sheets of the tools on ToolPlace: one PDF per tool and language, A4, all from one template, whoever provides the tool.
   toolplace/<slug>/datasheet.pdf (English) and zh-cn/toolplace/<slug>/datasheet.pdf (Chinese).

   node scripts/render/datasheet.cjs                 every tool with figures: ours and those of other providers. A planned tool has none
   node scripts/render/datasheet.cjs screwdriver     only these
   node scripts/render/datasheet.cjs --check         are the sheets in the repository made from today's data? Exit code 1 when one is missing, old, or left behind.
                                                     Needs Node only: no Chrome, no packages. For CI.
   --out DIR      write to (or check in) another folder, to compare before anything is replaced
   --covers DIR   another folder with <slug>.webp, for a tool whose cover is not in images/toolplace/tools/. Without a cover the sheet has no picture.
   --designs DIR  another folder with tools of other providers instead of scripts/toolplace/designs, for example scripts/toolplace/fixtures
   --html DIR     also keep the pages as HTML, to look at them in a browser

   Where everything comes from. Our tools: figures from toolif/tools.js (without electricity: from catalog.json); name, item number, words and
   revision from scripts/toolplace/catalog.json; the drawing from the solids in stage/geo.mjs. Tools of other providers: page.json, tool.json and
   shape.ply in scripts/toolplace/designs/<slug>/, read as designs.py reads them; the drawing from the model in images/toolplace/tools/<slug>.glb,
   or, when that file does not say where the part of the provider lies in it, only the outline from the points in shape.ply. For all of them:
   what Basalt gives a tool and how a tool is mounted from the public manual.
   A field without data is left out. Nothing is written here for one tool.

   Each PDF carries "data:<12 hex digits>" in its keywords: the fingerprint of everything it was made from, this file and
   datasheet.css included. --check computes it again and compares.

   Rendering needs Chrome, and playwright-core, sharp and pdf-lib in NODE_PATH. Chinese is set in Noto Sans SC (OFL):
   C:\Windows\Fonts\NotoSansSC-VF.ttf, or the file named by XL_CJK_FONT. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..'), SITE = 'https://xilume.co', HOST = 'http://sheet.invalid';
const CSS = path.join(__dirname, 'datasheet.css'), LOGO = path.join(ROOT, 'images', 'xilume-official-wordmark.webp');
const FONTS = ['hubot-sans-latin.woff2', 'xl-zero.woff2', 'martian-mono-latin.woff2'].map((f) => path.join(ROOT, 'fonts', f));
const CJK = process.env.XL_CJK_FONT || 'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf';
const LANGS = ['en', 'zh'];

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] || fail(`${name} needs a folder`); };
function fail(message) { console.error(message); process.exit(2); }
const OUT = path.resolve(option('--out') || ROOT), COVERS = option('--covers'), HTML = option('--html');
const DESIGNS = path.resolve(option('--designs') || path.join(ROOT, 'scripts', 'toolplace', 'designs'));
const CHECK = args.includes('--check') && args.splice(args.indexOf('--check'), 1);

/* ------------------------------------------------------------------ data */
const text = (file) => fs.readFileSync(file, 'utf8').replace(/\r/g, '');          /* the same on every system, whatever git does with line ends */
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
const mm = (metres) => Math.round(metres * 1000);
const pdfPath = (slug, lang) => path.join(OUT, lang === 'zh' ? 'zh-cn' : '', 'toolplace', slug, 'datasheet.pdf');
const coverPath = (slug) => [path.join(ROOT, 'images', 'toolplace', 'tools', `${slug}.webp`), COVERS && path.join(COVERS, `${slug}.webp`)].find((f) => f && fs.existsSync(f)) || null;
const modelPath = (slug) => { const cover = coverPath(slug), file = cover && cover.replace(/webp$/, 'glb'); return file && fs.existsSync(file) ? file : null; };

/* One record per tool with figures, the same for every provider:
     entry   what the page says about it: number, names, steps, revision, status
     spec    figures in metres and kilograms. mass, com, site, grip, act, obs, card, hazards are absent when nobody has given them
     key     the solid in stage/geo.mjs, or null
     held    a tool without electricity: Lumi holds it. It lies on a sheet of A4, x along the long side, y up. Any other tool has z away from the arm
     made    by another provider. Its figures count from the face towards the tool module, and its size is without the module
     points  the shape file of such a tool */
function load() {
  const box = { window: {} };
  vm.runInNewContext(text(path.join(ROOT, 'toolif', 'tools.js')), box);
  const specs = JSON.parse(JSON.stringify(box.window.XL_TOOLS)), catalog = JSON.parse(text(path.join(ROOT, 'scripts', 'toolplace', 'catalog.json')));
  const kinds = Object.fromEntries((catalog.categories || []).map((c) => [c.key, c]));
  const ours = catalog.tools.filter((x) => (x.key && specs[x.key]) || (x.level === 0 && x.status !== 'planned' && x.size_mm)).map((x) => {
    if (x.key) return { entry: x, slug: x.slug, key: x.key, spec: specs[x.key], held: false, made: false, points: null };
    const [w, d, h] = x.size_mm.map((v) => v / 1000);
    return { entry: x, slug: x.slug, key: null, spec: { level: 0, mass: x.mass_kg, bbox: [[-w / 2, 0, -d / 2], [w / 2, h, d / 2]], reach: x.reach_mm }, held: true, made: false, points: null };
  });
  return ours.concat(others()).map((x) => ({ ...x, kind: kinds[x.entry.category] || null }));
}

/* The tools of other providers, as load_design() and spec() in scripts/toolplace/designs.py read them. That file checks them, and the build stops
   when one is not complete. Here a tool with an open text is refused as well. Names in Chinese and the sentences of the licences come from designs.py. */
function others() {
  if (!fs.existsSync(DESIGNS)) return [];
  const py = text(path.join(ROOT, 'scripts', 'toolplace', 'designs.py')), quoted = `('(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")`, plain = (q) => q.slice(1, -1).replace(/\\(.)/g, '$1');
  const piece = (from, to) => { const i = py.indexOf(`\n${from} = {`); return i < 0 ? '' : py.slice(i, py.indexOf(to, i)); };
  const shared = Object.fromEntries([...piece('SHARED', '}').matchAll(/'([a-z_]+)':\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
  const licences = Object.fromEntries([...piece('LICENCES', '\n}').matchAll(new RegExp(`'([a-z]+)': \\(r${quoted}, ${quoted}, ${quoted}\\)`, 'g'))].map((m) => [m[1], { en: plain(m[3]), zh: plain(m[4]) }]));
  if (Object.keys(shared).length < 20 || Object.keys(licences).length < 6) fail('SHARED or LICENCES in scripts/toolplace/designs.py is written differently now. others() in this file reads them.');
  const cjk = /[\u3400-\u9fff]/, out = [];
  for (const slug of fs.readdirSync(DESIGNS).sort()) {
    const folder = path.join(DESIGNS, slug), [pageFile, toolFile, points] = ['page.json', 'tool.json', 'shape.ply'].map((f) => path.join(folder, f));
    if (/^[._]/.test(slug) || !fs.existsSync(pageFile) || !fs.existsSync(toolFile)) continue;
    const page = JSON.parse(text(pageFile)), sent = JSON.parse(text(toolFile)), des = sent.description || {}, held = des.level === 0;
    const open = [];
    for (const k of ['name', 'does', 'use', 'avoid', 'done', 'fail', 'working', 'grip', 'hazards']) {
      const v = page[k], given = v && ['en', 'zh'].filter((l) => v[l] && v[l].length);
      if (given && given.length === 1) open.push(`${k}.${given[0] === 'en' ? 'zh' : 'en'}`);
      else if (!given || !given.length) { if (k === 'name' || k === 'does') open.push(k); delete page[k]; }
    }
    if (!licences[(page.licence || {}).key]) open.push('licence.key');
    if (!des.bounds_m || !des.bounds_m[0]) open.push('bounds_m in tool.json');
    if (open.length) fail(`${slug} is not complete, so it gets no data sheet yet: ${open.join(', ')}. The build of the pages says what to write.`);
    const names = { ...shared, ...(page.names || {}) };
    const named = (row) => { const word = names[row.name] || '', turned = cjk.test(row.name) && word && !cjk.test(word), name = turned ? word.toLowerCase().split(/\s+/).join('_') : row.name; return { ...row, name, label: { en: words(name), zh: turned ? row.name : word } }; };
    const part = des.working_part || {}, name = page.name.en, card = held ? null : { what: /^.[A-Z]/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1), does: page.does.en };
    if (card) for (const k of ['use', 'avoid', 'done', 'fail']) if (page[k]) card[k] = [].concat(page[k].en).join(' ');
    const site = { ...(page.working ? { name: page.working.en, label: page.working } : {}), ...(part.kind ? { kind: part.kind } : {}), ...(part.at_m ? { at: part.at_m } : {}), ...(part.press_n ? { press: part.press_n } : {}) };
    const grip = held && des.grip && des.grip.at_m, spec = { level: des.level, bbox: des.bounds_m };
    if (des.mass_kg !== undefined) spec.mass = des.mass_kg;
    if (!held && des.centre_of_mass_m) spec.com = des.centre_of_mass_m;
    if (Object.keys(site).length) spec.site = site;
    if (grip) spec.grip = grip;
    if (grip && site.at) spec.reach = Math.round(Math.hypot(...grip.map((v, i) => v - site.at[i])) * 1000);
    if (card) Object.assign(spec, { card, act: (des.controls || []).map((a) => named(a.type === 'on/off' ? { name: a.name, kind: 'switch', labels: ['off', 'on'] } : { name: a.name, kind: 'level', unit: a.unit, min: a.min, max: a.max })), obs: (des.readings || []).map(named) });
    if (des.max_current_a) spec.amps = des.max_current_a;
    if (page.hazards) spec.hazards = page.hazards;
    const alt = page.alt || { en: `${page.name.en}, a model on a white sheet of A4 paper.`, zh: `${page.name.zh}的模型，放在一张白色 A4 纸上` };
    out.push({ entry: { ...page, alt, level: des.level, holder: held ? 'lumi' : null, licence: { ...page.licence, ...licences[page.licence.key] }, design: held ? '' : page.design || '', from: (sent.model || {}).from === 'file' ? 'file' : 'scan' }, slug, key: null, spec, held, made: true, points });
  }
  return out.sort((a, b) => (a.entry.no < b.entry.no ? -1 : 1));
}

const USED = ['no', 'slug', 'key', 'level', 'status', 'category', 'by', 'holder', 'grip', 'working', 'name', 'does', 'alt', 'use', 'avoid', 'done', 'fail', 'revision', 'changed', 'changes', 'licence', 'design', 'from'];
let fixed = null;
function fingerprint(tool) {
  fixed = fixed || { template: sha(text(__filename) + text(CSS)), logo: sha(fs.readFileSync(LOGO)), fonts: FONTS.map((f) => sha(fs.readFileSync(f))) };
  const entry = {}, cover = coverPath(tool.slug);
  for (const k of USED) if (tool.entry[k] !== undefined) entry[k] = tool.entry[k];
  const shape = tool.key ? [text(path.join(ROOT, 'stage', 'geo.mjs'))] : [tool.points, modelPath(tool.slug)].map((f) => (f && fs.existsSync(f) ? fs.readFileSync(f) : ''));
  return sha(JSON.stringify({ ...fixed, shape: shape.map(sha), entry, kind: tool.kind, spec: tool.spec, cover: cover ? sha(fs.readFileSync(cover)) : null })).slice(0, 12);
}

function check(tools, every) {
  const bad = [], again = new Set(), left = [];
  for (const tool of tools) for (const lang of LANGS) {
    const file = pdfPath(tool.slug, lang), name = path.relative(OUT, file).replace(/\\/g, '/'), now = fingerprint(tool), before = bad.length;
    const found = fs.existsSync(file) ? /data:([0-9a-f]{12})/.exec(fs.readFileSync(file, 'latin1')) : null;
    if (!fs.existsSync(file)) bad.push(`${name} is missing`);
    else if (!found) bad.push(`${name} has no fingerprint`);
    else if (found[1] !== now) bad.push(`${name} is out of date: it was made from data:${found[1]}, today's is data:${now}`);
    if (bad.length > before) again.add(tool.slug);
  }
  if (every) for (const lang of LANGS) {          /* a sheet of a tool that is planned or was taken down */
    const folder = path.dirname(path.dirname(pdfPath('x', lang)));
    for (const slug of fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []) if (fs.existsSync(pdfPath(slug, lang)) && !tools.some((x) => x.slug === slug)) left.push(path.relative(OUT, pdfPath(slug, lang)).replace(/\\/g, '/'));
  }
  if (bad.length) console.error(`Data sheets: ${bad.length} of ${tools.length * LANGS.length} not up to date.\n  ${bad.join('\n  ')}\nMake them again: node scripts/render/datasheet.cjs ${[...again].join(' ')}`);
  if (left.length) console.error(`Data sheets of no tool with figures. Delete them:\n  ${left.join('\n  ')}`);
  if (bad.length || left.length) process.exit(1);
  console.log(`Data sheets: ${tools.length * LANGS.length} files, all made from today's data.`);
}

/* ------------------------------------------------------------------ words
   The names inside a tool's own data stay English. These are the reader's words for them, as on the tool pages. */
const PARTS = { sole: '底板', blade: '刀刃', bit: '批头', lens: '灯头', tip: '胶嘴' };
const SETS = { heat: '加热', speed: '速度', turn: '转动', light: '亮度', feed: '出胶' };
const READS = { supply_v: ['Supply voltage', '供电电压'], on_time: ['On time', '已开启时间'], ready: ['Ready', '就绪'], heat_on: ['Heat on', '加热中'], feed_now: ['Actual glue feed', '当前出胶量'],
  speed_now: ['Actual speed', '当前速度'], turn_now: ['Actual turning speed', '当前转速'], light_now: ['Actual brightness', '当前亮度'] };
const STATES = { off: '关', on: '开', no: '否', yes: '是' };
const LEVELS = [['No electricity', '不用电'], ['Sensing', '带传感器'], ['Powered', '带驱动']];
const STATUS = { soon: ['Coming soon', '即将推出'], planned: ['Planned', '规划中'], available: ['Available', '可订购'] };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const CARD = ['what', 'does', 'use', 'avoid', 'done', 'fail'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const words = (name) => cap(name.replace(/_/g, ' '));
const nb = (s) => s.replace(/(\d) (?=(?:V|A|W|N|mm|m\/s|s|kg|Mbit\/s|%|bytes|字节)(?![A-Za-z]))/g, '$1\u00a0');          /* a figure and its unit stay on one line */

function speak(lang) {
  const t = (en, zh) => (lang === 'zh' ? zh : en);
  t.zh = lang === 'zh'; t.lang = lang; t.p = t.zh ? '/zh-cn' : '';
  t.of = (pair) => (pair && typeof pair === 'object' ? pair[lang] : pair);
  return t;
}
function day(t, iso) { const [y, m, d] = iso.split('-').map(Number); return t(`${d} ${MONTHS[m - 1]} ${y}`, `${y} 年 ${m} 月 ${d} 日`); }

/* the working part in words: "Bit, a point", "Blade, a 200 mm edge", "Sole, a 100 × 200 mm flat face", "Jaws, an edge", "The handle" */
function partName(t, site) { return t.zh ? (site.label && site.label.zh) || PARTS[site.name] || site.name : site.name; }
function part(t, site) {
  const name = t.zh ? partName(t, site) : cap(site.name), span = (site.size || []).map(mm);
  if (site.kind === 'point') return t(`${name}, a point`, `${name}，一个点`);
  if (site.kind === 'edge') return span.length ? t(`${name}, a ${span[0]} mm edge`, `${name}，刃口长 ${span[0]} mm`) : t(`${name}, an edge`, `${name}，一条刃口`);
  if (site.kind === 'plane') return span.length === 2 ? t(`${name}, a ${span[0]} × ${span[1]} mm flat face`, `${name}，${span[0]} × ${span[1]} mm 平面`) : t(`${name}, a flat face`, `${name}，平面`);
  return name;
}
const size = (s) => [0, 1, 2].map((i) => Math.round((s.bbox[1][i] - s.bbox[0][i]) * 1000));
/* the face where the figures along the tool begin */
const face = (t, tool) => (tool.made ? t('the face towards the tool module', '接工具模块的一面') : t('the mount face', '安装面'));
/* the press force in figures and in a sentence, as on the tool page: a tool that needs no least force names only the greatest */
const press = (t, [low, high]) => (low ? [`${low}–${high} N`, t(`Press force ${low}–${high} N: the arm must press with at least ${low} N and never with more than ${high} N.`, `下压力 ${low}–${high} N：机械臂至少要压到 ${low} N，不能超过 ${high} N`)]
  : [t(`up to ${high} N`, `最大 ${high} N`), t(`The arm must not press harder than ${high} N.`, `机械臂的下压力不能超过 ${high} N`)]);
const provider = (t, by) => (by === 'xilume' ? t('By Xilume', '熙联迈官方') : by && by.name ? t(`By ${esc(by.name)}`, `${esc(by.name)} 提供`) : by ? t('Provider not named', '提供方未署名') : '');
const range = (a) => `${a.min === undefined ? 0 : a.min}–${a.max}`;
const mono = (s) => `<code>${esc(s)}</code>`;
const state = (t, label) => (t.zh && STATES[label] ? `${mono(label)}（${STATES[label]}）` : mono(label));

/* ------------------------------------------------------------------ tables */
const h2 = (title, more) => `<h2><i></i>${title}${more ? `<small>${more}</small>` : ''}</h2>`;
const kv = (rows, cls = 'kv') => `<table class="${cls}"><tbody>${rows.filter(Boolean).map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join('')}</tbody></table>`;

/* figures in columns that stand on the decimal point. cols: [{ key, head, cls }]; a column of figures has num: true.
   A column in which no row has a value is left out. */
function grid(cols, rows) {
  cols = cols.filter((c) => rows.some((r) => r[c.key] !== undefined && r[c.key] !== null && r[c.key] !== ''));
  const tail = Math.max(0, ...cols.filter((c) => c.num).flatMap((c) => rows.map((r) => (String(r[c.key] === undefined ? '' : r[c.key]).split('.')[1] || '').length)));
  const figure = (v) => {
    if (v === undefined || v === null) return `<span class="num"><b class="none">–</b><u style="width:${tail ? tail + 0.5 : 0}ch"></u></span>`;
    const [a, b] = String(v).split('.');
    return `<span class="num"><b>${a}</b><u style="width:${tail ? tail + 0.5 : 0}ch">${b === undefined ? '' : '.' + b}</u></span>`;
  };
  const cell = (c, r) => (c.num ? figure(r[c.key]) : r[c.key] === undefined || r[c.key] === null || r[c.key] === '' ? '<span class="none">–</span>' : r[c.key]);
  return `<table class="grid"><thead><tr>${cols.map((c) => `<th scope="col"${c.num ? ' class="n"' : c.cls ? ` class="${c.cls}"` : ''}>${c.head}</th>`).join('')}</tr></thead>`
    + `<tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td${c.num ? ' class="n"' : c.cls ? ` class="${c.cls}"` : ''}>${cell(c, r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/* ------------------------------------------------------------------ the blocks of a sheet, in reading order */
function firstLimit(t, site) {
  if (site.press) return [press(t, site.press)[0], t('Press force', '下压力')];
  if (site.distance) return [`${mm(site.distance[0])}–${mm(site.distance[1])} mm`, t('Working distance', '工作距离')];
  if (site.speed) return [`${site.speed} m/s`, t('Speed, max.', '最大速度')];
  return null;
}

function blocks(t, tool, pic, art) {
  const s = tool.spec, e = tool.entry, site = s.site || {}, held = tool.held, name = t.of(e.name || s.label), out = [];
  const x = held ? [0, 2, 1].map((i) => size(s)[i]) : size(s);          /* on the sheet of A4: width, depth, height */
  const com = s.com ? mm(s.com[2]) : 0, at = !held && site.at ? mm(site.at[2]) : 0, level = s.level === undefined ? e.level : s.level, from = face(t, tool);
  const base = held ? t('Lumi, plugged into Basalt', 'Lumi，插在 Basalt 上') : 'Basalt', by = provider(t, e.by);
  const acts = s.act || [], obs = s.obs || [];
  const means = (o, list) => (t.zh ? (o.label && o.label.zh) || list[o.name] || '' : words(o.name));
  const actName = (a) => (t.zh && means(a, SETS) ? `${esc(means(a, SETS))} ${mono(a.name)}` : mono(a.name));
  const sep = t(', ', '，'), list = t(', ', '、');

  /* name and identity */
  out.push(`<section class="blk title">
    <p class="title__kind">ToolPlace${tool.kind ? ` · ${esc(t.of(tool.kind))}` : ''}</p>
    <h1>${esc(name)}</h1>${e.does ? `
    <p class="title__does">${esc(t.of(e.does).replace(/[.。]$/, ''))}</p>` : ''}
    <dl class="ident">${[
    e.no && [t('Item no.', '编号'), mono(e.no)],
    e.revision && [t('Revision', '版本'), t(`${e.revision}, ${day(t, e.changed)}`, `第 ${e.revision} 版，${day(t, e.changed)}`)],
    STATUS[e.status] && [t('Status', '状态'), t(...STATUS[e.status])],
    LEVELS[level] && [t('Level', '等级'), t(`${LEVELS[level][0]} · Level ${level}`, `${LEVELS[level][1]} · ${level} 级`)],
    [t('Base', '底座'), base],
    by && [t('Provider', '提供方'), by, 'wide']].filter(Boolean).map(([a, b, c]) => `<div${c ? ` class="ident__${c}"` : ''}><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${tool.made ? `
    <p class="note">${t('The design and its figures come from the provider. Xilume has not run this tool on an arm.', '设计和数据由提供方给出，熙联迈没有在机械臂上运行过这把工具')}</p>` : ''}</section>`);

  /* picture and key figures */
  const third = firstLimit(t, site);
  const how = held ? tool.entry.from === 'scan' ? t('Size on the sheet of A4, from the scan, approximate', '平放在 A4 纸上的尺寸，由扫描量出，数值粗略') : t('Size on the sheet of A4', '平放在 A4 纸上的尺寸')
    : tool.made ? t('Size, without the tool module', '尺寸，不含工具模块') : t('Size, with the tool module', '尺寸，含工具模块');
  const facts = [s.mass !== undefined && [`${s.mass} kg`, t('Mass', '质量')], [`${x[0]} × ${x[1]} × ${x[2]} mm`, how], third].filter(Boolean);
  const hazard = t.of(s.hazards) ? t.of(s.hazards).replace(/\.$/, '') + (s.residual ? t('. ', '。') + t.of(s.residual).replace(/\.$/, '') : '') : '';
  const key = kv([
    com > 0 && [t('Centre of mass', '质心'), t(`${com} mm from ${from}`, `距${from} ${com} mm`)],
    held && e.grip && [t('Grip', '夹持位置'), esc(t.of(e.grip))],
    held ? e.working && [t('Working part', '工作部位'), esc(t.of(e.working)) + (s.reach ? t(`, ${s.reach} mm from the grip`, `，距夹持位置 ${s.reach} mm`) : '')]
      : site.name && [t('Working part', '工作部位'), esc(part(t, site)) + (at ? t(`, ${site.size && site.kind === 'edge' ? 'centre ' : ''}${at} mm from ${from}`, `，${site.size && site.kind === 'edge' ? '中心' : ''}距${from} ${at} mm`) : '')],
    [t('Mount', '接口'), t(`${base}. Press, twist 40°, lift`, `${base}。按下，旋转 40°，抬起`)],
    [t('Supply', '供电'), level > 0 ? t('24 V DC from Basalt, ', '由 Basalt 提供 24 V 直流，') + (s.amps ? t(`the tool draws up to ${s.amps} A`, `这把工具最大用 ${s.amps} A`) : t('which gives a tool up to 3 A', '最大 3 A')) : t('None', '不用电')],
    acts.length && [t('Controls', '控制项'), acts.map((a) => `${actName(a)}${sep}${a.kind === 'switch' ? a.labels.map((l) => (t.zh ? STATES[l] || l : l)).join(t(' or ', '或')) : `${range(a)} ${a.unit || ''}`.trim()}`).join(t('; ', '；'))],
    hazard && [t('Main hazards', '主要危险'), esc(hazard)]].map((r) => r && [r[0], nb(r[1])]));
  out.push(`<section class="blk lead${pic ? '' : ' lead--plain'}">${pic ? `<figure class="cover"><img src="${pic}" width="720" height="720" alt="${esc(t.of(e.alt) || name)}"></figure>` : ''}
    <div>${h2(t('Key figures', '主要参数'))}<ul class="facts">${facts.map(([a, b]) => `<li><b>${nb(a)}</b><span>${b}</span></li>`).join('')}</ul>${key}</div></section>`);

  /* the drawing */
  const d = drawing(t, tool, art);
  out.push(`<section class="blk">${h2(t('Dimensions', '外形尺寸'), t(`Millimetres · scale 1:${d.scale}`, `单位 mm · 比例 1:${d.scale}`))}<div class="dwg">${d.svg}${d.legend}</div></section>`);

  /* limits */
  const where = site.name ? esc(partName(t, site)) : t('working part', '工作部位'), rows = [];
  if (site.press) rows.push({ name: t('Press force', '下压力'), cond: t(`on the ${where}`, `作用在${where}上`), min: site.press[0] || undefined, max: site.press[1], unit: 'N' });
  if (site.distance) rows.push({ name: t('Working distance', '工作距离'), cond: t(`${where} to the work`, `${where}到工件`), min: mm(site.distance[0]), max: mm(site.distance[1]), unit: 'mm' });
  if (site.speed) rows.push({ name: t('Speed', '移动速度'), cond: t('along the work', '沿工件移动'), max: site.speed, unit: 'm/s' });
  if (site.dwell) rows.push({ name: t('Time on one spot', '单点停留时间'), cond: t(`${where} in one place`, `${where}停在同一位置`), max: site.dwell, unit: 's' });
  if (rows.length) {
    out.push(`<section class="blk">${h2(t('Limits', '使用限值'), t('Never go beyond these', '任何时候都不得超出'))}${grid([
      { key: 'name', head: t('Parameter', '参数'), cls: 'name' }, { key: 'cond', head: t('Condition', '条件') }, { key: 'min', head: t('Min.', '最小值'), num: true }, { key: 'typ', head: t('Typ.', '典型值'), num: true },
      { key: 'max', head: t('Max.', '最大值'), num: true }, { key: 'unit', head: t('Unit', '单位'), cls: 'u' }], rows)}${site.press ? `
      <p class="note">${nb(press(t, site.press)[1])}</p>` : ''}</section>`);
  }

  /* what the mount gives the tool, and what is dangerous */
  const supply = level > 0 ? `<div>${h2(t('Supply at the mount', '接口供电'), t('Provided by Basalt', '由 Basalt 提供'))}${grid([
    { key: 'name', head: t('Parameter', '参数'), cls: 'name' }, { key: 'nom', head: t('Nom.', '标称值'), num: true }, { key: 'max', head: t('Max.', '最大值'), num: true }, { key: 'unit', head: t('Unit', '单位'), cls: 'u' }], [
    { name: t('Supply voltage', '供电电压'), nom: 24, unit: t('V DC', 'V 直流') }, { name: t('Supply current', '供电电流'), max: 3, unit: 'A' }, { name: t('Supply power', '供电功率'), max: 72, unit: 'W' },
    ...(s.amps ? [{ name: t('Drawn by this tool', '这把工具用电'), max: s.amps, unit: 'A' }] : []),
    { name: t('Logic supply', '逻辑电源'), nom: 5, unit: 'V' }, { name: t('CAN bit rate', 'CAN 速率'), nom: 1, unit: 'Mbit/s' }])}
    <p class="note">${t('Through 10 contact pads on the tool, which meet 10 spring contacts on Basalt. Ground connects first; power follows once the tool is seated.', '经工具上的 10 个触点与 Basalt 的 10 个弹簧触点连接。接地先接通，工具到位后再供电')}</p></div>` : '';
  const risk = t(`The limits protect the tool and the work, not the people near it. ${acts.length ? 'A control at its off value does not make the tool safe. ' : ''}Whoever sets up the robot does the risk assessment for the whole cell.`, `这些限值保护的是工具和工件，不保护旁边的人。${acts.length ? '控制项回到关闭值，不代表工具此时安全。' : ''}整个工位的风险评估由负责安装调试的人来做`);
  const clauses = (v) => (v.includes('，') ? esc(v).split(/(?<=，)/).map((x) => `<span>${x}</span>`).join('') : esc(v));          /* a Chinese line breaks at a comma and not inside a word */
  const danger = t.of(s.hazards) ? `<div>${h2(t('Hazards', '危险'))}${kv([
    [t('While it works', '工作时'), esc(t.of(s.hazards).replace(/\.$/, ''))],
    s.residual && [t('After it is off', '关闭之后'), clauses(t.of(s.residual).replace(/\.$/, ''))]], 'kv haz')}
    <p class="note">${risk}</p></div>` : '';
  const power = supply || danger ? `<section class="blk ${supply && danger ? 'cols cols--wide-left' : ''}">${supply}${danger}</section>` : '';

  /* what the robot sends and what comes back */
  if (acts.length) {
    out.push(`<section class="blk">${h2(t('Controls', '控制项'), t('What the robot sends', '机器人发送'))}${grid([
      { key: 'name', head: t('Name', '名称'), cls: 'name' }, { key: 'means', head: t('Meaning', '含义') }, { key: 'type', head: t('Type', '类型') }, { key: 'values', head: t('Values', '取值') },
      { key: 'unit', head: t('Unit', '单位'), cls: 'u' }, { key: 'off', head: t('Off value', '关闭值') }],
    acts.map((a) => ({ name: mono(a.name), means: esc(means(a, SETS)), type: a.kind === 'switch' ? t('Switch', '开关量') : t('Level', '连续量'),
      values: a.kind === 'switch' ? a.labels.map((l) => state(t, l)).join(t(' or ', ' 或 ')) : range(a), unit: a.unit && esc(a.unit), off: a.kind === 'switch' ? state(t, a.labels[0]) : String(a.min === undefined ? 0 : a.min) })))}</section>`);
  }
  if (obs.length) {
    const kinds = { state: t('State', '状态'), timer: t('Timer', '计时'), follow: t('Number', '数值'), fixed: t('Number', '数值') };
    out.push(`<section class="blk">${h2(t('Readings', '读数'), t('What the tool returns', '工具返回'))}${grid([
      { key: 'name', head: t('Name', '名称'), cls: 'name' }, { key: 'means', head: t('Meaning', '含义') }, { key: 'type', head: t('Type', '类型') }, { key: 'of', head: t('Belongs to', '对应控制项') },
      { key: 'values', head: t('Values', '取值') }, { key: 'unit', head: t('Unit', '单位'), cls: 'u' }],
    obs.map((o) => ({ name: mono(o.name), means: READS[o.name] ? t(...READS[o.name]) : esc(means(o, {})), type: kinds[o.kind] || (o.unit ? kinds.fixed : ''), of: o.of ? mono(o.of) : '',
      values: o.labels ? o.labels.map((l) => state(t, l)).join(t(' or ', ' 或 ')) : o.max !== undefined ? `0–${o.max}` : '', unit: o.unit && esc(o.unit) })))}</section>`);
  }

  if (power) out.push(power);

  /* how it goes on the arm, how it is used */
  const mount = `<div>${h2(t('Mounting', '安装'))}
    <p>${held ? t('Lumi clamps the tool and goes on Basalt, the base on the flange of the arm.', 'Lumi 夹住工具，再装到 Basalt 上，Basalt 是固定在机械臂法兰上的底座')
    : t('The tool goes on Basalt, the base on the flange of the arm. A tool change needs no screws and no cable.', '工具装在 Basalt 上，Basalt 是固定在机械臂法兰上的底座。换工具不用拧螺丝，也不用插线')}</p>
    <ol class="steps">${held ? `<li><b>${t('Clamp.', '夹住')}</b> ${t('Clamp the tool in Lumi at the grip.', '在夹持位置把工具夹在 Lumi 里')}</li>` : ''}<li><b>${t('Press.', '按下')}</b> ${t(`Line Basalt up with ${held ? 'Lumi' : 'the tool'} and press them together.`, `把 Basalt 对准${held ? ' Lumi ' : '工具'}压紧`)}</li><li><b>${t('Twist 40°.', '旋转 40°')}</b> ${t(`The ramps pull ${held ? 'Lumi' : 'the tool'} in and lock it.`, `斜面把${held ? ' Lumi ' : '工具'}拉紧并锁住`)}</li><li><b>${t('Lift.', '抬起')}</b> ${t('The tool is now on the arm.', '工具已经装在机械臂上')}</li></ol>
    <p class="note">${nb((s.mass === undefined ? t('Load on the arm: the mass of this tool is not given. ', '机械臂负载：这把工具的质量还没有给出，') : t(`Load on the arm: ${s.mass} kg for the tool alone. `, `机械臂负载：工具本身 ${s.mass} kg，`))
    + t(`${held ? 'Lumi, Basalt' : 'Basalt'} and the workpiece add to it. Makers of robot arms publish payload for a load close to the flange; for a long tool, check the load diagram in the manual of the arm.`,
    `${held ? 'Lumi、Basalt' : 'Basalt'} 和工件的重量要另外加上。机械臂厂商公布的负载，按重物靠近法兰计算，工具较长时请对照机械臂手册里的负载图`))}</p></div>`;
  const lines = (v) => (Array.isArray(t.of(v)) ? t.of(v) : t.of(v) ? [t.of(v)] : []);
  const use = lines(e.use), avoid = lines(e.avoid), done = lines(e.done), wrong = lines(e.fail);
  const using = use.length || avoid.length || done.length || wrong.length ? `<div>${h2(t('How to use it', '怎么用'))}${use.length ? `
    <ol class="steps">${use.map((l) => `<li>${nb(esc(l))}</li>`).join('')}</ol>` : ''}${avoid.length ? `
    <h3>${t('What to avoid', '不能做什么')}</h3><ul class="dash">${avoid.map((l) => `<li>${nb(esc(l))}</li>`).join('')}</ul>` : ''}${done.length ? `
    <h3>${t('Done when', '怎样算完成')}</h3><p>${nb(esc(done.join(' ')))}</p>` : ''}${wrong.length ? `
    <h3>${t('If it fails', '出错时怎么办')}</h3><p>${nb(esc(wrong.join(' ')))}</p>` : ''}</div>` : '';
  const short = !using && !s.card;          /* so little to say that the addresses stand beside it, and the sheet is one page */
  if (!short) out.push(`<section class="blk ${using ? 'cols' : ''}">${mount}${using}</section>`);

  /* the six lines, word for word */
  if (s.card) {
    const bytes = CARD.reduce((sum, k) => sum + Buffer.byteLength(s.card[k] || ''), 0);
    out.push(`<section class="blk">${h2(t('Tool card', '工具卡'), t(`As the robot reads it · ${bytes} of 512 bytes`, `机器人读到的原文 · ${bytes} / 512 字节`))}
      <dl class="card" lang="en">${CARD.filter((k) => s.card[k]).map((k) => `<div><dt>${k}</dt><dd>${esc(s.card[k])}</dd></div>`).join('')}</dl>
      <p class="note">${t('These lines belong to the description stored in the tool. They are written in English to ToolIF 1.0, an open protocol. When the tool is attached, the robot reads the description and builds the controls and readings from it.', '这几行文字属于工具里保存的描述，按开放协议 ToolIF 1.0 用英文书写。工具装上后，机器人读取这份描述，并按它生成控制项和读数')}</p></section>`);
  }

  /* where the rest is */
  const here = `${SITE}${t.p}/toolplace/${tool.slug}/`, plain = `${SITE}/toolplace/${tool.slug}/`;
  const link = (url) => `<a class="mono" href="${esc(url)}">${esc(url.replace('https://', '').replace(/\/$/, ''))}</a>`;
  const say = short ? () => '' : t, data = tool.key || tool.made, licence = tool.made && e.licence, text = licence && licence.name && (licence.url ? `<a href="${esc(licence.url)}">${esc(licence.name)}</a>` : esc(licence.name));
  const files = `${h2(t('Files and addresses', '文件与地址'))}${kv([
    [t('Product page', '商品页'), link(here)],
    licence && [t('Licence', '许可'), esc(t.of(licence)) + (text ? `<br>${text}` : '')],
    tool.made && e.design && [t('Design files', '设计文件'), link(e.design)],
    data && [t('Description file', '描述文件'), `${link(plain + 'tool.json')}${say(' · ToolIF, JSON', ' · ToolIF，JSON')}`],
    data && [t('Shape file', '外形文件'), `${link(plain + 'shape.ply')}${say(' · PLY, points on the surface, in metres', ' · PLY，工具表面的点，单位为米')}`],
    [t('Data sheet', '数据手册'), `${link(here + 'datasheet.pdf')}${say(' · PDF, this document', ' · PDF，即本文件')}`],
    [t('Contact', '联系我们'), `<a class="mono" href="mailto:contact@xilume.co">contact@xilume.co</a>`]], 'kv files')}
    <p class="note">${e.revision ? t(`Revision ${e.revision}, ${day(t, e.changed)}. `, `第 ${e.revision} 版，${day(t, e.changed)}。`) : ''}${e.changes ? esc(t.of(e.changes)) + t(' ', '') : ''}${t('The revision goes up whenever a figure of this tool changes. The addresses stay the same.', '工具的任何一项数据有变化，版本号就加一，地址保持不变')}</p>`;
  out.push(short ? `<section class="blk cols">${mount}<div>${files}</div></section>` : `<section class="blk">${files}</section>`);
  let n = 0;          /* sections are numbered as they come on the paper */
  return { html: out.join('\n').replace(/<h2><i><\/i>/g, () => `<h2><i>${++n}</i>`), alt: d.alt };
}

/* ------------------------------------------------------------------ the drawing: two views in projection, dimensioned from the mount face
   Paper millimetres throughout. art: for each view the visible edges of the solid (see linework). */
const E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const neg = (a) => a.map((v) => -v), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const SCALES = [1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 10, 12, 15, 20];
const WIDE = 176, HIGH = 70, PITCH = 5, GAP = 15;

/* the two views of a tool. A long tool lies with the mount face at the left; a wide one hangs, mount face on top.
   The second view looks along the first one's horizontal axis and stands to its right. */
function views({ spec, held }) {
  if (held) return { lying: true, T: 2, O: 1, main: { r: E[0], d: E[2], w: E[1] }, end: { r: neg(E[1]), d: E[2], w: E[0] } };          /* lying on the sheet: from above, and from its right end */
  const d = size(spec), T = d[1] >= d[0] ? 1 : 0, lying = d[2] >= d[T];
  const h = lying ? E[2] : E[T], v = lying ? E[T] : E[2];
  return { lying, T, O: 1 - T, main: { r: h, d: v, w: cross(h, neg(v)) }, end: { r: cross(neg(v), h), d: v, w: h } };
}

function drawing(t, tool, art) {
  const s = tool.spec, site = s.site || {}, held = tool.held, V = views(tool), d = size(s), lo = s.bbox[0].map((v) => v * 1000), hi = s.bbox[1].map((v) => v * 1000);
  const pt = (p) => p.map((v) => v * 1000), com = s.com ? pt(s.com) : null, at = site.at ? pt(site.at) : null, grip = held && s.grip ? pt(s.grip) : null, f = (v) => +v.toFixed(2);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]);
  const box = (view) => { const u = corners.map((c) => dot(c, view.r)), v = corners.map((c) => dot(c, view.d)); return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)]; };
  const A = box(V.main), B = box(V.end), lineA = art ? art[0].box : A, lineB = art ? art[1].box : B;
  const outA = [Math.min(A[0], lineA[0]), Math.min(A[1], lineA[1]), Math.max(A[2], lineA[2]), Math.max(A[3], lineA[3])];
  const outB = [Math.min(B[0], lineB[0]), Math.min(B[1], lineB[1]), Math.max(B[2], lineB[2]), Math.max(B[3], lineB[3])];

  /* the working part as points in space: one, two (an edge along z) or four (a face across z) */
  const half = (site.size || []).map((v) => v * 500);
  const work = !at ? [] : site.kind === 'edge' && half.length ? [[at[0], at[1], at[2] - half[0]], [at[0], at[1], at[2] + half[0]]]
    : site.kind === 'plane' && half.length === 2 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [at[0] + a * half[0], at[1] + b * half[1], at[2]]) : [at];

  /* sizes along the tool, all from the mount face: centre of mass, working part, far end */
  const zs = [...new Set([com, at, hi].filter(Boolean).map((p) => Math.round(p[2])))].filter((z) => z > 0).sort((a, b) => a - b);
  const span = (view) => { if (!at) return null; const u = work.map((p) => dot(p, view.r)), v = work.map((p) => dot(p, view.d)); return { u: [Math.min(...u), Math.max(...u)], v: [Math.min(...v), Math.max(...v)] }; };
  const wa = span(V.main), wb = span(V.end);

  /* rows of sizes under the first view, and columns left of it */
  const under = [], beside = [];
  if (held) under.push([A[0], A[2]]);
  else if (V.lying) {
    for (const z of zs) under.push([0, z]);
    if (wa && wa.u[1] - wa.u[0] > 0.5) under.push([wa.u[0], wa.u[1]]);
  } else {
    for (const z of zs) beside.push([0, z]);
    if (wa && wa.u[1] - wa.u[0] > 0.5 && Math.round(wa.u[1] - wa.u[0]) !== d[V.T]) under.push([wa.u[0], wa.u[1]]);
    under.push([A[0], A[2]]);
  }
  const underB = [];
  if (wb && wb.u[1] - wb.u[0] > 0.5 && Math.round(wb.u[1] - wb.u[0]) !== Math.round(B[2] - B[0]) && !V.lying) underB.push([wb.u[0], wb.u[1]]);
  underB.push([B[0], B[2]]);
  const place = (list) => {          /* the shortest size nearest to the tool; two sizes share a row when they do not meet */
    const rows = [];
    for (const one of list.slice().sort((p, q) => (p[1] - p[0]) - (q[1] - q[0]))) {
      const row = rows.find((r) => r.every((o) => one[0] >= o[1] || one[1] <= o[0]));
      if (row) row.push(one); else rows.push([one]);
    }
    return rows;
  };
  const rowsA = place(under), rowsB = place(underB), colsA = place(beside);
  const padL = (V.lying ? 3 : 4 + colsA.length * PITCH), padR = V.lying ? 9 : 3, padT = V.lying ? 4.5 : 4, padB = 3.5 + Math.max(rowsA.length, rowsB.length) * PITCH;

  const need = (k) => [padL + (outA[2] - outA[0]) / k + GAP + (outB[2] - outB[0]) / k + padR, padT + (outA[3] - outA[1]) / k + padB];
  const k = SCALES.find((c) => { const [w, h] = need(c); return w <= WIDE && h <= (held ? 60 : HIGH); }) || SCALES[SCALES.length - 1];
  const [W, H] = need(k).map((v) => Math.ceil(v));
  const ax = padL - outA[0] / k, ay = padT - outA[1] / k, bx = padL + (outA[2] - outA[0]) / k + GAP - outB[0] / k;
  const PA = (u, v) => [ax + u / k, ay + v / k], PB = (u, v) => [bx + u / k, ay + v / k];
  const o = [];

  /* the solid */
  const poly = (list, P, cls) => { if (list.length) o.push(`<path class="${cls}" d="${list.map((l) => 'M' + l.reduce((q, v, i) => (i % 2 ? q : q.concat(P(v, l[i + 1]).map(f).join(' '))), []).join('L')).join('')}"/>`); };
  const frame = (b, P) => { const [x0, y0] = P(b[0], b[1]), [x1, y1] = P(b[2], b[3]); o.push(`<path class="i" d="M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z"/>`); };
  if (art) { poly(art[0].thin, PA, 'i'); poly(art[0].thick, PA, 'o'); poly(art[1].thin, PB, 'i'); poly(art[1].thick, PB, 'o'); } else { frame(A, PA); frame(B, PB); }

  /* centre lines: the axis of the mount */
  const line = (cls, x0, y0, x1, y1) => o.push(`<path class="${cls}" d="M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}"/>`);
  const [mx, my] = PA(0, 0), [ex, ey] = PB(0, 0), [a0x, a0y] = PA(outA[0], outA[1]), [a1x, a1y] = PA(outA[2], outA[3]), [b0x, b0y] = PB(outB[0], outB[1]), [b1x, b1y] = PB(outB[2], outB[3]);
  if (!held && V.lying) line('c', a0x - 2.5, my, a1x + 2.5, my); else if (!held) line('c', mx, a0y - 2.5, mx, a1y + 2.5);
  if (!held) line('c', ex, b0y - 2.5, ex, b1y + 2.5);
  if (!held && V.lying) line('c', b0x - 2.5, ey, b1x + 2.5, ey);

  /* sizes */
  const tip = (x, y, turn) => o.push(`<path class="a" d="M0 0L-2.3 0.42L-2.3-0.42Z" transform="translate(${f(x)} ${f(y)}) rotate(${turn})"/>`);
  const label = (x, y, value, turned) => o.push(`<text x="${f(x)}" y="${f(y)}"${turned ? ` transform="rotate(-90 ${f(x)} ${f(y)})"` : ''}>${value}</text>`);
  const across = (x0, x1, y, value, at) => {          /* a size between two upright lines; at: where the figure stands, if not in the middle */
    const tight = x1 - x0 < 7.5;
    line('d', tight ? x0 - 3.6 : x0, y, tight ? x1 + 3.6 : x1, y);
    tip(x0, y, tight ? 0 : 180); tip(x1, y, tight ? 180 : 0);
    label(tight ? x1 + 3.6 + 2.6 : at === undefined ? (x0 + x1) / 2 : at, tight ? y + 0.9 : y - 0.85, value);
  };
  const down = (y0, y1, x, value) => {
    const tight = y1 - y0 < 7.5;
    line('d', x, tight ? y0 - 3.6 : y0, x, tight ? y1 + 3.6 : y1);
    tip(x, y0, tight ? 90 : 270); tip(x, y1, tight ? 270 : 90);
    label(x - 0.85, (y0 + y1) / 2, value, true);
  };
  const baseY = a1y + 3.5, rowY = (i) => baseY + (i + 0.62) * PITCH, colX = (i) => a0x - 4 - (i + 0.38) * PITCH;
  const ends = new Map();          /* how far each upright line has to reach */
  const reach = (x, from, to) => { const key = f(x), had = ends.get(key); ends.set(key, had ? [Math.min(had[0], from), Math.max(had[1], to)] : [from, to]); };
  const lowest = (x, P, lines) => {          /* where the solid ends under an upright line: the line starts just below it */
    let y = null;
    for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) {
      const [x0, y0] = P(l[i], l[i + 1]), [x1, y1] = P(l[i + 2], l[i + 3]);
      if (Math.min(x0, x1) - 0.05 <= x && x <= Math.max(x0, x1) + 0.05) { const yy = Math.abs(x1 - x0) < 1e-6 ? Math.max(y0, y1) : y0 + (y1 - y0) * (x - x0) / (x1 - x0); if (y === null || yy > y) y = yy; }
    }
    return y;
  };
  const rowsOf = (rows, P, lines, y0) => rows.forEach((row, i) => row.forEach(([a, b]) => {
    const xa = P(a, 0)[0], xb = P(b, 0)[0], value = Math.round(b - a), room = String(value).length * 0.8 + 1.2;
    /* the upright lines of the sizes further out pass through this row: the figure keeps clear of them */
    const passing = rows.slice(i + 1).flat().flatMap(([c, e]) => [P(c, 0)[0], P(e, 0)[0]]);
    const spot = [1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4].map((q) => xa + (xb - xa) * q).find((x) => passing.every((v) => Math.abs(v - x) > room));
    across(xa, xb, rowY(i), value, spot);
    for (const x of [xa, xb]) { const from = lines ? lowest(x, P, lines) : null; reach(x, (from === null ? y0 : from) + 0.9, rowY(i) + 1.1); }
  }));
  rowsOf(rowsA, PA, art && art[0].thick.concat(art[0].thin), a1y);
  rowsOf(rowsB, PB, art && art[1].thick.concat(art[1].thin), b1y);
  if (V.lying && !held) reach(mx, a0y - 2.5, rowY(Math.max(0, rowsA.findIndex((r) => r.some((p) => p[0] === 0)))) + 1.1);          /* the mount face is where the sizes start */
  for (const [x, [from, to]] of ends) line('d', x, from, x, to);
  if (V.lying) {          /* height of the tool, at the right of the second view */
    const x = b1x + 5;
    down(b0y + (B[1] - outB[1]) / k, b1y - (outB[3] - B[3]) / k, x, d[V.T]);
    for (const y of [PB(0, B[1])[1], PB(0, B[3])[1]]) line('d', b1x + 0.9, y, x + 1.1, y);
  } else {
    colsA.forEach((col, i) => col.forEach(([a, b]) => {
      const ya = PA(0, a)[1], yb = PA(0, b)[1];
      down(ya, yb, colX(i), Math.round(b - a));
      for (const y of [ya, yb]) line('d', colX(i) - 1.1, y, y === ya ? a1x + 2.5 : a0x - 0.9, y);
    }));
  }

  /* the working part: a chain line just outside it, or a dot */
  const mark = (P, w, c) => {
    const [x0, y0] = P(w.u[0], w.v[0]), [x1, y1] = P(w.u[1], w.v[1]), [cx, cy] = P(c[0], c[1]);
    if (x1 - x0 < 0.3 && y1 - y0 < 0.3) return o.push(`<circle class="wp" cx="${f(x0)}" cy="${f(y0)}" r="0.95"/>`);
    if (x1 - x0 >= 0.3 && y1 - y0 >= 0.3) return null;          /* seen face on */
    if (y1 - y0 < 0.3) { const y = y0 + (y0 >= cy ? 1.1 : -1.1); line('w', x0, y, x1, y); } else { const x = x0 + (x0 >= cx ? 1.1 : -1.1); line('w', x, y0, x, y1); }
    return null;
  };
  if (grip && at) { line('w', ...PA(dot(grip, V.main.r), dot(grip, V.main.d)), ...PA(dot(at, V.main.r), dot(at, V.main.d))); }          /* what the robot counts: from the grip to the working part */
  if (grip) for (const [P, view] of [[PA, V.main], [PB, V.end]]) { const [gx, gy] = P(dot(grip, view.r), dot(grip, view.d)); o.push(`<circle class="gp" cx="${f(gx)}" cy="${f(gy)}" r="1.2"/>`); }
  if (wa) mark(PA, wa, [(A[0] + A[2]) / 2, (A[1] + A[3]) / 2]);
  if (wb) mark(PB, wb, [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2]);

  /* centre of mass: the usual sign */
  const mass = (x, y, r = 1.5) => `<circle class="g" cx="${f(x)}" cy="${f(y)}" r="${r}"/><path class="gf" d="M${f(x)} ${f(y)}V${f(y - r)}A${r} ${r} 0 0 1 ${f(x + r)} ${f(y)}ZM${f(x)} ${f(y)}V${f(y + r)}A${r} ${r} 0 0 1 ${f(x - r)} ${f(y)}Z"/>`;
  if (com) o.push(mass(...PA(dot(com, V.main.r), dot(com, V.main.d))), mass(...PB(dot(com, V.end.r), dot(com, V.end.d))));

  const name = t.of(tool.entry.name || s.label);
  const from = face(t, tool), seen = held ? [d[0], d[2], d[1]] : d, places = [com && t(`centre of mass ${Math.round(com[2])} mm`, `质心距${from} ${Math.round(com[2])} mm`), !held && at && t(`working part ${Math.round(at[2])} mm`, `工作部位距${from} ${Math.round(at[2])} mm`)].filter(Boolean);
  const alt = held ? t(`${name}, drawn from above and from its right end, lying on the sheet of A4: ${seen.join(' × ')} mm.`, `${name}平放在 A4 纸上的俯视图和右端视图：${seen.join(' × ')} mm`)
    : t(`${name}, drawn from the side and from one end: ${seen.join(' × ')} mm.${places.length ? ` ${cap(places.join(' and '))} from ${from}.` : ''}`, `${name}的侧视图和端视图：${[`${seen.join(' × ')} mm`, ...places].join('，')}`);
  const swatch = (inner, w = 7) => `<svg viewBox="0 0 ${w} 3.4" width="${w}mm" height="3.4mm" aria-hidden="true">${inner}</svg>`;
  const what = held ? '' : site.name ? t(': ', '：') + nb(esc(part(t, site))).replace(/^./, (c) => (t.zh ? c : c.toLowerCase())) : '';
  const legend = `<p class="legend">
    <span>${held ? t('Seen from above and from the right end, lying on the sheet of A4', '平放在 A4 纸上，从上方和右端看')
    : swatch('<path class="d" d="M0.2 1.7H6.8"/><path class="a" d="M0 0L-2.3 0.42L-2.3-0.42Z" transform="translate(6.8 1.7)"/><path class="d" d="M0.2 0.2V3.2"/>') + t(`Sizes start at ${from}, along Z`, `尺寸从${from}算起，沿 Z 轴`)}</span>${com ? `
    <span>${swatch(mass(1.7, 1.7), 3.4)}${t('Centre of mass', '质心')}</span>` : ''}${grip ? `
    <span>${swatch('<circle class="gp" cx="1.7" cy="1.7" r="1.2"/>', 3.4)}${t('Grip', '夹持位置')}</span>` : ''}${at ? `
    <span>${swatch(work.length > 1 ? '<path class="w" d="M0.2 1.7H6.8"/>' : '<circle class="wp" cx="1.7" cy="1.7" r="0.95"/>', work.length > 1 ? 7 : 3.4)}${t('Working part', '工作部位')}${what}${held && s.reach ? nb(t(`, ${s.reach} mm from the grip`, `，距夹持位置 ${s.reach} mm`)) : ''}</span>` : ''}</p>`;
  return { scale: k, alt, legend, svg: `<svg viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" role="img" aria-label="${esc(alt)}">${o.join('')}</svg>` };
}

/* ------------------------------------------------------------------ the model of a tool as triangles, millimetres, in the frame of its figures
   A tool on the sheet of A4 lies in its model as its figures count. The model of an electric tool stands on the drawn tool module; "part" in the
   extras of the file says where the part of the provider is: turn (rows of the rotation) and at (its origin), as scripts/scan/bring.mjs writes them.
   The drawing shows the part alone, as its size does. null: the file does not say it. */
function model(tool) {
  const file = !tool.key && modelPath(tool.slug);
  if (!file) return null;
  const raw = fs.readFileSync(file), length = raw.readUInt32LE(12), j = JSON.parse(raw.toString('utf8', 20, 20 + length)), bin = 28 + length, part = (j.extras || {}).part;
  if (!tool.held && !part) return null;
  const numbers = (k) => { const a = j.accessors[k], v = j.bufferViews[a.bufferView], n = a.type === 'VEC3' ? 3 : 1, [w, read] = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'], 5121: [1, 'readUInt8'] }[a.componentType], step = v.byteStride || n * w, from = bin + (v.byteOffset || 0) + (a.byteOffset || 0);
    return Array.from({ length: a.count * n }, (_, i) => raw[read](from + Math.floor(i / n) * step + (i % n) * w)); };
  const place = (p) => { if (tool.held) return p; const q = p.map((v, i) => v - part.at[i]); return [0, 1, 2].map((c) => part.turn[c] * q[0] + part.turn[3 + c] * q[1] + part.turn[6 + c] * q[2]); };
  const out = [];
  for (const mesh of j.meshes) for (const one of mesh.primitives) {
    const at = numbers(one.attributes.POSITION), order = numbers(one.indices), flat = [];
    for (let i = 0; i < order.length; i += 3) {
      const three = [0, 1, 2].map((k) => place(at.slice(order[i + k] * 3, order[i + k] * 3 + 3)));
      if (!tool.held && three.every((p) => p[2] < 1e-5)) continue;          /* the tool module, and the face of the part on it */
      for (const p of three) for (const v of p) flat.push(+(v * 1000).toFixed(3));
    }
    if (flat.length) out.push(flat);
  }
  return out.length ? out : null;
}

/* ------------------------------------------------------------------ the outline of a tool from the points of its shape file
   For a tool with neither a solid nor a model that can be drawn. Each view of the points becomes a picture: a disc on every point, wide enough to meet its
   neighbours, then the same width taken off again all round. The rim of that picture is the outline, with its holes. */
function readPoints(file) {
  const raw = fs.readFileSync(file), end = raw.indexOf('end_header'), head = raw.toString('latin1', 0, end).split(/\r?\n/), start = raw.indexOf(10, end) + 1;
  const READ = { char: [1, 'readInt8'], int8: [1, 'readInt8'], uchar: [1, 'readUInt8'], uint8: [1, 'readUInt8'], short: [2, 'readInt16LE'], int16: [2, 'readInt16LE'], ushort: [2, 'readUInt16LE'], uint16: [2, 'readUInt16LE'],
    int: [4, 'readInt32LE'], int32: [4, 'readInt32LE'], uint: [4, 'readUInt32LE'], uint32: [4, 'readUInt32LE'], float: [4, 'readFloatLE'], float32: [4, 'readFloatLE'], double: [8, 'readDoubleLE'], float64: [8, 'readDoubleLE'] };
  const props = head.filter((l) => l.startsWith('property ')).map((l) => l.split(/\s+/).slice(1)), at = {}, count = +(/element vertex (\d+)/.exec(head.join('\n')) || [])[1];
  let row = 0;
  for (const [type, name] of props) { at[name] = [row, READ[type][1]]; row += READ[type][0]; }
  return Array.from({ length: count }, (_, i) => ['x', 'y', 'z'].map((k) => raw[at[k][1]](start + i * row + at[k][0]) * 1000));
}

function outline(points, view) {
  const flat = points.map((p) => [dot(p, view.r), dot(p, view.d)]), us = flat.map((p) => p[0]), vs = flat.map((p) => p[1]);
  const u0 = Math.min(...us), v0 = Math.min(...vs), u1 = Math.max(...us), v1 = Math.max(...vs), cell = Math.max(u1 - u0, v1 - v0) / 320;
  /* how far the points lie apart on the surface: the middle one of the ways to the nearest neighbour */
  const near = points.filter((_, i) => i % Math.ceil(points.length / 400) === 0).map((p) => { let best = 1e9; for (const q of points) if (q !== p) { const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (l > 1e-6 && l < best) best = l; } return best; }).sort((a, b) => a - b);
  const R = Math.min(Math.max(near[near.length >> 1] * 4, cell * 2), Math.max(u1 - u0, v1 - v0) / 12), pad = Math.ceil(R / cell) + 4, W = Math.ceil((u1 - u0) / cell) + 2 * pad, H = Math.ceil((v1 - v0) / cell) + 2 * pad;
  const x = (u) => (u - u0) / cell + pad, y = (v) => (v - v0) / cell + pad, r = R / cell;
  const discs = (centres, far, field) => { for (const [cx, cy] of centres) for (let j = Math.max(0, Math.ceil(cy - far)); j <= Math.min(H - 1, cy + far); j++) for (let i = Math.max(0, Math.ceil(cx - far)); i <= Math.min(W - 1, cx + far); i++) { const l = Math.hypot(i - cx, j - cy); if (l < field[j * W + i]) field[j * W + i] = l; } };
  const to = new Float64Array(W * H).fill(1e6), off = new Float64Array(W * H).fill(r + 3), rim = [];
  discs(flat.map(([u, v]) => [x(u), y(v)]), r + 2, to);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {          /* where the discs end, between two cells */
    const a = to[j * W + i] - r;
    for (const [di, dj] of [[1, 0], [0, 1]]) { const b = to[(j + dj) * W + i + di] - r; if (a <= 0 !== b <= 0) { const q = Math.min(1, Math.max(0, a / (a - b))); rim.push([i + di * q, j + dj * q]); } }
  }
  discs(rim, r + 3, off);
  const field = off.map((l, i) => (to[i] <= r ? l - r : -r - l)), at = (i, j) => field[j * W + i];
  /* the line where the field is zero, square by square, joined into rings */
  const next = new Map(), key = (p) => p.map((v) => Math.round(v * 1e4)).join(), add = (p, q) => next.set(key(p), [p, q]);
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], val = c.map(([a, b]) => at(a, b)), out = [], into = [];
    for (let k = 0; k < 4; k++) { const a = val[k], b = val[(k + 1) % 4]; if (a > 0 === b > 0) continue; const [low, high] = a > 0 ? [(k + 1) % 4, k] : [k, (k + 1) % 4], q = val[low] / (val[low] - val[high]), p = [c[low][0] + (c[high][0] - c[low][0]) * q, c[low][1] + (c[high][1] - c[low][1]) * q]; (a > 0 ? out : into).push(p); }
    out.forEach((p, k) => add(p, into[k]));
  }
  const rings = [];
  while (next.size) {
    const [first] = next.keys(), ring = [];
    for (let k = first; next.has(k);) { const [p, q] = next.get(k); next.delete(k); ring.push(p); k = key(q); }
    let area = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; area += (p[0] * q[1] - q[0] * p[1]) / 2; });
    if (ring.length > 8 && Math.abs(area) > r * r * 2) rings.push(ring);
  }
  const lines = rings.map((ring) => {          /* even out the steps of the picture, then drop the points that say nothing */
    const n = ring.length, soft = ring.map((_, i) => [0, 1].map((k) => Array.from({ length: 13 }, (_, o) => o - 6).reduce((sum, o) => sum + ring[(i + o + n) % n][k], 0) / 13)), pts = [...soft, soft[0]], keep = new Uint8Array(n + 1), stack = [[0, n >> 1], [n >> 1, n]];
    keep[0] = keep[n >> 1] = keep[n] = 1;
    while (stack.length) {
      const [a, b] = stack.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy) || 1e-9; let far = 0, where = -1;
      for (let i = a + 1; i < b; i++) { const l = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len; if (l > far) { far = l; where = i; } }
      if (far > 0.35) { keep[where] = 1; stack.push([a, where], [where, b]); }
    }
    return pts.filter((_, i) => keep[i]).flatMap(([i, j]) => [+((i - pad) * cell + u0).toFixed(2), +((j - pad) * cell + v0).toFixed(2)]);
  });
  return { box: [u0, v0, u1, v1], thin: [], thick: lines };
}

/* ------------------------------------------------------------------ in Chrome: the visible edges of a solid, as lines
   Every edge where the surface turns away from the eye, folds, or ends is a candidate. A depth picture of the solid says which
   part of each can be seen. Edges on the outline come back as thick lines, the others as thin ones. Millimetres in the view. */
async function linework({ build, solid, scan, list, res }) {
  const meshes = solid ? solid.map((m) => Float64Array.from(m)) : [], TOL = 0.2, FOLD = Math.cos(28 * Math.PI / 180);
  if (!solid) {
    const THREE = await import('/vendor/three/three.module.min.mjs'), GEO = await import('/stage/geo.mjs');
    if (!GEO[build]) return null;
    const root = GEO[build](null), p = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse((m) => {
      if (!m.isMesh || m.name === 'index') return;          /* printed marks are not part of the shape */
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, a = g.attributes.position, out = new Float64Array(a.count * 3);
      for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); out[i * 3] = p.x * 1000; out[i * 3 + 1] = p.y * 1000; out[i * 3 + 2] = p.z * 1000; }
      meshes.push(out);
    });
  }
  return list.map(({ r, d, w }) => {
    const flat = meshes.map((m) => { const o = new Float64Array(m.length); for (let i = 0; i < m.length; i += 3) { o[i] = m[i] * r[0] + m[i + 1] * r[1] + m[i + 2] * r[2]; o[i + 1] = m[i] * d[0] + m[i + 1] * d[1] + m[i + 2] * d[2]; o[i + 2] = m[i] * w[0] + m[i + 1] * w[1] + m[i + 2] * w[2]; } return o; });
    let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9;
    for (const m of flat) for (let i = 0; i < m.length; i += 3) { u0 = Math.min(u0, m[i]); u1 = Math.max(u1, m[i]); v0 = Math.min(v0, m[i + 1]); v1 = Math.max(v1, m[i + 1]); }
    const ou = u0 - 1, ov = v0 - 1, W = Math.ceil((u1 - u0 + 2) * res), H = Math.ceil((v1 - v0 + 2) * res), deep = new Float32Array(W * H).fill(-1e9);
    /* depth picture: the nearest surface at the middle of every cell */
    for (const m of flat) for (let i = 0; i < m.length; i += 9) {
      const ax = (m[i] - ou) * res, ay = (m[i + 1] - ov) * res, bx = (m[i + 3] - ou) * res, by = (m[i + 4] - ov) * res, cx = (m[i + 6] - ou) * res, cy = (m[i + 7] - ov) * res;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const e0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, e1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, e2 = 1 - e0 - e1;
        if (e0 < -1e-6 || e1 < -1e-6 || e2 < -1e-6) continue;
        const z = e0 * m[i + 2] + e1 * m[i + 5] + e2 * m[i + 8], at = y * W + x;
        if (z > deep[at]) deep[at] = z;
      }
    }
    const seen = (u, v, z) => {          /* not behind everything around it */
      const x = Math.floor((u - ou) * res), y = Math.floor((v - ov) * res);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H || deep[Y * W + X] <= z + TOL) return true; }
      return false;
    };
    const rim = (u, v) => {          /* next to empty paper */
      const x = Math.floor((u - ou) * res), y = Math.floor((v - ov) * res);
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H || deep[Y * W + X] < -1e8) return true; }
      return false;
    };
    const segs = [[], []];          /* thin, thick */
    for (let k = 0; k < flat.length; k++) {
      const m = flat[k], src = meshes[k], ids = new Map(), vert = [], faces = [], edges = new Map();
      const id = (i) => { const key = Math.round(src[i] * 500) + ',' + Math.round(src[i + 1] * 500) + ',' + Math.round(src[i + 2] * 500); let n = ids.get(key); if (n === undefined) { n = vert.length / 3; ids.set(key, n); vert.push(m[i], m[i + 1], m[i + 2]); } return n; };
      for (let i = 0; i < m.length; i += 9) {
        const a = id(i), b = id(i + 3), c = id(i + 6);
        if (a === b || b === c || a === c) continue;
        const ux = src[i + 3] - src[i], uy = src[i + 4] - src[i + 1], uz = src[i + 5] - src[i + 2], vx = src[i + 6] - src[i], vy = src[i + 7] - src[i + 1], vz = src[i + 8] - src[i + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) continue;
        nx /= l; ny /= l; nz /= l;
        const f = faces.length; faces.push([nx, ny, nz, nx * w[0] + ny * w[1] + nz * w[2]]);
        for (const [p, q] of [[a, b], [b, c], [c, a]]) { const key = p < q ? p + ',' + q : q + ',' + p, had = edges.get(key); if (had) had.push(f); else edges.set(key, [f]); }
      }
      for (const [key, fs] of edges) {
        let draw = fs.length !== 2;
        if (!draw) {
          const A = faces[fs[0]], B = faces[fs[1]], fa = A[3] > 1e-4, fb = B[3] > 1e-4;
          draw = fa !== fb || (!scan && fa && fb && A[0] * B[0] + A[1] * B[1] + A[2] * B[2] < FOLD);
        }
        if (!draw) continue;
        const [a, b] = key.split(',').map(Number), ax = vert[a * 3], ay = vert[a * 3 + 1], az = vert[a * 3 + 2], bx = vert[b * 3], by = vert[b * 3 + 1], bz = vert[b * 3 + 2];
        const len = Math.hypot(bx - ax, by - ay);
        if (len < 1e-4) continue;
        const n = Math.max(1, Math.ceil(len * res * 2));
        let from = 0, was = -1;
        for (let i = 0; i <= n; i++) {
          let now = -1;
          if (i < n) { const s = (i + 0.5) / n, u = ax + (bx - ax) * s, v = ay + (by - ay) * s; now = seen(u, v, az + (bz - az) * s) ? (rim(u, v) ? 1 : 0) : -1; }
          if (now !== was) {
            if (was >= 0) segs[was].push([ax + (bx - ax) * from / n, ay + (by - ay) * from / n, ax + (bx - ax) * i / n, ay + (by - ay) * i / n]);
            from = i; was = now;
          }
        }
      }
    }
    /* join the pieces into long lines and drop points that say nothing */
    const chain = (list) => {
      const key = (x, y) => Math.round(x * 200) + ',' + Math.round(y * 200), at = new Map(), used = new Uint8Array(list.length), had = new Set(), lines = [];
      list.forEach((s, i) => {
        const a = key(s[0], s[1]), b = key(s[2], s[3]), both = a < b ? a + '|' + b : b + '|' + a;
        if (a === b || had.has(both)) { used[i] = 1; return; }
        had.add(both);
        for (const k of [a, b]) { const l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
      });
      const grow = (line, x, y) => {
        for (;;) {
          const next = (at.get(key(x, y)) || []).filter((i) => !used[i]);
          if (next.length !== 1) return;
          const s = list[next[0]]; used[next[0]] = 1;
          if (key(s[0], s[1]) === key(x, y)) { x = s[2]; y = s[3]; } else { x = s[0]; y = s[1]; }
          line.push(x, y);
        }
      };
      list.forEach((s, i) => {
        if (used[i]) return;
        used[i] = 1;
        const line = [s[0], s[1], s[2], s[3]];
        grow(line, s[2], s[3]);
        const back = [];
        grow(back, s[0], s[1]);
        for (let j = 0; j < back.length; j += 2) line.unshift(back[j], back[j + 1]);
        lines.push(line);
      });
      const thin = (l) => {          /* Douglas and Peucker, 0.012 mm */
        const n = l.length / 2, keep = new Uint8Array(n), stack = [[0, n - 1]]; keep[0] = keep[n - 1] = 1;
        while (stack.length) {
          const [a, b] = stack.pop(), ax = l[a * 2], ay = l[a * 2 + 1], dx = l[b * 2] - ax, dy = l[b * 2 + 1] - ay, len = Math.hypot(dx, dy) || 1e-9;
          let far = 0, at2 = -1;
          for (let i = a + 1; i < b; i++) { const off = len < 1e-6 ? Math.hypot(l[i * 2] - ax, l[i * 2 + 1] - ay) : Math.abs((l[i * 2] - ax) * dy - (l[i * 2 + 1] - ay) * dx) / len; if (off > far) { far = off; at2 = i; } }
          if (far > 0.012) { keep[at2] = 1; stack.push([a, at2], [at2, b]); }
        }
        const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(+l[i * 2].toFixed(3), +l[i * 2 + 1].toFixed(3));
        return out;
      };
      return lines.map(thin).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a.length - b.length);
    };
    return { box: [u0, v0, u1, v1], thin: chain(segs[0]), thick: chain(segs[1]) };
  });
}

/* in Chrome: put the blocks on pages. A block is never split; when one does not fit, a new page starts. */
function paginate({ band, head, foot }) {
  const flow = document.getElementById('flow'), pages = [];
  let body = null;
  const page = () => {
    const el = document.createElement('div');
    el.className = 'page' + (pages.length ? '' : ' page--first');
    el.innerHTML = (pages.length ? head : band) + '<div class="page__body"></div>' + foot;
    document.body.appendChild(el); pages.push(el); body = el.querySelector('.page__body');
  };
  page();
  for (const block of Array.from(flow.children)) {
    body.appendChild(block);
    if (body.scrollHeight > body.clientHeight + 1 && body.children.length > 1) { page(); body.appendChild(block); }
  }
  flow.remove();
  pages.forEach((el, i) => { el.querySelector('[data-page]').textContent = `${i + 1} / ${pages.length}`; });
  const px = 25.4 / 96;
  return pages.map((el) => { const b = el.querySelector('.page__body'), last = b.lastElementChild.getBoundingClientRect(), box = b.getBoundingClientRect(); return { free: Math.round((box.bottom - last.bottom) * px), over: b.scrollHeight > b.clientHeight + 1 }; });
}

/* ------------------------------------------------------------------ one sheet as a page for Chrome */
/* the fonts of a sheet: family in the style sheet, file, weight. Each is a frozen copy, see instance() */
const WEIGHTS = [[400, 'Regular'], [600, 'SemiBold']];
const FACES = [['Hubot Sans', 'sans', 400], ['Hubot Sans', 'sans', 600], ['Martian Mono', 'mono', 400], ['Noto Sans SC', 'cjk', 400], ['Noto Sans SC', 'cjk', 600]];
function sheet(lang, tool, pic, art) {
  const t = speak(lang), e = tool.entry, name = t.of(e.name || tool.spec.label), made = blocks(t, tool, pic, art);
  const id = [e.no, e.revision && t(`Rev. ${e.revision}`, `第 ${e.revision} 版`), e.changed].filter(Boolean).join(' · ');
  const title = t(`${name} data sheet${e.no ? `, ${e.no}` : ''} | Xilume ToolPlace`, `${name}数据手册${e.no ? `，${e.no}` : ''} | 熙联迈 ToolPlace`);
  const parts = {
    band: `<header class="band"><img src="/_logo.jpg" width="1024" height="398" alt="Xilume"><p><b>${t('Data sheet', '数据手册')}</b><span class="mono">${esc(id)}</span></p></header>`,
    head: `<header class="head"><span><b>${esc(name)}</b>${e.no ? ` · <span class="mono">${esc(e.no)}</span>` : ''}</span><span>${t('Data sheet', '数据手册')}</span></header>`,
    foot: `<footer class="foot"><span>Xilume ToolPlace · <span class="mono">${esc(id)}</span></span><span class="mono">xilume.co${t.p}/toolplace/${tool.slug}/</span><span data-page></span></footer>` };
  const html = `<!DOCTYPE html>
<html lang="${t('en', 'zh-CN')}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/scripts/render/datasheet.css">
<style>${FACES.map(([family, file, weight]) => `@font-face { font-family: "${family}"; src: url("/_${file === 'cjk' ? `cjk-${tool.slug}` : file}-${weight}.ttf") format("truetype"); font-weight: ${weight}; }`).join('\n')}</style>
</head>
<body>
<main id="flow">
${made.html}
</main>
</body>
</html>
`;
  return { html, parts, title, subject: (t.of(e.does) || name).replace(/[.。]$/, '') };
}

/* ------------------------------------------------------------------ a static copy of a variable font
   Chrome writes a variable font into a PDF as drawings of its letters (Type 3), about 2.5 KB for every Chinese character. A plain
   TrueType font goes in as a real, small subset. So every font is first frozen at the weight it is used in: the outlines are moved
   by the font's own variation data (gvar) and everything about variation is taken out. The Chinese font keeps only the characters a
   sheet uses; all other glyphs are emptied, and glyph numbers stay, so the other tables remain valid. The frozen copies carry
   their own names (Xilume Sheet ...), because the licences of the Latin fonts reserve the original names, and keep the notices.
   font: an sfnt with TrueType outlines. Kerning stays as in the font's default design. */
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH',
  'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

/* one simple glyph in the form of a glyf table. ends: last point of each contour; on: 1 where a point lies on the curve */
function pack(ends, on, X, Y) {
  const n = X.length, head = Buffer.alloc(10 + ends.length * 2 + 2), fl = [], bx = [], by = [];
  head.writeInt16BE(ends.length, 0);
  head.writeInt16BE(n ? Math.min(...X) : 0, 2); head.writeInt16BE(n ? Math.min(...Y) : 0, 4); head.writeInt16BE(n ? Math.max(...X) : 0, 6); head.writeInt16BE(n ? Math.max(...Y) : 0, 8);
  ends.forEach((e, i) => head.writeUInt16BE(e, 10 + i * 2));
  for (let i = 0; i < n; i++) {
    let f = (on[i] ? 1 : 0) | (i ? 0 : 0x40);          /* outlines of a frozen weight may overlap */
    const dx = X[i] - (i ? X[i - 1] : 0), dy = Y[i] - (i ? Y[i - 1] : 0);
    if (dx === 0) f |= 16; else if (Math.abs(dx) < 256) { f |= 2 | (dx > 0 ? 16 : 0); bx.push(Math.abs(dx)); } else bx.push((dx >> 8) & 255, dx & 255);
    if (dy === 0) f |= 32; else if (Math.abs(dy) < 256) { f |= 4 | (dy > 0 ? 32 : 0); by.push(Math.abs(dy)); } else by.push((dy >> 8) & 255, dy & 255);
    fl.push(f);
  }
  return Buffer.concat([head, Buffer.from(fl), Buffer.from(bx), Buffer.from(by)]);
}

/* glyphs one after another, and where each starts */
function shelve(list) {
  const pieces = [], loca = Buffer.alloc((list.length + 1) * 4);
  let size = 0;
  list.forEach((data, g) => {
    loca.writeUInt32BE(size, g * 4);
    if (data && data.length) { pieces.push(data); size += data.length; if (size % 4) { pieces.push(Buffer.alloc(4 - size % 4)); size += 4 - size % 4; } }
  });
  loca.writeUInt32BE(size, list.length * 4);
  return [Buffer.concat(pieces), loca];
}

function tablesOf(font) {
  const tabs = {};
  for (let i = 0, n = font.readUInt16BE(4); i < n; i++) { const o = 12 + i * 16; tabs[font.toString('latin1', o, o + 4)] = font.subarray(font.readUInt32BE(o + 8), font.readUInt32BE(o + 8) + font.readUInt32BE(o + 12)); }
  return tabs;
}

/* tables as a font file */
function sfnt(out) {
  const tags = Object.keys(out).sort(), n = tags.length, pow = 2 ** Math.floor(Math.log2(n)), dir = Buffer.alloc(12 + n * 16), body = [];
  const sum = (b) => { let s = 0; for (let i = 0; i + 3 < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };
  const padded = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - b.length % 4)]) : b);
  dir.writeUInt32BE(0x00010000, 0); dir.writeUInt16BE(n, 4); dir.writeUInt16BE(pow * 16, 6); dir.writeUInt16BE(Math.log2(pow), 8); dir.writeUInt16BE(n * 16 - pow * 16, 10);
  let off = dir.length, headAt = 0;
  tags.forEach((tag, i) => {
    let b = out[tag];
    if (tag === 'head') { b = Buffer.from(b); b.writeUInt32BE(0, 8); headAt = off; }
    b = padded(b);
    const o = 12 + i * 16;
    dir.write(tag, o, 'latin1'); dir.writeUInt32BE(sum(b), o + 4); dir.writeUInt32BE(off, o + 8); dir.writeUInt32BE(out[tag].length, o + 12);
    body.push(b); off += b.length;
  });
  const file = Buffer.concat([dir, ...body]);
  file.writeUInt32BE((0xB1B0AFBA - sum(file)) >>> 0, headAt + 8);
  return file;
}

/* the glyph of a character, from the character map of a font */
function lookup(cmap) {
  let sub = null;
  for (let i = 0, n = cmap.readUInt16BE(2); i < n; i++) {
    const o = 4 + i * 8, platform = cmap.readUInt16BE(o), enc = cmap.readUInt16BE(o + 2), off = cmap.readUInt32BE(o + 4), format = cmap.readUInt16BE(off);
    if (platform === 3 && enc === 10 && format === 12) sub = [12, off]; else if (platform === 3 && enc === 1 && format === 4 && !sub) sub = [4, off];
  }
  if (!sub) throw new Error('the font has no character map this program reads');
  return (c) => {
    const o = sub[1];
    if (sub[0] === 12) {
      let lo = 0, hi = cmap.readUInt32BE(o + 12) - 1;
      while (lo <= hi) { const mid = (lo + hi) >> 1, g = o + 16 + mid * 12, first = cmap.readUInt32BE(g); if (c < first) hi = mid - 1; else if (c > cmap.readUInt32BE(g + 4)) lo = mid + 1; else return cmap.readUInt32BE(g + 8) + c - first; }
      return 0;
    }
    const segs = cmap.readUInt16BE(o + 6) / 2, ends = o + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, ranges = deltas + segs * 2;
    for (let i = 0; i < segs; i++) {
      if (c > cmap.readUInt16BE(ends + i * 2)) continue;
      const first = cmap.readUInt16BE(starts + i * 2), range = cmap.readUInt16BE(ranges + i * 2);
      if (c < first) return 0;
      if (!range) return (c + cmap.readUInt16BE(deltas + i * 2)) & 0xffff;
      const g = cmap.readUInt16BE(ranges + i * 2 + range + (c - first) * 2);
      return g ? (g + cmap.readUInt16BE(deltas + i * 2)) & 0xffff : 0;
    }
    return 0;
  };
}

/* one glyph of a font takes its form from another font of the same size and weight. Here: the plain zero of the site. */
function graft(font, donor, code) {
  const a = tablesOf(font), b = tablesOf(donor), to = lookup(a.cmap)(code), from = lookup(b.cmap)(code), list = [];
  const at = (t, g) => (t.head.readInt16BE(50) ? t.loca.readUInt32BE(g * 4) : t.loca.readUInt16BE(g * 2) * 2), form = b.glyf.subarray(at(b, from), at(b, from + 1));
  if (!to || !from || a.head.readUInt16BE(18) !== b.head.readUInt16BE(18) || (form.length && form.readInt16BE(0) < 0) || to >= a.hhea.readUInt16BE(34) || from >= b.hhea.readUInt16BE(34)) throw new Error('the two fonts do not go together');
  for (let g = 0, n = a.maxp.readUInt16BE(4); g < n; g++) list.push(g === to ? form : a.glyf.subarray(at(a, g), at(a, g + 1)));
  const [glyf, loca] = shelve(list), hmtx = Buffer.from(a.hmtx), head = Buffer.from(a.head);
  b.hmtx.copy(hmtx, to * 4, from * 4, from * 4 + 4); head.writeInt16BE(1, 50);
  return sfnt({ ...a, glyf, loca, hmtx, head });
}

/* a WOFF2 file as a plain font file: the tables are unpacked and the glyphs get their usual form back. Hinting programs are left out. */
function unwoff2(file) {
  if (file.toString('latin1', 0, 4) !== 'wOF2') return file;
  let p = 48;
  const list = [], tabs = {};
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const b = file[p++]; v = v * 128 + (b & 127); if (!(b & 128)) break; } return v; };
  for (let i = 0, n = file.readUInt16BE(12); i < n; i++) {
    const flags = file[p++], tag = (flags & 63) === 63 ? file.toString('latin1', p, (p += 4)) : KNOWN[flags & 63], size = base128();
    const changed = tag === 'glyf' || tag === 'loca' ? flags >> 6 === 0 : flags >> 6 !== 0;
    list.push({ tag, changed, stored: changed ? base128() : size });
  }
  const data = require('zlib').brotliDecompressSync(file.subarray(p, p + file.readUInt32BE(20)));
  let o = 0;
  for (const t of list) { tabs[t.tag] = data.subarray(o, o + t.stored); o += t.stored; }
  const changed = (tag) => list.some((t) => t.tag === tag && t.changed);
  if (!changed('glyf')) return sfnt(tabs);
  const g = tabs.glyf, count = g.readUInt16BE(4), left = [], glyphs = [];
  let at = 36;
  const stream = (i) => { const size = g.readUInt32BE(8 + i * 4), s = { b: g.subarray(at, at + size), p: 0 }; at += size; return s; };
  const C = stream(0), N = stream(1), F = stream(2), G = stream(3), K = stream(4), B = stream(5), I = stream(6);
  const short = (s) => { const c = s.b[s.p++]; if (c === 253) { s.p += 2; return s.b.readUInt16BE(s.p - 2); } return c === 255 ? s.b[s.p++] + 253 : c === 254 ? s.b[s.p++] + 506 : c; };
  B.p = ((count + 31) >> 5) << 2;
  for (let i = 0; i < count; i++) {
    const contours = C.b.readInt16BE(i * 2), boxed = B.b[i >> 3] & (0x80 >> (i & 7));
    if (contours === 0) { glyphs.push(null); left.push(0); continue; }
    if (contours > 0) {
      const ends = [], on = [], X = [], Y = [];
      let total = 0, x = 0, y = 0;
      for (let c = 0; c < contours; c++) { total += short(N); ends.push(total - 1); }
      for (let k = 0; k < total; k++) {
        const flag = F.b[F.p++], b = flag & 127, d = G.b, q = G.p, sign = (bit, v) => (bit & 1 ? v : -v);
        let dx, dy;
        if (b < 10) { dx = 0; dy = sign(flag, ((b & 14) << 7) + d[q]); G.p += 1; } else if (b < 20) { dx = sign(flag, (((b - 10) & 14) << 7) + d[q]); dy = 0; G.p += 1; } else if (b < 84) { const c = b - 20; dx = sign(flag, 1 + (c & 0x30) + (d[q] >> 4)); dy = sign(flag >> 1, 1 + ((c & 0x0c) << 2) + (d[q] & 15)); G.p += 1; } else if (b < 120) { const c = b - 84; dx = sign(flag, 1 + (Math.floor(c / 12) << 8) + d[q]); dy = sign(flag >> 1, 1 + (((c % 12) >> 2) << 8) + d[q + 1]); G.p += 2; } else if (b < 124) { dx = sign(flag, (d[q] << 4) + (d[q + 1] >> 4)); dy = sign(flag >> 1, ((d[q + 1] & 15) << 8) + d[q + 2]); G.p += 3; } else { dx = sign(flag, (d[q] << 8) + d[q + 1]); dy = sign(flag >> 1, (d[q + 2] << 8) + d[q + 3]); G.p += 4; }
        x += dx; y += dy; on.push(flag & 128 ? 0 : 1); X.push(x); Y.push(y);
      }
      I.p += short(G);
      if (boxed) B.p += 8;
      glyphs.push(pack(ends, on, X, Y)); left.push(total ? Math.min(...X) : 0);
      continue;
    }
    const from = K.p;
    let programs = false;
    for (let more = true; more;) { const flags = K.b.readUInt16BE(K.p); K.p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0); more = !!(flags & 0x20); programs = programs || !!(flags & 0x100); }
    if (programs) I.p += short(G);
    const parts = Buffer.from(K.b.subarray(from, K.p)), head = Buffer.alloc(10);
    for (let q = 0; q < parts.length;) { const flags = parts.readUInt16BE(q); parts.writeUInt16BE(flags & ~0x100, q); q += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0); }
    head.writeInt16BE(-1, 0); B.b.copy(head, 2, B.p, B.p + 8); left.push(B.b.readInt16BE(B.p)); B.p += 8;
    glyphs.push(Buffer.concat([head, parts]));
  }
  [tabs.glyf, tabs.loca] = shelve(glyphs);
  tabs.head = Buffer.from(tabs.head); tabs.head.writeInt16BE(1, 50);
  if (changed('hmtx')) {
    const h = tabs.hmtx, kind = h[0], wide = tabs.hhea.readUInt16BE(34), out = Buffer.alloc(wide * 4 + (count - wide) * 2);
    let q = 1 + wide * 2;
    for (let i = 0; i < wide; i++) { out.writeUInt16BE(h.readUInt16BE(1 + i * 2), i * 4); if (kind & 1) out.writeInt16BE(left[i], i * 4 + 2); else { out.writeInt16BE(h.readInt16BE(q), i * 4 + 2); q += 2; } }
    for (let i = wide; i < count; i++) { if (kind & 2) out.writeInt16BE(left[i], wide * 4 + (i - wide) * 2); else { out.writeInt16BE(h.readInt16BE(q), wide * 4 + (i - wide) * 2); q += 2; } }
    tabs.hmtx = out;
  }
  for (const gone of ['fpgm', 'prep', 'cvt ', 'cvar', 'hdmx', 'VDMX', 'LTSH']) delete tabs[gone];
  return sfnt(tabs);
}

function instance(font, axes, chars, style) {
  const tabs = tablesOf(font);
  if (!tabs.gvar || !tabs.fvar) return font;          /* already one weight */
  for (const need of ['glyf', 'loca', 'gvar', 'fvar', 'cmap', 'hmtx', 'hhea', 'head', 'maxp', 'name']) if (!tabs[need]) throw new Error(`the font has no ${need} table`);
  const { glyf, loca, gvar, fvar, hmtx } = tabs, glyphs = tabs.maxp.readUInt16BE(4), long = tabs.head.readInt16BE(50), metrics = tabs.hhea.readUInt16BE(34);
  const at = (g) => (long ? loca.readUInt32BE(g * 4) : loca.readUInt16BE(g * 2) * 2);

  /* where on each axis: -1 to 1, as the font counts */
  const axisCount = fvar.readUInt16BE(8), where = [];
  for (let i = 0, o = fvar.readUInt16BE(4); i < axisCount; i++, o += fvar.readUInt16BE(10)) {
    const tag = fvar.toString('latin1', o, o + 4), low = fvar.readInt32BE(o + 4) / 65536, mid = fvar.readInt32BE(o + 8) / 65536, high = fvar.readInt32BE(o + 12) / 65536;
    const v = Math.min(high, Math.max(low, axes[tag] === undefined ? mid : axes[tag]));
    where.push(v < mid ? (v - mid) / (mid - low) : v > mid ? (v - mid) / (high - mid) : 0);
  }
  if (tabs.avar) {
    let o = 8;
    for (let i = 0; i < axisCount; i++) {
      const n = tabs.avar.readUInt16BE(o), map = []; o += 2;
      for (let k = 0; k < n; k++, o += 4) map.push([tabs.avar.readInt16BE(o) / 16384, tabs.avar.readInt16BE(o + 2) / 16384]);
      for (let k = 1; k < map.length; k++) if (where[i] <= map[k][0]) { const [a, b] = map[k - 1], [c, d] = map[k]; where[i] = c === a ? b : b + (d - b) * (where[i] - a) / (c - a); break; }
    }
  }
  for (let i = 0; i < axisCount; i++) where[i] = Math.round(where[i] * 16384) / 16384;

  /* the glyphs of the characters */
  const glyphOf = lookup(tabs.cmap), need = new Set([0]);
  if (chars) for (const c of chars) need.add(glyphOf(c)); else for (let g = 1; g < glyphs; g++) need.add(g);

  /* gvar */
  const shared = [], sharedAt = gvar.readUInt32BE(8), wide = gvar.readUInt16BE(14) & 1, dataAt = gvar.readUInt32BE(16);
  const tuple = (buf, o) => { const t = []; for (let i = 0; i < axisCount; i++) t.push(buf.readInt16BE(o + i * 2) / 16384); return t; };
  for (let i = 0, n = gvar.readUInt16BE(6); i < n; i++) shared.push(tuple(gvar, sharedAt + i * axisCount * 2));
  const varAt = (g) => dataAt + (wide ? gvar.readUInt32BE(20 + g * 4) : gvar.readUInt16BE(20 + g * 2) * 2);
  const share = (peak, low, high) => {
    let s = 1;
    for (let i = 0; i < axisCount; i++) {
      const p = peak[i], c = where[i];
      if (p === 0) continue;
      if (c === 0) return 0;
      if (low) { if (c < low[i] || c > high[i]) return 0; if (c < p) s *= (c - low[i]) / (p - low[i]); else if (c > p) s *= (high[i] - c) / (high[i] - p); } else { if (c < Math.min(0, p) || c > Math.max(0, p)) return 0; s *= c / p; }
    }
    return s;
  };
  const numbers = (o) => {          /* packed point numbers: null means every point */
    let n = gvar[o++];
    if (n === 0) return [null, o];
    if (n & 0x80) n = ((n & 0x7f) << 8) | gvar[o++];
    const out = [];
    let v = 0;
    while (out.length < n) { const c = gvar[o++], run = (c & 0x7f) + 1; for (let i = 0; i < run && out.length < n; i++) { if (c & 0x80) { v += gvar.readUInt16BE(o); o += 2; } else v += gvar[o++]; out.push(v); } }
    return [out, o];
  };
  const packed = (o, n) => {
    const out = [];
    while (out.length < n) { const c = gvar[o++], run = (c & 0x3f) + 1; for (let i = 0; i < run && out.length < n; i++) { if (c & 0x80) out.push(0); else if (c & 0x40) { out.push(gvar.readInt16BE(o)); o += 2; } else out.push(gvar.readInt8(o++)); } }
    return [out, o];
  };
  const between = (o, oa, ob, da, db) => { if (oa === ob) return da === db ? da : 0; if (oa > ob) { [oa, ob, da, db] = [ob, oa, db, da]; } return o <= oa ? da : o >= ob ? db : da + (db - da) * (o - oa) / (ob - oa); };
  const infer = (t, touched, o, first, last) => {          /* the points a tuple does not name move with their neighbours on the contour */
    let from = -1;
    for (let i = first; i <= last; i++) if (touched[i]) { from = i; break; }
    if (from < 0) return;
    let i = from;
    do {
      let j = i;
      do { j = j === last ? first : j + 1; } while (!touched[j]);
      for (let k = i === last ? first : i + 1; k !== j; k = k === last ? first : k + 1) t[k] = between(o[k], o[i], o[j], t[i], t[j]);
      i = j;
    } while (i !== from);
  };
  /* how far every point of a glyph moves. n: points without the four at the end that carry the advance. ends: last point of each contour */
  const moves = (g, n, ends, xs, ys) => {
    const dx = new Float64Array(n + 4), dy = new Float64Array(n + 4), o0 = varAt(g), o1 = varAt(g + 1);
    if (o1 <= o0) return [dx, dy];
    const count = gvar.readUInt16BE(o0);
    let p = o0 + 4, d = o0 + gvar.readUInt16BE(o0 + 2), all = null;
    if (count & 0x8000) [all, d] = numbers(d);
    for (let k = 0; k < (count & 0xfff); k++) {
      const size = gvar.readUInt16BE(p), index = gvar.readUInt16BE(p + 2); p += 4;
      let peak = shared[index & 0xfff], low = null, high = null;
      if (index & 0x8000) { peak = tuple(gvar, p); p += axisCount * 2; }
      if (index & 0x4000) { low = tuple(gvar, p); high = tuple(gvar, p + axisCount * 2); p += axisCount * 4; }
      let q = d; d += size;
      const s = share(peak, low, high);
      if (!s) continue;
      let pts = all;
      if (index & 0x2000) [pts, q] = numbers(q);
      const m = pts ? pts.length : n + 4;
      let ax, ay;
      [ax, q] = packed(q, m); [ay, q] = packed(q, m);
      if (!pts) { for (let i = 0; i < n + 4; i++) { dx[i] += s * ax[i]; dy[i] += s * ay[i]; } continue; }
      const tx = new Float64Array(n + 4), ty = new Float64Array(n + 4), touched = new Uint8Array(n + 4);
      pts.forEach((pt, i) => { if (pt < n + 4) { tx[pt] = ax[i]; ty[pt] = ay[i]; touched[pt] = 1; } });
      if (ends) { let first = 0; for (const last of ends) { infer(tx, touched, xs, first, last); infer(ty, touched, ys, first, last); first = last + 1; } }
      for (let i = 0; i < n + 4; i++) { dx[i] += s * tx[i]; dy[i] += s * ty[i]; }
    }
    return [dx, dy];
  };

  /* glyphs, one after another; parts of composed glyphs join the list */
  const made = new Map(), todo = [...need], advance = new Map();
  while (todo.length) {
    const g = todo.pop();
    if (made.has(g) || g >= glyphs) continue;
    const data = glyf.subarray(at(g), at(g + 1)), contours = data.length ? data.readInt16BE(0) : 0;
    if (!data.length) { const [dx] = moves(g, 0, null); made.set(g, Buffer.alloc(0)); advance.set(g, [dx[1] - dx[0], null]); continue; }
    if (contours < 0) {
      const parts = [];
      for (let p = 10, more = true; more;) {
        const flags = data.readUInt16BE(p), part = data.readUInt16BE(p + 2), words = flags & 1; p += 4;
        const a = words ? data.readInt16BE(p) : flags & 2 ? data.readInt8(p) : data[p], b = words ? data.readInt16BE(p + 2) : flags & 2 ? data.readInt8(p + 1) : data[p + 1]; p += words ? 4 : 2;
        const extra = flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0;
        parts.push({ flags, part, a, b, rest: data.subarray(p, p + extra) }); p += extra; more = !!(flags & 0x20);
        if (!made.has(part)) todo.push(part);
      }
      const [dx, dy] = moves(g, parts.length, null), out = [data.subarray(0, 10)];
      parts.forEach((c, i) => {
        const head = Buffer.alloc(8), xy = c.flags & 2;
        head.writeUInt16BE((c.flags | 1) & ~0x100, 0); head.writeUInt16BE(c.part, 2); head.writeInt16BE(xy ? Math.round(c.a + dx[i] - dx[parts.length]) : c.a, 4); head.writeInt16BE(xy ? Math.round(c.b + dy[i]) : c.b, 6);
        out.push(head, c.rest);
      });
      made.set(g, Buffer.concat(out)); advance.set(g, [dx[parts.length + 1] - dx[parts.length], null]);
      continue;
    }
    let p = 10;
    const ends = [];
    for (let i = 0; i < contours; i++, p += 2) ends.push(data.readUInt16BE(p));
    const n = contours ? ends[contours - 1] + 1 : 0, flags = [], xs = [], ys = [];
    p += 2 + data.readUInt16BE(p);
    while (flags.length < n) { const f = data[p++]; flags.push(f); if (f & 8) for (let r = data[p++]; r > 0; r--) flags.push(f); }
    for (let i = 0, v = 0; i < n; i++) { const f = flags[i]; if (f & 2) { const d = data[p++]; v += f & 16 ? d : -d; } else if (!(f & 16)) { v += data.readInt16BE(p); p += 2; } xs.push(v); }
    for (let i = 0, v = 0; i < n; i++) { const f = flags[i]; if (f & 4) { const d = data[p++]; v += f & 32 ? d : -d; } else if (!(f & 32)) { v += data.readInt16BE(p); p += 2; } ys.push(v); }
    const [dx, dy] = moves(g, n, ends, xs, ys), X = xs.map((v, i) => Math.round(v + dx[i] - dx[n])), Y = ys.map((v, i) => Math.round(v + dy[i]));
    made.set(g, pack(ends, flags.map((f) => f & 1), X, Y));
    advance.set(g, [dx[n + 1] - dx[n], n ? Math.min(...X) : 0]);
  }

  /* the new tables */
  const widths = Buffer.from(hmtx), all = [];
  for (let g = 0; g < glyphs; g++) {
    const data = made.get(g);
    all.push(data || null);
    if (!data) continue;
    const [more, left] = advance.get(g);
    if (g < metrics) { widths.writeUInt16BE(Math.max(0, Math.round(widths.readUInt16BE(g * 4) + more)), g * 4); if (left !== null) widths.writeInt16BE(left, g * 4 + 2); } else if (left !== null) widths.writeInt16BE(left, metrics * 4 + (g - metrics) * 2);
  }
  const [outlines, where2] = shelve(all);
  const head = Buffer.from(tabs.head); head.writeInt16BE(1, 50);
  const out = { ...tabs, glyf: outlines, loca: where2, hmtx: widths, head };
  for (const gone of ['fvar', 'gvar', 'avar', 'HVAR', 'VVAR', 'MVAR', 'STAT', 'cvar', 'fpgm', 'prep', 'cvt ', 'hdmx', 'VDMX', 'LTSH', 'DSIG']) delete out[gone];
  if (chars) {
    /* only these characters stay in the character map. Without that, a PDF reader that copies text gets a radical sign (U+2F00...) for
       a common character, because both lead to one glyph. Substitutions go: they could ask for a glyph that is now empty. */
    const pairs = [...chars].map((c) => [c, glyphOf(c)]).filter((x) => x[1]).sort((x, y) => x[0] - y[0]), map = Buffer.alloc(20 + 16 + pairs.length * 12);
    map.writeUInt16BE(2, 2); map.writeUInt16BE(0, 4); map.writeUInt16BE(4, 6); map.writeUInt32BE(20, 8); map.writeUInt16BE(3, 12); map.writeUInt16BE(10, 14); map.writeUInt32BE(20, 16);
    map.writeUInt16BE(12, 20); map.writeUInt32BE(16 + pairs.length * 12, 24); map.writeUInt32BE(pairs.length, 32);
    pairs.forEach(([c, g], i) => { map.writeUInt32BE(c, 36 + i * 12); map.writeUInt32BE(c, 40 + i * 12); map.writeUInt32BE(g, 44 + i * 12); });
    out.cmap = map; delete out.GSUB;
  }
  if (out['OS/2'] && axes.wght) { out['OS/2'] = Buffer.from(out['OS/2']); out['OS/2'].writeUInt16BE(axes.wght, 4); }
  /* names: the notices stay as they are, the style is the new one */
  const old = tabs.name, records = [], keep = new Set([0, 7, 8, 9, 11, 12, 13, 14]), utf16 = (s) => Buffer.from(s, 'utf16le').swap16();
  for (let i = 0, n = old.readUInt16BE(2), strings = old.readUInt16BE(4); i < n; i++) {
    const o = 6 + i * 12, id = old.readUInt16BE(o + 6);
    if (old.readUInt16BE(o) === 3 && old.readUInt16BE(o + 2) === 1 && old.readUInt16BE(o + 4) === 0x409 && keep.has(id)) records.push([id, old.subarray(strings + old.readUInt16BE(o + 10), strings + old.readUInt16BE(o + 10) + old.readUInt16BE(o + 8))]);
  }
  records.push([1, utf16(style.family)], [2, utf16(style.style)], [3, utf16(`${style.family} ${style.style}; ToolPlace data sheet`)], [4, utf16(`${style.family} ${style.style}`)], [6, utf16(style.family.replace(/ /g, '') + '-' + style.style.replace(/ /g, ''))]);
  records.sort((a, b) => a[0] - b[0]);
  const names = Buffer.alloc(6 + records.length * 12); let run = 0;
  names.writeUInt16BE(records.length, 2); names.writeUInt16BE(names.length, 4);
  records.forEach(([id, s], i) => { const o = 6 + i * 12; names.writeUInt16BE(3, o); names.writeUInt16BE(1, o + 2); names.writeUInt16BE(0x409, o + 4); names.writeUInt16BE(id, o + 6); names.writeUInt16BE(s.length, o + 8); names.writeUInt16BE(run, o + 10); run += s.length; });
  out.name = Buffer.concat([names, ...records.map((r) => r[1])]);

  return sfnt(out);
}

/* ------------------------------------------------------------------ render */
async function render(tools) {
  const { chromium } = require('playwright-core'), sharp = require('sharp'), { PDFDocument, PDFName, PDFString, PDFHexString, PDFDict, PDFArray } = require('pdf-lib');
  if (!fs.existsSync(CJK)) fail(`The Chinese sheets need Noto Sans SC. Not found: ${CJK}. Name the file with XL_CJK_FONT.`);
  const TYPES = { '.css': 'text/css', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8' };
  const cjk = fs.readFileSync(CJK), [sans, zero, mono] = FONTS.map((f) => unwoff2(fs.readFileSync(f)));
  const made = new Map();          /* pages, pictures and fonts that exist only in memory */
  for (const [weight, style] of WEIGHTS) {
    const at = { wght: weight, wdth: 100 }, look = { family: 'Xilume Sheet Sans', style };
    made.set(`/_sans-${weight}.ttf`, graft(instance(sans, at, null, look), instance(zero, at, null, look), 0x30));
  }
  made.set('/_mono-400.ttf', instance(mono, { wght: 400, wdth: 87.5 }, null, { family: 'Xilume Sheet Mono', style: 'Regular' }));
  made.set('/_logo.jpg', await sharp(LOGO).resize({ width: 760 }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer());
  const pics = {};
  for (const tool of tools) {
    const file = coverPath(tool.slug);
    if (!file) { console.warn(`${tool.slug}: no cover picture yet, the sheet goes without one`); continue; }
    pics[tool.slug] = `/_cover-${tool.slug}.jpg`;
    made.set(pics[tool.slug], await sharp(file).resize({ width: 720, height: 720, fit: 'cover' }).flatten({ background: '#ffffff' }).jpeg({ quality: 84, chromaSubsampling: '4:2:0', mozjpeg: true }).toBuffer());
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROME, channel: process.env.CHROME ? undefined : 'chrome', headless: true, args: ['--force-color-profile=srgb', '--font-render-hinting=none'] });
  try {
    const context = await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 1, locale: 'en-GB', timezoneId: 'UTC' });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url()), where = decodeURIComponent(url.pathname);
      if (url.origin !== HOST) return route.abort();
      if (made.has(where)) return route.fulfill({ status: 200, contentType: TYPES[path.extname(where)], body: made.get(where) });
      const file = path.join(ROOT, where);
      if (!file.startsWith(ROOT + path.sep)) return route.abort();
      return fs.existsSync(file) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }) : route.fulfill({ status: 404, body: '' });
    });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (err) => problems.push(err.message));
    page.on('requestfailed', (req) => problems.push(`could not load ${req.url()}`));
    page.on('response', (res) => { if (res.status() >= 400) problems.push(`could not load ${res.url()}`); });
    made.set('/_blank.html', '<!DOCTYPE html><meta charset="utf-8"><title>-</title>');
    for (const tool of tools) {
      const V = views(tool), solid = model(tool), points = !tool.key && !solid && tool.points && fs.existsSync(tool.points) ? readPoints(tool.points) : null;
      await page.goto(`${HOST}/_blank.html`);
      const art = points ? [V.main, V.end].map((v) => outline(points, v)) : !tool.key && !solid ? null : await page.evaluate(linework, { build: tool.key && 'build' + tool.key.charAt(0).toUpperCase() + tool.key.slice(1), solid, scan: tool.entry.from === 'scan', list: [V.main, V.end], res: 10 });
      if (points) console.warn(`${tool.slug}: ${modelPath(tool.slug) ? 'its .glb does not say where the part lies ("part" in the extras)' : 'no .glb'}, so the drawing shows only the outline`);
      if (!art) console.warn(`${tool.slug}: neither a solid in stage/geo.mjs nor a shape file, the drawing shows its outer sizes only`);
      const sheets = LANGS.map((lang) => sheet(lang, tool, pics[tool.slug], art)), signs = new Set();
      for (const one of sheets) for (const text of [one.html, ...Object.values(one.parts)]) for (const c of text) signs.add(c.codePointAt(0));
      for (const [weight, style] of WEIGHTS) made.set(`/_cjk-${tool.slug}-${weight}.ttf`, instance(cjk, { wght: weight }, signs, { family: 'Noto Sans SC', style }));
      for (const lang of LANGS) {
        const one = sheets[LANGS.indexOf(lang)], address = `/_${tool.slug}.${lang}.html`;
        made.set(address, one.html);
        if (HTML) { fs.mkdirSync(HTML, { recursive: true }); fs.writeFileSync(path.join(HTML, `${tool.slug}.${lang}.html`), one.html); }
        await page.goto(HOST + address, { waitUntil: 'load' });
        await page.evaluate(async () => { await Promise.all(Array.from(document.fonts).map((f) => f.load().catch(() => null))); await document.fonts.ready; await Promise.all(Array.from(document.images).map((i) => i.decode().catch(() => null))); });
        const pages = await page.evaluate(paginate, one.parts);
        await page.evaluate(() => Promise.all(Array.from(document.images).map((i) => i.decode().catch(() => null))));
        if (problems.length) throw new Error(`${tool.slug} (${lang}): ${problems.join('; ')}`);
        if (pages.some((p) => p.over)) throw new Error(`${tool.slug} (${lang}): one block is taller than a page`);
        const raw = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: false, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
        /* the same data gives the same bytes: fixed dates, fixed names, and the fingerprint in plain letters */
        const doc = await PDFDocument.load(raw, { updateMetadata: false }), info = doc.getInfoDict(), when = PDFString.fromDate(new Date(`${tool.entry.changed || '2026-01-01'}T00:00:00Z`));
        const put = (k, v) => info.set(PDFName.of(k), v);
        put('Title', PDFHexString.fromText(one.title)); put('Subject', PDFHexString.fromText(one.subject)); put('Author', PDFString.of('Xilume')); put('Creator', PDFString.of('Xilume ToolPlace, scripts/render/datasheet.cjs'));
        put('Producer', PDFString.of('Xilume ToolPlace')); put('CreationDate', when); put('ModDate', when);
        put('Keywords', PDFString.of([`data:${fingerprint(tool)}`, tool.entry.no, tool.slug, 'ToolPlace', 'ToolIF 1.0', lang === 'zh' ? 'zh-CN' : 'en'].filter(Boolean).join(', ')));
        doc.catalog.set(PDFName.of('Lang'), PDFString.of(lang === 'zh' ? 'zh-CN' : 'en'));
        /* Chrome names table cells by a count that differs from run to run; here they are counted from one, in reading order */
        const names = new Map(), isName = (o) => o instanceof PDFString && /^node\d+$/.test(o.asString()), fresh = (o) => PDFString.of(names.get(o.asString()) || names.set(o.asString(), `cell${String(names.size + 1).padStart(4, '0')}`).get(o.asString()));
        const elems = doc.context.enumerateIndirectObjects().map((pair) => pair[1]).filter((o) => o instanceof PDFDict && isName(o.get(PDFName.of('ID'))));
        for (const el of elems) names.set(el.get(PDFName.of('ID')).asString(), `cell${String(names.size + 1).padStart(4, '0')}`);
        const renew = (o) => {
          if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) { const v = o.get(i); if (isName(v)) o.set(i, fresh(v)); else renew(v); }
          else if (o instanceof PDFDict) for (const [key, v] of o.entries()) { if (isName(v)) o.set(key, fresh(v)); else if (v instanceof PDFArray || v instanceof PDFDict) renew(v); }
        };
        for (const el of elems) el.set(PDFName.of('ID'), fresh(el.get(PDFName.of('ID'))));
        for (const [, el] of doc.context.enumerateIndirectObjects()) if (el instanceof PDFDict && el.has(PDFName.of('A'))) renew(el.get(PDFName.of('A')));
        const tree = doc.catalog.lookupMaybe(PDFName.of('StructTreeRoot'), PDFDict), index = tree && tree.lookupMaybe(PDFName.of('IDTree'), PDFDict);
        if (index) {          /* the list of these names, sorted again, in one piece */
          const pairs = [], gather = (node) => {
            const own = node.lookupMaybe(PDFName.of('Names'), PDFArray), kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
            if (own) for (let i = 0; i + 1 < own.size(); i += 2) pairs.push([fresh(own.get(i)).asString(), own.get(i + 1)]);
            if (kids) for (let i = 0; i < kids.size(); i++) { gather(kids.lookup(i, PDFDict)); doc.context.delete(kids.get(i)); }
          };
          gather(index);
          pairs.sort((x, y) => (x[0] < y[0] ? -1 : 1));
          index.delete(PDFName.of('Kids')); index.delete(PDFName.of('Limits'));
          index.set(PDFName.of('Names'), doc.context.obj(pairs.flatMap(([name, ref]) => [PDFString.of(name), ref])));
        }
        const bytes = Buffer.from(await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false }));
        const fonts = [...new Set((bytes.toString('latin1').match(/\/(?:BaseFont|FontName)\s*\/[^\s/<>\[\]()]+/g) || []).map((n) => n.replace(/^.*\//, '').replace(/^[A-Z]{6}\+/, '')))];
        const alien = fonts.filter((n) => !/^(XilumeSheet|NotoSansSC)/.test(n));
        if (alien.length) throw new Error(`${tool.slug} (${lang}): a sign is missing in the sheet's own fonts, Chrome took it from ${alien.join(', ')}`);
        const file = pdfPath(tool.slug, lang);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, bytes);
        if (tool.made && lang === 'en') fs.writeFileSync(path.join(path.dirname(file), 'design.marker'), '');          /* as data.py writes it: this folder belongs to a listed tool, and goes when the tool is taken down */
        console.log(`${path.relative(OUT, file).replace(/\\/g, '/')}  ${pages.length} page${pages.length > 1 ? 's' : ''}  ${Math.round(bytes.length / 1024)} KB  free ${pages.map((p) => p.free).join(', ')} mm`);
        if (bytes.length > 300 * 1024) console.warn(`  larger than 300 KB`);
      }
    }
  } finally { await browser.close(); }
}

const all = load(), unknown = args.filter((a) => !all.some((x) => x.slug === a));
if (unknown.length) fail(`Not a tool with figures: ${unknown.join(', ')}. A planned tool has none. There are: ${all.map((x) => x.slug).join(', ')}`);
const chosen = args.length ? all.filter((x) => args.includes(x.slug)) : all;
if (CHECK) check(chosen, !args.length); else render(chosen).catch((err) => { console.error(err); process.exit(1); });
