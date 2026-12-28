'use strict';
// Gives a registered customer access to /admin:  npm run make-admin -- name@example.com
// There is no default administrator, so there is no default password to leak.
const { pool, query } = require('../config/db');

(async () => {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    console.error('Usage: npm run make-admin -- name@example.com');
    process.exitCode = 1;
    return;
  }
  const { affectedRows } = await query("UPDATE users SET role = 'admin' WHERE email = ? AND is_sample = 0", [email]);
  if (affectedRows) console.log(`${email} can now open /admin.`);
  else {
    console.error(`No account uses ${email}. Register it on the website first.`);
    process.exitCode = 1;
  }
})().catch((error) => { console.error(`Could not update the account (${error.code}).`); process.exitCode = 1; }).finally(() => pool.end());
