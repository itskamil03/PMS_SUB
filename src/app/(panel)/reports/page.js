'use client';
import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { AlertTriangle, BadgeIndianRupee, BarChart3, CalendarClock, CheckCircle2, CircleDollarSign, Clock, FileText, Repeat, Wallet } from 'lucide-react';
import { ErrorState, PageHeader, Panel, StatCard } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { inr } from '@/lib/format';
import { BarsChart, Donut, NoAccess, ReportLink } from './_parts';
import { STATUS_COLOR, countBy, lastMonthsRange, monthKey, monthLabel, monthRange, monthlyPrice, sum, useReportData } from './_lib';

export default function ReportsDashboard() {
  const { can } = useAuth();
  const subs = can('subscriptions', 'view'); const lic = can('licences', 'view'); const bill = can('billing', 'view');
  const { data, loading, error, reload } = useReportData(['plans', 'subscriptions', 'licences', 'invoices', 'payments'], can);
  const d = useMemo(() => {
    const planById = Object.fromEntries(data.plans.map((p) => [p.id, p]));
    const count = (s) => data.subscriptions.filter((x) => x.status === s).length;
    const live = data.subscriptions.filter((x) => x.status === 'Active' || x.status === 'Expiring');
    const mrr = sum(live, (x) => monthlyPrice(planById[x.plan]));
    const invoiced = sum(data.invoices, (i) => i.total); const collected = sum(data.invoices, (i) => i.paid);
    const { from, to } = lastMonthsRange(6);
    const months = monthRange(from, to).map((k) => ({ key: k, label: monthLabel(k), invoiced: 0, collected: 0 }));
    const at = Object.fromEntries(months.map((m) => [m.key, m]));
    for (const i of data.invoices) { const m = at[monthKey(i.issue_date)]; if (m) m.invoiced += i.total; }
    for (const p of data.payments) { const m = at[monthKey(p.date)]; if (m && p.status === 'Received') m.collected += p.amount; }
    return {
      active: count('Active'), expiring: count('Expiring'), expired: count('Expired'), mrr, arr: mrr * 12, invoiced, collected,
      outstanding: sum(data.invoices, (i) => i.balance), overdue: sum(data.invoices.filter((i) => i.status === 'Overdue'), (i) => i.balance),
      months, subStatus: countBy(data.subscriptions, (x) => x.status).map((x) => ({ ...x, color: STATUS_COLOR[x.name] })),
      byPlan: countBy(data.subscriptions, (x) => x.plan_name).map((x) => ({ label: x.name, subscriptions: x.value })),
      licStatus: countBy(data.licences, (x) => x.status).map((x) => ({ ...x, color: STATUS_COLOR[x.name] })),
    };
  }, [data]);

  if (!subs && !lic && !bill) return (<><PageHeader title="Reports Dashboard" icon={BarChart3} /><NoAccess what="reports" /></>);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Reports Dashboard" description="A live summary of subscriptions, revenue and licences, calculated from the data in the system." icon={BarChart3} />
      {subs && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, mb: 2 }}>
          <StatCard label="Active Subscriptions" value={d.active} icon={CheckCircle2} tone="green" loading={loading} />
          <StatCard label="Expiring Soon" value={d.expiring} icon={Clock} tone="amber" loading={loading} />
          <StatCard label="Expired" value={d.expired} icon={AlertTriangle} tone="red" loading={loading} />
          <StatCard label="Monthly Recurring Revenue" value={inr(Math.round(d.mrr))} hint="Plan prices of active subscriptions" icon={Repeat} tone="blue" loading={loading} />
          <StatCard label="Annual Recurring Revenue" value={inr(Math.round(d.arr))} hint="MRR x 12" icon={CalendarClock} tone="purple" loading={loading} />
        </Box>
      )}
      {bill && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
          <StatCard label="Total Invoiced" value={inr(d.invoiced)} icon={FileText} tone="blue" loading={loading} />
          <StatCard label="Collected" value={inr(d.collected)} icon={Wallet} tone="green" loading={loading} />
          <StatCard label="Outstanding" value={inr(d.outstanding)} icon={CircleDollarSign} tone="amber" loading={loading} />
          <StatCard label="Overdue" value={inr(d.overdue)} icon={BadgeIndianRupee} tone="red" loading={loading} />
        </Box>
      )}
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, mb: 3 }}>
        {subs && <Panel title="Subscriptions by Status"><Donut data={d.subStatus} /></Panel>}
        {subs && <Panel title="Subscriptions by Plan"><BarsChart data={d.byPlan} series={[{ key: 'subscriptions', label: 'Subscriptions' }]} /></Panel>}
        {bill && <Panel title="Invoiced vs Collected" description="Last 6 months"><BarsChart money data={d.months} series={[{ key: 'invoiced', label: 'Invoiced', color: '#1557D6' }, { key: 'collected', label: 'Collected', color: '#12A150' }]} /></Panel>}
        {lic && <Panel title="Licences by Status"><Donut data={d.licStatus} /></Panel>}
      </Box>
      <Typography sx={{ fontWeight: 600, mb: 1.5 }}>Detailed reports</Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        <ReportLink href="/reports/subscriptions" title="Subscription Report" text="Plans, statuses, new vs renewed, expiring" />
        <ReportLink href="/reports/revenue" title="Revenue Report" text="Invoiced vs collected, aging, top companies" />
        <ReportLink href="/reports/licences" title="Licence Report" text="Status, activations, key types, suspensions" />
      </Box>
    </>
  );
}
