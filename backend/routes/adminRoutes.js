'use strict';
const express = require('express');
const admin = require('../controllers/adminController');
const { requireAdmin } = require('../security/authorization');

const router = express.Router();
router.use(requireAdmin);

router.get('/products', admin.products);
router.post('/products', admin.createProduct);
router.put('/products/:id', admin.updateProduct);
router.post('/images', express.raw({ type: ['image/webp', 'image/jpeg', 'image/png'], limit: '4mb' }), admin.uploadImage);
router.get('/orders', admin.orders);
router.patch('/orders/:orderNumber', admin.updateOrder);

module.exports = router;
