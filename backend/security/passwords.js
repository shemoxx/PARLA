'use strict';
const bcrypt = require('bcrypt');

const WORK_FACTOR = 12;
// Compared when an email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('no-account-uses-this', WORK_FACTOR);

module.exports = {
  hashPassword: (password) => bcrypt.hash(password, WORK_FACTOR),
  verifyPassword: async (password, hash) => {
    const usable = typeof hash === 'string' && hash.startsWith('$2');
    const matches = await bcrypt.compare(password, usable ? hash : DUMMY_HASH);
    return usable && matches;
  },
};
