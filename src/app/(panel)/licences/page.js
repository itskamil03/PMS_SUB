'use client';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, TextField, Tooltip, Typography } from '@mui/material';
import { AlarmClock, Building2, CalendarClock, Clock, Database, Download, Eye, FolderKanban, History, KeyRound, Lock, MoreVertical, PauseCircle, Plus, RotateCcw, ShieldCheck, ShieldX, Users } from 'lucide-react';
import { PageHeader, Panel, StatCard, StatusChip } from '@/components/ui';
import { InfoRow, CopyKey, PlanChip } from '@/components/common';
import { Tag } from '@/components/ui/kit';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { CompanyCell, FilterBar, NumberedTable } from './_parts';
import { REASON_TONE, SUSPEND_REASONS, daysSince, daysUntil, downloadCsv, gb, ofLimit, reasonKind, withinDays } from './_lib';

const STATUS_OPTIONS = [['all', 'All'], ['Activated', 'Active'], ['Awaiting activation', 'Awaiting activation'], ['Expired', 'Expired'], ['Suspended', 'Suspended']];
const EXPIRY_OPTIONS = [['all', 'All'], ['7', 'Expiring in 7 days'], ['30', 'Expiring in 30 days'], ['later', 'More than 30 days']];
const EXPIRED_OPTIONS = [['all', 'All Time'], ['7', 'Last 7 days'], ['30', 'Last 30 days']];
const TITLES = {
  all: ['Licences', 'Activation keys, who has activated, and access control for every company.', ShieldCheck],
  Activated: ['Active Licences', 'All companies with successfully activated and running subscriptions.', ShieldCheck],
  Expired: ['Expired Licences', 'Companies whose subscription has expired and the software access is now inactive.', AlarmClock],
  Suspended: ['Suspended Licences', 'Companies whose licences are temporarily suspended. Access to the software is blocked until reactivated.', Lock],
  'Awaiting activation': ['Awaiting Activation', 'Keys sent to companies that have not activated yet.', Clock],
};
const storageText = (gbValue) => (gbValue >= 1000 ? `${(gbValue / 1000).toFixed(1)} TB` : `${gbValue} GB`);
const num = (n) => Number(n || 0).toLocaleString('en-IN');

function SuspendDialog({ row, onClose, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState(SUSPEND_REASONS[1]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const other = reason === 'Other';
  const valid = other ? note.trim() : true;
  const go = async () => {
    setBusy(true);
    try {
      await api.post(`/licences/${row.id}/suspend`, { reason: other ? note.trim() : reason, note: other ? '' : note.trim() });
      toast.success('Licence suspended; client access is blocked'); onDone();
    } catch (e) { toast.error(getErrorMessage(e)); setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Suspend licence</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: neutral[500], mb: 2 }}>{row.company_name} will be blocked from using the software until you reactivate the licence.</Typography>
        <TextField select fullWidth size="small" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} sx={{ mb: 2 }}>
          {SUSPEND_REASONS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
          <MenuItem value="Other">Other (write the reason)</MenuItem>
        </TextField>
        <TextField fullWidth size="small" multiline minRows={2} label={other ? 'Reason (required)' : 'Details (optional)'} value={note} onChange={(e) => setNote(e.target.value)} placeholder={other ? 'Why is this licence being suspended?' : 'e.g. Invoice INV-2026-0004 unpaid for 20 days'} />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" color="error" disabled={!valid || busy} onClick={go}>Suspend</Button></DialogActions>
    </Dialog>
  );
}

function ReactivateDialog({ suspended, onClose, onDone }) {
  const toast = useToast();
  const [id, setId] = useState(suspended[0] ? String(suspended[0].id) : '');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await api.post(`/licences/${id}/reactivate`); toast.success('Licence reactivated'); onDone(); } catch (e) { toast.error(getErrorMessage(e)); setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Reactivate licence</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: neutral[500], mb: 2 }}>The company can use the software again as soon as the licence is reactivated.</Typography>
        <TextField select fullWidth size="small" label="Suspended licence" value={id} onChange={(e) => setId(e.target.value)}>
          {suspended.map((l) => <MenuItem key={l.id} value={String(l.id)}>{l.company_name} ({l.company_code})</MenuItem>)}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" disabled={!id || busy} onClick={go}>Reactivate</Button></DialogActions>
    </Dialog>
  );
}

function Licences() {
  const router = useRouter();
  const params = useSearchParams();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi('/licences');
  const view = params.get('status') || 'all';
  const setView = (v) => { router.replace(v === 'all' ? '/licences' : `/licences?status=${encodeURIComponent(v)}`); };
  const [q, setQ] = useState('');
  const [plan, setPlan] = useState('all');
  const [industry, setIndustry] = useState('all');
  const [expiry, setExpiry] = useState('all');
  const [reason, setReason] = useState('all');
  const [sel, setSel] = useState(() => Number(params.get('focus')) || null);
  const [menu, setMenu] = useState(null);
  const [suspend, setSuspend] = useState(null);
  const [reactivateOpen, setReactivateOpen] = useState(false);

  const all = useMemo(() => data || [], [data]);
  const byStatus = (s) => all.filter((l) => l.status === s);
  const inView = useMemo(() => (view === 'all' ? all : all.filter((l) => l.status === view)), [all, view]);
  const planOptions = useMemo(() => [['all', 'All Plans'], ...[...new Set(all.map((l) => l.plan_name).filter(Boolean))].map((p) => [p, p])], [all]);
  const industryOptions = useMemo(() => [['all', 'All Industries'], ...[...new Set(all.map((l) => l.industry).filter(Boolean))].sort().map((p) => [p, p])], [all]);
  const REASON_OPTIONS = [['all', 'All Reasons'], ...SUSPEND_REASONS.map((r) => [r, r]), ['Other', 'Other']];

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return inView.filter((l) => {
      if (needle && ![l.company_name, l.company_code, l.key].some((x) => String(x || '').toLowerCase().includes(needle))) return false;
      if (plan !== 'all' && l.plan_name !== plan) return false;
      if (industry !== 'all' && l.industry !== industry) return false;
      if (view === 'Suspended' && reason !== 'all' && reasonKind(l.suspended_reason) !== reason) return false;
      if (view === 'Expired' && expiry !== 'all' && !withinDays(l.end_date, Number(expiry))) return false;
      if (view !== 'Expired' && view !== 'Suspended' && expiry !== 'all') {
        const d = daysUntil(l.end_date);
        if (l.status === 'Expired') return false;
        if (expiry === 'later' ? d <= 30 : d > Number(expiry)) return false;
      }
      return true;
    }).sort((a, b) => (view === 'Expired' ? String(b.end_date).localeCompare(String(a.end_date)) : view === 'Suspended' ? String(b.suspended_at || '').localeCompare(String(a.suspended_at || '')) : String(b.activated_at || b.created_at || '').localeCompare(String(a.activated_at || a.created_at || ''))));
  }, [inView, q, plan, industry, expiry, reason, view]);
  const filtered = Boolean(q.trim()) || plan !== 'all' || industry !== 'all' || expiry !== 'all' || reason !== 'all';
  const reset = () => { setQ(''); setPlan('all'); setIndustry('all'); setExpiry('all'); setReason('all'); };

  const kpis = useMemo(() => {
    const active = byStatus('Activated'); const expired = byStatus('Expired'); const susp = byStatus('Suspended');
    const kinds = (k) => susp.filter((l) => reasonKind(l.suspended_reason) === k).length;
    return {
      all: all.length, active: active.length, awaiting: byStatus('Awaiting activation').length,
      users: active.reduce((a, l) => a + l.users, 0), projects: active.reduce((a, l) => a + l.projects, 0), storage: active.reduce((a, l) => a + l.storage_used_gb, 0),
      expiring: active.filter((l) => { const d = daysUntil(l.end_date); return d >= 0 && d <= 30; }).length,
      expired: expired.length, exp7: expired.filter((l) => withinDays(l.end_date, 7)).length, exp30: expired.filter((l) => withinDays(l.end_date, 30)).length,
      susp: susp.length, payment: kinds('Payment Overdue'), manual: kinds('Manual Suspension'), policy: kinds('Policy Violation') + kinds('Usage Limit Exceeded'),
      susp7: susp.filter((l) => l.suspended_at && withinDays(l.suspended_at, 7)).length,
    };
  }, [all]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, okMsg) => { try { await fn(); toast.success(okMsg); reload(); } catch (e) { toast.error(getErrorMessage(e)); } };
  const act = {
    resend: (l) => run(() => api.post(`/licences/${l.id}/resend`), `Key emailed to ${l.company_name}`),
    reactivate: (l) => run(() => api.post(`/licences/${l.id}/reactivate`), 'Licence reactivated'),
    regenerate: async (l) => { if (await confirm({ title: 'Generate a new key?', message: `The current key for ${l.company_name} stops working immediately and the new key is emailed. Use this only if the old key was shared by mistake.`, confirmLabel: 'Generate new key', danger: true })) run(() => api.post(`/licences/${l.id}/regenerate`), 'New key generated and emailed'); },
  };

  const [title, description, HeaderIcon] = TITLES[view] || TITLES.all;
  const selected = rows.find((r) => r.id === sel) || rows[0] || null;
  const edit = can('licences', 'edit');

  const exportCsv = () => {
    if (view === 'Suspended') downloadCsv('suspended-licences.csv', ['Company', 'Company ID', 'Plan', 'Activation key', 'Suspended on', 'Reason', 'Details'], rows.map((l) => [l.company_name, l.company_code, l.plan_name, l.key, l.suspended_at ? String(l.suspended_at).slice(0, 10) : '', l.suspended_reason, l.suspended_note]));
    else if (view === 'Expired') downloadCsv('expired-licences.csv', ['Company', 'Company ID', 'Plan', 'Activation key', 'Users used', 'Users limit', 'Projects used', 'Projects limit', 'Storage used GB', 'Storage limit GB', 'Expired on'], rows.map((l) => [l.company_name, l.company_code, l.plan_name, l.key, l.users, l.max_users, l.projects, l.max_projects, l.storage_used_gb, l.storage_gb, l.end_date]));
    else downloadCsv(view === 'Activated' ? 'active-licences.csv' : 'licences.csv', ['Company', 'Company ID', 'Plan', 'Activation key', 'Users used', 'Users limit', 'Projects used', 'Projects limit', 'Storage used GB', 'Storage limit GB', 'Activated on', 'Expiry date', 'Status'], rows.map((l) => [l.company_name, l.company_code, l.plan_name, l.key, l.users, l.max_users, l.projects, l.max_projects, l.storage_used_gb, l.storage_gb, l.activated_at, l.end_date, l.status]));
  };

  const identity = [
    { key: 'company_name', header: 'Company Name', render: (l) => <CompanyCell name={l.company_name} /> },
    { key: 'company_code', header: 'Company ID', render: (l) => <Typography sx={{ fontSize: 12.5 }}>{l.company_code}</Typography> },
    { key: 'plan_name', header: 'Plan', render: (l) => <PlanChip name={l.plan_name} /> },
    { key: 'key', header: 'Activation Key', render: (l) => <CopyKey value={l.key} /> },
  ];
  const usage = [
    { key: 'users', header: 'Users', sub: 'Used / Limit', align: 'center', render: (l) => ofLimit(l.users, l.max_users) },
    { key: 'projects', header: 'Projects', sub: 'Used / Limit', align: 'center', render: (l) => ofLimit(l.projects, l.max_projects) },
    { key: 'storage_used_gb', header: 'Storage', sub: 'Used / Limit', align: 'center', render: (l) => `${l.storage_used_gb} GB / ${l.storage_gb} GB` },
  ];
  const actions = {
    key: 'act', header: 'Actions', align: 'right', render: (l) => (
      <Box sx={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
        <Tooltip title="View details"><IconButton size="small" aria-label="View licence details" onClick={() => setSel(l.id)}><Eye size={17} /></IconButton></Tooltip>
        <Tooltip title="Activation history"><IconButton size="small" aria-label="Activation history" onClick={() => router.push(`/licences/history?company=${l.company}`)}><History size={17} /></IconButton></Tooltip>
        <IconButton size="small" aria-label="Licence actions" onClick={(e) => setMenu({ el: e.currentTarget, row: l })}><MoreVertical size={17} /></IconButton>
      </Box>
    ),
  };
  const statusCol = { key: 'status', header: 'Status', render: (l) => <StatusChip status={l.status === 'Activated' ? 'Active' : l.status} /> };
  const columns = view === 'Suspended'
    ? [...identity, { key: 'suspended_at', header: 'Suspended On', render: (l) => fmtDate(l.suspended_at) }, { key: 'suspended_reason', header: 'Reason', render: (l) => <Tag tone={REASON_TONE[reasonKind(l.suspended_reason)]}>{l.suspended_reason || '—'}</Tag> }, statusCol, actions]
    : view === 'Expired'
      ? [...identity, ...usage, { key: 'end_date', header: 'Expired On', render: (l) => fmtDate(l.end_date) }, { key: 'since', header: 'Expired By', render: (l) => { const d = daysSince(l.end_date); return d === 0 ? 'Today' : `${d} Day${d === 1 ? '' : 's'}`; } }, statusCol, actions]
      : [...identity, ...usage, { key: 'activated_at', header: 'Activated On', render: (l) => fmtDate(l.activated_at) }, { key: 'end_date', header: 'Expiry Date', render: (l) => fmtDate(l.end_date) }, statusCol, actions];

  const headerActions = (
    <>
      <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export (CSV)</Button>
      {view === 'Suspended' && edit && <Button variant="contained" startIcon={<RotateCcw size={16} />} disabled={!byStatus('Suspended').length} onClick={() => setReactivateOpen(true)}>Reactivate Licence</Button>}
      {view === 'Expired' && can('subscriptions', 'edit') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/subscriptions/renewals')}>Assign / Renew Subscription</Button>}
      {view !== 'Suspended' && view !== 'Expired' && can('subscriptions', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/subscriptions/assign')}>Assign Subscription</Button>}
    </>
  );

  const cards = view === 'Activated' ? [
    ['Active Licences', num(kpis.active), Building2, 'green'], ['Total Active Users', num(kpis.users), Users, 'blue'], ['Active Projects', num(kpis.projects), FolderKanban, 'purple'], ['Total Storage Used', storageText(kpis.storage), Database, 'amber'], ['Expiring in 30 Days', num(kpis.expiring), CalendarClock, 'green'],
  ] : view === 'Expired' ? [
    ['Expired Licences', num(kpis.expired), Building2, 'red'], ['Expired in Last 7 Days', num(kpis.exp7), CalendarClock, 'amber'], ['Expired in Last 30 Days', num(kpis.exp30), CalendarClock, 'purple'], ['Access Status', kpis.expired ? <Tag tone="red">Deactivated</Tag> : 'None expired', Lock, 'blue'],
  ] : view === 'Suspended' ? [
    ['Suspended Licences', num(kpis.susp), Building2, 'red', `${num(kpis.payment)} for overdue payment`], ['Suspended (Manual)', num(kpis.manual), PauseCircle, 'amber'], ['Suspended (Policy / Violation)', num(kpis.policy), ShieldX, 'purple'], ['Suspended in Last 7 Days', num(kpis.susp7), CalendarClock, 'blue'],
  ] : [
    ['All Licences', num(kpis.all), KeyRound, 'blue'], ['Active', num(kpis.active), ShieldCheck, 'green'], ['Awaiting Activation', num(kpis.awaiting), Clock, 'amber'], ['Expired / Suspended', num(kpis.expired + kpis.susp), ShieldX, 'red'],
  ];

  const planF = { label: 'Plan', value: plan, onChange: setPlan, options: planOptions };
  const industryF = { label: 'Industry', value: industry, onChange: setIndustry, options: industryOptions };
  const filters = view === 'Suspended' ? [planF, { label: 'Reason', value: reason, onChange: setReason, options: REASON_OPTIONS }, industryF]
    : view === 'Expired' ? [planF, { label: 'Expired', value: expiry, onChange: setExpiry, options: EXPIRED_OPTIONS }, industryF]
      : [planF, { label: 'Status', value: view, onChange: (v) => { setView(v); setSel(null); }, options: STATUS_OPTIONS }, { label: 'Expiry', value: expiry, onChange: setExpiry, options: EXPIRY_OPTIONS }, industryF];

  return (
    <>
      <PageHeader title={title} description={description} icon={HeaderIcon} crumb={title} actions={headerActions} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: `repeat(${cards.length}, 1fr)` }, mb: 2.5 }}>
        {cards.map(([label, value, icon, tone, hint]) => <StatCard key={label} label={label} value={value} hint={hint} icon={icon} tone={tone} loading={loading} />)}
      </Box>
      <FilterBar search={q} onSearch={setQ} placeholder="Search by company name, company ID or licence key…" filters={filters} onReset={reset} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', xl: selected ? '1fr 340px' : '1fr' }, alignItems: 'start' }}>
        <Box sx={{ minWidth: 0 }}>
          <NumberedTable columns={columns} rows={rows} loading={loading} error={error} onRetry={reload} onRowClick={(l) => setSel(l.id)} selectedId={selected?.id} filtered={filtered} noun={view === 'Expired' ? 'expired licences' : view === 'Suspended' ? 'suspended licences' : 'companies'}
            emptyTitle="No licences in this view" emptyDescription="A licence is created automatically when you assign a subscription." />
        </Box>
        {selected && (
          <Panel title={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Building2 size={19} color="#1557D6" />Licence Details</Box>}>
            <InfoRow label="Company Name">{selected.company_name}</InfoRow>
            <InfoRow label="Company ID">{selected.company_code}</InfoRow>
            <InfoRow label="Plan"><PlanChip name={selected.plan_name} /></InfoRow>
            <InfoRow label="Activation Key"><CopyKey value={selected.key} /></InfoRow>
            <InfoRow label="Industry">{selected.industry || '—'}</InfoRow>
            <InfoRow label="Key Type">{selected.key_type}</InfoRow>
            <InfoRow label="Activation Mode">{selected.activation_mode === 'offline' ? 'Offline (grace period)' : 'Online (periodic validation)'}</InfoRow>
            <InfoRow label="Key Validity">{selected.key_valid_until ? `Until ${fmtDate(selected.key_valid_until)}` : 'Follows subscription'}</InfoRow>
            <InfoRow label="Start Date">{fmtDate(selected.start_date)}</InfoRow>
            <InfoRow label="Expiry Date">{fmtDate(selected.end_date)}</InfoRow>
            <InfoRow label="Activated On">{fmtDate(selected.activated_at)}</InfoRow>
            <InfoRow label="Users">{ofLimit(selected.users, selected.max_users)}</InfoRow>
            <InfoRow label="Projects">{ofLimit(selected.projects, selected.max_projects)}</InfoRow>
            <InfoRow label="Storage">{`${selected.storage_used_gb} GB / ${gb(selected.storage_gb)}`}</InfoRow>
            {selected.status === 'Suspended' && <InfoRow label="Suspended On">{fmtDate(selected.suspended_at)}</InfoRow>}
            {selected.suspended_reason && <InfoRow label="Reason"><Tag tone={REASON_TONE[reasonKind(selected.suspended_reason)]}>{selected.suspended_reason}</Tag></InfoRow>}
            {selected.suspended_note && <InfoRow label="Details">{selected.suspended_note}</InfoRow>}
            <InfoRow label="Status"><StatusChip status={selected.status === 'Activated' ? 'Active' : selected.status} /></InfoRow>
            <InfoRow label="Access Status">{selected.status === 'Activated' || selected.status === 'Awaiting activation' ? <Tag tone="green">Allowed</Tag> : <Tag tone="red">Blocked</Tag>}</InfoRow>
            <Box sx={{ display: 'grid', gap: 1, mt: 2 }}>
              {edit && selected.status === 'Suspended' && <Button variant="contained" startIcon={<RotateCcw size={16} />} onClick={() => act.reactivate(selected)}>Reactivate Licence</Button>}
              {edit && selected.status !== 'Suspended' && <Button variant="outlined" color="error" onClick={() => setSuspend(selected)}>Suspend Licence</Button>}
              {can('subscriptions', 'edit') && <Button variant="outlined" onClick={() => router.push(`/subscriptions/renewals?company=${selected.company}`)} sx={{ color: neutral[900], borderColor: neutral[200] }}>Update Subscription</Button>}
              <Button variant="outlined" onClick={() => router.push(`/companies/${selected.company}`)} sx={{ color: neutral[900], borderColor: neutral[200] }}>View Company</Button>
              {(can('usage', 'view') || can('admin', 'view')) && <Button variant="outlined" onClick={() => router.push(can('usage', 'view') ? '/usage/companies' : '/admin/logs')} sx={{ color: neutral[900], borderColor: neutral[200] }}>View Usage &amp; Logs</Button>}
            </Box>
          </Panel>
        )}
      </Box>
      <Menu anchorEl={menu?.el} open={Boolean(menu)} onClose={() => setMenu(null)}>
        {menu && <MenuItem onClick={() => { setSel(menu.row.id); setMenu(null); }}>View details</MenuItem>}
        {menu && <MenuItem onClick={() => { router.push(`/companies/${menu.row.company}`); setMenu(null); }}>View company</MenuItem>}
        {menu && edit && <MenuItem onClick={() => { act.resend(menu.row); setMenu(null); }}>Resend key by email</MenuItem>}
        {menu && edit && menu.row.status !== 'Suspended' && <MenuItem onClick={() => { setSuspend(menu.row); setMenu(null); }}>Suspend licence</MenuItem>}
        {menu && edit && menu.row.status === 'Suspended' && <MenuItem onClick={() => { act.reactivate(menu.row); setMenu(null); }}>Reactivate licence</MenuItem>}
        {menu && edit && <MenuItem sx={{ color: 'error.main' }} onClick={() => { act.regenerate(menu.row); setMenu(null); }}>Generate new key…</MenuItem>}
      </Menu>
      {suspend && <SuspendDialog row={suspend} onClose={() => setSuspend(null)} onDone={() => { setSuspend(null); reload(); }} />}
      {reactivateOpen && <ReactivateDialog suspended={byStatus('Suspended')} onClose={() => setReactivateOpen(false)} onDone={() => { setReactivateOpen(false); reload(); }} />}
    </>
  );
}

export default function LicencesPage() { return <Suspense fallback={null}><Licences /></Suspense>; }
