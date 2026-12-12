/**
 * Demo data for Settings: Integrations, Data & Maintenance, API & Developer Settings.
 *   config integrations          one entry per integration: enabled, config{}, secrets{field:{configured,last4}}, last test result.
 *                                Secrets are NEVER stored in full: only the last 4 characters + a configured flag.
 *                                Written through PUT /integrations/:name (not the generic config endpoint).
 *   config maintenance-settings  backup schedule + retention, data retention, maintenance window / mode
 *   config api-settings          rate limit and CORS origins
 *   store  backups               backup history (created by POST /settings/backup; starts empty)
 *   store  api-keys              prefix + last 4 only (created by POST /api-keys, full key shown once)
 *   store  webhooks              url, events, enabled, last delivery (created by POST /webhooks)
 */
const blank = () => ({ enabled: false, config: {}, secrets: {}, last_tested_at: null, last_test_status: null, last_test_message: '' });

export default {
  store: {
    backups: { module: 'settings', rows: [] },
    'api-keys': { module: 'settings', rows: [] },
    webhooks: { module: 'settings', rows: [] },
  },
  config: {
    integrations: {
      module: 'settings',
      value: {
        payment: { ...blank(), config: { provider: 'Razorpay', key_id: '' } },
        email: { ...blank(), enabled: true, config: { host: 'smtp.venturingdigitally.com', port: '587', username: 'no-reply@venturingdigitally.com', from_email: 'no-reply@venturingdigitally.com', encryption: 'TLS' }, secrets: { password: { configured: true, last4: 'demo' } } },
        sms: { ...blank(), config: { provider: 'MSG91', sender_id: '' } },
        storage: { ...blank(), enabled: true, config: { provider: 'Local disk', bucket: 'panel-files', region: '' } },
        einvoice: { ...blank(), config: { gstin: '20AABCV1234K1Z3', username: '' } },
      },
    },
    'maintenance-settings': {
      module: 'settings',
      value: {
        backup_enabled: true, backup_frequency: 'Daily', backup_time: '02:00', backup_retention_count: 7,
        log_retention_days: 90, notification_retention_days: 30,
        maintenance_mode: false, maintenance_message: 'The Subscription Panel is undergoing scheduled maintenance. Please check back shortly.',
        maintenance_day: 'Sunday', maintenance_time: '01:00', maintenance_duration_minutes: 60,
      },
    },
    'api-settings': {
      module: 'settings',
      value: { rate_limit_enabled: true, rate_limit_per_minute: 120, burst_limit: 30, cors_origins: ['https://subscription.venturingdigitally.com'], require_https: true },
    },
  },
};
