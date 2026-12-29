/* The drawing of a robot arm, made from its data by one function. No maker's photograph is used anywhere.
     XLArmDraw.draw({ kind, axes, reach_mm, payload_kg }, { mode, w, h, labels, scale, flangeX, rail })   returns an SVG string
     XLArmDraw.kinds                                                                                    the seven builds it knows

   What the data decides:
     kind         the build of the arm: cobot, desktop, industrial, palletizer, scara, delta, dual
     axes         every rotary axis has its mark: a circle with a dot turns out of the page, a double line across a link turns about that link
     reach_mm     the length of the links (and the envelope arc, which is true to scale within one drawing)
     payload_kg   the thickness of the links
   A figure that is missing is drawn as a common arm of that kind: 900 mm, 6 axes, 1 kg.

   mode: "row"     small, for a line of a table: outline and joints only (56 x 44)
         "card"    for a card: all marks, standing on a common floor line; the size follows the reach gently (232 x 128)
         "plate"   large, with the reach arc and two figures: labels { reach: "850 mm", payload: "5 kg" } (300 x 250)
         "stack"   for the cart: the arm is mirrored so that its flange stands at flangeX, and a rail runs from the flange to the lower
                   edge, where the base hangs. rail: "line", "dash" (nothing hangs there yet) or nothing (144 x 132)
   scale: "fit" fills the box; otherwise row and card keep a common size for a common reach.
   Runs in the browser (window.XLArmDraw) and in Node (module.exports). No dependencies. First version by the frame; owner: arms. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.XLArmDraw = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var INK = '#0b1326', PAPER = '#ffffff', SOFT = '#7c8698';          /* a drawing is ink on white: blue is kept for links and choices */
  var SIZE = { row: [56, 44], card: [232, 128], plate: [300, 250], stack: [144, 132] };
  var sin = Math.sin, cos = Math.cos, PI = Math.PI;
  function rad(d) { return d * PI / 180; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function add(p, q, k) { return [p[0] + q[0] * (k === undefined ? 1 : k), p[1] + q[1] * (k === undefined ? 1 : k)]; }
  function dir(a) { return [cos(a), sin(a)]; }
  function unit(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function figure(v, otherwise) { v = Number(v); return v > 0 && isFinite(v) ? v : otherwise; }

  /* how thick an arm is: half the diameter of its tubes in millimetres, from the payload, kept in proportion to the reach */
  function tube(kg, reach) {
    var d = 34 * Math.pow(Math.max(kg || 1, 0.2), 0.38) + 18;
    return clamp(d / 2, reach * 0.034, reach * 0.078);
  }

  /* ---------- the arms, in millimetres, y up, origin under the first axis on the floor. F: where a base goes on ---------- */
  function serial(arm) {
    var R = arm.reach_mm, n = arm.axes, kind = arm.kind, r = tube(arm.payload_kg, R), parts = [];
    var heavy = kind === 'industrial' || kind === 'palletizer', desk = kind === 'desktop';
    var a1 = R * (heavy ? 0.45 : 0.46), a2 = R * (heavy ? 0.42 : 0.40), a3 = R - a1 - a2;
    var hs = Math.max(R * (heavy ? 0.27 : desk ? 0.2 : 0.17), r * (heavy ? 4.2 : 3.3));
    var p1 = rad(kind === 'palletizer' ? 70 : heavy ? 77 : desk ? 98 : 66), p2 = rad(kind === 'palletizer' ? -16 : heavy ? -9 : desk ? -30 : -22);
    var S = [0, hs], E = add(S, dir(p1), a1), W = add(E, dir(p2), a2), F = [W[0], W[1] - a3];
    var rl = desk ? r * 0.82 : r, rh = rl * (heavy ? 0.6 : 0.8);

    if (desk) {                                     /* a block on a desk */
      parts.push({ t: 'rect', x: -r * 2.6, y: 0, w: r * 5.2, h: r * 1.9, rx: r * 0.3 });
      parts.push({ t: 'rect', x: -r * 1.05, y: r * 1.9, w: r * 2.1, h: hs - r * 1.9, rx: 0 });
    } else if (heavy) {                             /* a cast foot and a turret */
      var hf = hs * 0.36;
      parts.push({ t: 'poly', pts: [[-r * 2.5, 0], [r * 2.5, 0], [r * 1.7, hf], [-r * 1.7, hf]] });
      parts.push({ t: 'rect', x: -r * 1.55, y: hf, w: r * 3.1, h: hs - hf, rx: 0 });
    } else {                                        /* a flange and a round column */
      parts.push({ t: 'rect', x: -r * 2.1, y: 0, w: r * 4.2, h: r * 0.45, rx: 0 });
      parts.push({ t: 'rect', x: -r * 1.3, y: r * 0.45, w: r * 2.6, h: hs - r * 0.45, rx: 0 });
    }
    /* axis 1 turns about the column */
    parts.push({ t: 'seam', a: [0, 0], b: S, at: heavy ? 0.56 : desk ? 0.62 : 0.5, r: heavy ? r * 1.55 : desk ? r * 1.05 : r * 1.3, fine: true });

    if (kind === 'palletizer') {                    /* the rods that keep the wrist level */
      var back = [-sin(p1), cos(p1)], up2 = [-sin(p2), cos(p2)];
      var q1 = add(S, back, r * 1.9), q2 = add(E, back, r * 1.9), q3 = add(E, up2, r * 1.7), q4 = add(W, up2, r * 1.7);
      parts.push({ t: 'poly', pts: [E, q2, q3] });
      parts.push({ t: 'line', a: q1, b: q2 }, { t: 'line', a: q3, b: q4 });
      parts.push({ t: 'pin', c: q1, r: r * 0.3 }, { t: 'pin', c: q2, r: r * 0.3 }, { t: 'pin', c: q3, r: r * 0.3 }, { t: 'pin', c: q4, r: r * 0.3 });
      parts.push({ t: 'poly', pts: [add(W, [-r * 0.5, 0]), add(q4, [-r * 0.4, 0]), add(q4, [r * 0.4, 0]), add(W, [r * 0.5, 0])] });
    }
    if (heavy) {
      var u2 = dir(p2);
      parts.push({ t: 'taper', a: S, b: E, ra: r * 1.12, rb: r * 0.84 });
      parts.push({ t: 'cap', a: add(E, u2, -r * 2.5), b: E, r: r * 0.92, square: true });          /* the motor behind the elbow */
      parts.push({ t: 'taper', a: E, b: W, ra: r * 0.84, rb: r * 0.58 });
      parts.push({ t: 'cap', a: W, b: add(F, [0, r * 0.3]), r: rh });
    } else {
      parts.push({ t: 'cap', a: S, b: E, r: rl });
      parts.push({ t: 'cap', a: E, b: W, r: rl * 0.92 });
      parts.push({ t: 'cap', a: W, b: add(F, [0, r * 0.3]), r: rh });
    }
    /* axes that turn about a link */
    if (n >= 7) parts.push({ t: 'seam', a: S, b: E, at: 0.52, r: heavy ? r * 0.97 : rl });
    if (n >= 6) parts.push({ t: 'seam', a: E, b: W, at: 0.36, r: heavy ? r * 0.74 : rl * 0.92 });
    parts.push({ t: 'seam', a: W, b: F, at: 0.62, r: rh, fine: true });
    /* axes that turn out of the page */
    parts.push({ t: 'joint', c: S, r: heavy ? r * 1.5 : rl * 1.3 });
    parts.push({ t: 'joint', c: E, r: heavy ? r * 1.22 : rl * 1.2 });
    if (n >= 5 && kind !== 'palletizer') parts.push({ t: 'joint', c: W, r: heavy ? r * 0.86 : rl * 1.06 });
    else parts.push({ t: 'pin', c: W, r: rl * 0.5 });
    /* the tool flange: the one solid part, because everything in this shop goes on it */
    var fw = kind === 'palletizer' ? r * 1.7 : rh * 1.25, fh = Math.max(r * 0.34, R * 0.012);
    parts.push({ t: 'flange', x: F[0] - fw, y: F[1], w: fw * 2, h: fh });
    return { parts: parts, floor: true, desk: desk, foot: r * (heavy ? 2.5 : desk ? 2.6 : 2.1), S: S, F: [F[0], F[1] - fh], R: R };
  }

  function scara(arm) {
    var R = arm.reach_mm, r = tube(arm.payload_kg, R) * 0.95, parts = [];
    var H = Math.max(R * 0.4, r * 6), y1 = H + r * 0.9, x2 = R * 0.54, rr = r * 0.82;
    parts.push({ t: 'rect', x: -r * 2.1, y: 0, w: r * 4.2, h: r * 0.9, rx: 0 });
    parts.push({ t: 'rect', x: -r * 1.5, y: r * 0.9, w: r * 3, h: H - r * 0.9, rx: 0 });
    parts.push({ t: 'cap', a: [0, y1], b: [x2, y1], r: rr });
    parts.push({ t: 'cap', a: [x2, y1 - r * 0.25], b: [R, y1 - r * 0.25], r: rr * 0.9 });
    parts.push({ t: 'rect', x: -r * 1.25, y: y1 - rr * 1.25, w: r * 2.5, h: rr * 2.9, rx: r * 0.2 });                     /* axis 1 */
    parts.push({ t: 'rect', x: x2 - r * 1.05, y: y1 - rr * 1.5, w: r * 2.1, h: rr * 3.3, rx: r * 0.2 });                  /* axis 2 */
    var qb = y1 - Math.max(R * 0.3, r * 4.2), qt = y1 + R * 0.26, fh = Math.max(r * 0.34, R * 0.014);
    parts.push({ t: 'rect', x: R - r * 0.26, y: qb, w: r * 0.52, h: qt - qb, rx: 0 });                                    /* the quill, axis 3 */
    parts.push({ t: 'rect', x: R - r * 0.95, y: y1 - rr * 1.3, w: r * 1.9, h: rr * 3.2, rx: r * 0.2 });
    parts.push({ t: 'rect', x: R - r * 0.5, y: qt, w: r, h: r * 0.3, rx: 0 });
    parts.push({ t: 'updown', x: R + r * 1.7, y1: qb + r * 0.4, y2: y1 - rr * 1.9 });
    parts.push({ t: 'seam', a: [R, y1 - rr * 1.3], b: [R, qb], at: 0.72, r: r * 0.26, fine: true });                       /* axis 4 */
    parts.push({ t: 'flange', x: R - r * 0.8, y: qb, w: r * 1.6, h: fh });
    return { parts: parts, floor: true, foot: r * 2.1, S: [0, y1], F: [R, qb - fh], R: R, flat: true };
  }

  function delta(arm) {
    var R = arm.reach_mm, n = arm.axes, parts = [], t = R * 0.032;
    var top = R * 0.86, hp = R * 0.14, ex = R * 0.43, ey = top - R * 0.2;
    parts.push({ t: 'hatch', x: -R * 0.42, y: top + R * 0.06, w: R * 0.84 });
    parts.push({ t: 'rect', x: -R * 0.31, y: top, w: R * 0.62, h: R * 0.06, rx: 0 });
    /* the arm at the back, seen end on */
    parts.push({ t: 'cap', a: [0, top - t], b: [0, top - R * 0.12], r: t * 0.9 });
    parts.push({ t: 'line', a: [-t * 0.5, top - R * 0.12], b: [-t * 0.5, hp + t] }, { t: 'line', a: [t * 0.5, top - R * 0.12], b: [t * 0.5, hp + t] });
    [-1, 1].forEach(function (k) {
      var P = [k * R * 0.2, top - t * 0.2], El = [k * ex, ey];
      parts.push({ t: 'cap', a: P, b: El, r: t });
      parts.push({ t: 'line', a: add(El, [-t * 0.7, 0]), b: [k * R * 0.085 - t * 0.7, hp + t * 0.6] }, { t: 'line', a: add(El, [t * 0.7, 0]), b: [k * R * 0.085 + t * 0.7, hp + t * 0.6] });
      parts.push({ t: 'pin', c: El, r: t * 0.55 });
      parts.push({ t: 'joint', c: P, r: t * 1.5 });
    });
    parts.push({ t: 'joint', c: [0, top - t * 0.2], r: t * 1.5 });
    parts.push({ t: 'rect', x: -R * 0.11, y: hp, w: R * 0.22, h: t * 1.3, rx: 0 });
    if (n >= 4) parts.push({ t: 'seam', a: [0, hp], b: [0, hp - R * 0.06], at: 0.1, r: R * 0.03, fine: true });
    parts.push({ t: 'rect', x: -R * 0.028, y: hp - R * 0.05, w: R * 0.056, h: R * 0.05, rx: 0 });
    parts.push({ t: 'flange', x: -R * 0.05, y: hp - R * 0.05, w: R * 0.1, h: R * 0.018 });
    return { parts: parts, floor: false, S: [0, hp - R * 0.068], F: [0, hp - R * 0.068], R: R, hang: true };
  }

  function dual(arm) {
    var R = arm.reach_mm, per = Math.round(arm.axes / 2), r = tube(arm.payload_kg, R) * 0.9, parts = [], hand = null;
    var hs = R * 0.8, rl = r * 0.86, rh = rl * 0.78, tw = r * 2.4, fh = Math.max(r * 0.34, R * 0.014);
    parts.push({ t: 'rect', x: -r * 3.4, y: 0, w: r * 6.8, h: r * 0.8, rx: 0 });
    parts.push({ t: 'rect', x: -r * 1.5, y: r * 0.8, w: r * 3, h: hs - r * 2.6, rx: 0 });
    parts.push({ t: 'rect', x: -tw, y: hs - r * 2, w: tw * 2, h: r * 3.6, rx: r * 0.7 });          /* the chest carries both shoulders */
    [-1, 1].forEach(function (k) {
      /* elbows out, hands in front: the forearm points at the viewer, so it is drawn short */
      var S = [k * (tw + rl * 0.5), hs], E = add(S, [k * cos(rad(-52)), sin(rad(-52))], R * 0.44), W = add(E, [k * cos(rad(166)), sin(rad(166))], R * 0.3), F = [W[0], W[1] - R * 0.17];
      parts.push({ t: 'cap', a: S, b: E, r: rl }, { t: 'cap', a: E, b: W, r: rl * 0.92 }, { t: 'cap', a: W, b: add(F, [0, r * 0.3]), r: rh });
      if (per >= 7) parts.push({ t: 'seam', a: S, b: E, at: 0.52, r: rl });
      if (per >= 6) parts.push({ t: 'seam', a: E, b: W, at: 0.4, r: rl * 0.92 });
      parts.push({ t: 'seam', a: W, b: F, at: 0.62, r: rh, fine: true });
      parts.push({ t: 'joint', c: S, r: rl * 1.3 }, { t: 'joint', c: E, r: rl * 1.2 }, { t: 'joint', c: W, r: rl * 1.06 });
      parts.push({ t: 'flange', x: F[0] - rh * 1.25, y: F[1], w: rh * 2.5, h: fh });
      if (k > 0) hand = [F[0], F[1] - fh];
    });
    return { parts: parts, floor: true, foot: r * 3.4, S: [r * 2.2, hs], F: hand, R: R, two: true };
  }

  function build(arm) {
    var kind = arm && arm.kind, reach = figure(arm && arm.reach_mm, kind === 'scara' ? 600 : kind === 'delta' ? 1100 : kind === 'dual' ? 560 : 900);
    var known = { kind: kind, reach_mm: reach, payload_kg: figure(arm && arm.payload_kg, 1), axes: figure(arm && arm.axes, kind === 'dual' ? 14 : kind === 'scara' || kind === 'delta' ? 4 : 6) };
    return kind === 'scara' ? scara(known) : kind === 'delta' ? delta(known) : kind === 'dual' ? dual(known) : serial(known);
  }

  /* ---------- from millimetres to a picture ---------- */
  function extent(parts) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    function take(p, m) { m = m || 0; x0 = Math.min(x0, p[0] - m); x1 = Math.max(x1, p[0] + m); y0 = Math.min(y0, p[1] - m); y1 = Math.max(y1, p[1] + m); }
    parts.forEach(function (p) {
      if (p.t === 'rect' || p.t === 'flange') { take([p.x, p.y]); take([p.x + p.w, p.y + (p.t === 'flange' ? -p.h : p.h)]); }
      else if (p.t === 'poly') p.pts.forEach(function (q) { take(q); });
      else if (p.t === 'cap') { take(p.a, p.r); take(p.b, p.r); }
      else if (p.t === 'taper') { take(p.a, p.ra); take(p.b, p.rb); }
      else if (p.t === 'joint' || p.t === 'pin') take(p.c, p.r);
      else if (p.t === 'line') { take(p.a); take(p.b); }
      else if (p.t === 'hatch') { take([p.x, p.y]); take([p.x + p.w, p.y + p.w * 0.05]); }
      else if (p.t === 'updown') { take([p.x, p.y1]); take([p.x, p.y2]); }
    });
    return [x0, y0, x1, y1];
  }
  function f(v) { return (Math.round(v * 100) / 100).toString(); }

  function draw(arm, opt) {
    opt = opt || {};
    var mode = SIZE[opt.mode] ? opt.mode : 'card', w = opt.w || SIZE[mode][0], h = opt.h || SIZE[mode][1];
    var row = mode === 'row', plate = mode === 'plate', stack = mode === 'stack';
    var g = build(arm), box = extent(g.parts), sw = row ? 1 : plate ? 1.5 : 1.25;
    var padX = row ? 3 : plate ? 18 : stack ? 6 : 10, padTop = row ? 3 : plate ? 16 : 8, padBot = row ? 3.5 : plate ? 40 : stack ? 16 : 9.5;
    var env = plate && !g.hang && !g.two;
    /* with the arc, the picture has to hold the whole reach */
    var ex1 = env ? Math.max(box[2], g.S[0] + g.R) : box[2], ey1 = env && !g.flat ? Math.max(box[3], g.S[1] + g.R * 0.985) : box[3];
    var bw = ex1 - box[0], bh = ey1 - box[1];
    var fit = Math.min((w - 2 * padX) / bw, (h - padTop - padBot) / bh), s = fit;
    if (!plate && !stack && opt.scale !== 'fit') {
      /* a common size for a common reach, and gently more for more: the square root, not the reach itself */
      var want = (h - padTop - padBot) * 0.74 * clamp(Math.pow(g.R / 900, 0.42), 0.74, 1.34);
      s = Math.min(fit, want / (box[3] - box[1]));
    }
    /* in the cart the flange of a one-armed robot on the floor stands at flangeX, so that the base hangs straight under it */
    var at = stack && typeof opt.flangeX === 'number' ? opt.flangeX : null, straight = at !== null && !g.hang && !g.two, mirror = stack && !g.hang;
    if (straight) s = Math.min(s, (at - 1) / Math.max(box[2] - g.F[0], 1), (w - padX - at) / Math.max(g.F[0] - box[0], 1));
    var ox = (w - bw * s) / 2 - box[0] * s, oy = h - padBot + box[1] * s;
    if (env) ox = padX - box[0] * s;
    if (g.hang) oy = padTop + box[3] * s;
    if (mirror) ox = straight ? at + g.F[0] * s : w - padX + box[0] * s;
    function X(x) { return mirror ? ox - x * s : ox + x * s; }
    function Y(y) { return oy - y * s; }
    function P(p) { return f(X(p[0])) + ' ' + f(Y(p[1])); }
    var out = [], fine = Math.max(0.75, sw - 0.5), show = !row;

    if (g.floor) {
      var fx0 = plate ? padX - 6 : padX - (row ? 1 : 2), fx1 = w - fx0;
      if (stack) { fx0 = X(0) - g.foot * s - 6; fx1 = X(0) + g.foot * s + 6; }          /* only under the foot: the rail passes beside it */
      out.push('<path d="M' + f(fx0) + ' ' + f(Y(0) + sw / 2) + 'H' + f(fx1) + '" stroke="' + SOFT + '" stroke-width="' + (row ? 0.75 : 1) + '"/>');
      if (g.desk && show && !stack) out.push('<path d="M' + f(fx0) + ' ' + f(Y(0) + sw / 2 + 3) + 'H' + f(fx1) + '" stroke="' + SOFT + '" stroke-width="0.75"/>');
    }
    if (env) {
      var a0 = -Math.asin(clamp(g.S[1] / g.R, 0, 0.99)), rr = g.R * s, cx = X(g.S[0]), cy = Y(g.S[1]);
      if (g.flat) out.push('<path d="M' + f(cx + rr) + ' ' + f(cy - 26) + 'V' + f(Y(0)) + '" fill="none" stroke="' + SOFT + '" stroke-width="1" stroke-dasharray="2 4"/>');
      else out.push('<path d="M' + f(cx + rr * cos(a0)) + ' ' + f(cy - rr * sin(a0)) + 'A' + f(rr) + ' ' + f(rr) + ' 0 0 0 ' + f(cx + rr * cos(rad(96))) + ' ' + f(cy - rr * sin(rad(96))) + '" fill="none" stroke="' + SOFT + '" stroke-width="1" stroke-dasharray="2 4"/>');
    }
    if (stack && opt.rail) {
      /* from the flange to the lower edge at flangeX: straight down, or down, across and down when the flange stands elsewhere */
      var rx = X(g.F[0]), ry = Y(g.F[1]), to = at === null ? rx : at, turn = Math.min(h - 4, ry + 6);
      out.push('<path d="M' + f(rx) + ' ' + f(ry) + (Math.abs(rx - to) < 0.5 ? 'V' + h : 'V' + f(turn) + 'H' + f(to) + 'V' + h) + '" fill="none" stroke="' + (opt.rail === 'dash' ? '#aab2c0' : INK) + '" stroke-width="1"' + (opt.rail === 'dash' ? ' stroke-dasharray="3 3"' : '') + '/>');
    }
    g.parts.forEach(function (p) {
      var st = ' fill="' + PAPER + '" stroke="' + INK + '" stroke-width="' + sw + '" stroke-linejoin="round"';
      if (p.t === 'rect') out.push('<rect x="' + f(Math.min(X(p.x), X(p.x + p.w))) + '" y="' + f(Y(p.y + p.h)) + '" width="' + f(p.w * s) + '" height="' + f(p.h * s) + '" rx="' + f((p.rx || 0) * s) + '"' + st + '/>');
      else if (p.t === 'flange') out.push('<rect x="' + f(Math.min(X(p.x), X(p.x + p.w))) + '" y="' + f(Y(p.y)) + '" width="' + f(p.w * s) + '" height="' + f(Math.max(p.h * s, row ? 1.6 : 2.4)) + '" fill="' + INK + '"/>');
      else if (p.t === 'poly') out.push('<path d="M' + p.pts.map(P).join('L') + 'Z"' + st + '/>');
      else if (p.t === 'taper' || p.t === 'cap') {
        var u = unit(p.a, p.b), nn = [-u[1], u[0]], ra = p.t === 'cap' ? p.r : p.ra, rb = p.t === 'cap' ? p.r : p.rb, sweep = mirror ? 0 : 1;
        var p1 = add(p.a, nn, ra), p2 = add(p.b, nn, rb), p3 = add(p.b, nn, -rb), p4 = add(p.a, nn, -ra);
        if (p.t === 'taper' || p.square) out.push('<path d="M' + [p1, p2, p3, p4].map(P).join('L') + 'Z"' + st + '/>');
        else out.push('<path d="M' + P(p1) + 'L' + P(p2) + 'A' + f(rb * s) + ' ' + f(rb * s) + ' 0 0 ' + sweep + ' ' + P(p3) + 'L' + P(p4) + 'A' + f(ra * s) + ' ' + f(ra * s) + ' 0 0 ' + sweep + ' ' + P(p1) + 'Z"' + st + '/>');
      }
      else if (p.t === 'joint') {
        out.push('<circle cx="' + f(X(p.c[0])) + '" cy="' + f(Y(p.c[1])) + '" r="' + f(Math.max(p.r * s, row ? 1.8 : 3)) + '"' + st + '/>');
        if (show && p.r * s > 3.2) out.push('<circle cx="' + f(X(p.c[0])) + '" cy="' + f(Y(p.c[1])) + '" r="' + f(clamp(p.r * s * 0.2, 0.9, 2.2)) + '" fill="' + INK + '"/>');
      }
      else if (p.t === 'pin') out.push('<circle cx="' + f(X(p.c[0])) + '" cy="' + f(Y(p.c[1])) + '" r="' + f(Math.max(p.r * s, 1.2)) + '" fill="' + PAPER + '" stroke="' + INK + '" stroke-width="' + fine + '"/>');
      else if (p.t === 'line') out.push('<path d="M' + P(p.a) + 'L' + P(p.b) + '" stroke="' + INK + '" stroke-width="' + fine + '" fill="none"/>');
      else if (p.t === 'seam' && show) {
        var uu = unit(p.a, p.b), n2 = [-uu[1], uu[0]], c = lerp(p.a, p.b, p.at), gap = Math.max(1.4 / s, p.r * 0.2);
        [-1, 1].forEach(function (k) {
          var m = add(c, uu, k * gap);
          out.push('<path d="M' + P(add(m, n2, p.r)) + 'L' + P(add(m, n2, -p.r)) + '" stroke="' + INK + '" stroke-width="' + fine + '" fill="none"/>');
        });
      }
      else if (p.t === 'hatch') {
        out.push('<path d="M' + f(X(p.x)) + ' ' + f(Y(p.y)) + 'H' + f(X(p.x + p.w)) + '" stroke="' + SOFT + '" stroke-width="1"/>');
        if (show) for (var i = 0; i < 9; i++) { var hx = X(p.x + p.w * (i + 0.5) / 9); out.push('<path d="M' + f(hx - 3) + ' ' + f(Y(p.y) - 1) + 'l6 -6" stroke="' + SOFT + '" stroke-width="0.75"/>'); }
      }
      else if (p.t === 'updown' && show) {
        var ux = f(X(p.x)), ya = Y(p.y2), yb = Y(p.y1);
        out.push('<path d="M' + ux + ' ' + f(ya) + 'V' + f(yb) + 'M' + f(X(p.x) - 2.5) + ' ' + f(ya + 3.5) + 'L' + ux + ' ' + f(ya) + 'l2.5 3.5M' + f(X(p.x) - 2.5) + ' ' + f(yb - 3.5) + 'L' + ux + ' ' + f(yb) + 'l2.5 -3.5" stroke="' + INK + '" stroke-width="' + fine + '" fill="none"/>');
      }
    });
    if (plate && opt.labels) {
      var L = opt.labels, ty = Y(0) + 22, tx0 = X(g.S[0]), tx1 = X(g.S[0] + g.R);
      if (env && L.reach) {
        out.push('<path d="M' + f(tx0) + ' ' + f(ty) + 'H' + f(tx1) + 'M' + f(tx0) + ' ' + f(ty - 5) + 'v10M' + f(tx1) + ' ' + f(ty - 5) + 'v10" stroke="' + INK + '" stroke-width="1" fill="none"/>');
        out.push('<path d="M' + f(tx0) + ' ' + f(Y(0) + 4) + 'V' + f(ty - 7) + 'M' + f(tx1) + ' ' + f(Y(0) + 4) + 'V' + f(ty - 7) + '" stroke="' + SOFT + '" stroke-width="0.75" stroke-dasharray="2 3"/>');
        out.push('<text x="' + f((tx0 + tx1) / 2) + '" y="' + f(ty + 15) + '" text-anchor="middle" class="armdim">' + text(L.reach) + '</text>');
      }
      if (L.payload && !g.two) {
        var px = X(g.F[0]), py = Y(g.F[1]) + 5, left = px > w - 70;
        out.push('<path d="M' + f(px) + ' ' + f(py) + 'v15M' + f(px - 3.5) + ' ' + f(py + 10.5) + 'L' + f(px) + ' ' + f(py + 15) + 'l3.5 -4.5" stroke="' + INK + '" stroke-width="1.25" fill="none"/>');
        out.push('<text x="' + f(left ? px - 9 : px + 9) + '" y="' + f(py + 14) + '"' + (left ? ' text-anchor="end"' : '') + ' class="armdim">' + text(L.payload) + '</text>');
      }
    }
    return '<svg class="armdraw armdraw--' + mode + '" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" fill="none" aria-hidden="true" focusable="false">' + out.join('') + '</svg>';
  }
  /* a label is a figure with its unit; it is written into the picture as text, never as markup */
  function text(value) { return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  return { draw: draw, kinds: ['cobot', 'desktop', 'industrial', 'palletizer', 'scara', 'delta', 'dual'] };
});
