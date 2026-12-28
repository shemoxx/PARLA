'use strict';
// Runs the real application against a separate, throw-away database called
// parla_test. The store's own database is never touched.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const { MYSQL_ADMIN_HOST = '127.0.0.1', MYSQL_ADMIN_PORT = '3306', MYSQL_ADMIN_USER = 'root', MYSQL_ADMIN_PASSWORD = '', MYSQL_ADMIN_SOCKET } = process.env;
const DB = 'parla_test';
const APP_PASSWORD = require('crypto').randomBytes(18).toString('base64url');

Object.assign(process.env, {
  NODE_ENV: 'test', DB_HOST: MYSQL_ADMIN_HOST, DB_PORT: MYSQL_ADMIN_PORT, DB_NAME: DB, DB_USER: 'parla_test_app', DB_PASSWORD: APP_PASSWORD, DB_SSL: 'false',
  SESSION_SECRET: 'only-for-tests-only-for-tests-only-for-tests', REGISTER_LIMIT_PER_HOUR: '1000', CURRENCY: 'USD', TRUST_PROXY: '0', ALLOWED_ORIGINS: 'https://partner.example',
});

const sql = (name) => fs.readFileSync(path.join(__dirname, '..', '..', 'database', name), 'utf8').replaceAll('parla_db', DB).replaceAll('parla_app', 'parla_test_app');

let admin;
let server;
let base;

async function start() {
  admin = await mysql.createConnection({
    ...(MYSQL_ADMIN_SOCKET ? { socketPath: MYSQL_ADMIN_SOCKET } : { host: MYSQL_ADMIN_HOST, port: Number(MYSQL_ADMIN_PORT) }),
    user: MYSQL_ADMIN_USER, password: MYSQL_ADMIN_PASSWORD, multipleStatements: true, decimalNumbers: true, timezone: 'Z',
    allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', '::1'].includes(MYSQL_ADMIN_HOST),
  });
  await admin.query(`DROP DATABASE IF EXISTS ${DB}`);
  await admin.query(sql('parla_db.sql'));
  await admin.query(sql('app_user.sql').replaceAll('__APP_PASSWORD__', APP_PASSWORD));
  const app = require('../app');
  server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${server.address().port}`;
}

async function stop() {
  server.closeAllConnections();
  await new Promise((resolve) => { server.close(resolve); });
  await require('../config/db').pool.end();
  await admin.query(`DROP DATABASE ${DB}; DROP USER 'parla_test_app'@'localhost'`);
  await admin.end();
}

const db = async (text, params) => (await admin.query(text.replaceAll('{db}', DB), params))[0];

/** A browser without a screen: keeps its cookie and sends the CSRF token. */
class Visitor {
  cookie = '';

  token = null;

  async request(method, url, body, headers = {}) {
    if (method !== 'GET' && !this.token && headers['X-CSRF-Token'] === undefined) this.token = (await this.request('GET', '/api/auth/csrf')).data.csrfToken;
    const isText = typeof body === 'string' || Buffer.isBuffer(body);
    const response = await fetch(base + url, {
      method, redirect: 'manual',
      headers: {
        ...(this.cookie ? { Cookie: this.cookie } : {}), ...(method !== 'GET' && this.token ? { 'X-CSRF-Token': this.token } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers,
      },
      body: body === undefined || isText ? body : JSON.stringify(body),
    });
    const [set] = response.headers.getSetCookie();
    if (set) { this.setCookie = set; this.cookie = set.split(';')[0]; }
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* a page, not JSON */ }
    return { status: response.status, data, text, headers: response.headers, code: data?.error?.code, fields: data?.error?.fields };
  }

  get(url, headers) { return this.request('GET', url, undefined, headers); }

  post(url, body, headers) { return this.request('POST', url, body, headers); }

  put(url, body) { return this.request('PUT', url, body); }

  patch(url, body) { return this.request('PATCH', url, body); }

  delete(url) { return this.request('DELETE', url); }

  async login(email, password = PASSWORD) {
    const answer = await this.post('/api/auth/login', { email, password });
    if (answer.data?.csrfToken) this.token = answer.data.csrfToken;
    return answer;
  }
}

const PASSWORD = 'Sunny-Morning-42';
let counter = 0;
async function newCustomer(name = 'Test Customer') {
  counter += 1;
  const visitor = new Visitor();
  visitor.email = `customer${counter}@example.com`;
  await visitor.post('/api/auth/register', { fullName: name, email: visitor.email, password: PASSWORD, confirmPassword: PASSWORD });
  await visitor.login(visitor.email);
  return visitor;
}

const ADDRESS = { fullName: 'Test Customer', email: 'delivery@example.com', phone: '0790000000', address: '12 Garden Street', city: 'Amman' };

module.exports = { start, stop, db, Visitor, newCustomer, PASSWORD, ADDRESS, base: () => base };
