'use client';
import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Skeleton, Switch, Typography } from '@mui/material';
import { Banknote, Bell, CalendarDays, Coins, CreditCard, FileText, Layers, Mail, Pencil, Percent, Plus, ReceiptText, RotateCcw, Send, Settings, Trash2, Wallet } from 'lucide-react';
import { ErrorState, PageHeader, Panel, StatusChip } from '@/components/ui';
import { InfoNote, SaveBar, TabPills, ToggleRow } from '@/components/ui/kit';
import { Field, Grid } from '@/components/Form';
import { useApi } from '@/hooks/useApi';
import { useStore } from '@/hooks/useStore';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm, useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { neutral } from '@/theme/tokens';
import { DEFAULT_CFG, MONTH_NAMES, ModeLabel, fiscalYear } from '../_lib';

const TABS = [
  { key: 'general', label: 'General Settings', icon: Settings }, { key: 'methods', label: 'Payment Methods', icon: CreditCard }, { key: 'tax', label: 'Tax & GST', icon: Percent },
  { key: 'invoice', label: 'Invoice Settings', icon: FileText }, { key: 'notify', label: 'Payment Notifications', icon: Bell },
];
const GST_TREATMENTS = ['Intra-State (Same State)', 'Inter-State (IGST)', 'Reverse Charge', 'Exempt / Not applicable'];
const DATE_FORMATS = [['DD MMM YYYY', '10 Dec 2026'], ['DD/MM/YYYY', '10/12/2026'], ['YYYY-MM-DD', '2026-12-10']];
const METHOD_TYPES = ['Bank Transfer', 'UPI', 'Cheque', 'Cash', 'Card', 'Other'];
const pad = (n) => String(n).padStart(4, '0');

function MethodDialog({ row, onClose, onSave }) {
  const [v, setV] = useState(row || { name: '', type: 'Bank Transfer', details: '', active: true });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const go = async () => {
    if (!v.name.trim()) { setErrors({ name: 'Enter a name' }); return; }
    setBusy(true); try { await onSave({ ...v, name: v.name.trim() }); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{row ? 'Edit payment method' : 'Add payment method'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
          <Grid cols={2}><Field name="name" label="Name" required value={v.name} onChange={set} errors={errors} /><Field name="type" label="Type" select value={v.type} onChange={set} errors={errors}>{METHOD_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field></Grid>
          <Field name="details" label="Details" value={v.details} onChange={set} errors={errors} helper="Shown to staff, e.g. UPI ID or account note" />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Switch checked={v.active} onChange={(e) => set('active', e.target.checked)} slotProps={{ input: { 'aria-label': 'Active' } }} /><Typography>Active (offered when recording a payment)</Typography></Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" onClick={go} disabled={busy}>Save</Button></DialogActions>
    </Dialog>
  );
}

function MethodsTable({ methods, edit, onEdit, onRemove, onToggle }) {
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Box component="table" sx={{ width: '100%', minWidth: 480, borderCollapse: 'collapse', '& th': { textAlign: 'left', fontSize: 12.5, fontWeight: 600, color: neutral[700], py: 1, px: 1, bgcolor: '#F4F7FB' }, '& td': { py: 1, px: 1, fontSize: 12.5, borderBottom: `1px solid ${neutral[100]}` } }}>
        <thead><tr><th>#</th><th>Payment Method</th><th>Details</th><th>Status</th>{edit && <th style={{ textAlign: 'right' }}>Actions</th>}</tr></thead>
        <tbody>{methods.map((m, n) => (
          <tr key={m.id}>
            <td>{n + 1}</td><td><b><ModeLabel mode={m.name} /></b></td><td>{m.details}</td><td><StatusChip status={m.active ? 'Active' : 'Inactive'} /></td>
            {edit && <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
              <Switch size="small" checked={m.active} onChange={(e) => onToggle(m, e.target.checked)} slotProps={{ input: { 'aria-label': `Toggle ${m.name}` } }} />
              <IconButton size="small" aria-label={`Edit ${m.name}`} onClick={() => onEdit(m)}><Pencil size={16} color="#1557D6" /></IconButton>
              <IconButton size="small" aria-label={`Delete ${m.name}`} onClick={() => onRemove(m)}><Trash2 size={16} color="#DC2626" /></IconButton>
            </td>}
          </tr>
        ))}</tbody>
      </Box>
      {methods.length === 0 && <Typography variant="body2" sx={{ color: neutral[500], py: 2 }}>No payment methods yet.</Typography>}
    </Box>
  );
}

export default function PaymentSettingsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const settings = useApi('/settings');
  const config = useApi('/config/payment-settings');
  const store = useStore('payment-methods');
  const [tab, setTab] = useState('general');
  const [f, setF] = useState(null);
  const [saved, setSaved] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [dlg, setDlg] = useState(null);
  const edit = can('billing', 'edit');

  useEffect(() => {
    if (!settings.data || !config.data) return;
    const b = settings.data.billing;
    const init = { ...DEFAULT_CFG, company_gstin: settings.data.platform?.gstin || '', ...config.data, invoice_prefix: config.data.invoice_prefix || b.invoice_prefix, default_gst_rate: b.default_gst_rate, default_due_days: b.default_due_days, currency: b.currency, bank_details: b.bank_details || '' };
    setF(init); setSaved(init);
  }, [settings.data, config.data]);

  const methods = store.rows;
  const set = (k, val) => { setF((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const preview = useMemo(() => (f ? `${String(f.invoice_prefix || '').trim()}-${new Date().getFullYear()}-${pad(Math.max(1, Number(f.invoice_start_number) || 1))}` : ''), [f]);
  const fy = f ? fiscalYear(f.fiscal_year_start, 0).label : '';

  const save = async () => {
    const er = {};
    if (!/^[A-Za-z0-9]{1,10}$/.test(String(f.invoice_prefix || '').trim())) er.invoice_prefix = 'Use 1 to 10 letters or digits';
    if (!(Number(f.invoice_start_number) >= 1) || !Number.isInteger(Number(f.invoice_start_number))) er.invoice_start_number = 'Enter a whole number, 1 or more';
    if (f.default_gst_rate === '' || !(Number(f.default_gst_rate) >= 0 && Number(f.default_gst_rate) <= 100)) er.default_gst_rate = 'Enter a rate between 0 and 100';
    if (f.default_due_days === '' || !(Number(f.default_due_days) >= 0)) er.default_due_days = 'Enter 0 or more days';
    if (f.reminder_gap_days !== undefined && f.reminder_gap_days !== '' && !(Number(f.reminder_gap_days) >= 0)) er.reminder_gap_days = 'Enter 0 or more days';
    setErrors(er); if (Object.keys(er).length) { toast.error('Please correct the highlighted fields.'); return; }
    setBusy(true);
    try {
      const { invoice_prefix, default_gst_rate, default_due_days, currency, bank_details, ...rest } = f;
      const prefix = invoice_prefix.trim();
      await api.put('/settings', { billing: { invoice_prefix: prefix, default_gst_rate: Number(default_gst_rate), default_due_days: Number(default_due_days), currency, bank_details, payment_modes: methods.filter((m) => m.active).map((m) => m.name) } });
      await api.put('/config/payment-settings', { ...rest, invoice_prefix: prefix, invoice_start_number: Number(f.invoice_start_number) });
      toast.success('Payment settings saved');
      await Promise.all([settings.reload(), config.reload()]);
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };

  const resetNumber = async () => {
    if (!(Number(f.invoice_start_number) >= 1) || !Number.isInteger(Number(f.invoice_start_number))) { setErrors((e) => ({ ...e, invoice_start_number: 'Enter a whole number, 1 or more' })); toast.error('Enter a valid starting number first.'); return; }
    const next = `${String(f.invoice_prefix || '').trim()}-${new Date().getFullYear()}-${pad(Number(f.invoice_start_number))}`;
    if (!(await confirm({ title: 'Reset invoice numbering?', message: `The next invoice will be numbered ${next}, and numbering continues from there. Invoices already issued keep their numbers.`, confirmLabel: 'Reset numbering', danger: true }))) return;
    try {
      const all = await api.get('/invoices', { include_drafts: 1 });
      const maxId = (all || []).reduce((m, i) => Math.max(m, Number(i.id) || 0), 0);
      await api.put('/config/payment-settings', { invoice_prefix: String(f.invoice_prefix).trim(), invoice_start_number: Number(f.invoice_start_number), invoice_reset_after_id: maxId });
      toast.success(`Next invoice number is ${next}`);
      await config.reload();
    } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const saveMethod = async (body) => {
    try { if (body.id) await store.update(body.id, body); else await store.create(body); toast.success('Payment method saved'); setDlg(null); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const removeMethod = async (m) => {
    if (!(await confirm({ title: `Delete ${m.name}?`, message: 'Payments already recorded with this method are not changed.', confirmLabel: 'Delete', danger: true }))) return;
    try { await store.remove(m.id); toast.success('Payment method deleted'); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const toggleMethod = async (m, active) => { try { await store.update(m.id, { active }); } catch (e) { toast.error(getErrorMessage(e)); } };

  if (settings.error || config.error) return <><PageHeader title="Payment Settings" icon={Settings} /><ErrorState message={settings.error || config.error} onRetry={() => { settings.reload(); config.reload(); }} /></>;
  const header = <PageHeader title="Payment Settings" description="Configure payment methods, tax (GST), invoice rules and other payment preferences." icon={Settings} />;
  if (!f) return <>{header}<Skeleton height={320} sx={{ borderRadius: '14px' }} /></>;

  const methodsPanel = () => (
    <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><CreditCard size={18} color="#1557D6" />Payment Methods</Box>} description="Manage the payment modes you accept from companies. Changes here apply immediately." actions={edit && <Button variant="contained" size="small" startIcon={<Plus size={15} />} onClick={() => setDlg({})}>Add Payment Method</Button>}>
      {store.error ? <ErrorState message={store.error} onRetry={store.reload} /> : <MethodsTable methods={methods} edit={edit} onEdit={(m) => setDlg(m)} onRemove={removeMethod} onToggle={toggleMethod} />}
    </Panel>
  );
  const gstPanel = (withRate) => (
    <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Percent size={18} color="#1557D6" />GST / Tax Information</Box>}>
      <Grid cols={2}>
        <Field name="company_gstin" label="Company GSTIN" value={f.company_gstin} onChange={set} errors={errors} disabled={!edit} helper="Printed on every invoice and receipt" />
        <Field name="gst_treatment" label="GST Treatment" select value={f.gst_treatment} onChange={set} errors={errors} disabled={!edit}>{GST_TREATMENTS.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
        {withRate && <Field name="default_gst_rate" label="Default GST Rate (%)" type="number" required value={f.default_gst_rate} onChange={set} errors={errors} disabled={!edit} helper="Added to every new invoice" />}
      </Grid>
    </Panel>
  );
  const invoiceNumber = (
    <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><ReceiptText size={18} color="#1557D6" />Invoice Number Settings</Box>} description="New invoices are numbered as PREFIX-YEAR-NUMBER and never go below the starting number.">
      <Grid cols={3}>
        <Field name="invoice_prefix" label="Invoice Prefix" required value={f.invoice_prefix} onChange={(k, val) => set(k, val.toUpperCase())} errors={errors} disabled={!edit} />
        <Field name="invoice_start_number" label="Starting Number" type="number" required value={f.invoice_start_number} onChange={set} errors={errors} disabled={!edit} />
        <Field name="preview" label="Number Format (Preview)" value={preview} onChange={() => {}} disabled />
      </Grid>
      <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <RotateCcw size={22} color={neutral[700]} />
        <Box sx={{ flex: 1, minWidth: 200 }}><Typography sx={{ fontWeight: 500, fontSize: 13 }}>Reset Invoice Number</Typography><Typography sx={{ fontSize: 12, color: neutral[600] }}>Start a new sequence from the starting number above.</Typography></Box>
        {edit && <Button variant="outlined" startIcon={<RotateCcw size={15} />} onClick={resetNumber} sx={{ color: '#1557D6' }}>Reset</Button>}
      </Box>
    </Panel>
  );

  return (
    <>
      {header}
      <TabPills tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'general' && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1.2fr' }, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Layers size={18} color="#1557D6" />Payment Preferences</Box>}>
              <ToggleRow icon={Coins} title="Allow Partial Payment" description="Accept and record partial payments against an invoice." checked={f.allow_partial_payment} onChange={(x) => set('allow_partial_payment', x)} disabled={!edit} />
              <ToggleRow icon={FileText} tone="green" title="Auto Update Invoice Status" description="Record payments as Received straight away. When off, new payments wait as Pending until marked Received." checked={f.auto_update_invoice_status} onChange={(x) => set('auto_update_invoice_status', x)} disabled={!edit} />
              <ToggleRow icon={ReceiptText} tone="purple" title="Generate Payment Receipt" description="Create a downloadable receipt for every received payment." checked={f.generate_receipt} onChange={(x) => set('generate_receipt', x)} disabled={!edit} />
              <ToggleRow icon={Mail} tone="amber" title="Send Payment Notification" description="Notify the company by email when a payment is recorded." checked={f.send_payment_notification} onChange={(x) => set('send_payment_notification', x)} disabled={!edit} />
            </Panel>
            <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><FileText size={18} color="#1557D6" />Default Settings</Box>}>
              <Box sx={{ display: 'grid', gap: 1.75 }}>
                {[[CalendarDays, <Field key="d" name="default_due_days" label="" type="number" required value={f.default_due_days} onChange={set} errors={errors} disabled={!edit} />, 'Default Payment Due Days'],
                  [Percent, <Field key="g" name="default_gst_rate" label="" type="number" required value={f.default_gst_rate} onChange={set} errors={errors} disabled={!edit} />, 'Default GST Rate (%)'],
                  [Banknote, <Field key="c" name="currency" label="" select required value={f.currency} onChange={set} errors={errors} disabled={!edit}><MenuItem value="INR">INR (₹)</MenuItem></Field>, 'Currency'],
                  [FileText, <Field key="f" name="date_format" label="" select required value={f.date_format} onChange={set} errors={errors} disabled={!edit}>{DATE_FORMATS.map(([k, ex]) => <MenuItem key={k} value={k}>{k} (e.g. {ex})</MenuItem>)}</Field>, 'Date Format'],
                  [CalendarDays, <Field key="y" name="fiscal_year_start" label="" select value={f.fiscal_year_start} onChange={set} errors={errors} disabled={!edit} helper={`Current: ${fy}`}>{MONTH_NAMES.map((m) => <MenuItem key={m} value={m}>Starts in {m}</MenuItem>)}</Field>, 'Fiscal Year']].map(([I, field, label]) => (
                  <Box key={label} sx={{ display: 'grid', gridTemplateColumns: '24px minmax(120px, 1fr) minmax(0, 1.3fr)', gap: 1.25, alignItems: 'center' }}>
                    <I size={18} color="#1557D6" /><Typography sx={{ fontSize: 13, fontWeight: 500 }}>{label}</Typography>{field}
                  </Box>
                ))}
              </Box>
            </Panel>
          </Box>
          <Box sx={{ display: 'grid', gap: 2 }}>{invoiceNumber}{methodsPanel()}{gstPanel(false)}</Box>
        </Box>
      )}
      {tab === 'methods' && methodsPanel()}
      {tab === 'tax' && <Box sx={{ display: 'grid', gap: 2, maxWidth: 860 }}>{gstPanel(true)}<InfoNote icon={Percent} title="How GST is applied">The default rate is added on top of the item total of every new invoice. You can see the GST line on the invoice preview and the printed invoice. Existing invoices keep the rate they were created with.</InfoNote></Box>}
      {tab === 'invoice' && (
        <Box sx={{ display: 'grid', gap: 2, maxWidth: 860 }}>
          {invoiceNumber}
          <Panel title="Invoice Content" description="Shown at the bottom of every invoice.">
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Field name="terms" label="Standard Terms & Conditions" multiline rows={3} value={f.terms} onChange={set} errors={errors} disabled={!edit} />
              <Field name="invoice_footer" label="Footer note" value={f.invoice_footer} onChange={set} errors={errors} disabled={!edit} />
              <Field name="bank_details" label="Bank details" multiline rows={2} value={f.bank_details} onChange={set} errors={errors} disabled={!edit} />
            </Box>
          </Panel>
        </Box>
      )}
      {tab === 'notify' && (
        <Box sx={{ display: 'grid', gap: 2, maxWidth: 860 }}>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Wallet size={18} color="#1557D6" />Payment Notifications</Box>}>
            <ToggleRow icon={Mail} tone="amber" title="Send Payment Notification" description="Email the company when a payment is recorded as Received." checked={f.send_payment_notification} onChange={(x) => set('send_payment_notification', x)} disabled={!edit} />
            <ToggleRow icon={ReceiptText} tone="purple" title="Generate Payment Receipt" description="Receipts can be downloaded from the Payments screen." checked={f.generate_receipt} onChange={(x) => set('generate_receipt', x)} disabled={!edit} />
          </Panel>
          <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Send size={18} color="#1557D6" />Payment Reminders</Box>} description="Controls the Send Payment Reminder action on pending, partial and overdue invoices.">
            <ToggleRow icon={Send} tone="red" title="Allow Payment Reminders" description="Staff can email a reminder for invoices that are not fully paid." checked={f.allow_payment_reminders !== false} onChange={(x) => set('allow_payment_reminders', x)} disabled={!edit} />
            <Box sx={{ mt: 1.5, maxWidth: 320 }}><Field name="reminder_gap_days" label="Minimum days between reminders" type="number" value={f.reminder_gap_days ?? 1} onChange={set} errors={errors} disabled={!edit || f.allow_payment_reminders === false} helper="0 allows reminders any time" /></Box>
          </Panel>
          <InfoNote icon={Bell} title="Sender and templates">The sender name, email address and message templates are managed under Notifications &gt; Notification Settings.</InfoNote>
        </Box>
      )}
      {edit && <SaveBar onSave={save} busy={busy} onCancel={() => { setF(saved); setErrors({}); }} />}
      {dlg && <MethodDialog row={dlg.id ? dlg : null} onClose={() => setDlg(null)} onSave={saveMethod} />}
    </>
  );
}
