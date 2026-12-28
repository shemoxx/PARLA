// Product cards and the cart and wishlist buttons, shared by every page.
import { html, icon, on, $$ } from './dom.js';
import { t, tr } from './i18n.js';
import { api } from './api.js';
import { session, updateSession, onSessionChange } from './session.js';
import { picture, price, stars, toast, showError, busy, sendToLogin } from './ui.js';

export const heartButton = (product, className = 'heart') => {
  const saved = session.wishlist.has(product.id);
  return html`<button type="button" class="${className}" data-wishlist="${product.id}" aria-pressed="${saved}"
    aria-label="${t(saved ? 'wishlist.remove' : 'wishlist.add')}" title="${t(saved ? 'wishlist.remove' : 'wishlist.add')}">${icon('heart')}</button>`;
};

export function productCard(product, { eager = false, actions, heading = 'h3' } = {}) {
  const url = `/products/${product.id}`;
  const soldOut = product.stock === 0;
  const name = html`<a href="${url}">${tr(product.name)}</a>`;
  return html`
    <article class="card">
      <div class="card-media">
        <a href="${url}" tabindex="-1" aria-hidden="true">${picture(product.image, '', { eager })}</a>
        ${product.discount ? html`<span class="badge">${t('product.off', { percent: product.discount })}</span>` : ''}
        ${soldOut ? html`<span class="badge badge-muted">${t('product.soldOut')}</span>` : ''}
        ${heartButton(product)}
      </div>
      <div class="card-body">
        <p class="card-brand">${tr(product.brand.name)}</p>
        ${heading === 'h2' ? html`<h2 class="card-name">${name}</h2>` : html`<h3 class="card-name">${name}</h3>`}
        ${stars(product.rating, { count: product.reviewCount })}
        ${price(product)}
      </div>
      <div class="card-actions">
        ${actions ?? html`<button type="button" class="button button-small" data-add-to-cart="${product.id}" ${soldOut ? 'disabled' : ''}>${t(soldOut ? 'product.soldOut' : 'product.addToCart')}</button>`}
        <a class="text-link" href="${url}">${t('product.viewDetails')}<span class="visually-hidden">: ${tr(product.name)}</span></a>
      </div>
    </article>`;
}

export const productGrid = (products, options) => html`<div class="product-grid">${products.map((product, i) => productCard(product, { eager: i < 4 && options?.eager, ...options }))}</div>`;

export async function addToCart(productId, quantity = 1) {
  if (!session.user) return sendToLogin();
  const { cart } = await api.post('/cart', { productId, quantity });
  updateSession({ cartCount: cart.count });
  return toast(t('cart.added'));
}

async function toggleWishlist(productId) {
  if (!session.user) return sendToLogin();
  const saved = session.wishlist.has(productId);
  updateSession(saved ? await api.delete(`/wishlist/${productId}`) : await api.post('/wishlist', { productId }));
  return toast(t(saved ? 'wishlist.removed' : 'wishlist.added'));
}

export function connectProductButtons() {
  on(document, 'click', '[data-add-to-cart]', (event, button) => {
    busy(button, () => addToCart(Number(button.dataset.addToCart))).catch(showError);
  });
  on(document, 'click', '[data-wishlist]', (event, button) => {
    busy(button, () => toggleWishlist(Number(button.dataset.wishlist))).catch(showError);
  });
  onSessionChange(() => $$('[data-wishlist]').forEach((button) => {
    const saved = session.wishlist.has(Number(button.dataset.wishlist));
    button.setAttribute('aria-pressed', saved);
    const text = t(saved ? 'wishlist.remove' : 'wishlist.add');
    button.setAttribute('aria-label', text);
    button.title = text;
  }));
}
