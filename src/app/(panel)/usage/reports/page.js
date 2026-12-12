'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, LinearProgress, MenuItem, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { BarChart3, Boxes, Building2, CalendarClock, Database, Download, Eye, FileText, FolderKanban, Layers, Search, Trash2, TrendingUp, Users } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip } from 'recharts';
import Pager from '@/components/Pager';
import { useApi } from '@/hooks/useApi';
import { EmptyState, ErrorState, PageHeader, Panel, StatCard } from '@/components/ui';
import { TabPills } from '@/components/ui/kit';
import { PlanChip, UsageBar } from '@/components/common';
import { useStore } from '@/hooks/useStore';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { getErrorMessage } from '@/api/errors';
import { fmtDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { MetricCell, OverallChip, RES_COLOR, TrendChart, UsageDetailDialog, downloadCsv, monthLabel, planColor, totals, usageCsv, useUsageRows } from '../_parts';

const MODULE_COLORS = ['#1F6FEB', '#16A34A', '#8B5CF6', '#F59E0B', '#0EA5E9', '#EC4899', '#64748B', '#14B8A6', '#EF4444', '#A3A3A3'];

const RANGES = [{ v: 3, label: 'Last 3 Months' }, { v: 6, label: 'Last 6 Months' }];
const growth = (first, last) => (first > 0 ? `${last >= first ? '+' : ''}${Math.round(((last - first) / first) * 100)}%` : null);

function ScheduleDialog({ open, onClose, filters, schedules, canAdd, canDelete }) {
  const toast = useToast();
  const [freq, setFreq] = useState('Monthly'); const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast.error('Enter a valid email address to send the report to.'); return; }
    setBusy(true);
    try { await schedules.create({ frequency: freq, email, format: 'CSV', range_months: filters.range, company: filters.company || null, plan: filters.plan || null }); setEmail(''); toast.success('Report scheduled'); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };
  const del = async (id) => { try { await schedules.remove(id); toast.success('Schedule removed'); } catch (e) { toast.error(getErrorMessage(e)); } };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Schedule Report</DialogTitle>
      <DialogContent>
        {canAdd && (
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '150px 1fr auto' }, alignItems: 'center', my: 1 }}>
            <TextField select size="small" label="Frequency" value={freq} onChange={(e) => setFreq(e.target.value)}>{['Weekly', 'Monthly'].map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}</TextField>
            <TextField size="small" label="Send to (email)" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button variant="contained" onClick={add} disabled={busy}>Schedule</Button>
          </Box>
        )}
        <Typography variant="body2" sx={{ color: neutral[500], mb: 1.5 }}>The schedule uses the filters currently selected: {RANGES.find((r) => r.v === filters.range)?.label.toLowerCase()}{filters.company ? ', one company' : ', all companies'}{filters.plan ? `, ${filters.plan} plan` : ', all plans'}. Reports are sent as CSV.</Typography>
        <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Scheduled reports</Typography>
        {schedules.rows.length === 0 ? <Typography variant="body2" sx={{ color: neutral[500] }}>No reports scheduled yet.</Typography> : schedules.rows.map((s) => (
          <Box key={s.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1, borderBottom: `1px solid ${neutral[100]}` }}>
            <CalendarClock size={18} color={neutral[500]} />
            <Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{s.frequency} usage report to {s.email}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{s.range_months} months · {s.plan || 'All plans'} · {s.company ? 'One company' : 'All companies'} · created {fmtDate(s.created_at)}</Typography></Box>
            {canDelete && <IconButton size="small" aria-label="Remove schedule" onClick={() => del(s.id)}><Trash2 size={16} /></IconButton>}
          </Box>
        ))}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

function ReportBody() {
  const router = useRouter();
  const { can } = useAuth();
  const { rows, loading, error, reload } = useUsageRows();
  const history = useStore('usage-history');
  const schedules = useStore('report-schedules');
  const planList = useApi('/plans');
  const [draft, setDraft] = useState({ range: 6, company: '', plan: '', module: '' });
  const [applied, setApplied] = useState(draft);
  const [tab, setTab] = useState('summary');
  const [q, setQ] = useState(''); const [page, setPage] = useState(0); const [size, setSize] = useState(5);
  const [detail, setDetail] = useState(null); const [sched, setSched] = useState(false);
  const toast = useToast();

  const modulesOf = useMemo(() => Object.fromEntries((planList.data || []).map((p) => [p.name, p.modules || []])), [planList.data]);
  const allModules = useMemo(() => [...new Set((planList.data || []).flatMap((p) => p.modules || []))], [planList.data]);
  const filtered = useMemo(() => rows.filter((r) => (!applied.company || String(r.company) === String(applied.company)) && (!applied.plan || r.plan_name === applied.plan) && (!applied.module || (modulesOf[r.plan_name] || []).includes(applied.module))), [rows, applied, modulesOf]);
  // share of the selected companies whose plan includes each module (from the real plans, not from tracked usage)
  const moduleRows = useMemo(() => {
    const withPlan = filtered.filter((r) => r.plan_name);
    return allModules.map((m) => ({ name: m, value: withPlan.filter((r) => (modulesOf[r.plan_name] || []).includes(m)).length })).filter((m) => m.value > 0).sort((a, b) => b.value - a.value).map((m) => ({ ...m, pct: Math.round((m.value / withPlan.length) * 1000) / 10 }));
  }, [filtered, allModules, modulesOf]);
  const t = useMemo(() => totals(filtered), [filtered]);
  const trend = useMemo(() => {
    const ids = new Set(filtered.map((r) => r.company));
    const by = {};
    for (const h of history.rows) if (h.company != null && ids.has(h.company)) { const m = (by[h.month] ||= { month: h.month, label: monthLabel(h.month), users: 0, projects: 0, storage_gb: 0 }); m.users += h.users; m.projects += h.projects; m.storage_gb += h.storage_gb; }
    const out = Object.values(by).sort((a, b) => a.month.localeCompare(b.month));
    if (out.length) out[out.length - 1] = { ...out[out.length - 1], users: t.users, projects: t.projects, storage_gb: t.storage_gb };
    return out.slice(-applied.range);
  }, [history.rows, filtered, t, applied.range]);
  const plans = useMemo(() => [...new Set(rows.map((r) => r.plan_name).filter(Boolean))].sort(), [rows]);
  const planRows = useMemo(() => plans.map((p) => ({ plan: p, ...totals(filtered.filter((r) => r.plan_name === p)), companies: filtered.filter((r) => r.plan_name === p).length })).filter((p) => p.companies), [plans, filtered]);
  const first = trend[0]; const last = trend[trend.length - 1];
  const g = (k) => (trend.length > 1 ? growth(first[k], last[k]) : null);
  const shown = filtered.filter((r) => !q.trim() || `${r.company_name} ${r.company_code}`.toLowerCase().includes(q.trim().toLowerCase()));
  const visible = shown.slice(page * size, page * size + size);
  const openCompany = (r) => router.push(`/companies/${r.company}`);
  const generate = () => { setApplied(draft); setPage(0); reload(); history.reload(); toast.success('Report generated from the latest usage'); };
  const exportAll = () => usageCsv('usage-report.csv', filtered);
  const exportTrend = () => downloadCsv('usage-trend.csv', ['Month', 'Users', 'Storage (GB)', 'Projects'], trend.map((m) => [m.label, m.users, m.storage_gb, m.projects]));

  const tabs = [
    { key: 'summary', label: 'Usage Summary', icon: BarChart3 }, { key: 'company', label: 'Company-wise Usage', icon: Building2 },
    { key: 'plan', label: 'Plan-wise Usage', icon: Layers }, { key: 'module', label: 'Module-wise Usage', icon: Boxes }, { key: 'trend', label: 'Trend Analysis', icon: TrendingUp },
  ];
  const planBars = (
    <Panel title="Plan-wise Resource Consumption" description="Overall usage of each plan's limits">
      {planRows.length === 0 ? <EmptyState title="No data" /> : planRows.map((p) => (
        <Box key={p.plan} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: planColor(p.plan) }} />
          <Typography sx={{ width: 100, fontSize: 13, fontWeight: 500 }}>{p.plan}</Typography>
          <LinearProgress variant="determinate" value={p.overall} sx={{ flex: 1, height: 8, borderRadius: 4, bgcolor: neutral[50], '& .MuiLinearProgress-bar': { bgcolor: planColor(p.plan) } }} />
          <Typography sx={{ width: 48, textAlign: 'right', fontSize: 13, fontWeight: 500 }}>{p.overall}%</Typography>
        </Box>
      ))}
    </Panel>
  );

  const moduleDonut = (
    <Panel title="Usage by Module" description="Companies using each module (from their plans)">
      {moduleRows.length === 0 ? <EmptyState title="No module data" /> : (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Box sx={{ width: 150, height: 150, position: 'relative', flexShrink: 0 }}>
            <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={moduleRows} dataKey="value" innerRadius={46} outerRadius={70} paddingAngle={2} stroke="none">{moduleRows.map((d, n) => <Cell key={d.name} fill={MODULE_COLORS[n % MODULE_COLORS.length]} />)}</Pie><RTooltip formatter={(v, n) => [`${v} companies`, n]} /></PieChart></ResponsiveContainer>
            <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}><Box><Typography sx={{ fontSize: 17, fontWeight: 600, lineHeight: 1 }}>{moduleRows.length}</Typography><Typography sx={{ fontSize: 11, color: neutral[500] }}>Modules</Typography></Box></Box>
          </Box>
          <Box sx={{ flex: 1, minWidth: 150, maxHeight: 170, overflowY: 'auto' }}>
            {moduleRows.map((d, n) => <Box key={d.name} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.3, fontSize: 12.5 }}><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: MODULE_COLORS[n % MODULE_COLORS.length], flexShrink: 0 }} />{d.name}<Box sx={{ ml: 'auto', pl: 1, color: neutral[700], whiteSpace: 'nowrap' }}>{d.pct}% ({d.value})</Box></Box>)}
          </Box>
        </Box>
      )}
    </Panel>
  );

  if (error || history.error) return <ErrorState message={error || history.error} onRetry={() => { reload(); history.reload(); }} />;
  return (
    <>
      <PageHeader title="Usage Reports" description="Generate and download detailed usage and consumption reports across companies and plans." icon={BarChart3}
        actions={<Box sx={{ display: 'flex', gap: 1.5 }}>
          <Button variant="outlined" startIcon={<CalendarClock size={16} />} onClick={() => setSched(true)} sx={{ bgcolor: '#fff', color: neutral[900] }}>Schedule Report</Button>
          <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportAll} disabled={!filtered.length} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export</Button>
        </Box>} />
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'nowrap', overflowX: 'auto', alignItems: 'center', pt: 0.75, pb: 0.5, mb: 2 }}>
        <TextField select size="small" label="Date Range" value={draft.range} onChange={(e) => setDraft({ ...draft, range: Number(e.target.value) })} sx={{ minWidth: 170, flex: '1 1 170px', bgcolor: '#fff' }}>{RANGES.map((r) => <MenuItem key={r.v} value={r.v}>{r.label}</MenuItem>)}</TextField>
        <TextField select size="small" label="Company" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} sx={{ minWidth: 190, flex: '1 1 190px', bgcolor: '#fff' }}><MenuItem value="">All Companies</MenuItem>{rows.map((r) => <MenuItem key={r.id} value={r.company}>{r.company_name}</MenuItem>)}</TextField>
        <TextField select size="small" label="Subscription Plan" value={draft.plan} onChange={(e) => setDraft({ ...draft, plan: e.target.value })} sx={{ minWidth: 160, flex: '1 1 160px', bgcolor: '#fff' }}><MenuItem value="">All Plans</MenuItem>{plans.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}</TextField>
        <TextField select size="small" label="Module" value={draft.module} onChange={(e) => setDraft({ ...draft, module: e.target.value })} sx={{ minWidth: 160, flex: '1 1 160px', bgcolor: '#fff' }}><MenuItem value="">All Modules</MenuItem>{allModules.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}</TextField>
        <Button variant="contained" startIcon={<BarChart3 size={16} />} onClick={generate} sx={{ minHeight: 40, flex: '0 0 auto' }}>Generate Report</Button>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, mb: 3 }}>
        <StatCard label="Total Companies" value={filtered.length} icon={Building2} tone="blue" loading={loading} />
        <StatCard label="Total Users" value={t.users.toLocaleString('en-IN')} icon={Users} tone="blue" hint={g('users') ? `${g('users')} over ${trend.length} months` : undefined} hintTone="success" loading={loading} />
        <StatCard label="Total Storage Used" value={`${t.storage_gb} GB`} icon={Database} tone="amber" hint={g('storage_gb') ? `${g('storage_gb')} over ${trend.length} months` : undefined} hintTone="success" loading={loading} />
        <StatCard label="Total Documents" value={t.documents.toLocaleString('en-IN')} icon={FileText} tone="blue" hint={t.dp === null ? 'Unlimited on these plans' : `of ${t.max_documents.toLocaleString('en-IN')} limit (${t.dp}%)`} loading={loading} />
        <StatCard label="Total Projects" value={t.projects.toLocaleString('en-IN')} icon={FolderKanban} tone="purple" hint={g('projects') ? `${g('projects')} over ${trend.length} months` : undefined} hintTone="success" loading={loading} />
      </Box>
      <TabPills tabs={tabs} value={tab} onChange={(k) => { setTab(k); }} />
      {tab === 'summary' && <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr)' }, mb: 3 }}><Panel title="Resource Usage Trend"><TrendChart data={trend} /></Panel>{moduleDonut}{planBars}</Box>}
      {tab === 'module' && <Box sx={{ mb: 3 }}>{moduleDonut}</Box>}
      {tab === 'trend' && (
        <Panel title="Trend Analysis" description={`Month by month, ${trend.length} months`} actions={<Button size="small" startIcon={<Download size={14} />} onClick={exportTrend} disabled={!trend.length}>Export CSV</Button>} sx={{ mb: 3 }}>
          <TrendChart data={trend} height={280} />
          <Table size="small" sx={{ mt: 2 }}><TableHead><TableRow><TableCell>Month</TableCell><TableCell align="right">Users</TableCell><TableCell align="right">Storage (GB)</TableCell><TableCell align="right">Projects</TableCell></TableRow></TableHead>
            <TableBody>{trend.map((m) => <TableRow key={m.month}><TableCell>{m.label}</TableCell><TableCell align="right">{m.users}</TableCell><TableCell align="right">{m.storage_gb}</TableCell><TableCell align="right">{m.projects}</TableCell></TableRow>)}</TableBody></Table>
        </Panel>
      )}
      {tab === 'plan' && (
        <Panel title="Plan-wise Usage" sx={{ mb: 3 }}>
          {planRows.length === 0 ? <EmptyState title="No data" /> : (
            <Table size="small"><TableHead><TableRow><TableCell>Plan</TableCell><TableCell align="right">Companies</TableCell><TableCell>Users</TableCell><TableCell>Storage</TableCell><TableCell>Projects</TableCell><TableCell>Overall</TableCell></TableRow></TableHead>
              <TableBody>{planRows.map((p) => <TableRow key={p.plan}><TableCell><PlanChip name={p.plan} /></TableCell><TableCell align="right">{p.companies}</TableCell><TableCell><UsageBar used={p.users} limit={p.max_users} /></TableCell><TableCell><UsageBar used={p.storage_gb} limit={p.storage_limit_gb} unit=" GB" /></TableCell><TableCell><UsageBar used={p.projects} limit={p.max_projects} /></TableCell><TableCell><OverallChip value={p.overall} /></TableCell></TableRow>)}</TableBody></Table>
          )}
        </Panel>
      )}
      {tab === 'company' && (
        <Panel title="Company-wise Usage" description="Overall usage of each company's plan limits" sx={{ mb: 3 }}>
          {filtered.length === 0 ? <EmptyState title="No data" /> : [...filtered].sort((a, b) => b.overall - a.overall).map((r) => (
            <Box key={r.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.25 }}>
              <Typography sx={{ width: 220, fontSize: 13, fontWeight: 500 }} noWrap>{r.company_name}</Typography>
              <LinearProgress variant="determinate" value={r.overall} color={r.overall >= 100 ? 'error' : r.overall >= 80 ? 'warning' : 'primary'} sx={{ flex: 1, height: 8, borderRadius: 4, bgcolor: neutral[50] }} />
              <Typography sx={{ width: 48, textAlign: 'right', fontSize: 13, fontWeight: 500 }}>{r.overall}%</Typography>
            </Box>
          ))}
        </Panel>
      )}
      <Panel title="Company Usage Report" actions={<Box sx={{ display: 'flex', gap: 1.5 }}>
        <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search by company name or ID…" slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> } }} sx={{ minWidth: 260 }} />
        <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportAll} disabled={!filtered.length} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export (CSV)</Button>
      </Box>}>
        {loading ? <Skeleton height={200} /> : shown.length === 0 ? <EmptyState title="No companies match" description="Change the filters and generate the report again." /> : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 1050 }}>
              <TableHead><TableRow>{['#', 'Company Name (ID)', 'Plan', 'Users (Used / Limit)', 'Storage (Used / Limit)', 'Documents (Used / Limit)', 'Projects (Used / Limit)', 'Overall Usage', 'Actions'].map((h) => <TableCell key={h} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>{visible.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell>{page * size + i + 1}</TableCell>
                  <TableCell><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{r.company_name}</Typography><Typography variant="body2" sx={{ color: neutral[500] }}>{r.company_code}</Typography></TableCell>
                  <TableCell><PlanChip name={r.plan_name} /></TableCell>
                  <TableCell><MetricCell used={r.users} limit={r.max_users} color={RES_COLOR.users} /></TableCell>
                  <TableCell><MetricCell used={r.storage_gb} limit={r.storage_limit_gb} unit=" GB" color={RES_COLOR.storage} /></TableCell>
                  <TableCell><MetricCell used={r.documents_count} limit={r.max_documents} color={RES_COLOR.documents} /></TableCell>
                  <TableCell><MetricCell used={r.projects} limit={r.max_projects} color={RES_COLOR.projects} /></TableCell>
                  <TableCell><OverallChip value={r.overall} /></TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="View company"><IconButton size="small" aria-label="View company" onClick={() => openCompany(r)}><Eye size={17} /></IconButton></Tooltip>
                    <Tooltip title="Usage detail"><IconButton size="small" aria-label="Usage detail" onClick={() => setDetail(r)}><BarChart3 size={17} /></IconButton></Tooltip>
                    <Tooltip title="Download this company (CSV)"><IconButton size="small" aria-label="Download CSV" onClick={() => usageCsv(`usage-${r.company_code}.csv`, [r])}><Download size={17} /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>))}</TableBody>
            </Table>
            <Pager count={shown.length} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(0); }} noun="companies" sizes={[5, 10, 25]} sx={{ px: 0 }} />
          </Box>
        )}
      </Panel>
      <UsageDetailDialog row={detail} history={history.rows} onClose={() => setDetail(null)} onOpenCompany={openCompany} />
      <ScheduleDialog open={sched} onClose={() => setSched(false)} filters={draft} schedules={schedules} canAdd={can('usage', 'add')} canDelete={can('usage', 'delete')} />
    </>
  );
}

export default function UsageReportsPage() { return <ReportBody />; }
