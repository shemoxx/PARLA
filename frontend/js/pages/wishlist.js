import { startPage } from '../core/layout.js';
import { html, render, on, $ } from '../core/dom.js';
import { t, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { session, updateSession, onSessionChange } from '../core/session.js';
import { loading, failure, emptyState, toast, showError, busy } from '../core/ui.js';
import { productCard } from '../core/products.js';

const root = $('#content');
let products;

const card = (product) => productCard(product, {
  heading: 'h2',
  actions: html`<button type="button" class="button button-small" data-move="${product.id}" ${product.stock ? '' : 'disabled'}>${t(product.stock ? 'wishlist.move' : 'product.soldOut')}</button>`,
});
const draw = () => render(root, products.length ? html`<div class="product-grid product-grid-wide">${products.map(card)}</div>`
  : emptyState({ title: t('wishlist.emptyTitle'), text: t('wishlist.emptyText'), href: '/products', action: t('cart.browse') }));

async function load() {
  render(root, loading());
  try {
    ({ products } = await api.get('/wishlist'));
    draw();
  } catch (error) { if (error.code === 'LOGIN_REQUIRED') showError(error); else failure(root, error, load); }
}

startPage(() => {
  on(root, 'click', '[data-move]', (event, button) => busy(button, async () => {
    const { wishlist, cart } = await api.post(`/wishlist/${button.dataset.move}/move-to-cart`);
    updateSession({ wishlist, cartCount: cart.count });
    toast(t('wishlist.moved'));
  }).catch(showError));
  // The heart on a card removes the product; the list follows by itself.
  onSessionChange(() => {
    if (!products) return;
    const left = products.filter((product) => session.wishlist.has(product.id));
    if (left.length !== products.length) { products = left; draw(); $('#main').focus({ preventScroll: true }); }
  });
  onLanguageChange(() => products && draw());
  return load();
});
