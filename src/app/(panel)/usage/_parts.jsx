'use client';
import { useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogContent, DialogTitle, IconButton, InputAdornment, LinearProgress, MenuItem, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { BarChart3, Building2, CheckCircle2, CircleAlert, Download, Eye, Layers, Search, TriangleAlert, X } from 'lucide-react';
import Pager from '@/components/Pager';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, ErrorState } from '@/components/ui';
import { toneColors } from '@/theme/tokens';
import { InfoRow, PlanChip, UsageBar } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { pct } from '@/lib/format';
import { neutral } from '@/theme/tokens';

export const SERIES = [
  { key: 'users', label: 'Users', color: '#1F6FEB' },
  { key: 'storage_gb', label: 'Storage (GB)', color: '#22C55E' },
  { key: 'projects', label: 'Projects', color: '#F59E0B' },
];
export const RES_COLOR = { users: '#1F6FEB', storage: '#16A34A', documents: '#8B5CF6', projects: '#F59E0B' };
export const PLAN_COLOR = { Basic: '#F59E0B', Professional: '#1F6FEB', Enterprise: '#22C55E' };
export const planColor = (n) => PLAN_COLOR[n] || '#A78BFA';

export const STATE_TONE = { 'Limit Exceeded': 'danger', 'Near Limit': 'warning', 'Within Limit': 'success' };
export const monthLabel = (m) => { const [y, mo] = String(m).split('-'); return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }); };
const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);

const derive = (u) => {
  const up = pct(u.users, u.max_users); const pp = pct(u.projects, u.max_projects); const sp = pct(u.storage_gb, u.storage_limit_gb);
  const dp = u.max_documents > 0 && u.documents_count != null ? pct(u.documents_count, u.max_documents) : null;
  const all = [up, pp, sp, ...(dp === null ? [] : [dp])];
  return { up, pp, sp, dp, overall: avg(all), state: Math.max(...all) >= 100 ? 'Limit Exceeded' : Math.max(...all) >= 80 ? 'Near Limit' : 'Within Limit' };
};

/** Usage rows joined with the company master (industry) and with computed percentages + status. */
export function useUsageRows() {
  const usage = useApi('/usage');
  const companies = useApi('/companies');
  const rows = useMemo(() => (usage.data || []).map((u) => {
    const c = (companies.data || []).find((x) => x.id === u.company);
    return { ...u, id: u.company, industry: c?.industry || '', ...derive(u) };
  }), [usage.data, companies.data]);
  return { rows, loading: usage.loading || companies.loading, error: usage.error || companies.error, reload: () => { usage.reload(); companies.reload(); } };
}

/** Months with recorded usage history (newest last). The newest month is the live usage. */
export const historyMonths = (history) => [...new Set((history || []).filter((h) => h.company != null).map((h) => h.month))].sort();
/**
 * The same rows for an earlier month: users / projects / storage come from the recorded history, limits stay as
 * they are today, and documents are not recorded per month so they are left out (null) rather than invented.
 */
export function rowsForMonth(rows, history, month, latest) {
  if (!month || month === latest) return rows;
  return rows.map((r) => {
    const h = (history || []).find((x) => x.company === r.company && x.month === month);
    const u = { ...r, users: h?.users ?? 0, projects: h?.projects ?? 0, storage_gb: h?.storage_gb ?? 0, documents_count: null };
    return { ...u, ...derive(u) };
  });
}

export const totals = (rows) => {
  const s = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
  const limited = rows.filter((r) => r.max_documents > 0 && r.documents_count != null);
  const t = { documents: s('documents_count'), documents_known: rows.some((r) => r.documents_count != null), docs_limited: limited.reduce((a, r) => a + r.documents_count, 0), max_documents: limited.reduce((a, r) => a + r.max_documents, 0), users: s('users'), max_users: s('max_users'), projects: s('projects'), max_projects: s('max_projects'), storage_gb: s('storage_gb'), storage_limit_gb: s('storage_limit_gb') };
  t.up = pct(t.users, t.max_users); t.pp = pct(t.projects, t.max_projects); t.sp = pct(t.storage_gb, t.storage_limit_gb);
  t.dp = t.max_documents > 0 ? pct(t.docs_limited, t.max_documents) : null;
  t.overall = avg([t.up, t.pp, t.sp, ...(t.dp === null ? [] : [t.dp])]);
  return t;
};

export function downloadCsv(filename, header, lines) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const text = [header, ...lines].map((r) => r.map(esc).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
export const usageCsv = (filename, rows) => downloadCsv(filename,
  ['Company', 'Code', 'Plan', 'Users used', 'Users limit', 'Storage used (GB)', 'Storage limit (GB)', 'Projects used', 'Projects limit', 'Documents used', 'Documents limit', 'Overall usage %', 'Status'],
  rows.map((r) => [r.company_name, r.company_code, r.plan_name, r.users, r.max_users, r.storage_gb, r.storage_limit_gb, r.projects, r.max_projects, r.documents_count ?? '', r.max_documents > 0 ? r.max_documents : 'Unlimited', r.overall, r.state]));

/** Monthly aggregate series (company === null) or one company's series; the newest month is replaced with live numbers. */
export function trendSeries(history, live, companyId = null) {
  const own = (history || []).filter((h) => (companyId == null ? h.company == null : h.company === companyId));
  const out = own.map((h) => ({ month: h.month, label: monthLabel(h.month), users: h.users, projects: h.projects, storage_gb: h.storage_gb })).sort((a, b) => a.month.localeCompare(b.month));
  if (out.length && live) out[out.length - 1] = { ...out[out.length - 1], users: live.users, projects: live.projects, storage_gb: live.storage_gb };
  return out;
}

export function TrendChart({ data, height = 230 }) {
  if (!data.length) return <EmptyState title="No history yet" description="Monthly usage appears here once it has been recorded." />;
  return (
    <Box sx={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid stroke={neutral[100]} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: neutral[500] }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 12, fill: neutral[500] }} axisLine={false} tickLine={false} />
          <RTooltip />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          {SERIES.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.2} dot={{ r: 3 }} />)}
        </LineChart>
      </ResponsiveContainer>
    </Box>
  );
}

/** Meter-style cell: "380 / 500 (76%)" with a coloured progress bar; a limit of 0 means the plan sets none ("Unlimited"). */
export function MetricCell({ used, limit, unit = '', color, label }) {
  if (used == null) return <Box sx={{ whiteSpace: 'nowrap', color: neutral[400], fontSize: 12.5 }} title="Not recorded for this month">—</Box>;
  const unlimited = !(limit > 0);
  const p = unlimited ? 0 : pct(used, limit);
  return (
    <Box sx={{ minWidth: 118 }} aria-label={label}>
      <Box sx={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{Number(used).toLocaleString('en-IN')}{unit} / {unlimited ? 'Unlimited' : `${Number(limit).toLocaleString('en-IN')}${unit}`}{!unlimited && <Box component="span" sx={{ color: neutral[600] }}> ({p}%)</Box>}</Box>
      {!unlimited && <LinearProgress variant="determinate" value={Math.min(100, p)} sx={{ height: 5, borderRadius: 3, mt: 0.5, bgcolor: neutral[50], '& .MuiLinearProgress-bar': { bgcolor: p >= 100 ? '#DC2626' : color } }} />}
    </Box>
  );
}

const STATE_ICON = { 'Within Limit': CheckCircle2, 'Near Limit': TriangleAlert, 'Limit Exceeded': CircleAlert };
export function StateChip({ state }) {
  const c = toneColors[STATE_TONE[state] || 'neutral']; const I = STATE_ICON[state] || CheckCircle2;
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap', px: 1.25, py: 0.35, borderRadius: '8px', fontSize: 12, fontWeight: 500, color: c.fg, bgcolor: c.bg }}><I size={14} />{state}</Box>;
}

export function OverallChip({ value }) {
  const [fg, bg] = value >= 100 ? ['#B91C1C', '#FDECEC'] : value >= 80 ? ['#B45309', '#FDF3E3'] : ['#15803D', '#E8F6EE'];
  return <Box component="span" sx={{ px: 1.25, py: 0.35, borderRadius: '8px', fontSize: 12.5, fontWeight: 600, color: fg, bgcolor: bg }}>{value}%</Box>;
}

/** Per-company usage dialog with its 6-month history. */
export function UsageDetailDialog({ row, history, onClose, onOpenCompany }) {
  if (!row) return null;
  const data = trendSeries(history, row, row.company);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>{row.company_name}<Typography variant="body2" sx={{ color: neutral[500] }}>{row.company_code}</Typography></Box>
        <IconButton onClick={onClose} aria-label="Close"><X size={18} /></IconButton>
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 1.5 }}><PlanChip name={row.plan_name} /><StateChip state={row.state} /></Box>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, mb: 2 }}>
          <UsageBar label="Users" used={row.users} limit={row.max_users} />
          <UsageBar label="Projects" used={row.projects} limit={row.max_projects} />
          <UsageBar label="Storage" used={row.storage_gb} limit={row.storage_limit_gb} unit=" GB" />
        </Box>
        <InfoRow label="Documents">{(row.documents_count || 0).toLocaleString('en-IN')} / {row.max_documents > 0 ? row.max_documents.toLocaleString('en-IN') : 'Unlimited'}</InfoRow>
        <Typography sx={{ fontWeight: 600, mb: 1, mt: 1.5 }}>Usage trend (last 6 months)</Typography>
        <TrendChart data={data} height={220} />
        {onOpenCompany && <Button sx={{ mt: 1.5 }} variant="outlined" onClick={() => onOpenCompany(row)}>View company</Button>}
      </DialogContent>
    </Dialog>
  );
}

/** Right-hand panel version of the detail (Company Usage screen). */
export function UsageSidePanel({ row, history, onOpenCompany }) {
  if (!row) return <EmptyState icon={BarChart3} title="Select a company" description="Choose a row to see its usage in detail." />;
  return (
    <Box>
      <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{row.company_name}</Typography>
      <Typography variant="body2" sx={{ color: neutral[500], mb: 1.5 }}>{row.company_code}</Typography>
      <InfoRow label="Plan"><PlanChip name={row.plan_name} /></InfoRow>
      <InfoRow label="Industry">{row.industry}</InfoRow>
      <InfoRow label="Status"><StateChip state={row.state} /></InfoRow>
      <InfoRow label="Overall usage"><OverallChip value={row.overall} /></InfoRow>
      <Box sx={{ display: 'grid', gap: 1.75, my: 2 }}>
        <UsageBar label="Users" used={row.users} limit={row.max_users} />
        <UsageBar label="Projects" used={row.projects} limit={row.max_projects} />
        <UsageBar label="Storage" used={row.storage_gb} limit={row.storage_limit_gb} unit=" GB" />
      </Box>
      <InfoRow label="Documents">{(row.documents_count || 0).toLocaleString('en-IN')} / {row.max_documents > 0 ? row.max_documents.toLocaleString('en-IN') : 'Unlimited'}</InfoRow>
      <Typography sx={{ fontWeight: 600, mb: 1, mt: 1.5 }}>Usage trend (last 6 months)</Typography>
      <TrendChart data={trendSeries(history, row, row.company)} height={200} />
      <Button sx={{ mt: 1.5 }} variant="outlined" onClick={() => onOpenCompany(row)}>View company</Button>
    </Box>
  );
}

/** Tabs + search + filters + Export CSV + table. Used on the dashboard and on Company Usage. */
export function CompanyUsageTable({ rows, loading, error, onRetry, onView, onDetail, onSelect, selectedId, extraFilters = false, pageSize = 8 }) {
  const [tab, setTab] = useState('usage');
  const [q, setQ] = useState('');
  const [plan, setPlan] = useState(''); const [state, setState] = useState(''); const [industry, setIndustry] = useState('');
  const [page, setPage] = useState(0); const [size, setSize] = useState(pageSize);
  const tabs = [
    { key: 'usage', label: 'Company Usage', icon: Building2, test: (r) => Boolean(r.plan_name) },
    { key: 'near', label: 'Near Limit', icon: TriangleAlert, test: (r) => r.state === 'Near Limit' },
    { key: 'exceeded', label: 'Limit Exceeded', icon: CircleAlert, test: (r) => r.state === 'Limit Exceeded' },
    { key: 'all', label: 'All Companies', icon: Layers, test: () => true },
  ];
  const counts = Object.fromEntries(tabs.map((t) => [t.key, rows.filter(t.test).length]));
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase(); const t = tabs.find((x) => x.key === tab);
    return rows.filter((r) => t.test(r) && (!needle || `${r.company_name} ${r.company_code} ${r.plan_name}`.toLowerCase().includes(needle)) && (!plan || r.plan_name === plan) && (!state || r.state === state) && (!industry || r.industry === industry));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, tab, q, plan, state, industry]);
  const uniq = (k) => [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort();
  const reset = () => setPage(0);
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  const visible = filtered.slice(page * size, page * size + size);
  const sel = (label, v, set, opts) => (
    <TextField select size="small" label={label} value={v} onChange={(e) => { set(e.target.value); reset(); }} sx={{ minWidth: 140 }}><MenuItem value="">All</MenuItem>{opts.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}</TextField>
  );
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 0.5, borderBottom: `1px solid ${neutral[100]}`, mb: 2, flexWrap: 'wrap' }}>
        {tabs.map((t) => (
          <Box key={t.key} role="tab" aria-selected={tab === t.key} tabIndex={0} onClick={() => { setTab(t.key); reset(); }} onKeyDown={(e) => e.key === 'Enter' && (setTab(t.key), reset())}
            sx={{ px: 2, py: 1.25, cursor: 'pointer', fontSize: 13, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 0.75, color: tab === t.key ? '#1557D6' : neutral[600], borderBottom: `2px solid ${tab === t.key ? '#1557D6' : 'transparent'}`, mb: '-1px' }}>
            <t.icon size={16} />{t.label} ({counts[t.key]})
          </Box>
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2, alignItems: 'center' }}>
        <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} placeholder="Search by company, ID or plan" sx={{ minWidth: 240, flex: '1 1 240px', maxWidth: 360 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} color={neutral[400]} /></InputAdornment> }, htmlInput: { 'aria-label': 'Search' } }} />
        {extraFilters && sel('Plan', plan, setPlan, uniq('plan_name'))}
        {extraFilters && sel('Status', state, setState, ['Within Limit', 'Near Limit', 'Limit Exceeded'])}
        {extraFilters && sel('Industry', industry, setIndustry, uniq('industry'))}
        <Box sx={{ flex: 1 }} />
        <Button variant="outlined" startIcon={<Download size={16} />} disabled={!filtered.length} onClick={() => usageCsv('company-usage.csv', filtered)} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export (CSV)</Button>
      </Box>
      {loading ? <Box>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={46} sx={{ mb: 0.5 }} />)}</Box>
        : filtered.length === 0 ? <EmptyState title={rows.length ? 'No results' : 'No usage reported yet'} description={rows.length ? 'Try a different search or tab.' : undefined} />
        : (
          <Box sx={{ border: `1px solid ${neutral[100]}`, borderRadius: 2, bgcolor: '#fff', overflow: 'hidden' }}>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small" sx={{ minWidth: 1000 }}>
                <TableHead><TableRow>{['#', 'Company Name', 'Plan', 'Users', 'Storage (GB)', 'Documents', 'Projects', 'Usage Status', 'Actions'].map((h) => <TableCell key={h} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {visible.map((r, i) => (
                    <TableRow key={r.id} hover={Boolean(onSelect)} selected={selectedId === r.id} onClick={onSelect ? () => onSelect(r) : undefined} sx={{ cursor: onSelect ? 'pointer' : 'default', bgcolor: r.state === 'Limit Exceeded' ? '#FEF4F4' : undefined, '&:last-child td': { borderBottom: 0 } }}>
                      <TableCell>{page * size + i + 1}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}><Typography sx={{ fontWeight: 500, fontSize: 13 }}>{r.company_name}</Typography><Typography variant="body2" sx={{ color: neutral[500], fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 11.5 }}>{r.company_code}</Typography></TableCell>
                      <TableCell><PlanChip name={r.plan_name} /></TableCell>
                      <TableCell><MetricCell used={r.users} limit={r.max_users} color={RES_COLOR.users} /></TableCell>
                      <TableCell><MetricCell used={r.storage_gb} limit={r.storage_limit_gb} unit=" GB" color={RES_COLOR.storage} /></TableCell>
                      <TableCell><MetricCell used={r.documents_count} limit={r.max_documents} color={RES_COLOR.documents} /></TableCell>
                      <TableCell><MetricCell used={r.projects} limit={r.max_projects} color={RES_COLOR.projects} /></TableCell>
                      <TableCell><StateChip state={r.state} /></TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="View company"><IconButton size="small" aria-label="View company" onClick={(e) => { e.stopPropagation(); onView(r); }}><Eye size={17} /></IconButton></Tooltip>
                        {onDetail && <Tooltip title="Usage detail"><IconButton size="small" aria-label="Usage detail" onClick={(e) => { e.stopPropagation(); onDetail(r); }}><BarChart3 size={17} /></IconButton></Tooltip>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            <Pager count={filtered.length} page={page} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(0); }} noun="companies" sizes={[...new Set([pageSize, 25, 50])]} />
          </Box>
        )}
    </Box>
  );
}
