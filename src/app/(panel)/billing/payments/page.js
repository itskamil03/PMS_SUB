'use client';
import { Suspense, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import { BarChart3, CalendarCheck, CheckCircle2, CircleAlert, Download, Paperclip, Hourglass, History, Layers, PieChart as PieIcon, Plus, RefreshCw, Settings, Wallet, Zap } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { PageHeader, Panel, StatCard } from '@/components/ui';
import { InfoRow, PlanChip } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { fmtDate, inr, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { RowActions } from '../_actions';
import { ListTable, StatusBadge } from '../_list';
import { MODE_COLORS, ModeLabel, downloadCsv, monthKey, openReceiptFile, printReceipt, useBillingContext } from '../_lib';

const WIDE = 'lg';
const lakh = (v) => (v >= 10000000 ? `₹${+(v / 10000000).toFixed(1)}Cr` : v >= 100000 ? `₹${+(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`);

function Payments() {
  const router = useRouter();
  const toast = useToast();
  const { can } = useAuth();
  const payments = useApi('/payments');
  const invoices = useApi('/invoices');
  const companies = useApi('/companies');
  const { platform, cfg, gstin, modes } = useBillingContext();
  const [tab, setTab] = useState('all');
  const [sel, setSel] = useState(null);

  const invOf = useMemo(() => Object.fromEntries((invoices.data || []).map((i) => [i.id, i])), [invoices.data]);
  const all = useMemo(() => [...(payments.data || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id).map((p) => ({ ...p, plan_name: invOf[p.invoice]?.plan_name || '' })), [payments.data, invOf]);
  const count = (s) => (s === 'all' ? all.length : all.filter((p) => p.status === s).length);
  const rows = useMemo(() => all.filter((p) => tab === 'all' || p.status === tab), [all, tab]);
  const current = all.find((p) => p.id === sel) || rows[0];
  const received = all.filter((p) => p.status === 'Received');
  const thisMonth = localDate().slice(0, 7);
  const pending = all.filter((p) => p.status === 'Pending');
  const paidInvoices = (invoices.data || []).filter((i) => i.status === 'Paid').length;
  const overdueInvoices = (invoices.data || []).filter((i) => i.status === 'Overdue');
  const loading = payments.loading || invoices.loading;

  const trend = useMemo(() => {
    const out = [];
    for (let k = 11; k >= 0; k -= 1) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, month: `${d.toLocaleDateString('en-IN', { month: 'short' })} ${String(d.getFullYear()).slice(2)}`, Received: 0, Billed: 0 }); }
    received.forEach((p) => { const m = out.find((x) => x.key === monthKey(p.date)); if (m) m.Received += p.amount; });
    (invoices.data || []).forEach((i) => { const m = out.find((x) => x.key === monthKey(i.issue_date)); if (m) m.Billed += i.total; });
    return out;
  }, [received, invoices.data]);
  const totalReceived = received.reduce((a, p) => a + p.amount, 0);
  const modeSplit = useMemo(() => {
    const m = {}; received.forEach((p) => { m[p.mode] = (m[p.mode] || 0) + p.amount; });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [received]);

  const companyOf = (id) => (companies.data || []).find((c) => c.id === id);
  const viewProof = async (p, download = false) => { try { await openReceiptFile(p.id, download); } catch (e) { toast.error(e?.message || 'Could not open the receipt.'); } };
  const receipt = (p) => { if (!printReceipt(p, invOf[p.invoice], companyOf(p.company), platform, gstin)) toast.error('Allow pop-ups to download the receipt.'); };
  const exportCsv = () => downloadCsv('payments.csv', ['Payment ID', 'Invoice', 'Company', 'Plan', 'Amount', 'Mode', 'Reference', 'Date', 'Status'], rows.map((p) => [p.number, p.invoice_number, p.company_name, p.plan_name, p.amount, p.mode, p.reference, p.date, p.status]));
  const plans = [...new Set(all.map((p) => p.plan_name).filter(Boolean))];
  const lk = (Icon, label, fn) => <Button variant="outlined" startIcon={<Icon size={16} />} onClick={fn} sx={{ color: neutral[900], borderColor: neutral[200], justifyContent: 'flex-start' }}>{label}</Button>;

  return (
    <>
      <PageHeader title="Payments" description="Track, record and manage payments for all invoices and subscriptions." icon={Wallet}
        actions={<>
          <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export (CSV)</Button>
          {can('billing', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/billing/payments/record')}>Record Payment</Button>}
        </>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', [WIDE]: 'minmax(0, 1fr) 330px' }, alignItems: 'start' }}>
        <Box sx={{ display: 'grid', gap: 2, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <StatCard label="Total Received" value={inr(totalReceived)} icon={Wallet} tone="green" loading={loading} />
            <StatCard label="Paid Invoices" value={paidInvoices} icon={CheckCircle2} tone="blue" loading={loading} />
            <StatCard label="Pending Payments" value={pending.length} hint={pending.length ? inr(pending.reduce((a, p) => a + p.amount, 0)) : undefined} icon={Hourglass} tone="amber" loading={loading} />
            <StatCard label="Overdue Payments" value={overdueInvoices.length} hint={overdueInvoices.length ? inr(overdueInvoices.reduce((a, i) => a + (i.balance ?? i.total), 0)) : undefined} icon={CircleAlert} tone="red" loading={loading} />
            <StatCard label="This Month Collection" value={inr(received.filter((p) => monthKey(p.date) === thisMonth).reduce((a, p) => a + p.amount, 0))} icon={CalendarCheck} tone="purple" loading={loading} />
          </Box>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.6fr) minmax(0, 1fr)' } }}>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><BarChart3 size={18} color="#1557D6" />Payment Collection Trend</Box>} actions={<Box sx={{ display: 'flex', gap: 1.5, fontSize: 12, color: neutral[700] }}>{[['Received Amount', '#1557D6'], ['Billed Amount', '#16A34A']].map(([t, c]) => <Box key={t} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}><Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: c }} />{t}</Box>)}</Box>}>
              <Box sx={{ height: 230 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trend} margin={{ left: 4, right: 8, top: 8 }}>
                    <CartesianGrid vertical={false} stroke={neutral[100]} /><XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} /><YAxis tickLine={false} axisLine={false} fontSize={11} width={52} tickFormatter={lakh} />
                    <RTooltip formatter={(v) => inr(v)} cursor={{ fill: neutral[25] }} />
                    <Bar dataKey="Received" name="Received Amount" fill="#1557D6" radius={[3, 3, 0, 0]} maxBarSize={16} /><Bar dataKey="Billed" name="Billed Amount" fill="#16A34A" radius={[3, 3, 0, 0]} maxBarSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </Panel>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><PieIcon size={18} color="#1557D6" />Payment Mode</Box>} description="Received payments">
              {modeSplit.length === 0 ? <Typography variant="body2" sx={{ color: neutral[500], py: 4, textAlign: 'center' }}>No received payments yet.</Typography> : (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Box sx={{ position: 'relative', width: 140, height: 140, flexShrink: 0 }}>
                    <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={modeSplit} dataKey="value" innerRadius={44} outerRadius={66} paddingAngle={2} stroke="none">{modeSplit.map((d, n) => <Cell key={d.name} fill={MODE_COLORS[n % MODE_COLORS.length]} />)}</Pie></PieChart></ResponsiveContainer>
                    <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', pointerEvents: 'none' }}><Box><Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.1 }}>{lakh(totalReceived)}</Typography><Typography sx={{ fontSize: 11, color: neutral[600] }}>Received</Typography></Box></Box>
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 130 }}>
                    {modeSplit.map((d, n) => <Box key={d.name} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.4, fontSize: 12.5 }}><Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: MODE_COLORS[n % MODE_COLORS.length] }} />{d.name}<Box sx={{ ml: 'auto', color: neutral[700] }}>{Math.round((d.value / totalReceived) * 1000) / 10}%</Box></Box>)}
                  </Box>
                </Box>
              )}
            </Panel>
          </Box>
          <Box>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: `1px solid ${neutral[100]}` }}>
              <Tab value="all" label={`All Payments (${count('all')})`} /><Tab value="Received" label={`Received (${count('Received')})`} /><Tab value="Pending" label={`Pending (${count('Pending')})`} />
            </Tabs>
            <ListTable rows={rows} loading={loading} error={payments.error} onRetry={payments.reload} searchKeys={['number', 'invoice_number', 'company_name', 'reference']} searchPlaceholder="Search by payment ID, invoice no. or company name…" emptyTitle="No payments yet" noun="payments"
              onRowClick={(p) => setSel(p.id)} selectedId={current?.id} dateKey="date" dateLabel="Select Date Range" minWidth={1000}
              filters={[{ key: 'plan_name', label: 'Plan', all: 'All Plans', options: plans }, { key: 'mode', label: 'Mode', all: 'All Modes', options: modes }, { key: 'status', label: 'Status', all: 'All Status', options: ['Received', 'Pending'] }]}
              columns={[
                { key: 'n', header: '#', render: (p, i) => i + 1 },
                { key: 'number', header: 'Payment ID', render: (p) => <Typography component="span" sx={{ fontWeight: 500, fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace' }}>{p.number}</Typography> },
                { key: 'invoice_number', header: 'Invoice No.', render: (p) => <Typography component="span" sx={{ fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace' }}>{p.invoice_number}</Typography> },
                { key: 'company_name', header: 'Company Name' },
                { key: 'plan_name', header: 'Plan', render: (p) => <PlanChip name={p.plan_name} /> },
                { key: 'amount', header: 'Amount (₹)', align: 'right', render: (p) => p.amount.toLocaleString('en-IN') },
                { key: 'mode', header: 'Payment Mode', render: (p) => <ModeLabel mode={p.mode} /> },
                { key: 'date', header: 'Payment Date', render: (p) => fmtDate(p.date) },
                { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                { key: 'act', header: 'Actions', align: 'right', render: (p) => <RowActions onView={() => setSel(p.id)} onDownload={cfg.generate_receipt && p.status === 'Received' ? () => receipt(p) : undefined} downloadLabel="Download receipt" items={[p.has_receipt && { label: 'View uploaded receipt', onClick: () => viewProof(p) }, { label: 'View invoice', onClick: () => router.push(`/billing/invoices?id=${p.invoice}`) }]} /> },
              ]} />
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Zap size={18} color="#1557D6" />Quick Actions</Box>}>
            <Box sx={{ display: 'grid', gap: 1 }}>
              {can('billing', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/billing/payments/record')}>Record Payment</Button>}
              {can('billing', 'edit') && lk(RefreshCw, 'Update Payment Status', () => router.push('/billing/payments/status'))}
              {lk(History, 'Payment History', () => router.push('/billing/payments/history'))}
              {lk(Settings, 'Payment Settings', () => router.push('/billing/settings'))}
            </Box>
          </Panel>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Layers size={18} color="#1557D6" />Payment Details</Box>}>
            {!current ? <Typography variant="body2" sx={{ color: neutral[500] }}>Select a payment to see its details.</Typography> : (
              <>
                <InfoRow label="Payment ID">{current.number}</InfoRow><InfoRow label="Invoice No.">{current.invoice_number}</InfoRow><InfoRow label="Company">{current.company_name}</InfoRow>
                <InfoRow label="Amount"><b>{inr(current.amount)}</b></InfoRow><InfoRow label="Mode"><ModeLabel mode={current.mode} /></InfoRow><InfoRow label="Transaction No.">{current.reference}</InfoRow>
                <InfoRow label="Payment Date">{fmtDate(current.date)}</InfoRow><InfoRow label="Status"><StatusBadge status={current.status} /></InfoRow>{current.remarks && <InfoRow label="Remarks">{current.remarks}</InfoRow>}
                <InfoRow label="Uploaded Receipt">{current.has_receipt ? <Box sx={{ display: 'inline-flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}><Button size="small" startIcon={<Paperclip size={14} />} onClick={() => viewProof(current)}>View receipt</Button><Button size="small" onClick={() => viewProof(current, true)}>Download</Button></Box> : 'None uploaded'}</InfoRow>
                {cfg.generate_receipt && current.status === 'Received' && <Button fullWidth variant="outlined" startIcon={<Download size={16} />} sx={{ mt: 1.5 }} onClick={() => receipt(current)}>Download Receipt (PDF)</Button>}
              </>
            )}
          </Panel>
        </Box>
      </Box>
    </>
  );
}
export default function PaymentsPage() { return <Suspense><Payments /></Suspense>; }
