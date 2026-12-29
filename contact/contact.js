/* The contact form is a plain POST and works without this file: the confirmation email of FormSubmit needs its verification page,
   so the browser has to go there itself. This script copies the address, looks at the two required fields before the form leaves
   and gives the button back when the visitor returns. It sends nothing, stores nothing and logs nothing. */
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
    noQuestion: '请写下你的问题，一句话也可以',
    sending: '正在发送',
    opening: '正在打开验证页面',
    failed: '没有发送，请发邮件到 contact@xilume.co'
  } : {
    copied: 'Copied contact@xilume.co',
    notCopied: 'The browser did not allow it. Select contact@xilume.co and copy it manually.',
    noEmail: 'Enter your email. We reply to this address.',
    badEmail: 'Check the email address, for example you@example.com.',
    noQuestion: 'Write your question. One sentence is enough.',
    sending: 'Sending',
    opening: 'The verification page is opening.',
    failed: 'This was not sent. Please email contact@xilume.co.'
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
  const honey = form.elements.namedItem('_honey');
  const next = form.elements.namedItem('_next');
  const button = form.querySelector('[data-contact-submit]');
  const label = form.querySelector('[data-contact-submit-label]');
  const status = form.querySelector('[data-contact-status]');
  if (!email || !message) return;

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

  function announce(text, state) {
    if (!status) return;
    status.textContent = text;
    status.dataset.state = state;
  }

  for (const [field] of checks) field.addEventListener('input', () => mark(field, ''));

  // Back from the verification page: the answers are still in the form and can be sent again.
  const returns = Boolean(button && label && typeof window.addEventListener === 'function');
  if (returns) {
    const idle = label.textContent;
    window.addEventListener('pageshow', () => {
      button.disabled = false;
      label.textContent = idle;
      announce('', '');
    });
  }

  form.addEventListener('submit', event => {
    for (const field of [email, name, message]) if (field) field.value = field.value.trim();
    let first = null;
    for (const [field, problem] of checks) {
      const text = problem();
      mark(field, text);
      if (text && !first) first = field;
    }
    if (first) {
      event.preventDefault();
      if (first.focus) first.focus();
      return;
    }
    if (honey && honey.value) {
      event.preventDefault();
      announce(say.failed, 'error');
      return;
    }
    // After the verification step the visitor comes back to the address this form stands on, also when that is a preview.
    if (next) next.value = next.value.replace(/^https?:\/\/[^/]+/, window.location.origin);
    // The browser goes on to FormSubmit. Nothing here says that a message has arrived.
    announce(say.opening, 'sending');
    if (returns) { button.disabled = true; label.textContent = say.sending; }
  });
})();
