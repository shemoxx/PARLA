'use strict';
const crypto = require('crypto');
const { query, transaction } = require('../config/db');
const { AppError, errors } = require('../security/errors');
const cart = require('./cartModel');

// Letters and digits that cannot be confused with each other on the phone.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function newOrderNumber() {
  const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const code = Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return `PRL-${day}-${code}`;
}

function present(order, items) {
  return {
    orderNumber: order.order_number,
    status: order.status,
    paymentMethod: order.payment_method,
    customer: { name: order.customer_name, email: order.email, phone: order.phone, address: order.address, city: order.city },
    notes: order.notes,
    subtotal: order.subtotal,
    discount: order.discount_total,
    total: order.total,
    createdAt: order.created_at,
    items: items.filter((item) => item.order_id === order.id).map((item) => ({
      productId: item.product_id,
      name: { en: item.product_name_en, ar: item.product_name_ar },
      image: item.image_url,
      isActive: item.status === 'active',
      unitPrice: item.unit_price,
      discount: item.discount_percentage,
      finalUnitPrice: item.final_unit_price,
      quantity: item.quantity,
      lineTotal: item.line_total,
    })),
  };
}

async function withItems(orders) {
  if (!orders.length) return [];
  const items = await query(
    `SELECT oi.*, p.image_url, p.status FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id IN (${orders.map(() => '?').join(',')}) ORDER BY oi.id`, orders.map((order) => order.id));
  return orders.map((order) => present(order, items));
}

/**
 * Places an order from the customer's own cart. Everything happens in one
 * transaction: if any step fails, stock, cart and orders stay as they were.
 * Prices come from the database. expectedTotal is what the customer saw, and
 * is only used to stop the order when a price has changed in the meantime.
 */
const place = (userId, details, expectedTotal) => transaction(async (connection) => {
  const cartId = await cart.lockCart(userId, connection);
  // Lock the products in a fixed order, so two checkouts cannot deadlock.
  // Whoever comes second waits here and then sees the reduced stock.
  await query(
    `SELECT p.id FROM products p JOIN cart_items ci ON ci.product_id = p.id
     WHERE ci.cart_id = ? ORDER BY p.id FOR UPDATE`, [cartId], connection);
  const lines = await cart.lines(userId, connection);
  if (!lines.length) throw new AppError(409, 'CART_EMPTY', 'Your cart is empty.');

  const missing = lines.filter((line) => !cart.isAvailable(line));
  if (missing.length) {
    throw new AppError(409, 'CART_STOCK_CHANGED', 'Some products are no longer available in the quantity you chose.',
      { products: missing.map((line) => line.id) });
  }
  const totals = cart.totals(lines);
  if (cart.cents(totals.total) !== cart.cents(expectedTotal)) {
    throw new AppError(409, 'PRICE_CHANGED', 'A price has changed. Please check the new total.');
  }

  const orderNumber = newOrderNumber();
  const { insertId } = await query(
    `INSERT INTO orders (order_number, user_id, customer_name, email, phone, address, city, notes, subtotal, discount_total, total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [orderNumber, userId, details.fullName, details.email, details.phone, details.address, details.city, details.notes,
      totals.subtotal, totals.discount, totals.total], connection);

  for (const line of lines) {
    await query(
      `INSERT INTO order_items (order_id, product_id, product_name_en, product_name_ar, unit_price, discount_percentage,
         final_unit_price, quantity, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [insertId, line.id, line.name_en, line.name_ar, line.price, line.discount_percentage, line.final_price, line.quantity,
        (cart.cents(line.final_price) * line.quantity) / 100], connection);
    const { affectedRows } = await query(
      'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?',
      [line.quantity, line.id, line.quantity], connection);
    if (affectedRows !== 1) throw new AppError(409, 'CART_STOCK_CHANGED', 'Some products are no longer available.', { products: [line.id] });
  }
  await query('DELETE FROM cart_items WHERE cart_id = ?', [cartId], connection);
  return orderNumber;
});

module.exports = {
  place,

  listForUser: async (userId) => withItems(await query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC', [userId])),

  async findForUser(userId, orderNumber) {
    const [order] = await withItems(await query('SELECT * FROM orders WHERE user_id = ? AND order_number = ?', [userId, orderNumber]));
    if (!order) throw errors.notFound('ORDER_NOT_FOUND');
    return order;
  },

  // ---- admin
  listAll: async () => withItems(await query('SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 200')),

  /** Cancelling returns the products to stock. A finished order cannot be reopened. */
  updateStatus: (orderNumber, status) => transaction(async (connection) => {
    const [order] = await query('SELECT id, status FROM orders WHERE order_number = ? FOR UPDATE', [orderNumber], connection);
    if (!order) throw errors.notFound('ORDER_NOT_FOUND');
    if (order.status === status) return;
    if (['cancelled', 'delivered'].includes(order.status)) {
      throw new AppError(409, 'ORDER_CLOSED', 'Delivered and cancelled orders cannot be changed.');
    }
    if (status === 'cancelled') {
      const items = await query('SELECT product_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id', [order.id], connection);
      for (const item of items) {
        await query('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?', [item.quantity, item.product_id], connection);
      }
    }
    await query('UPDATE orders SET status = ? WHERE id = ?', [status, order.id], connection);
  }),
};
