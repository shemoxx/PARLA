// The totals box of the cart, the checkout and an order.
import { html } from './dom.js';
import { t, money } from './i18n.js';

export const totalsMarkup = ({ subtotal, discount, total }) => html`<dl class="totals">
  <div><dt>${t('cart.subtotal')}</dt><dd>${money(subtotal)}</dd></div>
  ${discount ? html`<div class="totals-discount"><dt>${t('cart.discount')}</dt><dd>${money(-discount)}</dd></div>` : ''}
  <div><dt>${t('cart.delivery')}</dt><dd>${t('cart.free')}</dd></div>
  <div class="totals-final"><dt>${t('cart.total')}</dt><dd>${money(total)}</dd></div>
</dl>`;
