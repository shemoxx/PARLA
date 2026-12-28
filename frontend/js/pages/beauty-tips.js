import { startPage } from '../core/layout.js';
import { html, render, on, $, $$ } from '../core/dom.js';
import { t, tr, date, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { session } from '../core/session.js';
import { loading, failure, toast, showError, busy, sendToLogin } from '../core/ui.js';
import { resultMarkup } from '../core/assessment.js';
import en from '../i18n/en.js';
import ar from '../i18n/ar.js';

const root = $('#content');
let questions;
let saved = null;      // latest saved result, for logged-in customers
let screen = 'start';  // start, question or result
let step = 0;
let answers = [];      // one array of option ids per question
let result = null;
let isSaved = false;

const basics = () => {
  const items = (document.documentElement.lang === 'ar' ? ar : en).tips.basics;
  return html`<section class="section"><div class="container"><h2>${t('tips.basicsTitle')}</h2>
    <ul class="basics">${items.map((item) => html`<li><h3>${item.title}</h3><p>${item.text}</p></li>`)}</ul></div></section>`;
};

const startScreen = () => html`
  <div class="quiz-intro">
    <img src="/assets/images/site/textures.webp" alt="" width="1500" height="1100" fetchpriority="high">
    <div class="quiz-intro-text">
      <h1>${t('tips.title')}</h1><p class="lead">${t('tips.intro')}</p>
      ${saved ? html`<p class="notice">${t('tips.last', { type: tr(saved.skinType.name), date: date(saved.createdAt) })}</p>` : ''}
      <div class="button-row">
        ${saved ? html`<button type="button" class="button" data-view>${t('tips.view')}</button><button type="button" class="button button-quiet" data-start>${t('tips.startAgain')}</button>`
    : html`<button type="button" class="button" data-start>${t('tips.start')}</button>`}
      </div>
      <p class="fine-print">${t('tips.notice')}</p>
    </div>
  </div>${basics()}`;

const questionScreen = () => {
  const question = questions[step];
  const chosen = answers[step] ?? [];
  const last = step === questions.length - 1;
  return html`<div class="container quiz">
    <h1 class="visually-hidden">${t('tips.title')}</h1>
    <p class="quiz-step" id="quiz-step">${t('tips.step', { current: step + 1, total: questions.length })}</p>
    <progress max="${questions.length}" value="${step + 1}" aria-labelledby="quiz-step"></progress>
    <form id="quiz-form">
      <fieldset>
        <legend tabindex="-1">${tr(question.text)}</legend>
        ${question.multiple ? html`<p class="quiz-hint">${t('tips.many')}</p>` : ''}
        ${question.options.map((option) => html`<label class="answer"><input type="${question.multiple ? 'checkbox' : 'radio'}" name="answer" value="${option.id}" ${option.exclusive ? 'data-exclusive' : ''} ${chosen.includes(option.id) ? 'checked' : ''}><span>${tr(option.text)}</span></label>`)}
      </fieldset>
      <p class="field-error" role="alert" id="quiz-error"></p>
      <div class="quiz-buttons">
        <button type="button" class="button button-quiet" data-back>${t('tips.back')}</button>
        <button type="submit" class="button">${t(last ? 'tips.finish' : 'tips.next')}</button>
      </div>
    </form></div>`;
};

const resultScreen = () => html`<div class="container page">
  <h1 class="visually-hidden">${t('tips.title')}</h1>
  ${resultMarkup(result, {
    footer: isSaved
      ? html`<div class="save-box"><p>${t('tips.saved')}</p><div class="button-row"><a class="button button-quiet" href="/account#assessment">${t('tips.seeAccount')}</a><button type="button" class="button button-quiet" data-start>${t('tips.startAgain')}</button></div></div>`
      : html`<div class="save-box"><div><h3>${t('tips.saveTitle')}</h3><p>${t('tips.saveText')}</p></div><div class="button-row"><button type="button" class="button" data-save>${t('tips.save')}</button><button type="button" class="button button-quiet" data-start>${t('tips.startAgain')}</button></div></div>`,
  })}</div>`;

const draw = () => render(root, { start: startScreen, question: questionScreen, result: resultScreen }[screen]());

function show(next, focus) {
  screen = next;
  draw();
  window.scrollTo({ top: 0 });
  $(focus, root)?.focus({ preventScroll: true });
}

const picked = () => $$('input[name=answer]:checked', root).map((input) => Number(input.value));

async function finish() {
  const body = { answers: answers.flat() };
  if (session.user) {
    ({ latest: result } = await api.post('/beauty-assessment', body));
    saved = result;
    isSaved = true;
    toast(t('tips.savedToast'));
  } else {
    ({ result } = await api.post('/beauty-assessment/evaluate', body));
    isSaved = false;
  }
  show('result', '.result-title');
}

async function load() {
  render(root, loading());
  try {
    ({ questions } = await api.get('/beauty-assessment/questions'));
    if (session.user) {
      // Coming back from the login page after choosing "Save my result".
      if (new URLSearchParams(window.location.search).get('save') === '1') {
        window.history.replaceState(null, '', '/beauty-tips');
        try {
          ({ latest: saved } = await api.post('/beauty-assessment/pending'));
          result = saved;
          isSaved = true;
          toast(t('tips.savedToast'));
          show('result', '.result-title');
          return;
        } catch (error) { showError(error); }
      }
      ({ latest: saved } = await api.get('/beauty-assessment'));
    }
    draw();
  } catch (error) { failure(root, error, load); }
}

startPage(() => {
  on(root, 'click', '[data-start]', () => { answers = []; step = 0; show('question', 'legend'); });
  on(root, 'click', '[data-view]', () => { result = saved; isSaved = true; show('result', '.result-title'); });
  on(root, 'click', '[data-back]', () => {
    answers[step] = picked();
    if (step === 0) show('start');
    else { step -= 1; show('question', 'legend'); }
  });
  on(root, 'click', '[data-save]', () => sendToLogin('/beauty-tips?save=1'));
  on(root, 'change', 'input[name=answer]', (event, input) => {
    $('#quiz-error').textContent = '';
    // "Nothing specific" cannot be combined with a concern.
    if (input.type === 'checkbox' && input.checked) {
      $$('input[name=answer]', root).forEach((other) => { if (other !== input && (input.dataset.exclusive !== undefined || other.dataset.exclusive !== undefined)) other.checked = false; });
    }
    answers[step] = picked();
  });
  root.addEventListener('submit', (event) => {
    event.preventDefault();
    answers[step] = picked();
    if (!answers[step].length) { $('#quiz-error').textContent = t('tips.choose'); return; }
    if (step < questions.length - 1) { step += 1; show('question', 'legend'); return; }
    busy($('[type=submit]', event.target), finish).catch(showError);
  });
  onLanguageChange(() => questions && draw());
  return load();
});
