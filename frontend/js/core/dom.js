// HTML templates that escape every value on their own. Text from customers or
// the database can therefore never turn into markup or scripts.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

class Markup {
  constructor(text) { this.text = text; }
}

const toHtml = (value) => {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map(toHtml).join('');
  return escape(value);
};

export function html(strings, ...values) {
  return new Markup(strings.reduce((out, part, i) => out + toHtml(values[i - 1]) + part));
}

export function render(element, markup) {
  element.innerHTML = toHtml(markup);
  element.removeAttribute('aria-busy');
  return element;
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** One listener for current and future elements that match the selector. */
export function on(root, type, selector, handler) {
  root.addEventListener(type, (event) => {
    const target = event.target.closest?.(selector);
    if (target && root.contains(target)) handler(event, target);
  });
}

const PATHS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.700 2 7.500 6"/>',
  heart: '<path d="M12 20S3.500 15 3.500 8.900A4.600 4.600 0 0 1 12 6.500a4.600 4.600 0 0 1 8.500 2.400C20.500 15 12 20 12 20Z"/>',
  bag: '<path d="M5 8.500h14l1 12H4l1-12Z"/><path d="M8.500 8.500V7a3.500 3.500 0 0 1 7 0v1.500"/>',
  menu: '<path d="M3.500 7h17M3.500 12h17M3.500 17h17"/>',
  close: '<path d="m5.500 5.500 13 13m0-13-13 13"/>',
  plus: '<path d="M12 5.500v13M5.500 12h13"/>',
  minus: '<path d="M5.500 12h13"/>',
  chevron: '<path d="m9.500 5.500 6.500 6.500-6.500 6.500"/>',
  trash: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7"/>',
  filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  alert: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500v5.500m0 3v.1"/>',
};
export const icon = (name, className = '') => new Markup(
  `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`);

const STAR = 'm12 3 2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8Z';
export const star = (fill) => new Markup(
  `<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path class="star-empty" d="${STAR}"/>${fill === 'none' ? '' : `<path class="star-full${fill === 'half' ? ' star-half' : ''}" d="${STAR}"/>`}</svg>`);
