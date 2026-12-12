import { localDate } from '@/lib/format';

export const SEVERITIES = ['Success', 'Info', 'Warning', 'Error', 'Critical'];
export const SEVERITY_TONE = { Success: 'success', Info: 'info', Warning: 'warning', Error: 'danger', Critical: 'danger' };
export const MODULE_TONE = { Companies: 'blue', Subscriptions: 'purple', Licences: 'amber', Billing: 'green', Usage: 'blue', Notifications: 'purple', 'Admin & Access': 'pink', Settings: 'grey' };

/** Security events = Warning / Error / Critical entries in Admin & Access (logins, roles, policies). */
export const isSecurityEvent = (l) => l.module === 'Admin & Access' && ['Warning', 'Error', 'Critical'].includes(l.severity);
/** Critical changes = Warning / Critical entries elsewhere (deletions, suspensions, key regeneration). */
export const isCriticalChange = (l) => l.module !== 'Admin & Access' && ['Warning', 'Critical'].includes(l.severity);

export const logDay = (l) => localDate(new Date(l.at));

const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
export function downloadCsv(filename, lines) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines.map((r) => r.map(q).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
export const LOG_HEAD = ['Activity ID', 'Date & Time', 'User', 'Role', 'Action', 'Module', 'Company', 'Details', 'Severity', 'IP address', 'Browser', 'OS'];
export const logRow = (l) => [l.code, new Date(l.at).toLocaleString('en-IN'), l.user, l.role, l.action, l.module, l.company, l.details, l.severity, l.ip, l.browser, l.os];
