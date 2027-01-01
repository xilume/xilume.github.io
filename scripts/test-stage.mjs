#!/usr/bin/env node
/* Offline checks of the film on the homepage (stage/): no network, no browser.
   Run from the repository root:  node scripts/test-stage.mjs
   The film is written in scripts/stage/ and packed into stage/ by scripts/build-stage.mjs.
   The film shows what a language model sends to a tool. So every call in it has to stand in the public description file of that tool,
   with a value the tool takes; only the electric tools of the shop get calls; both arms stay inside the limits of their joints; the blade and
   the lens never point at the viewer. The pages write the same calls under the picture, and below it the words that the five tools store. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as F from '../stage/film.mjs';
import * as K from '../stage/arms.mjs';

const root = new URL('../', import.meta.url), read = (file) => readFileSync(new URL(file, root), 'utf8');
let count = 0, failed = 0;
function test(name, run) { try { run(); count++; console.log(`PASS ${name}`); } catch (err) { failed++; console.error(`FAIL ${name}\n     ${String((err && err.message) || err).split('\n').slice(0, 12).join('\n     ')}`); } }

/* the electric tools of the film and their pages in ToolPlace. Calls belong to these five */
const PAGE = { driver: 'screwdriver', torch: 'work-light', iron: 'clothes-iron', knife: 'carving-knife', glue: 'glue-gun' };
const CARD = Object.fromEntries(Object.entries(PAGE).map(([k, page]) => [k, JSON.parse(read(`toolplace/${page}/tool.json`)).description]));
const value = (v) => (/^".*"$/.test(v) ? v.slice(1, -1) : Number(v));

/* ---------- the files ---------- */
const files = readdirSync(new URL('stage/', root)).filter((f) => f.endsWith('.mjs'));
test('every module that a module asks for is there, and nothing comes from another host', () => {
  for (const f of files) {
    const text = read('stage/' + f);
    for (const m of text.matchAll(/^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/gm)) {
      const at = (m[1] || m[2] || m[3]).split('?')[0];
      assert.ok(at.startsWith('.') || at.startsWith('/'), `${f} imports ${at}`);
      assert.ok(existsSync(new URL(at.startsWith('/') ? '.' + at : 'stage/' + at, root)), `${f} imports ${at}, which is not there`);
    }
    assert.ok(!/https?:\/\/(?!www\.w3\.org\/)/.test(text), `${f} names an address on another host`);
    assert.ok(!/console\.(log|debug)|\bdebugger\b/.test(text), `${f} still talks to the console`);
  }
});
test('the whole film weighs less than 240 kB with gzip, without three.js', () => {
  const size = files.reduce((sum, f) => sum + gzipSync(read('stage/' + f), { level: 9 }).length, 0);
  assert.ok(size < 240e3, `${size} bytes`);
});

test('stage/ is what scripts/build-stage.mjs makes of scripts/stage/', () => {
  const sum = (file) => createHash('sha256').update(read(file).replace(/\r\n/g, '\n')).digest('hex'), said = JSON.parse(read('scripts/stage/packed.json'));
  const mjs = (dir) => readdirSync(new URL(dir, root)).filter((f) => f.endsWith('.mjs')).sort(), run = 'run node scripts/build-stage.mjs';
  assert.deepEqual(Object.keys(said), mjs('scripts/stage/'), `the list in packed.json is old: ${run}`);
  assert.deepEqual(mjs('stage/').filter((f) => !['geo.mjs', 'rig.mjs'].includes(f)), Object.keys(said), 'stage/ holds a module without a source');          // ToolPlace uses these two as well, they are changed where they stand
  for (const [f, [source, packed]] of Object.entries(said)) {
    assert.equal(sum('scripts/stage/' + f), source, `scripts/stage/${f} changed: ${run}`);
    assert.equal(sum('stage/' + f), packed, `stage/${f} was changed by hand: change scripts/stage/${f} and ${run}`);
  }
});

/* ---------- the calls ---------- */
test('every call in the film is a function of the tool, with a value the tool takes', () => {
  assert.ok(F.CALLS.length >= 10);
  for (const c of F.CALLS) {
    assert.ok(CARD[c.tool], `${c.tool} at ${c.c} s has no description file`);
    const control = CARD[c.tool].controls.find((q) => q.name === c.fn), v = value(c.v);
    assert.ok(control, `${c.tool} has no function ${c.fn}`);
    if (control.type === 'level') assert.ok(typeof v === 'number' && v >= control.min && v <= control.max, `${c.fn}(${c.v}) is outside ${control.min} to ${control.max}`);
    else assert.ok(['on', 'off'].includes(v), `${c.fn}(${c.v})`);
    assert.ok(c.on > c.c, `${c.fn}(${c.v}) works before it was sent`);
  }
});
test('every function is back at its off value when the room is over', () => {
  for (const R of F.ROOMS) {
    const last = new Map(F.CALLS.filter((c) => c.room === R.id).map((c) => [`${c.tool} ${c.fn}`, c]));
    for (const [name, c] of last) {
      if (c.tool === 'torch' && c.v !== '0') continue;          /* the lamp goes with the robot into the next room */
      const off = CARD[c.tool].controls.find((q) => q.name === c.fn).off;
      assert.equal(String(value(c.v)), String(off), `${R.id}: ${name}`);
    }
  }
});
test('only the electric tools of the shop get calls', () => {
  assert.ok(F.CALLS.every((c) => PAGE[c.tool]));
});

/* the pages write calls as well: under the picture, in the section about language models, in the last picture */
test('every call written on the two homepages is a function of one of our tools, with a value it takes', () => {
  const FN = {}; for (const card of Object.values(CARD)) for (const c of card.controls) (FN[c.name] ||= []).push(c);
  const words = Object.keys(FN).join('|'), plain = (html) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<\/?(?:a|b|code|em|i|mark|span|strong|wbr)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;|&#34;|&ldquo;|&rdquo;/g, '"');
  for (const page of ['index.html', 'zh-cn/index.html']) {
    const text = plain(read(page)), found = [...text.matchAll(new RegExp(`\\b(${words})\\(([^()]{1,12})\\)`, 'g'))];
    assert.ok(found.length >= 3, `${page}: only ${found.length} calls found`);
    for (const m of found) {
      const [all, name, inside] = m, v = inside.trim(), over = /^\d+$/.test(v) && text.slice(m.index, m.index + 200).includes('LIMIT_ACTIVE');          // the example of a value outside the range names the event right after the call
      const good = over || FN[name].some((c) => (c.type === 'level' ? v === `${c.min}\u2013${c.max}` || (/^\d+$/.test(v) && +v >= c.min && +v <= c.max) : /^"?(on|off|on\/off)"?$/.test(v)));
      assert.ok(good, `${page}: ${all}`);
    }
  }
});
test('both homepages name the rooms, the requests and the calls as the film has them', () => {
  const plain = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').trim();
  for (const [page, lang] of [['index.html', 'en'], ['zh-cn/index.html', 'zh']]) {
    const html = read(page), rooms = JSON.parse(html.match(/\bdata-rooms='([^']*)'/)[1].replace(/&lt;/g, '<').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    assert.deepEqual(rooms.map((r) => r.id), F.ROOMS.map((R) => R.id), `${page}: the rooms in data-rooms`);
    rooms.forEach((r, i) => {
      const R = F.ROOMS[i], button = html.match(new RegExp(`<button\\b[^>]*\\bdata-room="${r.id}"[^>]*>([\\s\\S]*?)</button>`));
      assert.equal(plain(r.ask), R.request[lang], `${page}: what a person asks for in the room ${r.id}`);
      assert.equal(button && plain(button[1]), R.chip[lang], `${page}: the button of the room ${r.id}`);
      for (const [second, call] of r.row) {
        const m = call.match(/^(\w+)\((.+)\)$/), sent = F.CALLS.filter((c) => c.room === R.id && c.fn === m[1]);
        assert.ok(sent.length && (/^(0\u2013100|on\/off)$/.test(m[2]) || sent.some((c) => c.v === m[2])), `${page}: the film never sends ${call} in the room ${r.id}`);
        assert.ok(second >= R.at && second < (F.ROOMS[i + 1]?.at ?? F.LENGTH), `${page}: ${call} at ${second} s is outside the room ${r.id}`);
      }
    });
  }
});
/* the section about language models is written by hand. What it says about a tool has to be what the tool stores */
test('the words, functions and readings of the five tools on both homepages are those of their description files', () => {
  const plain = (html) => html.replace(/<b\b[^>]*\blang="zh-CN"[^>]*>[\s\S]*?<\/b>/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  const all = (html, tag) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]), numbers = (text) => (text.match(/\d+(\.\d+)?/g) || []).sort();
  for (const [page, zh] of [['index.html', false], ['zh-cn/index.html', true]]) {
    const html = read(page).replace(/\r\n/g, '\n');
    for (const [tool, file] of Object.entries(PAGE)) {
      const { card, controls, readings } = CARD[tool], where = `${page}, ${file}`;
      const words = html.match(new RegExp(`<dl class="h-words" data-form="(\\w+)" data-file="/toolplace/${file}/SKILL\\.md"[^>]*>([\\s\\S]*?)</dl>`)); assert.ok(words, `${where}: its words are missing`);
      const fold = html.match(new RegExp(`<div class="h-fine" data-form="${words[1]}"[^>]*>([\\s\\S]*?)(?=<div class="h-fine"|</details>)`)); assert.ok(fold, `${where}: its part for developers is missing`);
      for (const [part, keys] of [[words[2], ['does', 'use', 'avoid']], [fold[1], ['done', 'fail']]]) {
        const said = [...all(part, 'dd'), ...all(part, 'p')].map((text) => text.split('<span class="h-orig" lang="en">'));          // the Chinese page has the Chinese sentence first, then the stored one
        for (const key of keys) {
          const found = said.find((s) => plain(s[zh ? 1 : 0] || '') === card[key]); assert.ok(found, `${where}: the tool stores "${card[key]}" (${key})`);
          if (zh) assert.deepEqual(numbers(plain(found[0])), numbers(card[key]), `${where}: the numbers in "${plain(found[0])}" (${key})`);
        }
      }
      assert.deepEqual(all(all(words[2], 'dd').pop(), 'code').map(plain), controls.flatMap((c) => (c.type === 'level' ? [`${c.name}(${c.min}\u2013${c.max})`] : [`${c.name}("on")`, `${c.name}("off")`])), `${where}: the functions to call`);
      assert.deepEqual(all(fold[1], 'pre').flatMap((pre) => all(pre, 'code')).map((code) => { const f = JSON.parse(plain(code)), v = f.parameters.properties.value; return [f.name, v.type === 'number' ? [v.minimum, v.maximum] : v.enum]; }),
        controls.map((c) => [c.name, c.type === 'level' ? [c.min, c.max] : [c.off, 'on']]), `${where}: the functions as code`);
      for (const c of controls) assert.ok(plain(fold[1]).includes(zh ? `${c.name} 切回 ${c.off}` : `${c.name} to ${c.off}`), `${where}: ${c.name} goes back to ${c.off}`);
      const list = all(fold[1], 'dl').pop(), range = (r) => { const c = controls.find((q) => q.name === r.of); return r.type === 'timer' ? `${r.max} ${r.unit}` : r.labels ? r.labels.join(zh ? ' 或 ' : ' or ') : c ? `${c.min}\u2013${c.max} ${r.unit}` : r.unit; };
      assert.deepEqual(all(list, 'dt').map(plain), readings.map((r) => r.name), `${where}: the readings`);
      all(list, 'dd').forEach((text, i) => assert.ok(plain(text).endsWith(range(readings[i])), `${where}: ${readings[i].name} is "${plain(text)}" and not ${range(readings[i])}`));
      for (const name of all(fold[1], 'th').map(plain)) assert.ok(name === 'tick' || [...controls, ...readings].some((q) => q.name === name), `${where}: the column ${name}`);
    }
  }
});
test('both homepages preload every module that the film loads, and no other', () => {
  const need = new Set(), follow = (file) => {
    if (need.has(file)) return; need.add(file); if (file.startsWith('vendor/')) { for (const m of read(file).matchAll(/\bfrom\s*["'](\.\/[^"']+)["']/g)) follow(new URL(m[1], new URL(file, root)).href.slice(root.href.length)); return; }
    for (const m of read(file).matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/g)) follow(new URL(m[1] || m[2], new URL(file, root)).href.slice(root.href.length));
  };
  follow('stage/player.mjs');
  for (const page of ['index.html', 'zh-cn/index.html']) assert.deepEqual([...read(page).matchAll(/<link rel="modulepreload" href="\/([^"?]+)/g)].map((m) => m[1]).sort(), [...need].sort(), page);
});
test('the wall of the base is turned to the viewer in every room, on both arms', () => {
  for (const R of F.ROOMS) for (const side of ['right', 'left']) { const v = F.TURN && F.TURN[R.id] && F.TURN[R.id][side]; assert.ok(typeof v === 'number' && v >= 0 && v < 360, `${R.id}, ${side}: ${v}`); }
});

/* ---------- the arms ---------- */
const SH = F.SHOULDER, SOLVER = Object.fromEntries(['right', 'left'].map((q) => [q, K.arm(q, { ...K.TEAM, half: SH.x, upper: SH.L1, fore: SH.L2 })]));
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a);
/* between two rooms a wall passes the camera, and each wrist begins anew */
const hidden = (t) => F.WIPES.some((w) => Math.abs(t - w) < 0.36);
const bones = (side, t) => { const s = F.arm(side === 'right' ? F.RIGHT : F.LEFT, t), l = F.lean(t), O = [0, SH.y - l * 0.25, SH.z + l], r = K.solve(SOLVER[side], K.turned(K.aim(sub(s.p, O), s.a, s.f, 0), s.tw || 0)); return { s, r }; };
test('both arms stay inside the limits of their joints and move calmly', () => {
  for (const side of ['right', 'left']) {
    let before = null;
    for (let t = 0; t <= F.LENGTH; t += 0.05) {
      const { s, r } = bones(side, t), when = `${side} at ${t.toFixed(2)} s`;
      assert.ok(r.reach <= 0.95, `${when}: reach ${(100 * r.reach).toFixed(1)} %`);
      assert.ok(r.elbow >= 43, `${when}: elbow ${r.elbow.toFixed(1)} degrees`);
      assert.ok(r.bend <= 110, `${when}: wrist ${r.bend.toFixed(1)} degrees`);
      if (before && !hidden(t)) assert.ok(len(sub(s.p, before)) / 0.05 <= 0.82, `${when}: ${(len(sub(s.p, before)) / 0.05).toFixed(2)} m/s`);
      before = s.p;
    }
  }
});
test('the last picture of the film is the first one again', () => {
  for (const side of ['right', 'left']) assert.ok(len(sub(bones(side, 0).s.p, bones(side, F.LENGTH).s.p)) < 0.002, side);
});
test('neither the blade nor the lens points at the viewer', () => {
  for (let t = 0; t < F.LENGTH; t += 0.05) {
    const c = F.camera(t), eye = [Math.sin(c.az) * Math.cos(c.el), Math.sin(c.el), Math.cos(c.az) * Math.cos(c.el)];
    for (const [side, keys] of [['right', F.RIGHT], ['left', F.LEFT]]) {
      const s = F.arm(keys, t); if (s.tool !== 'knife' && s.tool !== 'torch') continue;
      const l = len(s.a), angle = Math.acos(s.a.reduce((v, q, i) => v + q * eye[i], 0) / l) * 180 / Math.PI;
      assert.ok(angle > 50, `${s.tool} at ${t.toFixed(2)} s: ${angle.toFixed(0)} degrees`);
    }
  }
});

console.log(`${count} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
