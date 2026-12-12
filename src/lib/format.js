/* ── System Configuration (Settings > System Configuration) ──
 * The chosen date format, time format, timezone, currency and language are cached in localStorage and applied here.
 * With nothing configured every function below behaves exactly as before (en-IN, 12h time, browser timezone, INR). */
export const SYSTEM_DEFAULTS = { date_format: 'DD MMM YYYY', time_format: '12h', timezone: '', currency: 'INR', language: 'en-IN', fy_start_month: 4 };
const CACHE_KEY = 'vd_system_config';
let sys = null;
let requested = false;

const readCache = () => {
  try { return JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null') || {}; } catch { return {}; }
};
/** Current effective settings (cached copy merged over the defaults). */
export const getSystemFormat = () => {
  if (typeof window === 'undefined') return SYSTEM_DEFAULTS;
  if (!sys) sys = { ...SYSTEM_DEFAULTS, ...readCache() };
  return sys;
};
/** Apply (and remember) settings saved on the System Configuration screen. */
export const setSystemFormat = (v) => {
  sys = { ...SYSTEM_DEFAULTS, ...(v || {}) };
  if (typeof window !== 'undefined') { try { window.localStorage.setItem(CACHE_KEY, JSON.stringify(sys)); } catch { /* storage full or blocked */ } }
};
// Fetch the saved settings once per page load, after sign-in. Roles without Settings access get a 403 and simply keep the defaults.
const ensureLoaded = () => {
  if (requested || typeof window === 'undefined' || !window.localStorage.getItem('vd_panel_token')) return;
  requested = true;
  import('../api/client').then((m) => m.api.get('/config/system-config')).then((v) => { if (v) setSystemFormat(v); }).catch(() => {});
};
const cfg = () => { ensureLoaded(); return getSystemFormat(); };
/** Run `fn` as if `settings` were saved (used for live previews; nothing is stored). */
export const withSystemFormat = (settings, fn) => {
  const prev = sys; sys = { ...SYSTEM_DEFAULTS, ...settings };
  try { return fn(); } finally { sys = prev; }
};

const CURRENCIES = { INR: { symbol: '₹', locale: 'en-IN' }, USD: { symbol: '$', locale: 'en-US' }, EUR: { symbol: '€', locale: 'de-DE' }, GBP: { symbol: '£', locale: 'en-GB' }, AED: { symbol: 'AED ', locale: 'en-US' } };
export const CURRENCY_CODES = Object.keys(CURRENCIES);
export const currencySymbol = () => (CURRENCIES[cfg().currency] || CURRENCIES.INR).symbol;

/** Amounts are formatted, not converted: the stored numbers are in the base currency. */
export const inr = (n) => {
  const c = CURRENCIES[cfg().currency] || CURRENCIES.INR;
  return `${c.symbol}${Number(n || 0).toLocaleString(c.locale)}`;
};

const tzOpt = (tz) => (tz ? { timeZone: tz } : {});
const fmtDatePart = (dt, dateOnly) => {
  const c = cfg(); const tz = dateOnly ? '' : c.timezone;
  if (c.date_format === 'DD MMM YYYY') return dt.toLocaleDateString(c.language, { day: 'numeric', month: 'short', year: 'numeric', ...tzOpt(tz) });
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', ...tzOpt(tz) }).formatToParts(dt).map((x) => [x.type, x.value]));
  return c.date_format === 'MM/DD/YYYY' ? `${p.month}/${p.day}/${p.year}` : c.date_format === 'YYYY-MM-DD' ? `${p.year}-${p.month}-${p.day}` : `${p.day}/${p.month}/${p.year}`;
};

export const fmtDate = (d) => {
  if (!d) return '—';
  const dateOnly = String(d).length <= 10;
  const dt = new Date(dateOnly ? `${d}T00:00:00` : d);
  return Number.isNaN(dt.getTime()) ? '—' : fmtDatePart(dt, dateOnly);
};

export const fmtDateTime = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  const c = cfg();
  return `${fmtDatePart(dt, false)}, ${dt.toLocaleTimeString(c.language, { hour: '2-digit', minute: '2-digit', hour12: c.time_format !== '24h', ...tzOpt(c.timezone) })}`;
};

/** Financial year containing `d`, e.g. "FY 2026-27" with an April start (or "FY 2026" when it starts in January). */
export const financialYear = (d = new Date(), startMonth = cfg().fy_start_month) => {
  const m = Number(startMonth) || 4; const y = d.getFullYear();
  if (m === 1) return `FY ${y}`;
  const from = d.getMonth() + 1 >= m ? y : y - 1;
  return `FY ${from}-${String((from + 1) % 100).padStart(2, '0')}`;
};

export const localDate = (d = new Date()) => {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

export const addMonths = (iso, months) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setMonth(d.getMonth() + months);
  d.setDate(d.getDate() - 1); // 1 Jan → 31 Dec
  return localDate(d);
};

export const pct = (used, limit) => (limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0);
