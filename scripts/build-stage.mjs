#!/usr/bin/env node
/* Packs the film of the homepage: scripts/stage/*.mjs, which people read, become stage/*.mjs, which browsers load.

     node scripts/build-stage.mjs            writes stage/ and scripts/stage/packed.json
     node scripts/build-stage.mjs --check    writes nothing and stops when stage/ is not what the sources give

   Change the film in scripts/stage/, never in stage/. Only notes and blanks go. A file is written only when its tokens and its syntax tree are
   the same as those of its source. stage/geo.mjs and stage/rig.mjs have no source there: the shop uses them too,
   and they are changed where they stand.
   packed.json holds the fingerprints by which scripts/test-stage.mjs sees that both folders belong together. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

/* the parser is the one that node itself uses. Node shows it only to a program that asks for it */
if (!process.execArgv.includes('--expose-internals')) process.exit(spawnSync(process.execPath, ['--expose-internals', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
const acorn = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');

const FROM = new URL('./stage/', import.meta.url), TO = new URL('../stage/', import.meta.url), CHECK = process.argv.includes('--check');
const OPT = { ecmaVersion: 'latest', sourceType: 'module' };
const text = (url) => readFileSync(url, 'utf8').replace(/\r\n/g, '\n');
const sum = (t) => createHash('sha256').update(t).digest('hex');

/* ---------- what must stay the same */
const tokens = (code) => [...acorn.tokenizer(code, OPT)].map((t) => `${t.type.label} ${typeof t.value === 'object' ? JSON.stringify(t.value) : t.value}`).join('\n');
const tree = (code, shader = (t) => t) => JSON.stringify(acorn.parse(code, OPT), (key, v) => {
  if (key === 'start' || key === 'end') return undefined;
  if (key === 'value' && v && typeof v.raw === 'string') return shader(v.raw);
  return typeof v === 'bigint' ? String(v) : v;
});
function walk(node, see) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) walk(n, see); return; }
  if (typeof node.type === 'string') see(node);
  for (const key in node) if (key !== 'type') walk(node[key], see);
}
const replace = (code, parts) => {
  let out = '', at = 0;
  for (const [a, b, by] of parts.sort((x, y) => x[0] - y[0])) { out += code.slice(at, a) + by; at = b; }
  return out + code.slice(at);
};

/* ---------- the three steps */
/* 1. the addresses: a browser finds stage/ beside vendor/, wherever the site stands */
function addresses(code) {
  const parts = [];
  walk(acorn.parse(code, OPT), (n) => {
    const from = n.type === 'ImportExpression' ? n.source : /^(?:Import|ExportNamed|ExportAll)Declaration$/.test(n.type) ? n.source : null;
    if (from?.type === 'Literal' && from.value.startsWith('/')) parts.push([from.start, from.end, `'${from.value.startsWith('/stage/') ? './' + from.value.slice(7) : '..' + from.value}'`]);
  });
  return replace(code, parts);
}
/* 2. the notes, then the blanks between two tokens. The ends of the lines stay, and an indent keeps half of its blanks: one still sees which block a line belongs to */
function bare(code) {
  const notes = []; acorn.parse(code, { ...OPT, onComment: notes });
  const plain = replace(code, notes.map((n) => [n.start, n.end, /\n/.test(code.slice(n.start, n.end)) ? '\n' : ' ']));
  const tidy = plain.split('\n').map((line) => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  const base = tokens(tidy) === tokens(plain) ? tidy : plain;          // a text between backticks may hold blanks that count
  let out = '', at = 0;
  for (const t of acorn.tokenizer(base, OPT)) {
    const gap = base.slice(at, t.start), a = out.at(-1) || '', b = base[t.start];
    if (t.end === t.start || /\S/.test(gap)) out += gap;
    else if (gap.includes('\n')) out += '\n' + ' '.repeat(Math.ceil((gap.length - gap.lastIndexOf('\n') - 1) / 2));
    else if (gap && (/[\w$]/.test(a) && /[\w$]/.test(b) || /[+\-*/<>=!&|?.%^]/.test(a) && /[+\-*/<>=!&|?.%^]/.test(b) || /\d/.test(a) && b === '.')) out += ' ';
    out += base.slice(t.start, t.end); at = t.end;
  }
  return out + '\n';
}
/* 3. the texts of the shaders: notes and indents go, every other text stays */
const shader = (t) => (/\n|;/.test(t) ? t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n[ \t]+/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n') : t);
function shaders(code) {
  const parts = []; walk(acorn.parse(code, OPT), (n) => { if (n.type === 'TemplateElement') parts.push([n.start, n.end, shader(code.slice(n.start, n.end))]); });
  return replace(code, parts);
}
function pack(name) {
  const source = addresses(text(new URL(name, FROM))), slim = bare(source), last = shaders(slim);
  if (tokens(slim) !== tokens(source) || tree(slim) !== tree(source)) throw new Error(`${name}: the packed file is not the same program`);
  if (tree(last, shader) !== tree(slim, shader)) throw new Error(`${name}: the text of a shader changed`);
  return last;
}

/* ---------- all files */
const said = {}, old = [], rows = [];
for (const name of readdirSync(FROM).filter((f) => f.endsWith('.mjs')).sort()) {
  const packed = pack(name), to = new URL(name, TO);
  said[name] = [sum(text(new URL(name, FROM))), sum(packed)]; rows.push([name, gzipSync(packed, { level: 9 }).length]);
  if (!existsSync(to) || text(to) !== packed) { old.push(name); if (!CHECK) writeFileSync(to, packed); }
}
const list = JSON.stringify(said, null, 1) + '\n', file = new URL('packed.json', FROM);
if (!existsSync(file) || text(file) !== list) { old.push('packed.json'); if (!CHECK) writeFileSync(file, list); }
console.log(`${rows.length} modules, ${rows.reduce((n, r) => n + r[1], 0)} bytes with gzip; ${CHECK ? 'not up to date' : 'written'}: ${old.join(', ') || 'nothing'}`);
if (CHECK && old.length) process.exit(1);
