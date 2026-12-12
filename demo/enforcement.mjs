/**
 * Pure helpers for the security settings the demo server ENFORCES (unit tested in tests/security-enforcement.test.mjs).
 * They are also the written rules for the real backend.
 */
const DAY = 86400000;
const dateOnly = (d) => (d instanceof Date ? d : new Date(d)).toISOString().slice(0, 10);

/**
 * Password age rules from `config/session-policy` + the admin record.
 *  - expiry_days (0 = never) when enforce_password_policy is on
 *  - force_password_change on the user (set when created with "force change on first login", or after an admin reset)
 * Returns { must_change, reason: ''|'forced'|'expired', expires_in_days: number|null, expires_on: 'YYYY-MM-DD'|null, warn }
 */
export function passwordStatus(admin, policy, now = new Date()) {
  const p = policy || {};
  const days = p.enforce_password_policy === false ? 0 : Number(p.expiry_days) || 0;
  const changed = admin?.password_changed_at ? new Date(admin.password_changed_at) : null;
  let expiresIn = null; let expiresOn = null;
  if (days > 0 && changed && !Number.isNaN(changed.getTime())) {
    const due = new Date(changed.getTime() + days * DAY);
    expiresIn = Math.ceil((due.getTime() - now.getTime()) / DAY);
    expiresOn = dateOnly(due);
  }
  const forced = Boolean(admin?.force_password_change);
  const expired = expiresIn !== null && expiresIn <= 0;
  const warnDays = Number(p.password_warning_days) || 0;
  return { must_change: forced || expired, reason: forced ? 'forced' : expired ? 'expired' : '', expires_in_days: expiresIn, expires_on: expiresOn, warn: expiresIn !== null && expiresIn > 0 && warnDays > 0 && expiresIn <= warnDays };
}

/** Account expiry date (admin.login_expiry 'YYYY-MM-DD'): the account may sign in through that day, not after it. */
export function accountExpired(admin, now = new Date()) {
  const d = String(admin?.login_expiry || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && dateOnly(now) > d;
}

const hm = (s, fallback) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : fallback; };
/** hours = { start:'09:00', end:'18:00', days:[1..5] } (0 = Sunday). Uses the server's local clock. */
export function isBusinessTime(now, hours) {
  const h = hours || {}; const days = Array.isArray(h.days) ? h.days.map(Number) : [1, 2, 3, 4, 5];
  if (!days.includes(now.getDay())) return false;
  const mins = now.getHours() * 60 + now.getMinutes();
  return mins >= hm(h.start, 540) && mins < hm(h.end, 1080);
}

/** Active access policies that apply to this user (apply_to all | users | roles). "Selected companies" is not offered any more and never matches. */
export function policiesFor(user, policies) {
  return (policies || []).filter((p) => p.active !== false && (p.apply_to === 'all' || ((p.apply_to === 'users' || p.apply_to === 'roles') && (p.targets || []).map(Number).includes(Number(p.apply_to === 'users' ? user?.id : user?.role)))));
}
export const hasRule = (list, rule) => list.some((p) => (p.rules || []).includes(rule));

/** Companies a user may use under "assigned companies only": active rows of store/company-access inside their date window. */
export function assignedCompanyIds(userId, rows, now = new Date()) {
  const d = dateOnly(now);
  return new Set((rows || []).filter((r) => Number(r.user_id) === Number(userId) && r.active !== false && (!r.valid_from || r.valid_from <= d) && (!r.valid_to || r.valid_to >= d)).map((r) => Number(r.company_id)));
}

/** "AABCV1234K" -> "******234K". */
export const maskValue = (s) => { const t = String(s ?? ''); return t.length <= 4 ? '****' : `${'*'.repeat(Math.min(6, t.length - 4))}${t.slice(-4)}`; };
const MASK_KEYS = new Set(['pan', 'gstin', 'bank_details', 'account_number', 'ifsc', 'reference']);
/** Remove (in place) masked values such as "******234K" from a request body, so a masked screen can never overwrite the real data. */
export function stripMasked(body) {
  if (Array.isArray(body)) { body.forEach(stripMasked); return body; }
  if (body && typeof body === 'object') for (const [k, v] of Object.entries(body)) { if (MASK_KEYS.has(k) && typeof v === 'string' && v.includes('*')) delete body[k]; else stripMasked(v); }
  return body;
}
/** Deep copy with PAN, GSTIN, bank details and payment references masked. */
export function maskSensitive(data) {
  if (Array.isArray(data)) return data.map(maskSensitive);
  if (data && typeof data === 'object') return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, MASK_KEYS.has(k) && typeof v === 'string' && v ? maskValue(v) : maskSensitive(v)]));
  return data;
}
