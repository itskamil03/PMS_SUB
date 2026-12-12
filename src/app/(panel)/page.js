'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Box, Button, IconButton, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { Building2, CheckCircle2, Clock, Ban, Banknote, KeyRound, Layers, Plus, ReceiptText, RefreshCw, Eye, Pencil, CalendarDays, Zap, BarChart3, PieChart as PieIcon } from 'lucide-react';
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, XAxis, YAxis, Tooltip as RTooltip, CartesianGrid } from 'recharts';
import { PageHeader, Panel, StatCard, StatusChip, EmptyState } from '@/components/ui';
import { CopyKey, PlanChip } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate, inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';

const PLAN_COLOR = { Basic: '#1F6FEB', Professional: '#22C55E', Enterprise: '#A78BFA' };
const FALLBACK = ['#1F6FEB', '#22C55E', '#A78BFA', '#F59E0B'];
const monthRange = () => {
  const d = new Date(); const f = (x) => x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  return `This Month (${f(new Date(d.getFullYear(), d.getMonth(), 1))} – ${f(new Date(d.getFullYear(), d.getMonth() + 1, 0))})`;
};
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()).padStart(2, '0')}`;

export default function DashboardPage() {
  const router = useRouter();
  const { can } = useAuth();
  const companies = useApi('/companies');
  const subs = useApi('/subscriptions');
  const payments = useApi('/payments');
  const plans = useApi('/plans');
  const [months, setMonths] = useState(6);
  const loading = [companies, subs, payments].some((r) => r.loading);

  const stats = useMemo(() => {
    const s = subs.data || [];
    return {
      total: (companies.data || []).length,
      active: s.filter((x) => x.status === 'Active').length,
      expiring: s.filter((x) => x.status === 'Expiring').length,
      lost: s.filter((x) => x.status === 'Expired' || x.status === 'Suspended').length,
      expired: s.filter((x) => x.status === 'Expired').length,
      received: (payments.data || []).filter((p) => p.status === 'Received').reduce((a, p) => a + p.amount, 0),
    };
  }, [companies.data, subs.data, payments.data]);

  const byPlan = useMemo(() => {
    const rows = (plans.data || []).map((p) => ({ name: p.name, value: (subs.data || []).filter((s) => s.plan === p.id).length })).filter((x) => x.value);
    const total = rows.reduce((a, r) => a + r.value, 0);
    return rows.map((r, i) => ({ ...r, pct: total ? Math.round((r.value / total) * 100) : 0, color: PLAN_COLOR[r.name] || FALLBACK[i % 4] }));
  }, [plans.data, subs.data]);

  // subscriptions that were running at the end of each of the last six months
  const trend = useMemo(() => {
    const out = [];
    for (let i = months - 1; i >= 0; i -= 1) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
      const end = ym(d);
      out.push({ month: d.toLocaleDateString('en-IN', months > 6 ? { month: 'short', year: '2-digit' } : { month: 'short' }), active: (subs.data || []).filter((s) => s.start_date <= end && s.end_date >= end).length });
    }
    return out;
  }, [subs.data, months]);

  const renewals = useMemo(() => (subs.data || []).filter((s) => ['Expiring'].includes(s.status)).sort((a, b) => a.days_left - b.days_left).slice(0, 5), [subs.data]);
  const recent = useMemo(() => [...(companies.data || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5), [companies.data]);
  const qa = (Icon, label, to, primary, ok) => ok && (
    <Button key={label} variant={primary ? 'contained' : 'outlined'} startIcon={<Icon size={17} />} onClick={() => router.push(to)} sx={{ justifyContent: 'flex-start', minHeight: 42, ...(primary ? {} : { color: neutral[900], borderColor: neutral[200] }) }}>{label}</Button>
  );

  return (
    <Box>
      <PageHeader title="Dashboard" description="Overview of companies, subscriptions, licences and revenue" crumb="Dashboard"
        actions={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.75, height: 42, borderRadius: '10px', border: `1px solid ${neutral[200]}`, bgcolor: '#fff', fontSize: 13 }}><CalendarDays size={17} color={neutral[600]} />{monthRange()}</Box>} />

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, mb: 2.5 }}>
        <StatCard label="Total Companies" value={stats.total} icon={Building2} tone="blue" loading={loading} onClick={() => router.push('/companies')} />
        <StatCard label="Active Subscriptions" value={stats.active} icon={CheckCircle2} tone="green" loading={loading} />
        <StatCard label="Expiring Soon" value={stats.expiring} icon={Clock} tone="amber" hint="within 30 days" loading={loading} onClick={() => router.push('/subscriptions/renewals')} />
        <StatCard label="Expired / Suspended" value={stats.lost} icon={Ban} tone="red" loading={loading} onClick={() => router.push('/licences?status=Suspended')} />
        <StatCard label="Subscription Revenue" value={inr(stats.received)} icon={Banknote} tone="purple" loading={loading} onClick={() => router.push('/billing')} />
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1.6fr 1.1fr 0.9fr' }, mb: 2.5 }}>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><BarChart3 size={20} color="#1557D6" />Subscription Trend</Box>} description="Subscriptions running at the end of each month"
          actions={<TextField select size="small" value={months} onChange={(e) => setMonths(Number(e.target.value))} sx={{ minWidth: 140 }} aria-label="Trend period">{[[3, 'Last 3 Months'], [6, 'Last 6 Months'], [12, 'Last 12 Months']].map(([m, l]) => <MenuItem key={m} value={m}>{l}</MenuItem>)}</TextField>}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ height: 230, flex: 1, minWidth: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ left: 0, right: 12, top: 8 }}>
                <defs><linearGradient id="trend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1F6FEB" stopOpacity={0.35} /><stop offset="100%" stopColor="#1F6FEB" stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke={neutral[100]} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} width={32} allowDecimals={false} />
                <RTooltip />
                <Area type="monotone" dataKey="active" name="Active" stroke="#1F6FEB" strokeWidth={2.5} fill="url(#trend)" dot={{ r: 4, fill: '#fff', stroke: '#1F6FEB', strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </Box>
          <Box sx={{ display: 'grid', gap: 1.75, flex: '0 0 auto', pr: 1 }}>
            {[['Active', stats.active, '#1F6FEB'], ['Expiring', stats.expiring, '#F59E0B'], ['Expired', stats.expired, '#EF4444']].map(([l, n, c]) => <Box key={l}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12.5 }}><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: c }} />{l}</Box><Typography sx={{ fontSize: 18, fontWeight: 600, pl: 2 }}>{n}</Typography></Box>)}
          </Box>
          </Box>
        </Panel>

        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><PieIcon size={20} color="#1557D6" />Companies by Plan</Box>}>
          {byPlan.length === 0 ? <EmptyState title="No subscriptions yet" /> : (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 230 }}>
              <Box sx={{ position: 'relative', flex: '0 0 55%', height: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart><Pie data={byPlan} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={1} stroke="none">{byPlan.map((e) => <Cell key={e.name} fill={e.color} />)}</Pie><RTooltip /></PieChart>
                </ResponsiveContainer>
                <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>
                  <Box><Typography sx={{ fontSize: 20, fontWeight: 600, lineHeight: 1.1 }}>{byPlan.reduce((a, r) => a + r.value, 0)}</Typography><Typography variant="body2" sx={{ color: neutral[600] }}>Companies</Typography></Box>
                </Box>
              </Box>
              <Box sx={{ display: 'grid', gap: 1.25 }}>
                {byPlan.map((e) => <Box key={e.name} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 12.5 }}><Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: e.color }} />{e.name} – {e.value} ({e.pct}%)</Box>)}
              </Box>
            </Box>
          )}
        </Panel>

        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Zap size={20} color="#1557D6" />Quick Actions</Box>}>
          <Box sx={{ display: 'grid', gap: 1.25 }}>
            {qa(Plus, 'Add New Company', '/companies/new', true, can('companies', 'add'))}
            {qa(KeyRound, 'Generate Activation Key', '/subscriptions/assign', false, can('subscriptions', 'add'))}
            {qa(Layers, 'Assign Subscription', '/subscriptions/assign', false, can('subscriptions', 'add'))}
            {qa(RefreshCw, 'Renew Subscription', '/subscriptions/renewals', false, can('subscriptions', 'edit'))}
            {qa(ReceiptText, 'Create Invoice', '/billing/invoices', false, can('billing', 'add'))}
          </Box>
        </Panel>
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1.7fr 1fr' } }}>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Building2 size={20} color="#1557D6" />Recently Added Companies</Box>} actions={<Button component={Link} href="/companies" size="small">View All →</Button>} padding={2}>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 820 }}>
              <TableHead><TableRow><TableCell>#</TableCell><TableCell>Company Name</TableCell><TableCell>Plan</TableCell><TableCell>Activation Key</TableCell><TableCell>Validity</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
              <TableBody>
                {recent.map((c, i) => (
                  <TableRow key={c.id} hover>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{c.name}</TableCell>
                    <TableCell><PlanChip name={c.plan_name} /></TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}><CopyKey value={c.licence_key} /></TableCell>
                    <TableCell sx={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{c.valid_from ? `${fmtDate(c.valid_from)} – ${fmtDate(c.valid_to)}` : '—'}</TableCell>
                    <TableCell><StatusChip status={c.subscription_status} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="View"><IconButton size="small" onClick={() => router.push(`/companies/${c.id}`)}><Eye size={16} /></IconButton></Tooltip>
                      {can('companies', 'edit') && <Tooltip title="Edit"><IconButton size="small" onClick={() => router.push(`/companies/${c.id}/edit`)}><Pencil size={16} /></IconButton></Tooltip>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Panel>

        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><CalendarDays size={20} color="#1557D6" />Upcoming Renewals <Box component="span" sx={{ fontWeight: 400, color: neutral[600], fontSize: 12.5 }}>(Next 30 Days)</Box></Box>} actions={<Button component={Link} href="/subscriptions/renewals" size="small">View All →</Button>}>
          {renewals.length === 0 ? <EmptyState icon={Layers} title="No renewals due" description="Subscriptions ending within 30 days show here." /> : renewals.map((s) => (
            <Box key={s.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.25, borderBottom: `1px solid ${neutral[100]}`, '&:last-child': { borderBottom: 0 } }}>
              <Box sx={{ width: 38, height: 38, borderRadius: '10px', bgcolor: '#EAF1FE', color: '#1557D6', display: 'grid', placeItems: 'center', flexShrink: 0 }}><Building2 size={19} /></Box>
              <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 500, fontSize: 13 }} noWrap>{s.company_name}</Typography><PlanChip name={s.plan_name} /></Box>
              <Typography variant="body2" sx={{ color: neutral[700] }}>{fmtDate(s.end_date)}</Typography>
              <Box sx={{ px: 1.25, py: 0.4, borderRadius: 999, bgcolor: '#FDE9CF', color: '#C2610C', fontSize: 12.5, fontWeight: 500, whiteSpace: 'nowrap' }}>{s.days_left} Days</Box>
            </Box>
          ))}
        </Panel>
      </Box>
    </Box>
  );
}
