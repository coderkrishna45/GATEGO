const API = import.meta.env.VITE_API_URL || '';
export const SESSION_KEY = 'gatego-session';

export function figureUrl(url) {
  return url.startsWith('/uploads/figures/') ? `${API}${url}` : url;
}

export async function api(path, { method = 'GET', body, keepalive = false } = {}) {
  let response;
  const token = sessionStorage.getItem(SESSION_KEY);
  const multipart = body instanceof FormData;
  const headers = {};
  if (body && !multipart) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    response = await fetch(`${API}${path}`, {
      method, keepalive,
      headers,
      body: multipart ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Connection lost. Check your internet connection and retry.');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || data?.success === false) {
    const error = new Error(data?.message || `Request failed (${response.status})`);
    error.status = response.status;
    if (response.status === 401 && token && !path.endsWith('/login') && sessionStorage.getItem(SESSION_KEY) === token) {
      sessionStorage.removeItem(SESSION_KEY);
      window.dispatchEvent(new Event('gatego-session-expired'));
    }
    throw error;
  }

  return data;
}
