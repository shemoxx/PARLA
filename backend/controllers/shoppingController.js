'use strict';
// Cart, wishlist and orders. Every call passes req.user.id from the session;
// a customer id in the request itself is never read.
const cart = require('../models/cartModel');
const wishlist = require('../models/wishlistModel');
const orders = require('../models/orderModel');
const { input, idParam } = require('../security/validation');
const logger = require('../security/logger');

const sendCart = async (req, res, status = 200) => res.status(status).json({ cart: await cart.get(req.user.id) });
const sendWishlist = async (req, res) => res.json({ products: await wishlist.list(req.user.id) });
const orderNumber = (req) => input(req.params).text('orderNumber', { max: 24, pattern: /^PRL-[A-Z0-9-]+$/ }).done().orderNumber;

module.exports = {
  getCart: (req, res) => sendCart(req, res),

  async addToCart(req, res) {
    const { productId, quantity } = input(req.body).integer('productId').integer('quantity', { max: 99, optional: true, fallback: 1 }).done();
    await cart.add(req.user.id, productId, quantity);
    await sendCart(req, res, 201);
  },

  async updateCartItem(req, res) {
    const { quantity } = input(req.body).integer('quantity', { max: 99 }).done();
    await cart.setQuantity(req.user.id, idParam(req), quantity);
    await sendCart(req, res);
  },

  async removeCartItem(req, res) {
    await cart.remove(req.user.id, idParam(req));
    await sendCart(req, res);
  },

  getWishlist: (req, res) => sendWishlist(req, res),

  async addToWishlist(req, res) {
    await wishlist.add(req.user.id, input(req.body).integer('productId').done().productId);
    res.status(201).json({ wishlist: await wishlist.ids(req.user.id) });
  },

  async removeFromWishlist(req, res) {
    await wishlist.remove(req.user.id, idParam(req, 'productId'));
    res.json({ wishlist: await wishlist.ids(req.user.id) });
  },

  async moveToCart(req, res) {
    const productId = idParam(req, 'productId');
    await cart.add(req.user.id, productId, 1);
    await wishlist.remove(req.user.id, productId);
    res.json({ wishlist: await wishlist.ids(req.user.id), cart: await cart.get(req.user.id) });
  },

  listOrders: async (req, res) => res.json({ orders: await orders.listForUser(req.user.id) }),
  getOrder: async (req, res) => res.json({ order: await orders.findForUser(req.user.id, orderNumber(req)) }),

  async placeOrder(req, res) {
    const { expectedTotal, ...details } = input(req.body)
      .text('fullName', { min: 2, max: 100 })
      .email()
      .phone('phone')
      .text('address', { min: 5, max: 255 })
      .text('city', { min: 2, max: 80 })
      .text('notes', { max: 500, optional: true, multiline: true })
      .money('expectedTotal', { max: 99999999 })
      .done();
    const number = await orders.place(req.user.id, details, expectedTotal);
    logger.info('order_placed', { orderNumber: number });
    res.status(201).json({ order: await orders.findForUser(req.user.id, number) });
  },
};
