/* The page of one tool. Two things happen here, and the page reads complete without either:
     the pictures   Picture · Turn it · Dimensions. "Turn it" shows the 24 views at once (drag sideways, left and right arrow keys)
                    and loads the model (model-view.mjs) only on that click; when the model cannot be shown, the 24 views stay.
     the buying box the arm of the order beside the mass of this tool, and the way to the order once the tool is in the cart.
   Adding, the quantity and what is said about them belong to toolplace.js. */
(function () {
  'use strict';
  var d = document, TP = window.XLToolPlace || {}, words = {};
  try { words = JSON.parse(d.getElementById('tool-words').textContent) || {}; } catch (e) { words = {}; }
  var esc = TP.esc || function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var fill = function (text, values) { return String(text || '').replace(/\{(\w+)\}/g, function (m, k) { return values[k] == null ? '' : values[k]; }); };
  var media = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };

  /* ---------- the pictures ---------- */
  var gal = d.querySelector('[data-gal]');
  if (gal) (function () {
    var stage = gal.querySelector('[data-stage]'), help = gal.querySelector('[data-help]'), cap = gal.querySelector('[data-cap]');
    var sprite = gal.getAttribute('data-turn'), glb = gal.getAttribute('data-glb'), label = fill(words.turn, { name: gal.getAttribute('data-name') });
    var turn = null, host = null, view = null, asked = false, at = 0;
    if (!stage) return;

    function place() {
      turn.style.backgroundPosition = (at % 6) * 20 + '% ' + Math.floor(at / 6) * 100 / 3 + '%';
      turn.setAttribute('aria-valuenow', at * 15);
      turn.setAttribute('aria-valuetext', fill(words.view, { n: at + 1 }));
    }
    function go(to) { at = ((to % 24) + 24) % 24; if (turn) place(); if (view) view.set({ turn: at * 15 }); }

    /* the 24 views: one picture of 6 × 4 tiles. It covers the cover only once it has arrived */
    function build() {
      var picture = new Image();
      turn = d.createElement('div');
      turn.className = 'toolgal__turn';
      turn.hidden = true;
      turn.tabIndex = 0;
      turn.setAttribute('role', 'slider');
      turn.setAttribute('aria-label', label);
      turn.setAttribute('aria-valuemin', '0');
      turn.setAttribute('aria-valuemax', '345');
      place();
      picture.onload = function () { turn.style.backgroundImage = 'url("' + sprite + '")'; if (!view) turn.hidden = false; };
      picture.src = sprite;
      stage.appendChild(turn);
    }

    /* pulling sideways turns the tool, on the cover as well: the first few pixels of a pull bring the 24 views */
    var from = null;
    if (sprite) {
      stage.addEventListener('dragstart', function (e) { e.preventDefault(); });
      stage.addEventListener('pointerdown', function (e) {
        if (e.button || stage.getAttribute('data-view') === 'size' || (view && e.target === view.canvas)) return;
        from = { x: e.clientX, at: at };
      });
      stage.addEventListener('pointermove', function (e) {
        if (!from) return;
        var by = e.clientX - from.x;
        if (!from.pulled) {
          if (Math.abs(by) < 6) return;
          from.pulled = true;
          try { stage.setPointerCapture(e.pointerId); } catch (x) { /* the pointer is gone already */ }
          stage.classList.add('is-held');
          if (stage.getAttribute('data-view') !== 'turn') { var tab = gal.querySelector('[data-value="turn"]'); if (tab) tab.click(); }
        }
        go(from.at + Math.round(by / (stage.clientWidth || 1) * 14));
      });
      ['pointerup', 'pointercancel'].forEach(function (kind) { stage.addEventListener(kind, function () { from = null; stage.classList.remove('is-held'); }); });
    }

    /* the model takes the place of the 24 views at the angle they show. Any failure leaves the 24 views where they are */
    function lost() {
      view = null;
      if (host) { host.remove(); host = null; }
      if (turn) turn.hidden = false;
    }
    function model() {
      if (asked || !glb) return;
      asked = true;
      if (navigator.connection && navigator.connection.saveData) return;
      host = d.createElement('div');
      host.className = 'toolgal__3d';
      stage.appendChild(host);
      var mine = host;
      import('/toolplace/model-view.mjs').then(function (m) {
        return m.open(mine, { src: glb, label: label, help: gal.getAttribute('data-keys') || '', turn: at * 15, onlost: lost });
      }).then(function (v) {
        if (host !== mine) { v.close(); return; }
        view = v;
        if (Math.round(v.turn / 15) !== at) v.set({ turn: at * 15 });
        var held = turn && d.activeElement === turn;
        if (turn) turn.hidden = true;
        if (held) v.canvas.focus({ preventScroll: true });
      }).catch(lost);
    }

    function show(name) {
      stage.setAttribute('data-view', name);
      if (name === 'turn') {
        if (!turn && sprite) build();
        model();
      }
      if (help && cap) {          /* one line under the pictures: what the cover shows, how to turn, where the sizes count from */
        var line = name === 'turn' ? (gal.getAttribute('data-drag') || '') + (media('(pointer: coarse)') ? '' : ' · ' + (gal.getAttribute('data-keys') || ''))
          : name === 'size' ? gal.getAttribute('data-size-help') || '' : '';
        help.textContent = line;
        cap.classList.toggle('is-off', !!line);
      }
    }
    stage.setAttribute('data-view', 'picture');
    /* the frame around the picture is for the keyboard, not for a pull with the mouse */
    stage.addEventListener('pointerdown', function () { stage.classList.add('is-pointed'); }, true);
    d.addEventListener('keydown', function () { stage.classList.remove('is-pointed'); }, true);
    /* left and right turn the tool from its button as well as from the picture; the model has keys of its own */
    gal.addEventListener('keydown', function (e) {
      var by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (stage.getAttribute('data-view') !== 'turn' || (!by && e.key !== 'Home') || e.ctrlKey || e.metaKey || e.altKey || (view && e.target === view.canvas)) return;
      e.preventDefault();
      if (view) view.set({ turn: by ? (Math.round(view.turn / 15) + by) * 15 : 0 }); else go(by ? at + by : 0);
    });
    gal.addEventListener('xl-pick', function (e) { if (e.detail && e.detail.name === 'toolview') show(e.detail.value || 'picture'); });
  })();

  /* ---------- the buying box ---------- */
  var box = d.querySelector('[data-toolbuy]');
  if (box) (function () {
    var slug = box.getAttribute('data-toolbuy'), mass = box.getAttribute('data-mass');
    var arm = box.querySelector('[data-tool-arm]'), go = box.querySelector('[data-tool-go]'), open = box.querySelector('[data-tool-in]');
    var first = arm ? arm.innerHTML : '', drawn = null;
    var kg = function (n) { return String(Math.round(n * 100) / 100) + '\u00a0kg'; };

    function sketch(a) {
      try { return window.XLArmDraw.draw({ kind: a.kind || 'cobot', axes: a.axes, reach_mm: a.mm, payload_kg: a.kg }, { mode: 'row' }); } catch (e) { return '<span></span>'; }
    }
    function draw() {
      var o = null;
      try { o = window.XLOrder.get(); } catch (e) { o = null; }
      var items = (o && o.items) || [], mine = items.filter(function (i) { return i.slug === slug; })[0];
      var has = !!(mine && mine.qty > 0);
      box.classList.toggle('is-in', has);
      if (go) go.hidden = !has || !!(o.arm && o.arm.basalt === 'no');          /* without a base for the arm there is nothing to order yet: the lines below say so */
      if (open) open.hidden = !has;
      if (!arm) return;
      var a = o && o.arm, html;
      if (!a) html = first;
      else {
        var name = TP.armName ? TP.armName(a) : a.model;
        html = '<h2>' + esc(words.your) + '</h2><div class="toolarm">' + sketch(a) + '<b>' + esc(TP.unbroken ? TP.unbroken(name) : name) + '</b>'
          + '<a class="tlink" href="' + esc(words.arms) + '" aria-label="' + esc(words.change_arm) + '">' + esc(words.change) + '</a></div>';
        var no = String((has ? words.not_more : words.not_now) || '');          /* a tool that is in the cart already stays there */
        if (a.basalt === 'no') html += '<p>' + esc(fill(/^[\u4e00-\u9fff]/.test(name) ? no.replace(' {arm}', '{arm}') : no, { arm: name })) + '</p><p><a class="tlink" href="' + esc(words.base) + '#notify">' + esc(words.notify) + '</a></p>';
        else {
          html += '<dl class="toolload"><div><dt>' + esc(words.payload) + '</dt>'
            + (a.kg > 0 ? '<dd>' + kg(a.kg) + '</dd>' : '<dd class="is-none">' + esc(a.own ? words.not_entered : words.no_payload) + '</dd>') + '</div>'
            + '<div><dt>' + esc(words.this) + '</dt>' + (mass ? '<dd>' + esc(mass) + '\u00a0kg</dd>' : '<dd class="is-none">' + esc(words.no_mass) + '</dd>') + '</div></dl>';
          html += o.base ? (mass ? '<p>' + esc(a.basalt === 'plate' ? words.load_plate : words.load) + '</p>' : '')
            : '<p>' + esc(words.no_base) + '</p><p><a class="tlink" href="' + esc(words.base) + '">' + esc(words.pick_base) + '</a></p>';
        }
      }
      if (html !== drawn) { arm.innerHTML = html; drawn = html; }
      box.classList.add('is-drawn');
    }
    window.addEventListener('xl-order', draw);
    draw();
  })();
})();
