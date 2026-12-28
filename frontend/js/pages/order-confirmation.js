import { startPage } from '../core/layout.js';
import { html, render, icon, $ } from '../core/dom.js';
import { t, money, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { loading, failure, emptyState, showError } from '../core/ui.js';
import { orderBody } from '../core/orders.js';

const root = $('#content');
let order;

const draw = () => render(root, html`
  <header class="confirmation">${icon('check', 'confirmation-icon')}
    <h1>${t('order.thanks')}</h1>
    <p class="lead">${t('order.confirmation', { number: `\u2066${order.orderNumber}\u2069` })}</p>
    <p>${t('order.pay', { total: money(order.total) })}</p>
    <div class="button-row"><a class="button" href="/account#orders">${t('order.seeOrders')}</a><a class="button button-quiet" href="/products">${t('order.keepShopping')}</a></div>
  </header>
  <section class="order-card">${orderBody(order)}</section>`);

async function load() {
  render(root, loading());
  try {
    ({ order } = await api.get(`/orders/${encodeURIComponent(window.location.pathname.split('/').pop())}`));
    draw();
  } catch (error) {
    if (error.code === 'LOGIN_REQUIRED') showError(error);
    else if (error.status === 404 || error.status === 400) render(root, emptyState({ isPage: true, title: t('errors.ORDER_NOT_FOUND'), text: t('order.emptyText'), href: '/account#orders', action: t('order.seeOrders') }));
    else failure(root, error, load);
  }
}

startPage(() => { onLanguageChange(() => order && draw()); return load(); });
