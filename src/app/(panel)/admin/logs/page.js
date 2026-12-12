'use client';
import { useMemo, useState } from 'react';
import { Box, Button, Checkbox, FormControlLabel, Menu, MenuItem, TextField, Typography } from '@mui/material';
import { Activity, AlertTriangle, ChevronDown, Download, FilePenLine, FileText, Filter, Info, KeyRound, ListFilter, LogIn, LogOut, Pencil, PlusCircle, RefreshCw, RotateCcw, Search, ShieldAlert, Trash2, Users, Layers } from 'lucide-react';
import { PageHeader, Panel, StatCard, StatusChip } from '@/components/ui';
import { InfoNote, InitialsAvatar, Tag } from '@/components/ui/kit';
import DataTable from '@/components/DataTable';
import DateRangeField from '@/components/DateRangeField';
import { useApi } from '@/hooks/useApi';
import { fmtDateTime, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import LogDrawer from './LogDrawer';
import { downloadCsv, isCriticalChange, isSecurityEvent, LOG_HEAD, logDay, logRow, MODULE_TONE, SEVERITY_TONE } from './logUtils';

const ACTION_ICON = { Create: [PlusCircle, '#15803D'], Update: [Pencil, '#1557D6'], Delete: [Trash2, '#DC2626'], Login: [LogIn, '#1557D6'], 'Failed Login': [KeyRound, '#DC2626'], Logout: [LogOut, '#C2610C'], Security: [ShieldAlert, '#C2610C'], Other: [Activity, '#4F5668'] };
const SEV_ORDER = ['Info', 'Success', 'Warning', 'Error', 'Critical'];
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return localDate(d); };
const defaults = () => ({ from: daysAgo(90), to: localDate(new Date()), user: '', role: '', company: '', module: '', action_type: '', severities: [] });
const uniq = (rows, k) => [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort();

function Select({ label, value, onChange, options }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>{label}</Typography>
      <TextField select size="small" fullWidth value={value} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': label } }}>
        <MenuItem value="">All {label}s</MenuItem>{options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
      </TextField>
    </Box>
  );
}

export default function ActivityLogsPage() {
  const { data, loading, error, reload } = useApi('/activity-logs');
  const logs = useMemo(() => data || [], [data]);
  const [draft, setDraft] = useState(defaults); const [applied, setApplied] = useState(defaults); const [sel, setSel] = useState(null); const [menu, setMenu] = useState(null);
  const set = (k, v) => setDraft((s) => ({ ...s, [k]: v }));

  const rows = useMemo(() => logs.filter((l) => (
    (!applied.from || logDay(l) >= applied.from) && (!applied.to || logDay(l) <= applied.to)
    && (!applied.user || l.user === applied.user) && (!applied.role || l.role === applied.role) && (!applied.company || l.company === applied.company)
    && (!applied.module || l.module === applied.module) && (!applied.action_type || l.action_type === applied.action_type)
    && (!applied.severities.length || applied.severities.includes(l.severity))
  )), [logs, applied]);
  const kpi = useMemo(() => ({ total: logs.length, users: new Set(logs.map((l) => l.user_id ?? l.user)).size, security: logs.filter(isSecurityEvent).length, critical: logs.filter(isCriticalChange).length }), [logs]);

  const toggleSeverity = (s) => set('severities', draft.severities.includes(s) ? draft.severities.filter((x) => x !== s) : [...draft.severities, s]);
  const columns = [
    { key: 'n', header: '#', width: 36, render: (r) => rows.indexOf(r) + 1 },
    { key: 'at', header: 'Date & Time', render: (r) => <Box sx={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{fmtDateTime(r.at)}</Box> },
    { key: 'user', header: 'User', render: (r) => <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><InitialsAvatar name={r.user} size={28} /><b>{r.user}</b></Box> },
    { key: 'role', header: 'Role', render: (r) => <Box sx={{ whiteSpace: 'nowrap', maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.role || ''}>{r.role || '—'}</Box> },
    { key: 'action', header: 'Action', render: (r) => { const [Icon, color] = ACTION_ICON[r.action_type] || ACTION_ICON.Other; return <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap' }}><Icon size={16} color={color} />{r.action}</Box>; } },
    { key: 'module', header: 'Module', render: (r) => <Tag tone={MODULE_TONE[r.module] || 'blue'}>{r.module}</Tag> },
    { key: 'company', header: 'Company', render: (r) => r.company || '—' },
    { key: 'details', header: 'Details', render: (r) => <Box sx={{ whiteSpace: 'nowrap', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.details || ''}>{r.details || '—'}</Box> },
    { key: 'severity', header: 'Severity', render: (r) => <StatusChip status={r.severity} tone={SEVERITY_TONE[r.severity]} /> },
  ];

  return (
    <>
      <PageHeader icon={FileText} title="Activity Logs" description="Track and monitor all important activities performed by administrators in the Subscription Panel." />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 2.5 }}>
        <StatCard label="Total Activities" value={kpi.total.toLocaleString('en-IN')} icon={Layers} tone="blue" loading={loading} />
        <StatCard label="Active Users" value={kpi.users} icon={Users} tone="green" loading={loading} />
        <StatCard label="Security Events" value={kpi.security} icon={AlertTriangle} tone="red" loading={loading} />
        <StatCard label="Critical Changes" value={kpi.critical} icon={FilePenLine} tone="purple" loading={loading} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '280px minmax(0, 1fr)' }, alignItems: 'start' }}>
        <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><Filter size={22} color="#1557D6" /><Box><div>Filter Activity Logs</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>Narrow down logs using the filters below.</Typography></Box></Box>} padding={2}>
          <Box sx={{ display: 'grid', gap: 1.5 }}>
            <Box>
              <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.5, color: neutral[800] }}>Date Range</Typography>
              <DateRangeField from={draft.from} to={draft.to} onChange={(f, t) => setDraft((x) => ({ ...x, from: f, to: t }))} width="100%" />
            </Box>
            <Select label="User" value={draft.user} onChange={(v) => set('user', v)} options={uniq(logs, 'user')} />
            <Select label="Role" value={draft.role} onChange={(v) => set('role', v)} options={uniq(logs, 'role')} />
            <Select label="Company" value={draft.company} onChange={(v) => set('company', v)} options={uniq(logs, 'company')} />
            <Select label="Module" value={draft.module} onChange={(v) => set('module', v)} options={uniq(logs, 'module')} />
            <Select label="Action Type" value={draft.action_type} onChange={(v) => set('action_type', v)} options={uniq(logs, 'action_type')} />
            <Box>
              <Typography sx={{ fontSize: 12.5, fontWeight: 500, color: neutral[800] }}>Severity</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, auto)', justifyContent: 'start', columnGap: 1 }}>
                <FormControlLabel label="All" control={<Checkbox size="small" checked={!draft.severities.length} onChange={() => set('severities', [])} />} />
                {SEV_ORDER.map((s) => <FormControlLabel key={s} label={s} control={<Checkbox size="small" checked={draft.severities.includes(s)} onChange={() => toggleSeverity(s)} />} />)}
              </Box>
            </Box>
            <Button variant="contained" startIcon={<Search size={16} />} onClick={() => setApplied(draft)}>Apply Filters</Button>
            <Button variant="outlined" startIcon={<RotateCcw size={16} />} onClick={() => { const d = defaults(); setDraft(d); setApplied(d); }} sx={{ bgcolor: '#fff', color: neutral[900] }}>Reset Filters</Button>
          </Box>
        </Panel>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><ListFilter size={22} color="#1557D6" /><Box><div>Activity Log List</div><Typography variant="body2" sx={{ color: neutral[500], fontWeight: 400 }}>A detailed record of all important actions performed in the system. Select a row for full details.</Typography></Box></Box>}
            actions={<Box sx={{ display: 'flex', gap: 1 }}>
              <Button variant="outlined" startIcon={<Download size={16} />} endIcon={<ChevronDown size={16} />} disabled={!rows.length} onClick={(e) => setMenu(e.currentTarget)} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export</Button>
              <Menu open={Boolean(menu)} anchorEl={menu} onClose={() => setMenu(null)}>
                <MenuItem onClick={() => { setMenu(null); downloadCsv('activity-logs.csv', [LOG_HEAD, ...rows.map(logRow)]); }}>Export as CSV</MenuItem>
              </Menu>
              <Button variant="outlined" startIcon={<RefreshCw size={16} />} onClick={reload} sx={{ bgcolor: '#fff', color: neutral[900] }}>Refresh</Button>
            </Box>}>
            <DataTable columns={columns} rows={rows} loading={loading} error={error} onRetry={reload} onRowClick={setSel} emptyTitle="No activity recorded" emptyDescription="Actions performed in the panel will appear here." noun="records" />
          </Panel>
          <InfoNote icon={Info} title="About Activity Logs">
            Activity Logs capture key actions such as login, company management, subscription changes, licence activation, user access, role updates and policy changes. The demo keeps the latest 500 entries in memory and they can be exported as CSV for audit purposes.
          </InfoNote>
        </Box>
      </Box>
      <LogDrawer log={sel} onClose={() => setSel(null)} />
    </>
  );
}
