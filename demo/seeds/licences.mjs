/**
 * Extra demo data for the "licences" screens, served by the generic /store and /config endpoints.
 *   store:  { <name>: { module: '<permission module>', rows: [ { id, ... } ] } }   -> GET/POST/PATCH/DELETE /api/store/<name>[/:id]
 *   config: { <name>: { module: '<permission module>', value: { ... } } }          -> GET/PUT /api/config/<name>
 *
 * "licence-settings" is read by the demo server (licCfg) and enforced where it can be: activation limit, re-activation,
 * key validity, offline grace period, expiry reminder window, default limits, plan changes, manual and automatic suspension.
 * The same defaults are kept in src/app/(panel)/licences/_lib.js (used by "Reset to Default").
 */
const sign = '\n\nRegards,\nVenturing Digitally Support';

export default {
  store: {
    'licence-email-templates': {
      module: 'licences',
      rows: [
        { id: 1, key: 'activation', name: 'Activation Email', subject: 'Your activation key for {{plan}}', body: `Dear {{contact}},\n\nThank you for choosing the Project Management Software. Your activation key is:\n\n{{key}}\n\nPlan: {{plan}}\nValid until: {{expiry}}\n\nEnter this key in the software to activate it.${sign}` },
        { id: 2, key: 'assignment', name: 'Subscription Assigned', subject: 'Your {{plan}} subscription is ready', body: `Dear {{contact}},\n\nThe {{plan}} subscription for {{company}} has been assigned. It is valid from {{start}} to {{expiry}}.${sign}` },
        { id: 3, key: 'renewal', name: 'Renewal Reminder', subject: 'Your subscription renews soon: {{company}}', body: `Dear {{contact}},\n\nYour {{plan}} subscription expires on {{expiry}}. Please renew it to avoid any interruption.${sign}` },
        { id: 4, key: 'expiry', name: 'Expiry Notice', subject: 'Your subscription has expired: {{company}}', body: `Dear {{contact}},\n\nYour {{plan}} subscription expired on {{expiry}} and access to the software is now inactive. Renew to restore access.${sign}` },
        { id: 5, key: 'suspension', name: 'Suspension Notice', subject: 'Your licence has been suspended: {{company}}', body: `Dear {{contact}},\n\nYour licence {{key}} has been suspended. Access to the software is blocked until it is reactivated. Please contact us to resolve this.${sign}` },
        { id: 6, key: 'reactivation', name: 'Reactivation Notice', subject: 'Your licence is active again: {{company}}', body: `Dear {{contact}},\n\nYour licence {{key}} has been reactivated and you can use the software again.${sign}` },
      ],
    },
  },
  config: {
    'licence-settings': {
      module: 'licences',
      value: {
        key_validity_days: 365, default_activation_limit: 1, allow_reactivation: true,
        activation_mode: 'online', validation_interval: 'Daily', offline_grace_days: 7, bind_company_id: true, bind_domain: false, bind_ip: false, prevent_key_sharing: true, auto_expire_after_end: true,
        renewal_reminder: true, expiry_reminder_days: 30, reminder_frequency_days: 3, allow_plan_change: true,
        allow_manual_suspension: true, auto_suspend_on: 'Never', payment_grace_days: 3, notify_on_suspension: true,
        default_max_users: 25, default_max_projects: 50, default_storage_gb: 20, enforce_plan_limits: true,
        email_activation_key: true, email_assignment: true, email_renewal_reminder: true, email_expiry: true, email_suspension: true,
        allow_company_view: true, show_expiry_warning: true, usage_alerts: false,
      },
    },
  },
};
