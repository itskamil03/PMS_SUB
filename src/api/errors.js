/**
 * Shared API error handling.
 *
 * Rule for every service in this app: a failed request MUST throw.
 * Never return the request body or `{ success: true }` on failure; the
 * page decides what to show the user.
 */

/** A normalised error thrown by services. */
export class ApiError extends Error {
  constructor(message, { status = null, fieldErrors = null, data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.data = data;
  }
}

const firstString = (value) => {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return firstString(value[0]);
  if (typeof value === 'object') return firstString(Object.values(value)[0]);
  return String(value);
};

/** Build a readable message from a DRF / axios error payload. */
export const getErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (error instanceof ApiError) return error.message;

  // No response at all = the server could not be reached (check before reading error.message).
  if (!error.response && (error.message === 'Network Error' || error.code === 'ERR_NETWORK')) {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.';

  const data = error.response?.data ?? error.data ?? error;
  if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) return data;
  if (data && typeof data === 'object') {
    if (data.errors && typeof data.errors === 'object') return firstString(data.errors);
    const direct = data.detail || data.message || data.error || data.msg;
    if (direct) return firstString(direct);
    if (data.errors) return firstString(data.errors);
    // DRF field errors: { field: ["msg"] }
    const fieldMsg = firstString(data);
    if (fieldMsg) return fieldMsg;
  }
  if (error.message === 'Network Error') {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  return error.message || fallback;
};

/** Convert anything thrown by axios into an ApiError. */
export const toApiError = (error, fallback) => {
  if (error instanceof ApiError) return error;
  const status = error?.response?.status ?? null;
  const data = error?.response?.data ?? null;
  const fieldErrors =
    data?.errors && typeof data.errors === 'object'
      ? data.errors
      : data && typeof data === 'object' && !Array.isArray(data) && !data.detail && !data.message
        ? data
        : null;
  return new ApiError(getErrorMessage(error, fallback), { status, fieldErrors, data });
};

/** Throw a validation error when a required field is missing (no silent defaults). */
export const requireField = (value, label) => {
  if (value === undefined || value === null || value === '' || Number.isNaN(value)) {
    throw new ApiError(`${label} is required.`, { status: 400 });
  }
  return value;
};

/** Parse a positive integer id, or return null (never a guessed default). */
export const toId = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(typeof value === 'object' ? value.id ?? value.value : value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Normalise list-shaped API responses. */
export const toList = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.results)) return res.results;
  if (Array.isArray(res?.data?.results)) return res.data.results;
  return [];
};

/** Local calendar date as YYYY-MM-DD (avoids the UTC off-by-one of toISOString). */
export const localDate = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
