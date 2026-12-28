// One translation system for the whole site. Pages exist once; their wording
// comes from js/i18n/en.js and js/i18n/ar.js, and product texts from MySQL.
import en from '../i18n/en.js';
import ar from '../i18n/ar.js';

const DICTIONARIES = { en, ar };
let lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
let currency = 'USD';

const listeners = new Set();
export const getLang = () => lang;
export const setCurrency = (code) => { currency = code; };
export const onLanguageChange = (listener) => listeners.add(listener);

// Western digits in both languages, so prices and order numbers always match.
const locale = () => (lang === 'ar' ? 'ar-u-nu-latn' : 'en');

/** t('nav.items', { count: 3 }): picks the right plural form and fills in {placeholders}. */
export function t(key, values = {}) {
  let text = key.split('.').reduce((node, part) => node?.[part], DICTIONARIES[lang]);
  if (text && typeof text === 'object') text = text[new Intl.PluralRules(lang).select(values.count)] ?? text.other;
  if (typeof text !== 'string') {
    console.warn(`Missing translation: ${key} (${lang})`);
    return '';
  }
  return text.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

export const has = (key) => typeof key.split('.').reduce((node, part) => node?.[part], DICTIONARIES[lang]) === 'string';

/** Picks the current language from a { en, ar } value sent by the API. */
export const tr = (value) => value?.[lang] ?? '';

export function money(amount) {
  // Left-to-right isolation keeps the sign and number together inside Arabic text.
  const text = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(amount);
  return lang === 'ar' ? `\u2066${text}\u2069` : text;
}
export const date = (value) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value));

/** Fills in elements marked data-i18n and data-i18n-attr="placeholder:key; aria-label:key". */
export function translate(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((element) => { element.textContent = t(element.dataset.i18n); });
  root.querySelectorAll('[data-i18n-attr]').forEach((element) => {
    element.dataset.i18nAttr.split(';').forEach((pair) => {
      const [name, key] = pair.split(':').map((part) => part.trim());
      element.setAttribute(name, t(key));
    });
  });
}

/** Switches the page in place: no reload, and half-filled forms keep their content. */
export function setLang(next) {
  if (next === lang || !DICTIONARIES[next]) return;
  lang = next;
  try { localStorage.setItem('parla-lang', next); } catch { /* the choice then lasts for this page only */ }
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  listeners.forEach((listener) => listener());
  translate();
}
