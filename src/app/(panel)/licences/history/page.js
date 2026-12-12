'use client';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, Typography } from '@mui/material';
import { Activity, BarChart3, Building2, Download, FileText, History, KeyRound, Mail, Pause, Play, Repeat, RefreshCw, XCircle } from 'lucide-react';
import { PageHeader, Panel, StatCard } from '@/components/ui';
import DateRangeField from '@/components/DateRangeField';
import { CopyKey, InfoRow, PlanChip } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { CompanyCell, FilterBar, NumberedTable } from '../_parts';
import { downloadCsv, ofLimit } from '../_lib';

const EVENT_STYLE = {
  Activated: [Play, '#15803D', '#E3F5EA'], Reactivated: [RefreshCw, '#1D4ED8', '#E4EDFD'], Suspended: [Pause, '#C2610C', '#FEEBD6'], Expired: [XCircle, '#DC2626', '#FDE4E4'],
  Generated: [KeyRound, '#1557D6', '#E4EDFD'], Emailed: [Mail, '#6D4BD8', '#EEE9FD'], Renewed: [Repeat, '#15803D', '#E3F5EA'], 'Plan changed': [Repeat, '#6D4BD8', '#EEE9FD'], 'Key regenerated': [KeyRound, '#C2610C', '#FEEBD6'],
};
function EventChip({ type }) {
  const [I, fg, bg] = EVENT_STYLE[type] || [Activity, neutral[700], neutral[100]];
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6, px: 1.1, py: 0.3, borderRadius: '8px', fontSize: 12.5, fontWeight: 500, color: fg, bgcolor: bg, whiteSpace: 'nowrap' }}><I size={14} />{type}</Box>;
}

const TYPES = ['Generated', 'Emailed', 'Activated', 'Reactivated', 'Suspended', 'Renewed', 'Plan changed', 'Key regenerated', 'Expired'];

function History_() {
  const router = useRouter();
  const { can } = useAuth();
  const companyFilter = useSearchParams().get('company') || '';
  const events = useApi('/licence-events');
  const licences = useApi('/licences');
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [plan, setPlan] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sel, setSel] = useState(null);

  const all = useMemo(() => [...(events.data || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))), [events.data]);
  const scoped = useMemo(() => (companyFilter ? all.filter((e) => String(e.company) === companyFilter) : all), [all, companyFilter]);
  const count = (t) => scoped.filter((e) => e.type === t).length;
  const plans = [['all', 'All Plans'], ...[...new Set(all.map((e) => e.plan_name).filter(Boolean))].map((p) => [p, p])];
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return scoped.filter((e) => (!n || [e.company_name, e.company_code, e.key].some((x) => String(x || '').toLowerCase().includes(n)))
      && (type === 'all' || e.type === type) && (plan === 'all' || e.plan_name === plan)
      && (!from || String(e.at).slice(0, 10) >= from) && (!to || String(e.at).slice(0, 10) <= to));
  }, [scoped, q, type, plan, from, to]);
  const filtered = Boolean(q.trim()) || type !== 'all' || plan !== 'all' || Boolean(from || to);
  const reset = () => { setQ(''); setType('all'); setPlan('all'); setFrom(''); setTo(''); };
  const selected = rows.find((e) => e.id === sel) || rows[0] || null;
  const lic = selected ? (licences.data || []).find((l) => l.id === selected.licence) : null;

  const columns = [
    { key: 'company_name', header: 'Company Name', render: (e) => <CompanyCell name={e.company_name} /> },
    { key: 'company_code', header: 'Company ID' },
    { key: 'plan_name', header: 'Plan', render: (e) => <PlanChip name={e.plan_name} /> },
    { key: 'key', header: 'Activation Key', render: (e) => <CopyKey value={e.key} /> },
    { key: 'type', header: 'Event Type', render: (e) => <EventChip type={e.type} /> },
    { key: 'at', header: 'Event Date & Time', render: (e) => fmtDateTime(e.at) },
    { key: 'by', header: 'Performed By' },
    { key: 'note', header: 'Remarks', render: (e) => <Typography variant="body2" sx={{ minWidth: 200, whiteSpace: 'normal' }}>{e.note || '—'}</Typography> },
  ];
  const exportCsv = () => downloadCsv('activation-history.csv', ['Company', 'Company ID', 'Plan', 'Activation key', 'Event', 'Date and time', 'Performed by', 'IP address', 'Remarks'], rows.map((e) => [e.company_name, e.company_code, e.plan_name, e.key, e.type, e.at, e.by, e.ip || '', e.note]));

  return (
    <>
      <PageHeader title="Activation History" description="Complete log of licence activations, reactivations, suspensions and expiry events." icon={History} crumb="Activation History"
        actions={<>
          <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export (CSV)</Button>
          {can('admin', 'view') && <Button variant="outlined" startIcon={<FileText size={16} />} onClick={() => router.push('/admin/logs')} sx={{ bgcolor: '#fff', color: neutral[900] }}>View Logs</Button>}
        </>} />
      {companyFilter && <Typography variant="body2" sx={{ mb: 1.5 }}>Showing events for {scoped[0]?.company_name || 'one company'}. <Button size="small" onClick={() => router.replace('/licences/history')}>Show all</Button></Typography>}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, mb: 2.5 }}>
        <StatCard label="Total Events" value={scoped.length} icon={Activity} tone="green" loading={events.loading} />
        <StatCard label="Activations" value={count('Activated')} icon={Play} tone="blue" loading={events.loading} />
        <StatCard label="Reactivations" value={count('Reactivated')} icon={RefreshCw} tone="purple" loading={events.loading} />
        <StatCard label="Suspensions" value={count('Suspended')} icon={Pause} tone="amber" loading={events.loading} />
        <StatCard label="Expiries" value={count('Expired')} icon={XCircle} tone="red" loading={events.loading} />
      </Box>
      <FilterBar search={q} onSearch={setQ} placeholder="Search by company name, company ID or activation key…" onReset={reset}
        filters={[{ label: 'Event Type', value: type, onChange: setType, options: [['all', 'All'], ...TYPES.map((t) => [t, t])] }, { label: 'Plan', value: plan, onChange: setPlan, options: plans }]}
        extra={<DateRangeField from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} />} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', xl: selected ? '1fr 340px' : '1fr' }, alignItems: 'start' }}>
        <Box sx={{ minWidth: 0 }}>
          <NumberedTable columns={columns} rows={rows} loading={events.loading} error={events.error} onRetry={events.reload} onRowClick={(e) => setSel(e.id)} selectedId={selected?.id} filtered={filtered} noun="activation events" emptyTitle="No events yet" emptyDescription="Events appear when keys are generated, activated, suspended or renewed." />
        </Box>
        {selected && (
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><FileText size={19} color="#1557D6" />Event Details</Box>}>
            <InfoRow label="Company Name">{selected.company_name}</InfoRow>
            <InfoRow label="Company ID">{selected.company_code}</InfoRow>
            <InfoRow label="Activation Key"><CopyKey value={selected.key} /></InfoRow>
            <InfoRow label="Event Type"><EventChip type={selected.type} /></InfoRow>
            <InfoRow label="Date & Time">{fmtDateTime(selected.at)}</InfoRow>
            <InfoRow label="Performed By">{selected.by}</InfoRow>
            <InfoRow label="Plan"><PlanChip name={selected.plan_name} /></InfoRow>
            {lic && <>
              <InfoRow label="Validity">{fmtDate(lic.start_date)} – {fmtDate(lic.end_date)}</InfoRow>
              <InfoRow label="Users / Projects">{lic.users} / {lic.projects}</InfoRow>
              <InfoRow label="Storage">{ofLimit(lic.storage_used_gb, lic.storage_gb, ' GB')}</InfoRow>
            </>}
            <InfoRow label="IP Address">{selected.ip || '—'}</InfoRow>
            <InfoRow label="Device / Server">{selected.device || lic?.bound_hardware || lic?.bound_domain || '—'}</InfoRow>
            <InfoRow label="Remarks">{selected.note}</InfoRow>
            <Box sx={{ display: 'grid', gap: 1, mt: 2 }}>
              <Button variant="outlined" startIcon={<Building2 size={16} />} onClick={() => router.push(`/companies/${selected.company}`)} sx={{ color: neutral[900], borderColor: neutral[200] }}>View Company</Button>
              {can('usage', 'view') && <Button variant="outlined" startIcon={<BarChart3 size={16} />} onClick={() => router.push('/usage/companies')} sx={{ color: neutral[900], borderColor: neutral[200] }}>View Usage Logs</Button>}
              {can('admin', 'view') && <Button variant="outlined" onClick={() => router.push('/admin/logs')} sx={{ color: neutral[900], borderColor: neutral[200] }}>View Full Activity Log</Button>}
            </Box>
          </Panel>
        )}
      </Box>
    </>
  );
}

export default function ActivationHistoryPage() { return <Suspense fallback={null}><History_ /></Suspense>; }
