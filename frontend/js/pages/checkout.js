import { startPage } from '../core/layout.js';
import { html, render, $ } from '../core/dom.js';
import { t, tr, money, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { session } from '../core/session.js';
import { picture, loading, failure, emptyState, showError, handleForm } from '../core/ui.js';
import { totalsMarkup } from '../core/summary.js';

const root = $('#content');
const form = $('#checkout-form');
let cart;

function draw() {
  $('#checkout').hidden = !cart.canCheckout;
  if (!cart.canCheckout) {
    // Nothing to order, or something needs attention first.
    render(root, cart.items.length ? emptyState({ title: t('cart.title'), text: t('errors.CART_STOCK_CHANGED'), href: '/cart', action: t('checkout.edit') })
      : emptyState({ title: t('cart.emptyTitle'), text: t('cart.emptyText'), href: '/products', action: t('cart.browse') }));
    return;
  }
  render(root, '');
  render($('#summary'), html`<h2 class="h3">${t('cart.summary')}</h2>
    <ul class="mini-lines">${cart.items.map((item) => html`<li>${picture(item.product.image, '', { sizes: '64px' })}
      <span>${tr(item.product.name)}<small>${t('checkout.quantity', { count: item.quantity })}</small></span><strong>${money(item.lineTotal)}</strong></li>`)}</ul>
    ${totalsMarkup(cart)}<a class="text-link" href="/cart">${t('checkout.edit')}</a>`);
}

const refresh = async () => { ({ cart } = await api.get('/cart')); draw(); };
async function load() {
  render(root, loading());
  try {
    await refresh();
    for (const name of ['fullName', 'email', 'phone', 'address', 'city']) form.elements[name].value ||= session.user?.[name] ?? '';
  } catch (error) { if (error.code === 'LOGIN_REQUIRED') showError(error); else failure(root, error, load); }
}

startPage(() => {
  handleForm(form, async (values) => {
    try {
      const { order } = await api.post('/orders', { ...values, expectedTotal: cart.total });
      window.location.replace(`/order-confirmation/${order.orderNumber}`);
    } catch (error) {
      if (['PRICE_CHANGED', 'CART_STOCK_CHANGED', 'CART_EMPTY'].includes(error.code)) await refresh();
      throw error;
    }
  });
  onLanguageChange(() => cart && draw());
  return load();
});
