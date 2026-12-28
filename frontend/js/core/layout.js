// Header, menu, search and footer. Written once, used by every page.
import { html, render, icon, on, $, $$ } from './dom.js';
import { t, tr, getLang, setLang, onLanguageChange, translate } from './i18n.js';
import { api } from './api.js';
import { session, onSessionChange, loadSession } from './session.js';
import { connectProductButtons } from './products.js';
import { picture, price, sendToLogin, showError } from './ui.js';

const LINKS = [['/', 'home'], ['/categories', 'categories'], ['/products', 'products'], ['/offers', 'offers'], ['/beauty-tips', 'tips'], ['/reviews', 'reviews']];
const isCurrent = (href) => (href === '/' ? window.location.pathname === '/' : window.location.pathname.startsWith(href));
const navLinks = () => LINKS.map(([href, key]) => html`<li><a href="${href}" data-i18n="nav.${key}" ${isCurrent(href) ? html`aria-current="page"` : ''}></a></li>`);

const languageSwitch = () => html`
  <div class="language" role="group" data-i18n-attr="aria-label:nav.language">
    <button type="button" data-lang="en" lang="en" aria-label="English">EN</button>
    <button type="button" data-lang="ar" lang="ar">العربية</button>
  </div>`;

const header = () => html`
  <a class="skip-link" href="#main" data-i18n="nav.skip"></a>
  <div class="top-strip">${languageSwitch()}</div>
  <div class="header-bar container">
    <button type="button" class="icon-button menu-button" data-open="menu" data-i18n-attr="aria-label:nav.menu">${icon('menu')}</button>
    <a class="wordmark" href="/" lang="en" dir="ltr">PARLA</a>
    <nav class="main-nav" data-i18n-attr="aria-label:nav.main"><ul>${navLinks()}</ul></nav>
    <div class="header-tools">
      ${languageSwitch()}
      <button type="button" class="icon-button" data-open="search" data-i18n-attr="aria-label:nav.search; title:nav.search">${icon('search')}</button>
      <a class="icon-button" href="/account" data-i18n-attr="aria-label:nav.account; title:nav.account">${icon('user')}</a>
      <a class="icon-button" href="/wishlist" data-private data-counter="wishlist" title="">${icon('heart')}<span class="counter" hidden></span></a>
      <a class="icon-button" href="/cart" data-private data-counter="cart" title="">${icon('bag')}<span class="counter" hidden></span></a>
    </div>
  </div>
  <dialog class="drawer" id="menu" data-i18n-attr="aria-label:nav.menu">
    <div class="drawer-head">
      <span class="wordmark" lang="en" dir="ltr">PARLA</span>
      <button type="button" class="icon-button" data-close data-i18n-attr="aria-label:common.close">${icon('close')}</button>
    </div>
    <nav data-i18n-attr="aria-label:nav.main"><ul class="drawer-links">${navLinks()}
      <li><a href="/account" data-i18n="nav.account"></a></li>
    </ul></nav>
    ${languageSwitch()}
  </dialog>
  <dialog class="search-panel" id="search" data-i18n-attr="aria-label:nav.search">
    <form class="search-form container" action="/products" role="search">
      ${icon('search')}
      <input type="search" name="q" maxlength="80" autocomplete="off" enterkeyhint="search" data-i18n-attr="placeholder:search.placeholder; aria-label:nav.search">
      <button type="submit" class="button button-small" data-i18n="nav.search"></button>
      <button type="button" class="icon-button" data-close data-i18n-attr="aria-label:common.close">${icon('close')}</button>
    </form>
    <div class="search-results container" aria-live="polite"></div>
  </dialog>`;

const footer = () => html`
  <div class="container footer-grid">
    <div>
      <p class="wordmark" lang="en" dir="ltr">PARLA</p>
      <p class="footer-about" data-i18n="footer.about"></p>
    </div>
    <nav aria-labelledby="footer-shop"><h2 id="footer-shop" data-i18n="footer.shop"></h2><ul>
      <li><a href="/products?category=skincare" data-i18n="footer.skincare"></a></li>
      <li><a href="/products?category=makeup" data-i18n="footer.makeup"></a></li>
      <li><a href="/offers" data-i18n="nav.offers"></a></li>
      <li><a href="/products?sort=newest" data-i18n="footer.newest"></a></li></ul></nav>
    <nav aria-labelledby="footer-discover"><h2 id="footer-discover" data-i18n="footer.discover"></h2><ul>
      <li><a href="/beauty-tips" data-i18n="nav.tips"></a></li>
      <li><a href="/reviews" data-i18n="nav.reviews"></a></li>
      <li><a href="/categories" data-i18n="nav.categories"></a></li></ul></nav>
    <nav aria-labelledby="footer-account"><h2 id="footer-account" data-i18n="footer.account"></h2><ul>
      <li><a href="/account" data-i18n="nav.account"></a></li>
      <li><a href="/account#orders" data-i18n="footer.orders" data-private></a></li>
      <li><a href="/wishlist" data-i18n="nav.wishlist" data-private></a></li>
      <li><a href="/cart" data-i18n="nav.cart" data-private></a></li></ul></nav>
  </div>
  <div class="container footer-end"><p data-i18n="footer.payment"></p><p data-i18n="footer.project"></p></div>`;

function showCounters() {
  for (const [name, count] of [['wishlist', session.wishlist.size], ['cart', session.cartCount]]) {
    const link = $(`[data-counter="${name}"]`);
    const bubble = $('.counter', link);
    bubble.textContent = count > 99 ? '99+' : count;
    bubble.hidden = count === 0;
    link.setAttribute('aria-label', count ? `${t(`nav.${name}`)}: ${t('nav.items', { count })}` : t(`nav.${name}`));
    link.title = t(`nav.${name}`);
  }
}

const markLanguage = () => $$('[data-lang]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.lang === getLang()));

function connectDialogs() {
  on(document, 'click', '[data-open]', (event, button) => {
    const dialog = document.getElementById(button.dataset.open);
    if (!dialog.open) dialog.showModal();
  });
  on(document, 'click', '[data-close]', (event, button) => button.closest('dialog').close());
  // A click on the dark area around a panel closes it.
  document.addEventListener('click', (event) => { if (event.target.matches?.('dialog.drawer, dialog.search-panel')) event.target.close(); });
  // The menu is for small screens only.
  window.matchMedia('(min-width: 1024px)').addEventListener('change', (query) => {
    if (query.matches) $$('dialog.drawer[open]').forEach((dialog) => dialog.close());
  });
}

function connectSearch() {
  const form = $('.search-form');
  const results = $('.search-results');
  let timer;
  let latest = 0;

  async function suggest() {
    const q = form.elements.q.value.trim();
    latest += 1;
    const mine = latest;
    if (q.length < 2) return render(results, '');
    const { products, total } = await api.get(`/products?limit=4&q=${encodeURIComponent(q)}`);
    if (mine !== latest) return undefined; // a newer search has already started
    if (!total) return render(results, html`<p class="search-empty">${t('search.none', { query: q })}</p>`);
    return render(results, html`
      <ul>${products.map((product) => html`<li><a href="/products/${product.id}">
        ${picture(product.image, '', { sizes: '64px' })}
        <span><span class="card-brand">${tr(product.brand.name)}</span><span>${tr(product.name)}</span>${price(product)}</span></a></li>`)}</ul>
      <a class="text-link" href="/products?q=${encodeURIComponent(q)}">${t('search.seeAll', { count: total })}</a>`);
  }
  const run = () => suggest().catch(showError);

  form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
  form.addEventListener('submit', (event) => { if (!form.elements.q.value.trim()) event.preventDefault(); });
  onLanguageChange(() => { if ($('#search').open) run(); });
}

/** Starts a page: draws the frame, loads the session, then runs the page's own code. */
export async function startPage(main = () => {}) {
  render($('#site-header'), header());
  render($('#site-footer'), footer());
  translate();
  markLanguage();
  showCounters();

  on(document, 'click', '[data-lang]', (event, button) => setLang(button.dataset.lang));
  on(document, 'click', 'a[data-private]', (event, link) => {
    if (session.user) return;
    event.preventDefault();
    $$('dialog[open]').forEach((dialog) => dialog.close());
    sendToLogin(link.getAttribute('href'));
  });
  onLanguageChange(() => { markLanguage(); showCounters(); });
  onSessionChange(showCounters);
  connectDialogs();
  connectSearch();
  connectProductButtons();
  // Coming back with the browser's Back button must not show an old login state.
  window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); });

  try {
    await loadSession();
  } catch (error) {
    showError(error);
  }
  return main();
}
