'use strict';
// Counters are kept in memory, which suits a single Node.js process.
const crypto = require('crypto');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { registerLimitPerHour } = require('../config/env');
const logger = require('./logger');

const MINUTE = 60 * 1000;

const limiter = (event, options) => rateLimit({
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res) => {
    logger.security(event, req);
    res.status(429).json({ error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many attempts. Please wait a few minutes and try again.' } });
  },
  ...options,
});

const emailKey = (req) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return crypto.createHash('sha256').update(email).digest('hex').slice(0, 24);
};

module.exports = {
  api: limiter('api_rate_limited', { windowMs: 5 * MINUTE, limit: 1500 }),
  // Only failed logins count. One limit per account and visitor, one per visitor.
  loginPerAccount: limiter('login_rate_limited', {
    windowMs: 15 * MINUTE, limit: 6, skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${emailKey(req)}`,
  }),
  loginPerVisitor: limiter('login_rate_limited', { windowMs: 15 * MINUTE, limit: 30, skipSuccessfulRequests: true }),
  register: limiter('register_rate_limited', { windowMs: 60 * MINUTE, limit: registerLimitPerHour, skipFailedRequests: true }),
  registerAttempts: limiter('register_rate_limited', { windowMs: 60 * MINUTE, limit: registerLimitPerHour * 5 }),
  writes: limiter('write_rate_limited', { windowMs: 60 * MINUTE, limit: 60 }),
};
