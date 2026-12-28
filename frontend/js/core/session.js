// Who is logged in, and the numbers beside the header icons. Kept in memory
// only: nothing personal is written to browser storage.
import { api, setCsrfToken } from './api.js';
import { setCurrency } from './i18n.js';

export const session = { user: null, cartCount: 0, wishlist: new Set() };
const listeners = new Set();
export const onSessionChange = (listener) => listeners.add(listener);
const announce = () => listeners.forEach((listener) => listener());

export function updateSession({ user, cartCount, wishlist }) {
  if (user !== undefined) session.user = user;
  if (cartCount !== undefined) session.cartCount = cartCount;
  if (wishlist !== undefined) session.wishlist = new Set(wishlist);
  announce();
}

export async function loadSession() {
  const { currency, ...data } = await api.get('/auth/me');
  setCurrency(currency);
  updateSession(data);
}

export async function logout() {
  await api.post('/auth/logout');
  setCsrfToken(null);
  window.location.assign('/');
}
