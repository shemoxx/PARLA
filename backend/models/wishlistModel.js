'use strict';
const { query } = require('../config/db');
const { errors } = require('../security/errors');
const products = require('./productModel');

module.exports = {
  async list(userId) {
    const rows = await query(
      `SELECT v.* FROM wishlist_items w JOIN v_catalogue v ON v.id = w.product_id
       WHERE w.user_id = ? AND v.status = 'active' ORDER BY w.created_at DESC, w.product_id DESC`, [userId]);
    return rows.map((row) => products.present(row));
  },

  async ids(userId) {
    const rows = await query(
      `SELECT w.product_id AS id FROM wishlist_items w JOIN products p ON p.id = w.product_id
       WHERE w.user_id = ? AND p.status = 'active'`, [userId]);
    return rows.map((row) => row.id);
  },

  async add(userId, productId) {
    if (!await products.findActive(productId)) throw errors.notFound('PRODUCT_NOT_FOUND');
    // The primary key (user_id, product_id) makes duplicates impossible.
    await query('INSERT IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)', [userId, productId]);
  },

  remove: (userId, productId) => query('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?', [userId, productId]),
};
