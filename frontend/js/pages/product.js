import { startPage } from '../core/layout.js';
import { html, render, icon, on, $ } from '../core/dom.js';
import { t, tr, money, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { session } from '../core/session.js';
import { picture, price, stars, breadcrumbs, loading, failure, emptyState, showError, busy, pagination } from '../core/ui.js';
import { productGrid, addToCart, heartButton } from '../core/products.js';
import { reviewCard, ratingSummary, reviewForm, writeButton, connectReviews } from '../core/reviews.js';

const root = $('#content');
const id = Number(window.location.pathname.split('/').pop());
let product;
let related;
let reviews;
let quantity = 1;
let form;

const availability = () => {
  if (product.stock === 0) return html`<p class="stock stock-out">${t('product.outOfStock')}</p>`;
  if (product.stock <= 5) return html`<p class="stock stock-low">${t('product.lowStock', { count: product.stock })}</p>`;
  return html`<p class="stock">${icon('check')}${t('product.inStock')}</p>`;
};
const limit = () => Math.min(product.stock, 99);

const reviewSection = () => html`
  <header class="section-head"><h2>${t('product.reviewsTitle')}</h2>${writeButton()}</header>
  <div id="review-form-holder"></div>
  ${reviews.summary.count ? html`<div class="review-layout">${ratingSummary(reviews.summary)}
    <div><div class="review-list">${reviews.reviews.map((review) => reviewCard(review, { showProduct: false }))}</div>${pagination(reviews.page, reviews.pages)}</div></div>`
    : html`<p>${t('product.noReviews')}. ${t('reviews.emptyText')}</p>`}`;

function draw() {
  document.title = `${tr(product.name)} | PARLA`;
  render(root, html`
    ${breadcrumbs([[t('nav.home'), '/'], [tr(product.category.name), `/products?category=${product.category.slug}`], [tr(product.subcategory.name), `/products?category=${product.category.slug}&subcategory=${product.subcategory.slug}`], [tr(product.name)]])}
    <article class="product">
      <div class="product-image">${picture(product.image, tr(product.name), { sizes: '(min-width: 768px) 50vw, 100vw', eager: true })}
        ${product.discount ? html`<span class="badge">${t('product.off', { percent: product.discount })}</span>` : ''}</div>
      <div class="product-info">
        <p class="card-brand"><a href="/products?brand=${product.brand.slug}">${tr(product.brand.name)}</a></p>
        <h1>${tr(product.name)}</h1>
        <p class="product-rating"><a href="#reviews">${stars(product.rating, { count: product.reviewCount })}</a></p>
        <div class="product-price">${price(product)}${product.discount ? html`<span class="tag tag-sale">${t('product.save', { amount: money(product.price - product.finalPrice) })}</span>` : ''}</div>
        ${availability()}
        <div class="buy">
          ${product.stock ? html`<div class="stepper" role="group" aria-label="${t('product.quantity')}">
            <button type="button" data-step="-1" aria-label="${t('product.less')}">${icon('minus')}</button>
            <input id="quantity" type="text" inputmode="numeric" maxlength="2" value="${quantity}" aria-label="${t('product.quantity')}">
            <button type="button" data-step="1" aria-label="${t('product.more')}">${icon('plus')}</button></div>` : ''}
          <button type="button" class="button" id="add" ${product.stock ? '' : 'disabled'}>${t(product.stock ? 'product.addToCart' : 'product.soldOut')}</button>
          ${heartButton(product, 'heart heart-large')}
        </div>
        <p class="delivery">${t('product.delivery')}</p>
        <h2 class="h3">${t('product.description')}</h2>
        <p class="product-description">${tr(product.description)}</p>
        <dl class="facts">
          <div><dt>${t('product.category')}</dt><dd>${tr(product.subcategory.name)}</dd></div>
          ${product.size ? html`<div><dt>${t('product.size')}</dt><dd><bdi dir="ltr">${product.size}</bdi></dd></div>` : ''}
          <div><dt>${t('product.code')}</dt><dd>${product.id}</dd></div>
        </dl>
      </div>
    </article>
    <section class="product-reviews" id="reviews">${reviewSection()}</section>
    ${related.length ? html`<section class="product-related"><h2>${t('product.related')}</h2>${productGrid(related)}</section>` : ''}`);
  showQuantity();
  form?.restore();
}

function showQuantity() {
  if (!product.stock) return;
  $('#quantity').value = quantity;
  $('[data-step="-1"]').disabled = quantity <= 1;
  $('[data-step="1"]').disabled = quantity >= limit();
}
const setQuantity = (value) => { quantity = Math.min(Math.max(Math.trunc(value) || 1, 1), limit()); showQuantity(); };

const fetchReviews = async (page = 1) => { reviews = await api.get(`/reviews?productId=${id}&limit=6&page=${page}`); };

async function reloadReviews() {
  const [details] = await Promise.all([api.get(`/products/${id}`), fetchReviews()]);
  product = details.product;
  draw();
  $('#reviews').scrollIntoView();
}

const missing = () => render(root, emptyState({ isPage: true, title: t('product.notFoundTitle'), text: t('product.notFoundText'), href: '/products', action: t('catalogue.showAll') }));

async function load() {
  render(root, loading());
  try {
    const [details] = await Promise.all([api.get(`/products/${id}`), fetchReviews()]);
    ({ product, related } = details);
    draw();
    if (window.location.hash === '#reviews') $('#reviews').scrollIntoView();
  } catch (error) {
    if (error.status === 404 || error.status === 400) missing();
    else failure(root, error, load);
  }
}

startPage(() => {
  on(root, 'click', '[data-step]', (event, button) => setQuantity(quantity + Number(button.dataset.step)));
  on(root, 'change', '#quantity', (event, input) => setQuantity(Number(input.value)));
  on(root, 'click', '#add', (event, button) => busy(button, async () => {
    await addToCart(product.id, quantity);
    if (session.user) setQuantity(1);
  }).catch(showError));
  on(root, 'click', '[data-page]', (event, button) => fetchReviews(Number(button.dataset.page)).then(() => { draw(); $('#reviews').scrollIntoView(); }).catch(showError));
  form = connectReviews(root, { form: () => reviewForm({ productId: id }), reload: reloadReviews });
  onLanguageChange(() => (product ? draw() : missing()));
  return load();
});
