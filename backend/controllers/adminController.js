'use strict';
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const admin = require('../models/adminModel');
const orders = require('../models/orderModel');
const { input, idParam } = require('../security/validation');
const { errors } = require('../security/errors');
const logger = require('../security/logger');

const UPLOADS = path.join(__dirname, '..', '..', 'frontend', 'assets', 'images', 'products', 'uploads');
const IMAGE_PATH = /^\/assets\/images\/products\/(?:olivane|luneva|velmora|uploads)\/[a-z0-9-]+\.(?:webp|jpg|png)$/;

/** Decides by the file's first bytes, not by its name or claimed type. */
function imageType(bytes) {
  if (bytes.length > 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  return null;
}

function readProduct(body) {
  return input(body)
    .text('nameEn', { min: 2, max: 150 }).text('nameAr', { min: 2, max: 150 })
    .text('descriptionEn', { min: 10, max: 2000, multiline: true }).text('descriptionAr', { min: 10, max: 2000, multiline: true })
    .integer('brandId').integer('subcategoryId')
    .text('size', { max: 30, optional: true })
    .money('price', { min: 0.01 })
    .integer('discount', { min: 0, max: 90, optional: true, fallback: 0 })
    .integer('stock', { min: 0, max: 100000 })
    .choice('status', ['active', 'inactive']).boolean('featured')
    .text('image', { max: 255, pattern: IMAGE_PATH, code: 'IMAGE_REQUIRED' });
}

module.exports = {
  products: async (req, res) => res.json({ products: await admin.listProducts(), ...await admin.options() }),

  async createProduct(req, res) {
    const id = await admin.createProduct(readProduct(req.body).done());
    logger.security('product_created', req, { productId: id });
    res.status(201).json({ id });
  },

  async updateProduct(req, res) {
    const id = idParam(req);
    const { previousStock, ...product } = readProduct(req.body).integer('previousStock', { min: 0 }).done();
    await admin.updateProduct(id, product, previousStock);
    logger.security('product_updated', req, { productId: id });
    res.json({ id });
  },

  async uploadImage(req, res) {
    const type = Buffer.isBuffer(req.body) && imageType(req.body);
    if (!type) throw errors.validation({ image: 'IMAGE_INVALID' });
    const name = `${crypto.randomUUID()}.${type}`;
    await fs.writeFile(path.join(UPLOADS, name), req.body, { flag: 'wx', mode: 0o644 });
    logger.security('image_uploaded', req, { name });
    res.status(201).json({ image: `/assets/images/products/uploads/${name}` });
  },

  orders: async (req, res) => res.json({ orders: await orders.listAll() }),

  async updateOrder(req, res) {
    const { orderNumber } = input(req.params).text('orderNumber', { max: 24, pattern: /^PRL-[A-Z0-9-]+$/ }).done();
    const { status } = input(req.body).choice('status', ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']).done();
    await orders.updateStatus(orderNumber, status);
    logger.security('order_status_changed', req, { orderNumber, status });
    res.json({ orders: await orders.listAll() });
  },
};
