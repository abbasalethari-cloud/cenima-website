function isLocalOrLanHost(hostname) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname)
  );
}

function resolveApiBaseUrl() {
  const hostname = window.location.hostname;
  const envBase = (import.meta.env.VITE_API_BASE_URL || '').trim();

  if (isLocalOrLanHost(hostname)) {
    // In Vite dev server, use same-origin relative '/api' through Vite proxy:
    // eliminates CORS, port 4000 firewall blocks, and cookie SameSite issues on phones!
    if (import.meta.env.DEV) {
      return '/api';
    }
    if (envBase && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(envBase)) {
      return envBase.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)/i, `$1${hostname}`);
    }
    return envBase || `http://${hostname}:4000/api`;
  }

  return envBase;
}

const DEFAULT_BASE = resolveApiBaseUrl();

const BASE_PATH = import.meta.env.BASE_URL || '/cenima-website/';

export const API_BASE_URL = DEFAULT_BASE;
export const API_ORIGIN =
  DEFAULT_BASE && DEFAULT_BASE.startsWith('http')
    ? DEFAULT_BASE.replace(/\/api\/?$/, '')
    : '';
export const FALLBACK_POSTER = `${BASE_PATH}posters/fallback.svg`;

export function resolvePosterUrl(url) {
  if (!url || typeof url !== 'string') return FALLBACK_POSTER;
  const trimmed = url.trim();
  if (!trimmed) return FALLBACK_POSTER;
  if (/^(https?:\/\/|data:image\/|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/uploads/')) {
    return API_ORIGIN ? `${API_ORIGIN}${trimmed}` : trimmed;
  }
  if (trimmed.startsWith('/posters/') || trimmed.startsWith('posters/')) {
    return `${BASE_PATH}${trimmed.replace(/^\/+/, '')}`;
  }
  return trimmed;
}

export function handlePosterError(e) {
  if (!e?.currentTarget) return;
  if (e.currentTarget.dataset.fallbackApplied === '1') return;
  e.currentTarget.dataset.fallbackApplied = '1';
  e.currentTarget.src = FALLBACK_POSTER;
}

export function centsToInputValue(cents, currency = 'IQD') {
  const num = Number(cents || 0) / 100;
  return currency === 'IQD' ? String(Math.round(num)) : num.toFixed(2);
}

export function inputValueToCents(value, currency = 'IQD') {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return currency === 'IQD' ? Math.round(num) * 100 : Math.round(num * 100);
}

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
