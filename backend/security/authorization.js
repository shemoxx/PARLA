'use strict';
// Record ownership is enforced inside the SQL itself: every query on private
// records includes "user_id = ?" with the id from the session. A record that
// belongs to someone else therefore looks exactly like one that does not exist.
const { errors } = require('./errors');
const logger = require('./logger');

function requireAdmin(req, res, next) {
  if (!req.user) return next(errors.loginRequired());
  if (req.user.role !== 'admin') {
    logger.security('admin_access_denied', req);
    return next(errors.forbidden());
  }
  return next();
}

module.exports = { requireAdmin };
