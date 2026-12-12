'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import { ArrowRight, BarChart3, BellRing, CalendarDays, CreditCard, Download, FileText, Layers, Plus, ReceiptText, Settings, Wallet, Zap, Banknote, Clock } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { ErrorState, PageHeader, Panel, StatCard } from '@/components/ui';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { PlanChip } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { fmtDate, inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { RowActions } from './_actions';
import { StatusBadge } from './_list';
import { downloadCsv, fiscalYear, inRange, monthKey, printInvoice, useBillingContext } from './_lib';

const lakh = (v) => (v >= 10000000 ? `₹${+(v / 10000000).toFixed(1)}Cr` : v >= 100000 ? `₹${+(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`);
const STATUS_COLORS = { Paid: '#16A34A', Partial: '#1557D6', Pending: '#F59E0B', Overdue: '#DC2626' };
const delta = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);
const hint = (d, goodWhenUp = true) => (d === null ? { hint: undefined } : { hint: `${d >= 0 ? '↑ +' : '↓ '}${d}% vs prev. period`, hintTone: (d >= 0) === goodWhenUp ? 'success' : 'danger' });

export default function BillingDashboardPage() {
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [reminding, setReminding] = useState(false);
  const invoices = useApi('/invoices');
  const payments = useApi('/payments');
  const companies = useApi('/companies');
  const { platform, cfg, gstin } = useBillingContext();
  const [period, setPeriod] = useState('fy');

  const fy = useMemo(() => fiscalYear(cfg.fiscal_year_start, 0), [cfg.fiscal_year_start]);
  const prevFy = useMemo(() => fiscalYear(cfg.fiscal_year_start, -1), [cfg.fiscal_year_start]);
  const range = period === 'fy' ? fy : period === 'lfy' ? prevFy : { from: '', to: '' };
  const prevRange = period === 'fy' ? prevFy : period === 'lfy' ? fiscalYear(cfg.fiscal_year_start, -2) : null;

  const calc = (r, inv, pay) => {
    const list = inv.filter((i) => !r.from || inRange(i.issue_date, r.from, r.to));
    return {
      list,
      billed: list.reduce((a, i) => a + i.total, 0),
      received: pay.filter((p) => p.status === 'Received' && (!r.from || inRange(p.date, r.from, r.to))).reduce((a, p) => a + p.amount, 0),
      pending: list.reduce((a, i) => a + i.balance, 0),
    };
  };
  const invList = useMemo(() => invoices.data || [], [invoices.data]);
  const payList = useMemo(() => payments.data || [], [payments.data]);
  const cur = useMemo(() => calc(range, invList, payList), [range.from, range.to, invList, payList]); // eslint-disable-line react-hooks/exhaustive-deps
  const prev = useMemo(() => (prevRange ? calc(prevRange, invList, payList) : null), [prevRange?.from, prevRange?.to, invList, payList]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = useMemo(() => cur.list.reduce((m, i) => ({ ...m, [i.status]: (m[i.status] || 0) + 1 }), { Paid: 0, Partial: 0, Pending: 0, Overdue: 0 }), [cur.list]);
  const trend = useMemo(() => {
    const start = range.from ? new Date(`${range.from}T00:00:00`) : (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11); return d; })();
    const out = [];
    for (let k = 0; k < 12; k += 1) {
      const d = new Date(start.getFullYear(), start.getMonth() + k, 1);
      out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, month: `${d.toLocaleDateString('en-IN', { month: 'short' })} ${String(d.getFullYear()).slice(2)}`, Billed: 0, Received: 0 });
    }
    invList.forEach((i) => { const m = out.find((x) => x.key === monthKey(i.issue_date)); if (m) m.Billed += i.total; });
    payList.filter((p) => p.status === 'Received').forEach((p) => { const m = out.find((x) => x.key === monthKey(p.date)); if (m) m.Received += p.amount; });
    return out;
  }, [invList, payList, range.from]);
  const recent = useMemo(() => [...cur.list].sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)) || b.id - a.id).slice(0, 8), [cur.list]);
  const companyOf = (id) => (companies.data || []).find((c) => c.id === id);
  const loading = invoices.loading || payments.loading;
  const donut = ['Paid', 'Partial', 'Pending', 'Overdue'].map((k) => ({ name: k, value: count[k] })).filter((d) => d.value > 0);

  const overdue = useMemo(() => invList.filter((i) => i.status === 'Overdue'), [invList]);
  const remindAll = async () => {
    if (!(await confirm({ title: 'Send payment reminders?', message: `A reminder email will be sent to ${overdue.length} company${overdue.length === 1 ? '' : 'ies'} with an overdue invoice (${overdue.map((i) => i.number).join(', ')}).`, confirmLabel: 'Send reminders' }))) return;
    setReminding(true);
    let sent = 0; const failed = [];
    for (const i of overdue) { try { await api.post(`/invoices/${i.id}/remind`); sent += 1; } catch (e) { failed.push(`${i.number}: ${getErrorMessage(e)}`); } }
    setReminding(false);
    if (sent) toast.success(`${sent} payment reminder${sent === 1 ? '' : 's'} sent`);
    if (failed.length) toast.error(`Not sent: ${failed.slice(0, 2).join('; ')}${failed.length > 2 ? ` and ${failed.length - 2} more` : ''}`);
    invoices.reload();
  };
  const statement = () => downloadCsv('billing-statement.csv', ['Invoice', 'Company', 'Plan', 'Issued', 'Due', 'Amount', 'Paid', 'Balance', 'Status'], cur.list.map((i) => [i.number, i.company_name, i.plan_name, i.issue_date, i.due_date, i.total, i.paid, i.balance, i.status]));
  const periodLabel = period === 'fy' ? `This Financial Year (${fy.label})` : period === 'lfy' ? `Last Financial Year (${prevFy.label})` : 'All time';

  if (invoices.error) return <ErrorState message={invoices.error} onRetry={invoices.reload} />;
  return (
    <>
      <PageHeader title="Billing & Payments" description="Complete overview of your subscription billing, payments and revenue." icon={CreditCard}
        actions={<TextField select size="small" value={period} onChange={(e) => setPeriod(e.target.value)} sx={{ minWidth: 290, bgcolor: '#fff' }} slotProps={{ input: { startAdornment: <CalendarDays size={16} style={{ marginRight: 8 }} /> } }}>
          <MenuItem value="fy">This Financial Year ({fy.label})</MenuItem><MenuItem value="lfy">Last Financial Year ({prevFy.label})</MenuItem><MenuItem value="all">All time</MenuItem>
        </TextField>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 300px' }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
            <StatCard label="Total Billed" value={inr(cur.billed)} icon={Wallet} tone="green" loading={loading} {...(prev ? hint(delta(cur.billed, prev.billed)) : {})} />
            <StatCard label="Total Received" value={inr(cur.received)} icon={Banknote} tone="blue" loading={loading} {...(prev ? hint(delta(cur.received, prev.received)) : {})} />
            <StatCard label="Pending Amount" value={inr(cur.pending)} icon={Clock} tone="amber" loading={loading} {...(prev ? hint(delta(cur.pending, prev.pending), false) : {})} />
            <StatCard label="Invoices Generated" value={cur.list.length} icon={ReceiptText} tone="purple" loading={loading} {...(prev ? hint(delta(cur.list.length, prev.list.length)) : {})} />
          </Box>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 2fr) minmax(0, 1fr)' } }}>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><BarChart3 size={18} color="#1557D6" />Billing &amp; Collection Trend</Box>} actions={<Box sx={{ display: 'flex', gap: 1.5, fontSize: 12, color: neutral[700] }}>{[['Billed Amount', '#1557D6'], ['Received Amount', '#16A34A']].map(([t, c]) => <Box key={t} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}><Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: c }} />{t}</Box>)}</Box>}>
              <Box sx={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trend} margin={{ left: 4, right: 8, top: 8 }}>
                    <CartesianGrid vertical={false} stroke={neutral[100]} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} width={52} tickFormatter={lakh} />
                    <RTooltip formatter={(v) => inr(v)} cursor={{ fill: neutral[25] }} />
                    <Bar dataKey="Billed" name="Billed Amount" fill="#1557D6" radius={[3, 3, 0, 0]} maxBarSize={18} />
                    <Bar dataKey="Received" name="Received Amount" fill="#16A34A" radius={[3, 3, 0, 0]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </Panel>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Layers size={18} color="#1557D6" />Payment Status</Box>}>
              {cur.list.length === 0 ? <Typography variant="body2" sx={{ color: neutral[500], py: 4, textAlign: 'center' }}>No invoices in this period.</Typography> : (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Box sx={{ position: 'relative', width: 150, height: 150, flexShrink: 0 }}>
                    <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={donut} dataKey="value" innerRadius={48} outerRadius={70} paddingAngle={2} stroke="none">{donut.map((d) => <Cell key={d.name} fill={STATUS_COLORS[d.name]} />)}</Pie></PieChart></ResponsiveContainer>
                    <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', pointerEvents: 'none' }}><Box><Typography sx={{ fontSize: 18, fontWeight: 600, lineHeight: 1 }}>{cur.list.length}</Typography><Typography sx={{ fontSize: 12, color: neutral[600] }}>Invoices</Typography></Box></Box>
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 120 }}>
                    {['Paid', 'Partial', 'Pending', 'Overdue'].map((k) => (
                      <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.5, fontSize: 12.5 }}>
                        <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: STATUS_COLORS[k] }} />{k}<Box sx={{ ml: 'auto', color: neutral[700] }}>{count[k]} ({cur.list.length ? Math.round((count[k] / cur.list.length) * 1000) / 10 : 0}%)</Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </Panel>
          </Box>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><FileText size={18} color="#1557D6" />Recent Invoices</Box>}
            actions={<Button size="small" endIcon={<ArrowRight size={15} />} onClick={() => router.push('/billing/invoices')}>View All Invoices</Button>} padding={2}>
            {recent.length === 0 ? <Typography variant="body2" sx={{ color: neutral[500], py: 3, textAlign: 'center' }}>{loading ? 'Loading…' : 'No invoices in this period yet.'}</Typography> : (
              <Box sx={{ overflowX: 'auto' }}>
                <Box component="table" sx={{ width: '100%', minWidth: 760, borderCollapse: 'collapse', '& th': { textAlign: 'left', fontSize: 12.5, fontWeight: 600, color: neutral[700], py: 1, px: 1, bgcolor: '#F4F7FB' }, '& td': { py: 1, px: 1, fontSize: 12.5, borderBottom: `1px solid ${neutral[100]}` } }}>
                  <thead><tr><th>#</th><th>Invoice No.</th><th>Company Name</th><th>Plan</th><th style={{ textAlign: 'right' }}>Amount (₹)</th><th>Status</th><th>Issue Date</th><th>Due Date</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
                  <tbody>{recent.map((i, n) => (
                    <tr key={i.id}>
                      <td>{n + 1}</td><td><b style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}>{i.number}</b></td><td style={{ whiteSpace: 'nowrap' }}>{i.company_name}</td><td><PlanChip name={i.plan_name} /></td><td style={{ textAlign: 'right' }}>{i.total.toLocaleString('en-IN')}</td><td><StatusBadge status={i.status} /></td><td style={{ whiteSpace: 'nowrap' }}>{fmtDate(i.issue_date)}</td><td style={{ whiteSpace: 'nowrap' }}>{fmtDate(i.due_date)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <RowActions onView={() => router.push(`/billing/invoices?id=${i.id}`)} onDownload={() => printInvoice(i, companyOf(i.company), platform, gstin)} downloadLabel="Download invoice"
                          items={[i.balance > 0 && can('billing', 'add') && { label: 'Record payment', onClick: () => router.push(`/billing/payments/record?invoice=${i.id}`) }]} />
                      </td>
                    </tr>
                  ))}</tbody>
                </Box>
              </Box>
            )}
          </Panel>
        </Box>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Zap size={18} color="#1557D6" />Quick Actions</Box>}>
            <Box sx={{ display: 'grid', gap: 1 }}>
              {can('billing', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/billing/invoices/new')}>Create Invoice</Button>}
              {can('billing', 'add') && <Button variant="outlined" startIcon={<Wallet size={16} />} onClick={() => router.push('/billing/payments/record')} sx={{ color: neutral[900], borderColor: neutral[200] }}>Record Payment</Button>}
              {can('billing', 'add') && cfg.allow_payment_reminders !== false && <Button variant="outlined" startIcon={<BellRing size={16} />} disabled={reminding || overdue.length === 0} onClick={remindAll} sx={{ color: neutral[900], borderColor: neutral[200] }}>{reminding ? 'Sending…' : `Send Payment Reminder${overdue.length ? ` (${overdue.length})` : ''}`}</Button>}
              <Button variant="outlined" startIcon={<Download size={16} />} onClick={statement} sx={{ color: neutral[900], borderColor: neutral[200] }}>Download Statement</Button>
              <Button variant="outlined" startIcon={<Settings size={16} />} onClick={() => router.push('/billing/settings')} sx={{ color: neutral[900], borderColor: neutral[200] }}>Payment Settings</Button>
            </Box>
          </Panel>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Layers size={18} color="#1557D6" />Payment Summary</Box>} description={periodLabel}>
            {[['Total Invoices', cur.list.length], ['Paid Invoices', count.Paid], ['Partial Invoices', count.Partial], ['Pending Invoices', count.Pending], ['Overdue Invoices', count.Overdue]].map(([l, v]) => (
              <Box key={l} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75, fontSize: 13 }}><span>{l}</span><b>{v}</b></Box>
            ))}
            <Box sx={{ borderTop: `1px solid ${neutral[100]}`, mt: 1, pt: 1 }}>
              {[['Total Billed', inr(cur.billed)], ['Total Received', inr(cur.received)], ['Pending Amount', inr(cur.pending)]].map(([l, v], n) => (
                <Box key={l} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75, fontSize: 13, fontWeight: 600, color: n === 2 && cur.pending ? 'error.main' : 'inherit' }}><span>{l}</span><span>{v}</span></Box>
              ))}
            </Box>
          </Panel>
        </Box>
      </Box>
    </>
  );
}
