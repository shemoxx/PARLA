# PARLA security

This file describes what is actually implemented and what was tested. No web
application is completely secure; known limits are listed at the end.

The automated checks mentioned below are in `backend/tests/security.test.js`
and `backend/tests/store.test.js`. They run against the real application and a
real MySQL 8 server.

## Database

| Measure | Where |
|---|---|
| The browser never talks to MySQL. Everything goes through the Node.js backend | `backend/config/db.js` |
| The website uses the user `parla_app`, limited to `localhost` and to `parla_db`. It cannot create, change or drop tables, delete orders or customers, or change saved order lines | `database/app_user.sql` |
| The backend refuses to start with `DB_USER=root` | `backend/config/env.js` |
| Every value travels separately from the SQL text (prepared statements). Sort orders come from a fixed list | `backend/models/` |
| Several statements in one query are switched off for the website | `backend/config/db.js` |
| Constraints in the database itself: foreign keys, unique keys, checks on prices, ratings, quantities and totals | `database/parla_db.sql` |
| Without TLS, MySQL's login key is only accepted from the same machine | `backend/config/db.js` |

**Network.** Keep MySQL reachable from the same machine only. In `my.cnf` or `my.ini`:

```
[mysqld]
bind-address = 127.0.0.1
```

Do not open port 3306 in a firewall or router. If MySQL must run on another
machine, use a private network, set `DB_SSL=true`, and create `parla_app` for
the web server's private address instead of `localhost`.

## Secrets

- All secrets are in `backend/.env`. `npm run setup` creates it with random
  values, readable by its owner only (on Linux and macOS).
- `.env` is in `.gitignore`. `.env.example` contains placeholders only.
- Only `frontend/assets`, `frontend/css` and `frontend/js` are public, plus the
  pages listed in `backend/routes/pageRoutes.js`. `.env`, SQL files and backend
  code have no address.
- The server does not start with a missing or short `SESSION_SECRET`.

If a secret leaks, change `DB_PASSWORD` (in MySQL and `.env`) and
`SESSION_SECRET`, then restart. A new session secret logs everyone out.

## Passwords and login

- bcrypt with work factor 12. Hashes are read for one purpose, checking a login,
  and never appear in an API answer.
- New passwords need 8 characters with letters and numbers, and must not contain
  the customer's name or email or be on a short list of common passwords. The
  upper limit is 72 bytes, because bcrypt ignores anything after that.
- A wrong password and an unknown email get the same answer. bcrypt runs in both
  cases, so they also take about the same time.
- Six failed logins for one account from one address, or 30 failed logins from
  one address, mean a wait of 15 minutes. Registration is limited too.

## Sessions

- Session data stays on the server, in MySQL. The table stores only a SHA-256 of
  each session id, so a copy of the table cannot be used to take over an account.
- The cookie is `HttpOnly` and `SameSite=Lax`. In production it is also `Secure`
  and uses the `__Host-` prefix.
- A new session id is created at login. Logout deletes the session on the server.
- A session ends after 2 hours without use, and after 12 hours in any case.

## Who may see what

- Private endpoints use `requireLogin`; the management area uses `requireAdmin`.
  Private pages are also checked on the server before any HTML is sent.
- Ownership is part of each SQL query (`WHERE ... user_id = ?`, with the id from
  the session). Someone else's record gives the same answer as one that does not
  exist.
- Only expected fields are read from a request. `role`, `price`, `total` or
  `userId` sent by a browser have no effect.
- At checkout, prices, discounts and stock are read again from the database
  inside one locked transaction. The total sent by the browser is only used to
  stop the order if a price changed.

## Web attacks

| Attack | Protection |
|---|---|
| SQL injection | Prepared statements, strict input types |
| Cross-site scripting | The page templates escape every value. The content security policy allows only the site's own script files, no inline code |
| Cross-site request forgery | A token from the session is required in a header for every change, plus a check of `Origin`, plus `SameSite` cookies |
| Clickjacking | `frame-ancestors 'none'` and `X-Frame-Options: DENY` |
| Session theft | See Sessions |
| Password guessing | See Passwords and login |
| Access from other websites | No CORS access unless listed in `ALLOWED_ORIGINS` |
| Oversized requests | 20 KB limit, 4 MB for pictures from the administrator |
| Dangerous uploads | Administrators only. The type is decided by the file's first bytes, and the name is random |
| Redirects after login | Only to addresses on this website |

Security middleware is in `backend/security/`.

## Customer data

- Collected: name, email, password; phone, address and city when ordering or if
  entered in the profile; skin assessment answers if saved.
- Browser storage holds the chosen language and nothing else.
- Reviews show the first name and the first letter of the last name.
- Addresses of pages contain no personal information. An order page uses a random
  order number and opens only for its owner.
- Customers see a plain message and a code. Details of errors go to the server
  log only.
- The log records security events (failed logins, blocked requests, changes by
  administrators) without passwords, names, email addresses or IP addresses.
  Visitors appear as a short fingerprint.

What a customer sees on their own screen can always be seen in their own browser
tools. The aim is that nobody else's data and no server secrets ever get there.

## Backups

```bash
mkdir -p ~/parla-backups && chmod 700 ~/parla-backups
mysqldump -u root -p --single-transaction --routines --no-tablespaces parla_db > ~/parla-backups/parla-$(date +%F).sql
chmod 600 ~/parla-backups/*.sql
```

Restore into an empty database:

```bash
mysql -u root -p -e "CREATE DATABASE parla_db CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
mysql -u root -p parla_db < ~/parla-backups/parla-2026-01-31.sql
```

A backup contains customer data. Keep it outside the project folder, encrypt
copies that leave the machine, never commit it, and try a restore now and then.

## Test results

Run on 27 December 2026 against MySQL 8.0.46 and Node.js 22, in development mode
unless noted. All passed after the fixes described in QA_REPORT.md.

| Question | Result |
|---|---|
| Can visitors use protected APIs? | No. 22 protected endpoints answer 401; six private pages lead to the login page |
| Can one customer reach another's records? | No. Another customer's cart lines and order answer 404; the wishlist, orders and assessment stay empty |
| Are SQL injection attempts harmless? | Yes. Six attack texts in the search are treated as text; in other parameters they are rejected with 400 |
| Are failed logins limited? | Yes. 429 after six failures, for the correct password too |
| Are session cookies secure? | `HttpOnly` and `SameSite=Lax` always; `Secure`, `__Host-` and HSTS seen in production mode behind a simulated HTTPS proxy |
| Can `.env`, SQL or backend files be opened in a browser? | No. Ten addresses tried, including encoded `../`, all answer 404 |
| Do answers contain password hashes? | No. Main endpoints searched for hashes, passwords and customer emails |
| Can prices, roles, totals or quantities be manipulated? | No. Extra fields are ignored; invalid quantities answer 400; a wrong total stops the order |
| CSRF | Changes without a token, with a wrong token or from another origin answer 403 |
| XSS | Script and HTML typed into order notes, reviews and product names appear as plain text in the browser |
| Can the website's MySQL user do damage? | Seven forbidden statements, such as `DROP TABLE` and `DELETE FROM orders`, are refused, and so is a second statement in one query |
| Ten customers buying the last three pieces at once | Exactly three orders succeed; stock ends at zero |
| Database stopped while the site runs | Customers get a plain "unavailable" message (503); the site recovers by itself |
| Known flaws in installed packages (`npm audit`) | None on that date |

## Before going live

1. Put the app behind a web server with HTTPS (nginx or Caddy). Set
   `NODE_ENV=production` and `TRUST_PROXY=1`, and pass on the `Host` and
   `X-Forwarded-Proto` headers. Login does not work over plain HTTP in this mode.
2. Run Node.js as an ordinary user, not as root or administrator.
3. Remove the sample customers with `database/remove_sample_data.sql`.
4. Keep MySQL on a private address and set up daily backups.
5. Run `npm audit` regularly and install updates.

## Known limits

- There is no "forgot password" and no check that an email address belongs to the
  customer, because the project does not send email.
- Registration says when an email is already in use, as the requirements ask.
  That lets someone test whether an address has an account. Rate limits slow it down.
- Login limits are kept in memory. They reset when the server restarts and are
  not shared between several server processes.
- There is no two-step login for administrators.
- No external penetration test has been done.
