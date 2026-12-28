'use strict';
const { port, isProduction } = require('./config/env');
const { pool, query } = require('./config/db');
const logger = require('./security/logger');
const app = require('./app');

async function start() {
  try {
    await query('SELECT id FROM products LIMIT 1');
  } catch (error) {
    // The driver's message can contain user and host names, so only its code is shown.
    console.error(`\nPARLA cannot reach its MySQL database (${error.code}).\n` +
      'Check that MySQL is running and that backend/.env is correct, or run "npm run setup".\n');
    process.exit(1);
  }
  const server = app.listen(port, (error) => {
    if (error) {
      console.error(`\nPort ${port} cannot be used (${error.code}). Change PORT in backend/.env.\n`);
      process.exit(1);
    }
    logger.info('server_started', { port, mode: isProduction ? 'production' : 'development' });
    if (!isProduction) console.log(`\nPARLA is running at http://localhost:${port}\n`);
  });

  const stop = () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

process.on('unhandledRejection', (error) => logger.error('unhandled_rejection', { code: error?.code || error?.name }));
start();
