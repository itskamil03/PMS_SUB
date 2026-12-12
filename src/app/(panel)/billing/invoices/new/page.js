'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Box, Button, IconButton, MenuItem, Skeleton, TextField, Typography } from '@mui/material';
import { Building2, CalendarDays, Eye, ExternalLink, FileText, Layers, ListChecks, Mail, NotebookPen, Phone, Plus, Save, Send, Trash2, User } from 'lucide-react';
import { PageHeader, Panel } from '@/components/ui';
import { Field, Grid } from '@/components/Form';
import { StepTitle } from '@/components/common';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/components/ui/feedback';
import { api } from '@/api/client';
import { getErrorMessage } from '@/api/errors';
import { addMonths, fmtDate, localDate } from '@/lib/format';
import { neutral } from '@/theme/tokens';
import { InvoicePaper, printInvoice, useBillingContext } from '../../_lib';

const TYPES = ['Subscription', 'Renewal', 'Upgrade', 'Other charges'];
const PERIODS = [['Monthly (1 Month)', 1], ['Quarterly (3 Months)', 3], ['Half-yearly (6 Months)', 6], ['Annual (12 Months)', 12], ['Two years (24 Months)', 24]];
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return localDate(d); };

function CreateInvoice() {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const companies = useApi('/companies');
  const plans = useApi('/plans');
  const invoices = useApi('/invoices', { include_drafts: 1 });
  const { platform, billing, cfg, gstin, loading: ctxLoading } = useBillingContext();
  const gstRate = Number(billing.default_gst_rate ?? 18);
  const dueDays = Number(billing.default_due_days ?? 15);

  const [v, setV] = useState({ company: sp.get('company') || '', type: 'Subscription', issue_date: localDate(), due_date: '', plan: '', months: 12, start_date: localDate(), notes: '', terms: 'standard' });
  const [items, setItems] = useState([{ description: '', qty: 1, rate: '' }]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const editId = Number(sp.get('draft')) || null;
  const existing = editId ? (invoices.data || []).find((i) => i.id === editId) : null;
  const loadedDraft = useRef(false);
  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const setItem = (i, k, val) => { setItems((rows) => rows.map((r, idx) => (idx === i ? { ...r, [k]: val } : r))); setErrors((e) => ({ ...e, items: undefined })); };

  const company = (companies.data || []).find((c) => String(c.id) === String(v.company));
  const plan = (plans.data || []).find((p) => String(p.id) === String(v.plan));
  const due = v.due_date || addDays(v.issue_date, dueDays);
  const end = v.start_date ? addMonths(v.start_date, Number(v.months)) : '';

  // choosing a plan fills the first item: description from the plan and period, rate from the plan price
  const applyPlan = (planId, months = v.months, start = v.start_date) => {
    const p = (plans.data || []).find((x) => String(x.id) === String(planId)); if (!p) return;
    const e = start ? addMonths(start, Number(months)) : '';
    const desc = `Project Management Software – ${p.name} Plan (${PERIODS.find((x) => x[1] === Number(months))?.[0] || `${months} Months`})${start && e ? `, ${fmtDate(start)} to ${fmtDate(e)}` : ''}`;
    setItems((rows) => [{ description: desc, qty: 1, rate: p.price }, ...rows.slice(1)]);
  };
  useEffect(() => { if (company && !v.plan && company.plan_name) { const p = (plans.data || []).find((x) => x.name === company.plan_name); if (p) { setV((s) => ({ ...s, plan: String(p.id) })); } } }, [company?.id, plans.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // editing a saved draft: fill the form once from the stored invoice
  useEffect(() => {
    if (!existing || loadedDraft.current || !existing.draft) return;
    loadedDraft.current = true;
    setV((s) => ({ ...s, company: String(existing.company), type: existing.type || 'Subscription', issue_date: existing.issue_date, due_date: existing.due_date, notes: existing.notes || '' }));
    setItems(existing.items.map((i) => ({ description: i.description, qty: i.qty, rate: i.rate })));
  }, [existing]);

  const subtotal = items.reduce((a, i) => a + (Number(i.qty) || 0) * (Number(i.rate) || 0), 0);
  const gst = Math.round((subtotal * gstRate) / 100);
  const terms = v.terms === 'standard' ? cfg.terms : '';

  // the number the server will assign (same rule as the server: prefix-year-sequence, never below the starting number)
  const nextNumber = useMemo(() => {
    const prefix = String(cfg.invoice_prefix || 'INV').trim();
    const re = new RegExp(`^${prefix.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')}-\\d{4}-(\\d+)$`);
    const after = Number(cfg.invoice_reset_after_id) || 0;
    const all = invoices.data || [];
    const used = all.filter((i) => i.id > after).map((i) => Number((re.exec(i.number) || [])[1])).filter((x) => Number.isFinite(x));
    const fmt = (n) => `${prefix}-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;
    let seq = Math.max(Math.floor(Number(cfg.invoice_start_number)) || 1, used.length ? Math.max(...used) + 1 : 1);
    while (all.some((i) => i.number === fmt(seq))) seq += 1;
    return fmt(seq);
  }, [cfg.invoice_prefix, cfg.invoice_start_number, cfg.invoice_reset_after_id, invoices.data]);

  const noteLines = [v.notes, cfg.invoice_footer].filter((x) => x && x.trim()).join('\n');
  const preview = { number: existing?.draft ? `${nextNumber} (on issue)` : nextNumber, company_name: company?.name, issue_date: v.issue_date, due_date: due, items: items.filter((i) => i.description.trim() || Number(i.rate) > 0), gst_rate: gstRate, subtotal, gst, total: subtotal + gst, notes: noteLines };
  const itemNote = plan ? `Users: ${plan.max_users} | Projects: ${plan.max_projects} | Storage: ${plan.storage_gb} GB` : undefined;
  const fullScreen = () => {
    if (!company) { toast.error('Choose a company first.'); return; }
    if (!printInvoice({ ...preview, notes: v.notes }, company, platform, gstin)) toast.error('Allow pop-ups to open the full-screen preview.');
  };

  // kind: 'draft' (save without a number), 'issue' (number it now) or 'send' (issue and email)
  const submit = async (kind) => {
    const draft = kind === 'draft';
    const er = {};
    const rows = items.filter((i) => (draft ? (i.description.trim() || Number(i.rate) > 0) : (i.description.trim() && Number(i.rate) > 0)));
    if (!v.company) er.company = 'Choose a company';
    if (!rows.length) er.items = draft ? 'Add at least one item before saving the draft' : 'Add at least one item with a description and a unit price';
    if (due < v.issue_date) er.due_date = 'Due date cannot be before the invoice date';
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(kind);
    try {
      const linked = company?.subscription_id && plan && company.plan_name === plan.name ? company.subscription_id : undefined;
      const payload = { company: Number(v.company), subscription: linked, type: v.type, issue_date: v.issue_date, due_date: due, gst_rate: gstRate, notes: v.notes, items: rows.map((i) => ({ description: i.description.trim(), qty: Number(i.qty) || 1, rate: Number(i.rate) || 0 })) };
      let inv;
      if (existing?.draft) { inv = await api.patch(`/invoices/${existing.id}`, payload); if (!draft) inv = await api.post(`/invoices/${existing.id}/issue`); } else inv = await api.post('/invoices', { ...payload, draft });
      if (draft) { toast.success('Draft saved. It has no invoice number until you issue it.'); router.push(`/billing/invoices?id=${inv.id}`); return; }
      if (kind === 'send') {
        try { const r = await api.post(`/invoices/${inv.id}/send`); toast.success(`Invoice ${inv.number} created and sent to ${r.sent_to}`); } catch (e) { toast.error(`Invoice ${inv.number} created, but it could not be sent: ${getErrorMessage(e)}`); }
      } else toast.success(`Invoice ${inv.number} created`);
      router.push(`/billing/invoices?id=${inv.id}`);
    } catch (e) { setErrors(e.fieldErrors || {}); toast.error(getErrorMessage(e)); setBusy(''); }
  };

  const contact = (Icon, label, val) => <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', minWidth: 0 }}><Icon size={18} color={neutral[500]} /><Box sx={{ minWidth: 0 }}><Typography sx={{ fontSize: 12, color: neutral[500] }}>{label}</Typography><Typography sx={{ fontSize: 12.5, fontWeight: 500, wordBreak: 'break-all' }}>{val || '—'}</Typography></Box></Box>;
  const title = (Icon, n, text) => <StepTitle n={n}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Icon size={18} color="#1557D6" />{text}</Box></StepTitle>;

  return (
    <>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1fr)' }, alignItems: 'start', pb: 4 }}>
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Panel title={title(Building2, 1, 'Select Company')}>
            {companies.loading ? <Skeleton height={56} /> : (
              <Field name="company" label="Company" select required value={v.company} onChange={set} errors={errors}>
                {(companies.data || []).map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.name} ({c.code})</MenuItem>)}
              </Field>
            )}
            <Box sx={{ mt: 1.5, p: 1.5, borderRadius: '10px', bgcolor: '#F4F7FB', display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>{contact(User, 'Contact Person', company?.contact_name)}{contact(Mail, 'Email', company?.email)}{contact(Phone, 'Phone', company?.phone)}{!company && <Typography variant="body2" sx={{ gridColumn: '1 / -1', color: neutral[500] }}>Select a company to see its contact details.</Typography>}</Box>
          </Panel>
          <Panel title={title(FileText, 2, 'Invoice Details')}>
            <Grid cols={2}>
              <Field name="type" label="Invoice Type" select required value={v.type} onChange={set} errors={errors}>{TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}</Field>
              <Field name="number" label="Invoice No." value={nextNumber} onChange={() => {}} disabled helper="Assigned automatically from Payment Settings" />
              <Field name="issue_date" label="Invoice Date" type="date" required value={v.issue_date} onChange={set} errors={errors} />
              <Field name="due_date" label="Due Date" type="date" required value={due} onChange={set} errors={errors} helper={`Default: ${dueDays} days after the invoice date`} />
            </Grid>
          </Panel>
          <Panel title={title(Layers, 3, 'Subscription & Plan Details')} description="Optional. Choosing a plan fills the first invoice item.">
            {plans.loading ? <Skeleton height={56} /> : (
              <Grid cols={2}>
                <Field name="plan" label="Plan" select value={v.plan} onChange={(k, val) => { set(k, val); applyPlan(val); }} errors={errors}><MenuItem value="">No plan (other charges)</MenuItem>{(plans.data || []).map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.name}</MenuItem>)}</Field>
                <Field name="months" label="Subscription Period" select value={v.months} onChange={(k, val) => { set(k, val); applyPlan(v.plan, val); }} errors={errors}>{PERIODS.map(([l, m]) => <MenuItem key={m} value={m}>{l}</MenuItem>)}</Field>
                <Field name="start_date" label="Start Date" type="date" value={v.start_date} onChange={(k, val) => { set(k, val); applyPlan(v.plan, v.months, val); }} errors={errors} />
                <Field name="end_date" label="End Date" type="date" value={end} onChange={() => {}} disabled />
              </Grid>
            )}
          </Panel>
          <Panel title={title(ListChecks, 4, 'Invoice Items')}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '28px 1fr 64px 110px 100px 36px', gap: 1, fontSize: 12, fontWeight: 600, color: neutral[700], bgcolor: '#F4F7FB', borderRadius: '8px', px: 1, py: 0.75, mb: 1 }}><span>#</span><span>Description</span><span>Qty</span><span>Unit Price (₹)</span><span style={{ textAlign: 'right' }}>Amount (₹)</span><span /></Box>
            {items.map((it, i) => (
              <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '28px 1fr 64px 110px 100px 36px', gap: 1, alignItems: 'start', mb: 1, px: 1 }}>
                <Typography sx={{ pt: 1, fontSize: 12.5 }}>{i + 1}</Typography>
                <TextField size="small" multiline placeholder="Description" value={it.description} onChange={(e) => setItem(i, 'description', e.target.value)} />
                <TextField size="small" type="number" value={it.qty} onChange={(e) => setItem(i, 'qty', e.target.value)} />
                <TextField size="small" type="number" placeholder="0" value={it.rate} onChange={(e) => setItem(i, 'rate', e.target.value)} />
                <Typography sx={{ pt: 1, fontSize: 12.5, textAlign: 'right' }}>{((Number(it.qty) || 0) * (Number(it.rate) || 0)).toLocaleString('en-IN')}</Typography>
                <IconButton aria-label="Remove item" disabled={items.length === 1} onClick={() => setItems((r) => r.filter((_, idx) => idx !== i))}><Trash2 size={16} color={items.length === 1 ? undefined : '#DC2626'} /></IconButton>
              </Box>
            ))}
            {errors.items && <Typography variant="body2" color="error" sx={{ mb: 1 }}>{errors.items}</Typography>}
            <Button size="small" variant="outlined" startIcon={<Plus size={14} />} onClick={() => setItems((r) => [...r, { description: '', qty: 1, rate: '' }])}>Add Item</Button>
            <Typography variant="body2" sx={{ mt: 1.5, color: neutral[600] }}>GST of {gstRate}% is added automatically (change it under Payment Settings).</Typography>
          </Panel>
          <Panel title={title(NotebookPen, 5, 'Additional Information')}>
            <Grid cols={2}>
              <Field name="notes" label="Notes (Optional)" multiline rows={3} value={v.notes} onChange={set} errors={errors} />
              <Field name="terms" label="Terms & Conditions" select value={v.terms} onChange={set} errors={errors}><MenuItem value="standard">Standard Terms &amp; Conditions</MenuItem><MenuItem value="none">None</MenuItem></Field>
            </Grid>
          </Panel>
        </Box>
        <Panel title={<Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Eye size={19} color="#1557D6" />Invoice Preview</Box>} actions={<Button size="small" endIcon={<ExternalLink size={14} />} onClick={fullScreen}>Edit in Full Screen</Button>} sx={{ position: { xs: 'static', lg: 'sticky' }, top: 8 }}>
          {ctxLoading ? <Skeleton height={300} /> : <InvoicePaper inv={preview} company={company} platform={platform} gstin={gstin} type={v.type} terms={terms} itemNote={itemNote} />}
          {!company && <Typography variant="body2" sx={{ mt: 1, color: neutral[500] }}>Choose a company to fill in the Bill To details.</Typography>}
        </Panel>
      </Box>
      <Box sx={{ position: 'sticky', bottom: 0, zIndex: 5, mt: 0, display: 'flex', justifyContent: 'flex-end', gap: 1.5, px: 2, py: 1.5, bgcolor: 'rgba(255,255,255,0.96)', border: `1px solid ${neutral[100]}`, borderRadius: '12px' }}>
        <Button variant="outlined" onClick={() => router.push('/billing/invoices')} disabled={Boolean(busy)} sx={{ bgcolor: '#fff', color: neutral[900] }}>Cancel</Button>
        <Button variant="outlined" startIcon={<Save size={16} />} onClick={() => submit('draft')} disabled={Boolean(busy)} sx={{ bgcolor: '#fff', color: neutral[900] }}>{busy === 'draft' ? 'Saving…' : 'Save as Draft'}</Button>
        <Button variant="outlined" startIcon={<FileText size={16} />} onClick={() => submit('issue')} disabled={Boolean(busy)} sx={{ bgcolor: '#fff', color: neutral[900] }}>{busy === 'issue' ? 'Generating…' : existing?.draft ? 'Issue Invoice' : 'Generate Invoice'}</Button>
        <Button variant="contained" startIcon={<Send size={16} />} onClick={() => submit('send')} disabled={Boolean(busy)}>{busy === 'send' ? 'Sending…' : existing?.draft ? 'Issue & Send' : 'Generate & Send'}</Button>
      </Box>
    </>
  );
}

export default function CreateInvoicePage() {
  return (
    <>
      <PageHeader title="Create Invoice" description="Generate a new invoice for subscription, renewal, upgrade or other charges. Save as Draft keeps it unnumbered and out of the totals until you issue it." icon={CalendarDays} />
      <Suspense><CreateInvoice /></Suspense>
    </>
  );
}
