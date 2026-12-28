'use strict';
// One JSON line per event. Never pass passwords, tokens, names, emails,
// addresses or assessment answers to this module.
const crypto = require('crypto');
const { sessionSecret } = require('../config/env');

const write = (level, event, details) => {
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...details });
  (level === 'error' ? console.error : console.log)(line);
};

/** A stable fingerprint, so repeated attacks can be linked without storing the address. */
const ipFingerprint = (req) =>
  crypto.createHmac('sha256', sessionSecret).update(req.ip || '').digest('hex').slice(0, 12);

module.exports = {
  info: (event, details) => write('info', event, details),
  error: (event, details) => write('error', event, details),
  security: (event, req, details) => write('security', event, {
    ip: ipFingerprint(req), userId: req.user?.id, method: req.method, path: req.path, ...details,
  }),
};
