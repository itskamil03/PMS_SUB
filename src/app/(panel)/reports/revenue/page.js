'use client';
import { useMemo, useState } from 'react';
import { Box } from '@mui/material';
import { BadgeIndianRupee, CircleDollarSign, FileText, Wallet } from 'lucide-react';
import { ErrorState, PageHeader, Panel, StatCard, StatusChip } from '@/components/ui';
import { PlanChip } from '@/components/common';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate, inr } from '@/lib/format';
import { BarsChart, Donut, FilterBar, NoAccess, ReportTable, dateField, selectField } from '../_parts';
import { daysPast, inRange, lastMonthsRange, monthKey, monthLabel, monthRange, sum, useReportData } from '../_lib';

const BUCKETS = [['Not yet due', (d) => d <= 0], ['1-30 days overdue', (d) => d >= 1 && d <= 30], ['31-60 days overdue', (d) => d >= 31 && d <= 60], ['61-90 days overdue', (d) => d >= 61 && d <= 90], ['Over 90 days overdue', (d) => d > 90]];
const init = () => ({ ...lastMonthsRange(12), plan: '', mode: '' });
const money = { align: 'right' };

export default function RevenueReport() {
  const { can } = useAuth();
  const allowed = can('billing', 'view');
  const { data, loading, error, reload } = useReportData(['invoices', 'payments'], can);
  const [f, setF] = useState(init);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const plans = useMemo(() => [...new Set(data.invoices.map((i) => i.plan_name).filter(Boolean))].sort(), [data.invoices]);
  const modes = useMemo(() => [...new Set(data.payments.map((p) => p.mode).filter(Boolean))].sort(), [data.payments]);

  const r = useMemo(() => {
    const planOf = Object.fromEntries(data.invoices.map((i) => [i.id, i.plan_name]));
    const invs = data.invoices.filter((i) => inRange(i.issue_date, f.from, f.to) && (!f.plan || i.plan_name === f.plan));
    const pays = data.payments.filter((p) => p.status === 'Received' && inRange(p.date, f.from, f.to) && (!f.plan || planOf[p.invoice] === f.plan) && (!f.mode || p.mode === f.mode));
    const fb = lastMonthsRange(12);
    const months = monthRange(f.from, f.to, monthRange(fb.from, fb.to)).map((k) => ({ key: k, label: monthLabel(k), invoiced: 0, collected: 0 }));
    const at = Object.fromEntries(months.map((m) => [m.key, m]));
    for (const i of invs) { const m = at[monthKey(i.issue_date)]; if (m) m.invoiced += i.total; }
    for (const p of pays) { const m = at[monthKey(p.date)]; if (m) m.collected += p.amount; }
    const open = invs.filter((i) => i.balance > 0);
    const planRows = [...new Set(invs.map((i) => i.plan_name || 'No plan'))].sort().map((p) => {
      const mine = invs.filter((i) => (i.plan_name || 'No plan') === p);
      return { id: p, plan: p, invoices: mine.length, invoiced: sum(mine, (i) => i.total), collected: sum(mine, (i) => i.paid), outstanding: sum(mine, (i) => i.balance) };
    });
    const modeRows = [...new Set(pays.map((p) => p.mode))].sort().map((m) => ({ id: m, mode: m, payments: pays.filter((p) => p.mode === m).length, amount: sum(pays.filter((p) => p.mode === m), (p) => p.amount) }));
    const aging = BUCKETS.map(([label, test]) => { const mine = open.filter((i) => test(daysPast(i.due_date))); return { id: label, label, invoices: mine.length, amount: sum(mine, (i) => i.balance) }; });
    const companies = [...new Set(invs.map((i) => i.company_name))].map((name) => {
      const mine = invs.filter((i) => i.company_name === name);
      return { id: name, company: name, invoiced: sum(mine, (i) => i.total), collected: sum(mine, (i) => i.paid), outstanding: sum(mine, (i) => i.balance) };
    }).sort((a, b) => b.invoiced - a.invoiced).slice(0, 10);
    return {
      invs, pays, months, planRows, modeRows, aging, companies,
      open: [...open].sort((a, b) => daysPast(b.due_date) - daysPast(a.due_date)),
      overdue: sum(open.filter((i) => daysPast(i.due_date) > 0), (i) => i.balance),
    };
  }, [data, f]);

  if (!allowed) return (<><PageHeader title="Revenue Report" icon={BadgeIndianRupee} /><NoAccess what="revenue reports" /></>);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const tot = (k) => inr(sum(r.planRows, (x) => x[k]));
  return (
    <>
      <PageHeader title="Revenue Report" description="Invoiced vs collected, outstanding aging and top companies. Dates are invoice issue dates and payment dates." icon={BadgeIndianRupee} />
      <FilterBar onReset={() => setF(init())}>
        {dateField('From', f.from, set('from'))}
        {dateField('To', f.to, set('to'))}
        {selectField('Plan', f.plan, set('plan'), plans, 'All Plans')}
        {selectField('Payment Mode', f.mode, set('mode'), modes, 'All Modes')}
      </FilterBar>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
        <StatCard label="Invoiced" value={inr(sum(r.invs, (i) => i.total))} hint={`${r.invs.length} invoices`} icon={FileText} tone="blue" loading={loading} />
        <StatCard label="Collected" value={inr(sum(r.pays, (p) => p.amount))} hint={`${r.pays.length} payments received`} icon={Wallet} tone="green" loading={loading} />
        <StatCard label="Outstanding" value={inr(sum(r.open, (i) => i.balance))} hint={`${r.open.length} open invoices`} icon={CircleDollarSign} tone="amber" loading={loading} />
        <StatCard label="Overdue" value={inr(r.overdue)} icon={BadgeIndianRupee} tone="red" loading={loading} />
      </Box>
      <Panel title="Invoiced vs Collected by Month" sx={{ mb: 3 }}>
        <BarsChart money data={r.months} series={[{ key: 'invoiced', label: 'Invoiced', color: '#1557D6' }, { key: 'collected', label: 'Collected', color: '#12A150' }]} />
      </Panel>
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, mb: 3 }}>
        <Panel title="Collected by Payment Mode"><Donut money data={r.modeRows.map((m) => ({ name: m.mode, value: m.amount }))} /></Panel>
        <Panel title="Outstanding Aging" description="Unpaid balance by days past the due date"><BarsChart money data={r.aging} series={[{ key: 'amount', label: 'Outstanding', color: '#E8A317' }]} /></Panel>
      </Box>
      <ReportTable title="Revenue by Plan" filename="revenue-by-plan.csv" rows={r.planRows}
        footer={{ invoices: String(sum(r.planRows, (x) => x.invoices)), invoiced: tot('invoiced'), collected: tot('collected'), outstanding: tot('outstanding') }}
        columns={[{ key: 'plan', label: 'Plan', render: (x) => <PlanChip name={x.plan} /> }, { key: 'invoices', label: 'Invoices', ...money }, { key: 'invoiced', label: 'Invoiced', ...money, render: (x) => inr(x.invoiced) }, { key: 'collected', label: 'Collected', ...money, render: (x) => inr(x.collected) }, { key: 'outstanding', label: 'Outstanding', ...money, render: (x) => inr(x.outstanding) }]} />
      <ReportTable title="Collected by Payment Mode" filename="revenue-by-payment-mode.csv" rows={r.modeRows}
        columns={[{ key: 'mode', label: 'Mode' }, { key: 'payments', label: 'Payments', ...money }, { key: 'amount', label: 'Amount', ...money, render: (x) => inr(x.amount) }]} />
      <ReportTable title="Outstanding Aging" filename="outstanding-aging.csv" rows={r.aging} pageSize={5}
        columns={[{ key: 'label', label: 'Bucket' }, { key: 'invoices', label: 'Invoices', ...money }, { key: 'amount', label: 'Balance', ...money, render: (x) => inr(x.amount) }]} />
      <ReportTable title="Top Companies" description="Top 10 by amount invoiced" filename="top-companies.csv" rows={r.companies}
        columns={[{ key: 'company', label: 'Company' }, { key: 'invoiced', label: 'Invoiced', ...money, render: (x) => inr(x.invoiced) }, { key: 'collected', label: 'Collected', ...money, render: (x) => inr(x.collected) }, { key: 'outstanding', label: 'Outstanding', ...money, render: (x) => inr(x.outstanding) }]} />
      <ReportTable title="Open Invoices" description="Invoices with a balance due, oldest due date first" filename="open-invoices.csv" rows={r.open} emptyText="No unpaid invoices in this selection."
        columns={[
          { key: 'number', label: 'Invoice' }, { key: 'company_name', label: 'Company' }, { key: 'due_date', label: 'Due', render: (x) => fmtDate(x.due_date), csv: (x) => x.due_date },
          { key: 'total', label: 'Total', ...money, render: (x) => inr(x.total), csv: (x) => x.total }, { key: 'balance', label: 'Balance', ...money, render: (x) => inr(x.balance), csv: (x) => x.balance },
          { key: 'days', label: 'Days Overdue', ...money, render: (x) => Math.max(0, daysPast(x.due_date)), csv: (x) => Math.max(0, daysPast(x.due_date)) },
          { key: 'status', label: 'Status', render: (x) => <StatusChip status={x.status} /> },
        ]} />
    </>
  );
}
