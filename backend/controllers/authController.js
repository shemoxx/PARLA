'use strict';
const users = require('../models/userModel');
const cart = require('../models/cartModel');
const wishlist = require('../models/wishlistModel');
const { currency } = require('../config/env');
const { input } = require('../security/validation');
const { AppError, errors } = require('../security/errors');
const { hashPassword, verifyPassword } = require('../security/passwords');
const { startSession, endSession } = require('../security/authentication');
const { issueToken } = require('../security/csrfProtection');
const logger = require('../security/logger');

const emailTaken = () => new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', { fields: { email: 'EMAIL_TAKEN' } });

module.exports = {
  csrf: (req, res) => res.json({ csrfToken: issueToken(req) }),

  /** Everything the page header needs. Guests get user: null, not an error. */
  async me(req, res) {
    if (!req.user) return res.json({ user: null, cartCount: 0, wishlist: [], currency });
    const [cartCount, wishlistIds] = await Promise.all([cart.count(req.user.id), wishlist.ids(req.user.id)]);
    return res.json({ user: users.present(req.user), cartCount, wishlist: wishlistIds, currency });
  },

  async register(req, res) {
    const reader = input(req.body).text('fullName', { min: 2, max: 100, pattern: /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u, code: 'NAME_INVALID' }).email();
    const { fullName = '', email = '' } = reader.values;
    reader.newPassword('password', { avoid: [email.split('@')[0], ...fullName.split(' ')] });
    if (typeof req.body?.confirmPassword !== 'string' || !req.body.confirmPassword) reader.fail('confirmPassword', 'REQUIRED');
    else if (req.body.confirmPassword !== req.body.password) reader.fail('confirmPassword', 'PASSWORD_MISMATCH');
    const values = reader.done();

    const passwordHash = await hashPassword(values.password);
    try {
      await users.create({ fullName: values.fullName, email: values.email, passwordHash });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') throw emailTaken(); // the unique key decides, so two requests cannot both win
      throw error;
    }
    logger.security('account_created', req);
    res.status(201).json({ message: 'Account created. You can log in now.' });
  },

  async login(req, res) {
    const { email } = input(req.body).email().done();
    const password = req.body.password;
    if (typeof password !== 'string' || !password) throw errors.validation({ password: 'REQUIRED' });

    const account = await users.findForLogin(email);
    const correct = password.length <= 200 && await verifyPassword(password, account?.password_hash);
    if (!account || !correct) {
      logger.security('login_failed', req);
      throw new AppError(401, 'LOGIN_FAILED', 'Email or password is incorrect.');
    }
    await startSession(req, account.id);
    const csrfToken = issueToken(req);
    logger.security('login_succeeded', req, { userId: account.id });
    res.json({ user: users.present(await users.findById(account.id)), csrfToken });
  },

  async logout(req, res) {
    logger.security('logout', req);
    await endSession(req, res);
    res.json({ message: 'You are logged out.' });
  },

  async updateProfile(req, res) {
    const values = input(req.body)
      .text('fullName', { min: 2, max: 100, pattern: /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u, code: 'NAME_INVALID' })
      .phone('phone', { optional: true })
      .text('address', { min: 5, max: 255, optional: true })
      .text('city', { min: 2, max: 80, optional: true })
      .done();
    await users.updateProfile(req.user.id, values);
    res.json({ user: users.present(await users.findById(req.user.id)) });
  },
};
