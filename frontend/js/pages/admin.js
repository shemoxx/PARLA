import { startPage } from '../core/layout.js';
import { html, render, icon, on, $, $$ } from '../core/dom.js';
import { t, tr, money, date, onLanguageChange } from '../core/i18n.js';
import { api } from '../core/api.js';
import { picture, loading, failure, toast, showError, handleForm, showFieldErrors, confirmDialog, emptyState } from '../core/ui.js';
import { orderBody, orderNumber } from '../core/orders.js';

const root = $('#content');
const dialog = $('#product-dialog');
const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
let tab = 'products';
let data = {};
let editing = null;

const productsTable = () => html`
  <p><button type="button" class="button button-small" data-edit="new">${icon('plus')}${t('admin.add')}</button></p>
  <div class="table-scroll" tabindex="0" role="region" aria-label="${t('admin.products')}"><table>
    <thead><tr><th>${t('admin.name')}</th><th>${t('admin.type')}</th><th>${t('admin.price')}</th><th>${t('admin.discount')}</th><th>${t('admin.stock')}</th><th>${t('admin.status')}</th><td></td></tr></thead>
    <tbody>${data.products.map((product) => html`<tr>
      <th scope="row"><span class="table-product">${picture(product.image, '', { sizes: '48px' })}<span>${tr(product.name)}<small>${tr(product.brand)}</small></span></span></th>
      <td>${tr(product.subcategory)}</td><td>${money(product.price)}</td><td>${product.discount ? `${product.discount}%` : ''}</td><td>${product.stock}</td>
      <td><span class="tag ${product.status === 'active' ? 'status-delivered' : ''}">${t(`admin.${product.status}`)}</span></td>
      <td><button type="button" class="text-link" data-edit="${product.id}" aria-label="${t('admin.editOf', { name: tr(product.name) })}">${t('admin.edit')}</button></td></tr>`)}</tbody>
  </table></div>`;

const ordersList = () => (data.orders.length ? html`${data.orders.map((order) => html`
  <details class="order-card" data-order="${order.orderNumber}"><summary><span class="order-number">${orderNumber(order)}</span><time datetime="${order.createdAt}">${date(order.createdAt)}</time><span dir="auto">${order.customer.name}</span><strong>${money(order.total)}</strong></summary>
    <label class="sort"><span>${t('admin.status')}</span><select data-status aria-label="${t('admin.statusOf', { number: order.orderNumber })}" ${['delivered', 'cancelled'].includes(order.status) ? 'disabled' : ''}>
      ${STATUSES.map((status) => html`<option value="${status}" ${order.status === status ? 'selected' : ''}>${t(`order.statuses.${status}`)}</option>`)}</select></label>
    ${orderBody(order)}</details>`)}` : emptyState({ title: t('admin.orders'), text: t('admin.noOrders') }));

function draw() {
  $$('[data-tab]').forEach((button) => button.setAttribute('aria-selected', button.dataset.tab === tab));
  render(root, tab === 'products' ? productsTable() : ordersList());
}

async function load() {
  render(root, loading());
  const wanted = tab;
  try {
    const result = await api.get(`/admin/${wanted}`);
    data = { ...data, ...result };
    if (wanted === tab) draw();
  } catch (error) { failure(root, error, load); }
}

const field = (name, label, input, help = '') => html`<div class="field"><label for="p-${name}">${t(`admin.${label}`)}</label>${input}${help ? html`<p class="field-help">${help}</p>` : ''}<p class="field-error" data-error-for="${name}"></p></div>`;
const textField = (name, label, value, { dir = '', required = true, type = 'text', extra = '' } = {}) => field(name, label,
  html`<input id="p-${name}" name="${name}" type="${type}" value="${value ?? ''}" ${dir ? html`dir="${dir}"` : ''} ${required ? 'required' : ''} ${extra}>`);
const options = (items, chosen) => items.map((item) => html`<option value="${item.id}" ${item.id === chosen ? 'selected' : ''}>${tr(item.name)}</option>`);

function openForm(product) {
  editing = product;
  render(dialog, html`<form id="product-form">
    <div class="drawer-head"><h2 class="h3" id="product-dialog-title">${product.id ? t('admin.editOf', { name: tr(product.name) }) : t('admin.add')}</h2>
      <button type="button" class="icon-button" data-close aria-label="${t('common.close')}">${icon('close')}</button></div>
    <p class="form-error" role="alert" hidden></p>
    <div class="form-grid">
      ${textField('nameEn', 'nameEn', product.name?.en, { dir: 'ltr' })}
      ${textField('nameAr', 'nameAr', product.name?.ar, { dir: 'rtl' })}
      ${field('descriptionEn', 'descriptionEn', html`<textarea id="p-descriptionEn" name="descriptionEn" rows="4" dir="ltr" required>${product.description?.en}</textarea>`)}
      ${field('descriptionAr', 'descriptionAr', html`<textarea id="p-descriptionAr" name="descriptionAr" rows="4" dir="rtl" required>${product.description?.ar}</textarea>`)}
      ${field('brandId', 'brand', html`<select id="p-brandId" name="brandId">${options(data.brands, product.brandId)}</select>`)}
      ${field('subcategoryId', 'type', html`<select id="p-subcategoryId" name="subcategoryId">${options(data.subcategories, product.subcategoryId)}</select>`)}
      ${textField('price', 'price', product.price, { type: 'number', dir: 'ltr', extra: html`min="0.01" step="0.01" inputmode="decimal"` })}
      ${textField('discount', 'discount', product.discount ?? 0, { type: 'number', dir: 'ltr', required: false, extra: html`min="0" max="90" step="1" inputmode="numeric"` })}
      ${textField('stock', 'stock', product.stock ?? 0, { type: 'number', dir: 'ltr', extra: html`min="0" step="1" inputmode="numeric"` })}
      ${textField('size', 'size', product.size, { dir: 'ltr', required: false, extra: html`maxlength="30"` })}
      ${field('status', 'status', html`<select id="p-status" name="status">${['active', 'inactive'].map((status) => html`<option value="${status}" ${product.status === status ? 'selected' : ''}>${t(`admin.${status}`)}</option>`)}</select>`)}
      <label class="option"><input type="checkbox" name="featured" ${product.featured ? 'checked' : ''}><span>${t('admin.featured')}</span></label>
    </div>
    <div class="field image-field"><div class="image-preview">${product.image ? picture(product.image, '', { sizes: '96px' }) : ''}</div>
      <div><label for="p-file">${t('admin.chooseImage')}</label><input id="p-file" type="file" accept="image/webp,image/jpeg,image/png"><p class="field-help">${t('admin.imageHelp')}</p>
      <input type="hidden" name="image" value="${product.image ?? ''}"><p class="field-error" data-error-for="image"></p></div></div>
    <button type="submit" class="button">${t('admin.save')}</button></form>`);

  const form = $('#product-form');
  $('#p-file').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    try {
      const { image } = await api.post('/admin/images', file);
      form.elements.image.value = image;
      render($('.image-preview', form), picture(image, ''));
      $('[data-error-for="image"]', form).textContent = '';
    } catch (error) { 
      event.target.value = '';
      if (error.code === 'VALIDATION_ERROR') showFieldErrors(form, error.fields);
      else showError(error);
    }
  });
  handleForm(form, async (values) => {
    const body = { ...values, brandId: Number(values.brandId), subcategoryId: Number(values.subcategoryId), featured: values.featured === 'on' };
    try {
      if (editing.id) await api.put(`/admin/products/${editing.id}`, { ...body, previousStock: editing.stock });
      else await api.post('/admin/products', body);
    } catch (error) {
      if (error.code === 'STOCK_CHANGED') { editing.stock = error.extra.stock; form.elements.stock.value = error.extra.stock; }
      throw error;
    }
    dialog.close();
    toast(t('admin.saved'));
    await load();
  });
  if (!dialog.open) dialog.showModal();
}

startPage(() => {
  on(document, 'click', '[data-tab]', (event, button) => { tab = button.dataset.tab; load(); });
  on(root, 'click', '[data-edit]', (event, button) => openForm(button.dataset.edit === 'new' ? { status: 'active' } : { ...data.products.find((product) => product.id === Number(button.dataset.edit)) }));
  on(root, 'change', '[data-status]', async (event, select) => {
    const number = select.closest('[data-order]').dataset.order;
    const previous = data.orders.find((order) => order.orderNumber === number).status;
    try {
      if (select.value === 'cancelled' && !await confirmDialog({ title: t('admin.cancelTitle'), text: t('admin.cancelText'), action: t('admin.cancelAction') })) { select.value = previous; return; }
      const open = $$('details[open]', root).map((item) => item.dataset.order);
      ({ orders: data.orders } = await api.patch(`/admin/orders/${number}`, { status: select.value }));
      draw();
      $$('details[data-order]', root).forEach((item) => { item.open = open.includes(item.dataset.order); });
      toast(t('admin.orderSaved'));
    } catch (error) { select.value = previous; showError(error); }
  });
  onLanguageChange(() => { if (data[tab]) draw(); });
  return load();
});
