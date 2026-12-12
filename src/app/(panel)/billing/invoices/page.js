'use client';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import { BellRing, CheckCircle2, Clock, CircleAlert, CircleDashed, Download, Hourglass, List, FileText, History, Pencil, Plus, Send, Trash2, Wallet } from 'lucide-react';
import { PageHeader, Panel, StatCard } from '@/components/ui';
import { PlanChip } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, fmtDateTime, inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { RowActions } from '../_actions';
import { ListTable, StatusBadge } from '../_list';
import { InvoicePaper, downloadCsv, printInvoice, useBillingContext } from '../_lib';

function Invoices() {
  const router = useRouter();
  const sp = useSearchParams();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi('/invoices', { include_drafts: 1 });
  const companies = useApi('/companies');
  const subs = useApi('/subscriptions');
  const { platform, cfg, gstin } = useBillingContext();
  const [tab, setTab] = useState('all');
  const [sel, setSel] = useState(Number(sp.get('id')) || null);
  const [sending, setSending] = useState(false);

  const all = useMemo(() => [...(data || [])].sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)) || b.id - a.id), [data]);
  // drafts have no number and are not billed: they are kept out of the totals and the All tab
  const count = (s) => (s === 'all' ? all.filter((i) => !i.draft).length : all.filter((i) => i.status === s).length);
  const rows = useMemo(() => all.filter((i) => (tab === 'all' ? !i.draft : i.status === tab) ).map((i) => ({ ...i, status_label: i.status })), [all, tab]);
  const plans = useMemo(() => [...new Set(all.map((i) => i.plan_name).filter(Boolean))], [all]);
  const current = all.find((i) => i.id === sel) || rows[0];
  const sub = (subs.data || []).find((x) => x.id === current?.subscription);
  const itemNote = sub ? `Users: ${sub.max_users} | Projects: ${sub.max_projects} | Storage: ${sub.storage_gb} GB` : undefined;
  const companyOf = (id) => (companies.data || []).find((c) => c.id === id);
  const remindable = (i) => ['Pending', 'Partial', 'Overdue'].includes(i.status);
  const download = (i) => { if (!printInvoice(i, companyOf(i.company), platform, gstin)) toast.error('Allow pop-ups to download the invoice.'); };

  const send = async (i) => {
    setSending(true);
    try { const r = await api.post(`/invoices/${i.id}/send`); toast.success(`Invoice ${i.number} sent to ${r.sent_to}`); } catch (e) { toast.error(getErrorMessage(e)); } finally { setSending(false); }
  };
  const run = async (fn, okMsg) => { setSending(true); try { await fn(); toast.success(okMsg); reload(); } catch (e) { toast.error(getErrorMessage(e)); } finally { setSending(false); } };
  const remind = (i) => run(async () => { await api.post(`/invoices/${i.id}/remind`); }, `Payment reminder sent for ${i.number}`);
  const issue = async (i) => { if (await confirm({ title: 'Issue this invoice?', message: `It gets the next invoice number and moves to Pending. You can still send it afterwards.`, confirmLabel: 'Issue invoice' })) run(async () => { const r = await api.post(`/invoices/${i.id}/issue`); setSel(r.id); }, 'Invoice issued'); };
  const discard = async (i) => { if (await confirm({ title: 'Delete this draft?', message: 'The draft is removed permanently. No invoice number was used.', confirmLabel: 'Delete draft', danger: true })) run(async () => { await api.del(`/invoices/${i.id}`); setSel(null); }, 'Draft deleted'); };
  const exportCsv = () => downloadCsv('invoices.csv', ['Invoice', 'Company', 'Plan', 'Issued', 'Due', 'Amount', 'Paid', 'Balance', 'Status', 'Reminders sent'], rows.map((i) => [i.number || 'DRAFT', i.company_name, i.plan_name, i.issue_date, i.due_date, i.total, i.paid, i.balance, i.status, i.reminder_count]));
  const rowActions = (i) => (
    <RowActions onView={() => setSel(i.id)} onDownload={() => download(i)} downloadLabel="Download invoice"
      items={i.draft ? [can('billing', 'add') && { label: 'Edit draft', onClick: () => router.push(`/billing/invoices/new?draft=${i.id}`) }, can('billing', 'add') && { label: 'Issue invoice', onClick: () => issue(i) }, can('billing', 'delete') && { label: 'Delete draft', onClick: () => discard(i) }]
        : [can('billing', 'add') && i.balance > 0 && { label: 'Record payment', onClick: () => router.push(`/billing/payments/record?invoice=${i.id}`) }, can('billing', 'add') && remindable(i) && { label: 'Send payment reminder', onClick: () => remind(i) }, can('billing', 'add') && { label: 'Send invoice', onClick: () => send(i) }, { label: 'View payment history', onClick: () => router.push(`/billing/payments/history?invoice=${i.id}`) }]} />
  );

  return (
    <>
      <PageHeader title="Invoices" description="Create, manage and track invoices for all subscriptions, renewals, upgrades and payments." icon={FileText}
        actions={<>
          <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} sx={{ bgcolor: '#fff', color: neutral[900] }}>Export (CSV)</Button>
          {can('billing', 'add') && <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => router.push('/billing/invoices/new')}>Create Invoice</Button>}
        </>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 2 }}>
        <StatCard label="Total Invoices" value={count('all')} icon={FileText} tone="blue" loading={loading} />
        <StatCard label="Paid Invoices" value={count('Paid')} icon={CheckCircle2} tone="green" loading={loading} />
        <StatCard label="Pending Invoices" value={count('Pending') + count('Partial')} hint={count('Partial') ? `${count('Partial')} partly paid` : undefined} icon={Clock} tone="amber" loading={loading} />
        <StatCard label="Overdue Invoices" value={count('Overdue')} icon={CircleAlert} tone="red" loading={loading} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 400px' }, alignItems: 'start' }}>
        <Box sx={{ minWidth: 0 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ mb: 2, borderBottom: `1px solid ${neutral[100]}` }}>
            {[['all', List], ['Paid', CheckCircle2], ['Partial', Hourglass], ['Pending', Clock], ['Overdue', CircleAlert], ['Draft', CircleDashed]].map(([k, I]) => <Tab key={k} value={k} icon={<I size={16} />} iconPosition="start" label={`${k === 'all' ? 'All Invoices' : k} (${count(k)})`} />)}
          </Tabs>
          <ListTable rows={rows} loading={loading} error={error} onRetry={reload} searchKeys={['number', 'company_name', 'company_code']} searchPlaceholder="Search by invoice no., company name or company ID…" emptyTitle="No invoices yet" noun="invoices"
            onRowClick={(i) => setSel(i.id)} selectedId={current?.id} dateKey="issue_date" dateLabel="Issue Date" minWidth={1000}
            filters={[{ key: 'plan_name', label: 'Plan', all: 'All Plans', options: plans }, { key: 'status', label: 'Status', all: 'All Status', options: ['Paid', 'Partial', 'Pending', 'Overdue'] }]}
            columns={[
              { key: 'n', header: '#', render: (i, n) => n + 1 },
              { key: 'number', header: 'Invoice No.', render: (i) => <Typography component="span" sx={{ fontWeight: 500, fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace', color: i.draft ? neutral[500] : undefined }}>{i.number || 'DRAFT'}</Typography> },
              { key: 'company_name', header: 'Company Name' },
              { key: 'plan_name', header: 'Plan', render: (i) => <PlanChip name={i.plan_name} /> },
              { key: 'issue_date', header: 'Invoice Date', render: (i) => fmtDate(i.issue_date) },
              { key: 'due_date', header: 'Due Date', render: (i) => fmtDate(i.due_date) },
              { key: 'total', header: 'Amount (₹)', align: 'right', render: (i) => i.total.toLocaleString('en-IN') },
              { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
              { key: 'actions', header: 'Actions', align: 'right', render: rowActions },
            ]} />
        </Box>
        <Panel title="Invoice Details" actions={current && <StatusBadge status={current.status} />} sx={{ position: { xs: 'static', lg: 'sticky' }, top: 8 }}>
          {!current ? <Typography variant="body2" sx={{ color: neutral[500] }}>{loading ? 'Loading…' : 'Select an invoice to see its details.'}</Typography> : (
            <>
              <InvoicePaper inv={current} company={companyOf(current.company)} platform={platform} gstin={gstin} terms={cfg.terms} footer={cfg.invoice_footer} itemNote={itemNote} />
              {current.balance > 0 && <Typography variant="body2" sx={{ mt: 1.5, color: neutral[700] }}>Paid {inr(current.paid)} · Balance <b style={{ color: '#B91C1C' }}>{inr(current.balance)}</b></Typography>}
              {current.reminder_count > 0 && <Typography variant="body2" sx={{ mt: 0.75, color: neutral[700] }}>Reminders sent: <b>{current.reminder_count}</b> · last on {fmtDateTime(current.last_reminded_at)}</Typography>}
              <Box sx={{ display: 'grid', gap: 1, mt: 2 }}>
                {current.draft && can('billing', 'add') && <Button variant="contained" startIcon={<Send size={16} />} disabled={sending} onClick={() => issue(current)}>Issue Invoice</Button>}
                {current.draft && can('billing', 'add') && <Button variant="outlined" startIcon={<Pencil size={16} />} onClick={() => router.push(`/billing/invoices/new?draft=${current.id}`)} sx={{ color: neutral[900], borderColor: neutral[200] }}>Edit Draft</Button>}
                {current.draft && can('billing', 'delete') && <Button variant="outlined" color="error" startIcon={<Trash2 size={16} />} disabled={sending} onClick={() => discard(current)}>Delete Draft</Button>}
                <Button variant={current.draft ? 'outlined' : 'contained'} startIcon={<Download size={16} />} onClick={() => download(current)} sx={current.draft ? { color: neutral[900], borderColor: neutral[200] } : undefined}>Download Invoice (PDF)</Button>
                {can('billing', 'add') && remindable(current) && <Button variant="outlined" startIcon={<BellRing size={16} />} disabled={sending} onClick={() => remind(current)} sx={{ color: neutral[900], borderColor: neutral[200] }}>Send Payment Reminder</Button>}
                {!current.draft && can('billing', 'add') && <Button variant="outlined" startIcon={<Send size={16} />} disabled={sending} onClick={() => send(current)} sx={{ color: neutral[900], borderColor: neutral[200] }}>{sending ? 'Sending…' : 'Send Invoice'}</Button>}
                {!current.draft && can('billing', 'add') && current.balance > 0 && <Button variant="outlined" startIcon={<Wallet size={16} />} onClick={() => router.push(`/billing/payments/record?invoice=${current.id}`)} sx={{ color: neutral[900], borderColor: neutral[200] }}>Record Payment</Button>}
                {!current.draft && <Button variant="outlined" startIcon={<History size={16} />} onClick={() => router.push(`/billing/payments/history?invoice=${current.id}`)} sx={{ color: neutral[900], borderColor: neutral[200] }}>View Payment History</Button>}
              </Box>
            </>
          )}
        </Panel>
      </Box>
    </>
  );
}

export default function InvoicesPage() { return <Suspense><Invoices /></Suspense>; }
