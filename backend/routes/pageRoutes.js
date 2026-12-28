'use strict';
// Clean addresses for the HTML pages. Private pages are guarded here, on the
// server, before any HTML is sent.
const path = require('path');
const router = require('express').Router();

const FRONTEND = path.join(__dirname, '..', '..', 'frontend');
const page = (name) => path.join(FRONTEND, name === 'index' ? 'index.html' : `pages/${name}.html`);
const send = (name) => (req, res) => res.sendFile(page(name));

const PUBLIC = {
  '/': 'index', '/categories': 'categories', '/products': 'products', '/products/:id': 'product', '/offers': 'offers',
  '/beauty-tips': 'beauty-tips', '/reviews': 'reviews',
};
const PRIVATE = {
  '/account': 'account', '/cart': 'cart', '/wishlist': 'wishlist', '/checkout': 'checkout', '/order-confirmation/:orderNumber': 'order-confirmation',
};

function loggedInOnly(req, res, next) {
  if (req.user) return next();
  return res.redirect(302, `/login?next=${encodeURIComponent(req.path)}`);
}
const guestsOnly = (req, res, next) => (req.user ? res.redirect(302, '/account') : next());

for (const [address, name] of Object.entries(PUBLIC)) router.get(address, send(name));
for (const [address, name] of Object.entries(PRIVATE)) router.get(address, loggedInOnly, send(name));
router.get('/login', guestsOnly, send('login'));
router.get('/register', guestsOnly, send('register'));
router.get('/admin', loggedInOnly, (req, res, next) => (req.user.role === 'admin' ? send('admin')(req, res) : next()));

module.exports = { router, FRONTEND, page };
