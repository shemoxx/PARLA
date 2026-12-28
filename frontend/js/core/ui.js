import { html, render, icon, star, $, $$ } from './dom.js';
import { t, has, money, translate } from './i18n.js';

// ---------------------------------------------------------------- messages
let region;
export function toast(message, type = 'success') {
  if (!region) {
    region = document.createElement('div');
    region.className = 'toasts';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  const box = document.createElement('div');
  box.className = `toast toast-${type}`;
  render(box, html`${icon(type === 'error' ? 'alert' : 'check')}<span>${message}</span>`);
  region.replaceChildren(box); // one at a time, the newest wins
  setTimeout(() => box.remove(), type === 'error' ? 6000 : 3500);
}

export const errorText = (error) => {
  const key = `errors.${error.code}`;
  return t(has(key) ? key : 'errors.SERVER_ERROR', { count: error.extra?.available });
};

/** Local address to return to after login. Never another website. */
export function safeNext(value) {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin && value.startsWith('/') && !/^\/[/\\]/.test(value) ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}

let leaving = false;
export function sendToLogin(next = window.location.pathname + window.location.search) {
  if (leaving) return;
  leaving = true;
  toast(t('auth.loginToContinue'), 'info');
  setTimeout(() => window.location.assign(`/login?next=${encodeURIComponent(next)}`), 1200);
}
window.addEventListener('pageshow', () => { leaving = false; });

/** Shows any problem in the right way. Use as: action().catch(showError) */
export function showError(error) {
  if (error.code === 'LOGIN_REQUIRED') sendToLogin();
  else if (error.code) toast(errorText(error), 'error');
  else {
    console.error(error);
    toast(t('errors.SERVER_ERROR'), 'error');
  }
}

/** Prevents double clicks while something is being sent. */
export async function busy(button, work) {
  if (button.getAttribute('aria-disabled') === 'true') return undefined;
  button.setAttribute('aria-disabled', 'true');
  button.classList.add('is-busy');
  try {
    return await work();
  } finally {
    button.removeAttribute('aria-disabled');
    button.classList.remove('is-busy');
  }
}

export function confirmDialog({ title, text, action }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    render(dialog, html`
      <form method="dialog">
        <h2 class="h3">${title}</h2>
        <p>${text}</p>
        <div class="button-row">
          <button class="button" value="yes">${action}</button>
          <button class="button button-quiet" value="no">${t('common.cancel')}</button>
        </div>
      </form>`);
    document.body.append(dialog);
    dialog.addEventListener('close', () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); });
    dialog.showModal();
  });
}

// ------------------------------------------------------------------- forms
export function clearErrors(form) {
  $$('[aria-invalid]', form).forEach((field) => { field.removeAttribute('aria-invalid'); });
  $$('.field-error', form).forEach((message) => { message.textContent = ''; delete message.dataset.i18n; });
  const summary = $('.form-error', form);
  if (summary) { summary.hidden = true; delete summary.dataset.i18n; }
}

/** Puts each message under its own field and moves the cursor to the first one. */
export function showFieldErrors(form, fields) {
  let first;
  for (const [name, code] of Object.entries(fields)) {
    const message = $(`[data-error-for="${name}"]`, form);
    if (!message) continue;
    message.dataset.i18n = has(`validation.${name}_${code}`) ? `validation.${name}_${code}` : `validation.${has(`validation.${code}`) ? code : 'INVALID'}`;
    const field = form.elements[name];
    const input = field instanceof RadioNodeList ? field[0] : field;
    input?.setAttribute('aria-invalid', 'true');
    first ??= input;
  }
  translate(form);
  first?.focus();
  return Boolean(first);
}

function showFormError(form, error) {
  const summary = $('.form-error', form);
  if (!summary) return toast(errorText(error), 'error');
  summary.dataset.i18n = has(`errors.${error.code}`) ? `errors.${error.code}` : 'errors.SERVER_ERROR';
  summary.hidden = false;
  translate(form);
  summary.scrollIntoView({ block: 'nearest' });
  return undefined;
}

/**
 * Connects a form: checks required fields, sends the values, and shows
 * whatever the backend answers. The backend always repeats every check.
 */
export function handleForm(form, send) {
  form.noValidate = true;
  form.addEventListener('input', (event) => {
    const message = $(`[data-error-for="${event.target.name}"]`, form);
    if (!event.target.hasAttribute('aria-invalid')) return;
    event.target.removeAttribute('aria-invalid');
    if (message) { message.textContent = ''; delete message.dataset.i18n; }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(form);
    const values = Object.fromEntries(new FormData(form));
    const missing = Object.fromEntries($$('[required]', form)
      .filter((field) => (field.type === 'radio' ? !values[field.name] : !field.value.trim()))
      .map((field) => [field.name, 'REQUIRED']));
    if (Object.keys(missing).length) return showFieldErrors(form, missing);
    return busy($('[type=submit]', form), () => send(values)).catch((error) => {
      if (error.code === 'LOGIN_REQUIRED' || !error.code) return showError(error);
      if (Object.keys(error.fields).length && showFieldErrors(form, error.fields)) return undefined;
      return showFormError(form, error);
    });
  });
}

// ------------------------------------------------------------ small pieces
export function stars(rating, { count } = {}) {
  if (!rating) return html`<span class="rating rating-none">${t('product.noReviews')}</span>`;
  const label = t('product.ratingLabel', { rating });
  return html`<span class="rating"><span class="stars" role="img" aria-label="${label}">${[1, 2, 3, 4, 5]
    .map((n) => star(rating >= n - 0.25 ? 'full' : rating >= n - 0.75 ? 'half' : 'none'))}</span>${count === undefined ? '' : html`<span class="rating-count">(${count})</span>`}</span>`;
}

export const price = (product) => (product.discount
  ? html`<span class="price"><span class="visually-hidden">${t('product.now')}</span><strong class="price-now price-sale">${money(product.finalPrice)}</strong>
      <span class="visually-hidden">${t('product.before')}</span><s class="price-old">${money(product.price)}</s></span>`
  : html`<span class="price"><strong class="price-now">${money(product.price)}</strong></span>`);

/** Smaller file for small screens. Uploaded pictures exist in one size only. */
export function picture(url, alt, { sizes = '(min-width: 1024px) 25vw, 50vw', eager = false, width = 800, height = 1000 } = {}) {
  const small = url.includes('/uploads/') ? null : url.replace(/\.webp$/, '-400.webp');
  return html`<img src="${url}" ${small ? html`srcset="${small} 400w, ${url} ${width}w" sizes="${sizes}"` : ''} alt="${alt}"
    width="${width}" height="${height}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`;
}

export const emptyState = ({ title, text, href, action, isPage = false }) => html`
  <div class="empty">
    ${isPage ? html`<h1>${title}</h1>` : html`<h2 class="h3">${title}</h2>`}
    <p>${text}</p>
    ${href ? html`<a class="button" href="${href}">${action}</a>` : ''}
  </div>`;

export const loading = () => html`<div class="loading" role="status"><span class="spinner"></span><span class="visually-hidden">${t('common.loading')}</span></div>`;

export function failure(element, error, retry) {
  render(element, html`<div class="empty"><h2 class="h3">${t('common.problemTitle')}</h2><p>${errorText(error)}</p>
    <button class="button" type="button">${t('common.tryAgain')}</button></div>`);
  $('button', element).addEventListener('click', retry);
}

export const breadcrumbs = (items) => html`
  <nav class="breadcrumbs" aria-label="${t('common.breadcrumbs')}"><ol>
    ${items.map(([label, href]) => html`<li>${href ? html`<a href="${href}">${label}</a>${icon('chevron', 'flip')}` : html`<span aria-current="page">${label}</span>`}</li>`)}
  </ol></nav>`;

export const pagination = (page, pages) => (pages < 2 ? '' : html`
  <nav class="pagination" aria-label="${t('common.pages')}">
    <button type="button" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="${t('common.previous')}">${icon('chevron', 'flip-ltr')}</button>
    ${Array.from({ length: pages }, (_, i) => i + 1).map((n) => html`<button type="button" data-page="${n}" ${n === page ? html`aria-current="page"` : ''} aria-label="${t('common.page', { number: n })}">${n}</button>`)}
    <button type="button" data-page="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="${t('common.next')}">${icon('chevron', 'flip')}</button>
  </nav>`);

