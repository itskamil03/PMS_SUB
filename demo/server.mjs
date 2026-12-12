/**
 * Local demo API for the Subscription Panel. In memory, no dependencies.
 * It is also the written CONTRACT for the real backend: same URLs, same
 * fields, same business rules (see API_CONTRACT.md).
 *
 *   node demo/server.mjs   →  http://localhost:8788/api
 */
import { buildExtras } from './seeds/index.mjs';
import { buildActivityLogs } from './seeds/admin.mjs';
import { DEFAULT_SETTINGS as NOTIFICATION_DEFAULTS } from './seeds/notifications.mjs';
import { accountExpired, assignedCompanyIds, hasRule, isBusinessTime, maskSensitive, passwordStatus, policiesFor, stripMasked } from './enforcement.mjs';
import { buildScheduled } from './schedules.mjs';
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const DEMO_PASSWORD = 'Demo@1234';

// ── access control helpers (pure, unit tested in tests/access.test.mjs) ────────
export const normalizeIp = (ip) => String(ip || '').trim().replace(/^::ffff:/i, '');
export const isLocalIp = (ip) => { const n = normalizeIp(ip); return n === '' || n === '::1' || n === 'localhost' || /^127\./.test(n); };
const ipv4ToInt = (s) => { const p = String(s).split('.'); if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null; return p.reduce((a, x) => a * 256 + Number(x), 0); };
/** True for "1.2.3.4" or "1.2.3.0/24" (IPv4). */
export const isValidIpOrCidr = (v) => {
  const [addr, bits, extra] = String(v || '').trim().split('/');
  if (extra !== undefined || ipv4ToInt(addr) === null) return false;
  return bits === undefined || (/^\d{1,2}$/.test(bits) && Number(bits) <= 32);
};
/** Does an IPv4 address fall inside a single address or CIDR range? Invalid input never matches. */
export function ipInCidr(ip, cidr) {
  if (!isValidIpOrCidr(cidr)) return false;
  const a = ipv4ToInt(normalizeIp(ip)); if (a === null) return false;
  const [base, bits] = String(cidr).trim().split('/');
  const b = ipv4ToInt(base); const n = bits === undefined ? 32 : Number(bits);
  if (n === 0) return true;
  const size = 2 ** (32 - n);
  return Math.floor(a / size) === Math.floor(b / size);
}
/**
 * Decide whether a client IP may sign in. rules: [{type:'allow'|'block', cidr, apply_to:'all'|'specific', user_ids, active}].
 * Localhost is always allowed. Block rules win; if any allow rule applies to the user, the IP must match one of them.
 */
export function evaluateIpAccess(ip, rules, user, enforce) {
  if (!enforce || isLocalIp(ip)) return { allowed: true };
  const live = (rules || []).filter((r) => r.active !== false && isValidIpOrCidr(r.cidr));
  const applies = (r) => r.apply_to !== 'specific' || (user && (r.user_ids || []).map(Number).includes(Number(user.id)));
  const blocked = live.find((r) => r.type === 'block' && applies(r) && ipInCidr(ip, r.cidr));
  if (blocked) return { allowed: false, reason: `Sign-in from ${normalizeIp(ip)} is blocked by an IP restriction.` };
  const allows = live.filter((r) => r.type === 'allow' && applies(r));
  if (allows.length && !allows.some((r) => ipInCidr(ip, r.cidr))) return { allowed: false, reason: `Sign-in from ${normalizeIp(ip)} is not on the list of allowed IP addresses.` };
  return { allowed: true };
}

const WEAK_PASSWORDS = ['password', 'password1', 'password123', 'qwerty123', '12345678', '123456789', 'admin123', 'welcome1', 'letmein1', 'abc12345', 'iloveyou1'];
/**
 * Password policy check, shared by every place that sets a password.
 * policy = the `config/session-policy` document. Returns a list of readable problems ([] = ok).
 * Does nothing when policy.enforce_password_policy is false.
 */
export function checkPasswordPolicy(password, policy) {
  const p = policy || {}; const pw = String(password ?? ''); const out = [];
  if (p.enforce_password_policy === false) return out;
  const min = Number(p.min_length) || 8;
  if (pw.length < min) out.push(`Use at least ${min} characters.`);
  if (p.require_uppercase && !/[A-Z]/.test(pw)) out.push('Include at least one uppercase letter.');
  if (p.require_lowercase && !/[a-z]/.test(pw)) out.push('Include at least one lowercase letter.');
  if (p.require_number && !/\d/.test(pw)) out.push('Include at least one number.');
  if (p.require_special && !/[^A-Za-z0-9]/.test(pw)) out.push('Include at least one special character.');
  if (p.disallow_weak && WEAK_PASSWORDS.includes(pw.toLowerCase())) out.push('This password is too common. Choose a less guessable one.');
  return out;
}

/** Browser / OS / device summary from a User-Agent header. */
export function parseUserAgent(ua) {
  const s = String(ua || ''); if (!s) return { browser: '', os: '', device: '', summary: '' };
  let browser = 'Unknown browser';
  const m = (re) => (s.match(re) || [])[1];
  if (/Edg\//.test(s)) browser = `Microsoft Edge ${(m(/Edg\/(\d+)/) || '')}`;
  else if (/OPR\//.test(s)) browser = `Opera ${m(/OPR\/(\d+)/) || ''}`;
  else if (/Firefox\//.test(s)) browser = `Firefox ${m(/Firefox\/(\d+)/) || ''}`;
  else if (/Chrome\//.test(s)) browser = `Google Chrome ${m(/Chrome\/(\d+)/) || ''}`;
  else if (/Safari\//.test(s) && /Version\//.test(s)) browser = `Safari ${m(/Version\/(\d+)/) || ''}`;
  else if (/node|undici|axios|curl/i.test(s)) browser = 'API client';
  let os = '';
  if (/Windows NT 10/.test(s)) os = 'Windows'; else if (/Windows/.test(s)) os = 'Windows';
  else if (/Android/.test(s)) os = 'Android'; else if (/iPhone|iPad|iOS/.test(s)) os = 'iOS';
  else if (/Mac OS X|Macintosh/.test(s)) os = 'macOS'; else if (/Linux/.test(s)) os = 'Linux';
  const device = /Mobile|Android|iPhone/.test(s) ? 'Mobile' : /iPad|Tablet/.test(s) ? 'Tablet' : 'Desktop';
  return { browser: browser.trim(), os, device, summary: [browser.trim(), os].filter(Boolean).join(' on ') };
}

const SECURITY_MODULE = 'Admin & Access';
/** Short action category for the Activity Logs filter ("Create", "Update", "Login" ...). */
export function actionType(action) {
  const a = String(action || '').toLowerCase();
  if (/failed login/.test(a)) return 'Failed Login';
  if (/logout/.test(a)) return 'Logout';
  if (/login|signed in/.test(a)) return 'Login';
  if (/^(created|added|generated|assigned|recorded|activated|licence activated)/.test(a)) return 'Create';
  if (/^(updated|changed|renewed|enabled|disabled|reset|resent|reactivated)/.test(a)) return 'Update';
  if (/^(deleted|removed)/.test(a)) return 'Delete';
  if (/^(suspended|regenerated|blocked|locked)/.test(a)) return 'Security';
  return 'Other';
}
/** [{field, from, to}] for the keys whose value changed (used for the Change Details drawer). */
export function diffFields(before, after, labels = {}) {
  const out = [];
  for (const k of Object.keys(after || {})) {
    if (['id', 'created_at'].includes(k)) continue;
    const a = JSON.stringify(before?.[k] ?? ''); const b = JSON.stringify(after[k] ?? '');
    if (a !== b) out.push({ field: labels[k] || k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), from: before?.[k] ?? '', to: after[k] ?? '' });
  }
  return out;
}

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + n); return d; };
const today = () => iso(new Date());
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000);
const MODULES = ['Project Management', 'Task Management', 'Kanban & Sprint', 'Resource Management', 'Time Tracking', 'Reports & Analytics', 'Document Management', 'Team Collaboration', 'Issue / Bug Tracking', 'Client Management', 'API Integration', 'SSO'];
const PANEL_MODULES = ['companies', 'subscriptions', 'licences', 'billing', 'usage', 'notifications', 'admin', 'settings'];
const all = (v) => Object.fromEntries(PANEL_MODULES.map((m) => [m, { view: v, add: v, edit: v, delete: v, manage: v }]));
const PERM_FLAGS = ['view', 'add', 'edit', 'delete', 'manage'];
/** Every panel module with all five flags as booleans; unknown modules/flags are dropped. */
const normPerms = (p) => Object.fromEntries(PANEL_MODULES.map((m) => [m, Object.fromEntries(PERM_FLAGS.map((f) => [f, Boolean(p?.[m]?.[f])]))]));

function keyChunk() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
  return Array.from(crypto.randomBytes(4), (b) => chars[b % chars.length]).join('');
}

export function buildSeed() {
  const t = new Date();
  const plans = [
    { id: 1, name: 'Basic', code: 'BAS', description: 'Small teams and startups.', price: 4800, billing: 'Annual', max_users: 25, max_projects: 50, storage_gb: 20, max_documents: 1000, modules: MODULES.slice(0, 4), active: true, popular: false, created_at: iso(addDays(-400, t)) },
    { id: 2, name: 'Professional', code: 'PRO', description: 'Growing teams with advanced needs.', price: 9600, billing: 'Annual', max_users: 100, max_projects: 200, storage_gb: 100, max_documents: 2500, modules: MODULES.slice(0, 10), active: true, popular: true, created_at: iso(addDays(-400, t)) },
    { id: 3, name: 'Enterprise', code: 'ENT', description: 'Large organisations with full control.', price: 24000, billing: 'Annual', max_users: 500, max_projects: 1000, storage_gb: 500, max_documents: 10000, modules: MODULES, active: true, popular: false, created_at: iso(addDays(-400, t)) },
  ];
  const co = (id, name, contact, email, city, state, industry, planId, startAgo, lengthDays, used, extra = {}) => ({
    company: { id, code: `VD-${String(id).padStart(5, '0')}`, name, registration_type: 'Private Limited', gstin: `20AAACK${1000 + id}M1Z5`, pan: `AAACK${1000 + id}M`, contact_name: contact, designation: 'Director', email, phone: `+91 98${70000000 + id * 1111}`, address: `Plot ${id + 10}, Industrial Area`, city, state, pin: '831013', country: 'India', industry, website: '', remarks: '', created_at: iso(addDays(-startAgo - 2, t)) },
    plan: planId, start: iso(addDays(-startAgo, t)), end: iso(addDays(-startAgo + lengthDays, t)), used, ...extra,
  });
  const seeds = [
    co(1, 'Khetan Group Pvt. Ltd.', 'Amit Khetan', 'amit@khetangroup.test', 'Jamshedpur', 'Jharkhand', 'Manufacturing', 2, 120, 365, { users: 67, projects: 142, storage: 48 }, {}),
    co(2, 'Srinath Industries', 'Priya Srinath', 'priya@srinath.test', 'Ranchi', 'Jharkhand', 'Manufacturing', 3, 200, 365, { users: 215, projects: 680, storage: 320 }, {}),
    co(3, 'Prakriti Solar Pvt. Ltd.', 'Rahul Mehta', 'rahul@prakriti.test', 'Bhopal', 'Madhya Pradesh', 'Energy', 2, 340, 365, { users: 92, projects: 188, storage: 96 }, {}),
    co(4, 'Bright Solutions', 'Amit Verma', 'amit@bright.test', 'Patna', 'Bihar', 'IT Services', 1, 355, 365, { users: 22, projects: 46, storage: 17 }, {}),
    co(5, 'NextGen Software Pvt. Ltd.', 'Neha Singh', 'neha@nextgen.test', 'Pune', 'Maharashtra', 'IT Services', 2, 380, 365, { users: 74, projects: 160, storage: 68 }, { expired: true }),
    co(6, 'Innovate Tech India', 'Vikram Gupta', 'vikram@innovate.test', 'Bengaluru', 'Karnataka', 'IT Services', 3, 60, 365, { users: 360, projects: 920, storage: 452 }, { suspended: 'Payment overdue' }),
    co(7, 'Sigma Manufacturing', 'Sandeep Rao', 'sandeep@sigma.test', 'Hyderabad', 'Telangana', 'Manufacturing', 2, 1, 365, { users: 0, projects: 0, storage: 0 }, { notActivated: true }),
  ];

  const db = { plans, companies: [], subscriptions: [], licences: [], events: [], invoices: [], payments: [], usage: [], logs: [], settings: null, roles: [], admins: [], seq: {} };
  let invN = 0; let payN = 0; let evN = 0;
  const ev = (licence, type, by, at, note = '') => db.events.push({ id: ++evN, licence: licence.id, company: licence.company, type, by, at, note });

  seeds.forEach((s, i) => {
    db.companies.push(s.company);
    const plan = plans.find((p) => p.id === s.plan);
    const sub = { id: i + 1, company: s.company.id, plan: plan.id, start_date: s.start, end_date: s.end, max_users: plan.max_users, max_projects: plan.max_projects, storage_gb: plan.storage_gb, auto_renew: false, notes: '', created_at: s.start };
    db.subscriptions.push(sub);
    const lic = { id: i + 1, company: s.company.id, subscription: sub.id, key: `VD-PM-${keyChunk()}-${keyChunk()}-${keyChunk()}`, activation_limit: 1, activations: s.notActivated ? 0 : 1, activated_at: s.notActivated ? null : s.start, suspended: s.suspended ? true : false, suspended_reason: s.suspended || '', emailed_at: s.start, created_at: s.start };
    db.licences.push(lic);
    ev(lic, 'Generated', 'System', s.start, `${plan.name} plan`);
    ev(lic, 'Emailed', 'System', s.start, s.company.email);
    if (!s.notActivated) ev(lic, 'Activated', s.company.contact_name, s.start, 'Client activated the software');
    if (s.suspended) ev(lic, 'Suspended', 'Kamil Admin', iso(addDays(-5, t)), s.suspended);
    if (s.expired) ev(lic, 'Expired', 'System', s.end);
    db.usage.push({ company: s.company.id, users: s.used.users, projects: s.used.projects, storage_gb: s.used.storage });

    const total = Math.round(plan.price * 1.18);
    const inv = { id: ++invN, number: `INV-${new Date(s.start).getFullYear()}-${String(invN).padStart(4, '0')}`, company: s.company.id, subscription: sub.id, issue_date: s.start, due_date: iso(addDays(15, new Date(s.start))), items: [{ description: `${plan.name} plan, ${plan.billing}`, qty: 1, rate: plan.price }], gst_rate: 18, notes: '', created_at: s.start };
    inv.total = total; db.invoices.push(inv);
    const paidFull = ![6, 7].includes(s.company.id) && s.company.id !== 3;
    if (paidFull) db.payments.push({ id: ++payN, number: `PAY-${String(payN).padStart(4, '0')}`, invoice: inv.id, company: s.company.id, amount: total, mode: ['Bank Transfer', 'UPI', 'Cheque'][i % 3], reference: `UTR${78450000 + i * 913}`, date: iso(addDays(3, new Date(s.start))), status: 'Received', remarks: '', created_at: s.start });
    if (s.company.id === 3) db.payments.push({ id: ++payN, number: `PAY-${String(payN).padStart(4, '0')}`, invoice: inv.id, company: s.company.id, amount: Math.round(total / 2), mode: 'Bank Transfer', reference: 'UTR7845111222', date: iso(addDays(-300, t)), status: 'Received', remarks: 'First instalment', created_at: s.start });
  });

  db.roles = [
    { id: 1, name: 'Super Admin', description: 'Full access to the panel.', active: true, system: true, permissions: all(true) },
    { id: 2, name: 'Billing Manager', description: 'Invoices and payments; can see companies.', active: true, system: false, permissions: { ...all(false), companies: { view: true, add: false, edit: false, delete: false }, subscriptions: { view: true, add: false, edit: false, delete: false }, billing: { view: true, add: true, edit: true, delete: false }, notifications: { view: true, add: false, edit: false, delete: false } } },
    { id: 3, name: 'Support', description: 'Companies, subscriptions and licences.', active: true, system: false, permissions: { ...all(false), companies: { view: true, add: true, edit: true, delete: false }, subscriptions: { view: true, add: true, edit: true, delete: false }, licences: { view: true, add: true, edit: true, delete: false }, usage: { view: true, add: false, edit: false, delete: false }, notifications: { view: true, add: false, edit: false, delete: false } } },
    { id: 4, name: 'Viewer', description: 'Read-only.', active: true, system: false, permissions: Object.fromEntries(PANEL_MODULES.filter((m) => m !== 'admin' && m !== 'settings').map((m) => [m, { view: true, add: false, edit: false, delete: false }])) },
  ];
  db.roles.push(
    { id: 5, name: 'Manager', description: 'Manages companies, subscriptions, licences, usage and notifications. Billing and admin access is restricted.', active: true, system: false, permissions: { ...all(false), companies: all(true).companies, subscriptions: all(true).subscriptions, licences: all(true).licences, usage: all(true).usage, notifications: all(true).notifications, billing: { view: true, add: false, edit: false, delete: false, manage: false } } },
    { id: 6, name: 'Auditor', description: 'Read-only access to every area for audits and reviews.', active: false, system: false, permissions: Object.fromEntries(PANEL_MODULES.map((m) => [m, { view: true, add: false, edit: false, delete: false, manage: false }])) },
  );
  db.roles[0].locked = true;
  for (const r of db.roles) r.permissions = normPerms(r.permissions);
  const adm = (id, name, email, role, mobile, designation, createdDaysAgo, lastLoginHours, logins, active = true) => ({ id, name, email, mobile, designation, role, active, password: DEMO_PASSWORD, force_password_change: false, two_factor: role === 1, login_expiry: '', login_base: logins, created_at: iso(addDays(-createdDaysAgo, t)), last_login: lastLoginHours === null ? null : new Date(t.getTime() - lastLoginHours * 3600000).toISOString() });
  db.admins = [
    adm(1, 'Kamil Admin', 'admin@vd.demo', 1, '+91 90000 00001', 'Platform Administrator', 120, 1, 48),
    adm(2, 'Neha Billing', 'billing@vd.demo', 2, '+91 90000 00002', 'Billing Executive', 110, 20, 31),
    adm(3, 'Ravi Support', 'support@vd.demo', 3, '+91 90000 00003', 'Support Engineer', 100, 30, 27),
    adm(4, 'Vikas Viewer', 'viewer@vd.demo', 4, '+91 90000 00004', 'Operations Analyst', 90, 52, 12),
    adm(5, 'Rhea Mukherjee', 'rhea@vd.demo', 5, '+91 90000 00005', 'Operations Manager', 80, 26, 19),
    adm(6, 'Dev Malhotra', 'dev@vd.demo', 5, '+91 90000 00006', 'Account Manager', 70, 75, 14),
    adm(7, 'Isha Kapoor', 'isha@vd.demo', 3, '+91 90000 00007', 'Support Engineer', 60, 100, 9),
    adm(8, 'Sameer Rao', 'sameer@vd.demo', 3, '+91 90000 00008', 'Support Engineer', 50, 220, 5, false),
    adm(9, 'Tanvi Joshi', 'tanvi@vd.demo', 4, '+91 90000 00009', 'Operations Analyst', 40, 150, 6),
    adm(10, 'Arjun Nair', 'arjun@vd.demo', 6, '+91 90000 00010', 'Compliance Auditor', 30, null, 0, false),
  ];
  // password age: most accounts changed it recently; Tanvi's is about to expire (demonstrates the expiry warning)
  for (const a of db.admins) a.password_changed_at = new Date(t.getTime() - (a.id === 9 ? 85 : 5) * 86400000).toISOString();
  db.settings = {
    platform: { name: 'Venturing Digitally Pvt. Ltd.', registered_name: 'Venturing Digitally Private Limited', company_type: 'Private Limited Company', cin: 'U72200JH2019PTC012345', established: '2019', code: 'VDPL', gstin: '20AABCV1234K1Z3', pan: 'AABCV1234K', address: 'Ambagan, Sakchi, Jamshedpur, Jharkhand 831001', email: 'info@venturingdigitally.com', support_email: 'support@venturingdigitally.com', phone: '+91 90314 12345', website: 'https://www.venturingdigitally.com' },
    licence: { key_prefix: 'VD-PM', default_activation_limit: 1, offline_grace_days: 7, allow_reactivation: true, expiry_reminder_days: 30 },
    billing: { invoice_prefix: 'INV', default_gst_rate: 18, default_due_days: 15, currency: 'INR', payment_modes: ['Bank Transfer', 'UPI', 'Cheque', 'Cash'], bank_details: 'HDFC Bank · A/c 50200012345678 · IFSC HDFC0001234' },
    email: { sender_name: 'Venturing Digitally', sender_email: 'no-reply@venturingdigitally.com', send_key_on_assign: true, send_reminders: true },
  };
  Object.assign(db, { extras: buildExtras() });
  db.logs = buildActivityLogs(db);
  db.seq = { company: 7, plan: 3, sub: 7, lic: 7, ev: evN, inv: invN, pay: payN, role: 6, admin: 10, log: db.logs.length };
  return db;
}

export function createDemoServer({ quiet = false } = {}) {
  let db = buildSeed();
  const sessions = new Map();
  const log = (...a) => { if (!quiet) console.log(...a); };

  // ── derived views ───────────────────────────────────────────────────────────
  const company = (id) => db.companies.find((c) => c.id === Number(id));
  const plan = (id) => db.plans.find((p) => p.id === Number(id));
  const licenceFor = (subId) => db.licences.find((l) => l.subscription === subId);
  // licence policy = legacy /settings licence object overridden by the "licence-settings" config document
  const licCfg = () => ({ ...db.settings.licence, ...(db.extras.config['licence-settings'] || {}) });
  const subStatus = (s) => {
    const l = licenceFor(s.id);
    if (l?.suspended) return 'Suspended';
    const left = daysBetween(today(), s.end_date);
    if (left < 0) return 'Expired';
    if (left <= (Number(licCfg().expiry_reminder_days) || 30)) return 'Expiring';
    return 'Active';
  };
  // a key can be valid for a shorter period than its subscription (key_valid_until); the earlier date wins
  const effEnd = (l, s) => (l.key_valid_until && l.key_valid_until < s.end_date ? l.key_valid_until : s.end_date);
  const licStatus = (l) => {
    const s = db.subscriptions.find((x) => x.id === l.subscription);
    if (l.suspended) return 'Suspended';
    if (s && licCfg().auto_expire_after_end !== false && daysBetween(today(), effEnd(l, s)) < 0) return 'Expired';
    return l.activations > 0 ? 'Activated' : 'Awaiting activation';
  };
  const invTotals = (inv) => {
    const subtotal = inv.items.reduce((a, i) => a + Number(i.qty) * Number(i.rate), 0);
    const gst = Math.round((subtotal * Number(inv.gst_rate)) / 100);
    const paid = db.payments.filter((p) => p.invoice === inv.id && p.status === 'Received').reduce((a, p) => a + p.amount, 0);
    const total = subtotal + gst;
    if (inv.draft) return { subtotal, gst, total, paid: 0, balance: 0, status: 'Draft' };
    let status = 'Pending';
    if (paid >= total && total > 0) status = 'Paid';
    else if (paid > 0) status = 'Partial';
    else if (daysBetween(inv.due_date, today()) > 0) status = 'Overdue';
    if (status === 'Partial' && daysBetween(inv.due_date, today()) > 0) status = 'Partial';
    return { subtotal, gst, total, paid, balance: Math.max(0, total - paid), status };
  };
  const view = {
    company: (c) => {
      const s = db.subscriptions.filter((x) => x.company === c.id).sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
      const l = s && licenceFor(s.id);
      return { ...c, plan_name: s ? plan(s.plan)?.name : '', subscription_status: s ? subStatus(s) : 'No subscription', valid_from: s?.start_date || null, valid_to: s?.end_date || null, licence_key: l?.key || '', subscription_id: s?.id || null };
    },
    subscription: (s) => ({ ...s, company_name: company(s.company)?.name, company_code: company(s.company)?.code, plan_name: plan(s.plan)?.name, status: subStatus(s), days_left: daysBetween(today(), s.end_date), licence_key: licenceFor(s.id)?.key || '', licence_id: licenceFor(s.id)?.id || null }),
    licence: (l) => {
      const s = db.subscriptions.find((x) => x.id === l.subscription);
      const u = db.usage.find((x) => x.company === l.company);
      const cfg = licCfg();
      const lastSusp = l.suspended ? db.events.filter((e) => e.licence === l.id && e.type === 'Suspended').map((e) => e.at).sort().pop() : null;
      return { key_type: 'Standard', environment: 'Production', deployment_type: 'Cloud / SaaS', bind_company: false, ip_restriction: false, notes: '', offline_grace_days: Number(cfg.offline_grace_days) || 0, allow_reactivation: cfg.allow_reactivation !== false, ...l, generated_by: l.generated_by || '', generated_at: l.generated_at || null, email_status: l.email_status || (l.emailed_at ? 'Sent' : 'Not sent'), emailed_to: l.emailed_to || (l.emailed_at ? company(l.company)?.email || '' : ''), suspended_at: l.suspended_at || lastSusp, industry: company(l.company)?.industry || '', status: licStatus(l), company_name: company(l.company)?.name, company_code: company(l.company)?.code, plan_name: plan(s?.plan)?.name, start_date: s?.start_date, end_date: s ? effEnd(l, s) : undefined, max_users: s?.max_users, max_projects: s?.max_projects, storage_gb: s?.storage_gb, subscription_end_date: s?.end_date, key_validity: l.key_validity || 'subscription', key_valid_until: l.key_valid_until || null, activation_mode: l.activation_mode || (cfg.activation_mode === 'offline' ? 'offline' : 'online'), users: u?.users || 0, projects: u?.projects || 0, storage_used_gb: u?.storage_gb || 0 };
    },
    invoice: (i) => ({ ...i, draft: Boolean(i.draft), reminder_count: i.reminder_count || 0, last_reminded_at: i.last_reminded_at || null, reminders: i.reminders || [], ...invTotals(i), company_name: company(i.company)?.name, company_code: company(i.company)?.code, plan_name: plan(db.subscriptions.find((s) => s.id === i.subscription)?.plan)?.name || '' }),
    payment: ({ receipt, ...p }) => { const inv = db.invoices.find((i) => i.id === p.invoice); return { ...p, has_receipt: Boolean(receipt), receipt_name: receipt?.name || '', receipt_type: receipt?.type || '', receipt_size: receipt?.size || 0, company_name: company(p.company)?.name, invoice_number: inv?.number || '' }; },
    usage: (u) => { const s = db.subscriptions.filter((x) => x.company === u.company).sort((a, b) => b.end_date.localeCompare(a.end_date))[0]; return { ...u, documents_count: Number(u.documents_count ?? db.extras?.config?.['usage-documents']?.by_company?.[u.company]) || 0, company_name: company(u.company)?.name, company_code: company(u.company)?.code, plan_name: plan(s?.plan)?.name || '', max_users: s?.max_users || 0, max_projects: s?.max_projects || 0, storage_limit_gb: s?.storage_gb || 0, max_documents: Number(s?.max_documents ?? plan(s?.plan)?.max_documents) || 0 }; },
    admin: (a) => { const { password: _p, ...rest } = a; return { ...rest, role_name: db.roles.find((r) => r.id === a.role)?.name || '' }; },
    role: (r) => ({ ...r, users: db.admins.filter((a) => a.role === r.id).length }),
  };

  // ── helpers ─────────────────────────────────────────────────────────────────
  const ok = (data, status = 200) => ({ status, body: data });
  const fail = (status, detail, errors) => ({ status, body: { detail, errors } });
  const nextId = (k) => ++db.seq[k];
  // current request (set by the HTTP handler) so record() can log ip + browser
  const ctx = { ip: '', ua: '', token: '', expired: false };
  const record = (user, action, module, comp, details, severity = 'Info', changes = []) => {
    const n = nextId('log'); const at = new Date(); const ua = parseUserAgent(ctx.ua); const c = comp ? company(comp) : null;
    db.logs.unshift({ id: n, code: `ACT-${iso(at).replace(/-/g, '')}-${String(n).padStart(5, '0')}`, at: at.toISOString(), user: user?.name || 'System', user_id: user?.id || null, role: db.roles.find((r) => r.id === user?.role)?.name || '', action, action_type: actionType(action), module, company: c?.name || '', company_id: c?.id || null, details, severity, ip: normalizeIp(ctx.ip), browser: ua.browser, os: ua.os, device: ua.device, user_agent: ctx.ua, changes: changes || [] });
  };
  // policy documents (config/session-policy, config/access-policy, store/ip-rules) seeded in demo/seeds/admin.mjs
  const policy = () => db.extras.config['session-policy'] || {};
  /** Use from any handler that sets a password: returns a 400 response, or null when the password is acceptable. */
  const passwordProblem = (pw) => { const msgs = checkPasswordPolicy(pw, policy()); return msgs.length ? fail(400, 'Validation error', { password: msgs }) : null; };
  /** Password expiry / forced-change state of an admin, as returned by login and /auth/me. */
  const passwordHints = () => { const p = policy(); if (p.enforce_password_policy === false) return []; return [`At least ${Number(p.min_length) || 8} characters`, p.require_uppercase && 'An uppercase letter (A-Z)', p.require_lowercase && 'A lowercase letter (a-z)', p.require_number && 'A number (0-9)', p.require_special && 'A special character (e.g. !@#$%)', p.disallow_weak && 'Not a common or easily guessed password', p.prevent_reuse && `Different from your last ${Number(p.reuse_count) || 5} passwords`].filter(Boolean); };
  const authInfo = (a) => { const ps = passwordStatus(a, policy(), new Date()); return { must_change_password: ps.must_change, password_change_reason: ps.reason, password_expires_in_days: ps.expires_in_days, password_expires_on: ps.expires_on, password_expiry_warning: ps.warn, password_hints: passwordHints() }; };
  const accessHours = () => db.extras.config['access-hours'] || {};
  const twoFactorStatus = (u) => (db.extras.store['two-factor-users'] || []).find((r) => Number(r.user_id) === Number(u.id))?.status || 'Disabled';
  const COMPANY_RES = ['subscriptions', 'licences', 'invoices', 'payments'];
  /** Company a request is about (item routes by id, or body.company), or null. */
  const requestCompany = (segs, body) => {
    if (segs[0] === 'companies' && segs[1]) return Number(segs[1]);
    if (COMPANY_RES.includes(segs[0])) { if (segs[1]) return db[segs[0]].find((x) => x.id === Number(segs[1]))?.company ?? null; if (body?.company) return Number(body.company); }
    return null;
  };
  /** Access Policy rules (store/access-policies) that stop a request: restrict_billing, require_2fa, no_delete_off_hours, assigned_companies_only. */
  const policyGate = (user, method, segs, body) => {
    const pols = policiesFor(user, db.extras.store['access-policies']); if (!pols.length) return null;
    const deny = (code, detail) => ({ status: 403, body: { detail, code } });
    const res = segs[0]; const mod = MODULE_OF[res] || (res === 'store' || res === 'config' ? db.extras.modules[`${res}:${segs[1]}`] : '');
    if (hasRule(pols, 'restrict_billing') && (res === 'invoices' || res === 'payments')) return deny('ACCESS_POLICY', 'Billing and payment data is restricted for your account by an access policy.');
    if (hasRule(pols, 'require_2fa') && (mod === 'billing' || mod === 'admin' || (mod === 'settings' && method !== 'GET')) && twoFactorStatus(user) !== 'Enabled') return deny('TWO_FACTOR_REQUIRED', 'An access policy requires two-factor authentication before you can open this area. Ask a Super Admin to enable it for you.');
    if (user.role !== 1 && method === 'DELETE' && hasRule(pols, 'no_delete_off_hours') && !isBusinessTime(new Date(), accessHours())) return deny('OUTSIDE_BUSINESS_HOURS', 'An access policy only allows deleting records during business hours.');
    if (hasRule(pols, 'assigned_companies_only')) { const cid = requestCompany(segs, body); if (cid !== null && !assignedCompanyIds(user.id, db.extras.store['company-access']).has(cid)) return deny('COMPANY_NOT_ASSIGNED', 'This company is not assigned to you (access policy).'); }
    if (hasRule(pols, 'mask_sensitive')) stripMasked(body);
    return null;
  };
  /** Post-processing of a successful response: hide companies that are not assigned, mask PAN / GSTIN / bank details. */
  const policyShape = (user, segs, out) => {
    const pols = policiesFor(user, db.extras.store['access-policies']); if (!pols.length || out.status >= 400) return out;
    let data = out.body;
    if (hasRule(pols, 'assigned_companies_only') && Array.isArray(data)) {
      const allowed = assignedCompanyIds(user.id, db.extras.store['company-access']);
      const key = segs[0] === 'companies' ? 'id' : [...COMPANY_RES, 'licence-events', 'usage'].includes(segs[0]) ? 'company' : null;
      if (key) data = data.filter((r) => allowed.has(Number(r[key])));
    }
    if (hasRule(pols, 'mask_sensitive')) data = maskSensitive(data);
    return { ...out, body: data };
  };
  const sessionMeta = new Map(); // token -> { at, last }
  const endSessions = (userId, exceptToken) => { for (const [t, uid] of sessions) if (uid === userId && t !== exceptToken) { sessions.delete(t); sessionMeta.delete(t); } };
  const event = (licence, type, by, note = '', extra = {}) => db.events.unshift({ id: nextId('ev'), licence: licence.id, company: licence.company, type, by, at: new Date().toISOString(), note, ...extra });
  const required = (body, fields) => {
    const errors = {};
    for (const f of fields) if (body[f] === undefined || body[f] === null || String(body[f]).trim() === '') errors[f] = ['This field is required.'];
    return Object.keys(errors).length ? fail(400, 'Validation error', errors) : null;
  };
  const newKey = () => `${db.settings.licence.key_prefix}-${keyChunk()}-${keyChunk()}-${keyChunk()}`;
  // Payment Settings (config 'payment-settings'): invoice prefix / starting number and the payment switches.
  const payCfg = () => db.extras?.config?.['payment-settings'] || {};
  const nextInvoiceNumber = () => {
    const cfg = payCfg();
    const prefix = String(cfg.invoice_prefix || db.settings.billing.invoice_prefix || 'INV').trim();
    const start = Math.max(1, Math.floor(Number(cfg.invoice_start_number)) || 1);
    const escaped = prefix.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escaped}-\\d{4}-(\\d+)$`);
    // "Reset Invoice Number" (Payment Settings) records the last invoice id to ignore, so numbering restarts at the starting number
    const resetAfter = Number(cfg.invoice_reset_after_id) || 0;
    const used = db.invoices.filter((i) => i.id > resetAfter).map((i) => Number((re.exec(i.number) || [])[1])).filter((x) => Number.isFinite(x));
    const fmt = (n) => `${prefix}-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;
    let seq = Math.max(start, used.length ? Math.max(...used) + 1 : start);
    while (db.invoices.some((i) => i.number === fmt(seq))) seq += 1;
    return fmt(seq);
  };
  const cleanItems = (items) => items.map((i) => ({ description: String(i.description || '').trim(), qty: Number(i.qty) || 1, rate: Number(i.rate) || 0 }));
  const RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
  const RECEIPT_MAX = 1024 * 1024;
  /** Returns { receipt } for a valid upload (or null when none was sent), or { error } with a field message. */
  const checkReceipt = (r) => {
    if (r === undefined || r === null || r === '') return { receipt: null };
    if (typeof r !== 'object') return { error: 'Receipt must be a file.' };
    const m = /^data:([\w.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(r.data || ''));
    if (!m) return { error: 'The receipt file could not be read.' };
    if (!RECEIPT_TYPES.includes(m[1])) return { error: 'The receipt must be a PDF, JPG or PNG file.' };
    const b64 = m[2].replace(/\s/g, ''); const bytes = Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
    if (bytes > RECEIPT_MAX) return { error: 'The receipt file must be 1 MB or smaller.' };
    return { receipt: { name: String(r.name || 'receipt').slice(0, 120), type: m[1], size: bytes, data: `data:${m[1]};base64,${b64}` } };
  };
  const makeInvoice = (compId, subId, planRow, issue = today()) => {
    const gst = Number(db.settings.billing.default_gst_rate);
    const n = nextId('inv');
    const inv = { id: n, number: nextInvoiceNumber(), company: compId, subscription: subId, issue_date: issue, due_date: iso(addDays(Number(db.settings.billing.default_due_days), new Date(issue))), items: [{ description: `${planRow.name} plan, ${planRow.billing}`, qty: 1, rate: planRow.price }], gst_rate: gst, notes: '', created_at: issue };
    db.invoices.push(inv); return inv;
  };

  // Lazy housekeeping run before licence reads: records expiry events and applies the payment-overdue auto-suspension policy.
  const housekeeping = () => {
    const cfg = licCfg();
    for (const l of db.licences) {
      const s = db.subscriptions.find((x) => x.id === l.subscription);
      if (!s) continue;
      if (cfg.auto_expire_after_end !== false && daysBetween(today(), s.end_date) < 0 && !db.events.some((e) => e.licence === l.id && e.type === 'Expired' && String(e.at).slice(0, 10) === s.end_date)) {
        db.events.push({ id: nextId('ev'), licence: l.id, company: l.company, type: 'Expired', by: 'System', at: `${s.end_date}T23:59:00.000Z`, note: 'Subscription expired (auto)' });
      }
      // reminder emails: renewal reminder (repeats every N days inside the reminder window) and a one-off expiry notice
      const to = company(l.company)?.email || ''; const left = daysBetween(today(), s.end_date);
      if (!l.suspended && left >= 0 && left <= (Number(cfg.expiry_reminder_days) || 30) && cfg.renewal_reminder !== false && cfg.email_renewal_reminder !== false) {
        const last = db.events.filter((e) => e.licence === l.id && e.type === 'Emailed' && String(e.note).startsWith('Renewal reminder')).map((e) => String(e.at)).sort().pop();
        if (!last || daysBetween(last.slice(0, 10), today()) >= (Number(cfg.reminder_frequency_days) || 3)) event(l, 'Emailed', 'System', `Renewal reminder to ${to} (${left} day${left === 1 ? '' : 's'} left)`);
      }
      if (!l.suspended && left < 0 && cfg.email_expiry !== false && !db.events.some((e) => e.licence === l.id && e.type === 'Emailed' && String(e.note).startsWith(`Expiry notice (${s.end_date})`))) event(l, 'Emailed', 'System', `Expiry notice (${s.end_date}) to ${to}`);
      if (cfg.auto_suspend_on === 'Payment Overdue' && !l.suspended && !(l.no_auto_suspend_until && today() <= l.no_auto_suspend_until)) {
        const grace = Number(cfg.payment_grace_days) || 0;
        const overdue = db.invoices.some((i) => !i.draft && i.company === l.company && invTotals(i).balance > 0 && daysBetween(i.due_date, today()) > grace);
        if (overdue) {
          l.suspended = true; l.suspended_reason = 'Payment Overdue'; l.suspended_at = new Date().toISOString();
          event(l, 'Suspended', 'System', `Payment Overdue (auto, after ${grace} day grace period)`);
          record(null, 'Suspended licence', 'Licences', l.company, 'Payment overdue beyond the grace period (auto)', 'Warning');
        }
      }
    }
  };

  /**
   * Create the notifications that are due (expiring subscriptions, unused keys, due / overdue invoices, summaries) according to
   * config/notification-settings, store them in store/notifications (kind 'scheduled') and log the simulated e-mails.
   * Every reminder is remembered in db.sentReminders so it is created only once, even if the notification is deleted later.
   */
  const runSchedules = (now = new Date(), { force = false } = {}) => {
    const cfg = db.extras.config['notification-settings'] || {};
    const rows = db.extras.store.notifications; const ledger = (db.sentReminders ||= {});
    const { items, schedules, blocked } = buildScheduled({ now, settings: cfg, templates: db.extras.store['notification-templates'], db, helpers: { company, plan, invTotals, licCfg }, ledger, force });
    const keep = Number(cfg.retention_days) > 0 ? now.getTime() - Number(cfg.retention_days) * 86400000 : 0;
    if (keep) for (let i = rows.length - 1; i >= 0; i -= 1) if (rows[i].kind === 'scheduled' && Date.parse(rows[i].created_at) < keep) rows.splice(i, 1);
    const created = [];
    for (const it of items) {
      const row = { id: rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1, kind: 'scheduled', title: it.title, text: it.text, type: it.type, status: it.status, company: it.companyName, company_id: it.companyId, channels: it.channels, recipients: it.groups, emailed_to: it.channels.includes('email') ? it.emails : [], source_keys: it.keys, created_at: now.toISOString() };
      rows.push(row); created.push(row);
      for (const k of it.keys) ledger[k] = now.toISOString();
      if (row.emailed_to.length) for (const to of row.emailed_to) record(null, 'Sent notification e-mail (simulated)', 'Notifications', it.companyId, `${to}: ${it.title}`, 'Info');
    }
    if (schedules) db.extras.config['notification-settings'] = { ...cfg, schedules };
    return { created: created.length, items: created, blocked };
  };

  // permissions: module by first path segment, action by method
  const MODULE_OF = { companies: 'companies', plans: 'subscriptions', subscriptions: 'subscriptions', licences: 'licences', 'licence-events': 'licences', invoices: 'billing', payments: 'billing', usage: 'usage', 'admin-users': 'admin', roles: 'admin', 'activity-logs': 'admin', settings: 'settings' };
  const ACTION_OF = { GET: 'view', POST: 'add', PATCH: 'edit', PUT: 'edit', DELETE: 'delete' };

  // ── Settings admin (integrations, backups, API keys, webhooks): see demo/seeds/settings2.mjs ──
  const backupSnapshots = new Map(); // backup id -> sanitized JSON snapshot (in memory only)
  const INTEGRATIONS = {
    payment: { label: 'Payment gateway', secrets: ['key_secret', 'webhook_secret'], required: ['key_id'], requiredSecrets: ['key_secret'] },
    email: { label: 'Email / SMTP', secrets: ['password'], required: ['host', 'port', 'from_email'], requiredSecrets: ['password'] },
    sms: { label: 'SMS gateway', secrets: ['api_key'], required: ['sender_id'], requiredSecrets: ['api_key'] },
    storage: { label: 'File storage', secrets: ['secret_key'], required: ['bucket'], requiredSecrets: [] },
    einvoice: { label: 'GST e-invoicing', secrets: ['password'], required: ['gstin', 'username'], requiredSecrets: ['password'] },
  };
  const API_SCOPES = ['companies:read', 'companies:write', 'licences:read', 'licences:write', 'subscriptions:read', 'invoices:read', 'usage:read'];
  const WEBHOOK_EVENTS = ['licence.activated', 'licence.suspended', 'subscription.renewed', 'subscription.expired', 'invoice.created', 'payment.received'];
  const randHex = (n) => crypto.randomBytes(n).toString('hex');
  const integrationView = (name, d = {}) => {
    const def = INTEGRATIONS[name];
    const secrets = {}; for (const f of def.secrets) secrets[f] = { configured: Boolean(d.secrets?.[f]?.configured), last4: d.secrets?.[f]?.last4 || '' };
    const configured = def.required.every((f) => String(d.config?.[f] ?? '').trim() !== '') && def.requiredSecrets.every((f) => secrets[f].configured);
    return { name, label: def.label, enabled: Boolean(d.enabled), config: { ...(d.config || {}) }, secrets, configured, last_tested_at: d.last_tested_at || null, last_test_status: d.last_test_status || null, last_test_message: d.last_test_message || '' };
  };
  const SECRET_KEY = /password|secret|token|api_key|private/i;
  const stripSecrets = (v) => {
    if (Array.isArray(v)) return v.map(stripSecrets);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !SECRET_KEY.test(k)).map(([k, x]) => [k, stripSecrets(x)]));
    return v;
  };
  /** JSON export of everything in the in-memory db, without passwords, secrets or full licence keys. */
  const exportData = () => stripSecrets({
    exported_at: new Date().toISOString(), format: 'subscription-panel-export/1',
    note: 'Passwords, API/webhook/integration secrets and 2FA data are excluded; licence keys are masked to their last 4 characters.',
    companies: db.companies, plans: db.plans, subscriptions: db.subscriptions,
    licences: db.licences.map((l) => ({ ...l, key: `••••-${String(l.key || '').slice(-4)}` })),
    licence_events: db.events, invoices: db.invoices, payments: db.payments, usage: db.usage,
    roles: db.roles, admin_users: db.admins, settings: db.settings, activity_logs: db.logs,
    config: db.extras.config, store: db.extras.store,
  });
  const keyList = () => db.extras.store['api-keys'];

  // ── routes ──────────────────────────────────────────────────────────────────
  function route(method, segs, query, body, user, ip = '') {
    const [res, id, sub] = segs;

    // public licence API used by the client's Project Management Software
    if (res === 'public' && id === 'licence') {
      const key = String(body.key || '').trim().toUpperCase();
      const lic = db.licences.find((l) => l.key === key);
      const reject = (code, message) => ok({ valid: false, code, message });
      if (sub === 'validate' || sub === 'activate') {
        if (!lic) return reject('INVALID_KEY', 'This activation key is not valid. Check it and try again.');
        housekeeping();
        const view = ((l) => { const s = db.subscriptions.find((x) => x.id === l.subscription); return { company: company(l.company), plan: plan(s.plan), sub: s }; })(lic);
        const cfg = licCfg();
        const allowReact = lic.allow_reactivation !== undefined ? lic.allow_reactivation !== false : cfg.allow_reactivation !== false;
        const st = licStatus(lic);
        if (st === 'Suspended') return reject('SUSPENDED', 'This licence is suspended. Please contact Venturing Digitally.');
        if (st === 'Expired') return reject(lic.key_valid_until && lic.key_valid_until < view.sub.end_date ? 'LICENCE_EXPIRED' : 'EXPIRED', lic.key_valid_until && lic.key_valid_until < view.sub.end_date ? `This licence key was valid until ${lic.key_valid_until}. Ask Venturing Digitally for a new key.` : 'This subscription has expired. Please renew it to continue.');
        const validityDays = Number(cfg.key_validity_days) || 0;
        if (lic.activations === 0 && validityDays > 0 && daysBetween(lic.key_issued_at || lic.created_at, today()) > validityDays) return reject('KEY_EXPIRED', `This activation key was not used within ${validityDays} days and has expired. Ask Venturing Digitally for a new key.`);
        if (lic.bind_company && String(body.company_code || '').trim().toUpperCase() !== view.company.code) return reject('COMPANY_MISMATCH', 'This key is bound to a company ID that does not match.');
        const hw = String(body.hardware_id || '').trim(); const dom = String(body.domain || '').trim().toLowerCase();
        if (lic.key_type === 'Hardware Bound' && sub === 'activate' && !hw) return reject('HARDWARE_REQUIRED', 'This key is bound to a device. The hardware ID is required.');
        if ((lic.key_type === 'Domain Bound' || lic.bind_domain) && sub === 'activate' && !dom) return reject('DOMAIN_REQUIRED', 'This key is bound to a domain. The domain is required.');
        // "Prevent Key Sharing (Multi Device)": once a device has activated, another device cannot use the key (unless re-activation is allowed, which re-binds it)
        const noShare = cfg.prevent_key_sharing !== false && lic.key_type !== 'Hardware Bound' && hw && lic.bound_hardware && hw !== lic.bound_hardware;
        const rebind = noShare && sub === 'activate' && allowReact;
        if (noShare && !rebind) return reject('KEY_SHARED', 'This key is already in use on another device. Keys cannot be shared between devices.');
        if (lic.bound_hardware && hw !== lic.bound_hardware && !rebind && !(noShare)) return reject('HARDWARE_MISMATCH', 'This key is bound to a different device.');
        if (lic.bound_domain && dom !== lic.bound_domain) return reject('DOMAIN_MISMATCH', 'This key is bound to a different domain.');
        if (lic.ip_restriction && lic.bound_ip && ip !== lic.bound_ip) return reject('IP_NOT_ALLOWED', 'This key can only be used from the network it was first activated on.');
        if (lic.activations >= lic.activation_limit && sub === 'activate' && lic.activations > 0 && !allowReact) return reject('LIMIT_REACHED', 'This key has already been used on the maximum number of installations.');
        const offlineMode = (lic.activation_mode || (cfg.activation_mode === 'offline' ? 'offline' : 'online')) === 'offline';
        const graceDays = offlineMode ? (Number(lic.offline_grace_days) > 0 ? Number(lic.offline_grace_days) : (Number(cfg.offline_grace_days) || 7)) : (lic.offline_grace_days ?? (Number(cfg.offline_grace_days) || 0));
        const payload = { valid: true, company: { name: view.company.name, code: view.company.code, email: view.company.email }, plan: { name: view.plan.name, modules: view.plan.modules }, limits: { max_users: view.sub.max_users, max_projects: view.sub.max_projects, storage_gb: view.sub.storage_gb }, valid_until: effEnd(lic, view.sub), subscription_valid_until: view.sub.end_date, already_activated: lic.activations > 0, licence: { key_type: lic.key_type || 'Standard', environment: lic.environment || 'Production', deployment_type: lic.deployment_type || 'Cloud / SaaS', activation_limit: lic.activation_limit, offline_grace_days: graceDays, activation_mode: offlineMode ? 'offline' : 'online', requires_periodic_validation: !offlineMode, validation_interval: offlineMode ? 'Never' : (cfg.validation_interval || 'Daily') }, enforce_limits: cfg.enforce_plan_limits !== false, show_expiry_warning: cfg.show_expiry_warning !== false, company_can_view_subscription: cfg.allow_company_view !== false, usage_alert: { enabled: Boolean(cfg.usage_alerts), threshold_percent: 80 }, expired_but_allowed: daysBetween(today(), effEnd(lic, view.sub)) < 0, expiry_warning_days: Number(cfg.expiry_reminder_days) || 30 };
        if (sub === 'validate') return ok(payload);
        const errs = required(body, ['admin_name', 'admin_email', 'password']);
        if (errs) return errs;
        if (String(body.password).length < 8) return fail(400, 'Validation error', { password: ['Use at least 8 characters.'] });
        if (lic.activations < lic.activation_limit || allowReact) lic.activations = Math.max(1, lic.activations + (lic.activations >= lic.activation_limit ? 0 : 1));
        lic.activated_at = lic.activated_at || today();
        if (hw && (lic.key_type === 'Hardware Bound' || cfg.prevent_key_sharing !== false)) lic.bound_hardware = hw;
        if (dom && (lic.key_type === 'Domain Bound' || lic.bind_domain)) lic.bound_domain = dom;
        if (lic.ip_restriction && !lic.bound_ip) lic.bound_ip = ip;
        lic.last_ip = ip;
        event(lic, 'Activated', body.admin_name, 'Client activated the software', { ip });
        record(null, 'Licence activated', 'Licences', lic.company, `${body.admin_name} activated ${lic.key}`, 'Success');
        return ok({ ...payload, activated: true, admin: { name: body.admin_name, email: body.admin_email } });
      }
      return fail(404, 'Not found');
    }

    // auth
    if (res === 'auth' && id === 'login') {
      const pol = policy(); const email = String(body.email || '').toLowerCase();
      const known = db.admins.find((x) => x.email.toLowerCase() === email);
      const att = (db.loginAttempts ||= {});
      const lock = att[email];
      if (known && lock?.until && lock.until > Date.now()) {
        const mins = Math.ceil((lock.until - Date.now()) / 60000);
        return fail(429, `This account is locked after too many failed sign-in attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
      }
      const ipCheck = evaluateIpAccess(ctx.ip, db.extras.store['ip-rules'], known, db.extras.config['access-policy']?.enforce_ip_rules);
      if (!ipCheck.allowed) { record(known || null, 'Blocked sign-in (IP restriction)', SECURITY_MODULE, null, `${email} from ${normalizeIp(ctx.ip)}`, 'Error'); return fail(403, ipCheck.reason); }
      const a = known && known.password === body.password ? known : null;
      if (!a || !a.active) {
        if (known && pol.enable_attempt_policy !== false) {
          const max = Number(pol.max_attempts) || 5; const n = ((lock?.until ? 0 : lock?.count) || 0) + 1;
          att[email] = { count: n, until: n >= max ? Date.now() + (Number(pol.lock_minutes) || 30) * 60000 : 0 };
          record(known, 'Failed login attempt', SECURITY_MODULE, null, n >= max ? `Invalid password (attempt ${n} of ${max}); account locked for ${Number(pol.lock_minutes) || 30} minutes` : `Invalid password (attempt ${n} of ${max})`, n >= max ? 'Critical' : 'Error');
          if (n >= max && pol.notify_on_lockout) record(known, 'Sent lockout e-mail (simulated)', SECURITY_MODULE, null, `${known.email}: account locked for ${Number(pol.lock_minutes) || 30} minutes`, 'Info');
          if (n >= max) return fail(429, `Too many failed attempts. This account is locked for ${Number(pol.lock_minutes) || 30} minutes.`);
        } else record(known || null, 'Failed login attempt', SECURITY_MODULE, null, known ? 'Invalid password' : `Unknown account ${email || '(blank)'}`, 'Error');
        return fail(401, 'Invalid email or password.');
      }
      // account expiry date (admin user "login expiry") and access-policy sign-in hours; Super Admin is exempt from the hours rule so nobody can lock the panel out
      if (accountExpired(a)) { record(a, 'Blocked sign-in (account expired)', SECURITY_MODULE, null, `${a.email}: account expired on ${a.login_expiry}`, 'Warning'); return fail(403, `This account expired on ${a.login_expiry}. Ask a Super Admin to extend it.`); }
      if (a.role !== 1 && hasRule(policiesFor(a, db.extras.store['access-policies']), 'business_hours_login') && !isBusinessTime(new Date(), accessHours())) { record(a, 'Blocked sign-in (outside business hours)', SECURITY_MODULE, null, a.email, 'Warning'); return fail(403, 'An access policy only allows sign-in during business hours. Try again during working hours.'); }
      delete att[email];
      if (pol.concurrent === 'single') endSessions(a.id);
      else if (pol.concurrent === 'limited') { const mine = [...sessions].filter(([, uid]) => uid === a.id).map(([t]) => t); while (mine.length >= (Number(pol.max_sessions) || 2)) { const t = mine.shift(); sessions.delete(t); sessionMeta.delete(t); } }
      const token = crypto.randomUUID(); sessions.set(token, a.id); sessionMeta.set(token, { at: Date.now(), last: Date.now() }); a.last_login = new Date().toISOString();
      record(a, 'User login', SECURITY_MODULE, null, `Signed in as ${a.email}`);
      const info = authInfo(a);
      return ok({ accessToken: token, must_change_password: info.must_change_password, user: { ...view.admin(a), permissions: db.roles.find((r) => r.id === a.role)?.permissions || {}, ...info }, session: { inactivity_minutes: Number(pol.inactivity_minutes) || 30 } });
    }
    if (!user) return fail(401, ctx.expired ? 'Your session expired. Please sign in again.' : 'Authentication required.');
    if (accountExpired(user)) { endSessions(user.id); return fail(401, `This account expired on ${user.login_expiry}. Ask a Super Admin to extend it.`); }
    if (res === 'auth' && id === 'me') return ok({ ...view.admin(user), permissions: db.roles.find((r) => r.id === user.role)?.permissions || {}, ...authInfo(user) });
    if (res === 'auth' && id === 'logout') { record(user, 'User logout', 'Admin & Access', null, ''); return ok({ ok: true }); }
    if (res === 'auth' && id === 'change-password') {
      const e = required(body, ['current_password', 'password']); if (e) return e;
      if (user.password !== body.current_password) return fail(400, 'Validation error', { current_password: ['Current password is not correct.'] });
      const bad = passwordProblem(body.password); if (bad) return bad;
      const pol = policy(); const past = (user.password_history ||= []);
      if (body.password === user.password || (pol.prevent_reuse && past.slice(-(Number(pol.reuse_count) || 5)).includes(body.password))) return fail(400, 'Validation error', { password: ['This password was used before. Choose a new one.'] });
      past.push(user.password); user.password = body.password;
      user.password_changed_at = new Date().toISOString(); user.force_password_change = false; // clears "must change password"
      if (pol.invalidate_on_password_change !== false) endSessions(user.id, ctx.token);
      record(user, 'Changed password', 'Admin & Access', null, user.email, 'Warning');
      return ok({ ok: true });
    }
    // limited session: an expired or forced password allows nothing but /auth/me, logout and change-password
    const pwState = authInfo(user);
    if (pwState.must_change_password) return { status: 403, body: { detail: pwState.password_change_reason === 'expired' ? 'Your password has expired. Set a new password to continue.' : 'You must set a new password before continuing.', code: 'PASSWORD_CHANGE_REQUIRED', reason: pwState.password_change_reason } };
    // Access Policy rules (restrict billing, require 2FA, no deletes outside business hours, assigned companies only)
    { const blocked = policyGate(user, method, segs, body); if (blocked) return blocked; }

    // Settings admin: integrations, backups / export / cleanup, API keys, webhooks. Secrets are masked and never echoed.
    if ((res === 'settings' && ['backup', 'export', 'cleanup'].includes(id)) || res === 'integrations' || res === 'api-keys' || res === 'webhooks') {
      const perms = db.roles.find((r) => r.id === user.role)?.permissions?.settings;
      const need = (a) => (perms?.[a] ? null : fail(403, `Your role cannot ${a} settings.`));
      const cfgOf = () => db.extras.config;
      const maint = () => db.extras.config['maintenance-settings'] || {};
      if (res === 'settings' && id === 'export' && method === 'GET') {
        const denied = need('manage'); if (denied) return denied;
        let data;
        if (query.backup) { data = backupSnapshots.get(String(query.backup)); if (!data) return fail(404, 'The stored copy of this backup is no longer available.'); } else data = exportData();
        record(user, 'Exported data', 'Settings', null, query.backup ? `Backup #${query.backup}` : 'Full export (live data)', 'Warning');
        return ok(data);
      }
      if (res === 'settings' && id === 'backup' && method === 'POST') {
        const denied = need('manage'); if (denied) return denied;
        const snap = exportData(); const json = JSON.stringify(snap);
        const rows = db.extras.store.backups; const nid = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
        const row = { id: nid, name: `backup-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`, kind: 'Manual', status: 'Completed', created_at: new Date().toISOString(), created_by: user.name, size_bytes: Buffer.byteLength(json, 'utf8'), records: { companies: db.companies.length, subscriptions: db.subscriptions.length, licences: db.licences.length, invoices: db.invoices.length, payments: db.payments.length } };
        rows.unshift(row); backupSnapshots.set(String(nid), snap);
        const keep = Math.max(1, Math.floor(Number(maint().backup_retention_count)) || 7);
        while (rows.length > keep) { const old = rows.pop(); backupSnapshots.delete(String(old.id)); }
        record(user, 'Created backup', 'Settings', null, `${row.name} (${row.size_bytes} bytes)`, 'Success');
        return ok(row, 201);
      }
      if (res === 'settings' && id === 'cleanup' && method === 'POST') {
        const denied = need('manage'); if (denied) return denied;
        if (body.action === 'logs') {
          const days = Math.floor(Number(body.days)); if (!Number.isFinite(days) || days < 1) return fail(422, 'Enter a number of days (1 or more).', { days: ['Enter a number of days (1 or more).'] });
          const cutoff = Date.now() - days * 86400000; const before = db.logs.length;
          db.logs = db.logs.filter((l) => new Date(l.at).getTime() >= cutoff);
          const removed = before - db.logs.length;
          record(user, 'Cleared old activity logs', 'Settings', null, `${removed} entries older than ${days} days removed`, 'Warning');
          return ok({ ok: true, removed });
        }
        if (body.action === 'notifications_read') {
          const state = db.extras.config['notification-state'] || (db.extras.config['notification-state'] = { read: {}, archived: {} });
          const readIds = Object.keys(state.read || {}); let removed = 0; let archived = 0;
          const manual = db.extras.store.notifications || [];
          for (const nid of readIds) {
            const m = /^n-(\d+)$/.exec(nid);
            if (m) { const i = manual.findIndex((x) => String(x.id) === m[1]); if (i >= 0) { manual.splice(i, 1); removed++; delete state.read[nid]; continue; } }
            if (!state.archived?.[nid]) { (state.archived ||= {})[nid] = true; archived++; }
          }
          record(user, 'Cleared read notifications', 'Settings', null, `${removed} deleted, ${archived} archived`, 'Warning');
          return ok({ ok: true, removed, archived });
        }
        return fail(400, 'Unknown cleanup action.');
      }
      if (res === 'integrations') {
        if (method === 'GET' && !id) { const denied = need('view'); if (denied) return denied; return ok(Object.keys(INTEGRATIONS).map((n) => integrationView(n, cfgOf().integrations?.[n]))); }
        if (!INTEGRATIONS[id]) return fail(404, 'Unknown integration.');
        const store = (cfgOf().integrations ||= {});
        if (method === 'GET') { const denied = need('view'); if (denied) return denied; return ok(integrationView(id, store[id])); }
        if (method === 'PUT') {
          const denied = need('edit'); if (denied) return denied;
          const cur = store[id] || {}; const def = INTEGRATIONS[id];
          const secrets = { ...(cur.secrets || {}) }; const changed = [];
          for (const f of def.secrets) {
            if (body.secrets && f in body.secrets) {
              const v = body.secrets[f];
              if (v === null) { delete secrets[f]; changed.push(`${f} cleared`); }
              else if (typeof v === 'string' && v.trim()) { secrets[f] = { configured: true, last4: v.trim().slice(-4) }; changed.push(`${f} replaced`); }
            }
          }
          const config = { ...(cur.config || {}) };
          for (const [k, v] of Object.entries(body.config || {})) if (!SECRET_KEY.test(k)) config[k] = typeof v === 'string' ? v.trim() : v;
          const next = { ...cur, enabled: body.enabled === undefined ? Boolean(cur.enabled) : Boolean(body.enabled), config, secrets };
          if (next.enabled && !integrationView(id, next).configured) return fail(422, 'Fill in all required fields before enabling this integration.');
          store[id] = next;
          record(user, 'Updated integration', 'Settings', null, `${def.label}${next.enabled ? ' (enabled)' : ' (disabled)'}${changed.length ? `; ${changed.join(', ')}` : ''}`, 'Warning');
          return ok(integrationView(id, next));
        }
        if (method === 'POST' && sub === 'test') {
          const denied = need('edit'); if (denied) return denied;
          const v = integrationView(id, store[id]);
          const okRes = v.configured;
          const message = okRes ? `Simulated: ${v.label} accepted the saved settings. No real connection was made by the demo.` : 'Simulated: missing required settings, so the connection would fail.';
          store[id] = { ...(store[id] || {}), last_tested_at: new Date().toISOString(), last_test_status: okRes ? 'Success' : 'Failed', last_test_message: message };
          record(user, 'Tested integration (simulated)', 'Settings', null, `${v.label}: ${okRes ? 'Success' : 'Failed'}`, okRes ? 'Info' : 'Warning');
          return ok({ simulated: true, ok: okRes, ...integrationView(id, store[id]) });
        }
        return fail(405, 'Method not allowed');
      }
      if (res === 'api-keys') {
        if (method === 'GET' && !id) { const denied = need('view'); if (denied) return denied; return ok(keyList()); }
        if (method === 'POST' && !id) {
          const denied = need('manage'); if (denied) return denied;
          const name = String(body.name || '').trim(); if (!name) return fail(422, 'Give the key a name.', { name: ['Give the key a name.'] });
          const scopes = (Array.isArray(body.scopes) ? body.scopes : []).filter((x) => API_SCOPES.includes(x));
          if (!scopes.length) return fail(422, 'Choose at least one scope.', { scopes: ['Choose at least one scope.'] });
          const full = `vdk_live_${randHex(16)}`;
          const nid = keyList().reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
          const row = { id: nid, name, scopes, prefix: full.slice(0, 12), last4: full.slice(-4), created_at: new Date().toISOString(), created_by: user.name, last_used_at: null, revoked: false };
          keyList().push(row);
          record(user, 'Created API key', 'Settings', null, `${name} (${row.prefix}…${row.last4}), scopes: ${scopes.join(', ')}`, 'Warning');
          return ok({ ...row, key: full }, 201);
        }
        const row = keyList().find((r) => String(r.id) === String(id));
        if (!row) return fail(404, 'Not found');
        if (method === 'POST' && sub === 'revoke') {
          const denied = need('manage'); if (denied) return denied;
          row.revoked = true; row.revoked_at = new Date().toISOString();
          record(user, 'Revoked API key', 'Settings', null, `${row.name} (${row.prefix}…${row.last4})`, 'Warning');
          return ok(row);
        }
        return fail(405, 'Method not allowed');
      }
      if (res === 'webhooks') {
        const hooks = db.extras.store.webhooks;
        if (method === 'GET' && !id) { const denied = need('view'); if (denied) return denied; return ok(hooks); }
        if (method === 'POST' && !id) {
          const denied = need('manage'); if (denied) return denied;
          const url = String(body.url || '').trim();
          if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) return fail(422, 'Enter a valid URL starting with https://', { url: ['Enter a valid URL starting with https://'] });
          const events = (Array.isArray(body.events) ? body.events : []).filter((x) => WEBHOOK_EVENTS.includes(x));
          if (!events.length) return fail(422, 'Choose at least one event.', { events: ['Choose at least one event.'] });
          const secret = `whsec_${randHex(16)}`;
          const nid = hooks.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
          const row = { id: nid, url, events, enabled: body.enabled !== false, secret_last4: secret.slice(-4), created_at: new Date().toISOString(), last_delivery_at: null, last_status: null };
          hooks.push(row);
          record(user, 'Created webhook', 'Settings', null, url, 'Warning');
          return ok({ ...row, secret }, 201);
        }
        const row = hooks.find((r) => String(r.id) === String(id));
        if (!row) return fail(404, 'Not found');
        if (method === 'POST' && sub === 'test') {
          const denied = need('edit'); if (denied) return denied;
          row.last_delivery_at = new Date().toISOString(); row.last_status = 'Simulated 200';
          record(user, 'Tested webhook (simulated)', 'Settings', null, row.url);
          return ok({ simulated: true, ok: true, status: 200, message: 'Simulated delivery: nothing was sent to your URL by the demo.', ...row });
        }
        return fail(405, 'Method not allowed');
      }
    }

    // server-side permission check
    const mod = MODULE_OF[res];
    const billingOnly = res === 'settings' && method === 'PUT' && Object.keys(body).every((k) => k === 'billing');
    if (billingOnly) { if (!db.roles.find((r) => r.id === user.role)?.permissions?.billing?.edit) return fail(403, 'Your role cannot edit billing settings.'); }
    else if (mod && !(res === 'settings' && method === 'GET')) {
      const perms = db.roles.find((r) => r.id === user.role)?.permissions?.[mod];
      if (!perms?.[ACTION_OF[method]]) return fail(403, `Your role cannot ${ACTION_OF[method]} ${mod}.`);
    }

    // seeded defaults of the notification settings (used by "Reset to Default"; nothing is changed on the server)
    if (res === 'notifications' && id === 'settings-defaults' && method === 'GET') {
      if (!db.roles.find((r) => r.id === user.role)?.permissions?.notifications?.view) return fail(403, 'Your role cannot view notifications.');
      return ok(JSON.parse(JSON.stringify(NOTIFICATION_DEFAULTS)));
    }

    // simulated e-mail test: nothing is sent, the demo only validates the address
    if (res === 'notifications' && id === 'test-email' && method === 'POST') {
      if (!db.roles.find((r) => r.id === user.role)?.permissions?.notifications?.edit) return fail(403, 'Your role cannot edit notifications.');
      const to = String(body.to || '').trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return fail(422, 'Enter a valid e-mail address.', { to: ['Enter a valid e-mail address.'] });
      record(user, 'Sent test e-mail (simulated)', 'Settings', null, to);
      return ok({ ok: true, simulated: true, to });
    }

    // notification scheduler: creates due reminders (see demo/schedules.mjs). Body { force: false } respects the send window, { now } is for tests.
    if (res === 'notifications' && id === 'run-schedules' && method === 'POST') {
      if (!db.roles.find((r) => r.id === user.role)?.permissions?.notifications?.edit) return fail(403, 'Your role cannot edit notifications.');
      const at = body.now ? new Date(body.now) : new Date(); if (Number.isNaN(at.getTime())) return fail(400, 'Validation error', { now: ['Invalid date.'] });
      const r = runSchedules(at, { force: body.force !== false });
      record(user, 'Ran notification schedules', 'Settings', null, `${r.created} notification(s) created`, 'Info');
      return ok(r);
    }

    // Two-factor recovery codes: 8 one-time codes per user, stored only as SHA-256 hashes; the plain codes are returned once.
    if (res === 'two-factor' && (id === 'recovery-codes' || id === 'reset')) {
      if (!db.roles.find((r) => r.id === user.role)?.permissions?.admin?.edit) return fail(403, 'Your role cannot edit admin settings.');
      const vault = (db.twoFactorCodes ||= {});
      if (id === 'recovery-codes' && method === 'GET') return ok(Object.fromEntries(Object.entries(vault).map(([k, v]) => [k, v.filter((c) => !c.used).length])));
      const uid = Number(segs[2] ?? body.user_id); const target = db.admins.find((x) => x.id === uid);
      if (method !== 'POST') return fail(405, 'Method not allowed');
      if (!target) return fail(404, 'Admin user not found.');
      const store = db.extras.store['two-factor-users'];
      let row = store.find((r) => Number(r.user_id) === uid);
      if (id === 'recovery-codes') {
        const plain = Array.from({ length: 8 }, () => `${crypto.randomBytes(2).toString('hex')}-${crypto.randomBytes(2).toString('hex')}`.toUpperCase());
        vault[uid] = plain.map((c) => ({ hash: crypto.createHash('sha256').update(c).digest('hex'), used: false }));
        record(user, 'Generated 2FA recovery codes', SECURITY_MODULE, null, `${target.name}: 8 new one-time codes (previous codes invalidated)`, 'Warning');
        return ok({ user_id: uid, codes: plain, remaining: 8 });
      }
      delete vault[uid];
      if (row) Object.assign(row, { status: 'Not set up', method: '', last_enabled: null });
      else { row = { id: store.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1, user_id: uid, status: 'Not set up', method: '', last_enabled: null, created_at: new Date().toISOString() }; store.push(row); }
      record(user, 'Reset 2FA', SECURITY_MODULE, null, `${target.name}: two-factor status reset to Not set up`, 'Warning');
      return ok(row);
    }

    // generic collections and config documents used by the extra screens (see demo/seeds/*.mjs)
    if (res === 'store' || res === 'config') {
      const name = id; const key = `${res}:${name}`;
      const holder = db.extras[res];
      if (!(name in holder)) return fail(404, 'Not found');
      const mod2 = db.extras.modules[key];
      const perms2 = db.roles.find((r) => r.id === user.role)?.permissions?.[mod2];
      const need = ACTION_OF[method];
      // display formats (date, time, currency) are read by every signed-in screen, so reading them needs no module permission
      const publicRead = res === 'config' && name === 'system-config' && method === 'GET';
      if (mod2 && !publicRead && !perms2?.[need]) return fail(403, `Your role cannot ${need} ${mod2}.`);
      if (res === 'config') {
        if (method === 'GET') return ok(holder[name]);
        if (method === 'PUT') { const before = holder[name]; holder[name] = { ...holder[name], ...body }; const secure = ['session-policy', 'two-factor', 'access-policy', 'access-hours'].includes(name); record(user, secure ? `Changed ${name.replace(/-/g, ' ')}` : 'Updated settings', secure ? SECURITY_MODULE : 'Settings', null, name, secure ? 'Warning' : 'Info', diffFields(before, holder[name])); return ok(holder[name]); }
        return fail(405, 'Method not allowed');
      }
      if (name === 'notifications' && method === 'GET') runSchedules(new Date()); // lazy: due reminders appear whenever the lists are read
      const rows = holder[name];
      if (method === 'GET' && !sub) {
        if (!sub && segs[2] === undefined && segs.length === 2) return ok(rows.filter((r) => Object.entries(query).every(([k, v]) => !v || String(r[k]) === String(v))));
      }
      const rid = segs[2];
      if (method === 'GET') { const r = rows.find((x) => String(x.id) === String(rid)); return r ? ok(r) : fail(404, 'Not found'); }
      if (method === 'POST') { const nid = (rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)) + 1; const r = { ...body, id: nid, created_at: new Date().toISOString() }; rows.push(r); record(user, `Added ${name}`, 'Settings', null, `${name} #${nid}`); return ok(r, 201); }
      const idx = rows.findIndex((x) => String(x.id) === String(rid));
      if (idx < 0) return fail(404, 'Not found');
      if (method === 'PATCH') { rows[idx] = { ...rows[idx], ...body, id: rows[idx].id }; record(user, `Updated ${name}`, 'Settings', null, `${name} #${rows[idx].id}`); return ok(rows[idx]); }
      if (method === 'DELETE') { const [gone] = rows.splice(idx, 1); record(user, `Deleted ${name}`, 'Settings', null, `${name} #${gone.id}`, 'Warning'); return ok({ ok: true }); }
      return fail(405, 'Method not allowed');
    }

    // generic list helpers
    const list = (rows, v, filter) => { let out = rows.map(v); for (const [k, val] of Object.entries(query)) if (val && k in (out[0] || {})) out = out.filter((r) => String(r[k]) === String(val)); return ok(filter ? out.filter(filter) : out); };

    switch (res) {
      case 'companies': {
        if (method === 'GET' && !id) return list(db.companies, view.company);
        if (method === 'GET') { const c = company(id); return c ? ok(view.company(c)) : fail(404, 'Company not found.'); }
        if (method === 'POST') {
          const e = required(body, ['name', 'contact_name', 'email', 'phone']); if (e) return e;
          if (db.companies.some((c) => c.email.toLowerCase() === body.email.toLowerCase())) return fail(400, 'Validation error', { email: ['A company with this email already exists.'] });
          const n = nextId('company');
          const custom = String(body.code || '').trim().toUpperCase();
          if (custom && !/^[A-Z0-9][A-Z0-9-]{2,23}$/.test(custom)) return fail(400, 'Validation error', { code: ['Company ID can use letters, digits and hyphens (3-24 characters).'] });
          if (custom && db.companies.some((x) => String(x.code).toUpperCase() === custom)) return fail(400, 'Validation error', { code: ['This Company ID is already in use.'] });
          let autoN = n; while (db.companies.some((x) => x.code === `VD-${String(autoN).padStart(5, '0')}`)) autoN += 1;
          const c = { registration_type: 'Private Limited', gstin: '', pan: '', designation: '', address: '', city: '', state: '', pin: '', country: 'India', industry: '', website: '', remarks: '', ...body, id: n, code: custom || `VD-${String(autoN).padStart(5, '0')}`, created_at: today() };
          db.companies.push(c); record(user, 'Created company', 'Companies', c.id, `Company "${c.name}" registered`, 'Success'); return ok(view.company(c), 201);
        }
        const c = company(id); if (!c) return fail(404, 'Company not found.');
        if (method === 'PATCH') { const before = { ...c }; Object.assign(c, { ...body, id: c.id, code: c.code }); record(user, 'Updated company', 'Companies', c.id, 'Company details updated', 'Info', diffFields(before, c)); return ok(view.company(c)); }
        if (method === 'DELETE') {
          if (db.subscriptions.some((s) => s.company === c.id)) return fail(400, 'This company has subscriptions and cannot be deleted. Suspend its licence instead.');
          db.companies = db.companies.filter((x) => x.id !== c.id); record(user, 'Deleted company', 'Companies', null, c.name, 'Warning'); return ok({ ok: true });
        }
        break;
      }
      case 'plans': {
        if (method === 'GET' && !id) return ok(db.plans.map((p) => ({ ...p, companies: db.subscriptions.filter((s) => s.plan === p.id).length })));
        if (method === 'POST') {
          const e = required(body, ['name', 'price']); if (e) return e;
          const p = { description: '', billing: 'Annual', max_users: 25, max_projects: 50, storage_gb: 20, modules: [], active: true, popular: false, code: String(body.name).slice(0, 3).toUpperCase(), ...body, id: nextId('plan'), price: Number(body.price), created_at: today() };
          db.plans.push(p); record(user, 'Created plan', 'Subscriptions', null, `Plan "${p.name}"`, 'Success'); return ok(p, 201);
        }
        const p = plan(id); if (!p) return fail(404, 'Plan not found.');
        if (method === 'PATCH') { Object.assign(p, { ...body, id: p.id }); record(user, 'Updated plan', 'Subscriptions', null, `Plan "${p.name}"`); return ok(p); }
        if (method === 'DELETE') {
          if (db.subscriptions.some((s) => s.plan === p.id)) return fail(400, 'Companies are using this plan. Mark it inactive instead of deleting.');
          db.plans = db.plans.filter((x) => x.id !== p.id); return ok({ ok: true });
        }
        break;
      }
      case 'subscriptions': {
        if (method === 'GET' && !id) return list(db.subscriptions, view.subscription);
        if (method === 'POST' && !id) {
          const e = required(body, ['company', 'plan', 'start_date', 'end_date']); if (e) return e;
          const c = company(body.company); const p = plan(body.plan);
          if (!c) return fail(400, 'Validation error', { company: ['Company not found.'] });
          if (!p) return fail(400, 'Validation error', { plan: ['Plan not found.'] });
          if (body.end_date <= body.start_date) return fail(400, 'Validation error', { end_date: ['End date must be after the start date.'] });
          const live = db.subscriptions.find((s) => s.company === c.id && !['Expired'].includes(subStatus(s)));
          if (live) return fail(400, 'This company already has a running subscription. Use Renew / Upgrade instead.');
          const s = { id: nextId('sub'), company: c.id, plan: p.id, start_date: body.start_date, end_date: body.end_date, max_users: Number(body.max_users) || p.max_users || Number(licCfg().default_max_users) || 0, max_projects: Number(body.max_projects) || p.max_projects || Number(licCfg().default_max_projects) || 0, storage_gb: Number(body.storage_gb) || p.storage_gb || Number(licCfg().default_storage_gb) || 0, auto_renew: Boolean(body.auto_renew), renewal_reminder: body.renewal_reminder !== false, reminder_days: Number(body.reminder_days) || Number(licCfg().expiry_reminder_days) || 30, notes: body.notes || '', created_at: today() };
          db.subscriptions.push(s);
          const l = { id: nextId('lic'), company: c.id, subscription: s.id, key: newKey(), activation_limit: Number(body.activation_limit) || Number(licCfg().default_activation_limit) || 1, activations: 0, activated_at: null, suspended: false, suspended_reason: '', emailed_at: null, key_issued_at: today(), created_at: today() };
          db.licences.push(l); event(l, 'Generated', user.name, `${p.name} plan`);
          if (body.send_email !== false && licCfg().email_activation_key !== false) { l.emailed_at = today(); event(l, 'Emailed', 'System', c.email); }
          if (licCfg().email_assignment !== false) event(l, 'Emailed', 'System', `Subscription assignment email to ${c.email}`);
          if (!db.usage.find((u) => u.company === c.id)) db.usage.push({ company: c.id, users: 0, projects: 0, storage_gb: 0 });
          const inv = body.generate_invoice !== false ? makeInvoice(c.id, s.id, p, s.start_date) : null;
          record(user, 'Assigned subscription', 'Subscriptions', c.id, `${p.name} plan assigned; key ${l.key}`, 'Success');
          return ok({ subscription: view.subscription(s), licence: view.licence(l), invoice: inv ? view.invoice(inv) : null }, 201);
        }
        const s = db.subscriptions.find((x) => x.id === Number(id)); if (!s) return fail(404, 'Subscription not found.');
        if (method === 'GET') return ok(view.subscription(s));
        if (method === 'POST' && sub === 'renew') {
          const months = Number(body.months) || 12;
          const newPlan = body.plan ? plan(body.plan) : plan(s.plan);
          const from = daysBetween(today(), s.end_date) > 0 ? new Date(`${s.end_date}T00:00:00`) : new Date();
          const end = new Date(from); end.setMonth(end.getMonth() + months);
          const wasPlan = plan(s.plan); const snap = { ...s };
          if (!newPlan) return fail(400, 'Validation error', { plan: ['Plan not found.'] });
          if (newPlan.id !== wasPlan.id && licCfg().allow_plan_change === false) return fail(400, 'Changing plans is turned off in Licence Settings (Renewal Settings).');
          s.plan = newPlan.id; s.end_date = iso(end);
          if (body.plan) { s.max_users = newPlan.max_users; s.max_projects = newPlan.max_projects; s.storage_gb = newPlan.storage_gb; }
          const l = licenceFor(s.id); if (l) { event(l, newPlan.id !== wasPlan.id ? 'Plan changed' : 'Renewed', user.name, `${wasPlan.name} → ${newPlan.name}, valid to ${s.end_date}`); }
          const inv = makeInvoice(s.company, s.id, newPlan, today());
          record(user, 'Renewed subscription', 'Subscriptions', s.company, `${newPlan.name} until ${s.end_date}`, 'Success', diffFields({ plan: wasPlan.name, max_users: snap.max_users, max_projects: snap.max_projects, storage_gb: snap.storage_gb, end_date: snap.end_date }, { plan: newPlan.name, max_users: s.max_users, max_projects: s.max_projects, storage_gb: s.storage_gb, end_date: s.end_date }, { plan: 'Plan Name', max_users: 'User Limit', max_projects: 'Project Limit', storage_gb: 'Storage Limit (GB)', end_date: 'Valid Until' }));
          return ok({ subscription: view.subscription(s), invoice: view.invoice(inv) });
        }
        if (method === 'PATCH') { const before = { ...s }; Object.assign(s, { ...body, id: s.id }); record(user, 'Updated subscription', 'Subscriptions', s.company, 'Limits or dates changed', 'Info', diffFields(before, s, { max_users: 'User Limit', max_projects: 'Project Limit', storage_gb: 'Storage Limit (GB)', start_date: 'Valid From', end_date: 'Valid Until', plan: 'Plan ID' })); return ok(view.subscription(s)); }
        break;
      }
      case 'licences': {
        if (method === 'GET' && !id) { housekeeping(); return list(db.licences, view.licence); }
        if (method === 'POST' && id === 'generate') {
          // Issue (or re-issue) the activation key for a company's subscription, with the key options stored on the licence.
          const e = required(body, ['company']); if (e) return e;
          const c = company(body.company); if (!c) return fail(400, 'Validation error', { company: ['Company not found.'] });
          const subs = db.subscriptions.filter((x) => x.company === c.id).sort((a, b) => b.end_date.localeCompare(a.end_date));
          const s = body.subscription ? subs.find((x) => x.id === Number(body.subscription)) : subs[0];
          if (!s) return fail(400, 'Validation error', { company: ['This company has no subscription yet. Assign a subscription first.'] });
          if (daysBetween(today(), s.end_date) < 0) return fail(400, 'Validation error', { company: ['This subscription has expired. Renew it before generating a key.'] });
          const keyType = body.key_type || 'Standard';
          if (!['Standard', 'Hardware Bound', 'Domain Bound'].includes(keyType)) return fail(400, 'Validation error', { key_type: ['Choose Standard, Hardware Bound or Domain Bound.'] });
          const cfg = licCfg();
          const limit = body.activation_limit === undefined || body.activation_limit === '' ? (Number(cfg.default_activation_limit) || 1) : Number(body.activation_limit);
          if (!(limit >= 1)) return fail(400, 'Validation error', { activation_limit: ['Enter at least 1.'] });
          const grace = body.offline_grace === false ? 0 : (body.offline_grace_days === undefined ? Number(cfg.offline_grace_days) || 0 : Number(body.offline_grace_days));
          if (!(grace >= 0)) return fail(400, 'Validation error', { offline_grace_days: ['Enter 0 or more days.'] });
          const mode = body.activation_mode === undefined || body.activation_mode === '' ? (cfg.activation_mode === 'offline' ? 'offline' : 'online') : body.activation_mode;
          if (!['online', 'offline'].includes(mode)) return fail(400, 'Validation error', { activation_mode: ['Choose online or offline.'] });
          // Licence Validity: the key can end earlier than the subscription ('subscription' = same as the subscription period)
          const kv = body.key_validity === undefined || body.key_validity === '' || body.key_validity === 'subscription' ? 'subscription' : Number(body.key_validity);
          if (kv !== 'subscription' && !(Number.isInteger(kv) && kv >= 1 && kv <= 60)) return fail(400, 'Validation error', { key_validity: ['Choose the subscription period or a number of months (1 to 60).'] });
          let keyUntil = null;
          if (kv !== 'subscription') { const d = new Date(); d.setMonth(d.getMonth() + kv); keyUntil = iso(d); if (keyUntil >= s.end_date) keyUntil = null; }
          const opts = { activation_mode: mode, key_validity: kv, key_valid_until: keyUntil, bind_domain: body.bind_domain === undefined ? Boolean(cfg.bind_domain) : Boolean(body.bind_domain), key_type: keyType, activation_limit: limit, environment: body.environment || 'Production', deployment_type: body.deployment_type || 'Cloud / SaaS', bind_company: Boolean(body.bind_company), offline_grace_days: grace, allow_reactivation: body.allow_reactivation !== false, ip_restriction: Boolean(body.ip_restriction), notes: String(body.notes || '') };
          let lic = licenceFor(s.id);
          if (lic && !body.regenerate) return fail(409, 'This subscription already has an activation key. Confirm to replace it; the current key stops working.', { existing: ['A key already exists.'] });
          if (lic) {
            const old = lic.key;
            Object.assign(lic, opts, { key: newKey(), activations: 0, activated_at: null, key_issued_at: today(), bound_hardware: '', bound_domain: '', bound_ip: '', last_ip: '' });
            event(lic, 'Key regenerated', user.name, `New ${keyType} key issued; old key stopped working`);
            record(user, 'Regenerated activation key', 'Licences', c.id, `${old} → ${lic.key}`, 'Warning');
          } else {
            lic = { id: nextId('lic'), company: c.id, subscription: s.id, key: newKey(), ...opts, activations: 0, activated_at: null, suspended: false, suspended_reason: '', emailed_at: null, key_issued_at: today(), created_at: today() };
            db.licences.push(lic); event(lic, 'Generated', user.name, `${plan(s.plan)?.name} plan`);
            record(user, 'Generated activation key', 'Licences', c.id, lic.key, 'Success');
          }
          lic.generated_by = user.name; lic.generated_at = new Date().toISOString();
          // the activation email is sent (recorded) automatically when Licence Settings allow it; the manual Send / Resend stays available
          if (body.send_email !== false && cfg.email_activation_key !== false && cfg.email_assignment !== false) { lic.emailed_at = today(); lic.emailed_to = c.email; lic.email_status = 'Sent'; event(lic, 'Emailed', 'System', c.email); }
          else { lic.emailed_at = null; lic.emailed_to = ''; lic.email_status = 'Not sent'; }
          return ok({ licence: view.licence(lic), subscription: view.subscription(s) }, 201);
        }
        const l = db.licences.find((x) => x.id === Number(id)); if (!l) return fail(404, 'Licence not found.');
        if (method === 'GET') return ok(view.licence(l));
        if (method === 'POST' && sub === 'suspend') {
          const e = required(body, ['reason']); if (e) return e;
          const cfg = licCfg();
          if (cfg.allow_manual_suspension === false) return fail(400, 'Manual suspension is turned off in Licence Settings.');
          const note = String(body.note || '').trim();
          l.suspended = true; l.suspended_reason = String(body.reason).trim(); l.suspended_note = note; l.suspended_at = new Date().toISOString();
          event(l, 'Suspended', user.name, note ? `${l.suspended_reason}: ${note}` : l.suspended_reason);
          if (cfg.notify_on_suspension !== false && cfg.email_suspension !== false) event(l, 'Emailed', 'System', `Suspension notice to ${company(l.company)?.email}`);
          record(user, 'Suspended licence', 'Licences', l.company, l.suspended_reason, 'Warning'); return ok(view.licence(l));
        }
        if (method === 'POST' && sub === 'reactivate') {
          const cfg = licCfg();
          l.suspended = false; l.suspended_reason = ''; l.suspended_note = ''; l.suspended_at = null; l.no_auto_suspend_until = iso(addDays(Number(cfg.payment_grace_days) || 3));
          event(l, 'Reactivated', user.name);
          if (cfg.email_suspension !== false) event(l, 'Emailed', 'System', `Reactivation notice to ${company(l.company)?.email}`);
          record(user, 'Reactivated licence', 'Licences', l.company, l.key, 'Success'); return ok(view.licence(l));
        }
        if (method === 'POST' && sub === 'resend') { l.emailed_at = today(); l.emailed_to = company(l.company)?.email || ''; l.email_status = 'Sent'; event(l, 'Emailed', user.name, company(l.company)?.email); record(user, 'Resent activation key', 'Licences', l.company, company(l.company)?.email); return ok(view.licence(l)); }
        if (method === 'POST' && sub === 'regenerate') {
          const old = l.key; l.key = newKey(); l.activations = 0; l.activated_at = null; l.key_issued_at = today(); l.bound_hardware = ''; l.bound_domain = ''; l.bound_ip = ''; event(l, 'Key regenerated', user.name, 'Old key stopped working'); l.emailed_at = today(); event(l, 'Emailed', 'System', company(l.company)?.email);
          record(user, 'Regenerated activation key', 'Licences', l.company, `${old} → ${l.key}`, 'Warning'); return ok(view.licence(l));
        }
        break;
      }
      case 'licence-events': { housekeeping(); return ok(db.events.map((e) => { const l = db.licences.find((x) => x.id === e.licence); return { ...e, company_name: company(e.company)?.name, company_code: company(e.company)?.code, plan_name: plan(db.subscriptions.find((x) => x.id === l?.subscription)?.plan)?.name || '', key: l?.key || '' }; })); }
      case 'invoices': {
        // drafts are hidden from every consumer (dashboard, reports, alerts, payments) unless the caller asks for them with ?include_drafts=1
        if (method === 'GET' && !id) return list(db.invoices, view.invoice, (i) => query.include_drafts === '1' || !i.draft);
        if (method === 'POST' && !id) {
          const e = required(body, ['company', 'items']); if (e) return e;
          if (!Array.isArray(body.items) || !body.items.length) return fail(400, 'Validation error', { items: ['Add at least one item.'] });
          const n = nextId('inv'); const isDraft = body.draft === true;
          const inv = { id: n, number: isDraft ? '' : nextInvoiceNumber(), draft: isDraft, company: Number(body.company), subscription: body.subscription ? Number(body.subscription) : null, issue_date: body.issue_date || today(), due_date: body.due_date || iso(addDays(Number(db.settings.billing.default_due_days) || 15, new Date(body.issue_date || today()))), items: cleanItems(body.items), gst_rate: body.gst_rate ?? db.settings.billing.default_gst_rate, notes: body.notes || '', type: body.type || 'Subscription', created_at: today() };
          db.invoices.push(inv); record(user, isDraft ? 'Saved invoice draft' : 'Created invoice', 'Billing', inv.company, isDraft ? `Draft for ${company(inv.company)?.name}` : inv.number, 'Success'); return ok(view.invoice(inv), 201);
        }
        const inv = db.invoices.find((x) => x.id === Number(id)); if (!inv) return fail(404, 'Invoice not found.');
        if (method === 'GET') return ok(view.invoice(inv));
        if ((method === 'POST' || method === 'PATCH') && sub === 'issue') {
          if (!inv.draft) return fail(400, 'This invoice has already been issued.');
          if (!inv.items.some((i) => i.description && Number(i.rate) > 0)) return fail(400, 'Add at least one item with a description and a unit price before issuing.');
          inv.number = nextInvoiceNumber(); inv.draft = false; inv.issued_at = new Date().toISOString();
          record(user, 'Issued invoice', 'Billing', inv.company, `${inv.number} issued from draft`, 'Success'); return ok(view.invoice(inv));
        }
        if (method === 'DELETE') {
          if (!inv.draft) return fail(400, 'Only draft invoices can be deleted.');
          db.invoices = db.invoices.filter((x) => x.id !== inv.id); record(user, 'Deleted invoice draft', 'Billing', inv.company, `Draft for ${company(inv.company)?.name}`, 'Warning'); return ok({ ok: true });
        }
        if (method === 'POST' && sub === 'remind') {
          const st = invTotals(inv).status;
          if (inv.draft) return fail(400, 'This invoice is still a draft. Issue it first.');
          if (!['Pending', 'Partial', 'Overdue'].includes(st)) return fail(400, `No reminder needed: this invoice is ${st}.`);
          const cfg = payCfg();
          if (cfg.allow_payment_reminders === false) return fail(400, 'Payment reminders are turned off in Payment Settings.');
          const c = company(inv.company); const to = c?.email || '';
          if (!to) return fail(400, 'This company has no email address on file.');
          const gap = cfg.reminder_gap_days === undefined ? 1 : Math.max(0, Number(cfg.reminder_gap_days) || 0);
          if (gap > 0 && inv.last_reminded_at && daysBetween(String(inv.last_reminded_at).slice(0, 10), today()) < gap) return fail(400, `A reminder for ${inv.number} was already sent on ${String(inv.last_reminded_at).slice(0, 10)}. Reminders can be sent every ${gap} day${gap === 1 ? '' : 's'}.`);
          const at = new Date().toISOString(); const t = invTotals(inv);
          inv.reminder_count = (inv.reminder_count || 0) + 1; inv.last_reminded_at = at; (inv.reminders ||= []).push({ at, by: user.name, to });
          record(user, 'Sent payment reminder', 'Billing', inv.company, `Reminder #${inv.reminder_count} for ${inv.number} (balance ₹${t.balance.toLocaleString('en-IN')}) sent to ${to}`, 'Success');
          // also leave a record in the notifications list, unless payment notifications / the due-reminder rule are switched off
          const ns = db.extras.config['notification-settings']; const nrows = db.extras.store.notifications;
          const rule = (ns?.reminder_rules || []).find((r) => r.event === 'Payment Due / Pending');
          let notified = false;
          if (Array.isArray(nrows) && ns?.system_enabled !== false && ns?.types?.payment?.enabled !== false && rule?.enabled !== false) {
            nrows.push({ id: nrows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1, kind: 'sent', title: `Payment reminder for ${inv.number}`, text: `Reminder #${inv.reminder_count} sent to ${c.name} (${to}): ₹${t.balance.toLocaleString('en-IN')} is due on ${inv.due_date}.`, type: 'Payment', status: 'Sent', company: c.name, created_at: at });
            notified = true;
          }
          return ok({ ...view.invoice(inv), reminder_sent_to: to, notification_created: notified });
        }
        if (method === 'POST' && sub === 'send') {
          if (inv.draft) return fail(400, 'This invoice is still a draft. Issue it first.');
          const to = company(inv.company)?.email || '';
          if (!to) return fail(400, 'This company has no email address on file.');
          inv.sent_at = new Date().toISOString();
          record(user, 'Sent invoice', 'Billing', inv.company, `${inv.number} emailed to ${to}`, 'Success');
          return ok({ ok: true, sent_to: to, sent_at: inv.sent_at });
        }
        if (method === 'PATCH') {
          const { draft: _d, reminder_count: _rc, last_reminded_at: _lr, reminders: _rs, issued_at: _ia, ...rest } = body;
          if (rest.items !== undefined) { if (!Array.isArray(rest.items) || !rest.items.length) return fail(400, 'Validation error', { items: ['Add at least one item.'] }); rest.items = cleanItems(rest.items); }
          if (rest.company !== undefined) rest.company = Number(rest.company);
          Object.assign(inv, { ...rest, id: inv.id, number: inv.number }); return ok(view.invoice(inv));
        }
        break;
      }
      case 'payments': {
        if (method === 'GET' && !id) return list(db.payments, view.payment);
        if (method === 'POST') {
          const e = required(body, ['invoice', 'amount', 'mode', 'date']); if (e) return e;
          const inv = db.invoices.find((i) => i.id === Number(body.invoice)); if (!inv) return fail(400, 'Validation error', { invoice: ['Invoice not found.'] });
          if (inv.draft) return fail(400, 'Validation error', { invoice: ['This invoice is a draft. Issue it before recording a payment.'] });
          const rc = checkReceipt(body.receipt); if (rc.error) return fail(400, 'Validation error', { receipt: [rc.error] });
          const amount = Number(body.amount); if (!(amount > 0)) return fail(400, 'Validation error', { amount: ['Enter an amount above zero.'] });
          const t = invTotals(inv);
          const cfg = payCfg();
          // with "auto update invoice status" off, a new payment waits as Pending until someone marks it Received
          const status = cfg.auto_update_invoice_status === false ? 'Pending' : (body.status || 'Received');
          if (amount > t.balance && status === 'Received') return fail(400, 'Validation error', { amount: [`Only ₹${t.balance.toLocaleString('en-IN')} is still due on this invoice.`] });
          if (cfg.allow_partial_payment === false && status === 'Received' && amount < t.balance) return fail(400, 'Validation error', { amount: [`Partial payments are turned off. Record the full balance of ₹${t.balance.toLocaleString('en-IN')}.`] });
          const n = nextId('pay');
          const p = { id: n, number: `PAY-${String(n).padStart(4, '0')}`, invoice: inv.id, company: inv.company, amount, mode: body.mode, reference: body.reference || '', date: body.date, status, remarks: body.remarks || '', created_at: today(), ...(rc.receipt ? { receipt: rc.receipt } : {}) };
          db.payments.push(p); record(user, 'Recorded payment', 'Billing', inv.company, `${p.number} ₹${amount} on ${inv.number}`, 'Success');
          if (p.status === 'Received' && (body.send_receipt === true || (body.send_receipt === undefined && cfg.send_payment_notification !== false))) record(user, 'Payment receipt emailed', 'Billing', inv.company, `${p.number} sent to ${company(inv.company)?.email || 'company'}`, 'Success');
          // optional: a fully paid invoice lifts a "Payment Overdue" suspension of its subscription's licence
          if (body.activate_subscription === true && p.status === 'Received' && invTotals(inv).status === 'Paid') {
            const l = licenceFor(inv.subscription);
            if (l?.suspended && /payment/i.test(l.suspended_reason || '')) {
              l.suspended = false; l.suspended_reason = ''; l.suspended_note = ''; l.suspended_at = null; l.no_auto_suspend_until = iso(addDays(Number(licCfg().payment_grace_days) || 3));
              event(l, 'Reactivated', user.name, `Invoice ${inv.number} paid in full`);
              record(user, 'Reactivated licence', 'Licences', l.company, `${l.key} (payment ${p.number})`, 'Success');
              p.subscription_reactivated = true;
            }
          }
          return ok(view.payment(p), 201);
        }
        const p = db.payments.find((x) => x.id === Number(id)); if (!p) return fail(404, 'Payment not found.');
        if (method === 'GET' && sub === 'receipt') return p.receipt ? ok(p.receipt) : fail(404, 'No receipt was uploaded for this payment.');
        if (method === 'PATCH') {
          if (!['Received', 'Pending'].includes(body.status)) return fail(400, 'Validation error', { status: ['Status must be Received or Pending.'] });
          if (body.status === 'Received') { const inv = db.invoices.find((i) => i.id === p.invoice); const t = invTotals(inv); if (p.status !== 'Received' && p.amount > t.balance) return fail(400, 'This payment is more than the balance due on the invoice.'); if (p.status !== 'Received' && payCfg().allow_partial_payment === false && p.amount < t.balance) return fail(400, 'Partial payments are turned off. Only a payment that clears the full balance can be marked Received.'); }
          p.status = body.status; record(user, 'Updated payment status', 'Billing', p.company, `${p.number} → ${p.status}`); return ok(view.payment(p));
        }
        break;
      }
      case 'usage': return ok(db.usage.map(view.usage));
      case 'admin-users': {
        const out = (a) => ({ ...view.admin(a), ...authInfo(a), total_logins: (a.login_base || 0) + db.logs.filter((l) => l.action === 'User login' && l.details === `Signed in as ${a.email}`).length });
        const emailTaken = (email, selfId) => db.admins.some((x) => x.id !== selfId && x.email.toLowerCase() === String(email).toLowerCase());
        const FIELDS = ['name', 'email', 'mobile', 'designation', 'active', 'force_password_change', 'two_factor', 'login_expiry'];
        if (method === 'GET') return ok(db.admins.map(out));
        if (method === 'POST' && sub === 'reset-password') {
          const a = db.admins.find((x) => x.id === Number(id)); if (!a) return fail(404, 'User not found.');
          if (user.role !== 1) return fail(403, 'Only a Super Admin can reset passwords.');
          if (String(body.password || '').length < 8) return fail(400, 'Validation error', { password: ['Use at least 8 characters.'] });
          a.password = body.password; a.force_password_change = body.force_change !== false; a.password_changed_at = new Date().toISOString();
          record(user, 'Reset admin password', 'Admin & Access', null, a.email, 'Warning'); return ok({ ok: true });
        }
        if (method === 'POST') {
          const e = required(body, ['name', 'email', 'role', 'password']); if (e) return e;
          if (String(body.password).length < 8) return fail(400, 'Validation error', { password: ['Use at least 8 characters.'] });
          if (emailTaken(body.email)) return fail(400, 'Validation error', { email: ['This email is already in use.'] });
          if (!db.roles.some((r) => r.id === Number(body.role))) return fail(400, 'Validation error', { role: ['Choose an existing role.'] });
          const a = { id: nextId('admin'), name: body.name, email: body.email, mobile: body.mobile || '', designation: body.designation || '', role: Number(body.role), active: body.active !== false, password: body.password, password_changed_at: new Date().toISOString(), force_password_change: body.force_password_change === undefined ? Boolean(policy().force_change_first_login) : Boolean(body.force_password_change), two_factor: Boolean(body.two_factor), login_expiry: body.login_expiry || '', login_base: 0, created_at: today(), last_login: null };
          db.admins.push(a); record(user, 'Created admin user', 'Admin & Access', null, a.email, 'Success'); return ok(out(a), 201);
        }
        const a = db.admins.find((x) => x.id === Number(id)); if (!a) return fail(404, 'User not found.');
        if (method === 'PATCH') {
          if (a.id === user.id && (body.active === false || (body.role && Number(body.role) !== a.role))) return fail(400, 'You cannot deactivate yourself or change your own role.');
          if (body.email !== undefined && emailTaken(body.email, a.id)) return fail(400, 'Validation error', { email: ['This email is already in use.'] });
          if (body.password && String(body.password).length < 8) return fail(400, 'Validation error', { password: ['Use at least 8 characters.'] });
          if (body.role && !db.roles.some((r) => r.id === Number(body.role))) return fail(400, 'Validation error', { role: ['Choose an existing role.'] });
          for (const k of FIELDS) if (body[k] !== undefined) a[k] = body[k];
          if (body.password) { a.password = body.password; a.password_changed_at = new Date().toISOString(); } if (body.role) { if (Number(body.role) !== a.role && policy().invalidate_on_role_change !== false) endSessions(a.id); a.role = Number(body.role); }
          record(user, 'Updated admin user', 'Admin & Access', null, a.email); return ok(out(a));
        }
        break;
      }
      case 'roles': {
        if (method === 'GET') return ok(db.roles.map(view.role));
        const nameTaken = (name, selfId) => db.roles.some((x) => x.id !== selfId && x.name.trim().toLowerCase() === String(name).trim().toLowerCase());
        if (method === 'POST') {
          const e = required(body, ['name']); if (e) return e;
          if (nameTaken(body.name)) return fail(400, 'Validation error', { name: ['A role with this name already exists.'] });
          const r = { id: nextId('role'), name: body.name.trim(), description: body.description || '', active: body.active !== false, system: Boolean(body.system), locked: false, own_companies_only: Boolean(body.own_companies_only), restrict_billing: Boolean(body.restrict_billing), permissions: normPerms(body.permissions) };
          db.roles.push(r); record(user, 'Created role', 'Admin & Access', null, r.name, 'Success'); return ok(view.role(r), 201);
        }
        const r = db.roles.find((x) => x.id === Number(id)); if (!r) return fail(404, 'Role not found.');
        if (method === 'PATCH') {
          if (r.locked && (body.active === false || (body.permissions && PANEL_MODULES.some((m) => PERM_FLAGS.some((f) => !body.permissions[m]?.[f]))))) return fail(400, 'The Super Admin role must keep full access and stay active.');
          if (body.name !== undefined && (!String(body.name).trim() || nameTaken(body.name, r.id))) return fail(400, 'Validation error', { name: [String(body.name).trim() ? 'A role with this name already exists.' : 'This field is required.'] });
          for (const k of ['name', 'description', 'active', 'own_companies_only', 'restrict_billing']) if (body[k] !== undefined) r[k] = k === 'name' ? String(body[k]).trim() : body[k];
          if (body.permissions) { r.permissions = normPerms(body.permissions); if (policy().invalidate_on_role_change !== false) for (const a of db.admins) if (a.role === r.id) endSessions(a.id, ctx.token); }
          record(user, 'Updated role', 'Admin & Access', null, r.name); return ok(view.role(r));
        }
        if (method === 'DELETE') {
          if (r.system) return fail(400, 'A system role cannot be deleted.');
          const n = db.admins.filter((a) => a.role === r.id).length;
          if (n) return fail(400, `This role is assigned to ${n} user${n === 1 ? '' : 's'}. Move them to another role before deleting it.`);
          db.roles.splice(db.roles.indexOf(r), 1); record(user, 'Deleted role', 'Admin & Access', null, r.name, 'Warning'); return ok({ ok: true });
        }
        break;
      }
      case 'activity-logs': return ok(db.logs.slice(0, 500).map((l) => {
        const a = db.admins.find((x) => x.id === l.user_id); const co = l.company_id ? company(l.company_id) : null; const v = co ? view.company(co) : null;
        const sub = v?.subscription_id ? db.subscriptions.find((x) => x.id === v.subscription_id) : null;
        return { ...l, user_email: a?.email || '', user_mobile: a?.mobile || '', company_code: co?.code || '', plan_name: v?.plan_name || '', subscription_ref: sub ? `SUB-${String(sub.id).padStart(6, '0')}` : '', licence_key: v?.licence_key || '', valid_from: v?.valid_from || null, valid_to: v?.valid_to || null };
      }));
      case 'settings': {
        if (method === 'GET') return ok(db.settings);
        if (method === 'PUT') { const changes = []; for (const k of Object.keys(body)) { if (db.settings[k] && typeof body[k] === 'object') { const before = db.settings[k]; db.settings[k] = { ...db.settings[k], ...body[k] }; changes.push(...diffFields(before, db.settings[k]).map((d) => ({ ...d, field: `${k}: ${d.field}` }))); } } record(user, 'Updated settings', 'Settings', null, Object.keys(body).join(', '), 'Info', changes); return ok(db.settings); }
        break;
      }
      default: break;
    }
    return fail(404, 'Not found');
  }

  const server = http.createServer((req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/__reset' && req.method === 'POST') { db = buildSeed(); sessions.clear(); res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); return res.end('{"ok":true}'); }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      let body = {};
      try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch { body = {}; }
      const segs = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      // session policy: inactivity timeout and absolute duration are enforced here
      const pol = policy(); const meta = sessionMeta.get(token); ctx.expired = false;
      if (meta && (Date.now() - meta.last > (Number(pol.inactivity_minutes) || 30) * 60000 || Date.now() - meta.at > (Number(pol.absolute_hours) || 8) * 3600000)) { sessions.delete(token); sessionMeta.delete(token); ctx.expired = true; }
      else if (meta) meta.last = Date.now();
      ctx.ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || ''; ctx.ua = String(req.headers['user-agent'] || ''); ctx.token = token;
      const user = db.admins.find((a) => a.id === sessions.get(token)) || null;
      let out;
      try { out = route(req.method, segs, Object.fromEntries(url.searchParams), body, user, req.socket.remoteAddress || ''); if (user) out = policyShape(user, segs, out); } catch (e) { console.error(e); out = fail(500, 'Server error'); }
      log(`${req.method} ${url.pathname} → ${out.status}`);
      res.writeHead(out.status, { ...cors, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out.body));
    });
  });
  return { server, runSchedules, reset: () => { db = buildSeed(); sessions.clear(); } };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const port = Number(process.env.DEMO_PORT || 8788);
  createDemoServer().server.listen(port, () => console.log(`Subscription demo API on http://localhost:${port}/api`));
}
