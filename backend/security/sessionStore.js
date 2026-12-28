'use strict';
// Keeps sessions in MySQL. Only a SHA-256 of each session id is stored, so a
// copy of the table cannot be used to take over someone's session.
const crypto = require('crypto');
const { Store } = require('express-session');
const { query } = require('../config/db');
const logger = require('./logger');

const digest = (id) => crypto.createHash('sha256').update(id).digest('hex');
const expiry = (session) => new Date(session.cookie?.expires || Date.now() + 2 * 60 * 60 * 1000);
const settle = (promise, callback) => promise.then((value) => callback?.(null, value), (error) => callback?.(error));

class MySqlSessionStore extends Store {
  constructor() {
    super();
    this.timer = setInterval(() => {
      query('DELETE FROM sessions WHERE expires_at < NOW()')
        .catch((error) => logger.error('session_cleanup_failed', { reason: error.code }));
    }, 15 * 60 * 1000);
    this.timer.unref();
  }

  get(id, callback) {
    settle(query('SELECT data FROM sessions WHERE session_id = ? AND expires_at > NOW()', [digest(id)])
      .then(([row]) => {
        if (!row) return null;
        return typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
      }), callback);
  }

  set(id, session, callback) {
    settle(query(
      `INSERT INTO sessions (session_id, expires_at, data) VALUES (?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE expires_at = new.expires_at, data = new.data`,
      [digest(id), expiry(session), JSON.stringify(session)],
    ).then(() => undefined), callback);
  }

  touch(id, session, callback) {
    settle(query('UPDATE sessions SET expires_at = ? WHERE session_id = ?', [expiry(session), digest(id)])
      .then(() => undefined), callback);
  }

  destroy(id, callback) {
    settle(query('DELETE FROM sessions WHERE session_id = ?', [digest(id)]).then(() => undefined), callback);
  }
}

module.exports = MySqlSessionStore;
