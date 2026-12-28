// One order, as shown after checkout and in the account.
import { html } from './dom.js';
import { t, tr, money, date } from './i18n.js';
import { picture } from './ui.js';
import { totalsMarkup } from './summary.js';

export const statusTag = (status) => html`<span class="tag status-${status}">${t(`order.statuses.${status}`)}</span>`;
export const orderNumber = (order) => html`<bdi dir="ltr">${order.orderNumber}</bdi>`;

export const orderBody = (order) => html`
  <div class="order-body">
    <ul class="mini-lines">${order.items.map((item) => html`<li>${picture(item.image, '', { sizes: '64px' })}
      <span>${item.isActive ? html`<a href="/products/${item.productId}">${tr(item.name)}</a>` : tr(item.name)}
        <small>${t('checkout.quantity', { count: item.quantity })}${t('common.comma')}${t('cart.each', { price: money(item.finalUnitPrice) })}${item.discount ? html` <s>${money(item.unitPrice)}</s>` : ''}</small></span>
      <strong>${money(item.lineTotal)}</strong></li>`)}</ul>
    <div class="order-side">
      ${totalsMarkup(order)}
      <h3 class="h4">${t('order.deliverTo')}</h3>
      <address dir="auto">${order.customer.name}<br>${order.customer.address}<br>${order.customer.city}<br><bdi dir="ltr">${order.customer.phone}</bdi></address>
      ${order.notes ? html`<p class="order-notes" dir="auto">${order.notes}</p>` : ''}
      <p>${t('checkout.cod')}</p>
    </div>
  </div>`;
