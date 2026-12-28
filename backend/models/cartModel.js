'use strict';
const { query, transaction } = require('../config/db');
const { AppError, errors } = require('../security/errors');
const { present } = require('./productModel');

const MAX_PER_PRODUCT = 99;
const cents = (amount) => Math.round(amount * 100);

async function lines(userId, connection) {
  return query(
    `SELECT ci.id AS item_id, ci.quantity, v.* FROM carts c
     JOIN cart_items ci ON ci.cart_id = c.id JOIN v_catalogue v ON v.id = ci.product_id
     WHERE c.user_id = ? ORDER BY ci.id`, [userId], connection);
}

const isAvailable = (line) => line.status === 'active' && line.stock_quantity >= line.quantity;

/** Works in whole cents, so no rounding error can creep into a total. */
function totals(rows) {
  let subtotal = 0;
  let total = 0;
  for (const line of rows) {
    subtotal += cents(line.price) * line.quantity;
    total += cents(line.final_price) * line.quantity;
  }
  return { subtotal: subtotal / 100, discount: (subtotal - total) / 100, total: total / 100 };
}

async function get(userId) {
  const rows = await lines(userId);
  return {
    items: rows.map((line) => ({
      id: line.item_id,
      quantity: line.quantity,
      lineTotal: (cents(line.final_price) * line.quantity) / 100,
      available: isAvailable(line),
      product: present(line),
    })),
    count: rows.reduce((sum, line) => sum + line.quantity, 0),
    ...totals(rows),
    canCheckout: rows.length > 0 && rows.every(isAvailable),
  };
}

/** Creates the cart when needed and locks it, so two tabs cannot race each other. */
async function lockCart(userId, connection) {
  await query('INSERT INTO carts (user_id) VALUES (?) ON DUPLICATE KEY UPDATE user_id = user_id', [userId], connection);
  const [cart] = await query('SELECT id FROM carts WHERE user_id = ? FOR UPDATE', [userId], connection);
  return cart.id;
}

function assertStock(product, wanted) {
  if (!product || product.status !== 'active') throw errors.notFound('PRODUCT_NOT_FOUND');
  const limit = Math.min(product.stock_quantity, MAX_PER_PRODUCT);
  if (limit === 0) throw new AppError(409, 'OUT_OF_STOCK', 'This product is out of stock.');
  if (wanted > limit) throw new AppError(409, 'NOT_ENOUGH_STOCK', `Only ${limit} available.`, { available: limit });
}

const add = (userId, productId, quantity) => transaction(async (connection) => {
  const cartId = await lockCart(userId, connection);
  const [product] = await query('SELECT status, stock_quantity FROM products WHERE id = ?', [productId], connection);
  const [line] = await query('SELECT quantity FROM cart_items WHERE cart_id = ? AND product_id = ?', [cartId, productId], connection);
  assertStock(product, (line?.quantity || 0) + quantity);
  await query(
    `INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?) AS new
     ON DUPLICATE KEY UPDATE quantity = cart_items.quantity + new.quantity`, [cartId, productId, quantity], connection);
});

const setQuantity = (userId, itemId, quantity) => transaction(async (connection) => {
  const cartId = await lockCart(userId, connection);
  const [line] = await query(
    `SELECT p.status, p.stock_quantity, ci.quantity FROM cart_items ci JOIN products p ON p.id = ci.product_id
     WHERE ci.id = ? AND ci.cart_id = ?`, [itemId, cartId], connection);
  if (!line) throw errors.notFound('CART_ITEM_NOT_FOUND');
  // Lowering a quantity is always allowed, also when stock has since dropped.
  if (quantity > line.quantity) assertStock(line, quantity);
  await query('UPDATE cart_items SET quantity = ? WHERE id = ? AND cart_id = ?', [quantity, itemId, cartId], connection);
});

async function remove(userId, itemId) {
  const { affectedRows } = await query(
    'DELETE ci FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE ci.id = ? AND c.user_id = ?', [itemId, userId]);
  if (!affectedRows) throw errors.notFound('CART_ITEM_NOT_FOUND');
}

async function count(userId) {
  const [row] = await query(
    'SELECT COALESCE(SUM(ci.quantity), 0) AS total FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = ?', [userId]);
  return Number(row.total);
}

module.exports = { get, add, setQuantity, remove, count, lines, lockCart, totals, isAvailable, cents };
