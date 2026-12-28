'use strict';
const mysql = require('mysql2/promise');
const { db } = require('./env');

// MySQL 8 sends its public key before the first login. That is only safe to
// accept without TLS when the connection never leaves this machine.
const isLocal = ['127.0.0.1', 'localhost', '::1'].includes(db.host);

const pool = mysql.createPool({
  host: db.host,
  port: db.port,
  database: db.name,
  user: db.user,
  password: db.password,
  ssl: db.ssl ? { rejectUnauthorized: true } : undefined,
  allowPublicKeyRetrieval: isLocal,
  charset: 'utf8mb4',
  timezone: 'Z',
  decimalNumbers: true,
  connectionLimit: 10,
  connectTimeout: 5000,
  multipleStatements: false, // a second, injected statement can never run
});

// Keep every connection on UTC so stored and compared times always agree.
pool.on('connection', (connection) => connection.query("SET time_zone = '+00:00'"));

/** Prepared statement. Values always travel separately from the SQL text. */
async function query(sql, params = [], connection = pool) {
  const [rows] = await connection.execute(sql, params);
  return rows;
}

async function transaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { pool, query, transaction };
