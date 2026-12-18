/* Home, first screen: the card a tool sends, one tab per tool. Card text comes from toolif/tools.js, word for word. */
(function () {
  var TOOLS = window.XL_TOOLS || {};
  var zh = /^zh/i.test(document.documentElement.lang || '');
  var pre = zh ? '/zh-cn' : '';
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.hero [role="tab"]'));
  var card = document.getElementById('card');
  var more = document.getElementById('card-more');
  if (!tabs.length || !card) return;
  var YOURS = zh ? {
    rows: [['what', '这是什么工具'], ['use', '怎么拿、怎么动、用多大力'], ['avoid', '绝对不能发生的事']],
    more: ['填写你的工具，免费', pre + '/toolif/describe/']
  } : {
    rows: [['what', 'What the tool is.'], ['use', 'How to hold it, move it and press.'], ['avoid', 'What must never happen.']],
    more: ['Describe your tool. Free.', pre + '/toolif/describe/']
  };
  var ALL = [zh ? '看全部六项' : 'See all six fields', pre + '/toolif/#card'];

  function show(tab) {
    var key = tab.getAttribute('data-tool'), tool = TOOLS[key], rows, link;
    if (tool) { rows = ['what', 'use', 'avoid'].map(function (k) { return [k, tool.card[k]]; }); link = ALL; }
    else { rows = YOURS.rows; link = YOURS.more; }
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    card.setAttribute('aria-labelledby', tab.id);
    card.classList.toggle('is-blank', !tool);
    card.style.setProperty('--t0', '0s');      /* after the first load the card answers at once */
    card.textContent = '';
    rows.forEach(function (r) {
      var row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = r[0];
      dd.textContent = r[1];
      row.appendChild(dt);
      row.appendChild(dd);
      card.appendChild(row);
    });
    if (more) { more.textContent = link[0]; more.setAttribute('href', link[1]); }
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
})();
