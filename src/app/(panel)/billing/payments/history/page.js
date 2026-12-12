'use client';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useToast } from '@/components/ui/feedback';
import { Box, Button, Chip, TextField, Typography } from '@mui/material';
import { Download, History, Hourglass, ReceiptText, Wallet } from 'lucide-react';
import { PageHeader, StatCard, StatusChip } from '@/components/ui';
import DataTable from '@/components/DataTable';
import { useApi } from '@/hooks/useApi';
import { fmtDate, inr } from '@/lib/format';
import { ModeLabel, downloadCsv, openReceiptFile } from '../../_lib';

function PaymentHistory() {
  const sp = useSearchParams();
  const toast = useToast();
  const { data, loading, error, reload } = useApi('/payments');
  const [invoiceId, setInvoiceId] = useState(sp.get('invoice') || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const all = useMemo(() => [...(data || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id), [data]);
  const rows = useMemo(() => all.filter((p) => (!invoiceId || String(p.invoice) === invoiceId) && (!from || p.date >= from) && (!to || p.date <= to)), [all, invoiceId, from, to]);
  const companies = useMemo(() => [...new Set(all.map((p) => p.company_name).filter(Boolean))], [all]);
  const received = rows.filter((p) => p.status === 'Received');
  const invoiceNo = invoiceId ? all.find((p) => String(p.invoice) === invoiceId)?.invoice_number : '';
  const exportCsv = () => downloadCsv('payment-history.csv', ['Date', 'Payment ID', 'Invoice', 'Company', 'Amount', 'Mode', 'Reference', 'Status', 'Remarks', 'Receipt uploaded'], rows.map((p) => [p.date, p.number, p.invoice_number, p.company_name, p.amount, p.mode, p.reference, p.status, p.remarks, p.has_receipt ? p.receipt_name : '']));

  return (
    <>
      <PageHeader title="Payment History" description="Every payment recorded against invoices, newest first. Filter by company, invoice or date and export to CSV." icon={History}
        actions={<Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv} disabled={!rows.length} sx={{ bgcolor: '#fff' }}>Export (CSV)</Button>} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }, mb: 2.5 }}>
        <StatCard label="Payments shown" value={rows.length} icon={ReceiptText} tone="blue" loading={loading} />
        <StatCard label="Received" value={inr(received.reduce((a, p) => a + p.amount, 0))} icon={Wallet} tone="green" loading={loading} />
        <StatCard label="Pending" value={inr(rows.filter((p) => p.status === 'Pending').reduce((a, p) => a + p.amount, 0))} icon={Hourglass} tone="amber" loading={loading} />
      </Box>
      {invoiceId && <Box sx={{ mb: 1.5 }}><Chip label={`Invoice ${invoiceNo || invoiceId}`} onDelete={() => setInvoiceId('')} color="primary" variant="outlined" /></Box>}
      <DataTable rows={rows} loading={loading} error={error} onRetry={reload} searchKeys={['number', 'invoice_number', 'company_name', 'reference']} searchPlaceholder="Search payment, invoice, company or reference…" emptyTitle="No payments recorded"
        filters={[{ key: 'company_name', label: 'Company', options: companies }, { key: 'status', label: 'Status', options: ['Received', 'Pending'] }]}
        toolbarExtra={<>
          <TextField size="small" type="date" label="From" value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 150 }} />
          <TextField size="small" type="date" label="To" value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 150 }} />
          {(from || to) && <Button size="small" onClick={() => { setFrom(''); setTo(''); }}>Reset dates</Button>}
        </>}
        columns={[
          { key: 'date', header: 'Date', render: (p) => fmtDate(p.date) },
          { key: 'number', header: 'Payment ID', render: (p) => <Typography sx={{ fontWeight: 500, fontSize: 12.5 }}>{p.number}</Typography> },
          { key: 'invoice_number', header: 'Invoice No.' },
          { key: 'company_name', header: 'Company Name' },
          { key: 'amount', header: 'Amount (₹)', align: 'right', render: (p) => <b>{inr(p.amount)}</b> },
          { key: 'mode', header: 'Mode', render: (p) => <ModeLabel mode={p.mode} /> },
          { key: 'reference', header: 'Reference' },
          { key: 'status', header: 'Status', render: (p) => <StatusChip status={p.status} /> },
          { key: 'remarks', header: 'Remarks' },
          { key: 'receipt', header: 'Receipt', render: (p) => (p.has_receipt ? <Button size="small" onClick={async (e) => { e.stopPropagation(); try { await openReceiptFile(p.id); } catch (err) { toast.error(err?.message || 'Could not open the receipt.'); } }}>View receipt</Button> : '—') },
        ]} />
    </>
  );
}

export default function Page() { return <Suspense><PaymentHistory /></Suspense>; }
