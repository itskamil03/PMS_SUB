// Small helpers shared by the Access Control tabs.

/** "1.2.3.4" or "1.2.3.0/24" (IPv4). Mirrors the server check in demo/server.mjs. */
export function isValidIpOrCidr(v) {
  const [addr, bits, extra] = String(v || '').trim().split('/');
  if (extra !== undefined) return false;
  const p = addr.split('.');
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return false;
  return bits === undefined || (/^\d{1,2}$/.test(bits) && Number(bits) <= 32);
}

export const METHOD_LABELS = { method_email: 'OTP (Email)', method_sms: 'OTP (SMS)', method_app: 'Authenticator App' };

/** One 2FA row per admin: the stored status, or "Disabled" when nothing is stored yet. */
export function mergeTwoFactor(admins, rows) {
  return (admins || []).map((a) => {
    const r = (rows || []).find((x) => Number(x.user_id) === Number(a.id));
    return { id: r?.id || null, user_id: a.id, user_name: a.name, email: a.email, mobile: a.mobile || '', role_name: a.role_name, status: r?.status || 'Disabled', method: r?.method || '', last_enabled: r?.last_enabled || null };
  });
}

export const POLICY_TYPES = ['Data Access', 'Company Access', 'Data Control', 'RBAC', 'Data Protection', 'Security', 'Session Control'];
export const POLICY_TONE = { 'Data Access': 'blue', 'Company Access': 'purple', 'Data Control': 'green', RBAC: 'amber', 'Data Protection': 'pink', Security: 'blue', 'Session Control': 'purple' };
/** Every rule here is enforced by the server (demo/enforcement.mjs); `hint` is shown under the checkbox. */
export const POLICY_RULES = [
  ['restrict_billing', 'Block access to billing data', 'Invoices and payments return "access denied".'],
  ['assigned_companies_only', 'Allow access to only assigned companies', 'Lists show only companies on the Company Access tab; other companies are denied.'],
  ['mask_sensitive', 'Mask PAN, GSTIN, bank details and payment references', 'Values are replaced with ****1234 in every response.'],
  ['require_2fa', 'Require 2FA to open billing and admin areas', 'Users whose 2FA status is not Enabled are denied billing, admin and settings changes.'],
  ['business_hours_login', 'Allow sign-in only during business hours', 'Uses the business hours below. Super Admin is never locked out.'],
  ['no_delete_off_hours', 'Block deleting records outside business hours', 'Uses the business hours below. Super Admin is exempt.'],
];

export const SESSION_DEFAULTS = {
  enforce_password_policy: true, min_length: 8, expiry_days: 90, require_uppercase: true, require_lowercase: true, require_number: true, require_special: true,
  prevent_reuse: false, reuse_count: 5, force_change_first_login: true, disallow_weak: true, password_warning_days: 14,
  enable_attempt_policy: true, max_attempts: 5, lock_minutes: 30, notify_on_lockout: true,
  inactivity_minutes: 30, absolute_hours: 8, logout_on_close: true, expiry_warning: true, warning_minutes: 5, invalidate_on_password_change: true, invalidate_on_role_change: true,
  concurrent: 'single', max_sessions: 2,
};
export const TWO_FACTOR_DEFAULTS = { enabled: true, enforcement: 'all', role_ids: [], method_email: true, method_sms: true, method_app: true, show_recovery_codes: true, allow_regenerate: true, require_new_device: false, remember_device: false, remember_days: 30 };
