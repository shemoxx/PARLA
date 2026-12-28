import { startPage } from '../core/layout.js';
import { html, render, on, $ } from '../core/dom.js';
import { t, tr, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { picture, loading, failure, showError } from '../core/ui.js';
import { productGrid } from '../core/products.js';

const root = $('#content');
const LIMIT = 8;
let categories;
const chosen = {};  // category slug -> subcategory slug
const shown = {};   // category slug -> { products, total }

const fetchProducts = async (slug) => {
  const query = new URLSearchParams({ category: slug, limit: LIMIT, ...(chosen[slug] ? { subcategory: chosen[slug] } : {}) });
  shown[slug] = await api.get(`/products?${query}`);
};

const chip = (category, sub) => html`<button type="button" class="chip" data-category="${category.slug}" data-sub="${sub?.slug ?? ''}"
  aria-pressed="${(chosen[category.slug] ?? '') === (sub?.slug ?? '')}">${sub ? tr(sub.name) : t('common.all')}</button>`;

const listMarkup = (category) => {
  const query = `category=${category.slug}${chosen[category.slug] ? `&subcategory=${chosen[category.slug]}` : ''}`;
  const { products, total } = shown[category.slug];
  return html`${productGrid(products)}${total > products.length ? html`<p class="more"><a class="button button-quiet" href="/products?${query}">${t('categories.seeAll', { name: tr(category.name) })}</a></p>` : ''}`;
};

const draw = () => render(root, html`${categories.map((category) => html`
  <section class="category" id="${category.slug}">
    <header class="category-head">
      ${picture(category.image, '', { sizes: '(min-width: 768px) 40vw, 100vw', eager: true, width: 1200, height: 1200 })}
      <div><h2>${tr(category.name)}</h2><p>${tr(category.description)}</p>
        <div class="chips" role="group" aria-label="${t('categories.types')}">${[null, ...category.subcategories].map((sub) => chip(category, sub))}</div></div>
    </header>
    <div data-list="${category.slug}">${listMarkup(category)}</div>
  </section>`)}`);

async function choose(slug, sub) {
  chosen[slug] = sub || undefined;
  window.history.replaceState(null, '', `/categories?category=${slug}${sub ? `&subcategory=${sub}` : ''}`);
  await fetchProducts(slug);
  if (chosen[slug] !== (sub || undefined)) return; // another choice was made meanwhile
  const category = categories.find((item) => item.slug === slug);
  const list = $(`[data-list="${slug}"]`);
  render(list, listMarkup(category));
  root.querySelectorAll(`[data-category="${slug}"]`).forEach((button) => button.setAttribute('aria-pressed', button.dataset.sub === (sub ?? '')));
}

async function load() {
  render(root, loading());
  try {
    ({ categories } = await api.get('/categories'));
    const query = new URLSearchParams(window.location.search);
    const wanted = categories.find((category) => category.slug === query.get('category'));
    const sub = wanted?.subcategories.find((item) => item.slug === query.get('subcategory'));
    if (sub) chosen[wanted.slug] = sub.slug;
    await Promise.all(categories.map((category) => fetchProducts(category.slug)));
    draw();
    if (wanted) document.getElementById(wanted.slug).scrollIntoView();
  } catch (error) { failure(root, error, load); }
}

startPage(() => {
  on(root, 'click', '[data-category]', (event, button) => choose(button.dataset.category, button.dataset.sub).catch(showError));
  onLanguageChange(() => categories && draw());
  return load();
});
