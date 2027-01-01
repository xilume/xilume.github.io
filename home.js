/* The behaviour of the homepage. Everything can be read without this file.
   Three parts, each in a function of its own: the page with the film in its first window, the poster of #skill, and what belongs to the shop: the search for the robot arm and the cart. */
(() => {
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)'), save = !!navigator.connection?.saveData;
  let FILM = '/stage/player.mjs';


  /* ---------- the pictures further down: with a mouse they come behind the film or after three seconds, on a phone on the way ---------- */
  let ahead = () => { ahead = () => {}; if (!save && !touch.matches) $$('main img[loading=lazy]').forEach((i) => { if (i.offsetParent) { i.fetchPriority = 'low'; i.loading = 'eager'; } }); };
  addEventListener('load', () => setTimeout(() => ahead(), FILM && !calm.matches && !save ? 3000 : 400), { once: true });

  /* ---------- the film. In a wide window with a mouse it begins by itself. Everywhere else five stills change by themselves, one room after the other, and a tap brings the film ---------- */
  const stage = $('[data-stage]');
  if (stage) {
    /* seconds. LONG: one still. EARLY: where the arm shows a whole call at once, the function stands in the row so much earlier */
    const LONG = 6.4, EARLY = 1.3;
    const rooms = JSON.parse(stage.dataset.rooms), play = $('[data-play]'), start = $('[data-film]'), reel = $('[data-reel]'), buttons = $$('[data-room]'), pic = $('.h-stage__pic', stage), canvas = $('[data-canvas]'), ask = $('[data-ask]'), tells = $$('[data-tell]'), locks = $('small', tells[0]);
    const is = (q) => matchMedia(q).matches, quiet = calm.matches || save, START = '(min-width: 1000px) and (pointer: fine) and (prefers-reduced-motion: no-preference)';          /* START: the same condition stands in home.css and at the first picture of both pages */
    /* auto: the film begins by itself. on: something runs, or will as soon as it is there. asked: the film is wanted. player: it is built. film: it moves. from: its first room. wish: a room chosen while it ran. clock: reads the film for the row under it */
    let auto = !!FILM && !save && is(START), on = false, asked, player, film, from = 0, wish = -1, bounds, clock, room = 0, at = 0, seen = true, last = 0, turn = 0, top, told;
    const bar = (i, share) => buttons.forEach((b, k) => { $('i', b).style.setProperty('--p', k < i ? 1 : k > i ? 0 : Math.max(0, Math.min(1, share)).toFixed(4)); b.setAttribute('aria-pressed', k === i); });
    const fade = (e) => calm.matches || e.animate([{ opacity: 0 }, { opacity: 1 }], 150);
    const enter = (i) => { if (i !== room) { room = i; ask.textContent = rooms[i].ask; locks.textContent = rooms[i].lock; fade(ask); } };
    /* '': the base locks the tool, which has its name in the label. turn(0–100): the tool brings its function. turn(100): the model has written the value, it stands in <b> */
    const tell = (text) => {
      if (text === told) return; told = text; const k = text ? /[–/]/.test(text) ? 1 : 2 : 0, now = tells[k];
      if (k) { $('[data-tool]', now).textContent = rooms[room].tool; const c = $('[data-call]', now), v = $('b', c), [, a, b, z] = text.match(/^(.*\()(.*)(\))$/); if (v) { c.firstChild.data = a; v.textContent = b; if (now.classList.contains('is-on')) fade(v); } else c.textContent = a + b + z; }
      tells.forEach((e) => { e.classList.add('is-told'); e.classList.toggle('is-on', e === now); });
    };
    /* the round button lets things stand and go on. The one on the picture brings the film and stays until it moves */
    const mode = (go) => {
      on = go; const tap = !!FILM && !auto && !film, wait = on && !film && !!(asked || auto);
      play.classList.toggle('is-on', on); play.classList.toggle('is-wait', wait); play.setAttribute('aria-label', play.dataset[wait ? 'wait' : on ? 'pause' : 'go']);
      if (tap) start.classList.toggle('is-wait', wait); start.hidden = !tap; const had = document.activeElement === play; play.hidden = tap && (!on || !!asked || quiet); if (had && play.hidden) start.focus();          /* two signs to play on one picture would be one too many */
    };

    /* --- the stills --- */
    const got = {}, fetched = (i) => { const f = rooms[i].pic[is('(max-width: 700px)') ? 2 : devicePixelRatio >= 1.5 ? 1 : 0]; return got[f] ||= (async () => { const e = document.createElement('div'), p = new Image(); e.className = `h-stage__frame h-next${i ? ' h-near' : ''}`; e.dataset.in = rooms[i].id; e.append(p); p.alt = ''; p.src = f; await p.decode().catch(() => {}); return e; })(); };
    const show = (s) => { at = s; bar(room, s < LONG ? s / LONG : 0); tell(rooms[room].say); };          /* on a still the arm carries the whole call: the three steps belong to the film */
    /* the next one comes over the one before it, in its own size: the first picture of the film is larger. Then the picture below changes, too: that one follows the shape of the window */
    async function still(i, s) {
      const mine = ++turn, p = await fetched(i), base = $('img', pic), { pic: f, alt } = rooms[i], name = (yes) => stage.classList.toggle('is-first', !i && yes); if (mine !== turn || film) return;
      last = 0; enter(i); show(s); pic.parentNode.after(top = p); name(!is(START) || !stage.matches('.is-start'));
      setTimeout(async () => { if (top !== p) return p.remove(); stage.classList.remove('is-start'); name(true); for (const e of $$('source', pic)) if (e.srcset.includes('start')) e.remove(); else e.srcset = f[e.media.includes('max') ? 2 : 1]; base.src = f[0]; base.alt = alt; pic.parentNode.classList.toggle('h-near', !!i); pic.parentNode.dataset.in = rooms[i].id; await base.decode().catch(() => {}); p.remove(); }, 400);
    }
    function beat(t) {
      if (!on || !seen || asked) { last = 0; return; } requestAnimationFrame(beat); const s = at + (last && Math.min(0.1, (t - last) / 1000)), next = (room + 1) % rooms.length; last = t; if (at >= LONG) return;
      if (at < 4 && s >= 4) fetched(next);          /* the next picture is loaded when its turn comes */
      if (s < LONG) show(s); else { at = LONG; from = 0; still(next, 0); }
    }
    const run = (go) => { mode(go); last = 0; if (go) { if (at >= LONG) show(0); requestAnimationFrame(beat); } };

    /* --- the player. A chosen room stands in the bar at once, its tools come when the robot is there --- */
    function read() {
      if (!film) return; const s = film.state(), i = rooms.findIndex((r) => r.id === s.room); if (i < 0) return; if (wish === i) wish = -1;
      enter(wish < 0 ? i : wish); const [a, z] = bounds[room], there = wish < 0; bar(room, there ? (s.at - a) / (z - a) : 0); tell(there && rooms[room].row.filter((x) => x[0] <= s.at).pop()?.[1] || '');
    }
    /* the seconds of the row come from the film. The ones in the page are for a film without them */
    const learn = (F) => F.writes && rooms.forEach((r) => {
      let fn, free = 0; r.row = F.CALLS.filter((c) => c.room === r.id && c.tool === r.is && !c.silent).flatMap((c) => {
        const b = F.brings(c), w = F.writes(c), row = [[w, `${c.fn}(${c.v})`]]; if (fn !== c.fn) row.unshift([Math.max(free, w - b < 0.9 ? w - EARLY : b), `${fn = c.fn}(${F.TOOLS[c.tool].fns[fn].unit ? '0–100' : 'on/off'})`]); free = c.on; return row;
      });
    });
    /* there is no film, or the graphics card has gone: the stills take its place */
    const without = async () => { const i = film ? room : from, had = [start, play].includes(document.activeElement); clearInterval(clock); player?.dispose(); FILM = ''; auto = asked = film = player = null; canvas.hidden = true; stage.classList.remove('has-film', 'is-swap'); mode(on); if (had) play.focus(); await still(i, 0); run(on); };
    const jump = async (p, i) => { if (await p.until(rooms[i].id)) p.show(bounds[i][0]); };
    document.addEventListener('xl-stage', ({ detail: d }) => {
      if (!FILM) return; if (d.type === 'lost') return without();
      if (d.type === 'moves') { film = player; ++turn; if (document.activeElement === start) play.hidden = false, play.focus(); stage.classList.toggle('is-swap', !is(START) || !stage.matches('.is-start')); stage.classList.add('has-film'); stage.classList.remove('is-first'); mode(on); }
      if (film && (d.type === 'playing' || d.type === 'paused')) mode(d.type === 'playing'); read();
    });
    const load = () => asked ||= (async () => {
      let p; try {          /* only with a graphics card: where the processor draws, the page would stand still for seconds */
        await 0; const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }), i = g?.getExtension('WEBGL_debug_renderer_info'); if (!g || /swiftshader|llvmpipe|software|basic render/i.test(g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER))) throw 0; g.getExtension('WEBGL_lose_context')?.loseContext();
        const { Player } = await import(FILM); p = new Player(canvas, { text: () => (is('(max-width: 999px)') ? 0 : 60) });          /* home.css: the canvas begins 60 px before the headline ends */
        canvas.hidden = false; await p.build(); if (!FILM) return p.dispose(); if (canvas.getContext('webgl2').isContextLost()) throw 0; const { ROOMS: R, LENGTH } = p.F; bounds = rooms.map(({ id }) => { const i = R.findIndex((r) => r.id === id); return [R[i].at, R[i + 1]?.at ?? LENGTH]; }); learn(p.F);
        let first = 0; while (first !== from) await jump(p, first = from);          /* somebody may choose another room meanwhile */
        player = p; clock = setInterval(() => { if (on && seen) read(); }, 100); if (on) p.play();
      } catch (e) { if (e) console.warn('film:', e); p?.dispose(); without(); }
      ahead();
    })();
    const press = () => { if (asked || auto) { mode(!on); if (player) on ? player.play() : player.pause(); } else run(!on); }, begin = () => { if (!asked) { if (told) show(LONG); load(); mode(true); } };
    play.addEventListener('click', press); start.addEventListener('click', begin);
    $('.h-stage__box', stage).addEventListener('click', () => { if (!start.hidden) begin(); else if (!on) press(); });
    buttons.forEach((b, i) => b.addEventListener('click', () => { if (film) { wish = i; mode(true); film.pick(rooms[i].id); read(); return; } from = i; if (on && !asked && !auto) mode(false); still(i, LONG); if (player) jump(player, i); }));
    reel.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (buttons.indexOf(document.activeElement) + d + 5) % 5; buttons[i].focus(); buttons[i].click(); });
    new IntersectionObserver((e) => { const v = e[e.length - 1].isIntersecting; if (v && !seen && on && !asked) requestAnimationFrame(beat); seen = v; }).observe(stage);
    bar(0, 0); mode(auto); if (auto) tell(''); else if (!is(START)) told = rooms[0].say; $('img', pic).decode().catch(() => {}).then(() => setTimeout(() => { if (auto) load(); else if (FILM && !quiet && !asked) run(true); }, 100));
  }

  /* ---------- the plain edge of the next sheet goes when somebody scrolls ---------- */
  const moved = () => document.documentElement.classList.add('is-moved'); if (scrollY) moved(); else addEventListener('scroll', moved, { once: true, passive: true });

  /* ---------- one tool in two forms: the sheet shows the tool of the poster above it, whose names choose for both ---------- */
  const two = $('[data-two]'), forms = $$('[data-form]', two);
  addEventListener('h-sk-tool', ({ detail: d }) => {
    if (two.dataset.tool === d?.tool || !forms.some((e) => e.dataset.form === d?.tool)) return;
    two.dataset.tool = d.tool; two.classList.add('is-new'); $('textarea', two)?.remove(); for (const e of forms) e.hidden = e.dataset.form !== d.tool; $$('.h-form__tool img', two).forEach((i) => (i.loading = 'eager'));
  });

  /* its upper edge is plain while less than 80 px of it can be seen. Only when it is near: in a picture of the whole page nothing is covered */
  const low = { near: false, up: true }, edge = (name, margin) => new IntersectionObserver((l) => { const e = l.at(-1); low[name] = e.isIntersecting || e.boundingClientRect.top < 0; two.classList.toggle('is-low', low.near && !low.up); }, { rootMargin: `0px 0px ${margin}` }).observe(two); edge('near', '100%'); edge('up', '-80px');

  /* ---------- the wall of hole patterns: the name hangs from our own, below the last row ---------- */
  const wall = $('.h-wall'), holes = $$('.fw svg', wall);
  new ResizeObserver(() => { const [w, a, z] = [wall, $('.is-basalt', wall), holes.at(-1)].map((e) => e.getBoundingClientRect()), y = a.y + a.height / 2; $('.h-wall__name', wall).style.cssText = `left:${a.x + a.width / 2 - w.x}px;top:${y - w.y}px;height:${z.bottom - y + 46}px`; }).observe(wall);

  /* ---------- the five tools on a phone: the ring stands still, tool and room change, once by themselves. A name chooses, and a finger that moves sideways mixes two of them ---------- */
  const small = matchMedia('(max-width: 700px)'), deck = $('[data-deck]'), jobs = $$('li', deck), names = $$('button', deck); let job = 0, turns, from = null;
  const show = (i) => { i = (i + 5) % 5; if (names[i].ariaPressed === 'true') return; jobs.forEach((e, k) => { e.className = k === i ? 'is-now' : k === job ? 'was' : ''; names[k].ariaPressed = k === i; }); job = i; };
  const pick = (i) => { clearInterval(turns); turns = 0; show(i); }, play = () => { clearInterval(turns); if (turns !== 0) turns = setInterval(() => { show(job + 1); if (!job) { clearInterval(turns); turns = 0; } }, 1500); };
  const mix = (way, p) => jobs.forEach((e, k) => { $('picture', e).style.cssText = p && k === (job + way + 5) % 5 ? `opacity:${p};z-index:3;transition:none` : ''; });
  const drop = (x) => { if (from !== null && Math.abs(x - from) > 40) pick(job + (x < from ? 1 : -1)); from = null; mix(); };
  deck.classList.add('is-deck'); show(0); names.forEach((b, i) => b.addEventListener('click', () => pick(i)));
  deck.addEventListener('focusin', () => pick(job));          /* a keyboard that arrives: the row stands still, otherwise the link under it would go */
  deck.addEventListener('pointerdown', (e) => { clearInterval(turns); from = small.matches && e.pointerType !== 'mouse' && !e.target.closest('button') ? e.clientX : null; });
  deck.addEventListener('pointermove', ({ clientX: x }) => { if (from !== null) mix(x < from ? 1 : -1, Math.min(1, Math.abs(x - from) / innerWidth * 1.6)); });
  deck.addEventListener('pointerup', (e) => drop(e.clientX)); deck.addEventListener('pointercancel', () => { drop(from); if (turns) play(); });          /* a finger that only scrolls: the row goes on */
  deck.addEventListener('click', (e) => { if (small.matches && e.target.closest('picture')) $('a', jobs[job]).click(); });          /* a tap on the picture opens the page of the tool. Wider, the link itself lies over it */

  /* ---------- where the five tools are a strip, the arrow keys move it as well ---------- */
  const strip = $('.h-five'), long = () => { if (strip.scrollWidth > strip.clientWidth + 1) strip.tabIndex = 0; else strip.removeAttribute('tabindex'); };
  long(); addEventListener('resize', long); addEventListener('load', long);

  /* ---------- "Copy these instructions": the skill file of the tool without its front matter, then the two lines that the button and the tool bring (data-end, data-task) ---------- */
  const live = document.createElement('p'); live.className = 'visually-hidden'; live.setAttribute('role', 'status'); document.body.append(live);
  const copy = $('[data-skill]');
  if (copy) {
    const label = $('span', copy), first = label.textContent, kept = {}, now = () => $('.h-words:not([hidden])', two); let rest = 0;
    const get = ({ file, task } = now().dataset) => (kept[file] ||= fetch(file).then((r) => { if (!r.ok) throw r; return r.text(); }).then((s) => s.replace(/^---[^]*?\n---\s*/, '').trim() + '\n\n' + copy.dataset.end + task).catch((e) => { delete kept[file]; throw e; }));
    for (const n of ['pointerenter', 'focus']) copy.addEventListener(n, () => get().catch(() => {}));
    copy.addEventListener('click', async () => {
      const words = now(), t = get();
      try { if (window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': t.then((x) => new Blob([x], { type: 'text/plain' })) })]); else await navigator.clipboard.writeText(await t); }
      catch {          /* not allowed: the text stands in a field, marked */
        let s; try { s = await t; } catch { location.href = words.dataset.file; return; }
        const row = copy.parentNode, f = $('textarea', row) || row.appendChild(document.createElement('textarea')); f.readOnly = true; f.value = s; f.setAttribute('aria-label', first); f.focus(); f.select(); return;
      }
      clearTimeout(rest); copy.style.width = copy.getBoundingClientRect().width + 'px'; label.textContent = live.textContent = copy.dataset.done; copy.classList.add('is-done'); words.classList.remove('is-read'); void words.offsetWidth; words.classList.add('is-read');
      rest = setTimeout(() => { label.textContent = first; live.textContent = copy.style.width = ''; copy.classList.remove('is-done'); }, 2000);
    });
  }

  /* ---------- once: where the drill in the hand can stand, the lamp over the open ring goes on, the tool clicks into the ring by day, the last light goes out with light(0) ---------- */
  if ('IntersectionObserver' in window) {
    /* go: when this share of the height of e is in view, or fills the window, and the page rests for so many milliseconds. Without a rest when somebody is past its upper edge and still sees the lower one. Only the height counts: a picture can be wider than the window */
    const when = (e, share, rest, go) => { let t = 0, there = false, past = false; const wait = () => { clearTimeout(t); if (there || past) t = setTimeout(() => { io.disconnect(); removeEventListener('scroll', wait); go(); }, past ? 0 : rest); };
      const io = new IntersectionObserver((l) => { const x = l[l.length - 1], { top, bottom, height } = x.boundingClientRect; there = x.intersectionRect.height >= share * Math.min(innerHeight, height); past = top < 0 && bottom > 0 && bottom <= innerHeight; wait(); }, { threshold: [...Array(101)].map((_, i) => i / 100) }); io.observe(e); if (rest) addEventListener('scroll', wait, { passive: true }); };
    const ring = $('[data-open]'), end = $('[data-last]'), art = $('.h-click'), below = (e) => e && e.getBoundingClientRect().top > innerHeight * 0.6;
    const duel = $('.h-wrist'); if (!calm.matches && below(duel)) { duel.classList.add('is-one'); for (const e of ['.h-duel__pic', '.h-duel__a > span']) when($(e, duel), 0.92, 150, () => duel.classList.remove('is-one')); }          /* the picture down to the beam, or the words under it */
    if (!calm.matches && below(ring)) { ring.classList.add('is-dark'); when(ring, 0.25, 0, () => ring.classList.remove('is-dark')); }
    /* the circles of the wall and the lines of the sum come one after the other. free: when that has ended, so that the ten lines wait for the 24. */
    let free = 0; const row = (e, parts, lasts, rest) => { if (calm.matches || !below(e)) return; parts.forEach((x, i) => x.style.setProperty('--i', i)); e.classList.add('is-dark');
      when(e, 0.6, rest, () => { const now = performance.now(), at = Math.max(free, now); free = at + lasts; e.style.setProperty('--late', at - now + 'ms'); e.classList.replace('is-dark', 'is-come'); setTimeout(() => e.classList.add('is-done'), free - now); }); };
    row(wall, holes, 2000, 0); $$('.h-sum figure').forEach((e, i) => row(e, $$('.h-lines path', e), 1550, i * 60));
    if (!calm.matches && !save && small.matches && below(deck)) when(deck, 0.7, 200, () => Promise.all($$('img', deck).map((i) => i.decode())).then(play, () => {}));
    if (!calm.matches && end) { end.classList.add('is-lit'); when($('.h-last__frame', end), 0.85, 700, () => end.classList.remove('is-lit')); }
    addEventListener('beforeprint', () => $$('.is-one, .is-dark, .is-lit, .is-low').forEach((e) => e.classList.remove('is-one', 'is-dark', 'is-lit', 'is-low')));          /* on paper everything has come */

    /* the click: rise, turn by 40 degrees, lock, then the blue line, which fades. set(t) draws the second t from pictures 1 to 7: the lower neighbour whole, the upper one coming. Under them, while the arm comes down, 3 once more: there the tool goes on where 1 and 2 end. #h-under: behind the edge of the ring, #h-free: not on it. All numbers stand in data-click of the picture. The picture is a button that plays it again */
    if (art) {
      const { down, dot, turns, gaps, times: T } = JSON.parse(art.dataset.click), all = $$('image', art), way = all.slice(2, 9), [group, spot] = $$('g', art), line = art.lastChild, place = art.closest('figure'), again = $('button', place), words = $$('.h-moves li');
      const soft = (u) => u * u * (3 - 2 * u), firm = (u) => { let a = 0, b = 1, s; for (let n = 12; n--;) { s = (a + b) / 2; if (s * (1.65 * (1 - s) ** 2 + 0.75 * s * (1 - s) + s * s) < u) a = s; else b = s; } return soft(s); };          /* firm: soft start, quick middle, firm stop */
      const set = (t) => {
        const at = ([a, b]) => Math.min(1, Math.max(0, (t - a) / (b - a))), gap = gaps[0] * (1 - soft(at(T.rise))), turn = turns[0] * (1 - firm(at(T.turn))), run = 1 - (1 - at(T.line)) ** 1.6, move = (g) => [g * down[0], g * down[1]];
        let i = 0, u; if (gap) { i = +(gap < gaps[1]); u = soft((gaps[i] - gap) / (gaps[i] - gaps[i + 1])); } else { while (i < 3 && turn > turns[i + 1]) i++; u = (turn - turns[i]) / (turns[i + 1] - turns[i]); i += 2; }
        way.forEach((e, k) => { e.style.opacity = k === i ? +(gap > 0 || u < 0.999) : k === i + 1 ? u : 0; e.setAttribute('transform', `translate(${move(gap - (gaps[k] || 0))})`); e.setAttribute('clip-path', gap && k === i + 1 ? 'url(#h-free)' : 'none'); });
        group.setAttribute('clip-path', gap ? 'url(#h-under)' : 'none');
        const r = turn * Math.PI / 180, m = dot.map(([a, b, c]) => a + b * Math.cos(r) + c * Math.sin(r)), [x, y] = move(gap); spot.firstChild.setAttribute('transform', `matrix(${[...m.slice(0, 4), m[4] + x, m[5] + y]})`);
        const glow = run && 1 - at(T.fade); all[0].style.opacity = 1; all[9].style.opacity = Math.min(run, glow); all[1].style.opacity = +!!gap; all[1].setAttribute('transform', `translate(${move(gap)})`); line.style.strokeDashoffset = 1 - run; line.style.opacity = glow; spot.style.opacity = Math.min(at([T.rise[1], T.turn[0]]), 1 - at([T.turn[1], T.line[0]])); spot.lastChild.style.strokeDashoffset = turn / turns[0];
        const up = gap + 4 * soft(at(T.line)); ['--x', '--y'].forEach((n, i) => place.style.setProperty(n, -up * down[i]));          /* along the axis of the tool, in mm: while the arm comes down the tool stands still */
        words.forEach((w, k) => { w.style.opacity = t > [T.rise, T.turn, T.line][k][0] ? 1 : 0.3; });
      };
      const near = new IntersectionObserver((v) => {
        if (!v.some((e) => e.isIntersecting)) return; near.disconnect(); for (const e of all) e.setAttribute('href', e.dataset.src);
        Promise.all(all.map((e) => Object.assign(new Image(), { src: e.dataset.src }).decode())).then(() => {
          let t = calm.matches ? T.end : below(place) ? 0 : T.line[0], last = 0, id = 0;          /* who is there already sees the line run, nothing jumps back */
          const step = (now) => { t += last && Math.min(0.05, (now - last) / 1000); last = now; set(t); if (t < T.end) id = requestAnimationFrame(step); }, play = () => { cancelAnimationFrame(id); last = 0; id = requestAnimationFrame(step); };
          set(t); if (t < T.end) when(place, 0.5, 0, play); again.hidden = false; again.addEventListener('click', () => { t = 0; play(); });
        }).catch(() => {});
      }, { rootMargin: '600px' }); near.observe(place);
    }
  }

  /* ---------- Safari on paper: it asks the window for the styles, not the sheet. So while it prints, every question about the window and every vw and svh is answered for a sheet of 717 x 1045 px, as in Chrome. A phone keeps its own layout. The rest: home.css ---------- */
  if (CSS.supports('font', '-apple-system-body')) {
    const size = { width: 717, height: 1045, 'aspect-ratio': 717 / 1045, w: 7.17, h: 10.45 }, back = [], end = () => back.splice(0).forEach((f) => f()), held = $$('source[media*=print]').map((s) => [s, new Image()]);
    const put = (o, k, v) => { const was = o[k]; if (v !== was) { o[k] = v; back.push(() => (o[k] = was)); } };
    const fit = (rules) => { for (const r of rules) {
      if (r.media) put(r.media, 'mediaText', r.media.mediaText.replace(/\((min|max)-(width|height|aspect-ratio): ([\d.]+)(?:px| ?\/ ?([\d.]+))\)/g, (_, side, of, a, b = 1) => `(${(side === 'min' ? size[of] >= a / b : size[of] <= a / b) ? 'min' : 'max'}-width: 0px)`));          /* yes: at least 0, no: at most 0 */
      if (r.style) put(r.style, 'cssText', r.style.cssText.replace(/([\d.]+)[sld]?v([wh])\b/g, (_, n, of) => n * size[of] + 'px'));
      if (r.cssRules) fit(r.cssRules);
    } };
    addEventListener('beforeprint', () => {
      if (innerWidth <= 700) return; for (const s of document.styleSheets) if (s.href?.startsWith(location.origin)) fit(s.cssRules);          /* our own sheets, not those of an extension */
      held.forEach(([s, i]) => i.naturalWidth || put(s, 'media', s.media.replace('print', 'speech')));
    });
    addEventListener('afterprint', end); matchMedia('print').addEventListener('change', (e) => e.matches || end());          /* the second comes first, before the window is drawn again */
    addEventListener('load', () => setTimeout(() => { if (innerWidth > 700) { $$('.h-wstill, .site-footer img').forEach((i) => (i.loading = 'eager')); held.forEach(([s, i]) => (i.src = s.srcset)); } }, 4000));          /* the pictures that only the paper asks for. One that is still on its way leaves every sheet white */
  }
})();

(() => {
  /* A person speaks, the number changes, the call runs through the ring, the tool works on the word of its own function.
     said: number in the brackets. now: what the tool has got of it. p: how much of the work is done, 0 to 1 */
  (() => {
    const S = document.querySelector('.h-word'); if (!S) return;

    /* v: first number, ms: time of the work at 100, k: how far the pace follows the number (1: half the number, twice the time), go: way to the start of the work, on: "on" and "off" in place of numbers */
    const T = { turn: { v: 100, ms: 1200, k: 1 }, light: { v: 80 }, heat: { v: 100, ms: 1500, k: 1, go: 400, on: true }, speed: { v: 60, ms: 1920, k: .46 }, feed: { v: 50, ms: 2400, k: 0, go: 300 } }, ALL = Object.keys(T);
    /* the letters of turn before the screw is tight: up in em, degrees */
    const CROOKED = [[.08, -13], [-.06, 9], [.12, -17], [-.04, 12]];
    /* the strokes of feed as a hand writes them, in parts of the picture of the glue */
    const E = ' 118h60c6-20 2-41-17-41c-21 0-38 20-44 41c-7 24-4 45 16 45c18 0 31-12 40-27', PEN = ['M149 55C150 47 146 41 133 41C116 41 107 58 101 76L67 165', 'M73 80H140', 'M158' + E, 'M256' + E, 'M411 92C404 76 388 75 378 78C356 86 345 118 345 141C345 158 355 163 367 163C388 163 404 138 410 110L424 39L399 166'];

    const still = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width: 699px)');
    const $ = (q, e = S) => e.querySelector(q), $$ = (q, e = S) => [...e.querySelectorAll(q)], put = (k, v, e = S) => e.style.setProperty(k, v), is = (names, on) => names.split(' ').forEach((n) => S.classList.toggle('is-' + n, !!on)), later = setTimeout, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (t) => t * t * (3 - 2 * t), one = (q, w) => $$(q + ' [data-who]').forEach((e) => (e.hidden = !e.dataset.who.split(' ').includes(w)));
    const see = $('.h-wsee'), win = $('.h-win'), num = $('.h-wnum'), range = $('input', num), flip = $('button', num), scale = $('.h-wscale'), live = $('[role=status]'), tag = $('.h-wtag p'), codes = $$('.h-wnow > code'), row = $('.h-wpick'), film = $('.h-wfilm'), half = $('h2 b'), says = half.dataset.say.split('|'), spoken = $('[data-who=say]'), picks = $$('[data-tool]', row), calls = $$('.h-wcall'), letters = $$('.h-wl'), glue = $('canvas'), ink = glue.getContext('2d'), wet = document.createElement('canvas'), name = range.getAttribute('aria-label');
    let tool = ALL[0], told = tool, said = T[tool].v, last = said, now = 0, p = 1, busy = false, run = 0, raf = 0, drag = null, near = false, open = false, taken = false, halted = false, typed = '', typedAt = 0, pause = 0, over = 0, speak = 0, top = 1;
    const known = {}, max = () => Math.min(100, said), dark = () => still.matches || !near, wait = (ms, id) => new Promise((r) => later(() => id === run && r(), ms)), done = () => T[tool].ms && !busy && said && p === 1;

    /* the call: numbers of its signs in signs.webp: ( 0 to 9 ) " o n f. On the sleeve it is text */
    const signs = (v) => { const s = [...String(v)]; return [0, ...(T[tool].on ? (v ? [12, 13, 14, 12] : [12, 13, 15, 15, 12]) : s.map((d) => 1 + +d)), 11]; };
    const value = () => (T[tool].on ? `"${said ? 'on' : 'off'}"` : said), call = () => `${tool}(${value()})`, ends = () => (T[tool].on ? '"off"' : 0);
    function write(v, own) {   /* own: by a visitor. Then the hint has done its work */
      if (own && v !== said) known[!!T[tool].on] = 1; if (v) last = Math.min(100, v);
      said = v; halted = false; const g = signs(v), end = g.length - 1, s = [...call()], from = tool.length;
      for (const c of calls) { while (c.children.length <= end) c.append(document.createElement('i')); [...c.children].forEach((e, i) => { if ((e.hidden = i > end)) return; put('--c', 5 + i, e); put('--gx', g[i] % 8, e); put('--gy', g[i] >> 3, e); e.classList.toggle('n', i && i < end); }); }
      tag.innerHTML = s.map((c, i) => `<i${i > from && i < s.length - 1 ? ' class="n"' : ''} style="--i:${i - (s.length - 1) / 2}">${c}</i>`).join(''); $('.h-wcode').textContent = call();
      put('--v', v); put('--len', end - 1); is('over', v > 100); range.value = v; range.setAttribute('aria-valuetext', v > 100 ? `${v}. ${$('[data-who=over]').textContent}` : v); flip.setAttribute('aria-checked', !!v);
    }
    /* the one place beside the number: what to do with it, then what the tool answers. A finished tool is switched off. The lamp stays on */
    function report() {
      const t = T[tool], end = done(); is('hot', t.on && now && !end); codes[0].innerHTML = `${tool}(<b>${end ? ends() : value()}</b>)`; codes[1].textContent = t.on ? `heat_on:\xa0${now && !end ? 'on' : 'off'}` : `${tool}_now:\xa0${t.ms && !busy ? 0 : Math.round(now)}\xa0%`;
      one('.h-wnow', going && small.matches ? 'say' : said > 100 ? 'over' : halted ? 'stop' : !known[!!t.on] ? 'hint' : end ? 'done' : 'in');
    }
    const tell = () => { clearTimeout(speak); speak = later(() => {
      const end = document.documentElement.lang.startsWith('zh') ? '。' : '. ', over = said > 100, words = $(over ? '[data-who=over]' : `small[data-who=${done() ? 'done' : 'in'}]`).textContent;
      live.textContent = [$(`button[data-tool=${tool}] span`, row).textContent, call(), over ? words : words + (done() ? end : ' ') + codes[+!done()].textContent].join(end);          /* "The tool reports turn_now: 60 %" is one sentence */
    }, 300); };
    const bright = (b) => $$('.h-wask button').forEach((e) => e.setAttribute('aria-pressed', e === b)), first = () => $(`.h-wask [data-of=${tool}] button`);
    /* the gold half of the headline: only the words that differ are exchanged */
    function hand(on) {
      taken = on; if (on) bright(); const a = half.textContent, b = says[2 * on + !!T[tool].on], n = b.length; let i = 0, k = 0; if (a === b) return; while (a[i] === b[i]) i++; while (k < Math.min(a.length, n) - i && a[a.length - 1 - k] === b[n - 1 - k]) k++;
      half.innerHTML = `${b.slice(0, i)}<i>${b.slice(i, n - k)}</i>${b.slice(n - k)}`;
    }

    function shine(v) { now = v; if (tool === 'light') put('--lit', v / 100); report(); }
    /* the glue: its picture (six widths, one under the other) is seen where the nozzle has been. From stroke to stroke the nozzle goes two and a half times as fast */
    const strokes = PEN.map((d) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); const l = e.getTotalLength(); return { d: new Path2D(d), l, at: (s) => e.getPointAtLength(s) }; }); let whole = 0;
    strokes.forEach((s, i) => { const a = s.at(s.l), b = strokes[i + 1]?.at(0); whole += s.l + (s.gap = b ? Math.hypot(b.x - a.x, b.y - a.y) / 2.5 : 0); });
    function lay(v) {
      const [g, s] = glue.ink || [], n = Math.round(v / 20), w = g?.naturalWidth, h = g?.naturalHeight / 6; if (!w) return; glue.width = wet.width = w; glue.height = wet.height = h; const x = wet.getContext('2d'); x.imageSmoothingQuality = 'high';
      for (const i of [s, g]) x.drawImage(i, 0, n * i.naturalHeight / 6, i.naturalWidth, i.naturalHeight / 6, 0, 0, w, h); ink.lineCap = ink.lineJoin = 'round'; ink.lineWidth = 18 + 4 * n; glue.k = w / 540; spread(p);
    }
    function spread(x) {
      let s = x * whole, at = strokes[0].at(0); ink.globalCompositeOperation = 'source-over'; ink.setTransform(glue.k, 0, 0, glue.k, 0, 0); ink.clearRect(0, 0, 540, 215);
      if (x < 1) for (let i = 0; s > 0; i++) { const q = strokes[i]; ink.setLineDash([Math.min(s, q.l), 9999]); ink.stroke(q.d); at = q.at(Math.min(s, q.l)); s -= q.l; if (s > 0) { const b = strokes[i + 1].at(0), k = Math.min(1, s / q.gap); at = { x: at.x + (b.x - at.x) * k, y: at.y + (b.y - at.y) * k }; s -= q.gap; } }
      if (x < 1) { ink.globalCompositeOperation = 'source-in'; put('--jx', (at.x - 478) / 100 + 'em'); put('--jy', (at.y - 157) / 100 + 'em'); } ink.setTransform(1, 0, 0, 1, 0, 0); ink.drawImage(wet, 0, 0);
    }
    function pose(x) {
      p = x; put('--p', x.toFixed(4)); put('--done', +(x === 1)); is('away', x < .97); const q = 1 - x; if (tool === 'turn') put('--k', Math.round(q * 64) % 8);   /* screw and bit: eight pictures of a quarter turn, two whole turns for the way */
      if (tool === 'turn') letters.forEach((e, i) => (e.style.transform = q ? `translateY(${CROOKED[i][0] * q}em) rotate(${CROOKED[i][1] * q ** .8}deg)` : '')); else if (tool === 'speed') { const g = clamp((x - .4) / .6, 0, 1); put('--g', soft(g).toFixed(3)); } else if (tool === 'feed' && glue.k) spread(x);
    }
    const frames = (f) => { cancelAnimationFrame(raf); let t0 = 0; const go = (t) => { const d = t0 ? Math.min(200, t - t0) : 16; t0 = t; raf = f(d) ? requestAnimationFrame(go) : 0; }; raf = requestAnimationFrame(go); };
    const glide = (ms, f) => new Promise((r) => { let t = 0; frames((d) => { f((t = Math.min(1, t + d / ms))); return t < 1 || r(); }); });
    const level = (v, ms) => { const a = now; return still.matches ? shine(v) : glide(ms, (t) => shine(a + (v - a) * soft(t))); };
    const stop = () => { cancelAnimationFrame(raf); busy = false; is('run', false); report(); };
    const work = () => new Promise((r) => {
      const t = T[tool]; now = max(); busy = true; is('run', true); report();
      frames((d) => { if (now) pose(Math.min(1, p + d * Math.max(.15, now / 100) ** t.k / t.ms)); const go = now && p < 1; if (!go) { stop(); r(); } return go; });
    });
    function back() { clearTimeout(over); is('back', true); is('down', false); see.offsetWidth; is('back', false); }
    async function through(id) { is('down', true); await new Promise((r) => Promise.allSettled(tag.getAnimations().map((a) => a.finished)).then(() => id === run && r())); over = later(back, T[tool].go ? 620 : 400); }   /* it slides through the ring. Until its last sign is gone, arm and word stand still */
    const start = (id) => { is('take', false); return wait(T[tool].go || 0, id); };
    async function again(id) {   /* the screw comes up, a new cloth, a new line of glue, a whole melon under the lifted knife */
      if (tool === 'turn') return glide(420, (t) => pose(1 - soft(t))); is('swap', true); await wait(tool === 'speed' ? 340 : 170, id); pose(0); lay(max()); is('swap', false); await wait(T[tool].go || 260, id);
    }
    async function obey(id) {   /* the tool answers to a new call */
      const t = T[tool]; if (dark()) { lay(now = max()); return t.ms ? stop() : shine(now); }
      await through(id); if (!t.ms) return level(max(), 260); if (!said) { now = 0; return stop(); } if (p === 1) await again(id); await work();
    }

    /* a new wish of the visitor ends the old one. Was that a tool whose pictures are still on their way, then the name of the tool that is there is marked again: mark(tool) */
    function fresh() { run++; clearTimeout(pause); is('swap', false); if (S.classList.contains('is-down')) back(); return run; }
    /* a sentence: a number, or x and how much of the last one */
    async function say(b, id) { const v = b.dataset.v; bright(b); await wait(370, id); write(v[0] === 'x' ? clamp(Math.round(last * v.slice(1)), 1, 100) : +v, true); if ((halted = !said)) report(); await obey(id); await wait(300, id); tell(); }
    function ask(b, again) { const id = fresh(); mark(tool); hand(false); if (again && tool === 'light' && !still.matches) level(0, 140); say(b, id); }

    const mark = (t) => picks.forEach((b) => { const on = b.dataset.tool === t; b.setAttribute('aria-pressed', on); if (on && small.matches) row.scrollTo({ left: b.offsetLeft - b.offsetWidth / 2, behavior: still.matches ? 'auto' : 'smooth' }); });
    const news = () => { if (told !== tool) S.dispatchEvent(new CustomEvent('h-sk-tool', { bubbles: true, detail: { tool: (told = tool) } })); };   /* the page hears of a choice of the visitor */
    function words(t) {
      tool = t; S.dataset.tool = t; $$('[data-of]', win).forEach((e) => (e.hidden = !e.dataset.of.includes(t))); mark(t);
      range.hidden = !!T[t].on; flip.hidden = !T[t].on; range.setAttribute('aria-label', name.replace(ALL[0], t)); hand(false); bright(first()); spoken.textContent = first().textContent;
    }
    function scene(t, fade) {   /* fade: the new table comes over the one that is left, whose work stays away. The lit one goes at once: its word lies in the picture */
      const old = S.dataset.scene; S.dataset.scene = t; $$('[data-of]', see).forEach((e) => { const me = e.dataset.of, on = me === t, c = e.classList, set = c.contains('h-wset'); e.hidden = !on && !(fade && set && me === old && old !== 'light'); if (set) c.toggle('is-gone', !on); if (fade && on && set) { e.style.zIndex = ++top; c.add('is-come'); } });
      if (fade) { see.offsetWidth; $$('.is-come').forEach((e) => e.classList.remove('is-come')); later(() => S.dataset.scene === t && scene(t), 260); }
    }
    const halt = () => { fresh(); stop(); }, STATES = 'up bare hush mute quiet take down';
    const cut = (f) => { is('cut', true); f(); later(() => is('cut', false), 60); };
    function rest() { delete S.dataset.play; is(STATES, false); mark(tool); bright(first()); write(T[tool].v); lay(said); pose(1); shine(said); stop(); }
    function settle() { halt(); cut(() => { if (S.dataset.play) { if (S.dataset.scene !== tool) scene(tool); rest(); } else { if (said) pose(1); shine(max()); stop(); } }); }   /* a touch, or out of view: everything stands at once */
    const line = () => { const l = $('.h-wline'); l.classList.remove('run'); l.getBoundingClientRect(); l.classList.add('run'); };

    /* the pictures of a tool come when it is needed */
    let got = {}; const side = () => (small.matches ? 's' : 'l'), fetched = (t) => got[t] ||= Promise.all($$(`[data-of=${t}] [data-l],[data-of=${t}][data-l],.h-w${t === 'light' ? 'night' : 'other'}`, see).flatMap((e) => { const u = e.dataset[side()].split(' '), pen = e === glue; if (pen) glue.ink = []; else e.style.backgroundImage = u.map((h) => `url(${h})`); return u.map((h) => { const i = new Image(); i.src = h; if (pen) glue.ink.push(i); return i.decode().then(() => 1, () => 0); }); })).then((ok) => ok.every(Boolean));
    const need = (t) => fetched(t).then((ok) => { is('wait', !ok); if (!ok) got[t] = 0; return ok; });   /* without its pictures the call is there as text */

    /* a change: the arm leaves the picture with its tool. The next table is there with its tool and its word, the brackets are empty. The bare ring comes down onto the tool and closes (blue line). Then the number is written, the call runs through the ring, the work begins.
       how: 'first', 'self', 'last' when the five play by themselves, nothing when a visitor has chosen */
    async function show(t, how) {
      halt(); const id = run, light = t === 'light', end = how === 'last'; if (how !== 'first') { mark(t); await need(t); if (id !== run) return; }
      if (dark()) { cut(() => { words(t); scene(t); rest(); }); if (!how) { news(); tell(); } return; }
      S.dataset.play = 1;
      if (how === 'first') { await wait(400, id); bright(first()); await wait(800, id); }
      else {
        if (tool === 'light') level(0, 200); is('up hush mute quiet', true); await wait(400, id);
        is('bare take', true); is('up', false); words(t); if (!how) news(); scene(t, true); write(T[t].v); lay(said); pose(+(light || end)); shine(light || T[t].on ? 0 : said); await wait(40, id);
        is('bare hush quiet', false); await wait(420, id); line(); await wait(end ? 60 : 430, id);
      }
      is('mute', false); await wait(140 + 90 * String(value()).length, id);
      if (!end) { await through(id); await start(id); await (light ? level(said, 900) : work()); }
      is('take', false); delete S.dataset.play; report(); if (!how) tell();
    }

    /* the five play once by themselves, then the first one stands there again. The next one waits for its pictures and until word and number are in the window */
    let at = -1, going = false, step = 0, slow = navigator.connection; slow = !!slow && (slow.saveData || /2g|3g/.test(slow.effectiveType)); const views = new Set(), seen = () => (open ? 1 : new Promise((r) => views.add(r)));
    async function tour() {
      const id = ++step, mine = () => id === step && going, t = ALL[(at + 1) % 5], t0 = performance.now(), ok = await need(t), late = performance.now() - t0 > 6000; await seen(); if (!mine()) return;   /* late: the line is slow, not the reader */
      if (at < 0) slow ||= !ok || late; else if (!ok) return quit();
      film.hidden = slow || still.matches; at++; const n = at; if (!slow) fetched(ALL[(n + 1) % 5]);
      await show(t, n ? (n === 5 ? 'last' : 'self') : 'first'); if (!mine()) return; if (n === 5 || slow) return quit();
      later(() => mine() && tour(), n ? 1800 : 5000);   /* the first word stands until the sentences are read */
    }
    function quit() { const had = document.activeElement === film; going = false; step++; film.hidden = true; if (had) picks.find((e) => e.dataset.tool === tool).focus({ preventScroll: true }); report(); }          /* the pause sign goes: whoever stands on it comes to the name of the tool */
    function hold(on) { film.classList.toggle('is-paused', on); const a = film.getAttribute('aria-label'); film.setAttribute('aria-label', film.dataset.play); film.dataset.play = a; step++; if (on) settle(); else tour(); }
    film.addEventListener('click', () => hold(!film.classList.contains('is-paused')));

    /* the hand of the visitor */
    function set(raw) { const v = raw > (said > 100 ? 107 : 112) ? 120 : clamp(Math.round(raw), 0, 100); if (v !== said) { if (v === 100 && said < v) { is('stop', true); later(is, 90, 'stop'); } write(v, true); follow(); } }   /* 100 holds for a moment, then 120 */
    function follow() { if (!T[tool].ms) return level(max(), 100); if (said && p < 1) work(); else stop(); }   /* a running piece goes on at the new pace */
    function take() { touched(); fresh(); mark(tool); Object.assign(drag, { on: true, v: said > 100 ? 113 : said, was: said, hand: taken }); hand(true); is('held hand', true); report(); range.focus({ preventScroll: true }); }
    function drop() { const d = drag; drag = null; is('held', false); return d; }
    for (const box of [num, scale]) {
      const pos = (e) => (drag.abs ? (e.clientX - drag.left) / drag.k : drag.v + (e.clientX - drag.x) / drag.k), mine = (f) => (e) => drag?.id === e.pointerId && f(e), on = (n, f) => box.addEventListener('pointer' + n, f);
      on('down', (e) => {
        if (e.button || drag || T[tool].on) return; const abs = box === scale, r = scale.getBoundingClientRect(), touch = e.pointerType === 'touch';
        drag = { id: e.pointerId, x: e.clientX, abs, left: r.left, k: abs ? r.width / 120 : touch ? 2.2 : 3.6 }; box.setPointerCapture(e.pointerId); if (!touch) { e.preventDefault(); take(); if (abs) set(pos(e)); }
      });
      on('move', mine((e) => { if (!drag.on) { if (Math.abs(e.clientX - drag.x) < 4) return; take(); } set(pos(e)); }));
      on('up', mine((e) => { if (!drag.on) { take(); if (drag.abs) set(pos(e)); } if (drop().was !== said || p < 1) send(); }));
      on('cancel', mine(() => { const d = drop(); if (d.on) { write(d.was); follow(); hand(d.hand); } }));
    }
    function send() { obey(++run).then(tell); }
    function key(v) { hand(true); is('hand', false); if (v === said) return report(); fresh(); mark(tool); write(v, true); follow(); pause = later(send, 600); }
    function keys(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || T[tool].on) return; const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; let v = { Home: 0, End: 100 }[e.key];
      if (/^\d$/.test(e.key)) { const t = performance.now(); typed = (t - typedAt < 900 ? typed : '') + e.key; typedAt = t; v = +typed > 100 ? 120 : +typed; }
      else if (d) v = said > 100 ? (d > 0 ? 120 : 100) : said === 100 && d > 0 ? (e.repeat ? 100 : 120) : clamp(said + (e.shiftKey ? Math.sign(d) * 10 : d), 0, 100);
      if (v !== undefined) { e.preventDefault(); key(v); }
    }
    range.addEventListener('keydown', keys); addEventListener('keydown', (e) => { if (near && document.activeElement === document.body && /^Arrow(Left|Right)$/.test(e.key) && S.matches(':hover')) { touched(); keys(e); } });
    range.addEventListener('blur', () => is('hand', false));          /* the ring of the focus comes back after a hand was there */
    range.addEventListener('input', () => { const v = +range.value; touched(); key(v > 100 ? (said > 100 && v < 120 ? 100 : 120) : v); });
    flip.addEventListener('click', () => { fresh(); mark(tool); hand(true); write(said ? 0 : 100, true); send(); });
    /* on the phone a small picture first brings the word into the upper third of the window, then the play begins */
    async function choose(t) {
      const y = $('.h-wword').getBoundingClientRect().top - innerHeight * .24; if (small.matches && Math.abs(y) > 40) { const id = fresh(); mark(t); fetched(t); scrollBy({ top: y, behavior: still.matches ? 'auto' : 'smooth' }); if (!still.matches) await Promise.race([wait(900, id), new Promise((r) => addEventListener('scrollend', () => id === run && r(), { once: true }))]); }
      show(t);
    }
    win.addEventListener('click', (e) => { const b = e.target.closest('button'), { v, tool: t } = b?.dataset || {}; if (v) ask(b); else if (t) choose(t); });
    see.addEventListener('click', (e) => { if (e.target.closest('.h-wword,.h-wtool')) ask(first(), true); });
    /* a finger that moves sideways over the picture goes to the next tool */
    let x0 = null; for (const n of ['down', 'move', 'up', 'cancel']) see.addEventListener('pointer' + n, (e) => {
      if (n === 'down') x0 = small.matches && e.pointerType === 'touch' ? e.clientX : null; if (x0 === null) return; const d = e.clientX - x0;
      put('--dx', (n === 'move' ? clamp(d / 3, -40, 40) : 0) + 'px'); if (n === 'up' && Math.abs(d) > 40) { touched(); show(ALL[(ALL.indexOf(tool) + (d < 0 ? 1 : 4)) % 5]); } if (n !== 'down' && n !== 'move') x0 = null;
    });
    picks.forEach((b) => ['pointerenter', 'pointerdown', 'focus'].forEach((n) => b.addEventListener(n, () => fetched(b.dataset.tool))));
    /* a touch ends every play and keeps the tool that is on. A finger that only scrolls does not */
    function touched() { if (going) { quit(); news(); need(tool); } if (S.dataset.play) settle(); }          /* a keyboard can arrive before the pictures have been asked for */
    for (const n of ['pointerdown', 'click', 'keydown']) S.addEventListener(n, (e) => { if (!e.target.closest('.h-wfilm') && (e.pointerType !== 'touch' || n === 'click' || row.contains(e.target))) touched(); }, true);
    win.addEventListener('focusin', (e) => { if (!film.contains(e.target)) touched(); });          /* so does a keyboard that arrives: otherwise the next tool takes the control away from under it */

    /* the page around it: attribute data-tool, event h-sk-tool { tool }, with from: 'page' when the page sends it */
    function page(t) { if (!T[t]) return (S.dataset.tool = tool); told = t; if (t === tool && !going) return; quit(); if (near) return show(t); halt(); need(t); cut(() => { words(t); scene(t); rest(); }); }
    addEventListener('h-sk-tool', (e) => { if (e.detail?.from === 'page') page(e.detail.tool); });
    new MutationObserver(() => { if (S.dataset.tool !== tool) page(S.dataset.tool); }).observe(S, { attributes: true, attributeFilter: ['data-tool'] });

    let was = small.matches; small.addEventListener('change', () => later(() => { if (was === small.matches) return; was = !was; const had = Object.keys(got); got = {}; Promise.all(had.map(fetched)).then(() => lay(max())); }, 200));
    $$('button', win).forEach((b) => (b.disabled = false)); is('wait', true); words(tool); scene(tool); rest(); going = !still.matches;
    if (going) { S.dataset.play = 1; is('mute', true); bright(); pose(0); report(); } else need(tool);   /* before the first play: the letters are crooked, the brackets are empty */
    new IntersectionObserver((l) => { if (l[l.length - 1].isIntersecting && going && !step) tour(); }, { rootMargin: '100% 0px' }).observe(see);
    const eye = new IntersectionObserver((l) => {
      const was = near; l.forEach((e) => { if (e.target === see) near = e.isIntersecting; else if (small.matches === (e.target !== num)) open = e.intersectionRatio >= (small.matches ? .05 : .9); }); open &&= near;
      if (open) { views.forEach((r) => r()); views.clear(); } if (was && !near && at >= 0) { settle(); if (going && !film.classList.contains('is-paused')) tour(); }
    }, { threshold: [0, .05, .9] }); [see, num, $('.h-wword')].forEach((e) => eye.observe(e));   /* on the phone the upper edge of the word: then half of the picture is there */
  })();
})();

/* Home, the part about ToolPlace.
   "Which robot arm do you have?" finds arms while somebody types, as the band above the products of the shop does: the list of arms
   (/toolplace/arms/list.json) and the search (/toolplace/find.js) are fetched when somebody goes to the field, never before.
   An arm leads to step 2, /toolplace/base/?arm=ID, where the order takes it. The arrow keys choose a line and Enter takes it;
   Enter with no line chosen searches the library, as in the shop.
   Without this script, and until the list is there, the field is a plain search that leads to the library with ?q=.
   "Add to cart" under one of the five tools: with arm and base chosen the tool goes into the order and the shop opens with its cart;
   otherwise the visitor goes where the order starts, and the tool waits there (XLOrder in site.js keeps it). */
(function () {
  'use strict';
  var form = document.querySelector('[data-armfind]');
  var zh = /^zh/i.test(document.documentElement.lang), shop = (zh ? '/zh-cn' : '') + '/toolplace/';

  /* ---------- "Add to cart" ---------- */
  document.addEventListener('click', function (e) {
    var add = e.target.closest ? e.target.closest('[data-added] [data-add]') : null, buy = add && add.closest('[data-buy]'), words = buy && buy.closest('[data-added]'), answer;
    if (!buy || !window.XLOrder || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    try { answer = window.XLOrder.add({ slug: buy.getAttribute('data-buy'), level: buy.getAttribute('data-level'), status: buy.getAttribute('data-status'), en: buy.getAttribute('data-en'), zh: buy.getAttribute('data-zh') }); } catch (err) { return; }
    if (answer === 'in') {
      /* the shop says what happened when it opens: the same place toolplace.js uses for a message that a new page cut short */
      try { if (words && window.XLOrder.kept()) window.sessionStorage.setItem('tp-say', JSON.stringify([Date.now(), words.getAttribute('data-added').split('{name}').join(buy.getAttribute(zh ? 'data-zh' : 'data-en'))])); } catch (err) { /* then the cart alone shows it */ }
      e.preventDefault();
      window.location.href = shop + '#cart';
    } else if (answer === 'base' || answer === 'none') {          /* an arm is chosen: the base page says what comes next, or why there is no base yet */
      e.preventDefault();
      window.location.href = shop + 'base/';
    }          /* 'arm': the link itself leads to the library, which names the tool that waits */
  });

  /* ---------- the finder ---------- */
  var input = form && form.querySelector('input'), list = form && form.querySelector('[role="listbox"]');
  if (!input || !list || !window.fetch || !window.Promise) return;
  var KINDS = { cobot: 'Cobot|协作机械臂', industrial: 'Industrial robot|工业机器人', scara: 'SCARA', desktop: 'Desktop arm|桌面机械臂', dual: 'Dual-arm robot|双臂机器人', palletizer: 'Palletizer|码垛机器人', delta: 'Delta robot|并联机器人' };
  var STATUS = { y: ['full', 'data-yes'], p: ['half', 'data-plate'], a: ['half', 'data-ask'], n: ['not', 'data-no'] };
  var MOST = 8;
  var base = form.getAttribute('data-armfind'), library = form.getAttribute('action');
  var me = (document.querySelector('script[src*="/home.js"]') || {}).src || '', ver = (me.match(/[?&]v=([\w.-]+)/) || [])[1];
  var wanted = null, arms = null, index = null, lines = [], sel = -1, typing = false, telling = 0;
  var say = document.createElement('p');
  say.className = 'visually-hidden';
  say.setAttribute('role', 'status');
  form.appendChild(say);

  function text(key, values) {
    var t = form.getAttribute(key) || '';
    Object.keys(values || {}).forEach(function (k) { t = t.split('{' + k + '}').join(values[k]); });
    return t;
  }
  function el(tag, words, cls) {
    var n = document.createElement(tag);
    if (words != null) n.textContent = words;
    if (cls) n.className = cls;
    return n;
  }
  /* list.json and find.js, once, when somebody goes to the field. If one of them does not arrive the field stays a plain search */
  function fetchAll() {
    wanted = wanted || Promise.all([
      window.fetch(shop.replace(/^\/zh-cn/, '') + 'arms/list.json').then(function (r) { if (!r.ok) throw new Error('list.json ' + r.status); return r.json(); }),
      window.XLFind ? null : new Promise(function (done, fail) {
        var s = document.createElement('script');
        s.src = '/toolplace/find.js' + (ver ? '?v=' + ver : '');
        s.onload = done;
        s.onerror = function () { fail(new Error('find.js')); };
        document.head.appendChild(s);
      })
    ]).then(function (got) {
      var data = got[0], at = {}, rows;
      if (!data || !Array.isArray(data.arms) || !Array.isArray(data.columns) || !window.XLFind) throw new Error('list.json');
      data.columns.forEach(function (name, i) { at[name] = i; });
      arms = {};
      rows = data.arms.map(function (r) {
        var maker = (data.makers || [])[r[at.maker]] || [], kind = (data.kinds || [])[r[at.kind]] || '';
        var a = { id: r[at.id], maker: maker[0] || '', makerZh: maker[1] || '', model: r[at.model], kg: r[at.kg] || 0, mm: r[at.mm] || 0, basalt: r[at.basalt] };
        arms[a.id] = a;
        return {
          key: a.id, model: a.model, makers: [a.maker, a.makerZh, a.maker === 'Universal Robots' ? 'UR' : ''].filter(Boolean), also: String(r[at.also] || '').split('|').filter(Boolean),
          words: [KINDS[kind], r[at.series], a.kg && a.kg + ' kg', a.mm && a.mm + ' mm', r[at.axes] && r[at.axes] + ' axes', r[at.axes] && r[at.axes] + '轴'].filter(Boolean).join('|')
        };
      });
      return new Promise(function (go) { setTimeout(function () { go(rows); }, 250); });          /* not while the finger is still on the field: building the index takes a slow phone a quarter of a second */
    }).then(function (ready) {
      index = window.XLFind.arms(ready);
      later(learn);
      input.setAttribute('role', 'combobox');
      input.setAttribute('aria-autocomplete', 'list');
      input.setAttribute('aria-controls', list.id);
      input.setAttribute('aria-expanded', 'false');
      if (document.activeElement === input) draw();
    }).catch(function (err) {
      index = null;
      if (window.console) console.warn('Arm finder not started:', err.message);
    });
    return wanted;
  }

  /* what the corrections of a misspelt model need is worked out in small parts while nothing else happens: otherwise the first typing error waits for it */
  function later(work) { if (window.requestIdleCallback) window.requestIdleCallback(work, { timeout: 600 }); else setTimeout(work, 60); }
  function learn(left) { if (index && index.learn && !index.learn(left && left.timeRemaining ? Math.min(12, Math.max(3, left.timeRemaining())) : 6)) later(learn); }

  /* the number of arms, or that there is none, for a screen reader: when the typing pauses, not after every letter */
  function tell(words) { clearTimeout(telling); telling = setTimeout(function () { if (say.textContent !== words) say.textContent = words; }, 500); }

  function shut() {
    tell('');
    list.hidden = true;
    lines = [];
    sel = -1;
    if (index) input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function mark() {
    lines.forEach(function (li, i) { li.setAttribute('aria-selected', i === sel ? 'true' : 'false'); });
    if (sel >= 0) { input.setAttribute('aria-activedescendant', lines[sel].id); if (lines[sel].scrollIntoView) lines[sel].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  function line(href, cls) {
    var li = el('li', null, cls), a = el('a');
    li.id = 'home-arm-' + lines.length;
    li.setAttribute('role', 'option');
    a.href = href;
    a.tabIndex = -1;          /* the field keeps the focus; the arrow keys move through the lines */
    li.appendChild(a);
    list.appendChild(li);
    lines.push(li);
    return a;
  }
  function draw() {
    var q = input.value.trim().slice(0, 80), hits, near = '', to = library + '?q=' + encodeURIComponent(q);
    if (!index || !q) return shut();
    hits = index.find(q);
    if (!hits) return shut();          /* nothing to search for yet */
    if (!hits.length && (near = index.near(q))) hits = index.find(near) || [];
    list.textContent = '';
    lines = [];
    if (near && hits.length) list.appendChild(el('li', text('data-near', { q: q, near: near }), 'home-find__note')).setAttribute('role', 'presentation');
    hits.slice(0, MOST).forEach(function (hit) {
      var arm = arms[hit.key], state = STATUS[arm.basalt] || STATUS.a, a = line(base + '?arm=' + encodeURIComponent(arm.id));
      a.appendChild(el('strong', arm.model));
      a.appendChild(el('span', [zh && arm.makerZh || arm.maker, arm.kg && arm.kg + '\u00a0kg', arm.mm && arm.mm + '\u00a0mm'].filter(Boolean).join(' \u00b7 ')));
      a.appendChild(el('span', text(state[1]), 'status status--' + state[0]));
    });
    if (hits.length > MOST) line(near ? library + '?q=' + encodeURIComponent(near) : to, 'home-find__more').textContent = text('data-all', { n: hits.length });
    if (!hits.length) {          /* the entry by hand opens with the name in it; and the robots with two arms, as the page shows them */
      line(to + '#own', 'home-find__none').textContent = text('data-none', { q: q });
      line(library + '?kind=dual&base=y', 'home-find__more').textContent = text('data-dual');
    }
    sel = -1;
    mark();
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    tell(!hits.length ? text('data-none', { q: q }) : near ? text('data-near', { q: q, near: near }) : text(hits.length === 1 ? 'data-found-1' : 'data-found', { n: hits.length }));
  }

  input.addEventListener('focus', function () { fetchAll(); draw(); });
  input.addEventListener('pointerenter', fetchAll);
  input.addEventListener('compositionstart', function () { typing = true; });
  input.addEventListener('compositionend', function () { typing = false; draw(); });
  input.addEventListener('input', function (e) { fetchAll(); if (!typing && !e.isComposing) draw(); });          /* not while an input method is still composing the word */
  input.addEventListener('keydown', function (e) {
    if (e.isComposing || typing) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && lines.length) {
      e.preventDefault();
      sel = sel < 0 ? (e.key === 'ArrowDown' ? 0 : lines.length - 1) : (sel + (e.key === 'ArrowDown' ? 1 : lines.length - 1)) % lines.length;
      mark();
    } else if (e.key === 'ArrowDown' && list.hidden) draw();
    else if (e.key === 'Enter' && !list.hidden && lines[sel]) {
      e.preventDefault();
      window.location.href = lines[sel].firstChild.href;
    } else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); shut(); }
  });
  input.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== input) shut(); }, 160); });          /* a click on a line comes first */
  list.addEventListener('mousedown', function (e) { e.preventDefault(); });          /* the field keeps the focus while a line is clicked */
  document.addEventListener('pointerdown', function (e) { if (!form.contains(e.target)) shut(); });
  form.addEventListener('submit', function (e) { if (!input.value.trim()) { e.preventDefault(); window.location.href = library; } });          /* nothing typed: the whole library */
})();
