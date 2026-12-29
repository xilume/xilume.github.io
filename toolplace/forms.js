/* What the ToolPlace forms and the integration form share. All of them are plain POST forms that work without this file.
   XLForm(form, rules, before)
     rules   checked from top to bottom when the visitor sends; the first problem stops the form, is written under its field and gets the focus.
             { at: element that gets the focus, problem: function that returns the sentence to show, or '' when all is well,
               under: optional, the element after which the sentence is written when that is not the end of the field }
     before  runs after the last check, before the form leaves
   The form hears the event xl-ready when it can be filled in and sent again: on every visit, after Back, and when FormSubmit has not answered for 15 seconds.
   Nothing is sent by a script. */
window.XLForm = (function () {
  'use strict';
  var zh = /^zh/i.test(document.documentElement.lang || '');
  function XLForm(form, rules, before) {
    var send = form.querySelector('[type="submit"]'), label = send.textContent, slow = 0;
    form.noValidate = true;
    /* a field made by core.field() has a place for the message, <id>-err, that stays */
    function own(el) { return document.getElementById(el.id + '-err'); }
    function clear(el) {
      if (own(el)) { own(el).textContent = ''; el.removeAttribute('aria-invalid'); return; }
      var line = document.getElementById(el.id + '-error');
      if (line) line.remove();
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    }
    /* also: the other field that the message speaks of. Whoever puts that one right is done as well */
    function show(el, text, under, also) {
      clear(el);
      var field = el.closest('.field') || el.parentNode, line = own(el);
      if (!line) {
        line = document.createElement('p');
        line.className = 'field__error';
        line.id = el.id + '-error';
        if (under) under.after(line); else field.appendChild(line);
        el.setAttribute('aria-describedby', line.id);
      }
      line.textContent = text;
      el.setAttribute('aria-invalid', 'true');
      /* move the page only when the field is not wholly in view below the bar. What the message stands under may be hidden while it is there, so the message itself counts */
      var target = under ? line : field, place = target.getBoundingClientRect();
      if (place.top < 80 || place.bottom > window.innerHeight) target.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
      var heard = also ? [field, also] : [field];
      function gone() { clear(el); heard.forEach(function (x) { x.removeEventListener('input', gone); }); }
      heard.forEach(function (x) { x.addEventListener('input', gone); });
    }
    form.addEventListener('submit', function (e) {
      rules.forEach(function (r) { clear(r.at); });
      for (var i = 0; i < rules.length; i++) {
        var text = rules[i].problem();
        if (text) { e.preventDefault(); show(rules[i].at, text, rules[i].under, rules[i].also); return; }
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
      slow = setTimeout(ready, 15000);
    });
    /* back from the verification page, or no page came and the visitor stopped it: the form is still filled in and can be sent again */
    function ready() { clearTimeout(slow); send.disabled = false; send.textContent = label; form.dispatchEvent(new Event('xl-ready')); }
    window.addEventListener('pageshow', ready);
  }
  /* the rule every form has */
  XLForm.email = function (el) {
    return { at: el, problem: function () {
      /* a space in front of it or behind it comes with pasting, also one that nobody sees (U+00A0, U+3000). It goes before the browser is asked */
      var v = el.value.trim();
      if (el.value !== v) el.value = v;
      if (!v) return zh ? '请填写邮箱' : 'Enter your email address.';
      /* the browser shows no bubble of its own here (noValidate), but it still knows what is wrong: "you@example.com," or "<you@example.com>", as it comes out of a mail program */
      return !(el.validity && el.validity.typeMismatch) && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : zh ? '邮箱格式不对，例如 you@example.com' : 'This is not an email address. Example: you@example.com';
    } };
  };
  return XLForm;
})();
