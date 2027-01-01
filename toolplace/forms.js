/* What the ToolPlace forms and the integration form share. Each of them goes out as an email that the visitor sends: XLMail in site.js.
   XLForm(form, rules, before)
     rules   checked from top to bottom when the visitor sends; the first problem stops the form, is written under its field and gets the focus.
             { at: element that gets the focus, problem: function that returns the sentence to show, or '' when all is well,
               under: optional, the element after which the sentence is written when that is not the end of the field }
     before  runs after the last check, before the email opens. It gives the name of a file that the visitor has to attach, or nothing
   The form hears the event xl-ready when it can be filled in and sent again: on every visit, and a second after the email has opened.
   Nothing is sent by a script. */
window.XLForm = (function () {
  'use strict';
  var zh = /^zh/i.test(document.documentElement.lang || '');
  function XLForm(form, rules, before) {
    if (!window.XLMail) return;          /* site.js has not arrived: the browser checks the fields and writes the email itself */
    var opening = 0, said = form.querySelector('[data-said]');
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
      e.preventDefault();
      if (opening) return;          /* a second click while the email opens */
      rules.forEach(function (r) { clear(r.at); });
      for (var i = 0; i < rules.length; i++) {
        var text = rules[i].problem();
        if (text) { said.textContent = ''; show(rules[i].at, text, rules[i].under, rules[i].also); return; }
      }
      window.XLMail(form, before && before());
      opening = setTimeout(ready, 1000);
    });
    function ready() { clearTimeout(opening); opening = 0; form.dispatchEvent(new Event('xl-ready')); }
    window.addEventListener('pageshow', ready);
    form.addEventListener('reset', function () { said.textContent = ''; });          /* and with the answers goes what was left to do for them */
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
