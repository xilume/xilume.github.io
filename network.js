/* The figure about integrations: every arm joined with every tool, or all of them on one interface.
   Home shows it with two steppers, Company as a still picture. The markup in those pages is what this file writes
   for 4 arms and 6 tools, so the figure is complete without the script. To write it again:
     node network.js en        node network.js zh        (add "still" for the one without steppers) */
(function () {
  'use strict';
  var ARMS = [['cobot', 540, 1065], ['desk', 540, 759], ['scara', 540, 590], ['mobile', 600, 690]];
  var TOOLS = ['iron', 'gripper', 'driver', 'suction', 'torch', 'glue', 'brush', 'pipette', 'soldering', 'turner'];
  var MAX = { arms: 6, tools: 10 }, ART = ['', 'images', 'toolplace', ''].join('/');
  var WORDS = {
    en: {
      arms: 'Arms', tools: 'Tools', less: { arms: 'One arm fewer', tools: 'One tool fewer' }, more: { arms: 'One arm more', tools: 'One tool more' },
      now: 'Today', one: 'With one interface', bar: 'Basalt + ToolIF',
      nowText: 'Each line is a bracket, wiring and a driver.', oneText: '<span>Each arm model is integrated once.</span> <span>Each tool is described once.</span>',
      n: function (k, name) { return k + ' ' + (k === 1 ? name.slice(0, -1) : name); }, arm: 'arms', tool: 'tools', unit: function (k) { return k === 1 ? 'integration' : 'integrations'; },
      say: function (a, t) { return WORDS.en.n(a, 'arms') + ' and ' + WORDS.en.n(t, 'tools') + ': ' + a * t + ' ' + WORDS.en.unit(a * t) + ' today, ' + (a + t) + ' with one interface.'; }
    },
    zh: {
      arms: '机械臂', tools: '工具', less: { arms: '减少一款机械臂', tools: '减少一把工具' }, more: { arms: '增加一款机械臂', tools: '增加一把工具' },
      now: '现在', one: '用同一个接口', bar: 'Basalt + ToolIF',
      nowText: '每条线都要单独做<span>一套支架、接线和驱动程序</span>', oneText: '<span>每款机械臂只集成一次，</span><span>每把工具只描述一次</span>',
      n: function (k, name) { return k + (name === 'arms' ? ' 款机械臂' : ' 把工具'); }, arm: 'arms', tool: 'tools', unit: function () { return '次集成'; },
      say: function (a, t) { return a + ' 款机械臂、' + t + ' 把工具：现在要 ' + a * t + ' 次集成，用同一个接口要 ' + (a + t) + ' 次'; }
    }
  };

  function r(v) { return Math.round(v * 10) / 10; }
  /* one half as SVG. one: on one interface. add: 'arms' or 'tools' when the last of them has just been added */
  function plot(one, a, t, narrow, add) {
    var W = narrow ? 326 : 588, armH = narrow ? 82 : 132, toolH = narrow ? 38 : 56, n1 = armH + (narrow ? 15 : 20), n2 = n1 + (narrow ? 90 : 132);
    var H = n2 + toolH + (narrow ? 14 : 18), mode = one ? 'night' : 'day', bar = narrow ? 32 : 40, b1 = (n1 + n2 - bar) / 2, out = [], i, j;
    function ax(k) { return r(W * (k + 0.5) / a); }
    function tx(k) { return r(W * (k + 0.5) / t); }
    function line(x1, y1, x2, y2, fresh, k) { return '<path' + (fresh ? ' class="is-new"' : '') + ' style="--i:' + k + '" pathLength="1" d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '"/>'; }
    out.push('<g class="net__lines">');
    if (one) {
      for (i = 0; i < a; i++) out.push(line(ax(i), n1, ax(i), b1, add === 'arms' && i === a - 1, i));
      for (j = 0; j < t; j++) out.push(line(tx(j), b1 + bar, tx(j), n2, add === 'tools' && j === t - 1, a + j));
    } else for (i = 0; i < a; i++) for (j = 0; j < t; j++) out.push(line(ax(i), n1, tx(j), n2, (add === 'arms' && i === a - 1) || (add === 'tools' && j === t - 1), i * t + j));
    out.push('</g>');
    if (one) out.push('<rect class="net__bar" x="0" y="' + b1 + '" width="' + W + '" height="' + bar + '" rx="' + (narrow ? 8 : 10) + '"/><text class="net__name" x="' + W / 2 + '" y="' + r(b1 + bar / 2 + 5.5) + '" text-anchor="middle">Basalt + ToolIF</text>');
    out.push('<g class="net__ends">');
    for (i = 0; i < a; i++) out.push('<circle cx="' + ax(i) + '" cy="' + n1 + '" r="' + (narrow ? 4 : 5) + '"/>');
    for (j = 0; j < t; j++) out.push('<circle cx="' + tx(j) + '" cy="' + n2 + '" r="' + (narrow ? 3.5 : 4.5) + '"/>');
    out.push('</g>');
    for (i = 0; i < a; i++) {
      var m = ARMS[i % 4], s = Math.min(armH / m[2], W / a * 0.86 / m[1]), w = r(m[1] * s), h = r(m[2] * s), x = r(ax(i) - w / 2), y = r(armH + 4 - h);
      out.push('<image' + (add === 'arms' && i === a - 1 ? ' class="is-new"' : '') + ' href="' + ART + 'arm-' + m[0] + '-' + mode + '.webp" width="' + w + '" height="' + h + '"' + (i > 3 ? ' transform="translate(' + r(ax(i) + w / 2) + ' ' + y + ') scale(-1 1)"' : ' x="' + x + '" y="' + y + '"') + '/>');
    }
    for (j = 0; j < t; j++) {
      var q = r(Math.min(toolH, W / t * 0.94));
      out.push('<image' + (add === 'tools' && j === t - 1 ? ' class="is-new"' : '') + ' href="' + ART + 'mini-' + TOOLS[j] + '-' + mode + '.webp" x="' + r(tx(j) - q / 2) + '" y="' + r(n2 + (narrow ? 8 : 10)) + '" width="' + q + '" height="' + q + '"/>');
    }
    return '<svg viewBox="0 0 ' + W + ' ' + r(H) + '" aria-hidden="true" focusable="false">' + out.join('') + '</svg>';
  }
  function half(one, a, t, words) {
    var k = one ? a + t : a * t;
    return '<div class="net__half net__half--' + (one ? 'one' : 'now') + '"><h3 class="t-h3">' + (one ? words.one : words.now) + '</h3><div class="net__plot">' + plot(one, a, t, false) + '</div>'
      + '<p class="net__sum"><b class="num">' + k + '</b><span><strong>' + words.unit(k) + '</strong><small>' + words.n(a, 'arms') + (one ? ' + ' : ' \u00d7 ') + words.n(t, 'tools') + '</small></span><i aria-hidden="true"></i></p>'
      + '<p class="net__text">' + (one ? words.oneText : words.nowText) + '</p></div>';
  }
  function stepper(what, value, words) {
    return '<div class="stepper" role="group" aria-label="' + words[what] + '"><span>' + words[what] + '</span><button type="button" data-step="-1" data-of="' + what + '" aria-label="' + words.less[what] + '"></button><output>' + value + '</output><button type="button" data-step="1" data-of="' + what + '" aria-label="' + words.more[what] + '"></button></div>';
  }
  function figure(lang, still) {
    var words = WORDS[lang], a = 4, t = 6;
    return '<figure class="net"' + (still ? '' : ' data-net') + '>' + (still ? '' : '<div class="net__ctl" hidden>' + stepper('arms', a, words) + stepper('tools', t, words) + '</div>')
      + '<div class="net__halves">' + half(false, a, t, words) + half(true, a, t, words) + '</div><figcaption class="visually-hidden" role="status">' + words.say(a, t) + '</figcaption></figure>';
  }
  if (typeof document === 'undefined') {
    if (typeof process !== 'undefined' && process.argv[2]) process.stdout.write(figure(process.argv[2], process.argv[3] === 'still'));
    return;
  }

  var fig = document.querySelector('[data-net]');
  if (!fig) return;
  var words = WORDS[/^zh/.test(document.documentElement.lang) ? 'zh' : 'en'], now = { arms: 4, tools: 6 };
  var halves = [].slice.call(fig.querySelectorAll('.net__half')), say = fig.querySelector('[role="status"]'), narrow = window.matchMedia('(max-width: 700px)');
  var quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches, timer = 0;

  function draw(add) { halves.forEach(function (el, k) { el.querySelector('.net__plot').innerHTML = plot(k === 1, now.arms, now.tools, narrow.matches, add); }); }
  function sums(change) {
    halves.forEach(function (el, k) {
      var total = k ? now.arms + now.tools : now.arms * now.tools, tag = el.querySelector('.net__sum i');
      el.querySelector('.net__sum b').textContent = total;
      el.querySelector('.net__sum strong').textContent = words.unit(total);
      el.querySelector('.net__sum small').textContent = words.n(now.arms, 'arms') + (k ? ' + ' : ' \u00d7 ') + words.n(now.tools, 'tools');
      if (!change) return;
      tag.textContent = (change[k] > 0 ? '+' : '\u2212') + Math.abs(change[k]);
      tag.classList.remove('is-on'); void tag.offsetWidth; tag.classList.add('is-on');
    });
    clearTimeout(timer);
    if (change) timer = setTimeout(function () { say.textContent = words.say(now.arms, now.tools); }, 400);
  }
  /* at the end of its range a button stays a button: "disabled" would take the focus away from somebody who steps by keyboard */
  function limits() {
    [].forEach.call(fig.querySelectorAll('[data-step]'), function (b) {
      var of = b.getAttribute('data-of'), up = b.getAttribute('data-step') === '1';
      if (up ? now[of] >= MAX[of] : now[of] <= 1) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.parentNode.querySelector('output').textContent = now[of];
    });
  }
  fig.querySelector('.net__ctl').hidden = false;
  fig.addEventListener('click', function (e) {
    var b = e.target.closest('[data-step]');
    if (!b || b.getAttribute('aria-disabled')) return;
    var of = b.getAttribute('data-of'), by = Number(b.getAttribute('data-step')), was = [now.arms * now.tools, now.arms + now.tools];
    now[of] = Math.min(MAX[of], Math.max(1, now[of] + by));
    fig.classList.remove('is-run');
    draw(by > 0 ? of : null);
    sums([now.arms * now.tools - was[0], now.arms + now.tools - was[1]]);
    limits();
  });
  if (narrow.addEventListener) narrow.addEventListener('change', function () { draw(); }); else narrow.addListener(function () { draw(); });          /* Safari 13 */
  if (narrow.matches) draw();
  limits();

  /* The lines are drawn once, when the figure comes into view. The sums stand from the first frame: no wrong number is ever on screen.
     A page the browser has loaded ahead waits until somebody looks at it */
  function watch() {
    if (quiet || !('IntersectionObserver' in window) || fig.getBoundingClientRect().top < window.innerHeight * 0.8) return;
    fig.classList.add('is-wait');
    new IntersectionObserver(function (seen, io) {
      if (!seen.some(function (s) { return s.isIntersecting; })) return;
      io.disconnect();
      fig.classList.remove('is-wait'); fig.classList.add('is-run');
    }, { rootMargin: '0px 0px -30% 0px' }).observe(fig.querySelector('.net__halves'));
  }
  if (document.prerendering) document.addEventListener('prerenderingchange', watch, { once: true }); else watch();
})();