import { startPage } from '../core/layout.js';
import { html, render, on, $ } from '../core/dom.js';
import { t, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { loading, failure, emptyState, showError } from '../core/ui.js';
import { productGrid } from '../core/products.js';

const root = $('#content');
const SORTS = ['popular', 'newest', 'price_asc', 'price_desc'];
let sort = 'popular';
let data;

const draw = () => render(root, data.total ? html`
  <div class="toolbar"><p role="status">${t('catalogue.count', { count: data.total })}</p>
    <label class="sort"><span>${t('catalogue.sort')}</span><select id="sort">${SORTS.map((name) => html`<option value="${name}" ${sort === name ? 'selected' : ''}>${t(`catalogue.sorts.${name}`)}</option>`)}</select></label></div>
  ${productGrid(data.products, { heading: 'h2', eager: true })}`
  : emptyState({ title: t('offers.emptyTitle'), text: t('offers.emptyText'), href: '/products', action: t('catalogue.showAll') }));

const fetchOffers = async () => { data = await api.get(`/offers?limit=48&sort=${sort}`); draw(); };

async function load() {
  render(root, loading());
  try { await fetchOffers(); } catch (error) { failure(root, error, load); }
}

startPage(() => {
  on(root, 'change', '#sort', (event, select) => { sort = select.value; fetchOffers().then(() => $('#sort').focus()).catch(showError); });
  onLanguageChange(() => data && draw());
  return load();
});
