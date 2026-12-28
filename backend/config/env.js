'use strict';
// Reads backend/.env once and refuses to start with missing or weak settings.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const problems = [];

function required(name) {
  const value = (process.env[name] || '').trim();
  if (!value || value.startsWith('replace_with')) problems.push(`${name} is missing`);
  return value;
}

function integer(name, fallback) {
  const raw = (process.env[name] || '').trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) problems.push(`${name} must be a whole number`);
  return value;
}

const config = {
  isProduction: process.env.NODE_ENV === 'production',
  port: integer('PORT', 3000),
  currency: (process.env.CURRENCY || 'USD').trim().toUpperCase(),
  trustProxy: integer('TRUST_PROXY', 0),
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  registerLimitPerHour: integer('REGISTER_LIMIT_PER_HOUR', 10),
  sessionSecret: required('SESSION_SECRET'),
  db: {
    host: required('DB_HOST'),
    port: integer('DB_PORT', 3306),
    name: required('DB_NAME'),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
    ssl: process.env.DB_SSL === 'true',
  },
};

if (config.sessionSecret && config.sessionSecret.length < 32) problems.push('SESSION_SECRET must be at least 32 characters');
if (config.db.user.toLowerCase() === 'root') problems.push('DB_USER must not be root: use the limited parla_app user');
if (!/^[A-Z]{3}$/.test(config.currency)) problems.push('CURRENCY must be a three-letter code such as USD');

if (problems.length) {
  console.error('\nPARLA cannot start. Check backend/.env:\n  - ' + problems.join('\n  - ') +
    '\n\nRun "npm run setup" in the backend folder to create it.\n');
  process.exit(1);
}

module.exports = Object.freeze(config);
