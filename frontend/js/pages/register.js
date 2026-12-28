import { startPage } from '../core/layout.js';
import { $ } from '../core/dom.js';
import { api } from '../core/api.js';
import { handleForm } from '../core/ui.js';
import { withNext, prepareAuthPage } from '../core/auth-form.js';

startPage(() => {
  prepareAuthPage('/login');
  handleForm($('#register-form'), async (values) => {
    await api.post('/auth/register', values);
    window.location.assign(withNext('/login', 'registered=1'));
  });
});
