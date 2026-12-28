'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { start, stop, db, Visitor, newCustomer, PASSWORD, ADDRESS } = require('./helper');

before(start);
after(stop);

test('visitors cannot use any protected endpoint', async () => {
  const guest = new Visitor();
  const calls = [['GET', '/cart'], ['POST', '/cart'], ['PATCH', '/cart/1'], ['DELETE', '/cart/1'], ['GET', '/wishlist'], ['POST', '/wishlist'], ['DELETE', '/wishlist/1'], ['POST', '/wishlist/1/move-to-cart'],
    ['GET', '/orders'], ['POST', '/orders'], ['GET', '/orders/PRL-SAMPLE-0001'], ['POST', '/reviews'], ['DELETE', '/reviews/1'], ['GET', '/beauty-assessment'], ['POST', '/beauty-assessment'], ['PUT', '/auth/me'],
    ['GET', '/admin/products'], ['POST', '/admin/products'], ['PUT', '/admin/products/1'], ['POST', '/admin/images'], ['GET', '/admin/orders'], ['PATCH', '/admin/orders/PRL-SAMPLE-0001']];
  for (const [method, path] of calls) {
    const answer = await guest.request(method, `/api${path}`, method === 'GET' ? undefined : {});
    assert.deepEqual([answer.status, answer.code], [401, 'LOGIN_REQUIRED'], `${method} ${path}`);
  }
  for (const page of ['/account', '/cart', '/wishlist', '/checkout', '/order-confirmation/PRL-1', '/admin']) {
    const answer = await guest.get(page);
    assert.equal(answer.status, 302);
    assert.equal(answer.headers.get('location'), `/login?next=${encodeURIComponent(page)}`);
  }
});

test('customers cannot reach each other, or the store management', async () => {
  const [anna, eve] = [await newCustomer('Anna A'), await newCustomer('Eve E')];
  const { cart } = (await anna.post('/api/cart', { productId: 1, quantity: 2 })).data;
  await anna.post('/api/wishlist', { productId: 2 });
  await anna.post('/api/beauty-assessment', { answers: [11, 21, 32, 41, 51, 67] });
  const line = cart.items[0].id;
  assert.equal((await eve.patch(`/api/cart/${line}`, { quantity: 9 })).status, 404);
  assert.equal((await eve.delete(`/api/cart/${line}`)).status, 404);
  assert.equal((await anna.get('/api/cart')).data.cart.items[0].quantity, 2);
  const { order } = (await anna.post('/api/orders', { ...ADDRESS, expectedTotal: 32, userId: 1, status: 'delivered', total: 1 })).data;
  assert.equal(order.status, 'pending');
  assert.equal((await eve.get(`/api/orders/${order.orderNumber}`)).status, 404);
  assert.deepEqual((await eve.get('/api/orders?userId=1&user_id=1')).data.orders, []);
  assert.deepEqual((await eve.get('/api/wishlist')).data.products, []);
  assert.equal((await eve.get('/api/beauty-assessment')).data.latest, null);
  assert.deepEqual([(await eve.get('/api/admin/orders')).status, (await eve.get('/admin')).status], [403, 404]);
  assert.equal((await eve.put('/api/admin/products/1', { price: 0.01 })).status, 403);
});

test('prices, totals and roles in a request are ignored', async () => {
  const eve = await newCustomer();
  const { cart } = (await eve.post('/api/cart', { productId: 30, quantity: 1, price: 0.01, finalPrice: 0.01 })).data;
  assert.equal(cart.total, 25.6);
  assert.equal((await eve.post('/api/orders', { ...ADDRESS, expectedTotal: 0.01 })).code, 'PRICE_CHANGED');
  const visitor = new Visitor();
  await visitor.post('/api/auth/register', { fullName: 'Role Player', email: 'role@example.com', password: PASSWORD, confirmPassword: PASSWORD, role: 'admin', is_admin: true });
  assert.equal((await visitor.login('role@example.com')).data.user.isAdmin, false);
});

test('SQL injection attempts are treated as plain text', async () => {
  const guest = new Visitor();
  const attacks = ["' OR '1'='1", "'; DROP TABLE users; --", '" OR ""="', "%' UNION SELECT password_hash FROM users -- ", '1) OR (1=1', "\\' OR 1=1 -- "];
  for (const attack of attacks) {
    const q = encodeURIComponent(attack);
    const search = await guest.get(`/api/products?q=${q}`);
    assert.deepEqual([search.status, search.data.total], [200, 0], attack);
    for (const url of [`/api/products?category=${q}`, `/api/products?sort=${q}`, `/api/products?minPrice=${q}`, `/api/products?page=${q}`, `/api/products/${q}`, `/api/reviews?productId=${q}`]) {
      assert.equal((await guest.get(url)).status, 400, url);
    }
    assert.equal((await new Visitor().login(`a${attack}@example.com`, attack)).status, 400);
  }
  assert.equal((await guest.get('/api/products?q[]=a&q[$ne]=1')).status, 200);
  const [{ n }] = await db('SELECT COUNT(*) AS n FROM {db}.users');
  assert.ok(n >= 6);
});

test('CSRF: changes need the token, from this site', async () => {
  const customer = await newCustomer();
  const forged = await customer.post('/api/cart', { productId: 1 }, { 'X-CSRF-Token': '' });
  assert.deepEqual([forged.status, forged.code], [403, 'CSRF_INVALID']);
  assert.equal((await customer.post('/api/cart', { productId: 1 }, { 'X-CSRF-Token': 'a'.repeat(64) })).code, 'CSRF_INVALID');
  assert.equal((await customer.post('/api/cart', { productId: 1 }, { Origin: 'https://evil.example' })).code, 'ORIGIN_NOT_ALLOWED');
  const stranger = await new Visitor().get('/api/products', { Origin: 'https://evil.example' });
  assert.equal(stranger.headers.get('access-control-allow-origin'), null);
  const partner = await new Visitor().get('/api/products?limit=1', { Origin: 'https://partner.example' });
  assert.equal(partner.headers.get('access-control-allow-origin'), 'https://partner.example');
  assert.equal((await customer.get('/api/cart')).data.cart.count, 0);
});

test('sessions: new id at login, safe cookie, hashed in the database, gone after logout', async () => {
  const visitor = new Visitor();
  await visitor.get('/api/products?limit=1');
  assert.equal(visitor.cookie, '', 'just looking around sets no cookie');
  await visitor.post('/api/auth/register', { fullName: 'Session Tester', email: 'session@example.com', password: PASSWORD, confirmPassword: PASSWORD });
  const old = visitor.cookie;
  await visitor.login('session@example.com');
  assert.notEqual(visitor.cookie, old);
  assert.match(visitor.setCookie, /HttpOnly/);
  assert.match(visitor.setCookie, /SameSite=Lax/);
  const fixated = new Visitor();
  fixated.cookie = old;
  assert.equal((await fixated.get('/api/auth/me')).data.user, null);
  const id = decodeURIComponent(visitor.cookie.split('=')[1]).slice(2).split('.')[0];
  assert.equal((await db('SELECT COUNT(*) AS n FROM {db}.sessions WHERE session_id = ?', [id]))[0].n, 0);
  const stolen = visitor.cookie;
  assert.equal((await visitor.post('/api/auth/logout')).status, 200);
  visitor.cookie = stolen;
  assert.equal((await visitor.get('/api/cart')).status, 401);
});

test('sessions: end after 12 hours even when used all the time', async () => {
  const customer = await newCustomer();
  await db("UPDATE {db}.sessions SET data = JSON_SET(data, '$.startedAt', ?)", [Date.now() - 13 * 3600 * 1000]);
  assert.equal((await customer.get('/api/cart')).status, 401);
});

test('responses never contain password hashes or internal ids of customers', async () => {
  const customer = await newCustomer();
  await customer.post('/api/reviews', { productId: 7, rating: 5, comment: 'Lovely and rich texture.' });
  for (const url of ['/api/auth/me', '/api/reviews?limit=48', '/api/home', '/api/orders', '/api/products?limit=48']) {
    const { text } = await customer.get(url);
    assert.doesNotMatch(text, /\$2[aby]\$|password|user_?id|session/i, url);
    if (url !== '/api/auth/me') assert.doesNotMatch(text, /@example\.com/, url);
  }
});

test('errors reveal nothing about the inside of the application', async () => {
  const guest = new Visitor();
  const broken = await guest.post('/api/auth/login', '{"email": ');
  assert.deepEqual([broken.status, broken.code], [400, 'BAD_REQUEST']);
  assert.equal((await guest.post('/api/newsletter', { email: 'x'.repeat(30000) })).status, 413);
  assert.equal((await guest.get('/api/nothing')).code, 'NOT_FOUND');
  for (const body of ['[]', 'null', '"text"', '{"__proto__":{"role":"admin"}}']) assert.equal((await guest.post('/api/newsletter', body)).status, 400);
  for (const { text } of [broken, await guest.get('/api/products/%E0%A4%A'), await guest.get('/products/%')]) assert.doesNotMatch(text, /node_modules|\/home|at .*\.js|SELECT|mysql/i);
});

test('private files cannot be downloaded', async () => {
  const guest = new Visitor();
  for (const path of ['/.env', '/backend/.env', '/.env.example', '/server.js', '/package.json', '/database/parla_db.sql', '/.git/config', '/assets/%2e%2e/%2e%2e/backend/.env', '/js/..%2f..%2fbackend%2f.env', '/pages/account.html']) {
    const answer = await guest.get(path);
    assert.equal(answer.status, 404, path);
    assert.doesNotMatch(answer.text, /DB_PASSWORD|SESSION_SECRET|CREATE TABLE/);
  }
});

test('security headers are present on pages and API answers', async () => {
  const guest = new Visitor();
  for (const url of ['/', '/api/products?limit=1']) {
    const { headers } = await guest.get(url);
    const policy = headers.get('content-security-policy');
    assert.match(policy, /default-src 'none'/);
    assert.match(policy, /script-src 'self'(;|$)/);
    assert.match(policy, /frame-ancestors 'none'/);
    assert.doesNotMatch(policy, /unsafe/);
    assert.equal(headers.get('x-frame-options'), 'DENY');
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headers.get('x-powered-by'), null);
  }
});

test('the website\'s MySQL user cannot change the schema or delete orders', async () => {
  const app = await mysql.createConnection({
    host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, allowPublicKeyRetrieval: true,
  });
  for (const statement of ['DROP TABLE reviews', 'DELETE FROM orders', 'UPDATE order_items SET line_total = 0', 'DELETE FROM users', 'UPDATE brands SET name_en = "x"', 'CREATE TABLE x (id INT)', 'SELECT * FROM mysql.user', 'SELECT 1; DROP TABLE users']) {
    await assert.rejects(app.query(statement), (error) => /DENIED|PARSE/.test(error.code), statement);
  }
  await app.end();
});

test('login: same answer for a wrong password and an unknown email, then rate limited', async () => {
  const customer = await newCustomer();
  const visitor = new Visitor();
  const wrong = await visitor.login(customer.email, 'wrong-password-1');
  const unknown = await visitor.login('nobody@example.com', 'wrong-password-1');
  assert.deepEqual([wrong.status, wrong.text], [unknown.status, unknown.text]);
  assert.equal((await visitor.login('lina.sample@example.com', '!')).status, 401, 'sample customers cannot log in');
  const statuses = [];
  for (let i = 0; i < 7; i += 1) statuses.push((await visitor.login(customer.email, 'wrong-password-1')).status);
  assert.equal(statuses.at(0), 401);
  assert.equal(statuses.at(-1), 429);
  assert.equal((await visitor.login(customer.email)).status, 429, 'the right password has to wait too');
});
