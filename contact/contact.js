/* The contact form goes out as an email that the visitor sends: XLMail in site.js opens it. This script copies the address and looks
   at the two required fields before. It sends nothing, stores nothing and logs nothing. */
(() => {
  'use strict';

  const form = document.querySelector('[data-contact-form]');
  if (!form) return;

  const zh = document.documentElement.lang.toLowerCase().startsWith('zh');
  const say = zh ? {
    copied: '已复制 contact@xilume.co',
    notCopied: '浏览器没有允许复制，请选中 contact@xilume.co 手动复制',
    noEmail: '请填写邮箱，我们会回复到这里',
    badEmail: '邮箱格式不对，例如 you@example.com',
    noQuestion: '请写下你的问题，一句话也可以'
  } : {
    copied: 'Copied contact@xilume.co',
    notCopied: 'The browser did not allow it. Select contact@xilume.co and copy it manually.',
    noEmail: 'Enter your email. We reply to this address.',
    badEmail: 'Check the email address, for example you@example.com.',
    noQuestion: 'Write your question. One sentence is enough.'
  };

  const copyButton = document.querySelector('[data-contact-copy-email]');
  const copyStatus = document.querySelector('[data-contact-copy-status]');
  if (copyButton && copyStatus) {
    copyButton.hidden = false;
    copyButton.addEventListener('click', async () => {
      try {
        const clipboard = window.navigator && window.navigator.clipboard;
        if (!clipboard || typeof clipboard.writeText !== 'function') throw new Error('Clipboard unavailable');
        await clipboard.writeText('contact@xilume.co');
        copyStatus.textContent = say.copied;
      } catch (_) {
        copyStatus.textContent = say.notCopied;
      }
    });
  }

  const email = form.elements.namedItem('email');
  const name = form.elements.namedItem('name');
  const message = form.elements.namedItem('message');
  if (!email || !message || !window.XLMail) return;          // without site.js the browser checks the fields and writes the email itself

  // The sentences under the fields replace the browser's own bubbles. Without this script the bubbles stay.
  form.noValidate = true;
  // The browser still answers what it thinks of an address: "you@example.com," and "<you@example.com>" are wrong.
  const checks = [
    [email, () => !email.value ? say.noEmail : !(email.validity && email.validity.typeMismatch) && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value) ? '' : say.badEmail],
    [message, () => message.value ? '' : say.noQuestion]
  ];

  function mark(field, text) {
    const line = form.querySelector(`[data-contact-error="${field.name}"]`);
    if (line) line.textContent = text;
    if (text) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid');
  }

  for (const [field] of checks) field.addEventListener('input', () => mark(field, ''));

  let opened = -1000;
  form.addEventListener('submit', event => {
    event.preventDefault();
    for (const field of [email, name, message]) if (field) field.value = field.value.trim();
    let first = null;
    for (const [field, problem] of checks) {
      const text = problem();
      mark(field, text);
      if (text && !first) first = field;
    }
    if (first) {
      const line = form.querySelector('[data-said]');          // what an email that opened before has left there
      if (line) line.textContent = '';
      if (first.focus) first.focus();
      return;
    }
    if (event.timeStamp - opened < 1000) return;          // a second click while the email opens
    opened = event.timeStamp;
    window.XLMail(form);
  });
})();
