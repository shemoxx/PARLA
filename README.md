# PARLA

PARLA is a bilingual (English and Arabic) online store for skincare and makeup.
It has a product catalogue, search, cart, wishlist, checkout with cash on
delivery, reviews, offers, customer accounts, a skin assessment, and a small
management area for the shop owner.

It is a university project. The three brands (Olivane, Lunéva, Velmora), their
products and the sample customers are fictional.

## Quick start

You need **Node.js 20 or newer** and **MySQL 8.0 or newer** (running).

```bash
cd backend
npm install
npm run setup      # asks for your MySQL root password, once
npm start
```

Then open <http://localhost:3000>.

`npm run setup` creates the database `parla_db` with all its data, creates a
limited MySQL user called `parla_app`, and writes `backend/.env` with new random
secrets. Your root password is used once and never saved. Running it again is
safe: it keeps your data and your `.env`.

### If setup cannot connect

| Message | What to do |
|---|---|
| MySQL is not running | Start it. Windows: Services, then MySQL80. macOS: System Settings, then MySQL. Linux: `sudo systemctl start mysql` |
| User or password is wrong | Use the password you chose when you installed MySQL |
| MySQL 8.0 or newer is required | You are probably connected to MariaDB, for example from XAMPP. Install MySQL Community Server 8 |

**MySQL root without a password (Ubuntu and Debian).** There, root logs in
through the system instead of a password:

```bash
sudo MYSQL_ADMIN_SOCKET=/var/run/mysqld/mysqld.sock MYSQL_ADMIN_USER=root npm run setup
```

### Setting up the database by hand

```bash
mysql -u root -p < database/parla_db.sql
# put a password in database/app_user.sql first (replace __APP_PASSWORD__, it appears twice)
mysql -u root -p < database/app_user.sql
cp backend/.env.example backend/.env      # then fill in DB_PASSWORD and SESSION_SECRET
```

Do not save the real password in `app_user.sql` if you share the project.

## Accounts

There is no ready-made login, so there is no default password to leak.

- **Customer:** choose the account icon, then "Create an account".
- **Shop owner:** register normally, then run
  `npm run make-admin -- your@email.com` in the `backend` folder. "Manage the
  store" now appears in your account and opens `/admin`, where you can add, edit
  and hide products, change prices, discounts and stock, and update orders.

The six customers behind the sample reviews and orders cannot log in. Their
reviews are labelled "Sample review". `database/remove_sample_data.sql` removes them.

## Settings (`backend/.env`)

| Name | Meaning |
|---|---|
| `PORT` | Port of the website, 3000 by default |
| `CURRENCY` | Currency shown beside prices, for example `USD`, `JOD`, `SAR`. The numbers are not converted |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Database connection |
| `DB_SSL` | `true` when MySQL runs on another machine |
| `SESSION_SECRET` | At least 32 random characters |
| `ALLOWED_ORIGINS` | Other websites that may call the API. Normally empty |
| `TRUST_PROXY` | Number of reverse proxies in front of the app |
| `REGISTER_LIMIT_PER_HOUR` | New accounts per visitor per hour |
| `NODE_ENV` | `production` turns on HTTPS-only cookies. See SECURITY.md first: over plain `http://` nobody could log in |

Restart the server after a change.

## Technology

HTML5, CSS3 and vanilla JavaScript (ES modules, no build step), Node.js,
Express 5, MySQL 8 through `mysql2`, `bcrypt`, `express-session`, `helmet`,
`express-rate-limit`.

## Project structure

```
PARLA/
├── frontend/              everything the browser may see
│   ├── index.html         homepage
│   ├── pages/             the other pages
│   ├── css/               base.css (design tokens), components.css, pages.css
│   ├── js/
│   │   ├── core/          shared code: api, layout, language, cards, forms
│   │   ├── i18n/          en.js and ar.js: all wording of the interface
│   │   └── pages/         one file per page
│   └── assets/            images (by brand), icons, fonts
├── backend/
│   ├── server.js, app.js  start-up and Express configuration
│   ├── config/            environment and database connection
│   ├── security/          sessions, passwords, CSRF, validation, rate limits
│   ├── routes/ controllers/ models/ middleware/
│   ├── scripts/           setup and make-admin
│   └── tests/             automated tests
├── database/
│   ├── parla_db.sql       complete schema and data
│   ├── app_user.sql       limited MySQL user
│   ├── remove_sample_data.sql
│   └── migrations/
├── README.md  SECURITY.md  QA_REPORT.md
```

## How a few things work

- **Prices.** The view `v_catalogue` works out the final price, rating and units
  sold in one place. The browser never decides a price.
- **Languages.** Every product, brand, category and question is one database
  record with English and Arabic columns. Interface wording is in
  `frontend/js/i18n`. The page switches in place, without reloading.
- **Skin assessment.** Each answer adds points to the five skin types, stored in
  `assessment_options`. The type with the most points wins; a tie goes to the more
  careful type. Products are chosen by skin type and by the concerns selected.
- **Pictures.** The product pictures are original 3D renders made for this
  project, stored in `frontend/assets/images`. To replace one, save a new
  `name.webp` (800 x 1000) and `name-400.webp` (400 x 500) over the old files, or
  upload a picture in `/admin`.

## API

| Method and address | Purpose | Login |
|---|---|---|
| `GET /api/products` | List. Filters: `category`, `subcategory`, `brand`, `minPrice`, `maxPrice`, `offers=1`, `q`, `sort`, `page`, `limit` | |
| `GET /api/products/:id` | One product and related products | |
| `GET /api/home`, `/api/categories`, `/api/brands`, `/api/offers` | Catalogue | |
| `GET /api/auth/csrf`, `/api/auth/me` | Security token, current customer | |
| `POST /api/auth/register`, `/login`, `/logout` | Accounts | |
| `PUT /api/auth/me` | Change profile | yes |
| `GET`, `POST /api/cart`; `PATCH`, `DELETE /api/cart/:id` | Cart | yes |
| `GET`, `POST /api/wishlist`; `DELETE /api/wishlist/:productId`; `POST /api/wishlist/:productId/move-to-cart` | Wishlist | yes |
| `GET`, `POST /api/orders`; `GET /api/orders/:orderNumber` | Orders | yes |
| `GET /api/reviews` | Reviews | |
| `POST /api/reviews`; `DELETE /api/reviews/:id` | Write or delete your review | yes |
| `GET /api/beauty-assessment/questions`; `POST /api/beauty-assessment/evaluate` | Take the assessment | |
| `GET`, `POST /api/beauty-assessment`; `POST /api/beauty-assessment/pending` | Saved results | yes |
| `POST /api/newsletter` | Newsletter list | |
| `/api/admin/...` | Products, pictures, orders | admin |

## Tests

```bash
cd backend
MYSQL_ADMIN_USER=root MYSQL_ADMIN_PASSWORD=your_password npm test
```

Windows PowerShell: `$env:MYSQL_ADMIN_PASSWORD="your_password"; npm test`

The tests create and remove their own database, `parla_test`. Your store is not touched.
