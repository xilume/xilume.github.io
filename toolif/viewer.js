/* What a robot reads from a tool, drawn: the tool's shape as coordinate points (or its box), the mount face,
   centre of mass and working part, plus a panel built from the tool's controls and readings.
   Used on the home page, the ToolIF page, the publish page and the form at /toolif/describe/. Tools come from tools.js, shapes from shapes.js. */
(function () {
  'use strict';
  var zh = /^zh/i.test(document.documentElement.lang || '');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* the same words as on the tool pages */
  var L = zh ? {
    shape: '外形', points: '个点', bounds: '尺寸', mass: '质量', com: '质心', site: '工作部位', controls: '控制项', readings: '读数',
    plane: '平面', edge: '刃口', point: '点', press: '下压力', speed: '速度', dwell: '单点停留', upto: '最大 ', longest: '最长 ', none: '无', box: '盒子'
  } : {
    shape: 'Shape', points: 'points', bounds: 'Size', mass: 'Mass', com: 'Centre of mass', site: 'Working part', controls: 'Controls', readings: 'Readings',
    plane: 'plane', edge: 'edge', point: 'point', press: 'Press force', speed: 'Speed', dwell: 'Time on one spot', upto: 'up to ', longest: 'up to ', none: 'None', box: 'box'
  };
  /* readings whose field name does not read well */
  var READ = zh ? { supply_v: '供电电压', on_time: '已开启时间', ready: '就绪', heat_on: '加热中', turn_now: '当前转速', speed_now: '当前速度', feed_now: '当前出胶量', light_now: '当前亮度' }
    : { supply_v: 'Supply voltage', turn_now: 'Actual turning speed', feed_now: 'Actual glue feed', light_now: 'Actual brightness' };
  /* the same names as in the shop: scripts/toolplace/tool.py */
  var PART = zh ? { sole: '底板', blade: '刀刃', bit: '批头', lens: '灯头', tip: '胶嘴' } : {}, SET = zh ? { heat: '加热', speed: '速度', turn: '转动', light: '亮度', feed: '出胶' } : {}, STATE = zh ? { off: '关', on: '开', no: '否', yes: '是' } : {};
  var C = { line: 'rgba(168,190,235,0.5)', back: 'rgba(168,190,235,0.16)', mist: '#9ba8be', dim: '#7f8ba3', fog: '#edf1f7', soft: '#78acff', gold: '#eab65a', deck: '#0b1730' };
  var RAMP = ['', 'rgba(96,128,204,0.55)', 'rgba(110,148,226,0.82)', '#8fb2f0', '#bdd3f8', '#f3f7ff'];
  var MONO = '"Martian Mono", ui-monospace, Menlo, Consolas, monospace';

  function human(name) {
    var s = String(name).replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function reading(name) {
    if (READ[name]) return READ[name];
    var now = /^(.+)_now$/.exec(name);
    return now ? (zh ? '当前 ' + human(now[1]) : 'Actual ' + now[1].replace(/_/g, ' ')) : human(name);
  }
  function mm(v) { return Math.round(v * 1000); }
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /* shapes arrive as base64: int16 positions in 0.1 mm, int8 normals and a working-part flag */
  var cache = {};
  function shapeOf(tool) {
    var key = tool && tool.shape, src = key && window.XL_SHAPES && window.XL_SHAPES[key];
    if (!src) return null;
    if (cache[key]) return cache[key];
    function bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
    var p = new Int16Array(bytes(src.p).buffer), m = new Int8Array(bytes(src.m).buffer);
    return (cache[key] = { n: src.n, p: p, m: m, sx: new Float32Array(src.n), sy: new Float32Array(src.n), sz: new Float32Array(src.n) });
  }

  /* ---------- canvas ---------- */
  function Viewer(canvas, opt) {
    opt = opt || {};
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.labels = opt.labels !== false;      /* sizes, mass and names written on the drawing */
    this.tags = opt.tags !== false;          /* coordinates beside single points */
    this.calm = !!opt.calm;                  /* turns into place once and then rests, with one point called out. Otherwise it sways while it is seen */
    this.turn = 0;                           /* calm: 1 where that turn begins, 0 at rest */
    this.drawn = null;                       /* the shape whose places on the screen are up to date */
    this.out = null;                         /* what stands around the drawing: its left end, the width of a column of coordinates, the labels */
    this.tool = null;
    this.shape = null;
    this.shown = 0;                          /* points revealed so far */
    this.base = -0.62;
    this.yaw = this.base;
    this.pitch = 0.4;
    this.phase = 0;
    this.act = 0;
    this.t = 0;
    this.idle = 0;
    this.hot = -1;                           /* point under the pointer */
    this.tag = { i: -1, t: 0 };              /* point being called out on its own */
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
      if (self.seen && (self.calm ? self.awake() : !reduce || self.act > 0 || self.busy || self.revealing())) self.raf = requestAnimationFrame(self.frame);
    };
    this.bind();
  }
  Viewer.prototype.revealing = function () { return !!(this.shape && this.shown < this.shape.n); };
  Viewer.prototype.awake = function () { return this.busy || this.turn > 0 || this.revealing() || !!(this.shape && this.tags && (this.tag.i === -1 || this.tag.t < 0.25)); };
  /* the point that is called out at rest: one that faces the viewer, on the side where its coordinates stand, and whose line crosses no label.
     -1: the drawing is not up to date yet, -2: there is no such point */
  Viewer.prototype.rest = function () {
    var s = this.shape, o = this.out, W = this.c.width / (this.dpr || 1), H = this.c.height / (this.dpr || 1), goal = H * 0.56, best = -2, least = Infinity, i, x, y, cost;
    if (this.drawn !== s || !o) return -1;
    var flat = this.tool.flat, beside = !flat && o.left - 16 - o.column > 6, room = Math.max(44, H * 0.11);
    if (beside) o.marks.forEach(function (m) { if (m[0] < o.left && Math.abs(m[1] - goal) < room) goal = m[1] + room; });
    function crosses(m) { return m[1] < y && x > m[0] - 5 && x < m[0] + m[2] + 5; }
    for (i = 0; i < s.n; i++) {
      if (s.sz[i] > -0.2) continue;
      x = s.sx[i]; y = s.sy[i];
      cost = flat ? y + Math.abs(x - W * 0.6) * 0.6 : x + Math.abs(y - goal) * (beside ? 2 : 0.5);
      if (cost < least && (beside || !o.marks.some(crosses))) { least = cost; best = i; }
    }
    return best;
  };
  /* the drawing has changed: the point is picked again. t: how far its label had come up */
  Viewer.prototype.again = function (t) { this.drawn = null; this.tag = { i: -1, t: t }; this.kick(); };
  /* scrolled past: no half drawing stays behind */
  Viewer.prototype.finish = function () {
    this.shown = this.shape.n;
    if (this.turn) { this.turn = 0; this.yaw = this.base; }
    this.draw();
    if (this.calm && this.tags) { this.tag = { i: this.rest(), t: 1 }; this.draw(); }
  };
  Viewer.prototype.kick = function () {
    if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.frame); }
  };
  /* show a tool; reveal: its points arrive in order from the mount outward */
  Viewer.prototype.set = function (tool, reveal) {
    if (tool && tool !== this.tool && tool.view) { this.base = this.yaw = tool.view[0]; this.pitch = tool.view[1]; this.phase = 0; }
    this.tool = tool;
    this.shape = shapeOf(tool);
    this.shown = this.shape ? (reveal && !reduce ? 0 : this.shape.n) : 0;
    this.turn = this.calm && reveal && !reduce ? 1 : 0;
    this.drawn = null;
    this.act = 0;
    this.hot = -1;
    this.tag = { i: -1, t: 0 };
    this.kick();
    if (!tool) this.draw();
  };
  Viewer.prototype.bind = function () {
    var self = this, c = this.c, down = null;
    function size() {
      var r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) return;
      c.width = Math.round(r.width * d);
      c.height = Math.round(r.height * d);
      self.dpr = d;
      self.draw();
      if (self.calm) self.again(self.tag.t);
    }
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(c); else window.addEventListener('resize', size);
    size();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        var was = self.seen;
        self.seen = e[e.length - 1].isIntersecting;
        if (self.seen) self.kick();
        else if (was && (self.revealing() || self.turn)) self.finish();
      }, { rootMargin: '80px' }).observe(c);
    } else { this.seen = true; }
    c.addEventListener('pointerdown', function (e) {
      down = { x: e.clientX, y: e.clientY, yaw: self.yaw, pitch: self.pitch };
      self.busy = true;
      self.hot = -1;
      if (self.calm) { self.turn = 0; self.base = self.yaw; self.again(0); }
      c.setPointerCapture(e.pointerId);
      c.classList.add('is-held');
      self.kick();
    });
    c.addEventListener('pointermove', function (e) {
      if (down) {
        self.yaw = down.yaw + (e.clientX - down.x) * 0.011;
        self.pitch = Math.max(-0.2, Math.min(1.1, down.pitch + (e.clientY - down.y) * 0.006));
        self.base = self.yaw;
        self.phase = 0;
        self.idle = 0;
        return;
      }
      /* the point nearest the pointer shows its coordinates */
      var s = self.shape, r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = -1, bd = 196, i, dx, dy, dd;
      if (s) for (i = 0; i < self.shown; i++) {
        if (s.sz[i] > 0.12) continue;
        dx = s.sx[i] - x; dy = s.sy[i] - y; dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; best = i; }
      }
      if (best !== self.hot) { self.hot = best; if (best >= 0) self.idle = -1.2; self.kick(); if (reduce) self.draw(); }
    });
    c.addEventListener('pointerleave', function () { if (self.hot >= 0) { self.hot = -1; self.draw(); } });
    function up() { down = null; self.busy = false; self.drawn = null; c.classList.remove('is-held'); }
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!d) return;
      e.preventDefault();
      self.base = self.yaw = self.yaw + d * 0.2;
      self.phase = 0;
      self.idle = 0;
      if (self.calm) { self.turn = 0; self.again(0); }
      self.kick();
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { self.draw(); });
  };
  Viewer.prototype.step = function (dt) {
    this.t += dt;
    var s = this.shape;
    if (s && this.shown < s.n) this.shown = Math.min(s.n, this.shown + Math.max(8, s.n * dt / (this.calm ? 0.9 : 1.5)));
    if (this.calm) {
      if (this.busy) return;
      if (this.turn > 0) { this.turn = Math.max(0, this.turn - dt / 1.2); this.yaw = this.base - 0.5 * this.turn * this.turn * this.turn; this.drawn = null; }
      else if (s && this.tags && !this.revealing()) {
        if (this.tag.i === -1) this.tag = { i: this.rest(), t: reduce ? 1 : this.tag.t }; else this.tag.t = Math.min(1, this.tag.t + dt);
      }
      return;
    }
    if (reduce) return;
    if (!this.busy) {
      this.idle += dt;
      if (this.idle > 1.6) {
        this.phase += dt * 0.42;
        this.yaw = this.base + 0.5 * Math.sin(this.phase);
      }
    }
    /* every so often one point is called out with its coordinates */
    if (s && this.tags && this.hot < 0 && !this.revealing()) {
      this.tag.t -= dt;
      if (this.tag.t <= -0.5) {
        var k, i = 0;
        for (k = 0; k < 24; k++) { i = (Math.random() * s.n) | 0; if (s.sz[i] < 0) break; }
        this.tag = { i: i, t: 2.1 };
      }
    }
  };
  Viewer.prototype.draw = function () {
    var c = this.c, g = this.g, d = this.dpr || 1, W = c.width / d, H = c.height / d, tool = this.tool, s3 = this.shape;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!tool || !W) return;
    var lo = tool.bbox[0], hi = tool.bbox[1];
    var mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    var dx = hi[0] - lo[0], dy = hi[1] - lo[1], dz = hi[2] - lo[2];
    var R = Math.max(0.5 * Math.sqrt(dx * dx + dy * dy + dz * dz), 0.05);
    var flat = !!tool.flat;                   /* drawn lying along the screen, as a knife is held, instead of hanging */
    var across = Math.sqrt(dx * dx + dy * dy);
    var fit = flat ? Math.min(W * (this.labels ? 0.74 : 0.9) / (dz + 0.02), H * 0.6 / Math.max(dx, dy))
      : this.labels ? Math.min(Math.min(W, H) * (s3 ? 0.5 : 0.44) / R, H * 0.76 / (dz * Math.cos(this.pitch) + across * Math.abs(Math.sin(this.pitch)) + 0.03))          /* a tall thin tool still leaves room for its labels */
      : Math.min(W * 0.92 / across, H * 0.87 / (dz * Math.cos(this.pitch) + across * Math.abs(Math.sin(this.pitch)) + 0.02));
    var s = fit;
    var cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    var ox = W / 2 + (flat ? s * 0.009 : 0), oy = H / 2 + (!this.labels ? (flat ? 0 : 9) : !flat && tool.site && tool.site.press ? H * -0.03 : 4);          /* the arrow below counts as part of the drawing. A small drawing leaves its top line to the numbers of a point */
    /* a hanging tool: z runs down the screen. a flat one: z runs across it and the working edge faces down */
    function P(p) {
      var x = p[0] - mid[0], y = p[1] - mid[1], z = p[2] - mid[2], t;
      if (flat) { t = x; x = z; z = y; y = t; }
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
    var rb = 0.035, zb = lo[2], bi;
    for (bi = 6; bi >= 0; bi--) {
      path(ring(rb, zb - 0.018 * bi / 6), true);
      g.fillStyle = bi ? '#0a1429' : C.deck; g.fill();
      if (bi === 6 || bi === 0) { g.strokeStyle = bi ? C.back : C.line; g.lineWidth = 1; g.stroke(); }
    }
    if (!s3) {
      path(ring(rb * 0.62, zb), true); g.strokeStyle = C.back; g.stroke();
      [[-0.006, -0.004], [0.006, -0.004], [-0.006, 0.004], [0.006, 0.004], [0, 0]].forEach(function (k) {
        var q = P([k[0], k[1], zb]);
        g.beginPath(); g.arc(q[0], q[1], 1.5, 0, 6.2832); g.fillStyle = C.gold; g.fill();
      });
    }

    /* the box around the tool: the whole shape when there are no points, a faint frame when there are */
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
    if (s3) {
      if (this.labels) { g.setLineDash([2, 6]); g.strokeStyle = 'rgba(168,190,235,0.2)'; edges(true); edges(false); g.setLineDash([]); }
    } else {
      g.setLineDash([3, 5]); g.strokeStyle = C.back; edges(true); g.setLineDash([]);
    }

    var site = tool.site, sp0 = null, hot = this.act, press = null;
    var pulse = hot ? (this.calm ? 1 : 0.82 + 0.18 * Math.sin(this.t * 3.2)) : 0;

    /* the shape, point by point */
    if (s3) {
      var n = Math.floor(this.shown), p = s3.p, m = s3.m, k, x, y, z, x1, y1, nx, ny, nz, vx, vy, vz, lit, b, q, sz;
      var bins = [[], [], [], [], [], []], siteBin = [], backBin = [];
      var lx = -0.38, ly = -0.56, lz = -0.74;
      for (k = 0; k < n; k++) {
        x = p[k * 3] * 1e-4 - mid[0]; y = p[k * 3 + 1] * 1e-4 - mid[1]; z = p[k * 3 + 2] * 1e-4 - mid[2];
        nx = m[k * 4] / 127; ny = m[k * 4 + 1] / 127; nz = m[k * 4 + 2] / 127;
        if (flat) { q = x; x = z; z = y; y = q; q = nx; nx = nz; nz = ny; ny = q; }
        x1 = x * cy - y * sy; y1 = x * sy + y * cy;
        s3.sx[k] = ox + x1 * s; s3.sy[k] = oy + (z * cp + y1 * sp) * s;
        vx = nx * cy - ny * sy; q = nx * sy + ny * cy;
        vy = nz * cp + q * sp; vz = q * cp - nz * sp;
        s3.sz[k] = vz;                          /* below zero: the point faces the viewer */
        if (m[k * 4 + 3]) { siteBin.push(k); continue; }
        if (vz > 0.1) { backBin.push(k); continue; }
        lit = vx * lx + vy * ly + vz * lz;
        b = 0.16 + 0.84 * (lit < 0 ? 0 : lit);
        bins[Math.min(5, Math.floor(b * b * 5.4) + 1)].push(k);
      }
      if (n === s3.n) this.drawn = s3;
      g.fillStyle = 'rgba(112,142,210,0.17)';
      for (i = 0; i < backBin.length; i++) { k = backBin[i]; g.fillRect(s3.sx[k] - 0.55, s3.sy[k] - 0.55, 1.1, 1.1); }
      for (b = 1; b < 6; b++) {
        g.fillStyle = RAMP[b]; sz = 1.2 + b * 0.16;
        for (i = 0; i < bins[b].length; i++) { k = bins[b][i]; g.fillRect(s3.sx[k] - sz / 2, s3.sy[k] - sz / 2, sz, sz); }
      }
      /* working part: its points light up while the tool works. On the labelled drawing they are marked at rest as well */
      g.save();
      if (hot) { g.shadowColor = 'rgba(234,182,90,' + (0.8 * hot * pulse).toFixed(3) + ')'; g.shadowBlur = 10; }
      for (i = 0; i < siteBin.length; i++) {
        k = siteBin[i];
        b = s3.sz[k] > 0.12;
        g.fillStyle = hot ? (b ? 'rgba(234,182,90,0.5)' : this.labels ? '#ffe0a3' : '#f6cf86')
          : this.labels ? (b ? 'rgba(234,182,90,0.3)' : 'rgba(234,182,90,0.86)') : (b ? 'rgba(120,172,255,0.34)' : '#8fb9ff');
        g.fillRect(s3.sx[k] - 0.85, s3.sy[k] - 0.85, 1.7, 1.7);
      }
      g.restore();
      /* the newest points, while the shape is still arriving */
      if (n < s3.n) {
        g.fillStyle = '#ffffff';
        for (k = Math.max(0, n - 40); k < n; k++) g.fillRect(s3.sx[k] - 1.1, s3.sy[k] - 1.1, 2.2, 2.2);
      }
    }

    /* working part, when the tool is only a box */
    if (site) {
      var a = site.at, sx = (site.size && site.size[0] || 0.02) / 2, sy2 = (site.size && site.size[1] || 0.02) / 2;
      sp0 = P(a);
      if (!s3) {
        g.save();
        if (hot) { g.shadowColor = 'rgba(234,182,90,' + (0.75 * hot * pulse).toFixed(3) + ')'; g.shadowBlur = 26; }
        g.strokeStyle = hot ? C.gold : C.soft;
        if (site.kind === 'plane') {
          path([[a[0] - sx, a[1] - sy2, a[2]], [a[0] + sx, a[1] - sy2, a[2]], [a[0] + sx, a[1] + sy2, a[2]], [a[0] - sx, a[1] + sy2, a[2]]], true);
          g.fillStyle = hot ? 'rgba(234,182,90,' + (0.16 + 0.26 * hot * pulse).toFixed(3) + ')' : 'rgba(120,172,255,0.15)';
          g.fill(); g.lineWidth = 1.4; g.stroke();
        } else if (site.kind === 'edge') {
          path([[a[0], a[1], a[2] - sx], [a[0], a[1], a[2] + sx]], false);
          g.lineWidth = 2.6; g.stroke();
        } else {
          g.beginPath(); g.arc(sp0[0], sp0[1], 4, 0, 6.2832); g.fillStyle = hot ? C.gold : C.soft; g.fill();
        }
        g.restore();
      }
      if (site.press && this.labels) {
        /* press direction: out of a face, across an edge */
        var dir = site.kind === 'edge' ? [0, 1, 0] : [0, 0, 1], len = Math.max(0.03, R * 0.3);
        var from = site.kind === 'edge' ? P([a[0], a[1] + 0.004, a[2]]) : sp0;
        var tip = P([a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len]);
        var ang = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
        g.strokeStyle = g.fillStyle = C.gold; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(from[0], from[1]); g.lineTo(tip[0], tip[1]); g.stroke();
        g.beginPath(); g.moveTo(tip[0], tip[1]);
        g.lineTo(tip[0] - 9 * Math.cos(ang - 0.4), tip[1] - 9 * Math.sin(ang - 0.4));
        g.lineTo(tip[0] - 9 * Math.cos(ang + 0.4), tip[1] - 9 * Math.sin(ang + 0.4));
        g.closePath(); g.fill();
        press = { x: tip[0] + 14 * Math.cos(ang), y: tip[1] + 14 * Math.sin(ang), text: site.press[0] + '\u2013' + site.press[1] + ' N' };
      }
    }

    if (!s3) { g.lineWidth = 1; g.strokeStyle = C.line; edges(false); }

    /* centre of mass */
    var cm = tool.com && this.labels ? P(tool.com) : null;
    function massMark(x, y) {
      g.beginPath(); g.arc(x, y, 8, 0, 6.2832); g.fillStyle = '#010611'; g.fill();
      g.beginPath(); g.moveTo(x, y); g.arc(x, y, 8, 0, 1.5708); g.closePath(); g.moveTo(x, y); g.arc(x, y, 8, 3.1416, 4.7124); g.closePath(); g.fillStyle = C.fog; g.fill();
      g.beginPath(); g.arc(x, y, 8, 0, 6.2832); g.strokeStyle = C.fog; g.lineWidth = 1.4; g.stroke();
    }

    g.font = '500 11px ' + MONO;
    g.textBaseline = 'middle';
    var taken = [];
    /* where the drawing ends on the screen: long labels stand outside of it */
    var ex0 = Infinity, ex1 = -Infinity, ey0 = Infinity, ey1 = -Infinity;
    corners.concat(ring(rb, zb - 0.018).map(P)).forEach(function (q) { ex0 = Math.min(ex0, q[0]); ex1 = Math.max(ex1, q[0]); ey0 = Math.min(ey0, q[1]); ey1 = Math.max(ey1, q[1]); });
    function clear(x0, w, y) {
      taken.forEach(function (t) { if (x0 < t[0] + t[2] + 6 && x0 + w + 6 > t[0] && Math.abs(y - t[1]) < 15) y = t[1] + (y < t[1] ? -15 : 15); });
      return y;
    }
    function leader(x0, y0, x1, y1) {
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
      g.strokeStyle = 'rgba(237,241,247,0.42)'; g.lineWidth = 1; g.stroke();
    }
    /* one point, with its coordinates: the one under the pointer, or one picked in turn. Beside the drawing they stand in a column, above
       it in a row. The line is drawn first, so that every label stays readable on top of it */
    var co = g.measureText('z -000.0 mm').width, ti = !s3 || !this.tags ? -1 : this.hot >= 0 ? this.hot : this.calm || this.tag.t > 0 ? this.tag.i : -1, tag = null;
    if (ti >= 0 && ti < Math.floor(this.shown)) {
      tag = { x: s3.sx[ti], y: s3.sy[ti], a: this.hot >= 0 ? 1 : this.calm ? Math.min(1, this.tag.t / 0.25) : Math.max(0, Math.min(1, this.tag.t / 0.35, (2.1 - this.tag.t) / 0.25)),
        text: 'x ' + (s3.p[ti * 3] / 10).toFixed(1) + '  y ' + (s3.p[ti * 3 + 1] / 10).toFixed(1) + '  z ' + (s3.p[ti * 3 + 2] / 10).toFixed(1) + ' mm' };
      if (this.labels) {
        tag.lx = ex0 - co - (this.out && this.out.marks.some(function (m) { return m[0] < ex0 && Math.abs(m[1] - tag.y) < 30; }) ? 62 : 16);          /* a size stands there: further out */
        tag.left = tag.lx > 6;
        tag.ly = tag.left ? Math.max(24, Math.min(H - 24, tag.y)) : Math.max(18, ey0 - 34);
        g.globalAlpha = tag.a;
        if (tag.left) leader(tag.x - 5, tag.y, tag.lx + co * 8 / 11 + 8, tag.ly); else leader(tag.x, tag.y - 5, tag.x, tag.ly + 9);
        g.globalAlpha = 1;
      }
    }
    function label(x, y, text, color, align, soft) {
      var w = g.measureText(text).width, x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2, y1;
      if (x0 < 6) { x += 6 - x0; x0 = 6; }
      if (x0 + w > W - 6) { x -= x0 + w - (W - 6); x0 = W - 6 - w; }
      y1 = clear(x0, w, y);
      if (soft && y1 !== y) return false;
      y = y1;
      taken.push([x0, y, w]);
      g.textAlign = align || 'center';
      g.lineWidth = 4; g.strokeStyle = '#010611'; g.strokeText(text, x, y);
      g.fillStyle = color; g.fillText(text, x, y);
      return true;
    }
    if (this.labels) {
      if (this.turn) g.globalAlpha = 1 - Math.min(1, this.turn / 0.35);          /* the words come when the drawing has nearly stopped */
      if (cm) {
        var kg = tool.mass ? tool.mass + ' kg' : '', kw = g.measureText(kg).width;
        if (kg && flat) { leader(cm[0], cm[1], cm[0], ey1 + 14); label(cm[0], ey1 + 25, kg, C.fog); }
        else if (kg && ex1 - cm[0] < 110 && ex1 + 20 + kw < W - 6) { leader(cm[0], cm[1], ex1 + 14, cm[1]); label(ex1 + 20, cm[1], kg, C.fog, 'left'); }
        else if (kg) label(cm[0] + 17, cm[1] - 13, kg, C.fog, 'left');
        massMark(cm[0], cm[1]);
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
          if (press && !flat && k[0] < 4 && my > oy) continue;          /* the arrow is down there */
          dist = (mx - ox) * (mx - ox) + (my - oy) * (my - oy);
          if (!best || dist > best.d) best = { x: mx, y: my, d: dist };
        }
        if (!best) return;
        var vx2 = best.x - ox, vy2 = best.y - oy, n2 = Math.sqrt(vx2 * vx2 + vy2 * vy2) || 1, lx2 = best.x + vx2 / n2 * 26, half = g.measureText(mm(k[1]) + ' mm').width / 2 + 4;
        if (!flat && k[0] < 4 && dz > 1.5 * Math.max(dx, dy)) lx2 = vx2 < 0 ? Math.min(lx2, ox - half) : Math.max(lx2, ox + half);          /* a slim tool: one size on each side of its axis */
        label(lx2, best.y + vy2 / n2 * 15, mm(k[1]) + ' mm', C.mist);
      });
      if (sp0 && site.name && !s3) label(sp0[0] - (site.kind === 'plane' ? 0 : 12), sp0[1] + (site.kind === 'plane' ? 18 : 0), PART[site.name] || site.name, hot ? C.gold : C.soft, site.kind === 'plane' ? 'center' : 'right');
      if (press) label(press.x, press.y, press.text, C.gold);
      var tagb = null;
      ring(rb, zb - 0.009).forEach(function (q0) { var q1 = P(q0); if (!tagb || q1[0] > tagb[0]) tagb = q1; });
      if (flat) { tagb = P([0, -rb, zb - 0.009]); label(tagb[0], tagb[1] - 16, 'Basalt', C.dim, 'center', true); }
      else label(tagb[0] + 12, tagb[1], 'Basalt', C.dim, 'left', true);
      g.globalAlpha = 1;
      this.out = { left: ex0, column: co, marks: taken.slice() };
    }

    if (tag) {
      g.globalAlpha = tag.a;
      g.strokeStyle = this.labels ? C.fog : C.gold; g.lineWidth = 1;
      g.beginPath(); g.arc(tag.x, tag.y, 4.5, 0, 6.2832); g.stroke();
      g.fillStyle = '#fff'; g.fillRect(tag.x - 1.2, tag.y - 1.2, 2.4, 2.4);
      if (this.labels && tag.left) ['x', 'y', 'z'].forEach(function (axis, j) {
        var line = axis + ' ' + ('     ' + (s3.p[ti * 3 + j] / 10).toFixed(1)).slice(-6) + (j > 1 ? ' mm' : '');
        g.textAlign = 'left'; g.lineWidth = 4; g.strokeStyle = '#010611'; g.strokeText(line, tag.lx, tag.ly + (j - 1) * 15);
        g.fillStyle = C.fog; g.fillText(line, tag.lx, tag.ly + (j - 1) * 15);
      });
      else if (this.labels) label(tag.x, tag.ly, tag.text, C.fog, 'center');
      else {
        /* a small drawing: the numbers stay in the corner, clear of the points */
        g.beginPath(); g.moveTo(tag.x, tag.y - 5); g.lineTo(tag.x, 17); g.strokeStyle = 'rgba(234,182,90,0.45)'; g.stroke();
        label(Math.max(8, Math.min(W - 8, tag.x)), 9, tag.text, C.fog, tag.x < W / 2 ? 'left' : 'right');
      }
      g.globalAlpha = 1;
    }
  };

  /* ---------- a tool that runs: what it was told, and what it reports. Panels that share one show the same values ---------- */
  function sim(tool) {
    var act = tool.act || [], obs = tool.obs || [], s = { cmd: {}, time: {}, now: {}, trip: {}, level: 0 };
    act.forEach(function (a) { s.cmd[a.name] = 0; s.time[a.name] = 0; s.now[a.name] = 0; });
    function on(name) { return s.cmd[name] > 0 && !s.trip[name]; }
    s.set = function (name, v) {
      s.cmd[name] = v;
      if (!v) { s.time[name] = 0; s.trip[name] = false; }
    };
    s.step = function (dt) {
      s.level = 0;
      act.forEach(function (a) {
        var target = on(a.name) ? s.cmd[a.name] : 0;
        if (a.kind === 'level') {
          s.now[a.name] += (target - s.now[a.name]) * Math.min(1, dt * 2.4);
          if (Math.abs(target - s.now[a.name]) < 0.4) s.now[a.name] = target;
          s.level = Math.max(s.level, s.now[a.name] / ((a.max || 100) - (a.min || 0) || 1));
        } else if (target) { s.level = 1; }
        if (on(a.name)) {
          s.time[a.name] += dt;
          var lim = 0;
          obs.forEach(function (o) { if (o.kind === 'timer' && o.of === a.name) lim = o.max; });
          if (lim && s.time[a.name] >= lim) { s.time[a.name] = lim; s.trip[a.name] = true; }          /* it switches itself off, as its card says */
        }
      });
      return s.level;
    };
    s.busy = function () { return act.some(function (a) { return on(a.name) || s.now[a.name] !== 0; }); };
    s.text = function (o, raw) {          /* raw: the word the tool itself sends */
      var word = (o.labels || ['off', 'on'])[on(o.of) ? 1 : 0];
      return o.kind === 'state' ? (!raw && STATE[word]) || word
        : o.kind === 'timer' ? s.time[o.of].toFixed(1) + ' ' + (o.unit || 's')
        : o.kind === 'follow' ? Math.round(s.now[o.of]) + (o.unit ? ' ' + o.unit : '')
        : o.kind === 'fixed' ? Number(o.value).toFixed(o.digits || 0) + (o.unit ? ' ' + o.unit : '') : '';
    };
    return s;
  }

  /* ---------- panel: controls and readings built from the description ----------
     opt: still (nothing runs), onchange, sim (shared with another panel, whoever made it steps it), head (the heading tag) */
  var uid = 0;
  function panel(el, tool, opt) {
    opt = opt || {};
    var s = opt.sim || sim(tool), H = opt.head || 'h3', outs = [], sets = [], html = '';
    if ((tool.act || []).length) {
      html += '<' + H + '>' + L.controls + '</' + H + '>';
      tool.act.forEach(function (a, i) {
        var id = 'xl-ctl-' + (++uid);
        if (a.kind === 'level') {
          html += '<div class="ctl"><label class="ctl__name" for="' + id + '">' + (SET[a.name] || human(a.name)) + '</label>' +
            '<input id="' + id + '" type="range" min="' + (a.min || 0) + '" max="' + (a.max == null ? 100 : a.max) + '" step="1" value="' + (a.min || 0) + '" data-act="' + i + '">' +
            '<output for="' + id + '">' + (a.min || 0) + (a.unit ? ' ' + a.unit : '') + '</output></div>';
        } else {
          var lab = a.labels || ['off', 'on'];
          html += '<div class="ctl"><span class="ctl__name" id="' + id + '">' + (SET[a.name] || human(a.name)) + '</span><span class="seg" role="group" aria-labelledby="' + id + '">' +
            '<button type="button" data-act="' + i + '" data-v="0" aria-pressed="true">' + (STATE[lab[0]] || lab[0]) + '</button>' +
            '<button type="button" data-act="' + i + '" data-v="1" aria-pressed="false">' + (STATE[lab[1]] || lab[1]) + '</button></span></div>';
        }
      });
    }
    if ((tool.obs || []).length) {
      html += '<' + H + '>' + L.readings + '</' + H + '><dl class="obs">';
      tool.obs.forEach(function (o, i) { html += '<div><dt>' + reading(o.name) + '</dt><dd data-obs="' + i + '">' + (opt.still ? (o.unit || '\u2013') : '') + '</dd></div>'; });
      html += '</dl>';
    }
    if (!html) html = '<p class="live__none">' + L.none + '</p>';
    el.innerHTML = html;
    Array.prototype.forEach.call(el.querySelectorAll('[data-obs]'), function (n) { outs[+n.getAttribute('data-obs')] = n; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-act]'), function (n) { var i = +n.getAttribute('data-act'); (sets[i] = sets[i] || []).push(n); });

    function told(i, v) {
      s.set(tool.act[i].name, v);
      controls();
      if (opt.onchange) opt.onchange();
    }
    el.onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (b) told(+b.getAttribute('data-act'), +b.getAttribute('data-v'));
    };
    el.oninput = function (e) {
      var r = e.target;
      if (r.getAttribute && r.getAttribute('data-act') != null) told(+r.getAttribute('data-act'), +r.value);
    };

    /* each control shows the value in force, also when it was set somewhere else */
    var shown = [];
    function controls() {
      (tool.act || []).forEach(function (a, i) {
        var v = s.cmd[a.name], n = sets[i];
        if (shown[i] === v) return;
        shown[i] = v;
        if (a.kind === 'level') {
          n[0].value = v;
          n[0].nextElementSibling.textContent = v + (a.unit ? ' ' + a.unit : '');
          n[0].style.setProperty('--fill', ((v - (+n[0].min)) / ((+n[0].max - (+n[0].min)) || 1) * 100) + '%');
        } else n.forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-v') === (v ? 1 : 0) ? 'true' : 'false'); });
      });
    }
    function paint() {
      controls();
      (tool.obs || []).forEach(function (o, i) {
        var text = s.text(o);
        if (outs[i] && text && outs[i].textContent !== text) outs[i].textContent = text;
      });
    }
    function tick(dt) {
      if (!opt.sim) s.step(dt);
      paint();
      return s.level;
    }
    if (!opt.still) tick(0);
    return { tick: tick, state: s };
  }

  /* what was read, as rows of [name, value]. points: how many the shape has, for a page that has not fetched the shape */
  function facts(tool, points) {
    var lo = tool.bbox[0], hi = tool.bbox[1], s = tool.site, sh = shapeOf(tool), rows = [];
    points = sh ? sh.n : points;
    rows.push([L.shape, points ? num(points) + ' ' + L.points : L.box]);
    rows.push([L.bounds, mm(hi[0] - lo[0]) + ' \u00d7 ' + mm(hi[1] - lo[1]) + ' \u00d7 ' + mm(hi[2] - lo[2]) + ' mm']);
    if (tool.mass) rows.push([L.mass, tool.mass + ' kg']);
    if (tool.com) rows.push([L.com, '(' + tool.com.map(mm).join(', ') + ') mm']);
    if (s) {
      rows.push([L.site, (PART[s.name] || s.name) + ' \u00b7 ' + (L[s.kind] || s.kind) + (s.size && s.kind === 'plane' ? ' ' + mm(s.size[0]) + ' \u00d7 ' + mm(s.size[1]) + ' mm' : s.size && s.kind === 'edge' ? ' ' + mm(s.size[0]) + ' mm' : '')]);
      if (s.press) rows.push([L.press, s.press[0] + '\u2013' + s.press[1] + ' N']);
      if (s.speed) rows.push([L.speed, L.upto + s.speed + ' m/s']);
      if (s.dwell) rows.push([L.dwell, L.longest + s.dwell + ' s']);
    }
    return rows;
  }
  function readout(el, tool, points) {
    el.innerHTML = facts(tool, points).map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('');
  }

  window.XLLive = { Viewer: Viewer, sim: sim, panel: panel, readout: readout, facts: facts, human: human, reading: reading, num: num, shapeOf: shapeOf };
})();
