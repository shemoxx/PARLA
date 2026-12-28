import { startPage } from '../core/layout.js';
import { html, render, on, $ } from '../core/dom.js';
import { t, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { loading, failure, pagination, emptyState, showError } from '../core/ui.js';
import { reviewCard, ratingSummary, reviewForm, writeButton, connectReviews } from '../core/reviews.js';

const root = $('#content');
const SORTS = ['newest', 'highest', 'lowest'];
const view = { rating: '', sort: 'newest', page: 1 };
let data;
let products = [];
let form;

function draw() {
  render(root, html`
    <div class="review-layout">
      <div>${data.summary.count ? ratingSummary(data.summary) : ''}${writeButton()}</div>
      <div>
        <div id="review-form-holder"></div>
        <div class="toolbar">
          <p role="status">${t('reviews.count', { count: data.total })}</p>
          <label class="sort"><span>${t('reviews.filter')}</span><select id="rating"><option value="">${t('reviews.allRatings')}</option>
            ${[5, 4, 3, 2, 1].map((n) => html`<option value="${n}" ${view.rating === String(n) ? 'selected' : ''}>${t('reviews.starsOnly', { count: n })}</option>`)}</select></label>
          <label class="sort"><span>${t('reviews.sort')}</span><select id="sort">${SORTS.map((name) => html`<option value="${name}" ${view.sort === name ? 'selected' : ''}>${t(`reviews.sorts.${name}`)}</option>`)}</select></label>
        </div>
        ${data.reviews.length ? html`<div class="review-list">${data.reviews.map((review) => reviewCard(review))}</div>${pagination(data.page, data.pages)}`
    : emptyState({ title: t('reviews.emptyTitle'), text: t(view.rating ? 'reviews.emptyFilter' : 'reviews.emptyText') })}
      </div>
    </div>`);
  form?.restore();
}

const refresh = async (changes = {}) => {
  Object.assign(view, { page: 1 }, changes);
  data = await api.get(`/reviews?limit=8&sort=${view.sort}&page=${view.page}${view.rating ? `&rating=${view.rating}` : ''}`);
  draw();
};

async function load() {
  render(root, loading());
  try {
    [products] = await Promise.all([api.get('/products?limit=48').then((result) => result.products), refresh()]);
  } catch (error) { failure(root, error, load); }
}

startPage(() => {
  form = connectReviews(root, { form: () => reviewForm({ products }), reload: () => refresh({ rating: '', sort: 'newest' }) });
  on(root, 'change', '#rating', (event, select) => refresh({ rating: select.value }).then(() => $('#rating').focus()).catch(showError));
  on(root, 'change', '#sort', (event, select) => refresh({ sort: select.value }).then(() => $('#sort').focus()).catch(showError));
  on(root, 'click', '[data-page]', (event, button) => refresh({ page: Number(button.dataset.page) }).then(() => window.scrollTo({ top: 0 })).catch(showError));
  onLanguageChange(() => data && draw());
  return load();
});
