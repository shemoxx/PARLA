'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, db, Visitor, newCustomer, PASSWORD, ADDRESS } = require('./helper');

before(start);
after(stop);
const guest = new Visitor();
const list = async (query) => (await guest.get(`/api/products?limit=48&${query}`)).data;

test('database: 30 products, 10 per brand, all complete in both languages', async () => {
  const rows = await db('SELECT brand_slug, COUNT(*) AS n FROM {db}.v_catalogue GROUP BY brand_slug');
  assert.deepEqual(rows.map((row) => row.n), [10, 10, 10]);
  const [{ bad }] = await db("SELECT COUNT(*) AS bad FROM {db}.products WHERE name_ar NOT REGEXP '[ء-ي]' OR description_ar NOT REGEXP '[ء-ي]' OR name_en = '' OR description_en = ''");
  assert.equal(bad, 0);
  const [{ images }] = await db('SELECT COUNT(DISTINCT image_url) AS images FROM {db}.products');
  assert.equal(images, 30);
});

test('database: constraints reject impossible data', async () => {
  await assert.rejects(db('UPDATE {db}.products SET price = 0 WHERE id = 1'), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await assert.rejects(db('UPDATE {db}.product_discounts SET percentage = 95 WHERE product_id = 3'), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await assert.rejects(db('INSERT INTO {db}.reviews (user_id, product_id, rating, comment) VALUES (1, 30, 6, "x")'), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await assert.rejects(db('INSERT INTO {db}.reviews (user_id, product_id, rating, comment) VALUES (1, 999, 5, "x")'), { code: 'ER_NO_REFERENCED_ROW_2' });
});

test('catalogue: filters, combined filters and counts agree with the results', async () => {
  assert.equal((await list('')).total, 30);
  assert.equal((await list('category=makeup')).total, 10);
  assert.equal((await list('subcategory=serums')).total, 5);
  const some = await list('category=skincare&brand=olivane&offers=1&maxPrice=15');
  assert.ok(some.total > 0);
  for (const product of some.products) {
    assert.equal(product.brand.slug, 'olivane');
    assert.ok(product.discount > 0 && product.finalPrice <= 15);
  }
  const { facets } = await list('category=skincare');
  for (const brand of facets.brands) assert.equal((await list(`category=skincare&brand=${brand.slug}`)).total, brand.count);
  for (const sub of facets.subcategories) assert.equal((await list(`category=skincare&subcategory=${sub.slug}`)).total, sub.count);
  assert.ok(!facets.brands.some((brand) => brand.slug === 'velmora'), 'no filter without products');
});

test('catalogue: sorting and pages', async () => {
  const prices = (await list('sort=price_asc')).products.map((product) => product.finalPrice);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  const down = (await list('sort=price_desc')).products.map((product) => product.finalPrice);
  assert.deepEqual(down, [...down].sort((a, b) => b - a));
  assert.equal((await list('sort=newest')).products[0].id, 30);
  const pages = await Promise.all([1, 2, 3].map(async (page) => (await guest.get(`/api/products?limit=12&page=${page}`)).data.products.map((product) => product.id)));
  assert.equal(new Set(pages.flat()).size, 30);
});

test('search: name, brand, category and subcategory in both languages', async () => {
  for (const [word, total] of [['lipstick', 2], ['luneva', 10], ['makeup', 10], ['serums', 5], ['سيروم', 5], ['فيلمورا', 10], ['المكياج', 10], ['واقي الشمس', 2], ['ROSE water', 1]]) {
    assert.equal((await list(`q=${encodeURIComponent(word)}`)).total, total, word);
  }
  // With and without hamza finds the same products.
  assert.equal((await list(`q=${encodeURIComponent('اساس')}`)).total, (await list(`q=${encodeURIComponent('أساس')}`)).total);
  assert.equal((await list('q=zzzzz')).total, 0);
  assert.equal((await list('q=%25')).total, 0, 'a percent sign is text, not a wildcard');
});

test('discounts: calculated from the database, and inactive ones ignored', async () => {
  const { data } = await guest.get('/api/offers?limit=48');
  assert.equal(data.total, 8);
  for (const product of data.products) assert.equal(product.finalPrice, Math.round(product.price * (100 - product.discount) + 1e-6) / 100);
  const mascara = (await guest.get('/api/products/23')).data.product;
  assert.equal(mascara.discount, 0);
  assert.equal(mascara.finalPrice, mascara.price);
});

test('registration: validates every field and hashes the password', async () => {
  const visitor = new Visitor();
  const bad = await visitor.post('/api/auth/register', { fullName: '1', email: 'no', password: 'short', confirmPassword: 'other' });
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.fields, { fullName: 'TOO_SHORT', email: 'EMAIL_INVALID', password: 'PASSWORD_SHORT', confirmPassword: 'PASSWORD_MISMATCH' });
  const values = { fullName: 'نور الهدى', email: 'Noor@Example.com', password: PASSWORD, confirmPassword: PASSWORD };
  assert.equal((await visitor.post('/api/auth/register', values)).status, 201);
  const again = await visitor.post('/api/auth/register', { ...values, email: 'noor@example.com' });
  assert.equal(again.code, 'EMAIL_TAKEN');
  const [row] = await db('SELECT * FROM {db}.users WHERE email = "noor@example.com"');
  assert.match(row.password_hash, /^\$2b\$12\$.{53}$/);
  assert.equal(row.role, 'customer');
  assert.equal((await visitor.login('noor@example.com')).data.user.fullName, 'نور الهدى');
});

test('cart: add, change, remove, limits and totals', async () => {
  const customer = await newCustomer();
  await customer.post('/api/cart', { productId: 3, quantity: 2 }); // 13.50, 15% off = 11.48
  let { cart } = (await customer.post('/api/cart', { productId: 1 })).data; // 16.00
  assert.deepEqual([cart.count, cart.subtotal, cart.discount, cart.total], [3, 43, 4.04, 38.96]);
  ({ cart } = (await customer.post('/api/cart', { productId: 1 })).data);
  assert.equal(cart.items.length, 2, 'the same product does not make a second line');
  const line = cart.items.find((item) => item.product.id === 1);
  ({ cart } = (await customer.patch(`/api/cart/${line.id}`, { quantity: 1 })).data);
  assert.equal(cart.total, 38.96);
  ({ cart } = (await customer.delete(`/api/cart/${line.id}`)).data);
  assert.equal(cart.items.length, 1);
  const tooMany = await customer.post('/api/cart', { productId: 18, quantity: 4 });
  assert.deepEqual([tooMany.code, tooMany.data.error.available], ['NOT_ENOUGH_STOCK', 3]);
  assert.equal((await customer.post('/api/cart', { productId: 19 })).code, 'OUT_OF_STOCK');
  for (const quantity of [0, -1, 1.5, '2; DROP TABLE users', 100, null, {}]) {
    const answer = await customer.patch(`/api/cart/${cart.items[0].id}`, { quantity });
    assert.equal(answer.status, 400, String(quantity));
  }
  // It is still there after logging in on another device.
  const other = new Visitor();
  await other.login(customer.email);
  assert.equal((await other.get('/api/cart')).data.cart.count, 2);
});

test('wishlist: no duplicates, and moving to the cart', async () => {
  const customer = await newCustomer();
  await customer.post('/api/wishlist', { productId: 5 });
  assert.deepEqual((await customer.post('/api/wishlist', { productId: 5 })).data.wishlist, [5]);
  await customer.post('/api/wishlist', { productId: 19 });
  assert.equal((await customer.post('/api/wishlist/19/move-to-cart')).code, 'OUT_OF_STOCK');
  const moved = (await customer.post('/api/wishlist/5/move-to-cart')).data;
  assert.deepEqual([moved.wishlist, moved.cart.count], [[19], 1]);
  assert.deepEqual((await customer.delete('/api/wishlist/19')).data.wishlist, []);
  assert.equal((await customer.post('/api/wishlist', { productId: 9999 })).status, 404);
});

test('orders: saved correctly, stock reduced, cart emptied, history kept', async () => {
  const customer = await newCustomer();
  await customer.post('/api/cart', { productId: 9, quantity: 3 }); // 19.00, 25% off = 14.25
  await customer.post('/api/cart', { productId: 22, quantity: 1 }); // 17.00, 20% off = 13.60
  const [before9] = await db('SELECT stock_quantity AS n FROM {db}.products WHERE id = 9');

  const incomplete = await customer.post('/api/orders', { fullName: '', email: 'x', phone: 'abc', address: '', city: '', expectedTotal: 56.35 });
  assert.deepEqual(Object.keys(incomplete.fields).sort(), ['address', 'city', 'email', 'fullName', 'phone']);
  const answer = await customer.post('/api/orders', { ...ADDRESS, phone: '٠٧٩ ٠٠٠ ٠٠٠٠', expectedTotal: 56.35 });
  assert.equal(answer.status, 201);
  const { order } = answer.data;
  assert.deepEqual([order.subtotal, order.discount, order.total, order.status, order.customer.phone], [74, 17.65, 56.35, 'pending', '079 000 0000']);
  const [after9] = await db('SELECT stock_quantity AS n FROM {db}.products WHERE id = 9');
  assert.equal(after9.n, before9.n - 3);
  assert.equal((await customer.get('/api/cart')).data.cart.items.length, 0);

  // A later price change must not rewrite history.
  await db('UPDATE {db}.products SET price = 50 WHERE id = 9');
  const [saved] = (await customer.get('/api/orders')).data.orders;
  assert.deepEqual([saved.orderNumber, saved.total, saved.items[0].finalUnitPrice], [order.orderNumber, 56.35, 14.25]);
  await db('UPDATE {db}.products SET price = 19 WHERE id = 9');
  assert.equal((await customer.post('/api/orders', { ...ADDRESS, expectedTotal: 0 })).code, 'CART_EMPTY');
});

test('orders: a changed price or missing stock stops the order and changes nothing', async () => {
  const customer = await newCustomer();
  await customer.post('/api/cart', { productId: 10, quantity: 2 });
  await customer.post('/api/cart', { productId: 11, quantity: 2 });
  assert.equal((await customer.post('/api/orders', { ...ADDRESS, expectedTotal: 0.01 })).code, 'PRICE_CHANGED');
  await db('UPDATE {db}.products SET stock_quantity = 1 WHERE id = 11');
  const answer = await customer.post('/api/orders', { ...ADDRESS, expectedTotal: 72 });
  assert.deepEqual([answer.code, answer.data.error.products], ['CART_STOCK_CHANGED', [11]]);
  assert.equal((await customer.get('/api/cart')).data.cart.canCheckout, false);
  const [{ n }] = await db('SELECT stock_quantity AS n FROM {db}.products WHERE id = 10');
  assert.equal(n, 52);
  assert.equal((await customer.get('/api/orders')).data.orders.length, 0);
});

test('orders: ten customers, three pieces left: exactly three orders succeed', async () => {
  await db('UPDATE {db}.products SET stock_quantity = 3 WHERE id = 25');
  const customers = [];
  for (let i = 0; i < 10; i += 1) customers.push(await newCustomer());
  await Promise.all(customers.map((customer) => customer.post('/api/cart', { productId: 25 })));
  const answers = await Promise.all(customers.map((customer) => customer.post('/api/orders', { ...ADDRESS, expectedTotal: 29 })));
  assert.equal(answers.filter((answer) => answer.status === 201).length, 3);
  assert.ok(answers.filter((answer) => answer.status !== 201).every((answer) => answer.code === 'CART_STOCK_CHANGED'));
  const [{ n }] = await db('SELECT stock_quantity AS n FROM {db}.products WHERE id = 25');
  assert.equal(n, 0);
});

test('orders: pressing the button twice makes one order', async () => {
  const customer = await newCustomer();
  await customer.post('/api/cart', { productId: 27 });
  const answers = await Promise.all([1, 2, 3].map(() => customer.post('/api/orders', { ...ADDRESS, expectedTotal: 15.5 })));
  assert.equal(answers.filter((answer) => answer.status === 201).length, 1);
});

test('reviews: validated, one per product, shown with a shortened name', async () => {
  const customer = await newCustomer('Salma Darwish');
  assert.deepEqual((await customer.post('/api/reviews', { productId: 5, rating: 6, comment: 'short' })).fields, { rating: 'INVALID', comment: 'TOO_SHORT' });
  assert.equal((await customer.post('/api/reviews', { productId: 5, rating: 2, comment: 'Not for my skin, too rich.' })).status, 201);
  const second = await customer.post('/api/reviews', { productId: 5, rating: 4, comment: 'Better after a second week of use.' });
  assert.equal(second.data.updated, true);
  const { data } = await customer.get('/api/reviews?productId=5');
  assert.deepEqual([data.summary.count, data.summary.average], [2, 4.5]);
  const mine = data.reviews.find((review) => review.isMine);
  assert.equal(mine.author.en, 'Salma D.');
  assert.equal((await guest.get('/api/products/5')).data.product.rating, 4.5);
  const other = await newCustomer();
  assert.equal((await other.delete(`/api/reviews/${mine.id}`)).status, 404);
  assert.equal((await customer.delete(`/api/reviews/${mine.id}`)).status, 200);
});

const PATHS = {
  normal: [11, 21, 32, 41, 51, 67], oily: [13, 23, 31, 43, 52, 62], dry: [12, 24, 34, 41, 53, 61], combination: [14, 22, 33, 42, 51, 62], sensitive: [15, 21, 35, 44, 54, 66],
};
test('skin assessment: every skin type can be reached and gets suitable products', async () => {
  for (const [type, answers] of Object.entries(PATHS)) {
    const { data } = await guest.post('/api/beauty-assessment/evaluate', { answers });
    assert.equal(data.result.skinType.code, type);
    assert.ok(data.result.products.length >= 4, type);
    assert.ok(data.result.recommendations.length && data.result.routine.morning.length && data.result.routine.evening.length);
    for (const product of data.result.products) {
      const [{ n }] = await db('SELECT COUNT(*) AS n FROM {db}.product_skin_types p JOIN {db}.skin_types t ON t.id = p.skin_type_id WHERE p.product_id = ? AND t.code = ?', [product.id, type]);
      assert.equal(n, 1);
    }
  }
  const { data } = await guest.post('/api/beauty-assessment/evaluate', { answers: [13, 23, 31, 43, 54, 62] });
  assert.deepEqual([data.result.skinType.code, data.result.alsoSensitive], ['oily', true]);
});

test('skin assessment: impossible answers are rejected', async () => {
  for (const answers of [[], [11], [11, 12, 21, 31, 41, 51, 61], [11, 21, 31, 41, 51, 61, 67], [11, 21, 31, 41, 51, 999], [11, 11, 21, 31, 41, 51, 61], 'x', null, [{ id: 1 }]]) {
    assert.equal((await guest.post('/api/beauty-assessment/evaluate', { answers })).status, 400, JSON.stringify(answers));
  }
});

test('skin assessment: saved, retaken, and carried over from guest to account', async () => {
  const customer = await newCustomer();
  await customer.post('/api/beauty-assessment', { answers: PATHS.dry });
  const { data } = await customer.post('/api/beauty-assessment', { answers: PATHS.oily });
  assert.equal(data.latest.skinType.code, 'oily');
  assert.deepEqual(data.history.map((item) => item.skinType.code), ['oily', 'dry']);
  assert.deepEqual(data.latest.answers, PATHS.oily);
  assert.equal((await customer.get('/api/auth/me')).data.user.skinType.code, 'oily');

  const visitor = new Visitor();
  await visitor.post('/api/beauty-assessment/evaluate', { answers: PATHS.sensitive });
  assert.equal((await visitor.post('/api/beauty-assessment/pending')).status, 401);
  await visitor.post('/api/auth/register', { fullName: 'Late Joiner', email: 'late@example.com', password: PASSWORD, confirmPassword: PASSWORD });
  await visitor.login('late@example.com');
  assert.equal((await visitor.post('/api/beauty-assessment/pending')).data.latest.skinType.code, 'sensitive');
  assert.equal((await visitor.post('/api/beauty-assessment/pending')).status, 404, 'saved once only');
});

test('profile: customers can change their details, and only the allowed ones', async () => {
  const customer = await newCustomer();
  const answer = await customer.put('/api/auth/me', { fullName: 'New Name', phone: '+962 79 000 0000', address: '5 Hill Road', city: 'Amman', role: 'admin', email: 'x@y.zz', id: 1 });
  assert.deepEqual([answer.data.user.fullName, answer.data.user.isAdmin, answer.data.user.email], ['New Name', false, customer.email]);
});

test('store management: create, edit, hide, upload and cancel with restocking', async () => {
  const boss = await newCustomer('Shop Owner');
  await db('UPDATE {db}.users SET role = "admin" WHERE email = ?', [boss.email]);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const upload = await boss.post('/api/admin/images', png, { 'Content-Type': 'image/png' });
  assert.equal(upload.status, 201);
  const fake = await boss.post('/api/admin/images', Buffer.from('<script>alert(1)</script>'), { 'Content-Type': 'image/png' });
  assert.equal(fake.fields.image, 'IMAGE_INVALID');
  assert.equal((await boss.get(upload.data.image)).status, 200);
  require('fs').unlinkSync(require('path').join(__dirname, '..', '..', 'frontend', upload.data.image));

  const product = { nameEn: 'Test Balm', nameAr: 'بلسم تجريبي', descriptionEn: 'A balm for testing only.', descriptionAr: 'بلسم للتجربة فقط لا غير.', brandId: 1, subcategoryId: 4, size: '10 g', price: '10.00', discount: '50', stock: '5', status: 'active', featured: false, image: upload.data.image };
  const { id } = (await boss.post('/api/admin/products', product)).data;
  assert.equal((await guest.get(`/api/products/${id}`)).data.product.finalPrice, 5);
  assert.equal((await boss.put(`/api/admin/products/${id}`, { ...product, previousStock: 4 })).code, 'STOCK_CHANGED');

  const customer = await newCustomer();
  await customer.post('/api/cart', { productId: id, quantity: 2 });
  const { order } = (await customer.post('/api/orders', { ...ADDRESS, expectedTotal: 10 })).data;
  await boss.patch(`/api/admin/orders/${order.orderNumber}`, { status: 'cancelled' });
  const [{ n }] = await db('SELECT stock_quantity AS n FROM {db}.products WHERE id = ?', [id]);
  assert.equal(n, 5);
  assert.equal((await boss.patch(`/api/admin/orders/${order.orderNumber}`, { status: 'pending' })).code, 'ORDER_CLOSED');
  assert.equal((await boss.put(`/api/admin/products/${id}`, { ...product, status: 'inactive', discount: 0, previousStock: 5 })).status, 200);
  assert.equal((await guest.get(`/api/products/${id}`)).status, 404);
  assert.equal((await customer.get(`/api/orders/${order.orderNumber}`)).status, 200, 'old orders stay readable');
});

test('newsletter: same answer for new and known addresses', async () => {
  const first = await guest.post('/api/newsletter', { email: 'news@example.com', language: 'ar' });
  const second = await guest.post('/api/newsletter', { email: 'news@example.com' });
  assert.deepEqual([first.status, first.text], [second.status, second.text]);
});
