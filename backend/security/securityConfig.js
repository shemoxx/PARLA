'use strict';
const helmet = require('helmet');
const session = require('express-session');
const config = require('../config/env');
const MySqlSessionStore = require('./sessionStore');
const logger = require('./logger');

const IDLE_LIMIT_MS = 2 * 60 * 60 * 1000;      // logged out after 2 idle hours
const ABSOLUTE_LIMIT_MS = 12 * 60 * 60 * 1000; // and after 12 hours in any case

// No inline scripts or styles anywhere, and nothing loaded from other sites.
const headers = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      manifestSrc: ["'self'"],
      formAction: ["'self'"],
      baseUri: ["'none'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      ...(config.isProduction ? { upgradeInsecureRequests: [] } : {}),
    },
  },
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'same-origin' },
  hsts: config.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
});

const sessionCookieName = config.isProduction ? '__Host-parla.sid' : 'parla.sid';
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.isProduction, path: '/' };

const sessions = () => session({
  name: sessionCookieName,
  secret: config.sessionSecret,
  store: new MySqlSessionStore(),
  resave: false,
  saveUninitialized: false, // visitors get no cookie until one is needed
  rolling: true,
  cookie: { ...cookieOptions, maxAge: IDLE_LIMIT_MS },
});

/** Same-origin by default. Other sites get no access unless listed in .env. */
function cors(req, res, next) {
  const origin = req.get('origin');
  if (!origin || isOwnOrigin(req, origin)) return next();
  if (!config.allowedOrigins.includes(origin)) {
    logger.security('origin_rejected', req);
    return res.status(403).json({ error: { code: 'ORIGIN_NOT_ALLOWED', message: 'This origin is not allowed.' } });
  }
  res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' });
  if (req.method === 'OPTIONS') {
    res.set({
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE',
      'Access-Control-Allow-Headers': 'Content-Type,X-CSRF-Token',
    });
    return res.sendStatus(204);
  }
  return next();
}

function isOwnOrigin(req, origin) {
  try {
    return new URL(origin).host === req.get('host');
  } catch {
    return false;
  }
}

module.exports = { headers, sessions, cors, sessionCookieName, cookieOptions, ABSOLUTE_LIMIT_MS };
