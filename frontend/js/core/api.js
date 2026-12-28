// All traffic with the backend goes through here.
export class ApiError extends Error {
  constructor(status, { code = 'SERVER_ERROR', fields = {}, ...extra } = {}) {
    super(code);
    Object.assign(this, { status, code, fields, extra });
  }
}

let csrfToken = null;
export const setCsrfToken = (token) => { csrfToken = token; };

async function send(path, options) {
  let response;
  try {
    response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options });
  } catch {
    throw new ApiError(0, { code: 'NETWORK' });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error);
  return data;
}

async function change(method, path, body, isRetry = false) {
  csrfToken ??= (await send('/auth/csrf')).csrfToken;
  const isFile = body instanceof Blob;
  try {
    return await send(path, {
      method,
      headers: { 'X-CSRF-Token': csrfToken, ...(body ? { 'Content-Type': isFile ? body.type : 'application/json' } : {}) },
      body: isFile || !body ? body : JSON.stringify(body),
    });
  } catch (error) {
    // The session changed, for example by logging in from another tab.
    if (error.code !== 'CSRF_INVALID' || isRetry) throw error;
    csrfToken = null;
    return change(method, path, body, true);
  }
}

export const api = {
  get: (path) => send(path),
  post: (path, body) => change('POST', path, body),
  put: (path, body) => change('PUT', path, body),
  patch: (path, body) => change('PATCH', path, body),
  delete: (path) => change('DELETE', path),
};
