'use strict';
const { AppError, errors } = require('../security/errors');
const { page } = require('../routes/pageRoutes');
const logger = require('../security/logger');

const DATABASE_DOWN = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ER_CON_COUNT_ERROR', 'ECONNRESET', 'EPIPE', 'ER_SERVER_SHUTDOWN']);

function translate(error) {
  if (error instanceof AppError) return error;
  if (error.type === 'entity.too.large') return new AppError(413, 'TOO_LARGE', 'This is too large to send.');
  if (error.type === 'entity.parse.failed' || error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
    return new AppError(400, 'BAD_REQUEST', 'The request could not be read.');
  }
  if (error instanceof URIError || error.status === 400) return new AppError(400, 'BAD_REQUEST', 'The request could not be read.');
  if (error.status === 404 || error.status === 403) return errors.notFound(); // missing or hidden files
  if (DATABASE_DOWN.has(error.code)) return new AppError(503, 'SERVICE_UNAVAILABLE', 'The store is unavailable for a moment. Please try again.');
  return new AppError(500, 'SERVER_ERROR', 'Something went wrong. Please try again.');
}

const isApi = (req) => req.originalUrl.startsWith('/api');

function notFound(req, res) {
  if (isApi(req)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'We could not find what you asked for.' } });
  if (/^\/(?:assets|css|js)\//.test(req.originalUrl)) return res.status(404).type('text').send('Not found');
  return res.status(404).sendFile(page('404'));
}

/** Details go to the server log. Customers only ever see a code and a plain message. */
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  const safe = translate(error);
  if (safe.status >= 500) {
    logger.error('request_failed', { method: req.method, path: req.path, code: error.code || error.name, at: error.stack?.split('\n')[1]?.trim() });
  }
  if (res.headersSent) return res.destroy();
  if (isApi(req)) return res.status(safe.status).json({ error: { code: safe.code, message: safe.message, ...safe.extra } });
  if (safe.status < 500) return notFound(req, res);
  return res.status(safe.status).sendFile(page('unavailable'));
}

module.exports = { notFound, errorHandler };
