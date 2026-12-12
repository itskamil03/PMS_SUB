/**
 * Extra demo data for the "settings" screens, served by the generic /store and /config endpoints.
 *   store:  { <name>: { module: '<permission module>', rows: [ { id, ... } ] } }   -> GET/POST/PATCH/DELETE /api/store/<name>[/:id]
 *   config: { <name>: { module: '<permission module>', value: { ... } } }          -> GET/PUT /api/config/<name>
 */
export default {
  store: {},
  config: {
    'platform-branding': { module: 'settings', value: { primary: '#1557D6', secondary: '#0EA5FF', accent: '#7C3AED', background: '#F8FAFF', logo: '', favicon: '' } },
    'platform-preferences': { module: 'settings', value: { show_logo: true, announcements: true, system_notifications: true, powered_by: true, multi_company: true, self_registration: false } },
    'platform-domain': { module: 'settings', value: { platform_url: 'https://subscription.venturingdigitally.com', platform_version: '2.4.0', environment: 'Production', support_url: 'https://www.venturingdigitally.com/support', help_url: 'https://www.venturingdigitally.com/help', updated_at: null } },
    'platform-legal': { module: 'settings', value: { terms_url: 'https://www.venturingdigitally.com/terms', privacy_url: 'https://www.venturingdigitally.com/privacy', invoice_footer: 'This is a computer generated invoice and does not require a signature.' } },
  },
};
