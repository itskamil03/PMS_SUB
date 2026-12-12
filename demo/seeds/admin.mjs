/**
 * Extra demo data for the "admin" screens, served by the generic /store and /config endpoints.
 *   store:  { <name>: { module: '<permission module>', rows: [ { id, ... } ] } }   -> GET/POST/PATCH/DELETE /api/store/<name>[/:id]
 *   config: { <name>: { module: '<permission module>', value: { ... } } }          -> GET/PUT /api/config/<name>
 */

// ── Access Control + Activity Logs (owned by the access/logs screens) ──────────
const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const ca = (id, user_id, user_name, company_id, company_name, level, from, to) => ({ id, user_id, user_name, company_id, company_name, level, valid_from: from, valid_to: to, active: true, is_default: false });
const ip = (id, type, cidr, apply_to, user_ids, company_name, description, active = true) => ({ id, type, cidr, apply_to, user_ids, company_id: null, company_name, description, active });
const pol = (id, name, type, description, apply_to, targets, rules, active = true) => ({ id, name, type, description, apply_to, targets, rules, active });
const tf = (id, user_id, status, method, hoursAgo) => ({ id, user_id, status, method, last_enabled: hoursAgo === null ? null : new Date(Date.now() - hoursAgo * 3600000).toISOString() });

const accessStore = {
  'company-access': { module: 'admin', rows: [
    ca(1, 2, 'Neha Billing', 1, 'Khetan Group Pvt. Ltd.', 'View Only', d(-60), d(300)),
    ca(2, 3, 'Ravi Support', 2, 'Srinath Industries', 'Full Access', d(-60), d(300)),
    ca(3, 3, 'Ravi Support', 3, 'Prakriti Solar Pvt. Ltd.', 'Manage Only', d(-30), d(335)),
    ca(4, 5, 'Rhea Mukherjee', 4, 'Bright Solutions', 'Manage Only', d(-20), d(160)),
    ca(5, 5, 'Rhea Mukherjee', 5, 'NextGen Software Pvt. Ltd.', 'Full Access', d(-20), d(160)),
    ca(6, 6, 'Dev Malhotra', 6, 'Innovate Tech India', 'View Only', d(-10), d(90)),
    ca(7, 7, 'Isha Kapoor', 7, 'Sigma Manufacturing', 'Manage Only', d(-5), d(360)),
    ca(8, 4, 'Vikas Viewer', 1, 'Khetan Group Pvt. Ltd.', 'View Only', d(-90), ''),
  ] },
  'ip-rules': { module: 'admin', rows: [
    ip(1, 'allow', '203.0.113.10', 'all', [], 'All Companies', 'Jamshedpur office'),
    ip(2, 'allow', '203.0.113.0/24', 'all', [], 'All Companies', 'Corporate network'),
    ip(3, 'allow', '198.51.100.0/24', 'specific', [3], 'Khetan Group Pvt. Ltd.', 'Support team VPN'),
    ip(4, 'block', '192.0.2.45', 'all', [], 'All Companies', 'Suspicious access'),
    ip(5, 'block', '192.0.2.0/24', 'all', [], 'All Companies', 'Restricted region'),
    ip(6, 'allow', '198.51.100.77', 'specific', [5], 'Srinath Industries', 'Manager home VPN'),
    ip(7, 'allow', '203.0.114.0/24', 'all', [], 'All Companies', 'Branch office', false),
  ] },
  'two-factor-users': { module: 'admin', rows: [
    tf(1, 1, 'Enabled', 'Authenticator App', 30), tf(2, 2, 'Enabled', 'OTP (Email)', 100), tf(3, 3, 'Enabled', 'OTP (SMS)', 200),
    tf(4, 4, 'Pending Setup', '', null), tf(5, 5, 'Enabled', 'Authenticator App', 400), tf(6, 6, 'Pending Setup', '', null),
  ] },
  // Every rule below is enforced by the demo server (see demo/enforcement.mjs). Seeded policies target a few users/roles so the demo logins keep working.
  'access-policies': { module: 'admin', rows: [
    pol(1, 'Billing Data Restriction', 'Data Access', 'Blocks invoices and payments for the selected users.', 'users', [9], ['restrict_billing']),
    pol(2, 'Assigned Companies Only', 'Company Access', 'Support and Manager roles see only the companies assigned to them (Company Access tab).', 'roles', [3, 5], ['assigned_companies_only']),
    pol(3, 'Sensitive Data Masking', 'Data Protection', 'Masks PAN, GSTIN, bank details and payment references for Managers.', 'roles', [5], ['mask_sensitive']),
    pol(4, '2FA for Billing', 'Security', 'Billing Manager must have two-factor authentication enabled to open billing.', 'roles', [2], ['require_2fa']),
    pol(5, 'Business Hours Sign-in', 'Session Control', 'Staff outside the Super Admin role may sign in only during business hours (see Business hours below).', 'roles', [4], ['business_hours_login'], false),
    pol(6, 'No Deletes Off Hours', 'Data Control', 'Blocks deleting records outside business hours.', 'all', [], ['no_delete_off_hours'], false),
  ] },
};

const accessConfig = {
  'access-policy': { module: 'admin', value: { enforce_ip_rules: false } },
  // business hours used by the business_hours_login and no_delete_off_hours rules (server clock; days: 0 = Sunday)
  'access-hours': { module: 'admin', value: { start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] } },
  'session-policy': { module: 'admin', value: {
    enforce_password_policy: true, min_length: 8, expiry_days: 90, require_uppercase: true, require_lowercase: true, require_number: true, require_special: true,
    prevent_reuse: false, reuse_count: 5, force_change_first_login: true, disallow_weak: true, password_warning_days: 14,
    enable_attempt_policy: true, max_attempts: 5, lock_minutes: 30, notify_on_lockout: true,
    inactivity_minutes: 30, absolute_hours: 8, logout_on_close: true, expiry_warning: true, warning_minutes: 5, invalidate_on_password_change: true, invalidate_on_role_change: true,
    concurrent: 'single', max_sessions: 2,
  } },
  'two-factor': { module: 'admin', value: {
    enabled: true, enforcement: 'all', role_ids: [], method_email: true, method_sms: true, method_app: true,
    show_recovery_codes: true, allow_regenerate: true, require_new_device: false, remember_device: false, remember_days: 30,
  } },
};

/** Demo activity history; the server adds real entries as people use the panel. Newest first. */
const SEED_CHANGES = {
  'Updated subscription': [{ field: 'Plan Name', from: 'Standard (Annual)', to: 'Pro (Annual)' }, { field: 'User Limit', from: 50, to: 100 }, { field: 'Storage Limit', from: '100 GB', to: '250 GB' }],
  'Updated company': [{ field: 'Contact Phone', from: '+91 98700 11111', to: '+91 98700 22222' }, { field: 'City', from: 'Jamshedpur', to: 'Ranchi' }],
};

export function buildActivityLogs(db) {
  const who = (id) => db.admins.find((a) => a.id === id) || { id: null, name: 'System', role: 0 };
  const rows = [
    [1, 'Created company', 'Create', 'Companies', 7, 'Company "Sigma Manufacturing" registered', 'Success', '203.0.113.10', 'Google Chrome 126', 'Windows', 'Desktop', 1],
    [3, 'Generated licence key', 'Create', 'Licences', 7, 'Licence key generated and emailed', 'Success', '203.0.113.21', 'Microsoft Edge 126', 'Windows', 'Desktop', 3],
    [5, 'Updated subscription', 'Update', 'Subscriptions', 2, 'Subscription limits changed', 'Info', '198.51.100.77', 'Google Chrome 126', 'macOS', 'Desktop', 5],
    [2, 'Recorded payment', 'Create', 'Billing', 1, 'Payment recorded against the annual invoice', 'Success', '203.0.113.30', 'Firefox 127', 'Windows', 'Desktop', 7],
    [1, 'Updated role', 'Update', 'Admin & Access', null, 'Role "Support" permissions updated', 'Info', '203.0.113.10', 'Google Chrome 126', 'Windows', 'Desktop', 9],
    [1, 'Suspended licence', 'Security', 'Licences', 6, 'Payment overdue', 'Warning', '203.0.113.10', 'Google Chrome 126', 'Windows', 'Desktop', 26],
    [4, 'User login', 'Login', 'Admin & Access', null, 'Signed in as viewer@vd.demo', 'Info', '203.0.113.44', 'Safari 17', 'macOS', 'Desktop', 28],
    [null, 'Failed login attempt', 'Failed Login', 'Admin & Access', null, 'Invalid password for billing@vd.demo (attempt 2)', 'Error', '192.0.2.45', 'Firefox 127', 'Linux', 'Desktop', 30],
    [1, 'Deleted company', 'Delete', 'Companies', null, 'Test Company Pvt. Ltd.', 'Warning', '203.0.113.10', 'Google Chrome 126', 'Windows', 'Desktop', 50],
    [3, 'User logout', 'Logout', 'Admin & Access', null, '', 'Info', '203.0.113.21', 'Microsoft Edge 126', 'Windows', 'Desktop', 52],
    [1, 'Updated company', 'Update', 'Companies', 3, 'Company contact details updated', 'Success', '203.0.113.10', 'Google Chrome 126', 'Windows', 'Desktop', 60],
  ];
  return rows.map(([uid, action, type, module, comp, details, severity, ipAddr, browser, os, device, hrs], i) => {
    const u = who(uid); const at = new Date(Date.now() - hrs * 3600000);
    const c = comp ? db.companies.find((x) => x.id === comp) : null;
    return { id: i + 1, code: `ACT-${at.toISOString().slice(0, 10).replace(/-/g, '')}-${String(i + 1).padStart(5, '0')}`, at: at.toISOString(), user: uid === null ? 'Unknown' : u.name, user_id: u.id, role: db.roles.find((r) => r.id === u.role)?.name || '', action, action_type: type, module, company: c?.name || '', company_id: c?.id || null, details, severity, ip: ipAddr, browser, os, device, user_agent: '', changes: SEED_CHANGES[action] || [] };
  });
}

export default { store: { ...accessStore }, config: { ...accessConfig } };
