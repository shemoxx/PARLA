'use strict';
const path = require('path');
const express = require('express');
const compression = require('compression');
const config = require('./config/env');
const { headers, sessions, cors } = require('./security/securityConfig');
const { loadUser } = require('./security/authentication');
const { verifyToken } = require('./security/csrfProtection');
const limits = require('./security/rateLimiter');
const { router: pages, FRONTEND } = require('./routes/pageRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.set('query parser', 'simple');
app.use(headers, compression());

// Only these three folders are public. Everything else, .env, SQL files and
// backend code included, cannot be reached from a browser.
const files = (maxAge) => ({ index: false, dotfiles: 'deny', fallthrough: false, maxAge });
app.use('/assets', express.static(path.join(FRONTEND, 'assets'), files('7d')));
app.use('/css', express.static(path.join(FRONTEND, 'css'), files(0)));
app.use('/js', express.static(path.join(FRONTEND, 'js'), files(0)));
app.get('/favicon.ico', (req, res) => res.redirect(301, '/assets/icons/favicon.svg'));

app.use('/api', limits.api, cors, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use(sessions(), loadUser);

app.use('/api', verifyToken, express.json({ limit: '20kb' }));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api', require('./routes/catalogueRoutes'), require('./routes/communityRoutes'), require('./routes/shoppingRoutes'));

app.use((req, res, next) => { res.set('Cache-Control', 'no-cache'); next(); }, pages);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
