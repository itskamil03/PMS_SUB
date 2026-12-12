/**
 * Demo data for System Configuration, Domain & White-Label and User & Access Defaults (Settings).
 *   config system-config  general parameters; date/time format, timezone, currency and language are applied by src/lib/format.js
 *   config white-label    brand name, logo (small data URL), sender name/footer, login-page text, custom domain
 *                         (shared fields live in platform-domain / platform-branding, edited on Company & Platform)
 *   config user-defaults  defaults used by the Add Admin User dialog and invitations (guarded by the admin module)
 */
export default {
  store: {},
  config: {
    'system-config': { module: 'settings', value: {
      date_format: 'DD MMM YYYY', time_format: '12h', timezone: 'Asia/Kolkata', currency: 'INR', language: 'en-IN', fy_start_month: 4,
      default_page_size: 10, export_row_limit: 5000, updated_at: null,
    } },
    'white-label': { module: 'settings', value: {
      brand_name: 'Venturing Digitally', logo: '', custom_domain: '', custom_domain_enabled: false,
      email_sender_name: 'Venturing Digitally', email_footer: 'You are receiving this email because you are a customer of Venturing Digitally Pvt. Ltd.',
      login_title: 'Welcome back', login_text: 'Sign in to manage companies, subscriptions, licences and billing.', updated_at: null,
    } },
    'user-defaults': { module: 'admin', value: {
      default_role: 3, force_password_change: true, default_2fa: false, default_login_expiry_days: 0,
      invite_enabled: true, invite_expiry_hours: 72, invite_subject: 'You have been invited to the Venturing Digitally panel',
      invite_message: 'Hello {{name}},\n\nYou have been invited to join the Subscription Panel. Use the link below to set your password. The link expires in {{expiry_hours}} hours.\n\n{{invite_link}}',
      deactivate_after_days: 0, updated_at: null,
    } },
  },
};
