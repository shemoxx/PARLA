'use strict';
// Synchronizer token: the page asks for a token, which lives in the session,
// and sends it back in a header with every change. Another website can neither
// read the token nor set the header.
const crypto = require('crypto');
const { AppError } = require('./errors');
const logger = require('./logger');

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

function issueToken(req) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

function matches(expected, received) {
  if (typeof expected !== 'string' || typeof received !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyToken(req, res, next) {
  if (SAFE.has(req.method) || matches(req.session?.csrfToken, req.get('x-csrf-token'))) return next();
  logger.security('csrf_rejected', req);
  return next(new AppError(403, 'CSRF_INVALID', 'Your session has changed. Please try again.'));
}

module.exports = { issueToken, verifyToken };
