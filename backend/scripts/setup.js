'use strict';
// One-step installation: creates the database, its data and a limited MySQL
// user, and writes backend/.env with fresh random secrets.
// Existing data and an existing .env are kept. The MySQL admin password is
// used once and never saved.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const ROOT = path.join(__dirname, '..', '..');
const ENV_FILE = path.join(__dirname, '..', '.env');
const readSql = (name) => fs.readFileSync(path.join(ROOT, 'database', name), 'utf8');

function ask(question, { fallback = '', hidden = false } = {}) {
  if (!process.stdin.isTTY) return Promise.resolve(fallback);
  return new Promise((resolve) => {
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    prompt.question(`${question}${fallback ? ` [${fallback}]` : ''}: `, (answer) => {
      prompt.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim() || fallback);
    });
    if (hidden) prompt._writeToOutput = () => {}; // do not echo the password
  });
}

async function checkVersion(connection) {
  const [[info]] = await connection.query('SELECT VERSION() AS version, CURRENT_USER() AS user');
  const version = parseInt(info.version, 10);
  if (/mariadb/i.test(info.version) || version < 8) throw new Error(`MySQL 8.0 or newer is required, but this server is ${info.version}.`);
  console.log(`Connected to MySQL ${info.version}.`);
}

async function main() {
  const existing = fs.existsSync(ENV_FILE) ? dotenv.parse(fs.readFileSync(ENV_FILE)) : null;
  const { MYSQL_ADMIN_HOST, MYSQL_ADMIN_PORT, MYSQL_ADMIN_USER, MYSQL_ADMIN_PASSWORD, MYSQL_ADMIN_SOCKET } = process.env;

  console.log('\nPARLA setup\nEnter a MySQL account that may create databases and users, normally root.\n');
  const host = MYSQL_ADMIN_HOST || await ask('MySQL host', { fallback: existing?.DB_HOST || '127.0.0.1' });
  const port = Number(MYSQL_ADMIN_PORT || await ask('MySQL port', { fallback: existing?.DB_PORT || '3306' }));
  const user = MYSQL_ADMIN_USER || await ask('MySQL admin user', { fallback: 'root' });
  const password = MYSQL_ADMIN_PASSWORD ?? (MYSQL_ADMIN_SOCKET ? '' : await ask('MySQL admin password (not shown while typing)', { hidden: true }));

  const connection = await mysql.createConnection({
    ...(MYSQL_ADMIN_SOCKET ? { socketPath: MYSQL_ADMIN_SOCKET } : { host, port }),
    allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', '::1'].includes(host),
    user, password, charset: 'utf8mb4', multipleStatements: true,
  });
  try {
    await checkVersion(connection);

    await connection.query(readSql('parla_db.sql'));
    const [[{ total }]] = await connection.query('SELECT COUNT(*) AS total FROM parla_db.products');
    console.log(`Database parla_db is ready with ${total} products.`);

    const appPassword = existing?.DB_PASSWORD && !existing.DB_PASSWORD.startsWith('replace_with')
      ? existing.DB_PASSWORD : crypto.randomBytes(24).toString('base64url');
    const safe = connection.escape(appPassword).slice(1, -1);
    await connection.query(readSql('app_user.sql').replaceAll('__APP_PASSWORD__', () => safe));
    console.log('Limited MySQL user parla_app is ready.');

    if (existing) {
      console.log('backend/.env already exists and was kept.');
    } else {
      const values = {
        DB_HOST: host, DB_PORT: port, DB_PASSWORD: appPassword, SESSION_SECRET: crypto.randomBytes(48).toString('hex'),
      };
      let text = fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8')
        .replace(/^# Copy to[\s\S]*?\n\n/, '# Created by "npm run setup". Private: never share or commit this file.\n\n');
      for (const [name, value] of Object.entries(values)) text = text.replace(new RegExp(`^${name}=.*$`, 'm'), () => `${name}=${value}`);
      fs.writeFileSync(ENV_FILE, text, { mode: 0o600 });
      // Run with sudo: hand the file back to the person, or the server could not read it.
      if (process.env.SUDO_UID) fs.chownSync(ENV_FILE, Number(process.env.SUDO_UID), Number(process.env.SUDO_GID));
      console.log('backend/.env was created with new random secrets.');
    }
    console.log('\nDone. Start the store with: npm start\n');
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  const hints = {
    ECONNREFUSED: 'MySQL is not running, or the host or port is different.',
    ER_ACCESS_DENIED_ERROR: 'The MySQL user or password is wrong.',
    ER_NOT_SUPPORTED_AUTH_MODE: 'This MySQL account cannot log in with a password.',
    ER_ACCESS_DENIED_NO_PASSWORD_ERROR: 'This account has no password login. On Linux see "MySQL root without a password" in README.md.',
  };
  console.error(`\nSetup did not finish. ${hints[error.code] || error.message}\n`);
  process.exit(1);
});
