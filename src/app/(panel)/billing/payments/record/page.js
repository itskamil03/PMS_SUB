'use client';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Skeleton, TextField, Typography } from '@mui/material';
import { Building2, Check, FilePen, CircleCheck, CreditCard, FileText, Info, Layers, Mail, Paperclip, Phone, User, Wallet, X } from 'lucide-react';
import { PageHeader, Panel, StatusChip } from '@/components/ui';
import { Field, Grid } from '@/components/Form';
import { StepTitle } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { fmtDate, inr, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { InvoicePaper, readReceiptFile, useBillingContext } from '../../_lib';

function Record() {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const invoices = useApi('/invoices');
  const companies = useApi('/companies');
  const licences = useApi('/licences');
  const { platform, cfg, gstin, modes, loading: ctxLoading } = useBillingContext();
  const presetInvoice = sp.get('invoice') || '';
  const presetCompany = useMemo(() => (invoices.data || []).find((i) => String(i.id) === presetInvoice)?.company, [invoices.data, presetInvoice]);
  const [v, setV] = useState({ company: '', invoice: presetInvoice, date: localDate(), mode: '', reference: '', amount: null, status: 'Received', remarks: '', send_receipt: null, activate: true });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const companyId = v.company || (presetCompany ? String(presetCompany) : '');
  const open = useMemo(() => (invoices.data || []).filter((i) => i.balance > 0), [invoices.data]);
  const companyList = useMemo(() => { const ids = new Set(open.map((i) => i.company)); return (companies.data || []).filter((c) => ids.has(c.id)); }, [open, companies.data]);
  const options = open.filter((i) => String(i.company) === String(companyId));
  const inv = open.find((i) => String(i.id) === String(v.invoice));
  const company = (companies.data || []).find((c) => String(c.id) === String(companyId));
  const mode = v.mode || modes[0] || 'Bank Transfer';
  const partialOff = cfg.allow_partial_payment === false;
  const autoOff = cfg.auto_update_invoice_status === false;
  const amount = partialOff && inv ? inv.balance : (v.amount === null && inv ? inv.balance : Number(v.amount));
  const sendReceipt = v.send_receipt ?? (cfg.generate_receipt && cfg.send_payment_notification);
  const status = autoOff ? 'Pending' : v.status;
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const pickCompany = (_, val) => setV((s) => ({ ...s, company: val, invoice: '', amount: null }));
  const pickInvoice = (_, val) => { setV((s) => ({ ...s, invoice: val, amount: null })); setErrors({}); };

  const pickReceipt = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const r = await readReceiptFile(file);
    if (r.error) { setErrors((x) => ({ ...x, receipt: r.error })); toast.error(r.error); return; }
    setReceipt(r.receipt); setErrors((x) => ({ ...x, receipt: undefined }));
  };

  const after = inv && status === 'Received' ? (amount >= inv.balance ? 'Paid' : 'Partial') : inv?.status;

  const heldLicence = useMemo(() => (licences.data || []).find((l) => l.subscription === inv?.subscription && l.suspended && /payment/i.test(l.suspended_reason || '')), [licences.data, inv]);
  const willActivate = Boolean(v.activate && heldLicence && status === 'Received' && inv && amount >= inv.balance);

  const save = async (asDraft = false) => {
    const er = {};
    if (!companyId) er.company = 'Choose a company';
    if (!inv) er.invoice = 'Choose the invoice';
    if (!(amount > 0)) er.amount = 'Enter the amount received';
    else if (inv && amount > inv.balance) er.amount = `Cannot be more than the balance of ${inr(inv.balance)}`;
    if (!v.date) er.date = 'Enter the payment date';
    if (mode !== 'Cash' && !v.reference.trim()) er.reference = 'Enter the transaction / reference number';
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const p = await api.post('/payments', { invoice: inv.id, amount, mode, reference: v.reference.trim(), date: v.date, status: asDraft ? 'Pending' : status, remarks: v.remarks, send_receipt: Boolean(sendReceipt) && !asDraft, activate_subscription: Boolean(v.activate), ...(receipt ? { receipt } : {}) });
      toast.success(`Payment ${p.number} ${asDraft ? 'saved as a draft (Pending)' : 'recorded'}${p.status === 'Pending' && !asDraft ? ' as Pending' : ''}${p.subscription_reactivated ? '. Licence reactivated.' : ''}`);
      router.push('/billing/payments');
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); setBusy(false); }
  };

  const title = (Icon, n, text) => <StepTitle n={n}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Icon size={18} color="#1557D6" />{text}</Box></StepTitle>;
  const contact = (Icon, label, val) => <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', minWidth: 0 }}><Icon size={18} color={neutral[500]} /><Box sx={{ minWidth: 0 }}><Typography sx={{ fontSize: 12, color: neutral[500] }}>{label}</Typography><Typography sx={{ fontSize: 12.5, fontWeight: 500, wordBreak: 'break-all' }}>{val || '—'}</Typography></Box></Box>;
  const cell = (label, val, color) => <Box sx={{ textAlign: 'center', px: 1, py: 1.25, borderRight: { md: `1px solid ${neutral[100]}` }, '&:last-child': { borderRight: 0 } }}><Typography sx={{ fontSize: 12.5, fontWeight: 500, color: neutral[700] }}>{label}</Typography><Box sx={{ fontSize: 15.5, fontWeight: 600, mt: 0.25, color }}>{val}</Box></Box>;

  if (invoices.error) return <Alert severity="error">{invoices.error}</Alert>;
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1fr) 420px' }, alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Panel title={title(Building2, 1, 'Select Company & Invoice')}>
          {invoices.loading || companies.loading ? <Skeleton height={56} /> : (
            <>
              <Grid cols={2}>
                <Field name="company" label="Company" select required value={companyId} onChange={pickCompany} errors={errors} helper={companyList.length ? undefined : 'No company has an unpaid invoice.'}>{companyList.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.name} ({c.code})</MenuItem>)}</Field>
                <Field name="invoice" label="Invoice" select required value={v.invoice} onChange={pickInvoice} errors={errors} disabled={!companyId}>{options.map((i) => <MenuItem key={i.id} value={String(i.id)}>{i.number} (Due: {fmtDate(i.due_date)})</MenuItem>)}</Field>
              </Grid>
              {company && <Box sx={{ mt: 1.5, p: 1.5, borderRadius: '10px', bgcolor: '#F4F7FB', display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>{contact(User, 'Contact Person', company.contact_name)}{contact(Mail, 'Email', company.email)}{contact(Phone, 'Phone', company.phone)}</Box>}
            </>
          )}
        </Panel>
        <Panel title={title(FileText, 2, 'Invoice & Amount Details')}>
          {!inv ? <Typography variant="body2" sx={{ color: neutral[500] }}>Choose an invoice to see its amounts.</Typography> : (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, border: `1px solid ${neutral[100]}`, borderRadius: '10px' }}>
              {cell('Invoice Amount', inr(inv.total))}{cell('Amount Paid', inr(inv.paid))}{cell('Pending Amount', inr(inv.balance), '#DC2626')}{cell('Due Date', fmtDate(inv.due_date))}{cell('Invoice Status', <StatusChip status={inv.status} />)}
            </Box>
          )}
        </Panel>
        <Panel title={title(CreditCard, 3, 'Payment Information')}>
          <Grid cols={2}>
            <Field name="date" label="Payment Date" type="date" required value={v.date} onChange={set} errors={errors} />
            <Field name="mode" label="Payment Mode" select required value={mode} onChange={set} errors={errors}>{modes.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}</Field>
            <Field name="reference" label="Transaction / Reference No." required={mode !== 'Cash'} value={v.reference} onChange={set} errors={errors} />
            <Field name="amount" label="Received Amount (₹)" type="number" required value={inv ? (v.amount === null || partialOff ? inv.balance : v.amount) : ''} onChange={set} errors={errors} disabled={partialOff || !inv} helper={partialOff ? 'Partial payments are turned off, so the full balance is recorded.' : inv ? `Up to ${inr(inv.balance)}` : undefined} />
            <Field name="remarks" label="Remarks (Optional)" multiline rows={2} value={v.remarks} onChange={set} errors={errors} />
          </Grid>
          <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography sx={{ fontSize: 12, color: neutral[600] }}>Record as</Typography>
            <TextField select size="small" value={status} disabled={autoOff} onChange={(e) => set('status', e.target.value)} sx={{ minWidth: 120, '& .MuiInputBase-root': { fontSize: 12.5 } }}><MenuItem value="Received">Received</MenuItem><MenuItem value="Pending">Pending</MenuItem></TextField>
            <Typography sx={{ fontSize: 11.5, color: neutral[500] }}>{autoOff ? 'Automatic invoice update is off: payments are saved as Pending until marked Received.' : 'Choose Pending if the money has not reached the account yet.'}</Typography>
          </Box>
          <Box sx={{ mt: 2 }}>
            <Typography sx={{ fontSize: 12.5, fontWeight: 500, mb: 0.75 }}>Upload Receipt / Proof of Payment (Optional)</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Button component="label" variant="outlined" startIcon={<Paperclip size={16} />} sx={{ bgcolor: '#fff', color: neutral[900] }}>
                {receipt ? 'Replace file' : 'Choose file'}
                <input hidden type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={pickReceipt} />
              </Button>
              {receipt && <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, fontSize: 12.5 }}><b>{receipt.name}</b><span style={{ color: neutral[500] }}>({Math.max(1, Math.round(receipt.size / 1024))} KB)</span><Button size="small" aria-label="Remove file" onClick={() => setReceipt(null)} sx={{ minWidth: 0, p: 0.5 }}><X size={15} /></Button></Box>}
            </Box>
            <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: errors.receipt ? 'error.main' : neutral[500] }}>{errors.receipt || 'PDF, JPG or PNG, up to 1 MB. Staff can view it later from the payment details.'}</Typography>
          </Box>
        </Panel>
        <Panel title={title(Layers, 4, 'Subscription Update')}>
          <FormControlLabel control={<Checkbox checked={Boolean(v.activate)} onChange={(e) => set('activate', e.target.checked)} />} label={<span>Auto update subscription status to <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: '6px', bgcolor: '#DCFCE7', color: '#15803D', fontWeight: 500 }}>Active</Box> after payment</span>} />
          <Typography variant="body2" sx={{ color: neutral[500], ml: 4, mb: 0.5 }}>{heldLicence ? 'This company\'s licence is suspended for non-payment. It is reactivated when the invoice is paid in full.' : 'Applies only when the licence is suspended for non-payment; this one is not, so nothing changes.'}</Typography>
          <FormControlLabel control={<Checkbox checked={Boolean(sendReceipt)} onChange={(e) => set('send_receipt', e.target.checked)} disabled={!cfg.generate_receipt} />} label="Send payment receipt to company by email" />
          {!cfg.generate_receipt && <Typography variant="body2" sx={{ color: neutral[500] }}>Receipts are turned off in Payment Settings.</Typography>}
          <Typography variant="body2" sx={{ color: neutral[600], mt: 0.5 }}>The invoice status updates automatically from the payments received.</Typography>
        </Panel>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
          <Button variant="outlined" onClick={() => router.push('/billing/payments')} disabled={busy} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>
          <Button variant="outlined" startIcon={<FilePen size={16} />} onClick={() => save(true)} disabled={busy || !inv} sx={{ bgcolor: '#fff', color: neutral[900] }}>Save as Draft</Button>
          <Button variant="contained" startIcon={<Check size={16} />} onClick={() => save()} disabled={busy || !inv}>{busy ? 'Recording…' : 'Record Payment'}</Button>
        </Box>
      </Box>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Wallet size={18} color="#1557D6" />Invoice Summary</Box>}>
          {!inv || ctxLoading ? <Typography variant="body2" sx={{ color: neutral[500] }}>Choose an invoice to preview it here.</Typography> : <InvoicePaper inv={inv} company={company} platform={platform} gstin={gstin} showPaid={false} />}
        </Panel>
        <Box sx={{ p: 2, borderRadius: '12px', bgcolor: '#EAF7EF', border: '1px solid #BFE7CD' }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', fontWeight: 600, mb: 1 }}><Info size={18} color="#15803D" />After Recording Payment</Box>
          {!inv ? <Typography variant="body2" sx={{ color: neutral[600] }}>Choose an invoice to see what will change.</Typography> : (
            <Box sx={{ display: 'grid', gap: 0.75, fontSize: 12.5 }}>
              {[status === 'Received' ? `Invoice ${inv.number} will be marked as ${after}.` : 'The payment is saved as Pending and does not change the invoice yet.',
                status === 'Received' && amount < inv.balance && amount > 0 ? `Balance of ${inr(inv.balance - amount)} will remain due.` : null,
                willActivate ? 'The suspended licence will be reactivated.' : null,
                sendReceipt && status === 'Received' ? 'A payment receipt will be emailed to the company.' : null,
                'The payment is saved in the Payment History and the audit log.'].filter(Boolean).map((t) => <Box key={t} sx={{ display: 'flex', gap: 1 }}><CircleCheck size={16} color="#15803D" style={{ flexShrink: 0, marginTop: 2 }} />{t}</Box>)}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}

export default function RecordPaymentPage() {
  return (
    <>
      <PageHeader title="Record Payment" description="Record a payment against an invoice and keep the billing up to date." icon={Wallet} />
      <Suspense><Record /></Suspense>
    </>
  );
}
