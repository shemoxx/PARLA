'use strict';
const { query } = require('../config/db');
const { latinDigits } = require('../security/validation');

const SORTS = {
  featured: 'is_featured DESC, units_sold DESC, id',
  newest: 'created_at DESC, id DESC',
  popular: 'units_sold DESC, review_count DESC, rating DESC, id',
  price_asc: 'final_price, id',
  price_desc: 'final_price DESC, id',
};

const both = (row, name) => ({ en: row[`${name}_en`], ar: row[`${name}_ar`] });

function present(row, { withDescription = false } = {}) {
  return {
    id: row.id,
    name: both(row, 'name'),
    brand: { slug: row.brand_slug, name: both(row, 'brand') },
    category: { slug: row.category_slug, name: both(row, 'category') },
    subcategory: { slug: row.subcategory_slug, name: both(row, 'subcategory') },
    size: row.size_label,
    price: row.price,
    discount: row.discount_percentage,
    finalPrice: row.final_price,
    image: row.image_url,
    stock: row.stock_quantity,
    status: row.status,
    rating: row.rating,
    reviewCount: row.review_count,
    ...(withDescription ? { description: both(row, 'description') } : {}),
  };
}

// Same letter rules as search_text in the v_catalogue view.
const normaliseSearch = (text) => latinDigits(text)
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[\\%_]/g, '\\$&');

/** Builds the WHERE clause. `except` leaves one filter out, for its own counts. */
function where(filters, except = []) {
  const parts = ["status = 'active'"];
  const params = [];
  const add = (name, sql, ...values) => {
    if (except.includes(name)) return;
    parts.push(sql);
    params.push(...values);
  };
  if (filters.category) add('category', 'category_slug = ?', filters.category);
  if (filters.subcategory) add('subcategory', 'subcategory_slug = ?', filters.subcategory);
  if (filters.brand) add('brand', 'brand_slug = ?', filters.brand);
  if (filters.minPrice !== null) add('price', 'final_price >= ?', filters.minPrice);
  if (filters.maxPrice !== null) add('price', 'final_price <= ?', filters.maxPrice);
  if (filters.offers) add('offers', 'discount_percentage > 0');
  for (const word of (filters.q || '').split(/\s+/).filter(Boolean).slice(0, 6)) {
    add('q', 'search_text LIKE ?', `%${normaliseSearch(word)}%`);
  }
  return { sql: `WHERE ${parts.join(' AND ')}`, params };
}

module.exports = {
  SORTS,
  present,

  async list(filters, { sort, page, limit }) {
    const { sql, params } = where(filters);
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM v_catalogue ${sql}`, params);
    const rows = await query(
      `SELECT * FROM v_catalogue ${sql} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`,
      [...params, String(limit), String((page - 1) * limit)]);
    return { total, products: rows.map((row) => present(row)) };
  },

  /** Choices for the filter panel, counted from the products that match the other filters. */
  async facets(filters) {
    const group = async (kind, except, extra = '') => {
      const { sql, params } = where(filters, except);
      const rows = await query(
        `SELECT ${kind}_slug AS slug, MIN(${kind}_en) AS name_en, MIN(${kind}_ar) AS name_ar, COUNT(*) AS total ${extra}
         FROM v_catalogue ${sql} GROUP BY ${kind}_slug ORDER BY MIN(id)`, params);
      return rows.map((row) => ({ slug: row.slug, category: row.category, name: both(row, 'name'), count: row.total }));
    };
    const price = where(filters, ['price']);
    const offers = where(filters, ['offers']);
    const [categories, subcategories, brands, [range], [discounted]] = await Promise.all([
      group('category', ['category', 'subcategory']),
      group('subcategory', ['subcategory'], ', MIN(category_slug) AS category'),
      group('brand', ['brand']),
      query(`SELECT MIN(final_price) AS min, MAX(final_price) AS max FROM v_catalogue ${price.sql}`, price.params),
      query(`SELECT COUNT(*) AS total FROM v_catalogue ${offers.sql} AND discount_percentage > 0`, offers.params),
    ]);
    return { categories, subcategories, brands, price: range, offers: discounted.total };
  },

  async findActive(id) {
    const [row] = await query("SELECT * FROM v_catalogue WHERE id = ? AND status = 'active'", [id]);
    return row;
  },

  /** Same subcategory first, then the same category, best sellers first. */
  async related(product, limit = 4) {
    const rows = await query(
      `SELECT * FROM v_catalogue WHERE status = 'active' AND id <> ? AND category_slug = ?
       ORDER BY subcategory_slug = ? DESC, brand_slug = ? DESC, units_sold DESC, id LIMIT ?`,
      [product.id, product.category_slug, product.subcategory_slug, product.brand_slug, String(limit)]);
    return rows.map((row) => present(row));
  },

  async categories() {
    const [categories, subcategories] = await Promise.all([
      query('SELECT * FROM categories ORDER BY position'),
      query(`SELECT s.*, COUNT(p.id) AS total FROM subcategories s
             JOIN products p ON p.subcategory_id = s.id AND p.status = 'active'
             GROUP BY s.id ORDER BY s.position`),
    ]);
    return categories.map((category) => ({
      slug: category.slug,
      name: both(category, 'name'),
      description: both(category, 'description'),
      image: category.image_url,
      subcategories: subcategories.filter((s) => s.category_id === category.id)
        .map((s) => ({ slug: s.slug, name: both(s, 'name'), count: s.total })),
    }));
  },

  async brands() {
    const rows = await query('SELECT * FROM brands ORDER BY id');
    return rows.map((row) => ({ slug: row.slug, name: both(row, 'name'), description: both(row, 'description') }));
  },
};
