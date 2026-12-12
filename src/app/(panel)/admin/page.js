'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Box, Button, MenuItem, Skeleton, Switch, TextField, Typography } from '@mui/material';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Building2, Clock, History, KeyRound, Lock, LogIn, ScrollText, Settings, ShieldCheck, Smartphone, UserCheck, UserPlus, UserX, Users, Zap } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Panel, StatCard } from '@/components/ui';
import { useApi } from '@/hooks/useApi';
import { useConfig } from '@/hooks/useConfig';
import { useStore } from '@/hooks/useStore';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { RoleTag, countFlags, normalizePerms } from './roles/_shared';

const COLORS = ['#1F6FEB', '#22B573', '#8B5CF6', '#F59E0B', '#EF4444', '#EC4899', '#64748B', '#0EA5E9'];

const ACTIONS = [
  { label: 'Add New User', href: '/admin/users?new=1', icon: UserPlus, primary: true, need: 'add' },
  { label: 'Create New Role', href: '/admin/roles/new', icon: ShieldCheck, need: 'add' },
  { label: 'Manage Permissions', href: '/admin/roles', icon: KeyRound },
  { label: 'Access Control', href: '/admin/access', icon: Settings },
  { label: 'View Activity Logs', href: '/admin/logs', icon: ScrollText },
];

function SecurityRow({ icon: Icon, label, children }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.4 }}>
      <Icon size={22} color="#1557D6" />
      <Typography sx={{ flex: 1, fontWeight: 500, fontSize: 13.5 }}>{label}</Typography>
      {children}
    </Box>
  );
}
const iconFor = (action) => {
  const a = String(action || '').toLowerCase();
  if (/log ?in|sign/.test(a)) return [LogIn, '#6D3FD6', '#EAE0FB'];
  if (/permission|key|licen/.test(a)) return [KeyRound, '#1557D6', '#DCEAFD'];
  if (/role/.test(a)) return [ShieldCheck, '#15803D', '#DDF3E5'];
  if (/compan/.test(a)) return [Building2, '#C2610C', '#FDE9CF'];
  if (/user|admin/.test(a)) return [UserPlus, '#1557D6', '#DCEAFD'];
  return [History, '#4F5668', '#EDF0F5'];
};
const SESSION_OPTIONS = [15, 30, 45, 60, 120]; const ATTEMPT_OPTIONS = [3, 5, 10];
const selSx = { minWidth: 130, bgcolor: '#fff' };
const Pill = ({ on, children }) => <Box component="span" sx={{ px: 1.5, py: 0.4, borderRadius: '8px', fontSize: 12.5, fontWeight: 500, color: on ? '#15803D' : neutral[600], bgcolor: on ? '#DDF3E5' : '#EDF0F5' }}>{children}</Box>;

export default function AdminDashboardPage() {
  const { can } = useAuth(); const toast = useToast(); const [saving, setSaving] = useState(false);
  const users = useApi('/admin-users'); const roles = useApi('/roles'); const logs = useApi('/activity-logs');
  const access = useStore('company-access');
  const session = useConfig('session-policy'); const twofa = useConfig('two-factor');

  if (users.error || roles.error) return <ErrorState message={users.error || roles.error} onRetry={() => { users.reload(); roles.reload(); }} />;
  const loading = users.loading || roles.loading;
  const list = users.data || []; const roleList = roles.data || [];
  const active = list.filter((u) => u.active).length;
  const permissions = roleList.reduce((n, r) => n + countFlags(normalizePerms(r.permissions)), 0);
  const byRole = roleList.map((r, i) => ({ name: r.name, value: list.filter((u) => u.role === r.id).length, color: COLORS[i % COLORS.length] }));
  const donut = byRole.filter((r) => r.value > 0);
  const recent = (logs.data || []).filter((l) => l.module === 'Admin & Access').slice(0, 5);
  const showIp = recent.some((l) => l.ip);
  const kpis = [
    ['Total Admin Users', list.length, Users, 'blue'], ['Active Users', active, UserCheck, 'green'], ['Inactive Users', list.length - active, UserX, 'red'],
    ['Roles', roleList.length, ShieldCheck, 'purple'], ['Permissions', permissions, KeyRound, 'amber'],
    ...(access.error ? [] : [['Company Access', access.rows.length, Building2, 'blue']]),
  ];
  const sp = session.value; const tf = twofa.value;
  const configured = (cfg) => !cfg.error && cfg.value;
  const canEdit = can('admin', 'edit');
  const patchPolicy = async (name, cfg, patch) => {
    setSaving(true);
    try { await api.put(`/config/${name}`, { ...cfg.value, ...patch }); await cfg.reload(); toast.success('Saved'); } catch (e) { toast.error(getErrorMessage(e)); } finally { setSaving(false); }
  };

  return (
    <>
      <PageHeader title="Admin & Access Dashboard" description="Manage platform administrators, roles, permissions and access control." icon={Users} crumb="Dashboard" />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: `repeat(${kpis.length > 5 ? 3 : kpis.length}, 1fr)`, xl: `repeat(${kpis.length}, 1fr)` }, mb: 2.5 }}>
        {kpis.map(([label, value, icon, tone]) => <StatCard key={label} label={label} value={value} icon={icon} tone={tone} loading={loading} />)}
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1.1fr 1.1fr 0.9fr' }, mb: 2 }}>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Users size={20} color="#1557D6" />User Access Overview</Box>}>
          {loading ? <Skeleton height={190} /> : !donut.length ? <EmptyState title="No users yet" /> : (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Box sx={{ position: 'relative', width: 190, height: 190 }}>
                <PieChart width={190} height={190}>
                  <Pie data={donut} dataKey="value" nameKey="name" innerRadius={58} outerRadius={90} paddingAngle={1} stroke="none">{donut.map((d) => <Cell key={d.name} fill={d.color} />)}</Pie>
                  <Tooltip />
                </PieChart>
                <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', pointerEvents: 'none' }}><Box><Typography sx={{ fontSize: 19, fontWeight: 600, lineHeight: 1 }}>{list.length}</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>Total Users</Typography></Box></Box>
              </Box>
              <Box sx={{ flex: '1 1 150px' }}>
                {donut.map((d) => (
                  <Box key={d.name} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5, fontSize: 13 }}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: d.color }} /><Box sx={{ flex: 1 }}>{d.name}</Box>
                    <Box sx={{ color: neutral[700] }}>{d.value} ({Math.round((d.value / list.length) * 100)}%)</Box>
                  </Box>
                ))}
              </Box>
            </Box>
          )}
        </Panel>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Users size={20} color="#1557D6" />Role-wise Users</Box>}>
          {loading ? <Skeleton height={190} /> : !byRole.length ? <EmptyState title="No roles yet" /> : (
            <Box sx={{ height: 250 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byRole} margin={{ top: 18, right: 8, left: -20, bottom: 8 }}>
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11.5 }} interval={0} angle={-30} textAnchor="end" height={64} tickMargin={6} tickFormatter={(n) => (String(n).length > 12 ? `${String(n).slice(0, 11)}…` : n)} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                  <Tooltip cursor={{ fill: 'rgba(21,87,214,0.06)' }} />
                  <Bar dataKey="value" name="Users" radius={[4, 4, 0, 0]} maxBarSize={42} label={{ position: 'top', fontSize: 12.5, fontWeight: 500 }}>{byRole.map((d) => <Cell key={d.name} fill={d.color} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Panel>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Zap size={20} color="#1557D6" />Quick Actions</Box>}>
          <Box sx={{ display: 'grid', gap: 1 }}>
            {ACTIONS.filter((a) => !a.need || can('admin', a.need)).map((a) => { const Icon = a.icon; return (
              <Button key={a.label} component={Link} href={a.href} variant={a.primary ? 'contained' : 'outlined'} startIcon={<Icon size={18} />} sx={a.primary ? { py: 1.1 } : { py: 1.1, bgcolor: '#fff', color: neutral[900], borderColor: neutral[200] }}>{a.label}</Button>
            ); })}
          </Box>
        </Panel>
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1.9fr 1fr' } }}>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Clock size={20} color="#1557D6" />Recent Admin Activities</Box>}
          actions={<Button component={Link} href="/admin/logs" size="small" endIcon={<ArrowRight size={15} />}>View All Logs</Button>}>
          {logs.error ? <ErrorState message={logs.error} onRetry={logs.reload} /> : logs.loading ? <Skeleton height={180} /> : !recent.length ? <EmptyState icon={History} title="No admin activity yet" /> : (
            <Box sx={{ overflowX: 'auto' }}>
              <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 560 }}>
                <Box component="thead" sx={{ bgcolor: '#F1F5FB', '& th': { py: 1, px: 1, textAlign: 'left', fontSize: 12.5, color: neutral[800] } }}>
                  <tr><th>#</th><th>Activity</th><th>User</th><th>Role</th><th>Date & Time</th>{showIp && <th>IP Address</th>}</tr>
                </Box>
                <tbody>
                  {recent.map((l, i) => (
                    <Box component="tr" key={l.id} sx={{ borderTop: `1px solid ${neutral[100]}`, '& td': { py: 1, px: 1 } }}>
                      <td>{i + 1}</td>
                      <td>{(() => { const [Ic, fg, bg] = iconFor(l.action); return (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                          <Box sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: bg, color: fg, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Ic size={16} /></Box>
                          <Box><Typography sx={{ fontSize: 12.5, fontWeight: 500 }}>{l.action}</Typography>{l.details && <Typography variant="body2" sx={{ color: neutral[500] }}>{l.details}</Typography>}</Box>
                        </Box>); })()}</td>
                      <td>{l.user}</td>
                      <td><RoleTag name={l.role} /></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(l.at)}</td>
                      {showIp && <td>{l.ip || '—'}</td>}
                    </Box>
                  ))}
                </tbody>
              </Box>
            </Box>
          )}
        </Panel>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><ShieldCheck size={20} color="#1557D6" />System Access & Security</Box>}
          actions={can('admin', 'edit') && <Button component={Link} href="/admin/access" size="small">Manage</Button>}>
          <Box sx={{ '& > div + div': { borderTop: `1px solid ${neutral[100]}` } }}>
            <SecurityRow icon={Smartphone} label="Two-Factor Authentication (2FA)">{configured(twofa)
              ? (canEdit ? <Switch checked={Boolean(tf.enabled)} disabled={saving} onChange={(e) => patchPolicy('two-factor', twofa, { enabled: e.target.checked })} slotProps={{ input: { 'aria-label': 'Two-factor authentication' } }} /> : <Pill on={tf.enabled}>{tf.enabled ? 'Enabled' : 'Disabled'}</Pill>)
              : <Pill>{twofa.loading ? '…' : 'Not configured'}</Pill>}</SecurityRow>
            <SecurityRow icon={Clock} label="Session Timeout">{configured(session)
              ? (canEdit ? <TextField select size="small" sx={selSx} value={sp.inactivity_minutes || ''} disabled={saving} onChange={(e) => patchPolicy('session-policy', session, { inactivity_minutes: Number(e.target.value) })} slotProps={{ htmlInput: { 'aria-label': 'Session timeout' } }}>{[...new Set([sp.inactivity_minutes, ...SESSION_OPTIONS].filter(Boolean))].sort((a, b) => a - b).map((m) => <MenuItem key={m} value={m}>{m} Minutes</MenuItem>)}</TextField> : <Pill on>{sp.inactivity_minutes ? `${sp.inactivity_minutes} Minutes` : 'Not set'}</Pill>)
              : <Pill>{session.loading ? '…' : 'Not configured'}</Pill>}</SecurityRow>
            <SecurityRow icon={Lock} label="Password Policy">{configured(session) ? <Pill on={sp.enforce_password_policy}>{sp.enforce_password_policy ? 'Enabled' : 'Disabled'}</Pill> : <Pill>{session.loading ? '…' : 'Not configured'}</Pill>}</SecurityRow>
            <SecurityRow icon={ShieldCheck} label="Login Attempt Limit">{configured(session)
              ? (canEdit ? <TextField select size="small" sx={selSx} value={sp.max_attempts || ''} disabled={saving} onChange={(e) => patchPolicy('session-policy', session, { max_attempts: Number(e.target.value), enable_attempt_policy: true })} slotProps={{ htmlInput: { 'aria-label': 'Login attempt limit' } }}>{[...new Set([sp.max_attempts, ...ATTEMPT_OPTIONS].filter(Boolean))].sort((a, b) => a - b).map((m) => <MenuItem key={m} value={m}>{m} Attempts</MenuItem>)}</TextField> : <Pill on={sp.enable_attempt_policy}>{sp.enable_attempt_policy ? `${sp.max_attempts} Attempts` : 'Off'}</Pill>)
              : <Pill>{session.loading ? '…' : 'Not configured'}</Pill>}</SecurityRow>
          </Box>
        </Panel>
      </Box>
    </>
  );
}
