/* ToolIF page: the card with all six fields, one tab per tool. Card text comes from tools.js, word for word. */
(function () {
  var TOOLS = window.XL_TOOLS || {};
  var KEYS = ['what', 'does', 'use', 'avoid', 'done', 'fail'];
  Array.prototype.forEach.call(document.querySelectorAll('[data-cards]'), function (root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    var card = root.querySelector('.card');
    if (!card || !tabs.length) return;
    var say = (card.getAttribute('data-say') || '').split('|');
    var lang = card.getAttribute('data-say-lang') || 'en';
    function show(tab) {
      var tool = TOOLS[tab.getAttribute('data-tool')];
      if (!tool) return;
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
      });
      card.setAttribute('aria-labelledby', tab.id);
      card.style.setProperty('--t0', '0s');
      card.textContent = '';
      KEYS.forEach(function (k, i) {
        var row = document.createElement('div'), dt = document.createElement('dt'), sp = document.createElement('span'), dd = document.createElement('dd');
        dt.textContent = k;
        sp.className = 'card__say';
        sp.lang = lang;
        sp.textContent = say[i] || '';
        dd.textContent = tool.card[k];
        row.appendChild(dt);
        row.appendChild(sp);
        row.appendChild(dd);
        card.appendChild(row);
      });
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
  });
})();
