'use strict';
const router = require('express').Router();
const shopping = require('../controllers/shoppingController');
const { requireLogin } = require('../security/authentication');

router.use(['/cart', '/wishlist', '/orders'], requireLogin);

router.get('/cart', shopping.getCart);
router.post('/cart', shopping.addToCart);
router.patch('/cart/:id', shopping.updateCartItem);
router.delete('/cart/:id', shopping.removeCartItem);

router.get('/wishlist', shopping.getWishlist);
router.post('/wishlist', shopping.addToWishlist);
router.delete('/wishlist/:productId', shopping.removeFromWishlist);
router.post('/wishlist/:productId/move-to-cart', shopping.moveToCart);

router.get('/orders', shopping.listOrders);
router.post('/orders', shopping.placeOrder);
router.get('/orders/:orderNumber', shopping.getOrder);

module.exports = router;
