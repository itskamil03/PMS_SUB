'use client';
import { Suspense, useMemo, useState } from 'react';
import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import { RefreshCw } from 'lucide-react';
import { PageHeader, StatusChip } from '@/components/ui';
import DataTable from '@/components/DataTable';
import { useApi } from '@/hooks/useApi';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, inr } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { ModeLabel } from '../../_lib';

function UpdateStatus() {
  const { can } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useApi('/payments');
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(null);
  const edit = can('billing', 'edit');
  const rows = useMemo(() => [...(data || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id), [data]);
  const companies = useMemo(() => [...new Set(rows.map((p) => p.company_name).filter(Boolean))], [rows]);

  const save = async (p) => {
    setSaving(p.id);
    try {
      await api.patch(`/payments/${p.id}`, { status: draft[p.id] });
      toast.success(`${p.number} marked ${draft[p.id]}`);
      setDraft((d) => { const n = { ...d }; delete n[p.id]; return n; });
      await reload();
    } catch (e) { toast.error(getErrorMessage(e)); } finally { setSaving(null); }
  };

  return (
    <>
      <PageHeader title="Update Payment Status" description="Mark a payment Received when the money has cleared, or back to Pending. The invoice status follows automatically." icon={RefreshCw} />
      <DataTable rows={rows} loading={loading} error={error} onRetry={reload} searchKeys={['number', 'invoice_number', 'company_name', 'reference']} searchPlaceholder="Search by payment ID, invoice no., company or reference…" emptyTitle="No payments yet"
        filters={[{ key: 'company_name', label: 'Company', options: companies }, { key: 'mode', label: 'Mode', options: ['Bank Transfer', 'UPI', 'Cheque', 'Cash'] }, { key: 'status', label: 'Current status', options: ['Received', 'Pending'] }]}
        columns={[
          { key: 'number', header: 'Payment ID', render: (p) => <Typography sx={{ fontWeight: 500, fontSize: 12.5 }}>{p.number}</Typography> },
          { key: 'invoice_number', header: 'Invoice No.' },
          { key: 'company_name', header: 'Company Name' },
          { key: 'amount', header: 'Amount (₹)', align: 'right', render: (p) => inr(p.amount) },
          { key: 'mode', header: 'Mode', render: (p) => <ModeLabel mode={p.mode} /> },
          { key: 'reference', header: 'Reference' },
          { key: 'date', header: 'Date', render: (p) => fmtDate(p.date) },
          { key: 'status', header: 'Current', render: (p) => <StatusChip status={p.status} /> },
          { key: 'set', header: 'New status', render: (p) => (
            <TextField select size="small" value={draft[p.id] || p.status} onChange={(e) => setDraft((d) => ({ ...d, [p.id]: e.target.value }))} disabled={!edit} sx={{ minWidth: 130 }} slotProps={{ htmlInput: { 'aria-label': `New status for ${p.number}` } }}>
              <MenuItem value="Received">Received</MenuItem><MenuItem value="Pending">Pending</MenuItem>
            </TextField>
          ) },
          { key: 'act', header: '', align: 'right', render: (p) => edit && <Button size="small" variant="contained" disabled={!draft[p.id] || draft[p.id] === p.status || saving === p.id} onClick={() => save(p)}>{saving === p.id ? 'Saving…' : 'Save'}</Button> },
        ]} />
      <Box sx={{ mt: 1.5 }}><Typography variant="body2" sx={{ color: neutral[600] }}>A payment can only be marked Received if it does not exceed the balance still due on its invoice.</Typography></Box>
    </>
  );
}

export default function Page() { return <Suspense><UpdateStatus /></Suspense>; }
