import { startPage } from '../core/layout.js';
import { html, render, icon, on, $, $$ } from '../core/dom.js';
import { t, tr, money, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { loading, failure, pagination, emptyState, showError } from '../core/ui.js';
import { productGrid } from '../core/products.js';

const root = $('#content');
const SORTS = ['featured', 'newest', 'popular', 'price_asc', 'price_desc'];
const FILTERS = ['category', 'subcategory', 'brand', 'minPrice', 'maxPrice', 'offers', 'q'];
let state;       // what the address bar says
let data;        // the matching products and filter counts
let names;       // slug -> { en, ar }, for the labels of chosen filters
let parents;     // subcategory slug -> category slug
let request = 0;

/** The address bar is the single source of truth, so links, Back and Reload all work. */
function readAddress() {
  const query = new URLSearchParams(window.location.search);
  const price = (name) => (/^\d{1,5}(\.\d{1,2})?$/.test(query.get(name) ?? '') ? query.get(name) : '');
  const slug = (name) => (names[query.get(name)] ? query.get(name) : '');
  state = {
    category: slug('category'), subcategory: slug('subcategory'), brand: slug('brand'), minPrice: price('minPrice'), maxPrice: price('maxPrice'),
    offers: query.get('offers') === '1' ? '1' : '', q: (query.get('q') ?? '').trim().slice(0, 80),
    sort: SORTS.includes(query.get('sort')) ? query.get('sort') : 'featured', page: Math.min(Math.max(parseInt(query.get('page'), 10) || 1, 1), 1000),
  };
}

const toQuery = () => new URLSearchParams(Object.entries(state).filter(([name, value]) => value && !(name === 'sort' && value === 'featured') && !(name === 'page' && value === 1)));

const radio = (name, items) => {
  const visible = items.filter((item) => item.count || state[name] === item.slug);
  if (state[name] && !visible.some((item) => item.slug === state[name])) visible.push({ slug: state[name], name: names[state[name]], count: 0 });
  return html`${[{ slug: '', name: null }, ...visible].map((item) => html`<label class="option">
    <input type="radio" name="${name}" value="${item.slug}" ${state[name] === item.slug ? 'checked' : ''}>
    <span>${item.name ? tr(item.name) : t('common.all')}</span>${item.name ? html`<small>${item.count}</small>` : ''}</label>`)}`;
};

const filterPanel = () => {
  const { facets } = data;
  const range = facets.price;
  return html`
    <form class="filters" id="filters">
      <fieldset><legend>${t('catalogue.category')}</legend>${radio('category', facets.categories)}</fieldset>
      <fieldset><legend>${t('catalogue.type')}</legend>${radio('subcategory', facets.subcategories)}</fieldset>
      <fieldset><legend>${t('catalogue.brand')}</legend>${radio('brand', facets.brands)}</fieldset>
      <fieldset class="price-filter"><legend>${t('catalogue.price')}</legend>
        <label>${t('catalogue.min')}<input type="number" name="minPrice" min="0" max="99999" step="1" inputmode="decimal" dir="ltr" value="${state.minPrice}" placeholder="${Math.floor(range.min ?? 0)}"></label>
        <label>${t('catalogue.max')}<input type="number" name="maxPrice" min="0" max="99999" step="1" inputmode="decimal" dir="ltr" value="${state.maxPrice}" placeholder="${Math.ceil(range.max ?? 0)}"></label>
        <button type="submit" class="button button-small button-quiet">${t('catalogue.apply')}</button>
      </fieldset>
      ${facets.offers || state.offers ? html`<label class="option"><input type="checkbox" name="offers" value="1" ${state.offers ? 'checked' : ''}><span>${t('catalogue.onlyOffers')}</span><small>${facets.offers}</small></label>` : ''}
    </form>`;
};

const activeFilters = () => {
  const labels = {
    category: tr(names[state.category]), subcategory: tr(names[state.subcategory]), brand: tr(names[state.brand]),
    minPrice: state.minPrice && `${t('catalogue.min')} ${money(state.minPrice)}`, maxPrice: state.maxPrice && `${t('catalogue.max')} ${money(state.maxPrice)}`, offers: t('catalogue.onlyOffers'),
  };
  const active = Object.keys(labels).filter((name) => state[name]);
  return active.length ? html`<div class="chips">${active.map((name) => html`<button type="button" class="chip chip-remove" data-remove="${name}" aria-label="${t('catalogue.removeFilter', { name: labels[name] })}">${labels[name]}${icon('close')}</button>`)}
    <button type="button" class="text-link" data-clear>${t('catalogue.clear')}</button></div>` : '';
};

const heading = () => {
  if (state.q) return t('catalogue.resultsFor', { query: state.q });
  const chosen = names[state.subcategory] ?? names[state.category] ?? names[state.brand];
  return chosen ? tr(chosen) : t('catalogue.title');
};

function draw() {
  const drawerOpen = $('#filter-drawer')?.open;
  render(root, html`
    <header class="page-head"><h1>${heading()}</h1></header>
    <div class="catalogue">
      <aside class="catalogue-side" aria-label="${t('catalogue.filters')}"></aside>
      <div>
        <div class="toolbar">
          <p role="status">${t('catalogue.count', { count: data.total })}</p>
          <button type="button" class="button button-small button-quiet filter-button" data-open="filter-drawer">${icon('filter')}${t('catalogue.filters')}</button>
          <label class="sort"><span>${t('catalogue.sort')}</span><select id="sort">${SORTS.map((name) => html`<option value="${name}" ${state.sort === name ? 'selected' : ''}>${t(`catalogue.sorts.${name}`)}</option>`)}</select></label>
        </div>
        ${activeFilters()}
        ${data.products.length ? html`${productGrid(data.products, { heading: 'h2', eager: true })}${pagination(state.page, data.pages)}`
    : emptyState({ title: t('catalogue.emptyTitle'), text: state.q ? t('catalogue.emptySearch', { query: state.q }) : t('catalogue.emptyText'), href: '/products', action: t('catalogue.showAll') })}
      </div>
    </div>
    <dialog class="drawer" id="filter-drawer" aria-label="${t('catalogue.filters')}">
      <div class="drawer-head"><h2 class="h3">${t('catalogue.filters')}</h2><button type="button" class="icon-button" data-close aria-label="${t('common.close')}">${icon('close')}</button></div>
      <div class="drawer-filters"></div>
      <button type="button" class="button button-wide" data-close>${t('catalogue.show', { count: data.total })}</button>
    </dialog>`);
  placeFilters();
  if (drawerOpen && !wide.matches) $('#filter-drawer').showModal();
}

// One filter form, shown at the side on large screens and in a drawer on small ones.
const wide = window.matchMedia('(min-width: 1024px)');
function placeFilters() {
  if (!data) return;
  render($('.catalogue-side'), wide.matches ? filterPanel() : '');
  render($('.drawer-filters'), wide.matches ? '' : filterPanel());
}

async function load() {
  request += 1;
  const mine = request;
  root.classList.add('is-updating');
  try {
    const result = await api.get(`/products?${toQuery()}`);
    if (mine !== request) return;
    data = result;
    if (state.page > data.pages) { await change({ page: data.pages }, true); return; }
    // Remember where the keyboard was, because the page is drawn again.
    const focused = document.activeElement?.closest?.('.filters, .toolbar') && document.activeElement;
    const position = $('dialog[open]')?.scrollTop;
    draw();
    if (focused?.name) $(focused.type === 'radio' ? `[name="${focused.name}"][value="${focused.value}"]` : `[name="${focused.name}"]`)?.focus({ preventScroll: true });
    else if (focused?.id === 'sort') $('#sort').focus({ preventScroll: true });
    if (position) $('dialog[open]').scrollTop = position;
  } finally { if (mine === request) root.classList.remove('is-updating'); }
}

function change(values, replace = false) {
  Object.assign(state, { page: 1 }, values);
  if (values.subcategory && !state.category) state.category = parents[values.subcategory];
  if (values.category !== undefined && state.subcategory && parents[state.subcategory] !== state.category && state.category) state.subcategory = '';
  const query = toQuery().toString();
  window.history[replace ? 'replaceState' : 'pushState'](null, '', `/products${query ? `?${query}` : ''}`);
  return load().catch(showError);
}

async function start() {
  render(root, loading());
  try {
    const [{ categories }, { brands }] = await Promise.all([api.get('/categories'), api.get('/brands')]);
    names = Object.create(null);
    parents = Object.create(null);
    [...categories, ...brands].forEach((item) => { names[item.slug] = item.name; });
    categories.forEach((category) => category.subcategories.forEach((sub) => { names[sub.slug] = sub.name; parents[sub.slug] = category.slug; }));
    readAddress();
    await load();
  } catch (error) { failure(root, error, start); }
}

startPage(() => {
  on(root, 'change', '#filters input[type=radio]', (event, input) => change({ [input.name]: input.value }));
  on(root, 'change', '#filters input[type=checkbox]', (event, input) => change({ offers: input.checked ? '1' : '' }));
  on(root, 'change', '#sort', (event, select) => change({ sort: select.value }));
  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    if (!form.matches('#filters') || !form.reportValidity()) return;
    let [low, high] = [form.elements.minPrice.value, form.elements.maxPrice.value];
    if (low && high && Number(low) > Number(high)) [low, high] = [high, low]; // entered the wrong way round
    change({ minPrice: low, maxPrice: high });
  });
  on(root, 'click', '[data-remove]', (event, button) => change({ [button.dataset.remove]: '', ...(button.dataset.remove === 'category' ? { subcategory: '' } : {}) }));
  on(root, 'click', '[data-clear]', () => change(Object.fromEntries(FILTERS.filter((name) => name !== 'q').map((name) => [name, '']))));
  on(root, 'click', '[data-page]', async (event, button) => {
    await change({ page: Number(button.dataset.page) });
    window.scrollTo({ top: 0 });
    $('#main').focus({ preventScroll: true });
  });
  wide.addEventListener('change', placeFilters);
  window.addEventListener('popstate', () => { if (names) { readAddress(); load().catch(showError); } });
  onLanguageChange(() => data && draw());
  return start();
});
