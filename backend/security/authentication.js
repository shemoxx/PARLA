'use strict';
const users = require('../models/userModel');
const { errors } = require('./errors');
const { ABSOLUTE_LIMIT_MS, sessionCookieName, cookieOptions } = require('./securityConfig');

const promisify = (session, method) => new Promise((resolve, reject) => {
  session[method]((error) => (error ? reject(error) : resolve()));
});

/** Starts a logged-in session with a brand new id (stops session fixation). */
async function startSession(req, userId) {
  const { pendingAssessment } = req.session;
  await promisify(req.session, 'regenerate');
  req.session.userId = userId;
  req.session.startedAt = Date.now();
  if (pendingAssessment) req.session.pendingAssessment = pendingAssessment;
}

async function endSession(req, res) {
  await promisify(req.session, 'destroy');
  res.clearCookie(sessionCookieName, cookieOptions);
}

/** Loads the account behind the session on every request, straight from MySQL. */
async function loadUser(req, res, next) {
  if (!req.session?.userId) return next();
  const user = Date.now() - req.session.startedAt < ABSOLUTE_LIMIT_MS && await users.findById(req.session.userId);
  if (user) req.user = user;
  else await endSession(req, res);
  return next();
}

function requireLogin(req, res, next) {
  next(req.user ? undefined : errors.loginRequired());
}

module.exports = { startSession, endSession, loadUser, requireLogin };
