'use strict';
const router = require('express').Router();
const auth = require('../controllers/authController');
const limits = require('../security/rateLimiter');
const { requireLogin } = require('../security/authentication');

router.get('/csrf', auth.csrf);
router.get('/me', auth.me);
router.put('/me', requireLogin, auth.updateProfile);
router.post('/register', limits.registerAttempts, limits.register, auth.register);
router.post('/login', limits.loginPerVisitor, limits.loginPerAccount, auth.login);
router.post('/logout', auth.logout);

module.exports = router;
