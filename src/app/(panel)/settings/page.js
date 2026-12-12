'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Box, Button, Typography } from '@mui/material';
import { Building2, CheckCircle2, ChevronRight, Clock, Code2, CloudUpload, Database, FileText, Globe, Info, KeyRound, Layers, Mail, Network, IndianRupee, Send, Settings, ShieldCheck, SlidersHorizontal, Trash2, Users, Zap } from 'lucide-react';
import { ErrorState, PageHeader, StatCard } from '@/components/ui';
import { IconBadge } from '@/components/ui/kit';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';

const nonEmpty = (o) => Boolean(o) && Object.values(o).some((v) => v !== '' && v != null);
const safe = async (path) => { try { return await api.get(path); } catch { return null; } };
const KEEP_KEYS = ['vd_panel_token', 'vd_panel_email']; // sign-in survives a cache clear

const CARDS = [
  { key: 'platform', icon: Building2, tone: 'blue', title: 'Company & Platform', description: 'Manage platform details, branding, domain, logo and system preferences.', href: '/settings/platform' },
  { key: 'plans', icon: Layers, tone: 'green', title: 'Subscription & Plans', description: 'Create and manage subscription plans, pricing, features and plan settings.', href: '/subscriptions/plans' },
  { key: 'licence', icon: KeyRound, tone: 'purple', title: 'Licence & Activation', description: 'Configure licence key format, validity, activation rules and renewal settings.', href: '/licences/settings' },
  { key: 'billing', icon: IndianRupee, tone: 'red', title: 'Billing & Payments', description: 'Configure payment gateways, invoice settings, tax (GST) and billing preferences.', href: '/billing/settings' },
  { key: 'email', icon: Mail, tone: 'blue', title: 'Email & Notifications', description: 'Manage email templates, system alerts and notification preferences.', href: '/notifications/settings' },
  { key: 'integrations', icon: Network, tone: 'amber', title: 'Integrations', description: 'Configure third-party integrations (Payment, Email, SMS, etc.) and API settings.', href: '/settings/integrations' },
  { key: 'defaults', icon: Users, tone: 'green', title: 'User & Access Defaults', description: 'Set default roles, user preferences, access rules and user invitation settings.', href: '/settings/defaults' },
  { key: 'security', icon: ShieldCheck, tone: 'purple', title: 'Security & Compliance', description: 'Configure security policies, password, 2FA, audit and data protection settings.', href: '/admin/access' },
  { key: 'maintenance', icon: Database, tone: 'blue', title: 'Data & Maintenance', description: 'Manage data backup, retention, cleanup and system maintenance schedules.', href: '/settings/maintenance' },
  { key: 'system', icon: SlidersHorizontal, tone: 'blue', title: 'System Configuration', description: 'Configure system parameters, date & time, timezone, default limits and general settings.', href: '/settings/system' },
  { key: 'domain', icon: Globe, tone: 'blue', title: 'Domain & White-Label', description: 'Manage application domain, custom URL and white-label branding (if applicable).', href: '/settings/domain' },
  { key: 'api', icon: Code2, tone: 'blue', title: 'API & Developer Settings', description: 'Manage API keys, webhooks, access tokens and developer configuration.', href: '/settings/api' },
];


export default function SettingsDashboard() {
  const { user, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const settings = await api.get('/settings'); // also proves the API is reachable
      const [plans, roles, session, policies, integrations, maint, apiCfg, domain, system, defaults] = await Promise.all([
        safe('/plans'), safe('/roles'), safe('/config/session-policy'), safe('/store/access-policies'), safe('/integrations'),
        safe('/config/maintenance-settings'), safe('/config/api-settings'), safe('/config/platform-domain'), safe('/config/system-config'), safe('/config/user-defaults'),
      ]);
      const live = (integrations || []).filter((i) => i.enabled && i.configured);
      const done = {
        platform: Boolean(settings.platform?.name && settings.platform?.email),
        plans: (plans || []).length > 0,
        licence: Boolean(settings.licence?.key_prefix),
        billing: Boolean(settings.billing?.invoice_prefix && (settings.billing?.payment_modes || []).length),
        email: Boolean(settings.email?.sender_email),
        integrations: live.length > 0,
        defaults: Boolean(defaults?.updated_at) && (roles || []).length > 0,
        security: nonEmpty(session),
        maintenance: Boolean(maint?.backup_enabled && Number(maint?.backup_retention_count) > 0),
        system: Boolean(system?.updated_at),
        domain: Boolean(domain?.platform_url),
        api: Boolean(apiCfg && Number(apiCfg.rate_limit_per_minute) > 0 && (apiCfg.cors_origins || []).length > 0),
      };
      const checks = [
        { label: 'API reachable', pass: true },
        { label: 'Email sender configured', pass: Boolean(settings.email?.sender_email) && (integrations || []).some((i) => i.name === 'email' && i.configured) },
        { label: 'Backup schedule enabled', pass: Boolean(maint?.backup_enabled) },
        { label: 'Licence key prefix set', pass: Boolean(settings.licence?.key_prefix) },
      ];
      setState({ done, live: live.length, policies: Array.isArray(policies) ? policies.filter((p) => p.active !== false).length : null, checks });
      setError('');
    } catch (e) { setError(getErrorMessage(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (key, fn) => { setBusy(key); try { await fn(); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(''); } };
  const testEmail = () => run('email', async () => { await api.post('/notifications/test-email', { to: user?.email }); toast.success(`Test email (simulated) sent to ${user?.email}`); });
  const backupNow = () => run('backup', async () => { const b = await api.post('/settings/backup'); toast.success(`Backup ${b.name} created (${(b.size_bytes / 1024).toFixed(1)} KB)`); });
  const clearCache = async () => {
    if (!(await confirm({ title: 'Clear cached data?', message: 'This removes data this browser has stored for the panel (filters, drafts, preferences). You stay signed in.', confirmLabel: 'Clear cache' }))) return;
    let n = 0;
    try {
      Object.keys(window.localStorage).filter((k) => !KEEP_KEYS.includes(k)).forEach((k) => { window.localStorage.removeItem(k); n += 1; });
      Object.keys(window.sessionStorage).forEach((k) => { window.sessionStorage.removeItem(k); n += 1; });
      toast.success(n ? `Cache cleared (${n} stored item${n === 1 ? '' : 's'} removed)` : 'Cache cleared. Nothing was stored in this browser.');
      load();
    } catch (e) { toast.error(getErrorMessage(e)); }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;
  const configured = state ? Object.values(state.done).filter(Boolean).length : 0;
  const passed = state ? state.checks.filter((c) => c.pass).length : 0;
  const health = state ? Math.round((passed / state.checks.length) * 100) : 0;
  const failing = state ? state.checks.filter((c) => !c.pass).map((c) => c.label).join(', ') : '';
  const quick = { display: 'inline-flex', alignItems: 'center', gap: 1, bgcolor: '#fff', color: neutral[900], whiteSpace: 'nowrap' };
  return (
    <>
      <PageHeader title="Settings" description="Manage system configuration, master data, integrations and platform preferences for the Subscription Panel." icon={Settings} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' }, mb: 3 }}>
        <StatCard label="Setting Modules" value={CARDS.length} icon={Settings} tone="blue" loading={!state} />
        <StatCard label="Configured" value={configured} icon={CheckCircle2} tone="green" loading={!state} />
        <StatCard label="Pending" value={CARDS.length - configured} icon={Clock} tone="amber" loading={!state} />
        <StatCard label="Integrations" value={state?.live} hint="enabled" icon={Network} tone="purple" loading={!state} />
        <StatCard label="System Policies" value={state?.policies ?? '—'} hint="active" icon={SlidersHorizontal} tone="blue" loading={!state} />
        <StatCard label="System Health" value={`${health}%`} hint={failing ? `Check: ${failing}` : `${passed} of ${state?.checks.length} checks passed`} hintTone={failing ? 'warning' : 'success'} icon={ShieldCheck} tone="green" loading={!state} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, mb: 3 }}>
        {CARDS.map((c) => {
          return (
            <Box key={c.key} component={Link} href={c.href} sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2.25, bgcolor: '#fff', border: `1px solid ${neutral[100]}`, borderRadius: '14px', boxShadow: '0 2px 8px rgba(15,40,100,0.05)', textDecoration: 'none', color: 'inherit', '&:hover': { boxShadow: '0 6px 16px rgba(15,40,100,0.12)' } }}>
              <IconBadge icon={c.icon} tone={c.tone} size={56} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{c.title}</Typography>
                <Typography variant="body2" sx={{ color: neutral[600] }}>{c.description}</Typography>
              </Box>
              <ChevronRight size={20} color={neutral[500]} />
            </Box>
          );
        })}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', p: 2, mb: 3, borderRadius: '14px', bgcolor: '#EEF4FE', border: '1px solid #D5E3FC' }}>
        <Box sx={{ width: 52, height: 52, borderRadius: '14px', bgcolor: '#1557D6', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}><Zap size={26} /></Box>
        <Box sx={{ mr: 2 }}><Typography sx={{ fontWeight: 600, fontSize: 15 }}>Quick Actions</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>Frequently used settings and system actions.</Typography></Box>
        {can('admin', 'view') && <Button variant="outlined" component={Link} href="/admin/logs" startIcon={<FileText size={16} />} sx={quick}>System Logs</Button>}
        <Button variant="outlined" startIcon={<Trash2 size={16} />} onClick={clearCache} sx={quick}>Clear Cache</Button>
        {can('settings', 'manage') && <Button variant="outlined" startIcon={<CloudUpload size={16} />} onClick={backupNow} disabled={busy === 'backup'} sx={quick}>{busy === 'backup' ? 'Backing up…' : 'Backup Now'}</Button>}
        <Button variant="outlined" component={Link} href="/settings/api" startIcon={<KeyRound size={16} />} sx={quick}>View API Keys</Button>
        {can('notifications', 'edit') && <Button variant="outlined" startIcon={<Send size={16} />} onClick={testEmail} disabled={busy === 'email'} sx={quick}>{busy === 'email' ? 'Sending…' : 'Test Email'}</Button>}
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, p: 2, borderRadius: '12px', bgcolor: '#EAF1FE', border: '1px solid #D5E3FC' }}>
        <Info size={22} color="#1557D6" style={{ flexShrink: 0, marginTop: 2 }} />
        <Box><Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>Settings Note</Typography><Typography variant="body2" sx={{ color: neutral[700] }}>These settings control the overall behaviour, security, billing and integrations of the Subscription Panel. Changes may affect all existing companies and users.</Typography></Box>
      </Box>
    </>
  );
}
