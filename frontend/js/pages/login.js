import { startPage } from '../core/layout.js';
import { $ } from '../core/dom.js';
import { translate } from '../core/i18n.js';
import { api, setCsrfToken } from '../core/api.js';
import { handleForm } from '../core/ui.js';
import { next, justRegistered, withNext, prepareAuthPage } from '../core/auth-form.js';

startPage(() => {
  prepareAuthPage('/register');
  const notice = $('#login-notice');
  if (justRegistered || next) {
    notice.dataset.i18n = justRegistered ? 'auth.registered' : 'auth.loginToContinue';
    notice.classList.toggle('notice-success', justRegistered);
    notice.hidden = false;
    translate(notice.parentElement);
  }
  // Reloading the page should not repeat the success message.
  if (justRegistered) window.history.replaceState(null, '', withNext('/login'));

  handleForm($('#login-form'), async ({ email, password }) => {
    const { csrfToken } = await api.post('/auth/login', { email, password });
    setCsrfToken(csrfToken);
    window.location.assign(next ?? '/');
  });
});
