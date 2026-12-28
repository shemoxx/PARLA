'use strict';
/** An error that is safe to show to customers. The website translates `code`. */
class AppError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const errors = {
  validation: (fields) => new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', { fields }),
  loginRequired: () => new AppError(401, 'LOGIN_REQUIRED', 'Please log in to continue.'),
  forbidden: () => new AppError(403, 'FORBIDDEN', 'You do not have access to this.'),
  notFound: (code = 'NOT_FOUND') => new AppError(404, code, 'We could not find what you asked for.'),
};

module.exports = { AppError, errors };
