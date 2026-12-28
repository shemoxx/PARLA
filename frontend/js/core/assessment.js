// The skin assessment result, shown on Beauty Tips and in the account.
import { html } from './dom.js';
import { t, tr } from './i18n.js';
import { productGrid } from './products.js';

const steps = (title, items) => html`<div><h4>${title}</h4><ol>${items.map((item) => html`<li>${tr(item)}</li>`)}</ol></div>`;

export const resultMarkup = (result, { footer = '' } = {}) => html`
  <div class="result">
    <h2 class="result-title" tabindex="-1">${t('tips.resultTitle', { type: tr(result.skinType.name).toLowerCase() })}</h2>
    <p class="lead">${tr(result.skinType.summary)}</p>
    ${result.alsoSensitive ? html`<p class="notice">${t('tips.alsoSensitive')}</p>` : ''}
    ${footer}
    <div class="result-advice">
      <section><h3>${t('tips.adviceTitle')}</h3><ul>${result.recommendations.map((item) => html`<li>${tr(item)}</li>`)}</ul></section>
      <section><h3>${t('tips.routineTitle')}</h3><div class="routine">${steps(t('tips.morning'), result.routine.morning)}${steps(t('tips.evening'), result.routine.evening)}</div></section>
    </div>
    ${result.products.length ? html`<section><h3>${t('tips.productsTitle')}</h3><p>${t('tips.productsText')}</p>${productGrid(result.products, { heading: 'h3' })}</section>` : ''}
    <p class="fine-print">${t('tips.notice')}</p>
  </div>`;
