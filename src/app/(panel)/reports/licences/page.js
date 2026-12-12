'use client';
import { useMemo, useState } from 'react';
import { Box } from '@mui/material';
import { CheckCircle2, Clock, KeyRound, PauseCircle } from 'lucide-react';
import { ErrorState, PageHeader, Panel, StatCard, StatusChip } from '@/components/ui';
import { PlanChip } from '@/components/common';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { BarsChart, Donut, FilterBar, NoAccess, PartialNote, ReportTable, dateField, selectField } from '../_parts';
import { STATUS_COLOR, countBy, inRange, lastMonthsRange, monthKey, monthLabel, monthRange, useReportData } from '../_lib';

const STATUSES = ['Activated', 'Awaiting activation', 'Suspended', 'Expired'];
const init = () => ({ ...lastMonthsRange(12), plan: '', status: '', type: '' });

export default function LicenceReport() {
  const { can } = useAuth();
  const allowed = can('licences', 'view');
  const { data, loading, error, reload } = useReportData(['licences', 'events'], can);
  const [f, setF] = useState(init);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const plans = useMemo(() => [...new Set(data.licences.map((l) => l.plan_name).filter(Boolean))].sort(), [data.licences]);
  const types = useMemo(() => [...new Set(data.licences.map((l) => l.key_type).filter(Boolean))].sort(), [data.licences]);

  const r = useMemo(() => {
    const rows = data.licences.filter((l) => inRange(l.key_issued_at || l.created_at, f.from, f.to) && (!f.plan || l.plan_name === f.plan) && (!f.status || l.status === f.status) && (!f.type || l.key_type === f.type));
    const ids = new Set(rows.map((l) => l.id));
    const fb = lastMonthsRange(12);
    const months = monthRange(f.from, f.to, monthRange(fb.from, fb.to)).map((k) => ({ key: k, label: monthLabel(k), activated: 0, generated: 0 }));
    const at = Object.fromEntries(months.map((m) => [m.key, m]));
    for (const e of data.events) { if (!ids.has(e.licence)) continue; const m = at[monthKey(e.at)]; if (!m) continue; if (e.type === 'Activated') m.activated += 1; else if (e.type === 'Generated') m.generated += 1; }
    return {
      rows, months, suspended: rows.filter((l) => l.status === 'Suspended'),
      statusCounts: countBy(rows, (l) => l.status).map((x) => ({ ...x, color: STATUS_COLOR[x.name] })),
      typeCounts: countBy(rows, (l) => l.key_type).map((x) => ({ label: x.name, licences: x.value })),
    };
  }, [data, f]);
  const n = (s) => r.rows.filter((x) => x.status === s).length;

  if (!allowed) return (<><PageHeader title="Licence Report" icon={KeyRound} /><NoAccess what="licence reports" /></>);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Licence Report" description="Licences by status and key type, activations over time and suspensions." icon={KeyRound} />
      <FilterBar onReset={() => setF(init())}>
        {dateField('Key issued from', f.from, set('from'))}
        {dateField('Key issued to', f.to, set('to'))}
        {selectField('Plan', f.plan, set('plan'), plans, 'All Plans')}
        {selectField('Status', f.status, set('status'), STATUSES, 'All Statuses')}
        {selectField('Key Type', f.type, set('type'), types, 'All Key Types')}
      </FilterBar>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
        <StatCard label="Activated" value={n('Activated')} icon={CheckCircle2} tone="green" loading={loading} />
        <StatCard label="Awaiting Activation" value={n('Awaiting activation')} icon={Clock} tone="blue" loading={loading} />
        <StatCard label="Suspended" value={n('Suspended')} icon={PauseCircle} tone="purple" loading={loading} />
        <StatCard label="Expired" value={n('Expired')} icon={KeyRound} tone="red" loading={loading} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, mb: 3 }}>
        <Panel title="Licences by Status"><Donut data={r.statusCounts} /></Panel>
        <Panel title="Key Type Breakdown"><BarsChart data={r.typeCounts} series={[{ key: 'licences', label: 'Licences' }]} /></Panel>
      </Box>
      <Panel title="Activations Over Time" description="Activations and key generations per month, from the licence activity log" sx={{ mb: 3 }}>
        {can('licences', 'view') && data.events.length === 0 && !loading && <PartialNote>No licence events are recorded yet.</PartialNote>}
        <BarsChart data={r.months} series={[{ key: 'generated', label: 'Keys generated', color: '#1557D6' }, { key: 'activated', label: 'Activated', color: '#12A150' }]} />
      </Panel>
      <ReportTable title="Suspended Licences" description="With the reason given when suspended" filename="suspended-licences.csv" rows={r.suspended} emptyText="No suspended licences in this selection."
        columns={[
          { key: 'company_name', label: 'Company' }, { key: 'plan_name', label: 'Plan', render: (x) => <PlanChip name={x.plan_name} /> }, { key: 'key', label: 'Key' },
          { key: 'suspended_reason', label: 'Reason' }, { key: 'suspended_note', label: 'Note' },
          { key: 'suspended_at', label: 'Suspended On', render: (x) => fmtDateTime(x.suspended_at), csv: (x) => x.suspended_at || '' },
        ]} />
      <ReportTable title="All Licences" description={`${r.rows.length} matching the filters`} filename="licence-report.csv" rows={r.rows}
        columns={[
          { key: 'company_name', label: 'Company' }, { key: 'plan_name', label: 'Plan', render: (x) => <PlanChip name={x.plan_name} /> }, { key: 'key', label: 'Key' }, { key: 'key_type', label: 'Key Type' },
          { key: 'status', label: 'Status', render: (x) => <StatusChip status={x.status} /> },
          { key: 'activations', label: 'Activations', align: 'right', render: (x) => `${x.activations} / ${x.activation_limit}`, csv: (x) => `${x.activations}/${x.activation_limit}` },
          { key: 'activated_at', label: 'Activated', render: (x) => fmtDate(x.activated_at), csv: (x) => x.activated_at || '' },
          { key: 'end_date', label: 'Valid Until', render: (x) => fmtDate(x.end_date), csv: (x) => x.end_date },
        ]} />
    </>
  );
}
