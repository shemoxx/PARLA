// Review list and review form, shared by the reviews, product and account pages.
import { html, render, star, on, $ } from './dom.js';
import { t, tr, date } from './i18n.js';
import { api } from './api.js';
import { session } from './session.js';
import { stars, picture, toast, showError, handleForm, confirmDialog, busy, sendToLogin } from './ui.js';

export const reviewCard = (review, { showProduct = true } = {}) => html`
  <article class="review">
    ${showProduct ? html`<a class="review-product" href="/products/${review.product.id}">${picture(review.product.image, '', { sizes: '56px' })}<span>${tr(review.product.name)}</span></a>` : ''}
    ${stars(review.rating)}
    <p class="review-text" dir="auto">${tr(review.comment)}</p>
    <p class="review-by"><span dir="auto">${tr(review.author)}</span><time datetime="${review.createdAt}">${date(review.createdAt)}</time>
      ${review.isSample ? html`<span class="tag" title="${t('reviews.sampleHelp')}">${t('reviews.sample')}</span>` : ''}
      ${review.isMine ? html`<button type="button" class="text-link" data-delete-review="${review.id}">${t('reviews.delete')}</button>` : ''}
    </p>
  </article>`;

export const ratingSummary = (summary) => html`
  <div class="rating-summary">
    <p class="rating-average"><strong>${summary.average?.toFixed(1)}</strong> ${stars(summary.average)}<span>${t('reviews.count', { count: summary.count })}</span></p>
    <ul>${[5, 4, 3, 2, 1].map((n) => html`<li><span>${t('reviews.starsOnly', { count: n })}</span>
      <progress max="${summary.count}" value="${summary.counts[n]}" aria-label="${t('reviews.starsOnly', { count: n })}"></progress><span>${summary.counts[n]}</span></li>`)}</ul>
  </div>`;

/** `products` is only needed when the customer must choose which product to review. */
export const reviewForm = ({ productId, products = [] } = {}) => html`
  <form class="review-form" id="review-form">
    <h2 class="h3">${t('reviews.write')}</h2>
    <p class="form-error" role="alert" hidden></p>
    ${productId ? html`<input type="hidden" name="productId" value="${productId}">` : html`
    <div class="field">
      <label for="review-product">${t('reviews.product')}</label>
      <select id="review-product" name="productId" required aria-describedby="review-product-error">
        <option value="">${t('reviews.chooseProduct')}</option>
        ${products.map((product) => html`<option value="${product.id}">${tr(product.name)}</option>`)}
      </select>
      <p class="field-error" id="review-product-error" data-error-for="productId"></p>
    </div>`}
    <fieldset class="field star-input">
      <legend>${t('reviews.rating')}</legend>
      <div>${[1, 2, 3, 4, 5].map((n) => html`<label><input class="visually-hidden" type="radio" name="rating" value="${n}" required><span class="visually-hidden">${t('reviews.starsOnly', { count: n })}</span>${star('full')}</label>`)}</div>
      <p class="field-error" data-error-for="rating"></p>
    </fieldset>
    <div class="field">
      <label for="review-comment">${t('reviews.comment')}</label>
      <textarea id="review-comment" name="comment" rows="4" maxlength="1000" required aria-describedby="review-help review-comment-error"></textarea>
      <p class="field-help" id="review-help">${t('reviews.commentHelp')}</p>
      <p class="field-error" id="review-comment-error" data-error-for="comment"></p>
    </div>
    <p class="field-help">${t('reviews.note')}</p>
    <button type="submit" class="button">${t('reviews.send')}</button>
  </form>`;

export const writeButton = () => html`<button type="button" class="button button-quiet" data-write-review aria-expanded="false">${t('reviews.write')}</button>`;

/**
 * Connects the "Write a review" button, the form and the delete buttons once.
 * What the customer has typed survives a language change.
 */
export function connectReviews(root, { form, reload }) {
  let draft = null;
  const holder = () => $('#review-form-holder', root);

  function show() {
    const element = holder();
    if (!element) return;
    render(element, form());
    const box = $('#review-form', element);
    for (const [name, value] of Object.entries(draft ?? {})) box.elements[name].value = value;
    paintStars(box);
    box.addEventListener('input', () => { draft = Object.fromEntries(new FormData(box)); paintStars(box); });
    handleForm(box, async ({ productId, rating, comment }) => {
      const { updated } = await api.post('/reviews', { productId: Number(productId), rating: Number(rating), comment });
      draft = null;
      render(element, '');
      toast(t(updated ? 'reviews.updated' : 'reviews.published'));
      await reload();
    });
  }

  on(root, 'click', '[data-write-review]', (event, button) => {
    if (!session.user) { sendToLogin(); return; }
    draft ??= {};
    button.setAttribute('aria-expanded', 'true');
    show();
    $('#review-form', holder()).scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('select, input[type=radio]', holder()).focus({ preventScroll: true });
  });
  on(root, 'click', '[data-delete-review]', async (event, button) => {
    try {
      if (!await confirmDialog({ title: t('reviews.deleteTitle'), text: t('reviews.deleteText'), action: t('reviews.delete') })) return;
      await busy(button, () => api.delete(`/reviews/${button.dataset.deleteReview}`));
      toast(t('reviews.deleted'));
      await reload();
    } catch (error) { showError(error); }
  });
  return { restore: () => { if (draft && holder()) show(); } };
}

const paintStars = (form) => {
  const chosen = Number(form.elements.rating.value);
  form.querySelectorAll('.star-input label').forEach((label, i) => label.classList.toggle('is-on', i < chosen));
};
