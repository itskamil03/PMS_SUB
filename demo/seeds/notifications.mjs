/**
 * Demo data for the Notifications screens (served by the generic /store and /config endpoints).
 *   store  notifications          manual notifications, announcements and messages sent to a company
 *   store  notification-templates the 12 message templates (placeholders like {{company_name}})
 *   config notification-settings  every setting on the Notification Settings screens
 *   config notification-state     which alerts were read / archived: { read: { <alertId>: true }, archived: { ... } }
 */
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const inDays = (d, hh = 9) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(hh, 0, 0, 0); return x.toISOString(); };

const SIGN = '\n\nRegards,\nVenturing Digitally Pvt. Ltd.';
// default_subject / default_body keep the original wording so "Reset to Default" can restore it after edits
const tpl = (name, type, subject, body, extra = {}) => ({ name, type, email: true, inapp: true, enabled: true, subject, body: body + SIGN, default_subject: subject, default_body: body + SIGN, ...extra });

const templates = [
  tpl('Subscription Expiry Reminder', 'Subscription', 'Your Subscription is Expiring in {{days_remaining}} Days',
    'Hello {{company_name}},\n\nYour subscription for the {{plan_name}} plan will expire in {{days_remaining}} days (on {{expiry_date}}).\n\nTo ensure uninterrupted access to the Project Management Software, please renew your subscription before the expiry date.\n\nIf you need any assistance, feel free to contact our support team at {{support_email}}.', { action: 'Renew Subscription' }),
  tpl('Subscription Renewal Confirmation', 'Subscription', 'Your {{plan_name}} subscription has been renewed',
    'Hello {{company_name}},\n\nThank you. Your {{plan_name}} subscription has been renewed and is now valid until {{expiry_date}}.\n\nYour licence key remains {{licence_key}}.'),
  tpl('Licence Activation', 'Licence', 'Your licence key for {{company_name}}',
    'Hello {{company_name}},\n\nYour licence has been generated. Use the key below to activate the software at {{app_url}}.\n\nLicence key: {{licence_key}}\nPlan: {{plan_name}}\nValid until: {{expiry_date}}', { action: 'Activate Licence' }),
  tpl('Licence Expiry Reminder', 'Licence', 'Your licence expires in {{days_remaining}} days',
    'Hello {{company_name}},\n\nLicence {{licence_key}} will expire on {{expiry_date}} ({{days_remaining}} days from now). Please renew to keep the software active.', { action: 'Renew Licence' }),
  tpl('Payment Received', 'Payment', 'Payment received for invoice {{invoice_number}}',
    'Hello {{company_name}},\n\nWe have received your payment of {{amount}} for invoice {{invoice_number}}. Thank you.'),
  tpl('Payment Pending Reminder', 'Payment', 'Payment pending for invoice {{invoice_number}}',
    'Hello {{company_name}},\n\nInvoice {{invoice_number}} for {{amount}} is still pending. Please arrange the payment at the earliest, or write to {{support_email}} if you have any questions.', { action: 'View Invoice' }),
  tpl('Usage Limit - 80% Alert', 'Usage', 'You have used {{usage_percent}} of your plan limit',
    'Hello {{company_name}},\n\nYour usage has reached {{usage_percent}} of the {{limit}} included in the {{plan_name}} plan. Consider upgrading before you reach the limit.', { action: 'Upgrade Plan' }),
  tpl('Usage Limit - 90% Alert', 'Usage', 'You have used {{usage_percent}} of your plan limit',
    'Hello {{company_name}},\n\nYour usage has reached {{usage_percent}} of the {{limit}} included in the {{plan_name}} plan. Please upgrade soon to avoid interruption.', { action: 'Upgrade Plan' }),
  tpl('Usage Limit Reached (100%)', 'Usage', 'Plan limit reached for {{company_name}}',
    'Hello {{company_name}},\n\nYou have reached 100% of the {{limit}} included in the {{plan_name}} plan. New additions may be blocked until you upgrade.', { action: 'Upgrade Plan' }),
  tpl('Plan Upgrade Suggestion', 'Subscription', 'A better plan for {{company_name}}',
    'Hello {{company_name}},\n\nBased on your recent usage ({{usage_percent}} of {{limit}}), a higher plan than {{plan_name}} may suit you better. Write to {{support_email}} or call {{support_phone}} and we will help you upgrade.'),
  tpl('System Maintenance Notice', 'System', 'Scheduled maintenance',
    'Hello {{company_name}},\n\nWe will carry out scheduled maintenance on the platform. The software may be briefly unavailable. We apologise for the inconvenience.'),
  tpl('Product Update Announcement', 'System', 'New update available',
    'Hello {{company_name}},\n\nA new version of the Project Management Software is available at {{app_url}}. See the release notes for what is new.'),
];
const TYPES = ['licence', 'subscription', 'payment', 'usage', 'system'];
const matrix = {};
const MATRIX_ON = {
  licence: ['company_admin', 'licence_admin', 'platform_admin'], subscription: ['company_admin', 'billing_contact', 'platform_admin'],
  payment: ['company_admin', 'billing_contact', 'platform_admin'], usage: ['company_admin', 'usage_monitor', 'platform_admin'], system: ['company_admin', 'platform_admin'],
};
for (const t of TYPES) {
  matrix[t] = {};
  for (const g of ['company_admin', 'billing_contact', 'licence_admin', 'usage_monitor', 'platform_admin']) {
    const on = MATRIX_ON[t].includes(g);
    matrix[t][g] = { email: on, inapp: on && !(t === 'system' && g === 'licence_admin') };
  }
}

export const DEFAULT_SETTINGS = {
  system_enabled: true, email_enabled: true, inapp_enabled: true, all_companies_enabled: true,
  language: 'English', retention_days: 90, daily_summary: true, include_company_admins: true,
  types: {
    licence: { label: 'Licence Notifications', trigger: 'Activation, expiry, deactivation or renewal.', short: 'Activation, expiry and licence alerts', enabled: true, email: true, inapp: true },
    subscription: { label: 'Subscription Notifications', trigger: 'Subscription creation, expiry, renewal or plan change.', short: 'Activation, expiry and renewal alerts', enabled: true, email: true, inapp: true },
    payment: { label: 'Payment Notifications', trigger: 'Payment recorded, pending, partial or due reminder.', short: 'Payment received and due reminders', enabled: true, email: true, inapp: true },
    usage: { label: 'Usage Notifications', trigger: 'Usage reaching 80%, 90% and 100% of plan limits.', short: 'Usage limit and threshold alerts', enabled: true, email: true, inapp: true },
    system: { label: 'System Notifications', trigger: 'Product updates, maintenance, and important announcements.', short: 'Product updates and system alerts', enabled: true, email: true, inapp: true },
  },
  usage_thresholds: { first: { percent: 80, enabled: true }, second: { percent: 90, enabled: true }, limit: { percent: 100, enabled: true } },
  expiry_reminder_days: [30, 15, 7, 3, 1],
  alert_overdue_invoices: true, alert_suspended_licences: true, alert_awaiting_activation: true, alert_recent_payments: true,
  support_email: 'support@venturingdigitally.test', support_phone: '+91 00000 00000', app_url: 'https://app.venturingdigitally.test',
  email_channel: { enabled: true, sender_name: 'Venturing Digitally', sender_email: 'no-reply@venturingdigitally.test', provider: 'Custom SMTP', host: 'smtp.example.test', port: '587', encryption: 'TLS', status: 'Connected' },
  inapp_channel: { enabled: true, behaviour: 'Show as Bell Notification (with count)', realtime: true, allow_mark_read: true, keep_history: true },
  recipient_rules: [
    { id: 1, group: 'Company Administrator', applies_to: 'All Notifications', recipients: 'All company admins', enabled: true },
    { id: 2, group: 'Billing Contact', applies_to: 'Subscription, Payment', recipients: 'Designated billing contact', enabled: true },
    { id: 3, group: 'Licence Administrator', applies_to: 'Licence Notifications', recipients: 'Designated licence admin', enabled: true },
    { id: 4, group: 'Usage Monitor', applies_to: 'Usage Notifications', recipients: 'Usage/plan monitor contact', enabled: true },
    { id: 5, group: 'Platform Admin (Internal)', applies_to: 'System Notifications', recipients: 'Super Admin & platform team', enabled: true },
  ],
  matrix,
  reminder_rules: [
    { id: 1, event: 'Subscription Expiry', type: 'Subscription', schedule: '30, 15, 7, 3, 1 Days Before', count: 5, enabled: true, template: 'Subscription Expiry Reminder' },
    { id: 2, event: 'Licence Expiry', type: 'Licence', schedule: '30, 15, 7, 1 Days Before', count: 4, enabled: true, template: 'Licence Expiry Reminder' },
    { id: 3, event: 'Payment Due / Pending', type: 'Payment', schedule: '15, 7, 3, 1 Days Before', count: 4, enabled: true, template: 'Payment Pending Reminder' },
    { id: 4, event: 'Usage Limit (80%)', type: 'Usage', schedule: 'When usage reaches 80%', count: 1, enabled: true, template: 'Usage Limit - 80% Alert' },
    { id: 5, event: 'Usage Limit (90%)', type: 'Usage', schedule: 'When usage reaches 90%', count: 1, enabled: true, template: 'Usage Limit - 90% Alert' },
    { id: 6, event: 'Usage Limit (100%)', type: 'Usage', schedule: 'Immediately (On Reaching)', count: 1, enabled: true, template: 'Usage Limit Reached (100%)' },
    { id: 7, event: 'Subscription Renewal', type: 'Subscription', schedule: '15, 7, 3 Days Before Expiry', count: 3, enabled: true, template: 'Subscription Renewal Confirmation' },
    { id: 8, event: 'Payment Received', type: 'Payment', schedule: 'Immediately (On Payment)', count: 1, enabled: true, template: 'Payment Received' },
    { id: 9, event: 'System Maintenance', type: 'System', schedule: '1 Day Before & On Day', count: 2, enabled: true, template: 'System Maintenance Notice' },
  ],
  schedules: [
    { id: 1, name: 'Weekly Usage Summary', type: 'Usage', frequency: 'Weekly', next_run: inDays(2, 9), enabled: true },
    { id: 2, name: 'Monthly Subscription Report', type: 'Subscription', frequency: 'Monthly', next_run: inDays(20, 9), enabled: true },
    { id: 3, name: 'Payment Summary Report', type: 'Payment', frequency: 'Monthly', next_run: inDays(20, 10), enabled: true },
    { id: 4, name: 'Product Update Notification', type: 'System', frequency: 'Monthly', next_run: inDays(24, 11), enabled: true },
  ],
  schedule: { timezone: '(UTC+05:30) India Standard Time', send_time: '09:00', send_days: 'Monday – Friday', skip_holidays: true, combine: true, pause_expired: false },
};

export default {
  store: {
    notifications: {
      module: 'notifications',
      rows: [
        { id: 1, kind: 'manual', title: 'System Update', text: 'A new system update (v2.4.0) is available for deployment.', type: 'System', status: 'Informational', company: 'All Companies', created_at: hoursAgo(30) },
        { id: 2, kind: 'manual', title: 'Product Update Announcement', text: 'New reports and export options are now available in the panel.', type: 'System', status: 'Informational', company: 'All Companies', created_at: hoursAgo(120) },
        { id: 3, kind: 'sent', title: 'Message to Prakriti Solar Pvt. Ltd.', text: 'Your storage usage is close to the plan limit. Please contact us to discuss an upgrade.', type: 'Usage', status: 'Sent', company: 'Prakriti Solar Pvt. Ltd.', created_at: hoursAgo(50) },
      ],
    },
    'notification-templates': { module: 'notifications', rows: templates.map((t, i) => ({ id: i + 1, ...t })) },
  },
  config: {
    'notification-settings': { module: 'notifications', value: DEFAULT_SETTINGS },
    'notification-state': { module: 'notifications', value: { read: {}, archived: {} } },
  },
};
