'use strict';
const { query, transaction } = require('../config/db');
const { AppError, errors } = require('../security/errors');

const slugify = (name) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100) || 'product';

const present = (row) => ({
  id: row.id,
  name: { en: row.name_en, ar: row.name_ar },
  description: { en: row.description_en, ar: row.description_ar },
  brandId: row.brand_id,
  subcategoryId: row.subcategory_id,
  brand: { en: row.brand_en, ar: row.brand_ar },
  subcategory: { en: row.subcategory_en, ar: row.subcategory_ar },
  size: row.size_label,
  price: row.price,
  discount: row.discount || 0,
  stock: row.stock_quantity,
  status: row.status,
  featured: Boolean(row.is_featured),
  image: row.image_url,
});

async function saveDiscount(productId, percentage, connection) {
  if (!percentage) return query('DELETE FROM product_discounts WHERE product_id = ?', [productId], connection);
  const [current] = await query(
    `SELECT percentage FROM product_discounts WHERE product_id = ? AND is_active AND starts_at <= NOW() AND (ends_at IS NULL OR ends_at > NOW())`,
    [productId], connection);
  if (current?.percentage === percentage) return undefined; // keep an existing end date
  return query(
    `INSERT INTO product_discounts (product_id, percentage, is_active, starts_at) VALUES (?, ?, 1, NOW()) AS new
     ON DUPLICATE KEY UPDATE percentage = new.percentage, is_active = 1, starts_at = NOW(), ends_at = NULL`, [productId, percentage], connection);
}

async function assertReferences({ brandId, subcategoryId }, connection) {
  const [brand] = await query('SELECT id FROM brands WHERE id = ?', [brandId], connection);
  const [subcategory] = await query('SELECT id FROM subcategories WHERE id = ?', [subcategoryId], connection);
  if (!brand || !subcategory) throw errors.validation({ ...(brand ? {} : { brandId: 'INVALID' }), ...(subcategory ? {} : { subcategoryId: 'INVALID' }) });
}

const COLUMNS = ['name_en', 'name_ar', 'description_en', 'description_ar', 'brand_id', 'subcategory_id', 'size_label', 'price', 'stock_quantity', 'status', 'is_featured', 'image_url'];
const values = (p) => [p.nameEn, p.nameAr, p.descriptionEn, p.descriptionAr, p.brandId, p.subcategoryId, p.size, p.price, p.stock, p.status, p.featured, p.image];

module.exports = {
  async listProducts() {
    const rows = await query(
      `SELECT p.*, b.name_en AS brand_en, b.name_ar AS brand_ar, s.name_en AS subcategory_en, s.name_ar AS subcategory_ar,
         (SELECT d.percentage FROM product_discounts d WHERE d.product_id = p.id AND d.is_active
            AND d.starts_at <= NOW() AND (d.ends_at IS NULL OR d.ends_at > NOW())) AS discount
       FROM products p JOIN brands b ON b.id = p.brand_id JOIN subcategories s ON s.id = p.subcategory_id ORDER BY p.id DESC`);
    return rows.map(present);
  },

  async options() {
    const [brands, subcategories] = await Promise.all([
      query('SELECT id, name_en, name_ar FROM brands ORDER BY id'),
      query('SELECT id, name_en, name_ar FROM subcategories ORDER BY category_id, position'),
    ]);
    const map = (rows) => rows.map((row) => ({ id: row.id, name: { en: row.name_en, ar: row.name_ar } }));
    return { brands: map(brands), subcategories: map(subcategories) };
  },

  createProduct: (product) => transaction(async (connection) => {
    await assertReferences(product, connection);
    const base = slugify(product.nameEn);
    const taken = new Set((await query('SELECT slug FROM products WHERE slug LIKE ?', [`${base}%`], connection)).map((row) => row.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    const { insertId } = await query(
      `INSERT INTO products (slug, ${COLUMNS.join(', ')}) VALUES (?, ${COLUMNS.map(() => '?').join(', ')})`, [slug, ...values(product)], connection);
    await saveDiscount(insertId, product.discount, connection);
    return insertId;
  }),

  /** `previousStock` is the number shown when the form was opened; a sale since then must not be overwritten. */
  updateProduct: (id, product, previousStock) => transaction(async (connection) => {
    const [current] = await query('SELECT stock_quantity FROM products WHERE id = ? FOR UPDATE', [id], connection);
    if (!current) throw errors.notFound('PRODUCT_NOT_FOUND');
    if (current.stock_quantity !== previousStock) {
      throw new AppError(409, 'STOCK_CHANGED', 'The stock changed while you were editing.', { stock: current.stock_quantity });
    }
    await assertReferences(product, connection);
    await query(`UPDATE products SET ${COLUMNS.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`, [...values(product), id], connection);
    await saveDiscount(id, product.discount, connection);
  }),
};
