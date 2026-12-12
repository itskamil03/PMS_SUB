/** Helpers shared by the licence and renewal screens (not a route). */

/** "Reset to Default" values for Licence Settings; keep in step with demo/seeds/licences.mjs. */
export const DEFAULT_SETTINGS = {
  key_validity_days: 365, default_activation_limit: 1, allow_reactivation: true,
  activation_mode: 'online', validation_interval: 'Daily', offline_grace_days: 7, bind_company_id: true, bind_domain: false, bind_ip: false, prevent_key_sharing: true, auto_expire_after_end: true,
  renewal_reminder: true, expiry_reminder_days: 30, reminder_frequency_days: 3, allow_plan_change: true,
  allow_manual_suspension: true, auto_suspend_on: 'Never', payment_grace_days: 3, notify_on_suspension: true,
  default_max_users: 25, default_max_projects: 50, default_storage_gb: 20, enforce_plan_limits: true,
  email_activation_key: true, email_assignment: true, email_renewal_reminder: true, email_expiry: true, email_suspension: true,
  allow_company_view: true, show_expiry_warning: true, usage_alerts: false,
};

export const SUSPEND_REASONS = ['Payment Overdue', 'Manual Suspension', 'Policy Violation', 'Usage Limit Exceeded'];

/** Maps a stored reason to one of the four reasons (case-insensitive) or 'Other'. */
export function reasonKind(reason) {
  const r = String(reason || '').trim().toLowerCase();
  if (!r) return 'Other';
  const hit = SUSPEND_REASONS.find((x) => x.toLowerCase() === r);
  if (hit) return hit;
  if (r.startsWith('payment')) return 'Payment Overdue';
  if (r.startsWith('manual')) return 'Manual Suspension';
  if (r.startsWith('policy')) return 'Policy Violation';
  if (r.startsWith('usage')) return 'Usage Limit Exceeded';
  return 'Other';
}
export const REASON_TONE = { 'Payment Overdue': 'red', 'Manual Suspension': 'blue', 'Policy Violation': 'purple', 'Usage Limit Exceeded': 'amber', Other: 'grey' };

const day = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00`);
/** Whole days from today until the date (negative when past). */
export const daysUntil = (iso) => (iso ? Math.round((day(iso) - day(new Date().toISOString().slice(0, 10))) / 86400000) : null);
/** Whole days since the date, using local calendar dates. */
export const daysSince = (iso) => { const d = daysUntil(iso); return d === null ? null : -d; };
export const withinDays = (iso, n) => { const d = daysSince(iso); return d !== null && d >= 0 && d <= n; };

export const gb = (n) => `${Number(n || 0).toLocaleString('en-IN')} GB`;
export const ofLimit = (used, limit, unit = '') => `${Number(used || 0).toLocaleString('en-IN')}${unit} / ${Number(limit || 0).toLocaleString('en-IN')}${unit}`;

/** Downloads rows as a CSV file. */
export function downloadCsv(filename, head, rows) {
  const lines = [head, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}

/** Fills {{placeholders}} in an email template. */
export function fillTemplate(text, vars) {
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== '' ? vars[k] : m));
}
