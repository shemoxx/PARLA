import { startPage } from '../core/layout.js';
import { html, render, $ } from '../core/dom.js';
import { t, tr, getLang, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { picture, loading, failure, toast, handleForm } from '../core/ui.js';
import { productGrid } from '../core/products.js';
import { reviewCard } from '../core/reviews.js';

const root = $('#home-content');
let data;

const row = (key, products, href, action, className = '') => (products.length ? html`
  <section class="section ${className}"><div class="container">
    <header class="section-head"><div><h2>${t(`home.${key}Title`)}</h2><p>${t(`home.${key}Text`)}</p></div><a class="text-link" href="${href}">${t(`home.${action}`)}</a></header>
    ${productGrid(products)}
  </div></section>` : '');

const draw = () => render(root, html`
  <section class="section"><div class="container intro">
    <div class="intro-text"><h2>${t('home.introTitle')}</h2><p>${t('home.introText')}</p></div>
    <ul class="brand-list">${data.brands.map((brand) => html`<li>
      <h3>${tr(brand.name)}</h3><p>${tr(brand.description)}</p>
      <a class="text-link" href="/products?brand=${brand.slug}">${t('home.seeBrand')}<span class="visually-hidden">: ${tr(brand.name)}</span></a></li>`)}</ul>
  </div></section>
  <section class="section section-flush"><div class="container">
    <h2>${t('home.categoriesTitle')}</h2>
    <div class="category-tiles">${data.categories.map((category) => html`
      <article class="category-tile">
        <a href="/categories?category=${category.slug}" tabindex="-1" aria-hidden="true">${picture(category.image, '', { sizes: '(min-width: 768px) 50vw, 100vw', width: 1200, height: 1200 })}</a>
        <h3><a href="/categories?category=${category.slug}">${tr(category.name)}</a></h3>
        <ul>${category.subcategories.map((sub) => html`<li><a href="/categories?category=${category.slug}&subcategory=${sub.slug}">${tr(sub.name)}</a></li>`)}</ul>
      </article>`)}</div>
  </div></section>
  ${row('best', data.bestSellers, '/products?sort=popular', 'allProducts')}
  ${row('offers', data.offers, '/offers', 'allOffers', 'section-tint')}
  ${row('featured', data.featured, '/products', 'allProducts')}
  <section class="tips-banner">
    <img src="/assets/images/site/textures.webp" alt="" width="1500" height="1100" loading="lazy">
    <div class="tips-banner-text"><h2>${t('home.tipsTitle')}</h2><p>${t('home.tipsText')}</p><a class="button" href="/beauty-tips">${t('home.tipsAction')}</a></div>
  </section>
  ${data.reviews.length ? html`<section class="section"><div class="container">
    <header class="section-head"><h2>${t('home.reviewsTitle')}</h2><a class="text-link" href="/reviews">${t('home.allReviews')}</a></header>
    <div class="review-grid">${data.reviews.map((review) => reviewCard(review))}</div>
  </div></section>` : ''}`);

async function load() {
  render(root, loading());
  try {
    data = await api.get('/home');
    draw();
  } catch (error) { failure(root, error, load); }
}

startPage(() => {
  onLanguageChange(() => data && draw());
  handleForm($('#newsletter'), async ({ email }) => {
    await api.post('/newsletter', { email, language: getLang() });
    $('#newsletter').reset();
    toast(t('home.newsDone'));
  });
  return load();
});
