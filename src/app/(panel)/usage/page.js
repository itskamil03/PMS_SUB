'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, LinearProgress, MenuItem, TextField, Typography } from '@mui/material';
import { Building2, CalendarDays, Database, FileText, FolderKanban, Gauge, TrendingUp, Users } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip } from 'recharts';
import { PageHeader, Panel, StatCard, EmptyState } from '@/components/ui';
import { useStore } from '@/hooks/useStore';
import { neutral } from '@/theme/tokens';
import { CompanyUsageTable, OverallChip, RES_COLOR, TrendChart, UsageDetailDialog, historyMonths, monthLabel, planColor, rowsForMonth, totals, trendSeries, useUsageRows } from './_parts';

function Meter({ label, used, limit, p, unit = '', color, icon: Icon }) {
  const unlimited = !(limit > 0);
  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5, gap: 1 }}>
        <Typography sx={{ fontWeight: 500, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 0.75 }}><Icon size={16} color={color} />{label}</Typography>
        <Typography variant="body2" sx={{ color: neutral[600], whiteSpace: 'nowrap' }}>{used == null ? '—' : `${used.toLocaleString('en-IN')}${unit}`} / {unlimited ? 'Unlimited' : `${limit.toLocaleString('en-IN')}${unit}`} {!unlimited && used != null && <OverallChip value={p} />}</Typography>
      </Box>
      <LinearProgress variant="determinate" value={unlimited || used == null ? 0 : Math.min(100, p)} sx={{ height: 8, borderRadius: 4, bgcolor: neutral[50], '& .MuiLinearProgress-bar': { bgcolor: p >= 100 ? '#DC2626' : color } }} />
    </Box>
  );
}

export default function UsagePage() {
  const router = useRouter();
  const { rows: liveRows, loading, error, reload } = useUsageRows();
  const history = useStore('usage-history');
  const months = useMemo(() => historyMonths(history.rows), [history.rows]);
  const latest = months[months.length - 1] || '';
  const [month, setMonth] = useState('');
  const period = month || latest;
  const isLive = !latest || period === latest;
  const rows = useMemo(() => rowsForMonth(liveRows, history.rows, period, latest), [liveRows, history.rows, period, latest]);
  const [detail, setDetail] = useState(null);
  const t = useMemo(() => totals(rows), [rows]);
  const active = rows.filter((r) => r.plan_name);
  const trend = useMemo(() => trendSeries(history.rows, totals(liveRows)).filter((x) => !period || x.month <= period), [history.rows, liveRows, period]);
  const dist = useMemo(() => Object.entries(active.reduce((a, r) => ({ ...a, [r.plan_name]: (a[r.plan_name] || 0) + 1 }), {})).map(([name, value]) => ({ name, value })), [active]);
  const openCompany = (r) => router.push(`/companies/${r.company}`);
  return (
    <>
      <PageHeader title="Usage & Limits Dashboard" description="Monitor product usage, subscription limits and resource consumption across all companies." icon={Gauge}
        actions={<TextField select size="small" value={period} onChange={(e) => setMonth(e.target.value)} disabled={months.length < 2} sx={{ minWidth: 220, bgcolor: '#fff' }}
          slotProps={{ input: { startAdornment: <CalendarDays size={16} style={{ marginRight: 8 }} /> }, select: { displayEmpty: true, renderValue: (v) => `Current Period: ${v ? monthLabel(v) : '—'}` } }}>
          {months.length === 0 ? <MenuItem value="">No history yet</MenuItem> : [...months].reverse().map((m) => <MenuItem key={m} value={m}>{monthLabel(m)}{m === latest ? ' (current)' : ''}</MenuItem>)}
        </TextField>} />
      {!isLive && <Typography variant="body2" sx={{ mb: 1.5, color: neutral[600] }}>Showing recorded usage for {monthLabel(period)}. Limits are today's plan limits; documents are only recorded for the current month.</Typography>}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(6, 1fr)' }, mb: 3 }}>
        <StatCard label="Active Companies" value={active.length} icon={Building2} tone="blue" loading={loading} />
        <StatCard label="Total Users" value={t.users.toLocaleString('en-IN')} icon={Users} tone="blue" hint={`of ${t.max_users.toLocaleString('en-IN')} limit (${t.up}%)`} loading={loading} />
        <StatCard label="Storage Used" value={`${t.storage_gb} GB`} icon={Database} tone="amber" hint={`of ${t.storage_limit_gb} GB (${t.sp}%)`} loading={loading} />
        <StatCard label="Total Projects" value={t.projects.toLocaleString('en-IN')} icon={FolderKanban} tone="purple" hint={`of ${t.max_projects.toLocaleString('en-IN')} limit (${t.pp}%)`} loading={loading} />
        <StatCard label="Documents" value={t.documents_known ? t.documents.toLocaleString('en-IN') : '—'} icon={FileText} tone="blue" hint={!t.documents_known ? 'not recorded for this month' : t.dp === null ? 'Unlimited on these plans' : `of ${t.max_documents.toLocaleString('en-IN')} limit (${t.dp}%)`} loading={loading} />
        <StatCard label="Overall Usage" value={`${t.overall}%`} icon={TrendingUp} tone="green" loading={loading} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1.2fr 0.9fr' }, mb: 3 }}>
        <Panel title="Overall Resource Usage">
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            <Meter label="Users" icon={Users} color={RES_COLOR.users} used={t.users} limit={t.max_users} p={t.up} />
            <Meter label="Storage" icon={Database} color={RES_COLOR.storage} used={t.storage_gb} limit={t.storage_limit_gb} p={t.sp} unit=" GB" />
            <Meter label="Documents" icon={FileText} color={RES_COLOR.documents} used={t.documents_known ? t.docs_limited : null} limit={t.max_documents} p={t.dp ?? 0} />
            <Meter label="Projects" icon={FolderKanban} color={RES_COLOR.projects} used={t.projects} limit={t.max_projects} p={t.pp} />
          </Box>
        </Panel>
        <Panel title="Usage Trend (last 6 months)"><TrendChart data={trend} /></Panel>
        <Panel title="Plan-wise Company Distribution">
          {dist.length === 0 ? <EmptyState title="No companies on a plan yet" /> : (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
              <Box sx={{ width: 170, height: 170, position: 'relative' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart><Pie data={dist} dataKey="value" innerRadius={52} outerRadius={80} paddingAngle={2}>{dist.map((d) => <Cell key={d.name} fill={planColor(d.name)} />)}</Pie><RTooltip /></PieChart>
                </ResponsiveContainer>
                <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}><Box><Typography sx={{ fontSize: 19, fontWeight: 600, lineHeight: 1 }}>{active.length}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>Companies</Typography></Box></Box>
              </Box>
              <Box sx={{ display: 'grid', gap: 0.75 }}>
                {dist.map((d) => <Box key={d.name} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13 }}><Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: planColor(d.name) }} />{d.name}<Box component="span" sx={{ ml: 'auto', pl: 1.5, fontWeight: 500 }}>{d.value} ({Math.round((d.value / active.length) * 100)}%)</Box></Box>)}
              </Box>
            </Box>
          )}
        </Panel>
      </Box>
      <CompanyUsageTable rows={rows} loading={loading} error={error} onRetry={reload} onView={openCompany} onDetail={setDetail} />
      <UsageDetailDialog row={detail} history={history.rows} onClose={() => setDetail(null)} onOpenCompany={openCompany} />
    </>
  );
}
