/* What the ToolPlace forms and the integration form share. All of them are plain POST forms that work without this file.
   XLForm(form, rules, before)
     rules   checked from top to bottom when the visitor sends; the first problem stops the form, is written under its field and gets the focus.
             { at: element that gets the focus, problem: function that returns the sentence to show, or '' when all is well,
               under: optional, the element after which the sentence is written when that is not the end of the field }
     before  runs after the last check, before the form leaves
   Nothing is sent by a script. */
window.XLForm = (function () {
  'use strict';
  var zh = /^zh/i.test(document.documentElement.lang || '');
  function XLForm(form, rules, before) {
    var send = form.querySelector('[type="submit"]'), label = send.textContent;
    form.noValidate = true;
    function clear(el) {
      var line = document.getElementById(el.id + '-error');
      if (line) line.remove();
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    }
    function show(el, text, under) {
      clear(el);
      var line = document.createElement('p'), field = el.closest('.field') || el.parentNode;
      line.className = 'field__error';
      line.id = el.id + '-error';
      line.textContent = text;
      if (under) under.after(line); else field.appendChild(line);
      el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-describedby', line.id);
      (under || field).scrollIntoView({ block: 'start' });
      el.focus({ preventScroll: true });
      field.addEventListener('input', function gone() { clear(el); field.removeEventListener('input', gone); });
    }
    form.addEventListener('submit', function (e) {
      rules.forEach(function (r) { clear(r.at); });
      for (var i = 0; i < rules.length; i++) {
        var text = rules[i].problem();
        if (text) { e.preventDefault(); show(rules[i].at, text, rules[i].under); return; }
      }
      if (before) before();
      /* after the verification step the visitor comes back to the address this form stands on, also when that is a preview */
      var next = form.elements._next;
      if (next) {
        next.value = location.origin + new URL(next.value).pathname;
        /* a mark for that page: this browser sent a form. Without it the page only shows its text, for example when it is opened from the history */
        try { sessionStorage.setItem('xl-sent', next.value.split('/').slice(-3)[0]); } catch (e) { /* private mode */ }
      }
      send.disabled = true;
      send.textContent = zh ? '正在发送' : 'Sending';
    });
    /* back from the verification page: the form is still filled in and can be sent again */
    window.addEventListener('pageshow', function () { send.disabled = false; send.textContent = label; });
  }
  /* the rule every form has */
  XLForm.email = function (el) {
    return { at: el, problem: function () {
      var v = el.value.trim();
      if (!v) return zh ? '请填写邮箱，我们会回复到这里' : 'Enter your email. We reply to this address.';
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : zh ? '邮箱格式不对，例如 you@example.com' : 'Check the email address, for example you@example.com.';
    } };
  };
  return XLForm;
})();
