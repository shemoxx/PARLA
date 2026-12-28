'use strict';
// Reads only the fields it is asked for. Anything else in a request (role,
// price, user_id ...) is ignored, so it can never reach the database.
const { errors } = require('./errors');

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const latinDigits = (text) => text.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06F0);

class Input {
  constructor(source) {
    this.source = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
    this.values = {};
    this.fields = {};
  }

  raw(name) {
    return Object.hasOwn(this.source, name) ? this.source[name] : undefined;
  }

  fail(name, code) {
    this.fields[name] ??= code;
    return this;
  }

  text(name, { min = 1, max, optional = false, multiline = false, pattern, code = 'INVALID', as = name } = {}) {
    const value = this.raw(name);
    if (value !== undefined && value !== null && typeof value !== 'string') return this.fail(name, code);
    let text = (value ?? '').normalize('NFC').replace(CONTROL, '').trim();
    text = multiline ? text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n') : text.replace(/\s+/g, ' ');
    if (!text) {
      if (!optional) return this.fail(name, 'REQUIRED');
      this.values[as] = null;
      return this;
    }
    if (text.length < min) return this.fail(name, 'TOO_SHORT');
    if (text.length > max) return this.fail(name, 'TOO_LONG');
    if (pattern && !pattern.test(text)) return this.fail(name, code);
    this.values[as] = text;
    return this;
  }

  email(name = 'email') {
    this.text(name, { max: 254, pattern: EMAIL, code: 'EMAIL_INVALID' });
    if (this.values[name]) this.values[name] = this.values[name].toLowerCase();
    return this;
  }

  /** Checked for strength only when a password is being chosen. */
  newPassword(name, { avoid = [] } = {}) {
    const value = this.raw(name);
    if (typeof value !== 'string' || !value) return this.fail(name, 'REQUIRED');
    if (value.length < 8) return this.fail(name, 'PASSWORD_SHORT');
    if (Buffer.byteLength(value) > 72) return this.fail(name, 'PASSWORD_LONG'); // bcrypt reads 72 bytes
    if (!/\p{L}/u.test(value) || !/\p{N}/u.test(value)) return this.fail(name, 'PASSWORD_WEAK');
    const lower = value.toLowerCase();
    if (/^(.)\1+$/u.test(value) || COMMON.has(lower) || avoid.some((word) => word && word.length > 3 && lower.includes(word.toLowerCase()))) {
      return this.fail(name, 'PASSWORD_COMMON');
    }
    this.values[name] = value;
    return this;
  }

  phone(name, { optional = false } = {}) {
    const value = this.raw(name);
    if (typeof value === 'string') this.source = { ...this.source, [name]: latinDigits(value) };
    this.text(name, { max: 20, optional, pattern: /^\+?[0-9][0-9 ()-]*$/, code: 'PHONE_INVALID' });
    const digits = (this.values[name] || '').replace(/\D/g, '').length;
    if (this.values[name] && (digits < 7 || digits > 15)) { delete this.values[name]; this.fail(name, 'PHONE_INVALID'); }
    return this;
  }

  /** Whole number. Accepts "12" from a query string and 12 from JSON, nothing else. */
  integer(name, { min = 1, max = 4294967295, optional = false, fallback = null } = {}) {
    const value = this.raw(name);
    if (value === undefined || value === null || value === '') {
      if (!optional) return this.fail(name, 'REQUIRED');
      this.values[name] = fallback;
      return this;
    }
    const number = typeof value === 'number' ? value : (typeof value === 'string' && /^\d{1,10}$/.test(value) ? Number(value) : NaN);
    if (!Number.isInteger(number) || number < min || number > max) return this.fail(name, 'INVALID');
    this.values[name] = number;
    return this;
  }

  money(name, { min = 0, max = 99999, optional = false } = {}) {
    const value = this.raw(name);
    if (value === undefined || value === null || value === '') {
      if (!optional) return this.fail(name, 'REQUIRED');
      this.values[name] = null;
      return this;
    }
    const text = String(value);
    if (!['number', 'string'].includes(typeof value) || !/^\d{1,8}(\.\d{1,2})?$/.test(text)) return this.fail(name, 'INVALID');
    const number = Number(text);
    if (number < min || number > max) return this.fail(name, 'INVALID');
    this.values[name] = number;
    return this;
  }

  choice(name, options, { fallback } = {}) {
    const value = this.raw(name);
    if ((value === undefined || value === '') && fallback !== undefined) this.values[name] = fallback;
    else if (typeof value === 'string' && options.includes(value)) this.values[name] = value;
    else this.fail(name, 'INVALID');
    return this;
  }

  slug(name) {
    return this.text(name, { max: 60, optional: true, pattern: SLUG });
  }

  boolean(name) {
    const value = this.raw(name);
    if (typeof value !== 'boolean') return this.fail(name, 'INVALID');
    this.values[name] = value;
    return this;
  }

  done() {
    if (Object.keys(this.fields).length) throw errors.validation(this.fields);
    return this.values;
  }
}

const COMMON = new Set(['password1', 'password12', 'password123', 'passw0rd', 'qwerty123', 'qwerty12', 'abc12345', 'abcd1234', 'a1234567', '1234567a', 'iloveyou1', 'welcome1', 'welcome123', 'admin123', 'letmein1', 'test1234', 'parla123', 'parla1234', '1q2w3e4r', '1qaz2wsx', 'q1w2e3r4', 'aa123456']);

const input = (source) => new Input(source);
const idParam = (req, name = 'id') => input(req.params).integer(name).done()[name];

module.exports = { input, idParam, latinDigits };
