const DEFAULT_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:4000/api'
    : '');

function getCookie(name) {
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : '';
}

export async function apiRequest(path, options = {}) {
  if (!DEFAULT_BASE) {
    throw new Error('NO_BACKEND_CONFIGURED');
  }

  const headers = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  const csrf = getCookie('cinema_csrf') || sessionStorage.getItem('cinema_csrf_token');
  if (csrf && !['GET', 'HEAD'].includes((options.method || 'GET').toUpperCase())) {
    headers['X-CSRF-Token'] = csrf;
  }

  const bearer = sessionStorage.getItem('cinema_bearer_token');
  if (bearer && !headers.Authorization) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  const res = await fetch(`${DEFAULT_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.errorCode = data.errorCode;
    throw err;
  }
  return data;
}

export function formatMoney(cents, currency = 'IQD') {
  if (currency === 'IQD') {
    const dinars = Math.round(Number(cents || 0) / 100);
    return `${dinars.toLocaleString('en-US')} IQD`;
  }
  const val = (Number(cents || 0) / 100).toFixed(2);
  return `${val} ${currency}`;
}
