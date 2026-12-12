import axios from 'axios';
import { toApiError } from './errors';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
const TOKEN_KEY = 'vd_panel_token';

export const getToken = () => (typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY));
export const setToken = (t) => window.localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => window.localStorage.removeItem(TOKEN_KEY);

const http = axios.create({ baseURL: API_URL, timeout: 20000 });
http.interceptors.request.use((cfg) => {
  const t = getToken();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});
http.interceptors.response.use((r) => r, (err) => {
  if (err.response?.status === 401 && typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    clearToken();
    window.location.assign('/login');
  }
  return Promise.reject(err);
});

const call = async (fn, fallback) => {
  try { return (await fn()).data; } catch (e) { throw toApiError(e, fallback); }
};

/** Thin REST helpers; every call throws an ApiError with a readable message. */
export const api = {
  get: (path, params) => call(() => http.get(path, { params }), 'Could not load the data.'),
  post: (path, body) => call(() => http.post(path, body ?? {}), 'Could not save. Please try again.'),
  patch: (path, body) => call(() => http.patch(path, body), 'Could not save. Please try again.'),
  put: (path, body) => call(() => http.put(path, body), 'Could not save. Please try again.'),
  del: (path) => call(() => http.delete(path), 'Could not delete.'),
};
