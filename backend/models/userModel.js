'use strict';
const { query } = require('../config/db');

// password_hash is only ever selected by findForLogin.
const PUBLIC_COLUMNS = `u.id, u.full_name, u.email, u.role, u.phone, u.address, u.city, u.created_at,
  st.code AS skin_type, st.name_en AS skin_type_en, st.name_ar AS skin_type_ar`;

module.exports = {
  async findById(id) {
    const [user] = await query(
      `SELECT ${PUBLIC_COLUMNS} FROM users u LEFT JOIN skin_types st ON st.id = u.skin_type_id
       WHERE u.id = ? AND u.is_sample = 0`, [id]);
    return user;
  },

  async findForLogin(email) {
    const [user] = await query('SELECT id, password_hash FROM users WHERE email = ? AND is_sample = 0', [email]);
    return user;
  },

  async create({ fullName, email, passwordHash }) {
    const { insertId } = await query(
      'INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)', [fullName, email, passwordHash]);
    return insertId;
  },

  updateProfile: (id, { fullName, phone, address, city }) => query(
    'UPDATE users SET full_name = ?, phone = ?, address = ?, city = ? WHERE id = ?', [fullName, phone, address, city, id]),

  /** What the browser is allowed to know about the logged-in customer. */
  present: (user) => ({
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    address: user.address,
    city: user.city,
    isAdmin: user.role === 'admin',
    memberSince: user.created_at,
    skinType: user.skin_type ? { code: user.skin_type, name: { en: user.skin_type_en, ar: user.skin_type_ar } } : null,
  }),
};
