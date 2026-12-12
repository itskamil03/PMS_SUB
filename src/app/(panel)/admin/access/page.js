'use client';
import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box } from '@mui/material';
import { Building2, ChevronRight, Clock, Layers, Lock, MapPin, Settings, ShieldCheck, Ban, CheckCircle2, UserCog, Users, KeyRound, Globe, ListChecks } from 'lucide-react';
import { PageHeader, StatCard, ErrorState } from '@/components/ui';
import { TabPills } from '@/components/ui/kit';
import { useApi } from '@/hooks/useApi';
import { useConfig } from '@/hooks/useConfig';
import { useStore } from '@/hooks/useStore';
import { brand } from '@/theme/tokens';
import CompanyAccess from './CompanyAccess';
import IpRestrictions from './IpRestrictions';
import SessionPolicy from './SessionPolicy';
import TwoFactor from './TwoFactor';
import AccessPolicy from './AccessPolicy';
import { mergeTwoFactor } from './lib';

const TABS = [
  { key: 'company', label: 'Company Access', icon: Building2, title: 'Access Control', description: 'Manage system access, company access, IP restrictions and security policies for administrators.', headIcon: Lock },
  { key: 'ip', label: 'IP Restrictions', icon: MapPin, title: 'IP Restrictions', description: 'Control system access by allowing or blocking specific IP addresses or IP ranges.', headIcon: MapPin },
  { key: 'session', label: 'Login & Session Policy', icon: Clock, title: 'Login & Session Policy', description: 'Configure login security, password rules, session handling and account protection policies.', headIcon: Lock },
  { key: '2fa', label: 'Two-Factor Authentication (2FA)', icon: ShieldCheck, title: 'Two-Factor Authentication (2FA)', description: 'Add an extra layer of security to administrator accounts using OTP or authenticator apps.', headIcon: ShieldCheck },
  { key: 'policy', label: 'Access Policy', icon: Settings, title: 'Access Policy', description: 'Define and enforce overall access rules, security controls and data access policies for administrators.', headIcon: ShieldCheck },
];
const CONCURRENT = { single: 'Single', multiple: 'Multiple', limited: 'Limited' };

function Crumb({ tab }) {
  if (tab.key === 'company') return tab.title;
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      <Link href="/admin/access" style={{ color: brand[700], textDecoration: 'none', fontWeight: 400 }}>Access Control</Link>
      <ChevronRight size={14} />{tab.title}
    </Box>
  );
}

function AccessControl() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('tab')) || TABS[0];
  const setTab = (k) => router.replace(k === 'company' ? '/admin/access' : `/admin/access?tab=${k}`);

  const admins = useApi('/admin-users');
  const roles = useApi('/roles');
  const companies = useApi('/companies');
  const access = useStore('company-access');
  const ipRules = useStore('ip-rules');
  const tfUsers = useStore('two-factor-users');
  const policies = useStore('access-policies');
  const session = useConfig('session-policy');
  const tf = useConfig('two-factor');
  const ipFlag = useConfig('access-policy');

  const adminRows = useMemo(() => admins.data || [], [admins.data]);
  const tfRows = useMemo(() => mergeTwoFactor(adminRows, tfUsers.rows), [adminRows, tfUsers.rows]);
  const loadError = admins.error || roles.error || companies.error || access.error || ipRules.error || tfUsers.error || policies.error || session.error || tf.error || ipFlag.error;
  const ready = !admins.loading && !roles.loading && !companies.loading && session.value && tf.value && ipFlag.value;

  const s = useMemo(() => session.value || {}, [session.value]); const enforceIp = Boolean(ipFlag.value?.enforce_ip_rules);
  const kpis = useMemo(() => {
    const live = ipRules.rows.filter((r) => r.active);
    const applyAll = policies.rows.filter((p) => p.active);
    const rolesCovered = applyAll.some((p) => p.apply_to === 'all') ? (roles.data || []).length : new Set(applyAll.filter((p) => p.apply_to === 'roles').flatMap((p) => p.targets || [])).size;
    const compsAffected = applyAll.some((p) => p.apply_to !== 'companies') ? (companies.data || []).length : new Set(applyAll.flatMap((p) => p.targets || [])).size;
    const policiesOn = [s.enforce_password_policy, s.enable_attempt_policy, tf.value?.enabled, enforceIp].filter(Boolean).length;
    const count = (st) => tfRows.filter((r) => r.status === st).length;
    return {
      company: [
        ['Admin Users', adminRows.length, Users, 'blue'], ['Roles', (roles.data || []).length, Layers, 'green'],
        ['Company Access Assigned', access.rows.length, Building2, 'blue'], ['Security Policies Active', policiesOn, ShieldCheck, 'amber'],
      ],
      ip: [
        ['Allowed IPs / Ranges', live.filter((r) => r.type === 'allow').length, CheckCircle2, 'green'], ['Blocked IPs / Ranges', live.filter((r) => r.type === 'block').length, Ban, 'red'],
        ['Users with IP Restriction', new Set(live.filter((r) => r.apply_to === 'specific').flatMap((r) => r.user_ids || [])).size, Users, 'blue'], ['IP Restriction Policy', enforceIp ? 'Active' : 'Not enforced', ShieldCheck, 'purple'],
      ],
      session: [
        ['Login Policy Status', s.enforce_password_policy || s.enable_attempt_policy ? 'Active' : 'Off', ShieldCheck, 'green'], ['Session Timeout', `${s.inactivity_minutes ?? '-'} Minutes`, Clock, 'purple'],
        ['Max Login Attempts', `${s.max_attempts ?? '-'} Attempts`, Lock, 'red'], ['Concurrent Login Policy', CONCURRENT[s.concurrent] || '-', Users, 'blue'],
      ],
      '2fa': [
        ['2FA Policy Status', tf.value?.enabled ? 'Enabled' : 'Disabled', ShieldCheck, 'green'], ['Users with 2FA Enabled', count('Enabled'), Users, 'blue'],
        ['Users Pending Setup', count('Pending Setup'), UserCog, 'amber'], ['Users with 2FA Disabled', count('Disabled') + count('Not set up'), Lock, 'purple'],
      ],
      policy: [
        ['Active Policies', applyAll.length, ShieldCheck, 'green'], ['Total Policy Rules', applyAll.reduce((n, p) => n + (p.rules || []).length, 0), ListChecks, 'blue'],
        ['Roles Covered', rolesCovered, KeyRound, 'amber'], ['Companies Affected', compsAffected, Globe, 'purple'],
      ],
    };
  }, [ipRules.rows, policies.rows, access.rows, tfRows, adminRows, roles.data, companies.data, s, tf.value, enforceIp]);

  if (loadError) return <><PageHeader title="Access Control" description={TABS[0].description} /><ErrorState message={loadError} onRetry={() => window.location.reload()} /></>;

  return (
    <>
      <PageHeader title={tab.title} description={tab.description} icon={tab.headIcon} crumb={<Crumb tab={tab} />} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 2.5 }}>
        {kpis[tab.key].map(([label, value, icon, tone]) => <StatCard key={label} label={label} value={value} icon={icon} tone={tone} loading={!ready} />)}
      </Box>
      <TabPills tabs={TABS} value={tab.key} onChange={setTab} />
      {ready && tab.key === 'company' && <CompanyAccess store={access} admins={adminRows} companies={companies.data || []} />}
      {ready && tab.key === 'ip' && <IpRestrictions store={ipRules} flag={ipFlag} admins={adminRows} companies={companies.data || []} />}
      {ready && tab.key === 'session' && <SessionPolicy cfg={session} />}
      {ready && tab.key === '2fa' && <TwoFactor cfg={tf} store={tfUsers} rows={tfRows} roles={roles.data || []} />}
      {ready && tab.key === 'policy' && <AccessPolicy store={policies} admins={adminRows} roles={roles.data || []} companies={companies.data || []} />}
    </>
  );
}

export default function Page() {
  return <Suspense fallback={null}><AccessControl /></Suspense>;
}
