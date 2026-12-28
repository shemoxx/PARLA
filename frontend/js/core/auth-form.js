// Small things the login and registration pages have in common.
import { $, $$, on } from './dom.js';
import { t } from './i18n.js';
import { safeNext } from './ui.js';

const query = new URLSearchParams(window.location.search);
export const next = safeNext(query.get('next'));
export const justRegistered = query.get('registered') === '1';
export const withNext = (path, extra = '') => {
  const params = new URLSearchParams(extra);
  if (next) params.set('next', next);
  return params.size ? `${path}?${params}` : path;
};

export function prepareAuthPage(otherPage) {
  $('#other-page').href = withNext(otherPage);
  on(document, 'click', '.password-toggle', (event, button) => {
    const input = document.getElementById(button.getAttribute('aria-controls'));
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.dataset.i18n = show ? 'auth.hidePassword' : 'auth.showPassword';
    button.textContent = t(button.dataset.i18n);
  });
  $$('.auth-image').forEach((image) => { image.loading = 'lazy'; });
}
