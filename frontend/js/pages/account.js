import { startPage } from '../core/layout.js';
import { html, render, $, $$ } from '../core/dom.js';
import { t, tr, date, money, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { session, updateSession, onSessionChange, logout } from '../core/session.js';
import { loading, failure, emptyState, toast, showError, handleForm, busy, sendToLogin } from '../core/ui.js';
import { productGrid } from '../core/products.js';
import { resultMarkup } from '../core/assessment.js';
import { orderBody, orderNumber, statusTag } from '../core/orders.js';

const form = $('#profile-form');
const data = {};

function drawDetails() {
  const { user } = session;
  $('#hello').textContent = t('account.hello', { name: user.fullName });
  render($('#details'), html`
    <div><dt>${t('auth.email')}</dt><dd><bdi dir="ltr">${user.email}</bdi></dd></div>
    <div><dt>${t('account.memberSince')}</dt><dd>${date(user.memberSince)}</dd></div>
    <div><dt>${t('account.skinType')}</dt><dd>${user.skinType ? tr(user.skinType.name) : t('account.notSet')}</dd></div>`);
}

const chosenAnswers = ({ latest, questions }) => html`<details><summary>${t('account.answers')}</summary><dl class="answers">
  ${questions.map((question) => html`<div><dt>${tr(question.text)}</dt><dd>${question.options.filter((option) => latest.answers.includes(option.id)).map((option, i) => html`${i ? html`<br>` : ''}${tr(option.text)}`)}</dd></div>`)}</dl></details>`;

const SECTIONS = {
  assessment: {
    fetch: async () => {
      const [saved, { questions }] = await Promise.all([api.get('/beauty-assessment'), api.get('/beauty-assessment/questions')]);
      return { ...saved, questions };
    },
    draw: (value) => (value.latest ? html`
      <p>${t('account.takenOn', { date: date(value.latest.createdAt) })}</p>
      ${resultMarkup(value.latest, { footer: html`<div class="button-row"><a class="button button-quiet" href="/beauty-tips">${t('account.retake')}</a></div>` })}
      ${chosenAnswers(value)}
      ${value.history.length > 1 ? html`<details><summary>${t('account.history')}</summary><ul class="history">${value.history.slice(1).map((item) => html`<li>${tr(item.skinType.name)}<time datetime="${item.createdAt}">${date(item.createdAt)}</time></li>`)}</ul></details>` : ''}`
      : html`<p>${t('account.noAssessment')}</p><a class="button" href="/beauty-tips">${t('account.take')}</a>`),
  },
  wishlist: {
    fetch: async () => (await api.get('/wishlist')).products,
    draw: (products) => (products.length ? html`${productGrid(products.slice(0, 3))}${products.length > 3 ? html`<a class="text-link" href="/wishlist">${t('account.seeWishlist')}</a>` : ''}`
      : emptyState({ title: t('wishlist.emptyTitle'), text: t('wishlist.emptyText'), href: '/products', action: t('cart.browse') })),
  },
  orders: {
    fetch: async () => (await api.get('/orders')).orders,
    draw: (orders) => (orders.length ? html`${orders.map((order, i) => html`<details class="order-card" ${i === 0 ? 'open' : ''}>
        <summary><span class="order-number">${orderNumber(order)}</span><time datetime="${order.createdAt}">${date(order.createdAt)}</time>${statusTag(order.status)}<strong>${money(order.total)}</strong></summary>${orderBody(order)}</details>`)}`
      : emptyState({ title: t('order.emptyTitle'), text: t('order.emptyText'), href: '/products', action: t('cart.browse') })),
  },
};

const drawSection = (name) => render($(`#${name}-content`), SECTIONS[name].draw(data[name]));
async function loadSection(name) {
  const element = $(`#${name}-content`);
  render(element, loading());
  try {
    data[name] = await SECTIONS[name].fetch();
    drawSection(name);
  } catch (error) { if (error.code === 'LOGIN_REQUIRED') showError(error); else failure(element, error, () => loadSection(name)); }
}

startPage(async () => {
  if (!session.user) { sendToLogin(); return; }
  drawDetails();
  $('#admin-link').hidden = !session.user.isAdmin;
  for (const name of ['fullName', 'phone', 'address', 'city']) form.elements[name].value = session.user[name] ?? '';
  handleForm(form, async (values) => {
    const { user } = await api.put('/auth/me', values);
    updateSession({ user });
    drawDetails();
    toast(t('account.saved'));
  });
  $('#logout').addEventListener('click', (event) => busy(event.currentTarget, logout).catch(showError));
  onSessionChange(() => {
    if (!data.wishlist) return;
    const left = data.wishlist.filter((product) => session.wishlist.has(product.id));
    if (left.length !== data.wishlist.length) { data.wishlist = left; drawSection('wishlist'); }
  });
  onLanguageChange(() => { drawDetails(); Object.keys(data).forEach(drawSection); });

  await Promise.all(Object.keys(SECTIONS).map(loadSection));
  // The sections above have grown, so go to the requested one now.
  if (window.location.hash) $$('.account-sections > section').find((section) => `#${section.id}` === window.location.hash)?.scrollIntoView();
});
