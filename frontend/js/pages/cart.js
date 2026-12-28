import { startPage } from '../core/layout.js';
import { html, render, icon, on, $, $$ } from '../core/dom.js';
import { t, tr, money, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { updateSession } from '../core/session.js';
import { picture, price, loading, failure, emptyState, toast, showError } from '../core/ui.js';
import { totalsMarkup } from '../core/summary.js';

const root = $('#content');
let cart;
let sending = false;

const problem = (item) => {
  if (item.available) return '';
  const gone = item.product.status !== 'active' || item.product.stock === 0;
  return html`<p class="line-problem">${icon('alert')}${gone ? t('cart.unavailable') : t('cart.onlyLeft', { count: item.product.stock })}</p>`;
};

const line = (item) => {
  const { product } = item;
  const name = tr(product.name);
  return html`<li class="line" data-item="${item.id}">
    <a class="line-image" href="/products/${product.id}" tabindex="-1" aria-hidden="true">${picture(product.image, '', { sizes: '120px' })}</a>
    <div class="line-info"><p class="card-brand">${tr(product.brand.name)}</p><h2><a href="/products/${product.id}">${name}</a></h2>${price(product)}${problem(item)}</div>
    <div class="stepper" role="group" aria-label="${t('cart.quantityOf', { name })}">
      <button type="button" data-quantity="${item.quantity - 1}" aria-label="${t('cart.less', { name })}" ${item.quantity <= 1 ? 'disabled' : ''}>${icon('minus')}</button>
      <output>${item.quantity}</output>
      <button type="button" data-quantity="${item.quantity + 1}" aria-label="${t('cart.more', { name })}" ${item.quantity >= Math.min(product.stock, 99) ? 'disabled' : ''}>${icon('plus')}</button>
    </div>
    <p class="line-total">${money(item.lineTotal)}</p>
    <button type="button" class="icon-button line-remove" data-remove aria-label="${t('cart.remove', { name })}" title="${t('cart.remove', { name })}">${icon('trash')}</button>
  </li>`;
};

const draw = () => render(root, cart.items.length ? html`
  <div class="with-summary">
    <ul class="lines">${cart.items.map(line)}</ul>
    <aside class="summary"><h2 class="h3">${t('cart.summary')}</h2>${totalsMarkup(cart)}
      ${cart.canCheckout ? html`<a class="button button-wide" href="/checkout">${t('cart.checkout')}</a>` : html`<button type="button" class="button button-wide" disabled>${t('cart.checkout')}</button>`}
      <a class="text-link" href="/products">${t('cart.keep')}</a></aside>
  </div>` : emptyState({ title: t('cart.emptyTitle'), text: t('cart.emptyText'), href: '/products', action: t('cart.browse') }));

/** Sends one change at a time and redraws from the backend's answer. */
async function change(work, message) {
  if (sending) return;
  sending = true;
  const focused = document.activeElement?.getAttribute('aria-label');
  root.classList.add('is-updating');
  try {
    ({ cart } = await work());
    updateSession({ cartCount: cart.count });
    draw();
    if (message) toast(message);
    ($$('button', root).find((button) => button.getAttribute('aria-label') === focused && !button.disabled) ?? $('#main')).focus({ preventScroll: true });
  } catch (error) {
    showError(error);
    if (error.status === 404 || error.status === 409) await refresh();
  } finally {
    sending = false;
    root.classList.remove('is-updating');
  }
}

const refresh = async () => { ({ cart } = await api.get('/cart')); updateSession({ cartCount: cart.count }); draw(); };
async function load() {
  render(root, loading());
  try { await refresh(); } catch (error) { if (error.code === 'LOGIN_REQUIRED') showError(error); else failure(root, error, load); }
}

startPage(() => {
  const itemOf = (button) => button.closest('[data-item]').dataset.item;
  on(root, 'click', '[data-quantity]', (event, button) => change(() => api.patch(`/cart/${itemOf(button)}`, { quantity: Number(button.dataset.quantity) })));
  on(root, 'click', '[data-remove]', (event, button) => change(() => api.delete(`/cart/${itemOf(button)}`), t('cart.removed')));
  onLanguageChange(() => cart && draw());
  return load();
});
