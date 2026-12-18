/* What a robot reads from a tool, drawn: one canvas (mount face, bounds, centre of mass, working part)
   and one panel built from the tool's controls and readings. Used on the home page, the ToolIF page
   and the tool form. The two example tools come from tools.js. */
(function () {
  'use strict';
  var zh = /^zh/i.test(document.documentElement.lang || '');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var L = zh ? {
    bounds: '外形范围', mass: '质量', com: '质心', site: '工作部位', limits: '使用限制', controls: '控制', readings: '读数',
    plane: '平面', edge: '刃口', point: '点', press: '压力', speed: '速度', dwell: '单点停留', none: '无', base: '底座'
  } : {
    bounds: 'Bounds', mass: 'Mass', com: 'Centre of mass', site: 'Working part', limits: 'Limits', controls: 'Controls', readings: 'Readings',
    plane: 'plane', edge: 'edge', point: 'point', press: 'Press', speed: 'Speed', dwell: 'In one place', none: 'None', base: 'Base'
  };
  var C = { line: 'rgba(168,190,235,0.5)', back: 'rgba(168,190,235,0.18)', mist: '#9ba8be', dim: '#7f8ba3', fog: '#edf1f7', soft: '#78acff', gold: '#eab65a', deck: '#0b1730' };
  var MONO = '"Martian Mono", ui-monospace, Menlo, Consolas, monospace';

  function human(name) {
    var s = String(name).replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function mm(v) { return Math.round(v * 1000); }

  /* ---------- canvas ---------- */
  function Viewer(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.tool = null;
    this.base = -0.62;      /* yaw the sway is centred on */
    this.yaw = this.base;
    this.pitch = 0.4;
    this.phase = 0;
    this.act = 0;           /* 0..1, how hard the tool is working */
    this.t = 0;
    this.idle = 0;
    this.seen = false;
    this.raf = 0;
    this.last = 0;
    var self = this;
    this.frame = function (now) {
      self.raf = 0;
      var dt = Math.min(0.05, (now - (self.last || now)) / 1000);
      self.last = now;
      self.step(dt);
      self.draw();
      if (self.onframe) self.onframe(dt);
      if (self.seen && (!reduce || self.act > 0 || self.busy)) self.raf = requestAnimationFrame(self.frame);
    };
    this.bind();
  }
  Viewer.prototype.kick = function () {
    if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.frame); }
  };
  Viewer.prototype.set = function (tool) { this.tool = tool; this.act = 0; this.kick(); };
  Viewer.prototype.bind = function () {
    var self = this, c = this.c, down = null;
    function size() {
      var r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) return;
      c.width = Math.round(r.width * d);
      c.height = Math.round(r.height * d);
      self.dpr = d;
      self.draw();
    }
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(c); else window.addEventListener('resize', size);
    size();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        self.seen = e[0].isIntersecting;
        if (self.seen) self.kick();
      }, { rootMargin: '80px' }).observe(c);
    } else { this.seen = true; }
    c.addEventListener('pointerdown', function (e) {
      down = { x: e.clientX, y: e.clientY, yaw: self.yaw, pitch: self.pitch };
      self.busy = true;
      c.setPointerCapture(e.pointerId);
      c.classList.add('is-held');
      self.kick();
    });
    c.addEventListener('pointermove', function (e) {
      if (!down) return;
      self.yaw = down.yaw + (e.clientX - down.x) * 0.011;
      self.pitch = Math.max(0.1, Math.min(0.95, down.pitch + (e.clientY - down.y) * 0.006));
      self.base = self.yaw;
      self.phase = 0;
      self.idle = 0;
    });
    function up() { down = null; self.busy = false; c.classList.remove('is-held'); }
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!d) return;
      e.preventDefault();
      self.base = self.yaw = self.yaw + d * 0.2;
      self.phase = 0;
      self.idle = 0;
      self.kick();
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { self.draw(); });
  };
  Viewer.prototype.step = function (dt) {
    this.t += dt;
    if (reduce || this.busy) return;
    this.idle += dt;
    if (this.idle > 1.6) {
      this.phase += dt * 0.42;
      this.yaw = this.base + 0.5 * Math.sin(this.phase);
    }
  };
  Viewer.prototype.draw = function () {
    var c = this.c, g = this.g, d = this.dpr || 1, W = c.width / d, H = c.height / d, tool = this.tool, self = this;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!tool || !W) return;
    var lo = tool.bbox[0], hi = tool.bbox[1];
    var mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    var dx = hi[0] - lo[0], dy = hi[1] - lo[1], dz = hi[2] - lo[2];
    var R = Math.max(0.5 * Math.sqrt(dx * dx + dy * dy + dz * dz), 0.05);
    var s = Math.min(W, H) * 0.45 / R;
    var cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    var ox = W / 2, oy = H / 2 + 4;
    /* the tool hangs from the base: z runs down the screen, and the view looks up at the working part */
    function P(p) {
      var x = p[0] - mid[0], y = p[1] - mid[1], z = p[2] - mid[2];
      var x1 = x * cy - y * sy, y1 = x * sy + y * cy;
      return [ox + x1 * s, oy + (z * cp + y1 * sp) * s, y1 * cp - z * sp];
    }
    function path(points, close) {
      g.beginPath();
      points.forEach(function (p, i) { var q = P(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
      if (close) g.closePath();
    }
    function ring(r, z) {
      var pts = [], i;
      for (i = 0; i < 56; i++) pts.push([r * Math.cos(i / 56 * 6.2832), r * Math.sin(i / 56 * 6.2832), z]);
      return pts;
    }
    g.lineJoin = 'round';
    g.lineCap = 'round';

    /* the base: a disc above the mount face, with its contacts */
    var rb = 0.035, zb = lo[2];
    path(ring(rb, zb - 0.018), true); g.fillStyle = '#0a1429'; g.fill(); g.strokeStyle = C.back; g.lineWidth = 1; g.stroke();
    var e1 = P([rb * Math.cos(-this.yaw), rb * Math.sin(-this.yaw), zb]), e2 = P([-rb * Math.cos(-this.yaw), -rb * Math.sin(-this.yaw), zb]);
    var e3 = P([-rb * Math.cos(-this.yaw), -rb * Math.sin(-this.yaw), zb - 0.018]), e4 = P([rb * Math.cos(-this.yaw), rb * Math.sin(-this.yaw), zb - 0.018]);
    g.beginPath(); g.moveTo(e1[0], e1[1]); g.lineTo(e2[0], e2[1]); g.lineTo(e3[0], e3[1]); g.lineTo(e4[0], e4[1]); g.closePath(); g.fillStyle = '#0a1429'; g.fill();
    path(ring(rb, zb), true); g.fillStyle = C.deck; g.fill(); g.strokeStyle = C.line; g.lineWidth = 1; g.stroke();
    path(ring(rb * 0.62, zb), true); g.strokeStyle = C.back; g.stroke();
    [[-0.006, -0.004], [0.006, -0.004], [-0.006, 0.004], [0.006, 0.004], [0, 0]].forEach(function (k) {
      var q = P([k[0], k[1], zb]);
      g.beginPath(); g.arc(q[0], q[1], 1.5, 0, 6.2832); g.fillStyle = C.gold; g.fill();
    });

    /* bounds: the far three edges are drawn faint and dashed */
    var corners = [], i, far = 0;
    for (i = 0; i < 8; i++) corners.push(P([i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]));
    for (i = 1; i < 8; i++) { if (corners[i][2] > corners[far][2]) far = i; }
    function edges(hidden) {
      var a, b, bit;
      for (a = 0; a < 8; a++) for (bit = 1; bit < 8; bit <<= 1) {
        b = a | bit;
        if (a & bit) continue;
        if ((a === far || b === far) !== hidden) continue;
        g.beginPath(); g.moveTo(corners[a][0], corners[a][1]); g.lineTo(corners[b][0], corners[b][1]); g.stroke();
      }
    }
    g.lineWidth = 1;
    g.setLineDash([3, 5]); g.strokeStyle = C.back; edges(true); g.setLineDash([]);

    /* working part */
    var site = tool.site, sp0 = null, hot = this.act, press = null;
    if (site) {
      var a = site.at, sx = (site.size && site.size[0] || 0.02) / 2, sy2 = (site.size && site.size[1] || 0.02) / 2;
      var pulse = hot ? 0.82 + 0.18 * Math.sin(this.t * 3.2) : 0;
      g.save();
      if (hot) { g.shadowColor = 'rgba(234,182,90,' + (0.75 * hot * pulse).toFixed(3) + ')'; g.shadowBlur = 26; }
      g.strokeStyle = hot ? C.gold : C.soft;
      if (site.kind === 'plane') {
        path([[a[0] - sx, a[1] - sy2, a[2]], [a[0] + sx, a[1] - sy2, a[2]], [a[0] + sx, a[1] + sy2, a[2]], [a[0] - sx, a[1] + sy2, a[2]]], true);
        g.fillStyle = hot ? 'rgba(234,182,90,' + (0.16 + 0.26 * hot * pulse).toFixed(3) + ')' : 'rgba(120,172,255,0.15)';
        g.fill(); g.lineWidth = 1.4; g.stroke();
      } else if (site.kind === 'edge') {
        var wob = hot ? 0.004 * Math.sin(this.t * (18 + 40 * hot)) : 0;
        path([[a[0], a[1], a[2] - sx + wob], [a[0], a[1], a[2] + sx + wob]], false);
        g.lineWidth = 2.6; g.stroke();
      } else {
        sp0 = P(a);
        g.beginPath(); g.arc(sp0[0], sp0[1], 4, 0, 6.2832); g.fillStyle = hot ? C.gold : C.soft; g.fill();
      }
      g.restore();
      sp0 = P(a);
      if (site.press) {
        /* press direction: out of a face, across an edge */
        var dir = site.kind === 'edge' ? [0, 1, 0] : [0, 0, 1], len = Math.max(0.03, R * 0.34);
        var tip = P([a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len]);
        var ang = Math.atan2(tip[1] - sp0[1], tip[0] - sp0[0]);
        g.strokeStyle = hot ? C.gold : C.soft; g.fillStyle = g.strokeStyle; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(sp0[0], sp0[1]); g.lineTo(tip[0], tip[1]); g.stroke();
        g.beginPath(); g.moveTo(tip[0], tip[1]);
        g.lineTo(tip[0] - 9 * Math.cos(ang - 0.4), tip[1] - 9 * Math.sin(ang - 0.4));
        g.lineTo(tip[0] - 9 * Math.cos(ang + 0.4), tip[1] - 9 * Math.sin(ang + 0.4));
        g.closePath(); g.fill();
        press = { x: tip[0] + 14 * Math.cos(ang), y: tip[1] + 14 * Math.sin(ang), text: site.press[0] + '\u2013' + site.press[1] + ' N' };
      }
    }

    g.lineWidth = 1; g.strokeStyle = C.line; edges(false);

    /* centre of mass */
    var cm = tool.com ? P(tool.com) : null;
    if (cm) {
      g.strokeStyle = 'rgba(234,182,90,0.5)';
      g.beginPath(); g.arc(cm[0], cm[1], 8.5, 0, 6.2832); g.stroke();
      g.beginPath(); g.moveTo(cm[0] - 13, cm[1]); g.lineTo(cm[0] + 13, cm[1]); g.moveTo(cm[0], cm[1] - 13); g.lineTo(cm[0], cm[1] + 13); g.stroke();
      g.beginPath(); g.arc(cm[0], cm[1], 3.2, 0, 6.2832); g.fillStyle = C.gold; g.fill();
    }

    /* numbers: the three edges that meet at the nearest corner, mass, and the working part's name */
    g.font = '500 11px ' + MONO;
    g.textBaseline = 'middle';
    function label(x, y, text, color, align) {
      g.textAlign = align || 'center';
      g.lineWidth = 4; g.strokeStyle = '#010611'; g.strokeText(text, x, y);
      g.fillStyle = color; g.fillText(text, x, y);
    }
    /* one size per axis, written beside the outermost edge that is not hidden */
    [[1, dx], [2, dy], [4, dz]].forEach(function (k) {
      if (!(k[1] > 0)) return;
      var best = null, a2, b2, mx, my, dist, i2;
      for (i2 = 0; i2 < 8; i2++) {
        if (i2 & k[0]) continue;
        if (i2 === far || (i2 | k[0]) === far) continue;
        a2 = corners[i2]; b2 = corners[i2 | k[0]];
        mx = (a2[0] + b2[0]) / 2; my = (a2[1] + b2[1]) / 2;
        dist = (mx - ox) * (mx - ox) + (my - oy) * (my - oy);
        if (!best || dist > best.d) best = { x: mx, y: my, d: dist };
      }
      if (!best) return;
      var vx = best.x - ox, vy = best.y - oy, n = Math.sqrt(vx * vx + vy * vy) || 1;
      label(best.x + vx / n * 26, best.y + vy / n * 15, mm(k[1]) + ' mm', C.mist);
    });
    if (cm && tool.mass) label(cm[0] + 18, cm[1] - 15, tool.mass + ' kg', C.gold, 'left');
    if (sp0 && site.name) label(sp0[0] - (site.kind === 'plane' ? 0 : 12), sp0[1] + (site.kind === 'plane' ? 18 : 0), site.name, hot ? C.gold : C.soft, site.kind === 'plane' ? 'center' : 'right');
    if (press) label(press.x, press.y, press.text, hot ? C.gold : C.soft);
    var tag = P([rb * Math.cos(-this.yaw), rb * Math.sin(-this.yaw), zb - 0.009]);
    label(tag[0] + 12, tag[1], 'Basalt', C.dim, 'left');
  };

  /* ---------- panel: controls and readings built from the description ---------- */
  var uid = 0;
  function panel(el, tool, opt) {
    opt = opt || {};
    var st = { cmd: {}, time: {}, now: {}, trip: {} }, outs = [], html = '';
    (tool.act || []).forEach(function (a) { st.cmd[a.name] = 0; st.time[a.name] = 0; st.now[a.name] = 0; });
    if ((tool.act || []).length) {
      html += '<h3>' + L.controls + '</h3>';
      tool.act.forEach(function (a, i) {
        var id = 'xl-ctl-' + (++uid);
        if (a.kind === 'level') {
          html += '<div class="ctl"><label class="ctl__name" for="' + id + '">' + human(a.name) + '</label>' +
            '<input id="' + id + '" type="range" min="' + (a.min || 0) + '" max="' + (a.max == null ? 100 : a.max) + '" step="1" value="' + (a.min || 0) + '" data-act="' + i + '">' +
            '<output for="' + id + '">' + (a.min || 0) + (a.unit ? ' ' + a.unit : '') + '</output></div>';
        } else {
          var lab = a.labels || ['off', 'on'];
          html += '<div class="ctl"><span class="ctl__name" id="' + id + '">' + human(a.name) + '</span><span class="seg" role="group" aria-labelledby="' + id + '">' +
            '<button type="button" data-act="' + i + '" data-v="0" aria-pressed="true">' + lab[0] + '</button>' +
            '<button type="button" data-act="' + i + '" data-v="1" aria-pressed="false">' + lab[1] + '</button></span></div>';
        }
      });
    }
    if ((tool.obs || []).length) {
      html += '<h3>' + L.readings + '</h3><dl class="obs">';
      tool.obs.forEach(function (o, i) { html += '<div><dt>' + human(o.name) + '</dt><dd data-obs="' + i + '">' + (opt.still ? (o.unit || '\u2013') : '') + '</dd></div>'; });
      html += '</dl>';
    }
    if (!html) html = '<p class="live__none">' + L.none + '</p>';
    el.innerHTML = html;
    Array.prototype.forEach.call(el.querySelectorAll('[data-obs]'), function (n) { outs[+n.getAttribute('data-obs')] = n; });

    el.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!b) return;
      var a = tool.act[+b.getAttribute('data-act')], v = +b.getAttribute('data-v');
      st.cmd[a.name] = v;
      if (!v) { st.time[a.name] = 0; st.trip[a.name] = false; }
      Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      if (opt.onchange) opt.onchange();
    };
    el.oninput = function (e) {
      var r = e.target;
      if (!r.getAttribute || r.getAttribute('data-act') == null) return;
      var a = tool.act[+r.getAttribute('data-act')];
      st.cmd[a.name] = +r.value;
      if (!+r.value) { st.time[a.name] = 0; st.trip[a.name] = false; }
      r.nextElementSibling.textContent = r.value + (a.unit ? ' ' + a.unit : '');
      r.style.setProperty('--fill', ((+r.value - (+r.min)) / ((+r.max - (+r.min)) || 1) * 100) + '%');
      if (opt.onchange) opt.onchange();
    };

    function on(name) { return st.cmd[name] > 0 && !st.trip[name]; }
    function tick(dt) {
      var level = 0;
      (tool.act || []).forEach(function (a) {
        var target = on(a.name) ? st.cmd[a.name] : 0;
        if (a.kind === 'level') {
          st.now[a.name] += (target - st.now[a.name]) * Math.min(1, dt * 2.4);
          if (Math.abs(target - st.now[a.name]) < 0.4) st.now[a.name] = target;
          level = Math.max(level, st.now[a.name] / ((a.max || 100) - (a.min || 0) || 1));
        } else if (target) { level = 1; }
        if (on(a.name)) {
          st.time[a.name] += dt;
          var lim = 0;
          (tool.obs || []).forEach(function (o) { if (o.kind === 'timer' && o.of === a.name) lim = o.max; });
          if (lim && st.time[a.name] >= lim) { st.time[a.name] = lim; st.trip[a.name] = true; }
        }
      });
      (tool.obs || []).forEach(function (o, i) {
        var n = outs[i], text;
        if (!n) return;
        if (o.kind === 'state') text = (o.labels || ['off', 'on'])[on(o.of) ? 1 : 0];
        else if (o.kind === 'timer') text = st.time[o.of].toFixed(1) + ' ' + (o.unit || 's');
        else if (o.kind === 'follow') text = Math.round(st.now[o.of]) + (o.unit ? ' ' + o.unit : '');
        else if (o.kind === 'fixed') text = Number(o.value).toFixed(o.digits || 0) + (o.unit ? ' ' + o.unit : '');
        else return;
        if (n.textContent !== text) n.textContent = text;
      });
      return level;
    }
    if (!opt.still) tick(0);
    return { tick: tick, state: st };
  }

  /* what was read, as a short list */
  function readout(el, tool) {
    var lo = tool.bbox[0], hi = tool.bbox[1], s = tool.site, rows = [];
    rows.push([L.bounds, mm(hi[0] - lo[0]) + ' \u00d7 ' + mm(hi[1] - lo[1]) + ' \u00d7 ' + mm(hi[2] - lo[2]) + ' mm']);
    if (tool.mass) rows.push([L.mass, tool.mass + ' kg']);
    if (tool.com) rows.push([L.com, '(' + tool.com.map(mm).join(', ') + ') mm']);
    if (s) {
      rows.push([L.site, s.name + ' \u00b7 ' + (L[s.kind] || s.kind) + (s.size && s.kind === 'plane' ? ' ' + mm(s.size[0]) + ' \u00d7 ' + mm(s.size[1]) + ' mm' : s.size && s.kind === 'edge' ? ' ' + mm(s.size[0]) + ' mm' : '')]);
      if (s.press) rows.push([L.press, s.press[0] + '\u2013' + s.press[1] + ' N']);
      if (s.speed) rows.push([L.speed, '\u2264 ' + s.speed + ' m/s']);
      if (s.dwell) rows.push([L.dwell, '\u2264 ' + s.dwell + ' s']);
    }
    el.innerHTML = rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('');
  }

  /* ---------- the block on the home and ToolIF pages ---------- */
  function mount(root) {
    var TOOLS = window.XL_TOOLS;
    var canvas = root.querySelector('canvas'), tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    var read = root.querySelector('.live__read'), pan = root.querySelector('.live__panel');
    if (!TOOLS || !canvas || !pan) return;
    var view = new Viewer(canvas), live = null;
    view.onframe = function (dt) { if (live) view.act = live.tick(dt); };
    function show(tab) {
      var tool = TOOLS[tab.getAttribute('data-tool')];
      if (!tool) return;
      tabs.forEach(function (t) { var on = t === tab; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; });
      if (read) readout(read, tool);
      live = panel(pan, tool, { onchange: function () { view.kick(); } });
      view.set(tool);
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { show(tab); });
      tab.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        var next = tabs[(i + d + tabs.length) % tabs.length];
        next.focus();
        show(next);
      });
    });
    root.classList.add('is-live');
    if (tabs.length) show(tabs[0]);
  }

  window.XLLive = { Viewer: Viewer, panel: panel, readout: readout, human: human };
  Array.prototype.forEach.call(document.querySelectorAll('[data-live]'), mount);
})();
