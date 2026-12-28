'use strict';
const { query } = require('../config/db');
const { errors } = require('../security/errors');

const SORTS = { newest: 'r.created_at DESC, r.id DESC', highest: 'r.rating DESC, r.created_at DESC, r.id DESC', lowest: 'r.rating, r.created_at DESC, r.id DESC' };

/** "Lina Haddad" becomes "Lina H.": full names stay private. */
function displayName(fullName) {
  const [first, ...rest] = fullName.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${[...last][0]}.` : first;
}

const present = (row, viewerId) => ({
  id: row.id,
  author: { en: displayName(row.full_name), ar: displayName(row.full_name_ar || row.full_name) },
  product: { id: row.product_id, name: { en: row.name_en, ar: row.name_ar }, image: row.image_url },
  rating: row.rating,
  comment: { en: row.comment, ar: row.comment_ar || row.comment },
  isSample: Boolean(row.is_sample),
  isMine: viewerId === row.user_id,
  createdAt: row.created_at,
});

module.exports = {
  SORTS,

  async list({ productId, rating, sort, page, limit }, viewerId) {
    const parts = ["p.status = 'active'"];
    const params = [];
    if (productId) { parts.push('r.product_id = ?'); params.push(productId); }
    const summaryRows = await query(
      `SELECT r.rating, COUNT(*) AS total FROM reviews r JOIN products p ON p.id = r.product_id WHERE ${parts.join(' AND ')} GROUP BY r.rating`, params);
    if (rating) { parts.push('r.rating = ?'); params.push(rating); }
    const rows = await query(
      `SELECT r.*, u.full_name, u.full_name_ar, u.is_sample, p.name_en, p.name_ar, p.image_url
       FROM reviews r JOIN users u ON u.id = r.user_id JOIN products p ON p.id = r.product_id
       WHERE ${parts.join(' AND ')} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`,
      [...params, String(limit), String((page - 1) * limit)]);

    const counts = Object.fromEntries([5, 4, 3, 2, 1].map((n) => [n, 0]));
    summaryRows.forEach((row) => { counts[row.rating] = row.total; });
    const count = Object.values(counts).reduce((a, b) => a + b, 0);
    const sum = Object.entries(counts).reduce((a, [stars, n]) => a + stars * n, 0);
    return {
      reviews: rows.map((row) => present(row, viewerId)),
      total: rating ? counts[rating] : count,
      summary: { count, average: count ? Math.round((sum / count) * 10) / 10 : null, counts },
    };
  },

  /** One review per customer and product. Sending again replaces the old one. */
  async save(userId, { productId, rating, comment }) {
    const { affectedRows } = await query(
      `INSERT INTO reviews (user_id, product_id, rating, comment) VALUES (?, ?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE rating = new.rating, comment = new.comment, created_at = CURRENT_TIMESTAMP`,
      [userId, productId, rating, comment]);
    return { updated: affectedRows !== 1 };
  },

  async remove(userId, id) {
    const { affectedRows } = await query('DELETE FROM reviews WHERE id = ? AND user_id = ?', [id, userId]);
    if (!affectedRows) throw errors.notFound('REVIEW_NOT_FOUND');
  },
};
