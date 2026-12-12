'use client';
import { useMemo, useState } from 'react';
import { Box } from '@mui/material';
import { CalendarClock, CheckCircle2, Clock, Layers, AlertTriangle } from 'lucide-react';
import { ErrorState, PageHeader, Panel, StatCard, StatusChip } from '@/components/ui';
import { PlanChip } from '@/components/common';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate } from '@/lib/format';
import { BarsChart, Donut, FilterBar, NoAccess, PartialNote, ReportTable, dateField, selectField } from '../_parts';
import { STATUS_COLOR, countBy, inRange, lastMonthsRange, monthKey, monthLabel, monthRange, useReportData } from '../_lib';

const STATUSES = ['Active', 'Expiring', 'Expired', 'Suspended'];
const init = () => ({ ...lastMonthsRange(12), plan: '', status: '' });

export default function SubscriptionReport() {
  const { can } = useAuth();
  const allowed = can('subscriptions', 'view');
  const { data, loading, error, reload } = useReportData(['subscriptions', 'events'], can);
  const [f, setF] = useState(init);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const plans = useMemo(() => [...new Set(data.subscriptions.map((s) => s.plan_name).filter(Boolean))].sort(), [data.subscriptions]);

  const r = useMemo(() => {
    const byPlan = data.subscriptions.filter((s) => !f.plan || s.plan_name === f.plan);
    const rows = byPlan.filter((s) => inRange(s.start_date, f.from, f.to) && (!f.status || s.status === f.status)).sort((a, b) => a.end_date.localeCompare(b.end_date));
    const months = monthRange(f.from, f.to, monthRange(lastMonthsRange(12).from, lastMonthsRange(12).to)).map((k) => ({ key: k, label: monthLabel(k), new: 0, renewed: 0 }));
    const at = Object.fromEntries(months.map((m) => [m.key, m]));
    for (const s of byPlan) { const m = at[monthKey(s.start_date)]; if (m) m.new += 1; }
    for (const e of data.events) { if (e.type !== 'Renewed' && e.type !== 'Plan changed') continue; if (f.plan && e.plan_name !== f.plan) continue; const m = at[monthKey(e.at)]; if (m) m.renewed += 1; }
    const matrix = [...new Set(rows.map((s) => s.plan_name))].sort().map((p) => {
      const mine = rows.filter((s) => s.plan_name === p);
      return { id: p, plan: p, ...Object.fromEntries(STATUSES.map((st) => [st, mine.filter((s) => s.status === st).length])), total: mine.length };
    });
    const expiring = byPlan.filter((s) => s.status === 'Expiring').sort((a, b) => a.days_left - b.days_left);
    return { rows, months, matrix, expiring, statusCounts: countBy(rows, (s) => s.status).map((x) => ({ ...x, color: STATUS_COLOR[x.name] })), planCounts: countBy(rows, (s) => s.plan_name).map((x) => ({ label: x.name, subscriptions: x.value })) };
  }, [data, f]);
  const n = (s) => r.rows.filter((x) => x.status === s).length;
  const reset = () => setF(init());

  if (!allowed) return (<><PageHeader title="Subscription Report" icon={Layers} /><NoAccess what="subscription reports" /></>);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Subscription Report" description="Subscriptions by plan and status, new vs renewed, and what is expiring." icon={Layers} />
      <FilterBar onReset={reset}>
        {dateField('Started from', f.from, set('from'))}
        {dateField('Started to', f.to, set('to'))}
        {selectField('Plan', f.plan, set('plan'), plans, 'All Plans')}
        {selectField('Status', f.status, set('status'), STATUSES, 'All Statuses')}
      </FilterBar>
      {!can('licences', 'view') && <PartialNote>Renewals are read from licence events, which your role cannot view, so the chart shows new subscriptions only.</PartialNote>}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
        <StatCard label="Active" value={n('Active')} icon={CheckCircle2} tone="green" loading={loading} />
        <StatCard label="Expiring Soon" value={n('Expiring')} icon={Clock} tone="amber" loading={loading} />
        <StatCard label="Expired" value={n('Expired')} icon={AlertTriangle} tone="red" loading={loading} />
        <StatCard label="Suspended" value={n('Suspended')} icon={CalendarClock} tone="purple" loading={loading} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, mb: 3 }}>
        <Panel title="By Status" description="Subscriptions in the filtered list"><Donut data={r.statusCounts} /></Panel>
        <Panel title="By Plan"><BarsChart data={r.planCounts} series={[{ key: 'subscriptions', label: 'Subscriptions' }]} /></Panel>
      </Box>
      <Panel title="New vs Renewed by Month" description="New = subscriptions that started in the month; renewed = renewals and plan changes" sx={{ mb: 3 }}>
        <BarsChart data={r.months} series={[{ key: 'new', label: 'New', color: '#1557D6' }, { key: 'renewed', label: 'Renewed', color: '#12A150' }]} />
      </Panel>
      <ReportTable title="Subscriptions by Plan and Status" filename="subscriptions-by-plan-status.csv" rows={r.matrix}
        columns={[{ key: 'plan', label: 'Plan', render: (x) => <PlanChip name={x.plan} /> }, ...STATUSES.map((s) => ({ key: s, label: s, align: 'right' })), { key: 'total', label: 'Total', align: 'right' }]} />
      <ReportTable title="Expiring Soon" description="Running subscriptions close to their end date (plan filter applies)" filename="expiring-subscriptions.csv" rows={r.expiring} emptyText="No subscription is expiring soon."
        columns={[{ key: 'company_name', label: 'Company' }, { key: 'plan_name', label: 'Plan', render: (x) => <PlanChip name={x.plan_name} /> }, { key: 'end_date', label: 'Valid Until', render: (x) => fmtDate(x.end_date), csv: (x) => x.end_date }, { key: 'days_left', label: 'Days Left', align: 'right' }]} />
      <ReportTable title="All Subscriptions" description={`${r.rows.length} matching the filters`} filename="subscription-report.csv" rows={r.rows}
        columns={[
          { key: 'company_name', label: 'Company' }, { key: 'company_code', label: 'Code' }, { key: 'plan_name', label: 'Plan', render: (x) => <PlanChip name={x.plan_name} /> },
          { key: 'status', label: 'Status', render: (x) => <StatusChip status={x.status} /> },
          { key: 'start_date', label: 'Start', render: (x) => fmtDate(x.start_date), csv: (x) => x.start_date }, { key: 'end_date', label: 'End', render: (x) => fmtDate(x.end_date), csv: (x) => x.end_date },
          { key: 'days_left', label: 'Days Left', align: 'right' }, { key: 'max_users', label: 'User Limit', align: 'right' },
        ]} />
    </>
  );
}
